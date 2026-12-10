/** **بابُ الافتتاحيّة في لوحة المشرف** (قرارُ المالك ٢٠٢٦-١٢-١٠: الافتتاحيّةُ نفسُها للكابتن والراكب والمشرف) — لا W1 هنا:
 * حين يكتمل الإقلاعُ (`Boot`: الإعداداتُ والجلسة، أو خطأٌ بزرّ إعادة المحاولة) وتنتهي الحركة، **يتّسع الـX في مكانه** فيكشف
 * شاشةَ الدخول أو اللوحةَ كما هما اليوم. */
import { useEffect } from "react";

import { openSplashDoor, splashWaitMs } from "@/taxo2/splash/door";

export function SplashDoor() {
  useEffect(() => {
    let cancel: () => void = () => undefined;
    const id = window.setTimeout(() => {
      cancel = openSplashDoor(null, () => undefined);
    }, splashWaitMs());
    return () => {
      window.clearTimeout(id);
      cancel();
    };
  }, []);
  return null;
}
