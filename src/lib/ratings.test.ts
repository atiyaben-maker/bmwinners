import { describe, expect, it } from 'vitest';
import { elo, table, type Result } from './ratings';

// Synthetic fixtures: test input only, never shown in the app.
const m = (day: number, home: string, away: string, hg: number, ag: number, season = '2627'): Result => ({ date: day, home, away, hg, ag, season });

describe('table', () => {
  const t = table([m(1, 'A', 'B', 1, 0, '2526'), m(2, 'A', 'B', 2, 0), m(3, 'B', 'C', 1, 1)], '2627');
  it('counts only the requested season', () => {
    expect(t.find((r) => r.team === 'A')).toMatchObject({ played: 1, w: 1, gf: 2, ga: 0, points: 3, home: [1, 0, 0] });
    expect(t.find((r) => r.team === 'B')).toMatchObject({ played: 2, d: 1, l: 1, points: 1, form: ['L', 'D'] });
  });
  it('flags a team with no previous-season matches', () => {
    expect(t.find((r) => r.team === 'C')!.newcomer).toBe(true);
    expect(t.find((r) => r.team === 'A')!.newcomer).toBe(false);
  });
});

describe('elo', () => {
  it('is zero-sum and rewards the winner', () => {
    const r = elo([m(1, 'A', 'B', 3, 0)]);
    expect(r.get('A')!).toBeGreaterThan(1500);
    expect(r.get('A')! + r.get('B')!).toBeCloseTo(3000);
  });
});
