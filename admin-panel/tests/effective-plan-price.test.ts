/** **سعرُ الاشتراك الفعليّ في الحاسبة** (أمرُ المالك ٢١/١٢، البند ٥): الشهريُّ في الأردن ٦٠ وعرضُ «TAXO MAN 45» ٢٥٪ للجميع ⇐ ٤٥ —
 *  وعروضُ الكابتن الجديد لا تُعدّ، والمنتهي لا يُعدّ، والسقفُ يُحترم. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { effectivePlanPrice, type OfferLike } from "../src/lib/effective-plan-price.ts";

const monthly = { id: "m", price: "60.000" };
const offer = (over: Partial<OfferLike>): OfferLike => ({
  plan_id: "m", discount_type: "money_percent", discount_value: "25.000", max_discount: null,
  starts_at: null, ends_at: null, is_active: true, audience: "all", ...over,
});
const NOW = Date.parse("2026-12-21T00:00:00Z");

test("عرضُ الجميع ٢٥٪ على الشهريّ ٦٠ ⇐ ٤٥", () => {
  assert.equal(effectivePlanPrice(monthly, [offer({})], NOW), "45.000");
});

test("عرضُ الكابتن الجديد والمطفأُ والمنتهي ولخطّةٍ أخرى لا تُعدّ", () => {
  const ignored = [
    offer({ audience: "new_driver", discount_value: "100" }),
    offer({ is_active: false }),
    offer({ ends_at: "2026-12-01T00:00:00Z" }),
    offer({ starts_at: "2027-01-01T00:00:00Z" }),
    offer({ plan_id: "weekly" }),
  ];
  assert.equal(effectivePlanPrice(monthly, ignored, NOW), "60.000");
});

test("عرضٌ لكلِّ الخطط يُعدّ، والسقفُ يحدّ الخصم، ويُؤخذ الأكبرُ بين عرضين", () => {
  assert.equal(effectivePlanPrice(monthly, [offer({ plan_id: null, discount_value: "10" })], NOW), "54.000");
  assert.equal(effectivePlanPrice(monthly, [offer({ max_discount: "5.000" })], NOW), "55.000");
  assert.equal(effectivePlanPrice(monthly, [offer({ discount_value: "10" }), offer({})], NOW), "45.000");
});

test("بلا عروضٍ هو سعرُ الخطّة، ونوعٌ مجهولٌ لا يُخمَّن", () => {
  assert.equal(effectivePlanPrice(monthly, [], NOW), "60.000");
  assert.equal(effectivePlanPrice(monthly, [offer({ discount_type: "days" })], NOW), "60.000");
});
