// **«اشتراكي»** (`/plans`) بمنطق `screens/t2/PlansT2.tsx` ونصوصِها حرفاً — الخططُ بثمنها وخصمها وحدودها وشروطها، والشراءُ من المحفظة،
// **وما وفّرته وتاريخُ الانتهاء** حين يكون الاشتراكُ سارياً. **لا حسابَ مالٍ هنا** — كلُّ رقمٍ كما وصل من الخادم.
//
// **والشراءُ مالٌ** — ضغطتان نداءٌ واحد (`sending`)، وكلُّ الأزرار تتعطّل ما دام طلبٌ يجري. والعودةُ تعيد قراءةَ المحفظة.

import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, OrangeHeader, Skeleton, StateView, Txt, useUi } from '@taxo/ui';

import { getMyPlans, subscribePlan, type MyPlans } from '@/api/endpoints';
import { DAYS, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE, digits, formatMoney } from '@/lib/utils';

export function Plans({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [data, setData] = useState<MyPlans | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    getMyPlans()
      .then((next) => {
        if (live) setData(next);
      })
      .catch((cause: Error) => {
        if (live) setError(cause.message);
      });
    return () => {
      live = false;
    };
  }, []);

  const buy = async (planId: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(planId);
    setError(null);
    try {
      setData(await subscribePlan(planId));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  const until = (iso: string) => new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-plans">
      <OrangeHeader testID="plans-header">
        <View style={styles.head}>
          <IconButton testID="plans-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="plans-title">
            {tr('اشتراكي')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <Txt v="label" color={ui.c.danger} accessibilityRole="alert" testID="plans-error">
            {error}
          </Txt>
        ) : null}

        {data === null && error === null ? <Skeleton height={140} round={radius.card} /> : null}

        {data?.current ? (
          <View style={card} testID="plans-current">
            <Txt v="label" color={ui.c.muted}>
              {data.current.plan_name}
            </Txt>
            <Txt v="title" color={ui.c.text} testID="plans-saved">
              {`${tr('وفّرت حتى الآن')} ${formatMoney(data.current.saved, data.currency)}`}
            </Txt>
            <Txt v="caption" color={ui.c.muted} testID="plans-ends">
              {`${tr('ينتهي في {0}', { 0: until(data.current.ends_at) })} · ${tr('بقي من خصم هذا الشهر')} ${formatMoney(data.current.month_left, data.currency)}`}
            </Txt>
          </View>
        ) : null}

        {data && data.enabled && (data.current === null || data.current.can_renew)
          ? data.plans.map((plan) => (
              <View key={plan.id} style={card} testID={`plans-plan-${plan.id}`}>
                <Txt v="label" color={ui.c.muted}>
                  {plan.name}
                </Txt>
                <Txt v="title" color={ui.c.text} style={styles.strong}>
                  {`${formatMoney(plan.price, data.currency)} · ${countOf(plan.days, DAYS)}`}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {`${tr('خصم {0}٪ على كلِّ رحلة', { 0: digits(plan.discount_percent) })} · ${tr('حتى')} ${formatMoney(plan.per_ride_cap, data.currency)} ${tr('للرحلة')} · ${tr('و')}${formatMoney(plan.monthly_cap, data.currency)} ${tr('لكلِّ 30 يوماً')}`}
                </Txt>
                {plan.terms ? (
                  <Txt v="caption" color={ui.c.muted}>
                    {plan.terms}
                  </Txt>
                ) : null}
                <Txt v="caption" color={ui.c.muted}>
                  {tr('يُدفع من محفظتك، والخصمُ آليٌّ عند نهاية كلِّ رحلة، ولا يجتمع مع كوبون.')}
                </Txt>
                <Button
                  testID={`plans-buy-${plan.id}`}
                  label={busy === plan.id ? '…' : data.current ? tr('جدّد من محفظتي') : tr('اشترك من محفظتي')}
                  kind="primary"
                  size="lg"
                  busy={busy === plan.id}
                  disabled={busy !== null}
                  onPress={() => void buy(plan.id)}
                />
              </View>
            ))
          : null}

        {data && !data.enabled && !data.current ? (
          <StateView testID="plans-off" kind="empty" title={tr('الاشتراكات غير متاحة في بلدك حالياً.')} action={{ label: tr('رجوع'), onPress: onBack }} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  strong: { fontFamily: fonts.bold },
});
