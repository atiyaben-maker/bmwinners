// League table, form and Elo computed only from finished matches. No estimates, no filled-in values.
export interface Result {
  date: number;
  home: string;
  away: string;
  hg: number;
  ag: number;
  season: string;
}

export interface TeamRow {
  team: string;
  played: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  points: number;
  home: [number, number, number]; // w, d, l
  away: [number, number, number];
  form: ('W' | 'D' | 'L')[]; // oldest → newest, last 5
  elo: number;
  newcomer: boolean; // no matches in the previous season we loaded → Elo is less reliable
}

const BASE = 1500;
const K = 20;
const HOME_ADV = 60;

/** Elo over all given matches (oldest first), with a goal-difference multiplier. */
export function elo(matches: Result[]): Map<string, number> {
  const r = new Map<string, number>();
  for (const m of [...matches].sort((a, b) => a.date - b.date)) {
    const h = r.get(m.home) ?? BASE;
    const a = r.get(m.away) ?? BASE;
    const expected = 1 / (1 + 10 ** ((a - h - HOME_ADV) / 400));
    const score = m.hg > m.ag ? 1 : m.hg === m.ag ? 0.5 : 0;
    const gd = Math.abs(m.hg - m.ag);
    const mult = gd <= 1 ? 1 : gd === 2 ? 1.5 : (11 + gd) / 8;
    const delta = K * mult * (score - expected);
    r.set(m.home, h + delta);
    r.set(m.away, a - delta);
  }
  return r;
}

/** Table of `season`, sorted by points → goal difference → goals for. Point deductions are not known. */
export function table(matches: Result[], season: string): TeamRow[] {
  const ratings = elo(matches);
  const before = new Set(matches.filter((m) => m.season !== season).flatMap((m) => [m.home, m.away]));
  const rows = new Map<string, TeamRow>();
  const row = (team: string) =>
    rows.get(team) ??
    rows
      .set(team, { team, played: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, points: 0, home: [0, 0, 0], away: [0, 0, 0], form: [], elo: Math.round(ratings.get(team) ?? BASE), newcomer: before.size > 0 && !before.has(team) })
      .get(team)!;
  for (const m of matches.filter((x) => x.season === season).sort((a, b) => a.date - b.date)) {
    for (const [team, gf, ga, side] of [[m.home, m.hg, m.ag, 'home'], [m.away, m.ag, m.hg, 'away']] as const) {
      const t = row(team);
      const i = gf > ga ? 0 : gf === ga ? 1 : 2;
      t.played++;
      t[(['w', 'd', 'l'] as const)[i]]++;
      t[side][i]++;
      t.gf += gf;
      t.ga += ga;
      t.points += [3, 1, 0][i];
      t.form = [...t.form, (['W', 'D', 'L'] as const)[i]].slice(-5);
    }
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.team.localeCompare(b.team));
}
