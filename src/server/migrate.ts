import 'server-only';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';

// Applies supabase/migrations/*.sql that are not yet recorded in public.schema_migrations, in name order,
// each in its own transaction. The first two files were run by hand in the SQL editor (Nov/Dec 2026) and
// are recorded as a baseline when the schema already exists.
const BASELINE = ['20261120000000_init', '20261201000000_api_grants'];

export async function migrate(): Promise<{ applied: string[]; pending: string[] }> {
  const url = process.env.POSTGRES_URL_NON_POOLING ?? process.env.POSTGRES_URL;
  if (!url) throw new Error('migrate: POSTGRES_URL is not configured');
  const sql = postgres(url, { ssl: 'require', max: 1, prepare: false, onnotice: () => {} });
  try {
    await sql`create table if not exists public.schema_migrations (id text primary key, applied_at timestamptz not null default now())`;
    await sql`revoke all on table public.schema_migrations from anon, authenticated`;
    const done = new Set((await sql<{ id: string }[]>`select id from public.schema_migrations`).map((r) => r.id));
    if (done.size === 0) {
      const [{ exists }] = await sql<{ exists: boolean }[]>`select to_regclass('public.rounds') is not null as exists`;
      if (exists) for (const id of BASELINE) {
        await sql`insert into public.schema_migrations (id) values (${id}) on conflict do nothing`;
        done.add(id);
      }
    }
    const dir = join(process.cwd(), 'supabase', 'migrations');
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const pending = files.map((f) => f.replace(/\.sql$/, '')).filter((id) => !done.has(id));
    const applied: string[] = [];
    for (const id of pending) {
      const body = readFileSync(join(dir, `${id}.sql`), 'utf8');
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into public.schema_migrations (id) values (${id})`;
      });
      applied.push(id);
    }
    return { applied, pending: pending.filter((p) => !applied.includes(p)) };
  } finally {
    await sql.end({ timeout: 5 });
  }
}
