import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import worker,{PromptLibraryAccount} from './library-store.mjs';

const c=globalThis.crypto||webcrypto;
const {privateKey,publicKey}=await c.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk=await c.subtle.exportKey('jwk',publicKey);jwk.kid='library-test';jwk.alg='RS256';
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const now=()=>Math.floor(Date.now()/1000);
async function token(sub,extra={}){
  const value=encode({alg:'RS256',kid:jwk.kid})+'.'+encode({iss:'https://accounts.google.com',aud:'fixture-audience',sub,email:'fixture@example.invalid',email_verified:true,exp:now()+300,...extra});
  return value+'.'+Buffer.from(await c.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,new TextEncoder().encode(value))).toString('base64url');
}
const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>{assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[jwk]});};
test.after(()=>{globalThis.fetch=originalFetch;});

// In-memory transactional storage fixture, NOT Cloudflare runtime evidence.
function fixture(){
  const accounts=new Map();let paid=true, authOutage=false;
  const env={PROMPTOS_LIBRARY_STORE_ENABLED:'true',PROMPTOS_GOOGLE_CLIENT_ID:'fixture-audience',
    PROMPTOS_JUSSPAY:{async fetch(req){
      assert.equal(req.url,'https://jusspay.internal/entitlements');
      assert.match(req.headers.get('Authorization'),/^Bearer /);
      if(authOutage) return new Response(null,{status:503});
      return Response.json({entitlements:paid?[{product:'promptos',entitlements:['promptos.personal_prompts'],until:now()+300}]:[]});
    }},
    LIBRARY_ACCOUNTS:{idFromName:name=>name,get(id){
      if(!accounts.has(id)){
        const values=new Map();let tail=Promise.resolve();
        const storage={get:async key=>structuredClone(values.get(key)),put:async(key,v)=>{values.set(key,structuredClone(v));},
          transaction(fn){const next=tail.then(()=>fn(storage));tail=next.catch(()=>{});return next;}};
        accounts.set(id,{storage});
      }
      return {fetch:req=>new PromptLibraryAccount({storage:accounts.get(id).storage},env).fetch(req)};
    }}};
  return {env,accounts,setPaid:v=>paid=v,setOutage:v=>authOutage=v};
}
const subject=s=>'https://accounts.google.com#'+s;
const prompt={id:'c_a',title:'Example',sub:'',cat:'custom',platforms:['chatgpt'],body:'Fixture only',ts:1,emoji:'✨'};
const request=(method,bearer,owner,data,url='https://promptos-library.internal/v1/library')=>new Request(url,{method,headers:{...(bearer?{Authorization:'Bearer '+bearer}:{}),...(owner?{'X-PromptOS-Subject':owner}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})});

test('private store is disabled by default, has no public route, and rejects forged owner selection',async()=>{
  const f=fixture();const a=await token('a');
  assert.equal((await worker.fetch(request('GET',a,subject('a')),{...f.env,PROMPTOS_LIBRARY_STORE_ENABLED:'false'})).status,503);
  assert.equal((await worker.fetch(request('GET',a,subject('a'),undefined,'https://public.example/v1/library'),f.env)).status,404);
  assert.equal((await worker.fetch(request('GET',null,subject('a')),f.env)).status,401);
  assert.equal((await worker.fetch(request('GET',a,subject('b')),f.env)).status,403);
  assert.equal((await worker.fetch(request('GET',await token('a',{exp:now()-1}),subject('a')),f.env)).status,401);
  assert.equal(f.accounts.size,0);
});
test('storage rechecks entitlement and denies provider failure before accessing account data',async()=>{
  const f=fixture();const a=await token('a');f.setPaid(false);
  assert.equal((await worker.fetch(request('GET',a,subject('a')),f.env)).status,402);
  f.setOutage(true);
  assert.equal((await worker.fetch(request('GET',a,subject('a')),f.env)).status,503);
  assert.equal(f.accounts.size,0);
});
test('account data survives object recreation, isolates users and atomically rejects competing revisions',async()=>{
  const f=fixture();const a=await token('a'),b=await token('b');
  const get=(t,s)=>worker.fetch(request('GET',t,subject(s)),f.env);
  const put=(t,s,data)=>worker.fetch(request('POST',t,subject(s),data),f.env);
  assert.deepEqual(await (await get(a,'a')).json(),{subject:subject('a'),revision:0,prompts:[]});
  const attempts=await Promise.all([put(a,'a',{revision:0,prompts:[prompt]}),put(a,'a',{revision:0,prompts:[{...prompt,title:'Other'}]})]);
  assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);
  const saved=await (await get(a,'a')).json();
  assert.equal(saved.revision,1);assert.equal(saved.prompts.length,1);
  assert.deepEqual(await (await get(b,'b')).json(),{subject:subject('b'),revision:0,prompts:[]});
  assert.equal((await put(a,'a',{revision:1,prompts:[prompt,prompt]})).status,400);
  assert.deepEqual(await (await get(a,'a')).json(),saved);
});
test('candidate configuration has no public routes, production binding or enabled storage flag',()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.library-store.candidate.jsonc',import.meta.url),'utf8'));
  assert.equal(config.workers_dev,false);assert.equal(config.preview_urls,false);
  assert.equal(config.routes.length,0);
  assert.equal(config.vars.PROMPTOS_LIBRARY_STORE_ENABLED,'false');
  assert.deepEqual(Object.fromEntries(config.services.map(s=>[s.binding,s.service])),{
    PROMPTOS_JUSSPAY:'jusspay-promptos-sandbox',
    PROMPTOS_APPLE_AUTH:'promptos-apple-verifier-sandbox',
    PROMPTOS_APPLE_JUSSPAY:'jusspay-promptos-apple-candidate'
  });
  assert.equal(config.vars.PROMPTOS_APPLE_SESSION_ENABLED,'false');
  assert.equal(config.vars.PROMPTOS_OPAQUE_APPLE_ENABLED,'false');
  const provider=JSON.parse(readFileSync(new URL('../wrangler.provider.jsonc',import.meta.url),'utf8'));
  assert(!provider.services.some(s=>s.binding==='PROMPTOS_LIBRARY_STORE'));
  assert.equal(provider.vars.PROMPTOS_APPLE_SESSION_ENABLED,'false');
  assert.equal(provider.vars.PROMPTOS_OPAQUE_APPLE_ENABLED,'false');
  assert.equal(provider.env.sandbox.vars.PROMPTOS_APPLE_SESSION_ENABLED,'false');
  assert.equal(provider.env.sandbox.vars.PROMPTOS_OPAQUE_APPLE_ENABLED,'false');
  assert(!provider.services.some(s=>s.binding.startsWith('PROMPTOS_APPLE_')));
  assert.deepEqual(Object.fromEntries(provider.env.sandbox.services.map(s=>[s.binding,s.service])),{
    PROMPTOS_JUSSPAY:'jusspay-promptos-sandbox',
    PROMPTOS_APPLE_AUTH:'promptos-apple-verifier-sandbox',
    PROMPTOS_APPLE_JUSSPAY:'jusspay-promptos-apple-candidate'
  });
});

test('provider-to-private-store integration verifies both entitlement boundaries, writes and reads the same account',async()=>{
  const {default:provider}=await import('./analytics.js');
  const f=fixture(),a=await token('a'),b=await token('b');
  let bindingCalls=0,providerChecks=0,storeChecks=0;
  const storeBilling=f.env.PROMPTOS_JUSSPAY;
  f.env.PROMPTOS_JUSSPAY={fetch:async req=>{storeChecks++;return storeBilling.fetch(req);}};
  const config={...f.env,PROMPTOS_PAID_CATALOG_ENABLED:'true',
    PROMPTOS_JUSSPAY:{fetch:async req=>{providerChecks++;return storeBilling.fetch(req);}},
    PROMPTOS_LIBRARY_STORE:{fetch:async req=>{bindingCalls++;return worker.fetch(req,f.env);}}};
  const call=(method,t,data,origin='https://promptos.jussco.company')=>provider.fetch(new Request('https://provider.fixture.invalid/prompts/library',{
    method,headers:{Authorization:'Bearer '+t,Origin:origin,'X-PromptOS-Subject':subject('b'),...(data?{'Content-Type':'application/json'}:{})},
    ...(data?{body:JSON.stringify(data)}:{})
  }),config);
  const initial=await call('GET',a);
  assert.equal(initial.status,200);
  assert.equal(initial.headers.get('Cache-Control'),'no-store');
  assert.equal(initial.headers.get('Access-Control-Allow-Origin'),'https://promptos.jussco.company');
  assert.deepEqual(await initial.json(),{revision:0,prompts:[]});
  const saved=await call('POST',a,{revision:0,prompts:[prompt]});
  assert.equal(saved.status,200);
  assert.deepEqual(await saved.json(),{revision:1,prompts:[prompt]});
  assert.deepEqual(await (await call('GET',await token('a'))).json(),{revision:1,prompts:[prompt]});
  assert.deepEqual(await (await call('GET',b)).json(),{revision:0,prompts:[]});
  assert.equal((await call('POST',a,{revision:0,prompts:[]})).status,409);
  const before=bindingCalls;
  assert.equal((await call('GET',a,undefined,'https://untrusted.example')).status,403);
  f.setPaid(false);
  assert.equal((await call('GET',a)).status,402);
  assert.equal(bindingCalls,before);
  f.setPaid(true);
  f.env.PROMPTOS_JUSSPAY={fetch:async()=>Response.json({entitlements:[]})};
  assert.equal((await call('GET',a)).status,503);
  assert(providerChecks>=7);
  assert(storeChecks>=5);
});

test('account prompt memory is explicit, scoped, revisioned and never a verified proof claim',async()=>{
  const {default:provider}=await import('./analytics.js');
  const f=fixture(),a=await token('a'),b=await token('b');
  const config={...f.env,PROMPTOS_LIBRARY_STORE:{fetch:req=>worker.fetch(req,f.env)}};
  const call=(method,t,data,origin='https://promptos.jussco.company',env=config)=>provider.fetch(new Request('https://provider.fixture.invalid/prompts/memory',{
    method,headers:{Authorization:'Bearer '+t,Origin:origin,...(data?{'Content-Type':'application/json'}:{})},
    ...(data?{body:JSON.stringify(data)}:{})
  }),env);
  assert.equal((await call('GET','invalid')).status,401);
  assert.equal((await call('GET',a,null,'https://untrusted.invalid')).status,403);
  assert.equal((await call('DELETE',a)).status,405);
  assert.equal((await call('PUT',a)).status,405);
  assert.equal((await call('GET',a,null,undefined,{...config,PROMPTOS_LIBRARY_STORE:undefined})).status,503);
  assert.deepEqual(await (await call('GET',a)).json(),{revision:0,prompts:[]});
  const input={revision:0,action:'record',prompt:{title:'Fixture',promptText:'Plan a test',pack:'coding',platform:'chatgpt'}};
  assert.equal((await call('POST',a,{...input,ownerScope:subject('b')})).status,400);
  assert.equal((await call('POST',a,{...input,prompt:{...input.prompt,promptText:'API_KEY=real-value'}})).status,400);
  const saved=await call('POST',a,input);
  assert.equal(saved.status,200);
  const snapshot=await saved.json();
  assert.equal(snapshot.revision,1);
  assert.equal(snapshot.prompts[0].ownerScope,subject('a'));
  assert.equal(snapshot.prompts[0].laneId,'repo.engineering');
  assert.equal(snapshot.prompts[0].status,'generated');
  const id=snapshot.prompts[0].id;
  assert.deepEqual(await (await call('GET',await token('a'))).json(),snapshot);
  assert.deepEqual(await (await call('GET',b)).json(),{revision:0,prompts:[]});
  assert.equal((await call('POST',a,input)).status,409);
  const outcome={revision:1,action:'outcome',promptId:id,outcome:{founderIntentSatisfied:true,note:'User reports success',evidenceRef:'fixture-receipt'}};
  assert.equal((await call('POST',b,{...outcome,revision:0})).status,404);
  const recorded=await call('POST',a,outcome);
  assert.equal(recorded.status,200);
  const result=await recorded.json();
  assert.equal(result.prompts[0].outcomes[0].provenance,'user-reported');
  assert.equal(result.prompts[0].status,'outcome_pending');
  assert.equal(result.prompts[0].libraryVisibility,'revision');
  // Memory and personal-library records must coexist without sharing revision state.
  const libGet=()=>worker.fetch(request('GET',a,subject('a')),f.env);
  assert.deepEqual(await (await libGet()).json(),{subject:subject('a'),revision:0,prompts:[]});
  assert.equal((await worker.fetch(request('POST',a,subject('a'),{revision:0,prompts:[prompt]}),f.env)).status,200);
  assert.deepEqual(await (await call('GET',a)).json(),result);
  const memoryUrl='https://promptos-library.internal/v1/memory';
  assert.equal((await worker.fetch(request('GET',a,subject('b'),undefined,memoryUrl),f.env)).status,403);
  assert.equal((await worker.fetch(request('GET',null,subject('a'),undefined,memoryUrl),f.env)).status,401);
  assert.equal((await worker.fetch(request('GET',a,subject('a'),undefined,memoryUrl),{...f.env,PROMPTOS_LIBRARY_STORE_ENABLED:'false'})).status,503);
  f.setPaid(false);
  assert.equal((await call('GET',a)).status,402);
  assert.equal((await worker.fetch(request('GET',a,subject('a'),undefined,memoryUrl),f.env)).status,402);
});

test('Apple-linked account uses the same provider-verified identity across paid admission and private storage',async()=>{
  const {handlePromptPaywall}=await import('./prompt-paywall.js');
  const f=fixture(), origin='https://abcdefghijklmnopqrst.supabase.co', issuer=origin+'/auth/v1';
  const a='01234567-89ab-4def-8123-456789abcdef', b='11234567-89ab-4def-8123-456789abcdef';
  const credential=await token(a,{iss:issuer,aud:'authenticated',role:'authenticated'});
  const wrong=await token(b,{iss:issuer,aud:'authenticated',role:'authenticated'});
  Object.assign(f.env,{PROMPTOS_APPLE_SESSION_ENABLED:'true',PROMPTOS_SUPABASE_URL:origin,PROMPTOS_SUPABASE_ANON_KEY:'fixture-public-key'});
  const previous=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    assert.equal(String(url),issuer+'/user');
    assert.equal(options.redirect,'error');
    if(options.headers.authorization!=='Bearer '+credential)return Response.json({error:'invalid'}, {status:401});
    return Response.json({id:a,aud:'authenticated',is_anonymous:false,email_confirmed_at:new Date(Date.now()-1000).toISOString(),app_metadata:{providers:['apple']}});
  };
  const admit=(env=f.env)=>handlePromptPaywall(new Request('https://promptos.example/prompts/admit',{method:'POST',headers:{Authorization:'Bearer '+credential}}),env,'/prompts/admit',{});
  try{
    assert.equal((await admit({...f.env,PROMPTOS_APPLE_SESSION_ENABLED:'false'})).status,401);
    const admitted=await admit();
    assert.equal(admitted.status,200);
    assert.equal((await admitted.json()).subject,issuer+'#'+a);
    const saved=await worker.fetch(request('POST',credential,issuer+'#'+a,{revision:0,prompts:[prompt]}),f.env);
    assert.equal(saved.status,200);
    assert.equal((await worker.fetch(request('GET',credential,issuer+'#'+b),f.env)).status,403);
    assert.equal((await worker.fetch(request('GET',wrong,issuer+'#'+b),f.env)).status,401);
    assert.equal(f.accounts.size,1);
    f.setPaid(false);
    assert.equal((await admit()).status,402);
    assert.equal((await worker.fetch(request('GET',credential,issuer+'#'+a),f.env)).status,402);
    f.setOutage(true);
    assert.equal((await admit()).status,503);
    assert.equal((await worker.fetch(request('GET',credential,issuer+'#'+a),f.env)).status,503);
  }finally{globalThis.fetch=previous;}
});

test('opaque Apple candidate preserves separate verified identity and paid storage boundaries without enabling checkout',async()=>{
  const {handlePromptPaywall}=await import('./prompt-paywall.js');
  const f=fixture(), credential='b'.repeat(64), owner='https://appleid.apple.com#fixture';
  let paid=true, revoked=false, verifications=0, billingReads=0;
  Object.assign(f.env,{PROMPTOS_OPAQUE_APPLE_ENABLED:'true',PROMPTOS_APPLE_SESSION_ENABLED:'false',
    PROMPTOS_APPLE_AUTH:{fetch:async req=>{verifications++;assert.equal(req.url,'https://promptos-apple-auth.internal/verify');assert.equal(req.headers.get('authorization'),'Bearer '+credential);return revoked?Response.json({error:'revoked'},{status:401}):Response.json({subject:owner,audience:'jusspay',product:'promptos',expiresAt:now()+120});}},
    PROMPTOS_APPLE_JUSSPAY:{fetch:async req=>{billingReads++;assert.equal(req.url,'https://jusspay.internal/entitlements/promptos/apple');return Response.json({entitlements:paid?[{product:'promptos',until:now()+120,entitlements:['promptos.personal_prompts']}]:[]});}}});
  const call=(path,method)=>handlePromptPaywall(new Request('https://promptos.example'+path,{method,headers:{Authorization:'Bearer '+credential}}),f.env,path,{});
  assert.equal((await call('/billing/checkout','POST')).status,403);
  assert.equal(verifications,0);assert.equal(billingReads,0);
  const admitted=await call('/prompts/admit','POST');assert.equal(admitted.status,200);assert.equal((await admitted.json()).subject,owner);
  assert.equal((await worker.fetch(request('POST',credential,owner,{revision:0,prompts:[prompt]}),f.env)).status,200);
  assert.equal((await worker.fetch(request('GET',credential,'https://appleid.apple.com#other'),f.env)).status,403);
  assert.equal(f.accounts.size,1);
  paid=false;assert.equal((await call('/prompts/admit','POST')).status,402);
  assert.equal((await worker.fetch(request('GET',credential,owner),f.env)).status,402);
  revoked=true;assert.equal((await call('/prompts/admit','POST')).status,401);
  assert.equal((await worker.fetch(request('GET',credential,owner),f.env)).status,401);
});
