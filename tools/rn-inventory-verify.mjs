#!/usr/bin/env node
/** **إثباتُ اكتمال الجرد بطريقةٍ ثانيةٍ لا تمرّ من أداته** (ردُّ المالك ٢٣/١٢، البند ١-هـ).
 *
 *     node tools/rn-inventory-verify.mjs     # يكتب docs/rn/VERIFY.md ويخرج 1 إن وُجد في الشيفرة ما ليس في الجرد
 *
 * الأداةُ تقرأ **شجرةَ TypeScript**؛ وهذا يبدأ من **الطرف الآخر** ويبحث في **النصِّ الخامّ**:
 * 1. **الأبواب**: مساراتُ الخلفيّة من مزخرفات راوتراتها ⇐ كلُّ مسارٍ منها يظهر حرفاً في شيفرة تطبيقٍ (TypeScript أو Java) **يجب أن يكون في جرده**.
 *    ويُقال أيضاً: ما في الجرد ولا مسارَ له في الخلفيّة، وما في الخلفيّة (لغير الإدارة) ولا يناديه أيُّ تطبيق.
 * 2. **النصوص**: جردُ العربيّة المجمَّد (`src/i18n/ar-inventory.json` — يكتبه حارسٌ آخر) وملفُّ الفرنسيّة (`fr.json`) ⇐ كلُّ نصٍّ فيهما يجب أن يكون في الجرد.
 * 3. **الأحداث**: أسماءُ أحداث الرحلة في الخادم (`ws/events.py`) ⇐ ما يظهر منها في شيفرة التطبيق يجب أن يكون في جرده.
 * 4. **المفاتيح**: مفاتيحُ `FeatureKey` ⇐ الـ139 كلُّها في الجرد وبأثرٍ مكتوب.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(path, "utf8");
const walk = (dir, test) => !existsSync(dir) ? [] : readdirSync(dir).flatMap((name) => { const p = join(dir, name); return /node_modules|[\\/]build[\\/]|[\\/]test[\\/]/.test(p + "/") ? [] : statSync(p).isDirectory() ? walk(p, test) : test.test(name) ? [p] : []; });
const inv = JSON.parse(read(join(root, "docs/rn/inventory.json")));
const APPS = { rider: "customer-app", captain: "driver-app" };
const NAMES = { rider: "الراكب", captain: "الكابتن" };
const report = ["# إثباتُ اكتمال الجرد بطريقةٍ ثانية", "", "> يُولَّد بـ`node tools/rn-inventory-verify.mjs` — يبدأ من الخلفيّة وملفّات اللغات ويبحث في النصّ الخامّ، ولا يستعمل أداةَ الجرد.", ""];
let missing = 0;

// ── ١) الأبواب ────────────────────────────────────────────────────────────────────────────
const routes = readdirSync(join(root, "backend/app/routers")).filter((f) => f.endsWith(".py")).flatMap((file) => {
  const src = read(join(root, "backend/app/routers", file));
  const prefix = src.match(/APIRouter\([\s\S]*?prefix\s*=\s*"([^"]*)"/)?.[1] ?? "";
  return [...src.matchAll(/@router\.(get|post|put|patch|delete|websocket)\(\s*"([^"]*)"/g)].map((m) => ({ verb: m[1] === "websocket" ? "WS" : m[1].toUpperCase(), path: (prefix + m[2]).replace(/\/$/, "") || "/", file }));
}).concat([...read(join(root, "backend/app/ws/routes.py")).matchAll(/@ws_router\.websocket\(\s*"([^"]*)"/g)].map((m) => ({ verb: "WS", path: m[1], file: "ws/routes.py" })));
const shape = (path) => path.replace(/\{[^}]*\}/g, "{}").replace(/\/$/, "") || "/";
const routeShapes = new Map();
for (const r of routes) routeShapes.set(shape(r.path), [...(routeShapes.get(shape(r.path)) ?? []), r]);
/** كلُّ حرفيٍّ يبدأ بـ«/» في النصّ الخامّ — قالبٌ أو سلسلة، وجمعُ Java `"/a/" + x + "/b"`. */
function literals(text) {
  const found = new Set();
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ").replace(/[!=]==?\s*"\/[^"]*"/g, " ");
  for (const m of clean.matchAll(/`(?:\$\{(?:API_URL|WS_URL|API_PREFIX)\})?(\/[^`\s]*)`|"(\/[^"\s]*)"(?:\s*\+\s*[\w.()]+\s*\+\s*"(\/?[^"\s]*)")?/g)) {
    const raw = m[1] ?? (m[3] !== undefined ? `${m[2]}{}${m[3]}` : m[2]);
    found.add(shape(raw.replace(/\$\{[^}]*\}/g, "{}").replace(/\?.*$/, "")));
    if (m[2] && m[3] === undefined && m[2].endsWith("/")) found.add(shape(m[2] + "{}"));
  }
  return found;
}
const calledAnywhere = new Set();
report.push("## ١ — أبوابُ الخادم", "");
for (const [key, app] of Object.entries(APPS)) {
  const files = [...walk(join(root, app, "src"), /\.tsx?$/), ...walk(join(root, app, "android/app/src/main/java"), /\.java$/)];
  const inSource = new Set(files.flatMap((f) => [...literals(read(f))]).filter((p) => routeShapes.has(p)));
  const inInventory = new Set(inv.apps[key].endpoints.map((e) => shape(e.split(" ")[1])));
  // مسارٌ هو أيضاً **شاشةٌ** في التطبيق (`/rides`، `/wallet`) يظهر حرفُه في التنقّل لا في النداء — يُستثنى ما لم يكن في الجرد
  const screens = new Set(inv.apps[key].screens.map((s) => shape(s.id.replace(/:\w+/g, "{}"))));
  const gaps = [...inSource].filter((p) => !inInventory.has(p) && !screens.has(p)).sort();
  const strangers = inv.apps[key].endpoints.filter((e) => { const [verb, path] = e.split(" "); const of = routeShapes.get(shape(path)); return !of || !of.some((r) => r.verb === verb); }).sort();
  for (const p of inInventory) calledAnywhere.add(p);
  missing += gaps.length;
  report.push(`### ${NAMES[key]}`, "", `- مساراتُ خلفيّةٍ ظهرت في شيفرته: **${inSource.size}** · في جرده: **${inInventory.size}** مساراً (${inv.apps[key].endpoints.length} باباً بأفعالها)`,
    `- **في الشيفرة وليس في الجرد: ${gaps.length}**${gaps.length ? "" : " ✓"}`, ...gaps.map((p) => `  - \`${p}\` — ${routeShapes.get(p).map((r) => r.verb).join("/")} (${routeShapes.get(p)[0].file})`),
    `- في الجرد ولا يقابله مسارٌ بفعله في الخلفيّة: ${strangers.length}`, ...strangers.map((e) => `  - \`${e}\``), "");
}
const userRoutes = routes.filter((r) => !/^\/admin|^\/internal|^\/webhooks?|^\/public|^\/site|^\/health|^\/metrics/.test(r.path) && !/^admin|webhook|public_site|internal/.test(r.file));
const uncalled = userRoutes.filter((r) => !calledAnywhere.has(shape(r.path)));
report.push(`### مساراتٌ في الخلفيّة (لغير الإدارة) لا يناديها أيٌّ من التطبيقين: ${uncalled.length} من ${userRoutes.length}`, "", "> ليست نقصاً في الجرد: لا شيءَ في التطبيقين يناديها اليوم (صفحاتُ الموقع، أو الخادمُ لخادم، أو بابٌ لم يُبنَ له زرّ). تُذكر ليُعرف أنها رُئيت.", "",
  ...uncalled.map((r) => `- \`${r.verb} ${r.path}\` (${r.file})`), "");

// ── ٢) النصوص ─────────────────────────────────────────────────────────────────────────────
const norm = (text) => text.replace(/\{\d+\}|\$\{[^}]*\}/g, "").replace(/[ً-ْٰ]/g, "").replace(/[^؀-ۿa-zA-Z0-9]+/g, "");
report.push("## ٢ — النصوص", "");
for (const [key, app] of Object.entries(APPS)) {
  const mine = new Set(inv.apps[key].texts.map((t) => norm(t.text)));
  const whole = [...mine].join("\n");
  const frozen = Object.keys(JSON.parse(read(join(root, app, "src/i18n/ar-inventory.json")))).filter((t) => /[؀-ۿ]/.test(t));
  const fr = Object.keys(JSON.parse(read(join(root, app, "src/i18n/fr.json"))));
  // نصٌّ يجمعه الحارسُ الآخر من أجزاءٍ (`a{0}b`) قد يكون عندنا أجزاءً — فيُقبل إن وُجد كاملاً أو وُجدت أجزاؤه كلُّها
  const has = (text) => mine.has(norm(text)) || whole.includes(norm(text)) || text.split(/\{\d+\}/).map(norm).filter((part) => part.length > 1).every((part) => whole.includes(part));
  // مفتاحُ فرنسيّةٍ ليس في الجرد: **في الشيفرة** نقصٌ · **في تعليقٍ وحدَه** أو **لا وجودَ له** (مفتاحٌ يتيمٌ بقي بعد حذف نصّه) ليس نقصاً
  const raw = walk(join(root, app, "src"), /\.tsx?$/).map(read);
  const code = norm(raw.map((t) => t.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ")).join("\n")), everything = norm(raw.join("\n"));
  const loose = fr.filter((t) => !has(t));
  const orphan = loose.filter((t) => !everything.includes(norm(t))), commented = loose.filter((t) => everything.includes(norm(t)) && !code.includes(norm(t)));
  const noFrozen = frozen.filter((t) => !has(t)), noFr = loose.filter((t) => code.includes(norm(t)));
  const frozenSet = new Set(frozen.map(norm)), frozenWhole = frozen.map(norm).join("\n");
  const extra = inv.apps[key].texts.filter((t) => !frozenSet.has(norm(t.text)) && !frozenWhole.includes(norm(t.text)));
  missing += noFrozen.length + noFr.length;
  report.push(`### ${NAMES[key]}`, "", `- نصوصُ الجرد: **${inv.apps[key].texts.length}** · جردُ العربيّة المجمَّد: **${frozen.length}** · مفاتيحُ الفرنسيّة: **${fr.length}**`,
    `- **في جرد العربيّة المجمَّد وليس في الجرد: ${noFrozen.length}**${noFrozen.length ? "" : " ✓"}`, ...noFrozen.slice(0, 80).map((t) => `  - ${t.slice(0, 160)}`),
    `- **في ملفّ الفرنسيّة وفي الشيفرة وليس في الجرد: ${noFr.length}**${noFr.length ? "" : " ✓"}`, ...noFr.slice(0, 80).map((t) => `  - ${t.slice(0, 160)}`),
    `- مفاتيحُ فرنسيّةٍ لا نصَّ لها في الشيفرة اليوم (يتيمة: ${orphan.length} · في تعليقٍ وحدَه: ${commented.length}) — ليست نقصاً، وتُذكر لتُنظَّف`,
    `- في الجرد وليس في جرد العربيّة المجمَّد: ${extra.length} (الأداةُ أوسع: تقرأ ما يستثنيه ذلك الحارس)`, ...extra.slice(0, 40).map((t) => `  - ${t.text.slice(0, 140)} — ${t.files[0]}`), "");
}
const backendFr = Object.keys(JSON.parse(read(join(root, "backend/app/i18n/fr.json"))));
const serverSet = new Set(inv.serverTexts.map((t) => t.text));
const noServer = backendFr.filter((t) => !serverSet.has(t));
missing += noServer.length;
report.push("### الخادم", "", `- نصوصُ الخادم في الجرد: **${inv.serverTexts.length}** · مفاتيحُ فرنسيّة الخادم: **${backendFr.length}** · ناقص: **${noServer.length}**${noServer.length ? "" : " ✓"}`, "");

// ── ٣) الأحداث ────────────────────────────────────────────────────────────────────────────
const eventsFile = read(join(root, "backend/app/ws/events.py"));
const serverEvents = [...new Set([...eventsFile.matchAll(/^\s{4}[A-Z_]+ = "([a-z_]+)"/gm)].map((m) => m[1]))];
report.push("## ٣ — الأحداثُ المباشرة", "");
for (const [key, app] of Object.entries(APPS)) {
  const text = walk(join(root, app, "src"), /\.tsx?$/).map(read).join("\n").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  const inSource = serverEvents.filter((e) => new RegExp(`["'\`]${e}["'\`]|^\\s+${e}:`, "m").test(text));
  const have = new Set(inv.apps[key].events);
  const gaps = inSource.filter((e) => !have.has(e));
  missing += gaps.length;
  report.push(`- **${NAMES[key]}**: أحداثُ الخادم ${serverEvents.length} · يظهر منها في شيفرته ${inSource.length} · في جرده ${have.size} · **في الشيفرة وليس في الجرد: ${gaps.length}**${gaps.length ? ` — ${gaps.map((e) => `\`${e}\``).join(" · ")}` : " ✓"}`,
    `  - أحداثٌ يرسلها الخادمُ ولا ذكرَ لها في شيفرته: ${serverEvents.filter((e) => !inSource.includes(e)).map((e) => `\`${e}\``).join(" · ") || "لا شيء"}`);
}

// ── ٤) المفاتيح ───────────────────────────────────────────────────────────────────────────
const enums = read(join(root, "backend/app/models/enums.py"));
const block = enums.slice(enums.indexOf("class FeatureKey"), enums.indexOf("\nclass ", enums.indexOf("class FeatureKey") + 10));
const keys = [...block.matchAll(/^\s{4}[A-Z0-9_]+ = "([a-z0-9_]+)"/gm)].map((m) => m[1]);
const flagged = new Map(inv.flags.map((f) => [f.key, f]));
const noFlag = keys.filter((k) => !flagged.has(k)), noEffect = keys.filter((k) => flagged.has(k) && !flagged.get(k).effect);
missing += noFlag.length + noEffect.length;
report.push("", "## ٤ — مفاتيحُ الإدارة", "", `- في الخلفيّة **${keys.length}** · في الجرد **${inv.flags.length}** · ناقص: **${noFlag.length}** · بلا أثرٍ مكتوب: **${noEffect.length}**${noFlag.length + noEffect.length ? "" : " ✓"}`,
  `- يقرؤها الراكب ${inv.flags.filter((f) => f.rider).length} · الكابتن ${inv.flags.filter((f) => f.captain).length} · عبر الخادم وحدَه ${inv.flags.filter((f) => !f.rider && !f.captain).length}`, "");

report.splice(4, 0, `**الحكم: ${missing === 0 ? "لا شيءَ في الشيفرة خارج الجرد ✓" : `${missing} بنداً في الشيفرة وليس في الجرد ✗`}**`, "");
writeFileSync(join(root, "docs/rn/VERIFY.md"), report.join("\n") + "\n");
console.log(report.filter((line) => /\*\*.*:\s*\d|الحكم|^- \*\*/.test(line)).join("\n"));
process.exit(missing === 0 ? 0 : 1);
