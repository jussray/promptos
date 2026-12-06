import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligible, inspectJobs, runLane } from '../scripts/promptos-ci-autofix.mjs';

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

test('a newer attempt on the same SHA invalidates the receipt while jobs are being observed', async () => {
  let runReads = 0;
  const { api, posts } = fake();
  const result = await runLane(event, (path, method) =>
    path.endsWith('/actions/runs/123') && ++runReads === 2
      ? { ...run, status: 'in_progress', conclusion: null, run_attempt: 2 }
      : api(path, method));
  assert.equal(result.state, 'stale_or_superseded');
  assert.equal(result.mutationAuthorized, false);
  assert.deepEqual(posts, []);
});

test('duplicated job identities are incomplete evidence', () => {
  assert.equal(inspectJobs(page([job, { ...job }]), run), 'evidence_missing');
});
