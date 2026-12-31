/** **خريطةُ رحلةٍ واحدة** (أمرُ المالك ٢٠٢٦-١٢-٣١) — في تفاصيل الرحلة وفي ملفّ الكابتن.
 *
 * - **خطّان لا خطٌّ واحد**: الطريقُ المقدَّر متقطّعاً (ولو لم يُسنَد كابتن)، والمسارُ الفعليُّ متّصلاً بلونٍ آخر، ومفتاحٌ يقول أيُّهما أيّ.
 * - **الانطلاقُ والوجهةُ باسميهما**، ومكانُ الكابتن لحظةَ القبول وبُعدُه إن كان مسجّلاً.
 * - **تفتح على الرحلة كاملةً مرّةً واحدة** — تحديثٌ كلَّ خمس ثوانٍ لا ينتزع التقريبَ من يد المشرف.
 * - و«ملء الشاشة» خريطةٌ ثانيةٌ فوق الصفحة: درجُ التفاصيل يحبس ما كان `fixed` داخله.
 *
 * **والعلاماتُ تنجو من `setStyle` والطبقاتُ لا تنجو** — فالخطّان يُعادان على `style.load`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { CaptainAtAccept, DriverLivePosition, RidePoint } from "@/api/types";
import { MapShell, useMapAttempt } from "@/components/MapShell";
import { useOverlay } from "@/components/ui/useOverlay";
import gl from "@/lib/gl";
import { foldedAttribution } from "@/lib/map-attribution";
import { openTransformRequest, panelStyle, tokenColour } from "@/lib/taxo-map";
import { useTheme } from "@/lib/theme";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

type Point = { lat: number; lng: number };

interface Props {
  pickup: Point;
  dropoff: Point;
  pickupName?: string | null;
  dropoffName?: string | null;
  /** الطريقُ المقدَّر `[[lng, lat]…]` — فارغٌ حتى يصل */
  planned?: number[][];
  /** ما سار فعلاً */
  route: RidePoint[];
  accepted?: CaptainAtAccept | null;
  /** `null` = لا بثّ الآن. **فلا دبّوسَ يُرسم**، ولا يُوضع عند الصفر. */
  position: DriverLivePosition | null;
}

const PLANNED = "ride-planned";
const DRIVEN = "ride-driven";

/** غلافُ العلامة **تملكه المكتبة** — والشكلُ في أبناءٍ داخله: كتابةُ `className` عليه تُسقط العلامةَ إلى تدفّق الصفحة وتختفي */
function pin(shape: string, name: string | null, label = ""): HTMLElement {
  const node = document.createElement("div");
  const face = document.createElement("span");
  face.className = shape;
  node.appendChild(face);
  if (name) {
    const text = document.createElement("span");
    text.className = `ad-map-name ${label}`;
    text.textContent = name;
    node.appendChild(text);
  }
  return node;
}

const short = (name: string | null | undefined) => (name ? name.split("،")[0].trim().slice(0, 34) : "");
const named = (what: string, name: string | null | undefined) => (short(name) ? `${what}: ${short(name)}` : what);

export function RouteCanvas(props: Props) {
  const [full, setFull] = useState(false);
  return (
    <div className="ad-route">
      <Canvas {...props} className="route" />
      <button type="button" className="ad-map-full-btn" onClick={() => setFull(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
        </svg>
        ملء الشاشة
      </button>
      <Legend {...props} />
      {full ? <Full {...props} onClose={() => setFull(false)} /> : null}
    </div>
  );
}

function Full({ onClose, ...props }: Props & { onClose: () => void }) {
  const shade = useOverlay(true, onClose);
  return createPortal(
    <div className="ad-route-full" role="dialog" aria-modal="true" aria-label="خريطة الرحلة" {...shade}>
      <Canvas {...props} className="full" />
      <button type="button" className="ad-map-full-btn" onClick={onClose} autoFocus>
        <Icon name="close" />
        إغلاق
      </button>
      <Legend {...props} />
    </div>,
    document.body,
  );
}

function Legend({ planned = [], route, accepted }: Props) {
  return (
    <ul className="ad-mini-reset ad-route-legend">
      {planned.length > 1 ? (
        <li>
          <i className="planned" /> الطريق المقدَّر
        </li>
      ) : null}
      {route.length > 1 ? (
        <li>
          <i className="driven" /> ما سارته السيارة فعلاً
        </li>
      ) : null}
      {accepted ? (
        <li>
          <i className="captain" /> الكابتن لحظة القبول
          {accepted.km !== null ? ` (${digits(accepted.km)} كم${accepted.minutes !== null ? `، ${digits(String(accepted.minutes))} دقيقة` : ""})` : ""}
        </li>
      ) : null}
    </ul>
  );
}

function Canvas({ pickup, dropoff, pickupName, dropoffName, planned = [], route, accepted = null, position, className }: Props & { className: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const live = useRef<mapboxgl.Marker | null>(null);
  const [ready, setReady] = useState(0);
  const touched = useRef(false);
  const state = useMapAttempt();
  const { dark } = useTheme();
  const shown = useRef<boolean | null>(null);
  const latest = useRef({ planned, route });
  latest.current = { planned, route };

  const paint = useCallback(() => {
    const instance = map.current;
    if (!instance || !instance.getStyle()) return;
    const host = holder.current;
    drawLine(instance, PLANNED, latest.current.planned, tokenColour(host, "--ad-map-planned"), true);
    drawLine(instance, DRIVEN, latest.current.route.map((point) => [point.lng, point.lat]), tokenColour(host, "--ad-map-driven"), false);
  }, []);

  useEffect(() => {
    const host = holder.current;
    if (!host) return;
    const instance = state.open(
      () =>
        new gl.Map({
          container: host,
          style: panelStyle(host, dark),
          center: [pickup.lng, pickup.lat],
          zoom: 12,
          attributionControl: false,
          dragRotate: false,
          transformRequest: openTransformRequest,
        }),
    );
    if (!instance) return;
    shown.current = dark;
    map.current = instance;
    touched.current = false;
    foldedAttribution(instance, gl.AttributionControl);
    instance.addControl(new gl.NavigationControl({ showCompass: false }), "bottom-left");
    instance.touchZoomRotate.disableRotation();
    for (const event of ["dragstart", "wheel", "touchstart", "mousedown"] as const) instance.on(event, () => (touched.current = true));
    instance.on("style.load", paint);
    setReady((value) => value + 1);
    return () => {
      instance.remove();
      map.current = null;
      live.current = null;
    };
    // المحاولةُ وحدَها تنشئ الخريطة — والسمةُ والمركزُ الأوّليّان يُقرآن مرّةً
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.attempt]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !holder.current || shown.current === dark) return;
    shown.current = dark;
    instance.setStyle(panelStyle(holder.current, dark), { diff: false } as Parameters<mapboxgl.Map["setStyle"]>[1]);
  }, [dark]);

  useEffect(paint, [paint, planned, route, ready]);

  // ── العلاماتُ بأسمائها: الانطلاقُ والوجهةُ ومكانُ الكابتن لحظةَ القبول
  const captainNote = accepted ? `الكابتن عند القبول${accepted.km !== null ? ` · ${digits(accepted.km)} كم` : ""}` : null;
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    // **الاسمُ في الجهة البعيدة عن الأخرى** — نقطتان متقاربتان لا يركب اسمُ إحداهما على الأخرى
    const north = pickup.lat >= dropoff.lat;
    // **ويمتدّ نحو الداخل** — نقطةٌ عند حافّة الإطار لا يُقصّ اسمُها
    const side = (lng: number) => (Math.abs(pickup.lng - dropoff.lng) < 1e-9 ? "" : lng <= (pickup.lng + dropoff.lng) / 2 ? "west" : "east");
    const made = [
      new gl.Marker({ element: pin("ad-map-pin pickup", named("الانطلاق", pickupName), `${north ? "up" : "down"} ${side(pickup.lng)}`) }).setLngLat([pickup.lng, pickup.lat]),
      new gl.Marker({ element: pin("ad-map-pin dropoff", named("الوجهة", dropoffName), `${north ? "down" : "up"} ${side(dropoff.lng)}`) }).setLngLat([dropoff.lng, dropoff.lat]),
      ...(accepted ? [new gl.Marker({ element: pin("ad-map-accept", captainNote, `up ${side(accepted.lng)}`) }).setLngLat([accepted.lng, accepted.lat])] : []),
    ];
    for (const marker of made) marker.addTo(instance);
    return () => made.forEach((marker) => marker.remove());
  }, [accepted, captainNote, dropoff.lat, dropoff.lng, dropoffName, pickup.lat, pickup.lng, pickupName, ready]);

  // ── الدبّوس الحيّ — **يُنقل ولا يُبنى**
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    live.current?.remove();
    live.current = null;
    if (position === null) return;
    live.current = new gl.Marker({ element: pin(position.stale ? "ad-map-live stale" : "ad-map-live", null) }).setLngLat([position.lng, position.lat]).addTo(instance);
    live.current.getElement().title = position.stale ? "بثُّه توقّف — آخرُ موضعٍ وصل" : "موقعُه الآن";
  }, [position, ready]);

  // ── المجال: الرحلةُ كاملةً — ويُعاد حين يصل الخطُّ المقدَّر ما لم يحرّكها المشرف
  const lines = planned.length + (route.length > 0 ? 1 : 0);
  useEffect(() => {
    const instance = map.current;
    if (!instance || touched.current) return;
    const bounds = new gl.LngLatBounds();
    bounds.extend([pickup.lng, pickup.lat]);
    bounds.extend([dropoff.lng, dropoff.lat]);
    for (const [lng, lat] of latest.current.planned) bounds.extend([lng, lat]);
    for (const point of latest.current.route) bounds.extend([point.lng, point.lat]);
    if (accepted) bounds.extend([accepted.lng, accepted.lat]);
    if (position) bounds.extend([position.lng, position.lat]);
    instance.fitBounds(bounds, { padding: { top: 60, bottom: 56, left: 64, right: 48 }, maxZoom: 15.5, duration: 0 });
    // الموضعُ الحيُّ لا يعيد الضبط
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accepted, dropoff.lat, dropoff.lng, lines, pickup.lat, pickup.lng, ready]);

  return (
    <MapShell className={className} state={state}>
      <div ref={holder} className="ad-map" />
    </MapShell>
  );
}

function drawLine(instance: mapboxgl.Map, id: string, points: number[][], color: string, dashed: boolean) {
  const data: GeoJSON.Feature<GeoJSON.LineString> = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points.length > 1 ? points : [] } };
  const source = instance.getSource(id) as mapboxgl.GeoJSONSource | undefined;
  if (source) {
    source.setData(data);
    return;
  }
  instance.addSource(id, { type: "geojson", data });
  instance.addLayer({
    id,
    type: "line",
    source: id,
    layout: { "line-cap": dashed ? "butt" : "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": dashed ? 5 : 4, ...(dashed ? { "line-dasharray": [2, 1] } : {}) },
  });
}
