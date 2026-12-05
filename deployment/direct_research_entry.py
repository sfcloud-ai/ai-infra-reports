#!/usr/bin/python3
"""Forced-command entry for the dedicated morning-brief SSH authorization."""
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

SERVICE = "ai-report-publisher"
ROOT = Path("/opt/ai-infra-report-publisher")
CONTROL = Path("/var/lib/ai-report-publisher-cd")
CONFIG = "/var/lib/report-publisher/config/publisher.json"
ENV = {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}
COMMAND = re.compile(r"brief-direct (?:control|dispatch|source-prepare|source-start|source-expiry|command-receipt|put|head|receipt|manifest|file|publication|submit|revise|day)(?: [a-zA-Z0-9-]{1,80}){2,5}")

def parse_command(raw):
    if len(raw) > 480 or not COMMAND.fullmatch(raw):
        raise ValueError("direct_ssh_command")
    return raw.split(" ")[1:]

def trusted_file(path, root):
    real = path.resolve(strict=True)
    def inside(candidate):
        return candidate == root or root in candidate.parents
    if real != path or not inside(real):
        raise ValueError("direct_ssh_path")
    for candidate in [real, *[p for p in real.parents if inside(p)]]:
        attrs = candidate.stat()
        if attrs.st_uid != 0 or attrs.st_mode & 0o022:
            raise ValueError("direct_ssh_mode")
    if not stat.S_ISREG(real.stat().st_mode):
        raise ValueError("direct_ssh_path")
    return real

def main():
    import fcntl

    arguments = parse_command(os.environ.get("SSH_ORIGINAL_COMMAND", ""))
    if os.geteuid() != 0:
        raise ValueError("direct_ssh_entry_identity")
    # Take the same root-owned deployment lock before resolving the unit.
    fd = os.open(CONTROL / "deployment.lock", os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077 or info.st_nlink != 1:
            raise ValueError("direct_ssh_lock")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            sys.stdout.write('{"status":"not_started","code":"handoff_lock_busy","retryable":true}\n')
            return 75
        return invoke(arguments)
    finally:
        os.close(fd)

def verify_active_record(control, commit, operation="control"):
    if any(os.path.lexists(control / name) for name in ("pending.json", "control-pending.json")):
        raise ValueError("direct_ssh_deployment_pending")
    record = trusted_file(control / "active.json", control)
    if json.loads(record.read_bytes()) != {"commit": commit}:
        raise ValueError("direct_ssh_release_not_confirmed")
    blocked = control / "blocked.json"
    if os.path.lexists(blocked) and json.loads(trusted_file(blocked, control).read_bytes()).get("commit") == commit:
        raise ValueError("direct_ssh_release_blocked")
    # The ledger survives code upgrades. A candidate poll failure does not
    # invalidate it; only the dedicated active-ledger check can set this block.
    marker = control / "active-ledger-blocked.json"
    if operation not in HISTORICAL_READS and os.path.lexists(marker):
        trusted_file(marker, control)
        raise ValueError("direct_ssh_release_blocked")


def running_publisher_mode(proc, working, node, config):
    if (proc / "cwd").resolve(strict=True) != working or (proc / "exe").resolve(strict=True) != node:
        raise ValueError("direct_ssh_running_release")
    argv = (proc / "cmdline").read_bytes().split(b"\x00")
    expected = [os.fsencode(node), b"scripts/publisher-service.mjs", os.fsencode(config)]
    if argv[:3] != expected or argv[3:] not in ([b"--live", b""], [b"--live-direct", b""]):
        raise ValueError("direct_ssh_running_mode")
    return argv[3].decode("ascii")


HISTORICAL_READS = {"command-receipt", "receipt", "head", "manifest", "file", "publication"}


def allow_operation(mode, operation):
    return mode == "--live-direct" or mode == "--live" and operation in HISTORICAL_READS


def invoke(arguments):
    import grp
    import pwd

    get = lambda name: subprocess.check_output(
        ["/usr/bin/systemctl", "show", SERVICE, f"--property={name}", "--value"],
        env=ENV, text=True, timeout=5).strip()
    if get("ActiveState") != "active" or get("User") != SERVICE or get("Group") != SERVICE:
        raise ValueError("direct_ssh_service_inactive")
    working = Path(get("WorkingDirectory"))
    if working.parent != ROOT / "releases" or not re.fullmatch(r"[a-f0-9]{40}",working.name):
        raise ValueError("direct_ssh_release")
    # Match only the executable's systemd field. Do not accept arbitrary unit args.
    unit = get("ExecStart")
    actual = re.search(r"(?:^|[{;] )path=(/opt/ai-infra-report-publisher/runtime/node-v[0-9.]+-linux-x64/bin/node) ;",unit)
    if actual is None:
        raise ValueError("direct_ssh_runtime")
    node = trusted_file(Path(actual.group(1)),ROOT / "runtime")
    verify_active_record(CONTROL, working.name, arguments[0])
    pid = get("MainPID")
    if not re.fullmatch(r"[1-9][0-9]*", pid):
        raise ValueError("direct_ssh_running_pid")
    mode = running_publisher_mode(Path("/proc") / pid, working, node, CONFIG)
    if get("MainPID") != pid or not allow_operation(mode, arguments[0]):
        raise ValueError("direct_ssh_transport_not_active")
    script = trusted_file(working / "scripts/direct-research-archive.mjs",ROOT / "releases")
    owner = pwd.getpwnam(SERVICE).pw_uid
    group = grp.getgrnam(SERVICE).gr_gid
    privilege = ["/usr/bin/setpriv", f"--reuid={owner}", f"--regid={group}",
                 "--clear-groups", "--no-new-privs"]
    child = subprocess.run([*privilege,str(node),str(script),CONFIG,*arguments],
                           cwd=working,env=ENV,timeout=180)
    return child.returncode

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.TimeoutExpired:
        sys.stdout.write('{"status":"not_confirmed","code":"direct_ssh_result_unknown"}\n')
        raise SystemExit(1)
    except (OSError,ValueError,subprocess.SubprocessError):
        sys.stdout.write('{"status":"not_started","code":"direct_ssh_entry_rejected"}\n')
        raise SystemExit(1)
