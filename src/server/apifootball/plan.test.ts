import { describe, expect, it } from 'vitest';
import { chunks, currentSeasonYear, isPaidPlan, mapInjuries } from './plan';

describe('api-football plan gate', () => {
  it('imports only on a paid plan', () => {
    expect(isPaidPlan('Free')).toBe(false);
    expect(isPaidPlan('unknown')).toBe(false);
    expect(isPaidPlan('Pro')).toBe(true);
  });
  it('names the season by its first year', () => {
    expect(currentSeasonYear(new Date('2026-12-23'))).toBe(2026);
    expect(currentSeasonYear(new Date('2027-03-01'))).toBe(2026);
  });
});

describe('import helpers', () => {
  it('chunks ids', () => expect(chunks([1, 2, 3], 2)).toEqual([[1, 2], [3]]));
  it('dedupes injuries and drops incomplete rows', () => {
    const x = { player: { id: 1, name: 'P', type: null, reason: null }, team: { id: 2, name: 'T' }, fixture: { date: '2026-09-01T18:00:00+00:00' } };
    expect(mapInjuries([x, x, { ...x, fixture: { date: null } }])).toHaveLength(1);
  });
});
