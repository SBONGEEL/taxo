// **التقييمُ بعد الرحلة** — `/rides/:rideId/rate` في الجرد. اللوحةُ لا ترسمها؛ فبُنيت بلغة ج فوق منطق التطبيق الحاليّ منقولاً كما هو
// (`useRating`: النجومُ والوسومُ والملاحظةُ والبقشيش، وتقييمٌ سبق يُعرض ولا يُعاد). وما حولها من الشاشة الحاليّة حرفاً: «وصلت بالسلامة»
// ووجهتُها ووقتُها، الأجرةُ النهائيّة وطريقةُ دفعها وسطورُها من الخادم، «كيف كانت رحلتك مع …؟»، والوسومُ من أربع نجومٍ فأعلى.
//
// **لم يُبنَ بعدُ**: زرُّ «فاتورة الرحلة» (ملفٌّ يُنزَّل — يصل مع «تفاصيل الرحلة»).

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, radius, space, useHoldUpdate } from '@taxo/core';
import { Button, Celebrate, Chip, Field, InkSurface, LineIcon, Nashmi, NashmiFarewell, OrangeHeader, Press, Txt, useNashmiCheer, useUi } from '@taxo/ui';

import { getRide, getRidePayments } from '@/api/endpoints';
import type { RatingTag, Ride, RidePayments } from '@/api/types';
import { TIP_MIN_STARS, useRating } from '@/components/ride/useRating';
import { fareLineRows } from '@/lib/fareLines';
import { isFirstRide } from '@/lib/first-ride';
import { tr } from '@/lib/i18n';
import { PAYMENT_METHOD_LABEL } from '@/lib/labels';
import { currencyLabel, formatAmount, formatDistance, formatMoney, formatTime } from '@/lib/utils';

import { useFarewellOnce, useNashmi } from '../nashmi';
import { InvoiceButton } from './InvoiceButton';
import { useAppState } from '../state';

const ORANGE = '#F05A28';

/** وسومُ ما أعجبه — من الشاشة الحاليّة حرفاً */
const RATING_TAGS: { tag: RatingTag; label: string }[] = [
  { tag: 'safe_driving', label: tr('قيادة آمنة') },
  { tag: 'clean_car', label: tr('سيارة نظيفة') },
  { tag: 'friendly', label: tr('ودود') },
  { tag: 'fast_arrival', label: tr('وصل بسرعة') },
  { tag: 'knows_way', label: tr('يعرف الطريق') },
];
const TAGS_MIN_STARS = 4;

function arrivedTitle(gender: string | null | undefined) {
  if (gender === 'female') return tr('وصلتِ بالسلامة');
  if (gender === 'male') return tr('وصلتَ بالسلامة');
  return tr('وصلت بالسلامة');
}

interface Props {
  rideId: string;
  /** «تخطّي» و«العودة للرئيسية» */
  onHome: () => void;
}

export function Rate({ rideId, onHome }: Props) {
  const ui = useUi();
  const app = useAppState();
  const insets = useSafeAreaInsets();
  useHoldUpdate();
  const r = useRating(rideId);

  const [ride, setRide] = useState<Ride | null>(null);
  // **نشمي** (الأمرُ الخامس ٢٥/١٢): لحظةُ الوصول مرّةً لكلِّ رحلة، والعلامةُ الصغيرةُ تحيّي النجمةَ الخامسة — بمفتاحَيهما من لوحة الإدارة
  const nashmi = useNashmi(app.country);
  const farewell = useFarewellOnce(nashmi.arrival, rideId, ride?.completed_at);
  const cheer = useNashmiCheer(nashmi.mark && r.stars === 5);
  const [payments, setPayments] = useState<RidePayments | null>(null);
  useEffect(() => {
    let cancelled = false;
    getRide(rideId)
      .then((row) => {
        if (!cancelled) setRide(row);
      })
      .catch(() => undefined);
    getRidePayments(rideId)
      .then((row) => {
        if (!cancelled) setPayments(row);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [rideId]);

  // «نقداً + محفظة» — طرقُ الدفع الفعليّة (لا الخصوم، ولا ما فشل أو بُدّل)
  const methods = [
    ...new Set((payments?.payments ?? []).filter((row) => row.method !== 'promo' && row.method !== 'share' && row.status !== 'failed' && row.status !== 'voided').map((row) => row.method)),
  ];
  const payLabel = methods.map((method) => (method === 'cash' ? tr('كاش للكابتن') : PAYMENT_METHOD_LABEL[method])).join(' + ');

  // سطورُ الأجرة كما كتبها الخادم؛ ورحلةٌ قديمةٌ بلا سطورٍ تُفصَّل بحقولها — كالشاشة الحاليّة
  const lines = ride ? fareLineRows(ride) : null;
  const rows: { label: string; value: string }[] = lines ?? [];
  const extras: { label: string; value: string }[] = [];
  if (lines) {
    for (const row of payments?.payments ?? []) {
      if ((row.method === 'promo' || row.method === 'share') && row.status === 'confirmed')
        extras.push({
          label: row.method === 'promo' ? (isFirstRide(ride) ? tr('رحلتك الأولى علينا') : tr('خصم الكوبون')) : tr('خصم المشاركة'),
          value: formatMoney(row.amount, payments?.currency),
        });
    }
  } else if (ride) {
    if (ride.actual_distance_km) rows.push({ label: tr('المسافة الفعلية'), value: formatDistance(ride.actual_distance_km) });
    if (Number(ride.stops_charge) > 0) rows.push({ label: tr('رسم المحطات ({0})', { 0: ride.stops.length }), value: formatMoney(ride.stops_charge, ride.currency) });
    if (Number(ride.waiting_charge) > 0) rows.push({ label: tr('رسم الانتظار عند المحطات'), value: formatMoney(ride.waiting_charge, ride.currency) });
    if (Number(ride.pause_charge) > 0) rows.push({ label: tr('رسم الوقفات أثناء الرحلة'), value: formatMoney(ride.pause_charge, ride.currency) });
  }
  if (payments && Number(payments.cancellation_debt) > 0) (lines ? extras : rows).push({ label: tr('رسمُ إلغاءٍ سابق'), value: formatMoney(payments.cancellation_debt, payments.currency) });

  const first = ride?.driver?.name.split(' ')[0] ?? null;
  const tip = r.tip;
  const tipShown = tip !== null && tip.offered && !tip.given && r.stars >= TIP_MIN_STARS;
  const chosenTip = r.chosenTip;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-rate">
      {/* نشمي خلف عنوان الرأس لا فوقه، وبعيداً عن زرّ «تخطّي» — فلا يغطّي زرّاً ولا نصّاً */}
      <OrangeHeader testID="rate-header" art={<NashmiFarewell testID="rate-farewell" play={farewell} offset={r.done ? 14 : 96} />}>
        <View style={styles.head}>
          <View style={[styles.check, { backgroundColor: ui.c.headerInk }]}>
            <LineIcon name="check" size={22} color="#FF7A45" />
          </View>
          <View style={styles.grow}>
            <Txt v="title" color={ui.c.onHeader} numberOfLines={1} testID="rate-title">
              {arrivedTitle(app.user?.gender)}
            </Txt>
            {ride ? (
              <Txt color={ui.c.onHeader} numberOfLines={1} style={styles.headSub}>
                {`${ride.dropoff_address ?? tr('وجهتك')}${ride.completed_at ? ` · ${formatTime(ride.completed_at)}` : ''}`}
              </Txt>
            ) : null}
          </View>
          {r.done ? null : (
            <Press testID="rate-skip" onPress={onHome} label={tr('تخطّي')} style={[styles.skip, { backgroundColor: ui.c.headerChip }]}>
              <Txt color={ui.c.onHeader} style={styles.skipText}>
                {tr('تخطّي')}
              </Txt>
            </Press>
          )}
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {payments?.final_fare ? (
          <View style={[styles.fare, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="rate-fare">
            <InkSurface id="taxo-rate" />
            <View style={styles.fareTop}>
              <View style={styles.grow}>
                <Txt color="rgba(255,255,255,0.74)" style={styles.fareLabel}>
                  {tr('الأجرة النهائية')}
                </Txt>
                <View style={styles.amountRow}>
                  <Txt color="#FFFFFF" style={styles.amount} testID="rate-amount">
                    {formatAmount(payments.final_fare, payments.currency)}
                  </Txt>
                  <Txt color="rgba(255,255,255,0.8)" style={styles.amountCur}>
                    {currencyLabel(payments.currency)}
                  </Txt>
                </View>
              </View>
              {payLabel ? (
                <View style={styles.pill} testID="rate-pay">
                  <LineIcon name="cash" size={14} color="#FFFFFF" />
                  <Txt color="#FFFFFF" style={styles.pillText}>
                    {payLabel}
                  </Txt>
                </View>
              ) : null}
            </View>
            {[rows, lines ? extras : []].map((group, index) =>
              group.length > 0 ? (
                <View key={index}>
                  <View style={styles.fareLine} />
                  <View style={styles.rows}>
                    {group.map((row) => (
                      <View key={row.label} style={styles.row}>
                        <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.rowLabel}>
                          {row.label}
                        </Txt>
                        <Txt color="#FFFFFF" style={styles.rowValue}>
                          {row.value}
                        </Txt>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null,
            )}
          </View>
        ) : null}

        <InvoiceButton rideId={rideId} />

        {/* **العلامةُ الصغيرة** — سطرٌ لها وحدَها في مجرى الصفحة: كاملةٌ تحت الرأس البرتقاليّ لا خلفه، وفوق السؤال فلا تغطّي اسمَ الكابتن
            ولا النجوم (تصحيحُ المالك، البند ٣). ومكانُ «شكراً لتقييمك» محجوزٌ فلا تقفز الصفحةُ حين يظهر. */}
        {nashmi.mark ? (
          <View style={styles.mark} testID="rate-nashmi">
            <Nashmi kind="mark" width={56} cheer={cheer} />
            <Txt color={ui.c.muted} center style={[styles.markText, { opacity: r.stars === 5 ? 1 : 0 }]} accessibilityElementsHidden={r.stars !== 5} testID="rate-nashmi-thanks">
              {ui.pick('شكراً لتقييمك', 'Merci pour votre note')}
            </Txt>
          </View>
        ) : null}

        {/* بعد الإرسال يحلّ الشكرُ محلَّ السؤال — قِيس على S21 (2079): كان في آخر الصفحة تحت الطيّ فلا يُرى */}
        {r.done ? (
          <Txt v="title" color={ui.c.success} center style={styles.ask} testID="rate-done">
            {tr('شكراً — وصلنا تقييمك.')}
          </Txt>
        ) : (
          <Txt v="title" center style={styles.ask} testID="rate-ask">
            {first ? tr('كيف كانت رحلتك مع {0}؟', { 0: first }) : tr('كيف كانت رحلتك مع الكابتن؟')}
          </Txt>
        )}
        <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={tr('عدد النجوم')}>
          {[1, 2, 3, 4, 5].map((value) => {
            const on = value <= r.stars;
            return (
              <Press key={value} testID={`rate-star-${value}`} disabled={r.done} selected={r.stars === value} onPress={() => r.setStars(value)} label={tr('{0} من 5', { 0: value })} style={styles.star}>
                <LineIcon name="star" size={36} color={on ? ORANGE : ui.c.line} filled={on} />
              </Press>
            );
          })}
        </View>

        {r.stars >= TAGS_MIN_STARS ? (
          <View style={styles.tags} accessibilityLabel={tr('ما أعجبك في الرحلة')}>
            {RATING_TAGS.map(({ tag, label }) => (
              <Chip key={tag} testID={`rate-tag-${tag}`} label={label} selected={r.tags.includes(tag)} onPress={r.done ? undefined : () => r.toggleTag(tag)} />
            ))}
          </View>
        ) : null}

        <Field
          testID="rate-comment"
          label={tr('ملاحظة (اختيارية)')}
          placeholder={ui.pick('ما الذي أعجبك أو يمكن تحسينه؟', 'Qu’avez-vous aimé, ou que peut-on améliorer ?')}
          value={r.comment}
          onChangeText={r.setComment}
          editable={!r.done}
          maxLength={500}
          multiline
        />

        {tip?.given ? (
          <Txt color={ui.c.success} center style={styles.thanks} testID="rate-tip-given">
            {`${tr('شكرتَ الكابتن ببقشيش')} ${formatMoney(tip.given.amount, tip.given.currency)}.`}
          </Txt>
        ) : tipShown && tip ? (
          <View style={[styles.tip, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID="rate-tip">
            <View style={styles.tipHead}>
              <Txt style={styles.tipTitle}>{tr('بقشيش للكابتن')}</Txt>
              <Txt v="caption" color={ui.c.muted}>
                {tr('يصله كاملاً')}
              </Txt>
            </View>
            <View style={styles.tags}>
              <Chip testID="rate-tip-none" label={tr('بدون')} selected={false} onPress={r.tipping !== null ? undefined : () => r.setTip({ ...tip, offered: false })} />
              {tip.presets.map((amount) => (
                <Chip
                  key={amount}
                  testID={`rate-tip-${amount}`}
                  label={formatAmount(amount, payments?.currency)}
                  selected={chosenTip === amount}
                  onPress={r.tipping !== null ? undefined : () => r.setChosenTip(chosenTip === amount ? null : amount)}
                />
              ))}
            </View>
            <Txt v="caption" color={ui.c.muted}>
              {tr('يُخصم من محفظتك ويصل الكابتن كاملاً — بلا أي خصم.')}
            </Txt>
            {chosenTip ? (
              <Button testID="rate-tip-send" label={`${tr('أرسل')} ${formatMoney(chosenTip, tip.currency)}`} kind="soft" size="md" busy={r.tipping !== null} onPress={() => r.sendTip(chosenTip)} />
            ) : null}
          </View>
        ) : null}

        {r.error ? (
          <Txt color={ui.c.danger} center style={styles.thanks} testID="rate-error">
            {r.error}
          </Txt>
        ) : null}
      </ScrollView>

      <View style={[styles.foot, { paddingBottom: insets.bottom + space.xl, backgroundColor: ui.c.ground }]}>
        {r.done ? (
          <Button testID="rate-home" label={tr('العودة للرئيسية')} kind="primary" onPress={onHome} />
        ) : (
          <Button testID="rate-send" label={tr('إرسال التقييم')} kind="primary" disabled={r.stars === 0} busy={r.busy} onPress={r.submit} />
        )}
      </View>
      <Celebrate testID="rate-celebrate" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  check: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  headSub: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  skip: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  fare: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: 16 },
  fareTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  fareLabel: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  amount: { fontFamily: fonts.num, fontSize: 30, lineHeight: 40 },
  amountCur: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  pill: { height: 30, paddingHorizontal: 11, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  fareLine: { height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 12 },
  rows: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowLabel: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, flexShrink: 1 },
  rowValue: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  ask: { marginTop: space.md },
  mark: { alignItems: 'center', gap: 2, marginTop: space.md, marginBottom: -space.md },
  markText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  star: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  tip: { borderRadius: radius.card, padding: space.xxl, gap: space.lg },
  tipHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tipTitle: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  thanks: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 20 },
  foot: { paddingHorizontal: space.page, paddingTop: space.lg },
});
