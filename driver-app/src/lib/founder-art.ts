/** **قوالبُ «كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع، SPEC §١٤٩) — **نسختان بايتاً**: `driver-app/src/lib/founder-art.ts`
 *  و`admin-panel/src/lib/founder-art.ts` (`check:storefront-card`)، **فما يحفظه الكابتنُ هو ما تنزّله اللوحةُ حرفاً** — بلا علامةٍ مائيّة.
 *
 *  * **نظامٌ واحد**: فحميٌّ عميق `#0F0F12` أو ورقٌ عاجيّ، **وذهبٌ شمبانيا بتدرّجٍ ناعم** للإطار والختم والرقم، وبرتقاليُّ TAXO لمسةً صغيرةً
 *    وحدَها. خطُّ العناوين **Amiri** وخطُّ النصّ **IBM Plex Sans Arabic** (رخصةُ SIL المفتوحة — تجاريّةٌ بلا قيد). خاناتٌ لاتينيّة.
 *  * **الختمُ الرسميّ واحدٌ في كلِّ قالب** (`drawSeal`، وملفُّه `sealSvg`): دائرةٌ بزخرفةٍ «غيوش»، وحلقةُ نصّ «TAXO • كابتن مؤسس •
 *    FOUNDING CAPTAIN»، ومِقودٌ في الوسط، وسنةُ 2026، وبريقُ ذهبٍ بارز.
 *  * **التوقيع**: صورةُ «توقيع المالك» إن رُفعت، وإلا **خربشةٌ لا تُقرأ** — وتحتها «مالك TAXO» — **ولا اسمَ مطبوعاً أبداً**.
 *  * **الصورة**: المعتمدةُ وحدَها في حلقةٍ ذهبيّة، وإلا **حرفٌ أوّلُ أنيق**.
 *  * **والرسمُ حتميّ**: ملمسُ الورق من مولّدٍ بذرتُه ثابتة، فالقالبُ نفسُه بالبيانات نفسِها يخرج نفسَه في الجهازين.
 */
import QRCode from "qrcode";

import { digits } from "@/lib/utils";

export type FounderArt = {
  name: string;
  number: number;
  /** `JO` · `LY` · `DZ` */
  country: string;
  /** لحظةُ الاعتماد الأوّل (ISO) */
  foundedAt: string;
  photo: HTMLImageElement | null;
  signature: HTMLImageElement | null;
  /** رمزُ الشهادة — رقمُها التسلسليّ ورابطُ التحقّق */
  code: string | null;
};

export const CHARCOAL = "#0F0F12";
export const IVORY = "#F6F0E1";
const INK = "#16161B";
const MUTED_DARK = "#B9B2A2";
const MUTED_LIGHT = "#6E675A";
export const ACCENT = "#F05A28";
const DISPLAY = '"Amiri", "IBM Plex Sans Arabic", serif';
const BODY = '"IBM Plex Sans Arabic", system-ui, sans-serif';
const BRAND = '"Unbounded", "IBM Plex Sans Arabic", sans-serif';
export const DOWNLOAD = "taxo.tajora.ly/download";
export const VERIFY_BASE = "https://taxo.tajora.ly/verify/";
const COUNTRY: Record<string, string> = { JO: "الأردن", LY: "ليبيا", DZ: "الجزائر" };
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export function countryName(code: string): string {
  return COUNTRY[code] ?? code;
}

/** **تاريخُ الاعتماد بتوقيت عمّان** — «8 ديسمبر 2026» بخاناتٍ لاتينيّة، والحسابُ نفسُه في الجهازين. */
export function joinedText(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Amman", day: "numeric", month: "numeric", year: "numeric" })
    .formatToParts(new Date(iso))
    .reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  return `${digits(String(Number(parts.day)))} ${MONTHS[Number(parts.month) - 1]} ${digits(parts.year)}`;
}

/** **«#7» معزولاً من اليسار** (`LRI … PDI`) — وإلا قلبه السطرُ العربيُّ «7#» */
export function numberText(number: number): string {
  return `⁦#${digits(String(number))}⁩`;
}

/** **الخطوطُ قبل الرسم** — Amiri وPlex وUnbounded؛ وما تعذّر يُرسم بالبديل ولا يُسقط الرسم. */
export async function fontsReady(): Promise<void> {
  const wanted = ['700 64px "Amiri"', '400 64px "Amiri"', '600 40px "IBM Plex Sans Arabic"', '400 40px "IBM Plex Sans Arabic"', '800 40px "Unbounded"'];
  try {
    await Promise.all(wanted.map((font) => document.fonts.load(font, "كابتن مؤسس TAXO 2026")));
    await document.fonts.ready;
  } catch {
    // يُرسم بالبديل
  }
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.direction = "rtl";
  context.textAlign = "center";
  context.textBaseline = "middle";
  return [canvas, context];
}

/** **مولّدٌ ببذرةٍ ثابتة** — ملمسٌ واحدٌ في كلِّ جهاز */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** **ذهبُ الشمبانيا** — تدرّجٌ قُطريٌّ ناعمٌ لا أصفرُ مسطّح */
function gold(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#8A6A2E");
  g.addColorStop(0.22, "#E7CF8F");
  g.addColorStop(0.45, "#B48D3F");
  g.addColorStop(0.62, "#F3E3AE");
  g.addColorStop(0.82, "#A27C33");
  g.addColorStop(1, "#D9BC72");
  return g;
}

/** **ذهبٌ أعمق للورق العاجيّ** — الشمبانيا الفاتحةُ تذوب في العاج، فالعناوينُ هنا بتدرّجٍ داكنٍ يبلغ التباينَ */
function goldDeep(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#6B4E1A");
  g.addColorStop(0.35, "#9A7428");
  g.addColorStop(0.55, "#7A5A1E");
  g.addColorStop(0.8, "#A57D2E");
  g.addColorStop(1, "#6B4E1A");
  return g;
}

function charcoalBase(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = CHARCOAL;
  c.fillRect(0, 0, w, h);
  const glow = c.createRadialGradient(w / 2, h * 0.32, 0, w / 2, h * 0.32, Math.max(w, h) * 0.75);
  glow.addColorStop(0, "rgba(200,170,105,0.16)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
}

function ivoryPaper(c: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  c.fillStyle = IVORY;
  c.fillRect(0, 0, w, h);
  const random = seeded(seed);
  const specks = Math.round((w * h) / 900);
  for (let i = 0; i < specks; i += 1) {
    const shade = random() < 0.5 ? "120,100,60" : "255,255,245";
    c.fillStyle = `rgba(${shade},${(0.035 + random() * 0.05).toFixed(3)})`;
    c.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
  }
  const vignette = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(120,95,45,0.16)");
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
}

/** **إطارٌ ذهبيٌّ رفيعٌ مزدوج بزوايا مزخرفة** */
function goldFrame(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, scale: number) {
  c.save();
  c.strokeStyle = gold(c, x, y, x + w, y + h);
  c.lineWidth = 3 * scale;
  c.strokeRect(x, y, w, h);
  c.lineWidth = 1.2 * scale;
  const inset = 14 * scale;
  c.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    c.beginPath();
    c.arc(cx, cy, 22 * scale, 0, Math.PI * 2);
    c.fillStyle = CHARCOAL;
    c.fill();
    c.lineWidth = 1.5 * scale;
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, 8 * scale, 0, Math.PI * 2);
    c.fillStyle = gold(c, cx - 8 * scale, cy - 8 * scale, cx + 8 * scale, cy + 8 * scale);
    c.fill();
  }
  c.restore();
}

/** **حدُّ «غيوش»** — موجاتٌ متعاكسةٌ على طول الإطار، كورق الشهادات المصرفيّة */
function guillocheBorder(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, band: number) {
  c.save();
  c.strokeStyle = gold(c, x, y, x + w, y + h);
  c.lineWidth = Math.max(1, band / 40);
  const edges: [number, number, number, number][] = [
    [x, y + band / 2, x + w, y + band / 2],
    [x, y + h - band / 2, x + w, y + h - band / 2],
    [x + band / 2, y, x + band / 2, y + h],
    [x + w - band / 2, y, x + w - band / 2, y + h],
  ];
  for (const [ax, ay, bx, by] of edges) {
    const length = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / length;
    const uy = (by - ay) / length;
    for (let wave = 0; wave < 4; wave += 1) {
      c.beginPath();
      for (let s = 0; s <= length; s += 3) {
        const offset = Math.sin((s / (band * 0.9)) * Math.PI * 2 + (wave * Math.PI) / 2) * band * 0.34;
        const px = ax + ux * s - uy * offset;
        const py = ay + uy * s + ux * offset;
        if (s === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();
    }
  }
  c.lineWidth = Math.max(1.5, band / 22);
  c.strokeRect(x, y, w, h);
  c.strokeRect(x + band, y + band, w - band * 2, h - band * 2);
  c.restore();
}

/** **نصٌّ لاتينيٌّ على القوس الأعلى** — حرفاً حرفاً في اتجاه عقارب الساعة، متمركزاً على القمّة */
function arcTop(c: CanvasRenderingContext2D, text: string, cx: number, cy: number, radius: number, size: number) {
  c.save();
  c.font = `700 ${size}px ${BODY}`;
  c.direction = "ltr";
  const track = size * 0.12;
  const widths = [...text].map((ch) => c.measureText(ch).width + track);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let angle = -Math.PI / 2 - total / radius / 2;
  [...text].forEach((ch, index) => {
    const mid = angle + widths[index] / radius / 2;
    c.save();
    c.translate(cx + Math.cos(mid) * radius, cy + Math.sin(mid) * radius);
    c.rotate(mid + Math.PI / 2);
    c.fillText(ch, 0, 0);
    c.restore();
    angle += widths[index] / radius;
  });
  c.restore();
}

/** **نصٌّ عربيٌّ قائمٌ على القوس الأسفل** — كلمةً كلمة (فالحروفُ العربيّةُ متّصلةٌ لا تُفصل)، والأولى يميناً كما تُقرأ */
function arcBottom(c: CanvasRenderingContext2D, words: string[], cx: number, cy: number, radius: number, size: number) {
  c.save();
  c.font = `700 ${size}px ${BODY}`;
  c.direction = "rtl";
  const gap = size * 0.32;
  const widths = words.map((word) => c.measureText(word).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * (words.length - 1);
  // من اليمين (زاويةٌ أصغر) إلى اليسار (أكبر) مروراً بالقاع (π/2)
  let angle = Math.PI / 2 - total / radius / 2;
  words.forEach((word, index) => {
    const mid = angle + widths[index] / radius / 2;
    c.save();
    c.translate(cx + Math.cos(mid) * radius, cy + Math.sin(mid) * radius);
    c.rotate(mid - Math.PI / 2);
    c.fillText(word, 0, 0);
    c.restore();
    angle += (widths[index] + gap) / radius;
  });
  c.restore();
}

/** **الختمُ الرسميّ** — واحدٌ في كلِّ قالب */
export function drawSeal(c: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  c.save();
  c.shadowColor = "rgba(0,0,0,0.35)";
  c.shadowBlur = r * 0.08;
  c.shadowOffsetY = r * 0.03;
  // حافّةٌ مسنّنة (وردة)
  c.beginPath();
  const teeth = 72;
  for (let i = 0; i <= teeth * 2; i += 1) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.965;
    c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = gold(c, cx - r, cy - r, cx + r, cy + r);
  c.fill();
  c.shadowColor = "transparent";
  // حلقةُ النصّ — فحميّةٌ بخطٍّ ذهبيّ
  c.beginPath();
  c.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  c.fillStyle = CHARCOAL;
  c.fill();
  c.lineWidth = r * 0.012;
  c.strokeStyle = gold(c, cx - r, cy - r, cx + r, cy + r);
  c.beginPath();
  c.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(cx, cy, r * 0.69, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = gold(c, cx - r, cy - r, cx + r, cy + r);
  arcTop(c, "TAXO • FOUNDING CAPTAIN", cx, cy, r * 0.785, r * 0.1);
  arcBottom(c, ["كابتن", "مؤسس"], cx, cy, r * 0.785, r * 0.115);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(cx + side * r * 0.785, cy, r * 0.022, 0, Math.PI * 2);
    c.fill();
  }
  // القرصُ الداخليّ — ذهبٌ بارزٌ بزخرفة «غيوش»
  c.beginPath();
  c.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
  const disc = c.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.05, cx, cy, r * 0.7);
  disc.addColorStop(0, "#F6E8B8");
  disc.addColorStop(0.55, "#C9A355");
  disc.addColorStop(1, "#86652A");
  c.fillStyle = disc;
  c.fill();
  c.save();
  c.clip();
  c.strokeStyle = "rgba(95,70,25,0.38)";
  c.lineWidth = Math.max(0.6, r * 0.004);
  for (let k = 0; k < 36; k += 1) {
    c.beginPath();
    c.ellipse(cx, cy, r * 0.6, r * 0.24, (k * Math.PI) / 36, 0, Math.PI * 2);
    c.stroke();
  }
  c.strokeStyle = "rgba(255,245,210,0.28)";
  for (let k = 0; k < 24; k += 1) {
    c.beginPath();
    c.ellipse(cx, cy, r * 0.42, r * 0.15, (k * Math.PI) / 24 + 0.05, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
  // المِقودُ البارز — ظلٌّ ثمّ ضوءٌ ثمّ الجسم
  const wheel = (dx: number, dy: number, color: string | CanvasGradient) => {
    const x = cx + dx;
    const y = cy - r * 0.08 + dy;
    const rw = r * 0.27;
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = r * 0.05;
    c.beginPath();
    c.arc(x, y, rw, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = r * 0.04;
    for (const a of [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 - (2 * Math.PI) / 3]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * rw, y + Math.sin(a) * rw);
      c.stroke();
    }
    c.beginPath();
    c.arc(x, y, r * 0.075, 0, Math.PI * 2);
    c.fill();
  };
  wheel(r * 0.012, r * 0.014, "rgba(70,50,15,0.6)");
  wheel(-r * 0.01, -r * 0.012, "rgba(255,248,220,0.75)");
  wheel(0, 0, gold(c, cx - r * 0.3, cy - r * 0.35, cx + r * 0.3, cy + r * 0.2));
  c.fillStyle = CHARCOAL;
  c.font = `700 ${r * 0.15}px ${DISPLAY}`;
  c.direction = "ltr";
  c.fillText("2026", cx, cy + r * 0.4);
  c.restore();
}

/** **ملفُّ الختم SVG** — الرسمُ نفسُه بالأشكال؛ ونصُّ الحلقة بخطّ العلامة */
export function sealSvg(size = 512): string {
  const r = size / 2;
  const R = r * 0.785;
  const teeth = Array.from({ length: 145 }, (_, i) => {
    const a = (i / 144) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.965;
    return `${(r + Math.cos(a) * rr).toFixed(2)},${(r + Math.sin(a) * rr).toFixed(2)}`;
  }).join(" ");
  const ellipses = Array.from(
    { length: 36 },
    (_, k) => `<ellipse cx="${r}" cy="${r}" rx="${(r * 0.6).toFixed(2)}" ry="${(r * 0.24).toFixed(2)}" transform="rotate(${(k * 5).toFixed(2)} ${r} ${r})"/>`,
  ).join("");
  const hub = r - r * 0.08;
  const spoke = (a: number) => `M ${r},${hub.toFixed(2)} l ${(r * 0.27 * Math.cos(a)).toFixed(2)},${(r * 0.27 * Math.sin(a)).toFixed(2)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8A6A2E"/><stop offset=".22" stop-color="#E7CF8F"/><stop offset=".45" stop-color="#B48D3F"/><stop offset=".62" stop-color="#F3E3AE"/><stop offset=".82" stop-color="#A27C33"/><stop offset="1" stop-color="#D9BC72"/></linearGradient>
<radialGradient id="d" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#F6E8B8"/><stop offset=".55" stop-color="#C9A355"/><stop offset="1" stop-color="#86652A"/></radialGradient>
<path id="top" d="M ${(r - R).toFixed(2)},${r} A ${R.toFixed(2)},${R.toFixed(2)} 0 0,1 ${(r + R).toFixed(2)},${r}"/><path id="bottom" d="M ${(r - R).toFixed(2)},${r} A ${R.toFixed(2)},${R.toFixed(2)} 0 0,0 ${(r + R).toFixed(2)},${r}"/></defs>
<polygon points="${teeth}" fill="url(#g)"/><circle cx="${r}" cy="${r}" r="${r * 0.9}" fill="${CHARCOAL}"/>
<circle cx="${r}" cy="${r}" r="${r * 0.88}" fill="none" stroke="url(#g)" stroke-width="${r * 0.012}"/><circle cx="${r}" cy="${r}" r="${r * 0.69}" fill="none" stroke="url(#g)" stroke-width="${r * 0.012}"/>
<g font-family="IBM Plex Sans Arabic, sans-serif" font-weight="700" fill="url(#g)" text-anchor="middle" dominant-baseline="middle"><text font-size="${r * 0.1}"><textPath href="#top" startOffset="50%">TAXO • FOUNDING CAPTAIN</textPath></text><text font-size="${r * 0.115}" direction="rtl"><textPath href="#bottom" startOffset="50%">كابتن مؤسس</textPath></text></g><circle cx="${(r - R).toFixed(2)}" cy="${r}" r="${r * 0.022}" fill="url(#g)"/><circle cx="${(r + R).toFixed(2)}" cy="${r}" r="${r * 0.022}" fill="url(#g)"/>
<circle cx="${r}" cy="${r}" r="${r * 0.66}" fill="url(#d)"/><g fill="none" stroke="rgba(95,70,25,.38)" stroke-width="${Math.max(0.6, r * 0.004)}">${ellipses}</g>
<g stroke="url(#g)" fill="url(#g)"><circle cx="${r}" cy="${hub.toFixed(2)}" r="${r * 0.27}" fill="none" stroke-width="${r * 0.05}"/>
<path d="${spoke(Math.PI / 2)} ${spoke(Math.PI / 2 + (2 * Math.PI) / 3)} ${spoke(Math.PI / 2 - (2 * Math.PI) / 3)}" stroke-width="${r * 0.04}"/>
<circle cx="${r}" cy="${hub.toFixed(2)}" r="${r * 0.075}"/></g>
<text x="${r}" y="${(r + r * 0.45).toFixed(2)}" font-family="Amiri, serif" font-weight="700" font-size="${r * 0.15}" fill="${CHARCOAL}" text-anchor="middle">2026</text></svg>`;
}

/** **خربشةٌ لا تُقرأ** — مسارٌ ثابتٌ بخطِّ يدٍ واحد */
function scribble(c: CanvasRenderingContext2D, x: number, y: number, w: number, color: string) {
  const h = w * 0.32;
  const points: [number, number][] = [
    [0, 0.62], [0.08, 0.2], [0.14, 0.7], [0.2, 0.35], [0.27, 0.78], [0.33, 0.12], [0.38, 0.66], [0.47, 0.42],
    [0.55, 0.74], [0.6, 0.28], [0.66, 0.6], [0.74, 0.38], [0.82, 0.7], [0.9, 0.3], [1, 0.52],
  ];
  c.save();
  c.strokeStyle = color;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = Math.max(2, w * 0.012);
  c.beginPath();
  c.moveTo(x - w / 2 + points[0][0] * w, y - h / 2 + points[0][1] * h);
  for (let i = 1; i < points.length; i += 1) {
    const [px, py] = points[i - 1];
    const [qx, qy] = points[i];
    c.quadraticCurveTo(x - w / 2 + px * w, y - h / 2 + py * h, x - w / 2 + ((px + qx) / 2) * w, y - h / 2 + ((py + qy) / 2) * h);
  }
  c.stroke();
  c.lineWidth = Math.max(1.5, w * 0.008);
  c.beginPath();
  c.moveTo(x - w * 0.46, y + h * 0.42);
  c.quadraticCurveTo(x, y + h * 0.2, x + w * 0.48, y + h * 0.36);
  c.stroke();
  c.restore();
}

/** **التوقيعُ وتحتَه «مالك TAXO»** */
function signatureBlock(c: CanvasRenderingContext2D, art: FounderArt, x: number, y: number, w: number, ink: string, caption: string) {
  if (art.signature) {
    const ratio = art.signature.naturalHeight / Math.max(1, art.signature.naturalWidth);
    const h = Math.min(w * ratio, w * 0.45);
    const sw = h / ratio;
    c.drawImage(art.signature, x - sw / 2, y - h / 2, sw, h);
  } else {
    scribble(c, x, y, w, ink);
  }
  c.save();
  c.strokeStyle = caption;
  c.globalAlpha = 0.6;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(x - w * 0.5, y + w * 0.22);
  c.lineTo(x + w * 0.5, y + w * 0.22);
  c.stroke();
  c.restore();
  c.fillStyle = caption;
  c.font = `500 ${w * 0.1}px ${BODY}`;
  c.fillText("مالك TAXO", x, y + w * 0.33);
}

/** **الصورةُ في حلقةٍ ذهبيّة، أو الحرفُ الأوّل** */
function portrait(c: CanvasRenderingContext2D, art: FounderArt, cx: number, cy: number, r: number) {
  c.save();
  c.beginPath();
  c.arc(cx, cy, r * 1.07, 0, Math.PI * 2);
  c.fillStyle = gold(c, cx - r, cy - r, cx + r, cy + r);
  c.fill();
  c.beginPath();
  c.arc(cx, cy, r * 1.015, 0, Math.PI * 2);
  c.fillStyle = CHARCOAL;
  c.fill();
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.clip();
  if (art.photo) {
    const side = Math.min(art.photo.naturalWidth, art.photo.naturalHeight);
    c.drawImage(art.photo, (art.photo.naturalWidth - side) / 2, (art.photo.naturalHeight - side) / 2, side, side, cx - r, cy - r, r * 2, r * 2);
  } else {
    const bg = c.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
    bg.addColorStop(0, "#26262D");
    bg.addColorStop(1, "#141418");
    c.fillStyle = bg;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.fillStyle = gold(c, cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5);
    c.font = `700 ${r * 1.05}px ${DISPLAY}`;
    c.fillText(art.name.trim().charAt(0) || "T", cx, cy + r * 0.08);
  }
  c.restore();
}

function wordmark(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string | CanvasGradient) {
  c.save();
  c.direction = "ltr";
  c.font = `800 ${size}px ${BRAND}`;
  c.fillStyle = color;
  c.fillText("TAXO", x, y);
  const w = c.measureText("TAXO").width;
  c.beginPath();
  c.arc(x + w / 2 + size * 0.22, y + size * 0.28, size * 0.09, 0, Math.PI * 2);
  c.fillStyle = ACCENT;
  c.fill();
  c.restore();
}

function goldText(c: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, maxWidth?: number, deep = false) {
  c.font = font;
  const w = Math.min(c.measureText(text).width, maxWidth ?? Infinity);
  c.fillStyle = (deep ? goldDeep : gold)(c, x - w / 2, y - 60, x + w / 2, y + 60);
  c.fillText(text, x, y, maxWidth);
}

function ltr(c: CanvasRenderingContext2D, text: string, x: number, y: number) {
  c.save();
  c.direction = "ltr";
  c.fillText(text, x, y);
  c.restore();
}

function metaLine(art: FounderArt): string {
  return `${countryName(art.country)} · ${joinedText(art.foundedAt)}`;
}

/** **بطاقةُ المشاركة** — ١٠٨٠×١٩٢٠ (الحالة) أو ١٠٨٠×١٣٥٠ (منشور) */
export async function drawShareCard(art: FounderArt, format: "story" | "post"): Promise<HTMLCanvasElement> {
  await fontsReady();
  const story = format === "story";
  const W = 1080;
  const H = story ? 1920 : 1350;
  const [canvas, c] = canvasOf(W, H);
  charcoalBase(c, W, H);
  goldFrame(c, 44, 44, W - 88, H - 88, 1.4);
  const y = story
    ? { mark: 190, photo: 520, title: 810, number: 975, name: 1135, meta: 1210, seal: 1440, line: 1670, cta: 1740, url: 1800 }
    : { mark: 135, photo: 340, title: 545, number: 665, name: 785, meta: 845, seal: 1035, line: 1180, cta: 1225, url: 1272 };
  const k = story ? 1 : 0.72;
  wordmark(c, W / 2, y.mark, Math.round(64 * k + 6), gold(c, 400, y.mark - 40, 680, y.mark + 40));
  portrait(c, art, W / 2, y.photo, Math.round(185 * k));
  goldText(c, "كابتن مؤسِّس", W / 2, y.title, `700 ${Math.round(92 * k + 6)}px ${DISPLAY}`);
  goldText(c, numberText(art.number), W / 2, y.number, `700 ${Math.round(190 * k + 20)}px ${DISPLAY}`);
  c.fillStyle = IVORY;
  c.font = `600 ${Math.round(60 * k + 6)}px ${BODY}`;
  c.fillText(art.name, W / 2, y.name, 880);
  c.fillStyle = MUTED_DARK;
  c.font = `400 ${Math.round(36 * k + 4)}px ${BODY}`;
  c.fillText(metaLine(art), W / 2, y.meta, 880);
  drawSeal(c, 310, y.seal, story ? 150 : 105);
  signatureBlock(c, art, 780, y.seal - 20, story ? 300 : 230, IVORY, MUTED_DARK);
  c.strokeStyle = gold(c, 200, 0, 880, 0);
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(220, y.line);
  c.lineTo(860, y.line);
  c.stroke();
  c.fillStyle = IVORY;
  c.font = `600 ${story ? 44 : 32}px ${BODY}`;
  c.fillText("حمّل TAXO Driver", W / 2, y.cta);
  c.fillStyle = gold(c, 300, 0, 780, 0);
  c.font = `500 ${story ? 36 : 28}px ${BODY}`;
  ltr(c, DOWNLOAD, W / 2, y.url);
  return canvas;
}

/** **بطاقةُ الملفّ داخل التطبيق** — ١٠٨٠×٦٤٠، تُعرض بعرض الشاشة */
export async function drawProfileCard(art: FounderArt): Promise<HTMLCanvasElement> {
  await fontsReady();
  const [canvas, c] = canvasOf(1080, 640);
  charcoalBase(c, 1080, 640);
  goldFrame(c, 26, 26, 1028, 588, 1);
  portrait(c, art, 875, 285, 130);
  drawSeal(c, 200, 320, 125);
  goldText(c, "كابتن مؤسِّس", 540, 165, `700 60px ${DISPLAY}`);
  goldText(c, numberText(art.number), 540, 305, `700 150px ${DISPLAY}`, 360);
  c.fillStyle = IVORY;
  c.font = `600 40px ${BODY}`;
  c.fillText(art.name, 540, 445, 380);
  c.fillStyle = MUTED_DARK;
  c.font = `400 28px ${BODY}`;
  c.fillText(metaLine(art), 540, 505, 380);
  wordmark(c, 875, 505, 34, gold(c, 800, 480, 960, 530));
  return canvas;
}

function qrInto(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, ink: string) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  c.fillStyle = "#FFFDF7";
  c.fillRect(x, y, size, size);
  c.fillStyle = ink;
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (qr.modules.get(row, col)) c.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
}

/** **الرقمُ التسلسليّ** — الدولةُ والرقمُ ورمزُ الشهادة */
export function serialText(art: FounderArt): string {
  return `TX-${art.country}-${String(art.number).padStart(4, "0")}-${art.code ?? ""}`;
}

/** **الشهادة** — A4 أفقيّة (٢٤٨٠×١٧٥٤ ≈ ٢١٢ نقطة/بوصة)، ورقٌ عاجيٌّ بحدِّ «غيوش»، ورقمٌ تسلسليّ وQR إلى صفحة التحقّق */
export async function drawCertificate(art: FounderArt): Promise<HTMLCanvasElement> {
  await fontsReady();
  const W = 2480;
  const H = 1754;
  const [canvas, c] = canvasOf(W, H);
  ivoryPaper(c, W, H, 2026 + art.number);
  guillocheBorder(c, 70, 70, W - 140, H - 140, 64);
  wordmark(c, W / 2, 290, 78, INK);
  goldText(c, "شهادة كابتن مؤسِّس", W / 2, 445, `700 150px ${DISPLAY}`, undefined, true);
  c.fillStyle = MUTED_LIGHT;
  c.font = `400 52px ${BODY}`;
  c.fillText("تشهد TAXO بأنّ", W / 2, 580);
  c.fillStyle = INK;
  c.font = `700 132px ${DISPLAY}`;
  c.fillText(art.name, W / 2, 725, 1800);
  c.strokeStyle = gold(c, 800, 0, 1680, 0);
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(860, 820);
  c.lineTo(1620, 820);
  c.stroke();
  goldText(c, `كابتن مؤسِّس ${numberText(art.number)}`, W / 2, 910, `700 104px ${DISPLAY}`, undefined, true);
  c.fillStyle = INK;
  c.font = `500 50px ${BODY}`;
  c.fillText(`الدولة: ${countryName(art.country)}     ·     تاريخ الاعتماد: ${joinedText(art.foundedAt)}`, W / 2, 1040, 1900);
  c.fillStyle = MUTED_LIGHT;
  c.font = `400 44px ${BODY}`;
  c.fillText("من أوائل الكباتن الذين بُنيت عليهم TAXO", W / 2, 1120, 1900);

  drawSeal(c, W / 2, 1370, 200);
  signatureBlock(c, art, 1930, 1350, 380, INK, MUTED_LIGHT);
  if (art.code) {
    qrInto(c, VERIFY_BASE + art.code, 450, 1200, 250, INK);
    c.fillStyle = MUTED_LIGHT;
    c.font = `500 32px ${BODY}`;
    c.fillText("تحقّق من الشهادة", 575, 1490);
    c.font = `400 24px ${BODY}`;
    ltr(c, `taxo.tajora.ly/verify/${art.code}`, 575, 1532);
    c.fillStyle = MUTED_LIGHT;
    c.font = `500 30px ${BODY}`;
    c.fillText("الرقم التسلسلي", W / 2, 1608);
    c.fillStyle = INK;
    c.font = `700 32px ${BODY}`;
    ltr(c, serialText(art), W / 2, 1650);
  }
  return canvas;
}

/** **مقاسا الملصق** — سم، والهامشُ الخارجيّ (`bleed`) ٣ مم */
export const STICKER_SIZES = { large: { w: 50, h: 17, ppcm: 60 }, small: { w: 30, h: 10, ppcm: 80 } } as const;
export const BLEED_MM = 3;

/** **ملصقُ الزجاج** — بالهامش الخارجيّ للطباعة (`bleed`) أو بلا هامش (PNG) */
export async function drawSticker(art: FounderArt, size: keyof typeof STICKER_SIZES, bleed: boolean): Promise<HTMLCanvasElement> {
  await fontsReady();
  const spec = STICKER_SIZES[size];
  const b = bleed ? Math.round((BLEED_MM / 10) * spec.ppcm) : 0;
  const W = Math.round(spec.w * spec.ppcm);
  const H = Math.round(spec.h * spec.ppcm);
  const [canvas, c] = canvasOf(W + b * 2, H + b * 2);
  charcoalBase(c, W + b * 2, H + b * 2);
  c.translate(b, b);
  const safe = H * 0.08;
  goldFrame(c, safe, safe, W - safe * 2, H - safe * 2, H / 400);
  drawSeal(c, W * 0.14, H / 2, H * 0.33);
  goldText(c, "كابتن مؤسِّس", W * 0.5, H * 0.36, `700 ${Math.round(H * 0.22)}px ${DISPLAY}`, W * 0.46);
  goldText(c, numberText(art.number), W * 0.5, H * 0.69, `700 ${Math.round(H * 0.3)}px ${DISPLAY}`, W * 0.46);
  wordmark(c, W * 0.85, H * 0.45, H * 0.16, IVORY);
  c.fillStyle = MUTED_DARK;
  c.font = `500 ${Math.round(H * 0.075)}px ${BODY}`;
  c.fillText(countryName(art.country), W * 0.85, H * 0.67);
  return canvas;
}

export function pngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png"))), "image/png"));
}

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** **PDF بصفحةٍ واحدة** — الصورةُ JPEG تملأ الصفحة، و`TrimBox` داخل الهامش للمطبعة. المقاساتُ بالمليمتر. */
export function pdfBlob(canvas: HTMLCanvasElement, pageMm: { w: number; h: number }, bleedMm = 0): Blob {
  const pt = (mm: number) => (mm / 25.4) * 72;
  const W = pt(pageMm.w);
  const H = pt(pageMm.h);
  const bl = pt(bleedMm);
  const jpeg = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.95).split(",")[1]), (ch) => ch.charCodeAt(0));
  const fmt = (n: number) => n.toFixed(2);
  const content = `q ${fmt(W)} 0 0 ${fmt(H)} 0 0 cm /Im0 Do Q`;
  const objects: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(W)} ${fmt(H)}] /BleedBox [0 0 ${fmt(W)} ${fmt(H)}] ` +
        `/TrimBox [${fmt(bl)} ${fmt(bl)} ${fmt(W - bl)} ${fmt(H - bl)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`,
    ],
    [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB ` +
        `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ],
  ];
  const parts: Uint8Array[] = [bytesOf("%PDF-1.4\n")];
  let offset = parts[0].length;
  const offsets: number[] = [];
  objects.forEach((pieces, index) => {
    offsets.push(offset);
    const chunk = [bytesOf(`${index + 1} 0 obj\n`), ...pieces.map((piece) => (typeof piece === "string" ? bytesOf(piece) : piece)), bytesOf("\nendobj\n")];
    chunk.forEach((part) => {
      parts.push(part);
      offset += part.length;
    });
  });
  const xref =
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  parts.push(bytesOf(xref));
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** **أسماءُ الملفّات** — واحدةٌ للكابتن وللّوحة */
export function fileName(template: string, number: number, ext: string): string {
  return `taxo-founder-${number}-${template}.${ext}`;
}

/** **القوالبُ كلُّها بأسمائها** — ما تعرضه الشاشتان وما تنزّلانه (والمفاتيحُ نفسُها في `founder_cards.TEMPLATES`) */
export const TEMPLATES = [
  { key: "card_story", label: "بطاقة الحالة 1080×1920", ext: "png", mime: "image/png" },
  { key: "card_post", label: "بطاقة المنشور 1080×1350", ext: "png", mime: "image/png" },
  { key: "certificate_pdf", label: "الشهادة PDF (A4)", ext: "pdf", mime: "application/pdf" },
  { key: "certificate_png", label: "الشهادة PNG", ext: "png", mime: "image/png" },
  { key: "sticker_large_pdf", label: "ملصق 50×17 سم — PDF للطباعة", ext: "pdf", mime: "application/pdf" },
  { key: "sticker_small_pdf", label: "ملصق 30×10 سم — PDF للطباعة", ext: "pdf", mime: "application/pdf" },
  { key: "sticker_png", label: "ملصق PNG", ext: "png", mime: "image/png" },
  { key: "profile_card", label: "بطاقة الملفّ", ext: "png", mime: "image/png" },
] as const;

export type TemplateKey = (typeof TEMPLATES)[number]["key"];

/** **يرسم القالب** — لوحةُ الرسم لمعاينته */
export async function drawTemplate(art: FounderArt, key: TemplateKey): Promise<HTMLCanvasElement> {
  switch (key) {
    case "card_story":
      return drawShareCard(art, "story");
    case "card_post":
      return drawShareCard(art, "post");
    case "certificate_pdf":
    case "certificate_png":
      return drawCertificate(art);
    case "sticker_large_pdf":
    case "sticker_png":
      return drawSticker(art, "large", key === "sticker_large_pdf");
    case "sticker_small_pdf":
      return drawSticker(art, "small", true);
    case "profile_card":
      return drawProfileCard(art);
  }
}

/** **يُخرج ملفَّ القالب** — البابُ الواحدُ للكابتن وللّوحة */
export async function renderTemplate(art: FounderArt, key: TemplateKey): Promise<Blob> {
  const canvas = await drawTemplate(art, key);
  switch (key) {
    case "certificate_pdf":
      return pdfBlob(canvas, { w: 297, h: 210 });
    case "sticker_large_pdf":
      return pdfBlob(canvas, { w: 500 + BLEED_MM * 2, h: 170 + BLEED_MM * 2 }, BLEED_MM);
    case "sticker_small_pdf":
      return pdfBlob(canvas, { w: 300 + BLEED_MM * 2, h: 100 + BLEED_MM * 2 }, BLEED_MM);
    default:
      return pngBlob(canvas);
  }
}

export function loadImageBlob(blob: Blob | null): Promise<HTMLImageElement | null> {
  if (!blob) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    image.src = url;
  });
}
