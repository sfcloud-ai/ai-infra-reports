// Run only in the trusted producer, after its App and repository controls are configured.
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {readReports} from "./archive.mjs";
import {GitHub,operationError} from "./github.mjs";
import {propose,reconcileProposal,reconcileGatedProposal} from "./propose.mjs";
import {withProducerToken} from "./producer-token.mjs";

export async function proposeWithApp(bundle,expectedBase,identity,{ready=false,admittedReportSha256,fetcher=fetch,now=Date.now,createAPI=token=>new GitHub(token)}={}) {
 if(!/^[a-f0-9]{40}$/.test(expectedBase)||!(bundle instanceof Map)||bundle.size===0||typeof ready!=="boolean")throw operationError("Report bundle, exact main SHA and explicit readiness required",{stage:"proposal_input",code:"validation"});
 return withProducerToken(identity,async token=>{
  const api=createAPI(token);
  try {return await propose(api,bundle,expectedBase,{ready,admittedReportSha256});}
  finally {await api.close();}
 },{fetcher,now});
}

// Historical name retained for callers. Public evidence needs no installation
// token, including when the previous attempt could not confirm token revocation.
export async function reconcileProposalWithApp(bundle,expectedBase,identity,{admittedReportSha256,requireGitGate=false,previousPublication,fetcher=fetch,createAPI=()=>new GitHub(undefined,{readOnly:true,fetcher})}={}) {
 if(!/^[a-f0-9]{40}$/.test(expectedBase)||!(bundle instanceof Map)||bundle.size===0)throw operationError("Report bundle and exact main SHA required",{stage:"proposal_input",code:"validation"});
 if(!Number.isSafeInteger(identity?.appId)||identity.appId<=0||!Number.isSafeInteger(identity?.mergerAppId)||identity.mergerAppId<=0||identity.appId===identity.mergerAppId)throw operationError("Independent pinned Producer and Merger App IDs required",{stage:"proposal_input",code:"identity_mismatch"});
 const api=createAPI();
 try {
  const reconcile=requireGitGate?reconcileGatedProposal:reconcileProposal;
  return await reconcile(api,bundle,expectedBase,{admittedReportSha256,previousPublication});
 }
 finally {await api.close();}
}

if(import.meta.url===pathToFileURL(process.argv[1]||"").href){
 try {
  const [bundleRoot,base,...flags]=process.argv.slice(2);
  if(!bundleRoot||!base||flags.some(f=>f!=="--ready")||flags.length>1)throw Error("Usage: node scripts/propose-with-app.mjs BUNDLE_ROOT EXPECTED_MAIN_SHA [--ready]");
  const keyFile=process.env.REPORT_PRODUCER_PRIVATE_KEY_FILE;
  if(!keyFile)throw Error("REPORT_PRODUCER_PRIVATE_KEY_FILE is required from the trusted secret store");
  const bundle=await readReports(bundleRoot);
  const identity={appId:Number(process.env.REPORT_PRODUCER_APP_ID),mergerAppId:Number(process.env.REPORT_MERGER_APP_ID),privateKey:await readFile(keyFile)};
  console.log(JSON.stringify(await proposeWithApp(bundle,base,identity,{ready:flags.includes("--ready")})));
 } catch(error){console.error(error.message);process.exitCode=1;}
}
