/** **الشحنُ بطرق السوق** — نظامُ الدفع الجديد (SPEC §٧٣-هـ المرحلة ١)، **بقطع شاشات المال نفسِها** (R16 · R16b).
 *
 * **يُفتح من ورقة الشحن وحدَها، وحيث `payment_requests_enabled` مشتعلٌ وحدَه** — والأردنُ وليبيا مطفآن، فلا يبلغونها ولا يتغيّر ما يرونه.
 *
 * **ثلاثُ خطواتٍ في صفحةٍ واحدة**: الطريقةُ وتفاصيلُها (إلى من تحوّل: الاسمُ والرقمُ بزرِّ نسخ، والبنك، والتعليمات، ورمزُ QR إن رُفع)،
 * ثمّ المبلغ، ثمّ **رقمُ التحويل وصورةُ الإيصال — إجباريّان في التحويلات** (قرارُ المالك؛ والخادمُ يرفض من دونهما). **ولا رصيدَ يتغيّر
 * قبل أن يعتمده موظّفٌ ماليّ** — والصفحةُ تقول ذلك ولا تَعِد بغيره.
 *
 * **ولا مبالغَ سريعة**: اقتراحُ مبالغَ لسوقٍ جديدٍ اختراعُ أرقامٍ لم يضعها المالك — والحقلُ فارغٌ حتى يكتب صاحبُه.
 */

import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { CARD_PAGE_MINUTES } from "@/lib/pay-return";
import { CvvNotice, openCheckout } from "@/lib/sofizpay-cvv";

import { ApiError } from "@/api/client";
import {
  cancelPaymentRequest,
  createPaymentRequest,
  listMyPaymentRequests,
  listPaymentMethods,
  openPaymentCheckout,
  paymentMethodQr,
  resumePaymentCheckout,
} from "@/api/endpoints";
import type { MyPaymentRequest, PayMethod, PaymentCheckout } from "@/api/types";
import { useGoBack } from "@/lib/back";
import { useCountryConfig } from "@/lib/config";
import { namesEdahabiaOrCib } from "@/lib/localCards";
import { notMultipleMessage, roundingUnit, unitHint } from "@/lib/rounding";
import { useSession } from "@/lib/session";
import { formatMoney } from "@/lib/utils";
import { AuthBlock, AuthInput, Icon } from "@/taxo2";

import { AmountCardT2, BannerT2, BusyLabel, HeadT2, QuickAmountsT2, UnitNoteT2, WaitT2 } from "./MoneyT2";
import {
  BARIDIMOB,
  BaridiMobDetails,
  GatewayDownNote,
  PaymentEmailNote,
  SupportLine,
  emailRequired,
  gatewayIsDown,
  newRequestId,
  publicRef,
  todayIso,
} from "./PayDz";
import "./payrequest.css"; import { tr } from "@/lib/i18n";

/** أيقونةُ كلِّ نوع — **الكاشُ يدٌ تسلّم، والتحويلُ بنك، ورقمُ الهاتف هاتف** */
/** **كليك الأردن** (أمرُ المالك ١٨/١٢) — معرّفُ الطريقة كما تكتبه الخلفية (`cliq_pay.CODE`)؛ المعرّفُ والاسمُ من اللوحة لا من هنا */
const CLIQ_CODE = "cliq";

const KIND_ICON: Record<PayMethod["kind"], string> = {
  cash: "payments",
  bank_transfer: "account_balance",
  purchase_code: "confirmation_number",
  phone_number: "smartphone",
};

export function PayRequestT2Screen() {
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const goBack = useGoBack("/wallet");
  const navigate = useNavigate();
  // **كليك الأردن** (أمرُ المالك ١٨/١٢): `methodCode` يختار الطريقةَ بمعرّفها حين لا يعرف المستدعي صفَّها، و`packagePlanId` باقةٌ تُشترى
  // من المحفظة حين تُعتمد الدفعة (`payment_requests.approve`) — والمبلغُ ثمنُها كما حسبته الخلفية
  const handoff = (useLocation().state ?? null) as {
    amount?: string;
    methodId?: string;
    methodCode?: string;
    packagePlanId?: string;
    packageLabel?: string;
  } | null;

  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  // **لافتةُ البدائل** (SPEC §٨٧/١) — طريقةُ وسيطٍ أُخفيت مؤقّتاً تُسمّى، ويُدلّ الدافعُ على ما بقي
  const [paused, setPaused] = useState<string[]>([]);
  const [methodId, setMethodId] = useState(handoff?.methodId ?? "");
  const [amount, setAmount] = useState(handoff?.amount ?? "");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // **الرسمُ قبل الدفع** (SPEC §٧٤-ك/١): حين يحمله الدافع تُفتح الصفحةُ عند الوسيط ثمّ تُعرض الأرقامُ الثلاثة هنا قبل الانتقال إليها
  const [quote, setQuote] = useState<PaymentCheckout | null>(null);
  // **دفعةُ بطاقةٍ لم تكتمل** (§٧٦-ع/٢، المشكلة ١٣): الرجوعُ من صفحة Chargily كان يمسح المبلغ ويترك طلباً معلَّقاً لا يُرى هنا،
  // والضغطُ ثانيةً يفتح طلباً ثانياً — فتُعرض هنا لتُكمَل أو تُلغى
  const [open, setOpen] = useState<MyPaymentRequest | null>(null);
  // **دفعُ الجزائر** (SPEC §٨٢): معرّفُ الطلب من هنا فيُعرف مرجعُ TAXO قبل التحويل، وتاريخُه، و«الوسيطُ متوقّف»
  const [clientId] = useState(newRequestId);
  const [transferDate, setTransferDate] = useState(todayIso);
  const [down, setDown] = useState(false);
  // **البريدُ شرطُ الوسيط وحسابي بلا بريد** (§٨٥/٦) — حقلُه يظهر مرّةً ثمّ يتابع الدفع
  const [needEmail, setNeedEmail] = useState(false);

  const currency = country?.currency;
  const unit = roundingUnit(country);
  const unitError = notMultipleMessage(amount, unit, currency);

  useEffect(() => {
    listPaymentMethods("wallet_topup")
      .then((body) => {
        // **بطاقةُ TAXO تُدخل برمزها في صفحتها** (`/wallet/card`) — لا طلبَ يُراجَع
        setMethods(body.methods.filter((row) => row.kind !== "purchase_code"));
        setChoices(body.topup_choices ?? []);
        setPaused(body.paused ?? []);
        setMethodId(
          (current) =>
            current ||
            (handoff?.methodCode ? body.methods.find((row) => row.code === handoff.methodCode)?.id : undefined) ||
            body.methods.find((row) => row.kind !== "purchase_code")?.id ||
            "",
        );
      })
      .catch((caught: unknown) => {
        setMethods([]);
        setError(caught instanceof ApiError ? caught.message : tr("تعذّر قراءة طرق الدفع"));
      });
    listMyPaymentRequests(10)
      .then((mine) =>
        setOpen(mine.find((row) => row.status === "pending" && row.gateway === true && row.purpose === "wallet_topup") ?? null),
      )
      .catch(() => undefined);
  }, []);

  async function continueOpen() {
    if (!open) return;
    setBusy(true);
    setError(null);
    try {
      openCheckout(navigate, open.id, (await resumePaymentCheckout(open.id)).checkout_url, open.gateway_name);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر فتح صفحة الدفع — أعد المحاولة"));
      setOpen(null);
      setBusy(false);
    }
  }

  async function cancelOpen() {
    if (!open) return;
    await cancelPaymentRequest(open.id).catch(() => undefined);
    setOpen(null);
  }

  const method = methods?.find((row) => row.id === methodId) ?? null;
  // **الشحنُ عند الوسيط خياراتٌ ثابتةٌ إن ضبطها السوق** (SPEC §٧٤-ط/٥) — فلا يُكتب مبلغ، ويُختار واحدٌ منها؛ والخادمُ يردّ غيرَها
  // **باقاتُ العملات الرقميّة** (MoonPay Commerce، ٢٠٢٦-١١-١٤) — مبالغُ ثابتةٌ من العقد لطريقتها وحدَها، والخادمُ يردّ غيرَها
  const packs = method?.crypto ? (method.packages ?? []) : choices;
  const fixed = method?.gateway === true && packs.length > 0;

  // **صورةُ الرمز بجلسة صاحبها** — `Blob` يصير رابطاً محلّيّاً ويُحرَّر حين تتبدّل الطريقة
  useEffect(() => {
    setQrUrl(null);
    if (!method?.has_qr) return;
    let url: string | null = null;
    let cancelled = false;
    paymentMethodQr(method.id)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [method?.id, method?.has_qr]);

  const needsReceipt = method?.requires_receipt === true;
  const isBaridi = method?.code === BARIDIMOB;
  const baridi = methods?.find((row) => row.code === BARIDIMOB) ?? null;
  const limits =
    method?.min_amount && method.max_amount
      ? tr("المبلغ بين {0} و{1}.", { 0: formatMoney(method.min_amount, currency), 1: formatMoney(method.max_amount, currency) })
      : null;
  const ready =
    method !== null &&
    Number(amount) > 0 &&
    unitError === null &&
    (!needsReceipt || (receipt !== null && reference.trim().length >= 3)) &&
    (!isBaridi || transferDate !== "");

  async function copyNumber() {
    if (!method?.account_number) return;
    try {
      await navigator.clipboard.writeText(method.account_number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* الحافظةُ ممنوعة — الرقمُ مرئيٌّ يُنسخ باليد */
    }
  }

  async function submit() {
    if (!method) return;
    if (method.gateway) {
      // **الوسيطُ الآليّ** (المرحلة ٣) — صفحتُه ثمّ العودةُ إلى `/wallet/pay/return` تسأل عن الحال؛ **ولا وعدَ قبل أن يقول الوسيط**
      setBusy(true);
      setError(null);
      try {
        const opened = await openPaymentCheckout({ methodId: method.id, purpose: "wallet_topup", amount });
        if (opened.fee_amount) {
          setQuote(opened);
          setBusy(false);
          return;
        }
        openCheckout(navigate, opened.request.id, opened.checkout_url, method?.gateway_name ?? opened.request.gateway_name);
      } catch (caught) {
        // **الوسيطُ متوقّف** (§٨٢-أ/١) — رسالتُه و«أعد المحاولة» والبديلُ، لا نصُّ خطأ
        if (gatewayIsDown(caught)) setDown(true);
        else if (emailRequired(caught)) setNeedEmail(true);
        else setError(caught instanceof ApiError ? caught.message : tr("تعذّر فتح صفحة الدفع — أعد المحاولة"));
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
          purpose: "wallet_topup",
          amount,
          reference: reference.trim() || undefined,
          wallet: "rider",
          receipt,
          transferDate: isBaridi ? transferDate : undefined,
          clientId: isBaridi ? clientId : undefined,
          packagePlanId: method.code === CLIQ_CODE ? handoff?.packagePlanId : undefined,
        },
        { onProgress: setProgress },
      );
      setDone(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسال الطلب — أعد المحاولة"));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  if (done) {
    return (
      <div className="t2 t2-m-page">
        <HeadT2 title={tr("شحن الرصيد")} onBack={goBack} />
        <section className="t2-m-card t2-pr-done">
          <Icon name="schedule" />
          <h2 className="t2-pr-done-title">{tr("أرسلنا طلبك")}</h2>
          <p className="t2-pr-done-text">
            {tr("يراجعه فريقُ المالية ويُضاف")}{" "}{formatMoney(amount, currency)}{" "}{tr("إلى رصيدك بعد اعتماده. ستجد حالَه في المحفظة.")}
          </p>
          <button type="button" className="t2-button primary t2-m-cta t2-m-gap" onClick={() => navigate("/wallet")}>
            {tr("إلى المحفظة")}
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="t2 t2-m-page">
      <HeadT2 title={tr("شحن الرصيد")} onBack={goBack} />

      {methods === null ? (
        <WaitT2 />
      ) : methods.length === 0 ? (
        <BannerT2 tone="danger" message={error ?? tr("لا طريقةَ دفعٍ متاحةٌ في بلدك الآن.")} />
      ) : (
        <>
          {open && open.phase === "processing" ? (
            <section className="t2-m-card t2-pr-dest" aria-label={tr("وصل دفعُك ويُعالَج")}>
              <div className="t2-pr-line">
                <span className="t2-m-label">{tr("وصل دفعُك ويُعالَج")}</span>
                <span className="t2-pr-text">{formatMoney(open.amount, open.currency)}</span>
              </div>
              <p className="t2-pr-instructions">{tr("يُضاف إلى رصيدك تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا المبلغ.")}</p>
            </section>
          ) : open ? (
            <section className="t2-m-card t2-pr-dest" aria-label={tr("دفعةٌ لم تكتمل")}>
              <div className="t2-pr-line">
                <span className="t2-m-label">{tr("دفعةٌ لم تكتمل")}</span>
                <span className="t2-pr-text">{formatMoney(open.amount, open.currency)}</span>
              </div>
              <p className="t2-pr-instructions">{tr("بدأتَها ولم تُكملها — أكملها في الصفحة نفسِها أو ألغِها.")}</p>
              <div className="t2-m-actions">
                <button type="button" className="t2-button primary t2-m-cta" disabled={busy} onClick={() => void continueOpen()}>
                  <BusyLabel busy={busy}>{tr("أكمل الدفع")}</BusyLabel>
                </button>
                <button type="button" className="t2-button t2-m-cta" disabled={busy} onClick={() => void cancelOpen()}>
                  {tr("ألغِها")}
                </button>
              </div>
            </section>
          ) : null}

          <h2 className="t2-section">{tr("طريقة الدفع")}</h2>
          {paused.length > 0 ? (
            <p className="t2-m-hint" role="status">
              {tr("{0} متوقّفٌ مؤقّتاً — ادفع بإحدى الطرق أدناه.", { 0: paused.join("، ") })}
            </p>
          ) : null}
          <div className="t2-m-chans" role="radiogroup" aria-label={tr("طريقة الدفع")}>
            {methods.map((row) => (
              <button
                key={row.id}
                type="button"
                role="radio"
                aria-checked={row.id === methodId}
                onClick={() => {
                  setMethodId(row.id);
                  setReceipt(null);
                  const rowPacks = row.crypto ? (row.packages ?? []) : choices;
                  if (row.gateway && rowPacks.length > 0 && !rowPacks.includes(amount)) setAmount("");
                }}
                className={row.id === methodId ? "t2-m-chan on" : "t2-m-chan"}
              >
                <span className="t2-m-chan-icon">
                  <Icon name={row.crypto ? "account_balance_wallet" : row.gateway ? "credit_card" : KIND_ICON[row.kind]} />
                </span>
                <span className="t2-m-chan-main">
                  <span className="t2-m-chan-title">{row.name}</span>
                  <span className="t2-m-chan-hint">
                    {row.crypto
                      ? tr("من محفظتك الرقميّة (USDC وغيرها) على صفحة {0} — يُضاف فورَ تأكيده", { 0: row.gateway_name ?? "MoonPay Commerce" })
                      : row.gateway
                      ? namesEdahabiaOrCib(user?.country_code)
                        ? tr("بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده", { 0: row.gateway_name ?? "Chargily" })
                        : // **«الذهبية أو CIB» للجزائر وحدَها** (قرارُ المالك ٢٥/١٢) — ولغيرها «بطاقة بنكية» باسم وسيطها
                          tr("بطاقة بنكية على صفحة {0} الآمنة — يُضاف فورَ تأكيده", { 0: row.gateway_name ?? row.name })
                      : row.code === BARIDIMOB
                        ? tr("تحويلٌ من تطبيق BaridiMob أو حساب CCP ثمّ ترفع إيصالَه — ليس دفعاً بالبطاقة")
                        : row.requires_receipt
                        ? tr("حوّل ثمّ أرفق الإيصال — يُضاف بعد المراجعة")
                        : tr("ادفع ثمّ يُضاف بعد المراجعة")}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {method && isBaridi ? (
            <div className="t2-m-gap">
              <BaridiMobDetails
                method={method}
                reference={publicRef(clientId)}
                limits={limits}
                cardClass="t2-m-card"
                labelClass="t2-m-label"
              />
            </div>
          ) : method && !method.gateway ? (
            <section className="t2-m-card t2-m-gap t2-pr-dest" aria-label={tr("إلى أين تدفع")}>
              {method.code === CLIQ_CODE && handoff?.packagePlanId && handoff.packageLabel ? (
                <p className="t2-pr-instructions">
                  {tr("تُفعَّل {0} تلقائيّاً حين تُعتمد الدفعة — وما زاد على ثمنها يبقى في محفظتك.", { 0: handoff.packageLabel })}
                </p>
              ) : null}
              {method.account_number ? (
                <div className="t2-pr-line">
                  <span className="t2-m-label">
                    {method.code === CLIQ_CODE ? tr("معرّف كليك") : method.kind === "phone_number" ? tr("رقم الهاتف") : tr("رقم الحساب")}
                  </span>
                  <span className="t2-pr-value">
                    <span dir="ltr" className="t2-pr-number">
                      {method.account_number}
                    </span>
                    <button type="button" className="t2-pr-copy" onClick={copyNumber} aria-label={tr("نسخ الرقم")}>
                      <Icon name={copied ? "check" : "content_copy"} />
                    </button>
                  </span>
                </div>
              ) : null}
              {method.account_holder ? (
                <div className="t2-pr-line">
                  <span className="t2-m-label">{method.code === CLIQ_CODE ? tr("اسم المستلم") : tr("باسم")}</span>
                  <span className="t2-pr-text">{method.account_holder}</span>
                </div>
              ) : null}
              {method.bank_name ? (
                <div className="t2-pr-line">
                  <span className="t2-m-label">{tr("البنك")}</span>
                  <span className="t2-pr-text">{method.bank_name}</span>
                </div>
              ) : null}
              {method.instructions ? <p className="t2-pr-instructions">{method.instructions}</p> : null}
              {qrUrl ? (
                <div className="t2-pr-qr">
                  <img src={qrUrl} alt={tr("رمز QR لـ{0}", { 0: method.name })} />
                </div>
              ) : null}
            </section>
          ) : null}

          <div className="t2-m-gap-lg">
            <AmountCardT2
              id="pay-request-amount"
              label={fixed ? tr("اختر مبلغ الشحن") : tr("المبلغ")}
              value={amount}
              onChange={setAmount}
              currency={currency}
              disabled={fixed}
            >
              {fixed ? (
                <QuickAmountsT2
                  amounts={packs}
                  value={amount}
                  onPick={setAmount}
                  label={(choice) => formatMoney(choice, currency)}
                />
              ) : null}
            </AmountCardT2>
            {fixed ? null : <UnitNoteT2 hint={unitHint(unit, currency)} error={unitError} />}
            {method?.test_mode ? (
              <BannerT2 tone="ok" message={tr("وضعُ التجربة — مالٌ تجريبيٌّ لا يغادر المنصّة، ولا يُؤخذ من بطاقتك شيء.")} />
            ) : null}
          </div>

          {needsReceipt ? (
            <div className="t2-m-gap-lg">
              <AuthBlock label={tr("رقم التحويل")} htmlFor="pay-request-reference" hint={tr("كما يظهر في الإيصال")}>
                <AuthInput
                  id="pay-request-reference"
                  dir="ltr"
                  autoComplete="off"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                />
              </AuthBlock>

              {isBaridi ? (
                <AuthBlock label={tr("تاريخ التحويل")} htmlFor="pay-request-date" hint={tr("كما يظهر في الإيصال")}>
                  <AuthInput
                    id="pay-request-date"
                    type="date"
                    dir="ltr"
                    max={todayIso()}
                    value={transferDate}
                    onChange={(event) => setTransferDate(event.target.value)}
                  />
                </AuthBlock>
              ) : null}

              <label className="t2-pr-file" htmlFor="pay-request-receipt">
                <Icon name={receipt ? "task" : "add_photo_alternate"} />
                <span className="t2-pr-file-main">
                  <span className="t2-pr-file-title">{receipt ? tr("الإيصال مرفق") : tr("صورة الإيصال")}</span>
                  <span className="t2-pr-file-hint">{receipt ? receipt.name : tr("صورةٌ أو PDF — إجباريّة")}</span>
                </span>
              </label>
              <input
                id="pay-request-receipt"
                className="t2-pr-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
              />
            </div>
          ) : null}

          <BannerT2 tone="danger" message={error} />
          {needEmail ? (
            <PaymentEmailNote
              onSaved={() => {
                setNeedEmail(false);
                void submit();
              }}
            />
          ) : null}
          {method?.gateway && (down || method.down) ? (
            <GatewayDownNote
              busy={busy}
              onRetry={() => {
                setDown(false);
                void submit();
              }}
              onAlternative={
                baridi
                  ? () => {
                      setDown(false);
                      setMethodId(baridi.id);
                      setReceipt(null);
                    }
                  : null
              }
            />
          ) : null}
          {progress !== null && progress < 100 ? (
            <p className="t2-m-hint">
              {tr("يُرفع الإيصال…")}{" "}<span dir="ltr">{progress}%</span>
            </p>
          ) : null}

          {quote ? (
            <section className="t2-m-card t2-m-gap t2-pr-dest" aria-label={tr("رسوم الدفع")}>
              <div className="t2-pr-line">
                <span className="t2-m-label">{tr("يُضاف إلى محفظتك")}</span>
                <span className="t2-pr-text">{formatMoney(quote.request.amount, currency)}</span>
              </div>
              <div className="t2-pr-line">
                <span className="t2-m-label">{tr("رسوم الدفع بالبطاقة")}</span>
                <span className="t2-pr-text">{formatMoney(quote.fee_amount ?? "0", currency)}</span>
              </div>
              <div className="t2-pr-line">
                <span className="t2-m-label">{tr("تدفع")}</span>
                <span className="t2-pr-text">{formatMoney(quote.total_amount ?? quote.request.amount, currency)}</span>
              </div>
            </section>
          ) : null}

          {method?.gateway && method.shares_payer ? (
            <p className="t2-pr-instructions">{tr("يصل {0} اسمُك ورقمُ هاتفك (وبريدُك إن كان في حسابك) فلا تكتبها في صفحته.", { 0: method.gateway_name ?? "Chargily" })}</p>
          ) : null}

          {/* **CVV2 لا PIN** (§٨٥/٩) — قبل أن يُرسَل إلى SofizPay */}
          {method?.crypto ? (
            <section className="t2-m-card t2-m-gap t2-pr-dest" aria-label={tr("الدفع بالعملات الرقمية")}>
              <p className="t2-pr-instructions">
                {tr("تدفع بعملةٍ رقميّةٍ من محفظتك (مثل USDC) بسعرٍ بالدولار الأمريكي: الدينار الواحد = {0} دولار.", { 0: method.crypto_rate ?? "" })}
              </p>
              <p className="t2-pr-instructions">
                {tr("يعالج الدفعَ {0}، ورسمُه تتحمّله TAXO؛ ورسمُ الشبكة تدفعه محفظتُك عند الإرسال.", {
                  0: method.gateway_name ?? "MoonPay Commerce",
                })}
              </p>
              <p className="t2-pr-instructions">{tr("لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد.")}</p>
              <p className="t2-pr-instructions">{tr("أرسل المبلغَ الذي تطلبه الصفحةُ كاملاً — دفعٌ أقلُّ منه لا يُحتسب تلقائيّاً.")}</p>
            </section>
          ) : null}
          <CvvNotice gatewayName={method?.gateway_name} />
          <div className="t2-m-actions">
            {quote ? (
              <>
                <button type="button" className="t2-button primary t2-m-cta" onClick={() => openCheckout(navigate, quote.request.id, quote.checkout_url, method?.gateway_name ?? quote.request.gateway_name)}>
                  {tr("ادفع {0} عبر {1}", { 0: formatMoney(quote.total_amount ?? quote.request.amount, currency), 1: method?.gateway_name ?? "Chargily" })}
                </button>
                <button
                  type="button"
                  className="t2-button t2-m-cta"
                  onClick={() => {
                    void cancelPaymentRequest(quote.request.id).catch(() => undefined);
                    setQuote(null);
                  }}
                >
                  {tr("رجوع")}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="t2-button primary t2-m-cta"
                disabled={busy || !ready}
                aria-busy={busy}
                onClick={submit}
              >
                <BusyLabel busy={busy}>
                  {method?.gateway ? tr("ادفع عبر {0}", { 0: method.gateway_name ?? "Chargily" }) : tr("أرسل للمراجعة")}
                </BusyLabel>
              </button>
            )}
            {/* **مهلةُ صفحة البطاقة تُقال قبل الضغط** (SPEC §٨٤) — Edahabia تنتهي نحو خمسِ دقائقَ من فتح الدفعة */}
            {method?.gateway && !method.crypto && !quote ? <p className="t2-pr-instructions">{tr("صفحة البطاقة صالحةٌ نحو {0} دقائق — جهّز بطاقتك وهاتفك (لرمز الرسائل) قبل أن تضغط.", { 0: CARD_PAGE_MINUTES })}</p> : null}
          </div>
          {/* **سطرُ الدعم** (SPEC §٨٢-أ/٧) — خُصم من البطاقة ولم تظهر الدفعة */}
          <SupportLine to="/account/help" />
        </>
      )}
    </div>
  );
}
