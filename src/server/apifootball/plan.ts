// Pure helpers (unit tested).
export interface AfStatus {
  subscription?: { plan?: string; active?: boolean };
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

type AfLeague = {
  league: { id: number };
  seasons: { year: number; coverage: { injuries: boolean; standings: boolean; players: boolean; fixtures: { events: boolean; lineups: boolean; statistics_players: boolean } } }[];
};

/** What the provider says it covers this season in the two Israeli leagues, as compact flags. */
export function israelCoverage(list: AfLeague[], year: number) {
  return AF_LEAGUES.filter((l) => l.id === 383 || l.id === 382).map(({ id }) => {
    const c = list.find((x) => x.league.id === id)?.seasons.find((s) => s.year === year)?.coverage;
    if (!c) return { id, season: year, listed: false };
    const yes = Object.entries({ injuries: c.injuries, standings: c.standings, players: c.players, events: c.fixtures.events, lineups: c.fixtures.lineups, playerStats: c.fixtures.statistics_players });
    return { id, season: year, listed: true, has: yes.filter((e) => e[1]).map((e) => e[0]), missing: yes.filter((e) => !e[1]).map((e) => e[0]) };
  });
}
