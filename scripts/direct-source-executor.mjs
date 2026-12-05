import {request as httpsRequest} from 'node:https';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {runDirectOperation} from './direct-research-client.mjs';
import {researchSourceIdentity} from './research-control.mjs';

const MAX_BODY=8*1024*1024, MAX_HEADERS=64*1024;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const describe=bytes=>({bytes:bytes.length,sha256:digest(bytes)});
function responseHeaders(response){
 const {httpVersion,statusCode,statusMessage='',rawHeaders}=response;
 need(/^1\.[01]$/.test(httpVersion)&&Number.isInteger(statusCode)&&
  Array.isArray(rawHeaders)&&rawHeaders.length%2===0,'direct_source_headers');
 let text='HTTP/'+httpVersion+' '+statusCode+' '+statusMessage+'\r\n';
 for(let i=0;i<rawHeaders.length;i+=2)text+=rawHeaders[i]+': '+rawHeaders[i+1]+'\r\n';
 const bytes=Buffer.from(text+'\r\n','latin1');
 need(bytes.length<=MAX_HEADERS,'direct_source_headers');
 return bytes;
}
function need(condition,code){if(!condition)throw Error(code);}
function oneGet(url,signal){
 return new Promise((resolve,reject)=>{
  const req=httpsRequest(url,{method:'GET',agent:false,signal,headers:{'Accept-Encoding':'identity','User-Agent':'AI-Infra-Brief/1.0'}},resolve);
  req.once('error',reject);
  req.end();
 });
}

// The caller supplies its frozen list of approved source hosts. Do not follow
// redirects or give this executor credentials or access to private hosts.
export async function executeDirectSource({grantPath,timingPath,operation,url,sourceHosts},
 {get=oneGet,clock=performance.now.bind(performance),...transport}={}){
 const {value,hash}=researchSourceIdentity({method:'GET',url});
 const target=new URL(url);
 need(target.protocol==='https:'&&!target.port&&Array.isArray(sourceHosts)&&sourceHosts.includes(target.hostname),
  'direct_source_not_in_frozen_scope');
 return runDirectOperation(grantPath,timingPath,operation,async receipt=>{
  const bound=researchSourceIdentity(receipt.input);
  need(bound.value.url===value.url&&bound.hash===hash,'direct_source_input_binding');
  // The sorted URL identifies accounting only; send the URL T4 actually reserved.
  const target=new URL(receipt.input.url);
  const started=clock(),signal=AbortSignal.timeout(receipt.reserved_seconds*1000);
  const evidence={request_id:receipt.request_id,operation_id:operation,input_sha256:hash,url:receipt.input.url,
   transport:'node_https_v1',dispatch_started:true,attempts_in_this_operation:1};
  const elapsed=()=>Math.max(0,Math.round((clock()-started)*1000)/1000000);
  const chunks=[];let bytes=0,headers=Buffer.alloc(0),status=null,bodyLimited=false;
  const finish=(outcome,exitCode,error,responseComplete)=>{
   const captured=Buffer.concat(chunks,bytes),sha=digest(captured),ok=outcome==='ok';
   return {result:{...evidence,status:outcome,http_status:status,elapsed_seconds:elapsed(),bytes,
    response_complete:responseComplete,transport_exit_code:exitCode,error,content_sha256:sha,
    ...(ok?{body_sha256:sha}:{}),recording_errors:exitCode===0?[]:[error],
    artifacts:{'response.body.bin':describe(captured),'response.headers.bin':describe(headers)}},
    body:ok?captured:null,sourceArtifacts:{body:captured,headers}};
  };
  try{
   const response=await get(target,signal);
   status=response.statusCode;
   try{headers=responseHeaders(response);}catch(error){response.destroy();throw error;}
   for await(const part of response){
    const chunk=Buffer.from(part);
    const room=MAX_BODY-bytes;
    if(chunk.length>room){if(room){chunks.push(chunk.subarray(0,room));bytes+=room;}
     bodyLimited=true;response.destroy();throw Error('direct_source_response_limit');}
    chunks.push(chunk);bytes+=chunk.length;
   }
   need(response.complete===true,'direct_source_incomplete');
   if(status<200||status>=300)return finish('failed',0,'http_status',true);
   if(!bytes)return finish('failed',1,'empty_response',true);
   return finish('ok',0,'',true);
  }catch{
   return finish(signal.aborted?'timeout':'failed',1,
    signal.aborted?'timeout':bodyLimited?'response_body_limit':'response_interrupted',false);
  }
 },{...transport,prepareSource:true,expected:{kind:'source',input_sha256:hash}});
}
