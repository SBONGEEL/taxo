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
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  activateDriver,
  approveDriver,
  clearDriverInspection,
  driverDocumentBlob,
  driverDocumentDownload,
  markDocumentViewed,
  reviewDocument,
  getDriverActivity,
  getDriverQuality,
  getDriverDocuments,
  listFeatureFlags,
  grantIntercityPermit,
  listDriverVehicles,
  listIntercityPermits,
  passDriverInspection,
  rejectDriver,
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
import {
  AccountSection,
  ChargesSection,
  ControlsPart,
  RidesTab,
  WalletSection,
  type ControlPart,
} from "@/components/profile/Sections";
import { ProfileShell, TabColumns, type ProfileAction, type ProfileTab } from "@/components/profile/ProfileShell";
import { AuditHistory, OverviewStats, RecentActivity, useAccount, useCityName, useDriverPhoto, useFounderNumber } from "@/components/profile/ProfileData";
import { countryName } from "@/lib/founder-art";
import { day } from "@/lib/format";
import { FOUNDERS_EXPORT, useActsAsOwner, useMyPermissions } from "@/lib/permissions";
import {
  ActiveRideSection,
  MoneyOwedSection,
  SubscriptionSection,
  VehiclesSection,
} from "@/components/profile/DriverSections";
import { ExceptionalCard } from "@/components/ExceptionalApproval";
import { AdminDocumentUpload } from "@/components/AdminDocumentUpload";
import { GrantSubscriptionCard } from "@/components/SubscriptionGrants";
import { LaunchGiftCard } from "@/components/LaunchGiftCard";
import { FounderCardsCard } from "@/components/FounderCardsCard";
import { Badge } from "@/components/ui/Badge";
import type { Tone } from "@/components/ui/Badge";
import { TestAccountBadge } from "@/components/ui/TestAccountBadge";
import { Button } from "@/components/ui/Button";
import { DateInput, Field, FieldError, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { MediaThumb, MediaViewer, useMediaCache } from "@/components/ui/MediaViewer";
import { VehicleRegistrationSection } from "@/components/profile/VehicleRegistration";
import { DocumentDecision, DocumentGrid } from "@/components/profile/DocumentGrid";
import type { MediaCache, MediaItem } from "@/components/ui/MediaViewer";
import { FormErrors, useFormError } from "@/lib/form-errors";
import { DISPLAY_LOCALE, digits, cn } from "@/lib/utils";
import { DateField, Icon } from "@/taxo2";

export const STATUS_LABEL: Record<DriverStatus, string> = {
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
export const STATUS_TONE: Record<DriverStatus, Tone> = {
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
  const [decidedHere, setDecidedHere] = useState<string[]>([]);

  const mediaItems = useMemo<MediaItem[]>(
    () =>
      (docs?.documents ?? []).map((document) => ({
        key: document.id,
        label: DOC_LABEL[document.doc_type],
        load: () => driverDocumentBlob(row.driver_id, document.id),
        save: () => driverDocumentDownload(row.driver_id, document.id),
        viewed: () => void markDocumentViewed(row.driver_id, document.id),
        // **ملفٌّ لا يُفتح ⇐ يُطلب وحدَه من جديد** (أمرُ المالك ٣١/١٢) — بضغطة من يراجع، وبالباب نفسِه الذي يرفض وثيقةً واحدة
        resend: canDecide
          ? async () => {
              if (document.review_status !== "pending") throw new Error("قُرّر في هذه الوثيقة من قبل، فلا يُعاد طلبها من هنا");
              await reviewDocument(row.driver_id, document.id, false, "الملف لا يفتح. أعد إرسال هذه الوثيقة وحدها");
              await decided(document.id, `طُلبت إعادة إرسال «${DOC_LABEL[document.doc_type]}»`);
              return "طُلبت إعادة إرسالها، ووصل الكابتن إشعار.";
            }
          : undefined,
        extra: (
          <>
            <ExpiryField
              value={expiry[document.id] ?? document.expires_on ?? ""}
              onChange={(value) => setDocExpiry(document.id, value)}
            />
            {/* **القرارُ في العارض** (أمرُ ١٢/١٢، البند ٣): للمنتظِرة ولمن يملك المراجعة — والحالُ ظاهرٌ لا لونُ زرٍّ وحده */}
            {canDecide && (document.review_status === "pending" || decidedHere.includes(document.id)) ? (
              <DocumentDecision
                key={document.id}
                driverId={row.driver_id}
                document={document}
                label={DOC_LABEL[document.doc_type]}
                expiry={expiry[document.id] ?? document.expires_on ?? ""}
                onDecided={(message) => void decided(document.id, message)}
              />
            ) : null}
          </>
        ),
      })),
    // `decided` يُبنى في كلِّ رسمٍ ويقرأ `docs` الحاضرة — والمفاتيحُ هنا هي ما يغيّر البنود
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docs, expiry, row.driver_id, setDocExpiry, canDecide, decidedHere],
  );

  /** **بعد كلِّ قرارٍ في العارض**: تُعاد قراءةُ الوثائق والصفّ (فيتغيّر زرُّ «اعتماد» الحساب وشارةُ المصغّرة فوراً)، ثمّ يُنتقل بعد لحظةٍ إلى
   *  المنتظِرة التالية — فتُراجَع الوثائقُ واحدةً بعد أخرى بلا إغلاقٍ وفتح. وبلا رسالةٍ (٤٠٩) تُقرأ الوثائقُ وحدَها. */
  async function decided(documentId: string, message: string) {
    // **النتيجةُ تبقى ظاهرةً على الوثيقة نفسِها** — وإلا اختفى الشريطُ لحظةَ صارت «مقبولة» قبل أن يُرى «اعتُمدت»
    if (message) setDecidedHere((current) => [...current, documentId]);
    if (message) onDone(message);
    const fresh = await getDriverDocuments(row.driver_id).catch(() => null);
    if (!fresh) return;
    setDocs(fresh);
    if (!message) return;
    const at = fresh.documents.findIndex((document) => document.id === documentId);
    const next = fresh.documents.findIndex((document, index) => index !== at && document.review_status === "pending");
    window.setTimeout(() => setViewing((current) => (current === null ? null : next >= 0 ? next : current)), 900);
  }

  // «فحصُ المركبة» في دولة الكابتن — يُعرض حتى يُقرأ المفتاح، فلا تختفي البطاقةُ لبطءٍ في الشبكة
  const [inspectionOn, setInspectionOn] = useState(true);
  useEffect(() => {
    listFeatureFlags()
      .then((rows) => setInspectionOn(rows.find((r) => r.country_code === row.country_code)?.flags.vehicle_inspection !== false))
      .catch(() => undefined);
  }, [row.country_code]);

  // **حالٌ حيٌّ لمن يفتح الملفّ** (أمرُ ١٢/١٢، البند ٣): مشرفٌ آخر يعتمد أو يرفض ⇐ تتبدّل الشارةُ هنا خلال ثوانٍ، والصفحةُ ظاهرة وحدَها تسأل
  useEffect(() => {
    const every = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      getDriverDocuments(row.driver_id)
        .then((fresh) =>
          setDocs((current) => {
            const sig = (value: DriverDocuments | null) =>
              JSON.stringify(value?.documents.map((d) => [d.id, d.review_status, d.review_note, d.expires_on]) ?? []);
            return sig(current) === sig(fresh) && JSON.stringify(current?.missing_required) === JSON.stringify(fresh.missing_required)
              ? current
              : fresh;
          }),
        )
        .catch(() => undefined);
    }, 10_000);
    return () => window.clearInterval(every);
  }, [row.driver_id]);

  /** كـ`run` **ولا يُغلق الدرج** — لبتّةِ مستندٍ من عدّة مستندات. */
  async function runStay(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone(message);
      // **الملفُّ يُعاد قراءتُه بعد كلِّ فعل** (أمرُ المالك ١٨): الوثائقُ هنا، والصفُّ عند الأب (`onDone`)، وبطاقةُ الاعتماد بـ`refreshKey`
      await load();
    } catch (caught) {
      form.capture(caught, "تعذّر التنفيذ");
    } finally {
      setBusy(false);
    }
  }

  // الحارسان كما تفرضهما الخلفية — يُقرآن هنا ليُعرض سببُ التعطيل لا ليُستبدلا
  const blockers = [
    !row.phone_verified ? "رقمه غير مُثبت" : null,
    // **من وثائق الملفّ الحيّة لا من صفِّ القائمة** (أمرُ ١٢/١٢، البند ٣): الصفُّ يُقرأ مرّةً، والوثائقُ تتجدّد بعد كلِّ قرارٍ وكلِّ عشر ثوانٍ
    (docs?.missing_required ?? row.missing_required).length > 0
      ? `مستندات لم تُقبل: ${(docs?.missing_required ?? row.missing_required).map((type) => DOC_LABEL[type]).join("، ")}`
      : null,
  ].filter(Boolean) as string[];

  // **الرأسُ والشريط** (الأمرُ السادسَ عشر/A١–٢): ما يُقرأ للرأس وحدَه — والأفعالُ نفسُها في ألواحها
  const held = useMyPermissions();
  const [round, setRound] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const account = useAccount(row.user_id, undefined, round);
  const photo = useDriverPhoto(row.driver_id, row.photo_document_id);
  // **المالكُ ونظيرُه الكامل** (أمرُ المالك ٢٠٢٦-١٢-١٢): بطاقةُ المؤسس ورقمُه وشارتُه لكلِّ من يملك الصلاحيّاتِ كلَّها
  const ownerLike = useActsAsOwner();
  const founderNo = useFounderNumber(row.driver_id, ownerLike || held?.has(FOUNDERS_EXPORT) === true);
  const city = useCityName(row.country_code, row.city_id);
  const acted = (message: string, close?: () => void) => {
    setNote(message);
    setRound((value) => value + 1);
    onDone(message);
    close?.();
  };
  const part = (which: ControlPart) => (close: () => void) => (
    <ControlsPart userId={row.user_id} part={which} onChanged={(message) => acted(message, close)} />
  );

  const actions: ProfileAction[] = [
    ...(canDecide
      ? [
          {
            key: "decide",
            label: row.status === "approved" ? "إيقاف" : row.status === "pending" ? "مراجعة" : row.status === "suspended" ? "إعادة التفعيل" : "اعتماد",
            icon: row.status === "approved" ? "cancel" : "check_circle",
            danger: row.status === "approved",
            title: row.status === "approved" ? "إيقاف الكابتن" : "قرارُ الحساب",
            sheet: (close: () => void) => (
              <AccountDecision
                row={row}
                blockers={blockers}
                onDecided={(message) => {
                  // **الورقةُ تُغلق والملفُّ يُعاد من الخادم** (أمرُ ١٢/١٢، البند ٥هـ): الحالُ والوثائقُ والأزرارُ والقائمةُ معاً
                  close();
                  acted(message); // الرسالةُ في رأس الملفّ، والحسابُ يُعاد (`round`)، والصفُّ والقائمةُ عند الأب (`onDone`)
                  void load();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ),
          },
        ]
      : []),
    { key: "message", label: "رسالة", icon: "forward_to_inbox", title: "رسالةٌ إلى الكابتن", sheet: part("message") },
    { key: "block", label: account?.is_blocked ? "رفع الحظر" : "حظر", icon: "lock", danger: !account?.is_blocked, title: "حظرُ الحساب", sheet: part("block") },
    { key: "signout", label: "إخراج", icon: "logout", danger: true, title: "الإخراجُ من كلِّ الأجهزة", sheet: part("signout") },
    { key: "edit", label: "تعديل", icon: "edit_note", title: "تعديلُ البيانات", sheet: part("edit") },
    ...(account && account.roles.includes("rider") && !account.is_blocked
      ? [{ key: "rider-role", label: account.rider_blocked_at ? "رفعُ إيقاف الراكب" : "إيقافُ الراكب وحدَه", icon: "person", title: "دورُ الراكب", sheet: part("rider-role") }]
      : []),
  ];

  const tabs: ProfileTab[] = [
    {
      key: "overview",
      label: "نظرة عامة",
      content: (
        <TabColumns>
          <div className="ad-pf-span">
            <OverviewStats side="driver" userId={row.user_id} driverId={row.driver_id} />
          </div>
          <RecentActivity ids={[row.user_id, row.driver_id]} />
          <div>
            <AccountSection userId={row.user_id} fallbackName={row.name} />
            <CityEditor scope="driver" id={row.driver_id} country={row.country_code} current={row.city_id} canEdit={canDecide} />
          </div>
          <ActiveRideSection driverId={row.driver_id} />
          <div>
            <DriverPermissions off={row.permissions_off} reportedAt={row.permissions_reported_at} />
            <DeviceSignals signals={row.device_signals} reportedAt={row.device_signals_at} />
          </div>
          <WorkHoursCard driverId={row.driver_id} />
          <QualityCard driverId={row.driver_id} />
          {page ? null : (
            <p className="text-13 ad-pf-span">
              <Link className="font-semibold underline" to={`/drivers/${row.driver_id}/review`}>
                افتح في صفحة المراجعة الكاملة
              </Link>
            </p>
          )}
        </TabColumns>
      ),
    },
    {
      key: "documents",
      label: "الوثائق",
      anchors: ["documents"],
      content: (
        <>
          <div id="documents" />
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
        ) : docs.documents.length === 0 && (docs.awaiting_upload ?? []).length === 0 ? (
          <p className="ad-mini-empty">لم يرفع أيّ مستند بعد.</p>
        ) : (
          // **شبكةُ مصغّراتٍ لا قائمةٌ طويلة** (أمرُ ١٢/١٢، البند ٥ — اللوحةُ المعتمدة)؛ والقرارُ والتاريخُ والتنزيلُ في العارض
          <DocumentGrid docs={docs} items={mediaItems} cache={media} labels={DOC_LABEL} onOpen={setViewing} />
        )}
          <TabColumns>
            <AdminDocumentUpload driverId={row.driver_id} onUploaded={() => void load()} />
            <div>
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
            </div>
            <div className="ad-pf-span">
              <ExceptionalCard
                driverId={row.driver_id}
                onChanged={onDone}
                refreshKey={`${row.status}|${row.phone_verified}|${row.missing_required.join(",")}|${(docs?.documents ?? []).map((d) => `${d.id}:${d.review_status}`).join(",")}`}
              />
            </div>
          </TabColumns>
        </>
      ),
    },
    {
      key: "vehicle",
      label: "المركبة",
      content: (
        <TabColumns>
          <VehiclesSection driverId={row.driver_id} />
          {/* **تسجيلُ المركبة من صورها ووثائقها** (أمرُ المالك ٠٨/١٢ الخامس/أ) */}
          <VehicleRegistrationSection driverId={row.driver_id} />
          {/* **مفتاحُ الدولة** (أمرُ ١٢/١٢، البند ٢): مطفأٌ ⇐ لا بطاقةَ فحص — والموعدُ المسجَّل باقٍ في القاعدة ويعود بالتشغيل */}
          {inspectionOn ? <Inspection row={row} canDecide={canDecide} onChanged={onChanged} /> : null}
          {/* **تصريحُ «بين المدن»** (§٦٣-ج/٧) — بعد الفحص لأنه نتيجتُه */}
          <IntercityPermitCard driverId={row.driver_id} canDecide={canDecide} />
        </TabColumns>
      ),
    },
    {
      key: "finance",
      label: "المالية",
      anchors: ["gift", "days"],
      content: (
        <TabColumns>
          {/* **قراءةٌ وحدَها إلا لمن يملك المال** (البند ٣): الأزرارُ في الأقسام نفسِها وبحرّاسها كما كانت (`canDecide` والخادم) */}
          <WalletSection userId={row.user_id} side="driver" canDecide={canDecide} />
          <MoneyOwedSection driverId={row.driver_id} />
          <SubscriptionSection driverId={row.driver_id} />
          <ChargesSection userId={row.user_id} country={row.country_code} />
          <AdvanceCap row={row} canDecide={canDecide} onChanged={onChanged} />
          {/* **منحُ اشتراكٍ من الملفّ** (البند ١٥) — و`#days` تقصده قائمةُ «⋮» في صفحة «الكباتن» */}
          <div id="days">
            {canDecide ? <GrantSubscriptionCard driverId={row.driver_id} country={row.country_code ?? null} onDone={onDone} /> : null}
          </div>
          {/* **«منح هدية الحملة»** — بصلاحيّتها، والخادمُ يحرسها */}
          <div id="gift">
            <LaunchGiftCard driverId={row.driver_id} country={row.country_code ?? null} onDone={onDone} />
          </div>
        </TabColumns>
      ),
    },
    { key: "rides", label: "الرحلات", content: <RidesTab side="driver" id={row.driver_id} /> },
    ...(founderNo !== null
      ? [{ key: "founder", label: "بطاقات المؤسس", content: <FounderCardsCard driverId={row.driver_id} /> }]
      : []),
    { key: "log", label: "السجل", content: <AuditHistory ids={[row.user_id, row.driver_id]} /> },
  ];

  return (
    <FormErrors value={form.field}>
      <ProfileShell
        name={row.name}
        photo={photo}
        page={page}
        onClose={onClose}
        phone={row.phone}
        chips={founderNo !== null ? <span className="ad-pf-chip">مؤسس #{digits(String(founderNo))}</span> : null}
        badges={
          <>
            <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
            {account?.is_blocked ? <Badge tone="danger">محظور</Badge> : null}
            <Badge tone={row.is_online ? "ok" : "muted"}>{row.is_online ? "متّصل" : "غيرُ متّصل"}</Badge>
            <TestAccountBadge isTest={row.is_test} />
            {row.client_kind === "iphone" ? <Badge tone="ink">آيفون</Badge> : null}
          </>
        }
        facts={[
          { icon: "pin_drop", label: "الدولة والمدينة", text: city ? `${countryName(row.country_code)} · ${city}` : countryName(row.country_code) },
          { icon: "star", label: "التقييم", text: digits(row.rating_avg) },
          { icon: "event", label: "الانضمام", text: `انضمّ ${day(row.created_at)}` },
        ]}
        actions={actions}
        tabs={tabs}
        notice={
          // **في الصفحة رسالةُ النجاح عند الأب** (`DriverReview` — `onDone`) فلا تُكتب مرّتين؛ والخطأُ هنا دائماً
          (note && !page) || error ? (
            <div className="ad-stack mb-12">
              <SuccessNote message={page ? null : note} />
              <ErrorNote message={error} />
            </div>
          ) : null
        }
        overlay={
          viewing !== null && mediaItems[viewing] ? (
        <MediaViewer
          cache={media}
          items={mediaItems}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
          onShown={(key) => setSeen((current) => (current.has(key) ? current : new Set(current).add(key)))}
        />
      ) : null
        }
      />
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
/** **ورقةُ «قرار الحساب»** (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٥د) — بُنيت من جديد بعد أن صارت كومةً تتراكب على الهاتف.
 *
 *  **كانت**: حقلُ سببٍ أوّلَها دائماً (ولو للاعتماد)، ثمّ ملاحظةُ القفل، ثمّ زرّان — والرفضُ **لا يرسل السببَ** الذي طُلب، والورقةُ
 *  **لا تُغلق بعد النجاح** فتبقى رسالتُه مختبئةً خلفها ويبدو أن شيئاً لم يحدث (البند ٥هـ). **وصارت خطوتين**: القرارُ أوّلاً (اعتمادٌ
 *  بنقرةٍ، أو «رفض الطلب…»)، والسببُ **للرفض والإيقاف وحدَهما** وإلزاميٌّ فيهما ويُرسل. وبعد النجاح تُغلق ويُعاد الملفُّ من الخادم. */
function AccountDecision({
  row,
  blockers,
  onDecided,
}: {
  row: AdminDriverRow;
  blockers: string[];
  onDecided: (message: string) => void;
}) {
  const suspending = row.status === "approved";
  const [step, setStep] = useState<"decide" | "reason">(suspending ? "reason" : "decide");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useFormError();

  async function act(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    form.setMessage(null);
    try {
      await action();
      onDecided(message);
    } catch (caught) {
      form.capture(caught, "تعذّر التنفيذ — أعد المحاولة");
    } finally {
      setBusy(false);
    }
  }

  const state =
    row.status === "pending"
      ? "الطلبُ ينتظر قرارك"
      : row.status === "approved"
        ? "الكابتن معتمَد ويستقبل الطلبات"
        : row.status === "suspended"
          ? "الحسابُ موقوف"
          : "الطلبُ مرفوض";

  if (step === "reason") {
    const ready = reason.trim().length >= 3;
    return (
      <div className="ad-acct" data-testid="account-decision">
        <p className="ad-acct-state">{suspending ? "إيقافُ الكابتن" : "رفضُ طلب الانضمام"}</p>
        <Field
          label={suspending ? "سببُ الإيقاف" : "سببُ الرفض"}
          name="reason"
          placeholder={suspending ? "مثلاً: شكاوى متكرّرة" : "مثلاً: رخصةُ القيادة منتهية"}
          value={reason}
          maxLength={255}
          autoFocus
          onChange={(event) => setReason(event.target.value)}
        />
        <p className="ad-hint">إلزاميٌّ ({digits("3")} أحرفٍ على الأقلّ)، ويُحفظ في سجلّ التدقيق مع اسمك.</p>
        {form.message ? <ErrorNote message={form.message} /> : null}
        <div className="ad-acct-actions">
          <Button
            size="md"
            variant="danger"
            disabled={busy || !ready}
            onClick={() =>
              void act(
                () => (suspending ? suspendDriver(row.driver_id, reason.trim()) : rejectDriver(row.driver_id, reason.trim())),
                suspending ? "أُوقف الكابتن" : "رُفض طلبُ الانضمام",
              )
            }
          >
            {suspending ? "تأكيد الإيقاف" : "تأكيد الرفض"}
          </Button>
          {suspending ? null : (
            <Button size="md" variant="secondary" disabled={busy} onClick={() => setStep("decide")}>
              رجوع
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="ad-acct" data-testid="account-decision">
      <p className="ad-acct-state">{state}</p>
      {blockers.length > 0 ? (
        <div className="ad-note warn" role="status">
          <Icon name="lock" fill />
          <span>
            الاعتمادُ ينتظر: {blockers.join(" · ")}. ولاعتماده الآن: «اعتماد الحساب» (مؤقّت أو دائم) في تبويب «الوثائق».
          </span>
        </div>
      ) : null}
      {form.message ? <ErrorNote message={form.message} /> : null}
      <div className="ad-acct-actions">
        <Button
          size="md"
          disabled={busy || blockers.length > 0}
          onClick={() =>
            void act(
              () => (row.status === "suspended" ? activateDriver(row.driver_id) : approveDriver(row.driver_id)),
              row.status === "suspended" ? "أُعيد تفعيلُ الكابتن" : "اعتُمد الكابتن — صار يستقبل الطلبات",
            )
          }
        >
          {row.status === "suspended" ? "إعادة التفعيل" : "اعتماد الحساب"}
        </Button>
        {row.status === "pending" ? (
          <Button size="md" variant="secondary" className="ad-acct-reject" disabled={busy} onClick={() => setStep("reason")}>
            رفض الطلب…
          </Button>
        ) : null}
      </div>
    </div>
  );
}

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
      {/* **شبكةُ اللوحة المعتمدة لا صفٌّ مضغوط** (أمرُ المالك ١٢/١٢): الصفُّ القديمُ وضع المصغّرةَ (`width:100%`) بجوار الاسم
          فأخذت السطرَ كلَّه، وعرضُ الاسم صار صفراً فنزل حرفاً حرفاً على الهاتف. والمربّعُ هنا بمقاس الشبكة، والاسمُ تحته. */}
      <ul className="ad-dg-grid ad-mini-reset" data-testid="accept-all-list">
        {pending.map(({ document, index }) => (
          <li key={document.id} className="ad-dg-tile">
            <span className="ad-dg-sq">
              <MediaThumb cache={cache} item={items[index]} onOpen={() => onView(index)} className="ad-dg-thumb" />
              {seen.has(document.id) ? null : <span className="ad-dg-badge ad-dg-wait">لم تُعايَن</span>}
            </span>
            <span className="ad-dg-name">{DOC_LABEL[document.doc_type]}</span>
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
