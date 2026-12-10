import test from 'node:test';
import assert from 'node:assert/strict';
import { readRuntimeProofJson, verifyTeaserIntelligence } from './teaser-intelligence-proof.mjs';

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

test('runtime proof reports a missing provider as an HTTP failure without parsing HTML', async () => {
  let parsed = false;
  const response = { status: () => 404, headers: () => ({ 'content-type': 'text/html' }), json: async () => {
    parsed = true;
    throw new Error('private response body');
  } };
  await assert.rejects(readRuntimeProofJson(response, 'runtime identity'), { message: 'runtime identity returned HTTP 404' });
  assert.equal(parsed, false);
});
test('runtime proof rejects non-JSON, invalid JSON, and non-object receipts without printing bodies', async () => {
  for (const [type, json, message] of [
    ['text/html', async () => {}, 'Expected a JSON response'],
    ['application/json', async () => { throw new Error('private provider body'); }, 'Invalid JSON response'],
    ['application/json', async () => [], 'Expected a JSON object'],
  ]) {
    const res = { status: () => 200, headers: () => ({ 'content-type': type }), json };
    await assert.rejects(readRuntimeProofJson(res, 'runtime proof'), { message: 'runtime proof: ' + message });
  }
  const body = { service: 'promptos' };
  const response = { status: () => 200, headers: () => ({ 'content-type': 'application/json; charset=utf-8' }), json: async () => body };
  assert.deepEqual(await readRuntimeProofJson(response, 'runtime proof'), body);
});
