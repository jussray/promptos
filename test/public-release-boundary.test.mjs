import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {checkPublicRelease} from '../scripts/check-public-release.mjs';
import {renderGuestPreview} from '../scripts/guest-preview-artifact.mjs';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sha='a'.repeat(40);
const guest=renderGuestPreview(source).replace('</head>','<meta name="promptos-deploy-sha" content="'+sha+'"></head>');
async function fixture(fn){
  const root=await mkdtemp(path.join(tmpdir(),'promptos-release-'));
  try{await writeFile(path.join(root,'index.html'),guest);await fn(root);}finally{await rm(root,{recursive:true,force:true});}
}
test('exact isolated guest artifact is recognized, but cannot authorize paid release',async()=>fixture(async root=>{
  const result=await checkPublicRelease(root,sha);
  assert.equal(result.guestBoundary,true);
  assert.equal(result.paidReleaseReady,false);
}));
test('legacy premium assets, wrong SHA and arbitrary HTML are rejected',async()=>fixture(async root=>{
  await assert.rejects(()=>checkPublicRelease(root,'b'.repeat(40)),/SHA|candidate/);
  await mkdir(path.join(root,'parts'));
  await writeFile(path.join(root,'parts','app.js'),'premium');
  await assert.rejects(()=>checkPublicRelease(root,sha),/allowlist|artifact files/);
  await rm(path.join(root,'parts'),{recursive:true,force:true});
  await writeFile(path.join(root,'index.html'),guest.replace('</body>','<script src="premium.js"></script></body>'));
  await assert.rejects(()=>checkPublicRelease(root,sha),/canonical|candidate/);
}));

test('raw image-editing catalog module is never a guest release asset',async()=>fixture(async root=>{
  const moduleDir=path.join(root,'src','catalog-runtime','catalog');
  await mkdir(moduleDir,{recursive:true});
  const rawModule=await readFileSync(new URL('../src/catalog-runtime/catalog/imageEditingPromptPack.js',import.meta.url),'utf8');
  await writeFile(path.join(moduleDir,'imageEditingPromptPack.js'),rawModule);
  await assert.rejects(()=>checkPublicRelease(root,sha),/allowlist|artifact files/);
}));
