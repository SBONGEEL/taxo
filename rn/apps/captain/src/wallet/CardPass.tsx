// **شاشةُ «البطاقة وحدَها»** (`/card-pass`) — بابُ صفحة البيع، بمنطق `t2/CardPassT2.tsx` ونصوصه حرفاً.
//
// **لا تعرض إلا دفعَ بطاقة Digistore24 للباقة المختارة**: لا محفظةَ ولا كليك ولا نقدَ ولا رابطَ لطريقِ دفعٍ آخر. **والأردنُّ وحدَه**:
// كابتنٌ دولةُ حسابه غيرُ الأردن يرى «هذه الخدمة غير متاحة في بلدك حالياً» ولا زرَّ دفع — **والخادمُ يرفض الدفعَ نفسَه**، فالشاشةُ لا
// تحرس وحدَها. **ولا رابطَ إليها داخل التطبيق**: بابُها صفحةُ البيع وحدَها (مسارُ `/card-pass` من رابطٍ أو إشعار).
//
// `plan` (`daily|weekly|monthly`) يختار الباقة؛ وبلا قيمةٍ تُعرض الباقاتُ التي تُدفع بالبطاقة الآن ليختار منها.
// **هذه النسخةُ نسخةُ المتجر**: Freemius لا يُرسم فيها، فالطريقةُ Digistore24 أو «غيرُ متاح».
// **فرقٌ يُقال**: فرعُ «سجّل الدخول ثمّ افتح الرابط» ليس هنا — الشاشةُ لا تُبلغ في هذه النسخة إلا بعد الدخول.

import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listPaymentMethods, listSubscriptionPlans, openPaymentCheckout } from '@/api/endpoints';
import type { PayMethod, SubscriptionDuration, SubscriptionPlan } from '@/api/types';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { useSession } from '@/lib/session';
import { formatAmount } from '@/lib/utils';
import { DIGISTORE24, cardFits } from '@/screens/t2/CardPayT2';

import { Fact, Fine, Note, PAY_CHANNEL, SafeBar } from './CardPay';
import { goToCheckout } from './checkout';

/** **سوقُ Digistore24 الوحيد** — والخادمُ يحرس الشيءَ نفسَه */
export const CARD_PASS_COUNTRY = 'JO';

const DURATIONS: readonly SubscriptionDuration[] = ['daily', 'weekly', 'monthly'];

/** **الباقةُ المطلوبة من الرابط** — قيمةٌ غيرُ معروفةٍ كغيابها */
export function requestedDuration(value: string | null): SubscriptionDuration | null {
  return DURATIONS.find((duration) => duration === value) ?? null;
}

/** **ما يُدفع بهذه البطاقة من الباقات** — الفعّالةُ التي يساوي ما يُدفع فيها مبلغاً ثابتاً للطريقة، يوماً فأسبوعاً فشهراً */
export function passPlans(plans: SubscriptionPlan[], method: PayMethod | null): SubscriptionPlan[] {
  if (!method) return [];
  return plans
    .filter((plan) => plan.is_active && cardFits(method, plan.price_to_pay ?? plan.price))
    .sort((a, b) => DURATIONS.indexOf(a.duration_type) - DURATIONS.indexOf(b.duration_type));
}

export function CardPass({ plan, onBack }: { plan: string | null; onBack: () => void }) {
  const ui = useUi();
  const { user } = useSession();
  const { profile } = useDriver();
  const country = profile?.user?.country_code ?? user?.country_code ?? null;
  const allowed = country === CARD_PASS_COUNTRY;
  const wanted = requestedDuration(plan);
  const [method, setMethod] = useState<PayMethod | null | undefined>(undefined);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [currency, setCurrency] = useState<keyof typeof CURRENCY_LABEL | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) return undefined;
    let alive = true;
    Promise.all([listPaymentMethods('subscription'), listSubscriptionPlans()])
      .then(([body, rows]) => {
        if (!alive) return;
        setCurrency(body.currency);
        // **البوّابةُ المختارة وحدَها** — Digistore24 في نسخة المتجر؛ لا بطاقةَ أخرى، وإن غابت قيل «غيرُ متاح» ولم يُعرض بديل
        setMethod(body.methods.find((row) => row.code === DIGISTORE24 && row.gateway) ?? null);
        setPlans(rows);
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setMethod(null);
        setError(caught instanceof ApiError ? caught.message : tr('تعذّرت القراءة'));
      });
    return () => {
      alive = false;
    };
  }, [allowed]);

  const offered = useMemo(() => passPlans(plans, method ?? null), [plans, method]);
  const chosen =
    offered.find((row) => row.id === chosenId) ?? (wanted ? offered.find((row) => row.duration_type === wanted) : undefined) ?? (offered.length === 1 ? offered[0] : undefined) ?? null;
  const label = currency ? CURRENCY_LABEL[currency] : '';

  async function pay() {
    if (!method || !chosen) return;
    setBusy(true);
    setError(null);
    try {
      const opened = await openPaymentCheckout({
        methodId: method.id,
        purpose: 'subscription',
        amount: chosen.price_to_pay ?? chosen.price,
        planId: chosen.id,
        channel: PAY_CHANNEL,
      });
      await goToCheckout(opened.request.id, opened.checkout_url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع — أعد المحاولة'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-card-pass">
      <OrangeHeader testID="cardpass-header">
        <View style={styles.head}>
          <IconButton testID="cardpass-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {tr('الدفع بالبطاقة المصرفية')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SafeBar text={tr('دفعٌ آمن — بياناتُ بطاقتك لا تصل إلى TAXO')} />
        {error ? <Note danger text={error} testID="cardpass-error" /> : null}
        {country === null ? (
          <Skeleton height={160} round={radius.card} />
        ) : !allowed ? (
          <Note text={tr('هذه الخدمة غير متاحة في بلدك حالياً')} testID="cardpass-blocked" />
        ) : method === undefined ? (
          <View style={styles.stack} testID="cardpass-loading">
            <Skeleton height={64} round={radius.field} />
            <Skeleton height={64} round={radius.field} />
            <Skeleton height={64} round={radius.field} />
          </View>
        ) : method === null || offered.length === 0 ? (
          <Note text={tr('الدفع بالبطاقة غير متاح الآن — حاول لاحقاً.')} testID="cardpass-unavailable" />
        ) : (
          <>
            <View style={styles.stack} accessibilityRole="radiogroup" accessibilityLabel={tr('الباقة')}>
              {offered.map((row) => {
                const on = chosen?.id === row.id;
                return (
                  <Press
                    key={row.id}
                    testID={`cardpass-plan-${row.duration_type}`}
                    label={row.name}
                    selected={on}
                    disabled={busy}
                    onPress={() => setChosenId(row.id)}
                    style={[styles.plan, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                  >
                    <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.line }]}>{on ? <View style={[styles.dot, { backgroundColor: ui.c.accent }]} /> : null}</View>
                    <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                      {row.name}
                    </Txt>
                    <Txt style={[styles.num, { color: ui.c.text }]}>{formatAmount(row.price_to_pay ?? row.price, currency)}</Txt>
                    <Txt v="caption" color={ui.c.muted}>
                      {label}
                    </Txt>
                  </Press>
                );
              })}
            </View>
            <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
              {method.partner ? (
                <Fact icon="cash" text={tr('تُعالج البطاقةَ شركةُ {0}، ورسمُها تتحمّله TAXO: تُخصم بطاقتك مستحقَّك وحدَه. واسمُها ما يظهر في كشف حسابك.', { 0: method.partner })} />
              ) : null}
              <Fact icon="check" text={tr('يُفعَّل اشتراكُك فورَ اكتمال الدفع، ولا يُخصم شيءٌ إن لم يكتمل.')} />
            </View>
            <Button
              testID="cardpass-go"
              label={busy ? tr('جارٍ…') : chosen ? tr('تابع إلى صفحة البطاقة') : tr('اختر الباقة')}
              kind="primary"
              size="lg"
              busy={busy}
              disabled={busy || !chosen || method.down === true}
              onPress={() => void pay()}
            />
            {method.down ? <Note text={tr('صفحة البطاقة متوقّفة الآن — حاول بعد قليل.')} testID="cardpass-down" /> : null}
            <Fine text={tr('سيتم خصم القيمة من البطاقة بما يعادلها بالدولار')} />
            <Fine text={tr('ستُسأل عن الرمز البريدي لمدينتك، واختر «شخص خاص»')} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.lg },
  plan: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xl },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  num: { fontFamily: fonts.num, fontSize: 18 },
  strong: { fontFamily: fonts.bold },
});
