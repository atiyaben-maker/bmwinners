'use server';

import { createClient } from '@/lib/supabase/server';
import { adminClient, logEvent } from '@/server/admin';
import { requireViewer } from '@/server/auth';
import { askClaude, CHAT_MODEL, type Turn } from '@/server/chat/run';

const DAILY_LIMIT = Number(process.env.CHAT_DAILY_LIMIT) || 40; // questions in 24 hours, both users together

export async function sendChat(history: Turn[]): Promise<{ ok: boolean; text: string }> {
  const viewer = await requireViewer();
  if (viewer.mode !== 'live') return { ok: false, text: 'במצב דמו הצ\'אט כבוי.' };
  // never trust the client: keep plain text turns only, bounded, starting and ending with the user
  const turns = (Array.isArray(history) ? history : [])
    .filter((t) => (t?.role === 'user' || t?.role === 'assistant') && typeof t.content === 'string' && t.content.trim())
    .slice(-11)
    .map((t) => ({ role: t.role, content: t.content.slice(0, 4000) }));
  while (turns[0]?.role === 'assistant') turns.shift();
  if (turns.at(-1)?.role !== 'user') return { ok: false, text: 'כתוב שאלה.' };

  const admin = adminClient();
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from('system_events').select('id', { count: 'exact', head: true }).eq('kind', 'chat').gte('at', since);
  if ((count ?? 0) >= DAILY_LIMIT) return { ok: false, text: `הגעתם לתקרה של ${DAILY_LIMIT} שאלות ביממה.` };
  await logEvent(admin, 'chat', 'info', 'question'); // counted before the paid call; the text itself is not stored

  try {
    const { text, usage } = await askClaude(await createClient(), turns);
    await logEvent(admin, 'chat_usage', 'info', CHAT_MODEL, usage);
    return { ok: true, text };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(admin, 'chat_usage', 'error', msg).catch(() => {});
    return { ok: false, text: msg };
  }
}
