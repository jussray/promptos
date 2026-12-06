import test from 'node:test';
import assert from 'node:assert/strict';
import { postRelayEnvelope } from './relay-transport.mjs';
const url='https://example.invalid/relay', envelope={contract:'synthetic'};
test('send once, forbid redirects and provide timeout signal',async()=>{
  let calls=0;
  const result=await postRelayEnvelope(url,envelope,async(target,init)=>{
    calls++;assert.equal(target,url);assert.equal(init.redirect,'error');assert.ok(init.signal instanceof AbortSignal);assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body),envelope);
    return Response.json({ok:true});
  });
  assert.equal(calls,1);assert.equal(result.responseText,'{"ok":true}');
});
test('reject redirect responses',async()=>{
  await assert.rejects(postRelayEnvelope(url,envelope,async()=>new Response('',{status:307,headers:{location:'https://other.invalid'}})),/fcr-relay-redirect/);
});
test('reject oversized streaming body and cancel reader',async()=>{
  let cancelled=false;
  const stream=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(9000));},cancel(){cancelled=true;}});
  await assert.rejects(postRelayEnvelope(url,envelope,async()=>new Response(stream)),/fcr-relay-response-too-large/);
  assert.equal(cancelled,true);
});
test('reject invalid UTF8 and oversized declared length',async()=>{
  await assert.rejects(postRelayEnvelope(url,envelope,async()=>new Response(Uint8Array.of(255))),/fcr-relay-response-invalid-utf8/);
  await assert.rejects(postRelayEnvelope(url,envelope,async()=>new Response('{}',{headers:{'content-length':'16385'}})),/fcr-relay-response-too-large/);
});
test('transport errors propagate without an automatic second attempt',async()=>{
  let calls=0;await assert.rejects(postRelayEnvelope(url,envelope,async()=>{calls++;throw Error('network');}),/network/);assert.equal(calls,1);
});
