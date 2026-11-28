import {lstat,readdir,readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {renderGuestPreview} from './guest-preview-artifact.mjs';

export async function checkPublicRelease(root,sha){
  if(!/^[0-9a-f]{40}$/.test(sha||''))throw Error('Exact candidate SHA required');
  const info=await lstat(root);
  if(!info.isDirectory()||info.isSymbolicLink())throw Error('Unsafe artifact directory');
  const entries=await readdir(root,{withFileTypes:true});
  if(entries.length!==1||entries[0].name!=='index.html'||!entries[0].isFile())throw Error('Public artifact files violate the isolated guest allowlist');
  const source=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const expected=renderGuestPreview(source).replace('</head>','<meta name="promptos-deploy-sha" content="'+sha+'"></head>');
  const actual=await readFile(path.join(root,'index.html'),'utf8');
  if(actual!==expected)throw Error('Public artifact does not match canonical guest candidate and exact SHA');
  return {guestBoundary:true,paidReleaseReady:false,sha,reason:'Subscriber cutover and real provider proof are not established'};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  try{
    const result=await checkPublicRelease(path.resolve(process.argv[2]||'_site'),process.env.EXPECTED_HEAD_SHA);
    console.log(JSON.stringify(result));
    if(!result.paidReleaseReady)throw Error('Paid release blocked: '+result.reason);
  }catch(error){console.error(error.message);process.exitCode=1;}
}
