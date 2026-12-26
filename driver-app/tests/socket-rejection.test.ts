/** **رفضُ المقبس بـ4401 لا يُخرج الكابتنَ من الاستقبال حتى تُجدَّد الجلسةُ مرّة** (أمرُ المالك ٢٠٢٦-١٢-٢٦ السابع).
 * القرارُ صِرفٌ فيُقاس هنا بحالاته الأربع؛ ووصلُه في `socket.ts` يُقرأ نصُّه — فقرارٌ صحيحٌ لا يناديه أحدٌ بابٌ بلا زرّ. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { afterUnauthorized } from "../src/lib/socket-rejection.ts";

const socket = readFileSync(new URL("../src/lib/socket.ts", import.meta.url), "utf8");
const onclose = socket.slice(socket.indexOf("socket.onclose = (event) => {"), socket.indexOf("socket.onerror = () =>"));

test("رمزٌ منتهٍ والتجديدُ نجح ⇒ يُعاد الوصل", async () => {
  let calls = 0;
  const verdict = await afterUnauthorized(false, async () => {
    calls += 1;
    return true;
  });
  assert.equal(verdict, "reconnect");
  assert.equal(calls, 1);
});

test("الخادمُ قال إن الجلسةَ انتهت ⇒ نهائيّ", async () => {
  assert.equal(await afterUnauthorized(false, async () => false), "permanent");
});

test("التجديدُ لم يبلغ الخادم ⇒ عابرٌ يُعاد، لا حكمٌ على الجلسة", async () => {
  const verdict = await afterUnauthorized(false, async () => {
    throw new Error("network");
  });
  assert.equal(verdict, "retry");
});

test("رفضٌ ثانٍ بعد تجديدٍ ناجحٍ بلا فتح ⇒ نهائيٌّ بلا تجديدٍ آخر (لا حلقة)", async () => {
  let calls = 0;
  const verdict = await afterUnauthorized(true, async () => {
    calls += 1;
    return true;
  });
  assert.equal(verdict, "permanent");
  assert.equal(calls, 0);
});

test("المقبسُ يسأل القرارَ عند 4401 ولا يحكم قبله", () => {
  const branch = onclose.slice(onclose.indexOf("event.code === WS_UNAUTHORIZED"));
  assert.ok(branch.length > 0, "فرعُ 4401 موجود");
  assert.match(branch, /afterUnauthorized\(this\.renewed, refreshNow\)/);
  // قبل أن يعود القرار: منقطعٌ يُعاد وصلُه — لا «نهائيّ»
  const before = branch.slice(0, branch.indexOf("afterUnauthorized("));
  assert.match(before, /this\.options\.onClose\?\.\(false\)/);
  assert.doesNotMatch(before, /this\.closed = true|this\.reject\(/);
  // والأحكامُ الثلاثة موصولة
  assert.match(branch, /verdict === "permanent"[\s\S]*this\.reject\(reason\)/);
  assert.match(branch, /verdict === "reconnect"[\s\S]*this\.renewed = true;[\s\S]*this\.connect\(\)/);
  assert.match(branch, /this\.retryLater\(\)/);
  // ومن أوقف الاستقبالَ بيده أثناء التجديد لا يُعاد وصلُه
  assert.match(branch, /if \(this\.closed\) return;/);
});

test("4403 يبقى رفضاً لا يُعاد، وقبولُ الخادم — لا فتحُ المقبس — يصفّر علامةَ التجديد", () => {
  assert.match(onclose, /event\.code === WS_FORBIDDEN\) \{\s*this\.reject\(event\.reason\);\s*return;/);
  // **الخادمُ يفتح ثمّ يرفض**: تصفيرُها عند الفتح يجعل الحارسَ لا يحكم أبداً، فتدور حلقةُ تجديدٍ بلا نهاية
  const welcomed = socket.slice(socket.indexOf("private welcomed() {"), socket.indexOf("private retryLater() {"));
  assert.match(welcomed, /this\.renewed = false;/);
  assert.equal([...socket.matchAll(/this\.renewed = false;/g)].length, 1);
  const reject = socket.slice(socket.indexOf("private reject(reason: string)"));
  assert.match(reject.slice(0, 500), /this\.closed = true;[\s\S]*onRejected[\s\S]*onClose\?\.\(true\)/);
});
