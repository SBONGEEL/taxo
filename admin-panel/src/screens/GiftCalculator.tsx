/** **«حاسبة الهدايا»** (أمرُ المالك ١٩/١٢ «المالية والهدايا» §٤؛ اللوحة https://claude.ai/artifact/MduR8X49EvJLuNKKrkP4EJ) — **للمالك وحدَه**.
 *
 * **محاكاةٌ لا إعداد**: تبدأ بإعدادات نقاط الهدايا الحقيقيّة لدولة التبويب وتقريرها وهداياها (ثلاثةُ أبوابِ قراءةٍ قائمة)، ثمّ يُحسب كلُّ شيءٍ
 * **في المتصفّح** — لا بابَ كتابةٍ هنا ولا يُحفظ شيء، و«إعادة للقيم الحالية» تمحو العمودَ الثاني وحدَه. وعمودان جنباً إلى جنب: «الحالي»
 * و«السابق» (ما كانت عليه الإعداداتُ قبل آخر تعديل — افتراضاً)، أو مقترحٌ يُكتب. وتبويبٌ لكلِّ دولة.
 *
 * **والقاعدةُ التي تحكم الأرقام** (`services/gift_points.py`، قرارُ المالك ٢٠/١٢): الهديّةُ بلا كميّةٍ لا يتجاوز صرفُها الصندوق، والصندوقُ =
 * نسبتُه من دخل TAXO في الشهر السابق (العمولة + الاشتراكات) أو ميزانيةُ الإطلاق إن كانت أكبر؛ **وذاتُ الكميّة المحدّدة تُصرف حتى تنفد ولو لم
 * يكفِ** — «الالتزام». **فالمصروفُ الأقصى** = الأكبرُ من (الصندوقِ أو قيمةِ ما كُسب، أيِّهما أصغر) ومن الالتزامِ كلِّه. **ونقاطُ كلِّ جائزةٍ
 * = كلفتُها × النسبة** (نسبةٌ واحدةٌ للهدايا كلِّها).
 *
 * **والبطاقتان تُسعَّران كما تسعّرهما الخلفيّة** (`_priced`): نقاطُها = قيمتُها × «نقاط لكلِّ وحدة عملة»، وبلا نسبةٍ «قريباً» فتُستبعد — لا تُقرأ
 * نقاطُها المخزونة (في دولةٍ بلا نسبةٍ هي 1 مكانَ الفراغ، فكانت تجعل النقطةَ الواحدةَ تساوي اشتراكاً كاملاً — قِيس على الإنتاج ٢٠/١٢).
 */
import { useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import {
  getGiftPointsHistory, getGiftPointsReport, getGiftPointsSettings, listCommission, listGiftProducts, listPlans, listSubscriptionOffers,
} from "@/api/endpoints";
import type {
  CommissionSetting, CountryCode, GiftPointsReport, GiftPointsSettings, GiftPointsSettingsHistory, GiftProduct, SubscriptionOffer,
  SubscriptionPlan,
} from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { effectivePlanPrice } from "@/lib/effective-plan-price";
import { currencyLabel, currencyOf, moment as when } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";

/** **الأرقامُ التي تُغيَّر** — مفتاحٌ واحدٌ لكلِّ صفٍّ في العمودين */
type GiftCalcKey =
  | "riders" | "captains" | "fare" | "commission" | "rides_per_rider" | "subscribed" | "sub_price" | "packages_income"
  | "referrals" | "new_accounts" | "prev_income" | "rider_pts" | "captain_pts" | "referral_pts" | "package_pts" | "welcome_pts"
  | "daily_cap" | "fund_percent" | "rider_share" | "launch_budget" | "points_per_unit";
type Values = Record<GiftCalcKey, string>;

const ROWS: { key: GiftCalcKey; label: string; money?: boolean; group: string }[] = [
  { key: "riders", label: "الركاب النشطون", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "captains", label: "الكباتن النشطون", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "rides_per_rider", label: "رحلات الراكب شهرياً", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "fare", label: "متوسط الأجرة", money: true, group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "commission", label: "العمولة ٪", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "subscribed", label: "الكباتن المشتركون", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "sub_price", label: "سعر الاشتراك الشهريّ بعد العرض", money: true, group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "packages_income", label: "دخل باقات الركاب", money: true, group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "referrals", label: "إحالاتٌ ناجحة في الشهر", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "new_accounts", label: "حساباتٌ جديدةٌ أكملت أوّلَ رحلة", group: "النشاط (أمثلةٌ تُغيَّر)" },
  { key: "prev_income", label: "دخل الشهر السابق", money: true, group: "الصندوق" },
  { key: "fund_percent", label: "نسبة الصندوق ٪", group: "الصندوق" },
  { key: "rider_share", label: "حصة الركاب ٪", group: "الصندوق" },
  { key: "launch_budget", label: "ميزانية الإطلاق", money: true, group: "الصندوق" },
  { key: "rider_pts", label: "نقاط الراكب لكل رحلة", group: "النقاط" },
  { key: "captain_pts", label: "نقاط الكابتن لكل رحلة", group: "النقاط" },
  { key: "referral_pts", label: "نقاط دعوة صديق", group: "النقاط" },
  { key: "package_pts", label: "نقاط باقةٍ أو اشتراك", group: "النقاط" },
  { key: "welcome_pts", label: "نقاط فتح الحساب", group: "النقاط" },
  { key: "daily_cap", label: "السقف اليوميّ للنقاط", group: "النقاط" },
  { key: "points_per_unit", label: "نقاط لكل وحدة عملة (كلُّ الهدايا)", group: "النقاط" },
];

/** **تبويبُ الدولة** في الصفحة نفسِها (أمرُ المالك ٢٠/١٢: «بتبويبٍ لكلِّ دولة») */
const COUNTRY_TABS: { key: CountryCode; label: string }[] = [
  { key: "JO", label: "الأردن" },
  { key: "LY", label: "ليبيا" },
  { key: "DZ", label: "الجزائر" },
];

/** **أمثلةُ النشاط** — لا تُقرأ من القاعدة (الحاسبةُ خفيفةٌ بلا استعلامٍ جديد)؛ يغيّرها المالكُ في العمودين. والأجرةُ مثالٌ بعملة الدولة،
 *  وسعرُ الاشتراك من خطّتها الشهريّة الحيّة */
const ACTIVITY: Pick<Values, "riders" | "captains" | "rides_per_rider" | "subscribed" | "packages_income" | "referrals" | "new_accounts"> = {
  riders: "800", captains: "120", rides_per_rider: "8", subscribed: "60", packages_income: "0", referrals: "40", new_accounts: "100",
};
const EXAMPLE_FARE: Record<string, string> = { JO: "2.500", LY: "10.000", DZ: "400.000" };

/** **جائزةٌ في العمود** — كلفتُها وكميّتُها تُغيَّران؛ ونقاطُها **تُحسب** من الكلفة × النسبة كما تفعل الخلفيّة (المكتوبُ لما لا كلفةَ له) */
interface Prize { id: string; name: string; stored: number; cost: string; quantity: string; audience: string; card: boolean; active: boolean }

function prizeOf(product: GiftProduct, perUnit: number | null): Prize | null {
  const card = product.kind === "taxo_card" || product.kind === "sub_card";
  if (card && perUnit === null) return null;
  return {
    id: product.id, name: product.name, stored: product.points, cost: product.cost_value, quantity: String(product.monthly_quantity),
    audience: product.audience, card, active: product.status === "active",
  };
}

/** **نقاطُ الجائزة = كلفتُها × النسبة** — وبلا نسبةٍ أو بكلفةٍ صفر يبقى المكتوب (كـ`item_points` في الخلفيّة) */
const prizePoints = (prize: Prize, perUnit: number) =>
  perUnit > 0 && num(prize.cost) > 0 ? Math.max(Math.round(num(prize.cost) * perUnit), 1) : prize.stored;

const num = (value: string) => {
  const parsed = Number(value.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const fmt = (value: number, places = 0) =>
  digits(value.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places }));

function seed(
  settings: GiftPointsSettings, report: GiftPointsReport | null, plans: SubscriptionPlan[], commissions: CommissionSetting[],
  offers: SubscriptionOffer[],
): Values {
  const monthly = plans.find((plan) => plan.country_code === settings.country_code && plan.is_active && plan.duration_type === "monthly");
  // **العمولةُ الحيّةُ للدولة** — مطفأةٌ ⇐ صفر
  const commission = commissions.find((row) => row.country_code === settings.country_code);
  return {
    ...ACTIVITY,
    commission: commission?.commission_enabled ? commission.commission_percent : "0",
    fare: EXAMPLE_FARE[settings.country_code] ?? "1.000",
    // **السعرُ الفعليّ بعد عرضٍ ساريٍ للجميع** (أمرُ المالك ٢١/١٢: «٤٥ لا ٦٠») — لا السعرُ المكتوب في الخطّة
    sub_price: monthly ? effectivePlanPrice(monthly, offers) : "0",
    prev_income: report?.revenue_last_month ?? "0",
    fund_percent: settings.fund_percent,
    rider_share: String(settings.rider_share_percent),
    launch_budget: settings.launch_budget,
    rider_pts: String(settings.rider_points_per_ride),
    captain_pts: String(settings.captain_points_per_ride),
    referral_pts: String(settings.referral_points),
    package_pts: String(settings.package_points),
    welcome_pts: String(settings.welcome_points ?? 0),
    daily_cap: String(settings.daily_points_cap),
    points_per_unit: settings.points_per_unit === null ? "" : String(settings.points_per_unit),
  };
}

/** **الحسابُ كلُّه** — دالّةٌ نقيّةٌ لعمودٍ واحد؛ لا شيءَ يخرج من المتصفّح */
function compute(v: Values, prizes: Prize[], launchMonth: boolean) {
  const rides = num(v.riders) * num(v.rides_per_rider);
  const income = rides * num(v.fare) * (num(v.commission) / 100) + num(v.subscribed) * num(v.sub_price) + num(v.packages_income);
  const prev = launchMonth ? 0 : num(v.prev_income);
  const fund = Math.max(prev * (num(v.fund_percent) / 100), num(v.launch_budget));
  const riderFund = fund * (num(v.rider_share) / 100);
  const captainFund = fund - riderFund;
  // **السقفُ اليوميّ** يقصّ ما يكسبه الفردُ في الشهر (ثلاثون يوماً)
  const monthCap = num(v.daily_cap) * 30;
  const perRider = Math.min(num(v.rides_per_rider) * num(v.rider_pts), monthCap);
  const captainRides = num(v.captains) > 0 ? rides / num(v.captains) : 0;
  const perCaptain = Math.min(captainRides * num(v.captain_pts), monthCap);
  const points =
    perRider * num(v.riders) + perCaptain * num(v.captains) + num(v.referrals) * num(v.referral_pts) + num(v.subscribed) * num(v.package_pts) +
    num(v.new_accounts) * num(v.welcome_pts);
  // **قيمةُ النقاط بنسبةٍ واحدة** (كلُّ الهدايا = الكلفة × النسبة) — وما لا نسبةَ له فبأعلى كلفةٍ للنقطة بين الجوائز (أسوأُ حال)
  const perUnit = num(v.points_per_unit);
  const priced = prizes.map((p) => ({ ...p, points: prizePoints(p, perUnit) }));
  const rates = priced.filter((p) => p.points > 0 && num(p.cost) > 0).map((p) => num(p.cost) / p.points);
  const rate = perUnit > 0 ? 1 / perUnit : Math.max(...rates, 0);
  const value = points * rate;
  // **الالتزامُ من الكميّات المحدّدة** (قرارُ المالك ٢٠/١٢): يُصرف ولو لم يكفِ الصندوق — وأسوأُ حالٍ أن تُستبدل كلُّها
  // المعروضةُ وحدَها — المخفيّةُ لا تُستبدل (كـ`commitment_left` في الخلفيّة، فيطابق الرقمُ بطاقةَ «نقاط الهدايا»)
  const commitment = priced.filter((p) => p.active).reduce((sum, p) => sum + num(p.quantity) * num(p.cost), 0);
  // **أسوأُ حال** (السطرُ المنفصل): الكميّاتُ كلُّها مستبدَلة، أو ما يسمح به الصندوقُ للهدايا بلا كميّةٍ إن زاد — وهو «المصروفُ الأقصى» السابقُ نفسُه
  const worst = Math.max(Math.min(fund, value), commitment);
  // **المصروفُ المتوقَّع** (أمرُ المالك ٢١/١٢ الثاني، البند ٤): لا يُستبدل إلا ما كسبه النشاطُ المُدخل من نقاط — قيمتُها —
  // **بحدٍّ أعلى هو الكميّاتُ** (وما لا كميّةَ له فحدُّه الصندوق). فمخزونُ الهدايا لا يُحسب مصروفاً ما لم تكسبه النقاط.
  const unlimited = priced.some((p) => p.active && num(p.quantity) <= 0);
  const spend = Math.min(value, commitment + (unlimited ? fund : 0));
  return {
    rides, income, fund, riderFund, captainFund, points, value, commitment, spend, net: income - spend, worst, worstNet: income - worst,
    perRider, perCaptain,
    prizes: priced.map((p) => ({
      ...p,
      riderRides: num(v.rider_pts) > 0 ? Math.ceil(p.points / num(v.rider_pts)) : null,
      captainRides: num(v.captain_pts) > 0 ? Math.ceil(p.points / num(v.captain_pts)) : null,
      riderMonths: perRider > 0 ? p.points / perRider : null,
      captainMonths: perCaptain > 0 ? p.points / perCaptain : null,
      limited: num(p.quantity) > 0,
      riderFits: num(p.cost) > 0 ? Math.floor(riderFund / num(p.cost)) : null,
      captainFits: num(p.cost) > 0 ? Math.floor(captainFund / num(p.cost)) : null,
    })),
  };
}

export function GiftCalculatorScreen() {
  const { country, setCountry } = useCountry();
  const isOwner = useActsAsOwner();
  const [base, setBase] = useState<Values | null>(null);
  const [next, setNext] = useState<Values | null>(null);
  const [basePrizes, setBasePrizes] = useState<Prize[]>([]);
  const [nextPrizes, setNextPrizes] = useState<Prize[]>([]);
  const [report, setReport] = useState<GiftPointsReport | null>(null);
  const [launchMonth, setLaunchMonth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **المقارنةُ بحالٍ سابقة** (أمرُ المالك ٢٠/١٢): ما كانت عليه الإعداداتُ قبل كلِّ تعديل، تُحمَّل في العمود الثاني بدل «المقترح»
  const [history, setHistory] = useState<GiftPointsSettingsHistory[]>([]);
  const [compareAt, setCompareAt] = useState("");
  const [ctx, setCtx] = useState<{
    settings: GiftPointsSettings; report: GiftPointsReport | null; plans: SubscriptionPlan[]; commissions: CommissionSetting[]; products: GiftProduct[];
    offers: SubscriptionOffer[];
  } | null>(null);
  const currency = currencyLabel(currencyOf(country));
  const prizesFor = (products: GiftProduct[], perUnit: number | null) =>
    products
      .filter((p) => p.status !== "stopped")
      .map((p) => prizeOf(p, perUnit))
      .filter((p): p is Prize => p !== null);
  const compareWith = (changedAt: string) => {
    setCompareAt(changedAt);
    if (!ctx || base === null) return;
    const earlier = history.find((row) => row.changed_at === changedAt);
    if (!earlier) {
      setNext(base);
      setNextPrizes(basePrizes);
      return;
    }
    const settings = { ...ctx.settings, ...earlier.values };
    setNext(seed(settings, ctx.report, ctx.plans, ctx.commissions, ctx.offers));
    setNextPrizes(prizesFor(ctx.products, settings.points_per_unit));
  };
  const secondLabel = compareAt ? `السابق (قبل ${when(compareAt)})` : "المقترح";

  useEffect(() => {
    if (!isOwner) return;
    let live = true;
    setBase(null);
    setNext(null);
    setError(null);
    setCompareAt("");
    Promise.all([
      getGiftPointsSettings(country),
      getGiftPointsReport(country).catch(() => null),
      listGiftProducts(country).catch(() => [] as GiftProduct[]),
      listPlans().catch(() => [] as SubscriptionPlan[]),
      listCommission().catch(() => [] as CommissionSetting[]),
      getGiftPointsHistory(country).catch(() => [] as GiftPointsSettingsHistory[]),
      listSubscriptionOffers(country).catch(() => [] as SubscriptionOffer[]),
    ])
      .then(([settings, rep, products, plans, commissions, earlier, offers]) => {
        if (!live) return;
        const values = seed(settings, rep, plans, commissions, offers);
        const prizes = prizesFor(products, settings.points_per_unit);
        setCtx({ settings, report: rep, plans, commissions, products, offers });
        setHistory(earlier);
        setReport(rep);
        setBase(values);
        setBasePrizes(prizes);
        // **العمودُ الثاني «السابق» افتراضاً** (أمرُ المالك ٢٠/١٢: «عمودا الحالي والسابق للمقارنة») — وبلا سجلٍّ فمقترحٌ يُكتب
        const last = earlier[0];
        if (last) {
          const before = { ...settings, ...last.values };
          setCompareAt(last.changed_at);
          setNext(seed(before, rep, plans, commissions, offers));
          setNextPrizes(prizesFor(products, before.points_per_unit));
        } else {
          setNext(values);
          setNextPrizes(prizes);
        }
      })
      .catch((caught) => live && setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة إعدادات النقاط"));
    return () => {
      live = false;
    };
  }, [country, isOwner]);

  const cur = useMemo(() => (base ? compute(base, basePrizes, launchMonth) : null), [base, basePrizes, launchMonth]);
  const pro = useMemo(() => (next ? compute(next, nextPrizes, launchMonth) : null), [next, nextPrizes, launchMonth]);

  if (!isOwner) {
    return (
      <Shell title="حاسبة الهدايا" subtitle="للمالك وحده">
        <p className="ad-box-hint">حاسبةُ الهدايا للمالك وحده.</p>
      </Shell>
    );
  }

  const tone = (value: number) => (value < 0 ? "gc-loss" : "gc-gain");
  const cards = cur && pro
    ? [
        { label: "دخل TAXO في الشهر", a: cur.income, b: pro.income, places: 3 },
        { label: launchMonth ? "الصندوق (شهر الإطلاق)" : "الصندوق", a: cur.fund, b: pro.fund, places: 3 },
        { label: "النقاط المكتسبة", a: cur.points, b: pro.points, places: 0, plain: true },
        { label: "قيمة النقاط المكتسبة لو استُبدلت", a: cur.value, b: pro.value, places: 3 },
        { label: "الالتزام من الكميّات المحدّدة", a: cur.commitment, b: pro.commitment, places: 3 },
        { label: "المصروف المتوقَّع على الهدايا (بالنقاط المكتسبة، بحدّ الكميّات)", a: cur.spend, b: pro.spend, places: 3 },
        { label: "صافي الربح أو الخسارة", a: cur.net, b: pro.net, places: 3, signed: true },
        { label: "أسوأ حال: الكميّات كلّها مستبدَلة — المصروف", a: cur.worst, b: pro.worst, places: 3 },
        { label: "أسوأ حال: صافي الربح أو الخسارة", a: cur.worstNet, b: pro.worstNet, places: 3, signed: true },
      ]
    : [];

  return (
    <Shell
      title="حاسبة الهدايا"
      subtitle="محاكاةٌ فقط — تبدأ بالإعدادات الحقيقيّة لدولة التبويب، ولا تحفظ ولا تغيّر أيَّ إعداد"
      actions={
        <>
          {history.length > 0 ? (
            <select
              className="gc-compare"
              aria-label="قارن بحالٍ سابقة"
              value={compareAt}
              onChange={(event) => compareWith(event.target.value)}
            >
              <option value="">العمودُ الثاني: مقترحٌ تكتبه</option>
              {history.map((row) => (
                <option key={row.changed_at} value={row.changed_at}>
                  قارن بالقيم قبل تعديل {when(row.changed_at)}
                </option>
              ))}
            </select>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => next !== null && base !== null && (setCompareAt(""), setNext(base), setNextPrizes(basePrizes))}
          >
            إعادة للقيم الحالية
          </Button>
        </>
      }
    >
      <ErrorNote message={error} />
      {!base || !next || !cur || !pro ? (
        error ? null : <Spinner />
      ) : (
        <div className="gc">
          <Segmented label="الدولة" value={country} options={COUNTRY_TABS} onPick={(key) => setCountry(key)} />
          <label className="gc-launch">
            <input type="checkbox" checked={launchMonth} onChange={(event) => setLaunchMonth(event.target.checked)} />
            شهرُ الإطلاق — دخلُ الشهر السابق صفر، فالصندوقُ ميزانيّةُ الإطلاق وحدَها
          </label>

          <div className="gc-cards">
            {cards.map((card) => (
              <div key={card.label} className="gc-card">
                <span className="gc-card-label">{card.label}</span>
                {(["a", "b"] as const).map((side) => {
                  const value = card[side];
                  return (
                    <div key={side} className="gc-card-row">
                      <span>{side === "a" ? "الحالي" : secondLabel}</span>
                      <b className={card.signed ? tone(value) : undefined} dir="ltr">
                        {card.signed && value > 0 ? "+" : ""}
                        {fmt(value, card.places)} {card.plain ? "" : currency}
                      </b>
                    </div>
                  );
                })}
              </div>
            ))}
            {report ? (
              <div className="gc-card">
                <span className="gc-card-label">النقاط المتراكمة غيرُ المستبدلة (التزام — حقيقيّ)</span>
                <div className="gc-card-row">
                  <span>الآن</span>
                  <b dir="ltr">{fmt(report.outstanding_points)}</b>
                </div>
                <div className="gc-card-row">
                  <span>ما بقي في الصندوق</span>
                  <b dir="ltr">
                    {fmt(num(report.left_rider) + num(report.left_captain), 3)} {currency}
                  </b>
                </div>
              </div>
            ) : null}
          </div>

          <div className="gc-panels">
            <section className="gc-panel" aria-label="الأرقام">
              <h2>الأرقام — غيّرها وترى النتيجة فوراً</h2>
              <div className="gc-grid">
                <span />
                <span className="gc-head">الحالي</span>
                <span className="gc-head">{secondLabel}</span>
                {ROWS.map((row, index) => (
                  <Row
                    key={row.key}
                    label={row.money ? `${row.label} (${currency})` : row.label}
                    group={index === 0 || ROWS[index - 1].group !== row.group ? row.group : null}
                    current={base[row.key]}
                    proposed={next[row.key]}
                    onChange={(value) => setNext({ ...next, [row.key]: value })}
                  />
                ))}
              </div>
            </section>

            <section className="gc-panel" aria-label="الجوائز">
              <h2>الجوائز — كم رحلة، وكم يتحمّل الصندوق شهرياً</h2>
              {pro.prizes.length === 0 ? (
                <p className="ad-box-hint">لا هدايا في متجر هذه الدولة بعد — تُضاف من «نقاط الهدايا».</p>
              ) : (
                <div className="gc-table-wrap">
                  <table className="gc-table">
                    <thead>
                      <tr>
                        <th>الجائزة</th>
                        <th>النقاط ({secondLabel})</th>
                        <th>الكلفة ({currency})</th>
                        <th>الكميّة/شهر</th>
                        <th>رحلات الراكب</th>
                        <th>رحلات الكابتن</th>
                        <th>أشهر الراكب · الكابتن</th>
                        <th>يتحمّل/شهر راكب · كابتن</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pro.prizes.map((prize, index) => (
                        <tr key={prize.id}>
                          <td>{prize.name}</td>
                          <td dir="ltr">{fmt(prize.points)}</td>
                          <td>
                            <input
                              className="gc-input"
                              inputMode="decimal"
                              aria-label={`كلفة ${prize.name}`}
                              value={nextPrizes[index].cost}
                              disabled={prize.card}
                              onChange={(event) =>
                                setNextPrizes(nextPrizes.map((p, i) => (i === index ? { ...p, cost: event.target.value } : p)))
                              }
                            />
                          </td>
                          <td>
                            <input
                              className="gc-input"
                              inputMode="numeric"
                              aria-label={`كميّة ${prize.name}`}
                              value={nextPrizes[index].quantity}
                              onChange={(event) =>
                                setNextPrizes(nextPrizes.map((p, i) => (i === index ? { ...p, quantity: event.target.value } : p)))
                              }
                            />
                          </td>
                          <td dir="ltr">{prize.riderRides === null ? "—" : fmt(prize.riderRides)}</td>
                          <td dir="ltr">{prize.captainRides === null ? "—" : fmt(prize.captainRides)}</td>
                          <td dir="ltr">
                            {prize.riderMonths === null ? "—" : fmt(prize.riderMonths, 1)} · {prize.captainMonths === null ? "—" : fmt(prize.captainMonths, 1)}
                          </td>
                          <td dir="ltr">
                            {prize.limited ? (
                              <b className="gc-gain">بالكميّة</b>
                            ) : (
                              <>
                                <b className={prize.riderFits === 0 ? "gc-loss" : "gc-gain"}>{prize.riderFits ?? "—"}</b>
                                {" · "}
                                <b className={prize.captainFits === 0 ? "gc-loss" : "gc-gain"}>{prize.captainFits ?? "—"}</b>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="ad-box-hint">
                النقاطُ = الكلفة × «نقاط لكل وحدة عملة». ذاتُ الكميّة تُصرف حتى تنفد ولو لم يكفِ الصندوق، وكلفتُها كاملةً في «الالتزام».
                والتي بلا كميّة: «يتحمّل/شهر» = حصّةُ الدور من الصندوق ÷ كلفتها — صفرٌ بالأحمر: «نفدت لهذا الشهر». والأشهرُ لراكبٍ وكابتنٍ بنشاط العمود.
              </p>
            </section>
          </div>
        </div>
      )}
    </Shell>
  );
}

function Row({
  label,
  group,
  current,
  proposed,
  onChange,
}: {
  label: string;
  group: string | null;
  current: string;
  proposed: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      {group ? <span className="gc-group">{group}</span> : null}
      <span className="gc-label">{label}</span>
      <span className="gc-cur" dir="ltr">{digits(current || "—")}</span>
      <input
        className="gc-input"
        dir="ltr"
        inputMode="decimal"
        aria-label={`${label} — المقترح`}
        value={proposed}
        onChange={(event) => onChange(event.target.value)}
      />
    </>
  );
}
