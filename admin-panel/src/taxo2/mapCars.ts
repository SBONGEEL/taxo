/**
 * **عرضُ السيارات على الخريطة** (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع، «إضافة: عرض السيارات على الخريطة») — حسابٌ خالصٌ بلا DOM ولا mapbox،
 * نسخةٌ واحدةٌ في التطبيقات الثلاثة (`check:taxo2`): خريطةُ الراكب وخريطةُ الكابتن وخريطةُ اللوحة الحيّة. ويُقاس في
 * `customer-app/tests/map-cars.test.ts`.
 *
 * ١) **المقاسُ متناسبٌ مع الخريطة ويتغيّر بسلاسةٍ مع التقريب، وواحدٌ لكلِّ الفئات** — `carZoomScale`.
 * ٢) **لا حركةَ والسيارةُ واقفةٌ والـGPS ضعيف** — `GPS_DEAD_BAND_M`: قفزةٌ دون ستّة أمتارٍ ضجيجٌ لا حركة، فلا تتحرّك ولا تدور.
 *    **والمقدّمةُ باتجاه السير الحقيقيّ** — `travelHeading`: من النقطتين حين تتحرّك حقّاً، لا بوصلةٌ تدور والهاتفُ في يد الكابتن.
 * ٣) **لا تتراكب السيارةُ وعلامةُ الراكب عند الاقتراب الشديد** — `clearOfPickup`: تُزاح السيارةُ على الشاشة بعيداً عن العلامة.
 * ٤) **لا تكدّسَ فوضويّاً للسيارات المتقاربة** — `declutter`: تُفرَّق على الشاشة بقدر ما لا تتلامس، ومواضعُها الحقيقيّةُ كما هي.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/** **ستّةُ أمتار**: دقّةُ GPS هاتفٍ واقفٍ في المدينة بين ٣ و١٠ أمتار — وما دونها يقفز بالسيارة في مكانها ويديرها على نفسها */
export const GPS_DEAD_BAND_M = 6;

const EARTH_M = 6_371_000;
const RAD = Math.PI / 180;

/** المسافةُ بالأمتار (هافرساين) */
export function metersBetween(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** اتجاهُ السير بالدرجات من نقطةٍ إلى أخرى */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin((b.lng - a.lng) * RAD) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lng - a.lng) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** **أحركةٌ هذه أم ضجيج؟** — `false` لقفزةٍ دون الحدّ: لا تتحرّك السيارةُ ولا تدور */
export function isRealMove(from: LatLng, to: LatLng, band = GPS_DEAD_BAND_M): boolean {
  return metersBetween(from, to) >= band;
}

/**
 * **أين تنظر مقدّمةُ السيارة** — اتجاهُ السير من النقطتين حين تحرّكت حقّاً (فهو الطريقُ الذي سارته)، وإلا الاتجاهُ السابقُ كما هو.
 * **ولا يُقبل اتجاهُ الهاتف وهي واقفة**: بوصلةُ هاتفٍ في اليد تدور مع اليد لا مع السيارة.
 */
export function travelHeading(from: LatLng, to: LatLng, previous: number): number {
  if (isRealMove(from, to)) return bearingDeg(from, to);
  return previous;
}

/**
 * **مقاسُ السيارة مع التقريب** — ١ عند التقريب ١٦ (مقاسُ الشارع الذي قيس عليه مقاسُ العلامة)، ويكبر ويصغر **بنعومةٍ مع كلِّ درجة**
 * (لا قفزاتٍ عند أعداد صحيحة)، **ومحصورٌ** فلا تصير نقطةً في البعيد ولا تغطّي الشارعَ في القريب. وهو واحدٌ لكلِّ الفئات بالبناء:
 * لا يقرأ فئةً ولا مركبة.
 */
export function carZoomScale(zoom: number): number {
  const scale = 2 ** ((zoom - 16) * 0.35);
  return Math.round(Math.min(1.35, Math.max(0.55, scale)) * 1000) / 1000;
}

/**
 * **إزاحةُ السيارة بعيداً عن علامة الراكب** (بالبكسل على الشاشة) — `[0,0]` ما دامتا متباعدتين، وإلا تُدفع السيارةُ على الخطّ الذي
 * بينهما حتى يبلغ ما بين مركزيهما `minPx`. **والراكبُ لا يتحرّك**: علامتُه حيث هو، والسيارةُ هي التي تفسح.
 */
export function clearOfPickup(car: ScreenPoint, pickup: ScreenPoint, minPx: number): [number, number] {
  const dx = car.x - pickup.x;
  const dy = car.y - pickup.y;
  const gap = Math.hypot(dx, dy);
  if (gap >= minPx) return [0, 0];
  // فوقها تماماً — تُدفع إلى أعلى (حيث لا ورقةَ ولا شريط)
  if (gap < 0.5) return [0, -minPx];
  const push = (minPx - gap) / gap;
  return [Math.round(dx * push * 10) / 10, Math.round(dy * push * 10) / 10];
}

/**
 * **تفريقُ السيارات المتقاربة على الشاشة** — إزاحةٌ لكلِّ سيارةٍ بقدر ما لا تتلامس اثنتان (`minPx` بين المركزين)، في دوراتٍ قليلة.
 * **والإزاحاتُ صغيرةٌ ومحصورة** (`maxPx`) فلا تبتعد سيارةٌ عن موضعها الحقيقيّ إلا بما يفرّقها؛ والمتطابقتان تماماً تُفرَّقان بزاويةٍ ثابتة
 * من ترتيبهما (لا عشوائيّة: الإطارُ التالي يرسمها في المكان نفسِه فلا ترتجف).
 */
export function declutter(points: ScreenPoint[], minPx: number, maxPx = minPx, rounds = 4): [number, number][] {
  const offsets: [number, number][] = points.map(() => [0, 0]);
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const ax = points[i].x + offsets[i][0];
        const ay = points[i].y + offsets[i][1];
        const bx = points[j].x + offsets[j][0];
        const by = points[j].y + offsets[j][1];
        let dx = bx - ax;
        let dy = by - ay;
        let gap = Math.hypot(dx, dy);
        if (gap >= minPx) continue;
        if (gap < 0.5) {
          const angle = (j * 2.399963) % (2 * Math.PI); // الزاويةُ الذهبيّة: ثابتةٌ لكلِّ ترتيب، ومتفرّقةٌ بين الأزواج
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          gap = 1;
        }
        const half = (minPx - Math.hypot(bx - ax, by - ay)) / 2;
        const ux = dx / gap;
        const uy = dy / gap;
        offsets[i] = [offsets[i][0] - ux * half, offsets[i][1] - uy * half];
        offsets[j] = [offsets[j][0] + ux * half, offsets[j][1] + uy * half];
        moved = true;
      }
    }
    if (!moved) break;
  }
  return offsets.map(([x, y]) => {
    const length = Math.hypot(x, y);
    const k = length > maxPx ? maxPx / length : 1;
    return [Math.round(x * k * 10) / 10, Math.round(y * k * 10) / 10];
  });
}
