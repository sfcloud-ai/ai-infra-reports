import {randomUUID} from 'node:crypto';
import {digest,REPOSITORY} from './archive.mjs';
import {directResearchArchiveRun,validPublisherSource} from './research-archive.mjs';
import {assertPageCorrectionDelivery,pageRevisionReserved,originalRunId} from './research-page-authority.mjs';
import {requireCompleteEdition} from './page-delivery.mjs';
import {canonicalRequestDate,decodeBundle,requireThat,requireReportEventKeyIntake,SHA} from './report-handoff.mjs';
import {permittedDirectReportBytes} from './research-control.mjs';
import {producerInspection} from './producer-inspect.mjs';
import {queryScheduled} from './scheduled-delivery-bridge.mjs';
import {reconcileProposalWithApp} from './propose-with-app.mjs';

const TRANSPORT='t4_direct_publication_v1';
const PR=new RegExp('^https://github.com/'+REPOSITORY+'/pull/[1-9][0-9]*$');
async function publishedCandidate(bundle,config,lookup=reconcileProposalWithApp,{base=bundle.data.expected_base_sha,previousPublication,admittedReportSha256}={}){
 const result=await lookup(bundle.files,base,
  {appId:config.producer_app_id,mergerAppId:config.merger_app_id},{requireGitGate:true,previousPublication,admittedReportSha256});
 requireThat(result?.outcome==='published'&&result.reused===true&&PR.test(result.url)&&/^[a-f0-9]{40}$/.test(result.sha)&&
  Number.isSafeInteger(result.validation_run_id)&&result.validation_run_id>0,
  'Exact report PR must first be published through the Git gate');
 return {pr:result.url,head:result.sha,validation_run_id:result.validation_run_id};
}
function binding(db,id,owner,epoch,permitId,now){
 const run=db.prepare('SELECT * FROM research_control_runs WHERE request_id=?').get(id);
 requireThat(directResearchArchiveRun(db,id)&&run?.owner_id===owner&&run.epoch===epoch&&run.lease_until>now,
  'Direct submit requires current owner');
 const permit=run.permit?JSON.parse(run.permit):null;
 requireThat(permit?.permit_id===permitId&&permit.request_id===id&&permit.report_date===run.report_date&&
  permit.publisher_scope_sha256===db.prepare('SELECT value FROM scope WHERE id=1').get()?.value,
  'Direct submit requires matching original permit');
 return permit;
}
function existing(db,id,permit){
 const row=db.prepare('SELECT hash,source_ts,phase,detail FROM jobs WHERE id=?').get(id);
 if(!row)return null;
 const detail=JSON.parse(row.detail);
 requireThat(detail.intake_transport===TRANSPORT&&detail.permit_id===permit.permit_id&&
  row.hash===permit.bundle_sha256&&row.source_ts==='t4-direct-submit:'+permit.permit_id,
  'Original publication conflicts with direct admission');
 return {status:'admitted',request_id:id,bundle_sha256:row.hash,receipt_id:row.source_ts,phase:row.phase,already_admitted:true};
}
// Under the shared publisher lock. A report is already archived and signed off;
// copy the exact permitted bytes into the same queue the scheduler uses.
export async function submitDirectReport(db,config,{id,owner,epoch,permitId,publicationBase},query=queryScheduled,now=Date.now,lookup){
 const permit=binding(db,id,owner,epoch,permitId,now());
 const prior=existing(db,id,permit);if(prior&&!publicationBase)return prior;
 const bytes=permittedDirectReportBytes(db,id,permit),bundle=await decodeBundle(bytes,{forPublication:true});
 requireThat(digest(bytes)===permit.bundle_sha256&&bundle.data.request_id===id&&bundle.report.date===permit.report_date&&
  bundle.report.revision===1&&bundle.data.prompt_commit_sha===permit.prompt_commit_sha,'Permitted original bytes differ');
 requireCompleteEdition(bundle.report);
 const frozenBase=bundle.data.expected_base_sha;
 const currentJob=prior&&db.prepare('SELECT phase,detail FROM jobs WHERE id=?').get(id);
 const currentDetail=currentJob&&JSON.parse(currentJob.detail);
 const oldBase=currentDetail?.publication_base_sha??frozenBase;
 const base=publicationBase??oldBase;
 requireThat(SHA.test(base),'Invalid publication base');
 if(prior&&base===oldBase)return {...prior,publication_base_sha:base};
 const previousPublication=base===oldBase?undefined:{base:oldBase,pr:currentDetail?.pr,head:currentDetail?.head};
 if(prior)requireThat(currentJob.phase==='pr_open'&&PR.test(currentDetail.pr)&&SHA.test(currentDetail.head)&&
  !currentDetail.commit&&!currentDetail.proof,'Original publication already merged or cannot be reconciled');
 const admittedReportSha256=digest(bundle.files.get(bundle.report.path+'report.json'));
 const publication=await publishedCandidate(bundle,config,lookup,{base,previousPublication,admittedReportSha256});
 const started=now(),sourceTs=(started/1000).toFixed(6);
 const state={db,metadata(id){const row=db.prepare("SELECT id,hash,source_ts,phase,detail FROM jobs WHERE id=?").get(id);return row?{...row,detail:JSON.parse(row.detail)}:null;}};
 const inspection=prior?null:await producerInspection(state,config,{kind:'inspect',query_id:randomUUID(),request_id:id,
  report_date:permit.report_date,bundle_sha256:permit.bundle_sha256},sourceTs,query,now,{directDate:true});
 if(!prior)requireThat(inspection.complete===true&&inspection.publisher===null&&inspection.publisher_day.length===0&&
  inspection.scheduler===null&&inspection.scheduler_day_claim===null,'Original date is occupied');
 db.exec('BEGIN IMMEDIATE');
 try{
  const current=binding(db,id,owner,epoch,permitId,now());
  requireThat(current.bundle_sha256===permit.bundle_sha256&&current.archive_sha256===permit.archive_sha256&&
   current.audit_sha256===permit.audit_sha256,'Original permit changed');
  const replay=existing(db,id,current);
  if(prior){
   const replaced={...currentDetail,...publication,publication_base_sha:base,
    previous_publications:[...(currentDetail.previous_publications??[]),
     {base:oldBase,pr:currentDetail.pr,head:currentDetail.head,validation_run_id:currentDetail.validation_run_id}]};
   requireThat(db.prepare("UPDATE jobs SET detail=? WHERE id=? AND phase='pr_open' AND detail=?")
    .run(JSON.stringify(replaced),id,currentJob.detail).changes===1,'Original publication changed during reconciliation');
   db.exec('COMMIT');
   return {...replay,publication_base_sha:base};
  }
  if(replay){db.exec('COMMIT');return replay;}
  requireThat(db.prepare('SELECT count(*) n FROM jobs').get().n<1000,'Publisher capacity reached');
  const source='t4-direct-submit:'+permitId;
  db.prepare("INSERT INTO jobs VALUES(?,?,?,?,'pr_open',?)").run(id,permit.bundle_sha256,source,bytes,
   JSON.stringify({intake_transport:TRANSPORT,permit_id:permitId,archive_sha256:permit.archive_sha256,...publication,
    ...(previousPublication?{publication_base_sha:base}:{})}));
  db.exec('COMMIT');
  return {status:'admitted',request_id:id,bundle_sha256:permit.bundle_sha256,receipt_id:source,phase:'pr_open',already_admitted:false,
   ...(publicationBase?{publication_base_sha:base}:{})};
 }catch(error){db.exec('ROLLBACK');throw error;}
}


export async function reviseDirectReport(db,config,{id,commandId,hash,previousHash},bytes,now=Date.now,lookup){
 requireThat(digest(bytes)===hash,'Direct revision fingerprint differs');
 const bundle=await decodeBundle(bytes,{forPublication:true}),report=bundle.report,date=canonicalRequestDate(id);
 const previousId=id.replace(/-r[1-9][0-9]*$/,'-r'+(report.revision-1));
 requireThat(bundle.data.request_id===id&&report.date===date&&report.revision>1&&report.schema_version==='1.1'&&
  ['correction','material_update','maintenance'].includes(report.revision_notice?.kind)&&
  directResearchArchiveRun(db,originalRunId(id)),
  'Explicit direct revision bundle binding required');
 requireCompleteEdition(report);
 const prior=db.prepare('SELECT hash,source_ts,phase,detail FROM jobs WHERE id=?').get(id);
 const publication=prior?null:await publishedCandidate(bundle,config,lookup);
 db.exec('BEGIN IMMEDIATE');
 try{
  const prior=db.prepare('SELECT hash,source_ts,phase,detail FROM jobs WHERE id=?').get(id);
  const source='t4-direct-revise:'+commandId;
  if(prior){
   const detail=JSON.parse(prior.detail);
   requireThat(prior.hash===hash&&prior.source_ts===source&&detail.previous_hash===previousHash&&validPublisherSource(db,{...prior,id},detail),
    'Original direct revision conflicts');
   db.exec('COMMIT');
   return {status:'admitted',request_id:id,bundle_sha256:hash,receipt_id:source,phase:prior.phase,already_admitted:true};
  }
  requireReportEventKeyIntake(report);
  requireThat(date===new Date(now()+8*3600000).toISOString().slice(0,10),'Direct revision must be for the current day');
  requireThat(!db.prepare('SELECT 1 FROM producer_quarantined_dates WHERE report_date=?').get(date),
   'Original unresolved date is quarantined');
  requireThat(!pageRevisionReserved(db,id,date),'Revision reserved by original page continuation');
  const prefix=id.slice(0,id.lastIndexOf('-r')+2);
  const previous=db.prepare('SELECT * FROM jobs WHERE id=?').get(previousId);
  requireThat(previous?.phase==='receipt_sent'&&previous.hash===previousHash&&digest(previous.bytes)===previousHash&&
   !db.prepare("SELECT 1 FROM jobs WHERE substr(id,1,?)=? AND phase!='receipt_sent'").get(prefix.length,prefix),
   'Previous publication receipt must settle before revising this date');
  assertPageCorrectionDelivery(db,bundle,config.scheduled_delivery.activation_date);
  const detail=JSON.parse(previous.detail),proof=detail.proof;
  requireThat(validPublisherSource(db,previous,detail)&&proof?.publication_status==='verified'&&
   proof.commit===detail.commit&&proof.bundle_sha256===previousHash,'Direct revision requires verified predecessor Pages');
  const settled=db.prepare('SELECT phase,binding,result FROM scheduled_handoffs WHERE request_id=?').get(previousId);
  const binding=settled&&JSON.parse(settled.binding),receipt=settled?.result&&JSON.parse(settled.result);
  const expected={request_id:previousId,report_date:date,report_commit:detail.commit,bundle_sha256:previousHash};
  requireThat(receipt&&Object.entries(expected).every(([k,v])=>binding[k]===v&&receipt[k]===v)&&
   receipt.phase===settled.phase,'Direct revision predecessor delivery binding differs');
  const initial=report.revision===2;
  const poster=receipt.images?.[0];
  const delivered=settled.phase==='complete'&&receipt.status==='sent'&&
   receipt.parts_total===(initial?2:1)&&receipt.parts_sent===receipt.parts_total&&
   (initial?receipt.images?.length===1&&poster.file_id==='scheduled-poster'&&poster.status==='sent'&&poster.error===null:
    receipt.delivery_kind==='revision_update'&&receipt.images?.length===0);
  const webOnly=!initial&&settled.phase==='skipped'&&receipt.status==='skipped'&&receipt.delivery_kind==='web_only'&&
   receipt.parts_total===0&&receipt.parts_sent===0&&receipt.images?.length===0;
  requireThat(delivered||webOnly,'Direct revision predecessor delivery not complete');
  requireThat(db.prepare('SELECT count(*) n FROM jobs').get().n<1000,'Publisher capacity reached');
  requireThat(publication,'Direct revision PR proof disappeared');
  db.prepare("INSERT INTO jobs VALUES(?,?,?,?,'pr_open',?)").run(id,hash,source,bytes,
   JSON.stringify({intake_transport:TRANSPORT,revision_command_id:commandId,previous_hash:previousHash,...publication}));
  db.exec('COMMIT');
  return {status:'admitted',request_id:id,bundle_sha256:hash,receipt_id:source,phase:'pr_open',already_admitted:false};
 }catch(error){db.exec('ROLLBACK');throw error;}
}

export function directReportStatus(db,id){
 const row=db.prepare('SELECT hash,source_ts,phase,detail FROM jobs WHERE id=?').get(id);
 if(!row)return {request_id:id,status:'not_found'};
 const detail=JSON.parse(row.detail);
 requireThat(detail.intake_transport===TRANSPORT&&validPublisherSource(db,{...row,id},detail),
  'Original publication conflicts with direct admission');
 const delivery=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='scheduled_handoffs'").get()
  ?db.prepare('SELECT phase,result FROM scheduled_handoffs WHERE request_id=?').get(id):null;
 const result=delivery?.result?JSON.parse(delivery.result):null;
 return {request_id:id,status:'admitted',bundle_sha256:row.hash,receipt_id:row.source_ts,phase:row.phase,
  ...(detail.publication_base_sha?{publication_base_sha:detail.publication_base_sha}:{}),
  report_commit:detail.commit??null,proof:detail.proof??null,delivery_phase:delivery?.phase??null,delivery:result};
}
