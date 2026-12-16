/** عرضُ السيارات على الخريطة (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع) — مقاسٌ مع التقريب، ولا حركةَ لضجيج GPS، ولا تراكبَ مع علامة الراكب، ولا تكدّس. */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  GPS_DEAD_BAND_M,
  carZoomScale,
  clearOfPickup,
  declutter,
  isRealMove,
  metersBetween,
  travelHeading,
} from "../src/taxo2/mapCars.ts";

const amman = { lat: 31.9539, lng: 35.9106 };
/** نقطةٌ على بُعد `m` متراً شمالاً */
const north = (m: number) => ({ lat: amman.lat + m / 111_195, lng: amman.lng });
const east = (m: number) => ({ lat: amman.lat, lng: amman.lng + m / (111_195 * Math.cos((amman.lat * Math.PI) / 180)) });

test("المسافةُ بالأمتار صحيحةٌ بقدر ما تحتاجه الخريطة", () => {
  assert.ok(Math.abs(metersBetween(amman, north(100)) - 100) < 0.5);
  assert.ok(Math.abs(metersBetween(amman, east(50)) - 50) < 0.5);
});

test("قفزةُ GPS دون الحدّ ضجيجٌ: لا حركةَ ولا دوران — والسيارةُ واقفة", () => {
  assert.equal(GPS_DEAD_BAND_M, 6);
  assert.equal(isRealMove(amman, north(3)), false);
  assert.equal(isRealMove(amman, east(5.5)), false);
  assert.equal(isRealMove(amman, north(7)), true);
  // واقفةٌ تنظر شرقاً (٩٠°) وقفز الموضعُ جنوباً ثلاثةَ أمتار — تبقى كما هي، لا تنقلب
  assert.equal(travelHeading(amman, north(-3), 90), 90);
});

test("المقدّمةُ باتجاه السير الحقيقيّ — من الطريق الذي سارته", () => {
  assert.ok(Math.abs(travelHeading(amman, north(40), 200) - 0) < 0.5 || Math.abs(travelHeading(amman, north(40), 200) - 360) < 0.5);
  assert.ok(Math.abs(travelHeading(amman, east(40), 0) - 90) < 0.5);
  assert.ok(Math.abs(travelHeading(east(40), amman, 0) - 270) < 0.5);
});

test("المقاسُ يتغيّر بنعومةٍ مع التقريب، ومحصورٌ، وواحدٌ عند ١٦", () => {
  assert.equal(carZoomScale(16), 1);
  assert.ok(carZoomScale(17) > carZoomScale(16.5) && carZoomScale(16.5) > carZoomScale(16));
  assert.ok(carZoomScale(14) < carZoomScale(15) && carZoomScale(15) < 1);
  // لا قفزةَ بين درجتين متجاورتين — أقلُّ من ٤٪ لكلِّ عُشر درجة
  for (let z = 12; z < 20; z += 0.1) assert.ok(Math.abs(carZoomScale(z + 0.1) - carZoomScale(z)) < 0.04);
  assert.equal(carZoomScale(5), 0.55);
  assert.equal(carZoomScale(22), 1.35);
});

test("السيارةُ تفسح لعلامة الراكب عند الاقتراب الشديد، ولا تمسّها بعيدةً", () => {
  assert.deepEqual(clearOfPickup({ x: 200, y: 100 }, { x: 100, y: 100 }, 34), [0, 0]);
  const [dx, dy] = clearOfPickup({ x: 110, y: 100 }, { x: 100, y: 100 }, 34);
  assert.equal(dy, 0);
  assert.equal(110 + dx - 100, 34, "تُدفع حتى يبلغ ما بين المركزين الحدّ");
  // فوقها تماماً — تُدفع إلى أعلى
  assert.deepEqual(clearOfPickup({ x: 100, y: 100 }, { x: 100, y: 100 }, 34), [0, -34]);
});

test("السياراتُ المتقاربةُ تُفرَّق بلا تكدّس، والمتباعدةُ لا تُمسّ", () => {
  const far = declutter([{ x: 0, y: 0 }, { x: 100, y: 0 }], 26);
  assert.deepEqual(far, [[0, 0], [0, 0]]);

  const stacked = [{ x: 50, y: 50 }, { x: 50, y: 50 }, { x: 52, y: 51 }, { x: 49, y: 53 }];
  const offsets = declutter(stacked, 26);
  const shown = stacked.map((p, i) => ({ x: p.x + offsets[i][0], y: p.y + offsets[i][1] }));
  for (let i = 0; i < shown.length; i += 1) {
    for (let j = i + 1; j < shown.length; j += 1) {
      assert.ok(Math.hypot(shown[i].x - shown[j].x, shown[i].y - shown[j].y) > 12, `السيارتان ${i} و${j} لا تتراكبان`);
    }
  }
  // ولا تبتعد سيارةٌ عن موضعها إلا بما يفرّقها
  for (const [x, y] of offsets) assert.ok(Math.hypot(x, y) <= 26.1);
  // ثابتةٌ: الإطارُ التالي يرسمها في المكان نفسِه (لا ارتجاف)
  assert.deepEqual(declutter(stacked, 26), offsets);
});
