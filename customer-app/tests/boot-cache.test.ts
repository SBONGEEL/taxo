/** **ذاكرةُ الإقلاع** (`lib/boot-cache`) — تُقرأ كما كُتبت، ولا تُقرأ قديمةً ولا بشكلٍ آخر، وتُمحى مع الجلسة. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
};

/** الملفُّ يستورد `@capacitor/core` — يُحمَّل بنسخةٍ تقول «على الجهاز» كما في الحزمة */
async function load(native: boolean) {
  const { stripTypeScriptTypes } = await import("node:module");
  const source = readFileSync(new URL("../src/lib/boot-cache.ts", import.meta.url), "utf8").replace(
    /import \{ Capacitor \} from "@capacitor\/core";/,
    `const Capacitor = { isNativePlatform: () => ${native} };`,
  );
  return import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString("base64")}`);
}

test("تُقرأ كما كُتبت، وتُهمل بعد أسبوع", async () => {
  const { readBoot, writeBoot } = await load(true);
  writeBoot("user", { id: "1", name: "س" }, 1_000);
  assert.deepEqual(readBoot("user", 2_000), { id: "1", name: "س" });
  assert.equal(readBoot("user", 1_000 + 8 * 24 * 3600 * 1000), null);
  // ساعةُ الهاتف رجعت إلى الوراء — لا يُوثق بعمرٍ سالب
  assert.equal(readBoot("user", 500), null);
});

test("شكلٌ مجهولٌ أو تالفٌ لا يُقرأ ولا يُسقط الفتح", async () => {
  const { readBoot } = await load(true);
  store.set("taxo.boot.config", "{لا json");
  assert.equal(readBoot("config"), null);
  store.set("taxo.boot.config", JSON.stringify({ v: 0, at: Date.now(), value: { countries: [] } }));
  assert.equal(readBoot("config"), null);
});

test("الحسابُ يُمحى مع الجلسة والإعداداتُ تبقى", async () => {
  const { clearBootUser, readBoot, writeBoot } = await load(true);
  writeBoot("user", { id: "1" });
  writeBoot("config", { countries: [] });
  clearBootUser();
  assert.equal(readBoot("user"), null);
  assert.deepEqual(readBoot("config"), { countries: [] });
});

test("في المتصفّح لا يُكتب شيء", async () => {
  store.clear();
  const { readBoot, writeBoot } = await load(false);
  writeBoot("user", { id: "1" });
  assert.equal(store.size, 0);
  assert.equal(readBoot("user"), null);
});

test("الجوابُ نفسُه يُبقي المرجعَ نفسَه", async () => {
  const { sameOr } = await load(true);
  const before = { id: "1", gender: null };
  assert.equal(sameOr(before, { id: "1", gender: null }), before);
  assert.notEqual(sameOr(before, { id: "1", gender: "female" }), before);
});
