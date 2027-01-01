/** لوحُ الخريطة الحيّة — **أوّلُ ثلاثةِ ملفّاتٍ في اللوحة تعرف `mapbox-gl`**.
 *
 * **وكان مكتوباً هنا «الملفُّ الوحيد»، فبلي ولم يُصحَّح** (قِيس 2026-09-03):
 * `SkinMapPreview` يستورده منذ دفعة المتجر، و`RouteCanvas` منذ البند ٦. وثلاثتُها
 * تشترك في `lib/gl` وحدَه — **وهو الوحيد الذي يجب أن يبقى واحداً**، لأن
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
 * 2. **تجميعُ العلامات عند التصغير** — **من القائمة لا من مصدر الخريطة** (أمرُ المالك ١/١/٢٠٢٧، `lib/map-cluster.ts`): كان المصدرُ يُسأل أيُّ
 *    النقاط منفردةٌ وهو يعيد بناءَ مربّعاته، فيجيب «لا أحد» فيختفي الكباتنُ كلُّهم مع التحديث. فصار كلُّ من في القائمة سيّارةً أو في دائرةٍ بعددها،
 *    وعلاماتُها في الصفحة لا في لوح الرسم: لا يُسقطها خطٌّ ناقصٌ ولا تبديلُ مظهرٍ ولا بلاطةٌ لم تصل. ولمسُ دائرةٍ يقرّب إلى من فيها.
 * 3. **الرحلاتُ طبقاتُ GL لا عناصرُ DOM**: نقطةُ الالتقاط (تنتظر بالتنبيه، جاريةٌ بالنجاح) **وخطٌّ متقطّعٌ إلى الوجهة** —
 *    مئةُ رحلةٍ دائرةٌ وخطٌّ في طبقتين لا مئتا عنصرٍ في الصفحة. ولمسُ النقطة يختار الرحلة.
 * 4. **اللمسُ يختار ولا يفتح**: الاختيارُ يرفع بطاقةً فوق الخريطة (`LiveMapView`) بالاسم والسيّارة والحال وزرِّ الملفّ.
 * **وكلُّها تعود مع كلِّ ستايل** (`style.load`) كالحرارة — تبديلُ السمة يمسح المصادرَ والطبقات.
 */
import { MapShell, useMapAttempt } from "@/components/MapShell";
import { roomyPadding } from "@/lib/map-room";
import gl from "@/lib/gl";
import type { GeoJSONSource, Map as MapboxMap } from "mapbox-gl";
import { foldedAttribution } from "@/lib/map-attribution";
import { useEffect, useRef } from "react";



import type { CountryCode, LiveActiveRide, LiveDriver } from "@/api/types";
import { openTransformRequest, panelStyle } from "@/lib/taxo-map";
import { useTheme } from "@/lib/theme";
import { drawHeat, type HeatPoint } from "@/lib/heat-layer";
import { declutter } from "@/taxo2/mapCars";
import { bunches } from "@/lib/map-cluster";
import { focusOf, shouldReframe, tallBox, type Box } from "@/lib/map-frame";

/** الخريطةُ المصغّرة: شريطُ أعدادها فوق أسفلها — فلا يقع كابتنٌ تحته (١/١/٢٠٢٧) */
const SMALL_PADDING = { top: 30, bottom: 84, left: 30, right: 30 };

export type LiveSelection = { kind: "driver"; id: string } | { kind: "ride"; id: string };

interface Props {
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
  /** **الدولةُ المختارة** (أمرُ المالك ١/١/٢٠٢٧) — تفتح الخريطةُ على كباتنها ورحلاتها في الوسط، وبلا أحدٍ على مدنها */
  country?: CountryCode;
  /** نظرةٌ لا تُحرَّك (بطاقةُ الرئيسيّة): لا تأخذ اللمسَ من تمرير الصفحة */
  still?: boolean;
}

const RIDE_POINTS = "live-ride-points";
const RIDE_LINES = "live-ride-lines";
/** فوق هذا التقريب لا تجميع — كلُّ كبتنٍ سيّارتُه */
const CLUSTER_MAX_ZOOM = 12;
/** دون هذا البُعد على الشاشة دائرةٌ واحدة */
const CLUSTER_PX = 44;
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

/** «قبل 4 د» تحت من تأخّر موقعُه — يبقى ظاهراً باهتاً، والوقتُ يقول كم مضى */
export function agoLabel(seconds: number): string {
  return seconds < 60 ? `قبل ${seconds} ث` : `قبل ${Math.floor(seconds / 60)} د`;
}

const FADED: ReadonlySet<string> = new Set(["stale", "silent"]);

const STATE_CLASS: Record<LiveDriver["state"], string> = {
  available: "free",
  to_pickup: "pickup",
  on_ride: "ride",
  stale: "stale",
  silent: "stale silent",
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
  // **والوقتُ في ابنٍ لا يدور مع السيّارة**
  const late = FADED.has(driver.state) && driver.seconds_since_update !== null ? agoLabel(driver.seconds_since_update) : null;
  let ago = shell.querySelector<HTMLElement>(".ad-map-ago");
  if (late && !ago) {
    ago = document.createElement("small");
    ago.className = "ad-map-ago";
    shell.appendChild(ago);
  }
  if (ago) {
    if (late) ago.textContent = late;
    else ago.remove();
  }
  const label = driver.is_test ? `تجربة — ${driver.name}` : driver.name;
  face.title =
    FADED.has(driver.state) && driver.seconds_since_update !== null
      ? `${label} — آخرُ ظهورٍ ${agoLabel(driver.seconds_since_update)}`
      : label;
}

/** لونٌ من رموز الهوية — طبقاتُ GL لا تقرأ متغيّراتِ CSS، فتُقرأ من العنصر وتُمرَّر قيمة */
function token(host: HTMLElement, name: string, fallback: string): string {
  return getComputedStyle(host).getPropertyValue(name).trim() || fallback;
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
function ensureLayers(instance: MapboxMap, host: HTMLElement, rides: LiveActiveRide[]) {
  const success = token(host, "--t2-success", "#1f9d55");
  const warning = token(host, "--t2-warning", "#e0a400");
  const surface = token(host, "--t2-surface", "#ffffff");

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
}

function pointOf(instance: MapboxMap, marker: mapboxgl.Marker): { x: number; y: number } {
  const { x, y } = instance.project(marker.getLngLat());
  return { x, y };
}

/** نقاطُ من يُرى — عليها تُفتح الخريطة */
function pointsOf(drivers: LiveDriver[], rides: LiveActiveRide[], heat: HeatPoint[] | null): Array<[number, number]> {
  const people = [
    ...drivers.map((row) => [row.lng, row.lat] as [number, number]),
    ...rides.map((row) => [row.pickup_lng, row.pickup_lat] as [number, number]),
  ];
  return people.length ? people : (heat ?? []).map((point) => [point.lng, point.lat]);
}

function openOn(country: CountryCode, points: Array<[number, number]>, host: HTMLElement): Box {
  const box = focusOf(country, points);
  return points.length ? box : tallBox(box, host.clientWidth, host.clientHeight);
}

export function LiveCanvas({ center, drivers, rides, selected, onSelect, heat = null, compact = false, country, still = false }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const driverMarkers = useRef(new Map<string, { marker: mapboxgl.Marker; shown: boolean }>());
  const groupMarkers = useRef<{ marker: mapboxgl.Marker; ids: string[] }[]>([]);
  const { dark } = useTheme();
  // **الستايلُ المعروضُ الآن** — يُقارَن به قبل التبديل (تحت)
  const shown = useRef<boolean | null>(null);
  const state = useMapAttempt();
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

  /** **كلُّ كابتنٍ سيّارتُه أو في دائرةٍ بعددها** — يُحسب من القائمة ومواضعها على الشاشة الآن */
  const syncMarkers = useRef(() => {});
  syncMarkers.current = () => {
    const instance = map.current;
    if (!instance) return;
    const entries = [...driverMarkers.current];
    const { loose, groups } =
      instance.getZoom() > CLUSTER_MAX_ZOOM
        ? { loose: entries.map(([id]) => id), groups: [] }
        : bunches(entries.map(([id, entry]) => ({ id, ...pointOf(instance, entry.marker) })), CLUSTER_PX);
    const alone = new Set(loose);
    for (const [id, entry] of entries) {
      const want = alone.has(id);
      if (want && !entry.shown) entry.marker.addTo(instance);
      if (!want && entry.shown) entry.marker.remove();
      entry.shown = want;
    }
    while (groupMarkers.current.length > groups.length) groupMarkers.current.pop()?.marker.remove();
    groups.forEach((group, i) => {
      const at = instance.unproject([group.x, group.y]);
      let slot = groupMarkers.current[i];
      if (!slot) {
        const element = markerShell();
        const made = { marker: new gl.Marker({ element }).setLngLat(at), ids: group.ids };
        element.addEventListener("click", (event) => {
          event.stopPropagation();
          const spots = made.ids.map((id) => driverMarkers.current.get(id)?.marker.getLngLat()).filter((spot) => spot !== undefined);
          if (spots.length === 0) return;
          const lngs = spots.map((spot) => spot.lng);
          const lats = spots.map((spot) => spot.lat);
          map.current?.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 70, maxZoom: CLUSTER_MAX_ZOOM + 2 });
        });
        made.marker.addTo(instance);
        groupMarkers.current[i] = slot = made;
      }
      slot.ids = group.ids;
      slot.marker.setLngLat(at);
      const face = slot.marker.getElement().firstElementChild as HTMLElement;
      const quiet = group.ids.every((id) => FADED.has(driversRef.current.find((row) => row.driver_id === id)?.state ?? ""));
      face.className = quiet ? "ad-map-bunch stale" : "ad-map-bunch";
      face.textContent = String(group.ids.length);
      face.title = `${group.ids.length} كباتن`;
    });
    // **ولا تكدّسَ فوضويّاً بعد انفكاك التجميع** (أمرُ ١٦/١٢ الرابع، البند ٦): كباتنُ في موقفٍ واحدٍ يُفرَّقون على الشاشة بقدر
    // ما لا يتلامسون، ومواضعُهم الحقيقيّةُ كما هي — ولمسُ كلٍّ منهم يقع عليه لا على جاره
    const visible = entries.filter(([, entry]) => entry.shown).map(([, entry]) => entry);
    const offsets = declutter(visible.map((entry) => pointOf(instance, entry.marker)), SPREAD_PX);
    visible.forEach((entry, i) => entry.marker.setOffset(offsets[i]));
  };

  useEffect(() => {
    if (!holder.current || map.current) return;
    const host = holder.current;
    // **تفتح على الدولة وكباتنُها في وسطها** (أمرُ المالك ١/١/٢٠٢٧: كانت بعيدةً تُظهر الجيرانَ وعمّانُ عند حافتها)
    const instance = state.open(() => new gl.Map({
      container: host,
      style: panelStyle(host, dark),
      interactive: !still,
      ...(country
        ? { bounds: openOn(country, pointsOf(driversRef.current, ridesRef.current, heatRef.current), host), fitBoundsOptions: { padding: compact ? SMALL_PADDING : 44, maxZoom: 13 } }
        : { center: [center.lng, center.lat] as [number, number], zoom: compact ? 10 : 11 }),
      attributionControl: false, transformRequest: openTransformRequest,
    }));
    if (!instance) return;
    shown.current = dark;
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
      const room = roomyPadding(instance, compact ? SMALL_PADDING : 44);
      if (frame && !frame.touched && room) instance.fitBounds(frame.box, { padding: room, maxZoom: 13, duration: 0 });
    });
    // **لوحُ الرسم قد يسحبه الهاتفُ والتطبيقُ في الخلفيّة** — فتعود الصفحةُ بخريطةٍ بيضاء: تُبنى من جديدٍ حين تُرى
    instance.getCanvas().addEventListener("webglcontextlost", () => {
      const again = () => {
        if (document.visibilityState !== "visible") return;
        document.removeEventListener("visibilitychange", again);
        if (map.current === instance) window.setTimeout(() => map.current === instance && state.retry(), 400);
      };
      document.addEventListener("visibilitychange", again);
      again();
    });
    foldedAttribution(instance, gl.AttributionControl);
    map.current = instance;
    // **صبغُ «TaxoMap» مع كلِّ ستايلٍ يُحمَّل** — تبديلُ المظهر يمسح الصبغَ كما يمسح الطبقات
    instance.on("style.load", () => {
      // **وخريطةُ الطلب تعود مع كلِّ ستايل** — تبديلُ السمة يمسحها كما يمسح الصبغ
      if (heatRef.current) drawHeat(instance, heatRef.current);
      ensureLayers(instance, host, ridesRef.current);
    });
    instance.on("moveend", () => syncMarkers.current());
    instance.on("zoom", () => syncMarkers.current());
    instance.on("click", RIDE_POINTS, (event) => {
      const id = event.features?.[0]?.properties?.id;
      if (id) selectRef.current({ kind: "ride", id: String(id) });
    });
    instance.on("mouseenter", RIDE_POINTS, () => (instance.getCanvas().style.cursor = "pointer"));
    instance.on("mouseleave", RIDE_POINTS, () => (instance.getCanvas().style.cursor = ""));
    return () => {
      map.current?.remove();
      map.current = null;
      driverMarkers.current.clear();
      groupMarkers.current = [];
      framed.current = null;
    };
    // التوكن والمركز الأولّيان وحدهما ينشئان الخريطة — وإلا أُعيد بناؤها
    // كلما تحرّك المشرف
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.attempt]);

  // **يُبدَّل الستايلُ حين تتبدّل السمةُ لا عند التركيب** (قِيس في المرحلة الثانية): كان يُنادى بالستايل نفسِه أوّلَ مرّة، **و`setStyle`
  // بالستايل نفسِه «يُفرّق» عليه** — فيعيد ألوانَ Mapbox فوق صبغ «TaxoMap» ولا يطلق `style.load` يعيده (بقيت الخريطةُ الفاتحةُ رماديّة).
  // **و`diff: false`**: التبديلُ تحميلٌ كاملٌ يطلق `style.load`، فيعود الصبغُ (وما يُرسم عليه) مع كلِّ سمة.
  useEffect(() => {
    const instance = map.current;
    if (!instance || !holder.current || shown.current === dark) return;
    shown.current = dark;
    instance.setStyle(panelStyle(holder.current, dark), { diff: false } as Parameters<mapboxgl.Map["setStyle"]>[1]);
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

  // **الكباتن**: السيّارةُ تُحدَّث ولا تُعاد، **وكلُّ من في القائمة يُرى** — سيّارةً أو في دائرة. وخريطةٌ أُعيد بناؤها تُملأ في الحال (`attempt`)
  useEffect(() => {
    if (!map.current) return;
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
        marker: new gl.Marker({ element }).setLngLat([driver.lng, driver.lat]),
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
  }, [drivers, selected, state.attempt]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    (instance.getSource(RIDE_POINTS) as GeoJSONSource | undefined)?.setData(ridePoints(rides));
    (instance.getSource(RIDE_LINES) as GeoJSONSource | undefined)?.setData(rideLines(rides));
  }, [rides]);

  // **الإطار** (أمرُ المالك ١/١/٢٠٢٧، ومن ٢٠/١٢ §ج٢): الدولةُ وكباتنُها في الوسط، عند الفتح وعند تبديل الدولة **وحين يصل أوّلُ كباتنها**؛
  // ثمّ حين يخرج أحدُهم عن المرئيّ — **ولا يُعاد مع كلِّ استطلاع، ولا بعد أن يحرّك المشرفُ الخريطةَ بيده** (حتى يبدّل الدولة)
  useEffect(() => {
    const instance = map.current;
    if (!instance || !country) return;
    const points = pointsOf(drivers, rides, heat);
    const want = openOn(country, points, instance.getContainer());
    const key = `${country}${points.length ? "" : ":empty"}`;
    const prev = framed.current;
    if (!shouldReframe(prev, key, want)) return;
    // **أوّلُ إطارٍ صنعه المُنشئ** — لا قفزةَ ثانيةَ إلى المكان نفسِه
    framed.current = { key, box: want, touched: prev !== null && prev.touched && prev.key.startsWith(country) };
    if (prev === null || framed.current.touched) return;
    instance.fitBounds(want, { padding: compact ? SMALL_PADDING : 44, maxZoom: 13, duration: 400 });
  }, [country, drivers, rides, heat, compact, state.attempt]);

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

  return (
    <MapShell className="fill" state={state}>
      <div ref={holder} className="ad-map" />
    </MapShell>
  );
}
