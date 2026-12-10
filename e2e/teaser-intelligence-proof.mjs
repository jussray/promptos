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


// Report transport and response-contract failures without logging a provider body.
export async function readRuntimeProofJson(response, label) {
  const status = response.status();
  if (status !== 200) throw new Error(`${label} returned HTTP ${status}`);
  const mediaType = String(response.headers()['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json' && !/^application\/[a-z0-9.+-]+\+json$/.test(mediaType)) {
    throw new Error(`${label}: Expected a JSON response`);
  }
  let body;
  try { body = await response.json(); } catch { throw new Error(`${label}: Invalid JSON response`); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error(`${label}: Expected a JSON object`);
  }
  return body;
}
