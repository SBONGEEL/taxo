/** **«بطاقات المؤسس»** في ملفِّ الكابتن (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع/د، SPEC §١٤٩؛ **وأُعيد تصميمُه بالأمر الخامسَ عشر ٢٠٢٦-١٢-٠٩**).
 *
 * **الرسّامُ نفسُه بايتاً** (`lib/founder-art.ts` — نسخةُ تطبيق الكبتن، `check:storefront-card`) بالبيانات نفسِها والصورةِ المعتمدة،
 * **فما يُنزَّل هنا مطابقٌ لما يحفظه الكابتن**، بلا علامةٍ مائيّة. **بصلاحيّة `founders.export`**، **وكلُّ ملفٍّ يُنزَّل قيدٌ في التدقيق**
 * (من، وأيُّ كابتن، وأيُّ قالب) — و«تنزيل الكل» قيدٌ لكلِّ قالبٍ فيه.
 *
 * **الشكلُ (الأمرُ الخامسَ عشر/٢)**: أربعةُ مصغّراتٍ حقيقيّة (٢ في السطر على الهاتف، ٤ على الحاسوب) ⇐ ورقةُ معاينةٍ بالصورة كبيرة،
 * ومنتقي الصيغة حيث ينطبق وحدَه، **وزرٌّ برتقاليٌّ واحد «تنزيل»** ومعه «مشاركة»؛ و«تنزيل الكل» زرٌّ واحدٌ أعلى القسم (ZIP).
 * **والحفظُ (الأمرُ الخامسَ عشر/١)** من `lib/media-save.ts`: أصليٌّ في تطبيق المشرف، وتنزيلٌ حقيقيٌّ في المتصفّح، **وخطأٌ عربيٌّ لا صمت**.
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { founderCardPhoto, getFounderCard, ownerSignatureBlob, recordFounderExport } from "@/api/endpoints";
import type { FounderCard } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { drawTemplate, fileName, loadImageBlob, renderTemplate, TEMPLATES, type FounderArt, type TemplateKey } from "@/lib/founder-art";
import { openSaved, saveFile, shareFile, type Saved } from "@/lib/media-save";
import { FOUNDERS_EXPORT, useMyPermissions } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";
import { zipFiles } from "@/lib/zip";
import { Icon } from "@/taxo2";

type Tile = { id: string; name: string; thumb: TemplateKey; variants: { key: TemplateKey; label: string }[] };

/** **الأربعةُ وصيغُها** — كلُّ قالبٍ من الثمانية في مصغّرٍ واحد، فلا يضيع ملفٌّ كان يُنزَّل. */
const TILES: Tile[] = [
  { id: "card", name: "البطاقة", thumb: "card_story", variants: [{ key: "card_story", label: "الحالة" }, { key: "profile_card", label: "الملفّ" }] },
  { id: "post", name: "بطاقة المنشور", thumb: "card_post", variants: [{ key: "card_post", label: "PNG" }] },
  { id: "certificate", name: "الشهادة", thumb: "certificate_png", variants: [{ key: "certificate_pdf", label: "PDF" }, { key: "certificate_png", label: "PNG" }] },
  {
    id: "sticker",
    name: "ملصق السيارة",
    thumb: "sticker_png",
    variants: [
      { key: "sticker_large_pdf", label: "50×17" },
      { key: "sticker_small_pdf", label: "30×10" },
      { key: "sticker_png", label: "PNG" },
    ],
  },
];

async function pictureOf(art: FounderArt, key: TemplateKey, width: number): Promise<string> {
  const source = await drawTemplate(art, key);
  const scale = Math.min(1, width / source.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/** رسالةُ الخطأ للمشرف: عربيّةٌ دائماً — رسالةُ الخادم أو الملحق إن كانت عربيّة، وإلا البديل. */
function failMessage(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) return caught.message;
  if (caught instanceof Error && /[؀-ۿ]/.test(caught.message)) return caught.message;
  return fallback;
}

export function FounderCardsCard({ driverId }: { driverId: string }) {
  const held = useMyPermissions();
  const { user } = useSession();
  const allowed = Boolean(user?.roles?.includes("owner")) || held?.has(FOUNDERS_EXPORT) === true;
  const [card, setCard] = useState<FounderCard | null>(null);
  const [art, setArt] = useState<FounderArt | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Tile | null>(null);
  const [variant, setVariant] = useState<TemplateKey | null>(null);
  const [big, setBig] = useState<string | null>(null);
  const [busy, setBusy] = useState<"one" | "share" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);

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
      const loaded: FounderArt = {
        name: data.name,
        number: data.number,
        country: data.country_code,
        foundedAt: data.founded_at,
        photo,
        signature,
        code: data.certificate_code,
      };
      setArt(loaded);
      // المصغّراتُ واحداً واحداً — رسمُ أربع لوحاتٍ كاملةٍ معاً يثقل على هاتف المشرف
      for (const tile of TILES) {
        const url = await pictureOf(loaded, tile.thumb, 360);
        if (!alive) return;
        setThumbs((now) => ({ ...now, [tile.id]: url }));
      }
    })().catch((caught) => alive && setError(failMessage(caught, "تعذّرت قراءة بطاقات المؤسس")));
    return () => {
      alive = false;
    };
  }, [driverId, allowed]);

  // المعاينةُ الكبيرة للصيغة المختارة
  useEffect(() => {
    if (!art || !variant) return;
    let alive = true;
    setBig(null);
    void pictureOf(art, variant, 1080).then((url) => alive && setBig(url));
    return () => {
      alive = false;
    };
  }, [art, variant]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), 8000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  if (!allowed || card === null) return error ? <ErrorNote message={error} /> : null;
  if (!card.founder) return null;
  const number = card.number ?? 0;

  const fileOf = async (key: TemplateKey) => {
    const meta = TEMPLATES.find((item) => item.key === key)!;
    const blob = await renderTemplate(art!, key);
    return { blob: blob.type ? blob : new Blob([blob], { type: meta.mime }), name: fileName(key, number, meta.ext) };
  };

  const download = async () => {
    if (!art || !variant) return;
    setBusy("one");
    setError(null);
    try {
      const file = await fileOf(variant);
      await recordFounderExport(driverId, variant);
      setSaved(await saveFile(file.blob, file.name));
    } catch (caught) {
      setError(failMessage(caught, "تعذّر التنزيل — أعِد المحاولة"));
    } finally {
      setBusy(null);
    }
  };

  const share = async (from?: Saved) => {
    if (!art || (!variant && !from)) return;
    setBusy("share");
    setError(null);
    try {
      if (from) {
        await shareFile(from.blob, from.fileName);
      } else {
        const file = await fileOf(variant!);
        await recordFounderExport(driverId, variant!);
        await shareFile(file.blob, file.name);
      }
    } catch (caught) {
      if ((caught as { name?: string })?.name !== "AbortError") setError(failMessage(caught, "تعذّرت المشاركة"));
    } finally {
      setBusy(null);
    }
  };

  const downloadAll = async () => {
    if (!art) return;
    setBusy("all");
    setError(null);
    try {
      const files = [];
      for (const item of TEMPLATES) files.push(await fileOf(item.key));
      const zip = await zipFiles(files.map((file) => ({ name: file.name, blob: file.blob })));
      for (const item of TEMPLATES) await recordFounderExport(driverId, item.key);
      setSaved(await saveFile(zip, `taxo-founder-${number}-all.zip`));
    } catch (caught) {
      setError(failMessage(caught, "تعذّر تنزيلُ الكل — أعِد المحاولة"));
    } finally {
      setBusy(null);
    }
  };

  const pick = (tile: Tile) => {
    setError(null);
    setOpen(tile);
    setVariant(tile.variants[0].key);
  };

  return (
    <section className="ad-fc" data-testid="founder-cards">
      <header className="ad-fc-head">
        <h3 className="ad-fc-title">
          بطاقات المؤسس <span className="ad-fc-num">#{digits(String(number))}</span>
        </h3>
        <Button variant="secondary" size="sm" disabled={!art || busy !== null} loading={busy === "all"} onClick={() => void downloadAll()}>
          <Icon name="download" /> تنزيل الكل
        </Button>
      </header>
      <p className="ad-fc-note">
        الملفّاتُ نفسُها التي يحفظها الكابتن، وكلُّ تنزيلٍ يُكتب في سجلّ التدقيق باسمك.
        {card.has_signature ? "" : " التوقيعُ خربشةٌ حتى يُرفع «توقيع المالك» من الإعدادات."}
      </p>
      {open ? null : <ErrorNote message={error} />}
      <div className="ad-fc-grid">
        {TILES.map((tile) => (
          <button key={tile.id} type="button" className="ad-fc-tile" disabled={!art} onClick={() => pick(tile)} data-testid={`founder-tile-${tile.id}`}>
            <span className="ad-fc-thumb">{thumbs[tile.id] ? <img src={thumbs[tile.id]} alt="" /> : <span className="ad-fc-wait" />}</span>
            <span className="ad-fc-name">{tile.name}</span>
          </button>
        ))}
      </div>

      {open && variant ? (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <div className="ad-fc-sheet">
            <div className="ad-fc-big">{big ? <img src={big} alt={open.name} /> : <span className="ad-fc-wait" />}</div>
            {open.variants.length > 1 ? (
              <Segmented label="الصيغة" value={variant} options={open.variants} onPick={(key) => setVariant(key)} />
            ) : null}
            <ErrorNote message={error} />
            <div className="ad-fc-actions">
              <Button disabled={busy !== null} loading={busy === "one"} onClick={() => void download()}>
                <Icon name="download" /> تنزيل
              </Button>
              <Button variant="secondary" disabled={busy !== null} loading={busy === "share"} onClick={() => void share()}>
                <Icon name="share" /> مشاركة
              </Button>
            </div>
          </div>
        </Sheet>
      ) : null}

      {saved ? (
        <div className="ad-fc-toast" role="status">
          <span className="ad-fc-toast-text">{saved.folder ? `تم الحفظ في ${saved.folder}` : "تم التنزيل"}</span>
          {saved.uri ? (
            <button type="button" onClick={() => void openSaved(saved).catch((caught) => setError(failMessage(caught, "تعذّر الفتح")))}>
              فتح
            </button>
          ) : null}
          <button type="button" onClick={() => void share(saved)}>
            مشاركة
          </button>
        </div>
      ) : null}
    </section>
  );
}
