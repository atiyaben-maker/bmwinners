'use client';

import { useState, useTransition } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { sendChat } from './actions';

const IDEAS = ['אילו משחקים בטופס הכי פתוחים?', 'מי חסר בקבוצות שבטופס?', 'איך נראית מכבי חיפה בחמשת המשחקים האחרונים?', 'כמה תוצאות תיקו יש בדרך כלל בטופס?'];

type Msg = { role: 'user' | 'assistant'; content: string; failed?: boolean };

export function ChatBox() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [pending, start] = useTransition();

  const send = (question: string) => {
    const q = question.trim();
    if (!q || pending) return;
    const next: Msg[] = [...messages, { role: 'user', content: q }];
    setMessages(next);
    setText('');
    start(async () => {
      // failed exchanges are shown but not sent back as context
      const history = next.filter((m, i) => !m.failed && !next[i + 1]?.failed).map(({ role, content }) => ({ role, content }));
      const answer = await sendChat(history).catch(() => ({ ok: false, text: 'השליחה נכשלה. נסה שוב.' }));
      setMessages([...next, { role: 'assistant', content: answer.text, failed: !answer.ok }]);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="log" aria-live="polite" aria-label="שיחה" className="flex flex-col gap-3">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'max-w-[85%] self-start rounded-2xl bg-pri-soft px-4 py-2.5' : `min-w-0 rounded-2xl border border-line bg-surface px-4 py-3 ${m.failed ? 'text-warn' : ''}`}>
            <span className="sr-only">{m.role === 'user' ? 'שאלה:' : 'תשובה:'}</span>
            {m.role === 'user' ? (
              <p className="whitespace-pre-wrap">{m.content}</p>
            ) : (
              <div className="space-y-2 overflow-x-auto leading-relaxed [&_li]:ms-5 [&_ol]:list-decimal [&_table]:w-full [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-line [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc">
                <Markdown remarkPlugins={[remarkGfm]}>{m.content}</Markdown>
              </div>
            )}
          </div>
        ))}
        {pending && <p className="text-sm text-ink-2">בודק בנתונים…</p>}
      </div>
      {!messages.length && (
        <ul className="flex flex-wrap gap-2">
          {IDEAS.map((q) => (
            <li key={q}>
              <button type="button" onClick={() => send(q)} className="min-h-11 rounded-full border border-line-strong bg-surface px-4 text-sm font-bold text-pri">
                {q}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="flex items-end gap-2"
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">השאלה שלך</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            rows={2}
            maxLength={4000}
            placeholder="שאל על משחק, קבוצה או הטופס"
            className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2"
          />
        </label>
        <button disabled={pending || !text.trim()} className="min-h-11 rounded-xl bg-pri px-5 font-bold text-white disabled:opacity-60">
          שליחה
        </button>
      </form>
    </div>
  );
}
