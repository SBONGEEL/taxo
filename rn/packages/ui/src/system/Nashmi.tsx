// **نشمي — الشكل ١ «الخطّ»** (اختيارُ المالك ٢٥/١٢، الأمرُ الخامس؛ اللوحة `design/rn-road-nashmi-family-2026-12-25`).
// خطٌّ واحدٌ بسماكة أيقونات التطبيق، ولمسةٌ برتقاليّةٌ واحدةٌ في حافّة القبّعة. **يُرسم داخل التطبيق** (`react-native-svg`) — لا صورةَ
// مولَّدةً ولا مكتبةَ حركة.
//
// **الشخصُ نفسُه في الوضعَين** (تصحيحُ المالك، البند ٢): ورقُه فاتحٌ وخطُّه حبرٌ ونظّارتُه داكنةٌ **نهاراً وليلاً** — الألوانُ ثابتةٌ لا
// تنقلب مع المظهر (كان يُلوَّن بلونَي السطح والنصّ فصار ليلاً بنظّارةٍ بيضاء ولحيةٍ سوداء). وما يُرسم بلا ورقٍ تحته (العلامةُ الصغيرة)
// يأخذ ليلاً حدّاً فاتحاً ليُرى.
//
// **الحركة**: كلُّ جزءٍ يتحرّك طبقةٌ مستقلّةٌ فوق أختها (قبّعة · شارب · نظّارة · يد)، فالحركةُ تحويلُ طبقةٍ بالمحرّك الأصليّ لا إعادةُ
// رسم. والقيمُ تصل من الشاشة (`cheer` · `wave`) — **فلا شيءَ يدور من تلقاء نفسه**، وما لا يُعطى قيمةً ساكن.

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { fonts } from '@taxo/core';

import { Txt } from './primitives';
import { useUi } from './theme';

export type NashmiKind = 'bust' | 'head' | 'mark';

export interface NashmiProps {
  kind?: NashmiKind;
  width: number;
  /** ٠ ← ١: تميل القبّعةُ ويرتفع الشاربُ وتلمع النظّارة (لحظةُ النجمة الخامسة) */
  cheer?: Animated.Value;
  /** −١ ← ١: تلويحُ اليد (الصدرُ وحدَه) */
  wave?: Animated.Value;
  testID?: string;
}

const INK = '#14161A';
const PAPER_DAY = '#FFFFFF';
const PAPER_NIGHT = '#F2EDE6';
const ACCENT = '#F05A28';
const LINE = 2.4;

const P = {
  dome: 'M31 47C31 24 89 24 89 47Z',
  brim: 'M25 47.5Q60 39 95 47.5Q96.5 51 93 52Q60 45.5 27 52Q23.5 51 25 47.5Z',
  face: 'M32 50C28 60 29 92 60 113C91 92 92 60 88 50Z',
  beardLines: 'M48 92q3 8 8 12M60 95v13M72 92q-3 8 -8 12',
  beardArc: 'M44 84C48 93 54 96.5 60 96.5C66 96.5 72 93 76 84',
  must: 'M60 78C55 73.5 47 73.5 41.5 78.5C37.5 82 32.5 80.5 31.5 75.5C34.5 78.5 37.5 78 39.5 76C45.5 70 55 70 60 74Z',
  vest: 'M14 122C14 101 34 94 60 94S106 101 106 122Z',
  hand: 'M-6 0C-9 -4 -10 -10 -9 -15a2.4 2.4 0 0 1 4.6 -0.6l0.6 4V-19a2.4 2.4 0 0 1 4.8 0v6.5l0.5 -6a2.3 2.3 0 0 1 4.6 0.4l-0.4 7 1.2 -3.6a2.2 2.2 0 0 1 4.2 1.4C10 -6 9 -2 6 0Z',
  bridge: 'M56.5 57q3.5 -3 7 0',
  glint: 'M37 57l5 -3.4M68 57l5 -3.4',
};

/** مربّعُ الرؤية لكلِّ قَطع: x · y · العرض · الارتفاع (من اللوحة) */
const BOX: Record<NashmiKind, readonly [number, number, number, number]> = {
  bust: [4, 16, 116, 104],
  head: [20, 18, 80, 98],
  mark: [22, 20, 76, 80],
};

export function nashmiHeight(kind: NashmiKind, width: number): number {
  const [, , w, h] = BOX[kind];
  return Math.round((width * h) / w);
}

export function Nashmi({ kind = 'head', width, cheer, wave, testID }: NashmiProps) {
  const ui = useUi();
  const night = ui.scheme === 'dark';
  const paper = night ? PAPER_NIGHT : PAPER_DAY;
  const [x, y, w, h] = BOX[kind];
  const height = nashmiHeight(kind, width);
  const k = width / w;
  const bust = kind === 'bust';
  const mark = kind === 'mark';
  /** ما يُرسم بلا ورقٍ تحته يُرى ليلاً بحدٍّ فاتح */
  const bare = mark && night ? paper : INK;
  const at = (sx: number, sy: number) => `${(sx - x) * k}px ${(sy - y) * k}px`;
  const shape = { fill: paper, stroke: INK, strokeWidth: LINE, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

  const layer = (key: string, style: object | null, children: ReactNode) => (
    <Animated.View key={key} pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width={width} height={height} viewBox={`${x} ${y} ${w} ${h}`}>
        {children}
      </Svg>
    </Animated.View>
  );

  const capStyle = cheer ? { transformOrigin: at(60, 47), transform: [{ rotate: cheer.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-9deg'] }) }] } : null;
  const mustStyle = cheer ? { transform: [{ translateY: cheer.interpolate({ inputRange: [0, 1], outputRange: [0, -2.4 * k] }) }] } : null;
  const glassStyle = cheer ? { transformOrigin: at(60, 59), transform: [{ scale: cheer.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] } : null;
  const handStyle = wave ? { transformOrigin: at(104, 96), transform: [{ rotate: wave.interpolate({ inputRange: [-1, 1], outputRange: ['-15deg', '15deg'] }) }] } : null;

  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={ui.pick('نشمي', 'Nashmi')} style={{ width, height }}>
      {layer(
        'body',
        null,
        <>
          {bust ? (
            <>
              <Path d={P.vest} {...shape} />
              <Path d="M60 110v12" stroke={INK} strokeWidth={2} strokeLinecap="round" />
            </>
          ) : null}
          {mark ? (
            <Path d={P.beardArc} fill="none" stroke={bare} strokeWidth={LINE} strokeLinecap="round" />
          ) : (
            <>
              <Path d={P.face} {...shape} />
              <Path d={P.beardLines} fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" opacity={0.55} />
              <Circle cx={60} cy={70.5} r={3.4} fill={ACCENT} />
            </>
          )}
        </>,
      )}
      {layer(
        'must',
        mustStyle,
        <>
          <Path d={P.must} {...shape} />
          <G transform="translate(120 0) scale(-1 1)">
            <Path d={P.must} {...shape} />
          </G>
        </>,
      )}
      {layer(
        'cap',
        capStyle,
        <>
          <Path d={P.dome} {...shape} />
          <Rect x={58.4} y={29} width={3.2} height={13} rx={1.6} fill={INK} transform="rotate(40 60 35.5)" />
          <Rect x={58.4} y={29} width={3.2} height={13} rx={1.6} fill={ACCENT} transform="rotate(-40 60 35.5)" />
          <Path d={P.brim} fill={ACCENT} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        </>,
      )}
      {layer(
        'glasses',
        glassStyle,
        <>
          <Rect x={32} y={51} width={25} height={17} rx={6} fill={INK} stroke={mark && night ? paper : 'none'} strokeWidth={1.4} />
          <Rect x={63} y={51} width={25} height={17} rx={6} fill={INK} stroke={mark && night ? paper : 'none'} strokeWidth={1.4} />
          <Path d={P.bridge} fill="none" stroke={bare} strokeWidth={2.6} strokeLinecap="round" />
          <Path d={P.glint} fill="none" stroke="#FFFFFF" strokeWidth={1.7} strokeLinecap="round" />
        </>,
      )}
      {bust
        ? layer(
            'hand',
            handStyle,
            <G transform="translate(104 93)">
              <Path d="M-6.5 -1h13v7h-13z" {...shape} />
              <Path d={P.hand} {...shape} />
            </G>,
          )
        : null}
    </View>
  );
}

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

/** **تحيّةُ العلامة مرّةً**: حين يصير `on` صحيحاً تميل القبّعةُ وتعود (نحو ثانية) ثمّ تسكن — ولا تتكرّر ما بقيت الشاشةُ مفتوحة، ولا
 *  تتحرّك لمن أوقف الحركاتِ في هاتفه. */
export function useNashmiCheer(on: boolean): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  const played = useRef(false);
  const reduce = useReduceMotion();
  useEffect(() => {
    if (!on || played.current) return undefined;
    played.current = true;
    if (reduce) return undefined;
    const run = Animated.sequence([
      Animated.timing(value, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(420),
      Animated.timing(value, { toValue: 0, duration: 320, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    run.start();
    return () => run.stop();
  }, [on, reduce, value]);
  return value;
}

/** **لحظةُ الوصول** (الأمرُ الخامس، البند ٦): نشمي يطلّ من حافّة الرأس البرتقاليّ السفلى، يلوّح، ثمّ ينزل وحدَه — نحو ثانيتَين.
 *  يوضع في `art` للرأس: **خلف** عنوانه وأزراره، ولا يستقبل لمساً، ولا صوتَ له. و«مرّةً لكلِّ رحلة» تحسمها الشاشةُ (`play`). */
export function NashmiFarewell({ play, offset = 14, onDone, testID }: { play: boolean; offset?: number; onDone?: () => void; testID?: string }) {
  const ui = useUi();
  const reduce = useReduceMotion();
  const width = 78;
  const height = nashmiHeight('bust', width);
  const rise = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const [gone, setGone] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!play) return undefined;
    const swing = (to: number) => Animated.timing(wave, { toValue: to, duration: 190, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const run = Animated.sequence([
      Animated.timing(rise, { toValue: 1, duration: reduce ? 160 : 340, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      reduce ? Animated.delay(1500) : Animated.sequence([swing(1), swing(-1), swing(1), swing(-1), swing(1), swing(0), Animated.delay(260)]),
      Animated.timing(rise, { toValue: 0, duration: reduce ? 160 : 300, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]);
    run.start(({ finished }) => {
      if (finished) {
        setGone(true);
        done.current?.();
      }
    });
    return () => run.stop();
  }, [play, reduce, rise, wave]);

  if (!play || gone) return null;
  const hidden = height + 4;
  const motion = reduce ? { opacity: rise } : { transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [hidden, 16] }) }] };
  return (
    <Animated.View testID={testID} pointerEvents="none" style={[styles.farewell, { end: offset }, motion]}>
      <View style={[styles.bubble, { backgroundColor: ui.c.headerInk }]}>
        <Txt color="#FFFFFF" maxFontSizeMultiplier={1.1} style={styles.bubbleText}>
          {ui.pick('مع السلامة', 'Bonne route')}
        </Txt>
      </View>
      <Nashmi kind="bust" width={width} wave={reduce ? undefined : wave} />
    </Animated.View>
  );
}

/** **سطرُ «جارٍ التحديث…»** — العلامةُ الصغيرة فوق القائمة ما دام السحبُ للتحديث جارياً (لمسةُ اللوحة). لا حركةَ فيه ولا صوت. */
export function NashmiRefreshing({ testID }: { testID?: string }) {
  const ui = useUi();
  return (
    <View testID={testID} style={styles.refreshing} accessibilityLiveRegion="polite">
      <Nashmi kind="mark" width={44} />
      <Txt color={ui.c.muted} maxFontSizeMultiplier={1.2} style={styles.refreshingText}>
        {ui.pick('جارٍ التحديث…', 'Actualisation…')}
      </Txt>
    </View>
  );
}

/** **تنبيهٌ قصيرٌ بالعلامة** (لمسةُ اللوحة «بعد حفظ مكان»): حبّةٌ داكنةٌ تصعد من الأسفل نحو ثانيتَين ثمّ تنزل وحدَها.
 *  **لا تستقبل لمساً** (ما تحتها يُضغط)، ولا صوتَ لها، ومن أوقف الحركاتِ يراها تظهر وتختفي بلا انزلاق.
 *  `tick` عدّادٌ: كلُّ زيادةٍ عرضٌ واحد — وصفرٌ لا يعرض شيئاً. */
export function NashmiToast({ tick, text, bottom = 20, testID }: { tick: number; text: string; bottom?: number; testID?: string }) {
  const ui = useUi();
  const reduce = useReduceMotion();
  const at = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (tick <= 0) return undefined;
    setShown(true);
    at.setValue(0);
    const run = Animated.sequence([
      Animated.timing(at, { toValue: 1, duration: reduce ? 140 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(1900),
      Animated.timing(at, { toValue: 0, duration: reduce ? 140 : 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]);
    run.start(({ finished }) => {
      if (finished) setShown(false);
    });
    return () => run.stop();
  }, [tick, reduce, at]);

  if (!shown) return null;
  // حبّةٌ تعاكس الصفحة لتُرى: داكنةٌ نهاراً، ورقيّةٌ ليلاً
  const night = ui.scheme === 'dark';
  const motion = reduce ? { opacity: at } : { opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [70, 0] }) }] };
  return (
    <Animated.View testID={testID} pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.toast, { bottom, backgroundColor: night ? PAPER_NIGHT : INK }, motion]}>
      <Nashmi kind="head" width={30} />
      <Txt color={night ? INK : '#FFFFFF'} numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.toastText}>
        {text}
      </Txt>
    </Animated.View>
  );
}

/** **العباراتُ الأربعُ المعتمدة** (الأمرُ الخامس، البند ٨) — أيُّ عبارةٍ أخرى تنتظر موافقةَ المالك. والنصُّ هو نفسُه ما يُرسل في
 *  المحادثة: نسخةٌ لا تعرف الملصقاتِ تعرضه رسالةً نصّيّةً كما هو. */
export const NASHMI_STICKERS = ['وصلت', 'دقيقة وبنزل', 'ولا يهمّك', 'يا نشمي!'] as const;
export type NashmiStickerText = (typeof NASHMI_STICKERS)[number];

export function isNashmiSticker(text: string): text is NashmiStickerText {
  return (NASHMI_STICKERS as readonly string[]).includes(text.trim());
}

/** ملصقٌ واحد: رأسُ نشمي فوق العبارة، على ورقةٍ بحافّةٍ خفيفة */
export function NashmiSticker({ label, size = 104, testID }: { label: string; size?: number; testID?: string }) {
  const ui = useUi();
  const small = size < 84;
  return (
    <View testID={testID} style={[styles.sticker, { width: size, backgroundColor: ui.c.surface, borderColor: ui.c.line, paddingVertical: small ? 6 : 9 }]}>
      <Nashmi kind="head" width={Math.round(size * (small ? 0.5 : 0.58))} />
      <Txt numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15} style={[styles.stickerText, { fontSize: small ? 11.5 : 13.5 }]}>
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  farewell: { position: 'absolute', bottom: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  bubble: { marginTop: 10, height: 26, paddingHorizontal: 10, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  bubbleText: { fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 16 },
  sticker: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', gap: 3, paddingHorizontal: 6 },
  stickerText: { fontFamily: fonts.bold, lineHeight: 19, textAlign: 'center', alignSelf: 'stretch' },
  refreshing: { alignItems: 'center', gap: 2, paddingVertical: 4 },
  refreshingText: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18 },
  toast: { position: 'absolute', start: 16, end: 16, minHeight: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  toastText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
});
