import 'server-only';
import type { Admin } from '@/server/admin';
import { af } from './client';
import { AF_LEAGUES, chunks, currentSeasonYear, FINISHED, isPaidPlan, mapFixture, mapInjuries, mapMinutes, pickTeams, type AfFixture, type AfInjury, type AfStatus } from './plan';

const KEEP_IN_RESERVE = 500; // requests left untouched each day
const TIME_BUDGET_MS = 40_000; // the route has 60s; the caller repeats until done
const PAUSE_MS = 250; // stays under the per-minute limit
const LIST_TTL_H = 6;
const SQUAD_TTL_D = 7;

/**
 * Full season import that resumes where it stopped: every step records what it did, so calling it again
 * continues, and once everything is fresh it costs a single status request.
 */
export async function syncApiFootball(db: Admin) {
  const started = Date.now();
  const status = await af<AfStatus>('status');
  const plan = status.subscription?.plan ?? 'unknown';
  const end = status.subscription?.end ?? null;
  if (!isPaidPlan(plan)) return { plan, end, imported: false as const, done: true, reason: 'the free plan has no access to the current season' };

  let left = (status.requests?.limit_day ?? 0) - (status.requests?.current ?? 0) - KEEP_IN_RESERVE;
  const season = currentSeasonYear();
  const out = { plan, end, imported: true as const, done: false, requests: 1, lists: 0, details: 0, squads: 0, errors: [] as string[] };
  const canGo = () => left > 0 && Date.now() - started < TIME_BUDGET_MS;
  const call = async <T>(path: string, params: Record<string, string | number>) => {
    left--;
    out.requests++;
    await new Promise((r) => setTimeout(r, PAUSE_MS));
    return af<T>(path, params);
  };
  let pending = 0;

  // 1. Per league: teams, fixtures, standings, injuries.
  const since = new Date(Date.now() - LIST_TTL_H * 3600e3).toISOString();
  for (const { id: league } of AF_LEAGUES) {
    const { data: fresh } = await db.from('system_events').select('id').eq('kind', 'af_league').eq('message', `${league}:${season}`).gte('at', since).limit(1);
    if (fresh?.length) continue;
    if (!canGo()) { pending++; continue; }
    try {
      const teams = pickTeams(await call<Parameters<typeof pickTeams>[0]>('teams', { league, season }), league, season);
      if (teams.length) await must(db.from('af_teams').upsert(teams));
      const fixtures = (await call<AfFixture[]>('fixtures', { league, season })).map((f) => mapFixture(f, league, season));
      for (const part of chunks(fixtures, 500)) await must(db.from('af_fixtures').upsert(part));
      const [st] = await call<{ league: { standings: unknown[] } }[]>('standings', { league, season });
      if (st) await must(db.from('af_standings').upsert({ league_id: league, season, rows: st.league.standings, updated_at: new Date().toISOString() }));
      const injuries = mapInjuries(await call<AfInjury[]>('injuries', { league, season }));
      for (const part of chunks(injuries, 500)) await must(db.from('af_injuries').upsert(part));
      await db.from('system_events').insert({ kind: 'af_league', level: 'info', message: `${league}:${season}`, data: { teams: teams.length, fixtures: fixtures.length, injuries: injuries.length } });
      out.lists++;
    } catch (e) {
      out.errors.push(`league ${league}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 1b. Previous season, once: results and injuries, used to train and to back-test the models.
  for (const { id: league } of AF_LEAGUES) {
    const key = `${league}:${season - 1}`;
    const { data: seen } = await db.from('system_events').select('id').eq('kind', 'af_league').eq('message', key).limit(1);
    if (seen?.length) continue;
    if (!canGo()) { pending++; continue; }
    try {
      const fixtures = (await call<AfFixture[]>('fixtures', { league, season: season - 1 })).map((f) => mapFixture(f, league, season - 1));
      for (const part of chunks(fixtures, 500)) await must(db.from('af_fixtures').upsert(part));
      const injuries = mapInjuries(await call<AfInjury[]>('injuries', { league, season: season - 1 }));
      for (const part of chunks(injuries, 500)) await must(db.from('af_injuries').upsert(part));
      await db.from('system_events').insert({ kind: 'af_league', level: 'info', message: key, data: { fixtures: fixtures.length, injuries: injuries.length } });
      out.lists++;
    } catch (e) {
      out.errors.push(`league ${key}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 2. Match details for finished games, 20 per request.
  const { data: missing, error } = await db.from('af_fixtures').select('id,season').in('season', [season, season - 1]).in('status', FINISHED).is('details_at', null).order('kickoff_at', { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  const groups = chunks((missing ?? []).map((x) => x.id), 20);
  const current = new Set((missing ?? []).filter((x) => x.season === season).map((x) => x.id));
  for (const ids of groups) {
    if (!canGo() || out.errors.length) { pending++; continue; }
    try {
      const list = await call<(AfFixture & { events?: unknown; lineups?: unknown; statistics?: unknown; players?: unknown })[]>('fixtures', { ids: ids.join('-') });
      for (const f of list) {
        await must(db.from('af_fixtures').update({
          // past seasons keep only the minutes table, to stay well inside the free database size
          details: current.has(f.fixture.id) ? { events: f.events, lineups: f.lineups, statistics: f.statistics, players: f.players } : null,
          minutes: mapMinutes(f.players), details_at: new Date().toISOString(),
        }).eq('id', f.fixture.id));
        out.details++;
      }
    } catch (e) {
      out.errors.push(`details: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 3. Squads, never fetched or older than a week.
  const old = new Date(Date.now() - SQUAD_TTL_D * 864e5).toISOString();
  const { data: stale } = await db.from('af_teams').select('id').eq('season', season).or(`squad_at.is.null,squad_at.lt.${old}`).limit(1000);
  for (const t of stale ?? []) {
    if (!canGo() || out.errors.length) { pending++; continue; }
    try {
      type Squad = { players: { id: number; name: string; age: number | null; number: number | null; position: string | null }[] };
      const [squad] = await call<Squad[]>('players/squads', { team: t.id });
      const players = [...new Map((squad?.players ?? []).map((p) => [p.id, p])).values()];
      await must(db.from('af_players').delete().eq('team_id', t.id));
      if (players.length) await must(db.from('af_players').insert(players.map((p) => ({ team_id: t.id, player_id: p.id, name: p.name, age: p.age, number: p.number, position: p.position }))));
      await must(db.from('af_teams').update({ squad_at: new Date().toISOString() }).eq('id', t.id));
      out.squads++;
    } catch (e) {
      out.errors.push(`squad ${t.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  out.done = pending === 0 && out.errors.length === 0;
  out.errors = out.errors.slice(0, 5);
  const count = async (table: string) => (await db.from(table).select('*', { count: 'exact', head: true })).count;
  const totals = { teams: await count('af_teams'), players: await count('af_players'), fixtures: await count('af_fixtures'), injuries: await count('af_injuries'), standings: await count('af_standings') };
  const { count: withDetails } = await db.from('af_fixtures').select('id', { count: 'exact', head: true }).not('details_at', 'is', null);
  return { ...out, pending, totals: { ...totals, withDetails } };
}

async function must(q: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await q;
  if (error) throw new Error(error.message);
}
