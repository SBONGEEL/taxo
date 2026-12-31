/** خريطةُ «مناطق التسعير» (SPEC §٧٤-أ/٥) — **عرضٌ لا كتابة**: حدودُ كلِّ منطقة، **والوعرةُ بالجمر** وغيرُها بخطٍّ خافت، والمختارةُ بحافّةٍ
 * أعرض. **والنقرُ على منطقةٍ يختارها** في الجدول بجانبها.
 *
 * **خامسُ ملفٍّ يعرف `mapbox-gl`، ولا يُدمج بأحدها** (علّةُ `AreaCanvas` نفسُها): ذاك يكتب، وهذا يعرض مجموعةً كاملة. **وقاعدتاه من أخيه**:
 * الطبقةُ تُعاد بعد كلِّ `setStyle` (`style.load`)، والألوانُ من رموز السمة لا ثوابت.
 */
import { MapShell, useMapAttempt } from "@/components/MapShell";
import gl from "@/lib/gl";
import { foldedAttribution } from "@/lib/map-attribution";
import { useEffect, useRef } from "react";


import { openTransformRequest, panelStyle, tokenColour } from "@/lib/taxo-map";
import { useTheme } from "@/lib/theme";

const SOURCE = "pricing-zones";
const FILL = "pricing-zones-fill";
const LINE = "pricing-zones-line";
const PICKED = "pricing-zones-picked";

interface Props {
  data: GeoJSON.FeatureCollection | null;
  picked: string | null;
  onPick: (zoneId: string) => void;
}

function paint(instance: mapboxgl.Map, data: GeoJSON.FeatureCollection, picked: string | null, host: HTMLElement | null) {
  const accent = tokenColour(host, "--t2-accent") || "#f05a28";
  const ink = tokenColour(host, "--t2-text") || "#14161a";
  // **الحدُّ يُرى فوق الشوارع في الثيمين** — كان بلون الرمز الخافت فتبتلعه الخريطةُ الداكنة
  const line = tokenColour(host, "--ad-map-zone");
  const source = instance.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
  if (source) source.setData(data);
  else {
    instance.addSource(SOURCE, { type: "geojson", data });
    instance.addLayer({
      id: FILL,
      type: "fill",
      source: SOURCE,
      paint: { "fill-color": ["case", ["get", "rugged"], accent, line], "fill-opacity": ["case", ["get", "rugged"], 0.28, 0.08] },
    });
    instance.addLayer({
      id: LINE,
      type: "line",
      source: SOURCE,
      paint: { "line-color": ["case", ["get", "rugged"], accent, line], "line-width": 1.8 },
    });
    instance.addLayer({
      id: PICKED,
      type: "line",
      source: SOURCE,
      filter: ["==", ["get", "id"], picked ?? ""],
      paint: { "line-color": ink, "line-width": 3 },
    });
  }
  instance.setFilter(PICKED, ["==", ["get", "id"], picked ?? ""]);
}

/** حدودُ المجموعة كلِّها — فتفتح الخريطةُ على بلد ما تعرضه لا على الجزائر (عطبٌ رآه المتصفّح ١٩/١٢: «حدود المدن» الأردنيّة فُتحت على
 * المغرب العربيّ). */
function boundsOf(data: GeoJSON.FeatureCollection): mapboxgl.LngLatBoundsLike | null {
  let west = 180;
  let south = 90;
  let east = -180;
  let north = -90;
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      west = Math.min(west, value[0]);
      east = Math.max(east, value[0]);
      south = Math.min(south, value[1]);
      north = Math.max(north, value[1]);
      return;
    }
    value.forEach(walk);
  };
  for (const feature of data.features) {
    if (feature.geometry && "coordinates" in feature.geometry) walk(feature.geometry.coordinates);
  }
  return west <= east && south <= north ? [[west, south], [east, north]] : null;
}

function frame(instance: mapboxgl.Map, data: GeoJSON.FeatureCollection) {
  const bounds = boundsOf(data);
  if (bounds) instance.fitBounds(bounds, { padding: 24, duration: 0 });
}

export function ZonesCanvas({ data, picked, onPick }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const { dark } = useTheme();
  const shown = useRef<boolean | null>(null);
  const state = useMapAttempt();
  const framed = useRef<GeoJSON.FeatureCollection | null>(null);
  const latest = useRef({ data, picked });
  latest.current = { data, picked };
  const report = useRef(onPick);
  report.current = onPick;

  useEffect(() => {
    if (!holder.current || map.current) return;
    const host = holder.current;
    const instance = state.open(() => new gl.Map({ container: host, style: panelStyle(host, dark), center: [2.6, 28.0], zoom: 3.6, attributionControl: false, transformRequest: openTransformRequest, }));
    if (!instance) return;
    shown.current = dark;
    foldedAttribution(instance, gl.AttributionControl);
    map.current = instance;
    const draw = () => {
      if (latest.current.data) paint(instance, latest.current.data, latest.current.picked, host);
    };
    instance.on("load", () => {
      draw();
      if (latest.current.data) {
        frame(instance, latest.current.data);
        framed.current = latest.current.data;
      }
    });
    instance.on("style.load", () => {
      draw();
    });
    instance.on("click", FILL, (event) => {
      const id = event.features?.[0]?.properties?.id;
      if (typeof id === "string") report.current(id);
    });
    instance.on("mouseenter", FILL, () => (instance.getCanvas().style.cursor = "pointer"));
    instance.on("mouseleave", FILL, () => (instance.getCanvas().style.cursor = ""));
    return () => {
      instance.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.attempt]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !holder.current || shown.current === dark) return;
    shown.current = dark;
    instance.setStyle(panelStyle(holder.current, dark), { diff: false } as Parameters<mapboxgl.Map["setStyle"]>[1]);
  }, [dark]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !data || !instance.isStyleLoaded()) return;
    paint(instance, data, picked, holder.current);
    if (framed.current !== data) {
      frame(instance, data);
      framed.current = data;
    }
  }, [data, picked]);

  return (
    <MapShell className="h-[420px] w-full overflow-hidden rounded-16 border border-line" state={state}>
      <div ref={holder} className="ad-map" role="img" aria-label="خريطةُ مناطق التسعير" />
    </MapShell>
  );
}
