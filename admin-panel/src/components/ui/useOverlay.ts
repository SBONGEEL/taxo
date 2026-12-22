/** **كلُّ نافذةٍ في اللوحة تمرّ من هنا** (بلاغُ المالك ٢٠٢٦-١٢-٢٣) — الرجوعُ وEsc والنقرُ خارجَها، **وكلٌّ منها يغلقها وحدَها**.
 *
 * `const shade = useOverlay(true, onClose)` ثمّ `<div className="ظلّ" {...shade}>…النافذة…</div>` — والمستمعان على الظلّ نفسِه (`lib/backdrop`).
 * **ولا يُكتب `onClick={onClose}` على ظلٍّ بيد** — `tests/overlays-back.test.ts` يمسحه: نقرةٌ لا تُوقَف في نافذةٍ تغلق ما تحتها.
 */
import { useEffect, useRef } from "react";

import { backdrop, pushEscape, type BackdropHandlers, type PressMemo } from "@/lib/backdrop";
import { useBackLayer } from "@/lib/back-layers";

export function useOverlay(open: boolean, onClose: () => void): BackdropHandlers {
  useBackLayer(open, onClose);
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => (open ? pushEscape(() => latest.current()) : undefined), [open]);
  const memo = useRef<PressMemo>({ inside: false });
  const { onPointerDown, onClick } = backdrop(() => latest.current(), memo.current);
  return { onPointerDown, onClick };
}
