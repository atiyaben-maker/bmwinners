// Pure maths for the realistic map: market margin removal (Shin), Dixon–Coles, log-linear pooling, RPS.
// No I/O here – everything is unit-tested in math.test.ts.

export type P3 = [number, number, number];

export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

export function norm3(p: readonly number[]): P3 {
  const s = p[0] + p[1] + p[2];
  return [p[0] / s, p[1] / s, p[2] / s];
}

/**
 * Shin (1993) margin removal for one 1X2 market. Returns fair probabilities that sum to 1.
 * Falls back to proportional normalisation when the book has no margin (B ≤ 1).
 */
export function shin(odds: readonly number[]): P3 | null {
  if (odds.length !== 3 || odds.some((o) => !(o > 1))) return null;
  const pi = odds.map((o) => 1 / o);
  const B = sum(pi);
  if (B <= 1.0000001) return norm3(pi);
  const probs = (z: number) => pi.map((p) => (Math.sqrt(z * z + (4 * (1 - z) * p * p) / B) - z) / (2 * (1 - z)));
  let lo = 0;
  let hi = 0.4;
  for (let i = 0; i < 80; i++) {
    const z = (lo + hi) / 2;
    if (sum(probs(z)) > 1) lo = z;
    else hi = z;
  }
  return norm3(probs((lo + hi) / 2));
}

export interface HistMatch {
  date: number; // epoch ms
  home: string;
  away: string;
  hg: number;
  ag: number;
}

export interface DCModel {
  attack: Map<string, number>;
  defence: Map<string, number>;
  games: Map<string, number>; // weighted games per team (for data quality)
  home: number; // log home advantage
  mu: number; // log baseline goals
  rho: number;
  n: number; // matches used
}

const DAY = 86_400_000;

function tau(x: number, y: number, l: number, m: number, rho: number): number {
  if (x === 0 && y === 0) return 1 - l * m * rho;
  if (x === 0 && y === 1) return 1 + l * rho;
  if (x === 1 && y === 0) return 1 + m * rho;
  if (x === 1 && y === 1) return 1 - rho;
  return 1;
}

/**
 * Fits a time-weighted Dixon–Coles model (xi = decay per day) on matches played before `asOf`.
 * Ratings are shrunk toward the league mean with `prior` pseudo-games (partial pooling), so a team
 * with a handful of matches never gets an extreme rating.
 */
export function fitDixonColes(matches: readonly HistMatch[], asOf: number, xi = 0.0019, prior = 3): DCModel | null {
  const ms = matches.filter((m) => m.date < asOf && Number.isFinite(m.hg) && Number.isFinite(m.ag));
  if (ms.length < 40) return null;
  const w = ms.map((m) => Math.exp((-xi * (asOf - m.date)) / DAY));
  const teams = [...new Set(ms.flatMap((m) => [m.home, m.away]))];
  const att = new Map(teams.map((t) => [t, 0]));
  const def = new Map(teams.map((t) => [t, 0]));
  const W = sum(w);
  const meanHome = sum(ms.map((m, i) => w[i] * m.hg)) / W;
  const meanAway = sum(ms.map((m, i) => w[i] * m.ag)) / W;
  let mu = Math.log(Math.max(0.2, Math.sqrt(meanHome * meanAway)));
  let home = Math.log(Math.max(0.2, meanHome) / Math.max(0.2, meanAway)) / 2;

  for (let it = 0; it < 60; it++) {
    // attack
    const num = new Map(teams.map((t) => [t, 0]));
    const den = new Map(teams.map((t) => [t, 0]));
    ms.forEach((m, i) => {
      num.set(m.home, num.get(m.home)! + w[i] * m.hg);
      den.set(m.home, den.get(m.home)! + w[i] * Math.exp(mu + home - def.get(m.away)!));
      num.set(m.away, num.get(m.away)! + w[i] * m.ag);
      den.set(m.away, den.get(m.away)! + w[i] * Math.exp(mu - def.get(m.home)!));
    });
    const base = Math.exp(mu);
    for (const t of teams) att.set(t, Math.log((num.get(t)! + prior * base) / (den.get(t)! + prior * base)));
    // defence (higher = better)
    const cn = new Map(teams.map((t) => [t, 0]));
    const cd = new Map(teams.map((t) => [t, 0]));
    ms.forEach((m, i) => {
      cn.set(m.home, cn.get(m.home)! + w[i] * m.ag);
      cd.set(m.home, cd.get(m.home)! + w[i] * Math.exp(mu + att.get(m.away)!));
      cn.set(m.away, cn.get(m.away)! + w[i] * m.hg);
      cd.set(m.away, cd.get(m.away)! + w[i] * Math.exp(mu + home + att.get(m.home)!));
    });
    for (const t of teams) def.set(t, -Math.log((cn.get(t)! + prior * base) / (cd.get(t)! + prior * base)));
    // centre and re-estimate mu, home
    const ma = sum([...att.values()]) / teams.length;
    const md = sum([...def.values()]) / teams.length;
    for (const t of teams) {
      att.set(t, att.get(t)! - ma);
      def.set(t, def.get(t)! - md);
    }
    let hn = 0, hd = 0, an = 0, ad = 0;
    ms.forEach((m, i) => {
      hn += w[i] * m.hg;
      hd += w[i] * Math.exp(att.get(m.home)! - def.get(m.away)!);
      an += w[i] * m.ag;
      ad += w[i] * Math.exp(att.get(m.away)! - def.get(m.home)!);
    });
    mu = Math.log(an / ad);
    home = Math.log(hn / hd) - mu;
  }

  // rho by 1-D search on the weighted DC likelihood of the low scores
  let bestRho = 0;
  let best = -Infinity;
  for (let rho = -0.2; rho <= 0.1001; rho += 0.005) {
    let ll = 0;
    ms.forEach((m, i) => {
      if (m.hg > 1 || m.ag > 1) return;
      const l = Math.exp(mu + home + att.get(m.home)! - def.get(m.away)!);
      const g = Math.exp(mu + att.get(m.away)! - def.get(m.home)!);
      const t = tau(m.hg, m.ag, l, g, rho);
      if (t > 0) ll += w[i] * Math.log(t);
      else ll -= 1e6;
    });
    if (ll > best) {
      best = ll;
      bestRho = rho;
    }
  }

  const games = new Map(teams.map((t) => [t, 0]));
  ms.forEach((m, i) => {
    games.set(m.home, games.get(m.home)! + w[i]);
    games.set(m.away, games.get(m.away)! + w[i]);
  });
  return { attack: att, defence: def, games, home, mu, rho: bestRho, n: ms.length };
}

const fact = (n: number): number => (n < 2 ? 1 : n * fact(n - 1));
const pois = (k: number, l: number) => (Math.exp(-l) * l ** k) / fact(k);

/** 1X2 probabilities from a fitted model; null when either team is unknown to the model. */
export function dcProbs(model: DCModel, home: string, away: string, factors: [number, number] = [1, 1]): { p: P3; lambdaH: number; lambdaA: number } | null {
  if (!model.attack.has(home) || !model.attack.has(away)) return null;
  const l = factors[0] * Math.exp(model.mu + model.home + model.attack.get(home)! - model.defence.get(away)!);
  const g = factors[1] * Math.exp(model.mu + model.attack.get(away)! - model.defence.get(home)!);
  return { p: probsFromRates(l, g, model.rho), lambdaH: l, lambdaA: g };
}

/** 1X2 probabilities for given expected goals. */
export function probsFromRates(l: number, g: number, rho: number): P3 {
  let p1 = 0, px = 0, p2 = 0;
  for (let x = 0; x <= 10; x++)
    for (let y = 0; y <= 10; y++) {
      const v = tau(x, y, l, g, rho) * pois(x, l) * pois(y, g);
      if (x > y) p1 += v;
      else if (x === y) px += v;
      else p2 += v;
    }
  return norm3([p1, px, p2]);
}

/** Log-linear (geometric) pooling of probability vectors with weights. */
export function logPool(parts: { p: readonly number[]; w: number }[]): P3 {
  const live = parts.filter((x) => x.w > 0);
  const W = sum(live.map((x) => x.w));
  const lg = [0, 1, 2].map((k) => sum(live.map((x) => (x.w / W) * Math.log(Math.max(1e-9, x.p[k])))));
  return norm3(lg.map(Math.exp));
}

/** Ranked probability score for an ordered 1/X/2 outcome (lower is better). */
export function rps(p: readonly number[], outcome: 0 | 1 | 2): number {
  const o = [0, 0, 0];
  o[outcome] = 1;
  const c1 = p[0] - o[0];
  const c2 = p[0] + p[1] - (o[0] + o[1]);
  return (c1 * c1 + c2 * c2) / 2;
}
