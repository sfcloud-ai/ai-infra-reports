# Private research checkpoints on the Publisher host

This optional lane persists research inputs and outputs before report staging.
It does not publish, deliver, assign a researcher, or reset a budget. Date
ownership and research-operation admission remain a separate activation step.
Use the existing authenticated native sender and private control channel.

Install reviewed code and the matching CD controller first. Under the original
exclusive Publisher lock, preserve the original database and configuration,
then add `research_archive` with a new UUID `generation`, exact `activation_ts`,
and `first_report_date`. Call `installResearchArchive(db, config, evidenceRef)`
once. Record the migration privately. Runtime validates this original policy and
never creates a replacement. Original staging and delivery bindings are retained.

A checkpoint is UTF-8 JSON with exactly these fields:

```json
{
  "schema_version": "research_archive_v1",
  "command_id": "11111111-1111-4111-8111-111111111111",
  "request_id": "morning-20261111-r1",
  "report_date": "2026-11-11",
  "previous_sha256": null,
  "files": [
    {"path": "audit/plan.json", "sha256": "EXACT_FILE_SHA256", "content_base64": "EXACT_ORIGINAL_BYTES"}
  ]
}
```

The example's hash and bytes are placeholders. Generate them from original
private files, retaining whitespace and newlines. Include source bytes,
consumption checkpoints, audit/editor
outputs, images and final bundle as they become available. Credentials and signed
upload URLs remain in their existing credential stores and immediate transport.
The original plan lives in T4 authority. Fixed prompts and the history index are
read from their pinned Git commits using [repository inputs](research-authority.md).
They are not checkpoint payloads. Before obtaining an upload ticket, the client
reads the authenticated original host plan and rejects fixed input paths and
byte-identical copies under another name. The host repeats this check on receipt.
Each checkpoint contains up to 128 changed files, each at most 8 MiB, totalling
at most 12 MiB decoded and 16 MiB encoded. Larger collections use successive
checkpoints. New checkpoints name the previous checkpoint's exact SHA256; a
stale predecessor cannot overwrite the selected head. No file is deleted.
Wait for the host's `stored` confirmation before creating its successor. A
temporarily unavailable parent remains pending with `archive_parent_unavailable`;
an already superseded parent produces a terminal predecessor conflict.

### Uncited supplemental PDFs

Keep the GET in the original ledger, including its successful outcome and actual elapsed time. Use `prepare` for a supplemental PDF that supplies no candidate, check, discovery result, status entry or published citation. It writes the original GET receipt and the separate archival obligation to a new private directory.

```sh
node scripts/archive-reserve-pdf.mjs prepare result.json response.body.bin receipt-directory
```

Store both files from that directory in one normal checkpoint under their relative paths. After the Publisher returns `stored`, settle the original source operation against the exact `result.json` hash. The followup descriptor in `archive_followups/<operation_id>.json` is also the source's `archive_followup` field in the private Brief audit. The audit needs the original GET receipt in `stage_artifacts/<result_sha256>.json`. Retain the local binary until verified host readback. The audit summary retains the immutable handoff in `archive_followups`. Subsequent custody receipts establish the current copy status. The publication permit checks that the declaration matches the original settlement. Required coverage, selected evidence, the ordinary accounting and the six-page gate still apply.

The custodian uses `split` to prepare the copy independently of publication and `verify` after host readback.

```sh
node scripts/archive-reserve-pdf.mjs split result.json response.body.bin parts-directory
node scripts/archive-reserve-pdf.mjs verify result.json host-readback-directory
```

Send the parts and manifest under their generated relative paths, using the existing checkpoint chain and normal per-file and per-checkpoint transport limits. Reconcile each existing host receipt before sending its successor. Populate the readback directory from the authenticated host file reads. Record completion separately with the stored checkpoint hashes after the command verifies part order, lengths, hashes and the original whole-file digest. Copying the local files alone supplies no host receipt.

For new editions install the matching Reports runtime and CD controller through the ordinary release procedure, then release Brief before freezing the new prompt. The first followup settlement records its capability version. Subsequent CD probes, including rollback, require a target that understands the recorded obligation. Keep that controller installed while any such receipts exist.

### Migrating an unpublished frozen edition

Deployment and migration are separate operations. Release the matching Reports runtime and CD controller normally. The Publisher runtime and CD compatibility probe must support edition migration receipt v2. Brief CD builds the separate relay wheel (the `ai_brief_relay` package). The audit command imports `ai_brief` from a clean Git checkout. Run the audit from the checkout named by the receipt, with the locked Python dependencies. For a new migration, `VERIFIER_COMMIT` in `scripts/edition-audit-migration.mjs` sets the verifier. For an applied migration, read the committed receipt and use its `verifier_commit`, including when resuming a v1 receipt. Keep the original five prompts, history, plan and bundle prompt commit. This migration supports the specified frozen policy, a complete checkpoint chain and one outstanding, already fetched supplemental PDF with its original result. The registered checkpoint may precede the immutable archive head.

Rehearse with a consistent SQLite backup, an owner-only directory, and a private copy of the Publisher config whose `state_dir` points to that backup directory. Use the existing Publisher account and runtime. Set `CONFIG`, `REQUEST`, `RESULT`, `EPOCH`, `REV` and `PRIVATE` to the paths and values for the intended copy. Verify the original PDF against its saved digest and use its exact GET result bytes for `RESULT`. With a private empty output directory, run:

```sh
set -eu
umask 077
node scripts/edition-audit-admin.mjs "$CONFIG" prepare "$REQUEST" "$RESULT" "$EPOCH" "$REV" > "$PRIVATE/prepared.json"
node scripts/edition-audit-admin.mjs "$CONFIG" apply "$REQUEST" "$RESULT" "$PRIVATE/prepared.json" > "$PRIVATE/applied.json"
node scripts/edition-audit-admin.mjs "$CONFIG" receipt "$REQUEST" > "$PRIVATE/readback.json"
cmp "$PRIVATE/prepared.json" "$PRIVATE/readback.json"
```

In a separately authorized live migration, use the same prepared bytes verified on the copy. The host takes the existing Publisher lock, rechecks the full proposal inside one SQLite write transaction, appends its receipt and advances the revision once. A changed snapshot requires a fresh rehearsal. After an ambiguous interruption, use `receipt` first. Repeating the identical `apply` returns the committed bytes. Owner, epoch, lease, source and model outcomes, budgets, checkpoints and publication state retain their prior values. Rollback to a runtime or controller that cannot read the migration table is fenced by the strict authority schema.

After activation, use the original owner and the normal control protocol at its current revision. Archive the existing PDF result and followup descriptor and settle that original operation with its recorded elapsed time. The binary copy follows its independent custody procedure above. Run the private audit from the pinned clean Brief checkout on a separate working package with the original inputs:

```sh
python -B -m ai_brief audit-research "$PRIVATE_PACKAGE" --edition-migration "$PRIVATE/readback.json"
```

The audit summary identifies the exact readback bytes. Normal content review, six-page checks, archive, permit and delivery use their existing entry points. A migrated Publisher requires that binding on the formal audit before it can issue a permit for the actual bundle and audit hashes.

### Uploading a checkpoint

Upload through the existing one-shot bridge:

```text
umask 077
stty -echo -echonl -icanon min 1 time 0
node scripts/research-client-cli.mjs /private/client.json /private/original-checkpoint.json --archive
```

Use a persistent PTY with terminal echo disabled before providing native results,
or a private non-echoing stdin pipe. A signed upload URL must never appear in a
terminal transcript, journal, checkpoint, or command argument.

On Windows, run the research CLI and revision uploader with a private,
non-echoing stdin pipe. Write each native result as one complete UTF-8 JSON
line. Before requesting the first ticket, pass a harmless JSON line of at least
3,000 bytes through the same pipe and compare its byte count and SHA-256 at
both ends, excluding the line terminator.

Use the original scope and upload binding described in
[research authority](research-authority.md). The bridge obtains authenticated
host control receipts before each native operation. Pass the original native
tool result to that same session exactly as for report staging. Its completion
comment is `!ai-research save REQUEST_ID HASH`.
The host downloads the authenticated original file, validates every file hash,
and commits the original archive bytes, manifest, chain head and command result
in one SQLite transaction before acknowledging `stored`. Upload completion
alone is not a host persistence receipt. This lane creates no report job.

After an uncertain save, read the existing original file and command; query the
host result using a new read command instead of uploading a replacement:

```text
!ai-research read REQUEST_ID QUERY_UUID receipt ARCHIVE_SHA256 0
!ai-research read REQUEST_ID QUERY_UUID head head 0
!ai-research read REQUEST_ID QUERY_UUID manifest ARCHIVE_SHA256 0
!ai-research read REQUEST_ID QUERY_UUID file FILE_SHA256 0
```

Every query uses a fresh UUID. Verify the Publisher user/bot, original request
thread, `source_ts`, query UUID, request/date and returned hash. The receipt query
reads committed host state even if an earlier Slack acknowledgement is unknown.
Unknown acknowledgements are not resent and cannot block later read queries.
Confirmed malformed data, reused command IDs and predecessor conflicts produce
a durable `rejected` result, without repeated downloads. A predecessor conflict
includes `expected_head`: read and reconcile that head before forming a new
checkpoint with a new command ID. This is a rejected new checkpoint, not an
unknown upload or permission to overwrite the old checkpoint.
Manifest pages contain up to 32 files and stop earlier to keep the complete
receipt within 4,000 UTF-8 bytes. Follow `next_offset`.
For Slack archives, the manifest identifies the original save with
`archive_source_ts` and `file_id`. The receipt carries `stored.source_ts` and
`stored.file_id`. For a verified T4 archive, the manifest and the receipt's
`stored` object carry `transport: "t4_host_archive"` and `host_receipt_id`.
The latter identifies the host's custody record. Chunk recovery retains the
original Slack file ID even when the original POST outcome is unknown. Check
the receipt's `recovery` field for that provenance. The outer `source_ts` always identifies the current query thread. Follow
`previous_sha256` for earlier checkpoints. The first occurrence of a path while
walking backwards is its current version. File queries are scoped to that
request and return up to 2048-byte chunks, original total size, offset, chunk hash and
next offset. Validate each chunk and the complete original SHA256 before use.
Follow the returned offset instead of assuming a fixed page length. The bound
includes base64 expansion and the JSON envelope so Slack does not split a file
receipt into multiple messages. Existing stored archives and uncertain replies
are retained unchanged; use a fresh authenticated query to read committed data.
No host path or command can be requested through this interface.
Missing files/checkpoints return a terminal `not_found` observation; invalid
offsets return `rejected`. A corrected or later observation uses a new query.
Neither result is retried indefinitely or marks unrelated publication unhealthy.

A fresh cloud execution first reads the original host run and plan, then the
archive head and small checkpoint files.
Fetch individual missing files as needed; do not copy an entire audit on every
hourly run. Large final audits and packaging should run on the host holding the
original files. This small-message fallback remains available if old Slack
uploads are removed; original bytes are in the host SQLite database, not just
referenced by a Slack file ID. Archive storage is bounded to 256 checkpoints per
date and 2 GiB total; capacity exhaustion is reported without deleting history.
The command journal accepts up to 100,000 events. At that limit, new research
commands are refused with `research_command_capacity` in intake diagnostics;
the shared scan still commits report commands and advances its watermark.
No refused command is a persistence acknowledgement. Operators must expand the
reviewed capacity before continuing research; existing history is retained.
An authenticated file with permanently invalid metadata receives a durable
`invalid_file_metadata` rejection. Transport failures retain bounded backoff.

In a missing-history migration, preserve the incident evidence and original
authorization separately. Unknown historical consumption stays unknown. A new
checkpoint records new observed facts; it never reconstructs an old installation
identity or proves that a missing prior operation did not occur.

## Explicit recovery of an uncertain archive POST

`authenticated_control_chunks_v1` is a bounded recovery capability of the same
`repository_inputs_v1` authority, not a replacement upload or research entry point.
Use it only after reading the original complete operations and archive receipts.
A missing archive or deleted Slack file does **not** establish that a POST failed.
The original native operation and file remain immutable uncertainty evidence.
This recovery does not send a report, settle source/model work, grant a permit,
change the fixed plan, or reset the budget.

After verifying the deployed capability, use the existing `--control` client,
original request, current owner/epoch/revision and authenticated control channel:

1. `archive_recovery_begin`: args `operation_id`, `archive_sha256`, `file_id`,
   `total_bytes`, `reason: "original_post_unknown"`. The host requires the original
   acknowledged ticket and uncertain POST with these exact bindings, no completion
   operation, and no stored archive. The maximum recovered archive is 65,536 bytes.
   Its original command ID becomes `recovery_id`; never start another recovery.
2. `archive_recovery_chunk`: args `recovery_id`, `offset`, `content_base64`,
   `chunk_sha256`. Use 1,024-byte aligned chunks (last chunk may be shorter).
   Only original archive bytes are permitted. All successful chunks live in the
   existing immutable control command ledger, not cloud state.
3. `archive_recovery_status`: read-only args `recovery_id`, null owner/run.
   Reconcile committed offsets after interruptions; exact same-offset bytes are
   idempotent, changed bytes are rejected. Reconcile unknown commands with the
   existing `receipt` action before continuing.
4. `archive_recovery_commit`: args `recovery_id`. Within the original transaction,
   the host checks every chunk, original aggregate hash, archive schema, input
   exclusion, predecessor and capacity. The authenticated commit message provides
   the storage source timestamp. The original file ID is retained as an incident
   reference, **not** evidence that a Slack file upload succeeded.

The archive receipt's `recovery` field names this transport, original POST and
file, recovery ID, commit source and `original_post_outcome: "unknown"`. Read the
stored manifest/files and authenticate complete hashes as usual. Never label
this result as successful completion of the original upload. A late attempt to
settle the original POST is refused after recovery starts; its historical row
is never overwritten. Receipt loss is resolved through original commands and
readback, not another upload or another recovery. No code capability or test
result is evidence of a real checkpoint being stored.

The first successful begin also installs a permanent version-1 capability fence
in `research_control_archive_recovery`, atomically with that begin. Original
policy, plans, operations and receipts are unchanged. A rejected or rolled-back
begin installs nothing. Once receiving starts, including after storage completes,
rollback to a runtime without this fence is prohibited: both CD's isolated
compatibility probe and the older runtime's strict authority schema check reject
it. Never remove the marker or recovery history to force a rollback. This is an
explicit begin-time activation, not an automatic startup/CD ledger migration.

### Operator recovery for an unconfirmed archive upload

For an archive that already has an original Slack POST intent but has no confirmed result or completion intent, T4 can now record custody of the exact original bytes through the existing `receive-host-archive` command. The operator must use the acknowledged ticket, Slack file ID, exact hash, byte count, and the original last mutation timestamp. This path still requires a quiesced Publisher, a caught-up intake scan and no competing mutation, recovery or upload. It makes no Slack call. The returned host receipt includes `original_post_operation_id` and `original_post_outcome: "unknown"`; the original POST stays unchanged and cannot be resumed or settled after custody. This does not grant publication. Use a compatible runtime and controller before invoking the command; previous versions cannot read the new receipt and are not eligible rollback targets after it has been stored.

### Proposed operator custody with an unresolved completion grant

Use the existing operator custody command only when the Publisher's caught-up
intake contains no save for the archive and the original ticket and POST are
acknowledged. The same original file ID, exact archive SHA-256 and length must
bind both acknowledged operations and the one completion intent. The completion
must have a matching committed reserve or resume, a sent dispatch reply and
no result. The archive must extend the current chain head. After pausing
submissions, the owner sends an authenticated read-only `upload_status` with
`archive_sha256`, `permit_id: null`, and the actor and epoch of the sent
completion grant as `pause_owner_id` and `pause_epoch`. This custody route
requires the grant issuer and epoch to remain unchanged through storage.
Pause before renewing or taking over the lease, even if it has expired.
Wait for `pause_acknowledged`. Pass its Slack parent timestamp as
the final argument after the last control timestamp. Intake must scan
through the parent timestamp before the service is stopped. A missing or
mismatched acknowledgment is rejected as invalid input.

The returned transport is `t4_host_archive`. It records the acknowledged POST
and unresolved completion as separate facts. The completion intent remains
unchanged, and neither resume nor generic settlement may turn it into a Slack
success. A later authenticated Slack share with the same file and bytes is
read through ordinary intake. The authenticated receipt query exposes it as
`slack_completion` with the original Slack message, file, hash, and operation
ID. This remains visible when the advisory reply is lost. It does not
replace the custody receipt, amend the intent, or advance the chain. A
shared Slack identity is the control principal rather than an independent
per-executor credential. A racing share is reconciled on the same archive.
Source settlements can use
the stored archive and original result hashes. Archive custody supplies no
publication permit.

Before enabling use, release the compatible Publisher and controller together
and verify the fresh ledger against the candidate in an isolated rehearsal.
Once a completion-intent custody receipt exists, the controller must reject
rollback to a runtime without support for this receipt type.


## Direct source preparation and start

A direct source executor first requests a preparation receipt. Preparation does not authorize HTTPS. The executor must consume a matching T4 start receipt before it can send the GET. The short authorization still bounds when T4 can commit start. After that commit, the bound start receipt can be used only before the original lease and execution window expire.

If a verified preparation reply arrives after expiry and the executor has not requested start, the normal role archiver preserves the original grant, preparation receipt, and zero-request observation together as a `source_not_dispatched_v1` result. Settle with `elapsed_seconds: null` to retain the full reservation. Check the preparation using the original operation UUID and check start separately using the receipt's `source_start_command_id`. T4 rejects this cancellation if start is already recorded, the preparation does not match, or the operation was a model or a legacy consumed dispatch. A lost or late start reply with an expired execution window remains unresolved.

## Publisher rollout compatibility

Install the reader transition while the service still uses its current route. The reader can resume an already permitted or staged report with a dotted arXiv event key. New permits, revisions and staging keep the previous intake rule. Deploy the reader and verify it is a healthy rollback before enabling dotted-key intake and declaring `reportEventKeyVersion` on the writer. The controller checks the rollback reader before draining, even if no report has used the new format yet.

A direct audit may identify an archived elapsed value as a measured subtotal while retaining a zero-dispatch reservation. Before granting a permit, the Publisher independently binds that finding to the settled Research archive, the original source operations and their reservations. It still compares the audit limits and accounting with the frozen plan and the live ledger. A local summary or isolated permit supplies no production authority.

## Direct publication authorization

The first-edition permit checks the formal audit binding against the stored,
acknowledged Editor result, the exact independently approved bundle, and the
digest and size of every approved publication member. The bundle includes all
six articles, the report metadata, and the notification poster. Use the same
bundle for the Git gate, subsequent submit, and verified Pages readback.

Delivery builds a report-only commit with the bundle's expected main as its
only parent. Use the existing report branch identity from `publicationBranch`
in `scripts/propose.mjs` and publish only through the existing verified Git
gate. Both direct submit and revise require the existing PR with the exact
report tree, base, head, and successful associated `validate.yml` / `validate`
before admission. The direct worker reads back this PR and its exact squash
merge. An absent PR or a branch without a PR cannot cause a Git write from
direct Publisher, including during recovery. Pages and WeCom remain separate
readbacks within the existing delivery chain.
