/** **الاعتمادُ الآليُّ للوثائق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٣٦) — مفتاحٌ للدولة ومفتاحٌ لكلِّ نوع، وما اعتُمد آليّاً، وإلغاؤه.
 *  **مطفأٌ بالافتراض**، والشكُّ يُبقي الوثيقةَ للمراجعة بسببه. **ومطابقةُ الاسم لا تُقاس** — ويُقال ذلك هنا. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getDocumentAuto, revokeDocumentAuto, setDocumentAuto } from "@/api/endpoints";
import type { CountryCode, DocumentAutoRules, DocumentType } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Field";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { moment } from "@/lib/format";
import { DOC_LABEL } from "@/screens/Drivers";

export function DocumentAutoCard({ country }: { country: CountryCode }) {
  const [data, setData] = useState<DocumentAutoRules | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (caught: unknown, fallback: string) => setError(caught instanceof ApiError ? caught.message : fallback);
  const load = useCallback(async () => {
    try {
      setData(await getDocumentAuto(country));
    } catch (caught) {
      fail(caught, "تعذّر الاتصال بالخادم");
    }
  }, [country]);
  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(docType: string, enabled: boolean) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setData(await setDocumentAuto({ country_code: country, doc_type: docType, enabled }));
      setDone(enabled ? "شُغّل الاعتمادُ الآليّ" : "أُطفئ الاعتمادُ الآليّ");
    } catch (caught) {
      fail(caught, "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(documentId: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await revokeDocumentAuto(documentId, "إلغاءٌ من اللوحة");
      setDone("أُلغي الاعتمادُ الآليّ — عادت الوثيقةُ للمراجعة");
      await load();
    } catch (caught) {
      fail(caught, "تعذّر الإلغاء");
    } finally {
      setBusy(false);
    }
  }

  const on = (key: string) => Boolean(data?.rules[key]);
  const docs = (data?.doc_types ?? []).filter((d) => d !== "vehicle_photo");

  return (
    <section className="card mt-16 flex flex-col gap-10 p-16" aria-labelledby="doc-auto-title" data-testid="doc-auto">
      <h2 id="doc-auto-title" className="text-15 font-bold text-ink">
        الاعتماد الآليّ للوثائق
      </h2>
      <p className="text-12 text-muted">
        تُقبل الوثيقةُ آليّاً إن كانت مقروءةً (صورةٌ ضلعُها 480 بكسل فأكثر أو PDF سليم) وغيرَ منتهية وحقولُها المطلوبة مكتوبة؛ وما فيه شكٌّ يبقى
        للمراجعة. ومطابقةُ الاسم لا تُفحص آليّاً. وحين تُقبل كلُّ المطلوبة يُعتمد الكابتنُ وتصله هديّةُ الحملة. وكلُّ اعتمادٍ آليٍّ يُلغى من هنا.
      </p>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {data ? (
        <>
          <Switch label="الاعتماد الآليّ في هذه الدولة" checked={on("*")} disabled={busy} onChange={(next) => void toggle("*", next)} />
          <div className="grid gap-8 md:grid-cols-3">
            {docs.map((doc: DocumentType) => (
              <Switch key={doc} label={DOC_LABEL[doc]} checked={on(doc)} disabled={busy || !on("*")}
                onChange={(next) => void toggle(doc, next)} />
            ))}
          </div>
          <h3 className="mt-8 text-13 font-bold text-ink">ما اعتُمد آليّاً</h3>
          <ul className="space-y-6 text-12">
            {data.recent.map((row) => (
              <li key={row.document_id} className="flex flex-wrap items-center gap-8">
                <span>
                  {row.driver_name ?? row.driver_id.slice(0, 8)} · {DOC_LABEL[row.doc_type]} · {moment(row.auto_reviewed_at)}
                </span>
                {row.review_status === "approved" ? (
                  <Button size="sm" variant="secondary" loading={busy} onClick={() => void revoke(row.document_id)}>
                    إلغاء الاعتماد الآليّ
                  </Button>
                ) : null}
              </li>
            ))}
            {data.recent.length === 0 ? <li className="text-muted">لا شيء بعد.</li> : null}
          </ul>
        </>
      ) : null}
    </section>
  );
}
