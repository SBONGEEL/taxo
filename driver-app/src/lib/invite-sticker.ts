/** **ملصقُ السيارة صورةً** (أمرُ المالك ٢٠٢٦-١٢-٢٢ البند ٢، لوحةُ Claude Design `7yu6tAsj1W5fLAuNkpsQrY` — «Main»، وافق عليها المالك).
 *
 * **التخطيطُ نفسُه الذي يرسمه الـPDF في الخلفية** (`backend/app/services/invite_sticker.py`) بالمليمتر — A5 عموديٌّ بعشر نقاطٍ للمليمتر
 * (1480×2100) فيُطبع صافياً. **والنصُّ على الجمر حبرٌ داكنٌ دائماً** في الفاتح والداكن. **ولا وعدَ بخصمٍ ولا بمبلغ**: العرضُ قرارُ المالك.
 *
 * والمتصفّحُ يشكّل العربيّةَ بنفسه، فالصورةُ تُرسم هنا لا في الخلفية (Pillow بلا محرّك تشكيل).
 */
import QRCode from "qrcode";

import type { CountryCode } from "@/api/types";

const K = 10; // نقطةٌ لكلِّ مليمتر
const W = 148;
const H = 210;
const PT = 0.3528; // مليمترُ النقطة الطباعيّة
const EMBER = "#f05a28";
const INK = "#14161a";
const UI = '"Readex Pro", "IBM Plex Sans Arabic", system-ui, sans-serif';
const BRAND = '"Unbounded", "Readex Pro", system-ui, sans-serif';

/** الفاتحُ والداكنُ من `taxo2/tokens.css` — كـ`THEMES` في الخلفية حرفاً */
const THEMES = {
  light: { bg: "#f4f1ea", text: INK, muted: "#5c5a55", line: "#e0dad0", accent: "#ad3b0b", soft: "#fde6db" },
  dark: { bg: "#191b20", text: "#f2efe8", muted: "#b9bbbf", line: "#3a3e46", accent: "#ff8a5c", soft: "#3d2719" },
} as const;

export type StickerTheme = keyof typeof THEMES;

const HEADLINE = "ركبت معي؟";
const LINES = ["امسح الكود ونزّل TAXO،", "وخلّي مشوارك الجاي معي"];
const STEPS = ["وجّه كاميرا جوّالك عالكود", "نزّل التطبيق — كودي بينكتب لحاله", "اطلب مشوارك من وين ما كنت"];
/** **بدولة الكابتن** — نسخةُ `invite_sticker.FOOTS` في الخلفيّة */
const FOOTS: Record<CountryCode, string> = {
  JO: "تطبيق الرحلات في الأردن",
  LY: "تطبيق الرحلات في ليبيا",
  DZ: "تطبيق الرحلات في الجزائر",
};

export interface StickerInput {
  name: string;
  code: string;
  url: string;
  country: CountryCode;
  city?: string | null;
}

function font(weight: number, pt: number, family = UI): string {
  return `${weight} ${pt * PT * K}px ${family}`;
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

/** نصٌّ في «خليّة» بالمليمتر كـ`pdf.cell` — يُوسَّط عموديّاً، ويُحاذى يميناً أو يساراً أو وسطاً */
function cell(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  align: "right" | "left" | "center",
  rtl = true,
) {
  c.save();
  c.direction = rtl ? "rtl" : "ltr";
  c.textAlign = align;
  c.textBaseline = "middle";
  const at = align === "right" ? x + w : align === "left" ? x : x + w / 2;
  c.fillText(text, at * K, (y + h / 2) * K, w * K);
  c.restore();
}

/** **«TA» ثمّ الـX قضيبان ثمّ «O»** — نسبُ `taxo2/Wordmark.tsx` (حرفٌ ٣١ ⇐ صندوقُ X ‏٢٥×٢٤ وقضيبٌ ٣١×٧) */
function wordmark(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  const k = size / 31;
  c.save();
  c.direction = "ltr";
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.font = font(800, size, BRAND);
  c.fillStyle = color;
  const cap = size * PT * 0.72;
  const mid = (y + cap * 0.7) * K;
  c.fillText("TA", x * K, mid);
  const ta = c.measureText("TA").width / K;
  const boxW = 25 * k * PT;
  const cx = x + ta + 2 * k * PT + boxW / 2;
  const barW = 31 * k * PT;
  const barH = 7 * k * PT;
  for (const [angle, fill] of [[-50, color], [50, EMBER]] as const) {
    c.save();
    c.translate(cx * K, mid);
    c.rotate((angle * Math.PI) / 180);
    c.fillStyle = fill;
    roundRect(c, (-barW / 2) * K, (-barH / 2) * K, barW * K, barH * K, (barH / 2) * K);
    c.fill();
    c.restore();
  }
  c.fillText("O", (x + ta + 4 * k * PT + boxW) * K, mid);
  c.restore();
}

function qr(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  const code = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = code.modules.size;
  const cellSize = (size * K) / n;
  c.fillStyle = INK;
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (code.modules.get(row, col)) {
        c.fillRect(x * K + col * cellSize, y * K + row * cellSize, Math.ceil(cellSize), Math.ceil(cellSize));
      }
    }
  }
}

/** **الخطوطُ قبل الرسم** — وما تعذّر يُرسم بالبديل ولا يُسقط الرسم */
async function fontsReady(): Promise<void> {
  try {
    await Promise.all(
      ['700 40px "Readex Pro"', '500 40px "Readex Pro"', '800 40px "Unbounded"'].map((f) => document.fonts.load(f, "ركبت TAXO 2")),
    );
    await document.fonts.ready;
  } catch {
    // يُرسم بالبديل
  }
}

export async function stickerPng(input: StickerInput, theme: StickerTheme = "light"): Promise<Blob> {
  await fontsReady();
  const t = THEMES[theme];
  const canvas = document.createElement("canvas");
  canvas.width = W * K;
  canvas.height = H * K;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  const margin = 11;
  const inner = W - 2 * margin;

  c.fillStyle = t.bg;
  c.fillRect(0, 0, canvas.width, canvas.height);
  wordmark(c, margin, 11, 30, t.text);

  if (input.city) {
    c.font = font(700, 9);
    const chip = c.measureText(input.city).width / K + 8;
    c.strokeStyle = t.line;
    c.lineWidth = 0.5 * K;
    roundRect(c, (W - margin - chip) * K, 13 * K, chip * K, 8 * K, 4 * K);
    c.stroke();
    c.fillStyle = t.muted;
    cell(c, input.city, W - margin - chip, 13, chip, 8, "center");
  }

  c.fillStyle = t.text;
  c.font = font(700, 30);
  cell(c, HEADLINE, margin, 32, inner, 15, "right");
  c.fillStyle = t.accent;
  c.font = font(700, 17);
  LINES.forEach((line, index) => cell(c, line, margin, 49 + index * 9.5, inner, 9, "right"));

  const panelY = 74;
  const panelH = 64;
  c.fillStyle = EMBER;
  roundRect(c, margin * K, panelY * K, inner * K, panelH * K, 6 * K);
  c.fill();
  const box = 54;
  const qrX = W - margin - 5 - box;
  c.fillStyle = "#ffffff";
  roundRect(c, qrX * K, (panelY + 5) * K, box * K, box * K, 4 * K);
  c.fill();
  qr(c, input.url, qrX + 4, panelY + 9, box - 8);

  // **النصُّ على الجمر حبرٌ داكنٌ دائماً**
  const textW = qrX - margin - 9;
  c.fillStyle = INK;
  c.font = font(500, 10);
  cell(c, "كابتنك", margin + 4, panelY + 8, textW, 6, "right");
  c.font = font(700, 15);
  cell(c, input.name || "—", margin + 4, panelY + 15, textW, 15, "right");
  c.font = font(500, 8.5);
  cell(c, "أو اكتب كودي وأنت بتسجّل:", margin + 4, panelY + 36, textW, 6, "right");
  c.font = font(700, 15);
  c.save();
  (c as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${1.2 * K}px`;
  cell(c, input.code, margin + 4, panelY + 44, textW, 9, "right", false);
  c.restore();

  const stepsY = panelY + panelH + 9;
  STEPS.forEach((step, index) => {
    const y = stepsY + index * 11;
    c.fillStyle = t.soft;
    c.beginPath();
    c.arc((W - margin - 4.5) * K, (y + 4.5) * K, 4.5 * K, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = t.accent;
    c.font = font(700, 11);
    cell(c, String(index + 1), W - margin - 9, y, 9, 9, "center", false);
    c.fillStyle = t.text;
    c.font = font(500, 11.5);
    cell(c, step, margin, y, inner - 13, 9, "right");
  });

  c.strokeStyle = t.line;
  c.lineWidth = 0.5 * K;
  c.beginPath();
  c.moveTo(margin * K, (H - 19) * K);
  c.lineTo((W - margin) * K, (H - 19) * K);
  c.stroke();
  c.fillStyle = t.muted;
  c.font = font(500, 9);
  cell(c, FOOTS[input.country], margin + inner / 2, H - 16, inner / 2, 8, "right");
  c.font = font(700, 9);
  cell(c, input.url.replace(/^https:\/\//, ""), margin, H - 16, inner / 2, 8, "left", false);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png"))), "image/png"),
  );
}

/** **QR الرابط للشاشة** — SVG في `data:` يُرسم بـ`<img>` (لا HTML يُحقن في الصفحة) */
export async function qrSvg(url: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0, color: { dark: INK, light: "#ffffff" } });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
