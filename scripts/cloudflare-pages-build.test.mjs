import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePagesBuildContext, validateGuestPage } from './cloudflare-pages-build.mjs';

const sha = 'a'.repeat(40);
const base = { CF_PAGES_BRANCH: 'main', CF_PAGES_COMMIT_SHA: sha, PROMPTOS_APPROVED_SHA: sha };
const cleanPage = `<!doctype html><meta name="promptos-deploy-sha" content="${sha}"><section id="beginnerLibrary">${'<details><summary>Topic</summary><p>Instruction</p></details>'.repeat(5)}<select>${Array.from({length:5},(_,i)=>`<option value="${i}">Topic ${i}</option>`).join('')}</select><button id="guestPromptCompile">Compile</button><pre id="guestPromptOutput"></pre></section><p>Subscription access is not available in this preview.</p>`;

test('requires explicit, exact approved main SHA', () => {
  assert.deepEqual(resolvePagesBuildContext(base), { expectedHeadSha: sha });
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
    assert.throws(() => resolvePagesBuildContext({ ...base, ...patch }), JSON.stringify(patch));
  }
});

test('accepts exactly five isolated guest templates', () => {
  assert.doesNotThrow(() => validateGuestPage(cleanPage, sha));
});

test('rejects any leaked premium runtime, remote network dependency, stale SHA, or extra guest prompt', () => {
  for (const bad of [
    cleanPage.replace('</section>', '<details><summary>Extra</summary><p>X</p></details></section>'),
    cleanPage.replace('</section>', '<script src="parts/app.js"></script></section>'),
    cleanPage.replace('</section>', '<script>fetch("https://example.test")</script></section>'),
    cleanPage.replace('</section>', '<div id="appShell"></div></section>'),
    cleanPage.replace(`content="${sha}"`, `content="${'b'.repeat(40)}"`),
  ]) {
    assert.throws(() => validateGuestPage(bad, sha));
  }
});

import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildGuestPagesArtifact } from './cloudflare-pages-build.mjs';

test('Cloudflare build publishes exactly one guest-only HTML file and refuses overwrites', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-cloudflare-guest-'));
  try {
    const stage = path.join(work, 'fake-guest-stage.mjs');
    await writeFile(stage, `import {mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';const dir=path.join(process.cwd(),'_guest_site');await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'index.html'),${JSON.stringify(cleanPage)});`);
    const receipt = await buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env: base });
    assert.equal(receipt.liveDeploymentVerified, false);
    assert.deepEqual(await readdir(path.join(work, '_site')), ['index.html']);
    assert.equal(await readFile(path.join(work, '_site', 'index.html'), 'utf8'), cleanPage);
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env: base }), /Unexpected Pages output files/);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});

test('Cloudflare build refuses source artifacts containing extra files', async () => {
  const work = await mkdtemp(path.join(os.tmpdir(), 'promptos-cloudflare-guest-mutant-'));
  try {
    const stage = path.join(work, 'fake-extra-stage.mjs');
    await writeFile(stage, `import {mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';const dir=path.join(process.cwd(),'_guest_site');await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'index.html'),${JSON.stringify(cleanPage)});await writeFile(path.join(dir,'premium.js'),'not-for-guests');`);
    await assert.rejects(() => buildGuestPagesArtifact({ cwd: work, scriptPath: stage, env: base }), /Unexpected guest staging files/);
    assert.deepEqual(await readdir(path.join(work, '_site')), []);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
