/** **آخرُ ما عُرف لكلِّ دولة** (أمرُ المالك ١/١/٢٠٢٧) — حسابٌ خالصٌ تقرؤه الخريطةُ الحيّة والرئيسيّة.
 *
 *  الجوابُ يُحفظ باسم دولته: فمن بدّل الدولةَ والسؤالُ في الطريق لا يرى كباتنَ الأولى فوق الثانية، ومن رجع إلى الصفحة يجد آخرَ ما ظهر حالاً،
 *  **وانقطاعٌ لا يمحو شيئاً** — يُقال «جارٍ التحديث» ويبقى المعروض. */

export interface Kept<T> {
  value: T;
  at: number;
}

export type Feed<T> = Map<string, Kept<T>>;

export function emptyFeed<T>(): Feed<T> {
  return new Map();
}

export function feedAnswered<T>(feed: Feed<T>, key: string, value: T, at: number): void {
  feed.set(key, { value, at });
}

/** ما مضى عليه أكثرُ من ربع ساعةٍ لا يُعرض: كباتنُ الصباح ليسوا كباتنَ الآن */
const FORGET_MS = 15 * 60_000;

export function feedFor<T>(feed: Feed<T>, key: string, now?: number): Kept<T> | null {
  const kept = feed.get(key);
  if (!kept || (now !== undefined && now - kept.at > FORGET_MS)) return null;
  return kept;
}

/** ثلاثُ دوراتٍ بلا جواب ⇐ «جارٍ التحديث» */
export function isLate(kept: Kept<unknown> | null, now: number, everyMs: number): boolean {
  return kept === null || now - kept.at > everyMs * 3;
}
