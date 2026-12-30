import { connection } from 'next/server';
import { adminClient, logEvent } from '@/server/admin';
import { syncApiFootball } from '@/server/apifootball/sync';
import { hasCronSecret } from '@/server/cron-auth';
import { recompute } from '@/server/engine/pipeline';
import { migrate } from '@/server/migrate';

// Called daily by .github/workflows/data-sync.yml. The response holds counts only (public CI logs).
export const maxDuration = 60;

export async function GET(req: Request) {
  await connection();
  if (!hasCronSecret(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  try {
    await migrate();
    const db = adminClient();
    const result = await syncApiFootball(db);
    await logEvent(db, 'apifootball', 'info', result.imported ? 'sync' : 'waiting for a paid plan', result);
    // fresh squads, results and injuries: refresh the open round's predictions
    if (result.imported && result.done) await recompute(db).catch((e) => logEvent(db, 'run', 'warn', `recompute after sync: ${e instanceof Error ? e.message : e}`));
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(adminClient(), 'apifootball', 'error', msg).catch(() => {});
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
