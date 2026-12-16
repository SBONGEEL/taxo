// **نظيرُ المالك في الشاشات** (أمرُ المالك ٢٠٢٦-١٢-١٢): «أيُّ حساب طاقمٍ بصلاحيّاتٍ كاملةٍ يرى كلَّ ما يراه المالك» — في اللوحة وتطبيق المشرف.
// **العطبُ المقيس**: تسعَ عشرةَ شاشةً وقائمةٌ تسأل `roles.includes("owner")` فتخفي عن الكامل ما تُظهره للمالك (ومنها بطاقةُ المؤسس).
// **فالسؤالُ بيتُه واحد**: `useActsAsOwner()` في `src/lib/permissions.tsx` — وشاشةٌ تعود إلى سؤال الدور تُسقط البناء.
// usage: node --experimental-strip-types --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = new URL("../src/", import.meta.url).pathname;
const ROLE_CHECK = /\b(?:user|me|session\.user)\?\.roles\?\.includes\("owner"\)/g;

/** **ما يبقى يسأل الدورَ بقصد** — بيتُ السؤال نفسُه، والقائمةُ تُضيف «owner» لأدوار النظير، واسمُ الدور المعروضُ تحت الاسم. */
const ALLOWED: Record<string, number> = {
  "lib/permissions.tsx": 1,
  "components/Shell.tsx": 2,
  // **«دفع الخادم» للمالك بدوره وحدَه** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٣أ: «لا يراه أي مشرف آخر حتى لو كانت صلاحياته كاملة») — الاستثناءُ
  // الوحيدُ من «النظيرُ يرى ما يراه المالك»، والبابُ في الخلفيّة يرفض النظيرَ أيضاً (`OnlyOwner`، وتحرسه `test_full_staff_parity`)
  "components/ServerBillingCard.tsx": 1,
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|jsx?)$/.test(name) ? [path] : [];
  });
}

test("لا شاشةَ تسأل دورَ المالك بنفسها — تسأل useActsAsOwner()", () => {
  const found: string[] = [];
  for (const path of files(SRC)) {
    const rel = relative(SRC, path).split("\\").join("/");
    const count = (readFileSync(path, "utf8").match(ROLE_CHECK) ?? []).length;
    if (count > (ALLOWED[rel] ?? 0)) found.push(`${rel}: ${count}`);
  }
  assert.deepEqual(found, [], "شاشاتٌ تخفي عن «نظير المالك» ما تُظهره للمالك:\n" + found.join("\n"));
});

test("بطاقاتُ المؤسس في مصفوفة الصلاحيّات — تُمنح وتُرى", () => {
  const users = readFileSync(join(SRC, "screens/Users.tsx"), "utf8");
  assert.match(users, /\[FOUNDERS_EXPORT\]:\s*"/);
});
