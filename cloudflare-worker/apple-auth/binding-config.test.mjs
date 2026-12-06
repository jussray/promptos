import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const config=()=>JSON.parse(readFileSync(new URL('../../wrangler.apple-auth.candidate.jsonc',import.meta.url),'utf8'));
test('private Apple verifier matches the JussPay candidate service target',()=>{
 const c=config();
 assert.equal(c.name,'promptos-apple-verifier-sandbox');
 assert.equal(c.main,'cloudflare-worker/apple-auth/durable-runtime.mjs');
 assert.equal(c.workers_dev,false);
 assert.equal(c.preview_urls,false);
 assert.deepEqual(c.routes,[]);
 assert.deepEqual(c.observability,{enabled:false});
});
test('identity activation remains disabled and storage belongs to isolated candidate',()=>{
 const c=config();
 assert.deepEqual(c.vars,{PROMPTOS_APPLE_SESSION_VERIFY_ENABLED:'false',PROMPTOS_APPLE_SESSION_ISSUE_ENABLED:'false'});
 assert.deepEqual(c.durable_objects.bindings,[{name:'APPLE_AUTH_STATE',class_name:'PromptOSAppleAuthState'}]);
 assert.deepEqual(c.migrations,[{tag:'apple-auth-v1',new_sqlite_classes:['PromptOSAppleAuthState']}]);
});

test('front door is isolated, disabled and targets the same private state namespace',()=>{
 const front=JSON.parse(readFileSync(new URL('../../wrangler.apple-front-door.candidate.jsonc',import.meta.url),'utf8'));
 assert.equal(front.workers_dev,false);
 assert.equal(front.preview_urls,false);
 assert.deepEqual(front.routes,[]);
 assert.deepEqual(front.vars,{PROMPTOS_APPLE_BROWSER_ENABLED:'false',PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'false',PROMPTOS_APPLE_WORKSPACE_ADMISSION_ENABLED:'false'});
 assert.deepEqual(front.services,[{binding:'PROMPTOS_APPLE_JUSSPAY',service:'jusspay-promptos-apple-candidate'},{binding:'PROMPTOS_APPLE_PROVIDER',service:'promptos-apple-admission-sandbox'}]);
 assert.deepEqual(front.observability,{enabled:false});
 assert.deepEqual(front.durable_objects.bindings,[{name:'APPLE_AUTH_STATE',class_name:'PromptOSAppleAuthState',script_name:config().name}]);
 assert.notEqual(front.name,config().name);
 assert.equal(front.main,'front-door/apple-candidate.mjs');
});

test('Apple admission candidate has only private, inactive identity and JussPay bindings',()=>{
 const c=JSON.parse(readFileSync(new URL('../../wrangler.apple-admission.candidate.jsonc',import.meta.url),'utf8'));
 const front=JSON.parse(readFileSync(new URL('../../wrangler.apple-front-door.candidate.jsonc',import.meta.url),'utf8'));
 assert.equal(c.name,front.services.find(x=>x.binding==='PROMPTOS_APPLE_PROVIDER').service);
 assert.equal(c.main,'cloudflare-worker/apple-auth/admission-provider.mjs');
 assert.equal(c.workers_dev,false);
 assert.equal(c.preview_urls,false);
 assert.deepEqual(c.routes,[]);
 assert.deepEqual(c.observability,{enabled:false});
 assert.deepEqual(c.vars,{PROMPTOS_APPLE_PROVIDER_ADMISSION_ENABLED:'false',PROMPTOS_APPLE_ENTITLEMENTS_ENABLED:'false'});
 assert.deepEqual(c.services,[{binding:'PROMPTOS_APPLE_AUTH',service:config().name},{binding:'PROMPTOS_APPLE_JUSSPAY',service:'jusspay-promptos-apple-candidate'}]);
});
