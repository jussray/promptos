import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppleEntitlement } from './apple-entitlements.mjs';
const token='a'.repeat(64), now=1800000000;
const paid={product:'promptos',until:now+60,entitlements:['promptos.personal_prompts']};
function fixture(response){const calls=[];return {calls,env:{PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'true',PROMPTOS_APPLE_JUSSPAY:{fetch:async r=>{calls.push(r);return response();}}}};}
test('disabled or invalid session never calls billing',async()=>{const f=fixture(()=>Response.json({entitlements:[paid]}));assert.equal(await readAppleEntitlement(token,{},()=>now),'disabled');assert.equal(await readAppleEntitlement('wrong',f.env,()=>now),'unavailable');assert.equal(f.calls.length,0);});
test('fixed private read only, verified unexpired product access',async()=>{const f=fixture(()=>Response.json({entitlements:[paid]}));assert.equal(await readAppleEntitlement(token,f.env,()=>now),'active');assert.equal(f.calls[0].url,'https://jusspay.internal/entitlements/promptos/apple');assert.equal(f.calls[0].method,'GET');assert.equal(f.calls[0].redirect,'manual');assert.equal(f.calls[0].headers.get('authorization'),'Bearer '+token);});
test('empty and expired records do not grant access',async()=>{for(const entitlements of [[],[{...paid,until:now}],[{...paid,entitlements:['other']} ]]){const f=fixture(()=>Response.json({entitlements}));assert.equal(await readAppleEntitlement(token,f.env,()=>now),'inactive');}});
test('foreign product, malformed payload, redirect and outage are unavailable',async()=>{for(const response of [()=>Response.json({entitlements:[{...paid,product:'chief'}]}),()=>Response.json({paid:true}),()=>new Response(null,{status:302}),()=>new Response(null,{status:503}),()=>{throw Error('fixture');}]){const f=fixture(response);assert.equal(await readAppleEntitlement(token,f.env,()=>now),'unavailable');}});
