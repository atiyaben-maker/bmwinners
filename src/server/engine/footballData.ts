import 'server-only';
import type { HistMatch } from './math';

// football-data.co.uk: free CSVs with results, xG and pre-match/closing odds for the five European leagues.
// Season code: 2026/27 → "2627".

export interface FdMatch extends HistMatch {
  div: string;
  season: string;
  closing: [number, number, number] | null; // average closing odds 1/X/2
}

export function seasonCode(d = new Date()): string {
  const y = d.getUTCFullYear() % 100;
  const start = d.getUTCMonth() >= 6 ? y : y - 1; // seasons start in July/August
  return `${String(start).padStart(2, '0')}${String(start + 1).padStart(2, '0')}`;
}

export function previousSeason(code: string): string {
  const a = Number(code.slice(0, 2)) - 1;
  return `${String(a).padStart(2, '0')}${String(a + 1).padStart(2, '0')}`;
}

function parseDate(d: string, t?: string): number {
  // dd/mm/yyyy (or dd/mm/yy) + optional HH:MM (UK time; minutes-level precision is irrelevant here)
  const [dd, mm, yy] = d.split('/').map(Number);
  const year = yy < 100 ? 2000 + yy : yy;
  const [h, m] = (t ?? '12:00').split(':').map(Number);
  return Date.UTC(year, mm - 1, dd, h || 12, m || 0);
}

const num = (s: string | undefined) => {
  const v = Number(s);
  return Number.isFinite(v) && v > 1 ? v : null;
};

export function parseCsv(text: string, div: string, season: string): FdMatch[] {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const ix = (k: string) => head.indexOf(k);
  const iD = ix('Date'), iT = ix('Time'), iH = ix('HomeTeam'), iA = ix('AwayTeam'), iG = ix('FTHG'), iGA = ix('FTAG');
  const odds = (c: string[], keys: string[][]) => {
    for (const [h, d, a] of keys) {
      const o = [num(c[ix(h)]), num(c[ix(d)]), num(c[ix(a)])];
      if (o.every((x) => x !== null)) return o as [number, number, number];
    }
    return null;
  };
  const out: FdMatch[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (!c[iH] || !c[iA] || c[iG] === '' || c[iG] === undefined) continue;
    out.push({
      div,
      season,
      date: parseDate(c[iD], iT >= 0 ? c[iT] : undefined),
      home: c[iH],
      away: c[iA],
      hg: Number(c[iG]),
      ag: Number(c[iGA]),
      closing: odds(c, [['AvgCH', 'AvgCD', 'AvgCA'], ['PSCH', 'PSCD', 'PSCA'], ['AvgH', 'AvgD', 'AvgA'], ['B365H', 'B365D', 'B365A']]),
    });
  }
  return out;
}

export async function fetchSeason(div: string, season: string): Promise<FdMatch[]> {
  const r = await fetch(`https://www.football-data.co.uk/mmz4281/${season}/${div}.csv`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`football-data ${div} ${season}: HTTP ${r.status}`);
  return parseCsv(await r.text(), div, season);
}

/** Current + previous season for one division (≈1.5 seasons of weighted history). */
export async function fetchHistory(div: string, now = new Date()): Promise<FdMatch[]> {
  const cur = seasonCode(now);
  const [a, b] = await Promise.all([fetchSeason(div, previousSeason(cur)), fetchSeason(div, cur).catch(() => [])]);
  return [...a, ...b].sort((x, y) => x.date - y.date);
}
