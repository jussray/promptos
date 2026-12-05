const MAX_RESPONSE_BYTES = 16384;
const TIMEOUT_MS = 15000;

// One bounded observation submission. Transport failure is not evidence of no effect.
export async function postRelayEnvelope(url, envelope, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(envelope),
  });
  if (response.redirected || (response.status >= 300 && response.status < 400)) {
    await response.body?.cancel();
    throw new Error('fcr-relay-redirect');
  }
  if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES) {
    await response.body?.cancel();
    throw new Error('fcr-relay-response-too-large');
  }
  if (!response.body) return { response, responseText: '' };
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, responseText = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) throw new Error('fcr-relay-response-too-large');
      try { responseText += decoder.decode(value, { stream: true }); }
      catch { throw new Error('fcr-relay-response-invalid-utf8'); }
    }
    try { responseText += decoder.decode(); }
    catch { throw new Error('fcr-relay-response-invalid-utf8'); }
    return { response, responseText };
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
}
