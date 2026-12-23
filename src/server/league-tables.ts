import 'server-only';
import { cacheLife } from 'next/cache';
import { table, type TeamRow } from '@/lib/ratings';
import { fetchSeason, previousSeason, seasonCode } from './engine/footballData';
import { hebrewName } from './engine/leagues';

export interface LeagueTable {
  season: string;
  lastMatch: number | null;
  rows: TeamRow[];
}

// Public data (football-data.co.uk), identical for every viewer, so it is safe to cache.
async function load(div: string, season: string): Promise<LeagueTable> {
  'use cache';
  cacheLife('hours');
  const [prev, cur] = await Promise.all([fetchSeason(div, previousSeason(season)), fetchSeason(div, season)]);
  const rows = table([...prev, ...cur], season).map((r) => ({ ...r, team: hebrewName(div, r.team) }));
  return { season, rows, lastMatch: cur.length ? Math.max(...cur.map((m) => m.date)) : null };
}

/** null = the source could not be read right now; the screen says so instead of showing anything else. */
export async function leagueTable(div: string): Promise<LeagueTable | null> {
  try {
    return await load(div, seasonCode());
  } catch {
    return null;
  }
}
