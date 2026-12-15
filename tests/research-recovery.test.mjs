import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {appendResearchRecoveryGrant,readResearchRecoveryHead,researchRecoveryAccounting,installResearchRecovery,approveResearchRecoveryGrant} from '../scripts/research-recovery.mjs';
const now=Date.parse('2026-11-13T01:10:00Z'),plan_hash='a'.repeat(64),generation='original-generation';
const context={request_id:'morning-20261113-r1',plan_hash,generation,plan:{schema_version:'research_plan_v3',limits:{total_budget_seconds:3600}}};
function fixture(){const db=new DatabaseSync(':memory:');installResearchRecovery(db,"test-install",now);return db;}
function grant(overrides={}){return {schema_version:'research_recovery_grant_v2',grant_id:'11111111-1111-4111-8111-111111111111',request_id:context.request_id,generation,plan_hash,authorization_reference:'owner-message-confirmed',...overrides};}
const bytes=g=>Buffer.from(JSON.stringify(g));
function approvedAppend(db,b,c,o){if(o.authorizationVerified)approveResearchRecoveryGrant(db,b,JSON.parse(b).authorization_reference,Math.min(o.now,now));return appendResearchRecoveryGrant(db,b,c,o);}

test('grant preserves exact bytes and original context; duplicate exact bytes idempotent',()=>{const db=fixture(),b=bytes(grant());const stored=approvedAppend(db,b,context,{now,authorizationVerified:true});assert.equal(stored.already_stored,false);assert.deepEqual(Buffer.from(db.prepare('SELECT bytes FROM research_recovery_grants').get().bytes),b);assert.equal(approvedAppend(db,b,context,{now:now+1e7,authorizationVerified:true}).already_stored,true);assert.deepEqual(readResearchRecoveryHead(db,context.request_id).grant,grant());});
test('authorization required and immutable bindings prevent cross-request recovery',()=>{const db=fixture();assert.throws(()=>approvedAppend(db,bytes(grant()),context,{now}),/unverified/);for(const patch of [{request_id:'other'},{plan_hash:'b'.repeat(64)},{generation:'new'},{window_seconds:3601},{effective_not_before:now}])assert.throws(()=>appendResearchRecoveryGrant(db,bytes(grant(patch)),context,{now}),/recovery_(binding|fields)/);});
test('one original legacy approval cannot be replaced or issued to a layered plan',()=>{
 const db=fixture(),b=bytes(grant());
 const other=bytes(grant({grant_id:'22222222-2222-4222-8222-222222222222'}));
 const approve=raw=>approveResearchRecoveryGrant(db,raw,grant().authorization_reference,now);
 assert.equal(approve(b).already_approved,false);
 assert.throws(()=>approve(other),/recovery_approval_conflict/);
 appendResearchRecoveryGrant(db,b,context,{now});
 assert.throws(()=>approve(other),/recovery_approval_conflict/);
 assert.equal(approve(b).already_approved,true);
 assert.equal(db.prepare('SELECT count(*) n FROM research_recovery_authorizations').get().n,1);
 assert.throws(()=>appendResearchRecoveryGrant(db,b,{...context,plan:{schema_version:'research_plan_v4'}},{now}),/legacy_plan_required/);
 assert.deepEqual(readResearchRecoveryHead(db,context.request_id).grant,grant());
 db.close();
});
test('only authenticated known failures release success quota; unknown retains reservation',()=>{const base={kind:'model',operation_key:'research',phase:'acknowledged',reserved_seconds:180,elapsed_seconds:189.45,result_archive:'a'.repeat(64),result_file:'b'.repeat(64)};const classify=op=>({authenticated:true,archive_sha256:op.result_archive,file_sha256:op.result_file,outcome:op.outcome});const result=researchRecoveryAccounting([{...base,outcome:'failed'},{...base,phase:'unknown',outcome:'failed'},{...base,outcome:'success',elapsed_seconds:100}],classify);assert.equal(result.failed_seconds,189.45);assert.equal(result.success_seconds,100);assert.equal(result.reserved_seconds,189.45);assert.equal(result.failed_attempts['["model","research"]'],1);assert.equal(result.successful_attempts['["model","research"]'],1);assert.equal(researchRecoveryAccounting([base],()=>({authenticated:false,outcome:'failed'})).reserved_seconds,189.45);});
test('missing actual time never becomes zero successful duration',()=>{const op={kind:'source',operation_key:'x',phase:'acknowledged',reserved_seconds:180,elapsed_seconds:null,result_archive:'a'.repeat(64),result_file:'b'.repeat(64)};const r=researchRecoveryAccounting([op],()=>({authenticated:true,archive_sha256:op.result_archive,file_sha256:op.result_file,outcome:'success'}));assert.equal(r.timing_unknown,true);assert.equal(r.reserved_seconds,180);});

test('installation idempotent and partial/altered schema rejected',()=>{const db=fixture();assert.equal(installResearchRecovery(db,'again',now),false);db.exec('DROP TABLE research_recovery_operations');assert.throws(()=>installResearchRecovery(db,'again',now),/schema_mismatch/);});
test('caller boolean cannot authorize and delayed exact intake keeps the actual receipt time',()=>{const db=fixture(),b=bytes(grant());assert.throws(()=>appendResearchRecoveryGrant(db,b,context,{now,authorizationVerified:true}),/unverified/);approveResearchRecoveryGrant(db,b,grant().authorization_reference,now);const r=appendResearchRecoveryGrant(db,b,context,{now:now+7200000});assert.equal(readResearchRecoveryHead(db,r.grant.request_id).created_at,now+7200000);});
test('failed with missing elapsed remains unknown and reserved',()=>{const op={kind:'model',operation_key:'research',phase:'acknowledged',reserved_seconds:180,elapsed_seconds:null,result_archive:'a'.repeat(64),result_file:'b'.repeat(64)};const r=researchRecoveryAccounting([op],()=>({authenticated:true,archive_sha256:op.result_archive,file_sha256:op.result_file,outcome:'failed'}));assert.equal(r.reserved_seconds,180);assert.equal(r.timing_unknown,true);assert.equal(r.failed_attempts['["model","research"]'],undefined);assert.equal(r.unknown_attempts['["model","research"]'],1);});

test('repeated offline approval remains idempotent after its start',()=>{const db=fixture(),b=bytes(grant());approveResearchRecoveryGrant(db,b,grant().authorization_reference,now);assert.equal(approveResearchRecoveryGrant(db,b,grant().authorization_reference,now+7200000).already_approved,true);});

test('unknown outcome retains observed elapsed if greater than original reservation',()=>{
 const op={kind:'source',operation_key:'same',phase:'unknown',reserved_seconds:180,elapsed_seconds:250};
 const totals=researchRecoveryAccounting([op],()=>null);
 assert.equal(totals.reserved_seconds,250);assert.equal(totals.failed_seconds,0);
});

test('legacy grant preserves a smaller successful-work quota',()=>{
 const db=fixture(),small={...context,plan:{schema_version:'research_plan_v3',limits:{total_budget_seconds:900}}},original=JSON.stringify(small);
 const result=approvedAppend(db,bytes(grant()),small,{now,authorizationVerified:true});
 assert.deepEqual(result.grant,grant());assert.equal(JSON.stringify(small),original);
 assert.equal(small.plan.limits.total_budget_seconds,900);
 db.close();
});
test('well formed grant without installed layer is explicitly rejected without creating tables',()=>{
 const db=new DatabaseSync(':memory:'),before=db.prepare('SELECT name,sql FROM sqlite_master ORDER BY name').all();
 assert.throws(()=>appendResearchRecoveryGrant(db,bytes(grant()),context,{now}),{researchControlCode:'recovery_layer_not_installed'});
 assert.deepEqual(db.prepare('SELECT name,sql FROM sqlite_master ORDER BY name').all(),before);db.close();
});
