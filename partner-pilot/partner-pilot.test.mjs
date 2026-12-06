import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPartnerStep } from './partner-pilot.mjs';
test('returns first missing prerequisite and never executes', () => { assert.deepEqual(nextPartnerStep({ agreement: true, tenantIsolation: true }), { step: 'billing', canExecute: false }); });
test('all prerequisites require human review', () => { assert.deepEqual(nextPartnerStep({ agreement: true, tenantIsolation: true, billing: true, support: true, recovery: true }), { step: 'founderReview', canExecute: false }); });
