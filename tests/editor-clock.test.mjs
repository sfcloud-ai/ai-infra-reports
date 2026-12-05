import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,writeFile,unlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {directClient} from '../scripts/direct-research-client.mjs';
import {commitEditorClock,editorClockId,editorClockSettlement} from '../scripts/editor-clock.mjs';
import {researchCommandReceipt} from '../scripts/research-control.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=value=>Buffer.from(JSON.stringify(value)+'\n');
const id='morning-20261205-r1',owner=randomUUID(),operation=randomUUID(),command=randomUUID();

for(const lose of ['none','start','finish'])test('hosted Editor clock recovers exact original samples after '+lose+' reply loss',async()=>{
 const root=await mkdtemp(join(tmpdir(),'editor-clock-'));
 const [grantFile,timing,inputFile,start,finish]=['grant','timing','input','stage-start.json','stage-finish.json'].map(x=>join(root,x));
 const dbPath=join(root,'host.sqlite');
 let db=new DatabaseSync(dbPath), dispatches=0, starts=0, beforeFinish;
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
  CREATE TABLE research_control_commands(command_id TEXT PRIMARY KEY,request_id TEXT,hash TEXT,bytes BLOB,result TEXT);
  CREATE TABLE research_control_runs(request_id TEXT,owner_id TEXT,epoch INTEGER,lease_until INTEGER);
  CREATE TABLE research_control_ops(request_id TEXT,operation_id TEXT,phase TEXT,owner_id TEXT,epoch INTEGER);`);
 const save=(key,body,result)=>db.prepare('INSERT INTO research_control_commands VALUES(?,?,?,?,?)').run(key,id,sha(body),body,JSON.stringify(result));
 const input=bytes({request_id:id,stage:'editor',sources:[]}),input_sha256=sha(input);
 const now=Date.now(),issued_at=(now/1000).toFixed(6),lease_until=now+(lose==='none'?5000:900000);
 const run={owner_id:owner,epoch:1,revision:12,lease_until};
 const grant={request_id:id,command_id:command,dispatch_granted:true,run,
  operations:[{operation_id:operation,kind:'model',key:'editor',input_sha256}],
  direct_grant:{transport:'t4_direct_control_v1',issued_at,dispatch_deadline_ms:now+900000,editor_clock_version:1}};
 const grantBytes=bytes({type:'control_observed',result:grant}),receipt_hash=sha(grantBytes);
 const dispatch={status:'dispatch_consumed',request_id:id,command_id:command,operation_id:operation,receipt_hash,
  kind:'model',key:'editor',input_sha256,input:lose==='finish'?{previous_operation_id:owner}:null,
  reserved_seconds:900,command_transport:'t4_direct_control_v1'};
 db.prepare('INSERT INTO research_control_runs VALUES(?,?,?,?)').run(id,owner,1,lease_until);
 db.prepare('INSERT INTO research_control_ops VALUES(?,?,?,?,?)').run(id,operation,'intent',owner,1);
 save(command,bytes({action:'reserve'}),grant);
 let hostRequests=[];
 const request=async(_host,[verb,rid,key,last,_receipt,protocol],body)=>{
  hostRequests.push(verb);
  assert.equal(rid,id);
  if(verb==='command-receipt')return {request_id:id,query_id:key,...researchCommandReceipt(db,id,last)};
  if(verb==='dispatch'){
   assert.equal(protocol,'editor-clock-v1');
   if(++dispatches!==1)return {status:'not_confirmed'};
   save(operation,bytes({action:'direct_dispatch',request_id:id,command_id:command,operation_id:operation,receipt_hash}),dispatch);
   return dispatch;
  }
  assert.equal(verb,'control');
  const packet=JSON.parse(body);
  let time=Date.now();
  if(lose==='none'&&packet.phase==='finish'){
   time=now+6000;
   assert.throws(()=>commitEditorClock(db,id,key,packet,time),/direct_editor_clock_binding/);
   db.prepare('UPDATE research_control_runs SET lease_until=? WHERE request_id=?').run(now+900000,id);
  }
  const result=commitEditorClock(db,id,key,packet,time);
  if(packet.phase===lose)throw Error('lost_original_reply');
  return result;
 };
 const claim=['editor-claim',id,grantFile,timing,operation,inputFile,start],recover=['editor-clock-recover',id,operation,start,finish];
 const session={start(){starts++;},async finish(){
  beforeFinish=await readFile(start);
  await assert.rejects(directClient('test-t4',['editor-finish',id,start,finish],request),/original_session/);
  await unlink(start);
  const op={kind:'model',operation_key:'editor',operation_id:operation};
  assert.throws(()=>editorClockSettlement(db,id,op,{stage_status:'ok'},{files:[]}),/direct_editor_clock_binding/);
  assert.throws(()=>editorClockSettlement(db,id,op,{stage_status:'failed'},{files:[]}),/direct_editor_clock_binding/);
 }};
 try{
  await writeFile(grantFile,grantBytes);
  await writeFile(timing,bytes({receipt_sha256:receipt_hash,request_started_ms:1000,wall_started_ms:now}));
  await writeFile(inputFile,input);
  await assert.rejects(directClient('test-t4',claim,request,()=>1000,()=>now),/original_clock_session_required/);
  assert.equal(dispatches,0);
  if(lose==='none')assert.equal((await directClient('test-t4',claim,request,()=>1000,()=>now,session)).status,'editor_clock_finished');
  else await assert.rejects(directClient('test-t4',claim,request,()=>1000,()=>now,session),/lost_original_reply/);
  db.close();db=new DatabaseSync(dbPath);
  for(const path of [grantFile,timing,inputFile,start,finish])await rm(path,{force:true});
  hostRequests=[];
  const restored=await directClient('test-t4',recover,request);
  assert.deepEqual(hostRequests,['command-receipt','command-receipt']);
  assert.equal(restored.dispatch_granted,false);
  const first=await readFile(start);
  assert.equal(restored.receipts.start.clock_sha256,sha(first));
  assert.equal(starts,lose==='start'?0:1);
  assert.equal(dispatches,1);
  assert.ok(!Buffer.from(db.prepare('SELECT bytes FROM research_control_commands WHERE command_id=?').get(editorClockId(operation,'start')).bytes).includes('execution_secret'));
  if(lose==='start'){
   assert.equal(restored.status,'editor_clock_start_only');
   await assert.rejects(readFile(finish),{code:'ENOENT'});
   const wrong={action:'direct_editor_clock_commit_v1',request_id:id,command_id:editorClockId(operation,'finish'),operation_id:operation,
    phase:'finish',clock_base64:bytes({stage:'editor',request_id:id,operation_id:operation}).toString('base64'),execution_secret:'0'.repeat(64)};
   assert.throws(()=>commitEditorClock(db,id,wrong.command_id,wrong,Date.now()),/direct_editor_clock_binding/);
  }else{
   assert.equal(restored.status,'editor_clock_recovered');
   assert.deepEqual(first,beforeFinish);
   const second=await readFile(finish), ended=JSON.parse(second), began=JSON.parse(first);
   assert.equal(restored.receipts.finish.clock_sha256,sha(second));
   const prefix='editor/'+operation+'/stage-',op={kind:'model',operation_key:'editor',operation_id:operation};
   const result={...began,...ended,stage_status:'ok'},files=[{path:prefix+'start.json',data:first},{path:prefix+'finish.json',data:second}];
   editorClockSettlement(db,id,op,result,{files});
   editorClockSettlement(db,id,op,{...result,stage_status:'failed'},{files});
   assert.throws(()=>editorClockSettlement(db,id,op,{...result,elapsed_seconds:1},{files}),/direct_editor_clock_binding/);
   assert.throws(()=>editorClockSettlement(db,id,op,result,{files:files.slice(0,1)}),/direct_editor_clock_binding/);
   assert.equal((await directClient('test-t4',recover,request)).status,'editor_clock_recovered');
  }
  assert.equal(db.prepare('SELECT count(*) n FROM research_control_commands').get().n,lose==='start'?3:4);
 }finally{db.close();await rm(root,{recursive:true,force:true});}
});
