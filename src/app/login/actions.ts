'use server';

import { redirect } from 'next/navigation';
import { allowedEmails, isSupabaseConfigured, SUPABASE_URL } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export interface LoginState {
  step: 'email' | 'code';
  email: string;
  message: string | null;
  error: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Same answer whether or not the address is allowed – never reveal which email owns the system.
const SENT = 'אם הכתובת מורשית, נשלח אליה קוד כניסה בן 6 ספרות. הזינו אותו כאן – הקוד בתוקף ל-5 דקות.';

function safeNext(next: unknown): string {
  const n = typeof next === 'string' ? next : '/';
  return n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/login') ? n : '/';
}

export async function sendCode(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { step: 'email', email, message: null, error: 'יש להזין כתובת אימייל תקינה, לדוגמה name@example.com' };
  }
  if (!isSupabaseConfigured) {
    return { step: 'email', email, message: null, error: 'המערכת במצב דמו – אין צורך בכניסה. חזרו ללוח המחזור.' };
  }
  const allowed = allowedEmails();
  if (allowed.includes(email)) {
    const supabase = await createClient();
    const next = safeNext(form.get('next'));
    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bmwinners.com';
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      // Server-side only (Vercel logs): the reason a sign-in mail was not sent.
      console.error('[login] signInWithOtp failed', { status: error.status, code: error.code, message: error.message });
      if (!error.status) {
        // Network-level failure: record which host and the low-level cause (DNS, TLS, refused…).
        const host = (() => { try { return new URL(SUPABASE_URL).host; } catch { return `invalid:${SUPABASE_URL.slice(0, 12)}`; } })();
        try {
          const r = await fetch(`${SUPABASE_URL}/auth/v1/health`, { cache: 'no-store' });
          console.error('[login] probe', { host, status: r.status });
        } catch (e) {
          const c = (e as { cause?: { code?: string; message?: string } }).cause;
          console.error('[login] probe failed', { host, code: c?.code, cause: c?.message ?? String(e) });
        }
      }
      if (error.status === 429) {
        return { step: 'email', email, message: null, error: 'נשלחו יותר מדי מיילים בשעה האחרונה. נסו שוב מאוחר יותר.' };
      }
    }
  } else {
    console.warn('[login] address not on the allow-list', { configured: allowed.length > 0 });
  }
  return { step: 'code', email, message: SENT, error: null };
}

export async function verifyCode(prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? prev.email).trim().toLowerCase();
  const token = String(form.get('token') ?? '').replace(/\D/g, '');
  if (token.length !== 6) {
    return { ...prev, email, step: 'code', message: null, error: 'הקוד מכיל 6 ספרות בדיוק.' };
  }
  if (!isSupabaseConfigured || !allowedEmails().includes(email)) {
    return { ...prev, email, step: 'code', message: null, error: 'הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.' };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) {
    return { ...prev, email, step: 'code', message: null, error: 'הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.' };
  }
  await supabase.rpc('claim_ownership');
  redirect(safeNext(form.get('next')));
}
