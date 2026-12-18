import { connection } from 'next/server';

// Temporary reachability probe (removed after the data pipeline is wired). Returns status codes only.
export async function GET() {
  await connection();
  const H = {
    Accept: 'application/json',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  };
  const targets: [string, string][] = [
    ['winner_draws', 'https://www.winner.co.il/api/v2/publicapi/GetTotoDraws'],
    ['winner_hashes', 'https://api.winner.co.il/v2/publicapi/GetCMobileHashes'],
    ['winner_line', 'https://api.winner.co.il/v2/publicapi/GetCMobileLine?lineChecksum=0'],
    ['fd_epl', 'https://www.football-data.co.uk/mmz4281/2627/E0.csv'],
    ['fd_fixtures', 'https://www.football-data.co.uk/fixtures.csv'],
    ['clubelo', 'http://api.clubelo.com/2026-12-18'],
  ];
  const out: Record<string, unknown> = {};
  await Promise.all(
    targets.map(async ([k, u]) => {
      try {
        const r = await fetch(u, { headers: H, cache: 'no-store', signal: AbortSignal.timeout(15000) });
        const t = await r.text();
        out[k] = { status: r.status, bytes: t.length, head: t.slice(0, 80) };
      } catch (e) {
        out[k] = { error: String(e) };
      }
    }),
  );
  return Response.json(out);
}
