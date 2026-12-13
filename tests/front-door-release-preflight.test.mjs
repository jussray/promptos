import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { preflight } from '../scripts/front-door-release-preflight.mjs';

const config = JSON.parse(readFileSync(new URL('../wrangler.front-door.jsonc', import.meta.url)));
const expected = 'a'.repeat(40);
const args = { expected, head: expected, remoteMain: expected, ref: 'refs/heads/main', config };
test('receipt binds the expected Worker and exact main without claiming rollout', () => {
  assert.deepEqual(preflight(args), { state: 'PREPARED_ONLY', sourceCommit: expected,
    worker: 'promptos-public-front-door', routes: ['promptos.jussco.company/*', 'www.promptos.jussco.company/*'],
    environment: 'build-dry-run', productionDeployed: false });
});
test('rejects stale, missing, moved, and non-main source', () => {
  for (const diff of [{ expected: '' }, { remoteMain: 'b'.repeat(40) },
    { head: 'b'.repeat(40) }, { ref: 'refs/heads/review' }]) {
    assert.throws(() => preflight({ ...args, ...diff }), /exact current main/);
  }
});
test('rejects the private provider Worker, FCR route, or additional deploy config', () => {
  for (const diff of [{ name: 'promptos-provider' }, { main: 'cloudflare-worker/worker.mjs' },
    { routes: [{ pattern: 'promptos.foundercontrolroom.org/*', zone_name: 'foundercontrolroom.org' }] },
    { routes: [...config.routes, ...config.routes] }, { preview_urls: true }, { workers_dev: true }, { env: { production: {} } }]) {
    assert.throws(() => preflight({ ...args, config: { ...config, ...diff } }), /standalone scope/);
  }
});
