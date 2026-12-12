/** «طلبك قيد المراجعة» — TAXO 2.0 «C03» (Claude Design «Captain»)، **في الداكن المرسوم وحدَه** (افتراضُ الكبتن).
 *
 * **الطلبُ هو هو** (`screens/Pending.tsx`): `GET /drivers/me/documents` عند الفتح، ولا غيره. **والأبوابُ هي هي**:
 * «أكمِل ما ينقص»/«أعد رفع المستندات» إلى `/register/documents` بشرطها نفسِه، و«تسجيل الخروج».
 *
 * **وما تغيّر طبقةُ العرض**: الحلقةُ بالساعة الرملية، والخطُّ الزمنيُّ للمراجعة، والملاحظةُ بلون الجمر، وصفوفُ
 * المستندات بأيقوناتها ونبرات حالها.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`TAXO2-DESIGN-CORRECTIONS.md` §١٧):
 * - **«فحص المركبة» خطوةً في الخطّ**: لا فحصَ ولا موعدَ في التطبيق — خطوةٌ تَعِد بما لا يقع.
 * - **«يمكنك اختيار باقتك من الآن»**: الشراءُ قبل الاعتماد رفضه المالك (§٦٢-ج/٣٣) — **فبُني «عرض الباقات» وحدَه** إلى صفحةٍ
 *   تعرضها بلا شراء (C32، `PlansPreviewT2`)، لمن طلبُه قيد المراجعة لا لمن رُفض.
 * - **«تواصل مع الدعم»**: لا قناةَ دعمٍ في تطبيق الكبتن.
 *
 * **وما فيها اليومَ ولم يُرسم يبقى**: حالُ كلِّ مستندٍ وسببُ رفضه — **هو ما يجعل إعادةَ الرفع مجدية** — وبابُ ما ينقص،
 * والخروج، **وحالُ الرفض كلُّها**: اللوحةُ لا ترسمها، فتُرسم بلغتها **بلا خطٍّ زمنيٍّ يقول «جارٍ الآن»** عمّا رُفض.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { listDocuments } from "@/api/endpoints";
import type { DocumentType, DriverDocument } from "@/api/types";
import { useFeature } from "@/lib/config";
import { useDriver } from "@/lib/driver";
import { useSession } from "@/lib/session";
import { DISPLAY_LOCALE } from "@/lib/utils";
import { DOC_LABEL, STATUS } from "@/screens/Pending";
import { LaunchCampaignT2 } from "@/screens/t2/LaunchT2";

import "@/taxo2";
import "./t2.css";
import { Icon } from "@/taxo2";
import "./plans.css"; import { tr } from "@/lib/i18n";

/** أيقونةُ كلِّ مستندٍ بمفردات اللوحة (C12): الرخصةُ والهويةُ والمركبة — **والصورةُ الشخصيةُ بالشخص**. */
const DOC_ICON: Record<DocumentType, string> = {
  driving_license: "badge",
  national_id: "id_card",
  vehicle_registration: "directions_car",
  vehicle_photo: "directions_car",
  vehicle_front: "directions_car",
  vehicle_back: "directions_car",
  vehicle_side_right: "directions_car",
  vehicle_side_left: "directions_car",
  vehicle_interior: "directions_car",
  vehicle_plate: "directions_car",
  profile_photo: "person",
  taxi_licence: "local_taxi",
};

/** نبرةُ الحال بألوان C12: ساريةٌ خضراء، ومرفوضةٌ حمراء، وما ينتظر كهرمانيّ. */
const TONE = { approved: "ok", rejected: "danger", pending: "warn" } as const;

/** «اليوم · 09:12» كما في اللوحة — **بخاناتٍ لاتينية** وساعةٍ بأربعٍ وعشرين. */
function receivedAt(iso: string): { day: string; time: string } {
  const at = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = at.toLocaleTimeString(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (at.getTime() >= today) return { day: tr("اليوم"), time };
  if (at.getTime() >= today - 24 * 60 * 60 * 1000) return { day: tr("أمس"), time };
  return { day: at.toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" }), time };
}

/** **موعدُ الفحص** كما يُكتب في الخطّ: «غداً · 10:30» — بخاناتٍ لاتينية وساعةٍ بأربعٍ وعشرين كبقية الخطّ. */
function appointmentAt(iso: string): { day: string; time: string } {
  const at = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 24 * 60 * 60 * 1000;
  const time = at.toLocaleTimeString(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (at.getTime() >= today && at.getTime() < today + day) return { day: tr("اليوم"), time };
  if (at.getTime() >= today + day && at.getTime() < today + 2 * day) return { day: tr("غداً"), time };
  return { day: at.toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" }), time };
}

export function PendingT2Screen() {
  const { signOut } = useSession();
  const { profile } = useDriver();
  const navigate = useNavigate();
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  // **ما ينقص للاعتماد** — من الخلفية لا من قائمةٍ في الشاشة، كالشاشة القائمة
  const [missing, setMissing] = useState<DocumentType[]>([]);

  useEffect(() => {
    listDocuments()
      .then((response) => {
        setDocuments(response.documents);
        setMissing(response.awaiting_upload);
      })
      .catch(() => undefined);
  }, []);

  // **فحصُ المركبة ومراجعةُ الوثائق** — من ملفّه ومن القائمة المقروءة أعلاه (§٦١-ط/٥)
  const driver = profile?.driver ?? null;
  // **«فحصُ المركبة» مفتاحُ دولة** (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٢): مطفأٌ ⇐ لا خطوةَ فحصٍ ولا موعد — والمواعيدُ المسجَّلة تبقى في القاعدة
  const inspectionOn = useFeature(profile?.user.country_code, "vehicle_inspection");
  const passed = Boolean(driver?.inspection_passed_at);
  const appointment = driver?.inspection_at ? appointmentAt(driver.inspection_at) : null;
  const reviewed =
    documents.length > 0 && missing.length === 0 && documents.every((document) => document.review_status === "approved");

  const rejected = profile?.driver.status === "rejected";
  const received = profile ? receivedAt(profile.driver.created_at) : null;

  return (
    <div className="t2 t2-pending pb-nav">
      <div className={rejected ? "t2-wait rejected" : "t2-wait"} aria-hidden="true">
        <span className="t2-wait-track" />
        <span className="t2-wait-arc" />
        <span className="t2-wait-core">
          <Icon name={rejected ? "error" : "hourglass_top"} />
        </span>
      </div>

      <h1 className="t2-pending-title">{rejected ? tr("لم يُقبل طلبك") : tr("طلبك قيد المراجعة")}</h1>
      <p className="t2-pending-lede">
        {rejected
          ? tr("راجع أسباب رفض مستنداتك أدناه، ثم أعد رفعها.")
          : tr("نراجع وثائقك عادةً خلال 24 ساعة، ونرسل لك إشعاراً فور الاعتماد.")}
      </p>

      {/* **لافتةُ حملة الإطلاق وعدُّها التنازليّ للمنتظِر أيضاً** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥): «الكبتنُ الذي يسجّل الآن يرى اللافتةَ
          والعدّاد» — والمسجِّلُ الآن يرى هذه الشاشةَ لا الرئيسية. ومطفأةً لا يُرسم شيء */}
      {rejected ? null : <LaunchCampaignT2 />}

      {/* **الخطُّ الزمنيُّ للمنتظِر وحدَه** — **و«فحص المركبة» بُنيت بقرار المالك** (§٦١-ط/٥): موعدٌ يضعه المشرف، بحالاتها الثلاث
          كما رُسمت — «نحدد موعدك بعد اعتماد الوثائق» · الموعدُ ومكانُه · «اجتزتَ الفحص». **و«مراجعة الوثائق» تمّت حين لا ينقص
          مستندٌ ولا ينتظر** — من القائمة المقروءة نفسِها لا من افتراض */}
      {rejected ? null : (
        <div className="t2-steps">
          <span className="t2-step-dot done">
            <Icon name="check" />
          </span>
          <div>
            <div className="t2-step-title">{tr("استلمنا طلبك")}</div>
            {received ? (
              <div className="t2-step-sub">
                {received.day} · <span dir="ltr">{received.time}</span>
              </div>
            ) : null}
          </div>
          <span className="t2-step-line done" />
          <span />
          {reviewed ? (
            <span className="t2-step-dot done">
              <Icon name="check" />
            </span>
          ) : (
            <span className="t2-step-dot now" />
          )}
          <div>
            <div className={reviewed ? "t2-step-title" : "t2-step-title now"}>{tr("مراجعة الوثائق")}</div>
            <div className={reviewed ? "t2-step-sub" : "t2-step-sub now"}>{reviewed ? tr("اعتُمدت وثائقُك") : tr("جارٍ الآن")}</div>
          </div>
          <span className={reviewed ? "t2-step-line done" : "t2-step-line"} />
          {inspectionOn ? (
            <>
              <span />
              {passed ? (
                <span className="t2-step-dot done">
                  <Icon name="check" />
                </span>
              ) : (
                <span className={appointment ? "t2-step-dot now" : "t2-step-dot"} />
              )}
              <div>
                <div className={passed ? "t2-step-title" : appointment ? "t2-step-title now" : "t2-step-title later"}>{tr("فحص المركبة")}</div>
                <div className={appointment && !passed ? "t2-step-sub now" : "t2-step-sub"}>
                  {passed ? (
                    tr("اجتزتَ الفحص")
                  ) : appointment ? (
                    <>
                      {appointment.day} · <span dir="ltr">{appointment.time}</span>
                      {driver?.inspection_place ? ` — ${driver.inspection_place}` : null}
                    </>
                  ) : (
                    tr("نحدد موعدك بعد اعتماد الوثائق")
                  )}
                </div>
              </div>
              <span className={passed ? "t2-step-line done" : "t2-step-line"} />
            </>
          ) : null}
          <span />
          <span className="t2-step-dot" />
          <div>
            <div className="t2-step-title later">{tr("تفعيل الحساب")}</div>
          </div>
        </div>
      )}

      <div className="t2-hint">
        <Icon name="info" />
        <span>
          {tr("لن تصلك طلبات قبل الاعتماد وتفعيل اشتراك.")}
          {/* **«عرض الباقات» كما رُسم آخرَ السطر** (§٦٢-ج/٣٣) — صفحةُ عرضٍ بلا شراء، **ولمن ينتظر لا لمن رُفض** */}
          {rejected ? null : (
            <>
              {" "}
              <button type="button" className="t2-hint-link" onClick={() => navigate("/subscription/plans")}>
                {tr("عرض الباقات")}
              </button>
            </>
          )}
        </span>
      </div>

      {documents.length > 0 ? (
        <div className="t2-docs">
          {documents.map((document) => (
            <div key={document.id} className="t2-doc">
              <div className="t2-doc-row">
                <span className={`t2-doc-icon ${TONE[document.review_status]}`}>
                  <Icon name={DOC_ICON[document.doc_type]} />
                </span>
                <span className="t2-doc-label">{DOC_LABEL[document.doc_type]}</span>
                <span className={`t2-chip ${TONE[document.review_status]}`}>
                  {STATUS[document.review_status].label}
                </span>
              </div>
              {/* سببُ الرفض هو ما يجعل إعادةَ الرفع مجدية */}
              {document.review_note ? <p className="t2-doc-note">{document.review_note}</p> : null}
              {/* **«أعد رفعها» على الوثيقة نفسِها** (أمرُ ١٢/١٢، البند ٤ — اللوحةُ المعتمدة): المرفوضةُ ومعها سببُها وزرُّها */}
              {document.review_status === "rejected" ? (
                <button type="button" className="t2-doc-redo" onClick={() => navigate("/register/documents")}>
                  <Icon name="upload" />
                  {tr("أعد رفع «{0}»", { 0: DOC_LABEL[document.doc_type] })}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {/* **البابُ إلى ما ينقص** بشرطه في الشاشة القائمة — قاعدةٌ بلا بابٍ ليست قاعدة */}
      {missing.length > 0 || rejected ? (
        <button type="button" className="t2-cta" onClick={() => navigate("/register/documents")}>
          {rejected ? tr("أعد رفع المستندات") : tr("أكمِل ما ينقص")}
        </button>
      ) : null}

      <button type="button" className="t2-signout" onClick={() => void signOut()}>
        {tr("تسجيل الخروج")}
      </button>
    </div>
  );
}
