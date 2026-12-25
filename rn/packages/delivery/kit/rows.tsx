// صفوفُ القوائم والبطاقات التي تتكرّر في السلّة والطلبات والحساب.
import { Children, Fragment, type ReactNode } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { type LineName, LineIcon, Press, useUi } from '@taxo/ui';

import type { Currency, Money } from '../api/types';
import { type ArtName, Mark, type MarkName } from './icons';
import { useLook } from './look';
import { Cash, T } from './text';
import { Plate } from './X';

/** بطاقةٌ صفوفُها مفصولةٌ بخطّ */
export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ui = useUi();
  const look = useLook();
  const rows = Children.toArray(children);
  return (
    <View style={[styles.panel, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }, style]}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={{ height: 1, backgroundColor: ui.c.line }} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export function Head({ children }: { children: string }) {
  return (
    <T as="sub" accessibilityRole="header" style={styles.head}>
      {children}
    </T>
  );
}

export type IconName = { line: LineName } | { mark: MarkName };

export function Icon({ of, size = 20, color }: { of: IconName; size?: number; color?: string }) {
  return 'line' in of ? <LineIcon name={of.line} size={size} color={color} /> : <Mark name={of.mark} size={size} color={color} />;
}

interface LineProps {
  icon?: IconName;
  picture?: { uri: string | null; art: ArtName };
  title: string;
  note?: string;
  /** ما تقوله الملاحظةُ خبرٌ سيّئ */
  bad?: boolean;
  end?: ReactNode;
  onPress?: () => void;
  /** صفٌّ وحدَه في بطاقته */
  alone?: boolean;
}

export function Line({ icon, picture, title, note, bad, end, onPress, alone }: LineProps) {
  const ui = useUi();
  const look = useLook();
  const body = (
    <View style={[styles.line, picture ? styles.tall : null, alone ? [styles.alone, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }] : null]}>
      {picture ? (
        <Plate uri={picture.uri} art={picture.art} size={56} line={ui.c.line} />
      ) : icon ? (
        <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
          <Icon of={icon} />
        </View>
      ) : null}
      <View style={styles.text}>
        <T as="row" numberOfLines={2}>
          {title}
        </T>
        {note ? (
          <T as="small" color={bad ? ui.c.danger : ui.c.muted} numberOfLines={2}>
            {note}
          </T>
        ) : null}
      </View>
      {end}
      {onPress ? <LineIcon name="forward" size={18} color={ui.c.muted} /> : null}
    </View>
  );
  return onPress ? (
    <Press onPress={onPress} label={note ? `${title}، ${note}` : title}>
      {body}
    </Press>
  ) : (
    body
  );
}

interface TotalsProps {
  subtotal: Money;
  delivery: Money;
  service: Money;
  total: Money;
  currency: Currency;
  label?: string;
}

/** الحسابُ سطراً سطراً — **كلُّها كما كتبها الخادم**، ورسمُ الخدمة لا يُخفى إن وُجد */
export function Totals({ subtotal, delivery, service, total, currency, label = 'المجموع' }: TotalsProps) {
  const ui = useUi();
  const look = useLook();
  const row = (name: string, value: Money) => (
    <View style={styles.sum}>
      <T as="chip" color={ui.c.muted}>
        {name}
      </T>
      <Cash value={value} currency={currency} size={14} />
    </View>
  );
  return (
    <View style={[styles.totals, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {row('الأصناف', subtotal)}
      {row('التوصيل', delivery)}
      {/^0*(\.0*)?$/.test(service) ? null : row('الخدمة', service)}
      <View style={[styles.sum, styles.all, { borderTopColor: ui.c.line }]}>
        <T as="sub">{label}</T>
        <Cash value={total} currency={currency} size={19} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 28, paddingHorizontal: 14, paddingVertical: 4 },
  head: { marginTop: 16, marginBottom: 8, marginHorizontal: 4 },
  line: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  tall: { minHeight: 76, paddingVertical: 9 },
  alone: { borderRadius: 26, paddingHorizontal: 14, paddingVertical: 9 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  totals: { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 12 },
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  all: { borderTopWidth: 1, marginTop: 7, paddingTop: 10 },
});
