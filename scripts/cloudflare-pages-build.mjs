#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderGuestPreview } from './guest-preview-artifact.mjs';

const SHA = /^[0-9a-f]{40}$/;
const PREMIUM_MARKERS = /\b(?:appShell|billingCheckout|saveCustom|importBtn|promptos-billing-api|catalog-runtime|parts\/app\.js|localStorage|sessionStorage|indexedDB)\b/i;

/** A Cloudflare build is not founder release approval. Require an exact SHA lease. */
export function resolvePagesBuildContext(env, checkedOutHead) {
  const candidate = env.CF_PAGES_COMMIT_SHA || '';
  if (env.CF_PAGES_BRANCH !== 'main') throw new Error('Preview or non-main Pages publication is forbidden');
  if (!SHA.test(candidate)) throw new Error('CF_PAGES_COMMIT_SHA must be a lowercase 40-character SHA');
  if (checkedOutHead !== candidate) throw new Error('Cloudflare Pages commit must match the actual checked-out Git HEAD');
  if (env.PROMPTOS_APPROVED_SHA !== candidate) throw new Error('PROMPTOS_APPROVED_SHA must equal the exact source commit');
  if (env.EXPECTED_HEAD_SHA && env.EXPECTED_HEAD_SHA !== candidate) throw new Error('EXPECTED_HEAD_SHA conflicts with Pages source commit');
  if ((env.PROMPTOS_BILLING_API_URL || '').trim()) throw new Error('Billing is forbidden in the public guest artifact');
  return { expectedHeadSha: candidate };
}

/** Second defensive check; the guest generator also validates its five templates. */
export function validateGuestPage(html, sha) {
  if (!SHA.test(sha) || !html.includes(`<meta name="promptos-deploy-sha" content="${sha}">`)) {
    throw new Error('Guest artifact lacks its exact release SHA marker');
  }
  if ((html.match(/<details\b/gi) || []).length !== 5 ||
      !html.includes('id="accountRequired"') ||
      !html.includes('Account access is not available in this preview.')) {
    throw new Error('Guest artifact must contain exactly five read-only beginner examples and an account requirement');
  }
  if (/<(?:script|form|input|textarea|select|button)\b|\bon[a-z]+\s*=|\bid\s*=\s*["']guest(?:Prompt|Copy)/i.test(html)) {
    throw new Error('Anonymous interactive app access is forbidden in the public preview');
  }
  if (!html.includes('Subscription access is not available in this preview.')) {
    throw new Error('Guest artifact must state that billing is not active');
  }
  if (PREMIUM_MARKERS.test(html) || /<script\b[^>]*\bsrc\s*=|<link\b[^>]*\bhref\s*=|\bfetch\s*\(/i.test(html)) {
    throw new Error('Public artifact contains a premium runtime or external dependency');
  }
}

/** Require exact generator output from the immutable, approved Git source. */
export function assertCanonicalGuestPage(html, sha, source) {
  validateGuestPage(html, sha);
  const expected = renderGuestPreview(source).replace('</head>', `<meta name="promptos-deploy-sha" content="${sha}"></head>`);
  if (html !== expected) throw new Error('Guest artifact differs from the canonical approved-source preview');
}

async function checkDirectory(dir, allowed, label) {
  await mkdir(dir, { recursive: true });
  const stat = await lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(`Unsafe ${label} directory`);
  const entries = await readdir(dir);
  if (entries.some((name) => !allowed.includes(name))) throw new Error(`Unexpected ${label} files; refusing to overwrite`);
  return entries;
}

/** Stage only the five-prompt preview; NEVER call stage-public-site.mjs here. */
export async function buildGuestPagesArtifact({
  cwd = process.cwd(),
  scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'stage-guest-preview.mjs'),
  env = process.env,
} = {}) {
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' });
  if (git.error || git.status !== 0) throw new Error('Cannot verify checked-out Cloudflare Pages commit');
  const { expectedHeadSha } = resolvePagesBuildContext(env, git.stdout.trim());
  const guestDir = path.join(cwd, '_guest_site');
  const destination = path.join(cwd, '_site');
  const existing = await checkDirectory(destination, [], 'Pages output');
  if (existing.length !== 0) throw new Error('Pages output must be empty');
  await checkDirectory(guestDir, [], 'guest staging');
  const run = spawnSync(process.execPath, [scriptPath], {
    cwd,
    env: { ...env, EXPECTED_HEAD_SHA: expectedHeadSha },
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`Isolated guest staging failed: ${run.stderr?.slice(0, 400) || run.status}`);

  const guestFiles = await checkDirectory(guestDir, ['index.html'], 'guest staging');
  if (guestFiles.length !== 1) throw new Error('Guest staging must contain exactly index.html');
  const guestPath = path.join(guestDir, 'index.html');
  const guestStat = await lstat(guestPath);
  if (!guestStat.isFile() || guestStat.isSymbolicLink() || guestStat.nlink !== 1) {
    throw new Error('Unsafe guest artifact file');
  }
  const html = await readFile(guestPath, 'utf8');
  const canonical = spawnSync('git', ['show', `${expectedHeadSha}:index.html`], { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (canonical.error || canonical.status !== 0) throw new Error('Cannot read canonical index.html from approved commit');
  assertCanonicalGuestPage(html, expectedHeadSha, canonical.stdout);
  await writeFile(path.join(destination, 'index.html'), html, { encoding: 'utf8', flag: 'wx' });
  return { status: 'passed', kind: 'isolated-five-prompt-guest', releaseSha: expectedHeadSha, outputDir: '_site', files: ['index.html'], billingEnabled: false, liveDeploymentVerified: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await buildGuestPagesArtifact()));
}
