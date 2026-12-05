import {archiveRecoveryEvidence} from './research-archive-recovery.mjs';
import {isRepositoryResearchPlan,isLayeredResearchPlan,operationBudget} from './research-budget.mjs';
// Private, immutable research checkpoints. This storage lane grants no research
// ownership, publication permission, or budget; those require separate policy.
import {digest} from './archive.mjs';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {acceptDataCommand,acceptReadCommand,canonicalRequestDate,reportDate,requireThat} from './report-handoff.mjs';
import {handoffScope,scopeDigest} from './handoff-state.mjs';
import {assertSubmission} from './slack-submission.mjs';
import {safeDiagnostic,recoveryDelay,isSlackWriteUnexecuted} from './handoff-recovery.mjs';
import {originalResearchArchiveUpload,settleResearchArchiveUpload} from './research-control-publication.mjs';
import {assertResearchOutputFiles} from './repository-research-inputs.mjs';

const HASH=/^[a-f0-9]{64}$/, UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const DIRECT=Symbol('authenticated direct archive');
const DIRECT_TABLE='research_direct_archive_runs';
export const DIRECT_RESEARCH_VERSION=1;
export const DIRECT_REVISION_VERSION=1;
export function validPublisherSource(db,row,detail){
 if(TS.test(row.source_ts))return detail.intake_transport!=='t4_direct_publication_v1';
 if(detail.intake_transport!=='t4_direct_publication_v1')return false;
 const original=row.id.replace(/-r[1-9]\d*$/,'-r1');
 if(detail.revision_command_id!==undefined)return original!==row.id&&UUID.test(detail.revision_command_id)&&
   row.source_ts==='t4-direct-revise:'+detail.revision_command_id&&directResearchArchiveRun(db,original);
 return original===row.id&&UUID.test(detail.permit_id??'')&&
   row.source_ts==='t4-direct-submit:'+detail.permit_id&&directResearchArchiveRun(db,row.id);
}
const TS=/^\d{10}\.\d{6}$/;
export const ARCHIVE_LIMIT=16*1024*1024, ARCHIVE_CHUNK=2048;
// Slack can split longer text into separate messages, breaking the authenticated
// JSON receipt. Include the envelope and base64 expansion in the wire bound.
const RECEIPT_LIMIT=4000;
const receiptText=(source_ts,result)=>'!ai-research receipt '+JSON.stringify({source_ts,...result});
const receiptFits=result=>Buffer.byteLength(receiptText('0000000000.000000',result))<=RECEIPT_LIMIT;
export const ARCHIVE_SCHEMA={
 research_archive_policy:'CREATE TABLE research_archive_policy(id INTEGER PRIMARY KEY CHECK(id=1),binding TEXT NOT NULL,evidence_reference TEXT NOT NULL)',
 research_archive_events:"CREATE TABLE research_archive_events(source_ts TEXT PRIMARY KEY,kind TEXT NOT NULL,request_id TEXT NOT NULL,hash TEXT NOT NULL,file_id TEXT,query TEXT,phase TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,last_attempt INTEGER NOT NULL DEFAULT 0,diagnostic TEXT,reply_text TEXT,reply_ts TEXT)",
 research_archives:'CREATE TABLE research_archives(command_id TEXT PRIMARY KEY,report_date TEXT NOT NULL,request_id TEXT NOT NULL,hash TEXT UNIQUE NOT NULL,previous_hash TEXT,manifest TEXT NOT NULL,bytes BLOB NOT NULL,source_ts TEXT UNIQUE NOT NULL,file_id TEXT NOT NULL)',
 research_archive_heads:'CREATE TABLE research_archive_heads(report_date TEXT PRIMARY KEY,hash TEXT NOT NULL)'
};
const keys=(v,wanted)=>v&&Object.keys(v).sort().join()===wanted.split(',').sort().join();
function rejectArchive(code,expected_head){
 const error=Error(code);error.researchRejection={stage:'research_archive',code,outcome:'rejected',...(expected_head!==undefined?{expected_head}: {})};throw error;
}
export function validateArchiveConfig(c){
 requireThat(keys(c,'generation,activation_ts,first_report_date')&&typeof c.generation==='string'&&UUID.test(c.generation)&&typeof c.activation_ts==='string'&&TS.test(c.activation_ts)&&reportDate(c.first_report_date),'Explicit research archive activation required');
 return c;
}
function binding(c){
 validateArchiveConfig(c.research_archive);
 requireThat(c.slack_submission&&c.durable_intake&&c.sender_user_app_id,'Research archive requires authenticated durable staging');
 requireThat(c.research_archive.activation_ts>=c.slack_submission.activation_ts&&c.research_archive.first_report_date>=c.slack_submission.first_report_date,'Research archive predates staging');
 const {generation,activation_ts,first_report_date}=c.research_archive;
 return JSON.stringify({generation,activation_ts,first_report_date,publisher_scope_sha256:scopeDigest(handoffScope(c)),submission_generation:c.slack_submission.generation});
}
export function assertResearchArchive(db,c){
 const rows=db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name LIKE 'research_archive%'").all();
 if(!c.research_archive){requireThat(!rows.length,'Installed research archive cannot be removed');return false;}
 assertSubmission(db,c);
 requireThat(rows.length===4&&rows.every(r=>r.sql===ARCHIVE_SCHEMA[r.name]),'Original research archive schema required');
 const policy=db.prepare('SELECT * FROM research_archive_policy').all();
 requireThat(policy.length===1&&policy[0].id===1&&policy[0].binding===binding(c),'Original research archive binding required');
 return true;
}
export function installResearchArchive(db,c,reference){
 const value=binding(c);assertSubmission(db,c);
 requireThat(typeof reference==='string'&&reference.length>0&&reference.length<=512,'Reviewed archive migration reference required');
 requireThat(!db.prepare("SELECT 1 FROM sqlite_master WHERE name LIKE 'research_archive%'").get(),'Research archive already exists; never reinstall');
 db.exec('BEGIN IMMEDIATE');try{
  for(const sql of Object.values(ARCHIVE_SCHEMA))db.exec(sql);
  db.prepare('INSERT INTO research_archive_policy VALUES(1,?,?)').run(value,reference);db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
export function decodeResearchArchive(bytes){
 requireThat(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=ARCHIVE_LIMIT,'Bounded research archive required');
 const v=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));
 requireThat(keys(v,'schema_version,command_id,request_id,report_date,previous_sha256,files')&&v.schema_version==='research_archive_v1'&&typeof v.command_id==='string'&&UUID.test(v.command_id)&&reportDate(v.report_date)&&v.request_id===`morning-${v.report_date.replaceAll('-','')}-r1`&&(v.previous_sha256===null||typeof v.previous_sha256==='string'&&HASH.test(v.previous_sha256)),'Exact research archive identity required');
 requireThat(Array.isArray(v.files)&&v.files.length>0&&v.files.length<=128,'Bounded research files required');
 const seen=new Set();let total=0;
 const files=v.files.map(f=>{
  requireThat(keys(f,'path,sha256,content_base64')&&typeof f.path==='string'&&f.path.length<=200&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_.-]+)*$/.test(f.path)&&f.path.split('/').every(x=>x!=='.'&&x!=='..')&&!seen.has(f.path)&&typeof f.sha256==='string'&&HASH.test(f.sha256)&&typeof f.content_base64==='string','Exact private research file required');
  seen.add(f.path);const data=Buffer.from(f.content_base64,'base64');
  requireThat(data.toString('base64')===f.content_base64&&data.length<=8*1024*1024&&digest(data)===f.sha256,'Research file bytes differ');
  total+=data.length;requireThat(total<=12*1024*1024,'Research checkpoint byte limit');
  return {path:f.path,sha256:f.sha256,bytes:data.length,data};
 });
 return {value:v,files,hash:digest(bytes)};
}
export function acceptResearchArchive(message,c,now,window){
 if(!c.research_archive)return null;
 const save=acceptDataCommand(message,c,'!ai-research save ',/^!ai-research save (morning-\d{8}-r1) ([a-f0-9]{64})$/,now,window);
 let result=save?{...save,kind:'save',query:null}:null;
 if(!result){
  const read=acceptReadCommand(message,c,'!ai-research read ',/^!ai-research read (morning-\d{8}-r1) ([a-f0-9-]{36}) (head|manifest|file|receipt) (head|[a-f0-9]{64}) (0|[1-9]\d{0,7})$/,now,window);
  if(!read)return null;
  const [,request_id,query_id,action,hash,offset]=read.match;
  requireThat(UUID.test(query_id)&&(action!=='head'||hash==='head'&&offset==='0')&&(!['file','receipt'].includes(action)||HASH.test(hash))&&(action!=='receipt'||offset==='0'),'Exact research read required');
  result={kind:'read',request_id,source_ts:read.source_ts,hash:read.hash,file_id:null,query:{query_id,action,hash,offset:Number(offset)}};
 }
 requireThat(canonicalRequestDate(result.request_id)>=c.research_archive.first_report_date&&result.source_ts>=c.research_archive.activation_ts,'Research command outside activation');
 return result;
}
// Queue in the same transaction as the existing fixed history checkpoint.
export function queueResearchArchive(db,event){
 const value={source_ts:event.source_ts,kind:event.kind,request_id:event.request_id,hash:event.hash,file_id:event.file_id??null,query:event.query?JSON.stringify(event.query):null};
 const prior=db.prepare('SELECT * FROM research_archive_events WHERE source_ts=?').get(value.source_ts);
 if(prior){requireThat(Object.entries(value).every(([k,v])=>prior[k]===v),'Original research envelope changed');return;}
 // Refuse new research work without rolling back unrelated report commands
 // or the shared history watermark. Existing commands retain their identity.
 if(db.prepare('SELECT count(*) n FROM research_archive_events').get().n>=100000)return {source_ts:event.source_ts,stage:'research_command',code:'research_command_capacity',outcome:'not_started',retryable:false};
 db.prepare('INSERT INTO research_archive_events(source_ts,kind,request_id,hash,file_id,query) VALUES(?,?,?,?,?,?)').run(...Object.values(value));
}
export function directResearchArchiveRun(db,id){
 return !!(db.prepare('SELECT 1 FROM sqlite_master WHERE type=\'table\' AND name=?').get(DIRECT_TABLE)&&
   db.prepare('SELECT 1 FROM research_direct_archive_runs WHERE request_id=?').get(id));
}
function directArchiveLease(db,auth,now){
 if(!keys(auth,'request_id,owner_id,epoch')||!Number.isSafeInteger(now)||now<1||
    typeof auth.request_id!=='string'||!UUID.test(auth.owner_id??'')||!Number.isSafeInteger(auth.epoch)||auth.epoch<1)
  rejectArchive('direct_archive_lease');
 const run=db.prepare('SELECT owner_id,epoch,lease_until,plan FROM research_control_runs WHERE request_id=?').get(auth.request_id);
 if(!run||run.owner_id!==auth.owner_id||run.epoch!==auth.epoch||run.lease_until<=now||
    !isRepositoryResearchPlan(JSON.parse(Buffer.from(run.plan))))
  rejectArchive('direct_archive_lease');
}
function archiveTransaction(db,fn){
 db.exec('BEGIN IMMEDIATE');
 try{const result=fn();db.exec('COMMIT');return result;}
 catch(error){db.exec('ROLLBACK');throw error;}
}
// An authenticated host adapter must call this only for a new edition. Never
// switch an edition that has already reserved the legacy upload path.
export function selectDirectResearchArchive(db,config,auth,now=Date.now()){
 if(!assertResearchArchive(db,config))rejectArchive('direct_archive_disabled');
 return archiveTransaction(db,()=>selectDirectResearchArchiveInTransaction(db,auth,now));
}
// Internal hook for the same SQLite transaction as a direct initial claim.
export function selectDirectResearchArchiveInTransaction(db,auth,now){
 directArchiveLease(db,auth,now);
 if(directResearchArchiveRun(db,auth.request_id))return {status:'selected'};
 if(db.prepare('SELECT 1 FROM research_archives WHERE request_id=? LIMIT 1').get(auth.request_id)||
    db.prepare("SELECT 1 FROM research_control_ops WHERE request_id=? AND kind='native' AND operation_key GLOB 'archive:*' LIMIT 1").get(auth.request_id)||
    db.prepare("SELECT 1 FROM research_archive_events WHERE request_id=? AND kind='save' LIMIT 1").get(auth.request_id))
  rejectArchive('direct_archive_legacy_in_use');
 db.exec('CREATE TABLE IF NOT EXISTS research_direct_archive_runs(request_id TEXT PRIMARY KEY NOT NULL)');
 db.prepare('INSERT INTO research_direct_archive_runs VALUES(?)').run(auth.request_id);
 return {status:'selected'};
}
// Called only inside the authenticated T4 adapter, after reading a bounded body.
// Return a durable receipt only after the original evidence ledger commits.
export function receiveDirectResearchArchive(db,config,auth,sha256,bytes,now=Date.now()){
 if(!assertResearchArchive(db,config))rejectArchive('direct_archive_disabled');
 const {value,hash}=decodeResearchArchive(bytes);
 if(value.request_id!==auth?.request_id||hash!==sha256)rejectArchive('archive_envelope_mismatch');
 return archiveTransaction(db,()=>{
  directArchiveLease(db,auth,now);
  if(!directResearchArchiveRun(db,auth.request_id))rejectArchive('direct_archive_not_selected');
  const source_ts='t4-direct:'+value.command_id,file_id='t4-direct-sha256:'+hash;
  const receipt=storeResearchArchive(db,{request_id:auth.request_id,hash,source_ts,file_id},bytes,{[DIRECT]:true});
  return {...receipt,request_id:auth.request_id,bytes:bytes.length,transport:'t4_direct_archive_v1'};
 });
}
export function storeResearchArchive(db,event,bytes,{hostCompletionFile=null,[DIRECT]:direct=false}={}){
 let decoded;try{decoded=decodeResearchArchive(bytes);}catch{rejectArchive('invalid_archive');}
 const {value,files,hash}=decoded;
 if(hash!==event.hash||value.request_id!==event.request_id)rejectArchive('archive_envelope_mismatch');
 if(directResearchArchiveRun(db,event.request_id)!==direct)rejectArchive('archive_transport_mismatch');
 const prior=db.prepare('SELECT hash,file_id,source_ts FROM research_archives WHERE command_id=? OR hash=?').all(value.command_id,hash);
 if(prior.length){
  if(prior.length!==1||prior[0].hash!==hash)rejectArchive('archive_command_id_conflict');
  const existing=prior[0];
  if(existing.source_ts.startsWith('t4-receipt:')&&existing.source_ts.includes(':complete:')){
   const proof=verifiedHostProvenance(db,existing,hash);
   if(!proof?.original_completion_operation_id)rejectArchive('invalid_stored_host_archive');
   if(event.file_id!==proof.original_slack_file||!TS.test(event.source_ts))rejectArchive('archive_original_upload');
   // The worker verified the authenticated Slack share and the exact bytes
   // before calling storage. Preserve that event separately from host custody.
   const slack_completion={source_ts:event.source_ts,file_id:event.file_id,archive_sha256:hash,
    operation_id:proof.original_completion_operation_id,outcome:'observed'};
   return {hash,command_id:value.command_id,already_stored:true,...proof,slack_completion};
  }
  return {hash,command_id:value.command_id,already_stored:true};
 }
 // Repository inputs are recoverable references, never new private checkpoint
 // files. Retain historical archives unchanged, including replay receipts.
 if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_control_runs'").get()){
  const run=db.prepare('SELECT plan FROM research_control_runs WHERE request_id=?').get(value.request_id);
  const plan=run?JSON.parse(Buffer.from(run.plan)):null;
  if(isRepositoryResearchPlan(plan)){
   try{assertResearchOutputFiles(plan,files);}catch{rejectArchive('repository_inputs_must_be_references');}
  }
 }
 let originalUpload=null;
 if(direct){
  if(hostCompletionFile!==null)rejectArchive('archive_transport_mismatch');
 }else if(hostCompletionFile!==null){
  const proof=pendingHostCompletion(db,event.request_id,hash,hostCompletionFile,bytes.length);
  if(!proof||event.file_id!=='t4-sha256:'+hash||!event.source_ts.includes(':complete:'+proof.post.operation_id+':'+proof.complete.operation_id+':'))
   rejectArchive('archive_original_upload');
 }else{
  try{originalUpload=originalResearchArchiveUpload(db,event,bytes.length);}
  catch(e){if(e.researchPublicationRejection)rejectArchive(e.researchPublicationRejection);throw e;}
 }
 const head=db.prepare('SELECT hash FROM research_archive_heads WHERE report_date=?').get(value.report_date);
 if((head?.hash??null)!==value.previous_sha256){
  const parent=value.previous_sha256?db.prepare('SELECT request_id FROM research_archives WHERE hash=?').get(value.previous_sha256):null;
  if(value.previous_sha256&&!parent){
   const error=Error('archive_parent_unavailable');
   error.researchDeferred={stage:'research_archive',code:'archive_parent_unavailable',outcome:'not_stored',
    expected_head:head?.hash??null,missing_parent_sha256:value.previous_sha256,
    request_id:event.request_id,child_sha256:hash,file_id:event.file_id,source_ts:event.source_ts};
   throw error;
  }
  if(parent&&parent.request_id!==value.request_id)rejectArchive('archive_parent_scope_conflict');
  rejectArchive('archive_predecessor_conflict',head?.hash??null);
 }
 if(db.prepare('SELECT count(*) n FROM research_archives WHERE report_date=?').get(value.report_date).n>=256)rejectArchive('archive_checkpoint_capacity');
 if(db.prepare('SELECT coalesce(sum(length(bytes)),0) n FROM research_archives').get().n+bytes.length>2*1024*1024*1024)rejectArchive('archive_storage_capacity');
 const manifest=JSON.stringify(files.map(({data,...f})=>f));
 db.prepare('INSERT INTO research_archives VALUES(?,?,?,?,?,?,?,?,?)').run(value.command_id,value.report_date,value.request_id,hash,value.previous_sha256,manifest,bytes,event.source_ts,event.file_id);
 db.prepare('INSERT INTO research_archive_heads VALUES(?,?) ON CONFLICT(report_date) DO UPDATE SET hash=excluded.hash').run(value.report_date,hash);
 settleResearchArchiveUpload(db,event,bytes.length,originalUpload);
 return {hash,command_id:value.command_id,already_stored:false};
}
// Host custody does not resolve Slack delivery. An existing POST may be retained
// only when its original intent binds the same ticket and bytes, with no completion.
export function originalUncertainHostPost(db,request,hash,file,byteLength){
 const key='archive:'+hash+':';
 const ops=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='native' AND operation_key IN (?,?)").all(request,key+'post',key+'complete');
 if(!ops.length)return null;
 const [post]=ops, input=post.input;
 if(ops.length!==1||post.operation_key!==key+'post'||!UUID.test(post.operation_id)||
    !['intent','unknown'].includes(post.phase)||post.native_result!==null||digest(input)!==post.input_hash)return false;
 let value;
 try{value=JSON.parse(input);}catch{return false;}
 return keys(value,'archive_sha256,permit_id,step,file_id,source_ts,bytes,sha256')&&value.step==='post'&&
  value.permit_id===null&&value.source_ts===null&&value.archive_sha256===hash&&value.sha256===hash&&
  value.file_id===file&&value.bytes===byteLength?post:false;
}
// This lane keeps the acknowledged POST and the unresolved complete intent intact.
export function pendingHostCompletion(db,request,hash,file,byteLength){
 const key='archive:'+hash+':';
 const ops=db.prepare("SELECT * FROM research_control_ops WHERE request_id=? AND kind='native' AND operation_key IN (?,?)").all(request,key+'post',key+'complete');
 const post=ops.find(op=>op.operation_key===key+'post');
 const complete=ops.find(op=>op.operation_key===key+'complete');
 if(ops.length!==2||!post||!complete||post.phase!=='acknowledged'||complete.phase!=='intent'||complete.native_result!==null)return null;
 try{
  const valid=(op,step)=>{
   const v=JSON.parse(op.input);
   return UUID.test(op.operation_id)&&digest(op.input)===op.input_hash&&
    keys(v,'archive_sha256,permit_id,step,file_id,source_ts,bytes,sha256')&&
    v.step===step&&v.archive_sha256===hash&&v.sha256===hash&&v.permit_id===null&&
    v.file_id===file&&v.source_ts===null&&v.bytes===byteLength;
  };
  const result=JSON.parse(post.native_result);
  if(!valid(post,'post')||!valid(complete,'complete')||!keys(result,'file_id,source_ts,sha256,bytes')||
     result.file_id!==file||result.source_ts!==null||result.sha256!==hash||result.bytes!==byteLength)return null;
  const prefix='!ai-research control-receipt ';
  const grants=db.prepare(`SELECT e.source_ts,e.reply_ts,e.reply_text,c.command_id,c.hash,c.bytes,c.result
    FROM research_control_events e JOIN research_control_commands c
      ON c.command_id=e.command_id AND c.hash=e.hash AND c.bytes=e.bytes
    WHERE c.request_id=? AND e.phase='sent' AND json_extract(CAST(c.bytes AS TEXT),'$.action') IN ('reserve','resume')
       AND c.result LIKE ?`).iterate(request,'%'+complete.operation_id+'%');
  for(const row of grants){
   if(!TS.test(row.source_ts)||!TS.test(row.reply_ts)||row.reply_ts<=row.source_ts||!row.reply_text?.startsWith(prefix))continue;
   const cmd=JSON.parse(Buffer.from(row.bytes)),saved=JSON.parse(row.result);
   const {source_ts,...reply}=JSON.parse(row.reply_text.slice(prefix.length));
   const reserve=cmd.action==='reserve'&&cmd.owner_id===complete.owner_id&&cmd.epoch===complete.epoch&&
    cmd.args.operations?.some(op=>keys(op,'operation_id,kind,key,input_sha256,input,max_seconds')&&
      op.operation_id===complete.operation_id&&op.kind==='native'&&op.key===key+'complete'&&
      op.input_sha256===complete.input_hash&&op.max_seconds===0&&isDeepStrictEqual(op.input,JSON.parse(complete.input)));
   const resume=cmd.action==='resume'&&cmd.epoch>=complete.epoch&&keys(cmd.args,'operation_id')&&
    cmd.args.operation_id===complete.operation_id;
   if((!reserve&&!resume)||source_ts!==row.source_ts||digest(row.bytes)!==row.hash||!isDeepStrictEqual(saved,reply)||
      cmd.command_id!==row.command_id||cmd.request_id!==request||!UUID.test(cmd.owner_id)||!Number.isInteger(cmd.epoch)||
      saved.command_id!==row.command_id||saved.command_sha256!==row.hash||saved.request_id!==request||
      saved.status!=='committed'||saved.dispatch_granted!==true||saved.replayed||saved.grant_expired||
      saved.run?.request_id!==request||saved.run?.owner_id!==cmd.owner_id||saved.run?.epoch!==cmd.epoch||
      !saved.operations?.some(op=>keys(op,'operation_id,kind,key,input_sha256')&&op.operation_id===complete.operation_id&&op.kind==='native'&&op.key===key+'complete'&&op.input_sha256===complete.input_hash))continue;
   return {post,complete,replyTs:row.reply_ts,issuerOwner:cmd.owner_id,issuerEpoch:cmd.epoch};
  }
 }catch{return null;}
 return null;
}
export function hostCompletionProvenance({post,complete},file){
 return {original_slack_file:file,original_post_operation_id:post.operation_id,original_post_outcome:'acknowledged',
  original_completion_operation_id:complete.operation_id,original_completion_outcome:'unconfirmed'};
}
function hostProvenance(row,hash){
 if(!row||!row.file_id?.startsWith('t4-sha256:')&&!row.source_ts?.startsWith('t4-receipt:'))return null;
 if(row.file_id!=='t4-sha256:'+hash||!row.source_ts?.startsWith('t4-receipt:')||row.source_ts==='t4-receipt:')return {status:'rejected',code:'invalid_host_archive_provenance'};
 return {transport:'t4_host_archive',host_receipt_id:row.source_ts};
}
let receiptGuard;
export function verifiedHostProvenance(db,metadata,hash){
 const provenance=hostProvenance(metadata,hash);
 if(!provenance?.transport)return provenance;
 const row=db.prepare('SELECT * FROM research_archives WHERE hash=?').get(hash);
 const invalid={status:'rejected',code:'invalid_stored_host_archive'};
 if(!row||row.file_id!==metadata.file_id||row.source_ts!==metadata.source_ts)return invalid;
 receiptGuard??=readFileSync(new URL('../deployment/host-archive-guard.sql',import.meta.url),'utf8').replaceAll('\r\n','\n').trim();
 if(db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='host_archive_native_guard'").get()?.sql!==receiptGuard)return invalid;
 const key='archive:'+hash+':';
 const ticket=db.prepare("SELECT operation_id,input,input_hash,native_result FROM research_control_ops WHERE request_id=? AND kind='native' AND operation_key=? AND phase='acknowledged'").get(row.request_id,key+'ticket');
 if(!ticket||!UUID.test(ticket.operation_id)||digest(ticket.input)!==ticket.input_hash)return invalid;
 const chain=db.prepare(`WITH RECURSIVE ancestry(hash,previous_hash) AS (
   SELECT r.hash,r.previous_hash FROM research_archive_heads h JOIN research_archives r ON r.hash=h.hash
   WHERE h.report_date=:day AND r.report_date=:day AND r.request_id=:request
   UNION SELECT r.hash,r.previous_hash FROM ancestry a JOIN research_archives r ON r.hash=a.previous_hash
   WHERE r.report_date=:day AND r.request_id=:request)
   SELECT max(hash=:hash) AS contains_archive,max(previous_hash IS NULL) AS has_root FROM ancestry`).get({day:row.report_date,request:row.request_id,hash});
 if(!chain.contains_archive||!chain.has_root)return invalid;
 let archive;
 let manifest,input,result;
 try{
  archive=decodeResearchArchive(Buffer.from(row.bytes));manifest=JSON.parse(row.manifest);
  input=JSON.parse(ticket.input);result=JSON.parse(ticket.native_result);
 }catch{return invalid;}
 if(input?.step!=='ticket'||input.sha256!==hash||input.archive_sha256!==hash||input.bytes!==row.bytes.length||
    input.permit_id!==null||input.file_id!==null||input.source_ts!==null||result?.sha256!==hash||result.bytes!==row.bytes.length||
    result.source_ts!==null||typeof result.file_id!=='string'||!/^F[A-Z0-9]+$/.test(result.file_id))return invalid;
 const completion=row.source_ts.includes(':complete:')?pendingHostCompletion(db,row.request_id,hash,result.file_id,row.bytes.length):null;
 const post=completion?null:originalUncertainHostPost(db,row.request_id,hash,result.file_id,row.bytes.length);
 if(post===false||completion&&(!keys(input,'archive_sha256,permit_id,step,file_id,source_ts,bytes,sha256')||
     !keys(result,'file_id,source_ts,sha256,bytes')))return invalid;
 const prefix='t4-receipt:'+ticket.operation_id+':'+(completion?
  'complete:'+completion.post.operation_id+':'+completion.complete.operation_id+':':post?post.operation_id+':':'');
 const timestamp=row.source_ts.slice(prefix.length),millis=Date.parse(timestamp);
 if(!row.source_ts.startsWith(prefix)||!Number.isFinite(millis)||new Date(millis).toISOString()!==timestamp)return invalid;
 if(post)Object.assign(provenance,{original_post_operation_id:post.operation_id,original_post_outcome:'unknown'});
 if(completion)Object.assign(provenance,hostCompletionProvenance(completion,result.file_id));
 const {value,files}=archive;
 const validManifest=Array.isArray(manifest)&&manifest.length===files.length&&manifest.every((entry,i)=>
  keys(entry,'path,sha256,bytes')&&entry.path===files[i].path&&entry.sha256===files[i].sha256&&entry.bytes===files[i].bytes);
 return archive.hash===hash&&value.command_id===row.command_id&&value.request_id===row.request_id&&
  value.report_date===row.report_date&&value.previous_sha256===row.previous_hash&&validManifest?provenance:invalid;
}
export function verifyStoredHostArchives(db){
 const rows=db.prepare("SELECT hash,file_id,source_ts FROM research_archives WHERE file_id GLOB 't4-sha256:*' OR source_ts GLOB 't4-receipt:*'");
 for(const row of rows.iterate())requireThat(verifiedHostProvenance(db,row,row.hash)?.transport==='t4_host_archive','invalid_stored_host_archive');
}
function storedSlackCompletion(db,request,hash,host){
 const prefix='!ai-research receipt ';
 const candidates=db.prepare(`SELECT source_ts,reply_text FROM research_archive_events
  WHERE request_id=? AND hash=? AND file_id=? AND kind='save'
  AND phase IN ('ready','sending','unknown','sent') AND coalesce(json_extract(diagnostic,'$.outcome'),'')<>'rejected'
  AND reply_text LIKE ? ORDER BY source_ts`).iterate(request,hash,host.original_slack_file,prefix+'%');
 for(const event of candidates){
  const receipt=JSON.parse(event.reply_text.slice(prefix.length));
  const canonical={source_ts:event.source_ts,file_id:host.original_slack_file,archive_sha256:hash,
   operation_id:host.original_completion_operation_id,outcome:'observed'};
  if(receipt.request_id===request&&receipt.source_ts===event.source_ts&&receipt.status==='stored'&&
     receipt.transport==='t4_host_archive'&&receipt.host_receipt_id===host.host_receipt_id&&
     TS.test(event.source_ts)&&isDeepStrictEqual(receipt.slack_completion,canonical))return canonical;
 }
 return null;
}
export function readResearchArchive(db,id,q,{direct=false}={}){
 requireThat(keys(q,'query_id,action,hash,offset')&&UUID.test(q.query_id)&&['head','manifest','file','receipt'].includes(q.action)&&Number.isSafeInteger(q.offset)&&q.offset>=0,'Exact research query required');
 const day=canonicalRequestDate(id),head=db.prepare('SELECT hash FROM research_archive_heads WHERE report_date=?').get(day)?.hash??null;
 const common={request_id:id,report_date:day,query_id:q.query_id,head_sha256:head};
 if(q.action==='head')return {...common,status:head?'stored':'not_found'};
 if(q.action==='receipt'){
  const row=db.prepare('SELECT command_id,source_ts,file_id FROM research_archives WHERE request_id=? AND hash=?').get(id,q.hash);
  const host=verifiedHostProvenance(db,row,q.hash);
  if(host?.status==='rejected')return {...common,archive_sha256:q.hash,...host};
  const direct=row?.source_ts==='t4-direct:'+row?.command_id&&row?.file_id==='t4-direct-sha256:'+q.hash&&directResearchArchiveRun(db,id);
  const stored=host?{command_id:row.command_id,...host}:direct?{command_id:row.command_id,transport:'t4_direct_archive_v1',receipt_id:row.source_ts}:row;
  const events=db.prepare("SELECT source_ts,phase,diagnostic FROM research_archive_events WHERE kind='save' AND request_id=? AND hash=? ORDER BY source_ts DESC LIMIT 8").all(id,q.hash).map(r=>({...r,diagnostic:r.diagnostic?JSON.parse(r.diagnostic):null}));
  const completion=host?.original_completion_operation_id?storedSlackCompletion(db,id,q.hash,host):null;
  return {...common,archive_sha256:q.hash,status:stored?'stored':events.length?events.every(r=>r.diagnostic?.outcome==='rejected')?'rejected':'pending':'not_found',stored:stored??null,
   ...(completion?{slack_completion:completion}:{}),events,...(db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_control_commands'").get()?{recovery:archiveRecoveryEvidence(db,id,q.hash)}:{})};
 }
 const hash=q.hash==='head'?head:q.hash;
 const row=hash?db.prepare('SELECT command_id,previous_hash,manifest,source_ts,file_id FROM research_archives WHERE request_id=? AND hash=?').get(id,hash):null;
 if(q.action==='manifest'){
  if(!row)return {...common,archive_sha256:hash,status:'not_found'};
  const provenance=verifiedHostProvenance(db,row,hash)??{archive_source_ts:row.source_ts,file_id:row.file_id};
  if(provenance.status==='rejected')return {...common,archive_sha256:hash,...provenance};
  const files=JSON.parse(row.manifest);
  if(q.offset>files.length)return {...common,archive_sha256:hash,status:'rejected',code:'invalid_manifest_offset'};
  const result={...common,archive_sha256:hash,command_id:row.command_id,previous_sha256:row.previous_hash,...provenance,files:[],next_offset:null};
  for(let index=q.offset;index<Math.min(files.length,q.offset+32);index++){
   const page={...result,files:[...result.files,files[index]],next_offset:index+1<files.length?index+1:null};
   if(!receiptFits(page))break;
   result.files=page.files;result.next_offset=page.next_offset;
  }
  requireThat(q.offset===files.length||result.files.length>0,'Manifest entry exceeds receipt bound');
  return result;
 }
 // File hashes are restricted to this request; no arbitrary host path access.
 const entries=db.prepare('SELECT hash,manifest FROM research_archives WHERE request_id=?').all(id);
 const owner=entries.find(r=>JSON.parse(r.manifest).some(f=>f.sha256===q.hash));
 if(!owner)return {...common,sha256:q.hash,status:'not_found'};
 const packet=db.prepare('SELECT bytes FROM research_archives WHERE hash=?').get(owner.hash);
 const f=decodeResearchArchive(Buffer.from(packet.bytes)).files.find(f=>f.sha256===q.hash);
 if(q.offset>f.bytes||q.offset%ARCHIVE_CHUNK!==0)return {...common,sha256:q.hash,status:'rejected',code:'invalid_file_offset'};
 const chunk=f.data.subarray(q.offset,q.offset+(direct?64*1024:ARCHIVE_CHUNK));
 return {...common,sha256:f.sha256,total_bytes:f.bytes,offset:q.offset,content_base64:chunk.toString('base64'),chunk_sha256:digest(chunk),next_offset:q.offset+chunk.length<f.bytes?q.offset+chunk.length:null};
}
function readyHostReply(db,row){
 const text=row.reply_text,prefix='!ai-research receipt ';
 if(row.kind!=='read'||!text?.startsWith(prefix)||!text.includes('t4-'))return text;
 const query=JSON.parse(row.query),result=JSON.parse(text.slice(prefix.length));
 if(result.request_id!==row.request_id||result.source_ts!==row.source_ts||result.query_id!==query.query_id)return text;
 const record=query.action==='manifest'?result:query.action==='receipt'?result.stored:null;
 if(!record||(!Object.hasOwn(record,'file_id')&&!Object.hasOwn(record,'archive_source_ts')))return text;
 const source=query.action==='manifest'?'archive_source_ts':'source_ts';
 const cached={file_id:record.file_id,source_ts:record[source]};
 let provenance=hostProvenance(cached,result.archive_sha256);
 if(provenance?.transport){
  const bound=db.prepare('SELECT request_id FROM research_archives WHERE hash=?').get(result.archive_sha256);
  provenance=bound?.request_id===row.request_id&&(query.hash==='head'||query.hash===result.archive_sha256)?
   verifiedHostProvenance(db,cached,result.archive_sha256):{status:'rejected',code:'invalid_stored_host_archive'};
 }
 if(!provenance)return text;
 if(provenance.status==='rejected')return receiptText(row.source_ts,{request_id:row.request_id,query_id:query.query_id,
  archive_sha256:result.archive_sha256,report_date:result.report_date,head_sha256:result.head_sha256,...provenance});
 delete record.file_id;delete record[source];Object.assign(record,provenance);
 return receiptText(row.source_ts,result);
}
export async function advanceResearchArchive(state,c,slack,now=Date.now()){
 const db=state.db;if(!assertResearchArchive(db,c))return;
 // An uncertain advisory reply never prevents later queries of committed data.
 const row=db.prepare("SELECT * FROM research_archive_events WHERE phase IN ('pending','ready') AND next_at<=? ORDER BY last_attempt,source_ts LIMIT 1").get(now);
 if(!row)return;
 db.prepare('UPDATE research_archive_events SET last_attempt=? WHERE source_ts=?').run(now,row.source_ts);
 try{
  if(row.phase==='pending'){
   let result;
   if(row.kind==='save'){
    // Production writes require the one original host operation before file
    // retrieval. Historical readback remains available without a new claim.
    if(!c.research_control||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='research_control_runs'").get())rejectArchive('original_research_authority_required');
    const run=db.prepare('SELECT plan FROM research_control_runs WHERE request_id=?').get(row.request_id);
    if(!run||!isRepositoryResearchPlan(JSON.parse(Buffer.from(run.plan))))rejectArchive('original_repository_plan_required');
    const op=db.prepare("SELECT input,phase FROM research_control_ops WHERE request_id=? AND operation_key=? AND kind='native'").get(row.request_id,'archive:'+row.hash+':complete');
    if(!op||!['intent','unknown','acknowledged'].includes(op.phase))rejectArchive('original_archive_operation_required');
    const input=JSON.parse(op.input);
    if(input.permit_id!==null||input.file_id!==row.file_id||input.sha256!==row.hash)rejectArchive('original_archive_operation_mismatch');
    const message=await slack.exactPublish(row.source_ts);
    const original=acceptResearchArchive(message,c,now,{from:c.research_archive.activation_ts,to:row.source_ts});
    requireThat(original&&['kind','request_id','hash','file_id'].every(k=>original[k]===row[k]),'Original research file source changed');
    const bytes=await slack.download(row,{name:'ai-brief-research-archive.json',limit:ARCHIVE_LIMIT});
    db.exec('BEGIN IMMEDIATE');try{
     result=storeResearchArchive(db,row,bytes);
     const text='!ai-research receipt '+JSON.stringify({request_id:row.request_id,source_ts:row.source_ts,status:'stored',...result});
     db.prepare("UPDATE research_archive_events SET phase='ready',reply_text=?,diagnostic=NULL WHERE source_ts=?").run(text,row.source_ts);db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
   }else{
    result=readResearchArchive(db,row.request_id,JSON.parse(row.query));
    const text=receiptText(row.source_ts,result);
    requireThat(Buffer.byteLength(text)<=RECEIPT_LIMIT,'Bounded research receipt required');
    db.prepare("UPDATE research_archive_events SET phase='ready',reply_text=?,diagnostic=NULL WHERE source_ts=?").run(text,row.source_ts);
   }
  }else if(row.phase==='ready'){
   const text=readyHostReply(db,row);
   if(text!==row.reply_text)db.prepare("UPDATE research_archive_events SET reply_text=? WHERE source_ts=? AND phase='ready'").run(text,row.source_ts);
  }
  const ready=db.prepare('SELECT reply_text FROM research_archive_events WHERE source_ts=?').get(row.source_ts);
  slack.assertReady?.('chat.postMessage');
  db.prepare("UPDATE research_archive_events SET phase='sending' WHERE source_ts=?").run(row.source_ts);
  try{
   const ts=await slack.controlReceipt(row.source_ts,ready.reply_text);requireThat(TS.test(ts),'Research receipt timestamp required');
   db.prepare("UPDATE research_archive_events SET phase='sent',reply_ts=? WHERE source_ts=?").run(ts,row.source_ts);
  }catch(e){
   db.prepare('UPDATE research_archive_events SET phase=? WHERE source_ts=?').run(isSlackWriteUnexecuted(e)?'ready':'unknown',row.source_ts);throw e;
  }
 }catch(e){
  if(e.researchRejection||e.slackFileRejection==='invalid_metadata'){
   const diagnostic=e.researchRejection??{stage:'research_archive',code:'invalid_file_metadata',outcome:'rejected'};
   const text='!ai-research receipt '+JSON.stringify({request_id:row.request_id,source_ts:row.source_ts,status:'rejected',archive_sha256:row.hash,...diagnostic});
   db.prepare("UPDATE research_archive_events SET phase='ready',next_at=0,diagnostic=?,reply_text=? WHERE source_ts=?").run(JSON.stringify(diagnostic),text,row.source_ts);
   return;
  }
  const diagnostic=e.researchDeferred??safeDiagnostic(e,'research_archive');
  const transportFailure=diagnostic.stage.startsWith('slack.')||diagnostic.retryable||['ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','ABORT_ERR'].includes(diagnostic.code);
  if(transportFailure&&!e.researchDeferred&&row.phase==='pending'&&row.kind==='save'&&row.diagnostic){
   const previous=JSON.parse(row.diagnostic);
   const parent=previous.code==='archive_parent_unavailable'?previous:previous.verified_parent;
   if(parent?.missing_parent_sha256&&parent.request_id===row.request_id&&parent.child_sha256===row.hash&&
      parent.file_id===row.file_id&&parent.source_ts===row.source_ts)diagnostic.verified_parent=parent;
  }
  // Keep an already-decided storage rejection if its advisory reply is lost.
  db.prepare("UPDATE research_archive_events SET attempts=attempts+1,next_at=?,diagnostic=CASE WHEN json_extract(diagnostic,'$.outcome')='rejected' THEN diagnostic ELSE ? END WHERE source_ts=?").run(Math.max(now+recoveryDelay(row.attempts+1),diagnostic.retry_at??0),JSON.stringify(diagnostic),row.source_ts);
  return {source_ts:row.source_ts,...diagnostic};
 }
}
