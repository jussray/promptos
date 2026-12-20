import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ENVIRONMENT, WORKER, verifyEnvironment, verifyIntent, verifyUploadInputs } from '../scripts/front-door-isolated-upload.mjs';
const head = 'a'.repeat(40);
const env = { GITHUB_REPOSITORY: 'jussray/promptos', GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_SHA: head, EXPECTED_HEAD_SHA: head,
  UPLOAD_CONFIRMATION: 'UPLOAD-ISOLATED-VERSION-ONLY', APPROVED_HEAD_SHA: head,
  CF_ACCOUNT: 'b'.repeat(32), CF_TOKEN: 'fixture-token' };
test('upload requires manual canonical exact-head intent and separate environment approval', () => {
  assert.doesNotThrow(() => verifyIntent(env));
  assert.doesNotThrow(() => verifyUploadInputs(env));
  for (const mutation of [{GITHUB_REF:'refs/heads/preview'}, {GITHUB_REPOSITORY:'fork/promptos'},
    {GITHUB_EVENT_NAME:'pull_request'}, {EXPECTED_HEAD_SHA:'bad'}, {GITHUB_SHA:'b'.repeat(40)},
    {UPLOAD_CONFIRMATION:'DEPLOY'}]) assert.throws(() => verifyIntent({...env,...mutation}));
  for (const mutation of [{APPROVED_HEAD_SHA:''}, {APPROVED_HEAD_SHA:'b'.repeat(40)}, {CF_ACCOUNT:'invalid'}, {CF_TOKEN:''}]) {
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
test('workflow is manual and confines writes to version upload on the dedicated Worker', () => {
  const workflow = readFileSync(new URL('../.github/workflows/front-door-isolated-upload.yml',import.meta.url),'utf8');
  const script = readFileSync(new URL('../scripts/front-door-isolated-upload.mjs',import.meta.url),'utf8');
  assert.equal(WORKER,'promptos-standalone-welcome');
  assert.match(workflow,/on:\s+workflow_dispatch:/);
  assert.match(workflow,/needs: preflight\s+[\s\S]*environment: promptos-isolated-version-upload/);
  assert.doesNotMatch(workflow,/pull_request|pull_request_target|wrangler deploy|versions deploy/);
  assert.equal((script.match(/method: 'POST'/g) ?? []).length,1);
  assert.match(script,/request\(api \+ '\/versions', env.CF_TOKEN, \{ method: 'POST', body: form \}\)/);
  assert.doesNotMatch(script,/promptos-public-front-door|\/routes|\/deployments/);
});
