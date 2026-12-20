import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../front-door/worker.mjs';

const canonical = 'https://promptos.jussco.company';
const alias = 'https://www.promptos.jussco.company';
const request = (origin, path, method = 'GET') =>
  worker.fetch(new Request(origin + path, { method }));

test('only explicit discovery routes are public and read-only', async () => {
  const read = async path => {
    const response = await request(canonical, path);
    assert.equal(response.status, 200);
    return response.text();
  };
  const robots = await read('/robots.txt');
  for (const bot of ['GPTBot', 'CCBot', 'ClaudeBot', 'Google-Extended']) {
    assert.ok(robots.includes('User-agent: ' + bot + '\nDisallow: /'));
  }
  assert.deepEqual(
    [...(await read('/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => x[1]),
    [canonical + '/']
  );
  assert.ok((await read('/llms.txt')).includes('not an attestation'));
  const head = await request(canonical, '/llms.txt', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await request(canonical, '/llms.txt', 'POST')).status, 404);
  assert.equal((await request('https://example.invalid', '/llms.txt')).status, 404);
  for (const origin of [canonical, alias]) {
    assert.equal((await request(origin, '/discovery/project.json')).status, 404);
  }
});

test('legacy discovery URLs redirect only public reads to canonical discovery', async () => {
  for (const path of ['/robots.txt', '/sitemap.xml', '/llms.txt']) {
    for (const method of ['GET', 'HEAD']) {
      const response = await request(alias, path, method);
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), canonical + path);
    }
    assert.equal((await request(alias, path, 'POST')).status, 404);
  }
});
