import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parlaySettle, w16Settle, type Mark } from '@/lib/bets';

/**
 * Settles open bets from official results:
 *  - Winner 16: hits of the best frozen column; payout from the round's prize tiers (per-winner amount),
 *    only once all 16 results and the prize table are known. A manual payout is never overwritten.
 *  - Winner Line legs: result copied from round_matches; the parlay closes when decided.
 */
export async function settleBets(db: SupabaseClient) {
  const out = { w16: 0, line: 0 };
  const { data: open } = await db.from('bets').select('id, kind, round_id, columns, stake, odds, payout_source').eq('status', 'open').limit(500);
  for (const b of open ?? []) {
    if (b.kind === 'w16' && b.round_id && Array.isArray(b.columns) && b.payout_source !== 'manual') {
      const { data: ms } = await db.from('round_matches').select('row_no, result, status').eq('round_id', b.round_id).order('row_no');
      if (!ms || ms.length !== 16) continue;
      if (ms.some((m) => m.status !== 'cancelled' && !m.result)) continue;
      const results = ms.map((m) => (m.status === 'cancelled' ? null : (m.result as Mark)));
      const { data: tiers } = await db.from('prize_tiers').select('hits, amount').eq('round_id', b.round_id);
      const prize: Record<number, number> = {};
      for (const t of tiers ?? []) if (t.amount != null) prize[t.hits] = Number(t.amount);
      const s = w16Settle(b.columns as string[], results, prize);
      const priced = (tiers ?? []).length > 0;
      const { error } = await db
        .from('bets')
        .update(priced ? { hits: s.hits, payout: s.payout, payout_source: 'auto', status: s.payout > 0 ? 'won' : 'lost', settled_at: new Date().toISOString() } : { hits: s.hits })
        .eq('id', b.id);
      if (!error && priced) out.w16++;
    }
    if (b.kind === 'line') {
      const { data: legs } = await db.from('bet_legs').select('idx, round_id, row_no, pick, result').eq('bet_id', b.id).order('idx');
      if (!legs?.length) continue;
      for (const l of legs) {
        if (l.result || !l.round_id || !l.row_no) continue;
        const { data: m } = await db.from('round_matches').select('result').eq('round_id', l.round_id).eq('row_no', l.row_no).maybeSingle();
        if (m?.result) {
          l.result = m.result;
          await db.from('bet_legs').update({ result: m.result }).eq('bet_id', b.id).eq('idx', l.idx);
        }
      }
      const s = parlaySettle(legs.map((l) => ({ pick: l.pick as Mark, result: (l.result as Mark) ?? null })), b.odds == null ? null : Number(b.odds), Number(b.stake));
      const patch = s.status === 'open' ? { legs_hit: s.legsHit } : { legs_hit: s.legsHit, status: s.status, payout: s.payout, payout_source: 'auto', settled_at: new Date().toISOString() };
      const { error } = await db.from('bets').update(patch).eq('id', b.id);
      if (!error && s.status !== 'open') out.line++;
    }
  }
  return out;
}
