// **الحالاتُ الأربع لكلِّ شاشة** (أمرُ المالك ٢٤/١٢ البند ٤: «صمّم حالاتِ التحميل والفراغ والخطأ وانقطاع الإنترنت»):
// هيكلٌ ينبض مكانَ ما سيأتي · فراغٌ يقول ما الذي ليس هنا وما الخطوةُ التالية · خطأٌ يقول ما حدث بكلامٍ بسيطٍ وله «أعد المحاولة» ·
// وانقطاعٌ يُرى شريطاً فوق الشاشة ولا يمحو ما عليها. **ولا شاشةَ تنتهي بلا مخرج**: كلُّ حالةٍ لها زرّ.

import { useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { radius, space } from '@taxo/core';

import { LineIcon, type LineName } from './Icon';
import { Nashmi } from './Nashmi';
import { Button, Txt } from './primitives';
import { useUi } from './theme';

interface SkeletonProps {
  height: number;
  width?: number | `${number}%`;
  round?: number;
  style?: StyleProp<ViewStyle>;
}

/** هيكلُ تحميل — نبضُ شفافيّةٍ على الخيط الأصليّ، بلا لمعانٍ يجري (أخفُّ على الهاتف الضعيف) */
export function Skeleton({ height, width = '100%', round = radius.chip, style }: SkeletonProps) {
  const ui = useUi();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ height, width, borderRadius: round, backgroundColor: ui.c.sunken, opacity: pulse }, style]}
    />
  );
}

/** هيكلُ قائمة: صفوفٌ بشكل السطر الحقيقيّ — فلا تقفز الشاشةُ حين تصل البيانات */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  const ui = useUi();
  return (
    <View accessibilityLabel={ui.pick('جارٍ التحميل', 'Chargement')} accessibilityRole="progressbar" style={styles.list}>
      {Array.from({ length: rows }, (_unused, i) => (
        <View key={i} style={styles.listRow}>
          <Skeleton height={40} width={40} round={20} />
          <View style={styles.listText}>
            <Skeleton height={14} width="62%" />
            <Skeleton height={11} width="38%" />
          </View>
        </View>
      ))}
    </View>
  );
}

export type StateKind = 'empty' | 'error' | 'offline';

interface StateViewProps {
  kind: StateKind;
  /** ما الذي ليس هنا / ما الذي حدث — بكلامٍ بسيط */
  title: string;
  body?: string;
  /** الخطوةُ التالية — **واجبة**: لا شاشةَ بلا مخرج */
  action: { label: string; onPress: () => void | Promise<void> };
  secondary?: { label: string; onPress: () => void | Promise<void> };
  /** **علامةُ نشمي الصغيرة مكانَ الأيقونة** — للقائمة الفارغة وحدَها، وحيث عرضتها اللوحةُ فقط (الأمرُ الخامس ٢٥/١٢، البند ٩).
   *  الشاشةُ هي التي تقرّر (مفتاحُ الدولة والفكرة)؛ ولا تُعطى في المحفظة والديون والطوارئ والشكاوى والدعم. */
  mark?: boolean;
  testID?: string;
}

const STATE_ICON: Record<StateKind, LineName> = { empty: 'empty', error: 'alert', offline: 'offline' };

export function StateView({ kind, title, body, action, secondary, mark = false, testID }: StateViewProps) {
  const ui = useUi();
  const tone = kind === 'error' ? ui.c.danger : kind === 'offline' ? ui.c.warning : ui.c.muted;
  const soft = kind === 'error' ? ui.c.dangerSoft : kind === 'offline' ? ui.c.warningSoft : ui.c.sunken;
  return (
    <View testID={testID} style={styles.state}>
      {mark && kind === 'empty' ? (
        <Nashmi kind="mark" width={64} testID={testID ? `${testID}-nashmi` : undefined} />
      ) : (
        <View style={[styles.stateIcon, { backgroundColor: soft }]}>
          <LineIcon name={STATE_ICON[kind]} size={30} color={tone} />
        </View>
      )}
      <Txt v="heading" center>
        {title}
      </Txt>
      {body ? (
        <Txt v="body" color={ui.c.muted} center>
          {body}
        </Txt>
      ) : null}
      <View style={styles.stateActions}>
        <Button
          testID={testID ? `${testID}-action` : undefined}
          label={action.label}
          onPress={action.onPress}
          kind={kind === 'empty' ? 'primary' : 'ink'}
          size="md"
          icon={kind === 'empty' ? undefined : 'retry'}
        />
        {secondary ? <Button label={secondary.label} onPress={secondary.onPress} kind="ghost" size="md" /> : null}
      </View>
    </View>
  );
}

/** شريطُ الانقطاع — يُرى فوق الشاشة ولا يمحو ما عليها؛ ما على الشاشة آخرُ ما وصل */
export function OfflineBanner({ onRetry, testID }: { onRetry?: () => void | Promise<void>; testID?: string }) {
  const ui = useUi();
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.banner, { backgroundColor: ui.c.warningSoft, borderColor: ui.c.warning }]}>
      <LineIcon name="offline" size={20} color={ui.c.warning} />
      <Txt v="label" color={ui.c.text} style={styles.bannerText}>
        {ui.pick('لا اتّصال بالإنترنت — ما تراه آخرُ ما وصل', 'Pas de connexion — vous voyez les dernières données')}
      </Txt>
      {onRetry ? <Button label={ui.pick('أعد المحاولة', 'Réessayer')} onPress={onRetry} kind="ink" size="sm" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.xl },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  listText: { flex: 1, gap: space.md },
  state: { alignItems: 'center', gap: space.lg, paddingVertical: space.section, paddingHorizontal: space.section },
  stateIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  stateActions: { alignSelf: 'stretch', gap: space.md, marginTop: space.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: radius.field,
    borderWidth: 1,
  },
  bannerText: { flex: 1 },
});
