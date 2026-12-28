/** طلبُ رحلة — TAXO 2.0 «R06» (Claude Design «Rider»)، **في المظهرين** — رُسم نهاريّاً، **والليليُّ برموز إسفلت الهوية نفسِها** (§٦٢/٣).
 *
 * **وجهٌ ثانٍ لورقة التأكيد لا ورقةٌ ثانية**: المنطقُ كلُّه من `useConfirmRide` — التقديرُ من الخلفية بكلِّ تبديل،
 * والكوبونُ يُتحقَّق منه هناك ويُعاد إن تغيّر التقدير، والمشاركةُ بموافقتيها، وطريقةُ الدفع تفضيلٌ محلّيّ، والحجزُ بموعده،
 * **وما يُرسل مع الطلب هو هو**. فلا يفترق الوجهان في طلبٍ ولا في رقمٍ ولا في شرط.
 *
 * **وسعرٌ على كلِّ فئةٍ كما رُسم** (§٦١-د: المطابقةُ التامّة) — **من الخلفية لا من الواجهة**: المختارةُ من تقدير الخطّاف
 * كما هو، **وكلُّ فئةٍ غيرها بنداء التقدير نفسِه** (`useCategoryFares`) — نداءٌ ومسارٌ من Mapbox لكلِّ فئةٍ مع كلِّ مسار،
 * **وهو كلفةُ تشغيلٍ على المالك قِيست وقُرِّرت** لا مالٌ يمسّ أحداً. وفئةٌ فشل تقديرُها لا رقمَ عليها — لا رقمَ يُخمَّن.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`TAXO2-DESIGN-CORRECTIONS.md` §٢٣):
 * - **«عائلي»**: لا فئةَ بها (`economy` · `comfort`). **و«نسائية» فئةً**: الخدمةُ النسائيةُ تفضيلٌ لا فئة — فبقي منتقي
 *   التفضيل بخياراته الثلاثة لمن عُرضت عليها الخدمة، كما هو اليوم (§61).
 * - **«4 ركاب · يصل خلال 3 د»**: لا مهلةَ قبل نقطة الالتقاط ولا عددَ مقاعد في الفئة — فالسطرُ وصفُ الفئة القائم.
 *
 * **و«RW2» وجهُ هذه الورقة نفسِها بتفضيل «كبتنة»** (§٦٢-ج/٢٣، `WomenRideT2.tsx` — وما لم يُبنَ منها بعلّته هناك): شارةُ «رحلة نسائية»
 * فوق المسار، والفئةُ بحافّة البرقوق و«كبتنة موثّقة»، و«اطلبي كبتنة» برقوقاً — **والطلبُ هو هو**.
 *
 * **وما في الورقة القائمة ولم يُرسم يبقى بلغة اللوحة**: المحطاتُ وترتيبُها · ملاحظةُ رسم الانتظار · المشاركة · رصيدُ
 * المحفظة · الحجز · الحدُّ الأدنى للأجرة · سطرُ «السعر النهائي قد يتغيّر». **و«رجوع» صار زرَّ السهم فوق الخريطة** كما رُسم.
 * **ومقدارُ الخصم وإزالةُ الكوبون** خلف لمسة «مطبّق» — الشارةُ كما رُسمت، والفعلُ باقٍ.
 *
 * **و«لشخص آخر»** (§٦٣-ج/١، `ForOtherT2.tsx`) — لا لوحةَ لها: بطاقةُ «المشاركة» خياراً، وشارةُ «لـ: الاسم» بعده، **ولا تُجمع مع
 * المشاركة ولا مع الحجز** (كلٌّ معطَّلٌ بعلّته حين يُختار الآخر). **وقنواتُ الدفع تضيق بالدافع** في الخطّاف لا هنا.
 *
 * **و«رسمُ المطار»** (§٦٣-ج/٢) — لا لوحةَ له: سطرٌ هادئٌ تحت الفئات يقول إن السعرَ **يشمله** للكبتن، من تقدير الخلفية
 * (`airport_fee`) — **ولا يُجمع إلى السعر شيء**: الرقمُ على الفئة وعلى الزرِّ هو هو.
 *
 * **و«حجزٌ مضمون»** (§٦٣-ج/٣) — لا لوحةَ له: مفتاحٌ داخل «موعد الانطلاق» بلغة صفِّ المشاركة ومفتاحِ الهوية (`Switch`)،
 * **بلا رقم رسمٍ** (لا بابَ عامٌّ ينشره قبل الحجز)، **ومعطَّلٌ بعلّته** لموعدٍ أقربَ من ساعتين.
 *
 * **و«الطرد»** (§٦٣-ج/٤، `ParcelT2.tsx`) — لا لوحةَ له: **الورقةُ نفسُها بفئة الاقتصادي وحدَها**، وورقةُ الطرد تُفتح أوّلَ ما تُفتح
 * (الشروطُ والمستلمُ ومن يدفع) ثمّ شارتُه «إلى: الاسم»، **وسطرُ «يشمل رسمَ الطرد» كسطر المطار** — والسعرُ هو هو من التقدير.
 * **ولا يُجمع مع «لشخص آخر» ولا المشاركة ولا الحجز** — كلٌّ معطَّلٌ بعلّته.
 *
 * **و«بالساعة»** (§٦٣-ج/٥، `HourlyT2.tsx`) — لا لوحةَ لها: **الورقةُ نفسُها بكتلة الساعات مكانَ الفئات** (الاقتصاديُّ وحدَه):
 * العدّادُ وسعرُ الساعة وكيلومتراتُها والمجموعُ ومن أين يُدفع المحجوز، **والوجهةُ اختياريّةٌ** («بلا وجهة»)، ولا «+» محطة.
 * **ولا تُجمع مع «لشخص آخر» ولا المشاركة ولا الحجز** — كلٌّ معطَّلٌ بعلّته. والسعرُ هو هو من التقدير.
 */

import { useEffect, useState } from "react";

import { estimateRide } from "@/api/endpoints";
import type { RideEstimate, VehicleCategory } from "@/api/types";
import { ErrorNote } from "@/components/ui/Feedback";
import { StopsEditor } from "@/components/home/StopsEditor";
import { useConfirmRide, waitingNote, waitingNoteShort, type ConfirmRideProps } from "@/components/home/useConfirmRide";
import { PAY_ICON_T2, PaymentPicker } from "@/components/payment/PaymentPicker";
import { earliest, latest, localInputValue } from "@/lib/bookings";
import { useFeature } from "@/lib/config";
import { CATEGORY_ICON, PAYMENT_METHOD_LABEL, VEHICLE_HINT, VEHICLE_LABEL } from "@/lib/labels";
import { MAX_STOPS } from "@/lib/multistop";
import { useSession } from "@/lib/session";
import { currencyLabel, digits, formatAmount, formatDistance, formatDuration, formatMoney } from "@/lib/utils";

import { ForOtherOptionT2, ForOtherSheetT2 } from "./ForOtherT2";
import { NegotiateBlockT2 } from "./NegotiationT2";
import { PackageOptionT2 } from "./PackageOptionT2";
import { HourlySheetT2 } from "./HourlyT2";
import { ParcelOptionT2, ParcelSheetT2 } from "./ParcelT2";
import { SheetT2 } from "./SheetT2";
import { TripPrefsT2 } from "./TripPrefsT2";
import { SheetModalT2 } from "./MoneyT2";
import { FirstRideQuoteT2, firstRideCta } from "./FirstRideT2";
import { nothingDue } from "@/lib/first-ride";
import { activeChips, compactAmount, oneLine } from "@/lib/order-sheet";
import { WomenRequestHeadT2 } from "./WomenRideT2";
import { DateField, Icon, Switch } from "@/taxo2";
import "./t2.css"; import { tr } from "@/lib/i18n";

/** رمزُ كلِّ فئةٍ كما رسمته اللوحة. */

/** «14 د» كما رسمتها اللوحة — والساعةُ فما فوقها بصيغة التطبيق نفسِها. */
function shortDuration(minutes: string | number) {
  const value = Math.round(Number(minutes));
  return Number.isFinite(value) && value < 60 ? tr("{0} د", { 0: value }) : formatDuration(minutes);
}

/** **تقديرُ كلِّ فئةٍ غيرِ المختارة** — بالحمولة نفسِها التي يرسلها الخطّاف، **ويُعاد مع كلِّ مسارٍ أو محطة**.
 *
 * والمختارةُ لا تُسأل هنا: الخطّافُ يسألها كما يسألها اليوم (ومعه الكوبونُ والمشاركة) — فلا نداءَ مكرّر. ومن بدّل
 * الفئةَ سأل الخطّافُ الجديدةَ كما يسأل اليوم، **وبقي رقمُ القديمة ممّا سُئل قبل**. */
function useCategoryFares(
  props: ConfirmRideProps,
  /** **الفئاتُ المعروضةُ لا فئاتُ السوق** — والطردُ الاقتصاديُّ وحدَه، فلا تقديرَ لفئةٍ لا تُرسم. */
  categories: VehicleCategory[],
  selected: VehicleCategory,
  selectedEstimate: RideEstimate | null,
): Partial<Record<VehicleCategory, RideEstimate>> {
  const { pickup, dropoff, stops } = props;
  const [fares, setFares] = useState<Partial<Record<VehicleCategory, RideEstimate>>>({});
  // **مفتاحٌ نصّيٌّ للفئات** لا المصفوفةُ نفسُها: بديلُها الافتراضيُّ (`["economy"]`) مصفوفةٌ جديدةٌ كلَّ رسم فتدور الحلقة
  const key = categories.join(",");

  useEffect(() => {
    let cancelled = false;
    setFares({});
    for (const category of key.split(",") as VehicleCategory[]) {
      if (category === selected) continue;
      estimateRide({
        pickup,
        dropoff,
        vehicle_category: category,
        stops: stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
      })
        .then((value) => !cancelled && setFares((previous) => ({ ...previous, [category]: value })))
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
    // **المختارةُ ليست في التبعيات عمداً**: تبديلُ الفئة لا يغيّر سعرَ غيرها — والخطّافُ يسأل الجديدة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup, dropoff, stops, key]);

  // تقديرُ الخطّاف للمختارة يُحفظ رقماً لها حين تصير غيرَ مختارة
  useEffect(() => {
    if (selectedEstimate && selectedEstimate.vehicle_category === selected) {
      setFares((previous) => ({ ...previous, [selected]: selectedEstimate }));
    }
  }, [selected, selectedEstimate]);

  return fares;
}

/** **المبلغُ بخطّين كما رُسم** — الرقمُ بخطِّ الأرقام والعملةُ صغيرةً خافتة. */
function Fare({ estimate }: { estimate: RideEstimate }) {
  return (
    <span className="t2-cat-price">
      <span dir="ltr" className="t2-cat-amount">{formatAmount(estimate.estimated_fare, estimate.currency)}</span>
      <span className="t2-cat-cur">{currencyLabel(estimate.currency)}</span>
    </span>
  );
}

const PREFERENCES = [
  { value: "female", label: tr("إناث") },
  { value: "male", label: tr("ذكور") },
  { value: "any", label: tr("الجميع") },
] as const;

export function ConfirmRideT2(props: ConfirmRideProps) {
  const {
    pickupAddress,
    dropoffAddress,
    categories,
    onEditDestination,
    requesting,
    requestError,
    stops,
    onStopsChange,
    onAddStop,
    blockedByPreference,
    onClearPreference,
    blockedByPayment = false,
    onOpenUnconfirmed,
    countryConfig,
    eta,
    available,
  } = props;
  const c = useConfirmRide(props);
  // **«تفاوض»** (SPEC §٩٢) — سعرُ الراكب كما يكتبه، و`null` بالسعر العاديّ. **وحيث نشر التقديرُ حدَّه وحدَه**: سوقٌ مشتعلٌ وفئةٌ
  // داخلة، **ولا يُجمع مع طردٍ ولا ساعاتٍ ولا مشاركةٍ ولا كوبونٍ ولا حجز** — وما يُختار منها يُطفئه بعلّته لا صامتاً
  const [bargain, setBargain] = useState<string | null>(props.initialOffer ?? null);
  const bargainOffered =
    Boolean(c.estimate?.negotiation_minimum) && !c.loading && !c.parcelMode && !c.hourlyMode && !c.scheduling;
  // **باقةُ الكيلومترات** (SPEC §١٦٧) — تُختار حين تقول الخلفيةُ إنها تصلح لهذه الرحلة، **ولا تجتمع مع كوبونٍ ولا مشاركةٍ ولا تفاوضٍ**
  // **ولا طردٍ ولا ساعاتٍ ولا حجزٍ ولا رحلةٍ لغيره** — فالخلفيةُ تردّ الجمعَ، والورقةُ لا ترسله
  const [packageOn, setPackageOn] = useState(false);
  const packageOffered =
    c.estimate?.package?.eligible === true && !c.loading && !c.parcelMode && !c.hourlyMode && !c.scheduling && !c.forOther && !c.freeOffer;
  const usingPackage = packageOn && packageOffered;
  const bargaining = bargain !== null && bargainOffered && !c.share && !c.applied && !usingPackage;
  // **الرحلةُ الأولى علينا** — والرمزُ المحفوظُ لا يُرسل معها فيبقى لرحلةٍ قادمة
  const free = c.freeOffer !== null && !c.loading && !bargaining;
  // **حججُ الطلب مرّةً واحدة** — يرسلها «اطلب» و«اشحن مبلغ الرحلة الآن» معاً فلا يفترقان (§٨٨/١)
  const requestArgs: Parameters<ConfirmRideProps["onRequest"]> = [
    c.category,
    c.preference,
    usingPackage || free ? undefined : c.applied?.code,
    // **والمشاركةُ لا تُرسل مع رحلةٍ لغيره ولا مع طرد** — الخياراتُ لا تُجمع في الورقة، وهذا يمنع ما قد يبقى منها
    {
      share: c.shareReady && !c.forOther && !usingPackage,
      shareGenderConfirmed: c.shareReady && c.shareGuarded && !c.forOther && !usingPackage,
    },
    c.forOther ?? undefined,
    c.parcel ?? undefined,
    // **الساعاتُ ومن أين يُدفع محجوزُها** (§٦٣-ج/٥) — وغيابُها رحلةٌ عاديّة
    c.hourly ?? undefined,
    // **والطريقةُ المرسومةُ على الورقة** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١) — والرئيسيةُ تقرّر أتُرسل (المفتاح).
    // **ولا طريقةَ للساعات**: محجوزُها هو طريقتُها، والورقةُ لا ترسم منتقيَ الدفع لها
    // **ورحلةُ الباقة بقناة المحفظة** — والكابتنُ يرى «محفظة» وحدَها (أمرُ المالك ٤أ)
    c.hourlyMode ? undefined : usingPackage ? "wallet" : c.payMethod?.method,
    bargaining && bargain ? bargain : undefined,
    usingPackage,
    free,
  ];
  // **مفتاحُ «المطار» في سوق الراكب** (§٦٣-ج/٢) — مطفأً لا سطرَ ولو وصل رسمٌ (والخلفيةُ لا ترسله مطفأً أصلاً)
  const { user } = useSession();
  const airport = useFeature(user?.country_code, "airport_enabled");
  const currency = c.estimate?.currency ?? countryConfig?.currency;
  // **الطردُ بفئة الاقتصادي وحدَها** (§٦٣-ج/٤) — ولو لم تكن أوّلَ فئات السوق؛ والخطّافُ يسأل تقديرَها بالرسم. **والساعاتُ مثلُه**
  // (§٦٣-ج/٥) — فلا تقديرَ لفئةٍ لا تُطلب
  const shown: VehicleCategory[] = c.parcelMode || c.hourlyMode ? [c.category] : categories;
  const fares = useCategoryFares(props, shown, c.category, c.loading ? null : c.estimate);
  // **تفصيلُ الكوبون خلف لمسة «مطبّق»**: مقدارُ الخصم وإزالتُه — الشارةُ كما رُسمت، والفعلُ باقٍ
  const [promoOpen, setPromoOpen] = useState(false);
  // **ورقةُ «لشخص آخر»** (§٦٣-ج/١) — مفتوحةٌ للاختيار أو للتعديل؛ والمسوّدةُ نفسُها في `useConfirmRide`
  const [forOtherOpen, setForOtherOpen] = useState(false);
  // **ورقةُ الطرد تُفتح أوّلَ ما تُفتح الورقة** (§٦٣-ج/٤: «الوجهةُ ثمّ ورقةُ الطرد») ما دام لا مستلمَ مكتوب — **وورقةٌ عادت بعد
  // إضافة محطةٍ تجد مسوّدتَها** (`Home`) فلا تُفتح ثانيةً
  const [parcelOpen, setParcelOpen] = useState(() => c.parcelMode && c.parcel === null);
  const parcelPending = c.parcelMode && c.parcel === null;
  // **علّةُ ما لا يُجمع** — مع الطرد أو مع الساعات، بسطرٍ قصيرٍ تحت ما عُطِّل
  const parcelOff = c.parcelMode ? tr("لا تُجمع مع الطرد.") : c.hourlyMode ? tr("لا تُجمع مع الرحلة بالساعة.") : null;
  // **RW2 — الطلبُ النسائيّ** (§٦٢-ج/٢٣): تفضيلُ هذا الطلب «كبتنة» لمن عُرضت عليها الخدمة — **وهي تغيّره من المنتقي نفسِه**
  const women = c.women.available && c.preference === "female";
  // **ولا «0 م · 2 س» للساعات** (§٦٣-ج/٥): سعرُها ساعاتٌ لا طريق، فمسافةُ تقديرها صفرٌ ومدّتُها ساعاتُها — سطرٌ بلا معنى
  const meta =
    c.estimate && !c.loading && !c.hourlyMode
      ? `${formatDistance(c.estimate.distance_km)} · ${shortDuration(c.estimate.duration_min)}`
      : null;
  // **وجهةُ الساعات اختياريّة** — بلاها يُقال ذلك مكانَ العنوان، واللمسةُ تفتح البحثَ كما تفتحه لكلِّ وجهة
  const noDestination = c.hourlyMode && !c.hourlyDestination;

  // ── **ورقةُ الطلب الجديدة** (SPEC §١٠٢، `rider_order_sheet_v2`) — **مطفأةً كلُّ ما يُرسم هو هو حرفاً**: الكتلُ أدناه تُرسم في مواضعها
  // القديمة، ومشتعلةً تنتقل إلى «خيارات» والشريطِ الثابت. **ولا يتغيّر طلبٌ ولا رقم** — الطلبُ هو هو والسعرُ من الخلفية
  const v2 = c.sheetV2 && !c.hourlyMode;
  const [optionsOpen, setOptionsOpen] = useState(false);
  // **المسارُ المرسومُ هو مسارُ الأجرة** — شكلُ نداء التسعير نفسِه (`route_geometry`)، ويُمحى بإغلاق الورقة
  const routePreview = v2 && !c.loading ? (c.estimate?.route_geometry ?? null) : null;
  const { onRoutePreview } = props;
  useEffect(() => {
    onRoutePreview?.(routePreview);
  }, [routePreview, onRoutePreview]);
  useEffect(() => () => onRoutePreview?.(null), [onRoutePreview]);
  /** «12 د.أ» بلا أصفارٍ كسريّة، و«12.500 د.أ» بها — **كتابةٌ لا حساب** (`compactAmount`) */
  const v2Money = (amount: string) => `${compactAmount(formatAmount(amount, currency))} ${currencyLabel(currency)}`;
  // **«خيارات» حاضرةٌ دائماً** منذ تفضيلات الرحلة (SPEC §١٦٦) — هي فيها لكلِّ طلبٍ عاديّ، والورقةُ تُخفيها إن خلت قائمةُ الدولة
  const optionsOffered = true;
  const chips = activeChips({
    bargain: bargaining,
    share: c.share && !c.parcelMode,
    forOther: c.forOther !== null,
    scheduling: c.scheduling,
  });
  const chipLabel = (key: string) =>
    key === "bargain"
      ? tr("تفاوض")
      : key === "share"
        ? tr("مشاركة")
        : key === "forOther"
          ? tr("لـ: {0}", { 0: c.forOther?.name ?? "" })
          : tr("موعد");
  const optionsRow = optionsOffered ? (
    <div className="t2-v2-options">
      <button type="button" className="t2-v2-chip" onClick={() => setOptionsOpen(true)}>
        <Icon name="add" />
        {tr("خيارات")}
      </button>
      {chips.map((key) => (
        <button key={key} type="button" className="t2-v2-chip on" onClick={() => setOptionsOpen(true)}>
          {chipLabel(key)}
        </button>
      ))}
    </div>
  ) : null;

  const negotiateNode = (
    <>
      {/* **«اقترح سعرك»** (SPEC §٩٢) — حيث نشر التقديرُ حدَّه، **ومطفأٌ بعلّته مع المشاركة أو الكوبون** */}
      {bargainOffered && c.estimate ? (
        c.share || c.applied ? (
          <p className="t2-sheet-fine">{tr("«تفاوض» لا يُجمع مع المشاركة ولا الكوبون.")}</p>
        ) : (
          <NegotiateBlockT2 estimate={c.estimate} offer={bargain} onChange={setBargain} />
        )
      ) : null}

    </>
  );
  const payNode = (
    <>
      {/* **الدفعُ والكوبونُ صفٌّ واحد** كما رُسم — وكلٌّ بشرطه: لا منتقٍ بقناةٍ وحيدة، ولا كوبونَ حيث المفتاحُ مطفأ.
          **ولا منتقيَ قناةٍ للساعات** (§٦٣-ج/٥): من أين يُدفع المحجوزُ اختيارُها في كتلتها، ومنتقٍ ثانٍ بجانبه يُقرأ خياراً ثانياً
          للشيء نفسِه — وما زاد يُدفع في النهاية من شاشة الدفع كأيِّ رحلة */}
      {/* **ورحلةٌ لا شيءَ عليها لا تسأل كيف يُدفع**؛ ولا كوبونَ مع الرحلة الأولى */}
      {free && nothingDue(c.freeOffer?.due_amount) ? null : (c.payMethod && c.channels.length > 1 && !c.hourlyMode) || (c.promoEnabled && !bargaining && !free) ? (
        <div className="t2-payrow">
          {c.payMethod && c.channels.length > 1 && !c.hourlyMode ? (
            <button type="button" className="t2-payrow-pay" onClick={() => c.setPickingPay(true)}>
              <Icon name={PAY_ICON_T2[c.payMethod.method]} />
              {PAYMENT_METHOD_LABEL[c.payMethod.method]}
              <Icon name="expand_more" className="t2-payrow-more" />
            </button>
          ) : null}
          {c.payMethod && c.channels.length > 1 && !c.hourlyMode && c.promoEnabled && !bargaining && !free ? (
            <span className="t2-payrow-sep" />
          ) : null}
          {c.promoEnabled && !bargaining && !free ? (
            c.applied ? (
              <button
                type="button"
                className="t2-payrow-promo"
                aria-expanded={promoOpen}
                onClick={() => setPromoOpen((open) => !open)}
              >
                <Icon name="sell" />
                <span dir="ltr">{c.applied.code}</span>{" "}{tr("مطبّق")}
              </button>
            ) : c.couponOpen ? null : (
              <button type="button" className="t2-payrow-coupon" onClick={() => c.setCouponOpen(true)}>
                <Icon name="sell" />
                {tr("عندي كوبون خصم")}
              </button>
            )
          ) : null}
        </div>
      ) : null}

      {/* **أجرةٌ عند حدِّ العروض أو تحته** (قرارُ المالك ١٨/١٢) — سطرٌ صغيرٌ هادئٌ من الخلفية (`offer_floor_note`): العرضُ لا يُطبَّق
          على هذا المشوار، ولا يُستهلك، ويبقى لمشوارٍ قادم. ولا يُرسم حيث لا حدّ */}
      {c.estimate?.offer_floor_note && !bargaining && !free ? (
        <p className="t2-floor-note" data-testid="offer-floor-note">
          <Icon name="help" />
          <span>{c.estimate.offer_floor_note}</span>
        </p>
      ) : null}

      {/* **تفصيلُ الكوبون المطبَّق** — مقدارُه كما ردّته الخلفية، وإزالتُه كما كانت (`أزل الكوبون`) */}
      {c.promoEnabled && c.applied && promoOpen && !free ? (
        <div className="t2-promo-detail">
          <span>
            {tr("خصم")}{" "}{formatMoney(c.applied.discount, c.applied.currency)}
            {c.applied.on_accept ? ` — ${tr("عند قبول كابتنٍ مشارك")}` : ""}
          </span>
          <button
            type="button"
            className="t2-promo-remove"
            onClick={() => {
              c.setApplied(null);
              c.setCouponInput("");
              c.setCouponError(null);
              setPromoOpen(false);
            }}
          >
            {tr("أزل الكوبون")}
          </button>
        </div>
      ) : null}

      {c.promoEnabled && !c.applied && c.couponOpen && !free ? (
        <div className="t2-coupon">
          <label className="t2-coupon-label" htmlFor="promo">
            {tr("رمز الكوبون")}
          </label>
          <div className="t2-coupon-row">
            <input
              id="promo"
              dir="ltr"
              autoFocus
              maxLength={32}
              placeholder="WELCOME"
              className="t2-input t2-coupon-input"
              value={c.couponInput}
              onChange={(event) => c.setCouponInput(event.target.value)}
            />
            <button
              type="button"
              className="t2-button primary t2-coupon-apply"
              disabled={c.couponInput.trim().length < 2 || !c.estimate || c.checking}
              onClick={() => void c.apply()}
            >
              {c.checking ? "…" : tr("تطبيق")}
            </button>
          </div>
          <ErrorNote message={c.couponError} className="t2-error" />
        </div>
      ) : null}

    </>
  );
  const shareNode = (
    <>
      {/* **المشاركة** (12-ي) بموافقتيها — وتُخفى ما دام لا سعرَ لها */}
      {c.shareOffered && !bargaining ? (
        <div className="t2-share">
          <label className="t2-share-row">
            <input
              type="checkbox"
              className="t2-check"
              checked={c.share && !c.parcelMode && !c.hourlyMode}
              // **ولا تُجمع مع رحلةٍ لشخصٍ آخر** (§٦٣-ج/١) **ولا مع طرد** (§٦٣-ج/٤) **ولا مع الساعات** (§٦٣-ج/٥) — والعلّةُ
              // مكتوبةٌ تحتها لا زرٌّ ميّتٌ بلا سبب
              disabled={c.forOther !== null || c.parcelMode || c.hourlyMode}
              onChange={(event) => {
                c.setShare(event.target.checked);
                if (!event.target.checked) c.setShareGendered(false);
              }}
            />
            <span className="t2-share-main">
              <span className="t2-share-title">
                <Icon name="group" />
                {tr("شارك الرحلة ووفّر")}
              </span>
              <span className="t2-share-body">
                {parcelOff ? (
                  parcelOff
                ) : c.forOther !== null ? (
                  tr("لا تُجمع مع رحلةٍ لشخصٍ آخر.")
                ) : (
                  <>
                    {tr("قد ينضم راكبٌ آخر في طريقك، وتدفع")}{" "}{formatMoney(c.estimate!.share_fare!, c.estimate?.currency)}{" "}{tr("بدل")}{" "}
                    {formatMoney(c.estimate!.estimated_fare, c.estimate?.currency)}{" "}{tr("— وتصل متأخراً قليلاً. والسعرُ لك حتى لو لم يوجد شريك.")}

                  </>
                )}
              </span>
            </span>
          </label>
          {c.share && c.shareGuarded && !c.parcelMode && !c.hourlyMode ? (
            <label className="t2-share-row t2-share-guard">
              <input
                type="checkbox"
                className="t2-check"
                checked={c.shareGendered}
                onChange={(event) => c.setShareGendered(event.target.checked)}
              />
              <span className="t2-share-body">
                {tr("طلبكِ يحدّد جنس الكابتن. أوافق على أن تشاركني الرحلةَ")}{" "}<b>{tr("راكبةٌ أخرى")}</b>{" "}{tr("— ولن يُضاف راكبٌ من غير ذلك.")}
              </span>
            </label>
          ) : null}
        </div>
      ) : null}

    </>
  );
  const forOtherNode = (
    <>
      {/* **«لشخص آخر»** (§٦٣-ج/١) — حيث المفتاحُ مشتعلٌ وليس حجزاً، **ومعطَّلٌ بعلّته مع المشاركة** */}
      {c.forOtherOffered ? (
        <ForOtherOptionT2
          draft={c.forOther}
          blockedBy={
            c.parcelMode
              ? tr("لا تُجمع مع الطرد — المستلمُ هو الطرفُ الآخر.")
              : c.hourlyMode
                ? tr("لا تُجمع مع الرحلة بالساعة.")
                : c.share
                  ? tr("لا تُجمع مع مشاركة الرحلة — ألغِ المشاركةَ لتطلبها لغيرك.")
                  : null
          }
          onOpen={() => setForOtherOpen(true)}
          onClear={() => c.setForOther(null)}
        />
      ) : null}

    </>
  );
  const scheduleNode = (
    <>
      {/* **حدّد موعداً** (12-ط) — زرٌّ ثانويٌّ لا مساوٍ للأول، ويُخفى حيث المفتاح مطفأ */}
      {c.scheduled ? (
        c.scheduling ? (
          <div className="t2-schedule">
            <label className="t2-coupon-label" htmlFor="booking-when">
              {tr("موعد الانطلاق")}
            </label>
            {/* **لا `<input type="datetime-local">` ظاهراً**: كان يرسم خاناتِه بحروفٍ معكوسة (§٦٢/٢٠) — `DateField` */}
            <DateField
              id="booking-when"
              kind="datetime-local"
              label={tr("موعد الانطلاق")}
              value={c.when}
              min={localInputValue(earliest())}
              max={localInputValue(latest())}
              onChange={c.setWhen}
            />
            {/* **«حجزٌ مضمون»** (§٦٣-ج/٣) — حيث المفتاحُ مشتعلٌ وحدَه، **ومعطَّلٌ بعلّته** لموعدٍ أقربَ من ساعتين */}
            {c.guaranteeOffered ? (
              <button
                type="button"
                role="switch"
                aria-checked={c.guaranteed}
                className="t2-guarantee"
                disabled={!c.guaranteeFits}
                onClick={() => c.setGuaranteed(!c.guaranteed)}
              >
                <span className="t2-share-main">
                  <span className="t2-share-title">
                    <Icon name="verified_user" />
                    {tr("حجزٌ مضمون")}
                  </span>
                  {/* **بلا رقم**: لا بابَ عامٌّ ينشر الرسمَ قبل الحجز — **والمبلغُ المجمَّدُ يظهر على الحجز نفسِه** في «رحلاتي
                      المجدولة». ورقمٌ يُكتب هنا من عندنا يفترق عن إعداد السوق أوّلَ تعديل */}
                  <span className="t2-share-body">
                    {tr("كابتنٌ يُحجز لك مسبقاً ويؤكّد قبل موعدك بساعة. رسمُ الضمان من محفظتك، يُردّ إن لم نجد كابتناً أو تأخّر.")}
                  </span>
                  {c.guaranteeFits ? null : (
                    <span className="t2-guarantee-why">{tr("يُطلب قبل موعده بساعتين على الأقل — اختر موعداً أبعد.")}</span>
                  )}
                </span>
                <Switch on={c.guaranteed} />
              </button>
            ) : null}
            <p className="t2-sheet-fine">
              {tr("نبدأ البحث عن كابتنٍ قبل موعدك بعشر دقائق.")}{" "}<b>{tr("والسعر يُحسب عند التنفيذ")}</b>{" "}{tr("— الرقمُ أعلاه تقديرُ اليوم.")}
            </p>
            <div className="t2-schedule-row">
              <button
                type="button"
                className="t2-button primary"
                disabled={!c.when}
                onClick={() => props.onSchedule(c.category, c.preference, c.when, c.guaranteed, free)}
              >
                {/* **الاسمُ واحدٌ في الحالين** — «ثبّت الحجز المضمون» يلتفّ سطرين في نصف الصفّ، والمفتاحُ فوقه يقول أيَّهما */}
                {tr("ثبّت الحجز")}
              </button>
              <button type="button" className="t2-button secondary" onClick={() => c.setScheduling(false)}>
                {tr("إلغاء")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="t2-button secondary t2-schedule-open"
              // **الحجزُ لا يحمل رحلةً لغيره بعد** (`createBooking`) — وحجزٌ يُثبَّت بلا راكبه يُسقط ما كتبه صاحبُه صامتاً.
              // **ولا طرداً** (§٦٣-ج/٤): حجزٌ يُثبَّت بلا مستلمٍ ولا إقرارٍ يصير رحلةً عاديّة. **ولا ساعات** (§٦٣-ج/٥): الحجزُ لا يحملها
              disabled={c.forOther !== null || c.parcelMode || c.hourlyMode}
              onClick={() => {
                c.setWhen(localInputValue(earliest()));
                c.setScheduling(true);
              }}
            >
              <Icon name="event_upcoming" />
              {tr("حدّد موعداً")}
            </button>
            {c.parcelMode ? (
              <p className="t2-sheet-fine">{tr("الحجزُ لموعدٍ لا يحمل طرداً — يُطلب الطردُ الآن.")}</p>
            ) : c.hourlyMode ? (
              <p className="t2-sheet-fine">{tr("الحجزُ لموعدٍ لا يحمل الرحلةَ بالساعة — تُطلب الآن.")}</p>
            ) : c.forOther !== null ? (
              <p className="t2-sheet-fine">{tr("الحجزُ لموعدٍ لا يحمل رحلةً لشخصٍ آخر بعد — أزِل «لـ:")}{" "}{c.forOther.name}{tr("» لتحجز.")}</p>
            ) : null}
          </>
        )
      ) : null}

    </>
  );

  return (
    <SheetT2
      snap={v2}
      tall={c.freeOffer !== null}
      footer={
        <>
          {/* **سطرُ الخطأ فوق الزرِّ مباشرةً** — بشرط الورقة القائمة نفسِه. **وطردٌ مخفيٌّ في السوق يُقال هنا** قبل طلبٍ يرتدّ.
              **ومنعُ الدفع السابق يُقال في بطاقته بزرّه** (`blockedByPayment`) لا سطراً ثانياً بالنصِّ نفسِه */}
          {blockedByPreference || blockedByPayment ? null : (
            <ErrorNote
              message={
                c.error ??
                requestError ??
                (c.parcelUnavailable
                  ? c.parcelFetch
                    ? tr("«أحضر غرضي» غيرُ متاحةٍ في بلدك الآن.")
                    : tr("الطرد غيرُ متاحٍ في بلدك الآن.")
                  : c.hourlyBlocked
                    ? tr("الرحلةُ بالساعة غيرُ متاحةٍ في بلدك الآن.")
                    : null)
              }
              className="t2-error"
            />
          )}
          {c.estimate && !c.loading && !c.parcelMode && !c.hourlyMode && !c.scheduling && !c.forOther ? (
            <PackageOptionT2 estimate={c.estimate} on={usingPackage} onChange={setPackageOn} />
          ) : null}
          {v2 ? <div className="t2-v2-bar">{payNode}</div> : null}
          <button
            type="button"
            className={women ? "t2-cta women" : "t2-cta"}
            // **وساعاتٌ تعثّر تقديرُها لا تُطلب على رقمها القديم** (`hourlyBlocked`)
            disabled={!c.estimate || c.loading || requesting || c.parcelUnavailable || c.hourlyBlocked}
            aria-busy={requesting}
            onClick={() =>
              // **طردٌ بلا مستلمٍ يفتح ورقتَه** لا طلباً ترفضه الخلفية — والزرُّ يقول ذلك باسمه
              parcelPending
                ? setParcelOpen(true)
                : props.onRequest(...requestArgs)
            }
          >
            <span>
              {requesting
                ? tr("نرسل طلبك…")
                : parcelPending
                  ? c.parcelFetch
                    ? tr("أكمل بيانات الغرض")
                    : tr("أكمل بيانات الطرد")
                  : c.parcelMode
                    ? c.parcelFetch
                      ? tr("اطلب إحضار غرضك")
                      : tr("اطلب توصيل الطرد")
                    : c.hourlyMode
                      ? tr("اطلب بالساعة")
                      : bargaining
                        ? tr("تفاوض")
                      : free && c.estimate
                        ? firstRideCta(c.freeOffer ?? { covered_amount: "0", due_amount: "0" }, c.estimate.currency)
                      : women
                        ? tr("اطلبي كابتنة")
                        : tr("اطلب {0}", { 0: VEHICLE_LABEL[c.category] })}
            </span>
            {/* **الرقمُ آخرُ ما تقع عليه العين** — ويختفي ما دام يُحسب: رقمٌ قديمٌ على زرِّ التزامٍ أسوأ من لا رقم */}
            {bargaining && bargain ? (
              <span className="t2-cta-price">{v2 ? v2Money(bargain) : formatMoney(bargain, currency)}</span>
            ) : c.shownFare && !free && !c.loading && !c.parcelUnavailable && !c.hourlyBlocked ? (
              <span className="t2-cta-price">{v2 ? v2Money(c.shownFare) : formatMoney(c.shownFare, currency)}</span>
            ) : null}
          </button>
        </>
      }
    >
      {/* **سطرُ الانطلاق — تأكيدٌ لطيفٌ بلا نافذة** (أمرُ المالك ٢٠٢٦-١١-١٩/٣): يُبرَز مرّةً ثمّ يهدأ، و«تغيير» يفتح الدبّوسَ أو البحث،
          **و«اطلب» بلا تغييرٍ هو التأكيد** — لا يُسأل ثانيةً */}
      {props.pickupConfirm ? (
        <div
          className={[
            "t2-pickup-confirm",
            props.pickupConfirm.line.pulse ? "pulse" : "",
            props.pickupConfirm.line.kind === "approx" ? "approx" : "",
          ].join(" ").trim()}
          role="status"
        >
          <Icon name="my_location" className="t2-pickup-confirm-icon" />
          <span className="t2-pickup-confirm-text">{props.pickupConfirm.line.text}</span>
          <button type="button" className="t2-chip t2-pickup-confirm-change" onClick={props.pickupConfirm.onChange}>
            {props.pickupConfirm.line.adjust ? tr("اضبط الدبّوس") : tr("تغيير")}
          </button>
        </div>
      ) : null}

      {/* **RW2: الشارةُ والمسافةُ فوق المسار** — والمسافةُ في رأس الفئات في غيره */}
      {women ? <WomenRequestHeadT2 meta={meta} /> : null}

      {/* المسار: «من» و«إلى» بنقطتيهما، و«+» محطةٌ في الطريق */}
      <div className={v2 ? "t2-reqroute v2" : "t2-reqroute"}>
        <span className="t2-route-from" aria-hidden="true" />
        <div className="t2-route-text">
          <div className="t2-route-label">{tr("من")}</div>
          {/* **وموقعُ الجهاز بعنوانه من Mapbox** كما رُسم («شارع الرينبو، جبل عمّان») — للعرض وحدَه */}
          <div className="t2-route-value">
            {v2
              ? oneLine(pickupAddress ?? props.pickupLine) || tr("نقطة الانطلاق المحددة")
              : (pickupAddress ?? props.pickupLine ?? tr("نقطة الانطلاق المحددة"))}
          </div>
          {/* **نقطةُ التقاطٍ أسهل** (البند ١١) — الراكبُ يقبل أو يُبقي دبّوسه */}
          {props.pickupSuggestion ? (
            <div className="t2-pickup-hint" role="group" aria-label={tr("نقطة التقاط أسهل")}>
              <span className="t2-pickup-hint-text">
                {props.pickupSuggestion.name
                  ? tr("نقطة التقاط أسهل: «{name}» على بُعد {m} م", {
                      name: props.pickupSuggestion.name,
                      m: digits(props.pickupSuggestion.distance_m),
                    })
                  : tr("يلتقي الركّابُ عادةً على بُعد {m} م من دبّوسك", { m: digits(props.pickupSuggestion.distance_m) })}
              </span>
              <span className="t2-pickup-hint-actions">
                <button type="button" className="t2-chip" onClick={props.pickupSuggestion.onUse}>
                  {tr("استعملها")}
                </button>
                <button type="button" className="t2-chip" onClick={props.pickupSuggestion.onKeep}>
                  {tr("أبقِ دبّوسي")}
                </button>
              </span>
            </div>
          ) : null}
        </div>
        <span />
        <span className="t2-route-join" aria-hidden="true" />
        <span />
        <span />
        <span className="t2-route-to" aria-hidden="true" />
        <button type="button" className="t2-route-text t2-route-edit" onClick={onEditDestination}>
          <span className="t2-route-label">{c.hourlyMode ? tr("إلى · اختياريّة") : tr("إلى")}</span>
          <span className="t2-route-value">
            {noDestination
              ? tr("بلا وجهة — تقولها للكابتن")
              : v2
                ? oneLine(dropoffAddress) || tr("الوجهة المحددة")
                : (dropoffAddress ?? tr("الوجهة المحددة"))}
          </span>
        </button>
        {/* **ولا «+» محطةٍ للساعات** (§٦٣-ج/٥) — الخلفيةُ ترفض المحطاتِ معها، والراكبُ يقول وجهاتِه للكبتن في الطريق */}
        {c.multiStop && stops.length < MAX_STOPS && !c.hourlyMode ? (
          <button type="button" className="t2-route-add" onClick={onAddStop} aria-label={tr("إضافة محطة")}>
            <Icon name="add" />
          </button>
        ) : (
          <span />
        )}
      </div>

      {c.multiStop && !c.hourlyMode ? (
        <StopsEditor
          stops={stops}
          onChange={onStopsChange}
          waitingNote={v2 ? waitingNoteShort(c.estimate) : waitingNote(c.estimate)}
          compact={v2}
        />
      ) : null}

      {/* **التذكرةُ تحت المسار مباشرةً** — ما يدفعه أوّلُ ما يُقرأ، والفئاتُ تحتها تغيّره */}
      {free && c.estimate && c.freeOffer && c.freeFare ? (
        <FirstRideQuoteT2 quote={c.freeOffer} fare={c.freeFare} currency={c.estimate.currency} method={c.payMethod?.method ?? null} payer={c.freePayer} />
      ) : null}

      {/* **كتلةُ الساعات مكانَ الفئات** (§٦٣-ج/٥) — الاقتصاديُّ وحدَه، والعدّادُ ومن أين يُدفع المحجوز؛ والمسوّدةُ عند `Home` */}
      {c.hourlyMode && c.hourly && c.setHourly ? (
        <HourlySheetT2
          estimate={c.estimate}
          loading={c.loading}
          draft={c.hourly}
          onChange={c.setHourly}
          currency={currency}
        />
      ) : null}

      {/* **والفئاتُ لكلِّ طلبٍ غيرِ الساعات** — كتلتُها أعلاه تقول «اقتصادي» ومجموعَها، ورقمٌ ثانٍ على بطاقةٍ وحيدةٍ يكرّره */}
      {c.hourlyMode ? null : (
        <>
          <div className="t2-pick-head">
            <span className="t2-pick-title">{tr("اختر الفئة")}</span>
            {meta && !women ? <span className="t2-pick-meta">{meta}</span> : null}
          </div>
          <div className={v2 ? "t2-cats v2" : "t2-cats"} role="radiogroup" aria-label={tr("الفئة")}>
            {shown.map((option) => {
              const on = option === c.category;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`t2-cat${on ? " on" : ""}${women ? " women" : ""}`}
                  onClick={() => c.setCategory(option)}
                >
                  <span className="t2-cat-icon">
                    <Icon name={CATEGORY_ICON[option] ?? "local_taxi"} art car={option} />
                  </span>
                  <span className="t2-cat-main">
                    <span className="t2-cat-name">{VEHICLE_LABEL[option]}</span>
                    {/* **RW2: «كبتنة موثّقة»** — طلبُ «كبتنة» لا يُسنَد إلا لمختومةٍ من هويتها (`dispatch`) */}
                    {v2 ? (
                      // **بلا «غير متاح قريباً» ولا أيِّ نصِّ إتاحة** (§١٠٢/١) — شاشةُ البحث تقول وُجد أم لا؛ والوصولُ إن عُرف، والوصفُ للمختارة
                      <span className="t2-cat-hint">
                        {eta?.[option] ? tr("يصل خلال {0} د", { 0: eta[option] }) : null}
                        {on ? (
                          <>
                            {eta?.[option] ? " · " : null}
                            {women ? tr("كابتنة موثّقة") : VEHICLE_HINT[option]}
                          </>
                        ) : null}
                      </span>
                    ) : (
                      <span className="t2-cat-hint">
                        {women ? tr("كابتنة موثّقة") : VEHICLE_HINT[option]}
                        {/* **«· يصل خلال 3 د» كما رُسم** (§٦٢-ج/١٠) — أقربُ كبتنٍ متاحٍ من هذه الفئة؛ وبلا رقمٍ لا شيء */}
                        {/* **و«غير متاح قريباً»** (§٩١-ب/٨) — لا كبتنَ منها قريب الآن؛ **والفئةُ تبقى مطلوبة**: البحثُ يتّسع بعد الدائرة الأولى */}
                        {available && !available.includes(option)
                          ? tr(" · غير متاح قريباً")
                          : eta?.[option]
                            ? tr(" · يصل خلال {0} د", { 0: eta[option] })
                            : ""}
                      </span>
                    )}
                  </span>
                  {/* **السعرُ على كلِّ فئةٍ كما رُسم** — المختارةُ من تقدير الخطّاف كما هو (و«نحسب…» ما دام يُحسب)، وغيرُها
                      من تقديرها (`useCategoryFares`)، **والمخصومُ على الزرّ** */}
                  {on ? (
                    c.loading ? (
                      <span className="t2-cat-wait">{tr("نحسب…")}</span>
                    ) : c.estimate ? (
                      <Fare estimate={c.estimate} />
                    ) : null
                  ) : fares[option] ? (
                    <Fare estimate={fares[option]!} />
                  ) : null}
                </button>
              );
            })}
          </div>
        </>
      )}
      {c.estimate?.minimum_fare_applied && !c.loading ? (
        <p className="t2-sheet-fine">{tr("طُبِّق الحد الأدنى للأجرة")}</p>
      ) : null}
      {/* **رسمُ المطار سطرٌ هادئ** (§٦٣-ج/٢) — **داخلَ السعر أعلاه لا فوقه**: يُقال كي لا يُقرأ السعرُ غلاءً بلا سبب، ولا يُجمع
          إليه شيء (§14). وللفئة المختارة وحدَها، **وحيث المفتاحُ مشتعلٌ في سوقه** */}
      {airport && c.estimate?.airport_fee && !c.loading ? (
        <p className="t2-sheet-fine">
          {tr("يشمل رسمَ المطار")}{" "}{formatMoney(c.estimate.airport_fee, c.estimate.currency)}{" "}{tr("للكابتن")}
        </p>
      ) : null}
      {/* **«تسعيرة المناطق الوعرة»** (SPEC §٧٤-أ/٥) — **داخلَ السعر أعلاه** كرسم المطار: يُقال قبل الطلب كي يعرف الراكبُ لمَ زاد،
          ولا يُجمع إليه شيء (§14) */}
      {c.estimate?.rugged_fee && !c.loading ? (
        <p className="t2-sheet-fine">
          {tr("يشمل تسعيرة المناطق الوعرة")}{" "}{formatMoney(c.estimate.rugged_fee, c.estimate.currency)}
        </p>
      ) : null}
      {/* **الليليُّ والذروةُ والطقس** (SPEC §١٤٥) — **داخلَ السعر أعلاه**، بسببه ومبلغه قبل الطلب، ولا يُجمع إليه شيء (§14) */}
      {c.estimate?.surcharge_fee && c.estimate.surcharge_labels?.length && !c.loading ? (
        <p className="t2-sheet-fine" data-testid="estimate-surcharge">
          {tr("يشمل")}{" "}{c.estimate.surcharge_labels.join(" · ")}{" "}{formatMoney(c.estimate.surcharge_fee, c.estimate.currency)}
        </p>
      ) : null}
      {/* **ورسمُ الطرد بالطريقة نفسِها** (§٦٣-ج/٤) — داخلَ السعر أعلاه، للكبتن، **ومن التقدير لا من ثابت** (§14) */}
      {c.parcelMode && c.estimate?.parcel_fee && !c.loading ? (
        <p className="t2-sheet-fine">
          {tr("يشمل رسمَ")}{" "}{c.parcelFetch ? tr("التوصيل") : tr("الطرد")} {formatMoney(c.estimate.parcel_fee, c.estimate.currency)}{" "}{tr("للكابتن")}
        </p>
      ) : null}

      {v2 ? optionsRow : negotiateNode}

      {/* **شارةُ الطرد** — «بيانات الطرد» قبل المستلم، و«إلى: الاسم» بعده بزرِّ التعديل */}
      {c.parcelMode ? (
        <ParcelOptionT2 draft={c.parcel} fetch={c.parcelFetch} onOpen={() => setParcelOpen(true)} />
      ) : null}

      {/* **تفضيلُ الكبتن** — لمن عُرضت عليها الخدمةُ وحدَها، بقرار `lib/women.ts` (§61: كما هو اليوم) */}
      {c.women.available ? (
        <div className={women ? "t2-pref women" : "t2-pref"}>
          <div className="t2-pref-title">{tr("تفضيل الكابتن")}</div>
          <div className="t2-seg" role="radiogroup" aria-label={tr("تفضيل الكابتن")}>
            {PREFERENCES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={option.value === c.preference}
                className={option.value === c.preference ? "t2-seg-opt on" : "t2-seg-opt"}
                onClick={() => c.setPreference(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="t2-note">
            {c.preference === "any" ? null : (
              <Icon name="schedule" />
            )}
            {c.preferenceNote}
          </p>
        </div>
      ) : null}

      {v2 ? null : payNode}

      {v2 ? null : shareNode}

      {v2 ? null : forOtherNode}

      {blockedByPreference ? (
        <div className="t2-callout warn" role="status">
          <Icon name="error" fill />
          <div className="t2-callout-main">
            <div className="t2-callout-title">{tr("خدمة الكابتنات غير مفعّلة في بلدك الآن")}</div>
            <p className="t2-callout-body">
              {tr("في حسابك تفضيلٌ محفوظ بطلب كابتنة، ولا يمكن تنفيذه هنا — فتُرفض كل رحلة. أعِد التفضيل إلى «أي كابتن» لتتمكّني من الطلب، ويبقى بإمكانك تغييره متى عادت الخدمة.")}

            </p>
            <button type="button" className="t2-button secondary t2-callout-action" onClick={onClearPreference}>
              {tr("اقبل أي كابتن")}
            </button>
          </div>
        </div>
      ) : null}

      {/* **٤٠٢ `unconfirmed_payment_blocked`** (`design/PAYMENTS-UNCONFIRMED.md` §٧، SPEC §٦٤-ز) — **نصُّ الخلفية كما وصل**، وزرٌّ
          إلى البطاقة نفسِها: من مُنع يعرف ما يفعله في ضغطة (يُقِرّ · يدفع · يبدّل الطريقة) ولا يكتشفه من الدعم. **وبلون الخطر**:
          «بلا أحمرَ إلا للحدّ» (§٦) — وهذا هو الحدّ */}
      {blockedByPayment ? (
        <div className="t2-callout danger" role="alert">
          <Icon name="error" fill />
          <div className="t2-callout-main">
            <div className="t2-callout-title">{requestError}</div>
            <p className="t2-callout-body">{tr("يُرفع المنعُ فورَ أن تُقِرّ بالتسليم أو تدفع أو تبدّل طريقة الدفع.")}</p>
            {onOpenUnconfirmed ? (
              <button type="button" className="t2-button secondary t2-callout-action" onClick={onOpenUnconfirmed}>
                {tr("افتح ما ينتظر تأكيدك")}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* **الورقةُ الجديدة: الرصيدُ و«اشحن» سطرٌ صغيرٌ واحد** (SPEC §١٠٥/١) — والطلبُ نفسُه هو هو */}
      {v2 && c.walletNote ? (
        <div className="t2-v2-wallet" role="note">
          <Icon name="account_balance_wallet" />
          <span className="t2-v2-wallet-text" title={c.walletNote}>
            {c.walletShort ?? c.walletNote}
          </span>
          {c.payMethod?.method === "wallet" && props.onTopUpForRide && !c.scheduling ? (
            <button
              type="button"
              className="t2-v2-wallet-top"
              disabled={!c.estimate || c.loading || requesting}
              onClick={() => props.onTopUpForRide?.(...requestArgs)}
            >
              {tr("اشحن الآن")}
            </button>
          ) : null}
        </div>
      ) : null}
      {!v2 && c.walletNote ? <p className="t2-note warn">{c.walletNote}</p> : null}
      {/* **«اشحن مبلغ الرحلة الآن»** (§٨٨/١) — السعرُ يُثبَّت عشرَ دقائق، ثمّ صفحةُ الشحن بما ينقص، **ويكمل الطلبُ نفسُه بعد وصول الرصيد** */}
      {!v2 && c.walletNote && c.payMethod?.method === "wallet" && props.onTopUpForRide && !c.scheduling ? (
        <button
          type="button"
          className="t2-button secondary t2-callout-action"
          disabled={!c.estimate || c.loading || requesting}
          onClick={() => props.onTopUpForRide?.(...requestArgs)}
        >
          {tr("اشحن مبلغ الرحلة الآن")}
        </button>
      ) : null}

      {v2 ? null : scheduleNode}
      {v2 ? null : <TripPrefsT2 />}

      {/* **والساعاتُ لا يغيّرها المسار** (§٦٣-ج/٥) — يغيّرها ما زاد عليها، **ورسمُ إلغائها بعد الوصول يُقال قبل الطلب**: بابُ التقدير لا
          ينشر دقائقَه، فيُقال بلا رقمٍ لا برقمٍ يُخمَّن */}
      {c.hourlyMode ? (
        <p className="t2-sheet-fine center">
          {tr("ما زاد على الساعات أو كيلومتراتها يُحسب في النهاية بالتعرفة العاديّة. وإلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.")}

        </p>
      ) : (
        <p className="t2-sheet-fine center">{tr("السعر النهائي قد يتغيّر إن اختلف المسار الفعلي كثيراً عن المقدَّر.")}</p>
      )}

      {c.pickingPay && c.payMethod ? (
        <PaymentPicker
          channels={c.channels}
          selected={c.payMethod.method}
          onSelect={c.choose}
          onClose={() => c.setPickingPay(false)}
          walletHint={c.balance === null ? null : tr("الرصيد: {0}", { 0: formatMoney(c.balance, currency) })}
        />
      ) : null}

      {forOtherOpen ? (
        <ForOtherSheetT2
          initial={c.forOther}
          requesterPayable={c.requesterPayable}
          onSave={(next) => {
            c.setForOther(next);
            setForOtherOpen(false);
          }}
          onClose={() => setForOtherOpen(false)}
        />
      ) : null}

      {/* **ورقةُ الطرد** — والشروطُ من تقدير الطرد نفسِه (`parcel_terms`)، و`null` ما دام يُحسب */}
      {parcelOpen && c.parcelMode ? (
        <ParcelSheetT2
          terms={c.loading ? null : c.estimate?.parcel_terms ?? null}
          failed={!c.loading && c.error !== null}
          initial={c.parcel}
          fetch={c.parcelFetch}
          summary={{
            from: oneLine(pickupAddress ?? props.pickupLine) || tr("نقطة الانطلاق المحددة"),
            to: noDestination ? tr("بلا وجهة — تقولها للكابتن") : oneLine(dropoffAddress) || tr("الوجهة المحددة"),
            fare: c.shownFare === null ? null : v2 ? v2Money(c.shownFare) : formatMoney(c.shownFare, currency),
            payment: c.payMethod ? PAYMENT_METHOD_LABEL[c.payMethod.method] : null,
          }}
          onSave={(next) => {
            c.setParcel?.(next);
            setParcelOpen(false);
          }}
          onClose={() => setParcelOpen(false)}
        />
      ) : null}
      {v2 && optionsOpen ? (
        <SheetModalT2
          onClose={() => setOptionsOpen(false)}
          footer={
            <button type="button" className="t2-button primary t2-m-cta" onClick={() => setOptionsOpen(false)}>
              {tr("تم")}
            </button>
          }
        >
          <div className="t2-v2-options-title">{tr("خيارات")}</div>
          {/* **تفضيلاتُ رحلتي** (SPEC §١٦٦) — تُحفظ في الحساب فتصل الكابتنَ مع الطلب، ولا تغيّر السعر */}
          <TripPrefsT2 />
          {negotiateNode}
          {shareNode}
          {forOtherNode}
          {scheduleNode}
        </SheetModalT2>
      ) : null}
    </SheetT2>
  );
}
