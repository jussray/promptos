import test from 'node:test';
import assert from 'node:assert/strict';
import { deploymentConfigReceipt } from './prepare-provider-deploy-config.mjs';
const env = {
  PROMPTOS_PUBLIC_URL: 'https://public.example',
  PROMPTOS_PROVIDER_URL: 'https://provider.example/',
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  CLOUDFLARE_API_TOKEN: 'synthetic-fixture',
  PROMPTOS_OPENAI_MODEL: 'fixture-model',
};
test('reports all observed missing prerequisites in one blocked receipt', () => {
  const result = deploymentConfigReceipt({...env, PROMPTOS_PUBLIC_URL:'', PROMPTOS_PROVIDER_URL:'', CLOUDFLARE_API_TOKEN:''});
  assert.equal(result.workStatus,'BLOCKED');
  assert.deepEqual(result.missingPrerequisites,['PROMPTOS_PUBLIC_URL','PROMPTOS_PROVIDER_URL','CLOUDFLARE_API_TOKEN']);
  assert.equal(result.deploymentStatus,'NOT STARTED');
});
test('valid syntax does not claim deployment or provider access', () => {
  const result = deploymentConfigReceipt(env);
  assert.equal(result.workStatus,'PASSED');
  assert.equal(result.deploymentStatus,'NOT STARTED');
  assert.deepEqual(result.missingPrerequisites,[]);
  assert.deepEqual(result.invalidPrerequisites,[]);
});
test('rejects non-origin URLs, credentials, paths and invalid ports', () => {
  for (const value of ['http://example.test','https://example.test/path','https://example.test/a/..','https://example.test/?x=1','https://example.test/#x','https://user:pass@example.test','https://example.test:99999','https://example.test\\foo','https://example.test\n','https://']) {
    const result = deploymentConfigReceipt({...env,PROMPTOS_PROVIDER_URL:value});
    assert.equal(result.workStatus,'BLOCKED',value);
    assert.deepEqual(result.invalidPrerequisites,['PROMPTOS_PROVIDER_URL']);
  }
});
test('rejects malformed credential and model shapes without exposing values', () => {
  const result = deploymentConfigReceipt({...env,CLOUDFLARE_ACCOUNT_ID:'invalid-account',CLOUDFLARE_API_TOKEN:'Bearer synthetic-fixture',PROMPTOS_OPENAI_MODEL:'bad model'});
  assert.deepEqual(result.invalidPrerequisites,['CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','PROMPTOS_OPENAI_MODEL']);
  for(const value of ['invalid-account','synthetic-fixture','bad model']) assert(!JSON.stringify(result).includes(value));
  assert.equal(result.workStatus,'BLOCKED');
});
test('empty input and whitespace remain blocked with no fabricated configuration', () => {
  assert.equal(deploymentConfigReceipt({}).missingPrerequisites.length,5);
  assert.deepEqual(deploymentConfigReceipt({...env,CLOUDFLARE_API_TOKEN:'  '}).missingPrerequisites,['CLOUDFLARE_API_TOKEN']);
});
