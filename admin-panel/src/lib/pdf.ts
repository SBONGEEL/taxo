/** **قارئُ PDF داخل اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٣١) — لا متصفّحَ يُسأل ولا خدمةَ خارجيّة.
 *
 * **العلّةُ مقيسة**: العارضُ كان يضع الملفَّ في `iframe`، ومتصفّحُ أندرويد وتطبيقُ المشرف لا يرسمان PDF داخل صفحة — فتظهر بطاقةٌ بزرٍّ ينزّل الملفَّ
 * أو لا يفعل شيئاً، والملفُّ نفسُه سليمٌ على الخادم. فالصفحاتُ تُرسم هنا (`pdfjs-dist`) في كلِّ مكانٍ بالشكل نفسِه.
 *
 * - **يُحمَّل عند أوّل PDF وحدَه** (استيرادٌ كسول) — من لا يفتح وثيقةً لا يدفع وزنَه.
 * - **الوثيقةُ لا تغادر الجهاز**: تُقرأ من `blob:` الذي جُلب بصلاحيّة المشرف، والخطوطُ والرموزُ من أصلنا (`public/vendor/pdfjs`، يزامنها `check:pdf`).
 * - **والنسخةُ القديمة من البناء** (`legacy`) لآيفون وأندرويد أقدم.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

import { pub } from "@/taxo2/public-url";

/** لِمَ لم يُفتح: محميّ · تالف · تعذّر (شبكةٌ أو ذاكرة، فيُعاد) */
export type PdfFailure = "password" | "broken" | "failed";

export class PdfError extends Error {
  constructor(readonly kind: PdfFailure) {
    super(kind);
    this.name = "PdfError";
  }
}

type Engine = { lib: typeof import("pdfjs-dist"); PdfWorker: new () => Worker };
let engine: Promise<Engine> | null = null;

async function load(): Promise<Engine> {
  const [lib, { default: PdfWorker }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.min.mjs") as Promise<typeof import("pdfjs-dist")>,
    // **عاملٌ يبنيه Vite بملفّ `.js`** — خادمُ اللوحة لا يعرف نوعَ `.mjs` فيُرفض العاملُ صامتاً
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker"),
  ]);
  return { lib, PdfWorker };
}

const folder = (name: string) => new URL(pub(`vendor/pdfjs/${name}/`).split("?")[0], location.href).href;

/** يفتح الملفَّ من رابطه المحلّيّ — ويرمي `PdfError` بعلّةٍ تُقال لا برسالة المكتبة.
 *
 * **ولكلِّ ملفٍّ عاملُه**: عاملٌ مشتركٌ يُغلق مع الملفّ السابق وهو يفتح التالي، فيقول «تعذّر» لملفٍّ سليم (قِيس بالتنقّل بين الوثائق). */
export async function openPdf(url: string): Promise<{ doc: PDFDocumentProxy; close: () => void }> {
  let port: Worker | null = null;
  try {
    engine ??= load();
    const { lib, PdfWorker } = await engine;
    port = new PdfWorker();
    const started = port;
    const worker = new lib.PDFWorker({ port: started as unknown as null });
    const data = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const doc = await lib.getDocument({
      data,
      worker,
      cMapUrl: folder("cmaps"),
      cMapPacked: true,
      standardFontDataUrl: folder("standard_fonts"),
      isEvalSupported: false,
    }).promise;
    return {
      doc,
      close: () => {
        void doc.destroy().finally(() => started.terminate());
      },
    };
  } catch (caught) {
    port?.terminate();
    const name = (caught as Error)?.name ?? "";
    if (name === "PasswordException") throw new PdfError("password");
    if (name === "InvalidPDFException" || name === "MissingPDFException" || name === "FormatError") throw new PdfError("broken");
    engine = null;
    throw new PdfError("failed");
  }
}
