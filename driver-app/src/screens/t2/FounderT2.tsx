/** **«كابتن مؤسِّس»** — بطاقتي وشهادتي وملصقي وجدارُ المؤسّسين (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).
 *
 * **المؤسِّسُ يرى**: بطاقتَه كما تُشارَك (حفظٌ ومشاركةٌ لحالة واتساب مع رابط التحميل)، والشهادةَ، وملصقَ الزجاج، واختيارَ الجدار (مطفأٌ افتراضاً).
 * **وغيرُ المؤسِّس يرى** عدّادَ المقاعد الباقية — ولا شارةَ تُخترع له. **والصورُ تُرسم في الجهاز** (`lib/founder-art.ts`) فلا يُرفع شيء.
 *
 * **والقوالبُ من `lib/founder-art.ts`** (§١٤٩ — نسختُه في اللوحة بايتاً): البطاقتان والشهادةُ PDF/PNG والملصقُ بمقاسيه، **وكلُّ قالبٍ
 * «حفظ في المعرض» و«مشاركة» بالملفّ نفسِه** (`lib/media-save.ts`) — لا «لقطة شاشة».
 */
import { useEffect, useState } from "react";

import { getFounderSeats, getFounderSignature, getFounderWall, getMyFounder, getMyLivePhoto, setMyFounderWall } from "@/api/endpoints";
import type { FounderSeats, FounderWallRow, MyFounder } from "@/api/types";
import { useDriver } from "@/lib/driver";
import {
  drawProfileCard,
  fileName,
  loadImageBlob,
  renderTemplate,
  TEMPLATES,
  type FounderArt,
  type TemplateKey,
} from "@/lib/founder-art";
import { tr } from "@/lib/i18n";
import { saveFile, shareFile } from "@/lib/media-save";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css";

const DOWNLOAD_URL = "https://taxo.tajora.ly/download";

/** **ما يُعرض للكابتن** — بطاقةُ الملفّ تُرسم أعلى الشاشة فلا تُكرَّر في القائمة */
const ROWS: { key: TemplateKey; title: string; sub: string; icon: string }[] = [
  { key: "card_story", title: "بطاقة الحالة", sub: "1080×1920 — لحالة واتساب، ومعها رابط تحميل TAXO Driver", icon: "smartphone" },
  { key: "card_post", title: "بطاقة المنشور", sub: "1080×1350 — لفيسبوك وإنستغرام", icon: "crop_portrait" },
  { key: "certificate_pdf", title: "الشهادة — PDF", sub: "A4 أفقيّة للطباعة، برقمٍ تسلسليٍّ ورمز تحقّق", icon: "picture_as_pdf" },
  { key: "certificate_png", title: "الشهادة — صورة", sub: "بدقّةٍ عالية", icon: "workspace_premium" },
  { key: "sticker_large_pdf", title: "ملصق الزجاج 50×17 سم", sub: "PDF جاهزٌ للمطبعة بهامش القصّ", icon: "directions_car" },
  { key: "sticker_small_pdf", title: "ملصق صغير 30×10 سم", sub: "PDF جاهزٌ للمطبعة بهامش القصّ", icon: "directions_car" },
  { key: "sticker_png", title: "الملصق — صورة", sub: "PNG بلا هامش", icon: "image" },
];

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

export function FounderScreen() {
  const { profile } = useDriver();
  const [mine, setMine] = useState<MyFounder | null>(null);
  const [seats, setSeats] = useState<FounderSeats | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [wall, setWall] = useState<FounderWallRow[]>([]);
  const [art, setArt] = useState<FounderArt | null>(null);
  const [card, setCard] = useState<string | null>(null);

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

  // **بياناتُ القوالب مرّةً واحدة** — الصورةُ المعتمدةُ وحدَها، والتوقيعُ إن رُفع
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
      const canvas = await drawProfileCard(next);
      if (alive) setCard(canvas.toDataURL("image/png"));
    })().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [profile, mine]);

  if (!profile || mine === null) {
    return (
      <div className="t2 t2-acc t2-acc-loading">
        <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />
      </div>
    );
  }

  if (!mine.founder || mine.number == null || !mine.founded_at) {
    return (
      <div className="t2 t2-acc">
        <h1 className="t2-fd-title">{tr("كابتن مؤسِّس")}</h1>
        <p className="t2-fd-text">{tr("أوائلُ كباتن TAXO المعتمَدين يحملون رقماً دائماً وشارةً ذهبيّة — يُعطى الرقمُ لحظةَ اعتماد الحساب.")}</p>
        <FounderSeatsLine seats={seats} />
        <FounderWall rows={wall} />
      </div>
    );
  }

  const act = async (key: TemplateKey, how: "save" | "share") => {
    if (!art) return;
    setBusy(`${key}:${how}`);
    setNote(null);
    try {
      const meta = TEMPLATES.find((item) => item.key === key)!;
      const blob = await renderTemplate(art, key);
      const name = fileName(key, art.number, meta.ext);
      if (how === "save") {
        const folder = await saveFile(blob, name);
        setNote(folder ? tr("حُفظ في {0}", { 0: folder }) : tr("نُزّل الملفّ"));
      } else {
        await shareFile(blob, name, `${tr("أنا كابتن مؤسِّس #{0} في TAXO", { 0: digits(String(art.number)) })}\n${DOWNLOAD_URL}`);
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
      <figure className="t2-fd-card" data-testid="founder-card">
        {card ? (
          <img src={card} alt={tr("كابتن مؤسِّس #{0}", { 0: digits(String(mine.number)) })} />
        ) : (
          <span className="t2-ax-spin" role="status" aria-label={tr("جارٍ التحميل")} />
        )}
      </figure>
      {mine.ambassador ? (
        <p className="t2-fd-amb">
          <Icon name="badge" fill /> {tr("أنت سفيرُ المؤسّسين هذا الأسبوع — جئتَ بأكثر كباتن اعتُمدوا.")}
        </p>
      ) : null}

      <ul className="t2-fd-files" aria-label={tr("ملفّاتي")}>
        {ROWS.map((row) => (
          <li key={row.key} className="t2-fd-file">
            <span className="t2-fd-file-icon" aria-hidden="true">
              <Icon name={row.icon} />
            </span>
            <span className="t2-fd-file-main">
              <span className="t2-fd-file-title">{tr(row.title)}</span>
              <span className="t2-fd-file-sub">{tr(row.sub)}</span>
            </span>
            <span className="t2-fd-file-acts">
              <button
                type="button"
                className="t2-fd-act"
                disabled={!art || busy !== null}
                aria-busy={busy === `${row.key}:save`}
                onClick={() => void act(row.key, "save")}
              >
                <Icon name="download" />
                {tr("حفظ في المعرض")}
              </button>
              <button
                type="button"
                className="t2-fd-act ghost"
                disabled={!art || busy !== null}
                aria-busy={busy === `${row.key}:share`}
                onClick={() => void act(row.key, "share")}
              >
                <Icon name="share" />
                {tr("مشاركة")}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {note ? (
        <p className="t2-fd-text" role="status">
          {note}
        </p>
      ) : null}

      <div className="t2-list">
        <button type="button" className="t2-acc-state" onClick={() => void toggleWall()} aria-pressed={mine.wall_opt_in}>
          <span className={mine.wall_opt_in ? "t2-ax-tile ok" : "t2-ax-tile"} aria-hidden="true">
            <Icon name="visibility" />
          </span>
          <span className="t2-acc-state-main">
            <span className="t2-acc-state-title">{tr("اظهر في جدار المؤسّسين")}</span>
            <span className="t2-acc-state-sub">
              {mine.wall_opt_in ? tr("ظاهر: اسمُك الأوّل ومدينتُك ورقمُك") : tr("مخفيّ — لا يظهر شيءٌ عنك حتى تختار")}
            </span>
          </span>
        </button>
      </div>
      <FounderWall rows={wall} />
    </div>
  );
}
