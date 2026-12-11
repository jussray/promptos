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

// Execute the actual account transition functions with isolated browser fixtures.
const authSource = readFileSync(new URL('../parts/auth.js', import.meta.url), 'utf8');
const transitionSource = authSource.slice(authSource.indexOf('  // The beginner draft is browser-session-only'), authSource.indexOf('  // BEGIN TESTABLE GOOGLE SDK LOADER'));
for (const [kind, shouldClear] of [['logout',true],['account switch',true],['same-account refresh',false]]) {
  test('beginner draft isolation: ' + kind, () => {
    const elements = {'#guestPromptContext':{value:'synthetic draft'},'#guestPromptOutput':{textContent:'synthetic result'},'#guestPromptTemplate':{value:'3'}};
    const session = {user:{id:'old'},startedAs:'guest'};
    const win = {dispatchEvent(){}};
    const bind = new Function('window','SESSION','qs','decodeJwt','googleLoader','showWelcome','showOnboarding','renderGuestChip','logEvent','refreshWorkspace','CustomEvent',
      "var accessGeneration=0,currentAccess='free',verifiedIdToken='old';\n"+transitionSource+"\nreturn {signOut,callback:window.__promptosGsiCallback};");
    const transitions = bind(win,session,key=>elements[key]??null,subject=>({sub:subject}),{clearPending(){}},()=>{},()=>{},()=>{},()=>{},()=>{},function(){});
    if(kind==='logout') transitions.signOut();
    else transitions.callback({credential:kind==='account switch'?'new':'old'});
    assert.equal(elements['#guestPromptContext'].value,shouldClear?'':'synthetic draft');
    assert.equal(elements['#guestPromptOutput'].textContent,shouldClear?'':'synthetic result');
    assert.equal(elements['#guestPromptTemplate'].value,shouldClear?'0':'3');
  });
}
