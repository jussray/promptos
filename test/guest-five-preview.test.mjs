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
test('verified free account can compile a beginner prompt but has no personal library or import controls', () => {
  assert.match(preview,/id="guestPromptCompile"/);
  assert.match(preview,/id="guestPromptOutput"/);
  assert.doesNotMatch(preview,/id="(?:saveBuilder|saveCustom|importBtn)"/);
  assert.match(auth,/function compileGuestPrompt\(/);
  assert.match(auth,/guestPromptOutput/);
  assert.match(auth,/\.textContent = /);
});
test('free library and paid workspace both require server-confirmed access', () => {
  assert.match(auth,/beginnerLibrary'\)\) qs\('#beginnerLibrary'\)\.hidden = access !== 'free' \|\| !verifiedIdToken/);
  assert.match(auth,/if \(currentAccess !== 'paid' \|\| !verifiedIdToken\) return;/);
  assert.match(html,/id="appShell"[^>]*inert/);
});

const onboarding = auth.slice(auth.indexOf('  function showOnboarding(access)'), auth.indexOf('  function showWorkspace()'));
const compiler = auth.slice(auth.indexOf('  function compileGuestPrompt(event)'), auth.indexOf('  function boot()'));
for (const [name,access,token,allowed] of [
  ['signed out',null,null,false],
  ['unverified callback',null,'synthetic',false],
  ['free without token','free',null,false],
  ['verified free','free','synthetic',true],
  ['paid','paid','synthetic',false],
  ['provider outage',null,'synthetic',false],
]) test('beginner account gate: '+name,()=>{
  const elements={'#beginnerLibrary':{hidden:true},'#guestPromptTemplate':{value:'0'},
    '#guestPromptContext':{value:'synthetic topic'},'#guestPromptOutput':{textContent:''}};
  const fixture={qs:s=>elements[s]??null,lockWorkspace(){},window:{},
    verifiedIdToken:token,currentAccess:access,event:{preventDefault(){}}};
  runInNewContext(onboarding+'\n'+compiler+'\nshowOnboarding(currentAccess); compileGuestPrompt(event);',fixture);
  assert.equal(elements['#beginnerLibrary'].hidden,!allowed);
  assert.equal(elements['#guestPromptOutput'].textContent.includes('Context:\nsynthetic topic'),allowed);
});
