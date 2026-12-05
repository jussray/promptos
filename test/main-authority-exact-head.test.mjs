import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync('.github/workflows/main-authority-contract.yml', 'utf8');

test('Main Authority verify job binds pull requests to the actual PR head SHA', () => {
  assert.match(
    workflow,
    /EXPECTED_HEAD_SHA:\s*\$\{\{\s*github\.event\.pull_request\.head\.sha\s*\|\|\s*github\.sha\s*\}\}/
  );
});

test('Main Authority workflow executes the transient readback regression', () => {
  assert.match(workflow, /node --test test\/main-provider-readback-retry\.test\.mjs/);
});
