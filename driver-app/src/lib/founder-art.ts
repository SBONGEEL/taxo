/** **قوالبُ «كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٩ الحادي عشر §٢ — دمجُ A وC، SPEC §١٤٩) — **نسختان بايتاً**:
 *  `driver-app/src/lib/founder-art.ts` و`admin-panel/src/lib/founder-art.ts` (`check:storefront-card`)، **فما يحفظه الكابتنُ هو ما تنزّله
 *  اللوحةُ حرفاً** — بلا علامةٍ مائيّة.
 *
 *  * **الأساسُ A**: معدنٌ أسودُ مطفأٌ بخطوط صقلٍ دقيقة، **ونقشٌ بلاتينيّ** بتدرّجٍ ناعم، ونصٌّ قليل. العناوين **Reem Kufi**، والمتن
 *    **IBM Plex Sans Arabic**، والأرقام **Unbounded** (عائلةُ الشعار) — خاناتٌ لاتينيّة.
 *  * **ولمساتُ برتقاليّ TAXO من C وحدَها**: الـX في الشعار، وخطٌّ رفيعٌ تحت الاسم والعنوان، و«#» رقمِ المؤسِّس، وحافّةٌ متوهّجةٌ خفيفة.
 *    **الأسودُ والبلاتينيُّ غالبان.**
 *  * **الختمُ النجميُّ من C في كلِّ قالب** (`drawSeal`، وملفُّه `sealSvg`): نجمةٌ برتقاليّة، دائرةٌ سوداء، X الشعار، «مؤسّس»،
 *    والدولةُ · السنةُ من بيانات الكبتن.
 *  * **التوقيع**: صورةُ «توقيع المالك» إن رُفعت (تُصبغ بلاتينيّاً لتُقرأ على الأسود)، وإلا **خربشةٌ لا تُقرأ** — وتحتها «مالك TAXO» —
 *    **ولا اسمَ مطبوعاً أبداً**.
 *  * **الصورة**: المعتمدةُ وحدَها في حلقةٍ بلاتينيّة، وإلا **حرفٌ أوّل**.
 *  * **والرسمُ حتميّ**: لا عشوائيّةَ بلا بذرةٍ ثابتة، فالقالبُ نفسُه بالبيانات نفسِها يخرج نفسَه في الجهازين.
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

/** أسودُ مطفأ — الأساس */
export const CHARCOAL = "#0B0B0D";
/** بلاتينيٌّ فاتح — النصُّ على الأسود */
export const IVORY = "#ECEDF0";
/** برتقاليُّ TAXO — لمسةٌ لا بطل */
export const ACCENT = "#FF6A2F";
const ACCENT_LIGHT = "#FF8A4C";
const MUTED = "#9A9DA5";
const HAIR = "rgba(220,222,228,0.30)";
const TITLE = '"Reem Kufi", "IBM Plex Sans Arabic", sans-serif';
const BODY = '"IBM Plex Sans Arabic", system-ui, sans-serif';
const BRAND = '"Unbounded", "IBM Plex Sans Arabic", sans-serif';
const LATIN = '"Inter", "IBM Plex Sans Arabic", system-ui, sans-serif';
export const DOWNLOAD = "taxo.tajora.ly/download";
export const VERIFY_BASE = "https://taxo.tajora.ly/verify/";
const COUNTRY: Record<string, string> = { JO: "الأردن", LY: "ليبيا", DZ: "الجزائر" };
const COUNTRY_EN: Record<string, string> = { JO: "JORDAN", LY: "LIBYA", DZ: "ALGERIA" };
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export function countryName(code: string): string {
  return COUNTRY[code] ?? code;
}

function ammanParts(iso: string): Record<string, string> {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Amman", day: "numeric", month: "numeric", year: "numeric" })
    .formatToParts(new Date(iso))
    .reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
}

/** **تاريخُ الاعتماد بتوقيت عمّان** — «8 ديسمبر 2026» بخاناتٍ لاتينيّة، والحسابُ نفسُه في الجهازين. */
export function joinedText(iso: string): string {
  const parts = ammanParts(iso);
  return `${digits(String(Number(parts.day)))} ${MONTHS[Number(parts.month) - 1]} ${digits(parts.year)}`;
}

/** **سنةُ الاعتماد** — لختم «الدولة · السنة» */
function joinedYear(iso: string): string {
  return digits(ammanParts(iso).year);
}

/** **«#7» معزولاً من اليسار** (`LRI … PDI`) — وإلا قلبه السطرُ العربيُّ «7#» */
export function numberText(number: number): string {
  return `⁦#${digits(String(number))}⁩`;
}

/** **الخطوطُ قبل الرسم** — Reem Kufi وPlex وUnbounded؛ وما تعذّر يُرسم بالبديل ولا يُسقط الرسم. */
export async function fontsReady(): Promise<void> {
  const wanted = [
    '700 64px "Reem Kufi"',
    '500 64px "Reem Kufi"',
    '700 40px "IBM Plex Sans Arabic"',
    '500 40px "IBM Plex Sans Arabic"',
    '600 40px "Unbounded"',
    '800 40px "Unbounded"',
  ];
  try {
    await Promise.all(wanted.map((font) => document.fonts.load(font, "كابتن مؤسس TAXO 2026 #")));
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

/** **البلاتين** — تدرّجٌ عموديٌّ بلمعةٍ في الوسط (نقشُ A) */
function platinum(c: CanvasRenderingContext2D, y0: number, y1: number): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#FAFAFB");
  g.addColorStop(0.42, "#B9BCC3");
  g.addColorStop(0.52, "#EDEEF1");
  g.addColorStop(1, "#868A93");
  return g;
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** **المعدنُ الأسود** — تدرّجٌ قُطريٌّ مطفأ، وخطوطُ صقلٍ عموديّةٌ دقيقة، وتوهّجٌ برتقاليٌّ خافتٌ في الزاوية، وحافّةٌ برتقاليّةٌ رفيعة.
 *  `radius` > 0 ⇐ زوايا مدوّرةٌ شفّافة (بطاقةُ الملف). */
function metal(c: CanvasRenderingContext2D, w: number, h: number, radius = 0, edge = true) {
  c.save();
  if (radius > 0) {
    roundRect(c, 0, 0, w, h, radius);
    c.clip();
  }
  const base = c.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, "#1E1E22");
  base.addColorStop(0.48, "#0C0C0E");
  base.addColorStop(1, "#18181B");
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  // خطوطُ الصقل — كلَّ ثلاث نقاطٍ خطٌّ بشفافيّةٍ تكاد لا تُرى
  const step = Math.max(3, Math.round(w / 900));
  c.fillStyle = "rgba(255,255,255,0.022)";
  for (let x = 0; x < w; x += step) c.fillRect(x, 0, 1, h);
  // لمعةٌ علويّة
  const sheen = c.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, "rgba(255,255,255,0.05)");
  sheen.addColorStop(0.35, "rgba(255,255,255,0)");
  c.fillStyle = sheen;
  c.fillRect(0, 0, w, h);
  // التوهّجُ البرتقاليّ — زاويةٌ واحدة، خافت
  const glow = c.createRadialGradient(w, h, 0, w, h, Math.max(w, h) * 0.55);
  glow.addColorStop(0, "rgba(255,106,47,0.16)");
  glow.addColorStop(1, "rgba(255,106,47,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  c.restore();
  if (edge) {
    const lw = Math.max(2, Math.min(w, h) / 320);
    c.save();
    c.strokeStyle = "rgba(255,106,47,0.55)";
    c.shadowColor = "rgba(255,106,47,0.55)";
    c.shadowBlur = lw * 5;
    c.lineWidth = lw;
    if (radius > 0) roundRect(c, lw / 2, lw / 2, w - lw, h - lw, radius - lw / 2);
    else {
      c.beginPath();
      c.rect(lw / 2, lw / 2, w - lw, h - lw);
    }
    c.stroke();
    c.restore();
  }
}

/** **زخرفةُ «غيوش» خافتة** — قطوعٌ ناقصةٌ متّحدةُ المركز، كنقش البطاقات المعدنيّة */
function guilloche(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rings: number, gap: number, alpha = 0.12) {
  c.save();
  c.strokeStyle = `rgba(255,255,255,${alpha})`;
  c.lineWidth = Math.max(0.8, rx / 700);
  for (let i = 0; i < rings; i += 1) {
    c.beginPath();
    c.ellipse(cx, cy, Math.max(1, rx - i * gap), Math.max(1, ry - i * gap * (ry / rx)), 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
}

/** **إطارُ الشهادة** — خطّان بلاتينيّان رفيعان متداخلان */
function hairFrame(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gap: number) {
  c.save();
  c.strokeStyle = "rgba(220,222,228,0.42)";
  c.lineWidth = Math.max(1.5, gap / 6);
  c.strokeRect(x, y, w, h);
  c.strokeStyle = "rgba(220,222,228,0.18)";
  c.strokeRect(x + gap, y + gap, w - gap * 2, h - gap * 2);
  c.restore();
}

/** **خطٌّ برتقاليٌّ رفيع** تحت العنوان والاسم — يتلاشى عند طرفيه */
function orangeRule(c: CanvasRenderingContext2D, x0: number, x1: number, y: number, thick: number) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, "rgba(255,106,47,0)");
  g.addColorStop(0.2, ACCENT);
  g.addColorStop(0.8, ACCENT);
  g.addColorStop(1, "rgba(255,106,47,0)");
  c.fillStyle = g;
  c.fillRect(Math.min(x0, x1), y - thick / 2, Math.abs(x1 - x0), thick);
}

/** **نصٌّ بلاتينيّ** — `align` يحدّد نقطةَ الارتكاز، ويعيد العرضَ المرسوم */
function plat(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  size: number,
  align: CanvasTextAlign = "center",
  maxWidth?: number,
): number {
  c.save();
  c.font = font;
  c.textAlign = align;
  c.fillStyle = platinum(c, y - size * 0.55, y + size * 0.55);
  c.fillText(text, x, y, maxWidth);
  const w = Math.min(c.measureText(text).width, maxWidth ?? Infinity);
  c.restore();
  return w;
}

function plain(c: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "center", maxWidth?: number, ltr = false) {
  c.save();
  c.font = font;
  c.textAlign = align;
  c.fillStyle = color;
  if (ltr) c.direction = "ltr";
  c.fillText(text, x, y, maxWidth);
  c.restore();
}

/** **رقمُ المؤسِّس** — «#» برتقاليّ والخاناتُ بلاتينيّة، Unbounded. `align` = طرفُ الارتكاز. يعيد العرضَ الكلّيّ. */
function founderNumber(c: CanvasRenderingContext2D, number: number, x: number, y: number, size: number, align: "left" | "right" | "center"): number {
  const text = digits(String(number));
  c.save();
  c.direction = "ltr";
  c.textAlign = "left";
  c.font = `600 ${size}px ${BRAND}`;
  const wd = c.measureText(text).width;
  c.font = `600 ${size * 0.62}px ${BRAND}`;
  const wh = c.measureText("#").width;
  const gap = size * 0.06;
  const total = wh + gap + wd;
  const left = align === "left" ? x : align === "right" ? x - total : x - total / 2;
  c.fillStyle = ACCENT;
  c.shadowColor = "rgba(255,106,47,0.45)";
  c.shadowBlur = size * 0.08;
  c.fillText("#", left, y - size * 0.12);
  c.shadowBlur = 0;
  c.font = `600 ${size}px ${BRAND}`;
  c.fillStyle = platinum(c, y - size * 0.5, y + size * 0.5);
  c.fillText(text, left + wh + gap, y);
  c.restore();
  return total;
}

/** **شعارُ TAXO** — «TA» و«O» بلاتينيّان، والـX قضيبان: بلاتينيٌّ وبرتقاليّ (من `Wordmark.tsx`). `x` = المركز. */
function wordmark(c: CanvasRenderingContext2D, x: number, y: number, size: number, align: "center" | "right" | "left" = "center") {
  c.save();
  c.direction = "ltr";
  c.textAlign = "left";
  c.font = `800 ${size}px ${BRAND}`;
  const wTA = c.measureText("TA").width;
  const wO = c.measureText("O").width;
  const xw = size * 0.806;
  const m = size * 0.065;
  const total = wTA + m + xw + m + wO;
  const left = align === "left" ? x : align === "right" ? x - total : x - total / 2;
  const fill = platinum(c, y - size * 0.45, y + size * 0.45);
  c.fillStyle = fill;
  c.fillText("TA", left, y);
  c.fillText("O", left + wTA + m + xw + m, y);
  const cx = left + wTA + m + xw / 2;
  const cy = y - size * 0.02;
  const bar = (angle: number, color: string | CanvasGradient) => {
    c.save();
    c.translate(cx, cy);
    c.rotate(angle);
    c.fillStyle = color;
    roundRect(c, -size / 2, -size * 0.113, size, size * 0.226, size * 0.11);
    c.fill();
    c.restore();
  };
  bar((-50 * Math.PI) / 180, fill);
  bar((50 * Math.PI) / 180, ACCENT);
  c.restore();
}

/** **رؤوسُ النجمة** — ستّةَ عشرَ رأساً (مضلّعُ C)، مقيسةً إلى نصف القطر */
const STAR: [number, number][] = [
  [150, 6], [168, 40], [204, 20], [207, 60], [247, 56], [233, 94], [271, 108], [243, 138], [274, 164], [236, 180], [252, 218], [212, 218],
  [206, 258], [172, 242], [150, 276], [128, 242], [94, 258], [88, 218], [48, 218], [64, 180], [26, 164], [57, 138], [29, 108], [67, 94],
  [53, 56], [93, 60], [96, 20], [132, 40],
];

/** **الختمُ النجميّ** (من C) — نجمةٌ برتقاليّة، دائرةٌ سوداء بحلقةٍ برتقاليّة، X الشعار، «مؤسّس»، والدولةُ · السنة. `r` ≈ نصفُ عرض النجمة. */
export function drawSeal(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, country = "JO", year = "2026") {
  const k = r / 134;
  const ox = cx - 150 * k;
  const oy = cy - 141 * k;
  c.save();
  c.shadowColor = "rgba(0,0,0,0.45)";
  c.shadowBlur = 14 * k;
  c.shadowOffsetY = 4 * k;
  c.beginPath();
  STAR.forEach(([px, py], i) => (i === 0 ? c.moveTo(ox + px * k, oy + py * k) : c.lineTo(ox + px * k, oy + py * k)));
  c.closePath();
  const fill = c.createLinearGradient(cx, cy - r, cx, cy + r);
  fill.addColorStop(0, ACCENT_LIGHT);
  fill.addColorStop(1, ACCENT);
  c.fillStyle = fill;
  c.fill();
  c.restore();
  c.save();
  c.beginPath();
  c.arc(cx, cy, 92 * k, 0, Math.PI * 2);
  c.fillStyle = "#0E0F12";
  c.fill();
  c.beginPath();
  c.arc(cx, cy, 80 * k, 0, Math.PI * 2);
  c.strokeStyle = ACCENT;
  c.lineWidth = 3 * k;
  c.stroke();
  const bar = (angle: number, color: string | CanvasGradient) => {
    c.save();
    c.translate(cx, cy - 23 * k);
    c.rotate(angle);
    c.fillStyle = color;
    roundRect(c, -26 * k, -6.5 * k, 52 * k, 13 * k, 6.5 * k);
    c.fill();
    c.restore();
  };
  bar((-50 * Math.PI) / 180, platinum(c, cy - 50 * k, cy));
  bar((50 * Math.PI) / 180, ACCENT);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.direction = "rtl";
  c.font = `700 ${24 * k}px ${TITLE}`;
  c.fillStyle = "#F4F5F7";
  c.fillText("مؤسِّس", cx, cy + 22 * k);
  c.direction = "ltr";
  c.font = `600 ${10 * k}px ${LATIN}`;
  c.fillStyle = ACCENT_LIGHT;
  const label = `${COUNTRY_EN[country] ?? country} · ${year}`.split("").join(String.fromCharCode(8202));
  c.fillText(label, cx, cy + 47 * k);
  c.restore();
}

/** **ملفُّ الختم** SVG — الشكلُ نفسُه لمن يحتاجه خارج اللوحة */
export function sealSvg(size = 512, country = "JO", year = "2026"): string {
  const points = STAR.map(([x, y]) => `${x},${y}`).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round((size * 280) / 300)}" viewBox="0 0 300 280">
<polygon points="${points}" fill="${ACCENT}"/><circle cx="150" cy="141" r="92" fill="#0E0F12"/>
<circle cx="150" cy="141" r="80" fill="none" stroke="${ACCENT}" stroke-width="3"/>
<g transform="translate(150 118)"><rect x="-26" y="-6.5" width="52" height="13" rx="6.5" fill="#E4E5E8" transform="rotate(-50)"/>
<rect x="-26" y="-6.5" width="52" height="13" rx="6.5" fill="${ACCENT}" transform="rotate(50)"/></g>
<text x="150" y="170" text-anchor="middle" font-family="Reem Kufi, sans-serif" font-weight="700" font-size="24" fill="#F4F5F7">مؤسِّس</text>
<text x="150" y="192" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="10" letter-spacing="2" fill="${ACCENT_LIGHT}">${COUNTRY_EN[country] ?? country} · ${year}</text></svg>`;
}

function sealFor(c: CanvasRenderingContext2D, art: FounderArt, cx: number, cy: number, r: number) {
  drawSeal(c, cx, cy, r, art.country, joinedYear(art.foundedAt));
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

/** **صورةُ التوقيع مصبوغةً بلاتينيّاً** — الحبرُ الداكنُ لا يُقرأ على المعدن الأسود */
function tintedSignature(image: HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const [canvas, c] = canvasOf(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = "#D7D9DE";
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** **التوقيعُ وتحتَه «مالك TAXO»** */
function signatureBlock(c: CanvasRenderingContext2D, art: FounderArt, x: number, y: number, w: number) {
  if (art.signature) {
    const ratio = art.signature.naturalHeight / Math.max(1, art.signature.naturalWidth);
    const h = Math.min(w * ratio, w * 0.45);
    const sw = h / ratio;
    c.drawImage(tintedSignature(art.signature, sw, h), x - sw / 2, y - h / 2, sw, h);
  } else {
    scribble(c, x, y, w, "#C9CCD3");
  }
  c.save();
  c.strokeStyle = HAIR;
  c.lineWidth = Math.max(1.5, w / 250);
  c.beginPath();
  c.moveTo(x - w * 0.5, y + w * 0.22);
  c.lineTo(x + w * 0.5, y + w * 0.22);
  c.stroke();
  c.restore();
  plain(c, "مالك TAXO", x, y + w * 0.33, `500 ${w * 0.1}px ${BODY}`, MUTED);
}

/** **الصورةُ في حلقةٍ بلاتينيّة، أو الحرفُ الأوّل منقوشاً** */
function portrait(c: CanvasRenderingContext2D, art: FounderArt, cx: number, cy: number, r: number) {
  c.save();
  c.beginPath();
  c.arc(cx, cy, r * 1.06, 0, Math.PI * 2);
  c.fillStyle = platinum(c, cy - r, cy + r);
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
    bg.addColorStop(0, "#26262B");
    bg.addColorStop(1, "#111114");
    c.fillStyle = bg;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.font = `600 ${r * 0.95}px ${BODY}`;
    c.textAlign = "center";
    c.fillStyle = platinum(c, cy - r * 0.5, cy + r * 0.5);
    c.fillText(art.name.trim().charAt(0) || "T", cx, cy + r * 0.04);
  }
  c.restore();
}

function metaLine(art: FounderArt): string {
  return `${countryName(art.country)} · ${joinedText(art.foundedAt)}`;
}

/** **حروفٌ لاتينيّةٌ متباعدة** — «FOUNDING CAPTAIN» */
function spaced(text: string): string {
  return text.split("").join(String.fromCharCode(8202, 8202));
}

/** **بطاقةُ المشاركة** — ١٠٨٠×١٩٢٠ (الحالة) أو ١٠٨٠×١٣٥٠ (منشور) */
export async function drawShareCard(art: FounderArt, format: "story" | "post"): Promise<HTMLCanvasElement> {
  await fontsReady();
  const story = format === "story";
  const W = 1080;
  const H = story ? 1920 : 1350;
  const [canvas, c] = canvasOf(W, H);
  metal(c, W, H);
  guilloche(c, W * 0.85, H * 1.02, 980, 700, 9, 26, 0.09);
  hairFrame(c, 44, 44, W - 88, H - 88, 12);
  const y = story
    ? { mark: 190, kind: 262, photo: 520, title: 800, number: 960, name: 1120, meta: 1205, seal: 1450, line: 1660, cta: 1730, url: 1795 }
    : { mark: 132, kind: 186, photo: 345, title: 540, number: 660, name: 780, meta: 845, seal: 1035, line: 1170, cta: 1215, url: 1265 };
  const k = story ? 1 : 0.72;
  wordmark(c, W / 2, y.mark, Math.round(64 * k + 6));
  plain(c, spaced("FOUNDING CAPTAIN"), W / 2, y.kind, `600 ${Math.round(22 * k + 4)}px ${LATIN}`, MUTED, "center", undefined, true);
  portrait(c, art, W / 2, y.photo, Math.round(180 * k));
  const tw = plat(c, "كابتن مؤسِّس", W / 2, y.title, `700 ${Math.round(92 * k + 6)}px ${TITLE}`, Math.round(92 * k + 6));
  orangeRule(c, W / 2 - tw / 2 - 20, W / 2 + tw / 2 + 20, y.title + Math.round(62 * k + 6), Math.max(3, 4 * k));
  founderNumber(c, art.number, W / 2, y.number + 10, Math.round(170 * k + 16), "center");
  const nw = plat(c, art.name, W / 2, y.name, `700 ${Math.round(62 * k + 6)}px ${BODY}`, Math.round(62 * k + 6), "center", 880);
  orangeRule(c, W / 2 - nw / 2, W / 2 + nw / 2, y.name + Math.round(48 * k + 4), Math.max(2, 3 * k));
  plain(c, metaLine(art), W / 2, y.meta, `500 ${Math.round(36 * k + 4)}px ${BODY}`, MUTED, "center", 880);
  sealFor(c, art, 300, y.seal, story ? 150 : 108);
  signatureBlock(c, art, 780, y.seal - 20, story ? 300 : 230);
  c.fillStyle = HAIR;
  c.fillRect(220, y.line, 640, 1.5);
  plat(c, "حمّل TAXO Driver", W / 2, y.cta, `600 ${story ? 44 : 32}px ${BODY}`, story ? 44 : 32);
  plain(c, DOWNLOAD, W / 2, y.url, `500 ${story ? 34 : 26}px ${LATIN}`, ACCENT_LIGHT, "center", undefined, true);
  return canvas;
}

/** **بطاقةُ الملفّ** — ١٠٨٠×٦٤٠ بزوايا مدوّرة: تخطيطُ A (الشعارُ أعلى اليمين، الرقمُ كبيراً، الاسمُ أسفلاً، الصورةُ والختمُ يساراً) */
export async function drawProfileCard(art: FounderArt): Promise<HTMLCanvasElement> {
  await fontsReady();
  const W = 1080;
  const H = 640;
  const [canvas, c] = canvasOf(W, H);
  metal(c, W, H, 46);
  c.save();
  roundRect(c, 0, 0, W, H, 46);
  c.clip();
  guilloche(c, 850, 750, 560, 400, 7, 26, 0.13);
  c.restore();
  const R = W - 64;
  wordmark(c, R, 86, 44, "right");
  plat(c, "كابتن مؤسِّس", R, 172, `700 46px ${TITLE}`, 46, "right");
  orangeRule(c, R - 150, R + 4, 214, 4);
  founderNumber(c, art.number, R, 330, 150, "right");
  const nw = plat(c, art.name, R, 470, `700 48px ${BODY}`, 48, "right", 560);
  orangeRule(c, R - nw - 10, R + 4, 510, 3);
  plain(c, metaLine(art), R, 562, `500 28px ${BODY}`, MUTED, "right", 600);
  portrait(c, art, 210, 205, 104);
  plain(c, spaced("FOUNDING CAPTAIN"), 210, 352, `600 17px ${LATIN}`, MUTED, "center", undefined, true);
  sealFor(c, art, 210, 490, 104);
  return canvas;
}

function qrInto(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  c.save();
  roundRect(c, x - size * 0.04, y - size * 0.04, size * 1.08, size * 1.08, size * 0.07);
  c.fillStyle = platinum(c, y, y + size);
  c.fill();
  c.fillStyle = "#F4F5F7";
  c.fillRect(x, y, size, size);
  c.fillStyle = "#101012";
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (qr.modules.get(row, col)) c.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  c.restore();
}

/** **الرقمُ التسلسليّ** — الدولةُ والرقمُ ورمزُ الشهادة */
export function serialText(art: FounderArt): string {
  return `TX-${art.country}-${String(art.number).padStart(4, "0")}-${art.code ?? ""}`;
}

/** **الشهادة** — A4 أفقيّة (٢٤٨٠×١٧٥٤ ≈ ٢١٢ نقطة/بوصة)، معدنٌ أسودُ بإطارٍ بلاتينيٍّ مزدوج، ورقمٌ تسلسليّ وQR إلى صفحة التحقّق */
export async function drawCertificate(art: FounderArt): Promise<HTMLCanvasElement> {
  await fontsReady();
  const W = 2480;
  const H = 1754;
  const [canvas, c] = canvasOf(W, H);
  metal(c, W, H);
  guilloche(c, W / 2, H / 2, 820, 820, 5, 50, 0.07);
  hairFrame(c, 64, 64, W - 128, H - 128, 22);
  wordmark(c, W / 2, 230, 74);
  const tw = plat(c, "شهادةُ كابتنٍ مؤسِّس", W / 2, 400, `700 128px ${TITLE}`, 128);
  orangeRule(c, W / 2 - tw / 2 - 30, W / 2 + tw / 2 + 30, 492, 5);
  plain(c, spaced("FOUNDING CAPTAIN CERTIFICATE"), W / 2, 556, `600 34px ${LATIN}`, MUTED, "center", undefined, true);
  plain(c, "تشهد TAXO بأنّ", W / 2, 660, `500 52px ${BODY}`, "#B2B5BC");
  const nw = plat(c, art.name, W / 2, 790, `700 140px ${BODY}`, 140, "center", 1800);
  orangeRule(c, W / 2 - nw / 2, W / 2 + nw / 2, 890, 4);
  // «هو الكابتنُ المؤسِّسُ رقم #12 في الأردن» — الرقمُ بخطّه و«#» برتقاليّ
  c.save();
  c.font = `500 58px ${BODY}`;
  const before = "هو الكابتنُ المؤسِّسُ رقم";
  const after = `في ${countryName(art.country)}`;
  const wb = c.measureText(before).width;
  const wa = c.measureText(after).width;
  c.font = `600 66px ${BRAND}`;
  const wn = c.measureText(`#${digits(String(art.number))}`).width + 66 * 0.06;
  const gap = 28;
  const total = wb + gap + wn + gap + wa;
  const right = W / 2 + total / 2;
  plain(c, before, right, 1000, `500 58px ${BODY}`, "#C8CAD0", "right");
  founderNumber(c, art.number, right - wb - gap, 1004, 66, "right");
  plain(c, after, right - wb - gap - wn - gap, 1000, `500 58px ${BODY}`, "#C8CAD0", "right");
  c.restore();
  plain(c, `اعتُمد في ${joinedText(art.foundedAt)} · من أوائل الكباتن الذين بُنيت عليهم TAXO`, W / 2, 1098, `400 42px ${BODY}`, MUTED, "center", 1900);

  sealFor(c, art, W / 2, 1360, 190);
  signatureBlock(c, art, 600, 1340, 400);
  if (art.code) {
    qrInto(c, VERIFY_BASE + art.code, 1770, 1200, 250);
    plain(c, "تحقّق من الشهادة", 1895, 1500, `500 32px ${BODY}`, MUTED);
    plain(c, `taxo.tajora.ly/verify/${art.code}`, 1895, 1544, `400 24px ${LATIN}`, MUTED, "center", undefined, true);
    plain(c, "الرقم التسلسلي", W / 2, 1600, `500 30px ${BODY}`, MUTED);
    c.save();
    c.font = `600 34px ${LATIN}`;
    c.direction = "ltr";
    c.textAlign = "center";
    c.fillStyle = platinum(c, 1625, 1665);
    c.fillText(serialText(art), W / 2, 1645);
    c.restore();
  }
  return canvas;
}

/** **مقاسا الملصق** — سم، والهامشُ الخارجيّ (`bleed`) ٣ مم */
export const STICKER_SIZES = { large: { w: 50, h: 17, ppcm: 60 }, small: { w: 30, h: 10, ppcm: 80 } } as const;
export const BLEED_MM = 3;

/** **ملصقُ الزجاج** — تخطيطُ A: العنوانُ يميناً والرقمُ يساراً والختمُ بينهما؛ بالهامش الخارجيّ للطباعة (`bleed`) أو بلا هامش (PNG) */
export async function drawSticker(art: FounderArt, size: keyof typeof STICKER_SIZES, bleed: boolean): Promise<HTMLCanvasElement> {
  await fontsReady();
  const spec = STICKER_SIZES[size];
  const b = bleed ? Math.round((BLEED_MM / 10) * spec.ppcm) : 0;
  const W = Math.round(spec.w * spec.ppcm);
  const H = Math.round(spec.h * spec.ppcm);
  const [canvas, c] = canvasOf(W + b * 2, H + b * 2);
  metal(c, W + b * 2, H + b * 2, 0, false);
  c.translate(b, b);
  const safe = H * 0.07;
  // الحافّةُ البرتقاليّةُ داخل خطِّ القصّ — لا تُقطع
  c.save();
  c.strokeStyle = "rgba(255,106,47,0.55)";
  c.shadowColor = "rgba(255,106,47,0.5)";
  c.shadowBlur = H * 0.02;
  c.lineWidth = Math.max(2, H / 260);
  roundRect(c, safe * 0.5, safe * 0.5, W - safe, H - safe, H * 0.06);
  c.stroke();
  c.restore();
  guilloche(c, W * 0.85, H * 1.25, W * 0.45, H * 1.05, 6, H * 0.05, 0.1);
  const R = W - safe * 2.2;
  const tw = plat(c, "كابتن مؤسِّس", R, H * 0.3, `700 ${Math.round(H * 0.2)}px ${TITLE}`, H * 0.2, "right", W * 0.36);
  plain(c, spaced("FOUNDING CAPTAIN"), R, H * 0.5, `600 ${Math.round(H * 0.052)}px ${LATIN}`, MUTED, "right", undefined, true);
  orangeRule(c, R - Math.max(tw, W * 0.2), R + 4, H * 0.6, Math.max(3, H * 0.008));
  wordmark(c, R, H * 0.76, H * 0.11, "right");
  sealFor(c, art, W * 0.47, H / 2, H * 0.28);
  // الرقمُ يُصغَّر حتى يسعه ثلثُ العرض — فلا يبلغ الختمَ رقمٌ من ثلاث خانات
  c.font = `600 ${Math.round(H * 0.4)}px ${BRAND}`;
  const probe = c.measureText(`#${digits(String(art.number))}`).width;
  const numberSize = Math.round(H * 0.4 * Math.min(1, (W * 0.3) / Math.max(1, probe)));
  founderNumber(c, art.number, safe * 2.4, H * 0.54, numberSize, "left");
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
