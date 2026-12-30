import 'server-only';
import type { Admin } from '@/server/admin';
import { af } from './client';
import { AF_LEAGUES, currentSeasonYear, isPaidPlan, israelCoverage, pickTeams, type AfStatus } from './plan';

const KEEP_IN_RESERVE = 20; // requests left untouched each day
const PER_RUN = 8; // free of the per-minute limit and inside the 60s function budget

/**
 * Imports squads and injuries. Does nothing on the free plan (it has no current season), so no old
 * data is ever stored as if it were today's. Each run continues where the previous one stopped.
 */
export async function syncApiFootball(db: Admin) {
  const status = await af<AfStatus>('status');
  const plan = status.subscription?.plan ?? 'unknown';
  const used = status.requests?.current ?? 0;
  const limit = status.requests?.limit_day ?? 0;
  if (!isPaidPlan(plan)) {
    // /leagues answers on every plan and says what the provider covers, so it can be checked before paying.
    const israel = israelCoverage(await af<Parameters<typeof israelCoverage>[0]>('leagues', { country: 'Israel' }), currentSeasonYear());
    return { plan, imported: false as const, reason: 'the free plan has no access to the current season', israel };
  }

  let budget = Math.min(PER_RUN, limit - used - KEEP_IN_RESERVE);
  const season = currentSeasonYear();
  const out = { plan, imported: true as const, teams: 0, players: 0, injuries: 0 };

  const day = new Date().toISOString().slice(0, 10);
  for (const league of AF_LEAGUES) {
    const { count } = await db.from('af_teams').select('id', { count: 'exact', head: true }).eq('league_id', league.id).eq('season', season);
    if (!count && budget > 0) {
      budget--;
      const teams = pickTeams(await af<Parameters<typeof pickTeams>[0]>('teams', { league: league.id, season }), league.id, season);
      if (teams.length) await must(db.from('af_teams').upsert(teams));
      out.teams += teams.length;
    }
    const { data: done } = await db.from('system_events').select('id').eq('kind', 'af_injuries').eq('message', `${league.id}:${day}`).limit(1);
    if (!done?.length && budget > 0) {
      budget--;
      type Injury = { player: { id: number; name: string; type: string | null; reason: string | null }; team: { id: number; name: string }; fixture: { date: string | null } };
      const list = await af<Injury[]>('injuries', { league: league.id, season, date: day });
      if (list.length) await must(db.from('af_injuries').upsert(
        list.map((x) => ({ player_id: x.player.id, team_id: x.team.id, day, player_name: x.player.name, team_name: x.team.name, type: x.player.type, reason: x.player.reason })),
      ));
      await db.from('system_events').insert({ kind: 'af_injuries', level: 'info', message: `${league.id}:${day}` });
      out.injuries += list.length;
    }
  }

  // Squads: oldest (or never fetched) first, refreshed weekly.
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: stale } = await db.from('af_teams').select('id').eq('season', season)
    .or(`squad_at.is.null,squad_at.lt.${weekAgo}`).order('squad_at', { ascending: true, nullsFirst: true }).limit(Math.max(0, budget));
  for (const t of stale ?? []) {
    type Squad = { players: { id: number; name: string; age: number | null; number: number | null; position: string | null }[] };
    const [squad] = await af<Squad[]>('players/squads', { team: t.id });
    const players = squad?.players ?? [];
    await must(db.from('af_players').delete().eq('team_id', t.id));
    if (players.length) await must(db.from('af_players').insert(players.map((p) => ({ team_id: t.id, player_id: p.id, name: p.name, age: p.age, number: p.number, position: p.position }))));
    await must(db.from('af_teams').update({ squad_at: new Date().toISOString() }).eq('id', t.id));
    out.players += players.length;
  }
  return out;
}

async function must(q: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await q;
  if (error) throw new Error(error.message);
}
