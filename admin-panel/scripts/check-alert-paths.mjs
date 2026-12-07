// **`check:alert-paths` — كلُّ إشعارٍ يفتح صفحةً قائمة، ونسختا المسار لا تفترقان** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٢).
//
// **ما يقيسه** على كلِّ نوعٍ في فهرس الخلفية (`backend/app/services/admin_alerts.py → AlertKind(...)`) بكلِّ نوعِ سجلٍّ تكتبه الخلفية،
// بمعرّفٍ وبلا معرّف (الصفُّ المجموع):
//   ١. **`src/lib/alert-paths.ts` و`public/alerts-sw.js` يُعطيان المسارَ نفسَه** — العاملُ لا يستورد من الحزمة فنسختُه ثانية،
//      **ونسخةٌ تُعدَّل وأختُها لا** هي الشكلُ الثامن بعينه («بابان ينشران الشيءَ نفسَه ويفترقان»).
//   ٢. **كلُّ مسارٍ صفحةٌ لها `Route` في `App.tsx`** — مسارٌ بلا صفحةٍ يقع على `*` فيفتح «نظرة عامة» بصمت.
//   ٣. **كلُّ نوعِ سجلٍّ تكتبه الخلفيةُ له صفحة** — نوعٌ جديدٌ بلا صفحةٍ كان سيسقط إلى قائمة الإشعارات.
//   ٤. **ولا نوعَ يقع على قائمة الإشعارات** إلا ما في `NO_PAGE` بعلّته.
//
// **وما لا يقيسه — ويقوله**: أن الصفحةَ **تفتح السجلَّ نفسَه** (`open=`). ذلك سلوكُ الصفحة بعد أن تصل صفوفُها، ويُقاس في المتصفّح.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const panel = resolve(here, "..");
const backendFile = resolve(panel, "../backend/app/services/admin_alerts.py");

/** **أنواعٌ لا صفحةَ لها** — حدثُها هو الخبرُ نفسُه، فتفتح قائمةَ الإشعارات مرشَّحةً بها */
const NO_PAGE = {
  service_down: "مراقبةُ الوصول من الخارج — لا صفحةَ لها في اللوحة؛ السطرُ نفسُه يقول ما سقط ومتى",
  service_up: "عودةُ الوصول — كأختها",
};

const failures = [];
const fail = (line) => failures.push(line);

const between = (text, file) => {
  const a = text.indexOf("/* ═══ بدايةُ");
  const b = text.indexOf("/* ═══ نهايةُ");
  if (a < 0 || b < 0) throw new Error(`${file}: علامتا الجسم المنسوخ غائبتان`);
  return text.slice(a, b);
};

const tsSource = readFileSync(resolve(panel, "src/lib/alert-paths.ts"), "utf8");
const tsBody = ts.transpileModule(between(tsSource, "alert-paths.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
}).outputText.replace(/^export /gm, "").replace(/exports\.\w+ = \w+;?/g, "").replace(/Object\.defineProperty\(exports[^;]*;/g, "");
const swBody = between(readFileSync(resolve(panel, "public/alerts-sw.js"), "utf8"), "alerts-sw.js");

const load = (body) => new Function(`${body}\n;return { recordPath, ALERT_RECORD_PAGE };`)();
const fromTs = load(tsBody);
const fromSw = load(swBody);

// **الأنواعُ من فهرس الخلفية** — لا قائمةَ تُكتب هنا بيد
const backend = readFileSync(backendFile, "utf8");
const kinds = [...backend.matchAll(/AlertKind\(\s*"([a-z_]+)"/g)].map((m) => m[1]);
if (kinds.length < 20) fail(`فهرسُ الأنواع لم يُقرأ (${kinds.length}) — تغيّر شكلُ AlertKind في الخلفية؟`);
// **أنواعُ السجلّ**: حرفيُّ `record_type="…"` وفرعُه `if … else "…"`، وما يعيده `_person`
const recordTypes = new Set();
for (const m of backend.matchAll(/record_type="([a-z_]+)"(?:\s+if[^\n]*?\belse\s+"([a-z_]+)")?/g)) {
  recordTypes.add(m[1]);
  if (m[2]) recordTypes.add(m[2]);
}
const person = backend.slice(backend.indexOf("async def _person"), backend.indexOf("def _money"));
for (const m of person.matchAll(/"(rider|driver)"/g)) recordTypes.add(m[1]);
if (recordTypes.size < 5) fail(`أنواعُ السجلّ لم تُقرأ (${recordTypes.size})`);
for (const type of recordTypes) {
  if (!fromTs.ALERT_RECORD_PAGE[type]) fail(`نوعُ السجلّ «${type}» تكتبه الخلفيةُ ولا صفحةَ له في ALERT_RECORD_PAGE`);
}

// **صفحاتُ App.tsx**
const app = readFileSync(resolve(panel, "src/App.tsx"), "utf8");
const routes = [...app.matchAll(/path="(\/[^"]*)"/g)].map((m) => m[1]).filter((p) => p !== "*");
const routeRe = routes.map((p) => new RegExp(`^${p.replace(/:[a-zA-Z]+/g, "[^/]+")}$`));
const isPage = (path) => routeRe.some((re) => re.test(path.split("?")[0]));

let measured = 0;
for (const kind of kinds) {
  for (const type of [null, ...recordTypes]) {
    for (const id of [null, "0f8b4c1e-1d2a-4c3b-9e7f-5a6b7c8d9e0f"]) {
      const alert = { kind, record_type: type, record_id: id };
      const a = fromTs.recordPath(alert);
      const b = fromSw.recordPath(alert);
      measured += 1;
      if (a !== b) fail(`${kind} · ${type} · ${id ? "بمعرّف" : "بلا معرّف"}: اللوحة «${a}» والعامل «${b}»`);
      if (!isPage(a)) fail(`${kind} · ${type}: «${a}» لا صفحةَ له في App.tsx`);
    }
  }
  const grouped = fromTs.recordPath({ kind, record_type: null, record_id: null });
  if (grouped.startsWith("/alerts?") && !NO_PAGE[kind]) fail(`«${kind}» مجموعاً يقع على قائمة الإشعارات — أضِفه إلى ALERT_KIND_PAGE أو NO_PAGE بعلّته`);
}
for (const kind of Object.keys(NO_PAGE)) if (!kinds.includes(kind)) fail(`NO_PAGE يذكر «${kind}» ولا نوعَ بهذا الاسم في الخلفية`);

console.log(
  `check:alert-paths — ${kinds.length} نوعاً × ${recordTypes.size + 1} سجلّاً × ٢ = ${measured} مساراً، ` +
    `${routes.length} صفحةً في App.tsx. **ولا يقيس أن الصفحةَ تفتح السجلَّ نفسَه** — ذلك في المتصفّح.`,
);
if (failures.length) {
  for (const line of failures) console.error(`  ✗ ${line}`);
  process.exit(1);
}
console.log("  ✓ النسختان متطابقتان، وكلُّ مسارٍ صفحةٌ قائمة");
