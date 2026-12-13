/** «افتح بأي واتساب؟» و«الاتصال من أي شريحة؟» (أمرُ المالك ٢٠٢٦-١٢-١٣) — القرارُ وحدَه، بلا هاتف. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { choose, phoneDigits } from "../src/lib/contact-choice.ts";

const wa = { id: "com.whatsapp", label: "واتساب" };
const biz = { id: "com.whatsapp.w4b", label: "واتساب للأعمال" };

test("لا نسخةَ مثبَّتة ⇐ الطريقُ القديم (wa.me أو tel:)", () => {
  assert.deepEqual(choose([], null), { kind: "fallback" });
});

test("نسخةٌ واحدة ⇐ تُفتح مباشرةً بلا سؤال ولو تذكّر غيرَها", () => {
  assert.deepEqual(choose([biz], "com.whatsapp"), { kind: "direct", option: biz });
});

test("نسختان بلا تذكّر ⇐ «افتح بأي واتساب؟» بالمثبَّت وحدَه", () => {
  assert.deepEqual(choose([wa, biz], null), { kind: "ask", options: [wa, biz] });
});

test("المتذكَّرُ مثبَّت ⇐ مباشرةً؛ وإن أُزيل ⇐ يُسأل من جديد", () => {
  assert.deepEqual(choose([wa, biz], "com.whatsapp.w4b"), { kind: "direct", option: biz });
  assert.deepEqual(choose([wa, { id: "x", label: "ب" }], "com.whatsapp.w4b").kind, "ask");
});

test("الرقمُ أرقامٌ وحدَها", () => {
  assert.equal(phoneDigits("+962 7 9000 0000"), "962790000000");
});
