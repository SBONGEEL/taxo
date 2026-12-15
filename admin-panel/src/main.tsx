import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// **ترتيبُ الأوراق مقصود** (§٦٢/١٦): رموزُ TAXO 2.0 وأوّلياتُها أوّلاً، ثمّ إطارُ اللوحة وعُدّتُها وشاشاتُها، **ثمّ Tailwind أخيراً**
// — فأصنافُ العُدّة بمحدِّدٍ واحد، **وصنفُ المستدعي يغلب عند التساوي** (`border-danger text-danger` على زرٍّ ثانويّ).
import "@/taxo2";
import "@/t2/frame.css";
import "@/t2/kit.css";
import "@/t2/screens.css";
import "@/index.css";

import App from "@/App";
// **حوافُّ الشاشة** — مكوّنٌ واحدٌ في التطبيقات الثلاثة (`taxo2/edges.css`، أمرُ المالك ١٥/١٢ الثالث)
import { ScreenEdges } from "@/taxo2/Edges";
import { installPreloadReload } from "@/lib/chunk-retry";
import { installCrashReports } from "@/lib/crash-reports";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <ScreenEdges />
  </StrictMode>,
);
// **الحزمةُ تعمل** — فلا تعرض شبكةُ أمان الافتتاحيّة «تعذّر فتحُ اللوحة» (`taxo2/splash/plugin.ts`، أمرُ المالك ١٠/١٢ البند ١-هـ)
(window as unknown as { __taxoUp?: boolean }).__taxoUp = true;

// **قبل أيِّ شاشة**: عطبٌ في الإقلاع نفسِه يقع قبل أن تُرسم أولُ ورقة،
// وتركيبٌ داخل مكوّنٍ يفوته ما سقط قبله.
installPreloadReload();
installCrashReports("panel");
