/** **وثائقُ يرفعها المشرفُ عن الكابتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩، SPEC §١٢٦) — لحسابٍ أنشأه للتوّ أو لحسابٍ قائم.
 *  كلُّ وثيقةٍ تدخل المراجعةَ كغيرها (لا اعتمادَ ضمنيّ)، والرفعُ مدقَّقٌ في الخادم باسم المشرف. */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { uploadDriverDocumentAsAdmin } from "@/api/endpoints";
import type { DocumentType } from "@/api/types";
import { DocScanner } from "@/components/DocScanner";
import { ErrorNote } from "@/components/ui/Feedback";
import { DOC_LABEL } from "@/screens/Drivers";

const ORDER: DocumentType[] = [
  "driving_license",
  "national_id",
  "vehicle_registration",
  "profile_photo",
  "vehicle_front",
  "vehicle_back",
  "vehicle_side_right",
  "vehicle_side_left",
  "vehicle_interior",
  "vehicle_plate",
  "taxi_licence",
];

export function AdminDocumentUpload({ driverId, onUploaded }: { driverId: string; onUploaded?: () => void }) {
  const [done, setDone] = useState<Partial<Record<DocumentType, boolean>>>({});
  const [busy, setBusy] = useState<DocumentType | null>(null);
  const [error, setError] = useState<string | null>(null);
  // **الماسح** (البند ٢، ٠٨/١٢) — لأيِّ وثيقةٍ فُتح
  const [scanning, setScanning] = useState<DocumentType | null>(null);

  /** يعيد رسالةَ الخطأ أو `null` — فيعرضها الماسحُ في مكانه دون أن يُغلق */
  async function send(docType: DocumentType, file: File | undefined): Promise<string | null> {
    if (!file) return null;
    setBusy(docType);
    setError(null);
    try {
      await uploadDriverDocumentAsAdmin(driverId, docType, file);
      setDone((current) => ({ ...current, [docType]: true }));
      onUploaded?.();
      return null;
    } catch (caught) {
      const message = caught instanceof ApiError ? `${DOC_LABEL[docType]}: ${caught.message}` : "تعذّر الرفع";
      setError(message);
      return message;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ad-card">
      <h3 className="text-14 font-semibold">رفعُ وثائق عن الكابتن</h3>
      <p className="ad-tone-muted text-12">صورةٌ أو PDF لكلِّ وثيقة — وتدخل المراجعةَ كأيِّ وثيقةٍ يرفعها هو.</p>
      <ErrorNote message={error} />
      <ul className="mt-8 grid gap-6">
        {ORDER.map((docType) => (
          <li key={docType} className="flex items-center justify-between gap-8">
            <span className="text-13">
              {DOC_LABEL[docType]} {done[docType] ? <span className="ad-tone-success">· رُفعت</span> : null}
            </span>
            <span className="ad-doc-pick">
            {/* **«امسح» بالكاميرا الخلفيّة** (البند ٢، ٠٨/١٢): صورةٌ أو أكثر ⇐ زوايا تُسوّى وتحسين ⇐ JPEG أو PDF **إلى البابِ نفسِه** */}
            <button
              type="button"
              className="cursor-pointer rounded-8 border border-line px-8 py-4 text-12"
              disabled={busy !== null}
              onClick={() => setScanning(docType)}
            >
              امسح
            </button>
            <label className="cursor-pointer rounded-8 border border-line px-8 py-4 text-12">
              {busy === docType ? "يُرفع…" : done[docType] ? "استبدال" : "اختيار ملف"}
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                disabled={busy !== null}
                onChange={(event) => {
                  void send(docType, event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
            </span>
          </li>
        ))}
      </ul>
      {scanning ? (
        <DocScanner label={DOC_LABEL[scanning]} onSend={(file) => send(scanning, file)} onClose={() => setScanning(null)} />
      ) : null}
    </div>
  );
}
