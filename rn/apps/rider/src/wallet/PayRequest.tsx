// **«شحن الرصيد» بطرق السوق** (`/wallet/pay`) — بمنطق `t2/PayRequestT2.tsx` وقطعِ `t2/PayDz.tsx` في تطبيق الراكب الحاليّ ونصوصِهما حرفاً.
//
// **ثلاثُ خطواتٍ في صفحةٍ واحدة**: الطريقةُ وتفاصيلُها (إلى من تحوّل: الرقمُ بزرِّ نسخ، والاسمُ، والبنك، والتعليمات، ورمزُ QR إن رُفع)،
// ثمّ المبلغ، ثمّ رقمُ التحويل وصورةُ الإيصال — إجباريّان في التحويلات (والخادمُ يرفض من دونهما). **ولا رصيدَ يتغيّر قبل أن يعتمده
// موظّفٌ ماليّ** (أو يؤكّده الوسيطُ الآليّ) — والصفحةُ تقول ذلك ولا تَعِد بغيره. **ولا مبالغَ مقترحة** إلا ما ضبطه السوق. **ولا حسابَ مالٍ هنا.**
//
// وسيطٌ آليّ: صفحتُه في متصفّح الهاتف ثمّ «نتيجة الدفع». ودفعةٌ لم تكتمل تُكمَل بصفحتها نفسِها أو تُلغى — لا طلبٌ ثانٍ.
//
// **فروقٌ عن الحاليّ تُقال**: صفحةُ المزوّد تُفتح في متصفّح الهاتف لا في إطارٍ داخل التطبيق، ورسمةُ ظهر البطاقة مع تنبيه CVV2 لم تُرسم (النصُّ
// نفسُه مكتوب)؛ وتاريخُ التحويل (BaridiMob) يُكتب `YYYY-MM-DD` في حقلٍ لا في منتقي تاريخ؛ والإيصالُ من منتقي ملفّات النظام (`files.ts`)؛
// و«الذهبية أو CIB» تُقال للجزائر وحدَها (قرارُ المالك ٢٥/١٢) ولغيرها «بطاقة بنكية»؛ ومعرّفُ الطلب يُرسل مع كلِّ طلبٍ يدويّ (الأصلُ
// يرسله لـBaridiMob وحدَه) فلا يُسجَّل الشحنُ مرّتين إن أُعيد الإرسالُ بعد انقطاع.

import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { cancelPaymentRequest, createPaymentRequest, listMyPaymentRequests, listPaymentMethods, openPaymentCheckout, paymentMethodQr, resumePaymentCheckout } from '@/api/endpoints';
import type { MyPaymentRequest, PayMethod, PaymentCheckout } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { currencyDecimals, currencyLabel, formatMoney } from '@/lib/utils';

import { type PickedFile, RECEIPT_TYPES, asUpload, pickFile } from '../files';
import { bankCardOnPage, isAlgeria } from '../owner-texts';
import { CARD_PAGE_MINUTES, goToCheckout } from './checkout';
import { Line, Note, PaymentEmailNote, SupportLine, emailRequired, gatewayIsDown } from './payParts';
import { cleanAmount } from './TopupSheet';

/** ما تحمله الشاشةُ التي فتحتها */
export interface PayRequestHandoff {
  amount?: string;
  /** **الطريقةُ مختارةً سلفاً** — صفُّها في ورقة الشحن، و«حاول مرّةً أخرى» */
  methodId?: string;
  /** يختار الطريقةَ بمعرّفها حين لا يعرف المستدعي صفَّها (كليك الأردن) */
  methodCode?: string;
  /** باقةٌ تُشترى من المحفظة حين تُعتمد الدفعة — والمبلغُ ثمنُها كما حسبه الخادم */
  packagePlanId?: string;
  packageLabel?: string;
}

/** **كليك الأردن** — معرّفُ الطريقة كما يكتبه الخادم؛ المعرّفُ والاسمُ من اللوحة لا من هنا */
const CLIQ_CODE = 'cliq';
/** **معرّفُ طريقة BaridiMob** — كما في الخادم */
const BARIDIMOB = 'baridimob';

const KIND_ICON: Record<PayMethod['kind'], LineName> = {
  cash: 'cash',
  bank_transfer: 'wallet',
  purchase_code: 'note',
  phone_number: 'phone',
};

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

interface Props {
  handoff: PayRequestHandoff | null;
  onBack: () => void;
  onWallet: () => void;
  onSupport: () => void;
}

export function PayRequest({ handoff, onBack, onWallet, onSupport }: Props) {
  const ui = useUi();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const algeria = isAlgeria(user?.country_code);
  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  // **لافتةُ البدائل** — طريقةُ وسيطٍ أُخفيت مؤقّتاً تُسمّى، ويُدلّ الدافعُ على ما بقي
  const [paused, setPaused] = useState<string[]>([]);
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
  // **دفعةُ بطاقةٍ لم تكتمل** — تُكمل بالصفحة نفسِها أو تُلغى، لا صفحةٌ ثانيةٌ وطلبٌ ثانٍ
  const [open, setOpen] = useState<MyPaymentRequest | null>(null);
  // معرّفُ الطلب من هنا فيُعرف مرجعُ TAXO قبل التحويل، وتاريخُه، و«الوسيطُ متوقّف»
  const [clientId, setClientId] = useState(newRequestId);
  // **ضغطتان في اللحظة نفسِها نداءٌ واحد** — `busy` حالةٌ تُرسم بعد الضغطة، والثانيةُ قد تسبق رسمَها؛ فالحارسُ مرجعٌ لا حالة
  const sending = useRef(false);
  const [transferDate, setTransferDate] = useState(todayIso);
  const [down, setDown] = useState(false);
  // **البريدُ شرطُ الوسيط وحسابي بلا بريد** — حقلُه يظهر مرّةً ثمّ يتابع الدفع
  const [needEmail, setNeedEmail] = useState(false);

  const currency = country?.currency;
  const unit = roundingUnit(country);
  const unitError = notMultipleMessage(amount, unit, currency);
  const methodCode = handoff?.methodCode;

  useEffect(() => {
    listPaymentMethods('wallet_topup')
      .then((body) => {
        // **بطاقةُ TAXO تُدخل برمزها في صفحتها** (`/wallet/card`) — لا طلبَ يُراجَع
        const reviewed = body.methods.filter((row) => row.kind !== 'purchase_code');
        setMethods(reviewed);
        setChoices(body.topup_choices ?? []);
        setPaused(body.paused ?? []);
        setMethodId((current) => current || (methodCode ? body.methods.find((row) => row.code === methodCode)?.id : undefined) || reviewed[0]?.id || '');
      })
      .catch((caught: unknown) => {
        setMethods([]);
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة طرق الدفع'));
      });
    listMyPaymentRequests(10)
      .then((mine) => setOpen(mine.find((row) => row.status === 'pending' && row.gateway === true && row.purpose === 'wallet_topup') ?? null))
      .catch(() => undefined);
  }, [methodCode]);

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
  // **الشحنُ عند الوسيط خياراتٌ ثابتةٌ إن ضبطها السوق** — فلا يُكتب مبلغ، ويُختار واحدٌ منها؛ والخادمُ يردّ غيرَها.
  // **وباقاتُ العملات الرقميّة** مبالغُ ثابتةٌ من العقد لطريقتها وحدَها
  const packs = method?.crypto ? (method.packages ?? []) : choices;
  const fixed = method?.gateway === true && packs.length > 0;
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
  const limits = method?.min_amount && method.max_amount ? tr('المبلغ بين {0} و{1}.', { 0: formatMoney(method.min_amount, currency), 1: formatMoney(method.max_amount, currency) }) : null;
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
      // **الوسيطُ الآليّ** — صفحتُه ثمّ العودةُ تسأل عن الحال؛ ولا وعدَ قبل أن يقول الوسيط
      setBusy(true);
      setError(null);
      try {
        const opened = await openPaymentCheckout({ methodId: method.id, purpose: 'wallet_topup', amount });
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
          purpose: 'wallet_topup',
          amount,
          reference: reference.trim() || undefined,
          wallet: 'rider',
          receipt: receipt ? asUpload(receipt) : null,
          transferDate: isBaridi ? transferDate : undefined,
          // **المعرّفُ يُرسل دائماً** (أمرُ المالك ٢٥/١٢ «لا يُسجَّل الشحنُ مرّتين») — الخادمُ يعيد الطلبَ نفسَه لمعرّفٍ أُرسل قبلاً،
          // فإعادةُ الإرسال بعد انقطاعٍ (وصل الطلبُ وضاع جوابُه) لا تصنع طلباً ثانياً. الأصلُ يرسله لـBaridiMob وحدَه.
          clientId,
          packagePlanId: method.code === CLIQ_CODE ? handoff?.packagePlanId : undefined,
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

  const gatewayName = method?.gateway_name ?? 'Chargily';
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const hint = (text: string, testID?: string) => (
    <Txt v="caption" color={ui.c.muted} testID={testID}>
      {text}
    </Txt>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-pay-request">
      <OrangeHeader testID="pay-header">
        <View style={styles.head}>
          <IconButton testID="pay-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="pay-title">
            {tr('شحن الرصيد')}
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
            <Txt v="label" color={ui.c.muted} style={styles.centerText} testID="pay-sent-text">
              {`${tr('يراجعه فريقُ المالية ويُضاف')} ${formatMoney(amount, currency)} ${tr('إلى رصيدك بعد اعتماده. ستجد حالَه في المحفظة.')}`}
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
                <Line label={tr('وصل دفعُك ويُعالَج')} value={formatMoney(open.amount, open.currency)} />
                {hint(tr('يُضاف إلى رصيدك تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا المبلغ.'))}
              </View>
            ) : open ? (
              <View style={card} accessibilityLabel={tr('دفعةٌ لم تكتمل')} testID="pay-open">
                <Line label={tr('دفعةٌ لم تكتمل')} value={formatMoney(open.amount, open.currency)} />
                {hint(tr('بدأتَها ولم تُكملها — أكملها في الصفحة نفسِها أو ألغِها.'))}
                <Button testID="pay-open-continue" label={tr('أكمل الدفع')} kind="primary" busy={busy} disabled={busy} onPress={() => void continueOpen()} />
                <Button testID="pay-open-cancel" label={tr('ألغِها')} kind="ghost" size="md" disabled={busy} onPress={() => void cancelOpen()} />
              </View>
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
                      const rowPacks = row.crypto ? (row.packages ?? []) : choices;
                      if (row.gateway && rowPacks.length > 0 && !rowPacks.includes(amount)) setAmount('');
                    }}
                    style={[styles.method, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                  >
                    <LineIcon name={row.crypto ? 'wallet' : row.gateway ? 'card' : KIND_ICON[row.kind]} size={22} color={ui.c.accentText} />
                    <View style={styles.grow}>
                      <Txt v="label" color={ui.c.text} style={styles.strong}>
                        {row.name}
                      </Txt>
                      <Txt v="caption" color={ui.c.muted} testID={`pay-method-${index}-hint`}>
                        {row.crypto
                          ? tr('من محفظتك الرقميّة (USDC وغيرها) على صفحة {0} — يُضاف فورَ تأكيده', { 0: row.gateway_name ?? 'MoonPay Commerce' })
                          : row.gateway
                            ? algeria
                              ? tr('بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده', { 0: row.gateway_name ?? 'Chargily' })
                              : // **«الذهبية أو CIB» للجزائر وحدَها** (قرارُ المالك ٢٥/١٢) — ولغيرها «بطاقة بنكية»
                                bankCardOnPage(row.gateway_name ?? row.name)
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
                {method.code === CLIQ_CODE && handoff?.packagePlanId && handoff.packageLabel
                  ? hint(tr('تُفعَّل {0} تلقائيّاً حين تُعتمد الدفعة — وما زاد على ثمنها يبقى في محفظتك.', { 0: handoff.packageLabel }), 'pay-package')
                  : null}
                {method.account_number ? (
                  <Line
                    label={method.code === CLIQ_CODE ? tr('معرّف كليك') : method.kind === 'phone_number' ? tr('رقم الهاتف') : tr('رقم الحساب')}
                    value={method.account_number}
                    mono
                    copyLabel={tr('نسخ الرقم')}
                  />
                ) : null}
                {method.account_holder ? <Line label={method.code === CLIQ_CODE ? tr('اسم المستلم') : tr('باسم')} value={method.account_holder} /> : null}
                {method.bank_name ? <Line label={tr('البنك')} value={method.bank_name} /> : null}
                {method.instructions ? (
                  <Txt v="label" color={ui.c.text} testID="pay-instructions">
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
                  {packs.map((choice) => {
                    const on = amount === choice;
                    return (
                      <Press
                        key={choice}
                        testID={`pay-choice-${choice}`}
                        label={formatMoney(choice, currency)}
                        selected={on}
                        onPress={() => setAmount(choice)}
                        style={[styles.tile, { backgroundColor: on ? ui.c.accent : ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                      >
                        <Txt style={[styles.tileNum, { color: on ? ui.c.onAccent : ui.c.text }]}>{formatMoney(choice, currency)}</Txt>
                      </Press>
                    );
                  })}
                </View>
              </View>
            ) : (
              <Field
                testID="pay-amount"
                label={`${tr('المبلغ')} (${currencyLabel(currency)})`}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={(text) => setAmount(cleanAmount(text, currencyDecimals(currency)))}
                error={unitError ?? undefined}
                hint={unitError === null ? (unitHint(unit, currency) ?? undefined) : undefined}
              />
            )}
            {method?.test_mode ? <Note text={tr('وضعُ التجربة — مالٌ تجريبيٌّ لا يغادر المنصّة، ولا يُؤخذ من بطاقتك شيء.')} testID="pay-testmode" /> : null}

            {needsReceipt ? (
              <View style={styles.stack}>
                <Field testID="pay-reference" label={tr('رقم التحويل')} hint={tr('كما يظهر في الإيصال')} autoCapitalize="none" autoCorrect={false} value={reference} onChangeText={setReference} />
                {isBaridi ? (
                  <Field
                    testID="pay-date"
                    label={tr('تاريخ التحويل')}
                    hint={tr('كما يظهر في الإيصال')}
                    keyboardType="numbers-and-punctuation"
                    autoCorrect={false}
                    maxLength={10}
                    value={transferDate}
                    onChangeText={setTransferDate}
                    placeholder={new Date().toISOString().slice(0, 10)}
                  />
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

            {method?.crypto ? (
              <View style={card} accessibilityLabel={tr('الدفع بالعملات الرقمية')} testID="pay-crypto">
                {hint(tr('تدفع بعملةٍ رقميّةٍ من محفظتك (مثل USDC) بسعرٍ بالدولار الأمريكي: الدينار الواحد = {0} دولار.', { 0: method.crypto_rate ?? '' }))}
                {hint(tr('يعالج الدفعَ {0}، ورسمُه تتحمّله TAXO؛ ورسمُ الشبكة تدفعه محفظتُك عند الإرسال.', { 0: method.gateway_name ?? 'MoonPay Commerce' }))}
                {hint(tr('لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد.'))}
                {hint(tr('أرسل المبلغَ الذي تطلبه الصفحةُ كاملاً — دفعٌ أقلُّ منه لا يُحتسب تلقائيّاً.'))}
              </View>
            ) : null}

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
                <Line label={tr('يُضاف إلى محفظتك')} value={formatMoney(quote.request.amount, currency)} />
                <Line label={tr('رسوم الدفع بالبطاقة')} value={formatMoney(quote.fee_amount ?? '0', currency)} />
                <Line label={tr('تدفع')} value={formatMoney(quote.total_amount ?? quote.request.amount, currency)} />
                <Button
                  testID="pay-quote-go"
                  label={tr('ادفع {0} عبر {1}', { 0: formatMoney(quote.total_amount ?? quote.request.amount, currency), 1: gatewayName })}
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
                label={method?.gateway ? tr('ادفع عبر {0}', { 0: gatewayName }) : tr('أرسل للمراجعة')}
                kind="primary"
                size="lg"
                busy={busy}
                disabled={busy || !ready}
                onPress={() => void submit()}
              />
            )}

            {/* **مهلةُ صفحة البطاقة تُقال قبل الضغط** — تنتهي نحو خمسِ دقائقَ من فتح الدفعة */}
            {method?.gateway && !method.crypto && !quote
              ? hint(tr('صفحة البطاقة صالحةٌ نحو {0} دقائق — جهّز بطاقتك وهاتفك (لرمز الرسائل) قبل أن تضغط.', { 0: String(CARD_PAGE_MINUTES) }))
              : null}

            <SupportLine onSupport={onSupport} testID="pay-support" />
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
  method: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xl, paddingVertical: space.md },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  qr: { width: 220, height: 220, alignSelf: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { minWidth: 96, flexGrow: 1, alignItems: 'center', borderRadius: radius.field, borderWidth: 1.5, paddingVertical: space.lg, paddingHorizontal: space.md },
  tileNum: { fontFamily: fonts.num, fontSize: 16 },
  file: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1.5, borderStyle: 'dashed', paddingHorizontal: space.xl, paddingVertical: space.md },
  strong: { fontFamily: fonts.bold },
});
