// مولِّدُ اللوحة التاسعة (٢٥/١٢): الرأسُ البرتقاليُّ بثلاث نسخ، النقشُ بنسختَين، أماكنُ نشمي، ومقارنةُ الحاليّ بالجديد.
// يكتب ملفّات project/*.dc.html وcanvas.json في مجلّد العمل المؤقّت، وملفَّي النقش في assets. الاستعمال: node build9.mjs [pattern]
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// مجلّدُ العمل يُبدَّل من البيئة حين يُستورد هذا الملفُّ مكتبةً للوحةٍ أخرى (build10.mjs): TAXO_CANVAS=canvas10 TAXO_LIB=1
const root = path.resolve(here, "..", process.env.TAXO_CANVAS || "canvas9");
const proj = path.join(root, "project");
const assets = path.join(root, "assets");
mkdirSync(proj, { recursive: true });
mkdirSync(assets, { recursive: true });

// ── معرّفاتُ الأصول على اللوحة (ومقابلُها المحلّيّ في blobmap.json للمعاينة)
const blobmap = JSON.parse(readFileSync(path.join(root, "blobmap.json"), "utf8"));
const byName = Object.fromEntries(Object.entries(blobmap).map(([id, f]) => [f.replace(/\.[a-z]+$/, ""), id]));
const B = (name) => {
  if (!byName[name]) throw new Error("أصلٌ غائب عن blobmap: " + name);
  return "/_blob/" + byName[name];
};

// ── أيقوناتُ TAXO (مساراتُ taxo2/glyphs.ts نفسُها — الخطُّ وحدَه)
const STAR = "M12 3.8L14.6 9.1 20.4 9.9 16.2 14 17.2 19.8 12 17.1 6.8 19.8 7.8 14 3.6 9.9 9.4 9.1z";
const PIN = "M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z";
const CAR = "M4 12.5l1.8-5A2 2 0 0 1 7.7 6h8.6a2 2 0 0 1 1.9 1.5l1.8 5v5.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-9v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z";
const G = {
  home: `<path d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-5v6h-4A1.5 1.5 0 0 1 4 19z"/>`,
  route: `<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h7.8"/>`,
  star: `<path d="${STAR}"/>`,
  person: `<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>`,
  chart: `<path d="M4 20h16M7.5 20v-6M12 20V6M16.5 20v-9"/>`,
  wallet: `<path d="M4 7.5h14.5A1.5 1.5 0 0 1 20 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M4 8.5V7a2 2 0 0 1 2-2h10.5M15 12.5h5v3.5h-5a1.75 1.75 0 0 1 0-3.5z"/>`,
  tag: `<path d="M3.5 12.5V5A1.5 1.5 0 0 1 5 3.5h7.5L21 12l-9 9z"/><circle cx="8" cy="8" r="1.4"/>`,
  bell: `<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>`,
  moon: `<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>`,
  power: `<path d="M12 3.5v8M7 6.8a7 7 0 1 0 10 0"/>`,
  search: `<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/>`,
  back: `<path d="M19 12H5M11 6l-6 6 6 6"/>`,
  fwd: `<path d="M5 12h14M13 6l6 6-6 6"/>`,
  chevL: `<path d="M14.5 6l-6 6 6 6"/>`,
  dchev: `<path d="M12 6l-6 6 6 6M18.5 6l-6 6 6 6"/>`,
  swap: `<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>`,
  nav: `<path d="M12 3l7 17-7-4-7 4z"/>`,
  pin: `<path d="${PIN}"/><circle cx="12" cy="9.5" r="2.5"/>`,
  clock: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>`,
  gift: `<path d="M5 12h14v8.5H5z"/><rect x="3" y="8" width="18" height="4" rx="1.5"/><path d="M12 8v12.5M12 8C10.5 4.5 7 4.5 7 6.5S10 8 12 8zM12 8c1.5-3.5 5-3.5 5-1.5S14 8 12 8z"/>`,
  shield: `<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/>`,
  plane: `<path d="M3 20.5h18"/><path d="M4 13.5l3 3c3.5 1 9-1 13-3.5a1.6 1.6 0 0 0-1.5-2.8l-4 1.6-5-4.8-2 .8 3 5-4.5 1.6-2.2-1.6z"/>`,
  taxi: `<path d="${CAR}"/><path d="M4 12.5h16M9.5 6V3.5h5V6"/><circle cx="7.5" cy="15" r="1"/><circle cx="16.5" cy="15" r="1"/>`,
  doc: `<path d="M6.5 3h7.5l5 5v11a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/>`,
  globe: `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>`,
  help: `<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>`,
  logout: `<path d="M14 4h3.5A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5H14M10 8l-4 4 4 4M6 12h9"/>`,
  share: `<path d="M12 3v12M8 7l4-4 4 4"/><path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16"/>`,
  phone: `<path d="M6.6 3.5h2.6l1.4 4-2 1.6a12 12 0 0 0 6.3 6.3l1.6-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>`,
};
const ico = (n, s = 22, extra = "") =>
  `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra ? " " + extra : ""}>${G[n]}</svg>`;

// ── النقش: بلاطةٌ واحدة 264×264 من أيقونات TAXO، تُكرَّر (صورةٌ صغيرةٌ واحدة — لا عنصرَ لكلِّ أيقونة)
function patternSvg(stroke) {
  const items = [
    [40, 38, -12, 1.25, "taxi"], [128, 30, 10, 1.1, "pin"], [214, 44, -8, 1.2, "route"],
    [84, 106, 14, 1.15, "star"], [172, 114, -10, 1.2, "wallet"], [240, 128, 0, 1.05, "x"],
    [36, 172, 8, 1.15, "bell"], [124, 188, -14, 1.2, "clock"], [206, 198, 6, 1.15, "gift"],
    [72, 238, -6, 1.05, "nav"], [158, 244, 12, 1.1, "shield"], [236, 236, -10, 1.1, "plane"],
  ];
  const X = `<rect x="9.6" y="1.5" width="4.8" height="21" rx="2.4" transform="rotate(40 12 12)" fill="${stroke}" stroke="none"/><rect x="9.6" y="1.5" width="4.8" height="21" rx="2.4" transform="rotate(-40 12 12)" fill="#F05A28" stroke="none"/>`;
  const body = items
    .map(([cx, cy, r, s, n]) => `<g transform="translate(${cx} ${cy}) rotate(${r}) scale(${s}) translate(-12 -12)">${n === "x" ? X : G[n]}</g>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="264" height="264" viewBox="0 0 264 264" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
if (process.argv[2] === "pattern") {
  writeFileSync(path.join(assets, "pattern-ink.svg"), patternSvg("#14161A"));
  writeFileSync(path.join(assets, "pattern-white.svg"), patternSvg("#FFFFFF"));
  console.log("✓ كُتب ملفّا النقش");
  process.exit(0);
}

// ── العلامة (الحروفُ بخطّ Unbounded و«التقاطع» مرسوماً كما في التطبيق)
const wm = (size, a = "#14161A", b = "#fff") =>
  `<div class="wm" dir="ltr" aria-label="TAXO" style="font-size:${size}px">TA<svg viewBox="0 0 20 18" width="${(size * 1.1).toFixed(1)}" height="${size}" aria-hidden="true"><rect x="7.6" y="-1.5" width="4.8" height="21" rx="2.4" transform="rotate(40 10 9)" fill="${a}"></rect><rect x="7.6" y="-1.5" width="4.8" height="21" rx="2.4" transform="rotate(-40 10 9)" fill="${b}"></rect></svg>O</div>`;

const CSS = `
*{box-sizing:border-box}
html,body{margin:0}
body{font-family:'Readex Pro',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}a:hover{color:inherit}
button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer}
.board{direction:rtl;background:#F4F1EC;padding:36px 48px 44px;color:#14161A}
.board h1{margin:0 0 4px;font-size:30px;font-weight:700}
.board .lead{margin:0 0 22px;font-size:16px;line-height:26px;color:#4A4F58;max-width:1500px}
.row{display:flex;gap:56px;align-items:flex-start}
.col{width:390px;flex:none;display:flex;flex-direction:column;gap:12px}
.cap{min-height:66px}
.cap b{display:block;font-size:17px;font-weight:700}
.cap span{display:block;font-size:13.5px;line-height:21px;color:#4A4F58;margin-top:2px}
.num{font-family:'Unbounded','Readex Pro',sans-serif;font-weight:600;font-variant-numeric:tabular-nums lining-nums}
.ph{position:relative;width:390px;height:844px;border-radius:38px;overflow:hidden;background:var(--bg);color:var(--tx);box-shadow:0 0 0 1px rgba(20,22,26,.14),0 26px 60px rgba(20,22,26,.2)}
.lt{--bg:#EEF0F4;--sf:#FFFFFF;--tx:#14161A;--mu:#5B616B;--ln:#DDE1E8;--ac:#F05A28;--hd1:#FF7E42;--hd2:#E94E1B;--hdt:#14161A;--hdm:rgba(20,22,26,.78);--hdb:rgba(20,22,26,.6);--bt:rgba(20,22,26,.13);--chip:#14161A;--chipt:#fff;--bar:#14161A;--bart:#fff;--barm:#A4ABB6;--srch:#FFFFFF;--mp:#E3E7ED;--mps:#FFFFFF;--bl:rgba(255,255,255,.2);--bd:rgba(20,22,26,.1);--sh:0 1px 2px rgba(20,22,26,.05),0 8px 20px rgba(20,22,26,.08);--pat:url(${B("pattern-ink")});--po:0}
.dk{--bg:#090A0C;--sf:#181B21;--tx:#F3F4F6;--mu:#A4ABB6;--ln:#2A2E37;--ac:#FF6A33;--hd1:#B34A1B;--hd2:#7C2C0D;--hdt:#FFF4EC;--hdm:rgba(255,244,236,.82);--hdb:rgba(255,244,236,.55);--bt:rgba(0,0,0,.26);--chip:rgba(0,0,0,.42);--chipt:#FFF4EC;--bar:#1E222A;--bart:#fff;--barm:#A4ABB6;--srch:#1E222A;--mp:#14171D;--mps:#232831;--bl:rgba(255,255,255,.09);--bd:rgba(0,0,0,.24);--sh:0 0 0 1px rgba(255,255,255,.05),0 14px 30px rgba(0,0,0,.55);--pat:url(${B("pattern-white")});--po:0}
.lt.p1{--po:.05}.lt.p2{--po:.095}.dk.p1{--po:.05}.dk.p2{--po:.09}
.ph .bgp{position:absolute;inset:0;background:var(--pat) 0 0/264px 264px;opacity:var(--po);pointer-events:none}
.hd{position:relative;z-index:1;padding:36px 16px 0;color:var(--hdt);background:linear-gradient(155deg,var(--hd1),var(--hd2));border-radius:0 0 30px 30px;overflow:hidden}
.hd .art{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.hd .r1,.hd .r2{position:relative}
.r1{display:flex;align-items:center;gap:8px;height:38px}
.wm{font-family:'Unbounded',sans-serif;font-weight:800;letter-spacing:.5px;display:flex;align-items:center;gap:1px;line-height:1}
.st{height:32px;padding:0 12px;border-radius:16px;border:1.5px solid var(--hdb);display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:600;white-space:nowrap}
.st i{width:9px;height:9px;border-radius:50%;border:2px solid currentColor}
.st.on i{background:#fff;border-color:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.3)}
.sp{flex:1}
.ib{width:38px;height:38px;border-radius:50%;background:var(--bt);display:grid;place-items:center;position:relative;flex:none}
.ib.av{background:#14161A;color:#FF6A33;font-weight:700;font-size:17px}
.ib .dot{position:absolute;top:9px;inset-inline-start:10px;width:8px;height:8px;border-radius:50%;background:#14161A;box-shadow:0 0 0 1.5px var(--hd1)}
.r2{display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px}
.lb{font-size:13px;font-weight:500;color:var(--hdm);display:flex;align-items:center;gap:8px;height:20px;white-space:nowrap}
.am{display:flex;align-items:baseline;gap:6px;margin-top:2px;white-space:nowrap}
.am .num{font-size:34px;line-height:40px;letter-spacing:-.6px;direction:ltr}
.am .cur{font-size:15px;font-weight:600}
.chips{display:inline-flex;gap:5px}
.ch{height:22px;padding:0 9px;border-radius:11px;background:var(--chip);color:var(--chipt);font-size:11.5px;font-weight:600;display:inline-flex;align-items:center;white-space:nowrap}
.ch.ol{background:none;color:var(--hdt);box-shadow:inset 0 0 0 1.5px var(--hdb);height:26px;border-radius:13px;font-size:12px}
.svn{font-size:24px;line-height:30px;font-weight:700}
.sw{height:30px;padding:0 12px;border-radius:15px;background:var(--bt);display:inline-flex;gap:6px;align-items:center;font-size:13px;font-weight:600;white-space:nowrap}
.hcar{position:absolute;pointer-events:none}
.bar{position:relative;z-index:3;margin:-28px 16px 0;height:56px;border-radius:28px;background:var(--bar);color:var(--bart);display:flex;align-items:center;gap:10px;padding:0 6px;box-shadow:0 10px 24px rgba(0,0,0,.22)}
.dk .bar{box-shadow:0 0 0 1px rgba(255,255,255,.07),0 12px 26px rgba(0,0,0,.6)}
.bar .kn{width:44px;height:44px;border-radius:50%;background:var(--ac);color:#14161A;display:grid;place-items:center;flex:none}
.bar .tx{flex:1;text-align:center;min-width:0}
.bar .tx b{display:block;font-size:15px;font-weight:700;line-height:20px}
.bar .tx span{display:block;font-size:11.5px;color:var(--barm);line-height:16px}
.bar .ar{width:38px;display:grid;place-items:center;color:var(--barm);flex:none}
.bar.s{background:var(--srch);color:var(--tx)}
.bar.s .q{flex:1;display:flex;align-items:center;gap:10px;padding-inline-start:14px;font-size:18px;font-weight:700}
.bar.s .q svg{color:var(--mu)}
.bd{position:relative;padding:14px 16px 0;display:flex;flex-direction:column;gap:12px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.map{position:relative;height:170px;border-radius:22px;overflow:hidden;background:var(--mp);box-shadow:var(--sh)}
.map svg{position:absolute;inset:0;width:100%;height:100%}
.map img{position:absolute;left:50%;top:44%;width:30px;transform:translate(-50%,-50%)}
.map .me{position:absolute;left:50%;top:42%;width:18px;height:18px;margin:-9px;border-radius:50%;background:var(--ac);box-shadow:0 0 0 4px #fff,0 0 0 12px rgba(240,90,40,.22)}
.map .mt{position:absolute;inset-inline:8px;bottom:8px;height:30px;border-radius:15px;background:var(--sf);display:flex;align-items:center;gap:6px;padding:0 10px;font-size:11.5px;font-weight:600;white-space:nowrap}
.map .mt i{width:7px;height:7px;border-radius:50%;background:var(--mu)}
.tiles{display:flex;flex-direction:column;gap:8px}
.tile{height:51.3px;display:flex;align-items:center;gap:9px;padding:0 12px;border-radius:18px;background:var(--sf);box-shadow:var(--sh)}
.tile img{width:30px;height:30px;object-fit:contain;flex:none}
.tile .gi{width:30px;height:30px;border-radius:10px;background:rgba(240,90,40,.14);color:var(--ac);display:grid;place-items:center;flex:none}
.tile b{display:block;font-size:13.5px;font-weight:700;line-height:18px}
.tile span{display:block;font-size:11.5px;color:var(--mu);line-height:16px}
.card{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:22px;background:var(--sf);box-shadow:var(--sh)}
.card .ci{color:var(--ac);flex:none}
.card b{display:block;font-size:15px;font-weight:700;line-height:20px}
.card span{display:block;font-size:12.5px;color:var(--mu);line-height:19px}
.card .gr{flex:1;min-width:0}
.card .cv{color:var(--mu);flex:none}
.bn{position:relative;height:150px;border-radius:26px;background:linear-gradient(160deg,#1C2028,#0B0C0F);color:#fff;padding:0 24px;display:flex;align-items:center;justify-content:space-between;box-shadow:0 6px 0 -1px var(--ac),0 12px 0 -6px rgba(240,90,40,.3)}
.bn b{font-size:19px;font-weight:700}
.bn .ct{position:absolute;inset-inline-start:22px;bottom:14px;font-size:12px}
.svcs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:6px}
.svc{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12.5px;font-weight:600;position:relative}
.svc .sq{width:62px;height:62px;border-radius:20px;background:var(--sf);box-shadow:var(--sh);display:grid;place-items:center}
.svc img{width:42px;height:42px;object-fit:contain}
.svc .bdg{position:absolute;top:-6px;inset-inline-start:6px;width:22px;height:22px;border-radius:50%;background:var(--ac);color:#14161A;font-size:10.5px;display:grid;place-items:center}
.grid4{display:grid;grid-template-columns:1fr 1fr;gap:4px;width:30px}
.grid4 i{height:13px;border-radius:4px;background:var(--mu)}
.grid4 i:first-child{background:var(--ac)}
.nav{position:absolute;z-index:4;left:14px;right:14px;bottom:14px;height:64px;border-radius:32px;background:var(--sf);box-shadow:var(--sh);display:flex;align-items:center;justify-content:space-around;padding:0 6px}
.nav .ni{width:62px;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11.5px;color:var(--mu)}
.nav .ni.c{color:var(--tx);font-weight:700;margin-top:-30px}
.nav .ni.c .hb{width:52px;height:52px;border-radius:50%;background:var(--ac);color:#14161A;display:grid;place-items:center;box-shadow:0 0 0 5px var(--bg)}
.hd.slim{padding-bottom:16px}
.hd.slim .r1{height:44px}
.hd.slim .tt{font-size:19px;font-weight:700}
.sec{font-size:13px;font-weight:600;color:var(--mu);margin:4px 6px -4px}
.list{border-radius:22px;background:var(--sf);box-shadow:var(--sh);overflow:hidden}
.li{display:flex;align-items:center;gap:12px;height:54px;padding:0 14px;font-size:15px;font-weight:500}
.li + .li{box-shadow:inset 0 1px 0 var(--ln)}
.li .gr{flex:1}
.li svg:first-child{color:var(--ac)}
.li .cv{color:var(--mu)}
.note{font-size:12.5px;line-height:20px;color:var(--mu);margin:0 6px}
.prof{display:flex;align-items:center;gap:12px;padding:14px;border-radius:22px;background:var(--sf);box-shadow:var(--sh)}
.prof .pa{width:52px;height:52px;border-radius:50%;background:#14161A;color:#FF6A33;display:grid;place-items:center;font-size:22px;font-weight:700;flex:none}
.prof b{display:block;font-size:16px;font-weight:700}
.prof span{display:block;font-size:12.5px;color:var(--mu)}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:18px 10px 0}
.empty .pic{width:100%;border-radius:26px;display:block;box-shadow:var(--sh)}
.empty .rnd{width:132px;height:132px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 4px var(--sf),var(--sh)}
.empty .gl{width:96px;height:96px;border-radius:50%;background:rgba(240,90,40,.14);color:var(--ac);display:grid;place-items:center}
.empty h2{margin:6px 0 0;font-size:19px;font-weight:700}
.empty p{margin:0;font-size:13.5px;line-height:22px;color:var(--mu);max-width:300px}
.btn{height:50px;padding:0 26px;border-radius:25px;background:var(--ac);color:#14161A;font-size:15px;font-weight:700;display:inline-flex;align-items:center;gap:8px;margin-top:6px}
.btn.g{background:var(--sf);color:var(--tx);box-shadow:var(--sh)}
.sheet .btn{padding:0 10px;font-size:14px;white-space:nowrap}
.code{height:54px;border-radius:18px;border:1.5px dashed var(--ln);display:flex;align-items:center;justify-content:center;font-size:17px;letter-spacing:2px;width:100%;background:var(--sf)}
.soon{height:24px;padding:0 10px;border-radius:12px;background:rgba(240,90,40,.16);color:#B8400F;font-size:12px;font-weight:700;display:inline-flex;align-items:center}
.sheet{position:absolute;left:0;right:0;bottom:0;border-radius:28px 28px 0 0;background:var(--sf);padding:10px 18px 26px;box-shadow:0 -10px 30px rgba(0,0,0,.14)}
.sheet .grab{width:40px;height:4px;border-radius:2px;background:var(--ln);margin:0 auto 12px}
.sheet b{display:block;font-size:17px;font-weight:700}
.sheet span{display:block;font-size:13px;color:var(--mu);margin-top:2px}
.fullmap{position:absolute;inset:0;background:var(--mp)}
.fullmap svg{position:absolute;inset:0;width:100%;height:100%}
.cut{position:absolute;z-index:6;left:0;right:0;border-top:2px dashed #0B57D0}
.cut em{position:absolute;inset-inline-start:10px;top:4px;font-style:normal;font-size:11.5px;font-weight:700;color:#fff;background:#0B57D0;border-radius:9px;padding:2px 9px}
.shotimg{width:390px;height:844px;object-fit:cover;object-position:top;display:block}
.rules{width:390px;flex:none;border-radius:26px;background:#fff;padding:22px 22px 24px;box-shadow:0 1px 2px rgba(20,22,26,.05),0 8px 20px rgba(20,22,26,.08)}
.rules h2{margin:0 0 10px;font-size:19px}
.rules li{font-size:14px;line-height:24px;color:#33373E;margin-bottom:6px}
.rules ul{margin:0;padding-inline-start:18px}
@keyframes dash{to{stroke-dashoffset:-48}}
@keyframes slug{from{stroke-dashoffset:60}to{stroke-dashoffset:-420}}
@keyframes cross{0%{transform:translate(52px,-52px) rotate(-135deg);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translate(-52px,52px) rotate(-135deg);opacity:0}}
@keyframes halo{from{r:4;opacity:.55}to{r:13;opacity:0}}
@keyframes bob{50%{transform:translateY(-1.5px)}}
.mv-dash{animation:dash 1.6s linear infinite}
.mv-slug{animation:slug 6s linear infinite}
.mv-cross{animation:cross 9s linear infinite}
.mv-halo{animation:halo 2.2s ease-out infinite}
.mv-bob{animation:bob 2.6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.mv-dash,.mv-slug,.mv-cross,.mv-halo,.mv-bob{animation:none}}
`;

// ── فنُّ الرأس: ثلاثُ أفكار
// أ «الطريق»: سيارةٌ على خطّ طريقٍ متقطّع يتحرّك حين الاتصال، وقرصُ شمسٍ ناعم خلفها.
function artA(H, baseY, on, dark) {
  const g = "ga" + H + (dark ? "d" : "l") + (on ? "1" : "0");
  const ink = dark ? "#FFF4EC" : "#14161A";
  return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true">
<defs><linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0"></stop><stop offset=".1" stop-color="${ink}" stop-opacity=".8"></stop><stop offset=".62" stop-color="${ink}" stop-opacity=".5"></stop><stop offset="1" stop-color="${ink}" stop-opacity="0"></stop></linearGradient>
<radialGradient id="${g}r" gradientUnits="userSpaceOnUse" cx="78" cy="${baseY - 26}" r="92"><stop offset="0" stop-color="#fff" stop-opacity="${dark ? 0.2 : 0.42}"></stop><stop offset=".55" stop-color="#fff" stop-opacity="${dark ? 0.06 : 0.14}"></stop><stop offset="1" stop-color="#fff" stop-opacity="0"></stop></radialGradient>
<linearGradient id="${g}b" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0"></stop><stop offset=".12" stop-color="${ink}" stop-opacity=".12"></stop><stop offset=".7" stop-color="${ink}" stop-opacity=".07"></stop><stop offset="1" stop-color="${ink}" stop-opacity="0"></stop></linearGradient></defs>
<rect x="0" y="0" width="200" height="${H}" fill="url(#${g}r)"></rect>
<path d="M0 ${baseY + 2}H390" stroke="url(#${g}b)" stroke-width="13" fill="none"></path>
<path d="M8 ${baseY + 2}H382" stroke="url(#${g})" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="14 10" fill="none"${on ? ' class="mv-dash"' : ""}></path>
</svg>`;
}
// ب «التقاطع»: شريطا علامة TAXO يتقاطعان، وومضةُ ضوءٍ تسري في أحدهما، وسيارةٌ صغيرة تعبر التقاطع.
function artB(H, cy) {
  const cx = 80, r = 120;
  const a = `M${cx - r} ${cy - r}L${cx + r} ${cy + r}`, b = `M${cx + r} ${cy - r}L${cx - r} ${cy + r}`;
  return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="xMinYMin slice" aria-hidden="true">
<path d="${a}" stroke="var(--bl)" stroke-width="50" stroke-linecap="round" fill="none"></path>
<path d="${b}" stroke="var(--bd)" stroke-width="50" stroke-linecap="round" fill="none"></path>
<path d="${a}" stroke="#fff" stroke-opacity=".32" stroke-width="50" stroke-linecap="round" stroke-dasharray="40 600" stroke-dashoffset="-120" fill="none" class="mv-slug"></path>
</svg>`;
}
// ج «نبض اليوم»: خطُّ دخل اليوم نفسُه هو الفنّ — هادئٌ عند الصفر، وقممٌ حين يكبر؛ والسيارةُ عند «الآن».
function artC(H, baseY, big, dark) {
  const ink = dark ? "#FFF4EC" : "#14161A";
  // الزمنُ يسير من اليمين إلى اليسار (واجهةٌ عربيّة): البدايةُ عند x=150 و«الآن» أقصى اليسار
  const line = big
    ? `M150 ${baseY}C140 ${baseY} 136 ${baseY - 14} 126 ${baseY - 16}S110 ${baseY - 6} 102 ${baseY - 10}S86 ${baseY - 34} 76 ${baseY - 36}S62 ${baseY - 22} 54 ${baseY - 26}S40 ${baseY - 44} 30 ${baseY - 46}`
    : `M150 ${baseY}C130 ${baseY} 128 ${baseY - 2} 118 ${baseY - 2}`;
  const end = big ? [30, baseY - 46] : [118, baseY - 2];
  const gid = "gc" + (dark ? "d" : "l") + (big ? "1" : "0");
  const fill = big ? `<path d="${line}V${baseY}H150Z" fill="url(#${gid})"></path>` : "";
  return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true">
<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${baseY - 50}" x2="0" y2="${baseY}"><stop offset="0" stop-color="#fff" stop-opacity="${dark ? 0.2 : 0.42}"></stop><stop offset="1" stop-color="#fff" stop-opacity="0"></stop></linearGradient></defs>
<path d="M16 ${baseY}H150" stroke="${ink}" stroke-opacity=".4" stroke-width="1.6" stroke-dasharray="2 7" stroke-linecap="round" fill="none"></path>
${fill}<path d="${line}" stroke="${ink}" stroke-opacity=".92" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"></path>
<circle cx="${end[0]}" cy="${end[1]}" r="4" fill="#fff" opacity=".55" class="mv-halo"></circle>
<circle cx="${end[0]}" cy="${end[1]}" r="4.2" fill="#fff"></circle><circle cx="${end[0]}" cy="${end[1]}" r="2" fill="${dark ? "#7C2C0D" : "#E94E1B"}"></circle>
</svg>`;
}
// الراكب ج «الأفق»: تلّتان ناعمتان وقرصُ شمسٍ نهاراً وقمرٌ ليلاً، والسيارةُ تصعد التلّة.
function artHills(H, dark) {
  return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true">
${dark ? `<circle cx="150" cy="${H - 82}" r="17" fill="#FFF4EC" opacity=".9"></circle><circle cx="143" cy="${H - 87}" r="15" fill="#A2421A"></circle>` : `<circle cx="150" cy="${H - 80}" r="19" fill="#FFE2B8" opacity=".95"></circle><circle cx="150" cy="${H - 80}" r="30" fill="#fff" opacity=".16"></circle>`}
<path d="M0 ${H - 44}C70 ${H - 78} 120 ${H - 70} 190 ${H - 46}S320 ${H - 26} 390 ${H - 58}V${H}H0Z" fill="var(--bl)"></path>
<path d="M0 ${H - 26}C60 ${H - 34} 110 ${H - 52} 178 ${H - 40}S300 ${H - 14} 390 ${H - 34}V${H}H0Z" fill="var(--bd)"></path>
</svg>`;
}

const r1 = ({ pill, on, dark, initial }) => `<div class="r1">
${wm(19, "#14161A", "#fff")}
${pill ? `<div class="st${on ? " on" : ""}"><i></i>${on ? "متّصل" : "غير متّصل"}</div>` : ""}
<div class="sp"></div>
<button class="ib" aria-label="المظهر">${ico(dark ? "sun" : "moon", 20)}</button>
<button class="ib" aria-label="الإشعارات">${ico("bell", 20)}<span class="dot"></span></button>
<button class="ib av" aria-label="حسابي">${initial}</button>
</div>`;

// ── رأسُ الكابتن بنسخه
function capHead(v, { on, amount, trips, hours, dark }) {
  const chips = (cls = "") => `<span class="chips"><span class="ch${cls}">${trips}</span><span class="ch${cls}">${hours}</span></span>`;
  const am = `<div class="am"><span class="num">${amount}</span><span class="cur">د.أ</span></div>`;
  const top = r1({ pill: true, on, dark, initial: "ز" });
  if (v === "A") {
    const H = 184;
    return `<header class="hd" style="height:${H}px">${artA(H, 148, on, dark)}
<img class="hcar${on ? " mv-bob" : ""}" src="${B("sedan-side")}" alt="" style="left:16px;top:${148 - 42}px;width:122px">
${top}<div class="r2"><div><div class="lb">صافي اليوم ${chips()}</div>${am}</div></div></header>`;
  }
  if (v === "B") {
    const H = 180;
    return `<header class="hd" style="height:${H}px">${artB(H, 112)}
<img class="hcar${on ? " mv-bob" : ""}" src="${B("car-comfort-day")}" alt="" style="left:10px;top:80px;width:136px">
${top}<div class="r2"><div><div class="lb">صافي اليوم ${chips()}</div>${am}</div></div></header>`;
  }
  const H = 184;
  const big = amount !== "0";
  const carX = big ? 6 : 96, carY = big ? 148 - 46 - 22 : 148 - 2 - 21;
  return `<header class="hd" style="height:${H}px">${artC(H, 148, big, dark)}
<img class="hcar${on ? " mv-bob" : ""}" src="${B("sedan-side")}" alt="" style="left:${carX}px;top:${carY}px;width:62px">
${top}<div class="r2"><div><div class="lb">صافي اليوم ${chips()}</div>${am}</div></div></header>`;
}

// ── رأسُ الراكب بنسخه
function riderHead(v, { dark }) {
  const top = r1({ pill: false, on: false, dark, initial: "ع" });
  const sw = `<button class="sw">${ico("swap", 16)}تاكسي المدينة</button>`;
  if (v === "A") {
    const H = 180;
    return `<header class="hd" style="height:${H}px">${artA(H, 144, true, dark)}
<img class="hcar mv-bob" src="${B("sedan-side")}" alt="" style="left:16px;top:${144 - 44}px;width:128px">
${top}<div class="r2"><div><div class="svn">مريح</div><div style="margin-top:4px">${sw}</div></div></div></header>`;
  }
  if (v === "B") {
    const H = 176;
    return `<header class="hd" style="height:${H}px">${artB(H, 108)}
<img class="hcar mv-bob" src="${B("car-comfort-day")}" alt="" style="left:10px;top:76px;width:136px">
${top}<div class="r2"><div><div class="svn">مريح</div><div style="margin-top:4px">${sw}</div></div></div></header>`;
  }
  const H = 180;
  return `<header class="hd" style="height:${H}px">${artHills(H, dark)}
<img class="hcar mv-bob" src="${B("sedan-side")}" alt="" style="left:22px;top:${H - 44 - 40}px;width:104px;rotate:5deg">
${top}<div class="r2"><div><div class="svn">مريح</div><div style="margin-top:4px">${sw}</div></div></div></header>`;
}

const streets = `<svg viewBox="0 0 170 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="var(--mps)" stroke-width="6" stroke-linecap="round"><path d="M-10 52H74a10 10 0 0 1 10 10v118"/><path d="M84 96h96"/><path d="M40 -10v62"/><path d="M130 -10v106"/><path d="M-10 128h60a10 10 0 0 0 10-10V52"/></g></svg>`;
const bigStreets = `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="var(--mps)" stroke-linecap="round"><path d="M-10 160H250a16 16 0 0 1 16 16v700" stroke-width="12"/><path d="M266 330h140" stroke-width="10"/><path d="M90 -10v170" stroke-width="9"/><path d="M-10 420h150a14 14 0 0 0 14-14V160" stroke-width="10"/><path d="M330 -10v340" stroke-width="8"/><path d="M-10 560h276" stroke-width="8"/><path d="M60 560v300" stroke-width="7"/></g><path d="M154 300V174a14 14 0 0 1 14-14h82a16 16 0 0 1 16 16v250" fill="none" stroke="#F05A28" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="266" cy="430" r="9" fill="#F05A28" stroke="#fff" stroke-width="3"/><circle cx="154" cy="304" r="8" fill="#14161A" stroke="#fff" stroke-width="3"/></svg>`;

const navBar = (items) => `<nav class="nav" aria-label="التنقّل">${items
  .map(([n, t, c]) => (c ? `<a class="ni c" href="#"><span class="hb">${ico(n, 24)}</span>${t}</a>` : `<a class="ni" href="#">${ico(n, 22)}${t}</a>`))
  .join("")}</nav>`;
const capNav = navBar([["chart", "الأرباح"], ["route", "رحلاتي"], ["home", "الرئيسية", 1], ["star", "المستوى"], ["person", "حسابي"]]);
const riderNav = navBar([["route", "رحلاتي"], ["wallet", "المحفظة"], ["home", "الرئيسية", 1], ["tag", "عروضي"], ["person", "حسابي"]]);

function capPhone(v, o) {
  const cls = `ph ${o.dark ? "dk" : "lt"}${o.pat ? " p" + o.pat : ""}`;
  return `<section class="${cls}"><div class="bgp"></div>${o.head ?? capHead(v, o)}
<div class="bar"><span class="kn">${ico("power", 22)}</span><div class="tx"><b>${o.on ? "تستقبل الطلبات" : "اسحب لتبدأ الاستقبال"}</b><span>${o.on ? "اسحب للتوقّف" : "أو اضغط ثمّ أكّد"}</span></div><span class="ar">${ico("dchev", 20)}</span></div>
<div class="bd">
<div class="two"><div class="map">${streets}<img src="${B("car-top")}" alt=""></div>
<div class="tiles">
<div class="tile"><span class="gi">${ico("shield", 18)}</span><div><b>الاشتراك</b><span>يبقى 30 يوماً</span></div></div>
<div class="tile"><img src="${B("art-wheel")}" alt=""><div><b>المركبة</b><span>مريح · أبيض</span></div></div>
<div class="tile"><img src="${B("art-passes")}" alt=""><div><b>خدماتي</b><span>16 خدمة</span></div></div>
</div></div>
<div class="card"><span class="ci">${ico("nav", 24)}</span><div class="gr"><b>بين المدن</b><span>أعلن رحلتك بين مدينتين — بتصريحٍ بعد فحص مركبتك</span></div><span class="cv">${ico("chevL", 20)}</span></div>
<div class="bn"><b>كن كابتن TAXO</b>${wm(22, "#fff", "#F05A28")}<span class="ct num">4/10</span></div>
</div>${capNav}${o.cut ? `<div class="cut" style="top:${o.cut}px"><em>يبدأ المحتوى هنا</em></div>` : ""}</section>`;
}

function riderPhone(v, o) {
  const cls = `ph ${o.dark ? "dk" : "lt"}${o.pat ? " p" + o.pat : ""}`;
  return `<section class="${cls}"><div class="bgp"></div>${o.head ?? riderHead(v, o)}
<div class="bar s"><div class="q">${ico("search", 22)}إلى أين؟</div><span class="kn">${ico("back", 22)}</span></div>
<div class="bd">
<div class="two"><div class="map">${streets}<span class="me"></span><div class="mt"><i></i>لا كباتن قريبون الآن</div></div>
<div class="tiles">
<div class="tile"><span class="gi">${ico("home", 18)}</span><div><b>البيت</b><span>أضف عنوان البيت</span></div></div>
<div class="tile"><span class="gi">${ico("doc", 18)}</span><div><b>العمل</b><span>أضف عنوان العمل</span></div></div>
<div class="tile"><span class="gi">${ico("pin", 18)}</span><div><b>أماكني</b><span>المحفوظة</span></div></div>
</div></div>
<div class="bn"><b>تابع كل جديد</b>${wm(22, "#fff", "#F05A28")}<span class="ct num">1/17</span></div>
<div class="svcs">
<div class="svc"><span class="sq"><img src="${B("art-plane")}" alt=""></span>المطار</div>
<div class="svc"><span class="sq"><img src="${B("svc-scheduled")}" alt=""></span>مجدولة</div>
<div class="svc"><span class="sq"><img src="${B("svc-hourly")}" alt=""></span>بالساعة</div>
<div class="svc"><span class="sq"><span class="grid4"><i></i><i></i><i></i><i></i></span></span><span class="bdg num">7</span>كلّ الخدمات</div>
</div>
</div>${riderNav}${o.cut ? `<div class="cut" style="top:${o.cut}px"><em>يبدأ المحتوى هنا</em></div>` : ""}</section>`;
}

// رأسٌ نحيفٌ للشاشات الداخليّة (الروحُ نفسُها)
const slimHead = (title, dark, art = "A") => {
  const H = 96;
  const a = art === "B" ? artB(H, 60) : artA(H, 86, false, dark).replace(/<rect[^>]*><\/rect>/, "");
  return `<header class="hd slim" style="height:${H}px;border-radius:0 0 26px 26px">${a}<div class="r1"><button class="ib" aria-label="رجوع">${ico("fwd", 20)}</button><div class="tt">${title}</div></div></header>`;
};

function accountPhone(o) {
  const cls = `ph ${o.dark ? "dk" : "lt"} p${o.pat}`;
  const li = (n, t) => `<div class="li">${ico(n, 21)}<span class="gr">${t}</span>${ico("chevL", 18, 'class="cv"')}</div>`;
  return `<section class="${cls}"><div class="bgp"></div>${slimHead("حسابي", o.dark)}
<div class="bd">
<div class="prof"><span class="pa">ز</span><div><b>حساب تجربة</b><span>كابتن · مريح</span></div></div>
<div class="sec">الإعدادات</div>
<div class="list">${li("taxi", "المركبة والوثائق")}${li("shield", "الاشتراك")}${li("bell", "الإشعارات والنغمة")}${li("globe", "اللغة")}</div>
<div class="sec">الدعم</div>
<div class="list">${li("help", "المساعدة")}${li("doc", "الشروط والخصوصيّة")}${li("logout", "تسجيل الخروج")}</div>
<p class="note">هذا السطرُ مكتوبٌ فوق النقش مباشرةً ليُختبر وضوحُ القراءة: رقمُ الإصدار، ورقمُ الدعم، وأيُّ ملاحظةٍ صغيرة تبقى مقروءةً بلا عناء.</p>
</div>${capNav}</section>`;
}

function mapPhone(o) {
  const cls = `ph ${o.dark ? "dk" : "lt"} p${o.pat}`;
  return `<section class="${cls}"><div class="fullmap">${bigStreets}</div>
<div class="sheet"><div class="grab"></div><b>الكابتن في الطريق إليك</b><span>يصل خلال 4 دقائق · مريح · أبيض</span>
<div style="display:flex;gap:10px;margin-top:14px"><button class="btn g" style="flex:1;justify-content:center;margin:0">${ico("phone", 18)}اتّصال</button><button class="btn" style="flex:1;justify-content:center;margin:0">${ico("share", 18)}مشاركة الرحلة</button></div></div></section>`;
}

const head = (title) => `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">
<style>${CSS}</style>
</helmet>`;
const tail = (w, h) => `</x-dc>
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
// صيغةُ اللوحة تطلب إغلاقَ كلِّ عنصرٍ صراحةً — لا «/>» في رسوم SVG
const closeAll = (html) => html.replace(/<(path|circle|rect|line|polyline|ellipse)\b([^<>]*?)\s*\/>/g, "<$1$2></$1>");
const put = (file, html) => {
  const out = closeAll(html);
  if (/<(path|circle|rect)\b[^<>]*\/>/.test(out)) throw new Error("بقي عنصرٌ بلا إغلاق في " + file);
  writeFileSync(path.join(proj, file), out);
};
const col = (title, sub, phone) => `<div class="col"><div class="cap"><b>${title}</b><span>${sub}</span></div>${phone}</div>`;
const boards = {};
function board(file, title, lead, cols, opts = {}) {
  const n = cols.length;
  const w = 96 + n * 390 + (n - 1) * 56;
  const h = opts.h ?? 1100;
  const html = `${head(title)}
<div class="board" style="width:${w}px;height:${h}px">
<h1>${title}</h1>
<p class="lead">${lead}</p>
<div class="row">
${cols.join("\n")}
</div>
</div>
${tail(w, h)}`;
  put(file, html);
  boards[file] = { w, h, title };
}

// مكتبةً (TAXO_LIB=1): تُصدَّر اللبناتُ وحدَها ولا تُكتب أوراقُ هذه اللوحة
if (!process.env.TAXO_LIB) {
const ZERO = { on: false, amount: "0", trips: "لا رحلات بعد", hours: "0 ساعة" };
const BIG = { on: true, amount: "1,248.750", trips: "14 رحلة", hours: "9 ساعات" };
const CAPV = {
  A: ["النسخة أ — «الطريق»", "السيارةُ تقف على خطّ طريقٍ يمتدّ تحت الرقم، وخلفها قرصُ ضوءٍ ناعم. حين يتّصل الكابتن يتحرّك خطُّ الطريق بهدوء وتهتزّ السيارةُ اهتزازَ المحرّك."],
  B: ["النسخة ب — «التقاطع»", "شريطا علامة TAXO نفسُها يتقاطعان خلف السيارة، وومضةُ ضوءٍ تسري في أحدهما كلَّ بضع ثوانٍ. أقربُ النسخ إلى الرأس الحاليّ: السيارةُ نفسُها بزاويتها، في ثلثَي المساحة."],
  C: ["النسخة ج — «نبض اليوم»", "خطُّ دخل اليوم نفسُه هو الرسم: هادئٌ مستوٍ والربحُ صفر، ويعلو قمماً كلّما كبر الرقم، والسيارةُ عند «الآن». الرأسُ يحكي يومَ الكابتن بلا كلمةٍ زائدة."],
};
for (const v of ["A", "B", "C"]) {
  board(
    `Captain-${v}.dc.html`,
    `الكابتن · ${CAPV[v][0]}`,
    CAPV[v][1] + " كلُّ ما في الرأس الحاليّ باقٍ: العلامة، حالةُ الاتصال، المظهر، الإشعارات، الحساب، صافي اليوم، عددُ الرحلات والساعات.",
    [
      col("نهاريّ · الربحُ صفر", "غيرُ متّصل، أوّلَ اليوم", capPhone(v, { ...ZERO, dark: false })),
      col("نهاريّ · رقمٌ كبير", "متّصل، بعد يومِ عملٍ طويل", capPhone(v, { ...BIG, dark: false })),
      col("ليليّ · الربحُ صفر", "غيرُ متّصل", capPhone(v, { ...ZERO, dark: true })),
      col("ليليّ · رقمٌ كبير", "متّصل", capPhone(v, { ...BIG, dark: true })),
    ],
  );
}
const RIDV = {
  A: ["النسخة أ — «الطريق»", "الروحُ نفسُها: سيارةُ الخدمة المختارة على خطّ طريقٍ يتحرّك بهدوء، وقرصُ ضوءٍ خلفها."],
  B: ["النسخة ب — «التقاطع»", "شريطا العلامة يتقاطعان خلف السيارة، وومضةُ ضوءٍ تسري في أحدهما. السيارةُ بزاويتها الحاليّة نفسِها."],
  C: ["النسخة ج — «الأفق»", "تلّتان ناعمتان تصعدهما السيارة، وشمسٌ في النهار وقمرٌ في الليل — الرأسُ يتبع وقتَ اليوم."],
};
for (const v of ["A", "B", "C"]) {
  board(
    `Rider-${v}.dc.html`,
    `الراكب · ${RIDV[v][0]}`,
    RIDV[v][1] + " كلُّ ما في الرأس الحاليّ باقٍ: العلامة، المظهر، الإشعارات، الحساب، اسمُ الخدمة وزرُّ تبديلها.",
    [col("نهاريّ", "الرئيسيّة", riderPhone(v, { dark: false })), col("ليليّ", "الرئيسيّة", riderPhone(v, { dark: true }))],
  );
}

// ── المقارنة: الحاليّة مقابل الجديدة (الورقةُ الأولى في اللوحة)
const PICK = process.env.PICK_CAP || "A", PICKR = process.env.PICK_RIDER || "A";
board(
  "Main.dc.html",
  "الرئيسيّةُ الحاليّة مقابل الجديدة",
  "اللقطتان اليُمنيان في كلِّ زوجٍ من تطبيقَي التجربة على S21 اليوم (خادمُ التجربة، حسابُ تجربة). الخطُّ الأزرق المتقطّع يعلّم أين يبدأ المحتوى تحت الرأس: نزل الرأسُ مع شريطه من نحو 36٪ من الشاشة إلى نحو 25٪، فيظهر تحته صفٌّ كاملٌ إضافيّ بلا تمرير — ولا معلومةَ ولا زرَّ ضاع.",
  [
    col("الكابتن · الحاليّة", "لقطةٌ من التطبيق التجريبيّ (النسخة 2144)", `<section class="ph lt"><img class="shotimg" src="${B("now-captain")}" alt="رئيسيّة الكابتن الحاليّة"><div class="cut" style="top:302px"><em>يبدأ المحتوى هنا</em></div></section>`),
    col("الكابتن · الجديدة", `النسخة ${PICK === "A" ? "أ" : PICK === "B" ? "ب" : "ج"} مع النقش الخفيف`, capPhone(PICK, { ...ZERO, dark: false, pat: 1, cut: PICK === "B" ? 208 : 212 })),
    col("الراكب · الحاليّة", "لقطةٌ من التطبيق التجريبيّ (النسخة 2143)", `<section class="ph dk"><img class="shotimg" src="${B("now-rider")}" alt="رئيسيّة الراكب الحاليّة"><div class="cut" style="top:271px"><em>يبدأ المحتوى هنا</em></div></section>`),
    col("الراكب · الجديدة", `النسخة ${PICKR === "A" ? "أ" : PICKR === "B" ? "ب" : "ج"} مع النقش الخفيف`, riderPhone(PICKR, { dark: true, pat: 1, cut: PICKR === "B" ? 204 : 208 })),
  ],
);

// ── النقش بنسختَيه
for (const p of [1, 2]) {
  board(
    `Pattern-${p}.dc.html`,
    p === 1 ? "النقش · النسخة الخفيفة" : "النقش · النسخة الأوضح قليلاً",
    (p === 1 ? "نقشٌ من أيقونات TAXO نفسِها (السيارة، الدبّوس، الطريق، المحفظة، النجمة، الجرس…) ومعها تقاطعُ العلامة، بشفافيّةٍ خفيفةٍ جدّاً — يُحَسّ ولا يُرى." : "النقشُ نفسُه بوضوحٍ أعلى قليلاً — يُرى من أوّل نظرة ويبقى خلف النصّ.") +
      " يظهر على خلفيّة الصفحة وحدَها: البطاقاتُ والقوائمُ والأوراقُ والخرائطُ بلا نقش. وهو صورةٌ صغيرةٌ واحدة تتكرّر، فلا يبطئ الهاتف.",
    [
      col("نهاريّ · قائمةٌ ونصّ", "«حسابي» — وسطرٌ مكتوبٌ فوق النقش مباشرةً", accountPhone({ dark: false, pat: p })),
      col("نهاريّ · الرئيسيّة", "الكابتن", capPhone("A", { ...ZERO, dark: false, pat: p })),
      col("ليليّ · قائمةٌ ونصّ", "«حسابي»", accountPhone({ dark: true, pat: p })),
      col("ليليّ · الرئيسيّة", "الراكب", riderPhone("A", { dark: true, pat: p })),
      col("الخريطة · بلا نقش", "لا نقشَ فوق الخريطة ولا فوق الورقة السفليّة", mapPhone({ dark: false, pat: p })),
    ],
  );
}

// ── نشمي: الأماكنُ المختارة (للأردن وحدَه)
const page = (dark, title, inner, nav, art) => `<section class="ph ${dark ? "dk" : "lt"} p1"><div class="bgp"></div>${slimHead(title, dark, art)}<div class="bd">${inner}</div>${nav}</section>`;
const nashmi = [
  col("١ · الراكب: «رحلاتي» وهي فارغة", "مرّةً واحدة في عمر الحساب تقريباً: قبل أوّل مشوار. صورةُ نشمي يفتح الباب بدل الرسم العامّ.",
    page(false, "رحلاتي", `<div class="empty"><img class="pic" src="${B("n-door")}" alt="نشمي يفتح باب السيارة"><h2>لا رحلات بعد</h2><p>مشاويرك القادمة والسابقة تظهر هنا.</p><a class="btn" href="#">اطلب مشواراً</a></div>`, riderNav)),
  col("٢ · الراكب: «ادعُ صديقاً»", "صفحةٌ يفتحها الراكبُ بنفسه. نشمي يعرض التطبيق على هاتفه — صورةٌ دائريّة صغيرة فوق رمز الدعوة.",
    page(false, "ادعُ صديقاً", `<div class="empty"><img class="rnd" src="${B("n-phone")}" alt="نشمي يعرض تطبيق TAXO"><h2>ادعُ صديقاً</h2><p>شارك رمزك مع من تحبّ.</p><div class="code num">TAXO-XXXX</div><a class="btn" href="#">${ico("share", 18)}مشاركة الرمز</a></div>`, riderNav)),
  col("٣ · الراكب: صفحةُ خدمة المطار", "صورةُ نشمي في المطار رأساً لصفحة الخدمة. وما كان «قريباً» يبقى «قريباً».",
    page(false, "رحلة المطار", `<div class="empty"><img class="pic" src="${B("n-airport")}" alt="نشمي في المطار يحمل لافتة TAXO"><h2>رحلة المطار</h2><span class="soon">قريباً</span><p>من البيت إلى المطار ومن المطار إلى البيت.</p></div>`, riderNav)),
  col("٤ · التطبيقان: الإشعاراتُ وهي فارغة", "صورةٌ دائريّة صغيرة مع فنجان القهوة: «لا جديد». تختفي عند أوّل إشعار.",
    page(true, "الإشعارات", `<div class="empty" style="padding-top:60px"><img class="rnd" src="${B("n-stairs")}" alt="نشمي يشرب القهوة" style="object-position:22% 30%"><h2>لا إشعارات جديدة</h2><p>حين يصلك جديدٌ تجده هنا.</p></div>`, riderNav)),
  col("٥ · الكابتن: «طلبك قيد المراجعة»", "شاشةُ انتظارٍ لا عملَ فيها بعد التسجيل: نشمي خلف المقود يرحّب بالكابتن الجديد.",
    page(false, "طلبك قيد المراجعة", `<div class="empty"><img class="pic" src="${B("n-drive")}" alt="نشمي خلف المقود"><h2>طلبك قيد المراجعة</h2><p>نراجع وثائقك عادةً خلال 24 ساعة، ونرسل لك إشعاراً فور الاعتماد.</p></div>`, "")),
  col("٦ · الكابتن: «رحلاتي» وهي فارغة", "قبل أوّل رحلةٍ للكابتن وحدَها. خارج القيادة والأرباح والديون.",
    page(false, "رحلاتي", `<div class="empty"><img class="pic" src="${B("n-stairs")}" alt="نشمي يشرب القهوة على الدرج"><h2>لا رحلات بعد</h2><p>رحلاتك تظهر هنا بعد أوّل طلبٍ تقبله.</p></div>`, capNav)),
  col("ليبيا والجزائر · الشاشةُ نفسُها بلا نشمي", "المفتاحُ في لوحة الإدارة لكلِّ دولة: الأردن مُشعَل، وليبيا والجزائر مطفأ — فتظهر الشاشةُ كاملةً برسمها العاديّ.",
    page(false, "رحلاتي", `<div class="empty" style="padding-top:60px"><span class="gl">${ico("route", 44)}</span><h2>لا رحلات بعد</h2><p>مشاويرك القادمة والسابقة تظهر هنا.</p><a class="btn" href="#">اطلب مشواراً</a></div>`, riderNav)),
  `<div class="rules" style="margin-top:78px"><h2>قواعدُ ظهور نشمي</h2><ul>
<li>نشمي الواقعيُّ المعتمد وحدَه، من صوره الخمس الرسميّة — لا رسمَ كرتونيّاً.</li>
<li>ستّةُ أماكن فقط، كلُّها لحظاتُ فراغٍ أو صفحاتٌ يفتحها المستخدمُ بنفسه.</li>
<li>صورةٌ ساكنة داخل الصفحة: لا صوت، لا نافذةَ تقطع العمل، لا تغطّي زرّاً، ولا تؤخّر خطوة.</li>
<li>لا يظهر أبداً: أثناء الرحلة أو قيادة الكابتن، في الدفع والمحفظة والديون، في الطوارئ والشكاوى والدعم.</li>
<li>لا يتكرّر: الشاشاتُ الفارغة تختفي صورتُها عند أوّل رحلةٍ أو إشعار.</li>
<li>مفتاحُ تشغيلٍ وإيقاف في لوحة الإدارة لكلِّ دولة — مُشعَلٌ للأردن وحدَه.</li>
</ul></div>`,
];
{
  const n = 8, w = 96 + n * 390 + (n - 1) * 56, h = 1120, title = "نشمي داخل التطبيقَين — الأردن وحدَه";
  const html = `${head(title)}
<div class="board" style="width:${w}px;height:${h}px">
<h1>${title}</h1>
<p class="lead">الغايةُ أن يألفه الناسُ من غير إعلان: يظهر في لحظاتٍ قليلةٍ هادئة، صورةً ساكنةً داخل الصفحة. كلُّ عمودٍ مكانٌ واحدٌ مقترَح، وتحته متى يظهر.</p>
<div class="row">
${nashmi.join("\n")}
</div>
</div>
${tail(w, h)}`;
  put("Nashmi.dc.html", html);
  boards["Nashmi.dc.html"] = { w, h, title };
}

// ── فهرسُ اللوحة
const place = {
  "Main.dc.html": [0, 0],
  "Captain-A.dc.html": [0, 1500], "Captain-B.dc.html": [1908, 1500], "Captain-C.dc.html": [3816, 1500],
  "Rider-A.dc.html": [0, 3000], "Rider-B.dc.html": [1012, 3000], "Rider-C.dc.html": [2024, 3000],
  "Pattern-1.dc.html": [0, 4500], "Pattern-2.dc.html": [2354, 4500],
  "Nashmi.dc.html": [0, 6000],
};
const order = Object.keys(place);
const canvas = {
  v: 3,
  createdOnFiles: { v: 1, at: "2026-12-25T13:30:00Z" },
  title: "TAXO — الرأس البرتقاليّ والنقش ونشمي (٢٥/١٢)",
  launch: { view: "canvas" },
  pages: [],
  boards: Object.fromEntries(order.map((f) => [f, { x: place[f][0], y: place[f][1], w: boards[f].w, h: boards[f].h, title: boards[f].title }])),
  order,
  notes: process.env.NO_NOTES ? {} : {
    t0: { x: 0, y: -330, text: "١ · المقارنة: الحاليّة مقابل الجديدة", kind: "title1", maxW: 1800 },
    t1: { x: 0, y: 1170, text: "٢ · رأسُ الكابتن — ثلاثُ نسخ", kind: "title1", maxW: 5600 },
    t2: { x: 0, y: 2670, text: "٣ · رأسُ الراكب — ثلاثُ نسخ", kind: "title1", maxW: 2900 },
    t3: { x: 0, y: 4170, text: "٤ · نقشُ الخلفيّات — نسختان", kind: "title1", maxW: 4600 },
    t4: { x: 0, y: 5670, text: "٥ · نشمي — الأماكنُ المختارة", kind: "title1", maxW: 3600 },
  },
  designSystems: [],
};
writeFileSync(path.join(proj, "canvas.json"), JSON.stringify(canvas, null, 1));
for (const f of order) console.log(f, boards[f].w + "×" + boards[f].h, existsSync(path.join(proj, f)) ? "✓" : "✗");
}
export { B, G, ico, wm, CSS, artA, r1, capNav, riderNav, navBar, streets, bigStreets, head, tail, closeAll, col, slimHead, capHead, riderHead, capPhone, riderPhone, root, proj };
