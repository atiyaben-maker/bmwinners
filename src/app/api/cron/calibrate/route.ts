import { connection } from 'next/server';
import { adminClient, logEvent } from '@/server/admin';
import { recompute } from '@/server/engine/pipeline';
import { runCalibration } from '@/server/engine/run-calibration';
import { hasCronSecret } from '@/server/cron-auth';

// Back-test on imported data. The response holds scores and counts only (public CI logs).
export const maxDuration = 60;

export async function GET(req: Request) {
  await connection();
  if (!hasCronSecret(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = adminClient();
  try {
    const report = await runCalibration(db);
    await logEvent(db, 'calibration', 'info', 'back-test', report);
    await recompute(db);
    return Response.json({ ok: true, ...report });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(db, 'run', 'error', `calibration: ${msg}`).catch(() => {});
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
