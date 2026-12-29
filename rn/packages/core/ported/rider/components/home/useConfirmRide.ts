/** **منطقُ ورقة التأكيد في بيتٍ واحد** — التقديرُ والكوبونُ والمشاركةُ والدفعُ والحجز.
 *
 * يقرؤه وجهان: **القائمُ** (`ConfirmRide`) و**TAXO 2.0** «R06» (`screens/t2/ConfirmRideT2`) — **فلا يفترقان في طلبٍ
 * ولا في رقمٍ ولا في شرط**. والنصُّ منقولٌ من `ConfirmRide` **حرفاً بتعليقاته**، والعرضُ القائمُ لم يتغيّر فيه سطر
 * (قِيس: شجرتُه متطابقةٌ قبل النقل وبعده).
 */

import { useEffect, useState } from "react";
import { countOf, MINUTES } from "@/lib/arabic-count";

import { ApiError } from "@/api/client";
import { estimateRide, getWallet, validatePromo } from "@/api/endpoints";
import type {
  AppConfig,
  Coordinates,
  CountryConfig,
  GenderPreference,
  PromoPreview,
  RideEstimate,
  RideForOther,
  RideHourly,
  RideParcel,
  VehicleCategory,
} from "@/api/types";
import type { DraftStop } from "@/components/home/StopsEditor";
import { earliest, guaranteeLeadOk, localInputValue, useGuaranteedBooking, useScheduledRides } from "@/lib/bookings";
import { requesterCanPay, usePayerPreference, useRideForOther } from "@/lib/for-other";
import { useHourly } from "@/lib/hourly";
import { useMultiStop } from "@/lib/multistop";
import { useParcel, useParcelFetch } from "@/lib/parcel";
import type { PayableMethod } from "@/lib/payment";
import { roundingUnit } from "@/lib/rounding";
import { takePendingPromo, usePromoCodes } from "@/lib/promo";
import { useSession } from "@/lib/session";
import { useRideSharing } from "@/lib/sharing";
import { useConfig, useFeature } from "@/lib/config";
import { ORDER_SHEET_V2 } from "@/lib/order-sheet";
import { useWomenService } from "@/lib/women";
import { formatMoney } from "@/lib/utils"; import { tr } from "@/lib/i18n";

/** نصٌّ لكل خيار — والثلاثةُ تقول أثرَه على الانتظار لا اسمَه.
 *
 * **والنطاقُ من الخلفية** (`/config` · `dispatch` — §٦٢-ب/٤٨): كان «10 كم بدل 7» مكتوباً هنا نسخةً من ثابتَي `geo` — **رقمان لشيءٍ
 * واحدٍ يفترقان أوّلَ تعديل**. **وقبل وصول الإعداد يُقال بلا رقم** — لا رقمَ يُخمَّن مكانه. */
export function preferenceNote(preference: GenderPreference, dispatch: AppConfig["dispatch"] | undefined): string {
  if (preference === "any") return tr("أي كابتن متاح — أسرع استجابة وأوسع نطاق.");
  if (preference === "female") {
    return dispatch
      ? tr("سيبحث النظام عن كابتنات فقط، ضمن نطاق {0} كم بدل {1} — قد يطول الانتظار.", { 0: dispatch.gendered_max_search_radius_km, 1: dispatch.max_search_radius_km })
      : tr("سيبحث النظام عن كابتنات فقط، في نطاقٍ أوسع — قد يطول الانتظار.");
  }
  return dispatch
    ? tr("سيبحث النظام عن كابتنٍ رجل فقط، ضمن نطاق {0} كم.", { 0: dispatch.gendered_max_search_radius_km })
    : tr("سيبحث النظام عن كابتنٍ رجل فقط، في نطاقٍ أوسع.");
}

/** «دقيقتان» لا «2 دقيقة» — **العربيةُ تعدّ بالمثنّى والجمع** (§17).
 *
 * وهو الدرسُ نفسُه الذي أنشأ `FEMININE_LABELS` في عقد الأخطاء: **نحوٌ مكسورٌ
 * في جملةِ مالٍ يُقرأ تطبيقاً مكسوراً**، فيُقرأ الرقمُ بعده بريبة. والسياساتُ
 * الواقعية بين دقيقةٍ وخمسَ عشرة، فالحالاتُ الأربعُ تغطّيها كلَّها.
 *
 * **والخاناتُ لاتينيةٌ بحكم §20** — التغييرُ في صيغة المعدود لا في شكل الرقم.
 */
export function freeMinutes(count: number): string {
  if (count === 1) return tr("الدقيقة الأولى");
  if (count === 2) return tr("أول دقيقتين");
  return tr("أول {0}", { 0: countOf(count, MINUTES, true) });
}

/** ما سيدفعه لو انتظر — **بالأرقام، وقبل أن يقبل السعر** (§5.10).
 *
 * **والنصُّ الذي كان هنا يقول إن للانتظار سعراً ولا يقوله**: «دقائقُ مجانية
 * ثم رسمٌ لكل دقيقة». وهو أسوأُ من الصمت بقدرٍ صغير — يُقرأ طمأنينةً
 * («شيءٌ يسير») ثم يظهر الرقمُ في شاشة الدفع.
 *
 * **والأرقامُ من التقدير لا من ثابتٍ هنا** (§14): تسعيرةُ الوقوف لكلِّ
 * (دولة × فئة)، وواجهةٌ تكتب رقماً من عندها تخالف الجدولَ يومَ يُعدَّل.
 * و`null` حين لا تقديرَ بعد — فلا يُرسم سطرٌ بمكان الأرقام فارغ.
 *
 * **والصفرُ يُقرأ «لا رسم» ويُقال صريحاً**: سوقٌ لم تُضبط فيه القيمةُ بعد
 * يجب ألّا يَعِد براحةٍ ولا يخوّف برسمٍ لا وجودَ له.
 */
export function waitingNote(estimate: RideEstimate | null): string | null {
  if (!estimate) return null;
  const free = estimate.stop_free_minutes;
  const perMin = Number(estimate.stop_price_per_min);
  if (perMin <= 0)
    return tr("يقف الكابتن عند كل محطة، ولا رسمَ على الانتظار في هذه السوق.");
  const price = formatMoney(estimate.stop_price_per_min, estimate.currency);
  const head =
    free > 0
      ? tr("يقف الكابتن عند كل محطة، و{0} عند كل واحدة مجاناً", { 0: freeMinutes(free) })
      : tr("يقف الكابتن عند كل محطة، والانتظار محسوبٌ من أول دقيقة");
  return tr("{0}، ثم {1} لكل دقيقة — يظهر عدّادُه أمامك أثناء الوقوف.", { 0: head, 1: price });
}

/** **سطرُ الانتظار عند المحطّة في الورقة الجديدة** (SPEC §١٠٥/١) — سطرٌ واحدٌ بالأرقام نفسِها، والعدّادُ يظهر أثناء الوقوف */
export function waitingNoteShort(estimate: RideEstimate | null): string | null {
  if (!estimate) return null;
  const free = estimate.stop_free_minutes;
  if (Number(estimate.stop_price_per_min) <= 0) return tr("لا رسمَ على الانتظار عند المحطّات");
  const price = formatMoney(estimate.stop_price_per_min, estimate.currency);
  return free > 0
    ? tr("{0} مجاناً عند كل محطة، ثم {1}/دقيقة", { 0: freeMinutes(free), 1: price })
    : tr("الانتظار عند المحطة {0}/دقيقة", { 0: price });
}

export interface ConfirmRideProps {
  pickup: Coordinates;
  pickupAddress: string | null;
  dropoff: Coordinates;
  dropoffAddress: string | null;
  categories: VehicleCategory[];
  onEditDestination: () => void;
  /** **«اشحن مبلغ الرحلة الآن»** (§٨٨/١) — بحجج `onRequest` نفسِها: السعرُ يُثبَّت ثمّ الشحنُ ثمّ الطلبُ نفسُه */
  onTopUpForRide?: (...args: Parameters<ConfirmRideProps["onRequest"]>) => void;
  onRequest: (
    category: VehicleCategory,
    preference: GenderPreference,
    promoCode?: string,
    sharing?: { share: boolean; shareGenderConfirmed: boolean },
    /** **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١) — الراكبُ الفعليُّ ومن يدفع، أو غيابُه لرحلةٍ يركبها صاحبُها. */
    forOther?: RideForOther,
    /** **الطرد** (§٦٣-ج/٤) — المستلمُ ومن يدفع وإقرارُ الشروط، أو غيابُه لرحلةٍ عاديّة. */
    parcel?: RideParcel,
    /** **بالساعة** (§٦٣-ج/٥) — الساعاتُ ومن أين يُدفع محجوزُها، أو غيابُه لرحلةٍ عاديّة. */
    hourly?: RideHourly,
    /** **طريقةُ الدفع المرسومة على الورقة** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١) — ويقرّر صاحبُ الورقة أتُرسل (المفتاح). وغيابُها
     *  حيث لا قناةَ يختارها هو (دافعٌ غيرُه) أو الرحلةُ بالساعة (محجوزُها طريقتُها). */
    paymentMethod?: PayableMethod,
    /** **«تفاوض»** (SPEC §٩٢) — سعرُ الراكب كما كتبه، وغيابُه السعرُ العاديّ */
    negotiationOffer?: string,
    /** **الدفعُ من باقة الكيلومترات** (SPEC §١٦٧) — وغيابُه رحلةٌ تُدفع كالعادة */
    usePackage?: boolean,
    /** **«رحلتك الأولى علينا»** — حين قرأ الراكبُ التذكرةَ وما يدفعه بها */
    firstRide?: boolean,
  ) => void;
  /** **«ارفع عرضك»** بعد بحثٍ لم يجد كبتناً (§٩٢-أ/٧) — تُفتح الورقةُ والتفاوضُ مشتعلٌ بالسعر السابق */
  initialOffer?: string;
  /** **ورقةُ الطلب الجديدة** (SPEC §١٠٢) — شكلُ مسار الأجرة نفسِه يُرسم على الخريطة، و يمحوه */
  onRoutePreview?: (points: number[][] | null) => void;
  /** **نقطةُ التقاطٍ مقترحة** (البند ١١) — بطاقةٌ تحت «من» بزرّين: «استعملها» تنقل الانطلاقَ إليها، و«أبقِ دبّوسي» تُسكتها. */
  pickupSuggestion?: { name: string | null; distance_m: number; onUse: () => void; onKeep: () => void } | null;
  /** **سطرُ الانطلاق في رأس الورقة** (أمرُ المالك ٢٠٢٦-١١-١٩): «الانطلاق من موقعك الحالي: …» وزرُّ «تغيير» — **بلا نافذة**؛
   *  و«اطلب» بلا تغييرٍ تأكيد. */
  pickupConfirm?: { line: import("@/lib/pickup-confirm").PickupLine; onChange: () => void } | null;
  requesting: boolean;
  requestError: string | null;
  /** **٤٠٢ `unconfirmed_payment_blocked`** — دفعُ رحلةٍ سابقةٍ يمنع الطلب (§٧): رسالةُ الخلفية وزرٌّ إلى «رحلةٌ لم يكتمل دفعها». */
  blockedByPayment?: boolean;
  onOpenUnconfirmed?: () => void;
  stops: DraftStop[];
  onStopsChange: (next: DraftStop[]) => void;
  onAddStop: () => void;
  /** ارتدّ الطلبُ بتفضيلٍ نسائيٍّ لا تستطيع تغييره — الخدمةُ مطفأة فالمفتاح
   * مخفيّ. وهنا يُفتح لها الباب بدل رفضٍ مسدود. */
  blockedByPreference: boolean;
  onClearPreference: () => void;
  /** «حدّد موعداً» (12-ط) — يُمرَّر ما اختارته من فئةٍ وتفضيلٍ كما يُمرَّر للطلب
   *  الفوري، فالحجزُ نفسُ الطلب بموعدٍ لا طلبٌ آخر. */
  onSchedule: (
    category: VehicleCategory,
    preference: GenderPreference,
    when: string,
    /** **حجزٌ مضمون** (§٦٣-ج/٣) — `true` حيث المفتاحُ مشتعلٌ واختاره **والموعدُ يتّسع له** وحدَه. */
    guaranteed: boolean,
    /** رأى «رحلتك الأولى» وما يدفعه لهذا الموعد — يُحجز العرضُ له */
    firstRide?: boolean,
  ) => void;
  /** «رجوع» من التصميم — يترك التخطيطَ كلَّه ويعود إلى «إلى أين؟». */
  onBack: () => void;
  /** إعداداتُ دولة الحساب — منها تُقرأ قنواتُ الدفع المتاحة وعملتُها. */
  countryConfig: CountryConfig | null;
  /** **تفضيلٌ يُبدأ به هذا الطلبُ وحدَه** — بلاطةُ «نسائية» في رئيسية TAXO 2.0 تبدأه بـ«كبتنة فقط» (§٦١-د/ج)،
   *  **وهي تغيّره بنفسها** من المنتقي نفسِه. وبلا قيمةٍ يبدأ من افتراضي ملفها كما كان. */
  initialPreference?: GenderPreference;
  /** **فئةٌ يُبدأ بها** — «جدولي الرحلة لوقت لاحق» (RW3، §٦٢-ج/٢٣) تفتح الورقةَ بفئة الرحلة التي لم تجد كبتنة، **فلا تُبدَّل فئتُها
   *  بلا قولها**. وبلا قيمةٍ أوّلُ فئات السوق كما كان. */
  initialCategory?: VehicleCategory;
  /** **ومنتقي الموعد مفتوحاً** — الاختيارُ نفسُه في RW3 («جدولي») لا يُطلب ثانيةً بزرِّ «حدّد موعداً». حيث الحجوزُ مشتعلةٌ وحدَها. */
  initialScheduling?: boolean;
  /** **عنوانُ موقع الجهاز من Mapbox** — سطرُ «من» في «R06» حين لا `pickupAddress` (موقعُ الجهاز لا يُسمّى). للعرض وحدَه:
   *  **لا يُرسل مع الطلب**، والورقةُ القائمةُ لا تقرؤه. */
  pickupLine?: string | null;
  /** **دقائقُ أقرب كبتنٍ لكلِّ فئة** (§٦٢-ج/١٠، «· يصل خلال 3 د» في R06) — و`null`/غيابُها حيث المفتاحُ مطفأ. */
  eta?: Partial<Record<VehicleCategory, number>> | null;
  /** **فئاتٌ لها كبتنٌ متاحٌ قريب** (SPEC §٩١-ب/٨) — وما غاب منها «غير متاح قريباً» **ويبقى مطلوباً** (البحثُ يتّسع)؛ و`null`: لا يُعرف فلا يُقال شيء. */
  available?: VehicleCategory[] | null;
  /** **طلبُ طرد** (§٦٣-ج/٤) بدأته بلاطةُ «طرد» — وغيابُه رحلةٌ عاديّة. **والمسوّدةُ عند صاحب الورقة لا فيها** (`Home`): إضافةُ
   *  محطةٍ تطوي الورقةَ ثمّ تعيدها، ومسوّدةٌ فيها كانت تضيع معها — فيُعاد كتابةُ المستلم وإقرارُ الشروط من أوّله. */
  parcel?: { draft: RideParcel | null; onChange: (next: RideParcel) => void; fetch?: boolean };
  /** **طلبُ ساعات** (§٦٣-ج/٥) بدأته بلاطةُ «بالساعة» — وغيابُه رحلةٌ عاديّة. **والمسوّدةُ عند صاحب الورقة** كمسوّدة الطرد (`Home`):
   *  الساعاتُ ومن أين يُدفع محجوزُها تبقى إن طُويت الورقةُ لتعديل الوجهة. و`destination` **أاختار الراكبُ وجهةً** — وبلاها
   *  `dropoff` نقطةُ الانطلاق نفسُها بعقد الخلفية. */
  hourly?: { draft: RideHourly; onChange: (next: RideHourly) => void; destination: boolean };
  /** **العرضُ الذي ضغطه الراكب** (أمرُ المالك ٢٩/١٢) — مفتاحُه؛ و`null` لم يختر */
  offerKey?: string | null;
  /** أزال العرضَ أو اختار غيرَه — فلا تتقدّم الرحلةُ المجّانيّة على هذا الطلب */
  withoutFree?: boolean;
}

export function useConfirmRide({
  pickup,
  dropoff,
  categories,
  stops,
  countryConfig,
  initialPreference,
  initialCategory,
  initialScheduling,
  parcel: parcelProp,
  hourly: hourlyProp,
  offerKey = null,
  withoutFree = false,
}: ConfirmRideProps) {
  // **الطرد** (§٦٣-ج/٤): طلبٌ بدأته البلاطة **وحيث المفتاحُ مشتعلٌ وحدَه** — مفتاحٌ أُطفئ بعد البدء يعيد الورقةَ رحلةً عاديّة
  // ولا يُرسل طرداً سيُرفض. **وفئتُه الاقتصاديُّ وحدَه** (الخلفيةُ ترفض غيرَها)، **ولا يُجمع مع «لشخص آخر» ولا المشاركة ولا الحجز**
  const parcelOn = useParcel();
  // **و«أحضر غرضي» بمفتاحه هو** (§٧٢-ج/١) — طردٌ معكوسٌ بالحكم نفسِه
  const fetchOn = useParcelFetch();
  const parcelFetch = parcelProp?.fetch === true;
  const parcelEnabled = parcelFetch ? fetchOn : parcelOn;
  const parcelMode = parcelEnabled && parcelProp !== undefined;
  const parcel = parcelMode ? parcelProp.draft : null;
  // **بالساعة** (§٦٣-ج/٥) بالحكم نفسِه: طلبٌ بدأته البلاطةُ **وحيث المفتاحُ مشتعل** — وبالاقتصادي وحدَه، **ولا يُجمع مع «لشخص آخر»
  // ولا الطرد ولا المحطات ولا المشاركة ولا الحجز** (والخلفيةُ ترفض الجمعَ كلَّه)
  const hourlyEnabled = useHourly();
  const hourlyMode = hourlyEnabled && hourlyProp !== undefined && !parcelMode;
  const hourly = hourlyMode ? hourlyProp.draft : null;
  // **طلبٌ بخدمةٍ خاصّة** — طردٌ أو ساعات: ما يُعطَّل لأجله «لشخص آخر» والمشاركةُ والحجز
  const special = parcelMode || hourlyMode;
  const women = useWomenService();
  // الحجزُ (12-ط) — مفتاحُه يخفي الزرَّ كلَّه لا يعطّله
  const scheduled = useScheduledRides();
  // **ومفتوحاً من أوّله حين جاءت من «جدولي الرحلة لوقت لاحق»** (RW3) — بأقرب موعدٍ كما يفتحه زرُّه
  // **ولا حجزَ لطردٍ ولا لساعات** — فلا يُفتح المنتقي ولو جاءت الورقةُ به
  const [scheduling, setScheduling] = useState(Boolean(initialScheduling) && scheduled && !special);
  const [when, setWhen] = useState(() =>
    initialScheduling && scheduled && !special ? localInputValue(earliest()) : "",
  );
  // **الحجزُ المضمون** (§٦٣-ج/٣): خيارٌ داخل الحجز لا زرٌّ ثالث — **ومفتاحُه يُخفيه**، **وموعدٌ أقربُ من ساعتين يعطّله**
  // بعلّته. **والمُرسَلُ هو الفعّالُ لا المختار**: مفتاحٌ بقي مشتعلاً ثمّ قُرِّب الموعدُ لا يُرسل حجزاً سيُرفض كلُّه
  const guaranteeOffered = useGuaranteedBooking();
  const [guaranteedPick, setGuaranteed] = useState(false);
  const guaranteeFits = when !== "" && guaranteeLeadOk(when);
  const guaranteed = guaranteeOffered && guaranteedPick && guaranteeFits;
  // دولةُ الحساب — الكوبونُ per-country فالتحقّقُ يحملها
  const multiStop = useMultiStop();
  const [categoryPick, setCategory] = useState<VehicleCategory>(
    initialCategory && categories.includes(initialCategory) ? initialCategory : categories[0] ?? "economy",
  );
  // **الطردُ والساعاتُ بسعر الفئة الأساسيّة للسوق وحدَها** — أوّلُ مدمجةٍ تُطلب: «اقتصادي»، و«مريح» في الأردن بعد إطفاء «اقتصادي»
  // (أمرُ المالك ١٩/١٢، والخلفيّةُ تقرؤها `categories.base_key`) — والمختارُ قبلهما يبقى لرحلةٍ عاديّةٍ إن عادت
  const base: VehicleCategory = categories.find((key) => key === "economy" || key === "comfort") ?? "economy";
  const category: VehicleCategory = special ? base : categoryPick;
  // يبدأ من افتراضي ملفها ثم تغيّره لهذه الرحلة وحدها — **أو ممّا بدأته بلاطةُ «نسائية»، ولمن عُرضت عليها الخدمةُ وحدَها**
  const [preference, setPreference] = useState<GenderPreference>(
    women.available && initialPreference ? initialPreference : women.defaultPreference,
  );
  const { config } = useConfig();
  const [estimate, setEstimate] = useState<RideEstimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١): مسوّدةٌ في الورقة حتى يُرسل الطلب — **ومفتاحُها يخفي الخيارَ كلَّه**. **ولا تُعرض في
  // الحجز** (الحجزُ لا يحملها بعد، `createBooking`)، **ولا مع المشاركة**: راكبٌ غريبٌ في سيارةٍ طُلبت لغيرك لم يُقرَّر
  const forOtherEnabled = useRideForOther();
  const [forOtherDraft, setForOther] = useState<RideForOther | null>(null);
  // **ولا تُقرأ مسوّدةٌ بقيت من مفتاحٍ أُطفئ بعدها** — لا في الطلب ولا في قنوات الدفع. **ولا مع طرد**: المستلمُ هو الطرفُ الآخر.
  // **ولا مع ساعات** (§٦٣-ج/٥): الخلفيةُ ترفض الجمع
  const forOther = forOtherEnabled && !special ? forOtherDraft : null;

  // **طريقةُ الدفع تفضيلٌ محلّي** (قرار 3): تُعرض هنا وتُمرَّر إلى شاشة الدفع،
  // ولا تُرسل مع الطلب **إلا حيث `unconfirmed_payments_enabled` مشتعل** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC §٦٤-ز —
  // `onRequest` يحملها و`Home.tsx` يرسلها `payment_method`) — **ولا تُقيّد صاحبَها**: «غيّر طريقة الدفع» بابُه بعد الرحلة.
  // **ومضيَّقةٌ بالدافع في رحلةٍ لغيره** (`usePayerPreference`): المحفظةُ والبطاقةُ وحدهما، أو لا قناةَ إن دفع الراكبُ نقداً.
  // **وفي طردٍ يدفعه مستلمُه لا قناةَ كذلك**؛ ومرسلُه الدافعُ يختار ما يشاء — هو عند الالتقاط (`payerScope`)
  const { available: channels, resolved: payMethod, choose } = usePayerPreference(
    countryConfig,
    forOther?.payer ?? (parcel?.payer === "recipient_cash" ? "recipient_cash" : null),
  );
  const [pickingPay, setPickingPay] = useState(false);

  // الرصيدُ يُقرأ لسطرِ الملاحظة وحدَه (`walletSub` و`fareNote` في التصميم) —
  // **ولا يُحسب منه شيء**: المقارنةُ «هل يغطّي؟» عرضٌ لا قرارُ مال، والقرارُ
  // في `payments._pay_from_wallet` بعد الرحلة تحت قفل المحفظة
  const [balance, setBalance] = useState<string | null>(null);
  // **وساعاتٌ تُدفع من المحفظة عند البدء** (§٦٣-ج/٥) تقرؤه كذلك — رصيدٌ لا يغطّيها يرفض البدءَ والكبتنُ عند الباب، فيُقال قبل الطلب
  const walletOffered = channels.some((channel) => channel.method === "wallet") || hourly?.prepay === "wallet";
  useEffect(() => {
    if (!walletOffered) return;
    let cancelled = false;
    // القراءةُ لا يحرسها `wallet_enabled` (يحرس الشحنَ والدفع)، وفشلُها يعني
    // سطرَ ملاحظةٍ أقل — لا شاشةَ خطأ فوق ورقةِ طلب
    getWallet()
      .then((row) => !cancelled && setBalance(row.balance))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [walletOffered]);

  // الكوبون (12-ز): `applied` هو ما قبلته الخلفيةُ — لا ما كتبه الراكب
  const promoEnabled = usePromoCodes();
  // المشاركة (12-ي): المفتاحُ يقول «تُعرض»، و`share_fare` هو الرقم — وغيابُه
  // يعني ألّا نسبةَ قُرِّرت، فيُخفى الصفُّ ولو كان المفتاح مشتعلاً
  const sharingEnabled = useRideSharing();
  const [share, setShare] = useState(false);
  // **موافقةٌ ثانيةٌ منفصلة** لا مدموجةٌ في الأولى (قرارُ المالك الرابع): من
  // حدّدت جنسَ الكبتن لا تُشارَك رحلتُها إلا باختيارٍ صريحٍ تختاره هي
  const [shareGendered, setShareGendered] = useState(false);
  const { user } = useSession();
  const country = user?.country_code ?? "JO";
  // **ورقةُ الطلب الجديدة** (SPEC §١٠٢) — تطلب شكلَ مسار الأجرة مع تقدير المختارة وحدَها؛ مطفأةً لا يُطلب شيءٌ جديد
  const sheetV2 = useFeature(user?.country_code, ORDER_SHEET_V2);
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<PromoPreview | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // **الخصمُ يُعاد التحقق منه إن تغيّر التقدير**: تبديلُ الفئة أو إضافةُ محطةٍ
  // يغيّر الأجرة، وخصمُ نسبةٍ محسوبٌ عليها — فرقمٌ قديمٌ يبقى معروضاً يكذب.
  // **والمُرسَلُ الأجرةُ الدقيقة `priced_fare` لا المعروضةُ المقرَّبة** (SPEC §٧٠-أ/١٠): النسبةُ على الدقيقة ثمّ يُقرَّب الباقي
  // مرّةً في الخلفية (`fare_after`) — ومن يرسل المقرَّبَ يرى خصماً على غير ما سيُحسب
  useEffect(() => {
    if (applied === null || estimate === null) return;
    let cancelled = false;
    validatePromo(applied.code, estimate.priced_fare, country)
      .then((next) => !cancelled && setApplied(next))
      .catch(() => !cancelled && setApplied(null));
    return () => {
      cancelled = true;
    };
    // `applied.code` لا `applied`: الكائنُ يتبدّل بكل تحقّقٍ فتدور الحلقة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estimate?.priced_fare, applied?.code]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    estimateRide({
      pickup,
      dropoff,
      vehicle_category: category,
      stops: stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
      // **تقديرُ طردٍ يحمل رسمَه وشروطَه** (§٦٣-ج/٤) — وغيرُه بحمولته كما كانت
      is_parcel: parcelMode || undefined,
      parcel_fetch: (parcelMode && parcelFetch) || undefined,
      // **وتقديرُ ساعاتٍ بعددها** (§٦٣-ج/٥) — «الساعات × سعرها» من الخلفية، ويُعاد السؤالُ بكلِّ ضغطةٍ على العدّاد
      hourly_hours: hourly?.hours,
      with_route: (sheetV2 && !hourly) || undefined,
      offer_key: offerKey ?? undefined,
      offer_for_other: (offerKey !== null && forOther !== null) || undefined,
      offer_female: (offerKey !== null && preference === "female") || undefined,
    })
      .then((value) => !cancelled && setEstimate(value))
      .catch(
        (caught: unknown) =>
          !cancelled &&
          setError(caught instanceof ApiError ? caught.message : tr("تعذّر حساب السعر")),
      )
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
    // المحطاتُ في التبعيات: إضافةُ محطةٍ أو ترتيبُها يغيّر المسار والرسم،
    // فيُعاد السؤال — ولا يُجمع فرقٌ في الواجهة
  }, [pickup, dropoff, category, stops, parcelMode, parcelFetch, hourly?.hours, sheetV2, offerKey, offerKey !== null && forOther !== null, offerKey !== null && preference === "female"]);

  // **رمزٌ حُفظ في «عروضي»** (أمرُ المالك ١٨/١٢) — يُطبَّق أوّلَ ما يصل التقدير بتحقّق الخلفية نفسِه، ومرفوضاً يبقى في الحقل بنصّ رفضه
  useEffect(() => {
    if (!promoEnabled || estimate === null || applied !== null || offerKey !== null) return;
    const pending = takePendingPromo();
    if (!pending) return;
    let cancelled = false;
    validatePromo(pending, estimate.priced_fare, country)
      .then((next) => !cancelled && setApplied(next))
      .catch((caught: unknown) => {
        if (cancelled) return;
        setCouponInput(pending);
        setCouponOpen(true);
        setCouponError(caught instanceof ApiError ? caught.message : tr("تعذّر التحقق من الرمز"));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estimate?.priced_fare, promoEnabled]);

  async function apply() {
    if (!estimate) return;
    setChecking(true);
    setCouponError(null);
    try {
      // **الخلفيةُ تحسب الخصم** — والشاشةُ تعرض ما ردّته (القسم 14)
      setApplied(
        await validatePromo(couponInput.trim(), estimate.priced_fare, country),
      );
      setCouponOpen(false);
    } catch (caught) {
      setCouponError(
        caught instanceof ApiError ? caught.message : tr("تعذّر التحقق من الرمز"),
      );
    } finally {
      setChecking(false);
    }
  }

  // ما سيُدفع فعلاً: المخصومُ إن طُبِّق كوبون، وإلا المقدَّر. ولا جمعَ ولا ضربَ
  // هنا — كلا الرقمين جاء من الخلفية كما هو (القسم 14)
  // **المشاركةُ تُخفى ما دام لا سعرَ لها**: تبديلُ الفئة يعيد حساب التقدير،
  // وصفُّ خصمٍ بلا رقمٍ يَعِد بما لا يُعرض
  const shareOffered = sharingEnabled && estimate?.share_fare != null;
  const shareGuarded = preference !== "any";
  // **ولا مشاركةَ في طرد** (§٦٣-ج/٤) **ولا في ساعات** (§٦٣-ج/٥) — اختيارٌ بقي قبل البدء لا يُرسل ولا يغيّر السعرَ المعروض
  const shareReady = share && (!shareGuarded || shareGendered) && !special;
  // **«رحلتك الأولى علينا»** (`lib/first-ride.ts`) — **لكلِّ خدمة** (قرارُ المالك ٢٨/١٢): الخادمُ يقول لكلِّ حالٍ ما يُدفع (الآن · مشاركةً · لموعد)،
  // وغيابُه «لا ينطبق» فتبقى الورقةُ بسعرها وعرضُه باقٍ. **ولا يجتمع مع خصمٍ آخر**
  const freeOffer = (withoutFree || offerKey !== null ? null : scheduling ? estimate?.first_ride_booking : shareReady ? estimate?.first_ride_share : estimate?.first_ride) ?? null;
  /** الأجرةُ التي يُطرح منها العرض — سعرُ المشاركة لمن شارك */
  const freeFare = (shareReady && !scheduling ? estimate?.share_fare : null) ?? estimate?.estimated_fare ?? null;
  /** من يدفع الباقي حين ليس صاحبَ الطلب: المستلمُ أو الراكبُ الفعليّ */
  const freePayer = parcel?.payer === "recipient_cash" ? ("recipient" as const) : forOther?.payer === "passenger_cash" ? ("passenger" as const) : null;
  const shownFare =
    freeOffer?.due_amount ??
    (shareReady ? estimate?.share_fare : null) ??
    applied?.fare_after ??
    estimate?.estimated_fare ??
    null;

  /** ملاحظةُ المحفظة — وهي **وصفُ ما تفعله الخلفيةُ فعلاً**، لا وعدُ شاشة.
   *
   * `payments._pay_from_wallet` يخصم `min(balance, outstanding)` ويكتب الباقيَ
   * صفَّ **كاش**، ويرفض تماماً حين يكون الرصيد صفراً. فالسطران أدناه ترجمةُ
   * ذلك السلوك حرفاً بحرف — ولذلك لا وجودَ لقناةٍ اسمها «مختلط» في المُنتقي:
   * الخلطُ **نتيجةُ اختيار المحفظة** لا خياراً خامساً بجانبها (القرار 51).
   *
   * والمقارنةُ عرضٌ لا حساب: «هل يغطّي؟» سؤالُ نعم/لا، ولا يُشتقّ منه مبلغٌ
   * يُعرض — وهو الفرقُ الذي يُبقي القسم 14 قائماً (وسابقتُه `settled` في
   * `screens/Payment.tsx`). والصياغةُ تقديرٌ لا إخبار («ستُخصم» لا «خُصمت»)
   * كما يفرض القرار 3: الأجرةُ النهائيةُ تُحسب على المسار الفعلي.
   */
  //
  // **وفي رحلةٍ لغيره لا باقيَ نقداً** (`cash_remainder=False`): محفظةٌ لا تغطّي **ترتدّ** (`insufficient_balance`) — فالسطرُ
  // القائمُ («تدفع الباقي كاشاً») يَعِد بما لا يقع، ويُقال بدله ما يقع
  //
  // **ورصيدٌ أقلُّ من وحدة التقريب لا يدفع شيئاً** (SPEC §٧٠-ج/٤): المحفظةُ تدفع أكبرَ مضاعفٍ للوحدة لا يتجاوزها، وهو صفرٌ هنا —
  // فترتدّ الخلفيةُ بـ«رصيدُك أقلُّ من أصغر مبلغٍ يُدفع في بلدك»، **والسطرُ يقول ذلك قبلها** لا «سيُخصم منه ما يغطّيه». مقارنةٌ لا حساب
  const unit = roundingUnit(countryConfig);
  // **وجهُها القصيرُ للورقة الجديدة** (SPEC §١٠٥/١) — سطرٌ صغيرٌ بجانب «اشحن»، والمعنى هو هو
  const walletShort =
    payMethod?.method !== "wallet" || balance === null || shownFare === null
      ? null
      : Number(balance) <= 0
        ? tr("لا رصيد في محفظتك")
        : !forOther && unit !== null && Number(balance) < Number(unit)
          ? tr("رصيدك أقلُّ من أصغر مبلغ")
          : Number(balance) < Number(shownFare)
            ? forOther
              ? tr("الرصيد لا يغطّي — الباقي بالبطاقة")
              : tr("الرصيد لا يغطّي — الباقي كاشاً")
            : null;
  const walletNote =
    payMethod?.method !== "wallet" || balance === null || shownFare === null
      ? null
      : Number(balance) <= 0
        ? forOther
          ? tr("لا رصيد في محفظتك — اشحنها قبل الدفع أو ادفع بالبطاقة.")
          : tr("لا رصيد في محفظتك — اشحنها أو اختر طريقةً أخرى عند الدفع.")
        : !forOther && unit !== null && Number(balance) < Number(unit)
          ? tr("رصيدُك أقلُّ من أصغر مبلغٍ يُدفع في بلدك — اشحنها أو اختر طريقةً أخرى عند الدفع.")
        : Number(balance) < Number(shownFare)
          ? forOther
            ? tr("رصيدك لا يغطّي الأجرة المقدَّرة — الرحلةُ لغيرك تُدفع كاملةً من المحفظة أو بالبطاقة، بلا باقٍ نقداً.")
            : tr("رصيدك لا يغطّي الأجرة المقدَّرة — سيُخصم منه ما يغطّيه ثم تدفع الباقي كاشاً للكابتن.")
          : null;

  // **وفي الساعات: المحجوزُ كاملاً من المحفظة عند البدء أو لا يبدأ** (§٦٣-ج/٥، `hourly.prepay_on_start`) — **لا باقيَ نقداً**، فرصيدٌ
  // لا يغطّيه يرفض البدءَ (`insufficient_balance`) والكبتنُ عند الباب. فيُقال قبل الطلب، **ومخرجاه معه**: الشحنُ أو النقد. والمقارنةُ
  // عرضٌ لا حساب، كأختها أعلاه
  const hourlyWalletNote =
    hourly?.prepay !== "wallet" || balance === null || shownFare === null
      ? null
      : Number(balance) < Number(shownFare)
        ? tr("رصيدك لا يغطّي الساعاتِ المحجوزة — اشحن محفظتك قبل أن يبدأ الكابتن، أو ادفعها نقداً عند البدء.")
        : null;

  return {
    sheetV2,
    women,
    scheduled,
    scheduling,
    setScheduling,
    when,
    setWhen,
    guaranteeOffered,
    guaranteeFits,
    guaranteed,
    setGuaranteed,
    multiStop,
    category,
    setCategory,
    preference,
    setPreference,
    preferenceNote: preferenceNote(preference, config?.dispatch),
    estimate,
    error,
    loading,
    channels,
    payMethod,
    choose,
    pickingPay,
    setPickingPay,
    balance,
    promoEnabled,
    share,
    setShare,
    shareGendered,
    setShareGendered,
    couponOpen,
    setCouponOpen,
    couponInput,
    setCouponInput,
    applied,
    setApplied,
    couponError,
    setCouponError,
    checking,
    apply,
    shareOffered,
    shareGuarded,
    shareReady,
    // **العرضُ المختار على هذا التقدير** — لا لموعد: خصمُه يُقرأ ساعةَ الرحلة لا الآن
    chosenOffer: offerKey === null || scheduling ? null : (estimate?.chosen_offer ?? null),
    freeOffer,
    freeFare,
    freePayer,
    shownFare,
    // **سطرُ المحفظة بحكم الطلب** — الساعاتُ لا تُدفع بعد الرحلة بل عند بدئها، فسطرُها غيرُ سطر الأجرة
    walletNote: hourlyMode ? hourlyWalletNote : walletNote,
    walletShort: hourlyMode ? null : walletShort,
    // **خيارُ «لشخص آخر» حيث المفتاحُ مشتعلٌ وليس حجزاً**
    forOtherOffered: forOtherEnabled && !scheduling,
    forOther,
    setForOther,
    requesterPayable: requesterCanPay(countryConfig),
    parcelMode,
    parcelFetch: parcelMode && parcelFetch,
    parcel,
    setParcel: parcelProp?.onChange,
    // **تقديرُ طردٍ بلا رسمٍ ⇒ الخدمةُ مخفيّةٌ في السوق** (رسمٌ صفرٌ أو مفتاحٌ أُطفئ بعد البدء) — والطلبُ سيُرفض
    // `parcel_unavailable`، فيُقال قبله ولا يُضغط زرٌّ يرتدّ
    parcelUnavailable: parcelMode && !loading && estimate !== null && estimate.parcel_fee === null,
    hourlyMode,
    hourly,
    setHourly: hourlyProp?.onChange,
    hourlyDestination: hourlyProp?.destination ?? true,
    // **تقديرُ ساعاتٍ تعثّر لا يُطلب على رقمه القديم** (§٦٣-ج/٥): خدمةٌ أُطفئت بعد البدء (`hourly_unavailable`) أو ساعاتٌ فوق سقفٍ
    // خُفِّض (`invalid_input`) — والرسالةُ تحت الزرّ من الخلفية. **وتقديرٌ بلا سعرِ ساعةٍ خدمةٌ مخفيّة** كرسم الطرد. **ومفتاحٌ أُطفئ
    // والورقةُ مفتوحةٌ لا يعيدها رحلةً عاديّة** كالطرد: ساعاتٌ بلا وجهةٍ رحلةٌ إلى نقطة انطلاقها — فيُقال ويُعطَّل الزرّ
    hourlyBlocked:
      hourlyProp !== undefined &&
      !parcelMode &&
      !loading &&
      (!hourlyEnabled || error !== null || (estimate !== null && estimate.hourly_rate === null)),
  };
}
