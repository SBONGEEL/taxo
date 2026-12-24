// **ورقةُ طلب السحب** — تُفتح من «سحب» في المحفظة. بمنطق `components/WithdrawSheet.tsx` ونصوصِها حرفاً: هي خطوةُ التأكيد نفسُها
// («إرسال الطلب» هنا وحدَه يرسل)؛ بلاطةُ «كل المتاح» تنسخ حقلَ الخادم كما هو، وبينها حقلُ مبلغٍ حرّ يُفحص بوحدة التقريب حين تكون مشتعلة
// (`lib/rounding` المنقول)؛ وكليك باسمه المستعار — ومن لا اسمَ له يضعه من هنا — وفي سوقٍ بلا كليك قنواتُ سوقه كما ينشرها الخادم ووجهتُها.
//
// **ولا حسابَ مالٍ هنا**: لا ضربَ ولا قسمة — المبلغُ يُرسل نصّاً كما كُتب، والخادمُ يقبل أو يردّ بنصّه.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { requestWithdrawal, updateDriver } from '@/api/endpoints';
import type { CountryCode, DriverWallet, WithdrawalMethod } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { currencyDecimals, formatAmount, zeroAmount } from '@/lib/utils';
import { WITHDRAWAL_METHOD_LABEL } from '@/lib/walletFormat';

interface Props {
  open: boolean;
  wallet: DriverWallet;
  currencyLabel: string;
  cliqAlias: string | null;
  onAliasSaved: (alias: string) => void;
  onDone: () => void;
  onClose: () => void;
}

/** حقلُ الوجهة لكلِّ قناةٍ جزائريّة — اسمُه وتلميحُه ومثالُه؛ وكاشُ المكتب بلا حقل */
const DESTINATION: Partial<Record<WithdrawalMethod, { label: string; hint: string; placeholder: string }>> = {
  baridimob: { label: tr('رقم RIP'), hint: tr('عشرون خانة كما في تطبيق بريدي موب.'), placeholder: '00799999…' },
  ccp: { label: tr('رقم CCP ومفتاحه'), hint: tr('رقمُ الحساب ثمّ المفتاح (خانتان) كما في دفتر الصكوك البريديّة.'), placeholder: '0012345678 90' },
  bank: { label: tr('رقم RIB'), hint: tr('عشرون خانة كما في كشف حسابك البنكيّ.'), placeholder: '…' },
};
/** البنكُ بحسب السوق — جدولٌ مفتاحُه `CountryCode` (لا شرطٌ بسوق)، والأردنُ لا يبلغه: سوقُه فيها كليك */
const BANK_BY_COUNTRY: Record<CountryCode, { label: string; hint: string; placeholder: string } | undefined> = {
  JO: DESTINATION.bank,
  DZ: DESTINATION.bank,
  LY: {
    label: tr('رقم الحساب المصرفيّ أو IBAN'),
    hint: tr('كما في كشف حسابك البنكيّ، بالأرقام والحروف اللاتينيّة.'),
    placeholder: 'LY…',
  },
};

/** المبلغ كما يكتبه الكبتن: خاناتٌ ونقطةٌ واحدة، بلا `Number` ولا تقريب — وبخانات عملته */
function cleanAmount(raw: string, places: number): string {
  const digits = raw.replace(/[^0-9.]/g, '');
  const [whole = '', ...rest] = digits.split('.');
  if (places === 0) return whole;
  return rest.length > 0 ? `${whole}.${rest.join('').slice(0, places)}` : whole;
}

export function WithdrawSheet({ open, wallet, currencyLabel, cliqAlias, onAliasSaved, onDone, onClose }: Props) {
  const ui = useUi();
  const [amount, setAmount] = useState('');
  // لمَ لا يستطيع يقوله الخادم (`withdrawal_block`): الحدُّ على رصيد المحفظة لا على المبلغ
  const blocked = wallet.withdrawal_block !== null;
  const [alias, setAlias] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { user } = useSession();
  const unit = roundingUnit(useCountryConfig(user?.country_code));
  const unitError = notMultipleMessage(amount, unit, currencyLabel);

  const hasAlias = (cliqAlias ?? '').trim().length > 0;
  // سوقٌ بلا كليك — ومن لا تصله القائمةُ يبقى على كليك كما كان
  const methods = wallet.withdrawal_methods ?? [];
  const local = methods.length > 0 && !methods.includes('cliq');
  const [method, setMethod] = useState<WithdrawalMethod>(local ? (methods[0] ?? 'cliq') : 'cliq');
  const [account, setAccount] = useState('');
  const [holder, setHolder] = useState('');
  const field = method === 'bank' && user?.country_code ? BANK_BY_COUNTRY[user.country_code] : DESTINATION[method];
  const destinationMissing = local && field !== undefined && (account.trim().length === 0 || holder.trim().length < 3);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (local) {
        await requestWithdrawal(amount, method, field ? { payout_account: account.trim(), payout_holder: holder.trim() } : undefined);
      } else {
        if (!hasAlias) {
          const driver = await updateDriver({ cliq_alias: alias.trim() });
          onAliasSaved(driver.cliq_alias ?? alias.trim());
        }
        await requestWithdrawal(amount, 'cliq');
      }
      setAmount('');
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال الطلب'));
    } finally {
      setBusy(false);
    }
  }

  const all = wallet.available_for_withdrawal;
  const picked = amount === all;

  return (
    // زرُّ الرجوع والسحبُ للأسفل يغلقانها — وأثناء الإرسال لا تُغلق
    <Sheet open={open} onClose={busy ? () => undefined : onClose} title={tr('طلب سحب')} testID="withdraw-sheet" scroll>
      <View style={styles.body}>
        <Txt v="label" color={ui.c.muted} testID="withdraw-lead">
          {local
            ? tr('يصلك بالطريقة التي تختارها بعد موافقة الإدارة، ويُخصم من رصيدك عند الدفع لا عند الطلب.')
            : tr('يصلك عبر كليك بعد موافقة الإدارة، ويُخصم من رصيدك عند الدفع لا عند الطلب.')}
        </Txt>

        {/* زرٌّ معطَّلٌ يقول لماذا خيرٌ من زرٍّ يعمل ثم يرتدّ */}
        {blocked ? (
          <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID="withdraw-blocked">
            <LineIcon name="alert" size={18} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {`${tr('لا يمكن السحب الآن: السحبُ يبدأ من رصيد')} ${formatAmount(wallet.min_withdrawal_amount, wallet.currency)} ${currencyLabel}${tr('، ورصيدك')} ${formatAmount(wallet.balance, wallet.currency)} ${currencyLabel}${
                Number(wallet.withdrawal_reserve_amount) > 0 ? tr(' — ومنها {0} محتجَزةٌ لا تُسحب', { 0: formatAmount(wallet.withdrawal_reserve_amount, wallet.currency) }) : ''
              }.`}
            </Txt>
          </View>
        ) : null}

        <Press
          testID="withdraw-all"
          label={tr('كل المتاح')}
          selected={picked}
          onPress={() => setAmount(all)}
          style={[styles.tile, { backgroundColor: ui.c.sunken, borderColor: picked ? ui.c.accent : ui.c.line }]}
        >
          <Txt v="label" color={ui.c.muted} style={styles.grow}>
            {tr('كل المتاح')}
          </Txt>
          <Txt style={[styles.tileNum, { color: ui.c.text }]}>{`${formatAmount(all, wallet.currency)} ${currencyLabel}`}</Txt>
        </Press>

        <Field
          testID="withdraw-amount"
          label={tr('أو اكتب مبلغاً')}
          keyboardType="decimal-pad"
          placeholder={zeroAmount(wallet.currency)}
          value={amount}
          onChangeText={(text) => setAmount(cleanAmount(text, currencyDecimals(wallet.currency)))}
          error={unitError ?? undefined}
          hint={unitError === null && unit !== null ? (unitHint(unit, currencyLabel) ?? undefined) : undefined}
        />

        {local ? (
          <>
            <Txt v="label" color={ui.c.muted}>
              {tr('كيف يصلك')}
            </Txt>
            <View style={styles.methods} accessibilityRole="radiogroup" accessibilityLabel={tr('طريقة السحب')}>
              {methods.map((key) => (
                <Press
                  key={key}
                  testID={`withdraw-method-${key}`}
                  label={WITHDRAWAL_METHOD_LABEL[key]}
                  selected={method === key}
                  onPress={() => {
                    setMethod(key);
                    setAccount('');
                  }}
                  style={[styles.method, { backgroundColor: ui.c.sunken, borderColor: method === key ? ui.c.accent : ui.c.line }]}
                >
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {WITHDRAWAL_METHOD_LABEL[key]}
                  </Txt>
                </Press>
              ))}
            </View>
            {field ? (
              <>
                <Field testID="withdraw-account" label={field.label} hint={field.hint} placeholder={field.placeholder} keyboardType="numbers-and-punctuation" autoComplete="off" value={account} onChangeText={setAccount} />
                <Field testID="withdraw-holder" label={tr('اسم صاحب الحساب')} hint={tr('كما هو مكتوب في الحساب — الحوالةُ إلى غير صاحبه تُردّ.')} autoComplete="name" value={holder} onChangeText={setHolder} />
              </>
            ) : (
              <Txt v="label" color={ui.c.muted} testID="withdraw-office">
                {tr('تستلم المبلغ نقداً من مكتب TAXO بعد موافقة الإدارة — احمل بطاقة هويّتك.')}
              </Txt>
            )}
          </>
        ) : hasAlias ? (
          <Txt v="label" color={ui.c.text} testID="withdraw-alias-line">
            {`${tr('التحويل عبر كليك إلى')} ${cliqAlias ?? ''}`}
          </Txt>
        ) : (
          <Field
            testID="withdraw-alias"
            label={tr('اسم كليك المستعار')}
            hint={tr('عليه تستلم تحويلات السحب — تأكد من مطابقته لبنكك.')}
            placeholder="ABUMOHD"
            autoCapitalize="characters"
            autoCorrect={false}
            value={alias}
            onChangeText={setAlias}
          />
        )}

        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="withdraw-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        <Button
          testID="withdraw-send"
          label={tr('إرسال الطلب')}
          kind="primary"
          busy={busy}
          disabled={busy || blocked || !amount || unitError !== null || destinationMissing || (!local && !hasAlias && alias.trim().length === 0)}
          onPress={() => void submit()}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, paddingVertical: space.lg, paddingHorizontal: space.lg },
  tile: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xxl },
  tileNum: { fontFamily: fonts.num, fontSize: 17, lineHeight: 24 },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  method: { minHeight: 48, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xxl, alignItems: 'center', justifyContent: 'center' },
});
