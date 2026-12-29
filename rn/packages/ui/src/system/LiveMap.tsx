// **الخريطةُ الحيّة** — بطاقةُ الرئيسيّة وما بعدها: نمطُنا المنقول (`buildOpenStyle`)، وسيّاراتٌ **من الخادم** بفئتها واتّجاهها،
// ونقطةُ «أنت هنا». قِيست المكتبةُ على S21 في التجربة الثانية (docs/rn/PLAN.md §٨): الأسماءُ العربيّة سليمة والسيّاراتُ بعرض حارة.
//
// **داخل بطاقةٍ مدوَّرة** تُرسم على `TextureView` — السطحُ الافتراضيّ لا يُقصّ بالزوايا ولا يتبع التمرير.
// **والأسماءُ المقطوعة** (إصلاحُ ج الخامس): حافّةٌ ناعمةٌ بلون الأرض، فما يبلغ طرفَ البطاقة يذوب ولا يُبتر.

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Camera, GeoJSONSource, Images, Layer, Map, type MapProps, Marker } from '@maplibre/maplibre-react-native';
import { type MapColors, canvasMapColors, fonts } from '@taxo/core';

import { CAR_TOP_IMAGES, type CarKey } from './cars';
import { useUi } from './theme';

export interface MapCar {
  id: string;
  lat: number;
  lng: number;
  /** درجاتٌ من الشمال — و`null` حين لا يعرفه الخادم */
  heading: number | null;
  car: CarKey;
}

export type MapStatus = 'loading' | 'ready' | 'failed';

/** ما فوق الخريطة من الخادم (`map-overlay.ts` في كلِّ تطبيق) — وكلُّ فارغٍ لا يُرسم */
export interface MapOverlay {
  /** عنوانُ مربّعات الأماكن المفتوحة — و`null` بلا أماكن */
  placesTiles: string | null;
  reports: readonly { id: string; lat: number; lng: number; label: string }[];
  traffic: GeoJSON.FeatureCollection | null;
  /** **خريطةُ الطلب** عند الكابتن — مراكزُ خلايا بمستوىً لا عدد (`/drivers/me/heatmap`)، والوزنُ 0…1 */
  heat?: readonly { lat: number; lng: number; weight: number }[] | null;
}

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
/** ألوانُ الازدحام في التطبيق الحاليّ (`lib/open-layers.ts`) */
const TRAFFIC = { free: '#2fa365', slow: '#f08c1a', heavy: '#d6343a' };

/** **أسماءُ الأماكن تُضاف إلى النمط نفسِه** (لا مصدراً فوقه): تحت الطريق والسيّارات دائماً، وبخطّ النمط وأرقامه */
function withPlaces(style: Record<string, unknown>, tiles: string, colors: MapColors): Record<string, unknown> {
  const sources = style.sources as Record<string, unknown>;
  const layers = style.layers as Record<string, unknown>[];
  return {
    ...style,
    sources: { ...sources, 'taxo-open': { type: 'vector', tiles: [tiles], minzoom: 11, maxzoom: 16, attribution: '© OpenStreetMap contributors · Overture Maps Foundation' } },
    layers: [
      ...layers,
      {
        id: 'taxo-open-places',
        type: 'symbol',
        source: 'taxo-open',
        'source-layer': 'places',
        minzoom: 13,
        // «مكان» بلا نوعٍ لا يظهر إلا قريباً جدّاً — لا يزاحم ما له نوع
        filter: ['any', ['>=', ['zoom'], 16.5], ['!=', ['get', 'c'], 'place']],
        layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10.5, 17, 12.5], 'text-max-width': 8, 'symbol-sort-key': ['-', 0, ['get', 'r']] },
        paint: { 'text-color': colors.label, 'text-halo-color': colors.halo, 'text-halo-width': 1.4 },
      },
    ],
  };
}

interface LiveMapProps {
  /** `buildOpenStyle` المنقول — يمرّره التطبيق (المنقولُ يخصّ كلَّ تطبيق) */
  buildStyle: (colors: MapColors, labels: boolean) => Record<string, unknown>;
  /** [خطُّ الطول، خطُّ العرض] */
  center: [number, number];
  zoom?: number;
  cars: readonly MapCar[];
  /** موضعُ المستخدم — يُرسم نقطةً برتقاليّةً بحلقة */
  me?: [number, number] | null;
  /** **سيّارةُ الكابتن نفسِه** بدل النقطة (رئيسيّتُه في اللوحة): تُرسم عند `me` باتّجاهها */
  meCar?: { car: CarKey; heading: number | null } | null;
  /** حلقةٌ حول موضعه — «تستقبل الطلبات الآن» في اللوحة */
  pulse?: boolean;
  /** **خطُّ الطريق** من الخادم — نقاطٌ [خطُّ الطول، خطُّ العرض]؛ يُرسم بهالته وحافّته كاللوحة، والخريطةُ تؤطّره مع `me` والدبّوس */
  route?: readonly (readonly [number, number])[] | null;
  /** **دبّوسٌ باسمه** (موضعُ الراكب) — [خطُّ الطول، خطُّ العرض] */
  pin?: { at: readonly [number, number]; label: string } | null;
  /** الأماكنُ وبلاغاتُ الطريق والازدحام */
  overlay?: MapOverlay;
  /** بطاقةٌ تُرى ولا تُحرَّك (الرئيسيّة) — اللمسُ يذهب لما حولها */
  still?: boolean;
  /** خريطةٌ تملأ الشاشة (تحديدُ نقطة) — بلا الحافّة الناعمة التي تخصّ البطاقة */
  full?: boolean;
  /** وسطُ الخريطة بعد أن تقف — [خطُّ الطول، خطُّ العرض]، و`byUser` حين حرّكها إصبعُه لا الشيفرة */
  onCenter?: (center: [number, number], byUser: boolean) => void;
  onStatus?: (status: MapStatus) => void;
  testID?: string;
}

const FADE_STEPS = 8;
const FADE_SIZE = 22;

/** حافّةٌ ناعمةٌ بلون الأرض على الأطراف الأربعة — شرائحُ متدرّجةُ الشفافيّة، بلا مكتبة */
function EdgeFade({ color }: { color: string }) {
  const step = FADE_SIZE / FADE_STEPS;
  const strips = [];
  for (let i = 0; i < FADE_STEPS; i += 1) {
    const opacity = (1 - i / FADE_STEPS) ** 1.4;
    const at = i * step;
    const base = { position: 'absolute', backgroundColor: color, opacity } as const;
    strips.push(
      <View key={`t${i}`} style={[base, { top: at, left: 0, right: 0, height: step }]} />,
      <View key={`b${i}`} style={[base, { bottom: at, left: 0, right: 0, height: step }]} />,
      <View key={`l${i}`} style={[base, { left: at, top: 0, bottom: 0, width: step }]} />,
      <View key={`r${i}`} style={[base, { right: at, top: 0, bottom: 0, width: step }]} />,
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {strips}
    </View>
  );
}

/** حدودُ ما يجب أن يُرى معاً (الطريق، الدبّوس، موضعُه) — و`null` حين لا يكفي لتأطير */
function boundsOf(points: readonly (readonly [number, number])[]): [number, number, number, number] | null {
  if (points.length < 2) return null;
  let west = points[0][0];
  let east = points[0][0];
  let south = points[0][1];
  let north = points[0][1];
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  // نقطتان متطابقتان تقريباً لا تؤطَّران — تكبيرٌ إلى ما لا يُرى
  if (east - west < 0.0004 && north - south < 0.0004) return null;
  return [west, south, east, north];
}

export function LiveMap({
  buildStyle,
  center,
  zoom = 14.6,
  cars,
  me,
  meCar,
  pulse,
  route,
  pin,
  overlay,
  still,
  full,
  onCenter,
  onStatus,
  testID,
}: LiveMapProps) {
  const ui = useUi();
  const colors = canvasMapColors(ui.scheme);
  const [status, setStatus] = useState<MapStatus>('loading');
  const placesTiles = overlay?.placesTiles ?? null;
  const mapStyle = useMemo(() => {
    const base = buildStyle(colors, true);
    return (placesTiles ? withPlaces(base, placesTiles, colors) : base) as unknown as MapProps['mapStyle'];
  }, [buildStyle, colors, placesTiles]);
  const reports = overlay?.reports;
  const heat = overlay?.heat;
  const heatShape = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: (heat ?? []).map((cell) => ({ type: 'Feature', properties: { w: cell.weight }, geometry: { type: 'Point', coordinates: [cell.lng, cell.lat] } })) }),
    [heat],
  );
  const reportShapes = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: (reports ?? []).map((spot) => ({ type: 'Feature', id: spot.id, properties: { label: spot.label }, geometry: { type: 'Point', coordinates: [spot.lng, spot.lat] } })),
    }),
    [reports],
  );

  const report = (next: MapStatus) => {
    setStatus(next);
    onStatus?.(next);
  };

  const carShapes = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: cars.map((car) => ({
        type: 'Feature',
        id: car.id,
        properties: { icon: car.car, bearing: car.heading ?? 0 },
        geometry: { type: 'Point', coordinates: [car.lng, car.lat] },
      })),
    }),
    [cars],
  );

  const meShape = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: me ? [{ type: 'Feature', id: 'me', properties: {}, geometry: { type: 'Point', coordinates: me } }] : [],
    }),
    [me],
  );

  const ownCar = meCar?.car ?? null;
  const ownHeading = meCar?.heading ?? 0;
  const ownShape = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features:
        me && ownCar !== null
          ? [{ type: 'Feature', id: 'own', properties: { icon: ownCar, bearing: ownHeading }, geometry: { type: 'Point', coordinates: me } }]
          : [],
    }),
    [me, ownCar, ownHeading],
  );

  const routeShape = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features:
        route && route.length >= 2
          ? [{ type: 'Feature', id: 'route', properties: {}, geometry: { type: 'LineString', coordinates: route.map(([lng, lat]) => [lng, lat]) } }]
          : [],
    }),
    [route],
  );

  const pinLng = pin?.at[0];
  const pinLat = pin?.at[1];
  const pinLabel = pin?.label;
  const pinShape = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features:
        pinLng !== undefined && pinLat !== undefined
          ? [{ type: 'Feature', id: 'pin', properties: { label: pinLabel ?? '' }, geometry: { type: 'Point', coordinates: [pinLng, pinLat] } }]
          : [],
    }),
    [pinLng, pinLat, pinLabel],
  );

  // ما يؤطَّر: الطريقُ والدبّوسُ وموضعُه معاً — وبغيرها الوسطُ والتكبيرُ كما هما
  const frame = useMemo(() => {
    const points: (readonly [number, number])[] = [];
    if (route) points.push(...route);
    if (pinLng !== undefined && pinLat !== undefined) points.push([pinLng, pinLat]);
    if (points.length > 0 && me) points.push(me);
    return boundsOf(points);
  }, [route, pinLng, pinLat, me]);
  // في الداكن يصير الدبّوسُ أبيض ليُقرأ فوق الخريطة (`.k1.dark .pinb .lb`)
  const pinInk = ui.scheme === 'dark' ? '#FFFFFF' : '#14161A';
  const pinText = ui.scheme === 'dark' ? '#14161A' : '#FFFFFF';

  return (
    <View style={[styles.root, { backgroundColor: colors.land }]} testID={testID} pointerEvents={still ? 'none' : 'auto'}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        androidView="texture"
        compass={false}
        logo={false}
        attribution={false}
        dragPan={still !== true}
        touchZoom={still !== true}
        doubleTapZoom={still !== true}
        touchRotate={false}
        touchPitch={false}
        onDidFinishRenderingMapFully={() => report('ready')}
        onDidFailLoadingMap={() => report('failed')}
        onRegionDidChange={
          onCenter
            ? (event) => {
                const { center: at, userInteraction } = event.nativeEvent;
                onCenter([at[0], at[1]], userInteraction);
              }
            : undefined
        }
      >
        {frame ? (
          <Camera bounds={frame} padding={{ top: 54, right: 44, bottom: 44, left: 44 }} duration={850} easing="ease" />
        ) : (
          <Camera center={center} zoom={zoom} duration={600} easing="ease" />
        )}
        <Images images={{ ...CAR_TOP_IMAGES }} />
        {/* **حرارةُ الطلب تحت كلِّ شيء** — بألوان `lib/heat-layer.ts` وقيمِها */}
        <GeoJSONSource id="taxo-heat" data={heatShape}>
          <Layer
            type="heatmap"
            id="taxo-heat-layer"
            paint={{
              'heatmap-weight': ['get', 'w'],
              'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 9, 0.7, 14, 1.4],
              'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 9, 18, 13, 42, 16, 80],
              'heatmap-opacity': 0.75,
              'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255, 140, 50, 0)', 0.3, 'rgba(255, 170, 60, 0.45)', 0.6, 'rgba(255, 110, 40, 0.7)', 1, 'rgba(215, 40, 20, 0.9)'],
            }}
          />
        </GeoJSONSource>
        {/* **الازدحامُ تحت الطريق، والبلاغاتُ نقطةٌ وكلمة** — المصدران حاضران دائماً وإن فرغا (ترتيبُ الطبقات لا يتبدّل، كما في `taxo-me`) */}
        <GeoJSONSource id="taxo-traffic" data={overlay?.traffic ?? EMPTY}>
          <Layer
            type="line"
            id="taxo-traffic-line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': ['match', ['get', 'l'], 'heavy', TRAFFIC.heavy, 'slow', TRAFFIC.slow, TRAFFIC.free],
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 16, 5],
              'line-opacity': 0.85,
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="taxo-reports" data={reportShapes}>
          <Layer type="circle" id="taxo-reports-dot" paint={{ 'circle-radius': 6, 'circle-color': '#D6343A', 'circle-stroke-width': 2, 'circle-stroke-color': '#FFFFFF' }} />
          <Layer
            type="symbol"
            id="taxo-reports-label"
            layout={{ 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true }}
            paint={{ 'text-color': colors.label, 'text-halo-color': colors.halo, 'text-halo-width': 1.5 }}
          />
        </GeoJSONSource>
        {/* خطُّ الطريق بطبقاته الثلاث في اللوحة (`.rl`): هالةٌ برتقاليّة، حافّةٌ بلون الأرض، ثمّ الخطّ */}
        <GeoJSONSource id="taxo-route" data={routeShape}>
          <Layer
            type="line"
            id="taxo-route-glow"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': ui.c.brand, 'line-opacity': 0.2, 'line-width': 13 }}
          />
          <Layer
            type="line"
            id="taxo-route-case"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': colors.land, 'line-width': 7.5 }}
          />
          <Layer
            type="line"
            id="taxo-route-line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': ui.c.brand, 'line-width': 4.2 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="taxo-me" data={meShape}>
          {/* **الطبقاتُ الثلاثُ حاضرةٌ دائماً وتُخفى بـ`visibility`** — قِيس على S21 (2075): طبقةٌ تظهر بشرطٍ تزيح أخواتِها
              موضعاً، فتقرأ المكتبةُ «تغيّر معرّفُ الطبقة» وتُسقط التطبيقَ كلَّه (`id cannot be changed`) لحظةَ صار الكابتنُ متّصلاً */}
          <Layer
            type="circle"
            id="taxo-me-pulse"
            layout={{ visibility: pulse ? 'visible' : 'none' }}
            paint={{ 'circle-radius': 38, 'circle-color': ui.c.accent, 'circle-opacity': 0.08, 'circle-stroke-width': 1.6, 'circle-stroke-color': ui.c.accent, 'circle-stroke-opacity': 0.55 }}
          />
          <Layer type="circle" id="taxo-me-halo" paint={{ 'circle-radius': 16, 'circle-color': ui.c.accent, 'circle-opacity': 0.2 }} />
          <Layer
            type="circle"
            id="taxo-me-dot"
            layout={{ visibility: ownCar === null ? 'visible' : 'none' }}
            paint={{ 'circle-radius': 6.5, 'circle-color': ui.c.accent, 'circle-stroke-width': 3, 'circle-stroke-color': '#FFFFFF' }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="taxo-pin" data={pinShape}>
          <Layer
            type="circle"
            id="taxo-pin-dot"
            paint={{ 'circle-radius': 6, 'circle-color': ui.c.brand, 'circle-stroke-width': 2.5, 'circle-stroke-color': '#FFFFFF' }}
          />
        </GeoJSONSource>
        {/* **اسمُ الدبّوس كبسولةٌ بساقٍ كاللوحة (`.pinb .lb`)** — عنصرُ واجهةٍ مثبَّتٌ عند النقطة لا نصٌّ بهالة: قِيس على S21 (2076)
            أنّ هالةَ النصّ تُرسم حول كلِّ حرفٍ عربيٍّ وحدَه فتخرج مربّعاتٍ مقطّعة لا كبسولة */}
        {pinLng !== undefined && pinLat !== undefined && pinLabel ? (
          <Marker key="taxo-pin-tag" id="taxo-pin-tag" lngLat={[pinLng, pinLat]} anchor="bottom" offset={[0, -7]}>
            <View style={styles.pinTag} pointerEvents="none">
              <View style={[styles.pinPill, { backgroundColor: pinInk }]}>
                <Text numberOfLines={1} style={[styles.pinText, { color: pinText }]}>
                  {pinLabel}
                </Text>
              </View>
              <View style={[styles.pinStem, { backgroundColor: pinInk }]} />
            </View>
          </Marker>
        ) : null}
        <GeoJSONSource id="taxo-own" data={ownShape}>
          <Layer
            type="symbol"
            id="taxo-own-layer"
            layout={{
              'icon-image': ['get', 'icon'],
              'icon-rotate': ['get', 'bearing'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              // سيّارتُه أكبرُ قليلاً من سيّارات غيره (`.mecar` 24 مقابل `.mv` 17 في اللوحة)
              'icon-size': 0.3,
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="taxo-cars" data={carShapes}>
          <Layer
            type="symbol"
            id="taxo-cars-layer"
            layout={{
              'icon-image': ['get', 'icon'],
              'icon-rotate': ['get', 'bearing'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              // قِيس على S21 (2060): 0.22 سيّارةٌ بعرض حارة — قدرُها في التطبيق الحاليّ
              'icon-size': 0.22,
            }}
          />
        </GeoJSONSource>
      </Map>
      {full ? null : <EdgeFade color={colors.land} />}
      {/* ما دامت تُحمَّل: لونُ الأرض، لا فراغٌ أبيض */}
      {status === 'loading' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.land }]} pointerEvents="none" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  // `.pinb .lb{padding:5px 11px;border-radius:13px 13px 13px 4px;font:700 12.5px}` وساقُه `.pinb i{width:2px;height:12px}`
  pinTag: { alignItems: 'center' },
  pinPill: { height: 27, paddingHorizontal: 11, borderRadius: 13, justifyContent: 'center', maxWidth: 160, elevation: 4 },
  pinText: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 18 },
  pinStem: { width: 2, height: 11 },
});
