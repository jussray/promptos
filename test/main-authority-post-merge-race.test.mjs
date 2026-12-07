import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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


test('live ancestry audit is valid Bash and validates full SHA', () => {
  const block = workflow.split('name: Verify live main, current PR head, and ancestry (read-only)')[1];
  assert.ok(block);
  const shell = block.split('run: |')[1];
  assert.ok(shell);
  const syntax = spawnSync('bash', ['-n'], { input: shell, encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.ok(shell.includes("sha_pattern='^[0-9a-f]{40}$'"));
});

test('every live ancestry read uses the bounded read-only retry path', () => {
  const block = workflow.split('# END BOUNDED LIVE READ')[1];
  assert.ok(block);
  assert.equal((block.match(/\$\(read_live_api "repos\//g) || []).length, 5);
  assert.doesNotMatch(block, /\$\(gh api /);
});

for (const [mode, expectedStatus, expectedCalls] of [
  ['transient', 0, 2],
  ['permanent', 1, 1],
  ['exhausted', 1, 3],
]) {
  test('bounded live read: ' + mode, () => {
    const functionSource = workflow.split('# BEGIN BOUNDED LIVE READ')[1]?.split('# END BOUNDED LIVE READ')[0];
    assert.ok(functionSource);
    const shell = [
      'set -euo pipefail',
      'gh() {',
      '  printf "attempt\\n" >> "$CALLS"',
      '  if [[ "$MODE" == permanent ]]; then echo "gh: HTTP 401" >&2; return 1; fi',
      '  if [[ "$MODE" == exhausted ]]; then echo "gh: HTTP 503" >&2; return 1; fi',
      '  if [[ ! -e "$STATE" ]]; then touch "$STATE"; echo "gh: HTTP 502" >&2; return 1; fi',
      '  printf "%s\\n" exact-response',
      '}',
      'sleep() { :; }',
      functionSource,
      'read_live_api repos/example/repo/branches/main',
    ].join('\n');
    const dir = fs.mkdtempSync(join(tmpdir(), 'promptos-readback-'));
    try {
      const result = spawnSync('bash', ['-c', shell], {
        encoding: 'utf8',
        env: { ...process.env, MODE: mode, STATE: join(dir, 'attempt'), CALLS: join(dir, 'calls') },
      });
      assert.equal(result.status, expectedStatus);
      assert.equal(fs.readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').length, expectedCalls);
      assert.equal(result.stdout.trim(), expectedStatus === 0 ? 'exact-response' : '');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
