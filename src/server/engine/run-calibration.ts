import 'server-only';
import type { Admin } from '@/server/admin';
import { missingShare, type Injury, type Minutes } from './absences';
import { finishedFixtures, pages, teamMinutes } from './af-data';
import { FD_TO_AF } from './af-names';
import { calibrate, type CalMatch } from './calibrate';
import { fetchHistory } from './footballData';
import { shin, type P3 } from './math';

const EUROPE = [39, 140, 135, 78, 61];
const ISRAEL = [383, 382];
const DIVS = ['E0', 'SP1', 'I1', 'D1', 'F1'];
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export async function runCalibration(db: Admin) {
  const fixtures = await finishedFixtures(db, [...EUROPE, ...ISRAEL], true);
  const injuries = await pages<Injury & { team_id: number; day: string }>((a, b) =>
    db.from('af_injuries').select('player_id,player_name,type,reason,team_id,day').order('day').order('player_id').order('team_id').range(a, b));
  const byMatch = new Map<string, Injury[]>();
  for (const i of injuries) (byMatch.get(`${i.team_id}:${i.day}`) ?? byMatch.set(`${i.team_id}:${i.day}`, []).get(`${i.team_id}:${i.day}`)!).push(i);

  // closing odds (Europe only), to see the effect on the blend that drives the recommendation
  const market = new Map<string, P3>();
  for (const div of DIVS) {
    for (const x of await fetchHistory(div).catch(() => [])) {
      const h = FD_TO_AF[x.home];
      const a = FD_TO_AF[x.away];
      const p = x.closing ? shin(x.closing) : null;
      if (h && a && p) market.set(`${h}|${a}|${day(x.date)}`, p);
    }
  }

  const recent = new Map<number, Minutes[]>(); // newest first, filled as we move forward in time
  const byLeague = new Map<number, CalMatch[]>();
  for (const f of fixtures) {
    const date = Date.parse(f.kickoff_at);
    const [mh, ma] = [f.home_id, f.away_id].map((t) => missingShare(byMatch.get(`${t}:${day(date)}`) ?? [], recent.get(t) ?? []).total);
    const list = byLeague.get(f.league_id) ?? byLeague.set(f.league_id, []).get(f.league_id)!;
    list.push({ date, home: String(f.home_id), away: String(f.away_id), hg: f.home_goals, ag: f.away_goals, missingHome: mh, missingAway: ma, market: market.get(`${f.home_id}|${f.away_id}|${day(date)}`) ?? null });
    if (f.minutes?.length) for (const t of [f.home_id, f.away_id]) recent.set(t, [teamMinutes(f, t), ...(recent.get(t) ?? [])].slice(0, 10));
  }
  const group = (ids: number[]) => calibrate(ids.map((id) => byLeague.get(id) ?? []));
  return { europe: group(EUROPE), israel: group(ISRAEL) };
}
