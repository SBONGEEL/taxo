/** التسجيل — **الخطوتان «المركبة» ثمّ «الوثائق»** (SPEC القسم 12/1)، **بلغة C02** (Claude Design «TAXO 2.0 - Captain»):
 * «الوثائق» كما رُسمت — بطاقةُ المركبة و«تعديل»، والصفوفُ بحالاتها الثلاث (مرفوعة · مرفوضة وسببُها · لم تُرفع)، والزرُّ المعطَّلُ
 * وسطرُه — **و«المركبة» لم تُرسم** فرُسمت بلغتها (`RegisterTop` وحقولُ C01).
 *
 * الخطوتان الوحيدتان اللتان تقعان **بعد** فتح الحساب: رفعُ المستندات يحتاج جلسة، ولذلك تُنشأ الجلسة في «الحساب» ثم تُرفع
 * الوثائق تحتها. والكبتن هنا `pending` بحكم القاعدة، فلا يستقبل شيئاً حتى تُراجَع وثائقه.
 *
 * **والنداءاتُ كما كانت حرفاً وبترتيبها**: `GET /drivers/me/documents` عند الفتح، وكلُّ وثيقةٍ تُرفع **لحظةَ اختيارها**
 * (`POST /drivers/me/documents/{type}` مضغوطةً، بنسبتها وإلغائها وتاريخ انتهائها)، **والمركبةُ لا تُنشأ إلا بالزرّ الأخير** —
 * `POST /drivers/me/vehicles` ثمّ `PATCH /drivers/me` للـalias إن كُتب ثمّ إعادةُ قراءة الملف. **فخطوةُ «المركبة» تحفظ ما كُتب
 * في الشاشة ولا تنادي شيئاً**، وتفحصه بالقواعد المنشورة نفسِها قبل أن تمضي (§17.3) — ثمّ يُفحص ثانيةً قبل الإرسال كما كان.
 *
 * **ومن له مركبةٌ مسجَّلةٌ** (جاء من «قيد المراجعة» ليكمل ما ينقص) يبدأ من «الوثائق» ويرى مركبتَه فيها، **ولا يُعرض عليه نموذجُ
 * مركبةٍ وزرُّ إرسالٍ** ينشئان مركبةً ثانية (`POST /drivers/me/vehicles` لا يعرف مركبةً قائمة) — ورجوعُه إلى حيث جاء.
 *
 * **ثلاثةُ مستنداتٍ وثلاثُ صورٍ مطلوبة** يقولها `required`/`awaiting_upload` من الخلفية لا قائمةٌ مكتوبةٌ هنا: من غيّر المطلوب
 * في `models/driver.py` لا يترك شاشةً تسأل غيره. والباقي يُوسم «اختياري».
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { addVehicle, listDocuments, updateDriver, uploadDocument } from "@/api/endpoints";
import type { DocumentType } from "@/api/types";
import { DocumentRow } from "@/components/t2/DocumentRow";
import type { DocumentState } from "@/components/t2/DocumentRow";
import { RegisterTop } from "@/components/t2/RegisterTop";
import { useGoBack } from "@/lib/back";
import { useConfig } from "@/lib/config";
import { useDriver } from "@/lib/driver";
import { useLiveRefresh } from "@/lib/live-refresh";
import { hasCliqPayout } from "@/lib/payout";
import { describeShrink, shrinkImage } from "@/lib/shrink";
import { checkForm, rulesFor } from "@/lib/validation";
import { VEHICLE_COLORS, vehicleYears } from "@/lib/vehicle-options";
import { useVehicleCatalog } from "@/lib/vehicle-catalog";
import { VehicleMakeField, VehicleModelField, VehicleYearField } from "@/components/vehicle/VehiclePickers";
import { AuthBlock, AuthError, AuthInput, AuthPage, AuthPlate, AuthTitle, DateField, Icon } from "@/taxo2";

import "@/components/t2/captain-auth.css"; import { tr } from "@/lib/i18n";

const DOC_LABEL: Record<DocumentType, string> = {
  driving_license: tr("رخصة القيادة"),
  national_id: tr("الهوية الشخصية"),
  vehicle_registration: tr("رخصة المركبة والتأمين"),
  // مهجورٌ ولا يُعرض — بقي للصفوف القديمة (البند ١١)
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

/** **ما يُقرأ تحت اسم كل صورة**: صورةٌ تُرفض لأنها من زاويةٍ خطأ تُعاد مرتين،
 *  وسطرٌ واحدٌ يقول ما المطلوب يوفّر الدورتين. */
const DOC_HINT: Partial<Record<DocumentType, string>> = {
  // **ويُقال إنها تُعرض** — فهذا ما يجعله يختار صورةً تليق من أول مرة
  profile_photo: tr("وجهُك واضحاً — يراها الراكب قبل الرحلة"),
  vehicle_front: tr("الواجهة كاملةً واللوحة ظاهرة"),
  vehicle_back: tr("الخلف كاملاً واللوحة ظاهرة"),
  vehicle_side_right: tr("الجانب الأيمن كاملاً"),
  vehicle_side_left: tr("الجانب الأيسر كاملاً"),
  vehicle_interior: tr("المقاعد الأمامية والخلفية"),
  vehicle_plate: tr("اللوحة وحدها، واضحةَ الأرقام"),
};

/** **الوثائقُ أولاً ثم صورُ المركبة** — قسمان لا قائمةٌ من عشرة.
 *
 * والمطلوبُ للاعتماد ثلاثةُ وثائق وثلاثُ صور (الأمام والخلف واللوحة)، والباقي
 * يزيد الثقة ولا يحبس اعتماداً (قرارُ المالك 2026-08-14). **ويُقال ذلك في
 * الشاشة**: «اختياري» مكتوبةٌ بجانبه — فمن يراه مطلوباً يظنّ نفسَه ممنوعاً.
 */
const PAPERS: DocumentType[] = [
  // **الصورةُ الشخصية أولاً** (البند ٥٢): هي الوحيدةُ التي **يراها الراكب**،
  // فوضعُها بين أوراق المركبة يجعلها تُقرأ ورقةً إداريةً أخرى. ومن يعرف أنها
  // تُعرض يختار صورةً تليق — ومن لا يعرف يرفع أوّلَ ما في هاتفه ثم تُرفض.
  "profile_photo",
  "driving_license",
  "national_id",
  "vehicle_registration",
];

const VEHICLE_PHOTOS: DocumentType[] = [
  "vehicle_front",
  "vehicle_back",
  "vehicle_plate",
  "vehicle_side_right",
  "vehicle_side_left",
  "vehicle_interior",
];

const ORDER: DocumentType[] = [...PAPERS, ...VEHICLE_PHOTOS];

/** ما **له تاريخُ انتهاء** — والباقي لا خانةَ له (البند ب).
 *
 * **وليست «كلَّ مستند»**: صورةُ المركبة من الأمام لا تنتهي، والصورةُ الشخصيةُ
 * لا تنتهي — وخانةُ تاريخٍ تحتهما تسأل عمّا لا جواب له، **فتُملأ بأيِّ شيءٍ
 * ليمرّ النموذج**. والثلاثةُ هنا تحمل تاريخاً مطبوعاً على الورقة نفسِها.
 */
const EXPIRING: DocumentType[] = ["driving_license", "national_id", "vehicle_registration"];

/** **أيقونةُ كلِّ وثيقةٍ في الشبكة** (الأمرُ الثالثَ عشر — بطاقاتُ المرجع): مفرّغةٌ برتقاليّة، وما لم يُسمَّ هنا بأيقونةٍ عامّة */
const DOC_ICON: Partial<Record<DocumentType, string>> = {
  profile_photo: "person",
  driving_license: "id_card",
  national_id: "badge",
  vehicle_registration: "directions_car",
  taxi_licence: "local_taxi",
  vehicle_photo: "photo_camera",
  vehicle_front: "photo_camera",
  vehicle_back: "photo_camera",
  vehicle_side_right: "photo_camera",
  vehicle_side_left: "photo_camera",
  vehicle_interior: "photo_camera",
  vehicle_plate: "photo_camera",
};

/** **أجزاءُ اللوحة لكلِّ دولة** (الأمرُ الثالثَ عشر — «رقم اللوحة» مقسوماً بعلم الدولة): أطوالٌ من اليسار، والنصُّ يُحفظ واحداً بـ«-» */
const PLATE_PARTS: Record<string, number[]> = { JO: [2, 5], LY: [2, 6], DZ: [6, 3, 2] };

/** حقولُ المركبة كما تسمّيها الخلفية — خطأٌ يسمّي واحداً منها يُعرض تحته في «المركبة». */
const VEHICLE_FIELDS = ["make", "model", "year", "color", "plate_number"];

type Stage = "vehicle" | "documents";

/** قائمةُ الاقتراحات تحت حقلٍ (`datalist`) — **اقتراحٌ لا حصر**: يُنتقى منها أو يُكتب فيه (`lib/vehicle-options.ts`). */
function Suggestions({ id, options }: { id: string; options: readonly string[] }) {
  if (options.length === 0) return null;
  return (
    <datalist id={id}>
      {options.map((option) => (
        <option key={option} value={option} />
      ))}
    </datalist>
  );
}

export function RegisterDocumentsScreen() {
  const navigate = useNavigate();
  const goBack = useGoBack("/");
  const { config } = useConfig();
  const { profile, refresh } = useDriver();
  const cliqPayout = hasCliqPayout(profile?.user.country_code);
  const page = useRef<HTMLDivElement>(null);
  const listBase = useId();
  const catalog = useVehicleCatalog(profile?.user.country_code);

  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [color, setColor] = useState("");
  const [plate, setPlate] = useState("");
  const [alias, setAlias] = useState("");

  // **أمسجَّلةٌ له مركبةٌ قبل أن يفتح الشاشة؟** — يُقرأ مرّةً حين يُعرف الملف، ولا يتبدّل بعد إنشاء المركبة هنا
  const [returning, setReturning] = useState<boolean | null>(() =>
    profile ? (profile.vehicles ?? []).length > 0 : null,
  );
  useEffect(() => {
    if (returning === null && profile) setReturning((profile.vehicles ?? []).length > 0);
  }, [profile, returning]);
  const [chosen, setChosen] = useState<Stage | null>(null);
  const stage: Stage = chosen ?? (returning ? "documents" : "vehicle");

  const [uploaded, setUploaded] = useState<Set<DocumentType>>(new Set());
  // **المعتمدُ من المرفوع** (أمرُ المالك ١٣/١٢ — خمسُ حالات): «قيد المراجعة» و«معتمدة» حالان مختلفان على البطاقة
  const [approved, setApproved] = useState<Set<DocumentType>>(new Set());
  const [required, setRequired] = useState<DocumentType[]>([]);
  // **القائمةُ الكاملة من الخلفية** (البند ١١): بها وحدها يُعرف الاختياريُّ من
  // المرفوع — والناقصُ لا يفرّق بينهما
  const [requiredAll, setRequiredAll] = useState<DocumentType[]>([]);
  // **«مخفيّة» من اللوحة** (أمرُ ١٢/١٢): لا تُعرض — إلا ما رُفع منها فرُفض، فذاك ينتظر من الكابتن شيئاً
  const [hidden, setHidden] = useState<Set<DocumentType>>(new Set());
  // **ما رُفض وسببُه** (C02: «أعد الرفع» وسطرُ السبب) — من القراءة نفسِها، ويزول برفعه من جديد.
  // **ولا يغيّر شرطَ الزرّ**: المرفوضُ له صفٌّ فلا يُعدّ ناقصاً، كما كان
  const [rejections, setRejections] = useState<Partial<Record<DocumentType, string | null>>>({});
  const [uploading, setUploading] = useState<DocumentType | null>(null);
  // **نسبةُ الرفع وبابُ إلغائه** — ورفعٌ بلا مهلةٍ يلزمه الاثنان معاً: النسبةُ
  // تقول «يتقدّم»، والزرُّ يقول «تستطيع الخروج». وشاشةٌ بلا مخرجٍ هي العطبُ
  // الذي يصلحه هذا العقد.
  const [progress, setProgress] = useState(0);
  const uploadAbort = useRef<AbortController | null>(null);
  // **آخرُ محاولةٍ فاشلة تبقى محفوظةً** ليكون للخطأ زرٌّ لا نصٌّ وحدَه: من
  // انقطع رفعُه لا يجد `input[type=file]` مفتوحاً، وإعادةُ اختيار الملف من
  // معرض الصور خطواتٌ يفقد بينها الغرض. **ورفضٌ بلا مخرجٍ ليس رفضاً.**
  // **وسببُه تحت صفِّ وثيقته** لا في أسفل الشاشة (§٦٢/٢٠).
  const [retry, setRetry] = useState<{ doc: DocumentType; file: File; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** ما صُغِّر ولمن — سطرٌ تحت الوثيقة بعد رفعها. */
  const [shrunkNote, setShrunkNote] = useState<Partial<Record<DocumentType, string>>>({});
  // **خطأُ حقلٍ بعينه كما سمّته الخلفية** (عقدُ الأخطاء، SPEC ١٧.٧): الجسمُ
  // يحمل `field` و`message`، فيُعلَّم الحقلُ ويُنقل إليه التركيز — بدل شريطٍ
  // أعلى النموذج يقول «تعذّر الإرسال» ويترك صاحبَه يبحث عن الحقل بين ستة.
  //
  // **والنصُّ من الخلفية لا من هنا**: قاعدةُ «لا تخترع الواجهةُ نصّاً لخطأٍ
  // سمّته الخلفية» — ونصٌّ نكتبه هنا يخالف نصَّها أوّلَ تعديلٍ في المخطط.
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pickers = useRef<Partial<Record<DocumentType, HTMLInputElement | null>>>({});
  // تاريخُ الانتهاء لكلِّ نوعٍ يحمله — يُقرأ عند الرفع ويُرسَل معه
  const [expiry, setExpiry] = useState<Partial<Record<DocumentType, string>>>({});

  // ما رُفع فعلاً وما بقي مطلوباً — من الخلفية، فإعادةُ فتح الشاشة لا تبدأ
  // من الصفر ولا تطلب ما رُفع
  const loadDocuments = useCallback(
    () =>
      listDocuments()
        .then((response) => {
          setUploaded(new Set(response.documents.map((item) => item.doc_type)));
          setApproved(new Set(response.documents.filter((item) => item.review_status === "approved").map((item) => item.doc_type)));
          // **ما عليه هو** لا ما ينقص الحارس: المرفوعُ المنتظِرُ مراجعةً
          // لا يُوسم «مطلوب»، وإلا رفعه صاحبُه مرةً ثانية
          setRequired(response.awaiting_upload);
          setRequiredAll(response.required);
          setHidden(new Set(response.hidden ?? []));
          const notes: Partial<Record<DocumentType, string | null>> = {};
          for (const item of response.documents) {
            if (item.review_status === "rejected") notes[item.doc_type] = item.review_note;
          }
          setRejections(notes);
        })
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);
  // **حيٌّ لا لقطة** (أمرُ المالك ١٨): رفضُ وثيقةٍ وسببُه، أو تغيّرُ المطلوب، يظهر بلا إعادة فتح — **ولا يُقرأ أثناء رفعٍ جارٍ**
  // فلا تقفز الحالُ تحت يدِه
  useLiveRefresh(loadDocuments, uploading === null);

  // الخطوةُ الجديدةُ تُفتح من أعلاها لا من حيث توقّف التمرير
  useEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [stage]);

  // **حدُّ السنة من القاعدة المنشورة لا من هنا** (§17.3): رقمان في موضعين
  // يفترقان أوّلَ تعديل — وقد وقع في هذا المشروع مرّةً (سقفُ واتساب ٣ ثمّ ٢٠).
  const yearRule = rulesFor(config?.validation, "vehicle_create").year;
  const yearOptions = vehicleYears(
    typeof yearRule?.min === "number" ? yearRule.min : 1990,
    typeof yearRule?.max === "number" ? yearRule.max : 2100,
  );

  async function pick(docType: DocumentType, file: File | undefined) {
    if (!file) return;
    setUploading(docType);
    setProgress(0);
    setError(null);
    setRetry(null);
    const controller = new AbortController();
    uploadAbort.current = controller;
    try {
      // **يُضغط قبل أن يخرج** (`lib/shrink.ts`): وثيقةٌ تُقرأ بالعين لا تحتاج
      // اثنَي عشرَ ميجابكسل، والكبتنُ يرفع إحدى عشرةَ وثيقة — فالفرقُ بين
      // الضغط وتركِه هو الفرقُ بين ٥٥ ميجا و١٨ للحساب الواحد
      const shrunk = await shrinkImage(file);
      await uploadDocument(docType, shrunk.file, {
        onProgress: setProgress,
        signal: controller.signal,
        expiresOn: expiry[docType],
      });
      // **يُقال بعد نجاح الرفع لا قبله**: سطرٌ يعلن التصغير ثم يفشل الرفعُ
      // يترك الكبتنَ يظنّ أن وثيقتَه ذهبت مصغَّرةً وهي لم تذهب أصلاً
      setShrunkNote((current) => ({
        ...current,
        [docType]: describeShrink(shrunk) ?? undefined,
      }));
      setUploaded((current) => new Set(current).add(docType));
      // **الجديدُ ينتظر المراجعةَ من جديد** — ولو كانت التي قبله معتمدة (اعتمادٌ آليٌّ إن وقع يصل بالتحديث الحيّ)
      setApproved((current) => {
        const next = new Set(current);
        next.delete(docType);
        return next;
      });
      setRequired((current) => current.filter((item) => item !== docType));
      setRejections((current) => {
        const next = { ...current };
        delete next[docType];
        return next;
      });
    } catch (caught) {
      // من ألغى يعرف أنه ألغى — ورسالةٌ حمراءُ بعده تجعله يظنّ شيئاً انكسر
      if ((caught as Error)?.name === "AbortError") return;
      setRetry({
        doc: docType,
        file,
        message: caught instanceof ApiError ? caught.message : tr("تعذّر رفع الملف"),
      });
    } finally {
      uploadAbort.current = null;
      setUploading(null);
      setProgress(0);
    }
  }

  const missing = ORDER.filter((doc) => required.includes(doc) && !uploaded.has(doc));
  const missingAll = requiredAll.filter((doc) => !uploaded.has(doc) || doc in rejections).length;
  const vehicleReady = make.trim() && model.trim() && year.trim() && color.trim() && plate.replace(/-/g, "").trim();

  /** **تحقّقٌ فوريٌّ بالقواعد المنشورة قبل رحلة الشبكة** (SPEC ١٧.٣) — ونصُّه نصُّ الخلفية بعينه، فلا يقرأ المستخدمُ رسالتين
   *  لشرطٍ واحد. */
  function vehicleRejection() {
    return checkForm(rulesFor(config?.validation, "vehicle_create"), {
      make,
      model,
      year,
      color,
      plate_number: plate.replace(/^-+|-+$/g, "").trim(),
    });
  }

  /** التركيزُ إلى الحقل المرفوض **بعد أن يُرسم** — قد يكون في الخطوة الأخرى. */
  function focusField(name: string) {
    window.setTimeout(() => document.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus(), 0);
  }

  function toDocuments(event: FormEvent) {
    event.preventDefault();
    if (!vehicleReady) return;
    const rejected = vehicleRejection();
    if (rejected) {
      setFieldError(rejected);
      focusField(rejected.field);
      return;
    }
    setFieldError(null);
    setChosen("documents");
  }

  async function submit() {
    const rejected = vehicleRejection();
    if (rejected) {
      setFieldError(rejected);
      setError(null);
      setChosen("vehicle");
      focusField(rejected.field);
      return;
    }

    setBusy(true);
    setError(null);
    setFieldError(null);
    try {
      await addVehicle({
        make: make.trim(),
        model: model.trim(),
        year: Number(year),
        color: color.trim(),
        plate_number: plate.replace(/^-+|-+$/g, "").trim(),
      });
      if (cliqPayout && alias.trim()) await updateDriver({ cliq_alias: alias.trim() });
      await refresh();
      navigate("/", { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        const field = caught.field("field");
        if (field && (VEHICLE_FIELDS.includes(field) || field === "cliq_alias")) {
          // **تحت حقله** — حقولُ المركبة في خطوتها فيُعاد إليها، والـalias هنا؛ والشريطُ يبقى فارغاً
          // كي لا يُقرأ الخطأُ مرتين في موضعين
          setFieldError({ field, message: caught.message });
          setError(null);
          if (field === "cliq_alias") {
            focusField("cliq-alias");
          } else {
            setChosen("vehicle");
            focusField(field);
          }
        } else {
          // حقلٌ لا موضعَ له في الشاشة — أو لا حقل: سطرٌ فوق الزرّ، لا رسالةٌ تضيع
          setFieldError(null);
          setError(caught.message);
        }
      } else {
        setFieldError(null);
        setError(tr("تعذّر الاتصال بالخادم — تحقّق من شبكتك ثم أعد المحاولة"));
      }
    } finally {
      setBusy(false);
    }
  }

  /** رسالةُ الحقل إن كان هو المرفوض. */
  const errorFor = (field: string) => (fieldError?.field === field ? fieldError.message : null);

  /** حالُ البطاقة: رُفضت وسببُها · معتمدة · قيدُ المراجعة (وما رُفع الآن ولم يُقرأ حالُه بعدُ) · لم تُرفع. */
  const stateOf = (doc: DocumentType): DocumentState =>
    doc in rejections ? "refused" : approved.has(doc) ? "approved" : uploaded.has(doc) ? "pending" : "missing";

  function renderRow(doc: DocumentType) {
    const state = stateOf(doc);
    // **«اختياري» تُقال، و«مطلوب» تُقال للناقص وحدَه**: من رأى صورةً بلا وسمٍ ظنّها مطلوبةً فانتظر اعتماداً يحبسه شيءٌ لا
    // يحبسه. والقائمةُ من الخلفية لا من نسخةٍ هنا
    const optional = requiredAll.length > 0 && !requiredAll.includes(doc);
    const tag =
      optional
        ? tr("اختياري")
        : required.includes(doc) && !uploaded.has(doc)
          ? tr("مطلوب")
          : null;
    const note = rejections[doc];
    return (
      <DocumentRow
        key={doc}
        icon={DOC_ICON[doc] ?? "description"}
        label={DOC_LABEL[doc]}
        tag={tag}
        tagMuted={optional}
        sub={DOC_HINT[doc] ?? (state === "missing" ? tr("صورة أو PDF") : null)}
        shrunk={shrunkNote[doc] ?? null}
        state={state}
        percent={uploading === doc ? progress : null}
        disabled={uploading !== null}
        onOpen={() => pickers.current[doc]?.click()}
      >
        {state === "refused" && note ? <AuthError message={note} /> : null}

        {retry?.doc === doc && !uploading ? (
          <>
            <AuthError message={retry.message} />
            <button type="button" className="cap-doc-retry" onClick={() => void pick(retry.doc, retry.file)}>
              {tr("أعد رفع «")}{DOC_LABEL[retry.doc]}»
            </button>
          </>
        ) : null}

        {uploading === doc ? (
          <div className="cap-doc-progress">
            {/* شريطُ تقدّمٍ يقول «يتقدّم»، لا دوّامةٌ تقول «انتظر» */}
            <span
              className="cap-doc-bar"
              role="progressbar"
              aria-label={tr("رفع {0}", { 0: DOC_LABEL[doc] })}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <span style={{ width: `${progress}%` }} />
            </span>
            <button type="button" className="cap-doc-cancel" onClick={() => uploadAbort.current?.abort()}>
              {tr("إلغاء")}
            </button>
          </div>
        ) : null}

        {/* **تحت المستند لا داخلَ زرّه**: الزرُّ يفتح منتقيَ الملفات، وخانةٌ داخلَه تُفتح المنتقيَ عند كلِّ لمسة. والتاريخُ يُملأ
            **قبل** الرفع فيذهب معه في الطلب نفسِه — ولو مُلئ بعده لاحتاج نداءً ثانياً وبابين لشيءٍ واحد. */}
        {EXPIRING.includes(doc) ? (
          <div className="cap-doc-expiry">
            <span aria-hidden="true">{tr("تنتهي في")}</span>
            {/* **لا `<input type="date">` ظاهراً**: كان يرسم «يوم/شهر/سنة» بحروفٍ معكوسة (§٦٢/٢٠) — `DateField` */}
            <DateField
              label={tr("تنتهي في — {0}", { 0: DOC_LABEL[doc] })}
              value={expiry[doc] ?? ""}
              onChange={(value) =>
                setExpiry((current) => ({
                  ...current,
                  [doc]: value || undefined,
                }))
              }
            />
          </div>
        ) : null}

        <input
          ref={(element) => {
            pickers.current[doc] = element;
          }}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          hidden
          onChange={(event) => {
            void pick(doc, event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </DocumentRow>
    );
  }

  const plateCountry = profile?.user.country_code ?? "JO";
  const plateCountryName = config?.countries.find((entry) => entry.country_code === plateCountry)?.name ?? plateCountry;

  if (stage === "vehicle") {
    const listId = (key: string) => `${listBase}-${key}`;
    return (
      <div ref={page} className="cap-auth cap-reg scr">
        <AuthPage>
          {/* **سهمُ رجوعٍ كبقيّة الشاشات** (أمرُ المالك السابعَ عشر/أ٤ — «شاشةُ المركبة بلا سهم»): الحسابُ فُتح فلا خطوةَ قبلها تُعاد،
              **فالرجوعُ رجوعُ المكان** (`useGoBack("/")` كخطوة الوثائق لمن عاد) — وزرُّ النظام يفعل الشيءَ نفسَه */}
          <RegisterTop step={2} n={4} onBack={goBack} />
          <AuthTitle title={tr("بيانات المركبة")} sub={tr("أدخل بيانات مركبتك")} />

          {/* **التسمياتُ فوق الحقول** كالمرجع — و**لا مفتاحَ تاكسي/خاصّة** (قرارُ المالك B): الفئةُ يعيّنها الفريق */}
          <form onSubmit={toDocuments} className="t2-auth-form" noValidate>
            {/* **منتقياتٌ لا حقولٌ عارية** (التاسع/G، SPEC §١٥٧): ورقةٌ كاملةٌ بالبحث والأكثر شيوعاً، و«لم تجد؟ اكتبه» داخلها */}
            <AuthBlock label={tr("الصانع")} htmlFor="make" error={errorFor("make")}>
              <VehicleMakeField
                id="make"
                makes={catalog.rows}
                value={make}
                invalid={Boolean(errorFor("make"))}
                onChange={(next) => {
                  // **طرازُ شركةٍ أخرى لا يبقى** — كان يُرسل «كيا كامري»
                  if (next !== make) setModel("");
                  setMake(next);
                }}
              />
            </AuthBlock>

            <AuthBlock label={tr("الطراز")} htmlFor="model" error={errorFor("model")}>
              <VehicleModelField
                id="model"
                makes={catalog.rows}
                make={make}
                value={model}
                invalid={Boolean(errorFor("model"))}
                onChange={setModel}
              />
            </AuthBlock>

            <AuthBlock label={tr("سنة الصنع")} htmlFor="year" error={errorFor("year")}>
              <VehicleYearField
                id="year"
                years={yearOptions}
                value={year}
                invalid={Boolean(errorFor("year"))}
                onChange={setYear}
              />
            </AuthBlock>

            <AuthBlock label={tr("اللون")} htmlFor="color" error={errorFor("color")}>
              <AuthInput
                id="color"
                name="color"
                icon="palette"
                placeholder={tr("مثال: أبيض")}
                list={listId("color")}
                value={color}
                invalid={Boolean(errorFor("color"))}
                onChange={(event) => setColor(event.target.value)}
              />
              <Suggestions id={listId("color")} options={VEHICLE_COLORS} />
            </AuthBlock>

            <AuthBlock label={tr("رقم اللوحة")} htmlFor="plate_number" error={errorFor("plate_number")}>
              <AuthPlate
                id="plate_number"
                value={plate}
                parts={PLATE_PARTS[plateCountry] ?? [2, 6]}
                country={{ code: plateCountry, name: plateCountryName }}
                invalid={Boolean(errorFor("plate_number"))}
                onChange={setPlate}
              />
            </AuthBlock>

            {/* **الفئةُ لا تُختار هنا** (SPEC §٩١-ب/٥): يعيّنها فريقُ TAXO من الطراز والسنة والصور — ويُقال ذلك قبل أن يبحث عنها */}
            <p className="t2-auth-hint">{tr("فئةُ مركبتك (اقتصادي أو مريح) يحدّدها فريقُ TAXO عند مراجعتها، من طرازها وسنة صنعها وصورها.")}</p>

            <div className="t2-auth-push" />
            <div className="t2-auth-actions">
              <button type="submit" className="t2-button primary" disabled={!vehicleReady}>
                {tr("التالي")}
              </button>
            </div>
          </form>
        </AuthPage>
      </div>
    );
  }

  return (
    <div ref={page} className="cap-auth cap-reg scr">
      <AuthPage>
        {/* الرجوعُ إلى «المركبة» — ومن جاء ليكمل وثائقه يعود إلى حيث جاء */}
        <RegisterTop step={3} n={5} onBack={returning ? goBack : () => setChosen("vehicle")} />
        <AuthTitle title={tr("رفع الوثائق")} sub={tr("قم برفع المستندات المطلوبة لإكمال عملية التحقق")} />
        {/* **التقدّمُ أعلى** (المرجع: 3/7) — المطلوبُ المرفوعُ من المطلوب كلِّه، والقائمةُ من الخلفية */}
        {requiredAll.length > 0 ? (
          <div className="cap-docs-progress" role="status">
            <span className="cap-docs-progress-bar" aria-hidden="true">
              <span style={{ width: `${Math.round(((requiredAll.length - missingAll) / requiredAll.length) * 100)}%` }} />
            </span>
            <span dir="ltr">
              {requiredAll.length - missingAll}/{requiredAll.length}
            </span>
          </div>
        ) : null}

        <div className="t2-auth-form">

          {/* **شبكةٌ واحدةٌ بكلِّ ما يطلبه النظام** (الأمرُ الثالثَ عشر): بطاقتان في السطر بقدر ما يلزم — الأوراقُ ثمّ صورُ المركبة */}
          <div className="cap-docs">{[...PAPERS, ...VEHICLE_PHOTOS].filter((doc) => !hidden.has(doc) || doc in rejections).map(renderRow)}</div>

          {returning || !cliqPayout ? null : (
            <div className="cap-alias">
              <AuthBlock
                label={tr("حساب CliQ للسحب")}
                htmlFor="cliq-alias"
                error={errorFor("cliq_alias")}
                hint={tr("عليه تستلم تحويلات السحب — تأكد من مطابقته لبنكك.")}
              >
                <AuthInput
                  id="cliq-alias"
                  name="cliq-alias"
                  dir="ltr"
                  value={alias}
                  invalid={Boolean(errorFor("cliq_alias"))}
                  onChange={(event) => setAlias(event.target.value)}
                />
              </AuthBlock>
            </div>
          )}

          {error ? (
            <div className="t2-auth-banner" role="alert">
              <Icon name="error" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="t2-auth-push" />

          {returning ? null : (
            <>
              {/* **ثابتةٌ أسفلاً ظاهرةٌ دائماً** (الأمرُ الثالثَ عشر) — ولا تُفعَّل إلا وكلُّ المطلوب مرفوع */}
              <div className="t2-auth-actions cap-docs-submit">
                <button
                  type="button"
                  className="t2-button primary"
                  disabled={busy || !vehicleReady || missing.length > 0}
                  onClick={() => void submit()}
                >
                  {busy ? tr("لحظة…") : tr("إرسال للمراجعة")}
                </button>
              </div>
              <p className="cap-after">
                {missing.length > 0
                  ? tr("أكمل الوثائق الناقصة ليتفعّل الإرسال.")
                  : tr("لا يُعتمد الكابتن قبل مراجعة الإدارة للمستندات.")}
              </p>
            </>
          )}
        </div>
      </AuthPage>
    </div>
  );
}
