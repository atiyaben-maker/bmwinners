import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AddBetButton, BetRowActions } from '@/components/bets-ui';
import { LoadingRegion } from '@/components/ui';
import { byKind, byMonth, KIND_LABEL, STATUS_LABEL, totals, type BetKind, type BetRow } from '@/lib/bets';
import { fmtDateTime, fmtShekel } from '@/lib/format';
import { getBets } from '@/server/bets';
import { getCurrentRound } from '@/server/data';

export const metadata: Metadata = { title: 'הביצועים שלי' };
type SP = Promise<Record<string, string | string[] | undefined>>;

const TABS = [
  ['overview', 'סקירה'],
  ['history', 'היסטוריית הימורים'],
  ['bytype', 'לפי סוג הימור'],
] as const;
const FILTERS = [
  ['all', 'הכל'],
  ['w16', 'ווינר 16'],
  ['line', 'ווינר ליין'],
  ['manual', 'ידני / לייב'],
  ['won', 'רק זכיות'],
  ['open', 'פתוחים'],
] as const;
const MONTHS = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];

export default function HomePage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<LoadingRegion label="טוען את הביצועים" rows={10} />}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const chip = (s: BetRow['status']) =>
  ({ won: 'bg-ok-soft text-ok', lost: 'bg-danger-soft text-danger', open: 'bg-pri-soft text-pri', void: 'bg-ground text-ink-2' })[s];

async function Home({ searchParams }: { searchParams: SP }) {
  const [sp, { bets, demo }, round] = await Promise.all([searchParams, getBets(), getCurrentRound()]);
  const tab = TABS.some((t) => t[0] === sp.tab) ? String(sp.tab) : 'overview';
  const f = FILTERS.some((x) => x[0] === sp.f) ? String(sp.f) : 'all';
  const T = totals(bets);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  const months = byMonth(bets, today, 6);
  const maxM = Math.max(1, ...months.flatMap((m) => [m.staked, m.returned]));
  const K = byKind(bets);
  const w16 = bets.filter((b) => b.kind === 'w16' && b.hits != null);
  const avgHits = w16.length ? w16.reduce((a, b) => a + (b.hits ?? 0), 0) / w16.length : null;
  const best = w16.reduce<BetRow | null>((a, b) => (!a || (b.hits ?? 0) > (a.hits ?? 0) ? b : a), null);
  const shown = bets.filter((b) => f === 'all' || b.kind === f || b.status === f);
  const ready = round?.matches.filter((m) => m.combined).length ?? 0;
  const href = (t: string, ff = f) => `/?tab=${t}${ff !== 'all' ? `&f=${ff}` : ''}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] font-extrabold sm:text-3xl">הביצועים שלי</h1>
          <p className="mt-1 text-ink-2">כמה הימרנו, כמה פגענו וכמה הכנסנו – קופה משותפת לשניכם.</p>
        </div>
        {!demo && <AddBetButton hasOpenRound={ready === 16 && round?.status === 'open'} />}
      </div>

      <nav aria-label="תצוגות במסך הבית" className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-line p-1">
        {TABS.map(([id, l]) => (
          <Link key={id} href={href(id)} scroll={false} aria-current={tab === id ? 'page' : undefined} className={`flex min-h-10 items-center rounded-lg px-4 text-sm ${tab === id ? 'bg-surface font-bold shadow-sm' : 'text-ink-2'}`}>
            {l}
          </Link>
        ))}
      </nav>

      {demo && <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">במצב דמו אין פנקס הימורים.</p>}
      {!demo && bets.length === 0 && (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface p-6 text-center">
          <p className="font-display text-lg font-bold">עוד אין הימורים בפנקס</p>
          <p className="mt-1 text-ink-2">לחץ על &quot;הוספת הימור&quot;. בטופס ווינר 16 עם טורי המערכת, הפגיעות והזכייה יחושבו לבד כשהתוצאות נכנסות.</p>
        </div>
      )}

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <Kpi label="סה״כ הימרנו" value={fmtShekel(T.staked)} sub={`${T.count} הימורים`} />
            <Kpi label="סה״כ הכנסנו" value={fmtShekel(T.returned)} sub={`${T.wins} זכיות`} tone="ok" />
            <Kpi label="רווח / הפסד נטו" value={`${T.net < 0 ? '−' : T.net > 0 ? '+' : ''}${fmtShekel(Math.abs(T.net))}`} sub={`החזר ${pct(T.returnPct)} מההימורים שנסגרו`} tone={T.net < 0 ? 'bad' : T.net > 0 ? 'ok' : undefined} strong />
            <Kpi label="ממוצע פגיעות בווינר 16" value={avgHits == null ? '—' : `${avgHits.toFixed(1)} / 16`} sub={best ? `שיא: ${best.hits}/16 (מחזור ${best.roundId ?? '—'})` : 'יחושב אחרי מחזור ראשון'} />
            <Kpi label="רצפי ליין שפגעו" value={pct(K.line.settledStake ? K.line.wins / Math.max(1, bets.filter((b) => b.kind === 'line' && (b.status === 'won' || b.status === 'lost')).length) : null)} sub={`${K.line.wins} מתוך ${bets.filter((b) => b.kind === 'line' && b.status !== 'open' && b.status !== 'void').length}`} />
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <section className="min-w-0 flex-[2_1_520px] rounded-2xl border border-line bg-surface p-5" aria-labelledby="m-h">
              <div className="flex flex-wrap justify-between gap-2">
                <h2 id="m-h" className="text-lg font-bold">הימרנו מול הכנסנו – לפי חודש</h2>
                <div className="flex gap-4 text-sm text-ink-2">
                  <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-[#94a3b8]" />הימרנו</span>
                  <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-[#0b7a4b]" />הכנסנו</span>
                </div>
              </div>
              <ul className="mt-4 flex h-52 items-end gap-3 border-b border-line" aria-label="סכומים לפי חודש">
                {months.map((m) => (
                  <li key={m.key} className="flex h-full flex-1 items-end justify-center gap-1" aria-label={`${MONTHS[Number(m.key.slice(5)) - 1]}: הימרנו ${fmtShekel(m.staked)}, הכנסנו ${fmtShekel(m.returned)}`}>
                    <span className="w-4 rounded-t bg-[#94a3b8] sm:w-5" style={{ height: `${(m.staked / maxM) * 100}%` }} />
                    <span className="w-4 rounded-t bg-[#0b7a4b] sm:w-5" style={{ height: `${(m.returned / maxM) * 100}%` }} />
                  </li>
                ))}
              </ul>
              <div className="mt-1.5 flex gap-3 text-xs text-ink-2">
                {months.map((m) => (
                  <span key={m.key} className="flex-1 text-center">{MONTHS[Number(m.key.slice(5)) - 1]}</span>
                ))}
              </div>
            </section>
            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
              {round && (
                <Link href="/w16" className="rounded-2xl border border-glow bg-gradient-to-br from-[#00307a] to-navy-deep p-5 text-white shadow-[0_0_18px_rgb(0_180_240/0.2)]">
                  <div className="text-sm font-bold text-gold">{round.status === 'open' ? 'המחזור הפתוח' : 'המחזור האחרון'}</div>
                  <div className="num mt-1 font-display text-2xl font-extrabold">מחזור {round.id}</div>
                  <div className="text-sm text-[#b9cce6]">נסגר {fmtDateTime(round.closingAt)} · 16 משחקים</div>
                  <div className="mt-3 flex flex-wrap gap-2 text-sm">
                    <span className="rounded-full bg-[#0a3d8f] px-3 py-0.5">{ready} עם תחזית</span>
                    {ready < 16 && <span className="rounded-full bg-[#5b3b00] px-3 py-0.5 text-[#fde68a]">{16 - ready} חסרי נתונים</span>}
                  </div>
                  <div className="mt-3 font-bold">לטופס ←</div>
                </Link>
              )}
              <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="h-h">
                <h2 id="h-h" className="text-base font-bold">מה ההיסטוריה מלמדת (258 מחזורים)</h2>
                <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed">
                  <li>בכל מחזור יוצאים בממוצע <b>4.5 תיקו</b>, וב-73% מהמחזורים בין 3 ל-6.</li>
                  <li>1 – 37% · X – 29% · 2 – 34%</li>
                  <li>איטליה היא ליגת התיקו: 35% X.</li>
                  <li>16/16 נפגע רק ב-6 מתוך 202 מחזורים.</li>
                </ul>
              </section>
            </div>
          </div>
        </>
      )}

      {tab === 'history' && (
        <>
          <nav aria-label="סינון היסטוריה" className="flex flex-wrap gap-2">
            {FILTERS.map(([id, l]) => (
              <Link key={id} href={href('history', id)} scroll={false} aria-current={f === id ? 'true' : undefined} className={`flex min-h-10 items-center rounded-full border px-4 text-sm ${f === id ? 'border-pri bg-pri-soft font-bold text-pri' : 'border-line-strong bg-surface'}`}>
                {l}
              </Link>
            ))}
          </nav>
          <div className="scroll-region rounded-2xl border border-line" tabIndex={0} role="region" aria-label="טבלת היסטוריית ההימורים">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-ground text-ink-2">
                <tr>
                  {['תאריך', 'סוג', 'פרטים', 'הימרנו', 'פגיעות', 'הכנסנו', 'סטטוס', 'מי', ''].map((h, i) => (
                    <th key={i} scope="col" className="px-3 py-2.5 text-start font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id} className="border-t border-line">
                    <td className="num px-3 py-2.5">{b.placedOn.split('-').reverse().join('.')}</td>
                    <td className="px-3">{KIND_LABEL[b.kind]}</td>
                    <th scope="row" className="px-3 text-start font-normal">{b.details}</th>
                    <td className="num px-3">{fmtShekel(b.stake)}</td>
                    <td className="num px-3">{b.kind === 'w16' ? (b.hits == null ? '—' : `${b.hits} / 16`) : b.legs ? `${b.legsHit ?? 0} / ${b.legs}` : '—'}</td>
                    <td className={`num px-3 ${b.payout ? 'font-bold text-ok' : ''}`}>{b.payout == null ? '—' : fmtShekel(b.payout)}</td>
                    <td className="px-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${chip(b.status)}`}>{STATUS_LABEL[b.status]}</span></td>
                    <td className="px-3 text-xs text-ink-2">{b.createdByEmail?.split('@')[0] ?? ''}</td>
                    <td className="px-2"><BetRowActions id={b.id} status={b.status} /></td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr><td colSpan={9} className="px-3 py-6 text-center text-ink-2">אין הימורים בסינון הזה</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'bytype' && (
        <div className="grid gap-4 md:grid-cols-3">
          {(['w16', 'line', 'manual'] as BetKind[]).map((k) => {
            const t = K[k];
            const p = t.returnPct;
            const color = { w16: '#0062c4', line: '#b45309', manual: '#0b7a4b' }[k];
            return (
              <section key={k} className="rounded-2xl border border-line bg-surface p-5" style={{ borderTop: `4px solid ${color}` }}>
                <h2 className="text-lg font-bold">{KIND_LABEL[k]}</h2>
                <p className="num mt-2 text-sm leading-7 text-ink-2">
                  הימרנו {fmtShekel(t.staked)} · הכנסנו {fmtShekel(t.returned)}
                  <br />
                  {t.count} הימורים · {t.wins} זכיות
                </p>
                <div className="mt-3 h-2.5 rounded-full bg-line"><div className="h-2.5 rounded-full" style={{ width: `${Math.min(100, (p ?? 0) * 100)}%`, background: color }} /></div>
                <p className={`mt-1.5 text-sm ${p != null && p >= 1 ? 'font-bold text-ok' : 'text-ink-2'}`}>
                  {p == null ? 'אין עדיין הימורים שנסגרו' : `החזר ${pct(p)}${p >= 1 ? ' – ברווח' : ''}`}
                </p>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, tone, strong }: { label: string; value: string; sub: string; tone?: 'ok' | 'bad'; strong?: boolean }) {
  const bg = strong && tone ? (tone === 'bad' ? 'bg-danger-soft border-transparent' : 'bg-ok-soft border-transparent') : 'bg-surface border-line';
  const fg = tone === 'bad' ? 'text-danger' : tone === 'ok' ? 'text-ok' : '';
  return (
    <div className={`min-w-0 rounded-2xl border p-4 ${bg}`}>
      <div className="text-sm text-ink-2">{label}</div>
      <div className={`num mt-1 font-display text-2xl font-extrabold sm:text-[1.75rem] ${fg}`} style={{ unicodeBidi: 'plaintext' }}>{value}</div>
      <div className="mt-0.5 text-xs text-ink-2">{sub}</div>
    </div>
  );
}
