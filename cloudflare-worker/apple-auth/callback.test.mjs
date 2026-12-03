import test from 'node:test';
import assert from 'node:assert/strict';
import {startAppleTransaction} from './transaction.mjs';
import {completeAppleCallback} from './callback.mjs';
const now=1800000000, audience='fixture.promptos.web',redirectUri='https://promptos.jussco.company/auth/apple/callback',browserBinding='fixture-browser-binding-'.repeat(3),secret='fixture.secret.value';
function storage(){const rows=new Map();let chain=Promise.resolve();return {transaction(fn){const work=chain.then(()=>fn({get:async k=>structuredClone(rows.get(k)),put:async(k,v)=>rows.set(k,structuredClone(v))}));chain=work.catch(()=>{});return work;}};}
async function fixture(overrides={}){
 const db=storage(),tx=await startAppleTransaction(db,{audience,redirectUri,browserBinding,now});
 const calls=[];
 const opts={storage:db,state:tx.state,browserBinding,code:'fixture-code',audience,clientSecret:secret,now,fetchImpl:async(url,init)=>{calls.push([url,init]);return url.endsWith('/auth/token')?Response.json({id_token:'fixture-id-token',access_token:'private',refresh_token:'private'}):Response.json({keys:[{kid:'fixture'}]});},verify:async(token,options)=>{assert.equal(token,'fixture-id-token');assert.equal(options.nonce,tx.nonce);assert.equal(options.audience,audience);return {subject:'https://appleid.apple.com#fixture',expiresAt:now+120};},...overrides};return {opts,calls};
}
test('exchanges a claimed code at fixed Apple endpoint and returns identity only',async()=>{const f=await fixture();const r=await completeAppleCallback(f.opts);assert.deepEqual(r,{product:'promptos',subject:'https://appleid.apple.com#fixture',expiresAt:now+120});assert.equal(f.calls[0][0],'https://appleid.apple.com/auth/token');assert.equal(f.calls[1][0],'https://appleid.apple.com/auth/keys');const form=new URLSearchParams(f.calls[0][1].body);assert.deepEqual(Object.fromEntries(form),{grant_type:'authorization_code',code:'fixture-code',client_id:audience,client_secret:secret,redirect_uri:redirectUri});assert.equal(f.calls[0][1].redirect,'error');assert.equal(f.calls[1][1].redirect,'error');});
test('replayed callback does not call the provider twice',async()=>{const f=await fixture();assert.ok(await completeAppleCallback(f.opts));assert.equal(await completeAppleCallback(f.opts),null);assert.equal(f.calls.length,2);});
test('invalid browser binding or mismatched audience cannot exchange a code',async()=>{for(const o of [{browserBinding:'x'.repeat(64)},{audience:'other.app'}]){const f=await fixture(o);assert.equal(await completeAppleCallback(f.opts),null);assert.equal(f.calls.length,0);}});
test('provider failure and redirect never grant identity',async()=>{for(const status of [400,503,302]){let n=0;const f=await fixture({fetchImpl:async()=>{n++;return new Response(null,{status});}});assert.equal(await completeAppleCallback(f.opts),null);assert.equal(n,1);}});
test('malformed or oversized identity response fails closed',async()=>{for(const data of [{},{id_token:'x'.repeat(8193)}]){let n=0;const f=await fixture({fetchImpl:async()=>{n++;return Response.json(data);}});assert.equal(await completeAppleCallback(f.opts),null);assert.equal(n,1);}});
test('signature verifier denial never grants identity',async()=>{const f=await fixture({verify:async()=>null});assert.equal(await completeAppleCallback(f.opts),null);});
test('missing server credential refuses to consume or exchange the transaction',async()=>{const f=await fixture();assert.equal(await completeAppleCallback({...f.opts,clientSecret:''}),null);assert.equal(f.calls.length,0);assert.ok(await completeAppleCallback(f.opts));});
test('token verification exception is not disclosed',async()=>{const f=await fixture({verify:async()=>{throw Error('private provider details');}});assert.equal(await completeAppleCallback(f.opts),null);});

test('oversized provider stream fails closed even if cancellation stalls',{timeout:1000},async()=>{let cancelled=false;const f=await fixture({fetchImpl:async()=>new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(65537));},cancel(){cancelled=true;return new Promise(()=>{});}}))});assert.equal(await completeAppleCallback(f.opts),null);assert.equal(cancelled,true);});
