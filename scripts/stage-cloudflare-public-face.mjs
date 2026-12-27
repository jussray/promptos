import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const SHA = /^[0-9a-f]{40}$/;
const root = process.cwd();
const output = path.join(root, '_cloudflare_site');
const target = path.join(output, 'index.html');
const expectedHead = process.env.EXPECTED_HEAD_SHA || '';

if (!SHA.test(expectedHead)) throw new Error('Exact candidate SHA required');

const source = await readFile(path.join(root, 'public-face.html'), 'utf8');
if (!source.includes('<link rel="canonical" href="https://promptos.jussco.company/">')) {
  throw new Error('PromptOS public face must retain the canonical Cloudflare URL');
}
if (!source.includes('<h1>Make your<br/><em>intent work.</em></h1>') || !source.includes('promptos.jussco.chatgpt.site')) {
  throw new Error('PromptOS public face is missing the approved welcome identity or hosted workspace link');
}
const executableSurface = source.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
if (/<script\b|<form\b|promptos-billing-api|catalog-runtime|parts\/app\.js|localStorage|sessionStorage|indexedDB/i.test(executableSurface)) {
  throw new Error('PromptOS public face must remain a static entrance without premium runtime or data collection');
}
if (!source.includes('</head>')) throw new Error('PromptOS public face is missing </head>');

await mkdir(output, { recursive: true });
const info = await lstat(output);
if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe Cloudflare artifact directory');
const files = await readdir(output);
if (files.some((file) => file !== 'index.html')) throw new Error('Unexpected Cloudflare artifact files; refusing to overwrite');
if (files.includes('index.html')) {
  const existing = await lstat(target);
  if (!existing.isFile() || existing.isSymbolicLink() || existing.nlink !== 1) {
    throw new Error('Unsafe Cloudflare artifact target');
  }
}

const html = source.replace(
  '</head>',
  `  <meta name="promptos-deploy-sha" content="${expectedHead}">\n</head>`,
);
await writeFile(target, html, 'utf8');

console.log(JSON.stringify({
  status: 'passed',
  kind: 'promptos-public-face',
  expectedHead,
  files: ['index.html'],
  hostedWorkspace: 'https://promptos.jussco.chatgpt.site/',
  premiumRuntimePublished: false,
  dataCollectionEnabled: false,
}));
