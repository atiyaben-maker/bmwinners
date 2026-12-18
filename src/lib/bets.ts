// Pure bet-ledger arithmetic: totals, months, kinds, Winner 16 hits and prizes, parlay settlement.

export type BetKind = 'w16' | 'line' | 'manual';
export type BetStatus = 'open' | 'won' | 'lost' | 'void';
export type Mark = '1' | 'X' | '2';

export interface BetRow {
  id: number;
  kind: BetKind;
  placedOn: string; // YYYY-MM-DD
  roundId: number | null;
  details: string;
  stake: number;
  odds: number | null;
  hits: number | null;
  legs: number | null;
  legsHit: number | null;
  payout: number | null;
  status: BetStatus;
  createdByEmail: string | null;
}

export const KIND_LABEL: Record<BetKind, string> = { w16: 'ווינר 16', line: 'ווינר ליין', manual: 'ידני / לייב' };
export const STATUS_LABEL: Record<BetStatus, string> = { open: 'פתוח', won: 'זכייה', lost: 'הפסד', void: 'בוטל' };

export interface Totals {
  count: number;
  staked: number; // settled + open, void excluded
  returned: number;
  net: number; // returned − staked over settled bets only
  settledStake: number;
  wins: number;
  returnPct: number | null; // returned / settledStake
}

const counted = (b: BetRow) => b.status !== 'void';
const settled = (b: BetRow) => b.status === 'won' || b.status === 'lost';

export function totals(bets: BetRow[]): Totals {
  const live = bets.filter(counted);
  const done = live.filter(settled);
  const staked = live.reduce((a, b) => a + b.stake, 0);
  const settledStake = done.reduce((a, b) => a + b.stake, 0);
  const returned = done.reduce((a, b) => a + (b.payout ?? 0), 0);
  return {
    count: live.length,
    staked,
    returned,
    net: returned - settledStake,
    settledStake,
    wins: done.filter((b) => b.status === 'won').length,
    returnPct: settledStake > 0 ? returned / settledStake : null,
  };
}

/** Last `n` calendar months (oldest first) with stake and return; months come from placedOn. */
export function byMonth(bets: BetRow[], today: string, n = 6): { key: string; staked: number; returned: number }[] {
  const [y, m] = today.split('-').map(Number);
  const keys = Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
  return keys.map((key) => {
    const mine = bets.filter((b) => counted(b) && b.placedOn.startsWith(key));
    return { key, staked: mine.reduce((a, b) => a + b.stake, 0), returned: mine.reduce((a, b) => a + (settled(b) ? b.payout ?? 0 : 0), 0) };
  });
}

export function byKind(bets: BetRow[]): Record<BetKind, Totals> {
  return {
    w16: totals(bets.filter((b) => b.kind === 'w16')),
    line: totals(bets.filter((b) => b.kind === 'line')),
    manual: totals(bets.filter((b) => b.kind === 'manual')),
  };
}

/** Hits of one 16-mark column against results; null results (cancelled) count as hits (regulations §15). */
export function columnHits(marks: string, results: (Mark | null)[]): number {
  let h = 0;
  for (let i = 0; i < 16; i++) if (results[i] === null || marks[i] === results[i]) h++;
  return h;
}

/** Best column and total prize: each column that reaches a tier wins that tier's per-winner amount. */
export function w16Settle(columns: string[], results: (Mark | null)[], prizeByHits: Record<number, number>) {
  let best = 0;
  let payout = 0;
  for (const c of columns) {
    const h = columnHits(c, results);
    best = Math.max(best, h);
    payout += prizeByHits[h] ?? 0;
  }
  return { hits: best, payout };
}

/** A parlay wins only when every leg hits; open while any leg has no result. */
export function parlaySettle(legs: { pick: Mark; result: Mark | null }[], odds: number | null, stake: number) {
  const known = legs.filter((l) => l.result);
  const hit = known.filter((l) => l.result === l.pick).length;
  if (known.length < legs.length && hit === known.length) return { status: 'open' as const, legsHit: hit, payout: null };
  const won = hit === legs.length;
  return { status: won ? ('won' as const) : ('lost' as const), legsHit: hit, payout: won && odds ? Math.round(stake * odds * 100) / 100 : 0 };
}
