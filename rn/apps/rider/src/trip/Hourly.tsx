// **بالساعة** — كتلةُ `screens/t2/HourlyT2.tsx` في التذكرة: العدّادُ بين ساعةٍ وسقف السوق، وسعرُ الساعة وكيلومتراتُها، ومن أين يُدفع
// المحجوز. **ولا مالَ يُحسب هنا**: كلُّ ضغطةٍ تسأل الخلفية (`useConfirmRide`).

import { StyleSheet, View } from 'react-native';
import { elevation, fonts, space } from '@taxo/core';
import { LineIcon, Press, Txt, useUi } from '@taxo/ui';

import type { RideEstimate, RideHourly } from '@/api/types';
import { hoursLabel } from '@/lib/hourly';
import { tr } from '@/lib/i18n';
import { digits, formatMoney } from '@/lib/utils';

import { Choice, Head } from './kit';

export function HourlyBlock({ estimate, draft, currency, onChange }: { estimate: RideEstimate | null; draft: RideHourly; currency: string | null; onChange: (next: RideHourly) => void }) {
  const ui = useUi();
  const max = estimate?.hourly_max_hours ?? null;
  const rate = estimate?.hourly_rate ?? null;
  const km = estimate?.hourly_km_per_hour ?? null;
  const less = draft.hours <= 1;
  const more = max === null || draft.hours >= max;
  return (
    <View style={styles.root} testID="trip-hourly">
      <View style={[styles.card, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
        <View style={styles.row}>
          <Txt style={styles.label}>{tr('الساعات')}</Txt>
          <Press testID="hourly-less" disabled={less} onPress={() => onChange({ ...draft, hours: draft.hours - 1 })} label={tr('ساعةٌ أقل')} style={[styles.step, { backgroundColor: ui.c.sunken, opacity: less ? 0.4 : 1 }]}>
            <View style={[styles.minus, { backgroundColor: ui.c.text }]} />
          </Press>
          <Txt style={styles.count} testID="hourly-count">
            {digits(String(draft.hours))}
          </Txt>
          <Press testID="hourly-more" disabled={more} onPress={() => onChange({ ...draft, hours: draft.hours + 1 })} label={tr('ساعةٌ أكثر')} style={[styles.step, { backgroundColor: ui.c.sunken, opacity: more ? 0.4 : 1 }]}>
            <LineIcon name="plus" size={18} />
          </Press>
        </View>
        <Txt color={ui.c.muted} style={styles.note} testID="hourly-rate">
          {rate !== null && km !== null ? tr('{0} للساعة شاملةً {1} كم — وما زاد بالتعرفة العاديّة', { 0: formatMoney(rate, currency ?? undefined), 1: km }) : tr('نقرأ سعرَ الساعة…')}
        </Txt>
        {max !== null ? (
          <Txt color={ui.c.muted} style={styles.note}>
            {`${tr('حتى')} ${hoursLabel(max)} ${tr('في الطلب الواحد.')}`}
          </Txt>
        ) : null}
      </View>
      <Head text={tr('دفعُ الساعات المحجوزة')} />
      <Choice testID="hourly-wallet" on={draft.prepay === 'wallet'} icon="wallet" title={tr('من المحفظة عند البدء')} hint={tr('تُخصم كاملةً لحظةَ يبدأ الكابتن الرحلة')} onPress={() => onChange({ ...draft, prepay: 'wallet' })} />
      <Choice testID="hourly-cash" on={draft.prepay === 'cash'} icon="cash" title={tr('نقداً للكابتن عند البدء')} hint={tr('تسلّمها له بيدك قبل الانطلاق')} onPress={() => onChange({ ...draft, prepay: 'cash' })} />
      <Txt color={ui.c.muted} style={styles.note}>
        {tr('بلا محطاتٍ تُضاف — تقول وجهاتِك للكابتن في الطريق. وما زاد على الساعات يُدفع في النهاية كأيِّ رحلة.')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 10, gap: space.md },
  card: { borderRadius: 20, padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  step: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  minus: { width: 14, height: 2.2, borderRadius: 2 },
  count: { minWidth: 34, textAlign: 'center', fontFamily: fonts.num, fontSize: 24, lineHeight: 31 },
  note: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
});
