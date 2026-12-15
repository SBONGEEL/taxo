#!/usr/bin/env node
/**
 * **ضغطُ كلِّ زرٍّ في كلِّ صفحةٍ على هاتفٍ حقيقيّ** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث، الإضافةُ الأولى — «افتحها، ومرّر… واضغط كلَّ زرٍّ فيها.
 * تأكّد أن كلَّ شيءٍ يعمل»). **لمسةٌ حقيقيّةٌ من الهاتف** (`adb shell input tap` في مركز الزرّ بعد تمريره إليه)، ثمّ يُسأل:
 *   1. **أبقي TAXO في الواجهة؟** — وإلا فالزرُّ فتح غيرَه: يُسجَّل، ويُعاد بزرّ الرجوع، ولا لمسةَ في غيره.
 *   2. **أوقع خطأٌ برمجيّ؟** (`Runtime.exceptionThrown` و`console.error`) — كلُّ خطأٍ بعد اللمسة يُنسب إليها.
 *   3. **أاستجاب شيء؟** — تغيّر المسارُ أو الصفحةُ (نافذةٌ، قائمةٌ، اختيار). **وما لم يستجب يُسرد للمراجعة** لا يُحكم عليه آلياً
 *      (زرُّ نسخٍ يُظهر إشعاراً قصيراً يستجيب؛ زرٌّ ميّتٌ لا).
 * ثمّ **تُعاد الصفحةُ من جديد** (مسارٌ آخرُ ثمّ هي) قبل الزرّ التالي.
 *
 *   node tools/check-native/device-press.mjs <customer-app|driver-app> <الجهاز> <الحزمة .dev> <الخرج> [light|dark]
 *
 * **حزمةُ تطويرٍ في وضع العرض وحدَها** (بياناتٌ محلّيّة، لا حسابَ ولا كتابةَ على خادم). **ولا يُضغط ما يخرج من التطبيق أو يغيّر حالَ
 * الجهاز**: الاتّصالُ والمشاركةُ والأذوناتُ والكاميرا والملفّاتُ والمتجرُ والروابطُ الخارجيّة، والخروجُ من العرض أو من الحساب والحذف،
 * واللغة (تغيّر نصوصَ كلِّ ما بعدها) — **تُسرد مستثناةً بأسمائها** لا تُسقط بصمت. والقفلُ والشرطان خارج الأداة (`docs/rules/WORKTREE-DEVICES.md`).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const [app, serial, pkg, outDir, theme = "light"] = process.argv.slice(2);
if (!["customer-app", "driver-app"].includes(app) || !serial || !pkg?.endsWith(".dev") || !outDir) {
  console.error("الاستعمال: device-press.mjs <customer-app|driver-app> <الجهاز> <الحزمة .dev> <الخرج> [light|dark]");
  process.exit(2);
}
const ADB = process.env.ADB ?? "adb";
const adb = (...args) => execFileSync(ADB, ["-s", serial, ...args], { encoding: "utf8", maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const source = readFileSync(join(root, app, "src", "App.tsx"), "utf8");
const routes = [...new Set([...source.matchAll(/path="([^"]+)"/g)].map((m) => m[1]))]
  .filter((path) => path !== "*" && !path.includes(":") && !/\/return$|\/frame$/.test(path))
  .filter((path) => !process.env.ONLY || process.env.ONLY.split(",").includes(path))
  .sort();
const SIGNED_OUT = new Set(["/login", "/register", "/register/documents"]);
// **مسارُ الإعادة**: صفحةٌ أخرى تُفتح بين زرٍّ وزرٍّ فتُبنى الصفحةُ من جديد (حالُها المحلّيّ يُمحى)
const RESET = app === "customer-app" ? "/account/legal" : "/account/licenses";

// ── ما لا يُضغط: يخرج من TAXO أو يغيّر حالَ الجهاز أو الحساب ─────────────────────────────────────────────
const SKIP_TEXT =
  /خروج|تسجيل الخروج|احذف|حذف|اتّصل|اتصل|اتصال|اتّصال|مكالمة|واتساب|whatsapp|شارك|مشاركة|share|google play|المتجر|قيّم التطبيق|قيم التطبيق|الأذونات|السماح|اسمح|فعّل الإشعارات|الإعدادات الهاتف|إعدادات الهاتف|افتح الإعدادات|الكاميرا|التقط|صورة|ارفع|رفع|ملف|English|Français|العربية|فيسبوك|facebook|إنستغرام|instagram|تيك توك|tiktok|البريد|email|لغة|الملاحة|ملاحة|خرائط جوجل|google maps|waze/i;
const SKIP_HREF = /^(tel:|mailto:|sms:|intent:|whatsapp:|market:|geo:)|^https?:\/\/(?!127\.0\.0\.1|localhost)/i;

// ── CDP خامّ على WebView الحزمة ─────────────────────────────────────────────────────────────────────────
const pid = adb("shell", "pidof", pkg).trim().split(/\s+/)[0];
if (!pid) throw new Error(`الحزمةُ ${pkg} لا تعمل — تُفتح أوّلاً`);
const PORT = Number(process.env.CDP_PORT ?? 9334);
execFileSync(ADB, ["-s", serial, "forward", `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
// **صفحةُ التطبيق لا غيرُها** (`about:blank` تسبقها أحياناً فيُرفض `localStorage`)
const target = targets.find((t) => t.type === "page" && /^https?:\/\/(127\.0\.0\.1|localhost)/.test(t.url)) ?? targets.find((t) => t.type === "page") ?? targets[0];
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => {
  socket.onopen = ok;
  socket.onerror = fail;
});
let seq = 0;
const waiting = new Map();
const errors = [];
socket.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
    return;
  }
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    errors.push(String(d.exception?.description ?? d.text ?? "exception").split("\n")[0].slice(0, 160));
  }
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    const text = msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ");
    // ضجيجُ خادم التطوير لا خطأُ الصفحة
    if (!/\[vite\]|Download the React DevTools|net::ERR_|Failed to load resource/.test(text)) errors.push(text.split("\n")[0].slice(0, 160));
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
await send("Runtime.enable");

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
const go = (to) =>
  run((path) => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, to);

/** الأزرارُ الظاهرة في الصفحة بترتيبها — المفتاحُ رقمُه ونصُّه، فيُعرف بعد الإعادة */
const listButtons = (args) => {
  const { skipText, skipHref } = args;
  const SKIP_T = new RegExp(skipText, "i");
  const SKIP_H = new RegExp(skipHref, "i");
  const BAR = ".t2-fb, .t2-nav, [data-tabbar], .ad-tabbar";
  const all = [...document.querySelectorAll('button, a[href], [role="button"], [role="switch"], [role="tab"], [role="radio"], input[type=checkbox], input[type=radio]')];
  return all.map((el, index) => {
    const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    let skip = "";
    if (el.closest(BAR) || el.closest(".demo-banner") || el.closest("#boot")) skip = "bar";
    else if (st.display === "none" || st.visibility === "hidden" || el.disabled || el.getAttribute("aria-disabled") === "true" || r.width < 2 || r.height < 2) skip = "hidden";
    else if (el.closest('input[type=file], label:has(input[type=file])')) skip = "file";
    else if (el.tagName === "A" && SKIP_H.test(el.getAttribute("href") || "")) skip = `رابطٌ خارجيّ (${(el.getAttribute("href") || "").split(":")[0]})`;
    else if (SKIP_T.test(label)) skip = "يخرج من التطبيق أو يغيّر الحساب";
    // **ما يفتح خارج TAXO بقصد** — رابطٌ معلَّمٌ بأيقونة «يفتح خارجاً»، وأزرارُ صفحة الأذونات (تفتح إعداداتِ الهاتف وحوارَه)
    else if (/open_in_new/.test(el.textContent || "")) skip = "يفتح خارج التطبيق (رابطٌ معلَّم)";
    else if (/\/permissions$/.test(location.pathname) && !/رجوع|arrow_back|arrow_forward/.test(label)) skip = "يفتح إعداداتِ الهاتف";
    return { index, label, skip };
  });
};

/** يمرّر الزرَّ إلى الوسط ويعيد مركزَه بنقاط الشاشة، أو لا شيءَ إن تغيّر النصّ أو غاب */
const locate = (args) => {
  const { index, label } = args;
  const all = [...document.querySelectorAll('button, a[href], [role="button"], [role="switch"], [role="tab"], [role="radio"], input[type=checkbox], input[type=radio]')];
  const el = all[index];
  if (!el) return null;
  const now = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
  if (now !== label) return null;
  // **فوريّاً لا سلساً** — قياسٌ وسطَ التمرير السلس يرى العنصرَ في غير مكانه فيُحسب «مغطّى»
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const hit = document.elementFromPoint(x, y);
  if (!hit || !(hit === el || el.contains(hit) || hit.contains(el) || hit.closest("label")?.contains(el)))
    return { covered: hit ? `${hit.tagName.toLowerCase()}.${String(hit.className).split(" ")[0]} «${(hit.textContent || "").trim().slice(0, 24)}»` : "لا شيء" };
  return { x: x * devicePixelRatio, y: y * devicePixelRatio };
};
// **ما يتغيّر حين يستجيب زرّ**: المسار، وصنفُ الجذر وسمتُه (المظهر)، والصفحةُ نفسُها، والحالاتُ المعلَنة
const snapshot = () => `${location.pathname}${location.search}|${document.documentElement.className}|${document.documentElement.getAttribute("data-theme")}|${document.body.innerHTML.length}|${document.querySelectorAll('[aria-modal="true"], [role="dialog"], [aria-expanded="true"], [aria-pressed="true"], [aria-checked="true"], [aria-selected="true"], :checked').length}`;
const foreground = () => {
  const out = adb("shell", "dumpsys", "window");
  return (out.match(/mCurrentFocus=.*/) ?? [""])[0];
};

const results = {};
mkdirSync(outDir, { recursive: true });
let pressed = 0;
for (const signedIn of [false, true]) {
  const list = routes.filter((path) => SIGNED_OUT.has(path) !== signedIn);
  await seed(signedIn);
  for (const path of list) {
    const report = { pressed: [], silent: [], errors: [], left: [], external: [], skipped: [], lost: [] };
    results[path] = report;
    try {
      await go(path);
      await sleep(1500);
      const buttons = await run(listButtons, { skipText: SKIP_TEXT.source, skipHref: SKIP_HREF.source });
      for (const b of buttons) {
        if (b.skip === "bar" || b.skip === "hidden") continue;
        if (b.skip) {
          report.skipped.push(`«${b.label}» — ${b.skip}`);
          continue;
        }
        await go(RESET);
        await sleep(400);
        await go(path);
        await sleep(1300);
        const at = await run(locate, { index: b.index, label: b.label });
        if (!at) {
          report.lost.push(`«${b.label}»`);
          continue;
        }
        if (at.covered) {
          report.errors.push(`«${b.label}» — مغطّى لا يُلمس (فوقه ${at.covered})`);
          continue;
        }
        await sleep(250);
        const before = await run(snapshot);
        const errs = errors.length;
        adb("shell", "input", "tap", String(Math.round(at.x)), String(Math.round(at.y)));
        pressed += 1;
        await sleep(900);
        const front = foreground();
        if (!front.includes(pkg)) {
          // **فتحُ ما خارجه بقصد** (المتصفّح لسياسةٍ أو ترخيص، «افتح بـ…» لتطبيق الكابتن، إعداداتُ الهاتف) **سلوكٌ صحيحٌ يُسجَّل** — وما سواه خروجٌ يُعدّ خطأً
          const where = front.replace(/.*u0 /, "").replace(/}.*/, "");
          const expected = /com\.android\.chrome|ResolverActivity|com\.android\.settings|com\.android\.vending|dialer|com\.google\.android\.apps\.maps/.test(where);
          (expected ? report.external : report.left).push(`«${b.label}» ⇐ ${where}`);
          adb("shell", "input", "keyevent", "KEYCODE_BACK");
          await sleep(1200);
          // **ولا لمسةَ في التطبيق الآخر**: إن لم يُرجعه «رجوع» يُفتح TAXO نفسُه فوقه (`am start`)، لا ضغطٌ في شاشته
          if (!foreground().includes(pkg)) {
            adb("shell", "am", "start", "-n", `${pkg}/${pkg.replace(/\.dev$/, "")}.MainActivity`);
            await sleep(2500);
          }
          if (!foreground().includes(pkg)) {
            console.error(`!! بقي غيرُ TAXO في الواجهة بعد «${b.label}» — وقوف`);
            process.exit(4);
          }
          continue;
        }
        const after = await run(snapshot);
        if (errors.length > errs) report.errors.push(`«${b.label}» — ${errors.slice(errs).join(" · ")}`);
        if (after === before) report.silent.push(`«${b.label}»`);
        else report.pressed.push(`«${b.label}»`);
      }
    } catch (error) {
      report.errors.push(`الصفحة — ${String(error).slice(0, 160)}`);
    }
    const bad = report.errors.length + report.left.length;
    console.log(
      `  ${bad ? "✗" : "✓"} ${path} · ضُغط ${report.pressed.length + report.silent.length}` +
        `${report.silent.length ? ` (بلا استجابةٍ ظاهرة ${report.silent.length}: ${report.silent.join("، ")})` : ""}` +
        `${report.skipped.length ? ` · مستثنى ${report.skipped.length}` : ""}` +
        `${report.lost.length ? ` · تغيّر قبل لمسه ${report.lost.length}` : ""}` +
        `${report.external.length ? ` · فتح خارجه بقصد ${report.external.length}` : ""}` +
        `${bad ? " · " + [...report.errors, ...report.left.map((l) => `خرج من TAXO: ${l}`)].join(" | ") : ""}`,
    );
  }
}
await seed(true);
socket.close();
execFileSync(ADB, ["-s", serial, "forward", "--remove", `tcp:${PORT}`]);
writeFileSync(join(outDir, `${app}-press-${theme}.json`), JSON.stringify({ app, device: serial, pkg, theme, pressed, results }, null, 1));
const bad = Object.values(results).filter((r) => r.errors.length + r.left.length).length;
console.log(`\n${bad ? "✗" : "✓"} ${app} على ${serial}: ${routes.length} صفحة، ${pressed} لمسةً حقيقيّة — ${bad} فيها خطأ`);
