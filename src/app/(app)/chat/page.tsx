import type { Metadata } from 'next';
import { ChatBox } from './ChatBox';

export const metadata: Metadata = { title: "צ'אט חכם" };
export const maxDuration = 60; // an answer may take several data lookups

export default function ChatPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-[1.75rem] font-extrabold sm:text-3xl">צ&apos;אט חכם</h1>
        <p className="mt-1 text-ink-2">שואלים על הטופס, על קבוצה או על ההיסטוריה. התשובות מנתוני המערכת בלבד, בלי חדשות מהרשת. השיחה לא נשמרת אחרי רענון.</p>
      </div>
      <ChatBox />
    </div>
  );
}
