/** **هوامشُ التأطير لا تأكل الخريطةَ كلَّها** — ورقةٌ وهوامشُها بارتفاع الخريطة تماماً تترك صفراً، فتقسم المكتبةُ على صفرٍ وترمي
 *  `Invalid LngLat object: (NaN, -90)` فتسقط الشاشة (أعطالُ 34187147؛ أُعيد إنتاجُه على الموقع المنشور ١/١/٢٠٢٧: ٥٠٠ بكسل وهامشاها ٥٠٠).
 *  فيبقى للخريطة `ROOM` على الأقلّ والهامشان ينقصان بنسبتهما. `null`: خريطةٌ بلا حجم — من لم يُؤطَّر الآن يُؤطَّر حين يتغيّر الحجم. */
export interface MapPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const ROOM = 48;

function fit(a: number, b: number, size: number): [number, number] {
  const first = Number.isFinite(a) ? Math.max(a, 0) : 0;
  const second = Number.isFinite(b) ? Math.max(b, 0) : 0;
  const most = Math.max(size - Math.min(ROOM, size / 2), 0);
  const both = first + second;
  return both <= most ? [first, second] : [(first / both) * most, (second / both) * most];
}

export function roomyPadding(
  map: { getContainer: () => { clientWidth: number; clientHeight: number } } | null | undefined,
  padding: number | MapPadding,
): MapPadding | null {
  const box = map?.getContainer();
  if (!box || box.clientWidth <= 0 || box.clientHeight <= 0) return null;
  const want = typeof padding === "number" ? { top: padding, bottom: padding, left: padding, right: padding } : padding;
  const [top, bottom] = fit(want.top, want.bottom, box.clientHeight);
  const [left, right] = fit(want.left, want.right, box.clientWidth);
  return { top, bottom, left, right };
}
