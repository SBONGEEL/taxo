// **الخدمةُ النسائيّة في الرحلة** — بمنطق `screens/t2/WomenRideT2.tsx` ونصوصِها حرفاً.
//
// **الرسالةُ الواحدة «الكباتن مشغولون حالياً، جرّب بعد قليل»** (أمرُ المالك ٣٠/١٢) مكانَ خاتمة الرحلة لطلب «كابتنة» انتهى بلا كابتنة: **خياراتٌ تختارها هي، ولا شيءَ يقع قبل «متابعة»**،
// ولا خيارَ مختارٌ سلفاً — قولُ المالك: «كابتنةٌ فقط، والراكبةُ نفسُها تختار «أي كابتن»… ولا يبدّلها التطبيقُ بنفسه».
//   · «انتظري، نوسّع البحث»: طلبٌ جديدٌ بالرحلة نفسِها بـ`widen_search` — بين الكابتنات وحدهنّ، بلا عددٍ ولا نصفِ قطر.
//   · «اطلبي رحلة عادية»: طلبٌ جديدٌ بالنقطتين نفسيهما بتفضيل «أي كابتن».
//   · «جدولي الرحلة لوقت لاحق»: **يُعرض حين يُعطى فعلُه وحدَه** — والتذكرةُ هنا لا تحجز موعداً بعد، فلا يُعرض.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, type LineName, Press, Txt, useUi } from '@taxo/ui';

import type { Ride } from '@/api/types';
import { useScheduledRides } from '@/lib/bookings';
import { tr } from '@/lib/i18n';
import { useWomenService } from '@/lib/women';

import { captainsBusy } from '../owner-texts';

/** **رحلةُ الخدمة النسائيّة** = ما طُلبت فيه كابتنة — تفضيلُ الطلب لا جنسُ أحد. */
export function isWomenRide(ride: Pick<Ride, 'gender_preference'>): boolean {
  return ride.gender_preference === 'female';
}

/** عنوانُ الاقتراب مؤنّثاً. */
export function womenApproachTitle(arrived: boolean): string {
  return arrived ? tr('الكابتنة تنتظرك في نقطة الانطلاق') : tr('الكابتنة في الطريق إليك');
}

type Choice = 'widen' | 'later' | 'anyCaptain';

export function WomenNoCaptain({
  onDismiss,
  onAcceptAnyDriver,
  onScheduleAgain,
  onWidenSearch,
  error,
}: {
  onDismiss: () => void;
  /** «اطلبي رحلة عادية» — طلبٌ جديدٌ بـ«أي كابتن» */
  onAcceptAnyDriver: () => Promise<void>;
  /** «جدولي الرحلة لوقت لاحق» — وبلا هذا الفعل لا يُعرض الخيار */
  onScheduleAgain?: () => void;
  /** «انتظري، نوسّع البحث» — وبلا هذا الفعل لا يُعرض الخيار (رحلةٌ لا تُعاد بنفسها، أو وُسِّع بحثُها مرّةً، أو مشتركة) */
  onWidenSearch?: () => Promise<void>;
  /** خطأُ الطلب الجديد — بنصّ الخادم */
  error: string | null;
}) {
  const ui = useUi();
  const scheduled = useScheduledRides();
  const women = useWomenService();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  // الحجزُ بتفضيل «كابتنة» يُرفض حيث الخدمةُ مطفأة — فلا يُعرض خيارٌ يُردّ
  const canSchedule = scheduled && women.enabled && onScheduleAgain !== undefined;

  const options: { value: Choice; icon: LineName; title: string; sub: string; warn?: boolean }[] = [
    ...(onWidenSearch ? [{ value: 'widen' as const, icon: 'search' as LineName, title: tr('انتظري، نوسّع البحث'), sub: tr('نبحث بين الكابتنات في دائرةٍ أوسع لدقائق أخرى') }] : []),
    ...(canSchedule ? [{ value: 'later' as const, icon: 'calendar' as LineName, title: tr('جدولي الرحلة لوقت لاحق'), sub: tr('نبدأ البحث عن كابتنة قبل موعدك بعشر دقائق.') }] : []),
    { value: 'anyCaptain', icon: 'rides', title: tr('اطلبي رحلة عادية'), sub: tr('قد يكون السائق كابتناً رجلاً — لن نرسله إلا إن اخترتِ هذا.'), warn: true },
  ];

  const proceed = async () => {
    if (busy) return;
    if (choice === 'later') {
      onScheduleAgain?.();
      return;
    }
    const send = choice === 'widen' ? onWidenSearch : choice === 'anyCaptain' ? onAcceptAnyDriver : undefined;
    if (!send) return;
    setBusy(true);
    try {
      await send();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID="trip-women-none">
      <View style={[styles.card, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name="history" size={22} color={ui.c.muted} />
          </View>
          <View style={styles.grow}>
            <Txt v="heading" color={ui.c.text} testID="trip-women-none-title">
              {captainsBusy.title()}
            </Txt>
            <Txt v="label" color={ui.c.muted}>
              {captainsBusy.body()}
            </Txt>
          </View>
        </View>
        <View style={styles.options} accessibilityLabel={tr('اختاري ما يناسبك')}>
          {options.map((option) => {
            const on = choice === option.value;
            return (
              <Press
                key={option.value}
                testID={`trip-women-${option.value}`}
                label={option.title}
                selected={on}
                onPress={() => setChoice(option.value)}
                style={[styles.option, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
              >
                <LineIcon name={option.icon} size={20} color={on ? ui.c.accentText : ui.c.muted} />
                <View style={styles.grow}>
                  <Txt v="bodyStrong" color={ui.c.text}>
                    {option.title}
                  </Txt>
                  <Txt v="caption" color={option.warn ? ui.c.warning : ui.c.muted}>
                    {option.sub}
                  </Txt>
                </View>
                <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.line }]}>{on ? <View style={[styles.dot, { backgroundColor: ui.c.accent }]} /> : null}</View>
              </Press>
            );
          })}
        </View>
      </View>
      <View style={styles.buttons}>
        <Button testID="trip-women-go" label={busy ? tr('نرسل طلبك…') : tr('متابعة')} kind="primary" size="md" busy={busy} disabled={choice === null || busy} onPress={() => void proceed()} />
        {error ? (
          <View style={[styles.error, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="trip-women-error">
            <Txt v="label" color={ui.c.text}>
              {error}
            </Txt>
          </View>
        ) : null}
        {/* يطوي الخاتمة — الطلبُ انتهى في الخادم أصلاً، فلا شيءَ يُلغى هناك ولا رسمَ عليه */}
        <Button testID="trip-women-dismiss" label={tr('إلغاء الطلب')} kind="ghost" size="md" onPress={onDismiss} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  card: { padding: space.xl, borderRadius: radius.card, gap: space.xl },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  options: { gap: space.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.xl, borderRadius: radius.field, borderWidth: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  buttons: { gap: space.md, marginTop: space.lg },
  error: { padding: space.lg, borderRadius: radius.field },
  strong: { fontFamily: fonts.bold },
});
