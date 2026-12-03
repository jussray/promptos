import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAppleBrowserRequest,boundedText} from './browser.mjs';
const base='https://promptos.jussco.company', apple='https://appleid.apple.com';
const state='a'.repeat(64),nonce='b'.repeat(64),binding='c'.repeat(64),token='d'.repeat(64);
const txCookie='__Host-promptos_apple_tx='+binding,sessionCookie='__Host-promptos_apple_session='+token;
function fixture(){const calls=[];const env={PROMPTOS_APPLE_BROWSER_ENABLED:'true',APPLE_AUTH_STATE:{idFromName:n=>{assert.equal(n,'promptos-apple-auth-v1');return n;},get:()=>({fetch:async r=>{calls.push(r);const p=new URL(r.url).pathname;if(p==='/start')return Response.json({state,nonce,audience:'fixture.promptos.web'});if(p==='/complete')return Response.json({token,expiresAt:Math.floor(Date.now()/1000)+120});if(p==='/revoke')return new Response(null,{status:204});throw Error('unexpected');}})}};return {env,calls};}
const req=(path,options={})=>new Request(base+path,options);
const post=(path,origin=base,headers={},body)=>req(path,{method:'POST',headers:{origin,...headers},body});
const callback=(body='state='+state+'&code=fixture-code',cookie=txCookie,origin=apple)=>post('/auth/apple/callback',origin,{'content-type':'application/x-www-form-urlencoded',cookie},body);
test('disabled candidate never contacts state and preserves unrelated routes',async()=>{const f=fixture();assert.equal(await handleAppleBrowserRequest(req('/'),f.env),null);assert.equal((await handleAppleBrowserRequest(post('/auth/apple/start'),{})).status,503);assert.equal(f.calls.length,0);});
test('start binds server-generated cookie and fixed Apple authorization destination',async()=>{const f=fixture();const r=await handleAppleBrowserRequest(post('/auth/apple/start'),f.env);assert.equal(r.status,303);const u=new URL(r.headers.get('location'));assert.equal(u.origin,apple);assert.equal(u.pathname,'/auth/authorize');assert.equal(u.searchParams.get('client_id'),'fixture.promptos.web');assert.equal(u.searchParams.get('redirect_uri'),base+'/auth/apple/callback');assert.equal(u.searchParams.get('state'),state);assert.equal(u.searchParams.get('nonce'),nonce);assert.equal(u.searchParams.get('response_mode'),'form_post');const c=r.headers.get('set-cookie');assert.match(c,/^__Host-promptos_apple_tx=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=None; Max-Age=300$/);assert.equal((await f.calls[0].json()).browserBinding,c.split('=')[1].split(';')[0]);});
test('start and logout reject cross-origin requests and wrong methods',async()=>{const f=fixture();for(const p of ['/auth/apple/start','/auth/apple/logout']){assert.equal((await handleAppleBrowserRequest(post(p,'https://other.example'),f.env)).status,403);assert.equal((await handleAppleBrowserRequest(req(p),f.env)).status,405);}assert.equal(f.calls.length,0);});
test('callback receives code in form body and issues HttpOnly cookie without exposing token',async()=>{const f=fixture();const r=await handleAppleBrowserRequest(callback(),f.env);assert.equal(r.status,303);assert.equal(r.headers.get('location'),base+'/');assert.equal(await r.text(),'');const c=r.headers.get('set-cookie');assert.match(c,/__Host-promptos_apple_session=d{64}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=120/);assert.match(c,/__Host-promptos_apple_tx=; Path=\/; Secure; HttpOnly; SameSite=None; Max-Age=0/);assert.deepEqual(await f.calls[0].json(),{browserBinding:binding,state,code:'fixture-code'});});
test('callback denies absent or duplicate cookies, duplicate form values, wrong origin, and URL query',async()=>{const f=fixture();for(const r of [callback(undefined,''),callback(undefined,txCookie+'; '+txCookie),callback('state='+state+'&state='+state+'&code=x'),callback(undefined,txCookie,'https://evil.example'),post('/auth/apple/callback?code=x',apple)])assert.ok([400,403,404].includes((await handleAppleBrowserRequest(r,f.env)).status));assert.equal(f.calls.length,0);});
test('logout revokes only cookie-bound session and clears both cookies',async()=>{const f=fixture();const r=await handleAppleBrowserRequest(post('/auth/apple/logout',base,{cookie:sessionCookie}),f.env);assert.equal(r.status,204);assert.equal(f.calls[0].headers.get('authorization'),'Bearer '+token);assert.match(r.headers.get('set-cookie'),/__Host-promptos_apple_session=; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=0/);});
test('upstream failure never issues a browser session or follows redirect',async()=>{const f=fixture();f.env.APPLE_AUTH_STATE.get=()=>({fetch:async()=>new Response(null,{status:302,headers:{location:'https://evil.example/'}})});const r=await handleAppleBrowserRequest(callback(),f.env);assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('location'),null);});

test('bounded reads reject stalled streams even when cancellation never settles', {timeout:500}, async()=>{
  let cancelled=false;
  const response=new Response(new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}}));
  await assert.rejects(boundedText(response,32,20),/body_timeout/);
  assert.equal(cancelled,true);
});
test('oversized response rejects without awaiting stalled cancellation', {timeout:500}, async()=>{
  const response=new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(33));},cancel(){return new Promise(()=>{});}}));
  await assert.rejects(boundedText(response,32,100),/oversized/);
});
test('bounded reads preserve valid multibyte text and byte limits',async()=>{
  assert.equal(await boundedText(new Response('é'),2,100),'é');
  await assert.rejects(boundedText(new Response('é'),1,100),/oversized/);
});
