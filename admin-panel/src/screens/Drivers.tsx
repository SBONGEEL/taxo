/** السائقون واعتماد الوثائق — SPEC القسم 13/2، و`DESIGN.md` §3.3/3.5.
 *
 * **الشاشة التي تفتح باب العمل على المنصة.** كبتنٌ لا يُعتمد لا يستقبل طلباً،
 * ولا يُعتمد إلا بحارسَين تفرضهما الخلفية ولا تفرضهما هذه الشاشة:
 *
 * 1. **رقمٌ مُثبت** مهما كان مفتاح التحقق — رقمُه هو ما تصله عليه حوالات كليك.
 * 2. **المستنداتُ المطلوبة الثلاثة مقبولة** — لا رخصةٌ ناقصة ولا هويةٌ معلّقة.
 *
 * ولذلك يُعرض الحارسان **قبل** زرّ الاعتماد لا بعد أن يرتدّ بخطأ: الصفُّ يقول
 * كم مستنداً ينتظر وأيُّها ناقص، والدرجُ يعطّل «اعتماد» ويكتب سببَ التعطيل.
 * زرٌّ يعمل ثم يرتدّ برسالةٍ يجعل المشرف يجرّب؛ وزرٌّ معطّلٌ يقول لماذا يجعله
 * يُصلح.
 *
 * **والرفضُ يوجب سبباً مكتوباً** يصل صاحبه في الإشعار (المرحلة 9-ب): كبتنٌ
 * يعرف أن رخصته رُفضت ولا يعرف لماذا يعيد رفع الصورة نفسها ويبقى ينتظر.
 *
 * **والقرار لـ admin وحده** (القسم 13/8) — والحمايةُ في الخلفية؛ ما تخفيه
 * الشاشة عن `support` راحةٌ لا حماية.
 *
 * **وتوثيقُ الجنس بابٌ ثانٍ في نفس الدرج** (المرحلة 10-ج). الخلفية تملكه منذ
 * تلك المرحلة (`PUT /admin/drivers/{id}/gender` و`?gender_verified=false`)
 * ولم يكن له في اللوحة زرٌّ — وقاعدةٌ بلا باب لا تُستعمل. وثلاثة أشياء تجعله
 * ما هو:
 *
 * - **فرزُه محورٌ مستقل عن الحالة** فلا يُدسّ في حبّات الحالة: «معتمدون» و«بلا
 *   جنسٍ مثبت» سؤالان يُسألان معاً لا بديلين. ولذلك مفتاحٌ بجانب الحبّات.
 * - **الجنسُ عمودٌ في القائمة** لا حقلٌ يُكتشف بفتح كل ملف: المتراكم الذي
 *   يبقى `women_service_enabled` مطفأً حتى يُفرَّغ لا يُفرَّغ إن لم يُرَ.
 * - **والحفظُ يعيد قراءة القائمة**: ردُّ المسار `DriverOut` والجنسُ عمودٌ على
 *   `users`، فلا يحمله الردُّ ولا تخمّنه الشاشة.
 */

import { CityEditor } from "@/components/profile/CityEditor";
import { DriverPermissions } from "@/components/DriverPermissions";
import { DeviceSignals } from "@/components/DeviceSignals";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  activateDriver,
  approveDriver,
  clearDriverInspection,
  driverDocumentBlob,
  getDriverActivity,
  getDriverQuality,
  getDriverDocuments,
  grantIntercityPermit,
  listDriverVehicles,
  listDrivers,
  listIntercityPermits,
  passDriverInspection,
  rejectDriver,
  reviewDocument,
  acceptAllDriverDocuments,
  revokeIntercityPermit,
  scheduleDriverInspection,
  setAdvanceCap,
  setDriverGender,
  suspendDriver,
} from "@/api/endpoints";
import type {
  AdminDriverRow,
  DriverActivity,
  DriverQuality,
  DocumentType,
  DriverDocuments,
  DriverStatus,
  Gender,
  GenderPreference,
  IntercityPermit,
  Vehicle,
} from "@/api/types";
import { Advances } from "@/components/Advances";
import {
  AccountSection,
  ChargesSection,
  ControlsSection,
  RidesSection,
  WalletSection,
} from "@/components/profile/Sections";
import {
  ActiveRideSection,
  MoneyOwedSection,
  SubscriptionSection,
  VehiclesSection,
} from "@/components/profile/DriverSections";
import { DriverDebts } from "@/components/DriverDebts";
import {
  DocumentSettingsCard,
  ExceptionalBadge,
  ExceptionalCard,
  ExpiringDocumentsCard,
  RequestAllButton,
} from "@/components/ExceptionalApproval";
import { AdminDocumentUpload } from "@/components/AdminDocumentUpload";
import { BulkDaysCard, GrantSubscriptionCard } from "@/components/SubscriptionGrants";
import { LaunchGiftCard } from "@/components/LaunchGiftCard";
import { Deactivations } from "@/components/Deactivations";
import { PendingDeletions } from "@/components/PendingDeletions";
import { Shell } from "@/components/Shell";
import { Pills, Table, TableSearch } from "@/components/Table";
import { Badge } from "@/components/ui/Badge";
import type { Tone } from "@/components/ui/Badge";
import { TestAccountBadge } from "@/components/ui/TestAccountBadge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Checkbox, DateInput, Field, FieldError, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { MediaThumb, MediaViewer, useMediaCache } from "@/components/ui/MediaViewer";
import type { MediaCache, MediaItem } from "@/components/ui/MediaViewer";
import { useCountry } from "@/lib/country";
import { FormErrors, useFormError } from "@/lib/form-errors";
import { NO_RESULTS, useSearch } from "@/lib/search";
import { useSession } from "@/lib/session";
import { DISPLAY_LOCALE, digits, cn } from "@/lib/utils";
import { DateField, Icon } from "@/taxo2";

const STATUS_LABEL: Record<DriverStatus, string> = {
  pending: "بانتظار الاعتماد",
  approved: "معتمد",
  rejected: "مرفوض",
  suspended: "موقوف",
  // **و«ألغى تفعيله» لا «موقوف»**: الإيقافُ قرارُ إدارةٍ، وإلغاءُ التفعيل
  // **طلبُ الكبتن نفسِه** (`deactivation_requests`، البند ١٣) — واسمٌ واحدٌ
  // لهما يجعل المشرفَ يقرأ عقوبةً حيث لا عقوبة.
  deactivated: "ألغى تفعيله",
};

/** **الحالُ شارةٌ بنغمتها** (A05) — كانت نصّاً ملوَّناً. */
const STATUS_TONE: Record<DriverStatus, Tone> = {
  pending: "warn",
  approved: "ok",
  rejected: "danger",
  suspended: "danger",
  // **ولونُه محايدٌ لا خطر**: خروجٌ بطلبه لا عقوبةٌ عليه.
  deactivated: "muted",
};

export const DOC_LABEL: Record<DocumentType, string> = {
  driving_license: "رخصة القيادة",
  national_id: "الهوية الشخصية",
  vehicle_registration: "رخصة المركبة",
  vehicle_photo: "صورة المركبة (قديم)",
  vehicle_front: "المركبة من الأمام",
  vehicle_back: "المركبة من الخلف",
  vehicle_side_right: "الجانب الأيمن",
  vehicle_side_left: "الجانب الأيسر",
  vehicle_interior: "من الداخل",
  vehicle_plate: "لوحة المركبة",
  profile_photo: "الصورة الشخصية",
  taxi_licence: "رخصة التاكسي",
};

const GENDER_LABEL: Record<Gender, string> = {
  male: "ذكر",
  female: "أنثى",
};

/** تفضيلُ الكبتن **دائمٌ لا لكل رحلة**، ويفسّر جفافَ الطلبات عن حسابٍ قيّد نفسه. */
const PREFERENCE_LABEL: Record<GenderPreference, string> = {
  any: "يقبل كل الركاب",
  male: "لا يقلّ إلا الرجال",
  female: "لا تقلّ إلا النساء",
};

const COLUMNS = "1.6fr 1.1fr 0.9fr 1fr 0.8fr 0.6fr 1.2fr";

/** **مصغَّرةُ الوثيقة تُفتح في العارض** (البند ٠، ٢٠٢٦-١١-٠٦) — كانت زرّاً «اعرض الوثيقة» يرسم صورةً بارتفاع ١٧٠ داخل الدرج.
 *
 * **والمصغَّراتُ تُجلب حين يُفتح الدرج** — كان المبدأُ «لا تُفتح إلا بطلب» كي لا تُحمَّل تسعُ صورٍ لا يُنظر إلى أكثرها،
 * **وأمرُ المالك أن تُرى الوثيقةُ بنقرةٍ واحدة** فصار الطلبُ هو فتحَ الدرج نفسِه. والجلبُ بالمفتاح إلى `blob:`
 * (`<img src>` لا يحمل ترويسة التفويض)، **ومن فتح يُحرِّر**: خبيئةُ الدرج تُلغيها كلَّها حين يُغلق.
 *
 * **و«رآها» يقع في العارض لا في المصغَّرة**: الاعتمادُ الجماعيُّ يقبل ما رآه المشرفُ وحدَه، ومصغَّرةٌ بعرض الدرج
 * ليست قراءةً لرقمٍ على رخصة — فـ`onSeen` يقع حين تصل الورقةُ مفتوحةً في العارض، لا حين تُرسم صغيرة.
 *
 * **وحقلُ التاريخ تحت المصغَّرة وفي أسفل العارض معاً**: المشرفُ يقارن رقماً على الورقة برقمٍ في خانة،
 * وفي العارض يقرأ الورقةَ مكبَّرةً والخانةُ تحتها في نظرةٍ واحدة.
 */
function DocumentPreview({
  cache,
  item,
  expiry,
  onExpiryChange,
  onOpen,
}: {
  cache: MediaCache;
  item: MediaItem;
  expiry: string;
  onExpiryChange: (value: string) => void;
  onOpen: () => void;
}) {
  return (
    <div className="ad-doc-preview">
      <MediaThumb cache={cache} item={item} onOpen={onOpen} />
      <ExpiryField value={expiry} onChange={onExpiryChange} />
    </div>
  );
}

function ExpiryField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="ad-doc-expiry">
      <span className="ad-doc-expiry-label" aria-hidden="true">
        تنتهي في
      </span>
      {/* **حقلُ التاريخ من نظام التصميم لا الأصليُّ عارياً** (§٦٢-ب/١٥): الأصليُّ في صفحةٍ عربيّةٍ يرسم «يوم/شهر/سنة»
          بحروفٍ معكوسة. **والقيمةُ والحدثُ كما كانا**: نصُّ `YYYY-MM-DD` يُرسل مع البتّة */}
      <DateField value={value} onChange={onChange} label="تنتهي في" />
    </div>
  );
}

/** سقفُ سلفةِ كبتنٍ بعينه — **بابٌ بلا زرّ حتى 2026-08-19** (قرارُ المالك).
 *
 * والعلّةُ أنه مال **يُقرَض**: سقفٌ عامٌّ بلا سقفٍ فرديٍّ يعني كبتناً واحداً
 * يستنزف ما لم يُقصد له، ولا سبيلَ لتضييقه عليه وحدَه.
 *
 * **ولا يرفع السقفَ العام أبداً، وذلك بالبناء لا بفحصٍ عند الكتابة**:
 * `advances.cap_for` تعيد `min(computed, override)` — فالتخصيصُ يخفض ولا يرفع.
 * وفحصٌ عند الكتابة كان سيكون خاطئاً: المحسوبُ **ينمو** بما سدَّده الكبتن، فرقمٌ
 * يتجاوزه اليومَ قد يقلّ عنه بعد شهر.
 *
 * **وثلاثُ حالاتٍ لا اثنتان**: فارغٌ = لا تخصيص (المحسوبُ وحدَه)، وصفرٌ = **منعٌ
 * من السلف**، ورقمٌ = سقفٌ أضيق. ورقمٌ واحدٌ لا يحمل الأولَيَن — درسُ أصفار
 * `wallet_settings`، فالشاشةُ تقولهما نصّاً.
 */
function AdvanceCap({
  row,
  canDecide,
  onChanged,
}: {
  row: AdminDriverRow;
  canDecide: boolean;
  onChanged: (message: string) => void;
}) {
  const [cap, setCap] = useState(row.advance_cap_override ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const current =
    row.advance_cap_override === null
      ? "لا تخصيص — يُطبَّق المحسوبُ وحدَه"
      : Number(row.advance_cap_override) === 0
        ? "ممنوعٌ من السلف"
        : `سقفٌ خاصّ: ${digits(row.advance_cap_override)}`;

  return (
    <>
      <h3 className="ad-dh">سقف السلفة</h3>
      <div className="ad-box">
        <p className="ad-box-state">{current}</p>
        <p className="ad-box-hint">
          <b>يخفض ولا يرفع</b>: السقفُ المطبَّق هو الأدنى بين المحسوب (من قيمة
          الاشتراك اليوميّ، ينمو بما سُدّد) وهذا. فارغٌ = لا تخصيص، و
          <b>صفرٌ = منعٌ من السلف</b>.
        </p>

        {canDecide ? (
          <>
            <div className="ad-box-fields">
              <Field
                label="السقف (فارغ = لا تخصيص)"
                dir="ltr"
                inputMode="decimal"
                value={cap}
                onChange={(event) =>
                  setCap(event.target.value.replace(/[^0-9.]/g, ""))
                }
              />
              <Field
                label="السبب (إلزاميّ — يدخل سجلّ التدقيق)"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            {failed ? <FieldError message={failed} /> : null}
            <div className="ad-box-actions">
              <Button
                size="sm"
                loading={busy}
                disabled={reason.trim().length < 3}
                onClick={() => {
                  setBusy(true);
                  setFailed(null);
                  setAdvanceCap(row.driver_id, {
                    cap: cap.trim() === "" ? null : cap.trim(),
                    reason: reason.trim(),
                  })
                    .then(() => {
                      setReason("");
                      onChanged("ضُبط سقفُ السلفة");
                    })
                    .catch((caught) =>
                      setFailed(
                        caught instanceof ApiError
                          ? caught.message
                          : "تعذّر الضبط",
                      ),
                    )
                    .finally(() => setBusy(false));
                }}
              >
                احفظ السقف
              </Button>
            </div>
          </>
        ) : (
          <p className="ad-box-hint">الضبطُ لـ admin وحده — هذا مالٌ يُقرَض.</p>
        )}
      </div>
    </>
  );
}

export function DriversScreen() {
  const { country } = useCountry();
  const { isAdmin } = useSession();

  const [filter, setFilter] = useState<DriverStatus | "all">("pending");
  // محورٌ ثانٍ مستقل عن الحالة — لا حبّةٌ سادسة بينها: «معتمدون» و«بلا جنسٍ
  // مثبت» سؤالان يُسألان معاً، وحبّةٌ واحدة تجعلهما بديلين
  const [unverifiedGender, setUnverifiedGender] = useState(false);
  // **«معتمد دون وثائق» وحدَهم** (البند ١) — محورٌ ثالثٌ مستقلٌّ كأخيه
  const [exceptionalOnly, setExceptionalOnly] = useState(false);
  const [rows, setRows] = useState<AdminDriverRow[] | null>(null);
  // **الاختيارُ للأيّام الجماعيّة** (البند ١٦)
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const search = useSearch();
  const [open, setOpen] = useState<AdminDriverRow | null>(null);

  // **يفتح ما يقوله العنوان** — وجهةُ البحث العامّ (§39٫١٢٫٤).
  //
  // **ولا بابَ يقرأ كبتناً واحداً**: `AdminDriverRow` يُبنى في القائمة بعدِّ
  // مستنداتٍ ومطلوبٍ ناقص، **ونسخُ ذلك في بابٍ ثانٍ يجعل صفَّين لشيءٍ واحد**
  // يفترقان أوّلَ تعديل (الشكلُ الثامن). **فيُضيَّق البحثُ برقمه** — يأتي به
  // البحثُ العامُّ في `q` — **ثمّ يُفتح صفُّه بمعرّفه**.
  const [params, setParams] = useSearchParams();
  const wanted = params.get("open");
  const seeded = params.get("q");
  useEffect(() => {
    // **واللسانُ يُفتح على «الكلّ» حين تأتي وجهة** (عطبٌ أمسكته جولةُ متصفّح
    // ٢٠٢٦-٠٩-٠٤): الشاشةُ تفتح على «بانتظار الاعتماد»، **فكبتنٌ معتمَدٌ
    // يُقفز إليه لا يظهر في القائمة ولا يُفتح درجُه** — والعنوانُ يقول «افتح»
    // والشاشةُ تقول «لا نتائج لبحثك». **ولا يُقاس هذا من الشيفرة**: كلُّ سطرٍ
    // فيها صحيحٌ منفرداً.
    if (wanted !== null) setFilter("all");
    if (seeded) search.setText(seeded);
    // **مرّةً واحدةً عند الوصول**: إعادةُ الزرع في كلِّ رسمٍ تمحو ما يكتبه
    // المشرفُ بعدها تحت إصبعه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeded, wanted]);

  useEffect(() => {
    if (wanted === null || rows === null) return;
    const row = rows.find((candidate) => candidate.driver_id === wanted);
    if (row === undefined) return;
    setOpen(row);
    params.delete("open");
    setParams(params, { replace: true });
  }, [wanted, rows, params, setParams]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // **الدرجُ المفتوحُ يُحدَّث من القائمة الجديدة** (أمرُ المالك ٢٠٢٦-١٢-٠٧،
  // البند ٦): كان كلُّ فعلٍ في الدرج — «اجتاز الفحص»، «ذكر/أنثى»، سقفُ السلفة —
  // **يُغلقه** فيخرج المشرفُ من الصفحة في منتصف عمله. صار الفعلُ يُبقيه مفتوحاً،
  // **وصفُّه يُستبدل بنسخته الجديدة** كي لا يرسم حالاً قديماً
  useEffect(() => {
    if (rows === null) return;
    setOpen((current) =>
      current === null
        ? current
        : rows.find((candidate) => candidate.driver_id === current.driver_id) ?? current,
    );
  }, [rows]);

  const load = useCallback(async () => {
    setRows(null);
    setRows(
      await listDrivers({
        country_code: country,
        status: filter === "all" ? undefined : filter,
        gender_verified: unverifiedGender ? false : undefined,
        exceptional: exceptionalOnly ? true : undefined,
        // **من الخادم لا في المتصفح**: القائمةُ مرقَّمةٌ بخمسين، وبحثٌ محلّيٌّ
        // يقرأ الصفحةَ المعروضةَ وحدَها فيبدو معطوباً لمن يعرف أن الصفَّ موجود
        q: search.term,
      }),
    );
  }, [country, filter, unverifiedGender, exceptionalOnly, search.term]);

  useEffect(() => {
    load().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة القائمة",
      ),
    );
  }, [load]);

  return (
    <Shell
      title="السائقون واعتماد الوثائق"
      subtitle="لا يعمل كابتنٌ قبل المراجعة — والاعتماد يشترط رقماً مُثبتاً ومستنداتٍ مقبولة"
    >
      <div className="ad-filters">
        <Pills
          value={filter}
          onPick={(key) => setFilter(key)}
          options={[
            { key: "pending", label: "بانتظار الاعتماد" },
            { key: "approved", label: "معتمدون" },
            { key: "suspended", label: "موقوفون" },
            { key: "rejected", label: "مرفوضون" },
            { key: "all", label: "الكل" },
          ]}
        />

        <div className="ad-toggle-card">
          <Checkbox checked={unverifiedGender} onChange={setUnverifiedGender}>
            <span className="ad-toggle-title">من لم يُثبَّت جنسُه بعد</span>
            <span className="ad-toggle-hint">
              المتراكمُ الذي تبقى الخدمة النسائية مطفأةً حتى يُفرَّغ — تشغيلُها
              قبله يعني خدمةً بلا سائقاتٍ يمكن ترشيحُهنّ.
            </span>
          </Checkbox>
        </div>

        <div className="ad-toggle-card">
          <Checkbox checked={exceptionalOnly} onChange={setExceptionalOnly}>
            <span className="ad-toggle-title">معتمد دون وثائق</span>
            <span className="ad-toggle-hint">
              من اعتُمد استثنائياً وما زالت وثائقه ناقصة — بمهلته، ويُجمَّد آلياً بعدها.
            </span>
          </Checkbox>
          {exceptionalOnly ? <RequestAllButton country={country} onDone={setDone} /> : null}
        </div>
      </div>

      <ErrorNote message={error} />
      <SuccessNote message={done} />

      <div className={error || done ? "mt-12" : undefined}>
        <Table
          toolbar={
            <TableSearch
              value={search.text}
              onChange={search.setText}
              placeholder="ابحث باسم الكابتن أو رقمه…"
            />
          }
          searching={search.searching}
          noResults={NO_RESULTS}
          columns={COLUMNS}
          headers={[
            "السائق",
            "الهاتف",
            "الحالة",
            "الوثائق",
            "الجنس",
            "التقييم",
            "",
          ]}
          rows={rows}
          keyOf={(row) => row.driver_id}
          empty={{
            title: "لا سائقين في هذه الحال",
            hint: "بدّل الفلترة أو الدولة من الرأس.",
          }}
          render={(row) => (
            <>
              <span className="ad-person">
                <span className="ad-person-avatar" aria-hidden="true">
                  {row.name.trim().slice(0, 1)}
                </span>
                <span className="ad-person-text">
                  <span className="ad-person-name">{row.name}</span>
                  {!row.phone_verified ? (
                    <span className="ad-person-note">
                      رقمٌ غير مُثبت — لا يُعتمد
                    </span>
                  ) : null}
                </span>
              </span>

              <span dir="ltr" className="ad-ltr ad-tone-muted">
                {row.phone}
              </span>

              <span className="ad-chips">
                <Badge tone={STATUS_TONE[row.status]}>
                  {STATUS_LABEL[row.status]}
                </Badge>
                {/* **كبتنُ تجربة** (SPEC §٦٥-ج) — بجانب حاله لا بدلاً منها */}
                <TestAccountBadge isTest={row.is_test} />
                <ExceptionalBadge exceptional={row.exceptional} deadline={row.documents_deadline_at} />
                {/* **«سفير TAXO»** (SPEC §١١١-د/٤) — اشتراكُه دائم */}
                {row.ambassador ? <Badge tone="ink">سفير TAXO</Badge> : null}
              </span>

              <span>
                {row.documents_pending > 0 ? (
                  <span className="ad-tone-warn">
                    {digits(String(row.documents_pending))} بانتظار
                    المراجعة
                  </span>
                ) : row.missing_required.length > 0 ? (
                  <span className="ad-tone-danger">
                    ينقص {digits(String(row.missing_required.length))}
                  </span>
                ) : (
                  <span className="ad-tone-ok">مكتملة</span>
                )}
              </span>

              {/* المطابقةُ تقرأ المختوم وحده، فغيرُ المختوم «لم يُثبَّت» لا
                  «ذكر» — عرضُ قيمةٍ بلا ختمٍ يجعلها تبدو معتبَرة وهي ليست */}
              <span>
                {row.gender_verified && row.gender ? (
                  <span>{GENDER_LABEL[row.gender]}</span>
                ) : (
                  <span className="ad-tone-warn">لم يُثبَّت</span>
                )}
              </span>

              <span className="ad-tone-muted">
                {row.rating_avg === "0.00" ? (
                  "—"
                ) : (
                  <span className="ad-rating">
                    <Icon name="star" fill />
                    {digits(row.rating_avg)}
                  </span>
                )}
              </span>

              <span className="ad-row-end">
                <input
                  type="checkbox"
                  aria-label={`اختر ${row.name}`}
                  checked={picked.has(row.driver_id)}
                  onChange={(event) =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.add(row.driver_id);
                      else next.delete(row.driver_id);
                      return next;
                    })
                  }
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setOpen(row)}
                >
                  الوثائق والقرار
                </Button>
              </span>
            </>
          )}
        />
      </div>

      {/* **طلباتُ إلغاء التفعيل تحت قائمة الكباتن** (البند ١٣): هنا يُقرأ حالُ
          الكبتن أصلاً، وقرارٌ يُخرجه من التوزيع يسكن حيث تُقرأ حالتُه — لا في
          «المالية» رغم أنه يُطلق مالاً محتجَزاً */}
      {country ? (
        <ExpiringDocumentsCard
          country={country}
          onOpen={(driverId, name) => {
            params.set("q", name);
            params.set("open", driverId);
            setFilter("all");
            setParams(params, { replace: true });
          }}
        />
      ) : null}
      {country ? <DocumentSettingsCard country={country} /> : null}
      {isAdmin ? (
        <BulkDaysCard
          country={country}
          selected={[...picked]}
          visibleIds={(rows ?? []).map((row) => row.driver_id)}
          onSelectAll={() => setPicked(new Set((rows ?? []).map((row) => row.driver_id)))}
          onClear={() => setPicked(new Set())}
        />
      ) : null}
      <div className="ad-section-gap" />
      <PendingDeletions onError={setError} />
      <Deactivations onError={setError} />
      <Advances onError={setError} />
      <DriverDebts onError={setError} />

      {open ? (
        <DriverDrawer
          row={open}
          canDecide={isAdmin}
          onClose={() => setOpen(null)}
          onChanged={(message) => {
            setDone(message);
            void load();
          }}
          // **بتّةُ مستندٍ لا تُغلق الدرج** (عطبٌ مقيس 2026-08-25): للكبتن
          // ثلاثةُ مستنداتٍ مطلوبةٍ فأكثر، وإغلاقُ الدرج بعد كلِّ اعتمادٍ
          // يُجبر المشرفَ على فتحه ثلاثَ مرّاتٍ لكبتنٍ واحد. **وهو شكلُ سجلِّ
          // الرحلات نفسُه**: فعلٌ داخل سطحٍ يهدم السطحَ الذي يقف عليه فاعلُه.
          // والدرجُ يحمل تحميلَه الخاصّ (`getDriverDocuments`) فيُحدِّث نفسَه،
          // **والقائمةُ خلفَه تُحدَّث أيضاً** لأن حالَ الكبتن قد تتغيّر ببتّة.
          onDone={(message) => {
            setDone(message);
            void load();
          }}
        />
      ) : null}
    </Shell>
  );
}

/** الدرج — `DESIGN.md` §3.5: 440px من حافة البداية، بوثائقَ ثم قرار. */
export function DriverDrawer({
  row,
  canDecide,
  onClose,
  onChanged,
  onDone,
  page = false,
}: {
  row: AdminDriverRow;
  canDecide: boolean;
  onClose: () => void;
  onChanged: (message: string) => void;
  onDone: (message: string) => void;
  /** **«مراجعة الكابتن» صفحةً** (البند ٧) — الدرجُ نفسُه بلا نسخةٍ ثانية */
  page?: boolean;
}) {
  const [docs, setDocs] = useState<DriverDocuments | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useFormError();
  const error = form.message;
  const setError = form.setMessage;
  const [reason, setReason] = useState("");
  // **سببُ إعادة الجنس من «أنثى»** (البند ١٢) — يظهر حقلُه حين يلزم، ويُرسَل مع النقرة
  const [genderReason, setGenderReason] = useState("");
  // **تاريخُ كلِّ مستندٍ على حدة** (البند ب) — يُبتدأ ممّا أقرّه الكبتن ويُرسَل
  // مع البتّة. ومفتاحُه معرّفُ المستند لا نوعُه: الدرجُ يعرض المستنداتِ كلَّها.
  const [expiry, setExpiry] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setDocs(await getDriverDocuments(row.driver_id));
  }, [row.driver_id]);

  useEffect(() => {
    load().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : "تعذّر قراءة الوثائق",
      ),
    );
  }, [load]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged(message);
      await load();
    } catch (caught) {
      form.capture(caught, "تعذّر التنفيذ");
    } finally {
      // **الدرجُ يبقى مفتوحاً بعد الفعل** (البند ٦) — فيعود الزرُّ قابلاً للضغط
      setBusy(false);
    }
  }

  /** **ما فُتحت ورقتُه في هذه الجلسة** — ومنه وحدَه يُبنى الفعلُ الجماعيّ.
   *
   * **العلّةُ قاعدةٌ مكتوبةٌ في هذا الملفّ**: «**ولا يُعتمد ما لا يُرى**» —
   * كان القرارُ يُتَّخذ على نوع الوثيقة وحالها، **فرخصةٌ تُقبل ولا يراها
   * أحد**. **وزرُّ «اعتمِد الكلّ» يعيد ذلك العطبَ بضغطةٍ واحدة**، فيُقصر على
   * ما رآه المشرفُ بعينه.
   *
   * **وهو تضييقٌ لنصِّ §39٫١٢٫٣ لا مخالفةٌ له**: «أفعالٌ جماعيةٌ **حيث تكون
   * آمنة**» — والأمانُ هنا أن يكون القرارُ على ورقةٍ رُئيت.
   */
  const [seen, setSeen] = useState<Set<string>>(new Set());
  // **ما بقي بعد «قبول جميع الوثائق»** — مرفوضةٌ أو لم تُرفع، بنصِّ الخلفيّة
  const [acceptRemaining, setAcceptRemaining] = useState<string[] | null>(null);
  // **العارض** (البند ٠): وثائقُ هذا الكبتن كلُّها مجموعةٌ واحدة — التالي والسابق بينها
  const media = useMediaCache();
  const [viewing, setViewing] = useState<number | null>(null);
  const setDocExpiry = useCallback(
    (id: string, value: string) => setExpiry((current) => ({ ...current, [id]: value })),
    [],
  );
  const mediaItems = useMemo<MediaItem[]>(
    () =>
      (docs?.documents ?? []).map((document) => ({
        key: document.id,
        label: DOC_LABEL[document.doc_type],
        load: () => driverDocumentBlob(row.driver_id, document.id),
        extra: (
          <ExpiryField
            value={expiry[document.id] ?? document.expires_on ?? ""}
            onChange={(value) => setDocExpiry(document.id, value)}
          />
        ),
      })),
    [docs, expiry, row.driver_id, setDocExpiry],
  );

  /** كـ`run` **ولا يُغلق الدرج** — لبتّةِ مستندٍ من عدّة مستندات. */
  async function runStay(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone(message);
    } catch (caught) {
      form.capture(caught, "تعذّر التنفيذ");
    } finally {
      setBusy(false);
    }
  }

  // الحارسان كما تفرضهما الخلفية — يُقرآن هنا ليُعرض سببُ التعطيل لا ليُستبدلا
  const blockers = [
    !row.phone_verified ? "رقمه غير مُثبت" : null,
    row.missing_required.length > 0
      ? `مستندات لم تُقبل: ${row.missing_required.map((type) => DOC_LABEL[type]).join("، ")}`
      : null,
  ].filter(Boolean) as string[];

  return (
    <FormErrors value={form.field}>
    <Drawer
      name={row.name}
      phone={row.phone}
      badges={
        <>
          <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
          <TestAccountBadge isTest={row.is_test} />
        </>
      }
      onClose={onClose}
      page={page}
    >
      {page ? null : (
        <p className="text-13">
          <Link className="font-semibold underline" to={`/drivers/${row.driver_id}/review`}>
            افتح في صفحة المراجعة الكاملة
          </Link>
        </p>
      )}
        {/* **الملفُّ الشخصيُّ الكامل** (§37، البند ١): أقسامٌ تُفتح بطلبٍ
            وتقرأ **من بابِ كلِّ مفهوم** — لا بابٌ جامعٌ يصير مصدراً ثانياً
            (§5-ج: «الصفحةُ تقرأ ولا تحسب من جديد»). **وترتيبُها ترتيبُ
            القرار**: من هو، ثمّ بمَ يعمل، ثمّ ماذا عليه — والوثائقُ تحتها
            لأنها سببُ فتح هذا الدرج في أكثر الأحيان. */}
        <AccountSection userId={row.user_id} fallbackName={row.name} />
        <CityEditor scope="driver" id={row.driver_id} country={row.country_code} current={row.city_id} canEdit={canDecide} />
        {/* **الرحلةُ الجارية ثانيةً** (البند ٦، §39٫٦): هي أسرعُ ما يبلى في
            هذا الدرج — رصيدٌ ووثيقةٌ يبقيان إلى الغد، وموضعُه بعد دقيقةٍ خبرٌ
            آخر. **ولـ`admin` وحدَه**، فالقسمُ يختفي عن الدعم بنفسه */}
        <ActiveRideSection driverId={row.driver_id} />
        <VehiclesSection driverId={row.driver_id} />
        {/* **أذوناتُ هاتفه** (SPEC §١٠٣/٢٨) — قراءةٌ لا قرار */}
        <DriverPermissions off={row.permissions_off} reportedAt={row.permissions_reported_at} />
        <DeviceSignals signals={row.device_signals} reportedAt={row.device_signals_at} />
        <SubscriptionSection driverId={row.driver_id} />
        {/* **وزرُّ التجميد هنا** (1-أ/6): التجميدُ صار صفةَ محفظةٍ، وزرُّ
            درج الراكب يجمّد محفظةَ الراكب وحدَها — فبغير هذا لا طريقَ في
            اللوحة إلى محفظة الكبتن. **ولـ`admin` وحدَه** كبقيّة قرارات المال */}
        <WalletSection
          userId={row.user_id}
          side="driver"
          canDecide={canDecide}
        />
        <MoneyOwedSection driverId={row.driver_id} />
        <RidesSection side="driver" id={row.driver_id} />
        <ChargesSection userId={row.user_id} country={row.country_code} />
        {/* **البند ١١** (§39٫١١، §46): تصحيحُ البيانات ورسالةٌ فرديّة —
            **ومعها الحظرُ هنا وحدَه**: `POST /admin/users/{id}/block` بابٌ لم
            يكن يبلغه أحدٌ من درج الكبتن، فحسابُ كبتنٍ لا يُحظر من اللوحة
            البتّة (شاشةُ الركّاب تفرز `role=rider`، والمستخدمون يفرزون
            الموظّفين). ودرجُ الراكب يحمل زرَّه سلفاً فلا يُرسم له ثانٍ */}
        <ControlsSection
          userId={row.user_id}
          showBlock
          onChanged={(message) => onDone(message)}
        />

        <h3 className="ad-dh">الوثائق</h3>
        <AcceptAll
          docs={docs}
          items={mediaItems}
          cache={media}
          seen={seen}
          canDecide={canDecide}
          busy={busy}
          remaining={acceptRemaining}
          onView={setViewing}
          onAccept={(ids) =>
            void runStay(async () => {
              // **نداءٌ واحدٌ لا نداءٌ لكلِّ وثيقة** (أمرُ المالك الحادي عشر): الخلفيّةُ تقبلها واحدةً بعد أخرى تحت قفل كلٍّ منها،
              // **وتكتب قيدَ تدقيقٍ جامعاً باسم المشرف وقائمة الوثائق** — وتعيد ما بقي بأسمائه
              const picked: Record<string, string> = {};
              for (const id of ids) if (expiry[id]) picked[id] = expiry[id];
              const answer = await acceptAllDriverDocuments(row.driver_id, ids, picked);
              setAcceptRemaining(answer.remaining);
              await load();
            }, `قُبلت ${ids.length} ${ids.length === 1 ? "وثيقة" : "وثائق"} — والحسابُ لم يُعتمد بهذا الزرّ`)
          }
        />
        {docs === null ? (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        ) : docs.documents.length === 0 ? (
          <p className="ad-mini-empty">لم يرفع أيّ مستند بعد.</p>
        ) : (
          <ul className="ad-mini-reset">
            {docs.documents.map((document, index) => (
              <li key={document.id} className="ad-doc">
                <div className="ad-doc-top">
                  <span className="ad-tile">
                    <Icon name="description" />
                  </span>
                  <span className="ad-doc-title">
                    {DOC_LABEL[document.doc_type]}
                  </span>
                  <Badge
                    tone={
                      document.review_status === "approved"
                        ? "ok"
                        : document.review_status === "rejected"
                          ? "danger"
                          : "warn"
                    }
                  >
                    {document.review_status === "approved"
                      ? "مقبولة"
                      : document.review_status === "rejected"
                        ? "مرفوضة"
                        : "بانتظار المراجعة"}
                  </Badge>
                </div>
                {document.review_note ? (
                  <p className="ad-doc-note">{document.review_note}</p>
                ) : null}

                {/* **ولا يُعتمد ما لا يُرى**: كان القرارُ يُتَّخذ على نوعِ
                    الوثيقة وحالها — رخصةٌ تُقبل ولا يراها أحد. والمسارُ مبنيٌّ
                    منذ 9-ب ولم يصل إليه زرٌّ قط. */}
                <DocumentPreview
                  cache={media}
                  item={mediaItems[index]}
                  expiry={expiry[document.id] ?? document.expires_on ?? ""}
                  onExpiryChange={(value) => setDocExpiry(document.id, value)}
                  onOpen={() => setViewing(index)}
                />

                {/* **الأزرارُ للمنتظِر وحدَه**: `documents.review` يرفض ما بُتّ
                    فيه بـ409، فزرٌّ باقٍ على مستندٍ مقبولٍ زرٌّ يعمل ثم يرتدّ —
                    وهو ما يعلّم المشرفَ إعادةَ المحاولة بدل أن يقول له إن
                    القرار وقع. **وتغييرُ القرار بابُه رفعُ الكبتن من جديد**، لا
                    ضغطةٌ ثانيةٌ هنا. (وجدته المرحلةُ ١٣: تسعُ ضغطاتٍ على تسعة
                    مستندات أرسلت تسعَ مراجعاتٍ لمعرّفٍ واحدٍ كلُّها ٤٠٩) */}
                {canDecide && document.review_status === "pending" ? (
                  <div className="ad-doc-actions">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runStay(
                          () =>
                            reviewDocument(
                              row.driver_id,
                              document.id,
                              true,
                              undefined,
                              expiry[document.id] ?? document.expires_on ?? undefined,
                            ).then(load),
                          "اعتُمدت الوثيقة ✓",
                        )
                      }
                      className="ad-btn ad-btn-sm ad-btn-ok"
                    >
                      اعتماد
                    </button>
                    <button
                      type="button"
                      disabled={busy || reason.trim().length < 3}
                      onClick={() =>
                        void runStay(
                          () =>
                            reviewDocument(
                              row.driver_id,
                              document.id,
                              false,
                              reason.trim(),
                              expiry[document.id] ?? document.expires_on ?? undefined,
                            ).then(load),
                          "رُفضت الوثيقة — أُبلغ السائق",
                        )
                      }
                      className="ad-btn ad-btn-sm ad-btn-danger"
                    >
                      رفض
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <AdvanceCap row={row} canDecide={canDecide} onChanged={onChanged} />

        <Inspection row={row} canDecide={canDecide} onChanged={onChanged} />

        {/* **تصريحُ «بين المدن»** (§٦٣-ج/٧) — بعد الفحص لأنه نتيجتُه: يُمنح لمركبةٍ فُحصت، **ويبقى الدرجُ مفتوحاً** بعد المنح والسحب */}
        <IntercityPermitCard driverId={row.driver_id} canDecide={canDecide} />

        {/* **ساعاتُ العمل** (§٦٢-ج/٣٧، «يراها الكبتنُ والإدارة») — قراءةٌ وحدَها: لا فعلَ فيها */}
        <WorkHoursCard driverId={row.driver_id} />

        {/* **درجةُ الجودة** (البند ٣) — قراءةٌ وحدَها: الأوزانُ في «الإعدادات» */}
        <QualityCard driverId={row.driver_id} />

        <h3 className="ad-dh">توثيق الجنس</h3>
        <div className="ad-box">
          <div className="ad-box-row">
            <p className="ad-box-state">
              {row.gender_verified && row.gender
                ? `مُثبت — ${GENDER_LABEL[row.gender]}`
                : "لم يُثبَّت بعد"}
            </p>
            <Badge tone={row.gender_verified ? "ok" : "warn"}>
              {row.gender_verified ? "مختوم" : "بانتظار المشرف"}
            </Badge>
          </div>

          <p className="ad-box-hint">
            {PREFERENCE_LABEL[row.gender_preference]} — تفضيلٌ دائم يضبطه صاحبُ
            الحساب من تطبيقه.
          </p>

          {canDecide ? (
            <>
              <div className="ad-gender">
                {(["female", "male"] as Gender[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={busy || (row.gender === "female" && value !== "female" && genderReason.trim().length < 3)}
                    aria-pressed={row.gender_verified && row.gender === value}
                    onClick={() =>
                      void run(
                        () =>
                          setDriverGender(
                            row.driver_id,
                            value,
                            row.gender === "female" && value !== "female" ? genderReason.trim() : undefined,
                          ),
                        `ثُبّت الجنس: ${GENDER_LABEL[value]}`,
                      ).then(() => setGenderReason(""))
                    }
                    className={cn(
                      "ad-btn ad-btn-sm ad-btn-secondary",
                      row.gender_verified && row.gender === value && "on",
                    )}
                  >
                    {GENDER_LABEL[value]}
                  </button>
                ))}
              </div>
              {row.gender === "female" ? (
                <Field
                  label="سببُ الإعادة إلى «ذكر» (يُلغي وضعَ السائقة للنساء — مطلوبٌ لزرّ «ذكر»)"
                  value={genderReason}
                  onChange={(event) => setGenderReason(event.target.value)}
                />
              ) : null}
              <p className="ad-box-hint">
                يُقرأ من الهوية المرفوعة أعلاه، لا من قول صاحبه: بلا ختمِ مشرفٍ
                يصير بلوغُ صفة «سائقة للنساء» كتابةَ كلمةٍ في حقل. والضبطُ لا
                يعيد دورة اعتماد — الوثائق مراجَعةٌ أصلاً.
              </p>
            </>
          ) : (
            <p className="ad-box-hint">
              الضبطُ لـ admin وحده — إعلانُ جنس الكابتن يقيّد أمان غيره
              (القسم 13/8).
            </p>
          )}
        </div>

        <ExceptionalCard driverId={row.driver_id} onChanged={onDone} />

        {/* **«منح هدية الحملة»** (تطبيقُ المشرف ٠٧/١٢، الأمرُ الثاني/٢) — بصلاحيّتها، والخادمُ يحرسها */}
        <LaunchGiftCard driverId={row.driver_id} country={row.country_code ?? null} onDone={onDone} />

        {/* **منحُ اشتراكٍ من الملفّ** (البند ١٥) */}
        {canDecide ? <GrantSubscriptionCard driverId={row.driver_id} country={row.country_code ?? null} onDone={onDone} /> : null}

        {/* **رفعُ وثائق عنه** (البند ٩) — تدخل المراجعةَ في هذا الدرج نفسِه */}
        <AdminDocumentUpload driverId={row.driver_id} onUploaded={() => void load()} />

        {canDecide ? (
          <div className="ad-drawer-reason">
            <Field
              label="سبب الرفض أو الإيقاف"
              name="reason"
              placeholder="يصل نصُّه إلى السائق"
              value={reason}
              maxLength={255}
              onChange={(event) => setReason(event.target.value)}
            />
            <p className="ad-hint">
              الرفضُ بلا سببٍ يجعل السائق يعيد رفع الصورة نفسها وينتظر بلا
              نهاية.
            </p>
          </div>
        ) : null}

        {error ? (
          <div className="mt-12">
            <ErrorNote message={error} />
          </div>
        ) : null}

        {canDecide ? (
          <div className="ad-decide">
            {row.status !== "approved" ? (
              <>
                {blockers.length > 0 ? (
                  <div className="ad-note warn" role="status">
                    <Icon name="lock" fill />
                    <span>الاعتمادُ العاديُّ ينتظر: {blockers.join(" · ")} — ولاعتماده الآن استعمل «اعتماد الحساب» (مؤقّت أو دائم) في بطاقة الاعتماد الاستثنائي أدناه.</span>
                  </div>
                ) : null}
                <Button
                  size="md"
                  disabled={busy || blockers.length > 0}
                  onClick={() =>
                    void run(
                      () =>
                        row.status === "suspended"
                          ? activateDriver(row.driver_id)
                          : approveDriver(row.driver_id),
                      "اعتُمد السائق — صار يستقبل الطلبات",
                    )
                  }
                >
                  {row.status === "suspended" ? "إعادة التفعيل" : "اعتماد"}
                </Button>
              </>
            ) : null}

            {row.status === "approved" || row.status === "pending" ? (
              <Button
                size="md"
                variant="danger"
                disabled={busy || reason.trim().length < 3}
                onClick={() =>
                  void run(
                    () =>
                      row.status === "approved"
                        ? suspendDriver(row.driver_id, reason.trim())
                        : rejectDriver(row.driver_id),
                    row.status === "approved"
                      ? "أُوقف السائق"
                      : "رُفض طلب الانضمام",
                  )
                }
              >
                {row.status === "approved" ? "إيقاف" : "رفض الطلب"}
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="ad-drawer-note">
            القرارُ لـ admin وحده — مراجعةٌ تفتح باب العمل على المنصة ليست إجراء
            دعمٍ فني (القسم 13/8).
          </p>
        )}
      {viewing !== null && mediaItems[viewing] ? (
        <MediaViewer
          cache={media}
          items={mediaItems}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
          onShown={(key) => setSeen((current) => (current.has(key) ? current : new Set(current).add(key)))}
        />
      ) : null}
    </Drawer>
    </FormErrors>
  );
}


/** **«قبول جميع الوثائق»** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥) — الفعلُ الجماعيُّ الوحيدُ في هذه الشاشة.
 *
 * * **يَسِم الوثائقَ مقبولةً ولا يعتمد الحساب** — «اعتماد» (أو «اعتماد كامل» للمعتمد دون وثائق) زرٌّ منفصلٌ وقرارٌ منفصل، ويُقال ذلك على الزرّ.
 * * **تأكيدٌ قبله يسرد ما سيُقبل باسمه ومصغَّرته** — والنقرُ على المصغَّرة يفتحها في العارض؛ وما لم يُفتح بعد يُوسم «لم تُعايَن».
 * * **المرفوضةُ والناقصةُ لا يقبلها**، وتُسمّى في التأكيد وبعده (`remaining` من الخلفيّة).
 * * **ولا فعلَ جماعيَّ على رفض**: الرفضُ يحتاج **سبباً لكلِّ ورقة** يصل صاحبَها — وسببٌ واحدٌ لخمسِ أوراقٍ لا يخصّ واحدةً منها.
 */
function AcceptAll({
  docs,
  items,
  cache,
  seen,
  canDecide,
  busy,
  remaining,
  onView,
  onAccept,
}: {
  docs: DriverDocuments | null;
  items: MediaItem[];
  cache: MediaCache;
  seen: Set<string>;
  canDecide: boolean;
  busy: boolean;
  remaining: string[] | null;
  onView: (index: number) => void;
  onAccept: (ids: string[]) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!canDecide || docs === null) return null;
  const pending = docs.documents
    .map((document, index) => ({ document, index }))
    .filter(({ document }) => document.review_status === "pending");
  const rejected = docs.documents
    .filter((document) => document.review_status === "rejected")
    .map((document) => `${DOC_LABEL[document.doc_type]} (مرفوضة)`);
  const missing = (docs.awaiting_upload ?? [])
    .filter((type) => !docs.documents.some((document) => document.doc_type === type && document.review_status === "rejected"))
    .map((type) => `${DOC_LABEL[type]} (لم تُرفع)`);
  const left = [...rejected, ...missing];

  if (pending.length === 0) {
    return remaining && remaining.length > 0 ? (
      <p className="ad-bulk-note">ما بقي بعد القبول: {remaining.join(" · ")}</p>
    ) : null;
  }

  if (!confirming) {
    return (
      <div className="ad-bulk">
        <button type="button" disabled={busy} onClick={() => setConfirming(true)} className="ad-btn ad-btn-sm ad-btn-ok">
          قبول جميع الوثائق ({pending.length})
        </button>
        <p className="ad-bulk-note">يقبل الوثائقَ وحدَها بعد مراجعتك — ولا يعتمد الحساب؛ الاعتمادُ زرٌّ منفصل.</p>
      </div>
    );
  }

  return (
    <div className="ad-bulk ad-box" role="group" aria-label="تأكيد قبول جميع الوثائق">
      <p className="ad-box-state">ستُقبل هذه الوثائق ({pending.length}):</p>
      <ul className="ad-mini-reset">
        {pending.map(({ document, index }) => (
          <li key={document.id} className="ad-doc-top">
            <MediaThumb cache={cache} item={items[index]} onOpen={() => onView(index)} />
            <span className="ad-doc-title">{DOC_LABEL[document.doc_type]}</span>
            {seen.has(document.id) ? null : <Badge tone="warn">لم تُعايَن</Badge>}
          </li>
        ))}
      </ul>
      <p className="ad-bulk-note">
        {left.length > 0 ? `لا يقبلها هذا الزرّ ويبقى: ${left.join(" · ")}` : "ولا يبقى بعدها مرفوضٌ ولا ناقص."}
        {" "}والحسابُ لا يُعتمد بهذا الزرّ.
      </p>
      <div className="ad-doc-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            onAccept(pending.map(({ document }) => document.id));
          }}
          className="ad-btn ad-btn-sm ad-btn-ok"
        >
          نعم، اقبل {pending.length}
        </button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="ad-btn ad-btn-sm ad-btn-secondary">
          إلغاء
        </button>
      </div>
    </div>
  );
}

/** **فحصُ المركبة** (§61-ط/٥) — موعدٌ ومكانٌ يراهما الكبتن في «طلبك قيد المراجعة»، و«اجتاز الفحص».
 *
 * **ولا يشترطه الاعتماد**: زرُّ «اعتماد» أعلاه كما هو — والمشرفُ يقرّر متى يعتمد. **وموعدٌ جديدٌ يُسقط اجتيازاً سابقاً**: فحصٌ
 * يُعاد يُقرأ من جديد. **والوقتُ بمنطقة متصفّح المشرف** يُرسل بمنطقته (`toISOString`)، فلا يُقرأ بساعتين خطأً في سوقٍ آخر. */
function Inspection({
  row,
  canDecide,
  onChanged,
}: {
  row: AdminDriverRow;
  canDecide: boolean;
  onChanged: (message: string) => void;
}) {
  const [at, setAt] = useState("");
  const [place, setPlace] = useState(row.inspection_place ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged(message);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString(DISPLAY_LOCALE, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const status = row.inspection_passed_at
    ? `اجتاز الفحص — ${when(row.inspection_passed_at)}`
    : row.inspection_at
      ? `الموعد: ${when(row.inspection_at)} — ${row.inspection_place ?? ""}`
      : "لا موعد بعد";

  return (
    <>
      <h3 className="ad-dh">فحص المركبة</h3>
      <div className="ad-box">
        <p className="ad-box-state">{status}</p>
        <p className="ad-box-hint">
          يراه الكابتن في «طلبك قيد المراجعة» ويصله إشعارٌ بالموعد. ولا يشترطه الاعتماد.
        </p>
        {canDecide ? (
          <div className="ad-box-fields">
            {/* **الموعدُ بحقل التاريخ المشترك** (§٦٢-ب/١٥) — الأصليُّ يرسم خاناتِه معكوسةً في صفحةٍ عربيّة */}
            <div>
              <label className="label" htmlFor="inspection-at">
                اليوم والساعة
              </label>
              <DateField
                id="inspection-at"
                kind="datetime-local"
                value={at}
                onChange={setAt}
                label="اليوم والساعة"
              />
            </div>
            <Field label="المكان" value={place} maxLength={160} onChange={(event) => setPlace(event.target.value)} />
            <div className="ad-box-actions">
              <Button
                size="sm"
                disabled={busy || !at || !place.trim()}
                onClick={() =>
                  void run(
                    () => scheduleDriverInspection(row.driver_id, new Date(at).toISOString(), place.trim()),
                    "حُدِّد موعدُ الفحص — وأُخبر الكابتن",
                  )
                }
              >
                حفظ الموعد
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || Boolean(row.inspection_passed_at)}
                onClick={() => void run(() => passDriverInspection(row.driver_id), "اجتاز الفحص")}
              >
                اجتاز الفحص
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy || (!row.inspection_at && !row.inspection_passed_at)}
                onClick={() => void run(() => clearDriverInspection(row.driver_id), "أُلغي موعدُ الفحص")}
              >
                إلغاء الموعد
              </Button>
            </div>
            <ErrorNote message={error} />
          </div>
        ) : null}
      </div>
    </>
  );
}

/** «2027-05-01» ← «01/05/2027» — **يومٌ لا لحظة**، فلا يمرّ بـ`Date` يُزيحه بالمنطقة (نمطُ `DateField`). */
function dayFace(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** «YYYY-MM-DD» **بالتاريخ المحلّيّ** — لا `toISOString` الذي يُزيح اليومَ قرب منتصف الليل. */
function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** **تصريحُ «بين المدن»** (§٦٣-ج/٧) — **يمنحه مشرفٌ بعد فحص المركبة**، ولا يعلن الكبتنُ رحلةً بين المدن بغيره.
 *
 * **والشروطُ تُفحص في الخلفية لا هنا** (`intercity.grant_permit`): مركبةٌ 2015 فأحدث، وأربعةُ مقاعدَ على الأقل، وتأمينٌ سارٍ —
 * **ورفضُها ٤٢٢ يُقال بنصّه كما ردّته**. وما هنا راحةٌ لا حراسة: المقاعدُ تُكتب من 4، والتأمينُ يُختار من الغد.
 *
 * **والتصريحُ لا يُحذف**: يسقط وحدَه بانتهاء التأمين، ويُسحب بزرّه فيُختم وقتُ سحبه — **وأحوالُه الثلاثُ تُقرأ هنا** (ساري · انتهى
 * تأمينُه · مسحوب). **والكتابةُ لـ`admin` وحدَه** كبقيّة قرارات الدرج، والخلفيةُ تحرسها (`SettingsWriter`).
 */
/** «4:10» — ساعاتٌ ودقائقُ من دقائقَ تصل من الخلفية؛ تنسيقٌ لا حساب. */
function clock(minutes: number): string {
  return digits(`${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`);
}

function WorkRow({ label, minutes }: { label: string; minutes: number }) {
  return (
    <div className="ad-kv-row">
      <span className="ad-kv-label">{label}</span>
      <span className="ad-kv-value" dir="ltr">
        {clock(minutes)}
      </span>
    </div>
  );
}

function WorkHoursCard({ driverId }: { driverId: string }) {
  const [data, setData] = useState<DriverActivity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDriverActivity(driverId)
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة ساعات العمل"));
    return () => {
      cancelled = true;
    };
  }, [driverId]);

  return (
    <>
      <h3 className="ad-dh">ساعات العمل</h3>
      <div className="ad-box">
        <ErrorNote message={error} />
        {data === null ? (
          error ? null : (
            <div className="ad-sec-loading">
              <Spinner />
            </div>
          )
        ) : !data.enabled ? (
          <p className="ad-mini-empty">ساعاتُ العمل غيرُ مفعّلةٍ في هذا السوق — لا تُحسب دقيقة.</p>
        ) : (
          <>
            <p className="ad-box-hint">دقائقُ اتصاله يستقبل الطلبات — ومعها وقتُ رحلاته — بيوم السوق. لا موقعَ يُحفظ.</p>
            <div className="ad-kv">
              <WorkRow label="اليوم" minutes={data.today_minutes} />
              <WorkRow label="آخر 7 أيام" minutes={data.week_minutes} />
              <WorkRow label="آخر 30 يوماً" minutes={data.month_minutes} />
              {data.months.map((month) => (
                <WorkRow key={month.month} label={digits(month.month.slice(0, 7))} minutes={month.minutes} />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

const QUALITY_PARTS: { key: string; label: string }[] = [
  { key: "acceptance", label: "قبول العروض" },
  { key: "cancellation", label: "الالتزام بعد القبول" },
  { key: "rating", label: "تقييم الركّاب" },
  { key: "complaints", label: "خلوّ من اعتراضات الدفع" },
  { key: "completed", label: "الرحلات المكتملة" },
];

function QualityCard({ driverId }: { driverId: string }) {
  const [data, setData] = useState<DriverQuality | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDriverQuality(driverId)
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة درجة الجودة"));
    return () => {
      cancelled = true;
    };
  }, [driverId]);

  const counts = data?.counts ?? {};
  return (
    <>
      <h3 className="ad-dh">درجة الجودة</h3>
      <div className="ad-box">
        <ErrorNote message={error} />
        {data === null ? (
          error ? null : (
            <div className="ad-sec-loading">
              <Spinner />
            </div>
          )
        ) : (
          <>
            <p className="ad-box-hint">
              آخرَ 30 يوماً، محسوبةً الآن.{" "}
              {data.enabled ? "ومفتاحُها مشتعلٌ في سوقه: تؤثّر في ترتيب التوزيع." : "ومفتاحُها مطفأٌ في سوقه: تُحسب ولا تؤثّر."}
            </p>
            <div className="ad-kv">
              <div className="ad-kv-row">
                <span className="ad-kv-label">الدرجة</span>
                <span className="ad-kv-value" dir="ltr">
                  {digits(String(data.score))} / 100
                </span>
              </div>
              {QUALITY_PARTS.map((part) => (
                <div key={part.key} className="ad-kv-row">
                  <span className="ad-kv-label">{part.label}</span>
                  <span className="ad-kv-value" dir="ltr">
                    {digits(String(Math.round((data.parts[part.key] ?? 0) * 100)))}%
                  </span>
                </div>
              ))}
              <div className="ad-kv-row">
                <span className="ad-kv-label">عروض · قبول · رحلات · ملغاة</span>
                <span className="ad-kv-value" dir="ltr">
                  {[counts.offered, counts.accepted, counts.assigned, counts.cancelled]
                    .map((value) => digits(String(value ?? 0)))
                    .join(" · ")}
                </span>
              </div>
              {data.history.length ? (
                <div className="ad-kv-row">
                  <span className="ad-kv-label">آخر الأيام</span>
                  <span className="ad-kv-value" dir="ltr">
                    {data.history
                      .slice(-7)
                      .map((day) => digits(String(day.score)))
                      .join(" · ")}
                  </span>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function IntercityPermitCard({ driverId, canDecide }: { driverId: string; canDecide: boolean }) {
  const [permits, setPermits] = useState<IntercityPermit[] | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [seats, setSeats] = useState("4");
  const [insurance, setInsurance] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [nextPermits, nextVehicles] = await Promise.all([listIntercityPermits(driverId), listDriverVehicles(driverId)]);
    setPermits(nextPermits);
    setVehicles(nextVehicles);
    setVehicleId((current) => current || (nextVehicles[0]?.id ?? ""));
  }, [driverId]);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة التصاريح"));
  }, [load]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
      setDone(message);
      await load();
    } catch (caught) {
      // **نصُّ الخلفية كما ردّته** — مركبةٌ قديمة، أو تأمينٌ منتهٍ، أو مقاعدُ أقلّ
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  const today = localDay(new Date());
  const tomorrow = localDay(new Date(Date.now() + 86_400_000));
  const vehicleName = (id: string) => {
    const vehicle = vehicles.find((item) => item.id === id);
    return vehicle ? `${vehicle.make} ${vehicle.model} · ${digits(String(vehicle.year))}` : "مركبةٌ لم تعد مسجَّلة";
  };
  const seatCount = Number(seats);

  return (
    <>
      <h3 className="ad-dh">تصريح بين المدن</h3>
      <div className="ad-box">
        <p className="ad-box-hint">
          لا يعلن الكابتنُ رحلةً بين المدن إلا بتصريحٍ سارٍ — يُمنح بعد فحص المركبة: 2015 فأحدث، وأربعةُ مقاعدَ على الأقل، وتأمينٌ
          سارٍ. ويسقط وحدَه بانتهاء التأمين.
        </p>

        {permits === null ? (
          error ? null : (
            <div className="ad-sec-loading">
              <Spinner />
            </div>
          )
        ) : permits.length === 0 ? (
          <p className="ad-mini-empty">لا تصريحَ له بعد.</p>
        ) : (
          <ul className="ad-ic-permits">
            {permits.map((permit) => {
              const revoked = permit.revoked_at !== null;
              // **انتهاءُ التأمين يُسقطه وحدَه** — والمقارنةُ نصّاً بين يومين بصيغةٍ واحدة (`YYYY-MM-DD`)، لا مالٌ ولا لحظة
              const lapsed = !revoked && permit.insurance_expires_on < today;
              return (
                <li key={permit.id} className="ad-ic-permit">
                  <span className="ad-ic-permit-main">
                    <span className="ad-ic-permit-title">{vehicleName(permit.vehicle_id)}</span>
                    <span className="ad-ic-permit-sub">
                      {digits(String(permit.seats))} مقاعد · التأمين حتى <span dir="ltr">{dayFace(permit.insurance_expires_on)}</span>
                    </span>
                  </span>
                  <Badge tone={revoked ? "muted" : lapsed ? "warn" : "ok"}>
                    {revoked ? "مسحوب" : lapsed ? "انتهى تأمينُه" : "ساري"}
                  </Badge>
                  {canDecide && !revoked && !lapsed ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void run(() => revokeIntercityPermit(permit.id), "سُحب التصريح — ولا يعلن بعده رحلةً جديدة")}
                    >
                      اسحب
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {canDecide ? (
          vehicles.length === 0 ? (
            <p className="ad-box-hint">لا مركبةَ مسجَّلةٌ له — والتصريحُ يُمنح لمركبةٍ بعينها.</p>
          ) : (
            <div className="ad-box-fields">
              <Select label="المركبة" name="vehicle_id" value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
                {vehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.make} {vehicle.model} · {digits(String(vehicle.year))} · {vehicle.plate_number}
                  </option>
                ))}
              </Select>
              <div>
                <Field
                  label="المقاعد"
                  name="seats"
                  dir="ltr"
                  inputMode="numeric"
                  value={seats}
                  onChange={(event) => setSeats(event.target.value.replace(/[^0-9]/g, ""))}
                />
                <p className="ad-hint">من 4 إلى 8 — وهي أقصى ما يعرضه الكابتنُ في رحلته</p>
              </div>
              <DateInput
                label="التأمين ساري حتى"
                name="insurance_expires_on"
                value={insurance}
                min={tomorrow}
                onChange={setInsurance}
              />
              <div className="ad-box-actions">
                <Button
                  size="sm"
                  disabled={busy || !vehicleId || !insurance || seatCount < 4 || seatCount > 8}
                  onClick={() =>
                    void run(
                      () =>
                        grantIntercityPermit(driverId, {
                          vehicle_id: vehicleId,
                          seats: seatCount,
                          insurance_expires_on: insurance,
                        }),
                      "مُنح التصريح — صار يعلن رحلاتِه بين المدن",
                    )
                  }
                >
                  امنح التصريح
                </Button>
              </div>
            </div>
          )
        ) : (
          <p className="ad-box-hint">المنحُ والسحبُ لـ admin وحده — تصريحٌ يُعلن به الكابتنُ رحلاتٍ يدفع ركّابُها مقدّماً.</p>
        )}
        <ErrorNote message={error} />
        <SuccessNote message={done} />
      </div>
    </>
  );
}
