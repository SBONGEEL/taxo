import { IphoneGuide } from "@/components/IphoneGuide";
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";

import App from "@/App";
// **حوافُّ الشاشة** — مكوّنٌ واحدٌ في التطبيقات الثلاثة (`taxo2/edges.css`، أمرُ المالك ١٥/١٢ الثالث)
import { ScreenEdges } from "@/taxo2/Edges";
import "@/index.css";
import { listenForHandoff } from "@/lib/handoff-listener";
import { listenForInvite } from "@/lib/invite";
import { trackVisualViewport } from "@/lib/viewport";
import { installPreloadReload } from "@/lib/chunk-retry";
import { installCrashReports } from "@/lib/crash-reports";

// **يوقف نبضَ الخريطة حين يغيب التطبيق** (`index.css`: `html.is-hidden`).
// `requestAnimationFrame` تتوقف وحدها في الخلفية، أمّا حركاتُ CSS فتستمر في
// بعض المتصفحات — وتطبيقُ الكبتن يبقى مفتوحاً ساعاتٍ في السيارة.
// وهنا لا في مكوّن: المستمعُ واحدٌ لعمر الصفحة، ولا يُركَّب ويُفكَّك مع رسمة
document.addEventListener("visibilitychange", () => {
  document.documentElement.classList.toggle("is-hidden", document.hidden);
});

// **قبل أن تُرسم أيُّ ورقة**: تسقيفُ الأوراق يقرأ `--vvh`، ولوحةُ المفاتيح
// لا تُقلّص إطارَ التخطيط في WebView أندرويد (`lib/viewport.ts`)
trackVisualViewport();

/** **«التطبيقُ ركّب»** — يقرؤه صمّامُ الافتتاحيّة في `index.html` (`taxo2/splash/plugin.ts`): بلا هذه العلامة بعد تسع ثوانٍ
 *  (خطأٌ قبل أوّل رسم، حزمةٌ لم تصل) تُعرض «إعادة المحاولة» على الافتتاحيّة نفسِها بدل أن تبقى (البند ١-هـ، ٢٠٢٦-١٢-١٠). */
function Mounted() {
  useEffect(() => {
    (window as unknown as { __taxoUp?: boolean }).__taxoUp = true;
  }, []);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <Mounted />
    {/* **الآيفونُ وحدَه** — `null` على غيره */}
    <IphoneGuide />
    <ScreenEdges />
  </StrictMode>,
);

// عامل الخدمة: قشرةُ التطبيق تعمل بلا شبكة، وشاشةُ الانتظار لا تكون بيضاء
// (SPEC القسم 2: PWA بـ manifest وservice worker). يُسجَّل بعد التحميل كي لا
// ينافس أول رسمةٍ على الشبكة.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  });
}

// **يُسجَّل مرةً عند الإقلاع** — قبل أي شاشة، فالنيّةُ قد تسبق الرسم
listenForHandoff();
// **ورمزُ الدعوة كذلك** — رابطُ التطبيق ومُحيلُ التثبيت يسبقان «أنشئ حسابك»
listenForInvite();

// **قبل أيِّ شاشة**: عطبٌ في الإقلاع نفسِه يقع قبل أن تُرسم أولُ ورقة،
// وتركيبٌ داخل مكوّنٍ يفوته ما سقط قبله.
installPreloadReload();
installCrashReports("rider");
