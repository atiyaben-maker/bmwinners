import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { EmptyState, LoadingRegion } from '@/components/ui';
import { requireViewer } from '@/server/auth';
import { LEAGUES } from '@/server/engine/leagues';
import { historyStats } from '@/server/engine/history';
import { leagueTable } from '@/server/league-tables';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'מאגר מידע' };
type SP = Promise<Record<string, string | string[] | undefined>>;

const TABS = [['teams', 'קבוצות'], ['w16', 'ליגות בווינר 16'], ['players', 'שחקנים ופציעות']] as const;
const EURO = LEAGUES.filter((l) => l.fd).map((l) => ({ fd: l.fd!, code: l.code, label: l.winnerLabels[0] }));
const FORM = { W: ['נ', 'bg-ok-soft text-ok'], D: ['ת', 'bg-ground text-ink'], L: ['ה', 'bg-danger-soft text-danger'] } as const;

export default function DataPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[1.75rem] font-extrabold sm:text-3xl">מאגר מידע</h1>
        <p className="mt-1 max-w-prose text-ink-2">רק נתונים שהתקבלו ממקור אמיתי. מה שאין – כתוב שאין.</p>
      </div>
      <Suspense fallback={<LoadingRegion label="טוען את המאגר" rows={10} />}>
        <Data searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Data({ searchParams }: { searchParams: SP }) {
  const [sp, viewer] = await Promise.all([searchParams, requireViewer()]);
  const tab = TABS.some((t) => t[0] === sp.tab) ? String(sp.tab) : 'teams';
  const lg = EURO.find((l) => l.code === sp.lg) ?? EURO[0];
  const pill = (on: boolean) => `flex min-h-11 items-center rounded-lg px-4 text-sm ${on ? 'bg-surface font-bold shadow-sm' : 'text-ink-2'}`;
  return (
    <>
      <nav aria-label="תצוגות במאגר" className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-line p-1">
        {TABS.map(([id, l]) => (
          <Link key={id} href={`/data?tab=${id}`} scroll={false} aria-current={tab === id ? 'page' : undefined} className={pill(tab === id)}>{l}</Link>
        ))}
      </nav>
      {tab === 'teams' && (
        <>
          <nav aria-label="בחירת ליגה" className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-line p-1">
            {EURO.map((l) => (
              <Link key={l.code} href={`/data?tab=teams&lg=${l.code}`} scroll={false} aria-current={lg.code === l.code ? 'page' : undefined} className={pill(lg.code === l.code)}>{l.label}</Link>
            ))}
          </nav>
          <Teams fd={lg.fd} label={lg.label} />
          {viewer.mode === 'live' && <Israel />}
        </>
      )}
      {tab === 'w16' && (viewer.mode === 'live' ? <W16 /> : <EmptyState title="במצב דמו אין היסטוריה" />)}
      {tab === 'players' && (viewer.mode === 'live' ? <Players /> : <NoPlayers />)}
    </>
  );
}

async function Teams({ fd, label }: { fd: string; label: string }) {
  const t = await leagueTable(fd);
  if (!t || !t.rows.length) return <EmptyState title="לא ניתן לקרוא כרגע את התוצאות">המקור football-data.co.uk לא ענה. נסו שוב מאוחר יותר.</EmptyState>;
  const num = 'num px-2 py-2 text-center';
  return (
    <section aria-labelledby="t-h" className="min-w-0 rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="t-h" className="text-lg font-bold">{label} · עונת {`20${t.season.slice(0, 2)}/${t.season.slice(2)}`}</h2>
        {t.lastMatch && <span className="text-sm text-ink-2">משחק אחרון בנתונים: {new Intl.DateTimeFormat('he-IL', { timeZone: 'Europe/London', day: 'numeric', month: 'numeric', year: 'numeric' }).format(t.lastMatch)}</span>}
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`טבלת ${label}`}>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-ink-2">
            <tr className="border-b border-line">
              <th scope="col" className={num}>#</th>
              <th scope="col" className="px-2 py-2 text-start">קבוצה</th>
              {['מש׳', 'נ', 'ת', 'ה', 'שערים', 'נק׳', 'בית', 'חוץ', 'כושר (ישן ← חדש)', 'דירוג'].map((h) => (
                <th key={h} scope="col" className={num}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={r.team} className="border-b border-line last:border-0">
                <td className={num}>{i + 1}</td>
                <th scope="row" className="px-2 py-2 text-start font-bold">{r.team}</th>
                <td className={num}>{r.played}</td>
                <td className={num}>{r.w}</td>
                <td className={num}>{r.d}</td>
                <td className={num}>{r.l}</td>
                <td className={num} dir="ltr">{r.gf}:{r.ga}</td>
                <td className={`${num} font-bold`}>{r.points}</td>
                <td className={num} dir="ltr">{r.home.join('-')}</td>
                <td className={num} dir="ltr">{r.away.join('-')}</td>
                <td className={num}>
                  <span className="inline-flex gap-1">
                    {r.form.map((f, j) => (
                      <span key={j} className={`inline-grid size-6 place-items-center rounded text-xs font-bold ${FORM[f][1]}`}>{FORM[f][0]}</span>
                    ))}
                  </span>
                </td>
                <td className={num}>{r.elo}{r.newcomer ? '*' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-xs text-ink-2">
        מקור: football-data.co.uk. הטבלה מחושבת מתוצאות המשחקים, בלי הורדות נקודות. בית/חוץ: ניצחון-תיקו-הפסד. דירוג: Elo שחישבנו משתי העונות האחרונות; * עולה חדשה, פחות אמין.
      </p>
    </section>
  );
}

async function W16() {
  const s = await historyStats(await createClient());
  if (!s.rounds) return <EmptyState title="אין עדיין מחזורים בהיסטוריה" />;
  const rows = Object.entries(s.byLeague).sort((a, b) => b[1].n - a[1].n);
  const unknown = s.byLeague['לא ידוע']?.n ?? 0;
  const num = 'num px-3 py-2 text-center';
  return (
    <section aria-labelledby="w-h" className="rounded-2xl border border-line bg-surface">
      <h2 id="w-h" className="border-b border-line px-4 py-3 text-lg font-bold">התפלגות 1 / X / 2 לפי ליגה · {s.rounds} מחזורים</h2>
      <table className="w-full text-sm">
        <thead className="text-ink-2">
          <tr className="border-b border-line">
            <th scope="col" className="px-3 py-2 text-start">ליגה</th>
            {['משחקים', '1', 'X', '2'].map((h) => (<th key={h} scope="col" className={num}>{h}</th>))}
          </tr>
        </thead>
        <tbody>
          {[...rows, ['כל המשחקים', s.overall] as const].map(([l, c]) => (
            <tr key={l} className="border-b border-line last:border-0">
              <th scope="row" className="px-3 py-2 text-start font-bold">{l}</th>
              <td className={num}>{c.n}</td>
              <td className={num}>{c.p1}%</td>
              <td className={num}>{c.pX}%</td>
              <td className={num}>{c.p2}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {unknown > 0 && (
        <p className="border-t border-line px-4 py-3 text-xs text-ink-2">
          ב-{unknown} משחקים ({Math.round((unknown / s.overall.n) * 100)}%) שמות הקבוצות עוד לא זוהו, ולכן הם תחת &quot;לא ידוע&quot; והפילוח לפי ליגה חלקי.
        </p>
      )}
    </section>
  );
}

type Standing = { rank: number; team: { id: number; name: string }; points: number; goalsDiff: number; all: { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } } };

/** Israeli league tables exactly as API-Football reports them (split into groups late in the season). */
async function Israel() {
  const db = await createClient();
  const { data } = await db.from('af_standings').select('league_id,rows,updated_at').in('league_id', [383, 382]).order('season', { ascending: false });
  if (!data?.length) return <p className="text-sm text-ink-2">ליגת העל והליגה הלאומית: עדיין לא התקבלו נתונים מ-API-Football.</p>;
  const num = 'num px-2 py-2 text-center';
  return (
    <>
      {[383, 382].flatMap((id) => {
        const row = data.find((d) => d.league_id === id);
        return ((row?.rows ?? []) as Standing[][]).map((group, g) => (
          <section key={`${id}-${g}`} className="min-w-0 rounded-2xl border border-line bg-surface">
            <h2 className="border-b border-line px-4 py-3 text-lg font-bold">{id === 383 ? 'ליגת העל' : 'ליגה לאומית'}</h2>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`טבלה ${id} ${g}`}>
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-ink-2">
                  <tr className="border-b border-line">
                    <th scope="col" className={num}>#</th>
                    <th scope="col" className="px-2 py-2 text-start">קבוצה</th>
                    {['מש׳', 'נ', 'ת', 'ה', 'שערים', 'נק׳'].map((h) => (<th key={h} scope="col" className={num}>{h}</th>))}
                  </tr>
                </thead>
                <tbody>
                  {group.map((r) => (
                    <tr key={r.team.id} className="border-b border-line last:border-0">
                      <td className={num}>{r.rank}</td>
                      <th scope="row" className="px-2 py-2 text-start font-bold"><bdi>{r.team.name}</bdi></th>
                      <td className={num}>{r.all.played}</td>
                      <td className={num}>{r.all.win}</td>
                      <td className={num}>{r.all.draw}</td>
                      <td className={num}>{r.all.lose}</td>
                      <td className={num} dir="ltr">{r.all.goals.for}:{r.all.goals.against}</td>
                      <td className={`${num} font-bold`}>{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-line px-4 py-2 text-xs text-ink-2">מקור: API-Football.</p>
          </section>
        ));
      })}
    </>
  );
}

const NoPlayers = () => (
  <EmptyState title="אין עדיין נתוני שחקנים ופציעות">
    הנתונים מגיעים מ-API-Football ומתעדכנים כמה פעמים ביום. לליגות בישראל אין שם מידע על פציעות.
  </EmptyState>
);

async function Players() {
  const db = await createClient();
  // Before the first sync the tables may not exist yet; that reads the same as "no data".
  const [teams, injuries] = await Promise.all([
    db.from('af_teams').select('id,name,af_players(name,position,number)').order('name'),
    db.from('af_injuries').select('player_name,team_name,reason,day').gte('day', new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)).order('day', { ascending: false }).limit(300),
  ]);
  const withSquad = (teams.data ?? []).filter((t) => t.af_players?.length);
  if (!withSquad.length && !injuries.data?.length) return <NoPlayers />;
  return (
    <div className="flex flex-col gap-4">
      {!!injuries.data?.length && (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-lg font-bold">פציעות והיעדרויות אחרונות</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {injuries.data.map((x) => (
              <li key={`${x.player_name}-${x.team_name}-${x.day}`}><bdi>{x.player_name}</bdi> · <bdi>{x.team_name}</bdi> · <bdi>{x.reason ?? 'ללא פירוט'}</bdi> · {x.day}</li>
            ))}
          </ul>
        </section>
      )}
      {withSquad.map((t) => (
        <details key={t.id} className="rounded-xl border border-line bg-surface px-4 py-2">
          <summary className="min-h-11 cursor-pointer py-2 font-bold"><bdi>{t.name}</bdi> · {t.af_players.length} שחקנים</summary>
          <ul className="grid gap-1 pb-2 text-sm sm:grid-cols-2">
            {t.af_players.map((p, i) => (<li key={i}><bdi>{p.number ?? '—'} · {p.name} · {p.position ?? ''}</bdi></li>))}
          </ul>
        </details>
      ))}
    </div>
  );
}
