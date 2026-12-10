/**
 * **التحديثُ الحيّ لحال الحساب والوثائق** (أمرُ المالك ١٨، ٢٠٢٦-١٢-١٠).
 *
 * كانت شاشةُ الانتظار وشاشةُ الوثائق تقرآن مرّةً عند الفتح، فيعتمد المشرفُ الوثيقةَ أو الحسابَ **ويبقى الكبتنُ أمام «قيد المراجعة»**
 * حتى يغلق التطبيقَ ويفتحه. والآن تُعاد القراءةُ من ثلاثة أبواب:
 *
 *   1. **العودةُ إلى المقدّمة** — `visibilitychange` (الغلافُ يرفعه عند `resume` أيضاً).
 *   2. **وصولُ إشعارٍ والتطبيقُ مفتوح** — `PushRouter` يطلق `ACCOUNT_CHANGED` مع كلِّ إشعارٍ يُستقبل؛ والإشعارُ نفسُه يُرسم كما كان.
 *   3. **نبضٌ كلَّ ٣٠ ثانيةً ما دامت الشاشةُ ظاهرة** — الشبكةُ الحيّة للكبتن (المقبس) لا تُفتح قبل اعتماده، فالنبضُ هو قناتُه الحيّة هنا.
 *
 * **ولا يمسّ منطقَ الاعتماد**: يقرأ ما تقوله الخلفيةُ وحدَه، ولا يقرّر شيئاً.
 */
import { useEffect, useRef } from "react";

export const ACCOUNT_CHANGED = "taxo:account-changed";

/** يُنادى من باب الإشعارات — كلُّ إشعارٍ قد يحمل قبولَ وثيقةٍ أو اعتمادَ حساب. */
export function announceAccountChanged(): void {
  window.dispatchEvent(new Event(ACCOUNT_CHANGED));
}

const PULSE_MS = 30_000;

/** يعيد `refresh` عند العودة إلى المقدّمة، ومع كلِّ إشعار، وكلَّ ٣٠ ثانيةً والشاشةُ ظاهرة. */
export function useLiveRefresh(refresh: () => unknown, enabled = true): void {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      if (document.hidden) return;
      try {
        const result = latest.current();
        if (result && typeof (result as Promise<unknown>).catch === "function") (result as Promise<unknown>).catch(() => undefined);
      } catch {
        // قراءةٌ تتعثّر لا تُسقط الشاشة — والنبضُ التالي يعيدها
      }
    };
    const onVisible = () => {
      if (!document.hidden) run();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(ACCOUNT_CHANGED, run);
    window.addEventListener("focus", run);
    const timer = window.setInterval(run, PULSE_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(ACCOUNT_CHANGED, run);
      window.removeEventListener("focus", run);
      window.clearInterval(timer);
    };
  }, [enabled]);
}
