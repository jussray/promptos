import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const worker = 'promptos-public-front-door';
const routes = ['promptos.jussco.company/*', 'www.promptos.jussco.company/*'];

export function preflight({ expected, head, remoteMain, ref, config }) {
  if (!/^[a-f0-9]{40}$/.test(expected ?? '') || ref !== 'refs/heads/main' ||
      head !== expected || remoteMain !== expected) {
    throw new Error('Stage only the exact current main commit.');
  }
  if (config.name !== worker || config.main !== 'front-door/worker.mjs' ||
      config.preview_urls !== false || config.workers_dev !== false || config.routes?.length !== routes.length ||
      routes.some((route, i) => config.routes[i]?.pattern !== route ||
        config.routes[i]?.zone_name !== 'jussco.company' ||
        Object.keys(config.routes[i]).some(key => !['pattern', 'zone_name'].includes(key))) ||
      Object.keys(config).some((key) =>
        !['name', 'main', 'compatibility_date', 'preview_urls', 'workers_dev', 'routes'].includes(key))) {
    throw new Error('Front-door config exceeds the approved standalone scope.');
  }
  return { state: 'PREPARED_ONLY', sourceCommit: head, worker, routes,
    environment: 'build-dry-run', productionDeployed: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const expected = process.env.EXPECTED_HEAD_SHA;
  const head = git('rev-parse', 'HEAD');
  const [remoteMain] = git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split(/\s+/);
  const targets = ['wrangler.front-door.jsonc', 'front-door/worker.mjs', 'public-face.html'];
  if (git('status', '--porcelain', '--', ...targets)) {
    throw new Error('Release inputs must match the committed source.');
  }
  const config = JSON.parse(readFileSync(targets[0], 'utf8'));
  const receipt = preflight({ expected, head, remoteMain, ref: process.env.GITHUB_REF, config });
  receipt.sourceSha256 = Object.fromEntries(targets.map((path) =>
    [path, createHash('sha256').update(readFileSync(path)).digest('hex')]));
  writeFileSync(process.argv[2], JSON.stringify(receipt, null, 2) + '\n');
}
