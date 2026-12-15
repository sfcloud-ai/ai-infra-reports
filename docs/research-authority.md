# Research recovery from the original host

## Community discovery coverage

The Brief validator's `daily_required_v2` declaration keeps the nineteen fixed
checks and adds memory capacity/tiering, scheduling/isolation, compute/kernel/
driver throughput, and communication/data-path discovery. It binds actual
budgeted GET queries and original structured search responses to candidate
decisions; an arbitrary GitHub URL cannot satisfy a discovery check. The first
three checks belong to the service page, and data-path discovery to hardware.
An unfinished discovery check follows the existing pending-page rules.

This host checks the trusted validator's declaration against archived metadata,
the full versioned check set, and original plan input hashes. It does not parse
the pinned prompt or independently repeat factual research. The Brief validator
selects v2 from the hash-verified frozen audit prompt. Existing schemas, v1
audits, permits, and frozen input plans retain their original meanings; only a
new period using the new prompt opts into v2. Page continuations preserve the
original contract and discovery-record prefix and append actual new evidence.
An unfinished discovery source may append attempts under its original ID and
budget; its prior response hashes and query decisions remain frozen. Other
retained sources and checks for already published pages remain unchanged.
Neither deployment nor synthetic tests prove a future daily run completed.

The cloud execution is disposable. The Publisher's original SQLite database
owns the exact plan, input hashes, selected checkpoints, owner lease, operation
intents, attempts, elapsed charges and publication permit. New research outputs
use [research checkpoints](research-archive.md). Fixed public inputs use Git
references in `research_plan_v3`; they are not uploaded as checkpoints. A cloud directory is a cache;
its disappearance never means that a previous request did not run.

Deploy reviewed code and its matching CD controller, then install
`research_control` with `protocol: "repository_inputs_v1"` explicitly under the original Publisher lock with database
and configuration backups. Its UUID generation, activation timestamp and first
report date are immutable. `installResearchControl` requires the archive policy
and refuses dates with an existing publication. Start with the next unused date;
preserve older missing-history evidence separately. Verify two fresh healthy
ticks. Runtime never initializes or replaces this authority. Installing it does
not require an input archive. Before schedule cutover, verify the actual native
transport with original uploaded bytes and readback (an existing successful
upload on the same installed transport may supply this evidence), then verify
authenticated control queries against the activated host. Keep production runs
empty during this installation. Input-reference tests alone prove neither path.

The first real daily claim starts the original research deadline. Verify the
complete authority-to-archive chain using that run's first new research output:
native operation intents, stored archive bytes and authenticated hash readback.
After that receipt, continue the authorized research, audit, publication and
delivery. Do not claim a future date for today's acceptance: even zero-charge
native operations would consume its wall-clock research window. Record this
first-run acceptance as pending until it actually happens; transport/control
acceptance and isolated recovery tests are not a full live archive receipt.
The host client is the single daily research/publication entry. Retired cloud
guards, Producer upload CLIs, archive-based plans and unpermitted stage/submit
commands cannot start work. Before activation, keep the service available for
historical queries and completion of already admitted jobs; new research waits
for the original host policy. No legacy fallback is enabled during cutover.

An already installed authority retains its original configuration and policy
while the reviewed runtime and matching CD controller are deployed. That binding
allows historical `status`, `upload_status` and `receipt` observations only; it
cannot claim, renew, reserve, settle, checkpoint or permit research. CD accepts
either exact policy shape and still requires byte-identical ledger snapshots
before and after its isolated probe. It never performs this migration itself.
Before this cutover, finish or reconcile original staged submissions while their
original runtime can still complete them. The migration refuses unadmitted bundles
and unfinished submission events without changing any row; it cannot strand them
behind the v2 execution fence or label an unpublished bundle as admitted.

For an existing installation, stop the Publisher and hold its original lock.
Back up the database and configuration together. Add only
`protocol: "repository_inputs_v1"` to a copy of the original configuration and
call `migrateResearchControl(db, newConfig, evidenceReference)` with the reviewed
runtime. This transaction preserves every generation, activation date, archive
binding, run, plan byte, attempt, budget, unknown operation and receipt; it changes
only the authority policy and retains the original installation reference in its
migration evidence. Atomically install the matching configuration before restart.
If interrupted, reconcile the policy against the two saved configurations under
the same lock; do not rerun installation or reset any ledger. A repeated or
mismatched migration is refused. Verify the original inode, historical observations
and two fresh healthy ticks before admitting a v3 day. Historical v2 plans remain
read-only after migration as well.

An original v2 dispatch receipt in `sending` or `unknown` remains a blocking
unknown before migration, because the old release is still a possible CD
rollback. Such installations require the explicit stopped-service maintenance
cutover above; ordinary CD cannot bypass its healthy-service prerequisite.
After the protocol binding is durably migrated, those exact v2 unknowns appear
as `frozen_control` warnings. Their events, operations and charged budgets stay
unchanged and queryable. Unknown v3 dispatches still block health. The CD probe
checks the configuration against the installed authority binding; after migration,
even an empty authority rejects an old runtime before opening the ledger.

## Required coverage before publication

Every new daily permit requires the original validator's `schema_version=1.3`
(legacy budget) or `1.4` (layered budget)
summary and its frozen coverage contract (`daily_required_v1` for historical inputs,
`daily_required_v2` for the new prompt marker). All six research directions
and thirteen official source groups must be present. The host rejects an older
summary, missing/duplicate checks, unchecked directions, a substituted draft or
prompt/history bytes, and changed attempt/time limits before storing a permit.
The summary's `inputs.draft_sha256` binds the exact bundled report metadata;
prompt and history hashes bind the original host plan. This is a trusted audit
declaration, not automated fact checking or a substitute for content review.

Verified nonempty partial reports remain eligible with actual failed-source
gaps and public disclosure. Missing timing remains a warning; original attempt
and elapsed budgets remain enforced. Zero-news reports require complete checked
coverage. The pinned prompt commit and its validator must implement this contract;
an older validator cannot be used as a fallback for a new daily permit. Historical
receipts remain readable and their original bytes are retained.

## Starting or resuming a day

`upload_status` returns every matching upload step with its original operation
identity, input hash, phase, byte binding and native result. It includes the
owner lease/revision and the requested permit once; unrelated run and SQL
metadata remain available through `status`. Its complete wire receipt is bounded
to 4000 UTF-8 bytes to avoid splitting one authenticated reply. The client still
requires exactly one original Publisher reply. Historical command results and
unknown events are unchanged: after upgrading, use a fresh read-only command ID
to observe a previously oversized response. Do not replay an upload or combine
message fragments. `status` and its read-only `status_part` transport also keep
each complete wire reply within 4000 UTF-8 bytes; other control actions retain
their existing response contracts.

An oversized `status` observation is transmitted as 2000-byte parts of its
original JSON result stored in `research_control_commands`. Each part binds
the original command ID/hash, request, full-result SHA256 and total byte count,
plus its byte offset, chunk hash and next byte offset. `status_part` takes exactly
`command_id`, `sha256` and `offset` and reads that immutable original status
result; it cannot select a mutation, another request, or freshly computed state.
The normal research CLI authenticates every original single-reply tool envelope,
then validates the offsets, hashes, bounded length, UTF-8 and complete JSON before
returning the logical observation. It assembles protocol payload bytes, never
tool-result envelopes. Missing, reordered or substituted parts fail closed.
These byte offsets are separate from the logical operation `next_offset` below.
Different operation pages remain separate observations: compare their run
revision/epoch and reconcile concurrent changes rather than claim a single
atomic ledger snapshot. Old unknown/sent replies and their stored results remain
unchanged; use a fresh status command after an oversized or unknown old reply.
An oversized reply still in `ready` is provably unsent: on upgrade it is encoded
as the first part of its original stored result, without recomputing the status
or changing its command, snapshot, cooldown deadline or replay semantics.

1. Derive the original `morning-YYYYMMDD-r1` identity. Send a fresh `status`
   command and authenticate the native Publisher receipt. A found run supplies
   the original plan bytes, owner, epoch, revision, lease and charged budget.
   Follow the completed result's `next_offset` for operations; each logical page
   contains one operation. The CLI retrieves byte parts automatically when the
   complete plan, permit, budget, page state and operation exceed one wire reply.
2. For a v3 plan, read the five public prompt files and report index from their
   original full Git commits, verifying every byte hash. Recover needed new
   research results from the host's checkpoint chain and verify their hashes.
   Journals and attempts are never reconstructed from a cloud directory.
3. If no run exists on an activated unused date, create the plan below and
   `claim` it. An expired run is claimed with its original plan bytes, current
   epoch and revision, and the new execution's owner UUID. A live competing
   owner is refused. Claims preserve the first start time and every attempt.
4. After verifying repository inputs, send `inputs` with `{}` for a v3 plan.
   The host stores the canonical reference-list hash; this is not an archive
   hash and does not select or reset a result checkpoint. Later `checkpoint`
   selections name already stored new-output archives. Inputs cannot change.
5. Reserve source/model operations before executing them. Store their original
   outputs in private checkpoints, then `settle` with the archive/file hashes
   and actual elapsed seconds. A missing duration stays `null` and retains the
   full reservation; a real overrun is retained and charged. Read-only receipt
   recovery cannot dispatch an operation.

The original UTF-8 plan has exactly these fields:

```json
{
  "schema_version": "research_plan_v3",
  "request_id": "morning-20261112-r1",
  "report_date": "2026-11-12",
  "prompt_commit_sha": "EXACT_PROMPT_COMMIT",
  "reports_commit_sha": "EXACT_REPORT_BASE_COMMIT",
  "files": {
    "ai_brief/resources/prompts/audit.md": "EXACT_ORIGINAL_FILE_SHA256",
    "ai_brief/resources/prompts/delivery.md": "EXACT_ORIGINAL_FILE_SHA256",
    "ai_brief/resources/prompts/editor.md": "EXACT_ORIGINAL_FILE_SHA256",
    "ai_brief/resources/prompts/research.md": "EXACT_ORIGINAL_FILE_SHA256",
    "ai_brief/resources/prompts/sources.md": "EXACT_ORIGINAL_FILE_SHA256",
    "reports/index.json": "EXACT_ORIGINAL_FILE_SHA256"
  },
  "model_stages": ["editor", "review"],
  "limits": {
    "max_attempts_per_source": 2,
    "max_attempts_per_model": 1,
    "operation_timeout_seconds": 180,
    "total_budget_seconds": 3600
  }
}
```

Hashes in examples are placeholders. V3 accepts exactly these six paths:
prompts come from `sfcloud-ai/ai-infra-brief` at `prompt_commit_sha`, the index
from `sfcloud-ai/ai-infra-reports` at `reports_commit_sha`. URLs are constructed
from this allowlist; redirects, missing files and hash mismatches fail. There is
no fallback to `main` or a previous cache. Each new day reads its pinned public
repository inputs again. The host accepts up to 12 model stages and cannot
increase the budget ceilings.
The research deadline remains first claim plus total budget across takeovers.
Native transport consumes distinct single-dispatch intents, without charging
research/model time. Native provider cooldowns remain enforced.

Pipe the original plan recovered from the authenticated host receipt to:

```text
node scripts/research-inputs-cli.mjs /private/disposable-input-cache
```

It fetches through the configured managed HTTPS proxy with normal TLS checks,
no direct fallback, redirect or curl-level retries. It validates each file against
its original plan hash before atomically publishing that file to a private
0700/0600 disposable cache on POSIX platforms. The same cache can resume an interrupted read;
its pinned repository/commit/path/hash binding and every byte hash are checked
again on reuse. A changed plan, unsafe cache, or changed bytes fail closed.
Only transient curl transport failures receive one bounded application-level
retry (two attempts per missing file per invocation); HTTP, TLS verification,
integrity and cache failures are not retried. The caller must still count
invocations within its original attempt and time budget. No final success is
emitted until all six files and the total size pass validation. Numeric transfer
timings and typed failures go to stderr without raw stderr, credentials or proxy
addresses. Windows retains the original one-shot full-set download into a new
directory; it does not offer resumable cache reuse or claim POSIX permission
guarantees. Prompt bytes are materialized as `prompts/*.md` and the
index as `history.json`, matching the existing audit. The returned `inputs_hash` hashes
the ordered list of repository, commit, path, byte hash and URL. Losing this
directory requires a fresh host status read and Git fetch, not a replacement
plan, journal, budget or upload. Result checkpoints contain newly generated
research only; fixed input paths or byte-identical copies under another name
are rejected. This check is not a general content-classification engine.

Existing `research_plan_v2` records remain queryable but cannot claim, renew,
reserve, resume, settle or publish. Their unknown operations remain unknown;
they are never rewritten or reset as v3. Install the matching CD controller
before authority activation: even an empty installed authority rejects a
runtime without the single repository-input entry before opening the isolated
ledger. Recovery must use the current protocol; it must not restore an older
database to permit downgrade.

## Commands and original native receipts

`controlCommand` and `researchSourceIdentity` generate the exact bytes and
canonical source hash. A command has schema `research_control_v2`, fresh
`command_id`, original `request_id`, `action`, `owner_id`, `epoch`,
`expected_revision` and `args`. Read actions use `owner_id: null`; mutations
use the current owner and revision. Every command is committed once by UUID.

| Action | Exact args |
| --- | --- |
| `status` | `offset` |
| `upload_status` | `archive_sha256`, `permit_id` |
| `receipt` | original mutation `command_id` |
| `claim` | original `plan_base64` |
| `renew` | empty object |
| `inputs` | empty object |
| `checkpoint` | stored new-output `archive_sha256` |
| `reserve` | `operations`, one to eight |
| `resume` | original `operation_id` |
| `recover_editor` | original `operation_id`, `original_command_id`, and frozen `input_sha256` (T4 direct only) |
| `settle` | `operation_id`, `outcome`, `elapsed_seconds`, `archive_sha256`, `file_sha256`, `native_result` |
| `permit` | stored `archive_sha256`, `bundle_sha256`, `audit_sha256` |

A source reservation has `operation_id`, `kind: "source"`, `key`,
`input_sha256`, `input: {"method":"GET","url":"PUBLIC_SOURCE_URL"}` and
`max_seconds`. Both key and input hash are generated by
`researchSourceIdentity(input)`: URL query order cannot reset the same source's
attempt count. Use the actual public URL; credentials do not belong in it.
A model reservation uses a fixed model-stage name as its key, the original
input hash, `input: null`, and its bounded `max_seconds`. Unknown results remain
consumed. Settling original results after takeover preserves the current owner.

The final native control message is limited to 5,000 characters, including
base64 encoding. Validate it before sending. Split a large reservation batch
into smaller commands using the returned revision; a refused oversized batch
reserves nothing. Keep the initial plan small enough for this wire limit and
keep the public source catalog in its pinned `sources.md`. An already claimed
plan is never shortened or reformatted to fit a later retry.

Use a private non-echoing stdin pipe, or disable terminal echo before supplying
native results. A disposable client config contains `scope` with the pinned
`team_id`, `channel_id`, `sender_user_id`, `sender_attribution_text`,
`publisher_user_id` and `publisher_bot_id`. These are existing installation
identities, never values inferred from text inside a Slack message.

```text
node scripts/research-client-cli.mjs /private/client.json /private/command.json --control
```

The bridge emits a `control` request. The orchestrator sends its exact message
through the original native Slack tool and reads that original thread. Feed
`{"type":"control_result","source_ts":"ORIGINAL_TS","invocation":...}`
to stdin. `invocation` contains the actual read-thread `tool`, `arguments` and
unaltered native `result`. The parser authenticates the complete parent,
Publisher bot metadata, original command hash, UUID and reply thread. A message
body containing a claimed bot ID or a hand-built verified flag is insufficient.
Fresh dispatch receipts expire; status/receipt replies are observations.

## Upload and publication

Add `upload: {request_id, owner_id, permit_id, archive_sha256}` to the disposable
config. Private archives use a null permit; report bundles use the immutable
permit returned by the host. Run the corresponding bridge:

```text
node scripts/research-client-cli.mjs /private/client.json /private/checkpoint.json --archive
node scripts/research-client-cli.mjs /private/client.json /private/bundle.json --stage
```

The bridge waits for a host intent before each ticket, raw POST and completion.
Ticket and POST safe results are committed before the next step. Native tool
requests include the host's operation UUID. Feed their original result as
`{"type":"native_result","operation_id":"ORIGINAL_UUID","result":...}`.
The signed URL stays in the living bridge's memory and private stdin; no URL or
credential is written to a checkpoint, control message or diagnostic.

A fresh bridge reads `upload_status` before acting. When the original POST is
acknowledged, it continues completion of that original file without obtaining a
ticket or uploading again. Already completed uploads return their original
source. A provably withheld intent can resume with its existing operation UUID.

The host's actual archive/staging observation settles completion using the
original file, source timestamp, size and hash. Report completion emits
`!ai-report stage-v2 REQUEST HASH PERMIT`. Before issuing a permit, the host
requires the original bundle and a nonblocking audit stored in the same archive,
checks the plan's report base/prompt commit, request/date, and audit validity.
The audit is the existing trusted cloud researcher's declaration; this host
does not independently rerun the fact/source/deduplication audit or prove that
a summary describes particular article bytes. The original cloud workflow must
review the final artifact before selecting its audit and requesting a permit.
Normal `zero_items` audits remain eligible for a verified no-update report.
Audit schema 1.2's historical `delivery_allowed` observation is not a fresh
authorization gate. Missing timing or explicitly disclosed partial coverage
does not by itself block publication; facts, sources and deduplication remain
strict through the existing audit and publication validation.

Once staging is confirmed, add `stage: {file_id, source_ts}` from its original
host receipt and run `--submit` with that same bundle. The host validates the
complete→submit chain before granting the native message. The formal message is
`!ai-report submit-v2 REQUEST HASH ORIGINAL_STAGE_TS PERMIT`. A permit fixes the
request, bytes, prompt, audit and Publisher scope; it does not grant another
upload. Already-intended original completion/submission can settle after an
owner takeover. Continue to verify the original Pages and WeCom delivery.

## Uncertain execution

A lost control acknowledgement is resolved by a new `receipt`/`status` query.
Replaying its UUID never grants a second dispatch. The host can `resume` the
same operation only when its complete grant history proves no effective grant
entered sending. A withheld ready grant or a sent expired observation can be
replaced atomically for the current owner, preserving input, operation ID and
budget. A sent, sending or unknown effective grant requires reconciliation.

For a direct hosted Editor grant that expired before dispatch, check the
original grant, operation and hosted clock on T4. Wait for the original Editor
to confirm its listener is armed before asking the current owner to send
`recover_editor` through the existing `control` command with a new timing
file. An expired lease uses the normal same-request takeover first.

The host can replace the grant once under its existing write lock, only for the
unchanged Editor input and request checkpoint. It keeps the same operation,
reservation and old receipt. A dispatch, clock record or settled result blocks
recovery. A lost recovery reply is reconciled by reading the original command;
replaying or resubmitting it does not issue another grant. The fresh 60-second
grant must be delivered directly to the waiting Editor. The host measures the
reservation from the recorded start. Renew the owner lease during long edits.
A v3 run keeps its original deadline. Later dates use their own requests and budgets.


If a cloud process disappears after a ticket or POST grant, first inspect the
original operation and original Slack file. A lost signed URL or a missing
ticket response cannot be recovered from a hash alone. Neither timeout, ordinary
`isError`, missing process nor absent file proves no external call occurred.
Keep that operation unresolved and retain its evidence for operator
reconciliation; this protocol does not silently obtain a replacement ticket.
It provides automatic recovery of stored research and unsent host grants, not a
claim that every external-provider uncertainty is automatically decidable.

Changes to the original database/schema, source channel, plan, budget or policy
are explicit migrations. All history remains intact. Use the staged acceptance
above: actual transport and activated control queries before schedule cutover,
then the first new-output archive on the real daily run. Isolated fixtures alone
are not live-provider acceptance evidence. An uncertain first archive preserves
its original operation/file and enters recovery; it never authorizes a replacement
upload or a fresh daily plan.

## 分层预算与原单续做

`research_plan_v4` 使用 `successful_work_hourly_continuation_v1`，与 audit 1.4 对应。
旧 v3 计划与失败记录不改写；旧任务只有追加经过宿主独立批准的 recovery grant 后才采用有效恢复预算。
源码支持不代表已部署，先核实 `status.capabilities`，再使用新计划或恢复命令。
该层已安装时，尚无任务和已有 v3 任务但未接纳 grant 的 status 都返回能力声明；
能力声明本身不激活旧任务恢复。未安装时，合法 recovery_grant 返回持久拒绝
`recovery_layer_not_installed`，不会隐式建表或留作无结论的 pending。

新计划的 `limits` 精确包含 `max_attempts_per_source`、`max_attempts_per_model`、
`source_attempt_timeout_seconds`、`model_stage_timeout_seconds`、`total_budget_seconds`。
来源单次网络超时与模型阶段额度分开。失败和超时的次数、耗时、原输出持续保留，
但只有原归档证明的明确失败可释放成功额度；`acknowledged` 本身不等于成功或失败。
未核实结果继续预留额度并禁止盲目重放。成功额度跨小时累计，不因恢复或换 owner 重置。

定时任务只唤醒原请求。领取后即可执行，跨小时继续。编辑从 T4 收到起点开始按
实际预留秒数计时，长任务按原机制续租。同一执行任期内，同一来源或模型阶段
出现两次已核实的失败即停止自动重试，保留检查点。接管后仍核对原计划和剩余成功额度。
状态回执的 window.active 只表示授权是否已生效。旧分时记录保留供查阅。
已成功阶段不为接续而重做。来源正文、检查点与真实失败先归档，后结算。

模型恢复必须绑定同阶段的上一原 operation、已保存结果的 archive/file SHA256 以及
前后两次真实输入哈希。补齐证据可产生新输入，但原 operation/input 与检查点链不能改写。恢复结果须保留已有完成内容与失败记录；未知结果先对账。
不得把检查点保存、控制回执或进程存活代替真实研究、审计、Pages 或企微完成证据。
新的预算规则不追认原定时链路成功，也不授予第二次正式投递许可。

直连 Editor 已登记起点、到达 T4 回执的执行截止时间仍无终点时，先读回原时钟。
用 `editorTimeoutResult(receipts.start)` 生成超时记录，与原始 `stage-start.json` 一同放入
`editor/<operation_id>/`，按原单归档并结算。计时取 T4 从接收到期的间隔，编辑进程的
实际结束时间仍未知。用该失败检查点领取后续编辑，复用已有私稿并完成独立签核。
已有终点时按原始计时结算。

### 激活与旧任务补充授权

停止 Publisher，保留备份，在原非 root 宿主账号下使用新 release 的
`research-recovery-admin.mjs CONFIG --install REFERENCE`。工具持有原 Publisher
独占锁并校验原配置和账本身份，仅追加 recovery 表，不迁移原计划或操作。
未来 v4 任务只有该层已显式安装才可 claim；此前状态查询不会隐式安装。

v4 原单直接从原计划和检查点续做，不能追加恢复授权。

升级前核对旧批准记录。以下查询列出未接纳的 v1 授权及原单当前授权头。
previous 与 head 相同（包括都为空）才是待处理的候选。原单已完成、授权已被取代或
分支已失效时，保留原行，在运维记录中注明 SHA 和原因，不要求清空查询结果。

~~~sql
SELECT a.sha256, json_extract(CAST(a.bytes AS TEXT),'$.previous_sha256') AS previous,
       (SELECT g.sha256 FROM research_recovery_grants g
        WHERE g.request_id=json_extract(CAST(a.bytes AS TEXT),'$.request_id')
        ORDER BY g.created_at DESC, g.rowid DESC LIMIT 1) AS head
FROM research_recovery_authorizations a
WHERE NOT EXISTS (SELECT 1 FROM research_recovery_grants g WHERE g.sha256=a.sha256)
  AND json_extract(CAST(a.bytes AS TEXT),'$.schema_version')='research_recovery_grant_v1'
~~~

同一头有多项批准时，按原授权记录确定有效的一份。由原负责人在上一版 Publisher
用原单凭据和原始 recovery_grant 字节接纳，核对回执 SHA 后复查授权头。其余同头分支
留作历史。若已升级，先恢复上一版处理尚有效的批准，沿用原生效时间，不重新批准。

旧 v3 原单确需启用分层预算时，沿用一次离线批准和原负责人接纳。准备
research_recovery_grant_v2 文件，写入 schema_version、grant_id、request_id、
generation、plan_hash、authorization_reference。用
research-recovery-admin.mjs CONFIG --approve REFERENCE GRANT 固定原字节，
恢复 Publisher 后由原负责人通过 recovery_grant 提交同一文件的 grant_base64。
接纳后立即生效。已有授权的旧单保留原生效时间和原字节，不追加授权。

该 grant 提供有效恢复策略，原 v3 计划、started_at、charged_seconds、失败结果不变。
新增有效预算将原来源上限用于单次请求，将原整轮额度用于成功研究和模型阶段，
成功次数沿原额度，明确失败不扣成功额度。新 audit 1.4 在独立恢复归档记录
采用时间、grant SHA、新验证器 SHA 与原输入 SHA，不把新提示词冒充原输入。

新 v4 source 结果 JSON 必须带 request_id、operation_id、url、status 和真实
elapsed_seconds；model 结果须带 request_id、operation_id、status（或
stage_status）及真实 elapsed_seconds。二者须与原操作和归档一致。
旧 v3 source 历史只能经同请求唯一 result_file 关联、URL 与实际耗时核实；
一个历史文件不能释放多个操作的额度。未知结果、未知耗时不据此自动重试。

旧 v3 来源原结果若绑定响应正文而非 JSON，只在同一已认证归档内存在唯一
匹配原 operation_id 与正文 SHA 的元数据时分类。还须核实原 key/input SHA、
URL identity、预留额度、单次尝试数、正文长度、真实耗时及 HTTP/退出码；
缺失、不一致或无法判定仍是 unknown。新 v4 不使用此历史格式兼容路径。

## Continuing research from a settled source inventory

A frozen research input may record each successful or failed GET under
`sources[].raw_result`, `artifacts["response.body.bin"]` and `settlement`.
For this predecessor, put the byte-exact original input, each referenced raw
result, and each original settle command in the ordinary continuation checkpoint.
Both validators resolve these files by SHA-256. Publisher also matches each
operation and committed command against the same run. For the private Brief
audit keep the result and command bytes at `stage_artifacts/<sha256>.json`.
Keep the original research stage result, timing, control proof and candidates.

The new payload may be a delta. List the genuinely added settled GETs with their
original operation IDs, result and body hashes and status. A later executed
transport or HTTP failure may accompany new successful evidence as coverage
context; its result, error, elapsed time and actual body hash remain bound.
An empty error body is permitted. At least one new successful response is
required to reserve the second stage. All ordinary attempt and time limits apply.
Normal deployment does not adopt an audit policy or issue a research grant.
