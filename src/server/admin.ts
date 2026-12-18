import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from '@/lib/supabase/config';

/**
 * Service-role client for the data pipeline only (ingest + cron). Never used to render pages:
 * pages read through the user's session so RLS keeps applying.
 */
export function adminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  const url = SUPABASE_URL || process.env.SUPABASE_URL || '';
  if (!url || !key) throw new Error('pipeline: Supabase service credentials are not configured');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type Admin = ReturnType<typeof adminClient>;

export async function logEvent(db: Admin, kind: string, level: 'info' | 'warn' | 'error', message: string, data?: unknown) {
  await db.from('system_events').insert({ kind, level, message, data: data ?? null });
}
