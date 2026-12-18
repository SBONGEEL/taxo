/** **«عروضي»** (أمرُ المالك ٢٠٢٦-١١-٢٤ السادس، SPEC §١١٤-د) — عروضٌ تنطبق بلا رمز، وكوبوناتُ المحلّات الشريكة، وشارةُ «راكب مميّز».
 *
 * **الأرقامُ كما تصل** من `GET /rider-offers`؛ **وعرضٌ بلا قيمةٍ مضبوطةٍ لا يصل أصلاً** — فلا يرى الراكبُ رقماً لم يقرّه المالك.
 * وزرُّ المحفظة لا يُرسم حيث لا شيءَ يُعرض.
 *
 * **وإعادةُ تصميمها كاملةً** (أمرُ المالك ٢٠٢٦-١٢-١٨، `design/OWNER-2026-12-18-RIDER-OFFERS-REDESIGN-ORDER.md`؛ اللوحة
 * https://claude.ai/artifact/DRQypoMoxirJ5pSULPsfBx «عروضي — قبل وبعد»): **كلُّ عرضٍ تذكرة** — القيمةُ كبيرةٌ في كعبها، والاسمُ والحالُ
 * (متاح · ينتهي قريباً · قادم · مستعمل · منتهٍ) والمدّةُ في جسمها، وزرُّ الاستعمال أو نسخُ الرمز، **وشرطُ الحدّ سطرٌ هادئٌ في أسفلها**
 * («يُطبَّق على الرحلات التي تزيد أجرتها على 2 دينار» — من اللوحة، ولا يُرسم حيث لا حدّ). **و«بطاقةُ الأختام» أختامٌ تمتلئ**، **وإدخالُ رمز
 * الخصم في أعلى الصفحة**. **والترتيب**: المتاحُ الآن · مزايا حسابك · القادم · المستعملُ والمنتهي (مطويّاً).
 * **تصميمٌ فقط**: لا عرضَ ولا قيمةَ ولا شرطَ يتغيّر — والحالُ والتقدّمُ قراءةٌ من الخلفية (`offer_view.rider_items`) لا حسابٌ هنا.
 */

import { useCallback, useEffect, useState } from "react";
import { countOf, MINUTES, RIDES } from "@/lib/arabic-count";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getMyRiderOffers, registerWomenInterest, type MyRiderOffers } from "@/api/endpoints";
import { LoaderT2, NoteT2 } from "@/screens/t2/KitT2";
import { tr } from "@/lib/i18n";
import { useCountryConfig } from "@/lib/config";
import { peekPendingPromo, savePendingPromo, usePromoCodes } from "@/lib/promo";
import { useSession } from "@/lib/session";
import { DISPLAY_LOCALE, digits, formatMoney } from "@/lib/utils";
import "@/taxo2";
import "./t2.css";
import "./offers.css";
import { Icon } from "@/taxo2";

type Offer = MyRiderOffers["offers"][number];
type Coupon = MyRiderOffers["coupons"][number];
type State = "available" | "soon" | "upcoming" | "used" | "ended";

/** شارةُ «راكب مميّز» من لوحة العروض — تُرسم في بطاقة الحال مع تقدّمه، لا بطاقةً ثانية */
const DISTINGUISHED = "distinguished_rider";
/** «سجّلي اهتمامكِ» — بطاقتُها بزرّها، لا سطراً ثانياً من اللوحة */
const WOMEN_INTEREST = "women_interest";
const STAMP_CARD = "stamp_card";
const FIRST_TWO = "first_two_rides";
/** **«ينتهي قريباً»** حين يبقى أقلُّ من ثلاثة أيّام */
const SOON_MS = 3 * 24 * 60 * 60 * 1000;

/** **العروضُ وحالُ طلبها** — الصفحةُ تقول «جارٍ التحميل» و«تعذّر… أعد المحاولة» (`design/TAXO-UI-RULES.md` §٦)، **ولا صفحةَ بعنوانٍ وحده**. */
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
    (data.premium ||
      data.offers.length > 0 ||
      (data.later?.length ?? 0) > 0 ||
      data.coupons.length > 0 ||
      data.premium_after_rides !== null ||
      Boolean(data.women_interest_open))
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

function dayMonth(iso: string): string {
  return digits(new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" }));
}

function ended(iso: string | null | undefined, now: number): boolean {
  return Boolean(iso) && new Date(iso as string).getTime() <= now;
}

/** **حالُ العرض** — من الخلفية (`state`)، و«ينتهي قريباً» حين يبقى أقلُّ من ثلاثة أيّام */
function stateOf(offer: Pick<Offer, "state" | "ends_at">, now: number): State {
  const state = offer.state ?? (ended(offer.ends_at, now) ? "ended" : "available");
  if (state === "available" && offer.ends_at && new Date(offer.ends_at).getTime() - now < SOON_MS) return "soon";
  return state;
}

function StatePill({ state, startsAt, endsAt }: { state: State; startsAt?: string | null; endsAt?: string | null }) {
  if (state === "soon" && endsAt) return <span className="ro-pill soon">{tr("ينتهي {0}", { 0: dayMonth(endsAt) })}</span>;
  if (state === "upcoming") return <span className="ro-pill muted">{startsAt ? tr("يبدأ {0}", { 0: dayMonth(startsAt) }) : tr("لم يبدأ بعد")}</span>;
  if (state === "used") return <span className="ro-pill muted">{tr("مستعمل")}</span>;
  if (state === "ended") return <span className="ro-pill muted">{tr("منتهٍ")}</span>;
  return <span className="ro-pill ok">{tr("متاح")}</span>;
}

/** **زرُّ كلِّ عرضٍ إلى حيث يُستعمل** — الدعوةُ إلى صفحة الدعوات، وما سواها إلى طلب مشوار. */
function offerAction(key: string | null | undefined): { label: string; to: string } {
  if (key === "invite_friend") return { label: tr("ادعُ صديقاً"), to: "/account/referrals" };
  if (key === "ride_for_other") return { label: tr("اطلب لشخصٍ آخر"), to: "/" };
  return { label: tr("اطلب مشواراً"), to: "/" };
}

/** **القيمةُ في كعب التذكرة** — «20٪» أو المبلغُ بعملة السوق، وسقفُها تحتها */
function stubOf(offer: Offer, currency: string | undefined): { big: string; small: string | null } {
  const big =
    offer.discount_type === "percent" ? `${digits(String(Number(offer.discount_value)))}٪` : formatMoney(offer.discount_value, currency);
  return { big, small: offer.max_discount ? tr("حتى {0}", { 0: formatMoney(offer.max_discount, currency) }) : null };
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ro-copyrow">
      <span className="ro-copyrow-code" dir="ltr">
        {code}
      </span>
      <button
        type="button"
        className="ro-copyrow-btn"
        onClick={() => {
          navigator.clipboard
            ?.writeText(code)
            .then(() => setCopied(true))
            .catch(() => undefined);
        }}
      >
        {copied ? <Icon name="check_circle" /> : null}
        {copied ? tr("نُسخ") : tr("نسخ")}
      </button>
    </div>
  );
}

/** **الأختام** — كلُّ مشوارٍ مكتملٍ ختمٌ ممتلئ، والأخيرُ هديّةُ الخصم */
function Stamps({ done, need }: { done: number; need: number }) {
  const shown = Math.min(need, 10);
  return (
    <div className="ro-stamps-wrap">
      <div className="ro-stamps" role="progressbar" aria-valuemin={0} aria-valuemax={need} aria-valuenow={done}>
        {Array.from({ length: shown }, (_, index) => (
          <span key={index} className={index < done ? "ro-stamp on" : "ro-stamp"} aria-hidden="true">
            {index < done ? <Icon name="check_circle" /> : digits(String(index + 1))}
          </span>
        ))}
        <span className="ro-stamp gift" aria-hidden="true">
          <Icon name="redeem" />
        </span>
      </div>
      <p className="ro-stamps-text">
        {done >= need
          ? tr("{0} من {1} — مشوارُك القادم بخصم", { 0: digits(String(done)), 1: digits(String(need)) })
          : tr("{0} من {1} — بقي {2} للخصم", {
              0: digits(String(done)),
              1: digits(String(need)),
              2: countOf(need - done, RIDES, true),
            })}
      </p>
    </div>
  );
}

function OfferTicket({ offer, currency, now }: { offer: Offer; currency: string | undefined; now: number }) {
  const navigate = useNavigate();
  const state = stateOf(offer, now);
  const live = state === "available" || state === "soon";
  const action = offerAction(offer.key);
  const stub = stubOf(offer, currency);
  const progress = offer.progress ?? null;
  const subtitle = offer.subtitle && offer.subtitle !== offer.rules ? offer.subtitle : null;
  const duration =
    offer.key === STAMP_CARD
      ? tr("يتجدّد كلَّ شهر")
      : offer.ends_at && live
        ? tr("حتى {0}", { 0: dayMonth(offer.ends_at) })
        : state === "ended" && offer.ends_at
          ? tr("انتهى {0}", { 0: dayMonth(offer.ends_at) })
          : live
            ? tr("بلا موعد انتهاء")
            : null;
  return (
    <article className={live ? "ro-tk" : "ro-tk dim"} data-testid="rider-offer" data-state={state}>
      <div className="ro-tk-stub">
        <b className="ro-tk-big">{stub.big}</b>
        {stub.small ? <span className="ro-tk-small">{stub.small}</span> : null}
      </div>
      <div className="ro-tk-body">
        <div className="ro-tk-top">
          <div className="ro-tk-name">
            <h3 className="ro-title">{offer.label}</h3>
            {subtitle ? <p className="ro-sub">{subtitle}</p> : null}
          </div>
          <StatePill state={state} startsAt={offer.starts_at} endsAt={offer.ends_at} />
        </div>
        {live && progress && offer.key === STAMP_CARD ? <Stamps done={progress.done} need={progress.need} /> : null}
        {live && progress && offer.key === FIRST_TWO ? (
          <p className="ro-stamps-text">{tr("بقي {0} بخصم", { 0: countOf(Math.max(0, progress.need - progress.done), RIDES, true) })}</p>
        ) : null}
        <div className="ro-meta">
          {duration ? (
            <span>
              <Icon name="schedule" />
              {duration}
            </span>
          ) : null}
          {live ? (
            <span>
              <Icon name="check_circle" />
              {offer.on_accept ? tr("عند قبول كابتنٍ مشارك") : tr("يُطبَّق تلقائيّاً")}
            </span>
          ) : null}
        </div>
        {live && offer.code ? <CopyCode code={offer.code} /> : null}
        {live && !offer.code && offer.key !== STAMP_CARD ? (
          <button type="button" className="ro-go" onClick={() => navigate(action.to)}>
            {action.label}
          </button>
        ) : null}
        {offer.rules ? (
          <details className="ro-rules">
            <summary>{tr("الشروط")}</summary>
            <p>{offer.rules}</p>
          </details>
        ) : null}
        {/* **شرطُ الحدّ ظاهرٌ بلطف** (أمرُ المالك ١٨/١٢) — من اللوحة، ولا يُرسم حيث لا حدّ */}
        {offer.min_fare_terms && state !== "used" && state !== "ended" ? (
          <p className="ro-floor">
            <Icon name="help" />
            <span>{offer.min_fare_terms}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}

function CouponTicket({ coupon, now }: { coupon: Coupon; now: number }) {
  const done = ended(coupon.valid_until, now);
  const soon = !done && coupon.valid_until && new Date(coupon.valid_until).getTime() - now < SOON_MS;
  return (
    <article className={done ? "ro-tk dim" : "ro-tk"} data-testid="partner-coupon">
      <div className="ro-tk-stub shop">
        <Icon name="receipt_long" />
        <span className="ro-tk-small">{coupon.shop_name}</span>
      </div>
      <div className="ro-tk-body">
        <div className="ro-tk-top">
          <div className="ro-tk-name">
            <h3 className="ro-title">{coupon.title}</h3>
            <p className="ro-sub">
              {coupon.shop_name}
              {coupon.shop_area ? ` · ${coupon.shop_area}` : ""}
            </p>
          </div>
          <StatePill state={done ? "ended" : soon ? "soon" : "available"} endsAt={coupon.valid_until} />
        </div>
        {coupon.details ? <p className="ro-sub">{coupon.details}</p> : null}
        {coupon.coupon_code && !done ? <CopyCode code={coupon.coupon_code} /> : null}
        <p className="ro-floor">
          <Icon name="help" />
          <span>
            {tr("الخصمُ على المحلّ لا على TAXO.")}
            {coupon.valid_until && !done ? ` · ${tr("حتى {0}", { 0: dayMonth(coupon.valid_until) })}` : ""}
          </span>
        </p>
      </div>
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
        {data.premium ? <span className="ro-pill ok">{tr("مفعّلة")}</span> : <span className="ro-pill muted">{tr("قيد التقدّم")}</span>}
      </div>
      {!data.premium && need !== null ? (
        <>
          <div className="ro-progress" role="progressbar" aria-valuemin={0} aria-valuemax={need} aria-valuenow={Math.min(done, need)}>
            <span className="ro-progress-fill" style={{ width: `${share}%` }} />
          </div>
          <p className="ro-stamps-text">
            {tr("بعد {0} مكتملة — أكملت {1}", {
              0: countOf(need, RIDES, true),
              1: digits(String(done)),
            })}
          </p>
        </>
      ) : null}
      {board?.rules ? (
        <details className="ro-rules">
          <summary>{tr("الشروط")}</summary>
          <p>{board.rules}</p>
        </details>
      ) : null}
    </article>
  );
}

function BadgeCard({ offer }: { offer: Offer }) {
  return (
    <article className="ro-card" data-testid="rider-badge">
      <div className="ro-top">
        <span className="t2-badge ok">
          <Icon name="shield" />
        </span>
        <div className="ro-name">
          <h3 className="ro-title">{offer.label}</h3>
          {offer.subtitle ? <p className="ro-sub">{offer.subtitle}</p> : null}
        </div>
        <span className="ro-pill ok">{tr("متاح")}</span>
      </div>
      {offer.rules ? (
        <details className="ro-rules">
          <summary>{tr("الشروط")}</summary>
          <p>{offer.rules}</p>
        </details>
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
          <p className="ro-sub">{tr("خدمةُ الكابتنة لم تبدأ بعد — نُخبركِ حين تبدأ.")}</p>
        </div>
        {done ? <span className="ro-pill ok">{tr("مسجَّلة")}</span> : null}
      </div>
      {done ? null : (
        <button
          type="button"
          className="ro-go"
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

/** **«عندك رمز خصم؟»** — يُحفظ لمشوارك القادم ويُطبَّق في تأكيد الطلب بتحقّق الخلفية (`lib/promo.ts`) */
function CodeBox() {
  const [code, setCode] = useState(() => peekPendingPromo() ?? "");
  const [saved, setSaved] = useState(() => Boolean(peekPendingPromo()));
  const clean = code.trim();
  return (
    <section className="ro-codebox" aria-labelledby="ro-code-title">
      <h2 id="ro-code-title" className="ro-codebox-title">
        {tr("عندك رمز خصم؟")}
      </h2>
      <div className="ro-codebox-row">
        <input
          className="ro-codebox-input"
          dir="ltr"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label={tr("رمز الخصم")}
          placeholder={tr("اكتب الرمز")}
          value={code}
          maxLength={40}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase());
            setSaved(false);
          }}
        />
        <button
          type="button"
          className="ro-codebox-btn"
          disabled={clean.length < 2}
          onClick={() => {
            savePendingPromo(clean);
            setSaved(true);
          }}
        >
          {saved ? <Icon name="check_circle" /> : null}
          {saved ? tr("حُفظ") : tr("احفظ")}
        </button>
      </div>
      <p className="ro-codebox-hint">
        {saved ? tr("سيُطبَّق على مشوارك القادم ويظهر في تأكيد الطلب.") : tr("نحفظه لمشوارك القادم ويُتحقَّق منه في تأكيد الطلب.")}
      </p>
    </section>
  );
}

function Section({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="ro-sec">
      <span>{title}</span>
      {count ? <span className="ro-count">{digits(String(count))}</span> : null}
      <span className="ro-sec-line" aria-hidden="true" />
    </h2>
  );
}

export function RiderOffersT2() {
  const { data, error, loading, reload } = useRiderOffersState();
  const { user } = useSession();
  const promoEnabled = usePromoCodes();
  // **عملةُ السوق** لسقف الخصم («حتى 1 د.أ») — بخانات عرض الدولة كما في المحفظة
  const currency = useCountryConfig(user?.country_code)?.currency ?? undefined;
  const now = Date.now();

  const offers = data?.offers ?? [];
  const board = offers.find((offer) => offer.key === DISTINGUISHED);
  const rest = [...offers, ...(data?.later ?? [])].filter((offer) => offer.key !== DISTINGUISHED && offer.key !== WOMEN_INTEREST);
  const discounts = rest.filter((offer) => !offer.badge);
  const live = discounts.filter((offer) => ["available", "soon"].includes(stateOf(offer, now)));
  const upcoming = discounts.filter((offer) => stateOf(offer, now) === "upcoming");
  const closed = discounts.filter((offer) => ["used", "ended"].includes(stateOf(offer, now)));
  const badges = rest.filter((offer) => offer.badge && ["available", "soon"].includes(stateOf(offer, now)));
  const coupons = (data?.coupons ?? []).filter((coupon) => !ended(coupon.valid_until, now));
  const closedCoupons = (data?.coupons ?? []).filter((coupon) => ended(coupon.valid_until, now));
  const showPremium = data !== null && (data.premium || data.premium_after_rides !== null || board !== undefined);
  const perks = badges.length + (data?.free_cancel_seconds ? 1 : 0) + (data?.women_interest_open ? 1 : 0) + (showPremium ? 1 : 0);
  const closedCount = closed.length + closedCoupons.length;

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
      ) : (
        <>
          <p className="ro-intro">{tr("خصمٌ واحدٌ في المشوار — الأكبرُ يُطبَّق وحدَه.")}</p>
          {promoEnabled ? <CodeBox /> : null}

          {!hasAnything(data) ? (
            <div className="ro-empty">
              <span className="t2-badge offer">
                <Icon name="sell" />
              </span>
              <p>{tr("لا عروض الآن.")}</p>
            </div>
          ) : null}

          {live.length + coupons.length > 0 ? (
            <>
              <Section title={tr("متاحٌ الآن")} count={live.length + coupons.length} />
              <div className="ro-list">
                {live.map((offer) => (
                  <OfferTicket key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} />
                ))}
                {coupons.map((coupon) => (
                  <CouponTicket key={coupon.id} coupon={coupon} now={now} />
                ))}
              </div>
            </>
          ) : null}

          {perks > 0 ? (
            <>
              <Section title={tr("مزايا حسابك")} count={perks} />
              <div className="ro-list">
                {showPremium ? <PremiumCard data={data} board={board} /> : null}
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
                      <span className="ro-pill ok">{tr("متاح")}</span>
                    </div>
                  </article>
                ) : null}
                {data.women_interest_open ? <WomenInterest registered={Boolean(data.women_interest_registered)} /> : null}
                {badges.map((offer) => (
                  <BadgeCard key={offer.key ?? offer.kind + offer.label} offer={offer} />
                ))}
              </div>
            </>
          ) : null}

          {upcoming.length > 0 ? (
            <>
              <Section title={tr("قادم")} count={upcoming.length} />
              <div className="ro-list">
                {upcoming.map((offer) => (
                  <OfferTicket key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} />
                ))}
              </div>
            </>
          ) : null}

          {closedCount > 0 ? (
            <details className="ro-ended">
              <summary>
                <span>{tr("مستعملٌ ومنتهٍ ({0})", { 0: digits(String(closedCount)) })}</span>
                <span className="ro-caret" aria-hidden="true" />
              </summary>
              <div className="ro-list">
                {closed.map((offer) => (
                  <OfferTicket key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} />
                ))}
                {closedCoupons.map((coupon) => (
                  <CouponTicket key={coupon.id} coupon={coupon} now={now} />
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
