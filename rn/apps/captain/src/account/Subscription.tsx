// **«الاشتراك»** (`/subscription`) و**«الدفع بكليك»** لاشتراك (`/subscription/cliq/:id`) — بمنطق `screens/t2/SubscriptionT2.tsx` و`useSubscriptionScreen`
// و`ConfirmSubscriptionSheet` (`screens/Subscription.tsx`) و`screens/CliqSubscription.tsx` ونصوصِها حرفاً: بطاقةُ الحال (الخطّةُ وحالُها وما بقي ومتى
// ينتهي والفترةُ المجّانيّة)، «عمولة أقل بكثير من السوق» بلا نسبة، بطاقاتُ الخطط بزرٍّ لكلٍّ منها (العرضُ مشطوباً بجانب ما يُخصم)، ورقةُ التأكيد
// قبل الخصم بمبلغ ما يُخصم فعلاً ورصيدِ المحفظة و«ينقصك»، التجديدُ التلقائيُّ تفاؤليّاً ويعود عند الرفض، والاشتراكاتُ السابقة.
//
// **مالٌ يخرج من محفظة كابتن**: مفتاحُ عدم التكرار لكلِّ خطّةٍ يعيش حتى ينجح الشراء، والضغطةُ الأولى تفتح التأكيدَ لا تخصم.
// **ولا حسابَ مالٍ هنا** — كلُّ رقمٍ من الخادم (`price_to_pay` · `shortfall` · `wallet_balance`).
//
// **الدفعُ بالبطاقة المصرفيّة وبالعملات الرقميّة** يفتح صفحتَه (`wallet/CardPay.tsx`) بالباقة ومبلغِها.
// **ما لم يُبنَ بعدُ ويُقال** (صفحةُ الدفع الموحّدة): الدفعُ ببطاقة (المحفوظة)، «بتحويلٍ أو نقداً»، و«اشحن الفرق».

import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Sheet, Skeleton, Toggle, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import {
  buySubscription,
  buySubscriptionWithCard,
  buySubscriptionWithCredit,
  getMyCommitment,
  getMyLaunchCampaign,
  getMySubscription,
  getSubscriptionHistory,
  listMyCliqClaims,
  listPaymentMethods,
  payySubscriptionWithCliq,
  updateDriver,
} from '@/api/endpoints';
import type { CardOrder, CliqSubscriptionClaim, DriverSubscription, MySubscription, PayMethod, SubscriptionDuration, SubscriptionPlan } from '@/api/types';
import { useCountryConfig, useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { cardFirst } from '@/lib/pay-order';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { useSession } from '@/lib/session';
import { DISPLAY_LOCALE, digits, formatAmount, isZeroAmount, newIdempotencyKey } from '@/lib/utils';
import { COPY, formatRange, stateOf, type State } from '@/screens/Subscription';
import { bankCardMethod, cardFits, cryptoMethod } from '@/screens/t2/CardPayT2';
import { countDays, countHours } from '@/screens/t2/count';

import { CardOrderPage } from '../pay/CardOrder';
import { CliqClaimView } from '../pay/CliqClaim';
import { bankCardVia, isAlgeria } from '../owner-texts';
import type { CardPayHandoff } from '../wallet/CardPay';
import type { PayRequestHandoff } from '../wallet/PayRequest';

/** مدّةُ الخطة كما كتبتها اللوحة (C10) */
export const DURATION_T2: Record<SubscriptionDuration, string> = {
  daily: tr('24 ساعة من لحظة الشراء'),
  weekly: tr('7 أيام'),
  monthly: tr('30 يوماً'),
};

const CHIP: Record<State, { text: string; tone: 'ok' | 'warn' | 'danger' | '' }> = {
  active: { text: tr('ساري'), tone: 'ok' },
  expiring: { text: tr('ينتهي قريباً'), tone: 'warn' },
  expired: { text: tr('منتهٍ'), tone: 'danger' },
  none: { text: tr('لا اشتراك'), tone: '' },
};

/** «أسبوعي» ← «الأسبوعي» — والاسمُ المعرَّفُ يبقى كما هو، واسمٌ لا يبدأ بحرفٍ عربيّ لا يُعرَّف */
function definite(name: string): string {
  if (!/^[؀-ۿ]/.test(name)) return name;
  return name.startsWith('ال') ? name : tr('ال{0}', { 0: name });
}

/** ما بقي حتى نهاية التغطية — وقتٌ لا مال، ومن `coverage_until` */
function remainingLine(until: string, now: number): string {
  const ms = new Date(until).getTime() - now;
  if (ms <= 0) return tr('انتهى');
  const totalHours = Math.floor(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days === 0 && hours === 0) return tr('ينتهي خلال أقل من ساعة');
  if (days === 0) return tr('باقٍ {0}', { 0: countHours(hours) });
  if (hours === 0) return tr('باقٍ {0}', { 0: countDays(days) });
  return tr('باقٍ {0} و{1}', { 0: countDays(days), 1: countHours(hours) });
}

/** «ينتهي الخميس 9 أكتوبر · 23:59» — يومٌ وتاريخٌ وساعةٌ بخاناتٍ لاتينية */
function endsLine(until: string): string {
  const date = new Date(until);
  const day = date.toLocaleDateString(DISPLAY_LOCALE, { weekday: 'long' });
  const dm = date.toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' });
  const time = date.toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
  return tr('ينتهي {0} {1} · {2}', { 0: day, 1: dm, 2: time });
}

/** نهايةُ الفترة المجّانيّة من حملة الانطلاق — `null` حيث لا منحةَ قائمة */
function useFreeUntil(): string | null {
  const [until, setUntil] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getMyLaunchCampaign()
      .then((data) => {
        if (!alive) return;
        const end = data.enabled && data.status === 'granted' ? data.grant_ends_at : null;
        setUntil(end && Date.parse(end) > Date.now() ? end : null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return until;
}

interface SubscriptionProps {
  onBack: () => void;
  /** مطالبةُ كليك تُفتح من رابطها (`/subscription/cliq/:id`) */
  claim?: string | null;
  /** «الدفع بالبطاقة المصرفية» و«بالعملات الرقمية» (`/wallet/card-pay`) — بالباقة ومبلغِها كما حسبه الخادم */
  onCardPay: (handoff: CardPayHandoff) => void;
  /** «اشحن الفرق» و«الدفع ببطاقة» عبر وسيط السوق و«الدفع بتحويلٍ أو نقداً» (`/wallet/pay`) */
  onPayRequest: (handoff: PayRequestHandoff) => void;
  /** «اشحن الفرق» حيث لا شحنَ بطرق السوق: صفحةُ المحفظة بأبوابها */
  onWallet: () => void;
}

export function Subscription({ onBack, claim = null, onCardPay, onPayRequest, onWallet }: SubscriptionProps) {
  const ui = useUi();
  const { user } = useSession();
  const country = user?.country_code;
  const config = useCountryConfig(country);
  const features = config?.features;
  // القناةُ تظهر إن كان مفتاحُها مرفوعاً في دولة الكابتن — والغيابُ معطَّل دائماً
  const cardEnabled = useFeature(country, 'card_enabled');
  // حسابُ كليك لسوقه — و`null` تعني «لم يُضبط»
  const cliqAlias = config?.cliq_alias ?? null;
  const freeUntil = useFreeUntil();

  // المفتاحُ تفاؤليٌّ ويعود عند الرفض: يتحرّك تحت الإصبع، ولا يبقى مرفوعاً وقد رفض الخادم — إذنٌ بمالٍ يُقرأ من الشاشة
  const { profile, refresh: refreshDriver } = useDriver();
  const [autoRenew, setAutoRenew] = useState(false);
  const [savingRenew, setSavingRenew] = useState(false);
  useEffect(() => {
    setAutoRenew(profile?.driver.auto_renew ?? false);
  }, [profile?.driver.auto_renew]);
  const toggleRenew = useCallback(async () => {
    const next = !autoRenew;
    setAutoRenew(next);
    setSavingRenew(true);
    try {
      await updateDriver({ auto_renew: next });
      await refreshDriver();
    } catch {
      setAutoRenew(!next);
    } finally {
      setSavingRenew(false);
    }
  }, [autoRenew, refreshDriver]);

  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [history, setHistory] = useState<DriverSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<string | null>(null);
  // مفتاحٌ لكلِّ خطّةٍ يعيش حتى ينجح الشراء: إعادةٌ بعد ردٍّ ضاع في شبكةٍ ضعيفة لا تكون شراءً ثانياً
  const buyKeys = useRef(new Map<string, string>());
  // خطوةُ تأكيدٍ قبل الخصم
  const [confirming, setConfirming] = useState<SubscriptionPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // نتيجةُ الشراء (نجاحاً أو رفضاً) تُكتب أعلى الصفحة — فتصعد إليها
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (error !== null || done !== null) scroller.current?.scrollTo({ y: 0, animated: true });
  }, [error, done]);

  const load = useCallback(async () => {
    const [mine, past] = await Promise.all([getMySubscription(), getSubscriptionHistory().catch(() => [])]);
    setSubscription(mine);
    setHistory(past);
  }, []);

  const again = useRetry(error !== null && subscription === null);
  useEffect(() => {
    load()
      .then(() => {
        if (again > 0) setError(null);
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الاشتراك')))
      .finally(() => setLoading(false));
  }, [load, again]);

  async function buy(planId: string) {
    setBuying(planId);
    setError(null);
    setDone(null);
    try {
      // مفتاحُ عدم التكرار من العميل: ضغطتان لا تشتريان شهرين — ولا إعادةٌ بعد انقطاع
      const key = buyKeys.current.get(planId) ?? newIdempotencyKey(`sub-${planId.slice(0, 8)}`);
      buyKeys.current.set(planId, key);
      await buySubscription(planId, key);
      buyKeys.current.delete(planId);
      await load();
      setDone(tr('تم التجديد — اشتراكك ساري ✓'));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إتمام الشراء'));
    } finally {
      setBuying(null);
    }
  }

  // ── الدفعُ بكليك: يفتح مطالبةً يدويّةً ثمّ صفحةَ الدفع — ولا اشتراكَ قبل تأكيد المشرف ──
  const [claims, setClaims] = useState<CliqSubscriptionClaim[]>([]);
  const [claimId, setClaimId] = useState<string | null>(claim);
  const loadClaims = useCallback(async () => {
    setClaims(await listMyCliqClaims());
  }, []);

  async function payWithCliq(planId: string) {
    setBuying(planId);
    setError(null);
    try {
      const claim = await payySubscriptionWithCliq(planId);
      setClaims((rows) => [claim, ...rows.filter((row) => row.id !== claim.id)]);
      setClaimId(claim.id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع'));
    } finally {
      setBuying(null);
    }
  }

  // من رابطها: تُقرأ المطالباتُ فتظهر هي
  useEffect(() => {
    if (claim !== null) void loadClaims().catch(() => undefined);
  }, [claim, loadClaims]);

  // ── الدفعُ ببطاقةٍ بعقد المزوّد القديم (`POST /subscriptions/card`): صفحتُه في المتصفّح، والحسمُ يُسأل عنه الخادم ──
  const [cardOrder, setCardOrder] = useState<CardOrder | null>(null);
  async function buyWithCard(planId: string) {
    setBuying(planId);
    setError(null);
    setDone(null);
    try {
      const order = await buySubscriptionWithCard(planId);
      if (!order.redirect_url) {
        // لا اشتراكَ يُنشأ قبل جواب المزوّد، فغيابُ الرابط ليس نصفَ شراء
        setError(tr('تعذّر فتح صفحة الدفع — جرّب مرة أخرى أو ادفع من محفظتك.'));
        return;
      }
      setCardOrder(order);
      await Linking.openURL(order.redirect_url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع'));
    } finally {
      setBuying(null);
    }
  }
  const closeCard = useCallback(() => {
    setCardOrder(null);
    void load().catch(() => undefined);
  }, [load]);

  const open = claimId === null ? null : (claims.find((row) => row.id === claimId) ?? null);
  const openPending = open?.status === 'created';
  // المطالبةُ المعلّقةُ المفتوحة: يُستعلَم كلَّ ١٥ ثانية، ويتوقف عند أيِّ حالٍ نهائية
  useEffect(() => {
    if (!openPending) return undefined;
    const timer = setInterval(() => void loadClaims().catch(() => undefined), 15000);
    return () => clearInterval(timer);
  }, [openPending, loadClaims]);

  const closeClaim = useCallback(() => {
    setClaimId(null);
    // قد تكون أُكِّدت وهو فيها: الحالُ تُقرأ من الخادم لا تُفترض
    void load().catch(() => undefined);
  }, [load]);

  // زرُّ الرجوع في الهاتف يغلق صفحةَ المطالبة أوّلاً
  useEffect(() => {
    if (claimId === null && cardOrder === null) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (cardOrder !== null) closeCard();
      else closeClaim();
      return true;
    });
    return () => sub.remove();
  }, [cardOrder, claimId, closeCard, closeClaim]);

  // رصيدُ الاشتراك من نقاط الالتزام — يُعرض زرُّه حيث الرصيدُ غيرُ صفر، والكفايةُ يحكم بها الخادم
  const [credit, setCredit] = useState<{ amount: string; currency: string } | null>(null);
  useEffect(() => {
    getMyCommitment()
      .then((mine) => setCredit(isZeroAmount(mine.credit_balance) ? null : { amount: mine.credit_balance, currency: mine.currency }))
      .catch(() => undefined);
  }, []);

  async function buyWithCredit(planId: string) {
    setBuying(planId);
    setError(null);
    setDone(null);
    try {
      const key = buyKeys.current.get(`credit-${planId}`) ?? newIdempotencyKey(`credit-${planId.slice(0, 8)}`);
      buyKeys.current.set(`credit-${planId}`, key);
      await buySubscriptionWithCredit(planId, key);
      buyKeys.current.delete(`credit-${planId}`);
      await load();
      setCredit(null);
      setDone(tr('تم التجديد من رصيد الاشتراك ✓'));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إتمام الشراء'));
    } finally {
      setBuying(null);
    }
  }

  // ── طرقُ الدفع في السوق — بمفاتيحها كما في الأصل ──
  const dpaySub = features?.dpay_subscription_enabled === true;
  const cliqPay = features?.cliq_pay_enabled === true;
  const payRequests = features?.payment_requests_enabled === true || dpaySub || cliqPay;
  // النسخةُ الجديدة غلافٌ أصليٌّ دائماً (قناةُ Play): Digistore24 بمفتاح نسخة Play، وFreemius لنسخة الموقع وحدَها فلا يُرسم هنا
  const digistoreOn = features?.digistore24_card_play_enabled === true;
  const bankCardOn =
    features?.nowpay_card_enabled === true || features?.whop_card_enabled === true || features?.polar_card_enabled === true || dpaySub || digistoreOn;
  const cryptoOn = features?.moonpay_driver_enabled === true;
  const wantsMethods = payRequests || bankCardOn || cryptoOn;
  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  useEffect(() => {
    if (!wantsMethods) return undefined;
    let alive = true;
    listPaymentMethods('subscription')
      .then((body) => {
        if (alive) setMethods(body.methods);
      })
      .catch(() => {
        if (alive) setMethods([]);
      });
    return () => {
      alive = false;
    };
  }, [wantsMethods]);
  const marketMethods = payRequests ? methods : null;
  // طريقةُ البطاقة المصرفيّة والعملاتُ الرقميّة ليستا «وسيطَ السوق» — لكلٍّ زرُّه في الورقة
  const gatewayMethod = marketMethods?.find((row) => row.gateway && !row.charge_currency && !row.crypto) ?? null;
  const gatewayName = gatewayMethod?.gateway_name ?? 'Chargily';
  const hasManual = marketMethods === null || marketMethods.some((row) => !row.gateway && row.kind !== 'purchase_code');
  const bankCard = bankCardOn ? bankCardMethod(methods, digistoreOn, false) : null;
  const crypto = cryptoOn ? cryptoMethod(methods) : null;
  const cryptoFirst = config?.crypto_first === true;
  const cardGoesFirst = cardFirst(features ? config?.payment_method_order : null);

  if (cardOrder !== null) return <CardOrderPage key={cardOrder.cart_id} opened={cardOrder} onBack={closeCard} />;
  if (open !== null) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-sub-claim">
        <OrangeHeader testID="sub-claim-header">
          <View style={styles.head}>
            <IconButton testID="sub-claim-back" icon="back" label={tr('رجوع')} onPress={closeClaim} onHeader />
            <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="sub-claim-title">
              {tr('الدفع بكليك')}
            </Txt>
          </View>
        </OrangeHeader>
        <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <CliqClaimView key={open.id} claim={open} paidText={tr('مؤكَّد — اشتراكك فُعِّل')} />
        </ScrollView>
      </View>
    );
  }

  // «سفير TAXO»: اشتراكٌ دائم — لا عدّادَ ولا خططَ ولا تجديد
  const ambassador = subscription?.ambassador === true;
  const plans = subscription?.plans ?? [];
  const currentName = subscription?.current?.plan_name ?? null;
  const state = stateOf(subscription);
  const copy = COPY[state];
  const chip = CHIP[state];
  const current = subscription?.current ?? null;
  const until = subscription?.coverage_until ?? null;
  const now = Date.now();
  // الشريطُ ما مضى من الفترة الحاليّة — وقتٌ من بدايتها إلى نهايتها، لا مال
  const elapsed =
    current && subscription?.is_active
      ? Math.min(
          1,
          Math.max(0, (now - new Date(current.starts_at).getTime()) / (new Date(current.expires_at).getTime() - new Date(current.starts_at).getTime())),
        )
      : null;
  const chipTone = ambassador ? 'ok' : chip.tone;
  const chipBack = chipTone === 'ok' ? ui.c.successSoft : chipTone === 'warn' ? ui.c.warningSoft : chipTone === 'danger' ? ui.c.dangerSoft : ui.c.sunken;
  const chipInk = chipTone === 'ok' ? ui.c.success : chipTone === 'warn' ? ui.c.warning : chipTone === 'danger' ? ui.c.danger : ui.c.muted;

  // ── ورقةُ التأكيد: المبلغُ فيها ما يُخصم فعلاً، والقنواتُ بعللها ──
  const plan = confirming;
  const shortfall = plan?.shortfall && Number(plan.shortfall) > 0 ? plan.shortfall : null;
  const cardViaGateway = !cardEnabled && gatewayMethod !== null && payRequests;
  const planPrice = plan ? (plan.price_to_pay ?? plan.price) : null;
  // حارسُ السعر: طريقةٌ بمبالغَ ثابتة يُرسم زرُّها لخطّةٍ يساوي ما يدفعه الكابتنُ الآن أحدَها وحدَها
  const bankCardFits = plan !== null && bankCard !== null && cardFits(bankCard, planPrice);
  const bankCardRow = !cardEnabled && !cardViaGateway && bankCardFits;
  // أقلُّ دفعٍ بالبطاقة: خطّةٌ ثمنُها تحته لا زرَّ بطاقةٍ لها، ويُقال لماذا
  const bankCardFloor =
    plan !== null && bankCard?.min_amount != null && Number(planPrice) < Number(bankCard.min_amount)
      ? cliqAlias
        ? tr('أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.', { 0: formatAmount(bankCard.min_amount, plan.currency), 1: CURRENCY_LABEL[plan.currency] })
        : tr('أقلُّ دفعٍ بالبطاقة {0} {1}.', { 0: formatAmount(bankCard.min_amount, plan.currency), 1: CURRENCY_LABEL[plan.currency] })
      : null;
  const bankCardLeads = cardGoesFirst && bankCardRow && !bankCardFloor;
  const topUpLeads = shortfall !== null;

  /** صفحةُ البطاقة (أو العملات الرقميّة) للباقة المختارة — تُغلق الورقةُ وتُفتح الصفحةُ فوق الاشتراك */
  const cardPay = (chosen: SubscriptionPlan, viaCrypto: boolean) => {
    setConfirming(null);
    onCardPay({ purpose: 'subscription', planId: chosen.id, planName: chosen.name, amount: chosen.price_to_pay ?? chosen.price, ...(viaCrypto ? { crypto: true } : {}) });
  };

  /** «دفع الاشتراك» بطرق السوق (`/wallet/pay`) — بالباقة وثمنِها كما حسبه الخادم، وبالطريقة إن اختيرت سلفاً */
  const payRequest = (chosen: SubscriptionPlan, methodId?: string) => {
    setConfirming(null);
    onPayRequest({ purpose: 'subscription', planId: chosen.id, planName: chosen.name, amount: chosen.price_to_pay ?? chosen.price, ...(methodId ? { methodId } : {}) });
  };

  const cryptoRow =
    plan !== null && crypto !== null ? (
      <>
        <Button
          testID="sub-confirm-crypto"
          label={tr('الدفع بالعملات الرقمية')}
          kind={cryptoFirst ? 'primary' : 'soft'}
          disabled={buying !== null}
          onPress={() => cardPay(plan, true)}
        />
        <Txt v="caption" color={ui.c.muted}>
          {tr('من محفظتك الرقميّة (USDC وغيرها) — يُفعَّل اشتراكُك فورَ اكتمال الدفع.')}
        </Txt>
      </>
    ) : null;

  const bankCardButton = (kind: 'primary' | 'soft') => (
    <>
      <Button
        testID="sub-confirm-bankcard"
        label={tr('الدفع بالبطاقة المصرفية')}
        kind={kind}
        disabled={buying !== null}
        onPress={() => (plan ? cardPay(plan, false) : undefined)}
      />
      <Txt v="caption" color={ui.c.muted}>
        {tr('ببطاقتك البنكيّة — يُفعَّل اشتراكُك فورَ اكتمال الدفع.')}
      </Txt>
    </>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-subscription">
      <OrangeHeader testID="sub-header">
        <View style={styles.head}>
          <IconButton testID="sub-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="sub-title">
            {tr('الاشتراك')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" ref={scroller} style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.stack} testID="sub-loading">
            <Skeleton height={170} round={radius.card} />
            <Skeleton height={190} round={radius.card} />
            <Skeleton height={190} round={radius.card} />
          </View>
        ) : (
          <>
            {/* بطاقةُ الحال: الخطّةُ وحالُها وما بقي ومتى ينتهي — وحالُ «منتهٍ» و«لا اشتراك» بنصّ الشاشة القائمة */}
            <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="sub-now">
              {subscription?.is_active && current && !ambassador ? (
                <Txt v="caption" color={ui.c.muted} testID="sub-now-label">
                  {tr('اشتراكي الحالي')}
                </Txt>
              ) : null}
              <View style={styles.line}>
                <Txt v="heading" color={ui.c.text} style={styles.grow} numberOfLines={2} testID="sub-now-name">
                  {ambassador ? tr('سفير TAXO') : subscription?.is_active && current ? current.plan_name : copy.title}
                </Txt>
                <View style={[styles.chip, { backgroundColor: chipBack }]} testID="sub-now-chip">
                  <Txt v="caption" color={chipInk} style={styles.strong}>
                    {ambassador ? tr('دائم') : chip.text}
                  </Txt>
                </View>
              </View>
              {ambassador ? (
                <Txt v="label" color={ui.c.text} testID="sub-now-left">
                  {tr('اشتراكُك دائمٌ لا ينتهي — لا تجديدَ ولا دفع.')}
                </Txt>
              ) : subscription?.is_active && until ? (
                <>
                  <Txt style={[styles.left, { color: ui.c.text }]} testID="sub-now-left">
                    {remainingLine(until, now)}
                  </Txt>
                  {elapsed !== null ? (
                    <View style={[styles.track, { backgroundColor: ui.c.sunken }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <View style={[styles.fillBar, { backgroundColor: ui.c.accent, width: `${Math.round(elapsed * 100)}%` }]} />
                    </View>
                  ) : null}
                  <Txt v="caption" color={ui.c.muted} testID="sub-now-end">
                    {endsLine(until)}
                  </Txt>
                  {/* معلومةُ الفترة المجّانيّة لا تضيع */}
                  {freeUntil ? (
                    <Txt v="caption" color={ui.c.muted} testID="sub-free-until">
                      {tr('فترتك المجّانية حتى {0}', { 0: digits(new Date(freeUntil).toLocaleDateString(DISPLAY_LOCALE)) })}
                    </Txt>
                  ) : null}
                </>
              ) : (
                <Txt v="label" color={ui.c.muted} testID="sub-now-left">
                  {copy.body}
                </Txt>
              )}
            </View>

            {/* نتيجةُ الشراء تحت بطاقة الحال وتصعد الصفحةُ إليها (ظهر على S21 — 2104: كانت تحت البطاقات الثلاث فلا تُرى إلا بالتمرير) */}
            {error ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="sub-error">
                <LineIcon name="alert" size={18} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {error}
                </Txt>
              </View>
            ) : null}
            {done ? (
              <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="sub-done">
                <LineIcon name="check" size={18} color={ui.c.success} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {done}
                </Txt>
              </View>
            ) : null}

            {/* العمولةُ بلا نسبةٍ ولا وعدٍ مطلق */}
            <View style={[styles.perk, { backgroundColor: ui.c.successSoft }]} testID="sub-perk">
              <LineIcon name="check" size={18} color={ui.c.success} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('عمولة')}
                </Txt>
                {` ${tr('أقل بكثير من السوق')}`}
              </Txt>
            </View>

            {ambassador ? null : (
              <>
                <Txt v="heading" color={ui.c.text} testID="sub-plans-title">
                  {subscription?.is_active ? tr('جدِّد أو غيّر خطّتك') : tr('اختر خطّتك')}
                </Txt>
                <View style={styles.stack}>
                  {plans.map((row, index) => {
                    const isCurrent = currentName === row.name;
                    const offered = row.price_after_discount !== null && row.offer_name !== null;
                    return (
                      <View
                        key={row.id}
                        style={[styles.card, { backgroundColor: ui.c.surface, borderColor: offered ? ui.c.accent : ui.c.line }]}
                        testID={`sub-plan-${index}`}
                      >
                        {offered && row.offer_saving_percent ? (
                          <View style={[styles.badge, { backgroundColor: ui.c.accent }]} testID={`sub-plan-${index}-badge`}>
                            <Txt v="caption" color={ui.c.headerInk} style={styles.strong}>
                              {tr('عرضٌ لك · وفّر {0}٪', { 0: digits(String(row.offer_saving_percent)) })}
                            </Txt>
                          </View>
                        ) : null}
                        <View style={styles.planTop}>
                          <View style={styles.grow}>
                            {/* الاسمُ كاملاً على سطره (ظهر على S21 — 2104: «TAXO X30 — ش…» وقد زاحمته «الحالية» والسعر) */}
                            <Txt v="heading" color={ui.c.text} numberOfLines={2}>
                              {row.name}
                            </Txt>
                            <View style={styles.nameLine}>
                              <Txt v="caption" color={ui.c.muted} style={styles.shrink}>
                                {DURATION_T2[row.duration_type]}
                              </Txt>
                              {isCurrent ? (
                                <View style={[styles.chip, { backgroundColor: ui.c.sunken }]}>
                                  <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                                    {tr('الحالية')}
                                  </Txt>
                                </View>
                              ) : null}
                            </View>
                          </View>
                          <View style={styles.priceBox}>
                            {/* ولا شطبَ بلا عرض: المشطوبُ للعرض الحقيقيّ وحدَه، والمرسومُ ما يُخصم (`price_to_pay`) */}
                            {offered ? (
                              <Txt v="caption" color={ui.c.muted} style={styles.was}>
                                {`${formatAmount(row.price, row.currency)} ${CURRENCY_LABEL[row.currency]}`}
                              </Txt>
                            ) : null}
                            <Txt style={[styles.price, { color: ui.c.text }]} testID={`sub-plan-${index}-price`}>
                              {formatAmount(row.price_to_pay ?? row.price, row.currency)}
                              <Txt v="caption" color={ui.c.muted}>{` ${CURRENCY_LABEL[row.currency]}`}</Txt>
                            </Txt>
                          </View>
                        </View>
                        <Txt v="caption" color={ui.c.muted}>
                          {tr('تستقبل الطلباتِ طوال المدّة · رحلاتٌ بلا حدّ')}
                        </Txt>
                        {offered ? (
                          <Txt v="caption" color={ui.c.success} style={styles.strong}>
                            {row.offer_ends_at
                              ? tr('{0} — حتى {1}', {
                                  0: row.offer_name ?? '',
                                  1: new Date(row.offer_ends_at).toLocaleDateString(DISPLAY_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }),
                                })
                              : row.offer_name}
                          </Txt>
                        ) : row.exhausted_offer_name ? (
                          <Txt v="caption" color={ui.c.muted}>
                            {tr('استفدتَ من «{0}» من قبل', { 0: row.exhausted_offer_name })}
                          </Txt>
                        ) : null}
                        <Button
                          testID={`sub-plan-${index}-go`}
                          label={
                            isCurrent && subscription?.is_active ? tr('جدِّد {0}', { 0: definite(row.name) }) : tr('اشترك في {0}', { 0: definite(row.name) })
                          }
                          kind={isCurrent || offered ? 'primary' : 'soft'}
                          busy={buying === row.id}
                          disabled={buying !== null}
                          onPress={() => setConfirming(row)}
                        />
                      </View>
                    );
                  })}
                </View>
                {subscription?.is_active && current ? (
                  <Txt v="caption" color={ui.c.muted} center testID="sub-after">
                    {tr('يبدأ بعد انتهاء اشتراكك الحالي، فلا يضيع منه شيء.')}
                  </Txt>
                ) : null}

                {/* التجديدُ التلقائيّ، وسطرُ القنوات */}
                <View style={[styles.card, styles.renew, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="sub-renew">
                  <View style={styles.grow}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('التجديد التلقائي')}
                    </Txt>
                    <Txt v="caption" color={ui.c.muted}>
                      {tr('يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.')}
                    </Txt>
                  </View>
                  <Toggle testID="sub-renew-switch" label={tr('التجديد التلقائي')} value={autoRenew} disabled={savingRenew} onChange={() => void toggleRenew()} />
                </View>

                <Txt v="caption" color={ui.c.muted} testID="sub-fine">
                  {payRequests && gatewayMethod && hasManual
                    ? tr('الشراء هنا من محفظتك، أو بالبطاقة عبر {0} ويُفعَّل فورَ تأكيده، أو بتحويلٍ أو نقداً ويُفعَّل بعد اعتماد فريق المالية.', { 0: gatewayName })
                    : payRequests && gatewayMethod
                      ? tr('الشراء هنا من محفظتك، أو بالبطاقة عبر {0} ويُفعَّل فورَ تأكيده.', { 0: gatewayName })
                      : (payRequests && hasManual) || (!cardEnabled && !cliqAlias)
                        ? tr('الشراء هنا من محفظتك، أو بتحويلٍ أو نقداً بطرق سوقك — ويُفعَّل بعد أن يعتمد فريقُ المالية دفعتَك.')
                        : cardEnabled && !cliqAlias
                          ? tr('الشراء هنا من محفظتك أو ببطاقتك. والكاش تسجّله الإدارة بعد قبضه — ليس من التطبيق.')
                          : cardEnabled
                            ? tr('الشراء هنا من محفظتك أو ببطاقتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.')
                            : tr('الشراء هنا من رصيد محفظتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.')}
                </Txt>
              </>
            )}

            {history.length > 0 ? (
              <>
                <Txt v="heading" color={ui.c.text}>
                  {tr('اشتراكات سابقة')}
                </Txt>
                <View style={[styles.card, styles.rows, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="sub-history">
                  {history.map((item, index) => (
                    <View key={item.id} style={styles.line} testID={`sub-past-${index}`}>
                      <View style={styles.grow}>
                        <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={1}>
                          {item.plan_name}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted}>
                          {formatRange(item.starts_at, item.expires_at)}
                        </Txt>
                        {/* ما وُفِّر فعلاً — `discount_amount` كما يصل، ولا طرح */}
                        {Number(item.discount_amount) > 0 ? (
                          <Txt v="caption" color={ui.c.success}>
                            {`${tr('وفّرتَ')} ${formatAmount(item.discount_amount, item.currency)} ${CURRENCY_LABEL[item.currency]}`}
                          </Txt>
                        ) : null}
                      </View>
                      <View style={styles.pastEnd}>
                        <Txt v="label" color={ui.c.text} style={styles.num}>
                          {`${formatAmount(item.amount_paid, item.currency)} ${CURRENCY_LABEL[item.currency]}`}
                        </Txt>
                        <View style={[styles.chip, { backgroundColor: item.status === 'active' ? ui.c.successSoft : ui.c.sunken }]}>
                          <Txt v="caption" color={item.status === 'active' ? ui.c.success : ui.c.muted} style={styles.strong}>
                            {item.status === 'active' ? tr('ساري') : tr('منتهٍ')}
                          </Txt>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* ورقةُ التأكيد قبل الخصم — آخرُ شاشةٍ يقرؤها قبل أن يتحرّك المال، فالمبلغُ فيها ما يُخصم فعلاً لا سعرُ الخطّة */}
      <Sheet open={plan !== null} onClose={() => setConfirming(null)} title={plan ? `${tr('تأكيد شراء')} ${plan.name}` : undefined} testID="sub-confirm" scroll>
        {plan ? (
          <View style={styles.sheet}>
            <Txt v="caption" color={ui.c.muted} testID="sub-confirm-lead">
              {tr('يُخصم المبلغ من رصيد محفظتك فوراً، ويبدأ الاشتراك من انتهاء تغطيتك الحالية إن كانت سارية.')}
            </Txt>
            <View style={[styles.box, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]} testID="sub-confirm-box">
              <View style={styles.line}>
                <Txt v="label" color={ui.c.muted} style={styles.grow}>
                  {tr('المبلغ')}
                </Txt>
                <Txt style={[styles.boxNum, { color: ui.c.text }]} testID="sub-confirm-amount">
                  {formatAmount(plan.price_to_pay ?? plan.price, plan.currency)}
                  <Txt v="caption" color={ui.c.muted}>{` ${CURRENCY_LABEL[plan.currency]}`}</Txt>
                </Txt>
              </View>
              {/* والسعرُ الأصليُّ يبقى مرئيّاً مشطوباً: من رأى رقماً في البطاقة ثمّ غيرَه وحدَه هنا يظنّها خطّةً أخرى */}
              {plan.price_after_discount && plan.offer_name ? (
                <View style={styles.line}>
                  <Txt v="caption" color={ui.c.success} style={styles.grow}>
                    {plan.offer_name}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted} style={styles.was}>
                    {`${formatAmount(plan.price, plan.currency)} ${CURRENCY_LABEL[plan.currency]}`}
                  </Txt>
                </View>
              ) : null}
              {/* رصيدُك وما ينقصك — قبل الضغط لا بعد الرفض، والأرقامُ كلُّها من الخادم */}
              {subscription?.wallet_balance != null ? (
                <View style={styles.line} testID="sub-confirm-balance">
                  <Txt v="caption" color={ui.c.muted} style={styles.grow}>
                    {tr('رصيدُ المحفظة')}
                  </Txt>
                  <Txt v="label" color={ui.c.text} style={styles.num}>
                    {`${formatAmount(subscription.wallet_balance, plan.currency)} ${CURRENCY_LABEL[plan.currency]}`}
                  </Txt>
                </View>
              ) : null}
              {shortfall ? (
                <View style={styles.line} testID="sub-confirm-short">
                  <Txt v="label" color={ui.c.danger} style={[styles.grow, styles.strong]}>
                    {tr('ينقصك')}
                  </Txt>
                  <Txt v="label" color={ui.c.danger} style={styles.num}>
                    {`${formatAmount(shortfall, plan.currency)} ${CURRENCY_LABEL[plan.currency]}`}
                  </Txt>
                </View>
              ) : null}
            </View>

            {shortfall ? (
              <Button
                testID="sub-confirm-topup"
                label={tr('اشحن الفرق {0} {1}', { 0: formatAmount(shortfall, plan.currency), 1: CURRENCY_LABEL[plan.currency] })}
                kind="primary"
                disabled={buying !== null}
                onPress={() => {
                  // بطرق السوق والمبلغُ مملوءٌ حيث بابُها مشتعل، وإلا صفحةُ المحفظة بأبوابها
                  setConfirming(null);
                  if (payRequests) onPayRequest({ amount: shortfall });
                  else onWallet();
                }}
              />
            ) : null}
            {cryptoFirst ? cryptoRow : null}
            {/* البطاقةُ أوّلاً ومقترحةً مسبقاً حيث رتّبها المالكُ كذلك — والمحفظةُ تحتها زرّاً ثانياً لا محذوفاً */}
            {bankCardLeads ? bankCardButton(cryptoFirst && crypto !== null ? 'soft' : 'primary') : null}
            {credit ? (
              <Button
                testID="sub-confirm-credit"
                label={tr('من رصيد الاشتراك ({0})', { 0: formatAmount(credit.amount, credit.currency) })}
                kind="soft"
                disabled={buying !== null}
                onPress={() => {
                  setConfirming(null);
                  void buyWithCredit(plan.id);
                }}
              />
            ) : null}
            <Button
              testID="sub-confirm-wallet"
              label={tr('خصم من المحفظة')}
              kind={bankCardLeads || topUpLeads ? 'soft' : 'primary'}
              busy={buying !== null}
              disabled={buying !== null}
              onPress={() => {
                setConfirming(null);
                void buy(plan.id);
              }}
            />
            {/* ما لا عقدَ له يُعرض معطَّلاً بعلّته لا يُخفى: المعطَّلُ بعلّته يقول «قادمة» لا «غيرُ موجودة» */}
            {bankCardRow && bankCardFloor ? (
              <Txt v="caption" color={ui.c.muted} testID="sub-confirm-floor">
                {bankCardFloor}
              </Txt>
            ) : bankCardRow && cardGoesFirst ? null : bankCardRow ? (
              bankCardButton('soft')
            ) : (
              <Button
                testID="sub-confirm-card"
                label={tr('الدفع ببطاقة')}
                kind="soft"
                disabled={(!cardEnabled && !cardViaGateway) || buying !== null}
                onPress={() => {
                  // وسيطُ السوق: صفحةُ الدفع بالباقة وطريقتُه مختارةٌ سلفاً؛ وإلا فالبطاقةُ بعقد المزوّد (صفحتُه وعودتُها)
                  if (cardViaGateway && gatewayMethod) payRequest(plan, gatewayMethod.id);
                  else {
                    setConfirming(null);
                    void buyWithCard(plan.id);
                  }
                }}
              />
            )}
            {bankCardRow ? null : cardViaGateway ? (
              <Txt v="caption" color={ui.c.muted}>
                {/* **«الذهبية أو CIB» للجزائر وحدَها** (قرارُ المالك ٢٥/١٢) — ولغيرها «بطاقة بنكية» */}
                {isAlgeria(country) ? tr('الذهبية أو CIB عبر {0} — يُفعَّل اشتراكُك فورَ تأكيده.', { 0: gatewayName }) : bankCardVia(gatewayName)}
              </Txt>
            ) : !cardEnabled ? (
              <Txt v="caption" color={ui.c.muted} testID="sub-confirm-nocard">
                {tr('الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.')}
              </Txt>
            ) : null}

            {cryptoFirst ? null : cryptoRow}
            {payRequests && hasManual ? (
              <Button
                testID="sub-confirm-request"
                label={tr('الدفع بتحويلٍ أو نقداً')}
                kind="soft"
                disabled={buying !== null}
                onPress={() => payRequest(plan)}
              />
            ) : null}
            {/* كليك اليدويّ — يظهر حين يكون لسوقه حسابٌ مضبوط؛ ولا يُدّعى أنه بوّابةٌ آليّة: الشاشةُ التالية تقول إن التحصيل يدويّ */}
            {!payRequests && cliqAlias ? (
              <Button
                testID="sub-confirm-cliq"
                label={tr('الدفع بكليك')}
                kind="soft"
                disabled={buying !== null}
                onPress={() => {
                  setConfirming(null);
                  void payWithCliq(plan.id);
                }}
              />
            ) : null}
            <Button testID="sub-confirm-no" label={tr('تراجع')} kind="ghost" onPress={() => setConfirming(null)} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.xl },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  rows: { gap: space.xl },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  left: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 32 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fillBar: { height: 8, borderRadius: 4 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  planTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  priceBox: { alignItems: 'flex-end' },
  price: { fontFamily: fonts.num, fontSize: 24, lineHeight: 32 },
  was: { fontFamily: fonts.num, textDecorationLine: 'line-through' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  renew: { flexDirection: 'row', alignItems: 'center' },
  pastEnd: { alignItems: 'flex-end', gap: space.sm },
  sheet: { gap: space.lg },
  box: { borderRadius: radius.field, borderWidth: 1, padding: space.xl, gap: space.md },
  boxNum: { fontFamily: fonts.num, fontSize: 20, lineHeight: 28 },
});
