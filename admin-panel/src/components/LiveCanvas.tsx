/** لوحُ الخريطة الحيّة — **أوّلُ ثلاثةِ ملفّاتٍ في اللوحة تعرف `mapbox-gl`**.
 *
 * **وكان مكتوباً هنا «الملفُّ الوحيد»، فبلي ولم يُصحَّح** (قِيس 2026-09-03):
 * `SkinMapPreview` يستورده منذ دفعة المتجر، و`RouteCanvas` منذ البند ٦. وثلاثتُها
 * تشترك في `lib/map-rtl` وحدَه — **وهو الوحيد الذي يجب أن يبقى واحداً**، لأن
 * `setRTLTextPlugin` عامٌّ على الوحدة ويرمي إن نُودي مرّتين.
 *
 * وهو **ليس** نسخةً من `MapView` في تطبيق الراكب رغم تشابه نصف عمله: ذاك يرسم
 * سياراتٍ مجهَّلةً ودبوسَي رحلةٍ واحدة، وهذا يرسم أشخاصاً بأسمائهم وطلباتٍ بلا
 * أصحاب. توحيدُهما في مكوّنٍ واحدٍ بخصائص اختيارية يجعل تسريبَ اسمٍ إلى شاشة
 * الراكب خاصيةً منسيةً بدل أن يكون مستحيلاً.
 *
 * **والعلامة تُحدَّث ولا تُعاد**: بناءُ العلامات من جديد عند كل استعلامٍ يعيد
 * ضبط تقريب الخريطة وتحريكها من تحت يد المشرف كل بضع ثوانٍ. فالعلاماتُ مفهرسةٌ
 * بالمعرّف، تُنقل إن بقيت وتُحذف إن غابت.
 *
 * **ولا تنعيمَ للحركة هنا** خلافاً لتطبيق الراكب: التنعيم يخدم راكباً يتابع
 * سيارةً واحدة قادمةً إليه؛ والمشرف يسأل «أين هم الآن»، وسيارةٌ تتحرك ببطءٍ
 * نحو موضعٍ قديمٍ تجيبه بموضعٍ لم يكن صحيحاً حين نظر.
 *
 * وبلا توكن (عقد Mapbox غير مفعّل) تبقى القائمة الجانبية كاملةً وتظهر مكان
 * الخريطة لوحةٌ تقول السبب — فالمعلومة كلُّها في القائمة، والخريطةُ عرضٌ لها.
 *
 * **وبلغة «TaxoMap»** (A03): الأرضُ والطرقُ من رموز الهوية (`lib/taxo-map`)، **والكبتنُ سيارةُ الهوية** تدور مع اتجاه سيره —
 * جسمُها بلون حاله (متفرّغٌ بلون النصّ، وفي رحلةٍ بالنجاح، ومَن توقّف بثُّه بالتنبيه خافتاً)، **والمختارُ بهالةِ الجمر**،
 * والطلبُ المنتظرُ حلقةٌ بالتنبيه. **والحالُ والاسمُ في التلميح كما كانا**، والقائمةُ إلى الجانب تقولهما نصّاً.
 *
 * **والأمرُ الثالث** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، `design/OWNER-2026-12-07-NIGHT-LIVE-MAP.md`) أضاف أربعة:
 * 1. **أربعُ حالاتٍ للكبتن**: متاحٌ بلون النصّ · **في الطريق إلى الراكب بلون الجمر** · في رحلةٍ بالنجاح · توقّف بثُّه بالتنبيه خافتاً.
 * 2. **تجميعُ العلامات عند التصغير**: مصدرٌ GeoJSON مجمَّعٌ (`cluster`) يرسم دوائرَ بعددها، **وسيّاراتُ DOM للنقاط المنفردة وحدَها** —
 *    يُسأل المصدرُ بعد كلِّ حركةٍ أيُّ النقاط منفردةٌ الآن (`querySourceFeatures`). ولمسُ دائرةٍ يقرّب إلى حيث تنفكّ.
 * 3. **الرحلاتُ طبقاتُ GL لا عناصرُ DOM**: نقطةُ الالتقاط (تنتظر بالتنبيه، جاريةٌ بالنجاح) **وخطٌّ متقطّعٌ إلى الوجهة** —
 *    مئةُ رحلةٍ دائرةٌ وخطٌّ في طبقتين لا مئتا عنصرٍ في الصفحة. ولمسُ النقطة يختار الرحلة.
 * 4. **اللمسُ يختار ولا يفتح**: الاختيارُ يرفع بطاقةً فوق الخريطة (`LiveMapView`) بالاسم والسيّارة والحال وزرِّ الملفّ.
 * **وكلُّها تعود مع كلِّ ستايل** (`style.load`) كالحرارة — تبديلُ السمة يمسح المصادرَ والطبقات.
 */
import mapboxgl from "mapbox-gl";
import type { GeoJSONSource, Map as MapboxMap } from "mapbox-gl";
import { foldedAttribution } from "@/lib/map-attribution";
import { useEffect, useRef } from "react";

import "mapbox-gl/dist/mapbox-gl.css";

// **تشكيلُ العربية قبل إنشاء الخريطة** — للوحدة أثرٌ جانبيٌّ (تسجيلُ الملحق)
// **يقع باستيراد الاسم كما يقع بالاستيراد المجرَّد**: الوحدةُ تُقيَّم مرّةً
// عند أوّل استيرادٍ أياً كانت صيغتُه، فيسبق كلَّ `new mapboxgl.Map` هنا.
import { MAP_LANGUAGE } from "@/lib/map-rtl";

import type { LiveActiveRide, LiveDriver } from "@/api/types";
import { MAP_STYLE_DARK, MAP_STYLE_LIGHT, taxoLook } from "@/lib/taxo-map";
import { useTheme } from "@/lib/theme";
import { drawHeat, type HeatPoint } from "@/lib/heat-layer";
import { declutter } from "@/taxo2/mapCars";
import { contains, frameOf, shouldReframe, type Box } from "@/lib/map-frame";

export type LiveSelection = { kind: "driver"; id: string } | { kind: "ride"; id: string };

interface Props {
  token: string | null;
  center: { lat: number; lng: number };
  drivers: LiveDriver[];
  /** **الطلباتُ المنتظرةُ والرحلاتُ الجارية** — نقطةٌ وخطٌّ إلى الوجهة */
  rides: LiveActiveRide[];
  selected: LiveSelection | null;
  onSelect: (selection: LiveSelection | null) => void;
  /** **خريطةُ الطلب** (البند ١٨) — نقاطٌ موزونة، و`null` لا طبقة. */
  heat?: HeatPoint[] | null;
  /** خريطةُ الرئيسيّة الصغيرة — تقريبٌ أبعد */
  compact?: boolean;
  /** **حدودُ الدولة المختارة** `[[غرب، جنوب]، [شرق، شمال]]` (أمرُ المالك ٢٠/١٢ §ج٢) — تفتح الخريطةُ عليها، وتتّسع لمن خرج عنها */
  area?: Box;
}

const DRIVERS = "live-drivers";
const CLUSTERS = "live-clusters";
const CLUSTER_COUNT = "live-cluster-count";
const RIDE_POINTS = "live-ride-points";
const RIDE_LINES = "live-ride-lines";
/** فوق هذا التقريب لا تجميع — كلُّ كبتنٍ سيّارتُه */
const CLUSTER_MAX_ZOOM = 12;
/** **ما بين مركزَي سيّارتين** على الشاشة — أقلُّ منه تكدُّسٌ يُفرَّق (`taxo2/mapCars`) */
const SPREAD_PX = 24;
const WAITING = new Set(["requested", "searching"]);

/** غلافُ العلامة **يملكه mapbox**، والشكلُ في ابنٍ داخله.
 *
 * لأن `Marker` يضيف صنفَه الخاص (`mapboxgl-marker`) إلى العنصر الممرَّر وفيه
 * `position:absolute` — فكتابةُ `className` عليه تمسحه، فتسقط العلامة إلى
 * تدفق الصفحة وتختفي من الخريطة بلا خطأٍ في الطرفية. وهو ما وقع.
 */
function markerShell(): HTMLElement {
  const shell = document.createElement("div");
  shell.appendChild(document.createElement("span"));
  return shell;
}

const STATE_CLASS: Record<LiveDriver["state"], string> = {
  available: "free",
  to_pickup: "pickup",
  on_ride: "ride",
  stale: "stale",
};

/** يضبط شكلَ علامةٍ قائمة بدل بنائها — انظر ملاحظة «تُحدَّث ولا تُعاد» أعلاه.
 *
 * **أربعُ حالات**: «شاحبٌ» ليس «متفرّغاً» — بثُّه توقّف ومفتاحُ حضوره على وشك الانقضاء، فيختفي من الخريطة بلا
 * أن يتحرك شيء. ومن يقرؤه متفرّغاً يبني عليه قراراً وهو غيرُ موجود. **والاتّجاهُ من بثّه** (`heading`)، وغيابُه شمالٌ لا عطب. */
function paintDriver(shell: HTMLElement, driver: LiveDriver, selected: boolean) {
  const face = shell.firstElementChild as HTMLElement;
  face.className = [
    "ad-map-car",
    STATE_CLASS[driver.state] ?? "free",
    // **حسابُ التجربة يُرسم موسوماً** (SPEC §٧٦-ل) — إطارٌ متقطّعٌ يميّزه عن كبتنٍ في الشارع
    driver.is_test ? "test" : "",
    selected ? "on" : "",
  ].join(" ");
  face.style.transform = `rotate(${driver.heading ?? 0}deg)`;
  if (!face.firstElementChild) {
    face.innerHTML = '<i class="ad-map-car-front"></i><i class="ad-map-car-back"></i>';
  }
  const label = driver.is_test ? `تجربة — ${driver.name}` : driver.name;
  face.title =
    driver.state === "stale" && driver.seconds_since_update !== null
      ? `${label} — آخر بثّ منذ ${driver.seconds_since_update} ثانية`
      : label;
}

/** لونٌ من رموز الهوية — طبقاتُ GL لا تقرأ متغيّراتِ CSS، فتُقرأ من العنصر وتُمرَّر قيمة */
function token(host: HTMLElement, name: string, fallback: string): string {
  return getComputedStyle(host).getPropertyValue(name).trim() || fallback;
}

function driversData(drivers: LiveDriver[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: drivers.map((driver) => ({
      type: "Feature",
      properties: { id: driver.driver_id },
      geometry: { type: "Point", coordinates: [driver.lng, driver.lat] },
    })),
  };
}

function ridePoints(rides: LiveActiveRide[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: rides.map((ride) => ({
      type: "Feature",
      properties: { id: ride.ride_id, waiting: WAITING.has(ride.status) ? 1 : 0, test: ride.is_test ? 1 : 0 },
      geometry: { type: "Point", coordinates: [ride.pickup_lng, ride.pickup_lat] },
    })),
  };
}

function rideLines(rides: LiveActiveRide[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: rides
      .filter((ride) => ride.dropoff_lat !== null && ride.dropoff_lng !== null)
      .map((ride) => ({
        type: "Feature",
        properties: { id: ride.ride_id, waiting: WAITING.has(ride.status) ? 1 : 0 },
        geometry: {
          type: "LineString",
          coordinates: [
            [ride.pickup_lng, ride.pickup_lat],
            [ride.dropoff_lng as number, ride.dropoff_lat as number],
          ],
        },
      })),
  };
}

/** **المصادرُ والطبقاتُ مرّةً لكلِّ ستايل** — وتُملأ ببياناتها الحاليّة */
function ensureLayers(instance: MapboxMap, host: HTMLElement, drivers: LiveDriver[], rides: LiveActiveRide[]) {
  const accent = token(host, "--t2-accent", "#ff6a2b");
  const success = token(host, "--t2-success", "#1f9d55");
  const warning = token(host, "--t2-warning", "#e0a400");
  const surface = token(host, "--t2-surface", "#ffffff");
  const onAccent = token(host, "--t2-on-accent", "#ffffff");

  if (!instance.getSource(RIDE_LINES)) {
    instance.addSource(RIDE_LINES, { type: "geojson", data: rideLines(rides) });
    instance.addLayer({
      id: RIDE_LINES,
      type: "line",
      source: RIDE_LINES,
      paint: {
        "line-color": ["case", ["==", ["get", "waiting"], 1], warning, success],
        "line-width": 2.5,
        "line-opacity": 0.85,
        "line-dasharray": [1.5, 1.5],
      },
    });
  }
  if (!instance.getSource(RIDE_POINTS)) {
    instance.addSource(RIDE_POINTS, { type: "geojson", data: ridePoints(rides) });
    instance.addLayer({
      id: RIDE_POINTS,
      type: "circle",
      source: RIDE_POINTS,
      paint: {
        "circle-radius": ["case", ["==", ["get", "waiting"], 1], 8, 6],
        "circle-color": ["case", ["==", ["get", "waiting"], 1], warning, success],
        "circle-stroke-color": surface,
        "circle-stroke-width": 2.5,
        "circle-opacity": ["case", ["==", ["get", "test"], 1], 0.55, 1],
      },
    });
  }
  if (!instance.getSource(DRIVERS)) {
    instance.addSource(DRIVERS, {
      type: "geojson",
      data: driversData(drivers),
      cluster: true,
      clusterRadius: 46,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
    });
    instance.addLayer({
      id: CLUSTERS,
      type: "circle",
      source: DRIVERS,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": accent,
        "circle-opacity": 0.92,
        "circle-stroke-color": surface,
        "circle-stroke-width": 3,
        "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26],
      },
    });
    instance.addLayer({
      id: CLUSTER_COUNT,
      type: "symbol",
      source: DRIVERS,
      filter: ["has", "point_count"],
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 13, "text-allow-overlap": true },
      paint: { "text-color": onAccent },
    });
  }
}

export function LiveCanvas({ token: mapToken, center, drivers, rides, selected, onSelect, heat = null, compact = false, area }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const driverMarkers = useRef(new Map<string, { marker: mapboxgl.Marker; shown: boolean }>());
  const { dark } = useTheme();
  // **الستايلُ المعروضُ الآن** — يُقارَن به قبل التبديل (تحت)
  const shown = useRef<string | null>(null);
  const heatRef = useRef(heat);
  heatRef.current = heat;
  const driversRef = useRef(drivers);
  driversRef.current = drivers;
  const ridesRef = useRef(rides);
  ridesRef.current = rides;
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  /** **آخرُ إطارٍ رُسم** — دولتُه ومستطيلُه، وهل حرّك المشرفُ الخريطةَ بعده */
  const framed = useRef<{ key: string; box: Box; touched: boolean } | null>(null);

  /** **أيُّ الكباتن منفردٌ الآن** — سيّارتُه على الخريطة، والمجمَّعُ داخل دائرته */
  const syncMarkers = useRef(() => {});
  syncMarkers.current = () => {
    const instance = map.current;
    if (!instance || !instance.getSource(DRIVERS)) return;
    const loose = new Set(
      instance
        .querySourceFeatures(DRIVERS, { filter: ["!", ["has", "point_count"]] })
        .map((feature) => String(feature.properties?.id ?? "")),
    );
    for (const [id, entry] of driverMarkers.current) {
      const want = loose.has(id);
      if (want && !entry.shown) entry.marker.addTo(instance);
      if (!want && entry.shown) entry.marker.remove();
      entry.shown = want;
    }
    // **ولا تكدّسَ فوضويّاً بعد انفكاك التجميع** (أمرُ ١٦/١٢ الرابع، البند ٦): كباتنُ في موقفٍ واحدٍ يُفرَّقون على الشاشة بقدر
    // ما لا يتلامسون، ومواضعُهم الحقيقيّةُ كما هي — ولمسُ كلٍّ منهم يقع عليه لا على جاره
    const visible = [...driverMarkers.current.values()].filter((entry) => entry.shown);
    const offsets = declutter(visible.map((entry) => instance.project(entry.marker.getLngLat())), SPREAD_PX);
    visible.forEach((entry, i) => entry.marker.setOffset(offsets[i]));
  };

  useEffect(() => {
    if (!mapToken || !holder.current || map.current) return;
    mapboxgl.accessToken = mapToken;
    const host = holder.current;
    const style = dark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
    shown.current = style;
    // **تفتح على حدود الدولة لا على مدينةٍ ولا بعيدةً** (أمرُ المالك ٢٠/١٢ §ج٢: كانت تُظهر لبنانَ وسوريا والأردنُّ صغير) —
    // والمركزُ والتقريبُ للدولة التي لا حدودَ لها هنا وحدَها
    const instance = new mapboxgl.Map({
      container: host,
      style,
      language: MAP_LANGUAGE,
      ...(area
        ? { bounds: area, fitBoundsOptions: { padding: compact ? 12 : 28 } }
        : { center: [center.lng, center.lat] as [number, number], zoom: compact ? 10 : 11 }),
      attributionControl: false,
    });
    // **يدُ المشرف تُطفئ الاتّساعَ التلقائيّ** — خريطةٌ تعيد تأطيرَ نفسِها وهو يقرّب تنتزع التحكّمَ من يده
    // (`zoomstart` في أنواع mapbox-gl بلا `originalEvent` وهو يحمله من اليد — فيُقرأ بلا افتراضٍ عن نوعه)
    const touched = (event: object) => {
      if ("originalEvent" in event && event.originalEvent && framed.current) framed.current.touched = true;
    };
    instance.on("dragstart", touched);
    instance.on("zoomstart", touched);
    // **وتغيّرُ الحجم يعيد الإطار** (قِيس على S21 ٢٠/١٢): ملءُ الشاشة كبّر الحاويةَ وأبقى التقريبَ فظهرت طرابلسُ لبنانَ إلى تبوك —
    // فما لم تلمسها يدُ المشرف يُعاد الإطارُ نفسُه على الحجم الجديد
    instance.on("resize", () => {
      const frame = framed.current;
      if (frame && !frame.touched) instance.fitBounds(frame.box, { padding: compact ? 12 : 28, maxZoom: 13, duration: 0 });
    });
    foldedAttribution(instance, mapboxgl.AttributionControl);
    map.current = instance;
    // **صبغُ «TaxoMap» مع كلِّ ستايلٍ يُحمَّل** — تبديلُ المظهر يمسح الصبغَ كما يمسح الطبقات
    instance.on("style.load", () => {
      taxoLook(instance, host);
      // **وخريطةُ الطلب تعود مع كلِّ ستايل** — تبديلُ السمة يمسحها كما يمسح الصبغ
      if (heatRef.current) drawHeat(instance, heatRef.current);
      ensureLayers(instance, host, driversRef.current, ridesRef.current);
    });
    instance.on("moveend", () => syncMarkers.current());
    instance.on("sourcedata", (event) => {
      if (event.sourceId === DRIVERS && event.isSourceLoaded) syncMarkers.current();
    });
    instance.on("click", CLUSTERS, (event) => {
      const feature = event.features?.[0];
      const clusterId = feature?.properties?.cluster_id;
      if (!feature || clusterId === undefined) return;
      const source = instance.getSource(DRIVERS) as GeoJSONSource | undefined;
      source?.getClusterExpansionZoom(clusterId, (error, zoom) => {
        if (error || zoom === null || zoom === undefined) return;
        instance.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      });
    });
    instance.on("click", RIDE_POINTS, (event) => {
      const id = event.features?.[0]?.properties?.id;
      if (id) selectRef.current({ kind: "ride", id: String(id) });
    });
    for (const layer of [CLUSTERS, RIDE_POINTS]) {
      instance.on("mouseenter", layer, () => (instance.getCanvas().style.cursor = "pointer"));
      instance.on("mouseleave", layer, () => (instance.getCanvas().style.cursor = ""));
    }
    return () => {
      map.current?.remove();
      map.current = null;
      driverMarkers.current.clear();
    };
    // التوكن والمركز الأولّيان وحدهما ينشئان الخريطة — وإلا أُعيد بناؤها
    // كلما تحرّك المشرف
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapToken]);

  // **يُبدَّل الستايلُ حين تتبدّل السمةُ لا عند التركيب** (قِيس في المرحلة الثانية): كان يُنادى بالستايل نفسِه أوّلَ مرّة، **و`setStyle`
  // بالستايل نفسِه «يُفرّق» عليه** — فيعيد ألوانَ Mapbox فوق صبغ «TaxoMap» ولا يطلق `style.load` يعيده (بقيت الخريطةُ الفاتحةُ رماديّة).
  // **و`diff: false`**: التبديلُ تحميلٌ كاملٌ يطلق `style.load`، فيعود الصبغُ (وما يُرسم عليه) مع كلِّ سمة.
  useEffect(() => {
    const instance = map.current;
    const style = dark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
    if (!instance || shown.current === style) return;
    shown.current = style;
    // **الحقلان الآخران في نوع `SetStyleOptions` إلزاميّان خطأً** (mapbox-gl 3.28): تمريرُهما `undefined` يمحو خطَّ المحرف المحلّيّ
    // الافتراضيّ، **فالتحويلُ هنا لا قيمةٌ مخترعة**
    instance.setStyle(style, { diff: false } as Parameters<mapboxgl.Map["setStyle"]>[1]);
  }, [dark]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const apply = () => {
      drawHeat(instance, heat);
      // **الحرارةُ تحت الرحلات** — طبقةٌ تُضاف بعدها تغطّي نقاطَها
      if (heat && instance.getLayer(RIDE_LINES)) instance.moveLayer("taxo-heat", RIDE_LINES);
    };
    if (instance.isStyleLoaded()) apply();
    else instance.once("idle", apply);
  }, [heat]);

  // **الكباتن**: المصدرُ المجمَّعُ يُملأ، والسيّارةُ تُحدَّث ولا تُعاد، **وتظهر حين تنفرد**
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    (instance.getSource(DRIVERS) as GeoJSONSource | undefined)?.setData(driversData(drivers));

    const seen = new Set<string>();
    for (const driver of drivers) {
      seen.add(driver.driver_id);
      const isOn = selected?.kind === "driver" && selected.id === driver.driver_id;
      const entry = driverMarkers.current.get(driver.driver_id);
      if (entry) {
        entry.marker.setLngLat([driver.lng, driver.lat]);
        paintDriver(entry.marker.getElement(), driver, isOn);
        continue;
      }
      const element = markerShell();
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        selectRef.current({ kind: "driver", id: driver.driver_id });
      });
      paintDriver(element, driver, isOn);
      // **الموضع قبل `addTo`**: الإضافة ترسم فوراً وتقرأ إحداثياتِ العلامة، فعلامةٌ بلا موضعٍ تُسقط الشاشة كلَّها — وهو ما وقع فعلاً.
      // **ولا `addTo` هنا**: `syncMarkers` يضيفها حين تنفرد
      driverMarkers.current.set(driver.driver_id, {
        marker: new mapboxgl.Marker({ element }).setLngLat([driver.lng, driver.lat]),
        shown: false,
      });
    }
    for (const [id, entry] of driverMarkers.current) {
      if (!seen.has(id)) {
        entry.marker.remove();
        driverMarkers.current.delete(id);
      }
    }
    syncMarkers.current();
  }, [drivers, selected]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    (instance.getSource(RIDE_POINTS) as GeoJSONSource | undefined)?.setData(ridePoints(rides));
    (instance.getSource(RIDE_LINES) as GeoJSONSource | undefined)?.setData(rideLines(rides));
  }, [rides]);

  // **الإطار** (أمرُ المالك ٢٠/١٢ §ج٢): حدودُ الدولة عند الفتح وعند تبديل تبويبها، **ويتّسع تلقائيّاً** ليشمل الكباتنَ المتّصلين
  // وحرارةَ الطلب إن خرج منهم أحدٌ عنها — **ولا يُعاد مع كلِّ استطلاع**: يُؤطَّر حين تتغيّر الدولة أو يكبر المستطيل وحدَهما،
  // **ولا بعد أن يحرّك المشرفُ الخريطةَ بيده** (حتى يبدّل الدولة)
  useEffect(() => {
    const instance = map.current;
    if (!instance || !area) return;
    const points: Array<[number, number]> = [
      ...drivers.map((row) => [row.lng, row.lat] as [number, number]),
      ...(heat ?? []).map((point) => [point.lng, point.lat] as [number, number]),
    ];
    const want = frameOf(area, points);
    const key = area.flat().join(",");
    const prev = framed.current;
    if (!shouldReframe(prev, key, want)) return;
    const first = prev === null;
    framed.current = { key, box: want, touched: false };
    // **أوّلُ إطارٍ للدولة نفسِها صنعه المُنشئ** — لا قفزةَ ثانيةَ إلى المكان نفسِه
    if (first && contains(area, want) && contains(want, area)) return;
    instance.fitBounds(want, { padding: compact ? 12 : 28, maxZoom: 13, duration: first ? 0 : 400 });
  }, [area, drivers, heat, compact, mapToken]);

  // التوسيطُ على ما اختاره المشرف يقع **مرةً عند الاختيار** لا عند كل استعلام:
  // خريطةٌ تعيد التوسيط كل خمس ثوانٍ تنتزع التحكم من يده وهو ينظر
  const flownTo = useRef<string | null>(null);
  useEffect(() => {
    const key = selected ? `${selected.kind}:${selected.id}` : null;
    if (key === flownTo.current) return;
    flownTo.current = key;
    if (!selected) return;
    if (selected.kind === "driver") {
      const driver = drivers.find((row) => row.driver_id === selected.id);
      if (driver) map.current?.flyTo({ center: [driver.lng, driver.lat], zoom: Math.max(14, CLUSTER_MAX_ZOOM + 1) });
    } else {
      const ride = rides.find((row) => row.ride_id === selected.id);
      if (ride) map.current?.flyTo({ center: [ride.pickup_lng, ride.pickup_lat], zoom: 14 });
    }
  }, [selected, drivers, rides]);

  if (!mapToken) {
    return (
      <div className="ad-map-off">
        <p>
          عقدُ Mapbox غير مفعّل لهذه الدولة، فلا خريطة.
          <br />
          القائمةُ إلى الجانب كاملةٌ — فيها كلُّ ما ترسمه الخريطة.
        </p>
      </div>
    );
  }

  return <div ref={holder} className="ad-map" />;
}
