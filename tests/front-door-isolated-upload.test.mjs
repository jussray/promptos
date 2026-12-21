import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ENVIRONMENT, WORKER, verifyEnvironment, verifyGithubProtection, verifyIntent, verifyIsolatedWorker, verifyUploadInputs, verifyVersionInventory } from '../scripts/front-door-isolated-upload.mjs';
const head = 'a'.repeat(40);
const env = { GITHUB_REPOSITORY: 'jussray/promptos', GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_SHA: head, EXPECTED_HEAD_SHA: head,
  UPLOAD_CONFIRMATION: 'UPLOAD-ISOLATED-VERSION-ONLY', APPROVED_HEAD_SHA: head,
  CF_ACCOUNT: 'b'.repeat(32), CF_WORKER_ID: 'c'.repeat(32), CF_TOKEN: 'fixture-token' };
test('upload requires manual canonical exact-head intent and separate environment approval', () => {
  assert.doesNotThrow(() => verifyIntent(env));
  assert.doesNotThrow(() => verifyUploadInputs(env));
  for (const mutation of [{GITHUB_REF:'refs/heads/preview'}, {GITHUB_REPOSITORY:'fork/promptos'},
    {GITHUB_EVENT_NAME:'pull_request'}, {EXPECTED_HEAD_SHA:'bad'}, {GITHUB_SHA:'b'.repeat(40)},
    {UPLOAD_CONFIRMATION:'DEPLOY'}]) assert.throws(() => verifyIntent({...env,...mutation}));
  for (const mutation of [{APPROVED_HEAD_SHA:''}, {APPROVED_HEAD_SHA:'b'.repeat(40)}, {CF_ACCOUNT:'invalid'}, {CF_WORKER_ID:'invalid'}, {CF_TOKEN:''}]) {
    assert.throws(() => verifyUploadInputs({...env,...mutation}));
  }
});
test('missing, permissive, or self-approvable GitHub environments fail closed', () => {
  const settings = {name:ENVIRONMENT, can_admins_bypass:false,
    protection_rules:[{type:'required_reviewers',prevent_self_review:true,reviewers:[{}]}],
    deployment_branch_policy:{protected_branches:true,custom_branch_policies:false}};
  assert.doesNotThrow(() => verifyEnvironment(settings,{protected:true}));
  for (const mutation of [{name:'arbitrary'}, {can_admins_bypass:undefined}, {can_admins_bypass:true},
    {protection_rules:[]}, {protection_rules:[{type:'required_reviewers',prevent_self_review:false,reviewers:[{}]}]},
    {deployment_branch_policy:{protected_branches:false}}, {deployment_branch_policy:undefined}]) {
    assert.throws(() => verifyEnvironment({...settings,...mutation},{protected:true}));
  }
  assert.throws(() => verifyEnvironment(settings,{protected:false}));
});

test('the first upload requires a real immutable non-serving Worker, not an existing version', () => {
  const worker = {id:env.CF_WORKER_ID, name:WORKER, deployed_on:null,
    subdomain:{enabled:false,previews_enabled:false}, references:{
      domains:[], workers:[], dispatch_namespace_outbounds:[], durable_objects:[], queues:[]}};
  assert.doesNotThrow(() => verifyIsolatedWorker({success:true,result:worker},env.CF_WORKER_ID));
  for (const patch of [{id:'d'.repeat(32)}, {name:'other-worker'},
    {deployed_on:'2026-12-19T00:00:00Z'}, {deployed_on:undefined},
    {subdomain:{enabled:true,previews_enabled:false}},
    {subdomain:{enabled:false,previews_enabled:true}}, {references:undefined},
    {references:{...worker.references,domains:[{}]}},
    {references:{...worker.references,workers:[{}]}}]) {
    assert.throws(() => verifyIsolatedWorker({success:true,result:{...worker,...patch}},env.CF_WORKER_ID));
  }
  assert.throws(() => verifyIsolatedWorker({success:false,result:worker},env.CF_WORKER_ID));
});
test('Cloudflare empty version inventory is valid; malformed or denied inventories fail closed', () => {
  assert.doesNotThrow(() => verifyVersionInventory({success:true,result:{items:[]}}));
  assert.throws(() => verifyVersionInventory({success:true,result:{items:null}}));
  assert.throws(() => verifyVersionInventory({success:false,result:{items:[]}}));
  assert.throws(() => verifyVersionInventory(null));
});

test('workflow is manual and confines writes to version upload on the dedicated Worker', () => {
  const workflow = readFileSync(new URL('../.github/workflows/front-door-isolated-upload.yml',import.meta.url),'utf8');
  const script = readFileSync(new URL('../scripts/front-door-isolated-upload.mjs',import.meta.url),'utf8');
  assert.equal(WORKER,'promptos-standalone-welcome');
  assert.match(workflow,/on:\s+workflow_dispatch:/);
  assert.match(workflow,/needs: preflight\s+[\s\S]*environment: promptos-isolated-version-upload/);
  assert.doesNotMatch(workflow,/pull_request|pull_request_target|wrangler deploy|versions deploy/);
  assert.equal((script.match(/method: 'POST'/g) ?? []).length,1);
  assert.match(script,/request\(api \+ '\/versions', env.CF_TOKEN, \{ method: 'POST', body: form \}\)/);
  assert.match(workflow,/PROMPTOS_ISOLATED_UPLOAD_WORKER_ID/);
  assert.doesNotMatch(script,/!original\.result\.items\.length/);
  assert.doesNotMatch(script,/promptos-public-front-door|\/routes|\/deployments/);
});

test('preflight distinguishes protected main and isolated review-environment readback failures', async () => {
  const visited = [];
  await assert.rejects(verifyGithubProtection('fixture-token', async (url) => {
    visited.push(url);
    if (url.endsWith('/branches/main')) return {protected:true};
    throw new Error('Provider request denied or failed: HTTP 404');
  }), /GitHub review environment readback failed \(HTTP 404\)/);
  assert.equal(visited.length, 2);
  assert.match(visited[1], /environments\/promptos-isolated-version-upload$/);
  await assert.rejects(verifyGithubProtection('fixture-token', async () => {
    throw new Error('sensitive string from a transport failure');
  }), {message:'GitHub main branch readback failed'});
});

test('isolated upload token is read-only and can read required environment metadata', () => {
  const workflow = readFileSync(new URL('../.github/workflows/front-door-isolated-upload.yml',import.meta.url),'utf8');
  assert.match(workflow,/^permissions:\n  contents: read\n  actions: read$/m);
  assert.doesNotMatch(workflow,/: write\b/);
});
