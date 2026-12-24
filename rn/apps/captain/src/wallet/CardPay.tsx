// **«الدفع بالبطاقة المصرفية»** و**«الدفع بالعملات الرقمية»** (`/wallet/card-pay`) — بمنطق `t2/CardPayT2.tsx` ونصوصه حرفاً.
//
// **ما تقوله الصفحةُ قبل أن يدفع** — وكلُّه كما يصل من الخادم، لا حسابَ هنا: المبلغُ بعملة سوقه، وأنّ البطاقةَ تُخصم بالدولار وبكم لكلِّ
// دينار، واسمُ شريك البطاقة ومن يحمل رسمَه، وأنّ الشريكَ قد يطلب هويّتَه أوّلَ مرّة، وأنّ المبلغَ يصل TAXO أصلاً رقميّاً. **فلا يفاجئه
// شيءٌ في صفحة الشريك ولا في كشف حسابه.**
//
// **وصفحةُ البطاقة نفسُها صفحةُ الشريك** تُفتح في متصفّح الهاتف (`goToCheckout`): **لا تمرّ بياناتُ البطاقة بالتطبيق ولا بخوادم TAXO**،
// والعودةُ إلى «نتيجة الدفع». **ولا شيءَ يتغيّر قبل أن يقول الوسيطُ «اكتمل».**
//
// **هذه النسخةُ نسخةُ المتجر** (`channel: "play"`): Digistore24 بمفتاح قناته وحدَه، وFreemius لا يُرسم فيها أبداً.

import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, Wordmark, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listPaymentMethods, openPaymentCheckout, updateMyEmail } from '@/api/endpoints';
import type { PayMethod, PaymentRequestPurpose } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { language, tr } from '@/lib/i18n';
import { legalPages } from '@/lib/legal';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';
import { DIGISTORE24, FREEMIUS, bankCardMethod, cardFits, cryptoMethod } from '@/screens/t2/CardPayT2';

import { goToCheckout, openedRequest } from './checkout';

/** **ما تحمله الشاشةُ التي فتحتها** — الغرضُ والمبلغُ كما حسبه الخادم، والخطّةُ للاشتراك */
export interface CardPayHandoff {
  purpose: PaymentRequestPurpose;
  amount: string;
  planId?: string;
  planName?: string;
  /** **بالعملات الرقميّة** لا بالبطاقة — الشاشةُ نفسُها بسطورها هي */
  crypto?: boolean;
}

/** **قناةُ هذه النسخة** — تطبيقُ الهاتف نسخةُ المتجر */
export const PAY_CHANNEL = 'play' as const;

/** **طريقةٌ تُخصم بالدولار وتُعرض بالدينار وحدَه** — Digistore24 وFreemius بسطرٍ خفيفٍ واحد وحارسِ السعر نفسِه */
export function isUsdPass(method: PayMethod | null | undefined): boolean {
  return method?.code === DIGISTORE24 || method?.code === FREEMIUS;
}

/** **أيُشعَل Digistore24 في هذه النسخة؟** — مفتاحُ قناتها وحدَه */
export function digistoreOnHere(features: Record<string, boolean> | null | undefined): boolean {
  return features?.digistore24_card_play_enabled === true;
}

/** **البريدُ شرطُ مزوّد الدفع بالبطاقة** — الخادمُ يردّ `payment_email_required` قبل أن يكتب طلباً */
export function emailRequired(caught: unknown): boolean {
  return caught instanceof ApiError && caught.code === 'payment_email_required';
}

/** **يُطلب البريدُ مرّةً ويُحفظ في الحساب** — ثمّ يتابع الدفعُ نفسُه؛ ومن في حسابه بريدٌ لا يرى هذا */
export function PaymentEmailNote({ onSaved }: { onSaved: () => void }) {
  const ui = useUi();
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shaped = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(email.trim());

  async function save() {
    if (!shaped) {
      setProblem(tr('اكتب بريداً صحيحاً، مثل name@example.com'));
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      await updateMyEmail(email.trim());
      onSaved();
    } catch (caught) {
      setProblem(caught instanceof ApiError ? caught.message : tr('تعذّر حفظ البريد — أعد المحاولة'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLabel={tr('بريدك الإلكتروني')} testID="pay-email">
      <Field
        testID="pay-email-input"
        label={tr('بريدك الإلكتروني')}
        hint={tr('يطلبه مزوّدُ الدفع بالبطاقة. نطلبه مرّةً ونحفظه في حسابك.')}
        error={problem ?? undefined}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        value={email}
        onChangeText={setEmail}
        placeholder="name@example.com"
      />
      <Button testID="pay-email-save" label={tr('احفظ وتابع الدفع')} kind="primary" busy={saving} disabled={saving || !email.trim()} onPress={() => void save()} />
    </View>
  );
}

/** **شريطُ TAXO** — قبل صفحة الشريك: من يدفع لمن، وأنّ البطاقةَ لا تصلنا */
export function SafeBar({ text }: { text: string }) {
  const ui = useUi();
  return (
    <View style={[styles.bar, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]} testID="cardpay-bar">
      <Wordmark size={18} />
      <Txt v="caption" color={ui.c.onInk} style={styles.grow}>
        {text}
      </Txt>
      <LineIcon name="lock" size={18} color={ui.c.onInk} />
    </View>
  );
}

export function Fact({ icon, text }: { icon: LineName; text: string }) {
  const ui = useUi();
  return (
    <View style={styles.fact}>
      <LineIcon name={icon} size={18} color={ui.c.accentText} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

export function Note({ text, danger, testID }: { text: string; danger?: boolean; testID?: string }) {
  const ui = useUi();
  return (
    <View style={[styles.note, { backgroundColor: danger ? ui.c.dangerSoft : ui.c.sunken }]} accessibilityRole={danger ? 'alert' : undefined} testID={testID}>
      {danger ? <LineIcon name="alert" size={18} color={ui.c.danger} /> : null}
      <Txt v="label" color={danger ? ui.c.danger : ui.c.muted} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

export function Fine({ text }: { text: string }) {
  const ui = useUi();
  return (
    <Txt v="caption" color={ui.c.muted} style={styles.center}>
      {text}
    </Txt>
  );
}

interface Props {
  handoff: CardPayHandoff | null;
  onBack: () => void;
  /** دفعةٌ فُتحت صفحتُها قبل قليلٍ ولم تُحسم — تُعرض نتيجتُها لا صفحةٌ جديدة */
  onResult: (requestId: string) => void;
}

export function CardPay({ handoff, onBack, onResult }: Props) {
  const ui = useUi();
  const [method, setMethod] = useState<PayMethod | null | undefined>(undefined);
  const [currency, setCurrency] = useState<keyof typeof CURRENCY_LABEL | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **بريدٌ يشترطه الوسيط وحسابُ الكابتن بلا بريد** — حقلُه هنا مرّةً ثمّ يتابع الدفعُ نفسُه
  const [needEmail, setNeedEmail] = useState(false);
  const { profile } = useDriver();
  const features = useCountryConfig(profile?.user?.country_code)?.features;

  // **عاد من صفحة البطاقة بزرّ الرجوع**: دفعةٌ فُتحت قبل قليلٍ تُعرض نتيجتُها — «جارٍ تأكيد الدفع…» وزرُّ الإلغاء هناك،
  // **فلا يُفتح طلبٌ ثانٍ والأوّلُ لم يُحسم**
  useEffect(() => {
    const open = openedRequest();
    if (open) onResult(open);
  }, [onResult]);

  useEffect(() => {
    if (!handoff) return undefined;
    let alive = true;
    listPaymentMethods(handoff.purpose)
      .then((body) => {
        if (!alive) return;
        setCurrency(body.currency);
        setMethod(handoff.crypto ? cryptoMethod(body.methods) : bankCardMethod(body.methods, digistoreOnHere(features), false));
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setMethod(null);
        setError(caught instanceof ApiError ? caught.message : tr('تعذّرت القراءة'));
      });
    return () => {
      alive = false;
    };
  }, [handoff, features]);

  async function pay() {
    if (!handoff || !method) return;
    setBusy(true);
    setError(null);
    try {
      const opened = await openPaymentCheckout({
        methodId: method.id,
        purpose: handoff.purpose,
        amount: handoff.amount,
        planId: handoff.purpose === 'subscription' ? handoff.planId : undefined,
        channel: isUsdPass(method) ? PAY_CHANNEL : undefined,
      });
      await goToCheckout(opened.request.id, opened.checkout_url);
    } catch (caught) {
      if (emailRequired(caught)) setNeedEmail(true);
      else setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع — أعد المحاولة'));
    } finally {
      // الصفحةُ تُفتح في المتصفّح والتطبيقُ باقٍ تحته — فالزرُّ يعود، والعائدُ يُؤخذ إلى «نتيجة الدفع»
      setBusy(false);
    }
  }

  const label = currency ? CURRENCY_LABEL[currency] : '';
  // **أقلُّ دفعٍ بالبطاقة** (حدُّ الطريقة من اللوحة) — تحتَه لا يُفتح الدفع ويُقال لماذا
  const floor = method?.min_amount ?? null;
  const belowFloor = handoff !== null && floor !== null && Number(handoff.amount) < Number(floor);
  // **Digistore24 وFreemius**: الدينارُ وحدَه على شاشات TAXO وسطرٌ خفيفٌ في الأسفل — لا سعرَ دولار ولا سطرُ بنك
  const digistore = method?.code === DIGISTORE24;
  const freemius = method?.code === FREEMIUS;
  const usdPass = digistore || freemius;
  const offPrice = usdPass && handoff !== null && !cardFits(method, handoff.amount);
  const termsUrl = legalPages(profile?.user?.country_code, language).find((page) => page.key === 'terms')?.url ?? null;
  const done =
    handoff?.purpose === 'subscription'
      ? tr('يُفعَّل اشتراكُك فورَ اكتمال الدفع. وإن لم يكتمل لا يُخصم شيءٌ من محفظتك.')
      : tr('تُخصم مستحقّاتُك فورَ اكتمال الدفع، ويعود استقبالُ الطلبات حين تبلغ صفراً.');

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-card-pay">
      <OrangeHeader testID="cardpay-header">
        <View style={styles.head}>
          <IconButton testID="cardpay-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="cardpay-title">
            {handoff?.crypto ? tr('الدفع بالعملات الرقمية') : tr('الدفع بالبطاقة المصرفية')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <SafeBar text={handoff?.crypto ? tr('دفعٌ آمن من محفظتك الرقميّة — لا تصل مفاتيحُها إلى TAXO') : tr('دفعٌ آمن — بياناتُ بطاقتك لا تصل إلى TAXO')} />
        {error ? <Note danger text={error} testID="cardpay-error" /> : null}
        {needEmail ? (
          <PaymentEmailNote
            onSaved={() => {
              setNeedEmail(false);
              void pay();
            }}
          />
        ) : null}
        {!handoff ? (
          <Note text={tr('افتح الدفعَ من صفحة الاشتراك أو من «المستحقّات عليك».')} testID="cardpay-nohandoff" />
        ) : method === undefined ? (
          <View style={styles.stack} testID="cardpay-loading">
            <Skeleton height={96} round={radius.card} />
            <Skeleton height={200} round={radius.card} />
          </View>
        ) : method === null ? (
          <Note
            testID="cardpay-unavailable"
            text={handoff.crypto ? tr('الدفع بالعملات الرقمية غير متاح الآن — ادفع بكليك أو حاول لاحقاً.') : tr('الدفع بالبطاقة المصرفية غير متاح الآن — ادفع بكليك أو حاول لاحقاً.')}
          />
        ) : (
          <>
            <View style={[styles.card, styles.total, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="cardpay-total">
              <Txt v="label" color={ui.c.muted} testID="cardpay-what">
                {handoff.purpose === 'subscription' ? tr('اشتراك {0}', { 0: handoff.planName ?? '' }) : tr('سداد المستحقّات')}
              </Txt>
              <View style={styles.amount}>
                <Txt style={[styles.num, { color: ui.c.text }]} testID="cardpay-amount">
                  {formatAmount(handoff.amount, currency)}
                </Txt>
                <Txt v="label" color={ui.c.muted}>
                  {label}
                </Txt>
              </View>
            </View>

            {/* **ما يُقال قبل الدفع** — كلُّه كما يقع: السعرُ بالدولار، ومن يحمل أيَّ رسم، وما يطلبه الشريك */}
            <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="cardpay-facts">
              {handoff.crypto ? (
                <>
                  <Fact icon="note" text={tr('تدفع بعملةٍ رقميّةٍ من محفظتك (مثل USDC) بسعرٍ بالدولار الأمريكي: الدينار الواحد = {0} دولار.', { 0: digits(method.crypto_rate ?? '') })} />
                  <Fact icon="cash" text={tr('يعالج الدفعَ {0}، ورسمُه تتحمّله TAXO؛ ورسمُ الشبكة تدفعه محفظتُك عند الإرسال.', { 0: method.partner ?? method.gateway_name ?? 'MoonPay Commerce' })} />
                  <Fact icon="wallet" text={tr('لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد.')} />
                  <Fact icon="account" text={tr('أرسل المبلغَ الذي تطلبه الصفحةُ كاملاً — دفعٌ أقلُّ منه لا يُحتسب تلقائيّاً.')} />
                  <Fact icon="check" text={done} />
                </>
              ) : (
                <>
                  {usdPass ? null : method.charge_rate ? <Fact icon="card" text={tr('تُخصم بطاقتك بالدولار الأمريكي: الدينار الواحد = {0} دولار.', { 0: digits(method.charge_rate) })} /> : null}
                  {method.partner ? (
                    <Fact
                      icon="cash"
                      text={
                        method.fee_payer === 'taxo'
                          ? tr('تُعالج البطاقةَ شركةُ {0}، ورسمُها تتحمّله TAXO: تُخصم بطاقتك مستحقَّك وحدَه. واسمُها ما يظهر في كشف حسابك.', { 0: method.partner })
                          : tr('تُعالج البطاقةَ شركةُ {0}، ورسمُها على الدافع: {1}. واسمُها ما يظهر في كشف حسابك.', { 0: method.partner, 1: method.partner_fee ?? '' })
                      }
                    />
                  ) : null}
                  {method.charge_rate && !usdPass ? <Fact icon="wallet" text={tr('وقد يضيف بنكُك رسمَ تحويل العملة، فيختلف ما في كشف حسابك قليلاً.')} /> : null}
                  {/* **سطرا الشريك يُقالان حيث يقعان وحدَه** */}
                  {method.partner_kyc !== false ? <Fact icon="account" text={tr('قد يطلب الشريكُ أوّلَ مرّةٍ صورةَ هويّتك وصورةً شخصيّة للتحقّق.')} /> : null}
                  {method.settles_digital !== false ? <Fact icon="note" text={tr('يحوّل الشريكُ المبلغَ إلى أصلٍ رقميٍّ يصل حسابَ TAXO.')} /> : null}
                  <Fact icon="check" text={done} />
                </>
              )}
            </View>

            {offPrice ? (
              <Note text={tr('هذا المبلغ لا يُدفع بالبطاقة الآن — ادفع بكليك أو من محفظتك.')} testID="cardpay-offprice" />
            ) : belowFloor && floor !== null ? (
              <Note text={tr('أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.', { 0: formatAmount(floor, currency), 1: label })} testID="cardpay-floor" />
            ) : (
              <Button
                testID="cardpay-go"
                label={busy ? tr('جارٍ…') : handoff.crypto ? tr('تابع إلى صفحة الدفع') : tr('تابع إلى صفحة البطاقة')}
                kind="primary"
                size="lg"
                busy={busy}
                disabled={busy || method.down === true}
                onPress={() => void pay()}
              />
            )}
            {method.down ? <Note text={tr('صفحة البطاقة متوقّفة الآن — حاول بعد قليل أو ادفع بكليك.')} testID="cardpay-down" /> : null}
            {usdPass ? <Fine text={tr('سيتم خصم القيمة من البطاقة بما يعادلها بالدولار')} /> : null}
            {/* **Freemius يُربط بالبريد** — فيُقال قبل فتح صفحته أن يبقى البريدُ كما هو */}
            {freemius ? <Fine text={tr('أبقِ بريدك في صفحة الدفع كما هو — به يُفعَّل اشتراكك')} /> : null}
            {/* **الرمزُ البريديُّ يكتبه الكابتن**: صفحةُ Digistore24 تشترطه — فيُقال قبل فتحها */}
            {digistore ? <Fine text={tr('ستُسأل عن الرمز البريدي لمدينتك، واختر «شخص خاص»')} /> : null}
            <Press testID="cardpay-cancel" label={tr('تراجع')} onPress={onBack} style={styles.link}>
              <Txt v="label" color={ui.c.accentText} style={styles.strong}>
                {tr('تراجع')}
              </Txt>
            </Press>
            {/* **رابطٌ صغيرٌ عاديٌّ إلى شروط الكابتن وحدَه**: بندُ الاسترداد في الشروط بين بنودها، ولا نصَّ استردادٍ على هذه الشاشة */}
            {termsUrl ? (
              <Press testID="cardpay-terms" label={tr('الشروط والسياسات')} onPress={() => void Linking.openURL(termsUrl).catch(() => undefined)} style={styles.link}>
                <Txt v="caption" color={ui.c.muted} style={styles.underline}>
                  {tr('الشروط والسياسات')}
                </Txt>
              </Press>
            ) : null}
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
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.lg, paddingVertical: space.md },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.lg },
  total: { alignItems: 'center', gap: space.sm },
  amount: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  num: { fontFamily: fonts.num, fontSize: 34, lineHeight: 44 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  center: { textAlign: 'center' },
  link: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  strong: { fontFamily: fonts.bold },
});
