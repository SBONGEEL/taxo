// **مشهدُ الرأس «أضواء المدينة»** — اختيارُ المالك ٢٥/١٢ للراكب والكابتن (`design/OWNER-2026-12-25-RN-FIFTH-ORDER.md`)،
// من لوحة `design/rn-road-nashmi-family-2026-12-25` (`build10.mjs`: `sceneE2` و`road` و`front`).
//
// سيّارةٌ جانبيّةٌ على طريقٍ لامع، خلفها أفقُ مبانٍ بنوافذَ وأعمدةُ إنارةٍ تمرّ، وضوءُ مصباحٍ ولمعةٌ تعبر الرأس.
// يُرسم **خلف محتوى الرأس** ويُثبَّت بحافّته السفلى: خطُّ الطريق على `CITY_BELOW` من أسفل الرأس، أيّاً كان طولُ الرأس.
//
// **شروطُ المالك في هذا الملفّ**:
//   · **الرقمُ الكبير لا يلمس السيّارةَ ولا المباني**: المشهدُ محصورٌ في منطقةٍ عرضُها `CITY_ZONE` عند طرف النهاية، يذوب قبل
//     آخرها، والنصُّ يأخذ ما بقي (`cityTextWidth`) — منطقتان لا تتقاطعان، على أيِّ عرضِ شاشةٍ وأيِّ تكبيرِ خطّ.
//   · **بضعُ ثوانٍ عند فتح الشاشة وعند بدء الاستقبال ثمّ يسكن بنعومة** (قرارُ المالك ٢٦/١٢، للراكب والكابتن) — لا حركةَ دائمة.
//   · **والحركةُ تقف** حين تختفي الشاشة (`moving`)، وحين يخرج المستخدمُ من التطبيق أو يُطفأ الهاتف (`AppState`)، ولمن أوقف
//     الحركاتِ في هاتفه.
//   · **خفيفة**: كلُّ حركةٍ `transform` أو `opacity` على الخيط الأصليّ؛ لا شيفرةَ تعمل مع كلِّ إطار، ولا مكتبةَ جديدة.
//     **وساعةٌ واحدةٌ تخطو ٣٠ خطوةً في الثانية** تسوق الحركاتِ كلَّها (قِيس على S21 بـ2163: حلقاتٌ مستقلّةٌ كانت ترسم
//     ١٢٠ إطاراً في الثانية وتأخذ ~٧٩٪ من نواةٍ والكابتنُ متّصل، مقابل ~٥٪ والحركاتُ موقوفة) — فالشاشةُ تُرسم حين
//     تخطو الساعةُ وحدَه، والسرعاتُ هي سرعاتُ اللوحة.
//
// **الإحداثيّاتُ يساريّةٌ دائماً** (`direction:'ltr'` على الجذر): السيّارةُ عند اليسار كما في اللوحة العربيّة، وفي الفرنسيّة يُقلب
// المشهدُ كلُّه مرآةً. والذوبانُ غطاءٌ من تدرّج الرأس نفسِه بقناعٍ ثابت — فما يتحرّك تحته لا يحتاج قناعاً يتحرّك معه.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Image,
  type ImageRequireSource,
  Platform,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { space } from '@taxo/core';

import { Press } from './primitives';
import { useUi } from './theme';

/** من خطّ الطريق إلى أسفل الرأس — فيه يتدلّى نصفُ الشريط الأسود (٣٠) وفوقه ٦ */
export const CITY_BELOW = 36;
/** عرضُ منطقة المشهد من طرف النهاية — السيّارةُ (١٦ + ١٢٢) ثمّ ٣٠ يذوب فيها الأفق */
export const CITY_ZONE = 168;
/** أعلى ما يبلغه المشهدُ فوق خطّ الطريق (أطولُ مبنىً وعمودُ الإنارة) — ما فوقه للنصّ بعرض الرأس كلِّه */
export const CITY_RISE = 50;

/** أقصى عرضٍ لسطرٍ يجاور المشهد (الرقمُ الكبير، اسمُ الفئة): ما بقي من عرض الشاشة بعد منطقة المشهد وحشوة الصفحة */
export function cityTextWidth(windowWidth: number): number {
  return Math.max(120, Math.floor(windowWidth - CITY_ZONE - space.page - 4));
}

/** **سيّارةُ الرأس تُلمس فتفتح اللعبة** (أمرُ المالك ٢٨/١٢ السابعَ عشر، ثانياً ٨) — آخرُ ما يُرسم في الرأس، فوق السيّارة وحدَها */
export function SceneCarButton({ onPress, label, hint = false }: { onPress: () => void; label: string; hint?: boolean }) {
  return (
    // **الموضعُ والمقاسُ على الغلاف الخارجيّ** — هو ما يقيسه النظامُ منطقةَ لمس. كانا على الداخليّ، فمساحةُ الخارجيّ صفرٌ في مكانٍ آخر:
    // لمسةٌ آليّةٌ ثابتةٌ تنجح، **وكلُّ إصبعٍ يتحرّك بضعة بكسلاتٍ تُلغى ضغطتُه بصمت** (قِيس على S21 ٣١/١٢؛ `tools/check-press-area.mjs` يحرسه)
    <Press testID="home-scene-car" onPress={onPress} label={label} outerStyle={styles.carButton} style={styles.carFace}>
      {/* مقودٌ صغيرٌ خلف السيّارة — يقول إنّها تُلمس، ولا يزاحم النصَّ ولا العدّادات */}
      <View style={styles.wheel}>
        {hint ? <WheelPulse /> : null}
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Circle cx="12" cy="12" r="9" stroke="#FFFFFF" strokeWidth="2.6" fill="none" />
          <Circle cx="12" cy="12" r="2.6" fill="#FFFFFF" />
          <Path d="M3.4 11.2h6.4M14.2 11.2h6.4M12 14.4v6.2" stroke="#FFFFFF" strokeWidth="2.4" />
        </Svg>
      </View>
    </Press>
  );
}

/** حلقةٌ تتّسع حول المقود — تقول أين اللعبة ما دامت بطاقتُها ظاهرة (`GameIntro`). ولمن أوقف الحركات: لا شيء */
function WheelPulse() {
  const wave = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(true);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => live && setStill(reduced)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (still) return undefined;
    const loop = Animated.loop(Animated.timing(wave, { toValue: 1, duration: 1800, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [still, wave]);
  if (still) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pulse,
        { opacity: wave.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.95, 0, 0] }), transform: [{ scale: wave.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.9, 1.9, 1.9] }) }] },
      ]}
    />
  );
}

/* eslint-disable @typescript-eslint/no-require-imports */
const SIDE: Record<'sedan' | 'taxi', { source: ImageRequireSource; width: number; ratio: number }> = {
  sedan: { source: require('../../assets/cars/sedan-side.webp'), width: 122, ratio: 603 / 211 },
  taxi: { source: require('../../assets/cars/taxi-side.webp'), width: 106, ratio: 602 / 282 },
};
/* eslint-enable @typescript-eslint/no-require-imports */

const BOX = 112;
/** خطُّ الطريق في صندوق المشهد */
const BASE = BOX - CITY_BELOW;
const CAR_LEFT = 16;
const CITY_PERIOD = 240;
const CITY_HEIGHT = 46;
const LAMP_PERIOD = 130;
const LAMP_HEIGHT = 44;
const DASH_PERIOD = 24;
const FADE = 72;

/** المباني: [بدايتُه، عرضُه، ارتفاعُه] في دورةٍ عرضُها ٢٤٠ — أرقامُ اللوحة، وأطولُها قُصِّر ليبقى تحت سطر العنوان */
const BLOCKS: readonly (readonly [number, number, number])[] = [
  [0, 22, 30],
  [26, 16, 40],
  [46, 26, 24],
  [76, 14, 44],
  [94, 24, 34],
  [122, 18, 22],
  [144, 20, 40],
  [168, 26, 28],
  [198, 14, 36],
  [216, 20, 20],
];

const SKYLINE = (() => {
  let path = '';
  const windows: { x: number; y: number }[] = [];
  for (let turn = 0; turn < 2; turn++) {
    for (const [start, width, height] of BLOCKS) {
      const x = turn * CITY_PERIOD + start;
      path += `M${x} ${CITY_HEIGHT}v${-height}h${width}v${height}z`;
      if (height > 30) {
        for (let row = 0; row < Math.floor((height - 10) / 9); row++) {
          windows.push({ x: x + 3 + ((row * 5) % (width - 7)), y: CITY_HEIGHT - height + 6 + row * 9 });
        }
      }
    }
  }
  return { path, windows, width: CITY_PERIOD * 2 };
})();

const LAMPS = [0, 1, 2, 3].map((index) => index * LAMP_PERIOD + 20);

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (alive) setReduce(on);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** التطبيقُ في المقدّمة والشاشةُ مضاءة — خروجُ المستخدم وإطفاءُ الهاتف كلاهما يجعله `false` */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/** **ساعةُ المشهد**: دورةٌ واحدةٌ (٤٠ ث) بثلاثين خطوةً في الثانية — وكلُّ حركةٍ عددٌ صحيحٌ من الدورات داخلها، فتلتئم عند آخرها بلا قفزة */
const CLOCK_MS = 40_000;
const STEPS_PER_SECOND = 30;
/** **بضعُ ثوانٍ ثمّ يسكن** (قرارُ المالك ٢٦/١٢ السادس/٢): يسير بسرعته هذه المدّة، ثمّ تتناقص سرعتُه إلى الصفر في التي بعدها */
const DRIVE_MS = 5_000;
const COAST_MS = 2_000;

/** مسيرةٌ واحدةٌ على الخيط الأصليّ **تبدأ من حيث وقفت** فلا يقفز المشهد: `drive` بسرعة الساعة، ثمّ `COAST_MS` تتناقص فيها السرعةُ حتى
 *  الوقوف. و`glow` (اللمعة) يخبو مع الوقوف فلا تتجمّد لمعةٌ في وسط الرأس. تعيد ما يوقفها */
function ride(clock: Animated.Value, glow: Animated.Value, drive: number, onStill: () => void): () => void {
  let alive = true;
  let running: Animated.CompositeAnimation | null = null;
  const duration = drive + COAST_MS;
  const steps = Math.round((duration / 1_000) * STEPS_PER_SECOND);
  const covered = (ms: number) => (ms <= drive ? ms : ms - (ms - drive) ** 2 / (2 * COAST_MS));
  const whole = covered(duration);
  clock.stopAnimation((at) => {
    if (!alive) return;
    // كلُّ الحركات دوريّةٌ في الواحد الصحيح — فإسقاطُ الدورات التامّة لا يُرى
    const from = at % 1;
    clock.setValue(from);
    glow.setValue(1);
    running = Animated.parallel([
      Animated.timing(clock, {
        toValue: from + whole / CLOCK_MS,
        duration,
        // **خطواتٌ لا انسياب**: ما بين خطوتَين لا يتغيّر شيءٌ ولا يُرسم إطار
        easing: (t) => covered((Math.floor(t * steps + 1e-6) / steps) * duration) / whole,
        useNativeDriver: true,
      }),
      Animated.timing(glow, { toValue: 0, delay: drive, duration: COAST_MS / 2, useNativeDriver: true }),
    ]);
    running.start(({ finished }) => {
      if (finished && alive) onStill();
    });
  });
  return () => {
    alive = false;
    running?.stop();
  };
}
/** كم مرّةً تدور كلُّ حركةٍ في دورة الساعة: الأفق ٤٠ ث، الأعمدة ≈٤٫٤ ث (اللوحة ٤٫٣)، خطُّ الطريق ٠٫٨ ث، اهتزازُ السيّارة ٢٫٥ ث،
 *  وميضُ النوافذ ≈٢٫٩ ث، ضوءُ المصباح ٤ ث، واللمعةُ تعبر في ثانيتَين من كلِّ عشر (اللوحة: من كلِّ تسع) */
const TURNS = { lamps: 9, dash: 50, bob: 16, twinkle: 14, beam: 10, sheen: 4 } as const;

export interface CitySceneProps {
  /** مضاء: الكابتنُ يستقبل الطلبات، والراكبُ دائماً. المطفأُ أخفتُ وبلا ضوء مصباحٍ ولا لمعة */
  lit: boolean;
  /** الشاشةُ ظاهرةٌ وصاحبُها يريد الحركة — ويُضاف هنا: التطبيقُ في المقدّمة، والهاتفُ لم يوقف الحركات */
  moving: boolean;
  /** السيّارة: تاكسي المدينة بلافتته، وما عداه السيّارةُ البيضاء */
  car?: 'sedan' | 'taxi';
  /** شفافيّةُ المشهد كلِّه — للرأس الذي يُطوى عند وصول طلب */
  opacity?: Animated.Value | Animated.AnimatedInterpolation<number>;
  testID?: string;
}

export function CityScene({ lit, moving, car = 'sedan', opacity, testID }: CitySceneProps) {
  const ui = useUi();
  const dark = ui.scheme === 'dark';
  const rtl = ui.direction === 'rtl';
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const reduce = useReduceMotion();
  const appActive = useAppActive();
  const run = moving && appActive && !reduce;
  /** يسير الآن — ويصير `false` حين يسكن، فيُرسم المشهدُ مرّةً ولا يُعاد */
  const [going, setGoing] = useState(false);
  const glowing = going && lit;

  const clock = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const was = useRef({ run: false, lit: false, going: false });
  const arrive = useRef(new Animated.Value(0)).current;

  // كلُّ حركةٍ مشتقّةٌ من الساعة على الخيط الأصليّ (ضربٌ وباقي قسمةٍ واستيفاء) — فتتبدّل كلُّها في اللحظة نفسِها، ولا إطارَ بينها
  const parts = useMemo(() => {
    const turn = (count: number) => Animated.modulo(Animated.multiply(clock, count), 1);
    const swing = (count: number, rest: number, peak: number) => turn(count).interpolate({ inputRange: [0, 0.5, 1], outputRange: [rest, peak, rest] });
    return {
      city: turn(1).interpolate({ inputRange: [0, 1], outputRange: [0, CITY_PERIOD] }),
      lamps: turn(TURNS.lamps).interpolate({ inputRange: [0, 1], outputRange: [0, LAMP_PERIOD] }),
      dash: turn(TURNS.dash).interpolate({ inputRange: [0, 1], outputRange: [0, DASH_PERIOD] }),
      bob: swing(TURNS.bob, 0, -1.5),
      twinkle: [swing(TURNS.twinkle, 0.9, 0.25), swing(TURNS.twinkle, 0.35, 0.9)],
      beam: swing(TURNS.beam, 1, 0.34),
      // اللمعةُ تعبر في أوّل خُمس دورتها ثمّ تبقى خارج الرأس حتى الدورة التالية
      sheen: turn(TURNS.sheen).interpolate({ inputRange: [0, 0.2, 1], outputRange: [-120, width + 60, width + 60] }),
    };
  }, [clock, width]);

  // **يسير حين تُفتح الشاشةُ وحين يُضاء** (بدءُ الاستقبال)، ثمّ يسكن. وحين يُطفأ وهو يسير يتباطأ ويقف، وساكناً يبقى ساكناً
  useEffect(() => {
    const before = was.current;
    was.current = { run, lit, going: false };
    const starts = run && (!before.run || (lit && !before.lit));
    if (!run || (!starts && !before.going)) {
      setGoing(false);
      return undefined;
    }
    was.current.going = true;
    setGoing(true);
    return ride(clock, glow, starts ? DRIVE_MS : 0, () => {
      was.current.going = false;
      setGoing(false);
    });
  }, [run, lit, clock, glow]);

  // السيّارةُ تدخل مرّةً، وعند تبدّلها (فئةٌ أخرى) — ولمن أوقف الحركات تظهر في مكانها
  useEffect(() => {
    if (reduce) {
      arrive.setValue(1);
      return;
    }
    arrive.setValue(0);
    Animated.timing(arrive, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [arrive, car, reduce]);

  const side = SIDE[car];
  const carHeight = Math.round(side.width / side.ratio);
  const ink = dark ? '#FFF4EC' : '#14161A';
  const [from, mid, to] = ui.c.header;
  const mirror = rtl ? null : styles.mirror;
  const dim = lit ? 1 : 0.72;

  // القناع بوحدات الغطاء (0..100 في الاتّجاهَين): الأفقُ يذوب قبل آخر منطقته، وخطُّ الطريق يذوب عند طرفَيه
  const fadeFrom = (CITY_ZONE - FADE) / width;
  const fadeTo = CITY_ZONE / width;
  const cityStops = rtl
    ? [
        [0, '#000'],
        [fadeFrom, '#000'],
        [fadeTo, '#fff'],
        [1, '#fff'],
      ]
    : [
        [0, '#fff'],
        [1 - fadeTo, '#fff'],
        [1 - fadeFrom, '#000'],
        [1, '#000'],
      ];
  const dashStops = rtl
    ? [
        [0, '#fff'],
        [0.1, '#000'],
        [0.62, '#696969'],
        [1, '#fff'],
      ]
    : [
        [0, '#fff'],
        [0.38, '#696969'],
        [0.9, '#000'],
        [1, '#fff'],
      ];
  const unit = height > 0 ? 100 / height : 0;
  const cityBottom = (height - CITY_BELOW - 4.5) * unit;
  const dashTop = (height - CITY_BELOW + 1) * unit;
  const dashHeight = 6 * unit;

  const scene = (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      // ساكنٌ ⇒ يُرسم مرّةً في نسيجٍ واحد، فطيُّ الرأس عند التمرير يبهّت نسيجاً لا طبقاتٍ (قِيس على S21: التمريرُ والمشهدُ ساكنٌ أثقلُ منه بلا هذا)
      renderToHardwareTextureAndroid={!going}
      style={[styles.root, opacity ? { opacity } : null]}
      onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}
    >
      {height > 0 ? (
        <>
          <View style={[styles.fill, mirror]}>
            <View style={styles.box}>
              {/* وهجٌ ناعمٌ خلف السيّارة */}
              <Svg style={styles.halo} width={240} height={240}>
                <Defs>
                  <RadialGradient id="city-halo" cx="120" cy="120" r="120" gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor="#fff" stopOpacity={dark ? 0.16 : 0.34} />
                    <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx="120" cy="120" r="120" fill="url(#city-halo)" />
              </Svg>

              {/* الطريق: شريطٌ لامعٌ بحافّةٍ مضيئة — ثابت */}
              <Svg style={styles.road} width={width} height={24}>
                <Defs>
                  <LinearGradient id="city-band" x1="0" y1="0" x2={width} y2="0" gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor={dark ? '#000' : '#14161A'} stopOpacity={0} />
                    <Stop offset="0.1" stopColor={dark ? '#000' : '#14161A'} stopOpacity={0.3} />
                    <Stop offset="0.7" stopColor={dark ? '#000' : '#14161A'} stopOpacity={0.14} />
                    <Stop offset="1" stopColor={dark ? '#000' : '#14161A'} stopOpacity={0} />
                  </LinearGradient>
                  <LinearGradient id="city-edge" x1="0" y1="0" x2={width} y2="0" gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                    <Stop offset="0.12" stopColor="#fff" stopOpacity={dark ? 0.3 : 0.6} />
                    <Stop offset="0.6" stopColor="#fff" stopOpacity={dark ? 0.1 : 0.2} />
                    <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="5.5" width={width} height="15" fill="url(#city-band)" />
                <Rect x="0" y="4.9" width={width} height="1.2" fill="url(#city-edge)" />
              </Svg>

              {/* أفقُ المدينة — يمرّ ببطء */}
              <View style={[styles.cityZone, { opacity: dim }]}>
                <Animated.View style={[styles.cityStrip, { transform: [{ translateX: parts.city }] }]}>
                  <Svg width={SKYLINE.width} height={CITY_HEIGHT}>
                    <Path d={SKYLINE.path} fill={dark ? 'rgba(0,0,0,0.34)' : 'rgba(255,255,255,0.32)'} />
                    {dark
                      ? null
                      : SKYLINE.windows.map((spot, index) => <Rect key={index} x={spot.x} y={spot.y} width={2.6} height={3.4} rx={0.6} fill="#fff" opacity={0.6} />)}
                  </Svg>
                  {dark
                    ? [0, 1].map((group) => (
                        <Animated.View
                          key={group}
                          style={[styles.fill, { opacity: parts.twinkle[group] }]}
                        >
                          <Svg width={SKYLINE.width} height={CITY_HEIGHT}>
                            {SKYLINE.windows.map((spot, index) =>
                              index % 2 === group ? <Rect key={index} x={spot.x} y={spot.y} width={2.6} height={3.4} rx={0.6} fill="#FFD9A0" /> : null,
                            )}
                          </Svg>
                        </Animated.View>
                      ))
                    : null}
                </Animated.View>
              </View>

              {/* أعمدةُ الإنارة — تمرّ أسرع (أقربُ إلى العين) */}
              <View style={[styles.lampZone, { opacity: dim }]}>
                <Animated.View style={[styles.lampStrip, { transform: [{ translateX: parts.lamps }] }]}>
                  <Svg width={LAMP_PERIOD * 4} height={LAMP_HEIGHT}>
                    {LAMPS.map((x) => (
                      <Path
                        key={`p${x}`}
                        d={`M${x} ${LAMP_HEIGHT}V${LAMP_HEIGHT - 30}q0 -5 5 -5h6`}
                        stroke={ink}
                        strokeOpacity={0.6}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        fill="none"
                      />
                    ))}
                    {LAMPS.map((x) => (
                      <Circle key={`g${x}`} cx={x + 11} cy={LAMP_HEIGHT - 34} r={7} fill="#FFE2B8" opacity={dark ? 0.3 : 0.22} />
                    ))}
                    {LAMPS.map((x) => (
                      <Circle key={`b${x}`} cx={x + 11} cy={LAMP_HEIGHT - 34} r={2.3} fill="#FFF1D6" />
                    ))}
                  </Svg>
                </Animated.View>
              </View>

              {/* خطُّ الطريق المتقطّع — يجري حين الحركة */}
              <View style={[styles.dashZone, { width: Math.max(0, width - 16) }]}>
                <Animated.View style={[styles.dashStrip, { transform: [{ translateX: parts.dash }] }]}>
                  <Svg width={width + DASH_PERIOD} height={4}>
                    <Path d={`M2 2H${width + DASH_PERIOD - 2}`} stroke={ink} strokeOpacity={0.85} strokeWidth={2.2} strokeLinecap="round" strokeDasharray="14 10" fill="none" />
                  </Svg>
                </Animated.View>
              </View>
            </View>
          </View>

          {/* الغطاء: تدرّجُ الرأس نفسُه فوق ما يتحرّك، بقناعٍ ثابت — به يذوب الأفقُ قبل النصّ ويذوب خطُّ الطريق عند طرفَيه */}
          <Svg style={styles.fill} preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id="city-cover" x1="0.15" y1="0" x2="0.85" y2="1">
                <Stop offset="0" stopColor={from} />
                <Stop offset="0.46" stopColor={mid} />
                <Stop offset="1" stopColor={to} />
              </LinearGradient>
              <LinearGradient id="city-fade" x1="0" y1="0" x2="1" y2="0">
                {cityStops.map(([offset, color], index) => (
                  <Stop key={index} offset={offset} stopColor={color as string} />
                ))}
              </LinearGradient>
              <LinearGradient id="city-ends" x1="0" y1="0" x2="1" y2="0">
                {dashStops.map(([offset, color], index) => (
                  <Stop key={index} offset={offset} stopColor={color as string} />
                ))}
              </LinearGradient>
              <Mask id="city-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                <Rect x="0" y="0" width="100" height={cityBottom} fill="url(#city-fade)" />
                <Rect x="0" y={dashTop} width="100" height={dashHeight} fill="url(#city-ends)" />
              </Mask>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill="url(#city-cover)" mask="url(#city-mask)" />
          </Svg>

          <View style={[styles.fill, mirror]}>
            <View style={styles.box}>
              {/* ظلٌّ ناعمٌ تحت السيّارة */}
              <Svg style={[styles.shadow, { width: side.width + 8 }]} viewBox="0 0 100 100" preserveAspectRatio="none">
                <Defs>
                  <RadialGradient id="city-shadow" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor="#000" stopOpacity={dark ? 0.6 : 0.36} />
                    <Stop offset="1" stopColor="#000" stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx="50" cy="50" r="50" fill="url(#city-shadow)" />
              </Svg>

              <Animated.View
                style={[
                  styles.car,
                  { top: BASE - carHeight + 1, opacity: arrive },
                  {
                    transform: [
                      { translateX: arrive.interpolate({ inputRange: [0, 1], outputRange: [-36, 0] }) },
                      { translateY: parts.bob },
                    ],
                  },
                ]}
              >
                <Image source={side.source} style={{ width: side.width, height: carHeight }} resizeMode="contain" accessibilityIgnoresInvertColors />
              </Animated.View>

              {/* ضوءُ المصباح الأماميّ — حين الإضاءة وحدَها */}
              {lit ? (
                <Animated.View style={[styles.beam, { opacity: parts.beam }]}>
                  <Svg width={52} height={52}>
                    <Defs>
                      <RadialGradient id="city-beam" cx="26" cy="26" r="26" gradientUnits="userSpaceOnUse">
                        <Stop offset="0" stopColor="#FFF1D6" stopOpacity={dark ? 0.85 : 0.6} />
                        <Stop offset="1" stopColor="#FFF1D6" stopOpacity={0} />
                      </RadialGradient>
                    </Defs>
                    <Circle cx="26" cy="26" r="26" fill="url(#city-beam)" />
                  </Svg>
                </Animated.View>
              ) : null}
            </View>

            {/* لمعةٌ تعبر الرأسَ كلَّه — حين الحركة والإضاءة وحدَهما */}
            {glowing ? (
              <Animated.View
                style={[
                  styles.sheen,
                  { height: Math.round(height * 1.4), opacity: glow, transform: [{ translateX: parts.sheen }, { skewX: '-18deg' }] },
                ]}
              >
                <Svg width={70} height="100%" preserveAspectRatio="none" viewBox="0 0 70 100">
                  <Defs>
                    <LinearGradient id="city-sheen" x1="0" y1="0" x2="70" y2="0" gradientUnits="userSpaceOnUse">
                      <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                      <Stop offset="0.5" stopColor="#fff" stopOpacity={0.2} />
                      <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="70" height="100" fill="url(#city-sheen)" />
                </Svg>
              </Animated.View>
            ) : null}
          </View>
        </>
      ) : null}
    </Animated.View>
  );

  // **حدُّ ما يُعاد رسمُه** (قِيس على S21 بـ2165 بإظهار منطقة الرسم: كلُّ خطوةٍ من حركة الرأس كانت تعيد رسمَ **الشاشة كلِّها** —
  // البطاقاتِ والظلالَ والخريطةَ والإعلان): حاوياتُ النظام كلُّها لا تقصّ أبناءها، فما يتحرّك فيها يُحسب «قد يرسم في أيِّ مكان».
  // وحاويةُ السحب للتحديث في أندرويد هي الوحيدةُ التي تقصّ ابنَها — فتُستعمل هنا **غلافاً ساكناً معطَّلاً** (لا سحبَ ولا دولاب)
  // لتحصر الرسمَ في مستطيل المشهد وحدَه. وفي غير أندرويد لا حاجةَ إليها.
  return (
    <View style={styles.root} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Platform.OS === 'android' ? (
        <RefreshControl refreshing={false} enabled={false} style={styles.fill}>
          {scene}
        </RefreshControl>
      ) : (
        scene
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // السيّارةُ والمقودُ كلُّهما إلى حافّة الشاشة — وفوق شريط «إلى أين؟» وزرِّ الاستقبال (يتدلّيان ٣٠ في الرأس) وتحت حبّات الرأس
  carButton: { position: 'absolute', end: 0, bottom: CITY_BELOW - 6, width: 178, height: 54 },
  pulse: { position: 'absolute', start: -1, top: -1, width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: '#FFFFFF' },
  carFace: { flex: 1, paddingStart: 8, alignItems: 'flex-start', justifyContent: 'flex-end' },
  wheel: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#14161A', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  // **يساريٌّ دائماً**: `left` هنا يسارُ الشاشة أيّاً كانت اللغة — والفرنسيّةُ تقلب المشهدَ مرآةً
  root: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, direction: 'ltr' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  mirror: { transform: [{ scaleX: -1 }] },
  box: { position: 'absolute', left: 0, right: 0, bottom: 0, height: BOX },
  halo: { position: 'absolute', left: -40, top: BASE - 8 - 120 },
  road: { position: 'absolute', left: 0, top: BASE - 10 },
  cityZone: { position: 'absolute', left: 0, top: BASE - 4 - CITY_HEIGHT, width: CITY_ZONE, height: CITY_HEIGHT, overflow: 'hidden' },
  cityStrip: { position: 'absolute', left: -CITY_PERIOD, top: 0, width: CITY_PERIOD * 2, height: CITY_HEIGHT },
  lampZone: { position: 'absolute', left: 0, top: BASE - 4 - LAMP_HEIGHT, width: CITY_ZONE, height: LAMP_HEIGHT, overflow: 'hidden' },
  lampStrip: { position: 'absolute', left: -LAMP_PERIOD, top: 0, width: LAMP_PERIOD * 4, height: LAMP_HEIGHT },
  dashZone: { position: 'absolute', left: 8, top: BASE + 2, height: 4, overflow: 'hidden' },
  dashStrip: { position: 'absolute', left: -DASH_PERIOD, top: 0, height: 4 },
  shadow: { position: 'absolute', left: CAR_LEFT - 4, top: BASE - 3, height: 11 },
  car: { position: 'absolute', left: CAR_LEFT },
  beam: { position: 'absolute', left: -6, top: BASE - 41, width: 52, height: 52 },
  sheen: { position: 'absolute', left: 0, top: '-20%', width: 70 },
});
