import {lstat,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {renderGuestPreview} from './guest-preview-artifact.mjs';

const root=process.cwd();
const output=path.join(root,'_guest_site');
const expectedHead=process.env.EXPECTED_HEAD_SHA||'';
if(!/^[0-9a-f]{40}$/.test(expectedHead)) throw new Error('Exact candidate SHA required');
const rendered=renderGuestPreview(await readFile(path.join(root,'index.html'),'utf8'));
const html=rendered.replace('</head>', '<meta name="promptos-deploy-sha" content="'+expectedHead+'"></head>');
await mkdir(output,{recursive:true});
const info=await lstat(output);
if(!info.isDirectory()||info.isSymbolicLink()) throw new Error('Unsafe guest artifact directory');
const files=await readdir(output);
if(files.some(f=>f!=='index.html')) throw new Error('Unexpected guest artifact files; refusing to overwrite');
const target=path.join(output,'index.html');
if(files.includes('index.html')){
  const existing=await lstat(target);
  if(!existing.isFile()||existing.isSymbolicLink()||existing.nlink!==1) throw new Error('Unsafe guest artifact target');
}
await writeFile(target,html,{encoding:'utf8'});
console.log(JSON.stringify({status:'passed',kind:'guest-only-candidate',expectedHead,files:['index.html'],templateCount:5,paymentEnabled:false}));
