import {DatabaseSync} from 'node:sqlite';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {ARCHIVE_LIMIT,directResearchArchiveRun,readResearchArchive,receiveDirectResearchArchive,selectDirectResearchArchive} from './research-archive.mjs';
import {assertResearchControl,consumeDirectDispatch,decodeResearchControl,executeDirectResearchControl,preparePublicationCheck,researchCommandReceipt} from './research-control.mjs';
import {submitDirectReport,directReportStatus,reviseDirectReport} from './direct-report-submission.mjs';
import {assertDirectCutover,inspectDay} from './producer-day.mjs';
import {queryScheduled} from './scheduled-delivery-bridge.mjs';
import {canonicalRequestDate,MAX_BUNDLE} from './report-handoff.mjs';
import {assertIntakeScope} from './publisher-inbox.mjs';
import {isHandoffLockBusy,withHandoffLock,withHandoffReadLock} from './handoff-lock.mjs';
import {privateDirectory,privateFile,validateLiveConfig,requireActiveLedger,PUBLISHER_LEDGER_LIMIT} from './run-handoff.mjs';
import {commitEditorClock,EDITOR_CLOCK_ACTION} from './editor-clock.mjs';

const RUN=/^morning-\d{8}-r1$/;
const REVISION=/^morning-\d{8}-r(?:[2-9]|[1-9][0-9]{1,3})$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HASH=/^[0-9a-f]{64}$/;
export const DIRECT_REPORT_ADMISSION_ENABLED=true;
const fail=code=>Object.assign(Error(code),{directArchiveCode:code});
const need=(ok,code)=>{if(!ok)throw fail(code);};

export function parseDirectArchiveArgs(args){
 const [operation,id,token,four,five,six]=args;
 need(UUID.test(token??'')&&(RUN.test(id??'')||
  ['revise','publication'].includes(operation)&&REVISION.test(id??'')),'invalid_direct_archive_args');
 need(DIRECT_REPORT_ADMISSION_ENABLED||!['submit','revise'].includes(operation),'direct_report_admission_disabled');
 if(operation==='revise'){
  need(REVISION.test(id)&&args.length===6&&HASH.test(six??'')&&HASH.test(four??'')&&/^[1-9][0-9]{0,7}$/.test(five??'')&&
   Number(five)<=MAX_BUNDLE,'invalid_direct_archive_args');
  return {operation,id,commandId:token,hash:four,length:Number(five),previousHash:six};
 }
 if(['dispatch','source-prepare','source-start','source-expiry'].includes(operation)){
  const hosted=operation==='dispatch'&&six==='editor-clock-v1';
  need((args.length===5||args.length===6&&hosted)&&UUID.test(four??'')&&HASH.test(five??''),'invalid_direct_archive_args');
  return {operation,id,command_id:token,operation_id:four,receipt_hash:five,...(hosted?{editor_clock_version:1}:{})};
 }
 if(operation==='command-receipt'){
  need(args.length===4&&UUID.test(four??''),'invalid_direct_archive_args');
  return {operation,id,query_id:token,command_id:four,readOnly:true};
 }
 if(operation==='day'||operation==='publication'){
  need(args.length===3,'invalid_direct_archive_args');
  return {operation,id,readOnly:true,query_id:token};
 }
 if(operation==='submit'){
  need((args.length===5||args.length===6&&/^[a-f0-9]{40}$/.test(six??''))&&
   /^[1-9][0-9]{0,6}$/.test(four??'')&&UUID.test(five??''),'invalid_direct_archive_args');
  return {operation,id,owner:token,epoch:Number(four),permitId:five,publicationBase:six};
 }
 if(operation==='control'){
  need(args.length===4&&/^[1-9][0-9]{0,3}$/.test(four??'')&&Number(four)<=4096,'invalid_direct_archive_args');
  return {operation,id,command_id:token,length:Number(four)};
 }
 if(['head','receipt','manifest','file'].includes(operation)){
  const paged=operation==='manifest'||operation==='file';
  need(operation==='head'?args.length===3:
   (paged?args.length===5&&/^(?:0|[1-9][0-9]{0,7})$/.test(five??''):args.length===4)&&
    (HASH.test(four??'')||operation==='manifest'&&four==='head'),'invalid_direct_archive_args');
  return {operation,id,query:{query_id:token,action:operation,hash:four??'head',offset:paged?Number(five):0}};
 }
 need((operation==='select'&&args.length===4||operation==='put'&&args.length===6)&&
    /^[1-9]\d{0,6}$/.test(four??''),'invalid_direct_archive_args');
 const auth={request_id:id,owner_id:token,epoch:Number(four)};
 if(operation==='select')return {operation,id,auth};
 need(HASH.test(five??'')&&/^[1-9]\d{0,7}$/.test(six??'')&&Number(six)<=ARCHIVE_LIMIT,'invalid_direct_archive_args');
 return {operation,id,auth,hash:five,length:Number(six)};
}

export async function exactDirectBody(input,length){
 need(Number.isSafeInteger(length)&&length>0&&length<=ARCHIVE_LIMIT,'invalid_direct_archive_args');
 let offset=0;const bytes=Buffer.allocUnsafe(length);
 for await(const chunk of input){
  const data=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
  need(offset+data.length<=length,'archive_body_length');
  data.copy(bytes,offset);offset+=data.length;
 }
 need(offset===length,'archive_body_length');
 return bytes;
}

// Install only behind a dedicated authenticated host entry that fixes configFile
// and service identity. The caller never supplies paths or a local clock.
export async function runDirectArchive(configFile,args,input){
 need(process.platform==='linux'&&process.getuid()>0&&path.isAbsolute(configFile),'direct_archive_local_service_required');
 const request=parseDirectArchiveArgs(args);
 const data=request.length?await exactDirectBody(input,request.length):null;
 const payload=request.operation==='control'?JSON.parse(data):null;
 const clock=payload?.action===EDITOR_CLOCK_ACTION?payload:null;
 const command=request.operation==='control'&&!clock?decodeResearchControl(data):null;
 if(command)need(command.request_id===request.id&&command.command_id===request.command_id,'direct_control_binding');
 const config=validateLiveConfig(JSON.parse((await privateFile(configFile,16384)).toString('utf8')));
 await privateDirectory(config.state_dir);
 const readOnly=!!request.query||request.readOnly===true;
 const lock=readOnly?withHandoffReadLock:withHandoffLock;
 return lock(config.state_dir,async()=>{
  if(!readOnly||request.operation==='day')await requireActiveLedger(config.state_dir);
  const file=path.join(config.state_dir,'handoff.sqlite');
  await privateFile(file,PUBLISHER_LEDGER_LIMIT,false);
  const db=new DatabaseSync(file,{readOnly});
  try{
   if(!readOnly)db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000');
   assertIntakeScope(db,config);
   need(assertResearchControl(db,config),'direct_archive_disabled');
   if(!readOnly){
    const cutover=assertDirectCutover(db,config);
    need(canonicalRequestDate(request.id)>=cutover.first_report_date,'direct_date_not_owned');
   }
   if(request.operation==='day'){
    const state={db,metadata(id){const row=db.prepare('SELECT id,hash,source_ts,phase,detail FROM jobs WHERE id=?').get(id);return row?{...row,detail:JSON.parse(row.detail)}:null;}};
    const day=canonicalRequestDate(request.id);
    return await inspectDay(state,config,{kind:'day',request_id:request.id,query_id:request.query_id,report_date:day},
      (Date.now()/1000).toFixed(6),queryScheduled,Date.now,{direct:true});
   }
   if(readOnly){
    if(request.operation==='command-receipt'){
     const receipt=researchCommandReceipt(db,request.id,request.command_id);
     need(receipt.status==='not_found'||receipt.original_result.command_transport==='t4_direct_control_v1'||
      receipt.original_result.direct_grant?.transport==='t4_direct_control_v1','direct_control_transport_mismatch');
     return {request_id:request.id,query_id:request.query_id,...receipt};
    }
    if(request.operation==='publication'){
     if(RUN.test(request.id))need(directResearchArchiveRun(db,request.id),'direct_archive_not_selected');
     return directReportStatus(db,request.id);
    }
    need(directResearchArchiveRun(db,request.id),'direct_archive_not_selected');
    return readResearchArchive(db,request.id,request.query,{direct:true});
   }
   if(command){
    const publicationCheck=['permit','page_permit'].includes(command.action)?await preparePublicationCheck(db,data):null;
    return executeDirectResearchControl(db,config,data,Date.now(),{publicationCheck});
   }
   if(clock){
    need(directResearchArchiveRun(db,request.id)&&Date.now()>=Number(config.research_control.activation_ts)*1000,
     'direct_archive_not_selected');
    return commitEditorClock(db,request.id,request.command_id,clock,Date.now());
   }
   if(['dispatch','source-prepare','source-start','source-expiry'].includes(request.operation))return consumeDirectDispatch(db,config,request);
   if(request.operation==='submit')return await submitDirectReport(db,config,request);
   if(request.operation==='revise')return await reviseDirectReport(db,config,request,data);
   if(request.operation==='select')return selectDirectResearchArchive(db,config,request.auth);
   return receiveDirectResearchArchive(db,config,request.auth,request.hash,data);
  }finally{db.close();}
 });
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 try{
  const [config,...args]=process.argv.slice(2);
  console.log(JSON.stringify(await runDirectArchive(config??'',args,process.stdin)));
 }catch(error){
  const retryable=isHandoffLockBusy(error);
  console.log(JSON.stringify({status:retryable?'not_started':'not_confirmed',
   code:retryable?'handoff_lock_busy':error.directArchiveCode??error.researchControlCode??error.researchRejection?.code??'reconcile_original_archive',retryable}));
  process.exitCode=retryable?75:1;
 }
}
