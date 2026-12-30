// Walk-forward back-test: does reported absence improve the goal model? Every prediction uses only
// matches played before it. The strength is chosen on the older 60% and judged on the newer 40%.
import { absenceFactors } from './absences';
import { dcProbs, fitDixonColes, logPool, probsFromRates, rps, type HistMatch, type P3 } from './math';

export interface CalMatch extends HistMatch {
  missingHome: number;
  missingAway: number;
  market?: P3 | null;
}

export const BETAS = [0, 0.01, 0.02, 0.03, 0.045, 0.06, 0.08];
const BASE: P3 = [0.371, 0.286, 0.343];
const MIN_GAIN = 0.0002;

interface Row { m: CalMatch; l: number; g: number; rho: number; o: 0 | 1 | 2 }

function walk(league: CalMatch[], minTrain: number): Row[] {
  const ms = [...league].sort((a, b) => a.date - b.date);
  const out: Row[] = [];
  let model: ReturnType<typeof fitDixonColes> = null;
  let fittedAt = 0;
  for (let i = minTrain; i < ms.length; i++) {
    const m = ms[i];
    if (!model || m.date - fittedAt > 7 * 86_400_000) {
      model = fitDixonColes(ms.slice(0, i), m.date);
      fittedAt = m.date;
    }
    if (!model) continue;
    const r = dcProbs(model, m.home, m.away);
    if (r) out.push({ m, l: r.lambdaH, g: r.lambdaA, rho: model.rho, o: m.hg > m.ag ? 0 : m.hg === m.ag ? 1 : 2 });
  }
  return out;
}

const probs = (r: Row, beta: number) => {
  const [fh, fa] = absenceFactors(beta, r.m.missingHome, r.m.missingAway);
  return probsFromRates(r.l * fh, r.g * fa, r.rho);
};
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 1e5) / 1e5 : null);

export interface CalReport {
  matches: number;
  tested: number;
  beta: number; // the strength to use: 0 unless it beat "ignore absences" on the unseen part
  tried: number;
  rpsBase: number | null;
  rpsModel: number | null;
  rpsWithAbsences: number | null;
  withMarket: { n: number; market: number | null; blend: number | null; blendWithAbsences: number | null };
}

export function calibrate(leagues: CalMatch[][], minTrain = 100): CalReport {
  const rows = leagues.flatMap((l) => walk(l, minTrain)).sort((a, b) => a.m.date - b.m.date);
  const cut = Math.floor(rows.length * 0.6);
  const train = rows.slice(0, cut);
  const test = rows.slice(cut);
  const score = (set: Row[], beta: number) => mean(set.map((r) => rps(probs(r, beta), r.o)));
  const tried = [...BETAS].sort((a, b) => (score(train, a) ?? 1) - (score(train, b) ?? 1))[0];
  const without = score(test, 0);
  const withIt = score(test, tried);
  const beta = tried > 0 && without != null && withIt != null && without - withIt >= MIN_GAIN ? tried : 0;
  const mk = test.filter((r) => r.m.market);
  const blend = (r: Row, b: number) => logPool([{ p: r.m.market!, w: 0.7 }, { p: probs(r, b), w: 0.3 }]);
  return {
    matches: rows.length,
    tested: test.length,
    beta,
    tried,
    rpsBase: mean(test.map((r) => rps(BASE, r.o))),
    rpsModel: without,
    rpsWithAbsences: withIt,
    withMarket: {
      n: mk.length,
      market: mean(mk.map((r) => rps(r.m.market!, r.o))),
      blend: mean(mk.map((r) => rps(blend(r, 0), r.o))),
      blendWithAbsences: mean(mk.map((r) => rps(blend(r, tried), r.o))),
    },
  };
}
