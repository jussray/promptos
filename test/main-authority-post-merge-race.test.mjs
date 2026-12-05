import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow = fs.readFileSync('.github/workflows/main-authority-contract.yml','utf8');

test('live-main audit accepts a PR candidate already contained in main only after the PR is merged', () => {
  assert.match(workflow, /pr_merged_at=.*merged_at/);
  assert.match(workflow, /merge_base.*current_main/);
  assert.match(workflow, /merge_base.*candidate/);
  assert.match(workflow, /candidate_merged_into_main/);
  assert.match(workflow, /Candidate is neither based on live main nor proven merged into it/);
});

test('post-merge relation remains ancestry-only and non-authorizing', () => {
  assert.match(workflow, /Scope: Git ancestry and exact SHA only; tests, merge authorization, deployment and runtime remain separate/);
  assert.doesNotMatch(workflow, /authorizes_(merge|deploy)=true/);
});
