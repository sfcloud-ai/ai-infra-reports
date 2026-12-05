"""控制程序版本转换的离线回归，不访问服务、凭据或生产账本。"""

import hashlib
import datetime
import json
import http.client
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from deployment import control_entry as control
from deployment import publisher_cd as publisher


class ControlTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.before, self.target = 'a' * 40, 'b' * 40
        (self.root / 'code').mkdir()
        self.old = self.version(self.before)
        self.new = self.version(self.target)
        self.patches = [patch.object(control, 'admin'),
                        patch.object(control, 'atomic', side_effect=lambda p,d,*a,**kw: p.write_bytes(d)),
                        patch.object(control, 'sync_directory')]
        for item in self.patches:
            item.start()
            self.addCleanup(item.stop)
        control.save(self.root / 'control-release.json', self.old)
        self.evidence = {'commit': self.before, 'unit_sha256': 'old-unit', 'config_sha256': 'same-config',
                         'publisher_config_sha256': 'same-publisher-config'}
        self.config = dict(self.evidence)

    def version(self, commit):
        directory = self.root / 'code' / commit
        directory.mkdir()
        data = b'pass\n'
        (directory / 'publisher_cd.py').write_bytes(data)
        return {'commit': commit, 'files': {'publisher_cd.py': hashlib.sha256(data).hexdigest()}}

    def run_candidate(self, call):
        return control.execute(self.root, prepare=lambda *args: self.new, call=call,
                               observe=lambda *args: dict(self.evidence),
                               read=lambda *args: {'object': {'type': 'commit', 'sha': self.target}})

    def result(self, status, code=0):
        return SimpleNamespace(returncode=code, stdout=json.dumps({'status': status, 'commit': self.target}).encode())

    def test_success_keeps_previous_controller_and_does_not_touch_ledger(self):
        ledger = self.root / 'ledger'
        ledger.write_bytes(b'immutable delivery evidence')
        def call(directory, commit):
            self.assertEqual(directory.name, self.target)
            self.assertEqual(commit, self.target)
            self.assertTrue((self.root / 'control-pending.json').exists())
            self.evidence.update(commit=self.target, unit_sha256='new-unit')
            return self.result('updated')
        with patch.object(control, 'sync_directory', side_effect=lambda p: self.assertFalse((p / 'control-pending.json').exists())) as sync:
            self.run_candidate(call)
        sync.assert_called_once_with(self.root)
        self.assertEqual(control.current_record(self.root)[0], self.new)
        self.assertEqual(json.loads((self.root / 'control-previous.json').read_text()), self.old)
        self.assertFalse((self.root / 'control-pending.json').exists())
        self.assertEqual(ledger.read_bytes(), b'immutable delivery evidence')

    def test_deferred_work_preserves_original_controller_and_can_retry_later(self):
        self.run_candidate(lambda *args: self.result('deferred'))
        self.assertEqual(control.current_record(self.root)[0], self.old)
        self.assertFalse((self.root / 'control-blocked.json').exists())
        self.run_candidate(lambda *args: self.result('deferred'))
        self.assertFalse((self.root / 'control-pending.json').exists())

    def test_late_preparation_preserves_the_installed_controller_without_calling_child(self):
        result = control.execute(self.root, prepare=lambda *args: self.new,
                                 call=lambda *args: self.fail('late preparation must not call child'),
                                 observe=lambda *args: dict(self.evidence),
                                 read=lambda *args: {'object': {'type': 'commit', 'sha': self.target}},
                                 preparation_deadline=1200, clock=lambda: 1201)
        self.assertEqual(json.loads(result.stdout)['reason'], 'insufficient_control_window')
        self.assertEqual(control.current_record(self.root)[0], self.old)
        self.assertFalse((self.root / 'control-pending.json').exists())

    def test_verified_rollback_fences_candidate_but_generic_failure_does_not(self):
        self.run_candidate(lambda *args: self.result('unavailable', 1))
        self.assertFalse((self.root / 'control-blocked.json').exists())
        rollback = SimpleNamespace(returncode=0, stdout=json.dumps({
            'status': 'rolled_back', 'commit': self.before, 'failed_candidate': self.target,
        }).encode())
        self.run_candidate(lambda *args: rollback)
        self.assertEqual(control.current_record(self.root)[0], self.old)
        with self.assertRaisesRegex(ValueError, 'previously_failed'):
            self.run_candidate(lambda *args: self.fail('不得重复失败候选'))

    def test_unknown_outcome_preserves_intent_and_never_repeats_execution(self):
        def timeout(*args):
            raise TimeoutError('unknown')
        with self.assertRaises(TimeoutError):
            self.run_candidate(timeout)
        with self.assertRaisesRegex(ValueError, 'requires_reconciliation'):
            self.run_candidate(lambda *args: self.fail('不能重复未知调用'))
        self.assertEqual(control.current_record(self.root)[0], self.new)

    def test_same_controller_timeout_is_durable_and_cannot_repeat_after_restart(self):
        self.target = self.before
        with self.assertRaises(TimeoutError):
            self.run_candidate(lambda *args: (_ for _ in ()).throw(TimeoutError('unknown')))
        with self.assertRaisesRegex(ValueError, 'requires_reconciliation'):
            self.run_candidate(lambda *args: self.fail('同一控制器的未知执行也不能重试'))

    def test_same_controller_success_preserves_previous_version(self):
        self.target = self.before
        previous = self.root / 'control-previous.json'
        previous.write_text('preserve known rollback target')
        self.run_candidate(lambda *args: self.result('current'))
        self.assertEqual(previous.read_text(), 'preserve known rollback target')
        self.assertFalse((self.root / 'control-pending.json').exists())

    def test_live_controller_transient_failure_does_not_fence_live_sha(self):
        self.target = self.before
        result = self.run_candidate(lambda *args: self.result('unavailable', 1))
        self.assertEqual(result.returncode, 1)
        self.assertFalse((self.root / 'control-blocked.json').exists())
        self.assertFalse((self.root / 'control-pending.json').exists())
        self.run_candidate(lambda *args: self.result('current'))

    def test_publisher_configuration_change_prevents_success_or_failure_classification(self):
        for code in (0, 1):
            (self.root / 'control-pending.json').unlink(missing_ok=True)
            control.save(self.root / 'control-release.json', self.old)
            self.evidence = dict(self.config)
            def call(*args):
                self.evidence['publisher_config_sha256'] = 'changed'
                if code == 0:
                    self.evidence['commit'] = self.target
                return self.result('updated', code)
            with self.assertRaisesRegex(ValueError, 'requires_reconciliation'):
                self.run_candidate(call)
            self.assertTrue((self.root / 'control-pending.json').exists())

    def test_observed_baseline_includes_the_actual_publisher_configuration(self):
        config_path = self.root / 'updater.json'
        publisher_path = self.root / 'publisher.json'
        unit = self.root / 'publisher.service'
        unit.write_text('fixed unit')
        publisher_path.write_text('configuration one')
        config_path.write_text(json.dumps({'unit':str(unit),'publisher_config':str(publisher_path),
            'state':str(self.root),'base':str(self.root),'control':str(self.root)}))
        (self.root / 'active.json').write_text(json.dumps({'commit':self.before}))
        (self.root / 'health.json').write_text(json.dumps({'healthy':True,'commit':self.before,
            'checked_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'successful_checks':2}))
        properties = 'MainPID=123\nActiveState=active\nWorkingDirectory='+str(self.root/'releases'/self.before)+'\n'
        with patch.object(control, 'CONFIG', config_path), patch.object(control.subprocess, 'run',
                return_value=SimpleNamespace(returncode=0, stdout=properties)):
            before = control.application(self.root)
            publisher_path.write_text('configuration two')
            after = control.application(self.root)
            with self.assertRaisesRegex(ValueError, 'configured_control_directory_changed'):
                control.application(self.root / 'old-default')
        self.assertEqual(before['config_sha256'], after['config_sha256'])
        self.assertNotEqual(before['publisher_config_sha256'], after['publisher_config_sha256'])

    def test_child_pending_or_changed_config_cannot_commit_or_rollback(self):
        for mode in ('pending', 'config'):
            with self.subTest(mode=mode):
                (self.root / 'control-pending.json').unlink(missing_ok=True)
                (self.root / 'pending.json').unlink(missing_ok=True)
                control.save(self.root / 'control-release.json', self.old)
                self.evidence = dict(self.config)
                def call(*args):
                    if mode == 'pending':
                        (self.root / 'pending.json').write_text('{}')
                    else:
                        self.evidence['config_sha256'] = 'changed'
                    return self.result('deferred')
                with self.assertRaisesRegex(ValueError, 'requires_reconciliation'):
                    self.run_candidate(call)
                self.assertTrue((self.root / 'control-pending.json').exists())

    def test_predeployment_ledger_block_can_revalidate_without_healthy_worker(self):
        marker = self.root / 'active-ledger-blocked.json'
        def observe(root, *, require_health=True):
            if require_health and marker.exists():
                raise ValueError('application_not_healthy')
            return dict(self.evidence)
        def call(*args):
            control.save(marker, {'commit': self.before, 'checker_commit': self.target, 'ledger_revalidation_version': 1})
            return self.result('blocked', 1)
        kwargs = dict(prepare=lambda *args: self.new, observe=observe,
                      read=lambda *args: {'object': {'type': 'commit', 'sha': self.target}},
                      blocked=lambda root: marker.exists())
        result = control.execute(self.root, call=call, **kwargs)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(control.current_record(self.root)[0], self.old)
        self.assertFalse((self.root / 'control-pending.json').exists())
        self.assertFalse((self.root / 'control-blocked.json').exists())
        repaired = []
        def repair(directory):
            repaired.append(directory.name)
            marker.unlink()
            return self.result('deferred')
        control.execute(self.root, call=lambda *args: self.fail('must revalidate first'),
                        repair=repair, **kwargs)
        self.assertEqual(repaired, [self.target])
        self.assertEqual(control.current_record(self.root)[0], self.old)
        def changed_application(*args):
            self.evidence['publisher_config_sha256'] = 'different'
            return call(*args)
        with self.assertRaisesRegex(ValueError, 'requires_reconciliation'):
            control.execute(self.root, call=changed_application, **kwargs)
        self.assertTrue((self.root / 'control-pending.json').exists())

    def test_ledger_repair_rejects_changed_checker_without_running_it(self):
        last = self.root / 'control-last-operation.json'
        control.save(last, {'before': self.old, 'after': self.new,
                            'phase': 'active_ledger_blocked_original_retained'})
        control.save(self.root / 'active-ledger-blocked.json',
                     {'commit': self.before, 'checker_commit': self.target, 'ledger_revalidation_version': 1})
        (self.root / 'code' / self.target / 'publisher_cd.py').write_text('changed')
        with self.assertRaisesRegex(ValueError, 'file_changed'):
            control.execute(self.root, blocked=lambda root: True, observe=lambda *args, **kw: self.evidence,
                            repair=lambda directory: self.fail('modified checker executed'))
        self.assertEqual(control.current_record(self.root)[0], self.old)

    def test_modified_controller_is_rejected_before_intent_or_execution(self):
        (self.root / 'code' / self.target / 'publisher_cd.py').write_text('changed')
        with self.assertRaisesRegex(ValueError, 'file_changed'):
            self.run_candidate(lambda *args: self.fail('不得执行修改文件'))
        self.assertFalse((self.root / 'control-pending.json').exists())

    def test_latest_ci_attempt_and_exact_repository_are_required(self):
        run = dict(id=1, run_attempt=1, head_sha=self.target, head_branch='main', event='push',
                   path='.github/workflows/validate.yml', repository={'full_name': control.REPOSITORY},
                   status='completed', conclusion='success')
        runs = [run]
        def read(path):
            if path == '/git/ref/heads/main':
                return {'object': {'type': 'commit', 'sha': self.target}}
            if path.startswith('/compare/'):
                return {'status': 'ahead', 'base_commit': {'sha': self.before}, 'merge_base_commit': {'sha': self.before}}
            return {'workflow_runs': runs}
        self.assertEqual(control.trusted_candidate(self.target, self.before, read)['run_id'], 1)
        runs.append(dict(run, run_attempt=2, conclusion='failure'))
        with self.assertRaisesRegex(ValueError, 'not_successful'):
            control.trusted_candidate(self.target, self.before, read)
        runs[:] = [dict(run, repository={'full_name': 'other/repository'})]
        with self.assertRaises(control.CandidatePending):
            control.trusted_candidate(self.target, self.before, read)

    def test_new_deployment_module_is_included_but_symlink_tree_is_rejected(self):
        tree = {'truncated': False, 'tree': [dict(path='deployment/' + name, type='blob', mode='100644', sha=self.before)
                                           for name in ('publisher_cd.py', 'helpers/new_module.py')]}
        def read(path):
            return {'tree': {'sha': self.before}} if '/git/commits/' in path else tree
        self.assertIn('helpers/new_module.py', control.source_tree(self.target, read))
        tree['tree'][-1]['mode'] = '120000'
        with self.assertRaises(ValueError):
            control.source_tree(self.target, read)

    def test_legacy_ledger_block_cannot_invoke_an_older_revalidator(self):
        marker = self.root / 'active-ledger-blocked.json'
        control.save(marker, {'commit': self.before})
        with self.assertRaisesRegex(ValueError, 'versioned_checker_evidence'):
            control.execute(self.root, blocked=lambda root: True,
                            repair=lambda *args: self.fail('legacy marker invoked repair'))
        self.assertTrue(marker.exists())

    def test_entry_passes_verified_checker_identity_to_tick_and_repair(self):
        directory = self.root / 'code' / self.target
        (directory / 'ledger-revalidation.json').write_bytes(b'{"version":1}\n')
        with patch.object(control.subprocess, 'run') as run:
            with patch.object(control.time, 'monotonic_ns', return_value=5_000_000_000):
                control.invoke(directory, self.target)
            control.revalidate(directory)
        self.assertEqual(run.call_args_list[0].kwargs['env']['REPORT_CD_DRAIN_BY_NS'], '2705000000000')
        self.assertEqual(run.call_args_list[0].kwargs['env']['REPORT_CD_FORWARD_UNTIL_NS'], '5405000000000')
        self.assertNotIn('timeout', run.call_args_list[0].kwargs)
        for call in run.call_args_list:
            self.assertEqual(call.kwargs['env']['REPORT_CD_EXPECTED_SHA'], self.target)
            self.assertEqual(call.kwargs['env']['REPORT_CD_LEDGER_REVALIDATION_VERSION'], '1')

    def test_blocked_ledger_revalidates_only_with_installed_controller(self):
        control.save(self.root / 'active-ledger-blocked.json',
                     {'commit': self.before, 'checker_commit': self.before, 'ledger_revalidation_version': 1})
        verified = []
        def repair(directory):
            verified.append(directory.name)
            return self.result('deferred')
        def never(*args):
            self.fail('Unexpected external read or deployment')
        result = control.execute(self.root, prepare=never, call=never, read=never,
                                 observe=lambda *args, **kw: self.evidence,
                                 blocked=lambda root: root == self.root, repair=repair)
        self.assertEqual(verified, [self.before])
        self.assertEqual(json.loads(result.stdout)['status'], 'deferred')
        self.assertEqual(control.current_record(self.root)[0], self.old)
        self.assertFalse((self.root / 'control-pending.json').exists())

    def test_state_only_marker_checks_health_and_unbound_root_marker_keeps_intent(self):
        for wrong_checker in (False, True):
            (self.root / 'control-pending.json').unlink(missing_ok=True)
            control.save(self.root / 'control-release.json', self.old)
            state_marker_exists = False
            def call(*args):
                nonlocal state_marker_exists
                state_marker_exists = True
                if wrong_checker:
                    control.save(self.root / 'active-ledger-blocked.json',
                                 {'commit': self.before, 'checker_commit': 'c' * 40, 'ledger_revalidation_version': 1})
                return self.result('blocked', 1)
            def observe(root, *, require_health=True):
                self.assertTrue(require_health, 'untrusted block cannot waive health')
                return dict(self.evidence)
            kwargs = dict(prepare=lambda *args: self.new, call=call, observe=observe,
                          blocked=lambda root: state_marker_exists,
                          read=lambda *args: {'object': {'type': 'commit', 'sha': self.target}})
            if wrong_checker:
                with self.assertRaisesRegex(ValueError, 'does_not_bind'):
                    control.execute(self.root, **kwargs)
            else:
                self.assertEqual(control.execute(self.root, **kwargs).returncode, 1)
                self.assertEqual(control.current_record(self.root)[0], self.old)
            self.assertEqual((self.root / 'control-pending.json').exists(), wrong_checker)
            self.assertFalse((self.root / 'control-blocked.json').exists())

    def test_legacy_controller_does_not_receive_revalidation_command(self):
        with patch.object(control.subprocess, 'run') as run:
            with self.assertRaisesRegex(ValueError, 'requires_capable_controller'):
                control.revalidate(self.root / 'code' / self.before)
        run.assert_not_called()

    def test_controller_checks_drain_deadline_before_reserving_rollback(self):
        with patch.dict(publisher.os.environ, {'REPORT_CD_DRAIN_BY_NS': '5000'}):
            with patch.object(publisher.time, 'monotonic_ns', return_value=4999):
                publisher.require_drain_budget()
            with patch.object(publisher.time, 'monotonic_ns', return_value=5000):
                with self.assertRaisesRegex(publisher.Deferred, 'insufficient_application_rollback_window'):
                    publisher.require_drain_budget()

    def test_forward_deadline_does_not_consume_rollback_time(self):
        with patch.dict(publisher.os.environ, {'REPORT_CD_FORWARD_UNTIL_NS': '5000'}):
            with patch.object(publisher.time, 'monotonic_ns', return_value=5000):
                with self.assertRaisesRegex(publisher.Deferred, 'application_forward_deadline_expired'):
                    publisher.check_forward_deadline()

    def test_forward_deadline_interrupts_a_running_ledger_scan(self):
        database = self.root / 'scan.sqlite'
        with publisher.ledger_connection(database, readonly=False):
            pass
        with patch.dict(publisher.os.environ, {'REPORT_CD_FORWARD_UNTIL_NS': str(10**9)}):
            with patch.object(publisher.time, 'monotonic_ns', side_effect=[0, 10**9, 10**9]):
                with self.assertRaisesRegex(publisher.ForwardDeadline, 'application_forward_deadline_expired'):
                    with publisher.ledger_connection(database, forward=True) as conn:
                        conn.execute('WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<5000) SELECT sum(i) FROM n').fetchone()
            with publisher.ledger_connection(database) as conn:
                self.assertEqual(conn.execute('SELECT 1').fetchone(), (1,))

    def test_forward_container_reserves_time_for_its_cleanup(self):
        config = dict(validation_uid=1000, uid=1000, gid=1000, node='/node', git='/git', image='test')
        timed_out = publisher.subprocess.TimeoutExpired('fixture', 70)
        with patch.dict(publisher.os.environ, {'REPORT_CD_FORWARD_UNTIL_NS': str(100 * 10**9)}), \
                patch.object(publisher.time, 'monotonic_ns', return_value=0), \
                patch.object(publisher, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))), \
                patch.object(publisher, 'run', side_effect=timed_out) as command, \
                patch.object(publisher.subprocess, 'run', return_value=publisher.subprocess.CompletedProcess([], 0)) as cleanup:
            with self.assertRaisesRegex(publisher.ForwardDeadline, 'application_forward_deadline_expired'):
                publisher.container(config, self.root, ['test'], forward=True, probe=self.root / 'probe-fixture')
        self.assertEqual(command.call_args.kwargs['timeout'], 70)
        self.assertEqual(cleanup.call_args.kwargs['timeout'], 30)

    def test_probe_cleanup_timeout_preserves_the_forward_deadline(self):
        config = dict(validation_uid=1000, uid=1000, gid=1000, node='/node', git='/git', image='test')
        with patch.dict(publisher.os.environ, {'REPORT_CD_FORWARD_UNTIL_NS': str(100 * 10**9)}), \
                patch.object(publisher.time, 'monotonic_ns', return_value=0), \
                patch.object(publisher, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))), \
                patch.object(publisher, 'run', side_effect=publisher.subprocess.TimeoutExpired('docker run', 70)), \
                patch.object(publisher.subprocess, 'run', side_effect=publisher.subprocess.TimeoutExpired('docker rm', 30)):
            with self.assertRaises(publisher.ForwardDeadline):
                publisher.container(config, self.root, ['test'], forward=True, probe=self.root / 'probe-fixture')
        marker = json.loads((self.root / 'container-intent-probe-fixture.json').read_text())
        self.assertRegex(marker['container'], r'^report-cd-[a-f0-9]{32}$')

    def test_probe_requires_durable_container_intent_before_spawn(self):
        config = dict(validation_uid=1000, uid=1000, gid=1000, node='/node', git='/git', image='test')
        with patch.object(publisher, 'save', side_effect=OSError('no space')), \
                patch.object(publisher, 'run') as command:
            with self.assertRaisesRegex(publisher.Deferred, 'isolated_probe_intent_unavailable'):
                publisher.container(config, self.root, ['test'], forward=True, probe=self.root / 'probe-fixture')
        command.assert_not_called()

    def test_docker_transport_defers_but_confirmed_run_needs_no_cleanup_receipt(self):
        config = dict(validation_uid=1000, uid=1000, gid=1000, node='/node', git='/git', image='test')
        for failed in (True, False):
            probe = self.root / ('probe-failed' if failed else 'probe-exited')
            with self.subTest(failed=failed), \
                    patch.object(publisher, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))), \
                    patch.object(publisher, 'run', return_value='passed',
                                 side_effect=publisher.CommandFailure(125, b'Unavailable') if failed else None), \
                    patch.object(publisher.subprocess, 'run', side_effect=publisher.subprocess.TimeoutExpired('docker rm', 30)):
                if failed:
                    with self.assertRaisesRegex(publisher.Deferred, 'isolated_probe_transport_unavailable'):
                        publisher.container(config, self.root, ['test'], probe=probe)
                else:
                    self.assertEqual(publisher.container(config, self.root, ['test'], probe=probe), 'passed')
            self.assertEqual(publisher.probe_container_marker(probe).exists(), failed)

    def test_confirmed_probe_remains_valid_if_the_intent_cannot_be_removed(self):
        config = dict(validation_uid=1000, uid=1000, gid=1000, node='/node', git='/git', image='test')
        probe = self.root / 'probe-rollback'
        with patch.object(publisher, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))), \
                patch.object(publisher, 'run', return_value='passed'), \
                patch.object(type(probe), 'unlink', side_effect=OSError('file-system error')):
            self.assertEqual(publisher.container(config, self.root, ['test'], probe=probe), 'passed')
        with self.assertRaisesRegex(publisher.Deferred, 'isolated_probe_cleanup_requires_reconciliation'):
            publisher.require_closed_probes(self.root)

    @unittest.skipUnless(os.name == 'posix', 'The CD forward worker uses fork on Linux')
    def test_forward_worker_bounds_whole_read_and_reaps_it(self):
        import time

        deadline = time.monotonic_ns() + 450_100_000_000
        with patch.dict(publisher.os.environ, {'REPORT_CD_FORWARD_UNTIL_NS': str(deadline)}):
            with self.assertRaises(publisher.ForwardDeadline):
                publisher.forward_call(time.sleep, 60)
        self.assertFalse(publisher.multiprocessing.active_children())

    def test_candidate_recheck_timeout_defers_until_next_tick(self):
        for failure in (TimeoutError('GitHub read timeout'), http.client.IncompleteRead(b'{', 1),
                        json.JSONDecodeError('GitHub partial response', '{', 1)):
            with self.subTest(failure=type(failure).__name__), patch.object(publisher, 'select_candidate', side_effect=failure):
                with self.assertRaisesRegex(publisher.Deferred, 'deployment_source_recheck_unavailable'):
                    publisher.recheck_candidate(self.before)

    def test_expired_staging_releases_only_undrained_candidate(self):
        operation = self.root / 'operation'
        staged = operation / 'release'
        staged.mkdir(parents=True)
        receipt = operation / 'staged.json'
        receipt.write_text('preserve audit')
        meta = staged / '.publisher-cd-release.json'
        meta.write_text(json.dumps({'commit': self.target}))
        with self.assertRaisesRegex(ValueError, 'unexpected_deferred_staging_path'):
            publisher.discard_undrained_release(operation, self.before)
        publisher.discard_undrained_release(operation, self.target)
        self.assertFalse(staged.exists())
        self.assertEqual(receipt.read_text(), 'preserve audit')

    def test_pinned_controller_cannot_deploy_a_different_commit(self):
        (self.root / 'active.json').write_text(json.dumps({'commit': self.before}))
        config = {'control': str(self.root), 'state': str(self.root)}
        with patch.dict(publisher.os.environ, {'REPORT_CD_EXPECTED_SHA': self.target}), \
                patch.object(publisher, 'health', return_value=True), patch.object(publisher, 'snapshot'), \
                patch.object(publisher, 'select_candidate', return_value={'commit': 'c' * 40}), \
                patch.object(publisher, 'stage') as stage:
            with self.assertRaisesRegex(publisher.Deferred, 'superseded'):
                publisher._tick(config)
            stage.assert_not_called()


@unittest.skipUnless(os.name == 'posix', '完整部署校验在 Linux 执行')
class DurableFileTests(unittest.TestCase):
    def test_readonly_code_mode_survives_restrictive_service_umask(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'code.py'
            previous = os.umask(0o077)
            try:
                control.atomic(path, b'pass\n', 0o444)
            finally:
                os.umask(previous)
            self.assertEqual(path.stat().st_mode & 0o777, 0o444)
            self.assertEqual(path.read_bytes(), b'pass\n')


if __name__ == '__main__':
    unittest.main()
