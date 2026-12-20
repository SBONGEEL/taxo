/** الوضع: **ليليٌّ افتراضاً** في اللوحة كذلك، كما يبدأ نموذجُ التصميم.
 *
 * ولا يتبع النظام: من يقرأ جداولَ مالٍ ساعاتٍ متصلة لا تتبدّل شاشتُه تحت
 * عينيه مع غروب الشمس. التبديل قرارُه من زرّ الرأس، ويُحفظ.
 *
 * والصنف على `<html>`: `.dark` معرّفٌ مع الجذر العاري في `index.css` فيعمل
 * التطبيق ليلياً حتى قبل أن يُقلع React.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { syncSystemBars } from "@/lib/system-bars";

type ThemeChoice = "dark" | "light";

const KEY = "taxo.admin.theme";

interface ThemeState {
  choice: ThemeChoice;
  dark: boolean;
  setChoice: (choice: ThemeChoice) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeState>({
  choice: "dark",
  dark: true,
  setChoice: () => undefined,
  toggle: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setStoredChoice] = useState<ThemeChoice>(
    () => (localStorage.getItem(KEY) as ThemeChoice | null) ?? "dark",
  );

  const dark = choice === "dark";

  // **قبل أيِّ أثرٍ في الأبناء** (SPEC §١٠٥/٢، عطبٌ مقيس): الخريطةُ تبني نمطَها من رموز `html.dark` في أثرها هي — **وآثارُ الأبناء
  // تجري قبل آثار الآباء**، فكان الصنفُ يُبدَّل بعد أن بُنيت الخريطةُ بألوان المظهر السابق: نهاريّةٌ في الليل. و`useLayoutEffect`
  // يجري قبل كلِّ `useEffect` في الشجرة، ويجري قبل أوّل رسمٍ فلا تُرسم لوحةٌ بالمظهر الخطأ
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.classList.toggle("light", !dark);
    document
      .querySelector('meta[name="theme-color"]')
      // **لونُ شريط النظام لونُ الصفحة** — الإسفلتُ والحجرُ من رموز TAXO 2.0 (`--t2-bg`)، لا لوحةُ `DESIGN.md` القديمة
      ?.setAttribute("content", dark ? "#191b20" : "#f4f1ea");
    // **وأيقوناتُ شريط الهاتف تتبع المظهر** (أمرُ المالك ٢٠/١٢): داكنةٌ في الفاتح وفاتحةٌ في الداكن
    syncSystemBars(dark);
  }, [dark]);

  // **ويُعاد عند العودة إلى التطبيق وعند تبدّل وضع الهاتف** — النظامُ قد يعيد ضبطَ الإقلاع والمظهرُ لم يتغيّر (وبعد لحظةٍ أيضاً)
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
    () => ({
      choice,
      dark,
      setChoice,
      toggle: () => setChoice(dark ? "light" : "dark"),
    }),
    [choice, dark, setChoice],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
