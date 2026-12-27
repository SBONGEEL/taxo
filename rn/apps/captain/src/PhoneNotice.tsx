// **«أكّد رقم هاتفك»** — سطرٌ في الرئيسيّة ما دامت الحالُ قائمة (`components/PhonePendingNotice.tsx` في التطبيق الحاليّ وبنصوصه).
// **حالان**: حسابٌ أُوقف (نصُّه من الخادم) — وهو الأشدُّ فيُقدَّم — وحسابٌ سجّل ببريده ولم يُثبَت رقمُه. **ولا زرَّ إغلاق**: إغلاقُ حالٍ قائمةٍ
// يخفي السببَ ولا يزيله. ويُقرأ `phone_pending` وحدَه لا `phone_verified`: الثانيةُ لها معنيان أحدُهما كاملُ الصلاحية.

import { StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { tr } from '@/lib/i18n';

import { useAppState } from './state';

export function PhoneNotice({ onOpen }: { onOpen: () => void }) {
  const ui = useUi();
  const { user } = useAppState();
  const suspended = user?.suspension ?? null;
  if (!suspended && !user?.phone_pending) return null;
  const title = suspended ? tr('حسابك موقوف') : tr('أكّد رقم هاتفك');
  const body = suspended ? suspended.message : tr('سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد — فلا محفظةَ حتى تؤكّده، ولا اعتمادَ لوثائقك.');
  return (
    <Press testID="home-phone-pending" label={title} onPress={onOpen} style={[styles.row, { backgroundColor: suspended ? ui.c.dangerSoft : ui.c.warningSoft }]}>
      <LineIcon name="alert" size={20} color={suspended ? ui.c.danger : ui.c.warning} />
      <View style={styles.main}>
        <Txt v="bodyStrong">{title}</Txt>
        <Txt v="label" color={ui.c.text}>
          {body}
        </Txt>
        <Txt v="label" color={ui.c.accentText}>
          {tr('أكّده الآن')}
        </Txt>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: radius.field, padding: space.lg, flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  main: { flex: 1, minWidth: 0, gap: space.xs },
});
