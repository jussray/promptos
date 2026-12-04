import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTaskUpdate } from './task-continuity.mjs';

const baseline = { id: 'synthetic-task', title: 'Existing task', schedule: 'RRULE:FREQ=DAILY', is_enabled: true, prompt: 'Keep the original duties.' };
const updated = { ...baseline, prompt: baseline.prompt + '\n\nAdd the new lane.' };

test('append and no-op preserve the task', () => {
  assert.deepEqual(evaluateTaskUpdate(baseline, updated), { state: 'preserved', reasons: [], authorizing: false });
  assert.equal(evaluateTaskUpdate(baseline, baseline).state, 'preserved');
});
for (const [field, value] of [['id', 'replacement'], ['title', 'Renamed'], ['schedule', 'RRULE:FREQ=HOURLY'], ['is_enabled', false]]) {
  test(`rejects changed ${field}`, () => {
    assert.deepEqual(evaluateTaskUpdate(baseline, { ...updated, [field]: value }), { state: 'blocked', reasons: [`${field}_changed`], authorizing: false });
  });
}
test('rejects prompt replacement and truncation', () => {
  for (const prompt of ['replacement', 'Keep the original', baseline.prompt + 'unexpected']) {
    assert.deepEqual(evaluateTaskUpdate(baseline, { ...baseline, prompt }), { state: 'blocked', reasons: ['prompt_not_additive'], authorizing: false });
  }
});
test('missing or invalid snapshots fail closed', () => {
  for (const invalid of [null, {}, { ...baseline, id: '' }, { ...baseline, is_enabled: 'true' }, { ...baseline, prompt: '' }]) {
    assert.equal(evaluateTaskUpdate(invalid, updated).state, 'unknown');
    assert.equal(evaluateTaskUpdate(baseline, invalid).state, 'unknown');
  }
});
test('receipts do not contain snapshot values or grant authority', () => {
  const result = evaluateTaskUpdate(baseline, { ...baseline, prompt: 'private synthetic value' });
  assert.equal(result.authorizing, false);
  assert.ok(!JSON.stringify(result).includes('private synthetic value'));
  assert.ok(!JSON.stringify(result).includes(baseline.id));
});
