#!/usr/bin/env node
/** **جردُ التطبيقين الحاليّين من شيفرتهما** — مرجعُ تسليم نسخة React Native (أمرُ المالك ٢٣/١٢، البند ١، وردُّه على الجرد الأوّل).
 *
 *     node tools/rn-inventory.mjs            # يعيد كتابةَ docs/rn/inventory.json وINVENTORY.md — ويخرج 1 إن بقي زرٌّ بلا وصف
 *     node tools/rn-inventory.mjs --diff     # ما تغيّر في التطبيقين منذ آخر جردٍ محفوظ — قبل كلِّ تسليم؛ ويخرج 1 إن وُجد فرق
 *     node tools/rn-inventory.mjs --table    # جدولُ المقارنة (البند ٩): كلُّ بندٍ وحالُه من docs/rn/status.json
 *
 * **لا شيءَ هنا من الذاكرة**: الشاشاتُ من `App.tsx`، والأزرارُ والنصوصُ والنداءاتُ من شجرة TypeScript نفسِها (لا من أنماطِ نصّ)، والأصليُّ من
 * Java والـmanifest، والمفاتيحُ من `FeatureKey` ووصفُها من اللوحة (`FLAG_LABEL`) ومن يقرؤها في التطبيق والخلفيّة.
 *
 * **وما سقط من الجرد الأوّل وعلّتُه** (ردُّ المالك ٢٣/١٢): الحذفُ اسمُه `api.del` لا `delete`؛ والرفعُ `upload`/`sendForm`/`fetch`؛ ونداءاتٌ خارج
 * `endpoints.ts` وفي Java؛ وأحداثُ الراكب في جداولَ (`EVENT_TOAST`) لا في `case`؛ والنصوصُ كانت تُلتقط بكلماتِ بدايةٍ معدودة. **فكلُّها الآن من الشجرة.**
 *
 * **واكتمالُه يُثبَت بطريقةٍ ثانيةٍ لا تمرّ من هنا**: `tools/rn-inventory-verify.mjs`.
 * **ومعرّفُ البند بلا رقم سطر**: سطرٌ يتحرّك ليس زرّاً جديداً. **وزرٌّ لا يُعرف ما يفعله يُكتب وصفُه في `rn-inventory.notes.json`** — والأداةُ تسقط بدونه.
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const ts = createRequire(join(root, "customer-app/package.json"))("typescript");
const out = join(root, "docs/rn");
const APPS = { rider: "customer-app", captain: "driver-app" };
const NAMES = { rider: "الراكب", captain: "الكابتن", server: "الخادم" };
const read = (path) => readFileSync(path, "utf8");
const unix = (path) => path.replaceAll("\\", "/");
const walk = (dir, test, skip = /node_modules|\/build\//) =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (skip.test(unix(path) + "/")) return [];
    return statSync(path).isDirectory() ? walk(path, test, skip) : test.test(name) ? [path] : [];
  }).sort();
const uniq = (list) => [...new Set(list)].sort();
const AR = /[؀-ۿ]/;
const squash = (text) => text.replace(/\s+/g, " ").trim();
const NOTES = existsSync(join(here, "rn-inventory.notes.json")) ? JSON.parse(read(join(here, "rn-inventory.notes.json"))) : {};

// ─────────────────────────────────────────────────────────────── قراءةُ الشجرة

const parse = (path) => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** نصُّ حرفيٍّ أو قالب — والمتغيّرُ فيه `{0}`؛ و`null` لما ليس نصّاً. */
function literal(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((span, i) => `{${i}}${span.literal.text}`).join("");
  return null;
}

/** كلُّ نصٍّ عربيٍّ تحت عقدة — للتسمية. */
function words(node) {
  const found = [];
  const visit = (n) => {
    const text = ts.isJsxText(n) ? n.text : literal(n);
    if (text !== null) { if (AR.test(text)) found.push(squash(text)); if (ts.isTemplateExpression(n)) n.templateSpans.forEach((s) => visit(s.expression)); return; }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found.filter(Boolean);
}

const component = (node) => {
  for (let at = node.parent; at; at = at.parent) {
    const name = ts.isFunctionDeclaration(at) ? at.name?.text : ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) ? at.name.text : null;
    if (name && /^[A-Z]/.test(name)) return name;
  }
  return null;
};

// ─────────────────────────────────────────────────────────────── الأزرار

const EVENTS = new Set(["onClick", "onPress", "onSubmit", "onChange", "onSelect", "onToggle", "onPointerDown", "onTouchStart"]);
const ICONS = { close: "إغلاق", arrow_back: "رجوع", arrow_forward: "تقدّم", arrow_back_ios: "رجوع", chevron_left: "سهم", chevron_right: "سهم", add: "إضافة", remove: "إنقاص", delete: "حذف", edit: "تعديل", search: "بحث",
  my_location: "موقعي", content_copy: "نسخ", share: "مشاركة", call: "اتصال", chat: "محادثة", visibility: "إظهار", visibility_off: "إخفاء", expand_more: "فتح", expand_less: "طيّ", check: "تأكيد", refresh: "تحديث",
  more_vert: "المزيد", more_horiz: "المزيد", info: "معلومات", help: "مساعدة", settings: "الإعدادات", notifications: "الإشعارات", star: "نجمة", mic: "الميكروفون", send: "إرسال", photo_camera: "الكاميرا",
  add_photo_alternate: "إضافة صورة", light_mode: "المظهر الفاتح", dark_mode: "المظهر الداكن", swap_vert: "تبديل", schedule: "الموعد", place: "مكان", home: "البيت", work: "العمل", favorite: "المفضّلة",
  download: "تنزيل", logout: "خروج", lock: "قفل", language: "اللغة", map: "الخريطة", layers: "الطبقات", navigation: "الملاحة", volume_up: "الصوت", volume_off: "كتم الصوت", play_arrow: "تشغيل", pause: "إيقاف مؤقّت",
  stop: "إيقاف", backspace: "مسح حرف", qr_code: "رمز QR", qr_code_scanner: "مسح رمز QR", history: "السجلّ", tune: "خيارات", filter_list: "تصفية", open_in_new: "فتح خارج التطبيق", mic_off: "كتم الميكروفون",
  call_end: "إنهاء المكالمة", gps_fixed: "موقعي", near_me: "الملاحة", zoom_in: "تكبير", zoom_out: "تصغير", keyboard_arrow_down: "فتح", keyboard_arrow_up: "طيّ", cancel: "إلغاء", done: "تمّ", flag: "بلاغ" };
/** ما يفعله الزرُّ من اسم معالجه — بالترتيب: الأخصُّ أوّلاً. */
const DOES = [
  [/navigate\(\s*-1|\bgoBack|\bonBack\b|\bback\(/i, () => "يرجع إلى الشاشة السابقة"],
  [/navigate\(\s*[`"']([^`"'$?]+)/, (m) => `يفتح الشاشة ${m[1]}`],
  [/window\.open|openUrl|openExternal|AppLauncher|Browser\.open|href/i, () => "يفتح رابطاً خارج التطبيق"],
  [/toggle|=> !\w+|\(!\w+\)|!\w+\.\w+\)/i, () => "يبدّل بين تشغيلٍ وإطفاء"],
  [/(?:on)?(?:pick|select|choose)\w*|set(Tab|Mode|Kind|Method|Filter|Sort|View|Page|Section|Choice|Option|Category|Service|Country|City|Lang\w*|Theme|Tone|Range|Period|Day|Scope)\(/i, () => "يختار خياراً"],
  [/onClose\b|\bclose\w*\(|dismiss|hide\w*\(|set\w+\((?:false|null|undefined)\)|onCancel\b|\bcancel\w*\(/i, () => "يغلق أو يلغي"],
  [/remove|delete|\bdel\w*\(|clear|discard|unlink|forget/i, () => "يحذف أو يمسح"],
  [/copy/i, () => "ينسخ النصّ"], [/share/i, () => "يشارك"], [/retry|reload|refresh|again|refetch/i, () => "يعيد المحاولة أو يحدّث"],
  [/\bcall\w*\(|startCall|\bdial\w*\(/i, () => "يبدأ اتصالاً"], [/logout|signOut/i, () => "يخرج من الحساب"], [/submit|save|store|apply|confirm|approve|accept/i, () => "يحفظ أو يؤكّد"],
  [/decline|reject|refuse|deny/i, () => "يرفض"], [/\bsend\w*\(|post\w*\(/i, () => "يرسل"], [/\bpay\w*\(|checkout|topup|charge/i, () => "يدفع أو يشحن"],
  [/upload|files\?\.\[0\]|\.files\b|capture|camera|scan/i, () => "يختار ملفّاً أو يصوّر"], [/locate|recenter|center\w*\(|flyTo|follow/i, () => "يعيد الخريطة إلى الموقع"],
  [/zoom/i, () => "يكبّر أو يصغّر"], [/next\w*\(|prev\w*\(|step\w*\(|advance|skip/i, () => "ينتقل بين الخطوات"], [/\bplay\w*\(|preview|listen/i, () => "يشغّل معاينةً أو صوتاً"],
  [/rate|setStars|setRating|setScore/i, () => "يختار تقييماً"], [/redeem|claim/i, () => "يستبدل أو يطالب"], [/request\w*\(|order\w*\(|book\w*\(/i, () => "يطلب"],
  [/\bstart\w*\(|begin|launch|run\w*\(|enable|activate|grant|allow|ask\w*\(/i, () => "يبدأ أو يفعّل"], [/\bstop\w*\(|end\w*\(|finish|complete|disable|pause/i, () => "ينهي أو يوقف"],
  [/add\w*\(|append|create|new\w*\(|insert|increment|plus/i, () => "يضيف"], [/minus|decrement|subtract/i, () => "ينقص"], [/^onChange\(|\bonChange\(/, () => "يغيّر القيمةَ المكتوبة أو المختارة"], [/edit|rename|update\w*\(/i, () => "يعدّل"],
  [/set(Open|Show|Visible|Expanded|Sheet|Menu|Dialog|Modal|More|Editing|Adding|Asking|Confirm\w*|Active|Picked|Selected|Viewing)\(|open\w*\(|show\w*\(|expand|reveal|on(Open|More|Details|View|Show)\b/i, () => "يفتح نافذةً أو يُظهر تفصيلاً"],
  [/download|export\w*\(/i, () => "ينزّل ملفّاً"], [/onDigit|keypad/i, () => "يكتب رقماً من لوحة الأرقام"], [/goTo\(|jump\(|scrollTo/i, () => "ينتقل إلى موضعٍ في القائمة"],
  [/onQuery|search\w*\(/i, () => "يبحث بما يُكتب"], [/cycle/i, () => "يبدّل بين الأوضاع بالتتابع"], [/arrive/i, () => "يسجّل الوصول"],
  [/navigate\(/, () => "يفتح شاشةً أخرى"],
  [/\bset([A-Z][a-z]+)/, (m) => `يكتب أو يغيّر «${FIELD[m[1]] ?? m[1]}»`],
];
/** أسماءُ الخانات في الشيفرة ⇐ ما يقرؤه المالك. */
const FIELD = { Phone: "رقم الهاتف", Name: "الاسم", Email: "البريد", Amount: "المبلغ", Code: "الرمز", Note: "الملاحظة", Reason: "السبب", Text: "النصّ", Body: "النصّ", Message: "الرسالة", Query: "نصّ البحث",
  Password: "كلمة المرور", Title: "العنوان", City: "المدينة", Birth: "تاريخ الميلاد", Plate: "رقم اللوحة", Model: "الطراز", Year: "سنة الصنع", Make: "الصنع", Color: "اللون", Agreed: "الموافقة على الشروط",
  Account: "رقم الحساب", Holder: "اسم صاحب الحساب", Alias: "اسم كليك", Quantity: "العدد", Promo: "رمز الخصم", Tip: "البقشيش", Chosen: "الاختيار", Icon: "الأيقونة", Payer: "من يدفع", Side: "جهة الحركات",
  Only: "قسم المتجر", Preference: "تفضيل الكابتن", Comment: "التعليق", Draft: "النصّ قبل الإرسال", Value: "القيمة", Hourly: "عدد الساعات", Bargain: "السعر المقترح", Package: "الدفع من الباقة", Form: "خانةً في النموذج",
  Notice: "تنبيهاً على الشاشة", Gender: "الجنس", Address: "العنوان", Label: "الاسم", Stops: "نقاط التوقّف", Date: "التاريخ", Time: "الوقت", Count: "العدد", Details: "التفاصيل", Otp: "رمز التحقّق", Pin: "الرمز", Typed: "كلمة التأكيد", Reference: "رقم الحوالة", Transfer: "تاريخ التحويل", Target: "المبلغ المستهدف",
  Coupon: "رمز الكوبون", Photo: "الصورة المرفقة", Receipt: "الإيصال", Shot: "صورة الشاشة" };
const noteFor = (key) => NOTES[key] ?? Object.entries(NOTES).find(([k]) => key.startsWith(k))?.[1];
function does(handler) {
  for (const [test, say] of DOES) { const m = handler.match(test); if (m) return say(m, handler); }
  return null;
}

function actionsOf(source, rel) {
  const rows = [];
  const visit = (node) => {
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    if (opening) {
      const attrs = opening.attributes.properties.filter(ts.isJsxAttribute);
      const event = attrs.map((a) => a.name.getText()).find((n) => EVENTS.has(n));
      const link = attrs.find((a) => ["to", "href"].includes(a.name.getText()));
      if (event || link) {
        const tag = opening.tagName.getText();
        const named = attrs.filter((a) => ["label", "title", "aria-label", "ariaLabel", "text", "name", "placeholder", "alt"].includes(a.name.getText())).flatMap((a) => (a.initializer ? words(a.initializer) : []));
        const inner = ts.isJsxElement(node) ? node.children.flatMap(words) : [];
        const kind = link ? "رابط" : event === "onChange" ? (/check|radio/.test(opening.getText()) || /switch/i.test(tag) ? "مفتاح" : "خانة") : event === "onSubmit" ? "نموذج" : "زرّ";
        const said = uniq([...named, ...inner]).slice(0, 3).join(" / ").slice(0, 110);
        const icons = uniq([...node.getText().matchAll(/<(?:Icon|T2Icon|Glyph)\b[^>]*\bname=\{?"([a-z0-9_]+)"/g)].map((m) => ICONS[m[1]] ?? m[1]));
        const handler = squash(attrs.find((a) => a.name.getText() === event)?.initializer?.getText().replace(/^\{|\}$/g, "") ?? "").replace(/^(?:async )?\(\w*\) => (?:void )?/, "").slice(0, 80);
        // **أقربُ نصٍّ حوله** — يقول أين هو لمن لا يقرأ الشيفرة
        let near = "";
        for (let at = node.parent, depth = 0; at && depth < 6 && !near; at = at.parent, depth++) if (ts.isJsxElement(at)) near = uniq([...at.openingElement.attributes.properties.flatMap(words), ...at.children.filter((c) => c !== node).flatMap(words)])[0] ?? "";
        const to = link?.initializer ? squash(link.initializer.getText().replace(/^["{]|["}]$/g, "")) : null;
        const noteKey = `${rel}#${kind}#${handler || tag}`;
        const what = said ? null : noteFor(noteKey) ?? [icons.length ? `أيقونة ${icons.slice(0, 2).join(" و")}` : "", tag === "Navigate" ? `تحويلٌ تلقائيٌّ إلى ${to}` : link ? `يفتح ${to}` : does(handler) ?? ""].filter(Boolean).join(" — ");
        rows.push({ kind, label: said, what, tag, handler, in: component(node) ?? rel, near: near.slice(0, 60), to, noteKey });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const seen = new Map();
  return rows.map((row) => {
    const base = `${rel}#${row.kind}#${row.label || row.handler || `‹${row.tag}›`}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { id: n > 1 ? `${base}#${n}` : base, ...row };
  });
}
/** السطرُ الذي يقرؤه المالك: ماذا يفعل وأين. */
const describe = (x) => (x.label ? `«${x.label}»` : `(بلا نصٍّ مكتوب) ${x.what || "؟"}`) + ` — في ${x.in}${!x.label && x.near ? `، قرب «${x.near}»` : ""}${x.to && x.label ? ` ⇐ ${x.to}` : ""}`;

// ─────────────────────────────────────────────────────────────── النصوص

const ERR = /تعذّر|تعذر|لا يمكن|فشل|خطأ|غيرُ? صحيح|غيرُ? صالح|مرفوض|انتهت|لم يُ|لم ن|لم ت|انقطع|لا اتصال|الشبكة|أعد المحاولة|حاول|مطلوب|يجب|قصير|طويل|لا يكفي|محظور|موقوف/;
function textKind(node, text, rel) {
  if (/notification-text|\/notice|push/.test(rel)) return "نصُّ إشعار";
  for (let at = node.parent, depth = 0; at && depth < 7; at = at.parent, depth++) {
    if (ts.isJsxAttribute(at)) { const name = at.name.getText(); if (name === "placeholder") return "نصٌّ داخل خانة"; if (/aria-label|alt|ariaLabel/.test(name)) return "اسمٌ يقرؤه قارئُ الشاشة"; }
    if (ts.isThrowStatement(at) || (ts.isNewExpression(at) && /Error/.test(at.expression.getText()))) return "خطأ";
    if (ts.isCallExpression(at)) {
      const callee = at.expression.getText();
      if (/setError|setProblem|fail|capture|reject|invalid|setWarn/i.test(callee)) return "خطأ";
      if (/confirm/i.test(callee)) return "تأكيد";
      if (/setNote|setDone|setNotice|success|toast|notify|flash|announce|setSaved|setSent/i.test(callee)) return "تنبيهٌ أو نجاح";
    }
    if (ts.isJsxElement(at) || ts.isJsxSelfClosingElement(at)) {
      const tag = (ts.isJsxElement(at) ? at.openingElement : at).tagName.getText();
      if (/Error|Problem|Warn/.test(tag)) return "خطأ";
      if (/Empty|Blank|Nothing/.test(tag)) return "حالةٌ فارغة";
      if (/Success|Toast|Banner|Notice|Snack/.test(tag)) return "تنبيهٌ أو نجاح";
      if (/Confirm/.test(tag)) return "تأكيد";
    }
    if (ts.isPropertyAssignment(at) && /^(error|problem|invalid|warning)/i.test(at.name.getText())) return "خطأ";
    if (ts.isPropertyAssignment(at) && /^(empty|none|nothing)/i.test(at.name.getText())) return "حالةٌ فارغة";
  }
  if (ERR.test(text)) return "خطأ";
  if (/^هل |متأكّ?د|لا يُتراجع|لا يمكن التراجع/.test(text)) return "تأكيد";
  if (/^لا .{2,40}(بعد|حتى الآن)|^لا (يوجد|توجد|شيء)|^ليس لديك|فارغ/.test(text)) return "حالةٌ فارغة";
  if (/^(تمّ|تم |أُرسل|حُفظ|نُسخ|أُضيف|أُلغي|سُجّل|وصل|شكراً)/.test(text)) return "تنبيهٌ أو نجاح";
  return "نصٌّ على الشاشة";
}
function textsOf(source, rel) {
  const rows = [];
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) return;
    const text = ts.isJsxText(node) ? node.text : literal(node);
    if (text !== null && AR.test(text)) rows.push({ text: squash(text), kind: textKind(node, squash(text), rel), file: rel });
    if (ts.isTemplateExpression(node)) node.templateSpans.forEach((span) => visit(span.expression));
    else if (text === null) ts.forEachChild(node, visit);
  };
  visit(source);
  return rows;
}

// ─────────────────────────────────────────────────────────────── النداءات

const VERB = { get: "GET", post: "POST", put: "PUT", patch: "PATCH", del: "DELETE", blob: "GET" };
const cut = (path) => path.replace(/\?.*$/, "").replace(/\{\d+\}/g, "{}").replace(/\/$/, "") || "/";
function callsOf(source, rel, consts) {
  const rows = [];
  const paths = (node) => {
    if (!node) return [];
    if (ts.isConditionalExpression(node)) return [...paths(node.whenTrue), ...paths(node.whenFalse)];
    if (ts.isParenthesizedExpression(node)) return paths(node.expression);
    const text = literal(node);
    if (text !== null) return [text];
    if (ts.isIdentifier(node) && consts.has(node.text)) return [consts.get(node.text)];
    return [`‹${squash(node.getText()).slice(0, 40)}›`];
  };
  const method = (options, fallback) => options && ts.isObjectLiteralExpression(options) ? options.properties.map((p) => (ts.isPropertyAssignment(p) && p.name.getText() === "method" ? literal(p.initializer) : null)).find(Boolean) ?? fallback : fallback;
  const add = (verb, list, how) => list.forEach((path) => rows.push({ verb, path: path.startsWith("‹") ? path : cut(path), how, file: rel, dynamic: path.startsWith("‹") }));
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText().replace(/\s+/g, ""), [a, b] = node.arguments;
      const m = callee.match(/^api\.(get|post|put|patch|del|blob)$/);
      if (m) add(VERB[m[1]], paths(a), `api.${m[1]}`);
      else if (callee === "request" && !rel.endsWith("api/client.ts")) add(method(b, "GET"), paths(a), "request");
      // `upload` اسمٌ يحمله غيرُ عميل الرفع أيضاً (خاصيّةُ مكوّن) — فالنداءُ ما كان أوّلُه مساراً
      else if (callee === "upload" && a && (literal(a) !== null || rel.endsWith("api/endpoints.ts"))) add("PUT", paths(a), "رفعُ ملفّ");
      else if (callee === "sendForm" && !rel.endsWith("api/client.ts")) add(literal(a) ?? "POST|PUT", paths(b), "رفعُ نموذجٍ بملفّات");
      else if (callee === "fetch" && a) {
        const text = literal(a) ?? squash(a.getText());
        if (/API_URL/.test(a.getText()) && literal(a) !== null) add(method(b, "GET"), [text.replace(/^\{0\}/, "")], "fetch مباشر");
        else if (!/buildUrl|pub\(|^file$/.test(text)) rows.push({ verb: method(b, "GET"), path: `خارجيّ: ${uniq([...source.text.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]+)/g)].map((x) => x[1])).join("، ") || text.slice(0, 50)}`, how: "fetch إلى مزوّدٍ خارجيّ", file: rel, external: true });
      }
    } else if (rel.endsWith("api/client.ts") && ts.isStringLiteral(node) && node.text.startsWith("/guest/") && !(ts.isBinaryExpression(node.parent) && /==/.test(node.parent.operatorToken.getText()))) {
      rows.push({ verb: "POST", path: cut(node.text), how: "بابُ الضيف في عميل الرفع", file: rel });
    } else if (ts.isNewExpression(node) && node.expression.getText() === "WebSocket") {
      const path = source.text.match(/\$\{WS_URL\}(\/[a-z/_-]+)/)?.[1];
      rows.push({ verb: "WS", path: path ?? "‹عنوانٌ مبنيّ›", how: "مقبسٌ مباشر", file: rel, dynamic: !path });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return rows;
}
/** **ما يناديه الكودُ الأصليُّ بنفسه** — والتطبيقُ مغلقٌ أو في الخلفيّة. */
function javaCalls(app) {
  return walk(join(root, app, "android/app/src/main/java"), /\.java$/).flatMap((path) => {
    const text = read(path), rel = unix(relative(root, path));
    const rows = [...text.matchAll(/(?:BubbleNet\.(get|post|put|delete)|\b(call))\(\s*\w+,\s*"(\/[^"]*)"(?:\s*\+\s*[\w.()]+\s*\+\s*"([^"]*)")?/g)].map((m) => ({ verb: (m[1] ?? "post").toUpperCase(), path: cut(m[3] + (m[4] !== undefined ? `{}${m[4]}` : "")), how: "من Java", file: rel }));
    // عنوانٌ يسلّمه الويبُ للخدمة وهي ترسل (`OnlineService`): الفعلُ هنا والمسارُ في TypeScript
    if (/setRequestMethod\("POST"\)/.test(text) && rows.length === 0 && !/BubbleNet|OfferApi/.test(rel)) rows.push({ verb: "POST", path: "‹عنوانٌ يسلّمه التطبيق›", how: "من Java بعنوانٍ من TypeScript", file: rel, handed: true });
    return rows;
  });
}

// ─────────────────────────────────────────────────────────────── الشاشاتُ والألواح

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
function viewsOf(files, src, screens) {
  const routed = new Set(screens.flatMap((s) => s.files));
  return files.filter((p) => p.endsWith(".tsx")).flatMap((p) => {
    const rel = unix(relative(src, p));
    const parts = uniq([...read(p).matchAll(/export (?:default )?(?:function|const) ([A-Z]\w+)/g)].map((m) => m[1]).filter((n) => !/^[A-Z0-9_]+$/.test(n)));
    return parts.length === 0 || routed.has(rel.replace(/\.tsx$/, "")) ? [] : parts.map((name) => ({ id: `${rel}#${name}`, file: rel, name }));
  });
}

// ─────────────────────────────────────────────────────────────── الأصليّ

function nativeOf(app) {
  const base = join(root, app, "android/app/src");
  const strip = (text) => text.replace(/<!--[\s\S]*?-->/g, "");
  const all = [join(base, "main/AndroidManifest.xml"), ...readdirSync(base).filter((f) => f !== "main").map((f) => join(base, f, "AndroidManifest.xml")).filter(existsSync)].map((p) => strip(read(p))).join("\n");
  const components = [...all.matchAll(/<(activity|service|receiver|provider|activity-alias)\b((?:[^>"]|"[^"]*")*?\/>|(?:[^>"]|"[^"]*")*>[\s\S]*?<\/\1>)/g)]
    .filter((m) => !/tools:node="remove"/.test(m[2]))
    .map((m) => ({ kind: m[1], name: m[2].match(/android:name="([^"]+)"/)?.[1] ?? "?", actions: uniq([...m[2].matchAll(/<action android:name="([^"]+)"/g)].map((a) => a[1])) }));
  const links = [...all.matchAll(/<data\b([^>]*)\/>/g)].map((m) => { const g = (k) => m[1].match(new RegExp(`android:${k}="([^"]+)"`))?.[1]; return g("scheme") ? `${g("scheme")}://${g("host") ?? "*"}${g("pathPrefix") ?? g("path") ?? ""}` : null; }).filter(Boolean);
  const java = walk(base, /\.(java|kt)$/, /\/build\//).filter((p) => !/\/test\//.test(unix(p)));
  const plugins = java.flatMap((path) => {
    const text = read(path);
    const name = text.match(/@CapacitorPlugin\([\s\S]*?name\s*=\s*"([^"]+)"/)?.[1];
    return name ? [{ name, flavor: unix(relative(base, path)).split("/")[0], file: unix(relative(root, path)), methods: uniq([...text.matchAll(/@PluginMethod[\s\S]{0,120}?public void (\w+)\(/g)].map((m) => m[1])) }] : [];
  });
  const javaTexts = java.flatMap((p) => [...read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").matchAll(/"((?:[^"\\\n]|\\.)*[؀-ۿ](?:[^"\\\n]|\\.)*)"/g)].map((m) => ({ text: squash(m[1]), file: unix(relative(root, p)) })));
  const xmlTexts = walk(join(base, "main/res"), /^strings.*\.xml$/).flatMap((p) => [...read(p).matchAll(/<string name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g)].map((m) => ({ text: squash(m[2]), file: unix(relative(root, p)), name: m[1] })));
  return {
    permissions: uniq([...all.matchAll(/<uses-permission(?:-sdk-\d+)?\s+[^>]*android:name="([^"]+)"/g)].map((m) => m[1].replace("android.permission.", ""))),
    components, links: uniq(links), plugins, texts: [...javaTexts, ...xmlTexts],
    java: java.map((p) => ({ file: unix(relative(root, p)), lines: read(p).split("\n").length })),
    sounds: walk(join(base, "main/res/raw"), /\.(ogg|mp3|wav)$/).map((p) => unix(p).split("/").pop()),
    widgets: walk(join(base, "main/res/xml"), /^(tw_info_|widget_).*\.xml$/).map((p) => unix(p).split("/").pop().replace(".xml", "")),
    channels: uniq(java.flatMap((p) => [...read(p).matchAll(/"(taxo\.[a-z0-9_.]+)"/g)].map((m) => m[1]))),
    npm: Object.keys(JSON.parse(read(join(root, app, "package.json"))).dependencies).filter((d) => /capacitor|capgo/.test(d)),
  };
}

// ─────────────────────────────────────────────────────────────── الخلفيّةُ واللوحة

const backendFiles = walk(join(root, "backend/app"), /\.py$/, /__pycache__/).map((path) => ({ rel: unix(relative(join(root, "backend/app"), path)), text: read(path) }));
const enums = backendFiles.find((f) => f.rel === "models/enums.py").text;
const featureBlock = enums.slice(enums.indexOf("class FeatureKey"), enums.indexOf("\nclass ", enums.indexOf("class FeatureKey") + 10));
const FEATURES = [...featureBlock.matchAll(/^\s{4}([A-Z0-9_]+) = "([a-z0-9_]+)"/gm)].map((m) => ({ name: m[1], key: m[2] }));
const panelFlags = Object.fromEntries([...read(join(root, "admin-panel/src/screens/Settings.tsx")).matchAll(/^\s{2}(\w+): \{\s*title:\s*"((?:[^"\\]|\\.)*)",\s*hint:\s*"((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], { title: m[2], hint: m[3] }]));
const backendErrors = backendFiles.flatMap((file) => [...file.text.matchAll(/class (\w+)\([\w., ]*\):([\s\S]*?)(?=\nclass |\n(?:async )?def |\n[A-Z_]+ = |$)/g)].flatMap((m) => {
  const code = m[2].match(/^\s{4}code(?:: \w+)? = "([a-z0-9_]+)"/m)?.[1];
  return code ? [{ code, message: m[2].match(/^\s{4}(?:message|default_message)(?:: \w+)? = \(?\s*"([^"]+)"/m)?.[1] ?? null, file: file.rel }] : [];
})).sort((a, b) => a.code.localeCompare(b.code));
/** **كلُّ اسمِ حدثٍ يرسله الخادم** — من تعداداته («…Event») ومن كلِّ `"type": "…"` يكتبه. */
const backendEvents = new Set(backendFiles.filter((file) => file.rel.startsWith("ws/")).flatMap((file) => [
  ...[...file.text.matchAll(/^\s{4}[A-Z0-9_]+ = "([a-z_]+)"/gm)].map((m) => m[1]),
  ...[...file.text.matchAll(/"type":\s*"([a-z_]+)"/g)].map((m) => m[1]),
]).filter((name) => !["text", "body", "title", "type"].includes(name)));
const serverTexts = Object.entries(JSON.parse(read(join(root, "backend/app/i18n/fr.json")))).map(([ar, fr]) => ({ text: ar, fr }));

// ─────────────────────────────────────────────────────────────── التطبيق

function appOf(key, app) {
  const src = join(root, app, "src");
  const files = walk(src, /\.tsx?$/);
  const sources = files.map((path) => ({ rel: unix(relative(src, path)), source: parse(path) }));
  const whole = sources.map((s) => s.source.text).join("\n");
  const strip = whole.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
  const fr = JSON.parse(read(join(src, "i18n/fr.json")));
  const screens = screensOf(app);
  const consts = new Map(sources.flatMap((s) => [...s.source.text.matchAll(/const (\w+) = "(\/[^"]*)"/g)].map((m) => [m[1], m[2]])));
  const calls = [...sources.flatMap((s) => callsOf(s.source, s.rel, consts)), ...javaCalls(app)];
  const texts = new Map();
  for (const row of sources.flatMap((s) => textsOf(s.source, s.rel))) {
    const had = texts.get(row.text);
    if (had) had.files.add(row.file); else texts.set(row.text, { text: row.text, kind: row.kind, fr: Object.hasOwn(fr, row.text), files: new Set([row.file]) });
  }
  // **الأحداثُ التي يعاملها**: `case`، والمقارنةُ بالنوع، وجداولُ الأحداث ومجموعاتُها (`EVENT_TOAST` · `TERMINAL_EVENTS` · `EVENT_SOUND`)
  const handled = new Set();
  for (const s of sources) {
    const names = (node) => { if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) handled.add(node.text); else if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) handled.add(node.name.text); ts.forEachChild(node, names); };
    names(s.source);
    for (const m of s.source.text.matchAll(/case "([a-z_]+)":|\btype\s*(?:===|!==)\s*"([a-z_]+)"/g)) handled.add(m[1] ?? m[2]);
    for (const m of s.source.text.matchAll(/const \w*(?:EVENT|TOAST|SOUND|CUE|TERMINAL|NOTICE|PUSH)\w*(?::[^=]+)?=\s*(?:new Set(?:<[^>]*>)?\(\[|\{)([\s\S]*?)(?:\]\)|\n\};)/g)) for (const k of m[1].matchAll(/^\s{2}"?([a-z_]+)"?\s*:|"([a-z_]+)"/gm)) handled.add(k[1] ?? k[2]);
  }
  const reads = (flag) => sources.filter((s) => new RegExp(`(?<![a-z0-9_])${flag}(?![a-z0-9_])`).test(s.source.text)).map((s) => s.rel);
  return {
    key, app, screens,
    views: viewsOf(files, src, screens),
    actions: sources.filter((s) => s.rel.endsWith(".tsx")).flatMap((s) => actionsOf(s.source, s.rel)),
    texts: [...texts.values()].map((t) => ({ ...t, files: [...t.files].sort() })).sort((a, b) => a.text.localeCompare(b.text, "ar")),
    features: Object.fromEntries(FEATURES.map((f) => [f.key, reads(f.key)])),
    endpoints: uniq(calls.filter((c) => !c.external && !c.dynamic && !c.handed).map((c) => `${c.verb} ${c.path}`)),
    externalCalls: uniq(calls.filter((c) => c.external).map((c) => `${c.path} (${c.file})`)),
    dynamicCalls: uniq(calls.filter((c) => c.dynamic || c.handed).map((c) => `${c.verb} ${c.path} (${c.file})`)),
    callHow: Object.fromEntries(uniq(calls.map((c) => c.how)).map((how) => [how, calls.filter((c) => c.how === how).length])),
    handledCodes: uniq(backendErrors.map((c) => c.code).filter((c) => strip.includes(`"${c}"`))),
    events: uniq([...handled].filter((e) => backendEvents.has(e))),
    storage: uniq([...strip.matchAll(/["'`](taxo\.[a-z0-9_.-]+)/g)].map((m) => m[1])),
    native: nativeOf(app),
    size: { files: files.length, lines: whole.split("\n").length, css: walk(src, /\.css$/).reduce((n, p) => n + read(p).split("\n").length, 0) },
  };
}

function build() {
  const apps = Object.fromEntries(Object.entries(APPS).map(([key, app]) => [key, appOf(key, app)]));
  const flags = FEATURES.map((f) => {
    const backend = backendFiles.filter((file) => file.rel !== "models/enums.py" && new RegExp(`FeatureKey\\.${f.name}\\b|"${f.key}"`).test(file.text)).map((file) => file.rel);
    const rider = apps.rider.features[f.key], captain = apps.captain.features[f.key];
    const label = panelFlags[f.key] ?? { title: f.key, hint: "" };
    const effect = NOTES[`flag:${f.key}`] ?? (rider.length || captain.length ? `يقرؤه التطبيق: ${[rider.length && `الراكب (${rider.slice(0, 3).join("، ")}${rider.length > 3 ? "…" : ""})`, captain.length && `الكابتن (${captain.slice(0, 3).join("، ")}${captain.length > 3 ? "…" : ""})`].filter(Boolean).join(" · ")}` : null);
    return { key: f.key, title: label.title, hint: label.hint, rider: rider.length, captain: captain.length, backend, effect };
  });
  return { version: 2, flags, backendErrors, serverTexts, backendEvents: [...backendEvents].sort(), apps };
}

/** كلُّ بندٍ يُسلَّم، بمعرّفٍ لا يتغيّر بتحرّك السطر. */
export function items(inv) {
  const rows = [];
  const add = (app, group, id, text = id) => rows.push({ key: `${app}|${group}|${id}`, app, group, text });
  if (inv.version !== 2) return legacy(inv);
  for (const [key, a] of Object.entries(inv.apps)) {
    for (const s of a.screens) add(key, "شاشة", s.id, `${s.id} — ${s.components.join("، ") || s.guards.join("، ")}`);
    for (const v of a.views) add(key, "لوح أو مكوّن", v.id, `${v.name} — ${v.file}`);
    for (const x of a.actions) add(key, x.kind, x.id, describe(x));
    for (const t of a.texts) add(key, "نصّ", t.text, `[${t.kind}] ${t.text}${t.fr ? "" : " — بلا فرنسيّة"}`);
    for (const t of a.native.texts) add(key, "نصٌّ أصليّ", t.text, `${t.text} — ${t.file.split("/").pop()}`);
    for (const f of inv.flags) add(key, "مفتاح إدارة", f.key, `${f.key} «${f.title}» — ${f.effect ?? "؟"}`);
    for (const c of a.handledCodes) add(key, "كود خطأ يعامله باسمه", c);
    for (const p of a.native.permissions) add(key, "إذن", p);
    for (const c of a.native.components) add(key, "مكوّن أصليّ", `${c.kind} ${c.name}`);
    for (const p of a.native.plugins) for (const m of p.methods) add(key, "وظيفة أصليّة", `${p.name}.${m}`);
    for (const w of a.native.widgets) add(key, "ودجة", w);
    for (const l of a.native.links) add(key, "رابط عميق", l);
    for (const c of a.native.channels) add(key, "قناة إشعار", c);
    for (const s of a.native.sounds) add(key, "صوت", s);
    for (const e of a.endpoints) add(key, "باب خادم", e);
    for (const e of a.externalCalls) add(key, "نداءٌ خارجيّ", e);
    for (const e of a.dynamicCalls) add(key, "نداءٌ بعنوانٍ مبنيّ", e);
    for (const e of a.events) add(key, "حدث مباشر", e);
    for (const s of a.storage) add(key, "حفظ على الجهاز", s);
  }
  for (const t of inv.serverTexts) add("server", "نصٌّ من الخادم", t.text, `${t.text} ⇐ ${t.fr}`);
  for (const e of inv.backendErrors) add("server", "كود خطأ", e.code, `${e.code} — ${e.message ?? "نصُّه يُبنى عند الرفع"}`);
  const seen = new Set();
  return rows.filter((r) => !seen.has(r.key) && seen.add(r.key));
}
/** الجردُ الأوّل (٢٣/١٢، ٣٢٦٦ بنداً) — يُعدّ وحدَه ليُقال «قبل وبعد». */
function legacy(inv) {
  const n = Object.values(inv.apps).reduce((sum, a) => sum + a.screens.length + (a.views?.length ?? 0) + a.actions.length + a.features.length + a.errorTexts.length + a.handledCodes.length + a.endpoints.length + a.socketEvents.length + a.storage.length
    + a.native.permissions.length + a.native.components.length + a.native.plugins.reduce((m, p) => m + p.methods.length, 0) + a.native.widgets.length + a.native.links.length + a.native.channels.length + a.native.sounds.length, 0);
  return Array.from({ length: n }, (_, i) => ({ key: `v1|${i}`, app: "v1", group: "v1", text: "" }));
}

const count = (list, group, app) => list.filter((r) => r.group === group && r.app === app).length;

function markdown(inv) {
  const list = items(inv);
  const groups = uniq(list.map((r) => r.group));
  const lines = ["# جردُ التطبيقين الحاليّين — مرجعُ تسليم نسخة React Native", "",
    "> **يُولَّد من الشيفرة بـ`node tools/rn-inventory.mjs` ولا يُحرَّر بيد.** الفروقُ بـ`--diff` قبل كلِّ تسليم، وجدولُ المقارنة بـ`--table`، وإثباتُ الاكتمال في `VERIFY.md`.", "",
    "## العدد", "", "| البند | الراكب | الكابتن | الخادم |", "|---|---|---|---|", ...groups.map((g) => `| ${g} | ${count(list, g, "rider") || "—"} | ${count(list, g, "captain") || "—"} | ${count(list, g, "server") || "—"} |`),
    `| **المجموع ${list.length}** | **${list.filter((r) => r.app === "rider").length}** | **${list.filter((r) => r.app === "captain").length}** | **${list.filter((r) => r.app === "server").length}** |`, "",
    `## مفاتيحُ الإدارة كلُّها (${inv.flags.length}) وأثرُ كلٍّ منها`, "", "| المفتاح | اسمُه في اللوحة | الراكب | الكابتن | الأثر |", "|---|---|---|---|---|",
    ...inv.flags.map((f) => `| \`${f.key}\` | ${f.title} | ${f.rider ? "يقرؤه" : "—"} | ${f.captain ? "يقرؤه" : "—"} | ${(f.effect ?? "**؟ بلا وصف**").replaceAll("|", "/")} |`), ""];
  for (const [key, a] of Object.entries(inv.apps)) {
    lines.push(`## تطبيق ${NAMES[key]} (\`${a.app}\`)`, "", `الشيفرة: ${a.size.files} ملفّاً، ${a.size.lines} سطراً، وCSS ${a.size.css} سطراً، والأصليّ ${a.native.java.length} ملفّاً و${a.native.java.reduce((n, j) => n + j.lines, 0)} سطراً.`, "");
    lines.push("### الشاشات", "", "| المسار | المكوّن | الملفّ |", "|---|---|---|", ...a.screens.map((s) => `| \`${s.id}\` | ${s.components.join("، ") || "—"} | ${s.files.map((f) => `\`${f}\``).join(" ") || "—"} |`), "");
    lines.push(`### ألواحٌ ونوافذُ وبوّاباتٌ وبطاقاتٌ ليست مساراً (${a.views.length})`, "", ...uniq(a.views.map((v) => v.file)).map((f) => `- \`${f}\`: ${a.views.filter((v) => v.file === f).map((v) => v.name).join("، ")}`), "");
    lines.push("### المزايا الأصليّة", "", "**الأذونات**: " + a.native.permissions.join(" · "), "", "**الروابطُ العميقة**: " + a.native.links.map((l) => `\`${l}\``).join(" · "), "", "**الودجات**: " + a.native.widgets.join(" · "), "",
      "**قنواتُ الإشعار**: " + a.native.channels.join(" · "), "",
      "| المكوّن | النوع | ما يسمعه |", "|---|---|---|", ...a.native.components.map((c) => `| ${c.name} | ${c.kind} | ${c.actions.map((x) => x.split(".").pop()).join("، ") || "—"} |`), "",
      "| الإضافة | النكهة | الوظائف |", "|---|---|---|", ...a.native.plugins.map((p) => `| ${p.name} | ${p.flavor} | ${p.methods.join("، ")} |`), "", "**إضافاتٌ جاهزة**: " + a.native.npm.join(" · "), "");
    lines.push(`### الأزرارُ والخاناتُ والمفاتيحُ والروابط (${a.actions.length})`, "");
    let file = "";
    for (const x of a.actions) {
      const at = x.id.split("#")[0];
      if (at !== file) { file = at; lines.push("", `**${file}**`, ""); }
      lines.push(`- ${x.kind}: ${describe(x)}`);
    }
    lines.push("", `### أبوابُ الخادم (${a.endpoints.length})`, "", `طرقُ النداء: ${Object.entries(a.callHow).map(([how, n]) => `${how} ${n}`).join(" · ")}`, "", ...a.endpoints.map((e) => `- \`${e}\``), "",
      "**نداءاتٌ خارج خادمنا**:", "", ...a.externalCalls.map((e) => `- ${e}`), "", "**نداءاتٌ بعنوانٍ يُبنى وقتَ التشغيل** (تُراجَع باليد):", "", ...a.dynamicCalls.map((e) => `- ${e}`), "",
      `**الأحداثُ المباشرة التي يعاملها (${a.events.length})**: ${a.events.map((e) => `\`${e}\``).join(" · ")}`, "", `**أكوادُ خطأٍ يعاملها باسمها**: ${a.handledCodes.map((c) => `\`${c}\``).join(" · ")}`, "",
      `**ما يُحفظ على الجهاز**: ${a.storage.map((s) => `\`${s}\``).join(" · ")}`, "");
    lines.push(`### كلُّ نصٍّ يراه المستخدم (${a.texts.length}) — بالعربيّة، و«بلا فرنسيّة» لما لا ترجمةَ له`, "", "> التصنيفُ تقريبيٌّ من موضع النصّ في الشيفرة؛ والقائمةُ نفسُها كاملة.", "");
    for (const kind of uniq(a.texts.map((t) => t.kind))) {
      const of = a.texts.filter((t) => t.kind === kind);
      lines.push(`#### ${kind} (${of.length})`, "", ...of.map((t) => `- ${t.text}${t.fr ? "" : " — **بلا فرنسيّة**"}`), "");
    }
    lines.push(`### نصوصٌ يكتبها الكودُ الأصليّ (${a.native.texts.length}) — إشعاراتٌ وفقاعةٌ وودجات`, "", ...uniq(a.native.texts.map((t) => `- ${t.text} — \`${t.file.split("/").pop()}\``)), "");
  }
  lines.push(`## نصوصٌ يرسلها الخادمُ جاهزةً (${inv.serverTexts.length}) — أخطاءٌ وإشعاراتٌ ورسائل، بالعربيّة والفرنسيّة`, "", "| العربيّة | الفرنسيّة |", "|---|---|", ...inv.serverTexts.map((t) => `| ${t.text.replaceAll("|", "/").replaceAll("\n", " ")} | ${String(t.fr).replaceAll("|", "/").replaceAll("\n", " ")} |`), "",
    `## أكوادُ أخطاء الخلفيّة (${inv.backendErrors.length})`, "", "| الكود | النصُّ الأصليّ |", "|---|---|", ...inv.backendErrors.map((e) => `| \`${e.code}\` | ${e.message ?? "—"} |`), "");
  return lines.join("\n");
}

const mode = process.argv[2] ?? "";
const fresh = build();
if (mode === "--diff") {
  const before = new Map(items(JSON.parse(read(join(out, "inventory.json")))).map((r) => [r.key, r]));
  const now = new Map(items(fresh).map((r) => [r.key, r]));
  const added = [...now.keys()].filter((k) => !before.has(k)), gone = [...before.keys()].filter((k) => !now.has(k));
  console.log(`الجردُ المحفوظ ${before.size} بنداً · والآن ${now.size} · جديدٌ ${added.length} · زال ${gone.length}`);
  for (const k of added.slice(0, 200)) console.log("  + " + k);
  for (const k of gone.slice(0, 200)) console.log("  - " + k);
  process.exit(added.length + gone.length ? 1 : 0);
} else if (mode === "--table") {
  const status = existsSync(join(out, "status.json")) ? JSON.parse(read(join(out, "status.json"))) : {};
  const list = items(fresh);
  const done = list.filter((r) => status[r.key]?.checked);
  const rows = list.map((r) => { const s = status[r.key]; return `| ${NAMES[r.app]} | ${r.group} | ${r.text.replaceAll("|", "/").replaceAll("\n", " ")} | ${s?.checked ? "✓" : "✗"} | ${s?.checked ? s.checked : s?.why ?? "لم يُبنَ بعد"} |`; });
  writeFileSync(join(out, "COMPARISON.md"), [`# جدولُ المقارنة قبل الدمج — ${done.length} من ${list.length} مفحوص`, "", "> يُولَّد بـ`node tools/rn-inventory.mjs --table`. ✓ لما فُحص على هاتفٍ حقيقيٍّ وحدَه، ولا دمجَ قبل موافقة المالك على كلِّ ✗ باسمه.", "", "| التطبيق | النوع | البند | الحال | الفحص أو السبب |", "|---|---|---|---|---|", ...rows, ""].join("\n"));
  console.log(`✓ ${done.length} من ${list.length} مفحوص — docs/rn/COMPARISON.md`);
} else {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "inventory.json"), JSON.stringify(fresh, null, 1) + "\n");
  writeFileSync(join(out, "INVENTORY.md"), markdown(fresh));
  const list = items(fresh);
  for (const g of uniq(list.map((r) => r.group))) console.log(`${g}: الراكب ${count(list, g, "rider")} · الكابتن ${count(list, g, "captain")} · الخادم ${count(list, g, "server")}`);
  console.log(`المجموع ${list.length}`);
  // **لا زرَّ بلا وصف، ولا مفتاحَ بلا أثرٍ مكتوب** — يُكتب في `rn-inventory.notes.json` ثمّ تُعاد
  const blind = Object.values(fresh.apps).flatMap((a) => a.actions.filter((x) => !x.label && !x.what).map((x) => `${a.key} ${x.noteKey}  (في ${x.in}${x.near ? `، قرب «${x.near}»` : ""})`));
  const mute = fresh.flags.filter((f) => !f.effect).map((f) => `flag:${f.key}  (${f.title} — الخلفيّة: ${f.backend.join("، ") || "لا أحد"})`);
  if (blind.length + mute.length) {
    console.log(`\n✗ ${blind.length} زرّاً بلا وصف، و${mute.length} مفتاحاً بلا أثرٍ مكتوب — تُكتب في tools/rn-inventory.notes.json:`);
    for (const line of [...uniq(blind), ...mute]) console.log("  " + line);
    process.exit(1);
  }
  console.log("✓ لكلِّ زرٍّ وصف، ولكلِّ مفتاحٍ أثر");
}
