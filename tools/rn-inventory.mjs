#!/usr/bin/env node
/** **جردُ التطبيقين الحاليّين من شيفرتهما** — مرجعُ تسليم نسخة React Native (أمرُ المالك ٢٣/١٢، البند ١).
 *
 *     node tools/rn-inventory.mjs            # يعيد كتابةَ docs/rn/inventory.json وINVENTORY.md
 *     node tools/rn-inventory.mjs --diff     # ما تغيّر في التطبيقين منذ آخر جردٍ محفوظ — قبل كلِّ تسليم؛ ويخرج 1 إن وُجد فرق
 *     node tools/rn-inventory.mjs --table    # جدولُ المقارنة (البند ٩): كلُّ بندٍ وحالُه من docs/rn/status.json
 *
 * **لا شيءَ هنا من الذاكرة**: الشاشاتُ من `App.tsx`، والأزرارُ من شجرة TSX نفسِها، والمزايا الأصليّة من Java والـmanifest، والمفاتيحُ من
 * `FeatureKey` في الخلفية ومن يقرؤها في التطبيق، ورسائلُ الأخطاء من نصوص الشاشات ومن أكواد الخلفية.
 *
 * **وحدُّه مكتوب**: ما يُبنى نصُّه وقتَ التشغيل (زرٌّ اسمُه متغيّر) يُكتب بلا اسمٍ وبموضعه — لا يُسقط ولا يُخمَّن.
 * **ومعرّفُ البند بلا رقم سطر**: سطرٌ يتحرّك ليس زرّاً جديداً.
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(join(root, "customer-app/package.json"))("typescript");
const out = join(root, "docs/rn");
const APPS = { rider: "customer-app", captain: "driver-app" };
const read = (path) => readFileSync(path, "utf8");
const walk = (dir, test, skip = /node_modules|\/build\/|\/demo\//) =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (skip.test(path.replaceAll("\\", "/") + "/")) return [];
    return statSync(path).isDirectory() ? walk(path, test, skip) : test.test(name) ? [path] : [];
  }).sort();
const uniq = (list) => [...new Set(list)].sort();

// ─────────────────────────────────────────────────────────────── الشاشاتُ والأزرار

const EVENTS = new Set(["onClick", "onPress", "onSubmit", "onChange", "onSelect", "onToggle", "onPointerDown", "onTouchStart"]);
const NAMING = ["label", "title", "aria-label", "ariaLabel", "text", "name", "placeholder", "alt", "data-testid"];

/** أوّلُ نصٍّ في تعبير: حرفيٌّ، أو `tr("…")`، أو طرفا شرطٍ، أو قالب. */
function words(node) {
  const found = [];
  const visit = (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) found.push(n.text);
    else if (ts.isJsxText(n)) found.push(n.text);
    else if (ts.isTemplateExpression(n)) found.push([n.head.text, ...n.templateSpans.map((s) => `…${s.literal.text}`)].join(""));
    else if (ts.isJsxAttribute(n)) {
      if (NAMING.includes(n.name.getText()) && n.initializer) visit(n.initializer);
    } else ts.forEachChild(n, visit);
  };
  visit(node);
  return found.map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => /[؀-ۿ]/.test(t));
}

function actionsOf(path, rel) {
  const source = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const rows = [];
  const visit = (node) => {
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    if (opening) {
      const attrs = opening.attributes.properties.filter(ts.isJsxAttribute);
      const names = attrs.map((a) => a.name.getText());
      const event = names.find((n) => EVENTS.has(n));
      const link = attrs.find((a) => ["to", "href"].includes(a.name.getText()));
      if (event || link) {
        const tag = opening.tagName.getText();
        const named = attrs.filter((a) => NAMING.includes(a.name.getText())).flatMap((a) => (a.initializer ? words(a.initializer) : []));
        const inner = ts.isJsxElement(node) ? node.children.flatMap(words) : [];
        const kind = link ? "رابط" : event === "onChange" ? (/check|radio/.test(opening.getText()) || /switch/i.test(tag) ? "مفتاح" : "خانة") : event === "onSubmit" ? "نموذج" : "زرّ";
        // **زرٌّ بلا نصٍّ ثابت يُسمّى بأيقونته أو بما يفعله** — لا يُترك بلا هويّة في مرجع التسليم
        const icons = uniq([...opening.parent.getText().matchAll(/<(?:Icon|T2Icon|Glyph)\b[^>]*\bname=\{?"([a-z0-9_]+)"/g)].map((m) => `أيقونة ${m[1]}`));
        const handler = attrs.find((a) => a.name.getText() === event)?.initializer?.getText().replace(/^\{|\}$/g, "").replace(/\s+/g, " ").replace(/^\(\w*\) => (?:void )?/, "").slice(0, 60) ?? "";
        const said = uniq([...named, ...inner]).slice(0, 3).join(" / ").slice(0, 110);
        const label = said || [icons.slice(0, 2).join(" + "), handler && `يفعل: ${handler}`].filter(Boolean).join(" — ");
        rows.push({ kind, label, tag, line: source.getLineAndCharacterOfPosition(opening.getStart()).line + 1, to: link?.initializer?.getText().replace(/^["{]|["}]$/g, "") ?? null });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const seen = new Map();
  return rows.map((row) => {
    const base = `${rel}#${row.kind}#${row.label || `‹${row.tag}›`}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { id: n > 1 ? `${base}#${n}` : base, ...row };
  });
}

/** **كلُّ واجهةٍ تُرسم وليست مساراً** — لوحٌ أو بوّابةٌ أو بطاقةٌ أو نافذة: ملفُّ TSX يصدّر مكوّناً. */
function viewsOf(files, src, screens) {
  const routed = new Set(screens.flatMap((s) => s.files));
  return files.filter((p) => p.endsWith(".tsx")).flatMap((p) => {
    const rel = relative(src, p).replaceAll("\\", "/");
    const parts = uniq([...read(p).matchAll(/export (?:default )?(?:function|const) ([A-Z]\w+)/g)].map((m) => m[1]).filter((n) => !/^[A-Z0-9_]+$/.test(n)));
    return parts.length === 0 || routed.has(rel.replace(/\.tsx$/, "")) ? [] : parts.map((name) => ({ id: `${rel}#${name}`, file: rel, name }));
  });
}

function screensOf(app) {
  const text = read(join(root, app, "src/App.tsx"));
  const files = new Map();
  for (const m of text.matchAll(/const (\w+) = lazy\(\(\) =>\s*import\("@\/([^"]+)"\)/g)) files.set(m[1], m[2]);
  for (const m of text.matchAll(/import \{([^}]+)\} from "@\/([^"]+)"/g)) for (const name of m[1].split(",")) files.set(name.trim().replace(/^type /, ""), m[2]);
  return [...text.matchAll(/<Route\s+path="([^"]+)"\s*element=\{([\s\S]*?)\}\s*\/>/g)].map((m) => {
    const parts = uniq([...m[2].matchAll(/<(\w+)/g)].map((x) => x[1]));
    const own = parts.filter((name) => files.has(name) && /Screen|T2|Route|Link|Home|Rating|Login|Register/.test(name));
    return { id: m[1], guards: parts.filter((name) => !own.includes(name)), components: own, files: uniq(own.map((name) => files.get(name))) };
  });
}

// ─────────────────────────────────────────────────────────────── الأصليّ

function nativeOf(app) {
  const base = join(root, app, "android/app/src");
  const manifest = read(join(base, "main/AndroidManifest.xml")).replace(/<!--[\s\S]*?-->/g, "");
  const extra = readdirSync(base).filter((f) => f !== "main" && existsSync(join(base, f, "AndroidManifest.xml"))).map((f) => read(join(base, f, "AndroidManifest.xml")).replace(/<!--[\s\S]*?-->/g, "")).join("\n");
  const all = manifest + extra;
  const components = [...all.matchAll(/<(activity|service|receiver|provider|activity-alias)\b((?:[^>\"]|\"[^\"]*\")*?\/>|(?:[^>\"]|\"[^\"]*\")*>[\s\S]*?<\/\1>)/g)]
    .filter((m) => !/tools:node="remove"/.test(m[2]))
    .map((m) => ({ kind: m[1], name: m[2].match(/android:name="([^"]+)"/)?.[1] ?? "?", actions: uniq([...m[2].matchAll(/<action android:name="([^"]+)"/g)].map((a) => a[1])), info: m[2].match(/android:resource="(@xml\/[^"]+)"/)?.[1] ?? null }));
  const links = [...all.matchAll(/<data\b([^>]*)\/>/g)].map((m) => { const g = (k) => m[1].match(new RegExp(`android:${k}="([^"]+)"`))?.[1]; return g("scheme") ? `${g("scheme")}://${g("host") ?? "*"}${g("pathPrefix") ?? g("path") ?? ""}` : null; }).filter(Boolean);
  const java = walk(base, /\.(java|kt)$/, /\/build\//).filter((p) => !/\/test\//.test(p.replaceAll("\\", "/")));
  const plugins = java.flatMap((path) => {
    const text = read(path);
    const name = text.match(/@CapacitorPlugin\(\s*name\s*=\s*"([^"]+)"/)?.[1] ?? text.match(/@CapacitorPlugin\([\s\S]*?name\s*=\s*"([^"]+)"/)?.[1];
    if (!name) return [];
    const flavor = relative(base, path).replaceAll("\\", "/").split("/")[0];
    return [{ name, flavor, file: relative(root, path).replaceAll("\\", "/"), methods: uniq([...text.matchAll(/@PluginMethod[\s\S]{0,120}?public void (\w+)\(/g)].map((m) => m[1])) }];
  });
  const shortcuts = java.filter((p) => /ShortcutInfo/.test(read(p))).map((p) => relative(root, p).replaceAll("\\", "/"));
  return {
    permissions: uniq([...all.matchAll(/<uses-permission(?:-sdk-\d+)?\s+[^>]*android:name="([^"]+)"/g)].map((m) => m[1].replace("android.permission.", ""))),
    components, links: uniq(links), plugins, shortcuts,
    java: java.map((p) => ({ file: relative(root, p).replaceAll("\\", "/"), lines: read(p).split("\n").length })),
    sounds: walk(join(base, "main/res/raw"), /\.(ogg|mp3|wav)$/).map((p) => p.replaceAll("\\", "/").split("/").pop()),
    widgets: walk(join(base, "main/res/xml"), /^(tw_info_|widget_).*\.xml$/).map((p) => p.replaceAll("\\", "/").split("/").pop().replace(".xml", "")),
    channels: uniq(java.flatMap((p) => [...read(p).matchAll(/"(taxo[._][a-z0-9_.]+)"/g)].map((m) => m[1]))).filter((c) => c.startsWith("taxo.")),
    npm: Object.keys(JSON.parse(read(join(root, app, "package.json"))).dependencies).filter((d) => /capacitor|capgo/.test(d)),
  };
}

// ─────────────────────────────────────────────────────────────── المفاتيحُ والأخطاءُ والأبواب

const enums = read(join(root, "backend/app/models/enums.py"));
const featureBlock = enums.slice(enums.indexOf("class FeatureKey"), enums.indexOf("\nclass ", enums.indexOf("class FeatureKey") + 10));
const FEATURES = [...featureBlock.matchAll(/^\s{4}([A-Z0-9_]+) = "([a-z0-9_]+)"/gm)].map((m) => m[2]);
const backendCodes = walk(join(root, "backend/app"), /\.py$/, /__pycache__/).flatMap((path) => {
  const text = read(path);
  return [...text.matchAll(/class (\w+)\([\w., ]*\):([\s\S]*?)(?=\nclass |\n(?:async )?def |\n[A-Z_]+ = |$)/g)].flatMap((m) => {
    const code = m[2].match(/^\s{4}code(?:: \w+)? = "([a-z0-9_]+)"/m)?.[1];
    return code ? [{ code, message: m[2].match(/^\s{4}(?:message|default_message)(?:: \w+)? = \(?\s*"([^"]+)"/m)?.[1] ?? null, file: relative(root, path).replaceAll("\\", "/") }] : [];
  });
});

function appOf(key, app) {
  const src = join(root, app, "src");
  const files = walk(src, /\.tsx?$/);
  const texts = new Map(files.map((p) => [relative(src, p).replaceAll("\\", "/"), read(p)]));
  const whole = [...texts.values()].join("\n");
  const has = (word) => new RegExp(`(?<![a-z0-9_])${word}(?![a-z0-9_])`).test(whole);
  const strip = whole.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
  const endpoints = [...read(join(src, "api/endpoints.ts")).matchAll(/api\.(get|post|put|patch|delete|upload|postForm|blob)\w*(?:<[\s\S]*?>)?\(\s*(?:`([^`]+)`|"([^"]+)")/g)]
    .map((m) => `${m[1].toUpperCase()} ${(m[2] ?? m[3]).replace(/\$\{[^}]+\}/g, "{}")}`);
  const screens = screensOf(app);
  return {
    key, app, screens,
    views: viewsOf(files, src, screens),
    actions: files.filter((p) => p.endsWith(".tsx")).flatMap((p) => actionsOf(p, relative(src, p).replaceAll("\\", "/"))),
    features: FEATURES.filter(has),
    endpoints: uniq(endpoints),
    errorTexts: uniq([...strip.matchAll(/"((?:تعذّر|تعذر|لا يمكن|لم |فشل|انتهت|غيرُ? متاح|حدث|الشبكة|لا اتصال|انقطع|أعد |جرّب)[^"\n]{4,160})"/g)].map((m) => m[1])),
    handledCodes: uniq([...strip.matchAll(/(?:\bcode|\.code|errorCode)\s*(?:===|!==)\s*"([a-z0-9_]+)"/g)].map((m) => m[1]).concat(backendCodes.map((c) => c.code).filter((c) => strip.includes(`"${c}"`)))),
    storage: uniq([...strip.matchAll(/["'`](taxo\.[a-z0-9_.-]+)/g)].map((m) => m[1])),
    socketEvents: uniq([...strip.matchAll(/case "([a-z_]+)":/g)].map((m) => m[1]).filter((e) => new RegExp(`"${e}"`).test(read(join(root, "backend/app/services/notifications.py")) + walk(join(root, "backend/app"), /(realtime|socket|ws|hub|events|comms|ride_calls|trip_chat|dispatch).*\.py$/, /__pycache__/).map(read).join("\n")))),
    native: nativeOf(app),
    size: { files: files.length, lines: whole.split("\n").length, css: walk(src, /\.css$/).reduce((n, p) => n + read(p).split("\n").length, 0) },
  };
}

function build() {
  const apps = Object.fromEntries(Object.entries(APPS).map(([key, app]) => [key, appOf(key, app)]));
  return { version: 1, features: FEATURES, featuresNotInApps: FEATURES.filter((f) => !Object.values(apps).some((a) => a.features.includes(f))), backendErrors: backendCodes.sort((a, b) => a.code.localeCompare(b.code)), apps };
}

/** كلُّ بندٍ يُسلَّم، بمعرّفٍ لا يتغيّر بتحرّك السطر. */
export function items(inv) {
  const rows = [];
  const add = (app, group, id, text = id) => rows.push({ key: `${app}|${group}|${id}`, app, group, text });
  for (const [key, a] of Object.entries(inv.apps)) {
    for (const s of a.screens) add(key, "شاشة", s.id, `${s.id} — ${s.components.join("، ") || s.guards.join("، ")}`);
    for (const v of a.views) add(key, "لوح أو مكوّن", v.id, `${v.name} — ${v.file}`);
    for (const x of a.actions) add(key, x.kind, x.id, `${x.label || `‹${x.tag}›`} — ${x.id.split("#")[0]}`);
    for (const f of a.features) add(key, "مفتاح إدارة", f);
    for (const e of a.errorTexts) add(key, "رسالة خطأ", e);
    for (const c of a.handledCodes) add(key, "كود خطأ", c);
    for (const p of a.native.permissions) add(key, "إذن", p);
    for (const c of a.native.components) add(key, "مكوّن أصليّ", `${c.kind} ${c.name}`);
    for (const p of a.native.plugins) for (const m of p.methods) add(key, "وظيفة أصليّة", `${p.name}.${m}`);
    for (const w of a.native.widgets) add(key, "ودجة", w);
    for (const l of a.native.links) add(key, "رابط عميق", l);
    for (const c of a.native.channels) add(key, "قناة إشعار", c);
    for (const s of a.native.sounds) add(key, "صوت", s);
    for (const e of a.endpoints) add(key, "باب خادم", e);
    for (const e of a.socketEvents) add(key, "حدث مباشر", e);
    for (const s of a.storage) add(key, "حفظ على الجهاز", s);
  }
  const seen = new Set();
  return rows.filter((r) => !seen.has(r.key) && seen.add(r.key));
}

const NAMES = { rider: "الراكب", captain: "الكابتن" };
const count = (list, group, app) => list.filter((r) => r.group === group && r.app === app).length;

function markdown(inv) {
  const list = items(inv);
  const groups = uniq(list.map((r) => r.group));
  const lines = ["# جردُ التطبيقين الحاليّين — مرجعُ تسليم نسخة React Native", "",
    "> **يُولَّد من الشيفرة بـ`node tools/rn-inventory.mjs` ولا يُحرَّر بيد.** وما تغيّر بعده يُقرأ بـ`--diff` قبل كلِّ تسليم، وجدولُ المقارنة بـ`--table`.", "",
    "## العدد", "", "| البند | الراكب | الكابتن |", "|---|---|---|", ...groups.map((g) => `| ${g} | ${count(list, g, "rider")} | ${count(list, g, "captain")} |`),
    `| **المجموع** | **${list.filter((r) => r.app === "rider").length}** | **${list.filter((r) => r.app === "captain").length}** |`, ""];
  for (const [key, a] of Object.entries(inv.apps)) {
    lines.push(`## تطبيق ${NAMES[key]} (\`${a.app}\`)`, "", `الشيفرة: ${a.size.files} ملفّاً، ${a.size.lines} سطراً، وCSS ${a.size.css} سطراً، والأصليّ ${a.native.java.length} ملفّاً و${a.native.java.reduce((n, j) => n + j.lines, 0)} سطراً.`, "");
    lines.push("### الشاشات", "", "| المسار | المكوّن | الملفّ |", "|---|---|---|", ...a.screens.map((s) => `| \`${s.id}\` | ${s.components.join("، ") || "—"} | ${s.files.map((f) => `\`${f}\``).join(" ") || "—"} |`), "");
    lines.push(`### ألواحٌ ونوافذُ وبوّاباتٌ وبطاقاتٌ ليست مساراً (${a.views.length})`, "", ...uniq(a.views.map((v) => v.file)).map((f) => `- \`${f}\`: ${a.views.filter((v) => v.file === f).map((v) => v.name).join("، ")}`), "");
    lines.push("### المزايا الأصليّة", "", "**الأذونات**: " + a.native.permissions.join(" · "), "", "**الروابطُ العميقة**: " + a.native.links.map((l) => `\`${l}\``).join(" · "), "", "**الودجات**: " + a.native.widgets.join(" · "), "",
      "**قنواتُ الإشعار**: " + a.native.channels.join(" · "), "", "| المكوّن | النوع | ما يسمعه |", "|---|---|---|", ...a.native.components.map((c) => `| ${c.name} | ${c.kind} | ${c.actions.map((x) => x.split(".").pop()).join("، ") || "—"} |`), "",
      "| الإضافة | النكهة | الوظائف |", "|---|---|---|", ...a.native.plugins.map((p) => `| ${p.name} | ${p.flavor} | ${p.methods.join("، ")} |`), "", "**إضافاتٌ جاهزة**: " + a.native.npm.join(" · "), "");
    lines.push(`### مفاتيحُ الإدارة التي يقرؤها (${a.features.length} من ${inv.features.length})`, "", a.features.map((f) => `\`${f}\``).join(" · "), "");
    lines.push("### الأزرارُ والخاناتُ والمفاتيح", "");
    let file = "";
    for (const x of a.actions) {
      const at = x.id.split("#")[0];
      if (at !== file) { file = at; lines.push("", `**${file}**`, ""); }
      lines.push(`- ${x.kind}: ${x.label || `‹${x.tag}› بلا اسمٍ ثابت`}${x.to ? ` ⇐ \`${x.to}\`` : ""}`);
    }
    lines.push("", "### رسائلُ الأخطاء المكتوبةُ في التطبيق", "", ...a.errorTexts.map((e) => `- ${e}`), "", `**وأكوادٌ يعاملها باسمها**: ${a.handledCodes.map((c) => `\`${c}\``).join(" · ")}`, "");
    lines.push(`### أبوابُ الخادم (${a.endpoints.length})`, "", ...a.endpoints.map((e) => `- \`${e}\``), "", `**الأحداثُ المباشرة**: ${a.socketEvents.map((e) => `\`${e}\``).join(" · ")}`, "", `**ما يُحفظ على الجهاز**: ${a.storage.map((s) => `\`${s}\``).join(" · ")}`, "");
  }
  lines.push(`## رسائلُ الخلفية بأكوادها (${inv.backendErrors.length})`, "", "تصل التطبيقَ نصّاً جاهزاً بلغته، ويعرضها كما وصلت.", "", "| الكود | النصُّ الأصليّ |", "|---|---|", ...inv.backendErrors.map((e) => `| \`${e.code}\` | ${e.message ?? "—"} |`), "",
    `## مفاتيحُ إدارةٍ لا يقرؤها أيٌّ من التطبيقين (${inv.featuresNotInApps.length})`, "", "أثرُها في الخلفية أو اللوحة وحدَهما.", "", inv.featuresNotInApps.map((f) => `\`${f}\``).join(" · "), "");
  return lines.join("\n");
}

const mode = process.argv[2] ?? "";
const fresh = build();
if (mode === "--diff") {
  const before = new Map(items(JSON.parse(read(join(out, "inventory.json")))).map((r) => [r.key, r]));
  const now = new Map(items(fresh).map((r) => [r.key, r]));
  const added = [...now.keys()].filter((k) => !before.has(k)), gone = [...before.keys()].filter((k) => !now.has(k));
  console.log(`الجردُ المحفوظ ${before.size} بنداً · والآن ${now.size} · جديدٌ ${added.length} · زال ${gone.length}`);
  for (const k of added) console.log("  + " + k);
  for (const k of gone) console.log("  - " + k);
  process.exit(added.length + gone.length ? 1 : 0);
} else if (mode === "--table") {
  const status = existsSync(join(out, "status.json")) ? JSON.parse(read(join(out, "status.json"))) : {};
  const list = items(fresh);
  const done = list.filter((r) => status[r.key]?.checked);
  const rows = list.map((r) => { const s = status[r.key]; return `| ${NAMES[r.app]} | ${r.group} | ${r.text.replaceAll("|", "/")} | ${s?.checked ? "✓" : "✗"} | ${s?.checked ? s.checked : s?.why ?? "لم يُبنَ بعد"} |`; });
  writeFileSync(join(out, "COMPARISON.md"), [`# جدولُ المقارنة قبل الدمج — ${done.length} من ${list.length} مفحوص`, "", "> يُولَّد بـ`node tools/rn-inventory.mjs --table`. ✓ لما فُحص على هاتفٍ حقيقيٍّ وحدَه، ولا دمجَ قبل موافقة المالك على كلِّ ✗ باسمه.", "", "| التطبيق | النوع | البند | الحال | الفحص أو السبب |", "|---|---|---|---|---|", ...rows, ""].join("\n"));
  console.log(`✓ ${done.length} من ${list.length} مفحوص — docs/rn/COMPARISON.md`);
} else {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "inventory.json"), JSON.stringify(fresh, null, 1) + "\n");
  writeFileSync(join(out, "INVENTORY.md"), markdown(fresh));
  const list = items(fresh);
  for (const g of uniq(list.map((r) => r.group))) console.log(`${g}: الراكب ${count(list, g, "rider")} · الكابتن ${count(list, g, "captain")}`);
  console.log(`المجموع ${list.length} · أكوادُ الخلفية ${fresh.backendErrors.length} · مفاتيحُ الإدارة ${fresh.features.length} (لا يقرؤها التطبيقان: ${fresh.featuresNotInApps.length})`);
}
