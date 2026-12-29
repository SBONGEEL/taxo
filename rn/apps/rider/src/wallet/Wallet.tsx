// **«المحفظة»** (لسانُ `/wallet`) بمنطق `screens/t2/WalletT2.tsx` ونصوصِها حرفاً — **القراءةُ كاملةً، والأبوابُ بمفاتيحها**:
// الرصيدُ على بطاقة الحبر («الرصيد» لا «الرصيد المتاح»: الراكبُ لا محجوزَ له)، دَينُ الإلغاء **بجانب** الرصيد لا مطروحاً منه، التجميد،
// طلباتُ الشحن قيد المراجعة، والحركاتُ برأس كلِّ شهرٍ وأيقونةِ نوعها والرصيدِ بعد كلٍّ منها **والعملةِ بجانب كلِّ مبلغ**.
// الطلباتُ هي هي: `GET /wallet/me` و`/wallet/me/transactions` (ثلاثون) و`/wallet/me/topups` (عشرة، ويُعرض المعلَّقُ منها) معاً عند الفتح.
//
// **المفاتيح**: `wallet_enabled` يخفي الشحنَ والتحويلَ لا الرقم · `wallet_transfer_enabled` · `taxo_cards_enabled` · `loyalty_enabled` ·
// `gift_points_enabled` · `rider_plans_enabled` · و«باقاتي» حيث الباقاتُ تعمل أو للراكب باقة. **ولا زرَّ شحنٍ بلا قناةِ شحن.**
//
// **«شحن الرصيد»** ورقةٌ (`TopupSheet.tsx`) تجمع المبلغَ والقناةَ ثمّ تسلّم إلى صفحة الدفع؛ و**«طلبات الدفع»** بحالها وسببِ رفضها أو
// إلغائها أو ردّها كما كُتب، و«أكمل الدفع» و«إلغاء» للمعلَّق بيد صاحبه، و«الإيصال» لما اعتُمد (رابطُه القصيرُ العمر يُفتح في متصفّح الهاتف).
//
// **ما لم يُبنَ بعدُ ويُقال باسمه عند الضغط**: صفحاتُ الأبواب (نقاطي، نقاطُ الهدايا، اشتراكي، باقاتي)، وقناتا «بطاقة» و«كليك» القديمتان.
// **وما لا يُرسم حتى تُبنى صفحتُه**: قسمُ «طرق الدفع» (مربّعاتُ البطاقة وكليك والعملات) وزرُّ «عروضي».

import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { StatusScrim, Button, LineIcon, type LineName, Press, Skeleton, Txt, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { cancelPaymentRequest, getMyKmPackages, getWallet, listMyPaymentRequests, listPaymentMethods, listTopups, listTransactions, receiptLink, resumePaymentCheckout } from '@/api/endpoints';
import type { MyPaymentRequest, PayMethod, TopupRequest, Wallet as WalletBody, WalletTransaction, WalletTransactionType } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { PAYMENT_REQUEST_STATUS_LABEL, TOPUP_STATUS_LABEL, TRANSACTION_LABEL } from '@/lib/labels';
import { cardFirst } from '@/lib/pay-order';
import { roundingUnit } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { currencyLabel, formatAmount, formatMoney } from '@/lib/utils';
import { byMonth, startOfToday, whenParts } from '@/screens/t2/when';

import { Blank } from '../account/Blank';
import { goToCheckout } from './checkout';
import { phaseLabel } from './payParts';
import { TopupSheet } from './TopupSheet';

/** أيقونةُ كلِّ نوع — وما لم تُرسم أيقونتُه فبأيقونة المحفظة. */
const TX_ICON: Partial<Record<WalletTransactionType, LineName>> = {
  ride_payment: 'rides',
  tip_payment: 'rides',
  cancellation_fee: 'rides',
  cancellation_compensation: 'rides',
  topup: 'plus',
  transfer_in: 'swap',
  transfer_out: 'swap',
  guarantee_hold: 'lock',
  guarantee_refund: 'lock',
  guarantee_compensation: 'lock',
  commute_prepay: 'calendar',
  commute_credit: 'calendar',
  intercity_hold: 'nav',
  intercity_refund: 'nav',
  cashback: 'fire',
  goal_reward: 'trophy',
  loyalty_reward: 'star',
  rider_plan_payment: 'card',
  taxo_card: 'card',
  cross_transfer_out: 'swap',
  cross_transfer_in: 'swap',
  cross_transfer_fee: 'swap',
  card_purchase: 'card',
};

interface WalletProps {
  /** يتغيّر بعد كلِّ فعلٍ يمسّ الرصيد خارج هذه الشاشة — فتُقرأ من الخادم ثانيةً */
  stamp: number;
  /** بابٌ من أبواب المحفظة بمساره في التطبيق الحاليّ — ما بُني يُفتح، وما لم يُبنَ يُقال باسمه */
  onPath: (path: string, title: string) => void;
  /** قناةٌ قديمةٌ من ورقة الشحن — إلى صفحتها بالمبلغ */
  onChannel: (amount: string, channel: 'card' | 'cliq') => void;
  /** صفحةُ الدفع بطرق السوق (`/wallet/pay`) — بما اختير في ورقة الشحن */
  onPay: (handoff: { amount?: string; methodId: string }) => void;
  /** طلبُ فتح ورقة «شحن الرصيد» بمبلغٍ مكتوب («اشحن الفرق» في «باقاتي») — كلُّ `round` جديدٍ فتحٌ واحد */
  topupAsk?: { amount?: string; round: number } | null;
  /** أُخذ الطلبُ وفُتحت الورقة — فيُمحى عند صاحبه ولا تُفتح ثانيةً حين تُركَّب المحفظةُ من جديد */
  onTopupAskTaken?: () => void;
}

export function Wallet({ stamp, onPath, onChannel, onPay, topupAsk = null, onTopupAskTaken }: WalletProps) {
  const ui = useUi();
  const clearance = useBarClearance();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);

  const [wallet, setWallet] = useState<WalletBody | null>(null);
  const [entries, setEntries] = useState<WalletTransaction[]>([]);
  const [topups, setTopups] = useState<TopupRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([getWallet(), listTransactions(30), listTopups(10)])
      .then(([balance, history, requests]) => {
        setWallet(balance);
        setEntries(history);
        setTopups(requests.filter((request) => request.status === 'pending'));
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة المحفظة')))
      .finally(() => setLoading(false));
  }, []);
  const again = useRetry(error !== null && wallet === null);
  useEffect(load, [load, stamp, again]);

  const walletEnabled = country?.features.wallet_enabled === true;
  const cardEnabled = country?.features.card_enabled === true;
  const cliqPay = country?.features.cliq_pay_enabled === true;
  const cliqEnabled = country?.features.cliq_enabled === true && !cliqPay;
  const transferEnabled = country?.features.wallet_transfer_enabled === true;
  const taxoCards = country?.features.taxo_cards_enabled === true;
  const dpayTopup = country?.features.dpay_topup_enabled === true;
  const payRequests = country?.features.payment_requests_enabled === true || dpayTopup;
  const whopTopup = country?.features.whop_rider_topup_enabled === true;
  const cryptoTopup = country?.features.moonpay_rider_enabled === true;
  const plansEnabled = country?.features.rider_plans_enabled === true;
  const loyaltyEnabled = country?.features.loyalty_enabled === true;
  const giftPointsEnabled = country?.features.gift_points_enabled === true;
  // «باقاتي» — حيث الباقاتُ تعمل أو للراكب باقة (إعدادُ الدولة نفسُه، لا مفتاحَ ميزةٍ ثانٍ يناقضه)
  const [packagesShown, setPackagesShown] = useState(false);
  useEffect(() => {
    getMyKmPackages()
      .then((mine) => setPackagesShown(mine.enabled || mine.packages.length > 0))
      .catch(() => setPackagesShown(false));
  }, []);

  // **نظامُ الدفع الجديد** — طلبان خلف مفاتيحه وحدَها: مطفأةً لا طلبَ يزيد ولا قسمَ يُرسم
  const [topupOpen, setTopupOpen] = useState(false);
  // مبلغُ الطلب القادم من شاشةٍ أخرى — يُكتب في الورقة مرّةً، ويُنسى حين تُغلق
  const [askedAmount, setAskedAmount] = useState<string | undefined>(undefined);
  const askRound = topupAsk?.round ?? 0;
  useEffect(() => {
    if (!topupAsk) return;
    setAskedAmount(topupAsk.amount);
    setTopupOpen(true);
    onTopupAskTaken?.();
    // الطلبُ يُعرَّف بجولته — المبلغُ نفسُه مرّتين فتحان
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askRound]);
  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  const [requests, setRequests] = useState<MyPaymentRequest[]>([]);
  const [resuming, setResuming] = useState<string | null>(null);
  useEffect(() => {
    if (!payRequests && !whopTopup && !cryptoTopup && !cliqPay) return undefined;
    let cancelled = false;
    Promise.all([listPaymentMethods('wallet_topup'), listMyPaymentRequests(10)])
      .then(([body, mine]) => {
        if (cancelled) return;
        setMethods(body.methods);
        setChoices(body.topup_choices ?? []);
        setRequests(mine);
      })
      .catch(() => {
        if (!cancelled) setMethods([]);
      });
    return () => {
      cancelled = true;
    };
  }, [payRequests, whopTopup, cryptoTopup, cliqPay, stamp]);
  // **كليك الأردن اليدويّ** — مشتعلاً يحلّ محلَّ باب كليك القديم في الشحن
  const cliqMethod = cliqPay && walletEnabled ? (methods?.find((row) => row.code === 'cliq') ?? null) : null;
  const whopCard = whopTopup ? (methods?.find((row) => row.code === 'whop_rider_card') ?? null) : null;
  // **البطاقةُ أوّلاً** حيث رتّبها المالكُ كذلك — وكليكُ تحتها كما هو
  const cardOnTop = cardFirst(country?.payment_method_order) && whopCard !== null;
  const cryptoPay = cryptoTopup ? (methods?.find((row) => row.code === 'moonpay_rider') ?? null) : null;
  const cryptoOnTop = country?.crypto_first === true;

  async function cancelRequest(id: string) {
    try {
      const updated = await cancelPaymentRequest(id);
      setRequests((rows) => rows.map((row) => (row.id === id ? updated : row)));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إلغاء الطلب'));
    }
  }

  /** **«أكمل الدفع»** — صفحةُ الوسيط نفسُها لا صفحةٌ ثانية؛ وما لم تعد تنتظر يُقال ويُحدَّث سطرُه */
  async function continueRequest(id: string) {
    if (resuming !== null) return;
    setResuming(id);
    setError(null);
    try {
      await goToCheckout(id, (await resumePaymentCheckout(id)).checkout_url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع — أعد المحاولة'));
      listMyPaymentRequests(10)
        .then(setRequests)
        .catch(() => undefined);
    } finally {
      setResuming(null);
    }
  }

  // لا زرَّ شحنٍ بلا قناةِ شحن — الورقةُ كانت تُفتح بحقل مبلغٍ ولا قناةَ تحته
  const canTopup = cardEnabled || cliqEnabled || payRequests || whopTopup || cryptoTopup || cliqMethod !== null;

  const tiles: { id: string; icon: LineName; label: string; path: string }[] = [
    ...(taxoCards ? [{ id: 'card', icon: 'card' as LineName, label: tr('شحن ببطاقة TAXO'), path: '/wallet/card' }] : []),
    ...(loyaltyEnabled ? [{ id: 'loyalty', icon: 'star' as LineName, label: tr('نقاطي'), path: '/loyalty' }] : []),
    ...(giftPointsEnabled ? [{ id: 'gift-points', icon: 'heart' as LineName, label: tr('نقاط الهدايا'), path: '/gift-points' }] : []),
    ...(plansEnabled ? [{ id: 'plans', icon: 'level' as LineName, label: tr('اشتراكي'), path: '/plans' }] : []),
    ...(packagesShown ? [{ id: 'packages', icon: 'grid' as LineName, label: tr('باقاتي'), path: '/packages' }] : []),
    ...(transferEnabled ? [{ id: 'transfer', icon: 'swap' as LineName, label: tr('تحويل لصديق'), path: '/wallet/transfer' }] : []),
  ];

  const today = startOfToday();
  const months = byMonth(entries, (entry) => entry.created_at);
  const box = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-wallet">
      <StatusScrim />
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: clearance + space.section }]} showsVerticalScrollIndicator={false}>
        <Txt v="display" color={ui.c.text} testID="wallet-title">
          {tr('المحفظة')}
        </Txt>

        {loading && wallet === null ? (
          <View style={styles.stack} testID="wallet-loading">
            <Skeleton height={176} round={radius.card} />
            <Skeleton height={220} round={radius.card} />
          </View>
        ) : (
          <>
            <View style={[styles.balance, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]} testID="wallet-balance">
              {/* «الرصيد» لا «الرصيد المتاح» — الراكبُ لا محجوزَ له */}
              <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
                {tr('الرصيد')}
              </Txt>
              <View style={styles.amountRow}>
                <Txt v="display" color={ui.c.onInk} style={styles.num} testID="wallet-balance-amount">
                  {formatAmount(wallet?.balance, wallet?.currency)}
                </Txt>
                <Txt v="label" color={ui.c.onInk} style={styles.dim}>
                  {currencyLabel(wallet?.currency)}
                </Txt>
              </View>
              {walletEnabled ? (
                <>
                  {canTopup ? (
                    <Button
                      testID="wallet-topup"
                      kind="primary"
                      size="md"
                      icon="plus"
                      label={tr('شحن الرصيد')}
                      onPress={() => {
                        setAskedAmount(undefined);
                        setTopupOpen(true);
                      }}
                    />
                  ) : null}
                  {/* الأزرارُ الأخرى شبكةُ مربّعاتٍ متساوية — وكلُّ زرٍّ بشرطه */}
                  {tiles.length > 0 ? (
                    <View style={styles.tiles} testID="wallet-tiles">
                      {tiles.map((tile) => (
                        <Press
                          key={tile.id}
                          testID={`wallet-tile-${tile.id}`}
                          label={tile.label}
                          onPress={() => onPath(tile.path, tile.label)}
                          outerStyle={styles.tileOuter}
                          style={[styles.tile, { borderColor: ui.c.inkBorder }]}
                        >
                          <LineIcon name={tile.icon} size={20} color={ui.c.onInk} />
                          <Txt v="caption" color={ui.c.onInk} center style={styles.strong} numberOfLines={2}>
                            {tile.label}
                          </Txt>
                        </Press>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : (
                <Txt v="caption" color={ui.c.onInk} style={styles.dim} testID="wallet-disabled">
                  {tr('المحفظة غير مفعّلة في بلدك حالياً — رصيدك محفوظ ويظهر هنا.')}
                </Txt>
              )}
            </View>

            {/* دَينُ الإلغاء بجانب الرصيد لا مطروحاً منه — ورقمُه من الخلفيّة */}
            {Number(wallet?.cancellation_debt ?? 0) > 0 ? (
              <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID="wallet-debt">
                <LineIcon name="alert" size={18} color={ui.c.warning} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {`${tr('عليك رسومُ إلغاء')} ${formatMoney(wallet?.cancellation_debt, wallet?.currency)} ${tr('— تُخصم تلقائياً من أول شحنٍ لمحفظتك.')}`}
                </Txt>
              </View>
            ) : null}
            {wallet?.frozen ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} testID="wallet-frozen">
                <LineIcon name="lock" size={18} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {tr('محفظتك مجمّدة مؤقتاً — راجع الدعم')}
                </Txt>
              </View>
            ) : null}

            {error ? (
              <>
                <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="wallet-error">
                  <LineIcon name="alert" size={18} color={ui.c.danger} />
                  <Txt v="label" color={ui.c.text} style={styles.grow}>
                    {error}
                  </Txt>
                </View>
                <Button testID="wallet-retry" kind="soft" size="md" label={tr('أعد المحاولة')} busy={loading} onPress={load} />
              </>
            ) : null}

            {topups.length > 0 ? (
              <>
                <Txt v="label" color={ui.c.muted} style={styles.group}>
                  {tr('طلبات شحن قيد المراجعة')}
                </Txt>
                <View style={box} testID="wallet-topups">
                  {topups.map((request) => {
                    const when = whenParts(request.created_at, today);
                    return (
                      <View key={request.id} style={styles.tx} testID={`wallet-topup-${request.id}`}>
                        <View style={[styles.txIcon, { backgroundColor: ui.c.sunken }]}>
                          <LineIcon name="history" size={18} color={ui.c.text} />
                        </View>
                        <View style={styles.grow}>
                          <Txt v="label" color={ui.c.text} style={styles.strong}>
                            {formatMoney(request.amount, request.currency)}
                          </Txt>
                          <Txt v="caption" color={ui.c.muted}>
                            {`${when.day} · ${when.time}`}
                          </Txt>
                        </View>
                        <View style={[styles.chip, { backgroundColor: ui.c.warningSoft }]}>
                          <Txt v="caption" color={ui.c.warning} style={styles.strong}>
                            {TOPUP_STATUS_LABEL[request.status]}
                          </Txt>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            ) : null}

            {/* **طلباتُ الدفع** — بحالها، وسببُ رفضها أو إلغائها أو ردّها كما كتبه الموظّف تحتها، وإلغاءُ المعلَّق بيد صاحبه */}
            {payRequests && requests.length > 0 ? (
              <>
                <Txt v="label" color={ui.c.muted} style={styles.group}>
                  {tr('طلبات الدفع')}
                </Txt>
                <View style={box} testID="wallet-requests">
                  {requests.map((request, index) => {
                    const when = whenParts(request.created_at, today);
                    const reason = request.rejection_reason ?? request.refund_reason ?? request.outcome_note ?? (request.status === 'cancelled' ? request.cancel_reason : null);
                    // **دفعةُ وسيطٍ معلَّقة** لم تُدفع بعد — لا يراجعها أحد
                    const awaiting = request.status === 'pending' && request.gateway === true && request.phase !== 'processing';
                    // **«قيد المعالجة»**: دُفع ويُعالَج — لا «أكمل» ولا «إلغاء»
                    const processing = request.status === 'pending' && request.phase === 'processing';
                    const tone = request.status === 'approved' ? ui.c.success : request.status === 'pending' ? ui.c.warning : ui.c.muted;
                    const soft = request.status === 'approved' ? ui.c.successSoft : request.status === 'pending' ? ui.c.warningSoft : ui.c.sunken;
                    return (
                      <View key={request.id} style={styles.request} testID={`wallet-request-${index}`}>
                        <View style={styles.tx}>
                          <View style={[styles.txIcon, { backgroundColor: ui.c.sunken }]}>
                            <LineIcon name={request.status === 'pending' ? 'history' : request.status === 'approved' ? 'check' : 'note'} size={18} color={ui.c.text} />
                          </View>
                          <View style={styles.grow}>
                            <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={2}>
                              {`${formatMoney(request.credited_amount ?? request.amount, request.currency)} · ${request.provider_name}`}
                            </Txt>
                            {/* ومرجعُ دفعة الوسيط معرّفُ صفحته — لا يعني لصاحبها شيئاً، فالوقتُ مكانَه */}
                            <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                              {`${when.day} · ${request.gateway ? when.time : (request.reference ?? when.time)}`}
                            </Txt>
                            {reason ? (
                              <Txt v="caption" color={ui.c.text} testID={`wallet-request-${index}-reason`}>
                                {reason}
                              </Txt>
                            ) : null}
                          </View>
                          <View style={[styles.chip, { backgroundColor: soft }]}>
                            <Txt v="caption" color={tone} style={styles.strong} testID={`wallet-request-${index}-state`}>
                              {phaseLabel(request) ?? PAYMENT_REQUEST_STATUS_LABEL[request.status]}
                            </Txt>
                          </View>
                        </View>
                        {request.status === 'approved' || request.status === 'refunded' || awaiting || (request.status === 'pending' && !processing) ? (
                          <View style={styles.requestActions}>
                            {request.status === 'approved' || request.status === 'refunded' ? (
                              <Button
                                testID={`wallet-request-${index}-receipt`}
                                label={tr('الإيصال')}
                                kind="ghost"
                                size="sm"
                                onPress={() =>
                                  void receiptLink(request.id)
                                    .then(({ url }) => Linking.openURL(url))
                                    .catch(() => undefined)
                                }
                              />
                            ) : null}
                            {awaiting ? (
                              <Button
                                testID={`wallet-request-${index}-continue`}
                                label={resuming === request.id ? tr('يُفتح…') : tr('أكمل الدفع')}
                                kind="soft"
                                size="sm"
                                disabled={resuming !== null}
                                onPress={() => void continueRequest(request.id)}
                              />
                            ) : null}
                            {request.status === 'pending' && !processing ? (
                              <Button testID={`wallet-request-${index}-cancel`} label={tr('إلغاء')} kind="ghost" size="sm" onPress={() => void cancelRequest(request.id)} />
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </>
            ) : null}

            <View style={styles.sectionHead}>
              <Txt v="label" color={ui.c.muted} style={[styles.grow, styles.strong]}>
                {tr('الحركات')}
              </Txt>
              {months.length > 0 ? (
                <Txt v="caption" color={ui.c.muted}>
                  {months[0].label}
                </Txt>
              ) : null}
            </View>
            {entries.length === 0 ? (
              error ? null : (
                <Blank testID="wallet-none" icon="wallet" title={tr('لا عمليات بعد')} hint={tr('ستظهر هنا كل حركة على رصيدك.')} />
              )
            ) : (
              months.map((month, index) => (
                <View key={month.label} style={styles.stack}>
                  {/* الشهرُ الأوّلُ في رأس القسم، وما بعده رأسٌ لكلِّ شهر */}
                  {index > 0 ? (
                    <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                      {month.label}
                    </Txt>
                  ) : null}
                  <View style={box}>
                    {month.items.map((entry) => {
                      const credit = !entry.amount.trimStart().startsWith('-');
                      const when = whenParts(entry.created_at, today);
                      return (
                        <View key={entry.id} style={styles.tx} testID={`wallet-tx-${entry.id}`}>
                          <View style={[styles.txIcon, { backgroundColor: credit ? ui.c.successSoft : ui.c.sunken }]}>
                            <LineIcon name={TX_ICON[entry.type] ?? 'wallet'} size={18} color={credit ? ui.c.success : ui.c.text} />
                          </View>
                          <View style={styles.grow}>
                            <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={2}>
                              {TRANSACTION_LABEL[entry.type]}
                            </Txt>
                            <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                              {`${when.day} · ${entry.reference ?? when.time}`}
                            </Txt>
                          </View>
                          <View style={styles.txEnd}>
                            <Txt v="label" color={credit ? ui.c.success : ui.c.text} style={styles.num}>
                              {`${credit ? '+' : ''}${formatAmount(entry.amount, entry.currency)} ${currencyLabel(entry.currency)}`}
                            </Txt>
                            <Txt v="caption" color={ui.c.muted}>
                              {`${tr('الرصيد')} ${formatAmount(entry.balance_after, entry.currency)}`}
                            </Txt>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      <TopupSheet
        open={topupOpen}
        onClose={() => {
          setTopupOpen(false);
          setAskedAmount(undefined);
        }}
        startAmount={askedAmount}
        currency={country?.currency}
        unit={roundingUnit(country)}
        cardEnabled={cardEnabled}
        cliqEnabled={cliqEnabled}
        methods={payRequests ? (methods ?? []) : cliqMethod ? [cliqMethod] : undefined}
        choices={choices}
        whopCard={walletEnabled ? whopCard : null}
        cardOnTop={cardOnTop}
        cryptoPay={walletEnabled ? cryptoPay : null}
        cryptoOnTop={cryptoOnTop}
        onPay={(handoff) => {
          setTopupOpen(false);
          onPay(handoff);
        }}
        onCard={() => {
          setTopupOpen(false);
          onPath('/wallet/card', tr('شحن ببطاقة TAXO'));
        }}
        onChannel={(amount, channel) => {
          setTopupOpen(false);
          onChannel(amount, channel);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { padding: space.page, paddingTop: space.section, gap: space.xl },
  stack: { gap: space.lg },
  balance: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  dim: { opacity: 0.8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  num: { fontFamily: fonts.num },
  strong: { fontFamily: fonts.bold },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tileOuter: { flexBasis: '30%', flexGrow: 1 },
  tile: { minHeight: 76, borderRadius: radius.field, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.md },
  group: { marginTop: space.md, fontFamily: fonts.bold },
  sectionHead: { flexDirection: 'row', alignItems: 'center', marginTop: space.md },
  card: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.md },
  tx: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 64, paddingVertical: space.md },
  txIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  txEnd: { alignItems: 'flex-end' },
  request: { paddingBottom: space.sm },
  requestActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space.md },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
});
