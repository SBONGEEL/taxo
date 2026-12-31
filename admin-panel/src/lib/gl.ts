/** **محرّكُ خرائط اللوحة: MapLibre** (أمرُ المالك ٢٠٢٦-١٢-٣١، خرائطُ اللوحة) — كما في التطبيقين، وبالخريطة المجّانيّة نفسِها.
 *
 * كانت على Mapbox المدفوع بألوانٍ تكاد تساوي الأرض وبأسماءٍ مخفيّة. **والواجهةُ واحدةٌ فيما نستعمله** (الخريطة · العلامات · المصادر · الطبقات)، فالأنواعُ أنواعُ
 * `mapbox-gl` وحدَها ولا يدخل محرّكُها الحزمة. **وبلا مفتاحٍ ولا عقدٍ ولا كلفةٍ لكلِّ فتحة.**
 */
import maplibregl from "maplibre-gl";
import type mapboxgl from "mapbox-gl";

import "maplibre-gl/dist/maplibre-gl.css";

import { pub } from "@/taxo2/public-url";

const gl = maplibregl as unknown as typeof mapboxgl;

// **تشكيلُ العربيّة قبل أوّل خريطة** (`check:rtl` يزامن الملحق) — وبلاه تُقرأ الأسماءُ مقلوبةً أو لا تُرسم
if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
  // **الملحقُ يسجّل نفسَه بعد التحميل بلحظةٍ لا معه** (قِيس في عاملٍ وحدَه ٣١/١٢)، والمكتبةُ تسأل فور التحميل فتقول «فشل» ولا تعيد رسمَ الأسماء —
  // فيُحمَّل أوّلاً ثمّ يُعلَن، وإعلانُه يعيد رسمَ ما سبقه
  const url = new URL(pub("vendor/mapbox-gl-rtl-text.js"), location.href).href;
  void maplibregl
    .importScriptInWorkers(url)
    .then(() => new Promise((done) => window.setTimeout(done, 250)))
    .then(() => maplibregl.setRTLTextPlugin(url, false))
    .catch((error: unknown) => console.error("[gl] تعذّر تحميل ملحق العربية:", (error as Error).message));
}

export default gl;
