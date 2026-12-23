import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LEAGUES, englishName } from './leagues';
import { logEvent } from '@/server/admin';

// Past Winner 16 rounds read from winner.co.il's results page (results history back to Dec 2021).
export interface HistRow { row: number; home: string; away: string; result: '1' | 'X' | '2' | null }
export interface HistPrize { hits: number; winners: number | null; amount: number | null; total: number | null }
export interface HistDraw { drawNumber: number; date: string; rows: HistRow[]; prizes?: HistPrize[] }

const IL_PREFIX = /^(הפועל|מכבי|בית"ר|בני |עירוני|הכח|הכוח|מ\.ס\.|מ\.כ\.|ס\.נ\.|אשדוד|אשקלון|סקציה|ביתר)/;

/** League label for a historical row: the European dictionary when both names resolve, else Israel by name shape. */
export function guessLeague(home: string, away: string): string {
  for (const l of LEAGUES) if (l.fd && englishName(l.fd, home) && englishName(l.fd, away)) return l.winnerLabels[0];
  if (IL_PREFIX.test(home) || IL_PREFIX.test(away)) return 'ישראל';
  return 'לא ידוע';
}

export async function ingestHistory(db: SupabaseClient, draws: HistDraw[]) {
  const ids = draws.map((d) => d.drawNumber);
  const { data: existing } = await db.from('rounds').select('id').in('id', ids);
  const skip = new Set((existing ?? []).map((r) => Number(r.id)));
  const out = { rounds: 0, rows: 0, prizes: 0, skipped: skip.size };
  for (const d of draws) {
    if (skip.has(d.drawNumber) || d.rows.length !== 16) continue;
    const top = d.prizes?.find((p) => p.hits === 16);
    const { error } = await db.from('rounds').insert({
      id: d.drawNumber, game: 'winner16', draw_date: d.date, status: 'verified',
      first_prize: top?.total ?? null, source_url: 'https://www.winner.co.il/תוצאות/טוטו',
    });
    if (error) throw new Error(`round ${d.drawNumber}: ${error.message}`);
    out.rounds++;
    const rows = d.rows.map((r) => ({
      round_id: d.drawNumber, row_no: r.row, form_home: r.home, form_away: r.away,
      league_label: guessLeague(r.home, r.away), result: r.result,
      status: r.result ? 'played' : 'cancelled',
    }));
    const { error: e2 } = await db.from('round_matches').insert(rows);
    if (e2) throw new Error(`rows ${d.drawNumber}: ${e2.message}`);
    out.rows += rows.length;
    const prizes = (d.prizes ?? []).filter((p) => p.hits >= 12 && p.hits <= 16).map((p) => ({ round_id: d.drawNumber, ...p }));
    if (prizes.length) {
      const { error: e3 } = await db.from('prize_tiers').upsert(prizes);
      if (e3) throw new Error(`prizes ${d.drawNumber}: ${e3.message}`);
      out.prizes += prizes.length;
    }
  }
  await logEvent(db, 'history', 'info', `history import: ${out.rounds} rounds`, out);
  return out;
}

/** Aggregates over all verified rounds with 16 known results. */
export async function historyStats(db: SupabaseClient) {
  const all: { round_id: number; row_no: number; result: string | null; league_label: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('round_matches').select('round_id,row_no,result,league_label').order('round_id').range(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const { data: rounds } = await db.from('rounds').select('id,draw_date').eq('status', 'verified');
  // PostgREST returns at most 1000 rows per request, and there are five tiers per round.
  const prizes: { round_id: number; hits: number; winners: number | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('prize_tiers').select('round_id,hits,winners').order('round_id').order('hits').range(from, from + 999);
    if (error) throw new Error(error.message);
    prizes.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const date = new Map((rounds ?? []).map((r) => [Number(r.id), String(r.draw_date)]));
  const by = new Map<number, typeof all>();
  for (const m of all) if (date.has(m.round_id)) (by.get(m.round_id) ?? by.set(m.round_id, []).get(m.round_id)!).push(m);

  const cnt = () => ({ '1': 0, X: 0, '2': 0, n: 0 });
  const pct = (c: ReturnType<typeof cnt>) => ({ n: c.n, p1: +(c['1'] / c.n * 100).toFixed(1), pX: +(c.X / c.n * 100).toFixed(1), p2: +(c['2'] / c.n * 100).toFixed(1) });
  const total = cnt(); const byRow = new Map<number, ReturnType<typeof cnt>>(); const byLeague = new Map<string, ReturnType<typeof cnt>>();
  const byYear = new Map<string, ReturnType<typeof cnt>>();
  const perRound = { X: [] as number[], '1': [] as number[], '2': [] as number[] };
  let full = 0;
  for (const [id, ms] of by) {
    const known = ms.filter((m) => m.result);
    if (known.length === 16) full++;
    const k = { '1': 0, X: 0, '2': 0 } as Record<string, number>;
    for (const m of known) {
      const r = m.result as '1' | 'X' | '2';
      for (const c of [total, byRow.get(m.row_no) ?? byRow.set(m.row_no, cnt()).get(m.row_no)!, byLeague.get(m.league_label) ?? byLeague.set(m.league_label, cnt()).get(m.league_label)!, byYear.get(date.get(id)!.slice(0, 4)) ?? byYear.set(date.get(id)!.slice(0, 4), cnt()).get(date.get(id)!.slice(0, 4))!]) { c[r]++; c.n++; }
      k[r]++;
    }
    if (known.length === 16) for (const o of ['1', 'X', '2'] as const) perRound[o].push(k[o]);
  }
  const dist = (a: number[]) => {
    const s = [...a].sort((x, y) => x - y);
    const h: Record<number, number> = {}; for (const v of s) h[v] = (h[v] ?? 0) + 1;
    return { mean: +(s.reduce((x, y) => x + y, 0) / (s.length || 1)).toFixed(2), min: s[0], median: s[Math.floor(s.length / 2)], max: s.at(-1), hist: h };
  };
  const pz = new Map<number, { rounds: number; zero: number; winners: number[] }>();
  for (const p of prizes) {
    if (!date.has(Number(p.round_id))) continue;
    const e = pz.get(p.hits) ?? pz.set(p.hits, { rounds: 0, zero: 0, winners: [] }).get(p.hits)!;
    e.rounds++; if (!p.winners) e.zero++; e.winners.push(p.winners ?? 0);
  }
  const dates = [...date.values()].sort();
  return {
    rounds: by.size, fullRounds: full, from: dates[0], to: dates.at(-1),
    overall: pct(total),
    byYear: Object.fromEntries([...byYear].sort().map(([y, c]) => [y, pct(c)])),
    byRow: Object.fromEntries([...byRow].sort((a, b) => a[0] - b[0]).map(([r, c]) => [r, pct(c)])),
    byLeague: Object.fromEntries([...byLeague].map(([l, c]) => [l, pct(c)])),
    perRound: { draws: dist(perRound.X), homeWins: dist(perRound['1']), awayWins: dist(perRound['2']) },
    prizes: Object.fromEntries([...pz].sort((a, b) => b[0] - a[0]).map(([h, e]) => [h, { rounds: e.rounds, roundsWithNoWinner: e.zero, medianWinners: [...e.winners].sort((x, y) => x - y)[Math.floor(e.winners.length / 2)], maxWinners: Math.max(...e.winners) }])),
  };
}
