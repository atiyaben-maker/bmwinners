'use server';

import { refresh } from 'next/cache';
import { columnString, topColumns } from '@/lib/engine';
import { createClient } from '@/lib/supabase/server';
import { requireViewer } from '@/server/auth';
import { getCurrentRound } from '@/server/data';
import { settleBets } from '@/server/engine/settle-bets';
import { adminClient } from '@/server/admin';

export interface ActionState {
  ok: boolean;
  message: string;
}

const money = (v: FormDataEntryValue | null) => {
  if (v == null || String(v).trim() === '') return null;
  const x = Number(String(v).replace(/[₪,\s]/g, ''));
  return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : NaN;
};

async function live() {
  const viewer = await requireViewer();
  if (viewer.mode !== 'live') return null;
  return { viewer, supabase: await createClient() };
}

/** Adds a bet to the shared ledger. A Winner 16 bet freezes the 20 system columns of the open round. */
export async function addBet(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await live();
  if (!ctx) return { ok: false, message: 'במצב דמו אין שמירה.' };
  const kind = String(form.get('kind'));
  if (!['w16', 'line', 'manual'].includes(kind)) return { ok: false, message: 'סוג הימור לא תקין.' };
  const stake = money(form.get('stake'));
  const payout = money(form.get('payout'));
  const odds = money(form.get('odds'));
  if (stake == null || Number.isNaN(stake)) return { ok: false, message: 'נא להזין סכום הימור.' };
  if (Number.isNaN(payout) || Number.isNaN(odds) || (odds != null && odds < 1)) return { ok: false, message: 'סכום או יחס לא תקינים.' };
  const placedOn = String(form.get('placed_on') || '') || null;
  let details = String(form.get('details') ?? '').trim().slice(0, 200);

  const row: Record<string, unknown> = { kind, stake, odds, details, created_by_email: ctx.viewer.email };
  if (placedOn && /^\d{4}-\d{2}-\d{2}$/.test(placedOn)) row.placed_on = placedOn;
  if (payout != null) {
    row.payout = payout;
    row.payout_source = 'manual';
    row.status = payout > 0 ? 'won' : 'lost';
    row.settled_at = new Date().toISOString();
  }
  if (kind === 'w16' && form.get('system_columns') === 'on') {
    const round = await getCurrentRound();
    const probs = round?.matches.map((m) => m.combined);
    if (!round || !probs || probs.length !== 16 || probs.some((p) => !p)) return { ok: false, message: 'אין מחזור פתוח עם 16 תחזיות.' };
    const cols = topColumns(probs as NonNullable<(typeof probs)[number]>[], 20).map(columnString);
    row.round_id = round.id;
    row.columns = cols;
    if (!details) details = `מחזור ${round.id} · ${cols.length} טורים של המערכת`;
    row.details = details;
  }
  if (!row.details) row.details = kind === 'line' ? 'רצף ווינר ליין' : kind === 'w16' ? 'טופס ווינר 16' : 'הימור ידני';
  const { error } = await ctx.supabase.from('bets').insert(row);
  if (error) return { ok: false, message: `השמירה נכשלה: ${error.message}` };
  if (row.round_id) await settleBets(adminClient()).catch(() => {});
  refresh();
  return { ok: true, message: 'ההימור נשמר.' };
}

/** Saves a Winner Line parlay built on the Line screen (legs from the open round). */
export async function addParlay(input: { stake: number; legs: { roundId: number; row: number; brId: string | null; label: string; pick: '1' | 'X' | '2'; odds: number }[] }): Promise<ActionState> {
  const ctx = await live();
  if (!ctx) return { ok: false, message: 'במצב דמו אין שמירה.' };
  const legs = input.legs.slice(0, 16);
  if (!legs.length || !(input.stake > 0)) return { ok: false, message: 'בחר משחקים וסכום.' };
  if (legs.some((l) => !['1', 'X', '2'].includes(l.pick) || !(l.odds >= 1))) return { ok: false, message: 'סימון או יחס לא תקינים.' };
  const odds = Math.round(legs.reduce((a, l) => a * l.odds, 1) * 100) / 100;
  const { data, error } = await ctx.supabase
    .from('bets')
    .insert({ kind: 'line', stake: input.stake, odds, legs: legs.length, round_id: legs[0].roundId, details: `רצף ${legs.length} משחקים · יחס ${odds.toFixed(2)}`, created_by_email: ctx.viewer.email })
    .select('id')
    .single();
  if (error || !data) return { ok: false, message: `השמירה נכשלה: ${error?.message}` };
  const { error: e2 } = await ctx.supabase.from('bet_legs').insert(
    legs.map((l, i) => ({ bet_id: data.id, idx: i, round_id: l.roundId, row_no: l.row, br_id: l.brId, label: l.label.slice(0, 120), pick: l.pick, odds: l.odds })),
  );
  if (e2) {
    await ctx.supabase.from('bets').delete().eq('id', data.id);
    return { ok: false, message: `השמירה נכשלה: ${e2.message}` };
  }
  await settleBets(adminClient()).catch(() => {});
  refresh();
  return { ok: true, message: 'הרצף נשמר להיסטוריה.' };
}

export async function setPayout(id: number, payout: number | null, status: 'open' | 'won' | 'lost' | 'void'): Promise<ActionState> {
  const ctx = await live();
  if (!ctx) return { ok: false, message: 'במצב דמו אין שמירה.' };
  if (payout != null && !(payout >= 0)) return { ok: false, message: 'סכום לא תקין.' };
  const { error } = await ctx.supabase
    .from('bets')
    .update({ payout, status, payout_source: payout == null ? null : 'manual', settled_at: status === 'open' ? null : new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: 'עודכן.' };
}

export async function deleteBet(id: number): Promise<ActionState> {
  const ctx = await live();
  if (!ctx) return { ok: false, message: 'במצב דמו אין שמירה.' };
  const { error } = await ctx.supabase.from('bets').delete().eq('id', id);
  if (error) return { ok: false, message: error.message };
  refresh();
  return { ok: true, message: 'נמחק.' };
}
