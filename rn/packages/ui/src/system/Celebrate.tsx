// **احتفالٌ قصيرٌ عند نهاية الرحلة ونجاح الدفع وبلوغ الهدف** — `taxo2/Celebrate.tsx` في التطبيقين الحاليّين بمواضعه وألوانه وأزمنته: أربعَ
// عشرةَ قطعةً تتطاير مرّةً من عند ثلث الشاشة وتهبط، وحلقةٌ تتّسع. **غاب عن الجديدين ونُشر الراكبُ 2247 بلاه** (وُجد بالمراجعة ٢٨/١٢ — لا
// مفتاحَ له فلم يمسكه الجرد).
//
// **زينةٌ لا حاجز**: لا تلمس ولا تؤخّر، ولا تُرسم مع «تقليل الحركة». وحركتُها كلُّها على محرّك الهاتف (تحويلٌ وشفافيّة).

import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { useUi } from './theme';

const BURST_MS = 1100;
const RING_MS = 900;
const LIFE_MS = 1400;
/** القطعُ تنطلق أربعَ مجموعاتٍ بينها 30 جزءاً من الألف */
const WAVES = 4;
const WAVE_GAP_MS = 30;
/** تهبط بعد تطايرها — `calc(var(--y) + 60px)` في الأصل */
const FALL = 60;

const PIECES = Array.from({ length: 14 }, (_unused, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const reach = 70 + (i % 3) * 26;
  return { x: Math.round(Math.cos(angle) * reach), y: Math.round(Math.sin(angle) * reach * 0.8 - 30) + FALL, turn: (i * 47) % 360, tone: i % 3, wave: i % WAVES };
});

export function Celebrate({ testID }: { testID?: string }) {
  const ui = useUi();
  const [on, setOn] = useState(false);
  const ring = useRef(new Animated.Value(0)).current;
  const waves = useRef(Array.from({ length: WAVES }, () => new Animated.Value(0))).current;

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = Animated.parallel([
      Animated.timing(ring, { toValue: 1, duration: RING_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ...waves.map((wave, i) => Animated.timing(wave, { toValue: 1, delay: i * WAVE_GAP_MS, duration: BURST_MS, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: true })),
    ]);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((calm) => {
        if (!alive || calm) return;
        setOn(true);
        run.start();
        timer = setTimeout(() => setOn(false), LIFE_MS);
      });
    return () => {
      alive = false;
      if (timer !== undefined) clearTimeout(timer);
      run.stop();
    };
  }, [ring, waves]);

  if (!on) return null;
  const tones = [ui.c.accent, ui.c.success, ui.c.warning];
  return (
    <View style={styles.layer} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <Animated.View
        style={[
          styles.ring,
          {
            borderColor: ui.c.accent,
            opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.4, 3.2] }) }],
          },
        ]}
      />
      {PIECES.map((piece, i) => {
        const at = waves[piece.wave]!;
        return (
          <Animated.View
            key={i}
            style={[
              styles.bit,
              piece.tone === 1 && styles.dot,
              {
                backgroundColor: tones[piece.tone],
                opacity: at.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 0] }),
                transform: [
                  { translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, piece.x] }) },
                  { translateY: at.interpolate({ inputRange: [0, 1], outputRange: [0, piece.y] }) },
                  { rotate: at.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.turn}deg`] }) },
                  { scale: at.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // الارتفاعُ فوق الرأس والبطاقات: في أندرويد `elevation` يغلب ترتيبَ الرسم بين الإخوة — ولا ظلَّ له فلا خلفيّةَ فيه
  layer: { position: 'absolute', left: 0, right: 0, top: '34%', height: 0, alignItems: 'center', zIndex: 20, elevation: 20 },
  bit: { position: 'absolute', width: 8, height: 12, borderRadius: 3 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  ring: { position: 'absolute', width: 44, height: 44, marginTop: -22, borderRadius: 22, borderWidth: 3 },
});
