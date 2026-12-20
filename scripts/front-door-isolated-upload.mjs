import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const WORKER = 'promptos-standalone-welcome';
export const ENVIRONMENT = 'promptos-isolated-version-upload';
const repo = 'jussray/promptos';
const sourcePath = 'front-door/worker.mjs';
const sha = /^[a-f0-9]{40}$/;

export function verifyIntent(env) {
  if (env.GITHUB_REPOSITORY !== repo || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      !sha.test(env.EXPECTED_HEAD_SHA ?? '') || env.GITHUB_SHA !== env.EXPECTED_HEAD_SHA ||
      env.UPLOAD_CONFIRMATION !== 'UPLOAD-ISOLATED-VERSION-ONLY') {
    throw new Error('Exact canonical manual upload intent is missing');
  }
}

export function verifyEnvironment(environment, branch) {
  const review = environment.protection_rules?.find(r => r.type === 'required_reviewers');
  if (environment.name !== ENVIRONMENT || environment.can_admins_bypass !== false ||
      review?.prevent_self_review !== true || !review.reviewers?.length ||
      environment.deployment_branch_policy?.protected_branches !== true ||
      environment.deployment_branch_policy?.custom_branch_policies !== false ||
      branch.protected !== true) {
    throw new Error('Independent review and protected main environment were not verified');
  }
}

export function verifyUploadInputs(env) {
  if (env.APPROVED_HEAD_SHA !== env.EXPECTED_HEAD_SHA ||
      !/^[a-f0-9]{32}$/.test(env.CF_ACCOUNT ?? '') || !env.CF_TOKEN) {
    throw new Error('Exact environment approval or scoped provider configuration missing');
  }
}

function git(args, binary = false) {
  const r = spawnSync('git', args, { encoding: binary ? null : 'utf8' });
  if (r.status !== 0 || r.error) throw new Error('Exact checked-out source unavailable');
  return binary ? r.stdout : r.stdout.trim();
}

function verifyGit(env) {
  if (git(['rev-parse', 'HEAD']) !== env.EXPECTED_HEAD_SHA ||
      git(['ls-remote', '--exit-code', 'https://github.com/jussray/promptos.git', 'refs/heads/main']).split(/\s+/)[0] !== env.EXPECTED_HEAD_SHA) {
    throw new Error('Main has moved or checkout does not match approved source');
  }
}

async function request(url, token, init = {}) {
  if (!token) throw new Error('Required API credential not configured');
  const response = await fetch(url, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
  });
  if (!response.ok) throw new Error('Provider request denied or failed: HTTP ' + response.status);
  return response.json();
}

async function run(mode, env) {
  if (!['preflight', 'upload'].includes(mode)) throw new Error('Unsupported mode');
  verifyIntent(env);
  const github = 'https://api.github.com/repos/' + repo;
  const [environment, branch] = await Promise.all([
    request(github + '/environments/' + ENVIRONMENT, env.GH_TOKEN),
    request(github + '/branches/main', env.GH_TOKEN),
  ]);
  verifyEnvironment(environment, branch);
  verifyGit(env);
  if (mode === 'preflight') return;
  verifyUploadInputs(env);
  const api = 'https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT + '/workers/scripts/' + WORKER;
  // An already provisioned target is required; never use this job to create or route one.
  const original = await request(api + '/versions', env.CF_TOKEN);
  if (original.success !== true || !Array.isArray(original.result?.items) || !original.result.items.length) {
    throw new Error('Existing dedicated Worker history was not verified');
  }
  const source = git(['show', 'HEAD:' + sourcePath], true);
  if (!source.equals(readFileSync(sourcePath))) throw new Error('Source bytes changed in workspace');
  verifyGit(env);
  const form = new FormData();
  form.set('metadata', new Blob([JSON.stringify({
    main_module: 'worker.mjs', compatibility_date: '2026-10-16', bindings: [],
    annotations: { 'workers/commit_sha': env.EXPECTED_HEAD_SHA },
  })], { type: 'application/json' }));
  form.set('worker.mjs', new Blob([source], { type: 'application/javascript+module' }), 'worker.mjs');
  // The only write endpoint in this program. Version upload does not activate or route traffic.
  const uploaded = await request(api + '/versions', env.CF_TOKEN, { method: 'POST', body: form });
  if (uploaded.success !== true || !/^[a-f0-9-]{36}$/i.test(uploaded.result?.id ?? '')) {
    throw new Error('Upload outcome is unverified; reconcile with provider before retry');
  }
  const version = await request(api + '/versions/' + uploaded.result.id, env.CF_TOKEN);
  if (version.success !== true || version.result?.id !== uploaded.result.id ||
      version.result?.annotations?.['workers/commit_sha'] !== env.EXPECTED_HEAD_SHA) {
    throw new Error('Version receipt could not be independently read back; do not retry blindly');
  }
  console.log(JSON.stringify({
    state: 'VERSION_UPLOADED_NOT_DEPLOYED', worker: WORKER, sourceCommit: env.EXPECTED_HEAD_SHA,
    sourceSha256: createHash('sha256').update(source).digest('hex'), versionId: version.result.id,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv[2], process.env).catch(error => { console.error(error.message); process.exitCode = 1; });
}
