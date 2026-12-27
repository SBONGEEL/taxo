// **«باقاتي»** (`/packages`) بمنطق `screens/t2/PackagesT2.tsx` ونصوصِها حرفاً — ثلاثُ مراحلَ في شاشةٍ واحدة: **الباقات** (وفوقها «باقتي الحالية»
// وسجلُّها لمن اشترك) ⇐ **التأكيد** (طرقُ الدفع كلُّها والملخّصُ قبل الخصم) ⇐ **النجاح** (الباقةُ ورصيدُ المحفظة بعدها).
//
// **لا حسابَ مالٍ هنا**: الثمنُ بعد الخصم والتوفيرُ والناقصُ ورصيدُ المحفظة كلُّها من الخادم. **والشراءُ بمفتاحٍ واحدٍ لكلِّ تأكيد**
// (`payKey`) — ضغطتان على «ادفع» لا تشتريان مرّتين: الخادمُ يعيد الباقةَ نفسَها، والضغطةُ الثانيةُ لا تُرسل أصلاً ما دامت الأولى تجري.
// والثمنُ المعروضُ يُرسل مع الطلب: إن تغيّر بين العرض والضغط رفض الخادمُ ولم يُخصم شيء، ويُعاد العرضُ بالثمن الجديد.
//
// **ما يخرج منها**: «اشحن الفرق» و«اشحن المحفظة ثمّ فعّل الباقة» يفتحان ورقةَ «شحن الرصيد» في المحفظة بالمبلغ مكتوباً؛ «ادفع بكليك» صفحةُ الدفع
// بطرق السوق ومعها الباقة؛ و«أدخل رمز بطاقة الشحن» صفحةُ بطاقة TAXO.

import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Toggle, Txt, useUi } from '@taxo/ui';

import { buyKmPackage, getMyKmPackages, setKmPackageAutoRenew, type KmPackagePlan, type MyKmPackages } from '@/api/endpoints';
import { DAYS, countOf } from '@/lib/arabic-count';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { DISPLAY_LOCALE, digits, formatMoney, newIdempotencyKey } from '@/lib/utils';

import type { PayRequestHandoff } from './PayRequest';

function km(value: string): string {
  const trimmed = value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
  return digits(trimmed);
}

/** **يومٌ من التقويم الحقيقيّ** — اسمُ اليوم وتاريخُه بلغة التطبيق */
function dayOf(iso: string | Date, weekday = true): string {
  return new Date(iso).toLocaleDateString(DISPLAY_LOCALE, weekday ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' });
}

/** نهايةُ باقةٍ تُشترى الآن — اليومُ + مدّتُها (للعرض؛ والخادمُ يكتب التاريخَ الحقيقيَّ عند الشراء) */
function endsIfBoughtNow(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}

const ENTRY_LABEL: Record<string, string | undefined> = {
  purchase: 'شراءُ الباقة',
  ride: 'رحلة',
  ride_refund: 'إعادةُ كيلومترات رحلةٍ أُلغيت',
  rollover_in: 'ترحيلٌ من باقتك السابقة',
  rollover_out: 'ترحيلٌ إلى باقتك الجديدة',
  expire: 'انتهت الصلاحية',
  adjust: 'تعديلٌ من الدعم',
  refund: 'إرجاعُ الباقي إلى المحفظة',
};

type Stage = { kind: 'list' } | { kind: 'checkout'; planId: string } | { kind: 'success'; planId: string };
type Method = 'wallet' | 'bank' | 'cash' | 'card' | 'cliq';

interface Props {
  onBack: () => void;
  /** «اطلب رحلة الآن» */
  onHome: () => void;
  /** ورقةُ «شحن الرصيد» في المحفظة بالمبلغ مكتوباً */
  onTopup: (amount: string) => void;
  /** صفحةُ الدفع بطرق السوق — كليك بثمن الباقة ومعه الباقة */
  onPay: (handoff: PayRequestHandoff) => void;
  /** «شحن ببطاقة TAXO» */
  onCard: () => void;
}

export function Packages({ onBack, onHome, onTopup, onPay, onCard }: Props) {
  const ui = useUi();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const [data, setData] = useState<MyKmPackages | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'list' });
  const [method, setMethod] = useState<Method>('wallet');
  // **مفتاحٌ واحدٌ لكلِّ تأكيد** — ضغطتان على «ادفع» لا تشتريان مرّتين (الخادمُ يعيد الباقةَ نفسَها)
  const payKey = useRef<string>(newIdempotencyKey('package'));
  const sending = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const plansY = useRef(0);

  useEffect(() => {
    let live = true;
    getMyKmPackages()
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

  // كلُّ مرحلةٍ تبدأ من أعلاها
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [stage]);

  const currency = data?.currency ?? '';
  const money = (value: string) => formatMoney(value, currency);

  const current = data?.packages[0] ?? null;
  const plan = useMemo<KmPackagePlan | null>(() => (stage.kind === 'list' ? null : (data?.plans.find((p) => p.id === stage.planId) ?? null)), [data, stage]);
  const fixedPrice = data?.surge_mode === 'exempt';
  // **كليك الأردن اليدويّ** مشتعلاً يُخفي باب كليك القديم — طريقٌ واحدٌ لكليك لا اثنان
  const cliqPay = country?.features.cliq_pay_enabled === true;
  const oldCliq = Boolean(country?.features.cliq_enabled) && !cliqPay;

  const openCheckout = (planId: string) => {
    payKey.current = newIdempotencyKey('package');
    setMethod('wallet');
    setError(null);
    setStage({ kind: 'checkout', planId });
  };

  const pay = async () => {
    if (!plan || sending.current) return;
    sending.current = true;
    setBusy('pay');
    setError(null);
    try {
      setData(await buyKmPackage(plan.id, payKey.current, plan.price_to_pay));
      setStage({ kind: 'success', planId: plan.id });
    } catch (cause) {
      setError((cause as Error).message);
      // **تغيّر السعرُ بين العرض والضغط** (٤٠٩) — يُعاد العرضُ بالثمن الجديد ولا يُخصم شيء
      getMyKmPackages()
        .then(setData)
        .catch(() => undefined);
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  const toggleRenew = async (packageId: string, next: boolean) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(packageId);
    setError(null);
    try {
      setData(await setKmPackageAutoRenew(packageId, next));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  const back = () => (stage.kind === 'list' ? onBack() : setStage({ kind: 'list' }));
  const title = stage.kind === 'checkout' ? tr('تأكيدُ الباقة') : tr('باقاتي');
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  const methods: { key: Method; icon: LineName; title: string; hint: string; on: boolean }[] = data
    ? [
        { key: 'wallet', icon: 'cash', title: tr('محفظة TAXO'), hint: tr('رصيدُك {0}', { 0: money(data.wallet_balance) }), on: true },
        // **كليك الأردن اليدويّ** — تحويلٌ بثمن الباقة، وتُفعَّل حين يعتمده موظّفٌ ماليّ؛ ومشتعلاً يغني عن كليك القديم
        { key: 'cliq', icon: 'phone', title: tr('كليك'), hint: tr('تحوّل ثمنَ الباقة وتُفعَّل بعد مراجعة الدفعة'), on: cliqPay },
        {
          key: 'bank',
          icon: 'card',
          title: oldCliq && country?.features.card_enabled ? tr('كليك أو بطاقة بنكيّة') : country?.features.card_enabled ? tr('بطاقة بنكيّة') : tr('كليك'),
          hint: tr('تشحن محفظتك بالمبلغ ثمّ تفعّل الباقة'),
          on: Boolean(country?.features.card_enabled || oldCliq),
        },
        { key: 'cash', icon: 'place', title: tr('نقداً عند وكيلٍ أو مكتب TAXO'), hint: tr('الموظّفُ يقبض ويفعّل الباقةَ لك'), on: true },
        { key: 'card', icon: 'note', title: tr('بطاقة شحن TAXO'), hint: tr('اشحن محفظتك برمز البطاقة ثمّ فعّل الباقة'), on: Boolean(country?.features.taxo_cards_enabled) },
      ]
    : [];

  const calcRow = (label: string, value: string, strong = false) => (
    <View style={styles.calcRow}>
      <Txt v="label" color={strong ? ui.c.danger : ui.c.muted} style={[styles.grow, strong ? styles.strong : null]}>
        {label}
      </Txt>
      <Txt v="label" color={strong ? ui.c.danger : ui.c.text} style={styles.num}>
        {value}
      </Txt>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-packages">
      <OrangeHeader testID="packages-header">
        <View style={styles.head}>
          <IconButton testID="packages-back" icon="back" label={tr('رجوع')} onPress={back} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="packages-title">
            {title}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" ref={scroll} style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.alert, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="packages-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {data === null && error === null ? <Skeleton height={160} round={radius.card} /> : null}

        {stage.kind === 'list' && data ? (
          <>
            {current ? (
              <View style={[styles.mine, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]} accessibilityLabel={tr('باقتي الحالية')} testID="packages-mine">
                <View style={styles.line}>
                  <Txt v="label" color={ui.c.onInk} style={styles.grow}>
                    {tr('باقتي الحالية · {0} كم', { 0: km(current.km_bought) })}
                  </Txt>
                  <View style={[styles.pill, { backgroundColor: ui.c.accent }]}>
                    <Txt v="caption" color={ui.c.onAccent} style={styles.strong}>
                      {tr('فعّالة')}
                    </Txt>
                  </View>
                </View>
                <View style={styles.kmLine}>
                  <Txt v="display" color={ui.c.onInk} style={styles.num} testID="packages-km-left">
                    {km(data.km ?? '0')}
                  </Txt>
                  <Txt v="label" color={ui.c.onInk}>
                    {tr('كم باقية')}
                  </Txt>
                </View>
                <View style={[styles.track, { backgroundColor: ui.c.inkDeep }]}>
                  <View style={[styles.fill, { backgroundColor: ui.c.accent, width: `${Math.max(0, Math.min(100, (Number(current.km_left) / Number(current.km_bought)) * 100))}%` }]} />
                </View>
                <Txt v="caption" color={ui.c.onInk} testID="packages-mine-sub">
                  {`≈ ${money(data.value ?? '0')} · ${tr('تنتهي {0}', { 0: dayOf(current.expires_at) })}`}
                </Txt>
                <View style={styles.actions}>
                  <View style={styles.grow}>
                    <Button
                      testID="packages-renew-now"
                      label={tr('جدِّد الآن')}
                      kind="primary"
                      size="md"
                      disabled={!data.plans.some((p) => p.id === current.plan_id)}
                      onPress={() => openCheckout(current.plan_id)}
                    />
                  </View>
                  <View style={styles.grow}>
                    <Button testID="packages-change" label={tr('غيّر باقتك')} kind="soft" size="md" onPress={() => scroll.current?.scrollTo({ y: plansY.current, animated: true })} />
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.gapSm} testID="packages-intro">
                <Txt v="title" color={ui.c.text}>
                  {tr('ادفع مرّةً واركب بالكيلومتر')}
                </Txt>
                <Txt v="label" color={ui.c.muted}>
                  {fixedPrice
                    ? tr('سعرُ رحلتك ثابتٌ ليلاً ونهاراً — بلا زيادة الليل والذروة. وترى ما يُخصم قبل أن تطلب.')
                    : tr('كلُّ رحلةٍ تُخصم بالكيلومتر من باقتك، وترى ما يُخصم قبل أن تطلب.')}
                </Txt>
              </View>
            )}

            {current ? (
              <View style={[...card, styles.renew]} testID="packages-auto-renew">
                <View style={[styles.grow, styles.gapSm]}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('التجديدُ التلقائيّ')}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {current.auto_renew
                      ? tr('مشغَّل: نذكّرك قبل التجديد بيوم، ويُدفع من محفظتك. أطفئه متى شئت.')
                      : tr('مطفأ. إن شغّلتَه نذكّرك قبل التجديد بيوم، ولا يُسحب شيءٌ بلا موافقتك.')}
                  </Txt>
                </View>
                <Toggle
                  testID="packages-auto-renew-toggle"
                  label={tr('التجديدُ التلقائيّ')}
                  value={current.auto_renew}
                  disabled={busy !== null}
                  onChange={(next) => void toggleRenew(current.id, next)}
                />
              </View>
            ) : null}

            {data.enabled && data.plans.length > 0 ? (
              <View
                style={styles.plans}
                onLayout={(event: LayoutChangeEvent) => {
                  plansY.current = event.nativeEvent.layout.y;
                }}
              >
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {current ? tr('جدِّد أو غيّر باقتك') : tr('اختر باقتك')}
                </Txt>
                {data.plans.map((p) => {
                  const popular = data.popular_plan_id === p.id;
                  return (
                    <View key={p.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: popular ? ui.c.accent : ui.c.line, borderWidth: popular ? 2 : 1 }]} testID={`packages-plan-${p.id}`}>
                      {popular ? (
                        <View style={[styles.flag, { backgroundColor: ui.c.accent }]}>
                          <Txt v="caption" color={ui.c.onAccent} style={styles.strong}>
                            {tr('الأكثرُ اختياراً')}
                          </Txt>
                        </View>
                      ) : null}
                      <View style={styles.line}>
                        <Txt v="title" color={ui.c.text} style={[styles.grow, styles.num]}>
                          {`${km(p.km)} ${tr('كم')}`}
                        </Txt>
                        <View style={styles.priceCol}>
                          {p.saving ? (
                            <Txt v="caption" color={ui.c.muted} style={styles.old}>
                              {money(p.price)}
                            </Txt>
                          ) : null}
                          <Txt v="label" color={ui.c.text} style={styles.strong} testID={`packages-plan-${p.id}-price`}>
                            {money(p.price_to_pay)}
                          </Txt>
                        </View>
                      </View>
                      {p.saving && p.discount_percent ? (
                        <Txt v="caption" color={ui.c.success} style={styles.strong}>
                          {p.discount_ends_at
                            ? tr('وفّر {0}٪ · حتى {1}', { 0: km(p.discount_percent), 1: dayOf(p.discount_ends_at, false) })
                            : tr('وفّر {0}٪', { 0: km(p.discount_percent) })}
                        </Txt>
                      ) : null}
                      <View style={styles.chips}>
                        {[
                          countOf(p.days, DAYS),
                          tr('{0} للكيلو', { 0: digits(p.price_per_km) }),
                          ...(Number(data.rollover_cap_km) > 0 ? [tr('ترحيلٌ حتى {0} كم', { 0: km(data.rollover_cap_km) })] : []),
                        ].map((chip) => (
                          <View key={chip} style={[styles.chip, { backgroundColor: ui.c.sunken }]}>
                            <Txt v="caption" color={ui.c.text}>
                              {chip}
                            </Txt>
                          </View>
                        ))}
                      </View>
                      <Button
                        testID={`packages-plan-${p.id}-pick`}
                        label={current?.plan_id === p.id ? tr('جدِّد باقة {0} كم', { 0: km(p.km) }) : tr('اختر باقة {0} كم', { 0: km(p.km) })}
                        kind={popular ? 'primary' : 'soft'}
                        size="md"
                        onPress={() => openCheckout(p.id)}
                      />
                    </View>
                  );
                })}
                <Txt v="caption" color={ui.c.muted} testID="packages-rule">
                  {`${tr('كلُّ رحلةٍ تخصم مسافتَها الحقيقيّة مقرّبةً لنصف كيلو + {0} كم فتحُ عدّاد، ولا أقلَّ من {1} كم، وحتى {2} كم للرحلة. ترى الخصمَ قبل أن تطلب.', {
                    0: km(data.opening_km),
                    1: km(data.min_trip_km),
                    2: km(data.max_trip_km),
                  })}${Number(data.rollover_cap_km) > 0 ? ` ${tr('ما لم يُستعمل يُنقل للشهر القادم حتى {0} كم إن جدّدت.', { 0: km(data.rollover_cap_km) })}` : ''}`}
                </Txt>
              </View>
            ) : null}

            {current && data.entries.length > 0 ? (
              <View style={card} accessibilityLabel={tr('سجلُّ الخصومات')} testID="packages-log">
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('سجلُّ الخصومات')}
                </Txt>
                {data.entries.map((entry) => {
                  const plus = Number(entry.km) > 0;
                  return (
                    <View key={entry.id} style={styles.entry}>
                      <View style={styles.grow}>
                        <Txt v="label" color={ui.c.text}>
                          {tr(ENTRY_LABEL[entry.kind] ?? entry.kind)}
                        </Txt>
                        {entry.created_at ? (
                          <Txt v="caption" color={ui.c.muted}>
                            {dayOf(entry.created_at)}
                          </Txt>
                        ) : null}
                      </View>
                      <Txt v="label" color={plus ? ui.c.success : ui.c.text} style={styles.num}>
                        {`${plus ? '+' : '−'}${km(entry.km.replace('-', ''))} ${tr('كم')}`}
                      </Txt>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {!data.enabled && !current ? (
              <Txt v="label" color={ui.c.muted} testID="packages-off">
                {tr('الباقاتُ غيرُ متاحةٍ في بلدك حالياً.')}
              </Txt>
            ) : null}
          </>
        ) : null}

        {stage.kind === 'checkout' && plan && data ? (
          <>
            <View style={card} testID="packages-summary">
              <Txt v="label" color={ui.c.muted}>
                {tr('باقة {0} كم', { 0: km(plan.km) })}
              </Txt>
              <View style={styles.line}>
                <Txt v="title" color={ui.c.text} style={styles.strong} testID="packages-summary-price">
                  {money(plan.price_to_pay)}
                </Txt>
                {plan.saving ? (
                  <Txt v="caption" color={ui.c.muted} style={styles.old}>
                    {money(plan.price)}
                  </Txt>
                ) : null}
              </View>
              <Txt v="caption" color={ui.c.muted}>
                {`${countOf(plan.days, DAYS)} · ${tr('تنتهي {0}', { 0: dayOf(endsIfBoughtNow(plan.days)) })}`}
              </Txt>
            </View>

            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {tr('كيف تدفع؟')}
            </Txt>
            <View style={styles.gapMd} accessibilityRole="radiogroup" accessibilityLabel={tr('كيف تدفع؟')}>
              {methods
                .filter((m) => m.on)
                .map((m) => {
                  const on = method === m.key;
                  return (
                    <Press
                      key={m.key}
                      testID={`packages-method-${m.key}`}
                      selected={on}
                      label={m.title}
                      onPress={() => setMethod(m.key)}
                      style={[styles.method, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
                    >
                      <LineIcon name={m.icon} size={20} color={ui.c.text} />
                      <View style={styles.grow}>
                        <Txt v="label" color={ui.c.text} style={styles.strong}>
                          {m.title}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted}>
                          {m.hint}
                        </Txt>
                      </View>
                      <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.muted, backgroundColor: on ? ui.c.accent : 'transparent' }]} />
                    </Press>
                  );
                })}
            </View>

            {method === 'wallet' ? (
              <View style={card} testID="packages-calc">
                {calcRow(tr('رصيدُ المحفظة'), money(data.wallet_balance))}
                {calcRow(tr('ثمنُ الباقة'), `− ${money(plan.price_to_pay)}`)}
                {Number(plan.shortfall) > 0 ? calcRow(tr('ينقصك'), money(plan.shortfall), true) : null}
              </View>
            ) : null}

            {method === 'cash' ? (
              <Txt v="caption" color={ui.c.muted} testID="packages-cash-note">
                {tr('اذهب إلى وكيلٍ أو مكتب TAXO واذكر رقمَ هاتفك وباقة {0} كم؛ يقبض الموظّفُ الثمنَ ويفعّلها فتظهر هنا.', { 0: km(plan.km) })}
              </Txt>
            ) : null}

            {method === 'wallet' && Number(plan.shortfall) > 0 ? (
              <Button testID="packages-topup-gap" label={tr('اشحن الفرق {0}', { 0: money(plan.shortfall) })} kind="primary" size="lg" onPress={() => onTopup(plan.shortfall)} />
            ) : method === 'wallet' ? (
              <Button
                testID="packages-pay"
                label={busy === 'pay' ? '…' : tr('ادفع {0} وفعّل الباقة', { 0: money(plan.price_to_pay) })}
                kind="primary"
                size="lg"
                busy={busy === 'pay'}
                disabled={busy !== null}
                onPress={() => void pay()}
              />
            ) : method === 'bank' ? (
              <Button
                testID="packages-topup-then"
                label={tr('اشحن المحفظة ثمّ فعّل الباقة')}
                kind="primary"
                size="lg"
                onPress={() => onTopup(Number(plan.shortfall) > 0 ? plan.shortfall : plan.price_to_pay)}
              />
            ) : method === 'cliq' ? (
              <Button
                testID="packages-pay-cliq"
                label={tr('ادفع {0} بكليك', { 0: money(plan.price_to_pay) })}
                kind="primary"
                size="lg"
                onPress={() => onPay({ methodCode: 'cliq', amount: plan.price_to_pay, packagePlanId: plan.id, packageLabel: tr('باقة {0} كم', { 0: km(plan.km) }) })}
              />
            ) : method === 'card' ? (
              <Button testID="packages-card" label={tr('أدخل رمز بطاقة الشحن')} kind="primary" size="lg" onPress={onCard} />
            ) : null}
            {method === 'wallet' ? (
              <Txt v="caption" color={ui.c.muted} center testID="packages-fine">
                {tr('لا يُخصم شيءٌ قبل أن تضغط.')}
              </Txt>
            ) : null}
          </>
        ) : null}

        {stage.kind === 'success' && plan && data ? (
          <View style={styles.done} testID="packages-done">
            <View style={[styles.doneMark, { backgroundColor: ui.c.successSoft }]}>
              <LineIcon name="check" size={28} color={ui.c.success} />
            </View>
            <Txt v="title" color={ui.c.text} center>
              {tr('باقتُك جاهزة')}
            </Txt>
            <View style={[...card, styles.doneCard]}>
              <Txt v="title" color={ui.c.text} style={styles.num}>
                {`${km(plan.km)} ${tr('كم')}`}
              </Txt>
              {current ? (
                <Txt v="caption" color={ui.c.muted}>
                  {tr('تنتهي {0}', { 0: dayOf(current.expires_at) })}
                </Txt>
              ) : null}
            </View>
            <View style={[...card, styles.wide]} testID="packages-done-calc">
              {calcRow(tr('دُفع من المحفظة'), money(plan.price_to_pay))}
              {calcRow(tr('رصيدُ المحفظة الآن'), money(data.wallet_balance))}
            </View>
            <View style={styles.wide}>
              <Button testID="packages-done-ride" label={tr('اطلب رحلة الآن')} kind="primary" size="lg" onPress={onHome} />
            </View>
            <View style={styles.wide}>
              <Button testID="packages-done-list" label={tr('إلى باقاتي')} kind="ghost" size="lg" onPress={() => setStage({ kind: 'list' })} />
            </View>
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
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  gapSm: { gap: space.sm },
  gapMd: { gap: space.md },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  old: { textDecorationLine: 'line-through', fontFamily: fonts.num },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  mine: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  kmLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 3 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  actions: { flexDirection: 'row', gap: space.md },
  renew: { flexDirection: 'row', alignItems: 'center' },
  plans: { gap: space.lg },
  flag: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 3 },
  priceCol: { alignItems: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  method: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, padding: space.lg },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  calcRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  done: { alignItems: 'center', gap: space.lg },
  doneMark: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  doneCard: { alignItems: 'center', alignSelf: 'stretch' },
  wide: { alignSelf: 'stretch' },
});
