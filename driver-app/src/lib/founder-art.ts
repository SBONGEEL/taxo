/** **رسومُ «كابتن مؤسِّس»** (SPEC §١٤٤/٦–٧ و١٣) — بطاقةُ الحالة (١٠٨٠×١٩٢٠) والشهادة (٢٠٠٠×١٤١٤) وملصقُ الزجاج الخلفيّ (٣٠٠٠×١٠٠٠ —
 *  ٥٠×١٧ سم تقريباً بدقّة ١٥٠ نقطة). **تُرسم في الجهاز من بيانات صاحبها** فلا تُرفع صورتُه ولا اسمُه إلى أيِّ مكان.
 *  والخانات لاتينيّة (`digits`)، والنصُّ من اليمين (`direction = "rtl"`)، والخطُّ خطُّ التطبيق بعد تحميله. */
import { digits } from "@/lib/utils";

export type FounderArt = {
  name: string;
  number: number;
  /** تاريخُ الانضمام مكتوباً */
  joined: string;
  photo: HTMLImageElement | null;
  year: number;
};

const ACCENT = "#f05a28";
const GOLD = "#d4a21a";
const INK = "#1b1208";
const DOWNLOAD = "taxo.tajora.ly/download";

async function fontFamily(): Promise<string> {
  try {
    await document.fonts.ready;
  } catch {
    // لا شيء — يُرسم بخطّ النظام
  }
  return getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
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

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

function photoCircle(context: CanvasRenderingContext2D, art: FounderArt, cx: number, cy: number, radius: number, font: string) {
  context.save();
  context.beginPath();
  context.arc(cx, cy, radius + 10, 0, Math.PI * 2);
  context.fillStyle = GOLD;
  context.fill();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.clip();
  if (art.photo) {
    const side = Math.min(art.photo.naturalWidth, art.photo.naturalHeight);
    context.drawImage(
      art.photo,
      (art.photo.naturalWidth - side) / 2,
      (art.photo.naturalHeight - side) / 2,
      side,
      side,
      cx - radius,
      cy - radius,
      radius * 2,
      radius * 2,
    );
  } else {
    context.fillStyle = "#fff3ec";
    context.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    context.fillStyle = ACCENT;
    context.font = `700 ${radius}px ${font}`;
    context.fillText(art.name.trim().charAt(0) || "T", cx, cy);
  }
  context.restore();
}

function seal(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number, font: string) {
  context.save();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.strokeStyle = GOLD;
  context.lineWidth = radius * 0.08;
  context.stroke();
  context.beginPath();
  context.arc(cx, cy, radius * 0.82, 0, Math.PI * 2);
  context.lineWidth = radius * 0.03;
  context.stroke();
  context.fillStyle = GOLD;
  context.font = `700 ${radius * 0.32}px ${font}`;
  context.fillText("TAXO", cx, cy - radius * 0.18);
  context.font = `600 ${radius * 0.2}px ${font}`;
  context.fillText("معتمد", cx, cy + radius * 0.22);
  context.restore();
}

function badgeText(art: FounderArt): string {
  return `كابتن مؤسِّس #${digits(String(art.number))}`;
}

/** **بطاقةُ الحالة** (واتساب) — خلفيّةُ العلامة، الصورةُ بحلقةٍ ذهبيّة، الاسمُ والرقمُ والتاريخ، الختمُ وسطرُ التوقيع، ورابطُ التحميل */
export async function drawFounderCard(art: FounderArt): Promise<HTMLCanvasElement> {
  const font = await fontFamily();
  const [canvas, c] = canvasOf(1080, 1920);
  const gradient = c.createLinearGradient(0, 0, 1080, 1920);
  gradient.addColorStop(0, "#ff7a45");
  gradient.addColorStop(1, "#c8401a");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1080, 1920);

  c.fillStyle = "#ffffff";
  c.font = `800 96px ${font}`;
  c.fillText("TAXO", 540, 170);

  roundRect(c, 90, 300, 900, 1320, 56);
  c.fillStyle = "#ffffff";
  c.fill();

  photoCircle(c, art, 540, 560, 190, font);
  c.fillStyle = INK;
  c.font = `700 72px ${font}`;
  c.fillText(art.name, 540, 850, 820);

  roundRect(c, 250, 920, 580, 110, 55);
  c.fillStyle = GOLD;
  c.fill();
  c.fillStyle = "#ffffff";
  c.font = `800 58px ${font}`;
  c.fillText(badgeText(art), 540, 976, 540);

  c.fillStyle = "#6b5a4c";
  c.font = `500 44px ${font}`;
  c.fillText(`انضمّ ${art.joined}${art.year >= 2 ? ` · سنة ${digits(String(art.year))}` : ""}`, 540, 1100, 820);

  seal(c, 540, 1300, 120, font);
  c.strokeStyle = "#d9cfc6";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(300, 1500);
  c.lineTo(780, 1500);
  c.stroke();
  c.fillStyle = "#6b5a4c";
  c.font = `italic 500 40px ${font}`;
  c.fillText("محمد السعيدات · مؤسِّس TAXO", 540, 1550, 820);

  c.fillStyle = "#ffffff";
  c.font = `600 48px ${font}`;
  c.fillText("حمّل TAXO Driver", 540, 1730);
  c.font = `500 40px ${font}`;
  c.direction = "ltr";
  c.fillText(DOWNLOAD, 540, 1800);
  return canvas;
}

/** **الشهادة** — أفقيّةٌ بإطارٍ ذهبيّ */
export async function drawCertificate(art: FounderArt): Promise<HTMLCanvasElement> {
  const font = await fontFamily();
  const [canvas, c] = canvasOf(2000, 1414);
  c.fillStyle = "#fffaf5";
  c.fillRect(0, 0, 2000, 1414);
  c.strokeStyle = GOLD;
  c.lineWidth = 18;
  c.strokeRect(50, 50, 1900, 1314);
  c.lineWidth = 4;
  c.strokeRect(90, 90, 1820, 1234);

  c.fillStyle = ACCENT;
  c.font = `800 90px ${font}`;
  c.fillText("TAXO", 1000, 220);
  c.fillStyle = INK;
  c.font = `700 100px ${font}`;
  c.fillText("شهادة كابتن مؤسِّس", 1000, 380);
  c.font = `500 52px ${font}`;
  c.fillStyle = "#6b5a4c";
  c.fillText("تشهد TAXO بأنّ", 1000, 510);
  c.fillStyle = INK;
  c.font = `800 110px ${font}`;
  c.fillText(art.name, 1000, 650, 1600);
  c.fillStyle = GOLD;
  c.font = `800 80px ${font}`;
  c.fillText(badgeText(art), 1000, 800);
  c.fillStyle = "#6b5a4c";
  c.font = `500 50px ${font}`;
  c.fillText(`من أوائل كباتن TAXO — انضمّ ${art.joined}`, 1000, 910, 1600);

  seal(c, 1550, 1110, 140, font);
  c.strokeStyle = "#cbb9a8";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(280, 1120);
  c.lineTo(820, 1120);
  c.stroke();
  c.fillStyle = "#6b5a4c";
  c.font = `italic 500 44px ${font}`;
  c.fillText("محمد السعيدات · مؤسِّس TAXO", 550, 1180, 640);
  c.font = `700 46px ${font}`;
  c.fillStyle = INK;
  c.fillText("معتمد من TAXO", 550, 1060);
  return canvas;
}

/** **ملصقُ الزجاج الخلفيّ** — جاهزٌ للطباعة (٣٠٠٠×١٠٠٠)؛ والطباعةُ قرارُ المالك */
export async function drawSticker(number: number): Promise<HTMLCanvasElement> {
  const font = await fontFamily();
  const [canvas, c] = canvasOf(3000, 1000);
  roundRect(c, 0, 0, 3000, 1000, 120);
  c.fillStyle = ACCENT;
  c.fill();
  roundRect(c, 60, 60, 2880, 880, 90);
  c.strokeStyle = GOLD;
  c.lineWidth = 24;
  c.stroke();
  c.fillStyle = "#ffffff";
  c.font = `800 260px ${font}`;
  c.fillText("TAXO", 2420, 500);
  c.font = `800 230px ${font}`;
  c.fillText(`كابتن مؤسِّس #${digits(String(number))}`, 1180, 430, 1900);
  c.font = `600 110px ${font}`;
  c.fillStyle = "#ffe9a8";
  c.fillText("من أوائل كباتن TAXO", 1180, 700, 1900);
  return canvas;
}

export function pngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png"))), "image/png"));
}
