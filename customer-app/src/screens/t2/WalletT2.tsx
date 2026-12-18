/** المحفظة — TAXO 2.0 «R11» (Claude Design «Rider»)، **في المظهرين** — رُسم نهاريّاً، **والليليُّ برموز إسفلت الهوية نفسِها** (§٦٢/٣).
 *
 * **الطلباتُ هي هي** (`screens/WalletHome.tsx`): `GET /wallet/me` و`GET /wallet/me/transactions`
 * (ثلاثون) و`GET /wallet/me/topups` (عشرة، ويُعرض المعلَّقُ منها)، معاً عند الفتح — **ولا طلبَ رابع**.
 * والأبوابُ هي هي: ورقةُ الشحن (`TopupSheet`)، و`/wallet/transfer`، و`/account/cards` — **وبمفاتيحها**:
 * `wallet_enabled` يخفي الشحنَ والتحويلَ لا الرقم، و`wallet_transfer_enabled`، و`card_enabled`.
 *
 * **وما تغيّر طبقةُ العرض**: بطاقةُ الرصيد بالحبر وشريطاها، والحركاتُ قائمةً بأيقونةٍ لكلِّ نوعٍ ورأسِ شهر.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`TAXO2-DESIGN-CORRECTIONS.md` §١٥):
 * - **«الرصيد المتاح»**: القرار 23 يقول «الرصيد» للراكب — لا محجوزَ له، فالوصفُ يفرّق بلا فرق.
 * - **زرُّ «+» في «طرق الدفع»**: لا بابَ اليومَ يحفظ بطاقةً بلا دفعة — **وهو بندٌ ينتظر إذنَ المالك** (§٦٢-ج/١٣)،
 *   فزرٌّ لا يفعل شيئاً لا يُرسم. **والمربّعان بُنيا** (§٦٢-ج/٢٤): البطاقةُ الافتراضيةُ وكليك، و«إدارة» إلى البطاقات.
 * - **زرُّ الرمز (QR) في الرأس**: لا فعلَ له في محفظة الراكب اليوم.
 * - **عنوانُ الحركة بوجهة الرحلة** («رحلة إلى دابوق»): الحركةُ لا تحمل العنوان — فبقي اسمُ نوعها.
 *
 * **وما في المحفظة اليومَ ولم يُرسم يبقى**: دَينُ الإلغاء بجانب الرصيد، والتجميد، وطلباتُ الشحن المعلَّقة،
 * والرصيدُ بعد كلِّ حركة، **والعملةُ بجانب كلِّ مبلغ**.
 */

import { openReceiptUrl } from "@/lib/receipt";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  cancelPaymentRequest,
  getWallet,
  listMyPaymentRequests,
  listPaymentMethods,
  listSavedCards,
  listTopups,
  listTransactions,
  receiptLink,
  resumePaymentCheckout,
  getMyKmPackages,
} from "@/api/endpoints";
import type {
  MyPaymentRequest,
  PayMethod,
  SavedCard,
  TopupRequest,
  Wallet,
  WalletTransaction,
  WalletTransactionType,
} from "@/api/types";
import { TopupSheet } from "@/components/wallet/TopupSheet";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountryConfig } from "@/lib/config";
import { cardFirst } from "@/lib/pay-order";
import { roundingUnit } from "@/lib/rounding";
import { PAYMENT_REQUEST_STATUS_LABEL, TOPUP_STATUS_LABEL, TRANSACTION_LABEL } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { currencyLabel, formatAmount, formatMoney } from "@/lib/utils";

import { BlankT2 } from "./KitT2";
import { byMonth, startOfToday, whenParts } from "./when";

import "@/taxo2";
import "./t2.css";
import "./payrequest.css"; import { tr } from "@/lib/i18n";
import { phaseLabel } from "./PayDz";
import { Icon } from "@/taxo2";
import { RiderOffersButton } from "./RiderOffersT2";

/** أيقونةُ كلِّ نوعٍ بمفردات اللوحة — **وما لم تُرسم أيقونتُه فبأيقونة المحفظة**. */
const TX_ICON: Partial<Record<WalletTransactionType, string>> = {
  ride_payment: "local_taxi",
  tip_payment: "local_taxi",
  cancellation_fee: "local_taxi",
  cancellation_compensation: "local_taxi",
  topup: "add_card",
  transfer_in: "sync_alt",
  transfer_out: "sync_alt",
  // **الحجزُ المضمون** (§٦٣-ج/٣) — شارةُ الضمان نفسُها على بطاقة الحجز
  guarantee_hold: "verified_user",
  guarantee_refund: "verified_user",
  guarantee_compensation: "verified_user",
  // **المشوارُ الثابت** (§٦٣-ج/٦) — أيقونةُ «اشتراكاتي» للمقدَّم وما عاد منه
  commute_prepay: "event_repeat",
  commute_credit: "event_repeat",
  // **بين المدن** (§٦٣-ج/٧) — أيقونةُ مدخلها في «حسابي» للمقعد وردِّه
  intercity_hold: "route",
  intercity_refund: "route",
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨) — نارُ سلسلته في الرئيسية نفسُها
  cashback: "local_fire_department",
  goal_reward: "trophy",
  loyalty_reward: "diamond",
  rider_plan_payment: "card_membership",
  // **بطاقةُ TAXO** (§٧٣-هـ المرحلة ٢) — رمزٌ مطبوعٌ صار رصيداً
  taxo_card: "confirmation_number",
  cross_transfer_out: "sync_alt",
  cross_transfer_in: "sync_alt",
  cross_transfer_fee: "sync_alt",
  card_purchase: "confirmation_number",
};

export function WalletT2Screen() {
  const navigate = useNavigate();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);

  const [topupOpen, setTopupOpen] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [entries, setEntries] = useState<WalletTransaction[]>([]);
  const [topups, setTopups] = useState<TopupRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // **مربّعُ البطاقة** (§٦٢-ج/٢٤) — طلبٌ رابعٌ خلف مفتاح البطاقة وحده، **وفشلُه لا يُسقط المحفظة**: يبقى بابُ «إدارة»
  const [cards, setCards] = useState<SavedCard[] | null>(null);

  useEffect(() => {
    Promise.all([getWallet(), listTransactions(30), listTopups(10)])
      .then(([balance, history, requests]) => {
        setWallet(balance);
        setEntries(history);
        setTopups(requests.filter((request) => request.status === "pending"));
      })
      .catch((caught: unknown) =>
        setError(caught instanceof ApiError ? caught.message : tr("تعذّر قراءة المحفظة")),
      )
      .finally(() => setLoading(false));
  }, []);

  const walletEnabled = country?.features.wallet_enabled === true;
  const currency = country?.currency;
  const cardEnabled = country?.features.card_enabled === true;
  // **كليك الأردن اليدويّ** (أمرُ المالك ١٨/١٢) — معرّفُه واسمُ مستلمه من اللوحة، ومشتعلاً يحلّ محلَّ باب كليك القديم في الشحن
  const cliqPay = country?.features.cliq_pay_enabled === true;
  const cliqEnabled = country?.features.cliq_enabled === true && !cliqPay;
  useEffect(() => {
    if (!cardEnabled) return;
    let cancelled = false;
    listSavedCards()
      .then((rows) => !cancelled && setCards(rows))
      .catch(() => !cancelled && setCards([]));
    return () => {
      cancelled = true;
    };
  }, [cardEnabled]);
  const card = cards?.find((row) => row.is_default) ?? cards?.[0] ?? null;
  const transferEnabled = country?.features.wallet_transfer_enabled === true;
  // **«شحن ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١): مفتاحُ دولته وحدَه — لا نظامُ الدفع العامّ ولا بطاقةُ البنك
  const taxoCards = country?.features.taxo_cards_enabled === true;
  // **نظامُ الدفع الجديد** (SPEC §٧٣-هـ) — طلبان خلف مفتاحه وحدَه: **مطفأً (الأردنُ وليبيا) لا طلبَ يزيد ولا قسمَ يُرسم**
  // **وDpay في ليبيا** (أمرُ المالك ٢٠٢٦-١١-١٧) — بمفتاحه في سوقه ونظامُ الدفع العامُّ مطفأٌ فيه: ورقةُ الشحن تعرض وسائلَه كطرق النظام
  const dpayTopup = country?.features.dpay_topup_enabled === true;
  const payRequests = country?.features.payment_requests_enabled === true || dpayTopup;
  // **شحنُ المحفظة بالبطاقة عبر Whop** (أمرُ المالك ٢٠٢٦-١١-١٣) — بمفتاحه في سوقه، ونظامُ الدفع العامُّ مطفأٌ فيه (الأردن)
  const whopTopup = country?.features.whop_rider_topup_enabled === true;
  // **الشحنُ بالعملات الرقميّة** (MoonPay Commerce، أمرُ المالك ٢٠٢٦-١١-١٤) — باقاتٌ ثابتة، بمفتاحه في سوقه
  const cryptoTopup = country?.features.moonpay_rider_enabled === true;
  // **«اشتراكي»** (البند ١٣) — حيث مفتاحُه مشتعل
  const plansEnabled = country?.features.rider_plans_enabled === true;
  // **«باقاتي»** (SPEC §١٦٧) — حيث الباقاتُ تعمل أو للراكب باقةٌ (إعدادُ الدولة نفسُه، لا مفتاحَ ميزةٍ ثانٍ يناقضه)
  const [packagesShown, setPackagesShown] = useState(false);
  useEffect(() => {
    getMyKmPackages()
      .then((mine) => setPackagesShown(mine.enabled || mine.packages.length > 0))
      .catch(() => setPackagesShown(false));
  }, []);
  // **«نقاطي»** (البند ١٤)
  const loyaltyEnabled = country?.features.loyalty_enabled === true;
  // **«نقاطُ الهدايا»** (أمرُ المالك ١٦/١٢ السادس)
  const giftPointsEnabled = country?.features.gift_points_enabled === true;
  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  const [requests, setRequests] = useState<MyPaymentRequest[]>([]);
  const [resuming, setResuming] = useState<string | null>(null);
  useEffect(() => {
    if (!payRequests && !whopTopup && !cryptoTopup && !cliqPay) return;
    let cancelled = false;
    Promise.all([listPaymentMethods("wallet_topup"), listMyPaymentRequests(10)])
      .then(([body, mine]) => {
        if (cancelled) return;
        setMethods(body.methods);
        setChoices(body.topup_choices ?? []);
        setRequests(mine);
      })
      .catch(() => !cancelled && setMethods([]));
    return () => {
      cancelled = true;
    };
  }, [payRequests, whopTopup, cryptoTopup, cliqPay]);
  const cliqMethod = cliqPay && walletEnabled ? (methods?.find((row) => row.code === "cliq") ?? null) : null;
  const whopCard =whopTopup ? (methods?.find((row) => row.code === "whop_rider_card") ?? null) : null;
  // **البطاقةُ أوّلاً** حيث رتّبها المالكُ كذلك (الأردن، ٢٠٢٦-١١-١٣) — وكليكُ تحتها كما هو
  const cardOnTop = cardFirst(country?.payment_method_order) && whopCard !== null;
  const cryptoPay = cryptoTopup ? (methods?.find((row) => row.code === "moonpay_rider") ?? null) : null;
  // **وأوّلاً** حيث رتّبه المالكُ كذلك (الأردن) — حقلٌ مستقلٌّ فلا يتغيّر ما ترسمه النسخُ المثبَّتة
  const cryptoOnTop = country?.crypto_first === true;
  const cryptoTile =
    cryptoPay && walletEnabled ? (
      <button type="button" className="t2-paytile" onClick={() => navigate("/wallet/pay", { state: { methodId: cryptoPay.id } })}>
        <span className="t2-paytile-name">{tr("الشحن بالعملات الرقمية")}</span>
      </button>
    ) : null;

  async function cancelRequest(id: string) {
    try {
      const updated = await cancelPaymentRequest(id);
      setRequests((rows) => rows.map((row) => (row.id === id ? updated : row)));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إلغاء الطلب"));
    }
  }

  /** **«أكمل الدفع»** (§٧٦-ع/٢، المشكلة ٣) — صفحةُ Chargily نفسُها لا صفحةٌ ثانية؛ وما لم تعد تنتظر يُقال ويُحدَّث سطرُه */
  async function continueRequest(id: string) {
    setResuming(id);
    setError(null);
    try {
      const opened = await resumePaymentCheckout(id);
      window.location.assign(opened.checkout_url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر فتح صفحة الدفع — أعد المحاولة"));
      listMyPaymentRequests(10).then(setRequests).catch(() => undefined);
      setResuming(null);
    }
  }

  if (loading) {
    return (
      <div className="t2 t2-page pb-nav">
        <h1 className="t2-h1">{tr("المحفظة")}</h1>
        <Spinner />
      </div>
    );
  }

  const today = startOfToday();
  const months = byMonth(entries, (entry) => entry.created_at);

  return (
    <div className="t2 t2-page pb-nav">
      <h1 className="t2-h1">{tr("المحفظة")}</h1>

      <div className="t2-balance">
        <span className="t2-stripe a" aria-hidden="true" />
        <span className="t2-stripe b" aria-hidden="true" />
        {/* **«الرصيد» لا «الرصيد المتاح»** (القرار 23) — اللوحةُ تقول الثانية، والراكبُ لا محجوزَ له */}
        <div className="t2-balance-label">{tr("الرصيد")}</div>
        <div className="t2-balance-amount">
          <span dir="ltr" className="t2-num">{formatAmount(wallet?.balance, wallet?.currency)}</span>
          <span className="t2-balance-cur">{currencyLabel(wallet?.currency)}</span>
        </div>
        {walletEnabled ? (
          <div className="t2-balance-actions has-tiles">
            {/* **لا زرَّ شحنٍ بلا قناةِ شحن** (أمرُ المالك ٢٠٢٦-١١-١٧، ليبيا): الورقةُ كانت تُفتح بحقل مبلغٍ ولا قناةَ تحته */}
            {cardEnabled || cliqEnabled || payRequests || whopTopup || cryptoTopup || cliqMethod !== null ? (
              <button type="button" className="t2-btn ember" onClick={() => setTopupOpen(true)}>
                <Icon name="add" />
                {tr("شحن الرصيد")}
              </button>
            ) : null}
            {/* **الأزرارُ الأخرى شبكةُ مربّعاتٍ متساوية** (أمرُ المالك ١٦/١٢، ١، لوحةُ https://claude.ai/artifact/14U3b5XwESjByPmdixbwbQ):
                كانت صفّاً واحداً لا يلتفّ فخرج «شحن ببطاقة TAXO» عن البطاقة وتداخل مع الرصيد وانكسر ثلاثةَ أسطر. **ولكلِّ زرٍّ أيقونتُه**
                (كانت بطاقةُ TAXO وباقاتي وعروضي بأيقونةٍ واحدة). وكلُّ زرٍّ بشرطه كما كان حرفاً */}
            <div className="t2-balance-tiles">
              {taxoCards ? (
                <button type="button" className="t2-btn ghost" onClick={() => navigate("/wallet/card")}>
                  <Icon name="qr_code_scanner" />
                  <span>{tr("شحن ببطاقة TAXO")}</span>
                </button>
              ) : null}
              {loyaltyEnabled ? (
                <button type="button" className="t2-btn ghost" onClick={() => navigate("/loyalty")}>
                  <Icon name="diamond" />
                  <span>{tr("نقاطي")}</span>
                </button>
              ) : null}
              {giftPointsEnabled ? (
                <button type="button" className="t2-btn ghost" onClick={() => navigate("/gift-points")}>
                  <Icon name="redeem" />
                  <span>{tr("نقاط الهدايا")}</span>
                </button>
              ) : null}
              <RiderOffersButton />
              {plansEnabled ? (
                <button type="button" className="t2-btn ghost" onClick={() => navigate("/plans")}>
                  <Icon name="card_membership" />
                  <span>{tr("اشتراكي")}</span>
                </button>
              ) : null}
              {packagesShown ? (
                <button type="button" className="t2-btn ghost" onClick={() => navigate("/packages")}>
                  <Icon name="inventory_2" />
                  <span>{tr("باقاتي")}</span>
                </button>
              ) : null}
              {transferEnabled ? (
                <button type="button" className="t2-btn ghost" onClick={() => navigate("/wallet/transfer")}>
                  <Icon name="sync_alt" />
                  <span>{tr("تحويل لصديق")}</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="t2-balance-note">{tr("المحفظة غير مفعّلة في بلدك حالياً — رصيدك محفوظ ويظهر هنا.")}</p>
        )}
      </div>

      {/* **دَينُ الإلغاء بجانب الرصيد لا مطروحاً منه** (`design/CANCELLATION-FEE.md` §4) — ورقمُه من الخلفية */}
      {Number(wallet?.cancellation_debt ?? 0) > 0 ? (
        <p className="t2-note warn">
          <Icon name="error" />
          <span>
            {tr("عليك رسومُ إلغاء")}{" "}{formatMoney(wallet?.cancellation_debt, wallet?.currency)}
            {" "}{tr("— تُخصم تلقائياً من أول شحنٍ لمحفظتك.")}
          </span>
        </p>
      ) : null}
      {wallet?.frozen ? (
        <p className="t2-note danger">
          <Icon name="lock" />
          <span>{tr("محفظتك مجمّدة مؤقتاً — راجع الدعم")}</span>
        </p>
      ) : null}

      <ErrorNote message={error} />

      {topups.length > 0 ? (
        <section>
          <div className="t2-section">{tr("طلبات شحن قيد المراجعة")}</div>
          <div className="t2-list">
            {topups.map((request) => {
              const when = whenParts(request.created_at, today);
              return (
                <div key={request.id} className="t2-tx">
                  <span className="t2-tx-icon">
                    <Icon name="hourglass_top" />
                  </span>
                  <span className="t2-tx-main">
                    <span className="t2-tx-title">{formatMoney(request.amount, request.currency)}</span>
                    <span className="t2-tx-sub">
                      {when.day} · <span dir="ltr">{when.time}</span>
                    </span>
                  </span>
                  <span className="t2-chip warn">{TOPUP_STATUS_LABEL[request.status]}</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* **طلباتُ الدفع** (SPEC §٧٣-هـ) — بحالها، **وسببُ رفضها أو إلغائها أو ردّها كما كتبه الموظّف** تحتها، وإلغاءُ المعلَّق بيد صاحبه */}
      {payRequests && requests.length > 0 ? (
        <section>
          <div className="t2-section">{tr("طلبات الدفع")}</div>
          <div className="t2-list">
            {requests.map((request) => {
              const when = whenParts(request.created_at, today);
              const reason =
                request.rejection_reason ?? request.refund_reason ?? request.outcome_note ??
                (request.status === "cancelled" ? request.cancel_reason : null);
              // **دفعةُ وسيطٍ معلَّقة** لم تُدفع بعد — لا يراجعها أحد (§٧٦-ع/٢)
              const awaiting = request.status === "pending" && request.gateway === true && request.phase !== "processing";
              // **«قيد المعالجة»** (SPEC §٨٢-أ/٢): دُفع ويُعالَج — لا «أكمل» ولا «إلغاء»
              const processing = request.status === "pending" && request.phase === "processing";
              return (
                <div key={request.id} className="t2-tx">
                  <span className="t2-tx-icon">
                    <Icon name={request.status === "pending" ? "hourglass_top" : request.status === "approved" ? "check_circle" : "info"} />
                  </span>
                  <span className="t2-tx-main">
                    <span className="t2-tx-title">
                      {formatMoney(request.credited_amount ?? request.amount, request.currency)} · {request.provider_name}
                    </span>
                    <span className="t2-tx-sub">
                      {/* **ومرجعُ دفعة الوسيط معرّفُ صفحته** — لا يعني لصاحبها شيئاً، فالوقتُ مكانَه (§٧٦-ع/٢، المشكلة ٤) */}
                      {when.day} · <span dir="ltr">{request.gateway ? when.time : (request.reference ?? when.time)}</span>
                    </span>
                    {reason ? <span className="t2-pr-reason">{reason}</span> : null}
                  </span>
                  <span className="t2-tx-end">
                    <span className={request.status === "approved" ? "t2-chip ok" : request.status === "pending" ? "t2-chip warn" : "t2-chip"}>
                      {phaseLabel(request) ?? PAYMENT_REQUEST_STATUS_LABEL[request.status]}
                    </span>
                    {request.status === "approved" || request.status === "refunded" ? (
                      <button
                        type="button"
                        className="t2-pr-cancel"
                        onClick={() => void receiptLink(request.id).then(({ url }) => openReceiptUrl(url)).catch(() => undefined)}
                      >
                        {tr("الإيصال")}
                      </button>
                    ) : null}
                    {awaiting ? (
                      <button
                        type="button"
                        className="t2-pr-cancel"
                        disabled={resuming !== null}
                        onClick={() => void continueRequest(request.id)}
                      >
                        {resuming === request.id ? tr("يُفتح…") : tr("أكمل الدفع")}
                      </button>
                    ) : null}
                    {request.status === "pending" && !processing ? (
                      <button type="button" className="t2-pr-cancel" onClick={() => cancelRequest(request.id)}>
                        {tr("إلغاء")}
                      </button>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* **«طرق الدفع» كما رسمتها R11** (§٦٢-ج/٢٤): مربّعُ البطاقة الافتراضية ومربّعُ كليك، و«إدارة» إلى البطاقات —
          **وكلٌّ خلف مفتاحه**. وبلا بطاقةٍ محفوظةٍ يبقى مربّعُها باباً يقول ذلك */}
      {cardEnabled || (cliqEnabled && walletEnabled) || cliqMethod !== null || (whopCard !== null && walletEnabled) || cryptoTile !== null ? (
        <section>
          <div className="t2-section">
            <span>{tr("طرق الدفع")}</span>
            {cardEnabled ? (
              <button type="button" className="t2-section-aside t2-paytiles-manage" onClick={() => navigate("/account/cards")}>
                {tr("إدارة")}
              </button>
            ) : null}
          </div>
          <div className="t2-paytiles">
            {cryptoOnTop ? cryptoTile : null}
            {cardOnTop ? (
              <>
            {whopCard && walletEnabled ? (
              <button
                type="button"
                className="t2-paytile"
                onClick={() => navigate("/wallet/pay", { state: { methodId: whopCard.id } })}
              >
                <span className="t2-paytile-name">{tr("شحن المحفظة بالبطاقة")}</span>
              </button>
            ) : null}
              </>
            ) : null}
            {cardEnabled ? (
              <button type="button" className="t2-paytile wide" onClick={() => navigate("/account/cards")}>
                {card ? (
                  <>
                    <span className="t2-paytile-top">
                      <span dir="ltr" className="t2-paytile-brand">
                        {(card.brand ?? card.provider).toUpperCase()}
                      </span>
                      {card.is_default ? <span className="t2-chip ok">{tr("افتراضية")}</span> : null}
                    </span>
                    <span dir="ltr" className="t2-paytile-num">
                      •••• {card.last4}
                    </span>
                  </>
                ) : (
                  <>
                    <Icon name="credit_card" />
                    <span className="t2-paytile-name">{cards === null ? tr("البطاقات") : tr("لا بطاقة محفوظة")}</span>
                  </>
                )}
              </button>
            ) : null}
            {cardOnTop ? null : (
              <>
            {whopCard && walletEnabled ? (
              <button
                type="button"
                className="t2-paytile"
                onClick={() => navigate("/wallet/pay", { state: { methodId: whopCard.id } })}
              >
                <span className="t2-paytile-name">{tr("شحن المحفظة بالبطاقة")}</span>
              </button>
            ) : null}
              </>
            )}
            {cryptoOnTop ? null : cryptoTile}
            {(cliqEnabled && walletEnabled) || cliqMethod !== null ? (
              <button
                type="button"
                className="t2-paytile"
                onClick={() =>
                  cliqMethod
                    ? navigate("/wallet/pay", { state: { methodId: cliqMethod.id } })
                    : navigate("/wallet/topup", { state: { channel: "cliq" } })
                }
              >
                <span dir="ltr" className="t2-paytile-brand end">
                  CliQ
                </span>
                <span className="t2-paytile-name">{tr("كليك")}</span>
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <section>
        <div className="t2-section">
          <span>{tr("الحركات")}</span>
          {months.length > 0 ? <span className="t2-section-aside">{months[0].label}</span> : null}
        </div>
        {entries.length === 0 ? (
          // **فراغُ اللغة الجديدة لا القديم** — رماديُّ `EmptyState` قاس 4.07 على الفاتح (مرورُ الوصول ٢٠٢٦-١٠-٠٧)
          <BlankT2 icon="account_balance_wallet" title={tr("لا عمليات بعد")} hint={tr("ستظهر هنا كل حركة على رصيدك.")} />
        ) : (
          months.map((month, index) => (
            <div key={month.label}>
              {/* الشهرُ الأولُ في رأس القسم كما في اللوحة، وما بعده رأسٌ لكلِّ شهر */}
              {index > 0 ? <div className="t2-month">{month.label}</div> : null}
              <div className="t2-list">
                {month.items.map((entry) => {
                  const credit = !entry.amount.trimStart().startsWith("-");
                  const when = whenParts(entry.created_at, today);
                  return (
                    <div key={entry.id} className="t2-tx">
                      <span className={credit ? "t2-tx-icon in" : "t2-tx-icon"}>
                        <Icon name={TX_ICON[entry.type] ?? "account_balance_wallet"} />
                      </span>
                      <span className="t2-tx-main">
                        <span className="t2-tx-title">{TRANSACTION_LABEL[entry.type]}</span>
                        <span className="t2-tx-sub">
                          {when.day} · <span dir="auto">{entry.reference ?? when.time}</span>
                        </span>
                      </span>
                      <span className="t2-tx-end">
                        <span className={credit ? "t2-tx-amt in" : "t2-tx-amt"}>
                          <span dir="ltr">
                            {credit ? "+" : ""}
                            {formatAmount(entry.amount, entry.currency)}
                          </span>{" "}
                          {currencyLabel(entry.currency)}
                        </span>
                        <span className="t2-tx-after">{tr("الرصيد")}{" "}{formatAmount(entry.balance_after, entry.currency)}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>

      {topupOpen ? (
        <TopupSheet
          currency={currency}
          unit={roundingUnit(country)}
          cardEnabled={cardEnabled}
          cliqEnabled={cliqEnabled}
          methods={payRequests ? (methods ?? []) : cliqMethod ? [cliqMethod] : undefined}
          choices={choices}
          whopCard={walletEnabled ? whopCard : null}
          cardOnTop={cardOnTop}
          cryptoPay={walletEnabled ? cryptoPay : null}
          cryptoOnTop={cryptoOnTop}
          onClose={() => setTopupOpen(false)}
        />
      ) : null}
    </div>
  );
}
