/** ملفُّ الكبتن: حالتُه ومركبتُه ومستنداتُه، مقروءةً مرةً ويقرؤها الجميع.
 *
 * حالةُ الكبتن (`pending` / `approved` / …) هي ما يقرّر أيَّ شاشةٍ يرى بعد
 * الدخول، فمكانُها فوق المسارات لا داخل شاشة. وتُقرأ من `GET /drivers/me`
 * وحده — لا تُخمَّن من وجود مستندات ولا من نجاح تسجيل.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import { ApiError } from "@/api/client";
import { getDriverProfile } from "@/api/endpoints";
import type { DriverProfile } from "@/api/types";
import { readBoot, writeBoot } from "@/lib/boot-cache";
import { tr } from "@/lib/i18n";
import { useSession } from "@/lib/session";

interface DriverState {
  profile: DriverProfile | null;
  loading: boolean;
  /** **تعذّر أوّلُ جلبٍ ولا ملفَّ بعد** — نصُّه للعرض مع «أعد المحاولة» (`retry`)، لا دوّامةٌ بلا نهاية (قِيس ١٥/١٢ بطلباتٍ ساقطة) */
  error: string | null;
  refresh: () => Promise<void>;
  retry: () => void;
}

const DriverContext = createContext<DriverState>({
  profile: null,
  loading: true,
  error: null,
  refresh: async () => undefined,
  retry: () => undefined,
});

export function DriverProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setProfile(await getDriverProfile());
  }, [user]);

  // **بالمُعرِّف لا بالكائن**: `user` كائنٌ جديدٌ مع كلِّ تحديثِ جلسة، فالاعتمادُ
  // عليه يُعيد الجلبَ بلا سبب — وكلُّ إعادةِ جلبٍ فرصةٌ لأن يسقط الملفُّ كلُّه
  const userId = user?.id ?? null;

  const load = useCallback(() => {
    if (!userId) return;
    setLoading(true);
    getDriverProfile()
      .then((next) => {
        setProfile(next);
        writeBoot("driver", next);
        setError(null);
      })
      // **جلبٌ متعثّرٌ لا يمسح ملفاً قائماً** (قِيس في تشغيل المرحلة 13):
      // كان `setProfile(null)` — ونداءٌ واحدٌ يفشل بعد إنهاء رحلةٍ يترك
      // الكبتنَ أمام دوّامةٍ لا تنتهي أبداً (`DriverHome` يرسم `Loading` ما دام
      // الملفُّ فارغاً)، في اللحظة التي عليه أن يقبض فيها مالاً. والصامتُ هنا
      // أسوأُ من الخطأ: لا رسالةَ ولا زرَّ إعادة — **فيُحفظ نصُّه** ويقوله `DriverHome` حين لا ملفَّ (١٥/١٢)
      .catch((caught: unknown) =>
        setError(caught instanceof ApiError ? caught.message : tr("تعذّر تحميلُ ملفّك — تحقّق من الاتّصال وأعد المحاولة")),
      )
      .finally(() => setLoading(false));
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setError(null);
      return;
    }
    // **آخرُ ملفٍّ عرفه هاتفُه، وهو معتمَد** (أمرُ الجودة ٢٩/١٢: كانت الرئيسيّةُ تنتظر الشبكةَ ثانيتين) — يُرسم به الآن ويحلّ جوابُ
    // الخادم محلَّه. **ولا يقول «متصل»**: تلك من المقبس وحدَه (`lib/ride`). وغيرُ المعتمَد ينتظر الخادم: شاشتُه حكمٌ لا رسم
    const known = readBoot<DriverProfile>("driver");
    if (known !== null && known.user.id === userId && known.driver.status === "approved") setProfile(known);
    load();
  }, [userId, load]);

  const value = useMemo<DriverState>(
    () => ({ profile, loading, error, refresh, retry: load }),
    [profile, loading, error, refresh, load],
  );

  return (
    <DriverContext.Provider value={value}>{children}</DriverContext.Provider>
  );
}

export function useDriver() {
  return useContext(DriverContext);
}
