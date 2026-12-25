// يبني النسخَ الثلاث: ملفّات لوحة Claude Design وصفحاتِ الفحص المحلّيّة.  node build.mjs <مجلّد الإخراج>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NAMES } from "./names.mjs";
const here = dirname(fileURLToPath(import.meta.url)), src = join(here, "src"), out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
const rd = (f) => readFileSync(join(src, f), "utf8");
const blobs = existsSync(join(src, "blobs.json")) ? JSON.parse(rd("blobs.json")) : {};
const css = rd("market.css"), js0 = rd("market.js").replace(/^\s*\/\/.*$/gm, ""), jsRemote = js0.replace("{/*BLOBS*/}", JSON.stringify(blobs));
const TM = new Function(js0 + ";return TM")(), TR = new Function(jsRemote + ";return TM")();
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
const live = `.v.live{width:100%;height:100vh;height:100dvh;max-width:430px;margin:0 auto}.v.live .sb{display:block;height:42px;visibility:hidden}.v.ph{width:360px;height:800px}`;
const main = rd("main.css");
const dc = (title, w, h, style, inner, js) => `<!doctype html>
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
${style}</style>
</helmet>
${inner}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
componentDidMount() { ${jsRemote}
var go = ${js}; var t = 0; (function w() { if (!go() && t++ < 40) setTimeout(w, 100); })(); }
renderVals() { return {}; }
}
</script>
</body>
</html>
`;
const local = (style, body, js) => `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FONT}<style>${style}</style></head><body>${body}<script>${js0};${js}</script></body></html>`;
const boards = {}, order = [];
const put = (n, html, b) => { writeFileSync(join(proj, n), html); boards[n] = b; order.push(n); };
// صفحةُ البداية: ثلاثةُ ألسنة، والشاشةُ تعمل تحتها
const mainJs = `function () { var root = document.querySelector('.m0'); if (!root) return false; if (root.__m) return true; root.__m = 1; var tb = [].slice.call(root.querySelectorAll('.tabs button')), pg = [].slice.call(root.querySelectorAll('.pg')), ln = root.querySelector('.line'), T = ${JSON.stringify(Object.values(NAMES).map((x) => x[1]))}; function show(i) { tb.forEach(function (t, j) { t.classList.toggle('on', i === j); }); pg.forEach(function (p, j) { p.classList.toggle('on', i === j); }); ln.textContent = T[i]; TM.mount(pg[i].firstElementChild, String(i + 1)); } tb.forEach(function (t, i) { t.addEventListener('click', function () { show(i); }); }); show(0); return true; }`;
const mainHtml = (t) => `<div class="m0"><div class="tabs">${Object.values(NAMES).map((x, i) => `<button${i ? "" : ' class="on"'}>${x[0]}</button>`).join("")}</div><div class="line">${NAMES[1][1]}</div><div class="stagew">${[1, 2, 3].map((v) => `<div class="pg${v === 1 ? " on" : ""}"><div class="v v${v} light in">${t.html(String(v))}</div></div>`).join("")}</div></div>`;
put("Main.dc.html", dc("ابدأ من هنا", 390, 844, css + main, mainHtml(TR), mainJs), { page: "p0", x: 0, y: 0, w: 390, h: 844, title: "ابدأ من هنا — النسخ الثلاث تعمل", is_interactive: true, radius: 36, expand: "fill" });
writeFileSync(join(out, "main.html"), local(css + main, mainHtml(TM), `(${mainJs})()`));
for (const v of ["1", "2", "3"]) {
  let x = 0;
  for (const [scr, sn, at] of [["home", "رئيسية الزبون", undefined], ["store", "صفحة المتجر", 0]]) for (const [t, tn] of [["light", "نهاري"], ["dark", "ليلي"]]) {
    const title = `${v} ${NAMES[v][0]} — ${sn}، ${tn}`, f = `V${v}-${scr}-${t}`;
    const wrap = (T, c) => `<div class="v v${v} ${t} ${c}${at === 0 ? " at" : ""}">${T.html(v, 0)}</div>`;
    const go = `function () { var r = document.querySelector('.v'); if (!r) return false; TM.mount(r, '${v}'${at === 0 ? ", 0" : ""}); return true; }`;
    put(f + ".dc.html", dc(title, 390, 844, css + live, wrap(TR, "live"), go), { page: "p" + v, x, y: 0, w: 390, h: 844, title, is_interactive: true, radius: 36, expand: "fill" });
    writeFileSync(join(out, f + ".html"), local(css + live, wrap(TM, process.argv[3] === "live" ? "live" : "ph"), `(${go})()`));
    x += 450;
  }
}
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-25T06:00:00Z" }, title: "TAXO Market — ثلاث نسخ من هوية TAXO", launch: { view: "focused", file: "Main.dc.html" }, pages: [{ id: "p0", name: "ابدأ من هنا" }, ...[1, 2, 3].map((v) => ({ id: "p" + v, name: `${v}: ${NAMES[v][0]}` }))], boards, order, notes: Object.fromEntries([1, 2, 3].flatMap((v) => [["t" + v, { x: 0, y: -330, text: v + ": " + NAMES[v][0], kind: "title1", maxW: 1740, page: "p" + v }], ["s" + v, { x: 0, y: 920, w: 840, text: NAMES[v][1], size: "l", page: "p" + v }]])), designSystems: [] }, null, 1));
console.log("built", order.length, "blobs", Object.keys(blobs).length);
