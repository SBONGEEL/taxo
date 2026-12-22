/** **أسماءُ الأماكن على الخريطة** (SPEC §٧١-د) — بيتٌ واحدٌ لما يُرسم من أسماء، **منسوخٌ حرفاً في التطبيقين** (`driver-app/src/lib/map-labels.ts`).
 *
 * **ما يفعله حين يشتعل `map_places_enabled` لسوق المستخدم**:
 * 1. **أسماءُ الخريطة تظهر** بدل الخريطة الهادئة بلا أسماء: المدنُ والأحياءُ والشوارعُ والمحلّاتُ والمعالمُ الطبيعيّة والمطارات — **بالعربيّة،
 *    والمحلّيُّ حيث لا عربيّ** (`MAP_LANGUAGE` في `map-rtl.ts`، خيارُ إنشاء). **والتكبيرُ يحكم ما يظهر** كما رسمه المزوّد: المدنُ بعيداً
 *    والأزقّةُ قريباً، **ولا تتراكم** — كشفُ التصادم في المكتبة نفسِها. **ولا أسماءُ دولٍ ولا حدود**: لا يحتاجها مشوارٌ داخل مدينة.
 * 2. **وأماكنُ المالك فوقها** (`GET /map-places`) — طبقةٌ فوق أسماء المزوّد، **فاسمُ المالك يُوضع أوّلاً ويُخفي ما تحته في موضعه**
 *    (المكتبةُ تضع الطبقةَ العليا قبل السفلى): فيصحّح اسماً خاطئاً أو ناقصاً هناك.
 * 3. **والسياراتُ والمسارُ فوق الجميع**: السياراتُ علاماتُ DOM فوق اللوحة أصلاً، **وطبقةُ الأماكن تُدرج تحت خطِّ المسار** إن سبقها.
 *
 * **ومطفأً لا يتغيّر شيء**: الخريطةُ هادئةٌ بلا أسماء كما كانت حرفاً، ولا يُطلب جدولُ الأماكن.
 *
 * **والألوانُ من رموز الحاوية** (`--t2-map-label*`) في الفاتح والداكن والنسائيّ — `paint` في mapbox لا يقرأ `var()`. **وبلا رموزٍ لا
 * أسماء**: لا لونَ يُخترع هنا.
 */

import type { GeoJSONSource, Map as MapboxMap } from "mapbox-gl";
import { useEffect, useState } from "react";

import { mapPlaces } from "@/api/endpoints";
import type { MapPlaceSpot } from "@/api/types";
import { addPinImages, NO_PIN, PIN_PREFIX } from "@/lib/map-pin-icons";
import { useFeature } from "@/lib/config";
import { useSession } from "@/lib/session";
import { hasLayer, mapAlive } from "@/lib/map-guard";

export const PLACES_FLAG = "map_places_enabled";

/** **ما يُظهر من طبقات المزوّد** — الأسماءُ وحدَها: لا دروعَ أرقام الطرق، ولا النقل، ولا الدولُ والأقاليم. */
const SHOWN = /^(settlement|natural|water-(point|line)-label|waterway-label|poi-label|road-label|airport-label)/;
/** الشوارعُ بلونٍ أخفت من المدن والمحلّات — اسمٌ يُقرأ ولا ينافس. */
const MINOR = /^(road-label|waterway-label|natural-line|water-line)/;

const SOURCE = "taxo-places";
const DOT = "taxo-places-dot";
const LABEL = "taxo-places-label";
const ICON = "taxo-places-icon";
/** **خطُّ المسار والزحامُ فوق الأماكن** — أوّلُ ما يوجد منها يُدرج قبله. */
const ABOVE = ["taxo-traffic", "taxo-route-line-done", "taxo-route-line-casing", "taxo-route-line", "taxo-trip-line-casing", "taxo-trip-line"];

interface Palette {
  label: string;
  minor: string;
  halo: string;
  own: string;
  ring: string;
}

function palette(host: HTMLElement): Palette | null {
  const css = getComputedStyle(host);
  const token = (name: string) => css.getPropertyValue(name).trim();
  const out = {
    label: token("--t2-map-label"),
    minor: token("--t2-map-label-minor"),
    halo: token("--t2-map-label-halo"),
    own: token("--t2-accent-text"),
    ring: token("--t2-map-pin-ring") || token("--t2-map-label-halo"),
  };
  return out.label && out.minor && out.halo && out.own ? out : null;
}

/** **طبقةُ رموزٍ واحدة**: تُظهَر بألوان الهوية إن كانت من الأسماء والمفتاحُ مشتعل، **وتُخفى كما كانت في غير ذلك**. يناديها `calmLook`. */
export function styleSymbolLayer(instance: MapboxMap, id: string, colors: Palette | null) {
  // **طبقاتُنا (`taxo-*`) تملك ظهورَها** — أماكنُ المالك والخريطةُ المفتوحةُ والبلاغات؛ مفتاحُ الأسماء لأسماء المزوّد وحدَها.
  // **وقع مقيساً ٢٠٢٦-١١-١٩ على الإنتاج**: `taxo-open-places` لا يطابق `SHOWN` فأُخفي كلّما أُعيد هذا بعد إضافتها — في طرابلس
  // وصلت ٢٤٣ مكاناً في المربّع ولم يُرسم واحد، وفي عمّان ظهرت لأنّ أماكنَ المالك وصلت قبلها: **سباقُ توقيتٍ لا نقصُ بيانات**.
  if (id.startsWith("taxo-")) return;
  if (!colors || !SHOWN.test(id)) {
    instance.setLayoutProperty(id, "visibility", "none");
    return;
  }
  instance.setLayoutProperty(id, "visibility", "visible");
  try {
    instance.setPaintProperty(id, "text-color", MINOR.test(id) ? colors.minor : colors.label);
    instance.setPaintProperty(id, "text-halo-color", colors.halo);
    instance.setPaintProperty(id, "text-halo-width", 1.4);
    // **الاسمُ بلا أيقونته الملوّنة** — الخريطةُ تبقى بلغة الهوية، والاسمُ وحدَه يُقرأ
    instance.setPaintProperty(id, "icon-opacity", 0);
  } catch {
    // طبقةٌ بلا أيقونة — يكفي لونُ النصّ
  }
}

/** **ألوانُ الأسماء لهذه الحاوية** — و`null` إن كان المفتاحُ مطفأً أو الرموزُ غائبة (فتُخفى الأسماءُ كما كانت). */
export function labelColors(host: HTMLElement, on: boolean): Palette | null {
  return on ? palette(host) : null;
}

/** يعيد تطبيقَ الإظهار والإخفاء على طبقات الرموز وحدَها — حين يتبدّل المفتاحُ بعد تحميل الستايل. */
export function applyLabels(instance: MapboxMap, host: HTMLElement, on: boolean) {
  if (!mapAlive(instance)) return;
  const colors = labelColors(host, on);
  for (const layer of instance.getStyle()?.layers ?? []) {
    if (layer.type !== "symbol" || layer.id.startsWith(SOURCE)) continue;
    try {
      styleSymbolLayer(instance, layer.id, colors);
    } catch {
      // طبقةٌ تُركت كما هي
    }
  }
}

/** **أماكنُ المالك فوق أسماء المزوّد وتحت المسار** — نقطةٌ صغيرةٌ واسمٌ بلون الجمر (البرقوق في النسائيّ). وقائمةٌ فارغةٌ تُفرغ الطبقة. */
export function drawOwnPlaces(instance: MapboxMap, host: HTMLElement, places: MapPlaceSpot[]) {
  // **لا سؤالَ لخريطةٍ أُزيلت** — كما في `map-pin-icons` (رفعُ 88)
  if (!mapAlive(instance)) return;
  const data = {
    type: "FeatureCollection" as const,
    features: places.map((place) => ({
      type: "Feature" as const,
      properties: { name: place.name_ar, category: place.category, pin: !NO_PIN.includes(place.category) },
      geometry: { type: "Point" as const, coordinates: [place.lng, place.lat] },
    })),
  };
  const source = instance.getSource(SOURCE) as GeoJSONSource | undefined;
  if (source) {
    source.setData(data);
    const live = palette(host);
    if (live) void addPinImages(instance as never, places.map((place) => place.category), live.own, live.halo, live.halo);
    return;
  }
  if (!places.length) return;
  const colors = palette(host);
  if (!colors) return;
  instance.addSource(SOURCE, { type: "geojson", data });
  const before = ABOVE.find((id) => hasLayer(instance, id));
  // **الحيُّ والشارعُ اسمٌ بلا نقطة** — ودبّوسُ الأيقونة يُضاف فوق النقطة حين تُرسم صورُه (أدناه)
  // **خطُّ المزوّد نفسُه** — فالعربيّةُ تُرسم بحروف الخريطة لا بخطٍّ لا يحمل الحروف
  const font = (hasLayer(instance, "poi-label") && instance.getLayoutProperty("poi-label", "text-font")) as string[] | undefined;
  instance.addLayer(
    {
      id: DOT,
      type: "circle",
      source: SOURCE,
      minzoom: 11,
      filter: ["==", ["get", "pin"], true],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 16, 4.5],
        "circle-color": colors.own,
        "circle-stroke-color": colors.ring,
        "circle-stroke-width": 1.5,
      },
    },
    before,
  );
  instance.addLayer(
    {
      id: LABEL,
      type: "symbol",
      source: SOURCE,
      minzoom: 11,
      layout: {
        "text-field": ["get", "name"],
        ...(font ? { "text-font": font } : {}),
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, 11, 16, 14],
        "text-anchor": "top",
        "text-offset": ["case", ["==", ["get", "pin"], true], ["literal", [0, 1.1]], ["literal", [0, 0]]],
        "text-max-width": 9,
      },
      paint: {
        "text-color": colors.own,
        "text-halo-color": colors.halo,
        "text-halo-width": 1.6,
      },
    },
    before,
  );
  // **الأيقونةُ من ١٤ فما فوق** — بعيداً تكفي النقطة، وقريباً تُعرف الفئةُ بلا قراءة
  void addPinImages(instance as never, places.map((place) => place.category), colors.own, colors.halo, colors.halo).then(() => {
    // **الخريطةُ قد تُزال أثناء رسم الصور** (عطلُ ٢٢/١٢ في الراكب 2010: `getSource` على خريطةٍ أُزيلت — رفضُ وعدٍ بلا ماسك)
    if (!mapAlive(instance) || !instance.getSource(SOURCE) || hasLayer(instance, ICON)) return;
    instance.addLayer(
      {
        id: ICON,
        type: "symbol",
        source: SOURCE,
        minzoom: 14,
        filter: ["==", ["get", "pin"], true],
        layout: {
          "icon-image": ["concat", PIN_PREFIX, ["get", "category"]],
          "icon-size": ["interpolate", ["linear"], ["zoom"], 14, 0.75, 17, 1],
          "icon-allow-overlap": true,
        },
      },
      hasLayer(instance, LABEL) ? LABEL : before,
    );
  });
}

/** **عمرُ ما قُرئ من الأماكن** — مكانٌ يضيفه المالكُ يصل الخرائطَ المفتوحةَ بعد هذا، لا بعد إعادة تشغيل التطبيق. */
const FRESH_MS = 10 * 60_000;
let held: { key: string; at: number; rows: Promise<MapPlaceSpot[]> } | null = null;

/** **المفتاحُ لسوق المستخدم، والأماكنُ إن اشتعل** — قراءةٌ واحدةٌ تتشاركها خرائطُ التطبيق كلُّها في نافذتها. */
export function useMapPlaces(): { labels: boolean; places: MapPlaceSpot[] } {
  const { user } = useSession();
  const labels = useFeature(user?.country_code, PLACES_FLAG);
  const [places, setPlaces] = useState<MapPlaceSpot[]>([]);
  const key = user ? `${user.id}:${user.country_code}` : "";

  useEffect(() => {
    if (!labels || !key) {
      setPlaces([]);
      return;
    }
    const now = Date.now();
    if (!held || held.key !== key || now - held.at > FRESH_MS) {
      // **فشلُ القراءة خريطةٌ بلا أماكن المالك لا خطأٌ يُعرض** — أسماءُ المزوّد تبقى
      held = { key, at: now, rows: mapPlaces().catch(() => []) };
    }
    let live = true;
    void held.rows.then((rows) => {
      if (live) setPlaces(rows);
    });
    return () => {
      live = false;
    };
  }, [labels, key]);

  return { labels, places };
}

/** **لمسُ مكانٍ من أماكننا** (أمرُ المالك ٢٠٢٦-١١-١٨ الثاني §٣/٣: «لمسُ مكانٍ يجعله نقطةَ انطلاقٍ أو وجهة») — يُربط **مرّةً لكلِّ خريطة**
 *  ويسأل الطبقاتِ الثلاث الموجودةَ **لحظةَ اللمس** (الأيقونةُ تُضاف بعد أن تُرسم صورُها). **وهامشُ ١٢ نقطةً** حول الإصبع: الدبوسُ صغيرٌ والإصبعُ
 *  أعرض. **ولا يقرّر شيئاً**: يُسلّم الاسمَ والموضعَ لمن يسأل، والشاشةُ تعرض الخيارين. */
const tapBound = new WeakSet<object>();
export function bindPlaceTap(instance: MapboxMap, handler: (place: { name: string; lat: number; lng: number }) => void) {
  if (tapBound.has(instance)) return;
  tapBound.add(instance);
  instance.on("click", (event) => {
    const layers = [ICON, LABEL, DOT].filter((id) => hasLayer(instance, id));
    if (layers.length === 0) return;
    const { x, y } = event.point;
    const hit = instance.queryRenderedFeatures(
      [
        [x - 12, y - 12],
        [x + 12, y + 12],
      ],
      { layers },
    )[0];
    if (!hit || hit.geometry.type !== "Point") return;
    const [lng, lat] = hit.geometry.coordinates as [number, number];
    const name = String(hit.properties?.name ?? "").trim();
    if (name) handler({ name, lat, lng });
  });
}
