import { connection } from 'next/server';
import { adminClient, logEvent } from '@/server/admin';
import { recompute, settle } from '@/server/engine/pipeline';

// Daily (vercel.json) + on demand. Recomputes the open round, freezes closed ones, fills results,
// and – as a side effect – keeps the free Supabase project active (it pauses after 7 idle days).
export const maxDuration = 60;

export async function GET(req: Request) {
  await connection();
  const db = adminClient();
  const isCron = (req.headers.get('user-agent') ?? '').includes('vercel-cron');
  if (!isCron) {
    // public URL: at most one manual run per 5 minutes
    const { data } = await db.from('system_events').select('at').eq('kind', 'run').order('at', { ascending: false }).limit(1);
    const last = data?.[0]?.at ? Date.parse(data[0].at) : 0;
    if (Date.now() - last < 5 * 60e3) return Response.json({ skipped: 'ran less than 5 minutes ago' });
  }
  try {
    const predictions = await recompute(db);
    const results = await settle(db);
    await logEvent(db, 'run', 'info', isCron ? 'daily cron' : 'manual run', { predictions, results });
    return Response.json({ ok: true, predictions, results });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(db, 'run', 'error', msg).catch(() => {});
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
