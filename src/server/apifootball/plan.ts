// Pure helpers (unit tested).
export interface AfStatus {
  subscription?: { plan?: string; active?: boolean; end?: string };
  requests?: { current?: number; limit_day?: number };
}

export const AF_LEAGUES = [
  { id: 383, name: 'ליגת העל' },
  { id: 382, name: 'ליגה לאומית' },
  { id: 39, name: 'פרמייר ליג' },
  { id: 140, name: 'ספרדית ראשונה' },
  { id: 135, name: 'איטלקית ראשונה' },
  { id: 78, name: 'גרמנית ראשונה' },
  { id: 61, name: 'צרפתית ראשונה' },
] as const;

export const isPaidPlan = (plan: string) => plan !== 'unknown' && plan.toLowerCase() !== 'free';

/** API-Football names a season by its first year; European and Israeli seasons start in July/August. */
export const currentSeasonYear = (d = new Date()) => (d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);

export function pickTeams(list: { team: { id: number; name: string } }[], league_id: number, season: number) {
  return list.map((x) => ({ id: x.team.id, name: x.team.name, league_id, season }));
}

export const FINISHED = ['FT', 'AET', 'PEN'];

export const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

export interface AfFixture {
  fixture: { id: number; date: string | null; status: { short: string } };
  teams: { home: { id: number; name: string }; away: { id: number; name: string } };
  goals: { home: number | null; away: number | null };
}

export const mapFixture = (f: AfFixture, league_id: number, season: number) => ({
  id: f.fixture.id, league_id, season, kickoff_at: f.fixture.date, status: f.fixture.status.short,
  home_id: f.teams.home.id, away_id: f.teams.away.id, home_name: f.teams.home.name, away_name: f.teams.away.name,
  home_goals: f.goals.home, away_goals: f.goals.away,
});

export interface AfInjury {
  player: { id: number | null; name: string | null; type: string | null; reason: string | null };
  team: { id: number; name: string };
  fixture: { date: string | null };
}

/** One row per player, team and match day; rows without a player or a date are dropped, not guessed. */
export function mapInjuries(list: AfInjury[]) {
  const rows = list.flatMap((x) => (x.player.id && x.player.name && x.fixture.date
    ? [{ player_id: x.player.id, team_id: x.team.id, day: x.fixture.date.slice(0, 10), player_name: x.player.name, team_name: x.team.name, type: x.player.type, reason: x.player.reason }]
    : []));
  return [...new Map(rows.map((r) => [`${r.player_id}:${r.team_id}:${r.day}`, r])).values()];
}

type TeamPlayers = { team: { id: number }; players: { player: { id: number | null }; statistics?: { games?: { minutes?: number | null } }[] }[] };

/** Compact minutes table from a fixture's player statistics. */
export const mapMinutes = (teams: unknown): [number, number, number][] =>
  (Array.isArray(teams) ? (teams as TeamPlayers[]) : []).flatMap((t) =>
    t.players.flatMap((p) => (p.player.id ? [[t.team.id, p.player.id, p.statistics?.[0]?.games?.minutes ?? 0] as [number, number, number]] : [])));
