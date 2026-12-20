/** **وحدةٌ وصلت فارغةً تُعامَل كحزمةٍ ساقطة** — أعطالُ ٨–١٨/١٢ («Cannot read properties of undefined (reading 'HomeScreen')» وأخواتُها):
 * تُعاد الصفحةُ مرّةً بالراية نفسِها بدل حدِّ الخطأ؛ **وما ليس عطلَ استيرادٍ يُرمى كما هو**. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isRecoverableImportError } from "../src/lib/chunk-retry.ts";

test("الوحدةُ الفارغةُ في المتصفّحات الثلاثة تُعاد مرّة", () => {
  assert.equal(isRecoverableImportError(new TypeError("Cannot read properties of undefined (reading 'RegisterScreen')")), true);
  assert.equal(isRecoverableImportError(new TypeError("undefined is not an object (evaluating 'm.HomeScreen')")), true);
  assert.equal(isRecoverableImportError(new TypeError("m is undefined")), true);
});

test("الحزمةُ الساقطةُ كما كانت", () => {
  assert.equal(
    isRecoverableImportError(new TypeError("Failed to fetch dynamically imported module: https://app.tajora.ly/assets/Register-BgZV9JRu.js")),
    true,
  );
  assert.equal(isRecoverableImportError(new Error("Unable to preload CSS for /assets/t2-DqzOsVGE.css")), true);
});

test("وما عداهما يُرمى إلى حدِّ الخطأ باسمه", () => {
  assert.equal(isRecoverableImportError(new Error("blocked")), false);
  assert.equal(isRecoverableImportError(new RangeError("Cannot read properties of undefined (reading 'x')")), false);
  assert.equal(isRecoverableImportError(new TypeError("x.map is not a function")), false);
  assert.equal(isRecoverableImportError(null), false);
});
