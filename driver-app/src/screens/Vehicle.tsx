/** المركبة والمستندات — SPEC القسم 12/1، وشكلُها من `DESIGN.md` §5.3.
 *
 * **والمركبةُ تُحرَّر الآن** (`FUTURE-FEATURES` بند 43): كانت تُعرض ولا
 * تُحرَّر لأن لا منفذَ في الخلفية، وصار `PATCH /drivers/me/vehicles/{id}`.
 * والسؤالُ الذي أخّرها — «هل يعيد تغييرُ اللوحة الكبتنَ إلى المراجعة؟» —
 * جوابُه **نفسُ سياسة 9-ب**: رخصةُ المركبة أحدُ المستندات الثلاثة، فتغييرُ
 * ما تشهد عليه هو استبدالُ مستندٍ بحرفه. **فحقولُ الهوية تُسقط الاعتماد
 * واللونُ لا** — وتقول الشاشةُ ذلك **قبل الحفظ لا بعده**، كما تقوله عن
 * استبدال المستند.
 *
 * **والمستندُ يُستبدل، والاستبدالُ له ثمن**: رفعُ نوعٍ ثانيةً يستبدل صفّه
 * ويعيده `pending`، **ويعيد الكبتن المعتمد إلى «قيد المراجعة»** حتى تُراجَع
 * الوثيقة الجديدة (سياسة 9-ب في SPEC). فالشاشة تقول ذلك قبل الرفع لا بعده،
 * والخلفيةُ ترفض الاستبدال أثناء رحلةٍ جارية.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/api/client";
import { listDocuments, updateVehicle, uploadDocument } from "@/api/endpoints";
import { describeShrink, shrinkImage } from "@/lib/shrink";
import type { DocumentType, DriverDocuments, Vehicle } from "@/api/types";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useDriver } from "@/lib/driver";
import { CATEGORY_LABEL } from "@/lib/rideFormat";
import { digits, cn } from "@/lib/utils";
import { useGoBack } from "@/lib/back";
import { useConfig, useCountryConfig } from "@/lib/config";
import { useSession } from "@/lib/session";
import { rulesFor } from "@/lib/validation";
import { REQUIRED_DOCUMENTS } from "@/lib/documents";
import {
  VEHICLE_COLORS,
  vehicleYears,
} from "@/lib/vehicle-options"; import { tr } from "@/lib/i18n";
import { useVehicleCatalog } from "@/lib/vehicle-catalog";
import { VehicleMakeField, VehicleModelField, VehicleYearField } from "@/components/vehicle/VehiclePickers";

export const DOC_LABEL: Record<DocumentType, string> = {
  driving_license: tr("رخصة القيادة"),
  national_id: tr("الهوية الشخصية"),
  vehicle_registration: tr("رخصة المركبة"),
  vehicle_photo: tr("صورة المركبة"),
  vehicle_front: tr("المركبة من الأمام"),
  vehicle_back: tr("المركبة من الخلف"),
  vehicle_side_right: tr("الجانب الأيمن"),
  vehicle_side_left: tr("الجانب الأيسر"),
  vehicle_interior: tr("من الداخل"),
  vehicle_plate: tr("لوحة المركبة"),
  profile_photo: tr("الصورة الشخصية"),
  taxi_licence: tr("رخصة التاكسي"),
};

export const REVIEW_LABEL = {
  approved: { text: tr("مقبول"), tone: "text-ok", dot: "bg-ok" },
  pending: { text: tr("قيد المراجعة"), tone: "text-warn", dot: "bg-warn" },
  rejected: { text: tr("مرفوض"), tone: "text-danger", dot: "bg-danger" },
} as const;

/** **حالُ المركبة والمستندات وأفعالُها — بيتٌ واحدٌ للشاشتين** (القائمة وC12 في `screens/t2`).
 *
 * رفعُ مستندٍ يستبدل صفَّه ويعيد المعتمَدَ «قيد المراجعة» (سياسة 9-ب) — **وشاشتان تكتبانه مرّتين تفترقان في أوّل
 * تعديل**. فالشاشتان ترسمان، والخطّافُ يفعل. */
export function useVehicleScreen() {
  const goBack = useGoBack();
  const { profile, refresh } = useDriver();
  const [state, setState] = useState<DriverDocuments | null>(null);
  const [busy, setBusy] = useState<DocumentType | null>(null);
  const [editing, setEditing] = useState(false);
  const [reverted, setReverted] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState(await listDocuments());
  }, []);

  useEffect(() => {
    load().catch((caught) =>
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر قراءة المستندات"),
      ),
    );
  }, [load]);

  async function replace(docType: DocumentType, file: File) {
    setBusy(docType);
    setError(null);
    setDone(null);
    try {
      // نفسُ الضغط — والبيتُ واحدٌ فلا تفترق شاشتان في حجمِ ما ترفعان
      const shrunk = await shrinkImage(file);
      const result = await uploadDocument(docType, shrunk.file);
      await load();
      await refresh();
      // **يُلحق بالرسالة ولا يأخذ سطراً ثانياً**: الشاشةُ تعرض رسالةً واحدةً
      // في مكانٍ واحد، وسطرٌ ثانٍ بجانبها يزاحم خبرَ «عاد قيد المراجعة» —
      // وهو الأهمُّ للكبتن
      const shrunkNote = describeShrink(shrunk);
      setDone(
        (result.approval_reverted
          ? tr("رُفع المستند — وحسابك عاد «قيد المراجعة» حتى تُراجَع الوثيقة")
          : tr("رُفع المستند — بانتظار المراجعة")) +
          (shrunkNote ? ` · ${shrunkNote}` : ""),
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر الرفع"));
    } finally {
      setBusy(null);
    }
  }

  const vehicle = profile?.vehicles[0];
  // **وثيقةٌ تشترطها فئةٌ مشتعلةٌ في سوقه** (SPEC §٩١-ب/٧: رخصةُ التاكسي لـ«تاكسي المدينة») — **بعد المطلوب لا بينه**: اختياريّةٌ لا تحبس
  // اعتماداً، **ولا تُرسم حيث لا فئةَ تشترطها** (`/config` ينشر المشتعلةَ وحدَها) فلا يُطلب منه ما لا معنى له في سوقه
  const { user } = useSession();
  const faces = useCountryConfig(user?.country_code)?.ride_categories ?? [];
  const extra = [...new Set(faces.flatMap((face) => (face.required_document ? [face.required_document] : [])))].filter(
    (type) => !REQUIRED_DOCUMENTS.includes(type),
  );
  // **الوثائقُ ثم صورُ المركبة الستّ** (البند ١١) — نفسُ ترتيب شاشة التسجيل،
  // فمن رفع هناك يجد الترتيبَ نفسَه هنا حين يستبدل
  const types: DocumentType[] = [...REQUIRED_DOCUMENTS, ...extra];

  return {
    goBack,
    profile,
    refresh,
    state,
    busy,
    editing,
    setEditing,
    reverted,
    setReverted,
    done,
    error,
    replace,
    vehicle,
    types,
  };
}

export function VehicleScreen() {
  const {
    goBack,
    profile,
    refresh,
    state,
    busy,
    editing,
    setEditing,
    reverted,
    setReverted,
    done,
    error,
    replace,
    vehicle,
    types,
  } = useVehicleScreen();

  return (
    <div className="scr h-full bg-bg px-16 pb-12 pt-safe">
      <div className="mb-16 mt-6 flex items-center gap-10">
        <button
          type="button"
          onClick={() => goBack()}
          aria-label={tr("رجوع")}
          className="pressable text-18 text-muted"
        >
          →
        </button>
        <h1 className="text-20 font-bold text-ink">{tr("المركبة والمستندات")}</h1>
      </div>

      <section className="mb-12 card p-15">
        {vehicle ? (
          <>
            <div className="mb-11 flex items-baseline justify-between">
              <span className="text-15 font-bold text-ink">
                {vehicle.make} {vehicle.model}
              </span>
              <span className="text-12 text-muted">
                {CATEGORY_LABEL[vehicle.category]}
              </span>
            </div>
            {editing ? (
              <VehicleForm
                vehicle={vehicle}
                approved={profile?.driver.status === "approved"}
                onCancel={() => setEditing(false)}
                onSaved={(reverted) => {
                  setEditing(false);
                  setReverted(reverted);
                  void refresh();
                }}
              />
            ) : (
              <>
                <Pair
                  label={tr("سنة الصنع")}
                  value={digits(String(vehicle.year))}
                />
                <Pair label={tr("اللون")} value={vehicle.color} />
                {/* اللوحةُ معرّفٌ مطبوعٌ على المركبة — تُعرض كما هي */}
                <Pair label={tr("رقم اللوحة")} value={vehicle.plate_number} ltr last />
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="pressable mt-11 w-full rounded-12 border border-line py-9 text-center text-12 font-semibold text-ink"
                >
                  {tr("تعديل بيانات المركبة")}
                </button>
                {reverted ? (
                  <p className="mt-9 rounded-12 border border-warn bg-surface-2 px-12 py-10 text-11 leading-note text-warn">
                    {tr("غُيّرت بياناتٌ في رخصة المركبة، فعاد حسابُك «قيد المراجعة» حتى يعتمدها المشرف — ولا تصلك طلباتٌ حتى ذلك.")}

                  </p>
                ) : null}
              </>
            )}
          </>
        ) : (
          <p className="text-12.5 leading-note text-muted">
            {tr("لا مركبة مسجّلة على حسابك. راجع الدعم لتسجيلها.")}
          </p>
        )}
      </section>

      <h2 className="mb-10 mt-16 px-2 text-13 font-bold text-muted">
        {tr("المستندات")}
      </h2>

      <ErrorNote message={error} />
      <SuccessNote message={done} />

      {state === null && !error ? <Spinner className="mx-auto" /> : null}

      <div className="mt-10 flex flex-col gap-9">
        {types.map((docType) => {
          const document = state?.documents.find(
            (entry) => entry.doc_type === docType,
          );
          const review = document ? REVIEW_LABEL[document.review_status] : null;
          return (
            <DocumentRow
              key={docType}
              label={DOC_LABEL[docType]}
              review={review}
              note={document?.review_note ?? null}
              busy={busy === docType}
              onPick={(file) => void replace(docType, file)}
            />
          );
        })}
      </div>

      <p className="mt-14 text-11.5 leading-note text-muted">
        {tr("رفعُ مستندٍ من جديد يستبدل القديم ويعيده «قيد المراجعة». وإن كان حسابك معتمداً فسيعود قيد المراجعة حتى تُقبل الوثيقة الجديدة.")}

      </p>
    </div>
  );
}

function DocumentRow({
  label,
  review,
  note,
  busy,
  onPick,
}: {
  label: string;
  review: (typeof REVIEW_LABEL)[keyof typeof REVIEW_LABEL] | null;
  note: string | null;
  busy: boolean;
  onPick: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement | null>(null);

  return (
    <div className="rounded-14 border border-line bg-surface px-14 py-12">
      <div className="flex items-center gap-10">
        <span
          className={cn(
            "block size-8 flex-none rounded-full",
            review ? review.dot : "bg-line",
          )}
        />
        <span className="flex-1 text-13 font-semibold text-ink">{label}</span>
        <span
          className={cn(
            "text-11.5 font-bold",
            review ? review.tone : "text-muted",
          )}
        >
          {review ? review.text : tr("لم يُرفع")}
        </span>
      </div>

      {note ? (
        <p className="mt-8 text-11 leading-snug text-danger">{note}</p>
      ) : null}

      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="pressable mt-10 w-full rounded-12 border border-dashed border-line py-10 text-center text-12 font-semibold text-muted disabled:opacity-60"
      >
        {busy ? "…" : review ? tr("استبدال الملف") : tr("ارفع صورة")}
      </button>
    </div>
  );
}

function Pair({
  label,
  value,
  ltr = false,
  last = false,
}: {
  label: string;
  value: string;
  ltr?: boolean;
  last?: boolean;
}) {
  return (
    <div className={cn("flex justify-between text-12.5", last ? "" : "mb-8")}>
      <span className="text-muted">{label}</span>
      <span dir={ltr ? "ltr" : undefined} className="font-medium text-ink">
        {value}
      </span>
    </div>
  );
}


/** نموذجُ تعديل المركبة — **يقول ثمنَ التعديل قبل الحفظ**.
 *
 * حقولُ الهوية (اللوحة والطراز والصنع والسنة والفئة) تُسقط الاعتماد؛ واللونُ
 * لا. والتحذيرُ يظهر **حين يمسّ التعديلُ هويةً فعلاً** لا دائماً: تحذيرٌ
 * يظهر مع تصحيح لونٍ يُقرأ ضجيجاً ثم لا يُقرأ حين يهمّ.
 */
export function VehicleForm({
  vehicle,
  approved,
  onCancel,
  onSaved,
}: {
  vehicle: Vehicle;
  approved: boolean;
  onCancel: () => void;
  onSaved: (reverted: boolean) => void;
}) {
  const [form, setForm] = useState({
    make: vehicle.make,
    model: vehicle.model,
    year: String(vehicle.year),
    color: vehicle.color,
    plate_number: vehicle.plate_number,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // نفس مجموعة `services/vehicles.py::IDENTITY_FIELDS` — والفئةُ لا تُحرَّر
  // من هذه الشاشة (تحدّد التسعيرة، فتغييرُها قرارُ إدارة)
  const identityChanged =
    form.make !== vehicle.make ||
    form.model !== vehicle.model ||
    form.year !== String(vehicle.year) ||
    form.plate_number !== vehicle.plate_number;

  /** الاقتراحاتُ نفسُها التي في شاشة التسجيل (البند د).
   *
   * **ولمَ هنا أيضاً؟** لأن التسجيلَ والتعديلَ **بابان ينشران الشيءَ نفسَه**:
   * قائمةٌ في أحدهما وحقلٌ عارٍ في الآخر تجعل الكبتنَ يكتب «Toyota» هنا و
   * «تويوتا» هناك، **فيصير للمركبة الواحدة اسمان**. وهو الشكلُ الثامن بعينه.
   */
  const { config } = useConfig();
  // دولةُ الكبتن لرتب الشيوع (التاسع/G)
  const catalog = useVehicleCatalog(useDriver().profile?.user.country_code);
  const yearRule = rulesFor(config?.validation, "vehicle_create").year;
  const yearOptions = vehicleYears(
    typeof yearRule?.min === "number" ? yearRule.min : 1990,
    typeof yearRule?.max === "number" ? yearRule.max : 2100,
  );

  function optionsFor(key: keyof typeof form): readonly string[] {
    if (key === "color") return VEHICLE_COLORS;
    return [];
  }

  function field(key: keyof typeof form, label: string, ltr = false) {
    const options = optionsFor(key);
    const listId = options.length > 0 ? `veh-${key}-options` : undefined;
    return (
      <label className="mb-9 block">
        <span className="mb-4 block text-11 text-muted">{label}</span>
        <input
          dir={ltr ? "ltr" : undefined}
          list={listId}
          value={form[key]}
          onChange={(event) =>
            setForm((current) => ({ ...current, [key]: event.target.value }))
          }
          className="w-full rounded-12 border border-line bg-bg px-12 py-10 text-13 text-ink"
        />
        {listId ? (
          <datalist id={listId}>
            {options.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        ) : null}
      </label>
    );
  }

  return (
    <div>
      {/* **منتقياتُ التسجيل نفسُها** (التاسع/G، SPEC §١٥٧) — ملفٌّ واحدٌ للبابين فلا يصير للمركبة اسمان */}
      <div className="mb-9 block">
        <span className="mb-4 block text-11 text-muted">{tr("الصنع")}</span>
        <VehicleMakeField
          id="veh-make"
          makes={catalog.rows}
          value={form.make}
          onChange={(next) => setForm((current) => ({ ...current, make: next, model: next === current.make ? current.model : "" }))}
        />
      </div>
      <div className="mb-9 block">
        <span className="mb-4 block text-11 text-muted">{tr("الطراز")}</span>
        <VehicleModelField
          id="veh-model"
          makes={catalog.rows}
          make={form.make}
          value={form.model}
          onChange={(next) => setForm((current) => ({ ...current, model: next }))}
        />
      </div>
      <div className="mb-9 block">
        <span className="mb-4 block text-11 text-muted">{tr("سنة الصنع")}</span>
        <VehicleYearField
          id="veh-year"
          years={yearOptions}
          value={form.year}
          onChange={(next) => setForm((current) => ({ ...current, year: next }))}
        />
      </div>
      {field("color", tr("اللون"))}
      {field("plate_number", tr("رقم اللوحة"), true)}

      {identityChanged && approved ? (
        <p className="mb-10 rounded-12 border border-warn bg-surface-2 px-12 py-10 text-11 leading-note text-warn">
          {tr("هذه بياناتٌ في رخصة المركبة — حفظُها يعيد حسابك «قيد المراجعة» حتى يعتمدها المشرف، ولا تصلك طلباتٌ حتى ذلك.")}

        </p>
      ) : null}

      <ErrorNote message={error} />

      <div className="mt-10 flex gap-8">
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            setError(null);
            updateVehicle(vehicle.id, {
              make: form.make.trim(),
              model: form.model.trim(),
              year: Number(form.year),
              color: form.color.trim(),
              plate_number: form.plate_number.trim(),
            })
              .then((result) => onSaved(result.approval_reverted))
              .catch((caught) => {
                setError(
                  caught instanceof ApiError ? caught.message : tr("تعذّر الحفظ"),
                );
                setSaving(false);
              });
          }}
          className="flex-1 rounded-12 bg-brand py-10 text-center text-13 font-bold text-brand-ink disabled:opacity-60"
        >
          {tr("حفظ")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="pressable flex-1 rounded-12 border border-line py-10 text-center text-13 font-semibold text-muted"
        >
          {tr("إلغاء")}
        </button>
      </div>
    </div>
  );
}
