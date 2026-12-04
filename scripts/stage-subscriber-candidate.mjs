import {lstat,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),output=path.join(root,'_subscriber_site');
const sha=process.env.EXPECTED_HEAD_SHA||'';
if(!/^[0-9a-f]{40}$/.test(sha))throw Error('Exact candidate SHA required');
const files=[['subscriber.html','index.html'],['parts/state.js','parts/state.js'],['parts/auth.js','parts/auth.js'],['parts/billing.js','parts/billing.js'],['parts/subscriber.js','parts/subscriber.js']];
async function dir(target,allowed){
  await mkdir(target,{recursive:true});
  const info=await lstat(target);
  if(!info.isDirectory()||info.isSymbolicLink())throw Error('Unsafe subscriber artifact directory');
  if((await readdir(target)).some(name=>!allowed.includes(name)))throw Error('Unexpected subscriber artifact file');
}
await dir(output,['index.html','parts']);
await dir(path.join(output,'parts'),['state.js','auth.js','billing.js','subscriber.js']);
for(const [source,dest] of files){
  const target=path.join(output,dest);
  try{const info=await lstat(target);if(!info.isFile()||info.isSymbolicLink()||info.nlink!==1)throw Error('Unsafe subscriber artifact target');}
  catch(error){if(error.code!=='ENOENT')throw error;}
  let body=await readFile(path.join(root,source),'utf8');
  if(dest==='index.html'){
    if(!body.includes('<meta name="promptos-billing-api" content="">')||!body.includes('<meta name="promptos-durable-library" content="disabled">'))throw Error('Candidate must remain disabled');
    body=body.replace('</head>','<meta name="promptos-deploy-sha" content="'+sha+'"></head>');
  }
  await writeFile(target,body,'utf8');
}
console.log(JSON.stringify({status:'passed',kind:'isolated-subscriber-candidate',sha,files:files.map(x=>x[1]),billingEnabled:false,storageEnabled:false}));
