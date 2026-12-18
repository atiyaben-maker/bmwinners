import 'server-only';
import { cache } from 'react';
import type { BetRow } from '@/lib/bets';
import { createClient } from '@/lib/supabase/server';
import { requireViewer } from './auth';

type Row = Record<string, unknown>;
const n = (v: unknown) => (v == null ? null : Number(v));

export function toBet(r: Row): BetRow {
  return {
    id: Number(r.id),
    kind: r.kind as BetRow['kind'],
    placedOn: String(r.placed_on),
    roundId: n(r.round_id),
    details: String(r.details ?? ''),
    stake: Number(r.stake),
    odds: n(r.odds),
    hits: n(r.hits),
    legs: n(r.legs),
    legsHit: n(r.legs_hit),
    payout: n(r.payout),
    status: r.status as BetRow['status'],
    createdByEmail: (r.created_by_email as string) ?? null,
  };
}

/** The shared ledger (both owners see every bet; RLS: owners only). Demo mode has no ledger. */
export const getBets = cache(async (): Promise<{ bets: BetRow[]; demo: boolean }> => {
  const viewer = await requireViewer();
  if (viewer.mode === 'demo') return { bets: [], demo: true };
  const supabase = await createClient();
  const { data, error } = await supabase.from('bets').select('*').order('placed_on', { ascending: false }).order('id', { ascending: false }).limit(1000);
  if (error) throw new Error(`bets: ${error.message}`);
  return { bets: (data ?? []).map(toBet), demo: false };
});
