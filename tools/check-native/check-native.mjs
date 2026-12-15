#!/usr/bin/env node
/**
 * **`check:native` — إحساسُ التطبيق الأصليّ مقيساً لا موصوفاً** (أمرُ المالك ٢٠٢٦-١٢-١٠ السابعَ عشر/أ٦،
 * `design/OWNER-2026-12-10-SEVENTEENTH-ORDER.md`).
 *
 *   node tools/check-native/check-native.mjs <customer-app|driver-app> <عنوانُ الحزمة>
 *
 * **تُرسم كلُّ شاشةٍ لها مسارٌ ثابتٌ في `App.tsx` بعرض ٣٦٠ و٤١٢**، في وضع العرض (`demo/engine.ts`: التطبيقُ يُجيب نفسَه، والخادمُ
 * `tools/screens/server.mjs` يُجيب `/config` وأخويه وحدَها) — **فلا إنتاجَ ولا تطوير ولا بيانَ حقيقيّ**. ويسقط إن:
 *
 *   1. **انزاحت الصفحةُ أفقيّاً**: `scrollWidth` للمستند أعرضُ من الشاشة — **أو عنصرٌ ظاهرٌ يخرج عن الشاشة ولا يقصّه أبٌ**
 *      (ما يقصّه أبٌ لا يُرى، فلا يُعدّ)؛ ويُسمّى العنصرُ ومداه.
 *   2. **ظهر شريطُ تمرير**: كلُّ صندوقٍ يُمرَّر فعلاً (محتواه أطولُ أو أعرضُ منه) **وشريطُه ليس `scrollbar-width: none`**.
 *      وفي الهاتف الشريطُ طافٍ لا يأخذ عرضاً، فقياسُ العرض أعمى عنه — **فيُقرأ الأسلوبُ المحسوب لا البكسل**.
 *   3. **نقص الإحساسُ الأصليّ في الأصل**: `user-scalable=no` في رأس الصفحة، و`body` بلا تحديدٍ ولا قائمةِ ضغطٍ ولا وميض، والجذرُ بلا
 *      ارتدادٍ ولا تكبيرٍ بالنقر المزدوج (`touch-action: manipulation`). يُقاس مرّةً لكلِّ تطبيق.
 *   4. **شاشةٌ بعد الأولى بلا سهم رجوعٍ في أعلاها** (البند ٤) — ما ليس فيه شريطُ التبويب السفليّ ولا هو شاشةُ دخولٍ أولى.
 *   5. **حوافُّ الشاشة** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث، `edges.mjs`) بحواشي هاتفٍ محاكاة: شريطُ الساعة وحدَه في الأعلى ولا لاصقَ ولا ثابت،
 *      ولا نصَّ تحت الساعة في أعلى الصفحة، وآخرُها فوق الشريط السفليّ، ولا نصَّ مقطوعاً ولا مغطّى ولا متداخلاً — في أعلى كلِّ مسارٍ وآخره.
 *
 * **وما لا يقيسه — يُقال**:
 *   · **المساراتُ ذاتُ المعاملات** (`/rides/:rideId`…) لا تُفتح: لا معرّفَ ثابتاً لها في العرض. وأوراقُ الأقسام والنوافذُ داخل الشاشة
 *     لا تُفتح — **الشاشةُ كما تُرسم أوّلَ مرّة**.
 *   · **الهاتفُ نفسُه**: ارتدادُ WebView وزرُّ الرجوع في النظام ومنطقتُه الآمنة لا يقيسها متصفّح؛ تلك على الجهاز.
 *   · **ولا يقيس المفتاحَ فوق الأزرار** (البند ٥) — يحتاج إدخالاً حقيقيّاً.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { edgeFindings } from "./edges.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const [app, base] = process.argv.slice(2);
if (!["customer-app", "driver-app"].includes(app) || !base) {
  console.error("الاستعمال: node tools/check-native/check-native.mjs <customer-app|driver-app> <عنوانُ الحزمة>");
  process.exit(2);
}
// Playwright من مجلّد الحارس (CI)، أو من مسارٍ يُعطى (`PW_FROM` — حزمةٌ فيها playwright) على جهازٍ لا يحمله هنا
const require = createRequire(process.env.PW_FROM ?? join(root, "tools", "check-native", "package.json"));
const { chromium } = require("playwright");

const WIDTHS = [360, 412];
const HEIGHT = 800;
// **حوافُّ الشاشة** (`edges.mjs`): كلُّ مسارٍ بحواشي ثقب كاميرا (٣٢) وأزرارٍ ثلاثة (٤٨)، أعلاه وآخرُه — والمصفوفةُ كاملةً في `edges-run.mjs`
const EDGE_INSETS = { top: 32, bottom: 48, left: 0, right: 0 };

// **المساراتُ من `App.tsx` نفسِه** لا من قائمةٍ تُكتب بيد — فشاشةٌ تُضاف تُقاس يومَ تُضاف («حارسٌ مرجعُه قائمةٌ تُكتب بيدٍ يحرس الكتابة»)
const source = readFileSync(join(root, app, "src", "App.tsx"), "utf8");
const routes = [...new Set([...source.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))]
  .filter((path) => path !== "*" && !path.includes(":"))
  // صفحاتُ العودة من مزوّد الدفع وإطارُه: تُفتح من المزوّد وحدَه وتعيد التوجيهَ فوراً
  .filter((path) => !/\/return$|\/frame$/.test(path))
  // **مساراتٌ بعينها للتجربة المحلّيّة** (`ONLY=/packages,/account`) — وCI بلا المتغيّر يقيسها كلَّها
  .filter((path) => !process.env.ONLY || process.env.ONLY.split(",").includes(path))
  .sort();
const SIGNED_OUT = new Set(["/login", "/register", "/register/documents"]);
// **الشاشةُ الأولى** (لا سهمَ رجوعٍ مطلوبٌ فيها): الرئيسيّةُ والدخول. والتبويباتُ تُعرف بشريطها السفليّ عند القياس.
const FIRST = new Set(["/", "/login"]);

const DEMO = JSON.stringify({ token: "native-check", started_at: "2026-11-17T09:41:00Z" });
const SEEN = { "taxo.welcome.seen": "1", "taxo.driver.welcome.seen": "1", "taxo.driver.welcome.intro.seen": "1" };
const storage = (signedIn) => ({
  ...SEEN,
  "taxo.theme": "dark",
  "taxo.lang": "ar",
  "taxo.shell.open_map": "1",
  ...(signedIn ? { "taxo.demo": DEMO, "taxo.access_token": "demo", "taxo.driver.access_token": "demo" } : {}),
});

async function rawCss() {
  const parts = [...document.querySelectorAll("style")].map((el) => el.textContent ?? "");
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) parts.push(await fetch(link.href).then((r) => r.text()).catch(() => ""));
  return /body\s*\{[^}]*-webkit-touch-callout:\s*none/.test(parts.join(String.fromCharCode(10)));
}

function measure() {
  const vw = window.innerWidth;
  const out = { panned: 0, culprits: [], bars: [], native: {}, back: false, tabbar: false };
  const doc = document.scrollingElement || document.documentElement;
  out.panned = Math.max(doc.scrollWidth, document.body.scrollWidth) - vw;
  const name = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
    return `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${cls ? "." + cls : ""}`;
  };
  const shown = (el, st) => st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.01;
  const clippedBy = (el) => {
    // **قصُّ الجذر لا يُعدّ قصّاً** — `overflow-x: clip` على `html`/`body` شبكةُ أمانٍ تُخفي الفائض، لا تصميمٌ يقصد قصَّه:
    // لو عُدّ لستر كلَّ عنصرٍ يفيض (مقيس: عنصرٌ بعرض ٤٧٠ في شاشة ٣٦٠ مرّ بلا اسمٍ قبل هذا السطر)
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const st = getComputedStyle(p);
      if (st.overflowX !== "visible") {
        const r = p.getBoundingClientRect();
        if (r.left >= -1 && r.right <= vw + 1) return true;
      }
      if (st.position === "fixed") break;
    }
    return false;
  };
  for (const el of document.body.querySelectorAll("*")) {
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || !shown(el, st)) continue;
    // **ما يُدار خارج الشاشة بقصد** (درجٌ مغلقٌ منزاحٌ كلُّه) لا يُرى: صندوقٌ كلُّه خارجها
    if (r.right <= 0 || r.left >= vw) continue;
    if ((r.right > vw + 1 || r.left < -1) && !clippedBy(el)) out.culprits.push(`${name(el)} ${Math.round(r.left)}..${Math.round(r.right)}`);
    const scrollsY = /(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const scrollsX = /(auto|scroll)/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if ((scrollsY || scrollsX) && st.scrollbarWidth !== "none") out.bars.push(`${name(el)} (${scrollsX ? "أفقيّ" : "عموديّ"}، scrollbar-width: ${st.scrollbarWidth})`);
  }
  const rootSt = getComputedStyle(document.documentElement);
  if (doc.scrollHeight > doc.clientHeight + 1 && rootSt.scrollbarWidth !== "none") out.bars.push(`html (عموديّ، scrollbar-width: ${rootSt.scrollbarWidth})`);
  const body = getComputedStyle(document.body);
  const meta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
  out.native = {
    "viewport user-scalable=no": /user-scalable\s*=\s*no/.test(meta),
    "body user-select: none": body.userSelect === "none" || body.webkitUserSelect === "none",
    // **خاصّيّةٌ لا يحسبها Chromium ويُسقطها من نصّ القاعدة** (Safari وحدَه) — فتُقرأ من نصِّ الأسلوب الخامّ بعد القياس (`rawCss`)
    "body -webkit-touch-callout: none": null,
    "body tap highlight شفّاف": /rgba\(0, 0, 0, 0\)|transparent/.test(body.webkitTapHighlightColor || body.getPropertyValue("-webkit-tap-highlight-color")),
    "html overscroll-behavior: none": rootSt.overscrollBehaviorY === "none",
    "html touch-action: manipulation": rootSt.touchAction === "manipulation",
    "input user-select: text": (() => {
      const probe = document.createElement("input");
      document.body.appendChild(probe);
      const ok = getComputedStyle(probe).userSelect !== "none";
      probe.remove();
      return ok;
    })(),
  };
  // **سهمُ الرجوع في الأعلى**: زرٌّ أو رابطٌ اسمُه «رجوع/عودة/إغلاق» أو أيقونتُه سهم، في أعلى ١٤٠ بكسلاً من الشاشة
  for (const el of document.querySelectorAll("button, a, [role=button]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.top > 140 || r.bottom < 0) continue;
    const label = `${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""}`;
    if (/رجوع|عودة|العودة|إغلاق|back|retour|fermer/i.test(label) || /arrow_forward|arrow_back|chevron_right|chevron_left/.test(el.innerHTML)) {
      out.back = true;
      break;
    }
  }
  out.tabbar = [...document.querySelectorAll("nav")].some((nav) => {
    const r = nav.getBoundingClientRect();
    return r.width > vw * 0.6 && r.bottom >= window.innerHeight - 4 && getComputedStyle(nav).visibility !== "hidden";
  });
  out.culprits = out.culprits.slice(0, 6);
  out.bars = [...new Set(out.bars)].slice(0, 6);
  return out;
}

/**
 * **بعد التمرير إلى آخر الصفحة** (أمرُ المالك ٢٠٢٦-١٢-١٥/٥ — «باقاتي»: الشريطُ يتحرّك مع التمرير ويغطّي آخرَ بطاقة):
 *   5. **شريطُ التبويب يبقى في مكانه**: أسفلُه عند أسفل الشاشة بعد تمرير المستند وكلِّ صندوقٍ يُمرَّر.
 *   6. **ولا يغطّي آخرَ ما يُضغط**: أسفلُ آخر زرٍّ/رابطٍ/حقلٍ في الصفحة (لا في الشريط ولا في طبقةٍ ثابتة) فوق أعلى الشريط.
 */
async function afterScroll() {
  // الشريطُ العائم v3 (`FloatBar`، `nav.t2-fb`) في التطبيقات الثلاثة، والسابقُ (`.t2-nav`) إن بقي في شاشة
  const BARS = ".t2-fb, .t2-nav, [data-tabbar]";
  const doc = document.scrollingElement || document.documentElement;
  doc.scrollTop = doc.scrollHeight;
  for (const el of document.body.querySelectorAll("*")) {
    const st = getComputedStyle(el);
    if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
  }
  await new Promise((done) => setTimeout(done, 400));
  const vh = window.innerHeight;
  const out = { moved: null, covered: null };
  const nav = [...document.querySelectorAll("nav")].find((n) => {
    const r = n.getBoundingClientRect();
    return r.width > window.innerWidth * 0.6 && r.height > 40 && getComputedStyle(n).visibility !== "hidden" && n.closest(BARS);
  });
  if (!nav) return out;
  const bar = nav.closest(BARS) ?? nav;
  const barRect = bar.getBoundingClientRect();
  if (Math.abs(barRect.bottom - vh) > 4) out.moved = Math.round(barRect.bottom - vh);
  // **أعلى ما يُرسم من الشريط فعلاً** — لا صندوقُه (فيه فراغٌ شفّافٌ فوق الكبسولة): الزجاجُ والقرصُ والصفّ
  const drawn = [...bar.querySelectorAll(".t2-fb-glass, .t2-fb-disc, .t2-nav-band, .t2-nav-row, .t2-nav-dot")]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height > 0)
    .map((r) => r.top);
  const barTop = drawn.length ? Math.min(...drawn) : barRect.top;
  const fixedAncestor = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === "fixed") return true;
    return false;
  };
  let last = null;
  for (const el of document.body.querySelectorAll("button, a[href], [role=button], input, select, textarea")) {
    if (bar.contains(el) || fixedAncestor(el)) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || st.display === "none") continue;
    if (!last || r.bottom > last.r.bottom) last = { el, r };
  }
  if (last && last.r.bottom > barTop + 2 && last.r.top < vh) {
    const label = (last.el.getAttribute("aria-label") || last.el.textContent || last.el.tagName).trim().slice(0, 30);
    out.covered = `«${label}» أسفلُه ${Math.round(last.r.bottom)} والشريطُ من ${Math.round(barTop)}`;
  }
  return out;
}

const browser = await chromium.launch();
const failures = [];
let nativeDone = false;
let pages = 0;
try {
  for (const width of WIDTHS) {
    for (const signedIn of [false, true]) {
      const list = routes.filter((path) => SIGNED_OUT.has(path) !== signedIn);
      if (!list.length) continue;
      const ctx = await browser.newContext({ viewport: { width, height: HEIGHT }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ar" });
      await ctx.addInitScript((values) => {
        if (sessionStorage.getItem("__native_seeded")) return;
        localStorage.clear();
        for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
        sessionStorage.setItem("__native_seeded", "1");
      }, storage(signedIn));
      const page = await ctx.newPage();
      // **حواشي هاتفٍ بثقب كاميرا وأزرارٍ ثلاثة** (فحصُ الحوافّ، أمرُ المالك ١٥/١٢ الثالث): متصفّحٌ بلا حوافّ يُرجع صفراً فيمرّ كلُّ شيء
      await (await ctx.newCDPSession(page)).send("Emulation.setSafeAreaInsetsOverride", { insets: EDGE_INSETS });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message.slice(0, 140)));
      for (const path of list) {
        errors.length = 0;
        await page.goto(`${base.replace(/\/$/, "")}${path}`, { waitUntil: "load" }).catch((error) => errors.push(String(error).slice(0, 140)));
        await page.waitForTimeout(2500);
        const m = await page.evaluate(measure);
        pages += 1;
        const at = `${path} @${width}`;
        if (m.panned > 1) failures.push(`${at}: الصفحةُ تنزاح أفقيّاً ${m.panned}px`);
        for (const c of m.culprits) failures.push(`${at}: يفيض عن الشاشة — ${c}`);
        for (const b of m.bars) failures.push(`${at}: شريطُ تمريرٍ ظاهر — ${b}`);
        if (!FIRST.has(path) && !m.tabbar && !m.back) failures.push(`${at}: لا سهمَ رجوعٍ في أعلى الشاشة`);
        for (const finding of await page.evaluate(edgeFindings, { ...EDGE_INSETS, where: "top" })) failures.push(`${at} أعلى: ${finding}`);
        const s = await page.evaluate(afterScroll);
        for (const finding of await page.evaluate(edgeFindings, { ...EDGE_INSETS, where: "end" })) failures.push(`${at} آخر: ${finding}`);
        if (s.moved !== null) failures.push(`${at}: شريطُ التبويب تحرّك مع التمرير ${s.moved}px`);
        if (s.covered) failures.push(`${at}: الشريطُ يغطّي آخرَ ما يُضغط — ${s.covered}`);
        if (!nativeDone) {
          nativeDone = true;
          m.native["body -webkit-touch-callout: none"] = await page.evaluate(rawCss);
          for (const [rule, ok] of Object.entries(m.native)) if (!ok) failures.push(`${app}: الإحساسُ الأصليّ — ينقص «${rule}»`);
        }
        if (errors.length) console.log(`  · ${at}: خطأُ صفحة — ${errors[0]}`);
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}

const unique = [...new Set(failures)];
if (unique.length) {
  console.error(`\n✗ check:native · ${app} — ${unique.length} مخالفة في ${pages} رسماً (${routes.length} مساراً × ${WIDTHS.join(" و")}):\n`);
  for (const line of unique) console.error(`  ${line}`);
  console.error("\n  الإصلاحُ في الشاشة نفسِها: عرضٌ لا يتجاوز الحاوية، و`min-width: 0` في الصفوف المرنة، والشريطُ مخفيٌّ بقاعدة الجذر.");
  process.exit(1);
}
console.log(`✓ check:native · ${app} — ${routes.length} مساراً × ${WIDTHS.join(" و")}: لا انزياحَ ولا شريطَ تمريرٍ ولا شاشةَ بلا رجوع، والحوافُّ سليمةٌ أعلى كلِّ صفحةٍ وآخرَها، والإحساسُ الأصليّ في الجذر`);
