import { connection } from 'next/server';
import { adminClient, logEvent } from '@/server/admin';
import { syncApiFootball } from '@/server/apifootball/sync';
import { hasCronSecret } from '@/server/cron-auth';
import { migrate } from '@/server/migrate';

// Called daily by .github/workflows/data-sync.yml. The response holds counts only (public CI logs).
export const maxDuration = 60;

export async function GET(req: Request) {
  await connection();
  if (!hasCronSecret(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  try {
    await migrate();
    const db = adminClient();
    if (new URL(req.url).searchParams.has('names')) return Response.json(await teamNames(db));
    const result = await syncApiFootball(db);
    await logEvent(db, 'apifootball', 'info', result.imported ? 'sync' : 'waiting for a paid plan', result);
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(adminClient(), 'apifootball', 'error', msg).catch(() => {});
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}

/** Public team names on both sides, to write and check the Hebrew → API-Football name map. */
async function teamNames(db: ReturnType<typeof adminClient>) {
  const { data: teams } = await db.from('af_teams').select('id,name,league_id').order('league_id').order('name').limit(1000);
  const labels = ['ליגת Winner', 'ליגת העל', 'ליגה לאומית'];
  const { data: form } = await db.from('round_matches').select('form_home,form_away,league_label').in('league_label', labels).not('kickoff_at', 'is', null).limit(1000);
  const { data: line } = await db.from('odds_snapshots').select('home,away,league_label').in('league_label', labels).order('collected_at', { ascending: false }).limit(1000);
  const hebrew = [...new Set([
    ...(form ?? []).flatMap((m) => [`${m.league_label}|${m.form_home}`, `${m.league_label}|${m.form_away}`]),
    ...(line ?? []).flatMap((m) => [`${m.league_label}|${m.home}`, `${m.league_label}|${m.away}`]),
  ])].sort();
  return { teams: (teams ?? []).map((t) => `${t.league_id}|${t.id}|${t.name}`), hebrew };
}
