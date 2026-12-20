/** الوضع الليلي: يتبع النظام ما لم يختر المستخدم صراحةً.
 *
 * SPEC القسم 2 يفرض الوضع الليلي على تطبيق **الكبتن**؛ وهنا يتبع تفضيل
 * النظام لأن الخريطة تُستعمل ليلاً في السيارة، وستايل Mapbox نفسه يتبدل معه
 * (`streets-v12` نهاراً و`dark-v11` ليلاً).
 */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { syncSystemBars } from "@/lib/system-bars";

type ThemeChoice = "system" | "light" | "dark";

const KEY = "taxo.theme";

interface ThemeState {
  choice: ThemeChoice;
  dark: boolean;
  setChoice: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeState>({
  choice: "system",
  dark: false,
  setChoice: () => undefined,
});

function systemPrefersDark() {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setStoredChoice] = useState<ThemeChoice>(
    () => (localStorage.getItem(KEY) as ThemeChoice | null) ?? "system",
  );
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);

  const dark = choice === "system" ? systemDark : choice === "dark";

  // **قبل أيِّ أثرٍ في الأبناء** (SPEC §١٠٥/٢، عطبٌ مقيس): الخريطةُ تبني نمطَها من رموز `html.dark` في أثرها هي — **وآثارُ الأبناء
  // تجري قبل آثار الآباء**، فكان الصنفُ يُبدَّل بعد أن بُنيت الخريطةُ بألوان المظهر السابق: نهاريّةٌ في الليل. و`useLayoutEffect`
  // يجري قبل كلِّ `useEffect` في الشجرة، ويجري قبل أوّل رسمٍ فلا تُرسم لوحةٌ بالمظهر الخطأ
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document
      .querySelector('meta[name="theme-color"]')
      // **أرضُ TAXO 2.0** (`taxo2/tokens.css`: `--t2-bg`) — شريطُ النظام يجب أن يكون خلفيةَ الشاشة نفسها،
      // ولونٌ من لوحةٍ سابقة يترك خطاً غريباً أعلى الهاتف (كان `#14181d`/`#f2f0eb` من الهوية القديمة)
      ?.setAttribute("content", dark ? "#191b20" : "#f4f1ea");
    syncSystemBars(dark);
  }, [dark]);

  // **ويُعاد عند العودة إلى التطبيق وعند تبدّل وضع الهاتف** (أمرُ المالك ٢٠/١٢): أندرويد يعيد لونَ أيقونات الشريط إلى وضع **الهاتف**
  // حين يتبدّل ليلُه ونهارُه أو يعود التطبيقُ من الخلفيّة — ومظهرُ التطبيق المختارُ لم يتغيّر فلا يجري الأثرُ أعلاه، فتبقى أيقوناتٌ
  // بيضاءُ على أرضٍ فاتحة. فيُبلَغ المظهرُ ثانيةً عندهما (وبعد لحظةٍ أيضاً: النظامُ قد يرسم بعد الحدث)
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== "visible") return;
      syncSystemBars(dark);
      window.setTimeout(() => syncSystemBars(dark), 400);
    };
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    document.addEventListener("visibilitychange", again);
    query?.addEventListener("change", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      query?.removeEventListener("change", again);
    };
  }, [dark]);

  const setChoice = useCallback((next: ThemeChoice) => {
    localStorage.setItem(KEY, next);
    setStoredChoice(next);
  }, []);

  const value = useMemo<ThemeState>(
    () => ({ choice, dark, setChoice }),
    [choice, dark, setChoice],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
