/** **«كابتن مؤسِّس»** — بطاقتي وشهادتي وملصقي وجدارُ المؤسّسين (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).
 *
 * **المؤسِّسُ يرى**: بطاقتَه كما تُشارَك (حفظٌ ومشاركةٌ لحالة واتساب مع رابط التحميل)، والشهادةَ، وملصقَ الزجاج، واختيارَ الجدار (مطفأٌ افتراضاً).
 * **وغيرُ المؤسِّس يرى** عدّادَ المقاعد الباقية — ولا شارةَ تُخترع له. **والصورُ تُرسم في الجهاز** (`lib/founder-art.ts`) فلا يُرفع شيء.
 *
 * **والحفظُ في الغلاف**: لا إضافةَ ملفّاتٍ في غلاف اليوم — فالمشاركةُ بورقة النظام حيث تقبل الصور (المتصفّح)، **وإلا تُعرض الصورةُ كاملةً
 * ليحفظها بلقطة شاشة** ويُشارك النصُّ والرابطُ بورقة النظام. (إضافةُ الملفّات مع الغلاف القادم — `STATE.md`.)
 */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { useEffect, useState } from "react";

import { getFounderSeats, getFounderWall, getMyFounder, getMyLivePhoto, setMyFounderWall } from "@/api/endpoints";
import type { FounderSeats, FounderWallRow, MyFounder } from "@/api/types";
import { useDriver } from "@/lib/driver";
import { drawCertificate, drawFounderCard, drawSticker, pngBlob, type FounderArt } from "@/lib/founder-art";
import { tr } from "@/lib/i18n";
import { DISPLAY_LOCALE, digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css";
import { useBackLayer } from "@/lib/back-layers";

const DOWNLOAD_URL = "https://taxo.tajora.ly/download";

function loadImage(blob: Blob | null): Promise<HTMLImageElement | null> {
  if (!blob) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = URL.createObjectURL(blob);
  });
}

export function joinedText(iso: string): string {
  return digits(new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { year: "numeric", month: "long", day: "numeric" }));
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
  const [shown, setShown] = useState<{ url: string; name: string } | null>(null);
  useBackLayer(shown !== null, () => setShown(null));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [wall, setWall] = useState<FounderWallRow[]>([]);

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

  const art = async (): Promise<FounderArt> => ({
    name: profile.user.name,
    number: mine.number!,
    joined: joinedText(mine.founded_at!),
    photo: await loadImage(await getMyLivePhoto().catch(() => null)),
    year: mine.year ?? 1,
  });

  const deliver = async (canvas: HTMLCanvasElement, name: string, text: string) => {
    const blob = await pngBlob(canvas);
    const file = new File([blob], name, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${text}\n${DOWNLOAD_URL}` });
        return;
      } catch {
        // أُغلقت الورقة — تُعرض الصورة
      }
    }
    // **الغلاف**: الصورةُ كاملةً للحفظ بلقطة شاشة، والنصُّ والرابطُ بورقة النظام
    setShown({ url: URL.createObjectURL(blob), name });
    setNote(tr("احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب."));
    if (Capacitor.isPluginAvailable("Share")) {
      await Share.share({ text, url: DOWNLOAD_URL, dialogTitle: tr("شارك") }).catch(() => undefined);
    }
  };

  const run = async (kind: "card" | "certificate" | "sticker") => {
    setBusy(true);
    setNote(null);
    try {
      if (kind === "card") {
        await deliver(await drawFounderCard(await art()), `taxo-founder-${mine.number}.png`, tr("أنا كابتن مؤسِّس #{0} في TAXO 🚖", { 0: digits(String(mine.number)) }));
      } else if (kind === "certificate") {
        await deliver(await drawCertificate(await art()), `taxo-founder-certificate-${mine.number}.png`, tr("شهادة كابتن مؤسِّس في TAXO"));
      } else {
        await deliver(await drawSticker(mine.number!), `taxo-founder-sticker-${mine.number}.png`, tr("ملصق كابتن مؤسِّس"));
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleWall = async () => {
    const next = !mine.wall_opt_in;
    const answer = await setMyFounderWall(next).catch(() => null);
    if (answer) setMine({ ...mine, wall_opt_in: answer.wall_opt_in });
  };

  return (
    <div className="t2 t2-acc">
      <div className="t2-fd-card" data-testid="founder-card">
        <span className="t2-fd-brand">TAXO</span>
        <span className="t2-fd-name">{profile.user.name}</span>
        <span className="t2-fd-badge">
          {tr("كابتن مؤسِّس #{0}", { 0: digits(String(mine.number)) })}
          {(mine.year ?? 1) >= 2 ? ` · ${tr("سنة {0}", { 0: digits(String(mine.year)) })}` : ""}
        </span>
        <span className="t2-fd-joined">{tr("انضمّ {0}", { 0: joinedText(mine.founded_at) })}</span>
        <span className="t2-fd-seal">
          <Icon name="verified" fill /> {tr("معتمد من TAXO")}
        </span>
        <span className="t2-fd-sign">{tr("محمد السعيدات · مؤسِّس TAXO")}</span>
      </div>
      {mine.ambassador ? (
        <p className="t2-fd-amb">
          <Icon name="badge" fill /> {tr("أنت سفيرُ المؤسّسين هذا الأسبوع — جئتَ بأكثر كباتن اعتُمدوا.")}
        </p>
      ) : null}

      <div className="t2-list">
        <button type="button" className="t2-acc-state" disabled={busy} onClick={() => void run("card")}>
          <span className="t2-ax-tile ok" aria-hidden="true">
            <Icon name="share" />
          </span>
          <span className="t2-acc-state-main">
            <span className="t2-acc-state-title">{tr("احفظ بطاقتي وشاركها")}</span>
            <span className="t2-acc-state-sub">{tr("لحالة واتساب وغيرها — ومعها رابط تحميل TAXO Driver")}</span>
          </span>
        </button>
        <button type="button" className="t2-acc-state" disabled={busy} onClick={() => void run("certificate")}>
          <span className="t2-ax-tile" aria-hidden="true">
            <Icon name="workspace_premium" />
          </span>
          <span className="t2-acc-state-main">
            <span className="t2-acc-state-title">{tr("شهادة المؤسِّس")}</span>
            <span className="t2-acc-state-sub">{tr("صورةٌ بدقّةٍ عالية تُطبع أو تُحفظ")}</span>
          </span>
        </button>
        <button type="button" className="t2-acc-state" disabled={busy} onClick={() => void run("sticker")}>
          <span className="t2-ax-tile" aria-hidden="true">
            <Icon name="directions_car" />
          </span>
          <span className="t2-acc-state-main">
            <span className="t2-acc-state-title">{tr("ملصق الزجاج الخلفيّ")}</span>
            <span className="t2-acc-state-sub">{tr("ملفٌّ جاهزٌ للطباعة برقمك")}</span>
          </span>
        </button>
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
      {note ? <p className="t2-fd-text">{note}</p> : null}
      <FounderWall rows={wall} />

      {shown ? (
        <div className="t2-fd-shown" role="dialog" aria-label={tr("الصورة")} onClick={() => setShown(null)}>
          <img src={shown.url} alt={shown.name} />
          <span>{tr("المس للإغلاق")}</span>
        </div>
      ) : null}
    </div>
  );
}
