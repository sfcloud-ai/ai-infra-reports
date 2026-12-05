import {createHash,randomUUID} from 'node:crypto';
import {link,open,unlink} from 'node:fs/promises';
import {basename,dirname,isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonicalRequestDate} from './report-handoff.mjs';
import {ARCHIVE_LIMIT,decodeResearchArchive} from './research-archive.mjs';
import {REQUIRED_RESEARCH_CHECKS} from './research-coverage.mjs';
import {DISCOVERY_CHECKS} from './research-discovery.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HASH=/^[0-9a-f]{64}$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function need(ok,code){if(!ok)throw Error(code);}
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);

export function packRoleResult(record,operation,commandId,previous){
 const {result,body_base64,headers_base64}=record??{};
 if(result?.schema_version==='source_not_dispatched_v1'){
  const {observation,grant_base64}=record;
  need(UUID.test(operation??'')&&UUID.test(commandId??'')&&operation!==commandId&&
   (previous===null||HASH.test(previous??''))&&result.operation_id===operation&&result.status==='not_dispatched'&&
   result.dispatch_started===false&&result.source_requests===0&&result.elapsed_seconds===null&&
   observation?.source_preparation?.status==='source_dispatch_prepared'&&typeof grant_base64==='string',
   'role_cancellation_binding');
  const grant=Buffer.from(grant_base64,'base64'),observed=Buffer.from(JSON.stringify(observation)+'\n');
  need(grant.toString('base64')===grant_base64&&digest(grant)===result.grant_receipt_sha256&&
   digest(observed)===result.observation_sha256,'role_cancellation_digest');
  const resultBytes=Buffer.from(JSON.stringify(result)+'\n'),root='role-evidence/'+operation+'/';
  const files=[['result.json',resultBytes],['observation.json',observed],['grant.json',grant]]
   .map(([name,bytes])=>({path:root+name,sha256:digest(bytes),content_base64:bytes.toString('base64')}));
  const bytes=Buffer.from(JSON.stringify({schema_version:'research_archive_v1',command_id:commandId,
   request_id:result.request_id,report_date:canonicalRequestDate(result.request_id),previous_sha256:previous,files}));
  decodeResearchArchive(bytes);
  return {bytes,archive_sha256:digest(bytes),result_sha256:digest(resultBytes),body_sha256:null,
   request_id:result.request_id,elapsed_seconds:null};
 }
 need(UUID.test(operation??'')&&UUID.test(commandId??'')&&commandId!==operation&&
  (previous===null||HASH.test(previous??''))&&result?.operation_id===operation&&
  HASH.test(result.input_sha256??'')&&Number.isFinite(result.elapsed_seconds)&&result.elapsed_seconds>=0&&
  typeof result.request_id==='string'&&/^morning-\d{8}-r1$/.test(result.request_id),'role_evidence_binding');
 const status=result.stage_status??result.status,success=status==='success'||status==='ok'||result.stage==='research'&&status==='partial';
 need(success||['failed','timeout'].includes(status),'role_evidence_status');
 const bodyHash=result.output_sha256??result.body_sha256;
 const body=typeof body_base64==='string'?Buffer.from(body_base64,'base64'):null;
 const source=result.transport==='node_https_v1';
 need(success?body&&body.toString('base64')===body_base64&&digest(body)===bodyHash:
  (source||body_base64===null)&&bodyHash===undefined,'role_evidence_digest');
 const root='role-evidence/'+operation;
 const add=(path,bytes)=>({path,sha256:digest(bytes),content_base64:bytes.toString('base64')});
 const resultFile=add(root+'/result.json',Buffer.from(JSON.stringify(result)+'\n'));
 const entries=[resultFile];
 if(source){
  need(result.artifacts,'source_artifact_missing');
  for(const [key,name] of [['body','response.body.bin'],['headers','response.headers.bin']]){
   const encoded=key==='body'?body_base64:headers_base64,descriptor=result.artifacts[name];
   need(typeof encoded==='string'&&descriptor,'source_artifact_missing');
   const artifact=Buffer.from(encoded,'base64');
   need(artifact.toString('base64')===encoded&&artifact.length===descriptor.bytes&&
    digest(artifact)===descriptor.sha256&&(key!=='body'||descriptor.sha256===result.content_sha256),
    'source_artifact_digest');
   entries.push(add(root+'/'+name,artifact));
  }
 }else if(body)entries.push(add(root+'/body',body));
 const bytes=Buffer.from(JSON.stringify({schema_version:'research_archive_v1',command_id:commandId,
  request_id:result.request_id,report_date:canonicalRequestDate(result.request_id),previous_sha256:previous,files:entries}));
 decodeResearchArchive(bytes);
 return {bytes,archive_sha256:digest(bytes),result_sha256:resultFile.sha256,body_sha256:bodyHash??null,
  request_id:result.request_id,elapsed_seconds:result.elapsed_seconds};
}

// Archive original Research files without replacing the native result with a model message.
export function packNativeResearch(stageBytes, outputs, operation, commandId, previous) {
 const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(stageBytes));
 need(result&&result.stage==='research'&&UUID.test(operation??'')&&UUID.test(commandId??'')&&
  operation!==commandId&&result.operation_id===operation&&(previous===null||HASH.test(previous??''))&&
  /^morning-\d{8}-r1$/.test(result.request_id??'')&&HASH.test(result.input_sha256??'')&&
  Number.isFinite(result.elapsed_seconds)&&result.elapsed_seconds>=0,'native_research_binding');
 const status=result.stage_status??result.status;
 const hasOutput=['ok','success','partial'].includes(status);
 need((hasOutput||['failed','timeout'].includes(status))&&Array.isArray(result.outputs)&&
  result.outputs.length<=3&&outputs instanceof Map&&outputs.size===result.outputs.length,'native_research_outputs');
 const root='research/'+operation+'/';
 const add=(path,bytes)=>({path,sha256:digest(bytes),content_base64:bytes.toString('base64')});
 const resultFile=add(root+'stage-result.json',stageBytes);
 const entries=[resultFile],names=new Set();
 for(const item of result.outputs){
  need(item&&['findings.json','candidates.json','editor-handoff.md'].includes(item.name)&&
   !names.has(item.name)&&item.path===root+item.name,'native_research_output_path');
  const bytes=outputs.get(item.name);
  need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length===item.bytes&&
   HASH.test(item.sha256??'')&&digest(bytes)===item.sha256,'native_research_output_digest');
  names.add(item.name);entries.push(add(item.path,bytes));
 }
 if(hasOutput){
  need(names.has('findings.json')&&result.output_sha256===digest(outputs.get('findings.json')),
   'native_research_findings_digest');
  const f=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(outputs.get('findings.json')));
  const inventory=f?.source_records,typed=f?.operation_id===operation&&f.stage==='research'&&
    inventory&&typeof inventory==='object'&&!Array.isArray(inventory);
  const original=HASH.test(result.source_checkpoint_sha256??'')&&
    f?.source_checkpoint_sha256===result.source_checkpoint_sha256&&Array.isArray(f.sources);
  need(f?.request_id===result.request_id&&f.input_sha256===result.input_sha256&&(typed||original),
   'native_research_findings_binding');
  const required=[...REQUIRED_RESEARCH_CHECKS,...DISCOVERY_CHECKS];
  need(f.candidates?.mode==='live'&&Array.isArray(f.candidates.items)&&object(f.checks)&&
   Object.keys(f.checks).length===required.length&&required.every(key=>object(f.checks[key])&&
    Array.isArray(f.checks[key].source_ids)&&typeof f.checks[key].reason==='string'&&
    ['checked','no_qualifying_items','failed','not_checked'].includes(f.checks[key].status))&&
   Array.isArray(f.sources)&&f.sources.every(source=>Array.isArray(source?.attempt_records)&&
    source.attempt_records.length>0&&source.attempt_records.length===source.attempts)&&
   Array.isArray(f.discovery?.queries)&&object(f.discovery.backscan)&&object(f.discovery.followup),
   'native_research_snapshot_shape');
 }else need(outputs.size===0&&result.output_sha256==null,'native_research_failed_outputs');
 const bytes=Buffer.from(JSON.stringify({schema_version:'research_archive_v1',command_id:commandId,
  request_id:result.request_id,report_date:canonicalRequestDate(result.request_id),previous_sha256:previous,files:entries}));
 decodeResearchArchive(bytes);
 return {bytes,archive_sha256:digest(bytes),result_sha256:resultFile.sha256,
  request_id:result.request_id,elapsed_seconds:result.elapsed_seconds};
}

async function boundedRead(path){
 const file=await open(path,'r');
 try{
  const meta=await file.stat();
  need(meta.isFile()&&meta.size>0&&meta.size<=ARCHIVE_LIMIT,'role_evidence_size');
  const data=await file.readFile();
  need(data.length===meta.size,'role_evidence_changed');
  return data;
 }finally{await file.close();}
}
async function main(){
 const args=process.argv.slice(2),native=args[0]==='research';
 if(native)args.shift();
 const [recordFile,operation,command,previous,destination,...rest]=args;
 need(isAbsolute(recordFile??'')&&isAbsolute(destination??'')&&rest.length===0,'role_pack_args');
 const data=await boundedRead(recordFile), record=JSON.parse(data);
 const parent=dirname(recordFile);
 let files;
 if(native){
  need(basename(recordFile)==='stage-result.json'&&Array.isArray(record?.outputs)&&record.outputs.length<=3,'native_research_outputs');
  files=new Map();
  for(const item of record.outputs){
   need(item&&['findings.json','candidates.json','editor-handoff.md'].includes(item.name)&&!files.has(item.name),
    'native_research_output_path');
   files.set(item.name,await boundedRead(join(parent,item.name)));
  }
 }
 const head=previous==='head-none'?null:previous;
 const {bytes,...receipt}=native?packNativeResearch(data,files,operation,command,head):packRoleResult(record,operation,command,head);
 const scratch=destination+'.tmp-'+randomUUID();
 const file=await open(scratch,'wx',0o600);
 try{
  try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}
  try{await link(scratch,destination);}
  catch(error){
   if(error.code!=='EEXIST')throw error;
   const existing=await open(destination,'r');
   try{
    const meta=await existing.stat();
    need(meta.isFile()&&meta.size===bytes.length&&(await existing.readFile()).equals(bytes),'role_archive_conflict');
   }finally{await existing.close();}
  }
 }finally{await unlink(scratch);}
 console.log(JSON.stringify({status:'packed',...receipt}));
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 try{await main();}catch{
  console.log(JSON.stringify({status:'not_confirmed',next_action:'inspect_existing_role_evidence'}));
  process.exitCode=1;
 }
}
