import { describe, expect, it } from 'vitest';
import { currentSeasonYear, isPaidPlan } from './plan';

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
