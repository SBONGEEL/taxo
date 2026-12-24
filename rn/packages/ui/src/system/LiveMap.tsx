// **الخريطةُ الحيّة** — بطاقةُ الرئيسيّة وما بعدها: نمطُنا المنقول (`buildOpenStyle`)، وسيّاراتٌ **من الخادم** بفئتها واتّجاهها،
// ونقطةُ «أنت هنا». قِيست المكتبةُ على S21 في التجربة الثانية (docs/rn/PLAN.md §٨): الأسماءُ العربيّة سليمة والسيّاراتُ بعرض حارة.
//
// **داخل بطاقةٍ مدوَّرة** تُرسم على `TextureView` — السطحُ الافتراضيّ لا يُقصّ بالزوايا ولا يتبع التمرير.
// **والأسماءُ المقطوعة** (إصلاحُ ج الخامس): حافّةٌ ناعمةٌ بلون الأرض، فما يبلغ طرفَ البطاقة يذوب ولا يُبتر.

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Camera, GeoJSONSource, Images, Layer, Map, type MapProps } from '@maplibre/maplibre-react-native';
import { type MapColors, canvasMapColors } from '@taxo/core';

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

interface LiveMapProps {
  /** `buildOpenStyle` المنقول — يمرّره التطبيق (المنقولُ يخصّ كلَّ تطبيق) */
  buildStyle: (colors: MapColors, labels: boolean) => Record<string, unknown>;
  /** [خطُّ الطول، خطُّ العرض] */
  center: [number, number];
  zoom?: number;
  cars: readonly MapCar[];
  /** موضعُ المستخدم — يُرسم نقطةً برتقاليّةً بحلقة */
  me?: [number, number] | null;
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

export function LiveMap({ buildStyle, center, zoom = 14.6, cars, me, still, full, onCenter, onStatus, testID }: LiveMapProps) {
  const ui = useUi();
  const colors = canvasMapColors(ui.scheme);
  const [status, setStatus] = useState<MapStatus>('loading');
  const mapStyle = useMemo(() => buildStyle(colors, true) as unknown as MapProps['mapStyle'], [buildStyle, colors]);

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
        <Camera center={center} zoom={zoom} duration={600} easing="ease" />
        <Images images={{ ...CAR_TOP_IMAGES }} />
        <GeoJSONSource id="taxo-me" data={meShape}>
          <Layer type="circle" id="taxo-me-halo" paint={{ 'circle-radius': 16, 'circle-color': ui.c.accent, 'circle-opacity': 0.2 }} />
          <Layer
            type="circle"
            id="taxo-me-dot"
            paint={{ 'circle-radius': 6.5, 'circle-color': ui.c.accent, 'circle-stroke-width': 3, 'circle-stroke-color': '#FFFFFF' }}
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
});
