// ثلاثةُ أرقامٍ في سطر: كم طلباً، وكم مالاً، وكم لم يكتمل.
import { StyleSheet, View } from 'react-native';
import { useUi } from '@taxo/ui';

import { amount, sign } from '@taxo/delivery/kit/format';
import { useLook } from '@taxo/delivery/kit/look';
import { N, T } from '@taxo/delivery/kit/text';

import type { SalesReport } from '../api/types';

export const orderWord = (count: number) => (count === 1 ? 'طلب' : count === 2 ? 'طلبان' : count > 10 || count === 0 ? 'طلباً' : 'طلبات');

export function Sums({ report }: { report: SalesReport }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={[styles.sums, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <Three value={String(report.totals.orders)} word={orderWord(report.totals.orders)} />
      <Three value={amount(report.totals.subtotal)} word={sign(report.currency)} />
      <Three value={String(report.not_delivered)} word="لم يكتمل" />
    </View>
  );
}

export function Three({ value, word, color, soft, size = 21 }: { value: string; word: string; color?: string; soft?: string; size?: number }) {
  const ui = useUi();
  return (
    <View style={styles.one} accessible accessibilityLabel={`${value} ${word}`}>
      <N size={size} color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </N>
      <T as="small" color={soft ?? ui.c.muted} numberOfLines={1}>
        {word}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  sums: { minHeight: 86, borderRadius: 28, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  one: { flex: 1, alignItems: 'center' },
});
