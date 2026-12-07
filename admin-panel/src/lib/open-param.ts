/** **`?open=` — الصفحةُ تفتح السجلَّ الذي جاء به الإشعار** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٢).
 *
 * المسارُ يأتي من `recordPath` (`lib/alert-paths.ts`)؛ وهنا **الشقُّ الثاني**: الصفحةُ حين تصل صفوفُها تبحث عن المعرّف، فتفتح
 * درجَه (`useOpenParam`) أو تمرّر إليه وتعلّمه (`useFocusParam` — لصفحاتٍ بلا درج). **ثمّ يُسقط المفتاحُ من العنوان** كي لا
 * يُعاد فتحُه بعد أن يغلقه المشرف أو يُحدّث القائمة.
 *
 * **ومعرّفٌ لا صفَّ له في المعروض** (مُرشَّحٌ خارجاً أو حُسم) لا يُخترع له شيء: تبقى الصفحةُ كما هي، ويُقال ذلك سطراً.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

/** يفتح درجَ الصفّ الذي يطابق `?open=` مرّةً حين تصل الصفوف. يعيد ما لم يُوجد ليُقال. */
export function useOpenParam<T>(
  rows: T[] | null,
  matches: (row: T, id: string) => boolean,
  open: (row: T) => void,
): string | null {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("open");
  const [missing, setMissing] = useState<string | null>(null);
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted || rows === null || done.current === wanted) return;
    done.current = wanted;
    const row = rows.find((candidate) => matches(candidate, wanted));
    if (row !== undefined) open(row);
    else setMissing(wanted);
    params.delete("open");
    setParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, rows]);
  return missing;
}

/** **لصفحةٍ بلا درج**: يمرّر إلى `[data-open-id]` المطابق ويعلّمه لحظات. `ready` = وصلت الصفوف. */
export function useFocusParam(ready: boolean): string | null {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("open");
  const [missing, setMissing] = useState<string | null>(null);
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted || !ready || done.current === wanted) return;
    // **بعد الرسم** — الصفوفُ وصلت لكنّ عُقدَها تُرسم في الإطار التالي. **ويُعلَّم «تمّ» داخلَه**: إطارٌ أُلغي برسمٍ جديدٍ يُعاد
    const frame = window.requestAnimationFrame(() => {
      done.current = wanted;
      const node = document.querySelector<HTMLElement>(`[data-open-id="${CSS.escape(wanted)}"]`);
      if (node) {
        node.scrollIntoView({ block: "center", behavior: "smooth" });
        node.classList.add("ad-open-focus");
        window.setTimeout(() => node.classList.remove("ad-open-focus"), 8000);
      } else setMissing(wanted);
      params.delete("open");
      setParams(params, { replace: true });
    });
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, ready]);
  return missing;
}

/** **سطرُ «لم يُوجد»** — المعرّفُ جاء والصفُّ ليس في المعروض */
export const OPEN_MISSING = "السجلُّ الذي فتحه الإشعارُ ليس في هذه القائمة الآن — ربّما حُسم أو خارجَ المرشِّح.";
