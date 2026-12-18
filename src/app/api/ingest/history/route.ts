import { connection } from 'next/server';
import { allowedEmails, isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { adminClient } from '@/server/admin';
import { ingestHistory, type HistDraw } from '@/server/engine/history';

// Past Winner 16 rounds (form names, official results, prize tiers) read in a real browser on winner.co.il.
export const maxDuration = 60;

export async function POST(req: Request) {
  await connection();
  if (!isSupabaseConfigured) return Response.json({ error: 'demo mode' }, { status: 400 });
  const { data } = await (await createClient()).auth.getClaims();
  const email = typeof data?.claims?.email === 'string' ? data.claims.email.toLowerCase() : null;
  if (!email || !allowedEmails().includes(email)) return Response.json({ error: 'forbidden' }, { status: 403 });
  let body: { draws: HistDraw[] };
  try { body = await req.json(); } catch { return Response.json({ error: 'invalid JSON' }, { status: 400 }); }
  try {
    return Response.json({ ok: true, ...(await ingestHistory(adminClient(), body.draws ?? [])) });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
