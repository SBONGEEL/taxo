/** **خدمةُ «متّصل» لا تُسقط التطبيق** — ثلاثةُ تعطّلاتٍ أصليّةٍ في صفحة الأعطال (٨–١٢/١٢):
 * `AbstractMethodError` في `LocationManager$ListenerTransport` (مستمعُ موقعٍ بـlambda على أندرويد ≤١٠)،
 * و`ForegroundServiceDidNotStartInTimeException`، و`RuntimeException` في `handleServiceArgs` (أماميّةٌ مرفوضةٌ ترمي).
 * الشيفرةُ أصليّةٌ لا تُشغَّل هنا — فيُقرأ نصُّها: صنفٌ كاملٌ لا lambda، والأماميّةُ أوّلَ `onStartCommand` ولا ترمي، والبدءُ من الإضافة لا يرمي. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dir = new URL("../android/app/src/main/java/ly/tajora/driver/", import.meta.url);
const service = readFileSync(new URL("OnlineService.java", dir), "utf8");
const plugin = readFileSync(new URL("OnlinePlugin.java", dir), "utf8");

test("لا مستمعَ موقعٍ بـlambda، والمستمعُ يكتب الطرقَ الأربع", () => {
  assert.doesNotMatch(service, /LocationListener\s+\w+\s*=\s*\(?\s*\w*\s*\)?\s*->/);
  for (const method of ["onLocationChanged", "onStatusChanged", "onProviderEnabled", "onProviderDisabled"]) {
    assert.match(service, new RegExp(`public void ${method}\\(`), method);
  }
});

test("الأماميّةُ أوّلُ عملٍ في onStartCommand، وتُلتقط رفضتُها", () => {
  const start = service.slice(service.indexOf("public int onStartCommand"));
  const foreground = start.indexOf("startForegroundCompat(");
  assert.ok(foreground > 0 && foreground < start.indexOf("if (intent != null)"), "قبل قراءة النداء");
  const compat = service.slice(service.indexOf("private boolean startForegroundCompat"));
  assert.match(compat.slice(0, 1400), /catch \(RuntimeException/);
  assert.match(compat.slice(0, 1400), /stopSelf\(\)/);
});

test("رمزُ الحضور يُنسى مع كلِّ فصل — عابرٍ أو نهائيّ — فلا يعود إلى الخدمة رمزٌ ألغاه الخادم", () => {
  const web = readFileSync(new URL("../src/lib/online-service.ts", import.meta.url), "utf8");
  for (const name of ["degraded", "stop"]) {
    assert.match(web, new RegExp(`${name}: \\(\\) => \\{\\s*pending = null;\\s*call\\("${name}"\\);`), name);
  }
});

test("انقطاعٌ يُعاد وصلُه لا يقول للهاتف «غير متّصل» — وإلا رمى الطلبَ الواصلَ إشعاراً", () => {
  const home = readFileSync(new URL("../src/screens/t2/HomeT2.tsx", import.meta.url), "utf8");
  const call = home.slice(home.indexOf("useDriverLauncher({"));
  assert.match(call.slice(0, 900), /online: online \|\| reconnecting,/);
  // والطرفُ الأصليُّ هو من يرمي — إن زال هذا الشرطُ منه زال سببُ هذا الاختبار
  const alert = readFileSync(new URL("OfferAlert.java", dir), "utf8");
  assert.match(alert, /OnlineService\.receives\([^;]*\)\) \{\s*android\.util\.Log\.i\(OfferTone\.TAG, "push skipped: offline"\)/);
});

// **عطلٌ على الإنتاج ٢/١/٢٠٢٧** (SPEC §١٩٨): خدمةٌ ماتت فكُتب «غيرُ متّصل» ثمّ أيقظها الخادمُ فعادت تبثّ — وأُهمل كلُّ طلبٍ وصلها
test("خدمةٌ عادت من الموت تكتب «متّصل»، ومن لم يوقف بيده يُرسم له ما يصله", () => {
  const service = readFileSync(new URL("OnlineService.java", dir), "utf8");
  assert.match(service, /keepStart\(intent\);[\s\S]{0,400}if \(!degraded\)[^;]*putBoolean\("online", true\)\.apply\(\)/);
  const alert = readFileSync(new URL("OfferAlert.java", dir), "utf8");
  assert.match(alert, /receives\(state\.getBoolean\("online", false\), state\.getBoolean\(OnlineService\.WANTED, false\)\)/);
});

test("بدءُ الخدمة من الإضافة لا يرمي", () => {
  const dispatch = plugin.slice(plugin.indexOf("static boolean dispatch("));
  assert.match(dispatch.slice(0, 900), /try \{[\s\S]*startForegroundService[\s\S]*\} catch \(RuntimeException/);
});
