/** **مستحقّاتُ الكبتن** — TAXO 2.0 «C21» (`design/t2-new/captain/C21-*.dc.html`) — الترحيلة `0061`، قرارُ المالك 2026-08-30.
 *
 * **ونصُّ المحجوب يقول ثلاثةً لا «حسابك مجمَّد»** (نصُّ قراره): **المبلغَ بالضبط**، **وسبيلَ السداد**، **وأن العملَ يعود فور
 * السداد**. والثلاثةُ تأتي من الخلفية ولا تخترعها الشاشة — والرابعُ الذي لا يُقال: **لماذا نشأ**، وهو في كلِّ صفٍّ برحلته.
 *
 * **ولمَ صار للدَّين شاشةٌ أصلاً**: قبل اليوم كانت عمولةُ رحلةِ الكاش تُخصم من المحفظة، فمن لا رصيدَ له **لا يُنهي رحلته** والجملةُ
 * تقول «اشحن المحفظة» **وبابُ الشحن مُلغى**. فصار المستحقُّ في جدولِه، **ولا بدّ لجدولٍ يمنع الناسَ من العمل أن يكون له وجهٌ يُقرأ**.
 *
 * **والسدادُ جزئيٌّ مقبول**: يكتب ما يستطيع ويُنقص دَينَه — **والمنعُ يُرفع عند الصفر لا قبله**، وتقوله الشاشةُ صراحةً.
 *
 * **والمنطقُ هو هو حرفاً** (الطلبان، والحقلُ يُملأ بالمجموع، و«سدّد بكليك» يفتح مطالبةً ثمّ يعيد القراءة، ومطالبةٌ معلّقةٌ تفتح
 * تفاصيلَها). **وما تغيّر طبقةُ العرض**: المجموعُ برقم C09، **والبلاغُ الموقِفُ بحافّة C12 الحمراء**، والسدادُ بطاقةٌ بحقل الدخول
 * وزرّ الجمر — **وكان زرُّه أبيضَ بلا نصٍّ في الداكن** (لونُ العلامة القديم على الإسفلت، قِيس قبل البناء).
 */

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getDebtState, listMyDebtClaims, listPaymentMethods, payDebtWithCliq } from "@/api/endpoints";
import type { DebtClaim, DriverDebtSource, DriverDebtState, PayMethod } from "@/api/types";
import { bankCardMethod, cryptoMethod } from "@/screens/t2/CardPayT2";
import { Spinner } from "@/components/ui/Feedback";
import { useGoBack } from "@/lib/back";
import { useCountryConfig } from "@/lib/config";
import { namesEdahabiaOrCib } from "@/lib/localCards";
import { cardFirst } from "@/lib/pay-order";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { notMultipleMessage, roundingUnit, unitHint } from "@/lib/rounding";
import { useSession } from "@/lib/session";
import { digits, isZeroAmount, formatAmount } from "@/lib/utils";
import { Icon } from "@/taxo2";

import "./t2/fields.css";
import "./t2/money.css"; import { tr } from "@/lib/i18n";

/** **مبلغٌ مكتوبٌ تحت حدِّ البطاقة الأدنى** — مقارنةٌ لا حساب (§14)؛ والفارغُ ليس تحته */
function belowCardFloor(amount: string, method: PayMethod): boolean {
  return method.min_amount != null && amount.trim() !== "" && Number(amount) < Number(method.min_amount);
}

// **خريطةٌ بنوعها لا `as const`** — فمصدرٌ يُضاف في الخلفية ولا اسمَ له هنا يُسقط `check:enum-coverage` بدل أن يُرسم مفتاحُه
const SOURCE_TEXT: Record<DriverDebtSource, string> = {
  ride_commission: tr("عمولة رحلة قبضتَ أجرتها نقداً"),
  // **بين المدن** (§٦٣-ج/٧) — السيارةُ كاملةً قُبضت نقداً، وعمولتُها دَينٌ كعمولة النقد
  intercity_commission: tr("عمولةُ رحلةٍ بين المدن قُبضت نقداً"),
};

export function DebtScreen() {
  const goBack = useGoBack("/account");
  const navigate = useNavigate();
  const [state, setState] = useState<DriverDebtState | null>(null);
  const [claims, setClaims] = useState<DebtClaim[]>([]);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [next, rows] = await Promise.all([getDebtState(), listMyDebtClaims()]);
    setState(next);
    setClaims(rows);
    // **الحقلُ يُملأ بالمستحقّ كلِّه** — والأغلبُ أن يسدّده كاملاً، ومن أراد
    // أقلَّ عدّله. **ولا يُقفل**: الجزئيُّ مقبولٌ بقرار المالك.
    // **و«كلُّه» هو `pay_all_amount`** (SPEC §٧٠-ج/٦): الدَّينُ مقرَّباً للأعلى إلى وحدة السوق **محسوباً في الخلفية**، والزائدُ
    // يعود إلى محفظته قيداً صريحاً عند التأكيد. ومطفأً هو `total` حرفاً — فلا يتغيّر شيءٌ في سوقٍ لم يُشعَل
    setAmount((current) => current || next.pay_all_amount);
  }, []);

  useEffect(() => {
    load().catch((caught: unknown) =>
      setError(caught instanceof ApiError ? caught.message : tr("تعذّرت القراءة")),
    );
  }, [load]);

  const pay = async () => {
    // **سوقٌ بنظام الدفع الموحّد** (الجزائر، SPEC §٨٥/٨): صفحةُ الدفع بالمبلغ نفسِه — SofizPay أوّلاً ثمّ BaridiMob — **وكليكُ لا يُعرض**؛
    // والشحنُ المؤكَّدُ يسدّد الدَّينَ في معاملته ويرفع المنعَ عند الصفر
    if (state?.pay_via === "topup") {
      navigate("/wallet/pay", { state: { amount } });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await payDebtWithCliq(amount);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر فتح المطالبة"));
    } finally {
      setBusy(false);
    }
  };

  const currency = state ? CURRENCY_LABEL[state.currency] : "";
  const pending = claims.filter((claim) => claim.status === "created");
  // **الدفعةُ مضاعفٌ لوحدة التقريب حين تكون مشتعلة** (SPEC §٧٠-ج/٦) — حوالةٌ من بنكه في سوقٍ لا كسورَ فيه، والخلفيةُ تردّ غيرَها
  const { user } = useSession();
  const unit = roundingUnit(useCountryConfig(user?.country_code));
  const unitError = notMultipleMessage(amount, unit, currency);
  // **الدفعُ بالبطاقة المصرفية** (أمرُ المالك ٢٠٢٦-١١-١١) — جوارَ كليك حيث مفتاحُه مشتعلٌ وطريقتُه معروضة؛ **وكليكُ كما هو**
  // **ومعه Whop** (٢٠٢٦-١١-١٣) — أيُّ وسيطِ بطاقةٍ مشتعلٌ في السوق؛ والطريقةُ نفسُها تُقرأ من القائمة لا من المفتاح
  const bankCardFeatures = useCountryConfig(user?.country_code)?.features;
  // **البطاقةُ أوّلاً ومقترحةً مسبقاً** حيث رتّبها المالكُ كذلك (الأردن، ٢٠٢٦-١١-١٣) — وكليكُ تحتها كما هو
  const cardOnTop = cardFirst(useCountryConfig(user?.country_code)?.payment_method_order);
  const bankCardOn = bankCardFeatures?.nowpay_card_enabled === true || bankCardFeatures?.whop_card_enabled === true ||
    bankCardFeatures?.polar_card_enabled === true;
  const [bankCard, setBankCard] = useState<PayMethod | null>(null);
  useEffect(() => {
    if (!bankCardOn) return;
    let alive = true;
    listPaymentMethods("wallet_topup")
      .then((body) => alive && setBankCard(bankCardMethod(body.methods)))
      .catch(() => alive && setBankCard(null));
    return () => {
      alive = false;
    };
  }, [bankCardOn]);
  // **الدفعُ بالعملات الرقميّة** (MoonPay Commerce، أمرُ المالك ٢٠٢٦-١١-١٤) — بمفتاحه في سوقه، وأوّلاً حيث رتّبه المالك؛ **وكليكُ كما هو**
  const cryptoOn = bankCardFeatures?.moonpay_driver_enabled === true;
  const cryptoOnTop = useCountryConfig(user?.country_code)?.crypto_first === true;
  const [crypto, setCrypto] = useState<PayMethod | null>(null);
  useEffect(() => {
    if (!cryptoOn) return;
    let alive = true;
    listPaymentMethods("wallet_topup")
      .then((body) => alive && setCrypto(cryptoMethod(body.methods)))
      .catch(() => alive && setCrypto(null));
    return () => {
      alive = false;
    };
  }, [cryptoOn]);
  const cryptoButton = (shown: boolean) =>
    shown && crypto ? (
      <>
        <button
          type="button"
          className="t2-debt-cta"
          disabled={unitError !== null || amount.trim() === ""}
          onClick={() =>
            navigate("/wallet/card-pay", { state: { purpose: "wallet_topup", crypto: true, amount: amount.trim() } })
          }
        >
          {tr("الدفع بالعملات الرقمية")}
        </button>
        <p className="t2-fld-hint">{tr("من محفظتك الرقميّة (USDC وغيرها) — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة.")}</p>
      </>
    ) : null;

  return (
    <div className="t2 t2-debt scr">
      <div className="t2-head">
        <button
          type="button"
          className="t2-back"
          aria-label={tr("رجوع")}
          onClick={() => goBack()}
        >
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("المستحقّات عليك")}</h1>
      </div>

      {error ? (
        <p className="t2-note danger" role="alert">
          <Icon name="error" fill />
          {error}
        </p>
      ) : null}
      {state === null && !error ? (
        <div className="t2-money-wait">
          <Spinner />
        </div>
      ) : null}

      {state ? (
        <>
          <section className="t2-debt-total">
            <span className="t2-debt-k">{tr("مجموع ما عليك")}</span>
            <span className="t2-debt-amount">
              <span className="t2-debt-num" dir="ltr">
                {formatAmount(state.total, state.currency)}
              </span>
              <span className="t2-debt-cur">{currency}</span>
            </span>
            {isZeroAmount(state.total) ? (
              <p className="t2-debt-clear">
                <Icon name="check_circle" fill />
                {tr("لا مستحقّات عليك.")}
              </p>
            ) : null}
            {/* **السقفُ يُقال قبل أن يُبلغ** (§٧٦-ع/٥): كان `ceiling` يصل ولا يُرسم، فيعرف الكبتنُ أنّ استقباله توقّف
                ولا يعرف عند أيِّ رقم. ومحجوباً يقول البلاغُ تحته ما يلزم، فلا يُكرَّر. و`null` = لا سقفَ مضبوط، فلا سطر */}
            {state.ceiling !== null && !state.blocked ? (
              <p className="t2-debt-ceiling">
                {tr("سقفُ ما يُسمح أن يتراكم عليك:")}{" "}
                <span dir="ltr">{formatAmount(state.ceiling, state.currency)}</span> {currency}
                {tr(" — إن تجاوزه توقّف استقبال الطلبات حتى تسدّده كاملاً.")}
              </p>
            ) : null}
          </section>

          {/* **نصُّ المحجوب — ثلاثةٌ في فقرةٍ واحدة، لا «حسابك مجمَّد»** */}
          {state.blocked ? (
            <section className="t2-debt-alarm" role="alert">
              <div className="t2-debt-alarm-head">
                <span className="t2-debt-alarm-icon" aria-hidden="true">
                  <Icon name="lock" />
                </span>
                <h2 className="t2-debt-alarm-title">{tr("استقبال الطلبات موقوف")}</h2>
              </div>
              <p className="t2-debt-alarm-body">
                {tr("عليك")}{" "}{formatAmount(state.total, state.currency)} {currency}{" "}{tr("من عمولة رحلات قبضتَ أجرتها نقداً.")}

                {state.pay_via === "topup" ? (
                  <>
                    {" "}
                    {namesEdahabiaOrCib(user?.country_code)
                      ? tr("سدّده من «سدّد الآن» بالبطاقة الذهبية أو CIB، أو بتحويل BaridiMob.")
                      : // **«الذهبية أو CIB» وBaridiMob للجزائر وحدَها** (قرارُ المالك ٢٥/١٢)
                        tr("سدّده من «سدّد الآن» ببطاقة بنكية أو بإحدى طرق الدفع في سوقك.")}
                  </>
                ) : state.cliq_alias ? (
                  <>
                    {" "}
                    {tr("حوّل المبلغ بكليك إلى")}{" "}
                    <b dir="ltr" className="t2-debt-alias">
                      {state.cliq_alias}
                    </b>{" "}
                    {tr("ثم أكّد من الزرّ أدناه.")}
                  </>
                ) : (
                  tr(" تواصل مع الإدارة لسداده — لم يُضبط حساب كليك لسوقك بعد.")
                )}{" "}
                <b>{tr("ويعود العمل فور وصول السداد كاملاً.")}</b>
              </p>
              {/* **والجزئيُّ يُقال بعينه** فلا ينتظر رفعاً لا يأتي */}
              <p className="t2-debt-alarm-fine">
                {tr("السداد الجزئيّ مقبول ويُنقص المبلغ، لكن الاستقبال لا يعود إلا عند بلوغه صفراً.")}

              </p>
            </section>
          ) : null}

          {!isZeroAmount(state.total) ? (
            <section className="t2-debt-pay">
              <label className="t2-fld-label" htmlFor="debt-amount">
                {tr("كم تريد أن تسدّد الآن؟")}
              </label>
              {/* **«سدّد كلَّه» بلاطةُ ورقة السحب نفسُها** (`t2-wds-tile`) — حين يُشعَل التقريبُ وحدَه: رقمُها `pay_all_amount` كما
                  حسبته الخلفية (الدَّينُ مقرَّباً للأعلى)، **وتعيد الحقلَ إليه** إن عدّله. ومطفأً الحقلُ يُملأ بالمستحقّ كما كان */}
              {unit !== null ? (
                <div className="t2-wds-quick">
                  <button
                    type="button"
                    aria-pressed={amount === state.pay_all_amount}
                    onClick={() => setAmount(state.pay_all_amount)}
                    className="t2-wds-tile"
                  >
                    <span className="t2-wds-tile-k">{tr("سدّد كلَّه")}</span>
                    <span className="t2-wds-tile-v">
                      <span className="t2-wds-tile-num" dir="ltr">
                        {formatAmount(state.pay_all_amount, state.currency)}
                      </span>{" "}
                      <span className="t2-wds-tile-cur">{currency}</span>
                    </span>
                  </button>
                </div>
              ) : null}
              <input
                id="debt-amount"
                className="t2-fld on-card t2-debt-input"
                dir="ltr"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
              {unitError ? (
                <p className="t2-note danger" role="alert">
                  <Icon name="error" fill />
                  {unitError}
                </p>
              ) : unit !== null ? (
                <p className="t2-fld-hint">
                  {unitHint(unit, currency)}
                  {state.pay_all_amount !== state.total
                    ? tr(" — و«سدّد كلَّه» مقرَّبٌ للأعلى، والفرقُ يعود إلى محفظتك قيداً صريحاً عند التأكيد.")
                    : ""}
                </p>
              ) : null}
              {state.pay_via === "topup" ? (
                <p className="t2-fld-hint">
                  {namesEdahabiaOrCib(user?.country_code)
                    ? tr("تُفتح صفحة الدفع: البطاقة الذهبية أو CIB أوّلاً، ثم تحويل BaridiMob. يُخصم المبلغ من مستحقّاتك فور تأكيد الدفع، ويعود استقبال الطلبات حين تبلغ صفراً.")
                    : tr("تُفتح صفحة الدفع بطرق سوقك (بطاقة بنكية أو غيرها). يُخصم المبلغ من مستحقّاتك فور تأكيد الدفع، ويعود استقبال الطلبات حين تبلغ صفراً.")}
                </p>
              ) : (
                <p className="t2-fld-hint">
                  {tr("تُفتح مطالبة بكليك، تحوّل المبلغ إلى الحساب المكتوب فيها، ثم يراجعها مشرف خلال")}{" "}
{digits(String(state.review_min_minutes))}{" "}{tr("إلى")}{" "}
                  {digits(String(state.review_max_minutes))}{" "}{tr("دقائق.")}
                </p>
              )}
              {cryptoButton(cryptoOnTop && state.pay_via !== "topup")}
              {/* **البطاقةُ أوّلاً حيث رتّبها المالك** — والترتيبُ وحدَه يتغيّر، والزرّان هما هما */}
              {cardOnTop ? (
                <>
              {state.pay_via !== "topup" && bankCard && belowCardFloor(amount, bankCard) ? (
                // **أقلُّ دفعٍ بالبطاقة** (قرارُ المالك ٢٠٢٦-١١-١١، حدُّ الطريقة من اللوحة) — تحتَه لا زرَّ بطاقة، ويُقال لماذا
                <p className="t2-fld-hint">{tr("أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.", { 0: formatAmount(bankCard.min_amount ?? "", state?.currency), 1: currency })}</p>
              ) : state.pay_via !== "topup" && bankCard ? (
                <>
                  <button
                    type="button"
                    className="t2-debt-cta"
                    disabled={unitError !== null || amount.trim() === ""}
                    onClick={() =>
                      navigate("/wallet/card-pay", { state: { purpose: "wallet_topup", amount: amount.trim() } })
                    }
                  >
                    {tr("الدفع بالبطاقة المصرفية")}
                  </button>
                  <p className="t2-fld-hint">
                    {tr("ببطاقتك البنكيّة — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة.")}
                  </p>
                </>
              ) : null}
                </>
              ) : null}
              <button
                type="button"
                className="t2-debt-cta"
                onClick={() => void pay()}
                disabled={busy || (state.pay_via !== "topup" && !state.cliq_alias) || unitError !== null}
              >
                {busy ? tr("جارٍ…") : state.pay_via === "topup" ? tr("سدّد الآن") : tr("سدّد بكليك")}
              </button>
              {cardOnTop ? null : (
                <>
              {state.pay_via !== "topup" && bankCard && belowCardFloor(amount, bankCard) ? (
                // **أقلُّ دفعٍ بالبطاقة** (قرارُ المالك ٢٠٢٦-١١-١١، حدُّ الطريقة من اللوحة) — تحتَه لا زرَّ بطاقة، ويُقال لماذا
                <p className="t2-fld-hint">{tr("أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.", { 0: formatAmount(bankCard.min_amount ?? "", state?.currency), 1: currency })}</p>
              ) : state.pay_via !== "topup" && bankCard ? (
                <>
                  <button
                    type="button"
                    className="t2-debt-cta"
                    disabled={unitError !== null || amount.trim() === ""}
                    onClick={() =>
                      navigate("/wallet/card-pay", { state: { purpose: "wallet_topup", amount: amount.trim() } })
                    }
                  >
                    {tr("الدفع بالبطاقة المصرفية")}
                  </button>
                  <p className="t2-fld-hint">
                    {tr("ببطاقتك البنكيّة — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة.")}
                  </p>
                </>
              ) : null}
                </>
              )}
              {cryptoButton(!cryptoOnTop && state.pay_via !== "topup")}
              {state.pay_via !== "topup" && !state.cliq_alias ? (
                <p className="t2-debt-warn">
                  {tr("لم يُضبط حساب كليك لسوقك بعد — تواصل مع الإدارة.")}
                </p>
              ) : null}
            </section>
          ) : null}

          {pending.length > 0 ? (
            <>
              <h2 className="t2-section">{tr("مطالبة بانتظار التأكيد")}</h2>
              <div className="t2-debt-list">
                {pending.map((claim) => (
                  <button
                    key={claim.id}
                    type="button"
                    className="t2-debt-claim"
                    onClick={() => navigate(`/debt/cliq/${claim.id}`)}
                  >
                    <span className="t2-debt-claim-icon" aria-hidden="true">
                      <Icon name="schedule" />
                    </span>
                    <span className="t2-debt-claim-amount">
                      <span dir="ltr">{formatAmount(claim.amount, claim.currency)}</span>{" "}
                      {CURRENCY_LABEL[claim.currency]}
                    </span>
                    <span className="t2-debt-claim-open">{tr("افتح التفاصيل")}</span>
                    <Icon name="chevron_left" className="t2-debt-claim-go" />
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {(state.rows ?? []).length > 0 ? (
            <>
              <h2 className="t2-section">{tr("ممّ نشأت")}</h2>
              <div className="t2-debt-list">
                {state.rows.map((row) => (
                  <div key={row.id} className="t2-debt-row">
                    <span className="t2-debt-row-k">{SOURCE_TEXT[row.source]}</span>
                    <span dir="ltr" className="t2-debt-row-v">
                      {formatAmount(row.amount, row.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
