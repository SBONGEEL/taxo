/** الأرباحُ والمحفظةُ والسحب — TAXO 2.0 «C09» (Claude Design «Captain»)، **في الداكن المرسوم وحدَه**.
 *
 * **وجهٌ ثانٍ لشاشتين لا شاشةٌ ثالثة**: المحفظةُ وحجزُها ودفترُها وطلبُ السحب من `useWalletScreen` (`screens/Wallet.tsx`)،
 * والفترةُ وأرقامُها من `useEarningsScreen` (`screens/Earnings.tsx`) — **فالطلباتُ طلباتُ الشاشتين بعينها**، والسحبُ
 * يمرّ بورقته نفسِها (`WithdrawSheet`): كليك وحدَه، والمبلغُ يُكتب ويُرسل كما هو اليوم.
 *
 * **ولا حسابَ هنا** (§14): كلُّ رقمٍ يصل من الخلفية جاهزاً — الصافي والمتاحُ والحجزُ وأرصدةُ الدفتر.
 *
 * **ورسمُ الأيّام ونسبةُ التغيّر بُنيا من الخلفية** (§٦٢-ج/٣٨): `days` و`change_percent` في جواب الأرباح نفسِه — الأعمدةُ
 * تُرسم بحصصها كما تصل (`EarningsDays`)، والنسبةُ عن **النافذة السابقة المساوية حتى الساعة نفسِها** تُحسب هناك لا هنا (§14).
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`design/TAXO2-DESIGN-CORRECTIONS.md` §٢٥):
 * - **«31 ساعة»**: لا ساعاتِ عملٍ في أيِّ باب — ومقياسُها (§٦٢-ج/٣٧) بياناتُ عملٍ تنتظر إذنَ المالك.
 * - **«يصل خلال يوم عمل»**: وعدٌ بموعدٍ لا مصدرَ له — فبقي سطرُ الحجز بنصّه القائم.
 * - **شريطُ التبويب (الرئيسية · الأرباح · المستوى · حسابي)**: يخالف تبويبات اليوم — والشريطُ القائمُ باقٍ فوق الشاشة.
 *
 * **وما في الشاشتين ولم يُرسم يبقى بلغة اللوحة**: تفصيلُ الصافي (الأرباح · العمولة · البقشيش · السلفة · المُحصَّل
 * مباشرة) في موضع الرسم · سطورُ الحجز والإيقاف والمستحقّات والعمولة · التجميد · وقتُ كلِّ حركةٍ ورصيدُها بعدها ·
 * «عرض المزيد» · بابُ «طلبات السحب».
 */

import { openReceiptUrl } from "@/lib/receipt";
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { cancelPaymentRequest, listMyPaymentRequests, resumePaymentCheckout, receiptLink } from "@/api/endpoints";
import type { Earnings, MyPaymentRequest, WalletTransactionType } from "@/api/types";
import { WithdrawSheet } from "@/components/WithdrawSheet";
import { Spinner } from "@/components/ui/Feedback";
import { useCountryConfig } from "@/lib/config";
import { PAYMENT_REQUEST_STATUS_LABEL } from "@/lib/paymentRequests";
import { CURRENCY_LABEL, formatWhen } from "@/lib/rideFormat";
import { digits, formatAmount, zeroAmount } from "@/lib/utils";
import { TRANSACTION_LABEL, isDebit, unsigned } from "@/lib/walletFormat";
import { PERIOD_LABEL, useEarningsScreen } from "@/screens/Earnings";
import { useWalletScreen } from "@/screens/Wallet";

import { countRides, workedHours } from "./count";
import { EarningsDays } from "./EarningsDays";

import "@/taxo2";
import "./t2.css";
import "./payrequest.css"; import { tr } from "@/lib/i18n";
import { phaseLabel } from "./PayDz";
import { Icon } from "@/taxo2";

/** **عمّا تُقارَن النسبة** — النافذةُ السابقةُ المساويةُ لها حتى الساعة نفسِها (§٦٢-ج/٣٨). */
const COMPARED_TO: Record<Earnings["period"], string> = {
  today: tr("عن أمس حتى هذه الساعة"),
  week: tr("عن الأسبوع الماضي"),
  month: tr("عن الشهر الماضي"),
};

/** «+12%» كما رُسمت، والهبوطُ بعلامة الطرح التي يكتب بها التصميمُ سالبَه («−8.000»). */
function changeText(percent: number): string {
  if (percent > 0) return `+${percent}%`;
  if (percent < 0) return `\u2212${Math.abs(percent)}%`;
  return "0%";
}

/** **أيقونةُ كلِّ قيدٍ بمصدره** كما في الشاشة القائمة (`TRANSACTION_ICON`) — بحروف Material، والاشتراكُ كما رسمته اللوحة. */
const TX_ICON: Record<WalletTransactionType, string> = {
  topup: "account_balance_wallet",
  ride_payment: "directions_car",
  ride_earning: "directions_car",
  commission: "percent",
  transfer_in: "swap_horiz",
  transfer_out: "swap_horiz",
  withdrawal: "payments",
  refund: "undo",
  subscription_payment: "card_membership",
  adjustment: "balance",
  tip: "redeem",
  tip_payment: "redeem",
  advance: "payments",
  advance_repayment: "payments",
  cancellation_fee: "balance",
  cancellation_compensation: "balance",
  referral_bonus: "redeem",
  skin_purchase: "directions_car",
  // **الحجزُ المضمون** (§٦٣-ج/٣) — شارةُ الضمان نفسُها في «الحجوز المضمونة»
  guarantee_fee: "verified_user",
  guarantee_penalty: "verified_user",
  guarantee_hold: "verified_user",
  guarantee_refund: "verified_user",
  guarantee_compensation: "verified_user",
  // **المشوارُ الثابت** (§٦٣-ج/٦) — أيقونةُ «مشاويرُ ثابتة» نفسُها
  commute_incentive: "event_repeat",
  commute_prepay: "event_repeat",
  commute_credit: "event_repeat",
  // **بين المدن** (§٦٣-ج/٧) — أيقونةُ مدخلها في الرئيسية
  intercity_earning: "route",
  intercity_hold: "route",
  intercity_refund: "route",
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨) — للراكب وحدَه، وأيقونةُ المكافأة كالإحالة إن رُسم يوماً
  cashback: "redeem",
  goal_reward: "trophy",
  loyalty_reward: "workspace_premium",
  rider_plan_payment: "card_membership",
  // **التقريب** (§٧٠-ج/٦) — زائدُ «سدّد كلَّه» يعود إليه، أيقونةُ الردّ كالاسترجاع
  rounding: "undo",
  // **بطاقةُ TAXO** (§٧٣-هـ المرحلة ٢) — رمزٌ مطبوعٌ صار رصيداً
  taxo_card: "confirmation_number",
  cross_transfer_out: "swap_horiz",
  cross_transfer_in: "swap_horiz",
  cross_transfer_fee: "swap_horiz",
  card_purchase: "confirmation_number",
  rider_offer_share: "percent",
  savings_freeze: "lock",
  savings_release: "account_balance_wallet",
  package_purchase: "account_balance_wallet",
  package_refund: "account_balance_wallet",
};

export function WalletT2Screen() {
  const w = useWalletScreen();
  const e = useEarningsScreen();

  // **نظامُ الدفع الجديد** (SPEC §٧٣-هـ) — طلبٌ خلف مفتاحه وحدَه: **مطفأً (الأردنُ وليبيا) لا طلبَ يزيد ولا بابَ يُرسم**
  // **وكليك الأردن اليدويّ** (أمرُ المالك ١٨/١٢) — الشحنُ به يسدّ المستحقّاتِ أوّلاً عند الاعتماد (`payment_requests.approve`)
  const cliqPay = useCountryConfig(w.profile?.user?.country_code)?.features.cliq_pay_enabled === true;
  const payRequests = useCountryConfig(w.profile?.user?.country_code)?.features.payment_requests_enabled === true || cliqPay;
  // **«شحن ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١): مفتاحُ دولته وحدَه
  const taxoCards = useCountryConfig(w.profile?.user?.country_code)?.features.taxo_cards_enabled === true;
  const giftPoints = useCountryConfig(w.profile?.user?.country_code)?.features.gift_points_enabled === true;
  // **كليك أردنيٌّ لا يُذكر حيث لا يعمل** (أمرُ المالك ٢٠٢٦-١١-١٧: «Hide CliQ in Libya») — مفتاحُ السوق نفسُه الذي يُظهر قناتَه
  const cliqMarket = useCountryConfig(w.profile?.user?.country_code)?.features.cliq_enabled === true;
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
  const data = e.data;
  // **الإشارةُ من النصّ كما في «أرباحي»** — لا طرحَ ولا مقارنةَ بصفر
  const negative = data ? data.net.trimStart().startsWith("-") : false;

  return (
    <div className="t2 t2-wal">
      <div className="t2-wal-scroll scr pb-nav">
        <div className="t2-wal-head">
          <h1 className="t2-wal-title">{tr("الأرباح")}</h1>
          <div className="t2-wal-period" role="tablist" aria-label={tr("الفترة")}>
            {(Object.keys(PERIOD_LABEL) as Earnings["period"][]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === e.period}
                className={
                  key === e.period
                    ? "t2-wal-period-opt on"
                    : "t2-wal-period-opt"
                }
                onClick={() => e.setPeriod(key)}
              >
                {PERIOD_LABEL[key]}
              </button>
            ))}
          </div>
        </div>

        {e.error ? (
          <p className="t2-note danger">
            <Icon name="error" />
            {e.error}
          </p>
        ) : null}

        {data === null ? (
          e.error ? null : (
            <div className="t2-wal-wait">
              <Spinner />
            </div>
          )
        ) : (
          <>
            {/* **الرقمُ الكبيرُ صافي ما دخل المحفظة** — والكاشُ وكليك خارجه، فيُقال اسمُه تحته */}
            <div className={negative ? "t2-wal-net negative" : "t2-wal-net"}>
              <span className="t2-wal-net-num" dir="ltr">
                {formatAmount(data.net, data.currency)}
              </span>
              <span className="t2-wal-net-cur">
                {CURRENCY_LABEL[data.currency]}
              </span>
            </div>
            <div className="t2-wal-sub">
              {data.change_percent === null ? null : (
                <span className={data.change_percent > 0 ? "t2-wal-change up" : "t2-wal-change"}>
                  <span dir="ltr">{changeText(data.change_percent)}</span>{" "}
                  {COMPARED_TO[data.period]}
                </span>
              )}
              <span>{tr("صافي ما دخل محفظتك")}</span>
              <span>{countRides(data.completed_rides)}</span>
              {/* **«31 ساعة»** (§٦٢-ج/٣٧، C09) — حيث المفتاحُ مشتعلٌ وحدَه: `null` «لم يُقَس» فلا يُرسم */}
              {data.online_minutes == null ? null : <span>{workedHours(data.online_minutes)}</span>}
            </div>

            {/* ── أيّامُ النافذة كما رُسمت — و«اليوم» يومٌ واحدٌ هو الرقمُ فوقه فلا رسمَ له ── */}
            {(data.days ?? []).length > 1 ? (
              <EarningsDays days={data.days} currency={CURRENCY_LABEL[data.currency]} code={data.currency} />
            ) : null}

            {/* ── تفصيلُ الصافي تحت الرسم: أرقامُ «أرباحي» كما تصل ── */}
            <div className="t2-wal-break">
              <div className="t2-wal-line">
                <span>{tr("أرباح الرحلات")}</span>
                <span dir="ltr">{formatAmount(data.wallet_earnings, data.currency)}</span>
              </div>
              <div className="t2-wal-line">
                <span>{tr("عمولة")}</span>
                <span dir="ltr">{formatAmount(data.commission, data.currency)}</span>
              </div>
              {Number(data.tips) > 0 ? (
                <div className="t2-wal-line ok">
                  <span>{tr("بقشيش — كاملاً بلا عمولة")}</span>
                  <span dir="ltr">{formatAmount(data.tips, data.currency)}</span>
                </div>
              ) : null}
              {Number(data.advance_repaid) > 0 ? (
                <div className="t2-wal-line">
                  <span>{tr("سدادُ سلفة")}</span>
                  <span dir="ltr">{formatAmount(data.advance_repaid, data.currency)}</span>
                </div>
              ) : null}
              <div className="t2-wal-line">
                <span>{tr("مُحصَّل مباشرة")}</span>
                <span>
                  {formatAmount(data.directly_collected, data.currency)}{" "}
                  {CURRENCY_LABEL[data.currency]}
                </span>
              </div>
              <p className="t2-wal-hint">
                {cliqMarket
                  ? tr("كاش وكليك قبضتَهما من الركّاب مباشرةً — لا تدخل رصيد محفظتك، وتظهر هنا لأنها من دخلك.")
                  : tr("كاشٌ قبضتَه من الركّاب مباشرةً — لا يدخل رصيد محفظتك، ويظهر هنا لأنه من دخلك.")}

              </p>
              {negative ? (
                <p className="t2-wal-hint warn">
                  {tr("العمولة تجاوزت أرباح المحفظة في هذه الفترة — عمولةُ الرحلات النقدية تُخصم من رصيدك ولو لم يمرّ مالُها به.")}

                </p>
              ) : null}
            </div>
          </>
        )}

        {/* ── الرصيدُ القابلُ للسحب وطلبُه ── */}
        <div className="t2-wal-cash">
          <div className="t2-wal-cash-top">
            <div className="t2-wal-cash-main">
              {/* **في سوقٍ «بعد مدّة»** (§٧٤-ي) يُقال بلفظ المالك «متاح للسحب» بجوار «قيد التحويل»؛ و«فوري» كما كان حرفاً */}
              <div className="t2-wal-cash-label">
                {(wallet.earnings_hold_days ?? 0) > 0 ? tr("متاح للسحب") : tr("الرصيد القابل للسحب")}
              </div>
              <div className="t2-wal-cash-amount">
                <span className="t2-wal-cash-num" dir="ltr">
                  {formatAmount(wallet.available_for_withdrawal, wallet.currency)}
                </span>
                <span className="t2-wal-cash-cur">{currency}</span>
              </div>
            </div>
            {wallet.frozen ? null : (
              <button
                type="button"
                className="t2-wal-withdraw"
                onClick={() => {
                  w.setDone(null);
                  w.setSheet(true);
                }}
              >
                <Icon name="south_west" />
                {/* **وفي سوقٍ بلا كليك** (الجزائر) يُقال «طلب سحب» — والقناةُ تُختار في الورقة */}
                {(wallet.withdrawal_methods ?? []).length > 0 && !wallet.withdrawal_methods.includes("cliq")
                  ? tr("طلب سحب")
                  : tr("سحب عبر CliQ")}
              </button>
            )}
          </div>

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

        {taxoCards ? (
          <button type="button" className="t2-wal-door" onClick={() => w.navigate("/wallet/card")}>
            <span className="t2-wal-txicon" aria-hidden="true">
              {/* **أيقونةُ الراكب نفسُها** (أمرُ المالك ١٦/١٢، ١) — البطاقةُ يُمسح رمزُها أو يُكتب */}
              <Icon name="qr_code_scanner" />
            </span>
            <span className="t2-wal-door-title">{tr("شحن ببطاقة TAXO")}</span>
            <Icon name="arrow_back" className="t2-wal-door-go" />
          </button>
        ) : null}

        {/* **بابُ الشحن بطرق السوق** (SPEC §٧٣-هـ) — حيث المفتاحُ مشتعلٌ وحدَه، **وطلباتُ الدفع تحته بحالها وسببها كما كُتب** */}
        {payRequests ? (
          <>
            <button type="button" className="t2-wal-door" onClick={() => w.navigate("/wallet/pay")}>
              <span className="t2-wal-txicon" aria-hidden="true">
                <Icon name="add_card" />
              </span>
              <span className="t2-wal-door-title">{cliqPay ? tr("شحن الرصيد أو سداد المستحقات") : tr("شحن الرصيد")}</span>
              <Icon name="arrow_back" className="t2-wal-door-go" />
            </button>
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

        {w.error ? (
          <p className="t2-note danger">
            <Icon name="error" />
            {w.error}
          </p>
        ) : null}
        {w.done ? <p className="t2-wal-done">{w.done}</p> : null}

        {/* ── الدفتر: سطرٌ لكلِّ قيد، والإشارةُ من الخلفية ── */}
        {w.entries.length === 0 ? (
          <div className="t2-empty t2-wal-empty">
            <b>{tr("لا حركات بعد")}</b>
            <span>
              {tr("أرباحُ رحلاتك وعمولاتها واشتراكاتك تظهر هنا سطراً سطراً.")}
            </span>
          </div>
        ) : (
          <div className="t2-wal-tx">
            {w.entries.map((entry) => {
              const debit = isDebit(entry.amount);
              return (
                <div key={entry.id} className="t2-wal-txrow">
                  <span
                    className={debit ? "t2-wal-txicon" : "t2-wal-txicon ok"}
                    aria-hidden="true"
                  >
                    <Icon name={TX_ICON[entry.type]} />
                  </span>
                  <span className="t2-wal-txmain">
                    {/* **«عمولة TAXO» باسمها** كما في الشاشة القائمة */}
                    <span className="t2-wal-txtitle">
                      {entry.type === "commission"
                        ? tr("عمولة TAXO")
                        : TRANSACTION_LABEL[entry.type]}
                    </span>
                    <span className="t2-wal-txwhen">
                      {formatWhen(entry.created_at)}
                      {entry.commission_percent !== null &&
                      entry.commission_percent !== undefined ? (
                        <> · {digits(entry.commission_percent)}{tr("٪")}</>
                      ) : null}
                    </span>
                  </span>
                  <span className="t2-wal-txend">
                    <span
                      className={
                        debit ? "t2-wal-txamount" : "t2-wal-txamount ok"
                      }
                      dir="ltr"
                    >
                      {debit ? "−" : "+"}
                      {formatAmount(unsigned(entry.amount), wallet.currency)}
                    </span>
                    <span className="t2-wal-txafter">
                      {tr("الرصيد")}{" "}{formatAmount(entry.balance_after, wallet.currency)}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {w.more ? (
          <button
            type="button"
            className="t2-more t2-wal-more"
            disabled={w.busy}
            onClick={() => void w.loadMore()}
          >
            {w.busy ? "…" : tr("عرض المزيد")}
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
