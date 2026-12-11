import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderGuestPreview} from '../scripts/guest-preview-artifact.mjs';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const html=renderGuestPreview(source);
test('guest artifact contains exactly five canonical beginner templates',()=>{
  assert.equal((html.match(/<details>/g)||[]).length,5);
  assert.doesNotMatch(html, /<(?:form|input|textarea|select|button|script)\b|id="guestPromptCompile"/i);
  assert.match(html,/Sign in or create a free account in PromptOS to compile a beginner prompt/);
  assert.match(html,/Account access is not available in this preview/);
  const sourceNames=[...source.matchAll(/<details><summary>([^<]+)<\/summary>/g)].slice(0,5).map(m=>m[1]);
  const names=[...html.matchAll(/<details><summary>([^<]+)<\/summary>/g)].map(m=>m[1]);
  assert.deepEqual(names,sourceNames);
});
test('guest artifact contains no advanced runtime, external script, checkout, import or private library',()=>{
  assert.doesNotMatch(html,/\b(?:appShell|saveCustom|importBtn|billingCheckout|promptos-billing-api|PROMPTS|catalog-runtime|parts\/app\.js)\b/);
  assert.doesNotMatch(html,/<script\s+[^>]*src\s*=/i);
  assert.doesNotMatch(html,/localStorage|sessionStorage|indexedDB|fetch\(/);
  assert.match(html,/Subscription access is not available in this preview/);
});
test('template extraction refuses missing or extra rows and unexpected markup',()=>{
  assert.throws(()=>renderGuestPreview(source.replace('<details><summary>Understand a topic</summary>','<details><summary>')));
  assert.throws(()=>renderGuestPreview(source.replace('<details><summary>Understand a topic</summary>','<details><summary><img src=x>Understand a topic</summary>')));
  assert.throws(()=>renderGuestPreview(source.replace('<h2>Beginner library</h2>','<h2>Beginner library</h2><details><summary>Extra</summary><p>Extra</p></details>')));
});
