// قطعٌ تتكرّر في كلِّ شاشة: رأسٌ برتقاليّ، شريطٌ أسود، أزرار، وزرُّ الإضافة.
import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { ScrollView, type StyleProp, StyleSheet, View, type ViewStyle, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type LineName, LineIcon, Press, Wordmark, usePending, useUi } from '@taxo/ui';

import type { Currency, Money, OpenState } from '../api/types';
import { app } from '../config';
import { useThemeSwitch } from '../state/appearance';
import { range } from './format';
import { SIZE, TYPE, useLook } from './look';
import { Cash, N, T } from './text';
import { XMark } from './X';

/** اسمُ التطبيق: علامةُ TAXO وتحتها كلمتُه بأحرفٍ صغيرة */
export function Brand({ size = 19 }: { size?: number }) {
  const ui = useUi();
  const { brand } = app();
  return (
    <View style={styles.brand} accessible accessibilityLabel={`TAXO ${brand}`}>
      <Wordmark size={size} />
      <T as="brandSmall" color={ui.c.onHeader} style={{ fontSize: size * 0.45, lineHeight: size * 0.8, letterSpacing: size * 0.28, marginTop: -size * 0.32 }}>
        {brand}
      </T>
    </View>
  );
}

/** زرٌّ دائريٌّ فوق الرأس البرتقاليّ أو فوق الخريطة — شكلُه 42 ولمسُه 54 */
export function Round({ icon, label, onPress, onMap, dot, flip }: { icon: LineName; label: string; onPress: () => void; onMap?: boolean; dot?: boolean; flip?: boolean }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press onPress={onPress} label={label} style={[styles.round, onMap ? { backgroundColor: ui.c.surface, boxShadow: look.lowShadow } : { backgroundColor: ui.c.headerChip }]}>
      <View style={flip ? styles.flip : null}>
        <LineIcon name={icon} size={21} color={onMap ? ui.c.text : ui.c.onHeader} />
      </View>
      {dot ? <View style={[styles.dot, { backgroundColor: ui.c.headerInk, borderColor: ui.c.accent }]} /> : null}
    </Press>
  );
}

export function ThemeButton() {
  const { dark, flip } = useThemeSwitch();
  return <Round icon={dark ? 'sun' : 'moon'} label={dark ? 'الوضع الفاتح' : 'الوضع الداكن'} onPress={flip} />;
}

/** أرضُ الرأس — تدرّجٌ وزاويتان مدوَّرتان */
export function HeaderGround({ round = SIZE.header, style }: { round?: number; style?: StyleProp<ViewStyle> }) {
  const look = useLook();
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundImage: look.header, boxShadow: look.headerShadow, borderBottomStartRadius: round, borderBottomEndRadius: round }, style]}
    />
  );
}

/** ما في الرأس يقف عند حافّته المدوَّرة — الشريطان يخرجان منها ولا ينزلان فوق الصفحة */
export function HeaderClip({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.clip]}>
      {children}
    </View>
  );
}

/** رأسُ صفحة: رجوعٌ وعنوانٌ والمظهر — وتحته ما يخصّ الصفحة. `end`: أزرارُها قبل المظهر. `plain`: بلا زرّ المظهر (تطبيقُ الكابتن يبدّله من رئيسيّته) */
export function PageHeader({ title, onBack, children, tall, end, plain }: { title?: string; onBack?: () => void; children?: ReactNode; tall?: boolean; end?: ReactNode; plain?: boolean }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.header}>
      <HeaderGround round={36} />
      {/* الشريطان يقفان عند حافّة الرأس، ولا ينزلان فوق الصفحة */}
      <View style={[styles.headerClip, { paddingTop: insets.top, paddingBottom: tall ? 0 : 42 }]}>
      <View style={styles.top}>
        {onBack ? <Round icon="back" label="رجوع" onPress={onBack} /> : null}
        <T as="page" color={ui.c.onHeader} numberOfLines={1} style={styles.pageTitle}>
          {title ?? ''}
        </T>
        {end}
        {plain ? null : <ThemeButton />}
      </View>
      {children}
      </View>
    </View>
  );
}

/** الشريطُ الأسود الذي يركب حافّةَ الرأس */
export function BlackBar({ children, style, float = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; float?: boolean }) {
  const look = useLook();
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: look.bar, borderColor: look.barLine, borderWidth: look.barLine === 'transparent' ? 0 : 1, boxShadow: look.barShadow },
        float ? styles.barFloat : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** قرصُ السهم البرتقاليّ — يُنهي كلَّ شريطٍ أسودَ يُضغط */
export function Go({ size = SIZE.go, icon = 'arrow' }: { size?: number; icon?: LineName }) {
  const ui = useUi();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: ui.scheme === 'dark' ? '#F05A28' : ui.c.accent, alignItems: 'center', justifyContent: 'center' }}>
      <LineIcon name={icon} size={22} color={ui.c.onAccent} />
    </View>
  );
}

interface CtaProps {
  label: string;
  onPress: () => void | Promise<void>;
  /** مبلغٌ في طرفه */
  value?: { money: Money; currency: Currency } | null;
  disabled?: boolean;
  quiet?: boolean;
  testID?: string;
}

/** الزرُّ الأكبر — شكلُ السلّة نفسُه: اسمٌ ومبلغٌ وسهم. ولا يعمل مرّتين والأولى لم تنتهِ */
export function Cta({ label, onPress, value, disabled, quiet, testID }: CtaProps) {
  const ui = useUi();
  const look = useLook();
  const [busy, run] = usePending(onPress);
  return (
    <Press
      testID={testID}
      label={label}
      disabled={disabled || busy}
      onPress={run}
      style={[
        styles.bar,
        quiet ? styles.ctaQuiet : styles.cta,
        quiet
          ? { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }
          : { backgroundColor: look.bar, borderColor: look.barLine, borderWidth: look.barLine === 'transparent' ? 0 : 1, boxShadow: look.barShadow },
      ]}
    >
      <T as={quiet ? 'store' : 'bar'} color={quiet ? ui.c.text : look.onBar} numberOfLines={1} center={quiet} style={styles.grow}>
        {busy ? 'لحظة…' : label}
      </T>
      {value ? <Cash value={value.money} currency={value.currency} size={16} color={look.onBar} /> : null}
      {quiet ? null : <Go />}
    </Press>
  );
}

/** موضعُ الزرّ أسفلَ الصفحة، وتلاشي ما تحته */
export function CtaDock({ children }: { children: ReactNode }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(to top, ${ui.c.ground} 62%, transparent 100%)` }]}
      />
      {children}
    </View>
  );
}
/** حالٌ يقف وسطَ ما بقي من الصفحة — ويُمرَّر حين تضيق */
export function Middle({ children, bottom = 40 }: { children: ReactNode; bottom?: number }) {
  return (
    <ScrollView contentContainerStyle={[styles.middle, { paddingBottom: bottom }]} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

/** ما يُترك أسفلَ المحتوى تحت `CtaDock` */
export const DOCK = 122;

/** زرُّ الإضافة: علامةُ X مدارةٌ زائداً، وشارةُ ما في السلّة منه */
export function AddButton({ name, qty, onPress, from }: { name: string; qty: number; onPress: () => boolean; from?: RefObject<ViewInstance | null> }) {
  const ui = useUi();
  const look = useLook();
  const [turn, setTurn] = useState(0);
  const own = useRef<ViewInstance>(null);
  return (
    <View ref={from ?? own} collapsable={false}>
      <Press
        label={qty > 0 ? `أضف ${name}، في السلة ${qty}` : `أضف ${name}`}
        onPress={() => {
          if (onPress()) setTurn((n) => n + 1);
        }}
        style={[styles.add, { backgroundColor: ui.c.accent, boxShadow: look.addShadow }]}
      >
        <XMark size={20} plus turn={turn} />
        {qty > 0 ? (
          <View style={[styles.badge, { backgroundColor: ui.c.text }]}>
            <N size={11} color={ui.c.ground}>
              {qty}
            </N>
          </View>
        ) : null}
      </Press>
    </View>
  );
}

/** «25–35 د» بنقطته الخضراء، أو «يفتح 10:00»، أو «مغلق الآن» — **المدى من الخادم، واحدٌ في كلِّ شاشة** */
export function Eta({ store }: { store: OpenState }) {
  const ui = useUi();
  const look = useLook();
  if (!store.is_open_now || store.eta_min === null || store.eta_max === null)
    return (
      <T as="time" color={ui.c.muted}>
        {closedText(store)}
      </T>
    );
  return (
    <View style={styles.eta}>
      <View style={[styles.live, { backgroundColor: look.onLine }]} />
      <N size={12.5}>{range(store.eta_min, store.eta_max)}</N>
      <T as="time">د</T>
    </View>
  );
}

export function closedText(store: Pick<OpenState, 'is_open_now' | 'opens_at'>): string {
  return store.opens_at ? `يفتح ${store.opens_at}` : 'مغلق الآن';
}

/** رسمُ التوصيل — وحين يتغيّر بالمسافة يُقال ذلك ولا يُكتب رقمٌ لا نعرفه */
export function Fee({ value, currency, color }: { value: Money | null; currency: Currency; color?: string }) {
  const ui = useUi();
  if (value === null)
    return (
      <T as="small" color={color ?? ui.c.muted}>
        التوصيل حسب المسافة
      </T>
    );
  return (
    <View style={styles.fee}>
      <T as="small" color={color ?? ui.c.muted}>
        التوصيل
      </T>
      <Cash value={value} currency={currency} size={11.5} color={color ?? ui.c.accentText} />
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { direction: 'ltr', alignItems: 'flex-start' },
  middle: { flexGrow: 1, justifyContent: 'center', paddingTop: 24 },
  clip: { overflow: 'hidden', borderBottomStartRadius: SIZE.header, borderBottomEndRadius: SIZE.header },
  header: { zIndex: 2 },
  headerClip: { overflow: 'hidden', borderBottomStartRadius: 36, borderBottomEndRadius: 36 },
  flip: { transform: [{ scaleX: -1 }] },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, end: 9, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  top: { height: SIZE.top, paddingTop: 8, paddingHorizontal: SIZE.page, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pageTitle: { flex: 1, paddingStart: 4 },
  bar: { height: SIZE.bar, borderRadius: SIZE.bar / 2, flexDirection: 'row', alignItems: 'center', gap: 10 },
  barFloat: { marginTop: -SIZE.bar / 2, marginHorizontal: SIZE.page, zIndex: 3 },
  cta: { paddingStart: 24, paddingEnd: 6 },
  ctaQuiet: { justifyContent: 'center', paddingHorizontal: 20 },
  grow: { flex: 1 },
  dock: { position: 'absolute', start: 0, end: 0, bottom: 0, paddingTop: 26, paddingHorizontal: SIZE.page, gap: 10 },
  add: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -5, end: -5, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  eta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  live: { width: 7, height: 7, borderRadius: 4 },
  fee: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

export { TYPE };
