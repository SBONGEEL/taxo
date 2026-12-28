// **«الاسترداد الأسبوعي»** تحت صفِّ الخدمات — بمنطق `CashbackChipT2` في `screens/t2/RiderHomeT2.tsx` ونصوصِه حرفاً.
//
// الأيامُ الباقية والمبلغُ المنتظَر وسطرُ الحال، **كلُّها من الخادم** (`useWeeklyCashback`): لا يومَ يُعدّ هنا ولا مالَ يُحسب، ولا نارَ تُرسم
// حيث لا خدمة. والنارُ بثلاث نبرات: مشتعلةٌ لمن ركب اليوم، خافتةٌ لمن لم يركب بعد، ورماديّةٌ يومَ الجمعة. ولمستُها تشرح القاعدة.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import type { WeeklyCashback } from '@/api/types';
import { cashbackDaysText, useWeeklyCashback } from '@/lib/bookings';
import { tr } from '@/lib/i18n';
import { formatMoney } from '@/lib/utils';

/** بترتيبه: ركب اليومَ (ولا جمعةَ تُقال لمن ركب)، ثمّ الجمعة، ثمّ الدعوة */
function line(cashback: WeeklyCashback): string {
  if (cashback.rode_today) return tr('ركبتَ اليوم — نارُك مشتعلة');
  if (cashback.friday) return tr('الجمعةُ لا تُحسب');
  return tr('رحلةٌ اليوم تُبقيها مشتعلة');
}

export function CashbackChip() {
  const ui = useUi();
  const cashback = useWeeklyCashback();
  const [open, setOpen] = useState(false);
  if (!cashback) return null;
  const done = cashback.days_done ?? 0;
  const required = cashback.days_required ?? 0;
  const money = cashback.amount && cashback.currency ? formatMoney(cashback.amount, cashback.currency) : null;
  const fire = cashback.rode_today ? ui.c.accent : cashback.friday ? ui.c.muted : ui.c.accentText;
  const waiting = money ? (
    <Txt v="label" color={ui.c.accentText} style={styles.strong}>
      {`${money} ${tr('تنتظرك')}`}
    </Txt>
  ) : null;

  return (
    <>
      <Press
        testID="home-cashback"
        label={`${tr('الاسترداد الأسبوعي')} — ${cashbackDaysText(cashback.days_left ?? 0)}`}
        onPress={() => setOpen(true)}
        style={[styles.chip, { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.card }]}
      >
        <View style={[styles.fire, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="fire" size={20} color={fire} />
        </View>
        <View style={styles.grow}>
          <View style={styles.top}>
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {cashbackDaysText(cashback.days_left ?? 0)}
            </Txt>
            {waiting}
          </View>
          <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
            {line(cashback)}
          </Txt>
        </View>
        <LineIcon name="forward" size={16} color={ui.c.muted} />
      </Press>

      <Sheet open={open} onClose={() => setOpen(false)} title={tr('الاسترداد الأسبوعي')} testID="cashback-sheet">
        <View style={styles.body}>
          {/* الأيامُ خاناتٌ لا نسبة — ما أنجزه بالبرتقاليّ وما بقي بحافّة */}
          <View style={styles.track} accessible accessibilityLabel={tr('أنجزتَ {0} من {1}', { 0: done, 1: required })} testID="cashback-track">
            {Array.from({ length: required }, (_, index) => (
              <View key={index} style={[styles.cell, { backgroundColor: index < done ? ui.c.accent : 'transparent', borderColor: index < done ? ui.c.accent : ui.c.line }]} />
            ))}
          </View>
          <View style={styles.top}>
            <Txt v="label" color={ui.c.text}>
              {tr('أنجزتَ {0} من {1}', { 0: done, 1: required })}
            </Txt>
            {waiting}
          </View>
          <Txt v="body" color={ui.c.muted}>
            {tr('رحلةٌ كلَّ يومٍ لأسبوع — الجمعةُ لا تُحسب، وفواتُ يومٍ يُعيد العدّ، والمبلغُ ينزل في محفظتك في اليوم الأخير.')}
          </Txt>
          <Button testID="cashback-ok" kind="ink" size="md" label={tr('فهمت')} onPress={() => setOpen(false)} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.lg, minHeight: 60 },
  fire: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  body: { gap: space.xl },
  track: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1, height: 10, borderRadius: 5, borderWidth: 1.5 },
});
