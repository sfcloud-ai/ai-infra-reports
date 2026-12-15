import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

export const DIRECT_EDITOR_CLOCK_VERSION=1;
export const EDITOR_CLOCK_ACTION='direct_editor_clock_commit_v1';
export const EDITOR_RECOVERY_ACTION='recover_editor';
const hex=/^[0-9a-f]{64}$/;
const ns=/^[0-9]{1,20}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const requireClock=ok=>{
 if(!ok)throw Object.assign(Error('direct_editor_clock_binding'),{researchControlCode:'direct_editor_clock_binding'});
};

export function editorClockId(operation,phase){
 const h=digest('brief-editor-clock-v1:'+operation+':'+phase);
 return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
}

function read(db,id,key){
 return db.prepare('SELECT hash,bytes,result FROM research_control_commands WHERE request_id=? AND command_id=?').get(id,key);
}
function record(db,id,operation,phase){
 const key=editorClockId(operation,phase),row=read(db,id,key);
 if(!row)return null;
 const command=JSON.parse(Buffer.from(row.bytes)), receipt=JSON.parse(row.result);
 requireClock(row.hash===digest(row.bytes)&&command.action===EDITOR_CLOCK_ACTION&&command.phase===phase&&
  command.request_id===id&&command.operation_id===operation&&command.command_id===key&&receipt.command_id===key&&
  receipt.status==='editor_clock_committed'&&receipt.request_id===id&&receipt.operation_id===operation&&
  receipt.phase===phase&&receipt.clock_base64===command.clock_base64);
 const raw=Buffer.from(command.clock_base64,'base64');
 requireClock(receipt.clock_sha256===digest(raw));
 return {raw,receipt,value:JSON.parse(raw)};
}
function dispatchFor(db,id,operation){
 const row=read(db,id,operation), command=row&&JSON.parse(Buffer.from(row.bytes));
 if(command?.action!=='direct_dispatch')return null;
 const grantRow=read(db,id,command.command_id),grant=grantRow&&JSON.parse(grantRow.result);
 if(grant?.direct_grant?.editor_clock_version!==DIRECT_EDITOR_CLOCK_VERSION)return null;
 const dispatch=JSON.parse(row.result);
 const receiptHash=digest(JSON.stringify({type:'control_observed',result:grant})+'\n');
 requireClock(row.hash===digest(row.bytes)&&grantRow.hash===digest(grantRow.bytes)&&['reserve',EDITOR_RECOVERY_ACTION].includes(JSON.parse(Buffer.from(grantRow.bytes)).action)&&
  grant.command_id===command.command_id&&grant.request_id===id&&command.request_id===id&&command.operation_id===operation&&command.receipt_hash===receiptHash&&
  dispatch.status==='dispatch_consumed'&&dispatch.key==='editor'&&dispatch.kind==='model'&&dispatch.receipt_hash===receiptHash&&
  dispatch.request_id===id&&dispatch.operation_id===operation&&dispatch.command_id===grant.command_id&&
  grant.dispatch_granted===true&&grant.operations.some(o=>o.operation_id===operation&&o.kind==='model'&&o.key==='editor'&&o.input_sha256===dispatch.input_sha256));
 return {grant,dispatch};
}
const same=(a,b,keys)=>keys.every(k=>a[k]===b[k]);

export function commitEditorClock(db,id,commandId,request,now){
 const {action,request_id,command_id,operation_id,phase,clock_base64,execution_secret}=request;
 requireClock(action===EDITOR_CLOCK_ACTION&&request_id===id&&command_id===commandId&&
  uuid.test(operation_id??'')&&['start','finish'].includes(phase)&&commandId===editorClockId(operation_id,phase)&&
  Object.keys(request).length===7&&typeof clock_base64==='string'&&hex.test(execution_secret??''));
 const raw=Buffer.from(clock_base64,'base64'),sample=JSON.parse(raw);
 requireClock(clock_base64===raw.toString('base64')&&raw.length<=2500&&sample?.stage==='editor'&&sample.request_id===id&&sample.operation_id===operation_id);
 db.exec('BEGIN IMMEDIATE');
 try{
  const authority=dispatchFor(db,id,operation_id);
  requireClock(authority);
  const {grant,dispatch}=authority,execution=digest(execution_secret);
  const original=phase==='finish'?record(db,id,operation_id,'start'):null;
  const start=phase==='start'?sample:original?.value;
  requireClock(start?.clock==='node_hrtime_v1'&&start.host_clock_version===DIRECT_EDITOR_CLOCK_VERSION&&
   start.execution_sha256===execution&&start.grant_command_id===dispatch.command_id&&start.grant_revision===grant.run.revision&&start.epoch===grant.run.epoch&&
   start.input_sha256===dispatch.input_sha256&&start.reserved_seconds===dispatch.reserved_seconds&&ns.test(start.start_monotonic_ns??'')&&
   isDeepStrictEqual(start.native_dispatch,dispatch));
  const began=Date.parse(start.started_at);
  requireClock(Number.isFinite(began));
  if(phase==='finish'){
   const finished=Date.parse(sample.finished_at);
   requireClock(original&&sample.stage_start_sha256===original.receipt.clock_sha256&&ns.test(sample.end_monotonic_ns??'')&&Number.isFinite(finished));
   const elapsed=Number(BigInt(sample.end_monotonic_ns)-BigInt(start.start_monotonic_ns))/1e9;
   requireClock(elapsed===sample.elapsed_seconds&&elapsed>0&&elapsed<=start.reserved_seconds&&finished>=began&&
    Math.abs((finished-began)/1000-elapsed)<=1);
  }
  const prior=record(db,id,operation_id,phase);
  if(prior){
   requireClock(prior.raw.equals(raw));
   db.exec('COMMIT');
   return {...prior.receipt,replayed:true};
  }
  const run=db.prepare('SELECT owner_id,epoch,lease_until FROM research_control_runs WHERE request_id=?').get(id);
  const op=db.prepare('SELECT phase,owner_id,epoch FROM research_control_ops WHERE request_id=? AND operation_id=?').get(id,operation_id);
  const issued=Math.round(Number(grant.direct_grant.issued_at)*1000);
  const deadline=phase==='start'?Math.min(grant.direct_grant.dispatch_deadline_ms,now+start.reserved_seconds*1000):
   original.receipt.execution_deadline_ms;
  const latest=phase==='start'?Math.min(grant.run.lease_until,issued+60000):deadline;
  requireClock(run&&same(run,grant.run,['owner_id','epoch'])&&op?.phase==='intent'&&same(op,run,['owner_id','epoch'])&&
   now>=(original?.receipt.committed_at_ms??issued)&&now<Math.min(run.lease_until,latest,deadline)&&
   db.prepare('SELECT count(*) n FROM research_control_commands').get().n<100000);
  // The process-only finish credential is never stored in a command or receipt.
  const saved=Buffer.from(JSON.stringify({action,request_id,command_id,operation_id,phase,clock_base64}));
  const receipt={status:'editor_clock_committed',command_transport:'t4_direct_control_v1',request_id:id,operation_id,
   command_id:commandId,phase,clock_base64,clock_sha256:digest(raw),committed_at_ms:now,execution_deadline_ms:deadline,
   lease_until_ms:run.lease_until,dispatch_granted:false};
  db.prepare('INSERT INTO research_control_commands VALUES(?,?,?,?,?)').run(commandId,id,digest(saved),saved,JSON.stringify(receipt));
  db.exec('COMMIT');
  return receipt;
 }catch(error){db.exec('ROLLBACK');throw error;}
}

// A host deadline measures how long the attempt stayed open. It is never
// a worker finish sample and cannot authorize publication of a draft.
export function editorTimeoutResult(startReceipt){
 const start=JSON.parse(Buffer.from(startReceipt.clock_base64,'base64'));
 return {
  request_id:start.request_id,operation_id:start.operation_id,stage:'editor',
  input_sha256:start.input_sha256,grant_command_id:start.grant_command_id,
  stage_start_sha256:startReceipt.clock_sha256,stage_status:'timeout',status:'timeout',
  error:'editor_host_deadline_without_finish',dispatch_started:true,
  committed_at_ms:startReceipt.committed_at_ms,execution_deadline_ms:startReceipt.execution_deadline_ms,
  elapsed_seconds:(startReceipt.execution_deadline_ms-startReceipt.committed_at_ms)/1000
 };
}

export function editorClockSettlement(db,id,op,result,stored,now){
 if(op.kind!=='model'||op.operation_key!=='editor'||!dispatchFor(db,id,op.operation_id))return;
 const start=record(db,id,op.operation_id,'start'),finish=record(db,id,op.operation_id,'finish');
 const prefix='editor/'+op.operation_id+'/stage-';
 requireClock(start&&stored.files.some(f=>f.path===prefix+'start.json'&&Buffer.from(f.data).equals(start.raw)));
 if(!finish){
  requireClock(now>=start.receipt.execution_deadline_ms&&
   !stored.files.some(f=>f.path===prefix+'finish.json')&&
   isDeepStrictEqual(result,editorTimeoutResult(start.receipt)));
  return;
 }
 requireClock(stored.files.some(f=>f.path===prefix+'finish.json'&&Buffer.from(f.data).equals(finish.raw))&&
  result.start_monotonic_ns===start.value.start_monotonic_ns&&result.started_at===start.value.started_at&&
  same(result,finish.value,['finished_at','end_monotonic_ns','elapsed_seconds']));
}
