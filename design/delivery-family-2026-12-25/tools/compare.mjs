// صورةُ العائلة: رئيسيّةُ الراكب الحقيقيّة بجانب النسخ الثلاث، نهاراً ثمّ ليلاً.  node compare.mjs <مجلّد العمل>
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { NAMES } from "../names.mjs";
const out = process.argv[2];
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
const css = `body{margin:0;background:#DDE1E8}.c{width:1720px;box-sizing:border-box;padding:44px 50px 50px;direction:rtl;font-family:'Readex Pro';color:#14161A}
h1{font-size:34px;margin:0 0 26px;line-height:1.4}.r{display:grid;grid-template-columns:repeat(4,1fr);gap:28px}.r+.r{margin-top:34px}
.k{display:flex;flex-direction:column}.k b{font-size:24px;line-height:1.5}.k p{margin:2px 0 14px;font-size:16px;line-height:1.6;color:#3A3F48;min-height:78px}
.s{height:812px;border-radius:38px;overflow:hidden;box-shadow:0 18px 40px rgba(20,22,26,.24);position:relative;background:#090A0C}.s img{position:absolute;left:0;top:-35px;width:100%;display:block}
.a .s{outline:5px solid #14161A;outline-offset:5px}`;
const page = (title, first, scr) => `<!doctype html><html lang="ar"><meta charset="utf-8">${FONT}<style>${css}</style><body><div class="c"><h1>${title}</h1>${["light", "dark"].map((t, i) => `<div class="r">${first ? `<div class="k a">${i ? "" : `<b>تطبيق الراكب الآن</b><p>${first}</p>`}<div class="s"><img src="ref-${t}.png"></div></div>` : ""}${[1, 2, 3].map((v) => `<div class="k">${i ? "" : `<b>${v}: ${NAMES[v][0]}</b><p>${NAMES[v][1]}</p>`}<div class="s"><img src="f${v}-${scr}-${t}.png"></div></div>`).join("")}</div>`).join("")}</div></body></html>`;
writeFileSync(join(out, "family.html"), page("رئيسية الراكب الحقيقية وبجانبها النسخ الثلاث", "لقطة حقيقية من الهاتف، نهاراً وليلاً. هي المرجع.", "home"));
writeFileSync(join(out, "stores.html"), page("صفحة المتجر في النسخ الثلاث", "", "store").replace("repeat(4,1fr)", "repeat(3,1fr)").replace("width:1720px", "width:1310px"));
