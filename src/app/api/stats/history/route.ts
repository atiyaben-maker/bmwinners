import { connection } from 'next/server';
import { allowedEmails, isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { adminClient } from '@/server/admin';
import { historyStats } from '@/server/engine/history';

export async function GET() {
  await connection();
  if (!isSupabaseConfigured) return Response.json({ error: 'demo mode' }, { status: 400 });
  const { data } = await (await createClient()).auth.getClaims();
  const email = typeof data?.claims?.email === 'string' ? data.claims.email.toLowerCase() : null;
  if (!email || !allowedEmails().includes(email)) return Response.json({ error: 'forbidden' }, { status: 403 });
  return Response.json(await historyStats(adminClient()));
}
