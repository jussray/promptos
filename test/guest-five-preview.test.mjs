import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const auth = readFileSync(new URL('../parts/auth.js',import.meta.url),'utf8');
const preview = html.match(/<section id="beginnerLibrary"[\s\S]*?<\/section>/)?.[0] || '';
test('guest preview has exactly five fixed beginner templates', () => {
  assert.equal((preview.match(/<details>/g)||[]).length,5);
  assert.equal((preview.match(/<option value="[0-4]"/g)||[]).length,5);
});
test('guest can compile a beginner prompt but has no personal library or import controls in preview', () => {
  assert.match(preview,/id="guestPromptCompile"/);
  assert.match(preview,/id="guestPromptOutput"/);
  assert.doesNotMatch(preview,/id="(?:saveBuilder|saveCustom|importBtn)"/);
  assert.match(auth,/function compileGuestPrompt\(/);
  assert.match(auth,/guestPromptOutput/);
  assert.match(auth,/\.textContent = /);
});
test('preview is available without sign-in but full workspace stays server gated', () => {
  assert.match(auth,/beginnerLibrary'\)\) qs\('#beginnerLibrary'\)\.hidden = access === 'paid'/);
  assert.match(auth,/if \(currentAccess !== 'paid' \|\| !verifiedIdToken\) return;/);
  assert.match(html,/id="appShell"[^>]*inert/);
});

test('welcome exposes distinct guest and account controls without starting Google or unlocking the workspace', () => {
  const welcome = html.match(/<main id="welcomeScreen"[\s\S]*?<\/main>/)?.[0] || '';
  assert.match(welcome, /<button[^>]+data-start-onboarding/);
  assert.match(welcome, /<button[^>]+data-open-account/);
  assert.match(html, /<button[^>]+data-google-signin[^>]*>Continue with Google<\/button>/);
  const code = auth.match(/document\.addEventListener\('click', function \(e\) \{[\s\S]*?\n  \}\);/)?.[0];
  assert.ok(code, 'delegated welcome handler exists');
  for (const [selector, expected] of [
    ['[data-start-onboarding]', ['onboarding:null', '#beginnerLibraryTitle']],
    ['[data-open-account]', ['onboarding:null', '[data-onboarding-heading]']],
    ['[data-google-signin]', ['google']]
  ]) {
    let onClick;
    const calls = [];
    runInNewContext(code, {
      document: {addEventListener: (_, callback) => { onClick = callback; }},
      currentAccess: null,
      showWorkspace: () => assert.fail('anonymous entry must not unlock workspace'),
      showOnboarding: access => calls.push('onboarding:' + access),
      qs: key => ({focus: () => calls.push(key)}),
      triggerGoogleSignIn: () => calls.push('google')
    });
    onClick({target: {closest: query => query === selector ? {} : null}});
    assert.deepEqual(calls, expected);
  }
});
