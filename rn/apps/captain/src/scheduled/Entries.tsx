// **مداخلُ العمل المجدول في الرئيسيّة** — صفوفُ `HomeT2` الثلاثة بنصوصها حرفاً: الحجوزُ المضمونة · المشاويرُ الثابتة · بين المدن.
// كلُّ مدخلٍ من بيته المنقول (`lib/guarantees`): `null` حيث المفتاحُ مطفأٌ أو لا شيءَ في القائمتين — فلا مدخلَ فارغٌ يُرسم ولا بابَ يُسأل
// مطفأً؛ وتعثّرُ القراءة صمتٌ (الصفحةُ نفسُها تقول خطأها إن فُتحت). والسؤالُ «هل أنت في الطريق؟» يسبق العرض، والأعدادُ بالعربيّة.

import { StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { LineIcon, type LineName, Press, Txt, useUi } from '@taxo/ui';

import { useCommuteEntry, useGuaranteeEntry, useIntercityEntry } from '@/lib/guarantees';
import { tr } from '@/lib/i18n';
import { countBookings, countCommutes, countRides } from '@/screens/t2/count';

export function ScheduledEntries({ active, onOpen }: { active: boolean; onOpen: (path: string, title: string) => void }) {
  const guarantee = useGuaranteeEntry(active);
  const commute = useCommuteEntry(active);
  const intercity = useIntercityEntry(active);
  if (!active || (!guarantee && !commute && !intercity)) return null;

  return (
    <View style={styles.list} testID="home-scheduled">
      {guarantee ? (
        <Row
          testID="home-guarantees"
          icon={guarantee.asking ? 'history' : 'calendar'}
          lit={guarantee.asking}
          title={guarantee.asking ? tr('هل أنت في الطريق؟') : guarantee.offers > 0 ? tr('عروضٌ تنتظرك') : tr('حجوزُك المضمونة القادمة')}
          sub={
            guarantee.asking
              ? tr('حجزُك المضمون قريب — أكّده الآن، وإلا عاد لغيرك')
              : guarantee.offers > 0
                ? tr('{0} في فئة مركبتك — ورسمُ الضمان لك كاملاً', { 0: countBookings(guarantee.offers) })
                : tr('لك {0} — نسألك قبل الموعد بساعة', { 0: countBookings(guarantee.upcoming) })
          }
          onPress={() => onOpen('/guarantees', tr('الحجوز المضمونة'))}
        />
      ) : null}
      {commute ? (
        <Row
          testID="home-commutes"
          icon="calendar"
          title={commute.offers > 0 ? tr('مشاويرُ ثابتةٌ تنتظر كابتناً') : tr('مشاويرُك الثابتة')}
          sub={
            commute.offers > 0
              ? tr('{0} في سوقك — مدفوعةٌ مقدّماً لشهر', { 0: countCommutes(commute.offers) })
              : tr('لك {0} — تصلك رحلاتُها قبل موعدها', { 0: countCommutes(commute.mine) })
          }
          onPress={() => onOpen('/commutes', tr('مشاويرُ ثابتة'))}
        />
      ) : null}
      {intercity ? (
        <Row
          testID="home-intercity"
          icon="nav"
          title={tr('بين المدن')}
          sub={intercity.live > 0 ? tr('لك {0} لم تنتهِ — ركّابُها ينتظرونك', { 0: countRides(intercity.live) }) : tr('أعلن رحلتك بين مدينتين — بتصريحٍ بعد فحص مركبتك')}
          onPress={() => onOpen('/intercity', tr('بين المدن'))}
        />
      ) : null}
    </View>
  );
}

function Row({ testID, icon, title, sub, lit, onPress }: { testID: string; icon: LineName; title: string; sub: string; lit?: boolean; onPress: () => void }) {
  const ui = useUi();
  return (
    <Press
      testID={testID}
      onPress={onPress}
      label={`${title}، ${sub}`}
      style={[styles.row, { backgroundColor: lit ? ui.c.warningSoft : ui.c.surface, borderColor: lit ? ui.c.warning : ui.c.line }]}
    >
      <LineIcon name={icon} size={22} color={lit ? ui.c.warning : ui.c.accent} />
      <View style={styles.main}>
        <Txt v="bodyStrong" numberOfLines={1}>
          {title}
        </Txt>
        <Txt v="label" color={ui.c.muted} numberOfLines={2}>
          {sub}
        </Txt>
      </View>
      <LineIcon name="forward" size={18} color={ui.c.muted} />
    </Press>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space.lg, paddingHorizontal: space.lg },
  main: { flex: 1, minWidth: 0 },
});
