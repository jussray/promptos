import {execFileSync} from 'node:child_process';
import {lstat, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {renderGuestPreview} from './guest-preview-artifact.mjs';
import {checkPublicRelease} from './check-public-release.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const SHA=/^[0-9a-f]{40}$/;
const BRANCH=/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/;

// Source-only builder. Deployment, domain routing, billing and access policy are separate gates.
export async function buildCloudflareGuestArtifact({root=ROOT,env=process.env}={}){
  const sha=env.CF_PAGES_COMMIT_SHA||'';
  const branch=env.CF_PAGES_BRANCH||'';
  if(!SHA.test(sha))throw Error('Cloudflare exact SHA missing or invalid');
  if(!BRANCH.test(branch)||branch.includes('..')||branch.includes('//')||branch.endsWith('/')){
    throw Error('invalid Cloudflare branch');
  }
  if((env.PROMPTOS_BILLING_API_URL||'').trim() || env.PROMPTOS_PAID_RELEASE==='true'){
    throw Error('Paid billing configuration is not allowed in a guest-only build');
  }
  let observed;
  try{observed=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
  catch{throw Error('Cannot verify checked-out Git commit');}
  if(observed!==sha)throw Error('Cloudflare source head mismatch');
  const source=await readFile(path.join(root,'index.html'),'utf8');
  const expected=renderGuestPreview(source).replace('</head>',
    '<meta name="promptos-deploy-sha" content="'+sha+'"></head>');
  const output=path.join(root,'_site');
  try {
    const info=await lstat(output);
    if(!info.isDirectory()||info.isSymbolicLink()||(await readdir(output)).length){
      throw Error('Unsafe or nonempty output directory; refusing to overwrite');
    }
  }catch(error){
    if(error.code!=='ENOENT')throw error;
    await mkdir(output);
  }
  await writeFile(path.join(output,'index.html'),expected,{encoding:'utf8',flag:'wx',mode:0o644});
  const proof=await checkPublicRelease(output,sha);
  if(proof.guestBoundary!==true||proof.paidReleaseReady!==false)throw Error('Guest boundary proof failed');
  return {status:'guest-only-candidate',sourceHead:sha,sourceBranch:branch,templateCount:5,
    publicFiles:['index.html'],paidReleaseReady:false,deploymentAuthorized:false};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  buildCloudflareGuestArtifact().then(x=>console.log(JSON.stringify(x)),e=>{console.error(e.message);process.exitCode=1;});
}
