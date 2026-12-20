/** **إطارُ الخريطة الحيّة** (أمرُ المالك ٢٠/١٢ §ج٢) — حسابٌ خالصٌ بلا `mapbox-gl` ليُختبر وحدَه.
 *
 *  كانت الخريطةُ تفتح بعيدةً تُظهر لبنانَ وسوريا والأردنُّ صغير، ولا تتحرّك حين يُبدَّل تبويبُ الدولة.
 *  **فصارت تفتح على حدود الدولة المختارة، وتتّسع تلقائيّاً** لتشمل الكباتنَ المتّصلين وحرارةَ الطلب إن خرج منهم أحدٌ عنها. */
import type { CountryCode } from "@/api/types";

/** `[[غرب، جنوب]، [شرق، شمال]]` — بترتيب Mapbox */
export type Box = [[number, number], [number, number]];

/** **حدودُ كلِّ دولة** — مستطيلُها الجغرافيّ (بهامشٍ صغير) */
export const COUNTRY_BOUNDS: Record<CountryCode, Box> = {
  JO: [[34.88, 29.18], [39.3, 33.38]],
  LY: [[9.39, 19.5], [25.15, 33.17]],
  DZ: [[-8.67, 18.96], [11.98, 37.09]],
};

/** **أصغرُ مستطيلٍ يحوي الحدودَ والنقاط** — الكباتنُ والحرارةُ داخلها عادةً فيبقى هو هو؛ ومن خرج عنها يوسّعه.
 *  ونقطةٌ بلا إحداثيٍّ صالحٍ لا توسّع شيئاً (بثٌّ ناقصٌ لا يرمي الخريطةَ إلى خطّ الطول صفر). */
export function frameOf(area: Box, points: ReadonlyArray<readonly [number, number]>): Box {
  let [[west, south], [east, north]] = area;
  for (const [lng, lat] of points) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [[west, south], [east, north]];
}

/** **أيحوي الأوّلُ الثاني؟** — إطارٌ لم يكبر لا يُعاد رسمُه (لا تأطيرَ مع كلِّ استطلاع) */
export function contains(outer: Box, inner: Box): boolean {
  return inner[0][0] >= outer[0][0] && inner[0][1] >= outer[0][1] && inner[1][0] <= outer[1][0] && inner[1][1] <= outer[1][1];
}

/** **أيُعاد التأطير؟** — دولةٌ جديدة نعم؛ وفي الدولة نفسِها حين يكبر المستطيلُ وحدَه، **ولا بعد أن يحرّك المشرفُ الخريطةَ بيده**. */
export function shouldReframe(prev: { key: string; box: Box; touched: boolean } | null, key: string, want: Box): boolean {
  if (!prev || prev.key !== key) return true;
  if (prev.touched) return false;
  return !contains(prev.box, want);
}
