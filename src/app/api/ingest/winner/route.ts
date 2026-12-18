import { connection } from 'next/server';
import { allowedEmails, isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { adminClient, logEvent } from '@/server/admin';
import { ingestWinner, recompute, type WinnerPayload } from '@/server/engine/pipeline';
import { settleBets } from '@/server/engine/settle-bets';

// Receives the Winner form, Winner Line 1X2 prices and results, read in a real browser on winner.co.il
// (the site blocks server requests). Only a signed-in allowed user may post.
export const maxDuration = 60;

export async function POST(req: Request) {
  await connection();
  if (!isSupabaseConfigured) return Response.json({ error: 'demo mode' }, { status: 400 });
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === 'string' ? data.claims.email.toLowerCase() : null;
  if (!email || !allowedEmails().includes(email)) return Response.json({ error: 'forbidden' }, { status: 403 });

  let payload: WinnerPayload;
  try {
    payload = (await req.json()) as WinnerPayload;
  } catch {
    return Response.json({ error: 'invalid JSON' }, { status: 400 });
  }
  const db = adminClient();
  try {
    const ingest = await ingestWinner(db, payload);
    const predictions = await recompute(db);
    const bets = await settleBets(db);
    return Response.json({ ok: true, ingest, predictions, bets });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(db, 'ingest', 'error', msg).catch(() => {});
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
