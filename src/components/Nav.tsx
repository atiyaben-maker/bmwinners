'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV } from './nav-items';

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[22px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export function isActive(path: string, href: string) {
  return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}

/** Top navigation (≥ lg): six screens, gold underline on the current one. */
export function TopNav() {
  const path = usePathname();
  return (
    <nav aria-label="ניווט ראשי" className="hidden lg:block">
      <ul className="flex flex-wrap gap-x-5">
        {NAV.map((it) => {
          const active = isActive(path, it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center border-b-[3px] pt-1 text-[0.95rem] font-medium ${
                  active ? 'border-gold text-white' : 'border-transparent text-[#b9cce6] hover:text-white'
                }`}
              >
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="ניווט ראשי"
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-6">
        {NAV.map((it) => {
          const active = isActive(path, it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? 'font-bold text-pri' : 'text-ink-2'}`}
              >
                <Icon d={it.icon} />
                {it.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
