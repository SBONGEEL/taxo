// **«عرض الباقات»** لمن طلبُه قيد المراجعة (C32) — بمنطق `screens/t2/PlansPreviewT2.tsx` ونصوصِها حرفاً.
//
// **عرضٌ بلا شراء**: لا زرَّ ولا اختيارَ ولا قناة — والشراءُ قبل الاعتماد يرفضه الخادمُ أيضاً. والخططُ وأسعارُها كما يراها المعتمَد من
// الخادم نفسِه (`GET /subscriptions/plans`)، والمرسومُ ما يُخصم (`price_to_pay`) والمشطوبُ حيث عرضٌ وحدَه.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listSubscriptionPlans } from '@/api/endpoints';
import type { SubscriptionDuration, SubscriptionPlan } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { DISPLAY_LOCALE, digits, formatAmount } from '@/lib/utils';

/** سطرُ الباقة: مدّتُها ثمّ عرضُها — `planSubLine` في `SubscriptionT2` */
function subLine(row: SubscriptionPlan, durations: Record<SubscriptionDuration, string>): string {
  const until = row.offer_ends_at
    ? tr(' — حتى {0}', { 0: digits(new Date(row.offer_ends_at).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'numeric' })) })
    : '';
  const offer = row.offer_name ? ` · ${row.offer_name}${until}` : row.exhausted_offer_name ? tr(' · استفدتَ من «{0}» من قبل', { 0: row.exhausted_offer_name }) : '';
  return `${durations[row.duration_type]}${offer}`;
}

export function PlansPreview({ onBack, durations }: { onBack: () => void; durations: Record<SubscriptionDuration, string> }) {
  const ui = useUi();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    listSubscriptionPlans()
      .then(setPlans)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الباقات')))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-plans-preview">
      <OrangeHeader testID="plans-header">
        <View style={styles.head}>
          <IconButton testID="plans-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {tr('باقات الاشتراك')}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <>
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {error}
              </Txt>
            </View>
            <Button testID="plans-retry" kind="soft" size="md" label={tr('أعد المحاولة')} disabled={loading} onPress={load} />
          </>
        ) : null}
        {loading && plans === null ? (
          <>
            <Skeleton height={72} round={radius.card} />
            <Skeleton height={72} round={radius.card} />
          </>
        ) : null}
        {plans !== null && plans.length === 0 ? (
          <Txt v="body" color={ui.c.muted} center testID="plans-empty">
            {tr('لا باقات معروضة في سوقك الآن.')}
          </Txt>
        ) : null}
        {(plans ?? []).map((row, index) => (
          <View key={row.id} style={[styles.plan, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`plans-row-${index}`}>
            <View style={styles.grow}>
              <Txt v="bodyStrong" color={ui.c.text}>
                {row.name}
              </Txt>
              <Txt v="caption" color={row.offer_name ? ui.c.success : ui.c.muted}>
                {subLine(row, durations)}
              </Txt>
            </View>
            <View style={styles.price}>
              {row.price_after_discount ? (
                <Txt v="caption" color={ui.c.muted} style={styles.was}>
                  {formatAmount(row.price, row.currency)}
                </Txt>
              ) : null}
              <Txt v="bodyStrong" color={ui.c.accentText} style={styles.num}>
                {`${formatAmount(row.price_to_pay ?? row.price, row.currency)} ${CURRENCY_LABEL[row.currency]}`}
              </Txt>
            </View>
          </View>
        ))}
        {plans !== null && plans.length > 0 ? (
          <View style={[styles.later, { borderColor: ui.c.line }]} testID="plans-later">
            <LineIcon name="history" size={18} color={ui.c.muted} />
            <Txt v="label" color={ui.c.muted}>
              {tr('يُتاح الشراءُ بعد اعتماد طلبك')}
            </Txt>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xl },
  price: { alignItems: 'flex-end' },
  was: { textDecorationLine: 'line-through' },
  num: { fontFamily: fonts.num },
  later: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1.5, borderStyle: 'dashed', padding: space.lg },
});
