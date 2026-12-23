import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

/** `Authorization: Bearer <CRON_SECRET>`. Closed when the secret is not configured. */
export function hasCronSecret(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(req.headers.get('authorization')?.trim() ?? ''), h(`Bearer ${secret}`));
}
