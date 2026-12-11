// الرسمُ المميّز الشتويّ: الصورةُ المعتمدةُ نفسُها أصلاً (النصُّ والسيارات كما هي) + ثلجٌ متساقطٌ بثلاث طبقات عمقٍ بعيداً عن النصّ
// + ثلجٌ مستقرٌّ على حروف الشعار من مولّد الافتتاحيّة نفسِه. ساكنٌ (لا حركة) و1024×500 RGB.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire("C:/Users/loly3/.claude/skills/video-studio/package.json");
const { chromium } = require("playwright");
const B = "D:/taxo-scratch/1104703f/play-before";
const OUT = "D:/taxo-scratch/1104703f/play-winter";
fs.mkdirSync(OUT, { recursive: true });
const F = { "rider-ar": "ly.tajora.rider/ar", "rider-fr": "ly.tajora.rider/fr-FR", "driver-ar": "ly.tajora.driver/ar", "driver-fr": "ly.tajora.driver/fr-FR" };
const C = JSON.parse(fs.readFileSync(`${B}/fgcaps.json`, "utf8"));
const css = C.css.replaceAll("html.dark #boot", ".fg.dark").replaceAll("#boot", ".fg");
let b;
for (let k = 0; k < 3 && !b; k++) { try { b = await chromium.launch({ timeout: 60000 }); } catch (e) { console.log("retry"); } }
const page = await b.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
for (const [key, dir] of Object.entries(F)) {
  let q = key.startsWith("rider") ? 73 : 41;
  const R = () => ((q = (q * 9301 + 49297) % 233280) / 233280);
  const ar = key.endsWith("ar");
  const txt = ar ? [520, 90, 985, 430] : [40, 70, 520, 430];
  const inTxt = (x, y, pad) => x > txt[0] - pad && x < txt[2] + pad && y > txt[1] - pad && y < txt[3] + pad;
  const dots = [];
  const put = (n, s0, s1, o0, o1, cls, pad) => { let i = 0, guard = 0; while (i < n && guard++ < 5000) { const x = R() * 1024, y = R() * 500, z = s0 + R() * (s1 - s0), o = o0 + R() * (o1 - o0); if (pad >= 0 && inTxt(x, y, pad)) continue; dots.push(`<i class="d ${cls}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${z.toFixed(1)}px;height:${z.toFixed(1)}px;margin:-${(z / 2).toFixed(1)}px 0 0 -${(z / 2).toFixed(1)}px;opacity:${o.toFixed(2)}"></i>`); i++; } };
  put(70, 1, 1.8, 0.4, 0.7, "f", 6);
  put(26, 2.2, 3.4, 0.7, 0.95, "m", 14);
  put(5, 18, 34, 0.5, 0.8, "s", 40);
  const img = `file:///${B}/${dir}/featureGraphic-0.png`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0}html,body{width:1024px;height:500px;overflow:hidden}
body{background:#0b0d10 url('${img}') 0 0/1024px 500px no-repeat;position:relative}
.fg{position:absolute;inset:0;--sn:#fff}.d{position:absolute;display:block;border-radius:50%;background:#fff}.d.f{background:#c9d5e0}
.d.s{background:radial-gradient(circle,rgba(255,255,255,.34) 0,rgba(255,255,255,.34) 28%,transparent 70%)}
${css}
.fg *{animation:none!important}.fg .sn-lf{display:none}
</style></head><body><div class="fg dark">${dots.join("")}${C.caps[key]}</div></body></html>`;
  fs.writeFileSync(`${OUT}/tmp.html`, html);
  await page.goto(`file:///${OUT}/tmp.html`, { waitUntil: "load" });
  await page.waitForTimeout(200);
  const n = await page.evaluate(() => [document.querySelectorAll(".sn-cs").length, document.querySelectorAll(".sn-gl").length]);
  await page.screenshot({ path: `${OUT}/${key}-feature-1024x500.png`, type: "png" });
  console.log(key, "caps", n);
}
await b.close();
