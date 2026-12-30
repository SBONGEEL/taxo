// **شريطُ الطلب** — «اسحب لطلب مريح / أو اضغط ثمّ أكّد» في لوحة ج (`.sld`)، وسؤالُ التأكيد مكانَه بعد اللمس (`.ask`):
// ✕ · «مريح · 3.40 د.أ» · «اطلب». **طريقان لا واحد**: السحبُ يطلب فوراً، واللمسةُ تسأل أوّلاً — فلا يُطلب بلمسةٍ خاطئة،
// ولا يُحرم من لا يستطيع السحب (قارئُ الشاشة يسلك طريقَ اللمس).

import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, StyleSheet, View } from 'react-native';
import { fonts, motion, ownEdges } from '@taxo/core';
import { type CarKey, LineIcon, Press, Txt, carTopImage, useUi } from '@taxo/ui';

const ORANGE = '#F05A28';
const INK = '#14161A';
const KNOB = 50;

interface Props {
  /** «اسحب لطلب مريح» */
  slideLabel: string;
  /** «مريح · 3.40 د.أ» — ما يُسأل عنه قبل الإرسال */
  askLine: string;
  /** اسمُ الزرّ لقارئ الشاشة: «اطلب مريح» */
  spoken: string;
  /** سيّارةُ الفئة من فوق — في مقبض السحب */
  car: CarKey | null;
  /** لا سعرَ بعد، أو الطلبُ يُرسل — الشريطُ باهتٌ ولا يستجيب */
  disabled: boolean;
  busy: boolean;
  onOrder: () => void | Promise<void>;
}

export function OrderBar({ slideLabel, askLine, spoken, car, disabled, busy, onOrder }: Props) {
  const ui = useUi();
  const rtl = ui.direction === 'rtl';
  const [asking, setAsking] = useState(false);
  const [track, setTrack] = useState(0);
  const pull = useRef(new Animated.Value(0)).current;
  const line = useRef<ComponentRef<typeof View>>(null);
  const max = Math.max(0, track - KNOB - 12);
  const latest = useRef({ max, rtl, disabled, onOrder });
  latest.current = { max, rtl, disabled, onOrder };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        // الشريطُ داخل قائمةٍ تُمرَّر — من بدأ السحبَ عليه يُكمله ولا تخطفه القائمة
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_event, gesture) => {
          const now = latest.current;
          if (now.disabled) return;
          const along = (now.rtl ? -1 : 1) * gesture.dx;
          pull.setValue(Math.min(now.max, Math.max(0, along)));
        },
        onPanResponderRelease: (_event, gesture) => {
          const now = latest.current;
          const back = () => Animated.timing(pull, { toValue: 0, duration: 400, easing: Easing.bezier(...motion.ease), useNativeDriver: true }).start();
          if (now.disabled) {
            back();
            return;
          }
          const along = (now.rtl ? -1 : 1) * gesture.dx;
          // لمسةٌ بلا سحب ⇒ سؤالُ التأكيد؛ وسحبٌ بلغ ثلاثةَ أرباع المسار ⇒ يُطلب
          if (Math.abs(gesture.dx) < 6 && Math.abs(gesture.dy) < 6) {
            back();
            setAsking(true);
            return;
          }
          if (now.max > 0 && along >= now.max * 0.75) {
            Animated.timing(pull, { toValue: now.max, duration: 160, useNativeDriver: true }).start(() => {
              void Promise.resolve(now.onOrder()).finally(back);
            });
            return;
          }
          back();
        },
        onPanResponderTerminate: () => {
          Animated.timing(pull, { toValue: 0, duration: 300, useNativeDriver: true }).start();
        },
      }),
    [pull],
  );

  if (asking) {
    return (
      <View style={[[styles.bar, { backgroundColor: ui.c.brand, shadowColor: ui.c.brand }], styles.askRow]} testID="trip-ask" accessibilityRole="alert">
        <Press testID="trip-ask-no" onPress={() => setAsking(false)} label={ui.pick('إلغاء', 'Annuler')} style={styles.askNo}>
          <LineIcon name="close" size={20} color={ui.c.onBrand} />
        </Press>
        <Txt color={ui.c.onBrand} numberOfLines={1} adjustsFontSizeToFit style={styles.askText} testID="trip-ask-line">
          {askLine}
        </Txt>
        <Press
          testID="trip-ask-yes"
          disabled={disabled || busy}
          onPress={async () => {
            await onOrder();
            setAsking(false);
          }}
          label={spoken}
          style={styles.askYes}
        >
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.askYesText}>
            {busy ? ui.pick('نرسل…', 'Envoi…') : ui.pick('اطلب', 'Commander')}
          </Txt>
        </Press>
      </View>
    );
  }

  return (
    <View
      style={[[styles.bar, { backgroundColor: ui.c.brand, shadowColor: ui.c.brand }], disabled ? styles.dim : null]}
      testID="trip-order"
      ref={line}
      collapsable={false}
      onLayout={(event) => {
        setTrack(event.nativeEvent.layout.width);
        ownEdges(line.current);
      }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={ui.pick('اضغط ثمّ أكّد', 'Appuyez puis confirmez')}
      accessibilityState={{ disabled }}
      onAccessibilityTap={() => {
        if (!disabled) setAsking(true);
      }}
      {...responder.panHandlers}
    >
      <View style={styles.slideText} pointerEvents="none">
        <View style={styles.slideLine}>
          <Txt color={ui.c.onBrand} numberOfLines={1} adjustsFontSizeToFit style={styles.slideMain}>
            {busy ? ui.pick('نرسل طلبك…', 'Envoi de la demande…') : slideLabel}
          </Txt>
          {busy ? null : <LineIcon name="chevrons" size={18} color="rgba(20,22,26,0.55)" />}
        </View>
        {busy ? null : (
          <Txt color={ui.c.onBrand} numberOfLines={1} style={styles.slideSub}>
            {ui.pick('أو اضغط ثمّ أكّد', 'ou appuyez puis confirmez')}
          </Txt>
        )}
      </View>
      <Animated.View
        pointerEvents="none"
        style={[styles.knob, { transform: [{ translateX: pull.interpolate({ inputRange: [0, Math.max(1, max)], outputRange: [0, (rtl ? -1 : 1) * Math.max(1, max)] }) }] }]}
      >
        {car ? (
          // من فوق ومقدّمتُها إلى الأعلى — تُدار لتواجه جهةَ السحب
          <Image source={carTopImage(car)} style={[styles.knobCar, { transform: [{ rotate: rtl ? '-90deg' : '90deg' }] }]} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : (
          <LineIcon name="arrow" size={22} color="#FFFFFF" />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // `.sld{height:62;radius:31;background:#F05A28;box-shadow:0 14px 28px rgba(240,90,40,.38)}`
  bar: { height: 62, borderRadius: 31, overflow: 'hidden', justifyContent: 'center', elevation: 8, shadowColor: ORANGE },
  dim: { opacity: 0.6 },
  knob: { position: 'absolute', top: 6, start: 6, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: INK, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  knobCar: { width: 20, height: 40 },
  slideText: { alignItems: 'center', justifyContent: 'center', paddingStart: 60, paddingEnd: 16 },
  slideLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slideMain: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  slideSub: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  // `.ask{gap:8;padding:0 6}` · `.askx{50×50;background:rgba(20,22,26,.16)}` · `.asky{height:50;padding:0 16;radius:25;background:#14161A}`
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  askNo: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(20,22,26,0.16)', alignItems: 'center', justifyContent: 'center' },
  askText: { flex: 1, fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20, textAlign: 'center' },
  askYes: { height: 50, paddingHorizontal: 16, borderRadius: 25, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  askYesText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
});
