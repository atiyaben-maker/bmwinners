import { describe, expect, it } from 'vitest';
import { absenceFactors, missingShare } from './absences';
import { calibrate, type CalMatch } from './calibrate';

const inj = (player_id: number, type = 'Missing Fixture') => ({ player_id, player_name: `P${player_id}`, type, reason: null });

describe('absences', () => {
  const recent = [new Map([[1, 90], [2, 45]]), new Map([[1, 90]]), new Map([[1, 90], [2, 45]])];
  it('weighs players by recent minutes and halves doubtful ones', () => {
    expect(missingShare([inj(1), inj(2, 'Questionable'), inj(3)], recent).total).toBeCloseTo(1.17, 2);
  });
  it('ignores a team without enough history', () => expect(missingShare([inj(1)], recent.slice(0, 2)).total).toBe(0));
  it('lowers the goals of the weakened side only when there is a strength', () => {
    expect(absenceFactors(0, 3, 0)).toEqual([1, 1]);
    expect(absenceFactors(0.05, 3, 0)[0]).toBeLessThan(1);
  });
  it('keeps the strength at zero when absences carry no information', () => {
    const ms: CalMatch[] = Array.from({ length: 300 }, (_, i) => ({ date: Date.UTC(2025, 7, 1) + i * 86_400_000, home: `t${i % 10}`, away: `t${(i + 3) % 10}`, hg: (i * 7) % 3, ag: (i * 5) % 2, missingHome: 0, missingAway: 0 }));
    const r = calibrate([ms]);
    expect(r.tested).toBeGreaterThan(50);
    expect(r.beta).toBe(0);
  });
});
