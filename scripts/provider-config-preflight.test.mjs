import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationReceipt } from './provider-config-preflight.mjs';

const valid = {
  EXPECTED_HEAD_SHA: 'a'.repeat(40),
  PROMPTOS_PUBLIC_URL: 'https://public.example.test',
  PROMPTOS_PROVIDER_URL: 'https://provider.example.test',
  PROMPTOS_OPENAI_MODEL: 'approved-model',
  CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32),
  CLOUDFLARE_API_TOKEN: 'synthetic-cloudflare-token',
  PROMPTOS_AI_OPERATOR_KEY: 'synthetic-operator-key',
  OPENAI_API_KEY: 'synthetic-provider-key',
};

test('complete configuration is not deployment or live proof', () => {
  const r = configurationReceipt(valid);
  assert.equal(r.status, 'CONFIG_PRESENT');
  assert.equal(r.expectedSha, valid.EXPECTED_HEAD_SHA);
  assert.equal(r.runtimeProof, 'NOT_RUN');
  assert.equal(r.productionMutation, false);
  assert.equal(r.authority, 'none');
});
test('reports all absent prerequisites by name', () => {
  const r = configurationReceipt({});
  assert.equal(r.status, 'BLOCKED');
  assert.deepEqual(r.missing, ['PROMPTOS_PUBLIC_URL', 'PROMPTOS_PROVIDER_URL', 'PROMPTOS_OPENAI_MODEL', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'PROMPTOS_AI_OPERATOR_KEY', 'EXPECTED_HEAD_SHA']);
});
test('rejects malformed URLs, model, account, token and SHA', () => {
  const r = configurationReceipt({ ...valid, PROMPTOS_PUBLIC_URL: 'http://public.example.test', PROMPTOS_PROVIDER_URL: 'https://provider.example.test/path', PROMPTOS_OPENAI_MODEL: 'invalid model', CLOUDFLARE_ACCOUNT_ID: 'bad', CLOUDFLARE_API_TOKEN: 'Bearer example', EXPECTED_HEAD_SHA: 'bad' });
  assert.equal(r.status, 'BLOCKED');
  assert.deepEqual(r.invalid, ['PROMPTOS_PUBLIC_URL', 'PROMPTOS_PROVIDER_URL', 'PROMPTOS_OPENAI_MODEL', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'EXPECTED_HEAD_SHA']);
});
test('an absent OpenAI key may already be installed on the Worker', () => {
  const r = configurationReceipt({ ...valid, OPENAI_API_KEY: '' });
  assert.equal(r.status, 'PROVIDER_KEY_CHECK_REQUIRED');
  assert.deepEqual(r.missing, []);
});
test('receipts do not disclose URLs, credentials, or model values', () => {
  const output = JSON.stringify(configurationReceipt(valid));
  for (const [key, value] of Object.entries(valid)) {
    if (key !== 'EXPECTED_HEAD_SHA') assert.ok(!output.includes(value), key);
  }
});
test('rejects credential-bearing and query-bearing origins', () => {
  const r = configurationReceipt({ ...valid, PROMPTOS_PUBLIC_URL: 'https://user:pass@public.example.test', PROMPTOS_PROVIDER_URL: 'https://provider.example.test?q=private' });
  assert.deepEqual(r.invalid, ['PROMPTOS_PUBLIC_URL', 'PROMPTOS_PROVIDER_URL']);
});

test('reports both missing origins and the Cloudflare token in a single receipt', () => {
  const r = configurationReceipt({ ...valid, PROMPTOS_PUBLIC_URL: '', PROMPTOS_PROVIDER_URL: '', CLOUDFLARE_API_TOKEN: '' });
  assert.equal(r.status, 'BLOCKED');
  assert.deepEqual(r.missing, ['PROMPTOS_PUBLIC_URL', 'PROMPTOS_PROVIDER_URL', 'CLOUDFLARE_API_TOKEN']);
  assert.deepEqual(r.invalid, []);
  assert.equal(r.runtimeProof, 'NOT_RUN');
});

test('rejects origins that URL parsing silently normalizes', () => {
  for (const value of ['https://public.example.test ', 'https://public.example.test\\', 'https://pub\tlic.example.test']) {
    const r = configurationReceipt({ ...valid, PROMPTOS_PUBLIC_URL: value });
    assert.equal(r.status, 'BLOCKED');
    assert.deepEqual(r.invalid, ['PROMPTOS_PUBLIC_URL']);
  }
});
