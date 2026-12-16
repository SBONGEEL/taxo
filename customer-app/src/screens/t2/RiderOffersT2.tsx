/** **«عروضي»** (أمرُ المالك ٢٠٢٦-١١-٢٤ السادس، SPEC §١١٤-د) — عروضٌ تنطبق بلا رمز، وكوبوناتُ المحلّات الشريكة، وشارةُ «راكب مميّز».
 *
 * **الأرقامُ كما تصل** من `GET /rider-offers`؛ **وعرضٌ بلا قيمةٍ مضبوطةٍ لا يصل أصلاً** — فلا يرى الراكبُ رقماً لم يقرّه المالك.
 * وزرُّ المحفظة لا يُرسم حيث لا شيءَ يُعرض.
 *
 * **وإعادةُ ترتيبها** (أمرُ المالك ٢٠٢٦-١٢-١٤ مساءً، البند ٤ — «متداخلة وغير منظّمة»): صفحةُ جذرِ تبويبٍ كبقيّة الجذور (`t2 t2-page
 * pb-nav`: حيّزُ شريط الحالة أعلى وحيّزُ الشريط العائم أسفل)، **وأقسامٌ بترتيبٍ ثابت** — حالتُك · خصوماتُك · مزايا حسابك · كوبوناتُ
 * المحلّات · ما انتهى (مطويّاً) — **وكلُّ عرضٍ بطاقةٌ واحدة**: أيقونتُه واسمُه وحالُه، ثمّ قيمتُه، ثمّ شرطُه، ثمّ كيف يُطبَّق، ثمّ زرُّه.
 * **ولا يُكتب الخصمُ مرّتين**: كان سطرٌ مركّبٌ يُعاد في الشرط تحته.
 */

import { useCallback, useEffect, useState } from "react";
import { countOf, MINUTES, RIDES } from "@/lib/arabic-count";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getMyRiderOffers, registerWomenInterest, type MyRiderOffers } from "@/api/endpoints";
import { LoaderT2, NoteT2 } from "@/screens/t2/KitT2";
import { tr } from "@/lib/i18n";
import { useCountryConfig } from "@/lib/config";
import { useSession } from "@/lib/session";
import { DISPLAY_LOCALE, digits, formatMoney } from "@/lib/utils";
import "@/taxo2";
import "./t2.css";
import "./offers.css";
import { Icon } from "@/taxo2";

type Offer = MyRiderOffers["offers"][number];
type Coupon = MyRiderOffers["coupons"][number];

/** شارةُ «راكب مميّز» من لوحة العروض — تُرسم في بطاقة الحال مع تقدّمه، لا بطاقةً ثانية */
const DISTINGUISHED = "distinguished_rider";
/** «سجّلي اهتمامكِ» — بطاقتُها بزرّها، لا سطراً ثانياً من اللوحة */
const WOMEN_INTEREST = "women_interest";
/** **«ينتهي قريباً»** حين يبقى أقلُّ من ثلاثة أيّام */
const SOON_MS = 3 * 24 * 60 * 60 * 1000;

/** **من أيقونات TAXO المرسومة وحدها** (`taxo2/glyphsC.ts`) — اسمٌ خارجها يُرسم نصّاً (رُئي على S21: «workspace_premium») */
const OFFER_ICON: Record<string, string> = {
  first_two_rides: "redeem",
  invite_friend: "share",
  quiet_hours: "schedule",
  page_code: "sell",
  stamp_card: "check_circle",
  ride_for_other: "person",
  female_first: "woman",
  founder_badge: "star",
};

/** **العروضُ وحالُ طلبها** — الصفحةُ تقول «جارٍ التحميل» و«تعذّر… أعد المحاولة» (`design/TAXO-UI-RULES.md` §٦)، **ولا صفحةَ بعنوانٍ وحده**:
 * كان الخطأُ يُبلع (`catch(() => undefined)`) فتبقى «عروضي» عنواناً فوق فراغٍ إلى الأبد — قِيس على S21 في وضع الضيف ١٥/١٢. */
function useRiderOffersState() {
  const [data, setData] = useState<MyRiderOffers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getMyRiderOffers()
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr("تعذّر تحميلُ العروض")))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  return { data, error, loading, reload: load };
}

/** زرُّ المحفظة لا يُرسم حيث لا شيءَ يُعرض — وخطؤه صامتٌ بقصد: الصفحةُ هي التي تقوله */
function useRiderOffers(): MyRiderOffers | null {
  return useRiderOffersState().data;
}

function hasAnything(data: MyRiderOffers | null): boolean {
  return (
    data !== null &&
    (data.premium || data.offers.length > 0 || data.coupons.length > 0 || data.premium_after_rides !== null || Boolean(data.women_interest_open))
  );
}

export function RiderOffersButton() {
  const navigate = useNavigate();
  const data = useRiderOffers();
  if (!hasAnything(data)) return null;
  return (
    <button type="button" className="t2-btn ghost" onClick={() => navigate("/offers")}>
      {/* **بطاقةُ سعر** لا تذكرة — كانت أيقونةَ «باقاتي» و«بطاقة TAXO» نفسَها (أمرُ المالك ١٦/١٢، ١) */}
      <Icon name="sell" />
      <span>{tr("عروضي")}</span>
    </button>
  );
}

/** **النسبةُ كما يقرؤها الناس** — «20» لا «20.000» (القيمةُ تصل `NUMERIC` بثلاث خانات). */
function percentText(value: string): string {
  return digits(String(Number(value)));
}

function dayMonth(iso: string): string {
  return digits(new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" }));
}

function ended(iso: string | null | undefined, now: number): boolean {
  return Boolean(iso) && new Date(iso as string).getTime() <= now;
}

/** **حالُ العرض في كلمة** — متاح، أو «ينتهي {يوم}» حين يقترب، أو «انتهى». */
function OfferChip({ endsAt, now }: { endsAt: string | null | undefined; now: number }) {
  if (ended(endsAt, now)) return <span className="t2-chip">{tr("انتهى")}</span>;
  if (endsAt && new Date(endsAt).getTime() - now < SOON_MS) {
    return <span className="t2-chip warn">{tr("ينتهي {0}", { 0: dayMonth(endsAt) })}</span>;
  }
  return <span className="t2-chip ok">{tr("متاح")}</span>;
}

/** **زرُّ كلِّ عرضٍ إلى حيث يُستعمل** — الدعوةُ إلى صفحة الدعوات، وما سواها إلى طلب مشوار. */
function offerAction(key: string | null | undefined): { label: string; to: string } {
  if (key === "invite_friend") return { label: tr("ادعُ صديقاً"), to: "/account/referrals" };
  if (key === "ride_for_other") return { label: tr("اطلب لشخصٍ آخر"), to: "/" };
  return { label: tr("اطلب مشواراً"), to: "/" };
}

function DiscountCard({ offer, currency, now, closed }: { offer: Offer; currency: string | undefined; now: number; closed: boolean }) {
  const navigate = useNavigate();
  const action = offerAction(offer.key);
  const value =
    offer.discount_type === "percent"
      ? tr("خصم {0}٪", { 0: percentText(offer.discount_value) })
      : tr("خصم {0}", { 0: formatMoney(offer.discount_value, currency) });
  // **العنوانُ الفرعيُّ لا يُعاد** حين يقول ما يقوله الشرطُ نفسُه
  const subtitle = offer.subtitle && offer.subtitle !== offer.rules ? offer.subtitle : null;
  return (
    <article className="ro-card" data-testid="rider-offer">
      <div className="ro-top">
        <span className="t2-badge offer">
          <Icon name={OFFER_ICON[offer.key ?? ""] ?? "sell"} />
        </span>
        <div className="ro-name">
          <h3 className="ro-title">{offer.label}</h3>
          {subtitle ? <p className="ro-sub">{subtitle}</p> : null}
        </div>
        <OfferChip endsAt={offer.ends_at} now={now} />
      </div>
      <div className="ro-value">
        <span className="ro-value-num">{value}</span>
        {offer.max_discount ? <span className="ro-value-cap">{tr("حتى {0}", { 0: formatMoney(offer.max_discount, currency) })}</span> : null}
      </div>
      {offer.rules ? (
        <div className="ro-cond">
          <span className="ro-cond-label">{tr("الشرط")}</span>
          <p className="ro-cond-text">{offer.rules}</p>
        </div>
      ) : null}
      <p className="ro-how">
        <Icon name="help" />
        {/* **لا وعدَ قبل القبول** (البند ٤): خصمُ اللوحة يُطبَّق حين يقبل كابتنٌ مشارك */}
        <span>
          {offer.on_accept ? tr("يُطبَّق عند قبول كابتنٍ مشارك — خصمٌ واحدٌ في المشوار") : tr("يُطبَّق تلقائيّاً — ولا يجتمع مع رمزٍ آخر")}
          {offer.ends_at && !closed ? ` · ${tr("حتى {0}", { 0: dayMonth(offer.ends_at) })}` : ""}
        </span>
      </p>
      {closed ? null : (
        <button type="button" className="t2-btn ember ro-go" onClick={() => navigate(action.to)}>
          {action.label}
        </button>
      )}
    </article>
  );
}

function BadgeCard({ offer, now }: { offer: Offer; now: number }) {
  return (
    <article className="ro-card" data-testid="rider-badge">
      <div className="ro-top">
        <span className="t2-badge ok">
          <Icon name={OFFER_ICON[offer.key ?? ""] ?? "shield"} />
        </span>
        <div className="ro-name">
          <h3 className="ro-title">{offer.label}</h3>
          {offer.subtitle ? <p className="ro-sub">{offer.subtitle}</p> : null}
        </div>
        <OfferChip endsAt={offer.ends_at} now={now} />
      </div>
      {offer.rules ? (
        <div className="ro-cond">
          <span className="ro-cond-label">{tr("الشرط")}</span>
          <p className="ro-cond-text">{offer.rules}</p>
        </div>
      ) : null}
    </article>
  );
}

/** **«راكب مميّز»** — حالُه وتقدّمُه وشرطُه في بطاقةٍ واحدة. */
function PremiumCard({ data, board }: { data: MyRiderOffers; board: Offer | undefined }) {
  const need = data.premium_after_rides;
  const done = data.completed_rides;
  const share = need ? Math.min(100, Math.round((done / need) * 100)) : 100;
  return (
    <article className="ro-card" data-testid="premium-badge">
      <div className="ro-top">
        <span className="t2-badge ok">
          <Icon name="star" />
        </span>
        <div className="ro-name">
          <h3 className="ro-title">{board?.label ?? tr("راكب مميّز")}</h3>
          <p className="ro-sub">{board?.subtitle ?? tr("أولويّةٌ في المطابقة مع الكباتن.")}</p>
        </div>
        {data.premium ? <span className="t2-chip ok">{tr("مفعّلة")}</span> : <span className="t2-chip">{tr("قيد التقدّم")}</span>}
      </div>
      {!data.premium && need !== null ? (
        <>
          <div className="ro-progress" role="progressbar" aria-valuemin={0} aria-valuemax={need} aria-valuenow={Math.min(done, need)}>
            <span className="ro-progress-fill" style={{ width: `${share}%` }} />
          </div>
          <p className="ro-progress-text">
            {tr("بعد {0} مكتملة — أكملت {1}", {
              0: countOf(need, RIDES, true),
              1: digits(String(done)),
            })}
          </p>
        </>
      ) : null}
      {board?.rules ? (
        <div className="ro-cond">
          <span className="ro-cond-label">{tr("الشرط")}</span>
          <p className="ro-cond-text">{board.rules}</p>
        </div>
      ) : null}
    </article>
  );
}

/** **«سجّلي اهتمامكِ بكابتنة»** — والخدمةُ «قريباً»؛ يصلها إشعارٌ حين تعمل (لوحةُ العروض ١٢/١٢). */
function WomenInterest({ registered }: { registered: boolean }) {
  const [done, setDone] = useState(registered);
  const [busy, setBusy] = useState(false);
  return (
    <article className="ro-card" data-testid="women-interest">
      <div className="ro-top">
        <span className="t2-badge women">
          <Icon name="woman" />
        </span>
        <div className="ro-name">
          <h3 className="ro-title">{tr("سجّلي اهتمامكِ بكابتنة")}</h3>
          <p className="ro-sub">{tr("خدمةُ الكابتنة قريباً — نُخبركِ حين تبدأ.")}</p>
        </div>
        {done ? <span className="t2-chip ok">{tr("مسجَّلة")}</span> : null}
      </div>
      {done ? (
        <p className="ro-how">
          <Icon name="notifications" />
          <span>{tr("سجّلناكِ — يصلكِ إشعارٌ حين تبدأ الخدمة.")}</span>
        </p>
      ) : (
        <button
          type="button"
          className="t2-btn ember ro-go"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            registerWomenInterest()
              .then(() => setDone(true))
              .catch(() => undefined)
              .finally(() => setBusy(false));
          }}
        >
          {tr("سجّليني")}
        </button>
      )}
    </article>
  );
}

function CouponCard({ coupon, now }: { coupon: Coupon; now: number }) {
  const [copied, setCopied] = useState(false);
  const code = coupon.coupon_code;
  return (
    <article className="ro-card" data-testid="partner-coupon">
      <div className="ro-top">
        <span className="t2-badge">
          <Icon name="receipt_long" />
        </span>
        <div className="ro-name">
          <h3 className="ro-title">{coupon.title}</h3>
          <p className="ro-sub">
            {coupon.shop_name}
            {coupon.shop_area ? ` · ${coupon.shop_area}` : ""}
          </p>
        </div>
        <OfferChip endsAt={coupon.valid_until} now={now} />
      </div>
      {coupon.details ? <p className="ro-cond-text">{coupon.details}</p> : null}
      {code ? (
        <div className="ro-code">
          <span className="ro-code-text" dir="ltr">
            {code}
          </span>
          <button
            type="button"
            className="ro-copy"
            onClick={() => {
              navigator.clipboard
                ?.writeText(code)
                .then(() => setCopied(true))
                .catch(() => undefined);
            }}
          >
            {copied ? <Icon name="check_circle" /> : null}
            {copied ? tr("نُسخ") : tr("انسخ الرمز")}
          </button>
        </div>
      ) : null}
      <p className="ro-how">
        <Icon name="help" />
        <span>
          {tr("الخصمُ على المحلّ لا على TAXO.")}
          {coupon.valid_until ? ` · ${tr("حتى {0}", { 0: dayMonth(coupon.valid_until) })}` : ""}
        </span>
      </p>
    </article>
  );
}

function Section({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="ro-sec">
      <span>{title}</span>
      {count && count > 1 ? <span className="ro-count">{digits(String(count))}</span> : null}
    </h2>
  );
}

export function RiderOffersT2() {
  const { data, error, loading, reload } = useRiderOffersState();
  const { user } = useSession();
  // **عملةُ السوق** لسقف الخصم («حتى 1 د.أ») — بخانات عرض الدولة كما في المحفظة
  const currency = useCountryConfig(user?.country_code)?.currency ?? undefined;
  const now = Date.now();

  const offers = data?.offers ?? [];
  const board = offers.find((offer) => offer.key === DISTINGUISHED);
  const rest = offers.filter((offer) => offer.key !== DISTINGUISHED && offer.key !== WOMEN_INTEREST);
  const live = rest.filter((offer) => !ended(offer.ends_at, now));
  const discounts = live.filter((offer) => !offer.badge);
  const badges = live.filter((offer) => offer.badge);
  const coupons = (data?.coupons ?? []).filter((coupon) => !ended(coupon.valid_until, now));
  const closedOffers = rest.filter((offer) => ended(offer.ends_at, now));
  const closedCoupons = (data?.coupons ?? []).filter((coupon) => ended(coupon.valid_until, now));
  const showPremium = data !== null && (data.premium || data.premium_after_rides !== null || board !== undefined);
  const perks = badges.length + (data?.free_cancel_seconds ? 1 : 0) + (data?.women_interest_open ? 1 : 0);
  const closedCount = closedOffers.length + closedCoupons.length;

  return (
    <div className="t2 t2-page pb-nav" aria-busy={loading}>
      <h1 className="t2-h1">{tr("عروضي")}</h1>
      {data === null && error ? (
        <>
          <NoteT2 tone="danger" lead>
            {error}
          </NoteT2>
          <button type="button" className="t2-button secondary ro-retry" onClick={reload} disabled={loading}>
            {tr("أعد المحاولة")}
          </button>
        </>
      ) : data === null ? (
        <div className="ro-loading">
          <LoaderT2 />
        </div>
      ) : !hasAnything(data) ? (
        <div className="ro-empty">
          <span className="t2-badge offer">
            <Icon name="sell" />
          </span>
          <p>{tr("لا عروض الآن.")}</p>
        </div>
      ) : (
        <>
          <p className="ro-intro">{tr("ما يُطبَّق على مشاويرك الآن، بشرطه وحاله.")}</p>

          {showPremium ? (
            <>
              <Section title={tr("حالتك")} />
              <PremiumCard data={data} board={board} />
            </>
          ) : null}

          {discounts.length > 0 ? (
            <>
              <Section title={tr("خصوماتك")} count={discounts.length} />
              <div className="ro-list">
                {discounts.map((offer) => (
                  <DiscountCard key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} closed={false} />
                ))}
              </div>
            </>
          ) : null}

          {perks > 0 ? (
            <>
              <Section title={tr("مزايا حسابك")} count={perks} />
              <div className="ro-list">
                {data.free_cancel_seconds ? (
                  <article className="ro-card">
                    <div className="ro-top">
                      <span className="t2-badge ok">
                        <Icon name="schedule" />
                      </span>
                      <div className="ro-name">
                        <h3 className="ro-title">{tr("إلغاءٌ مجّانيّ")}</h3>
                        <p className="ro-sub">
                          {tr("خلال {0} من الطلب", { 0: countOf(Math.round(data.free_cancel_seconds / 60), MINUTES, true) })}
                        </p>
                      </div>
                      <span className="t2-chip ok">{tr("متاح")}</span>
                    </div>
                  </article>
                ) : null}
                {data.women_interest_open ? <WomenInterest registered={Boolean(data.women_interest_registered)} /> : null}
                {badges.map((offer) => (
                  <BadgeCard key={offer.key ?? offer.kind + offer.label} offer={offer} now={now} />
                ))}
              </div>
            </>
          ) : null}

          {coupons.length > 0 ? (
            <>
              <Section title={tr("كوبونات المحلّات الشريكة")} count={coupons.length} />
              <div className="ro-list">
                {coupons.map((coupon) => (
                  <CouponCard key={coupon.id} coupon={coupon} now={now} />
                ))}
              </div>
            </>
          ) : null}

          {closedCount > 0 ? (
            <details className="ro-ended">
              <summary>
                <span>{tr("عروضٌ انتهت ({0})", { 0: digits(String(closedCount)) })}</span>
                <span className="ro-caret" aria-hidden="true" />
              </summary>
              <div className="ro-list">
                {closedOffers.map((offer) =>
                  offer.badge ? (
                    <BadgeCard key={offer.key ?? offer.kind + offer.label} offer={offer} now={now} />
                  ) : (
                    <DiscountCard key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} closed />
                  ),
                )}
                {closedCoupons.map((coupon) => (
                  <CouponCard key={coupon.id} coupon={coupon} now={now} />
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
