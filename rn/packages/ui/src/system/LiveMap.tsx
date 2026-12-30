// **الخريطةُ الحيّة** — بطاقةُ الرئيسيّة وما بعدها: نمطُنا المنقول (`buildOpenStyle`)، وسيّاراتٌ **من الخادم** بفئتها واتّجاهها،
// ونقطةُ «أنت هنا». قِيست المكتبةُ على S21 في التجربة الثانية (docs/rn/PLAN.md §٨): الأسماءُ العربيّة سليمة والسيّاراتُ بعرض حارة.
//
// **داخل بطاقةٍ مدوَّرة** تُرسم على `TextureView` — السطحُ الافتراضيّ لا يُقصّ بالزوايا ولا يتبع التمرير.
// **والأسماءُ المقطوعة** (إصلاحُ ج الخامس): حافّةٌ ناعمةٌ بلون الأرض، فما يبلغ طرفَ البطاقة يذوب ولا يُبتر.

import { useEffect, useMemo, useRef, useState } from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Camera, GeoJSONSource, Images, Layer, Map, type MapProps, type MapRef, Marker } from '@maplibre/maplibre-react-native';
import { type MapColors, canvasMapColors, fonts } from '@taxo/core';

import { useMovingCars } from './car-motion';
import { CAR_TOP_IMAGES, type CarKey } from './cars';
import { PIN_IMAGES } from './map-pins';
import { OPEN_PLACES, OWN_LAYERS, type OwnPlace, type TappedPlace, latinDigits, ownShape as placesShape, readTapped, withPlaces } from './map-places';
import { Press } from './primitives';
import { useUi } from './theme';

export interface MapCar {
  id: string;
  lat: number;
  lng: number;
  /** درجاتٌ من الشمال — و`null` حين لا يعرفه الخادم */
  heading: number | null;
  car: CarKey;
  /** نقاطُ دفعة الرحلة `[lat, lng, heading, ms_before_last]` — تُعاد على مسارها */
  path?: readonly (readonly [number, number, number | null, number])[];
}

export type MapStatus = 'loading' | 'ready' | 'failed';

/** ما فوق الخريطة من الخادم (`map-overlay.ts` في كلِّ تطبيق) — وكلُّ فارغٍ لا يُرسم */
export interface MapOverlay {
  /** عنوانُ مربّعات الأماكن المفتوحة — و`null` بلا أماكن */
  placesTiles: string | null;
  /** أتُكتب أسماءُ الخريطة؟ — مفتاحُ السوق `map_places_enabled`؛ ومطفأً خريطةٌ هادئةٌ بلا أسماء */
  labels: boolean;
  /** أماكنُ المالك من اللوحة — بدبّوس نوعها واسمها فوق أسماء الخريطة */
  own: readonly OwnPlace[];
  /** تصحيحُ المشرف لأسماء الأماكن المفتوحة: مفتاحُ المكان ⇐ اسمُه العربيّ */
  fixes: Readonly<Record<string, string>>;
  /** تعبيرُ اسم المكان المفتوح، والقاعدةُ نفسُها نصّاً (`lib/arabic-name.ts` المنقول) — «العربيُّ وحدَه من المزدوج» */
  placeName: unknown;
  cleanName: (name: string) => string;
  reports: readonly { id: string; kind: string; lat: number; lng: number; label: string }[];
  traffic: GeoJSON.FeatureCollection | null;
  /** **خريطةُ الطلب** عند الكابتن — مراكزُ خلايا بمستوىً لا عدد (`/drivers/me/heatmap`)، والوزنُ 0…1 */
  heat?: readonly { lat: number; lng: number; weight: number }[] | null;
}

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
/** ألوانُ الازدحام في التطبيق الحاليّ (`lib/open-layers.ts`) */
const TRAFFIC = { free: '#2fa365', slow: '#f08c1a', heavy: '#d6343a' };

/** مقاسُ السيّارة مع التقريب (`carZoomScale` في `taxo2/mapCars.ts`) — ينعم مع كلِّ درجة، ومحصورٌ فلا تصير نقطةً ولا تغطّي الشارع */
const carSize = (at16: number): ['interpolate', ['exponential', number], ['zoom'], number, number, number, number] => ['interpolate', ['exponential', 1.2746], ['zoom'], 13.54, 0.55 * at16, 17.24, 1.35 * at16];
/** نصفُ ما يُسأل حول الإصبع — الدبّوسُ صغيرٌ والإصبعُ أعرض */
const TAP_PX = 14;
const CREDIT_MS = 6_000;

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
  /** **منطقةٌ تُعرض كاملةً** (مدينةُ الكابتن في «طلبات اليوم») — [غرب، جنوب، شرق، شمال]؛ تُؤطَّر مرّةً ثمّ يحرّكها كما يشاء */
  area?: [number, number, number, number] | null;
  /** الأماكنُ وبلاغاتُ الطريق والازدحام */
  overlay?: MapOverlay;
  /** بطاقةٌ تُرى ولا تُحرَّك (الرئيسيّة) — اللمسُ يذهب لما حولها */
  still?: boolean;
  /** خريطةٌ تملأ الشاشة (تحديدُ نقطة) — بلا الحافّة الناعمة التي تخصّ البطاقة */
  full?: boolean;
  /** وسطُ الخريطة بعد أن تقف — [خطُّ الطول، خطُّ العرض]، و`byUser` حين حرّكها إصبعُه لا الشيفرة */
  onCenter?: (center: [number, number], byUser: boolean) => void;
  onStatus?: (status: MapStatus) => void;
  /** **لُمس مكانٌ على الخريطة** — اسمُه ونوعُه وموضعُه */
  onPlace?: (place: TappedPlace) => void;
  /** أين تقف نسبةُ مصادر الخريطة (شرطُ رخصتها) حين يغطّي شيءٌ زاويتَها */
  creditAt?: StyleProp<ViewStyle>;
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

/** **نسبةُ مصادر الخريطة** — مطويّةٌ في ⓘ وتُفتح بلمسة كما في التطبيق القديم؛ والبطاقةُ التي لا تُلمس تحملها مكتوبة. وكاملةً في «حول التطبيق» */
function Credit({ still, at }: { still: boolean; at?: StyleProp<ViewStyle> }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => setOpen(false), CREDIT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  const ink = ui.scheme === 'dark' ? 'rgba(255,255,255,0.72)' : 'rgba(20,22,26,0.66)';
  if (still) {
    return (
      <Text pointerEvents="none" maxFontSizeMultiplier={1} style={[styles.credit, styles.creditText, { color: ink }, at]}>
        © OpenStreetMap
      </Text>
    );
  }
  return (
    <Press testID="map-credit" onPress={() => setOpen((value) => !value)} label={ui.pick('مصادر الخريطة', 'Sources de la carte')} outerStyle={[styles.credit, at]} style={[styles.creditBox, { backgroundColor: ui.c.glass }]}>
      <Text maxFontSizeMultiplier={1} style={[styles.creditText, { color: ink }]}>
        {open ? '© OpenStreetMap · OpenMapTiles · OpenFreeMap · Overture Maps' : 'ⓘ'}
      </Text>
    </Press>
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
  area = null, overlay,
  still,
  full,
  onCenter,
  onStatus,
  onPlace,
  creditAt,
  testID,
}: LiveMapProps) {
  latinDigits();
  const ui = useUi();
  const colors = canvasMapColors(ui.scheme);
  const [status, setStatus] = useState<MapStatus>('loading');
  const placesTiles = overlay?.placesTiles ?? null;
  const labels = overlay?.labels ?? true;
  const fixes = overlay?.fixes;
  const placeName = overlay?.placeName;
  const mapStyle = useMemo(() => {
    const base = buildStyle(colors, labels);
    return (placesTiles ? withPlaces(base, placesTiles, colors, placeName, fixes ?? {}) : base) as unknown as MapProps['mapStyle'];
  }, [buildStyle, colors, labels, placesTiles, placeName, fixes]);
  const images = useMemo(() => ({ ...CAR_TOP_IMAGES, ...PIN_IMAGES[ui.scheme] }), [ui.scheme]);
  const own = overlay?.own;
  const placesData = useMemo(() => placesShape(labels ? (own ?? []) : []), [labels, own]);
  const map = useRef<MapRef>(null);
  const tapped = async (x: number, y: number) => {
    if (!onPlace) return;
    const box: [[number, number], [number, number]] = [[x - TAP_PX, y - TAP_PX], [x + TAP_PX, y + TAP_PX]];
    // أماكنُ المالك أوّلاً — هي فوق غيرها على الخريطة
    for (const layers of [OWN_LAYERS, placesTiles ? [OPEN_PLACES] : []]) {
      if (layers.length === 0) continue;
      const hits = await map.current?.queryRenderedFeatures(box, { layers }).catch(() => []);
      const place = readTapped(hits?.[0], fixes ?? {}, overlay?.cleanName ?? ((name) => name), ui.pick);
      if (place) {
        onPlace(place);
        return;
      }
    }
  };
  const reports = overlay?.reports;
  const heat = overlay?.heat;
  const heatShape = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: (heat ?? []).map((cell) => ({ type: 'Feature', properties: { w: cell.weight }, geometry: { type: 'Point', coordinates: [cell.lng, cell.lat] } })) }),
    [heat],
  );
  const reportShapes = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: (reports ?? []).map((spot) => ({ type: 'Feature', id: spot.id, properties: { label: spot.label, kind: spot.kind }, geometry: { type: 'Point', coordinates: [spot.lng, spot.lat] } })),
    }),
    [reports],
  );

  const report = (next: MapStatus) => {
    setStatus(next);
    onStatus?.(next);
  };

  const moving = useMovingCars(cars);
  const carShapes = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: moving.map((car) => ({
        type: 'Feature',
        id: car.id,
        properties: { icon: car.car, bearing: car.heading ?? 0 },
        geometry: { type: 'Point', coordinates: [car.lng, car.lat] },
      })),
    }),
    [moving],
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
        ref={map}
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
        onPress={
          onPlace
            ? (event) => {
                const [x, y] = event.nativeEvent.point;
                void tapped(x, y);
              }
            : undefined
        }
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
        ) : area ? (
          <Camera bounds={area} duration={600} easing="ease" />
        ) : (
          <Camera center={center} zoom={zoom} duration={600} easing="ease" />
        )}
        <Images images={images} />
        {/* **«طلباتُ اليوم»** (أمرُ المالك ٣٠/١٢) — كلُّ طلبٍ يلوّن نحو ٣ كم حوله بمقاسٍ أرضيٍّ لا بمقاس الشاشة، والمساحاتُ تندمج: واحدٌ خفيف،
            وكثيرٌ أقوى. نصفُ القطر ٤٫٥ كم لأن لونَه يذوب قبل حافّته، ويقف عند التكبير ١٣ (ما بعده يملأ الشاشةَ أصلاً) */}
        <GeoJSONSource id="taxo-heat" data={heatShape}>
          <Layer
            type="heatmap"
            id="taxo-heat-layer"
            paint={{
              'heatmap-weight': ['get', 'w'],
              'heatmap-intensity': 1,
              'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 5, 2.2, 13, 555],
              'heatmap-opacity': 0.9,
              'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255, 190, 80, 0)', 0.008, 'rgba(255, 190, 80, 0)', 0.022, 'rgba(255, 190, 80, 0.3)', 0.14, 'rgba(255, 160, 50, 0.5)', 0.3, 'rgba(250, 110, 35, 0.62)', 0.6, 'rgba(228, 60, 25, 0.72)', 1, 'rgba(190, 20, 20, 0.8)'],
            }}
          />
        </GeoJSONSource>
        {/* **أماكنُ المالك فوق أسماء الخريطة وتحت الازدحام والطريق** — نقطةٌ من ١١، وأيقونةُ النوع من ١٤، والحيُّ والشارعُ اسمٌ بلا دبّوس */}
        <GeoJSONSource id="taxo-places" data={placesData}>
          <Layer
            type="circle"
            id="taxo-places-dot"
            minzoom={11}
            filter={['==', ['get', 'pin'], true]}
            paint={{ 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 16, 4.5], 'circle-color': ui.c.accentText, 'circle-stroke-color': colors.halo, 'circle-stroke-width': 1.5 }}
          />
          <Layer
            type="symbol"
            id="taxo-places-icon"
            minzoom={14}
            filter={['==', ['get', 'pin'], true]}
            layout={{ 'icon-image': ['concat', 'own-', ['get', 'category']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.75, 17, 1], 'icon-allow-overlap': true }}
          />
          <Layer
            type="symbol"
            id="taxo-places-label"
            minzoom={11}
            layout={{
              'text-field': ['get', 'name'],
              'text-font': ['Noto Sans Regular'],
              'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11, 16, 14],
              'text-anchor': 'top',
              'text-offset': ['case', ['==', ['get', 'pin'], true], ['literal', [0, 1.1]], ['literal', [0, 0]]],
              'text-max-width': 9,
            }}
            paint={{ 'text-color': ui.c.accentText, 'text-halo-color': colors.halo, 'text-halo-width': 1.6 }}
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
          <Layer type="symbol" id="taxo-reports-icon" layout={{ 'icon-image': ['concat', 'road-', ['get', 'kind']], 'icon-allow-overlap': true }} />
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
          {/* **الهالةُ تحت الأسماء** (أمرُ المالك ١٩/١١) — كانت تغطّي اسمَ المكان الذي يقف عنده */}
          <Layer type="circle" id="taxo-me-halo" beforeId="poi-label" paint={{ 'circle-radius': 16, 'circle-color': ui.c.accent, 'circle-opacity': 0.2 }} />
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
              'icon-size': carSize(0.42),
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
              // قِيس على S21 (2060): 0.22 عند تقريب البطاقة سيّارةٌ بعرض حارة — وهي 0.31 عند ١٦
              'icon-size': carSize(0.31),
            }}
          />
        </GeoJSONSource>
      </Map>
      {full ? null : <EdgeFade color={colors.land} />}
      <Credit still={still === true} at={creditAt} />
      {/* ما دامت تُحمَّل: لونُ الأرض، لا فراغٌ أبيض */}
      {status === 'loading' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.land }]} pointerEvents="none" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  credit: { position: 'absolute', left: 8, bottom: 5 },
  creditBox: { minHeight: 22, borderRadius: 11, paddingHorizontal: 7, justifyContent: 'center' },
  creditText: { fontFamily: fonts.regular, fontSize: 9, lineHeight: 13 },
  // `.pinb .lb{padding:5px 11px;border-radius:13px 13px 13px 4px;font:700 12.5px}` وساقُه `.pinb i{width:2px;height:12px}`
  pinTag: { alignItems: 'center' },
  pinPill: { height: 27, paddingHorizontal: 11, borderRadius: 13, justifyContent: 'center', maxWidth: 160, elevation: 4 },
  pinText: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 18 },
  pinStem: { width: 2, height: 11 },
});
