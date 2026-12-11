import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildClassificationReceipt, eligible, inspectJobs, runLane } from '../scripts/promptos-ci-autofix.mjs';

const head = 'a'.repeat(40);
const repository = { full_name: 'jussray/promptos' };
const run = {
  id: 123,
  workflow_id: 7,
  event: 'push',
  head_branch: 'main',
  head_repository: repository,
  repository,
  path: '.github/workflows/control-room-tests.yml',
  status: 'completed',
  conclusion: 'failure',
  run_attempt: 1,
  head_sha: head,
};
const job = {
  id: 1,
  run_id: 123,
  head_sha: head,
  status: 'completed',
  conclusion: 'failure',
  steps: [],
};
const page = jobs => ({ total_count: jobs.length, jobs });
const event = { action: 'completed', workflow_run: run };

test('accepts only exact current PromptOS control-room main failures', () => {
  assert.equal(eligible(run, head), true);
  for (const changes of [
    { head_repository: {} },
    { repository: {} },
    { event: 'pull_request' },
    { path: 'other' },
    { head_sha: 'b'.repeat(40) },
    { status: 'queued' },
  ]) {
    assert.equal(Boolean(eligible({ ...run, ...changes }, head)), false);
  }
});

test('zero-step failures are review evidence, never retry authority', () => {
  assert.equal(inspectJobs(page([job])), 'startup_review');
  assert.equal(inspectJobs({ ...page([job]), total_count: 101 }), 'evidence_missing');
  assert.equal(inspectJobs(page([])), 'evidence_missing');
});

function fake({ jobs = [job], laterHead = head, latestAttempt = 1 } = {}) {
  let branchReads = 0;
  const posts = [];
  return {
    posts,
    api: async (path, method = 'GET') => {
      if (method === 'POST') {
        posts.push(path);
        return;
      }
      if (path.includes('/jobs?')) return page(jobs);
      if (path.includes('/git/ref/')) {
        return { object: { sha: ++branchReads === 1 ? head : laterHead } };
      }
      return { ...run, run_attempt: branchReads ? latestAttempt : 1 };
    },
  };
}

test('startup evidence never causes a GitHub mutation', async () => {
  const { api, posts } = fake();
  const result = await runLane(event, api);
  assert.equal(result.state, 'startup_review');
  assert.equal(result.retryAuthorized, false);
  assert.equal(result.mutationAuthorized, false);
  assert.deepEqual(posts, []);
});

test('executed and payment failures remain non-mutating handoffs', async () => {
  const cases = [
    [[{ ...job, steps: [{ number: 1, name: 'Run tests', status: 'completed', conclusion: 'failure' }] }], 'code_review'],
    [[{ ...job, steps: [{ number: 1, name: 'Verify paid prompt server authority and Stripe webhook tests', status: 'completed', conclusion: 'failure' }] }], 'payment_code_review'],
  ];
  for (const [jobs, state] of cases) {
    const { api, posts } = fake({ jobs });
    const result = await runLane(event, api);
    assert.equal(result.state, state);
    assert.equal(result.retryAuthorized, false);
    assert.equal(result.mutationAuthorized, false);
    assert.deepEqual(posts, []);
  }
});

test('stale head and rerun remain non-mutating', async () => {
  for (const options of [{ laterHead: 'b'.repeat(40) }, { latestAttempt: 2 }]) {
    const { api, posts } = fake(options);
    assert.equal((await runLane(event, api)).state, 'stale_or_superseded');
    assert.deepEqual(posts, []);
  }
});

test('classification receipt keeps stable coarse family separate from exact attempts', async () => {
  const original = await runLane(event, fake().api);
  const first = buildClassificationReceipt({ ...original, privateRawLog: 'must-not-escape' });
  const next = buildClassificationReceipt({ ...original, runId: 124, attempt: 2 });
  assert.equal(first.schema, 'promptos-ci-classification@v1');
  assert.equal(first.recurrenceFamily, 'promptos/control-room-tests/startup-zero-step');
  assert.equal(first.recurrenceFamily, next.recurrenceFamily);
  assert.deepEqual(first.exactAttempt, { runId: 123, exactHead: head, attempt: 1 });
  assert.notDeepEqual(first.exactAttempt, next.exactAttempt);
  assert.doesNotMatch(JSON.stringify(first), /must-not-escape/);
  for (const key of ['retryAuthorized', 'mutationAuthorized', 'mergeAuthorized', 'deployAuthorized']) {
    assert.equal(first[key], false);
  }
});

test('generic, missing and stale results cannot mint a recurrence family', () => {
  for (const state of ['code_review', 'security_review', 'evidence_missing', 'stale_or_superseded']) {
    assert.equal(buildClassificationReceipt({ state, runId: 123, exactHead: head, attempt: 1 }).recurrenceFamily, null);
  }
  assert.equal(buildClassificationReceipt({ state: 'stale_or_superseded' }).exactAttempt, null);
});

for (const patch of [{ run_attempt: 2 }, { conclusion: 'success' }, { workflow_id: 8 }]) {
  test('reject failure receipt superseded during job read: ' + JSON.stringify(patch), async () => {
    let readJobs = false;
    const api = async path => {
      if (path.includes('/git/ref/')) return { object: { sha: head } };
      if (path.includes('/jobs?')) {
        readJobs = true;
        return page([job]);
      }
      return readJobs ? { ...run, ...patch } : run;
    };
    const result = await runLane(event, api);
    assert.equal(result.state, 'stale_or_superseded');
    const receipt = buildClassificationReceipt(result);
    assert.equal(receipt.recurrenceFamily, null);
    assert.equal(receipt.exactAttempt, null);
    assert.equal(receipt.mutationAuthorized, false);
  });
}
