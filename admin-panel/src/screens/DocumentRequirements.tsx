/** «متطلّبات الوثائق» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥) — كلُّ وثيقةٍ **مطلوبةٌ أو اختياريّة** لكلِّ دولةٍ (مبدّلُ الدولة)
 *  ولكلِّ فئة مركبة. «الافتراض» يعيدها كما كانت. **والأخصُّ يغلب**: عمودُ الفئة فوق «كلّ الفئات».
 *  **ولا يسري بأثرٍ رجعيّ**: يُقرأ عند الاعتماد وفي «ما ينقص»، ولا يُسقط اعتماداً قائماً. وكلُّ تغييرٍ مدقَّق. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getDocumentRequirements, setDocumentRequirement } from "@/api/endpoints";
import type { DocumentRequirements, DocumentType } from "@/api/types";
import { DocumentAutoCard } from "@/components/DocumentAutoCard";
import { Shell } from "@/components/Shell";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { DOC_LABEL } from "@/screens/Drivers";

type Choice = "default" | "required" | "optional";

export function DocumentRequirementsScreen() {
  const { country } = useCountry();
  const [data, setData] = useState<DocumentRequirements | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getDocumentRequirements(country));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الاتصال بالخادم");
    }
  }, [country]);
  useEffect(() => {
    void load();
  }, [load]);

  const modeOf = (category: string, doc: DocumentType): Choice =>
    data?.rows.find((r) => r.category === category && r.doc_type === doc)?.mode ?? "default";

  async function choose(category: string, doc: DocumentType, mode: Choice) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setData(await setDocumentRequirement({ country_code: country, category, doc_type: doc, mode }));
      setDone(`«${DOC_LABEL[doc]}» — ${mode === "default" ? "عادت إلى الافتراض" : mode === "required" ? "مطلوبة" : "اختياريّة"}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  const columns = [{ key: "*", name: "كلّ الفئات" }, ...(data?.categories ?? [])];
  const docs = (data?.doc_types ?? []).filter((d) => d !== "vehicle_photo");
  const defaultText = (doc: DocumentType) =>
    data?.defaults.includes(doc) ? (doc === "profile_photo" ? "مطلوبة (عدا الكابتنات)" : "مطلوبة") : "اختياريّة";
  const picker = (c: { key: string; name: string }, doc: DocumentType) => (
    <select
      aria-label={`${DOC_LABEL[doc]} — ${c.name}`}
      className="rounded-8 border border-line bg-bg px-6 py-4"
      value={modeOf(c.key, doc)}
      disabled={busy}
      onChange={(event) => void choose(c.key, doc, event.target.value as Choice)}
    >
      <option value="default">{c.key === "*" ? "الافتراض" : "كما في «كلّ الفئات»"}</option>
      <option value="required">مطلوبة</option>
      <option value="optional">اختياريّة</option>
    </select>
  );

  return (
    <Shell
      title="متطلّبات الوثائق"
      subtitle="ما يُطلب من الكابتن قبل اعتماده في هذه الدولة — لكلِّ فئة مركبة. والتغييرُ يسري على من يُعتمد بعده"
    >
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {/* **على الهاتف بطاقاتٌ لا جدولٌ يُمرَّر أفقيّاً** (أمرُ المالك ١٨ مع ١٧/أ٢ — «تُرقّى لا تُكرَّر»): وثيقةٌ في كلِّ بطاقة، وتحتها
          مبدّلٌ لكلِّ فئة بعرض السطر. والخادمُ يفرض المطلوبَ نفسَه في «ما ينقص» وفي الاعتماد (`services/document_requirements.apply`) */}
      <div className="ad-req-cards">
        {docs.map((doc) => (
          <section key={doc} className="ad-card flex flex-col gap-8 p-12">
            <div className="flex flex-wrap items-baseline justify-between gap-6">
              <h3 className="text-14 font-bold text-ink">{DOC_LABEL[doc]}</h3>
              <span className="ad-tone-muted text-12">الافتراض: {defaultText(doc)}</span>
            </div>
            {columns.map((c) => (
              <label key={c.key} className="flex items-center justify-between gap-8 text-13">
                <span className="min-w-0 text-ink">{c.name}</span>
                {picker(c, doc)}
              </label>
            ))}
          </section>
        ))}
      </div>
      <div className="ad-card ad-req-table overflow-x-auto">
        <table className="w-full text-13">
          <thead>
            <tr>
              <th className="px-10 py-8 text-start">الوثيقة</th>
              <th className="px-10 py-8 text-start">الافتراض</th>
              {columns.map((c) => (
                <th key={c.key} className="px-10 py-8 text-start">
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr key={doc} className="border-t">
                <td className="px-10 py-6 font-semibold">{DOC_LABEL[doc]}</td>
                <td className="ad-tone-muted px-10 py-6">{defaultText(doc)}</td>
                {columns.map((c) => (
                  <td key={c.key} className="px-10 py-6">
                    {picker(c, doc)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DocumentAutoCard country={country} />
    </Shell>
  );
}
