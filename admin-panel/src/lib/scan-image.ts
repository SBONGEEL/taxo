/** **ما يحسبه ماسحُ الوثائق** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٢) — بلا مكتبة، في المتصفّح وحدَه، فلا تخرج صورةُ الوثيقة إلا إلى باب الرفع.
 *
 * * `warp` — **تسويةُ المنظور**: الزوايا الأربع التي سحبها المشرفُ تصير مستطيلاً (تحويلٌ إسقاطيٌّ بثماني معادلات، وعيّنةٌ ثنائيّةُ الخطّ).
 * * `enhance` — **تحسينُ القراءة**: مدُّ السطوع بين المئين ٢ و٩٨ (ظلُّ الغرفة يذهب والألوانُ تبقى — الهويّةُ ملوّنةٌ في المراجعة).
 * * `toPdf` — **صفحاتٌ عدّة في ملفٍّ واحد**: PDF يُكتب بايتاً بايتاً، كلُّ صفحةٍ صورةُ JPEG كما هي (`DCTDecode`) — والخادمُ يعرفه بتوقيعه `%PDF-`. */

export interface Point {
  x: number;
  y: number;
}

const MAX_SIDE = 1800;

/** حلُّ ٨×٨ بالحذف الغاوسيّ — ما يكفي لتحويلٍ إسقاطيٍّ واحد */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const p = m[col][col] || 1e-12;
    for (let c = col; c <= n; c++) m[col][c] /= p;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col];
      if (f === 0) continue;
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row) => row[n]);
}

/** التحويلُ من مستطيل الوجهة (عرض×ارتفاع) إلى رباعيّ المصدر */
function homography(w: number, h: number, quad: Point[]): number[] {
  const dst = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i];
    const { x: u, y: v } = quad[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(a, b), 1];
}

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

/** **الرباعيُّ مستطيلاً** — `quad` بإحداثيّات الصورة وبترتيب: أعلى يسار، أعلى يمين، أسفل يمين، أسفل يسار */
export function warp(source: HTMLCanvasElement, quad: Point[]): HTMLCanvasElement {
  let w = Math.round((dist(quad[0], quad[1]) + dist(quad[3], quad[2])) / 2);
  let h = Math.round((dist(quad[0], quad[3]) + dist(quad[1], quad[2])) / 2);
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));
  const H = homography(w, h, quad);
  const src = source.getContext("2d")!.getImageData(0, 0, source.width, source.height);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d")!;
  const dst = ctx.createImageData(w, h);
  const sw = source.width;
  const sh = source.height;
  const s = src.data;
  const d = dst.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const z = H[6] * x + H[7] * y + H[8];
      const u = (H[0] * x + H[1] * y + H[2]) / z;
      const v = (H[3] * x + H[4] * y + H[5]) / z;
      const x0 = Math.min(sw - 2, Math.max(0, Math.floor(u)));
      const y0 = Math.min(sh - 2, Math.max(0, Math.floor(v)));
      const fx = Math.min(1, Math.max(0, u - x0));
      const fy = Math.min(1, Math.max(0, v - y0));
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c] * (1 - fx) + s[i10 + c] * fx;
        const bottom = s[i01 + c] * (1 - fx) + s[i11 + c] * fx;
        d[o + c] = top * (1 - fy) + bottom * fy;
      }
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(dst, 0, 0);
  return out;
}

/** **مدُّ السطوع** بين المئين ٢ و٩٨ — في المكان */
export function enhance(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
  const total = d.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]) < total * 0.02; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]) < total * 0.02; hi--);
  if (hi - lo < 16) return;
  const k = 255 / (hi - lo);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = (v - lo) * k;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }
  ctx.putImageData(img, 0, 0);
}

/** صورةٌ من ملفّ الكاميرا إلى لوحٍ بأطولِ ضلعٍ ٢٤٠٠ — ومع التدوير إن طُلب */
export async function loadCanvas(file: Blob, quarterTurns = 0): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  return rotate(drawn(bitmap, w, h), quarterTurns);
}

function drawn(image: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(image, 0, 0, w, h);
  return c;
}

export function rotate(canvas: HTMLCanvasElement, quarterTurns: number): HTMLCanvasElement {
  const turns = ((quarterTurns % 4) + 4) % 4;
  if (turns === 0) return canvas;
  const c = document.createElement("canvas");
  c.width = turns % 2 ? canvas.height : canvas.width;
  c.height = turns % 2 ? canvas.width : canvas.height;
  const ctx = c.getContext("2d")!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return c;
}

export function jpeg(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", quality),
  );
}

/** **PDF من صور JPEG** — صفحةٌ لكلِّ صورة بمقاسها على ١٥٠ نقطةً في البوصة */
export async function toPdf(pages: { blob: Blob; width: number; height: number }[]): Promise<Blob> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: Uint8Array) => {
    parts.push(chunk);
    length += chunk.length;
  };
  const text = (s: string) => push(enc.encode(s));
  text("%PDF-1.4\n%âãÏÓ\n");
  const n = pages.length;
  // ١ الفهرس · ٢ الصفحات · ثمّ لكلِّ صفحة: الصفحة، الصورة، المحتوى
  const pageId = (i: number) => 3 + i * 3;
  const object = (id: number, body: () => void) => {
    offsets[id] = length;
    text(`${id} 0 obj\n`);
    body();
    text("\nendobj\n");
  };
  object(1, () => text("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () => text(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`));
  for (let i = 0; i < n; i++) {
    const { blob, width, height } = pages[i];
    const pw = (width * 72) / 150;
    const ph = (height * 72) / 150;
    const id = pageId(i);
    object(id, () =>
      text(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im${i} ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`,
      ),
    );
    const data = new Uint8Array(await blob.arrayBuffer());
    object(id + 1, () => {
      text(
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`,
      );
      push(data);
      text("\nendstream");
    });
    const draw = `q ${pw.toFixed(2)} 0 0 ${ph.toFixed(2)} 0 0 cm /Im${i} Do Q`;
    object(id + 2, () => text(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  }
  const xref = length;
  const count = 3 + n * 3;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id++) table += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  text(table);
  text(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
