import type { Metadata } from 'next';
import { Soon } from '@/components/Soon';

export const metadata: Metadata = { title: 'מחשבון חי' };

export default function LivePage() {
  return (
    <Soon
      title="מחשבון חי"
      intro="משחקים שאפשר להמר עליהם עכשיו בלייב בווינר: בחירה, תקציב ובדיקה איך לחלק אותו."
      stage="שלב ג׳"
      waitsFor="מחכה לתוסף הכרום BMW Sync"
      items={['משחקי לייב עם דקה, תוצאה ויחסים – מתעדכן כל דקה', 'הימור כפול עם יחס כולל וזכייה', 'חלוקת תקציב: שווה או לפי סיכוי', 'שמירה לפנקס ההימורים']}
    />
  );
}
