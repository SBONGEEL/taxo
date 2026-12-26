import { type StyleProp, StyleSheet, Text, type TextProps, type TextStyle, View } from 'react-native';
import { fonts } from '@taxo/core';
import { useUi } from '@taxo/ui';

import type { Currency, Money } from '../api/types';
import { amount, ltr, sign } from './format';
import { TYPE, type TypeName } from './look';

interface Props extends TextProps {
  as?: TypeName;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
}

/** نصٌّ بدوره في اللوحة — وذيولُ الحروف لا تُقصّ */
export function T({ as = 'body', color, center, style, ...rest }: Props) {
  const ui = useUi();
  return (
    <Text
      // لغةُ التطبيق عربيّةٌ والأرقامُ لاتينيّة؛ والتكبيرُ من إعداد الهاتف محترمٌ إلى حدٍّ لا يكسر البطاقات
      maxFontSizeMultiplier={1.25}
      {...rest}
      style={[TYPE[as], styles.tail, { color: color ?? ui.c.text }, center ? styles.center : null, style]}
    />
  );
}

/** رقمٌ بخطّ الهويّة */
export function N({ size = 14, color, style, ...rest }: Omit<Props, 'as' | 'center'> & { size?: number }) {
  const ui = useUi();
  return (
    <Text
      maxFontSizeMultiplier={1.25}
      {...rest}
      style={[styles.num, { fontSize: size, lineHeight: size * 1.4, color: color ?? ui.c.text }, style]}
    />
  );
}

/** «3.50 د.أ» */
export function Cash({ value, currency, size = 14, color, plus }: { value: Money; currency: Currency; size?: number; color?: string; plus?: boolean }) {
  const unit = Math.max(11, size * 0.82);
  return (
    <View style={styles.cash} accessible accessibilityLabel={`${amount(value)} ${sign(currency)}`}>
      <N size={size} color={color}>{ltr(`${plus ? '+' : ''}${amount(value).replace('-', '−')}`)}</N>
      <T as="small" color={color} style={{ fontSize: unit, lineHeight: Math.max(TYPE.small.lineHeight, Math.ceil(unit * 1.6)) }}>
        {sign(currency)}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  tail: { paddingBottom: 3, marginBottom: -3 },
  center: { textAlign: 'center' },
  num: { fontFamily: fonts.num, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  cash: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
