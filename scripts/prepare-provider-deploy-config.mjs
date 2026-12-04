import { pathToFileURL } from 'node:url';

const httpsOrigin = value => {
  if (!/^https:\/\/[^/?#\\\s]+\/?$/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash;
  } catch { return false; }
};
const validators = Object.freeze({
  PROMPTOS_PUBLIC_URL: httpsOrigin,
  PROMPTOS_PROVIDER_URL: httpsOrigin,
  CLOUDFLARE_ACCOUNT_ID: value => /^[0-9a-f]{32}$/.test(value),
  CLOUDFLARE_API_TOKEN: value => /^[!-~]+$/.test(value) && !value.startsWith('Bearer '),
  PROMPTOS_OPENAI_MODEL: value => /^[A-Za-z0-9._/-]{1,160}$/.test(value),
});

// Configuration shape only. Neither provider access nor deployment is proved.
export function deploymentConfigReceipt(env) {
  const missingPrerequisites = [], invalidPrerequisites = [];
  for (const [name, valid] of Object.entries(validators)) {
    const value = env?.[name];
    if (typeof value !== 'string' || !value.trim()) missingPrerequisites.push(name);
    else if (!valid(value)) invalidPrerequisites.push(name);
  }
  return {
    schemaVersion: 1,
    kind: 'promptos-provider-deployment-preflight',
    workStatus: missingPrerequisites.length || invalidPrerequisites.length ? 'BLOCKED' : 'PASSED',
    deploymentStatus: 'NOT STARTED',
    missingPrerequisites,
    invalidPrerequisites,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const receipt = deploymentConfigReceipt(process.env);
  console.log(JSON.stringify(receipt));
  if (receipt.workStatus !== 'PASSED') process.exitCode = 1;
}
