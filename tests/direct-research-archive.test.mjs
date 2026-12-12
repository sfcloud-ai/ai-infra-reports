import test from 'node:test';
import assert from 'node:assert/strict';
import {ARCHIVE_LIMIT} from '../scripts/research-archive.mjs';
import {parseDirectArchiveArgs,exactDirectBody} from '../scripts/direct-research-archive.mjs';

const id='morning-20261203-r1',owner='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',hash='b'.repeat(64);
test('writer parses direct publication, revisions, and historical receipt queries',()=>{
 const revision=id.replace(/r1$/,'r2');
 assert.equal(parseDirectArchiveArgs(['submit',id,owner,'1',owner]).permitId,owner);
 assert.equal(parseDirectArchiveArgs(['revise',revision,owner,hash,'3',hash]).previousHash,hash);
 assert.equal(parseDirectArchiveArgs(['publication',id,owner]).readOnly,true);
 assert.equal(parseDirectArchiveArgs(['publication',revision,owner]).readOnly,true);
});
test('direct client submits a replacement base and binds it in the receipt',async()=>{
 const {directClient}=await import('../scripts/direct-research-client.mjs');
 const host='isolated-t4', base='a'.repeat(40), args=['submit',id,owner,'1',owner];
 const receipt={status:'admitted',request_id:id,receipt_id:'t4-direct-submit:'+owner,bundle_sha256:hash};
 const request=async(destination,command,body)=>{
  assert.equal(destination,host);
  assert.deepEqual(command,[...args,base]);
  assert.equal(body,undefined);
  return {...receipt,publication_base_sha:base};
 };
 assert.deepEqual(await directClient(host,[...args,base],request),{...receipt,publication_base_sha:base});
 await assert.rejects(directClient(host,[...args,base],async()=>({...receipt,publication_base_sha:'c'.repeat(40)})),
  /direct_submit_receipt_binding/);
 await assert.rejects(directClient(host,[...args,hash],()=>assert.fail('invalid base reached transport')),
  /invalid_direct_client_args/);
 assert.deepEqual(await directClient(host,args,async(_destination,command)=>{
  assert.deepEqual(command,args);
  return receipt;
 }),receipt);
});
test('direct SSH archive entry accepts bounded typed commands, never requester filesystem paths',()=>{
 assert.deepEqual(parseDirectArchiveArgs(['put',id,owner,'1',hash,'5']),{
  operation:'put',id,auth:{request_id:id,owner_id:owner,epoch:1},hash,length:5});
 assert.equal(parseDirectArchiveArgs(['receipt',id,owner,hash]).query.hash,hash);
 assert.equal(parseDirectArchiveArgs(['submit',id,owner,'1',owner,'a'.repeat(40)]).publicationBase,'a'.repeat(40));
 assert.throws(()=>parseDirectArchiveArgs(['submit',id,owner,'1',owner,hash]),/invalid_direct_archive_args/);
 for(const operation of ['source-prepare','source-start']){
  assert.equal(parseDirectArchiveArgs([operation,id,owner,owner,hash]).operation,operation);
  assert.throws(()=>parseDirectArchiveArgs([operation,id,owner,owner,'../db']),/invalid_direct_archive_args/);
 }
 assert.throws(()=>parseDirectArchiveArgs(['head',id,owner,'../db']),/invalid_direct_archive_args/);
 for(const n of ['-1','0',String(ARCHIVE_LIMIT+1),'1e2'])
  assert.throws(()=>parseDirectArchiveArgs(['put',id,owner,'1',hash,n]),/invalid_direct_archive_args/);
 assert.throws(()=>parseDirectArchiveArgs(['put',id,owner,'1','/etc/shadow','5']),/invalid_direct_archive_args/);
});
test('direct archive stdin completes exactly once at the declared bound',async()=>{
 const source=[Buffer.from([0,255]),Buffer.from([13,10,0])];
 assert.deepEqual(await exactDirectBody(source,5),Buffer.from([0,255,13,10,0]));
 await assert.rejects(exactDirectBody(source,4),/archive_body_length/);
 await assert.rejects(exactDirectBody(source,6),/archive_body_length/);
 await assert.rejects(exactDirectBody([],0),/invalid_direct_archive_args/);
});


test('direct grant expires at the earlier of dispatch window and lease', async()=>{
 const {requireLiveDirectGrant}=await import('../scripts/direct-research-client.mjs');
 const issued=1796292000000;
 const r={dispatch_granted:true,direct_grant:{transport:'t4_direct_control_v1',issued_at:(issued/1000).toFixed(6),dispatch_deadline_ms:issued+90000},run:{lease_until:issued+90000}};
 assert.doesNotThrow(()=>requireLiveDirectGrant(r,59999));
 assert.throws(()=>requireLiveDirectGrant(r,60000),/stale_direct_dispatch/);
 assert.throws(()=>requireLiveDirectGrant({...r,direct_grant:{...r.direct_grant,dispatch_deadline_ms:issued+1000}},1000),/stale_direct_dispatch/);
 assert.throws(()=>requireLiveDirectGrant({...r,run:{lease_until:issued+30000}},30000),/stale_direct_dispatch/);
 assert.throws(()=>requireLiveDirectGrant({...r,direct_grant:{...r.direct_grant,transport:'slack'}},0),/stale_direct_dispatch/);
});


test('dispatch invokes executor only after a fresh bound T4 response',async()=>{
 const {runDirectOperation}=await import('../scripts/direct-research-client.mjs');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createHash}=await import('node:crypto');
 const root=await mkdtemp(join(tmpdir(),'brief-dispatch-'));
 const id='11111111-1111-4111-8111-111111111111',op='22222222-2222-4222-8222-222222222222';
 const t0=1796292000000;
 const r={request_id:'morning-20261203-r1',command_id:id,dispatch_granted:true,operations:[{operation_id:op,kind:'source',key:hash,input_sha256:hash}],
  direct_grant:{transport:'t4_direct_control_v1',issued_at:(t0/1000).toFixed(6),dispatch_deadline_ms:t0+5000},run:{lease_until:t0+10000}};
 const raw=JSON.stringify({type:'control_observed',result:r})+'\n';
 const grant=join(root,'grant.json'),timing=join(root,'timing.json');
 try{
  await writeFile(grant,raw);
  await writeFile(timing,JSON.stringify({receipt_sha256:createHash('sha256').update(raw).digest('hex'),request_started_ms:50000,wall_started_ms:1000000}));
  let claims=0,calls=0;
  const remote=async(host,[kind,request_id,command_id,operation_id,receipt_hash])=>{
   assert.equal(host,'test-t4');assert.equal(kind,'dispatch');
   if(++claims!==1)return {status:'not_confirmed'};
   return {status:'dispatch_consumed',request_id,command_id,operation_id,receipt_hash,kind:'source',
    key:hash,input_sha256:hash,reserved_seconds:4};
  };
  const start=(n,w,request=remote)=>runDirectOperation(grant,timing,op,()=>({status:"dispatch_started",calls:++calls}),
   {host:'test-t4',request,monotonic:()=>n,wall:()=>w});
  await assert.rejects(start(54000,1004000),/stale_direct_dispatch/);
  await assert.rejects(start(51000,900000),/clock_discontinuity/);
  assert.equal((await start(51000,1001000)).status,'dispatch_started');
  await assert.rejects(start(51000,1001000),/direct_dispatch_not_confirmed/);
  await assert.rejects(start(51000,1001000,async()=>{throw Error('lost_ack');}),/lost_ack/);
  assert.equal(calls,1);assert.equal(claims,2);
  let tick=51000;
  await assert.rejects(runDirectOperation(grant,timing,op,()=>{throw Error('must_not_execute');},
   {host:'test-t4',request:remote,monotonic:()=>tick,wall:()=>1001000,
    beforeClaim:async()=>{tick=54500;}}),/stale_direct_dispatch/);
  assert.equal(claims,2,'no T4 claim when the local hook crossed the margin');
  tick=51000;
  await assert.rejects(runDirectOperation(grant,timing,op,()=>{throw Error('must_not_execute');},
   {host:'test-t4',monotonic:()=>tick,wall:()=>1001000,request:async(host,[verb,request_id,command_id,operation_id,receipt_hash])=>{
    assert.equal(verb,'dispatch');tick=55000;
    return {status:'dispatch_consumed',request_id,command_id,operation_id,receipt_hash,kind:'source',
     key:hash,input_sha256:hash,reserved_seconds:4};
   }}),/stale_direct_dispatch/);

 }finally{await rm(root,{recursive:true,force:true});}
});

for(const httpStatus of [200,302,206])test('source executor validates scope and evidence, status='+httpStatus,async()=>{
 const {executeDirectSource}=await import('../scripts/direct-source-executor.mjs');
 const {DirectDispatchNotStarted}=await import('../scripts/direct-research-client.mjs');
 const {researchSourceIdentity}=await import('../scripts/research-control.mjs');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createHash}=await import('node:crypto'),{Readable}=await import('node:stream');
 const temp=await mkdtemp(join(tmpdir(),'direct-source-'));
 const url='https://example.org/release?z=1&q=a%20b';
 const binding=researchSourceIdentity({method:'GET',url});
 assert.notEqual(binding.value.url,url);
 const op='22222222-2222-4222-8222-222222222222',now=1796292000000;
 const r={request_id:id,command_id:owner,dispatch_granted:true,
  operations:[{operation_id:op,kind:'source',key:binding.hash,input_sha256:binding.hash}],
  run:{lease_until:now+60000},direct_grant:{transport:'t4_direct_control_v1',
   issued_at:(now/1000).toFixed(6),dispatch_deadline_ms:now+60000}};
 const raw=JSON.stringify({type:'control_observed',result:r})+'\n';
 const args={grantPath:join(temp,'grant.json'),timingPath:join(temp,'timing.json'),operation:op,url,sourceHosts:['example.org']};
 let elapsed=0,expireOnWait=false;
 const options={host:'test-t4',monotonic:()=>1000+elapsed,wall:()=>5000+elapsed,
  wait:async()=>{if(expireOnWait)elapsed=60000;}};
 let claims=0,gets=0,starts=0,busyOnly=false;
 options.request=async(host,[verb,request_id,command_id,operation_id,receipt_hash])=>{
  assert.ok(['source-prepare','source-start'].includes(verb));
  const preparing=verb==='source-prepare';
  if(preparing){
   claims++;
   if(busyOnly||claims===1)return {status:'not_started',code:'handoff_lock_busy',retryable:true};
   if(claims!==2)return {status:'not_confirmed'};
  }
  if(!preparing)starts++;
  return {status:preparing?'source_dispatch_prepared':'dispatch_consumed',request_id,command_id,operation_id,receipt_hash,kind:'source',
   key:binding.hash,input_sha256:binding.hash,input:{method:'GET',url},reserved_seconds:10,preparation_command_id:op,source_start_command_id:owner,
   ...(!preparing?{dispatch_committed_at_ms:now,execution_deadline_ms:now+60000}:{})};
 };
 options.get=async target=>{
  assert.equal(target.href,url);gets++;
  const parts=httpStatus===206?(async function*(){yield Buffer.from('captured prefix');throw Error('interrupted');})()
   :httpStatus===200?[Buffer.from('verified raw response')]:[];
  return Object.assign(Readable.from(parts),{complete:httpStatus!==206,statusCode:httpStatus,httpVersion:'1.1',rawHeaders:['Link','<https://example.org/?page=2>; rel="next"']});
 };
 try{
  await writeFile(args.grantPath,raw);
  await writeFile(args.timingPath,JSON.stringify({receipt_sha256:createHash('sha256').update(raw).digest('hex'),
   request_started_ms:1000,wall_started_ms:5000}));
  await assert.rejects(executeDirectSource({...args,url:'https://other.example/'},options),/direct_source_not_in_frozen_scope/);
  await assert.rejects(executeDirectSource({...args,url:'https://example.org/other'},options),/direct_executor_input_binding/);
  const result=await executeDirectSource(args,options);
  assert.equal(result.result.url,url);
  assert.equal(result.result.http_status,httpStatus);
  const {packRoleResult}=await import('../scripts/direct-role-archive.mjs');
  const {decodeResearchArchive}=await import('../scripts/research-archive.mjs');
  const record={result:result.result,body_base64:result.sourceArtifacts.body.toString('base64'),
   headers_base64:result.sourceArtifacts.headers.toString('base64')};
  const packed=decodeResearchArchive(packRoleResult(record,op,owner,null).bytes);
  const headers=packed.files.find(file=>file.path.endsWith('/response.headers.bin')&&file.sha256===result.result.artifacts['response.headers.bin'].sha256).data;
  assert.match(headers.toString(),/Link: <https:\/\/example.org\/\?page=2>; rel="next"/);
  assert.throws(()=>packRoleResult({...record,headers_base64:''},op,owner,null),
   /source_artifact_digest/);
  if(httpStatus===200){
   assert.equal(result.result.response_complete,true);assert.equal(result.result.transport_exit_code,0);
   assert.equal(result.result.content_sha256,createHash('sha256').update(result.body).digest('hex'));
  }else {
   assert.equal(result.body,null);
   if(httpStatus===206){
    assert.equal(result.result.response_complete,false);
    assert.equal(result.result.status,'failed');
    const file=packed.files.find(file=>file.path.endsWith('/response.body.bin'));
    assert.equal(file.data.toString(),'captured prefix');
    assert.equal(file.sha256,result.result.content_sha256);
   }
  }
  await assert.rejects(executeDirectSource(args,options),/direct_dispatch_not_confirmed/);
  assert.equal(claims,3);assert.equal(starts,1);assert.equal(gets,1);
  busyOnly=true;
  await assert.rejects(executeDirectSource(args,options),/handoff_lock_busy/);
  assert.equal(claims,6);assert.equal(starts,1);assert.equal(gets,1);
  expireOnWait=true;
  await assert.rejects(executeDirectSource(args,options),error=>
   error instanceof DirectDispatchNotStarted&&error.message==='stale_direct_dispatch');
  assert.equal(claims,7);assert.equal(starts,1);assert.equal(gets,1);
 }finally{await rm(temp,{recursive:true,force:true});}
});

test('single-turn executor refuses to claim the interactive Editor operation',async()=>{
 const {executeDirectModel}=await import('../scripts/direct-model-executor.mjs');
 await assert.rejects(executeDirectModel({stage:'editor',roleMap:{editor:{}}},
  {request:()=>{throw Error('must not claim');}}),/direct_editor_requires_interactive_review/);
});

for(const continuation of [false,true])test('model stage binds frozen input and uses its configured thread; continuation='+continuation,async()=>{
 const {executeDirectModel}=await import('../scripts/direct-model-executor.mjs');
 const {mkdtemp,writeFile,rm,mkdir}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createHash}=await import('node:crypto');
 const temp=await mkdtemp(join(tmpdir(),'direct-model-'));
 const op='22222222-2222-4222-8222-222222222222', session='33333333-3333-4333-8333-333333333333';
 const evidenceText='synthetic verified source text',evidenceHash=createHash('sha256').update(evidenceText).digest('hex');
 const payload=JSON.stringify({request_id:id,stage:'research',sources:[{body_sha256:evidenceHash}],sentinel:'complete evidence'});
 const frozen=continuation?JSON.stringify({request_id:id,stage:'research',schema_version:'model_prepublication_continuation_v1',
  payload_sha256:createHash('sha256').update(payload).digest('hex')}):payload;
 const binding=createHash('sha256').update(frozen).digest('hex');
 const t0=1796292000000,len=3000;
 const r={request_id:id,command_id:owner,dispatch_granted:true,
  operations:[{operation_id:op,kind:'model',key:'research',input_sha256:binding}],
  run:{lease_until:t0+60000},direct_grant:{transport:'t4_direct_control_v1',
   issued_at:(t0/1000).toFixed(6),dispatch_deadline_ms:t0+60000}};
 const raw=JSON.stringify({type:'control_observed',result:r})+'\n';
 const args={grantPath:join(temp,'grant.json'),timingPath:join(temp,'timing.json'),operation:op,
  inputPath:join(temp,'input.json'),payloadPath:continuation?join(temp,'payload.json'):undefined,stage:'research',roleMap:{research:{session,model:'fixed-test-model',effort:'medium'}},
  binary:process.execPath,cwd:temp};
 let launches=0,claims=0,unknownTransport=false;
 const options={host:'test-t4',monotonic:()=>5000,wall:()=>500000,
  request:async(host,[verb,request_id,command_id,operation_id,receipt_hash])=>{
   assert.equal(verb,'dispatch');claims++;
   if(unknownTransport)throw Error('lost_receipt');
   if(claims!==1)return {status:'not_confirmed'};
   return {status:'dispatch_consumed',request_id,command_id,operation_id,receipt_hash,kind:'model',
    key:'research',input:null,input_sha256:binding,reserved_seconds:len/1000};
  },
  resume:async(bin,argv,{prompt,timeout})=>{
   launches++;assert.deepEqual(argv.slice(-5),['--model','fixed-test-model','resume',session,'-']);
   assert.ok(argv.includes('model_reasoning_effort='+JSON.stringify('medium')));assert.equal(JSON.parse(prompt).input.request_id,id);assert.equal(JSON.parse(prompt).input.sentinel,'complete evidence');assert.deepEqual(JSON.parse(prompt).evidence,[{sha256:evidenceHash,text:evidenceText}]);assert.equal(timeout,len);
   return {code:0,stdout:Buffer.from([
    {type:'thread.started',thread_id:session},{type:'item.completed',item:{type:'agent_message',text:JSON.stringify({stage_status:continuation?'partial':'success',output:'stage output',reason:continuation?'source unavailable':null})}},
    {type:'turn.completed'}].map(x=>JSON.stringify(x)).join('\n'))};
  }};
 try{
  await writeFile(args.grantPath,raw);
  const evidenceRoot=join(temp,'evidence');await mkdir(evidenceRoot);await writeFile(join(evidenceRoot,evidenceHash),evidenceText);
  await writeFile(args.timingPath,JSON.stringify({receipt_sha256:createHash('sha256').update(raw).digest('hex'),
   request_started_ms:5000,wall_started_ms:500000}));
  if(continuation){
   await writeFile(args.inputPath,frozen);
   await writeFile(args.payloadPath,payload+' ');
   await assert.rejects(executeDirectModel(args,options),/direct_model_payload_binding/);
   await writeFile(args.payloadPath,payload);
  }
  await writeFile(args.inputPath,frozen+' ');
  await assert.rejects(executeDirectModel(args,options),/direct_executor_input_binding/);
  assert.equal(claims,0);assert.equal(launches,0);
  await writeFile(args.inputPath,frozen);
  await writeFile(join(evidenceRoot,evidenceHash),'changed content');
  await assert.rejects(executeDirectModel(args,options),/direct_model_evidence_digest/);
  assert.equal(claims,0);await writeFile(join(evidenceRoot,evidenceHash),evidenceText);
  const completed=await executeDirectModel(args,options);
  assert.equal(completed.result.stage_status,continuation?'partial':'success');assert.equal(completed.body.toString(),'stage output');
   assert.equal(completed.result.reason,continuation?'source unavailable':undefined);
   const {packRoleResult}=await import('../scripts/direct-role-archive.mjs');
   assert.ok(packRoleResult({result:completed.result,body_base64:completed.body.toString('base64')},op,owner,null).bytes.length);
  await assert.rejects(executeDirectModel(args,options),/direct_dispatch_not_confirmed/);
  unknownTransport=true;await assert.rejects(executeDirectModel(args,options),/lost_receipt/);
  assert.equal(launches,1);
 }finally{await rm(temp,{recursive:true,force:true});}
});

for(const action of ['reserve','recover_editor'])test(action+' releases its timing lock only for a confirmed pre-start transport rejection',async()=>{
 const {directClient}=await import('../scripts/direct-research-client.mjs');
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const scratch=await mkdtemp(join(tmpdir(),'direct-reserve-timing-'));
 const commandFile=join(scratch,'command.json'),timing=join(scratch,'timing.json');
 const busy={status:'not_started',code:'handoff_lock_busy',retryable:true};
 const unknown={status:'not_confirmed',code:'direct_result_unknown'};
 const args=['control',id,commandFile,timing];
 try{
  await writeFile(commandFile,JSON.stringify({request_id:id,command_id:owner,action}));
  await assert.rejects(directClient('isolated-t4',args.slice(0,-1),async()=>assert.fail('Missing timing file must not dispatch')),/direct_dispatch_timing_path_required/);
  assert.deepEqual(await directClient('isolated-t4',args,async()=>busy),busy);
  await assert.rejects(readFile(timing),{code:'ENOENT'});
  assert.deepEqual(await directClient('isolated-t4',args,async()=>unknown),unknown);
  assert.equal((await readFile(timing)).length,0);
  await assert.rejects(directClient('isolated-t4',args,async()=>assert.fail('Retained intent must not send again')),{code:'EEXIST'});
 }finally{await rm(scratch,{recursive:true,force:true});}
});

test('fixed role CLI launches original model thread and writes one durable result', {skip:process.platform==='win32'},async()=>{
 const {mkdtemp,writeFile,readFile,rm,mkdir}=await import('node:fs/promises');
 const {tmpdir,uptime}=await import('node:os'),{join}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const {createHash}=await import('node:crypto'),{execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const fixture=await mkdtemp(join(tmpdir(),'direct-role-cli-'));
 const cli=fileURLToPath(new URL('../scripts/direct-role-executor.mjs',import.meta.url));
 const hash=b=>createHash('sha256').update(b).digest('hex'),run=promisify(execFile);
 const op='22222222-2222-4222-8222-222222222222',session='33333333-3333-4333-8333-333333333333';
 const stamp=Date.now();
 const manifest=JSON.stringify({request_id:id,stage:'research',sources:[]});
 const claim={kind:'model',operation_id:op,key:'research',input_sha256:hash(manifest)};
 const envelope=JSON.stringify({type:'control_observed',result:{request_id:id,command_id:owner,dispatch_granted:true,
  operations:[claim],run:{lease_until:stamp+60000},
  direct_grant:{transport:'t4_direct_control_v1',issued_at:(stamp/1000).toFixed(6),dispatch_deadline_ms:stamp+60000}}})+'\n';
 const entry=join(fixture,'fake-codex'),stdout=join(fixture,'started'),state=join(fixture,'.ai-infra-brief');
 try{
  await mkdir(state,{mode:0o700});await mkdir(join(fixture,'out'));
  await writeFile(join(state,'direct-executor.json'),JSON.stringify({host:'isolated-test',binary:entry,cwd:fixture,
   outputRoot:join(fixture,'out'),sourceHosts:['example.org'],roleMap:{research:{session,model:'test-model',effort:'medium'}}}),{mode:0o600});
  await writeFile(join(fixture,'ssh'),'#!'+process.execPath+'\n'+
   'if(process.env.FIXTURE_LOCK_BUSY){if(process.env.FIXTURE_WAIT)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,6000);console.log(JSON.stringify({status:"not_started",code:"handoff_lock_busy",retryable:true}));process.exit(75);}'+
   'const [req,cmd,op,sha]=process.argv.slice(-4);console.log(JSON.stringify({status:"dispatch_consumed",request_id:req,command_id:cmd,operation_id:op,receipt_hash:sha,kind:"model",key:"research",input:null,input_sha256:'+JSON.stringify(claim.input_sha256)+',reserved_seconds:5}));\n',{mode:0o700});
  const events=[{type:'thread.started',thread_id:session},{type:'item.completed',item:{type:'agent_message',text:JSON.stringify({stage_status:'success',output:'fixture-output',reason:null})}},{type:'turn.completed'}];
  await writeFile(entry,'#!'+process.execPath+'\n'+
   'const f=require("node:fs"),a=process.argv.slice(-3);if(a[0]!=="resume"||a[1]!=='+JSON.stringify(session)+'||a[2]!=="-")process.exit(2);'+
   'const data=JSON.parse(f.readFileSync(0));if(data.input.stage!=="research")process.exit(3);f.appendFileSync('+JSON.stringify(stdout)+',"1");console.log('+JSON.stringify(events.map(e=>JSON.stringify(e)).join('\n'))+');\n',{mode:0o700});
  const grant=join(fixture,'grant.json'),timing=join(fixture,'timing.json'),input=join(fixture,'input.json');
  await writeFile(grant,envelope);await writeFile(input,manifest);
  await writeFile(timing,JSON.stringify({receipt_sha256:hash(envelope),request_started_ms:uptime()*1000,wall_started_ms:Date.now()}));
  const command=[cli,'model',grant,timing,op,'research',input];
  const opts={env:{...process.env,HOME:fixture,PATH:fixture+':'+process.env.PATH},timeout:15000};
  await writeFile(input,manifest+' ');
  await assert.rejects(run(process.execPath,command,opts),{code:1});
  await assert.rejects(readFile(join(fixture,'out',op+'.json')),{code:'ENOENT'});
  await writeFile(input,manifest);
  await assert.rejects(run(process.execPath,command,{...opts,env:{...opts.env,FIXTURE_LOCK_BUSY:'1'}}),e=>
   e.code===1&&JSON.parse(e.stdout).status==='not_started');
  await assert.rejects(readFile(join(fixture,'out',op+'.json')),{code:'ENOENT'});
  await assert.rejects(readFile(stdout),{code:'ENOENT'});
  const report=JSON.parse((await run(process.execPath,command,opts)).stdout);
  const stored=JSON.parse(await readFile(report.path,'utf8'));
  assert.equal(report.status,'recorded');assert.equal(stored.result.stage_status,'success');
  assert.equal(Buffer.from(stored.body_base64,'base64').toString(),'fixture-output');
  await assert.rejects(run(process.execPath,command,opts),{code:1});
  assert.equal(await readFile(stdout,'utf8'),'1');
  const pack=fileURLToPath(new URL('../scripts/direct-role-archive.mjs',import.meta.url));
  const archive=join(fixture,'archive.json'),commandId='44444444-4444-4444-8444-444444444444';
  const plan=[pack,report.path,op,commandId,'head-none',archive];
  const first=JSON.parse((await run(process.execPath,plan,opts)).stdout);
  const retained=await readFile(archive);
  assert.equal(first.archive_sha256,hash(retained));
  assert.deepEqual(JSON.parse((await run(process.execPath,plan,opts)).stdout),first);
  await assert.rejects(run(process.execPath,[pack,report.path,op,owner,'head-none',archive],opts),{code:1});
  assert.deepEqual(await readFile(archive),retained);
  const sourceOp='55555555-5555-4555-8555-555555555555',url='https://example.org/source';
  const {researchSourceIdentity}=await import('../scripts/research-control.mjs');
  const identity=researchSourceIdentity({method:'GET',url}).hash;
  const issued=Date.now();
  const sourceGrant=JSON.stringify({type:'control_observed',result:{request_id:id,command_id:owner,dispatch_granted:true,
   operations:[{operation_id:sourceOp,kind:'source',key:identity,input_sha256:identity}],
   run:{lease_until:issued+6000},direct_grant:{transport:'t4_direct_control_v1',issued_at:(issued/1000).toFixed(6),dispatch_deadline_ms:issued+6000}}})+'\n';
  await writeFile(grant,sourceGrant);
  await writeFile(timing,JSON.stringify({receipt_sha256:hash(sourceGrant),request_started_ms:uptime()*1000,wall_started_ms:Date.now()}));
  const sourceCommand=[cli,'source',grant,timing,sourceOp,url];
  await assert.rejects(run(process.execPath,sourceCommand,{...opts,env:{...opts.env,FIXTURE_LOCK_BUSY:'1',FIXTURE_WAIT:'1'}}),error=>{
   assert.deepEqual(JSON.parse(error.stdout),{status:'not_started',code:'stale_direct_dispatch',next_action:'reconcile_original_t4_operation'});
   return error.code===1;
  });
  await assert.rejects(readFile(join(fixture,'out',sourceOp+'.json')),{code:'ENOENT'});
 }finally{await rm(fixture,{recursive:true,force:true});}
});

test('role evidence packs into existing archive protocol with fixed bytes',async()=>{
 const {packRoleResult}=await import('../scripts/direct-role-archive.mjs');
 const {decodeResearchArchive}=await import('../scripts/research-archive.mjs');
 const {createHash}=await import('node:crypto');
 const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
 const op='22222222-2222-4222-8222-222222222222',body=Buffer.from('test output');
 const record={result:{request_id:id,operation_id:op,input_sha256:hash('data'),
  output_sha256:hash(body),stage_status:'success',elapsed_seconds:1.5},body_base64:body.toString('base64')};
 const packed=packRoleResult(record,op,owner,null),archive=decodeResearchArchive(packed.bytes);
 assert.equal(archive.hash,packed.archive_sha256);assert.equal(archive.value.command_id,owner);
 assert.equal(archive.files[0].sha256,packed.result_sha256);assert.equal(archive.files[1].data.toString(),'test output');
 assert.ok(packRoleResult(record,op,owner,null).bytes.equals(packed.bytes));
 assert.throws(()=>packRoleResult({...record,body_base64:Buffer.from('changed').toString('base64')},op,owner,null),/role_evidence_digest/);
 assert.throws(()=>packRoleResult(record,owner,op,null),/role_evidence_binding/);
});


for(const stage of ['editor','research'])test('interactive '+stage+' claim binds exact input and rejects replay',async()=>{
 const {directClient}=await import('../scripts/direct-research-client.mjs');
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createHash}=await import('node:crypto');
 const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
 const temp=await mkdtemp(join(tmpdir(),'direct-editor-claim-'));
 const op='22222222-2222-4222-8222-222222222222';
 const paths=['grant','timing','input'].map(p=>join(temp,p));
 const projected=JSON.stringify({request_id:id,stage,sources:[]});
 const extra=stage==='research'?{schema_version:'model_prepublication_continuation_v1',payload_sha256:digest(projected)}:{};
 const input=JSON.stringify({request_id:id,stage,...extra});
 const payloadFile=join(temp,'next-payload.json');
 const stageStart=join(temp,'stage-start.json'),stageFinish=join(temp,'stage-finish.json');
 const now=1796292000000;
 const payload=JSON.stringify({type:'control_observed',result:{request_id:id,command_id:owner,
  dispatch_granted:true,operations:[{operation_id:op,kind:'model',key:stage,input_sha256:digest(input)}],
  run:{lease_until:now+60000,epoch:2,revision:37},direct_grant:{transport:'t4_direct_control_v1',
   issued_at:(now/1000).toFixed(6),dispatch_deadline_ms:now+60000}}})+'\n';
 let calls=0;
 const request=async(_host,[verb,request_id,command_id,operation_id,receipt_hash])=>{
  assert.equal(verb,'dispatch');assert.equal(receipt_hash,digest(payload));
  if(++calls>1)return {status:'not_confirmed'};
  return {status:'dispatch_consumed',request_id,command_id,operation_id,receipt_hash,
   kind:'model',key:stage,input_sha256:digest(input),reserved_seconds:900};
 };
 const claim=()=>directClient('isolated-t4',[stage+'-claim',id,paths[0],paths[1],op,paths[2],stage==='research'?payloadFile:stageStart],
  request,()=>1000,()=>5000);
 try{
  await writeFile(paths[0],payload);
  await writeFile(paths[1],JSON.stringify({receipt_sha256:digest(payload),request_started_ms:1000,wall_started_ms:5000}));
  if(stage==='research'){
   await writeFile(paths[2],input);
   await writeFile(payloadFile,projected+' ');
   await assert.rejects(claim(),/direct_research_payload_binding/);
   assert.equal(calls,0);
   const oldShape=JSON.stringify({request_id:id,stage,source_rows:[]});
   await writeFile(paths[2],JSON.stringify({...JSON.parse(input),payload_sha256:digest(oldShape)}));
   await writeFile(payloadFile,oldShape);
   await assert.rejects(claim(),/direct_research_sources_required/);
   assert.equal(calls,0);
   await writeFile(payloadFile,projected);
  }
  await writeFile(paths[2],input+' ');
  await assert.rejects(claim(),/direct_executor_input_binding/);
  assert.equal(calls,0);
  await writeFile(paths[2],input);
  const result=await claim();
  assert.equal(result.status,stage+'_dispatch_consumed');
  assert.equal(result.operation_id,op);
  assert.equal(result.reserved_seconds,900);
  assert.equal(result.native_dispatch.status,'dispatch_consumed');
  if(stage==='editor'){
   const startBytes=await readFile(stageStart),start=JSON.parse(startBytes);
   assert.equal(start.grant_revision,37);assert.equal(start.epoch,2);
   assert.equal(start.operation_id,op);assert.equal(start.input_sha256,digest(input));
   assert.equal(start.native_dispatch.status,'dispatch_consumed');
   const noRemote=async()=>assert.fail('Local finish must not contact T4');
   const wallFromStart=()=>Date.parse(start.started_at)+Number((process.hrtime.bigint()-BigInt(start.start_monotonic_ns))/1000000n);
   await assert.rejects(directClient('isolated-t4',['editor-finish',id,stageStart,stageFinish],
    noRemote,undefined,()=>wallFromStart()+5000),/editor_stage_clock_discontinuity/);
   const finish=await directClient('isolated-t4',['editor-finish',id,stageStart,stageFinish],
    noRemote,undefined,wallFromStart);
   assert.equal(finish.stage_start_sha256,digest(startBytes));
   assert.deepEqual(JSON.parse(await readFile(stageFinish)),finish);
   assert.ok(finish.elapsed_seconds>0);
   await assert.rejects(claim(),{code:'EEXIST'});
   assert.equal(calls,1);
  }else{
   await assert.rejects(claim(),/direct_dispatch_not_confirmed/);
   assert.equal(calls,2);
  }
 }finally{await rm(temp,{recursive:true,force:true});}
});

test('native Research archive retains the exact partial result and original findings and rejects stale bytes',async()=>{
 const {packNativeResearch}=await import('../scripts/direct-role-archive.mjs');
 const {decodeResearchArchive}=await import('../scripts/research-archive.mjs');
 const {createHash}=await import('node:crypto');
 const hash=b=>createHash('sha256').update(b).digest('hex');
 const operation='22222222-2222-4222-8222-222222222222',input_sha256='a'.repeat(64),source_checkpoint_sha256='b'.repeat(64);
 const {REQUIRED_RESEARCH_CHECKS}=await import('../scripts/research-coverage.mjs');
 const {DISCOVERY_CHECKS}=await import('../scripts/research-discovery.mjs');
 const checks=Object.fromEntries([...REQUIRED_RESEARCH_CHECKS,...DISCOVERY_CHECKS].map(key=>[key,
  {status:'not_checked',source_ids:[],reason:'Synthetic fixture is not publication-ready'}]));
 const snapshot={request_id:id,input_sha256,source_checkpoint_sha256,sources:[{attempts:1,attempt_records:[{}]}],
  candidates:{mode:'live',items:[]},checks,discovery:{queries:[],backscan:{},followup:{}}};
 const findings=Buffer.from(JSON.stringify(snapshot));
 const bytes=Buffer.from(JSON.stringify({stage:'research',status:'partial',partial_reason:'one missing source',
  request_id:id,operation_id:operation,input_sha256,source_checkpoint_sha256,elapsed_seconds:2.5,
  output_sha256:hash(findings),outputs:[{name:'findings.json',path:'research/'+operation+'/findings.json',
   bytes:findings.length,sha256:hash(findings)}]}));
 const packed=packNativeResearch(bytes,new Map([['findings.json',findings]]),operation,owner,null);
 const archive=decodeResearchArchive(packed.bytes);
 assert.deepEqual(archive.files.find(f=>f.sha256===hash(bytes)).data,bytes);
 assert.deepEqual(archive.files.find(f=>f.sha256===hash(findings)).data,findings);
 const oldShape=Buffer.from(JSON.stringify({...snapshot,sources:[{attempts:1}]}));
 const oldResult=JSON.parse(bytes);
 oldResult.output_sha256=oldResult.outputs[0].sha256=hash(oldShape);
 oldResult.outputs[0].bytes=oldShape.length;
 assert.throws(()=>packNativeResearch(Buffer.from(JSON.stringify(oldResult)),new Map([['findings.json',oldShape]]),
  operation,owner,null),/native_research_snapshot_shape/);
 assert.throws(()=>packNativeResearch(bytes,new Map([['findings.json',Buffer.from('stale')]]),
  operation,owner,null),/native_research_output_digest/);
});
