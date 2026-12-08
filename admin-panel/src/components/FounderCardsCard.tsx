/** **«بطاقات المؤسس»** في ملفِّ الكابتن (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع/د، SPEC §١٤٩).
 *
 * **الرسّامُ نفسُه بايتاً** (`lib/founder-art.ts` — نسخةُ تطبيق الكبتن، `check:storefront-card`) بالبيانات نفسِها والصورةِ المعتمدةِ نفسِها،
 * **فما يُنزَّل هنا مطابقٌ لما يحفظه الكابتن**، بلا علامةٍ مائيّة. **بصلاحيّة `founders.export`**، **وكلُّ تنزيلٍ يُقيَّد قبل أن يُعطى**.
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { founderCardPhoto, getFounderCard, ownerSignatureBlob, recordFounderExport } from "@/api/endpoints";
import type { FounderCard } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { drawTemplate, fileName, loadImageBlob, renderTemplate, TEMPLATES, type FounderArt, type TemplateKey } from "@/lib/founder-art";
import { FOUNDERS_EXPORT, useMyPermissions } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function FounderCardsCard({ driverId }: { driverId: string }) {
  const held = useMyPermissions();
  const { user } = useSession();
  const allowed = Boolean(user?.roles?.includes("owner")) || held?.has(FOUNDERS_EXPORT) === true;
  const [card, setCard] = useState<FounderCard | null>(null);
  const [art, setArt] = useState<FounderArt | null>(null);
  const [preview, setPreview] = useState<{ key: TemplateKey; url: string } | null>(null);
  const [busy, setBusy] = useState<TemplateKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    void (async () => {
      const data = await getFounderCard(driverId);
      if (!alive) return;
      setCard(data);
      if (!data.founder || data.number === null || data.founded_at === null) return;
      const [photo, signature] = await Promise.all([
        data.has_photo ? founderCardPhoto(driverId).then(loadImageBlob) : Promise.resolve(null),
        data.has_signature ? ownerSignatureBlob().then(loadImageBlob) : Promise.resolve(null),
      ]);
      if (!alive) return;
      setArt({
        name: data.name,
        number: data.number,
        country: data.country_code,
        foundedAt: data.founded_at,
        photo,
        signature,
        code: data.certificate_code,
      });
    })().catch((caught) => alive && setError(caught instanceof ApiError ? caught.message : "تعذّرت قراءة بطاقات المؤسس"));
    return () => {
      alive = false;
    };
  }, [driverId, allowed]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  if (!allowed || card === null) return error ? <ErrorNote message={error} /> : null;
  if (!card.founder) return null;

  const show = async (key: TemplateKey) => {
    if (!art) return;
    const canvas = await drawTemplate(art, key);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (blob) setPreview({ key, url: URL.createObjectURL(blob) });
  };

  const download = async (key: TemplateKey) => {
    if (!art) return;
    setBusy(key);
    setError(null);
    try {
      const meta = TEMPLATES.find((item) => item.key === key)!;
      const blob = await renderTemplate(art, key);
      await recordFounderExport(driverId, key);
      save(blob, fileName(key, art.number, meta.ext));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر التنزيل");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="ad-gift" data-testid="founder-cards">
      <h3 className="ad-gift-title">بطاقات المؤسس — #{digits(String(card.number ?? ""))}</h3>
      <p className="ad-gift-note">
        الملفّاتُ نفسُها التي يحفظها الكابتن، بلا علامة. وكلُّ تنزيلٍ يُكتب في سجلّ التدقيق باسمك.
        {card.has_signature ? "" : " (التوقيعُ خربشةٌ حتى يُرفع «توقيع المالك» من الإعدادات)"}
      </p>
      <ErrorNote message={error} />
      <ul className="flex flex-col gap-8">
        {TEMPLATES.map((item) => (
          <li key={item.key} className="flex flex-wrap items-center justify-between gap-8">
            <span className="min-w-0">{item.label}</span>
            <span className="flex flex-wrap gap-8">
              <Button variant="secondary" disabled={!art} onClick={() => void show(item.key)}>
                معاينة
              </Button>
              <Button disabled={!art || busy !== null} loading={busy === item.key} onClick={() => void download(item.key)}>
                تنزيل
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {preview ? (
        <figure className="mt-12">
          <img src={preview.url} alt={TEMPLATES.find((item) => item.key === preview.key)?.label ?? ""} className="w-full rounded-12 border border-line" />
        </figure>
      ) : null}
    </section>
  );
}
