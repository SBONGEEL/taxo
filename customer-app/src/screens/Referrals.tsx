/** «ادعُ صديقك» — TAXO 2.0 «R25» (`design/t2-new/rider/R25-referrals.dc.html` · `R25b-…`)، **في المظهرين والنسائيّ** —
 *  رمزي ومن سجّل به (SPEC §9.1، تعميمُ 12-ح). **والرمزُ في بطاقة الرصيد من R11 بعينها** (الحبرُ وشريطاه وزرّا الجمر والحافّة).
 *
 * **وهي نسخةٌ من شاشة تطبيق الكبتن لا اشتقاقٌ ثانٍ** — كـ`BottomNav` بالضبط:
 * التطبيقان يتقاسمان نظامَ تصميمٍ واحداً، وشاشتان تُبنيان مرتين تفترقان أوّلَ
 * قيمةٍ تُعدَّل في إحداهما. والفرقُ بينهما نصّانِ لا أكثر: العنوان، ونصُّ
 * المشاركة.
 *
 * **وأربعُ قواعدَ فيها تحمل قراراتٍ لا تفاصيلَ عرض:**
 *
 * 1. **الرمزُ لاتينيٌّ بحروفٍ متباعدة**: يُنطق في مكالمةٍ ويُكتب في شاشةٍ أخرى
 *    حرفاً حرفاً — والخاناتُ في هذا التطبيق لاتينيةٌ أصلاً بالعُرف.
 * 2. **ولا يُذكر مبلغٌ حيث لم يُحدَّد**: `reward_amount === 0` تعني «لم يقرّره
 *    أحدٌ بعد» لا «صفراً» — ووعدٌ بمالٍ لم يُقرَّر يُقرأ خُلفاً للوعد يومَ لا يصل.
 * 3. **والبرنامجان يُشرحان معاً** (شرطُ المالك الثاني بحرفه): الرمزُ يعمل مع
 *    الاثنين، والمكافأةُ تختلف بحسب من يسجّل به — **فمن يدعو سائقاً لا يُفاجأ
 *    بمبلغٍ غير الذي توقّعه**.
 * 4. **والسقفُ يُعلن قبل أن يدعو لا بعد أن يُرفض دفعُه** (شرطُه الثالث)، ومن
 *    تجاوز يرى إحالتَه **مسجَّلةً وموسومةً** بأنها فوقه — لا صمتَ ولا رقمٌ يختفي.
 */

import { useEffect, useState } from "react";
import { countOf, RIDES } from "@/lib/arabic-count";

import { ApiError } from "@/api/client";
import { getMyReferrals, getMyRiderOffers } from "@/api/endpoints";
import { shareInvite } from "@/lib/invite";
import type { MyReferrals, ReferralProgram, ReferralStage } from "@/api/types";
import { useGoBack } from "@/lib/back";
import { useCountryConfig } from "@/lib/config";
import { useSession } from "@/lib/session";
import { currencyLabel, formatAmount, formatMoney } from "@/lib/utils";
import { BlankT2, NoteT2, SubHeadT2 } from "@/screens/t2/KitT2";
import { Icon } from "@/taxo2";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css"; import { tr } from "@/lib/i18n";

/** أوّلُ شرطٍ ناقصٍ هو الجواب — وسردُ الثلاثة يخفي المطلوبَ الآن. والنبرةُ معناه: نجاحٌ · انتظار · تنبيه · حبر. */
function stageOf(row: ReferralStage): { text: string; tone: "ok" | "muted" | "warn" | "ink" } {
  if (row.rewarded) return { text: tr("وصلت المكافأة"), tone: "ok" };
  if (row.referral_type === "driver") {
    if (!row.driver_approved) {
      return { text: tr("حسابه قيد المراجعة"), tone: "muted" };
    }
    if (!row.has_subscription) {
      return { text: tr("لم يشترِ اشتراكاً بعد"), tone: "muted" };
    }
  }
  if (row.rides_done < row.rides_required) {
    return {
      text: tr("أكمل {0} من {1}", { 0: row.rides_done, 1: countOf(row.rides_required, RIDES, true) }),
      tone: "muted",
    };
  }
  // **فوق السقف يُقال، لا يُصمت عنه**: «مستحقّة ولن تُدفع» حقيقةٌ يملكها صاحبُها
  if (row.over_monthly_cap) {
    return { text: tr("فوق سقف هذا الشهر — لن تُدفع"), tone: "warn" };
  }
  return { text: tr("استحقّت — المكافأة في الطريق"), tone: "ink" };
}

/** **المبلغُ بخطّين كما في R06**: الرقمُ بخطّ الأرقام، والعملةُ صغيرةً خافتة — والرقمُ من الخلفية كما وصل. */
function Amount({ value, currency, off = false }: { value: string; currency: string; off?: boolean }) {
  return (
    <span className={off ? "t2-amt off" : "t2-amt"}>
      <span dir="ltr" className="t2-num">
        {formatAmount(value, currency)}
      </span>
      <span className="t2-amt-cur">{currencyLabel(currency)}</span>
    </span>
  );
}

export function ReferralsScreen() {
  const goBack = useGoBack("/account");
  const { user } = useSession();
  // **عملةُ دولة الحساب من `/config`** لا من شرطٍ بدولتين (SPEC §٧٣-ج/١٢)
  const currency = useCountryConfig(user?.country_code)?.currency;
  const [data, setData] = useState<MyReferrals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // **شروطُ الدعوة الحيّة من لوحة العروض** (أمرُ المالك ١٢/١٢ — إعادةُ الدعوات بلا نقد): «ادعُ صديقاً» كما حرّره المالك — لا نصٌّ
  // مكتوبٌ هنا يبلى حين تتغيّر القيمة. وما لم يكن العرضُ فعّالاً في دولة الحساب يبقى «كيف تعمل» العامّ.
  const [inviteRules, setInviteRules] = useState<string | null>(null);
  useEffect(() => {
    getMyRiderOffers()
      .then((mine) => setInviteRules(mine.offers.find((offer) => offer.key === "invite_friend")?.rules ?? null))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    getMyReferrals()
      .then(setData)
      .catch((caught) =>
        setError(
          caught instanceof ApiError ? caught.message : tr("تعذّر قراءة الإحالات"),
        ),
      );
  }, []);

  // **شرطان لا شرط** — نفسُ `referrals.policy_for(...).pays` في الخلفية
  const paying = (data?.programs ?? []).filter(
    (program) => program.enabled && Number(program.reward_amount) > 0,
  );
  const pays = paying.length > 0;

  // **والسقفُ يُقرأ من البرنامج الذي يدفع**، وإن دفع الاثنان فأصغرُهما هو
  // القيدُ الفعليّ — وعرضُ الأوسع يَعِد بما لا يُدفع
  const cap = paying
    .map((program) => program.monthly_cap)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b)[0];
  const left =
    cap === undefined ? null : Math.max(0, cap - (data?.paid_this_month ?? 0));

  async function copy() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // نسخٌ فاشلٌ لا يُبلَّغ خطأً: الرمزُ معروضٌ أمامه فيقرؤه
    }
  }

  async function share() {
    if (!data) return;
    // **الرسالةُ تحمل رابطَ الدعوة** (أمرُ المالك ٢٠٢٦-١١-٠٨) — يفتح التطبيقَ ورمزُه مكتوب، أو المتجرَ ورمزُه معه
    const outcome = await shareInvite(data.code);
    if (outcome === "copied") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  function amountOf(program: ReferralProgram) {
    return <Amount value={program.reward_amount} currency={currency ?? ""} />;
  }

  return (
    <div className="t2 t2-page pb-nav">
      <SubHeadT2 title={tr("ادعُ صديقك")} onBack={goBack} />

      {error ? (
        <NoteT2 tone="danger" lead>
          {error}
        </NoteT2>
      ) : null}

      {data === null ? null : (
        <>
          <section className="t2-balance">
            <span className="t2-stripe a" aria-hidden="true" />
            <span className="t2-stripe b" aria-hidden="true" />
            <div className="t2-balance-label">{tr("رمز الدعوة الخاص بك")}</div>
            <div dir="ltr" className="t2-code-value">
              {data.code}
            </div>
            <div className="t2-balance-actions">
              <button type="button" className="t2-btn ember" onClick={() => void copy()}>
                <Icon name={copied ? "check" : "content_copy"} />
                {copied ? tr("نُسخ") : tr("انسخ")}
              </button>
              <button type="button" className="t2-btn ghost" onClick={() => void share()}>
                <Icon name="ios_share" />
                {tr("شارك")}
              </button>
            </div>
          </section>

          {pays ? (
            <>
              <div className="t2-section">{tr("رمزك واحدٌ، والمكافأةُ بحسب من يسجّل به")}</div>
              <div className="t2-list t2-sgroup">
                {data.programs.map((program) => {
                  const active = program.enabled && Number(program.reward_amount) > 0;
                  const isDriver = program.referral_type === "driver";
                  return (
                    <div key={program.referral_type} className="t2-prog">
                      <span className="t2-badge">
                        <Icon name={isDriver ? "local_taxi" : "person"} />
                      </span>
                      <div className="t2-prog-main">
                        <p className="t2-prog-title">{isDriver ? tr("سجّل كابتناً") : tr("سجّل راكباً")}</p>
                        <p className="t2-prog-cond">
                          {isDriver
                            ? tr("يُعتمد حسابه ويشتري اشتراكاً ويُكمل {0}", { 0: countOf(program.required_rides, RIDES, true) })
                            : tr("يُكمل {0}", { 0: countOf(program.required_rides, RIDES, true) })}
                        </p>
                        {/* **العلاوةُ بجانب الأساس بجملةٍ تقول المُحصَّل** */}
                        {isDriver && Number(program.female_bonus_amount) > 0 ? (
                          <p className="t2-prog-bonus">
                            {tr("وإن كانت سائقةً موثَّقة:")}{" "}{formatMoney(program.female_total_amount, currency)}{" "}{tr("— الأساسُ وعلاوتُه معاً")}

                          </p>
                        ) : null}
                      </div>
                      {active ? amountOf(program) : <span className="t2-amt off">—</span>}
                    </div>
                  );
                })}
              </div>

              {/* **السقفُ قبل أن يدعو** — شرطُ المالك الثالث بحرفه */}
              {cap !== undefined ? (
                <NoteT2 tone={left === 0 ? "warn" : "plain"}>
                  {left === 0
                    ? tr("بلغتَ سقفَ هذا الشهر ({0}). ما يُسجَّل بعده يبقى منسوباً لك ولا يُدفع حتى الشهر القادم.", { 0: cap })
                    : tr("سقفُ هذا الشهر {0} دعوات — بقي لك {1}.", { 0: cap, 1: left })}
                </NoteT2>
              ) : null}

              <NoteT2 tone="plain">{tr("مجموع ما وصلك:")}{" "}{formatMoney(data.total_rewarded, currency)}</NoteT2>
            </>
          ) : (
            <>
              <div className="t2-section">{tr("كيف تعمل")}</div>
              {inviteRules ? (
                <p className="t2-howto" data-testid="invite-rules">
                  {inviteRules}
                </p>
              ) : (
                <p className="t2-howto">
                  {tr("شارك رمزك مع من تدعوه، فيكتبه عند التسجيل. وتُسجَّل الدعوةُ في حسابك من الآن — والمكافأةُ تُعلن هنا متى حُدِّدت.")}

                </p>
              )}
            </>
          )}

          <div className="t2-section">{tr("من سجّل برمزك")}</div>
          {data.referrals.length === 0 ? (
            <BlankT2 icon="group" title={tr("لم يسجّل أحدٌ برمزك بعد")} />
          ) : (
            <div className="t2-list">
              {data.referrals.map((row) => {
                const where = stageOf(row);
                return (
                  <div key={row.id} className="t2-ref">
                    <span className="t2-badge">
                      <Icon name={row.referral_type === "driver" ? "local_taxi" : "person"} />
                    </span>
                    <div className="t2-ref-main">
                      <p className={`t2-ref-stage ${where.tone}`}>{where.text}</p>
                      <p className="t2-ref-who">{row.referral_type === "driver" ? tr("كابتن") : tr("راكب")}</p>
                    </div>
                    {row.rewarded && row.reward_amount ? (
                      <Amount value={row.reward_amount} currency={row.reward_currency ?? currency ?? ""} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
