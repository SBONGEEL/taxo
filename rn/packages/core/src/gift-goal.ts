// **«هديتك القادمة»** (الأمران الثاني عشر/٦ والرابع عشر/ثانياً) — الهديّةُ التي اختارها صاحبُ الهاتف هدفاً، وأين هو منها.
//
// **الاختيارُ على هاتفه وحدَه** (لا بابَ في الخادم ولا عمودَ في القاعدة)، **والأرقامُ كلُّها من الخادم**: رصيدُه وسعرُ الهديّة وحالُها كما
// يقولها متجرُ الهدايا الآن. ولا قاعدةَ نقاطٍ هنا ولا سعر.

import { useSyncExternalStore } from 'react';

/** ما يُقرأ من سطر المتجر — حقولُ `GiftItem` في عقد التطبيقَين بأسمائها */
export interface GoalItem {
  id: string;
  points: number | null;
  state: 'available' | 'soon' | 'sold_out' | 'not_eligible';
}

const goalKey = (userId: string) => `taxo.gift-goal.${userId}`;
const seenKey = (userId: string) => `taxo.gift-points-seen.${userId}`;

const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // تخزينٌ ممتلئ ⇐ لا يُحفظ الاختيار، ولا يسقط شيء
  }
}

export function setGiftGoal(userId: string, itemId: string | null): void {
  write(goalKey(userId), itemId);
  for (const tell of listeners) tell();
}

/** الهديّةُ المختارة — تتبدّل في الرئيسيّة لحظةَ تُختار في المتجر */
export function useGiftGoal(userId: string | undefined): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (userId ? read(goalKey(userId)) : null),
  );
}

/** **كم كسب منذ آخر مرّةٍ رأى فيها الرئيسيّة** — يُقال مرّةً ثمّ يُنسى. أوّلُ مرّةٍ على هذا الهاتف لا تُقال: لا يُعرف ما قبلها */
export function takeGiftGain(userId: string, total: number): number {
  const before = read(seenKey(userId));
  write(seenKey(userId), String(total));
  const was = Number(before);
  return before === null || !Number.isFinite(was) ? 0 : Math.max(0, total - was);
}

export interface GiftRoadState<I extends GoalItem> {
  stage: 'none' | 'way' | 'near' | 'done' | 'out';
  /** ما قُطع: 0 إلى 1 */
  progress: number;
  /** كم بقي */
  short: number;
  item: I | null;
}

/** من عُشر الطريق الأخير تقريباً يُقال «اقتربت» */
const NEAR = 0.85;

/** أين هو من هديّته — و`null` لا طريقَ يُرسم: لا هديّةَ متاحةٌ في متجر بلده تُختار */
export function giftRoadOf<I extends GoalItem>(items: readonly I[], available: number, goalId: string | null): GiftRoadState<I> | null {
  const item = goalId === null ? null : (items.find((row) => row.id === goalId) ?? null);
  const open = items.some((row) => row.state === 'available' && row.points !== null);
  if (item === null || item.points === null) return open ? { stage: 'none', progress: 0, short: 0, item: null } : null;
  const progress = Math.max(0, Math.min(1, available / Math.max(1, item.points)));
  const short = Math.max(0, item.points - available);
  // **هديّةٌ نفدت لا تُعرض هدفاً** — يُقال ذلك ويُدعى إلى غيرها؛ وإن لم يبقَ في المتجر غيرُها فلا طريق
  if (item.state !== 'available') return open ? { stage: 'out', progress, short, item } : null;
  if (short === 0) return { stage: 'done', progress: 1, short, item };
  return { stage: progress >= NEAR ? 'near' : 'way', progress, short, item };
}
