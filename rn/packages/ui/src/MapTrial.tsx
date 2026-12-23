// **تجربةُ الخريطة — الثانيةُ من الثلاث** (docs/rn/PLAN.md §٦-ب): أترسم المكتبةُ الأصليّةُ خريطتَنا كما هي في التطبيق الحاليّ؟
//
// ما يُقاس على الهاتف: **الأسماءُ بالعربيّة** (متّصلةَ الحروف، يميناً ليسار) بالنمط المنقول حرفاً (`buildOpenStyle`) وبألوان الهويّة
// نهاراً وليلاً · **سيّاراتٌ تتحرّك** وتدور مع اتّجاهها دون أن تثقل الهاتف (عدّادُ التحديث يُقرأ من الشاشة) · **حافّةُ الأسماء**:
// اسمٌ يقطعه طرفُ الشاشة يذوب في حافّةٍ ناعمةٍ بلون الأرض بدل أن يُبتر (يُشعل ويُطفأ هنا ليُقارَن بالعين).
//
// **ليست تصميماً**: شاشةُ قياسٍ تُفتح من لوحة الأساس. السيّاراتُ هنا **وهميّةٌ على مساراتٍ دائريّة** — لا بياناتِ خادم.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { Camera, GeoJSONSource, Images, Layer, Map, type MapProps } from '@maplibre/maplibre-react-native';
import { type Direction, type MapColors, mapColors, palette } from '@taxo/core';

interface City {
  id: string;
  ar: string;
  fr: string;
  center: [number, number];
}

// وسطُ عاصمة كلِّ سوق — تُقرأ الأسماءُ في الثلاث
const CITIES: readonly City[] = [
  { id: 'amman', ar: 'عمّان', fr: 'Amman', center: [35.9106, 31.9539] },
  { id: 'algiers', ar: 'الجزائر', fr: 'Alger', center: [3.0588, 36.7538] },
  { id: 'tripoli', ar: 'طرابلس', fr: 'Tripoli', center: [13.1913, 32.8872] },
];

const CAR_COUNT = 8;
const TICK_MS = 100;
const ZOOM = 15.2;

interface Props {
  /** `buildOpenStyle` المنقول — يمرّره التطبيق (المنقولُ يخصّ كلَّ تطبيق) */
  buildStyle: (colors: MapColors, labels: boolean) => Record<string, unknown>;
  direction: Direction;
  onClose: () => void;
}

/** ثماني سيّاراتٍ على مساراتٍ بيضاويّةٍ حول الوسط — موضعُها واتّجاهُها من الزمن وحدَه. */
function carsAt(center: [number, number], seconds: number): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    const rx = 0.0016 + i * 0.00055;
    const ry = 0.0011 + i * 0.00045;
    const way = i % 2 === 0 ? 1 : -1;
    const theta = way * seconds * (0.22 - i * 0.012) + i * 0.9;
    const east = -rx * Math.sin(theta) * way;
    const north = ry * Math.cos(theta) * way;
    features.push({
      type: 'Feature',
      id: i,
      properties: {
        icon: i % 3 === 0 ? 'taxi' : 'car',
        bearing: (Math.atan2(east, north) * 180) / Math.PI,
      },
      geometry: {
        type: 'Point',
        coordinates: [center[0] + rx * Math.cos(theta), center[1] + ry * Math.sin(theta)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

// قِيس على S21 (2058): ثلاثون نقطةً بستّ درجاتٍ لا تكاد تُرى ليلاً — فوُسّعت ونُعّمت
const FADE_STEPS = 10;
const FADE_SIZE = 40;

/** حافّةٌ ناعمةٌ بلون الأرض على الأطراف الأربعة — شرائحُ متدرّجةُ الشفافيّة، بلا مكتبة. */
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

export function MapTrial({ buildStyle, direction, onClose }: Props) {
  const system = useColorScheme();
  // **النهارُ والليلُ من زرٍّ هنا** — ليُقرأ المظهران على الهاتف دون تغيير إعداد صاحبه
  const [night, setNight] = useState(system === 'dark');
  const scheme = night ? 'dark' : 'light';
  const p = palette(scheme);
  const colors = mapColors(scheme);
  const fr = direction === 'ltr';
  const pick = (ar: string, french: string) => (fr ? french : ar);

  const [city, setCity] = useState<City>(CITIES[0]);
  const [fade, setFade] = useState(true);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [seconds, setSeconds] = useState(0);
  const [rate, setRate] = useState(0);
  const ticks = useRef(0);

  const mapStyle = useMemo(() => buildStyle(colors, true) as unknown as MapProps['mapStyle'], [buildStyle, colors]);

  useEffect(() => {
    const started = Date.now();
    const move = setInterval(() => {
      ticks.current += 1;
      setSeconds((Date.now() - started) / 1000);
    }, TICK_MS);
    // كم تحديثاً بلغ الشاشةَ فعلاً في الثانية — يهبط إن ثقل الهاتف
    const count = setInterval(() => {
      setRate(ticks.current);
      ticks.current = 0;
    }, 1000);
    return () => {
      clearInterval(move);
      clearInterval(count);
    };
  }, []);

  const cars = useMemo(() => carsAt(city.center, seconds), [city, seconds]);

  const statusText =
    status === 'ready'
      ? pick('الخريطة: رُسمت', 'Carte : affichée')
      : status === 'failed'
        ? pick('الخريطة: لم تُحمَّل', 'Carte : échec du chargement')
        : pick('الخريطة: تُحمَّل…', 'Carte : chargement…');

  return (
    <View style={[styles.root, { backgroundColor: colors.land, direction }]} testID="map-trial">
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        compass={false}
        logo={false}
        attribution
        onDidFinishRenderingMapFully={() => setStatus('ready')}
        onDidFailLoadingMap={() => setStatus('failed')}
      >
        <Camera center={city.center} zoom={ZOOM} duration={700} easing="fly" />
        <Images
          images={{
            car: require('../assets/cars/economy-top-white-96.webp'),
            taxi: require('../assets/cars/city_taxi-top-white-96.webp'),
          }}
        />
        <GeoJSONSource id="trial-cars" data={cars}>
          <Layer
            type="symbol"
            id="trial-cars-layer"
            layout={{
              'icon-image': ['get', 'icon'],
              'icon-rotate': ['get', 'bearing'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              // الصورةُ 96 نقطةً وتُرسم بكثافة الشاشة — قِيس على S21: 0.6 سيّارةٌ بعرض شارعَين؛ هذا قدرُها في التطبيق الحاليّ
              'icon-size': 0.22,
            }}
          />
        </GeoJSONSource>
      </Map>

      {fade ? <EdgeFade color={colors.land} /> : null}

      <View style={[styles.panel, { backgroundColor: p.surface }]}>
        <Text style={[styles.line, { color: p.text, writingDirection: direction }]} testID="map-trial-status">
          {statusText} · {pick(`تحديث السيّارات ${rate}/ث`, `voitures ${rate}/s`)}
        </Text>
        <View style={styles.row}>
          {CITIES.map((c) => (
            <Pressable
              key={c.id}
              testID={`map-city-${c.id}`}
              accessibilityRole="button"
              onPress={() => setCity(c)}
              style={[styles.chip, { backgroundColor: c.id === city.id ? p.accent : p.sunken }]}
            >
              <Text style={[styles.chipText, { color: c.id === city.id ? p.onAccent : p.text }]}>{fr ? c.fr : c.ar}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <Pressable
            testID="map-edge-toggle"
            accessibilityRole="button"
            onPress={() => setFade((on) => !on)}
            style={[styles.chip, { backgroundColor: p.sunken }]}
          >
            <Text style={[styles.chipText, { color: p.text }]}>
              {fade ? pick('الحافّة الناعمة: نعم', 'Bord adouci : oui') : pick('الحافّة الناعمة: لا', 'Bord adouci : non')}
            </Text>
          </Pressable>
          <Pressable
            testID="map-night-toggle"
            accessibilityRole="button"
            onPress={() => setNight((on) => !on)}
            style={[styles.chip, { backgroundColor: p.sunken }]}
          >
            <Text style={[styles.chipText, { color: p.text }]}>{night ? pick('ليل', 'Nuit') : pick('نهار', 'Jour')}</Text>
          </Pressable>
          <Pressable
            testID="map-trial-close"
            accessibilityRole="button"
            onPress={onClose}
            style={[styles.chip, { backgroundColor: p.accent }]}
          >
            <Text style={[styles.chipText, { color: p.onAccent }]}>{pick('رجوع', 'Retour')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  panel: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 10,
    alignItems: 'center',
  },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  line: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  chip: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '700' },
});
