// **سجلُّ الأعطال على اللوحة الرئيسيّة** (البند ١٧، §١٣٥) — الخطورةُ ورقمُ البناء.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOf, fromOldBuild, severityOf } from "../src/lib/error-digest.ts";

test("الخطورة: الشاشةُ المتوقّفة عاليةٌ ولو أصابت واحداً، والعددُ يرفعها", () => {
  assert.equal(severityOf({ kind: "boundary", user_count: 1 }), "high");
  assert.equal(severityOf({ kind: "error", user_count: 10 }), "high");
  assert.equal(severityOf({ kind: "rejection", user_count: 3 }), "medium");
  assert.equal(severityOf({ kind: "error", user_count: 2 }), "low");
});

test("رقمُ البناء من «النسخة+البناء» أو رقمٍ وحده، ولا شيء من غيرهما", () => {
  assert.equal(buildOf("1.0.0+1573"), 1573);
  assert.equal(buildOf("1118"), 1118);
  assert.equal(buildOf(null), null);
  assert.equal(buildOf("web"), null);
  assert.equal(fromOldBuild("1.0.0+1118"), true);
  assert.equal(fromOldBuild("1.0.0+1573"), false);
  assert.equal(fromOldBuild(null), false);
});
