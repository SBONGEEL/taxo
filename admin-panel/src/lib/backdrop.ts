/** **ظلُّ النافذة: ما يغلقها وما لا يغلقها** (بلاغُ المالك ٢٠٢٦-١٢-٢٣ — «رسالة إلى الراكب» تُغلق الصفحةَ كلَّها عند لمس الخانة).
 *
 * **العطبُ الذي أنشأ هذا الملف**: لوحُ «رسالة» كان يُرسم **داخل** غلاف ملفِّ الراكب، وللغلاف `onClick={onClose}` («نقرٌ خارج الملفّ»). ولمسةُ
 * الخانة أو الظلّ أو ✕ في اللوح **تصعد في شجرة React إلى الغلاف فيغلق الملفَّ كلَّه** — ولو رُسم اللوحُ في جذر الصفحة (`createPortal` تنقل
 * الرسمَ لا الأحداث). لا علاقةَ له بلوحة المفاتيح ولا بخطوات الرجوع. وكلُّ نافذةٍ كانت تكتب دفعَها بيدها، **فنُسي في واحدة**.
 *
 * **فالقاعدةُ هنا مرّةً لكلِّ النوافذ** (`components/ui/useOverlay`):
 * * نقرةٌ في نافذةٍ **لا تخرج منها أبداً** إلى ما تحتها؛
 * * ولا يغلقها إلا نقرةٌ **بدأت وانتهت على ظلِّها نفسِه** — لا نقرةٌ على ما فيها، ولا سحبُ تحديدِ نصٍّ انتهى خارجها؛
 * * وEsc للعليا وحدَها.
 *
 * **بلا React ولا DOM** — يُقاس في `tests/backdrop.test.ts`.
 */

export interface PressMemo {
  /** بدأت الضغطةُ على ما في النافذة لا على ظلِّها */
  inside: boolean;
}

interface PointerLike {
  target: unknown;
  currentTarget: unknown;
}
interface ClickLike extends PointerLike {
  stopPropagation: () => void;
}

export interface BackdropHandlers {
  onPointerDown: (event: PointerLike) => void;
  onClick: (event: ClickLike) => void;
}

/** مستمعا الظلّ — يوضعان على **العنصر الذي هو الظلُّ نفسُه**، وما في النافذة أبناؤه. */
export function backdrop(close: () => void, memo: PressMemo): BackdropHandlers {
  return {
    onPointerDown(event) {
      memo.inside = event.target !== event.currentTarget;
    },
    onClick(event) {
      event.stopPropagation();
      const outside = event.target === event.currentTarget && !memo.inside;
      memo.inside = false;
      if (outside) close();
    },
  };
}

// ── Esc للعليا وحدَها ─────────────────────────────────────────────────────────────────────

type Layer = { close: () => void };
const layers: Layer[] = [];

interface KeyLike {
  key: string;
  defaultPrevented: boolean;
  preventDefault: () => void;
}

/** يغلق النافذةَ العليا — `true` إن أغلق شيئاً. */
export function escapeTop(event: KeyLike): boolean {
  if (event.key !== "Escape" || event.defaultPrevented) return false;
  const top = layers[layers.length - 1];
  if (!top) return false;
  event.preventDefault();
  top.close();
  return true;
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("keydown", (event) => void escapeTop(event));
}

export function pushEscape(close: () => void): () => void {
  const layer: Layer = { close };
  layers.push(layer);
  return () => {
    const at = layers.indexOf(layer);
    if (at >= 0) layers.splice(at, 1);
  };
}
