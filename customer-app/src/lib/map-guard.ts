/** **طبقةٌ موجودة؟ بلا سقوط** (أخطاءُ ٢٠٢٦-١٢-٠٧ #٥ و#١٠: `TypeError … getLayer`).
 *
 * التنقّلُ السريعُ بين الشاشات يُزيل الخريطةَ (`map.remove()`) ومستمعٌ أو مؤقّتٌ ما زال يسألها عن طبقة — وبعد الإزالة لا نمطَ
 * تحتها فيرمي `getLayer` نفسُه. **فالسؤالُ يمرّ من هنا**: لا خريطة، أو خريطةٌ أُزيلت ⇐ «لا طبقة»، فيتخطّى المستدعي ما بعده.
 */
export function hasLayer(instance: { getLayer: (id: string) => unknown } | null | undefined, id: string): boolean {
  if (!instance) return false;
  // `style` يغيب بعد `remove()` وقبل أوّل تحميل — **والسؤالُ عندها هو العطل**
  if (!(instance as { style?: unknown }).style) return false;
  try {
    return Boolean(instance.getLayer(id));
  } catch {
    return false;
  }
}
