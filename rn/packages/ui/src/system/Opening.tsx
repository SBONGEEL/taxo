// **الافتتاحيّة «إيقاع المدينة»** — النسخةُ الأولى بلا مربّعاتٍ خلف الحروف، كما وافق عليها المالك ٢٨/١٢ (الأمرُ العشرون، والأصلُ
// `design/board-2026-12-28-mosaic-opening/v1.js → sceneBeat` والرابطُ المعتمد). فسيفساءُ ٤×٨ تتبدّل مع كلِّ نقرة: أقراصٌ ⇐ أرباعٌ تدور ⇐
// أعمدةٌ تنزلق ⇐ تنطوي إلى الصفّ الأوسط، ثمّ تنفتح حروفُ TAXO حرفاً حرفاً، ثمّ ترتفع إلى موضعها في رأس الرئيسيّة نفسِها.
//
// **الأزمنةُ والألوانُ والترتيبُ أرقامُ اللوحة حرفاً**، والمقاسُ مقاسُ الهاتف. وكلُّها على محرّك الهاتف (`useNativeDriver`) فلا تتقطّع
// والتطبيقُ يُحمَّل تحتها — فالمسارُ المتسارعُ يُقطَّع نقاطاً خطّيّةً مسبقاً، لأنّ المحرّكَ لا يعرف التسارع.
//
// **كاملةً عند كلِّ تشغيلٍ جديد** (أمرُ المالك ٣٠/١٢ — وكانت كاملةً أوّلَ فتحةٍ في اليوم وحدَها فقال «لا تظهر»)، ومنه الفتحُ بعد إزالة التطبيق من
// القائمة والعمليّةُ باقية (الكابتنُ المتّصل). لمسةٌ تتخطّاها · وتُلغى فوراً حين يصل طلبٌ أو تُفتح من رابطٍ أو إشعار (`dismissOpening`) · ومن طلب من
// هاتفه تقليلَ الحركة (ووضعُ توفير الطاقة يفعلها) يرى الاسمَ ساكناً لحظةً ثمّ الرئيسيّة.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Linking, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { fonts, radius } from '@taxo/core';

import { onOpeningDismissed, openingDismissed, openingTarget, resetOpening, setOpeningPlaying } from './opening-target';
import { Txt } from './primitives';
import { useUi } from './theme';

const OR = '#F05A28';
const INK = '#14161A';
const WH = '#FFFFFF';
const PALETTE = [OR, INK, WH, '#FF8A4C'] as const;
/** والوضعُ النسائيّ: المشهدُ نفسُه، والبرتقاليّان برقوقٌ وورديّ (الأمرُ العشرون، البند ٣) */
const WOMEN = ['#9C2C6E', INK, WH, '#F08CC0'] as const;
/** نقراتُ الإيقاع ونهايةُ المشهد وبدءُ الصعود — من اللوحة */
const B = [0, 300, 560, 820, 1080, 1340] as const;
const DUR = 2950;
/** بلا حركة: الاسمُ ساكناً هذه المدّة */
const CALM_MS = 900;
const LAND = 2170;
const COLS = 4;
const ROWS = 8;

type EaseName = 'io' | 'in' | 'exp' | 'back';
type Key = readonly [time: number, value: number, ease?: EaseName];
type Track = number | readonly Key[];

const EASE: Record<EaseName, (x: number) => number> = {
  in: (x) => x * x * x,
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  exp: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  back: (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2,
};

/** مفاتيحُ اللوحة ⇐ نقاطٌ خطّيّةٌ يعرفها محرّكُ الهاتف */
function points(keys: readonly Key[]): { input: number[]; output: number[] } {
  const input: number[] = [];
  const output: number[] = [];
  const push = (time: number, value: number) => {
    const last = input[input.length - 1];
    if (last !== undefined && time <= last) {
      // قفزةٌ في اللحظة نفسِها: القيمةُ الأخيرة تحكم
      output[output.length - 1] = value;
      return;
    }
    input.push(time);
    output.push(value);
  };
  push(keys[0][0], keys[0][1]);
  for (let index = 1; index < keys.length; index += 1) {
    const [from, start] = keys[index - 1];
    const [to, end, name = 'io'] = keys[index];
    const steps = start === end ? 1 : Math.min(14, Math.max(1, Math.round((to - from) / 18)));
    for (let step = 1; step <= steps; step += 1) push(from + ((to - from) * step) / steps, start + (end - start) * EASE[name](step / steps));
  }
  return { input, output };
}

interface Shape {
  key: string;
  w: number;
  h: number;
  /** نصفُ قطر الزوايا — و`quarter` زاويةٌ واحدة */
  r: number;
  quarter?: boolean;
  color: string;
  x: number;
  y: Track;
  rot?: Track;
  s?: Track;
  sx?: Track;
  sy?: Track;
  o?: Track;
}

/** الفسيفساء — `sceneBeat` حرفاً بمقاس الهاتف */
function mosaic(width: number, height: number, palette: readonly string[]): Shape[] {
  const out: Shape[] = [];
  const tw = width / COLS;
  const th = height / ROWS;
  const pick = (c: number, r: number, k: number) => (c * 3 + r * 5 + k * 2 + ((c * r) % 3)) % 4;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const x = (c + 0.5) * tw - width / 2;
      const y = (r + 0.5) * th - height / 2;
      const d = (c + (ROWS - 1 - r)) * 16;
      const ground = pick(c, r, 0);
      const figure = pick(c, r, 1) === ground ? (ground + 1) % 4 : pick(c, r, 1);
      const col = c % 2 ? 1 : -1;
      const fold = B[4] + Math.abs(r - 3.5) * 26;
      const slide = (end: number): Key[] => [[B[3], y], [B[4] - 30, y + col * th, 'io'], [fold, y + col * th], [end, 0, 'io']];
      out.push({ key: `g${r}-${c}`, w: tw + 1, h: th + 1, r: 0, color: palette[ground], x, y: slide(fold + 230), sx: [[d, 0], [d + 230, 1, 'exp']], sy: [[0, 1], [fold, 1], [fold + 230, 0.02, 'io']], o: [[fold + 225, 1], [fold + 231, 0]] });
      out.push({ key: `d${r}-${c}`, w: tw * 0.82, h: tw * 0.82, r: tw * 0.41, color: palette[figure], x, y: slide(fold + 200), s: [[B[1] + d * 0.6 - 40, 0], [B[1] + d * 0.6 + 150, 1, 'back'], [B[2] - 20, 1], [B[2] + 120, 0, 'in']] });
      const turn = ((c + r) % 4) * 90;
      out.push({
        key: `q${r}-${c}`,
        w: tw,
        h: tw,
        r: tw,
        quarter: true,
        color: palette[figure],
        x,
        y: slide(fold + 200),
        rot: [[B[2] + 60, turn - 90], [B[2] + 240, turn, 'back'], [B[3] - 20, turn], [B[3] + 190, turn + ((c + r) % 2 ? 90 : -90), 'back']],
        s: [[B[2] + 50, 0], [B[2] + 210, 1, 'back'], [fold, 1], [fold + 190, 0, 'in']],
      });
    }
  }
  return out;
}

let shown = false;

interface Props {
  /** نغمةُ الافتتاحيّة — بإعداد الأصوات في التطبيق، من صاحبها */
  onStart?: () => void;
}

export function Opening({ onStart }: Props) {
  const [on, setOn] = useState(() => !shown && !openingDismissed());
  shown = true;
  useEffect(() => onOpeningDismissed(() => setOn(false)), []);
  // قبل أن تُرسم أيُّ ورقة — ومهما أنهاها (تمّت، لُمست، أُلغيت، أُغلقت الشاشة) تُرفع العلامة
  useLayoutEffect(() => {
    setOpeningPlaying(on);
    return () => setOpeningPlaying(false);
  }, [on]);
  // جذرُ التطبيق أُزيل والعمليّةُ باقية ⇒ الفتحةُ التالية تبدأ من أوّلها
  useLayoutEffect(
    () => () => {
      shown = false;
      resetOpening();
    },
    [],
  );
  if (!on) return null;
  return <Play onDone={() => setOn(false)} onStart={onStart} />;
}

function Play({ onDone, onStart }: { onDone: () => void; onStart?: () => void }) {
  const ui = useUi();
  const { width, height } = useWindowDimensions();
  const time = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [tiles, setTiles] = useState(true);
  const [word, setWord] = useState<{ w: number } | null>(null);
  const [landing, setLanding] = useState<{ x: number; y: number; k: number; rise: number } | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const wordWidth = useRef(0);
  if (word) wordWidth.current = word.w;

  useEffect(() => {
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = () => live && done.current();
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((calm) => {
        if (!calm || !live) return;
        time.stopAnimation();
        time.setValue(LAND);
        setTiles(false);
        timers.push(setTimeout(finish, CALM_MS));
      });
    // **فُتح من طلبٍ قُبل أو رابط**: رحلتُه تنتظره — لا افتتاحيّةَ بينه وبينها (قِيس على S21، 2378: غطّتها ثانيتين)
    Linking.getInitialURL().then(
      (url) => {
        if (url) finish();
      },
      () => undefined,
    );
    onStart?.();
    Animated.timing(time, { toValue: DUR, duration: DUR, easing: Easing.linear, useNativeDriver: true }).start();
    // الفسيفساءُ انطوت — تُزال عناصرُها فلا يحملها الهاتفُ إلى آخر المشهد
    timers.push(setTimeout(() => live && setTiles(false), 1500));
    timers.push(
      setTimeout(() => {
        if (!live) return;
        const at = openingTarget.mark;
        if (at && wordWidth.current > 0) {
          // إلى موضع العلامة في رأس الرئيسيّة كما قِيس على هذا الهاتف، والأرضُ ترتفع إلى حافّة الرأس
          setLanding({ x: at.x + at.w / 2 - width / 2, y: at.y + at.h / 2 - height / 2, k: at.w / wordWidth.current, rise: height - openingTarget.header });
          Animated.timing(lift, { toValue: 1, duration: DUR - 80 - LAND, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
          Animated.timing(fade, { toValue: 0, duration: 90, delay: DUR - 90 - LAND, useNativeDriver: true }).start(finish);
        } else {
          // لا رئيسيّةَ بعد (دخولٌ أو تحميل) — تختفي في مكانها ولا تنتظر
          Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true }).start(finish);
        }
      }, LAND),
    );
    // مهما وقع: لا تبقى فوق التطبيق
    timers.push(setTimeout(finish, DUR + 400));
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
    // مرّةً واحدةً عند الظهور
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const track = (value: Track | undefined, fallback: number) => {
    if (value === undefined) return fallback;
    if (typeof value === 'number') return value;
    const { input, output } = points(value);
    return time.interpolate({ inputRange: input, outputRange: output, extrapolate: 'clamp' });
  };
  const turned = (value: Track | undefined) => {
    if (value === undefined) return '0deg';
    if (typeof value === 'number') return `${value}deg`;
    const { input, output } = points(value);
    return time.interpolate({ inputRange: input, outputRange: output.map((degrees) => `${degrees}deg`), extrapolate: 'clamp' });
  };

  const shapes = useMemo(
    () =>
      mosaic(width, height, ui.women ? WOMEN : PALETTE).map((shape) => (
        <Animated.View
          key={shape.key}
          style={[
            styles.shape,
            {
              width: shape.w,
              height: shape.h,
              marginLeft: -shape.w / 2,
              marginTop: -shape.h / 2,
              backgroundColor: shape.color,
              ...(shape.quarter ? { borderTopLeftRadius: shape.r } : { borderRadius: shape.r }),
              opacity: track(shape.o, 1),
              transform: [
                { translateX: shape.x },
                { translateY: track(shape.y, 0) },
                { rotate: turned(shape.rot) },
                { scale: track(shape.s, 1) },
                { scaleX: track(shape.sx, 1) },
                { scaleY: track(shape.sy, 1) },
              ],
            },
          ]}
        />
      )),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, height],
  );

  // ——— الحروف: مقاسُ اللوحة ٦٠ على عرض ٣٩٠، وأزمنتُها `B[5] + 40 + i·85`
  const size = (60 * width) / 390;
  const unit = 0.055 * size;
  const ink = ui.c.onHeader;
  const at = (index: number) => B[5] + 40 + index * 85;
  const letter = { fontFamily: fonts.brand, fontSize: size, lineHeight: size * 1.5, letterSpacing: 0.5 } as const;
  const opened = (index: number) => ({ opacity: track([[at(index) - 1, 0], [at(index), 1]], 0), transform: [{ scaleY: track([[at(index), 0], [at(index) + 220, 1, 'back']], 0) }] });
  const bar = (color: string, end: number) => (
    <Animated.View
      style={[
        styles.bar,
        {
          width: 4.8 * unit,
          height: 21 * unit,
          borderRadius: 2.4 * unit,
          marginLeft: -2.4 * unit,
          marginTop: -10.5 * unit,
          backgroundColor: color,
          transform: [{ rotate: turned([[at(2), end > 0 ? 130 : -130], [at(2) + 260, end, 'back']]) }, { scale: track([[at(2), 0], [at(2) + 240, 1, 'back']], 0) }],
        },
      ]}
    />
  );
  const [from, mid, to] = ui.c.header;
  const rise = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -(landing?.rise ?? 0)] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]} testID="app-opening" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.ground, { height, transform: [{ translateY: rise }] }]}>
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="taxo-opening" x1="0.15" y1="0" x2="0.85" y2="1">
              <Stop offset="0" stopColor={from} />
              <Stop offset="0.46" stopColor={mid} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#taxo-opening)" />
        </Svg>
        {/* **من لون نافذة البداية إلى أرض المشهد بلا قفزة** — في الداكن والنسائيّ تختلفان فكانت ومضة (S21، 2377) */}
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: OR, opacity: track([[0, 1], [520, 0, 'io']], 0) }]} />
      </Animated.View>
      {tiles ? <View style={styles.middle}>{shapes}</View> : null}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.center,
          {
            transform: [
              { translateX: lift.interpolate({ inputRange: [0, 1], outputRange: [0, landing?.x ?? 0] }) },
              { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, landing?.y ?? 0] }) },
              { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, landing?.k ?? 1] }) },
            ],
          },
        ]}
      >
        <View style={styles.word} onLayout={(event) => setWord({ w: event.nativeEvent.layout.width })}>
          <Animated.View style={opened(0)}>
            <Txt color={ink} allowFontScaling={false} style={letter}>
              T
            </Txt>
          </Animated.View>
          <Animated.View style={opened(1)}>
            <Txt color={ink} allowFontScaling={false} style={letter}>
              A
            </Txt>
          </Animated.View>
          <View style={{ width: size * 1.1, height: size }}>
            {bar(ui.c.headerInk, 40)}
            {bar(WH, -40)}
          </View>
          <Animated.View style={opened(3)}>
            <Txt color={ink} allowFontScaling={false} style={letter}>
              O
            </Txt>
          </Animated.View>
        </View>
      </Animated.View>
      {/* لمسةٌ واحدةٌ تتخطّاها */}
      <Pressable testID="opening-skip" style={StyleSheet.absoluteFill} onPress={() => done.current()} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 1000, elevation: 1000, overflow: 'hidden', direction: 'ltr' },
  ground: { position: 'absolute', left: 0, right: 0, top: 0, borderBottomLeftRadius: radius.header, borderBottomRightRadius: radius.header, overflow: 'hidden' },
  middle: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  shape: { position: 'absolute', left: 0, top: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  word: { flexDirection: 'row', alignItems: 'center', gap: 1, direction: 'ltr' },
  bar: { position: 'absolute', left: '50%', top: '50%' },
});
