// ثلجُ الحروف على شعار الرسم المميّز: المولّدُ نفسُه من plugin.ts (نسخةٌ مؤقّتةٌ تُصدِّر snowCaps) بتحويل الشعار في كلِّ صورة
import fs from "node:fs";
const src = fs.readFileSync("/home/loly3/prj/TAXO/customer-app/src/taxo2/splash/plugin.ts", "utf8");
fs.writeFileSync("/tmp/plugin-caps.ts", src + "\nexport { snowCaps, CAP_STYLE };\n");
const { snowCaps, CAP_STYLE } = await import("/tmp/plugin-caps.ts");
const fit = JSON.parse(fs.readFileSync("/mnt/d/taxo-scratch/1104703f/play-before/logo-fit.json", "utf8"));
const out = { css: CAP_STYLE.join(""), caps: {} };
for (const [k, f] of Object.entries(fit)) {
  const c = snowCaps(`translate(${f.tx} ${f.ty}) scale(${f.k}) translate(-66.39 -65.875)`);
  const t = c.times({ ends: [0, 0, 0], door: 99999, xOrigin: "0 0", xAnim: "none" });
  out.caps[k] = c.html.replace(/@([0-9]+)/g, (_m, i) => String(t[i]));
}
fs.writeFileSync("/mnt/d/taxo-scratch/1104703f/play-before/fgcaps.json", JSON.stringify(out));
console.log("ok", Object.keys(out.caps), out.caps["rider-ar"].length);
