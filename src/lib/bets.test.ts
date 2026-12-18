import { describe, expect, it } from 'vitest';
import { byKind, byMonth, columnHits, parlaySettle, totals, w16Settle, type BetRow } from './bets';

const b = (p: Partial<BetRow>): BetRow => ({ id: 1, kind: 'w16', placedOn: '2026-12-12', roundId: null, details: '', stake: 60, odds: null, hits: null, legs: null, legsHit: null, payout: null, status: 'open', createdByEmail: null, ...p });

describe('bets ledger', () => {
  it('totals count settled bets for net and return, open stake in staked', () => {
    const t = totals([b({ status: 'won', payout: 390 }), b({ status: 'lost', payout: 0 }), b({ status: 'open' }), b({ status: 'void', stake: 999 })]);
    expect(t).toMatchObject({ count: 3, staked: 180, returned: 390, settledStake: 120, net: 270, wins: 1 });
    expect(t.returnPct).toBeCloseTo(3.25);
  });
  it('months are calendar months ending at today', () => {
    const m = byMonth([b({ placedOn: '2026-12-05', status: 'won', payout: 100 }), b({ placedOn: '2026-07-01' })], '2026-12-18', 6);
    expect(m.map((x) => x.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(m.at(-1)).toEqual({ key: '2026-12', staked: 60, returned: 100 });
    expect(m[0].staked).toBe(60);
  });
  it('splits by kind', () => {
    expect(byKind([b({ kind: 'line', stake: 50 })]).line.staked).toBe(50);
  });
  it('column hits treat cancelled matches as hits', () => {
    const res = '1X21X21X21X21X21'.split('') as ('1' | 'X' | '2')[];
    expect(columnHits('1X21X21X21X21X21', res)).toBe(16);
    const r2 = [...res] as (('1' | 'X' | '2') | null)[];
    r2[0] = null;
    expect(columnHits('2X21X21X21X21X21', r2)).toBe(16);
    expect(columnHits('2221X21X21X21X21', res)).toBe(14);
  });
  it('Winner 16 payout sums tiers over columns', () => {
    const res = '1111111111111111'.split('') as '1'[];
    const s = w16Settle(['1111111111111111', '1111111111111X22', '2222222222222222'], res, { 16: 1000000, 13: 390 });
    expect(s).toEqual({ hits: 16, payout: 1000390 });
  });
  it('parlay: open, lost early, won', () => {
    expect(parlaySettle([{ pick: '1', result: '1' }, { pick: '2', result: null }], 3, 50).status).toBe('open');
    expect(parlaySettle([{ pick: '1', result: 'X' }, { pick: '2', result: null }], 3, 50)).toEqual({ status: 'lost', legsHit: 0, payout: 0 });
    expect(parlaySettle([{ pick: '1', result: '1' }, { pick: '2', result: '2' }], 4.85, 50)).toEqual({ status: 'won', legsHit: 2, payout: 242.5 });
  });
});
