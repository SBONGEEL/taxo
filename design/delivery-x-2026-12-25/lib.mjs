// المشتركُ بين دفعات «إكس»: مصدرُ العائلة المعتمد بمراسيه، وقالبا اللوح (في اللوحة وعلى القرص).
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
export const here = dirname(fileURLToPath(import.meta.url));
const fam = join(here, "..", "delivery-family-2026-12-25", "src");
export const rd = (p) => readFileSync(p, "utf8");
const once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("مرساة: " + a.slice(0, 70)); return s.replace(a, () => b); };
let fm = rd(join(fam, "market.js"));
fm = once(fm, `'<button data-a="later">' + ic(b[0], 23)`, `'<button data-a="later" data-go="' + b[0] + '">' + ic(b[0], 23)`);
fm = once(fm, `data-a="later" aria-label="الإشعارات"`, `data-a="later" data-go="notes" aria-label="الإشعارات"`);
fm = once(fm, `data-a="later" aria-label="حسابي"`, `data-a="later" data-go="account" aria-label="حسابي"`);
fm = once(fm, `toast('السلة تُصمَّم بعد أن تختار النسخة')`, `r.__go('cart')`);
fm = once(fm, `toast('هذه الشاشة تُصمَّم بعد أن تختار النسخة')`, `r.__go(b.dataset.go || 'home')`);
fm = once(fm, `var S = { sec:`, `var S = r.__S = { sec:`);
fm = once(fm, `else if (a === 'open') go(+b.dataset.i);`, `else if (a === 'open') { if (ST[+b.dataset.i].shut) r.__go('closed'); else { r.classList.remove('inp'); go(+b.dataset.i); } }`);
fm = once(fm, `bind(); sync(); if (at`, `r.__sync = sync; r.__open = go; bind(); sync(); if (at`);
fm = once(fm, `return { html: html, mount: mount, ST: ST, item: item };`, `return { html: html, mount: mount, ST: ST, item: item, ic: ic, L: L, img: img, xm: xm, logo: logo, bar: bar, money: money, m2: m2, add: add, card: card };`);
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
export const LIVE = `.v.live{width:100%;height:100vh;height:100dvh;max-width:430px;margin:0 auto}.v.live .sb{display:block;height:42px;visibility:hidden}`;

/** scripts وstyles أسماءٌ في src، blobsFile خريطةُ صور لوحتها، api اسمُ الكائن الذي فيه mount. */
export function kit({ scripts, styles, blobsFile, api }) {
  const css = rd(join(fam, "market.css")) + styles.map((f) => rd(join(here, "src", f))).join("") + LIVE;
  const js0 = (fm + scripts.map((f) => rd(join(here, "src", f))).join("")).replace(/^\s*\/\/.*$/gm, "");
  const bf = join(here, "src", blobsFile), blobs = existsSync(bf) ? JSON.parse(rd(bf)) : {};
  const jsR = js0.replace("{/*BLOBS*/}", JSON.stringify(blobs));
  return {
    blobs, M: new Function(js0 + ";return " + api)(), MR: new Function(jsR + ";return " + api)(),
    dc: (title, inner, id, w = 390, h = 844) => `<!doctype html>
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
${css}</style>
</helmet>
${inner}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
componentDidMount() { ${jsR}
var go = function () { var r = document.querySelector('.v'); if (!r) return false; ${api}.mount(r, '${id}'); return true; }; var t = 0; (function w() { if (!go() && t++ < 40) setTimeout(w, 100); })(); }
renderVals() { return {}; }
}
</script>
</body>
</html>
`,
    local: (body, id) => `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FONT}<style>${css}</style></head><body>${body}<script>${js0};${api}.mount(document.querySelector('.v'),'${id}')</script></body></html>`,
  };
}
