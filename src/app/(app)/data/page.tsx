import type { Metadata } from 'next';
import { Soon } from '@/components/Soon';

export const metadata: Metadata = { title: 'מאגר מידע' };

export default function DataPage() {
  return (
    <Soon
      title="מאגר מידע"
      intro="ליגות, קבוצות ושחקנים – עם דירוג, סטטיסטיקה ויומן אירועים שהמערכת צוברת לאורך זמן."
      stage="שלב ד׳"
      waitsFor="מחכה למפתח API-Football ב-Vercel"
      items={['ליגות: התפלגות 1/X/2 מ-4,106 משחקי ווינר 16', 'קבוצות: מאזן, שערים, בית/חוץ, דירוג Elo ויומן', 'שחקנים: סגל, הופעות, שערים, בישולים, דירוג, פציעות והעברות', 'יומן אירועים: פציעות, העברות, מאמנים, תקשורת ומורל – עם מקור ותאריך']}
    />
  );
}
