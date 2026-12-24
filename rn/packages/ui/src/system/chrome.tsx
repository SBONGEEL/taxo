// **هيكلُ الشاشة** — الرأسُ البرتقاليّ، والشريطُ السفليُّ العائم، واللوحُ الصاعد. من لوحة ج المعتمدة (`.hbg` `.tb` `.sht`).

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { elevation, motion, radius, space, touch } from '@taxo/core';

import { LineIcon, type LineName } from './Icon';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

/** الرأسُ البرتقاليّ: تدرّجٌ بثلاث محطّاتٍ وزاويتان سفليّتان مدوَّرتان — **أخفتُ ليلاً** (إصلاحُ ج الأوّل)، والنصُّ فوقه داكنٌ دائماً */
export function OrangeHeader({ children, testID }: { children: ReactNode; testID?: string }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [from, mid, to] = ui.c.header;
  return (
    <View testID={testID} style={[styles.header, { paddingTop: insets.top + space.md, elevation: elevation.raised }]}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          {/* 160° في اللوحة: من أعلى البداية إلى أسفل النهاية */}
          <LinearGradient id="taxo-header" x1="0.15" y1="0" x2="0.85" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="0.46" stopColor={mid} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#taxo-header)" />
      </Svg>
      {children}
    </View>
  );
}

export interface BarTab {
  key: string;
  label: string;
  icon: LineName;
  /** التبويبُ الأوسطُ المرفوع — «الرئيسيّة»: دائرةٌ برتقاليّةٌ في التطبيقَين وفي الوضعَين (إصلاحُ ج السادس) */
  home?: boolean;
}

interface FloatBarProps {
  tabs: readonly BarTab[];
  active: string;
  onSelect: (key: string) => void;
}

/** الشريطُ السفليُّ العائم — **ثابتٌ في مكانه** (شرطُ المالك)، ويرتفع عن حافّة إيماءات الهاتف */
export function FloatBar({ tabs, active, onSelect }: FloatBarProps) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.barWrap, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
      {/* ما تحت الشريط يذوب في لون الصفحة (`.tbf`) — فلا يُقرأ نصٌّ من خلفه */}
      <Svg pointerEvents="none" style={styles.barFade} preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id="taxo-bar-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={ui.c.bg} stopOpacity={0} />
            <Stop offset="0.48" stopColor={ui.c.bg} stopOpacity={1} />
            <Stop offset="1" stopColor={ui.c.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="10" height="10" fill="url(#taxo-bar-fade)" />
      </Svg>
      <View
        accessibilityRole="tablist"
        style={[styles.bar, { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.floating }]}
      >
        {tabs.map((tab) => {
          const on = tab.key === active;
          return (
            <Press
              key={tab.key}
              testID={`tab-${tab.key}`}
              role="tab"
              selected={on}
              label={tab.label}
              onPress={() => onSelect(tab.key)}
              outerStyle={styles.tabOuter}
              style={styles.tab}
            >
              {tab.home ? (
                <View style={[styles.homeKnob, { backgroundColor: ui.c.accent, borderColor: ui.c.bg }]}>
                  <LineIcon name={tab.icon} color={ui.c.onAccent} filled />
                </View>
              ) : (
                <LineIcon name={tab.icon} color={on ? ui.c.accentText : ui.c.muted} />
              )}
              <Txt v="tab" color={tab.home || on ? ui.c.text : ui.c.muted} numberOfLines={1} style={tab.home ? styles.homeLabel : null}>
                {tab.label}
              </Txt>
              {on && !tab.home ? <View style={[styles.tabDot, { backgroundColor: ui.c.accent }]} /> : null}
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/** ما تتركه الشاشةُ أسفلَها كي لا يغطّي الشريطُ آخرَ ما فيها */
export function useBarClearance(): number {
  const insets = useSafeAreaInsets();
  return touch.bar + Math.max(insets.bottom, space.lg) + space.section;
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testID?: string;
}

/** لوحٌ يصعد من الأسفل — يُغلق بزرّ الرجوع، وبلمس الستار، وبزرّ الإغلاق؛ **ثلاثةُ مخارج** */
export function Sheet({ open, onClose, title, children, testID }: SheetProps) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const at = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(at, {
      toValue: open ? 1 : 0,
      duration: open ? motion.base : motion.fast,
      easing: Easing.bezier(...motion.ease),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [at, open]);
  if (!mounted) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: ui.c.veil, opacity: at }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={ui.pick('إغلاق', 'Fermer')}
        />
      </Animated.View>
      <Animated.View
        testID={testID}
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            backgroundColor: ui.c.surface,
            direction: ui.direction,
            paddingBottom: Math.max(insets.bottom, space.xxl),
            transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [480, 0] }) }],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: ui.c.line }]} />
        {title ? (
          <View style={styles.sheetHead}>
            <Txt v="title" style={styles.sheetTitle} numberOfLines={1}>
              {title}
            </Txt>
            <Press testID={testID ? `${testID}-close` : undefined} onPress={onClose} label={ui.pick('إغلاق', 'Fermer')} style={[styles.sheetClose, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name="close" size={18} />
            </Press>
          </View>
        ) : null}
        {children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomLeftRadius: radius.header,
    borderBottomRightRadius: radius.header,
    overflow: 'hidden',
    paddingHorizontal: space.page,
    paddingBottom: space.xxl,
  },
  barWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.page },
  bar: { height: touch.bar, borderRadius: radius.bar, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, borderWidth: StyleSheet.hairlineWidth },
  barFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 124 },
  tabOuter: { flex: 1 },
  tab: { height: touch.bar, alignItems: 'center', justifyContent: 'center', gap: space.xs },
  homeKnob: {
    position: 'absolute',
    top: -22,
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeLabel: { marginTop: 30 },
  tabDot: { position: 'absolute', bottom: 6, width: 4, height: 4, borderRadius: 2 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: space.xxl,
    paddingTop: space.lg,
    elevation: elevation.floating,
  },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: space.lg },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.lg },
  sheetTitle: { flex: 1 },
  sheetClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
