/** **ماسحُ الوثائق بالكاميرا** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٢) — فوق بابِ الرفع نفسِه (`PUT /admin/drivers/{id}/documents/{type}`):
 *  الصلاحيّةُ وفحصُ الملفّ بتوقيعه والتدقيقُ باسم المشرف والمراجعةُ العاديّة كلُّها هناك، والماسحُ يُحسّن الصورةَ قبلها لا غير.
 *
 *  صوِّر ⇐ اسحب الزوايا الأربع إلى أطراف الوثيقة ⇐ (تدويرٌ وتحسينٌ اختياريّان) ⇐ «صفحةٌ أخرى» للوجه الثاني ⇐ «أرسل».
 *  صفحةٌ واحدةٌ تُرسل JPEG، وأكثرُ منها PDF واحد. **وكلُّ الحساب في الهاتف** — لا تخرج الصورةُ إلا إلى الباب. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { Button } from "@/components/ui/Button";
import { enhance, jpeg, loadCanvas, rotate, toPdf, warp, type Point } from "@/lib/scan-image";
import { Icon } from "@/taxo2";
import { useBackLayer } from "@/lib/back-layers";

interface Page {
  id: number;
  canvas: HTMLCanvasElement;
  quad: Point[];
  improve: boolean;
  preview: string;
}

const INSET = 0.06;

function defaultQuad(c: HTMLCanvasElement): Point[] {
  const dx = c.width * INSET;
  const dy = c.height * INSET;
  return [
    { x: dx, y: dy },
    { x: c.width - dx, y: dy },
    { x: c.width - dx, y: c.height - dy },
    { x: dx, y: c.height - dy },
  ];
}

let nextId = 1;

export function DocScanner({
  label,
  onSend,
  onClose,
}: {
  label: string;
  /** يُسلَّم الملفُّ النهائيّ لباب الرفع — ويعيد رسالةَ الخطأ إن رُفض، أو `null` */
  onSend: (file: File) => Promise<string | null>;
  onClose: () => void;
}) {
  useBackLayer(true, onClose);
  const [pages, setPages] = useState<Page[]>([]);
  const [current, setCurrent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const drag = useRef<number | null>(null);
  const page = pages[current] ?? null;

  // **الكاميرا تُفتح مع الماسح** — لا خطوةَ زائدة
  useEffect(() => {
    camera.current?.click();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const addShot = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const canvas = await loadCanvas(file);
      const fresh: Page = { id: nextId++, canvas, quad: defaultQuad(canvas), improve: true, preview: canvas.toDataURL("image/jpeg", 0.6) };
      setPages((list) => {
        setCurrent(list.length);
        return [...list, fresh];
      });
    } catch {
      setError("تعذّرت قراءةُ الصورة — صوِّر ثانيةً");
    }
  };

  const update = (patch: Partial<Page>) =>
    setPages((list) => list.map((item, i) => (i === current ? { ...item, ...patch } : item)));

  const turn = () => {
    if (!page) return;
    const canvas = rotate(page.canvas, 1);
    update({ canvas, quad: defaultQuad(canvas), preview: canvas.toDataURL("image/jpeg", 0.6) });
  };

  const remove = () => {
    setPages((list) => list.filter((_, i) => i !== current));
    setCurrent((i) => Math.max(0, i - 1));
  };

  // **سحبُ الزاوية**: إحداثيّاتُ الشاشة ⇐ إحداثيّاتُ الصورة بنسبة العرض المرسوم
  const toImage = (event: ReactPointerEvent): Point | null => {
    const box = stage.current?.getBoundingClientRect();
    if (!box || !page) return null;
    const x = ((event.clientX - box.left) / box.width) * page.canvas.width;
    const y = ((event.clientY - box.top) / box.height) * page.canvas.height;
    return { x: Math.min(page.canvas.width, Math.max(0, x)), y: Math.min(page.canvas.height, Math.max(0, y)) };
  };

  const onMove = (event: ReactPointerEvent) => {
    if (drag.current === null || !page) return;
    const point = toImage(event);
    if (!point) return;
    const quad = page.quad.map((p, i) => (i === drag.current ? point : p));
    update({ quad });
  };

  const send = async () => {
    if (!pages.length) return;
    setBusy(true);
    setError(null);
    try {
      const done = [];
      for (const item of pages) {
        const flat = warp(item.canvas, item.quad);
        if (item.improve) enhance(flat);
        done.push({ blob: await jpeg(flat), width: flat.width, height: flat.height });
      }
      const file =
        done.length === 1
          ? new File([done[0].blob], "scan.jpg", { type: "image/jpeg" })
          : new File([await toPdf(done)], "scan.pdf", { type: "application/pdf" });
      const problem = await onSend(file);
      if (problem) setError(problem);
      else onClose();
    } catch {
      setError("تعذّر تجهيزُ الملفّ");
    } finally {
      setBusy(false);
    }
  };

  const w = page?.canvas.width ?? 1;
  const h = page?.canvas.height ?? 1;

  return (
    <div className="ad-scan" role="dialog" aria-modal="true" aria-label={`مسح: ${label}`} data-testid="doc-scanner">
      <div className="ad-scan-head">
        <button type="button" className="ad-round ad-round-sm" onClick={onClose} aria-label="إغلاق">
          <Icon name="close" />
        </button>
        <span className="ad-scan-title">مسح: {label}</span>
        <span className="ad-scan-count">{pages.length ? `${current + 1}/${pages.length}` : ""}</span>
      </div>

      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          void addShot(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      <div className="ad-scan-body">
        {page ? (
          <div
            ref={stage}
            className="ad-scan-stage"
            style={{ aspectRatio: `${w} / ${h}` }}
            onPointerMove={onMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <img src={page.preview} alt="" draggable={false} className={page.improve ? "improve" : undefined} />
            <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
              <polygon points={page.quad.map((p) => `${p.x},${p.y}`).join(" ")} />
            </svg>
            {page.quad.map((p, i) => (
              <button
                key={i}
                type="button"
                className="ad-scan-handle"
                aria-label={`زاوية ${i + 1}`}
                style={{ left: `${(p.x / w) * 100}%`, top: `${(p.y / h) * 100}%` }}
                onPointerDown={(event) => {
                  (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
                  drag.current = i;
                }}
                onPointerMove={onMove}
                onPointerUp={() => (drag.current = null)}
              />
            ))}
          </div>
        ) : (
          <button type="button" className="ad-scan-empty" onClick={() => camera.current?.click()}>
            <Icon name="photo_camera" />
            <span>صوِّر الوثيقة</span>
          </button>
        )}
        {page ? <p className="ad-scan-hint">اسحب النقاطَ الأربع إلى أطراف الوثيقة — تُسوّى عند الإرسال</p> : null}
        {error ? <p className="ad-scan-error" role="alert">{error}</p> : null}
      </div>

      {pages.length > 1 ? (
        <div className="ad-scan-strip">
          {pages.map((item, i) => (
            <button key={item.id} type="button" className={i === current ? "on" : undefined} onClick={() => setCurrent(i)} aria-label={`الصفحة ${i + 1}`}>
              <img src={item.preview} alt="" />
            </button>
          ))}
        </div>
      ) : null}

      <div className="ad-scan-tools safe-bottom">
        <button type="button" className="ad-scan-tool" onClick={turn} disabled={!page || busy}>
          <Icon name="rotate_right" />
          <span>تدوير</span>
        </button>
        <button
          type="button"
          className={`ad-scan-tool${page?.improve ? " on" : ""}`}
          aria-pressed={page?.improve ?? false}
          onClick={() => update({ improve: !page?.improve })}
          disabled={!page || busy}
        >
          <Icon name="check" />
          <span>تحسين</span>
        </button>
        <button type="button" className="ad-scan-tool" onClick={() => camera.current?.click()} disabled={busy}>
          <Icon name="photo_camera" />
          <span>صفحةٌ أخرى</span>
        </button>
        <button type="button" className="ad-scan-tool" onClick={remove} disabled={!page || busy}>
          <Icon name="delete" />
          <span>حذف</span>
        </button>
        <Button onClick={() => void send()} loading={busy} disabled={!pages.length}>
          أرسل {pages.length > 1 ? `(${pages.length} صفحات · PDF)` : ""}
        </Button>
      </div>
    </div>
  );
}
