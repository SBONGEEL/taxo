/** **صفحاتُ PDF كلُّها داخل العارض** (أمرُ المالك ٢٠٢٦-١٢-٣١) — تُمرَّر بالإصبع أو العجلة، وتُكبَّر بالقرص أو بالأزرار، وتُدار ربعاً ربعاً.
 *
 * **الصفحةُ تُرسم حين تقترب من الشاشة وتُفرَّغ حين تبتعد** — ملفٌّ بخمسين صفحةً لا يملأ ذاكرةَ الهاتف. و**سقفُ البكسل** لكلِّ صفحةٍ دون حدِّ آيفون.
 */
import type { PDFPageProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Icon } from "@/taxo2";
import { openPdf, PdfError, type PdfFailure } from "@/lib/pdf";

const MAX_PIXELS = 9_000_000;
const NEAR = "900px 0px";
/** عرضُ الصفحة عند 100٪ على الشاشات الواسعة — ورقةٌ تُقرأ لا ورقةٌ بعرض الحاسوب */
const SHEET = 860;

export const PDF_FAILURE: Record<PdfFailure, string> = {
  password: "الملف محمي بكلمة مرور، فلا يمكن فتحه هنا. اطلب إرساله بلا كلمة مرور.",
  broken: "الملف تالف أو ناقص، ولا يُفتح.",
  failed: "تعذّر فتح الملف. أعد المحاولة، أو نزّله.",
};

export function PdfPages({
  url,
  title,
  scale,
  turn,
  onScale,
  onReady,
  onFailed,
}: {
  url: string;
  title: string;
  scale: number;
  turn: number;
  /** قرصٌ بإصبعين — الحجمُ الجديد */
  onScale: (next: number) => void;
  /** فُتح فعلاً — وعددُ صفحاته */
  onReady: (pages: number) => void;
  onFailed: (kind: PdfFailure) => void;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const [file, setFile] = useState<{ pages: PDFPageProxy[] } | null>(null);
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const calls = useRef({ onReady, onFailed, onScale });
  calls.current = { onReady, onFailed, onScale };

  useEffect(() => {
    let alive = true;
    let close: (() => void) | null = null;
    setFile(null);
    openPdf(url)
      .then(async ({ doc, close: shut }) => {
        close = shut;
        if (!alive) {
          shut();
          return;
        }
        const pages = await Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1)));
        if (!alive) return;
        setFile({ pages });
        calls.current.onReady(pages.length);
      })
      .catch((caught: unknown) => {
        if (alive) calls.current.onFailed(caught instanceof PdfError ? caught.kind : "broken");
      });
    return () => {
      alive = false;
      close?.();
    };
  }, [url]);

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // **ما في منتصف الشاشة يبقى في منتصفها** بعد التكبير — وإلا قفز إلى صفحةٍ أخرى
  const before = useRef(scale);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node || before.current === scale) return;
    const ratio = scale / before.current;
    before.current = scale;
    node.scrollTop = (node.scrollTop + node.clientHeight / 2) * ratio - node.clientHeight / 2;
    // الصفحةُ من اليمين في هذه الشاشة؛ والتمريرُ الأفقيُّ يُضبط على `ltr` في الصنف
    node.scrollLeft = (node.scrollLeft + node.clientWidth / 2) * ratio - node.clientWidth / 2;
  }, [scale]);

  // ——— القرصُ بإصبعين: مستمعٌ غيرُ سلبيٍّ ليمنع تكبيرَ الصفحة كلِّها؛ والإصبعُ الواحدُ تمريرٌ أصليّ
  const live = useRef(scale);
  live.current = scale;
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    let start: { gap: number; scale: number } | null = null;
    const gap = (event: TouchEvent) => Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
    const down = (event: TouchEvent) => {
      if (event.touches.length === 2) start = { gap: gap(event), scale: live.current };
    };
    const move = (event: TouchEvent) => {
      if (!start || event.touches.length !== 2) return;
      event.preventDefault();
      calls.current.onScale(start.scale * (gap(event) / start.gap));
    };
    const up = () => {
      start = null;
    };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      calls.current.onScale(live.current * (event.deltaY < 0 ? 1.12 : 1 / 1.12));
    };
    node.addEventListener("touchstart", down, { passive: true });
    node.addEventListener("touchmove", move, { passive: false });
    node.addEventListener("touchend", up);
    node.addEventListener("touchcancel", up);
    node.addEventListener("wheel", wheel, { passive: false });
    return () => {
      node.removeEventListener("touchstart", down);
      node.removeEventListener("touchmove", move);
      node.removeEventListener("touchend", up);
      node.removeEventListener("touchcancel", up);
      node.removeEventListener("wheel", wheel);
    };
  }, []);

  const onScroll = () => {
    const node = box.current;
    if (!node) return;
    const middle = node.scrollTop + node.clientHeight / 2;
    const pages = [...node.querySelectorAll<HTMLElement>("[data-page]")];
    const hit = pages.find((page) => page.offsetTop + page.offsetHeight >= middle) ?? pages[pages.length - 1];
    if (hit) setCurrent(Number(hit.dataset.page));
  };

  return (
    <div className="ad-pdf">
      <div ref={box} className="ad-pdf-scroll" onScroll={onScroll} tabIndex={0} role="document" aria-label={title}>
        {file === null ? <span className="ad-mv-note">جارٍ فتح الملف…</span> : null}
        {file !== null && width > 0
          ? file.pages.map((page) => <PdfPage key={page.pageNumber} page={page} width={Math.min(width, SHEET) * scale} turn={turn} root={box} />)
          : null}
      </div>
      {file !== null && file.pages.length > 1 ? (
        <span className="ad-pdf-count" data-testid="pdf-count">
          صفحة {current} من {file.pages.length}
        </span>
      ) : null}
    </div>
  );
}

function PdfPage({ page, width, turn, root }: { page: PDFPageProxy; width: number; turn: number; root: { current: HTMLDivElement | null } }) {
  const frame = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const rotation = (page.rotate + turn) % 360;
  const natural = page.getViewport({ scale: 1, rotation });
  const height = (width * natural.height) / natural.width;

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: root.current, rootMargin: NEAR });
    observer.observe(node);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    if (!near) {
      surface.width = 0;
      surface.height = 0;
      return;
    }
    let task: RenderTask | null = null;
    // **يُرسم بعد أن يهدأ التكبير** — وأثناءَه يُمدَّد ما رُسم فلا يومض
    const timer = window.setTimeout(() => {
      let density = Math.min(window.devicePixelRatio || 1, 3);
      if (width * height * density * density > MAX_PIXELS) density = Math.sqrt(MAX_PIXELS / (width * height));
      const viewport = page.getViewport({ scale: (width / natural.width) * density, rotation });
      const next = document.createElement("canvas");
      next.width = Math.floor(viewport.width);
      next.height = Math.floor(viewport.height);
      const context = next.getContext("2d", { alpha: false });
      if (!context) return;
      task = page.render({ canvasContext: context, viewport });
      task.promise
        .then(() => {
          surface.width = next.width;
          surface.height = next.height;
          surface.getContext("2d", { alpha: false })?.drawImage(next, 0, 0);
          next.width = 0;
          setFailed(false);
        })
        .catch((caught: unknown) => {
          if ((caught as Error)?.name !== "RenderingCancelledException") setFailed(true);
        });
    }, 90);
    return () => {
      window.clearTimeout(timer);
      task?.cancel();
    };
    // `natural` يُشتقّ من الصفحة والدوران
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, page, rotation, width]);

  return (
    <div ref={frame} className="ad-pdf-page" data-page={page.pageNumber} style={{ width, height }}>
      <canvas ref={canvas} aria-label={`صفحة ${page.pageNumber}`} />
      {failed ? (
        <span className="ad-pdf-bad">
          <Icon name="error" /> تعذّر رسم هذه الصفحة
        </span>
      ) : null}
    </div>
  );
}
