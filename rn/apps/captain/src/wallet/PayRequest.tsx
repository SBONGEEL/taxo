// **«شحن الرصيد» و«دفع الاشتراك» بطرق السوق** (`/wallet/pay`) — بمنطق `t2/PayRequestT2.tsx` وقطعِ `t2/PayDz.tsx` ونصوصِهما حرفاً.
//
// **غرضان بصفحةٍ واحدة**: شحنُ المحفظة، أو **اشتراكٌ** يصل من ورقة تأكيد الشراء بخطّته وثمنه — **والثمنُ لا يُكتب هنا** بل يصل من الخادم
// (`price_to_pay`)، وعند الاعتماد تُشحن المحفظةُ ثمّ يُشترى منها: فإن تعذّر الشراءُ بقي المالُ في المحفظة. **ولا رصيدَ يتغيّر قبل أن يعتمده
// موظّفٌ ماليّ** (أو يؤكّده الوسيطُ الآليّ) — والصفحةُ تقول ذلك ولا تَعِد بغيره. **ولا مبالغَ مقترحة** إلا ما ضبطه السوق. **ولا حسابَ مالٍ هنا.**
//
// طريقةٌ يدويّة: إلى أين تدفع (الرقمُ يُنسخ، ورمزُ QR)، ثمّ رقمُ التحويل والإيصالُ ⇐ «أرسل للمراجعة». وسيطٌ آليّ: صفحتُه في متصفّح الهاتف
// ثمّ «نتيجة الدفع». ودفعةٌ لم تكتمل تُكمَل بصفحتها نفسِها أو تُلغى — لا طلبٌ ثانٍ.
//
// **فروقٌ عن الحاليّ تُقال**: صفحةُ SofizPay تُفتح في المتصفّح لا في إطارٍ داخل التطبيق، ورسمةُ ظهر البطاقة مع تنبيه CVV2 لم تُرسم (النصُّ
// نفسُه مكتوب)؛ وتاريخُ التحويل (BaridiMob) يُكتب `YYYY-MM-DD` في حقلٍ لا في منتقي تاريخ؛ والإيصالُ من منتقي ملفّات النظام (`files.ts`).

import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { copyText, fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { cancelPaymentRequest, createPaymentRequest, listMyPaymentRequests, listPaymentMethods, openPaymentCheckout, paymentMethodQr, resumePaymentCheckout } from '@/api/endpoints';
import type { MyPaymentRequest, PayMethod, PaymentCheckout, PaymentRequestPurpose } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { currencyDecimals, formatAmount } from '@/lib/utils';

import { type PickedFile, RECEIPT_TYPES, asUpload, pickFile } from '../files';
import { bankCardOnPage, isAlgeria } from '../owner-texts';
import { Note, PaymentEmailNote, emailRequired } from './CardPay';
import { CARD_PAGE_MINUTES, goToCheckout } from './checkout';

/** ما تحمله الشاشةُ التي فتحتها */
export interface PayRequestHandoff {
  purpose?: PaymentRequestPurpose;
  planId?: string;
  planName?: string;
  amount?: string;
  /** **الطريقةُ مختارةً سلفاً** — «الدفع ببطاقة» في ورقة الاشتراك، و«حاول مرّةً أخرى» */
  methodId?: string;
}

const KIND_ICON: Record<PayMethod['kind'], LineName> = {
  cash: 'cash',
  bank_transfer: 'wallet',
  purchase_code: 'note',
  phone_number: 'phone',
};

/** **معرّفُ طريقة BaridiMob** — كما في الخادم */
const BARIDIMOB = 'baridimob';

function gatewayIsDown(caught: unknown): boolean {
  return caught instanceof ApiError && caught.code === 'payment_gateway_down';
}

/** **مرجعُ TAXO** — كما يشتقّه الخادم: `TX-` وأوّلُ ستّةٍ من المعرّف بلا شرطات */
function publicRef(requestId: string): string {
  return `TX-${requestId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

/** **معرّفُ الطلب من التطبيق** — منه مرجعُ TAXO قبل التحويل، وإرسالُه مرّتين طلبٌ واحد */
function newRequestId(): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

/** **تاريخُ اليوم محلّيّاً** (`YYYY-MM-DD`) — قيمةُ حقل التاريخ الافتراضيّة */
function todayIso(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** **RIP بريد الجزائر مجمَّعاً للقراءة** — ٣ · ٥ · ١٠ · ٢؛ ويُنسخ بلا مسافات */
function groupedRip(value: string): string {
  const only = value.replace(/\D/g, '');
  if (only.length !== 20) return value;
  return `${only.slice(0, 3)} ${only.slice(3, 8)} ${only.slice(8, 18)} ${only.slice(18)}`;
}

/** **الخاناتُ والنقطةُ وحدَها، وبخانات العملة** — «150» للجزائريّ بلا كسور */
function cleanAmount(raw: string, places: number): string {
  const kept = raw.replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = kept.split('.');
  if (places === 0) return whole;
  return rest.length ? `${whole}.${rest.join('').slice(0, places)}` : whole;
}

function isSofizPay(gatewayName: string | null | undefined): boolean {
  return (gatewayName ?? '').toLowerCase().includes('sofizpay');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('qr')));
    reader.onerror = () => reject(new Error('qr'));
    reader.readAsDataURL(blob);
  });
}

function Line({ label, value, shown, mono, copyLabel }: { label: string; value: string; shown?: string; mono?: boolean; copyLabel?: string }) {
  const ui = useUi();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <View style={styles.line}>
      <Txt v="caption" color={ui.c.muted}>
        {label}
      </Txt>
      <View style={styles.value}>
        <Txt v="label" color={ui.c.text} selectable style={[styles.grow, mono ? styles.mono : styles.strong]}>
          {mono ? `‪${shown ?? value}‬` : (shown ?? value)}
        </Txt>
        {copyLabel ? (
          <Press testID="pay-copy" label={copyLabel} onPress={() => setCopied(copyText(value))} style={[styles.copy, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name={copied ? 'check' : 'note'} size={18} color={copied ? ui.c.success : ui.c.text} />
          </Press>
        ) : null}
      </View>
    </View>
  );
}

interface Props {
  handoff: PayRequestHandoff | null;
  onBack: () => void;
  onWallet: () => void;
  /** «لديك بطاقة TAXO؟ أدخل رمزها» (`/wallet/card`) */
  onCard: () => void;
  onSupport: () => void;
}

export function PayRequest({ handoff, onBack, onWallet, onCard, onSupport }: Props) {
  const ui = useUi();
  const { profile } = useDriver();
  const country = useCountryConfig(profile?.user?.country_code);
  const algeria = isAlgeria(profile?.user?.country_code);
  const purpose: PaymentRequestPurpose = handoff?.purpose === 'subscription' && handoff.planId ? 'subscription' : 'wallet_topup';
  const planId = handoff?.planId;
  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  // **لافتةُ البدائل** — طريقةُ وسيطٍ أُخفيت مؤقّتاً تُسمّى، ويُدلّ الدافعُ على ما بقي
  const [paused, setPaused] = useState<string[]>([]);
  const [cardMethod, setCardMethod] = useState(false);
  // **دفعُ الجزائر**: معرّفُ الطلب من هنا فيُعرف مرجعُ TAXO قبل التحويل، وتاريخُه، و«الوسيطُ متوقّف»
  const [clientId, setClientId] = useState(newRequestId);
  // **ضغطتان في اللحظة نفسِها نداءٌ واحد** — `busy` حالةٌ تُرسم بعد الضغطة، والثانيةُ قد تسبق رسمَها؛ فالحارسُ مرجعٌ لا حالة
  const sending = useRef(false);
  const [transferDate, setTransferDate] = useState(todayIso);
  const [down, setDown] = useState(false);
  // **البريدُ شرطُ الوسيط وحسابي بلا بريد** — حقلُه يظهر مرّةً ثمّ يتابع الدفع
  const [needEmail, setNeedEmail] = useState(false);
  const [methodId, setMethodId] = useState(handoff?.methodId ?? '');
  const [amount, setAmount] = useState(handoff?.amount ?? '');
  const [reference, setReference] = useState('');
  const [receipt, setReceipt] = useState<PickedFile | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // **الرسمُ قبل الدفع**: حين يحمله الدافع تُعرض الأرقامُ الثلاثة هنا قبل الانتقال إلى صفحة الوسيط
  const [quote, setQuote] = useState<PaymentCheckout | null>(null);
  // **دفعةُ بطاقةٍ لم تكتمل لهذا الغرض** — تُكمل بالصفحة نفسِها أو تُلغى، لا صفحةٌ ثانيةٌ وطلبٌ ثانٍ
  const [open, setOpen] = useState<MyPaymentRequest | null>(null);

  const currency = country?.currency;
  const label = currency ? CURRENCY_LABEL[currency] : '';
  const unit = roundingUnit(country);
  const unitError = purpose === 'subscription' ? null : notMultipleMessage(amount, unit, label);

  useEffect(() => {
    listPaymentMethods(purpose)
      .then((body) => {
        // **بطاقةُ TAXO تُدخل برمزها في صفحتها** (`/wallet/card`) — بابٌ فوق الطرق لا طريقةٌ تُراجَع
        setCardMethod(body.methods.some((row) => row.kind === 'purchase_code'));
        const reviewed = body.methods.filter((row) => row.kind !== 'purchase_code');
        setMethods(reviewed);
        setChoices(body.topup_choices ?? []);
        setPaused(body.paused ?? []);
        setMethodId((current) => current || reviewed[0]?.id || '');
      })
      .catch((caught: unknown) => {
        setMethods([]);
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة طرق الدفع'));
      });
    listMyPaymentRequests(10)
      .then((mine) => setOpen(mine.find((row) => row.status === 'pending' && row.gateway === true && row.purpose === purpose && (purpose !== 'subscription' || row.plan_id === planId)) ?? null))
      .catch(() => undefined);
  }, [purpose, planId]);

  async function continueOpen() {
    if (!open || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await goToCheckout(open.id, (await resumePaymentCheckout(open.id)).checkout_url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع — أعد المحاولة'));
      setOpen(null);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function cancelOpen() {
    if (!open) return;
    await cancelPaymentRequest(open.id).catch(() => undefined);
    setOpen(null);
  }

  const method = methods?.find((row) => row.id === methodId) ?? null;
  // **الشحنُ عند الوسيط خياراتٌ ثابتةٌ إن ضبطها السوق** — والاشتراكُ ثمنُه من الخادم أصلاً
  const fixed = purpose === 'wallet_topup' && method?.gateway === true && choices.length > 0;
  const qrOf = method?.has_qr ? method.id : null;

  useEffect(() => {
    setQrUrl(null);
    if (!qrOf) return undefined;
    let cancelled = false;
    paymentMethodQr(qrOf)
      .then(blobToDataUrl)
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [qrOf]);

  const needsReceipt = method?.requires_receipt === true;
  const isBaridi = method?.code === BARIDIMOB;
  const baridi = methods?.find((row) => row.code === BARIDIMOB) ?? null;
  const limits =
    method?.min_amount && method.max_amount
      ? tr('المبلغ بين {0} و{1}.', { 0: `${formatAmount(method.min_amount, currency)} ${label}`, 1: `${formatAmount(method.max_amount, currency)} ${label}` })
      : null;
  const ready = method !== null && Number(amount) > 0 && unitError === null && (!needsReceipt || (receipt !== null && reference.trim().length >= 3)) && (!isBaridi || transferDate !== '');

  async function attach() {
    try {
      const picked = await pickFile(RECEIPT_TYPES);
      if (picked) setReceipt(picked);
    } catch {
      // منتقي النظام لم يُفتح — يبقى الحقلُ كما هو
    }
  }

  async function submit() {
    if (!method || sending.current) return;
    sending.current = true;
    if (method.gateway) {
      // **الوسيطُ الآليّ** — صفحتُه ثمّ العودةُ تسأل عن الحال
      setBusy(true);
      setError(null);
      try {
        const opened = await openPaymentCheckout({ methodId: method.id, purpose, amount, planId: purpose === 'subscription' ? planId : undefined });
        if (opened.fee_amount) {
          setQuote(opened);
          return;
        }
        await goToCheckout(opened.request.id, opened.checkout_url);
      } catch (caught) {
        // **الوسيطُ متوقّف** — رسالتُه و«أعد المحاولة» والبديلُ، لا نصُّ خطأ
        if (gatewayIsDown(caught)) setDown(true);
        else if (emailRequired(caught)) setNeedEmail(true);
        else setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع — أعد المحاولة'));
      } finally {
        sending.current = false;
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      await createPaymentRequest(
        {
          methodId: method.id,
          purpose,
          amount,
          reference: reference.trim() || undefined,
          planId: purpose === 'subscription' ? planId : undefined,
          wallet: 'driver',
          receipt: receipt ? asUpload(receipt) : null,
          transferDate: isBaridi ? transferDate : undefined,
          // **المعرّفُ يُرسل دائماً** (أمرُ المالك ٢٥/١٢ «لا يُسجَّل الشحنُ مرّتين») — الخادمُ يعيد الطلبَ نفسَه لمعرّفٍ أُرسل قبلاً،
          // فإعادةُ الإرسال بعد انقطاعٍ (وصل الطلبُ وضاع جوابُه) لا تصنع طلباً ثانياً. الأصلُ يرسله لـBaridiMob وحدَه.
          clientId,
        },
        { onProgress: setProgress },
      );
      setDone(true);
      // طلبٌ اكتمل ⇒ معرّفٌ جديدٌ لما بعده، فلا يُعاد الأوّلُ لطلبٍ آخر من الصفحة نفسِها
      setClientId(newRequestId());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال الطلب — أعد المحاولة'));
    } finally {
      sending.current = false;
      setBusy(false);
      setProgress(null);
    }
  }

  const title = purpose === 'subscription' ? tr('دفع الاشتراك') : tr('شحن الرصيد');
  const gatewayName = method?.gateway_name ?? 'Chargily';
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const hint = (text: string, testID?: string) => (
    <Txt v="caption" color={ui.c.muted} testID={testID}>
      {text}
    </Txt>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-pay-request">
      <OrangeHeader testID="pay-header">
        <View style={styles.head}>
          <IconButton testID="pay-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="pay-title">
            {title}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {done ? (
          <View style={[card, styles.center]} testID="pay-sent">
            <View style={[styles.badge, { backgroundColor: ui.c.warningSoft }]}>
              <LineIcon name="history" size={30} color={ui.c.warning} />
            </View>
            <Txt v="title" color={ui.c.text} style={styles.centerText}>
              {tr('أرسلنا طلبك')}
            </Txt>
            <Txt v="label" color={ui.c.muted} style={styles.centerText}>
              {purpose === 'subscription'
                ? tr('يراجعه فريقُ المالية، وعند اعتماده تُشحن محفظتُك ويُفعَّل {0} منها.', { 0: handoff?.planName ?? tr('اشتراكك') })
                : tr('يراجعه فريقُ المالية ويُضاف {0} {1} إلى رصيدك بعد اعتماده.', { 0: formatAmount(amount, currency), 1: label })}
            </Txt>
            <Button testID="pay-sent-wallet" label={tr('إلى المحفظة')} kind="primary" size="lg" onPress={onWallet} style={styles.stretch} />
          </View>
        ) : methods === null ? (
          <View style={styles.stack} testID="pay-loading">
            <Skeleton height={64} round={radius.field} />
            <Skeleton height={64} round={radius.field} />
            <Skeleton height={180} round={radius.card} />
          </View>
        ) : methods.length === 0 ? (
          <Note danger text={error ?? tr('لا طريقةَ دفعٍ متاحةٌ في بلدك الآن.')} testID="pay-none" />
        ) : (
          <>
            {open && open.phase === 'processing' ? (
              <View style={card} accessibilityLabel={tr('وصل دفعُك ويُعالَج')} testID="pay-open-processing">
                <Line label={tr('وصل دفعُك ويُعالَج')} value={`${formatAmount(open.amount, open.currency)} ${CURRENCY_LABEL[open.currency]}`} />
                {hint(tr('يُضاف تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا الغرض.'))}
              </View>
            ) : open ? (
              <View style={card} accessibilityLabel={tr('دفعةٌ لم تكتمل')} testID="pay-open">
                <Line label={tr('دفعةٌ لم تكتمل')} value={`${formatAmount(open.amount, open.currency)} ${CURRENCY_LABEL[open.currency]}`} />
                {hint(tr('بدأتَها ولم تُكملها — أكملها في الصفحة نفسِها أو ألغِها.'))}
                <Button testID="pay-open-continue" label={busy ? tr('يُفتح…') : tr('أكمل الدفع')} kind="primary" busy={busy} disabled={busy} onPress={() => void continueOpen()} />
                <Button testID="pay-open-cancel" label={tr('ألغِها')} kind="ghost" size="md" disabled={busy} onPress={() => void cancelOpen()} />
              </View>
            ) : null}

            {purpose === 'subscription' ? (
              <View style={[card, styles.center]} testID="pay-plan">
                <Txt v="label" color={ui.c.muted}>
                  {handoff?.planName ?? tr('الاشتراك')}
                </Txt>
                <View style={styles.amount}>
                  <Txt style={[styles.num, { color: ui.c.text }]}>{formatAmount(amount, currency)}</Txt>
                  <Txt v="label" color={ui.c.muted}>
                    {label}
                  </Txt>
                </View>
                {hint(method?.gateway ? tr('يُفعَّل اشتراكُك فورَ أن يؤكّد {0} الدفع.', { 0: gatewayName }) : tr('تُشحن محفظتُك بالمبلغ عند الاعتماد ثمّ يُشترى الاشتراكُ منها.'))}
              </View>
            ) : null}

            {cardMethod && purpose === 'wallet_topup' ? (
              <Press testID="pay-door-card" label={tr('لديك بطاقة TAXO؟ أدخل رمزها')} onPress={onCard} style={[styles.door, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
                <LineIcon name="note" size={20} color={ui.c.accentText} />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {tr('لديك بطاقة TAXO؟ أدخل رمزها')}
                </Txt>
                <LineIcon name="forward" size={18} color={ui.c.muted} />
              </Press>
            ) : null}

            <Txt v="heading" color={ui.c.text}>
              {tr('طريقة الدفع')}
            </Txt>
            {paused.length > 0 ? hint(tr('{0} متوقّفٌ مؤقّتاً — ادفع بإحدى الطرق أدناه.', { 0: paused.join('، ') }), 'pay-paused') : null}
            <View style={styles.stack} accessibilityLabel={tr('طريقة الدفع')}>
              {methods.map((row, index) => {
                const on = row.id === methodId;
                return (
                  <Press
                    key={row.id}
                    testID={`pay-method-${index}`}
                    label={row.name}
                    selected={on}
                    onPress={() => {
                      setMethodId(row.id);
                      setReceipt(null);
                      if (purpose === 'wallet_topup' && row.gateway && choices.length > 0 && !choices.includes(amount)) setAmount('');
                    }}
                    style={[styles.method, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                  >
                    <LineIcon name={row.gateway ? 'card' : KIND_ICON[row.kind]} size={22} color={ui.c.accentText} />
                    <View style={styles.grow}>
                      <Txt v="label" color={ui.c.text} style={styles.strong}>
                        {row.name}
                      </Txt>
                      <Txt v="caption" color={ui.c.muted}>
                        {row.gateway
                          ? !algeria
                            ? // **«الذهبية أو CIB» للجزائر وحدَها** (قرارُ المالك ٢٥/١٢) — ولغيرها «بطاقة بنكية»
                              bankCardOnPage(row.gateway_name ?? row.name, purpose === 'subscription')
                            : purpose === 'subscription'
                              ? tr('بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُفعَّل فورَ تأكيده', { 0: row.gateway_name ?? 'Chargily' })
                              : tr('بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده', { 0: row.gateway_name ?? 'Chargily' })
                          : row.code === BARIDIMOB
                            ? tr('تحويلٌ من تطبيق BaridiMob أو حساب CCP ثمّ ترفع إيصالَه — ليس دفعاً بالبطاقة')
                            : row.requires_receipt
                              ? tr('حوّل ثمّ أرفق الإيصال — يُضاف بعد المراجعة')
                              : tr('ادفع ثمّ يُضاف بعد المراجعة')}
                      </Txt>
                    </View>
                    <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.line }]}>{on ? <View style={[styles.dot, { backgroundColor: ui.c.accent }]} /> : null}</View>
                  </Press>
                );
              })}
            </View>

            {method && isBaridi ? (
              <View style={card} accessibilityLabel={tr('إلى أين تحوّل')} testID="pay-baridi">
                {method.account_number ? <Line label={tr('رقم RIP')} value={method.account_number} shown={groupedRip(method.account_number)} mono copyLabel={tr('نسخ {0}', { 0: tr('رقم RIP') })} /> : null}
                {method.account_holder ? <Line label={tr('باسم')} value={method.account_holder} copyLabel={tr('نسخ {0}', { 0: tr('باسم') })} /> : null}
                {method.account_holder_latin ? (
                  <Line label={tr('الاسم كما في BaridiMob')} value={method.account_holder_latin} mono copyLabel={tr('نسخ {0}', { 0: tr('الاسم كما في BaridiMob') })} />
                ) : null}
                <Line label={tr('مرجع TAXO')} value={publicRef(clientId)} mono copyLabel={tr('نسخ {0}', { 0: tr('مرجع TAXO') })} />
                {limits ? hint(limits) : null}
                {[
                  tr('افتح BaridiMob واختر «تحويل».'),
                  tr('أدخل رقم RIP أعلاه، وتأكّد أن الاسم الذي يظهر يطابق الاسم أعلاه.'),
                  tr('حوّل المبلغ نفسَه، واكتب مرجع TAXO في خانة الملاحظة إن وُجدت.'),
                  tr('صوّر الإيصال، ثمّ اكتب رقم التحويل وتاريخه أدناه وأرفق الصورة.'),
                ].map((step, index) => (
                  <View key={step} style={styles.step}>
                    <Txt v="label" color={ui.c.accentText} style={styles.strong}>
                      {String(index + 1)}
                    </Txt>
                    <Txt v="label" color={ui.c.text} style={styles.grow}>
                      {step}
                    </Txt>
                  </View>
                ))}
                {hint(tr('يُضاف المبلغ بعد أن يراجع فريقُ TAXO وصولَ التحويل — وتجد حالَه في المحفظة.'))}
              </View>
            ) : method && !method.gateway ? (
              <View style={card} accessibilityLabel={tr('إلى أين تدفع')} testID="pay-dest">
                {method.account_number ? (
                  <Line
                    label={method.code === 'cliq' ? tr('معرّف كليك') : method.kind === 'phone_number' ? tr('رقم الهاتف') : tr('رقم الحساب')}
                    value={method.account_number}
                    mono
                    copyLabel={tr('نسخ الرقم')}
                  />
                ) : null}
                {method.account_holder ? <Line label={method.code === 'cliq' ? tr('اسم المستلم') : tr('باسم')} value={method.account_holder} /> : null}
                {method.bank_name ? <Line label={tr('البنك')} value={method.bank_name} /> : null}
                {method.instructions ? (
                  <Txt v="label" color={ui.c.text}>
                    {method.instructions}
                  </Txt>
                ) : null}
                {qrUrl ? <Image source={{ uri: qrUrl }} resizeMode="contain" style={styles.qr} accessibilityLabel={tr('رمز QR لـ{0}', { 0: method.name })} testID="pay-qr" /> : null}
              </View>
            ) : null}

            {fixed ? (
              <View style={styles.gap} accessibilityLabel={tr('اختر مبلغ الشحن')}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('اختر مبلغ الشحن')}
                </Txt>
                <View style={styles.tiles}>
                  {choices.map((choice) => {
                    const on = amount === choice;
                    return (
                      <Press
                        key={choice}
                        testID={`pay-choice-${choice}`}
                        label={`${formatAmount(choice, currency)} ${label}`}
                        selected={on}
                        onPress={() => setAmount(choice)}
                        style={[styles.tile, { backgroundColor: on ? ui.c.accent : ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                      >
                        <Txt style={[styles.tileNum, { color: on ? ui.c.onAccent : ui.c.text }]}>{formatAmount(choice, currency)}</Txt>
                        <Txt v="caption" color={on ? ui.c.onAccent : ui.c.muted}>
                          {label}
                        </Txt>
                      </Press>
                    );
                  })}
                </View>
              </View>
            ) : purpose === 'wallet_topup' ? (
              <Field
                testID="pay-amount"
                label={`${tr('المبلغ (')}${label})`}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={(text) => setAmount(cleanAmount(text, currencyDecimals(currency)))}
                error={unitError ?? undefined}
                hint={unitError === null && unit !== null ? (unitHint(unit, label) ?? undefined) : undefined}
              />
            ) : null}

            {needsReceipt ? (
              <View style={styles.stack}>
                <Field testID="pay-reference" label={tr('رقم التحويل')} hint={tr('كما يظهر في الإيصال')} autoCapitalize="none" autoCorrect={false} value={reference} onChangeText={setReference} />
                {isBaridi ? (
                  <Field testID="pay-date" label={tr('تاريخ التحويل')} keyboardType="numbers-and-punctuation" autoCorrect={false} maxLength={10} value={transferDate} onChangeText={setTransferDate} placeholder={new Date().toISOString().slice(0, 10)} />
                ) : null}
                <Press
                  testID="pay-receipt"
                  label={receipt ? tr('الإيصال مرفق') : tr('صورة الإيصال')}
                  onPress={() => void attach()}
                  style={[styles.file, { backgroundColor: ui.c.surface, borderColor: receipt ? ui.c.success : ui.c.line }]}
                >
                  <LineIcon name={receipt ? 'check' : 'plus'} size={22} color={receipt ? ui.c.success : ui.c.accentText} />
                  <View style={styles.grow}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {receipt ? tr('الإيصال مرفق') : tr('صورة الإيصال')}
                    </Txt>
                    <Txt v="caption" color={ui.c.muted} numberOfLines={1} testID="pay-receipt-name">
                      {receipt ? receipt.name : tr('صورةٌ أو PDF — إجباريّة')}
                    </Txt>
                  </View>
                </Press>
              </View>
            ) : null}

            {method?.test_mode ? <Note text={tr('وضعُ التجربة — مالٌ تجريبيٌّ لا يغادر المنصّة، ولا يُؤخذ من بطاقتك شيء.')} testID="pay-testmode" /> : null}
            {error ? <Note danger text={error} testID="pay-error" /> : null}
            {needEmail ? (
              <PaymentEmailNote
                onSaved={() => {
                  setNeedEmail(false);
                  void submit();
                }}
              />
            ) : null}

            {method?.gateway && (down || method.down) ? (
              <View style={[styles.card, { backgroundColor: ui.c.dangerSoft, borderColor: ui.c.danger }]} accessibilityRole="alert" testID="pay-down">
                <View style={styles.rowTop}>
                  <LineIcon name="alert" size={18} color={ui.c.danger} />
                  <Txt v="label" color={ui.c.danger} style={styles.grow}>
                    {tr('الدفعُ الإلكترونيُّ متوقّفٌ مؤقّتاً لدى مزوّد الدفع. حاول مجدّداً بعد دقائق.')}
                  </Txt>
                </View>
                <Button
                  testID="pay-down-retry"
                  label={tr('أعد المحاولة')}
                  kind="soft"
                  size="md"
                  disabled={busy}
                  onPress={() => {
                    setDown(false);
                    void submit();
                  }}
                />
                {baridi ? (
                  <Button
                    testID="pay-down-baridi"
                    label={tr('ادفع بتحويل BaridiMob')}
                    kind="soft"
                    size="md"
                    disabled={busy}
                    onPress={() => {
                      setDown(false);
                      setMethodId(baridi.id);
                      setReceipt(null);
                    }}
                  />
                ) : null}
              </View>
            ) : null}

            {progress !== null && progress < 100 ? hint(`${tr('يُرفع الإيصال…')} ‪${progress}%‬`, 'pay-progress') : null}
            {method?.gateway && method.shares_payer ? hint(tr('يصل {0} اسمُك ورقمُ هاتفك (وبريدُك إن كان في حسابك) فلا تكتبها في صفحته.', { 0: gatewayName })) : null}

            {/* **CVV2 لا PIN** — قبل أن يُرسَل إلى SofizPay */}
            {isSofizPay(method?.gateway_name) ? (
              <View style={card} accessibilityLabel={tr('قبل أن تدفع')} testID="pay-cvv">
                <View style={styles.rowTop}>
                  <LineIcon name="card" size={20} color={ui.c.accentText} />
                  <View style={styles.grow}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('ستُطلب منك 3 أرقام من خلف بطاقتك (CVV2)، لا رمز PIN')}
                    </Txt>
                    {hint(tr('رمز PIN تستعمله في الصرّاف فقط — ولا تكتبه في صفحة الدفع.'))}
                  </View>
                </View>
              </View>
            ) : null}

            {quote ? (
              <View style={card} accessibilityLabel={tr('رسوم الدفع')} testID="pay-quote">
                <Line label={tr('يُضاف إلى محفظتك')} value={`${formatAmount(quote.request.amount, currency)} ${label}`} />
                <Line label={tr('رسوم الدفع بالبطاقة')} value={`${formatAmount(quote.fee_amount ?? '0', currency)} ${label}`} />
                <Line label={tr('تدفع')} value={`${formatAmount(quote.total_amount ?? quote.request.amount, currency)} ${label}`} />
                <Button
                  testID="pay-quote-go"
                  label={tr('ادفع {0} عبر {1}', { 0: `${formatAmount(quote.total_amount ?? quote.request.amount, currency)} ${label}`, 1: gatewayName })}
                  kind="primary"
                  size="lg"
                  onPress={() => void goToCheckout(quote.request.id, quote.checkout_url).catch(() => setError(tr('تعذّر فتح صفحة الدفع — أعد المحاولة')))}
                />
                <Button
                  testID="pay-quote-back"
                  label={tr('رجوع')}
                  kind="ghost"
                  size="md"
                  onPress={() => {
                    void cancelPaymentRequest(quote.request.id).catch(() => undefined);
                    setQuote(null);
                  }}
                />
              </View>
            ) : (
              <Button
                testID="pay-go"
                label={busy ? tr('يُرسل…') : method?.gateway ? tr('ادفع عبر {0}', { 0: gatewayName }) : tr('أرسل للمراجعة')}
                kind="primary"
                size="lg"
                busy={busy}
                disabled={busy || !ready}
                onPress={() => void submit()}
              />
            )}

            {/* **مهلةُ صفحة البطاقة تُقال قبل الضغط** — تنتهي نحو خمسِ دقائقَ من فتح الدفعة */}
            {method?.gateway && !quote ? hint(tr('صفحة البطاقة صالحةٌ نحو {0} دقائق — جهّز بطاقتك وهاتفك (لرمز الرسائل) قبل أن تضغط.', { 0: String(CARD_PAGE_MINUTES) })) : null}

            {/* **سطرُ الدعم** — ولا قناةَ دعمٍ هنا غيرُ «أرسل ملاحظة» */}
            <View style={[styles.support, { backgroundColor: ui.c.sunken }]} testID="pay-support">
              <Txt v="caption" color={ui.c.muted} style={styles.grow}>
                {tr('إن خُصم المبلغ من بطاقتك ولم تظهر الدفعة، تواصل مع الدعم.')}
              </Txt>
              <Button testID="pay-support-go" label={tr('الدعم')} kind="ghost" size="sm" icon="help" onPress={onSupport} />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  stretch: { alignSelf: 'stretch' },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.lg },
  gap: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.lg },
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  door: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl },
  method: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xl, paddingVertical: space.md },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { gap: 2 },
  value: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  copy: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mono: { fontFamily: fonts.num, fontSize: 16 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  qr: { width: 220, height: 220, alignSelf: 'center' },
  amount: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  num: { fontFamily: fonts.num, fontSize: 34, lineHeight: 44 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { minWidth: 96, flexGrow: 1, alignItems: 'center', borderRadius: radius.field, borderWidth: 1.5, paddingVertical: space.lg, paddingHorizontal: space.md },
  tileNum: { fontFamily: fonts.num, fontSize: 18 },
  file: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1.5, borderStyle: 'dashed', paddingHorizontal: space.xl, paddingVertical: space.md },
  support: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, padding: space.lg },
  strong: { fontFamily: fonts.bold },
});
