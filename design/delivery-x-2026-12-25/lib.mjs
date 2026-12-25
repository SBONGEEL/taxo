// المشتركُ بين دفعات «إكس»: رئيسيّةُ الزبون وصفحةُ المتجر (src/market.js|css)، وقالبا اللوح (في اللوحة وعلى القرص).
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
export const here = dirname(fileURLToPath(import.meta.url));
export const rd = (p) => readFileSync(p, "utf8");
const fm = rd(join(here, "src", "market.js"));
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
export const LIVE = `.v.live{width:100%;height:100vh;height:100dvh;max-width:430px;margin:0 auto}.v.live .sb{display:block;height:42px;visibility:hidden}`;

/** scripts وstyles أسماءٌ في src، blobsFile خريطةُ صور لوحتها، api اسمُ الكائن الذي فيه mount. */
export function kit({ scripts, styles, blobsFile, api }) {
  const css = rd(join(here, "src", "market.css")) + styles.map((f) => rd(join(here, "src", f))).join("") + LIVE;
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
