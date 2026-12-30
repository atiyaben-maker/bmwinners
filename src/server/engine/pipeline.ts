import 'server-only';
import { logEvent, type Admin } from '@/server/admin';
import { absenceFactors, missingShare, type Missing } from './absences';
import { finishedFixtures, teamContext } from './af-data';
import { FD_TO_AF, IL_AF_LEAGUE, IL_TO_AF } from './af-names';
import { fetchHistory, type FdMatch } from './footballData';
import { cleanText, englishName, leagueByLabel, splitDesc } from './leagues';
import { dcProbs, fitDixonColes, logPool, norm3, rps, shin, type DCModel, type P3 } from './math';

export const MODEL_VERSION = 'realistic-v1.1';
// Initial weights from the spec (section 9.1): market 0.7, league model 0.3. Changed only by measured RPS.
const W_MARKET = 0.7;
const W_MODEL = 0.3;
// Winner 16 history 12.2021–12.2026: 4,106 official results (see /api/stats/history)
const BASE: P3 = [0.371, 0.286, 0.343];
const FORM_GAME = 96; // gameType of the main Winner 16 form

// ───────────────────────── ingest payload (sent from the browser sync) ─────────────────────────
export interface WinnerRow {
  rowNumber: number;
  eventStartTime: string; // Israel local time, no offset
  league: string;
  teamA: string;
  teamB: string;
  betRadarId?: string;
  status?: string;
}
export interface WinnerDraw {
  gameType: number;
  drawNumber: number;
  closeDateTime: string; // Israel local time
  rows: WinnerRow[];
}
export interface LineEntry {
  brid: string;
  league: string;
  desc: string; // "Home - Away"
  start?: string; // ISO local time if known
  prices: [string | number, string | number, string | number];
}
export interface ResultRow {
  drawNumber: number;
  rowNumber: number;
  result?: '1' | 'X' | '2' | null;
  scoreHome?: number | null;
  scoreAway?: number | null;
  cancelled?: boolean;
}
export interface WinnerPayload {
  draws?: WinnerDraw[];
  line?: LineEntry[];
  results?: ResultRow[];
  prizes?: { drawNumber: number; hits: number; winners: number | null; amount: number | null; total: number | null }[];
}

/** Israel local wall time ("2026-12-19T15:54:00.000") → UTC ISO string. */
export function israelToUtc(local: string): string {
  const [d, t = '00:00:00'] = local.replace('Z', '').split('T');
  const [y, mo, da] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, da, h, mi);
  const offset = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jerusalem', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(ms));
    const g = (k: string) => Number(parts.find((p) => p.type === k)!.value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - ms;
  };
  return new Date(guess - offset(guess - offset(guess))).toISOString();
}

export async function ingestWinner(db: Admin, payload: WinnerPayload) {
  const summary = { rounds: [] as number[], rows: 0, odds: 0, results: 0 };
  const now = Date.now();

  for (const d of (payload.draws ?? []).filter((x) => x.gameType === FORM_GAME && x.rows?.length === 16)) {
    const closingAt = israelToUtc(d.closeDateTime);
    const { error: e1 } = await db.from('rounds').upsert(
      {
        id: d.drawNumber,
        game: 'winner16',
        draw_date: closingAt.slice(0, 10),
        closing_at: closingAt,
        status: Date.parse(closingAt) > now ? 'open' : 'closed',
        source_url: 'https://www.winner.co.il/משחקים/ווינר-16',
      },
      { onConflict: 'id', ignoreDuplicates: false },
    );
    if (e1) throw new Error(`rounds upsert: ${e1.message}`);
    // The form page does not show the BetRadar id; link rows to Winner Line markets by team names.
    const byNames = new Map<string, LineEntry>();
    for (const l of payload.line ?? []) {
      const n = splitDesc(l.desc);
      if (n) byNames.set(`${n[0]}|${n[1]}`, l);
    }
    const rows = await Promise.all(
      d.rows.map(async (r) => {
        const home = cleanText(r.teamA);
        const away = cleanText(r.teamB);
        let br = r.betRadarId ?? byNames.get(`${home}|${away}`)?.brid ?? null;
        if (!br) {
          const { data: snap } = await db.from('odds_snapshots').select('br_id').eq('home', home).eq('away', away).order('collected_at', { ascending: false }).limit(1);
          br = snap?.[0]?.br_id ?? null;
        }
        return {
          round_id: d.drawNumber,
          row_no: r.rowNumber,
          form_home: home,
          form_away: away,
          league_label: cleanText(r.league),
          kickoff_at: r.eventStartTime ? israelToUtc(r.eventStartTime) : null,
          ...(br ? { br_id: String(br) } : {}), // never overwrite a known id with null
        };
      }),
    );
    for (const group of [rows.filter((r) => 'br_id' in r), rows.filter((r) => !('br_id' in r))]) {
      if (!group.length) continue;
      const { error: e2 } = await db.from('round_matches').upsert(group, { onConflict: 'round_id,row_no' });
      if (e2) throw new Error(`round_matches upsert: ${e2.message}`);
    }
    summary.rounds.push(d.drawNumber);
    summary.rows += rows.length;
  }

  const line = (payload.line ?? []).filter((l) => l.brid && l.prices?.length === 3);
  if (line.length) {
    const ids = [...new Set(line.map((l) => l.brid))];
    const { data: last } = await db
      .from('odds_snapshots')
      .select('br_id, price_1, price_x, price_2, collected_at')
      .in('br_id', ids)
      .order('collected_at', { ascending: false });
    const latest = new Map<string, number[]>();
    for (const s of last ?? []) if (!latest.has(s.br_id)) latest.set(s.br_id, [Number(s.price_1), Number(s.price_x), Number(s.price_2)]);
    const fresh = line
      .map((l) => {
        const p = l.prices.map(Number);
        const names = splitDesc(l.desc);
        return {
          br_id: String(l.brid),
          league_label: cleanText(l.league),
          home: names?.[0] ?? null,
          away: names?.[1] ?? null,
          kickoff_at: l.start ? israelToUtc(l.start) : null,
          price_1: p[0],
          price_x: p[1],
          price_2: p[2],
        };
      })
      .filter((s) => [s.price_1, s.price_x, s.price_2].every((x) => x > 1))
      .filter((s) => {
        const prev = latest.get(s.br_id);
        return !prev || prev[0] !== s.price_1 || prev[1] !== s.price_x || prev[2] !== s.price_2;
      });
    if (fresh.length) {
      const { error } = await db.from('odds_snapshots').insert(fresh);
      if (error) throw new Error(`odds insert: ${error.message}`);
    }
    summary.odds = fresh.length;
  }

  for (const r of payload.results ?? []) {
    const patch = r.cancelled
      ? { status: 'cancelled' as const }
      : r.result
        ? { result: r.result, score_home: r.scoreHome ?? null, score_away: r.scoreAway ?? null, status: 'played' as const }
        : null;
    if (!patch) continue;
    const { data, error } = await db.from('round_matches').update(patch).eq('round_id', r.drawNumber).eq('row_no', r.rowNumber).select('id');
    if (!error && data?.length) summary.results++;
  }

  for (const z of payload.prizes ?? []) {
    if (!(z.hits >= 12 && z.hits <= 16)) continue;
    const { data: r } = await db.from('rounds').select('id').eq('id', z.drawNumber).maybeSingle();
    if (!r) continue;
    await db.from('prize_tiers').upsert({ round_id: z.drawNumber, hits: z.hits, winners: z.winners, amount: z.amount, total: z.total });
  }

  await logEvent(db, 'ingest', 'info', `winner sync: ${summary.rows} rows, ${summary.odds} new prices, ${summary.results} results`, summary);
  return summary;
}

// ───────────────────────── prediction ─────────────────────────
interface MatchRow {
  round_id: number;
  row_no: number;
  form_home: string;
  form_away: string;
  league_label: string;
  kickoff_at: string | null;
  br_id: string | null;
  result: '1' | 'X' | '2' | null;
}

export interface Prediction {
  row: number;
  market: P3 | null;
  model: P3 | null;
  combined: P3;
  status: 'ready' | 'low_confidence' | 'insufficient_data' | 'unresolved_fixture';
  quality: number;
  features: Record<string, unknown>;
}

const r4 = (p: readonly number[]) => p.map((x) => Math.round(x * 1e4) / 1e4);

/** Data quality 0–1 from the parts that were actually available (see report: Data Quality Engine). */
function quality(hasMarket: boolean, model: { minGames: number } | null, resolved: boolean): number {
  const m = hasMarket ? 0.55 : 0;
  const d = model ? 0.35 * Math.min(1, model.minGames / 12) : 0;
  return Math.round((m + d + (resolved ? 0.1 : 0)) * 100) / 100;
}

export function predictMatch(
  m: MatchRow,
  marketOdds: number[] | null,
  models: Map<string, DCModel | null>,
  absences?: { home: Missing; away: Missing; beta: number },
): Prediction {
  const league = leagueByLabel(m.league_label);
  const market = marketOdds ? shin(marketOdds) : null;
  let model: P3 | null = null;
  let modelInfo: { minGames: number; lambdaH: number; lambdaA: number; home: string; away: string } | null = null;
  // European models are keyed by football-data names, Israeli ones by API-Football team id
  const key = (name: string) => (league?.fd ? englishName(league.fd, name) : IL_TO_AF[cleanText(name)]?.toString() ?? null);
  const fdHome = key(m.form_home);
  const fdAway = key(m.form_away);
  const dc = league ? models.get(league.fd ?? league.code) : null;
  if (dc && fdHome && fdAway) {
    const factors = absences ? absenceFactors(absences.beta, absences.home.total, absences.away.total) : undefined;
    const r = dcProbs(dc, fdHome, fdAway, factors);
    if (r) {
      model = r.p;
      modelInfo = {
        minGames: Math.min(dc.games.get(fdHome) ?? 0, dc.games.get(fdAway) ?? 0),
        lambdaH: Math.round(r.lambdaH * 100) / 100,
        lambdaA: Math.round(r.lambdaA * 100) / 100,
        home: fdHome,
        away: fdAway,
      };
    }
  }
  const resolved = !!league && (!league.fd || (!!fdHome && !!fdAway));
  let combined: P3;
  if (market && model) combined = logPool([{ p: market, w: W_MARKET }, { p: model, w: W_MODEL }]);
  else combined = market ?? model ?? BASE;
  const q = quality(!!market, modelInfo, resolved);
  // Prediction Guard: thresholds 0.40 / 0.60 (starting policy, to be calibrated by back-testing)
  let status: Prediction['status'] = q >= 0.6 ? 'ready' : q >= 0.4 ? 'low_confidence' : 'insufficient_data';
  if (!league) status = 'unresolved_fixture';
  const sum = combined[0] + combined[1] + combined[2];
  if (!(Math.abs(sum - 1) < 1e-6) || combined.some((x) => !(x > 0))) {
    combined = BASE;
    status = 'insufficient_data';
  }
  return {
    row: m.row_no,
    market: market ? (r4(market) as P3) : null,
    model: model ? (r4(model) as P3) : null,
    combined: norm3(r4(combined)) as P3,
    status,
    quality: q,
    features: {
      league: league?.code ?? null,
      odds: marketOdds,
      model: modelInfo,
      absences: absences ? { beta: absences.beta, home: absences.home, away: absences.away } : null,
      weights: market && model ? { market: W_MARKET, model: W_MODEL } : market ? { market: 1 } : model ? { model: 1 } : { base: 1 },
      unresolved: league?.fd && (!fdHome || !fdAway) ? { home: fdHome ? null : m.form_home, away: fdAway ? null : m.form_away } : null,
    },
  };
}

/** Israeli leagues: the same goal model, trained on the imported API-Football results (two seasons). */
async function israelModels(db: Admin, codes: string[], asOf: number) {
  const models = new Map<string, DCModel | null>();
  for (const code of codes) {
    const rows = await finishedFixtures(db, [IL_AF_LEAGUE[code]]);
    models.set(code, fitDixonColes(rows.map((f) => ({ date: Date.parse(f.kickoff_at), home: String(f.home_id), away: String(f.away_id), hg: f.home_goals, ag: f.away_goals })), asOf));
  }
  return models;
}

/** Latest back-tested absence strength per group; 0 (no effect) until a back-test has shown a gain. */
async function absenceBetas(db: Admin) {
  const { data } = await db.from('system_events').select('data').eq('kind', 'calibration').order('at', { ascending: false }).limit(1);
  const d = data?.[0]?.data as { europe?: { beta?: number }; israel?: { beta?: number } } | undefined;
  return { europe: d?.europe?.beta ?? 0, israel: d?.israel?.beta ?? 0 };
}

async function matchAbsences(db: Admin, m: MatchRow, betas: { europe: number; israel: number }) {
  const league = leagueByLabel(m.league_label);
  if (!league || !m.kickoff_at) return undefined;
  const id = (name: string) => (league.fd ? FD_TO_AF[englishName(league.fd, name) ?? ''] : IL_TO_AF[cleanText(name)]);
  const home = id(m.form_home);
  const away = id(m.form_away);
  if (!home || !away) return undefined;
  const kickoff = Date.parse(m.kickoff_at);
  const [h, a] = await Promise.all([teamContext(db, home, kickoff), teamContext(db, away, kickoff)]);
  return { home: missingShare(h.injuries, h.recent), away: missingShare(a.injuries, a.recent), beta: league.fd ? betas.europe : betas.israel };
}

async function loadModels(divs: string[], asOf: number) {
  const hist = new Map<string, FdMatch[]>();
  const models = new Map<string, DCModel | null>();
  const failures: string[] = [];
  await Promise.all(
    divs.map(async (div) => {
      try {
        const h = await fetchHistory(div, new Date(asOf));
        hist.set(div, h);
        models.set(div, fitDixonColes(h, asOf));
      } catch (e) {
        failures.push(`${div}: ${e instanceof Error ? e.message : e}`);
        models.set(div, null);
      }
    }),
  );
  return { hist, models, failures };
}

/** Recomputes the open round(s); freezes predictions of rounds whose form has closed. */
export async function recompute(db: Admin, now = Date.now()) {
  const { data: rounds, error } = await db
    .from('rounds')
    .select('id, closing_at, status')
    .not('closing_at', 'is', null) // imported history rounds have no closing time: never predicted after the fact
    .neq('status', 'verified')
    .order('id', { ascending: false })
    .limit(3);
  if (error) throw new Error(`rounds: ${error.message}`);
  const out: Record<string, unknown> = {};
  const needModels = new Set<string>();
  const needIsrael = new Set<string>();
  const work: { id: number; matches: MatchRow[] }[] = [];

  for (const r of rounds ?? []) {
    const closed = r.closing_at && Date.parse(r.closing_at) <= now;
    if (closed) {
      // freeze: the last prediction made before closing becomes immutable (learning integrity)
      const { data: frozen } = await db
        .from('predictions')
        .update({ frozen_at: new Date(now).toISOString() })
        .eq('round_id', r.id)
        .is('frozen_at', null)
        .lte('created_at', r.closing_at)
        .select('id');
      if (r.status === 'open') await db.from('rounds').update({ status: 'closed' }).eq('id', r.id);
      out[r.id] = { frozen: frozen?.length ?? 0 };
      continue;
    }
    const { data: ms, error: e2 } = await db.from('round_matches').select('*').eq('round_id', r.id).order('row_no');
    if (e2) throw new Error(`round_matches: ${e2.message}`);
    if (!ms?.length) continue;
    for (const m of ms) {
      const league = leagueByLabel(m.league_label);
      if (league?.fd) needModels.add(league.fd);
      else if (league && IL_AF_LEAGUE[league.code]) needIsrael.add(league.code);
    }
    work.push({ id: r.id, matches: ms as MatchRow[] });
  }
  if (!work.length) return out;

  const { models, failures } = await loadModels([...needModels], now);
  if (failures.length) await logEvent(db, 'source', 'warn', 'football-data unavailable for some leagues', failures);
  for (const [code, model] of await israelModels(db, [...needIsrael], now)) models.set(code, model);
  const betas = await absenceBetas(db);

  for (const w of work) {
    const brids = w.matches.map((m) => m.br_id).filter((x): x is string => !!x);
    const { data: odds } = await db
      .from('odds_snapshots')
      .select('br_id, price_1, price_x, price_2, collected_at')
      .in('br_id', brids.length ? brids : ['-'])
      .order('collected_at', { ascending: false });
    const latest = new Map<string, number[]>();
    for (const o of odds ?? []) if (!latest.has(o.br_id)) latest.set(o.br_id, [Number(o.price_1), Number(o.price_x), Number(o.price_2)]);

    const { data: prev } = await db
      .from('predictions')
      .select('row_no, p1, px, p2, created_at')
      .eq('round_id', w.id)
      .eq('layer', 'combined')
      .order('created_at', { ascending: false });
    const prevBy = new Map<number, number[]>();
    for (const p of prev ?? []) if (!prevBy.has(p.row_no)) prevBy.set(p.row_no, [Number(p.p1), Number(p.px), Number(p.p2)]);

    const preds = await Promise.all(
      w.matches.map(async (m) => predictMatch(m, m.br_id ? latest.get(m.br_id) ?? null : null, models, await matchAbsences(db, m, betas))),
    );
    const rows: Record<string, unknown>[] = [];
    const createdAt = new Date(now).toISOString();
    for (const p of preds) {
      const before = prevBy.get(p.row);
      const same = before && before.every((v, i) => Math.abs(v - p.combined[i]) < 5e-4);
      if (same) continue; // nothing new to record
      const base = { round_id: w.id, row_no: p.row, status: p.status, data_quality: p.quality, model_version: MODEL_VERSION, features: p.features, created_at: createdAt };
      if (p.market) rows.push({ ...base, layer: 'market', p1: p.market[0], px: p.market[1], p2: p.market[2] });
      if (p.model) rows.push({ ...base, layer: 'model', p1: p.model[0], px: p.model[1], p2: p.model[2] });
      rows.push({ ...base, layer: 'combined', p1: p.combined[0], px: p.combined[1], p2: p.combined[2] });
    }
    if (rows.length) {
      const { error: e3 } = await db.from('predictions').insert(rows);
      if (e3) throw new Error(`predictions insert: ${e3.message}`);
    }
    const unresolved = preds.filter((p) => p.features.unresolved).map((p) => ({ row: p.row, ...(p.features.unresolved as object) }));
    if (unresolved.length) await logEvent(db, 'names', 'warn', `round ${w.id}: ${unresolved.length} team names not mapped`, unresolved);
    out[w.id] = {
      written: rows.length,
      status: Object.fromEntries(['ready', 'low_confidence', 'insufficient_data', 'unresolved_fixture'].map((s) => [s, preds.filter((p) => p.status === s).length])),
    };
  }
  return out;
}

// ───────────────────────── results + measurement ─────────────────────────
/** Fills European results from football-data and computes round_metrics for fully played rounds. */
export async function settle(db: Admin, now = Date.now()) {
  const { data: rounds } = await db.from('rounds').select('id, closing_at').order('id', { ascending: false }).limit(6);
  const out: Record<string, unknown> = {};
  const divs = new Set<string>();
  const pending: MatchRow[] = [];
  for (const r of rounds ?? []) {
    if (!r.closing_at || Date.parse(r.closing_at) > now) continue;
    const { data: ms } = await db.from('round_matches').select('*').eq('round_id', r.id);
    for (const m of (ms ?? []) as MatchRow[]) {
      const fd = leagueByLabel(m.league_label)?.fd;
      if (!m.result && fd && m.kickoff_at && Date.parse(m.kickoff_at) + 2.5 * 3600e3 < now) {
        divs.add(fd);
        pending.push(m);
      }
    }
  }
  if (pending.length) {
    const hist = new Map<string, FdMatch[]>();
    await Promise.all([...divs].map(async (d) => hist.set(d, await fetchHistory(d, new Date(now)).catch(() => []))));
    for (const m of pending) {
      const lg = leagueByLabel(m.league_label)!;
      const h = englishName(lg.fd, m.form_home);
      const a = englishName(lg.fd, m.form_away);
      const k = Date.parse(m.kickoff_at!);
      const hit = (hist.get(lg.fd!) ?? []).find((x) => x.home === h && x.away === a && Math.abs(x.date - k) < 2 * 86400e3);
      if (!hit) continue;
      const result = hit.hg > hit.ag ? '1' : hit.hg === hit.ag ? 'X' : '2';
      await db.from('round_matches').update({ result, score_home: hit.hg, score_away: hit.ag, status: 'played' }).eq('round_id', m.round_id).eq('row_no', m.row_no);
    }
  }
  // metrics per layer for rounds whose 16 results are known
  for (const r of rounds ?? []) {
    const { data: ms } = await db.from('round_matches').select('row_no, result, status').eq('round_id', r.id);
    const done = (ms ?? []).filter((m) => m.result);
    if (!ms?.length || done.length + (ms ?? []).filter((m) => m.status === 'cancelled').length < ms.length) continue;
    const { data: preds } = await db.from('predictions').select('row_no, layer, p1, px, p2, frozen_at, created_at').eq('round_id', r.id).not('frozen_at', 'is', null).order('created_at', { ascending: false });
    const byLayer = new Map<string, Map<number, number[]>>();
    for (const p of preds ?? []) {
      const L = byLayer.get(p.layer) ?? new Map();
      if (!L.has(p.row_no)) L.set(p.row_no, [Number(p.p1), Number(p.px), Number(p.p2)]);
      byLayer.set(p.layer, L);
    }
    const metrics = [];
    for (const [layer, L] of byLayer) {
      let s = 0, ls = 0, n = 0, hits = 0;
      for (const m of done) {
        const p = L.get(m.row_no);
        if (!p) continue;
        const o = m.result === '1' ? 0 : m.result === 'X' ? 1 : 2;
        s += rps(p, o as 0 | 1 | 2);
        ls += Math.log(Math.max(1e-9, p[o]));
        if (p.indexOf(Math.max(...p)) === o) hits++;
        n++;
      }
      if (n) metrics.push({ round_id: r.id, layer, rps: s / n, log_score: ls / n, hits, computed_at: new Date(now).toISOString() });
    }
    if (metrics.length) {
      await db.from('round_metrics').upsert(metrics, { onConflict: 'round_id,layer' });
      out[r.id] = metrics.map((x) => `${x.layer}: RPS ${x.rps.toFixed(4)}, ${x.hits} hits`);
    }
  }
  return out;
}
