import Image from 'next/image';
import Link from 'next/link';
import { BottomNav, TopNav } from '@/components/Nav';
import { MORE } from '@/components/nav-items';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print sticky top-0 z-20 border-b-2 border-glow bg-gradient-to-b from-[#00265f] to-navy-deep text-white shadow-[0_2px_18px_rgb(0_180_240/0.25)]">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-x-7 gap-y-1 px-4 sm:px-5">
          <Link href="/" className="flex min-h-14 items-center py-1.5" aria-label="BM Winners – לדף הבית">
            <Image src="/logo.png" alt="" width={138} height={46} priority className="h-[42px] w-auto" />
          </Link>
          <TopNav />
          <div className="ms-auto flex items-center gap-1 text-sm">
            <details className="relative">
              <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg px-3 text-[#b9cce6] hover:text-white">עוד ▾</summary>
              <ul className="absolute end-0 top-full z-30 mt-1 w-48 rounded-xl border border-line bg-surface p-1 text-ink shadow-lg">
                {MORE.map((m) => (
                  <li key={m.href}>
                    <Link href={m.href} className="flex min-h-11 items-center rounded-lg px-3 hover:bg-ground">
                      {m.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
            {isSupabaseConfigured && (
              <form action="/auth/signout" method="post">
                <button className="min-h-11 rounded-lg px-3 text-[#b9cce6] hover:text-white">יציאה</button>
              </form>
            )}
          </div>
        </div>
      </header>
      {!isSupabaseConfigured && (
        <div role="note" className="no-print border-b border-warn/30 bg-warn-soft px-4 py-2 text-sm text-warn">
          <strong className="font-semibold">נתוני דמו</strong> · מסד הנתונים עוד לא חובר. המשחקים והתוצאות רשמיים;
          ההסתברויות הן לדוגמה בלבד ואינן תחזית.
        </div>
      )}
      <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 px-3 pt-5 pb-24 sm:px-5 lg:pb-12 lg:pt-6">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
