import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {copyFile,mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import path from 'node:path';

const names=['Understand a topic','Plan a project','Improve my writing','Learn from feedback','Write a clear message'];
const source='<!doctype html><html><head></head><body><section id="beginnerLibrary">'+
  '<h2>Beginner library</h2>'+names.map((name,i)=>
    '<details><summary>'+name+'</summary><p>Instruction '+(i+1)+'.</p></details>').join('')+'</section></body></html>';
function run({root,env}){
  return spawnSync(process.execPath,['scripts/cloudflare-pages-build.mjs'],{
    cwd:root,encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME,...env},
    stdio:['ignore','pipe','pipe']});
}
async function fixture(fn,html=source){
 const root=await mkdtemp(path.join(os.tmpdir(),'promptos-pages-'));
 try {
   await mkdir(path.join(root,'scripts'));
   await writeFile(path.join(root,'index.html'),html);
   for(const file of ['cloudflare-pages-build.mjs','guest-preview-artifact.mjs','check-public-release.mjs']){
     await copyFile(fileURLToPath(new URL('../scripts/'+file,import.meta.url)),path.join(root,'scripts',file));
   }
   const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
   git('init','-q');git('config','user.name','PromptOS local test');git('config','user.email','test@example.invalid');
   git('add','.');git('commit','-qm','fixture');
   const sha=git('rev-parse','HEAD');
   await fn({root,sha,env:{CF_PAGES_COMMIT_SHA:sha,CF_PAGES_BRANCH:'main'}});
 }finally{await rm(root,{recursive:true,force:true});}
}

test('Cloudflare build creates only five guest prompts, with no paid release',async()=>fixture(async ({root,env,sha})=>{
 const result=run({root,env});assert.equal(result.status,0,result.stderr);
 const receipt=JSON.parse(result.stdout);
 assert.equal(receipt.sourceHead,sha);
 assert.equal(receipt.templateCount,5);
 assert.equal(receipt.paidReleaseReady,false);
 assert.equal(receipt.deploymentAuthorized,false);
 assert.deepEqual(await readdir(path.join(root,'_site')),['index.html']);
 const html=await readFile(path.join(root,'_site/index.html'),'utf8');
 assert.equal((html.match(/<details>/g)||[]).length,5);
 assert.match(html,new RegExp('<meta name="promptos-deploy-sha" content="'+sha+'">'));
 assert.doesNotMatch(html,/<script\s+[^>]*src=|parts\/app\.js|billingCheckout|localStorage|sessionStorage|fetch\(/);
}));
test('Cloudflare build rejects wrong SHA, invalid branch and paid billing configuration',async()=>fixture(async({root,env})=>{
 const cases=[
   [{...env,CF_PAGES_COMMIT_SHA:'b'.repeat(40)},/head mismatch/],
   [{...env,CF_PAGES_COMMIT_SHA:'not-a-sha'},/exact SHA/],
   [{...env,CF_PAGES_BRANCH:'../main'},/invalid Cloudflare branch/],
   [{...env,CF_PAGES_BRANCH:''},/invalid Cloudflare branch/],
   [{...env,PROMPTOS_BILLING_API_URL:'https://example.invalid'},/billing configuration/],
 ];
 for(const [value,error] of cases){const result=run({root,env:value});assert.notEqual(result.status,0);assert.match(result.stderr,error);}
 await assert.rejects(()=>readFile(path.join(root,'_site/index.html')),/ENOENT/);
}));
test('Cloudflare build refuses to overwrite existing user files',async()=>fixture(async({root,env})=>{
 await mkdir(path.join(root,'_site'));
 await writeFile(path.join(root,'_site/index.html'),'founder data must survive');
 const result=run({root,env});assert.notEqual(result.status,0);assert.match(result.stderr,/nonempty output directory/);
 assert.equal(await readFile(path.join(root,'_site/index.html'),'utf8'),'founder data must survive');
}));
test('Cloudflare build rejects extra beginner prompts',async()=>fixture(async({root,env})=>{
 const result=run({root,env});assert.notEqual(result.status,0);assert.match(result.stderr,/exactly five/);
},source.replace('</section>','<details><summary>Sixth</summary><p>Extra</p></details></section>')));
