import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

function verifyGoogleLoader(source) {
  function fixture(hostname = 'promptos.example') {
    const elements = new Map();
    let inserted = 0, prompts = 0, initialized = 0;
    const window = { addEventListener() {}, dispatchEvent() {} };
    const document = {
      readyState: 'loading',
      addEventListener() {},
      querySelector() { return null; },
      getElementById(id) { return elements.get(id) || null; },
      createElement() { return { remove() { elements.delete(this.id); } }; },
      head: { appendChild(el) { inserted++; elements.set(el.id, el); } }
    };
    const google = { accounts: { id: {
      initialize() { initialized++; },
      prompt() { prompts++; }
    } } };
    new Function('window', 'document', 'location', 'google', 'console', 'setTimeout', source)(
      window, document, { hostname }, google, { error() {}, warn() {}, info() {} }, fn => fn()
    );
    return {
      auth: window.PromptOSAuth,
      script: () => elements.get('gis-sdk'),
      loaded() { window.google = google; elements.get('gis-sdk').onload(); },
      counts: () => ({ inserted, prompts, initialized })
    };
  }
  const results = [];
  function check(name, fn) {
    try { fn(); results.push({ name, passed: true }); }
    catch (e) { results.push({ name, passed: false, error: e.message }); }
  }
  function assert(ok, message) { if (!ok) throw new Error(message); }
  check('first request starts the SDK and preserves request while loading', () => {
    const h = fixture();
    assert(h.auth.signIn() === true, 'request not accepted');
    assert(h.counts().inserted === 1, 'SDK not inserted');
    assert(h.auth.signIn() === true, 'second click not accepted');
    assert(h.counts().inserted === 1, 'duplicate script');
    h.loaded();
    assert(h.counts().initialized === 1 && h.counts().prompts === 1, 'pending prompt not delivered once');
  });
  check('failed SDK can be retried without reload', () => {
    const h = fixture();
    h.auth.signIn();
    assert(h.script(), 'SDK not inserted');
    h.script().onerror();
    assert(!h.script(), 'failed SDK still blocks retries');
    assert(h.auth.signIn() === true, 'retry not accepted');
    h.loaded();
    assert(h.counts().inserted === 2 && h.counts().prompts === 1, 'retry did not deliver prompt');
  });
  check('local environment stays disabled without a provider', () => {
    const h = fixture('localhost');
    assert(h.auth.signIn() === false && h.counts().inserted === 0, 'local SDK should not load');
  });
  check('ready provider initializes once and accepts later requests', () => {
    const h = fixture();
    h.auth.signIn();
    assert(h.script(), 'SDK not inserted');
    h.loaded();
    assert(h.auth.signIn() === true, 'ready sign-in not accepted');
    assert(h.counts().initialized === 1 && h.counts().prompts === 2, 'provider reinitialized or prompt lost');
    assert(h.auth.serverAuthenticated === false, 'browser identity must not claim server auth');
  });
  return results;
}

for (const result of verifyGoogleLoader(readFileSync(new URL('../parts/auth.js', import.meta.url), 'utf8'))) {
  test(result.name, () => assert.equal(result.passed, true, result.error));
}
