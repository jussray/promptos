import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = 'a'.repeat(40);
const script = fileURLToPath(new URL('./stage-cloudflare-public-face.mjs', import.meta.url));
const source = await readFile(new URL('../public-face.html', import.meta.url), 'utf8');

test('stages the approved static PromptOS public face at Cloudflare root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'promptos-public-face-'));
  try {
    await writeFile(path.join(root, 'public-face.html'), source);
    const output = execFileSync(process.execPath, [script], {
      cwd: root,
      env: { ...process.env, EXPECTED_HEAD_SHA: sha },
      encoding: 'utf8',
    });
    const receipt = JSON.parse(output);
    const html = await readFile(path.join(root, '_cloudflare_site', 'index.html'), 'utf8');
    assert.equal(receipt.kind, 'promptos-public-face');
    assert.equal(receipt.premiumRuntimePublished, false);
    assert.match(html, /<h1>Make your<br\/><em>intent work\.<\/em><\/h1>/);
    assert.match(html, /promptos\.jussco\.chatgpt\.site/);
    assert.match(html, new RegExp(`promptos-deploy-sha" content="${sha}`));
    assert.doesNotMatch(html.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, ''), /<script\b|<form\b|promptos-billing-api|catalog-runtime|parts\/app\.js/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('fails closed for a missing SHA, unsafe artifact, or premium runtime marker', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'promptos-public-face-fail-'));
  try {
    await writeFile(path.join(root, 'public-face.html'), source);
    assert.throws(() => execFileSync(process.execPath, [script], { cwd: root, env: { ...process.env, EXPECTED_HEAD_SHA: '' } }), /Exact candidate SHA required/);

    await mkdir(path.join(root, '_cloudflare_site'));
    await writeFile(path.join(root, '_cloudflare_site', 'unexpected.js'), 'blocked');
    assert.throws(() => execFileSync(process.execPath, [script], {
      cwd: root,
      env: { ...process.env, EXPECTED_HEAD_SHA: sha },
    }), /Unexpected Cloudflare artifact files/);

    await rm(path.join(root, '_cloudflare_site'), { recursive: true, force: true });
    await writeFile(path.join(root, 'public-face.html'), source.replace('</body>', '<script src="parts/app.js"></script></body>'));
    assert.throws(() => execFileSync(process.execPath, [script], {
      cwd: root,
      env: { ...process.env, EXPECTED_HEAD_SHA: sha },
    }), /static entrance without premium runtime/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
