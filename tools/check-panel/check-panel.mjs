#!/usr/bin/env node
/**
 * **check:panel** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦) — «اختبارٌ تلقائيٌّ يمنع نشرَ أيِّ صفحةٍ فيها نصٌّ خارج الشاشة أو زرٌّ مغطّى».
 *
 *     VITE_API_BASE_URL=http://api.panel.test npx vite build   # في admin-panel
 *     node tools/check-panel/check-panel.mjs [--only /waiting-rides] [--shots مجلّد] [--negate]
 *
 * يقرأ الصفحاتِ من `App.tsx` والأبوابَ من `endpoints.ts` (`fixtures.mjs`) — **فلا قائمةَ تُنسى**، ويفتح كلَّ صفحةٍ وكلَّ لسانٍ فيها وكلَّ سجلٍّ يُفتح
 * برابط، بعرض ٣٦٠ (هاتفُ المالك) و٤١٢، مرّةً بكلِّ حقلٍ مملوءٍ طويلاً ومرّةً بالفارغ فارغاً. ولا خادمَ ولا إنتاج: الأجوبةُ من هنا.
 *
 * **وصفحةٌ لم تُرسم سقوطٌ لا تخطٍّ** — وإلا خرجت خضراءَ وهي بيضاء. و`--negate` يزرع العطبَ الذي وقع (شارةٌ لا تلتفّ، وصفحةٌ بلا حيّز الشريط)
 * ويسقط إن لم يُرَ.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { readDoors } from "./fixtures.mjs";
import { findings } from "./measure.mjs";
import { ALLOWED, EXTRA_ROUTES, override } from "./pages.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const HERE = dirname(fileURLToPath(import.meta.url));
const PANEL = join(HERE, "..", "..", "admin-panel");
const DIST = process.env.PANEL_DIST ?? join(PANEL, "dist");
const arg = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : null);
const NEGATE = process.argv.includes("--negate");
const SHOTS = arg("--shots");
const only = arg("--only")?.split(",");
const SITE = "http://panel.test";
const ID = "00000000-0000-4000-8000-000000000001";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg" };

if (!existsSync(join(DIST, "index.html"))) throw new Error("ابنِ اللوحة أوّلاً: VITE_API_BASE_URL=http://api.panel.test npx vite build");

const app = readFileSync(join(PANEL, "src/App.tsx"), "utf8");
const pages = [...app.matchAll(/<Route\s+path="([^"*]+)"/g)].map((m) => m[1]);
const redirects = new Set([...app.matchAll(/<Route path="([^"]+)" element=\{<Navigate/g)].map((m) => m[1]));
if (pages.length < 90) throw new Error(`لم تُقرأ صفحاتُ App.tsx (${pages.length})`);
const routes = [...pages.filter((p) => !redirects.has(p) && p !== "/login").map((p) => p.replace(":code", "JO").replace(/:\w+/g, ID)), ...EXTRA_ROUTES];
const wanted = NEGATE ? [`/waiting-rides?ride=${ID}`] : only ? routes.filter((r) => only.some((o) => r === o || r.startsWith(o + "?"))) : routes;

const doors = readDoors(PANEL);
console.log(`check:panel — ${wanted.length} صفحة · ${doors.count} باباً`);

const RUNS = [
  { variant: "full", width: 360, height: 780 },
  { variant: "bare", width: 360, height: 780 },
  { variant: "full", width: 412, height: 915 },
];
const POISON = ".ad-chip,.ad-wait-why,.ad-btn{white-space:nowrap!important;height:24px!important;max-width:none!important}.ad-wait-cap-main{overflow-wrap:normal!important;width:max-content}.ad-main>.ad-page{padding-bottom:0!important}";

const browser = await chromium.launch({ args: ["--disable-gpu", "--disable-webgl", "--disable-3d-apis"] });
const bad = new Map();
const unknown = new Map();
const fonts = new Map();
let measured = 0;
const add = (route, run, list) => {
  for (const line of list) {
    if (ALLOWED.some((a) => (a.route === "*" || route.startsWith(a.route)) && line.includes(a.text))) continue;
    const key = `${route.replaceAll(ID, "…")} — ${line.replace(/\(\d.*?\)$/, "").trim()}`;
    bad.set(key, `${run.variant} ${run.width}`);
  }
};

async function context(run) {
  const ctx = await browser.newContext({ viewport: { width: run.width, height: run.height }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, locale: "ar-JO", timezoneId: "Asia/Amman", serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    localStorage.setItem("taxo.admin.access_token", "a.b.c");
    localStorage.setItem("taxo.admin.refresh_token", "r");
    localStorage.setItem("taxo.admin.country", "JO");
    localStorage.setItem("taxo.admin.theme", "light");
  });
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === SITE) {
      const path = decodeURIComponent(url.pathname);
      const file = join(DIST, path);
      const found = extname(path) && existsSync(file);
      if (extname(path) && !found) return route.fulfill({ status: 404, body: "" });
      const from = found ? file : join(DIST, "index.html");
      return route.fulfill({ status: 200, contentType: MIME[extname(from)] ?? "application/octet-stream", body: readFileSync(from) });
    }
    // **الخطُّ الحقيقيُّ شرطُ القياس** — بخطٍّ بديلٍ تصير الأيقونةُ كلمةً ويتبدّل عرضُ كلِّ سطر. يُجلب مرّةً ويُعاد من الذاكرة
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
      const kept = fonts.get(url.href) ?? route.fetch().then(async (r) => ({ status: r.status(), headers: r.headers(), body: await r.body() }));
      fonts.set(url.href, kept);
      try {
        return await route.fulfill(await kept);
      } catch {
        fonts.delete(url.href);
        return route.abort().catch(() => undefined);
      }
    }
    if (!url.pathname.startsWith("/api/v1")) return route.abort();
    const headers = { "access-control-allow-origin": SITE, "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-allow-credentials": "true" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = url.pathname.slice("/api/v1".length);
    let body = route.request().method() === "GET" ? doors.answer(path, run.variant) : {};
    body = override(path, body, run.variant);
    if (body === undefined) {
      unknown.set(path.replace(/[0-9a-f-]{36}/g, "…"), true);
      return route.fulfill({ status: 404, headers, contentType: "application/json", body: '{"code":"not_found","message":"غير موجود"}' });
    }
    return route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify(body ?? null) });
  });
  return ctx;
}

const settle = async (page) => {
  await page.waitForFunction(() => ((document.querySelector(".ad-page") ?? document.getElementById("root"))?.innerText ?? "").trim().length > 3, null, { timeout: 12_000 }).catch(() => undefined);
  // **الافتتاحيّةُ والترحيبُ يمضيان وحدَهما بعد ثوانٍ** — لا يُنتظران في كلِّ صفحة: تُخفى الطبقتان ويُقاس ما تحتهما
  await page.addStyleTag({ content: "#boot,.aw{display:none!important}" });
  const drawn = await page.evaluate(async () => {
    await Promise.allSettled([document.fonts.load('400 16px "Readex Pro"', "راكب"), document.fonts.load('400 24px "Material Symbols Rounded"', "menu")]);
    await document.fonts.ready;
    return [...document.fonts].some((f) => /Readex/.test(f.family) && f.status === "loaded");
  });
  if (!drawn) throw new Error("خطُّ اللوحة لم يُحمَّل — القياسُ بغيره لا يقول شيئاً");
  await page.waitForTimeout(450);
  await still(page);
};

/** **نافذةٌ تظهر بالتدريج ليست غطاءً** (CI ‏2/1/2027: سقط مرّتين وخضر مرّةً للإيداع نفسِه) — على جهازٍ بطيءٍ قيست وهي شفّافةٌ وستارُها فوق الصفحة.
 *  فيُنتظر آخرُ حركةٍ لها نهاية */
const still = (page) =>
  page.evaluate(async () => {
    for (let quiet = 0, n = 0; quiet < 2 && n < 30; n++) {
      const moving = document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
      quiet = moving.length ? 0 : quiet + 1;
      await new Promise((done) => setTimeout(done, 80));
    }
  });

/** **صفحةٌ تدور بلا نهاية لا تُعلّق الفحصَ** — تُقطع وتُعدّ سقوطاً */
const PAGE_LIMIT_MS = 60_000;
async function visit(ctx, run, route) {
  const started = Date.now();
  const page = await ctx.newPage();
  let timer;
  const late = new Promise((done) => (timer = setTimeout(() => done("late"), PAGE_LIMIT_MS)));
  if ((await Promise.race([look(page, run, route), late])) === "late") add(route, run, ["الصفحةُ علقت ولم تُقَس"]);
  clearTimeout(timer);
  await Promise.race([page.close(), new Promise((done) => setTimeout(done, 5000))]);
  if (process.env.PANEL_VERBOSE) console.log(`${run.variant} ${run.width} ${route.replaceAll(ID, "…")} ${Date.now() - started}ms`);
}

async function look(page, run, route, again = false) {
  const crashed = [];
  page.on("pageerror", (error) => crashed.push(String(error).slice(0, 160)));
  page.on("console", (line) => {
    if (line.type() === "error" && /TypeError|RangeError|ReferenceError/.test(line.text())) crashed.push(line.text().slice(0, 200));
  });
  page.on("dialog", (dialog) => void dialog.dismiss());
  try {
    await page.goto(SITE + route, { waitUntil: "domcontentloaded" });
    await settle(page);
    if (NEGATE) await page.addStyleTag({ content: POISON });
    const state = await page.evaluate(() => ({ broken: !!document.querySelector(".ad-crash"), text: ((document.querySelector(".ad-page") ?? document.getElementById("root"))?.innerText ?? "").trim().length, at: location.pathname }));
    if (!state.broken && state.text < 4 && !again) {
      // بطءُ جهازٍ لا عطبُ صفحة ⇐ مرّةً ثانيةً وحدَها
      await page.waitForTimeout(3000);
      return await look(page, run, route, true);
    }
    if (state.broken || state.text < 4) {
      add(route, run, [`الصفحةُ لم تُرسم${crashed[0] ? ` — ${crashed[0]}` : ""}`]);
      return;
    }
    const shot = async (label) => {
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `${run.width}-${run.variant}-${label.replace(/[^\w-]+/g, "_").slice(0, 70)}.png`), fullPage: true });
    };
    measured += 1;
    add(route, run, await page.evaluate(findings));
    await shot(route.replaceAll(ID, "id"));
    // **وكلُّ لسانٍ في الصفحة**
    const tabs = await page.locator('.ad-page [role="tab"]:visible').count();
    for (let n = 0; n < Math.min(tabs, 14); n++) {
      const tab = page.locator('.ad-page [role="tab"]:visible').nth(n);
      if ((await tab.count()) === 0 || (await tab.getAttribute("aria-selected")) === "true") continue;
      const label = (await tab.innerText().catch(() => "")).trim().slice(0, 24);
      await tab.click({ timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(450);
      await still(page);
      if (await page.locator(".ad-crash").count()) {
        add(route, run, [`[${label}] اللسانُ لم يُرسم`]);
        break;
      }
      measured += 1;
      add(route, run, (await page.evaluate(findings)).map((line) => `[${label}] ${line}`));
      await shot(`${route}-tab${n}`);
    }
  } catch (error) {
    add(route, run, [`تعذّر القياس — ${String(error).slice(0, 140)}`]);
  }
}

if (SHOTS) mkdirSync(SHOTS, { recursive: true });
for (const run of NEGATE ? RUNS.slice(0, 1) : RUNS) {
  const ctx = await context(run);
  const queue = [...wanted];
  await Promise.all(Array.from({ length: Number(process.env.PANEL_WORKERS ?? 4) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await visit(ctx, run, next);
  }));
  await ctx.close();
}
await browser.close();

if (unknown.size && process.env.PANEL_VERBOSE) console.log("أبوابٌ بلا نوعٍ مقروء:", [...unknown.keys()].join(" · "));
if (NEGATE) {
  const seen = [...bad.keys()];
  const need = ["خارج", "تحت الشريط"];
  const missing = need.filter((word) => !seen.some((line) => line.includes(word)));
  if (missing.length) {
    console.error(`✗ زُرع العطبُ ولم يُرَ: ${missing.join("، ")}\n${seen.join("\n")}`);
    process.exit(1);
  }
  console.log(`✓ العطبُ المزروع رُئي (${seen.length})`);
  process.exit(0);
}
console.log(`قِيس ${measured} مشهداً`);
if (bad.size) {
  console.error(`✗ ${bad.size} مخالفة:`);
  for (const [line, where] of [...bad].sort()) console.error(`  ${line}  [${where}]`);
  process.exit(1);
}
console.log("✓ لا نصَّ خارج الشاشة أو بطاقته، ولا زرَّ مغطّى");
