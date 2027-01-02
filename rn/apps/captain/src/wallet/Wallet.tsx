// **محفظةُ الكابتن — «البطاقة»** (`/wallet`، وجهةُ تبويب «الأرباح» في التطبيق الحاليّ) و**«الحركات»** (`/wallet/ledger`).
// بمنطق `screens/t2/WalletT2.tsx` و`LedgerT2.tsx` وبيت بياناتهما (`useWalletScreen`) ونصوصِها حرفاً: الرصيدُ الكلّيُّ بارزاً، وتحته المتاحُ
// للسحب والمحجوزُ بشريطٍ يقول حصّتيهما، ثمّ الأزرار، ثمّ لمَ لا يُسحب، ثمّ ما يُقال عن الرصيد حين يقع، ثمّ آخرُ الحركات والأبواب.
//
// **ولا حسابَ مالٍ هنا**: المتاحُ والمحجوزُ وحصّتاهما ولمَ لا يُسحب وكم ينقص وصافي كلِّ يوم — كلُّها من الخادم كما تصل، والإشارةُ من نصّ
// المبلغ. وما لم تصله الدفعاتُ بعدُ (ورقةُ السحب، الشحن، سدادُ المستحقات، طلباتُ السحب) يقول ذلك باسمه ولا يتظاهر.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { Button, IconButton, InkSurface, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, Wordmark, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getDriverWallet, listLedgerDays, listWalletTransactions, listWithdrawals } from '@/api/endpoints';
import type { DriverWallet, WalletTransaction, WalletTransactionType, Withdrawal } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL, formatWhen } from '@/lib/rideFormat';
import { DISPLAY_LOCALE, digits, formatAmount, zeroAmount } from '@/lib/utils';
import { useSession } from '@/lib/session';
import { TRANSACTION_LABEL, WITHDRAWAL_METHOD_LABEL, WITHDRAWAL_STATUS_LABEL, isDebit, unsigned, withdrawalTone } from '@/lib/walletFormat';
import { startOfToday, whenParts } from '@/screens/t2/when';

import { PayRequests } from './PayRequests';
import { WithdrawSheet } from './Withdraw';

const PAGE_SIZE = 20;
/** كم حركةً تُعرض في المحفظة — وبقيّتُها في «الحركات» */
const RECENT = 8;
/** الطلبُ القائم هو ما حُجز مبلغُه ولم يُدفع بعد */
const HOLDING: ReadonlySet<Withdrawal['status']> = new Set(['pending', 'approved']);

/** **حالُ المحفظة — بيتٌ واحدٌ للشاشتين** (المحفظة والحركات) */
function useCaptainWallet(active: boolean) {
  const [wallet, setWallet] = useState<DriverWallet | null>(null);
  const [entries, setEntries] = useState<WalletTransaction[]>([]);
  const [holds, setHolds] = useState<Withdrawal[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [mine, ledger, requests] = await Promise.all([getDriverWallet(), listWalletTransactions(PAGE_SIZE, 0), listWithdrawals(PAGE_SIZE, 0)]);
    setWallet(mine);
    setEntries(ledger);
    setMore(ledger.length === PAGE_SIZE);
    setHolds(requests.filter((request) => HOLDING.has(request.status)));
    setError(null);
  }, []);

  const again = useRetry(active && error !== null && wallet === null);
  useEffect(() => {
    if (!active) return;
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة المحفظة')));
  }, [load, active, again]);

  async function loadMore() {
    setBusy(true);
    try {
      const page = await listWalletTransactions(PAGE_SIZE, entries.length);
      setEntries((current) => [...current, ...page]);
      setMore(page.length === PAGE_SIZE);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الحركات'));
    } finally {
      setBusy(false);
    }
  }

  return { wallet, entries, holds, more, busy, error, loadMore, reload: load };
}

interface WalletProps {
  /** التبويبُ ظاهر — تُقرأ المحفظةُ من جديد عند كلِّ ظهور */
  active: boolean;
  onEarnings: () => void;
  onLedger: () => void;
  onWithdrawals: () => void;
  onDebt: () => void;
  onRides: () => void;
  /** «شحن ببطاقة TAXO» (`/wallet/card`) */
  onCard: () => void;
  /** «شحن» بطرق السوق (`/wallet/pay`) */
  onTopUp: () => void;
  /** «نقاط الهدايا» ومتجرُها (`/gift-points`) */
  onGifts: () => void;
}

export function Wallet({ active, onEarnings, onLedger, onWithdrawals, onDebt, onRides, onCard, onTopUp, onGifts }: WalletProps) {
  const ui = useUi();
  const clearance = useBarClearance();
  const w = useCaptainWallet(active);
  const { profile, refresh: refreshDriver } = useDriver();
  const [sheet, setSheet] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const features = useCountryConfig(profile?.user?.country_code)?.features;
  // الصرفُ موقوف — حارسٌ غيابُه يعمل، فيُسأل عن `=== false` صراحةً
  const payoutStopped = features?.withdrawal_payout_enabled === false;
  const cliqPay = features?.cliq_pay_enabled === true;
  const payRequests = features?.payment_requests_enabled === true || cliqPay;
  const taxoCards = features?.taxo_cards_enabled === true;
  const giftPoints = features?.gift_points_enabled === true;

  const head = (
    <OrangeHeader testID="wallet-header">
      <View style={styles.head}>
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="wallet-title">
          {tr('المحفظة')}
        </Txt>
        <Press testID="wallet-earnings" role="link" label={tr('تفاصيل الأرباح')} onPress={onEarnings} style={styles.headAction}>
          <Txt v="label" color={ui.c.onHeader} style={styles.strong}>
            {tr('تفاصيل الأرباح')}
          </Txt>
        </Press>
      </View>
    </OrangeHeader>
  );

  if (!w.wallet) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-wallet">
        {head}
        <View style={styles.content}>
          {w.error ? (
            <Note icon="alert" tone="danger" testID="wallet-error">
              {w.error}
            </Note>
          ) : (
            <View style={styles.stack} testID="wallet-loading">
              <Skeleton height={210} round={radius.card} />
              <Skeleton height={60} round={radius.button} />
              <Skeleton height={160} round={radius.card} />
            </View>
          )}
        </View>
      </View>
    );
  }

  const wallet = w.wallet;
  const currency = CURRENCY_LABEL[wallet.currency];
  const block = wallet.withdrawal_block;
  // لا مبلغَ يُحسب: تحت الحدّ لا شيءَ يُسحب، فيُكتب صفرُ العملة
  const free = block === null || block === 'nothing_available' ? wallet.available_for_withdrawal : zeroAmount(wallet.currency);
  const minimum = `${formatAmount(wallet.min_withdrawal_amount, wallet.currency)} ${currency}`;
  const hasMinimum = Number(wallet.min_withdrawal_amount) > 0;
  const hasReserve = Number(wallet.withdrawal_reserve_amount) > 0;
  const topUp = payRequests || taxoCards;
  const share = (value: number) => Math.max(0, Math.min(100, value * 100));
  const firstHold = w.holds[0];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-wallet">
      {head}
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: clearance + space.lg }]} showsVerticalScrollIndicator={false}>
        {/* ── البطاقة: الكلّيُّ بارزاً، والمتاحُ والمحجوزُ وحصّتاهما ── */}
        <View style={styles.cardInk} accessibilityLabel={tr('الرصيد الكلي')} testID="wallet-card">
          <InkSurface id="taxo-wallet" />
          <View style={styles.cardTop}>
            <Txt v="label" color={ui.c.onInk} style={styles.dim}>
              {tr('الرصيد الكلي')}
            </Txt>
            <Wordmark size={15} color={ui.c.onInk} back={ui.c.accent} />
          </View>
          <View style={styles.totalRow}>
            <Txt style={[styles.totalNum, { color: ui.c.onInk }]} testID="wallet-balance">
              {formatAmount(wallet.balance, wallet.currency)}
            </Txt>
            <Txt v="label" color={ui.c.onInk} style={styles.dim}>
              {currency}
            </Txt>
          </View>
          <View style={styles.bar}>
            <View style={[styles.barPart, { width: `${share(wallet.available_share)}%`, backgroundColor: block === null || block === 'nothing_available' ? ui.c.accent : ui.c.muted }]} />
            <View style={styles.grow} />
            <View style={[styles.barPart, { width: `${share(wallet.reserved_share)}%`, backgroundColor: ui.c.onInk, opacity: 0.4 }]} />
          </View>
          <View style={styles.parts}>
            <View style={styles.part} testID="wallet-free">
              <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
                {tr('متاح للسحب')}
              </Txt>
              <Txt style={[styles.partNum, { color: block === null ? ui.c.onInk : ui.c.muted }]}>{`${formatAmount(free, wallet.currency)} ${currency}`}</Txt>
            </View>
            {/* ما فوق المجمّد وتحت حدِّ السحب: له في رصيده العاديّ، ويُفتح سحبُه عند الحدّ (أمرُ المالك ٢٨/١٢) */}
            {block === 'below_minimum' && Number(wallet.available_for_withdrawal) > 0 ? (
              <View style={styles.part} testID="wallet-plain">
                <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
                  {tr('العادي')}
                </Txt>
                <Txt style={[styles.partNum, { color: ui.c.onInk }]}>{`${formatAmount(wallet.available_for_withdrawal, wallet.currency)} ${currency}`}</Txt>
              </View>
            ) : null}
            <View style={styles.part} testID="wallet-held">
              <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
                {tr('المجمّد')}
              </Txt>
              <Txt style={[styles.partNum, { color: ui.c.onInk }]}>{`${formatAmount(wallet.reserved_amount, wallet.currency)} ${currency}`}</Txt>
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <View style={styles.grow}>
            <Button testID="wallet-withdraw" label={tr('سحب')} kind="primary" size="md" disabled={block !== null}
              onPress={() => {
                setDone(null);
                setSheet(true);
              }}
            />
          </View>
          {topUp ? (
            <View style={styles.grow}>
              <Button testID="wallet-topup" label={tr('شحن')} kind={block === 'below_minimum' ? 'primary' : 'soft'} size="md" onPress={() => (payRequests ? onTopUp() : onCard())} />
            </View>
          ) : null}
          {/* ثلاثةُ أزرارٍ في صفٍّ تقصّ «سداد المستحقات» على 360 — فحين يوجد «شحن» ينزل السدادُ إلى صفِّه */}
          {topUp ? null : (
            <View style={styles.grow}>
              <Button testID="wallet-debt" label={tr('سداد المستحقات')} kind="soft" size="md" onPress={onDebt} />
            </View>
          )}
        </View>
        {topUp ? <Button testID="wallet-debt" label={tr('سداد المستحقات')} kind="soft" size="md" onPress={onDebt} /> : null}

        {/* لمَ لا يُسحب — بسببه وما ينقصه؛ وإلا فالقاعدةُ العامّةُ سطراً هادئاً */}
        {block === 'below_minimum' ? (
          <Note icon="alert" testID="wallet-why">
            {`${tr('السحب يبدأ من رصيد {0}.', { 0: minimum })}${
              wallet.withdrawal_missing_amount ? ` ${tr('يلزمك {0} أخرى.', { 0: `${formatAmount(wallet.withdrawal_missing_amount, wallet.currency)} ${currency}` })}` : ''
            }`}
          </Note>
        ) : block === 'nothing_available' ? (
          <Note icon="alert" testID="wallet-why">
            {`${tr('لا يوجد متاح للسحب الآن.')}${Number(wallet.balance) > 0 ? ` ${tr('رصيدك كلُّه محجوز — التفصيل أدناه.')}` : ''}`}
          </Note>
        ) : block === null && hasMinimum ? (
          <Txt v="caption" color={ui.c.muted} testID="wallet-rule">
            {tr('السحب يبدأ من رصيد {0}.', { 0: minimum })}
          </Txt>
        ) : null}
        {/* **سببُ التجميد يُقال دائماً** لا بعد بلوغ الحدّ وحدَه */}
        {hasReserve ? (
          <Txt v="caption" color={ui.c.muted} testID="wallet-frozen-why">
            {tr('أول {0} في محفظتك مجمّدة: هي لك، وتعود إليك عند إغلاق حسابك.', { 0: `${formatAmount(wallet.withdrawal_reserve_amount, wallet.currency)} ${currency}` })}
          </Txt>
        ) : null}

        {/* ── ما يُقال عن الرصيد حين يقع ── */}
        {(wallet.in_transit_releases ?? []).length > 0 ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="wallet-transit">
            <Txt v="label" color={ui.c.text}>
              {`${tr('قيد التحويل:')} ${formatAmount(wallet.in_transit ?? '0', wallet.currency)} ${currency} ${tr('— أجرةُ رحلاتٍ دُفعت من المحفظة. تراها في رصيدك الآن، وتُسحب بعد {0} أيّام من كلِّ رحلة.', { 0: digits(String(wallet.earnings_hold_days ?? 0)) })}`}
            </Txt>
            {(wallet.in_transit_releases ?? []).slice(0, 6).map((release) => (
              <View key={release.available_at} style={styles.line}>
                <Txt v="caption" color={ui.c.muted} style={styles.grow}>
                  {tr('قيد التحويل — يصبح متاحاً في {0}', { 0: formatWhen(release.available_at) })}
                </Txt>
                <Txt v="label" color={ui.c.text} style={styles.num}>
                  {formatAmount(release.amount, wallet.currency)}
                </Txt>
              </View>
            ))}
          </View>
        ) : null}

        {w.holds.length === 1 && firstHold ? (
          <Note icon="history" testID="wallet-hold">
            {`${tr('محجوز لطلب سحب معلّق:')} ${formatAmount(firstHold.amount, wallet.currency)} ${currency} ${tr('— من أصل')} ${formatAmount(wallet.balance, wallet.currency)} ${currency}`}
          </Note>
        ) : w.holds.length > 1 ? (
          <Note icon="history" testID="wallet-hold">
            {`${tr('لديك')} ${digits(String(w.holds.length))} ${tr('طلبات سحب قائمة تحجز من رصيدك — تفصيلُها في «طلبات السحب».')}`}
          </Note>
        ) : null}

        {payoutStopped && w.holds.some((hold) => hold.status === 'approved') ? (
          <Note icon="alert" testID="wallet-payout-stopped">
            {tr('اعتُمد طلبُك، والصرفُ متوقّفٌ مؤقّتاً — يبقى طلبُك في مكانه ويصلك حين يُستأنف. ولا شيءَ نقص من رصيدك.')}
          </Note>
        ) : null}

        {Number(wallet.pending_compensation) > 0 ? (
          <Note icon="alert" testID="wallet-compensation">
            {`${tr('مستحقاتٌ معلّقة:')} ${formatAmount(wallet.pending_compensation, wallet.currency)} ${currency} ${tr('— تعويضُ رحلاتٍ أُلغيت بعد قبولك، تصلك حين يسدّدها أصحابُها.')}`}
          </Note>
        ) : null}

        {Number(wallet.carrier_dues) > 0 ? (
          <Note icon="alert" testID="wallet-carrier">
            {`${tr('مبلغٌ مستوفى لكابتنٍ آخر:')} ${formatAmount(wallet.carrier_dues, wallet.currency)} ${currency} ${tr('— استلمتَه نقداً مع الأجرة، ويُحوَّل من محفظتك حالما يكفي رصيدُها. اشحن المحفظة ليصله.')}`}
          </Note>
        ) : null}

        {wallet.frozen ? (
          <Note icon="alert" tone="danger" testID="wallet-frozen">
            {tr('محفظتك مجمّدة — راجع الدعم. الرصيد محفوظ ولا يُسحب حتى ترفع الإدارة التجميد.')}
          </Note>
        ) : null}

        {/* طلباتُ الدفع بحالها وسببها — حيث مفتاحُ الدفع بطرق السوق مشتعلٌ وحدَه */}
        {payRequests ? <PayRequests active={active} /> : null}

        {/* «عمولة TAXO» بنصّ الشاشة القائمة وشرطِه — والنسبةُ تُقرأ من بابها لا تُكتب هنا */}
        <Txt v="caption" color={ui.c.muted} testID="wallet-commission">
          {Number(wallet.commission_this_month) > 0
            ? `${tr('عمولة TAXO هذا الشهر:')} ${formatAmount(wallet.commission_this_month, wallet.currency)} ${currency}`
            : Number(profile?.commission_percent ?? 0) === 0
              ? `${tr('عمولة TAXO هذا الشهر:')} ${digits(zeroAmount(wallet.currency))} ${currency} ${tr('— لا عمولة على رحلاتك الآن.')}`
              : `${tr('عمولة TAXO هذا الشهر:')} ${digits(zeroAmount(wallet.currency))} ${currency} ${tr('— ونسبتُك')} ${digits(String(Number(profile?.commission_percent)))}${tr('٪ على ما تقبضه.')}`}
        </Txt>

        {w.error ? (
          <Note icon="alert" tone="danger" testID="wallet-error">
            {w.error}
          </Note>
        ) : null}

        {done ? (
          <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} accessibilityRole="alert" testID="wallet-done">
            <LineIcon name="check" size={18} color={ui.c.success} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {done}
            </Txt>
          </View>
        ) : null}

        {/* ── آخرُ الحركات — وكلُّها في «الحركات» ── */}
        <View style={styles.sectionHead}>
          <Txt v="heading" color={ui.c.text} style={styles.grow}>
            {tr('آخر الحركات')}
          </Txt>
          {w.entries.length > 0 ? (
            <Press testID="wallet-ledger" role="link" label={tr('كل الحركات')} onPress={onLedger} style={styles.headAction}>
              <Txt v="label" color={ui.c.accent} style={styles.strong}>
                {tr('كل الحركات')}
              </Txt>
            </Press>
          ) : null}
        </View>
        {w.entries.length === 0 ? (
          <View style={[styles.card, styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="wallet-empty">
            <Txt v="label" color={ui.c.text} center style={styles.strong}>
              {tr('لا حركات بعد')}
            </Txt>
            <Txt v="caption" color={ui.c.muted} center>
              {tr('أرباحُ رحلاتك وعمولاتها واشتراكاتك تظهر هنا سطراً سطراً.')}
            </Txt>
          </View>
        ) : (
          <LedgerDays entries={w.entries.slice(0, RECENT)} currency={wallet.currency} />
        )}

        <Txt v="heading" color={ui.c.text}>
          {tr('المزيد')}
        </Txt>
        <View style={[styles.card, styles.doors, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
          {taxoCards && payRequests ? <Door testID="wallet-door-card" icon="card" label={tr('شحن ببطاقة TAXO')} onPress={onCard} /> : null}
          <Door testID="wallet-door-withdrawals" icon="note" label={tr('طلبات السحب')} onPress={onWithdrawals} />
          <Door testID="wallet-door-rides" icon="rides" label={tr('سجل الرحلات')} onPress={onRides} />
          {giftPoints ? <Door testID="wallet-door-gifts" icon="offers" label={tr('نقاط الهدايا')} onPress={onGifts} /> : null}
        </View>
      </ScrollView>

      {/* ورقةُ السحب نفسُها — «إرسال الطلب» فيها وحدَه يرسل */}
      <WithdrawSheet
        open={sheet}
        wallet={wallet}
        currencyLabel={currency}
        cliqAlias={profile?.driver.cliq_alias ?? null}
        onAliasSaved={() => void refreshDriver()}
        onClose={() => setSheet(false)}
        onDone={() => {
          setSheet(false);
          setDone(tr('أُرسل طلب السحب — بانتظار الموافقة'));
          void w.reload().catch(() => undefined);
        }}
      />
    </View>
  );
}

function Note({ icon, tone, testID, children }: { icon: LineName; tone?: 'danger'; testID?: string; children: string }) {
  const ui = useUi();
  return (
    <View style={[styles.note, { backgroundColor: tone === 'danger' ? ui.c.dangerSoft : ui.c.sunken }]} accessibilityRole={tone === 'danger' ? 'alert' : undefined} testID={testID}>
      <LineIcon name={icon} size={18} color={tone === 'danger' ? ui.c.danger : ui.c.muted} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {children}
      </Txt>
    </View>
  );
}

function Door({ icon, label, onPress, testID }: { icon: LineName; label: string; onPress: () => void; testID: string }) {
  const ui = useUi();
  return (
    <Press testID={testID} label={label} onPress={onPress} style={styles.door}>
      <View style={[styles.rowIcon, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name={icon} size={18} color={ui.c.text} />
      </View>
      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
        {label}
      </Txt>
      <LineIcon name="forward" size={18} color={ui.c.muted} />
    </Press>
  );
}

// ── الحركات: مجموعةٌ لكلِّ يومٍ بصافيه، وسطرٌ لكلِّ قيدٍ بأيقونة مصدره ولونين: ما دخل وما خرج ──────────────────────────────────

/** أيقونةُ كلِّ قيدٍ بمصدره — جدولُ الأصل مردوداً إلى أيقونات هذه النسخة؛ والاتّجاهُ باللون والإشارة */
function txIcon(type: WalletTransactionType): LineName {
  if (type === 'topup' || type === 'taxo_card' || type === 'card_purchase' || type === 'subscription_payment' || type === 'rider_plan_payment') return 'card';
  if (type === 'ride_payment' || type === 'ride_earning' || type === 'skin_purchase') return 'rides';
  if (type === 'commission' || type === 'rider_offer_share') return 'note';
  if (type.startsWith('transfer') || type.startsWith('cross_transfer')) return 'swap';
  if (type === 'withdrawal') return 'arrow';
  if (type === 'refund' || type === 'rounding') return 'retry';
  if (type === 'tip' || type === 'tip_payment' || type === 'referral_bonus' || type === 'cashback') return 'offers';
  if (type === 'advance' || type === 'advance_repayment') return 'cash';
  if (type.startsWith('guarantee')) return 'check';
  if (type.startsWith('commute')) return 'history';
  if (type.startsWith('intercity')) return 'map';
  if (type === 'goal_reward' || type === 'loyalty_reward') return 'level';
  return 'wallet';
}

/** يومُ القيد بتوقيت الجهاز `YYYY-MM-DD` — مفتاحُ التجميع وصافي اليوم */
function dayKey(iso: string): string {
  const at = new Date(iso);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

function dayTitle(key: string): string {
  const now = new Date();
  if (key === dayKey(now.toISOString())) return tr('اليوم');
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key === dayKey(yesterday.toISOString())) return tr('أمس');
  return digits(new Date(`${key}T12:00:00`).toLocaleDateString(DISPLAY_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }));
}

const timeOf = (iso: string) => digits(new Date(iso).toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));

/** صافي الأيّام من الخادم — وتعذّرُه يترك الأيّامَ بلا رقمٍ لا بلا حركات */
function useDayNets(version: number): Record<string, string> {
  const [nets, setNets] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    listLedgerDays()
      .then((rows) => {
        if (!cancelled) setNets(Object.fromEntries(rows.map((row) => [row.day, row.net_amount])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [version]);
  return nets;
}

/** «+5.45» و«−2.00» — الإشارةُ من النصّ كما وصل */
const signed = (amount: string, currency: string) => `${isDebit(amount) ? '−' : '+'}${formatAmount(unsigned(amount), currency)}`;

function LedgerDays({ entries, currency }: { entries: WalletTransaction[]; currency: string }) {
  const ui = useUi();
  const nets = useDayNets(entries.length);
  const groups: { key: string; rows: WalletTransaction[] }[] = [];
  for (const entry of entries) {
    const key = dayKey(entry.created_at);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(entry);
    else groups.push({ key, rows: [entry] });
  }
  let index = -1;
  return (
    <>
      {groups.map(({ key, rows }) => {
        const net = nets[key];
        return (
          <View key={key} style={styles.stack} testID={`ledger-day-${key}`}>
            <View style={styles.line}>
              <Txt v="label" color={ui.c.muted} style={[styles.grow, styles.strong]}>
                {dayTitle(key)}
              </Txt>
              {net !== undefined ? (
                <Txt v="label" color={ui.c.muted} style={styles.num}>
                  {signed(net, currency)}
                </Txt>
              ) : null}
            </View>
            <View style={[styles.card, styles.doors, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
              {rows.map((entry) => {
                const out = isDebit(entry.amount);
                index += 1;
                return (
                  <View key={entry.id} style={styles.door} testID={`ledger-row-${index}`}>
                    <View style={[styles.rowIcon, { backgroundColor: out ? ui.c.sunken : ui.c.successSoft }]}>
                      <LineIcon name={txIcon(entry.type)} size={18} color={out ? ui.c.text : ui.c.success} />
                    </View>
                    <View style={styles.grow}>
                      {/* «عمولة TAXO» باسمها */}
                      <Txt v="label" color={ui.c.text} style={styles.strong}>
                        {entry.type === 'commission' ? tr('عمولة TAXO') : entry.reference?.startsWith('arrival:') ? ui.pick('مكافأة وصول', 'Prime d’approche') : TRANSACTION_LABEL[entry.type]}
                      </Txt>
                      <Txt v="caption" color={ui.c.muted}>
                        {`${timeOf(entry.created_at)}${
                          entry.commission_percent !== null && entry.commission_percent !== undefined ? ` · ${digits(entry.commission_percent)}${tr('٪')}` : ''
                        } · ${tr('الرصيد')} ${formatAmount(entry.balance_after, currency)}`}
                      </Txt>
                    </View>
                    <Txt v="label" color={out ? ui.c.text : ui.c.success} style={styles.num}>
                      {signed(entry.amount, currency)}
                    </Txt>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </>
  );
}

type Side = 'all' | 'in' | 'out';

/** **«الحركات» كلُّها** — بمرشِّح «داخل · خارج» على ما حُمِّل، و«عرض المزيد» يكمل من الخادم */
export function Ledger({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const w = useCaptainWallet(true);
  const [side, setSide] = useState<Side>('all');
  const shown = w.entries.filter((entry) => side === 'all' || isDebit(entry.amount) === (side === 'out'));
  const sides: { key: Side; label: string }[] = [
    { key: 'all', label: tr('الكل') },
    { key: 'in', label: tr('داخل') },
    { key: 'out', label: tr('خارج') },
  ];
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-ledger">
      <OrangeHeader testID="ledger-header">
        <View style={styles.head}>
          <IconButton testID="ledger-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="ledger-title">
            {tr('الحركات')}
          </Txt>
        </View>
        <View style={[styles.sides, { backgroundColor: ui.c.headerInk }]} accessibilityRole="tablist" accessibilityLabel={tr('الحركات')}>
          {sides.map(({ key, label }) => (
            <Press key={key} testID={`ledger-side-${key}`} role="tab" selected={side === key} label={label} onPress={() => setSide(key)} outerStyle={styles.grow} style={[styles.side, side === key ? { backgroundColor: ui.c.surface } : null]}>
              <Txt v="label" color={side === key ? ui.c.text : ui.c.onInk} style={styles.strong}>
                {label}
              </Txt>
            </Press>
          ))}
        </View>
      </OrangeHeader>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: space.section }]} showsVerticalScrollIndicator={false}>
        {w.error ? (
          <Note icon="alert" tone="danger" testID="ledger-error">
            {w.error}
          </Note>
        ) : null}
        {!w.wallet ? (
          w.error ? null : (
            <View style={styles.stack} testID="ledger-loading">
              <Skeleton height={160} round={radius.card} />
              <Skeleton height={160} round={radius.card} />
            </View>
          )
        ) : shown.length === 0 ? (
          <View style={[styles.card, styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="ledger-empty">
            <Txt v="label" color={ui.c.text} center style={styles.strong}>
              {tr('لا حركات بعد')}
            </Txt>
          </View>
        ) : (
          <LedgerDays entries={shown} currency={w.wallet.currency} />
        )}
        {w.more ? <Button testID="ledger-more" label={tr('عرض المزيد')} kind="soft" size="md" busy={w.busy} disabled={w.busy} onPress={() => void w.loadMore()} /> : null}
      </ScrollView>
    </View>
  );
}

// ── «طلبات السحب» (`/wallet/withdrawals`) — أربعُ حالاتٍ، والفرقُ بينها أين المالُ الآن ──────────────────────────────────────

/** نبرةُ الحال من قاعدتها الواحدة (`withdrawalTone`) — لونُ الشارة ومربّعِ الأيقونة */
const TONE: Record<string, 'ok' | 'warn' | 'danger'> = { 'text-ok': 'ok', 'text-warn': 'warn', 'text-danger': 'danger' };

export function Withdrawals({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  // العملةُ ليست حقلاً على طلب السحب — تُقرأ من دولة الكابتن، ولا تُخمَّن ولا تُكتب في الواجهة
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const currency = country ? CURRENCY_LABEL[country.currency] : '';
  const [requests, setRequests] = useState<Withdrawal[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setBusy(true);
    try {
      const page = await listWithdrawals(PAGE_SIZE, offset);
      setRequests((current) => (offset === 0 ? page : [...(current ?? []), ...page]));
      setMore(page.length === PAGE_SIZE);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الطلبات'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load(0);
  }, [load]);

  const today = startOfToday();
  const ink = { ok: ui.c.success, warn: ui.c.warning, danger: ui.c.danger };
  const soft = { ok: ui.c.successSoft, warn: ui.c.warningSoft, danger: ui.c.dangerSoft };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-withdrawals">
      <OrangeHeader testID="withdrawals-header">
        <View style={styles.head}>
          <IconButton testID="withdrawals-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="withdrawals-title">
            {tr('طلبات السحب')}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: space.section }]} showsVerticalScrollIndicator={false}>
        {error ? (
          <Note icon="alert" tone="danger" testID="withdrawals-error">
            {error}
          </Note>
        ) : null}
        {requests === null && !error ? (
          <View style={styles.stack} testID="withdrawals-loading">
            <Skeleton height={92} round={radius.card} />
            <Skeleton height={92} round={radius.card} />
          </View>
        ) : null}
        {requests?.length === 0 ? (
          <View style={[styles.card, styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="withdrawals-empty">
            <Txt v="label" color={ui.c.text} center style={styles.strong}>
              {tr('لا طلبات سحب')}
            </Txt>
            <Txt v="caption" color={ui.c.muted} center>
              {tr('اطلب سحباً من المحفظة، وتتبّع حاله هنا حتى يصلك المال.')}
            </Txt>
          </View>
        ) : null}
        {(requests ?? []).map((request, index) => {
          const tone = TONE[withdrawalTone(request.status)] ?? 'warn';
          const when = whenParts(request.created_at, today);
          return (
            <View key={request.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`withdrawals-item-${index}`}>
              <View style={styles.line}>
                <View style={[styles.rowIcon, { backgroundColor: soft[tone] }]}>
                  <LineIcon name="arrow" size={18} color={ink[tone]} />
                </View>
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.num}>
                    {`${formatAmount(request.amount, country?.currency)} ${currency}`}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {`${digits(when.day)} · ${digits(when.time)} · ${WITHDRAWAL_METHOD_LABEL[request.method]}${request.payout_account ? ` · ${request.payout_account}` : ''}`}
                  </Txt>
                </View>
                <View style={[styles.chip, { backgroundColor: soft[tone] }]}>
                  <Txt v="caption" color={ink[tone]} style={styles.strong}>
                    {WITHDRAWAL_STATUS_LABEL[request.status]}
                  </Txt>
                </View>
              </View>
              {/* سببُ الرفض أو مرجعُ الحوالة — ما كتبته الإدارة على الصف */}
              {request.note ? (
                <Txt v="caption" color={ui.c.muted}>
                  {request.note}
                </Txt>
              ) : null}
              {request.reference ? (
                <Txt v="caption" color={ui.c.muted}>
                  {`${tr('مرجع التحويل')} ${request.reference}`}
                </Txt>
              ) : null}
            </View>
          );
        })}
        {more ? <Button testID="withdrawals-more" label={tr('عرض المزيد')} kind="soft" size="md" busy={busy} disabled={busy} onPress={() => void load(requests?.length ?? 0)} /> : null}
        <Txt v="caption" color={ui.c.muted} center testID="withdrawals-fine">
          {tr('الطلب المعلّق يحجز مبلغه من الرصيد المتاح، وقيد السحب يُكتب عند الدفع فقط.')}
        </Txt>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { height: 26, paddingHorizontal: 10, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headAction: { paddingVertical: space.md, paddingHorizontal: space.md },
  content: { padding: space.page, gap: space.lg },
  stack: { gap: space.md },
  strong: { fontFamily: fonts.bold },
  dim: { opacity: 0.72 },
  num: { fontFamily: fonts.num },
  cardInk: { borderRadius: radius.card, overflow: 'hidden', padding: space.section, gap: space.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  totalNum: { fontFamily: fonts.num, fontSize: 46, lineHeight: 58 },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.14)' },
  barPart: { height: '100%' },
  parts: { flexDirection: 'row', gap: space.xxl },
  part: { flex: 1, gap: 2 },
  partNum: { fontFamily: fonts.num, fontSize: 17, lineHeight: 24 },
  actions: { flexDirection: 'row', gap: space.md },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, paddingVertical: space.lg, paddingHorizontal: space.lg },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  doors: { paddingVertical: space.sm, gap: 0 },
  empty: { paddingVertical: space.section },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  sectionHead: { flexDirection: 'row', alignItems: 'center', marginTop: space.md },
  door: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, paddingVertical: space.md },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  sides: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, marginTop: space.lg },
  // الامتدادُ على الغلاف الخارجيّ (`outerStyle`) لا هنا: `flex: 1` داخل الضاغط يُسقط الارتفاعَ إلى صفر (ظهر الشريطُ خطّاً أسود — 2097)
  side: { height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
