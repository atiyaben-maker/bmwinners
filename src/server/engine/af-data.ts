import 'server-only';
import { FINISHED } from '@/server/apifootball/plan';
import type { Admin } from '@/server/admin';
import type { Injury, Minutes } from './absences';

/** PostgREST returns at most 1000 rows per request. */
export async function pages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, size = 1000) {
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await query(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

export interface AfRow {
  id: number;
  league_id: number;
  kickoff_at: string;
  home_id: number;
  away_id: number;
  home_goals: number;
  away_goals: number;
  minutes?: [number, number, number][] | null;
}

/** Finished matches with a score, oldest first. */
export const finishedFixtures = (db: Admin, leagues: number[], withMinutes = false) =>
  pages<AfRow>(
    (a, b) =>
      db.from('af_fixtures').select(`id,league_id,kickoff_at,home_id,away_id,home_goals,away_goals${withMinutes ? ',minutes' : ''}`)
        .in('league_id', leagues).in('status', FINISHED).not('home_goals', 'is', null).order('kickoff_at').order('id').range(a, b) as unknown as PromiseLike<{ data: AfRow[] | null; error: { message: string } | null }>,
    withMinutes ? 500 : 1000,
  );

export const teamMinutes = (f: AfRow, team: number): Minutes => new Map((f.minutes ?? []).filter((m) => m[0] === team).map((m) => [m[1], m[2]]));

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Injuries reported for this team around the match day, and its recent playing time. */
export async function teamContext(db: Admin, team: number, kickoff: number): Promise<{ injuries: Injury[]; recent: Minutes[] }> {
  const { data: inj, error } = await db.from('af_injuries').select('player_id,player_name,type,reason,day').eq('team_id', team)
    .gte('day', day(kickoff - 86_400_000)).lte('day', day(kickoff + 86_400_000));
  if (error) throw new Error(`af_injuries: ${error.message}`);
  const { data: fx, error: e2 } = await db.from('af_fixtures').select('id,home_id,away_id,minutes').or(`home_id.eq.${team},away_id.eq.${team}`)
    .lt('kickoff_at', new Date(kickoff).toISOString()).not('minutes', 'is', null).order('kickoff_at', { ascending: false }).limit(10);
  if (e2) throw new Error(`af_fixtures: ${e2.message}`);
  return { injuries: inj ?? [], recent: (fx ?? []).map((f) => teamMinutes(f as AfRow, team)) };
}
