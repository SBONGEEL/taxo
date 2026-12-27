// **صفحةٌ سقطت قراءتُها تعود وحدَها** — حين تعود الشبكة، وإلا كلَّ ربع دقيقة ما دامت ساقطة.
// قِيس على S21 (٢٨/١٢، 2247): «المستوى والمهام» بقيت تقول «لا يوجد اتصال بالإنترنت» بعد عودته، بلا زرٍّ يعيد — فلا يخرج منها إلا
// بتبديل التبويب. **وللقراءة الأولى وحدَها**: صفحةٌ فيها بيانٌ لا يُعاد جلبُها تحت يد صاحبها (`failed` = سقطت ولا بيانَ يُعرض).

import { useEffect, useState } from 'react';

const EVERY_MS = 15_000;

/** عدّادٌ يزيد كلَّما حان أن تُعاد القراءة — يوضع في مفاتيح تأثير القراءة */
export function useRetry(failed: boolean): number {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!failed) return undefined;
    const again = () => setTurn((current) => current + 1);
    const timer = setInterval(again, EVERY_MS);
    globalThis.addEventListener?.('online', again);
    return () => {
      clearInterval(timer);
      globalThis.removeEventListener?.('online', again);
    };
  }, [failed]);
  return turn;
}
