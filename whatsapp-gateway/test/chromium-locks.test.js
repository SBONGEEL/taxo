/** أقفالُ Chromium البائتة (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٣) — **تُزال الثلاثةُ وحدَها، والجلسةُ لا تُمسّ، والحيُّ لا يُمسّ**. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { clearStaleChromiumLocks } = require("../src/wwebjs");

function profile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wwebjs-locks-"));
  fs.mkdirSync(path.join(dir, "Default"));
  fs.writeFileSync(path.join(dir, "Default", "Cookies"), "session");
  fs.writeFileSync(path.join(dir, "Local State"), "{}");
  return dir;
}

function lock(dir, owner) {
  fs.symlinkSync(owner, path.join(dir, "SingletonLock"));
  fs.symlinkSync("/tmp/no-such-cookie", path.join(dir, "SingletonCookie"));
  fs.symlinkSync("/tmp/no-such-socket", path.join(dir, "SingletonSocket"));
}

test("قفلٌ من «جهازٍ آخر» (حاويةٌ سابقة) يُزال بثلاثته — والجلسةُ باقية", () => {
  const dir = profile();
  lock(dir, "old-container-77");
  const removed = clearStaleChromiumLocks(dir, { hostname: "new-container", alive: () => true });
  assert.deepEqual(removed.sort(), ["SingletonCookie", "SingletonLock", "SingletonSocket"]);
  for (const name of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
    assert.throws(() => fs.lstatSync(path.join(dir, name)));
  }
  assert.equal(fs.readFileSync(path.join(dir, "Default", "Cookies"), "utf8"), "session");
  assert.equal(fs.readFileSync(path.join(dir, "Local State"), "utf8"), "{}");
});

test("قفلٌ على هذا المضيف ورقمُه ميّت (متصفّحٌ قُتل) يُزال", () => {
  const dir = profile();
  lock(dir, "this-host-4242");
  const removed = clearStaleChromiumLocks(dir, { hostname: "this-host", alive: () => false });
  assert.equal(removed.length, 3);
});

test("قفلٌ لمتصفّحٍ حيٍّ على هذا المضيف لا يُمسّ شيءٌ منه", () => {
  const dir = profile();
  lock(dir, "this-host-4242");
  const removed = clearStaleChromiumLocks(dir, { hostname: "this-host", alive: (pid) => pid === 4242 });
  assert.deepEqual(removed, []);
  assert.ok(fs.lstatSync(path.join(dir, "SingletonLock")).isSymbolicLink());
});

test("ملفٌّ شخصيٌّ بلا أقفال أو غيرُ موجود — لا شيءَ ولا خطأ", () => {
  assert.deepEqual(clearStaleChromiumLocks(profile()), []);
  assert.deepEqual(clearStaleChromiumLocks(path.join(os.tmpdir(), "no-such-profile-dir")), []);
});
