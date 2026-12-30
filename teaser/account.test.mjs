import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { handleAccount } from './account.mjs';
const host='https://tpromptos.foundercontrolroom.org';
const audience='test-client.apps.googleusercontent.com';
const enc=new TextEncoder();
const {publicKey,privateKey}=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await webcrypto.subtle.exportKey('jwk',publicKey),kid:'fixture',alg:'RS256'};
const b64=x=>Buffer.from(x).toString('base64url');
async function credential(nonce,overrides={}){
  const now=Math.floor(Date.now()/1000);
  const head=b64(JSON.stringify({alg:'RS256',kid:'fixture'}));
  const body=b64(JSON.stringify({iss:'https://accounts.google.com',aud:audience,sub:'fixture-account',email_verified:true,nonce,iat:now,exp:now+300,...overrides}));
  return head+'.'+body+'.'+b64(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,enc.encode(head+'.'+body)));
}
function fixture(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./account-schema.sql',import.meta.url),'utf8'));
  const binding={prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {run:async()=>({meta:stmt.run(...args)}),first:async()=>stmt.get(...args)||null,execute:()=>({meta:stmt.run(...args)})};},first:async()=>stmt.get()||null};},
    async batch(statements){db.exec('BEGIN');try{const results=statements.map(s=>s.execute());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}};
  const env={JPROMPTOS_ACCOUNTS:binding,JPROMPTOS_GOOGLE_CLIENT_ID:audience,JPROMPTOS_ACCOUNT_ENABLED:'true',JPROMPTOS_AUTH_LIMITER:{limit:async()=>({success:true})},JPROMPTOS_EMAIL_CODE_ENABLED:'true',JPROMPTOS_SUPABASE_URL:'https://fixture.supabase.co',JPROMPTOS_SUPABASE_ANON_KEY:'fixture-anon-key-0123456789'};
  const otpCalls=[];
  const fetchKeys=async (url,init={})=>{
    if(String(url)==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[jwk]});
    if(String(url)==='https://fixture.supabase.co/auth/v1/otp'){otpCalls.push(JSON.parse(init.body));return Response.json({});}
    if(String(url)==='https://fixture.supabase.co/auth/v1/verify'){
      const body=JSON.parse(init.body);
      if(body.type==='email'&&body.token==='123456')return Response.json({user:{id:'fixture-user',email:body.email,email_confirmed_at:'2026-12-17T00:00:00Z',is_anonymous:false}});
      return Response.json({error:'invalid'}, {status:400});
    }
    throw Error('unexpected fetch '+url);
  };
  const call=(path,method='GET',headers={},body)=>handleAccount(new Request(host+path,{method,headers:{...(method==='POST'?{Origin:host}:{}),'CF-Connecting-IP':'192.0.2.1',...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined}),env,fetchKeys);
  return {db,call,env,otpCalls};
}
function cookie(response,name){const item=response.headers.getSetCookie().find(c=>c.startsWith(name+'='));assert.ok(item);return item.split(';')[0];}
async function signIn(f,claims={}){
  const ch=await f.call('/api/account/challenge','POST');assert.equal(ch.status,200);
  const {nonce}=await ch.json();
  const c=cookie(ch,'__Host-jpromptos_challenge');
  const jwt=await credential(nonce,claims);
  return {response:await f.call('/api/account/sign-in','POST',{Cookie:c,Authorization:'Bearer '+jwt}),jwt,c};
}
test('first Google login creates one durable free account, returning login reuses it, and logout revokes session',async()=>{
  const f=fixture();try{
    assert.deepEqual(await (await f.call('/api/account/session')).json(),{signedIn:false});
    const first=await signIn(f);assert.equal(first.response.status,201);
    assert.deepEqual(await first.response.json(),{signedIn:true,plan:'free',newAccount:true});
    const c=cookie(first.response,'__Host-jpromptos_session');
    assert.match(first.response.headers.getSetCookie().join(';'),/HttpOnly/);
    assert.match(first.response.headers.getSetCookie().join(';'),/Secure/);
    assert.deepEqual(await (await f.call('/api/account/session','GET',{Cookie:c})).json(),{signedIn:true,plan:'free'});
    assert.equal((await f.call('/api/account/sign-in','POST',{Cookie:first.c,Authorization:'Bearer '+first.jwt})).status,409);
    const second=await signIn(f);assert.equal(second.response.status,200);
    assert.equal((await second.response.json()).newAccount,false);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,1);
    assert.equal((await f.call('/api/account/sign-out','POST',{Cookie:c})).status,200);
    assert.deepEqual(await (await f.call('/api/account/session','GET',{Cookie:c})).json(),{signedIn:false});
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,1);
  }finally{f.db.close();}
});
test('wrong audience, nonce, expiry, signature and foreign origin never create accounts',async()=>{
  const f=fixture();try{
    for(const claims of [{aud:'other'},{nonce:'wrong'},{exp:1},{email_verified:false}])assert.equal((await signIn(f,claims)).response.status,401);
    const ch=await f.call('/api/account/challenge','POST');const {nonce}=await ch.json();
    const jwt=await credential(nonce);
    const c=cookie(ch,'__Host-jpromptos_challenge');
    const parts=jwt.split('.');parts[2]=b64(new Uint8Array(256));
    assert.equal((await f.call('/api/account/sign-in','POST',{Cookie:c,Authorization:'Bearer '+parts.join('.')})).status,401);
    assert.equal((await f.call('/api/account/sign-in','POST',{Cookie:c,Authorization:'Bearer '+jwt,Origin:'https://example.invalid'})).status,403);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,0);
  }finally{f.db.close();}
});
test('missing account storage fails closed and does not affect public preview',async()=>{
  const r=await handleAccount(new Request(host+'/api/account/challenge',{method:'POST',headers:{Origin:host}}),{});
  assert.equal(r.status,503);
  const p=await handleAccount(new Request(host+'/account'),{});
  assert.equal(p.status,200);assert.match(await p.text(),/Continue with Google/);
  assert.equal(await handleAccount(new Request(host+'/'),{}),null);
});

test('disabled account activation, missing limiter and throttling fail closed without writes',async()=>{
  const f=fixture();try{
    f.env.JPROMPTOS_ACCOUNT_ENABLED='false';
    assert.equal((await f.call('/api/account/challenge','POST')).status,503);
    f.env.JPROMPTOS_ACCOUNT_ENABLED='true';
    f.env.JPROMPTOS_AUTH_LIMITER=undefined;
    assert.equal((await f.call('/api/account/challenge','POST')).status,503);
    let calls=0;
    f.env.JPROMPTOS_AUTH_LIMITER={limit:async({key})=>{calls++;assert.match(key,/^jpromptos:auth:[a-f0-9]{64}$/);return {success:false};}};
    assert.equal((await f.call('/api/account/challenge','POST')).status,429);
    assert.equal((await f.call('/api/account/sign-in','POST')).status,429);
    assert.equal(calls,2);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,0);
    assert.equal((await f.call('/api/account/sign-out','POST')).status,200);
  }finally{f.db.close();}
});


import teaserWorker from './worker.mjs';
test('required workspace opens only for a real verified session and closes after logout',async()=>{
 const f=fixture();try{
  const env={...f.env,JPROMPTOS_ACCOUNT_REQUIRED:'true'};
  assert.equal((await teaserWorker.fetch(new Request(host),env)).status,303);
  const signed=await signIn(f);assert.equal(signed.response.status,201);
  const session=cookie(signed.response,'__Host-jpromptos_session');
  const req=()=>new Request(host,{headers:{Cookie:session}});
  const opened=await teaserWorker.fetch(req(),env);assert.equal(opened.status,200);assert.match(await opened.text(),/JPromptOS/);
  assert.equal((await f.call('/api/account/sign-out','POST',{Cookie:session})).status,200);
  assert.equal((await teaserWorker.fetch(req(),env)).status,303);
 }finally{f.db.close();}
});
test('account recovery copy never promises open guest access and links to standalone PromptOS',async()=>{
 const response=await handleAccount(new Request(host+'/account'),{});
 const html=await response.text();
 assert.doesNotMatch(html,/free preview remains open/i);
 assert.match(html,/Try again before opening your workspace/);
 assert.match(html,/href="https:\/\/promptos\.jussco\.company\/"/);
});

test('email code login follows Chief pattern: no enrollment, no enumeration, verified session',async()=>{
  const f=fixture();try{
    const sent=await f.call('/api/account/request-code','POST',{},{email:'Person@Example.com'});
    assert.equal(sent.status,202);assert.deepEqual(await sent.json(),{sent:true});
    assert.deepEqual(f.otpCalls,[{email:'person@example.com',create_user:false}]);
    // Unknown/invalid email gets the same 202 and no provider call.
    assert.equal((await f.call('/api/account/request-code','POST',{},{email:'not-an-email'})).status,202);
    assert.equal(f.otpCalls.length,1);
    assert.equal((await f.call('/api/account/verify-code','POST',{},{email:'person@example.com',code:'000000'})).status,401);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,0);
    const first=await f.call('/api/account/verify-code','POST',{},{email:'person@example.com',code:'123456'});
    assert.equal(first.status,201);
    assert.deepEqual(await first.json(),{signedIn:true,plan:'free',newAccount:true});
    const c=cookie(first,'__Host-jpromptos_session');
    assert.match(first.headers.getSetCookie().join(';'),/HttpOnly/);
    assert.deepEqual(await (await f.call('/api/account/session','GET',{Cookie:c})).json(),{signedIn:true,plan:'free'});
    const second=await f.call('/api/account/verify-code','POST',{},{email:'person@example.com',code:'123456'});
    assert.equal(second.status,200);assert.equal((await second.json()).newAccount,false);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,1);
    f.env.JPROMPTOS_EMAIL_CODE_ENABLED='false';
    assert.equal((await f.call('/api/account/request-code','POST',{},{email:'person@example.com'})).status,503);
    assert.equal((await f.call('/api/account/verify-code','POST',{},{email:'person@example.com',code:'123456'})).status,503);
  }finally{f.db.close();}
});

test('guest account page disables unavailable provider controls without hiding the free member session',async()=>{
 const f=fixture();try{
  f.env.JPROMPTOS_ACCOUNT_ENABLED='false';let html=await (await f.call('/account')).text();
  assert.match(html,/id="start" type="button" disabled/);assert.match(html,/id="send-code" type="button" disabled/);assert.match(html,/id="verify-code" type="button" disabled/);assert.match(html,/Sign-in is not activated yet/);assert.match(html,/id="logout" type="button">Sign out/);
  f.env.JPROMPTOS_ACCOUNT_ENABLED='true';f.env.JPROMPTOS_EMAIL_CODE_ENABLED='false';html=await (await f.call('/account')).text();
  assert.match(html,/id="start" type="button">Continue with Google/);assert.match(html,/id="email-code-options" hidden/);assert.match(html,/id="send-code" type="button" disabled/);assert.match(html,/Email code sign-in is not activated/);
  f.env.JPROMPTOS_EMAIL_CODE_ENABLED='true';html=await (await f.call('/account')).text();assert.match(html,/id="email-code-options">/);assert.match(html,/id="send-code" type="button">Email me a code/);
  f.env.JPROMPTOS_AUTH_LIMITER=undefined;html=await (await f.call('/account')).text();assert.match(html,/id="start" type="button" disabled/);assert.match(html,/id="send-code" type="button" disabled/);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM teaser_accounts').get().n,0);
 }finally{f.db.close();}
});
