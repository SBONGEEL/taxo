/** **«ادعُ واربح»** — صفحةُ الدعوة الوحيدة في تطبيق الكابتن (قرارُ المالك ٢٠٢٦-١٢-٢٢: دمجُ «أَحِلْ صديقك» و«ادعُ زبائنك» في صفحةٍ واحدة).
 *
 * **ما فيها بترتيب اللوحة** (`7yu6tAsj1W5fLAuNkpsQrY` «CaptainInvite»، وافق عليها المالك): رابطُ الكابتن وQR على الجمر وزرّا المشاركة والنسخ ·
 * ملصقُ السيارة للتنزيل (PDF من الخلفية، وصورةٌ تُرسم هنا) · النقاطُ عن كلِّ زبونٍ وشرطُها وسقفُها **من الإعدادات كما هي** · طريقةُ الدعوة
 * بسطرين · العدّادات · **ومن دعاهم وحالُهم** (سجّل / كمّل أوّل مشوار) · ومكافأةُ دعوة الكباتن النقديّة **كما كانت** إن أشعلها المالك.
 *
 * **وأربعُ قواعدَ من الصفحة القديمة باقيةٌ حرفاً:**
 * 1. **الرمزُ لاتينيٌّ بلا تحويلِ خانات** — يُنطق في مكالمةٍ ويُكتب في شاشةٍ أخرى حرفاً حرفاً.
 * 2. **ولا يُذكر مبلغٌ ولا نقاطٌ حيث لم تُحدَّد أو لم تُشعَل** — وعدٌ بما لا يُدفع أسوأُ من صمت.
 * 3. **والبرنامجان يُشرحان معاً**: الرمزُ واحد، والمكافأةُ بحسب من يسجّل به.
 * 4. **والسقفُ يُعلن قبل أن يدعو** لا بعد أن يُرفض دفعُه.
 */

import { useEffect, useState } from "react";
import { countOf, POINTS, RIDES } from "@/lib/arabic-count";

import { ApiError } from "@/api/client";
import { Stagger, StaggerItem } from "@/components/ui/Motion";
import { getMyCaptainOffers, getMyInvite, getMyReferrals, getMyStickerPdf } from "@/api/endpoints";
import type { MyInvite, MyReferrals, ReferralProgram, ReferralStage } from "@/api/types";
import { useCountryConfig } from "@/lib/config";
import { useSession } from "@/lib/session";
import { currencyLabel, digits, formatAmount } from "@/lib/utils";
import { useGoBack } from "@/lib/back";
import { qrSvg, stickerPng } from "@/lib/invite-sticker";
import { saveFile } from "@/lib/media-save";
import { Icon } from "@/taxo2";

import "@/screens/t2/account.css";
import "@/screens/t2/invite.css";
import { tr } from "@/lib/i18n";

/** أوّلُ شرطٍ ناقصٍ هو الجواب — لدعوة **كابتنٍ** (البرنامجُ النقديّ). والركّابُ حالُهم من «ادعُ واربح» نفسِها. */
function stageOf(row: ReferralStage): { text: string; tone: string } {
  if (row.rewarded) return { text: tr("وصلت المكافأة"), tone: "ok" };
  if (!row.driver_approved) return { text: tr("حسابه قيد المراجعة"), tone: "muted" };
  if (!row.has_subscription) return { text: tr("لم يشترِ اشتراكاً بعد"), tone: "muted" };
  if (row.rides_done < row.rides_required) {
    return {
      text: tr("أكمل {0} من {1}", { 0: digits(String(row.rides_done)), 1: countOf(row.rides_required, RIDES, true) }),
      tone: "muted",
    };
  }
  if (row.over_monthly_cap) return { text: tr("فوق سقف هذا الشهر — لن تُدفع"), tone: "warn" };
  return { text: tr("استحقّت — المكافأة في الطريق"), tone: "" };
}

export function ReferralsScreen() {
  const goBack = useGoBack();
  const { user } = useSession();
  const code = useCountryConfig(user?.country_code)?.currency;
  const currency = currencyLabel(code);
  const [data, setData] = useState<MyReferrals | null>(null);
  const [invite, setInvite] = useState<MyInvite | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "png" | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [inviteRules, setInviteRules] = useState<string | null>(null);

  useEffect(() => {
    getMyCaptainOffers()
      .then((mine) => setInviteRules(mine.offers.find((offer) => offer.key === "invite_captain")?.rules ?? null))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    getMyReferrals()
      .then(setData)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr("تعذّر قراءة الدعوات")));
    getMyInvite()
      .then((mine) => {
        setInvite(mine);
        if (mine.url) void qrSvg(mine.url).then(setQr).catch(() => undefined);
      })
      .catch(() => undefined);
  }, []);

  const paying = (data?.programs ?? []).filter((program) => program.enabled && Number(program.reward_amount) > 0);
  const pays = paying.length > 0;
  const cap = paying
    .map((program) => program.monthly_cap)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b)[0];
  const left = cap === undefined ? null : Math.max(0, cap - (data?.paid_this_month ?? 0));
  const link = invite?.url ?? null;
  const myCode = invite?.code || data?.code || "";
  const points = invite?.points_enabled ? invite.referral_points : 0;

  async function copy() {
    const text = link ?? myCode;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // نسخٌ فاشلٌ لا يُبلَّغ خطأً: الرمزُ معروضٌ أمامه فيقرؤه
    }
  }

  async function share() {
    if (!myCode) return;
    // **TAXO باللاتينية** (§٦٢/٢٠)، **والرابطُ معه** فيفتح تطبيقَ الراكب أو متجرَه والرمزُ مكتوب
    const text = link
      ? tr("نزّل TAXO وسجّل بكودي {0} — مشوارك الجاي معي: {1}", { 0: myCode, 1: link })
      : tr("سجّل في TAXO برمزي {0}", { 0: myCode });
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // أُلغيت المشاركة — لا شيء يُقال
      }
    }
    void copy();
  }

  async function sticker(kind: "pdf" | "png") {
    if (!invite?.url || busy) return;
    setBusy(kind);
    setSaved(null);
    try {
      const blob =
        kind === "pdf"
          ? await getMyStickerPdf()
          : await stickerPng({ name: user?.name ?? "", code: invite.code, url: invite.url, country: user?.country_code ?? "JO" });
      const folder = await saveFile(blob, `taxo-sticker-${invite.code}.${kind}`);
      setSaved(folder ? tr("حُفظ الملصق في {0}", { 0: folder }) : tr("نُزّل الملصق"));
    } catch (caught) {
      setSaved(caught instanceof ApiError ? caught.message : tr("تعذّر تنزيل الملصق"));
    } finally {
      setBusy(null);
    }
  }

  function amountOf(program: ReferralProgram) {
    return (
      <span className="t2-ref-amount">
        <span className="t2-ref-amount-num" dir="ltr">
          {formatAmount(program.reward_amount, code)}
        </span>
        <span className="t2-ref-amount-cur">{currency}</span>
      </span>
    );
  }

  const captains = (data?.referrals ?? []).filter((row) => row.referral_type === "driver");
  const riders = invite?.friends ?? [];

  return (
    <div className="t2 t2-ax">
      <div className="t2-ax-scroll">
        <div className="t2-head">
          <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={() => goBack()}>
            <Icon name="arrow_forward" />
          </button>
          <h1 className="t2-title">{tr("ادعُ واربح")}</h1>
        </div>

        {error ? (
          <p className="t2-note danger" role="alert">
            <Icon name="error" />
            {error}
          </p>
        ) : null}
        {data === null && invite === null ? (
          error ? null : (
            <div className="t2-ax-center">
              <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />
            </div>
          )
        ) : (
          <>
            {/* **الرابطُ وQR على الجمر — والنصُّ فوقه حبرٌ داكن** */}
            <section className="t2-inv-card" aria-label={tr("رابطك وكودك")}>
              {qr ? (
                <img className="t2-inv-qr" src={qr} alt={tr("كود QR لرابطك")} />
              ) : null}
              <div className="t2-inv-main">
                <p className="t2-inv-k">{tr("كودك لدعوة الركّاب والكباتن")}</p>
                <p className="t2-inv-code" dir="ltr">
                  {myCode}
                </p>
                <div className="t2-inv-acts">
                  <button type="button" className="t2-inv-act" onClick={() => void share()}>
                    <Icon name="share" />
                    {tr("شارك الرابط")}
                  </button>
                  <button type="button" className="t2-inv-act light" onClick={() => void copy()}>
                    <Icon name={copied ? "check" : "content_copy"} />
                    {copied ? tr("نُسخ") : tr("انسخ")}
                  </button>
                </div>
              </div>
            </section>

            {/* **طريقةُ الدعوة بسطرين** — قرارُ المالك */}
            <section className="t2-inv-box">
              <h2 className="t2-inv-box-title">{tr("كيف تدعو")}</h2>
              <ol className="t2-inv-steps">
                <li>
                  <span className="t2-inv-step-n">1</span>
                  {tr("شارك رابطك، أو خلّي زبونك يمسح الكود من ملصق سيارتك.")}
                </li>
                <li>
                  <span className="t2-inv-step-n">2</span>
                  {points > 0
                    ? tr("لمّا يسجّل ويكمّل أوّل مشوار مدفوع، بتاخذ {0}.", { 0: countOf(points, POINTS, true) })
                    : tr("لمّا يسجّل بكودك، بتنحسب الدعوة إلك هون.")}
                </li>
              </ol>
            </section>

            {/* **ملصقُ السيارة** — PDF وصورة */}
            {invite?.url ? (
              <section className="t2-inv-box">
                <h2 className="t2-inv-box-title">{tr("ملصق سيارتك")}</h2>
                <p className="t2-inv-box-text">{tr("اطبعه A5 والزقه على الشبّاك — فيه كودك واسمك.")}</p>
                <div className="t2-inv-row2">
                  <button type="button" className="t2-inv-btn" disabled={busy !== null} onClick={() => void sticker("pdf")}>
                    <Icon name="picture_as_pdf" />
                    {busy === "pdf" ? "…" : tr("نزّل PDF")}
                  </button>
                  <button type="button" className="t2-inv-btn" disabled={busy !== null} onClick={() => void sticker("png")}>
                    <Icon name="image" />
                    {busy === "png" ? "…" : tr("نزّل صورة")}
                  </button>
                </div>
                {saved ? <p className="t2-inv-note">{saved}</p> : null}
              </section>
            ) : null}

            {/* **النقاطُ عن كلِّ زبون** — القيمةُ والسقفُ من إعدادات النقاط كما هي، ولا رقمَ حيث لم تُشعَل */}
            {points > 0 && invite ? (
              <section className="t2-inv-box">
                <div className="t2-inv-points">
                  <span className="t2-inv-points-num" dir="ltr">
                    {digits(String(points))}
                  </span>
                  <span className="t2-inv-points-k">{tr("نقطة عن كل زبون")}</span>
                </div>
                <p className="t2-inv-box-text">
                  {tr("بعد أوّل مشوار مدفوع له، {1} كم أو أكثر، من جوّال غير جوّالك، وبحدّ {0} بالشهر.", {
                    0: digits(String(invite.monthly_referral_cap)),
                    1: digits(invite.min_ride_km),
                  })}
                </p>
              </section>
            ) : null}

            {invite ? (
              <div className="t2-inv-stats">
                <div className="t2-inv-stat">
                  <span className="t2-inv-stat-num" dir="ltr">
                    {digits(String(invite.registered))}
                  </span>
                  <span className="t2-inv-stat-k">{tr("سجّلوا بكودك")}</span>
                </div>
                <div className="t2-inv-stat">
                  <span className="t2-inv-stat-num" dir="ltr">
                    {digits(String(invite.first_ride))}
                  </span>
                  <span className="t2-inv-stat-k">{tr("كمّلوا أوّل مشوار")}</span>
                </div>
                <div className="t2-inv-stat">
                  <span className="t2-inv-stat-num" dir="ltr">
                    {digits(String(invite.points))}
                  </span>
                  <span className="t2-inv-stat-k">{tr("نقاطك من الدعوات")}</span>
                </div>
              </div>
            ) : null}

            {/* **دعوةُ الكباتن النقديّة كما كانت** — حين يدفع برنامجُها، والسقفُ قبل أن يدعو */}
            {pays && data ? (
              <>
                <h2 className="t2-section">{tr("ولدعوة الكباتن مكافأة")}</h2>
                <section className="t2-ref-programs">
                  {data.programs
                    .filter((program) => program.referral_type === "driver")
                    .map((program) => (
                      <div key={program.referral_type} className="t2-ref-program">
                        <span className="t2-ax-tile sm accent" aria-hidden="true">
                          <Icon name="local_taxi" />
                        </span>
                        <div className="t2-ref-program-main">
                          <p className="t2-ref-program-title">{tr("سجّل كابتناً")}</p>
                          <p className="t2-ref-program-cond">
                            {tr("يُعتمد حسابه ويشتري اشتراكاً ويُكمل {0}", { 0: countOf(program.required_rides, RIDES, true) })}
                          </p>
                          {Number(program.female_bonus_amount) > 0 ? (
                            <p className="t2-ref-program-bonus">
                              {tr("وإن كانت سائقةً موثَّقة:")} {formatAmount(program.female_total_amount, code)} {currency}{" "}
                              {tr("— الأساسُ وعلاوتُه معاً")}
                            </p>
                          ) : null}
                        </div>
                        {program.enabled && Number(program.reward_amount) > 0 ? (
                          amountOf(program)
                        ) : (
                          <span className="t2-ref-amount off">—</span>
                        )}
                      </div>
                    ))}
                  {cap !== undefined ? (
                    <p className={left === 0 ? "t2-ref-note warn" : "t2-ref-note"}>
                      {left === 0
                        ? tr("بلغتَ سقفَ هذا الشهر ({0}). ما يُسجَّل بعده يبقى منسوباً لك ولا يُدفع حتى الشهر القادم.", { 0: digits(String(cap)) })
                        : tr("سقفُ هذا الشهر {0} إحالات — بقي لك {1}.", { 0: digits(String(cap)), 1: digits(String(left)) })}
                    </p>
                  ) : null}
                  <p className="t2-ref-note">
                    {tr("مجموع ما وصلك:")} {formatAmount(data.total_rewarded, code)} {currency}
                  </p>
                </section>
              </>
            ) : inviteRules ? (
              <section className="t2-ax-card t2-ref-how">
                <h2 className="t2-ref-how-title">{tr("ولدعوة الكباتن")}</h2>
                <p className="t2-ref-how-text" data-testid="invite-rules">
                  {inviteRules}
                </p>
              </section>
            ) : null}

            {/* **من دعوتَهم وحالُهم** — الركّابُ بالاسم الأوّل وحدَه، والكباتنُ بمرحلتهم */}
            <section>
              <h2 className="t2-section">{tr("من دعوتَهم")}</h2>
              {riders.length === 0 && captains.length === 0 ? (
                <p className="t2-empty">{tr("لم يسجّل أحدٌ بكودك بعد.")}</p>
              ) : (
                <Stagger className="t2-ref-rows">
                  {riders.map((friend, index) => (
                    <StaggerItem key={`r${index}`} className="t2-ref-row">
                      <span className="t2-ax-tile sm" aria-hidden="true">
                        <Icon name="person" />
                      </span>
                      <span className="t2-ref-row-main">
                        <span className="t2-ref-row-stage">{friend.name || tr("راكب")}</span>
                        <span className="t2-ref-row-kind">{tr("راكب")}</span>
                      </span>
                      <span className={friend.state === "first_ride" ? "t2-inv-chip ok" : "t2-inv-chip"}>
                        {friend.state === "first_ride"
                          ? friend.points > 0
                            ? tr("كمّل أوّل مشوار · +{0}", { 0: digits(String(friend.points)) })
                            : tr("كمّل أوّل مشوار")
                          : tr("سجّل")}
                      </span>
                    </StaggerItem>
                  ))}
                  {captains.map((row) => {
                    const where = stageOf(row);
                    return (
                      <StaggerItem key={row.id} className="t2-ref-row">
                        <span className="t2-ax-tile sm" aria-hidden="true">
                          <Icon name="local_taxi" />
                        </span>
                        <span className="t2-ref-row-main">
                          <span className={where.tone ? `t2-ref-row-stage ${where.tone}` : "t2-ref-row-stage"}>{where.text}</span>
                          <span className="t2-ref-row-kind">{tr("كابتن")}</span>
                        </span>
                        {row.rewarded && row.reward_amount ? (
                          <span className="t2-ref-amount">
                            <span className="t2-ref-amount-num sm" dir="ltr">
                              {formatAmount(row.reward_amount, code)}
                            </span>
                            <span className="t2-ref-amount-cur">
                              {row.reward_currency ? currencyLabel(row.reward_currency) : currency}
                            </span>
                          </span>
                        ) : null}
                      </StaggerItem>
                    );
                  })}
                </Stagger>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
