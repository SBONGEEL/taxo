"use strict";
// **فصلُ الجهاز من الهاتف يُعيد رمزاً ولا يمحو شيئاً** (عطبُ ٢٠٢٦-١٢-١٠، البند ٠): كانت Baileys 7 تبقى «تنتظر رمزاً» ثلاثةَ أيامٍ
// بلا رمز، لأن `401 device_removed` كان يوقف المحاولات ويُبقي المفاتيحَ الميّتة. والآن تُنقل المفاتيحُ جانباً ويُبدأ من جديد.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Session } = require("../src/session");

test("401 بعد ربطٍ سابق: المفاتيحُ تُنقل جانباً (لا تُمحى) والمجلّدُ فارغٌ لرمزٍ جديد", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wa-retire-"));
  const dir = path.join(root, "auth-v7");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "creds.json"), "{}");
  const s = new Session({ engine: "baileys", authDir: dir });
  s._lib = { DisconnectReason: { loggedOut: 401, forbidden: 403 } };
  s._stopped = true; // لا بدءَ حقيقيّاً في الاختبار
  s._since = new Date().toISOString();
  s._onUpdate({ connection: "close", lastDisconnect: { error: { output: { statusCode: 401 }, message: "Connection Failure" } } });
  const retired = fs.readdirSync(root).filter((n) => n.startsWith("auth-v7.retired-"));
  assert.strictEqual(retired.length, 1, "نسخةٌ واحدةٌ منقولة");
  assert.ok(fs.existsSync(path.join(root, retired[0], "creds.json")), "المفاتيحُ القديمةُ باقيةٌ في النسخة");
  assert.deepStrictEqual(fs.readdirSync(dir), [], "المجلّدُ الحيُّ فارغٌ فيولّد رمزاً");
  assert.strictEqual(s.snapshot().needs_human, true);
  assert.strictEqual(s.snapshot().state, "awaiting_qr");
});

test("«ينتظر رمزاً» بلا رمزٍ ثلاثَ دقائق = متوقّف، ومع رمزٍ لا", () => {
  const s = new Session({ engine: "baileys", authDir: fs.mkdtempSync(path.join(os.tmpdir(), "wa-stall-")) });
  s._state = "awaiting_qr";
  s._qr = null;
  assert.strictEqual(s.stalled, false);
  s._noQrSince = Date.now() - 181_000;
  assert.strictEqual(s.stalled, true);
  s._qr = "x";
  assert.strictEqual(s.stalled, false);
});
