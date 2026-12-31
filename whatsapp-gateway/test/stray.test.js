"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const stray = path.join(__dirname, "..", "src", "stray.js");

/** وعدٌ مرفوضٌ لا يمسكه أحد، ثمّ عملٌ بعده — كما وقع على الإنتاج */
function run(install, after = "Promise.reject(new Error('bad-request'))") {
  const guard = install ? `require(${JSON.stringify(stray)}).catchStrayRejections({ warn: (_o, m) => console.log("warn", m) });` : "";
  return spawnSync(process.execPath, ["-e", `${guard} ${after}; setTimeout(() => console.log("alive"), 50);`], { encoding: "utf8" });
}

test("بلا الحارس يسقط Node — وهو العطبُ نفسُه", () => {
  assert.notEqual(run(false).status, 0);
});

test("وبه تبقى البوّابةُ تعمل ويُقال ما وقع", () => {
  const out = run(true);
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /warn/);
  assert.match(out.stdout, /alive/);
});

test("واستثناءٌ متزامنٌ لا يُبتلع", () => {
  assert.notEqual(run(true, "setTimeout(() => { throw new Error('broken') }, 5)").status, 0);
});

test("والبوّابةُ تركّبه قبل أن تبدأ أيَّ جلسة", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "src", "index.js"), "utf8");
  const at = source.indexOf("catchStrayRejections(logger)");
  assert.ok(at > 0 && at < source.indexOf("server.listen("));
});
