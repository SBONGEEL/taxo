/** محفظةُ الكابتن — **«البطاقة»**، الاقتراحُ الأوّلُ الذي أقرّه المالك ٢٠٢٦-١٢-٢٣ (https://claude.ai/artifact/2s2swCrRqh8kp8y15yfCwR).
 *
 * الرصيدُ الكلّيُّ بارزاً، وتحته **المتاحُ للسحب والمحجوز** بشريطٍ يقول حصّتيهما، ثمّ ثلاثةُ أزرار: **سحبٌ** (مطفأٌ بسببه حين لا يسمح الرصيد) ·
 * **شحنٌ** · **سدادُ المستحقات**، ثمّ آخرُ الحركات. **وأرقامُ الفترة ورسمُ أيّامها في «تفاصيل الأرباح»** (`/wallet/earnings`، C19).
 *
 * **ولا حسابَ هنا** (§14): المتاحُ والمحجوزُ وحصّتاهما ولمَ لا يُسحب وكم ينقص — كلُّها من الخلفية (`withdrawal_block`). والسحبُ يمرّ بورقته
 * نفسِها (`WithdrawSheet`). **وما كان في الشاشة قبلها باقٍ**: «قيد التحويل» وطلباتُ السحب القائمة والمستحقّاتُ المعلّقة والتجميدُ وعمولةُ
 * الشهر، وطلباتُ الدفع بحالها، وأبوابُ «شحن ببطاقة TAXO» و«طلبات السحب» و«سجل الرحلات» و«نقاط الهدايا».
 */

import { openReceiptUrl } from "@/lib/receipt";
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { cancelPaymentRequest, listMyPaymentRequests, resumePaymentCheckout, receiptLink } from "@/api/endpoints";
import type { MyPaymentRequest } from "@/api/types";
import { WithdrawSheet } from "@/components/WithdrawSheet";
import { Spinner } from "@/components/ui/Feedback";
import { useCountryConfig } from "@/lib/config";
import { PAYMENT_REQUEST_STATUS_LABEL } from "@/lib/paymentRequests";
import { CURRENCY_LABEL, formatWhen } from "@/lib/rideFormat";
import { digits, formatAmount, zeroAmount } from "@/lib/utils";
import { useWalletScreen } from "@/screens/Wallet";

import { LedgerDaysT2 } from "./LedgerT2";

import "@/taxo2";
import "./t2.css";
import "./payrequest.css"; import { tr } from "@/lib/i18n";
import "./wallet-card.css";
import { phaseLabel } from "./PayDz";
import { Icon, Wordmark } from "@/taxo2";

/** كم حركةً تُعرض في المحفظة — وبقيّتُها في «الحركات» */
const RECENT = 8;

export function WalletT2Screen() {
  const w = useWalletScreen();

  // **نظامُ الدفع الجديد** (SPEC §٧٣-هـ) — طلبٌ خلف مفتاحه وحدَه: **مطفأً (الأردنُ وليبيا) لا طلبَ يزيد ولا بابَ يُرسم**
  // **وكليك الأردن اليدويّ** (أمرُ المالك ١٨/١٢) — الشحنُ به يسدّ المستحقّاتِ أوّلاً عند الاعتماد (`payment_requests.approve`)
  const cliqPay = useCountryConfig(w.profile?.user?.country_code)?.features.cliq_pay_enabled === true;
  const payRequests = useCountryConfig(w.profile?.user?.country_code)?.features.payment_requests_enabled === true || cliqPay;
  // **«شحن ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١): مفتاحُ دولته وحدَه
  const taxoCards = useCountryConfig(w.profile?.user?.country_code)?.features.taxo_cards_enabled === true;
  const giftPoints = useCountryConfig(w.profile?.user?.country_code)?.features.gift_points_enabled === true;
  const [requests, setRequests] = useState<MyPaymentRequest[]>([]);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [resuming, setResuming] = useState<string | null>(null);
  useEffect(() => {
    if (!payRequests) return;
    let cancelled = false;
    listMyPaymentRequests(10)
      .then((rows) => !cancelled && setRequests(rows))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [payRequests]);

  async function cancelRequest(id: string) {
    try {
      const updated = await cancelPaymentRequest(id);
      setRequests((rows) => rows.map((row) => (row.id === id ? updated : row)));
    } catch (caught) {
      setRequestError(caught instanceof ApiError ? caught.message : tr("تعذّر إلغاء الطلب"));
    }
  }

  /** **«أكمل الدفع»** (§٧٦-ع/٢، المشكلة ٣) — صفحةُ Chargily نفسُها؛ وما لم تعد تنتظر يُقال ويُحدَّث سطرُه */
  async function continueRequest(id: string) {
    setResuming(id);
    setRequestError(null);
    try {
      window.location.assign((await resumePaymentCheckout(id)).checkout_url);
    } catch (caught) {
      setRequestError(caught instanceof ApiError ? caught.message : tr("تعذّر فتح صفحة الدفع — أعد المحاولة"));
      listMyPaymentRequests(10).then(setRequests).catch(() => undefined);
      setResuming(null);
    }
  }

  if (!w.wallet) {
    return (
      <div className="t2 t2-wal t2-wal-loading">
        {w.error ? (
          <p className="t2-note danger">
            <Icon name="error" />
            {w.error}
          </p>
        ) : (
          <Spinner />
        )}
      </div>
    );
  }

  const wallet = w.wallet;
  const currency = CURRENCY_LABEL[wallet.currency];
  const alias = w.profile?.driver.cliq_alias ?? null;
  const block = wallet.withdrawal_block;
  // **لا مبلغَ يُحسب**: تحت الحدّ لا شيءَ يُسحب، فيُكتب صفرُ العملة
  const free = block === null || block === "nothing_available" ? wallet.available_for_withdrawal : zeroAmount(wallet.currency);
  const minimum = `${formatAmount(wallet.min_withdrawal_amount, wallet.currency)} ${currency}`;
  const hasMinimum = Number(wallet.min_withdrawal_amount) > 0;
  const hasReserve = Number(wallet.withdrawal_reserve_amount) > 0;
  const topUp = payRequests ? "/wallet/pay" : taxoCards ? "/wallet/card" : null;
  const share = (value: number) => `${Math.max(0, Math.min(100, value * 100))}%`;

  return (
    <div className="t2 t2-wal">
      <div className="t2-wal-scroll scr pb-nav">
        <div className="t2-wal-head">
          <h1 className="t2-wal-title">{tr("المحفظة")}</h1>
          <button type="button" className="wc-link" onClick={() => w.navigate("/wallet/earnings")}>
            {tr("تفاصيل الأرباح")}
          </button>
        </div>

        {/* ── البطاقة: الكلّيُّ بارزاً، والمتاحُ والمحجوزُ وحصّتاهما ── */}
        <section className="wc-card" aria-label={tr("الرصيد الكلي")}>
          <div className="wc-card-top">
            <span>{tr("الرصيد الكلي")}</span>
            <Wordmark size={15} cross="#ff6a33" />
          </div>
          <div className="wc-total">
            <span className="wc-total-num" dir="ltr">{formatAmount(wallet.balance, wallet.currency)}</span>
            <span className="wc-cur">{currency}</span>
          </div>
          <div className="wc-bar" aria-hidden="true">
            <span className={block === null || block === "nothing_available" ? "free" : "free off"} style={{ width: share(wallet.available_share) }} />
            <span style={{ flex: 1 }} hidden={wallet.available_share + wallet.reserved_share > 0.995} />
            <span className="held" style={{ width: share(wallet.reserved_share) }} />
          </div>
          <div className="wc-parts">
            <div className={block === null ? "wc-part free" : "wc-part off"}>
              <span className="wc-part-label">{tr("متاح للسحب")}</span>
              <span className="wc-part-num" dir="ltr">{formatAmount(free, wallet.currency)}</span>{" "}
              <span className="wc-part-cur">{currency}</span>
            </div>
            {/* **ما فوق المجمّد وتحت حدِّ السحب** (أمرُ المالك ٢٨/١٢): له في رصيده العاديّ، ويُفتح سحبُه عند الحدّ */}
            {block === "below_minimum" && Number(wallet.available_for_withdrawal) > 0 ? (
              <div className="wc-part">
                <span className="wc-part-label">{tr("العادي")}</span>
                <span className="wc-part-num" dir="ltr">{formatAmount(wallet.available_for_withdrawal, wallet.currency)}</span>{" "}
                <span className="wc-part-cur">{currency}</span>
              </div>
            ) : null}
            <div className="wc-part">
              <span className="wc-part-label">{tr("المجمّد")}</span>
              <span className="wc-part-num" dir="ltr">{formatAmount(wallet.reserved_amount, wallet.currency)}</span>{" "}
              <span className="wc-part-cur">{currency}</span>
            </div>
          </div>
        </section>

        <div className={topUp ? "wc-actions three" : "wc-actions"}>
          <button
            type="button"
            className="wc-act main"
            disabled={block !== null}
            onClick={() => {
              w.setDone(null);
              w.setSheet(true);
            }}
          >
            <Icon name={block === null ? "south_west" : "lock"} />
            {tr("سحب")}
          </button>
          {topUp ? (
            <button type="button" className={block === "below_minimum" ? "wc-act main" : "wc-act"} onClick={() => w.navigate(topUp)}>
              <Icon name="add_card" />
              {tr("شحن")}
            </button>
          ) : null}
          <button type="button" className="wc-act" onClick={() => w.navigate("/account/debt")}>
            <Icon name="receipt_long" />
            {tr("سداد المستحقات")}
          </button>
        </div>

        {/* **لمَ لا يُسحب** — بسببه وما ينقصه؛ **وإلا فالقاعدةُ العامّةُ سطراً هادئاً** */}
        {block === "below_minimum" ? (
          <div className="wc-why" role="status">
            <Icon name="info" />
            <span>
              <b>{tr("السحب يبدأ من رصيد {0}.", { 0: minimum })}</b>
              {wallet.withdrawal_missing_amount
                ? tr("يلزمك {0} أخرى.", { 0: `${formatAmount(wallet.withdrawal_missing_amount, wallet.currency)} ${currency}` })
                : null}
            </span>
          </div>
        ) : block === "nothing_available" ? (
          <div className="wc-why" role="status">
            <Icon name="info" />
            <span>
              <b>{tr("لا يوجد متاح للسحب الآن.")}</b>
              {Number(wallet.balance) > 0 ? tr("رصيدك كلُّه محجوز — التفصيل أدناه.") : null}
            </span>
          </div>
        ) : block === null && hasMinimum ? (
          <p className="wc-rule">{tr("السحب يبدأ من رصيد {0}.", { 0: minimum })}</p>
        ) : null}
        {/* **سببُ التجميد يُقال دائماً** لا بعد بلوغ الحدّ وحدَه */}
        {hasReserve ? (
          <p className="wc-rule">{tr("أول {0} في محفظتك مجمّدة: هي لك، وتعود إليك عند إغلاق حسابك.", { 0: `${formatAmount(wallet.withdrawal_reserve_amount, wallet.currency)} ${currency}` })}</p>
        ) : null}

        {/* ── ما يُقال عن الرصيد حين يقع — كما كان ── */}
        <div className="wc-notes">
          {/* **«قيد التحويل»** (SPEC §٧٤-ي): أجرةُ رحلاتٍ دُفعت من محفظة الراكب — **في رصيده الآن، وتُسحب حين تكمل المدّة**؛
              ولكلِّ مبلغٍ ساعةُ إتاحته كما كتبتها الخلفية. ورحلاتُ النقد لا تدخل هنا */}
          {(wallet.in_transit_releases ?? []).length > 0 ? (
            <div className="t2-wal-transit">
              <p className="t2-wal-note">
                <Icon name="hourglass_top" />
                <span>
                  {tr("قيد التحويل:")}{" "}{formatAmount(wallet.in_transit ?? "0", wallet.currency)} {currency}{" "}
                  {tr("— أجرةُ رحلاتٍ دُفعت من المحفظة. تراها في رصيدك الآن، وتُسحب بعد {0} أيّام من كلِّ رحلة.", {
                    0: digits(String(wallet.earnings_hold_days ?? 0)),
                  })}
                </span>
              </p>
              {(wallet.in_transit_releases ?? []).slice(0, 6).map((release) => (
                <div className="t2-wal-line" key={release.available_at}>
                  <span>{tr("قيد التحويل — يصبح متاحاً في {0}", { 0: formatWhen(release.available_at) })}</span>
                  <span dir="ltr">{formatAmount(release.amount, wallet.currency)}</span>
                </div>
              ))}
            </div>
          ) : null}

          {/* ما حُجز — **بنصّ الشاشة القائمة**: مبلغُ الطلب نفسُه حين يكون واحداً، ومعه الرصيدُ الكلّي */}
          {w.holds.length === 1 ? (
            <p className="t2-wal-note">
              <Icon name="schedule" />
              <span>
                {tr("محجوز لطلب سحب معلّق:")}{" "}{formatAmount(w.holds[0].amount, wallet.currency)} {currency}{" "}{tr("— من أصل")}{" "}
{formatAmount(wallet.balance, wallet.currency)} {currency}
              </span>
            </p>
          ) : w.holds.length > 1 ? (
            <p className="t2-wal-note">
              <Icon name="schedule" />
              <span>
                {tr("لديك")}{" "}{digits(String(w.holds.length))}{" "}{tr("طلبات سحب قائمة تحجز من رصيدك — تفصيلُها في «طلبات السحب».")}

              </span>
            </p>
          ) : null}

          {w.payoutStopped &&
          w.holds.some((hold) => hold.status === "approved") ? (
            <p className="t2-wal-note">
              <Icon name="info" />
              <span>
                {tr("اعتُمد طلبُك، والصرفُ متوقّفٌ مؤقّتاً — يبقى طلبُك في مكانه ويصلك حين يُستأنف. ولا شيءَ نقص من رصيدك.")}

              </span>
            </p>
          ) : null}

          {Number(wallet.pending_compensation) > 0 ? (
            <p className="t2-wal-note">
              <Icon name="info" />
              <span>
                {tr("مستحقاتٌ معلّقة:")}{" "}{formatAmount(wallet.pending_compensation, wallet.currency)}{" "}
                {currency}{" "}{tr("— تعويضُ رحلاتٍ أُلغيت بعد قبولك، تصلك حين يسدّدها أصحابُها.")}

              </span>
            </p>
          ) : null}

          {Number(wallet.carrier_dues) > 0 ? (
            <p className="t2-wal-note">
              <Icon name="info" />
              <span>
                {tr("مبلغٌ مستوفى لكابتنٍ آخر:")}{" "}{formatAmount(wallet.carrier_dues, wallet.currency)}{" "}
                {currency}{" "}{tr("— استلمتَه نقداً مع الأجرة، ويُحوَّل من محفظتك حالما يكفي رصيدُها. اشحن المحفظة ليصله.")}

              </span>
            </p>
          ) : null}

          {wallet.frozen ? (
            <p className="t2-wal-note danger">
              <Icon name="lock" />
              <span>
                {tr("محفظتك مجمّدة — راجع الدعم. الرصيد محفوظ ولا يُسحب حتى ترفع الإدارة التجميد.")}

              </span>
            </p>
          ) : null}

          {/* **«عمولة TAXO» بنصّ الشاشة القائمة وشرطِه** (§25.11) — والنسبةُ تُقرأ من بابها لا تُكتب هنا */}
          {Number(wallet.commission_this_month) > 0 ? (
            <p className="t2-wal-fine">
              {tr("عمولة TAXO هذا الشهر:")}{" "}{formatAmount(wallet.commission_this_month, wallet.currency)}{" "}
              {currency}
            </p>
          ) : Number(w.profile?.commission_percent ?? 0) === 0 ? (
            <p className="t2-wal-fine">
              {tr("عمولة TAXO هذا الشهر:")}{" "}{digits(zeroAmount(wallet.currency))} {currency}{" "}{tr("— لا عمولة على رحلاتك الآن.")}

            </p>
          ) : (
            <p className="t2-wal-fine">
              {tr("عمولة TAXO هذا الشهر:")}{" "}{digits(zeroAmount(wallet.currency))} {currency}{" "}{tr("— ونسبتُك")}{" "}
              {digits(String(Number(w.profile?.commission_percent)))}{tr("٪ على ما تقبضه.")}

            </p>
          )}
        </div>

        {/* **بابُ الشحن بطرق السوق** (SPEC §٧٣-هـ) — حيث المفتاحُ مشتعلٌ وحدَه، **وطلباتُ الدفع تحته بحالها وسببها كما كُتب** */}
        {payRequests ? (
          <>
            {requestError ? (
              <p className="t2-note danger" role="alert">
                <Icon name="error" />
                {requestError}
              </p>
            ) : null}
            {requests.length > 0 ? (
              <div className="t2-list">
                {requests.map((request) => {
                  const reason =
                    request.rejection_reason ?? request.refund_reason ?? request.outcome_note ??
                    (request.status === "cancelled" ? request.cancel_reason : null);
                  // **دفعةُ وسيطٍ معلَّقة** لم تُدفع بعد — لا يراجعها أحد (§٧٦-ع/٢)
                  const awaiting = request.status === "pending" && request.gateway === true && request.phase !== "processing";
                  // **«قيد المعالجة»** (SPEC §٨٢-أ/٢): دُفع ويُعالَج — لا «أكمل» ولا «إلغاء»
                  const processing = request.status === "pending" && request.phase === "processing";
                  return (
                    <div key={request.id} className="t2-row">
                      <span className="t2-row-main">
                        <span className="t2-row-title">
                          {formatAmount(request.credited_amount ?? request.amount, request.currency)} {CURRENCY_LABEL[request.currency]} ·{" "}
                          {request.provider_name}
                        </span>
                        <span className="t2-row-body">
                          {request.purpose === "subscription" ? tr("اشتراك") : tr("شحن")} · {formatWhen(request.created_at)}
                          {/* **ومرجعُ دفعة الوسيط معرّفُ صفحته** — لا يعني لصاحبها شيئاً (§٧٦-ع/٢، المشكلة ٤) */}
                          {request.reference && !request.gateway ? <span dir="ltr"> · {request.reference}</span> : null}
                        </span>
                        {reason ? <span className="t2-pr-reason">{reason}</span> : null}
                      </span>
                      <span className={request.status === "approved" ? "t2-chip ok" : "t2-chip"}>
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
                    </div>
                  );
                })}
              </div>
            ) : null}
          </>
        ) : null}

        {w.error ? (
          <p className="t2-note danger">
            <Icon name="error" />
            {w.error}
          </p>
        ) : null}
        {w.done ? <p className="t2-wal-done">{w.done}</p> : null}

        {/* ── آخرُ الحركات — وكلُّها في «الحركات» ── */}
        <div className="wc-head">
          <h2>{tr("آخر الحركات")}</h2>
          {w.entries.length > 0 ? (
            <button type="button" className="wc-link" onClick={() => w.navigate("/wallet/ledger")}>
              {tr("كل الحركات")}
            </button>
          ) : null}
        </div>
        {w.entries.length === 0 ? (
          <div className="t2-empty t2-wal-empty">
            <b>{tr("لا حركات بعد")}</b>
            <span>{tr("أرباحُ رحلاتك وعمولاتها واشتراكاتك تظهر هنا سطراً سطراً.")}</span>
          </div>
        ) : (
          <LedgerDaysT2 entries={w.entries.slice(0, RECENT)} currency={wallet.currency} />
        )}

        <h2 className="wc-more-head">{tr("المزيد")}</h2>
        {taxoCards && payRequests ? (
          <button type="button" className="t2-wal-door" onClick={() => w.navigate("/wallet/card")}>
            <span className="t2-wal-txicon" aria-hidden="true">
              {/* **أيقونةُ الراكب نفسُها** (أمرُ المالك ١٦/١٢، ١) — البطاقةُ يُمسح رمزُها أو يُكتب */}
              <Icon name="qr_code_scanner" />
            </span>
            <span className="t2-wal-door-title">{tr("شحن ببطاقة TAXO")}</span>
            <Icon name="arrow_back" className="t2-wal-door-go" />
          </button>
        ) : null}
        {/* **بابُ «طلبات السحب»** — كان زرّاً في رأس الشاشة القائمة، واللوحةُ لا ترسمه */}
        <button
          type="button"
          className="t2-wal-door"
          onClick={() => w.navigate("/wallet/withdrawals")}
        >
          <span className="t2-wal-txicon" aria-hidden="true">
            <Icon name="receipt_long" />
          </span>
          <span className="t2-wal-door-title">{tr("طلبات السحب")}</span>
          <Icon name="arrow_back" className="t2-wal-door-go" />
        </button>

        {/* **بابُ «سجل الرحلات»** — خرج من الشريط حين صارت تبويباتُ C04 كما رُسمت (§٦٢-ب/٢٦)، **وفيه مدخلُ الاعتراض على
            الدفعة** (§٦١-ب/٣) — فمكانُه حيث أسئلةُ المال */}
        <button type="button" className="t2-wal-door" onClick={() => w.navigate("/rides")}>
          <span className="t2-wal-txicon" aria-hidden="true">
            <Icon name="route" />
          </span>
          <span className="t2-wal-door-title">{tr("سجل الرحلات")}</span>
          <Icon name="arrow_back" className="t2-wal-door-go" />
        </button>

        {/* **«نقاطُ الهدايا»** (أمرُ المالك ١٦/١٢ السادس) — مفتاحُ السوق يُظهره */}
        {giftPoints ? (
          <button type="button" className="t2-wal-door" onClick={() => w.navigate("/gift-points")}>
            <span className="t2-wal-txicon" aria-hidden="true">
              <Icon name="redeem" />
            </span>
            <span className="t2-wal-door-title">{tr("نقاط الهدايا")}</span>
            <Icon name="arrow_back" className="t2-wal-door-go" />
          </button>
        ) : null}

      </div>

      {w.sheet ? (
        // **ورقةُ السحب نفسُها** — بألوان الهوية عبر جسر الألوان القائمة (`.t2-legacy`)
        <div className="t2-legacy t2-wal-sheet">
          <WithdrawSheet
            wallet={wallet}
            currencyLabel={currency}
            cliqAlias={alias}
            onAliasSaved={() => void w.refreshDriver()}
            onClose={() => w.setSheet(false)}
            onDone={() => {
              w.setSheet(false);
              w.setDone(tr("أُرسل طلب السحب — بانتظار الموافقة"));
              void w.load();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
