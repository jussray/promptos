import test from 'node:test';
import assert from 'node:assert/strict';
import candidate from '../../front-door/apple-candidate.mjs';
import base from '../../front-door/worker.mjs';
const origin='https://promptos.jussco.company',page=origin+'/account/apple',token='d'.repeat(64),cookie='__Host-promptos_apple_session='+token;
function fixture(status=204){const calls=[];return {calls,env:{PROMPTOS_APPLE_BROWSER_ENABLED:'true',APPLE_AUTH_STATE:{idFromName:n=>n,get:()=>({fetch:async r=>{calls.push(r);return new Response(null,{status});}})}}};}
test('disabled account interface preserves existing home and never calls state',async()=>{const f=fixture();f.env.PROMPTOS_APPLE_BROWSER_ENABLED='false';const req=new Request(origin+'/');assert.equal(await (await candidate.fetch(req,f.env)).text(),await (await base.fetch(req)).text());assert.equal((await candidate.fetch(new Request(page),f.env)).status,404);assert.equal(f.calls.length,0);});
test('enabled home links to the separate account page without changing discovery',async()=>{const f=fixture();const r=await candidate.fetch(new Request(origin+'/'),f.env);assert.match(await r.text(),/href="\/account\/apple"/);const req=new Request(origin+'/robots.txt');assert.equal(await (await candidate.fetch(req,f.env)).text(),await (await base.fetch(req)).text());assert.equal(f.calls.length,0);});
test('guest receives sign-in form with safe response headers',async()=>{const f=fixture();const r=await candidate.fetch(new Request(page),f.env);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('content-security-policy'),/form-action 'self'/);assert.match(await r.text(),/action="\/auth\/apple\/start"/);assert.equal(f.calls.length,0);});
test('valid session exposes only status and logout form',async()=>{const f=fixture();const r=await candidate.fetch(new Request(page,{headers:{cookie}}),f.env);const html=await r.text();assert.match(html,/Signed in with Apple/);assert.match(html,/action="\/account\/apple\/logout"/);assert.ok(!html.includes(token));assert.equal(f.calls.length,1);assert.equal(r.headers.get('set-cookie'),null);});
test('invalid session offers sign-out reset and service outage does not assert login',async()=>{for(const status of [401,503]){const f=fixture(status);const r=await candidate.fetch(new Request(page,{headers:{cookie}}),f.env);const html=await r.text();assert.doesNotMatch(html,/Signed in with Apple/);assert.match(html,/action="\/account\/apple\/logout"/);if(status===503)assert.equal(r.status,503);}});
test('logout requires same origin, redirects only after revocation, preserves cookies',async()=>{const f=fixture();const url=page+'/logout';const req=o=>new Request(url,{method:'POST',headers:{origin:o,cookie}});assert.equal((await candidate.fetch(req('https://untrusted.invalid'),f.env)).status,403);assert.equal(f.calls.length,0);const r=await candidate.fetch(req(origin),f.env);assert.equal(r.status,303);assert.equal(r.headers.get('location'),page);assert.match(r.headers.get('set-cookie'),/__Host-promptos_apple_session=;/);assert.equal(new URL(f.calls[0].url).pathname,'/revoke');const bad=fixture(503);const fail=await candidate.fetch(req(origin),bad.env);assert.equal(fail.status,503);assert.equal(fail.headers.get('location'),null);});
test('account routes reject other hosts, query parameters and wrong methods',async()=>{const f=fixture();for(const url of ['https://untrusted.invalid/account/apple',page+'?x=1'])assert.equal((await candidate.fetch(new Request(url),f.env)).status,404);assert.equal((await candidate.fetch(new Request(page,{method:'POST'}),f.env)).status,405);assert.equal(f.calls.length,0);});

test('account form policy allows only self and the intended Apple authorization origin',async()=>{const f=fixture();const r=await candidate.fetch(new Request(page),f.env);const directive=r.headers.get('content-security-policy').split(';').map(s=>s.trim()).find(s=>s.startsWith('form-action '));assert.equal(directive,"form-action 'self' https://appleid.apple.com");});

test('Apple account status is read only and never exposes its session token',async()=>{
 const f=fixture();const billingCalls=[];
 Object.assign(f.env,{PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'true',PROMPTOS_APPLE_JUSSPAY:{fetch:async req=>{billingCalls.push(req);return Response.json({entitlements:[{product:'promptos',until:Math.floor(Date.now()/1000)+60,entitlements:['promptos.personal_prompts']}]});}}});
 const html=await (await candidate.fetch(new Request(page,{headers:{cookie}}),f.env)).text();
 assert.match(html,/PromptOS subscription access is active/);assert.ok(!html.includes(token));assert.equal(billingCalls.length,1);
 assert.equal(billingCalls[0].url,'https://jusspay.internal/entitlements/promptos/apple');assert.equal(billingCalls[0].method,'GET');
 const guest=await (await candidate.fetch(new Request(page),f.env)).text();assert.doesNotMatch(guest,/subscription access is active/);assert.equal(billingCalls.length,1);
 const disabled=await (await candidate.fetch(new Request(page,{headers:{cookie}}),{...f.env,PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'false'})).text();assert.doesNotMatch(disabled,/subscription access is active/);assert.equal(billingCalls.length,1);
 const invalid=fixture(401);Object.assign(invalid.env,{PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'true',PROMPTOS_APPLE_JUSSPAY:f.env.PROMPTOS_APPLE_JUSSPAY});
 assert.doesNotMatch(await (await candidate.fetch(new Request(page,{headers:{cookie}}),invalid.env)).text(),/subscription access is active/);assert.equal(billingCalls.length,1);
});

test('account admission is read-only, gated by valid session and active billing, and never exposes the token or subject',async()=>{
 const f=fixture(),calls=[],subject='https://appleid.apple.com#fixture';
 Object.assign(f.env,{PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'true',PROMPTOS_APPLE_WORKSPACE_ADMISSION_ENABLED:'true',
 PROMPTOS_APPLE_JUSSPAY:{fetch:async()=>Response.json({entitlements:[{product:'promptos',until:Math.floor(Date.now()/1000)+60,entitlements:['promptos.personal_prompts']}]})},
 PROMPTOS_APPLE_PROVIDER:{fetch:async req=>{calls.push(req);return Response.json({admitted:true,persistence:'session-only',subject});}}});
 const html=await (await candidate.fetch(new Request(page,{headers:{cookie}}),f.env)).text();
 assert.match(html,/Provider admission check passed/);assert.match(html,/Workspace activation is not enabled here/);
 assert.ok(!html.includes(token)&&!html.includes(subject));assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://promptos-provider.internal/prompts/admit');
 await candidate.fetch(new Request(page),f.env);
 await candidate.fetch(new Request(page,{headers:{cookie}}),{...f.env,PROMPTOS_APPLE_WORKSPACE_ADMISSION_ENABLED:'false'});
 await candidate.fetch(new Request(page,{headers:{cookie}}),{...f.env,PROMPTOS_APPLE_JUSSPAY:{fetch:async()=>Response.json({entitlements:[]})}});
 assert.equal(calls.length,1);
});
