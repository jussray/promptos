import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

async function verifyGoogleLoader(source) {
  function fixture(hostname = 'promptos.example') {
    const elements = new Map();
    const shell = { inert: true, style: { display: 'none' } };
    let inserted = 0, prompts = 0, initialized = 0, entitlement = 'free';
    const window = { addEventListener() {}, dispatchEvent() {}, PromptOSBilling: { accessStatus: async () => {
      if (entitlement === 'outage') throw Error('synthetic outage');
      return entitlement;
    } } };
    const document = {
      readyState: 'loading',
      body: { style: {}, classList: { add() {}, remove() {} } },
      addEventListener() {},
      querySelector(selector) { return selector === '#appShell' ? shell : null; },
      getElementById(id) { return elements.get(id) || null; },
      createElement() { return { remove() { elements.delete(this.id); } }; },
      head: { appendChild(el) { inserted++; elements.set(el.id, el); } }
    };
    const google = { accounts: { id: {
      initialize() { initialized++; },
      prompt() { prompts++; },
      disableAutoSelect() {}
    } } };
    function decodeFixtureBase64(input) {
      if (input !== 'eyJzdWIiOiJmaXh0dXJlIn0') throw Error('unexpected synthetic fixture');
      return '{"sub":"fixture"}';
    }
    new Function('window', 'document', 'location', 'google', 'console', 'setTimeout', 'setInterval', 'CustomEvent', 'atob', source)(
      window, document, { hostname }, google, { error() {}, warn() {}, info() {} }, () => {}, () => {}, function () {}, decodeFixtureBase64
    );
    return {
      auth: window.PromptOSAuth,
      shell,
      script: () => elements.get('gis-sdk'),
      loaded() { window.google = google; elements.get('gis-sdk').onload(); },
      counts: () => ({ inserted, prompts, initialized }),
      async callback(access) {
        entitlement = access;
        window.__promptosGsiCallback({ credential: 'synthetic.eyJzdWIiOiJmaXh0dXJlIn0.synthetic' });
        await Promise.resolve();
        await Promise.resolve();
      }
    };
  }
  const results = [];
  async function check(name, fn) {
    try { await fn(); results.push({ name, passed: true }); }
    catch (e) { results.push({ name, passed: false, error: e.message }); }
  }
  function assert(ok, message) { if (!ok) throw new Error(message); }
  await check('initial and repeated clicks queue exactly one request', () => {
    const h = fixture();
    assert(h.auth.signIn() === true, 'request not accepted');
    assert(h.counts().inserted === 1, 'SDK not inserted');
    assert(h.auth.signIn() === true, 'second request not accepted');
    assert(h.counts().inserted === 1, 'duplicate script');
    h.loaded();
    assert(h.counts().initialized === 1 && h.counts().prompts === 1, 'pending prompt not delivered once');
  });
  await check('failed SDK can be retried without reload', () => {
    const h = fixture();
    h.auth.signIn();
    assert(h.script(), 'SDK not inserted');
    h.script().onerror();
    assert(!h.script(), 'failed SDK blocks retry');
    assert(h.auth.signIn() === true, 'retry not accepted');
    h.loaded();
    assert(h.counts().inserted === 2 && h.counts().prompts === 1, 'retry did not deliver prompt');
  });
  await check('local environment stays disabled without provider', () => {
    const h = fixture('localhost');
    assert(h.auth.signIn() === false && h.counts().inserted === 0, 'local SDK should not load');
  });
  await check('provider initialized once for returning requests', () => {
    const h = fixture();
    h.auth.signIn();
    h.loaded();
    assert(h.auth.signIn() === true, 'ready request not accepted');
    assert(h.counts().initialized === 1 && h.counts().prompts === 2, 'reinitialization or lost prompt');
  });
  await check('requesting sign-in never unlocks paid workspace', () => {
    const h = fixture();
    h.auth.signIn();
    h.loaded();
    assert(h.shell.inert && h.shell.style.display === 'none', 'workspace exposed by requesting sign-in');
    assert(h.auth.getIdToken() === null, 'request fabricated a token');
  });
  await check('free and unavailable provider decisions keep workspace locked', async () => {
    const h = fixture();
    await h.callback('free');
    assert(h.shell.inert && h.shell.style.display === 'none', 'free identity unlocked paid workspace');
    await h.callback('outage');
    assert(h.shell.inert && h.shell.style.display === 'none', 'provider outage unlocked paid workspace');
  });
  await check('synthetic paid decision unlocks and sign-out relocks workspace', async () => {
    const h = fixture();
    await h.callback('paid');
    assert(!h.shell.inert && h.shell.style.display === '', 'paid decision did not unlock');
    h.auth.signOut();
    assert(h.shell.inert && h.shell.style.display === 'none' && h.auth.getIdToken() === null, 'sign-out failed to relock');
  });
  return results;
}

for (const result of await verifyGoogleLoader(readFileSync(new URL('../parts/auth.js', import.meta.url), 'utf8'))) {
  test(result.name, () => assert.equal(result.passed, true, result.error));
}
