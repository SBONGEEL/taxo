// طبقةُ الحروف وحدَها (شفّافة) لكلِّ تطبيقٍ وكلِّ مقاس: علامتُنا الحقيقيّة (مساراتُ ic_stat_taxo حرفاً) فوق موضع حروف المرجع.
// sq = مربّعُ البلاطة كاملاً (Play/القديمة/المعاينة)، fg = طبقةُ 108dp الأماميّة (البلاطةُ في الـ72 الوسطى).
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("C:/Users/loly3/.claude/skills/video-studio/package.json");
const { chromium } = require("playwright");
const S = "C:/Users/loly3/AppData/Local/Temp/claude/2cccde71cb918853/1104703f-4a1a-4dac-af7f-96422682038a/scratchpad/winter4";
const OUT = "D:/taxo-scratch/1104703f/wout/letters";
fs.mkdirSync(OUT, { recursive: true });
const logo = JSON.parse(fs.readFileSync(`${S}/logo.json`, "utf8"));
const boxes = JSON.parse(fs.readFileSync("D:/taxo-scratch/1104703f/wref/text-boxes.json", "utf8"));
const THEME = {
  supervisor: { inkTop: "#F7FBFF", inkBot: "#D9E4F5", orTop: "#FF5C1C", orBot: "#FF7A36", sh: "#000814", shOp: 0.5 },
  captain:    { inkTop: "#F9FCFF", inkBot: "#DEE4EF", orTop: "#FF5C1C", orBot: "#FF7A36", sh: "#000000", shOp: 0.55 },
  rider:      { inkTop: "#03214F", inkBot: "#03193A", orTop: "#F2521C", orBot: "#F66B30", sh: "#0B2552", shOp: 0.22 },
};
const BX0 = 12.745, BX1 = 120.032, BCY = 65.875;
function svg(app, geom, P) {
  const t = THEME[app], b = boxes[app].text;
  let x0 = b[0], x1 = b[2], cy = (b[1] + b[3]) / 2;
  if (geom === "fg") { const f = (v) => 18 / 108 + v * 72 / 108; x0 = f(x0); x1 = f(x1); cy = f(cy); }
  const s = ((x1 - x0) * P) / (BX1 - BX0);
  const tx = x0 * P - BX0 * s, ty = cy * P - BCY * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${P}" height="${P}" viewBox="0 0 ${P} ${P}">
<defs>
 <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="53.7" x2="0" y2="78.1"><stop offset="0" stop-color="${t.inkTop}"/><stop offset="1" stop-color="${t.inkBot}"/></linearGradient>
 <linearGradient id="or" gradientUnits="userSpaceOnUse" x1="0" y1="52" x2="0" y2="80"><stop offset="0" stop-color="${t.orTop}"/><stop offset="1" stop-color="${t.orBot}"/></linearGradient>
 <filter id="sh" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="40" width="132" height="52" color-interpolation-filters="sRGB">
  <feDropShadow dx="0" dy="0.55" stdDeviation="0.75" flood-color="${t.sh}" flood-opacity="${t.shOp}"/>
 </filter>
</defs>
<g transform="translate(${tx} ${ty}) scale(${s})" filter="url(#sh)">
 <path fill="url(#ink)" d="${logo.LETTERS}"/>
 <path fill="url(#ink)" transform="rotate(-50 76.516 66)" d="${logo.BAR}"/>
 <path fill="url(#or)" transform="rotate(50 76.516 66)" d="${logo.BAR}"/>
</g></svg>`;
}
const JOBS = [];
for (const app of ["supervisor", "captain", "rider"]) {
  for (const P of [2048, 1024, 512, 466, 192, 144, 96, 72, 48]) JOBS.push([app, "sq", P]);
  for (const P of [432, 324, 216, 162, 108]) JOBS.push([app, "fg", P]);
}
let browser;
for (let i = 0; i < 3 && !browser; i++) { try { browser = await chromium.launch({ timeout: 120000 }); } catch (e) { console.log("launch retry", e.message.slice(0, 80)); } }
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [app, geom, P] of JOBS) {
  await page.setViewportSize({ width: P, height: P });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(app, geom, P)}</body></html>`);
  await page.screenshot({ path: `${OUT}/${app}-${geom}-${P}.png`, omitBackground: true, clip: { x: 0, y: 0, width: P, height: P } });
}
fs.writeFileSync(`${OUT}/sample-supervisor.svg`, svg("supervisor", "sq", 512));
await browser.close();
console.log("rendered", JOBS.length);
