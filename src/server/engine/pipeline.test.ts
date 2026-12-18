import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/server/admin', () => ({ logEvent: async () => {} }));

const { israelToUtc, predictMatch } = await import('./pipeline');
const { fitDixonColes } = await import('./math');

describe('israelToUtc', () => {
  it('handles winter (UTC+2) and summer (UTC+3)', () => {
    expect(israelToUtc('2026-12-19T15:54:00.000')).toBe('2026-12-19T13:54:00.000Z');
    expect(israelToUtc('2026-07-04T20:00:00')).toBe('2026-07-04T17:00:00.000Z');
  });
});

describe('predictMatch', () => {
  const row = { round_id: 1, row_no: 7, form_home: 'נוטינגהאם פורסט', form_away: 'אברטון', league_label: 'פרמייר ליג', kickoff_at: null, br_id: 'x', result: null };
  const day = Date.UTC(2026, 0, 1);
  const hist = Array.from({ length: 120 }, (_, i) => ({
    date: day + i * 86400e3,
    home: ["Nott'm Forest", 'Everton', 'Arsenal', 'Fulham'][i % 4],
    away: ['Everton', 'Arsenal', 'Fulham', "Nott'm Forest"][i % 4],
    hg: i % 3,
    ag: (i + 1) % 2,
  }));
  const models = new Map([['E0', fitDixonColes(hist, day + 200 * 86400e3)]]);

  it('pools market and model and is ready', () => {
    const p = predictMatch(row, [2.1, 3.1, 3.25], models);
    expect(p.market).not.toBeNull();
    expect(p.model).not.toBeNull();
    expect(p.status).toBe('ready');
    expect(p.combined.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });
  it('falls back to the market alone for unknown names', () => {
    const p = predictMatch({ ...row, form_home: 'קבוצה לא מוכרת' }, [2.1, 3.1, 3.25], models);
    expect(p.model).toBeNull();
    expect(p.status).toBe('low_confidence');
    expect(p.features.unresolved).toEqual({ home: 'קבוצה לא מוכרת', away: null });
  });
  it('blocks a real forecast when nothing is available', () => {
    const p = predictMatch({ ...row, league_label: 'ליגה לאומית' }, null, models);
    expect(p.status).toBe('insufficient_data');
    expect(p.combined).toEqual([0.365, 0.308, 0.327]);
  });
});
