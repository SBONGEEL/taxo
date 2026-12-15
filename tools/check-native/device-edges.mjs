#!/usr/bin/env node
/**
 * **فحصُ الحوافّ على هاتفٍ حقيقيّ** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث، الإضافةُ الأولى) — القياسُ نفسُه (`edges.mjs`) **داخل WebView الهاتف**
 * بحواشيه الحقيقيّة (لا محاكاة)، ولقطاتُ الشاشة من الهاتف نفسِه (`screencap`: الساعةُ وأزرارُ النظام فيها). **وكلُّ زرٍّ في الصفحة يُقاس
 * قابلاً للّمس**: يُمرَّر إليه، ويُسأل الهاتفُ أيُّ عنصرٍ تحت مركزه — فإن كان غيرَه فهو مغطّى.
 *
 *   node tools/check-native/device-edges.mjs <customer-app|driver-app> <الجهاز> <الحزمة> <الخرج> <الوسم> [light|dark]
 *
 * **حزمةُ تطويرٍ وحدَها** (`*.dev`، WebView قابلٌ للتصحيح)، **في وضع العرض** (`taxo.demo` — بياناتٌ محلّيّة، لا حسابَ ولا كتابةَ على أيِّ خادم).
 * ويُقرأ قفلُ الهاتف ويُفحص الشرطان قبل تشغيله — **خارج هذه الأداة** (`docs/rules/WORKTREE-DEVICES.md`).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { edgeFindings, scrollAll } from "./edges.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const [app, serial, pkg, outDir, tag, theme = "light"] = process.argv.slice(2);
if (!["customer-app", "driver-app"].includes(app) || !serial || !pkg?.endsWith(".dev") || !outDir || !tag) {
  console.error("الاستعمال: device-edges.mjs <customer-app|driver-app> <الجهاز> <الحزمة .dev> <الخرج> <الوسم> [light|dark]");
  process.exit(2);
}
const ADB = process.env.ADB ?? "adb";
const adb = (...args) => execFileSync(ADB, ["-s", serial, ...args], { encoding: "utf8", maxBuffer: 64 << 20 });
const adbRaw = (...args) => execFileSync(ADB, ["-s", serial, ...args], { maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const source = readFileSync(join(root, app, "src", "App.tsx"), "utf8");
const routes = [...new Set([...source.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))]
  .filter((path) => path !== "*" && !path.includes(":") && !/\/return$|\/frame$/.test(path))
  .filter((path) => !process.env.ONLY || process.env.ONLY.split(",").includes(path))
  .sort();
const SIGNED_OUT = new Set(["/login", "/register", "/register/documents"]);

// ── CDP خامّ على WebView الحزمة ──────────────────────────────────────────────────────────────────────
const pid = adb("shell", "pidof", pkg).trim().split(/\s+/)[0];
if (!pid) throw new Error(`الحزمةُ ${pkg} لا تعمل — تُفتح أوّلاً`);
const PORT = Number(process.env.CDP_PORT ?? 9333);
execFileSync(ADB, ["-s", serial, "forward", `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const target = targets.find((t) => t.type === "page" && /localhost/.test(t.url)) ?? targets[0];
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => {
  socket.onopen = ok;
  socket.onerror = fail;
});
let seq = 0;
const waiting = new Map();
socket.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
};
const send = (method, params = {}) =>
  new Promise((done) => {
    const id = ++seq;
    waiting.set(id, done);
    socket.send(JSON.stringify({ id, method, params }));
  });
const run = async (fn, arg) => {
  const expression = `(${fn.toString()})(${arg === undefined ? "" : JSON.stringify(arg)})`;
  const reply = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? "evaluate");
  return reply.result?.result?.value;
};

// ── الحالة: وضعُ العرض والمظهر، ثمّ إعادةُ تحميلٍ واحدة ─────────────────────────────────────────────────
const DEMO = JSON.stringify({ token: "native-check", started_at: "2026-11-17T09:41:00Z" });
async function seed(signedIn) {
  await run(
    (values) => {
      for (const key of ["taxo.demo", "taxo.access_token", "taxo.driver.access_token"]) localStorage.removeItem(key);
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
      location.replace("/");
    },
    {
      "taxo.welcome.seen": "1",
      "taxo.driver.welcome.seen": "1",
      "taxo.driver.welcome.intro.seen": "1",
      "taxo.theme": theme,
      "taxo.driver.theme": theme,
      "taxo.lang": "ar",
      "taxo.shell.open_map": "1",
      // **تنبيهُ «نسختك قديمة» مؤجَّلٌ أسبوعاً** — حزمةُ التطوير رمزُها ١ فيراها الإعدادُ قديمةً ويغطّي الصفحةَ بنافذته (قِيس على S21 ١٥/١٢)
      "taxo.update.snoozed_until": String(Date.now() + 7 * 24 * 3600 * 1000),
      ...(signedIn ? { "taxo.demo": DEMO, "taxo.access_token": "demo", "taxo.driver.access_token": "demo" } : {}),
    },
  );
  await sleep(6000);
  await run(() => new Promise((done) => {
    const wait = () => (document.getElementById("boot") ? setTimeout(wait, 200) : done(true));
    wait();
  }));
}

/** حواشي الهاتف كما يراها WebView — `env()` مقيسةً بعنصرٍ مؤقّت */
const insets = () => {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden";
  document.body.appendChild(probe);
  const st = getComputedStyle(probe);
  const out = { top: parseFloat(st.paddingTop), bottom: parseFloat(st.paddingBottom), vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio };
  probe.remove();
  return out;
};

/** كلُّ زرٍّ ظاهر: يُمرَّر إليه، ويُسأل ما تحت مركزه — الشريطُ السفليُّ وما فيه لا يُعدّ */
const buttons = (bottomLimit) => {
  const BAR = ".t2-fb, .t2-nav, [data-tabbar], .ad-tabbar";
  const out = { total: 0, covered: [] };
  const all = [...document.querySelectorAll('button, a[href], [role="button"], input:not([type=hidden]), select, textarea')];
  for (const el of all) {
    if (el.closest(BAR) || el.closest(".demo-banner") || el.closest("#boot")) continue;
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || el.disabled) continue;
    const r0 = el.getBoundingClientRect();
    if (r0.width < 2 || r0.height < 2) continue;
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue;
    // تحت طبقةٍ كاملةٍ معتمة (صفحةٌ خلف نافذة الترحيب) ⇐ ليس زرّاً ظاهراً أصلاً
    const stack = document.elementsFromPoint(x, y);
    const mine = stack.findIndex((s) => s === el || s.contains(el) || el.contains(s));
    const hidden = stack.slice(0, mine < 0 ? stack.length : mine).some((layer) => {
      const lr = layer.getBoundingClientRect();
      return lr.width * lr.height > innerWidth * innerHeight * 0.5 && getComputedStyle(layer).backgroundColor !== "rgba(0, 0, 0, 0)";
    });
    if (hidden) continue;
    out.total += 1;
    const hit = document.elementFromPoint(x, y);
    const fine = hit && (hit === el || el.contains(hit) || hit.closest("label")?.contains(el));
    if (!fine || y > bottomLimit) {
      const what = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 28);
      const by = hit ? `${hit.tagName.toLowerCase()}.${String(hit.className).split(" ")[0]}` : "—";
      out.covered.push(`«${what}» تحت ${by}`);
    }
  }
  return out;
};

const barTop = () => {
  const parts = [...document.querySelectorAll(".t2-fb-glass, .t2-fb-disc, .ad-tab")].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
  return parts.length ? Math.min(...parts.map((r) => r.top)) : innerHeight;
};

const slug = (path) => (path === "/" ? "home" : path.replace(/^\//, "").replace(/[^A-Za-z0-9]+/g, "-"));
const results = {};
const redirects = {};
const touch = {};
mkdirSync(outDir, { recursive: true });
let measured = null;
for (const signedIn of [false, true]) {
  const list = routes.filter((path) => SIGNED_OUT.has(path) !== signedIn);
  await seed(signedIn);
  measured = await run(insets);
  for (const path of list) {
    try {
      await run((to) => {
        window.history.pushState({}, "", to);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, path);
      await sleep(1800);
      const landed = await run(() => location.pathname);
      if (landed !== path) redirects[path] = landed;
      results[path] = { [tag]: {} };
      for (const [where, fraction] of [["top", 0], ["mid", 0.5], ["end", 1]]) {
        await run(scrollAll, fraction);
        await sleep(500);
        results[path][tag][where] = await run(edgeFindings, { top: measured.top, bottom: measured.bottom, where });
        const dir = join(outDir, app, slug(path));
        mkdirSync(dir, { recursive: true });
        // **المحاكي بلا نافذة يُرجع `screencap` أبيض** (مقيس ٢٠٢٦-١٠-١٢): `SHOT=cdp` يلتقط الصفحةَ من WebView نفسِه — بلا شريط الساعة والأزرار
        const png = process.env.SHOT === "cdp" ? Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64") : adbRaw("exec-out", "screencap", "-p");
        writeFileSync(join(dir, `${tag}-${where}.png`), png);
      }
      const limit = await run(barTop);
      touch[path] = await run(buttons, limit - 1);
      if (touch[path].covered.length) results[path][tag].buttons = touch[path].covered.map((c) => `زرٌّ لا يُلمس: ${c}`);
      await run(scrollAll, 0);
    } catch (error) {
      results[path] = { [tag]: { error: [String(error).slice(0, 160)] } };
    }
    const notes = Object.values(results[path][tag]).flat();
    console.log(`  ${notes.length ? "✗" : "✓"} ${path}${redirects[path] ? ` ↪ ${redirects[path]}` : ""} · أزرار ${touch[path]?.total ?? 0}${notes.length ? " · " + notes.join(" | ") : ""}`);
  }
}
socket.close();
execFileSync(ADB, ["-s", serial, "forward", "--remove", `tcp:${PORT}`]);
const label = `${tag} — حواشٍ حقيقيّة: أعلى ${measured.top} أسفل ${measured.bottom} · ${measured.vw}×${measured.vh}`;
writeFileSync(
  join(outDir, `${app}-${tag}.json`),
  JSON.stringify({ app, device: serial, pkg, routes, redirects, insets: measured, touch, cases: { [tag]: { label, theme } }, results }, null, 1),
);
const bad = Object.values(results).filter((r) => Object.values(r[tag]).flat().length).length;
console.log(`\n${bad ? "✗" : "✓"} ${app} على ${serial} (${tag}): ${routes.length} صفحة — ${bad} فيها ملاحظة · ${label}`);
