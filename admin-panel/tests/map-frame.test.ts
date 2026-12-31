// **إطارُ الخريطة الحيّة** (أمرُ المالك ٢٠/١٢ §ج٢) — تفتح على حدود الدولة، وتتّسع لمن خرج عنها، ولا تنتزع التحكّم.
// usage: node --experimental-strip-types --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { COUNTRY_BOUNDS, COUNTRY_FRAME, contains, frameOf, shouldReframe, type Box } from "../src/lib/map-frame.ts";

const JO = COUNTRY_BOUNDS.JO;
const AMMAN: [number, number] = [35.91, 31.95];
const BEIRUT: [number, number] = [35.5, 33.89];
const DAMASCUS: [number, number] = [36.29, 33.51];

test("حدودُ الأردن تحوي عمّانَ والعقبةَ وإربد، ولا تحوي بيروتَ ولا دمشق", () => {
  const inside = (p: [number, number]) => contains(JO, [p, p]);
  assert.ok(inside(AMMAN));
  assert.ok(inside([35.0, 29.53]), "العقبة");
  assert.ok(inside([35.85, 32.55]), "إربد");
  assert.ok(!inside(BEIRUT), "بيروت خارج الإطار — كانت الخريطةُ تُظهر لبنان");
  assert.ok(!inside(DAMASCUS), "دمشق خارج الإطار");
});

test("إطارُ الفتح مدنُ الدولة داخل حدودها — والمدنُ الكبرى كلُّها فيه", () => {
  for (const code of ["JO", "LY", "DZ"] as const) {
    assert.ok(contains(COUNTRY_BOUNDS[code], COUNTRY_FRAME[code]), `${code}: الإطارُ داخل الحدود`);
  }
  const has = (code: "JO" | "LY" | "DZ", p: [number, number], name: string) => assert.ok(contains(COUNTRY_FRAME[code], [p, p]), name);
  has("JO", AMMAN, "عمّان");
  has("JO", [35.0, 29.53], "العقبة");
  has("JO", [35.85, 32.55], "إربد");
  has("JO", [36.21, 32.34], "المفرق");
  has("JO", [36.09, 32.07], "الزرقاء");
  has("LY", [13.19, 32.89], "طرابلس");
  has("LY", [20.07, 32.12], "بنغازي");
  has("LY", [15.09, 32.37], "مصراتة");
  has("LY", [23.96, 32.08], "طبرق");
  has("LY", [14.43, 27.04], "سبها");
  has("DZ", [3.06, 36.75], "الجزائر العاصمة");
  has("DZ", [-0.64, 35.7], "وهران");
  has("DZ", [6.61, 36.36], "قسنطينة");
  has("DZ", [7.77, 36.9], "عنّابة");
  has("DZ", [5.33, 31.95], "ورقلة");
  // **وهو أضيقُ من الحدود فلا يُظهر الجيرانَ على شاشة الهاتف** — بيروتُ ودمشقُ أبعدُ عن إطار الأردنّ منهما عن حدوده
  assert.ok(COUNTRY_FRAME.JO[1][1] < 32.8, "شمالُ الإطار إربدُ والرمثا لا دمشق");
});

test("طرابلسُ في ليبيا والجزائرُ العاصمةُ في الجزائر، وكلُّ دولةٍ بحدودها", () => {
  assert.ok(contains(COUNTRY_BOUNDS.LY, [[13.19, 32.89], [13.19, 32.89]]));
  assert.ok(contains(COUNTRY_BOUNDS.DZ, [[3.06, 36.75], [3.06, 36.75]]));
  assert.ok(!contains(COUNTRY_BOUNDS.JO, [[13.19, 32.89], [13.19, 32.89]]));
});

test("كباتنُ وحرارةٌ داخل الدولة لا يغيّرون الإطار", () => {
  assert.deepEqual(frameOf(JO, [AMMAN, [35.0, 29.53]]), JO);
});

test("من خرج عن الحدود يوسّع الإطارَ ليشمله — والحدودُ كلُّها باقيةٌ فيه", () => {
  const wide = frameOf(JO, [AMMAN, DAMASCUS]);
  assert.ok(contains(wide, JO));
  assert.ok(contains(wide, [DAMASCUS, DAMASCUS]));
  assert.equal(wide[1][1], DAMASCUS[1]);
});

test("كابتنٌ أردنيٌّ متّصلٌ من طرابلس لا يُبعد خريطةَ الأردنّ عن عمّان", () => {
  assert.deepEqual(frameOf(COUNTRY_FRAME.JO, [AMMAN, [13.19, 32.89]]), COUNTRY_FRAME.JO);
  assert.ok(contains(frameOf(COUNTRY_FRAME.JO, [DAMASCUS, [13.19, 32.89]]), [DAMASCUS, DAMASCUS]), "والقريبُ من الحدود يبقى");
});

test("إحداثيٌّ ناقصٌ أو مستحيلٌ لا يوسّع شيئاً", () => {
  assert.deepEqual(frameOf(JO, [[Number.NaN, 31], [35, Number.POSITIVE_INFINITY], [0, 95], [200, 30]]), JO);
});

test("يُعاد التأطيرُ لدولةٍ جديدةٍ ولمستطيلٍ كبر — لا مع كلِّ استطلاعٍ ولا بعد يد المشرف", () => {
  const key = "jo";
  assert.equal(shouldReframe(null, key, JO), true, "أوّلُ فتح");
  const prev = { key, box: JO, touched: false };
  assert.equal(shouldReframe(prev, key, JO), false, "الاستطلاعُ نفسُه لا يعيد التأطير");
  const wide: Box = frameOf(JO, [DAMASCUS]);
  assert.equal(shouldReframe(prev, key, wide), true, "كابتنٌ خارج الحدود يوسّع");
  assert.equal(shouldReframe({ ...prev, touched: true }, key, wide), false, "بعد أن حرّك المشرفُ الخريطةَ لا تُنتزع منه");
  assert.equal(shouldReframe({ ...prev, touched: true }, "ly", COUNTRY_BOUNDS.LY), true, "تبديلُ الدولة يعيد التأطيرَ دائماً");
});
