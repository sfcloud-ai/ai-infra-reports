import {homedir} from 'node:os';
import {open,readFile,stat,unlink} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {executeDirectSource} from './direct-source-executor.mjs';
import {executeDirectModel} from './direct-model-executor.mjs';
import {DirectDispatchNotStarted,DirectSourceNotDispatched} from './direct-research-client.mjs';

const configPath=join(homedir(),'.ai-infra-brief','direct-executor.json');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEST=/^[A-Za-z0-9][A-Za-z0-9.-]{0,79}$/;
const KEY=/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;
function need(ok,error){if(!ok)throw Error(error);}

async function run(){
 const [kind,grantPath,timingPath,operation,selector,inputPath,payloadPath,...rest]=process.argv.slice(2);
 need(rest.length===0&&['source','model'].includes(kind)&&UUID.test(operation??'')&&
  isAbsolute(grantPath??'')&&isAbsolute(timingPath??'')&&
  (kind==='source'?!!selector&&inputPath===undefined:KEY.test(selector??'')&&isAbsolute(inputPath??'')&&(payloadPath===undefined||isAbsolute(payloadPath))),'invalid_executor_arguments');
 const meta=await stat(configPath);
 need(meta.isFile()&&meta.size<=16384&&(process.platform==='win32'||(meta.uid===process.getuid()&&!(meta.mode&0o077))),
  'executor_config_scope');
 const config=JSON.parse(await readFile(configPath,'utf8'));
 const {host,sourceHosts,roleMap,binary,cwd,outputRoot}=config;
 need(DEST.test(host??'')&&isAbsolute(outputRoot??'')&&(await stat(outputRoot)).isDirectory(),'executor_config_scope');
 const dest=join(outputRoot,operation+'.json');
 // Keep any interrupted record. Reconciliation uses the original T4 UUID
 // rather than opening a new paid model invocation or repeating a GET.
 let file;
 const transport={host,beforeClaim:async()=>{file=await open(dest,'wx',0o600);},
  onSourceStopped:async observation=>{
   const stopped=await open(join(outputRoot,operation+'.stop.json'),'wx',0o600);
   try{
    await stopped.writeFile(JSON.stringify(observation)+'\n');
    await stopped.sync();
   }finally{await stopped.close();}
  }};
 try{
  const common={grantPath,timingPath,operation};
  const {result,body,sourceArtifacts}=kind==='source'
   ?await executeDirectSource({...common,url:selector,sourceHosts},transport)
   :await executeDirectModel({...common,inputPath,payloadPath,stage:selector,roleMap,binary,cwd},transport);
  await file.writeFile(JSON.stringify({result,body_base64:(sourceArtifacts?.body??body)?.toString('base64')??null,
   ...(sourceArtifacts?{headers_base64:sourceArtifacts.headers.toString('base64')}:{})})+'\n');
  await file.sync();
  console.log(JSON.stringify({status:'recorded',operation_id:operation,path:dest}));
 }catch(error){
  if(error instanceof DirectSourceNotDispatched&&file){
   await file.writeFile(JSON.stringify(error.record)+'\n');
   await file.sync();
   console.log(JSON.stringify({status:'not_dispatched_grant_expired',operation_id:operation,path:dest}));
   return;
  }
  if(error instanceof DirectDispatchNotStarted&&file){
   await file.close();file=null;
   await unlink(dest); // This attempt's exclusive placeholder; the executor never ran.
  }
  throw error;
 }finally{await file?.close();}
}
try{await run();}catch(error){
 const expired=error instanceof DirectDispatchNotStarted&&error.message==='stale_direct_dispatch';
 console.log(JSON.stringify(error instanceof DirectDispatchNotStarted?
  {status:'not_started',code:expired?'stale_direct_dispatch':'handoff_lock_busy',
   next_action:expired?'reconcile_original_t4_operation':'retry_same_grant_if_live'}:
  {status:'not_confirmed',next_action:'reconcile_original_t4_operation'}));
 process.exitCode=1;
}
