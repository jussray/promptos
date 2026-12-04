import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { webcrypto } from 'node:crypto';
import { handlePromptPaywall } from './prompt-paywall.js';
import worker from './analytics.js';

const c = globalThis.crypto || webcrypto;
const audience = '813638397474-6pibutsimcafimrcttq7idnmugsin01c.apps.googleusercontent.com';
const { privateKey, publicKey } = await c.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify']);
const jwk = await c.subtle.exportKey('jwk', publicKey);
jwk.kid = 'test-key';
jwk.alg = 'RS256';
const now = () => Math.floor(Date.now() / 1000);
const calls = [];
let upstream;
const env = {
  PROMPTOS_JUSSPAY: {
    async fetch(request) {
      calls.push({ url: request.url, method: request.method, auth: request.headers.get('Authorization') });
      if (upstream === 'outage') throw new Error('unavailable');
      if (upstream === 'unauthorized') return Response.json({ error: 'unauthorized' }, { status: 401 });
      if (upstream === 'invalid') return Response.json({ paid: true });
      return Response.json({ entitlements: upstream ?? [] });
    }
  }
};
const run = (path, method = 'GET', token, config = env) => handlePromptPaywall(
  new Request('https://promptos.example' + path, { method,
    headers: token ? { Authorization: 'Bearer ' + token } : {} }),
  config, path, { 'Access-Control-Allow-Origin': 'https://jussray.github.io' }
);
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
async function jwt(overrides = {}) {
  const value = b64({ alg: 'RS256', kid: 'test-key' }) + '.' + b64({
    iss: 'https://accounts.google.com', aud: audience, sub: 'user-123',
    iat: now(), exp: now() + 3600, email: 'verified@example.com', email_verified: true, ...overrides
  });
  const signature = await c.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(value));
  return value + '.' + Buffer.from(signature).toString('base64url');
}
const oldFetch = globalThis.fetch;
globalThis.fetch = async url => {
  assert.equal(String(url), 'https://www.googleapis.com/oauth2/v3/certs', 'Never contact Stripe directly from PromptOS');
  return Response.json({ keys: [jwk] });
};

test('unconfigured JussPay denies all personal prompt admissions', async () => {
  const token = await jwt();
  assert.equal((await run('/prompts/admit', 'POST', token, {})).status, 503);
  assert.equal((await run('/billing/entitlement', 'GET', token, {})).status, 503);
});

test('unsigned, expired, wrong-audience or forged Google credentials never reach JussPay', async () => {
  calls.length = 0;
  assert.equal((await run('/prompts/admit', 'POST')).status, 401);
  assert.equal((await run('/prompts/admit', 'POST', 'not-a-jwt')).status, 401);
  assert.equal((await run('/prompts/admit', 'POST', await jwt({ exp: now() - 100 }))).status, 401);
  assert.equal((await run('/prompts/admit', 'POST', await jwt({ aud: 'malicious-app' }))).status, 401);
  const signed = await jwt();
  assert.equal((await run('/prompts/admit', 'POST', signed.slice(0, -8) + 'invalidx')).status, 401);
  assert.equal(calls.length, 0);
});

test('signed Google credentials without verified email never reach JussPay', async () => {
  calls.length = 0;
  upstream = [{ product: 'promptos', entitlements: ['promptos.personal_prompts'], until: now() + 1000 }];
  for (const claims of [
    { email_verified: false }, { email_verified: undefined }, { email_verified: 'false' },
    { email_verified: 1 }, { email: undefined }, { email: '' }
  ]) {
    const token = await jwt(claims);
    assert.equal((await run('/prompts/admit', 'POST', token)).status, 401);
    assert.equal((await run('/billing/entitlement', 'GET', token)).status, 401);
  }
  assert.equal(calls.length, 0);
  assert.equal((await run('/prompts/admit', 'POST', await jwt({ email_verified: 'true' }))).status, 200);
});

test('free user and other product subscriptions cannot save personal prompts', async () => {
  const token = await jwt();
  upstream = [];
  assert.equal((await run('/prompts/admit', 'POST', token)).status, 402);
  assert.deepEqual(await (await run('/billing/entitlement', 'GET', token)).json(), { paid: false });
  upstream = [{ product: 'thinktank', entitlements: ['promptos.personal_prompts'], until: now() + 1000 }];
  assert.equal((await run('/prompts/admit', 'POST', token)).status, 402);
  upstream = [{ product: 'promptos', entitlements: ['read_library'], until: now() + 1000 }];
  assert.equal((await run('/prompts/admit', 'POST', token)).status, 402);
  upstream = [{ product: 'promptos', entitlements: ['promptos.personal_prompts'], until: now() - 10 }];
  assert.equal((await run('/prompts/admit', 'POST', token)).status, 402);
});

test('verified Google bearer is forwarded to the private JussPay binding for its own subject check', async () => {
  const token = await jwt();
  calls.length = 0;
  upstream = [{ product: 'promptos', entitlements: ['promptos.personal_prompts'], until: now() + 1000 }];
  assert.deepEqual(await (await run('/billing/entitlement', 'GET', token)).json(), { paid: true });
  const admitted = await run('/prompts/admit', 'POST', token);
  assert.equal(admitted.status, 200);
  assert.deepEqual(await admitted.json(), { admitted: true, persistence: 'session-only', subject: 'https://accounts.google.com#user-123' });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(v => v.url), ['https://jusspay.internal/entitlements', 'https://jusspay.internal/entitlements']);
  assert(calls.every(v => v.method === 'GET' && v.auth === 'Bearer ' + token));
});

test('JussPay auth failures, provider outage and malformed data fail closed', async () => {
  const token = await jwt();
  for (const response of ['unauthorized', 'outage', 'invalid']) {
    upstream = response;
    assert.equal((await run('/prompts/admit', 'POST', token)).status, 503);
    assert.equal((await run('/billing/entitlement', 'GET', token)).status, 503);
  }
});

test('$1 checkout and webhook cannot bypass the JussPay commerce authority', async () => {
  const token = await jwt();
  calls.length = 0;
  assert.equal((await run('/billing/checkout', 'POST', token)).status, 503);
  assert.equal((await run('/billing/webhook', 'POST', token)).status, 404);
  assert.equal((await run('/billing/checkout', 'GET', token)).status, 405);
  assert.equal(calls.length, 0);
});

test('PromptOS Worker declares a private JussPay service binding for premium access',()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.provider.jsonc',import.meta.url),'utf8'));
  assert(config.services.some(s=>s.binding==='PROMPTOS_JUSSPAY'&&s.service==='jusspay'));
  assert.equal(config.secrets.required.includes('PROMPTOS_STRIPE_SECRET_KEY'),false);
  assert.equal(config.secrets.required.includes('PROMPTOS_AI_OPERATOR_KEY'),true);
});

test.after(() => { globalThis.fetch = oldFetch; });

test('billing CORS admits only exact PromptOS origins and never bypasses authentication', async () => {
  for (const origin of ['https://promptos.jussco.company', 'https://promptos.foundercontrolroom.org', 'https://jussray.github.io']) {
    const url = 'https://promptos.example/billing/entitlement';
    const preflight = await worker.fetch(new Request(url, { method: 'OPTIONS', headers: {
      Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization'
    } }), env);
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal(preflight.headers.get('Vary'), 'Origin');
    assert.equal(preflight.headers.get('Access-Control-Allow-Credentials'), null);
    const response = await worker.fetch(new Request(url, { headers: { Origin: origin } }), env);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal(response.headers.get('Vary'), 'Origin');
  }
  for (const origin of ['https://promptos.jussco.company.evil.example', 'https://evil.example', 'null', 'http://promptos.jussco.company']) {
    for (const method of ['OPTIONS', 'GET']) {
      const response = await worker.fetch(new Request('https://promptos.example/billing/entitlement', { method, headers: { Origin: origin } }), env);
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
    }
  }
  const server = await worker.fetch(new Request('https://promptos.example/billing/entitlement'), env);
  assert.equal(server.status, 401);
  assert.equal(server.headers.get('Access-Control-Allow-Origin'), null);
  const operator = await worker.fetch(new Request('https://promptos.example/runtime-identity', { method: 'OPTIONS', headers: { Origin: 'https://promptos.jussco.company' } }), env);
  assert.equal(operator.headers.get('Access-Control-Allow-Origin'), 'https://jussray.github.io');
});

test('sandbox billing requires verified identity, explicit current terms and a matching JussPay receipt', async () => {
  const token = await jwt();
  const termsUrl = 'https://merchant.example/terms';
  const row = {id:'promptos', purchaseStatus:'requires_provider_validation', offerConfigured:true,
    currency:'usd',interval:'month',unitAmount:999,termsUrl,entitlements:['promptos.personal_prompts'],
    introOffer:{approved:true,billingMode:'test',firstInvoiceAmountMinor:100,renewalAmountMinor:999,renewalInterval:'month'}};
  const receipt = {billingMode:'test',currency:'usd',interval:'month',termsUrl,firstInvoiceAmountMinor:100,
    renewalAmountMinor:999,url:'https://checkout.stripe.com/c/test_fixture'};
  const consent = {acceptsTerms:true,acceptsAutomaticRenewal:true,firstInvoiceAmountMinor:100,
    renewalAmountMinor:999,interval:'month',termsUrl};
  const requests = [];
  let catalog = row, checkoutReceipt = receipt;
  const config = {PROMPTOS_INTRO_SANDBOX_ENABLED:'true',PROMPTOS_JUSSPAY:{fetch:async request => {
    const path = new URL(request.url).pathname;
    requests.push({path, auth:request.headers.get('Authorization'), body:path==='/checkout'?await request.json():null});
    return Response.json(path==='/catalog'?[catalog]:checkoutReceipt);
  }}};
  const call = (path, method, credential, body, settings=config) => handlePromptPaywall(
    new Request('https://promptos.example'+path, {method,headers:{
      ...(credential?{Authorization:'Bearer '+credential}:{}),...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{})}),settings,path,{});
  assert.equal((await call('/billing/offer','GET',token,null,{})).status,503);
  assert.equal((await call('/billing/offer','GET',null)).status,401);
  assert.equal(requests.length,0);
  const offer = await call('/billing/offer','GET',token);
  assert.equal(offer.status,200);
  assert.equal((await offer.json()).offer.renewalAmountMinor,999);
  for (const invalid of [{...consent,acceptsAutomaticRenewal:false},{...consent,renewalAmountMinor:1},{...consent,termsUrl:'https://evil.example'}]) {
    assert.equal((await call('/billing/checkout','POST',token,invalid)).status,409);
  }
  assert.equal(requests.filter(r=>r.path==='/checkout').length,0);
  // A valid-looking offer for any amount other than the approved renewal must fail closed.
  for (const amount of [998, 1000, 1900]) {
    catalog={...row,unitAmount:amount,introOffer:{...row.introOffer,renewalAmountMinor:amount}};
    assert.equal((await call('/billing/offer','GET',token)).status,503);
    assert.equal((await call('/billing/checkout','POST',token,{...consent,renewalAmountMinor:amount})).status,503);
  }
  catalog={...row,introOffer:{...row.introOffer,billingMode:'live'}};
  assert.equal((await call('/billing/checkout','POST',token,consent)).status,503);
  assert.equal(requests.filter(r=>r.path==='/checkout').length,0);
  catalog=row;
  const checkout = await call('/billing/checkout','POST',token,{...consent,product:'other',priceId:'attacker'});
  assert.equal(checkout.status,200);
  const body=await checkout.json();
  assert.equal(body.billingMode,'test');
  assert.equal(body.url,receipt.url);
  assert.equal(body.paid,undefined);
  const forwarded=requests.at(-1);
  assert.equal(forwarded.auth,'Bearer '+token);
  assert.deepEqual(forwarded.body,{product:'promptos',introConsent:consent});
  for (const bad of [{...receipt,billingMode:'live'},{...receipt,renewalAmountMinor:1},{...receipt,url:'https://checkout.stripe.com.evil.example/c/test'},{...receipt,url:'https://user@checkout.stripe.com/c/test'}]) {
    checkoutReceipt=bad;
    assert.equal((await call('/billing/checkout','POST',token,consent)).status,503);
  }
});

test('private library route denies anonymous, unpaid and unconfigured storage requests', async () => {
  const token = await jwt();
  upstream = [];
  assert.equal((await run('/prompts/library','GET')).status,401);
  assert.equal((await run('/prompts/library','GET',token)).status,402);
  upstream = [{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+1000}];
  assert.equal((await run('/prompts/library','GET',token)).status,503);
});
test('library reads and writes are scoped to the verified subject and fail closed on conflicts', async () => {
  const token = await jwt();
  const other = await jwt({sub:'user-456'});
  upstream = [{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+1000}];
  const stored = new Map();
  const calls = [];
  const config = {...env,PROMPTOS_LIBRARY_STORE:{async fetch(req) {
    const data = req.method==='POST'?await req.json():null;
    const subject = req.headers.get('X-PromptOS-Subject');
    calls.push({subject,auth:req.headers.get('Authorization'),data,url:req.url});
    const row = stored.get(subject)||{revision:0,prompts:[]};
    if (req.method==='GET') return Response.json({...row,subject});
    if (data.revision!==row.revision) return Response.json({error:'revision conflict'},{status:409});
    const next={revision:row.revision+1,prompts:data.prompts};
    stored.set(subject,next);
    return Response.json({...next,subject});
  }}};
  const call=(method,credential,body)=>worker.fetch(new Request('https://promptos.example/prompts/library',{
    method,headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json','X-PromptOS-Subject':'forged'},
    ...(body===undefined?{}:{body:JSON.stringify(body)})}),config);
  const prompt={id:'c_123',title:'Test prompt',sub:'',cat:'custom',platforms:['chatgpt'],body:'Keep this',ts:1,emoji:'✨'};
  assert.deepEqual(await (await call('GET',token)).json(),{revision:0,prompts:[]});
  const saved=await call('POST',token,{revision:0,prompts:[prompt]});
  assert.equal(saved.status,200);
  assert.deepEqual(await saved.json(),{revision:1,prompts:[prompt]});
  assert.deepEqual(await (await call('GET',token)).json(),{revision:1,prompts:[prompt]});
  assert.deepEqual(await (await call('GET',other)).json(),{revision:0,prompts:[]});
  assert.equal((await call('POST',token,{revision:0,prompts:[]})).status,409);
  const count=calls.length;
  assert.equal((await call('POST',token,{revision:1,prompts:[prompt],subject:'https://accounts.google.com#user-456'})).status,400);
  assert.equal((await call('POST',token,{revision:1,prompts:[{...prompt,id:'bad"id'}]})).status,400);
  assert.equal(calls.length,count);
  assert.equal(calls[0].subject,'https://accounts.google.com#user-123');
  assert.equal(calls[0].auth,'Bearer '+token);
  assert.equal(calls[0].url,'https://promptos-library.internal/v1/library');
  const wrongStore={...config,PROMPTOS_LIBRARY_STORE:{fetch:async()=>Response.json({subject:'https://accounts.google.com#user-456',revision:1,prompts:[prompt]})}};
  const wrong=await run('/prompts/library','GET',token,wrongStore);
  assert.equal(wrong.status,503);
  upstream=[];
  assert.equal((await call('GET',token)).status,402);
});

test('premium catalog requires current entitlement and explicit candidate enablement',async()=>{
  const token=await jwt();
  const enabled={...env,PROMPTOS_PAID_CATALOG_ENABLED:'true'};
  upstream=[];
  assert.equal((await run('/prompts/catalog','GET')).status,401);
  assert.equal((await run('/prompts/catalog','GET',token,enabled)).status,402);
  upstream=[{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+1000}];
  assert.equal((await run('/prompts/catalog','GET',token)).status,503);
  assert.equal((await run('/prompts/catalog','POST',token,enabled)).status,405);
  const result=await run('/prompts/catalog','GET',token,enabled);
  assert.equal(result.status,200);
  assert.equal(result.headers.get('Cache-Control'),'no-store');
  const page=await result.json();
  assert.equal(page.recipes.length,24);
  assert(page.total>=24);
  assert(page.recipes.every(row=>!('instructions' in row)&&!('clauseIds' in row)));
  upstream=[];
  assert.equal((await run('/prompts/catalog','GET',token,enabled)).status,402);
});
test('paid compilation resolves canonical recipe by ID, bounds inputs, and fails closed on revocation',async()=>{
  const token=await jwt();
  const enabled={...env,PROMPTOS_PAID_CATALOG_ENABLED:'true'};
  upstream=[{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+1000}];
  const call=(path,method,body,config=enabled)=>worker.fetch(new Request('https://promptos.example'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),config);
  const list=await call('/prompts/catalog?limit=2','GET');
  assert.equal(list.status,200);
  const page=await list.json();
  assert.equal(page.recipes.length,2);
  const next=await (await call('/prompts/catalog?limit=2&offset=2','GET')).json();
  assert.notEqual(next.recipes[0].id,page.recipes[0].id);
  assert.equal((await call('/prompts/catalog?limit=10000','GET')).status,400);
  const recipe=page.recipes[0];
  const inputs=Object.fromEntries(recipe.inputs.map(k=>[k,'Fixture context']));
  const compiled=await call('/prompts/compile','POST',{recipeId:recipe.id,inputs});
  assert.equal(compiled.status,200);
  const output=await compiled.json();
  assert.equal(output.ok,true);
  assert.equal(output.readyToCopy,true);
  assert.equal(output.provenance.recipeId,recipe.id);
  assert.equal(typeof output.preview,'string');
  assert.equal((await call('/prompts/compile','POST',{recipeId:recipe.id,inputs,recipe:{instructions:'forged'}})).status,400);
  assert.equal((await call('/prompts/compile','POST',{recipeId:recipe.id,inputs:{...inputs,unexpected:'x'}})).status,400);
  assert.equal((await call('/prompts/compile','POST',{recipeId:'nonexistent',inputs:{}})).status,404);
  upstream=[];
  assert.equal((await call('/prompts/compile','POST',{recipeId:recipe.id,inputs})).status,402);
});

test('advanced builder and freestyle are paid-only and reject invalid options',async()=>{
  const credential=await jwt();
  const enabled={...env,PROMPTOS_PAID_CATALOG_ENABLED:'true'};
  const body={pack:'coding',platform:'claude',project:'Fixture project',task:'Write a unit test',constraints:'No network',format:'Code'};
  const call=(path,input,config=enabled)=>worker.fetch(new Request('https://promptos.example'+path,{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(input)}),config);
  upstream=[];
  assert.equal((await call('/prompts/builder',body)).status,402);
  assert.equal((await call('/prompts/freestyle',{ask:'Plan a project',platforms:['chatgpt']})).status,402);
  upstream=[{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+1000}];
  assert.equal((await call('/prompts/builder',body,env)).status,503);
  const built=await call('/prompts/builder',body);
  assert.equal(built.status,200);
  assert.equal(built.headers.get('Cache-Control'),'no-store');
  const result=await built.json();
  assert.equal(result.versions.claude.includes('<objective>Write a unit test</objective>'),true);
  assert.equal((await call('/prompts/builder',{...body,pack:'constructor'})).status,400);
  assert.equal((await call('/prompts/builder',{...body,platform:'unknown'})).status,400);
  const free=await call('/prompts/freestyle',{ask:'Plan a project',platforms:['chatgpt','claude','obsidian']});
  assert.equal(free.status,200);
  const generated=await free.json();
  assert.deepEqual(Object.keys(generated.versions).sort(),['chatgpt','claude','obsidian']);
  assert(generated.versions.obsidian.includes('Obsidian'));
  assert.equal((await call('/prompts/freestyle',{ask:'Plan',platforms:['chatgpt','chatgpt']})).status,400);
  assert.equal((await call('/prompts/freestyle',{ask:'x'.repeat(10001),platforms:['chatgpt']})).status,400);
  assert.equal((await call('/prompts/freestyle',{ask:'Plan',platforms:['__proto__']})).status,400);
});

test('server advanced builder preserves legacy output for all supported pack and platform combinations',async()=>{
  const {runInNewContext}=await import('node:vm');
  const {compileBuilder}=await import('./advanced-prompts.mjs');
  const source=readFileSync(new URL('../parts/app.js',import.meta.url),'utf8');
  const start=source.indexOf('var BUILDER_TEMPLATES = {'),end=source.indexOf('function buildPrompt(){',start);
  assert(start>=0&&end>start);
  const legacy=runInNewContext(source.slice(start,end)+'\n;({BUILDER_TEMPLATES,PACK_ROLES,PLATFORM_FORMATS})');
  for(const pack of Object.keys(legacy.BUILDER_TEMPLATES)){
    for(const platform of ['chatgpt','claude','perplexity','gemini','muse','meta','deepseek','granola','obsidian','figma','canva','shopify']){
      const input={pack,platform,project:'Fixture project',task:'Fixture task',constraints:'Fixture constraints',format:'Fixture format'};
      const fmt=legacy.PLATFORM_FORMATS[platform],tpl=legacy.BUILDER_TEMPLATES[pack];
      const expected=fmt?fmt(...legacy.PACK_ROLES[pack],input.project,input.task,input.constraints,input.format):(tpl[platform]||tpl.chatgpt)(input.project,input.task,input.constraints,input.format);
      assert.equal(compileBuilder(input).versions[platform],expected,pack+'/'+platform);
    }
  }
});

test('legacy quick library is protected and returns only requested canonical versions',async()=>{
  const token=await jwt(),enabled={...env,PROMPTOS_PAID_CATALOG_ENABLED:'true'};
  const call=(path,method,body)=>worker.fetch(new Request('https://promptos.example'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),enabled);
  upstream=[];
  assert.equal((await call('/prompts/quick','GET')).status,402);
  upstream=[{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+1000}];
  const listed=await call('/prompts/quick?limit=2','GET');
  assert.equal(listed.status,200);
  const page=await listed.json();
  assert.equal(page.recipes.length,2);
  assert(page.total>=2);
  const recipe=page.recipes[0];
  assert(!Object.hasOwn(recipe,'versions'));
  const platform=recipe.platforms[0];
  const result=await call('/prompts/quick/open','POST',{id:recipe.id,platform});
  assert.equal(result.status,200);
  assert.equal(typeof (await result.json()).versions[platform],'string');
  assert.equal((await call('/prompts/quick/open','POST',{id:recipe.id,platform:'__proto__'})).status,400);
  upstream=[];
  assert.equal((await call('/prompts/quick/open','POST',{id:recipe.id,platform})).status,402);
});

test('main state secret-scanning rules also protect direct account storage writes',async()=>{
  const {validLibrary}=await import('./private-library.mjs');
  const p={id:'c_fixture',title:'Fixture',sub:'',cat:'coding',platforms:['chatgpt'],body:'API_KEY=real-value',ts:1,emoji:'✨'};
  assert.equal(validLibrary({revision:0,prompts:[p]}),false);
  assert.equal(validLibrary({revision:0,prompts:[{...p,body:'API_KEY=[PASTE HERE]'}]}),true);
});
