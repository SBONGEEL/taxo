// **اللبناتُ الأولى** — نصٌّ، وضغطة، وزرّ، وبطاقة، وشريحة، وسطرُ قائمة. كلُّ شاشةٍ تُبنى منها، ولا لونَ ولا قياسَ يُكتب خارج الرموز.

import { type ReactNode, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextProps,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { type TextVariant, elevation, fonts, motion, radius, space, tapHaptic, touch, typeScale } from '@taxo/core';

import { LineIcon, type LineName } from './Icon';
import { useUi } from './theme';

interface TxtProps extends TextProps {
  v?: TextVariant;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
}

/** النصّ — الوزنُ من عائلة الخطّ، والأرقامُ (`num`/`numLg`) بخطّ الهويّة ولاتينيّةٌ دائماً */
export function Txt({ v = 'body', color, center, style, ...rest }: TxtProps) {
  const ui = useUi();
  const t = typeScale[v];
  // **بحجم الخطّ المرسوم لا بحجم صنفه** (أمرُ المالك ٢٩/١٢ البند ٩): نصٌّ كبّره موضعُه أو إعدادُ الخطّ الكبير كانت حشوتُه أقصرَ من ذيله
  const drawn = Math.round((StyleSheet.flatten(style)?.fontSize ?? t.size) * Math.max(1, ui.textScale));
  const tail = Math.ceil(drawn * 0.34);
  const big = ui.textScale > 1 ? scaled(StyleSheet.flatten([{ fontSize: t.size, lineHeight: t.line }, style]) ?? {}, ui.textScale) : null;
  return (
    <Text
      {...rest}
      style={[
        { fontFamily: fonts[t.font], fontSize: t.size, lineHeight: t.line, color: color ?? ui.c.text },
        // ذيولُ الحروف (ع ح ج ق) تنزل تحت صندوق السطر الأخير فيقصّها أندرويد عند حافّة النصّ (ظهر على S21 في 2083):
        // حشوةٌ تحتيّةٌ تُدخل الذيلَ في حدود النصّ، وهامشٌ سالبٌ بقدرها يُبقي التخطيطَ كما هو. **وبقدر الخطّ لا ثابتة**: نقطتان لم
        // تكفيا عنواناً بحجم 19 — «بيع» ظهرت مقصوصةَ العين على S21 في 2186
        { paddingBottom: tail, marginBottom: -tail },
        center ? styles.center : null,
        style,
        big,
      ]}
    />
  );
}

/** «نص كبير»: المقاسُ والسطرُ معاً — وإلا قُصّ النصُّ في سطرٍ لم يكبر */
function scaled(own: TextStyle, by: number): TextStyle {
  return { fontSize: Math.round((own.fontSize ?? 15) * by), lineHeight: own.lineHeight === undefined ? undefined : Math.round(own.lineHeight * by) };
}

interface PressProps {
  onPress?: () => void | Promise<void>;
  disabled?: boolean;
  label?: string;
  role?: 'button' | 'tab' | 'switch' | 'link' | 'radio' | 'checkbox';
  selected?: boolean;
  checked?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** موضعُه بين إخوته (`flex`، `alignSelf`) — على الغلاف الخارجيّ، و`style` لشكله */
  outerStyle?: StyleProp<ViewStyle>;
  /** نقرةُ اهتزازٍ عند اللمس — الزرُّ الرئيسيُّ وحدَه */
  haptic?: boolean;
  children: ReactNode;
}

/** ما كان الزرُّ يعمل فيه — **الضغطةُ الثانيةُ لا تُنفَّذ والأولى لم تنتهِ** (أمرُ المالك ٢٤/١٢: «ضغطُ الزرّ مرّتين») */
export function usePending(onPress: PressProps['onPress']): [boolean, () => void] {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const run = useCallback(() => {
    if (busy.current || onPress === undefined) return;
    const result = onPress();
    if (result instanceof Promise) {
      busy.current = true;
      setPending(true);
      void result.finally(() => {
        busy.current = false;
        setPending(false);
      });
    }
  }, [onPress]);
  return [pending, run];
}

/** سطحٌ يُضغط: ينكمش قليلاً تحت الإصبع (`.pr`) — حركةٌ على الخيط الأصليّ لا تُبطئ هاتفاً ضعيفاً */
export function Press({ onPress, disabled, label, role = 'button', selected, checked, testID, style, outerStyle, haptic, children }: PressProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const [, run] = usePending(onPress);
  const to = (value: number) =>
    Animated.timing(scale, {
      toValue: value,
      duration: motion.press,
      easing: Easing.bezier(0.3, 0.7, 0.3, 1),
      useNativeDriver: true,
    }).start();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled === true, selected, checked }}
      disabled={disabled}
      style={outerStyle}
      onPress={run}
      onPressIn={() => {
        if (haptic) tapHaptic();
        to(motion.pressScale);
      }}
      onPressOut={() => to(1)}
      hitSlop={6}
    >
      <Animated.View style={[style, { transform: [{ scale }] }, disabled ? styles.disabled : null]}>{children}</Animated.View>
    </Pressable>
  );
}

export type ButtonKind = 'primary' | 'ink' | 'soft' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress?: () => void | Promise<void>;
  kind?: ButtonKind;
  size?: 'lg' | 'md' | 'sm';
  icon?: LineName;
  disabled?: boolean;
  /** يُظهر الدوّارة من الخارج — والزرُّ يُظهرها وحدَه ما دام `onPress` لم ينتهِ */
  busy?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, kind = 'primary', size = 'lg', icon, disabled, busy, testID, style }: ButtonProps) {
  const ui = useUi();
  const [pending, run] = usePending(onPress);
  const working = busy === true || pending;
  const paint = {
    primary: { bg: ui.c.accent, fg: ui.c.onAccent, border: 'transparent' },
    ink: { bg: ui.c.ink, fg: ui.c.onInk, border: ui.c.inkBorder },
    soft: { bg: ui.c.sunken, fg: ui.c.text, border: 'transparent' },
    ghost: { bg: 'transparent', fg: ui.c.text, border: ui.c.line },
    danger: { bg: ui.c.danger, fg: ui.c.onDanger, border: 'transparent' },
  }[kind];
  const height = size === 'lg' ? touch.primary : size === 'md' ? touch.button : touch.min;
  // **النموُّ في الصفّ للغلاف الخارجيّ لا للزرّ نفسِه**: `flex` على الداخليّ ينمو عموديّاً فيمحو ارتفاعَه (ظهر على S21 — 2201: زرُّ الجولة خطٌّ رفيع)
  const { flex, flexGrow, flexBasis, ...own } = StyleSheet.flatten(style) ?? {};
  return (
    <Press
      testID={testID}
      onPress={working ? undefined : run}
      disabled={disabled}
      haptic={kind === 'primary' && !working}
      label={label}
      style={[
        styles.button,
        { height, backgroundColor: paint.bg, borderColor: paint.border, borderRadius: size === 'sm' ? radius.chip : radius.button },
        kind === 'primary' && disabled !== true ? { elevation: elevation.raised, shadowColor: ui.c.accent } : null,
        own,
      ]}
      outerStyle={{ flex, flexGrow, flexBasis }}
    >
      {working ? (
        <ActivityIndicator color={paint.fg} />
      ) : (
        <>
          {icon ? <LineIcon name={icon} size={size === 'sm' ? 18 : 22} color={paint.fg} /> : null}
          {/* عنوانٌ أطولُ من الزرّ يصغر قليلاً ولا يُقصّ بثلاث نقاط (ظهر على S21 — 2104: «اشترك في TAXO X1 — يو…») */}
          <Txt
            v={size === 'sm' ? 'label' : size === 'md' ? 'bodyStrong' : 'title'}
            color={paint.fg}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={styles.buttonLabel}
          >
            {label}
          </Txt>
        </>
      )}
    </Press>
  );
}

interface IconButtonProps {
  icon: LineName;
  label: string;
  onPress?: () => void | Promise<void>;
  /** فوق الرأس البرتقاليّ */
  onHeader?: boolean;
  testID?: string;
}

/** زرٌّ دائريٌّ بأيقونة — **اسمُه يُقرأ لقارئ الشاشة** */
export function IconButton({ icon, label, onPress, onHeader, testID }: IconButtonProps) {
  const ui = useUi();
  return (
    <Press
      testID={testID}
      onPress={onPress}
      label={label}
      style={[styles.iconButton, { backgroundColor: onHeader ? ui.c.headerChip : ui.c.sunken }]}
    >
      <LineIcon name={icon} color={onHeader ? ui.c.onHeader : ui.c.text} />
    </Press>
  );
}

export function Card({ children, style, flat }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean }) {
  const ui = useUi();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent' },
        flat ? null : { elevation: elevation.card },
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
}

export function Chip({ label, selected, onPress, testID }: ChipProps) {
  const ui = useUi();
  return (
    <Press
      testID={testID}
      onPress={onPress}
      role="tab"
      selected={selected === true}
      label={label}
      style={[styles.chip, { backgroundColor: selected ? ui.c.accent : ui.c.sunken }]}
    >
      <Txt v="label" color={selected ? ui.c.onAccent : ui.c.text}>
        {label}
      </Txt>
    </Press>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  /** ما يسبق العنوان (أيقونة أو صورة) */
  leading?: ReactNode;
  /** قيمةٌ في الطرف (رقم، حالة) */
  value?: string;
  onPress?: () => void | Promise<void>;
  /** خطٌّ فاصلٌ تحته */
  divider?: boolean;
  testID?: string;
}

/** سطرُ قائمة — كلُّه هدفُ لمس، وسهمُه يتبع اتّجاهَ القراءة */
export function Row({ title, subtitle, leading, value, onPress, divider, testID }: RowProps) {
  const ui = useUi();
  const body = (
    <View style={[styles.row, divider ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ui.c.line } : null]}>
      {leading ? <View style={styles.rowLead}>{leading}</View> : null}
      <View style={styles.rowText}>
        <Txt v="bodyStrong" numberOfLines={1}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt v="caption" color={ui.c.muted} numberOfLines={2}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt v="label" color={ui.c.muted}>
          {value}
        </Txt>
      ) : null}
      {onPress ? <LineIcon name="forward" size={18} color={ui.c.muted} /> : null}
    </View>
  );
  if (onPress === undefined) return body;
  return (
    <Press testID={testID} onPress={onPress} label={subtitle ? `${title}، ${subtitle}` : title}>
      {body}
    </Press>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  disabled: { opacity: 0.45 },
  buttonLabel: { flexShrink: 1 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    paddingHorizontal: space.xxl,
    borderWidth: 1,
  },
  iconButton: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.card, padding: space.xxl, borderWidth: StyleSheet.hairlineWidth, gap: space.lg },
  chip: { height: 40, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: touch.button, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  rowLead: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
});
