/** **رسومُ «حصّالة الكابتن»** (SPEC §١٤٦) — بطاقةُ الأسبوع وبطاقةُ بلوغ الهدف لحالة واتساب (١٠٨٠×١٩٢٠). **تُرسم في الجهاز** فلا يُرفع
 *  شيء، **ولا تحمل رصيدَه**: المبلغُ الذي يختاره هو للمشاركة (ما وفّره هذا الأسبوع أو هدفٌ بلغه)، والخاناتُ لاتينيّة. */
import { digits } from "@/lib/utils";

const DOWNLOAD = "taxo.tajora.ly/download";

async function fontFamily(): Promise<string> {
  try {
    await document.fonts.ready;
  } catch {
    // يُرسم بخطّ النظام
  }
  return getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
}

function base(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const c = canvas.getContext("2d")!;
  c.direction = "rtl";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const gradient = c.createLinearGradient(0, 0, 1080, 1920);
  gradient.addColorStop(0, "#ff7a45");
  gradient.addColorStop(1, "#c8401a");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1080, 1920);
  return [canvas, c];
}

function footer(c: CanvasRenderingContext2D, font: string) {
  c.fillStyle = "#ffffff";
  c.font = `600 48px ${font}`;
  c.fillText("حمّل TAXO Driver", 540, 1730);
  c.font = `500 40px ${font}`;
  c.direction = "ltr";
  c.fillText(DOWNLOAD, 540, 1800);
  c.direction = "rtl";
}

function bar(c: CanvasRenderingContext2D, progress: number) {
  c.fillStyle = "rgba(255,255,255,0.3)";
  c.fillRect(190, 1180, 700, 36);
  c.fillStyle = "#ffffff";
  const width = Math.round((700 * Math.max(0, Math.min(100, progress))) / 100);
  // من اليمين — العربيّةُ تبدأ من هناك
  c.fillRect(890 - width, 1180, width, 36);
}

/** **بطاقةُ الأسبوع** — «وفّرت هذا الأسبوع» والسلسلة */
export async function drawWeekCard(amount: string, currency: string, streak: number): Promise<HTMLCanvasElement> {
  const font = await fontFamily();
  const [canvas, c] = base();
  c.fillStyle = "#ffffff";
  c.font = `800 96px ${font}`;
  c.fillText("TAXO", 540, 200);
  c.font = `700 72px ${font}`;
  c.fillText("حصّالتي هذا الأسبوع", 540, 560);
  c.font = `800 170px ${font}`;
  c.direction = "ltr";
  c.fillText(digits(amount), 540, 820);
  c.direction = "rtl";
  c.font = `600 64px ${font}`;
  c.fillText(currency, 540, 960);
  if (streak > 0) {
    c.font = `600 56px ${font}`;
    c.fillText(`${digits(String(streak))} أسبوع متتالي 🔥`, 540, 1140);
  }
  c.font = `500 44px ${font}`;
  c.fillText("كل رحلة تقرّبني من هدفي", 540, 1360);
  footer(c, font);
  return canvas;
}

/** **بلغتُ هدفي** — لحالة واتساب */
export async function drawGoalCard(goal: string, target: string, currency: string): Promise<HTMLCanvasElement> {
  const font = await fontFamily();
  const [canvas, c] = base();
  c.fillStyle = "#ffffff";
  c.font = `800 96px ${font}`;
  c.fillText("TAXO", 540, 200);
  c.font = `800 200px ${font}`;
  c.fillText("🏆", 540, 560);
  c.font = `800 88px ${font}`;
  c.fillText("حقّقت هدفي!", 540, 820);
  c.font = `700 64px ${font}`;
  c.fillText(goal, 540, 960, 900);
  c.font = `600 60px ${font}`;
  c.direction = "ltr";
  c.fillText(`${digits(target)} ${currency}`, 540, 1080);
  c.direction = "rtl";
  bar(c, 100);
  c.font = `500 44px ${font}`;
  c.fillText("وفّرتها من رحلاتي مع TAXO", 540, 1360);
  footer(c, font);
  return canvas;
}
