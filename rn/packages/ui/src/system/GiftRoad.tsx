// **طريقُ الهدية — «ب. الطريق المفتوح»** (اختيارُ المالك ٢٨/١٢، الأمرُ الرابع عشر/ثانياً): بلا بطاقة، الطريقُ نفسُه تحت «إلى أين؟» وتحت زرّ
// الاستقبال؛ ما قُطع منه برتقاليّ، والسيّارةُ عند رأس المقطوع، والهديّةُ في آخره.
//
// - **الكتابةُ تُقرأ فوق الخلفيّة المنقوشة**: أرضيّةٌ بلون الصفحة تحت الشريط كلِّه — لا حدَّ لها ولا ظلّ، فتبقى الفكرةُ «بلا بطاقة».
// - **الزرُّ في سطر الكتابة لا على الطريق**: «استبدلها الآن» لا يغطّي الطريقَ ولا السيّارة.
// - **الرسمُ وحدَه هنا**: النقاطُ والهديّةُ والحالُ من التطبيق كما قالها الخادم.
// - **الحركةُ على محرّك الهاتف**: السيّارةُ على نقاط الطريق، والبرتقاليُّ يُكشف بستارٍ يتحرّك — لا رسمَ يُعاد في كلِّ إطار.

import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { INK, fonts } from '@taxo/core';

import { Press, Txt } from './primitives';
import { useUi } from './theme';

export type GiftStage = 'none' | 'way' | 'near' | 'done' | 'out';

interface Props {
  stage: GiftStage;
  /** ما قُطع من الطريق: 0 إلى 1 */
  progress: number;
  /** «في الطريق إلى هديتك» */
  title: string;
  /** «بقي 740 نقطة» — والرقمُ وحدَه بخطّ الأرقام */
  left?: { before: string; number: string; after: string } | null;
  /** نصُّ الزرّ — وغيابُه لا زرّ، والشريطُ كلُّه يُلمس */
  cta?: string | null;
  /** كُسبت نقاطٌ منذ آخر مرّة: «+45» تصعد من السيّارة */
  gained?: string | null;
  label: string;
  onPress: () => void;
  testID?: string;
}

const W = 358;
const H = 66;
const THICK = 13;
/** الطريقُ على عرض 358: قطعتان منحنيتان من اليمين إلى الهديّة يساراً */
const CURVES = [
  [352, 47, 300, 38, 250, 54, 200, 46],
  [200, 46, 150, 38, 96, 38, 44, 44],
] as const;
const ROAD = `M352 47 C 300 38, 250 54, 200 46 S 96 38, 44 44`;
const STEPS = 24;
const CAR = { w: 46, h: 17 };

/** نقاطُ الطريق بمسافاتٍ متساوية — تُحسب مرّةً واحدة */
const POINTS = (() => {
  const raw: { x: number; y: number }[] = [];
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of CURVES)
    for (let i = raw.length === 0 ? 0 : 1; i <= 60; i++) {
      const t = i / 60;
      const u = 1 - t;
      raw.push({ x: u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, y: u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3 });
    }
  const run = [0];
  for (let i = 1; i < raw.length; i++) run.push(run[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  const all = run[run.length - 1];
  return Array.from({ length: STEPS + 1 }, (_unused, k) => {
    const want = (k / STEPS) * all;
    const at = Math.max(1, run.findIndex((d) => d >= want));
    const f = (want - run[at - 1]) / Math.max(0.001, run[at] - run[at - 1]);
    const x = raw[at - 1].x + (raw[at].x - raw[at - 1].x) * f;
    const y = raw[at - 1].y + (raw[at].y - raw[at - 1].y) * f;
    const back = raw[Math.max(0, at - 6)];
    const next = raw[Math.min(raw.length - 1, at + 6)];
    // السيّارةُ تنظر إلى اليسار: ميلُها ميلُ الطريق معكوساً
    return { x, y, lean: (Math.atan2(next.y - back.y, next.x - back.x) * 180) / Math.PI };
  });
})();
const INPUT = POINTS.map((_point, k) => k / STEPS);
const leanOf = (deg: number) => (deg > 0 ? deg - 180 : deg + 180);

/** الهديّة: صندوقٌ برتقاليٌّ بشريطٍ وعقدة، والغطاءُ يرتفع حين يصل صاحبُها */
function Gift({ open, off }: { open: boolean; off: boolean }) {
  const ui = useUi();
  const box = off ? '#8A909C' : '#FFFFFF';
  const lid = off ? '#6C727E' : INK;
  return (
    <Svg width={25} height={25} viewBox="0 0 26 26">
      <Rect x={4} y={12} width={18} height={11} rx={2.5} fill={box} />
      <Path d="M13 12v11" stroke={off ? '#6C727E' : ui.c.brand} strokeWidth={2.6} />
      <Path
        transform={open ? 'rotate(-20 4 12) translate(0 -3)' : undefined}
        d="M4.5 7.500h17a2 2 0 0 1 2 2v1.500a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2z"
        fill={lid}
      />
      <Path transform={open ? 'rotate(-20 4 12) translate(0 -3)' : undefined} d="M13 7.500C9.500 7.500 7 6 7.800 4 8.600 2.200 12 3 13 7.500 14 3 17.400 2.200 18.200 4 19 6 16.500 7.500 13 7.500z" fill="#FFB27A" stroke={lid} strokeWidth={1} />
    </Svg>
  );
}

export function GiftRoad({ stage, progress, title, left, cta, gained, label, onPress, testID = 'gift-road' }: Props) {
  const ui = useUi();
  const [width, setWidth] = useState(0);
  const k = width > 0 ? width / W : 1;
  const rtl = ui.direction === 'rtl';
  const dark = ui.scheme === 'dark';
  // السيّارةُ تقف قبل الهديّة بقليل فلا تركبها
  const goal = Math.max(0.03, Math.min(0.9, progress * 0.9));

  const drive = useRef(new Animated.Value(goal)).current;
  const nod = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(0)).current;
  const seen = useRef(false);
  useEffect(() => {
    let alive = true;
    let jobs: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((calm) => {
        if (!alive) return;
        if (calm) {
          drive.setValue(goal);
          return;
        }
        // أوّلُ ظهورٍ يبدأ من قبلُ بقليل فتُرى وهي تسير؛ وبعده تسير من حيث كانت
        if (!seen.current) drive.setValue(Math.max(0.03, goal - 0.22));
        seen.current = true;
        jobs = Animated.sequence([
          Animated.timing(drive, { toValue: goal, duration: 1000, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          ...(stage === 'near' || stage === 'done'
            ? [Animated.loop(Animated.timing(nod, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), { iterations: 3 })]
            : []),
        ]);
        jobs.start(() => nod.setValue(0));
        if (gained) {
          rise.setValue(0);
          Animated.timing(rise, { toValue: 1, duration: 1700, delay: 500, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        }
      });
    return () => {
      alive = false;
      jobs?.stop();
    };
  }, [drive, gained, goal, nod, rise, stage]);

  const look = useMemo(
    () => ({
      x: drive.interpolate({ inputRange: INPUT, outputRange: POINTS.map((p) => p.x - CAR.w / 2) }),
      y: drive.interpolate({ inputRange: INPUT, outputRange: POINTS.map((p) => p.y - CAR.h + 1) }),
      lean: drive.interpolate({ inputRange: INPUT, outputRange: POINTS.map((p) => `${leanOf(p.lean).toFixed(2)}deg`) }),
      // الستار: يبدأ عند رأس المقطوع ويمتدّ يميناً — وما داخله يُزاح عكسَه فيثبت الطريقُ في مكانه
      veil: drive.interpolate({ inputRange: INPUT, outputRange: POINTS.map((p) => p.x) }),
      still: drive.interpolate({ inputRange: INPUT, outputRange: POINTS.map((p) => -p.x) }),
    }),
    [drive],
  );
  const flags = [0.25, 0.5, 0.75].map((t) => POINTS[Math.round(t * STEPS * 0.96)]);
  const off = stage === 'out';
  const dim = off ? 0.4 : 1;

  return (
    <Press testID={testID} onPress={onPress} label={label} style={[styles.root, { backgroundColor: ui.c.bg }]}>
      <View style={styles.fill} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {/* الرسمُ كلُّه بوحدة 358 ويُكبَّر بعرض الشاشة؛ وفي لغةٍ من اليسار يُقلب كما هو فتسير السيّارةُ إلى اليمين */}
        <View style={[styles.art, { transform: [{ translateX: rtl ? 0 : width }, { scaleX: rtl ? k : -k }, { scaleY: k }] }, width > 0 ? null : styles.hidden]} pointerEvents="none">
          <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <Path d={ROAD} fill="none" stroke={dark ? '#262B35' : '#D3D9E4'} strokeWidth={THICK} strokeLinecap="round" />
            <Path d={ROAD} fill="none" stroke={dark ? '#6C727E' : '#FFFFFF'} strokeWidth={1.8} strokeDasharray="7 7" />
          </Svg>
          <Animated.View style={[styles.veil, { opacity: dim, transform: [{ translateX: look.veil }] }]}>
            <Animated.View style={{ width: W, height: H, transform: [{ translateX: look.still }] }}>
              <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
                <Defs>
                  <LinearGradient id="taxo-gift-road" x1="1" y1="0" x2="0" y2="0">
                    <Stop offset="0" stopColor={ui.c.inkAccentSoft} />
                    <Stop offset="1" stopColor={ui.c.brand} />
                  </LinearGradient>
                </Defs>
                <Path d={ROAD} fill="none" stroke="url(#taxo-gift-road)" strokeWidth={THICK} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </Animated.View>
          {flags.map((p) => (
            <View key={p.x} style={[styles.flag, { left: p.x - 4, top: p.y - 4, backgroundColor: ui.c.bg, borderColor: (352 - p.x) / 308 <= goal ? '#D9440F' : dark ? '#6C727E' : '#8A93A3' }]} />
          ))}
          <Animated.View style={[styles.car, { opacity: off ? 0.55 : 1, transform: [{ translateX: look.x }, { translateY: look.y }, { rotate: look.lean }] }]}>
            <Image source={CAR_SIDE} style={styles.carImage} resizeMode="contain" accessibilityIgnoresInvertColors />
          </Animated.View>
        </View>

        <View style={styles.line}>
          <Txt numberOfLines={1} maxFontSizeMultiplier={1.1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.title} testID={`${testID}-title`}>
            {title}
          </Txt>
          {cta ? (
            <View style={[styles.cta, { backgroundColor: ui.c.brand }, off || stage === 'none' ? { backgroundColor: ui.c.ink } : null]} testID={`${testID}-cta`}>
              <Txt color={off || stage === 'none' ? '#FFFFFF' : ui.c.onBrand} numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.ctaText}>
                {cta}
              </Txt>
            </View>
          ) : left ? (
            <Txt color={ui.c.muted} numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.left} testID={`${testID}-left`}>
              {left.before} <Txt style={styles.number}>{left.number}</Txt> {left.after}
            </Txt>
          ) : null}
        </View>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.gift,
            { top: 24 * k, backgroundColor: off ? ui.c.sunken : ui.c.brand },
            { transform: [{ rotate: nod.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: ['0deg', '-7deg', '7deg', '0deg'] }) }, { scale: nod.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.1, 1] }) }] },
          ]}
        >
          <Gift open={stage === 'done'} off={off} />
        </Animated.View>

        {gained ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.gained,
              ui.women ? { backgroundColor: '#F3B6D6' } : null,
              {
                opacity: rise.interpolate({ inputRange: [0, 0.08, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [10, -6] }) }],
              },
            ]}
            testID={`${testID}-gained`}
          >
            <Txt color={INK} numberOfLines={1} style={styles.gainedText}>
              {gained}
            </Txt>
          </Animated.View>
        ) : null}
      </View>
    </Press>
  );
}

/** **عدّادُ النقاط في الرأس** — يفتح متجر الهدايا؛ وحين تُكسب نقاطٌ يصعد الرقمُ إلى الجديد */
export function PointsPill({ points, gained = 0, label, onPress, testID = 'home-points' }: { points: number; gained?: number; label: string; onPress: () => void; testID?: string }) {
  const ui = useUi();
  const [shown, setShown] = useState(points);
  useEffect(() => {
    if (gained <= 0 || gained > points) {
      setShown(points);
      return undefined;
    }
    let step = 0;
    setShown(points - gained);
    const timer = setInterval(() => {
      step += 1;
      setShown(step >= 16 ? points : Math.round(points - gained + (gained * step) / 16));
      if (step >= 16) clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
  }, [gained, points]);
  return (
    <Press testID={testID} onPress={onPress} label={label} style={[styles.pill, { backgroundColor: ui.c.headerInk }]}>
      <Svg width={15} height={15} viewBox="0 0 26 26">
        <Rect x={4} y={12} width={18} height={11} rx={2.5} fill={ui.c.brand} />
        <Path d="M13 12v11" stroke="#FFFFFF" strokeWidth={2.6} />
        <Rect x={2.5} y={7.5} width={21} height={5.5} rx={2} fill="#FFFFFF" />
        <Path d="M13 7.500C9.500 7.500 7 6 7.800 4 8.600 2.200 12 3 13 7.500 14 3 17.400 2.200 18.200 4 19 6 16.500 7.500 13 7.500z" fill="#FFB27A" />
      </Svg>
      <Txt color="#FFFFFF" numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.pillText}>
        {shown.toLocaleString('en-US')}
      </Txt>
    </Press>
  );
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const CAR_SIDE = require('../../assets/cars/sedan-side.webp') as number;

const styles = StyleSheet.create({
  root: { height: 72, borderRadius: 20, justifyContent: 'center' },
  fill: { height: H },
  hidden: { opacity: 0 },
  art: { position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: 'left top', direction: 'ltr' },
  veil: { position: 'absolute', left: 0, top: 0, width: W, height: H, overflow: 'hidden' },
  flag: { position: 'absolute', width: 8, height: 8, borderRadius: 4, borderWidth: 2 },
  car: { position: 'absolute', left: 0, top: 0, width: CAR.w, height: CAR.h },
  carImage: { width: CAR.w, height: CAR.h },
  line: { height: 28, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6 },
  title: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 20, flexShrink: 1 },
  left: { marginStart: 'auto', fontSize: 13, lineHeight: 20, flexShrink: 0 },
  number: { fontFamily: fonts.num, fontSize: 13, lineHeight: 20 },
  cta: { height: 28, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center' },
  ctaText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  gift: { position: 'absolute', end: 0, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  gained: { position: 'absolute', start: '34%', top: -4, height: 26, borderRadius: 13, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#FFB27A' },
  pill: { height: 32, borderRadius: 16, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillText: { fontFamily: fonts.num, fontSize: 13, lineHeight: 18 },
  gainedText: { fontFamily: fonts.num, fontSize: 13, lineHeight: 18 },
});
