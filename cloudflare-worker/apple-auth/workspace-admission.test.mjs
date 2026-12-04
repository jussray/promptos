import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyAdmission,readAppleWorkspaceAdmission} from './workspace-admission.mjs';
const fixtures=[[200,{"admitted":true,"persistence":"session-only","subject":"https://appleid.apple.com#fixture"},"admitted"],[200,{"admitted":true,"persistence":"session-only","subject":"https://accounts.google.com#fixture"},"unavailable"],[200,{"admitted":true,"persistence":"session-only","subject":"https://appleid.apple.com#fixture","extra":true},"unavailable"],[200,{"admitted":false,"persistence":"session-only","subject":"https://appleid.apple.com#fixture"},"unavailable"],[200,{"admitted":true,"persistence":"durable","subject":"https://appleid.apple.com#fixture"},"unavailable"],[200,null,"unavailable"],[401,null,"signed-out"],[402,null,"inactive"],[403,null,"unavailable"],[503,null,"unavailable"],[302,null,"unavailable"],[200,{"admitted":true,"persistence":"session-only","subject":"https://appleid.apple.com#"},"unavailable"]];
test('strict admission classification',()=>{for(const [status,value,expected] of fixtures)assert.equal(classifyAdmission(status,value),expected);});
const token='a'.repeat(64),subject='https://appleid.apple.com#fixture';
function fixture(reply=()=>Response.json({admitted:true,persistence:'session-only',subject})){
 const calls=[];
 const env={PROMPTOS_APPLE_BROWSER_ENABLED:'true',PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'true',PROMPTOS_APPLE_WORKSPACE_ADMISSION_ENABLED:'true',PROMPTOS_APPLE_PROVIDER:{fetch:async req=>{calls.push(req);return reply();}}};
 return {env,calls};
}
test('fixed private admission endpoint with only the server-held credential',async()=>{
 const f=fixture();assert.equal(await readAppleWorkspaceAdmission(token,f.env),'admitted');
 assert.equal(f.calls.length,1);const r=f.calls[0];assert.equal(r.url,'https://promptos-provider.internal/prompts/admit');assert.equal(r.method,'POST');assert.equal(r.redirect,'manual');assert.equal(r.headers.get('authorization'),'Bearer '+token);assert.equal(r.headers.get('cookie'),null);
});
test('flags and invalid session fail closed without binding access',async()=>{
 const f=fixture();
 for(const flag of ['PROMPTOS_APPLE_BROWSER_ENABLED','PROMPTOS_APPLE_ENTITLEMENTS_ENABLED','PROMPTOS_APPLE_WORKSPACE_ADMISSION_ENABLED'])assert.equal(await readAppleWorkspaceAdmission(token,{...f.env,[flag]:'false'}),'disabled');
 assert.equal(await readAppleWorkspaceAdmission('invalid',f.env),'signed-out');
 assert.equal(await readAppleWorkspaceAdmission(token,{...f.env,PROMPTOS_APPLE_PROVIDER:null}),'unavailable');assert.equal(f.calls.length,0);
});
test('malformed, oversized, redirect and outage responses never authorize',async()=>{
 for(const reply of [()=>new Response('not json'),()=>new Response('x'.repeat(1025)),()=>new Response(null,{status:302,headers:{location:'https://untrusted.invalid'}}),()=>new Response(null,{status:503}),()=>{throw Error('fixture outage');}]){
  const f=fixture(reply);assert.equal(await readAppleWorkspaceAdmission(token,f.env),'unavailable');
 }
});
