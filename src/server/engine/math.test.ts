import { describe, expect, it } from 'vitest';
import { dcProbs, fitDixonColes, logPool, rps, shin, type HistMatch } from './math';

describe('shin', () => {
  it('removes the margin and sums to 1', () => {
    const p = shin([3.7, 3.5, 1.8])!;
    expect(p[0] + p[1] + p[2]).toBeCloseTo(1, 9);
    expect(p[2]).toBeGreaterThan(p[0]);
    // favourite gains relative to proportional (favourite–longshot bias correction)
    const prop = 1 / 1.8 / (1 / 3.7 + 1 / 3.5 + 1 / 1.8);
    expect(p[2]).toBeGreaterThan(prop);
  });
  it('rejects broken markets', () => {
    expect(shin([1, 3, 3])).toBeNull();
    expect(shin([2, 3])).toBeNull();
  });
});

describe('dixon-coles', () => {
  // synthetic league: team A strong, D weak, home advantage built in
  const strength: Record<string, number> = { A: 0.5, B: 0.15, C: -0.15, D: -0.5 };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const poisson = (l: number) => {
    let k = 0, p = Math.exp(-l), s = p;
    const u = rnd();
    while (u > s && k < 15) { k++; p *= l / k; s += p; }
    return k;
  };
  const ms: HistMatch[] = [];
  const teams = Object.keys(strength);
  let day = Date.UTC(2025, 7, 1);
  for (let r = 0; r < 30; r++)
    for (const h of teams)
      for (const a of teams) {
        if (h === a) continue;
        day += 3_600_000;
        ms.push({ date: day, home: h, away: a, hg: poisson(Math.exp(0.25 + strength[h] - strength[a] / 2)), ag: poisson(Math.exp(strength[a] - strength[h] / 2)) });
      }
  const model = fitDixonColes(ms, day + 1)!;

  it('ranks teams and finds home advantage', () => {
    expect(model.attack.get('A')!).toBeGreaterThan(model.attack.get('D')!);
    expect(model.home).toBeGreaterThan(0);
  });
  it('gives coherent 1X2 probabilities', () => {
    const r = dcProbs(model, 'A', 'D')!;
    expect(r.p[0] + r.p[1] + r.p[2]).toBeCloseTo(1, 9);
    expect(r.p[0]).toBeGreaterThan(0.6);
    expect(dcProbs(model, 'A', 'Z')).toBeNull();
  });
  it('needs enough history', () => {
    expect(fitDixonColes(ms.slice(0, 10), day + 1)).toBeNull();
  });
});

describe('pooling and RPS', () => {
  it('pools toward the heavier weight', () => {
    const p = logPool([{ p: [0.6, 0.25, 0.15], w: 0.7 }, { p: [0.3, 0.3, 0.4], w: 0.3 }]);
    expect(p[0] + p[1] + p[2]).toBeCloseTo(1, 9);
    expect(p[0]).toBeGreaterThan(0.45);
  });
  it('scores a perfect forecast as 0', () => {
    expect(rps([1, 0, 0], 0)).toBe(0);
    expect(rps([0, 0, 1], 0)).toBe(1);
  });
});
