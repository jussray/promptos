import test from 'node:test';
import assert from 'node:assert/strict';
import { readJsonWithRetry } from '../scripts/verify-main-provider-protection.mjs';

function response(status, body = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return body; },
  };
}

test('retries transient GitHub authority readback failures and returns the later success', async () => {
  const seen = [];
  const fetchImpl = async () => {
    const next = [response(502), response(429), response(200, { id: 24468169 })][seen.length];
    seen.push(next.status);
    return next;
  };
  const sleeps = [];
  const result = await readJsonWithRetry('/rulesets/24468169', {
    fetchImpl,
    sleep: async (ms) => sleeps.push(ms),
    maxAttempts: 3,
  });
  assert.deepEqual(result, { id: 24468169 });
  assert.deepEqual(seen, [502, 429, 200]);
  assert.equal(sleeps.length, 2);
});

test('does not retry non-transient authority failures', async () => {
  let calls = 0;
  await assert.rejects(
    readJsonWithRetry('/rulesets/1', {
      fetchImpl: async () => { calls += 1; return response(401); },
      sleep: async () => {},
      maxAttempts: 3,
    }),
    /HTTP 401/
  );
  assert.equal(calls, 1);
});

test('fails closed after bounded transient retries are exhausted', async () => {
  let calls = 0;
  await assert.rejects(
    readJsonWithRetry('/rulesets/1', {
      fetchImpl: async () => { calls += 1; return response(503); },
      sleep: async () => {},
      maxAttempts: 3,
    }),
    /HTTP 503 after 3 attempts/
  );
  assert.equal(calls, 3);
});
