// How much of a team's usual playing time is reported missing for a match. Pure, so it can be back-tested.

export interface Injury {
  player_id: number;
  player_name: string;
  type: string | null;
  reason: string | null;
}
/** One finished match of the team: player id → minutes played. */
export type Minutes = Map<number, number>;

export const RECENT = 10;

export interface Missing {
  total: number; // in "full-time players": 1 = one ever-present player is out
  players: { name: string; share: number; type: string | null; reason: string | null }[];
}

/** `recent` = the team's last matches before the game. A long-term absentee has no recent minutes, so he
 *  adds nothing: the team's results already reflect playing without him. */
export function missingShare(injuries: Injury[], recent: Minutes[]): Missing {
  const last = recent.slice(0, RECENT);
  if (last.length < 3) return { total: 0, players: [] };
  const seen = new Set<number>();
  const players = injuries.flatMap((i) => {
    if (seen.has(i.player_id)) return [];
    seen.add(i.player_id);
    const share = Math.min(1, last.reduce((a, m) => a + (m.get(i.player_id) ?? 0), 0) / (90 * last.length));
    return share > 0 ? [{ name: i.player_name, share: Math.round(share * 100) / 100, type: i.type, reason: i.reason }] : [];
  });
  const total = players.reduce((a, p) => a + p.share * (p.type === 'Questionable' ? 0.5 : 1), 0);
  return { total: Math.round(total * 100) / 100, players: players.sort((a, b) => b.share - a.share) };
}

/** Goal-rate multipliers [home, away] for a difference in missing players. */
export const absenceFactors = (beta: number, home: number, away: number): [number, number] => [
  Math.exp(-beta * (home - away)),
  Math.exp(-beta * (away - home)),
];
