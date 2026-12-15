/** **«كابتن مؤسِّس»** — بطاقتي وشهادتي وملصقي وجدارُ المؤسّسين (SPEC §١٤٤ و§١٤٩؛ الشكلُ من أمر المالك ٢٠٢٦-١٢-٠٩ الحادي عشر §٢).
 *
 * **الصفحةُ معاينةٌ كبيرةٌ واحدةٌ تُسحب** (البطاقة · الشهادة · الملصق) **وتحتها زرّان بعرض الشاشة**: «حفظ» برتقاليّ و«مشاركة» محدَّد —
 * لا صفوفَ مكرّرة. ومفتاحُ «جدار المؤسّسين» صفٌّ صغيرٌ واحدٌ في الأسفل.
 *
 * **والحفظ** (`lib/media-save.ts`): البطاقةُ صورةٌ إلى المعرض؛ والشهادةُ **PDF إلى التنزيلات** وصورتُها إلى المعرض؛ والملصقُ PDF المطبعة
 * (50×17 سم بهامش القصّ) إلى التنزيلات وصورتُه إلى المعرض. **والمشاركةُ** صورةُ الشريحة نفسُها بورقة النظام ومعها رابطُ التحميل.
 * **والقوالبُ من `lib/founder-art.ts`** — نسختُه في اللوحة بايتاً، فما يحفظه الكابتنُ هو ما تنزّله اللوحة.
 * **وغيرُ المؤسِّس يرى** عدّادَ المقاعد الباقية — ولا شارةَ تُخترع له.
 */
import { useEffect, useRef, useState } from "react";

import { getFounderSeats, getFounderSignature, getFounderWall, getMyFounder, getMyLivePhoto, setMyFounderWall } from "@/api/endpoints";
import type { FounderSeats, FounderWallRow, MyFounder } from "@/api/types";
import { useGoBack } from "@/lib/back";
import { useDriver } from "@/lib/driver";
import { drawTemplate, fileName, loadImageBlob, renderTemplate, TEMPLATES, type FounderArt, type TemplateKey } from "@/lib/founder-art";
import { tr } from "@/lib/i18n";
import { saveFile, shareFile } from "@/lib/media-save";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";
import { LoadFailed } from "@/components/ui/LoadFailed";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css";

const DOWNLOAD_URL = "https://taxo.tajora.ly/download";

/** **الشرائحُ الثلاث** — ما يُرى، وما يُحفظ (بترتيبه)، وما يُشارك */
const SLIDES: { id: string; title: string; preview: TemplateKey; save: TemplateKey[]; share: TemplateKey }[] = [
  { id: "card", title: "البطاقة", preview: "profile_card", save: ["profile_card"], share: "profile_card" },
  { id: "certificate", title: "الشهادة", preview: "certificate_png", save: ["certificate_pdf", "certificate_png"], share: "certificate_png" },
  { id: "sticker", title: "ملصق السيارة", preview: "sticker_png", save: ["sticker_large_pdf", "sticker_png"], share: "sticker_png" },
];

/** **معاينةٌ بعرضٍ معقول** — الشهادةُ ٢٤٨٠ نقطةً تُصغَّر للعرض وحدَه؛ الملفُّ المحفوظُ بدقّته كاملة */
function previewOf(canvas: HTMLCanvasElement): string {
  const width = Math.min(1200, canvas.width);
  if (width === canvas.width) return canvas.toDataURL("image/png");
  const small = document.createElement("canvas");
  small.width = width;
  small.height = Math.round((canvas.height * width) / canvas.width);
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL("image/png");
}

/** **جدارُ المؤسّسين** (§١٤٤/١١) — من اختار وحدَه: أوّلُ كلمتين من الاسم والمدينةُ والرقم */
function FounderWall({ rows }: { rows: FounderWallRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="t2-fd-wall" aria-label={tr("جدار المؤسّسين")}>
      <h2>{tr("جدار المؤسّسين")}</h2>
      <ul>
        {rows.map((row) => (
          <li key={row.number}>
            <span className="t2-fd-wall-n">#{digits(String(row.number))}</span>
            <span className="t2-fd-wall-name">{row.name}</span>
            {row.city ? <span className="t2-fd-wall-city">{row.city}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** **X الشعار** — قضيبٌ بلاتينيٌّ وقضيبٌ برتقاليّ (شارةُ الملف) */
export function FounderMark() {
  return (
    <span className="t2-fd-x" aria-hidden="true">
      <i />
      <i />
    </span>
  );
}

/** **«باقي X مقعد مؤسس»** — من الإعداد وحدَه؛ ولا يُرسم بلا حدٍّ مضبوط أو بعد إغلاق البرنامج */
export function FounderSeatsLine({ seats }: { seats: FounderSeats | null }) {
  if (!seats || !seats.open || seats.remaining === null) return null;
  return (
    <p className="t2-fd-seats" data-testid="founder-seats">
      <Icon name="workspace_premium" fill />
      <span>{tr("باقي {0} مقعد مؤسِّس", { 0: digits(String(seats.remaining)) })}</span>
    </p>
  );
}

/** **سهمُ الرجوع** (أمرُ المالك السابعَ عشر/أ٤): كانت الشاشةُ بلا رجوعٍ في أعلاها إلا زرَّ النظام — قاسه `check:native`. */
function FounderBack() {
  const goBack = useGoBack("/account");
  return (
    <div className="t2-head">
      <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
        <Icon name="arrow_forward" />
      </button>
    </div>
  );
}

export function FounderScreen() {
  const { profile, error: profileError, loading: profileLoading, retry: retryProfile } = useDriver();
  const [mine, setMine] = useState<MyFounder | null>(null);
  const [seats, setSeats] = useState<FounderSeats | null>(null);
  const [busy, setBusy] = useState<"save" | "share" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [wall, setWall] = useState<FounderWallRow[]>([]);
  const [art, setArt] = useState<FounderArt | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getMyFounder().then(setMine).catch(() => setMine({ founder: false, wall_opt_in: false, ambassador: false }));
  }, []);
  // **مقاعدُ دولته وجدارُها** (§١٤٤-ب) — لكلِّ دولةٍ ترقيمُها
  const country = profile?.user.country_code ?? null;
  useEffect(() => {
    if (!country) return;
    getFounderSeats(country).then(setSeats).catch(() => setSeats(null));
    getFounderWall(country).then(setWall).catch(() => setWall([]));
  }, [country]);

  // **بياناتُ القوالب مرّةً واحدة** — الصورةُ المعتمدةُ وحدَها، والتوقيعُ إن رُفع؛ ثم المعايناتُ الثلاث بالترتيب
  useEffect(() => {
    if (!profile || !mine?.founder || mine.number == null || !mine.founded_at) return;
    let alive = true;
    void (async () => {
      const [photo, signature] = await Promise.all([
        loadImageBlob(await getMyLivePhoto().catch(() => null)),
        mine.has_signature ? loadImageBlob(await getFounderSignature().catch(() => null)) : Promise.resolve(null),
      ]);
      const next: FounderArt = {
        name: profile.user.name,
        number: mine.number!,
        country: mine.country_code ?? profile.user.country_code,
        foundedAt: mine.founded_at!,
        photo,
        signature,
        code: mine.certificate_code ?? null,
      };
      if (!alive) return;
      setArt(next);
      for (const slide of SLIDES) {
        const url = previewOf(await drawTemplate(next, slide.preview));
        if (!alive) return;
        setPreviews((current) => ({ ...current, [slide.id]: url }));
      }
    })().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [profile, mine]);

  // **تعذّر الملفُّ ⇐ يُقال ذلك** ومعه السهمُ و«أعد المحاولة» — لا دوّامةٌ بلا عنوانٍ إلى الأبد (قِيس ١٥/١٢)
  if (!profile && profileError && !profileLoading)
    return (
      <div className="t2 t2-acc">
        <FounderBack />
        <h1 className="t2-fd-title">{tr("كابتن مؤسِّس")}</h1>
        <LoadFailed message={profileError} onRetry={retryProfile} />
      </div>
    );
  if (!profile || mine === null) {
    return (
      <div className="t2 t2-acc t2-acc-loading">
        <FounderBack />
        <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />
      </div>
    );
  }

  if (!mine.founder || mine.number == null || !mine.founded_at) {
    return (
      <div className="t2 t2-acc">
        <FounderBack />
        <h1 className="t2-fd-title">{tr("كابتن مؤسِّس")}</h1>
        <p className="t2-fd-text">{tr("أوائلُ كباتن TAXO المعتمَدين يحملون رقماً دائماً وشارةً خاصّة — يُعطى الرقمُ لحظةَ اعتماد الحساب.")}</p>
        <FounderSeatsLine seats={seats} />
        <FounderWall rows={wall} />
      </div>
    );
  }

  const slide = SLIDES[index];

  /** **الشريحةُ الظاهرة** من موضع التمرير — RTL يعطي `scrollLeft` سالباً في Chromium، فالقيمةُ المطلقة */
  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const next = Math.max(0, Math.min(SLIDES.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
    if (next !== index) setIndex(next);
  };

  const goTo = (target: number) => {
    const el = track.current;
    if (!el) return;
    const child = el.children[target] as HTMLElement | undefined;
    child?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  };

  const act = async (how: "save" | "share") => {
    if (!art) return;
    setBusy(how);
    setNote(null);
    try {
      if (how === "save") {
        const folders: string[] = [];
        for (const key of slide.save) {
          const meta = TEMPLATES.find((item) => item.key === key)!;
          const folder = await saveFile(await renderTemplate(art, key), fileName(key, art.number, meta.ext));
          if (folder && !folders.includes(folder)) folders.push(folder);
        }
        setNote(folders.length > 0 ? tr("حُفظ في {0}", { 0: folders.join(" · ") }) : tr("نُزّل الملفّ"));
      } else {
        const meta = TEMPLATES.find((item) => item.key === slide.share)!;
        await shareFile(
          await renderTemplate(art, slide.share),
          fileName(slide.share, art.number, meta.ext),
          `${tr("أنا كابتن مؤسِّس #{0} في TAXO", { 0: digits(String(art.number)) })}\n${DOWNLOAD_URL}`,
        );
      }
    } catch {
      setNote(how === "save" ? tr("تعذّر الحفظ — حاول مرّةً أخرى") : null);
    } finally {
      setBusy(null);
    }
  };

  const toggleWall = async () => {
    const next = !mine.wall_opt_in;
    const answer = await setMyFounderWall(next).catch(() => null);
    if (answer) setMine({ ...mine, wall_opt_in: answer.wall_opt_in });
  };

  return (
    <div className="t2 t2-acc t2-fd">
      <FounderBack />
      <section className="t2-fd-stage" aria-label={tr("كابتن مؤسِّس #{0}", { 0: digits(String(mine.number)) })}>
        <div className="t2-fd-track" ref={track} onScroll={onScroll} data-testid="founder-card">
          {SLIDES.map((item) => (
            <figure key={item.id} className={`t2-fd-slide ${item.id}`}>
              {previews[item.id] ? (
                <img src={previews[item.id]} alt={tr(item.title)} />
              ) : (
                <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />
              )}
            </figure>
          ))}
        </div>
        <div className="t2-fd-dots" role="tablist">
          {SLIDES.map((item, i) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              className={i === index ? "on" : ""}
              onClick={() => goTo(i)}
            >
              {tr(item.title)}
            </button>
          ))}
        </div>
      </section>

      {mine.ambassador ? (
        <p className="t2-fd-amb">
          <Icon name="badge" fill /> {tr("أنت سفيرُ المؤسّسين هذا الأسبوع — جئتَ بأكثر كباتن اعتُمدوا.")}
        </p>
      ) : null}

      <div className="t2-fd-actions">
        <button
          type="button"
          className="t2-fd-btn primary"
          disabled={!art || busy !== null}
          aria-busy={busy === "save"}
          onClick={() => void act("save")}
        >
          <Icon name="download" />
          {tr("حفظ")}
        </button>
        <button
          type="button"
          className="t2-fd-btn is-outline"
          disabled={!art || busy !== null}
          aria-busy={busy === "share"}
          onClick={() => void act("share")}
        >
          <Icon name="share" />
          {tr("مشاركة")}
        </button>
      </div>
      {note ? (
        <p className="t2-fd-note" role="status">
          {note}
        </p>
      ) : null}

      <button type="button" className="t2-fd-wallrow" onClick={() => void toggleWall()} aria-pressed={mine.wall_opt_in}>
        <span>{tr("اظهر في جدار المؤسّسين")}</span>
        <span className={mine.wall_opt_in ? "t2-fd-switch on" : "t2-fd-switch"} aria-hidden="true">
          <i />
        </span>
      </button>
      <FounderWall rows={wall} />
    </div>
  );
}
