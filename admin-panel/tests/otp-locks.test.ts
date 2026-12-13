// **«الأرقام المقفلة» وسلّمُ القفل في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٣) — صفحةٌ لا يبلغها أحدٌ «بابٌ بلا زرّ»، وقفلٌ مخبَّأٌ يُعرض حيّاً وهو منتهٍ.
// **فيُقاس الطريقُ إليها كلُّه**: المسارُ في `App.tsx`، والزرُّ في القائمة، ونقرةُ تنبيه المراقب، ورفضُ الخبء، وحقلُ السلّم يُرسَل.
// usage: node --experimental-strip-types --test tests/otp-locks.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("المسارُ /otp-locks مسجَّلٌ ويحمل الشاشة", () => {
  const app = read("App.tsx");
  assert.match(app, /path="\/otp-locks"/);
  assert.match(app, /<OtpLocksScreen \/>/);
});

test("زرُّ «الأرقام المقفلة» في القائمة", () => {
  assert.match(read("components/Shell.tsx"), /label: "الأرقام المقفلة", icon: "lock", to: "\/otp-locks"/);
});

test("تنبيهُ المراقب بكثرة الأقفال يفتح الصفحة", () => {
  assert.match(read("lib/alert-paths.ts"), /otp_locks_burst: "\/otp-locks"/);
});

test("الأقفالُ لا تُخبَّأ للعمل بلا اتّصال", () => {
  const source = read("lib/offline-cache.ts");
  const deny = source.match(/const DENY = (\/.*\/);/);
  assert.ok(deny, "DENY موجود");
  const pattern = new RegExp(deny[1].slice(1, -1));
  assert.ok(pattern.test("/admin/settings/otp/locks"));
  assert.ok(!pattern.test("/admin/settings/otp"), "إعداداتُ الرمز نفسُها تبقى تُخبَّأ");
});

test("سلّمُ القفل يُرسَل مع الحفظ، والفكُّ بتأكيدٍ صريح", () => {
  assert.match(read("screens/Settings.tsx"), /lock_ladder_minutes: ladderNumbers/);
  assert.match(read("api/endpoints.ts"), /\/unlock`, \{ confirm: true \}/);
});
