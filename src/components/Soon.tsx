import Link from 'next/link';

/** An honest placeholder for a screen still being built: what it will do and what it waits for. */
export function Soon({ title, intro, stage, items, waitsFor }: { title: string; intro: string; stage: string; items: string[]; waitsFor?: string }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[1.75rem] font-extrabold sm:text-3xl">{title}</h1>
        <p className="mt-1 max-w-prose text-ink-2">{intro}</p>
      </div>
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-pri-soft px-3 py-0.5 text-sm font-bold text-pri">בבנייה · {stage}</span>
          {waitsFor && <span className="rounded-full bg-warn-soft px-3 py-0.5 text-sm font-bold text-warn">{waitsFor}</span>}
        </div>
        <h2 className="mt-4 text-lg font-bold">מה יהיה כאן</h2>
        <ul className="mt-2 list-disc space-y-1.5 ps-5 leading-relaxed">
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-2">
          בינתיים: <Link href="/w16" className="font-bold text-pri underline-offset-2 hover:underline">טופס ווינר 16 עם התחזיות</Link> ·{' '}
          <Link href="/" className="font-bold text-pri underline-offset-2 hover:underline">פנקס ההימורים</Link>
        </p>
      </section>
    </div>
  );
}
