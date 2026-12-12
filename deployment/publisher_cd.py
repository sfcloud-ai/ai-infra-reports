"""固定主机入口：拉取通过 CI 的公开 main，在隔离环境验证后排空切换。"""

import base64
from contextlib import closing, contextmanager, ExitStack
import datetime
import hashlib
import http.client
import io
import json
import multiprocessing
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sqlite3
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.parse
import urllib.request
import uuid

REPOSITORY = "sfcloud-ai/ai-infra-reports"
SERVICE = "ai-report-publisher.service"
CONFIG = Path("/etc/ai-report-publisher-cd.json")
SHA = re.compile(r"[0-9a-f]{40}")
TABLES = {"publisher_intake_scan", "publisher_inbox", "scope", "jobs", "ready_migrations", "notice_scope", "notices", "notice_commands", "notice_recovery_authorizations", "remote_native_runs", "remote_native_ops", "recovery_control_successors", "scheduled_handoffs", "scheduled_bridge_scope", "scheduled_status_replies", "job_replacement_audit"}

RESEARCH_PAGE_SCHEMA = {
    'research_page_rounds': 'CREATE TABLE research_page_rounds(request_id TEXT PRIMARY KEY,run_id TEXT NOT NULL,revision INTEGER NOT NULL,previous_evidence TEXT NOT NULL,added TEXT NOT NULL,opened_at INTEGER NOT NULL,permit TEXT,UNIQUE(run_id,revision))',
    'research_page_staged': "CREATE TABLE research_page_staged(request_id TEXT PRIMARY KEY,report_date TEXT NOT NULL,hash TEXT NOT NULL,source_ts TEXT UNIQUE NOT NULL,file_id TEXT NOT NULL,bytes BLOB NOT NULL,phase TEXT NOT NULL DEFAULT 'staged',submit_ts TEXT)",
}
TABLES.update(RESEARCH_PAGE_SCHEMA)

RESEARCH_RECOVERY_SCHEMA = {
    'research_recovery_grants': 'CREATE TABLE research_recovery_grants(grant_id TEXT PRIMARY KEY,request_id TEXT NOT NULL,generation TEXT NOT NULL,plan_hash TEXT NOT NULL,previous_sha256 TEXT,sha256 TEXT UNIQUE NOT NULL,bytes BLOB NOT NULL,created_at INTEGER NOT NULL)',
    'research_recovery_authorizations': 'CREATE TABLE research_recovery_authorizations(sha256 TEXT PRIMARY KEY,reference TEXT NOT NULL,bytes BLOB NOT NULL,approved_at INTEGER NOT NULL)',
    'research_recovery_operations': 'CREATE TABLE research_recovery_operations(operation_id TEXT NOT NULL,request_id TEXT NOT NULL,grant_id TEXT NOT NULL,window_start INTEGER NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(operation_id,window_start))',
    'research_recovery_installation': 'CREATE TABLE research_recovery_installation(id INTEGER PRIMARY KEY CHECK(id=1),reference TEXT NOT NULL,installed_at INTEGER NOT NULL)',
}
TABLES.update(RESEARCH_RECOVERY_SCHEMA)

INTAKE_SCHEMA = {
    'publisher_intake_scan': 'CREATE TABLE publisher_intake_scan (\n   id INTEGER PRIMARY KEY CHECK(id=1), scope TEXT NOT NULL, watermark TEXT NOT NULL,\n   upper_bound TEXT, page_cursor TEXT)',
    'publisher_inbox': "CREATE TABLE publisher_inbox (\n   source_ts TEXT PRIMARY KEY, request_id TEXT NOT NULL, file_id TEXT NOT NULL,\n   hash TEXT NOT NULL, phase TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,\n   next_at INTEGER NOT NULL DEFAULT 0, last_attempt INTEGER NOT NULL DEFAULT 0, diagnostic TEXT)",
    'publisher_inbox_request': 'CREATE INDEX publisher_inbox_request ON publisher_inbox(request_id)',
}

PRODUCER_FENCE_SCHEMA = {
    'producer_quarantined_dates': 'CREATE TABLE producer_quarantined_dates(report_date TEXT PRIMARY KEY,evidence_reference TEXT NOT NULL)',
    'producer_admission_fence': 'CREATE TABLE producer_admission_fence(id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT NOT NULL,activation_ts TEXT NOT NULL,producer_scope_sha256 TEXT NOT NULL,installation_json TEXT NOT NULL,migration_reference TEXT NOT NULL)',
    'producer_admission_grants': 'CREATE TABLE producer_admission_grants(request_id TEXT PRIMARY KEY,report_date TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,file_id TEXT UNIQUE NOT NULL,generation TEXT NOT NULL,operation_id TEXT UNIQUE NOT NULL,registered_at INTEGER NOT NULL,source_ts TEXT UNIQUE)',
}
TABLES.update(PRODUCER_FENCE_SCHEMA)
SUBMISSION_SCHEMA = {
    'slack_submission_policy': 'CREATE TABLE slack_submission_policy(id INTEGER PRIMARY KEY CHECK(id=1),binding TEXT NOT NULL,evidence_reference TEXT NOT NULL)',
    'slack_submission_events': "CREATE TABLE slack_submission_events(source_ts TEXT PRIMARY KEY,kind TEXT NOT NULL,request_id TEXT NOT NULL,hash TEXT NOT NULL,file_id TEXT,target_ts TEXT,phase TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,last_attempt INTEGER NOT NULL DEFAULT 0,diagnostic TEXT)",
    'slack_staged_bundles': "CREATE TABLE slack_staged_bundles(request_id TEXT PRIMARY KEY,report_date TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,source_ts TEXT UNIQUE NOT NULL,file_id TEXT NOT NULL,bytes BLOB NOT NULL,phase TEXT NOT NULL DEFAULT 'staged',submit_ts TEXT)"
}
TABLES.update(SUBMISSION_SCHEMA)
RESEARCH_ARCHIVE_SCHEMA = {
    'research_archive_policy': 'CREATE TABLE research_archive_policy(id INTEGER PRIMARY KEY CHECK(id=1),binding TEXT NOT NULL,evidence_reference TEXT NOT NULL)',
    'research_archive_events': "CREATE TABLE research_archive_events(source_ts TEXT PRIMARY KEY,kind TEXT NOT NULL,request_id TEXT NOT NULL,hash TEXT NOT NULL,file_id TEXT,query TEXT,phase TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,last_attempt INTEGER NOT NULL DEFAULT 0,diagnostic TEXT,reply_text TEXT,reply_ts TEXT)",
    'research_archives': 'CREATE TABLE research_archives(command_id TEXT PRIMARY KEY,report_date TEXT NOT NULL,request_id TEXT NOT NULL,hash TEXT UNIQUE NOT NULL,previous_hash TEXT,manifest TEXT NOT NULL,bytes BLOB NOT NULL,source_ts TEXT UNIQUE NOT NULL,file_id TEXT NOT NULL)',
    'research_archive_heads': 'CREATE TABLE research_archive_heads(report_date TEXT PRIMARY KEY,hash TEXT NOT NULL)'
}
TABLES.update(RESEARCH_ARCHIVE_SCHEMA)
DIRECT_RESEARCH_SCHEMA = "CREATE TABLE research_direct_archive_runs(request_id TEXT PRIMARY KEY NOT NULL)"
TABLES.add("research_direct_archive_runs")
ARCHIVE_RECOVERY_SCHEMA = 'CREATE TABLE research_control_archive_recovery(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL CHECK(version=1))'
HOST_ARCHIVE_GUARD = """CREATE TRIGGER host_archive_native_guard BEFORE INSERT ON research_control_ops
WHEN NEW.kind = 'native' AND substr(NEW.operation_key, 1, 8) = 'archive:'
 AND EXISTS (
   SELECT 1 FROM research_archives
   WHERE request_id = NEW.request_id AND hash = substr(NEW.operation_key, 9, 64)
     AND file_id = 't4-sha256:' || hash
 )
BEGIN
 SELECT RAISE(ABORT, 'archive_already_received_on_host');
END"""

RESEARCH_CONTROL_SCHEMA = {
    'research_control_policy': 'CREATE TABLE research_control_policy(id INTEGER PRIMARY KEY CHECK(id=1),binding TEXT NOT NULL,evidence_reference TEXT NOT NULL)',
    'research_control_runs': 'CREATE TABLE research_control_runs(request_id TEXT PRIMARY KEY,report_date TEXT UNIQUE NOT NULL,plan BLOB NOT NULL,plan_hash TEXT NOT NULL,owner_id TEXT NOT NULL,epoch INTEGER NOT NULL,revision INTEGER NOT NULL,lease_until INTEGER NOT NULL,started_at INTEGER NOT NULL,charged_seconds REAL NOT NULL,inputs_hash TEXT,checkpoint_hash TEXT,permit TEXT)',
    'research_control_ops': 'CREATE TABLE research_control_ops(operation_id TEXT PRIMARY KEY,request_id TEXT NOT NULL,kind TEXT NOT NULL,operation_key TEXT NOT NULL,input_hash TEXT NOT NULL,input TEXT NOT NULL,owner_id TEXT NOT NULL,epoch INTEGER NOT NULL,reserved_seconds INTEGER NOT NULL,phase TEXT NOT NULL,elapsed_seconds REAL,result_archive TEXT,result_file TEXT,native_result TEXT)',
    'research_control_commands': 'CREATE TABLE research_control_commands(command_id TEXT PRIMARY KEY,request_id TEXT NOT NULL,hash TEXT NOT NULL,bytes BLOB NOT NULL,result TEXT NOT NULL)',
    'research_control_submissions': 'CREATE TABLE research_control_submissions(source_ts TEXT PRIMARY KEY,permit_id TEXT NOT NULL)',
    'research_control_events': "CREATE TABLE research_control_events(source_ts TEXT PRIMARY KEY,command_id TEXT NOT NULL,hash TEXT NOT NULL,bytes BLOB NOT NULL,phase TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,reply_text TEXT,reply_ts TEXT,diagnostic TEXT)",
}
TABLES.update(RESEARCH_CONTROL_SCHEMA)
REPORT_PART_SCHEMA = 'CREATE TABLE research_control_report_parts(permit_id TEXT NOT NULL,part INTEGER NOT NULL,source_ts TEXT UNIQUE NOT NULL,file_id TEXT NOT NULL,sha256 TEXT NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(permit_id,part))'
TABLES.update({'research_control_archive_recovery', 'research_control_report_parts'})
EDITION_MIGRATION_SCHEMA = 'CREATE TABLE research_control_edition_migrations(request_id TEXT PRIMARY KEY,receipt TEXT NOT NULL)'
TABLES.add('research_control_edition_migrations')


# Authorized pre-publication corrections retain the complete original payload.
# This historical evidence is not an unresolved live job and is never migrated.
JOB_REPLACEMENT_SCHEMA = "CREATE TABLE job_replacement_audit (request_id TEXT NOT NULL, original_hash TEXT NOT NULL, original_source_ts TEXT NOT NULL, original_bytes BLOB NOT NULL, original_phase TEXT NOT NULL, original_detail TEXT NOT NULL, replacement_hash TEXT NOT NULL, replacement_commit TEXT NOT NULL, replaced_at TEXT NOT NULL, reason TEXT NOT NULL, PRIMARY KEY(request_id, original_hash))"

SCHEDULED_SCHEMA = {
    "scheduled_handoffs": "CREATE TABLE scheduled_handoffs (request_id TEXT PRIMARY KEY, binding TEXT NOT NULL, phase TEXT NOT NULL, result TEXT, poll_order INTEGER NOT NULL DEFAULT 0)",
    "scheduled_bridge_scope": "CREATE TABLE scheduled_bridge_scope (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL)",
    "scheduled_status_replies": "CREATE TABLE scheduled_status_replies (source_ts TEXT PRIMARY KEY, hash TEXT NOT NULL, phase TEXT NOT NULL, text TEXT NOT NULL, reply_ts TEXT, poll_order INTEGER NOT NULL DEFAULT 0)",
}


RECOVERY_SCHEMA = {
    "CREATE TABLE notice_recovery_authorizations (recovery_id TEXT PRIMARY KEY, report_id TEXT UNIQUE NOT NULL, binding TEXT NOT NULL, binding_sha256 TEXT NOT NULL, original_notice TEXT NOT NULL, authorization TEXT NOT NULL, phase TEXT NOT NULL, grant_command_id TEXT, replacement_file_id TEXT)",
    "CREATE TRIGGER notice_recovery_keep_evidence BEFORE UPDATE OF recovery_id,report_id,binding,binding_sha256,original_notice,authorization ON notice_recovery_authorizations BEGIN SELECT RAISE(ABORT,'Immutable recovery authorization'); END",
    "CREATE TRIGGER notice_recovery_no_delete BEFORE DELETE ON notice_recovery_authorizations BEGIN SELECT RAISE(ABORT,'Immutable recovery authorization'); END",
}

REMOTE_JOURNAL_SCHEMA = {
    "CREATE TABLE remote_native_runs (report_id TEXT PRIMARY KEY, binding TEXT NOT NULL, binding_sha256 TEXT NOT NULL, revision INTEGER NOT NULL, phase TEXT NOT NULL, next_attempt_at INTEGER NOT NULL, deferrals INTEGER NOT NULL, retry_reason TEXT)",
    "CREATE TABLE remote_native_ops (report_id TEXT NOT NULL, operation TEXT NOT NULL, input_sha256 TEXT NOT NULL, executor_id TEXT NOT NULL, intent_command_id TEXT NOT NULL UNIQUE, phase TEXT NOT NULL, evidence_command_id TEXT, result_sha256 TEXT, PRIMARY KEY(report_id,operation))",
    "CREATE TRIGGER remote_native_binding_immutable BEFORE UPDATE OF report_id,binding,binding_sha256 ON remote_native_runs BEGIN SELECT RAISE(ABORT,'Immutable remote journal binding'); END",
    "CREATE TRIGGER remote_native_run_keep BEFORE DELETE ON remote_native_runs BEGIN SELECT RAISE(ABORT,'Remote journal cannot be deleted'); END",
    "CREATE TRIGGER remote_native_intent_immutable BEFORE UPDATE OF report_id,operation,input_sha256,executor_id,intent_command_id ON remote_native_ops BEGIN SELECT RAISE(ABORT,'Immutable remote operation intent'); END",
    "CREATE TRIGGER remote_native_op_keep BEFORE DELETE ON remote_native_ops BEGIN SELECT RAISE(ABORT,'Remote operation cannot be deleted'); END",
}


RECOVERY_SUCCESSOR_SCHEMA = {
    "CREATE TABLE recovery_control_successors (report_id TEXT PRIMARY KEY, successor_id TEXT UNIQUE NOT NULL, plan TEXT NOT NULL, plan_sha256 TEXT NOT NULL, authorization TEXT NOT NULL)",
    "CREATE TRIGGER recovery_successor_no_update BEFORE UPDATE ON recovery_control_successors BEGIN SELECT RAISE(ABORT,'Immutable recovery successor'); END",
    "CREATE TRIGGER recovery_successor_no_delete BEFORE DELETE ON recovery_control_successors BEGIN SELECT RAISE(ABORT,'Immutable recovery successor'); END",
    "CREATE TRIGGER recovery_successor_grant_guard BEFORE UPDATE ON notice_recovery_authorizations WHEN NEW.phase='consumed' AND EXISTS(SELECT 1 FROM recovery_control_successors WHERE report_id=NEW.report_id) BEGIN SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM recovery_control_successors s JOIN notice_commands c ON c.id=NEW.grant_command_id WHERE s.report_id=NEW.report_id AND json_extract(s.plan,'$.command_id')=NEW.grant_command_id AND json_extract(s.plan,'$.command_sha256')=c.hash AND json_extract(s.plan,'$.file_id')=NEW.replacement_file_id) THEN RAISE(ABORT,'Recovery command permanently fenced') END; END",
}


class Deferred(Exception):
    """只读条件尚未满足，本轮不切换服务。"""


class ForwardDeadline(Deferred):
    """The stable entry exhausted the budget before application activation."""


class CommandFailure(ValueError):
    """隔离命令的有限诊断，只保存到本轮 root 私有操作目录。"""

    def __init__(self, code, output):
        super().__init__("bounded_command_failed")
        self.code = code
        self.output = output[-128 * 1024:]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def atomic(path, data, mode=0o600):
    temporary = path.with_name(path.name + "." + uuid.uuid4().hex + ".tmp")
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)
    fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def save(path, value):
    atomic(path, (json.dumps(value, sort_keys=True) + "\n").encode())


def admin_path(path, directory=False):
    info = path.lstat()
    predicate = stat.S_ISDIR if directory else stat.S_ISREG
    if (path.resolve() != path or not predicate(info.st_mode) or info.st_uid != 0
            or stat.S_IMODE(info.st_mode) & 0o022 or (not directory and info.st_nlink != 1)):
        raise ValueError("unsafe_admin_path")
    for parent in path.parents:
        info = parent.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or stat.S_IMODE(info.st_mode) & 0o022:
            raise ValueError("unsafe_admin_parent")


def load_config():
    admin_path(CONFIG)
    config = json.loads(CONFIG.read_text())
    fields = {"base", "control", "state", "publisher_config", "unit", "node", "git", "image", "uid", "gid", "validation_uid"}
    if set(config) != fields:
        raise ValueError("unexpected_cd_config")
    if (any(type(config[k]) is not int or config[k] <= 0 for k in ("uid", "gid", "validation_uid"))
            or config["validation_uid"] == config["uid"]
            or not re.fullmatch(r"sha256:[0-9a-f]{64}", config["image"])):
        raise ValueError("invalid_cd_identity")
    for key in ("base", "control", "state", "publisher_config", "unit", "node", "git"):
        path = Path(config[key])
        if not path.is_absolute() or path.resolve() != path or not re.fullmatch(r"/[A-Za-z0-9_./-]+", str(path)):
            raise ValueError("invalid_cd_path")
    for key in ("base", "control", "node", "git"):
        admin_path(Path(config[key]), directory=True)
    admin_path(Path(config["base"]) / "releases", directory=True)
    if stat.S_IMODE(Path(config["control"]).stat().st_mode) != 0o700:
        raise ValueError("private_cd_control_required")
    admin_path(Path(config["unit"]))
    for key, mode in (("state", 0o700), ("publisher_config", 0o600)):
        info = Path(config[key]).lstat()
        if info.st_uid != config["uid"] or info.st_gid != config["gid"] or stat.S_IMODE(info.st_mode) != mode:
            raise ValueError("publisher_private_layout_changed")
    publisher = json.loads(Path(config["publisher_config"]).read_text())
    if publisher["state_dir"] != config["state"]:
        raise ValueError("publisher_state_binding_changed")
    return config


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, url):
        raise ValueError("unexpected_source_redirect")


def fetch(url, limit):
    if urllib.parse.urlsplit(url).hostname not in ("api.github.com", "codeload.github.com"):
        raise ValueError("unexpected_source_host")
    request = urllib.request.Request(url, headers={"User-Agent": "ai-infra-publisher-cd",
        "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=30) as response:
        raw = response.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("source_response_too_large")
    return raw


def github(path):
    return json.loads(fetch("https://api.github.com/repos/" + REPOSITORY + path, 2 * 1024 * 1024))


def select_candidate(current, api=github):
    if not SHA.fullmatch(current):
        raise ValueError("invalid_active_commit")
    target = api("/git/ref/heads/main")["object"]
    if target.get("type") != "commit" or not SHA.fullmatch(target.get("sha", "")):
        raise ValueError("invalid_main_ref")
    commit = target["sha"]
    if commit == current:
        return None
    comparison = api("/compare/" + current + "..." + commit + "?per_page=1")
    if (comparison.get("status") != "ahead" or comparison.get("base_commit", {}).get("sha") != current
            or comparison.get("merge_base_commit", {}).get("sha") != current):
        raise ValueError("main_is_not_forward_only")
    query = "/actions/workflows/validate.yml/runs?branch=main&event=push&head_sha=" + commit + "&per_page=20"
    runs = api(query).get("workflow_runs", [])
    matching = [run for run in runs if run.get("head_sha") == commit and run.get("head_branch") == "main"
                and run.get("event") == "push" and run.get("path") == ".github/workflows/validate.yml"
                and run.get("repository", {}).get("full_name") == REPOSITORY]
    if not matching:
        raise Deferred("main_ci_not_found")
    latest = max(matching, key=lambda run: (run["id"], run.get("run_attempt", 1)))
    if latest.get("status") != "completed" or latest.get("conclusion") != "success":
        raise Deferred("main_ci_not_successful")
    return {"commit": commit, "run_id": latest["id"], "run_attempt": latest.get("run_attempt", 1)}


def archive_files(raw, commit):
    if not SHA.fullmatch(commit) or len(raw) > 32 * 1024 * 1024:
        raise ValueError("source_archive_identity")
    prefix, files, total, names = "ai-infra-reports-" + commit, {}, 0, set()
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        for item in archive:
            name = PurePosixPath(item.name)
            if (len(names) >= 10000 or str(name) in names or name.is_absolute() or ".." in name.parts
                    or not name.parts or name.parts[0] != prefix or not (item.isdir() or item.isfile())):
                raise ValueError("unsafe_source_archive")
            names.add(str(name))
            relative = PurePosixPath(*name.parts[1:])
            if relative.parts and relative.parts[0] in (".git", "node_modules", ".publisher-cd-release.json"):
                raise ValueError("unexpected_source_directory")
            if item.isdir():
                continue
            total += item.size
            if not relative.parts or item.size < 0 or total > 150 * 1024 * 1024:
                raise ValueError("expanded_source_limit")
            with archive.extractfile(item) as stream:
                data = stream.read(item.size + 1)
            if len(data) != item.size:
                raise ValueError("incomplete_archive_file")
            files[str(relative)] = (data, bool(item.mode & 0o111))
    if not {"package.json", "package-lock.json", "scripts/publisher-service.mjs"} <= set(files):
        raise ValueError("publisher_release_entry_missing")
    return files


def producer_fence_snapshot(database):
    objects = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name IN ('producer_admission_fence','producer_admission_grants','producer_quarantined_dates') ORDER BY name").fetchall()
    if not objects:
        return None
    expected = {('table', name, sql) for name, sql in PRODUCER_FENCE_SCHEMA.items()}
    expected |= {('index', 'sqlite_autoindex_producer_quarantined_dates_1', None)}
    expected |= {('index', 'sqlite_autoindex_producer_admission_grants_' + str(i), None) for i in range(1, 6)}
    if set(objects) != expected:
        raise ValueError('unsupported_producer_fence_schema')
    rows = database.execute('SELECT id,generation,activation_ts,producer_scope_sha256,installation_json,migration_reference FROM producer_admission_fence').fetchall()
    if len(rows) != 1 or rows[0][0] != 1:
        raise ValueError('incomplete_producer_fence')
    _, generation, activation, scope, installation, reference = rows[0]
    identity = json.loads(installation)
    if (not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}', generation)
            or not re.fullmatch(r'\d{10}\.\d{6}', activation) or not re.fullmatch(r'[a-f0-9]{64}', scope)
            or not isinstance(identity, dict) or set(identity) != {'journal_device', 'journal_inode', 'lock_device', 'lock_inode'}
            or any(not isinstance(v, str) or not re.fullmatch(r'0|[1-9][0-9]{0,31}', v) for v in identity.values())
            or not isinstance(reference, str) or not 0 < len(reference) <= 512):
        raise ValueError('invalid_producer_fence_binding')
    return generation, activation


def fenced_intake_is_ineligible(database, fence, row):
    # Match assertFencedEnvelope: a phase label cannot waive a live admission.
    request, bundle_hash, file_id, source = row
    prior = database.execute('SELECT hash,source_ts,detail FROM jobs WHERE id=?', (request,)).fetchone()
    if prior:
        original_file = json.loads(prior[2]).get('intake_file_id')
        return not (prior[0] == bundle_hash and prior[1] == source and (not original_file or original_file == file_id))
    grant = database.execute('SELECT generation,hash,file_id,source_ts FROM producer_admission_grants WHERE request_id=?', (request,)).fetchone()
    return not (grant and grant[0] == fence[0] and source >= fence[1] and grant[1] == bundle_hash
                and grant[2] == file_id and (not grant[3] or grant[3] == source))


@contextmanager
def ledger_connection(path, *, readonly=True, forward=False):
    endpoint = path.as_uri() + "?mode=ro" if readonly else path
    timeout = forward_timeout(5) if forward else 5
    with closing(sqlite3.connect(endpoint, uri=readonly, timeout=timeout)) as database:
        if forward:
            database.set_progress_handler(forward_deadline_passed, 4096)
        try:
            yield database
        except sqlite3.OperationalError:
            if forward:
                check_forward_deadline()
            raise


def snapshot(path, settled=True, *, fingerprint=True, revalidate_settlement=False, forward=False):
    with ledger_connection(path, forward=forward) as database:
        database.execute("PRAGMA query_only=ON")
        database.execute("BEGIN")
        if database.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError("ledger_integrity")
        recovery = database.execute("SELECT type,name,sql FROM sqlite_master WHERE name='notice_recovery_authorizations' OR tbl_name='notice_recovery_authorizations' AND type='trigger' AND name!='recovery_successor_grant_guard' ORDER BY name").fetchall()
        if recovery and {row[2] for row in recovery} != RECOVERY_SCHEMA:
            raise ValueError("unsupported_recovery_schema")
        journal = database.execute("SELECT type,name,sql FROM sqlite_master WHERE name IN ('remote_native_runs','remote_native_ops') OR tbl_name IN ('remote_native_runs','remote_native_ops') AND type='trigger' ORDER BY name").fetchall()
        if journal and {row[2] for row in journal} != REMOTE_JOURNAL_SCHEMA:
            raise ValueError("unsupported_remote_journal_schema")
        successor = database.execute("SELECT type,name,sql FROM sqlite_master WHERE name IN ('recovery_control_successors','recovery_successor_grant_guard') OR tbl_name='recovery_control_successors' AND type='trigger' ORDER BY name").fetchall()
        if successor and {row[2] for row in successor} != RECOVERY_SUCCESSOR_SCHEMA:
            raise ValueError('unsupported_recovery_successor_schema')
        allowed = {row[1] for row in recovery + journal + successor if row[0] == 'trigger'}
        host_guard = database.execute("SELECT type,name,sql FROM sqlite_master WHERE name='host_archive_native_guard'").fetchall()
        if host_guard:
            if host_guard != [('trigger', 'host_archive_native_guard', HOST_ARCHIVE_GUARD)]:
                raise ValueError('invalid_host_archive_guard')
            allowed.add('host_archive_native_guard')
        objects = database.execute("SELECT name FROM sqlite_master WHERE type IN ('view','trigger')").fetchall()
        if any(row[0] not in allowed for row in objects):
            raise ValueError("unsupported_ledger_object")
        tables = database.execute("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").fetchall()
        if not {"scope", "jobs"} <= {row[0] for row in tables} <= TABLES:
            raise ValueError("unsupported_ledger_schema")
        direct = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name='research_direct_archive_runs'").fetchall()
        if direct:
            expected = {("table", "research_direct_archive_runs", DIRECT_RESEARCH_SCHEMA),
                        ("index", "sqlite_autoindex_research_direct_archive_runs_1", None)}
            if set(direct) != expected or "research_control_runs" not in {row[0] for row in tables}:
                raise ValueError("unsupported_direct_research_schema")
            if database.execute("SELECT 1 FROM research_direct_archive_runs d LEFT JOIN research_control_runs r USING(request_id) WHERE r.request_id IS NULL LIMIT 1").fetchone():
                raise ValueError("unbound_direct_research_run")
        fence = producer_fence_snapshot(database)
        submissions = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name IN ('slack_submission_policy','slack_submission_events','slack_staged_bundles') ORDER BY name").fetchall()
        if submissions:
            expected = {('table', name, sql) for name, sql in SUBMISSION_SCHEMA.items()} | {
                ('index', 'sqlite_autoindex_slack_submission_events_1', None),
                *{('index', 'sqlite_autoindex_slack_staged_bundles_' + str(n), None) for n in range(1, 4)}}
            if set(submissions) != expected or not fence:
                raise ValueError('unsupported_slack_submission_schema')
            policies = database.execute('SELECT id,binding,evidence_reference FROM slack_submission_policy').fetchall()
            if len(policies) != 1 or policies[0][0] != 1 or not policies[0][2]:
                raise ValueError('incomplete_slack_submission_policy')
            policy = json.loads(policies[0][1])
            if (set(policy) != {'activation_ts', 'first_report_date', 'generation', 'publisher_scope_sha256', 'fence_generation'}
                    or not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}', policy['generation'])
                    or not re.fullmatch(r'\d{10}\.\d{6}', policy['activation_ts']) or policy['activation_ts'] < fence[1]
                    or datetime.date.fromisoformat(policy['first_report_date']).isoformat() != policy['first_report_date']
                    or policy['fence_generation'] != fence[0]
                    or policy['publisher_scope_sha256'] != database.execute('SELECT value FROM scope WHERE id=1').fetchone()[0]
                    or database.execute('SELECT 1 FROM producer_admission_grants').fetchone()):
                raise ValueError('invalid_slack_submission_policy')
        research = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name LIKE 'research_archive%' ORDER BY name").fetchall()
        if research:
            expected = {('table', name, sql) for name, sql in RESEARCH_ARCHIVE_SCHEMA.items()} | {
                ('index', 'sqlite_autoindex_research_archive_events_1', None),
                ('index', 'sqlite_autoindex_research_archive_heads_1', None),
                *{('index', 'sqlite_autoindex_research_archives_' + str(n), None) for n in range(1, 4)}}
            if set(research) != expected or not submissions:
                raise ValueError('unsupported_research_archive_schema')
            records = database.execute('SELECT id,binding,evidence_reference FROM research_archive_policy').fetchall()
            if len(records) != 1 or records[0][0] != 1 or not records[0][2]:
                raise ValueError('incomplete_research_archive_policy')
            archive_policy = json.loads(records[0][1])
            if (set(archive_policy) != {'generation', 'activation_ts', 'first_report_date', 'publisher_scope_sha256', 'submission_generation'}
                    or not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}', archive_policy['generation'])
                    or not re.fullmatch(r'\d{10}\.\d{6}', archive_policy['activation_ts'])
                    or archive_policy['activation_ts'] < policy['activation_ts']
                    or datetime.date.fromisoformat(archive_policy['first_report_date']).isoformat() != archive_policy['first_report_date']
                    or archive_policy['first_report_date'] < policy['first_report_date']
                    or archive_policy['submission_generation'] != policy['generation']
                    or archive_policy['publisher_scope_sha256'] != policy['publisher_scope_sha256']):
                raise ValueError('invalid_research_archive_policy')
        authority = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name LIKE 'research_control_%' ORDER BY name").fetchall()
        has_host_archive = False
        if research:
            markers = database.execute("""SELECT hash,file_id,source_ts,bytes FROM research_archives
                WHERE file_id GLOB 't4-sha256:*' OR source_ts GLOB 't4-receipt:*'""")
            for archive_hash, file_id, source_ts, archive_bytes in markers:
                if file_id != 't4-sha256:' + archive_hash or not source_ts.startswith('t4-receipt:') or source_ts == 't4-receipt:':
                    raise ValueError('invalid_host_archive_provenance')
                if hashlib.sha256(archive_bytes).hexdigest() != archive_hash:
                    raise ValueError('invalid_host_archive_digest')
                has_host_archive = True
        if has_host_archive != bool(host_guard) or has_host_archive and not authority:
            raise ValueError('incomplete_host_archive_guard')
        if authority:
            expected = {('table', name, sql) for name, sql in RESEARCH_CONTROL_SCHEMA.items()} | {
                ('index', 'sqlite_autoindex_' + name + '_' + str(n), None)
                for name, count in [('research_control_runs', 2), ('research_control_ops', 1),
                                    ('research_control_commands', 1), ('research_control_submissions', 1),
                                    ('research_control_events', 1)] for n in range(1, count + 1)}
            expected.update(host_guard)
            if any(row[1] == 'research_control_report_parts' for row in authority):
                expected.update({('table', 'research_control_report_parts', REPORT_PART_SCHEMA),
                                 ('index', 'sqlite_autoindex_research_control_report_parts_1', None),
                                 ('index', 'sqlite_autoindex_research_control_report_parts_2', None)})
            if any(row[1] == 'research_control_edition_migrations' for row in authority):
                expected.update({('table', 'research_control_edition_migrations', EDITION_MIGRATION_SCHEMA),
                                 ('index', 'sqlite_autoindex_research_control_edition_migrations_1', None)})
            if any(row[1] == 'research_control_archive_recovery' for row in authority):
                expected.add(('table', 'research_control_archive_recovery', ARCHIVE_RECOVERY_SCHEMA))
                # Exact schema is checked before querying its version row.
                if set(authority) != expected:
                    raise ValueError('unsupported_research_control_schema')
                if database.execute('SELECT id,version FROM research_control_archive_recovery').fetchall() != [(1, 1)]:
                    raise ValueError('invalid_archive_recovery_marker')
            if set(authority) != expected or not research:
                raise ValueError('unsupported_research_control_schema')
            if has_host_archive:
                for archive_hash, request, source_ts, size in database.execute(
                        "SELECT hash,request_id,source_ts,length(bytes) FROM research_archives WHERE file_id='t4-sha256:'||hash"):
                    key = 'archive:' + archive_hash + ':'
                    records = list(database.execute("""SELECT operation_key,operation_id,phase,input,input_hash,native_result,owner_id,epoch
                        FROM research_control_ops WHERE request_id=? AND kind='native' AND operation_key IN (?,?,?)""",
                        (request, key + 'ticket', key + 'post', key + 'complete')))
                    phases = {row[0]: row[1:] for row in records}
                    ticket = phases.get(key + 'ticket')
                    completion_marker = re.fullmatch(r't4-receipt:([0-9a-f-]{36}):complete:([0-9a-f-]{36}):([0-9a-f-]{36}):(.+)', source_ts)
                    if completion_marker:
                        post, complete = phases.get(key + 'post'), phases.get(key + 'complete')
                        if (len(records) != 3 or not all((ticket, post, complete))
                                or (ticket[0], post[0], complete[0]) != completion_marker.group(1, 2, 3)
                                or (ticket[1], post[1], complete[1]) != ('acknowledged', 'acknowledged', 'intent')
                                or not ticket[4] or not post[4] or complete[4] is not None):
                            raise ValueError('host_archive_native_claim_conflict')
                        original = json.loads(ticket[4])
                        original_file = original.get('file_id') or ''
                        if (not re.fullmatch(r'F[A-Z0-9]+', original_file) or original !=
                                {'file_id': original_file, 'source_ts': None, 'bytes': size, 'sha256': archive_hash}
                                or json.loads(post[4]) != original):
                            raise ValueError('host_archive_native_claim_conflict')
                        for step, record in [('ticket', ticket), ('post', post), ('complete', complete)]:
                            if (hashlib.sha256(record[2].encode()).hexdigest() != record[3]
                                    or json.loads(record[2]) != {'archive_sha256': archive_hash, 'permit_id': None,
                                        'step': step, 'file_id': None if step == 'ticket' else original_file,
                                        'source_ts': None, 'bytes': size, 'sha256': archive_hash}):
                                raise ValueError('host_archive_native_claim_conflict')
                        prefix = '!ai-research control-receipt '
                        replies = database.execute("""SELECT e.source_ts,e.reply_ts,e.reply_text,c.command_id,c.hash,c.bytes,c.result
                            FROM research_control_events e JOIN research_control_commands c
                              ON c.command_id=e.command_id AND c.hash=e.hash AND c.bytes=e.bytes
                            WHERE c.request_id=? AND e.phase='sent' AND json_extract(CAST(c.bytes AS TEXT),'$.action') IN ('reserve','resume')
                               AND c.result LIKE ?""", (request, '%' + complete[0] + '%'))
                        grant = {'operation_id': complete[0], 'kind': 'native', 'key': key+'complete', 'input_sha256': complete[3]}
                        for sent, replied, raw, command_id, digest, wire, result in replies:
                            if (not re.fullmatch(r'\d{10}\.\d{6}', sent or '') or
                                    not re.fullmatch(r'\d{10}\.\d{6}', replied or '') or replied <= sent
                                    or not (raw or '').startswith(prefix) or hashlib.sha256(wire).hexdigest() != digest):
                                continue
                            reply = json.loads(raw[len(prefix):])
                            if reply.pop('source_ts',None) != sent or reply != json.loads(result):
                                continue
                            cmd, run = json.loads(wire), reply.get('run') or {}
                            issued = cmd.get('owner_id'), cmd.get('epoch')
                            epoch = issued[1]
                            is_epoch = type(epoch) in (int, float) and 0 <= epoch <= 1000000 and int(epoch) == epoch
                            args = cmd.get('args',{})
                            reservation = (cmd.get('action') == 'reserve' and issued == complete[5:7]
                                and {**grant,'input':json.loads(complete[2]),'max_seconds':0} in args.get('operations',[]))
                            resumption = (cmd.get('action') == 'resume' and is_epoch and epoch >= complete[6]
                                and args == {'operation_id': complete[0]})
                            if ((reservation or resumption) and cmd.get('command_id') == command_id and cmd.get('request_id') == request
                                    and re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}', issued[0] or '') and is_epoch
                                    and reply.get('command_id') == command_id and reply.get('command_sha256') == digest
                                    and reply.get('request_id') == request and reply.get('status') == 'committed'
                                    and reply.get('dispatch_granted') is True and not reply.get('replayed') and not reply.get('grant_expired')
                                    and (run.get('request_id'),run.get('owner_id'),run.get('epoch')) == (request,*issued)
                                    and grant in reply.get('operations',[])):
                                break
                        else:
                            raise ValueError('host_archive_native_claim_conflict')
                        continue
                    if key + 'complete' in phases or ticket and ticket[1] != 'acknowledged':
                        raise ValueError('host_archive_native_claim_conflict')
                    post = phases.get(key + 'post')
                    # Legacy v1 input is still subject to the original verifier.
                    recovery_marker = re.fullmatch(r't4-receipt:([0-9a-f-]{36}):([0-9a-f-]{36}):(.+)', source_ts)
                    if post is None and recovery_marker is None:
                        continue
                    if (len(records) != 2 or not recovery_marker or not ticket or not post
                            or ticket[0] != recovery_marker[1] or post[0] != recovery_marker[2]
                            or post[1] not in ('intent', 'unknown') or post[4] is not None
                            or hashlib.sha256(post[2].encode()).hexdigest() != post[3]):
                        raise ValueError('host_archive_native_claim_conflict')
                    original_file = json.loads(ticket[4])['file_id']
                    if json.loads(post[2]) != {'archive_sha256': archive_hash, 'permit_id': None, 'step': 'post',
                            'file_id': original_file, 'source_ts': None, 'bytes': size, 'sha256': archive_hash}:
                        raise ValueError('host_archive_native_claim_conflict')
            records = database.execute('SELECT id,binding,evidence_reference FROM research_control_policy').fetchall()
            if len(records) != 1 or records[0][0] != 1 or not records[0][2]:
                raise ValueError('incomplete_research_control_policy')
            control_policy = json.loads(records[0][1])
            original_keys = {'generation', 'activation_ts', 'first_report_date', 'archive_generation', 'publisher_scope_sha256'}
            if (set(control_policy) not in (original_keys, original_keys | {'protocol'})
                    or ('protocol' in control_policy and control_policy['protocol'] != 'repository_inputs_v1')
                    or not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}', control_policy['generation'])
                    or not re.fullmatch(r'\d{10}\.\d{6}', control_policy['activation_ts'])
                    or control_policy['activation_ts'] < archive_policy['activation_ts']
                    or datetime.date.fromisoformat(control_policy['first_report_date']).isoformat() != control_policy['first_report_date']
                    or control_policy['first_report_date'] < archive_policy['first_report_date']
                    or control_policy['archive_generation'] != archive_policy['generation']
                    or control_policy['publisher_scope_sha256'] != archive_policy['publisher_scope_sha256']):
                raise ValueError('invalid_research_control_policy')
        research_recovery = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name LIKE 'research_recovery_%' ORDER BY name").fetchall()
        if research_recovery:
            expected = {('table', name, sql) for name, sql in RESEARCH_RECOVERY_SCHEMA.items()} | {
                ('index', 'sqlite_autoindex_' + name + '_' + str(n), None)
                for name, count in [('research_recovery_grants', 2), ('research_recovery_authorizations', 1),
                                    ('research_recovery_operations', 1)] for n in range(1, count + 1)}
            if set(research_recovery) != expected or not authority:
                raise ValueError('unsupported_research_recovery_schema')
            installations = database.execute('SELECT id,reference,installed_at FROM research_recovery_installation').fetchall()
            if (len(installations) != 1 or installations[0][0] != 1
                    or not isinstance(installations[0][1], str) or not installations[0][1].strip()
                    or not isinstance(installations[0][2], int) or installations[0][2] < 0):
                raise ValueError('incomplete_research_recovery_installation')
        pages = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name LIKE 'research_page_%' ORDER BY name").fetchall()
        if pages:
            expected = {('table', name, sql) for name, sql in RESEARCH_PAGE_SCHEMA.items()} | {
                ('index', 'sqlite_autoindex_' + name + '_' + str(n), None)
                for name in RESEARCH_PAGE_SCHEMA for n in (1, 2)}
            if set(pages) != expected or not authority:
                raise ValueError('unsupported_research_page_schema')
        replacement = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name='job_replacement_audit'").fetchall()
        if replacement and set(replacement) != {
                ("table", "job_replacement_audit", JOB_REPLACEMENT_SCHEMA),
                ("index", "sqlite_autoindex_job_replacement_audit_1", None)}:
            raise ValueError("unsupported_job_replacement_schema")
        scheduled = {name: sql for name, sql in tables if name in SCHEDULED_SCHEMA}
        if (any(SCHEDULED_SCHEMA[name] != sql for name, sql in scheduled.items())
                or ("scheduled_handoffs" in scheduled) != ("scheduled_bridge_scope" in scheduled)):
            raise ValueError("unsupported_scheduled_schema")
        intake = database.execute("SELECT type,name,sql FROM sqlite_master WHERE tbl_name IN ('publisher_intake_scan','publisher_inbox') OR name IN ('publisher_intake_scan','publisher_inbox','publisher_inbox_request') ORDER BY name").fetchall()
        if intake:
            expected = {("index" if name == "publisher_inbox_request" else "table", name, sql)
                        for name, sql in INTAKE_SCHEMA.items()} | {("index", "sqlite_autoindex_publisher_inbox_1", None)}
            if set(intake) != expected:
                raise ValueError("unsupported_intake_schema")
            scans = database.execute("SELECT id,scope FROM publisher_intake_scan").fetchall()
            if len(scans) != 1 or scans[0][0] != 1 or not re.fullmatch(r"[a-f0-9]{64}", scans[0][1]):
                raise ValueError("incomplete_intake_scope")
            if settled and database.execute("SELECT count(*) FROM publisher_intake_scan WHERE upper_bound IS NOT NULL OR page_cursor IS NOT NULL").fetchone()[0]:
                raise Deferred("unfinished_intake_scan")
        result = [["recovery_schema", recovery]] if recovery else []
        if host_guard:
            result.append(["host_archive_guard", host_guard])
        if pages:
            result.append(["research_page_schema", pages])
        if research_recovery:
            result.append(["research_recovery_schema", research_recovery])
        if intake:
            result.append(["intake_schema", intake])
        if journal:
            result.append(["remote_journal_schema", journal])
        if successor:
            result.append(["recovery_successor_schema", successor])
        for name, sql in tables:
            columns = database.execute("PRAGMA table_info(" + name + ")").fetchall()
            if any(not re.fullmatch(r"[a-z_][a-z0-9_]*", col[1]) for col in columns):
                raise ValueError("unsupported_ledger_column")
            if not fingerprint:
                continue
            keys = [col[1] for col in sorted(columns, key=lambda col: col[5]) if col[5]]
            rows = database.execute("SELECT * FROM " + name + " ORDER BY " + (",".join(keys) if keys else "rowid"))
            result.append([name, sql, [[{"base64": base64.b64encode(value).decode()} if isinstance(value, bytes) else value
                                      for value in row] for row in rows]])
        if settled or revalidate_settlement:
            require_settled_operations(database, {row[0] for row in tables}, fence, allow_pending=not settled)
        if fingerprint:
            return hashlib.sha256(json.dumps(result, separators=(",", ":")).encode()).hexdigest()


def require_settled_operations(database, table_names, fence, *, allow_pending=False):
    # A retained byte range waits for an external authenticated share.
    # Compatible releases resume it in place, including unknown POSTs.
    waiting = ""
    if 'research_control_report_parts' in table_names:
        waiting = (" AND NOT (phase='receiving' AND kind='part-0' AND EXISTS "
                   "(SELECT 1 FROM research_control_report_parts p WHERE p.part=0 "
                   "AND p.source_ts=slack_submission_events.source_ts AND p.file_id=slack_submission_events.file_id))")
    pending_reasons = []
    if 'research_page_staged' in table_names and database.execute("SELECT 1 FROM research_page_staged WHERE phase!='admitted'").fetchone():
        pending_reasons.append('unfinished_page_submission')
    if 'slack_submission_policy' in table_names:
        if database.execute("SELECT 1 FROM slack_submission_events WHERE phase='fenced' AND diagnostic IS NOT NULL AND NOT json_valid(diagnostic)").fetchone():
            raise ValueError('invalid_slack_submission_diagnostic')
        if (database.execute("SELECT 1 FROM slack_submission_events WHERE phase!='done' AND NOT coalesce(phase='fenced' AND json_extract(diagnostic,'$.stage')='research_publication' AND json_extract(diagnostic,'$.outcome')='rejected',0)" + waiting).fetchone()
                or database.execute("SELECT 1 FROM slack_staged_bundles WHERE phase!='admitted'").fetchone()):
            pending_reasons.append('unfinished_slack_submission')
    if 'publisher_inbox' in table_names:
        pending = database.execute("SELECT request_id,hash,file_id,source_ts,phase,diagnostic FROM publisher_inbox WHERE phase!='admitted'")
        for row in pending:
            if row[4] != 'fenced' or not (settled_edition_intake(row) or fence and fenced_intake_is_ineligible(database, fence, row[:4])):
                pending_reasons.append('in_flight_or_unknown_operation')
    if 'scheduled_handoffs' in table_names:
        try:
            require_settled_scheduled(database)
        except Deferred as error:
            pending_reasons.append(str(error))
    for name, phase in (("jobs", "receipt_sent"), ("notices", "sender_reported"), ("notice_commands", "response_sent"), ("notice_recovery_authorizations", "consumed"), ("remote_native_runs", "complete"), ("remote_native_ops", "acknowledged"), ("scheduled_status_replies", "sent")):
        if name in table_names and database.execute("SELECT count(*) FROM " + name + " WHERE phase!=?", (phase,)).fetchone()[0]:
            pending_reasons.append('in_flight_or_unknown_operation')
    # Revalidation must execute the same integrity checks. Healthy unfinished
    # work can continue once the guard clears, so only deployment requires drain.
    if pending_reasons and not allow_pending:
        raise Deferred(pending_reasons[0])


def require_settled_scheduled(database):
    """网页修订无发送；被接续的原任务须跟到已完成的真实 successor。"""
    rows = {row[0]: row[1:] for row in database.execute('SELECT request_id,binding,phase,result FROM scheduled_handoffs')}
    def bound(request_id):
        binding, phase, encoded = rows[request_id]
        try:
            identity, result = json.loads(binding), json.loads(encoded)
            if (set(identity) != {'request_id', 'report_date', 'report_commit', 'bundle_sha256'}
                    or identity['request_id'] != request_id or any(result.get(k) != v for k, v in identity.items())):
                raise ValueError('scheduled_binding_differs')
            return identity, result
        except (TypeError, ValueError, AttributeError):
            raise Deferred('in_flight_or_unknown_operation') from None
    for request_id, (_, phase, _) in rows.items():
        if phase == 'complete':
            continue
        if phase in {'policy_rejected', 'awaiting_first_delivery'}:
            identity, result = bound(request_id)
            if result.get('status') != 'rejected' or result.get('error') != 'first_notice_requires_all_six_articles':
                raise Deferred('in_flight_or_unknown_operation')
            continue
        seen = set()
        while phase == 'superseded' and len(seen) <= 100:
            if request_id in seen:
                raise Deferred('in_flight_or_unknown_operation')
            seen.add(request_id)
            identity, result = bound(request_id)
            successor = result.get('superseded_by')
            if (result.get('phase') != 'superseded' or result.get('status') == 'sent' or successor not in rows
                    or not isinstance(successor, str) or not re.fullmatch('morning-' + identity['report_date'].replace('-', '') + r'-r(?:[2-9]|[1-9][0-9]+)', successor)):
                raise Deferred('in_flight_or_unknown_operation')
            next_identity, _ = bound(successor)
            if next_identity['report_date'] != identity['report_date']:
                raise Deferred('in_flight_or_unknown_operation')
            request_id, phase = successor, rows[successor][1]
        identity, result = bound(request_id)
        if phase == 'complete':
            if (result.get('phase') != 'complete' or result.get('status') != 'sent'
                    or type(result.get('parts_sent')) is not int or result['parts_sent'] <= 0 or result['parts_sent'] != result.get('parts_total')):
                raise Deferred('in_flight_or_unknown_operation')
        elif phase != 'skipped' or not (result.get('phase') == result.get('status') == 'skipped'
                and result.get('delivery_kind') == 'web_only' and type(result.get('parts_total')) is int
                and type(result.get('parts_sent')) is int and result.get('parts_total') == result.get('parts_sent') == 0
                and result.get('images', []) == [] and type(result.get('report_revision')) is int and result['report_revision'] > 1):
            raise Deferred('in_flight_or_unknown_operation')


def run(arguments, timeout=30, cwd=None):
    result = subprocess.run(arguments, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            timeout=timeout, env={"PATH": "/usr/bin:/bin", "HOME": "/root"})
    if result.returncode:
        raise CommandFailure(result.returncode, result.stdout)
    return result.stdout.decode().strip()


def container(config, work, arguments, network="none", uid=None, extra=(), readonly=False, forward=False, probe=None):
    name = "report-cd-" + uuid.uuid4().hex
    user = str(config["validation_uid"] if uid is None else uid)
    group = str(config["gid"]) if uid == config["uid"] else user
    command = ["/usr/bin/docker", "run", "--rm", "--pull", "never", "--name", name,
        "--network", network, "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
        "--user", user + ":" + group, "--pids-limit", "128", "--memory", "1g", "--cpus", "1",
        "--tmpfs", "/tmp:rw,exec,nosuid,nodev,size=256m,uid=" + user + ",gid=" + group,
        "--mount", "type=bind,src=" + str(work) + ",dst=/work" + (",readonly" if readonly else ""), "--workdir", "/work",
        "--mount", "type=bind,src=" + config["node"] + ",dst=/node,readonly",
        "--mount", "type=bind,src=" + config["git"] + ",dst=/git,readonly"]
    command += list(extra) + ["--entrypoint", "/usr/bin/env", config["image"], "-i",
        "PATH=/node/bin:/git/bin:/usr/local/bin:/usr/bin:/bin", "HOME=/tmp", "TMPDIR=/tmp",
        "REPORT_GIT_BIN=/git/bin/git", "GIT_EXEC_PATH=/git/libexec/git-core", "NODE_ENV=test"] + arguments
    timeout = forward_timeout(900, reserve=30) if forward else 900
    if probe is not None:
        marker = probe_container_marker(probe)
        try:
            save(marker, {"container": name, "probe": probe.name})
        except OSError as error:
            raise Deferred("isolated_probe_intent_unavailable") from error
    succeeded = False
    try:
        result = run(command, timeout=timeout)
        succeeded = True
        return result
    except subprocess.TimeoutExpired:
        if forward and timeout < 900:
            raise ForwardDeadline("application_forward_deadline_expired") from None
        if probe is not None:
            raise Deferred("isolated_probe_timed_out") from None
        raise
    except CommandFailure as error:
        if probe is not None and error.code == 125:
            raise Deferred("isolated_probe_transport_unavailable") from error
        raise
    finally:
        failure = sys.exc_info()[1]
        cleanup_confirmed = succeeded and probe is not None
        if not cleanup_confirmed:
            try:
                cleanup = subprocess.run(["/usr/bin/docker", "rm", "-f", name], capture_output=True, timeout=30, check=False)
                cleanup_confirmed = (cleanup.returncode == 0
                                     or cleanup.stderr.strip() == ("Error response from daemon: No such container: " + name).encode())
            except (OSError, subprocess.TimeoutExpired):
                if probe is None:
                    raise
        if probe is not None:
            if cleanup_confirmed:
                try:
                    marker.unlink()
                except OSError:
                    # A known exit is sufficient to finish the fingerprint check.
                    # The retained intent prevents another CD tick from proceeding.
                    pass
            elif not isinstance(failure, Deferred):
                raise Deferred("isolated_probe_cleanup_unconfirmed")


def properties():
    values = run(["/bin/systemctl", "show", SERVICE, "--property=MainPID,ActiveState,SubState,WorkingDirectory,User,Group,NoNewPrivileges,ProtectSystem,ProtectHome,ReadWritePaths,Restart,NeedDaemonReload"])
    return dict(line.split("=", 1) for line in values.splitlines())


def verify_unit_binding(config, service, release):
    import pwd, grp
    if (pwd.getpwnam(service["User"]).pw_uid != config["uid"]
            or grp.getgrnam(service["Group"]).gr_gid != config["gid"]):
        raise ValueError("publisher_service_account_changed")
    if (service["WorkingDirectory"] != str(release) or service["Restart"] != "no"
            or service["ReadWritePaths"] != config["state"] or service["NoNewPrivileges"] != "yes"
            or service["ProtectSystem"] != "strict" or service["ProtectHome"] != "yes"):
        raise ValueError("publisher_unit_binding_changed")


def health(config, commit, after=None, pid=None):
    value = json.loads((Path(config["state"]) / "health.json").read_text())
    checked = datetime.datetime.fromisoformat(value["checked_at"].replace("Z", "+00:00"))
    age = (datetime.datetime.now(datetime.timezone.utc) - checked).total_seconds()
    return (value.get("healthy") is True and value.get("commit") == commit and 0 <= age < 180
            and value.get("successful_checks", 0) >= 2 and (after is None or checked >= after)
            and (pid is None or "pid" not in value or str(value["pid"]) == str(pid)))


def resumable_original(path):
    """仅允许原代码继续已知阶段；未知外部写入仍需核对，不重放。"""
    allowed = {"jobs": {"received", "pr_open", "merged", "verified", "receipt_sent"},
               "notices": {"reserved", "sender_reported"},
               "notice_commands": {"received", "response_ready", "response_sent"}}
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as database:
        tables = {row[0] for row in database.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        for name, phases in allowed.items():
            if name in tables and not {row[0] for row in database.execute("SELECT DISTINCT phase FROM " + name)} <= phases:
                raise Deferred("unknown_write_prevents_original_resume")


def dependency_tree(work):
    """先验证依赖根本身，再遍历；容器写入的链接不能引导 root 读取主机目录。"""
    modules = work / "node_modules"
    if modules.is_symlink() or not stat.S_ISDIR(modules.lstat().st_mode) or modules.resolve() != modules:
        raise ValueError("unsafe_dependency_root")
    modules.resolve().relative_to(work.resolve())
    for base, directories, names in os.walk(modules, followlinks=False):
        for name in directories + names:
            path = Path(base) / name
            mode = path.lstat().st_mode
            if stat.S_ISLNK(mode):
                if Path(os.readlink(path)).is_absolute():
                    raise ValueError("absolute_dependency_link")
                try:
                    path.resolve().relative_to(work.resolve())
                except ValueError as error:
                    raise ValueError("dependency_link_escapes_release") from error
            elif not (stat.S_ISDIR(mode) or stat.S_ISREG(mode)):
                raise ValueError("unsafe_dependency_type")
    return modules


def unit_for(unit, release, node, config):
    lines, counts = [], {"WorkingDirectory": 0, "ExecStart": 0}
    for line in unit.splitlines():
        key = line.partition("=")[0]
        if key in counts:
            counts[key] += 1
            if key == "WorkingDirectory":
                line = "WorkingDirectory=" + str(release)
            else:
                mode_match = re.search(r"""[ \t]+(?:(--live(?:-direct)?)|"(--live(?:-direct)?)"|'(--live(?:-direct)?)')[ \t]*$""", line)
                if not mode_match:
                    raise ValueError("ambiguous_service_unit")
                mode = next(value for value in mode_match.groups() if value)
                line = "ExecStart=" + str(node / "bin/node") + " scripts/publisher-service.mjs " + str(config) + " " + mode
        lines.append(line)
    if counts != {"WorkingDirectory": 1, "ExecStart": 1}:
        raise ValueError("ambiguous_service_unit")
    return "\n".join(lines) + "\n"


def require_same_filesystem(operation, release_parent):
    if operation.stat().st_dev != release_parent.stat().st_dev:
        raise Deferred("cross_filesystem_staging_not_supported")
    # 同一设备的两个 bind mount 仍可能拒绝 rename；在停服务前验证实际路径。
    name = ".publisher-cd-rename-" + uuid.uuid4().hex
    source, target = operation / name, release_parent / name
    source.mkdir(mode=0o700)
    identity = source.stat()
    try:
        if target.exists() or target.is_symlink():
            raise ValueError("unexpected_promotion_probe_target")
        try:
            os.rename(source, target)
            os.rename(target, source)
        except OSError as error:
            raise Deferred("stage_promotion_not_available") from error
    finally:
        for path in (source, target):
            if path.exists() or path.is_symlink():
                current = path.lstat()
                if (not stat.S_ISDIR(current.st_mode) or path.resolve() != path
                        or (current.st_dev, current.st_ino) != (identity.st_dev, identity.st_ino)):
                    raise ValueError("promotion_probe_identity_changed")
                path.rmdir()


def stage(config, candidate, operation):
    commit = candidate["commit"]
    require_same_filesystem(operation, Path(config["base"]) / "releases")
    if shutil.disk_usage(operation).free < 2 * 1024 ** 3:
        raise Deferred("insufficient_release_capacity")
    files = archive_files(fetch("https://codeload.github.com/" + REPOSITORY + "/tar.gz/" + commit, 32 * 1024 * 1024), commit)
    work = operation / "work"
    work.mkdir(mode=0o755)
    for name, (data, executable) in files.items():
        target = work / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        target.chmod(0o755 if executable else 0o644)
    for base, directories, names in os.walk(work):
        os.chown(base, config["validation_uid"], config["validation_uid"])
        for name in names:
            os.chown(Path(base) / name, config["validation_uid"], config["validation_uid"])
    npm = ["/node/bin/node", "/node/lib/node_modules/npm/bin/npm-cli.js"]
    phase = "dependencies"
    try:
        container(config, work, npm + ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], network="bridge")
        phase = "validation"
        log = container(config, work, npm + ["run", "check"])
    except CommandFailure as failure:
        atomic(operation / "stage-failed.log", failure.output)
        save(operation / "stage-failed.json", {"commit": commit, "phase": phase,
             "exit_code": failure.code, "log_sha256": hashlib.sha256(failure.output).hexdigest(),
             "production_credentials_mounted": False})
        raise
    atomic(operation / "validation.log", log.encode())
    for name, (data, _) in files.items():
        path = work / name
        if path.is_symlink() or path.read_bytes() != data:
            raise ValueError("validated_source_changed")
    modules = dependency_tree(work)
    # 每次预检均暂存于本轮私有目录；CI 暂时不可用不会占住正式 SHA 路径。
    release = operation / "release"
    release.mkdir(mode=0o755)
    for name, (data, executable) in files.items():
        path = release / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        path.chmod(0o555 if executable else 0o444)
    shutil.copytree(modules, release / "node_modules", symlinks=True)
    atomic(release / ".publisher-cd-release.json", (json.dumps({"commit": commit}) + "\n").encode(), mode=0o444)
    for base, directories, names in os.walk(release, followlinks=False):
        os.chmod(base, 0o555)
        for name in names:
            path = Path(base) / name
            if not path.is_symlink():
                os.chmod(path, 0o555 if path.stat().st_mode & 0o111 else 0o444)
    proof = {**candidate, "source_files": {name: hashlib.sha256(data).hexdigest() for name, (data, _) in files.items()},
             "report_event_key_version": json.loads(files["package.json"][0]).get("reportEventKeyVersion"),
             "config_sha256": digest(Path(config["publisher_config"])), "unit_sha256": digest(Path(config["unit"])),
             "validation": "npm run check", "validation_network": "none", "production_credentials_mounted": False}
    save(operation / "staged.json", proof)
    if work.resolve() != work or work.parent != operation:
        raise ValueError("unexpected_staging_cleanup_path")
    shutil.rmtree(work)
    return proof


def dependency_mount_paths(base, link, target):
    """历史依赖只允许保留 release 内的 node_modules 目录，不扩大挂载范围。"""
    prefix = base / "releases"
    for path in (link, target):
        if not path.is_absolute():
            raise ValueError("relative_legacy_dependency_link")
        try:
            parts = path.relative_to(prefix).parts
        except ValueError as error:
            raise ValueError("legacy_dependency_outside_releases") from error
        if len(parts) != 2 or not SHA.fullmatch(parts[0]) or parts[1] != "node_modules":
            raise ValueError("legacy_dependency_not_a_release_directory")
    return ["--mount", "type=bind,src=" + str(target) + ",dst=" + str(link) + ",readonly"]


def legacy_dependency_mount(config, release):
    modules = release / "node_modules"
    if not modules.is_symlink():
        return []
    if modules.lstat().st_uid != 0:
        raise ValueError("legacy_dependency_link_not_admin_owned")
    link, target = Path(os.readlink(modules)), modules.resolve()
    result = dependency_mount_paths(Path(config["base"]), link, target)
    admin_path(release, directory=True)
    admin_path(target, directory=True)
    return result


def revision_runtime_required(database):
    """检查隔离副本，早于候选运行时打开账本。"""
    tables = {row[0] for row in database.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if 'slack_submission_events' in tables and database.execute("SELECT 1 FROM slack_submission_events WHERE kind='revision' LIMIT 1").fetchone():
        return True
    if 'scheduled_handoffs' in tables and database.execute("SELECT 1 FROM scheduled_handoffs WHERE phase IN ('skipped','superseded') LIMIT 1").fetchone():
        return True
    for (raw,) in database.execute('SELECT bytes FROM jobs'):
        for item in json.loads(raw).get('files', []):
            if item['path'].endswith('/report.json') and json.loads(base64.b64decode(item['base64'], validate=True)).get('schema_version') in {'1.1', '1.2'}:
                return True
    return False


def page_runtime_required(database):
    # Persisted schema, not only optional authority tables, constrains rollback.
    if database.execute("SELECT 1 FROM sqlite_master WHERE name='research_page_rounds'").fetchone():
        return True
    for (raw,) in database.execute('SELECT bytes FROM jobs'):
        for item in json.loads(raw).get('files', []):
            if item['path'].endswith('/report.json') and json.loads(base64.b64decode(item['base64'], validate=True)).get('schema_version') == '1.2':
                return True
    return False


def repository_inputs_runtime_required(database):
    # Activation closes the old entry even before the first claim. An unmigrated
    # binding permits the ordinary CD compatibility probe of the old release.
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_policy'").fetchone() is None:
        return False
    binding = json.loads(database.execute('SELECT binding FROM research_control_policy WHERE id=1').fetchone()[0])
    return binding.get('protocol') == 'repository_inputs_v1'


def archive_recovery_runtime_required(database):
    return database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_archive_recovery'").fetchone() is not None


def model_continuation_runtime_required(database):
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_ops'").fetchone() is None:
        return False
    return database.execute("SELECT 1 FROM research_control_ops WHERE kind='model' AND json_type(input,'$.continuation_archive_sha256') IS NOT NULL LIMIT 1").fetchone() is not None


def edition_migration_v2_required(database):
    """已迁移的原单需要能识别其回执版本的发布端。"""
    if not database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_edition_migrations'").fetchone():
        return False
    versions = {v for (v,) in database.execute("SELECT DISTINCT json_extract(receipt,'$.schema_version') FROM research_control_edition_migrations")}
    if not versions <= {"edition_audit_migration_v1", "edition_audit_migration_v2"}:
        raise ValueError("unknown_edition_migration_receipt")
    return "edition_audit_migration_v2" in versions


def settled_research_input_required(database):
    if not database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone():
        return False
    required = False
    for raw, saved in database.execute("SELECT bytes,result FROM research_control_commands WHERE json_type(result,'$.settled_research_input_version') IS NOT NULL"):
        command, result = json.loads(raw), json.loads(saved)
        if (type(result['settled_research_input_version']) is not int or result['settled_research_input_version'] != 1
                or result.get('status') != 'committed' or command.get('action') != 'reserve'
                or not any(op.get('kind') == 'model' and op.get('key') == 'research'
                           and (op.get('input') or {}).get('continuation_archive_sha256') for op in command['args']['operations'])):
            raise ValueError('invalid_settled_research_input_version')
        required = True
    return required


def settled_edition_intake(row):
    diagnostic = json.loads(row[5]) if row[5] else None
    return diagnostic == dict(request_id=row[0], hash=row[1], file_id=row[2], source_ts=row[3],
                              stage='intake_file', code='publication_requires_six_complete_topics', outcome='not_admitted')


def first_notice_rejection_runtime_required(database):
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='publisher_inbox'").fetchone():
        if database.execute("SELECT 1 FROM publisher_inbox WHERE phase='fenced' AND json_extract(diagnostic,'$.code')='publication_requires_six_complete_topics' LIMIT 1").fetchone():
            return True
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='scheduled_handoffs'").fetchone() is None:
        return False
    return database.execute("SELECT 1 FROM scheduled_handoffs WHERE phase IN ('policy_rejected','awaiting_first_delivery') LIMIT 1").fetchone() is not None


def cancellation_page_runtime_required(database):
    # New committed permit receipts explicitly record their semantic version.
    # Historical permits have no marker and must not block the first upgrade.
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone() is None:
        return False
    rows = database.execute("SELECT bytes,result FROM research_control_commands WHERE json_type(result,'$.cancellation_page_version') IS NOT NULL")
    required = False
    for raw_command, raw_result in rows:
        command, result = json.loads(raw_command), json.loads(raw_result)
        if result.get('cancellation_page_version') != 1 or result.get('status') != 'committed' or command.get('action') not in {'permit', 'page_permit'}:
            raise ValueError('cancellation_permit_version_invalid')
        required = True
    return required


def archive_followup_runtime_required(database):
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone() is None:
        return False
    required = False
    for raw, saved in database.execute("SELECT bytes,result FROM research_control_commands WHERE json_type(result,'$.archive_followup_version') IS NOT NULL"):
        command, result = json.loads(raw), json.loads(saved)
        if (type(result.get('archive_followup_version')) is not int or result['archive_followup_version'] != 1
                or result.get('status') != 'committed' or command.get('action') != 'settle'
                or command.get('args', {}).get('outcome') != 'acknowledged'):
            raise ValueError('archive_followup_settlement_version_invalid')
        required = True
    return required


def cancellation_settlement_runtime_required(database):
    # Only new layered settlements declare this quota contract. Do not rewrite history.
    if database.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone() is None:
        return False
    required = False
    for raw_command, raw_result in database.execute("SELECT bytes,result FROM research_control_commands WHERE json_type(result,'$.cancellation_settlement_version') IS NOT NULL"):
        command, result = json.loads(raw_command), json.loads(raw_result)
        if result.get('cancellation_settlement_version') != 1 or result.get('status') != 'committed' or command.get('action') != 'settle' or command.get('args', {}).get('outcome') != 'acknowledged':
            raise ValueError('cancellation_settlement_version_invalid')
        required = True
    return required


DIRECT_RESEARCH_CAPABILITY = "const direct=await import('./scripts/research-archive.mjs');if(direct.DIRECT_RESEARCH_VERSION!==1)throw Error('direct_research_requires_compatible_release');"
REPORT_EVENT_KEY_CAPABILITY = "if((await import('./scripts/archive.mjs')).REPORT_EVENT_KEY_VERSION!==1)throw Error('report_event_keys_require_compatible_release');"
DIRECT_SOURCE_DISPATCH_CAPABILITY = "if((await import('./scripts/research-control.mjs')).DIRECT_SOURCE_DISPATCH_VERSION!==1)throw Error('direct_research_requires_compatible_release');"
DIRECT_PUBLICATION_GATE_CAPABILITY = "if((await import('./scripts/handoff-worker.mjs')).DIRECT_PUBLICATION_GATE_RUNTIME_VERSION!==1)throw Error('direct_publication_gate_requires_compatible_release');"
DIRECT_PUBLICATION_BASE_CAPABILITY = "if((await import('./scripts/handoff-worker.mjs')).DIRECT_PUBLICATION_BASE_RUNTIME_VERSION!==1)throw Error('direct_publication_base_requires_compatible_release');"
DIRECT_EDITOR_STATUS_CORRECTION_CAPABILITY = "if((await import('./scripts/research-control.mjs')).DIRECT_EDITOR_STATUS_CORRECTION_VERSION!==1)throw Error('direct_status_correction_requires_compatible_release');"
DIRECT_EDITOR_RECOVERY_CAPABILITY = "if((await import('./scripts/research-control.mjs')).DIRECT_EDITOR_RECOVERY_VERSION!==1)throw Error('direct_research_requires_compatible_release');"
DIRECT_EDITOR_CLOCK_CAPABILITY = "if((await import('./scripts/research-control.mjs')).DIRECT_EDITOR_CLOCK_RUNTIME_VERSION!==1)throw Error('direct_research_requires_compatible_release');"
DIRECT_EDITOR_CLOCK_PINS = (
    "const clockPins=await import('./scripts/repository-research-inputs.mjs');"
    "for(const {plan} of s.db.prepare(`SELECT plan FROM research_control_runs WHERE "
    "json_extract(CAST(plan AS TEXT),'$.files.\"ai_brief/resources/editor-clock-v1.json\"') IS NOT NULL`).iterate()){"
    "const frozen=JSON.parse(Buffer.from(plan));"
    "if(!clockPins.hostedEditorClockPlan(frozen))throw Error('direct_research_requires_compatible_release');"
    "clockPins.repositoryResearchInputs(frozen);}"
)
DIRECT_DISPATCH_CAPABILITY = "const dispatch=await import('./scripts/research-control.mjs');if(dispatch.DIRECT_DISPATCH_VERSION!==1)throw Error('direct_research_requires_compatible_release');"
DIRECT_REVISION_CAPABILITY = "const revision=await import('./scripts/research-archive.mjs');if(revision.DIRECT_REVISION_VERSION!==1)throw Error('direct_research_requires_compatible_release');"
HOST_ARCHIVE_CAPABILITY = "const host=await import('./scripts/research-control.mjs');if(host.HOST_ARCHIVE_RECEIPT_VERSION!==1)throw Error('host_archive_requires_compatible_release');"


def probe_container_marker(probe):
    return probe.parent / ("container-intent-" + probe.name + ".json")


def require_closed_probes(directory, prefix=""):
    patterns = ("container-intent-probe-*.json", "cleanup-unconfirmed-probe-*.json", "probe-*/cleanup-unconfirmed.json")
    if any(next(directory.glob(prefix + pattern), None) is not None for pattern in patterns):
        raise Deferred("isolated_probe_cleanup_requires_reconciliation")


def compatibility(config, release, operation, expected, *, forward=False):
    """仅打开隔离的账本副本，不提供生产凭据或网络。"""
    probe = operation / ("probe-" + uuid.uuid4().hex)
    cleanup = operation / ("cleanup-unconfirmed-" + probe.name + ".json")
    try:
        probe.mkdir(mode=0o700)
    except OSError as error:
        raise Deferred("isolated_probe_directory_unavailable") from error
    try:
        save(cleanup, {"probe": probe.name})
    except OSError as error:
        raise Deferred("isolated_probe_intent_unavailable") from error
    try:
        return check_compatibility(config, release, probe, expected, forward=forward)
    finally:
        if not probe_container_marker(probe).exists():
            try:
                shutil.rmtree(probe)
                cleanup.unlink()
            except OSError:
                # Keep the original receipt. Cleanup must not prevent recovery.
                pass


def copy_probe_database(source_path, database, expected, forward):
    with ledger_connection(source_path, forward=forward) as source:
        source.execute("BEGIN")
        if expected is None:
            pages = source.execute("PRAGMA page_count").fetchone()[0]
            size = pages * source.execute("PRAGMA page_size").fetchone()[0]
            if shutil.disk_usage(database.parent).free < size + 2 * 1024 ** 3:
                raise Deferred("insufficient_release_capacity")
        with ledger_connection(database, readonly=False, forward=forward) as target:
            if forward:
                source.backup(target, pages=128, sleep=0.05, progress=check_backup_progress)
            else:
                source.backup(target)
            # 副本先关闭 WAL；避免只读指纹检查留下 root 拥有的 WAL/SHM。
            if target.execute("PRAGMA journal_mode=DELETE").fetchone()[0] != "delete":
                raise ValueError("isolated_copy_journal_not_reset")


def check_compatibility(config, release, probe, expected, *, forward=False):
    database = probe / "handoff.sqlite"
    source = Path(config["state"]) / "handoff.sqlite"
    if forward:
        forward_call(copy_probe_database, source, database, expected, True)
    else:
        copy_probe_database(source, database, expected, False)
    copied_fingerprint = forward_call(snapshot, database) if forward else snapshot(database)
    if expected is None:
        expected = copied_fingerprint
    elif copied_fingerprint != expected:
        raise ValueError("state_changed_during_backup")
    copied = json.loads(Path(config["publisher_config"]).read_text())
    copied["state_dir"] = "/probe"
    (probe / "publisher.json").write_text(json.dumps(copied))
    for path in (probe, database, probe / "publisher.json"):
        os.chown(path, config["uid"], config["gid"])
        path.chmod(0o700 if path.is_dir() else 0o600)
    script = forward_call(runtime_probe_script, database, copied) if forward else runtime_probe_script(database, copied)
    container(config, release, ["/node/bin/node", "--input-type=module", "-e", script], uid=config["uid"], readonly=True,
              extra=["--mount", "type=bind,src=" + str(probe) + ",dst=/probe"] + legacy_dependency_mount(config, release),
              forward=forward, probe=probe)
    checked = forward_call(snapshot, database) if forward else snapshot(database)
    if checked != expected:
        raise ValueError("automatic_state_migration_not_supported")


def runtime_probe_script(database, copied):
    with ledger_connection(database) as isolated:
        needs_direct_gate = direct_publication_gate_required(isolated, copied)
        needs_direct_base = direct_publication_base_required(isolated)
        needs_status_correction = direct_status_correction_required(isolated)
        needs_direct = direct_research_runtime_required(isolated)
        needs_direct_revision = direct_revision_runtime_required(isolated)
        needs_direct_dispatch = direct_dispatch_runtime_required(isolated)
        needs_direct_source_dispatch = direct_source_dispatch_runtime_required(isolated)
        needs_editor_clock = editor_clock_runtime_required(isolated)
        needs_editor_recovery = editor_recovery_runtime_required(isolated)
        needs_report_event_keys = report_event_key_runtime_required(isolated)
        needs_report_parts = isolated.execute("SELECT 1 FROM sqlite_master WHERE name='research_control_report_parts'").fetchone() is not None
        needs_archive_recovery = archive_recovery_runtime_required(isolated)
        needs_host_archive = isolated.execute("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='host_archive_native_guard'").fetchone()
        needs_model_continuation = model_continuation_runtime_required(isolated)
        needs_settled_input = settled_research_input_required(isolated)
        needs_edition_v2 = edition_migration_v2_required(isolated)
        needs_first_notice_rejection = first_notice_rejection_runtime_required(isolated)
        needs_cancellation_pages = cancellation_page_runtime_required(isolated)
        needs_cancellation_settlements = cancellation_settlement_runtime_required(isolated)
        needs_archive_followups = archive_followup_runtime_required(isolated)
        needs_pages = page_runtime_required(isolated)
        needs_revision = revision_runtime_required(isolated)
        needs_repository_inputs = repository_inputs_runtime_required(isolated)
        needs_layered_budget = isolated.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_recovery_installation'").fetchone() is not None
    script = "import{readFileSync}from'node:fs';import{HandoffState,handoffScope}from'./scripts/handoff-state.mjs';import{NoticeOutbox,notificationScope}from'./scripts/notice-outbox.mjs';import * as runtime from'./scripts/run-handoff.mjs';"
    if needs_direct:
        script += DIRECT_RESEARCH_CAPABILITY
    if needs_direct_revision:
        script += DIRECT_REVISION_CAPABILITY
    if needs_direct_dispatch:
        script += DIRECT_DISPATCH_CAPABILITY
    if needs_direct_source_dispatch:
        script += DIRECT_SOURCE_DISPATCH_CAPABILITY
    if needs_editor_clock:
        script += DIRECT_EDITOR_CLOCK_CAPABILITY
    if needs_editor_recovery:
        script += DIRECT_EDITOR_RECOVERY_CAPABILITY
    if needs_direct_gate:
        script += DIRECT_PUBLICATION_GATE_CAPABILITY
    if needs_direct_base:
        script += DIRECT_PUBLICATION_BASE_CAPABILITY
    if needs_status_correction:
        script += DIRECT_EDITOR_STATUS_CORRECTION_CAPABILITY
    if needs_report_event_keys:
        script += REPORT_EVENT_KEY_CAPABILITY
    if needs_report_parts:
        script += "const parts=await import('./scripts/report-bundle-parts.mjs');if(parts.REPORT_PART_VERSION!==1)throw Error('report_parts_require_compatible_release');"
    if needs_archive_recovery:
        script += "const recovery=await import('./scripts/research-archive-recovery.mjs');if(recovery.ARCHIVE_RECOVERY_VERSION!==1)throw Error('archive_recovery_requires_compatible_release');"
    if needs_host_archive:
        script += HOST_ARCHIVE_CAPABILITY
        # A prior compatible controller already validates the candidate's full
        # Node provenance; explicitly reject rollback to a v1-only reader.
        with ledger_connection(database) as isolated:
            if isolated.execute("SELECT 1 FROM research_archives WHERE file_id='t4-sha256:'||hash AND substr(source_ts,85,1)=':'").fetchone():
                script += "if(host.HOST_ARCHIVE_UNKNOWN_POST_VERSION!==1)throw Error('host_archive_requires_compatible_release');"
            if isolated.execute("SELECT 1 FROM research_archives WHERE file_id='t4-sha256:'||hash AND substr(source_ts,49,9)='complete:'").fetchone():
                script += "if(host.HOST_ARCHIVE_COMPLETION_INTENT_VERSION!==1)throw Error('host_archive_requires_compatible_release');"

        script += "const {DatabaseSync}=await import('node:sqlite');const archives=await import('./scripts/research-archive.mjs');const archiveDb=new DatabaseSync('/probe/handoff.sqlite',{readOnly:true});try{archives.verifyStoredHostArchives(archiveDb)}finally{archiveDb.close()};"
    if needs_pages:
        script += "const pages=await import('./scripts/research-page-authority.mjs');if(pages.PAGE_AUTHORITY_VERSION!==1)throw Error('page_authority_requires_compatible_release');"
    if needs_revision:
        script += "if(runtime.REVISION_NOTICES_VERSION!==1)throw Error('revision_ledger_requires_compatible_release');"
    if needs_repository_inputs:
        script += "const inputs=await import('./scripts/research-control.mjs');if(inputs.REPOSITORY_RESEARCH_INPUTS_VERSION!==1)throw Error('repository_inputs_require_compatible_release');"
    if needs_model_continuation:
        script += "const continuation=await import('./scripts/research-control.mjs');if(continuation.MODEL_CONTINUATION_VERSION!==1)throw Error('model_continuation_requires_compatible_release');"
    if needs_edition_v2:
        script += "const edition=await import('./scripts/edition-audit-migration.mjs');if(edition.EDITION_MIGRATION_VERSION!==2)throw Error('edition_migration_v2_requires_compatible_release');"
    if needs_settled_input:
        script += "const settled=await import('./scripts/research-control.mjs');if(settled.SETTLED_RESEARCH_INPUT_VERSION!==1)throw Error('settled_research_input_requires_compatible_release');"
    if needs_first_notice_rejection:
        script += "const scheduled=await import('./scripts/scheduled-delivery-state.mjs');if(scheduled.FIRST_NOTICE_REJECTION_VERSION!==1)throw Error('first_notice_rejection_requires_compatible_release');"
    if needs_archive_followups:
        script += "const followup=await import('./scripts/research-control.mjs');if(followup.ARCHIVE_FOLLOWUP_VERSION!==1)throw Error('archive_followups_require_compatible_release');"
    if needs_cancellation_settlements:
        script += "const settlements=await import('./scripts/research-control.mjs');if(settlements.CANCELLATION_SETTLEMENT_VERSION!==1)throw Error('cancellation_settlements_require_compatible_release');"
    if needs_cancellation_pages:
        script += "const cancellation=await import('./scripts/research-control.mjs');if(cancellation.CANCELLATION_PAGE_VERSION!==1)throw Error('cancellation_pages_require_compatible_release');"
    if needs_layered_budget:
        script += "const budget=await import('./scripts/research-control.mjs');if(budget.LAYERED_RESEARCH_BUDGET_VERSION!==1)throw Error('layered_budget_requires_compatible_release');"
    script += "const c=(runtime.validateLiveConfig??runtime.validateConfig)(JSON.parse(readFileSync('/probe/publisher.json')));const s=new HandoffState('/probe/handoff.sqlite',handoffScope(c));try{if(c.research_control||s.db.prepare(\"SELECT 1 FROM sqlite_master WHERE name='research_control_policy'\").get()){const authority=await import('./scripts/research-control.mjs');authority.assertResearchControl(s.db,c);}if(c.notification_destination)new NoticeOutbox(s,notificationScope(c));"
    if needs_editor_clock:
        script += DIRECT_EDITOR_CLOCK_PINS
    script += "}finally{s.close();}"
    return script


def host_guard_present(path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as source:
        return source.execute("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='host_archive_native_guard'").fetchone() is not None



def direct_dispatch_runtime_required(db):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone():
        return False
    return db.execute("""SELECT 1 FROM research_control_commands
        WHERE json_extract(result,'$.status')='dispatch_consumed'
        AND json_extract(result,'$.command_transport')='t4_direct_control_v1' LIMIT 1""").fetchone() is not None


def direct_source_dispatch_runtime_required(db):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone():
        return False
    return db.execute("""SELECT 1 FROM research_control_commands
        WHERE json_extract(result,'$.direct_grant.source_dispatch_version') IS NOT NULL
        OR json_extract(result,'$.status') IN ('source_dispatch_prepared','source_dispatch_expired')
        OR (json_extract(result,'$.status')='dispatch_consumed'
            AND json_extract(result,'$.source_start_command_id') IS NOT NULL) LIMIT 1""").fetchone() is not None


def direct_publication_gate_required(db, publisher_config):
    # Direct mode can admit a new report. A pending direct job must also be
    # protected if the service is restarted with the old route configured.
    if publisher_config.get("direct_cutover") is not None:
        return True
    if not {"phase", "detail"} <= {column[1] for column in db.execute("PRAGMA table_info(jobs)")}:
        return False
    return db.execute("""SELECT 1 FROM jobs WHERE phase!='receipt_sent'
        AND CASE WHEN json_valid(detail) THEN json_extract(detail,'$.intake_transport') END
            ='t4_direct_publication_v1' LIMIT 1""").fetchone() is not None


def direct_publication_base_required(db):
    if not {"phase", "detail"} <= {column[1] for column in db.execute("PRAGMA table_info(jobs)")}:
        return False
    return db.execute("""SELECT 1 FROM jobs WHERE phase!='receipt_sent'
        AND CASE WHEN json_valid(detail) THEN json_extract(detail,'$.publication_base_sha') END
            IS NOT NULL LIMIT 1""").fetchone() is not None


def direct_status_correction_required(db):
    if "permit" not in {column[1] for column in db.execute("PRAGMA table_info(research_control_runs)")}:
        return False
    marker = "json_type(permit,'$.editor_status_correction_sha256') IS NOT NULL"
    if not db.execute("SELECT 1 FROM research_control_runs WHERE " + marker + " LIMIT 1").fetchone():
        return False
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='scheduled_handoffs'").fetchone():
        return True
    # Publication can finish before the scheduled relay has admitted its first send.
    return db.execute("""SELECT 1 FROM research_control_runs r
        LEFT JOIN scheduled_handoffs h ON h.request_id=r.request_id
        WHERE """ + marker + " AND coalesce(h.phase,'')!='complete' LIMIT 1").fetchone() is not None


def assert_no_active_direct_lease(source):
    direct = source.execute("SELECT 1 FROM sqlite_master WHERE name='research_direct_archive_runs'").fetchone()
    if direct and source.execute("""SELECT 1 FROM research_direct_archive_runs d
        JOIN research_control_runs r USING(request_id)
        LEFT JOIN jobs j ON j.id=r.request_id
        WHERE r.lease_until>? AND coalesce(j.phase,'')!='receipt_sent' LIMIT 1""",
        (time.time_ns() // 1_000_000,)).fetchone():
        raise Deferred("direct_research_lease_active")


def pre_drain_requirements(config, database, candidate_writes_dotted_keys):
    installed = json.loads(Path(config["publisher_config"]).read_text())
    with ledger_connection(database) as source:
        assert_no_active_direct_lease(source)
        checked = set()
        if direct_publication_gate_required(source, installed):
            checked.add(DIRECT_PUBLICATION_GATE_CAPABILITY)
        if direct_publication_base_required(source):
            checked.add(DIRECT_PUBLICATION_BASE_CAPABILITY)
        if direct_status_correction_required(source):
            checked.add(DIRECT_EDITOR_STATUS_CORRECTION_CAPABILITY)
        if candidate_writes_dotted_keys or report_event_key_runtime_required(source):
            checked.add(REPORT_EVENT_KEY_CAPABILITY)
        return checked


def validate_rollback_capabilities(config, rollback, requirements):
    if not requirements:
        return
    script = "".join(sorted(requirements))
    try:
        container(config, rollback, ["/node/bin/node", "--input-type=module", "-e", script],
                  uid=config["uid"], readonly=True, extra=legacy_dependency_mount(config, rollback))
    except CommandFailure as error:
        lines = error.output.splitlines()
        if b"Error: report_event_keys_require_compatible_release" in lines:
            raise Deferred("report_event_keys_require_manual_cutover") from None
        if {b"Error: direct_publication_gate_requires_compatible_release",
                b"Error: direct_publication_base_requires_compatible_release",
                b"Error: direct_status_correction_requires_compatible_release"}.intersection(lines):
            raise Deferred("direct_publication_gate_requires_manual_cutover") from None
        raise


def editor_clock_runtime_required(db):
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_runs'").fetchone():
        if db.execute("""SELECT 1 FROM research_control_runs
            WHERE json_extract(CAST(plan AS TEXT), '$.files."ai_brief/resources/editor-clock-v1.json"') IS NOT NULL
            LIMIT 1""").fetchone() is not None:
            return True
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone():
        return False
    return db.execute("""SELECT 1 FROM research_control_commands
        WHERE json_extract(result,'$.direct_grant.editor_clock_version') IS NOT NULL
        OR json_extract(result,'$.status')='editor_clock_committed' LIMIT 1""").fetchone() is not None


def editor_recovery_runtime_required(db):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_control_commands'").fetchone():
        return False
    return db.execute("""SELECT 1 FROM research_control_commands
        WHERE json_extract(result,'$.direct_grant.replaces_command_id') IS NOT NULL LIMIT 1""").fetchone() is not None


def _approved_json(blob, maximum, *, encoded=False):
    if not isinstance(blob, (str, bytes)) or len(blob) > (4 * ((maximum + 2) // 3) if encoded else maximum):
        return {}
    try:
        raw = base64.b64decode(blob, validate=True) if encoded else blob
        value = json.loads(raw) if len(raw) <= maximum else None
    except ValueError:
        return {}
    return value if isinstance(value, dict) else {}


def _needs_dotted_report_keys(bundle):
    members = bundle.get("files")
    if not isinstance(members, list) or len(members) > 64:
        return False
    for item in members:
        if (isinstance(item, dict) and isinstance(item.get("path"), str)
                and item["path"].endswith("/report.json")):
            report = _approved_json(item.get("base64"), 128 * 1024, encoded=True)
            entries = report.get("entries")
            return isinstance(entries, list) and any(
                isinstance(entry, dict) and isinstance(entry.get("event_key"), str)
                and "." in entry["event_key"] for entry in entries
            )
    return False


def report_event_key_runtime_required(db):
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    max_bundle = 8 * 1024 * 1024
    # Staged/admitted bundles are durable even before Pages finishes.
    for table in ("jobs", "slack_staged_bundles", "research_page_staged"):
        if table in tables:
            for (blob,) in db.execute(f"SELECT bytes FROM {table} WHERE length(bytes)<=?", (max_bundle,)):
                if _needs_dotted_report_keys(_approved_json(blob, max_bundle)):
                    return True
    # A permit also binds original publication bytes before staging or admission.
    # Unapproved Research or Editor archive members never fence rollback.
    if "research_archives" in tables:
        for table, run_column in (("research_control_runs", "request_id"), ("research_page_rounds", "run_id")):
            if table not in tables:
                continue
            for permit_json, request_id in db.execute(f"SELECT permit,{run_column} FROM {table} WHERE permit IS NOT NULL"):
                permit = _approved_json(permit_json, 8192)
                bundle_hash = permit.get("bundle_sha256")
                archive_hash = permit.get("archive_sha256")
                if not all(isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value)
                           for value in (bundle_hash, archive_hash)):
                    continue
                archived = db.execute(
                    "SELECT bytes FROM research_archives WHERE request_id=? AND hash=? AND length(bytes)<=?",
                    (request_id, archive_hash, 16 * 1024 * 1024),
                ).fetchone()
                if not archived:
                    continue
                members = _approved_json(archived[0], 16 * 1024 * 1024).get("files")
                if not isinstance(members, list):
                    continue
                for item in members:
                    if isinstance(item, dict) and item.get("sha256") == bundle_hash:
                        if _needs_dotted_report_keys(_approved_json(item.get("content_base64"), max_bundle, encoded=True)):
                            return True
    return False


def direct_revision_runtime_required(db):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_direct_archive_runs'").fetchone():
        return False
    return db.execute("SELECT 1 FROM jobs WHERE source_ts GLOB 't4-direct-revise:*' LIMIT 1").fetchone() is not None


def direct_research_runtime_required(db):
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if "research_direct_archive_runs" in tables:
        return True
    if "research_control_commands" not in tables:
        return False
    return db.execute("""SELECT 1 FROM research_control_commands
        WHERE json_extract(result,'$.command_transport')='t4_direct_control_v1' LIMIT 1""").fetchone() is not None


@contextmanager
def publisher_ledger_lock(database):
    import fcntl
    fd = os.open(database.parent / "handoff.lock", os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        lock = os.fstat(fd)
        if not stat.S_ISREG(lock.st_mode) or lock.st_nlink != 1 or lock.st_mode & 0o077:
            raise ValueError("publisher_ledger_lock_insecure")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Deferred("publisher_ledger_lock_busy") from None
        yield
    finally:
        os.close(fd)


def validate_active_ledger(control, database, current, *, settled=True):
    # Only a check performed on the active ledger can mark that ledger blocked.
    # A pending delivery defers deployment but does not make the ledger unsafe.
    markers = (control / "active-ledger-blocked.json",
               database.parent / "active-ledger-blocked.json")
    with publisher_ledger_lock(database):
        try:
            snapshot(database, settled=settled, fingerprint=False, revalidate_settlement=not settled)
            if settled:
                with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as source:
                    assert_no_active_direct_lease(source)
        except Deferred:
            raise
        except (OSError, ValueError, sqlite3.DatabaseError):
            # Write the worker-visible copy first so a failure cannot leave it
            # unguarded. Its directory is private to the service.
            block = {"commit": current}
            checker = os.environ.get("REPORT_CD_EXPECTED_SHA", "")
            if os.environ.get("REPORT_CD_LEDGER_REVALIDATION_VERSION") == "1" and SHA.fullmatch(checker):
                block.update(ledger_revalidation_version=1, checker_commit=checker)
            for marker in reversed(markers):
                save(marker, block)
            raise
        # Keep the trusted root marker until the worker-side deletion is
        # durable. The same checker can retry safely after an interruption.
        for marker in reversed(markers):
            marker.unlink(missing_ok=True)
            sync_ledger_marker_directory(marker.parent)


def sync_ledger_marker_directory(directory):
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def revalidate_blocked_ledger(config):
    control = Path(config["control"])
    database = Path(config["state"]) / "handoff.sqlite"
    active = json.loads((control / "active.json").read_text())
    if set(active) != {"commit"} or not SHA.fullmatch(active["commit"]):
        raise ValueError("invalid_cd_active_record")
    if (control / "pending.json").exists():
        raise ValueError("cd_operation_requires_read_only_reconciliation")
    if not any((directory / "active-ledger-blocked.json").exists() for directory in (control, database.parent)):
        return {"status": "current", "commit": active["commit"]}
    marker = control / "active-ledger-blocked.json"
    checker = verified_control_entry_checker()
    if not marker.is_file():
        raise ValueError("ledger_repair_requires_versioned_checker_evidence")
    admin_path(marker)
    block = json.loads(marker.read_text())
    if block != {"commit": active["commit"], "ledger_revalidation_version": 1, "checker_commit": checker}:
        raise ValueError("ledger_repair_requires_versioned_checker_evidence")
    validate_active_ledger(control, database, active["commit"], settled=False)
    return {"status": "deferred", "reason": "active_ledger_revalidated_wait_for_health"}


def require_forward_budget(name, reason):
    deadline = os.environ.get(name)
    if deadline is not None and (not re.fullmatch(r"[0-9]{1,20}", deadline)
                                 or time.monotonic_ns() >= int(deadline)):
        raise Deferred(reason)


def require_drain_budget():
    require_forward_budget("REPORT_CD_DRAIN_BY_NS", "insufficient_application_rollback_window")


def forward_timeout(limit, *, reserve=0):
    deadline = os.environ.get("REPORT_CD_FORWARD_UNTIL_NS")
    if deadline is None:
        return limit
    seconds = (int(deadline) - time.monotonic_ns()) / 10**9 if re.fullmatch(r"[0-9]{1,20}", deadline) else 0
    if seconds <= reserve:
        raise ForwardDeadline("application_forward_deadline_expired")
    return min(limit, seconds - reserve)


def forward_deadline_passed():
    try:
        check_forward_deadline()
    except ForwardDeadline:
        return True
    return False


def check_forward_deadline():
    forward_timeout(float("inf"))


def check_backup_progress(*_):
    check_forward_deadline()


def forward_result(channel, function, arguments):
    with channel:
        try:
            channel.send(("ok", function(*arguments)))
        except Deferred as error:
            channel.send(("deferred", str(error)))
        except ValueError as error:
            channel.send(("invalid", str(error)))
        except Exception as error:
            channel.send(("failed", type(error).__name__))


def forward_call(function, *arguments, limit=None):
    """Bound read-only steps even while SQLite or networking is inside native code."""
    if limit is None and "REPORT_CD_FORWARD_UNTIL_NS" not in os.environ:
        return function(*arguments)
    ceiling = limit if limit is not None else float("inf")
    forward_timeout(ceiling, reserve=450)
    ctx = multiprocessing.get_context("fork")
    receive, send = ctx.Pipe(duplex=False)
    worker = ctx.Process(target=forward_result, args=(send, function, arguments))
    with receive, send:
        worker.start()
        send.close()
        try:
            if not receive.poll(forward_timeout(ceiling, reserve=450)):
                raise ForwardDeadline("application_forward_deadline_expired")
            try:
                status, result = receive.recv()
            except EOFError as error:
                raise Deferred("deployment_readback_unconfirmed") from error
        finally:
            if worker.is_alive():
                worker.kill()
            worker.join()
            worker.close()
    if status == "ok":
        return result
    if status == "deferred":
        raise Deferred(result)
    raise ValueError(result)


def verified_candidate_read(current):
    try:
        return select_candidate(current)
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError) as error:
        raise Deferred("deployment_source_recheck_unavailable") from error


def recheck_candidate(current):
    return forward_call(verified_candidate_read, current)


def discard_undrained_release(operation, commit):
    staged_release = operation / "release"
    if (staged_release.resolve() != staged_release or not staged_release.is_dir()
            or json.loads((staged_release / ".publisher-cd-release.json").read_text()) != {"commit": commit}):
        raise ValueError("unexpected_deferred_staging_path")
    shutil.rmtree(staged_release)


def _tick(config):
    control = Path(config["control"])
    active = json.loads((control / "active.json").read_text())
    if set(active) != {"commit"} or not SHA.fullmatch(active["commit"]):
        raise ValueError("invalid_cd_active_record")
    pending = control / "pending.json"
    if pending.exists():
        raise ValueError("cd_operation_requires_read_only_reconciliation")
    require_closed_probes(control, prefix="*-*/")
    current = active["commit"]
    database = Path(config["state"]) / "handoff.sqlite"
    if ((control / "active-ledger-blocked.json").exists()
            or (database.parent / "active-ledger-blocked.json").exists()):
        raise Deferred("active_ledger_requires_verified_revalidation")
    if not health(config, current):
        raise Deferred("current_service_not_healthy")
    validate_active_ledger(control, database, current)
    candidate = select_candidate(current)
    expected = os.environ.get("REPORT_CD_EXPECTED_SHA")
    if expected is not None and (not SHA.fullmatch(expected)
            or (candidate["commit"] if candidate else current) != expected):
        raise Deferred("controller_candidate_superseded")
    if candidate is None:
        return {"status": "current", "commit": current}
    blocked = control / "blocked.json"
    if blocked.exists() and json.loads(blocked.read_text()).get("commit") == candidate["commit"]:
        raise Deferred("candidate_previously_failed_inspect_record")
    host_guard = host_guard_present(database)
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as source:
        direct_guard = direct_research_runtime_required(source)
        direct_revision_guard = direct_revision_runtime_required(source)
        dispatch_guard = direct_dispatch_runtime_required(source)
        source_dispatch_guard = direct_source_dispatch_runtime_required(source)
        editor_clock_guard = editor_clock_runtime_required(source)
        editor_recovery_guard = editor_recovery_runtime_required(source)
        report_event_key_guard = report_event_key_runtime_required(source)
    if (direct_guard or direct_revision_guard or dispatch_guard or source_dispatch_guard or
            editor_clock_guard or editor_recovery_guard or report_event_key_guard):
        rollback = Path(config["base"]) / "releases" / current
        try:
            capability = DIRECT_RESEARCH_CAPABILITY if direct_guard else ""
            if direct_revision_guard:
                capability += DIRECT_REVISION_CAPABILITY
            if dispatch_guard:
                capability += DIRECT_DISPATCH_CAPABILITY
            if source_dispatch_guard:
                capability += DIRECT_SOURCE_DISPATCH_CAPABILITY
            if editor_clock_guard:
                capability += DIRECT_EDITOR_CLOCK_CAPABILITY
            if editor_recovery_guard:
                capability += DIRECT_EDITOR_RECOVERY_CAPABILITY
            if report_event_key_guard:
                capability += REPORT_EVENT_KEY_CAPABILITY
            container(config, rollback, ["/node/bin/node", "--input-type=module", "-e", capability],
                      uid=config["uid"], readonly=True, extra=legacy_dependency_mount(config, rollback))
        except CommandFailure as error:
            if b"Error: direct_research_requires_compatible_release" in error.output.splitlines():
                raise Deferred("direct_research_requires_manual_cutover") from None
            if b"Error: report_event_keys_require_compatible_release" in error.output.splitlines():
                raise Deferred("report_event_keys_require_manual_cutover") from None
            raise
    if host_guard:
        # The initially deployed reader may predate the retained receipts.
        # Check its rollback capability while the original service is running.
        rollback = Path(config["base"]) / "releases" / current
        preflight = Path(tempfile.mkdtemp(prefix="rollback-", dir=control))
        try:
            # Read this immutable release's export before copying the live database.
            container(config, rollback, ["/node/bin/node", "--input-type=module", "-e", HOST_ARCHIVE_CAPABILITY],
                      uid=config["uid"], readonly=True, extra=legacy_dependency_mount(config, rollback))
            compatibility(config, rollback, preflight, expected=None)
            require_closed_probes(preflight)
        except CommandFailure as error:
            if b'Error: host_archive_requires_compatible_release' in error.output.splitlines():
                raise Deferred("host_archive_requires_manual_cutover") from None
            raise
        finally:
            if not any(preflight.iterdir()):
                preflight.rmdir()
    require_drain_budget()
    operation = control / (candidate["commit"] + "-" + uuid.uuid4().hex)
    operation.mkdir(mode=0o700)
    proof = stage(config, candidate, operation)
    commit = candidate["commit"]
    release = Path(config["base"]) / "releases" / commit
    unit = Path(config["unit"])
    if select_candidate(current) != candidate or digest(unit) != proof["unit_sha256"] or digest(Path(config["publisher_config"])) != proof["config_sha256"]:
        raise Deferred("deployment_inputs_changed")
    validate_active_ledger(control, database, current)
    # The host receiver also owns deployment.lock. The normal publisher only
    # stores authenticated Slack events and cannot install the first host receipt.
    if not host_guard and host_guard_present(database):
        raise Deferred("host_archive_arrived_during_staging")
    require_same_filesystem(operation, release.parent)
    if release.exists() or release.is_symlink():
        raise ValueError("candidate_directory_already_exists")
    old = properties()
    verify_unit_binding(config, old, Path(config["base"]) / "releases" / current)
    if old["ActiveState"] != "active":
        raise ValueError("publisher_unit_binding_changed")
    before = unit.read_bytes()
    atomic(operation / "before.service", before)
    target = unit_for(before.decode(), release, Path(config["node"]), Path(config["publisher_config"]))
    try:
        require_drain_budget()
    except Deferred:
        discard_undrained_release(operation, commit)
        raise
    record = {"phase": "drain_intent", "before": current, "target": commit, "operation": str(operation),
              "pid": old["MainPID"], "config_sha256": proof["config_sha256"], "before_unit_sha256": proof["unit_sha256"],
              "target_unit_sha256": hashlib.sha256(target.encode()).hexdigest()}
    needs_dotted_writer = proof.get("report_event_key_version") == 1
    try:
        requirements = pre_drain_requirements(config, database, needs_dotted_writer)
        validate_rollback_capabilities(config, Path(old["WorkingDirectory"]), requirements)
        # The immutable runtime probe can be slow. Only the final, bounded
        # ledger check and the confirmed drain hold the live Publisher lock.
        with publisher_ledger_lock(database):
            latest = forward_call(pre_drain_requirements, config, database, needs_dotted_writer, limit=5)
            if not latest <= requirements:
                raise Deferred("publication_capabilities_changed_during_staging")
            require_drain_budget()
            save(pending, record)
            run(["/bin/systemctl", "kill", "--kill-who=main", "--signal=SIGTERM", SERVICE])
            deadline = time.monotonic() + 300
            while time.monotonic() < deadline:
                status = properties()
                if status["MainPID"] == "0" and status["ActiveState"] == "inactive":
                    break
                time.sleep(1)
            else:
                raise ValueError("publisher_drain_unconfirmed")
    except Exception:
        if not pending.exists():
            discard_undrained_release(operation, commit)
        raise
    expected = forward_call(snapshot, database)
    record.update(phase="drained", state_sha256=expected)
    save(pending, record)
    check_forward_deadline()
    compatibility(config, operation / "release", operation, expected, forward=True)
    require_closed_probes(operation)
    check_forward_deadline()
    compatibility(config, Path(old["WorkingDirectory"]), operation, expected, forward=True)
    require_closed_probes(operation)
    check_forward_deadline()
    if recheck_candidate(current) != candidate or digest(unit) != proof["unit_sha256"] or digest(Path(config["publisher_config"])) != proof["config_sha256"]:
        raise Deferred("drained_deployment_inputs_changed")
    # Reserve the bounded systemd start and health checks before installing any candidate.
    forward_timeout(1, reserve=450)
    record["phase"] = "activation_intent"
    save(pending, record)
    os.replace(operation / "release", release)
    atomic(unit, target.encode(), mode=0o644)
    run(["/usr/bin/systemd-analyze", "verify", str(unit)])
    run(["/bin/systemctl", "daemon-reload"])
    record["phase"] = "start_intent"
    save(pending, record)
    started_after = datetime.datetime.now(datetime.timezone.utc)
    run(["/bin/systemctl", "start", SERVICE])
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        status = properties()
        if (status["ActiveState"] == "active" and status["MainPID"] != "0"
                and status["WorkingDirectory"] == str(release)
                and health(config, commit, after=started_after, pid=status["MainPID"])):
            save(control / "active.json", {"commit": commit})
            record["phase"] = "healthy"
            save(operation / "completed.json", record)
            pending.unlink()
            return {"status": "updated", "commit": commit, "previous": current}
        if status["ActiveState"] in ("failed", "inactive"):
            break
        time.sleep(2)
    raise ValueError("publisher_health_requires_reconciliation")


def recover_known_attempt(config, *, deferral_reason=None):
    """本轮失败后先核对真实进程与落盘结果，再恢复兼容旧代码；不恢复数据库。"""
    control = Path(config["control"])
    pending = control / "pending.json"
    record = json.loads(pending.read_text())
    operation = Path(record["operation"])
    if operation.parent != control or operation.resolve() != operation:
        raise ValueError("unexpected_cd_operation_path")
    unit = Path(config["unit"])
    if (digest(unit) not in (record["before_unit_sha256"], record["target_unit_sha256"])
            or digest(Path(config["publisher_config"])) != record["config_sha256"]
            or digest(operation / "before.service") != record["before_unit_sha256"]):
        raise ValueError("cd_recovery_inputs_changed")
    status = properties()
    if status["ActiveState"] == "active":
        expected_directory = str(Path(config["base"]) / "releases" / record["target"])
        if status["WorkingDirectory"] != expected_directory or digest(unit) != record["target_unit_sha256"]:
            raise ValueError("original_drain_outcome_unconfirmed")
        record.update(phase="rollback_drain_intent", rollback_pid=status["MainPID"])
        save(pending, record)
        run(["/bin/systemctl", "kill", "--kill-who=main", "--signal=SIGTERM", SERVICE])
        deadline = time.monotonic() + 300
        while time.monotonic() < deadline:
            status = properties()
            if status["MainPID"] == "0" and status["ActiveState"] in ("inactive", "failed"):
                break
            time.sleep(1)
    if status["MainPID"] != "0" or status["ActiveState"] not in ("inactive", "failed"):
        raise ValueError("rollback_drain_unconfirmed")
    resume_original = (record["phase"] == "drain_intent"
                       or deferral_reason is not None and record["phase"] == "drained")
    if resume_original and digest(unit) == record["before_unit_sha256"]:
        database = Path(config["state"]) / "handoff.sqlite"
        snapshot(database, settled=False)
        resumable_original(database)
        record["phase"] = "original_resume_intent"
        save(pending, record)
        started_after = datetime.datetime.now(datetime.timezone.utc)
        run(["/bin/systemctl", "start", SERVICE])
        deadline = time.monotonic() + 300
        before = Path(config["base"]) / "releases" / record["before"]
        while time.monotonic() < deadline:
            status = properties()
            if (status["ActiveState"] == "active" and status["MainPID"] != "0"
                    and status["WorkingDirectory"] == str(before)
                    and health(config, record["before"], after=started_after, pid=status["MainPID"])):
                reason = deferral_reason or "work_arrived_during_drain"
                record.update(phase="deferred_original_resumed", reason=reason)
                save(operation / "completed.json", record)
                pending.unlink()
                if deferral_reason is not None:
                    try:
                        discard_undrained_release(operation, record["target"])
                    except (OSError, ValueError):
                        record["staging_cleanup"] = "inspect_retained_staging"
                        save(operation / "completed.json", record)
                return {"status": "deferred", "reason": reason, "commit": record["before"]}
            if status["ActiveState"] in ("failed", "inactive"):
                break
            time.sleep(2)
        raise ValueError("original_resume_health_requires_reconciliation")
    current_state = snapshot(Path(config["state"]) / "handoff.sqlite")
    before = Path(config["base"]) / "releases" / record["before"]
    compatibility(config, before, operation, current_state)
    record.update(phase="rollback_intent", rollback_state_sha256=current_state)
    save(pending, record)
    atomic(unit, (operation / "before.service").read_bytes(), mode=0o644)
    run(["/bin/systemctl", "daemon-reload"])
    started_after = datetime.datetime.now(datetime.timezone.utc)
    run(["/bin/systemctl", "start", SERVICE])
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        status = properties()
        if (status["ActiveState"] == "active" and status["MainPID"] != "0"
                and status["WorkingDirectory"] == str(before)
                and health(config, record["before"], after=started_after, pid=status["MainPID"])):
            record["phase"] = "rolled_back"
            save(control / "active.json", {"commit": record["before"]})
            save(control / "blocked.json", {"commit": record["target"], "operation": str(operation)})
            save(operation / "completed.json", record)
            pending.unlink()
            return {"status": "rolled_back", "commit": record["before"], "failed_candidate": record["target"], "state_restored": False}
        if status["ActiveState"] in ("failed", "inactive"):
            break
        time.sleep(2)
    raise ValueError("rollback_health_requires_reconciliation")


def tick(config):
    pending = Path(config["control"]) / "pending.json"
    # 上轮中断只允许只读核对，不盲目再次发送停止、启动或切换指令。
    if pending.exists():
        raise ValueError("cd_operation_requires_read_only_reconciliation")
    try:
        return _tick(config)
    except Deferred as error:
        if pending.exists():
            return recover_known_attempt(config, deferral_reason=str(error))
        raise
    except Exception:
        if pending.exists():
            return recover_known_attempt(config)
        raise


def active_admin_release(config, commit, *, stopped=False):
    control = Path(config["control"])
    if not SHA.fullmatch(commit):
        raise ValueError("report_parts_active_release_required")
    release = Path(config["base"]) / "releases" / commit
    controller = digest(Path(__file__))
    pointer = control / "control-release.json"
    if pointer.exists():
        selected = json.loads(pointer.read_bytes())
        if selected.get("commit") != commit or selected.get("files", {}).get("publisher_cd.py") != controller:
            raise ValueError("report_parts_controller_release_required")
    blocks = (control / name for name in ("blocked.json", "control-blocked.json"))
    if (json.loads((control / "active.json").read_bytes()) != {"commit": commit}
            or any((control / name).exists() for name in ("pending.json", "control-pending.json"))
            or any(block.exists() and json.loads(block.read_bytes())["commit"] == commit for block in blocks)
            or digest(release / "deployment/publisher_cd.py") != controller):
        raise ValueError("report_parts_active_release_required")
    service = properties()
    if service["WorkingDirectory"] != str(release):
        raise Deferred("report_parts_healthy_release_required")
    if stopped:
        if (service["ActiveState"], service["SubState"], service["MainPID"]) != ("inactive", "dead", "0"):
            raise Deferred("publisher_must_be_stopped")
    elif (service["ActiveState"] != "active" or service["SubState"] != "running"
          or not health(config, commit, pid=service["MainPID"])):
        raise Deferred("report_parts_healthy_release_required")
    if stopped:
        verify_unit_binding(config, service, release)
        executable = str(Path(config["node"]) / "bin/node")
        argv = [executable, "scripts/publisher-service.mjs", config["publisher_config"], "--live"]
        commands = json.loads(run(["/usr/bin/busctl", "--json=short", "get-property", "org.freedesktop.systemd1",
            "/org/freedesktop/systemd1/unit/ai_2dreport_2dpublisher_2eservice", "org.freedesktop.systemd1.Service", "ExecStart"]))["data"]
        valid = ([executable, argv, False], [executable, [*argv[:-1], "--live-direct"], False])
        if service.get("NeedDaemonReload") != "no" or len(commands) != 1 or commands[0][:3] not in valid:
            raise Deferred("publisher_config_differs")
    return release


def enable_report_parts(config, commit):
    release = active_admin_release(config, commit)
    script = ("import{readFileSync}from'node:fs';import{withLockedHandoffState}from'./scripts/handoff-state.mjs';"
              "import{installReportParts}from'./scripts/research-control.mjs';"
              "import{isHandoffLockBusy}from'./scripts/handoff-lock.mjs';"
              "const c=JSON.parse(readFileSync(process.argv[1]));"
              "try{const installed=await withLockedHandoffState(c,s=>installReportParts(s.db,c));"
              "process.stdout.write(JSON.stringify({installed}));}catch(e){if(!isHandoffLockBusy(e))throw e;"
              "process.stdout.write(JSON.stringify({lock_busy:true}));}")
    outcome = run_admin(config, release, script, [])
    if set(outcome) != {"installed"} or type(outcome["installed"]) is not bool:
        raise ValueError("unexpected_report_parts_activation_result")
    return {"status": "report_parts_enabled", "commit": commit, **outcome}


def receive_host_archive(config, commit, request, operation, file_id, sha256, last_control, pause_through=None):
    release = active_admin_release(config, commit, stopped=True)
    script = ("import{receiveStagedHostArchive,receiptFailure}from'./deployment/receive-host-research-archive.mjs';"
              "import{isHandoffLockBusy}from'./scripts/handoff-lock.mjs';"
              "try{console.log(JSON.stringify(await receiveStagedHostArchive(...process.argv.slice(1))));}"
              "catch(e){console.log(JSON.stringify(isHandoffLockBusy(e)?{lock_busy:true}:receiptFailure(e)));}")
    args = [request, operation, file_id, sha256, last_control, config["state"]]
    if pause_through is not None:
        args.append(pause_through)
    return run_admin(config, release, script, args, timeout=None)


def run_admin(config, release, script, args, *, timeout=60):
    node = Path(config["node"]) / "bin/node"
    account = ["/usr/bin/setpriv", "--reuid=" + str(config["uid"]), "--regid=" + str(config["gid"]),
               "--clear-groups", "--no-new-privs"]
    result = subprocess.run(account + [str(node), "--input-type=module", "-e", script, "--", config["publisher_config"], *args],
                            cwd=release, stdin=subprocess.DEVNULL, capture_output=True, check=True,
                            timeout=timeout,
                            env={"PATH": "/usr/bin:/bin", "LANG": "C"})
    outcome = json.loads(result.stdout)
    if outcome == {"lock_busy": True}:
        raise Deferred("publisher_ledger_lock_busy")
    return outcome


def verified_control_entry_checker():
    checker = os.environ.get("REPORT_CD_EXPECTED_SHA", "")
    if not SHA.fullmatch(checker) or os.environ.get("REPORT_CD_LEDGER_REVALIDATION_VERSION") != "1":
        raise Deferred("control_entry_requires_ledger_revalidation_upgrade")
    return checker


def main():
    import fcntl
    args = sys.argv[1:]
    activation = len(args) == 2 and args[0] == "enable-report-parts" and SHA.fullmatch(args[1])
    receipt = (len(args) in (7, 8) and args[0] == 'receive-host-archive' and SHA.fullmatch(args[1])
               and (len(args) == 7 or re.fullmatch(r'\d{10}\.\d{6}', args[7])))
    revalidate = args == ["revalidate-blocked-ledger"]
    if sys.platform != "linux" or os.getuid() != 0 or (args != ["tick"] and not (activation or receipt or revalidate)):
        raise ValueError("fixed_linux_cd_entry_required")
    config = load_config()
    # The stable wrapper already holds control-entry.lock while invoking a
    # normal tick. Administrative activation takes the same locks in that order.
    names = ("control-entry.lock", "deployment.lock") if activation or receipt else ("deployment.lock",)
    with ExitStack() as locks:
        for name in names:
            lock = os.open(Path(config["control"]) / name, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
            locks.callback(os.close, lock)
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print(json.dumps({"status": "deferred", "reason": "deployment_lock_busy"}))
                return
        try:
            if args == ["tick"] or revalidate:
                verified_control_entry_checker()
            if revalidate:
                result = revalidate_blocked_ledger(config)
            elif receipt:
                result = receive_host_archive(config, *args[1:])
            else:
                result = enable_report_parts(config, args[1]) if activation else tick(config)
            print(json.dumps(result))
            if receipt and result.get('status') in ('rejected','unknown'):
                raise SystemExit(1)
        except Deferred as error:
            print(json.dumps({"status": "deferred", "reason": str(error)}))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print('{"status":"blocked","reason":"inspect_durable_cd_operation_before_retry"}', file=sys.stderr)
        raise SystemExit(1)
