// **لا كابتنَ يسقط من الخريطة** — كلُّ من في القائمة سيّارةٌ أو في دائرةٍ بعددها (أمرُ المالك ١/١/٢٠٢٧)
// usage: node --experimental-strip-types --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { bunches, type Spot } from "../src/lib/map-cluster.ts";
import { COUNTRY_BOUNDS, COUNTRY_FRAME, contains, focusOf, tallBox } from "../src/lib/map-frame.ts";
import { emptyFeed, feedAnswered, feedFor, isLate } from "../src/lib/live-feed.ts";

const spot = (id: number, x: number, y: number): Spot => ({ id: `c${id}`, x, y });

test("كلُّ كابتنٍ مرّةً واحدةً بالضبط — في كلِّ توزيعٍ وكلِّ نصف قطر", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 300; round += 1) {
    const count = Math.floor(random() * 60);
    const spots = Array.from({ length: count }, (_, i) => spot(i, random() * 400, random() * 500));
    const { loose, groups } = bunches(spots, random() * 90);
    const drawn = [...loose, ...groups.flatMap((group) => group.ids)].sort();
    assert.deepEqual(drawn, spots.map((s) => s.id).sort());
    assert.ok(groups.every((group) => group.ids.length > 1));
  }
});

test("كباتنُ في موضعٍ واحدٍ دائرةٌ بعددهم، والبعيدُ سيّارتُه", () => {
  const { loose, groups } = bunches([spot(1, 10, 10), spot(2, 10, 10), spot(3, 12, 11), spot(4, 300, 300)], 46);
  assert.deepEqual(loose, ["c4"]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].ids.length, 3);
});

test("الخريطةُ تفتح على الكباتن في وسطها داخل دولتهم", () => {
  const amman: [number, number][] = [[35.91, 31.95], [35.87, 32.03], [36.09, 32.07]];
  const box = focusOf("JO", amman);
  assert.ok(amman.every((p) => contains(box, [p, p])));
  assert.ok(box[1][1] - box[0][1] < 1.2, "قريبةٌ على عمّان لا على الدولة كلِّها");
  const middle = (box[0][0] + box[1][0]) / 2;
  assert.ok(Math.abs(middle - 35.98) < 0.05, "والكباتنُ في الوسط");
  // ومن في بلدٍ آخر لا يُبعدها
  assert.deepEqual(focusOf("JO", [...amman, [13.19, 32.89]]), box);
  // وبلا أحدٍ مدنُ الدولة
  for (const code of ["JO", "LY", "DZ"] as const) assert.deepEqual(focusOf(code, []), COUNTRY_FRAME[code]);
  for (const code of ["JO", "LY", "DZ"] as const) assert.ok(contains(COUNTRY_BOUNDS[code], COUNTRY_FRAME[code]));
});

test("كابتنٌ واحدٌ لا تُلصق به الخريطة", () => {
  const box = focusOf("JO", [[35.91, 31.95]]);
  assert.ok(box[1][0] - box[0][0] >= 0.29 && box[1][1] - box[0][1] >= 0.29);
});

test("انقطاعٌ يُبقي آخرَ ما ظهر، وتبديلُ الدولة لا يعرض كباتنَ الدولة السابقة", () => {
  const feed = emptyFeed<string>();
  assert.equal(feedFor(feed, "JO"), null);
  feedAnswered(feed, "JO", "عمّان", 1000);
  assert.equal(feedFor(feed, "JO")?.value, "عمّان");
  // جوابٌ متأخّرٌ للأردن وصل بعد أن بُدّلت إلى ليبيا — يُحفظ له ولا يظهر لها
  feedAnswered(feed, "JO", "عمّان 2", 2000);
  assert.equal(feedFor(feed, "LY"), null);
  assert.equal(feedFor(feed, "JO")?.value, "عمّان 2");
  assert.equal(isLate(feedFor(feed, "JO"), 2000 + 14_000, 5_000), false);
  assert.equal(isLate(feedFor(feed, "JO"), 2000 + 16_000, 5_000), true, "ثلاثُ دوراتٍ بلا جواب ⇒ جارٍ التحديث");
  assert.equal(isLate(null, 5000, 5_000), true);
});

test("على شاشةٍ طويلةٍ لا تظهر أوروبا فوق ليبيا والجزائر", () => {
  for (const code of ["LY", "DZ", "JO"] as const) {
    const box = tallBox(COUNTRY_FRAME[code], 360, 600);
    assert.equal(box[1][1], COUNTRY_FRAME[code][1][1], "الشمالُ مكانَه");
    assert.ok(contains(box, COUNTRY_FRAME[code]));
  }
  assert.deepEqual(tallBox(COUNTRY_FRAME.LY, 1200, 500), COUNTRY_FRAME.LY, "والعريضةُ كما هي");
});
