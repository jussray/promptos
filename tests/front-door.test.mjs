import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../front-door/worker.mjs';

const home='https://promptos.jussco.company';

test('PromptOS homepage displays its own public-safe presentation', async()=>{
 for(const url of [home+'/',home+'/?utm_source=review']){
  const r=await worker.fetch(new Request(url));
  assert.equal(r.status,200);
  assert.match(await r.text(),/Make your <span>intent work\.<\/span>/);
  assert.match(r.headers.get('Content-Security-Policy'),/script-src 'none'/);
 }
});

test('public front door uses real public copy and a clearly labeled example', async()=>{
 const response=await worker.fetch(new Request(home+'/'));
 const body=await response.text();
 assert.equal(body,readFileSync(new URL('../public-face.html',import.meta.url),'utf8'));
 assert.match(body, /href="https:\/\/promptos\.jussco\.chatgpt\.site\/">Sign up or log in/);
 assert.match(body,/Access is currently limited to people granted access/);
 assert.doesNotMatch(body,/tpromptos\.foundercontrolroom\.org\/account/);
 for(const target of ["about","questions"]) {
  assert.ok(body.includes('href="#'+target+'"') && body.includes('id="'+target+'"'),target);
 }
 assert.match(body,/href="https:\/\/promptos\.jussco\.chatgpt\.site\/">Get started<\/a>/);
 assert.doesNotMatch(body,/href="#get-started">Get started<\/a>/);
 assert.match(body,/href="#workflow-example"/);
 assert.match(body,/id="workflow-example"/);
 assert.match(body,/An illustrative example, not an executed workflow/);
 assert.doesNotMatch(body,/Public surface truth|Site identity as unverified/);
});

test('private and unrelated endpoints are not served by the public worker',async()=>{
 for(const path of ['/admin','/api/private','/api/overview','/dashboard','/index.html','/assets/private.json']){
  assert.equal((await worker.fetch(new Request(home+path))).status,404,path);
 }
 assert.equal((await worker.fetch(new Request(home+'/',{method:'POST'}))).status,404);
 assert.equal((await worker.fetch(new Request('https://promptos.foundercontrolroom.org/'))).status,404);
 assert.equal((await worker.fetch(new Request('https://foundercontrolroom.org/'))).status,404);
});

test('front-door routes cannot override Founder Control Room or PromptOS private origin',()=>{
 const config=JSON.parse(readFileSync(new URL('../wrangler.front-door.jsonc',import.meta.url),'utf8'));
 assert.deepEqual(config.routes.map(x=>x.pattern),['promptos.jussco.company/*','www.promptos.jussco.company/*']);
 assert.deepEqual(config.routes.map(x=>x.zone_name),['jussco.company','jussco.company']);
 assert.equal(config.preview_urls,false);
 assert.equal(config.workers_dev,false);
});

test('www sends only supported public reads to the exact apex host',async()=>{
 const u='https://www.promptos.jussco.company';
 for(const path of ['/','/robots.txt','/sitemap.xml','/llms.txt']){
  const r=await worker.fetch(new Request(u+path+'?utm_source=review',{method:'HEAD'}));
  assert.equal(r.status,308);
  assert.equal(r.headers.get('Location'),home+path+'?utm_source=review');
  assert.equal(await r.text(),'');
 }
 for(const [url,method] of [[u+'/api/private','GET'],[u+'/','POST'],['https://www.promptos.foundercontrolroom.org/','GET']]){
  const r=await worker.fetch(new Request(url,{method}));
  assert.equal(r.status,404);
  assert.equal(r.headers.has('Location'),false);
 }
 const feed=await worker.fetch(new Request(home+'/sitemap.xml'));
 assert.equal(feed.status,200);
 assert.match(await feed.text(),/<loc>https:\/\/promptos\.jussco\.company\/<\/loc>/);
});

test('existing Cloudflare www-to-apex rule terminates at the standalone Worker', async () => {
 const apex = 'https://promptos.jussco.company';
 // Cloudflare canonicalizes www to apex before the Worker runs.
 for (const path of ['/', '/robots.txt', '/sitemap.xml', '/llms.txt']) {
  const r = await worker.fetch(new Request(apex + path + '?from=www'));
  assert.equal(r.status, 200, path);
  assert.equal(r.headers.get('Location'), null, path);
 }
 const sitemap = await worker.fetch(new Request(apex + '/sitemap.xml'));
 assert.match(await sitemap.text(), /<loc>https:\/\/promptos\.jussco\.company\/<\/loc>/);
});
