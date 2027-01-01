/** خريطة Mapbox — العنصر الوحيد الذي يعرف واجهة `mapbox-gl` (SPEC القسم 2).
 *
 * ثلاث مسؤوليات:
 *
 * 1. **سيارات الكباتن القريبين** قبل الطلب: أيقونةٌ تدور مع الاتجاه، وحركتُها
 *    **مُنعَّمة بالـ interpolation** كما ينص القسم 10 — البثّ يصل كل خمس
 *    ثوانٍ، فبلا تنعيمٍ تقفز السيارة قفزةً كل خمس ثوانٍ.
 * 2. **موقع الكبتن المُسنَد** أثناء الرحلة (كل ثلاث ثوانٍ، بنفس التنعيم).
 * 3. **دبوسا الانطلاق والوصول**، والخطُّ بينهما.
 *
 * الخط بين النقطتين **مستقيمٌ لا مسار طريق**: هندسة المسار تأتي من Mapbox
 * Directions، ونداؤها من الخلفية حصراً (القسم 2/14) وما تعيده للواجهة مسافةٌ
 * ومدةٌ وسعر لا خطٌّ مرسوم. وخطٌّ نرسمه من عندنا يوهم بمسارٍ لم يقله أحد.
 *
 * وبلا توكن (عقد Mapbox غير مفعّل) تظهر خلفيةٌ محايدة بدل شاشةٍ بيضاء: بقية
 * التطبيق تعمل — الطلبُ يقع بالإحداثيات لا بالخريطة.
 */

import { carTopSrc } from "@/taxo2/cars";
import { mountFx } from "@/taxo2/Fx";
import { carZoomScale, clearOfPickup, declutter, isRealMove, travelHeading } from "@/taxo2/mapCars";
import mapboxgl from "mapbox-gl";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  forwardRef,
} from "react";

import "mapbox-gl/dist/mapbox-gl.css";

// **تشكيلُ العربية قبل إنشاء الخريطة** — للوحدة أثرٌ جانبيٌّ (تسجيلُ الملحق)
// **يقع باستيراد الاسم كما يقع بالاستيراد المجرَّد**: الوحدةُ تُقيَّم مرّةً
// عند أوّل استيرادٍ أياً كانت صيغتُه، فيسبق كلَّ `new mapboxgl.Map` هنا.
import { roomyPadding } from "@/lib/map-room";
import { MAP_LANGUAGE } from "@/lib/map-rtl";
import { engine, markOpenMapFailed, useOpenMap } from "@/lib/map-engine";
import { buildOpenStyle, openMapColors, openTransformRequest } from "@/lib/open-map-style";
import { foldedAttribution } from "@/lib/map-attribution";
import { applyLabels, bindPlaceTap, drawOwnPlaces, labelColors, styleSymbolLayer, useMapPlaces } from "@/lib/map-labels";
import { bindOpenTap, drawOpenPlaces, drawReports, drawTraffic, useOpenLayers } from "@/lib/open-layers";

import type { Coordinates, NearbyDriver, RideDriverSkin } from "@/api/types";
import { trimRoute } from "@/lib/route-line";
import { skinImageUrl, skinSizePx } from "@/lib/skin";
import { useMapboxMissing } from "@/lib/config";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils"; import { tr } from "@/lib/i18n";
import { hasLayer } from "@/lib/map-guard";

/** **خريطةُ TAXO 2.0 هادئةٌ في المظهرين** (§٦١-د: «بلا معالمَ ولا ازدحامِ شوارع»): قاعدةُ Mapbox الأهدأ لكلِّ مظهر، ثمّ تُصبغ
 *  بلغة «TaxoMap» من رموز الهوية عند كلِّ تحميلٍ للستايل (`calmLook`) — **وفي الليل برموزه الداكنة كخريطة الكبتن**. كان الليلُ
 *  «كما كان» (بنمط Mapbox القديم ودبابيسَ حمراءَ وخضراء) يومَ كانت الشاشاتُ الليليةُ قديمة؛ **وصارت TAXO 2.0 (§٦٢/٣) فتبعتها
 *  الخريطة** (رآه وكيلُ «p3a» ٢٠٢٦-١٠-٠٦). */
const STYLE_LIGHT = "mapbox://styles/mapbox/light-v11";

/** الطرقُ الكبرى بيضاء والصغرى أخفتُ منها — كما ترسمهما «TaxoMap». */
const MAJOR_ROADS = [
  "motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link",
  "secondary", "secondary_link", "tertiary", "tertiary_link",
];
/** ما يبقى من الطرق حين تبتعد الكاميرا (تحت ١٣) — الشرايينُ وحدَها. */
const ARTERIAL_ROADS = ["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"];

/** **صبغُ الخريطة بلغة الهوية** — الأرضُ والحدائقُ والطرقُ من رموز `--t2-map-*` على الحاوية (`t2 t2-map`)، **وكلُّ اسمٍ
 *  ومَعلمٍ ومبنى وحدٍّ يُخفى**. والألوانُ تُقرأ من الرموز لا تُكتب هنا: `paint` في mapbox لا يقرأ `var()`. **وبلا رموزٍ لا صبغ**
 *  — تبقى القاعدةُ الهادئةُ كما هي، ولا لونَ يُخترع. */
function calmLook(instance: mapboxgl.Map, host: HTMLElement, labels: boolean) {
  const css = getComputedStyle(host);
  const token = (name: string) => css.getPropertyValue(name).trim();
  const land = token("--t2-map-land");
  const park = token("--t2-map-park");
  const road = token("--t2-map-road");
  const minor = token("--t2-map-road-minor");
  if (!land || !park || !road || !minor) return;
  const colors = labelColors(host, labels);
  const clutter = /building|^admin|waterway|-case|road-(path|steps|pedestrian|rail|construction)|aeroway|ferry|aerialway|transit|hillshade|contour/;
  for (const layer of instance.getStyle()?.layers ?? []) {
    const { id, type } = layer;
    try {
      // **الأسماءُ بمفتاحها** (SPEC §٧١-د، `lib/map-labels`): مشتعلاً تظهر بألوان الهوية، ومطفأً تُخفى كما كانت
      if (type === "symbol") {
        styleSymbolLayer(instance, id, colors);
      } else if (clutter.test(id)) {
        instance.setLayoutProperty(id, "visibility", "none");
      } else if (type === "background") {
        instance.setPaintProperty(id, "background-color", land);
      } else if (type === "fill" && id === "land") {
        instance.setPaintProperty(id, "fill-color", land);
      } else if (type === "fill" && (id.startsWith("landcover") || id.startsWith("national-park"))) {
        instance.setPaintProperty(id, "fill-color", park);
      } else if (type === "fill" && id.startsWith("landuse")) {
        instance.setPaintProperty(id, "fill-color", [
          "match", ["get", "class"],
          ["park", "pitch", "grass", "wood", "scrub", "garden", "national_park", "cemetery"], park,
          land,
        ]);
      } else if (type === "line" && /^(road|bridge|tunnel)-/.test(id)) {
        instance.setPaintProperty(id, "line-color", ["match", ["get", "class"], MAJOR_ROADS, road, minor]);
        // **وتهدأ الشوارعُ حين تبتعد الكاميرا** (R06 بالطريق كلِّه، كما رُسم: طرقٌ كبرى وحدَها): تحت ١٣ لا يُرسم إلا
        // `ARTERIAL_ROADS`، والباقي يظهر حتى ١٤٫٥ — والقريبُ (R05 على ١٥) كما هو
        instance.setPaintProperty(id, "line-opacity", [
          "interpolate", ["linear"], ["zoom"],
          13, ["match", ["get", "class"], ARTERIAL_ROADS, 1, 0],
          14.5, 1,
        ]);
      }
    } catch {
      // طبقةٌ لا تحمل هذه الخاصّية — تُترك كما هي
    }
  }
}

/** **سيارةُ الهوية** (TaxoMap): جسمٌ بالحبر بحافّةٍ بيضاء، وزجاجٌ أماميٌّ بالجمر وخلفيٌّ أخفت — 16×30.
 *
 * **وفوقها سيارةُ TAXO ثلاثيّةُ الأبعاد من الأعلى** (أمرُ المالك ٢٠/١١ الثامن): صورةٌ تغطّي المرسومةَ حين تصل، **وإن لم تصل بقيت المرسومة**
 * — فالعلامةُ لا تفرغ أبداً على شبكةٍ بطيئة (قاعدةُ `driverElement` نفسُها). */
function t2CarMarkup(): string {
  return `<span class="t2-map-car"><i class="t2-map-car-front"></i><i class="t2-map-car-back"></i><img class="t2-map-car3" src="${carTopSrc()}" alt="" decoding="async"></span>`;
}
const STYLE_DARK = "mapbox://styles/mapbox/dark-v11";

// زمن تنعيم الحركة: أقصر قليلاً من دورة البثّ، فتصل السيارة موضعها الجديد
// قبيل وصول التالي بدل أن تتقطع الحركة أو تتأخر عنه
//
// **وصار حدَّه الأدنى لا قيمتَه** (§٧٥-ج): الكبتنُ يبثّ كلَّ ١٠–٤٥ ثانيةً لا كلَّ ثلاث، فانتقالُ ثلاث ثوانٍ ثمّ وقوفٌ أربعين قفزةٌ
// مقنَّعة — **فالانتقالُ بطول الفاصل الحقيقيّ بين تحديثين** (حتى سقفه) **وبسرعةٍ ثابتة**: سيارةٌ تسير لا نقطةٌ تتسارع وتقف
const NEARBY_TWEEN_MS = 4_500;
const DRIVER_TWEEN_MS = 2_800;
const NEARBY_TWEEN_MAX_MS = 45_000;
const DRIVER_TWEEN_MAX_MS = 20_000;

/** **ما بين مركز السيارة المُسنَدة وعلامة الراكب** عند التقريب ١٦ — نصفُ السيارة ونصفُ العلامة وفسحةٌ بينهما */
const CLEAR_OF_PICKUP_PX = 34;
/** **ما بين مركزَي سيارتين قريبتين** عند التقريب ١٦ — أقلُّ منه تكدُّسٌ يُفرَّق */
const SPREAD_PX = 26;

function setOffsetIfChanged(entry: { marker: mapboxgl.Marker; offset?: [number, number] }, next: [number, number]): void {
  const now = entry.offset ?? [0, 0];
  if (Math.abs(now[0] - next[0]) < 0.5 && Math.abs(now[1] - next[1]) < 0.5) return;
  entry.offset = next;
  entry.marker.setOffset(next);
}

/** طولُ الانتقال من الفاصل الحقيقيّ — بين الأدنى والسقف */
function tweenFor(gap: number | null, floor: number, ceiling: number): number {
  return gap === null ? floor : Math.min(ceiling, Math.max(floor, gap));
}

/** اتجاهُ القطعة بالدرجات — لإعادة دفعة الرحلة: الاتجاهُ من المسار نفسِه لا من بوصلةٍ قد تغيب */
function bearing(a: Coordinates, b: Coordinates): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
  const x =
    Math.cos(a.lat * rad) * Math.sin(b.lat * rad) -
    Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

/** حشوُ الإطار بالبكسل — والافتراضيُّ (`FIT_PADDING`) لورقةٍ قائمةٍ فوق شريط التبويب. */
export interface FitPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const FIT_PADDING: FitPadding = { top: 90, bottom: 320, left: 60, right: 60 };

export interface MapHandle {
  /** يعيد التوسيط على نقطة (عند الضغط على «موقعي»). */
  flyTo: (point: Coordinates, zoom?: number) => void;
  /** يضبط الإطار ليضم النقطتين معاً — و`padding` لمن يعرف ما يغطّي الخريطةَ (ورقةُ «R06» بارتفاعها). */
  fitBounds: (a: Coordinates, b: Coordinates, padding?: Partial<FitPadding>) => void;
  center: () => Coordinates | null;
}

interface MapViewProps {
  token: string | null;
  center: Coordinates;
  zoom?: number;
  drivers?: NearbyDriver[];
  pickup?: Coordinates | null;
  dropoff?: Coordinates | null;
  driverLocation?: {
    lat: number;
    lng: number;
    heading: number | null;
    /** نقاطُ دفعة الرحلة (§٧٥-ج) — `[lat, lng, heading, ms_before_last]` */
    path?: [number, number, number | null, number][];
  } | null;
  /** **مركبةُ الكبتن المُسنَد** — تصل بعد القبول وحدَه (`RideDriverSkin`).
   *
   *  **ولا تمسّ سياراتِ الكباتن القريبين**: تلك تبقى كما هي قبل القبول، فلا
   *  حقلَ ولا شكلَ يُستدلّ منه على مركبة أحد على الخريطة الحرّة (§10).
   *  و`null`/غيابٌ يرسم السيارةَ العامّة **بلا أيِّ فرقٍ مرئيّ**. */
  driverSkin?: RideDriverSkin | null;
  interactive?: boolean;
  /** خطُّ الوصل بين النقطتين. **يُطفأ في شريط التفاصيل** (القرار 38): هناك
   *  المسارُ الفعليُّ مسجَّلٌ في `ride_route_points` ولا منفذَ يقرؤه، فخطٌّ
   *  مستقيمٌ من عندنا يوهم بمسارٍ لم يقله أحد. */
  tripLine?: boolean;
  /** **مسارُ الرحلة على الطرق كما قاله Mapbox** — `[[lng, lat], …]` (البند ٨).
   *
   *  حين يصل يُرسم **متّصلاً**، وحين يغيب يبقى الخطُّ المستقيمُ **متقطّعاً**:
   *  والتقطيعُ هو ما يفرّق بينهما بلا نصّ — مستقيمٌ يقول «بينكما»، ومتّصلٌ
   *  يقول «هذا الطريق». وهو تفريقُ القرار 38 نفسِه: يمنع خطاً نرسمه نحن، لا
   *  مساراً قاله Mapbox. */
  routePoints?: number[][] | null;
  /** **معاينةُ مسار الأجرة في ورقة الطلب الجديدة** (SPEC §١٠٢) — هالةٌ تحت الخطّ ورسمٌ متدرّجٌ قصير. وبلا القيمة لا يتغيّر شيء */
  routeGlow?: boolean;
  /** موضعُ الكبتن الآن — ما قبله من المسار يُقصّ (تتبّعُ التقدّم بعد البدء). */
  trimAt?: Coordinates | null;
  /** نبضةٌ حول موقع المستخدم — لونُها `--brand` فتتبع الوضعَ والسِمة. */
  showMyLocation?: Coordinates | null;
  /** نبضةٌ حول دبوس الانطلاق **أثناء البحث عن كبتن** — تتوقف عند القبول. */
  searching?: boolean;
  onMoveEnd?: (center: Coordinates) => void;
  /** **لمسُ مكانٍ من أماكننا** — اسمُه وموضعُه، والشاشةُ تعرض «انطلاق» أو «وجهة» (§٣/٣ من أمر ١٨/١١ الثاني) */
  onPlaceTap?: (place: { name: string; lat: number; lng: number; kind?: string }) => void;
  /** **طبقةُ الازدحام** (أمرُ المالك ١٨/١١ السابع ٣-٢) — يشعلها الراكبُ من الخريطة؛ ولا تُرسم إلا والمفتاحُ مشتعلٌ لسوقه */
  liveTraffic?: boolean;
  className?: string;
  /** **ما يغطّي أسفلَ الخريطة بالبكسل** — ورقةُ «R06» الملتصقة. **شعارُ Mapbox ونسبتُه شرطُ الرخصة** فيرتفعان فوقها
   *  ولا يُرسمان عليها. وبلا قيمةٍ لا يُكتب على الحاوية شيء. */
  controlsInset?: number;
}

interface TweenedMarker {
  marker: mapboxgl.Marker;
  from: Coordinates;
  to: Coordinates;
  /** الاتجاهُ يُنعَّم كالموضع — **وإلا دارت الأيقونةُ قفزةً** مع كل بثّ. */
  headingFrom: number;
  headingTo: number;
  startedAt: number;
  duration: number;
  /** **متى تغيّر موضعُها آخرَ مرّة** — منه طولُ الانتقال التالي (§٧٥-ج) */
  changedAt: number | null;
  /** **إزاحتُها على الشاشة** (تفريقٌ أو إفساحٌ لعلامة الراكب) — تُكتب حين تتغيّر وحدَها */
  offset?: [number, number];
  /** **سرعةٌ ثابتة** لانتقالٍ طويل — والتسارعُ والتباطؤُ للقصير وحدَه */
  linear: boolean;
  /** **نقاطُ دفعة الرحلة** بأزمانها من `startedAt` — تُعاد على المسار بدل خطٍّ مستقيم */
  waypoints: { at: number; lat: number; lng: number }[] | null;
  element: HTMLElement;
  /** **أتدور العلامةُ مع الاتجاه؟** — العلويّةُ المرسومةُ تدور، والرندرُ
   *  الواقعيُّ ثابت (`map_rotates` في الصفّ، لا استنتاجاً من الندرة). */
  rotates: boolean;
}

/** **سيارةٌ من فوق، بألوان النظام** (قرارُ المالك 2026-08-22).
 *
 * **العلّة**: كان المرسومُ سهماً مثلثاً بـ`#facc15` — قيمةٌ نجت من كنس 12-أ،
 * حين حُذف الأصفرُ من اللوحة (§1.1 لا لونَ علامةٍ فيها). فبقيت في ملفٍّ واحدٍ
 * قيمةٌ لا يعرفها أحد، **ولا حارسَ يراها**: صنفٌ مكتوبٌ بيد لا يمرّ بالسلّم.
 *
 * **واللونُ `--tx`** لأنه **ينقلب مع السمة**: داكنٌ على خريطةٍ فاتحة، فاتحٌ على
 * داكنة — فلا يذوب في البلاط في إحداهما. ولون ثابتٌ مهما كان جميلاً يختفي في
 * سمةٍ واحدةٍ من اثنتين.
 *
 * **وبلا اتجاهٍ تُرسم كما تُرسم بالاتجاه** — نفسُ الشكل عند صفر، **ولا شكلَ
 * ثانٍ**: شكلٌ يخصّ من لا اتجاهَ له يجعل **الغيابَ مرئياً**، فيصير علامةً على
 * كبتنٍ لا يبثّ اتجاهه. وهو **مبدأُ عطب الإعفاء نفسُه** (`test_photo_leak.py`):
 * **التمييزُ المرئيُّ وشايةٌ حتى حين يبدو تحسيناً.**
 */
function carElement(t2 = false): HTMLElement {
  const element = document.createElement("div");
  element.className = "taxo-car";
  // **القياسُ لا التقدير**: 30×30 مقيسٌ على عرض 390 بكسل — التفصيل في التقرير.
  // **وفي نهار TAXO 2.0 سيارةُ الهوية** — والغلافُ والدورانُ هما هما
  element.innerHTML = t2 ? t2CarMarkup() : `
    <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"
         style="filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.45))">
      <g fill="var(--tx)" stroke="var(--inv)" stroke-width="0.7">
        <rect x="4.2" y="1.6" width="2.1" height="4.4" rx="0.9"/>
        <rect x="17.7" y="1.6" width="2.1" height="4.4" rx="0.9"/>
        <rect x="4.2" y="18" width="2.1" height="4.4" rx="0.9"/>
        <rect x="17.7" y="18" width="2.1" height="4.4" rx="0.9"/>
        <path d="M12 1.2c-2.4 0-4.1 1.1-4.6 3.2l-.7 3.3c-.3 1.5-.4 3-.4 4.3
                 0 2.5.2 5 .6 7.4.2 1.4 2.1 2.4 5.1 2.4s4.9-1 5.1-2.4c.4-2.4
                 .6-4.9.6-7.4 0-1.3-.1-2.8-.4-4.3l-.7-3.3C16.1 2.3 14.4 1.2 12 1.2Z"/>
      </g>
      <path d="M8.6 6.6c.5-1.1 1.7-1.7 3.4-1.7s2.9.6 3.4 1.7l.5 1.6c-1.2-.5-2.5-.7-3.9-.7
               s-2.7.2-3.9.7Z" fill="var(--inv)" opacity="0.85"/>
    </svg>`;
  // **الدورانُ يعيش على ابنٍ داخليّ** (وقع مقيساً في تطبيق الكبتن 2026-08-27):
  // mapbox تكتب `transform: translate(...)` على العنصر الذي تُسلَّمه، وترتيبُ
  // CSS هو `translate → rotate → scale → transform` — أي أن `transform` يُطبَّق
  // أوّلاً **ثم يُدار ناتجُه**. فدورانُ الرأس يُدير إزاحةَ mapbox نفسَها
  // فتهبط السيارةُ في غير موضعها. **وهي قاعدةُ `pulseElement` أدناه بعينها.**
  const inner = document.createElement("div");
  inner.className = "taxo-car-rot";
  // **مقاسُ المحتوى**: mapbox تزيح بـ`translate(-50%,-50%)` من مقاس العنصر،
  // فغلافٌ يمتدّ إلى عرض الخريطة يقذف العلامةَ بنصف ذلك العرض
  inner.style.display = "block";
  inner.style.width = "max-content";
  inner.replaceChildren(...element.childNodes);
  element.appendChild(inner);
  element.style.width = "max-content";
  element.style.willChange = "transform";
  return element;
}

/** **الطبقةُ التي تدور** — ولا تُدار القشرةُ التي تملكها mapbox. */
function headingLayer(element: HTMLElement): HTMLElement {
  return element.querySelector<HTMLElement>(".taxo-car-rot") ?? element;
}

/** علامةُ الكبتن المُسنَد — **السيارةُ العامّة، أو مركبتُه إن كانت له**.
 *
 * **والسيارةُ العامّةُ تُرسم أولاً دائماً**، والرسمةُ تحلّ محلَّها **عند
 * وصولها لا قبله**: علامةٌ فارغةٌ تنتظر صورةً على شبكةٍ بطيئة **تُرى فرقاً
 * بين كبتنٍ وكبتن** — وصورةٌ لا تصل أبداً (٤٠٤، عقدٌ محذوف، شبكةٌ ساقطة)
 * تترك الراكبَ بلا سيارةٍ على الخريطة. **فالسقوطُ إلى العامّة لا يُرى**،
 * وهو الشكلُ الثالثَ عشر مطبَّقاً: الغيابُ لا يُميَّز عن الحضور.
 */
function driverElement(skin: RideDriverSkin | null | undefined, t2 = false): HTMLElement {
  const element = carElement(t2);
  if (!skin) return element;

  const generic = element.querySelector(t2 ? ".t2-map-car" : "svg");
  const size = skinSizePx(skin);
  const image = document.createElement("img");
  // **وصفٌ فارغٌ بقصد**: اسمُ المركبة مكتوبٌ في بطاقة الكبتن، وقارئُ الشاشة
  // لا يحتاج أن يسمعه مرةً ثانيةً من علامةٍ على خريطة
  image.alt = "";
  image.width = size;
  image.height = size;
  image.style.display = "none";
  image.style.objectFit = "contain";
  image.style.filter = "drop-shadow(0 1px 3px rgb(0 0 0 / 0.45))";
  image.addEventListener(
    "load",
    () => {
      image.style.display = "block";
      if (generic instanceof SVGElement || generic instanceof HTMLElement) generic.style.display = "none";
    },
    { once: true },
  );
  image.src = skinImageUrl(skin.image_url);
  headingLayer(element).appendChild(image);
  addSkinEffect(element, skin, size);
  return element;
}

/** **تأثيرُ فئة مجموعة ٢٠٢٦** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — حلقتان تنبضان (نادرة)، توهّجٌ يتنفّس (ممتازة)، أثرٌ ذهبيٌّ خلفها
 *  (ذهبية)، وتوهّجُ المؤسِّس ورقمُه. **يصل بعد القبول وحدَه** (`skin.effect` من بطاقة الكبتن) — والخريطةُ الحرّةُ بلا تأثير.
 *
 * **خفيفٌ على البطارية بالبناء**: عنصرٌ واحدٌ للكبتن المُسنَد لا لكلِّ سيارة، وحركةُ CSS بالشفافيّة والتكبير والإزاحة وحدَها (يحملها
 * المُركِّب لا المعالج)، وتتوقّف مع «تقليل الحركة» (`index.css`). **والأثرُ يدور مع السيارة** (داخل طبقة الاتجاه)، **والرقمُ لا يدور**. */
function addSkinEffect(element: HTMLElement, skin: RideDriverSkin, size: number): void {
  const effect = skin.effect ?? null;
  // **الاثنا عشر من مصدرٍ واحد** (`taxo2/Fx.tsx` و`fx.css`، أمرُ ١٦/١٢ الرابع) — والمفتاحُ المجهولُ لا يرسم شيئاً
  const fx = mountFx(effect, size);
  if (!fx) return;
  const layer = headingLayer(element);
  layer.style.position = "relative";
  layer.insertBefore(fx, layer.firstChild);
  if ((effect === "founder" || effect === "crest" || effect === "dawn") && skin.founder_badge) {
    const badge = document.createElement("div");
    badge.className = "taxo-fx-badge";
    badge.textContent = skin.founder_badge;
    element.style.position = element.style.position || "absolute";
    element.appendChild(badge);
  }
}

/** حلقةُ نبضٍ — `taxo-pulse` في `index.css` (CSS خالص، §8.2). */
function pulseElement(label: string): HTMLElement {
  const element = document.createElement("div");
  element.className = "taxo-pulse";
  element.setAttribute("aria-label", label);
  // **الطبقةُ الداخلية هي ما يُنسَّق**: mapbox يضيف `mapboxgl-marker` (وفيها
  // `position:absolute`) إلى العنصر الذي نسلّمه، فالكتابةُ على `className`
  // تُسقط العلامةَ خارج الخريطة (`CLAUDE.md`)
  const core = document.createElement("div");
  core.className = "taxo-pulse-core";
  element.appendChild(core);
  return element;
}

/** **قيمةُ رمزٍ من §1.1 كما يحسبها المتصفح** — لا نسخةً مكتوبةً بيد.
 *
 * **ولمَ لا `var(--tx)` مباشرةً**: `paint` في mapbox **ليس CSS** — تُمرَّر
 * القيمةُ إلى محرّك الرسم، فـ`var(...)` تصل نصّاً لا يُفهم. فكانت تُنسخ
 * القيمةُ الستّ عشريّةُ بيدٍ في التطبيقين، **ونسخةٌ لا يراها حارسٌ تفترق عن
 * أصلها عند أول تعديلٍ للوحة** — وهو ما وقع للأصفر في كنس 12-أ.
 */
function cssColor(token: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
  return value || fallback;
}

/** **«أنت هنا» بلغة الهوية** — نقطةُ الجمر بحافّةٍ بيضاء، **ساكنةٌ كما رُسمت**؛ وهالتُها طبقةٌ تحت الأسماء (`t2-me-halo`) لا هنا. */
function t2MeElement(label: string): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("aria-label", label);
  element.innerHTML = `<span class="t2-map-me"><i class="t2-map-me-dot"></i></span>`;
  return element;
}

/** **رادارُ البحث** (R07): ثلاثُ حلقاتٍ بالجمر تتّسع من الانطلاق بفارق ٠٫٩ ثانية (`txring` في اللوحة)، **ونقطةُ الجمر بهالتها في
 *  مركزها**. ومع «تقليل الحركة» تقف الحلقاتُ على ثلاثة أطوارٍ كما رُسمت (`t2.css`). */
function t2RadarElement(label: string): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("aria-label", label);
  element.innerHTML = `<span class="t2-map-radar"><i></i><i></i><i></i></span><span class="t2-map-me"><i class="t2-map-me-dot"></i></span>`;
  element.style.width = "max-content";
  return element;
}

/** **الانطلاقُ دائرةٌ بالحبر، والوجهةُ مربّعٌ بالجمر** — «لغة الخريطة» في الهوية، بحافّةٍ بيضاء. */
function t2PinElement(kind: "from" | "to", label: string): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("aria-label", label);
  element.innerHTML = `<span class="t2-map-pin ${kind}"></span>`;
  return element;
}

function pinElement(color: string, label: string): HTMLElement {
  const element = document.createElement("div");
  element.innerHTML = `
    <svg width="30" height="40" viewBox="0 0 24 32" aria-label="${label}"
         style="filter: drop-shadow(0 3px 4px rgb(0 0 0 / 0.35))">
      <path d="M12 0C5.9 0 1 4.9 1 11c0 8 11 21 11 21s11-13 11-21c0-6.1-4.9-11-11-11z"
            fill="${color}"/>
      <circle cx="12" cy="11" r="4.2" fill="white"/>
    </svg>`;
  return element;
}

function lerp(from: number, to: number, ratio: number) {
  return from + (to - from) * ratio;
}

/** تنعيمُ زاويةٍ **بأقصر قوس**: من 350° إلى 10° عشرون درجةً لا ثلاثُمئةٍ وأربعون
 *  — وبغيره تلفّ السيارةُ حول نفسها كاملةً عند كل عبورٍ للشمال. */
function lerpAngle(from: number, to: number, ratio: number) {
  const delta = ((to - from + 540) % 360) - 180;
  return from + delta * ratio;
}

const MapViewEngine = forwardRef<MapHandle, MapViewProps & { openMap: boolean }>(function MapViewEngine(
  {
    token,
    center,
    zoom = 14,
    drivers,
    pickup,
    dropoff,
    tripLine = true,
    routePoints = null,
    routeGlow = false,
    trimAt = null,
    showMyLocation = null,
    searching = false,
    driverLocation,
    driverSkin = null,
    interactive = true,
    onMoveEnd,
    onPlaceTap,
    liveTraffic = false,
    className,
    controlsInset = 0,
    openMap,
  },
  ref,
) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  // يُرفع كلما صار الستايل جاهزاً — أولَ تحميلٍ وبعد كل تبديلٍ ليلي/نهاري.
  // `setStyle` يمسح الطبقات والمصادر المضافة يدوياً، فخط الرحلة يُعاد رسمه
  // على هذه الإشارة؛ والعلامات (`Marker`) تعيش خارج الستايل فتبقى.
  const [styleVersion, setStyleVersion] = useState(0);
  // **والإشارةُ وحدَها لا تكفي** (قِيس على S21 ٢٠٢٦-١٠-٠٨): `setStyle` يبدأ التحميلَ والإشارةُ ما زالت من التحميل السابق،
  // وأثرُ الخطّ في الدورة نفسِها (المظهرُ في تبعيّاته) نادى `addSource` على ستايلٍ لم يكتمل — «Style is not done loading»
  // **أسقط شاشةَ الطلب كلَّها إلى حدِّ الخطأ**. فالجاهزيةُ تُنزَل مع `setStyle` وتُرفع مع `style.load`، والإشارةُ تعيد الرسمَ بعدها
  const styleReady = useRef(false);
  const carMarkers = useRef(new Map<string, TweenedMarker>());
  const driverMarker = useRef<TweenedMarker | null>(null);
  /** معرّفُ المركبة المرسومة الآن — تبدُّلُه يعيد بناءَ العلامة. */
  const drawnSkin = useRef<string | null>(null);
  const pickupMarker = useRef<mapboxgl.Marker | null>(null);
  const myLocationMarker = useRef<mapboxgl.Marker | null>(null);
  const searchPulse = useRef<mapboxgl.Marker | null>(null);
  const dropoffMarker = useRef<mapboxgl.Marker | null>(null);
  const frame = useRef<number | null>(null);
  /** موضعُ الانطلاق للإفساح — يُقرأ في حلقة الحركة ومعالج التقريب المسجَّلَين مرّةً واحدة */
  const pickupRef = useRef(pickup);
  pickupRef.current = pickup;
  /** **ترتيبُ السيارات على الشاشة** (أمرُ ١٦/١٢ الرابع): السيارةُ المُسنَدةُ تفسح لعلامة الراكب، والقريبةُ المتقاربةُ تتفرّق */
  const layoutCars = useRef<() => void>(() => undefined);
  layoutCars.current = () => {
    const instance = map.current;
    if (!instance) return;
    const scale = carZoomScale(instance.getZoom());
    const entry = driverMarker.current;
    if (entry) {
      const pin = pickupRef.current;
      const offset: [number, number] = pin
        ? clearOfPickup(instance.project(entry.marker.getLngLat()), instance.project([pin.lng, pin.lat]), CLEAR_OF_PICKUP_PX * scale)
        : [0, 0];
      setOffsetIfChanged(entry, offset);
    }
    const nearby = [...carMarkers.current.values()];
    const offsets =
      nearby.length > 1
        ? declutter(nearby.map((car) => instance.project([car.to.lng, car.to.lat])), SPREAD_PX * scale)
        : nearby.map((): [number, number] => [0, 0]);
    nearby.forEach((car, i) => setOffsetIfChanged(car, offsets[i]));
  };
  const moveEnd = useRef(onMoveEnd);
  const { dark } = useTheme();
  // **لغةُ TAXO 2.0 في المظهرين** — العلاماتُ والدبابيسُ والخطّ؛ والمظهرُ يُقرأ في معالجِ `style.load` المسجَّل مرّةً واحدة
  const darkRef = useRef(dark);
  darkRef.current = dark;
  // **أسماءُ الأماكن وأماكنُ المالك** (§٧١-د) — والمفتاحُ يُقرأ في معالج `style.load` من المرجع
  const { labels, places } = useMapPlaces();
  const open = useOpenLayers(liveTraffic);
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  const t2 = true;
  // **المحرّكُ لهذه اللوحة** — MapLibre حين تُرسم بالبيانات المفتوحة، وMapbox كما كان غيرَ ذلك (`lib/map-engine`)
  const gl = engine(openMap);

  moveEnd.current = onMoveEnd;
  const placeTap = useRef(onPlaceTap);
  placeTap.current = onPlaceTap;

  // ------------------------------------------------------------ الإنشاء
  // **هاتفٌ لا يفتح لوحَ الرسم** (أعطالُ c2baef2b وe8a0eb06: «Failed to initialize WebGL» و«Web page caused context loss») — كانت الشاشةُ كلُّها تسقط
  // معه. فتسقط الخريطةُ وحدَها وتقول، وتُعاد بضغطةٍ أو حين يعود إلى التطبيق (المنعُ مؤقّتٌ عند المتصفّح غالباً)
  const [dead, setDead] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!dead) return;
    const back = () => {
      if (document.visibilityState === "visible") setAttempt((n) => n + 1);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [dead]);
  useEffect(() => {
    // **ألوانُ النمط المفتوح من رموز الحاوية** — و`null` (رمزٌ غائب) يعني Mapbox كما كان: لا خريطةَ بألوانٍ مخترعة
    const openColors = openMap && container.current ? openMapColors(container.current) : null;
    if ((!token && !openColors) || !container.current || map.current) return;

    if (!openColors && token) mapboxgl.accessToken = token;
    // لوحةٌ جديدةٌ ستايلُها لم يُحمَّل بعد — **ولو بقيت الإشارةُ مرفوعةً من لوحةٍ سبقتها**
    styleReady.current = false;
    let instance: InstanceType<typeof gl.Map>;
    try {
      instance = new gl.Map({
      container: container.current,
      // **النمطُ المفتوح كائنٌ يُبنى هنا** (بالأسماء أو بدونها كمفتاح الأسماء)، ونمطُ Mapbox عنوانُه كما كان
      style: (openColors ? buildOpenStyle(openColors, labelsRef.current) : dark ? STYLE_DARK : STYLE_LIGHT) as string,
      // **أرقامُ الخريطة لاتينيّة** — نطاقُ الخطّ العربيّ من ملفّات التطبيق، للنمط المفتوح وحدَه
      ...(openColors ? { transformRequest: openTransformRequest } : {}),
      language: MAP_LANGUAGE,
      center: [center.lng, center.lat],
      zoom,
      // **النسبةُ زرُّ ⓘ مطويٌّ يُضاف بعد البناء** (`lib/map-attribution.ts`، SPEC §١٠٥/٤) — لا الشريطُ الأبيضُ الكبير
      attributionControl: false,
      interactive,
      // **الإيماءاتُ الكاملةُ صراحةً** (البند ١٧-١) — انظر تعليقَ تطبيق الكبتن:
      // قيمتُها افتراضُ المكتبة اليوم، وكتابتُها تمنع ترقيةً تُسقط إيماءةً بصمت.
      // **و`interactive: false` يعلوها كلَّها** فتبقى الخرائطُ الساكنة ساكنة
      dragRotate: true,
      pitchWithRotate: true,
      touchZoomRotate: true,
      touchPitch: true,
      doubleClickZoom: true,
      maxPitch: 60,
      // لغةُ الخريطة عربية حيث تتوفر التسميات
      locale: {},
    });
    } catch {
      container.current?.replaceChildren();
      setDead(true);
      return;
    }
    setDead(false);

    instance.on("style.load", () => {
      styleReady.current = true;
      instance.resize();
      // **الصبغُ قبل الإشارة** — فطبقاتُ الرحلة تُضاف فوق خريطةٍ مصبوغة
      // **والنمطُ المفتوحُ مبنيٌّ بألوان الهوية أصلاً** — فلا صبغَ عليه (صبغُ Mapbox يُخفي المباني ويقرأ أصنافَ طرقه هو)
      if (container.current && !openColors) calmLook(instance, container.current, labelsRef.current);
      setStyleVersion((version) => version + 1);
    });
    instance.on("moveend", () => {
      const point = instance.getCenter();
      moveEnd.current?.({ lat: point.lat, lng: point.lng });
    });
    // **مقاسُ السيارات مع التقريب** (أمرُ ١٦/١٢ الرابع): متغيّرٌ واحدٌ على الحاوية تقرؤه كلُّ سيارة (`.taxo-car-rot` في `index.css`) —
    // بنعومةٍ مع كلِّ إطارِ تقريب، وواحدٌ لكلِّ الفئات. ومعه يُعاد تفريقُ المتقاربة وإفساحُ علامة الراكب (مسافاتُ الشاشة تتغيّر بالتقريب)
    const applyZoom = () => {
      container.current?.style.setProperty("--car-zoom", String(carZoomScale(instance.getZoom())));
      layoutCars.current();
    };
    applyZoom();
    instance.on("zoom", applyZoom);
    instance.on("rotateend", () => layoutCars.current());

    map.current = instance;
    const unfoldAttribution = foldedAttribution(instance, gl.AttributionControl);
    // **في التطوير وحدَه**: اللوحةُ على حاويتها، فيُقرأ ما رُسم (الطبقاتُ وألوانُها) من المتصفّح لا ظنّاً
    if (import.meta.env.DEV && container.current) {
      (container.current as HTMLDivElement & { __map?: mapboxgl.Map }).__map = instance;
    }

    // **الحاويةُ تتبدّل فتتبدّل معها اللوحة** (2026-08-30): البطاقةُ تتوسّع
    // إلى ملء الشاشة، **و`mapbox-gl` يقيس مقاسَه مرّةً عند البناء** — فبلا
    // هذا المراقب تبقى اللوحةُ ١٧٠ بكسل داخل حاويةٍ ملءَ الشاشة.
    //
    // **وموضعُه هنا لا في البطاقة**: من يملك اللوحةَ هو من يعيد قياسَها.
    const watcher = new ResizeObserver(() => instance.resize());
    if (container.current) watcher.observe(container.current);

    // **الرجوعُ الآليُّ إلى Mapbox** (`markOpenMapFailed`): خريطةٌ مفتوحةٌ لم تكتمل في عشرين ثانية، أو خطأٌ قبل اكتمالها (البلاطاتُ
    // لم تُجب)، أو خطأُ خادمٍ (5xx) بعده. **وانقطاعُ شبكة الهاتف بعد الاكتمال لا يُسقطها** — ذاك يصيب Mapbox نفسَه
    let fallbackTimer = 0;
    if (openColors) {
      let loaded = false;
      instance.once("load", () => {
        loaded = true;
      });
      fallbackTimer = window.setTimeout(() => {
        if (!loaded) markOpenMapFailed("load-timeout");
      }, 20_000);
      instance.on("error", (event: { error?: { message?: string; status?: number } }) => {
        const status = event.error?.status;
        if (!loaded || (status !== undefined && status >= 500)) markOpenMapFailed(event.error?.message ?? "error");
      });
    }

    return () => {
      window.clearTimeout(fallbackTimer);
      unfoldAttribution();
      watcher.disconnect();
      instance.remove();
      map.current = null;
      carMarkers.current.clear();
      driverMarker.current = null;
      pickupMarker.current = null;
      dropoffMarker.current = null;
    };
    // مرةً واحدة: التوكن لا يتبدل داخل الجلسة، وبقية التغييرات تُطبَّق أدناه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, attempt]);

  // **الأسماءُ وأماكنُ المالك** — حين يتبدّل المفتاحُ أو تصل الأماكن، ومع كلِّ ستايلٍ يُحمَّل (`styleVersion`)
  useEffect(() => {
    const instance = map.current;
    if (!instance || !container.current || styleVersion === 0 || !styleReady.current) return;
    applyLabels(instance, container.current, labels);
    drawOwnPlaces(instance, container.current, labels ? places : []);
    bindPlaceTap(instance, (place) => placeTap.current?.(place));
  }, [labels, places, styleVersion]);

  // **الخريطةُ المفتوحة** (أمرُ المالك ١٨/١١ السابع): الأماكنُ والمباني والصيانة، والازدحامُ، وبلاغاتُ الطريق — بعد الأسماء فتُخفي محلّاتِ المزوّد
  useEffect(() => {
    const instance = map.current;
    if (!instance || !container.current || styleVersion === 0 || !styleReady.current) return;
    drawOpenPlaces(instance, container.current, open.places);
    drawTraffic(instance, open.traffic);
    drawReports(instance, container.current, open.reports);
    bindOpenTap(instance, (place) => placeTap.current?.(place));
  }, [open.places, open.traffic, open.reports, labels, places, styleVersion]);

  // تبديل الستايل مع الوضع الليلي
  //
  // **لا عند البناء**: الستايلُ مضبوطٌ في المُنشئ، **ونداءٌ ثانٍ بالعنوان نفسِه يُطبَّق فرقاً** — يقارن الستايلَ الحيَّ بنسخةٍ
  // نظيفةٍ فيمحو صبغَ `calmLook` **بلا `style.load` يعيده** (قِيس ٢٠٢٦-١٠-٠٤: خلفيةُ Mapbox الأصلية وأسماءٌ ظاهرة بعد الصبغ).
  // **وعند التبديل تحميلٌ كاملٌ لا فرق** (`diff: false`) — فيقع `style.load` ويُصبغ النهارُ من جديد.
  const styleApplied = useRef(false);
  useEffect(() => {
    if (!styleApplied.current) {
      styleApplied.current = true;
      return;
    }
    // أنواعُ mapbox تُلزم حقلَي الخطّ المحلّي في الخيارات — والمكتبةُ تقبل `diff` وحدَه
    if (map.current) styleReady.current = false;
    // **والنمطُ المفتوحُ يُبنى من جديدٍ برموز المظهر الجديد** — الحاويةُ تحمل رموزَ الليل أو النهار حين يقع هذا الأثر
    const openColors = openMap && container.current ? openMapColors(container.current) : null;
    map.current?.setStyle((openColors ? buildOpenStyle(openColors, labelsRef.current) : dark ? STYLE_DARK : STYLE_LIGHT) as string, {
      diff: false,
    } as Parameters<mapboxgl.Map["setStyle"]>[1]);
  }, [dark]);

  // **والعلاماتُ تُبنى من جديدٍ مع المظهر**: سيارةُ الليل ونبضتُه بألوان §1.1، وسيارةُ النهار ودبابيسُه بلغة الهوية — والعلامةُ
  // لا تُعاد صياغتُها في مكانها. فتُرفع كلُّها هنا، **وكلُّ أثرٍ أدناه يعيد رسمَ ما يخصّه** (المظهرُ في تبعيّاته)
  // **ولم يكن في تبعيّات أيٍّ منها** (مقيس ٢٠٢٦-١١-١٦، SPEC §١٠٥/٢): دبوسا الرحلة وموضعُك والسيّاراتُ تختفي عند تبديل المظهر
  // حتى يتحرّك شيءٌ آخر. فـ`dark` في تبعيّات الخمسة — والأثرُ هذا قبلها في الترتيب فيسبقها في كلِّ تبديل
  const firstTheme = useRef(true);
  useEffect(() => {
    if (firstTheme.current) {
      firstTheme.current = false;
      return;
    }
    for (const entry of carMarkers.current.values()) entry.marker.remove();
    carMarkers.current.clear();
    driverMarker.current?.marker.remove();
    driverMarker.current = null;
    drawnSkin.current = null;
    for (const slot of [pickupMarker, dropoffMarker, myLocationMarker, searchPulse]) {
      slot.current?.remove();
      slot.current = null;
    }
  }, [dark]);

  // ------------------------------------------------- حلقة التنعيم الواحدة
  //
  // **تعمل عند الحاجة وحدها ثم تتوقف.** كانت `requestAnimationFrame` تُجدَّد بلا
  // شرطٍ ما دامت الشاشةُ مفتوحة — ستون إطاراً في الثانية على خريطةٍ ساكنةٍ لا
  // تتحرك فيها سيارة. وتطبيقُ الكبتن يبقى مفتوحاً ساعاتٍ في السيارة، فهذه
  // الحلقةُ وحدها كانت تستهلك بطاريتَه بلا أن ترسم شيئاً.
  //
  // فالآن: تبدأ حين يبدأ انتقالٌ، وتتوقف حين ينتهي آخرُه.
  const ensureLoop = useCallback(() => {
    if (frame.current !== null) return;

    const step = () => {
      const now = performance.now();
      let moving = false;

      const advance = (entry: TweenedMarker) => {
        // **دفعةُ الرحلة على مسارها** (§٧٥-ج): قطعةً قطعةً بأزمانها، والاتجاهُ من القطعة
        const path = entry.waypoints;
        if (path && path.length > 1) {
          const end = path[path.length - 1].at;
          const t = Math.min(now - entry.startedAt, end);
          if (t < end) moving = true;
          let i = 1;
          while (i < path.length - 1 && path[i].at < t) i += 1;
          const a = path[i - 1];
          const b = path[i];
          const r = b.at <= a.at ? 1 : Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at)));
          entry.marker.setLngLat([lerp(a.lng, b.lng, r), lerp(a.lat, b.lat, r)]);
          if (entry.rotates && (a.lat !== b.lat || a.lng !== b.lng)) {
            entry.headingTo = bearing(a, b);
            headingLayer(entry.element).style.rotate = `${entry.headingTo}deg`;
          }
          return;
        }
        const ratio = Math.min(1, (now - entry.startedAt) / entry.duration);
        if (ratio < 1) moving = true;
        // تسارعٌ ثم تباطؤ: حركةُ سيارةٍ لا انتقالُ نقطة — **والطويلُ بسرعةٍ ثابتة** (§٧٥-ج)
        const eased = entry.linear ? ratio : ratio < 0.5 ? 2 * ratio * ratio : 1 - (-2 * ratio + 2) ** 2 / 2;
        entry.marker.setLngLat([
          lerp(entry.from.lng, entry.to.lng, eased),
          lerp(entry.from.lat, entry.to.lat, eased),
        ]);
        // **ما لا يدور لا يُكتب له تحويل**: كتابةُ صفرِ درجةٍ على رندرٍ
        // واقعيٍّ لا تضرّ اليوم، لكنّها تجعل «لا يدور» شرطاً في مكانٍ واحدٍ
        // ينساه الموضعُ الثاني — والشرطُ هنا حيث تُكتب الزاوية
        if (entry.rotates) {
          headingLayer(entry.element).style.rotate = `${lerpAngle(
            entry.headingFrom,
            entry.headingTo,
            eased,
          )}deg`;
        }
      };

      for (const entry of carMarkers.current.values()) advance(entry);
      if (driverMarker.current) {
        advance(driverMarker.current);
        // **وهي تقترب: تفسح لعلامة الراكب** إطاراً إطاراً، فلا تتراكبان عند الاقتراب الشديد (أمرُ ١٦/١٢ الرابع)
        const instance = map.current;
        const pin = pickupRef.current;
        if (instance && pin) {
          const scale = carZoomScale(instance.getZoom());
          setOffsetIfChanged(
            driverMarker.current,
            clearOfPickup(instance.project(driverMarker.current.marker.getLngLat()), instance.project([pin.lng, pin.lat]), CLEAR_OF_PICKUP_PX * scale),
          );
        }
      }

      frame.current = moving ? requestAnimationFrame(step) : null;
    };

    frame.current = requestAnimationFrame(step);
  }, []);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  // -------------------------------------------------- سيارات الكباتن القريبين
  useEffect(() => {
    const instance = map.current;
    if (!instance || drivers === undefined) return;

    const seen = new Set<string>();
    for (const driver of drivers) {
      seen.add(driver.ref);
      const point = { lat: driver.lat, lng: driver.lng };
      const existing = carMarkers.current.get(driver.ref);

      if (existing) {
        // **الإطارُ كلَّ خمس ثوانٍ والموقعُ أبطأُ منه** (§٧٥-ج) — فموضعٌ لم يتغيّر لا يعيد الانتقال،
        // **وقفزةُ GPS دون ستّة أمتارٍ ضجيجٌ لا حركة** (أمرُ ١٦/١٢ الرابع): الواقفةُ لا تتحرّك ولا تدور — والزحفُ البطيءُ يتراكم حتى يتجاوزها
        if (!isRealMove(existing.to, point)) continue;
        // الانتقال يبدأ من **الموضع المعروض الآن** لا من الهدف السابق: بغيره
        // تقفز سيارةٌ وصلت متأخرةً إلى الوراء ثم تعود
        const shown = existing.marker.getLngLat();
        const now = performance.now();
        existing.from = { lat: shown.lat, lng: shown.lng };
        existing.to = point;
        existing.startedAt = now;
        existing.duration = tweenFor(
          existing.changedAt === null ? null : now - existing.changedAt,
          NEARBY_TWEEN_MS,
          NEARBY_TWEEN_MAX_MS,
        );
        existing.linear = existing.duration > NEARBY_TWEEN_MS;
        existing.changedAt = now;
        existing.headingFrom = existing.headingTo;
        // **المقدّمةُ باتجاه السير الحقيقيّ** — من الطريق الذي سارته، لا بوصلةٌ تدور في اليد
        existing.headingTo = travelHeading(existing.from, point, existing.headingTo);
        ensureLoop();
        continue;
      }

      // **قبل القبول سياراتٌ موحّدةٌ بسيطةٌ بلا تأثير** (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع، البند ٦) — ينسخ رسمَ «المركبة المنشورة» هنا
      // (٢٠٢٦-٠٨-٢٢): كلُّ القريبين سيارةُ الهوية نفسُها، فلا شكلَ يميّز أحداً ولا شيءَ يُحمَّل لكلِّ سيارة. ومركبتُه الحقيقيّةُ بتأثيرها
      // بعد القبول وحدَه (`driverSkin`).
      const element = driverElement(null, t2);
      element.style.zIndex = "1";
      const rotates = true;
      // **على الطبقة الداخلية لا القشرة** (`headingLayer`) — وكانت تُكتب على القشرة التي تملكها mapbox فتدور معها
      // إزاحتُها: سيارةٌ باتجاه ٦٠° رُسمت على بُعد ٣٣٠ بكسلاً من موضعها (قِيس ٢٠٢٦-١٠-٠٤، والحلقةُ وحدَها صُحّحت في ٠٨-٢٨)
      if (rotates) headingLayer(element).style.rotate = `${driver.heading ?? 0}deg`;
      const marker = new gl.Marker({
        element,
        rotationAlignment: rotates ? "map" : "viewport",
      })
        .setLngLat([point.lng, point.lat])
        .addTo(instance);
      carMarkers.current.set(driver.ref, {
        marker,
        element,
        from: point,
        to: point,
        headingFrom: driver.heading ?? 0,
        headingTo: driver.heading ?? 0,
        startedAt: performance.now(),
        duration: NEARBY_TWEEN_MS,
        changedAt: null,
        linear: false,
        waypoints: null,
        rotates,
      });
    }

    for (const [ref, entry] of carMarkers.current) {
      if (!seen.has(ref)) {
        entry.marker.remove();
        carMarkers.current.delete(ref);
      }
    }
    // **لا تكدّسَ فوضويّاً** — المتقاربةُ تتفرّق على الشاشة بقدر ما لا تتلامس، ومواضعُها كما هي
    layoutCars.current();
  }, [drivers, ensureLoop, t2, dark]);

  // ------------------------------------------------- موقع الكبتن المُسنَد
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    if (!driverLocation) {
      driverMarker.current?.marker.remove();
      driverMarker.current = null;
      drawnSkin.current = null;
      return;
    }

    // **تبدُّلُ المركبة يعيد بناءَ العلامة لا يعدّلها**: الرسمةُ والدوران
    // وطريقةُ المحاذاة تُقرَّر لحظةَ الإنشاء، **فمركبةٌ تصل بعد أن رُسمت
    // السيارةُ العامّة تبقى غيرَ ظاهرةٍ إلى نهاية الرحلة** — وهي الحالُ
    // العاديّة: الموقعُ يصل قبل تفاصيل الرحلة أو معها
    const skinId = driverSkin?.skin_id ?? null;
    if (driverMarker.current && drawnSkin.current !== skinId) {
      driverMarker.current.marker.remove();
      driverMarker.current = null;
    }
    drawnSkin.current = skinId;

    const point = { lat: driverLocation.lat, lng: driverLocation.lng };
    if (driverMarker.current) {
      const entry = driverMarker.current;
      const path = driverLocation.path;
      // **الواقفةُ والـGPS ضعيفٌ لا تتحرّك ولا تدور** (أمرُ ١٦/١٢ الرابع): قفزةٌ دون ستّة أمتارٍ عن آخر موضعٍ مقبولٍ ضجيج — والزحفُ يتراكم
      if (!(path && path.length > 1) && !isRealMove(entry.to, point)) return;
      const shown = entry.marker.getLngLat();
      const now = performance.now();
      entry.from = { lat: shown.lat, lng: shown.lng };
      entry.to = point;
      entry.startedAt = now;
      entry.duration = tweenFor(entry.changedAt === null ? null : now - entry.changedAt, DRIVER_TWEEN_MS, DRIVER_TWEEN_MAX_MS);
      entry.linear = entry.duration > DRIVER_TWEEN_MS;
      entry.changedAt = now;
      entry.headingFrom = entry.headingTo;
      // **المقدّمةُ باتجاه السير الحقيقيّ** — من الطريق نفسِه، والدورانُ بأقصر قوسٍ بنعومة (`lerpAngle`)
      entry.headingTo = travelHeading(entry.from, point, entry.headingTo);
      // **دفعةُ الرحلة تُعاد على مسارها** (§٧٥-ج): من الموضع المعروض، عبر نقاطها بفروق أزمانها — **متأخّرةً دفعةً واحدة**، فالسيارةُ
      // تسير الطريقَ الذي سارته لا خطّاً مستقيماً بين طرفيه
      if (path && path.length > 1) {
        const span = path[0][3];
        const lead = span > 0 ? span / (path.length - 1) : 0;
        entry.waypoints = [
          { at: 0, lat: shown.lat, lng: shown.lng },
          ...path.map(([lat, lng, , ago]) => ({ at: lead + (span - ago), lat, lng })),
        ];
      } else {
        entry.waypoints = null;
      }
      ensureLoop();
      return;
    }

    // **الدورانُ يُقرأ من الصفّ لا يُخمَّن**: `map_rotates` يقول أعلويّةٌ
    // مرسومةٌ هي أم رندرٌ واقعيّ. والعلويّةُ تدور مع الخريطة
    // (`rotationAlignment: "map"`)، والواقعيُّ **يبقى قائماً أمام القارئ**
    // (`"viewport"`) — فلا يستلقي على جنبه حين يلفّ الراكبُ الخريطة
    const rotates = driverSkin ? driverSkin.rotates : true;
    const element = driverElement(driverSkin, t2);
    // **فوق القريبين وتحت علامة الراكب** — فلا تغطّيها حين تصل (أمرُ ١٦/١٢ الرابع)
    element.style.zIndex = "2";
    // على الطبقة الداخلية كالعلامات القريبة أعلاه — فالقشرةُ لـmapbox وحدَها
    if (rotates) headingLayer(element).style.rotate = `${driverLocation.heading ?? 0}deg`;
    driverMarker.current = {
      marker: new gl.Marker({
        element,
        rotationAlignment: rotates ? "map" : "viewport",
      })
        .setLngLat([point.lng, point.lat])
        .addTo(instance),
      element,
      from: point,
      to: point,
      headingFrom: driverLocation.heading ?? 0,
      headingTo: driverLocation.heading ?? 0,
      startedAt: performance.now(),
      duration: DRIVER_TWEEN_MS,
      changedAt: null,
      linear: false,
      waypoints: null,
      rotates,
    };
  }, [driverLocation, driverSkin, ensureLoop, t2, dark]);

  // ------------------------------------------------ نبضةُ الموقع والبحث
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    if (!showMyLocation) {
      myLocationMarker.current?.remove();
      myLocationMarker.current = null;
      return;
    }
    if (!myLocationMarker.current) {
      myLocationMarker.current = new gl.Marker({
        element: t2 ? t2MeElement(tr("موقعي")) : pulseElement(tr("موقعي")),
      })
        .setLngLat([showMyLocation.lng, showMyLocation.lat])
        .addTo(instance);
      return;
    }
    myLocationMarker.current.setLngLat([showMyLocation.lng, showMyLocation.lat]);
  }, [showMyLocation, t2, dark]);

  // نبضةٌ حول دبوس الانطلاق ما دام البحثُ جارياً — **وتتوقف عند القبول**:
  // نبضٌ يبقى بعد أن يُسنَد الكبتن يقول «ما زلنا نبحث» وقد وُجد
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    if (!searching || !pickup) {
      searchPulse.current?.remove();
      searchPulse.current = null;
      return;
    }
    if (!searchPulse.current) {
      searchPulse.current = new gl.Marker({
        // **ونهارُ TAXO 2.0 رادارُ اللوحة** (R07): ثلاثُ حلقاتٍ واسعةٍ بالجمر ونقطةُ الانطلاق في مركزها — والليلُ نبضتُه كما كانت
        element: t2 ? t2RadarElement(tr("جارٍ البحث عن كابتن")) : pulseElement(tr("جارٍ البحث عن كابتن")),
      })
        .setLngLat([pickup.lng, pickup.lat])
        .addTo(instance);
      return;
    }
    searchPulse.current.setLngLat([pickup.lng, pickup.lat]);
  }, [searching, pickup, t2, dark]);

  // **هالةُ «أنت هنا» تحت الأسماء لا فوقها** (أمرُ المالك ٢٠٢٦-١١-١٩): كانت دائرةً بـ٥٦ بكسلاً في علامة HTML — والعلامةُ تُرسم فوق
  // اللوحة كلِّها، **فغطّت «مصحة ابن النفيس»** على هاتفه. فالهالةُ طبقةُ دائرةٍ في الخريطة **قبل أوّل طبقة أسماء**، والنقطةُ الصغيرةُ
  // وحدَها تبقى علامةً. وتُعاد مع كلِّ ستايلٍ يُحمَّل (`styleVersion`) — الليليُّ والنهاريُّ يمحوان الطبقاتِ المضافة
  useEffect(() => {
    const instance = map.current;
    if (!instance || !t2 || styleVersion === 0 || !styleReady.current) return;
    const id = "t2-me-halo";
    const point = showMyLocation ?? (searching ? pickup : null);
    const data = {
      type: "FeatureCollection" as const,
      features: point
        ? [{ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [point.lng, point.lat] } }]
        : [],
    };
    const source = instance.getSource(id) as mapboxgl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    if (!point) return;
    const before = instance.getStyle()?.layers?.find((layer) => layer.type === "symbol")?.id;
    instance.addSource(id, { type: "geojson", data });
    instance.addLayer(
      {
        id,
        type: "circle",
        source: id,
        paint: {
          "circle-radius": 28,
          "circle-color": cssColor("--t2-accent", "#f05a28"),
          "circle-opacity": 0.18,
          "circle-pitch-alignment": "map",
        },
      },
      before,
    );
  }, [showMyLocation, searching, pickup, t2, dark, styleVersion]);

  // ----------------------------------------------------- الدبابيس والخط
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    const place = (
      slot: React.MutableRefObject<mapboxgl.Marker | null>,
      point: Coordinates | null | undefined,
      color: string,
      label: string,
      kind: "from" | "to",
    ) => {
      if (!point) {
        slot.current?.remove();
        slot.current = null;
        return;
      }
      if (slot.current) {
        slot.current.setLngLat([point.lng, point.lat]);
        return;
      }
      // **في نهار TAXO 2.0 دائرةٌ ومربّعٌ يقعان على النقطة نفسِها** (مركزُهما لا طرفُ دبوس)، **والليلُ دبوسُه كما كان**
      const element = t2 ? t2PinElement(kind, label) : pinElement(color, label);
      // **علامةُ الراكب فوق كلِّ سيارة** — السيارةُ المُسنَدةُ تقترب تحتها ولا تغطّيها (أمرُ ١٦/١٢ الرابع)
      element.style.zIndex = "3";
      slot.current = new gl.Marker({ element, anchor: t2 ? "center" : "bottom" })
        .setLngLat([point.lng, point.lat])
        .addTo(instance);
    };

    // **وفي بحث TAXO 2.0 يقف الرادارُ وحدَه على الانطلاق** (R07) — نقطتُه في مركزه، فدائرةُ الحبر تحتها نقطتان لشيءٍ واحد
    place(pickupMarker, t2 && searching ? null : pickup, "var(--ok)", tr("نقطة الانطلاق"), "from");
    place(dropoffMarker, dropoff, "var(--dng)", tr("الوجهة"), "to");
    layoutCars.current();
  }, [pickup, dropoff, t2, searching, dark]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || styleVersion === 0 || !styleReady.current) return;

    const id = "taxo-trip-line";
    // **المسارُ الحقيقيُّ يسبق المستقيم**، وما مضى منه يُقصّ عند موضع الكبتن
    const drawn = routePoints && routePoints.length >= 2
      ? trimRoute(routePoints, trimAt)
      : null;
    // **ولا خطَّ مستقيماً أثناء بحث TAXO 2.0** كما رُسم (R07): الرادارُ وحدَه يقول «نبحث»
    const straight =
      tripLine && pickup && dropoff && !(t2 && searching)
        ? [
            [pickup.lng, pickup.lat],
            [dropoff.lng, dropoff.lat],
          ]
        : null;
    const coordinates = drawn ?? straight;
    const line = coordinates
      ? {
          type: "Feature" as const,
          properties: {},
          geometry: { type: "LineString" as const, coordinates },
        }
      : null;

    const source = instance.getSource(id) as mapboxgl.GeoJSONSource | undefined;
    if (hasLayer(instance, `${id}-glow`)) {
      instance.setLayoutProperty(`${id}-glow`, "visibility", routeGlow && drawn ? "visible" : "none");
    }
    if (!line) {
      source?.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    if (source) {
      instance.setPaintProperty(id, "line-dasharray", drawn ? [1, 0] : [1.5, 1.5]);
      // **رسمٌ متدرّجٌ للمعاينة وحدَها** — ٦٠٠ م.ث، والخطُّ نفسُه يُكتب كاملاً في آخره
      if (routeGlow && drawn && drawn.length > 2) {
        const all = drawn;
        const started = performance.now();
        let raf = 0;
        const step = (now: number) => {
          const t = Math.min(1, (now - started) / 600);
          const eased = 1 - (1 - t) ** 3;
          const count = Math.max(2, Math.ceil(all.length * eased));
          source.setData({ ...line, geometry: { ...line.geometry, coordinates: all.slice(0, count) } });
          if (t < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
      }
      source.setData(line);
      return;
    }

    instance.addSource(id, { type: "geojson", data: line });
    // **نهارُ TAXO 2.0: خطُّ الجمر فوق ظلٍّ خافت** (TaxoMap) — والتقطيعُ حيث لا مسارَ حقيقيّاً كما كان: خطٌّ مستقيمٌ بين نقطتين
    // ليس طريقاً، **ورسمُه متّصلاً كما رسمته اللوحةُ يقول «هذا هو الطريق» وليس هو**
    if (container.current) {
      const css = getComputedStyle(container.current);
      // **خطُّ المسار من رمزه** (، SPEC §١٠٥/٢) — أعمقُ نهاراً فيُرى على الأرض الفاتحة، وساطعٌ ليلاً؛ والجمرُ إن غاب
      const accent = (css.getPropertyValue("--t2-map-route") || css.getPropertyValue("--t2-accent")).trim();
      const casing = css.getPropertyValue("--t2-map-casing").trim();
      if (accent && casing) {
        // **الهالة** — تحت الظلّ، مخفيّةٌ إلا في معاينة الورقة الجديدة
        instance.addLayer({
          id: `${id}-glow`,
          type: "line",
          source: id,
          layout: { "line-cap": "round", "line-join": "round", visibility: routeGlow && drawn ? "visible" : "none" },
          paint: { "line-color": accent, "line-width": 18, "line-opacity": 0.22, "line-blur": 8 },
        });
        instance.addLayer({
          id: `${id}-casing`,
          type: "line",
          source: id,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": casing, "line-width": 10 },
        });
        instance.addLayer({
          id,
          type: "line",
          source: id,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": accent, "line-width": 5 },
        });
        instance.setPaintProperty(id, "line-dasharray", drawn ? [1, 0] : [1.5, 1.5]);
        return;
      }
    }
    instance.addLayer({
      id,
      type: "line",
      source: id,
      layout: { "line-cap": "round" },
      paint: {
        // **من لوحة §1.1 لا من اللوحة المحذوفة**: كان `#facc15` — أصفرُ اللوحة
        // التي أُسقطت في 12-أ. و`paint` في mapbox لا يقرأ متغيّرات CSS، فالقيمةُ
        // تُختار من الوضع كما يُختار ستايلُ الخريطة نفسُه أعلاه
        "line-color": cssColor("--tx", dark ? "#e6edf3" : "#171b20"),
        "line-width": 4,
        "line-opacity": 0.85,
      },
    });
    instance.setPaintProperty(
      id,
      "line-dasharray",
      // متقطّعٌ عمداً حيث لا مسار: خطٌّ مستقيم بين نقطتين ليس مسار الطريق،
      // والتقطيعُ يقول ذلك بلا نصّ. والمتّصلُ يقول «هذا هو الطريق»
      drawn ? [1, 0] : [1.5, 1.5],
    );
  }, [pickup, dropoff, tripLine, routePoints, routeGlow, trimAt, dark, styleVersion, t2, searching]);

  // ------------------------------------------------------------ التحكّم
  useImperativeHandle(
    ref,
    (): MapHandle => ({
      // **`easeTo` لا `flyTo`**: الثانيةُ تُبعد الكاميرا ثم تقرّبها (قوسُ طيران)
      // فتُقرأ قفزةً على مسافةٍ قصيرة — وأكثرُ نداءاتنا قصيرة
      flyTo: (point, level) =>
        map.current?.easeTo({
          center: [point.lng, point.lat],
          zoom: level ?? map.current.getZoom(),
          duration: 700,
          easing: (t) => 1 - (1 - t) ** 3,
        }),
      fitBounds: (a, b, padding) => {
        const room = roomyPadding(map.current, { ...FIT_PADDING, ...padding });
        if (!room) return;
        map.current?.fitBounds(
          [
            [Math.min(a.lng, b.lng), Math.min(a.lat, b.lat)],
            [Math.max(a.lng, b.lng), Math.max(a.lat, b.lat)],
          ],
          { padding: room, duration: 700 },
        );
      },
      center: () => {
        const point = map.current?.getCenter();
        return point ? { lat: point.lat, lng: point.lng } : null;
      },
    }),
    [],
  );

  // **غيابُ توكن iOS يُسمّى ولا يُرسم فراغاً** (SPEC §58) — وغيرُ iOS كما كان
  const missing = useMapboxMissing();
  if (!token && !openMap) {
    return missing ? (
      <div
        role="alert"
        className={cn(
          "flex h-full w-full items-center justify-center bg-bg px-24 text-center text-13 text-muted",
          className,
        )}
      >
        {missing}
      </div>
    ) : (
      <div
        className={cn("map-placeholder h-full w-full bg-bg", className)}
        aria-label={tr("الخريطة غير متاحة")}
      />
    );
  }

  // **الحاويةُ تحمل رموزَ الهوية نهاراً** (`t2 t2-map`): منها تُقرأ ألوانُ الصبغ والخطّ، وبها تُرسم السيارةُ والدبابيسُ بأصناف CSS
  // **ولا أيقوناتِ خلفيّةٍ فوق الخريطة** (أمرُ المالك ٢٠٢٦-١٢-١٠): كانت طبقةُ `t2-ico-layer` فوق كلِّ خريطة — أُزيلت وحدَها، ومحتوى
  // الخريطة كلُّه كما هو؛ والأيقوناتُ خلفيّةُ الرئيسيّة خلف البطاقات. ويلفّ الحاويةَ أبٌ يحمل صنفَ الموضع الذي يمرّره المستدعي
  const inset = controlsInset > 0 ? ({ "--t2-map-inset": `${controlsInset}px` } as CSSProperties) : undefined;
  if (!t2) return <div ref={container} className={cn("h-full w-full", className)} style={inset} />;
  return (
    // **`isolate`**: علاماتُ السيّارات بـ`z-index` داخل الخريطة وحدَها — بلاه كانت تُرسم فوق ورقةِ طلبٍ تغطّيها (قِيس ٢٣/١٢)
    <div className={cn("relative isolate h-full w-full", className)}>
      <div ref={container} className="t2 t2-map h-full w-full" style={inset} />
      {dead ? (
        <div role="alert" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-12 bg-bg px-24 text-center text-13 text-muted">
          <span>{tr("الخريطة غير متاحة")}</span>
          <button type="button" className="pressable rounded-full border border-line bg-surface px-16 py-8 text-13 font-bold text-ink" onClick={() => setAttempt((n) => n + 1)}>
            {tr("أعد المحاولة")}
          </button>
        </div>
      ) : null}
    </div>
  );
});

/** **الخريطةُ كما يستعملها التطبيق** — تختار المحرّكَ (`useOpenMap`)، **وتبديلُه إعادةُ تركيبٍ كاملة** (`key`): لوحةٌ جديدةٌ بعلاماتٍ
 *  وطبقاتٍ تُرسم من الصفر، لا علاماتٌ من محرّكٍ سابقٍ تُحرَّك على لوحةٍ لم تعد موجودة. والمرجعُ (`MapHandle`) يمرّ كما هو. */
export const MapView = forwardRef<MapHandle, MapViewProps>(function MapView(props, ref) {
  const openMap = useOpenMap();
  return <MapViewEngine key={openMap ? "open" : "mapbox"} {...props} openMap={openMap} ref={ref} />;
});
