import { stat, writeFile } from 'node:fs/promises';

const schema = 'promptos/teaser-intelligence@v1';
const fields = ['schema', 'source', 'window_days', 'minimum_cell_size', 'evidence', 'authority', 'rows'];
const rowFields = ['prompt_id', 'variant', 'event_type', 'samples', 'average_rating', 'successes'];
const exactFields = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function validRow(row) {
  if (!exactFields(row, rowFields) || typeof row.prompt_id !== 'string' || !/^(?:jp-(?:00[1-9]|0[1-7][0-9]|08[0-4])|none)$/.test(row.prompt_id) || !['original', 'remix', 'none'].includes(row.variant) || !['view', 'copy', 'remix', 'test', 'upgrade'].includes(row.event_type) || !Number.isSafeInteger(row.samples) || row.samples < 5) return false;
  if (row.event_type !== 'test') return row.average_rating === null && row.successes === null;
  return (row.average_rating === null || (Number.isFinite(row.average_rating) && row.average_rating >= 1 && row.average_rating <= 5)) && (row.successes === null || (Number.isSafeInteger(row.successes) && row.successes >= 0 && row.successes <= row.samples));
}

export async function verifyTeaserIntelligence(request, origin, operatorKey) {
  const url = `${origin}/intelligence/teaser`;
  const get = async options => {
    try { return await request.get(url, options); } catch { throw new Error('Teaser intelligence transport failed'); }
  };
  const denied = await get({ maxRedirects: 0, timeout: 15000 });
  if (denied.status() !== 401) throw new Error('Teaser intelligence public denial failed');
  const response = await get({ headers: { Authorization: `Bearer ${operatorKey}` }, maxRedirects: 0, timeout: 15000 });
  if (response.status() !== 200) throw new Error('Teaser intelligence authenticated read failed');
  let result;
  try { result = await response.json(); } catch { throw new Error('Teaser intelligence aggregate contract failed'); }
  if (!exactFields(result, fields) || result.schema !== schema || result.source !== 'jpromptos' || result.window_days !== 30 || result.minimum_cell_size !== 5 || result.evidence !== 'self-reported and client events; not verified executions' || result.authority !== 'none' || !Array.isArray(result.rows) || !result.rows.every(validRow)) throw new Error('Teaser intelligence aggregate contract failed');
  return { schema, authorization: 'VERIFIED', aggregateRead: 'VERIFIED', ingestion: 'NOT_VERIFIED' };
}

// Shared provider witness checks: never include untrusted response bodies in CI errors.
export async function readProviderProofResponse(response, label) {
  const status = response.status();
  if (status !== 200) throw new Error(`${label} returned HTTP ${status}`);
  let result;
  try { result = await response.json(); } catch { throw new Error(`${label} returned invalid JSON object`); }
  if (result === null || typeof result !== 'object' || Array.isArray(result)) throw new Error(`${label} returned invalid JSON object`);
  return result;
}

export function isRuntimeProviderReady(identity, provider) {
  return ['INTEGRATED', 'VERIFIED'].includes(identity?.providers?.[provider]?.state);
}

// Match the deployed Worker's provenance-only response contract, not arbitrary JSON.
export function validateRuntimeIdentity(identity, expectedSha, provider) {
  if (!exactFields(identity, ['service', 'release_sha', 'providers', 'authority']) || identity.service !== 'promptos' || identity.release_sha !== expectedSha || identity.authority !== 'none' || !isRuntimeProviderReady(identity, provider)) throw new Error('runtime identity contract failed');
}

export function validateRuntimeProof(proof, expectedSha, provider) {
  if (!exactFields(proof, ['service', 'release_sha', 'provider', 'model', 'response_id', 'evidence_ref', 'provider_state', 'authority']) || proof.service !== 'promptos' || proof.release_sha !== expectedSha || proof.provider !== provider || proof.provider_state !== 'VERIFIED' || proof.authority !== 'none' || typeof proof.model !== 'string' || !proof.model.trim() || typeof proof.response_id !== 'string' || !/^[A-Za-z0-9._:-]+$/.test(proof.response_id) || proof.evidence_ref !== `provider:${provider === 'muse' ? 'meta' : provider}:${proof.response_id}`) throw new Error('runtime proof contract failed');
}

// A successful receipt must never precede the corresponding browser evidence.
export async function recordRuntimeProof(page, proofDir, receipt) {
  const imagePath = `${proofDir}/promptos-browser.png`;
  try { await page.screenshot({ path: imagePath, fullPage: true }); }
  catch { throw new Error('runtime screenshot failure'); }
  const image = await stat(imagePath).catch(() => null);
  if (!image?.isFile() || image.size === 0) throw new Error('runtime browser evidence missing');
  await writeFile(`${proofDir}/runtime-proof.json`, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');
}

// Bound error output to the operation label rather than HTTP-client diagnostics.
export async function requestProviderProof(send, label) {
  let response;
  try { response = await send(); }
  catch { throw new Error(`${label} transport failed`); }
  return readProviderProofResponse(response, label);
}
