#!/usr/bin/env node
/**
 * **فحصُ الحوافّ صفحةً صفحة — لقطاتٌ ومصفوفة** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث، البند ٧ وإضافتاه).
 *
 *   node tools/check-native/edges-run.mjs <customer-app|driver-app|admin-panel> <عنوانُ التطبيق> <مجلّدُ الخرج> [shots|matrix|all]
 *
 * **shots**: كلُّ صفحةٍ ثلاثَ لقطات (أعلاها · منتصفُ التمرير · آخرُها) بعرض ٣٦٠ و٤١٢، فاتحاً وداكناً، بحواشٍ محاكاةٍ لهاتفٍ بثقب
 * كاميرا وأزرار تنقّلٍ ثلاثة (٣٢ فوق، ٤٨ تحت) — **ومع كلِّ لقطةٍ قياسُها** (`edges.mjs`).
 * **matrix**: القياسُ وحدَه (ولقطةُ الآخر) في الحالات الأخرى: صغيرٌ ٣٢٠ (حجمُ العرض الكبير)، كبيرٌ ٤٣٠، تابلت ٨٠٠، بلا ثقب (٢٤)،
 * نتوءٌ طويلٌ بالإيماءات (٤٨ فوق، ١٦ تحت)، والخطُّ ١٣٠٪ (سقفُ `TextZoomPlugin`) بعرضَي ٣٦٠ و٤١٢ — **فاتحاً وداكناً**.
 *
 * والراكبُ والكبتنُ في وضع العرض (`demo/engine.ts`، كـ`check:native`)؛ واللوحةُ على خلفية التطوير المحلّيّة بمفتاحٍ في `ADMIN_TOKEN_FILE`.
 * **ولا إنتاجَ ولا بيانَ حقيقيّ.** والتنقّلُ بين الصفحات داخل التطبيق (`popstate`) لا بإعادة تحميل: الافتتاحيّةُ مرّةً لكلِّ حالة.
 * والخرجُ: `<الخرج>/<app>/<الصفحة>/<الحالة>-<الموضع>.jpg` و`<الخرج>/<app>.json` (كلُّ صفحةٍ وحالةٍ وموضعٍ بمخالفاته).
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { edgeFindings, scrollAll, zoomText } from "./edges.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const [app, base, outDir, mode = "all"] = process.argv.slice(2);
if (!["customer-app", "driver-app", "admin-panel"].includes(app) || !base || !outDir) {
  console.error("الاستعمال: node tools/check-native/edges-run.mjs <customer-app|driver-app|admin-panel> <العنوان> <الخرج> [shots|matrix|all]");
  process.exit(2);
}
const require = createRequire(process.env.PW_FROM ?? join(root, "tools", "check-native", "package.json"));
const { chromium } = require("playwright");

const source = readFileSync(join(root, app, "src", "App.tsx"), "utf8");
const routes = [...new Set([...source.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))]
  .filter((path) => path !== "*" && !path.includes(":"))
  .filter((path) => !/\/return$|\/frame$/.test(path))
  .filter((path) => !process.env.ONLY || process.env.ONLY.split(",").includes(path))
  .sort();
const ADMIN = app === "admin-panel";
const SIGNED_OUT = new Set(ADMIN ? ["/login"] : ["/login", "/register", "/register/documents"]);

const HOLE = { top: 32, bottom: 48 };
const SHOTS = [];
for (const width of [360, 412]) for (const theme of ["light", "dark"]) SHOTS.push({ id: `${width}-${theme}`, width, height: 800, theme, ...HOLE, shots: true });
const MATRIX = [];
for (const theme of ["light", "dark"]) {
  MATRIX.push({ id: `small320-${theme}`, label: "صغير ٣٢٠ (حجمُ العرض الكبير)", width: 320, height: 640, theme, ...HOLE });
  MATRIX.push({ id: `large430-${theme}`, label: "كبير ٤٣٠", width: 430, height: 932, theme, ...HOLE });
  MATRIX.push({ id: `tablet800-${theme}`, label: "تابلت ٨٠٠", width: 800, height: 1280, theme, top: 24, bottom: 48 });
  MATRIX.push({ id: `nonotch-${theme}`, label: "بلا ثقبٍ ولا نتوء، أزرارٌ ثلاثة", width: 412, height: 800, theme, top: 24, bottom: 48 });
  MATRIX.push({ id: `notch-gesture-${theme}`, label: "نتوءٌ طويل، إيماءات", width: 412, height: 860, theme, top: 48, bottom: 16 });
  MATRIX.push({ id: `font130-360-${theme}`, label: "الخطّ الأكبر ١٣٠٪ — ٣٦٠", width: 360, height: 800, theme, ...HOLE, zoom: 130 });
  MATRIX.push({ id: `font130-412-${theme}`, label: "الخطّ الأكبر ١٣٠٪ — ٤١٢", width: 412, height: 800, theme, ...HOLE, zoom: 130 });
  // **اللوحةُ تُفتح على الحاسوب أيضاً** — شاشةٌ عريضةٌ بلا حوافّ
  if (ADMIN) MATRIX.push({ id: `desktop1280-${theme}`, label: "حاسوب ١٢٨٠", width: 1280, height: 800, theme, top: 0, bottom: 0 });
}
const CASES = mode === "shots" ? SHOTS : mode === "matrix" ? MATRIX : [...SHOTS, ...MATRIX];
if (process.env.CASES) CASES.splice(0, CASES.length, ...CASES.filter((c) => process.env.CASES.split(",").includes(c.id)));

const DEMO = JSON.stringify({ token: "native-check", started_at: "2026-11-17T09:41:00Z" });
const adminToken = ADMIN ? readFileSync(process.env.ADMIN_TOKEN_FILE ?? "/tmp/rd-admin-token.new", "utf8").trim() : "";
const storage = (signedIn, theme) =>
  ADMIN
    ? { "taxo.admin.theme": theme, ...(signedIn ? { "taxo.admin.access_token": adminToken } : {}) }
    : {
        "taxo.welcome.seen": "1",
        "taxo.driver.welcome.seen": "1",
        "taxo.driver.welcome.intro.seen": "1",
        "taxo.theme": theme,
        "taxo.driver.theme": theme,
        "taxo.lang": "ar",
        "taxo.shell.open_map": "1",
        ...(signedIn ? { "taxo.demo": DEMO, "taxo.access_token": "demo", "taxo.driver.access_token": "demo" } : {}),
      };

const slug = (path) => (path === "/" ? "home" : path.replace(/^\//, "").replace(/[^A-Za-z0-9]+/g, "-"));
const results = {};
const redirects = {};
const record = (path, caseId, where, findings) => {
  results[path] ??= {};
  results[path][caseId] ??= {};
  results[path][caseId][where] = findings;
};

async function runCase(browser, c) {
  for (const signedIn of [false, true]) {
    const list = routes.filter((path) => SIGNED_OUT.has(path) !== signedIn);
    if (!list.length) continue;
    const ctx = await browser.newContext({ viewport: { width: c.width, height: c.height }, deviceScaleFactor: 1, isMobile: c.width < 700, hasTouch: true, locale: "ar" });
    await ctx.addInitScript((values) => {
      if (sessionStorage.getItem("__edges_seeded")) return;
      localStorage.clear();
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
      sessionStorage.setItem("__edges_seeded", "1");
    }, storage(signedIn, c.theme));
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: c.top, bottom: c.bottom, left: 0, right: 0 } });
    let booted = false;
    for (const path of list) {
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
        await page.waitForTimeout(ADMIN ? 1800 : 1400);
        // **شارةُ «وضع تجريبي» تُخفى في اللقطة** — لا تكون في الإنتاج، وتقع فوق عنوان كلِّ صفحة؛ والملفُّ يقول ذلك (`demoBadgeHidden`)
        // **ومعها مكانُها** (`html.t2-demo #root` يبدأ تحتها بأربعين، ١٥/١٢) — وإلا بقي في أعلى كلِّ لقطةٍ شريطٌ فارغٌ لا يكون في الإنتاج
        await page.addStyleTag({ content: ".demo-banner{display:none!important} html.t2-demo #root{margin-top:0!important;height:100%!important}" }).catch(() => undefined);
        // **تجربةُ الأداة نفسِها** (`INJECT_CSS`): يُعاد خطأٌ معروفٌ فيُرى أن الفحصَ يصيح — فحصٌ لا يُرى يسقط لا يُصدَّق
        if (process.env.INJECT_CSS) await page.addStyleTag({ content: process.env.INJECT_CSS });
        if (c.zoom) await page.evaluate(zoomText, c.zoom);
        const positions = c.shots ? [["top", 0], ["mid", 0.5], ["end", 1]] : [["top", 0], ["end", 1]];
        for (const [where, fraction] of positions) {
          await page.evaluate(scrollAll, fraction);
          await page.waitForTimeout(350);
          // **آخرُ الصفحة بعد أن تستقرّ** (١٥/١٢): قائمةٌ تصل بعد التمرير (حساباتُ التجربة في «الأسواق») تطيل الصفحةَ فتُقاس «النهايةُ» في وسطها
          // ويُرى آخرُ صفٍّ «تحت الشريط» وهو لم يُبلَغ بعد — فيُعاد التمريرُ حتى يثبت الطولُ مرّتين متتاليتين (أربعُ ثوانٍ حدّاً)
          if (where === "end") {
            let last = -1;
            for (let i = 0; i < 8; i++) {
              const h = await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll("*")].filter((el) => el.scrollHeight > el.clientHeight + 4).map((el) => el.scrollHeight)));
              if (h === last) break;
              last = h;
              await page.evaluate(scrollAll, 1);
              await page.waitForTimeout(500);
            }
          }
          const findings = await page.evaluate(edgeFindings, { top: c.top, bottom: c.bottom, where });
          const landed = new URL(page.url()).pathname;
          // **تحويلٌ لا خطأ**: صفحةٌ تحتاج حالاً (رحلةٌ تُقيَّم، دفعةٌ معلّقة) تحوّل في وضع العرض إلى غيرها — يُكتب إلى أين، وتُفحص التي فُتحت
          if (landed !== path) redirects[path] = landed;
          record(path, c.id, where, findings);
          {
            const dir = join(outDir, app, slug(path));
            mkdirSync(dir, { recursive: true });
            await page.screenshot({ path: join(dir, `${c.id}-${where}.jpg`), type: "jpeg", quality: 72 });
          }
        }
        await page.evaluate(scrollAll, 0);
      } catch (error) {
        record(path, c.id, "error", [String(error).slice(0, 160)]);
      }
    }
    await ctx.close();
  }
  console.log(`  ✓ ${app} · ${c.id}`);
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const POOL = Number(process.env.POOL ?? 3);
const queue = [...CASES];
await Promise.all(
  Array.from({ length: POOL }, async () => {
    while (queue.length) await runCase(browser, queue.shift());
  }),
);
await browser.close();

const cases = Object.fromEntries(CASES.map((c) => [c.id, { label: c.label ?? `${c.width} ${c.theme === "dark" ? "داكن" : "فاتح"} — ثقبُ كاميرا وأزرارٌ ثلاثة`, width: c.width, theme: c.theme, top: c.top, bottom: c.bottom, zoom: c.zoom ?? 100 }]));
// **دمجُ إعادةٍ جزئيّة** (`MERGE=1`): ما أُعيد من صفحاتٍ وحالاتٍ يحلّ محلَّ نتيجته في الملفّ القائم، وما سواه يبقى — فلا تُعاد المصفوفةُ كلُّها لإصلاحٍ في صفحة
const jsonPath = join(outDir, `${app}.json`);
if (process.env.MERGE && existsSync(jsonPath)) {
  const old = JSON.parse(readFileSync(jsonPath, "utf8"));
  for (const [path, byCase] of Object.entries(results)) old.results[path] = { ...(old.results[path] ?? {}), ...byCase };
  Object.assign(old.cases, cases);
  Object.assign(old.redirects ??= {}, redirects);
  writeFileSync(jsonPath, JSON.stringify(old, null, 1));
} else {
  writeFileSync(jsonPath, JSON.stringify({ app, base, demoBadgeHidden: !ADMIN, routes, redirects, cases, results }, null, 1));
}
let bad = 0;
for (const [path, byCase] of Object.entries(results)) {
  for (const [caseId, byWhere] of Object.entries(byCase)) {
    for (const [where, findings] of Object.entries(byWhere)) {
      if (!findings.length) continue;
      bad += 1;
      console.log(`  ✗ ${path} · ${caseId} · ${where}: ${findings.join(" | ")}`);
    }
  }
}
for (const [from, to] of Object.entries(redirects)) console.log(`  ↪ ${from} ⇐ تحوّل في وضع العرض إلى ${to}`);
console.log(`\n${bad ? "✗" : "✓"} ${app}: ${routes.length} صفحة × ${CASES.length} حالة — ${bad} موضعاً فيه ملاحظة`);
