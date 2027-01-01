// **أرنّ الهاتفُ فعلاً؟** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣) — يقوله من شغّل النغمة: الحزمةُ الأصليّةُ حين تجيب «رنّت»، أو نغمةُ التطبيق حين بدأ
// عزفُها. **ولا يُظنّ**: لا خبرَ ⇐ لا خبر.

type Listener = (rang: boolean) => void;
const listeners = new Set<Listener>();
/** النغمةُ تبدأ قبل أن تُرسم البطاقةُ التي تسأل عنها — فخبرُها يُحفظ لحظةً */
let last: { rang: boolean; at: number } | null = null;
const FRESH_MS = 3_000;

export function noteRing(rang: boolean): void {
  last = { rang, at: Date.now() };
  for (const each of [...listeners]) each(rang);
}

export function onRing(listener: Listener): () => void {
  listeners.add(listener);
  if (last && Date.now() - last.at < FRESH_MS) listener(last.rang);
  return () => {
    listeners.delete(listener);
  };
}
