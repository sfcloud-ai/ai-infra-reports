// Isolated host storage and native-message fixtures; no live uploads or sends.
import test from 'node:test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,chmod} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {HandoffState,handoffScope} from '../scripts/handoff-state.mjs';
import {installFence} from '../scripts/producer-admission-fence.mjs';
import {installSubmission} from '../scripts/slack-submission.mjs';
import {PublisherInbox} from '../scripts/publisher-inbox.mjs';
import {SlackHandoff} from '../scripts/slack-handoff.mjs';
import {handoffTick,validateConfig} from '../scripts/run-handoff.mjs';
import {advanceHandoff} from '../scripts/handoff-worker.mjs';
import {encodeBundle,verifyReportPublication} from '../scripts/report-handoff.mjs';
import {submitDirectReport,directReportStatus,reviseDirectReport} from '../scripts/direct-report-submission.mjs';
import {digest,readReports,REPOSITORY} from '../scripts/archive.mjs';
import {advanceScheduledDelivery} from '../scripts/scheduled-delivery-bridge.mjs';
import {installScheduledTables} from '../scripts/scheduled-delivery-state.mjs';
import {stageFile} from '../scripts/slack-stage-cli.mjs';
import {installResearchArchive,assertResearchArchive,decodeResearchArchive,acceptResearchArchive,advanceResearchArchive,readResearchArchive,selectDirectResearchArchive,receiveDirectResearchArchive,storeResearchArchive,verifyStoredHostArchives,ARCHIVE_SCHEMA,ARCHIVE_CHUNK} from '../scripts/research-archive.mjs';
import {installFixtureAuthority,fixtureNative,fixtureOwner,fixtureCommand} from './helpers/repository-authority-fixture.mjs';
import {REQUIRED_RESEARCH_CHECKS} from '../scripts/research-coverage.mjs';
import {consumeDirectDispatch,executeResearchControl,executeDirectResearchControl,preparePublicationCheck,researchCommandReceipt} from '../scripts/research-control.mjs';
import {SCOPE,DAY,FILES} from './helpers/cloud-sender-fixture.mjs';
import {publicationSite} from './helpers/publication-site.mjs';

const id='morning-20261101-r1',now=1793491210000,ts='1793491201.000001',uuid='d1111111-1111-4111-8111-111111111111';
const fence={generation:'a1111111-1111-4111-8111-111111111111',activation_ts:'1793491200.000000',producer_scope_sha256:'b'.repeat(64),installation:{journal_device:'1',journal_inode:'2',lock_device:'1',lock_inode:'3'}};
const {transport_profile,notification_destination,...identity}=SCOPE;
const config={...identity,ready_for_review:false,producer_app_id:1,merger_app_id:2,slack_token_file:'/private/token',producer_key_file:'/private/key',state_dir:'/private/state',durable_intake:{not_before:'1793462400.000000'},producer_fence:fence,scheduled_delivery:{activation_date:DAY,executable:'/usr/bin/python3',args:[]},slack_submission:{activation_ts:fence.activation_ts,first_report_date:DAY,generation:'b1111111-1111-4111-8111-111111111111'},research_archive:{activation_ts:fence.activation_ts,first_report_date:DAY,generation:'c1111111-1111-4111-8111-111111111111'}};
config.research_control={...config.research_archive,generation:'e1111111-1111-4111-8111-111111111111',protocol:'repository_inputs_v1'};
const directCutover={first_report_date:DAY,legacy_stopped_at:config.durable_intake.not_before};
function packet({data=Buffer.from('{"budget":3600}\n'),path='audit/plan.json',command_id=uuid,previous_sha256=null,request_id=id,report_date=DAY}={}){
 return Buffer.from(JSON.stringify({schema_version:'research_archive_v1',command_id,request_id,report_date,previous_sha256,files:[{path,sha256:digest(data),content_base64:data.toString('base64')}]}));
}
function message(text,source=ts,file){return {type:'message',user:SCOPE.sender_user_id,app_id:SCOPE.sender_user_app_id,ts:source,text:text+' '+SCOPE.sender_attribution_text,...(file?{files:[{id:file}]}:{}),blocks:[{type:'rich_text',elements:[{type:'rich_text_section',elements:[{type:'text',text}]}]},{type:'context',elements:[{type:'mrkdwn',text:SCOPE.sender_attribution_text,verbatim:false}]}]};}
function setup(filename=':memory:'){
 const state=new HandoffState(filename,handoffScope(config));installFence(state.db,fence,'synthetic original',[]);installSubmission(state.db,config,'synthetic staging');installResearchArchive(state.db,config,'synthetic archive');installFixtureAuthority(state,config);return state;
}
function slackFor(messages,bytes,receipt=async()=> '1793491209.000001'){
 return {history:async()=>[],historyPage:async({from,to})=>({messages:messages.filter(m=>m.ts>=from&&m.ts<=to),next_cursor:null}),exactPublish:async source=>messages.find(m=>m.ts===source),download:async(_event,options)=>{assert.equal(options.name,'ai-brief-research-archive.json');return bytes;},controlReceipt:receipt};
}
async function ingest(state,bytes=packet(),source=ts,receipt){
 fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length});
 const msg=message(`!ai-research save ${id} ${digest(bytes)}`,source,'FSOURCE'),slack=slackFor([msg],bytes,receipt);
 await new PublisherInbox(state,config).scan(slack,Math.ceil(Number(source)*1000));await advanceResearchArchive(state,config,slack,now);return slack;
}
const query=(action='head',hash='head',offset=0)=>({query_id:uuid,action,hash,offset});

// Exercise the real receipt adapter against Slack's documented long-message
// split behavior. The returned first message cannot authenticate the full JSON.
async function wireRead(state,action,hash,offset,sequence){
 const source=`${1793491300+sequence}.000001`;let wire;
 const native=new SlackHandoff(config,'synthetic-token',async(url,options)=>{
  assert.equal(new URL(url).pathname,'/api/chat.postMessage');
  const input=JSON.parse(options.body);wire=input.text;
  return Response.json({ok:true,channel:config.channel_id,ts:'1793491400.000001',message:{thread_ts:source,bot_id:config.bot_id,user:config.bot_user_id,text:wire.slice(0,4000)}});
 });
 const msg=message(`!ai-research read ${id} ${uuid} ${action} ${hash} ${offset}`,source);
 const slack=slackFor([msg],null,native.controlReceipt.bind(native));
 const clock=Math.ceil(Number(source)*1000);
 await new PublisherInbox(state,config).scan(slack,clock);
 await advanceResearchArchive(state,config,slack,clock);
 const event=state.db.prepare('SELECT phase,reply_ts FROM research_archive_events WHERE source_ts=?').get(source);
 assert.equal(event.phase,'sent');assert.equal(event.reply_ts,'1793491400.000001');
 assert(Buffer.byteLength(wire)<=4000);return JSON.parse(wire.slice('!ai-research receipt '.length));
}

test('file readback survives the single-message transport limit with complete original bytes',async()=>{
 for(const size of [3208,20010]){
  const state=setup(),data=Buffer.alloc(size,0x9b),bytes=packet({data});try{
   await ingest(state,bytes);const chunks=[];let offset=0,sequence=1;
   do{
    const result=await wireRead(state,'file',digest(data),offset,sequence++);
    const chunk=Buffer.from(result.content_base64,'base64');
    assert.equal(result.offset,offset);assert.equal(result.total_bytes,size);
    assert.equal(result.sha256,digest(data));assert.equal(result.chunk_sha256,digest(chunk));
    chunks.push(chunk);offset=result.next_offset;
   }while(offset!==null);
   assert.deepEqual(Buffer.concat(chunks),data);
   assert.deepEqual(Buffer.from(state.db.prepare('SELECT bytes FROM research_archives').get().bytes),bytes);
  }finally{state.close();}
 }
});

function seedRetainedHostReceipt(state,hash){
 const key='archive:'+hash+':',db=state.db;
 const ticket=db.prepare("SELECT operation_id FROM research_control_ops WHERE request_id=? AND operation_key=? AND phase='acknowledged'").get(id,key+'ticket');
 const receipt='t4-receipt:'+ticket.operation_id+':2026-11-01T00:00:00.000Z';
 db.prepare('DELETE FROM research_control_ops WHERE request_id=? AND operation_key IN (?,?)').run(id,key+'post',key+'complete');
 db.prepare('UPDATE research_archives SET file_id=?,source_ts=? WHERE hash=?').run('t4-sha256:'+hash,receipt,hash);
 db.exec(readFileSync(new URL('../deployment/host-archive-guard.sql',import.meta.url),'utf8').replaceAll('\r\n','\n'));
 return receipt;
}
test('receipt and manifest preserve the recorded transport for existing archives',async()=>{
 const state=setup(),bytes=packet(),hash=digest(bytes);
 try{
  await ingest(state,bytes);
  const read=action=>readResearchArchive(state.db,id,{action,hash,offset:0,query_id:uuid});
  assert.equal(read('receipt').stored.source_ts,ts);
  assert.equal(read('manifest').archive_source_ts,ts);
  const receipt=seedRetainedHostReceipt(state,hash);
  const original=JSON.parse(state.db.prepare('SELECT manifest FROM research_archives WHERE hash=?').get(hash).manifest);
  const key='archive:'+hash+':ticket';
  const ticket=state.db.prepare('SELECT input_hash FROM research_control_ops WHERE request_id=? AND operation_key=?').get(id,key);
  const inputHash=state.db.prepare('UPDATE research_control_ops SET input_hash=? WHERE request_id=? AND operation_key=?');
  inputHash.run('0'.repeat(64),id,key);
  assert.equal(read('receipt').code,'invalid_stored_host_archive');
  inputHash.run(ticket.input_hash,id,key);
  const source=state.db.prepare('UPDATE research_archives SET source_ts=? WHERE hash=?');
  source.run(receipt.slice(0,-24),hash);
  assert.throws(()=>verifyStoredHostArchives(state.db),/invalid_stored_host_archive/);
  source.run(receipt,hash);
  state.db.prepare('UPDATE research_archives SET manifest=? WHERE hash=?').run(JSON.stringify(original,null,2),hash);
  assert.deepEqual(read('receipt').stored,{command_id:uuid,transport:'t4_host_archive',host_receipt_id:receipt});
  const manifest=read('manifest');
  verifyStoredHostArchives(state.db);
  state.db.prepare('DELETE FROM research_archive_heads WHERE report_date=?').run(DAY);
  assert.equal(read('receipt').code,'invalid_stored_host_archive');
  state.db.prepare('INSERT INTO research_archive_heads VALUES(?,?)').run(DAY,hash);
  state.db.prepare("UPDATE research_archives SET manifest='[]' WHERE hash=?").run(hash);
  assert.equal(read('manifest').code,'invalid_stored_host_archive');
  assert.throws(()=>verifyStoredHostArchives(state.db),/invalid_stored_host_archive/);
  assert.equal(manifest.host_receipt_id,receipt);assert.equal(manifest.transport,'t4_host_archive');
  assert.equal(manifest.file_id,undefined);assert.equal(manifest.archive_source_ts,undefined);
  state.db.prepare('UPDATE research_archives SET source_ts=? WHERE hash=?').run(ts,hash);
  assert.equal(read('receipt').code,'invalid_host_archive_provenance');
  state.db.prepare('UPDATE research_archives SET source_ts=?,file_id=? WHERE hash=?').run(receipt,'FTEST',hash);
  assert.equal(read('manifest').code,'invalid_host_archive_provenance');
  assert.deepEqual(Buffer.from(state.db.prepare('SELECT bytes FROM research_archives WHERE hash=?').get(hash).bytes),bytes);
 }finally{state.close();}
});

test('queued read replies preserve the original observation and send typed host provenance',async()=>{
 const state=setup(),hash=digest(packet()),file_id='t4-sha256:'+hash;
 try{
  await ingest(state);
  const source=seedRetainedHostReceipt(state,hash);
  for(const [i,action] of ['manifest','receipt'].entries()){
   const source_ts=String(1793491203+i)+'.000001',query={query_id:uuid,hash,action,offset:0};
   const observed={source_ts,request_id:id,query_id:uuid,archive_sha256:hash,head_sha256:'e'.repeat(64)};
   Object.assign(observed,action==='manifest'?{file_id,archive_source_ts:source,files:[],next_offset:null}:{stored:{file_id,source_ts:source},status:'stored'});
   const initial='!ai-research receipt '+JSON.stringify(observed);
   state.db.prepare("INSERT INTO research_archive_events(source_ts,kind,request_id,hash,query,phase,reply_text) VALUES(?,'read',?,?,?,'ready',?)")
    .run(source_ts,id,hash,JSON.stringify(query),initial);
   let sent;
   await advanceResearchArchive(state,config,{controlReceipt:async(_ts,text)=>{sent=text;return '1793491250.000001';}},now);
   const actual=JSON.parse(sent.slice('!ai-research receipt '.length)),record=actual.stored??actual;
   assert.equal(record.host_receipt_id,source);assert.equal(record.transport,'t4_host_archive');assert.equal(record.file_id,undefined);
   assert.equal(actual.head_sha256,observed.head_sha256);assert.equal(actual.source_ts,source_ts);
   const saved=state.db.prepare('SELECT reply_text,phase FROM research_archive_events WHERE source_ts=?').get(source_ts);
   assert.equal(saved.reply_text,sent);assert.equal(saved.phase,'sent');
  }
 }finally{state.close();}
});

test('long manifest pages fit one authenticated receipt without dropping or repeating files',async()=>{
 const state=setup(),value=JSON.parse(packet());
 value.files=Array.from({length:128},(_,i)=>{
  const data=Buffer.from(`source-${i}`);
  return {path:`sources/${String(i).padStart(3,'0')}-${'x'.repeat(184)}.txt`,sha256:digest(data),content_base64:data.toString('base64')};
 });
 const bytes=Buffer.from(JSON.stringify(value));try{
  await ingest(state,bytes);const files=[];let offset=0,sequence=1;
  do{
   const result=await wireRead(state,'manifest',digest(bytes),offset,sequence++);
   assert.equal(result.archive_sha256,digest(bytes));assert.equal(result.archive_source_ts,ts);
   assert(result.files.length>0&&result.files.length<=32);files.push(...result.files);
   if(result.next_offset!==null)assert.equal(result.next_offset,offset+result.files.length);
   offset=result.next_offset;
  }while(offset!==null);
  assert.deepEqual(files,decodeResearchArchive(bytes).files.map(({data,...file})=>file));
  assert.equal(state.db.prepare('SELECT count(*) n FROM research_archives').get().n,1);
 }finally{state.close();}
});

test('archive requires explicit original policy and leaves report scope unchanged',()=>{
 const state=setup();try{
  assert.equal(validateConfig(config),config);assert.equal(assertResearchArchive(state.db,config),true);
  const reordered={...config,research_archive:{first_report_date:DAY,activation_ts:fence.activation_ts,generation:config.research_archive.generation}};
  assert.equal(assertResearchArchive(state.db,reordered),true);
  const {research_archive,...before}=config;assert.deepEqual(handoffScope(config),handoffScope(before));
  assert.throws(()=>assertResearchArchive(state.db,before),/cannot be removed/);
  assert.throws(()=>installResearchArchive(state.db,config,'again'),/never reinstall/);
  assert.throws(()=>assertResearchArchive(state.db,{...config,research_archive:{...config.research_archive,generation:uuid}}),/binding/);
 }finally{state.close();}
});
test('exact native identity, file, hashes, paths and activation are checked before storage',()=>{
 const bytes=packet(),msg=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE'),window={from:fence.activation_ts,to:(now/1000).toFixed(6)};
 assert.equal(acceptResearchArchive(msg,config,now,window).kind,'save');
 for(const patch of [{user:'UOTHER'},{app_id:'AOTHER'},{edited:{}},{thread_ts:'1793491200.000001'},{blocks:[]},{files:[]}])assert.throws(()=>acceptResearchArchive({...msg,...patch},config,now,window));
 assert.throws(()=>acceptResearchArchive(msg,{...config,research_archive:{...config.research_archive,first_report_date:'2026-11-02'}},now,window));
 for(const path of ['../outside','/absolute','audit/../../outside','audit\\outside','a/./b'])assert.throws(()=>decodeResearchArchive(packet({path})));
 assert.equal(decodeResearchArchive(packet({path:'research-plan.json'})).files.length,1);
 const bad=JSON.parse(bytes);bad.files[0].sha256='f'.repeat(64);assert.throws(()=>decodeResearchArchive(Buffer.from(JSON.stringify(bad))),/bytes differ/);
 bad.files[0].content_base64+='\n';assert.throws(()=>decodeResearchArchive(Buffer.from(JSON.stringify(bad))));
});
test('cloud directory loss and deleted Slack upload still recover exact original files from reopened host state',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'research-durable-')),dbPath=join(dir,'host.sqlite'),cloud=join(dir,'cloud');
 const original=Buffer.concat([Buffer.from('original\r\n'),Buffer.alloc(20000,123)]),bytes=packet({data:original});
 let state=setup(dbPath);
 try{
  await mkdir(cloud);await writeFile(join(cloud,'source.json'),original);await ingest(state,bytes);
  assert.equal(state.pending().length,0);state.close();await rm(cloud,{recursive:true});
  state=new HandoffState(dbPath,handoffScope(config));assertResearchArchive(state.db,config);
  const head=readResearchArchive(state.db,id,query());assert.equal(head.head_sha256,digest(bytes));
  const manifest=readResearchArchive(state.db,id,query('manifest',head.head_sha256));assert.equal(manifest.files[0].sha256,digest(original));
  const restored=[];let offset=0;
  do{const result=readResearchArchive(state.db,id,query('file',digest(original),offset));const chunk=Buffer.from(result.content_base64,'base64');assert.equal(digest(chunk),result.chunk_sha256);restored.push(chunk);offset=result.next_offset;}while(offset!==null);
  assert.deepEqual(Buffer.concat(restored),original);
  assert.equal(readResearchArchive(state.db,id,query('file',digest(original),1)).code,'invalid_file_offset');
  assert.equal(readResearchArchive(state.db,'morning-20261102-r1',query('file',digest(original))).status,'not_found');
 }finally{state.close();await rm(dir,{recursive:true,force:true});}
});
test('coercible identifiers receive durable rejection without repeated downloads',async()=>{
 for(const patch of [{command_id:[uuid]},{previous_sha256:['a'.repeat(64)]}]){
  const state=setup(),bytes=packet(patch);let downloads=0;try{
   assert.throws(()=>decodeResearchArchive(bytes),/identity/);
   const msg=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE'),slack=slackFor([msg],bytes);
   slack.download=async()=>{downloads++;return bytes;};
   fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length});await new PublisherInbox(state,config).scan(slack,now);await advanceResearchArchive(state,config,slack,now);
   assert.equal(readResearchArchive(state.db,id,query('receipt',digest(bytes))).status,'rejected');
   await advanceResearchArchive(state,config,slack,now+600000);await advanceResearchArchive(state,config,slack,now+1200000);
   assert.equal(downloads,1);assert.equal(state.db.prepare('SELECT phase FROM research_archive_events').get().phase,'sent');
   assert.equal(state.db.prepare('SELECT count(*) n FROM research_archives').get().n,0);
  }finally{state.close();}
 }
});
test('archive storage failure stays unhealthy through backoff until stored',async()=>{
 const state=setup(),bytes=packet(),msg=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE');let clock=now,downloads=0;try{
  const slack=slackFor([msg],bytes);slack.download=async()=>{downloads++;if(downloads===1)throw Error('synthetic download failure');return bytes;};
  const io={now:()=>clock,scheduleQuery:()=>assert.fail('no report to schedule'),propose:()=>assert.fail('not report content')};
  fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length});const failed=await handoffTick(state,config,slack,io);assert.equal(failed.healthy,false);assert.equal(failed.blocked_research.length,1);
  clock+=1000;const backoff=await handoffTick(state,config,slack,io);assert.deepEqual(backoff.errors,[]);assert.equal(backoff.healthy,false);assert.equal(backoff.blocked_research[0].source_ts,ts);assert.equal(downloads,1);
  clock+=600000;const recovered=await handoffTick(state,config,slack,io);assert.equal(recovered.healthy,true);assert.deepEqual(recovered.blocked_research,[]);assert.equal(readResearchArchive(state.db,id,query()).status,'stored');
 }finally{state.close();}
});
test('full research command journal refuses new research without rolling back report staging or watermark',async()=>{
 const state=setup(),bytes=packet();try{
  // Constructed capacity fixture; exercise the actual shared native intake.
  state.db.exec("WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<100000) INSERT INTO research_archive_events(source_ts,kind,request_id,hash,phase) SELECT printf('1793400000.%06d',x),'read','morning-20261101-r1','fixture','sent' FROM n");
  const save=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE');
  const stage=message(`!ai-report stage-v2 ${id} ${'a'.repeat(64)} ${uuid}`,'1793491202.000001','FREPORT');
  const inbox=new PublisherInbox(state,config),result=await inbox.scan(slackFor([save,stage],bytes),now);
  assert.equal(result.page_complete,true);assert.equal(result.rejected.length,1);assert.equal(result.rejected[0].code,'research_command_capacity');
  assert.equal(state.db.prepare('SELECT kind FROM slack_submission_events').get().kind,'stage');
  assert.equal(state.db.prepare('SELECT watermark FROM publisher_intake_scan').get().watermark,(now/1000).toFixed(6));
  assert.equal(state.db.prepare('SELECT count(*) n FROM research_archive_events').get().n,100000);
  assert.equal((await inbox.scan(slackFor([save,stage],bytes),now+1000)).rejected.length,0);
 }finally{state.close();}
});
test('permanently invalid native file metadata is rejected once while transport failures remain retryable',async()=>{
 for(const patch of [{name:'wrong.json'},{size:16*1024*1024+1}]){
  const state=setup(),bytes=packet(),msg=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE');let reads=0;try{
   const native=new SlackHandoff(config,'synthetic-token',async url=>{
    assert.equal(new URL(url).pathname,'/api/files.info');reads++;
    return new Response(JSON.stringify({ok:true,file:{id:'FSOURCE',user:config.sender_user_id,user_team:config.team_id,name:'ai-brief-research-archive.json',mode:'snippet',size:bytes.length,...patch}}),{headers:{'content-type':'application/json'}});
   });
   const slack=slackFor([msg],bytes);slack.download=native.download.bind(native);
   fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length});await new PublisherInbox(state,config).scan(slack,now);await advanceResearchArchive(state,config,slack,now);
   assert.equal(readResearchArchive(state.db,id,query('receipt',digest(bytes))).status,'rejected');
   assert.equal(JSON.parse(state.db.prepare('SELECT diagnostic FROM research_archive_events').get().diagnostic).code,'invalid_file_metadata');
   await advanceResearchArchive(state,config,slack,now+600000);await advanceResearchArchive(state,config,slack,now+1200000);
   assert.equal(reads,1);assert.equal(state.db.prepare('SELECT phase FROM research_archive_events').get().phase,'sent');
  }finally{state.close();}
 }
});
test('invalid offsets and missing files return terminal read results without retrying or degrading health',async()=>{
 const state=setup(),bytes=packet();try{
  await ingest(state,bytes);const fileHash=decodeResearchArchive(bytes).files[0].sha256;
  const cases=[['file',fileHash,1,'rejected'],['file',fileHash,ARCHIVE_CHUNK,'rejected'],['manifest',digest(bytes),2,'rejected'],['manifest','f'.repeat(64),0,'not_found'],['file','f'.repeat(64),0,'not_found']];
  for(const [i,[action,hash,offset,status]] of cases.entries()){
   const source=`17934912${11+i}.000001`,clock=1793491211001+i*1000,msg=message(`!ai-research read ${id} ${uuid} ${action} ${hash} ${offset}`,source);let replies=0;
   const slack=slackFor([msg],null,async(_ts,text)=>{replies++;const result=JSON.parse(text.slice('!ai-research receipt '.length));assert.equal(result.status,status);assert.equal(result.query_id,uuid);return '1793491209.000001';});
   const io={now:()=>clock,scheduleQuery:()=>assert.fail('no report'),propose:()=>assert.fail('no report')};
   const result=await handoffTick(state,config,slack,io);assert.equal(result.healthy,true);assert.equal(replies,1);
   await advanceResearchArchive(state,config,slack,clock+600000);assert.equal(replies,1);
   assert.equal(state.db.prepare('SELECT phase FROM research_archive_events WHERE source_ts=?').get(source).phase,'sent');
  }
 }finally{state.close();}
});
test('duplicate saves retain original source; changed operation bytes and stale predecessors cannot replace head',async()=>{
 const state=setup(),bytes=packet();try{
  await ingest(state,bytes);await ingest(state,bytes,'1793491202.000001');
  assert.equal(state.db.prepare('SELECT count(*) n FROM research_archives').get().n,1);
  assert.equal(state.db.prepare('SELECT source_ts FROM research_archives').get().source_ts,ts);
  await ingest(state,packet({data:Buffer.from('changed')}),'1793491203.000001');
  assert.equal(readResearchArchive(state.db,id,query()).head_sha256,digest(bytes));
  const next=packet({command_id:'e1111111-1111-4111-8111-111111111111',previous_sha256:digest(bytes),data:Buffer.from('next')});
  await ingest(state,next,'1793491204.000001');assert.equal(readResearchArchive(state.db,id,query()).head_sha256,digest(next));
  await ingest(state,packet({command_id:'f1111111-1111-4111-8111-111111111111',previous_sha256:digest(bytes)}),'1793491205.000001');
  assert.equal(readResearchArchive(state.db,id,query()).head_sha256,digest(next));
  const rejected=state.db.prepare('SELECT diagnostic FROM research_archive_events WHERE source_ts=?').get('1793491205.000001');
  assert.deepEqual(JSON.parse(rejected.diagnostic),{stage:'research_archive',code:'archive_predecessor_conflict',outcome:'rejected',expected_head:digest(next)});
  assert.equal(readResearchArchive(state.db,'morning-20261102-r1',query()).status,'not_found');
 }finally{state.close();}
});
test('an unavailable predecessor remains pending and can arrive without losing the original child',async()=>{
 const state=setup(),parent=packet(),child=packet({command_id:'e1111111-1111-4111-8111-111111111111',previous_sha256:digest(parent),data:Buffer.from('child')});try{
  await ingest(state,child,ts);const event=state.db.prepare('SELECT * FROM research_archive_events').get();assert.equal(event.phase,'pending');assert.equal(JSON.parse(event.diagnostic).code,'archive_parent_unavailable');
  assert.equal(JSON.parse(event.diagnostic).missing_parent_sha256,digest(parent));
  const {missing_parent_sha256,...legacy}=JSON.parse(event.diagnostic);
  state.db.prepare('UPDATE research_archive_events SET diagnostic=? WHERE source_ts=?').run(JSON.stringify(legacy),ts);
  const msg=message(`!ai-research save ${id} ${digest(child)}`,ts,'FSOURCE');
  await advanceResearchArchive(state,config,slackFor([msg],child),now+600000);
  const refreshed=state.db.prepare('SELECT phase,diagnostic FROM research_archive_events WHERE source_ts=?').get(ts);
  assert.equal(refreshed.phase,'pending');assert.equal(JSON.parse(refreshed.diagnostic).missing_parent_sha256,missing_parent_sha256);
  const unavailable={...slackFor([msg],child),download:async()=>{throw Object.assign(Error('timeout'),{code:'ETIMEDOUT'});}};
  await advanceResearchArchive(state,config,unavailable,now+1200000);
  const transient=JSON.parse(state.db.prepare('SELECT diagnostic FROM research_archive_events WHERE source_ts=?').get(ts).diagnostic);
  assert.equal(transient.code,'ETIMEDOUT');assert.deepEqual(transient.verified_parent,JSON.parse(refreshed.diagnostic));
  const url='https://files.slack.com/files-pri/'+config.team_id+'-'+event.file_id+'/archive';
  const api=new SlackHandoff(config,'synthetic',async address=>address===url?new Response('',{status:503}):
   Response.json({ok:true,file:{id:event.file_id,user:config.sender_user_id,user_team:config.team_id,name:'ai-brief-research-archive.json',mode:'hosted',
    size:child.length,shares:{private:{[config.channel_id]:[{ts}]}},url_private_download:url}}));
  await advanceResearchArchive(state,config,{...slackFor([msg],child),download:api.download.bind(api)},now+1380000);
  const outage=JSON.parse(state.db.prepare('SELECT diagnostic FROM research_archive_events WHERE source_ts=?').get(ts).diagnostic);
  assert.equal(outage.http_status,503);assert.deepEqual(outage.verified_parent,transient.verified_parent);
  const interrupted=new SlackHandoff(config,'synthetic',async()=>new Response(new ReadableStream({
   start(controller){controller.error(Error('fixture interrupted after headers'));}
  })));
  await advanceResearchArchive(state,config,{...slackFor([msg],child),exactPublish:interrupted.exactPublish.bind(interrupted)},now+1440000);
  const partial=JSON.parse(state.db.prepare('SELECT diagnostic FROM research_archive_events WHERE source_ts=?').get(ts).diagnostic);
  assert.equal(partial.code,'transport');assert.deepEqual(partial.verified_parent,transient.verified_parent);
  const edited={...slackFor([msg],child),exactPublish:async()=>({...msg,edited:{ts}})};
  await advanceResearchArchive(state,config,edited,now+1500000);
  const changed=JSON.parse(state.db.prepare('SELECT diagnostic FROM research_archive_events WHERE source_ts=?').get(ts).diagnostic);
  assert.equal(changed.verified_parent,undefined);
  await ingest(state,parent,'1793491202.000001');assert.equal(readResearchArchive(state.db,id,query()).head_sha256,digest(parent));
  await advanceResearchArchive(state,config,slackFor([msg],child),now+1800000);assert.equal(readResearchArchive(state.db,id,query()).head_sha256,digest(child));
 }finally{state.close();}
});
test('commit failure rolls back original bytes, chain head and acknowledgement together',async()=>{
 const state=setup();try{
  state.db.exec("CREATE TRIGGER injected_failure BEFORE INSERT ON research_archive_heads BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
  await ingest(state);assert.equal(state.db.prepare('SELECT count(*) n FROM research_archives').get().n,0);assert.equal(readResearchArchive(state.db,id,query()).status,'not_found');
  assert.equal(state.db.prepare('SELECT phase FROM research_archive_events').get().phase,'pending');
 }finally{state.close();}
});
test('unknown save acknowledgement does not replay it or block a new query of committed host results',async()=>{
 const state=setup(),bytes=packet();let attempts=0;try{
  await ingest(state,bytes,ts,async()=>{attempts++;throw Error('transport outcome unknown');});
  assert.equal(attempts,1);assert.equal(state.db.prepare('SELECT phase FROM research_archive_events').get().phase,'unknown');
  const msg=message(`!ai-research read ${id} ${uuid} receipt ${digest(bytes)} 0`,'1793491202.000001');let reply;
  const slack=slackFor([msg],null,async(_ts,text)=>{reply=text;return '1793491209.000001';});
  fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length});await new PublisherInbox(state,config).scan(slack,now);await advanceResearchArchive(state,config,slack,now);
  assert.equal(attempts,1);assert.match(reply,/"status":"stored"/);assert.match(reply,new RegExp(digest(bytes)));assert.equal(state.pending().length,0);
 }finally{state.close();}
});
test('durable history records file and later read across pages before advancing its watermark',async()=>{
 const state=setup(),bytes=packet(),msg=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE');try{
  const inbox=new PublisherInbox(state,config);
  await inbox.scan({historyPage:async()=>({messages:[msg],next_cursor:'page2'})},now);
  assert.equal(state.db.prepare('SELECT page_cursor FROM publisher_intake_scan').get().page_cursor,'page2');
  await inbox.scan({historyPage:async()=>({messages:[],next_cursor:null})},now);
  assert.equal(state.db.prepare('SELECT count(*) n FROM research_archive_events').get().n,1);
 }finally{state.close();}
});
test('manifest receipt binds the new query thread and preserves the original archive source separately',async()=>{
 const state=setup(),bytes=packet(),readSource='1793491212.000001';try{
  await ingest(state,bytes);const msg=message(`!ai-research read ${id} ${uuid} manifest ${digest(bytes)} 0`,readSource);let reply;
  const slack=slackFor([msg],null,async(thread,text)=>{reply={thread,value:JSON.parse(text.slice('!ai-research receipt '.length))};return '1793491213.000001';});
  await new PublisherInbox(state,config).scan(slack,now+3000);await advanceResearchArchive(state,config,slack,now+3000);
  assert.equal(reply.thread,readSource);assert.equal(reply.value.source_ts,readSource);assert.equal(reply.value.archive_source_ts,ts);assert.equal(reply.value.query_id,uuid);assert.equal(reply.value.archive_sha256,digest(bytes));
 }finally{state.close();}
});
test('archive lane in a real tick persists private bytes without report publication or scheduled admission',async()=>{
 const state=setup(),bytes=packet(),msg=message(`!ai-research save ${id} ${digest(bytes)}`,ts,'FSOURCE');try{
  fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length});const result=await handoffTick(state,config,slackFor([msg],bytes),{now:()=>now,scheduleQuery:()=>assert.fail('no report to schedule'),propose:()=>assert.fail('not report content')});
  assert.deepEqual(result.errors,[]);assert.equal(state.pending().length,0);assert.equal(readResearchArchive(state.db,id,query()).status,'stored');
 }finally{state.close();}
});
const python=process.platform==='win32'?'python':'python3';
test('CD fingerprints exact archive schema and original bytes including unresolved advisory replies',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'research-cd-')),file=join(dir,'host.sqlite'),state=setup(file);
 const snapshot=()=>spawnSync(python,['-B','-c',`from pathlib import Path;from deployment.publisher_cd import snapshot;print(snapshot(Path(${JSON.stringify(file)}),settled=True))`],{encoding:'utf8'});
 try{
  new PublisherInbox(state,config);const before=snapshot();assert.equal(before.status,0,before.stderr);
  await ingest(state,packet(),ts,async()=>{throw Error('unknown reply');});const after=snapshot();assert.equal(after.status,0,after.stderr);assert.notEqual(before.stdout,after.stdout);
  state.db.exec('CREATE INDEX unsupported_research ON research_archives(hash)');assert.notEqual(snapshot().status,0);
 }finally{state.close();await rm(dir,{recursive:true,force:true});}
 const schema=spawnSync(python,['-B','-c','import json;from deployment.publisher_cd import RESEARCH_ARCHIVE_SCHEMA;print(json.dumps(RESEARCH_ARCHIVE_SCHEMA))'],{encoding:'utf8'});
 assert.equal(schema.status,0,schema.stderr);assert.deepEqual(JSON.parse(schema.stdout),ARCHIVE_SCHEMA);
});


test('direct archive commits to original ledger and retries without a duplicate after reopening',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'direct-research-')),dbPath=join(dir,'ledger.sqlite');
 let state=setup(dbPath);
 const bytes=packet(),hash=digest(bytes),auth={request_id:id,owner_id:fixtureOwner,epoch:1};
 try{
  assert.throws(()=>receiveDirectResearchArchive(state.db,config,auth,hash,bytes,now),/direct_archive_not_selected/);
  assert.equal(selectDirectResearchArchive(state.db,config,auth,now).status,'selected');
  assert.throws(()=>receiveDirectResearchArchive(state.db,config,auth,'0'.repeat(64),bytes,now),/archive_envelope_mismatch/);
  assert.throws(()=>receiveDirectResearchArchive(state.db,config,{...auth,epoch:2},hash,bytes,now),/direct_archive_lease/);
  assert.throws(()=>receiveDirectResearchArchive(state.db,config,auth,hash,bytes,now+900000),/direct_archive_lease/);
  assert.equal(receiveDirectResearchArchive(state.db,config,auth,hash,bytes,now).already_stored,false);
  state.close();state=new HandoffState(dbPath,handoffScope(config));
  const actual=readResearchArchive(state.db,id,query('receipt',hash));
  assert.deepEqual(actual.stored,{command_id:uuid,transport:'t4_direct_archive_v1',receipt_id:'t4-direct:'+uuid});
  assert.equal(receiveDirectResearchArchive(state.db,config,auth,hash,bytes,now).already_stored,true);
  const other=packet({data:Buffer.from('different')});
  assert.throws(()=>receiveDirectResearchArchive(state.db,config,auth,digest(other),other,now),/archive_command_id_conflict/);
  assert.deepEqual(state.db.prepare('SELECT hash FROM research_archives').all().map(row=>row.hash),[hash]);
  const next=packet({command_id:'f1111111-1111-4111-8111-111111111111',previous_sha256:hash}),nextHash=digest(next);
  const input={archive_sha256:nextHash,permit_id:null,step:'ticket',file_id:null,source_ts:null,bytes:next.length,sha256:nextHash};
  const command=fixtureCommand(state,config,'reserve',{operations:[{operation_id:'91111111-1111-4111-8111-111111111111',kind:'native',key:'archive:'+nextHash+':ticket',input_sha256:digest(Buffer.from(JSON.stringify(input))),input,max_seconds:0}]});
  assert.throws(()=>executeResearchControl(state.db,config,command,now),/control_transport_mismatch/);
  assert.equal(executeDirectResearchControl(state.db,config,command,now).code,'archive_transport_mismatch');
  assert.throws(()=>storeResearchArchive(state.db,{request_id:id,hash:nextHash,source_ts:ts,file_id:'FOTHER'},next),/archive_transport_mismatch/);
  assert.equal(receiveDirectResearchArchive(state.db,config,auth,nextHash,next,now).already_stored,false);
  assert.equal(readResearchArchive(state.db,id,query()).head_sha256,nextHash);
 }finally{state.close();await rm(dir,{recursive:true,force:true});}
});

test('direct selection cannot take over an edition after a legacy upload reservation',()=>{
 const state=setup(),bytes=packet();
 try{
  fixtureNative(state,config,{hash:digest(bytes),bytes:bytes.length,through:'ticket'});
  assert.throws(()=>selectDirectResearchArchive(state.db,config,{request_id:id,owner_id:fixtureOwner,epoch:1},now),/direct_archive_legacy_in_use/);
 }finally{state.close();}
});


test('Linux direct archive CLI locks the existing ledger and resolves a discarded acknowledgement',{skip:process.platform!=='linux'||process.getuid()===0},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'direct-archive-cli-')),dbPath=join(dir,'handoff.sqlite');
 const configFile=join(dir,'publisher.json'),liveConfig={...config,direct_cutover:directCutover,state_dir:dir};
 const bytes=packet(),hash=digest(bytes),state=setup(dbPath);
 let claim,claimId;
 try{
  new PublisherInbox(state,config);
  const row=state.db.prepare('SELECT plan FROM research_control_runs WHERE request_id=?').get(id);
  // Reuse the exact fixture plan, but exercise a new claim through this process.
  state.db.prepare('DELETE FROM research_control_runs WHERE request_id=?').run(id);
  claim=fixtureCommand(state,config,'claim',{plan_base64:Buffer.from(row.plan).toString('base64')});
  claimId=JSON.parse(claim).command_id;
 }finally{state.close();}
 try{
  await chmod(dbPath,0o600);
  await writeFile(configFile,JSON.stringify(liveConfig),{mode:0o600});
  const entry=fileURLToPath(new URL('../scripts/direct-research-archive.mjs',import.meta.url));
  const cli=(args,input)=>spawnSync(process.execPath,[entry,configFile,...args],{input,encoding:'utf8',timeout:10000});
  const claimArgs=['control',id,claimId,String(claim.length)];
  const rejected=Buffer.from(JSON.stringify({...JSON.parse(claim),epoch:1,command_id:'d1111111-1111-4111-8111-111111111111'}));
  const rejectedId=JSON.parse(rejected).command_id;
  // A semantically rejected (but valid) initial claim is still independently readable.
  const bad=cli(['control',id,rejectedId,String(rejected.length)],rejected);
  assert.equal(bad.status,0,bad.stdout+bad.stderr);
  assert.equal(JSON.parse(bad.stdout).status,'rejected');
  const rejectedRead=cli(['command-receipt',id,uuid,rejectedId]);
  assert.equal(rejectedRead.status,0,rejectedRead.stdout+rejectedRead.stderr);
  assert.equal(JSON.parse(rejectedRead.stdout).original_result.status,'rejected');
  const claimed=cli(claimArgs,claim);
  assert.equal(claimed.status,0,claimed.stdout+claimed.stderr);
  assert.equal(JSON.parse(claimed.stdout).status,'claimed');
  const receipt=cli(['command-receipt',id,uuid,claimId]);
  assert.equal(receipt.status,0,receipt.stdout+receipt.stderr);
  assert.equal(JSON.parse(receipt.stdout).original_hash,digest(claim));
  assert.equal(JSON.parse(receipt.stdout).original_result.status,'claimed');
  const replayed=JSON.parse(cli(claimArgs,claim).stdout);
  assert.equal(replayed.replayed,true);assert.equal(replayed.dispatch_granted,false);
  const truncated=cli(['put',id,fixtureOwner,'1',hash,String(bytes.length)],bytes.subarray(0,-1));
  assert.equal(truncated.status,1);assert.equal(JSON.parse(truncated.stdout).code,'archive_body_length');
  const put=cli(['put',id,fixtureOwner,'1',hash,String(bytes.length)],bytes);
  assert.equal(put.status,0,put.stderr); // Deliberately do not use this receipt.
  const check=cli(['receipt',id,uuid,hash]);
  assert.equal(check.status,0,check.stdout+check.stderr);
  assert.equal(JSON.parse(check.stdout).stored.receipt_id,'t4-direct:'+uuid);
  const retry=cli(['put',id,fixtureOwner,'1',hash,String(bytes.length)],bytes);
  assert.equal(JSON.parse(retry.stdout).already_stored,true);
 }finally{await rm(dir,{recursive:true,force:true});}
});


for(const scenario of ['admission','wrong grant','wrong request member','legacy receipt','status correction'])test(
 scenario==='admission'?'direct publication admits only the existing permitted bytes and records Pages proof locally':
 scenario==='status correction'?'direct publication rejects a fabricated correction signed with the configured reviewer name':
 scenario==='legacy receipt'?'direct publication reconciles an older receipt without allowing fresh unverified delivery':
 `direct publication refuses a rehashed review with ${scenario}`,async()=>{
 const badReview=['wrong grant','wrong request member'].includes(scenario)?scenario:null;
 const dir=await mkdtemp(join(tmpdir(),'direct-publication-cli-')), dbPath=join(dir,'handoff.sqlite');
 const state=setup(dbPath),db=state.db,auth={request_id:id,owner_id:fixtureOwner,epoch:1};
 try{
  new PublisherInbox(state,config);
  selectDirectResearchArchive(db,config,auth,now);
  const files=new Map([...FILES].map(([name,bytes])=>[name.replace('/r1/','/'),bytes]));
  const reportPath=[...files.keys()].find(name=>name.endsWith('/report.json'));
  const report=JSON.parse(files.get(reportPath));
  const event=report.entries[0];
  if(scenario==='status correction')event.source_urls.push('https://example.com/out-of-topic');
  files.set(reportPath,Buffer.from(JSON.stringify(report)));
  const bundle=await encodeBundle(files,id,'a'.repeat(40),'b'.repeat(40));
  const hash=digest(bundle),plan=JSON.parse(Buffer.from(db.prepare('SELECT plan FROM research_control_runs WHERE request_id=?').get(id).plan));
  const editor=randomUUID(), input_hash='c'.repeat(64), descriptor=b=>({sha256:digest(b),bytes:b.length});
  const reserve=fixtureCommand(state,config,'reserve',{operations:[{kind:'model',key:'editor',operation_id:editor,input:null,input_sha256:input_hash,max_seconds:90}]});
  const reserveCmd=JSON.parse(reserve), grant=executeDirectResearchControl(db,config,reserve,now);
  assert.equal(grant.status,'committed',grant.code);
  consumeDirectDispatch(db,config,{id,command_id:reserveCmd.command_id,operation_id:editor,
   receipt_hash:researchCommandReceipt(db,id,reserveCmd.command_id).original_grant_receipt_sha256},now+1);
  const draft=files.get(reportPath),draftHash=digest(draft);
  const members=[...files].map(([publication_path,raw])=>({publication_path,...descriptor(raw)}));
  const reviewRequest=Buffer.from(JSON.stringify({stage:'editor',review_type:'in_stage_independent_fact_check',
   request_id:id,operation_id:editor,independent_role:fixtureOwner,bundle:descriptor(bundle),draft:descriptor(draft),
   files:badReview==='wrong request member'?members.map((f,index)=>index===0?{...f,sha256:'0'.repeat(64)}:f):members}));
  const signoff=Buffer.from(JSON.stringify({type:'in_stage_independent_fact_check',decision:'facts_approved',request_id:id,editor_operation_id:editor,
   editor_grant:{epoch:grant.run.epoch,grant_revision:grant.run.revision,
    grant_command_id:badReview==='wrong grant'?randomUUID():reserveCmd.command_id,input_sha256:input_hash},
   signed_at:new Date(now+1).toISOString(),
   exact_candidate:{'ai-brief-bundle.json':descriptor(bundle),'editor-review-request.json':descriptor(reviewRequest),'draft.json':descriptor(draft)},
   publication_members:members}));
  const stage=Buffer.from(JSON.stringify({stage:'editor',stage_status:'ok',status:'ok',dispatch_started:true,request_id:id,operation_id:editor,elapsed_seconds:1,reserved_seconds:90,
   started_at:new Date(now).toISOString(),finished_at:new Date(now+2).toISOString(),
   input_sha256:input_hash,epoch:grant.run.epoch,revision:grant.run.revision,grant_command_id:reserveCmd.command_id,
   bundle_sha256:hash,draft_sha256:draftHash,output_sha256:draftHash,
   independent_fact_check:descriptor(signoff)}));
  let lastArchive=null;
  const save=(items)=>{
   const [path,data]=items[0];
   const original=JSON.parse(packet({data,path,command_id:randomUUID(),previous_sha256:lastArchive}));
   original.files.push(...items.slice(1).map(([path,bytes])=>({path,sha256:digest(bytes),content_base64:bytes.toString('base64')})));
   const archive=Buffer.from(JSON.stringify(original)),archiveHash=digest(archive);
   assert.equal(receiveDirectResearchArchive(db,config,auth,archiveHash,archive,now).hash,archiveHash);
   lastArchive=archiveHash;
   return archiveHash;
  };
  const editorArchive=save([['stage-result.json',stage],['ai-brief-bundle.json',bundle],['checks/independent-fact-review.json',signoff],
   ['draft.json',draft],['editor-review-request.json',reviewRequest]]
   .map(([path,bytes])=>['editor/'+editor+'/'+path,bytes]));
  const settled=executeDirectResearchControl(db,config,fixtureCommand(state,config,'settle',{operation_id:editor,outcome:'acknowledged',elapsed_seconds:1,
   file_sha256:digest(stage),archive_sha256:editorArchive,native_result:null}),now+2);
  assert.equal(settled.status,'committed',settled.code);
  const auditFor=(bundleSha,draft)=>Buffer.from(JSON.stringify({schema_version:'1.3',date:DAY,audit_valid:true,blockers:[],readiness:'ready',
   editor_publication:{result_sha256:digest(stage),bundle_sha256:bundleSha,signoff_sha256:digest(signoff)},
   delivery_allowed:false,coverage_contract:'daily_required_v1',required_checks:[...REQUIRED_RESEARCH_CHECKS],
   coverage_checked:[...REQUIRED_RESEARCH_CHECKS],coverage_incomplete:[],coverage_unchecked:[],selected_count:1,budget_unknown:true,
   inputs:{prompt_commit:plan.prompt_commit_sha,history_commit:plan.reports_commit_sha,
    prompt_hashes:Object.fromEntries(Object.entries(plan.files).filter(([name])=>name.startsWith('ai_brief/')).map(([name,digest])=>[name.split('/').at(-1),digest])),
    history_sha256:plan.files['reports/index.json'],draft_sha256:digest(draft)},
   limits:{source_attempts:2,model_attempts:1,operation_seconds:180,run_seconds:3600}}));
  const permitFor=async(bytes,draft=files.get(reportPath),signed=true,correction=null)=>{
   const summary=JSON.parse(auditFor(digest(bytes),draft));
   if(!signed)delete summary.editor_publication;
   const members=[['bundle.json',bytes]];
   if(correction){
    summary.editor_publication.correction_sha256=digest(correction);
    members.push(['correction.json',correction]);
   }
   const audit=Buffer.from(JSON.stringify(summary)),archive_sha256=save([...members,['audit.json',audit]]);
   const permitBytes=fixtureCommand(state,config,'permit',{archive_sha256,bundle_sha256:digest(bytes),audit_sha256:digest(audit)});
   return executeDirectResearchControl(db,config,permitBytes,now,{publicationCheck:await preparePublicationCheck(db,permitBytes)});
  };
  if(badReview){
   assert.equal((await permitFor(bundle)).code,'publication_editor_signoff_binding');
   assert.equal(db.prepare('SELECT permit FROM research_control_runs WHERE request_id=?').get(id).permit,null);
   assert.equal(state.get(id),null);
   return;
  }
  const prefix=reportPath.slice(0,-'report.json'.length);
  const article=report.articles[0].id;
  const poster=report.poster;
  const posterMetadata=await sharp(files.get(prefix+poster)).metadata();
  const replacement=sharp({create:{width:posterMetadata.width,height:posterMetadata.height,channels:3,background:'#6d28d9'}});
  const newPoster=await (poster.endsWith('.png')?replacement.png():replacement.jpeg()).toBuffer();
  const alternatives=[
   ['articles/'+article+'.md',Buffer.concat([files.get(prefix+'articles/'+article+'.md'),Buffer.from('\nAltered article.\n')]),
    draft=>draft.articles.find(item=>item.id===article)],
   [poster,newPoster,draft=>draft.images.find(item=>item.path===poster)],
  ];
  for(const [name,bytes,entry] of alternatives){
   // The altered version passes ordinary bundle validation, including raster
   // decoding. A self-consistent audit claim must still match the settled Editor.
   const alternative=new Map(files),draft=structuredClone(report);
   entry(draft).sha256=digest(bytes);
   const draftBytes=Buffer.from(JSON.stringify(draft));
   alternative.set(prefix+name,bytes);
   alternative.set(reportPath,draftBytes);
   const tampered=await encodeBundle(alternative,id,'a'.repeat(40),'b'.repeat(40));
   assert.equal((await permitFor(tampered,draftBytes)).code,'publication_editor_signoff_binding');
   assert.equal(db.prepare('SELECT permit FROM research_control_runs WHERE request_id=?').get(id).permit,null);
   assert.equal(state.get(id),null);
  }
  if(scenario==='status correction'){
   const [articleName,additionalText]=alternatives[0];
   const updatedFiles=new Map(files),updatedReport=structuredClone(report);
   updatedFiles.set(prefix+articleName,additionalText);
   updatedReport.articles[0].sha256=digest(additionalText);
   updatedReport.entries[0].source_urls.pop();
   const updatedDraft=Buffer.from(JSON.stringify(updatedReport));
   updatedFiles.set(reportPath,updatedDraft);
   const updatedBundle=await encodeBundle(updatedFiles,id,'a'.repeat(40),'b'.repeat(40));
   const approval={type:'editor_status_correction_v1',request_id:id,result_sha256:digest(stage),
    original_bundle_sha256:hash,bundle_sha256:digest(updatedBundle),draft_sha256:digest(updatedDraft),
    event_key:event.event_key,decision:'facts_approved',reviewer:fixtureOwner,signed_at:new Date(now+3).toISOString()};
   const raw=approval=>Buffer.from(JSON.stringify(approval));
   assert.equal((await permitFor(updatedBundle,updatedDraft)).code,'publication_editor_signoff_binding');
   assert.equal((await permitFor(updatedBundle,updatedDraft,true,raw(approval))).code,
    'publication_status_correction_not_approved');
   assert.equal(db.prepare('SELECT permit FROM research_control_runs WHERE request_id=?').get(id).permit,null);
   assert.equal(state.get(id),null);
   return;
  }
  const inspect=async(_config,request)=>{
   assert.deepEqual(request,{action:'inspect',request_id:id,report_date:DAY});
   return {complete:true,observed_at:now,read_context:{scheduler_scope_sha256:'d'.repeat(64)},scheduler:null,scheduler_day_claim:null};
  };
  await assert.rejects(submitDirectReport(db,config,{id,owner:fixtureOwner,epoch:1,permitId:uuid},inspect,()=>now),/matching original permit/);
  assert.equal((await permitFor(bundle,files.get(reportPath),false)).code,'publication_editor_signoff_binding');
  const permitResult=await permitFor(bundle);
  assert.equal(permitResult.status,'committed',permitResult.code);
  const args={id,owner:fixtureOwner,epoch:1,permitId:permitResult.run.permit.permit_id};
  for(const outcome of ['absent','branch_only','blocked']){
   await assert.rejects(submitDirectReport(db,config,args,()=>assert.fail('no prior outbound call'),()=>now,async()=>({outcome})),/through the Git gate/);
   assert.equal(state.get(id),null);
  }
  const checked={outcome:'published',sha:'9'.repeat(40),url:'https://github.com/sfcloud-ai/ai-infra-reports/pull/42',reused:true,validation_run_id:101};
  await assert.rejects(submitDirectReport(db,config,args,()=>assert.fail('no outbound write'),()=>now,
   async()=>({...checked,validation_run_id:undefined})),/through the Git gate/);
  assert.equal(state.get(id),null);
  const admit=await submitDirectReport(db,config,args,inspect,()=>now,async(items,base,_identity,options)=>{
   assert.deepEqual(items,files);assert.equal(base,'a'.repeat(40));
   assert.equal(options.admittedReportSha256,draftHash);return checked;
  });
  assert.equal(admit.phase,'pr_open');
  if(process.platform==='linux'&&process.getuid()>0){
   const liveConfig=join(dir,'publisher.json'),queryCode="process.stdin.resume();process.stdin.on('end',()=>console.log(JSON.stringify({complete:true,observed_at:Date.now(),read_context:{scheduler_scope_sha256:'d'.repeat(64)},scheduler:null,scheduler_day_claim:null})))";
   const scheduler={...config.scheduled_delivery,executable:process.execPath,args:['-e',queryCode]};
   db.prepare('UPDATE research_control_runs SET lease_until=? WHERE request_id=?').run(Date.now()+120000,id);
   await chmod(dbPath,0o600);
   await writeFile(liveConfig,JSON.stringify({...config,direct_cutover:directCutover,state_dir:dir,scheduled_delivery:scheduler}),{mode:0o600});
   const main=fileURLToPath(new URL('../scripts/direct-research-archive.mjs',import.meta.url));
   await writeFile(join(dir,'handoff.lock'),'',{mode:0o600,flag:'wx'});
   const call=spawnSync(process.execPath,[main,liveConfig,'submit',id,args.owner,String(args.epoch),args.permitId],{encoding:'utf8',timeout:15000});
   assert.equal(call.status,0,call.stdout+call.stderr);
   assert.equal(JSON.parse(call.stdout).already_admitted,true);
   const historical=spawnSync(process.execPath,[main,liveConfig,'publication',id,uuid],{encoding:'utf8',timeout:15000});
   assert.equal(historical.status,0,historical.stdout+historical.stderr);
   const readback=JSON.parse(historical.stdout);
   assert.equal(readback.status,'admitted');
   assert.equal(readback.receipt_id,admit.receipt_id);
   assert.equal(readback.bundle_sha256,digest(bundle));
   // An already populated ledger makes the isolated direct day reader await bundle decoding.
   const nextDay=spawnSync(process.execPath,[main,liveConfig,'day','morning-20261102-r1',uuid],{encoding:'utf8',timeout:15000});
   assert.equal(nextDay.status,0,nextDay.stdout+nextDay.stderr);
   const result=JSON.parse(nextDay.stdout);
   assert.equal(result.complete,true);
   assert.equal(result.state,'empty');
  }
  assert.equal(admit.already_admitted,false);
  assert.deepEqual(state.get(id).bytes,bundle);
  assert.equal((await submitDirectReport(db,config,args,()=>assert.fail('Already admitted'),()=>now)).already_admitted,true);
  const commit='8'.repeat(40);
  const permit=permitResult.run.permit;
  const badOldAudit=auditFor(digest(bundle),files.get(reportPath));
  const oldAudit=JSON.parse(badOldAudit);
  delete oldAudit.editor_publication;
  const oldAuditBytes=Buffer.from(JSON.stringify(oldAudit));
  const oldArchive=save([['bundle.json',bundle],['audit.json',oldAuditBytes]]);
  const setPermit=value=>db.prepare('UPDATE research_control_runs SET permit=? WHERE request_id=?').run(JSON.stringify(value),id);
  setPermit({...permit,archive_sha256:oldArchive,audit_sha256:digest(oldAuditBytes)});
  await assert.rejects(advanceHandoff(state,id,{
   readPR:()=>assert.fail('An obsolete permit cannot query PR or release delivery'),
  },DAY),/publication_editor_signoff_binding/);
  assert.equal(state.get(id).phase,'pr_open');
  setPermit(permit);
  const admitted=state.get(id);
  assert.equal(state.move(id,'pr_open','received',{...admitted.detail,validation_run_id:undefined}),true);
  await assert.rejects(advanceHandoff(state,id,{
   reconcileProposal:async(_files,_base,{requireGitGate})=>{assert.equal(requireGitGate,true);return {outcome:'absent'};},
   propose:()=>assert.fail('A recovered direct job must never publish Git'),
  },DAY),/through the Git gate/);
  assert.equal(state.get(id).phase,'received');
  await advanceHandoff(state,id,{reconcileProposal:async()=>checked},DAY);
  const base='7'.repeat(40),recoveredHead='6'.repeat(40);
  const recovered={...checked,sha:recoveredHead,url:checked.url.replace(/42$/,'43'),validation_run_id:102};
  const recovery={...args,publicationBase:base};
  await assert.rejects(submitDirectReport(db,config,recovery,()=>assert.fail('must reuse existing admission'),()=>now,
   async()=>({outcome:'blocked'})),/through the Git gate/);
  assert.equal(state.get(id).detail.pr,checked.url);
  const reprojected=await submitDirectReport(db,config,recovery,()=>assert.fail('must reuse existing admission'),()=>now,
   async(items,newBase,_identity,options)=>{
    assert.deepEqual(items,files);assert.equal(newBase,base);
    assert.deepEqual(options.previousPublication,{base:'a'.repeat(40),pr:checked.url,head:checked.sha});
    return recovered;
   });
  assert.equal(reprojected.receipt_id,admit.receipt_id);
  assert.equal((await submitDirectReport(db,config,recovery,()=>assert.fail(),()=>now)).publication_base_sha,base);
  assert.deepEqual(state.get(id).bytes,bundle);
  assert.equal(state.get(id).detail.previous_publications[0].pr,checked.url);
  assert.equal(db.prepare('SELECT count(*) n FROM jobs').get().n,1);
  const git={readPR:async()=>({number:43,state:'closed',merged:true,head:{sha:recoveredHead,repo:{full_name:REPOSITORY}},
   base:{ref:'main',repo:{full_name:REPOSITORY}}}),readMergeCommit:async()=>commit,
   readCommit:async sha=>({sha,parents:[{sha:base}],tree:{sha:'5'.repeat(40)}})};
  await assert.rejects(advanceHandoff(state,id,{...git,readCommit:async sha=>({sha,parents:[{sha:'a'.repeat(40)}],tree:{sha:'5'.repeat(40)}})},DAY),
   /exact proposed tree and base/);
  await advanceHandoff(state,id,git,DAY);
  await assert.rejects(advanceHandoff(state,id,{verify:async()=>({
   publication_status:'verified',commit,bundle_sha256:'0'.repeat(64),
  })},DAY),/Publication proof mismatch/);
  assert.equal(state.get(id).phase,'merged');
  const site=publicationSite({files,slug:DAY+'/r1',sourceCommit:commit,stable:true});
  let verifications=0;
  const io={verify:async(merged,candidate)=>{
   verifications++;
   return verifyReportPublication(merged,candidate,site.fetcher);
  },receipt:()=>assert.fail('Direct publication must not post a Slack receipt'),now:()=>now};
  setPermit({...permit,archive_sha256:oldArchive,audit_sha256:digest(oldAuditBytes)});
  await assert.rejects(advanceHandoff(state,id,io,DAY),/publication_editor_signoff_binding/);
  assert.deepEqual(await advanceScheduledDelivery(state,config,()=>assert.fail('Unconfirmed direct job cannot reach the scheduler')),{phase:'idle'});
  assert.equal(state.db.prepare('SELECT count(*) n FROM scheduled_handoffs').get().n,0);
  setPermit(permit);
  assert.equal(verifications,0);
  if(scenario==='legacy receipt'){
   const merged=state.get(id);
   state.move(id,'merged','verified',{...merged.detail,proof:{publication_status:'verified',commit}});
  }
  await advanceHandoff(state,id,io,DAY);
  assert.equal(verifications,1,'direct receipt uses one full live verification, including after a restart');
  const status=directReportStatus(db,id);
  assert.equal(status.phase,'receipt_sent');
  assert.equal(status.delivery_phase,null); // Pages is not WeCom delivery.
  assert.equal(status.report_commit,commit);
  assert.equal(status.proof.poster_sha256,digest(files.get(prefix+poster)));
  assert.equal(status.proof.bundle_sha256,hash);
  const finalJob=state.get(id);
  assert.equal(state.move(id,'receipt_sent','receipt_sent',{...finalJob.detail,publication_base_sha:'7'.repeat(40)}),true);
  assert.equal(directReportStatus(db,id).publication_base_sha,'7'.repeat(40));
  const delivery={request_id:id,report_date:DAY,report_commit:commit,bundle_sha256:hash,
   status:'sent',phase:'complete',parts_total:2,parts_sent:2,images:[{file_id:'scheduled-poster',status:'sent',error:null}]};
  if(scenario==='legacy receipt'){
   const saved=state.get(id);
   const calls=[];
   const onlyStatus=async(_config,request)=>{
    calls.push(request.action);
    assert.deepEqual(request,{action:'status',request_id:id});return {status:'not_found'};
   };
   assert.equal(state.move(id,'receipt_sent','receipt_sent',{...saved.detail,validation_run_id:undefined}),true);
   const gitBlocked=await advanceScheduledDelivery(state,config,onlyStatus);
   assert.equal(gitBlocked.phase,'reconcile_pending');
   assert.deepEqual(gitBlocked.diagnostic,{stage:'scheduled_delivery',code:'direct_git_gate_required',outcome:'not_started',retryable:false});
   assert.deepEqual(directReportStatus(db,id).delivery.diagnostic,gitBlocked.diagnostic);
   assert.equal(state.move(id,'receipt_sent','receipt_sent',saved.detail),true);
   db.exec('ALTER TABLE research_control_ops RENAME TO unavailable_control_ops');
   try{
    const unavailable=await advanceScheduledDelivery(state,config,onlyStatus);
    assert.equal(unavailable.phase,'reconcile_pending');
    assert.deepEqual(unavailable.diagnostic,{stage:'scheduled_delivery',code:'ERR_SQLITE_ERROR',outcome:'unknown',retryable:false,sqlite_errcode:1});
    assert.deepEqual(directReportStatus(db,id).delivery.diagnostic,unavailable.diagnostic);
   }finally{db.exec('ALTER TABLE unavailable_control_ops RENAME TO research_control_ops');}
   const assertEditorBlocked=async()=>{
    const result=await advanceScheduledDelivery(state,config,onlyStatus);
    assert.equal(result.phase,'reconcile_pending');
    assert.deepEqual(result.diagnostic,{stage:'scheduled_delivery',code:'direct_editor_settlement_required',outcome:'not_started',retryable:false});
    assert.deepEqual(directReportStatus(db,id).delivery.diagnostic,result.diagnostic);
   };
   db.prepare('UPDATE research_control_runs SET permit=? WHERE request_id=?').run('{"permit_id":',id);
   await assertEditorBlocked();
   for(const [field,value] of [['archive_sha256',undefined],['archive_sha256',false],['archive_sha256',42],
    ['archive_sha256',{sha256:editorArchive}],['archive_sha256','not-an-address'],['audit_sha256',null]]){
    setPermit({...permit,[field]:value});
    await assertEditorBlocked();
   }
   setPermit(permit);
   const writeArchive=db.prepare('UPDATE research_archives SET bytes=? WHERE request_id=? AND hash=?');
   const originalArchive=db.prepare('SELECT bytes FROM research_archives WHERE request_id=? AND hash=?').get(id,editorArchive).bytes;
   const corrupted=JSON.parse(Buffer.from(originalArchive));
   corrupted.files[0].content_base64=Buffer.from('Changed Editor stage result').toString('base64');
   writeArchive.run(Buffer.from(JSON.stringify(corrupted)),id,editorArchive);
   await assertEditorBlocked();
   writeArchive.run(Buffer.concat([Buffer.from(originalArchive),Buffer.from('\n')]),id,editorArchive);
   await assertEditorBlocked();
   writeArchive.run(originalArchive,id,editorArchive);
   setPermit({...permit,archive_sha256:oldArchive,audit_sha256:digest(oldAuditBytes)});
   await assertEditorBlocked();
   assert.deepEqual(calls,Array(12).fill('status'));
   assert.equal(state.db.prepare('SELECT phase FROM scheduled_handoffs WHERE request_id=?').get(id).phase,'new');
   const alreadyDelivered=await advanceScheduledDelivery(state,config,async(_config,request)=>{
    assert.deepEqual(request,{action:'status',request_id:id});return delivery;
   });
   assert.equal(alreadyDelivered.phase,'complete');
   assert.equal(directReportStatus(db,id).delivery.parts_sent,2);
   return;
  }
  let checks=0;
  await handoffTick(state,{...config,direct_cutover:directCutover},null,{scheduleQuery:async(_config,request)=>{
   checks++;
   if(checks===1){
    assert.deepEqual(request,{action:'status',request_id:id});return {status:'not_found'};
   }
   assert.deepEqual(request,{action:'admit',request_id:id,report_commit:commit,bundle_base64:bundle.toString('base64')});
   return delivery;
  },now:()=>now});
  assert.equal(checks,2);
  assert.equal(directReportStatus(db,id).delivery_phase,'complete');
  assert.equal(directReportStatus(db,id).delivery.parts_sent,2);
 }finally{state.close();await rm(dir,{recursive:true,force:true});}
});


test('direct correction carries the verified original receipt without replaying its delivery',async()=>{
 const state=setup(),db=state.db;
 const day='2026-12-03',id='morning-20261203-r1',now=Date.parse(day+'T09:00:00+08:00');
 try{
  db.exec('CREATE TABLE research_direct_archive_runs(request_id TEXT PRIMARY KEY NOT NULL)');
  db.prepare('INSERT INTO research_direct_archive_runs VALUES (?)').run(id);
  const files=new Map([...await readReports('.')].filter(([name])=>name.startsWith('reports/'+day+'/')));
  assert.ok(files.size>6);
  const reportPath=[...files.keys()].find(name=>name.endsWith('/report.json'));
  const report=JSON.parse(files.get(reportPath));
  report.schema_version='1.0';
  delete report.page_delivery;delete report.revision_notice;
  files.set(reportPath,Buffer.from(JSON.stringify(report)));
  const main='a'.repeat(40),prompt='b'.repeat(40),merge='c'.repeat(40);
  const previousBytes=await encodeBundle(files,id,main,prompt),previousHash=digest(previousBytes);
  const proof={publication_status:'verified',commit:merge,bundle_sha256:previousHash};
  db.prepare("INSERT INTO jobs VALUES(?,?,?,?,'receipt_sent',?)").run(id,previousHash,'t4-direct-submit:'+uuid,previousBytes,
   JSON.stringify({intake_transport:'t4_direct_publication_v1',permit_id:uuid,commit:merge,proof}));
  installScheduledTables(db,['scheduled_handoffs','scheduled_bridge_scope']);
  const binding={request_id:id,report_date:day,report_commit:merge,bundle_sha256:previousHash};
  const first={...binding,status:'sent',phase:'complete',parts_total:2,parts_sent:2,
   images:[{file_id:'scheduled-poster',status:'sent',error:null}]};
  db.prepare('INSERT INTO scheduled_handoffs VALUES(?,?,?,?,0)').run(id,JSON.stringify(binding),'complete',
   JSON.stringify({...first,parts_sent:1}));
  const update=id.replace(/r1$/,'r2');
  Object.assign(report,{schema_version:'1.1',revision:2,revision_notice:{kind:'correction',summary:'Corrects the source attribution'}});
  files.set(reportPath,Buffer.from(JSON.stringify(report)));
  const bytes=await encodeBundle(files,update,main,prompt),input={id:update,commandId:uuid,hash:digest(bytes),previousHash};
  const revise=(args=input,clock=()=>now,lookup=async()=>({outcome:'published',sha:'9'.repeat(40),url:'https://github.com/sfcloud-ai/ai-infra-reports/pull/43',reused:true,validation_run_id:102}))=>reviseDirectReport(db,config,args,bytes,clock,lookup);
  await assert.rejects(revise(),/predecessor delivery not complete/);
  assert.equal(directReportStatus(db,update).status,'not_found');
  db.prepare('UPDATE scheduled_handoffs SET result=? WHERE request_id=?').run(JSON.stringify(first),id);
  await assert.rejects(revise({...input,previousHash:'0'.repeat(64)}),/Previous publication receipt/);
  await assert.rejects(revise(input,()=>now+86400000),/current day/);
  await assert.rejects(revise(input,()=>now,async()=>({outcome:'absent'})),/through the Git gate/);
  assert.equal(state.get(update),null);
  const admitted=await revise();assert.equal(admitted.already_admitted,false);
  assert.equal((await revise()).already_admitted,true);
  await assert.rejects(revise({...input,commandId:fixtureOwner}),/conflicts/);
  const correctedProof={publication_status:'verified',commit:merge,bundle_sha256:input.hash};
  const admittedJob=state.get(update);
  state.move(update,'pr_open','verified',{...admittedJob.detail,commit:merge,proof:correctedProof});
  await advanceHandoff(state,update,{verify:async()=>correctedProof,receipt:async()=>assert.fail('No Slack receipt')},day);
  assert.equal(directReportStatus(db,update).phase,'receipt_sent');
  const second={...binding,request_id:update,bundle_sha256:input.hash,report_revision:2,
   delivery_kind:'revision_update',status:'sent',phase:'complete',parts_total:1,parts_sent:1,images:[]};
  let admits=0;
  const query=async(_config,request)=>{
   assert.equal(request.request_id,update,'Must never re-admit the original');
   if(request.action==='status')return admits===0?{status:'not_found'}:second;
   assert.equal(request.action,'admit');
   assert.deepEqual(Buffer.from(request.bundle_base64,'base64'),bytes);
   admits++;
   throw Error('Simulated reply loss after the receiver accepted');
  };
  assert.equal((await advanceScheduledDelivery(state,config,query)).phase,'reconcile_pending');
  assert.equal((await advanceScheduledDelivery(state,config,query)).phase,'complete');
  assert.equal(admits,1);
  assert.deepEqual(directReportStatus(db,update).delivery,second);
  assert.deepEqual(directReportStatus(db,id).delivery,first);
  assert.equal(db.prepare('SELECT count(*) n FROM jobs').get().n,2);
 }finally{state.close();}
});
