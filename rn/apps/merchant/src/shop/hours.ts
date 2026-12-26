// **أوقاتُ العمل** — تُكتب لكلِّ يومٍ مدىً أو أكثر، و«أمفتوحٌ الآن؟» يجيبه الخادمُ وحدَه.
import { ltr } from '@taxo/delivery/kit/format';

import type { DayKey, Hours } from '../api/types';
import { wall } from '../money/dates';

/** أسبوعُ العمل كما في اللوحة: السبتُ أوّلاً */
export const WEEK: { key: DayKey; name: string }[] = [
  { key: 'sat', name: 'السبت' },
  { key: 'sun', name: 'الأحد' },
  { key: 'mon', name: 'الاثنين' },
  { key: 'tue', name: 'الثلاثاء' },
  { key: 'wed', name: 'الأربعاء' },
  { key: 'thu', name: 'الخميس' },
  { key: 'fri', name: 'الجمعة' },
];
/** `Date.getDay()` ⇐ مفتاحُه */
const OF_DATE: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const today = (now = wall(new Date())): DayKey => OF_DATE[now.getDay()] ?? 'sun';
export const STANDARD: [string, string] = ['10:00', '23:00'];

/** «10:00 صباحاً» */
export function hourText(time: string): string {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return `${ltr(`${hour % 12 || 12}:${String(minute).padStart(2, '0')}`)} ${hour < 12 ? 'صباحاً' : 'مساءً'}`;
}

export const wholeDay = (span: [string, string]) => span[0] === '00:00' && span[1] === '00:00';

/** سطرُ اليوم: «10:00 صباحاً – 11:00 مساءً» */
export function dayText(spans: [string, string][] | undefined): string {
  if (!spans || spans.length === 0) return 'مغلق';
  if (spans.some(wholeDay)) return 'طول اليوم';
  return spans.map(([from, to]) => `${hourText(from)} – ${hourText(to)}`).join('، ');
}

const toMinutes = (time: string) => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return hour * 60 + minute;
};

/** متى يغلق المتجرُ المفتوحُ الآن — للعرض وحدَه، و`null` لمن يعمل طولَ اليوم أو لا مدىً يحوي الآن */
export function openUntil(hours: Hours, now = wall(new Date())): string | null {
  const minute = now.getHours() * 60 + now.getMinutes();
  const today = hours[OF_DATE[now.getDay()] as DayKey] ?? [];
  if (today.some(wholeDay)) return null;
  for (const [from, to] of today) {
    const [a, b] = [toMinutes(from), toMinutes(to)];
    if (a <= minute && (b <= a || minute < b)) return to;
  }
  // مدىً بدأ أمس وامتدّ إلى ما بعد منتصف الليل
  for (const [from, to] of hours[OF_DATE[(now.getDay() + 6) % 7] as DayKey] ?? []) if (toMinutes(to) <= toMinutes(from) && minute < toMinutes(to)) return to;
  return null;
}

/** «وقتٌ آخر» كلَّ نصف ساعة */
export const HALVES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
