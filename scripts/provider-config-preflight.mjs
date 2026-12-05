import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function httpsOrigin(value) {
  if (typeof value !== 'string') return false;
  if (/[\s\\\x00-\x1f\x7f]/.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password &&
      !u.search && !u.hash && u.pathname === '/' && /^https:\/\/[^/?#]+\/?$/.test(value);
  } catch { return false; }
}
export const printable = value => typeof value === 'string' && /^[!-~]+$/.test(value);
export const exactSha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value) && !/^0+$/.test(value);
const validators = {
  PROMPTOS_PUBLIC_URL: httpsOrigin,
  PROMPTOS_PROVIDER_URL: httpsOrigin,
  PROMPTOS_OPENAI_MODEL: value => /^[A-Za-z0-9._/-]{1,160}$/.test(value),
  CLOUDFLARE_ACCOUNT_ID: value => /^[0-9a-f]{32}$/.test(value),
  CLOUDFLARE_API_TOKEN: printable,
  PROMPTOS_AI_OPERATOR_KEY: printable,
  EXPECTED_HEAD_SHA: exactSha,
};

export function configurationReceipt(env) {
  const missing = [], invalid = [];
  for (const [name, valid] of Object.entries(validators)) {
    const value = env[name];
    if (typeof value !== 'string' || !value.trim()) missing.push(name);
    else if (!valid(value)) invalid.push(name);
  }
  const providerKey = typeof env.OPENAI_API_KEY === 'string' && printable(env.OPENAI_API_KEY);
  return {
    schemaVersion: 1,
    kind: 'promptos-provider-config-readiness',
    expectedSha: validators.EXPECTED_HEAD_SHA(env.EXPECTED_HEAD_SHA || '') ? env.EXPECTED_HEAD_SHA : null,
    status: missing.length || invalid.length ? 'BLOCKED' : providerKey ? 'CONFIG_PRESENT' : 'PROVIDER_KEY_CHECK_REQUIRED',
    missing,
    invalid,
    runtimeProof: 'NOT_RUN',
    productionMutation: false,
    authority: 'none',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = configurationReceipt(process.env);
  const summary = `### Provider configuration: ${r.status}\n\nExact source: ${r.expectedSha || 'UNKNOWN'}\n\nMissing: ${r.missing.join(', ') || 'none'}\n\nInvalid: ${r.invalid.join(', ') || 'none'}\n\nNo provider request, deployment, credential validation or live proof was performed. An unavailable OpenAI repository key may already exist on the Worker; the protected deploy preflight must resolve it. Founder approval remains required.\n`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (r.status === 'BLOCKED') process.exitCode = 1;
}
