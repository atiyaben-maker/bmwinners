import 'server-only';

// API-Football v3. The key stays on the server and is never written to logs or responses.
export async function af<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const key = process.env.APIFOOTBALL_KEY;
  if (!key) throw new Error('APIFOOTBALL_KEY is not configured');
  const url = new URL(`https://v3.football.api-sports.io/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await fetch(url, { headers: { 'x-apisports-key': key }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`api-football ${path}: HTTP ${r.status}`);
  const body = (await r.json()) as { errors?: unknown; response?: T };
  const errors = Object.values((body.errors ?? {}) as Record<string, string>);
  if (errors.length) throw new Error(`api-football ${path}: ${errors.join('; ')}`);
  return body.response as T;
}
