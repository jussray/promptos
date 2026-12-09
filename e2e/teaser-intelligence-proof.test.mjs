import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyTeaserIntelligence } from './teaser-intelligence-proof.mjs';

const origin = 'https://provider.example.test';
const operator = 'synthetic-operator';
const sample = { prompt_id: 'jp-001', variant: 'original', event_type: 'test', samples: 5, average_rating: 4, successes: 3 };
const body = (rows = []) => ({ schema: 'promptos/teaser-intelligence@v1', source: 'jpromptos', window_days: 30, minimum_cell_size: 5, evidence: 'self-reported and client events; not verified executions', authority: 'none', rows });
function client({ publicStatus = 401, privateStatus = 200, payload = body() } = {}) {
  const calls = [];
  return { calls, async get(url, options) {
    calls.push({ url, options });
    const authorized = !!options.headers?.Authorization;
    return { status: () => authorized ? privateStatus : publicStatus, json: async () => payload };
  } };
}

test('checks public denial then authenticated read with redirects disabled; no row payload in receipt', async () => {
  const request = client({ payload: body([sample]) });
  const receipt = await verifyTeaserIntelligence(request, origin, operator);
  assert.deepEqual(receipt, { schema: 'promptos/teaser-intelligence@v1', authorization: 'VERIFIED', aggregateRead: 'VERIFIED', ingestion: 'NOT_VERIFIED' });
  assert.equal(request.calls.length, 2);
  assert.equal(request.calls[0].url, `${origin}/intelligence/teaser`);
  assert.equal(request.calls[0].options.headers?.Authorization, undefined);
  assert.equal(request.calls[1].options.headers.Authorization, `Bearer ${operator}`);
  assert.ok(request.calls.every(c => c.options.maxRedirects === 0));
  assert.ok(!JSON.stringify(receipt).includes(operator));
  assert.ok(!JSON.stringify(receipt).includes('jp-001'));
});
test('empty aggregates prove read availability, not event ingestion', async () => {
  const r = await verifyTeaserIntelligence(client(), origin, operator);
  assert.equal(r.aggregateRead, 'VERIFIED');
  assert.equal(r.ingestion, 'NOT_VERIFIED');
});
test('rejects publicly readable analytics and never sends credentials afterward', async () => {
  const request = client({ publicStatus: 200 });
  await assert.rejects(verifyTeaserIntelligence(request, origin, operator), /public denial/);
  assert.equal(request.calls.length, 1);
});
test('rejects missing database, authorization errors and redirects', async () => {
  for (const privateStatus of [503, 401, 302]) {
    await assert.rejects(verifyTeaserIntelligence(client({ privateStatus }), origin, operator), /authenticated read/);
  }
});
test('rejects raw fields, small cells, malformed values and authority drift', async () => {
  for (const payload of [body([{ ...sample, event_id: 'private-id' }]), body([{ ...sample, samples: 4 }]), body([{ ...sample, average_rating: 6 }]), body([{ ...sample, successes: 6 }]), { ...body(), authority: 'execute' }, { ...body(), raw_prompt: 'private' }]) {
    await assert.rejects(verifyTeaserIntelligence(client({ payload }), origin, operator), /aggregate contract/);
  }
});
test('sanitizes transport errors without including private request details', async () => {
  for (const failAt of [1, 2]) {
    let n = 0;
    const request = { async get() {
      if (++n === failAt) throw new Error('private transport detail synthetic-operator');
      return { status: () => 401 };
    } };
    await assert.rejects(verifyTeaserIntelligence(request, origin, operator), error => error.message === 'Teaser intelligence transport failed');
  }
});

test('runtime proof rejects HTTP failures without parsing or exposing the body', async () => {
  const { readProviderProofResponse } = await import('./teaser-intelligence-proof.mjs');
  for (const status of [302, 401, 403, 404, 503]) {
    let parsed = false;
    const response = { status: () => status, json: async () => { parsed = true; throw Error('synthetic-private-body'); } };
    await assert.rejects(readProviderProofResponse(response, 'runtime identity'), { message: `runtime identity returned HTTP ${status}` });
    assert.equal(parsed, false);
  }
});
test('runtime proof rejects malformed JSON and invalid object shapes without raw content', async () => {
  const { readProviderProofResponse } = await import('./teaser-intelligence-proof.mjs');
  for (const json of [async () => { throw Error('synthetic-private-body'); }, async () => null, async () => [], async () => 'private-body']) {
    await assert.rejects(readProviderProofResponse({ status: () => 200, json }, 'runtime proof'), { message: 'runtime proof returned invalid JSON object' });
  }
  const payload = { service: 'promptos' };
  assert.deepEqual(await readProviderProofResponse({ status: () => 200, json: async () => payload }, 'runtime proof'), payload);
});
test('runtime identity rejects missing, absent and unknown provider readiness', async () => {
  const { isRuntimeProviderReady } = await import('./teaser-intelligence-proof.mjs');
  for (const providers of [undefined, {}, { openai: {} }, { openai: { state: 'ABSENT' } }, { openai: { state: 'UNKNOWN' } }]) {
    assert.equal(isRuntimeProviderReady({ providers }, 'openai'), false);
  }
  assert.equal(isRuntimeProviderReady({ providers: { openai: { state: 'INTEGRATED' } } }, 'openai'), true);
  assert.equal(isRuntimeProviderReady({ providers: { openai: { state: 'VERIFIED' } } }, 'openai'), true);
});

test('runtime identity rejects authority drift and unexpected fields', async () => {
  const { validateRuntimeIdentity } = await import('./teaser-intelligence-proof.mjs');
  const sha = 'a'.repeat(40);
  const payload = { service: 'promptos', release_sha: sha, providers: { openai: { state: 'INTEGRATED', model: 'fixture' } }, authority: 'none' };
  assert.doesNotThrow(() => validateRuntimeIdentity(payload, sha, 'openai'));
  for (const invalid of [{ ...payload, authority: 'execute' }, { ...payload, private_body: 'synthetic' }, { ...payload, release_sha: 'b'.repeat(40) }]) {
    assert.throws(() => validateRuntimeIdentity(invalid, sha, 'openai'), /runtime identity/);
  }
});
test('runtime proof accepts only the exact provenance contract', async () => {
  const { validateRuntimeProof } = await import('./teaser-intelligence-proof.mjs');
  const sha = 'a'.repeat(40);
  const payload = { service: 'promptos', release_sha: sha, provider: 'openai', model: 'fixture', response_id: 'resp_fixture', evidence_ref: 'provider:openai:resp_fixture', provider_state: 'VERIFIED', authority: 'none' };
  assert.doesNotThrow(() => validateRuntimeProof(payload, sha, 'openai'));
  for (const invalid of [{ ...payload, authority: 'execute' }, { ...payload, raw_output: 'synthetic' }, { ...payload, response_id: 123, evidence_ref: 'provider:openai:123' }, { ...payload, model: '' }, { ...payload, evidence_ref: 'provider:openai:other' }, { ...payload, provider_state: 'INTEGRATED' }]) {
    assert.throws(() => validateRuntimeProof(invalid, sha, 'openai'), /runtime proof/);
  }
});

test('runtime success receipt is not written until browser evidence exists', async () => {
  const { recordRuntimeProof } = await import('./teaser-intelligence-proof.mjs');
  const { mkdtemp, readFile, writeFile, access, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = await mkdtemp(join(tmpdir(), 'promptos-proof-test-'));
  const receiptPath = join(directory, 'runtime-proof.json');
  const receipt = { providerState: 'VERIFIED' };
  try {
    await assert.rejects(recordRuntimeProof({ screenshot: async () => { throw Error('synthetic screenshot failure'); } }, directory, receipt), /screenshot failure/);
    await assert.rejects(access(receiptPath), { code: 'ENOENT' });
    await assert.rejects(recordRuntimeProof({ screenshot: async ({ path }) => writeFile(path, '') }, directory, receipt), /browser evidence/);
    await assert.rejects(access(receiptPath), { code: 'ENOENT' });
    await recordRuntimeProof({ screenshot: async ({ path }) => {
      await assert.rejects(access(receiptPath), { code: 'ENOENT' });
      await writeFile(path, 'synthetic image bytes');
    } }, directory, receipt);
    assert.deepEqual(JSON.parse(await readFile(receiptPath, 'utf8')), receipt);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('runtime witness sanitizes rejected requests before parsing a response', async () => {
  const { requestProviderProof } = await import('./teaser-intelligence-proof.mjs');
  for (const label of ['runtime identity', 'runtime proof']) {
    await assert.rejects(requestProviderProof(async () => { throw new Error('synthetic confidential request metadata'); }, label), { message: `${label} transport failed` });
    await assert.rejects(requestProviderProof(async () => ({ status: () => 404 }), label), { message: `${label} returned HTTP 404` });
  }
  const payload = { service: 'promptos' };
  assert.deepEqual(await requestProviderProof(async () => ({ status: () => 200, json: async () => payload }), 'runtime identity'), payload);
});
