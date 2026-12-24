// **«السلفة»** (`/account/advances`) بمنطق `screens/Advances.tsx` ونصوصِها حرفاً (البند ١٥): الشروطُ بأسمائها وأرقامها، والسقفُ،
// والدَّينُ ومهلتُه بتاريخها. **«غيرُ معروضة» غيرُ «رُفضتَ»**، والإيقافُ يُقال بسببه وطريقِ الخروج منه.
//
// **الطلبُ يفتح ورقةَ التأكيد ولا يطلب** — السلفةُ دَينٌ لا إنفاقُ رصيد، فشرطُ السداد يُرى قبل الموافقة. والأرقامُ كلُّها من الخلفية.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getAdvanceState, repayAdvance, requestAdvance } from '@/api/endpoints';
import type { AdvanceRequirement, AdvanceState, Currency } from '@/api/types';
import { DAYS, countOf } from '@/lib/arabic-count';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { DISPLAY_LOCALE, digits, formatAmount } from '@/lib/utils';

/** **النصُّ هنا والرمزُ من الخلفية** — كموانع إلغاء التفعيل تماماً. */
const REQUIREMENT_TEXT: Record<string, string> = {
  approved: tr('حسابٌ معتمد'),
  past_subscription: tr('اشتراكٌ أسبوعيٌّ أو شهريٌّ سابق'),
  completed_rides: tr('رحلاتٌ مكتملة'),
  rating: tr('متوسّطُ التقييم'),
  no_open_dispute: tr('لا نزاعَ مفتوح'),
  no_outstanding_advance: tr('لا سلفةَ قائمة'),
};

function Requirement({ item }: { item: AdvanceRequirement }) {
  const ui = useUi();
  // **وشرطٌ حدُّه صفرٌ ليس شرطاً**: «رحلاتٌ مكتملة ٧ / ٠» تخترع مقارنةً حيث لا مطلوب — فيُعرض الاسمُ وحدَه
  const measured = item.value !== null && Number(item.needed ?? 0) > 0;
  return (
    <View style={styles.req} testID={`advances-req-${item.key}`}>
      {/* **علامةٌ لا لونٌ وحدَه** — صحٌّ في دائرةٍ ممتلئة لما استُوفي، ودائرةٌ فارغةٌ لما ينقص */}
      <View style={[styles.mark, item.met ? { backgroundColor: ui.c.success } : { borderWidth: 2, borderColor: ui.c.muted }]}>
        {item.met ? <LineIcon name="check" size={14} color={ui.c.surface} /> : null}
      </View>
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {REQUIREMENT_TEXT[item.key] ?? item.key}
      </Txt>
      {measured ? (
        <Txt v="label" color={item.met ? ui.c.muted : ui.c.text} style={styles.num}>
          {`${digits(item.value!)} / ${digits(item.needed!)}`}
        </Txt>
      ) : null}
    </View>
  );
}

/** المبلغُ بخطّ الأرقام وعملتُه — كما يصل من الخلفية، بلا حساب. */
function Money({ value, currency, code, testID }: { value: string; currency: string; code: string; testID?: string }) {
  const ui = useUi();
  return (
    <View style={styles.money} testID={testID}>
      <Txt v="title" color={ui.c.text} style={styles.moneyNum}>
        {formatAmount(value, code)}
      </Txt>
      <Txt v="label" color={ui.c.muted}>
        {currency}
      </Txt>
    </View>
  );
}

export function Advances({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<AdvanceState | null>(null);
  const [amount, setAmount] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **المطلوبُ مضاعفٌ لوحدة التقريب حين تكون مشتعلة** (SPEC §٧٠-ج/٥ و٦) — والسقفُ يصل من الخلفية أكبرَ مضاعف فيُختار كما هو
  const { user } = useSession();
  const unit = roundingUnit(useCountryConfig(user?.country_code));

  const load = useCallback(() => {
    getAdvanceState()
      .then((next) => {
        setState(next);
        setAmount((current) => current || next.cap);
      })
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر التحميل')));
  }, []);

  useEffect(load, [load]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر التنفيذ'));
    } finally {
      setBusy(false);
    }
  }

  const currency = state ? (CURRENCY_LABEL[state.currency as Currency] ?? state.currency) : '';
  const unitError = state ? notMultipleMessage(amount, unit, currency) : null;
  const debt = state?.debt ?? null;
  // **الطلبُ ذيلٌ مثبَّتٌ لمن عُرضت عليه ولا دَينَ عليه** — شرطُ قسم الطلب نفسُه
  const asking = state !== null && state.offered && !debt;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-advances">
      <OrangeHeader testID="advances-header">
        <View style={styles.head}>
          <IconButton testID="advances-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="advances-title">
            {tr('السلفة')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {state === null ? (
          error ? null : (
            <View style={styles.stack} testID="advances-loading" accessibilityLabel={tr('جارٍ التحميل')}>
              <Skeleton height={220} round={radius.card} />
              <Skeleton height={200} round={radius.card} />
            </View>
          )
        ) : (
          <>
            {!state.offered ? (
              <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="advances-unoffered">
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('السلف غير متاحة')}
                </Txt>
                <Txt v="label" color={ui.c.muted}>
                  {tr('هذه الخدمة غير مفعّلة في سوقك حالياً.')}
                </Txt>
              </View>
            ) : null}

            {debt ? (
              <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: debt.overdue ? ui.c.danger : ui.c.line }]} testID="advances-debt">
                <Txt v="label" color={debt.overdue ? ui.c.danger : ui.c.muted} style={styles.strong}>
                  {debt.overdue ? tr('سلفةٌ تجاوزت مهلتها') : tr('سلفتُك القائمة')}
                </Txt>
                <Money value={debt.remaining} currency={currency} code={state.currency} testID="advances-debt-remaining" />
                {debt.overdue ? (
                  <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]}>
                    <LineIcon name="alert" size={18} color={ui.c.danger} />
                    <Txt v="label" color={ui.c.text} style={styles.grow}>
                      {tr('أُوقفت الطلبات ولا يمكنك شراء اشتراكٍ يوميّ حتى تسدّد. ورحلتُك الجارية إن وُجدت تكمل.')}
                    </Txt>
                  </View>
                ) : (
                  <Txt v="label" color={ui.c.muted} testID="advances-debt-due">
                    {tr('تُقتطع تلقائياً من أرباح رحلاتك، ومهلتُها {0}.', { 0: digits(new Date(debt.advance.due_at).toLocaleDateString(DISPLAY_LOCALE)) })}
                  </Txt>
                )}
                <Button
                  testID="advances-repay"
                  label={tr('سدّد الباقي من المحفظة')}
                  kind={debt.overdue ? 'danger' : 'soft'}
                  size="lg"
                  busy={busy}
                  disabled={busy}
                  onPress={() => void run(repayAdvance)}
                />
              </View>
            ) : null}

            {asking ? (
              <>
                <View style={styles.stack}>
                  <Txt v="label" color={ui.c.muted} style={styles.strong}>
                    {tr('شروطُ السلفة')}
                  </Txt>
                  <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="advances-reqs">
                    {state.requirements.map((item) => (
                      <Requirement key={item.key} item={item} />
                    ))}
                  </View>
                </View>

                <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="advances-cap">
                  <Txt v="label" color={ui.c.muted} style={styles.strong}>
                    {tr('سقفُك الحالي')}
                  </Txt>
                  <Money value={state.cap} currency={currency} code={state.currency} testID="advances-cap-value" />
                  <Txt v="caption" color={ui.c.muted}>
                    {tr('يكبر بعد كلِّ سلفةٍ تسدّدها في مهلتها. وما فوقه يحتاج موافقة الإدارة.')}
                  </Txt>
                  <Field
                    testID="advances-amount"
                    label={tr('المبلغ')}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    editable={!busy && state.eligible}
                    error={unitError ?? undefined}
                    hint={unitError === null && unit !== null ? (unitHint(unit, currency) ?? undefined) : undefined}
                  />
                </View>
              </>
            ) : null}
          </>
        )}

        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="advances-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
      </ScrollView>

      {asking && state ? (
        <View style={[styles.foot, { backgroundColor: ui.c.surface, borderTopColor: ui.c.line, paddingBottom: insets.bottom + space.lg }]} testID="advances-foot">
          <Button
            testID="advances-ask"
            label={tr('اطلب السلفة')}
            kind="primary"
            size="lg"
            busy={busy}
            disabled={busy || !state.eligible || !(Number(amount) > 0) || unitError !== null}
            onPress={() => setConfirming(true)}
          />
        </View>
      ) : null}

      <Sheet open={confirming && state !== null} onClose={() => (busy ? undefined : setConfirming(false))} title={tr('تأكيد طلب السلفة')} testID="advances-confirm">
        {state ? (
          <View style={styles.stack}>
            {/* **الجملةُ تقول إنه دَين، لا «سيصلك مبلغ»** */}
            <Txt v="label" color={ui.c.muted}>
              {tr('هذه سلفةٌ تُسترجَع من دخلك، لا رصيدٌ يُمنح.')}
            </Txt>
            <View style={[styles.box, { backgroundColor: ui.c.sunken }]}>
              <View style={styles.between}>
                <Txt v="label" color={ui.c.muted}>
                  {tr('المبلغ')}
                </Txt>
                <Money value={amount} currency={currency} code={state.currency} testID="advances-confirm-amount" />
              </View>
              <View style={[styles.rule, { backgroundColor: ui.c.line }]} />
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('شرطُ السداد')}
              </Txt>
              {/* **وحدٌّ أدنى صفرُه لا يُنطق شرطاً** — «ويبقى لك ٠٫٠٠٠ على الأقل» تَعِد بشيءٍ وتعطي لا شيء */}
              <Txt v="label" color={ui.c.text} testID="advances-confirm-terms">
                {`${tr('يُقتطع')} ${digits(String(state.deduction_percent))}${tr('٪ من كل رحلةٍ يدخل مالُها محفظتَك')}${
                  Number(state.min_kept_amount) > 0
                    ? tr('، ويبقى لك منها {0} {1} على الأقل.', { 0: formatAmount(state.min_kept_amount, state.currency), 1: currency })
                    : '.'
                }${state.term_days ? tr(' والمهلةُ {0}.', { 0: countOf(state.term_days, DAYS) }) : ''}`}
              </Txt>
            </View>
            <Button
              testID="advances-confirm-go"
              label={tr('أوافق — اطلب السلفة')}
              kind="primary"
              size="lg"
              disabled={busy}
              onPress={() => {
                setConfirming(false);
                void run(() => requestAdvance(amount));
              }}
            />
            <Button testID="advances-confirm-back" label={tr('رجوع')} kind="ghost" size="md" disabled={busy} onPress={() => setConfirming(false)} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  list: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.md },
  req: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  mark: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  money: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  moneyNum: { fontFamily: fonts.num, fontSize: 32, lineHeight: 40 },
  box: { borderRadius: radius.field, padding: space.xxl, gap: space.md },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
  rule: { height: 1 },
  foot: { borderTopWidth: 1, paddingHorizontal: space.page, paddingTop: space.lg },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
});
