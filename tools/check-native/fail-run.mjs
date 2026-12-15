#!/usr/bin/env node
/**
 * **«الخطأُ يُقال» — كلُّ صفحةٍ وطلباتُها تسقط** (أمرُ المالك ٢٠٢٦-١٢-١٥، الرابع: «حالاتُ التحميل والخطأ والصفحاتُ الفارغة» من قواعد الكابتن؛
 * `design/TAXO-UI-RULES.md` §٦). **ما يسأله**: إذا تعذّر كلُّ طلبِ بياناتٍ في الصفحة، أتقول الصفحةُ ذلك — أم تبقى عنواناً فوق فراغ؟
 * وقِيس سببُه على S21 ١٥/١٢: «عروضي» كانت تبلع خطأَ طلبها (`catch(() => undefined)`) فلا تحميلَ ولا خطأَ ولا «فارغ».
 *
 *   node tools/check-native/fail-run.mjs <customer-app|driver-app|admin-panel> <عنوانُ الواجهة> <ملفُّ الرمز> <الخرج>
 *
 * **حسابُ تجربةٍ على خلفية التطوير المحلّيّة وحدَها** (رمزٌ قصيرُ العمر يُصنع هناك — لا كلمةَ مرور، ولا إنتاج). يمرّ إلى الخلفيّة ما يُقلع
 * به التطبيقُ وحده (`/auth/me` و`/config` والعامّ)، **وكلُّ طلبٍ غيرِه يُجاب ٥٠٣** بنصٍّ عربيٍّ كما تُجيب الخلفيّة. ثمّ لكلِّ صفحة:
 * `edgeFindings` في أعلاها (ومعه «صفحةٌ بعنوانٍ وحده»)، **وهل في الصفحة ما يقول إن شيئاً تعذّر** (`role="alert"`، `.t2-note.danger`، «تعذّر/أعد
 * المحاولة/غير متاح») — وما لم يقل يُسرد بلقطته **للمراجعة بالعين** (صفحةٌ ثابتةٌ بلا طلبٍ لا يلزمها خطأ).
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { edgeFindings } from "./edges.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const [app, base, tokenFile, outDir] = process.argv.slice(2);
if (!["customer-app", "driver-app", "admin-panel"].includes(app) || !base || !tokenFile || !outDir) {
  console.error("الاستعمال: fail-run.mjs <customer-app|driver-app|admin-panel> <العنوان> <ملفُّ الرمز> <الخرج>");
  process.exit(2);
}
const require = createRequire(process.env.PW_FROM ?? join(root, "tools", "check-native", "package.json"));
const { chromium } = require("playwright");

const ADMIN = app === "admin-panel";
const SIGNED_OUT = new Set(ADMIN ? ["/login"] : ["/login", "/register", "/register/documents"]);
const source = readFileSync(join(root, app, "src", "App.tsx"), "utf8");
const routes = [...new Set([...source.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))]
  .filter((path) => path !== "*" && !path.includes(":") && !/\/return$|\/frame$/.test(path) && !SIGNED_OUT.has(path))
  .filter((path) => !process.env.ONLY || process.env.ONLY.split(",").includes(path))
  .sort();
const token = readFileSync(tokenFile, "utf8").trim();
const theme = process.env.THEME ?? "light";
const storage = ADMIN
  ? { "taxo.admin.theme": theme, "taxo.admin.access_token": token }
  : {
      "taxo.welcome.seen": "1",
      "taxo.driver.welcome.seen": "1",
      "taxo.driver.welcome.intro.seen": "1",
      "taxo.theme": theme,
      "taxo.driver.theme": theme,
      "taxo.lang": "ar",
      "taxo.shell.open_map": "1",
      "taxo.update.snoozed_until": String(Date.now() + 7 * 24 * 3600 * 1000),
      [app === "customer-app" ? "taxo.access_token" : "taxo.driver.access_token"]: token,
    };
// **ما يُقلع به التطبيقُ يمرّ** — وغيرُه يسقط
const BOOT = /\/api\/v1\/(auth\/me|auth\/method|config|public\/|countries|app-version|version)(\?|$|\/)/;
const FAIL = JSON.stringify({ code: "unavailable", message: "الخدمةُ غيرُ متاحةٍ الآن — أعد المحاولة بعد قليل" });

const told = () => {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && st.visibility !== "hidden" && st.display !== "none";
  };
  if ([...document.querySelectorAll('[role="alert"], .t2-note.danger, .t2-error, .ad-error, .alert-danger')].some(visible)) return true;
  return /تعذّر|تعذر|أعد المحاولة|غيرُ متاح|غير متاح|لا اتّصال|لا اتصال/.test(document.body.innerText);
};

const slug = (path) => (path === "/" ? "home" : path.replace(/^\//, "").replace(/[^A-Za-z0-9]+/g, "-"));
const results = {};
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "ar" });
await ctx.addInitScript((values) => {
  if (sessionStorage.getItem("__fail_seeded")) return;
  localStorage.clear();
  for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  sessionStorage.setItem("__fail_seeded", "1");
}, storage);
await ctx.route(/\/api\/v1\//, (route) => {
  if (route.request().method() === "GET" && BOOT.test(route.request().url())) return route.continue();
  return route.fulfill({ status: 503, contentType: "application/json", body: FAIL });
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 32, bottom: 48, left: 0, right: 0 } });
let booted = false;
for (const path of routes) {
  try {
    if (!booted) {
      await page.goto(`${base.replace(/\/$/, "")}${path}`, { waitUntil: "load", timeout: 45000 });
      await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 20000 }).catch(() => undefined);
      booted = true;
    } else {
      await page.evaluate((to) => {
        window.history.pushState({}, "", to);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, path);
    }
    await page.waitForTimeout(2600);
    const findings = await page.evaluate(edgeFindings, { top: 32, bottom: 48, where: "top" });
    const said = await page.evaluate(told);
    const landed = new URL(page.url()).pathname;
    results[path] = { landed, findings, told: said };
    const dir = join(outDir, app);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: join(dir, `${slug(path)}.jpg`), type: "jpeg", quality: 70 });
    const notes = [...findings, ...(said ? [] : ["لا يقول إن شيئاً تعذّر — يُراجَع بلقطته"])];
    console.log(`  ${findings.length ? "✗" : said ? "✓" : "?"} ${path}${landed !== path ? ` ↪ ${landed}` : ""}${notes.length ? " · " + notes.join(" | ") : ""}`);
  } catch (error) {
    results[path] = { error: String(error).slice(0, 160) };
    console.log(`  ✗ ${path} · ${String(error).slice(0, 120)}`);
  }
}
await browser.close();
writeFileSync(join(outDir, `${app}-fail.json`), JSON.stringify({ app, routes, results }, null, 1));
const bad = Object.values(results).filter((r) => r.error || r.findings?.length).length;
const silent = Object.values(results).filter((r) => r.told === false).length;
console.log(`\n${bad ? "✗" : "✓"} ${app} — ${routes.length} صفحةً وطلباتُها ساقطة: ${bad} فيها ملاحظة، و${silent} لا تقول شيئاً (تُراجَع بلقطاتها)`);
