from contextlib import redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from deployment import direct_research_entry as entry
from deployment.direct_research_entry import allow_operation, parse_command, running_publisher_mode, verify_active_record

class DirectEntryTests(unittest.TestCase):
    def test_resolves_only_named_entry(self):
        self.assertEqual(parse_command("brief-direct head morning-20261203-r1 a-b"),
                         ["head", "morning-20261203-r1", "a-b"])
        for operation in ("source-prepare", "source-start", "source-expiry"):
            self.assertEqual(parse_command(f"brief-direct {operation} morning-20261203-r1 a b c"),
                             [operation, "morning-20261203-r1", "a", "b", "c"])
            self.assertFalse(allow_operation("--live", operation))
            self.assertTrue(allow_operation("--live-direct", operation))

    @unittest.skipUnless(os.name == "posix", "Linux flock fixture")
    def test_deployment_lock_contention_proves_child_was_never_invoked(self):
        import fcntl

        with TemporaryDirectory() as directory:
            root = Path(directory)
            lock = root / "deployment.lock"
            lock.touch(mode=0o600)
            owner = list(lock.stat())
            owner[4] = 0
            stdout = StringIO()
            with lock.open("rb") as held:
                fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
                with patch.object(entry, "CONTROL", root), patch.dict(os.environ, {
                    "SSH_ORIGINAL_COMMAND": "brief-direct source-start morning-20261203-r1 a b c",
                }), patch.object(os, "geteuid", return_value=0), patch.object(os, "fstat", return_value=os.stat_result(owner)), \
                        patch.object(entry, "invoke") as invoke, redirect_stdout(stdout):
                    self.assertEqual(entry.main(), 75)
                    invoke.assert_not_called()
                    self.assertEqual(json.loads(stdout.getvalue()), {
                        "status": "not_started", "code": "handoff_lock_busy", "retryable": True,
                    })

    def test_rejects_shell_operators_and_file_paths(self):
        for attempt in ("uname -a", "brief-direct head a b;uname",
                        "brief-direct head a /tmp/all", "brief-direct head a b\nid",
                        "brief-direct select a b 1", "brief-direct head  a b"):
            with self.subTest(attempt=attempt):
                with self.assertRaises(ValueError):
                    parse_command(attempt)

    def test_rejects_unconfirmed_and_pending_release(self):
        with TemporaryDirectory() as directory:
            control = Path(directory)
            (control / "active.json").write_text('{"commit":"current"}')
            with patch("deployment.direct_research_entry.trusted_file", side_effect=lambda path, _root: path):
                (control / "control-blocked.json").write_text('{"commit":"current"}')
                verify_active_record(control, "current", "receipt")
                verify_active_record(control, "current", "put")
                (control / "active-ledger-blocked.json").write_text('{"commit":"older"}')
                verify_active_record(control, "current", "command-receipt")
                with self.assertRaisesRegex(ValueError, "release_blocked"):
                    verify_active_record(control, "current", "put")
                (control / "active-ledger-blocked.json").unlink()
                (control / "control-blocked.json").unlink()
                (control / "blocked.json").write_text('{"commit":"current"}')
                with self.assertRaisesRegex(ValueError, "release_blocked"):
                    verify_active_record(control, "current")
                (control / "blocked.json").unlink()
                with self.assertRaisesRegex(ValueError, "not_confirmed"):
                    verify_active_record(control, "candidate")
                (control / "control-pending.json").write_text("{}")
                with self.assertRaisesRegex(ValueError, "pending"):
                    verify_active_record(control, "current")

    def test_normal_live_allows_only_historical_readback(self):
        for operation in ("receipt", "head", "manifest", "file", "publication"):
            self.assertTrue(allow_operation("--live", operation))
        for operation in ("control", "put", "submit", "day"):
            self.assertFalse(allow_operation("--live", operation))
            self.assertTrue(allow_operation("--live-direct", operation))

    @unittest.skipUnless(os.name == "posix", "Linux /proc fixture")
    def test_reports_running_mode_even_if_the_unit_has_been_reloaded(self):
        with TemporaryDirectory() as directory:
            base = Path(directory).resolve()
            proc = base / "proc"
            proc.mkdir()
            node = base / "node"
            node.touch()
            (proc / "cwd").symlink_to(base, target_is_directory=True)
            (proc / "exe").symlink_to(node)
            args = [os.fsencode(node), b"scripts/publisher-service.mjs", b"/config"]
            for mode in ("--live", "--live-direct"):
                (proc / "cmdline").write_bytes(b"\x00".join([*args, mode.encode(), b""]))
                self.assertEqual(running_publisher_mode(proc, base, node, "/config"), mode)


if __name__ == "__main__":
    unittest.main()
