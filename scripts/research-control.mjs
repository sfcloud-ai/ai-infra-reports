import {validStageSources} from './research-stage-input.mjs';
import {isReportPart,partScope,reportParts,REPORT_SPLIT_THRESHOLD,REPORT_PART_SCHEMA} from './report-bundle-parts.mjs';
import {researchMicros,receiptMicros} from './research-time.mjs';
import {applyArchiveRecovery,readArchiveRecovery,recoveryForOperation,ARCHIVE_RECOVERY_TRANSPORT,assertArchiveRecoveryFence,ARCHIVE_RECOVERY_SCHEMA} from './research-archive-recovery.mjs';
import {statusPart,storedStatusBytes,STATUS_PART_BYTES,STATUS_RESULT_BYTES} from './research-status-pages.mjs';
import {activePageResearch,pageModelKeyAllowed} from './research-page-budget.mjs';
import {beginPageRound,currentPageRound,publicationPermit,pagePublicationBinding,appendPagePermit,pageAuthorityInstalled} from './research-page-authority.mjs';
import {recoveryHeadForRun,researchRecoveryWindow,researchRecoveryAccounting,recordResearchRecoveryOperation,appendResearchRecoveryGrant,assertResearchRecovery} from './research-recovery.mjs';
import {isRepositoryResearchPlan,isLayeredResearchPlan,operationBudget,continuationWindow,LAYERED_BUDGET_POLICY,researchSecondsWithin,RESEARCH_SECONDS_EPSILON} from './research-budget.mjs';
// Host authority for a disposable research client. Replies are observations;
// only a newly committed operation intent can grant one external dispatch.
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {digest,REPOSITORY} from './archive.mjs';
import {canonicalRequestDate,reportDate,requireThat,decodeBundle,requireReportEventKeyIntake} from './report-handoff.mjs';
import {selectDirectResearchArchiveInTransaction,directResearchArchiveRun,assertResearchArchive,decodeResearchArchive,pendingHostCompletion,validPublisherSource} from './research-archive.mjs';
import {DIRECT_EDITOR_CLOCK_VERSION,EDITOR_RECOVERY_ACTION,editorClockId,editorClockSettlement} from './editor-clock.mjs';
export const DIRECT_EDITOR_CLOCK_RUNTIME_VERSION=1;
export const DIRECT_EDITOR_RECOVERY_VERSION=1;
import {handoffScope,scopeDigest} from './handoff-state.mjs';
import {repositoryResearchInputs,repositoryResearchInputsHash,REPOSITORY_RESEARCH_INPUTS_VERSION,hostedEditorClockPlan} from './repository-research-inputs.mjs';
import {requiredCoverageValid} from './research-coverage.mjs';
import {archivedFollowup,followupPath,pdfFollowup,frozenPdfEvidenceAvailable,publicationFollowupsMatch} from './research-pdf-followup.mjs';
import {MIGRATION_TABLE,MIGRATION_SCHEMA,migrationAuditValid,migratedPdf,requiresEditionMigration} from './edition-audit-migration.mjs';
import {resumablePageMetadataValid} from './research-page-coverage.mjs';
import {completeEditionSnapshot,WHOLE_EDITION_FROM} from './page-delivery.mjs';
export {REPOSITORY_RESEARCH_INPUTS_VERSION};
export const LAYERED_RESEARCH_BUDGET_VERSION=1;
export const MODEL_CONTINUATION_VERSION=1;
export const SETTLED_RESEARCH_INPUT_VERSION=1;
export const CANCELLATION_PAGE_VERSION=1;
export const DIRECT_DISPATCH_VERSION=1;
export const DIRECT_SOURCE_DISPATCH_VERSION=1;
export const CANCELLATION_SETTLEMENT_VERSION=1;
export const ARCHIVE_FOLLOWUP_VERSION=1;
export const HOST_ARCHIVE_RECEIPT_VERSION=1;
export const HOST_ARCHIVE_UNKNOWN_POST_VERSION=1;
export const HOST_ARCHIVE_COMPLETION_INTENT_VERSION=1;

const HASH=/^[a-f0-9]{64}$/,SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const keyName=/^[a-zA-Z0-9_.-]{1,80}$/,LEASE_MS=15*60000;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join()===keys.split(',').sort().join();
const string=(v,re)=>typeof v==='string'&&re.test(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function refuse(code){throw Object.assign(Error(code),{researchControlCode:code});}
const need=(ok,code)=>{if(!ok)refuse(code);};
const publicationChecks=new WeakMap();
const checkedPermitDatabases=new WeakSet();
function checkOutstandingEditionPermits(db,pages){
 if(checkedPermitDatabases.has(db))return;
 const available=pages?` UNION ALL SELECT r.request_id,r.report_date,p.permit,p.request_id FROM research_page_rounds p
  JOIN research_control_runs r ON r.request_id=p.run_id WHERE r.report_date>=? AND p.permit IS NOT NULL`:'';
 const rows=db.prepare(`SELECT * FROM (SELECT request_id,report_date,permit,request_id AS publication_id
  FROM research_control_runs WHERE report_date>=? AND permit IS NOT NULL${available}) pending
  WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE id=pending.publication_id)`).all(...(pages?[WHOLE_EDITION_FROM,WHOLE_EDITION_FROM]:[WHOLE_EDITION_FROM]));
 for(const row of rows){
  const {bundle}=readPublicationBytes(db,row,JSON.parse(row.permit),{});
  const file=bundle.files.find(f=>f.path.endsWith('/report.json'));
  need(file&&bundle.request_id===row.publication_id&&completeEditionSnapshot(JSON.parse(Buffer.from(file.base64,'base64')),row.report_date),'outstanding_permit_requires_complete_edition');
 }
 checkedPermitDatabases.add(db);
}
// Validate the complete original transport, including decoded rasters, before
// committing an immutable permit. The witness stays inside this host process.
export async function preparePublicationCheck(db,bytes){
 const c=decodeResearchControl(bytes),witness={};let code=null;
 try{
  need(['permit','page_permit'].includes(c.action)&&string(c.args.archive_sha256,HASH)&&string(c.args.bundle_sha256,HASH),'permit_fields');
  const row=db.prepare('SELECT bytes FROM research_archives WHERE request_id=? AND hash=?').get(c.request_id,c.args.archive_sha256);
  need(row,'archive_not_stored');const archive=decodeResearchArchive(Buffer.from(row.bytes));
  const file=archive.files.find(f=>f.sha256===c.args.bundle_sha256);need(file,'publication_bytes_missing');
  await decodeBundle(file.data,{forPublication:true});
 }catch(error){code=error.researchControlCode??error.researchPublicationRejection??'publication_bundle_invalid';}
 publicationChecks.set(witness,{command_hash:digest(bytes),code});return witness;
}
export const RESEARCH_CONTROL_SCHEMA={
 research_control_policy:'CREATE TABLE research_control_policy(id INTEGER PRIMARY KEY CHECK(id=1),binding TEXT NOT NULL,evidence_reference TEXT NOT NULL)',
 research_control_runs:'CREATE TABLE research_control_runs(request_id TEXT PRIMARY KEY,report_date TEXT UNIQUE NOT NULL,plan BLOB NOT NULL,plan_hash TEXT NOT NULL,owner_id TEXT NOT NULL,epoch INTEGER NOT NULL,revision INTEGER NOT NULL,lease_until INTEGER NOT NULL,started_at INTEGER NOT NULL,charged_seconds REAL NOT NULL,inputs_hash TEXT,checkpoint_hash TEXT,permit TEXT)',
 research_control_ops:'CREATE TABLE research_control_ops(operation_id TEXT PRIMARY KEY,request_id TEXT NOT NULL,kind TEXT NOT NULL,operation_key TEXT NOT NULL,input_hash TEXT NOT NULL,input TEXT NOT NULL,owner_id TEXT NOT NULL,epoch INTEGER NOT NULL,reserved_seconds INTEGER NOT NULL,phase TEXT NOT NULL,elapsed_seconds REAL,result_archive TEXT,result_file TEXT,native_result TEXT)',
 research_control_commands:'CREATE TABLE research_control_commands(command_id TEXT PRIMARY KEY,request_id TEXT NOT NULL,hash TEXT NOT NULL,bytes BLOB NOT NULL,result TEXT NOT NULL)',
 research_control_submissions:'CREATE TABLE research_control_submissions(source_ts TEXT PRIMARY KEY,permit_id TEXT NOT NULL)',
 research_control_events:"CREATE TABLE research_control_events(source_ts TEXT PRIMARY KEY,command_id TEXT NOT NULL,hash TEXT NOT NULL,bytes BLOB NOT NULL,phase TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,reply_text TEXT,reply_ts TEXT,diagnostic TEXT)"
};
export function validateResearchControlConfig(c){
 const legacy=exact(c,'generation,activation_ts,first_report_date');
 requireThat((legacy||exact(c,'generation,activation_ts,first_report_date,protocol')&&c.protocol==='repository_inputs_v1')&&string(c.generation,UUID)&&string(c.activation_ts,/^\d{10}\.\d{6}$/)&&reportDate(c.first_report_date),'Explicit repository-input authority activation required');return c;
}
function policy(c){
 validateResearchControlConfig(c.research_control);
 requireThat(c.research_archive&&c.research_control.activation_ts>=c.research_archive.activation_ts&&c.research_control.first_report_date>=c.research_archive.first_report_date,'Research authority requires original archive policy');
 const {generation,activation_ts,first_report_date,protocol}=c.research_control;
 return JSON.stringify({generation,activation_ts,first_report_date,protocol,archive_generation:c.research_archive.generation,publisher_scope_sha256:scopeDigest(handoffScope(c))});
}
export function assertResearchControl(db,c){
 const rows=db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name LIKE 'research_control_%'").all();
 if(!c.research_control){requireThat(!rows.length,'Installed research authority cannot be removed');return false;}
 assertResearchArchive(db,c);assertResearchRecovery(db);const pages=pageAuthorityInstalled(db),binding=policy(c);
 const parts=rows.some(r=>r.name==='research_control_report_parts');
 const fenced=assertArchiveRecoveryFence(db),schema={...RESEARCH_CONTROL_SCHEMA,...(parts?{research_control_report_parts:REPORT_PART_SCHEMA}:{}),...(fenced?{research_control_archive_recovery:ARCHIVE_RECOVERY_SCHEMA}:{})};
 if(rows.some(r=>r.name===MIGRATION_TABLE))schema[MIGRATION_TABLE]=MIGRATION_SCHEMA;
 requireThat(rows.length===Object.keys(schema).length&&rows.every(r=>r.sql===schema[r.name]),'Original research authority schema required');
 const installed=db.prepare('SELECT * FROM research_control_policy').all();requireThat(installed.length===1&&installed[0].id===1&&installed[0].binding===binding,'Original research authority binding required');
 checkOutstandingEditionPermits(db,pages);return true;
}
// Activate only from the locked, post-deployment administration entry point.
export function installReportParts(db,c){
 requireThat(assertResearchControl(db,c),'Installed research authority required');
 if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_control_report_parts'").get())return false;
 requireThat(!db.prepare("SELECT 1 FROM research_control_ops WHERE kind='native' AND json_type(input,'$.part') IS NOT NULL LIMIT 1").get(),'Missing original report part store');
 db.exec(REPORT_PART_SCHEMA);return true;
}
export function installResearchControl(db,c,reference){
 assertResearchArchive(db,c);assertResearchRecovery(db);pageAuthorityInstalled(db);const binding=policy(c);
 requireThat(c.research_control.protocol==='repository_inputs_v1','New authority requires repository-input protocol');
 requireThat(typeof reference==='string'&&reference.length>0&&reference.length<=512&&!db.prepare("SELECT 1 FROM sqlite_master WHERE name LIKE 'research_control_%'").get(),'Explicit first authority installation required');
 const first=c.research_control.first_report_date;
 requireThat(!db.prepare('SELECT 1 FROM slack_staged_bundles WHERE report_date>=?').get(first)&&!db.prepare("SELECT 1 FROM jobs WHERE substr(json_extract(detail,'$.proof.edition'),1,10)>=? OR id>=? AND id GLOB 'morning-????????-r1'").get(first,'morning-'+first.replaceAll('-','')+'-r1'),'Authority activation must preserve existing publication dates');
 db.exec('BEGIN IMMEDIATE');try{
  for(const sql of Object.values(RESEARCH_CONTROL_SCHEMA))db.exec(sql);
  db.prepare('INSERT INTO research_control_policy VALUES(1,?,?)').run(binding,reference);db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
// Offline under the original Publisher lock. Runtime/CD never migrate a ledger.
export function migrateResearchControl(db,c,reference){
 requireThat(c.research_control?.protocol==='repository_inputs_v1'&&typeof reference==='string'&&reference.length>0&&reference.length<=512,'Explicit authority migration reference required');
 const {protocol,...original}=c.research_control,previous={...c,research_control:original};
 db.exec('BEGIN IMMEDIATE');try{
  assertResearchControl(db,previous);
  requireThat(!db.prepare("SELECT 1 FROM slack_staged_bundles WHERE phase!='admitted'").get(),'Reconcile original staged bundles before authority migration');
  requireThat(!db.prepare("SELECT 1 FROM slack_submission_events WHERE phase!='done' AND NOT coalesce(phase='fenced' AND json_extract(diagnostic,'$.stage')='research_publication' AND json_extract(diagnostic,'$.outcome')='rejected',0)").get(),'Reconcile original submission events before authority migration');
  const prior=db.prepare('SELECT evidence_reference FROM research_control_policy WHERE id=1').get();
  const evidence=JSON.stringify({original_evidence_reference:prior.evidence_reference,migration_reference:reference,protocol});
  db.prepare('UPDATE research_control_policy SET binding=?,evidence_reference=? WHERE id=1').run(policy(c),evidence);
  assertResearchControl(db,c);db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
export function decodeResearchControl(bytes){
 need(Buffer.isBuffer(bytes)&&bytes.length>0&&'!ai-research control v2 '.length+bytes.toString('base64').length<=5000,'control_wire_limit_split_reservations_or_reduce_plan');
 let c;try{c=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));}catch{refuse('control_json');}
 need(exact(c,'schema_version,command_id,request_id,action,owner_id,epoch,expected_revision,args')&&c.schema_version==='research_control_v2'&&string(c.command_id,UUID)&&typeof c.request_id==='string'&&/^morning-\d{8}-r1$/.test(c.request_id)&&['claim','renew','inputs','checkpoint','reserve',EDITOR_RECOVERY_ACTION,'resume','settle','permit','page_begin','page_permit','recovery_grant','status','status_part','upload_status','receipt','archive_recovery_status','archive_recovery_begin','archive_recovery_chunk','archive_recovery_commit'].includes(c.action)&&integer(c.epoch,0,1000000)&&integer(c.expected_revision,0,10000000)&&c.args&&typeof c.args==='object'&&!Array.isArray(c.args),'control_identity');
 canonicalRequestDate(c.request_id);
 need(['status','status_part','upload_status','receipt','archive_recovery_status'].includes(c.action)?c.owner_id===null:string(c.owner_id,UUID),'control_owner');return c;
}
export function decodeResearchPlan(encoded,id){
 need(typeof encoded==='string'&&encoded.length<=10000,'plan_size');const bytes=Buffer.from(encoded,'base64');need(bytes.toString('base64')===encoded,'plan_encoding');
 let p;try{p=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));}catch{refuse('plan_json');}
 need(exact(p,'schema_version,request_id,report_date,prompt_commit_sha,reports_commit_sha,files,model_stages,limits')&&isRepositoryResearchPlan(p)&&p.request_id===id&&p.report_date===canonicalRequestDate(id)&&string(p.prompt_commit_sha,SHA)&&string(p.reports_commit_sha,SHA),'plan_identity');
 if(isLayeredResearchPlan(p)){
  need(exact(p.limits,'max_attempts_per_source,max_attempts_per_model,source_attempt_timeout_seconds,model_stage_timeout_seconds,total_budget_seconds')&&integer(p.limits.max_attempts_per_source,1,2)&&integer(p.limits.max_attempts_per_model,1,2)&&integer(p.limits.source_attempt_timeout_seconds,1,180)&&integer(p.limits.total_budget_seconds,1,3600)&&integer(p.limits.model_stage_timeout_seconds,1,p.limits.total_budget_seconds),'plan_limits');
 }else{
 need(exact(p.limits,'max_attempts_per_source,max_attempts_per_model,operation_timeout_seconds,total_budget_seconds')&&integer(p.limits.max_attempts_per_source,1,2)&&p.limits.max_attempts_per_model===1&&integer(p.limits.operation_timeout_seconds,1,180)&&integer(p.limits.total_budget_seconds,1,3600),'plan_limits');
 }
 need(p.files&&typeof p.files==='object'&&!Array.isArray(p.files)&&Object.keys(p.files).length>0&&Object.keys(p.files).length<=32&&Object.entries(p.files).every(([name,hash])=>name.length<=200&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_.-]+)*$/.test(name)&&name.split('/').every(x=>x!=='.'&&x!=='..')&&string(hash,HASH)),'plan_files');
 need(Array.isArray(p.model_stages)&&p.model_stages.length>0&&p.model_stages.length<=12&&new Set(p.model_stages).size===p.model_stages.length&&p.model_stages.every(x=>string(x,keyName)),'plan_model_stages');
 try{repositoryResearchInputs(p);}catch{refuse('plan_repository_inputs');}
 return {bytes,value:p};
}
function archive(db,id,hash){
 need(string(hash,HASH),'archive_hash');const row=db.prepare('SELECT manifest FROM research_archives WHERE request_id=? AND hash=?').get(id,hash);need(row,'archive_not_stored');return JSON.parse(row.manifest);
}
function readPublicationBytes(db,run,args,cache){
 const decoded=commandArchive(db,run.request_id,args.archive_sha256,cache);
 need(decoded,'archive_not_stored');const {files}=decoded;
 const read=hash=>{const file=files.find(f=>f.sha256===hash);need(file,'publication_bytes_missing');try{return JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(file.data));}catch{refuse('publication_json');}};
 const bundle=read(args.bundle_sha256),audit=read(args.audit_sha256);
 need(audit&&typeof audit==='object'&&!Array.isArray(audit),'publication_audit_blocked');
 const metadata=audit.evidence_metadata_sha256?read(audit.evidence_metadata_sha256):null;
 cache.archive=null;cache.archiveKey=null;
 return {bundle,audit,metadata};
}
function modelContinuationPublicationBound(db,run,args,metadata,cache,page){
 const operations=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='model'").all(run.request_id);
 const current=new Map(operations.filter(op=>JSON.parse(op.input)?.continuation_archive_sha256).map(op=>[op.operation_id,op]));
 const hasProof=Array.isArray(metadata?.model_calls)&&metadata.model_calls.some(call=>Array.isArray(call?.attempt_records)&&call.attempt_records.some(attempt=>attempt?.prepublication_continuation_sha256!==undefined));
 if(!current.size&&!hasProof)return;
 need(Array.isArray(metadata?.model_calls)&&metadata.model_calls.every(call=>call&&typeof call.stage==='string'&&Array.isArray(call.attempt_records)&&call.attempt_records.every(attempt=>attempt&&typeof attempt==='object'&&!Array.isArray(attempt))),'publication_model_continuation_binding');
 const revision=page?currentPageRound(db,run.request_id)?.revision:1;
 need(integer(revision,1,Number.MAX_SAFE_INTEGER)&&metadata.model_calls.every(call=>call.attempt_records.every(attempt=>attempt.page_round===undefined||integer(attempt.page_round?.revision,1,revision))),'publication_model_continuation_binding');
 const seen=new Set(),files=commandArchive(db,run.request_id,args.archive_sha256,cache)?.byHash;
 const initial=attempt=>attempt.page_round===undefined||attempt.page_round?.revision===1;
 const matches=(attempt,op)=>attempt.input_sha256===op.input_hash&&attempt.result_sha256===op.result_file&&attempt.reserved_seconds===op.reserved_seconds&&attempt.elapsed_seconds===op.elapsed_seconds;
 for(const call of metadata.model_calls)for(const attempt of call.attempt_records){
  if(attempt.prepublication_continuation_sha256===undefined)continue;
  need(string(attempt.prepublication_continuation_sha256,HASH),'publication_model_continuation_binding');
  let proof;try{proof=JSON.parse(files?.get(attempt.prepublication_continuation_sha256)?.data);}catch{}
  const op=current.get(proof?.operation_id),input=op?JSON.parse(op.input):null;
  need(proof?.schema_version==='model_prepublication_continuation_evidence_v1'&&initial(attempt)&&op&&!seen.has(op.operation_id)&&op.phase==='acknowledged'&&op.request_id===run.request_id&&op.operation_key===call.stage&&matches(attempt,op)&&attempt.checkpoint_sha256===input.checkpoint_file_sha256,'publication_model_continuation_binding');
  const prior=operations.find(item=>item.operation_id===input.previous_operation_id);
  need(prior&&prior.phase==='acknowledged'&&prior.operation_key===call.stage&&prior.result_archive===input.checkpoint_archive_sha256&&prior.result_file===input.checkpoint_file_sha256&&call.attempt_records.filter(item=>matches(item,prior)).length===1,'publication_model_continuation_binding');
  seen.add(op.operation_id);
 }
 need(seen.size===current.size,'publication_model_continuation_binding');
 // Only the initial-round feature and its output dependencies are in this contract.
 // Later page keys and runs without continuation retain their existing rules.
 const keys=new Set([...current.values()].map(op=>op.operation_key));
 if(keys.has('research')||keys.has('editor')){keys.add('research');keys.add('editor');}
 for(const key of keys){
  const actual=operations.filter(op=>op.operation_key===key),retained=metadata.model_calls.filter(call=>call.stage===key).flatMap(call=>call.attempt_records.filter(initial));
  need(actual.length===retained.length&&actual.every(op=>op.phase==='acknowledged'&&retained.filter(attempt=>matches(attempt,op)&&(!JSON.parse(op.input)?.previous_operation_id||attempt.checkpoint_sha256===JSON.parse(op.input).checkpoint_file_sha256)).length===1),'publication_model_continuation_binding');
 }
}
export function verifyPublicationTimingSubtotals(db,run,audit,metadata,cache,page){
 const sources=(metadata?.sources??[]).filter(source=>typeof source.elapsed_seconds==='number'&&
  source.attempt_records?.some(attempt=>attempt.elapsed_seconds===null));
 const proof=audit.retained_timing_compatibility, code='publication_retained_timing_binding';
 if(!sources.length){need(proof===undefined,code);return;}
 need(!page&&directResearchArchiveRun(db,run.request_id)&&
  proof?.schema_version==='settled_timing_subtotal_v1'&&Array.isArray(proof.sources)&&proof.sources.length===sources.length&&
  Array.isArray(metadata.model_calls)&&metadata.model_calls.every(call=>call&&Array.isArray(call.attempt_records)),code);
 const ops=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND phase='acknowledged'").all(run.request_id);
 const research=ops.find(op=>op.kind==='model'&&op.operation_key==='research'&&
  op.result_archive===proof.research_archive_sha256&&op.result_file===proof.research_result_sha256);
 const publishedResearch=metadata.model_calls?.find(call=>call.stage==='research')?.attempt_records?.at(-1);
 need(research&&publishedResearch?.result_sha256===research.result_file&&
  publishedResearch.input_sha256===research.input_hash&&publishedResearch.elapsed_seconds===research.elapsed_seconds&&
  classifiedResult(db,run,research,cache)?.outcome==='success',code);
 const files=commandArchive(db,run.request_id,research.result_archive,cache).byHash;
 let result,findings;
 try{
  result=JSON.parse(files.get(research.result_file).data);
  findings=JSON.parse(files.get(proof.findings_sha256).data);
 }catch{refuse(code);}
 need(result.output_sha256===proof.findings_sha256&&Array.isArray(findings?.sources),code);
 for(const source of sources){
  const current=proof.sources.filter(item=>item?.source_id===source.id);
  need(current.length===1&&findings.sources.filter(original=>isDeepStrictEqual(original,source)).length===1,code);
  const subtotal=current[0], missing=source.attempt_records.filter(attempt=>attempt.elapsed_seconds===null);
  need(subtotal.total_elapsed_seconds===null&&subtotal.measured_subtotal_seconds===source.elapsed_seconds&&
   Array.isArray(subtotal.retained_reservations)&&subtotal.retained_reservations.length===missing.length,code);
  const input=researchSourceIdentity({method:'GET',url:source.url}).hash;
  for(const attempt of missing){
   const matches=subtotal.retained_reservations.filter(item=>item?.operation_id===attempt.operation_id);
   const op=ops.find(item=>item.operation_id===attempt.operation_id);
   need(matches.length===1&&op?.kind==='source'&&op.input_hash===input&&attempt.status==='not_dispatched'&&
    op.elapsed_seconds===null&&op.reserved_seconds>0&&op.reserved_seconds===attempt.reserved_seconds&&
    matches[0].reserved_seconds===op.reserved_seconds&&matches[0].archive_sha256===op.result_archive&&
    matches[0].result_sha256===op.result_file&&attempt.not_dispatched_evidence_sha256===op.result_file&&
    classifiedResult(db,run,op,cache)?.outcome==='not_dispatched',code);
  }
  const measured=source.attempt_records.filter(attempt=>attempt.elapsed_seconds!==null);
  const accounted=ops.filter(op=>op.kind==='source'&&op.input_hash===input&&op.elapsed_seconds!==null);
  const actualSubtotal=accounted.reduce((seconds,op)=>seconds+op.elapsed_seconds,0);
  need(measured.length>0&&measured.length===accounted.length&&
   Math.abs(subtotal.measured_subtotal_seconds-actualSubtotal)<=RESEARCH_SECONDS_EPSILON&&measured.every(attempt=>{
   const outcome=attempt.status==='ok'?'success':['failed','timeout'].includes(attempt.status)?'failed':null;
   const index=accounted.findIndex(op=>outcome&&op.elapsed_seconds===attempt.elapsed_seconds&&
    op.reserved_seconds===attempt.reserved_seconds&&classifiedResult(db,run,op,cache)?.outcome===outcome);
   if(index<0)return false;
   accounted.splice(index,1);return true;
  }),code);
 }
}
export const DIRECT_EDITOR_STATUS_CORRECTION_VERSION=1;
// The release carries the independently reviewed approval for this edition.
const APPROVED_STATUS_CORRECTION_SHA256='92a13727174876319195e1dead2076bcec47af1993fc5c2d598901a0a5fb1164';

function editorStatusCorrection(approval, originalBundle, correctedBundle, binding){
 const code='publication_status_correction_binding';
 const {requestId,reviewer,resultSha,originalSha,bundleSha,draftSha,finished}=binding;
 need(exact(approval,'type,request_id,result_sha256,original_bundle_sha256,bundle_sha256,draft_sha256,event_key,decision,reviewer,signed_at')&&
  approval.type==='editor_status_correction_v1'&&approval.decision==='facts_approved'&&
  approval.request_id===requestId&&approval.reviewer===reviewer&&typeof reviewer==='string'&&
  approval.result_sha256===resultSha&&approval.original_bundle_sha256===originalSha&&
  approval.bundle_sha256===bundleSha&&approval.draft_sha256===draftSha&&
  researchMicros(approval.signed_at)!==null&&researchMicros(approval.signed_at)>=finished,code);
 const {files:oldFiles,...oldHeader}=originalBundle;
 const {files:newFiles,...newHeader}=correctedBundle;
 need(isDeepStrictEqual(oldHeader,newHeader)&&Array.isArray(oldFiles)&&Array.isArray(newFiles),code);
 const before=new Map(oldFiles.map(f=>[f.path,f])),after=new Map(newFiles.map(f=>[f.path,f]));
 need(before.size===oldFiles.length&&after.size===newFiles.length&&before.size===after.size&&
  [...before.keys()].every(path=>after.has(path)),code);
 const reportPath=[...before.keys()].find(path=>path.endsWith('/report.json'));
 const decode=(file)=>{
  need(file&&typeof file.base64==='string',code);
  const bytes=Buffer.from(file.base64,'base64');
  need(bytes.toString('base64')===file.base64&&digest(bytes)===file.sha256,code);
  return bytes;
 };
 let oldReport,newReport;
 try{
  oldReport=JSON.parse(decode(before.get(reportPath)));
  newReport=JSON.parse(decode(after.get(reportPath)));
 }catch{refuse(code);}
 need(after.get(reportPath).sha256===draftSha,code);
 const oldEntries=oldReport.entries.filter(e=>e.event_key===approval.event_key);
 const newEntries=newReport.entries.filter(e=>e.event_key===approval.event_key);
 need(oldEntries.length===1&&newEntries.length===1,code);
 const [entry]=oldEntries,[amended]=newEntries;
 const urls=amended.source_urls;
 need(Array.isArray(urls)&&urls.length>0&&urls.length<entry.source_urls.length&&
  isDeepStrictEqual(urls,entry.source_urls.filter(url=>urls.includes(url))),code);
 const article=oldReport.articles.find(a=>a.id===entry.article_id);
 need(article,code);
 const articlePath=reportPath.slice(0,-'report.json'.length)+'articles/'+article.id+'.md';
 article.sha256=digest(decode(after.get(articlePath)));
 entry.source_urls=urls;
 need(isDeepStrictEqual(oldReport,newReport)&&before.has(articlePath)&&
  isDeepStrictEqual([...before.keys()].filter(path=>!isDeepStrictEqual(before.get(path),after.get(path))).sort(),
   [reportPath,articlePath].sort()),code);
}

function requireEditorPublication(db,run,args,bundle,audit,cache){
 const proof=audit.editor_publication;
 const correctionHash=proof?.correction_sha256;
 const correctedBundle=bundle;
 let correction;
 if(correctionHash!==undefined){
  need(correctionHash===APPROVED_STATUS_CORRECTION_SHA256,'publication_status_correction_not_approved');
  const file=commandArchive(db,run.request_id,args.archive_sha256,cache)?.byHash.get(correctionHash);
  need(string(correctionHash,HASH)&&file,'publication_status_correction_binding');
  try{correction=JSON.parse(file.data);}catch{refuse('publication_status_correction_binding');}
  need(correction&&typeof correction==='object','publication_status_correction_binding');
 }
 const originalSha=correction?correction.original_bundle_sha256:args.bundle_sha256;
 const op=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='model' AND operation_key='editor' ORDER BY rowid DESC LIMIT 1").get(run.request_id);
 const code='publication_editor_signoff_binding';
 need(op?.phase==='acknowledged'&&op.elapsed_seconds!==null&&exact(proof,correction?'result_sha256,bundle_sha256,signoff_sha256,correction_sha256':'result_sha256,bundle_sha256,signoff_sha256')&&
  proof.result_sha256===op.result_file&&proof.bundle_sha256===args.bundle_sha256&&string(proof.signoff_sha256,HASH),code);
 const stored=commandArchive(db,run.request_id,op.result_archive,cache);
 const prefix='editor/'+op.operation_id+'/';
 const member=(path)=>stored?.files.find(f=>f.path===prefix+path);
 const original=member('ai-brief-bundle.json'),stage=member('stage-result.json'),signoff=member('checks/independent-fact-review.json');
 const request=member('editor-review-request.json'),draft=member('draft.json');
 need(original?.sha256===originalSha&&stage?.sha256===op.result_file&&signoff?.sha256===proof.signoff_sha256&&request&&draft,code);
 let result,signed,review;
 try{result=JSON.parse(stage.data);signed=JSON.parse(signoff.data);review=JSON.parse(request.data);
  if(correction)bundle=JSON.parse(original.data);
 }catch{refuse(code);}
 const grantId=result?.grant_command_id;
 need(string(grantId,UUID)&&consumedDirectWork(db,run,op,result),code);
 const grant=researchCommandReceipt(db,run.request_id,grantId).original_result?.run;
 const signedGrant=signed?.editor_grant;
 need(grant?.epoch===op.epoch&&result.epoch===grant.epoch&&Number.isSafeInteger(grant.revision)&&
  result.revision===grant.revision&&signedGrant?.epoch===grant.epoch&&signedGrant.grant_revision===grant.revision&&
  signedGrant.grant_command_id===grantId&&signedGrant.input_sha256===op.input_hash,code);
 const started=researchMicros(result?.started_at),approved=researchMicros(signed?.signed_at),finished=researchMicros(result?.finished_at);
 need(started!==null&&approved!==null&&finished!==null&&started<=approved&&approved<=finished,code);
 editorClockSettlement(db,run.request_id,op,result,stored);
 const exactCandidate=signed?.exact_candidate;
 const binds=(descriptor,actual)=>descriptor?.sha256===actual.sha256&&descriptor?.bytes===actual.data.length;
 const attestation=result?.independent_fact_check;
 const draftMember=bundle.files.find(file=>file.path.endsWith('/report.json'));
 need(result?.stage==='editor'&&['ok','success'].includes(result.stage_status)&&result.request_id===run.request_id&&
  result.operation_id===op.operation_id&&result.input_sha256===op.input_hash&&result.bundle_sha256===originalSha&&
  result.elapsed_seconds===op.elapsed_seconds&&result.reserved_seconds===op.reserved_seconds&&
  result.dispatch_started===true&&draftMember?.sha256===draft.sha256&&result.draft_sha256===draft.sha256&&
  result.output_sha256===draft.sha256&&(correction||audit.inputs?.draft_sha256===draft.sha256)&&binds(attestation,signoff)&&
  signed?.type==='in_stage_independent_fact_check'&&signed.decision==='facts_approved'&&signed.request_id===run.request_id&&
  signed.editor_operation_id===op.operation_id&&binds(exactCandidate?.['ai-brief-bundle.json'],original)&&
  binds(exactCandidate?.['editor-review-request.json'],request)&&binds(exactCandidate?.['draft.json'],draft)&&
  review?.stage==='editor'&&review.review_type===signed.type&&review.request_id===run.request_id&&
  review.operation_id===op.operation_id&&binds(review.bundle,original)&&binds(review.draft,draft),code);
 for(const members of [signed.publication_members,review.files]){
  need(Array.isArray(members)&&members.length===bundle.files.length&&
   members.every(f=>f&&typeof f.publication_path==='string'),code);
  const sizes=new Map(members.map(f=>[f.publication_path,f]));
  need(sizes.size===bundle.files.length&&bundle.files.every(f=>{
   const item=sizes.get(f.path),bytes=Buffer.from(f.base64,'base64');
   return item?.sha256===f.sha256&&item.bytes===bytes.length&&digest(bytes)===item.sha256;
  }),code);
 }
 if(correction){
  editorStatusCorrection(correction,bundle,correctedBundle,{
   requestId:run.request_id,reviewer:review.independent_role,resultSha:op.result_file,
   originalSha,bundleSha:args.bundle_sha256,draftSha:audit.inputs?.draft_sha256,finished,
  });
 }
 return correctionHash;
}

function publicationEvidence(db,run,plan,args,now,cache,page=false){
 const {bundle,audit,metadata}=readPublicationBytes(db,run,args,cache);
 const pageBinding=page?pagePublicationBinding(db,run,bundle):null;
 // The plan pins research history; the archived bundle separately pins the
 // publication base. Its immutable permit binds these bytes, while proposal
 // and merge still require the exact live main and validate the report change.
 need(exact(bundle,'schema_version,request_id,repository,expected_base_sha,prompt_commit_sha,files')&&bundle.schema_version==='1.0'&&bundle.repository===REPOSITORY&&bundle.request_id===(page?args.publication_request_id:run.request_id)&&string(bundle.expected_base_sha,SHA)&&bundle.prompt_commit_sha===plan.prompt_commit_sha,'publication_plan_binding');
 // This is the existing trusted researcher's declaration, not a replacement
 // fact-checking engine. Keep its original bytes and explicit selected binding.
 need(audit&&audit.date===run.report_date&&audit.audit_valid===true&&Array.isArray(audit.blockers)&&audit.blockers.length===0&&['ready','partial','zero_items'].includes(audit.readiness),'publication_audit_blocked');
 const correctionHash=!page&&directResearchArchiveRun(db,run.request_id)
  ?requireEditorPublication(db,run,args,bundle,audit,cache):undefined;
 const correction=correctionHash?{editor_status_correction_sha256:correctionHash}:{};
 need(migrationAuditValid(db,run,audit),'publication_edition_migration_binding');
 const budget=effectiveResearchBudget(db,run,plan,now,cache);
 const coveragePlan=budget?{...plan,schema_version:'research_plan_v4',limits:budget.limits}:plan;
 need(requiredCoverageValid(audit,coveragePlan,bundle,pageBinding?.previous,metadata),'publication_coverage_contract');
 // Derive continuation requirements from authenticated report bytes, not an
 // optional audit declaration: omitting page_scope must not bypass this gate.
 const reportFiles=bundle.files.filter(f=>f.path.endsWith('/report.json'));
 let publicationReport;try{publicationReport=JSON.parse(Buffer.from(reportFiles[0].base64,'base64'));}catch{refuse('publication_json');}
 need(completeEditionSnapshot(publicationReport,run.report_date),'publication_requires_six_complete_topics');
 try{requireReportEventKeyIntake(publicationReport);}catch(error){
  if(error.researchPublicationRejection)refuse(error.researchPublicationRejection);
  throw error;
 }
 if(publicationReport.schema_version==='1.2'){
  need(pageAuthorityInstalled(db),'publication_page_authority_required');
  const prefix=`reports/${run.report_date}/`;
  need(bundle.files.every(f=>typeof f.path==='string'&&f.path.startsWith(prefix)&&!/^r[1-9]\d*\//.test(f.path.slice(prefix.length))),'publication_page_layout_required');
 }
 if(page||publicationReport.page_delivery?.pending?.length){
  need(budget&&pageAuthorityInstalled(db),'publication_page_recovery_required');
  need(audit.page_scope&&resumablePageMetadataValid(audit,metadata),'publication_page_metadata_required');
 }
 if(budget){
  need(audit.budget_policy===LAYERED_BUDGET_POLICY,'publication_budget_policy');
  // Every research intent must have an authenticated known outcome before release.
  need(budget.operations.filter(op=>op.kind!=='native').every(op=>{const result=classifiedResult(db,run,op,cache);return result&&(op.kind!=='model'||!JSON.parse(op.input)?.continuation_archive_sha256||op.elapsed_seconds!==null);}),'publication_research_result_unknown');
  const followups=budget.operations.filter(op=>op.kind==='source').map(op=>classifiedResult(db,run,op,cache)?.archive_followup).filter(Boolean);
  need(publicationFollowupsMatch(metadata,bundle,followups,audit.archive_followups),'publication_archive_followup_binding');
  need(researchSecondsWithin(budget.accounting.success_seconds+budget.accounting.reserved_seconds,budget.limits.total_budget_seconds),'publication_success_budget');
  const modelSeconds=new Map();
  for(const op of budget.operations.filter(op=>op.kind!=='native')){
   if(classifiedResult(db,run,op,cache)?.outcome==='success'&&op.elapsed_seconds!==null){
    need(researchSecondsWithin(op.elapsed_seconds,operationBudget(coveragePlan,op.kind)),'publication_operation_budget');
   }
   if(op.kind==='model'&&(op.elapsed_seconds===null||classifiedResult(db,run,op,cache)?.outcome!=='failed'))modelSeconds.set(op.operation_key,(modelSeconds.get(op.operation_key)??0)+(op.elapsed_seconds??op.reserved_seconds));
  }
  for(const seconds of modelSeconds.values())need(researchSecondsWithin(seconds,budget.limits.model_stage_timeout_seconds),'publication_model_stage_budget');
  for(const [key,count] of Object.entries(budget.accounting.successful_attempts)){
   const [kind]=JSON.parse(key);need(count<=(kind==='source'?budget.limits.max_attempts_per_source:budget.limits.max_attempts_per_model),'publication_attempt_budget');
  }
  const actual=budget.accounting,summary=audit.budget_accounting;
  const equalSeconds=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=RESEARCH_SECONDS_EPSILON;
  need(summary&&equalSeconds(summary.successful_seconds,actual.success_seconds)&&equalSeconds(summary.failed_seconds,actual.failed_seconds)&&equalSeconds(summary.reserved_unknown_seconds,actual.reserved_seconds)&&equalSeconds(summary.charged_seconds,actual.success_seconds+actual.reserved_seconds),'publication_budget_accounting');
  for(const kind of ['source','model']){
   const count=(map)=>Object.entries(map).filter(([key])=>JSON.parse(key)[0]===kind).reduce((n,[,value])=>n+value,0);
   need(summary.successful_attempts?.[kind]===count(actual.successful_attempts)&&summary.failed_attempts?.[kind]===count(actual.failed_attempts)&&summary.unknown_attempts?.[kind]===count(actual.unknown_attempts),'publication_budget_attempts');
  }
 }
 modelContinuationPublicationBound(db,run,args,metadata,cache,page);
 // Legacy non-layered schema 1.3 does not carry audit metadata; preserve its existing contract.
 if(!budget&&metadata===null)return {...pageBinding,...correction};
 const cancelled=new Map(db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='source'").all(run.request_id).filter(op=>classifiedResult(db,run,op,cache)?.outcome==='not_dispatched').map(op=>[op.operation_id,op]));
 const retained=new Set();
 if(metadata!==null){
  need(Array.isArray(metadata.sources)&&metadata.sources.every(source=>source&&typeof source==='object'&&!Array.isArray(source)&&(source.attempt_records===undefined||Array.isArray(source.attempt_records)&&source.attempt_records.every(attempt=>attempt&&typeof attempt==='object'&&!Array.isArray(attempt)))),'publication_cancellation_metadata');
  for(const source of metadata.sources)for(const attempt of source.attempt_records??[]){
   if(attempt.status!=='not_dispatched')continue;
   const op=cancelled.get(attempt.operation_id);let identity=null;
   try{identity=researchSourceIdentity({method:'GET',url:source.url}).hash;}catch{}
   need(op&&!retained.has(op.operation_id)&&identity===op.input_hash&&attempt.not_dispatched_evidence_sha256===op.result_file,'publication_cancellation_binding');
   retained.add(op.operation_id);
  }
 }
 need(retained.size===cancelled.size,'publication_cancellation_binding');
 verifyPublicationTimingSubtotals(db,run,audit,metadata,cache,page);
 return {...pageBinding,...correction,...(retained.size?{cancellation_page_version:CANCELLATION_PAGE_VERSION}:{})};
}
export function researchSourceIdentity(input){
 need(exact(input,'method,url')&&input.method==='GET'&&typeof input.url==='string'&&input.url.length<=2000,'source_identity');
 let url;try{url=new URL(input.url);}catch{refuse('source_url');}
 need(['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&!url.hash,'source_url');
 url.searchParams.sort();const value={method:'GET',url:url.href};return {value,hash:digest(Buffer.from(JSON.stringify(value)))};
}
export function permittedReportBytes(db,runId,permit){
 const archive=commandArchive(db,runId,permit.archive_sha256,commandCache());
 const file=archive?.byHash.get(permit.bundle_sha256);
 need(file,'publication_bytes_missing');return file.data;
}
export function permittedDirectReportBytes(db,runId,permit){
 need(string(permit?.archive_sha256,HASH)&&string(permit.bundle_sha256,HASH)&&string(permit.audit_sha256,HASH),
  'publication_editor_settlement_binding');
 const run=db.prepare('SELECT * FROM research_control_runs WHERE request_id=?').get(runId);
 const cache=commandCache({publicationReadback:true});
 const {bundle,audit}=readPublicationBytes(db,run,permit,cache);
 need(Array.isArray(bundle?.files)&&bundle.files.every(file=>typeof file?.path==='string'&&
  string(file.sha256,HASH)&&typeof file.base64==='string'),'publication_editor_signoff_binding');
 need(requireEditorPublication(db,run,permit,bundle,audit,cache)===permit.editor_status_correction_sha256,
  'publication_status_correction_binding');
 return permittedReportBytes(db,runId,permit);
}
export function requireDirectInitialPublication(db,job){
 const row=db.prepare('SELECT permit FROM research_control_runs WHERE request_id=?').get(job.id);
 let permit;
 try{permit=row?.permit?JSON.parse(row.permit):null;}
 catch{refuse('publication_editor_settlement_binding');}
 need(permit&&permit.permit_id===job.detail.permit_id&&permit.bundle_sha256===job.hash&&
  validPublisherSource(db,job,job.detail)&&permittedDirectReportBytes(db,job.id,permit).equals(job.bytes),
  'publication_editor_settlement_binding');
}
function nativeScope(db,run,input){
 need(!directResearchArchiveRun(db,run.request_id),'archive_transport_mismatch');
 if(input.permit_id!==null){
  const permit=publicationPermit(db,run,input.permit_id);
  need(permit&&input.permit_id===permit.permit_id&&input.archive_sha256===permit.archive_sha256,'native_permit_binding');
  const base='permit:'+permit.permit_id;
  if(input.part!==undefined){
   need(isReportPart(input.part)&&input.step!=='submit','native_report_part');
   const original=permittedReportBytes(db,run.request_id,permit);
   need(original.length>REPORT_SPLIT_THRESHOLD,'native_report_part_binding');
   const expected=reportParts(original)[input.part];
   need(expected&&expected.sha256===input.sha256&&expected.bytes===input.bytes,'native_report_part_binding');
   const root=db.prepare('SELECT input FROM research_control_ops WHERE request_id=? AND operation_key=?').get(run.request_id,base+':ticket');
   need(!root||JSON.parse(root.input).part===0,'native_original_report_transport');
   need(db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_control_report_parts'").get(),'report_part_activation_required');
   return partScope(base,input.part);
  }
  need(input.sha256===permit.bundle_sha256,'native_permit_binding');
  if(input.step==='ticket'){
   const original=permittedReportBytes(db,run.request_id,permit);
   const active=db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_control_report_parts'").get();
   need(input.bytes===original.length&&(!active||original.length<=REPORT_SPLIT_THRESHOLD),'native_report_parts_required');
  }
  return base;
 }
 need(input.part===undefined&&string(input.archive_sha256,HASH)&&input.sha256===input.archive_sha256,'native_archive_binding');
 need(!db.prepare("SELECT 1 FROM research_archives WHERE hash=? AND request_id=? AND (file_id GLOB 't4-sha256:*' OR source_ts GLOB 't4-receipt:*')").get(input.archive_sha256,run.request_id),'archive_already_received_on_host');
 need(input.step!=='submit','archive_has_no_submit');return 'archive:'+input.archive_sha256;
}
function nativePredecessor(db,run,op){
 const scope=nativeScope(db,run,op.input);need(op.key===scope+':'+op.input.step,'native_operation_key');
 const steps=['ticket','post','complete','submit'],index=steps.indexOf(op.input.step);
 if(index===0)need(op.input.file_id===null&&op.input.source_ts===null,'ticket_has_no_file');
 else{
  const prior=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? AND kind=\'native\' AND operation_key=?').get(run.request_id,scope+':'+steps[index-1]);
  need(prior&&prior.phase==='acknowledged'&&prior.native_result,'native_predecessor_unresolved');const result=JSON.parse(prior.native_result),input=JSON.parse(prior.input);
  const multipartSubmit=index===3&&input.part===0;
  need(op.input.file_id===result.file_id&&(multipartSubmit
   ?op.input.part===undefined&&op.input.bytes===permittedReportBytes(db,run.request_id,publicationPermit(db,run,op.input.permit_id)).length
   :op.input.part===input.part&&op.input.sha256===input.sha256&&op.input.bytes===input.bytes),'native_original_file');
  need(index===3?op.input.source_ts===result.source_ts&&result.source_ts!==null:op.input.source_ts===null,'native_original_source');
 }
}
// Acknowledgement confirms storage, not success. Classify only original stored bytes.
// Disposable for one synchronous command/read only; SQLite remains authoritative.
function commandCache({publicationReadback=false}={}){
 return {archiveKey:null,archive:null,classifications:new Map(),publicationReadback};
}
function commandArchive(db,requestId,hash,cache){
 if(cache.publicationReadback)need(string(hash,HASH),'stored_research_archive_binding');
 const key=JSON.stringify([requestId,hash]);
 if(cache.archiveKey===key)return cache.archive;
 // Release the previous decoded body before fetching another bounded archive.
 cache.archive=null;cache.archiveKey=null;
 const row=db.prepare('SELECT bytes FROM research_archives WHERE request_id=? AND hash=?').get(requestId,hash);
 let original=null;
 if(row){
  try{original=decodeResearchArchive(Buffer.from(row.bytes));}
  catch(error){
   if(!cache.publicationReadback)throw error;
   refuse('stored_research_archive_binding');
  }
  if(cache.publicationReadback)need(original.hash===hash&&original.value.request_id===requestId,'stored_research_archive_binding');
 }
 // Never retain the envelope's base64 strings alongside decoded file bytes.
 const decoded=original?{files:original.files}:null;
 if(decoded){decoded.byHash=new Map();for(const file of decoded.files)if(!decoded.byHash.has(file.sha256))decoded.byHash.set(file.sha256,file);}
 cache.archiveKey=key;cache.archive=decoded;return decoded;
}
function classifiedResult(db,run,op,cache){
 const key=JSON.stringify([run.request_id,run.plan_hash,op.operation_id,op.phase,op.kind,op.input_hash,op.result_archive,op.result_file,op.elapsed_seconds]);
 if(cache.classifications.has(key))return cache.classifications.get(key);
 const result=classifyStoredResult(db,run,op,cache);
 cache.classifications.set(key,result);return result;
}
function classifyStoredResult(db,run,op,cache){
 if(op.phase!=='acknowledged'||!op.result_archive||!op.result_file)return null;
 const decoded=commandArchive(db,run.request_id,op.result_archive,cache),file=decoded?.byHash.get(op.result_file);if(!file)return null;
 const layered=isLayeredResearchPlan(JSON.parse(Buffer.from(run.plan)));
 const direct=directResearchArchiveRun(db,run.request_id);
 // Original Slack v3 sources settled the body hash; authenticated metadata was a sibling.
 if(!direct&&!layered&&op.kind==='source'){
  const matches=[];
  for(const candidate of decoded.files){
   if(!candidate.path.endsWith('.json'))continue;
   let meta;try{meta=JSON.parse(candidate.data);}catch{continue;}
   if(!meta||typeof meta!=='object'||Array.isArray(meta)||meta.operation_id!==op.operation_id||meta.sha256!==op.result_file)continue;
   matches.push(meta);
  }
  if(matches.length){
   if(matches.length!==1)return null;const m=matches[0];
   if(m.kind!=='source'||m.key!==op.operation_key||m.input_sha256!==op.input_hash||m.bytes!==file.data.length||m.elapsed_seconds!==op.elapsed_seconds||m.max_seconds!==op.reserved_seconds||m.attempts!==1||!Number.isInteger(m.exit_code)||typeof m.http_status!=='string'||!/^\d{3}$/.test(m.http_status)||typeof m.error!=='string')return null;
   try{if(researchSourceIdentity(m.input).hash!==op.input_hash)return null;}catch{return null;}
   const success=m.exit_code===0&&Number(m.http_status)>=200&&Number(m.http_status)<300&&m.error===''&&m.bytes>0;
   const failure=m.exit_code!==0||Number(m.http_status)>=400||m.error!=='';
   if(!success&&!failure)return null;
   return {authenticated:true,outcome:success?'success':'failed',archive_sha256:op.result_archive,file_sha256:op.result_file};
  }
 }
 let result;try{result=JSON.parse(file.data);}catch{return null;}
 if(!result||typeof result!=='object'||Array.isArray(result))return null;
 if(op.kind==='model'){
  if(result.operation_id!==op.operation_id||result.request_id!==run.request_id)return null;
 }else{
  if(layered&&(result.operation_id!==op.operation_id||result.request_id!==run.request_id))return null;
  if(!direct&&!layered&&result.status!=='not_dispatched'&&db.prepare('SELECT count(*) AS n FROM research_control_ops WHERE request_id=? AND result_file=?').get(run.request_id,op.result_file).n!==1)return null;
  try{if(researchSourceIdentity({method:'GET',url:result.url}).hash!==op.input_hash)return null;}catch{return null;}
 }
 // A trusted researcher's archived no-dispatch declaration can close an
 // expired source intent, but never refunds its reservation or claims a fetch.
 if(result.status==='not_dispatched'){
  if(op.kind!=='source'||result.request_id!==run.request_id||result.operation_id!==op.operation_id||op.elapsed_seconds!==null||result.elapsed_seconds!==null||result.schema_version!=='source_not_dispatched_v1'||result.dispatch_started!==false||result.source_requests!==0||result.reserved_seconds!==op.reserved_seconds||result.input_sha256!==op.input_hash||!string(result.observation_sha256,HASH)||!string(result.grant_command_id,UUID)||!string(result.grant_receipt_ts,/^\d{10}\.\d{6}$/))return null;
  const observation=decoded.byHash.get(result.observation_sha256);if(!observation)return null;
  let local;try{local=JSON.parse(observation.data);}catch{return null;}
  if(!local||typeof local!=='object'||Array.isArray(local)||local.artifact_kind!=='local_dispatch_observation_not_settlement'||local.request_id!==run.request_id||local.status!=='not_dispatched_grant_expired'||local.dispatch_started!==false||local.source_requests!==0||!Array.isArray(local.operation_ids)||!local.operation_ids.includes(op.operation_id)||local.command_id!==result.grant_command_id||local.receipt_ts!==result.grant_receipt_ts)return null;
  let grant,receiptBytes;
  if(result.grant_transport==='t4_direct_control_v1'){
   if(!directResearchArchiveRun(db,run.request_id)||directDispatchRecorded(db,op.operation_id)||!string(result.grant_receipt_sha256,HASH))return null;
   const prepared=directSourcePreparation(db,op.operation_id);
   if(prepared||Object.hasOwn(local,'source_preparation')){
    const proof=local.source_preparation;
    if(prepared?.request_id!==run.request_id||proof?.status!=='source_dispatch_prepared'||
     proof.operation_id!==op.operation_id||proof.command_id!==result.grant_command_id||
     proof.receipt_hash!==result.grant_receipt_sha256||!isDeepStrictEqual(JSON.parse(prepared.result),proof))return null;
   }
   const original=db.prepare('SELECT result FROM research_control_commands WHERE command_id=? AND request_id=?').get(result.grant_command_id,run.request_id);
   try{grant=JSON.parse(original?.result);}catch{return null;}
   if(grant?.direct_grant?.transport!==result.grant_transport||grant.direct_grant.issued_at!==result.grant_receipt_ts)return null;
   if(prepared&&grant.direct_grant.source_dispatch_version===DIRECT_SOURCE_DISPATCH_VERSION){
    const expiry=directSourceExpiry(db,op.operation_id);
    const proof=local.source_expiry;
    if(expiry?.request_id!==run.request_id||!proof||
     !isDeepStrictEqual(JSON.parse(expiry.result),proof)||
     researchMicros(local.observed_at)!==BigInt(proof.confirmed_at_ms)*1000n||
     typeof local.local_stop_at!=='string'||researchMicros(local.local_stop_at)===null)return null;
   }
   receiptBytes=JSON.stringify({type:'control_observed',result:grant})+'\n';
  }else{
   if(result.grant_transport!==undefined)return null;
   const event=db.prepare('SELECT * FROM research_control_events WHERE command_id=? AND reply_ts=?').get(result.grant_command_id,result.grant_receipt_ts);
   if(!event||event.phase!=='sent'||!event.reply_text)return null;
   try{grant=JSON.parse(event.reply_text.slice('!ai-research control-receipt '.length));}catch{return null;}
   receiptBytes=event.reply_text;
  }
  if(grant.request_id!==run.request_id||grant.command_id!==result.grant_command_id||grant.dispatch_granted!==true||grant.replayed||grant.grant_expired||!grant.operations?.some(item=>item.operation_id===op.operation_id&&item.input_sha256===op.input_hash))return null;
  if(typeof local.observed_at!=='string'||!Number.isFinite(grant.run?.lease_until))return null;
  const observed=researchMicros(local.observed_at),received=receiptMicros(result.grant_receipt_ts);
  if(observed===null||received===null||!Number.isSafeInteger(grant.run.lease_until))return null;
  const lease=BigInt(grant.run.lease_until)*1000n;
  let expiry=lease<received+60000000n?lease:received+60000000n;
  const directDeadline=grant.direct_grant?.dispatch_deadline_ms;
  if(directDeadline!==undefined){
   if(!Number.isSafeInteger(directDeadline))return null;
   const deadline=BigInt(directDeadline)*1000n;
   if(deadline<expiry)expiry=deadline;
  }
  if(observed<expiry||observed<received)return null;
  if(result.grant_receipt_sha256!==undefined||observed<received+60000000n){
   if(!string(result.grant_receipt_sha256,HASH)||decoded.byHash.get(result.grant_receipt_sha256)?.data.toString('utf8')!==receiptBytes)return null;
  }
  return {authenticated:true,outcome:'not_dispatched',archive_sha256:op.result_archive,file_sha256:op.result_file};
 }
 if(direct&&(!consumedDirectWork(db,run,op,result)||
  op.kind==='source'&&(!directSourceResultBound(db,op,result,op.elapsed_seconds)||!directSourceArtifactsValid(db,op,result,decoded))))return null;
 if(op.kind==='source' && decoded.files.some(f=>f.path===followupPath(op.operation_id))){
  const followup=archivedFollowup(decoded.files,result,file.data,op);
  if(!followup)return null;
  return {authenticated:true,outcome:'success',archive_sha256:op.result_archive,file_sha256:op.result_file,archive_followup:followup};
 }
 const status=result.stage_status??result.status;
 const outcome=['failed','timeout'].includes(status)?'failed':['ok','success','partial'].includes(status)?'success':null;
 if(!outcome||result.elapsed_seconds!==op.elapsed_seconds)return null;
 return {authenticated:true,outcome,archive_sha256:op.result_archive,file_sha256:op.result_file};
}
// A bounded second successful stage may consume evidence created after its
// previous input. This is not failure recovery and never grants new quota.
// Previously reserved, late-settled work is intentionally excluded: a late
// acknowledgement alone cannot prove its raw bytes were absent from the old input.
function stageInputContents(value,run,key){
 need(value&&value.request_id===run.request_id&&value.stage===key&&validStageSources(value.sources),'model_continuation_stage_input');
 const researchFields=new Set(['operation_id','input_file','input_sha256','result_file','result_sha256','status','elapsed_seconds','outputs']),outputFields=new Set(['name','path','sha256','bytes']);
 need(value.research===undefined||value.research&&typeof value.research==='object'&&!Array.isArray(value.research)&&Object.keys(value.research).every(field=>researchFields.has(field))&&Object.hasOwn(value.research,'outputs'),'model_continuation_stage_input');
 const outputs=value.research===undefined?[]:value.research.outputs;
 need(Array.isArray(outputs)&&outputs.every(output=>output&&typeof output==='object'&&!Array.isArray(output)&&Object.keys(output).every(field=>outputFields.has(field))&&string(output.sha256,HASH)),'model_continuation_stage_input');
 return new Set([...value.sources.map(source=>source.body_sha256),...outputs.map(output=>output.sha256)].filter(hash=>string(hash,HASH)));
}
function settledResearchInput(db,document,run,prior,stored){
 const rows=document?.sources;
 if(!Array.isArray(rows)||!rows.some(row=>row&&Object.hasOwn(row,'raw_result')))return document;
 const check=ok=>need(ok,'model_continuation_original_settled_source');
 const original=ref=>{
  check(ref&&string(ref.sha256,HASH)&&Number.isSafeInteger(ref.bytes)&&ref.bytes>0);
  const bytes=stored.byHash.get(ref.sha256)?.data;
  check(bytes&&bytes.length===ref.bytes&&digest(bytes)===ref.sha256);
  let value;try{value=JSON.parse(bytes);}catch{}
  check(value&&typeof value==='object'&&!Array.isArray(value));return value;
 };
 const seen=new Set();
 const sources=rows.map(row=>{
  check(row?.settlement&&row.artifacts);
  const result=original(row.raw_result),binding=row.settlement,command=original(binding.original_command),args=command.args;
  check(string(row.operation_id,UUID)&&string(command.command_id,UUID));
  const recorded=db.prepare("SELECT rowid,input_hash,elapsed_seconds,result_archive,result_file FROM research_control_ops WHERE request_id=? AND operation_id=? AND kind='source' AND phase='acknowledged'").get(run.request_id,row.operation_id);
  const committed=db.prepare('SELECT hash,result FROM research_control_commands WHERE request_id=? AND command_id=?').get(run.request_id,command.command_id);
  const body=row.artifacts['response.body.bin'],rawBody=result.artifacts?.['response.body.bin'];
  let identity;try{identity=researchSourceIdentity({method:'GET',url:row.url}).hash;}catch{}
  // Direct GET has no display label; its settled operation and bytes bind the source.
  const direct=result.transport==='node_https_v1'&&!Object.hasOwn(result,'source_id');
  const labelMatches=direct?!Object.hasOwn(row,'source_id'):
   typeof row.source_id==='string'&&row.source_id.length>0&&row.source_id===result.source_id;
  check(!seen.has(row.operation_id)&&result.request_id===run.request_id&&labelMatches&&
   ['operation_id','url','input_sha256','status','elapsed_seconds'].every(key=>Object.hasOwn(row,key)&&row[key]===result[key])&&
   (['ok','failed'].includes(row.status)||direct&&row.status==='timeout')&&Number.isFinite(row.elapsed_seconds)&&row.elapsed_seconds>=0&&
   string(row.input_sha256,HASH)&&row.input_sha256===identity&&
   body&&rawBody&&string(body.sha256,HASH)&&body.sha256===rawBody.sha256&&body.sha256===result.content_sha256&&
   Number.isSafeInteger(body.bytes)&&body.bytes>=(row.status==='ok'?1:0)&&body.bytes===rawBody.bytes&&
   command.action==='settle'&&command.request_id===run.request_id&&args?.operation_id===row.operation_id&&
   args.outcome==='acknowledged'&&args.elapsed_seconds===row.elapsed_seconds&&string(binding.archive_sha256,HASH)&&
   args.archive_sha256===binding.archive_sha256&&args.file_sha256===binding.result_sha256&&args.file_sha256===row.raw_result.sha256&&
   recorded&&recorded.rowid<prior.rowid&&recorded.input_hash===row.input_sha256&&recorded.elapsed_seconds===row.elapsed_seconds&&
   recorded.result_archive===args.archive_sha256&&recorded.result_file===args.file_sha256&&
   committed?.hash===binding.original_command.sha256&&JSON.parse(committed.result).status==='committed');
  seen.add(row.operation_id);
  return {operation_id:row.operation_id,input_sha256:row.input_sha256,result_sha256:args.file_sha256,url:row.url,
   status:row.status,elapsed_seconds:row.elapsed_seconds,body_sha256:body.sha256};
 });
 return {...document,sources};
}
function referencedEditorInput(document,run,previousId,stored){
 const check=value=>need(value,'model_continuation_original_source_reference');
 const read=hash=>{
  check(string(hash,HASH));
  const bytes=stored.byHash.get(hash)?.data;
  check(bytes&&digest(bytes)===hash);
  try{return JSON.parse(bytes);}catch{refuse('model_continuation_original_source_reference');}
 };
 check(document?.stage==='editor'&&document.request_id===run.request_id&&document.operation_id===previousId&&document.source_records_location==='findings.json#/source_records');
 const research=document.research;
 check(research&&string(research.operation_id,UUID)&&string(research.input_sha256,HASH));
 const result=read(research.result_sha256);
 check(result?.stage==='research'&&result.request_id===run.request_id&&result.operation_id===research.operation_id&&result.input_sha256===research.input_sha256&&research.status===(result.stage_status??result.status)&&typeof research.elapsed_seconds==='number'&&research.elapsed_seconds===result.elapsed_seconds);
 const findingsHash=outputs=>{
  check(Array.isArray(outputs));
  const matches=outputs.filter(item=>item?.name==='findings.json');
  check(matches.length===1&&string(matches[0].sha256,HASH));
  return matches[0].sha256;
 };
 const hash=findingsHash(research.outputs);
 check(hash===findingsHash(result.outputs));
 const findings=read(hash), records=findings?.source_records;
 check(['request_id','operation_id','input_sha256','stage'].every(k=>findings?.[k]===result[k])&&records&&typeof records==='object'&&!Array.isArray(records));
 const sources=Object.values(records).map(record=>{
  check(record&&string(record.operation_id,UUID)&&['input_sha256','result_sha256'].every(k=>string(record[k],HASH))&&
   (string(record.body_sha256,HASH)||record.body_sha256===null&&['failed','timeout'].includes(record.status)));
  const {operation_id,input_sha256,result_sha256,body_sha256}=record;
  return {operation_id,input_sha256,result_sha256,body_sha256};
 });
 check(sources.length>0&&sources.length===document.source_attempt_count&&new Set(sources.map(source=>source.operation_id)).size===sources.length);
 const {started_at,finished_at,stage_start,input_read_ledger,...originalResearch}=research;
 return {...document,sources,research:originalResearch};
}
function prepublicationModelContinuation(db,run,op,prior,cache){
 need(isLayeredResearchPlan(JSON.parse(Buffer.from(run.plan))),'model_continuation_layered_plan');
 need(run.permit===null,'model_continuation_prepublication_only');
 need(classifiedResult(db,run,prior,cache)?.outcome==='success','model_continuation_prior_success');
 let priorResult;try{priorResult=JSON.parse(commandArchive(db,run.request_id,prior.result_archive,cache)?.byHash.get(prior.result_file)?.data);}catch{}
 need(priorResult?.stage===op.key&&priorResult?.input_sha256===prior.input_hash,'model_continuation_prior_binding');
 const nonblank=data=>data?.some(byte=>![9,10,11,12,13,32].includes(byte))===true;
 const stored=commandArchive(db,run.request_id,op.input.continuation_archive_sha256,cache);
 const bytes=stored?.byHash.get(op.input_sha256)?.data;let manifest;
 try{manifest=JSON.parse(bytes);}catch{}
 need(exact(manifest,'schema_version,request_id,stage,previous_operation_id,checkpoint_archive_sha256,checkpoint_file_sha256,payload_sha256,added_evidence')&&manifest.schema_version==='model_prepublication_continuation_v1'&&manifest.request_id===run.request_id&&manifest.stage===op.key&&manifest.previous_operation_id===prior.operation_id&&manifest.checkpoint_archive_sha256===prior.result_archive&&manifest.checkpoint_file_sha256===prior.result_file,'model_continuation_manifest');
 need(string(manifest.payload_sha256,HASH)&&stored.byHash.get(manifest.payload_sha256)?.data.length>0&&manifest.payload_sha256!==prior.input_hash&&op.input_sha256!==prior.input_hash,'model_continuation_payload');
 need(Array.isArray(manifest.added_evidence)&&manifest.added_evidence.length>0&&manifest.added_evidence.length<=64,'model_continuation_evidence');
 let payload,originalInput;
 try{payload=JSON.parse(stored.byHash.get(manifest.payload_sha256).data);originalInput=JSON.parse(stored.byHash.get(prior.input_hash)?.data);}catch{refuse('model_continuation_input_bytes');}
 const rawOriginal=originalInput;
 if(op.key==='research')originalInput=settledResearchInput(db,rawOriginal,run,prior,stored);
 if(op.key==='editor'&&originalInput?.source_records_location==='findings.json#/source_records'&&!Object.hasOwn(originalInput,'sources')){
  originalInput=referencedEditorInput(rawOriginal,run,prior.operation_id,stored);
  if(isDeepStrictEqual(payload?.research,rawOriginal.research))payload={...payload,research:originalInput.research};
 }
 stageInputContents(originalInput,run,op.key);
 const oldContents=new Set(),pending=originalInput===rawOriginal?[originalInput]:[rawOriginal,originalInput];
 while(pending.length){const value=pending.pop();if(string(value,HASH))oldContents.add(value);else if(value&&typeof value==='object')for(const item of Object.values(value))pending.push(item);}
 stageInputContents(payload,run,op.key);const binding=payload.continuation;
 need(exact(binding,'previous_operation_id,checkpoint_archive_sha256,checkpoint_file_sha256,added_evidence')&&binding.previous_operation_id===prior.operation_id&&binding.checkpoint_archive_sha256===prior.result_archive&&binding.checkpoint_file_sha256===prior.result_file&&Array.isArray(binding.added_evidence)&&binding.added_evidence.length===manifest.added_evidence.length,'model_continuation_payload_binding');

 const seen=new Set(),addedSources=new Set();let addedResearchContinuation=false,addedResearch=false,newSuccess=false;
 for(const ref of manifest.added_evidence){
  need(exact(ref,'operation_id,archive_sha256,file_sha256')&&string(ref.operation_id,UUID)&&string(ref.archive_sha256,HASH)&&string(ref.file_sha256,HASH)&&!seen.has(ref.operation_id),'model_continuation_evidence');seen.add(ref.operation_id);
  const bound=binding.added_evidence[seen.size-1];need(exact(bound,'operation_id,archive_sha256,file_sha256')&&bound.operation_id===ref.operation_id&&bound.archive_sha256===ref.archive_sha256&&bound.file_sha256===ref.file_sha256,'model_continuation_payload_binding');
 }
 // The command cache holds one archive: keep shared checkpoints adjacent.
 for(const ref of [...manifest.added_evidence].sort((a,b)=>a.archive_sha256.localeCompare(b.archive_sha256))){
  const evidence=db.prepare('SELECT rowid,* FROM research_control_ops WHERE request_id=? AND operation_id=?').get(run.request_id,ref.operation_id);
  need(evidence&&evidence.rowid>prior.rowid&&(evidence.kind==='source'||op.key==='editor'&&evidence.kind==='model'&&evidence.operation_key==='research')&&evidence.result_archive===ref.archive_sha256&&evidence.result_file===ref.file_sha256&&evidence.elapsed_seconds!==null,'model_continuation_new_evidence');
  const outcome=classifiedResult(db,run,evidence,cache)?.outcome;
  const failedContext=op.key==='research'&&originalInput!==rawOriginal&&evidence.kind==='source'&&outcome==='failed';
  need(failedContext||outcome==='success','model_continuation_new_evidence');
  if(evidence.kind==='model'){
   let predecessor=evidence;
   while(predecessor){
    const input=JSON.parse(predecessor.input);
    if(input?.continuation_archive_sha256){addedResearchContinuation=true;break;}
    if(!input?.previous_operation_id)break;
    const previous=db.prepare('SELECT rowid,* FROM research_control_ops WHERE request_id=? AND operation_id=?').get(run.request_id,input.previous_operation_id);
    need(previous&&previous.rowid<predecessor.rowid&&previous.kind==='model'&&previous.operation_key===evidence.operation_key&&previous.phase==='acknowledged'&&previous.result_archive===input.checkpoint_archive_sha256&&previous.result_file===input.checkpoint_file_sha256&&classifiedResult(db,run,previous,cache)?.outcome==='failed','model_continuation_new_evidence');
    predecessor=previous;
   }
  }
  const evidenceArchive=commandArchive(db,run.request_id,evidence.result_archive,cache);
  let result;try{result=JSON.parse(evidenceArchive.byHash.get(evidence.result_file).data);}catch{refuse('model_continuation_evidence_json');}
  need(result.input_sha256===evidence.input_hash&&(evidence.kind==='source'||result.stage==='research'),'model_continuation_evidence_binding');
  const exitCode=result.transport==='node_https_v1'?result.transport_exit_code:result.curl_exit_code;
  if(failedContext){
   const body=evidenceArchive.byHash.get(result.content_sha256)?.data;
   need((result.status==='failed'||result.transport==='node_https_v1'&&result.status==='timeout'&&exitCode!==0)&&result.dispatch_started===true&&result.attempts_in_this_operation===1&&
    typeof result.error==='string'&&result.error.trim()&&Number.isInteger(exitCode)&&
    (exitCode!==0||Number.isInteger(result.http_status)&&!integer(result.http_status,200,299))&&
    string(result.content_sha256,HASH)&&(body||result.content_sha256===digest(Buffer.alloc(0))),'model_continuation_failed_context');
  }else if(evidence.kind==='source')need(['ok','success'].includes(result.status)&&result.response_complete===true&&
   exitCode===0&&
   result.error===''&&integer(result.http_status,200,299)&&string(result.content_sha256,HASH)&&nonblank(evidenceArchive.byHash.get(result.content_sha256)?.data),'model_continuation_source_content');
  const contents=[];
  if(evidence.kind==='source')contents.push(result.content_sha256);
  else {
   if(result.outputs!==undefined){need(Array.isArray(result.outputs)&&result.outputs.every(output=>string(output?.sha256,HASH)),'model_continuation_model_content');contents.push(...result.outputs.map(output=>output.sha256));}
   if(result.output_sha256!==undefined){need(string(result.output_sha256,HASH),'model_continuation_model_content');contents.push(result.output_sha256);}
   need(contents.length>0&&contents.every(hash=>nonblank(evidenceArchive.byHash.get(hash)?.data)),'model_continuation_model_content');
  }
  if(evidence.kind==='source'){
   addedSources.add(evidence.operation_id);
   const matches=payload.sources.filter(source=>source.operation_id===evidence.operation_id);
   need(matches.length===1&&matches[0].result_sha256===evidence.result_file&&matches[0].body_sha256===result.content_sha256,'model_continuation_payload_source');
   const match=matches[0];let identity=null;
   need(!failedContext||match.status===result.status,'model_continuation_failed_context');
   if(match.url!==undefined){try{identity=researchSourceIdentity({method:'GET',url:match.url}).hash;}catch{refuse('model_continuation_payload_source');}}
   need((match.url===undefined||identity===evidence.input_hash)&&(match.input_sha256===undefined||match.input_sha256===evidence.input_hash)&&(match.status===undefined||match.status===result.status)&&(match.elapsed_seconds===undefined||match.elapsed_seconds===result.elapsed_seconds),'model_continuation_payload_source');
  }else {
   addedResearch=true;
   const claimed=new Set(payload.research?.outputs?.map(output=>output.sha256));
   need(payload.research?.operation_id===evidence.operation_id&&payload.research?.result_sha256===evidence.result_file&&claimed.size===new Set(contents).size&&contents.every(hash=>claimed.has(hash))&&(payload.research.input_sha256===undefined||payload.research.input_sha256===evidence.input_hash)&&(payload.research.status===undefined||payload.research.status===(result.stage_status??result.status))&&(payload.research.elapsed_seconds===undefined||payload.research.elapsed_seconds===result.elapsed_seconds),'model_continuation_payload_research');
  }
  need(failedContext||contents.some(hash=>!oldContents.has(hash)),'model_continuation_no_new_content');
  if(!failedContext)newSuccess=true;
 }
 need(newSuccess,'model_continuation_no_new_content');
 // New references must be authenticated in both directions; old context is retained verbatim in meaning.
 const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
 const fingerprint=value=>JSON.stringify(canonical(value));
 const special=new Set(['request_id','stage','sources','research','continuation']);
 need(Object.keys(payload).every(key=>special.has(key)||Object.hasOwn(originalInput,key)&&fingerprint(payload[key])===fingerprint(originalInput[key])),'model_continuation_payload_unbound');
 const priorSources=new Set(originalInput.sources.map(fingerprint));
 need(payload.sources.every(source=>addedSources.has(source.operation_id)||priorSources.has(fingerprint(source)))&&(payload.research===undefined||addedResearch||fingerprint(payload.research)===fingerprint(originalInput.research)),'model_continuation_payload_unbound');
 // Editor-only work can refine coverage, not authorize unrelated candidates.
 // The auditor compares retained candidate items through this exact old input.
 if(op.key==='editor'&&!addedResearchContinuation)need(string(originalInput.research?.result_sha256,HASH)&&originalInput.research.outputs.length>0,'model_continuation_prior_research');
 return op.key==='research'&&originalInput!==rawOriginal;
}
function researchContinuationAuthority(db,run,plan,now){
 const installed=!!db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_recovery_grants'").get();
 const head=installed?recoveryHeadForRun(db,run):null;
 if(!isLayeredResearchPlan(plan)&&!head)return null;
 need(installed,'layered_budget_not_installed');
 const limits=isLayeredResearchPlan(plan)?plan.limits:{max_attempts_per_source:plan.limits.max_attempts_per_source,max_attempts_per_model:plan.limits.max_attempts_per_model,source_attempt_timeout_seconds:plan.limits.operation_timeout_seconds,model_stage_timeout_seconds:plan.limits.total_budget_seconds,total_budget_seconds:plan.limits.total_budget_seconds};
 const window=head?researchRecoveryWindow(head,now):{...continuationWindow(now),active:true};
 return {policy:LAYERED_BUDGET_POLICY,grant_id:head?.grant.grant_id??'plan:'+run.plan_hash,grant_sha256:head?.sha256??null,limits,window};
}
function effectiveResearchBudget(db,run,plan,now,cache){
 const authority=researchContinuationAuthority(db,run,plan,now);
 if(!authority)return null;
 const operations=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? ORDER BY rowid').all(run.request_id);
 // Group interleaved operations by immutable archive; retain only small outcomes.
 const groups=new Map();
 for(const op of operations){const key=op.result_archive; if(!groups.has(key))groups.set(key,[]);groups.get(key).push(op);}
 for(const group of groups.values()){
  for(const op of group)classifiedResult(db,run,op,cache);
  cache.archive=null;cache.archiveKey=null;
 }
 const accounting=researchRecoveryAccounting(operations,op=>classifiedResult(db,run,op,cache));
 return {...authority,accounting,operations};
}
function budgetObservation(budget){
 if(!budget)return null;
 const {operations,...observation}=budget;
 const counts=map=>Object.fromEntries(['source','model'].map(kind=>[kind,Object.entries(map).filter(([key])=>JSON.parse(key)[0]===kind).reduce((n,[,value])=>n+value,0)]));
 observation.accounting={...budget.accounting,successful_attempts:counts(budget.accounting.successful_attempts),failed_attempts:counts(budget.accounting.failed_attempts),unknown_attempts:counts(budget.accounting.unknown_attempts)};
 return observation;
}
export function researchOperationDispatchValid(db,run,op,now){
 if(op.kind==='native')return !recoveryForOperation(db,run.request_id,op.operation_id);
 const plan=JSON.parse(Buffer.from(run.plan)),budget=researchContinuationAuthority(db,run,plan,now);
 const scope=activePageResearch(db,run,plan);
 if(!scope.active||(op.kind==='model'&&!pageModelKeyAllowed(scope,op.operation_key)))return false;
 if(!budget)return now<run.started_at+plan.limits.total_budget_seconds*1000;
 const link=db.prepare('SELECT * FROM research_recovery_operations WHERE operation_id=? ORDER BY window_start DESC LIMIT 1').get(op.operation_id);
 return !!link&&link.request_id===run.request_id&&link.grant_id===budget.grant_id&&budget.window.active&&link.window_start===(budget.window.start??budget.window.window_start??budget.window.not_before)&&now>=link.window_start&&now<budget.window.deadline;
}
function view(run){return run?{request_id:run.request_id,report_date:run.report_date,owner_id:run.owner_id,epoch:run.epoch,revision:run.revision,lease_until:run.lease_until,started_at:run.started_at,charged_seconds:run.charged_seconds,plan_hash:run.plan_hash,inputs_hash:run.inputs_hash,checkpoint_hash:run.checkpoint_hash,permit:run.permit?JSON.parse(run.permit):null}:null;}
const load=(db,id)=>db.prepare('SELECT * FROM research_control_runs WHERE request_id=?').get(id);
function owner(run,c,now){need(run,'run_not_found');need(run.owner_id===c.owner_id&&run.epoch===c.epoch,'owner_fenced');need(run.revision===c.expected_revision,'revision_conflict');need(run.lease_until>now,'lease_expired');}
function apply(db,c,now,config,commandHash,direct=false){
 const cache=commandCache();
 let run=load(db,c.request_id);
 if(c.action==='status_part'){
  need(exact(c.args,'command_id,sha256,offset')&&string(c.args.command_id,UUID)&&string(c.args.sha256,HASH)&&integer(c.args.offset,0,STATUS_RESULT_BYTES-1)&&c.args.offset%STATUS_PART_BYTES===0,'status_part_fields');
  let bytes;try{bytes=storedStatusBytes(db,c.request_id,c.args.command_id);}catch{refuse('status_part_original');}
  need(digest(bytes)===c.args.sha256&&c.args.offset<bytes.length,'status_part_binding');
  return statusPart(bytes,c.args.offset);
 }
 if(c.action==='archive_recovery_status'){
  need(exact(c.args,'recovery_id'),'archive_recovery_fields');return {status:'observed',recovery:readArchiveRecovery(db,c.request_id,c.args.recovery_id)};
 }
 if(c.action==='upload_status'){
  if(exact(c.args,'archive_sha256,permit_id,pause_owner_id,pause_epoch')){
   const {archive_sha256,permit_id,pause_owner_id,pause_epoch}=c.args;
   need(string(archive_sha256,HASH)&&permit_id===null&&string(pause_owner_id,UUID)&&integer(pause_epoch,1,1000000),'archive_pause_fields');
   const original=db.prepare("SELECT input FROM research_control_ops WHERE request_id=? AND kind='native' AND phase='intent' AND operation_key=?").get(c.request_id,'archive:'+archive_sha256+':complete');
   need(original,'archive_pause_completion');
   const {file_id,bytes}=JSON.parse(original.input);
   const grant=pendingHostCompletion(db,c.request_id,archive_sha256,file_id,bytes);
   need(grant&&grant.issuerOwner===pause_owner_id&&grant.issuerEpoch===pause_epoch,'archive_pause_owner');
   // The shared Slack identity cannot attest on behalf of a prior executor.
   // This custody route requires an unchanged owner and epoch until storage.
   need(run?.owner_id===pause_owner_id&&run.epoch===pause_epoch,'archive_pause_takeover');
   return {status:'pause_acknowledged',archive_sha256,pause_owner_id,pause_epoch};
  }
  need((exact(c.args,'archive_sha256,permit_id')||exact(c.args,'archive_sha256,permit_id,part')&&c.args.permit_id&&isReportPart(c.args.part))&&string(c.args.archive_sha256,HASH)&&(c.args.permit_id===null||string(c.args.permit_id,UUID)),'upload_status_fields');
  if(!run)return {status:'not_found',run:null};
  const scope=c.args.permit_id?partScope('permit:'+c.args.permit_id,c.args.part):'archive:'+c.args.archive_sha256;
  if(c.args.permit_id){const permit=publicationPermit(db,run,c.args.permit_id);need(permit?.permit_id===c.args.permit_id&&permit.archive_sha256===c.args.archive_sha256,'upload_status_permit');}
  const ops=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='native' AND operation_key IN (?,?,?,?) ORDER BY rowid").all(c.request_id,...['ticket','post','complete','submit'].map(step=>scope+':'+step));
  // Upload recovery needs the complete step set, not duplicated run/SQL metadata.
  // Keep original identities, hashes and phases: an unknown write stays unknown.
  const {request_id,owner_id,epoch,revision,lease_until}=run;
  return {status:'observed',run:{request_id,owner_id,epoch,revision,lease_until},permit:c.args.permit_id?publicationPermit(db,run,c.args.permit_id):null,operations:ops.map(op=>{
   const {step,bytes,sha256,part}=JSON.parse(op.input);
   return {operation_id:op.operation_id,operation_key:op.operation_key,input_hash:op.input_hash,phase:op.phase,input:{step,bytes,sha256,...(part!==undefined?{part}:{})},native_result:op.native_result?JSON.parse(op.native_result):null};
  })};
 }
 if(c.action==='status'){
  need(exact(c.args,'offset')&&integer(c.args.offset,0,100000),'status_offset');
  const capabilities={capabilities:{...(config.research_control.protocol==='repository_inputs_v1'?{archive_recovery:ARCHIVE_RECOVERY_TRANSPORT}:{}),...(assertResearchRecovery(db)?{repository_plan_versions:['research_plan_v3','research_plan_v4'],budget_policy:LAYERED_BUDGET_POLICY}:{})}};
  if(!run)return {status:'not_found',run:null,...capabilities};
  const ops=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? ORDER BY rowid LIMIT 2 OFFSET ?').all(c.request_id,c.args.offset);
  const budget=effectiveResearchBudget(db,run,JSON.parse(Buffer.from(run.plan)),now,cache);
  return {status:'observed',run:view(run),page_round:currentPageRound(db,c.request_id),...capabilities,...(budget?{effective_budget:budgetObservation(budget)}:{}),plan_base64:Buffer.from(run.plan).toString('base64'),operations:ops.slice(0,1).map(op=>({...op,input:JSON.parse(op.input),native_result:op.native_result?JSON.parse(op.native_result):null})),next_offset:ops.length>1?c.args.offset+1:null};
 }
 if(c.action==='receipt'){
  need(exact(c.args,'command_id')&&string(c.args.command_id,UUID),'receipt_identity');
  return researchCommandReceipt(db,c.request_id,c.args.command_id);
 }
 if(c.action==='claim'){
  need(exact(c.args,'plan_base64'),'claim_fields');const plan=decodeResearchPlan(c.args.plan_base64,c.request_id);
  need(direct||!hostedEditorClockPlan(plan.value),'direct_editor_clock_plan_required');
  if(!run){
   if(isLayeredResearchPlan(plan.value))need(db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_recovery_grants'").get(),'layered_budget_not_installed');
   need(c.expected_revision===0&&c.epoch===0,'initial_claim_revision');
   need(!db.prepare('SELECT 1 FROM jobs WHERE id=?').get(c.request_id)&&!db.prepare('SELECT 1 FROM slack_staged_bundles WHERE request_id=?').get(c.request_id),'existing_publication');
   db.prepare('INSERT INTO research_control_runs VALUES(?,?,?,?,?,1,1,?,?,0,NULL,NULL,NULL)').run(c.request_id,plan.value.report_date,plan.bytes,digest(plan.bytes),c.owner_id,now+LEASE_MS,now);
  }else{
   need(isRepositoryResearchPlan(JSON.parse(Buffer.from(run.plan))),'retired_plan_read_only');
   need(run.plan_hash===digest(plan.bytes)&&Buffer.from(run.plan).equals(plan.bytes),'immutable_plan');
   need(run.revision===c.expected_revision&&run.epoch===c.epoch,'revision_conflict');
   need(run.lease_until<=now,'owner_still_live');
   db.prepare('UPDATE research_control_runs SET owner_id=?,epoch=epoch+1,revision=revision+1,lease_until=? WHERE request_id=?').run(c.owner_id,now+LEASE_MS,c.request_id);
  }
  return {status:'claimed',run:view(load(db,c.request_id))};
 }
 need(!run||isRepositoryResearchPlan(JSON.parse(Buffer.from(run.plan))),'retired_plan_read_only');
 if(c.action==='settle')need(exact(c.args,'operation_id,outcome,elapsed_seconds,archive_sha256,file_sha256,native_result')&&string(c.args.operation_id,UUID)&&['acknowledged','unknown'].includes(c.args.outcome),'settle_fields');
 if(c.action==='settle'&&run&&run.revision===c.expected_revision){
  const original=db.prepare('SELECT owner_id,epoch,kind,operation_key FROM research_control_ops WHERE request_id=? AND operation_id=?').get(c.request_id,c.args.operation_id??'');
  const resumed=db.prepare("SELECT 1 FROM research_control_commands WHERE request_id=? AND json_extract(result,'$.dispatch_granted')=1 AND json_extract(result,'$.run.owner_id')=? AND json_extract(result,'$.run.epoch')=? AND EXISTS(SELECT 1 FROM json_each(result,'$.operations') WHERE json_extract(value,'$.operation_id')=?)").get(c.request_id,c.owner_id,c.epoch,c.args.operation_id);
  // Every committed grant retains its executor in the immutable command
  // result. A later takeover cannot erase a resumed executor's late evidence.
  const recovered=original?.kind==='model'&&original.operation_key==='editor'&&recoveredEditorGrant(db,c.request_id,c.args.operation_id);
  if(!(original&&original.owner_id===c.owner_id&&original.epoch===c.epoch)&&(!resumed||recovered))owner(run,c,now);
 }else owner(run,c,now);
 const plan=JSON.parse(Buffer.from(run.plan));const budget=effectiveResearchBudget(db,run,plan,now,cache);let grants=[],recovery=null,publicationCapabilities={},settlementCapabilities={};
 if(['archive_recovery_begin','archive_recovery_chunk','archive_recovery_commit'].includes(c.action)){
  recovery=applyArchiveRecovery(db,c,commandHash);
 }else if(c.action==='page_begin'){
  need(budget?.window.active,'research_continuation_not_due');
  beginPageRound(db,run,c.args,now);
 }else if(c.action==='recovery_grant'){
  need(exact(c.args,'grant_base64')&&typeof c.args.grant_base64==='string','recovery_fields');
  const bytes=Buffer.from(c.args.grant_base64,'base64');need(bytes.toString('base64')===c.args.grant_base64,'recovery_encoding');
  appendResearchRecoveryGrant(db,bytes,{request_id:run.request_id,generation:config.research_control.generation,plan_hash:run.plan_hash,plan},{now});
 }else if(c.action==='renew')need(exact(c.args,''),'renew_fields');
 else if(c.action==='inputs'){
  need(exact(c.args,''),'repository_inputs_fields');
  const hash=repositoryResearchInputsHash(plan);
  need(run.inputs_hash===null||run.inputs_hash===hash,'immutable_inputs');
  db.prepare('UPDATE research_control_runs SET inputs_hash=? WHERE request_id=?').run(hash,c.request_id);
 }
 else if(c.action==='checkpoint'){
  need(exact(c.args,'archive_sha256'),'checkpoint_fields');archive(db,c.request_id,c.args.archive_sha256);
  db.prepare('UPDATE research_control_runs SET checkpoint_hash=? WHERE request_id=?').run(c.args.archive_sha256,c.request_id);
 }else if(c.action==='reserve'){
  const clock=c.args.editor_clock_version;
  need((exact(c.args,'operations')||direct&&exact(c.args,'operations,editor_clock_version')&&
   clock===DIRECT_EDITOR_CLOCK_VERSION&&c.args.operations?.length===1&&
   c.args.operations[0]?.kind==='model'&&c.args.operations[0]?.key==='editor')&&
   Array.isArray(c.args.operations)&&c.args.operations.length>0&&c.args.operations.length<=8,'operation_batch');
  if(clock!==undefined)need(hostedEditorClockPlan(plan),'direct_editor_clock_plan_required');
  if(hostedEditorClockPlan(plan)&&c.args.operations.some(op=>op?.kind==='model'&&op.key==='editor')){
   need(direct&&clock===DIRECT_EDITOR_CLOCK_VERSION,'direct_editor_clock_plan_required');
   const research=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='model' AND operation_key='research' ORDER BY rowid DESC LIMIT 1").get(run.request_id);
   need(research?.phase==='acknowledged'&&classifiedResult(db,run,research,cache)?.outcome==='success',
    'direct_editor_requires_settled_research');
  }
  for(const op of c.args.operations){
   need(exact(op,'operation_id,kind,key,input_sha256,input,max_seconds')&&string(op.operation_id,UUID)&&['source','model','native'].includes(op.kind)&&typeof op.key==='string'&&op.key.length>0&&op.key.length<=180&&string(op.input_sha256,HASH)&&integer(op.max_seconds,0,(budget?operationBudget({schema_version:'research_plan_v4',limits:budget.limits},op.kind):operationBudget(plan,op.kind))),'operation_fields');
   need(!db.prepare('SELECT 1 FROM research_control_ops WHERE operation_id=?').get(op.operation_id),'operation_id_used');
   const used=db.prepare('SELECT count(*) n FROM research_control_ops WHERE request_id=? AND kind=? AND operation_key=?').get(c.request_id,op.kind,op.key).n;
   if(op.kind==='native'){
    need(op.max_seconds===0&&used===0,'native_intent_exists');
    need((exact(op.input,'archive_sha256,permit_id,step,file_id,source_ts,bytes,sha256')||exact(op.input,'archive_sha256,permit_id,step,file_id,source_ts,bytes,sha256,part')&&isReportPart(op.input.part))&&['ticket','post','complete','submit'].includes(op.input.step)&&string(op.input.sha256,HASH)&&integer(op.input.bytes,1,16*1024*1024)&&(op.input.file_id===null||string(op.input.file_id,/^[A-Z0-9]{1,128}$/))&&(op.input.source_ts===null||string(op.input.source_ts,/^\d{10}\.\d{6}$/)),'safe_native_intent');
    need(digest(Buffer.from(JSON.stringify(op.input)))===op.input_sha256,'native_input_hash');
    nativePredecessor(db,run,op);
   }else{
    need(run.inputs_hash!==null&&activePageResearch(db,run,plan).active&&(run.permit===null||budget),'research_inputs_or_phase');need(op.max_seconds>0,'research_operation_input');
    if(op.kind==='source'){const source=researchSourceIdentity(op.input);need(op.key===source.hash&&op.input_sha256===source.hash,'source_identity_hash');}
    else if(budget&&used>0){
     const continuation=exact(op.input,'previous_operation_id,checkpoint_archive_sha256,checkpoint_file_sha256,continuation_archive_sha256')&&string(op.input.continuation_archive_sha256,HASH);
     need((continuation||exact(op.input,'previous_operation_id,checkpoint_archive_sha256,checkpoint_file_sha256'))&&string(op.input.previous_operation_id,UUID)&&string(op.input.checkpoint_archive_sha256,HASH)&&string(op.input.checkpoint_file_sha256,HASH),'model_recovery_checkpoint');
     const prior=db.prepare("SELECT rowid,* FROM research_control_ops WHERE request_id=? AND kind='model' AND operation_key=? ORDER BY rowid DESC LIMIT 1").get(c.request_id,op.key);
     need(prior&&prior.operation_id===op.input.previous_operation_id&&prior.phase==='acknowledged'&&prior.elapsed_seconds!==null&&prior.result_archive===op.input.checkpoint_archive_sha256&&prior.result_file===op.input.checkpoint_file_sha256,'model_recovery_original');
     if(continuation){
      if(prepublicationModelContinuation(db,run,op,prior,cache))settlementCapabilities.settled_research_input_version=SETTLED_RESEARCH_INPUT_VERSION;
     }
     else need(classifiedResult(db,run,prior,cache)?.outcome==='failed','model_recovery_not_failed');
     const succeeded=budget.operations.filter(item=>item.kind==='model'&&item.operation_key===op.key&&classifiedResult(db,run,item,cache)?.outcome!=='failed').reduce((n,item)=>n+(item.elapsed_seconds??item.reserved_seconds),0);
     need(researchSecondsWithin(succeeded+op.max_seconds,budget.limits.model_stage_timeout_seconds),'model_stage_budget');
    }else need(op.input===null,'research_operation_input');
    if(budget){
     need(budget.window.active,'research_continuation_not_due');
     const key=JSON.stringify([op.kind,op.key]),successes=(budget.accounting.successful_attempts[key]??0)+(op.kind==='source'?budget.operations.filter(item=>item.kind==='source'&&item.operation_key===op.key&&classifiedResult(db,run,item,cache)?.outcome==='not_dispatched').length:0);
     const unresolved=budget.operations.some(item=>item.kind===op.kind&&item.operation_key===op.key&&(!classifiedResult(db,run,item,cache)||(item.elapsed_seconds===null&&classifiedResult(db,run,item,cache)?.outcome!=='not_dispatched')));
     need(!unresolved,'research_original_result_unknown');
     need(op.kind==='source'?string(op.key,HASH)&&successes<budget.limits.max_attempts_per_source:pageModelKeyAllowed(activePageResearch(db,run,plan),op.key)&&successes<budget.limits.max_attempts_per_model,'attempt_budget');
     need(researchSecondsWithin(budget.accounting.success_seconds+budget.accounting.reserved_seconds+op.max_seconds,budget.limits.total_budget_seconds),'time_budget');
     // Reserve against the same accounting snapshot for every member of a batch.
     budget.accounting.reserved_seconds+=op.max_seconds;
     const windowStart=budget.window.start??budget.window.window_start??budget.window.not_before;
     const count=db.prepare('SELECT count(DISTINCT x.operation_id) AS n FROM research_recovery_operations x JOIN research_control_ops o ON o.operation_id=x.operation_id WHERE x.request_id=? AND x.window_start=? AND o.kind=? AND o.operation_key=?').get(c.request_id,windowStart,op.kind,op.key).n;
     need(count<2,'research_window_attempts_exhausted');
    }else{
     need(now<run.started_at+plan.limits.total_budget_seconds*1000,'research_deadline');
     need(op.kind==='source'?string(op.key,HASH)&&used<plan.limits.max_attempts_per_source:pageModelKeyAllowed(activePageResearch(db,run,plan),op.key)&&used<plan.limits.max_attempts_per_model,'attempt_budget');
     need(run.charged_seconds+op.max_seconds<=plan.limits.total_budget_seconds,'time_budget');
    }
    run.charged_seconds+=op.max_seconds;
   }
   db.prepare("INSERT INTO research_control_ops VALUES(?,?,?,?,?,?,?,?,?,'intent',NULL,NULL,NULL,NULL)").run(op.operation_id,c.request_id,op.kind,op.key,op.input_sha256,JSON.stringify(op.input),c.owner_id,c.epoch,op.max_seconds);
   if(budget&&op.kind!=='native'){
    const windowStart=budget.window.start??budget.window.window_start??budget.window.not_before;
    recordResearchRecoveryOperation(db,{operation_id:op.operation_id,request_id:c.request_id,grant_id:budget.grant_id,window_start:windowStart},now);
    budget.operations.push({...op,operation_key:op.key,phase:'intent',reserved_seconds:op.max_seconds});
   }
   grants.push({operation_id:op.operation_id,kind:op.kind,key:op.key,input_sha256:op.input_sha256});
  }
  db.prepare('UPDATE research_control_runs SET charged_seconds=? WHERE request_id=?').run(run.charged_seconds,c.request_id);
 }else if(c.action===EDITOR_RECOVERY_ACTION){
  need(direct&&hostedEditorClockPlan(plan),'editor_recovery_direct_only');
  const {operation_id,original_command_id,input_sha256}=c.args;
  need(exact(c.args,'operation_id,original_command_id,input_sha256')&&string(operation_id,UUID)&&
   string(original_command_id,UUID)&&string(input_sha256,HASH),'editor_recovery_fields');
  const op=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? AND operation_id=?').get(c.request_id,operation_id);
  need(op?.kind==='model'&&op.operation_key==='editor'&&op.phase==='intent'&&op.elapsed_seconds===null&&
   op.result_archive===null&&op.result_file===null&&op.native_result===null,'editor_recovery_original_intent');
  need(op.input_hash===input_sha256,'editor_recovery_input');
  need(!recoveredEditorGrant(db,c.request_id,operation_id),'editor_recovery_already_recovered');
  const row=db.prepare('SELECT hash,bytes,result FROM research_control_commands WHERE request_id=? AND command_id=?')
   .get(c.request_id,original_command_id);
  const original=row&&JSON.parse(Buffer.from(row.bytes)),receipt=row&&JSON.parse(row.result);
  const reserved=original?.args?.operations?.[0],member=receipt?.operations?.[0],grant=receipt?.direct_grant;
  need(original?.action==='reserve'&&original.request_id===c.request_id&&original.command_id===original_command_id&&
   row.hash===digest(row.bytes)&&receipt.command_sha256===row.hash&&receipt.status==='committed'&&
   receipt.command_id===original_command_id&&receipt.request_id===c.request_id&&receipt.dispatch_granted===true&&
   grant?.transport==='t4_direct_control_v1'&&grant.editor_clock_version===DIRECT_EDITOR_CLOCK_VERSION&&
   original.args.operations.length===1&&receipt.operations?.length===1&&reserved.operation_id===operation_id&&
   reserved.kind===op.kind&&reserved.key===op.operation_key&&reserved.input_sha256===op.input_hash&&
   reserved.max_seconds===op.reserved_seconds&&JSON.stringify(reserved.input)===op.input&&
   member.operation_id===operation_id&&member.kind===op.kind&&member.key===op.operation_key&&member.input_sha256===input_sha256&&
   receipt.run.owner_id===op.owner_id&&receipt.run.epoch===op.epoch&&receipt.run.plan_hash===run.plan_hash&&
   receipt.run.inputs_hash===run.inputs_hash&&receipt.run.checkpoint_hash===run.checkpoint_hash,'editor_recovery_original_grant');
  const issued=Math.round(Number(grant.issued_at)*1000);
  need(now>=Math.min(issued+60000,grant.dispatch_deadline_ms,receipt.run.lease_until),'editor_recovery_grant_live');
  const clock=db.prepare('SELECT 1 FROM research_control_commands WHERE request_id=? AND command_id IN (?,?)');
  need(!directDispatchRecorded(db,operation_id)&&!clock.get(c.request_id,editorClockId(operation_id,'start'),editorClockId(operation_id,'finish')),
   'editor_recovery_execution_recorded');
  const scope=activePageResearch(db,run,plan);
  need(run.permit===null&&scope.active&&pageModelKeyAllowed(scope,'editor')&&(!budget||budget.window.active),'research_continuation_not_due');
  const deadline=budget?.window.deadline??run.started_at+plan.limits.total_budget_seconds*1000;
  const requiredMs=Math.min(LEASE_MS,Math.max(60000,op.reserved_seconds*1000));
  need(deadline-now>=requiredMs,'editor_recovery_window_too_short');
  if(budget){
   const windowStart=budget.window.start??budget.window.window_start??budget.window.not_before;
   recordResearchRecoveryOperation(db,{operation_id,request_id:c.request_id,grant_id:budget.grant_id,window_start:windowStart},now);
  }
  // Moving the original intent keeps its accounting row and successful-attempt limit.
  db.prepare('UPDATE research_control_ops SET owner_id=?,epoch=? WHERE operation_id=?').run(c.owner_id,c.epoch,operation_id);
  grants=[member];
 }else if(c.action==='resume'){
  need(exact(c.args,'operation_id')&&string(c.args.operation_id,UUID),'resume_fields');
  const op=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? AND operation_id=?').get(c.request_id,c.args.operation_id);
  need(op&&op.phase==='intent','resume_original_intent');
  need(!migratedPdf(db,c.request_id,op.operation_id),'edition_migration_pdf_already_fetched');
  need(!recoveryForOperation(db,c.request_id,op.operation_id),'archive_recovery_preserves_original_unknown');
  if(op.kind==='native'&&op.operation_key.startsWith('archive:')&&(/:(post|complete)$/.test(op.operation_key))){
   const hash=JSON.parse(op.input).archive_sha256;
   need(!db.prepare("SELECT 1 FROM research_archives WHERE request_id=? AND hash=? AND file_id='t4-sha256:'||hash").get(c.request_id,hash),'archive_already_received_on_host');
  }
  if(!budget)need(researchOperationDispatchValid(db,run,op,now),'research_deadline');
  const events=[];
  for(const event of db.prepare('SELECT source_ts,phase,reply_text FROM research_control_events WHERE reply_text IS NOT NULL').iterate()){
   const reply=JSON.parse(event.reply_text.slice('!ai-research control-receipt '.length));
   if((reply.dispatch_granted||reply.grant_expired)&&reply.operations?.some(item=>item.operation_id===op.operation_id))events.push({source_ts:event.source_ts,phase:event.phase,dispatch_granted:reply.dispatch_granted});
  }
  need(events.length>0&&events.every(event=>event.phase==='ready'||event.phase==='superseded'||event.phase==='sent'&&event.dispatch_granted===false),'resume_dispatch_not_proven_unstarted');
  if(budget&&op.kind!=='native'){
   const scope=activePageResearch(db,run,plan);
   need(budget.window.active&&scope.active&&(op.kind!=='model'||pageModelKeyAllowed(scope,op.operation_key)),'research_continuation_not_due');
   const windowStart=budget.window.start??budget.window.window_start??budget.window.not_before;
   const count=db.prepare('SELECT count(DISTINCT x.operation_id) AS n FROM research_recovery_operations x JOIN research_control_ops o ON o.operation_id=x.operation_id WHERE x.request_id=? AND x.window_start=? AND o.kind=? AND o.operation_key=? AND o.operation_id!=?').get(c.request_id,windowStart,op.kind,op.operation_key,op.operation_id).n;
   need(count<2,'research_window_attempts_exhausted');
   recordResearchRecoveryOperation(db,{operation_id:op.operation_id,request_id:c.request_id,grant_id:budget.grant_id,window_start:windowStart},now);
  }
  for(const event of events)if(event.phase==='ready')db.prepare("UPDATE research_control_events SET phase='superseded' WHERE source_ts=?").run(event.source_ts);
  grants=[{operation_id:op.operation_id,kind:op.kind,key:op.operation_key,input_sha256:op.input_hash}];
 }else if(c.action==='settle'){
  need(exact(c.args,'operation_id,outcome,elapsed_seconds,archive_sha256,file_sha256,native_result')&&string(c.args.operation_id,UUID)&&['acknowledged','unknown'].includes(c.args.outcome),'settle_fields');
  const op=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? AND operation_id=?').get(c.request_id,c.args.operation_id);need(op&&op.phase!=='acknowledged','operation_unsettled');
  need(!recoveryForOperation(db,c.request_id,op.operation_id),'archive_recovery_preserves_original_unknown');
  if(op.kind==='native'&&op.operation_key.startsWith('archive:')&&(/:(post|complete)$/.test(op.operation_key))){
   const hash=JSON.parse(op.input).archive_sha256;
   need(!db.prepare("SELECT 1 FROM research_archives WHERE request_id=? AND hash=? AND file_id='t4-sha256:'||hash").get(c.request_id,hash),'archive_already_received_on_host');
  }
  const elapsed=c.args.elapsed_seconds;need(elapsed===null||typeof elapsed==='number'&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=86400,'elapsed_evidence');
  const boundPdf=migratedPdf(db,c.request_id,op.operation_id);
  if(boundPdf)need(c.args.outcome==='acknowledged'&&c.args.file_sha256===boundPdf.result_sha256,'edition_migration_pdf_settlement');
  if(c.args.outcome==='acknowledged'){
   need(op.kind!=='model'||!JSON.parse(op.input)?.continuation_archive_sha256||elapsed!==null,'model_continuation_timing_required');
   if(op.kind==='native'){
    const input=JSON.parse(op.input),result=c.args.native_result;
    need(input.part===undefined||input.step!=='complete','native_report_part_requires_host_receipt');
    need(c.args.archive_sha256===null&&c.args.file_sha256===null&&elapsed===null&&exact(result,'file_id,source_ts,sha256,bytes')&&string(result.file_id,/^[A-Z0-9]{1,128}$/)&&result.sha256===input.sha256&&result.bytes===input.bytes,'native_safe_result');
    need(input.file_id===null||input.file_id===result.file_id,'native_result_file');
    need(['complete','submit'].includes(input.step)?string(result.source_ts,/^\d{10}\.\d{6}$/):result.source_ts===null,'native_result_source');
   }else{
    need(c.args.native_result===null,'research_result_kind');need(archive(db,c.request_id,c.args.archive_sha256).some(f=>f.sha256===c.args.file_sha256),'result_bytes_missing');
    const stored=commandArchive(db,run.request_id,c.args.archive_sha256,cache),file=stored?.byHash.get(c.args.file_sha256);
    let candidate;try{candidate=JSON.parse(file.data);}catch{}
    if(direct&&candidate?.status!=='not_dispatched'){
     const code=op.kind==='source'?'direct_source_result_binding':'direct_model_result_binding';
     need(candidate&&elapsed!==null&&candidate.elapsed_seconds===elapsed&&consumedDirectWork(db,run,op,candidate),code);
     if(op.kind==='model')need(['success','ok','partial','failed','timeout'].includes(candidate.stage_status??candidate.status),code);
     editorClockSettlement(db,run.request_id,op,candidate,stored,now);
    }
    if(direct&&op.kind==='source'&&candidate?.status!=='not_dispatched'){
     need(directSourceResultBound(db,op,candidate,elapsed),'direct_source_result_binding');
     need(directSourceArtifactsValid(db,op,candidate,stored),'direct_source_result_artifact');
    }
    if(boundPdf)need(stored.files.some(f=>f.path===followupPath(op.operation_id)),'edition_migration_pdf_settlement');
    const hasFollowup=stored.files.some(f=>f.path===followupPath(op.operation_id));
    if(op.kind==='source'&&!boundPdf&&requiresEditionMigration(plan)){
     // A regular settlement must preserve the frozen verifier's ability to read the response.
     const pdf=pdfFollowup(candidate,file.data);
     need(!hasFollowup&&(!pdf||frozenPdfEvidenceAvailable(db,c.request_id,pdf,hash=>commandArchive(db,c.request_id,hash,cache))),
      'edition_migration_required_before_pdf_settlement');
    }
    if(hasFollowup){
     need(budget&&op.kind==='source'&&candidate&&archivedFollowup(stored.files,candidate,file.data,{...op,elapsed_seconds:elapsed}),'source_archive_followup_binding');
     settlementCapabilities={archive_followup_version:ARCHIVE_FOLLOWUP_VERSION};
    }
    if(op.kind==='model'&&JSON.parse(op.input)?.continuation_archive_sha256){
     const preview={...op,phase:'acknowledged',elapsed_seconds:elapsed,result_archive:c.args.archive_sha256,result_file:c.args.file_sha256};
     need(candidate?.stage===op.operation_key&&candidate?.input_sha256===op.input_hash&&['success','failed'].includes(classifiedResult(db,run,preview,cache)?.outcome),'model_continuation_result_binding');
    }
    if(candidate?.status==='not_dispatched'){
     const preview={...op,phase:'acknowledged',elapsed_seconds:elapsed,result_archive:c.args.archive_sha256,result_file:c.args.file_sha256};
     const classification=classifiedResult(db,run,preview,cache);
     if(classification?.outcome==='not_dispatched'){
      const observation=JSON.parse(stored.byHash.get(candidate.observation_sha256).data);
      need(researchMicros(observation.observed_at)<=BigInt(now)*1000n,'source_not_dispatched_future');
      if(budget)settlementCapabilities={cancellation_settlement_version:CANCELLATION_SETTLEMENT_VERSION};
     }else need(!direct&&!isLayeredResearchPlan(plan)&&['success','failed'].includes(classification?.outcome),'source_not_dispatched_evidence');
    }
   }
  }else need(c.args.archive_sha256===null&&c.args.file_sha256===null&&elapsed===null&&c.args.native_result===null,'unknown_preserves_charge');
  const refund=op.elapsed_seconds===null&&elapsed!==null?op.reserved_seconds-elapsed:0;
  db.prepare('UPDATE research_control_ops SET phase=?,elapsed_seconds=?,result_archive=?,result_file=?,native_result=? WHERE operation_id=?').run(c.args.outcome,elapsed,c.args.archive_sha256,c.args.file_sha256,c.args.native_result?JSON.stringify(c.args.native_result):null,c.args.operation_id);
  db.prepare('UPDATE research_control_runs SET charged_seconds=charged_seconds-? WHERE request_id=?').run(refund,c.request_id);
 }else if(c.action==='page_permit'){
  need(exact(c.args,'publication_request_id,archive_sha256,bundle_sha256,audit_sha256')&&/^morning-\d{8}-r(?:[2-9]|[1-9][0-9]+)$/.test(c.args.publication_request_id)&&string(c.args.bundle_sha256,HASH)&&string(c.args.audit_sha256,HASH),'permit_fields');
  need(run.inputs_hash,'publication_bytes_missing');
  const pageProof=publicationEvidence(db,run,plan,c.args,now,cache,true);
  if(pageProof.cancellation_page_version)publicationCapabilities={cancellation_page_version:pageProof.cancellation_page_version};
  const round=currentPageRound(db,run.request_id);
  need(round?.request_id===c.args.publication_request_id,'page_current_round');
  const {publication_request_id,...binding}=c.args;
  const prior=round.permit?JSON.parse(round.permit):null;
  const permit={permit_id:prior?.permit_id??randomUUID(),request_id:publication_request_id,page_ids:pageProof.completed_pages,report_date:run.report_date,prompt_commit_sha:plan.prompt_commit_sha,publisher_scope_sha256:db.prepare('SELECT value FROM scope WHERE id=1').get().value,...binding};
  appendPagePermit(db,run,permit);
 }else if(c.action==='permit'){
  need(exact(c.args,'archive_sha256,bundle_sha256,audit_sha256')&&string(c.args.bundle_sha256,HASH)&&string(c.args.audit_sha256,HASH),'permit_fields');
  const files=archive(db,c.request_id,c.args.archive_sha256);need(run.inputs_hash&&files.some(f=>f.sha256===c.args.bundle_sha256)&&files.some(f=>f.sha256===c.args.audit_sha256),'publication_bytes_missing');
  const proof=publicationEvidence(db,run,plan,c.args,now,cache);
  if(proof.cancellation_page_version)publicationCapabilities={cancellation_page_version:proof.cancellation_page_version};
  if(run.permit){const prior=JSON.parse(run.permit);need(prior.bundle_sha256===c.args.bundle_sha256&&prior.audit_sha256===c.args.audit_sha256&&prior.archive_sha256===c.args.archive_sha256,'immutable_publication_permit');}
  else{
   const permit={permit_id:randomUUID(),request_id:c.request_id,report_date:run.report_date,prompt_commit_sha:plan.prompt_commit_sha,publisher_scope_sha256:db.prepare('SELECT value FROM scope WHERE id=1').get().value,...c.args};
   if(proof.editor_status_correction_sha256)permit.editor_status_correction_sha256=proof.editor_status_correction_sha256;
   db.prepare('UPDATE research_control_runs SET permit=? WHERE request_id=?').run(JSON.stringify(permit),c.request_id);
  }
 }
 const lease=run.owner_id===c.owner_id&&run.epoch===c.epoch&&run.lease_until>now?now+LEASE_MS:run.lease_until;
 db.prepare('UPDATE research_control_runs SET revision=revision+1,lease_until=? WHERE request_id=?').run(lease,c.request_id);
 const directGrant=direct&&grants.length?{
  transport:'t4_direct_control_v1',issued_at:(now/1000).toFixed(6),
  ...(grants.some(op=>op.kind==='source')?{source_dispatch_version:DIRECT_SOURCE_DISPATCH_VERSION}:{}),
  ...(c.action===EDITOR_RECOVERY_ACTION||(c.action==='reserve'&&c.args.editor_clock_version===DIRECT_EDITOR_CLOCK_VERSION)?
   {editor_clock_version:DIRECT_EDITOR_CLOCK_VERSION}:{}),
  ...(c.action===EDITOR_RECOVERY_ACTION?{replaces_command_id:c.args.original_command_id}:{}),
  dispatch_deadline_ms:grants.some(op=>op.kind!=='native')?(budget?.window.deadline??run.started_at+plan.limits.total_budget_seconds*1000):lease
 }:null;
 return {status:'committed',run:view(load(db,c.request_id)),page_round:currentPageRound(db,c.request_id),dispatch_granted:grants.length>0,operations:grants,...(directGrant?{direct_grant:directGrant}:{}),...(recovery?{recovery}: {}),...publicationCapabilities,...settlementCapabilities};
}
const DIRECT_CONTROL=Symbol('authenticated host control');
export function researchCommandReceipt(db,id,commandId){
 need(/^morning-\d{8}-r1$/.test(id)&&string(commandId,UUID),'receipt_identity');
 const prior=db.prepare('SELECT hash,result,bytes FROM research_control_commands WHERE request_id=? AND command_id=?').get(id,commandId);
 need(!prior||!['status','status_part','upload_status','receipt','archive_recovery_status'].includes(JSON.parse(Buffer.from(prior.bytes)).action),'receipt_requires_mutation');
 const original=prior?JSON.parse(prior.result):null;
 const directGrant=original?.dispatch_granted===true&&original.direct_grant?.transport==='t4_direct_control_v1';
 return {status:prior?'observed':'not_found',original_command_id:commandId,original_hash:prior?.hash??null,
  original_result:original?{...original,dispatch_granted:false}:null,
  ...(directGrant?{original_grant_receipt_sha256:digest(JSON.stringify({type:'control_observed',result:original})+'\n')}:{})};
}
function recoveredEditorGrant(db,id,operation){
 return db.prepare(`SELECT command_id FROM research_control_commands WHERE request_id=?
  AND json_extract(result,'$.direct_grant.replaces_command_id') IS NOT NULL
  AND json_extract(result,'$.operations[0].operation_id')=? LIMIT 1`).get(id,operation);
}
function isDirectDispatchGrant(action,kind,key){
 return action==='reserve'||action===EDITOR_RECOVERY_ACTION&&kind==='model'&&key==='editor';
}
function directSourcePreparation(db,operation){
 const entry=db.prepare('SELECT request_id,bytes,result FROM research_control_commands WHERE command_id=?').get(operation);
 return entry&&JSON.parse(Buffer.from(entry.bytes)).action==='direct_source_prepare'?entry:null;
}
function directDispatchRecorded(db,operation){
 const recorded=db.prepare('SELECT bytes FROM research_control_commands WHERE command_id=?');
 const entry=recorded.get(operation);
 const prepared=entry&&JSON.parse(Buffer.from(entry.bytes)).action==='direct_source_prepare';
 return !!((entry&&!prepared)||recorded.get(sourceStartId(operation)));
}
// Authoritative start evidence is written by the host, not by the archived worker result.
function consumedDirectWork(db,run,op,result){
 const read=db.prepare('SELECT bytes,result FROM research_control_commands WHERE request_id=? AND command_id=?');
 try{
  const staged=op.kind==='source'&&!!directSourcePreparation(db,op.operation_id);
  const row=read.get(run.request_id,staged?sourceStartId(op.operation_id):op.operation_id);
  if(!row)return false;
  const command=JSON.parse(Buffer.from(row.bytes)), receipt=JSON.parse(row.result);
  const reservation=read.get(run.request_id,command.command_id);
  if(!reservation||!isDirectDispatchGrant(JSON.parse(Buffer.from(reservation.bytes)).action,op.kind,op.operation_key))return false;
  const grant=JSON.parse(reservation.result);
  const expectedHash=digest(JSON.stringify({type:'control_observed',result:grant})+'\n');
  const sourceVersion=grant.direct_grant?.source_dispatch_version;
  return command.action===(staged?'direct_source_start':'direct_dispatch')&&command.request_id===run.request_id&&
   command.operation_id===op.operation_id&&command.receipt_hash===expectedHash&&
   receipt.status==='dispatch_consumed'&&receipt.command_id===command.command_id&&
   receipt.operation_id===op.operation_id&&receipt.receipt_hash===expectedHash&&
   receipt.kind===op.kind&&receipt.key===op.operation_key&&receipt.input_sha256===op.input_hash&&
   grant.dispatch_granted===true&&grant.direct_grant?.transport==='t4_direct_control_v1'&&
   (op.kind!=='source'||sourceVersion===undefined||staged&&sourceVersion===DIRECT_SOURCE_DISPATCH_VERSION)&&
   grant.run?.owner_id===op.owner_id&&grant.run.epoch===op.epoch&&
   grant.operations?.some(member=>member.operation_id===op.operation_id&&member.kind===op.kind&&
    member.key===op.operation_key&&member.input_sha256===op.input_hash)&&
   result.request_id===run.request_id&&result.operation_id===op.operation_id&&result.input_sha256===op.input_hash&&
   (result.grant_command_id===undefined||result.grant_command_id===command.command_id)&&
   (op.kind!=='model'||result.stage===op.operation_key);
 }catch(error){
  if(error instanceof SyntaxError||error instanceof TypeError)return false;
  throw error;
 }
}
function legacySingleStepSource(db,op,result){
 return result.artifacts===undefined&&!directSourcePreparation(db,op.operation_id);
}
function directSourceResultBound(db,op,result,elapsed){
 if(!result||elapsed===null||result.elapsed_seconds!==elapsed||!['ok','failed','timeout'].includes(result.status))return false;
 const current=result.transport==='node_https_v1'&&result.dispatch_started===true&&result.attempts_in_this_operation===1;
 const original=legacySingleStepSource(db,op,result)&&result.transport===undefined&&
  result.dispatch_started===undefined&&result.attempts_in_this_operation===undefined;
 if(!current&&!original)return false;
 try{return researchSourceIdentity({method:'GET',url:result.url}).hash===op.input_hash;}
 catch{return false;}
}
function directSourceArtifactsValid(db,op,result,stored){
 if(legacySingleStepSource(db,op,result)){
  // The original single-step archiver kept only the successful body.
  const path='role-evidence/'+op.operation_id+'/body';
  const body=stored.files.find(file=>file.path===path);
  if(result.status!=='ok')return !body&&result.body_sha256===undefined&&
   (result.content_sha256===undefined||result.content_sha256===digest(Buffer.alloc(0)));
  return !!body&&(body.data.length>0||result.transport===undefined)&&body.data.length===result.bytes&&result.body_sha256===body.sha256&&
   (result.transport===undefined&&result.content_sha256===undefined||result.content_sha256===body.sha256);
 }
 return ['response.body.bin','response.headers.bin'].every(name=>{
  const descriptor=result.artifacts?.[name],body=stored.byHash.get(descriptor?.sha256)?.data;
  return body&&body.length===descriptor.bytes&&(name!=='response.body.bin'||result.content_sha256===descriptor.sha256);
 });
}
function directSourceExpiry(db,operation){
 return db.prepare('SELECT request_id,result FROM research_control_commands WHERE command_id=?')
  .get(sourceStartId(operation,'expiry'));
}
function sourceStartId(operation,stage='start'){
 const value=digest('direct_source_'+stage+'_v1:'+operation);
 return value.slice(0,8)+'-'+value.slice(8,12)+'-4'+value.slice(13,16)+'-8'+value.slice(17,20)+'-'+value.slice(20,32);
}
export function consumeDirectDispatch(db,config,{id,command_id,operation_id,receipt_hash,operation='dispatch',editor_clock_version},now=Date.now()){
 need(['dispatch','source-prepare','source-start','source-expiry'].includes(operation),'direct_dispatch_action');
 need(assertResearchControl(db,config)&&directResearchArchiveRun(db,id),'direct_dispatch_scope');
 need(integer(now,1,Number.MAX_SAFE_INTEGER)&&now>=Number(config.research_control.activation_ts)*1000,'direct_dispatch_clock');
 need(string(command_id,UUID)&&string(operation_id,UUID)&&string(receipt_hash,HASH),'direct_dispatch_identity');
 db.exec('BEGIN IMMEDIATE');
 try{
  const original=db.prepare('SELECT bytes,result FROM research_control_commands WHERE request_id=? AND command_id=?').get(id,command_id);
  const grant=original&&JSON.parse(original.result);
  const member=grant?.operations?.find(o=>o.operation_id===operation_id);
  need(grant&&isDirectDispatchGrant(JSON.parse(Buffer.from(original.bytes)).action,member?.kind,member?.key)&&grant.dispatch_granted===true&&
   grant.direct_grant?.transport==='t4_direct_control_v1'&&
   digest(JSON.stringify({type:'control_observed',result:grant})+'\n')===receipt_hash,'direct_dispatch_grant');
  need(grant.direct_grant.editor_clock_version===editor_clock_version,'direct_editor_clock_client_required');
  const recovered=member?.kind==='model'&&member.key==='editor'&&recoveredEditorGrant(db,id,operation_id);
  need(!recovered||recovered.command_id===command_id,'direct_editor_grant_superseded');
  const run=load(db,id),op=db.prepare('SELECT * FROM research_control_ops WHERE request_id=? AND operation_id=?').get(id,operation_id);
  const expiring=operation==='source-expiry';
  need(member&&run&&op?.phase==='intent'&&['source','model'].includes(op.kind)&&member.kind===op.kind&&
   member.key===op.operation_key&&member.input_sha256===op.input_hash&&
   grant.run.owner_id===op.owner_id&&grant.run.epoch===op.epoch&&
   (expiring||run.owner_id===op.owner_id&&run.epoch===op.epoch),'direct_dispatch_fenced');
  const issued=Math.round(Number(grant.direct_grant.issued_at)*1000);
  const grantedExpiry=Math.min(issued+60000,grant.direct_grant.dispatch_deadline_ms,grant.run.lease_until);
  const executionDeadline=Math.min(grant.direct_grant.dispatch_deadline_ms,grant.run.lease_until,run.lease_until);
  const preparing=operation==='source-prepare',starting=operation==='source-start';
  const staged=grant.direct_grant.source_dispatch_version===DIRECT_SOURCE_DISPATCH_VERSION;
  if(preparing||starting||expiring)need(op.kind==='source','direct_source_dispatch_kind');
  if(op.kind==='source'&&staged)need(operation!=='dispatch','direct_source_requires_preparation');
  need(!directDispatchRecorded(db,operation_id),'direct_dispatch_consumed');
  const startId=sourceStartId(operation_id);
  const preparation=directSourcePreparation(db,operation_id);
  const preparationBytes=Buffer.from(JSON.stringify({action:'direct_source_prepare',request_id:id,command_id,operation_id,receipt_hash}));
  if(starting||expiring||(preparing&&preparation)){
   need(preparation?.request_id===id&&Buffer.from(preparation.bytes).equals(preparationBytes),'direct_source_preparation_binding');
  }else need(!preparation,'direct_source_already_prepared');
  if(expiring){
   // A subsequent owner may archive the original cancellation. Expiry can
   // only attest to the bound preparation and cannot grant a new dispatch.
   need(staged&&now>=issued,'direct_source_expiry_grant');
   const prior=directSourceExpiry(db,operation_id);
   let result;
   if(prior)result=JSON.parse(prior.result);
   else if(now<grantedExpiry)result={status:'source_preparation_live',retry_after_ms:grantedExpiry-now};
   else{
    need(db.prepare('SELECT count(*) n FROM research_control_commands').get().n<100000,'control_capacity');
    const bytes=Buffer.from(JSON.stringify({action:'direct_source_expiry',request_id:id,command_id,operation_id,receipt_hash}));
    result={...JSON.parse(preparation.result),status:'source_dispatch_expired',confirmed_at_ms:now};
    db.prepare('INSERT INTO research_control_commands VALUES(?,?,?,?,?)')
     .run(sourceStartId(operation_id,'expiry'),id,digest(bytes),bytes,JSON.stringify(result));
   }
   db.exec('COMMIT');
   return result;
  }
  need(now>=issued&&now<Math.min(grantedExpiry,executionDeadline)&&
   researchOperationDispatchValid(db,run,op,now)&&!directSourceExpiry(db,operation_id),'direct_dispatch_expired');
  if(preparing&&preparation){
   db.exec('COMMIT');
   return JSON.parse(preparation.result);
  }
  need(db.prepare('SELECT count(*) n FROM research_control_commands').get().n<100000,'control_capacity');
  const bytes=preparing?preparationBytes:Buffer.from(JSON.stringify({action:starting?'direct_source_start':'direct_dispatch',request_id:id,command_id,operation_id,receipt_hash}));
  const result={status:preparing?'source_dispatch_prepared':'dispatch_consumed',request_id:id,command_id,operation_id,receipt_hash,
   kind:op.kind,key:op.operation_key,input_sha256:op.input_hash,input:JSON.parse(op.input),
   reserved_seconds:op.reserved_seconds,command_transport:'t4_direct_control_v1',
   ...(preparing||starting?{preparation_command_id:operation_id,source_start_command_id:startId}:{}),
   ...(starting?{dispatch_committed_at_ms:now,execution_deadline_ms:executionDeadline}:{})};
  // Preparation occupies the legacy dispatch key, so an older server
  // also refuses to dispatch a prepared operation after a rollback.
  db.prepare('INSERT INTO research_control_commands VALUES(?,?,?,?,?)').run(starting?startId:operation_id,id,digest(bytes),bytes,JSON.stringify(result));
  db.exec('COMMIT');
  return result;
 }catch(error){db.exec('ROLLBACK');throw error;}
}
export function executeDirectResearchControl(db,config,bytes,now=Date.now(),{publicationCheck=null}={}){
 return executeResearchControl(db,config,bytes,now,{[DIRECT_CONTROL]:true,publicationCheck});
}
export function executeResearchControl(db,config,bytes,now=Date.now(),{onResult=()=>{},publicationCheck=null,[DIRECT_CONTROL]:direct=false}={}){
 need(assertResearchControl(db,config),'authority_disabled');const c=decodeResearchControl(bytes),hash=digest(bytes);
 need(canonicalRequestDate(c.request_id)>=config.research_control.first_report_date,'authority_date');need(integer(now,1,Number.MAX_SAFE_INTEGER),'authority_clock');
 db.exec('BEGIN IMMEDIATE');try{
  const read=['status','status_part','upload_status','receipt','archive_recovery_status'].includes(c.action);
  const optedIn=directResearchArchiveRun(db,c.request_id);
  const knownRun=!!load(db,c.request_id);
  // Reads can reconcile an old request; control ownership never crosses lanes.
  if(direct&&!read)need(now>=Number(config.research_control.activation_ts)*1000,'control_activation_not_due');
  if(!read)need(direct?optedIn||!knownRun&&c.action==='claim':!optedIn,'control_transport_mismatch');
  const prior=db.prepare('SELECT request_id,hash,result FROM research_control_commands WHERE command_id=?').get(c.command_id);
  if(prior){need(prior.hash===hash&&prior.request_id===c.request_id,'command_identity_conflict');const result={...JSON.parse(prior.result),replayed:true,dispatch_granted:false};onResult(result);db.exec('COMMIT');return result;}
  // Keep direct command history within the existing controlled system's scale.
  // Exact replays above and independent command receipt reads remain available.
  if(direct)need(db.prepare('SELECT count(*) n FROM research_control_commands').get().n<100000,'control_capacity');
  let result;db.exec('SAVEPOINT command');
  try{
   need(config.research_control.protocol==='repository_inputs_v1'||['status','status_part','upload_status','receipt'].includes(c.action),'authority_migration_required');
   if(['permit','page_permit'].includes(c.action)){const check=publicationChecks.get(publicationCheck);need(check?.command_hash===hash,'publication_validation_required');need(!check.code,check.code);}
   result=apply(db,c,now,config,hash,direct);
   if(direct&&!optedIn&&result.status==='claimed')
    selectDirectResearchArchiveInTransaction(db,{request_id:c.request_id,owner_id:c.owner_id,epoch:result.run.epoch},now);
   db.exec('RELEASE command');
  }catch(e){if(!e.researchControlCode)throw e;db.exec('ROLLBACK TO command; RELEASE command');result={status:'rejected',code:e.researchControlCode,run:view(load(db,c.request_id)),dispatch_granted:false};}
  result={command_id:c.command_id,command_sha256:hash,request_id:c.request_id,
   ...(direct?{command_transport:'t4_direct_control_v1'}:{}),...result};
  need(Buffer.byteLength(JSON.stringify(result))<=16000,'control_result_limit');
  db.prepare('INSERT INTO research_control_commands VALUES(?,?,?,?,?)').run(c.command_id,c.request_id,hash,bytes,JSON.stringify(result));onResult(result);db.exec('COMMIT');return result;
 }catch(e){db.exec('ROLLBACK');throw e;}
}
