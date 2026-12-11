import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePagesBuildContext, validateGuestPage, assertCanonicalGuestPage } from './cloudflare-pages-build.mjs';
import { renderGuestPreview } from './guest-preview-artifact.mjs';
import { writeFileSync } from 'node:fs';

const sha = 'a'.repeat(40);
const base = { CF_PAGES_BRANCH: 'main', CF_PAGES_COMMIT_SHA: sha, PROMPTOS_APPROVED_SHA: sha };
const canonicalSource = '<section id="beginnerLibrary">'+['Understand a topic','Plan a project','Improve my writing','Learn from feedback','Write a clear message'].map(title=>'<details><summary>'+title+'</summary><p>Synthetic example</p></details>').join('')+'</section>';
const canonicalPage = sha => renderGuestPreview(canonicalSource).replace('</head>', `<meta name="promptos-deploy-sha" content="${sha}"></head>`);
const cleanPage = `<!doctype html><meta name="promptos-deploy-sha" content="${sha}"><section id="beginnerLibrary">${'<details><summary>Topic</summary><p>Instruction</p></details>'.repeat(5)}<p id="accountRequired">Account access is not available in this preview.</p></section><p>Subscription access is not available in this preview.</p>`;

test('requires explicit, exact approved main SHA', () => {
  assert.deepEqual(resolvePagesBuildContext(base, sha), { expectedHeadSha: sha });
  for (const patch of [
    { CF_PAGES_BRANCH: 'preview' },
    { CF_PAGES_BRANCH: '' },
    { CF_PAGES_COMMIT_SHA: 'b'.repeat(40) },
    { CF_PAGES_COMMIT_SHA: 'not-a-sha' },
    { PROMPTOS_APPROVED_SHA: '' },
    { PROMPTOS_APPROVED_SHA: 'b'.repeat(40) },
    { EXPECTED_HEAD_SHA: 'b'.repeat(40) },
    { PROMPTOS_BILLING_API_URL: 'https://billing.example.test' },
  ]) {
    assert.throws(() => resolvePagesBuildContext({ ...base, ...patch }, sha), JSON.stringify(patch));
  }
  assert.throws(() => resolvePagesBuildContext(base, 'b'.repeat(40)), /actual checked-out Git HEAD/);
  assert.throws(() => resolvePagesBuildContext(base, ''), /actual checked-out Git HEAD/);
});

test('accepts exactly five read-only guest examples', () => {
  assert.doesNotThrow(() => validateGuestPage(cleanPage, sha));
});

test('rejects any leaked premium runtime, remote network dependency, stale SHA, or extra guest prompt', () => {
  for (const bad of [
    cleanPage.replace('</section>', '<details><summary>Extra</summary><p>X</p></details></section>'),
    cleanPage.replace('</section>', '<script src="parts/app.js"></script></section>'),
    cleanPage.replace('</section>', '<script>fetch("https://example.test")</script></section>'),
    cleanPage.replace('</section>', '<div id="appShell"></div></section>'),
    cleanPage.replace('</section>', '<form id="guestPromptForm"><textarea></textarea><button>Compile</button></form></section>'),
    cleanPage.replace('</section>', '<script>console.log("synthetic")</script></section>'),
    cleanPage.replace('<details>', '<details onclick="compile()">'),
    cleanPage.replace('id="accountRequired"', 'id="other"'),
    cleanPage.replace(`content="${sha}"`, `content="${'b'.repeat(40)}"`),
  ]) {
    assert.throws(() => validateGuestPage(bad, sha));
  }
});

test('approved-source comparison refuses substituted preview content, embeds and redirects', () => {
  const html = canonicalPage(sha);
  assert.doesNotThrow(() => assertCanonicalGuestPage(html, sha, canonicalSource));
  for (const mutant of [
    html.replace('</body>', '<iframe src="https://example.test"></iframe></body>'),
    html.replace('</head>', '<meta http-equiv="refresh" content="0;url=https://example.test"></head>'),
    html.replace('</body>', '<img src="https://example.test/test.png"></body>'),
    html.replace('Synthetic example', 'Substituted example'),
  ]) assert.throws(() => assertCanonicalGuestPage(mutant, sha, canonicalSource), /canonical approved-source/);
});

import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { buildGuestPagesArtifact } from './cloudflare-pages-build.mjs';

function fixtureRelease(cwd) {
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '--quiet');
  writeFileSync(path.join(cwd, 'index.html'), canonicalSource);
  git('add', 'index.html');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', 'commit', '-m', 'fixture');
  const head = git('rev-parse', 'HEAD');
  return { env: { ...base, CF_PAGES_COMMIT_SHA: head, PROMPTOS_APPROVED_SHA: head }, html: canonicalPage(head) };
}

test('Cloudflare build publishes exactly one guest-only HTML file and refuses overwrites', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-cloudflare-guest-'));
  try {
    const { env, html } = fixtureRelease(work);
    const stage = path.join(work, 'fake-guest-stage.mjs');
    await writeFile(stage, `import {mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';const dir=path.join(process.cwd(),'_guest_site');await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'index.html'),${JSON.stringify(html)});`);
    const receipt = await buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env });
    assert.equal(receipt.liveDeploymentVerified, false);
    assert.deepEqual(await readdir(path.join(work, '_site')), ['index.html']);
    assert.equal(await readFile(path.join(work, '_site', 'index.html'), 'utf8'), html);
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env }), /Unexpected Pages output files/);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('Cloudflare build refuses source artifacts containing extra files', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-cloudflare-guest-mutant-'));
  try {
    const { env, html } = fixtureRelease(work);
    const stage = path.join(work, 'fake-extra-stage.mjs');
    await writeFile(stage, `import {mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';const dir=path.join(process.cwd(),'_guest_site');await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'index.html'),${JSON.stringify(html)});await writeFile(path.join(dir,'premium.js'),'not-for-guests');`);
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env }), /Unexpected guest staging files/);
    assert.deepEqual(await readdir(path.join(work, '_site')), []);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('a mismatched checkout cannot stage or publish even with matching lease variables', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-stale-head-'));
  try {
    fixtureRelease(work);
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, env: base }), /actual checked-out Git HEAD/);
    assert.deepEqual((await readdir(work)).sort(), ['.git', 'index.html']);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('Pages build refuses a modified staged artifact even when its SHA marker and structure match', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-canonical-stage-'));
  try {
    const { env, html } = fixtureRelease(work);
    const stage = path.join(work, 'fake-substituted-stage.mjs');
    const mutant = html.replace('Synthetic example', 'Substituted example');
    await writeFile(stage, `import {mkdir,writeFile} from 'node:fs/promises';await mkdir('_guest_site',{recursive:true});await writeFile('_guest_site/index.html',${JSON.stringify(mutant)});`);
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env }), /canonical approved-source/);
    assert.deepEqual(await readdir(path.join(work, '_site')), []);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('pre-existing guest artifact is preserved and no staging command runs', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-preserve-guest-'));
  try {
    const { env } = fixtureRelease(work);
    const guest = path.join(work, '_guest_site');
    await mkdir(guest);
    const target = path.join(guest, 'index.html');
    await writeFile(target, 'existing user artifact');
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, scriptPath: path.join(work, 'must-not-run.mjs'), env }), /Unexpected guest staging files/);
    assert.equal(await readFile(target, 'utf8'), 'existing user artifact');
    assert.deepEqual(await readdir(path.join(work, '_site')), []);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
