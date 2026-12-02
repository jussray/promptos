#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { copyFile, lstat, mkdir, readdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPublicRelease } from './check-public-release.mjs';

// Cloudflare Pages build command: node scripts/cloudflare-pages-build.mjs
// Build output: _site. ONLY the five-prompt guest preview is publishable here.
// Neither a configured SHA nor a successful build grants deployment authority.
export function resolvePagesBuildContext(env, checkedOutHead) {
  const sha = env.CF_PAGES_COMMIT_SHA || '';
  if (env.CF_PAGES_BRANCH !== 'main') throw new Error('Cloudflare Pages previews and non-main branches are not publication authority');
  if (!/^[0-9a-f]{40}$/.test(sha) || checkedOutHead !== sha) throw new Error('Cloudflare Pages commit must match the exact checked-out release');
  if (env.PROMPTOS_APPROVED_SHA !== sha) throw new Error('PROMPTOS_APPROVED_SHA must match the configured exact-release lease');
  if (env.EXPECTED_HEAD_SHA && env.EXPECTED_HEAD_SHA !== sha) throw new Error('Conflicting EXPECTED_HEAD_SHA release lease');
  if ((env.PROMPTOS_BILLING_API_URL || '').trim()) throw new Error('Guest-only Cloudflare Pages artifact cannot enable paid billing');
  return { sha, outputDir: '_site', kind: 'guest-only', paidReleaseReady: false };
}

// Fail closed on pre-existing files. Never delete, overwrite, or follow symlinks.
export function inspectGuestDestination({ isDirectory, isSymbolicLink, entries }) {
  if (!isDirectory || isSymbolicLink || entries.length) throw new Error('Unsafe or nonempty guest output directory; refusing to overwrite files');
  return true;
}

async function ensureEmptyOutputDirectory(directory) {
  try { await mkdir(directory); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const stats = await lstat(directory);
  if (!stats.isDirectory() || stats.isSymbolicLink()) throw new Error('Unsafe guest output directory');
  const entries = await readdir(directory);
  inspectGuestDestination({ isDirectory: true, isSymbolicLink: false, entries });
}

export async function buildCloudflarePages(root = process.cwd(), env = process.env) {
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (git.error || git.status !== 0) throw new Error('Cannot verify checked-out Cloudflare Pages commit');
  const context = resolvePagesBuildContext(env, git.stdout.trim());
  const candidate = path.join(root, '_guest_site');
  const output = path.join(root, '_site');

  // Check both output directories before staging; do not remove user files.
  await ensureEmptyOutputDirectory(candidate);
  await ensureEmptyOutputDirectory(output);
  const staged = spawnSync(process.execPath, [path.join(root, 'scripts/stage-guest-preview.mjs')], {
    cwd: root, env: { ...env, EXPECTED_HEAD_SHA: context.sha }, stdio: 'inherit',
  });
  if (staged.error || staged.status !== 0) throw new Error('Guest-only candidate staging failed');
  const proof = await checkPublicRelease(candidate, context.sha);
  if (proof.guestBoundary !== true || proof.paidReleaseReady !== false) throw new Error('Guest-only release boundary not established');
  await copyFile(path.join(candidate, 'index.html'), path.join(output, 'index.html'), constants.COPYFILE_EXCL);
  const release = await checkPublicRelease(output, context.sha);
  if (!release.guestBoundary || release.paidReleaseReady) throw new Error('Cloudflare Pages output failed guest-only verification');
  console.log(JSON.stringify({ result: 'staged-guest-only', sha: context.sha, outputDir: context.outputDir,
    publicFiles: ['index.html'], fiveBeginnerPrompts: true, paidReleaseReady: false, liveDeploymentVerified: false }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildCloudflarePages();
}
