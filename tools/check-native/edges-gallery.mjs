#!/usr/bin/env node
/**
 * **معرضُ فحص الحوافّ** — صفحةٌ لكلِّ تطبيقٍ من خرج `edges-run.mjs`: كلُّ صفحةٍ سطرٌ، أمامها «فُحصت ✓» أو ملاحظاتُها، ولقطاتُها
 * (أعلى · منتصف · آخر × ٣٦٠ و٤١٢ × فاتح وداكن) ثمّ لقطةُ آخرها في كلِّ حالةٍ من المصفوفة.
 *
 *   node tools/check-native/edges-gallery.mjs <مجلّدُ الخرج> <customer-app|driver-app|admin-panel>...
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const [outDir, ...apps] = process.argv.slice(2);
const NAMES = { "customer-app": "تطبيقُ الراكب", "driver-app": "تطبيقُ الكابتن", "admin-panel": "لوحةُ المشرف" };
const slug = (path) => (path === "/" ? "home" : path.replace(/^\//, "").replace(/[^A-Za-z0-9]+/g, "-"));
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const WHERE = { top: "أعلى", mid: "منتصف", end: "آخر" };

for (const app of apps) {
  const data = JSON.parse(readFileSync(join(outDir, `${app}.json`), "utf8"));
  const caseIds = Object.keys(data.cases);
  const shotCases = caseIds.filter((id) => /^\d+-(light|dark)$/.test(id));
  const matrixCases = caseIds.filter((id) => !shotCases.includes(id));
  let ok = 0;
  const rows = data.routes.map((path) => {
    const byCase = data.results[path] ?? {};
    const notes = [];
    for (const [caseId, byWhere] of Object.entries(byCase)) {
      for (const [where, findings] of Object.entries(byWhere)) {
        for (const finding of findings) notes.push(`${data.cases[caseId]?.label ?? caseId} · ${WHERE[where] ?? where}: ${finding}`);
      }
    }
    const checked = caseIds.every((id) => byCase[id]);
    const pass = checked && notes.length === 0;
    if (pass) ok += 1;
    const redirect = data.redirects?.[path] ? `<div class="redir">تحوّل في وضع العرض إلى <b dir="ltr">${esc(data.redirects[path])}</b> — فُحصت التي فُتحت</div>` : "";
    const cell = (id, where) => {
      const file = `${app}/${slug(path)}/${id}-${where}.jpg`;
      return existsSync(join(outDir, file)) ? `<a href="${file}"><img loading="lazy" src="${file}" alt=""></a>` : `<span class="none">—</span>`;
    };
    const shots = shotCases
      .map((id) => `<div class="case"><div class="cap">${esc(data.cases[id].label)}</div><div class="three">${["top", "mid", "end"].map((w) => cell(id, w)).join("")}</div></div>`)
      .join("");
    const matrix = matrixCases
      .map((id) => `<div class="case small"><div class="cap">${esc(data.cases[id].label)} · ${data.cases[id].theme === "dark" ? "داكن" : "فاتح"}</div>${cell(id, "end")}</div>`)
      .join("");
    return `<section class="${pass ? "pass" : "fail"}"><h2><span dir="ltr">${esc(path)}</span> <em>${pass ? "فُحصت ✓" : checked ? "ملاحظات ✗" : "لم تكتمل ✗"}</em></h2>${redirect}
${notes.length ? `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}<div class="shots">${shots}</div><details><summary>بقيّةُ الحالات (${matrixCases.length})</summary><div class="shots">${matrix}</div></details></section>`;
  });
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${NAMES[app]} — فحصُ الحوافّ</title><style>
body{margin:0;padding:24px;background:#f4f1ea;color:#14161a;font:14px/1.6 system-ui,sans-serif}
h1{margin:0 0 4px;font-size:22px}.sum{margin:0 0 18px;color:#5c5a55}
section{margin:0 0 18px;padding:14px;border-radius:16px;background:#fff;border:1.5px solid #e2ded4}
section.fail{border-color:#d93025}h2{margin:0 0 8px;font-size:16px}h2 em{font-style:normal;font-size:13px;color:#1e7d32;margin-inline-start:8px}
section.fail h2 em{color:#d93025}ul{margin:0 0 8px;color:#d93025;font-size:12.5px}.redir{font-size:12.5px;color:#5c5a55;margin-bottom:6px}
.shots{display:flex;flex-wrap:wrap;gap:12px}.case .cap{font-size:11.5px;color:#5c5a55;margin-bottom:4px}.three{display:flex;gap:4px}
img{width:120px;border-radius:8px;border:1px solid #e2ded4;display:block}.small img{width:96px}.none{display:inline-block;width:120px;text-align:center;color:#aaa}
details{margin-top:10px}summary{cursor:pointer;font-size:12.5px;color:#5c5a55}
</style></head><body><h1>${NAMES[app]} — فحصُ الحوافّ أثناء التمرير</h1>
<p class="sum">${data.routes.length} صفحة · ${caseIds.length} حالة (${shotCases.length} بلقطاتٍ ثلاث و${matrixCases.length} بلقطة الآخر) · فُحصت بلا ملاحظة: <b>${ok}/${data.routes.length}</b>
${data.demoBadgeHidden ? " · شارةُ «وضع تجريبي» مخفيّةٌ في اللقطات (لا تكون في الإنتاج)" : ""} · حواشٍ محاكاة: ثقبُ كاميرا ٣٢ وأزرارٌ ثلاثة ٤٨ إلا ما سُمّي</p>
${rows.join("\n")}</body></html>`;
  writeFileSync(join(outDir, `${app}.html`), html);
  console.log(`${app}: ${ok}/${data.routes.length} بلا ملاحظة ⇐ ${join(outDir, `${app}.html`)}`);
}
