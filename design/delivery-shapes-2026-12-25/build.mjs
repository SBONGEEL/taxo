// يبني الأشكالَ الثلاثة: ملفّات لوحة Claude Design + أوراقَ فحصٍ محلّيّة.
// التشغيل: node build.mjs <مجلّد الإخراج>   (المصدر src/: base.css · <ش>.css · <ش>-<شاشة>.html · <ش>-home.js · Main.html · blobs.json)
// القطعُ (webp) تُقرأ من <الإخراج>/a محلّيّاً، وفي اللوحة من عناوين blobs.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), src = join(here, "src");
const out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
// رقمٌ معه وحدةٌ عربيّة («25 د») يُكتب من اليمين: الرقمُ ثمّ وحدتُه
const units = (s) => s.replace(/class="n"([^>]*)>([^<]*[؀-ۿ][^<]*)</g, 'class="n u"$1>$2<');
const rd = (f) => { const t = readFileSync(join(src, f), "utf8"); return f.endsWith(".html") ? units(t) : t; };
const blobs = existsSync(join(src, "blobs.json")) ? JSON.parse(rd("blobs.json")) : {};
const missing = new Set();
const remote = (s) => s.replace(/a\/([\w-]+)\.webp/g, (m, n) => blobs[n] ?? (missing.add(n), m));
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
const SHAPES = [["1", "الشارع"], ["2", "المائدة"], ["3", "المدينة"]];
const SCR = [["home", "رئيسيّة الزبون"], ["store", "صفحة المتجر"], ["cart", "السلّة"], ["track", "التتبّع"], ["orders", "طلبات المتجر"], ["offer", "عرض الطلب للكابتن"], ["pos", "لوحة الكاشير"]];
const base = rd("base.css");
const dc = (title, w, h, css, cls, inner, js = "") => `<!doctype html>
<html lang="ar">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
${FONT}
<style>
${remote(css)}</style>
</helmet>
<div class="${cls}">
${remote(inner).trim()}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
${js ? `componentDidMount() { var mount = ${js.trim()}; var tries = 0; (function go() { var r = document.querySelector('${cls.startsWith("m0") ? ".m0" : ".v.live"}'); if (r) mount(r); else if (tries++ < 40) setTimeout(go, 100); })(); }\n` : ""}renderVals() { return {}; }
}
</script>
</body>
</html>
`;
const local = (css, body, js = "") => `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FONT}<style>${css}</style></head><body>${body}${js}</body></html>`;
const boards = {}, order = [], sheets = [];
const put = (name, html, b) => { writeFileSync(join(proj, name), html); boards[name] = b; order.push(name); };
// صفحةُ البداية للهاتف: ثلاثةُ ألسنة، وثماني شاشاتٍ لكلِّ شكل، والرئيسيّتان تعملان
{
  let pages = "", css = base;
  SHAPES.forEach(([s], i) => {
    css += rd(s + ".css");
    const home = rd(s + "-home.html");
    pages += `<div class="pg hm" data-i="${i}-0"><div class="v v${s} day live">${home}</div></div><div class="pg hm" data-i="${i}-1"><div class="v v${s} night live">${home}</div></div>`;
    SCR.slice(1).forEach(([k], j) => { pages += `<div class="pg" data-i="${i}-${j + 2}"><div class="v v${s} day ${k === "pos" ? "pos" : "ph"}">${rd(s + "-" + k + ".html")}</div></div>`; });
  });
  css += rd("main.css");
  const inner = `<div class="tabs">${SHAPES.map(([, n]) => "<button>" + n + "</button>").join("")}</div><div class="stage">${pages}</div><div class="step"><button class="pv">السابقة</button><div class="lab"></div><button class="nx">التالية</button></div>`;
  const js = rd("main.js").replace("/*MOUNTS*/", SHAPES.map(([s]) => rd(s + "-home.js").trim()).join(","));
  put("Main.dc.html", dc("ابدأ من هنا", 390, 844, css, "m0", inner, js), { page: "p0", x: 0, y: 0, w: 390, h: 844, title: "ابدأ من هنا، الأشكال الثلاثة", is_interactive: true, radius: 36, expand: "fill" });
  writeFileSync(join(out, "main.html"), local(css, `<div class="m0">${inner}</div>`, `<script>(${js})(document.querySelector('.m0'))</script>`));
}
for (const [s, sn] of SHAPES) {
  if (!existsSync(join(src, `${s}.css`))) continue;
  const css = base + rd(`${s}.css`), page = "p" + s;
  let x = 0, day = "", night = "";
  const js = existsSync(join(src, `${s}-home.js`)) ? rd(`${s}-home.js`) : "";
  for (const [k, kn] of SCR) {
    const f = `${s}-${k}.html`;
    if (!existsSync(join(src, f))) continue;
    const inner = rd(f), pos = k === "pos", w = pos ? 1280 : 390, h = pos ? 800 : 844;
    const T = (l) => `الشكل ${s} (${sn}) — ${kn}${l}`;
    if (k === "home") {
      for (const [t, l, sfx] of [["day", " نهاري، جرّبها", ""], ["night", " ليلي، جرّبها", "-Night"]]) {
        put(`S${s}-home${sfx}.dc.html`, dc(T(l), w, h, css, `v v${s} ${t} live`, inner, js), { page, x, y: 0, w, h, title: T(l), is_interactive: true, radius: 36, expand: "fill" });
        x += w + 60;
        writeFileSync(join(out, `S${s}-home${sfx}.html`), local(css, `<div class="v v${s} ${t} live">${inner}</div>`, `<script>${js};mount(document.querySelector('.v'))</script>`));
      }
      day += `<div class="v v${s} day ph">${inner}</div><div class="v v${s} night ph">${inner}</div>`;
    } else {
      put(`S${s}-${k}.dc.html`, dc(T(""), w, h, css, `v v${s} day ${pos ? "pos" : "ph"}`, inner), pos ? { page, x: 0, y: 940, w, h, title: T("") } : { page, x, y: 0, w, h, title: T(""), radius: 36 });
      if (!pos) { x += w + 60; day += `<div class="v v${s} day ph">${inner}</div>`; } else night = `<div class="v v${s} day pos">${inner}</div>`;
    }
  }
  const SH = `html,body{background:#8a8a8a;height:auto}.r{display:flex;gap:16px;padding:12px;direction:ltr;flex-wrap:nowrap}.r>.v{flex:none}`;
  const many = js ? `<script>${js};document.querySelectorAll('.v').forEach(function(r){if(r.querySelector('[data-k]'))mount(r)})</script>` : "";
  writeFileSync(join(out, `sheet${s}.html`), local(css + SH, `<div class="r">${day}</div>`, many));
  writeFileSync(join(out, `pos${s}.html`), local(css + SH, `<div class="r">${night}</div>`));
}
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-25T05:00:00Z" }, title: "TAXO Market Delivery — ثلاثة أشكال", launch: boards["Main.dc.html"] ? { view: "focused", file: "Main.dc.html" } : { view: "canvas", page: "p1" }, pages: [{ id: "p0", name: "ابدأ من هنا" }, ...SHAPES.map(([s, n]) => ({ id: "p" + s, name: `الشكل ${s}: ${n}` }))], boards, order, notes: {}, designSystems: [] }, null, 1));
console.log("built", order.length, "missing blobs:", [...missing].length);
