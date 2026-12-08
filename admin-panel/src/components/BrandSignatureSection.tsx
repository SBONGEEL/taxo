/** **العلامة ← «توقيع المالك»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع/أ/٤، SPEC §١٤٩).
 *
 * صورةُ PNG بخلفيّةٍ شفّافة تُرسم على كلِّ قوالب «كابتن مؤسِّس» فوق «مالك TAXO» — **وحتى تُرفع: خربشةٌ لا تُقرأ، ولا اسمَ مطبوعاً**.
 * الرفعُ للمالك وحدَه (والخادمُ يحرسه، ويرفض ما ليس PNG شفّافاً)، والمعاينةُ لكلِّ من يقرأ الإعدادات.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/api/client";
import { getOwnerSignatureMeta, ownerSignatureBlob, uploadOwnerSignature } from "@/api/endpoints";
import type { OwnerSignature } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { useSession } from "@/lib/session";

export function BrandSignatureSection() {
  const { user } = useSession();
  const owner = Boolean(user?.roles?.includes("owner"));
  const [meta, setMeta] = useState<OwnerSignature | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const next = await getOwnerSignatureMeta();
      setMeta(next);
      const blob = next.has_signature ? await ownerSignatureBlob() : null;
      setUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return blob ? URL.createObjectURL(blob) : null;
      });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّرت قراءة التوقيع");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await uploadOwnerSignature(file);
      setDone("حُفظ التوقيع — يظهر على كلِّ قوالب «كابتن مؤسِّس» من الآن");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر رفع التوقيع");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-16 border border-line bg-surface p-18" data-testid="brand-signature">
      <h2 className="mb-4 text-14 font-bold text-ink">العلامة — توقيع المالك</h2>
      <p className="mb-12 text-11 leading-snug text-muted">
        يُرسم على بطاقات «كابتن مؤسِّس» وشهادته وملصقه فوق «مالك TAXO». <b className="text-ink">PNG بخلفيّةٍ شفّافة</b> حتى 2 ميغابايت.
        وحتى يُرفع تُرسم خربشةٌ لا تُقرأ — ولا يُطبع اسمٌ أبداً.
      </p>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="flex flex-wrap items-center gap-12">
        <div className="flex h-82 w-full max-w-sm items-center justify-center rounded-12 border border-line bg-bg">
          {url ? (
            <img src={url} alt="توقيع المالك" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-12.5 text-muted">{meta === null ? "…" : "لا توقيعَ مرفوعاً — تُرسم الخربشة"}</span>
          )}
        </div>
        {owner ? (
          <>
            <input
              ref={input}
              type="file"
              accept="image/png"
              className="sr-only"
              onChange={(event) => {
                void pick(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <Button loading={busy} onClick={() => input.current?.click()}>
              {meta?.has_signature ? "استبدل التوقيع" : "ارفع التوقيع"}
            </Button>
          </>
        ) : (
          <p className="text-12.5 text-muted">الرفعُ للمالك وحدَه.</p>
        )}
      </div>
    </section>
  );
}
