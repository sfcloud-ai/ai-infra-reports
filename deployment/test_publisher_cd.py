import uuid
"""公开来源、账本防重和排空回滚边界的无副作用回归。"""

import hashlib
import base64
import datetime
import errno
import os
from contextlib import contextmanager, closing, redirect_stdout
import io
import json
from pathlib import Path
import sqlite3
import shutil
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import Mock, patch

from deployment import publisher_cd as cd
from deployment import edition_cutover_preflight


@contextmanager
def connection(path):
    """提交夹具事务并显式关闭连接，避免 Windows 留下文件锁。"""
    with closing(sqlite3.connect(path)) as database:
        with database:
            yield database


class ReportPartActivationTests(unittest.TestCase):
    def test_cutover_uses_config_selected_by_active_cd(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            active, stale = root / "active.json", root / "stale.json"
            stale.write_text(json.dumps({"state_dir": str(root), "scheduled_delivery": {"activation_date": "2026-11-21"}}))
            config = {"state_dir": str(root)}
            with patch.object(cd, "load_config", return_value={"publisher_config": str(active)}):
                active.write_text(json.dumps(config))
                self.assertIsNone(edition_cutover_preflight.scheduler_activation(root / "handoff.sqlite"))
                config["scheduled_delivery"] = {"activation_date": "2026-11-18"}
                active.write_text(json.dumps(config))
                self.assertEqual(edition_cutover_preflight.scheduler_activation(root / "handoff.sqlite"), "2026-11-18")
                with self.assertRaisesRegex(ValueError, "configuration_is_not_active"):
                    edition_cutover_preflight.scheduler_activation(root / "handoff.sqlite", stale)

    def test_cutover_before_main_advances_requires_exact_original_receipt(self):
        with closing(sqlite3.connect(':memory:')) as db:
            db.execute('CREATE TABLE jobs(id TEXT,hash TEXT,phase TEXT,detail TEXT)')
            db.execute('CREATE TABLE research_control_runs(request_id TEXT,report_date TEXT,permit TEXT)')
            db.execute('CREATE TABLE research_page_rounds(request_id TEXT,run_id TEXT,permit TEXT)')
            pause = '1795000100.000000'
            def check():
                edition_cutover_preflight.check(db, pause)
            with self.assertRaisesRegex(ValueError,'slack_intake_watermark_required'):
                check()
            db.execute('CREATE TABLE publisher_intake_scan(id INTEGER,watermark TEXT,upper_bound TEXT,page_cursor TEXT)')
            with self.assertRaisesRegex(ValueError,'drain_slack_intake'):
                check()
            db.execute("INSERT INTO publisher_intake_scan VALUES(1,?,NULL,NULL)", (pause,))
            check()
            db.execute('INSERT INTO research_control_runs VALUES (?,?,?)', ('original','2026-11-18',json.dumps({'bundle_sha256':'a'*64})))
            with self.assertRaisesRegex(ValueError,'settle_original_permit'):
                check()
            def detail(digest):
                return json.dumps({'commit':'c'*40,'proof':{'publication_status':'verified','commit':'c'*40,'bundle_sha256':digest}})
            db.execute('INSERT INTO jobs VALUES (?,?,?,?)', ('original','b'*64,'receipt_sent',detail('b'*64)))
            with self.assertRaisesRegex(ValueError,'settle_original_permit'):
                check()
            db.execute(cd.JOB_REPLACEMENT_SCHEMA)
            db.execute("INSERT INTO job_replacement_audit VALUES(?,?,?,?,?,?,?,?,?,?)",
                       ('original','a'*64,'1795000000.000000',b'original','received','{}','b'*64,'c'*40,'2026-11-18','authorized correction'))
            check()
            db.execute("UPDATE jobs SET detail=?", (detail('d'*64),))
            with self.assertRaisesRegex(ValueError,'settle_original_permit'):
                check()
            db.execute("UPDATE jobs SET hash=?,detail=?", ('a'*64,detail('a'*64)))
            check()
            db.execute("UPDATE research_control_runs SET report_date='2026-11-19'")
            db.execute("INSERT INTO research_page_rounds VALUES ('revision','original',NULL)")
            db.execute("CREATE TABLE research_control_ops(request_id TEXT,operation_id TEXT,kind TEXT,phase TEXT)")
            db.execute("INSERT INTO research_control_ops VALUES ('original','op','model','intent')")
            with self.assertRaisesRegex(ValueError,'settle_original_page_dispatch'):
                check()
            db.execute("UPDATE research_control_ops SET phase='unknown'")
            with self.assertRaisesRegex(ValueError,'settle_original_page_dispatch'):
                check()
            db.execute("UPDATE research_control_ops SET kind='native'")
            with self.assertRaisesRegex(ValueError,'settle_original_page_dispatch'):
                check()
            db.execute("CREATE TABLE research_control_commands(request_id TEXT,command_id TEXT,bytes BLOB,result TEXT)")
            db.execute("CREATE TABLE research_archives(request_id TEXT,hash TEXT,file_id TEXT,source_ts TEXT,bytes BLOB)")
            archive = b"original"
            digest = hashlib.sha256(archive).hexdigest()
            for key, action, args, result in [
                ("begin", "archive_recovery_begin", dict(operation_id="op", archive_sha256=digest, file_id="F1", total_bytes=len(archive)), {}),
                ("commit", "archive_recovery_commit", dict(recovery_id="begin"), {"recovery": {"source_ts": pause}}),
            ]:
                db.execute("INSERT INTO research_control_commands VALUES('original',?,?,?)",
                           (key, json.dumps(dict(action=action,args=args)), json.dumps(dict(status="committed",**result))))
            db.execute("INSERT INTO research_archives VALUES('original',?,'F1',?,?)", (digest,pause,archive))
            check()
            db.execute("UPDATE research_archives SET bytes=?", (b"modified",))
            with self.assertRaisesRegex(ValueError,'settle_original_page_dispatch'):
                check()
            db.execute("UPDATE research_control_ops SET phase='acknowledged'")
            check()
            db.execute('CREATE TABLE research_control_events(phase TEXT,bytes BLOB)')
            db.execute('INSERT INTO research_control_events VALUES (?,?)', ('pending',b'{"action":"page_permit"}'))
            with self.assertRaisesRegex(ValueError,'settle_original_permit_command'):
                check()
            db.execute("UPDATE research_control_events SET phase='sent'")
            db.execute('CREATE TABLE slack_submission_events(phase TEXT)')
            db.execute("INSERT INTO slack_submission_events VALUES ('pending')")
            with self.assertRaisesRegex(ValueError,'settle_original_intake'):
                check()
            db.execute("UPDATE slack_submission_events SET phase='done'")
            db.execute("UPDATE publisher_intake_scan SET watermark='1795000000.000000',upper_bound='1795000300.000000',page_cursor='more'")
            with self.assertRaisesRegex(ValueError,'drain_slack_intake'):
                edition_cutover_preflight.check(db,'1795000100.000000')
            db.execute("UPDATE publisher_intake_scan SET upper_bound=NULL,page_cursor=NULL")
            with self.assertRaisesRegex(ValueError,'drain_slack_intake'):
                edition_cutover_preflight.check(db,'1795000100.000000')
            db.execute("UPDATE publisher_intake_scan SET watermark='1795000300.000000'")
            edition_cutover_preflight.check(db,'1795000100.000000')
            db.execute('CREATE TABLE scheduled_handoffs(request_id TEXT,binding TEXT,phase TEXT,result TEXT)')
            db.execute("UPDATE jobs SET detail=json_set(detail,'$.proof.edition','2026-11-18/r1')")
            edition_cutover_preflight.check(db,pause,"2026-11-19")
            with self.assertRaisesRegex(ValueError,'settle_original_scheduler_admission'):
                edition_cutover_preflight.check(db,pause,"2026-11-18")
            db.execute("INSERT INTO scheduled_handoffs VALUES ('original','{}','complete',NULL)")
            edition_cutover_preflight.check(db,pause,"2026-11-18")
            db.execute("DELETE FROM scheduled_handoffs")
            db.execute("INSERT INTO scheduled_handoffs VALUES ('original','{}','admission_pending',NULL)")
            with self.assertRaises(cd.Deferred):
                edition_cutover_preflight.check(db,'1795000100.000000')

    @unittest.skipUnless(os.name == 'posix', 'Linux deployment lock')
    def test_competing_deployment_and_activation_defer_without_mutating(self):
        import fcntl
        archive = ['receive-host-archive','a'*40,'morning-20261124-r1','operation','FORIGINAL','b'*64,'1795000100.000000']
        cases = [(['tick'], 'deployment.lock'), (['enable-report-parts', 'a'*40], 'control-entry.lock'),
                 (archive, 'control-entry.lock'), (archive, 'deployment.lock')]
        with tempfile.TemporaryDirectory() as directory:
            for args, name in cases:
                with self.subTest(args=args), (Path(directory) / name).open('wb') as owner:
                    fcntl.flock(owner, fcntl.LOCK_EX)
                    output = io.StringIO()
                    with patch.object(cd.sys, 'argv', ['publisher_cd.py', *args]), patch.object(cd.os, 'getuid', return_value=0), patch.object(cd, 'load_config', return_value={'control': directory}), patch.object(cd, 'tick') as tick, patch.object(cd, 'enable_report_parts') as activate, redirect_stdout(output):
                        cd.main()
                    tick.assert_not_called()
                    activate.assert_not_called()
                    self.assertEqual(json.loads(output.getvalue()), dict(status='deferred', reason='deployment_lock_busy'))

    def test_only_the_confirmed_healthy_release_can_install_the_store(self):
        commit = 'a' * 40
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            release = root / 'releases' / commit
            (release / 'deployment').mkdir(parents=True)
            shutil.copyfile(cd.__file__, release / 'deployment/publisher_cd.py')
            control = root / 'control'
            control.mkdir()
            config = dict(base=str(root), control=str(control), node='/node', publisher_config='/publisher.json', uid=1001, gid=1002)
            active = control / 'active.json'
            active.write_text(json.dumps({'commit': 'b' * 40}))
            service = dict(ActiveState='active', SubState='running', WorkingDirectory=str(release), MainPID='15')
            result = subprocess.CompletedProcess([], 0, b'{"installed":true}', b'')
            with patch.object(cd, 'properties', return_value=service), patch.object(cd, 'health', return_value=False) as healthy, patch.object(cd.subprocess, 'run', return_value=result) as start:
                with self.assertRaisesRegex(ValueError, 'active_release'):
                    cd.enable_report_parts(config, commit)
                active.write_text(json.dumps({'commit': commit}))
                for name in ('pending.json', 'control-pending.json'):
                    (control / name).touch()
                    with self.assertRaisesRegex(ValueError, 'active_release'):
                        cd.enable_report_parts(config, commit)
                    (control / name).unlink()
                for name in ('blocked.json', 'control-blocked.json'):
                    (control / name).write_text(json.dumps({'commit': commit}))
                    with self.assertRaisesRegex(ValueError, 'active_release'):
                        cd.enable_report_parts(config, commit)
                    (control / name).write_text(json.dumps({'commit': 'b' * 40}))
                pointer = control / 'control-release.json'
                pointer.write_text(json.dumps({'commit': 'b' * 40, 'files': {}}))
                with self.assertRaisesRegex(ValueError, 'controller_release'):
                    cd.enable_report_parts(config, commit)
                pointer.write_text(json.dumps({'commit': commit, 'files': {'publisher_cd.py': cd.digest(Path(cd.__file__))}}))
                with self.assertRaisesRegex(cd.Deferred, 'healthy_release'):
                    cd.enable_report_parts(config, commit)
                start.assert_not_called()
                healthy.return_value = True
                self.assertEqual(cd.enable_report_parts(config, commit), dict(status='report_parts_enabled', commit=commit, installed=True))
                self.assertEqual(start.call_args.kwargs['cwd'], release)
                self.assertEqual(start.call_args.args[0][:5], ['/usr/bin/setpriv', '--reuid=1001', '--regid=1002', '--clear-groups', '--no-new-privs'])
                result.stdout = b'{"lock_busy":true}'
                with self.assertRaisesRegex(cd.Deferred, 'publisher_ledger_lock_busy'):
                    cd.enable_report_parts(config, commit)
                start.side_effect = subprocess.CalledProcessError(1, 'node')
                with self.assertRaises(subprocess.CalledProcessError):
                    cd.enable_report_parts(config, commit)


    def test_offline_archive_requires_stopped_bound_service_and_requests_locked_settlement_check(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            commit = 'a' * 40
            release = root / 'releases' / commit
            (release / 'deployment').mkdir(parents=True)
            (release / 'deployment/publisher_cd.py').write_bytes(Path(cd.__file__).read_bytes())
            (root / 'active.json').write_text(json.dumps({'commit': commit}))
            config = {name: directory for name in ('base', 'state', 'control')}
            config.update(node=directory, publisher_config=str(root / 'publisher.json'), uid=996, gid=997)
            node = str(root / 'bin/node')
            argv = [node, 'scripts/publisher-service.mjs', config['publisher_config'], '--live']
            service = {'ActiveState': 'inactive', 'SubState': 'dead', 'MainPID': '0',
                       'WorkingDirectory': str(release), 'NeedDaemonReload': 'no', 'User': 'publisher', 'Group': 'publisher',
                       'Restart': 'no', 'ReadWritePaths': directory, 'NoNewPrivileges': 'yes', 'ProtectSystem': 'strict', 'ProtectHome': 'yes'}
            with patch.object(cd, 'properties', return_value=service), patch.object(cd, 'run') as bus, \
                    patch.object(cd, 'run_admin') as admin, patch.dict('sys.modules', pwd=Mock(), grp=Mock()) as modules:
                modules['pwd'].getpwnam.return_value.pw_uid = config['uid']
                modules['grp'].getgrnam.return_value.gr_gid = config['gid']
                command = [node, argv, False]
                bus.return_value = json.dumps({'data': [command]})
                with self.assertRaises(cd.Deferred):
                    cd.active_admin_release(config, commit)
                self.assertEqual(cd.active_admin_release(config, commit, stopped=True), release)
                cd.receive_host_archive(config, commit, 'original', 'operation', 'FTEST', 'a'*64, '1795000100.000000')
                self.assertEqual(admin.call_args.args[3][-1], directory)
                for account, attribute, expected in ((modules['pwd'].getpwnam, 'pw_uid', config['uid']),
                                                      (modules['grp'].getgrnam, 'gr_gid', config['gid'])):
                    setattr(account.return_value, attribute, expected + 1)
                    with self.assertRaisesRegex(ValueError, 'publisher_service_account_changed'):
                        cd.active_admin_release(config, commit, stopped=True)
                    setattr(account.return_value, attribute, expected)
                with patch.dict(service, ReadWritePaths='other-state'):
                    with self.assertRaisesRegex(ValueError, 'publisher_unit_binding_changed'):
                        cd.active_admin_release(config, commit, stopped=True)
                for commands in ([[node, [*argv[:2], 'other.json', '--live'], False]],
                                 [['other-node', argv, False]], [command, command]):
                    bus.return_value = json.dumps({'data': commands})
                    with self.assertRaisesRegex(cd.Deferred, 'publisher_config_differs'):
                        cd.active_admin_release(config, commit, stopped=True)
                bus.return_value = json.dumps({'data': [command]})
                service['NeedDaemonReload'] = 'yes'
                with self.assertRaisesRegex(cd.Deferred, 'publisher_config_differs'):
                    cd.active_admin_release(config, commit, stopped=True)
                service['MainPID'] = '72'
                with self.assertRaisesRegex(cd.Deferred, 'publisher_must_be_stopped'):
                    cd.active_admin_release(config, commit, stopped=True)
                with patch.dict(service, ActiveState='active', SubState='running', NeedDaemonReload='no'):
                    with self.assertRaisesRegex(cd.Deferred, 'publisher_must_be_stopped'):
                        cd.receive_host_archive(config, commit, 'original', 'operation', 'FTEST', 'a'*64, '1795000100.000000')

    def test_revision_capability_detects_original_bundle_and_submission(self):
        with closing(sqlite3.connect(':memory:')) as database:
            database.execute('CREATE TABLE jobs(bytes BLOB)')
            database.execute('INSERT INTO jobs VALUES (?)', (b'{"files":[]}',))
            self.assertFalse(cd.revision_runtime_required(database))
            raw=json.dumps({'files':[{'path':'reports/2026-11-01/report.json','base64':base64.b64encode(b'{"schema_version":"1.1"}').decode()}]}).encode()
            database.execute('UPDATE jobs SET bytes=?', (raw,))
            self.assertTrue(cd.revision_runtime_required(database))
            database.execute('DELETE FROM jobs')
            database.execute('CREATE TABLE slack_submission_events(kind TEXT)')
            database.execute("INSERT INTO slack_submission_events VALUES ('revision')")
            self.assertTrue(cd.revision_runtime_required(database))

    def test_full_ready_page_schema_requires_compatible_rollback_without_tables(self):
        with closing(sqlite3.connect(':memory:')) as database:
            database.execute('CREATE TABLE jobs(bytes BLOB)')
            self.assertFalse(cd.page_runtime_required(database))
            report = dict(schema_version='1.2', revision=1, page_delivery=dict(previous=None, added=[], pending=[]))
            raw = json.dumps(dict(files=[dict(path='reports/2026-11-13/report.json', base64=base64.b64encode(json.dumps(report).encode()).decode())])).encode()
            database.execute('INSERT INTO jobs VALUES (?)', (raw,))
            self.assertTrue(cd.page_runtime_required(database))
            self.assertTrue(cd.revision_runtime_required(database))
            self.assertIsNone(database.execute("SELECT 1 FROM sqlite_master WHERE name='research_page_rounds'").fetchone())

    def test_skipped_and_superseded_require_bound_terminal_evidence(self):
        with closing(sqlite3.connect(':memory:')) as database:
            database.execute(cd.SCHEDULED_SCHEMA['scheduled_handoffs'])
            def insert(revision, phase, status, **extra):
                identity = {'request_id': f'morning-20261101-r{revision}', 'report_date': '2026-11-01', 'report_commit': 'a'*40, 'bundle_sha256': str(revision)*64}
                result = {**identity, 'phase': phase, 'status': status, **extra}
                database.execute('INSERT INTO scheduled_handoffs VALUES (?,?,?,?,0)', (identity['request_id'], json.dumps(identity), phase, json.dumps(result)))
            for revision, phase in ((4, 'policy_rejected'), (5, 'awaiting_first_delivery')):
                insert(revision, phase, 'rejected', error='first_notice_requires_all_six_articles')
            self.assertTrue(cd.first_notice_rejection_runtime_required(database))
            cd.require_settled_scheduled(database)
            database.execute("UPDATE scheduled_handoffs SET result=json_set(result,'$.error','unverified') WHERE phase='policy_rejected'")
            with self.assertRaises(cd.Deferred):
                cd.require_settled_scheduled(database)
            database.execute("DELETE FROM scheduled_handoffs")
            self.assertFalse(cd.first_notice_rejection_runtime_required(database))
            insert(2, 'skipped', 'skipped', delivery_kind='web_only', report_revision=2, parts_total=0, parts_sent=0, images=[])
            cd.require_settled_scheduled(database)
            insert(1, 'superseded', 'queued', superseded_by='morning-20261101-r3', parts_total=2, parts_sent=0)
            with self.assertRaises(cd.Deferred):
                cd.require_settled_scheduled(database)
            insert(3, 'complete', 'sent', delivery_kind='initial', report_revision=3, parts_total=2, parts_sent=2,
                   images=[{'file_id': 'scheduled-poster', 'status': 'sent', 'error': None}])
            cd.require_settled_scheduled(database)
            original = database.execute("SELECT result FROM scheduled_handoffs WHERE request_id='morning-20261101-r2'").fetchone()[0]
            for field, value in [('status', 'sent'), ('parts_total', 1), ('bundle_sha256', 'x'*64)]:
                changed = json.loads(original); changed[field] = value
                database.execute("UPDATE scheduled_handoffs SET result=? WHERE request_id='morning-20261101-r2'", (json.dumps(changed),))
                with self.assertRaises(cd.Deferred):
                    cd.require_settled_scheduled(database)
            database.execute("UPDATE scheduled_handoffs SET result=? WHERE request_id='morning-20261101-r2'", (original,))
            database.execute("UPDATE scheduled_handoffs SET phase='observed' WHERE request_id='morning-20261101-r3'")
            with self.assertRaises(cd.Deferred):
                cd.require_settled_scheduled(database)


class SourceTests(unittest.TestCase):
    def setUp(self):
        self.before, self.target = "a" * 40, "b" * 40
        self.run = {"id": 10, "run_attempt": 1, "head_sha": self.target, "head_branch": "main",
                    "event": "push", "path": ".github/workflows/validate.yml",
                    "repository": {"full_name": cd.REPOSITORY}, "status": "completed", "conclusion": "success"}
        self.comparison = {"status": "ahead", "base_commit": {"sha": self.before}, "merge_base_commit": {"sha": self.before}}

    def api(self, path):
        if path == "/git/ref/heads/main":
            return {"object": {"type": "commit", "sha": self.target}}
        if path.startswith("/compare/"):
            return self.comparison
        self.assertIn("head_sha=" + self.target, path)
        return {"workflow_runs": [self.run]}

    def test_only_exact_main_push_ci_authorizes_forward_update(self):
        self.assertEqual(cd.select_candidate(self.before, self.api), {"commit": self.target, "run_id": 10, "run_attempt": 1})
        for field, value in (("head_sha", self.before), ("head_branch", "topic"), ("event", "pull_request"),
                             ("path", ".github/workflows/unrelated.yml"), ("repository", {"full_name": "other/repo"}),
                             ("status", "in_progress"), ("conclusion", "skipped")):
            with self.subTest(field=field), patch.dict(self.run, {field: value}):
                with self.assertRaises(cd.Deferred):
                    cd.select_candidate(self.before, self.api)

    def test_diverged_or_backwards_main_is_not_deployed(self):
        for value in ("behind", "diverged", "identical"):
            with patch.dict(self.comparison, {"status": value}):
                with self.assertRaisesRegex(ValueError, "forward_only"):
                    cd.select_candidate(self.before, self.api)
        with patch.dict(self.comparison, {"merge_base_commit": {"sha": "c" * 40}}):
            with self.assertRaisesRegex(ValueError, "forward_only"):
                cd.select_candidate(self.before, self.api)

    def test_later_failed_rerun_cannot_reuse_older_success(self):
        good = dict(self.run)
        bad = {**self.run, "run_attempt": 2, "conclusion": "failure"}
        original = self.api
        def api(path):
            return {"workflow_runs": [good, bad]} if "/runs?" in path else original(path)
        with self.assertRaisesRegex(cd.Deferred, "not_successful"):
            cd.select_candidate(self.before, api)

    def archive(self, extra=None):
        data = io.BytesIO()
        prefix = "ai-infra-reports-" + self.target + "/"
        with tarfile.open(fileobj=data, mode="w:gz") as archive:
            for name in ("package.json", "package-lock.json", "scripts/publisher-service.mjs"):
                info = tarfile.TarInfo(prefix + name)
                info.size = 2
                archive.addfile(info, io.BytesIO(b"{}"))
            if extra is not None:
                archive.addfile(extra, io.BytesIO(b"x" * extra.size))
        return data.getvalue()

    def test_archive_rejects_links_traversal_duplicates_and_wrong_commit(self):
        self.assertEqual(len(cd.archive_files(self.archive(), self.target)), 3)
        prefix = "ai-infra-reports-" + self.target + "/"
        for name, kind in ((prefix + "../escape", tarfile.REGTYPE), ("/escape", tarfile.REGTYPE),
                           (prefix + "package.json", tarfile.REGTYPE), (prefix + "link", tarfile.SYMTYPE),
                           (prefix + "hard", tarfile.LNKTYPE), (prefix + "pipe", tarfile.FIFOTYPE),
                           (prefix + "node_modules/foreign", tarfile.REGTYPE)):
            with self.subTest(name=name):
                info = tarfile.TarInfo(name)
                info.type = kind
                info.linkname = "/outside"
                with self.assertRaises(ValueError):
                    cd.archive_files(self.archive(info), self.target)
        with self.assertRaises(ValueError):
            cd.archive_files(self.archive(), self.before)


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.database = self.root / "handoff.sqlite"
        if os.name == 'nt':
            # These fixtures exercise portable probe decisions. Linux covers the durable POSIX writer.
            save = patch.object(cd, 'save', side_effect=lambda path, value: path.write_text(json.dumps(value)))
            save.start()
            self.addCleanup(save.stop)
        with connection(self.database) as database:
            database.executescript("CREATE TABLE scope(id INTEGER PRIMARY KEY,value TEXT);INSERT INTO scope VALUES(1,'pinned');"
                "CREATE TABLE jobs(id TEXT PRIMARY KEY,phase TEXT,bytes BLOB);INSERT INTO jobs VALUES('report','receipt_sent','{}');"
                "CREATE TABLE notices(id TEXT PRIMARY KEY,phase TEXT);"
                "CREATE TABLE notice_commands(id TEXT PRIMARY KEY,phase TEXT);")

    def intake(self):
        with connection(self.database) as database:
            for sql in cd.INTAKE_SCHEMA.values():
                database.execute(sql)
            database.execute("INSERT INTO publisher_intake_scan VALUES(1,?,?,NULL,NULL)", ("a" * 64, "1793448000.000001"))

    def test_settlement_only_validates_schema_and_jobs_without_encoding_history(self):
        with connection(self.database) as database:
            database.execute('UPDATE jobs SET bytes=zeroblob(1048576)')
        with patch.object(cd.base64, 'b64encode', side_effect=AssertionError('encoded historical bytes')):
            self.assertIsNone(cd.snapshot(self.database, fingerprint=False))
            with connection(self.database) as database:
                database.execute("UPDATE jobs SET phase='received'")
            with self.assertRaises(cd.Deferred):
                cd.snapshot(self.database, fingerprint=False)
            with connection(self.database) as database:
                database.execute('CREATE TABLE unsupported(value)')
            with self.assertRaisesRegex(ValueError, 'unsupported_ledger_schema'):
                cd.snapshot(self.database, fingerprint=False)

    def test_settlement_only_checks_sqlite_integrity(self):
        with connection(self.database) as database:
            # Persist an index ordered differently from the reader's standard collation.
            database.create_collation('NOCASE', lambda left, right: (left < right) - (left > right))
            database.execute("INSERT INTO jobs VALUES ('extra','receipt_sent','{}')")
            database.execute('CREATE INDEX job_order ON jobs(id COLLATE NOCASE)')
        with self.assertRaisesRegex(ValueError, 'ledger_integrity'):
            cd.snapshot(self.database, fingerprint=False)

    def test_old_revision_reader_is_rejected_before_candidate_state_open(self):
        node=shutil.which('node')
        if node is None:
            self.skipTest('Node is required for candidate rejection check')
        raw=json.dumps({'files':[{'path':'reports/2026-11-01/report.json','base64':base64.b64encode(b'{"schema_version":"1.1"}').decode()}]}).encode()
        with connection(self.database) as database:
            database.execute('UPDATE jobs SET bytes=?', (raw,))
        scripts=self.root/'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export function validateConfig(){throw Error('config_opened')}")
        config_file=self.root/'publisher.json';config_file.write_text('{}')
        operation=self.root/'operation';operation.mkdir()
        config={'state':str(self.root),'publisher_config':str(config_file),'uid':996,'gid':996}
        before=cd.snapshot(self.database)
        def probe(config,release,arguments,**kwargs):
            result=subprocess.run([node,'--input-type=module','-e',arguments[-1]],cwd=release,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('revision_ledger_requires_compatible_release',result.stderr)
            self.assertNotIn('state_opened',result.stderr)
            self.assertNotIn('config_opened',result.stderr)
            raise ValueError('expected_old_reader_rejection')
        with patch.object(cd,'container',side_effect=probe),patch.object(cd,'legacy_dependency_mount',return_value=[]),patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'expected_old_reader_rejection'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def test_intake_empty_completed_scan_and_every_column_is_fingerprinted(self):
        self.intake()
        empty = cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("INSERT INTO publisher_inbox VALUES('ts','report','F123','hash','admitted',3,42,100,'historic')")
        self.assertNotEqual(cd.snapshot(self.database), empty)
        for table, column, value in [("publisher_intake_scan", "scope", "b" * 64),
                ("publisher_intake_scan", "watermark", "1793448000.000002"),
                *[("publisher_inbox", column, value) for column, value in
                  [("source_ts", "ts2"), ("request_id", "report2"), ("file_id", "F124"), ("hash", "hash2"),
                   ("attempts", 4), ("next_at", 43), ("last_attempt", 101), ("diagnostic", "changed")]]]:
            before = cd.snapshot(self.database)
            with connection(self.database) as database:
                database.execute("UPDATE " + table + " SET " + column + "=?", (value,))
            self.assertNotEqual(cd.snapshot(self.database), before, column)

    def test_intake_pending_unknown_partial_and_late_read_commands_defer(self):
        self.intake()
        with connection(self.database) as database:
            database.execute("INSERT INTO publisher_inbox(source_ts,request_id,file_id,hash) VALUES('ts','report','F123','hash')")
        for phase in ('pending', 'unknown'):
            with connection(self.database) as database:
                database.execute('UPDATE publisher_inbox SET phase=?', (phase,))
            with self.assertRaises(cd.Deferred):
                cd.snapshot(self.database)
            cd.snapshot(self.database, settled=False)
        with connection(self.database) as database:
            database.execute("UPDATE publisher_inbox SET phase='admitted'")
        for sql in ["UPDATE publisher_intake_scan SET upper_bound='1793449000.000001'",
                    "UPDATE publisher_intake_scan SET upper_bound=NULL,page_cursor='cursor'"]:
            before = cd.snapshot(self.database, settled=False)
            with connection(self.database) as database:
                database.execute(sql)
            with self.assertRaisesRegex(cd.Deferred, 'unfinished_intake_scan'):
                cd.snapshot(self.database)
            self.assertNotEqual(cd.snapshot(self.database, settled=False), before)
        with connection(self.database) as database:
            database.execute('UPDATE publisher_intake_scan SET page_cursor=NULL')
            database.execute(cd.SCHEDULED_SCHEMA['scheduled_status_replies'])
            database.execute("INSERT INTO scheduled_status_replies VALUES('ts','hash','queued','query',NULL,0)")
        with self.assertRaises(cd.Deferred):
            cd.snapshot(self.database)
        before = cd.snapshot(self.database, settled=False)
        with connection(self.database) as database:
            database.execute("UPDATE scheduled_status_replies SET phase='sent',reply_ts='reply'")
        self.assertNotEqual(cd.snapshot(self.database), before)

    def test_ledger_revalidation_keeps_failed_inbox_check_until_fixed(self):
        self.intake()
        state = self.root
        control = self.root / 'control'
        control.mkdir()
        with connection(self.database) as database:
            database.execute("INSERT INTO publisher_inbox(source_ts,request_id,file_id,hash) VALUES('1','pending','FA','a')")
            database.execute("INSERT INTO publisher_inbox(source_ts,request_id,file_id,hash,phase,diagnostic)"
                             " VALUES('2','fenced','FB','b','fenced','{')")
        markers = [directory / 'active-ledger-blocked.json' for directory in (state, control)]
        with patch.object(cd, 'publisher_ledger_lock', side_effect=lambda db: closing(Mock())), \
                patch.object(cd, 'atomic', side_effect=lambda path, data: path.write_bytes(data)), \
                patch.object(cd, 'sync_ledger_marker_directory'):
            with self.assertRaises(json.JSONDecodeError):
                cd.validate_active_ledger(control, self.database, "a" * 40)
            self.assertTrue(all(marker.exists() for marker in markers))
            with self.assertRaises(json.JSONDecodeError):
                cd.validate_active_ledger(control, self.database, "a" * 40, settled=False)
            self.assertTrue(all(marker.exists() for marker in markers))
            with connection(self.database) as database:
                database.execute("UPDATE publisher_inbox SET diagnostic='{}' WHERE phase='fenced'")
            original_unlink = Path.unlink
            def interrupted(path, *args, **kwargs):
                if path == markers[0]:
                    raise PermissionError("simulated worker marker cleanup interruption")
                return original_unlink(path, *args, **kwargs)
            with patch.object(Path, 'unlink', interrupted):
                with self.assertRaises(PermissionError):
                    cd.validate_active_ledger(control, self.database, "a" * 40, settled=False)
            self.assertTrue(all(marker.exists() for marker in markers))
            cd.validate_active_ledger(control, self.database, "a" * 40, settled=False)
            self.assertTrue(all(not marker.exists() for marker in markers))
            with self.assertRaises(cd.Deferred):
                cd.validate_active_ledger(control, self.database, "a" * 40)

    def test_legacy_entry_or_marker_requires_verified_recovery(self):
        version = {"REPORT_CD_EXPECTED_SHA": "b" * 40, "REPORT_CD_LEDGER_REVALIDATION_VERSION": "1"}
        (self.root / "active.json").write_text(json.dumps({"commit": "a" * 40}))
        marker = self.root / "active-ledger-blocked.json"
        marker.write_text(json.dumps({"commit": "a" * 40}))
        config = {"control": str(self.root), "state": str(self.root)}
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(cd.Deferred, "control_entry_requires_ledger_revalidation_upgrade"):
                cd.verified_control_entry_checker()
        with patch.dict(os.environ, version), patch.object(cd, 'admin_path'), \
                patch.object(cd, 'validate_active_ledger') as verify:
            with self.assertRaisesRegex(ValueError, "versioned_checker_evidence"):
                cd.revalidate_blocked_ledger(config)
            verify.assert_not_called()
            self.assertTrue(marker.exists())
            marker.write_text(json.dumps({"commit": "a"*40, "checker_commit": "b"*40,
                                          "ledger_revalidation_version": 1}))
            cd.revalidate_blocked_ledger(config)
            verify.assert_called_once_with(self.root, self.database, "a" * 40, settled=False)

    def test_intake_exact_schema_and_scope_required_even_for_unsettled_snapshot(self):
        for sql in ['DROP TABLE publisher_inbox', 'DROP TABLE publisher_intake_scan',
                    'DELETE FROM publisher_intake_scan', "UPDATE publisher_intake_scan SET scope='invalid'",
                    'DROP INDEX publisher_inbox_request',
                    'DROP INDEX publisher_inbox_request; CREATE INDEX publisher_inbox_request ON publisher_inbox(hash)',
                    'CREATE INDEX extra ON publisher_inbox(hash)',
                    'ALTER TABLE publisher_inbox ADD COLUMN extra TEXT',
                    'CREATE TRIGGER extra AFTER UPDATE ON publisher_intake_scan BEGIN DELETE FROM jobs; END']:
            with self.subTest(sql=sql):
                with connection(self.database) as database:
                    database.executescript('DROP TABLE IF EXISTS publisher_inbox; DROP TABLE IF EXISTS publisher_intake_scan;')
                self.intake()
                with connection(self.database) as database:
                    database.executescript(sql)
                for settled in (True, False):
                    with self.assertRaisesRegex(ValueError, 'intake|unsupported_ledger_object'):
                        cd.snapshot(self.database, settled=settled)

    def test_row_mutation_with_identical_counts_is_detected(self):
        before = cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("UPDATE jobs SET bytes=X'0201'")
        self.assertNotEqual(cd.snapshot(self.database), before)

    def replacement_audit(self, database):
        # Match the one-time recovery CREATE exactly, including SQLite's removal
        # of IF NOT EXISTS in sqlite_master. The old unknown phase is history.
        database.execute(cd.JOB_REPLACEMENT_SCHEMA.replace("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ", 1))
        original = b"\x00\xfforiginal bundle bytes\n"
        database.execute("INSERT INTO job_replacement_audit VALUES(?,?,?,?,?,?,?,?,?,?)",
                         ("report", hashlib.sha256(original).hexdigest(), "1793749034.937879",
                          original, "proposal_unknown", "{}", "a" * 64, "b" * 40,
                          "2026-11-04T00:34:33.000Z", "authorized correction before publication"))
        return original

    def test_exact_replacement_audit_schema_preserves_complete_original_bytes(self):
        without = cd.snapshot(self.database)
        with connection(self.database) as database:
            original = self.replacement_audit(database)
            self.assertEqual(database.execute("SELECT sql FROM sqlite_master WHERE name='job_replacement_audit'").fetchone()[0],
                             cd.JOB_REPLACEMENT_SCHEMA)
        before = cd.snapshot(self.database)
        self.assertNotEqual(before, without)
        with connection(self.database) as database:
            self.assertEqual(database.execute("SELECT original_bytes FROM job_replacement_audit").fetchone()[0], original)
            database.execute("UPDATE job_replacement_audit SET original_bytes=?", (original.replace(b"\xff", b"\xfe"),))
        # Same row count, schema and byte length: every original byte still
        # participates in the snapshot rather than only the recorded hash.
        self.assertNotEqual(cd.snapshot(self.database), before)

    def test_replacement_audit_rejects_changed_schema_and_additional_constraints(self):
        variants = [cd.JOB_REPLACEMENT_SCHEMA.replace("original_bytes BLOB", "original_bytes TEXT"),
                    cd.JOB_REPLACEMENT_SCHEMA.replace("request_id TEXT NOT NULL", "request_id TEXT"),
                    cd.JOB_REPLACEMENT_SCHEMA.replace("PRIMARY KEY(request_id, original_hash)", "PRIMARY KEY(request_id)"),
                    cd.JOB_REPLACEMENT_SCHEMA.replace("reason TEXT NOT NULL", "reason TEXT NOT NULL, extra TEXT")]
        for sql in variants:
            with self.subTest(sql=sql):
                with connection(self.database) as database:
                    database.execute("DROP TABLE IF EXISTS job_replacement_audit")
                    database.execute(sql)
                with self.assertRaisesRegex(ValueError, "unsupported_job_replacement_schema"):
                    cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("DROP TABLE job_replacement_audit")
            self.replacement_audit(database)
            database.execute("CREATE UNIQUE INDEX foreign_replacement_constraint ON job_replacement_audit(replacement_hash)")
        with self.assertRaisesRegex(ValueError, "unsupported_job_replacement_schema"):
            cd.snapshot(self.database)

    def test_compatibility_probe_retains_audit_and_detects_any_original_byte_change(self):
        with connection(self.database) as database:
            original = self.replacement_audit(database)
        config_file = self.root / "publisher.json"
        config_file.write_text('{}')
        operation = self.root / "operation"
        operation.mkdir()
        config = {"state": str(self.root), "publisher_config": str(config_file), "uid": 996, "gid": 996}
        before = cd.snapshot(self.database)
        def copied_database(kwargs):
            mount = kwargs["extra"][1]
            prefix, suffix = "type=bind,src=", ",dst=/probe"
            self.assertTrue(mount.startswith(prefix) and mount.endswith(suffix))
            return Path(mount[len(prefix):-len(suffix)]) / "handoff.sqlite"
        def probe(config, release, arguments, **kwargs):
            with connection(copied_database(kwargs)) as database:
                self.assertEqual(database.execute("SELECT original_bytes FROM job_replacement_audit").fetchone()[0], original)
                database.execute("INSERT OR IGNORE INTO scope VALUES(1,'pinned')")
        with patch.object(cd, "container", side_effect=probe), \
                patch.object(cd, "legacy_dependency_mount", return_value=[]), patch.object(os, "chown", create=True):
            cd.compatibility(config, self.root, operation, before)
        self.assertEqual(cd.snapshot(self.database), before)

        def mutating_probe(config, release, arguments, **kwargs):
            probe(config, release, arguments, **kwargs)
            with connection(copied_database(kwargs)) as database:
                database.execute("UPDATE job_replacement_audit SET original_bytes=?", (original + b"changed",))
        with patch.object(cd, "container", side_effect=mutating_probe), \
                patch.object(cd, "legacy_dependency_mount", return_value=[]), patch.object(os, "chown", create=True):
            with self.assertRaisesRegex(ValueError, "automatic_state_migration_not_supported"):
                cd.compatibility(config, self.root, operation, before)
        self.assertEqual(cd.snapshot(self.database), before)

    def test_probes_remove_copies_but_keep_unconfirmed_cleanup(self):
        operation = self.root / 'operation'
        operation.mkdir()

        def check(config, release, probe, expected, **kwargs):
            (probe / 'handoff.sqlite').write_bytes(b'isolated copy')

        with patch.object(cd, 'check_compatibility', side_effect=check), \
                patch.object(cd, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))):
            for forward in (True, False):
                with self.subTest(forward=forward):
                    cd.compatibility({}, self.root, operation, 'fingerprint', forward=forward)
        self.assertEqual(list(operation.iterdir()), [])

        def deferred(config, release, probe, expected, **kwargs):
            check(config, release, probe, expected, **kwargs)
            cd.probe_container_marker(probe).write_text('{}')
            raise cd.ForwardDeadline('application_forward_deadline_expired')

        with patch.object(cd, 'check_compatibility', side_effect=deferred), \
                patch.object(cd, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))):
            with self.assertRaises(cd.ForwardDeadline):
                cd.compatibility({}, self.root, operation, 'fingerprint', forward=True)
        self.assertEqual(len(list(operation.glob('probe-*/handoff.sqlite'))), 1)

    def test_legacy_unknown_probe_is_checked_before_selecting_candidate(self):
        probe = self.root / 'previous-operation' / 'probe-example'
        probe.mkdir(parents=True)
        (probe / 'cleanup-unconfirmed.json').write_text('{}')
        (self.root / 'active.json').write_text(json.dumps({'commit': 'a' * 40}))
        with patch.object(cd, 'select_candidate') as select:
            with self.assertRaisesRegex(cd.Deferred, 'isolated_probe_cleanup_requires_reconciliation'):
                cd._tick({'control': str(self.root)})
        select.assert_not_called()

    def test_probe_directory_failure_never_records_cleanup_intent(self):
        operation = self.root / 'operation'
        operation.mkdir()
        with patch.object(type(operation), 'mkdir', side_effect=OSError('no space')), \
                patch.object(cd, 'save') as save, patch.object(cd, 'check_compatibility') as check:
            with self.assertRaisesRegex(cd.Deferred, 'isolated_probe_directory_unavailable'):
                cd.compatibility({}, self.root, operation, 'fingerprint', forward=True)
        save.assert_not_called()
        check.assert_not_called()
        cd.require_closed_probes(operation)

    def test_scheduled_schema_is_snapshotted_and_unsettled_work_blocks_cutover(self):
        with connection(self.database) as database:
            for sql in cd.SCHEDULED_SCHEMA.values():
                database.execute(sql)
        empty = cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("INSERT INTO scheduled_bridge_scope VALUES(1,'pinned')")
            database.execute("INSERT INTO scheduled_handoffs VALUES('report','binding','observed',NULL,1)")
        with self.assertRaises(cd.Deferred):
            cd.snapshot(self.database)
        pending = cd.snapshot(self.database, settled=False)
        self.assertNotEqual(empty, pending)
        with connection(self.database) as database:
            database.execute("UPDATE scheduled_handoffs SET phase='complete'")
            database.execute("INSERT INTO scheduled_status_replies VALUES('ts','hash','unknown','receipt',NULL,0)")
        with self.assertRaises(cd.Deferred):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("UPDATE scheduled_status_replies SET phase='sent'")
        self.assertNotEqual(cd.snapshot(self.database), pending)
        with connection(self.database) as database:
            database.execute('ALTER TABLE scheduled_handoffs ADD COLUMN unexpected TEXT')
        with self.assertRaisesRegex(ValueError, 'unsupported_scheduled_schema'):
            cd.snapshot(self.database)

    def test_remote_journal_schema_and_unresolved_operation_gate(self):
        with connection(self.database) as database:
            for sql in sorted(cd.REMOTE_JOURNAL_SCHEMA, key=lambda s: not s.startswith('CREATE TABLE')):
                database.execute(sql)
            database.execute("INSERT INTO remote_native_runs VALUES('report','{}','hash',1,'open',0,0,NULL)")
        with self.assertRaises(cd.Deferred):
            cd.snapshot(self.database)
        before = cd.snapshot(self.database, settled=False)
        with connection(self.database) as database:
            database.execute("UPDATE remote_native_runs SET phase='complete'")
        self.assertNotEqual(cd.snapshot(self.database), before)
        with connection(self.database) as database:
            database.execute('DROP TRIGGER remote_native_run_keep')
        with self.assertRaisesRegex(ValueError, 'unsupported_remote_journal_schema'):
            cd.snapshot(self.database)

    def test_wal_backup_has_no_admin_owned_sidecars_before_service_probe(self):
        with connection(self.database) as database:
            self.assertEqual(database.execute("PRAGMA journal_mode=WAL").fetchone()[0], "wal")
        config_file = self.root / "publisher.json"
        config_file.write_text('{}')
        operation = self.root / "operation"
        operation.mkdir()
        config = {"state": str(self.root), "publisher_config": str(config_file), "uid": 996, "gid": 996}
        before = cd.snapshot(self.database)
        def probe(config, release, arguments, **kwargs):
            directory = next(operation.glob("probe-*"))
            copied = directory / "handoff.sqlite"
            self.assertFalse(Path(str(copied) + "-wal").exists())
            self.assertFalse(Path(str(copied) + "-shm").exists())
            with connection(copied) as database:
                self.assertEqual(database.execute("PRAGMA journal_mode").fetchone()[0], "delete")
                database.execute("INSERT OR IGNORE INTO scope VALUES(1,'pinned')")
        with patch.object(cd, "container", side_effect=probe) as container, \
                patch.object(cd, "legacy_dependency_mount", return_value=[]), patch.object(os, "chown", create=True):
            cd.compatibility(config, self.root, operation, before)
        container.assert_called_once()
        self.assertEqual(cd.snapshot(self.database), before)

    def test_any_unresolved_report_notice_or_reply_defers_upgrade(self):
        for table, phase in (("jobs", "pr_sending"), ("notices", "reserved"), ("notices", "send_unknown"),
                             ("notice_commands", "response_sending"), ("notice_commands", "response_unknown")):
            with self.subTest(table=table, phase=phase):
                with connection(self.database) as database:
                    if table == "jobs":
                        database.execute("UPDATE jobs SET phase=?", (phase,))
                    else:
                        database.execute("INSERT INTO " + table + " VALUES('pending',?)", (phase,))
                with self.assertRaises(cd.Deferred):
                    cd.snapshot(self.database)
                with connection(self.database) as database:
                    if table == "jobs":
                        database.execute("UPDATE jobs SET phase='receipt_sent'")
                    else:
                        database.execute("DELETE FROM " + table)

    def test_recovery_audit_is_preserved_and_only_exact_guards_are_accepted(self):
        with connection(self.database) as database:
            for sql in sorted(cd.RECOVERY_SCHEMA):
                database.execute(sql)
            database.execute("INSERT INTO notice_recovery_authorizations VALUES('recover','report','{}','hash','{}','{}','approved',NULL,NULL)")
        with self.assertRaises(cd.Deferred):
            cd.snapshot(self.database)
        before = cd.snapshot(self.database, settled=False)
        with connection(self.database) as database:
            database.execute("UPDATE notice_recovery_authorizations SET phase='consumed'")
        self.assertNotEqual(cd.snapshot(self.database), before)
        with connection(self.database) as database:
            database.execute("DROP TRIGGER notice_recovery_no_delete")
        with self.assertRaisesRegex(ValueError, "recovery_schema"):
            cd.snapshot(self.database)

    def test_successor_fence_preserves_audit_and_unresolved_gate(self):
        with connection(self.database) as database:
            for sql in sorted(cd.RECOVERY_SCHEMA):
                database.execute(sql)
            database.execute("ALTER TABLE notice_commands ADD COLUMN hash TEXT")
            database.execute("INSERT INTO notice_commands VALUES('successor-command','response_sent','hash')")
            database.execute("INSERT INTO notice_recovery_authorizations VALUES('recover','report','{}','hash','{}','{}','approved',NULL,NULL)")
            for sql in sorted(cd.RECOVERY_SUCCESSOR_SCHEMA):
                database.execute(sql)
            plan = json.dumps({'command_id': 'successor-command', 'command_sha256': 'hash', 'file_id': 'F123'})
            database.execute("INSERT INTO recovery_control_successors VALUES('report','successor',?,'hash','{}')", (plan,))
        with self.assertRaises(cd.Deferred):
            cd.snapshot(self.database)
        before = cd.snapshot(self.database, settled=False)
        with connection(self.database) as database:
            with self.assertRaisesRegex(sqlite3.IntegrityError, 'permanently fenced'):
                database.execute("UPDATE notice_recovery_authorizations SET phase='consumed',grant_command_id='old-command',replacement_file_id='F123'")
            database.execute("UPDATE notice_recovery_authorizations SET phase='consumed',grant_command_id='successor-command',replacement_file_id='F123'")
        self.assertNotEqual(cd.snapshot(self.database), before)
        with connection(self.database) as database:
            database.execute('DROP TRIGGER recovery_successor_grant_guard')
        with self.assertRaisesRegex(ValueError, 'unsupported_recovery_successor_schema'):
            cd.snapshot(self.database)

    def test_unknown_schema_or_trigger_prevents_automatic_migration(self):
        with connection(self.database) as database:
            database.execute("CREATE TABLE future_schema(value)")
        with self.assertRaisesRegex(ValueError, "schema"):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("DROP TABLE future_schema")
            database.execute("CREATE TRIGGER future_change AFTER INSERT ON scope BEGIN UPDATE jobs SET phase='received'; END")
        with self.assertRaisesRegex(ValueError, "object"):
            cd.snapshot(self.database)

    def test_only_known_old_code_phases_can_resume_after_drain_race(self):
        for phase in ("received", "pr_open", "merged", "verified", "receipt_sent"):
            with connection(self.database) as database:
                database.execute("UPDATE jobs SET phase=?", (phase,))
            cd.resumable_original(self.database)
        for phase in ("proposing", "proposal_unknown", "sending", "receipt_unknown", "future_phase"):
            with connection(self.database) as database:
                database.execute("UPDATE jobs SET phase=?", (phase,))
            with self.assertRaisesRegex(cd.Deferred, "unknown_write"):
                cd.resumable_original(self.database)


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        LedgerTests.setUp(self)
        self.operation = self.root / "operation"
        self.operation.mkdir()
        self.before, self.target = "a" * 40, "b" * 40
        self.unit = self.root / "publisher.service"
        self.config_path = self.root / "publisher.json"
        self.config_path.write_text("{}")
        self.old_unit, self.new_unit = b"original", b"candidate"
        self.unit.write_bytes(self.new_unit)
        (self.operation / "before.service").write_bytes(self.old_unit)
        self.config = {"control": str(self.root), "unit": str(self.unit), "publisher_config": str(self.config_path),
                       "base": str(self.root / "application"), "state": str(self.root)}
        self.record = {"phase": "start_intent", "before": self.before, "target": self.target,
                       "operation": str(self.operation), "config_sha256": cd.digest(self.config_path),
                       "before_unit_sha256": hashlib.sha256(self.old_unit).hexdigest(),
                       "target_unit_sha256": hashlib.sha256(self.new_unit).hexdigest()}
        (self.root / "pending.json").write_text(json.dumps(self.record))

    def test_previous_unknown_operation_is_never_reissued_by_timer(self):
        with patch.object(cd, "_tick") as tick, patch.object(cd, "recover_known_attempt") as recovery:
            with self.assertRaisesRegex(ValueError, "read_only_reconciliation"):
                cd.tick(self.config)
        tick.assert_not_called()
        recovery.assert_not_called()

    def test_forward_deadline_resumes_original_without_fencing_candidate(self):
        self.unit.write_bytes(self.old_unit)
        self.record["phase"] = "drained"
        pending = self.root / "pending.json"
        pending.unlink()
        staged = self.operation / "release"
        staged.mkdir()
        (staged / ".publisher-cd-release.json").write_text(json.dumps({"commit": self.target}))
        before = cd.snapshot(self.database)
        original = str(Path(self.config["base"]) / "releases" / self.before)
        statuses = [{"ActiveState": "inactive", "MainPID": "0"},
                    {"ActiveState": "active", "MainPID": "456", "WorkingDirectory": original}]

        def expired(config):
            pending.write_text(json.dumps(self.record))
            cd.check_forward_deadline()

        with patch.dict(os.environ, {"REPORT_CD_FORWARD_UNTIL_NS": "0"}), \
                patch.object(cd, "_tick", side_effect=expired), \
                patch.object(cd, "properties", side_effect=statuses), patch.object(cd, "run") as command, \
                patch.object(cd, "health", return_value=True), patch.object(cd, "compatibility") as compatibility, \
                patch.object(cd, "save", side_effect=lambda p, v: p.write_text(json.dumps(v))):
            result = cd.tick(self.config)

        self.assertEqual(result, {"status": "deferred", "reason": "application_forward_deadline_expired", "commit": self.before})
        self.assertEqual(cd.snapshot(self.database), before)
        self.assertFalse(pending.exists())
        self.assertFalse(staged.exists())
        self.assertFalse((self.root / "blocked.json").exists())
        compatibility.assert_not_called()
        command.assert_called_once_with(["/bin/systemctl", "start", cd.SERVICE])

    def test_unconfirmed_original_drain_never_restarts_or_signals_again(self):
        current = {"ActiveState": "active", "MainPID": "123", "WorkingDirectory": str(Path(self.config["base"]) / "releases" / self.before)}
        with patch.object(cd, "properties", return_value=current), patch.object(cd, "run") as command:
            with self.assertRaisesRegex(ValueError, "drain_outcome_unconfirmed"):
                cd.recover_known_attempt(self.config)
        command.assert_not_called()

    def test_unknown_write_blocks_rollback_even_when_process_has_exited(self):
        with connection(self.database) as database:
            database.execute("UPDATE jobs SET phase='pr_sending'")
        with patch.object(cd, "properties", return_value={"ActiveState": "failed", "MainPID": "0"}), \
                patch.object(cd, "run") as command, patch.object(cd, "compatibility") as compatibility:
            with self.assertRaises(cd.Deferred):
                cd.recover_known_attempt(self.config)
        command.assert_not_called()
        compatibility.assert_not_called()
        self.assertEqual(self.unit.read_bytes(), self.new_unit)

    def test_safe_rollback_restores_only_code_and_preserves_ledger(self):
        before = cd.snapshot(self.database)
        old_directory = str(Path(self.config["base"]) / "releases" / self.before)
        properties = [{"ActiveState": "failed", "MainPID": "0"},
                      {"ActiveState": "active", "MainPID": "456", "WorkingDirectory": old_directory}]
        def save(path, value):
            path.write_text(json.dumps(value))
        with patch.object(cd, "properties", side_effect=properties), patch.object(cd, "run") as command, \
                patch.object(cd, "compatibility") as compatibility, patch.object(cd, "health", return_value=True), \
                patch.object(cd, "save", side_effect=save), patch.object(cd, "atomic", side_effect=lambda p, d, **kw: p.write_bytes(d)):
            result = cd.recover_known_attempt(self.config)
        self.assertEqual(result["status"], "rolled_back")
        self.assertFalse(result["state_restored"])
        self.assertEqual(cd.snapshot(self.database), before)
        self.assertEqual(self.unit.read_bytes(), self.old_unit)
        compatibility.assert_called_once()
        self.assertFalse((self.root / "pending.json").exists())
        self.assertEqual(json.loads((self.root / "blocked.json").read_text())["commit"], self.target)
        self.assertEqual(command.call_args_list[-1].args[0], ["/bin/systemctl", "start", cd.SERVICE])

    def test_rollback_restarts_original_even_if_isolated_copy_cannot_be_removed(self):
        before = cd.snapshot(self.database)
        original = str(Path(self.config['base']) / 'releases' / self.before)
        statuses = [{'ActiveState': 'failed', 'MainPID': '0'},
                    {'ActiveState': 'active', 'MainPID': '456', 'WorkingDirectory': original}]

        def proved(config, release, probe, expected, **kwargs):
            self.assertEqual(expected, before)
            (probe / 'handoff.sqlite').write_bytes(b'isolated copy')

        with patch.object(cd, 'properties', side_effect=statuses), patch.object(cd, 'run') as command, \
                patch.object(cd, 'check_compatibility', side_effect=proved), patch.object(cd, 'health', return_value=True), \
                patch.object(cd.shutil, 'rmtree', side_effect=OSError('injected cleanup I/O error')), \
                patch.object(cd, 'save', side_effect=lambda p, v: p.write_text(json.dumps(v))), \
                patch.object(cd, 'atomic', side_effect=lambda p, d, **kw: p.write_bytes(d)):
            result = cd.recover_known_attempt(self.config)
        self.assertEqual(result['status'], 'rolled_back')
        self.assertEqual(cd.snapshot(self.database), before)
        self.assertFalse((self.root / 'pending.json').exists())
        self.assertIn(['/bin/systemctl', 'start', cd.SERVICE], [call.args[0] for call in command.call_args_list])
        with self.assertRaisesRegex(cd.Deferred, 'isolated_probe_cleanup_requires_reconciliation'):
            cd.require_closed_probes(self.operation)

    def test_changed_config_or_foreign_unit_is_never_overwritten(self):
        self.unit.write_bytes(b"foreign")
        with patch.object(cd, "run") as command:
            with self.assertRaisesRegex(ValueError, "inputs_changed"):
                cd.recover_known_attempt(self.config)
        command.assert_not_called()

    def test_work_arriving_during_drain_resumes_unchanged_original(self):
        self.unit.write_bytes(self.old_unit)
        self.record["phase"] = "drain_intent"
        (self.root / "pending.json").write_text(json.dumps(self.record))
        with connection(self.database) as database:
            database.execute("UPDATE jobs SET phase='pr_open'")
        before = cd.snapshot(self.database, settled=False)
        old_directory = str(Path(self.config["base"]) / "releases" / self.before)
        statuses = [{"ActiveState": "inactive", "MainPID": "0"},
                    {"ActiveState": "active", "MainPID": "456", "WorkingDirectory": old_directory}]
        with patch.object(cd, "properties", side_effect=statuses), patch.object(cd, "run") as command, \
                patch.object(cd, "compatibility") as compatibility, patch.object(cd, "health", return_value=True) as health, \
                patch.object(cd, "save", side_effect=lambda p,v: p.write_text(json.dumps(v))):
            result = cd.recover_known_attempt(self.config)
        self.assertEqual(result["status"], "deferred")
        self.assertEqual(cd.snapshot(self.database, settled=False), before)
        self.assertEqual(self.unit.read_bytes(), self.old_unit)
        self.assertFalse((self.root / "pending.json").exists())
        self.assertFalse((self.root / "blocked.json").exists())
        compatibility.assert_not_called()
        command.assert_called_once_with(["/bin/systemctl", "start", cd.SERVICE])
        self.assertEqual(health.call_args.kwargs["pid"], "456")
        self.assertIsInstance(health.call_args.kwargs["after"], datetime.datetime)

    def test_old_process_health_does_not_confirm_restarted_process(self):
        now = datetime.datetime.now(datetime.timezone.utc)
        health = {"healthy": True, "commit": self.before, "successful_checks": 99,
                  "checked_at": (now - datetime.timedelta(seconds=5)).isoformat(), "pid": 123}
        path = self.root / "health.json"
        path.write_text(json.dumps(health))
        self.assertFalse(cd.health(self.config, self.before, after=now, pid=456))
        health.update(checked_at=now.isoformat(), pid=456, successful_checks=1)
        path.write_text(json.dumps(health))
        self.assertFalse(cd.health(self.config, self.before, after=now, pid=456))
        health["successful_checks"] = 2
        path.write_text(json.dumps(health))
        self.assertTrue(cd.health(self.config, self.before, after=now, pid=456))
        self.assertFalse(cd.health(self.config, self.before, after=now, pid=789))


class StagingTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name).resolve()
        self.work = self.root / "work"
        self.work.mkdir()

    def test_failed_validation_keeps_bounded_private_diagnostics_before_cutover(self):
        for phase in ('dependencies', 'validation'):
            operation = self.root / phase
            operation.mkdir()
            failure = cd.CommandFailure(137, b'x' * (129 * 1024))
            sequence = [failure] if phase == 'dependencies' else ['installed', failure]
            files = {'package.json': (b'{}', False)}
            config = {'base': str(self.root), 'validation_uid': 65534}
            with patch.object(cd, 'require_same_filesystem'), patch.object(cd, 'fetch', return_value=b'archive'), \
                    patch.object(cd, 'archive_files', return_value=files), patch.object(os, 'chown', create=True), \
                    patch.object(cd, 'container', side_effect=sequence), \
                    patch.object(cd, 'atomic', side_effect=lambda p,d,**kw: p.write_bytes(d)), \
                    patch.object(cd.shutil, 'disk_usage', return_value=type('Disk', (), {'free': 4 * 1024**3})()):
                with self.assertRaisesRegex(cd.CommandFailure, '^bounded_command_failed$'):
                    cd.stage(config, {'commit': 'a' * 40}, operation)
            log = (operation / 'stage-failed.log').read_bytes()
            record = json.loads((operation / 'stage-failed.json').read_text())
            self.assertEqual(len(log), 128 * 1024)
            self.assertEqual(record['phase'], phase)
            self.assertEqual(record['exit_code'], 137)
            self.assertEqual(record['log_sha256'], cd.digest(operation / 'stage-failed.log'))
            self.assertFalse(record['production_credentials_mounted'])
            self.assertFalse((operation / 'release').exists())
            self.assertFalse((operation / 'staged.json').exists())

    def test_dependency_root_link_is_rejected_before_traversal(self):
        with patch.object(Path, "is_symlink", return_value=True), patch.object(os, "walk") as walk:
            with self.assertRaisesRegex(ValueError, "unsafe_dependency_root"):
                cd.dependency_tree(self.work)
        walk.assert_not_called()

    def test_dependency_root_must_be_an_actual_directory(self):
        (self.work / "node_modules").write_text("not a directory")
        with self.assertRaisesRegex(ValueError, "unsafe_dependency_root"):
            cd.dependency_tree(self.work)

    def test_legacy_dependencies_mount_only_the_resolved_release_leaf_readonly(self):
        base = self.root / "application"
        link = base / "releases" / ("a" * 40) / "node_modules"
        target = base / "releases" / ("b" * 40) / "node_modules"
        self.assertEqual(cd.dependency_mount_paths(base, link, target),
                         ["--mount", "type=bind,src=" + str(target) + ",dst=" + str(link) + ",readonly"])
        for invalid in (Path("relative/node_modules"), self.root / "private", base / "releases",
                        base / "releases" / "main" / "node_modules", target / "nested"):
            with self.subTest(path=str(invalid)):
                with self.assertRaises(ValueError):cd.dependency_mount_paths(base, invalid, target)
                with self.assertRaises(ValueError):cd.dependency_mount_paths(base, link, invalid)

    def test_self_contained_candidate_dependencies_need_no_host_mount(self):
        (self.work / "node_modules").mkdir()
        with patch.object(cd, "admin_path") as admin:
            self.assertEqual(cd.legacy_dependency_mount({"base": str(self.root)}, self.work), [])
        admin.assert_not_called()

    def test_cross_filesystem_staging_is_rejected_before_fetch_or_mutation(self):
        with patch.object(Path, "stat", side_effect=[type("Info", (), {"st_dev": 1})(), type("Info", (), {"st_dev": 2})()]):
            with self.assertRaisesRegex(cd.Deferred, "cross_filesystem"):
                cd.require_same_filesystem(self.work, self.root / "releases")
        with patch.object(cd, "require_same_filesystem", side_effect=cd.Deferred("cross_filesystem")), \
                patch.object(cd, "fetch") as fetch, patch.object(cd, "container") as container:
            with self.assertRaisesRegex(cd.Deferred, "cross_filesystem"):
                cd.stage({"base": str(self.root)}, {"commit": "a" * 40}, self.work)
        fetch.assert_not_called()
        container.assert_not_called()
        self.assertEqual(list(self.work.iterdir()), [])

    def test_same_device_bind_mount_failure_is_detected_and_probe_cleaned(self):
        destination = self.root / "releases"
        destination.mkdir()
        self.assertEqual(self.work.stat().st_dev, destination.stat().st_dev)
        with patch.object(os, "rename", side_effect=OSError(errno.EXDEV, "different mount")):
            with self.assertRaisesRegex(cd.Deferred, "promotion_not_available"):
                cd.require_same_filesystem(self.work, destination)
        self.assertEqual(list(self.work.iterdir()), [])
        self.assertEqual(list(destination.iterdir()), [])
        cd.require_same_filesystem(self.work, destination)
        self.assertEqual(list(self.work.iterdir()), [])
        self.assertEqual(list(destination.iterdir()), [])

    def test_probe_return_failure_cleans_only_its_owned_empty_directory(self):
        destination = self.root / "releases"
        destination.mkdir()
        rename = os.rename
        calls = []
        def fail_return(source, target):
            calls.append((source, target))
            if len(calls) == 2:
                raise OSError(errno.EXDEV, "return failed")
            rename(source, target)
        with patch.object(os, "rename", side_effect=fail_return):
            with self.assertRaisesRegex(cd.Deferred, "promotion_not_available"):
                cd.require_same_filesystem(self.work, destination)
        self.assertEqual(list(self.work.iterdir()), [])
        self.assertEqual(list(destination.iterdir()), [])

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_work_arriving_during_staging_defers_without_stopping_original(self):
        before, target = "a" * 40, "b" * 40
        with connection(self.root / "handoff.sqlite") as ledger:
            ledger.execute("CREATE TABLE jobs(phase TEXT,bytes BLOB)")
        (self.root / "handoff.lock").touch(mode=0o600)
        config = {"control": str(self.root), "state": str(self.root), "base": str(self.root / "base"),
                  "publisher_config": str(self.root / "config.json"), "unit": str(self.root / "unit")}
        (self.root / "active.json").write_text(json.dumps({"commit": before}))
        for name in ("config.json", "unit"):
            (self.root / name).write_text("unchanged")
        candidate = {"commit": target, "run_id": 1, "run_attempt": 1}
        proof = {"unit_sha256": cd.digest(self.root / "unit"), "config_sha256": cd.digest(self.root / "config.json")}
        with patch.object(cd, "health", return_value=True), \
                patch.object(cd, "snapshot", side_effect=["settled", cd.Deferred("new_work")]), \
                patch.object(cd, "select_candidate", return_value=candidate), patch.object(cd, "stage", return_value=proof), \
                patch.object(cd, "properties") as properties, patch.object(cd, "run") as command:
            with self.assertRaisesRegex(cd.Deferred, "new_work"):
                cd._tick(config)
        properties.assert_not_called()
        command.assert_not_called()
        self.assertFalse((self.root / "pending.json").exists())

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_failed_pre_activation_check_does_not_occupy_release_path(self):
        # 实际 stage 写入每轮私有目录；下一轮重做隔离检查，不复用不完整结果。
        before, target = "a" * 40, "b" * 40
        with connection(self.root / "handoff.sqlite") as ledger:
            ledger.execute("CREATE TABLE jobs(phase TEXT,bytes BLOB)")
        (self.root / "handoff.lock").touch(mode=0o600)
        config = {"control": str(self.root), "state": str(self.root), "base": str(self.root / "base"),
                  "publisher_config": str(self.root / "config.json"), "unit": str(self.root / "unit"), "validation_uid": 65534}
        (self.root / "active.json").write_text(json.dumps({"commit": before}))
        for name in ("config.json", "unit"):
            (self.root / name).write_text("unchanged")
        candidate = {"commit": target, "run_id": 1, "run_attempt": 1}
        files = {"package.json": (b"{}", False), "package-lock.json": (b"{}", False),
                 "scripts/publisher-service.mjs": (b"export {};", False)}
        (Path(config["base"]) / "releases").mkdir(parents=True)
        def container(config, work, command, **kwargs):
            (work / "node_modules").mkdir(exist_ok=True)
            (work / "node_modules" / "dependency.js").write_text("export {};")
            return "passed"
        try:
            for _ in range(2):
                with patch.object(cd, "health", return_value=True), patch.object(cd, "snapshot", return_value="settled"), \
                        patch.object(cd, "select_candidate", side_effect=[candidate, cd.Deferred("transient_ci")]), \
                        patch.object(cd, "fetch", return_value=b"archive"), patch.object(cd, "archive_files", return_value=files), \
                        patch.object(cd, "container", side_effect=container), patch.object(os, "chown", create=True), \
                        patch.object(cd, "atomic", side_effect=lambda p,d,**kw: p.write_bytes(d)), \
                        patch.object(cd.shutil, "disk_usage", return_value=type("Disk", (), {"free": 4 * 1024**3})()):
                    with self.assertRaisesRegex(cd.Deferred, "transient_ci"):
                        cd._tick(config)
            self.assertEqual(len(list(self.root.glob(target + "-*/staged.json"))), 2)
            self.assertFalse((Path(config["base"]) / "releases" / target).exists())
            self.assertFalse((self.root / "pending.json").exists())
        finally:
            for path in self.root.rglob("*"):
                if not path.is_symlink():
                    path.chmod(0o700)


class UnitTests(unittest.TestCase):
    def test_release_update_preserves_account_hardening_and_state_paths(self):
        before = "[Service]\nUser=publisher\nWorkingDirectory=/old\nExecStart=/old/entry --live\nNoNewPrivileges=true\nReadWritePaths=/state\nRestart=no\n"
        after = cd.unit_for(before, Path("/new"), Path("/node"), Path("/private/config.json"))
        for line in ("User=publisher", "NoNewPrivileges=true", "ReadWritePaths=/state", "Restart=no"):
            self.assertIn(line + "\n", after)
        self.assertIn("scripts/publisher-service.mjs", after)
        direct = cd.unit_for(before.replace(" --live", " --live-direct"), Path("/new"), Path("/node"), Path("/private/config.json"))
        self.assertIn(" --live-direct\n", direct)
        quoted = cd.unit_for(before.replace(" --live", ' "--live-direct"'), Path("/new"), Path("/node"), Path("/private/config.json"))
        self.assertEqual(quoted, direct)
        for invalid in (before + "ExecStart=/second\n", before.replace("WorkingDirectory=/old\n", "")):
            with self.assertRaisesRegex(ValueError, "ambiguous"):
                cd.unit_for(invalid, Path("/new"), Path("/node"), Path("/config"))





class ResearchRecoveryCdTests(unittest.TestCase):
    """新恢复层的只读快照和旧运行端拒绝边界，均为隔离夹具。"""
    setUp = LedgerTests.setUp

    def install(self):
        generation = '11111111-1111-4111-8111-111111111111'
        activation = '1794461160.996000'
        scope = 'a' * 64
        with connection(self.database) as database:
            database.execute('UPDATE scope SET value=?', (scope,))
            for schema in (cd.PRODUCER_FENCE_SCHEMA, cd.SUBMISSION_SCHEMA,
                           cd.RESEARCH_ARCHIVE_SCHEMA, cd.RESEARCH_CONTROL_SCHEMA,
                           cd.RESEARCH_RECOVERY_SCHEMA):
                for sql in schema.values():
                    database.execute(sql)
            database.execute('INSERT INTO producer_admission_fence VALUES(1,?,?,?,?,?)',
                             (generation, activation, scope, json.dumps(dict(journal_device='1', journal_inode='2', lock_device='3', lock_inode='4')), 'synthetic approval'))
            common = dict(generation=generation, activation_ts=activation, first_report_date='2026-11-13', publisher_scope_sha256=scope)
            for table, value in [('slack_submission_policy', dict(common, fence_generation=generation)),
                                 ('research_archive_policy', dict(common, submission_generation=generation)),
                                 ('research_control_policy', dict(common, archive_generation=generation, protocol='repository_inputs_v1'))]:
                database.execute('INSERT INTO '+table+' VALUES(1,?,?)', (json.dumps(value), 'synthetic installation'))
            database.execute("INSERT INTO research_recovery_installation VALUES(1,'synthetic explicit install',1794461160996)")
            database.execute('INSERT INTO research_recovery_authorizations VALUES(?,?,?,?)', ('b'*64, 'synthetic approval', b'original approval bytes', 1))
            database.execute('INSERT INTO research_recovery_grants VALUES(?,?,?,?,?,?,?,?)', ('grant','request',generation,'c'*64,None,'d'*64,b'original grant bytes',2))
            database.execute('INSERT INTO research_recovery_operations VALUES(?,?,?,?,?)', ('op','request','grant',1200000,3))

    def config(self):
        path = self.root / 'publisher.json'; path.write_text('{}')
        operation = self.root / 'operation'; operation.mkdir(exist_ok=True)
        return {'state':str(self.root),'publisher_config':str(path),'uid':996,'gid':996}, operation

    def test_page_schema_is_additive_snapshotted_and_rejects_partial_install(self):
        self.install()
        before = cd.snapshot(self.database)
        with connection(self.database) as database:
            for sql in cd.RESEARCH_PAGE_SCHEMA.values():
                database.execute(sql)
            database.execute('INSERT INTO research_page_rounds VALUES(?,?,?,?,?,?,?)',
                             ('morning-20261113-r2', 'morning-20261113-r1', 2, '{}', '["hardware-status"]', 1, None))
        after = cd.snapshot(self.database)
        self.assertNotEqual(before, after)
        self.assertEqual(after, cd.snapshot(self.database))
        with connection(self.database) as database:
            database.execute('DROP TABLE research_page_staged')
        with self.assertRaisesRegex(ValueError, 'unsupported_research_page_schema'):
            cd.snapshot(self.database)

    def test_complete_recovery_schema_rows_and_indexes_are_fingerprinted(self):
        self.install()
        before = cd.snapshot(self.database)
        self.assertEqual(cd.snapshot(self.database), before)
        with connection(self.database) as database:
            database.execute("UPDATE research_recovery_grants SET bytes=?", (b'altered',))
        self.assertNotEqual(cd.snapshot(self.database), before)
        with connection(self.database) as database:
            database.execute('CREATE INDEX unauthorized ON research_recovery_operations(request_id)')
        with self.assertRaisesRegex(ValueError, 'unsupported_research_recovery_schema'):
            cd.snapshot(self.database)

    def test_partial_or_changed_recovery_schema_rejected(self):
        self.install()
        with connection(self.database) as database:
            database.execute('ALTER TABLE research_recovery_operations ADD COLUMN extra TEXT')
        with self.assertRaisesRegex(ValueError, 'unsupported_research_recovery_schema'):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute('DROP TABLE research_recovery_operations')
        with self.assertRaisesRegex(ValueError, 'unsupported_research_recovery_schema'):
            cd.snapshot(self.database)

    def continuation(self):
        with connection(self.database) as database:
            database.execute("INSERT INTO research_control_ops VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                             ('continuation', 'request', 'model', 'editor', 'e'*64,
                              json.dumps({'continuation_archive_sha256': 'f'*64}), 'owner', 1,
                              800, 'intent', None, None, None, None))

    def test_edition_migration_version_on_rollback(self):
        with connection(self.database) as db:
            self.assertFalse(cd.edition_migration_v2_required(db))
            db.execute(cd.EDITION_MIGRATION_SCHEMA)
            for version, required in (("v1", False), ("v2", True)):
                db.execute("INSERT INTO research_control_edition_migrations VALUES(?,?)",
                           (version, json.dumps({"schema_version": "edition_audit_migration_" + version})))
                self.assertEqual(cd.edition_migration_v2_required(db), required)
            db.execute("INSERT INTO research_control_edition_migrations VALUES('bad','{}')")
            with self.assertRaisesRegex(ValueError, "unknown_edition_migration_receipt"):
                cd.edition_migration_v2_required(db)

    def test_settled_research_input_requires_the_matching_reservation(self):
        self.install()
        with connection(self.database) as db:
            self.assertFalse(cd.settled_research_input_required(db))
            command = {'action':'reserve','args':{'operations':[{'kind':'model','key':'research',
                       'input':{'continuation_archive_sha256':'a'*64}}]}}
            result = {'status':'committed','settled_research_input_version':1}
            db.execute('INSERT INTO research_control_commands VALUES(?,?,?,?,?)',
                       ('nested','request','b'*64,json.dumps(command).encode(),json.dumps(result)))
            self.assertTrue(cd.settled_research_input_required(db))
            db.execute('UPDATE research_control_commands SET result=?',(json.dumps(dict(result,status='rejected')),))
            with self.assertRaisesRegex(ValueError,'invalid_settled_research_input_version'):
                cd.settled_research_input_required(db)

    def test_continuation_runtime_requirement_uses_existing_immutable_input(self):
        with connection(self.database) as database:
            self.assertFalse(cd.model_continuation_runtime_required(database))
        self.install()
        with connection(self.database) as database:
            self.assertFalse(cd.model_continuation_runtime_required(database))
        self.continuation()
        before = cd.snapshot(self.database)
        with connection(self.database) as database:
            self.assertTrue(cd.model_continuation_runtime_required(database))
        self.assertEqual(cd.snapshot(self.database), before)

    def test_continuation_blocks_old_runtime_before_config_and_state_open(self):
        if shutil.which('node') is None:
            self.skipTest('Node is not available')
        self.install(); self.continuation()
        scripts = self.root / 'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export function validateConfig(){throw Error('config_opened')}")
        (scripts/'research-control.mjs').write_text('export const REPOSITORY_RESEARCH_INPUTS_VERSION=1;export const LAYERED_RESEARCH_BUDGET_VERSION=1;')
        config, operation = self.config(); before = cd.snapshot(self.database)
        def probe(config, release, arguments, **kwargs):
            result = subprocess.run(['node','--input-type=module','-e',arguments[-1]], cwd=release, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('model_continuation_requires_compatible_release', result.stderr)
            self.assertNotIn('config_opened', result.stderr)
            self.assertNotIn('state_opened', result.stderr)
            raise ValueError('candidate_incompatible')
        with patch.object(cd,'container',side_effect=probe), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'candidate_incompatible'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def cancelled_permit(self, grant=True, page=False, marked=True):
        metadata = {'sources': [{'attempt_records': [{'status': 'not_dispatched'}]}]}
        encoded = lambda x: json.dumps(x).encode()
        mh = hashlib.sha256(encoded(metadata)).hexdigest()
        audit = {'evidence_metadata_sha256': mh}
        ah = hashlib.sha256(encoded(audit)).hexdigest()
        files = [{'path': p, 'sha256': hashlib.sha256(encoded(v)).hexdigest(),
                  'content_base64': base64.b64encode(encoded(v)).decode()}
                 for p, v in [('audit.json', audit), ('metadata.json', metadata)]]
        archive = encoded({'files': files}); h = hashlib.sha256(archive).hexdigest()
        permit = json.dumps({'archive_sha256': h, 'audit_sha256': ah}) if grant else None
        with connection(self.database) as db:
            if grant and marked:
                command = encoded({'action': 'page_permit' if page else 'permit'})
                result = json.dumps({'status': 'committed', 'cancellation_page_version': 1})
                db.execute('INSERT INTO research_control_commands VALUES(?,?,?,?,?)', ('permit-command','request',hashlib.sha256(command).hexdigest(),command,result))
            db.execute('INSERT INTO research_archives VALUES(?,?,?,?,?,?,?,?,?)',
                       ('archive','2026-11-13','request',h,None,'[]',archive,'1794461161.000001','FARCHIVE'))
            if page:
                for sql in cd.RESEARCH_PAGE_SCHEMA.values(): db.execute(sql)
                db.execute('INSERT INTO research_page_rounds VALUES(?,?,?,?,?,?,?)', ('r2','request',2,'{}','[]',1,permit))
            else:
                db.execute('INSERT INTO research_control_runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                           ('request','2026-11-13',b'{}','a'*64,'owner',1,1,1,1,0,None,None,permit))

    def test_new_layered_cancel_settlement_fences_quota_downgrade_only_after_commit(self):
        if shutil.which('node') is None:
            self.skipTest('Node is not available')
        self.install()
        command = b'{"action":"settle","args":{"outcome":"acknowledged"}}'
        with connection(self.database) as db:
            db.execute('INSERT INTO research_control_commands VALUES(?,?,?,?,?)', ('legacy','request','a'*64,command,json.dumps({'status':'committed'})))
            self.assertFalse(cd.cancellation_settlement_runtime_required(db))
        scripts = self.root/'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export function validateConfig(){throw Error('config_opened')}")
        old = 'export const REPOSITORY_RESEARCH_INPUTS_VERSION=1;export const LAYERED_RESEARCH_BUDGET_VERSION=1;'
        for mode in ['historical', 'new-old-runtime', 'new-compatible-runtime']:
            if mode == 'new-old-runtime':
                with connection(self.database) as db:
                    db.execute('INSERT INTO research_control_commands VALUES(?,?,?,?,?)', ('new','request','b'*64,command,json.dumps({'status':'committed','cancellation_settlement_version':1})))
                    self.assertTrue(cd.cancellation_settlement_runtime_required(db))
            (scripts/'research-control.mjs').write_text(old + ('export const CANCELLATION_SETTLEMENT_VERSION=1;' if mode=='new-compatible-runtime' else ''))
            config, operation = self.config(); before = cd.snapshot(self.database)
            def probe(config, release, arguments, **kwargs):
                script = arguments[-1].replace('/probe/publisher.json',(self.root/'publisher.json').as_posix())
                result = subprocess.run(['node','--input-type=module','-e',script],cwd=release,capture_output=True,text=True)
                self.assertNotEqual(result.returncode,0)
                if mode == 'new-old-runtime':
                    self.assertIn('cancellation_settlements_require_compatible_release',result.stderr)
                    self.assertNotIn('config_opened',result.stderr)
                else:
                    self.assertNotIn('cancellation_settlements_require_compatible_release',result.stderr)
                    self.assertIn('config_opened',result.stderr)
                self.assertNotIn('state_opened',result.stderr)
                raise ValueError('synthetic probe finished')
            with patch.object(cd,'container',side_effect=probe),patch.object(cd,'legacy_dependency_mount',return_value=[]),patch.object(os,'chown',create=True):
                with self.assertRaisesRegex(ValueError,'synthetic probe finished'):
                    cd.compatibility(config,self.root,operation,before)
            self.assertEqual(cd.snapshot(self.database),before)
        with connection(self.database) as db:
            db.execute('UPDATE research_control_commands SET result=? WHERE command_id=?',(json.dumps({'status':'committed','cancellation_settlement_version':2}),'new'))
            with self.assertRaisesRegex(ValueError,'cancellation_settlement_version_invalid'):
                cd.cancellation_settlement_runtime_required(db)

    def test_followup_receipt_requires_compatible_runtime_only_after_settlement(self):
        self.install()
        with connection(self.database) as db:
            self.assertFalse(cd.archive_followup_runtime_required(db))
            command = b'{"action":"settle","args":{"outcome":"acknowledged"}}'
            db.execute('INSERT INTO research_control_commands VALUES(?,?,?,?,?)',
                       ('new','request','b'*64,command,json.dumps({'status':'committed','archive_followup_version':1})))
            self.assertTrue(cd.archive_followup_runtime_required(db))
            db.execute('UPDATE research_control_commands SET result=?',
                       (json.dumps({'status':'committed','archive_followup_version':2}),))
            with self.assertRaisesRegex(ValueError,'archive_followup_settlement_version_invalid'):
                cd.archive_followup_runtime_required(db)

    def test_only_new_versioned_permit_receipts_fence_rollback(self):
        self.install(); self.cancelled_permit(marked=False)
        before = cd.snapshot(self.database)
        with connection(self.database) as db:
            self.assertFalse(cd.cancellation_page_runtime_required(db))
        self.assertEqual(cd.snapshot(self.database),before)
        with connection(self.database) as db:
            command = b'{"action":"permit"}'
            db.execute('INSERT INTO research_control_commands VALUES(?,?,?,?,?)', ('new','request','e'*64,command,json.dumps({'status':'committed','cancellation_page_version':1})))
            self.assertTrue(cd.cancellation_page_runtime_required(db))
            db.execute('UPDATE research_control_commands SET result=?', (json.dumps({'status':'committed','cancellation_page_version':2}),))
            with self.assertRaisesRegex(ValueError,'cancellation_permit_version_invalid'):
                cd.cancellation_page_runtime_required(db)

    def test_pending_status_correction_requires_compatible_rollback_until_delivery(self):
        with sqlite3.connect(":memory:") as db:
            self.assertFalse(cd.direct_status_correction_required(db))
            db.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, phase TEXT)")
            db.execute("CREATE TABLE scheduled_handoffs (request_id TEXT PRIMARY KEY, phase TEXT)")
            db.execute("CREATE TABLE research_control_runs (request_id TEXT PRIMARY KEY, permit TEXT)")
            db.execute("INSERT INTO research_control_runs VALUES ('edition','{}')")
            self.assertFalse(cd.direct_status_correction_required(db))
            db.execute("UPDATE research_control_runs SET permit=?",
                       (json.dumps({"editor_status_correction_sha256": "a" * 64}),))
            self.assertTrue(cd.direct_status_correction_required(db))
            db.execute("INSERT INTO jobs VALUES ('edition','received')")
            self.assertTrue(cd.direct_status_correction_required(db))
            db.execute("UPDATE jobs SET phase='receipt_sent'")
            self.assertTrue(cd.direct_status_correction_required(db))
            db.execute("INSERT INTO scheduled_handoffs VALUES ('edition','observed')")
            self.assertTrue(cd.direct_status_correction_required(db))
            db.execute("UPDATE scheduled_handoffs SET phase='complete'")
            self.assertFalse(cd.direct_status_correction_required(db))

    def test_cancellation_page_permit_blocks_old_runtime_before_open(self):
        if shutil.which('node') is None:
            self.skipTest('Node is not available')
        self.install(); self.cancelled_permit(page=True)
        scripts = self.root/'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export const PAGE_AUTHORITY_VERSION=1;export function validateConfig(){throw Error('config_opened')}")
        (scripts/'research-page-authority.mjs').write_text('export const PAGE_AUTHORITY_VERSION=1;')
        (scripts/'research-control.mjs').write_text('export const REPOSITORY_RESEARCH_INPUTS_VERSION=1;export const LAYERED_RESEARCH_BUDGET_VERSION=1;export const MODEL_CONTINUATION_VERSION=1;')
        config,operation=self.config();before=cd.snapshot(self.database)
        def probe(config,release,arguments,**kwargs):
            result=subprocess.run(['node','--input-type=module','-e',arguments[-1]],cwd=release,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('cancellation_pages_require_compatible_release',result.stderr)
            self.assertNotIn('config_opened',result.stderr);self.assertNotIn('state_opened',result.stderr)
            raise ValueError('candidate_incompatible')
        with patch.object(cd,'container',side_effect=probe),patch.object(cd,'legacy_dependency_mount',return_value=[]),patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'candidate_incompatible'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def test_historical_cancellation_does_not_fence_initial_upgrade(self):
        if shutil.which('node') is None:
            self.skipTest('Node is not available')
        self.install(); self.cancelled_permit(marked=False,page=True)
        scripts = self.root/'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export const PAGE_AUTHORITY_VERSION=1;export function validateConfig(){throw Error('config_opened')}")
        (scripts/'research-page-authority.mjs').write_text('export const PAGE_AUTHORITY_VERSION=1;')
        (scripts/'research-control.mjs').write_text('export const REPOSITORY_RESEARCH_INPUTS_VERSION=1;export const LAYERED_RESEARCH_BUDGET_VERSION=1;export const MODEL_CONTINUATION_VERSION=1;')
        config,operation=self.config();before=cd.snapshot(self.database)
        def probe(config,release,arguments,**kwargs):
            result=subprocess.run(['node','--input-type=module','-e',arguments[-1].replace('/probe/publisher.json',(self.root/'publisher.json').as_posix())],cwd=release,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertNotIn('cancellation_pages_require_compatible_release',result.stderr)
            self.assertIn('config_opened',result.stderr);self.assertNotIn('state_opened',result.stderr)
            raise ValueError('candidate_incompatible')
        with patch.object(cd,'container',side_effect=probe),patch.object(cd,'legacy_dependency_mount',return_value=[]),patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'candidate_incompatible'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def test_old_runtime_rejected_before_config_and_state_open(self):
        node = shutil.which('node')
        if node is None:
            self.skipTest('Node is required for candidate rejection check')
        self.install()
        scripts = self.root / 'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export function validateConfig(){throw Error('config_opened')}")
        (scripts/'research-control.mjs').write_text('export const REPOSITORY_RESEARCH_INPUTS_VERSION=1;')
        config, operation = self.config(); before = cd.snapshot(self.database)
        def probe(config, release, arguments, **kwargs):
            result = subprocess.run([node,'--input-type=module','-e',arguments[-1]],cwd=release,capture_output=True,text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('layered_budget_requires_compatible_release', result.stderr)
            self.assertNotIn('config_opened', result.stderr)
            self.assertNotIn('state_opened', result.stderr)
            raise ValueError('candidate_incompatible')
        with patch.object(cd,'container',side_effect=probe), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'candidate_incompatible'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def test_persisted_full_page_bundle_blocks_old_decoder_before_state_open(self):
        node = shutil.which('node')
        if node is None:
            self.skipTest('Node required')
        report = dict(schema_version='1.2', revision=1, page_delivery=dict(previous=None, added=[], pending=[]))
        raw = json.dumps(dict(files=[dict(path='reports/2026-11-13/report.json', base64=base64.b64encode(json.dumps(report).encode()).decode())])).encode()
        with connection(self.database) as database:
            database.execute('UPDATE jobs SET bytes=?', (raw,))
        scripts = self.root / 'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export const REVISION_NOTICES_VERSION=1;export function validateConfig(){throw Error('config_opened')}")
        (scripts/'research-page-authority.mjs').write_text('export const PAGE_AUTHORITY_VERSION=0;')
        config, operation = self.config(); before = cd.snapshot(self.database)
        def probe(config, release, arguments, **kwargs):
            result = subprocess.run([node,'--input-type=module','-e',arguments[-1]],cwd=release,capture_output=True,text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('page_authority_requires_compatible_release', result.stderr)
            self.assertNotIn('config_opened', result.stderr)
            self.assertNotIn('state_opened', result.stderr)
            raise ValueError('candidate_incompatible')
        with patch.object(cd,'container',side_effect=probe), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'candidate_incompatible'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def test_probe_retains_recovery_rows_and_does_not_install_on_legacy(self):
        config, operation = self.config()
        def probe(config, release, arguments, **kwargs):
            mount=kwargs['extra'][1]; copied=Path(mount[len('type=bind,src='):-len(',dst=/probe')])/'handoff.sqlite'
            self.assertEqual(cd.snapshot(copied), before)
            self.assertEqual('LAYERED_RESEARCH_BUDGET_VERSION' in arguments[-1], installed)
        for installed in [False, True]:
            if installed:
                self.install()
            before=cd.snapshot(self.database)
            with patch.object(cd,'container',side_effect=probe), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
                cd.compatibility(config,self.root,operation,before)
            self.assertEqual(cd.snapshot(self.database),before)
        def mutation(config, release, arguments, **kwargs):
            mount=kwargs['extra'][1]; copied=Path(mount[len('type=bind,src='):-len(',dst=/probe')])/'handoff.sqlite'
            with connection(copied) as database:
                database.execute("UPDATE research_recovery_authorizations SET bytes=?", (b'changed',))
        with patch.object(cd,'container',side_effect=mutation), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'automatic_state_migration_not_supported'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)

    def test_cd_schema_matches_runtime_export_exactly(self):
        node = shutil.which('node')
        if node is None:
            self.skipTest('Node is required for runtime schema comparison')
        root = Path(__file__).resolve().parents[1]
        result = subprocess.run([node,'--input-type=module','-e',"import{RESEARCH_RECOVERY_SCHEMA}from'./scripts/research-recovery.mjs';console.log(JSON.stringify(RESEARCH_RECOVERY_SCHEMA))"],cwd=root,capture_output=True,text=True,check=True)
        self.assertEqual(json.loads(result.stdout), cd.RESEARCH_RECOVERY_SCHEMA)



class ArchiveRecoveryCdTests(unittest.TestCase):
    setUp = LedgerTests.setUp
    install = ResearchRecoveryCdTests.install
    config = ResearchRecoveryCdTests.config
    def test_completion_intent_receipt_requires_exact_original_upload_and_sent_grant(self):
        self.install()
        request = 'morning-20261124-r1'
        ids = [str(uuid.UUID(int=i, version=4)) for i in range(1, 5)]
        command, ticket, post, complete = ids
        owner = str(uuid.UUID(int=5, version=4))
        doc = b'original'
        file_hash = hashlib.sha256(doc).hexdigest()
        manifest = json.dumps([dict(path='audit/sample.json', sha256=file_hash, bytes=len(doc))])
        payload = json.dumps(dict(schema_version='research_archive_v1',command_id=command,request_id=request,
            report_date='2026-11-24',previous_sha256=None,files=[dict(path='audit/sample.json',
            sha256=file_hash,content_base64=base64.b64encode(doc).decode())])).encode()
        archive_hash = hashlib.sha256(payload).hexdigest()
        key = 'archive:' + archive_hash + ':'
        source = f't4-receipt:{ticket}:complete:{post}:{complete}:2026-11-24T00:00:00.000Z'
        original = dict(file_id='FSOURCE',source_ts=None,sha256=archive_hash,bytes=len(payload))
        with connection(self.database) as database:
            database.execute('INSERT INTO research_archives VALUES(?,?,?,?,?,?,?,?,?)',
                (command,'2026-11-24',request,archive_hash,None,manifest,payload,source,'t4-sha256:' + archive_hash))
            database.execute("INSERT INTO research_archive_heads VALUES('2026-11-24',?)", (archive_hash,))
            for step, operation in [('ticket',ticket),('post',post),('complete',complete)]:
                args = json.dumps(dict(archive_sha256=archive_hash,permit_id=None,step=step,
                    file_id=None if step == 'ticket' else original['file_id'],source_ts=None,bytes=len(payload),sha256=archive_hash))
                input_hash = hashlib.sha256(args.encode()).hexdigest()
                database.execute("INSERT INTO research_control_ops VALUES(?,?,'native',?,?,?,?,1,0,?,NULL,NULL,NULL,?)",
                    (operation,request,key+step,input_hash,args,owner,'intent' if step == 'complete' else 'acknowledged',
                     None if step == 'complete' else json.dumps(original)))
            op = dict(operation_id=complete,kind='native',key=key+'complete',input_sha256=input_hash)
            wire = json.dumps(dict(action='reserve',request_id=request,command_id=command,owner_id=owner,epoch=1,
                args=dict(operations=[dict(op,input=json.loads(args),max_seconds=0)]))).encode()
            wire_hash = hashlib.sha256(wire).hexdigest()
            saved = dict(request_id=request,command_id=command,command_sha256=wire_hash,status='committed',dispatch_granted=True,
                run=dict(request_id=request,owner_id=owner,epoch=1),operations=[op])
            sent = '1795000100.000001'
            reply = '!ai-research control-receipt ' + json.dumps(dict(saved,source_ts=sent))
            database.execute("INSERT INTO research_control_commands VALUES(?,?,?,?,?)",(command,request,wire_hash,wire,json.dumps(saved)))
            database.execute("INSERT INTO research_control_events(source_ts,command_id,hash,bytes,phase,reply_text,reply_ts) VALUES(?,?,?,?,'sent',?,?)",
                (sent,command,wire_hash,wire,reply,'1795000100.000002'))
            database.execute(cd.HOST_ARCHIVE_GUARD)
        expected = cd.snapshot(self.database)
        config, operation = self.config()
        calls = []
        with patch.object(cd,'container',side_effect=lambda _c,_r,args,**kw:calls.append(args[-1])),                 patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            cd.compatibility(config,self.root,operation,expected)
        self.assertIn('HOST_ARCHIVE_COMPLETION_INTENT_VERSION!==1', calls[0])
        with connection(self.database) as database:
            database.execute("UPDATE research_control_events SET phase='ready'")
        with self.assertRaisesRegex(ValueError,'host_archive_native_claim_conflict'):
            cd.snapshot(self.database, settled=False)
        with connection(self.database) as database:
            database.execute("UPDATE research_control_events SET phase='sent'")
            database.execute("UPDATE research_control_ops SET input_hash='wrong' WHERE operation_id=?", (complete,))
        with self.assertRaisesRegex(ValueError,'host_archive_native_claim_conflict'):
            cd.snapshot(self.database)

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_staged_source_authority_requires_compatible_candidate_and_rollback(self):
        self.install()
        current = 'c' * 40
        (self.root / 'active.json').write_text(json.dumps({'commit': current}))
        (self.root / 'handoff.lock').touch(mode=0o600)
        config, operation = self.config()
        config = {**config, 'control': str(self.root), 'base': str(self.root)}
        rollback = self.root / 'releases' / current
        with connection(self.database) as database:
            database.execute("INSERT INTO research_control_commands VALUES(?,?,?,?,?)",
                             ('fixture', 'morning-20261124-r1', 'hash', b'{}',
                              '{"status":"source_dispatch_prepared","command_transport":"t4_direct_control_v1"}'))
            self.assertFalse(cd.direct_dispatch_runtime_required(database))
            self.assertTrue(cd.direct_source_dispatch_runtime_required(database))
        expected = cd.snapshot(self.database)
        failure = cd.CommandFailure(1, b'Error: direct_research_requires_compatible_release')

        def old_runtime(config, release, argv, **kwargs):
            self.assertIn(cd.DIRECT_SOURCE_DISPATCH_CAPABILITY, argv[-1])
            raise failure

        with patch.object(cd, 'container', side_effect=old_runtime), \
                patch.object(cd, 'legacy_dependency_mount', return_value=[]), patch.object(os, 'chown', create=True):
            with self.assertRaises(cd.CommandFailure):
                cd.compatibility(config, self.root, operation, expected)
        with patch.object(cd, 'health', return_value=True), \
                patch.object(cd, 'select_candidate', return_value={'commit': 'd' * 40}), \
                patch.object(cd, 'container', side_effect=old_runtime) as capability, \
                patch.object(cd, 'legacy_dependency_mount', return_value=[]), patch.object(cd, 'stage') as stage:
            with self.assertRaisesRegex(cd.Deferred, 'direct_research_requires_manual_cutover'):
                cd.tick(config)
            self.assertEqual(capability.call_args.args[1], rollback)
            stage.assert_not_called()
        self.assertEqual(cd.snapshot(self.database), expected)

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_dotted_report_history_requires_compatible_candidate_and_rollback(self):
        self.install()
        current = "c" * 40
        config, operation = self.config()
        config = {**config, "control": str(self.root), "base": str(self.root)}
        (self.root / "active.json").write_text(json.dumps({"commit": current}))
        (self.root / "handoff.lock").touch(mode=0o600)
        report = {"entries": [{"id": "suga", "event_key": "arxiv-2612.06289v1-suga"}]}
        entry = dict(path="reports/2026-11-24/report.json",
                     base64=base64.b64encode(json.dumps(report).encode()).decode())
        bundle = json.dumps({"files": [entry]}).encode()
        with connection(self.database) as database:
            database.execute("INSERT INTO jobs(id,phase,bytes) VALUES(?,'receipt_sent',?)",
                             ("morning-20261124-r1", bundle))
        expected = cd.snapshot(self.database)
        failure = cd.CommandFailure(1, b"Error: report_event_keys_require_compatible_release")

        def previous_reader(config, release, argv, **kwargs):
            self.assertIn(cd.REPORT_EVENT_KEY_CAPABILITY, argv[-1])
            raise failure

        with patch.object(cd, "container", side_effect=previous_reader), \
                patch.object(cd, "legacy_dependency_mount", return_value=[]), patch.object(os, "chown", create=True):
            with self.assertRaises(cd.CommandFailure):
                cd.compatibility(config, self.root, operation, expected)
        with patch.object(cd, "health", return_value=True), \
                patch.object(cd, "select_candidate", return_value={"commit": "d" * 40}), \
                patch.object(cd, "container", side_effect=previous_reader) as capability, \
                patch.object(cd, "legacy_dependency_mount", return_value=[]), patch.object(cd, "stage") as stage:
            with self.assertRaisesRegex(cd.Deferred, "report_event_keys_require_manual_cutover"):
                cd.tick(config)
            self.assertEqual(capability.call_args.args[1], self.root / "releases" / current)
            stage.assert_not_called()
        self.assertEqual(cd.snapshot(self.database), expected)

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_dotted_report_arriving_during_stage_does_not_stop_original(self):
        self.assert_dotted_cutover_defers(publish_during_stage=True)

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_dotted_writer_requires_compatible_rollback_before_start(self):
        self.assert_dotted_cutover_defers(publish_during_stage=False)

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_capability_arriving_after_the_probe_stops_before_drain(self):
        self.assert_dotted_cutover_defers(publish_during_stage=False, publish_after_probe=True)

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_reclaimed_direct_lease_after_the_probe_stops_before_drain(self):
        self.assert_dotted_cutover_defers(publish_during_stage=False, lease_after_probe=True)

    def assert_dotted_cutover_defers(self, *, publish_during_stage, publish_after_probe=False, lease_after_probe=False):
        import fcntl
        self.install()
        current = "c" * 40
        config, _ = self.config()
        unit = self.root / "publisher.service"
        unit.write_text("original")
        config = {**config, "control": str(self.root), "base": str(self.root),
                  "unit": str(unit), "node": str(self.root / "node")}
        (self.root / "active.json").write_text(json.dumps({"commit": current}))
        lock = self.root / "handoff.lock"
        lock.touch(mode=0o600)
        original = self.root / "releases" / current
        original.mkdir(parents=True)
        report = {"entries": [{"id": "suga", "event_key": "arxiv-2612.06289v1-suga"}]}
        entry = {"path": "reports/2026-11-24/report.json",
                 "base64": base64.b64encode(json.dumps(report).encode()).decode()}
        bundle = json.dumps({"files": [entry]}).encode()

        def retain_report():
            with connection(self.database) as database:
                database.execute("INSERT INTO jobs(id,phase,bytes) VALUES(?,'receipt_sent',?)",
                                 ("morning-20261124-r1", bundle))

        def stage_candidate(config, candidate, operation):
            if publish_during_stage:
                retain_report()
            staged = operation / 'release'
            staged.mkdir()
            (staged / '.publisher-cd-release.json').write_text(json.dumps({'commit': candidate['commit']}))
            (operation / 'staged.json').write_text('preserve staged evidence')
            return {"report_event_key_version": None if publish_during_stage or publish_after_probe or lease_after_probe else 1,
                    "unit_sha256": cd.digest(unit),
                    "config_sha256": cd.digest(Path(config["publisher_config"]))}

        def legacy_reader(config, release, argv, **kwargs):
            self.assertEqual(release, original)
            self.assertIn(cd.REPORT_EVENT_KEY_CAPABILITY, argv[-1])
            with lock.open("rb") as worker:
                fcntl.flock(worker, fcntl.LOCK_EX | fcntl.LOCK_NB)
            raise cd.CommandFailure(1, b"Error: report_event_keys_require_compatible_release")

        validate = cd.validate_rollback_capabilities

        def probe(config, release, requirements):
            validate(config, release, requirements)
            if publish_after_probe:
                self.assertFalse(requirements)
                retain_report()
            if lease_after_probe:
                self.assertFalse(requirements)
                with connection(self.database) as database:
                    database.execute(cd.DIRECT_RESEARCH_SCHEMA)
                    request = 'morning-20261125-r1'
                    now = cd.time.time_ns() // 1_000_000
                    database.execute('INSERT INTO research_control_runs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                                     (request, '2026-11-25', b'{}', 'a' * 64, 'owner', 1, 1, now + 60000, now, 0, None, None, None))
                    database.execute('INSERT INTO research_direct_archive_runs VALUES(?)', (request,))

        properties = {"ActiveState": "active", "MainPID": "77", "WorkingDirectory": str(original)}
        with patch.object(cd, "health", return_value=True), \
                patch.object(cd, "select_candidate", return_value={"commit": "d" * 40}), \
                patch.object(cd, "stage", side_effect=stage_candidate), \
                patch.object(cd, "properties", return_value=properties), \
                patch.object(cd, "verify_unit_binding"), \
                patch.object(cd, "unit_for", return_value="candidate"), \
                patch.object(cd, "legacy_dependency_mount", return_value=[]), \
                patch.object(cd, 'validate_rollback_capabilities', side_effect=probe), \
                patch.object(cd, "container", side_effect=legacy_reader), patch.object(cd, "run") as run:
            if lease_after_probe:
                reason = 'direct_research_lease_active'
            elif publish_after_probe:
                reason = 'publication_capabilities_changed_during_staging'
            else:
                reason = 'report_event_keys_require_manual_cutover'
            with self.assertRaisesRegex(cd.Deferred, reason):
                cd.tick(config)
            run.assert_not_called()
        self.assertFalse((self.root / "pending.json").exists())
        self.assertFalse(list(self.root.glob('d*-*/release')))
        self.assertEqual(len(list(self.root.glob('d*-*/staged.json'))), 1)
        self.assertEqual(unit.read_text(), "original")

    @unittest.skipUnless(os.name == 'posix', 'Linux Publisher ledger lock')
    def test_host_archive_requires_the_original_sqlite_guard_on_candidate_and_rollback(self):
        self.install()
        command = 'd1111111-1111-4111-8111-111111111111'
        request = 'morning-20261124-r1'
        file_hash = hashlib.sha256(b'original').hexdigest()
        payload = json.dumps(dict(schema_version='research_archive_v1', command_id=command, request_id=request,
            report_date='2026-11-24', previous_sha256=None, files=[dict(path='audit/sample.json', sha256=file_hash,
            content_base64=base64.b64encode(b'original').decode())])).encode()
        manifest = json.dumps([dict(path='audit/sample.json', sha256=file_hash, bytes=8)], separators=(',', ':'))
        archive_hash = hashlib.sha256(payload).hexdigest()
        ticket = 'a1111111-1111-4111-8111-111111111111'
        source = 't4-receipt:' + ticket + ':2026-11-24T00:00:00.000Z'
        original_input = dict(step='ticket',archive_sha256=archive_hash,sha256=archive_hash,bytes=len(payload),
                              permit_id=None,file_id=None,source_ts=None)
        original_result = dict(file_id='FSOURCE',source_ts=None,sha256=archive_hash,bytes=len(payload))
        guard = Path(cd.__file__).with_name('host-archive-guard.sql').read_text().strip()
        self.assertEqual(guard, cd.HOST_ARCHIVE_GUARD)
        with connection(self.database) as database:
            database.execute('INSERT INTO research_archives VALUES(?,?,?,?,?,?,?,?,?)',
                             (command, '2026-11-24', request, archive_hash, None, manifest, payload,
                              source, 't4-sha256:' + archive_hash))
            database.execute("INSERT INTO research_archive_heads VALUES('2026-11-24',?)", (archive_hash,))
            database.execute("INSERT INTO research_control_ops VALUES(?,?,'native',?,'input',?,'owner',1,0,'acknowledged',NULL,NULL,NULL,?)",
                             (ticket,request,'archive:'+archive_hash+':ticket',json.dumps(original_input),json.dumps(original_result)))
        with self.assertRaisesRegex(ValueError, 'incomplete_host_archive_guard'):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute(guard)
        expected = cd.snapshot(self.database)
        config, operation = self.config()
        with connection(self.database) as database:
            database.execute('DROP TRIGGER host_archive_native_guard')
            database.execute("INSERT INTO research_control_ops VALUES('op-native','morning-20261124-r1','native',?,'p','{}','owner',1,1,'intent',NULL,NULL,NULL,NULL)", ('archive:'+archive_hash+':post',))
            database.execute(guard)
        with self.assertRaisesRegex(ValueError,'host_archive_native_claim_conflict'):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("DELETE FROM research_control_ops WHERE operation_id='op-native'")
        current = 'c' * 40
        (self.root/'active.json').write_text(json.dumps({'commit': current}))
        (self.root / 'handoff.lock').touch(mode=0o600)
        live_config = {**config, 'control': str(self.root), 'base': str(self.root)}
        with patch.object(cd, 'health', return_value=True), patch.object(cd, 'select_candidate', return_value={'commit':'d'*40}), \
                patch.object(cd, 'compatibility') as probe, patch.object(cd, 'container') as capability, \
                patch.object(cd, 'legacy_dependency_mount', return_value=[]), \
                patch.object(cd, 'stage') as stage, patch.object(cd, 'run') as system:
            capability.side_effect = cd.CommandFailure(1, b'Error: host_archive_requires_compatible_release')
            with self.assertRaisesRegex(cd.Deferred, 'host_archive_requires_manual_cutover'):
                cd.tick(live_config)
            probe.assert_not_called()
            self.assertEqual(capability.call_args.args[1], self.root / 'releases' / current)
            capability.side_effect = None
            probe.side_effect = cd.CommandFailure(1, b'Error: host_archive_requires_compatible_release')
            with self.assertRaisesRegex(cd.Deferred, 'host_archive_requires_manual_cutover'):
                cd.tick(live_config)
            self.assertEqual(probe.call_args.args[1], self.root / 'releases' / current)
            self.assertIsNone(probe.call_args.kwargs['expected'])
            probe.side_effect = cd.CommandFailure(1, b'host_archive_requires_compatible_release')
            with self.assertRaises(cd.CommandFailure):
                cd.tick(live_config)
            stage.assert_not_called();system.assert_not_called()
            self.assertFalse((self.root/'pending.json').exists())
        with connection(self.database) as database:
            database.execute("UPDATE research_archives SET source_ts='1.000001'")
        with self.assertRaisesRegex(ValueError,'invalid_host_archive_provenance'):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("UPDATE research_archives SET source_ts=?", (source,))
            database.execute("UPDATE research_archives SET bytes=?", (b'different',))
        with self.assertRaisesRegex(ValueError,'invalid_host_archive_digest'):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute("UPDATE research_archives SET bytes=?", (payload,))
        def remove_guard(*args, **kwargs):
            mount = kwargs['extra'][1]
            copied = Path(mount[len('type=bind,src='):-len(',dst=/probe')])/'handoff.sqlite'
            with connection(copied) as database:
                database.execute('DROP TRIGGER host_archive_native_guard')
        with patch.object(cd,'container',side_effect=remove_guard), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'incomplete_host_archive_guard'):
                cd.compatibility(config,self.root,operation,expected)
        self.assertEqual(cd.snapshot(self.database),expected)
        scripts = self.root/'scripts'
        scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text('export class HandoffState{};export const handoffScope=x=>x;')
        (scripts/'notice-outbox.mjs').write_text('export class NoticeOutbox{};export const notificationScope=x=>x;')
        (scripts/'run-handoff.mjs').write_text('')
        (scripts/'research-control.mjs').write_text('export const HOST_ARCHIVE_RECEIPT_VERSION=0,REPOSITORY_RESEARCH_INPUTS_VERSION=1;')
        def legacy(config, release, arguments, **kwargs):
            result = subprocess.run(['node','--input-type=module','-e',arguments[-1]],cwd=release,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('Error: host_archive_requires_compatible_release',result.stderr.splitlines())
            raise ValueError('legacy_host_archive_runtime')
        with patch.object(cd,'container',side_effect=legacy), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'legacy_host_archive_runtime'):
                cd.compatibility(config,self.root,operation,expected)
        with connection(self.database) as database:
            tables = database.execute("SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'research_control_*'").fetchall()
            for (table,) in tables:
                database.execute('DROP TABLE ' + table)
        with self.assertRaisesRegex(ValueError,'incomplete_host_archive_guard'):
            cd.snapshot(self.database)

    def marker(self):
        with connection(self.database) as database:
            database.execute(cd.ARCHIVE_RECOVERY_SCHEMA)
            database.execute('INSERT INTO research_control_archive_recovery VALUES(1,1)')

    def test_archive_marker_exact_snapshot_and_row(self):
        self.install()
        before = cd.snapshot(self.database)
        with connection(self.database) as database:
            self.assertFalse(cd.archive_recovery_runtime_required(database))
        self.marker()
        after = cd.snapshot(self.database)
        self.assertNotEqual(before, after)
        with connection(self.database) as database:
            self.assertTrue(cd.archive_recovery_runtime_required(database))
            database.execute('DELETE FROM research_control_archive_recovery')
        with self.assertRaisesRegex(ValueError, 'invalid_archive_recovery_marker'):
            cd.snapshot(self.database)
        with connection(self.database) as database:
            database.execute('DROP TABLE research_control_archive_recovery')
            database.execute(cd.ARCHIVE_RECOVERY_SCHEMA.replace('CHECK(version=1)', 'CHECK(version>0)'))
            database.execute('INSERT INTO research_control_archive_recovery VALUES(1,1)')
        with self.assertRaisesRegex(ValueError, 'unsupported_research_control_schema'):
            cd.snapshot(self.database)

    def test_archive_marker_probe_and_no_legacy_install(self):
        self.install()
        config, operation = self.config()
        for installed in (False, True):
            if installed:
                self.marker()
            before = cd.snapshot(self.database)
            def probe(config, release, arguments, **kwargs):
                self.assertEqual('ARCHIVE_RECOVERY_VERSION' in arguments[-1], installed)
                mount = kwargs['extra'][1]
                copied = Path(mount[len('type=bind,src='):-len(',dst=/probe')]) / 'handoff.sqlite'
                self.assertEqual(cd.snapshot(copied), before)
            with patch.object(cd, 'container', side_effect=probe), patch.object(cd, 'legacy_dependency_mount', return_value=[]), patch.object(os, 'chown', create=True):
                cd.compatibility(config, self.root, operation, before)
            self.assertEqual(cd.snapshot(self.database), before)

    def test_archive_marker_incompatible_candidate_rejected_before_state_open(self):
        self.install(); self.marker()
        scripts = self.root / 'scripts'; scripts.mkdir()
        (scripts/'handoff-state.mjs').write_text("export class HandoffState{constructor(){throw Error('state_opened')}};export const handoffScope=x=>x;")
        (scripts/'notice-outbox.mjs').write_text("export class NoticeOutbox{};export const notificationScope=x=>x;")
        (scripts/'run-handoff.mjs').write_text("export function validateConfig(){throw Error('config_opened')}")
        (scripts/'research-archive-recovery.mjs').write_text('export const ARCHIVE_RECOVERY_VERSION=0;')
        config, operation = self.config(); before = cd.snapshot(self.database)
        def probe(config, release, arguments, **kwargs):
            result = subprocess.run(['node','--input-type=module','-e',arguments[-1]], cwd=release, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('archive_recovery_requires_compatible_release', result.stderr)
            self.assertNotIn('config_opened', result.stderr)
            self.assertNotIn('state_opened', result.stderr)
            raise ValueError('candidate_incompatible')
        with patch.object(cd,'container',side_effect=probe), patch.object(cd,'legacy_dependency_mount',return_value=[]), patch.object(os,'chown',create=True):
            with self.assertRaisesRegex(ValueError,'candidate_incompatible'):
                cd.compatibility(config,self.root,operation,before)
        self.assertEqual(cd.snapshot(self.database),before)


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(os.name == "posix", "Linux atomic file flags")
class DirectActiveLedgerTests(unittest.TestCase):
    def test_rejected_direct_command_requires_compatible_reader(self):
        with connection(":memory:") as db:
            db.execute("CREATE TABLE research_control_commands(result TEXT)")
            db.execute("INSERT INTO research_control_commands VALUES (?)", (json.dumps({"status": "rejected"}),))
            self.assertFalse(cd.direct_research_runtime_required(db))
            db.execute("INSERT INTO research_control_commands VALUES (?)",
                       (json.dumps({"status": "rejected", "command_transport": "t4_direct_control_v1"}),))
            self.assertTrue(cd.direct_research_runtime_required(db))

    def test_staged_source_compatibility_follows_only_retained_protocol_evidence(self):
        with connection(":memory:") as db:
            self.assertFalse(cd.direct_source_dispatch_runtime_required(db))
            db.execute("CREATE TABLE research_control_commands(result TEXT)")
            for receipt, needed in (
                ({"status": "dispatch_consumed", "kind": "model"}, False),
                ({"status": "committed", "direct_grant": {"transport": "t4_direct_control_v1"}}, False),
                ({"status": "committed", "direct_grant": {"source_dispatch_version": 1}}, True),
                ({"status": "source_dispatch_prepared"}, True),
                ({"status": "source_dispatch_expired"}, True),
                ({"status": "dispatch_consumed", "source_start_command_id": "fixture"}, True),
            ):
                with self.subTest(receipt=receipt):
                    db.execute("DELETE FROM research_control_commands")
                    db.execute("INSERT INTO research_control_commands VALUES (?)", (json.dumps(receipt),))
                    self.assertEqual(cd.direct_source_dispatch_runtime_required(db), needed)

    def test_direct_publication_gate_is_required_before_enable_or_pending_direct_job(self):
        with connection(":memory:") as db:
            self.assertFalse(cd.direct_publication_gate_required(db, {}))
            self.assertTrue(cd.direct_publication_gate_required(db, {"direct_cutover": {"fixture": True}}))
            db.execute("CREATE TABLE jobs(phase TEXT, bytes BLOB)")
            self.assertFalse(cd.direct_publication_gate_required(db, {}))
            db.execute("ALTER TABLE jobs ADD COLUMN detail TEXT")
            for phase, transport, needed in (
                ("received", "slack", False),
                ("received", "t4_direct_publication_v1", True),
                ("verified", "t4_direct_publication_v1", True),
                ("receipt_sent", "t4_direct_publication_v1", False),
            ):
                db.execute("DELETE FROM jobs")
                db.execute("INSERT INTO jobs (phase,detail) VALUES (?,?)", (phase, json.dumps({"intake_transport": transport})))
                self.assertEqual(cd.direct_publication_gate_required(db, {}), needed)

    def test_reprojected_publication_requires_compatible_runtime_until_complete(self):
        with connection(":memory:") as db:
            db.execute("CREATE TABLE jobs(phase TEXT, detail TEXT)")
            for phase, detail, required in (
                ("pr_open", {"pr": "fixture"}, False),
                ("pr_open", {"publication_base_sha": "a" * 40}, True),
                ("verified", {"publication_base_sha": "a" * 40}, True),
                ("receipt_sent", {"publication_base_sha": "a" * 40}, False),
            ):
                db.execute("DELETE FROM jobs")
                db.execute("INSERT INTO jobs VALUES (?,?)", (phase, json.dumps(detail)))
                self.assertEqual(cd.direct_publication_base_required(db), required)

    def test_hosted_editor_clock_requires_compatible_rollback_after_first_grant(self):
        with connection(":memory:") as db:
            self.assertFalse(cd.editor_clock_runtime_required(db))
            db.execute("CREATE TABLE research_control_commands(result TEXT)")
            for receipt, needed in (
                ({"status": "dispatch_consumed", "kind": "model", "key": "editor"}, False),
                ({"direct_grant": {"source_dispatch_version": 1}}, False),
                ({"direct_grant": {"editor_clock_version": 1}}, True),
                ({"status": "editor_clock_committed"}, True),
            ):
                db.execute("DELETE FROM research_control_commands")
                db.execute("INSERT INTO research_control_commands VALUES (?)", (json.dumps(receipt),))
                self.assertEqual(cd.editor_clock_runtime_required(db), needed)
        with connection(":memory:") as db:
            db.execute("CREATE TABLE research_control_runs(plan BLOB)")
            db.execute("INSERT INTO research_control_runs VALUES (?)",
                       (json.dumps({"files": {"ai_brief/resources/editor-clock-v1.json": "a" * 64}}).encode(),))
            self.assertTrue(cd.editor_clock_runtime_required(db))

    def test_recovered_editor_grant_requires_compatible_rollback(self):
        with connection(":memory:") as db:
            self.assertFalse(cd.editor_recovery_runtime_required(db))
            db.execute("CREATE TABLE research_control_commands(result TEXT)")
            db.execute("INSERT INTO research_control_commands VALUES (?)",
                       (json.dumps({"direct_grant": {"editor_clock_version": 1}}),))
            self.assertFalse(cd.editor_recovery_runtime_required(db))
            db.execute("INSERT INTO research_control_commands VALUES (?)",
                       (json.dumps({"direct_grant": {"editor_clock_version": 1, "replaces_command_id": "original"}}),))
            self.assertTrue(cd.editor_recovery_runtime_required(db))


    def test_dotted_event_key_guard_requires_durable_publication_evidence(self):
        def packet(key):
            report = {"entries": [{"id": "suga", "event_key": key}]}
            entry = {"path": "reports/2026-12-04/report.json",
                     "base64": base64.b64encode(json.dumps(report).encode()).decode()}
            return json.dumps({"files": [entry]}).encode()

        with connection(":memory:") as db:
            self.assertFalse(cd.report_event_key_runtime_required(db))
            db.execute("CREATE TABLE jobs(bytes BLOB)")
            db.execute("INSERT INTO jobs VALUES(?)", (packet("arxiv-2612-06289v1-suga"),))
            self.assertFalse(cd.report_event_key_runtime_required(db))
            db.execute("CREATE TABLE research_archives(request_id TEXT, hash TEXT, bytes BLOB)")
            db.execute("CREATE TABLE research_page_rounds(run_id TEXT, permit TEXT)")
            original = packet("arxiv-2612.06289v1-suga")
            digest = hashlib.sha256(original).hexdigest()
            wrapped = json.dumps({"files": [{"sha256": digest,
                "content_base64": base64.b64encode(original).decode()}]}).encode()
            archive_hash = hashlib.sha256(wrapped).hexdigest()
            db.execute("INSERT INTO research_archives VALUES('fixture',?,?)", (archive_hash, wrapped))
            self.assertFalse(cd.report_event_key_runtime_required(db))
            permit = {"archive_sha256": archive_hash, "bundle_sha256": digest}
            db.execute("INSERT INTO research_page_rounds VALUES('other',?)", (json.dumps(permit),))
            self.assertFalse(cd.report_event_key_runtime_required(db))
            db.execute("INSERT INTO research_page_rounds VALUES('fixture',?)", (json.dumps(permit),))
            self.assertTrue(cd.report_event_key_runtime_required(db))
            db.execute("DELETE FROM research_page_rounds")
            db.execute("INSERT INTO jobs VALUES(?)", (original,))
            self.assertTrue(cd.report_event_key_runtime_required(db))

    def test_direct_revision_reader_guard_only_follows_a_retained_revision(self):
        with connection(":memory:") as db:
            self.assertFalse(cd.direct_revision_runtime_required(db))
            db.execute("CREATE TABLE jobs(source_ts TEXT)")
            db.execute("INSERT INTO jobs VALUES ('t4-direct-submit:original')")
            self.assertFalse(cd.direct_revision_runtime_required(db))
            db.execute("CREATE TABLE research_direct_archive_runs(request_id TEXT PRIMARY KEY NOT NULL)")
            self.assertFalse(cd.direct_revision_runtime_required(db))
            db.execute("INSERT INTO jobs VALUES ('t4-direct-revise:correction')")
            self.assertTrue(cd.direct_revision_runtime_required(db))

    def test_only_active_ledger_failure_blocks_mutation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            marker = root / "active-ledger-blocked.json"
            state = root / "state"
            state.mkdir(mode=0o700)
            (state / "handoff.lock").touch(mode=0o600)
            db = state / "fixture.sqlite"
            worker_marker = state / "active-ledger-blocked.json"
            with patch.object(cd, "snapshot", side_effect=cd.Deferred("in_flight")):
                with self.assertRaises(cd.Deferred):
                    cd.validate_active_ledger(root, db, "a" * 40)
            self.assertFalse(marker.exists())
            with patch.object(cd, "snapshot", side_effect=ValueError("ledger_integrity")):
                with self.assertRaisesRegex(ValueError, "ledger_integrity"):
                    cd.validate_active_ledger(root, db, "a" * 40)
            self.assertEqual(json.loads(marker.read_text()), {"commit": "a" * 40})
            self.assertEqual(json.loads(worker_marker.read_text()), {"commit": "a" * 40})
            with patch.object(cd, "snapshot", return_value=None):
                cd.validate_active_ledger(root, db, "a" * 40, settled=False)
            self.assertFalse(marker.exists())
            self.assertFalse(worker_marker.exists())
