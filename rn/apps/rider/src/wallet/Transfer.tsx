// **«تحويل رصيد»** (`/wallet/transfer`) بمنطق `screens/WalletTransfer.tsx` و`t2/TransferPhoneT2.tsx` ونصوصِهما حرفاً — خلف `wallet_transfer_enabled`.
//
// **الترتيبُ كما في المواصفة**: رقمُ المستلم ⇐ **عرضُ اسمه للتأكيد** ⇐ التنفيذ. خطوةُ الاسم ليست زينة: تحويلٌ إلى رقمٍ أخطأ فيه صاحبُه
// لا يُستردّ — الدفترُ لا يُعدَّل. **وورقةُ التأكيد تقول ثلاثة**: اسمَ المستلم لا رقمَه وحدَه، والمبلغ، و«رصيدك بعده».
//
// **المالُ كلُّه من الخادم**: الحدّان اليوميُّ والشهريُّ تحكمهما الخلفيّة، وعرضُ التحويل إلى دولةٍ أخرى (ما يُخصم والرسمُ والسعرُ وما يصل)
// يأتي منها كما هو (`quoteTransfer`) ويُعاد إليها ما عُرض لتردّ إن تغيّر السعر. **و«رصيدك بعده» للعرض وحدَه** ولا يُعرض سالباً.
// **مفتاحٌ واحدٌ لكلِّ عمليّة** (`newIdempotencyKey`): إعادةُ المحاولة بعد انقطاعٍ لا تحوّل مرّتين — وضغطتان معاً نداءٌ واحد.
//
// **حقلُ الهاتف بمفتاح الدولة**: دولةُ الحساب افتراضاً، والأخرى حين يكون «التحويل بين الدول» مشتعلاً في الدولتين؛ ورقمٌ يُلصق برمز دولته
// تُكتشف دولتُه، ومن دولةٍ غير متاحةٍ يُقال ذلك تحت الحقل. والمثالُ من قواعد الدولة المنشورة في إعداد الخادم.

import { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getWallet, lookupRecipient, quoteTransfer, transfer } from '@/api/endpoints';
import type { CountryCode, CrossQuote, TransferRecipient } from '@/api/types';
import { useConfig, useCountryConfig, usePhoneCountry } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { COUNTRY_LABEL, digitsOnly } from '@/lib/phone';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { currencyDecimals, currencyLabel, formatMoney, newIdempotencyKey, subtractMoney } from '@/lib/utils';

/** ترتيبُ الورقة بلفظ المالك: ليبيا، الأردن، الجزائر */
const ORDER: CountryCode[] = ['LY', 'JO', 'DZ'];
const CROSS_FLAG = 'cross_country_transfer_enabled';

/** مثالُ رقمٍ بشكل الدولة — البادئةُ الأولى ثمّ أرقامٌ متتالية، مجمّعةً كما تُكتب على البطاقات */
function sample(prefixes: string[], length: number): string {
  const digits = ((prefixes[0] ?? '') + '123456789').slice(0, length);
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`.trim();
}

function useTransferPhone() {
  const { user } = useSession();
  const { config } = useConfig();
  const home: CountryCode = user?.country_code ?? config?.default_country_code ?? 'JO';
  const entries = config?.countries ?? [];
  const on = (code: CountryCode) => entries.find((entry) => entry.country_code === code)?.features[CROSS_FLAG] === true;
  const allowed = ORDER.filter((code) => code === home || (on(home) && on(code) && entries.some((entry) => entry.country_code === code)));

  const [country, setCountry] = useState<CountryCode>(home);
  const [national, setNational] = useState('');
  /** رقمٌ لُصق برمز دولةٍ لا يُحوَّل إليها الآن */
  const [blocked, setBlocked] = useState<CountryCode | null>(null);
  const { dialCode, nationalLength, prefixes } = usePhoneCountry(country);

  function setPhone(input: string) {
    const digits = digitsOnly(input);
    const international = input.trim().startsWith('+') || digits.startsWith('00');
    let rest = digits.startsWith('00') ? digits.slice(2) : digits;
    if (international || rest.length > nationalLength) {
      const match = entries.find((entry) => entry.dial_code && rest.startsWith(entry.dial_code));
      if (match) {
        rest = rest.slice(match.dial_code.length).replace(/^0+/, '');
        if (allowed.includes(match.country_code)) {
          setCountry(match.country_code);
          setBlocked(null);
          setNational(rest.slice(0, match.national_number_length ?? 9));
        } else {
          setBlocked(match.country_code);
          setNational(rest.slice(0, 12));
        }
        return;
      }
    }
    setBlocked(null);
    setNational(rest.replace(/^0+/, '').slice(0, nationalLength));
  }

  const badStart = national.length > 0 && prefixes.length > 0 && !prefixes.some((p) => national.startsWith(p));
  const complete = dialCode !== null && blocked === null && !badStart && national.length === nationalLength;
  const problem =
    dialCode === null
      ? tr('مفتاحُ الدولة غير متاح الآن — أعد المحاولة بعد قليل.')
      : blocked !== null
        ? tr('التحويل إلى {0} غير متاحٍ الآن', { 0: COUNTRY_LABEL[blocked] })
        : badStart
          ? tr('رقمُ الجوّال في {0} يبدأ بـ{1}', { 0: COUNTRY_LABEL[country], 1: prefixes.join(tr(' أو ')) })
          : null;

  return {
    country,
    allowed,
    dialCode,
    prefixes,
    national,
    setPhone,
    pick: (code: CountryCode) => {
      setCountry(code);
      setBlocked(null);
      setNational('');
    },
    reset: () => {
      setNational('');
      setBlocked(null);
    },
    complete,
    problem,
    full: complete && dialCode !== null ? `+${dialCode}${national}` : null,
    example: sample(prefixes, nationalLength),
    dialOf: (code: CountryCode) => entries.find((entry) => entry.country_code === code)?.dial_code ?? '',
  };
}

/** المبلغُ كما يُكتب: أرقامٌ لاتينيّةٌ ونقطةٌ واحدة، بخانات عملته */
function cleanAmount(raw: string, places: number): string {
  const kept = digitsLatin(raw).replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = kept.split('.');
  if (places === 0) return whole;
  return rest.length ? `${whole}.${rest.join('').slice(0, places)}` : whole;
}

function digitsLatin(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫،,]/g, '.');
}

export function Transfer({ onBack, onWallet }: { onBack: () => void; onWallet: () => void }) {
  const ui = useUi();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const phone = useTransferPhone();
  const { full, complete } = phone;

  /** عرضُ التحويل إلى دولةٍ أخرى — يُطلب حين يُضغط «تأكيد التحويل»، ويُعرض في الورقة كما جاء */
  const [quote, setQuote] = useState<CrossQuote | null>(null);
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState<TransferRecipient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [picking, setPicking] = useState(false);
  const [balance, setBalance] = useState<string | null>(null);
  /** أقصرُ من المبلغ؟ — عرضٌ لا قرار: الخلفيّةُ تبقى هي التي ترفض، وهذا يمنع الوصولَ إلى الرفض لا يستبدله */
  const short = balance !== null && Number(amount) > 0 && Number(amount) > Number(balance);
  /** ومع الرسم: «لا يكفي» من الخلفيّة (`send.balance_after` فارغ) — يُقرأ منه لا يُحسب هنا */
  const shortCross = quote !== null && quote.send.balance_after === null;

  // الرصيدُ يُقرأ ليُعرض «رصيدك بعده» — والخلفيّةُ ترفض ما يتجاوز الرصيد على أيِّ حال
  useEffect(() => {
    getWallet()
      .then((wallet) => setBalance(wallet.balance))
      .catch(() => setBalance(null));
  }, [done]);
  // مفتاحٌ واحدٌ لهذه العمليّة: إعادةُ المحاولة بعد انقطاعٍ لا تحوّل مرّتين
  const key = useRef<string | null>(null);
  const sending = useRef(false);

  async function findRecipient() {
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      if (full) setRecipient(await lookupRecipient(full));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر العثور على الحساب'));
    } finally {
      setBusy(false);
    }
  }

  /** «تأكيد التحويل» — داخل الدولة تُفتح الورقةُ؛ وإلى دولةٍ أخرى يُطلب العرضُ أوّلاً فتقول الورقةُ ما يصل بعملته */
  async function openConfirm() {
    Keyboard.dismiss();
    if (!recipient?.cross) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setQuote(await quoteTransfer(recipient.phone, amount));
      setConfirming(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر حساب التحويل'));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!recipient || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      key.current ??= newIdempotencyKey('transfer');
      // ما عرضته الورقةُ يُعاد كما جاء — لتردّ الخلفيّةُ إن تغيّر السعر، لا ليُحسب هنا
      const expectedReceived = quote?.receive.amount;
      const entry = await transfer(recipient.phone, amount, key.current, expectedReceived);
      setDone(
        quote
          ? tr('أُرسل {0} — يصل {1} إلى {2}', {
              0: formatMoney(quote.send.total, quote.send.currency),
              1: formatMoney(quote.receive.amount, quote.receive.currency),
              2: recipient.name,
            })
          : tr('تم تحويل {0} إلى {1}', { 0: formatMoney(entry.amount.replace('-', ''), entry.currency), 1: recipient.name }),
      );
      key.current = null;
      setRecipient(null);
      setQuote(null);
      phone.reset();
      setAmount('');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تنفيذ التحويل'));
      // سعرٌ تغيّر بين العرض والضغط — العرضُ القديمُ لا يبقى على الشاشة ليُضغط ثانيةً
      setQuote(null);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  // سببُ الخطأ تحت حقله: ما يردّه البحثُ عن المستلم يخصّ الرقم — فتحته؛ وما يردّه التحويلُ سطرٌ فوق الزرّ
  const phoneError = phone.problem ?? (recipient ? null : error);
  const currency = country?.currency;
  // المبلغُ مضاعفٌ لوحدة التقريب حين تكون مشتعلة — والخلفيّةُ تردّ غيرَه؛ هذا يقول الخطواتِ قبل الردّ
  const unit = roundingUnit(country);
  const unitError = notMultipleMessage(amount, unit, currency);
  const phoneHint =
    phone.prefixes.length > 1 ? tr('يبدأ بـ{0} — مثال: {1}', { 0: phone.prefixes.join(tr(' أو ')), 1: phone.example }) : tr('مثال: {0}', { 0: phone.example });
  const box = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  const row = (label: string, value: string, strong = false, tone?: string, testID?: string) => (
    <View style={styles.sumRow} testID={testID}>
      <Txt v="label" color={ui.c.muted}>
        {label}
      </Txt>
      <Txt v="label" color={tone ?? ui.c.text} style={[styles.sumValue, strong ? styles.strong : null]}>
        {value}
      </Txt>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-transfer">
      <OrangeHeader testID="transfer-header">
        <View style={styles.head}>
          <IconButton testID="transfer-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="transfer-title">
            {tr('تحويل رصيد')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {recipient ? (
          // المستلمُ وُجد — الاسمُ قبل الرقم
          <View style={[box, styles.person]} testID="transfer-recipient">
            <View style={[styles.badge, { backgroundColor: ui.c.successSoft }]}>
              <LineIcon name="check" size={22} color={ui.c.success} />
            </View>
            <View style={styles.grow}>
              <Txt v="bodyStrong" color={ui.c.text} numberOfLines={2} testID="transfer-recipient-name">
                {recipient.name}
              </Txt>
              <Txt v="caption" color={ui.c.muted} style={styles.num}>
                {`‪${recipient.phone}‬`}
              </Txt>
              {recipient.cross && recipient.country_code ? (
                <Txt v="caption" color={ui.c.muted}>
                  {tr('في {0}', { 0: COUNTRY_LABEL[recipient.country_code] })}
                </Txt>
              ) : null}
            </View>
            <Button
              testID="transfer-change"
              kind="ghost"
              size="md"
              label={tr('تغيير')}
              onPress={() => {
                setRecipient(null);
                setQuote(null);
              }}
            />
          </View>
        ) : (
          <>
            <View style={styles.phoneRow}>
              <Press
                testID="transfer-country"
                label={COUNTRY_LABEL[phone.country]}
                disabled={busy || phone.allowed.length < 2}
                onPress={() => setPicking(true)}
                style={[styles.dial, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]}
              >
                <Txt v="label" color={ui.c.text} style={styles.num}>
                  {`‪+${phone.dialCode ?? ''}‬`}
                </Txt>
                {phone.allowed.length > 1 ? <LineIcon name="chevrons" size={14} color={ui.c.muted} /> : null}
              </Press>
              <View style={styles.grow}>
                <Field
                  testID="transfer-phone"
                  label={tr('رقم الهاتف')}
                  value={phone.national}
                  onChangeText={phone.setPhone}
                  keyboardType="phone-pad"
                  editable={!busy && phone.dialCode !== null}
                  error={phoneError ?? undefined}
                  hint={phoneError ? undefined : phoneHint}
                  autoCorrect={false}
                />
              </View>
            </View>
          </>
        )}

        {recipient ? (
          <>
            <Field
              testID="transfer-amount"
              label={`${recipient.cross ? tr('المبلغ بعملتك') : tr('المبلغ')} (${currencyLabel(currency)})`}
              value={amount}
              onChangeText={(text) => {
                setAmount(cleanAmount(text, currencyDecimals(currency)));
                setQuote(null);
              }}
              keyboardType="decimal-pad"
              error={unitError ?? undefined}
              hint={unitError === null ? (unitHint(unit, currency) ?? undefined) : undefined}
            />
            <Txt v="caption" color={ui.c.muted}>
              {tr('الحدّان اليومي والشهري يضبطهما فريق TAXO')}
            </Txt>
          </>
        ) : null}

        {/* العلّةُ مع الزرِّ لا داخلَ ورقةٍ لا تُفتح — وتقول الرقمَ الذي يملكه كي لا يخمّن */}
        {short ? (
          <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID="transfer-short">
            <LineIcon name="alert" size={18} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {`${tr('رصيدك لا يكفي — المتاح')} ${formatMoney(balance ?? '0', currency)}${tr('. اشحن محفظتك أو أنقص المبلغ.')}`}
            </Txt>
          </View>
        ) : null}

        {recipient && error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="transfer-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {done ? (
          <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="transfer-done">
            <LineIcon name="check" size={18} color={ui.c.success} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {done}
            </Txt>
          </View>
        ) : null}

        {recipient ? (
          // لا زرَّ حيٌّ على عمليّةٍ سترتدّ — الخلفيّةُ ترفض ما يتجاوز الرصيد
          <Button
            testID="transfer-confirm"
            kind="primary"
            size="lg"
            icon="swap"
            label={tr('تأكيد التحويل')}
            busy={busy}
            disabled={busy || Number(amount) <= 0 || short || unitError !== null}
            onPress={() => void openConfirm()}
          />
        ) : (
          <Button testID="transfer-next" kind="primary" size="lg" label={tr('متابعة')} busy={busy} disabled={busy || !complete} onPress={() => void findRecipient()} />
        )}
        {done ? <Button testID="transfer-wallet" kind="soft" size="lg" label={tr('العودة للمحفظة')} onPress={onWallet} /> : null}
      </ScrollView>

      <Sheet open={picking} onClose={() => setPicking(false)} title={tr('اختر الدولة')} testID="transfer-country-sheet">
        {phone.allowed.length > 1 ? (
          <Txt v="caption" color={ui.c.muted}>
            {tr('التحويلُ إلى دولةٍ أخرى بسعر الصرف المعروض قبل التأكيد')}
          </Txt>
        ) : null}
        {phone.allowed.map((code) => (
          <Press
            key={code}
            testID={`transfer-country-${code}`}
            label={COUNTRY_LABEL[code]}
            role="button"
            selected={code === phone.country}
            onPress={() => {
              phone.pick(code);
              setPicking(false);
            }}
            style={[styles.option, { borderColor: code === phone.country ? ui.c.accent : ui.c.line, backgroundColor: ui.c.surface }]}
          >
            <Txt v="bodyStrong" color={ui.c.text} style={styles.grow}>
              {COUNTRY_LABEL[code]}
            </Txt>
            <Txt v="label" color={ui.c.muted} style={styles.num}>
              {`‪+${phone.dialOf(code)}‬`}
            </Txt>
          </Press>
        ))}
      </Sheet>

      <Sheet open={confirming} onClose={() => setConfirming(false)} title={tr('تأكيد التحويل')} testID="transfer-sheet">
        <Txt v="label" color={ui.c.muted}>
          {tr('لا يمكن التراجع بعد الإرسال — راجعِ الاسمَ لا الرقم وحدَه.')}
        </Txt>
        {quote ? (
          // التحويلُ إلى دولةٍ أخرى: «ترسل … ← يصل …» أوّلاً وأكبر، ثمّ السعرُ والرسمُ وما يُخصم
          <View style={[styles.sum, { backgroundColor: ui.c.sunken }]} testID="transfer-sum-cross">
            <Txt v="heading" color={ui.c.text} center style={styles.num}>
              {`${formatMoney(quote.send.amount, quote.send.currency)} ← ${formatMoney(quote.receive.amount, quote.receive.currency)}`}
            </Txt>
            {row(tr('إلى'), `${quote.recipient_name} · ${COUNTRY_LABEL[quote.recipient_country]}`, true, undefined, 'transfer-sum-name')}
            {row(tr('رقمه'), `‪${recipient?.phone ?? ''}‬`)}
            {row(tr('سعر الصرف'), `‪1 ${currencyLabel(quote.send.currency)}‬ = ‪${quote.rate} ${currencyLabel(quote.receive.currency)}‬`)}
            {row(tr('ضُبط في'), new Date(quote.rate_set_at).toLocaleDateString('en-GB'))}
            {row(
              tr('رسم التحويل'),
              `${formatMoney(quote.send.fee, quote.send.currency)}${Number(quote.fee_percent) > 0 ? ` ‪(${quote.fee_percent}%)‬` : ''}`,
            )}
            {row(tr('يُخصم من محفظتك'), formatMoney(quote.send.total, quote.send.currency), true)}
            {row(
              tr('رصيدك بعده'),
              quote.send.balance_after === null ? tr('لا يكفي رصيدك') : formatMoney(quote.send.balance_after, quote.send.currency),
              false,
              shortCross ? ui.c.danger : undefined,
              'transfer-sum-after',
            )}
          </View>
        ) : (
          <View style={[styles.sum, { backgroundColor: ui.c.sunken }]} testID="transfer-sum">
            {/* الاسمُ أوّلاً وأكبر: الرقمُ ما كُتب، والاسمُ ما يُتحقَّق به */}
            {row(tr('إلى'), recipient?.name ?? '', true, undefined, 'transfer-sum-name')}
            {row(tr('رقمه'), `‪${recipient?.phone ?? ''}‬`)}
            {row(tr('المبلغ'), formatMoney(amount, currency), true, undefined, 'transfer-sum-amount')}
            {/* ولا يُعرض سالباً: التحويلُ لا يقع أصلاً، والسالبُ يُقرأ دَيناً ولا دَينَ هنا */}
            {balance
              ? row(
                  tr('رصيدك بعده'),
                  short ? tr('لا يكفي رصيدك') : formatMoney(subtractMoney(balance, amount), currency),
                  false,
                  short ? ui.c.danger : undefined,
                  'transfer-sum-after',
                )
              : null}
          </View>
        )}
        <Button
          testID="transfer-send"
          kind="primary"
          size="lg"
          label={tr('أرسل الآن')}
          busy={busy}
          disabled={busy || shortCross}
          onPress={() => {
            setConfirming(false);
            void send();
          }}
        />
        <Button testID="transfer-sheet-back" kind="soft" size="lg" label={tr('رجوع')} disabled={busy} onPress={() => setConfirming(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  badge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  phoneRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dial: { minHeight: 52, marginTop: 26, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  num: { fontFamily: fonts.num },
  strong: { fontFamily: fonts.bold },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  option: { minHeight: 56, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  sum: { borderRadius: radius.field, padding: space.xl, gap: space.md },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
  sumValue: { flexShrink: 1, textAlign: 'left' },
});
