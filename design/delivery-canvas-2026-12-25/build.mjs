// يبني ملفّات لوحة Claude Design من مقاطع الشاشات: لكلِّ شاشةٍ ملفٌّ فاتحٌ وملفٌّ داكن، وفهرسُ اللوحة.
// التشغيل:  node build.mjs <مجلّد الإخراج>      (المصدر: src/ds.css · src/icons.json · src/screens.json · src/s/*.html · src/blobs.json)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "src");
const out = join(process.argv[2] ?? join(here, "out"), "project");
mkdirSync(out, { recursive: true });

const icons = JSON.parse(readFileSync(join(src, "icons.json"), "utf8"));
const blobs = JSON.parse(readFileSync(join(src, "blobs.json"), "utf8"));
const spec = JSON.parse(readFileSync(join(src, "screens.json"), "utf8"));
let css = readFileSync(join(src, "ds.css"), "utf8");
for (const [k, v] of Object.entries(blobs)) css = css.replaceAll(`%%${k}%%`, v);

const SIZE = { ph: [390, 844], pos: [1280, 800], cover: [1280, 640] };
const missing = new Set();

function icon(_, name, size) {
  const body = icons[name];
  if (!body) { missing.add(name); return ""; }
  const st = size ? ` style="width:${size}px;height:${size}px"` : "";
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"${st}>${body}</svg>`;
}

function page(title, kind, theme, inner) {
  const [w, h] = SIZE[kind];
  const cls = kind === "cover" ? "pos" : kind;
  const size = kind === "cover" ? ` style="height:${h}px"` : "";
  return `<!doctype html>
<html lang="ar">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">
<style>
${css}</style>
</helmet>
<div class="tm ${cls} ${theme}"${size}>
${inner.trim()}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;
}

const boards = {};
const order = [];
const notes = {};
let built = 0;

for (const pg of spec.pages) {
  let y = 0;
  for (const [gi, grp] of pg.groups.entries()) {
    const kind = grp.kind ?? "ph";
    const [w, h] = SIZE[kind];
    const perRow = kind === "ph" ? 4 : 1;
    const pairW = grp.single ? w : w * 2 + 40;
    if (!grp.single) {
      notes[`${pg.id}-g${gi}`] = { x: 0, y, text: grp.name, kind: "title1", maxW: 3600, page: pg.id };
      y += 300;
    }
    grp.screens.forEach((s, i) => {
      const file = join(src, "s", `${s.f}.html`);
      if (!existsSync(file)) return;
      const inner = readFileSync(file, "utf8").replace(/\[\[([a-z]+)(?: (\d+))?\]\]/g, icon);
      const col = i % perRow, row = Math.floor(i / perRow);
      const x = col * (pairW + 120), yy = y + row * (h + 160);
      const themes = grp.single ? [["", "light", "", 0]] : [["", "light", " — نهاري", 0], ["-Dark", "dark", " — ليلي", w + 40]];
      for (const [suffix, theme, label, dx] of themes) {
        const name = `${s.f}${suffix}.dc.html`;
        writeFileSync(join(out, name), page(`${s.t}${label}`, kind, theme, inner));
        boards[name] = { x: x + dx, y: yy, w, h, title: `${s.t}${label}`, page: pg.id };
        order.push(name);
        built++;
      }
    });
    y += Math.ceil(grp.screens.length / perRow) * (h + 160) + 200;
  }
}

// أوراقُ فحصٍ محلّيّة (بلا مشغِّل اللوحة): كلُّ أربع شاشاتٍ في ورقة، الفاتحُ فوق والداكنُ تحت — تُصوَّر بمتصفّحٍ بلا واجهة.
const prev = join(process.argv[2] ?? join(here, "out"), "preview");
mkdirSync(prev, { recursive: true });
const local = process.argv[3] ?? "";
let pcss = css;
if (local) pcss = pcss.replaceAll(blobs.MAPL, `${local}/map-light-home.webp`).replaceAll(blobs.MAPD, `${local}/map-dark-home.webp`);
const sheets = [];
for (const pg of spec.pages) for (const grp of pg.groups) {
  const kind = grp.kind ?? "ph";
  const per = kind === "ph" ? 4 : 1;
  const have = grp.screens.filter((s) => existsSync(join(src, "s", `${s.f}.html`)));
  for (let i = 0; i < have.length; i += per) {
    const part = have.slice(i, i + per);
    const cls = kind === "cover" ? "pos" : kind;
    const row = (theme) => `<div class="sheetrow">${part.map((s) => `<div class="tm ${cls} ${theme}"${kind === "cover" ? ' style="height:640px"' : ""}>${readFileSync(join(src, "s", `${s.f}.html`), "utf8").replace(/\[\[([a-z]+)(?: (\d+))?\]\]/g, icon)}</div>`).join("")}</div>`;
    const name = `${part[0].f}.html`;
    const [w, h] = SIZE[kind];
    writeFileSync(join(prev, name), `<!doctype html><html lang="ar"><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap"><style>${pcss}
html,body{background:#777}.sheetrow{display:flex;gap:16px;padding:8px 8px 0;direction:ltr}.sheetrow>.tm{flex:none}</style></head><body>${row("light")}${grp.single ? "" : row("dark")}</body></html>`);
    sheets.push(`${name} ${part.length * (w + 16) + 16} ${(grp.single ? 1 : 2) * (h + 8) + 8}`);
  }
}
writeFileSync(join(prev, "sheets.txt"), sheets.join("\n") + "\n");

// «Main» هو المدخل: يُرتَّب أوّلاً
order.sort((a, b) => (a === "Main.dc.html" ? -1 : b === "Main.dc.html" ? 1 : 0));

writeFileSync(join(out, "canvas.json"), JSON.stringify({
  v: 3,
  createdOnFiles: { v: 1, at: spec.createdAt },
  title: spec.title,
  launch: { view: "canvas", page: spec.pages[0].id },
  pages: spec.pages.map((p) => ({ id: p.id, name: p.name })),
  boards, order, notes, designSystems: [],
}, null, 1));

console.log(`built ${built} artboards → ${out}`);
if (missing.size) { console.error("أيقوناتٌ غيرُ معرَّفة:", [...missing].join(" ")); process.exit(1); }
