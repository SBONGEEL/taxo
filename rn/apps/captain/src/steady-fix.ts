/** **القراءةُ الضعيفةُ لا تحلّ محلَّ الدقيقة** (أمرُ المالك ١/١/٢٠٢٧، قِيس في سجلّ ٣١/١٢: عشرون كابتناً قفز موقعُهم ١ إلى ٥٠ كم في ثوانٍ وعاد).
 *  مكتبةُ الخريطة تسمع GPS والشبكةَ معاً، وبعد دقيقتين بلا قمرٍ — تحت سقفٍ أو في موقف — تأخذ موقعَ البرج وخطؤه بالكيلومترات. فهنا:
 *    · دقيقةٌ (دون `GOOD_M`) تُؤخذ دائماً.
 *    · وضعيفةٌ تحوي آخرَ دقيقةٍ في دائرة خطئها تؤكّد أنه لم يبتعد: **الموضعُ الدقيقُ يبقى ووقتُه يتجدّد**.
 *    · وضعيفةٌ خارجَه لا تُؤخذ حتى يشيخ الدقيقُ (`KEEP_MS`) — انتقل حقّاً وبلا قمر، والتقريبيُّ خيرٌ من قديم. */
const GOOD_M = 120;
const KEEP_MS = 4 * 60_000;
export interface Steady {
  coords: { latitude: number; longitude: number; heading: number; speed: number | null; accuracy: number; altitude: number | null; altitudeAccuracy: null };
  timestamp: number;
}
let good: Steady | null = null;

function apartM(a: Steady, b: Steady): number {
  const rad = Math.PI / 180;
  const dLat = (b.coords.latitude - a.coords.latitude) * rad;
  const dLng = (b.coords.longitude - a.coords.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.coords.latitude * rad) * Math.cos(b.coords.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function steady(fix: Steady): Steady {
  const accuracy = fix.coords.accuracy;
  // وآخرُ ما عندنا ضعيفٌ مثلُها (هاتفٌ مُنح التقريبيَّ وحدَه) ⇐ الأحدثُ كما كان
  if (good === null || good.coords.accuracy > GOOD_M || (accuracy > 0 && accuracy <= GOOD_M)) {
    good = fix;
    return fix;
  }
  // `accuracy` غائبةٌ (٠) ⇐ لا يُعرف ضعفُها: تُعامَل كضعيفةٍ بخطأ كيلومتر
  const error = accuracy > 0 ? accuracy : 1000;
  if (apartM(good, fix) <= error * 1.5 + 100) {
    good = { ...good, timestamp: Math.max(good.timestamp, fix.timestamp) };
    return good;
  }
  if (fix.timestamp - good.timestamp < KEEP_MS) return good;
  good = fix;
  return fix;
}
