/** **«تسجيل المركبة»** في ملفّ الكابتن (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/أ، SPEC §١٤٢-أ).
 *
 * **صورُ السيارة ووثائقُها بجانب النموذج**: المشرفُ يقرأ الرخصةَ مكبَّرةً (العارضُ بالتقريب) ويكتب ما فيها في نظرةٍ واحدة — الصنعُ
 * والطرازُ من قائمة التسجيل نفسِها بالبحث **أو اسمٌ غيرُ موجود («أخرى») يمرّ بفحص التكرار في الخادم**، والسنةُ واللونُ واللوحةُ والفئة.
 *
 * * **«حفظ»** يكتب ولا يعتمد، **ولا يمسّ الفئةَ إلا إن اختارها** — والجديدةُ «اقتصادي» مؤقّتةٌ تنتظر.
 * * **«حفظ واعتماد»** يشترط الفئة، ويقبل وثائقَ المركبة المنتظرة، **ويعتمد الكابتن إن لم ينقصه شيء** — وإلا يسمّي ما بقي.
 * * **ويعمل لمن لا مركبةَ له**، وكلُّ حفظٍ قيدُ تدقيقٍ في الخادم. وزرُّ «اطلب صورةً أوضح» يرسل إشعاراً يسمّي الوثيقةَ وزرُّه يفتح شاشةَ الرفع.
 */

import { useEffect, useMemo, useState } from "react";

import {
  driverDocumentBlob,
  driverDocumentDownload,
  markDocumentViewed,
  getDriverDocuments,
  listDriverVehicles,
  registerDriverVehicle,
  requestClearDocuments,
  signupVehicleCatalog,
} from "@/api/endpoints";
import type { CatalogMake, DocumentType, DriverDocument, Vehicle, VehicleCategory, VehicleRegistrationResult } from "@/api/types";
import { ProfileSection, useLoader } from "@/components/Profile";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { Field, Select } from "@/components/ui/Field";
import { MediaThumb, MediaViewer, useMediaCache, type MediaItem } from "@/components/ui/MediaViewer";
import { USERS_MANAGE, useHolds } from "@/lib/permissions";
import { digits } from "@/lib/utils";

/** **ما يُقرأ منه تسجيلُ المركبة** بترتيب القراءة: الرخصةُ أوّلاً ثم اللوحةُ ثم الصور. */
const VEHICLE_DOCS: { type: DocumentType; label: string }[] = [
  { type: "vehicle_registration", label: "رخصة المركبة" },
  { type: "vehicle_plate", label: "اللوحة" },
  { type: "vehicle_front", label: "الأمام" },
  { type: "vehicle_back", label: "الخلف" },
  { type: "vehicle_side_right", label: "الجانب الأيمن" },
  { type: "vehicle_side_left", label: "الجانب الأيسر" },
  { type: "vehicle_interior", label: "الداخل" },
];

const STATUS_BADGE: Record<string, { tone: "ok" | "warn" | "danger"; text: string }> = {
  approved: { tone: "ok", text: "مقبولة" },
  pending: { tone: "warn", text: "تنتظر" },
  rejected: { tone: "danger", text: "مرفوضة" },
};

const CATEGORY_LABEL: Record<VehicleCategory, string> = { economy: "اقتصادية", comfort: "مريحة" };

export function VehicleRegistrationSection({ driverId }: { driverId: string }) {
  const load = useLoader(
    () => Promise.all([listDriverVehicles(driverId), getDriverDocuments(driverId)]).then(([vehicles, docs]) => ({ vehicles, docs: docs.documents })),
    [driverId],
  );
  return (
    <ProfileSection
      title="تسجيل المركبة"
      icon="directions_car"
      hint="صورُ السيارة ووثائقُها بجانب النموذج. «حفظ» يسجّل ولا يعتمد، و«حفظ واعتماد» يعتمد المركبةَ (والكابتنَ إن اكتملت وثائقُه)."
      load={load}
    >
      {(data, reload) => <Registration driverId={driverId} vehicles={data.vehicles} documents={data.docs} onSaved={reload} />}
    </ProfileSection>
  );
}

function Registration({
  driverId,
  vehicles,
  documents,
  onSaved,
}: {
  driverId: string;
  vehicles: Vehicle[];
  documents: DriverDocument[];
  onSaved: () => void;
}) {
  const allowed = useHolds(USERS_MANAGE);
  const vehicle = vehicles[0] ?? null;
  const media = useMediaCache();
  const [viewing, setViewing] = useState<number | null>(null);
  const [catalog, setCatalog] = useState<CatalogMake[]>([]);
  const [make, setMake] = useState(vehicle?.make ?? "");
  const [model, setModel] = useState(vehicle?.model ?? "");
  const [year, setYear] = useState(vehicle ? String(vehicle.year) : "");
  const [color, setColor] = useState(vehicle?.color ?? "");
  const [plate, setPlate] = useState(vehicle?.plate_number ?? "");
  const [category, setCategory] = useState<VehicleCategory | "">(vehicle?.category_confirmed_at ? vehicle.category : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VehicleRegistrationResult | null>(null);
  const [unclear, setUnclear] = useState<DocumentType[]>([]);
  const [sentClear, setSentClear] = useState<string | null>(null);

  useEffect(() => {
    void signupVehicleCatalog().then(setCatalog).catch(() => undefined);
  }, []);

  const shown = useMemo(
    () =>
      VEHICLE_DOCS.flatMap(({ type, label }) => {
        const document = documents.find((row) => row.doc_type === type);
        return document ? [{ document, label }] : [];
      }),
    [documents],
  );
  const items = useMemo<MediaItem[]>(
    () => shown.map(({ document, label }) => ({ key: document.id, label, load: () => driverDocumentBlob(driverId, document.id), save: () => driverDocumentDownload(driverId, document.id), viewed: () => void markDocumentViewed(driverId, document.id) })),
    [shown, driverId],
  );
  const absent = VEHICLE_DOCS.filter(({ type }) => !documents.some((row) => row.doc_type === type));

  const chosen = catalog.find((row) => [row.name_ar, row.name_en].some((name) => name && name.trim().toLowerCase() === make.trim().toLowerCase()));
  const yearNumber = Number(year);
  const valid =
    make.trim() && model.trim() && color.trim() && plate.trim().length >= 2 &&
    Number.isInteger(yearNumber) && yearNumber >= 1990 && yearNumber <= new Date().getFullYear() + 1;

  const save = async (approve: boolean) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const answer = await registerDriverVehicle(driverId, {
        vehicle_id: vehicle?.id ?? null,
        make: make.trim(),
        model: model.trim(),
        year: yearNumber,
        color: color.trim(),
        plate_number: plate.trim(),
        category: category || null,
        approve,
      });
      setResult(answer);
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  const askClear = async () => {
    setBusy(true);
    setError(null);
    try {
      await requestClearDocuments(driverId, unclear);
      setSentClear(`أُرسل الطلبُ: ${unclear.map((type) => VEHICLE_DOCS.find((row) => row.type === type)?.label ?? type).join("، ")}`);
      setUnclear([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر الإرسال");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ad-vreg">
      <div className="ad-vreg-media">
        {shown.length === 0 ? (
          <p className="ad-mini-empty">لم يرفع الكابتنُ صورَ سيّارته ولا رخصتَها بعد.</p>
        ) : (
          <div className="ad-vreg-thumbs">
            {shown.map(({ document, label }, index) => (
              <figure key={document.id} className="ad-vreg-thumb">
                <MediaThumb cache={media} item={items[index]} onOpen={() => setViewing(index)} />
                <figcaption>
                  {label} <Badge tone={STATUS_BADGE[document.review_status]?.tone ?? "warn"}>{STATUS_BADGE[document.review_status]?.text ?? document.review_status}</Badge>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        {absent.length > 0 ? <p className="ad-box-hint">لم يُرفع: {absent.map((row) => row.label).join("، ")}</p> : null}
        {allowed ? (
          <details className="ad-vreg-clear">
            <summary>اطلب صورةً أوضح أو ناقصة</summary>
            <div className="ad-vreg-clear-list">
              {VEHICLE_DOCS.map(({ type, label }) => (
                <label key={type}>
                  <input
                    type="checkbox"
                    checked={unclear.includes(type)}
                    onChange={(event) =>
                      setUnclear((current) => (event.target.checked ? [...current, type] : current.filter((item) => item !== type)))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <Button size="sm" variant="secondary" disabled={busy || unclear.length === 0} onClick={() => void askClear()}>
              أرسل الطلب للكابتن
            </Button>
            {sentClear ? <p className="ad-qn-done">{sentClear}</p> : null}
          </details>
        ) : null}
      </div>

      <div className="ad-vreg-form">
        {vehicle ? null : <p className="ad-box-hint">لا مركبةَ مسجَّلةٌ لهذا الكابتن — «حفظ» ينشئها.</p>}
        <div className="ad-veh-edit-grid">
          <Field label="الصنع" value={make} list={`vr-mk-${driverId}`} maxLength={60} onChange={(event) => setMake(event.target.value)} />
          <datalist id={`vr-mk-${driverId}`}>
            {catalog.map((row) => (
              <option key={row.id} value={row.name_en ?? row.name_ar}>
                {row.name_ar}
              </option>
            ))}
          </datalist>
          <Field label="الطراز" value={model} list={`vr-md-${driverId}`} maxLength={60} onChange={(event) => setModel(event.target.value)} />
          <datalist id={`vr-md-${driverId}`}>
            {(chosen?.models ?? []).map((row) => (
              <option key={row.id} value={row.name_en ?? row.name_ar}>
                {row.name_ar}
              </option>
            ))}
          </datalist>
          <Field label="سنة الصنع" value={year} inputMode="numeric" dir="ltr" maxLength={4} onChange={(event) => setYear(event.target.value.replace(/[^0-9]/g, ""))} />
          <Field label="اللون" value={color} maxLength={40} onChange={(event) => setColor(event.target.value)} />
          <Field label="رقم اللوحة" value={plate} dir="ltr" maxLength={32} onChange={(event) => setPlate(event.target.value)} />
          <Select label="الفئة" value={category} onChange={(event) => setCategory(event.target.value as VehicleCategory | "")}>
            <option value="">{vehicle ? `بلا تغيير (${CATEGORY_LABEL[vehicle.category]}${vehicle.category_confirmed_at ? "" : " — مؤقّتة"})` : "بلا تحديد (اقتصادية مؤقّتة)"}</option>
            {(Object.keys(CATEGORY_LABEL) as VehicleCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABEL[key]}
              </option>
            ))}
          </Select>
        </div>
        <ErrorNote message={error} />
        {result ? (
          <p className="ad-qn-done" role="status">
            {result.created ? "سُجّلت المركبة." : "حُفظت المركبة."}
            {result.approved_documents.length > 0 ? ` قُبلت ${digits(String(result.approved_documents.length))} من وثائقها.` : ""}
            {result.driver_approved ? " واعتُمد الكابتن." : ""}
            {result.remaining.length > 0 ? ` لم يُعتمد الكابتن — ينقصه: ${result.remaining.join("، ")}.` : ""}
          </p>
        ) : null}
        {allowed ? (
          <div className="ad-modal-actions">
            <Button size="sm" variant="secondary" disabled={busy || !valid} onClick={() => void save(false)}>
              حفظ
            </Button>
            <Button size="sm" disabled={busy || !valid || !category} onClick={() => void save(true)}>
              حفظ واعتماد
            </Button>
          </div>
        ) : null}
        {allowed && !category ? <p className="ad-box-hint">«حفظ واعتماد» يحتاج اختيارَ الفئة.</p> : null}
      </div>

      {viewing !== null ? (
        <MediaViewer cache={media} items={items} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      ) : null}
    </div>
  );
}
