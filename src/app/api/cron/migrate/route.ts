import { connection } from 'next/server';
import { migrate } from '@/server/migrate';

// Idempotent: applies only migrations from this repository that are not recorded yet.
export const maxDuration = 60;

export async function GET() {
  await connection();
  try {
    return Response.json(await migrate());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
