import {validResearchStageSources} from './research-stage-input.mjs';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {open,readFile,stat,unlink} from 'node:fs/promises';
import {uptime} from 'node:os';
import {dirname,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {createInterface} from 'node:readline';
import {DIRECT_EDITOR_CLOCK_VERSION,EDITOR_CLOCK_ACTION,editorClockId} from './editor-clock.mjs';

const ID=/^morning-\d{8}-r1$/;
const REVISION=/^morning-\d{8}-r(?:[2-9]|[1-9][0-9]{1,3})$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HASH=/^[0-9a-f]{64}$/;
const DEST=/^[A-Za-z0-9][A-Za-z0-9.-]{0,79}$/;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function need(ok,message){if(!ok)throw Error(message);}
export class DirectDispatchNotStarted extends Error {}
export class DirectSourceNotDispatched extends Error {
 constructor(record){super('stale_direct_dispatch');this.record=record;}
}
async function boundedFile(path,limit){
 need(isAbsolute(path??''),'absolute_input_required');
 const meta=await stat(path);
 need(meta.isFile()&&meta.size>0&&meta.size<=limit,'bounded_input_required');
 const data=await readFile(path);
 need(data.length===meta.size,'input_size_changed');return data;
}
export function sshDirectRequest(host,args,input,timeout=["day","submit","revise"].includes(args[0])?75000:45000){
 need(DEST.test(host??'')&&args.every(x=>/^[a-zA-Z0-9-]+$/.test(x)),'invalid_direct_target_or_argument');
 return new Promise((resolve,reject)=>{
  const child=spawn('ssh',['-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ForwardAgent=no',
   '-o','ClearAllForwardings=yes','-o','ConnectTimeout=10',host,'brief-direct',...args],
   {stdio:['pipe','pipe','ignore'],windowsHide:true,timeout});
  const chunks=[];let size=0;
  child.stdout.on('data',b=>{size+=b.length;if(size>128*1024){child.kill();return;}chunks.push(b);});
  child.stdin.on('error',()=>{}); // A closed pipe does not establish the remote outcome.
  child.once('error',reject);
  child.once('close',(code,signal)=>{
   try{
    need(!signal&&size>0&&size<=128*1024,'direct_result_unknown');
    const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(code!==0)need(result.status==='not_started'||result.status==='not_confirmed','direct_result_unknown');
    resolve(result);
   }catch(error){reject(error);}
  });
  child.stdin.end(input);
 });
}
const elapsedClock=()=>uptime()*1000;
const wire=r=>JSON.stringify({type:'control_observed',result:r})+'\n';
export function requireLiveDirectGrant(r,elapsedMs){
 const stamp=r.direct_grant?.issued_at;
 const issued=/^\d{10}\.\d{6}$/.test(stamp??'')?Number(stamp)*1000:NaN;
 const deadline=Math.min(issued+60000,r.run?.lease_until,r.direct_grant?.dispatch_deadline_ms);
 need(r.dispatch_granted===true&&!r.replayed&&!r.grant_expired&&
  r.direct_grant?.transport==='t4_direct_control_v1'&&Number.isSafeInteger(r.run?.lease_until)&&
  Number.isFinite(issued)&&Number.isSafeInteger(r.direct_grant.dispatch_deadline_ms)&&
  Number.isFinite(elapsedMs)&&elapsedMs>=0&&elapsedMs<deadline-issued,'stale_direct_dispatch');
}
function bindDispatchReceipt(receipt,status,r,member,receiptHash){
 need(receipt?.status===status&&receipt.request_id===r.request_id&&receipt.operation_id===member.operation_id&&
  receipt.command_id===r.command_id&&receipt.receipt_hash===receiptHash&&
  ['source','model'].includes(receipt.kind)&&receipt.kind===member.kind&&receipt.key===member.key&&
  receipt.input_sha256===member.input_sha256&&Number.isInteger(receipt.reserved_seconds)&&receipt.reserved_seconds>0,
  'direct_dispatch_not_confirmed');
}
const SOURCE_GATE_ATTEMPTS=3,SOURCE_GATE_RETRY_MS=250;
function lockBusy(receipt){
 return receipt?.status==='not_started'&&receipt.code==='handoff_lock_busy'&&receipt.retryable===true;
}
function expiredPreparedSource(bytes,r,preparation,localStopAt,expiry){
 const observedAt=expiry?.confirmed_at_ms??localStopAt;
 const observation={artifact_kind:'local_dispatch_observation_not_settlement',status:'not_dispatched_grant_expired',
  request_id:r.request_id,operation_ids:[preparation.operation_id],dispatch_started:false,source_requests:0,
  command_id:r.command_id,receipt_ts:r.direct_grant.issued_at,observed_at:new Date(observedAt).toISOString(),
  source_preparation:preparation,
  ...(expiry?{local_stop_at:new Date(localStopAt).toISOString(),source_expiry:expiry}:{})};
 const result={schema_version:'source_not_dispatched_v1',request_id:r.request_id,operation_id:preparation.operation_id,
  url:preparation.input.url,input_sha256:preparation.input_sha256,status:'not_dispatched',dispatch_started:false,
  source_requests:0,elapsed_seconds:null,reserved_seconds:preparation.reserved_seconds,
  observation_sha256:hash(JSON.stringify(observation)+'\n'),grant_command_id:r.command_id,
  grant_receipt_ts:r.direct_grant.issued_at,grant_receipt_sha256:hash(bytes),grant_transport:r.direct_grant.transport};
 return {result,observation,grant_base64:bytes.toString('base64')};
}
async function confirmStoppedSource(bytes,r,stop,{host,request,wait}){
 const {operation_id,source_preparation:preparation}=stop;
 const receiptHash=hash(bytes),localStopAt=Date.parse(stop.local_stop_at);
 const member=r.operations?.find(o=>o.operation_id===operation_id);
 need(member?.kind==='source'&&UUID.test(operation_id??'')&&UUID.test(r.command_id??'')&&
  stop.request_id===r.request_id&&stop.grant_command_id===r.command_id&&
  stop.grant_receipt_sha256===receiptHash&&Number.isFinite(localStopAt)&&
  preparation?.preparation_command_id===operation_id&&UUID.test(preparation.source_start_command_id??'')&&
  preparation.input?.method==='GET'&&typeof preparation.input.url==='string','direct_source_stop_binding');
 bindDispatchReceipt(preparation,'source_dispatch_prepared',r,member,receiptHash);
 if(r.direct_grant.source_dispatch_version===undefined)return expiredPreparedSource(bytes,r,preparation,localStopAt);
 const identity=[r.request_id,r.command_id,operation_id,receiptHash];
 let expiry=await request(host,['source-expiry',...identity]);
 if(expiry?.status==='source_preparation_live'){
  need(Number.isSafeInteger(expiry.retry_after_ms)&&expiry.retry_after_ms>0&&expiry.retry_after_ms<=60000,
   'direct_source_expiry_not_confirmed');
  await wait(expiry.retry_after_ms+50);
  expiry=await request(host,['source-expiry',...identity]);
 }
 bindDispatchReceipt(expiry,'source_dispatch_expired',r,member,receiptHash);
 need(expiry.preparation_command_id===operation_id&&expiry.source_start_command_id===preparation.source_start_command_id&&
  Number.isSafeInteger(expiry.confirmed_at_ms),'direct_source_expiry_not_confirmed');
 return expiredPreparedSource(bytes,r,preparation,localStopAt,expiry);
}
async function authorizeDirectOperation(grantPath,timingPath,operation,{host,request=sshDirectRequest,monotonic=elapsedClock,wall=Date.now,expected,beforeClaim,onSourceStopped,wait=delay,prepareSource=false}={}){
 need(UUID.test(operation??'')&&DEST.test(host??''),'invalid_direct_dispatch_args');
 const bytes=await boundedFile(grantPath,32768),timing=JSON.parse(await boundedFile(timingPath,4096));
 const envelope=JSON.parse(bytes),r=envelope.result;
 need(envelope.type==='control_observed'&&ID.test(r?.request_id??'')&&UUID.test(r?.command_id??'')&&
  timing.receipt_sha256===hash(bytes)&&r.operations?.some(o=>o.operation_id===operation),'direct_operation_binding');
 const elapsed=monotonic()-timing.request_started_ms,wallElapsed=wall()-timing.wall_started_ms;
 // Uptime is shared by local roles; wall time is only a continuity check
 // across reboot / clock change, never used as the host epoch.
 need(Number.isFinite(wallElapsed)&&Math.abs(elapsed-wallElapsed)<=2000,'direct_clock_discontinuity');
 requireLiveDirectGrant(r,elapsed+1000);
 const member=r.operations.find(o=>o.operation_id===operation);
 if(expected)need(member.kind===expected.kind&&member.input_sha256===expected.input_sha256&&
  (expected.key===undefined||member.key===expected.key)&&
  (expected.requestId===undefined||r.request_id===expected.requestId),'direct_executor_input_binding');
 requireLiveDirectGrant(r,monotonic()-timing.request_started_ms+1000);
 if(beforeClaim)await beforeClaim();
 requireLiveDirectGrant(r,monotonic()-timing.request_started_ms+1000);
 const identity=[r.request_id,r.command_id,operation,timing.receipt_sha256];
 let authorize=()=>requireLiveDirectGrant(r,monotonic()-timing.request_started_ms+1000);
 const hosted=r.direct_grant.editor_clock_version===DIRECT_EDITOR_CLOCK_VERSION;
 if(hosted)need(!prepareSource&&member.kind==='model'&&member.key==='editor','editor_host_clock_unconfirmed');
 const claim=[prepareSource?'source-prepare':'dispatch',...identity,...(hosted?['editor-clock-v1']:[])];
 let receipt=await request(host,claim);
 // Retry only an explicit rejection before the host touched this source.
 for(let attempt=1;prepareSource&&lockBusy(receipt)&&attempt<SOURCE_GATE_ATTEMPTS;attempt++){
  await wait(SOURCE_GATE_RETRY_MS);
  try{authorize();}
  catch(error){
   if(error.message==='stale_direct_dispatch')throw new DirectDispatchNotStarted(error.message);
   throw error;
  }
  receipt=await request(host,claim);
 }
 if(lockBusy(receipt))throw new DirectDispatchNotStarted('handoff_lock_busy');
 if(prepareSource){
  bindDispatchReceipt(receipt,'source_dispatch_prepared',r,member,timing.receipt_sha256);
  need(member.kind==='source'&&receipt.preparation_command_id===operation&&
   UUID.test(receipt.source_start_command_id??'')&&receipt.source_start_command_id!==operation&&
   receipt.input?.method==='GET'&&typeof receipt.input.url==='string','direct_dispatch_not_confirmed');
  const startId=receipt.source_start_command_id;
  const preparation=receipt;
  // Only a confirmed pre-lock rejection permits another attempt at the same
  // preparation. A lost start reply skips this branch and remains unknown.
  for(let attempt=0;;attempt++){
   const elapsed=monotonic()-timing.request_started_ms,localStopAt=wall();
   need(Math.abs(elapsed-(localStopAt-timing.wall_started_ms))<=2000,'direct_clock_discontinuity');
   try{requireLiveDirectGrant(r,elapsed);}
   catch{
    const stop={request_id:r.request_id,operation_id:operation,
     grant_command_id:r.command_id,grant_receipt_sha256:timing.receipt_sha256,
     local_stop_at:new Date(localStopAt).toISOString(),source_preparation:preparation};
    if(onSourceStopped)await onSourceStopped(stop);
    throw new DirectSourceNotDispatched(await confirmStoppedSource(bytes,r,stop,{host,request,wait}));
   }
   if(attempt===SOURCE_GATE_ATTEMPTS)throw new DirectDispatchNotStarted('handoff_lock_busy');
   receipt=await request(host,['source-start',...identity]);
   if(!lockBusy(receipt))break;
   await wait(SOURCE_GATE_RETRY_MS);
  }
  const issued=Number(r.direct_grant.issued_at)*1000;
  const committed=receipt?.dispatch_committed_at_ms,executionDeadline=receipt?.execution_deadline_ms;
  need(receipt?.preparation_command_id===operation&&receipt.source_start_command_id===startId&&
   Number.isSafeInteger(committed)&&Number.isSafeInteger(executionDeadline)&&
   committed>=Math.round(issued)&&committed<Math.min(issued+60000,executionDeadline)&&
   executionDeadline<=Math.min(r.run.lease_until,r.direct_grant.dispatch_deadline_ms),'direct_dispatch_not_confirmed');
  // T4 committed start within the short claim window. Its reply can arrive
  // after that window, but a source can never start after its lease/window.
  authorize=()=>{
   const elapsed=monotonic()-timing.request_started_ms;
   need(Math.abs(elapsed-(wall()-timing.wall_started_ms))<=2000,'direct_clock_discontinuity');
   need(elapsed>=0&&elapsed+1000<executionDeadline-issued,'stale_direct_dispatch');
  };
 }
 bindDispatchReceipt(receipt,'dispatch_consumed',r,member,timing.receipt_sha256);
 return {authorize,context:{...receipt,grant:r}};
}
export async function runDirectOperation(grantPath,timingPath,operation,run,options){
 need(typeof run==='function','direct_executor_required');
 const {authorize,context}=await authorizeDirectOperation(grantPath,timingPath,operation,options);
 authorize();
 // The trusted executor starts the actual fetch/model call synchronously here.
 return run(context,authorize);
}
function editorClockFields(context,wall){
 return {
  clock:'node_hrtime_v1',stage:'editor',request_id:context.request_id,operation_id:context.operation_id,
  grant_command_id:context.command_id,grant_revision:context.grant.run.revision,epoch:context.grant.run.epoch,
  input_sha256:context.input_sha256,reserved_seconds:context.reserved_seconds,
  started_at:new Date(wall()).toISOString(),start_monotonic_ns:process.hrtime.bigint().toString()
 };
}
async function syncClockParent(path){
 // Node cannot open a directory handle for fsync on Windows.
 if(process.platform==='win32')return;
 const directory=await open(dirname(path),'r');
 try{await directory.sync();}
 finally{await directory.close();}
}
function editorFinishSample(id,bytes,wall){
 const original=JSON.parse(bytes);
 need(original?.clock==='node_hrtime_v1'&&original.stage==='editor'&&original.request_id===id&&
  UUID.test(original.operation_id??'')&&/^[0-9]{1,20}$/.test(original.start_monotonic_ns??''),'editor_stage_clock_binding');
 const end=process.hrtime.bigint(), elapsed=Number(end-BigInt(original.start_monotonic_ns))/1e9;
 need(elapsed>0&&elapsed<=original.reserved_seconds,'editor_stage_clock_outside_grant');
 const finished=wall(),wallElapsed=(finished-Date.parse(original.started_at))/1000;
 need(wallElapsed>=0&&Math.abs(wallElapsed-elapsed)<=1,'editor_stage_clock_discontinuity');
 return {stage:'editor',request_id:id,operation_id:original.operation_id,stage_start_sha256:hash(bytes),
  end_monotonic_ns:end.toString(),finished_at:new Date(finished).toISOString(),elapsed_seconds:elapsed};
}
async function writeEditorClock(destination,bytes,recovery=false){
 let file;
 try{file=await open(destination,'wx',0o600);}
 catch(error){
  if(recovery&&error.code==='EEXIST'&&(await boundedFile(destination,32768)).equals(bytes))return;
  throw error;
 }
 try{await file.writeFile(bytes);await file.sync();}
 finally{await file.close();}
 await syncClockParent(destination);
}
function observedEditorClock(receipt,id,operation,phase){
 const raw=Buffer.from(receipt?.clock_base64??'','base64');
 need(receipt?.status==='editor_clock_committed'&&receipt.command_transport==='t4_direct_control_v1'&&
  receipt.request_id===id&&receipt.operation_id===operation&&receipt.phase===phase&&
  receipt.command_id===editorClockId(operation,phase)&&receipt.dispatch_granted===false&&
  receipt.clock_base64===raw.toString('base64')&&raw.length<=2500&&receipt.clock_sha256===hash(raw)&&
  Number.isSafeInteger(receipt.committed_at_ms)&&Number.isSafeInteger(receipt.execution_deadline_ms)&&
  Number.isSafeInteger(receipt.lease_until_ms)&&receipt.committed_at_ms<Math.min(receipt.execution_deadline_ms,receipt.lease_until_ms),
  'editor_host_clock_unconfirmed');
 const sample=JSON.parse(raw);
 need(sample.request_id===id&&sample.operation_id===operation&&sample.stage==='editor','editor_host_clock_unconfirmed');
 return raw;
}
async function sendEditorClock(round,id,operation,phase,bytes,secret){
 const command=editorClockId(operation,phase);
 const body=Buffer.from(JSON.stringify({action:EDITOR_CLOCK_ACTION,request_id:id,command_id:command,operation_id:operation,
  phase,clock_base64:bytes.toString('base64'),execution_secret:secret}));
 const receipt=await round(['control',id,command,String(body.length)],body);
 need(observedEditorClock(receipt,id,operation,phase).equals(bytes)&&!receipt.replayed,'editor_host_clock_unconfirmed');
 return receipt;
}
export async function directClient(host,args,request=sshDirectRequest,monotonic=elapsedClock,wall=Date.now,clockSession=null){
 const [op,id,first,second,third,...rest]=args;
 need(DEST.test(host??'')&&(ID.test(id??'')||['revise','publication'].includes(op)&&REVISION.test(id??''))&&(['editor-claim','research-claim','submit'].includes(op)||rest.length===0),'invalid_direct_client_args');
 const round=(a,body)=>request(host,a,body);
 if(op==='editor-finish'){
  need(args.length===4&&isAbsolute(first??'')&&isAbsolute(second??''),'invalid_direct_client_args');
  const bytes=await boundedFile(first,32768);
  need(JSON.parse(bytes).host_clock_version===undefined,'editor_finish_requires_original_session');
  const timing=editorFinishSample(id,bytes,wall);
  await writeEditorClock(second,JSON.stringify(timing)+'\n');
  return timing;
 }
 if(op==='editor-clock-recover'){
  need(args.length===5&&UUID.test(first??'')&&isAbsolute(second??'')&&isAbsolute(third??'')&&second!==third,'invalid_direct_client_args');
  const receipts={};
  for(const [phase,destination] of [['start',second],['finish',third]]){
   const tag=randomUUID(),key=editorClockId(first,phase);
   const observation=await round(['command-receipt',id,tag,key]);
   need(observation?.request_id===id&&observation.query_id===tag&&observation.original_command_id===key,'editor_host_clock_unconfirmed');
   if(observation.status==='not_found')break;
   need(observation.status==='observed','editor_host_clock_unconfirmed');
   const original=observation.original_result;
   const bytes=observedEditorClock(original,id,first,phase);
   if(phase==='finish')need(JSON.parse(bytes).stage_start_sha256===receipts.start.clock_sha256,'editor_host_clock_unconfirmed');
   await writeEditorClock(destination,bytes,true);
   receipts[phase]=original;
  }
  return {status:receipts.finish?'editor_clock_recovered':receipts.start?'editor_clock_start_only':'editor_clock_not_found',
   request_id:id,operation_id:first,dispatch_granted:false,receipts};
 }
 if(op==='source-stop-recover'){
  need(args.length===4,'invalid_direct_client_args');
  const bytes=await boundedFile(first,32768),stop=JSON.parse(await boundedFile(second,8192));
  const {type,result:r}=JSON.parse(bytes);
  need(type==='control_observed'&&r?.request_id===id&&r.dispatch_granted===true&&!r.replayed&&!r.grant_expired&&
   r.direct_grant?.transport==='t4_direct_control_v1'&&r.direct_grant.source_dispatch_version===1&&
   stop&&typeof stop==='object'&&!Array.isArray(stop),'direct_source_stop_binding');
  // Recovery only asks for expiry evidence. It cannot send source-start or GET.
  return confirmStoppedSource(bytes,r,stop,{host,request,wait:delay});
 }
 if(['editor-claim','research-claim'].includes(op)){
  const stage=op==='editor-claim'?'editor':'research';
  const [grant,timing,operation,input,extra]=args.slice(2);
  const editor=stage==='editor',payload=editor?undefined:extra;
  need((!editor&&args.length===6||args.length===7)&&UUID.test(operation??'')&&
   [grant,timing,input,...(editor?[extra]:[])].every(p=>isAbsolute(p??'')),'invalid_direct_client_args');
  const bytes=await boundedFile(input,512*1024),frozen=JSON.parse(bytes);
  const clockVersion=editor?JSON.parse(await boundedFile(grant,32768)).result?.direct_grant?.editor_clock_version:undefined;
  const hosted=clockVersion!==undefined;
  if(hosted)need(clockVersion===DIRECT_EDITOR_CLOCK_VERSION&&typeof clockSession?.start==='function'&&
   typeof clockSession?.finish==='function','editor_original_clock_session_required');
  need(frozen?.request_id===id&&frozen.stage===stage,'direct_'+stage+'_input_binding');
  if(stage==='research'&&frozen.schema_version==='model_prepublication_continuation_v1'){
   const projected=await boundedFile(payload,512*1024);
   const authority=JSON.parse(projected);
   need(hash(projected)===frozen.payload_sha256&&authority?.request_id===id&&authority.stage===stage,
    'direct_research_payload_binding');
   need(validResearchStageSources(authority.sources),'direct_research_sources_required');
  }else{
   need(payload===undefined,'unexpected_direct_payload');
   if(stage==='research')need(validResearchStageSources(frozen.sources),'direct_research_sources_required');
  }
  let startFile=null;
  let retryable=false;
  try{
   return await runDirectOperation(grant,timing,operation,async (context,authorize)=>{
    const claimed={status:stage+'_dispatch_consumed',request_id:context.request_id,operation_id:operation,
     grant_command_id:context.command_id,input_sha256:context.input_sha256,
     receipt_sha256:context.receipt_hash,reserved_seconds:context.reserved_seconds,native_dispatch:context};
    if(hosted){
     const secret=randomBytes(32).toString('hex');
     const {grant:originalGrant,...nativeDispatch}=context;
     const fields=editorClockFields(context,wall);
     const started=Buffer.from(JSON.stringify({...fields,native_dispatch:nativeDispatch,
      host_clock_version:DIRECT_EDITOR_CLOCK_VERSION,execution_sha256:hash(secret)})+'\n');
     const committed=await sendEditorClock(round,id,operation,'start',started,secret);
     const roundTripMs=Number(process.hrtime.bigint()-BigInt(fields.start_monotonic_ns))/1e6;
     const deadlineMs=Math.min(context.reserved_seconds*1000,committed.execution_deadline_ms-committed.committed_at_ms);
     await writeEditorClock(extra,started,true);
     authorize();
     const remainingMs=deadlineMs-Math.max(1000,roundTripMs)-Number(process.hrtime.bigint()-BigInt(fields.start_monotonic_ns))/1e6;
     need(remainingMs>0,'editor_host_clock_unconfirmed');
     clockSession.start({...claimed,host_clock_version:DIRECT_EDITOR_CLOCK_VERSION,clock_receipt:committed});
     await clockSession.finish(remainingMs);
     const timing=editorFinishSample(id,started,wall);
     const finished=Buffer.from(JSON.stringify(timing)+'\n');
     const finishReceipt=await sendEditorClock(round,id,operation,'finish',finished,secret);
     return {status:'editor_clock_finished',...timing,clock_receipt:finishReceipt};
    }
    // Emit the sample from this successful claim, before allowing editing.
    if(startFile){
     const {grant:originalGrant,...nativeDispatch}=context;
     const started={...editorClockFields(context,wall),native_dispatch:nativeDispatch};
     await startFile.writeFile(JSON.stringify(started)+'\n');await startFile.sync();
     authorize();
    }
    return claimed;
   },{host,request,monotonic,wall,
    beforeClaim:editor&&!hosted?async()=>{
     startFile=await open(extra,'wx',0o600);
     await syncClockParent(extra);
    }:undefined,
    expected:{kind:'model',key:stage,requestId:id,input_sha256:hash(bytes)}});
  }catch(error){
   retryable=!!startFile&&error instanceof DirectDispatchNotStarted;
   throw error;
  }finally{
   await startFile?.close();
   if(retryable)await unlink(extra);
  }
 }
 if(op==='control'){
  need(args.length===3||args.length===4&&isAbsolute(second),'invalid_direct_client_args');
  const body=await boundedFile(first,4096),command=JSON.parse(body);
  need(command.request_id===id&&UUID.test(command.command_id??''),'direct_control_binding');
  need(command.action!=='resume','direct_resume_requires_verified_recovery');
  if(['reserve','recover_editor'].includes(command.action))need(isAbsolute(second??''),'direct_dispatch_timing_path_required');
  const f=second?await open(second,'wx',0o600):null;
  let releaseTiming=false;
  try{
   const started=monotonic(),wallStarted=wall();
   const r=await round([op,id,command.command_id,String(body.length)],body);
   if(r.status==='not_started'||r.status==='not_confirmed'){
    releaseTiming=!!f&&lockBusy(r);
    return r;
   }
   need(r.request_id===id&&r.command_id===command.command_id&&r.command_sha256===hash(body),'direct_control_receipt_binding');
   if(r.dispatch_granted){
    need(f&&r.run?.owner_id===command.owner_id&&r.run?.epoch===command.epoch,'stale_direct_dispatch');
    requireLiveDirectGrant(r,monotonic()-started+1000);
    await f.writeFile(JSON.stringify({receipt_sha256:hash(wire(r)),request_started_ms:started,wall_started_ms:wallStarted})+'\n');
    await f.sync();
   }
   return r;
  }finally{
   await f?.close();
   if(releaseTiming)await unlink(second);
  }
 }
 if(op==='put'){
  need(args.length===5&&UUID.test(first??'')&&/^[1-9][0-9]{0,6}$/.test(second??''),'invalid_direct_client_args');
  const body=await boundedFile(third,16*1024*1024),archive=JSON.parse(body);
  need(archive.request_id===id&&UUID.test(archive.command_id??''),'direct_archive_binding');
  const digest=hash(body);
  const r=await round([op,id,first,second,digest,String(body.length)],body);
  if(r.status==='not_started'||r.status==='not_confirmed')return r;
  need(r.request_id===id&&r.command_id===archive.command_id&&r.hash===digest&&r.bytes===body.length&&
   r.transport==='t4_direct_archive_v1','direct_archive_receipt_binding');
  return r;
 }
 if(op==='revise'){
  need(REVISION.test(id)&&args.length===5&&UUID.test(first??'')&&HASH.test(second??''),'invalid_direct_client_args');
  const body=await boundedFile(third,8*1024*1024),digest=hash(body);
  const r=await round([op,id,first,digest,String(body.length),second],body);
  if(r.status==='not_started'||r.status==='not_confirmed')return r;
  need(r.request_id===id&&r.status==='admitted'&&r.receipt_id==='t4-direct-revise:'+first&&r.bundle_sha256===digest,
   'direct_revision_receipt_binding');
  return r;
 }
 if(op==='submit'){
  need((args.length===5||args.length===6&&/^[a-f0-9]{40}$/.test(args[5]??''))&&
   UUID.test(first??'')&&/^[1-9][0-9]{0,6}$/.test(second??'')&&UUID.test(third??''),'invalid_direct_client_args');
  const r=await round(args);
  if(r.status==='not_started'||r.status==='not_confirmed')return r;
  need(r.request_id===id&&r.status==='admitted'&&r.receipt_id==='t4-direct-submit:'+third&&HASH.test(r.bundle_sha256??'')&&
   (args.length===5||r.publication_base_sha===args[5]),'direct_submit_receipt_binding');
  return r;
 }
 if(op==='command-receipt'){
  need(args.length===3&&UUID.test(first??''),'invalid_direct_client_args');
  const tag=randomUUID(),r=await round([op,id,tag,first]);
  if(r.status==='not_started'||r.status==='not_confirmed')return r;
  need(r.request_id===id&&r.query_id===tag&&r.original_command_id===first,'direct_control_receipt_binding');
  return r;
 }
 need(['head','receipt','manifest','file','publication','day'].includes(op),'invalid_direct_client_args');
 const paged=op==='manifest'||op==='file',tag=randomUUID();
 need(op==='head'||op==='publication'||op==='day'?args.length===2:(paged?args.length===4&&/^(0|[1-9][0-9]{0,7})$/.test(second??''):args.length===3)&&
  (HASH.test(first??'')||op==='manifest'&&first==='head'),'invalid_direct_client_args');
 const r=await round([op,id,tag,...args.slice(2)]);
 if(r.status==='not_started'||r.status==='not_confirmed')return r;
 need(r.request_id===id&&(op==='publication'||r.query_id===tag),'direct_read_receipt_binding');
 if(op==='receipt')need(r.archive_sha256===first,'direct_archive_receipt_binding');
 return r;
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 try{
  const [host,...args]=process.argv.slice(2);
  const clockSession={start:result=>console.log(JSON.stringify(result)),async finish(remainingMs){
   const input=createInterface({input:process.stdin,terminal:false});
   const timeout=setTimeout(()=>input.close(),remainingMs);
   try{
    const line=await input[Symbol.asyncIterator]().next();
    need(!line.done&&line.value==='finish','editor_original_clock_session_closed');
   }finally{clearTimeout(timeout);input.close();process.stdin.pause();}
  }};
  const r=await directClient(host,args,undefined,undefined,undefined,clockSession);
  const failure=['not_started','not_confirmed'].includes(r.status);
  console.log(JSON.stringify(['control','command-receipt'].includes(args[0])&&!failure?{type:'control_observed',result:r}:r));
  if(failure)process.exitCode=1;
 }catch{
  console.log(JSON.stringify({status:'not_confirmed',next_action:'read_original_t4_receipt_before_retry'}));
  process.exitCode=1;
 }
}
