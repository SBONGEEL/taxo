/** **تجميعُ الكباتن المتقاربين على الشاشة** — حسابٌ خالصٌ في الصفحة (أمرُ المالك ١/١/٢٠٢٧: «الكابتن المتصل يبقى ظاهراً دائماً»).
 *
 *  كان التجميعُ في مصدر الخريطة نفسِه: مع كلِّ تحديثٍ يُعاد بناءُ مربّعاته، **والسؤالُ عنها قبل أن تكتمل يعيد «لا أحد»** فتُزال السيّاراتُ كلُّها
 *  من الخريطة ثمّ تعود — أو لا تعود حتى التحديث التالي؛ وخطٌّ ناقصٌ أو تبديلُ المظهر كان يُسقطها كذلك (٣١/١٢).
 *  **فصار من القائمة وحدَها**: كلُّ من في القائمة إمّا سيّارةٌ وإمّا في دائرةٍ بعددها — ولا ثالثَ، يقيسه الاختبار. */

export interface Spot {
  id: string;
  x: number;
  y: number;
}

export interface Bunch {
  ids: string[];
  x: number;
  y: number;
}

/** من تقاربوا دون `radius` بكسلاً دائرةٌ واحدة — **الأقربُ إلى أوّل من بدأها**، ومركزُها وسطُهم. وترتيبُ القائمة لا يغيّر العدد. */
export function bunches(spots: readonly Spot[], radius: number): { loose: string[]; groups: Bunch[] } {
  const left = [...spots].sort((a, b) => (a.id < b.id ? -1 : 1));
  const loose: string[] = [];
  const groups: Bunch[] = [];
  const taken = new Set<string>();
  for (const first of left) {
    if (taken.has(first.id)) continue;
    const near = left.filter((spot) => !taken.has(spot.id) && Math.hypot(spot.x - first.x, spot.y - first.y) <= radius);
    for (const spot of near) taken.add(spot.id);
    if (near.length < 2) {
      loose.push(first.id);
      continue;
    }
    groups.push({
      ids: near.map((spot) => spot.id),
      x: near.reduce((sum, spot) => sum + spot.x, 0) / near.length,
      y: near.reduce((sum, spot) => sum + spot.y, 0) / near.length,
    });
  }
  return { loose, groups };
}
