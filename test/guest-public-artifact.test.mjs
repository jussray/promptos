import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderGuestPreview} from '../scripts/guest-preview-artifact.mjs';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const html=renderGuestPreview(source);
test('guest artifact contains exactly five canonical beginner templates',()=>{
  assert.equal((html.match(/<details>/g)||[]).length,5);
  assert.equal((html.match(/<option value="[0-4]"/g)||[]).length,5);
  const sourceNames=[...source.matchAll(/<details><summary>([^<]+)<\/summary>/g)].slice(0,5).map(m=>m[1]);
  const names=[...html.matchAll(/<details><summary>([^<]+)<\/summary>/g)].map(m=>m[1]);
  assert.deepEqual(names,sourceNames);
});
test('guest artifact contains no advanced runtime, external script, checkout, import or private library',()=>{
  assert.doesNotMatch(html,/\b(?:appShell|saveCustom|importBtn|billingCheckout|promptos-billing-api|PROMPTS|catalog-runtime|parts\/app\.js)\b/);
  assert.doesNotMatch(html,/<script\s+[^>]*src\s*=/i);
  assert.doesNotMatch(html,/localStorage|sessionStorage|indexedDB|fetch\(/);
  assert.match(html,/Subscription access is not available in this preview/);
  assert.match(html,/\$1 for the first month, followed by the monthly rate shown before checkout/);
  assert.match(html,/<textarea[^>]*maxlength="1000"/);
});
test('template extraction refuses missing or extra rows and unexpected markup',()=>{
  assert.throws(()=>renderGuestPreview(source.replace('<details><summary>Understand a topic</summary>','<details><summary>')));
  assert.throws(()=>renderGuestPreview(source.replace('<details><summary>Understand a topic</summary>','<details><summary><img src=x>Understand a topic</summary>')));
  assert.throws(()=>renderGuestPreview(source.replace('<h2>Beginner library</h2>','<h2>Beginner library</h2><details><summary>Extra</summary><p>Extra</p></details>')));
});
