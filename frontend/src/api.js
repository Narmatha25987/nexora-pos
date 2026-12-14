export async function api(url, options) {
  const response = await fetch(url, options && { ...options, headers: { 'Content-Type': 'application/json' } });
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) throw new Error(body?.error || 'Cannot reach the backend. Is it running?');
  return body;
}
