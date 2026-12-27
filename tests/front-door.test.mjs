import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import worker from '../front-door/worker.mjs';

const home='https://promptos.jussco.company';

test('PromptOS homepage displays its own public-safe presentation', async()=>{
 for(const url of [home+'/',home+'/?utm_source=review']){
  const r=await worker.fetch(new Request(url));
  assert.equal(r.status,200);
  assert.match(await r.text(),/<h1>Make your<br\/><em>intent work\.<\/em><\/h1>/);
  assert.match(r.headers.get('Content-Security-Policy'),/script-src 'none'/);
 }
});

test('public front door uses real public copy and a clearly labeled example', async()=>{
 const response=await worker.fetch(new Request(home+'/'));
 const body=await response.text();
 assert.equal(body,readFileSync(new URL('../public-face.html',import.meta.url),'utf8'));
 assert.match(body, /href="https:\/\/promptos\.jussco\.chatgpt\.site\/onboarding" class="welcome-primary">Sign up or log in/);
 assert.match(body,/hosted PromptOS for Founder Control Room workspace/);
 assert.match(body,/Access remains subject to that site's own rules/);
 for(const route of ['about','faq','onboarding'])assert.ok(body.includes('href="https://promptos.jussco.chatgpt.site/'+route+'"'));
 assert.doesNotMatch(body,/href="https:\/\/promptos\.foundercontrolroom\.org\/account/);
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

test('hosted v19 reference art and welcome features are exact, with real entry and no fake accounts or data',async()=>{
 const body=await (await worker.fetch(new Request(home+'/'))).text();
 const a=body.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)"/);assert.ok(a);
 const image=Buffer.from(a[1],'base64');
 assert.equal(createHash('sha256').update(image).digest('hex'),'25da7c7960faac4708192be4716fdab8ea2425a4a0701eddfddb0f7615aa9059');
 for(const name of ['Find the words','Build a repeatable path','Keep your say'])assert.match(body,new RegExp('<h2>'+name+'</h2>'));
 assert.match(body,/class="welcome-features"/);
 assert.match(body,/No account or prompt is submitted here/);
 assert.doesNotMatch(body,/<(?:form|input|textarea)\b|Continue with Google|Continue with Apple|5,000\+ private|98\.7%/i);
 assert.match(body,/prefers-reduced-transparency:reduce/);
 assert.match(body,/prefers-reduced-motion:reduce/);
 assert.match(body,/class="cosmic-backdrop"/);
 assert.doesNotMatch(body,/url\(["']?https?:/i);
});
