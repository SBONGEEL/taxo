// **«المستحقّات عليك»** (`/account/debt`) و**«سداد المستحقّات» بكليك** (`/debt/cliq/:id`) — بمنطق `screens/Debt.tsx` و`screens/DebtCliq.tsx`
// ونصوصِهما حرفاً: المجموعُ والسقفُ، ونصُّ المحجوب بثلاثته (المبلغ، سبيلُ السداد، «يعود العمل فور وصول السداد كاملاً»)، والسدادُ الجزئيُّ
// مقبول، والحقلُ يُملأ بـ`pay_all_amount` كما حسبه الخادم، و«سدّد بكليك» يفتح مطالبةً ثمّ يعيد القراءة، ومطالبةٌ معلّقةٌ تفتح تفاصيلَها،
// و«ممّ نشأت» صفّاً صفّاً. **ولا حسابَ مالٍ هنا** — المبلغُ يُرسل نصّاً كما كُتب.
//
// **الدفعُ بالبطاقة المصرفيّة وبالعملات الرقميّة** جوارَ كليك حيث مفتاحُه مشتعلٌ وطريقتُه معروضة — يفتح صفحتَه (`CardPay.tsx`) بالمبلغ المكتوب.
// **ما لم يُبنَ بعدُ ويُقال**: سوقُ «سدّد الآن»بصفحة الدفع الموحّدة.

import { useCallback, useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getDebtState, listMyDebtClaims, listPaymentMethods, payDebtWithCliq } from '@/api/endpoints';
import type { DebtClaim, DriverDebtSource, DriverDebtState, PayMethod } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { cardFirst } from '@/lib/pay-order';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { digits, formatAmount, isZeroAmount } from '@/lib/utils';

import { bankCardMethod, cryptoMethod } from '@/screens/t2/CardPayT2';

import { CliqClaimView } from '../pay/CliqClaim';
import { debtPayHow, debtPayPage, isAlgeria } from '../owner-texts';
import type { CardPayHandoff } from './CardPay';

/** **مبلغٌ مكتوبٌ تحت حدِّ البطاقة الأدنى** — مقارنةٌ لا حساب؛ والفارغُ ليس تحته */
function belowCardFloor(amount: string, method: PayMethod): boolean {
  return method.min_amount != null && amount.trim() !== '' && Number(amount) < Number(method.min_amount);
}

// خريطةٌ بنوعها — فمصدرٌ يُضاف في الخادم ولا اسمَ له هنا يُسقط الفحصَ بدل أن يُرسم مفتاحُه
const SOURCE_TEXT: Record<DriverDebtSource, string> = {
  ride_commission: tr('عمولة رحلة قبضتَ أجرتها نقداً'),
  intercity_commission: tr('عمولةُ رحلةٍ بين المدن قُبضت نقداً'),
};

interface DebtProps {
  onBack: () => void;
  /** مطالبةُ كليك تُفتح من رابطها (`/debt/cliq/:id`) */
  claim?: string | null;
  /** «الدفع بالبطاقة المصرفية» و«بالعملات الرقمية» (`/wallet/card-pay`) — بالمبلغ المكتوب */
  onCardPay: (handoff: CardPayHandoff) => void;
  /** سوقٌ بصفحة الدفع الموحّدة: «سدّد الآن» يفتح «شحن الرصيد» بالمبلغ نفسِه (`/wallet/pay`) */
  onTopUp: (amount: string) => void;
}

export function Debt({ onBack, claim: asked = null, onCardPay, onTopUp }: DebtProps) {
  const ui = useUi();
  const [state, setState] = useState<DriverDebtState | null>(null);
  const [claims, setClaims] = useState<DebtClaim[]>([]);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** مطالبةٌ مفتوحةٌ تفاصيلُها — صفحةُ «سداد المستحقّات» */
  const [claimId, setClaimId] = useState<string | null>(asked);

  const load = useCallback(async () => {
    const [next, rows] = await Promise.all([getDebtState(), listMyDebtClaims()]);
    setState(next);
    setClaims(rows);
    // الحقلُ يُملأ بالمستحقّ كلِّه (`pay_all_amount` من الخادم) — ومن أراد أقلَّ عدّله، ولا يُقفل: الجزئيُّ مقبول
    setAmount((current) => current || next.pay_all_amount);
  }, []);

  useEffect(() => {
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّرت القراءة')));
  }, [load]);

  // مطالبةٌ معلّقةٌ مفتوحة: يُستعلَم كلَّ ١٥ ثانية، ويتوقف عند أيِّ حالٍ نهائية
  const open = claimId === null ? null : (claims.find((row) => row.id === claimId) ?? claims[0] ?? null);
  const openPending = open?.status === 'created';
  useEffect(() => {
    if (!openPending) return undefined;
    const timer = setInterval(() => void load().catch(() => undefined), 15000);
    return () => clearInterval(timer);
  }, [openPending, load]);

  // زرُّ الرجوع في الهاتف يغلق صفحةَ المطالبة أوّلاً
  useEffect(() => {
    if (claimId === null) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setClaimId(null);
      return true;
    });
    return () => sub.remove();
  }, [claimId]);

  const pay = async () => {
    // سوقٌ بصفحة الدفع الموحّدة: «شحن الرصيد» بالمبلغ نفسِه — والشحنُ المؤكَّدُ يسدّد الدَّينَ في معاملته
    if (state?.pay_via === 'topup') {
      onTopUp(amount);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await payDebtWithCliq(amount);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح المطالبة'));
    } finally {
      setBusy(false);
    }
  };

  const currency = state ? CURRENCY_LABEL[state.currency] : '';
  const pending = claims.filter((claim) => claim.status === 'created');
  const { user } = useSession();
  const config = useCountryConfig(user?.country_code);
  const unit = roundingUnit(config);
  const unitError = notMultipleMessage(amount, unit, currency);

  // **الدفعُ بالبطاقة المصرفية** — جوارَ كليك حيث مفتاحُه مشتعلٌ وطريقتُه معروضة؛ والطريقةُ نفسُها تُقرأ من القائمة لا من المفتاح
  const features = config?.features;
  // **البطاقةُ أوّلاً** حيث رتّبها المالكُ كذلك — وكليكُ تحتها كما هو
  const cardOnTop = cardFirst(config?.payment_method_order);
  const bankCardOn = features?.nowpay_card_enabled === true || features?.whop_card_enabled === true || features?.polar_card_enabled === true;
  // **الدفعُ بالعملات الرقميّة** — بمفتاحه في سوقه، وأوّلاً حيث رتّبه المالك
  const cryptoOn = features?.moonpay_driver_enabled === true;
  const cryptoOnTop = config?.crypto_first === true;
  const [bankCard, setBankCard] = useState<PayMethod | null>(null);
  const [crypto, setCrypto] = useState<PayMethod | null>(null);
  useEffect(() => {
    if (!bankCardOn && !cryptoOn) return undefined;
    let alive = true;
    listPaymentMethods('wallet_topup')
      .then((body) => {
        if (!alive) return;
        setBankCard(bankCardOn ? bankCardMethod(body.methods) : null);
        setCrypto(cryptoOn ? cryptoMethod(body.methods) : null);
      })
      .catch(() => {
        if (!alive) return;
        setBankCard(null);
        setCrypto(null);
      });
    return () => {
      alive = false;
    };
  }, [bankCardOn, cryptoOn]);
  const viaTopup = state?.pay_via === 'topup';
  const amountOff = unitError !== null || amount.trim() === '';

  const cryptoRow = (shown: boolean) =>
    shown && crypto && !viaTopup ? (
      <>
        <Button testID="debt-pay-crypto" label={tr('الدفع بالعملات الرقمية')} kind="soft" disabled={amountOff} onPress={() => onCardPay({ purpose: 'wallet_topup', crypto: true, amount: amount.trim() })} />
        <Txt v="caption" color={ui.c.muted}>
          {tr('من محفظتك الرقميّة (USDC وغيرها) — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة.')}
        </Txt>
      </>
    ) : null;

  const bankCardRow = (shown: boolean) =>
    !shown || viaTopup || !bankCard ? null : belowCardFloor(amount, bankCard) ? (
      // **أقلُّ دفعٍ بالبطاقة** (حدُّ الطريقة من اللوحة) — تحتَه لا زرَّ بطاقة، ويُقال لماذا
      <Txt v="caption" color={ui.c.muted} testID="debt-card-floor">
        {tr('أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.', { 0: formatAmount(bankCard.min_amount ?? '', state?.currency), 1: currency })}
      </Txt>
    ) : (
      <>
        <Button
          testID="debt-pay-bankcard"
          label={tr('الدفع بالبطاقة المصرفية')}
          kind={cardOnTop ? 'primary' : 'soft'}
          disabled={amountOff}
          onPress={() => onCardPay({ purpose: 'wallet_topup', amount: amount.trim() })}
        />
        <Txt v="caption" color={ui.c.muted}>
          {tr('ببطاقتك البنكيّة — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة.')}
        </Txt>
      </>
    );

  if (open !== null) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-debt-claim">
        <OrangeHeader testID="debt-claim-header">
          <View style={styles.head}>
            <IconButton testID="debt-claim-back" icon="back" label={tr('رجوع')} onPress={() => setClaimId(null)} onHeader />
            <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="debt-claim-title">
              {tr('سداد المستحقّات')}
            </Txt>
          </View>
        </OrangeHeader>
        <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <CliqClaimView key={open.id} claim={open} paidText={tr('مؤكَّد — نقص من مستحقّاتك')} />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-debt">
      <OrangeHeader testID="debt-header">
        <View style={styles.head}>
          <IconButton testID="debt-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="debt-title">
            {tr('المستحقّات عليك')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="debt-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {state === null && !error ? (
          <View style={styles.stack} testID="debt-loading">
            <Skeleton height={150} round={radius.card} />
            <Skeleton height={220} round={radius.card} />
          </View>
        ) : null}

        {state ? (
          <>
            <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="debt-total">
              <Txt v="caption" color={ui.c.muted}>
                {tr('مجموع ما عليك')}
              </Txt>
              <Txt style={[styles.amount, { color: ui.c.text }]} testID="debt-amount">
                {`${formatAmount(state.total, state.currency)} ${currency}`}
              </Txt>
              {isZeroAmount(state.total) ? (
                <View style={styles.line} testID="debt-clear">
                  <LineIcon name="check" size={18} color={ui.c.success} />
                  <Txt v="label" color={ui.c.success} style={styles.strong}>
                    {tr('لا مستحقّات عليك.')}
                  </Txt>
                </View>
              ) : null}
              {/* السقفُ يُقال قبل أن يُبلغ — ومحجوباً يقول البلاغُ تحته ما يلزم فلا يُكرَّر؛ و`null` = لا سقفَ مضبوط فلا سطر */}
              {state.ceiling !== null && !state.blocked ? (
                <Txt v="caption" color={ui.c.muted} testID="debt-ceiling">
                  {`${tr('سقفُ ما يُسمح أن يتراكم عليك:')} ${formatAmount(state.ceiling, state.currency)} ${currency}${tr(' — إن تجاوزه توقّف استقبال الطلبات حتى تسدّده كاملاً.')}`}
                </Txt>
              ) : null}
            </View>

            {/* نصُّ المحجوب — ثلاثةٌ في فقرةٍ واحدة، لا «حسابك مجمَّد» */}
            {state.blocked ? (
              <View style={[styles.card, { backgroundColor: ui.c.dangerSoft, borderColor: ui.c.danger }]} accessibilityRole="alert" testID="debt-alarm">
                <View style={styles.line}>
                  <LineIcon name="alert" size={20} color={ui.c.danger} />
                  <Txt v="heading" color={ui.c.text} style={styles.grow}>
                    {tr('استقبال الطلبات موقوف')}
                  </Txt>
                </View>
                <Txt v="label" color={ui.c.text}>
                  {`${tr('عليك')} ${formatAmount(state.total, state.currency)} ${currency} ${tr('من عمولة رحلات قبضتَ أجرتها نقداً.')}${
                    state.pay_via === 'topup'
                      ? ` ${isAlgeria(user?.country_code) ? tr('سدّده من «سدّد الآن» بالبطاقة الذهبية أو CIB، أو بتحويل BaridiMob.') : debtPayHow()}`
                      : state.cliq_alias
                        ? ` ${tr('حوّل المبلغ بكليك إلى')} ${state.cliq_alias} ${tr('ثم أكّد من الزرّ أدناه.')}`
                        : tr(' تواصل مع الإدارة لسداده — لم يُضبط حساب كليك لسوقك بعد.')
                  } `}
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('ويعود العمل فور وصول السداد كاملاً.')}
                  </Txt>
                </Txt>
                {/* والجزئيُّ يُقال بعينه فلا ينتظر رفعاً لا يأتي */}
                <Txt v="caption" color={ui.c.muted}>
                  {tr('السداد الجزئيّ مقبول ويُنقص المبلغ، لكن الاستقبال لا يعود إلا عند بلوغه صفراً.')}
                </Txt>
              </View>
            ) : null}

            {!isZeroAmount(state.total) ? (
              <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="debt-pay">
                {/* «سدّد كلَّه» حين يُشعَل التقريبُ وحدَه: رقمُها `pay_all_amount` كما حسبه الخادم، وتعيد الحقلَ إليه إن عدّله */}
                {unit !== null ? (
                  <Press
                    testID="debt-all"
                    label={tr('سدّد كلَّه')}
                    selected={amount === state.pay_all_amount}
                    onPress={() => setAmount(state.pay_all_amount)}
                    style={[styles.tile, { backgroundColor: ui.c.sunken, borderColor: amount === state.pay_all_amount ? ui.c.accent : ui.c.line }]}
                  >
                    <Txt v="label" color={ui.c.muted} style={styles.grow}>
                      {tr('سدّد كلَّه')}
                    </Txt>
                    <Txt style={[styles.tileNum, { color: ui.c.text }]}>{`${formatAmount(state.pay_all_amount, state.currency)} ${currency}`}</Txt>
                  </Press>
                ) : null}
                <Field
                  testID="debt-input"
                  label={tr('كم تريد أن تسدّد الآن؟')}
                  keyboardType="decimal-pad"
                  value={amount}
                  onChangeText={setAmount}
                  error={unitError ?? undefined}
                  hint={
                    unitError === null && unit !== null
                      ? `${unitHint(unit, currency) ?? ''}${state.pay_all_amount !== state.total ? tr(' — و«سدّد كلَّه» مقرَّبٌ للأعلى، والفرقُ يعود إلى محفظتك قيداً صريحاً عند التأكيد.') : ''}`
                      : undefined
                  }
                />
                <Txt v="caption" color={ui.c.muted} testID="debt-how">
                  {state.pay_via === 'topup'
                    ? isAlgeria(user?.country_code)
                      ? tr('تُفتح صفحة الدفع: البطاقة الذهبية أو CIB أوّلاً، ثم تحويل BaridiMob. يُخصم المبلغ من مستحقّاتك فور تأكيد الدفع، ويعود استقبال الطلبات حين تبلغ صفراً.')
                      : debtPayPage()
                    : `${tr('تُفتح مطالبة بكليك، تحوّل المبلغ إلى الحساب المكتوب فيها، ثم يراجعها مشرف خلال')} ${digits(String(state.review_min_minutes))} ${tr('إلى')} ${digits(String(state.review_max_minutes))} ${tr('دقائق.')}`}
                </Txt>
                {cryptoRow(cryptoOnTop)}
                {/* **البطاقةُ أوّلاً حيث رتّبها المالك** — والترتيبُ وحدَه يتغيّر، والزرّان هما هما */}
                {bankCardRow(cardOnTop)}
                <Button
                  testID="debt-pay-go"
                  label={state.pay_via === 'topup' ? tr('سدّد الآن') : tr('سدّد بكليك')}
                  kind={cardOnTop && bankCard && !viaTopup && !belowCardFloor(amount, bankCard) ? 'soft' : 'primary'}
                  busy={busy}
                  disabled={busy || (state.pay_via !== 'topup' && !state.cliq_alias) || unitError !== null}
                  onPress={() => void pay()}
                />
                {bankCardRow(!cardOnTop)}
                {cryptoRow(!cryptoOnTop)}
                {state.pay_via !== 'topup' && !state.cliq_alias ? (
                  <Txt v="caption" color={ui.c.warning} testID="debt-warn">
                    {tr('لم يُضبط حساب كليك لسوقك بعد — تواصل مع الإدارة.')}
                  </Txt>
                ) : null}
              </View>
            ) : null}

            {pending.length > 0 ? (
              <>
                <Txt v="heading" color={ui.c.text}>
                  {tr('مطالبة بانتظار التأكيد')}
                </Txt>
                <View style={styles.stack}>
                  {pending.map((claim, index) => (
                    <Press
                      key={claim.id}
                      testID={`debt-claim-${index}`}
                      label={tr('افتح التفاصيل')}
                      onPress={() => setClaimId(claim.id)}
                      style={[styles.claim, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
                    >
                      <View style={[styles.claimIcon, { backgroundColor: ui.c.warningSoft }]}>
                        <LineIcon name="history" size={18} color={ui.c.warning} />
                      </View>
                      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.num]}>
                        {`${formatAmount(claim.amount, claim.currency)} ${CURRENCY_LABEL[claim.currency]}`}
                      </Txt>
                      <Txt v="caption" color={ui.c.accent} style={styles.strong}>
                        {tr('افتح التفاصيل')}
                      </Txt>
                      <LineIcon name="forward" size={16} color={ui.c.muted} />
                    </Press>
                  ))}
                </View>
              </>
            ) : null}

            {(state.rows ?? []).length > 0 ? (
              <>
                <Txt v="heading" color={ui.c.text}>
                  {tr('ممّ نشأت')}
                </Txt>
                <View style={[styles.card, styles.rows, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="debt-rows">
                  {state.rows.map((row, index) => (
                    <View key={row.id} style={styles.line} testID={`debt-row-${index}`}>
                      <Txt v="label" color={ui.c.text} style={styles.grow}>
                        {SOURCE_TEXT[row.source]}
                      </Txt>
                      <Txt v="label" color={ui.c.text} style={styles.num}>
                        {formatAmount(row.amount, row.currency)}
                      </Txt>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  rows: { gap: space.xl },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  amount: { fontFamily: fonts.num, fontSize: 34, lineHeight: 44 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  tile: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xxl },
  tileNum: { fontFamily: fonts.num, fontSize: 17, lineHeight: 24 },
  claim: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 64, borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl },
  claimIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
