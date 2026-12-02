import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePagesBuildContext, inspectGuestDestination } from './cloudflare-pages-build.mjs';

const SHA = 'a'.repeat(40);
const valid = {
  CF_PAGES_BRANCH: 'main',
  CF_PAGES_COMMIT_SHA: SHA,
  PROMPTOS_APPROVED_SHA: SHA,
};

test('accepts only a pinned exact main commit for guest-only output', () => {
  assert.deepEqual(resolvePagesBuildContext(valid, SHA), {
    sha: SHA, outputDir: '_site', kind: 'guest-only', paidReleaseReady: false,
  });
});

test('blocks unapproved previews, stale source, and contradictory release variables', () => {
  for (const env of [
    { CF_PAGES_BRANCH: 'preview' },
    { CF_PAGES_BRANCH: '' },
    { CF_PAGES_COMMIT_SHA: 'b'.repeat(40) },
    { CF_PAGES_COMMIT_SHA: '' },
    { PROMPTOS_APPROVED_SHA: '' },
    { PROMPTOS_APPROVED_SHA: 'b'.repeat(40) },
    { EXPECTED_HEAD_SHA: 'b'.repeat(40) },
    { PROMPTOS_BILLING_API_URL: 'https://billing.example.invalid' },
  ]) {
    assert.throws(() => resolvePagesBuildContext({ ...valid, ...env }, SHA));
  }
  assert.throws(() => resolvePagesBuildContext(valid, 'b'.repeat(40)));
  assert.throws(() => resolvePagesBuildContext(valid, ''));
});

test('never replaces arbitrary output files, symlinks, or non-directories', () => {
  assert.equal(inspectGuestDestination({ isDirectory: true, isSymbolicLink: false, entries: [] }), true);
  assert.throws(() => inspectGuestDestination({ isDirectory: true, isSymbolicLink: false, entries: ['index.html'] }));
  assert.throws(() => inspectGuestDestination({ isDirectory: true, isSymbolicLink: false, entries: ['parts'] }));
  assert.throws(() => inspectGuestDestination({ isDirectory: true, isSymbolicLink: true, entries: [] }));
  assert.throws(() => inspectGuestDestination({ isDirectory: false, isSymbolicLink: false, entries: [] }));
});
