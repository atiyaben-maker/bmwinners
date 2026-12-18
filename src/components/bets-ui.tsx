'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { addBet, deleteBet, setPayout, type ActionState } from '@/app/(app)/bet-actions';

const field = 'min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base';

/** "+ הוספת הימור": a native <dialog> with a server-action form. */
export function AddBetButton({ hasOpenRound }: { hasOpenRound: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<'w16' | 'line' | 'manual'>('w16');
  const [state, action, pending] = useActionState<ActionState, FormData>(addBet, { ok: false, message: '' });
  useEffect(() => {
    if (state.ok) ref.current?.close();
  }, [state]);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="min-h-11 rounded-lg bg-pri px-5 font-bold text-white hover:bg-[#00509f]">
        + הוספת הימור
      </button>
      <dialog ref={ref} aria-labelledby="add-bet-h" className="m-auto w-[min(92vw,30rem)] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-navy/50">
        <form action={action} className="flex flex-col gap-3 p-5">
          <h2 id="add-bet-h" className="text-xl font-bold">הוספת הימור</h2>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-1 text-sm text-ink-2">סוג</legend>
            {(
              [
                ['w16', 'ווינר 16'],
                ['line', 'ווינר ליין'],
                ['manual', 'ידני / לייב'],
              ] as const
            ).map(([v, l]) => (
              <label key={v} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm ${kind === v ? 'border-pri bg-pri-soft font-bold text-pri' : 'border-line-strong'}`}>
                <input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} className="sr-only" />
                {l}
              </label>
            ))}
          </fieldset>
          {kind === 'w16' && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="system_columns" defaultChecked={hasOpenRound} disabled={!hasOpenRound} className="size-5" />
              {hasOpenRound ? 'שיחקתי את 20 הטורים של המערכת במחזור הפתוח (פגיעות וזכייה יחושבו אוטומטית)' : 'אין כרגע מחזור פתוח עם תחזיות'}
            </label>
          )}
          <label className="text-sm text-ink-2" htmlFor="bet-details">פרטים</label>
          <input id="bet-details" name="details" className={field} placeholder={kind === 'w16' ? 'למשל: מחזור 265001 · 20 טורים' : 'למשל: 3 בנקרים'} maxLength={200} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-ink-2" htmlFor="bet-stake">הימרתי (₪)</label>
              <input id="bet-stake" name="stake" inputMode="decimal" required defaultValue={kind === 'w16' ? '60' : ''} className={`${field} num`} />
            </div>
            <div>
              <label className="text-sm text-ink-2" htmlFor="bet-date">תאריך</label>
              <input id="bet-date" name="placed_on" type="date" className={field} />
            </div>
            {kind !== 'w16' && (
              <div>
                <label className="text-sm text-ink-2" htmlFor="bet-odds">יחס כולל</label>
                <input id="bet-odds" name="odds" inputMode="decimal" className={`${field} num`} placeholder="4.85" />
              </div>
            )}
            <div>
              <label className="text-sm text-ink-2" htmlFor="bet-payout">הכנסתי (₪) – אם כבר ידוע</label>
              <input id="bet-payout" name="payout" inputMode="decimal" className={`${field} num`} placeholder="ריק = פתוח" />
            </div>
          </div>
          {state.message && (
            <p role="status" className={`text-sm ${state.ok ? 'text-ok' : 'text-danger'}`}>
              {state.message}
            </p>
          )}
          <div className="flex gap-2">
            <button disabled={pending} className="min-h-11 rounded-lg bg-pri px-5 font-bold text-white disabled:opacity-60">
              {pending ? 'שומר…' : 'שמירה'}
            </button>
            <button type="button" onClick={() => ref.current?.close()} className="min-h-11 rounded-lg border border-line-strong px-4">
              ביטול
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Per-row actions in the history table: set the amount won, mark lost, delete. */
export function BetRowActions({ id, status }: { id: number; status: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  const run = (p: Promise<ActionState>) => start(async () => setMsg((await p).message));
  if (editing)
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const x = Number(val.replace(/[₪,\s]/g, ''));
          if (!(x >= 0)) return setMsg('סכום לא תקין');
          setEditing(false);
          run(setPayout(id, x, x > 0 ? 'won' : 'lost'));
        }}
      >
        <label className="sr-only" htmlFor={`pay-${id}`}>סכום שהכנסתי</label>
        <input id={`pay-${id}`} value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" autoFocus className="num min-h-10 w-24 rounded-lg border border-line-strong px-2" placeholder="₪" />
        <button className="min-h-10 rounded-lg bg-pri px-3 text-sm font-bold text-white">שמור</button>
      </form>
    );
  return (
    <div className="flex items-center gap-1 text-sm">
      {status === 'open' && (
        <button type="button" disabled={pending} onClick={() => setEditing(true)} className="min-h-10 rounded-lg px-2 text-pri hover:bg-pri-soft">
          עדכון זכייה
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm('למחוק את ההימור? אי אפשר לבטל.')) run(deleteBet(id));
        }}
        className="min-h-10 rounded-lg px-2 text-ink-2 hover:bg-danger-soft hover:text-danger"
        aria-label="מחיקת ההימור"
      >
        מחיקה
      </button>
      {msg && <span role="status" className="text-xs text-ink-2">{msg}</span>}
    </div>
  );
}
