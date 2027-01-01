// **هيكلُ الشاشة** — الرأسُ البرتقاليّ واللوحُ الصاعد. من لوحة ج المعتمدة (`.hbg` `.sht`). والشريطُ السفليُّ العائم في `bar.tsx`.

import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Keyboard, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { elevation, motion, radius, space } from '@taxo/core';

import { useAppFront } from './front';
import { LineIcon } from './Icon';
import { useOwnKeyboard } from './keyboard';
import { onOpeningPlaying, openingPlaying, openingTarget } from './opening-target';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

/** **ستارةٌ تحت الساعة والبطاريّة** (أمرُ المالك ٢٩/١٢ البند ١٠) — لصفحةٍ بلا رأسٍ ثابت: ما يُمرَّر لا يمرّ تحتهما نصّاً على نصّ */
export function StatusScrim() {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" testID="status-scrim" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: ui.c.ground, zIndex: 5 }} />;
}

/** الرأسُ البرتقاليّ: تدرّجٌ بثلاث محطّاتٍ وزاويتان سفليّتان مدوَّرتان — **أخفتُ ليلاً** (إصلاحُ ج الأوّل)، والنصُّ فوقه داكنٌ دائماً */
export function OrangeHeader({
  children,
  testID,
  art,
  flush = false,
}: {
  children: ReactNode;
  testID?: string;
  /** فنٌّ خلف المحتوى وفوق التدرّج (مشهدُ «أضواء المدينة» في الرئيسيّتَين) — يملأ الرأسَ ولا يأخذ لمسة */
  art?: ReactNode;
  /** بلا حشوةٍ سفليّة: صاحبُ الرأس يحسب أسفلَه بنفسه (المشهدُ يُثبَّت بالحافّة السفلى) */
  flush?: boolean;
}) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [from, mid, to] = ui.c.header;
  return (
    <View
      testID={testID}
      // حافّةُ رأس الرئيسيّة — إليها ترتفع أرضُ الافتتاحيّة
      onLayout={testID === 'home-header' ? (event) => (openingTarget.header = event.nativeEvent.layout.height) : undefined}
      style={[styles.header, flush ? styles.flush : null, { paddingTop: insets.top + space.md, elevation: elevation.raised }]}
    >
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
      {art}
      {children}
    </View>
  );
}

// **الطلبُ الوارد يعلو كلَّ لوح** — النافذةُ (`Modal`) تُرسم فوق التطبيق كلِّه، فلوحٌ مفتوحٌ في الرئيسيّة كان يغطّي بطاقةَ الطلب.
// يكتبه غلافُ الكابتن (`Shell`) ما دام طلبٌ معروضاً، ولا يبقى مرسوماً إلا لوحُ الطلب نفسِه (`urgent`)؛ وغيرُه يعود كما كان إن مضى.
let sheetsHeld = false;
const heldListeners = new Set<() => void>();
export function holdSheets(on: boolean): void {
  if (sheetsHeld === on) return;
  sheetsHeld = on;
  heldListeners.forEach((listener) => listener());
}
const subscribeHeld = (listener: () => void) => {
  heldListeners.add(listener);
  return () => {
    heldListeners.delete(listener);
  };
};
const readHeld = () => sheetsHeld;

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testID?: string;
  /** محتوىً يُمرَّر — للألواح التي فيها خاناتُ كتابة */
  scroll?: boolean;
  /** `false`: لمسُ الستار لا يُغلق — لورقةٍ تُعرض مرّةً واحدةً فلا تُحذف بلمسةٍ عارضة (ورقةُ الترحيب). زرُّ الرجوع يبقى مخرجاً */
  veilCloses?: boolean;
  /** من الطلب نفسِه أو الرحلة — لا يحجبه وصولُ طلب */
  urgent?: boolean;
}

/** لوحٌ يصعد من الأسفل — يُغلق بزرّ الرجوع، وبلمس الستار، وبزرّ الإغلاق؛ **ثلاثةُ مخارج** */
/** كم لوحاً مفتوحاً الآن — بطاقةٌ تظهر وحدَها لا تأتي فوق غيرها (`EmailCard`) */
let openSheets = 0;
export const sheetsOpen = (): number => openSheets;

export function Sheet({ open, onClose, title, children, testID, scroll = true, veilCloses = true, urgent = false }: SheetProps) {
  const waiting = useSyncExternalStore(onOpeningPlaying, openingPlaying, openingPlaying);
  const held = (useSyncExternalStore(subscribeHeld, readHeld, readHeld) || waiting) && !urgent;
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // **لوحةُ المفاتيح ترفع اللوح** (ظهر على S21 — 2100: غطّت الخانةَ التي يُكتب فيها): النافذةُ شفّافةُ الحوافّ فلا تنكمش وحدَها
  // وأندرويد يعطي ارتفاعَها **فوق شريط التنقّل** — فيُضاف الشريطُ، وإلا غطّت اللوحةُ أسفلَ اللوح بقدره (ظهر على S21 — 2104)
  const [shown, setKeyboard] = useState(0);
  const keyboard = shown > 0 ? shown + insets.bottom : 0;
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => setKeyboard(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    openSheets += 1;
    return () => {
      openSheets -= 1;
    };
  }, [open]);
  const at = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(open);
  useOwnKeyboard(mounted);
  const wanted = useRef(open);
  wanted.current = open;
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(at, {
      toValue: open ? 1 : 0,
      duration: open ? motion.base : motion.fast,
      easing: Easing.bezier(...motion.ease),
      useNativeDriver: true,
    }).start(() => {
      // **وإن قُطعت الحركةُ فالمقصودُ يحكم لا اكتمالُها** — من أُعيد فتحُه لا يُطوى
      if (!wanted.current) setMounted(false);
    });
  }, [at, open]);
  // **أُغلق وهو محجوبٌ بطلبٍ وارد ⇒ يُطوى في الحال** (S21، ٢/١/٢٠٢٧): الحجبُ يزيل رسمَه فتنقطع حركةُ إغلاقه، فكان يبقى «مفتوحاً» ويعود فوق الرحلة بعد قبولها
  useEffect(() => {
    if (open || !held) return;
    at.stopAnimation();
    at.setValue(0);
    setMounted(false);
  }, [at, open, held]);
  // **لا يظهر ولا يتبدّل ما فيه والتطبيقُ غائب** (`front.ts`): يُرسم أوّلَ مرّةٍ وهو ظاهر، ويبقى محتواه على آخر ما رُسم حتى يعود، فيتبدّل مرّةً واحدة
  const front = useAppFront();
  const appeared = useRef(false);
  const last = useRef({ title, children });
  if (front) last.current = { title, children };
  if (!mounted) appeared.current = false;
  else if (front) appeared.current = true;
  if (!mounted || held || !appeared.current) return null;
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: ui.c.veil, opacity: at }]}>
        {veilCloses ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={ui.pick('إغلاق', 'Fermer')}
          />
        ) : null}
      </Animated.View>
      <Animated.View
        testID={testID}
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            backgroundColor: ui.c.surface,
            direction: ui.direction,
            bottom: keyboard,
            maxHeight: height - keyboard - insets.top - space.xxl,
            paddingBottom: keyboard > 0 ? space.xxl : Math.max(insets.bottom, space.xxl),
            transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [480, 0] }) }],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: ui.c.line }]} />
        {last.current.title ? (
          <View style={styles.sheetHead}>
            {/* سطران: عنوانٌ يحمل اسماً طويلاً لا يُقصّ (ظهر على S21 — 2104: «تأكيد شراء TAXO X30 — ش…») */}
            <Txt v="title" style={styles.sheetTitle} numberOfLines={2}>
              {last.current.title}
            </Txt>
            <Press testID={testID ? `${testID}-close` : undefined} onPress={onClose} label={ui.pick('إغلاق', 'Fermer')} style={[styles.sheetClose, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name="close" size={18} />
            </Press>
          </View>
        ) : null}
        {/* **كلُّ لوحٍ يُمرَّر** إلا ما فيه قائمةٌ تتمرّر بنفسها (`scroll={false}`) — ما علا على الشاشة أو على ما بقي فوق لوحة المفاتيح لا يُقصّ. ظهر على
            S21 (2205): زرُّ حفظ الطرد تحت الشاشة ولا طريقَ إليه، لأن من كتب اللوحَ نسي أن يطلب التمرير */}
        {scroll ? (
          <ScrollView style={styles.sheetScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {last.current.children}
          </ScrollView>
        ) : (
          last.current.children
        )}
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
  flush: { paddingBottom: 0 },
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
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
