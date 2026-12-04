import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {readReports,digest,REPOSITORY} from "../scripts/archive.mjs";
import {encodeBundle,decodeBundle,acceptMessage,boundedBytes,verifyReportPublication,MAX_BUNDLE} from "../scripts/report-handoff.mjs";
import {publicationSite} from "./helpers/publication-site.mjs";
import {HandoffState} from "../scripts/handoff-state.mjs";
import {advanceHandoff} from "../scripts/handoff-worker.mjs";
import {SlackHandoff,publicGitHub,publicMergeCommit} from "../scripts/slack-handoff.mjs";
import {validateConfig} from "../scripts/run-handoff.mjs";
import {propose} from "../scripts/propose.mjs";
import {FakeGitHub} from "./helpers/fake-github.mjs";
const base="a".repeat(40),prompt="b".repeat(40),head="c".repeat(40),merge="d".repeat(40),tree="e".repeat(40);
const root="reports/2026-10-31/r1/",request="morning-2026-10-31",ts="1793448000.000001",now=Number(ts)*1000;
const config={team_id:"T123",channel_id:"C123",sender_user_id:"U123",bot_user_id:"U456",bot_id:"B456",producer_app_id:10,merger_app_id:11,slack_token_file:path.resolve("slack-token"),producer_key_file:path.resolve("producer-key"),state_dir:path.resolve("state"),ready_for_review:false};
const files=new Map([...await readReports("tests/fixtures/archive")].filter(([p])=>p.startsWith(root)));
const png=await sharp({create:{width:20,height:20,channels:3,background:"white"}}).png().toBuffer();
const report=JSON.parse(files.get(root+"report.json"));report.poster="assets/poster.png";report.images=[{path:report.poster,sha256:digest(png),alt:"Test poster"}];
files.set(root+"report.json",Buffer.from(JSON.stringify(report)));files.set(root+report.poster,png);
const bytes=await encodeBundle(files,request,base,prompt),bundle=await decodeBundle(bytes);
const event={request_id:request,source_ts:ts,hash:digest(bytes),file_id:"F123"};
const message={type:"message",subtype:"file_share",user:"U123",ts,text:`!ai-report publish ${request} ${event.hash}`,files:[{id:"F123"}]};
const proof={publication_status:"verified",commit:merge,url:"https://sfcloud-ai.github.io/ai-infra-reports/2026-10-31/r1/",bundle_sha256:event.hash,request_id:request,delivery_allowed:false};
function rig(state=new HandoffState(":memory:",config)){
 state.admit(event,bytes);let proposals=0,receipts=0,verified=0;
 const io={propose:async()=>{proposals++;return {url:`https://github.com/${REPOSITORY}/pull/4`,sha:head};},readPR:async()=>({number:4,state:"closed",merged:true,merge_commit_sha:merge,head:{sha:head,repo:{full_name:REPOSITORY}},base:{ref:"main",repo:{full_name:REPOSITORY}}}),readMergeCommit:async()=>merge,readCommit:async sha=>({sha,tree:{sha:tree},parents:[{sha:base}]}),verify:async()=>{verified++;return proof;},receipt:async()=>{receipts++;return "1793448300.000001";}};
 return {state,io,counts:()=>({proposals,receipts,verified})};
}
test("transport round-trip is data-only and feeds the existing validating publisher",async()=>{
 assert.equal(bundle.data.prompt_commit_sha,prompt);assert.equal(bundle.files.size,files.size);
 const api=new FakeGitHub();const result=await propose(api,bundle.files,api.base);
 assert.match(result.url,/\/pull\//);assert.equal(api.pulls[0].draft,true);
});
test("rollback resumes an admitted dotted report while fresh proposals stay blocked",async()=>{
 const api=new FakeGitHub(),dotted=new Map(files),meta=root+"report.json";
 const edition=JSON.parse(dotted.get(meta));
 edition.entries[0].event_key="arxiv-2612.06289v1-suga";
 dotted.set(meta,Buffer.from(JSON.stringify(edition)));
 const admitted=await encodeBundle(dotted,request,api.base,prompt);
 await assert.rejects(()=>propose(api,dotted,api.base),/validation/);
 await assert.rejects(()=>propose(api,dotted,api.base,{admittedReportSha256:"0".repeat(64)}),/validation/);
 assert.equal(api.pulls.length,0);
 const state=new HandoffState(":memory:",config);
 try{
  state.admit({...event,hash:digest(admitted)},admitted);
  await advanceHandoff(state,request,{propose:(files,base,options)=>propose(api,files,base,options)});
  assert.equal(state.get(request).phase,"pr_open");
  assert.equal(api.pulls.length,1);
 }finally{state.close();}
});
test("bundle rejects extra authority fields, traversal, undeclared files, hash drift and duplicate paths",async()=>{
 for(const mutate of [d=>d.token="secret",d=>d.files[0].path="../x",d=>d.files[0].sha256="0".repeat(64),d=>d.files.push(d.files[0]),d=>d.files[0].base64+="\n",d=>d.repository="other/repo"]){
  const d=JSON.parse(bytes);mutate(d);await assert.rejects(()=>decodeBundle(Buffer.from(JSON.stringify(d))));
 }
 await assert.rejects(()=>decodeBundle(Buffer.alloc(MAX_BUNDLE+1)),/byte limit/);
 const noPoster=new Map(files);const r={...report,poster:null};noPoster.set(root+"report.json",Buffer.from(JSON.stringify(r)));
 await assert.rejects(()=>encodeBundle(noPoster,request,base,prompt),/poster/);
});
test("intake pins authenticated human sender and rejects edits, threads, bots, stale and malformed commands",()=>{
 assert.deepEqual(acceptMessage(message,config,now),event);assert.equal(acceptMessage({text:"!ai-brief x ping"},config,now),null);
 assert.deepEqual(acceptMessage({...message,thread_ts:ts},config,now),event);
 for(const patch of [{user:"U999"},{edited:{}},{hidden:true},{thread_ts:"1793447999.000001"},{bot_id:"B456"},{app_id:"A123"},{subtype:"message_changed"},{ts:"1.000000"},{files:[]},{text:message.text+" extra"}])assert.throws(()=>acceptMessage({...message,...patch},config,now));
});
test("App intake pins user, bot and App IDs without accepting a general bot allowlist",()=>{
 const appConfig=validateConfig({...config,sender_user_id:"U789",sender_bot_id:"B789",sender_app_id:"A789"});
 const appMessage={...message,user:"U789",bot_id:"B789",app_id:"A789"};
 assert.deepEqual(acceptMessage(appMessage,appConfig,now),event);
 assert.deepEqual(acceptMessage({...appMessage,subtype:"bot_message"},appConfig,now),event);
 assert.throws(()=>acceptMessage(appMessage,config,now));
 for(const patch of [{user:"U123"},{bot_id:"B999"},{app_id:"A999"},{bot_id:undefined},{app_id:undefined},{files:[]},{edited:{}},{thread_ts:"1793447999.000001"}])assert.throws(()=>acceptMessage({...appMessage,...patch},appConfig,now));
 assert.throws(()=>acceptMessage({...message,user:"U789"},appConfig,now));
 for(const patch of [{sender_bot_id:"B789"},{sender_app_id:"A789"},{sender_bot_id:null,sender_app_id:"A789"},{sender_bot_id:"B456",sender_app_id:"A789"}])assert.throws(()=>validateConfig({...config,...patch}));
});
const userAppConfig=validateConfig({...config,sender_user_app_id:"A789",sender_attribution_text:"*Sent using* <@U789>"});
function connectorMessage(command=message.text){
 return {...message,subtype:undefined,app_id:"A789",text:command+" "+userAppConfig.sender_attribution_text,
  blocks:[{type:"rich_text",block_id:"variable",elements:[{type:"rich_text_section",elements:[{type:"text",text:command}]}]},
          {type:"context",elements:[{type:"mrkdwn",text:userAppConfig.sender_attribution_text,verbatim:false}]}]};
}
test("user-authorized connector requires the exact user, App and visible native upload command",()=>{
 const m=connectorMessage();assert.deepEqual(acceptMessage(m,userAppConfig,now),event);
 assert.deepEqual(acceptMessage({...m,subtype:"file_share"},userAppConfig,now),event);
 for(const c of [config,{...config,sender_bot_id:"B789",sender_app_id:"A789"}])assert.throws(()=>acceptMessage(m,c,now));
 for(const patch of [{user:"U999"},{app_id:"A999"},{app_id:undefined},{bot_id:"B789"},{subtype:"bot_message"},{subtype:"message_changed"},{edited:{}},{hidden:true},{thread_ts:"1793447999.000001"},{ts:"1793440000.000001"},{ts:"1793449000.000001"},{files:[]},{files:[{id:"F123"},{id:"F999"}]},{attachments:[{text:"another command"}]},{attachments:{}},{text:message.text},{text:m.text+" extra"},{blocks:[]}]){
  assert.throws(()=>acceptMessage({...m,...patch},userAppConfig,now));
 }
 for(const mutate of [
  x=>x.blocks[0].elements[0].elements[0].text+=" altered",
  x=>x.blocks[0].elements[0].elements.push({type:"text",text:"hidden authority"}),
  x=>x.blocks[0].elements[0].elements[0].style={bold:true},
  x=>x.blocks[0].elements.push({type:"rich_text_section",elements:[]}),
  x=>x.blocks[1].elements[0].text="*Sent using* <@U999>",
  x=>x.blocks[1].elements[0].verbatim=true,
  x=>x.blocks[1].accessory={type:"image",image_url:"https://invalid.example/"},
  x=>x.blocks.push({type:"section",text:{type:"plain_text",text:"extra"}})
 ]){const changed=structuredClone(m);mutate(changed);assert.throws(()=>acceptMessage(changed,userAppConfig,now));}
});
test("connector configuration cannot ambiguously combine sender modes or omit attribution",()=>{
 for(const patch of [
  {sender_user_app_id:"A789"},{sender_attribution_text:"*Sent using* <@U789>"},
  {sender_user_app_id:"A789",sender_attribution_text:""},
  {sender_user_app_id:"A789",sender_attribution_text:"*Sent using* <@U789>\nextra"},
  {...userAppConfig,sender_bot_id:"B789",sender_app_id:"A789"}
 ])assert.throws(()=>validateConfig({...config,...patch}));
});
test("connector upload replay, changed bytes and identity migration cannot silently create another job",async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),"connector-replay-")),filename=path.join(dir,"state.sqlite");
 let state;
 try{
  const accepted=acceptMessage(connectorMessage(),userAppConfig,now);
  state=new HandoffState(filename,userAppConfig);state.admit(accepted,bytes);
  assert.throws(()=>state.admit({...accepted,source_ts:"1793448001.000001"},bytes),/reused/);
  assert.throws(()=>state.admit(accepted,Buffer.from("edited native snippet")),/digest/);
  assert.deepEqual(state.pending(),[request]);state.close();state=null;
  assert.throws(()=>new HandoffState(filename,{...userAppConfig,sender_user_app_id:"A999"}),/identity changed/);
  assert.throws(()=>new HandoffState(filename,config),/identity changed/);
 }finally{state?.close();await rm(dir,{recursive:true,force:true});}
});

test("publisher manifest grants exactly the required bot scopes and no other integration surfaces",async()=>{
 const manifest=JSON.parse(await readFile("deployment/slack-publisher.manifest.json","utf8"));
 assert.deepEqual(Object.keys(manifest).sort(),["display_information","features","oauth_config","settings"]);
 assert.deepEqual(Object.keys(manifest.oauth_config),["scopes"]);assert.deepEqual(Object.keys(manifest.oauth_config.scopes),["bot"]);
 assert.deepEqual(manifest.oauth_config.scopes.bot.slice().sort(),["chat:write","files:read","groups:history","groups:read"]);
 assert.deepEqual(Object.keys(manifest.features),["bot_user"]);
 assert.deepEqual(manifest.settings,{org_deploy_enabled:false,socket_mode_enabled:false,token_rotation_enabled:false});
});
test("durable intake rejects changed/reposted request IDs and mismatched identities after reopening",async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),"handoff-test-")),filename=path.join(dir,"state.sqlite");
 let state;
 try{
  state=new HandoffState(filename,config);state.admit(event,bytes);state.admit(event,bytes);
  assert.equal(state.pending().length,1);assert.throws(()=>state.admit({...event,source_ts:"1793448001.000001"},bytes),/reused/);
  state.move(request,"received","proposing",{});state.close();state=null;
  state=new HandoffState(filename,Object.fromEntries(Object.entries(config).reverse()));assert.equal(state.get(request).phase,"proposing");assert.deepEqual(state.pending(),[request]);state.close();state=null;
  assert.throws(()=>new HandoffState(filename,{...config,channel_id:"C999"}),/identity changed/);
 }finally{state?.close();await rm(dir,{recursive:true,force:true});}
});
test("one request reaches the receipt only after exact merge and repeated publication verification",async()=>{
 const {state,io,counts}=rig();try{
  for(const phase of ["pr_open","merged","verified","receipt_sent"]){await advanceHandoff(state,request,io);assert.equal(state.get(request).phase,phase);}
  await advanceHandoff(state,request,io);assert.deepEqual(counts(),{proposals:1,receipts:1,verified:2});
 }finally{state.close();}
});

const mergedPR={number:4,state:"closed",merged:true,merged_at:"2026-10-31T12:05:00Z",merged_by:{id:42}};
const mergeEvent={id:1234,event:"merged",commit_id:merge,commit_url:`https://api.github.com/repos/${REPOSITORY}/commits/${merge}`,created_at:mergedPR.merged_at,actor:{id:42}};
test("merge SHA comes from the pinned complete timeline when the PR omits its legacy field",async()=>{
 for(const extra of [{},{merge_commit_sha:null},{merge_commit_sha:merge}]){
  let calls=0;
  assert.equal(await publicMergeCommit("4",{...mergedPR,...extra},async(url,o)=>{
   calls++;assert.equal(url,`https://api.github.com/repos/${REPOSITORY}/issues/4/timeline?per_page=100`);
   assert.equal(o.redirect,"error");assert.equal(o.headers.authorization,undefined);assert.equal(o.headers["x-github-api-version"],"2026-03-10");
   return Response.json([{event:"referenced",commit_id:head},mergeEvent]);
  }),merge);assert.equal(calls,1);
 }
});

test("merge evidence rejects missing, conflicting, spoofed, unrelated and incomplete events",async()=>{
 for(const events of [[],[{event:"referenced",commit_id:merge}],[mergeEvent,mergeEvent],[null],{},
  ...[{id:0},{commit_id:head},{commit_url:`https://api.github.com/repos/other/repo/commits/${merge}`},
      {commit_url:`https://evil.example/commits/${merge}`},{created_at:"2026-10-31T12:06:00Z"},{actor:{id:99}}].map(patch=>[{...mergeEvent,...patch}])]){
  await assert.rejects(()=>publicMergeCommit(4,mergedPR,async()=>Response.json(events)));
 }
 await assert.rejects(()=>publicMergeCommit(4,{...mergedPR,merge_commit_sha:head},async()=>Response.json([mergeEvent])),/Conflicting/);
 for(const link of [`<https://api.github.com/repos/${REPOSITORY}/issues/4/timeline?page=2>; rel="next"`,"<https://evil.example/next>; rel=\"next\""]){
  let calls=0;await assert.rejects(()=>publicMergeCommit(4,mergedPR,async()=>{calls++;return Response.json([mergeEvent],{headers:{link}});}),/Incomplete/);assert.equal(calls,1);
 }
 for(const [number,patch]of [["../4",{}],[Number.MAX_SAFE_INTEGER+1,{}],[5,{}],[4,{merged:false}],[4,{merged:"true"}],[4,{state:"open"}],[4,{merged_at:null}],[4,{merged_by:null}]]){
  let calls=0;await assert.rejects(()=>publicMergeCommit(number,{...mergedPR,...patch},async()=>{calls++;return Response.json([mergeEvent]);}));assert.equal(calls,0);
 }
 await assert.rejects(()=>publicMergeCommit(4,mergedPR,async()=>Response.json({message:"rate limited"},{status:403})),/Remote read failed/);
});

test("merge timestamps require canonical UTC seconds and allow only the observed forward tick",async()=>{
 const read=(mergedAt,createdAt)=>publicMergeCommit(4,{...mergedPR,merged_at:mergedAt},async()=>
  Response.json([{...mergeEvent,created_at:createdAt}]));
 assert.equal(await read("2024-02-29T23:59:59Z","2024-03-01T00:00:00Z"),merge);
 await assert.rejects(()=>read("2026-03-01T12:05:00Z","2026-02-29T12:05:01Z"),/Merge event identity mismatch/);
 for(const createdAt of ["2026-10-31T12:04:59Z","2026-10-31T12:05:02Z",null]){
  await assert.rejects(()=>read(mergedPR.merged_at,createdAt),/Merge event identity mismatch/);
 }
 for(const invalid of ["2026-02-29T12:05:00Z","2026-10-30T24:00:00Z","2026-10-31T12:05:00.000Z",
                       "2026-10-31T12:05:00+00:00","2026-10-31T12:05:00z","2026-10-31T12:05:00Z\n"]){
  await assert.rejects(()=>read(invalid,invalid),/Merged PR event metadata required/);
  await assert.rejects(()=>read(mergedPR.merged_at,invalid),/Merge event identity mismatch/);
 }
 const delayed={...mergeEvent,created_at:"2026-10-31T12:05:01Z"};
 const timeline=async()=>Response.json([delayed]);
 assert.equal(await publicMergeCommit(4,{...mergedPR,merge_commit_sha:merge},timeline),merge);
 await assert.rejects(()=>publicMergeCommit(4,{...mergedPR,merge_commit_sha:head},timeline),/Conflicting/);
 await assert.rejects(()=>publicMergeCommit(4,mergedPR,async()=>Response.json([{...delayed,actor:{id:99}}])),/identity mismatch/);
});

for(const [legacyField,createdAt] of [[{},mergedPR.merged_at],[{merge_commit_sha:null},"2026-10-31T12:05:01Z"]]){
 test(`a persisted pr_open job resumes without re-proposing with timeline timestamp ${createdAt}`,async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),"merge-resume-")),filename=path.join(dir,"state.sqlite");let current;
  try{
   const {state,io,counts}=rig(new HandoffState(filename,config));current=state;
   await advanceHandoff(current,request,io);
   assert.equal(current.get(request).phase,"pr_open");
   current.close();current=null;
   current=new HandoffState(filename,config);
   const read=io.readPR;
   io.readPR=async()=>{const pr={...await read(),...mergedPR};delete pr.merge_commit_sha;return {...pr,...legacyField};};
   io.readMergeCommit=(n,pr)=>publicMergeCommit(n,pr,async()=>Response.json([{...mergeEvent,created_at:createdAt}]));
   for(const phase of ["merged","verified","receipt_sent","receipt_sent"]){await advanceHandoff(current,request,io);assert.equal(current.get(request).phase,phase);}
   assert.equal(current.get(request).detail.commit,merge);
   assert.deepEqual(counts(),{proposals:1,receipts:1,verified:2});
  }finally{current?.close();await rm(dir,{recursive:true,force:true});}
 });
}

test("missing merge evidence preserves the existing job and cannot send or re-propose",async()=>{
 const {state,io,counts}=rig();try{
  await advanceHandoff(state,request,io);const before=state.get(request),read=io.readPR;
  io.readPR=async()=>{const pr={...await read(),...mergedPR};delete pr.merge_commit_sha;return pr;};
  io.readMergeCommit=(n,pr)=>publicMergeCommit(n,pr,async()=>Response.json([]));
  await assert.rejects(()=>advanceHandoff(state,request,io),/Missing or ambiguous/);
  assert.deepEqual(state.get(request),before);assert.deepEqual(counts(),{proposals:1,receipts:0,verified:0});
  io.readMergeCommit=async()=>undefined;
  await assert.rejects(()=>advanceHandoff(state,request,io),/Missing merge commit evidence/);
  assert.deepEqual(state.get(request),before);
 }finally{state.close();}
});
test("unmerged, mismatched head/base/tree or closed PR never yields a publication receipt",async()=>{
 for(const kind of ["open","head","repository","tree","parent","head-parent","head-sha","merge-sha","extra-parent","closed"]){
  const {state,io,counts}=rig();try{
   await advanceHandoff(state,request,io);const read=io.readPR,commit=io.readCommit;
   io.readPR=async()=>{const p=await read();if(kind==="open"){p.merged=false;p.state="open";}if(kind==="closed")p.merged=false;if(kind==="head")p.head.sha=base;if(kind==="repository")p.head.repo.full_name="wrong/repo";return p;};
   io.readCommit=async sha=>{const c=await commit(sha);if(sha===merge&&kind==="tree")c.tree.sha=base;if(sha===merge&&kind==="parent")c.parents[0].sha=head;if(sha===head&&kind==="head-parent")c.parents[0].sha=merge;if((sha===head&&kind==="head-sha")||(sha===merge&&kind==="merge-sha"))c.sha=base;if(sha===merge&&kind==="extra-parent")c.parents.push({sha:head});return c;};
   if(kind==="open")await advanceHandoff(state,request,io);else await assert.rejects(()=>advanceHandoff(state,request,io));
   assert.equal(state.get(request).phase,"pr_open");assert.equal(counts().receipts,0);
  }finally{state.close();}
 }
});
test("unknown proposals and receipts remain blocked across subsequent ticks",async()=>{
 for(const stage of ["propose","receipt"]){
  const {state,io,counts}=rig();try{
   if(stage==="receipt")for(let i=0;i<3;i++)await advanceHandoff(state,request,io);
   let attempts=0;io[stage]=async()=>{attempts++;throw Error("response lost after mutation");};
   await assert.rejects(()=>advanceHandoff(state,request,io),/reconciliation/);
   await assert.rejects(()=>advanceHandoff(state,request,io),/reconciliation/);assert.equal(attempts,1);assert.equal(state.get(request).phase,stage==="propose"?"proposal_unknown":"receipt_unknown");assert.equal(counts().receipts,0);
  }finally{state.close();}
 }
});
test("an unresolved mutation is a queue barrier for later requests",async()=>{
 for(const phase of ["proposing","proposal_unknown","sending","receipt_unknown"]){
  const {state,io,counts}=rig();try{
   state.move(request,"received",phase,{});
   const later=await encodeBundle(files,"later-request",base,prompt);
   state.admit({request_id:"later-request",hash:digest(later),source_ts:"1793448002.000001"},later);
   assert.deepEqual(state.pending(),[request,"later-request"]);
   await assert.rejects(()=>advanceHandoff(state,state.pending()[0],io),/reconciliation/);
   assert.equal(state.get("later-request").phase,"received");assert.equal(counts().proposals,0);
  }finally{state.close();}
 }
});
test("concurrent ticks cannot claim the same proposal or receipt twice",async()=>{
 const {state,io,counts}=rig();try{
  await Promise.allSettled([advanceHandoff(state,request,io),advanceHandoff(state,request,io)]);
  assert.equal(state.get(request).phase,"pr_open");assert.equal(counts().proposals,1);
  await advanceHandoff(state,request,io);await advanceHandoff(state,request,io);
  await Promise.allSettled([advanceHandoff(state,request,io),advanceHandoff(state,request,io)]);
  assert.equal(state.get(request).phase,"receipt_sent");assert.equal(counts().receipts,1);
 }finally{state.close();}
});
test("publication failure remains retryable without re-proposing or sending early",async()=>{
 const {state,io,counts}=rig();try{
  await advanceHandoff(state,request,io);await advanceHandoff(state,request,io);
  const verify=io.verify;io.verify=async()=>{throw Error("not deployed yet");};
  await assert.rejects(()=>advanceHandoff(state,request,io));assert.equal(state.get(request).phase,"merged");
  io.verify=verify;await advanceHandoff(state,request,io);io.verify=async()=>{throw Error("changed while waiting");};
  await assert.rejects(()=>advanceHandoff(state,request,io));assert.equal(state.get(request).phase,"verified");assert.equal(counts().receipts,0);assert.equal(counts().proposals,1);
 }finally{state.close();}
});
function site(kind){
 const s=publicationSite({files:bundle.files,slug:"2026-10-31/r1",sourceCommit:merge,deploymentCommit:kind==="stale"?base:kind==="later"?head:merge});
 if(kind==="stale")s.comparison.status="behind";
 if(kind==="article")s.pages.set("2026-10-31/r1/kv-cache","<main>wrong body</main>");
 return async(url,options)=>kind==="image"&&url.endsWith(".png")?new Response("corrupt",{headers:{"content-type":"image/png"}}):s.fetcher(url,options);
}
test("public verification covers each article and asset across later deployments without claiming delivery",async()=>{
 for(const kind of [undefined,"later"]){const result=await verifyReportPublication(merge,bundle,site(kind));assert.equal(result.delivery_allowed,false);assert.equal(result.poster_sha256,digest(png));assert.equal(result.commit,merge);assert.equal(result.deployment_commit,kind==="later"?head:merge);}
 for(const kind of ["stale","article","image"])await assert.rejects(()=>verifyReportPublication(merge,bundle,site(kind)));
 await assert.rejects(()=>boundedBytes(new Response("too much"),3),/byte limit/);
});
const file={id:"F123",user:"U123",name:"ai-brief-bundle.json",mode:"hosted",size:bytes.length,shares:{private:{C123:[{ts}]}},url_private_download:"https://files.slack.com/files-pri/T123-F123/ai-brief-bundle.json"};
test("Slack file transport sends credentials only to pinned Slack origins with redirects forbidden",async()=>{
 const calls=[];const slack=new SlackHandoff(config,"fake",async(url,options)=>{calls.push([url,options]);return url.startsWith("https://slack.com/")?Response.json({ok:true,file}):new Response(bytes);});
 assert.deepEqual(await slack.download(event),bytes);assert.equal(calls.length,2);assert(calls.every(([,o])=>o.redirect==="error"));
 for(const change of [{url_private_download:"https://evil.example/f"},{user:"U999"},{is_external:true},{shares:{private:{C999:[{ts}]}}},{size:MAX_BUNDLE+1}]){
  let n=0;const s=new SlackHandoff(config,"fake",async()=>{n++;return Response.json({ok:true,file:{...file,...change}});});
  await assert.rejects(()=>s.download(event));assert.equal(n,1);
 }
});
test("native connector snippets keep owner, workspace, share and download origin checks",async()=>{
 const hosted={...file,user_team:"T123"},snippet={...hosted,mode:"snippet"};
 for(const metadata of [hosted,snippet]){
  const s=new SlackHandoff(userAppConfig,"fake",async url=>url.startsWith("https://slack.com/")?Response.json({ok:true,file:metadata}):new Response(bytes));
  assert.deepEqual(await s.download(event),bytes);
 }
 for(const [cfg,patch]of [
  [config,{mode:"snippet"}],[userAppConfig,{user:"U999"}],[userAppConfig,{user_team:"T999"}],
  [userAppConfig,{user_team:undefined}],[userAppConfig,{mode:"external"}],[userAppConfig,{is_external:true}],
  [userAppConfig,{name:"different.json"}],[userAppConfig,{id:"F999"}],
  [userAppConfig,{shares:{private:{C123:[{ts:"1793448001.000001"}]}}}],
  [userAppConfig,{url_private_download:"https://files.slack.com.evil.example/file"}],
  [userAppConfig,{url_private_download:"https://files.slack.com/files-pri/T999-F123/ai-brief-bundle.json"}],
  [userAppConfig,{url_private_download:file.url_private_download+"?redirect=elsewhere"}]
 ]){
  let reads=0;const s=new SlackHandoff(cfg,"fake",async()=>{reads++;return Response.json({ok:true,file:{...snippet,...patch}});});
  await assert.rejects(()=>s.download(event));assert.equal(reads,1);
 }
 const changed=new SlackHandoff(userAppConfig,"fake",async url=>url.startsWith("https://slack.com/")?Response.json({ok:true,file:snippet}):new Response("changed"));
 await assert.rejects(()=>changed.download(event),/size mismatch/);
});

test("Slack preflight rejects expanded scopes, shared channels, wrong bot and incomplete history",async()=>{
 for(const bad of [null,"scopes","channel","mpim","bot","history"]){
  const s=new SlackHandoff(config,"fake",async url=>{
   if(url.includes("auth.test"))return Response.json({ok:true,team_id:"T123",user_id:"U456",bot_id:bad==="bot"?"B999":"B456"},{headers:{"x-oauth-scopes":"chat:write,files:read,groups:history,groups:read"+(bad==="scopes"?",im:history":"")}});
   if(url.includes("conversations.info"))return Response.json({ok:true,channel:{id:"C123",is_private:true,is_member:true,is_shared:bad==="channel",is_mpim:bad==="mpim"}});
   return Response.json({ok:true,messages:[message],has_more:bad==="history"});
  });
  if(["scopes","channel","mpim","bot"].includes(bad))await assert.rejects(()=>s.preflight());else{await s.preflight();if(bad==="history")await assert.rejects(()=>s.history(now));else assert.equal((await s.history(now)).length,1);}
 }
});
test("receipt stays in the pinned thread; changed response identity is rejected",async()=>{
 let sent;const s=new SlackHandoff(config,"fake",async(url,o)=>{sent=JSON.parse(o.body);return Response.json({ok:true,channel:"C123",ts,message:{thread_ts:ts,bot_id:"B456",user:"U456",text:sent.text}});});
 assert.equal(await s.receipt(ts,proof),ts);assert.equal(sent.channel,"C123");assert.equal(sent.thread_ts,ts);assert.equal(sent.unfurl_links,false);assert.equal(sent.parse,"none");
 const bad=new SlackHandoff(config,"fake",async()=>Response.json({ok:true,channel:"C999",ts}));await assert.rejects(()=>bad.receipt(ts,proof));
});
test("publisher config and public GitHub adapter cannot broaden identity or token scope",async()=>{
 assert.equal(validateConfig(config),config);assert.equal(validateConfig({...config,channel_id:"G123"}).channel_id,"G123");assert.throws(()=>validateConfig({...config,token:"unexpected"}));assert.throws(()=>validateConfig({...config,merger_app_id:10}));
 let called=false;await assert.rejects(()=>publicGitHub("/../other",async()=>{called=true;}));assert.equal(called,false);
 await publicGitHub("/pulls/4",async(url,o)=>{assert.equal(o.headers.authorization,undefined);assert(url.startsWith("https://api.github.com/repos/"+REPOSITORY+"/"));return Response.json({number:4});});
});
