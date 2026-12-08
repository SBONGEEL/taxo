/** **طبقاتُ الرجوع** — الرجوعُ يغلق الطبقةَ العليا خطوةً خطوة (أمرُ المالك ٢٠٢٦-١١-٠٢، SPEC §٩٣-ب؛ ووُسّع بأمره ٢٠٢٦-١٢-٠٨ الخامس/د).
 *
 * **العطبُ الذي أنشأ هذا الملف**: الأوراقُ (`vaul`) والطبقاتُ المرسومةُ بيدٍ لا تدخل تاريخَ الملاح، فزرُّ الجهاز كان يقرأ التاريخَ
 * وحده — **ورقةٌ مفتوحةٌ على الرئيسية والتاريخُ صفرٌ ⇒ يُغلق التطبيقُ كلُّه** بدل أن تُغلق الورقة.
 *
 * **والعطبُ الثاني** (رآه المالك ٢٠٢٦-١٢-٠٨): المكدَّسُ كان يسمعه **زرُّ أندرويد في التطبيقين وحدَه**. فرجوعُ المتصفّح وإيماءتُه،
 * وزرُّ تطبيق المشرف (غلافٌ بلا مستمع: يرجع في تاريخ الصفحة)، **كانت تتخطّى الطبقةَ إلى ما تحتها** — يُفتح عارضُ الوثيقة على ملفِّ
 * الكابتن، ويُضغط الرجوع، **فيُغلق الملفُّ كلُّه** والعارضُ معه.
 *
 * **فالقاعدة**: كلُّ طبقةٍ تُفتح تسجّل مُغلِقَها هنا **وتضع في التاريخ مدخلاً بعنوان الصفحة نفسِه** (`backLayer`). فأيُّ رجوعٍ —
 * زرُّ المتصفّح أو الإيماءة أو زرُّ الجهاز أو `history.back()` — يُسقط مدخلَها أوّلاً، **فيسمع هذا الملفُّ `popstate` ويغلقها**،
 * والصفحةُ تحتها في مكانها. **وما أُغلق بيده** (✕ أو Esc أو نقرٌ خارجه) **يُزيل مدخلَه بنفسه** برجوعٍ يُبلع هنا ولا يُغلق شيئاً.
 * **وحالُ الملاح تُنسخ إلى المدخل** (`idx` و`key`)، فلا يرى `react-router` ولا زرُّ الجهاز (`hardware-back.ts`) عمقاً جديداً.
 *
 * **وما لا يُغلق بالرجوع لا يسجّل**: بوّابةُ التحديث الإلزاميّ وإعادةُ الموافقة وعرضُ الطلب على الكبتن (رفضُه فعلٌ يُقصد لا رجوعٌ يقع).
 *
 * **ونسختُه في التطبيقات الثلاثة حرفاً** (اللوحةُ وتطبيقُ المشرف الذي يغلّفها · الكبتن · الراكب) — `tests/back-layers.test.ts` يقيس ذلك.
 */

import { useEffect, useRef } from "react";

type Layer = { id: number; close: () => void };

const stack: Layer[] = [];
let seq = 0;
/** **رجوعٌ طلبناه نحن** لإزالة مدخلِ طبقةٍ أُغلقت بيدها — يُبلع ولا يُغلق شيئاً. */
let ownBacks = 0;
/** **طبقاتٌ فُتحت ورجوعُنا لم يصل بعد**: `history.back()` لا يقع في لحظته، ومدخلٌ يُدفع قبله يُزيله هو — فتنتظر. */
const waiting: Layer[] = [];

function nav(): History | null {
  return typeof window === "undefined" || !window.history ? null : window.history;
}

function stateOf(history: History): Record<string, unknown> {
  const state: unknown = history.state;
  return state && typeof state === "object" ? (state as Record<string, unknown>) : {};
}

function landedId(history: History): number {
  const value = stateOf(history).backLayer;
  return typeof value === "number" ? value : 0;
}

function pushEntry(layer: Layer): void {
  const history = nav();
  if (!history) return;
  history.pushState({ ...stateOf(history), backLayer: layer.id }, "");
}

/** يُزيل مدخلَ طبقةٍ **إن كان هو الأعلى** — وما دُفن تحت غيره يبقى ميّتاً ويُتخطّى حين يُبلغ. */
function dropEntry(layer: Layer): void {
  const history = nav();
  if (!history || landedId(history) !== layer.id) return;
  ownBacks += 1;
  history.back();
}

function onPop(): void {
  const history = nav();
  if (!history) return;
  if (ownBacks > 0) {
    ownBacks -= 1;
    if (ownBacks === 0) waiting.splice(0).filter((layer) => stack.includes(layer)).forEach(pushEntry);
    return;
  }
  const landed = landedId(history);
  // **كلُّ طبقةٍ مدخلُها فوق ما وصلنا إليه تُغلق** — من الأعلى، وغالباً واحدة
  for (let at = stack.length - 1; at >= 0; at -= 1) {
    const layer = stack[at];
    if (layer.id <= landed) break;
    stack.splice(at, 1);
    layer.close();
  }
  // **ومدخلٌ ميّتٌ** (طبقتُه أُغلقت والملاحُ مضى فوقه) **لا يكلّف ضغطةً فارغة**: يُتخطّى إلى ما تحته
  if (landed > 0 && !stack.some((layer) => layer.id === landed)) {
    ownBacks += 1;
    history.back();
  }
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("popstate", onPop);
}

/** يسجّل طبقةً مفتوحة ويعيد نزعَها — والنزعُ (إغلاقٌ باليد أو تفكيك) يُزيل مدخلَها من التاريخ. */
export function pushBackLayer(close: () => void): () => void {
  seq += 1;
  const layer: Layer = { id: seq, close };
  stack.push(layer);
  if (ownBacks > 0) waiting.push(layer);
  else pushEntry(layer);
  return () => {
    const at = stack.indexOf(layer);
    if (at < 0) return; // أغلقها الرجوعُ نفسُه — ومدخلُها ذهب معه
    stack.splice(at, 1);
    const queued = waiting.indexOf(layer);
    if (queued >= 0) waiting.splice(queued, 1);
    else dropEntry(layer);
  };
}

/** يغلق الطبقةَ العليا إن وُجدت — `true` إن أغلق شيئاً (زرُّ الجهاز في التطبيقين يسأله قبل التاريخ). */
export function closeTopLayer(): boolean {
  const top = stack.pop();
  if (!top) return false;
  top.close();
  const queued = waiting.indexOf(top);
  if (queued >= 0) waiting.splice(queued, 1);
  else dropEntry(top);
  return true;
}

/** عددُ الطبقات المفتوحة — للاختبارات وللتشخيص. */
export function openLayerCount(): number {
  return stack.length;
}

/** **الطبقةُ ما دامت مفتوحة** — والمُغلِقُ الأحدثُ يُنادى، فلا يُغلق بقيمةٍ قديمة. */
export function useBackLayer(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    return pushBackLayer(() => latest.current());
  }, [open]);
}
