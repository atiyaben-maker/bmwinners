import type { Metadata } from 'next';
import { Soon } from '@/components/Soon';

export const metadata: Metadata = { title: "צ'אט חכם" };

export default function ChatPage() {
  return (
    <Soon
      title="צ'אט חכם"
      intro="שואלים על משחק, קבוצה או הימור של היום. כל תשובה נשענת על נתוני המערכת ועל חיפוש ברשת מהיום בלבד, עם מקורות."
      stage="שלב ה׳"
      waitsFor="מחכה למפתח Claude API ב-Vercel"
      items={['תשובות בעברית מנתוני המחזור, היחסים, המאגר וההיסטוריה', 'חיפוש ברשת מוגבל לכתבות מהיום', 'תגיות מקור לכל תשובה', 'היסטוריית שיחות ותקרת עלות חודשית']}
    />
  );
}
