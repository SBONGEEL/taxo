// مولِّدُ اللوحة العاشرة (٢٥/١٢، الأمرُ الرابع): الرأسُ «الطريق» مطوَّراً بنسختَين لكلِّ تطبيق، وعائلةُ نشمي بشكلَين على الأفكار الأربع.
// يستعمل لبناتِ build9.mjs مكتبةً. الاستعمال: node build10.mjs
import { writeFileSync } from "node:fs";
import path from "node:path";

process.env.TAXO_CANVAS = "canvas10";
process.env.TAXO_LIB = "1";
const L = await import("./build9.mjs");
const { B, G, ico, wm, r1, artA, capPhone, riderPhone, capHead, riderHead, slimHead, col, proj } = L;

let seq = 0;
const uid = () => "u" + ++seq;

// ───────────────────────── الرأسُ المطوَّر ─────────────────────────
const wave = (x0, x1, P, y, A, bottom) => {
  let d = `M${x0} ${y}`;
  for (let x = x0; x < x1; x += P) d += `Q${x + P / 4} ${y - 2 * A} ${x + P / 2} ${y}T${x + P} ${y}`;
  return d + `V${bottom}H${x0}Z`;
};
// الطريقُ نفسُه للنسختَين: شريطٌ بحافّةٍ مضيئة وخطٌّ متقطّع يتحرّك حين الاتصال، وظلٌّ ناعم تحت السيارة
function road(H, baseY, on, dark, gloss) {
  const u = uid();
  const ink = dark ? "#FFF4EC" : "#14161A";
  return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true">
<defs>
<linearGradient id="${u}a" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop offset="0" stop-color="${ink}" stop-opacity="0"/><stop offset=".1" stop-color="${ink}" stop-opacity=".85"/><stop offset=".62" stop-color="${ink}" stop-opacity=".5"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient>
<linearGradient id="${u}b" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop offset="0" stop-color="${dark ? "#000" : "#14161A"}" stop-opacity="0"/><stop offset=".1" stop-color="${dark ? "#000" : "#14161A"}" stop-opacity="${gloss ? 0.3 : 0.2}"/><stop offset=".7" stop-color="${dark ? "#000" : "#14161A"}" stop-opacity="${gloss ? 0.14 : 0.1}"/><stop offset="1" stop-color="${dark ? "#000" : "#14161A"}" stop-opacity="0"/></linearGradient>
<linearGradient id="${u}c" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".12" stop-color="#fff" stop-opacity="${dark ? 0.3 : 0.6}"/><stop offset=".6" stop-color="#fff" stop-opacity="${dark ? 0.1 : 0.2}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="${u}s" gradientUnits="userSpaceOnUse" cx="78" cy="${baseY + 3}" r="62" gradientTransform="translate(0 ${(baseY + 3) * 0.92}) scale(1 .08)"><stop offset="0" stop-color="#000" stop-opacity="${dark ? 0.6 : 0.36}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>
<path d="M0 ${baseY + 3}H390" stroke="url(#${u}b)" stroke-width="15" fill="none"/>
<path d="M0 ${baseY - 4.5}H390" stroke="url(#${u}c)" stroke-width="1.2" fill="none"/>
<path d="M8 ${baseY + 4}H382" stroke="url(#${u}a)" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="14 10" fill="none"${on ? ' class="mv-dash"' : ""}/>
<rect x="10" y="${baseY - 4}" width="140" height="14" fill="url(#${u}s)"/>
</svg>`;
}
// م١ «أفق الطريق»: شمسٌ نهاراً وقمرٌ ونجومٌ ليلاً، وتلالٌ بعيدةٌ وقريبة تمرّ بسرعتَين، وأعمدةُ طريقٍ صغيرة
function sceneE1(H, baseY, on, dark) {
  const sky = dark
    ? `<path d="M34 ${baseY - 50}a12 12 0 1 0 12 15a9.5 9.5 0 0 1 -12 -15z" fill="#FFF4EC" opacity=".95"/>` +
      [[14, 88, 1.3, 0], [66, 82, 1, 0.7], [92, 96, 1.4, 1.3], [124, 86, 1, 0.4], [150, 100, 1.2, 1.8], [182, 90, 0.9, 1.1]]
        .map(([x, y, r, d]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFF4EC" class="mv-tw" style="animation-delay:${d}s"/>`)
        .join("")
    : `<circle cx="40" cy="${baseY - 37}" r="27" fill="#fff" opacity=".2" class="mv-sunp"/><circle cx="40" cy="${baseY - 37}" r="15.5" fill="#FFE9C7"/>`;
  const posts = Array.from({ length: 8 }, (_, i) => `M${-96 + i * 96} ${baseY - 4}v-7`).join("");
  return `<svg class="art fade${on ? "" : " still"}" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true">
${sky}
<g${on ? ' class="mv-far"' : ""}><path d="${wave(-260, 780, 260, baseY - 20, 14, baseY + 2)}" fill="${dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.3)"}"/></g>
<g${on ? ' class="mv-near"' : ""}><path d="${wave(-170, 680, 170, baseY - 9, 7, baseY + 2)}" fill="${dark ? "rgba(0,0,0,.32)" : "rgba(20,22,26,.13)"}"/></g>
<g${on ? ' class="mv-posts"' : ""}><path d="${posts}" stroke="${dark ? "#FFF4EC" : "#14161A"}" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" fill="none"/></g>
</svg>`;
}
// م٢ «أضواء المدينة»: أفقُ مبانٍ بنوافذَ تلمع، وأعمدةُ إنارةٍ تمرّ، وطريقٌ لامع، ولمعةُ ضوءٍ تعبر الرأس
function sceneE2(H, baseY, on, dark) {
  const base = baseY - 4;
  const blocks = [[0, 22, 30], [26, 16, 44], [46, 26, 24], [76, 14, 52], [94, 24, 34], [122, 18, 22], [144, 20, 46], [168, 26, 28], [198, 14, 38], [216, 20, 20]];
  let sky = "", win = "";
  for (let k = -1; k < 3; k++)
    for (const [x, w, h] of blocks) {
      const X = k * 240 + x;
      sky += `M${X} ${base}v${-h}h${w}v${h}z`;
      if (h > 30) for (let r = 0; r < Math.floor((h - 10) / 9); r++) win += `<rect x="${X + 3 + ((r * 5) % (w - 7))}" y="${base - h + 6 + r * 9}" width="2.6" height="3.4" rx=".6" fill="${dark ? "#FFD9A0" : "#fff"}" opacity="${dark ? 0.9 : 0.6}"${dark ? ` class="mv-tw" style="animation-delay:${((r * 7 + x) % 23) / 10}s"` : ""}/>`;
    }
  let lamps = "";
  for (let i = -1; i < 6; i++) {
    const x = i * 130 + 20;
    lamps += `<path d="M${x} ${base}V${base - 30}q0 -5 5 -5h6" stroke="${dark ? "#FFF4EC" : "#14161A"}" stroke-opacity=".6" stroke-width="1.6" stroke-linecap="round" fill="none"/><circle cx="${x + 11}" cy="${base - 34}" r="7" fill="#FFE2B8" opacity="${dark ? 0.3 : 0.22}"/><circle cx="${x + 11}" cy="${base - 34}" r="2.3" fill="#FFF1D6"/>`;
  }
  const u = uid();
  return `<svg class="art fade${on ? "" : " still"}" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true">
<defs><radialGradient id="${u}g" gradientUnits="userSpaceOnUse" cx="80" cy="${baseY - 8}" r="120"><stop offset="0" stop-color="#fff" stop-opacity="${dark ? 0.16 : 0.34}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect x="0" y="0" width="240" height="${H}" fill="url(#${u}g)"/>
<g${on ? ' class="mv-city"' : ""}><path d="${sky}" fill="${dark ? "rgba(0,0,0,.34)" : "rgba(255,255,255,.32)"}"/>${win}</g>
<g${on ? ' class="mv-lamps"' : ""}>${lamps}</g>
</svg>`;
}
// ما يُرسم فوق السيارة: غبارُ السرعة (م١) أو ضوءُ المصباح واللمعة (م٢)
function front(v, H, baseY, on, dark) {
  if (!on) return "";
  if (v === "E1")
    return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true"><g stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M140 ${baseY - 1.5}h12" class="mv-streak"/><path d="M144 ${baseY + 8.5}h16" class="mv-streak" style="animation-delay:.6s"/></g></svg>`;
  const u = uid();
  return `<svg class="art" viewBox="0 0 390 ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="${u}h" gradientUnits="userSpaceOnUse" cx="20" cy="${baseY - 15}" r="26"><stop offset="0" stop-color="#FFF1D6" stop-opacity="${dark ? 0.85 : 0.6}"/><stop offset="1" stop-color="#FFF1D6" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="${baseY - 15}" r="26" fill="url(#${u}h)" class="mv-sunp"/></svg><div class="sheen mv-sheen"></div>`;
}
const scene = (v, H, baseY, on, dark) => (v === "E1" ? sceneE1(H, baseY, on, dark) : sceneE2(H, baseY, on, dark)) + road(H, baseY, on, dark, v === "E2");

function capHeadE(v, { on, amount, trips, hours, dark }) {
  const H = 184, baseY = 148;
  const chips = `<span class="chips"><span class="ch">${trips}</span><span class="ch">${hours}</span></span>`;
  return `<header class="hd" style="height:${H}px">${scene(v, H, baseY, on, dark)}
<img class="hcar${on ? " mv-bob" : ""}" src="${B("sedan-side")}" alt="" style="left:16px;top:${baseY - 42}px;width:122px">
${front(v, H, baseY, on, dark)}
${r1({ pill: true, on, dark, initial: "ز" })}<div class="r2"><div><div class="lb">صافي اليوم ${chips}</div><div class="am"><span class="num">${amount}</span><span class="cur">د.أ</span></div></div></div></header>`;
}
function riderHeadE(v, { dark }) {
  const H = 180, baseY = 144;
  return `<header class="hd" style="height:${H}px">${scene(v, H, baseY, true, dark)}
<img class="hcar mv-bob" src="${B("sedan-side")}" alt="" style="left:16px;top:${baseY - 44}px;width:128px">
${front(v, H, baseY, true, dark)}
${r1({ pill: false, on: false, dark, initial: "ع" })}<div class="r2"><div><div class="svn">مريح</div><div style="margin-top:4px"><button class="sw">${ico("swap", 16)}تاكسي المدينة</button></div></div></div></header>`;
}

// ───────────────────────── نشمي: شكلان من الهندسة نفسِها ─────────────────────────
const NP = {
  dome: "M31 47C31 24 89 24 89 47Z",
  brim: "M25 47.5Q60 39 95 47.5Q96.5 51 93 52Q60 45.5 27 52Q23.5 51 25 47.5Z",
  beardF: "M31 62C28 88 42 110 60 113C78 110 92 88 89 62C84 73 73 78 60 78C47 78 36 73 31 62Z",
  beardO: "M31 62C28 88 42 110 60 113C78 110 92 88 89 62",
  beardM: "M42 81C45 93 53 98 60 98C67 98 75 93 78 81C72 85 66 86 60 86C54 86 48 85 42 81Z",
  must: "M60 78C55 73.5 47 73.5 41.5 78.5C37.5 82 32.5 80.5 31.5 75.5C34.5 78.5 37.5 78 39.5 76C45.5 70 55 70 60 74Z",
  vest: "M14 122C14 101 34 94 60 94S106 101 106 122Z",
  hand: "M-6 0C-9 -4 -10 -10 -9 -15a2.4 2.4 0 0 1 4.6 -0.6l0.6 4V-19a2.4 2.4 0 0 1 4.8 0v6.5l0.5 -6a2.3 2.3 0 0 1 4.6 0.4l-0.4 7 1.2 -3.6a2.2 2.2 0 0 1 4.2 1.4C10 -6 9 -2 6 0Z",
};
const VB = { bust: [4, 16, 116, 104], head: [20, 18, 80, 98], mark: [22, 20, 76, 80] };
const cross = (a, b) => `<rect x="58.4" y="29" width="3.2" height="13" rx="1.6" transform="rotate(40 60 35.5)" fill="${a}"/><rect x="58.4" y="29" width="3.2" height="13" rx="1.6" transform="rotate(-40 60 35.5)" fill="${b}"/>`;
const lenses = (fill) => `<rect x="32" y="51" width="25" height="17" rx="6" fill="${fill}"/><rect x="63" y="51" width="25" height="17" rx="6" fill="${fill}"/>`;
const glint = `<path d="M37 57l5 -3.4M68 57l5 -3.4" stroke="#fff" stroke-width="1.7" stroke-linecap="round" fill="none" class="n-glint"/>`;
const mustBoth = (attr) => `<path d="${NP.must}" ${attr}/><path d="${NP.must}" transform="translate(120 0) scale(-1 1)" ${attr}/>`;

function nashmi(style, kind, w, o = {}) {
  const [x, y, vw, vh] = VB[kind];
  const h = Math.round((w * vh) / vw);
  const bust = kind === "bust", mark = kind === "mark";
  let body;
  if (style === 2) {
    // «الملصق»: مساحاتٌ ملوّنة مسطّحة بحافّةٍ بيضاء كالملصق المقصوص
    const sil = [NP.dome, NP.brim, mark ? NP.beardM : NP.beardF, ...(bust ? [NP.vest] : [])].map((d) => `<path d="${d}"/>`).join("") + (mark ? lenses("#fff") + mustBoth("") : `<ellipse cx="60" cy="60" rx="28" ry="27"/>`);
    body = `<g fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round">${sil}</g>
${bust ? `<path d="${NP.vest}" fill="#14161A"/><path d="M24 109l9 -5" stroke="#F05A28" stroke-width="4" stroke-linecap="round"/><path d="M60 110v12" stroke="#2A2E37" stroke-width="2"/>` : ""}
${mark ? "" : `<ellipse cx="60" cy="60" rx="28" ry="27" fill="#FFA24D"/>`}
<path d="${mark ? NP.beardM : NP.beardF}" fill="#F05A28"/>
${mark ? "" : `<path d="M48 92q3 8 8 12M60 95v13M72 92q-3 8 -8 12" stroke="#C9431A" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".7"/>`}
<g class="n-must">${mustBoth('fill="#FFC088"')}</g>
${mark ? "" : `<ellipse cx="60" cy="70.5" rx="4.6" ry="4" fill="#D9481A"/>`}
<g class="n-cap"><path d="${NP.dome}" fill="#14161A"/>${cross("#fff", "#F05A28")}<path d="${NP.brim}" fill="#F05A28"/></g>
<g class="n-gls">${lenses("#14161A")}<path d="M56.5 57q3.5 -3 7 0" stroke="#14161A" stroke-width="3.4" stroke-linecap="round" fill="none"/>${glint}</g>
${bust ? `<g transform="translate(104 93)"><g class="n-hand"><path d="${NP.hand}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M-6.5 -1h13v7h-13z" fill="#14161A"/><path d="${NP.hand}" fill="#FFA24D"/></g></g>` : ""}`;
  } else {
    // «الخطّ»: خطٌّ واحدٌ بسماكة أيقونات التطبيق، تعبئةٌ بلون السطح، ولمسةٌ برتقاليّة واحدة في حافّة القبّعة
    const st = `fill="var(--sf)" stroke="var(--tx)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
    body = `${bust ? `<path d="${NP.vest}" ${st}/><path d="M60 110v12" stroke="var(--tx)" stroke-width="2" stroke-linecap="round"/>` : ""}
${mark ? `<path d="M44 84C48 93 54 96.5 60 96.5C66 96.5 72 93 76 84" fill="none" stroke="var(--tx)" stroke-width="2.4" stroke-linecap="round"/>` : `<path d="M32 50C28 60 29 92 60 113C91 92 92 60 88 50Z" ${st}/><path d="M48 92q3 8 8 12M60 95v13M72 92q-3 8 -8 12" stroke="var(--tx)" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".55"/>`}
<g class="n-must">${mustBoth(st)}</g>
${mark ? "" : `<circle cx="60" cy="70.5" r="3.4" fill="var(--ac)"/>`}
<g class="n-cap"><path d="${NP.dome}" ${st}/>${cross("var(--tx)", "var(--ac)")}<path d="${NP.brim}" fill="var(--ac)" stroke="var(--tx)" stroke-width="2.4" stroke-linejoin="round"/></g>
<g class="n-gls">${lenses("var(--tx)")}<path d="M56.5 57q3.5 -3 7 0" stroke="var(--tx)" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="M37 57l5 -3.4M68 57l5 -3.4" stroke="var(--sf)" stroke-width="1.7" stroke-linecap="round" fill="none" class="n-glint"/></g>
${bust ? `<g transform="translate(104 93)"><g class="n-hand"><path d="M-6.5 -1h13v7h-13z" ${st}/><path d="${NP.hand}" ${st}/></g></g>` : ""}`;
  }
  return `<svg class="nsh${o.cls ? " " + o.cls : ""}" viewBox="${x} ${y} ${vw} ${vh}" width="${w}" height="${h}" role="img" aria-label="نشمي">${body}</svg>`;
}

const sticker = (style, label, prop, w = 108, cls = "") =>
  `<div class="stk s${style}${cls ? " " + cls : ""}" style="width:${w}px">${nashmi(style, "head", Math.round(w * 0.76))}<span class="stp">${ico(prop, Math.round(w * 0.16))}</span><span class="stl">${label}</span></div>`;

// معالمُ الأردن بخطٍّ بسيط (بطاقاتُ الأماكن)
const LM = {
  amman: `<path d="M12 52h40M18 52V20M30 52V20M44 52V30M14 20h20M41 30h6"/>`,
  petra: `<path d="M12 54h40M18 54V28M26 54V28M38 54V28M46 54V28M15 28h34M20 28l12 -10 12 10M29 54v-11a3 3 0 0 1 6 0v11"/>`,
  rum: `<path d="M6 50h52M10 50c2 -14 6 -22 12 -22s6 8 9 8 4 -16 10 -16 10 14 13 30"/><circle cx="50" cy="14" r="5"/>`,
  dead: `<path d="M8 42c5 -4 9 -4 14 0s9 4 14 0 9 -4 14 0M8 52c5 -4 9 -4 14 0s9 4 14 0 9 -4 14 0M22 30a10 10 0 0 1 20 0M32 12v4M18 18l3 3M46 18l-3 3"/>`,
  aqaba: `<path d="M30 50V26M30 26c-8 -6 -14 -4 -18 0M30 26c8 -6 14 -4 18 0M30 26c-4 -8 -10 -10 -14 -9M30 26c4 -8 10 -10 14 -9M8 56c5 -3 9 -3 14 0s9 3 14 0 9 -3 14 0"/>`,
  jerash: `<path d="M14 54V22h36v32M24 54V38a8 8 0 0 1 16 0v16M11 22h42M17 15h30"/>`,
};
const lm = (n, s) => `<svg class="lm" viewBox="0 0 64 64" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LM[n]}</svg>`;
const LOCK = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
const starSvg = (cls) => `<svg viewBox="0 0 24 24" width="40" height="40" class="${cls}" aria-hidden="true"><path d="M12 3.8L14.6 9.1 20.4 9.9 16.2 14 17.2 19.8 12 17.1 6.8 19.8 7.8 14 3.6 9.9 9.4 9.1z"/></svg>`;
G.check = `<path d="M5 12.5l4.5 4.5L19 7.5"/>`;
G.send = `<path d="M20 4L3.5 11l6 2.5L12 20z"/><path d="M9.5 13.5L20 4"/>`;

const phone = (dark, inner) => `<section class="ph ${dark ? "dk" : "lt"} p2"><div class="bgp"></div>${inner}</section>`;

// ٥ — لحظةُ الوصول: نشمي يطلّ من حافّة الرأس، يلوّح، ثمّ ينزل وحدَه؛ الدفعُ والتقييمُ ظاهران ومتاحان طولَ الوقت
function farewellPhone(style, dark) {
  const H = 172;
  return phone(
    dark,
    `<header class="hd" style="height:${H}px">${artA(H, 150, false, dark)}
<div class="r1"><button class="ib" aria-label="إغلاق">${ico("fwd", 20)}</button></div>
<div class="fwt"><b>وصلت بالسلامة</b><span>جبل عمّان · 12 دقيقة</span></div>
<div class="fw mv-fw"><span class="fwb mv-fwb">مع السلامة</span>${nashmi(style, "bust", 100)}</div>
</header>
<div class="sum">
<div class="sr"><span>الأجرة</span><b><span class="num">2.350</span> د.أ</b></div>
<div class="sr"><span>طريقة الدفع</span><b>نقداً</b></div>
<button class="btn wide">تمّ الدفع</button>
</div>
<div class="bd"><div class="ratec"><b>كيف كانت رحلتك مع زيد؟</b><div class="stars">${starSvg("so").repeat(5)}</div><button class="btn g wide">إرسال التقييم</button></div></div>`,
  );
}
// ٦ — بطاقاتُ أماكن الأردن
function cardsPhone(style, dark) {
  const got = (n, t, d, isNew) =>
    `<div class="pc got s${style}${isNew ? " mv-new" : ""}"><span class="pcs${isNew ? " mv-stamp" : ""}">${nashmi(style, "mark", 34)}</span>${lm(n, 62)}<b>${t}</b><span>${d}</span>${isNew ? `<em class="pcn">جديدة</em>` : ""}</div>`;
  const lock = (n, t) => `<div class="pc lock">${lm(n, 62)}<b>${t}</b><span>${LOCK}تُفتح برحلةٍ إليها</span></div>`;
  return phone(
    dark,
    `${slimHead("بطاقات نشمي", dark)}
<div class="bd">
<div class="card"><div class="gr"><b>جمعتَ 3 من 12</b><span>بطاقةٌ من كلِّ مدينةٍ أو معلمٍ تصله برحلةٍ مكتملة</span><div class="pg"><i></i></div></div></div>
<div class="pcg">${got("amman", "عمّان", "12 ديسمبر")}${got("petra", "البترا", "اليوم", true)}${got("aqaba", "العقبة", "3 نوفمبر")}${lock("rum", "وادي رم")}${lock("dead", "البحر الميت")}${lock("jerash", "جرش")}</div>
<p class="note">للمتعة فقط — بلا نقاطٍ ولا قيمةٍ ماليّة.</p>
</div>`,
  );
}
// ٧ — ملصقاتُ دردشة الرحلة
function chatPhone(style, dark) {
  return phone(
    dark,
    `${slimHead("زيد · مريح أبيض", dark)}
<div class="bd chat">
<div class="cday">الكابتن عند نقطة الانطلاق</div>
<div class="msg in">${sticker(style, "وصلت", "pin", 104)}<time class="num">5:42</time></div>
<div class="msg out">${sticker(style, "دقيقة وبنزل", "clock", 104, "mv-pop")}<time class="num">5:42</time></div>
<div class="msg in">${sticker(style, "ولا يهمّك", "check", 104)}<time class="num">5:43</time></div>
</div>
<div class="tray"><div class="trl">ملصقات نشمي</div>
<div class="trs">${sticker(style, "وصلت", "pin", 70, "sm")}${sticker(style, "دقيقة وبنزل", "clock", 70, "sm")}${sticker(style, "ولا يهمّك", "check", 70, "sm")}${sticker(style, "يا نشمي!", "star", 70, "sm")}</div>
<div class="inp"><span>اكتب رسالة…</span><button class="kn" aria-label="إرسال">${ico("send", 20)}</button></div></div>`,
  );
}
// ٨ — لمستُه: العلامةُ الصغيرة تتفاعل مع التقييم
function ratePhone(style, dark) {
  return phone(
    dark,
    `${slimHead("قيّم رحلتك", dark)}
<div class="bd">
<div class="ratec react"><span class="rmk">${nashmi(style, "mark", 58)}</span><span class="pa">ز</span><b>زيد</b><span class="mu">مريح · أبيض</span>
<div class="stars">${[1, 2, 3, 4, 5].map((i) => `<span class="sx">${starSvg("so")}${starSvg("sf sf" + i)}</span>`).join("")}</div>
<div class="thx">شكراً لتقييمك</div></div>
<button class="btn wide">إرسال التقييم</button>
<p class="note">العلامةُ جزءٌ من البطاقة لا نافذةٌ فوقها: تميل قبّعتُه ويرتفع شاربُه وتلمع نظّارتُه لحظةَ النجمة الخامسة، ثمّ تسكن.</p>
</div>`,
  );
}
// لمساتٌ أخرى للعلامة: تحديثُ قائمة، قائمةٌ فارغة، حفظُ مكان
function moments(style, dark) {
  const box = (inner) => `<div class="mom ${dark ? "dk" : "lt"} p2"><div class="bgp"></div>${inner}</div>`;
  return (
    box(`<div class="momt">عند سحب القائمة للتحديث</div><div class="rf scan">${nashmi(style, "mark", 44)}<span>جارٍ التحديث…</span></div><div class="sk"></div><div class="sk"></div>`) +
    box(`<div class="momt">قائمةٌ فارغة</div><div class="emp look">${nashmi(style, "mark", 76)}<b>لا رحلات مجدولة</b><span>احجز رحلتك لوقتٍ لاحق من الرئيسية</span></div>`) +
    box(`<div class="momt">بعد حفظ مكان</div><div class="sk tall"></div><div class="toast nod mv-toast">${nashmi(style, "mark", 34)}<span>حُفظ المكان في «أماكني»</span></div>`)
  );
}

// ───────────────────────── الأنماطُ المضافة ─────────────────────────
const CSS10 = `
.hd .art.fade{-webkit-mask-image:linear-gradient(to left,transparent 46%,#000 70%);mask-image:linear-gradient(to left,transparent 46%,#000 70%)}
.hd .art.still{opacity:.72}
.sheen{position:absolute;top:-20%;left:0;width:70px;height:140%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.2),transparent);transform:translateX(600px) skewX(-18deg);pointer-events:none}
.cap{min-height:92px}
.rowt{margin:26px 0 10px;font-size:19px;font-weight:700}
.rowt:first-of-type{margin-top:0}
.strip{height:232px;border-radius:30px}
.scap{font-size:14px;font-weight:600;color:#33373E;height:24px}
.nsh{display:block;flex:none;overflow:visible}
.n-cap,.n-must,.n-gls,.n-hand,.n-glint{transform-box:fill-box}
.n-cap{transform-origin:50% 100%}.n-must{transform-origin:50% 50%}.n-hand{transform-origin:50% 100%}
.fwt{position:relative;margin-top:8px}
.fwt b{display:block;font-size:24px;font-weight:700;line-height:32px}
.fwt span{display:block;font-size:13.5px;color:var(--hdm)}
.fw{position:absolute;left:16px;bottom:24px;width:100px}
.fwb{position:absolute;left:84px;top:-10px;height:28px;padding:0 12px;border-radius:14px 14px 14px 4px;background:#fff;color:#14161A;font-size:13px;font-weight:700;display:flex;align-items:center;white-space:nowrap;transform-origin:0 100%;box-shadow:0 4px 10px rgba(0,0,0,.18)}
.sum{position:relative;z-index:3;margin:-28px 16px 0;border-radius:24px;background:var(--sf);box-shadow:var(--sh);padding:16px;display:flex;flex-direction:column;gap:10px}
.sr{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:var(--mu)}
.sr b{font-size:16px;color:var(--tx);font-weight:700}
.sr .num{font-size:22px}
.btn.wide{width:100%;justify-content:center;margin-top:4px}
.ratec{position:relative;border-radius:24px;background:var(--sf);box-shadow:var(--sh);padding:18px 16px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.ratec b{font-size:16px;font-weight:700}
.ratec .mu{font-size:13px;color:var(--mu)}
.ratec .pa{width:56px;height:56px;border-radius:50%;background:#14161A;color:#FF6A33;display:grid;place-items:center;font-size:24px;font-weight:700}
.stars{display:flex;gap:6px;direction:ltr;margin:8px 0 4px}
.sx{position:relative;width:40px;height:40px}
.sx svg{position:absolute;inset:0}
.so{fill:none;stroke:var(--mu);stroke-width:1.6;stroke-linejoin:round}
.sf{fill:var(--ac);stroke:var(--ac);stroke-width:1.6;stroke-linejoin:round}
.rmk{position:absolute;top:-26px;inset-inline-end:20px}
.thx{font-size:13.5px;font-weight:600;color:var(--ac);height:20px}
.dk .thx{color:#FF8A5C}
.pg{height:6px;border-radius:3px;background:var(--ln);margin-top:8px;overflow:hidden}
.pg i{display:block;width:25%;height:100%;border-radius:3px;background:var(--ac)}
.pcg{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pc{position:relative;height:148px;border-radius:22px;padding:12px 14px;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden}
.pc .lm{position:absolute;top:12px;inset-inline-start:12px}
.pc b{font-size:16px;font-weight:700;line-height:22px}
.pc span{font-size:12px;display:flex;align-items:center;gap:4px}
.pc.got.s1{background:var(--sf);box-shadow:var(--sh);color:var(--tx)}
.pc.got.s1 span{color:var(--mu)}
.pc.got.s1 .lm{color:var(--ac)}
.pc.got.s2{background:linear-gradient(155deg,var(--hd1),var(--hd2));color:var(--hdt);box-shadow:var(--sh)}
.pc.got.s2 span{color:var(--hdm)}
.pc.lock{border:1.5px dashed var(--mu);color:var(--mu)}
.pc.lock .lm{opacity:.55}
.pcs{position:absolute;top:10px;inset-inline-end:10px}
.pc.got.s1 .pcs{width:46px;height:46px;border-radius:50%;box-shadow:inset 0 0 0 1.6px var(--ln);display:grid;place-items:center}
.pcn{position:absolute;bottom:12px;inset-inline-end:12px;font-style:normal;font-size:11px;font-weight:700;height:22px;padding:0 9px;border-radius:11px;background:#14161A;color:#fff;display:flex;align-items:center}
.pc::after{content:"";position:absolute;top:0;bottom:0;left:-60%;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);transform:skewX(-18deg);opacity:0}
.chat{gap:10px}
.cday{align-self:center;font-size:12px;font-weight:600;color:var(--mu);background:var(--sf);border-radius:12px;padding:4px 12px;box-shadow:var(--sh)}
.msg{display:flex;align-items:flex-end;gap:8px}
.msg.out{flex-direction:row-reverse}
.msg time{font-size:10.5px;color:var(--mu);font-weight:500}
.stk{position:relative;display:flex;flex-direction:column;align-items:center;flex:none}
.stl{position:relative;margin-top:-16px;height:26px;padding:0 12px;border-radius:13px;font-size:13px;font-weight:700;white-space:nowrap;display:flex;align-items:center}
.stp{position:absolute;top:10%;inset-inline-end:0;width:28%;aspect-ratio:1;border-radius:50%;display:grid;place-items:center}
.s2 .stl{background:#F05A28;color:#14161A;box-shadow:0 0 0 3px #fff}
.s2 .stp{background:#14161A;color:#fff;box-shadow:0 0 0 3px #fff}
.s1 .stl{background:var(--sf);color:var(--tx);box-shadow:inset 0 0 0 2px var(--tx)}
.s1 .stp{background:var(--sf);color:var(--ac);box-shadow:inset 0 0 0 2px var(--tx)}
.stk.sm .stl{height:20px;padding:0 7px;font-size:10px;margin-top:-11px;box-shadow:0 0 0 2px #fff}
.s1.sm .stl{box-shadow:inset 0 0 0 1.5px var(--tx)}
.tray{position:absolute;left:0;right:0;bottom:0;border-radius:28px 28px 0 0;background:var(--sf);box-shadow:0 -10px 30px rgba(0,0,0,.14);padding:14px 16px 18px;display:flex;flex-direction:column;gap:12px}
.trl{font-size:12.5px;font-weight:600;color:var(--mu)}
.trs{display:flex;justify-content:space-between}
.inp{height:52px;border-radius:26px;background:var(--bg);display:flex;align-items:center;justify-content:space-between;padding:0 6px;padding-inline-start:18px;font-size:14px;color:var(--mu)}
.inp .kn{width:40px;height:40px;border-radius:50%;background:var(--ac);color:#14161A;display:grid;place-items:center}
.momc{display:flex;flex-direction:column;gap:26px}
.mom{position:relative;height:264px;border-radius:26px;overflow:hidden;background:var(--bg);color:var(--tx);padding:16px;display:flex;flex-direction:column;gap:10px;box-shadow:0 0 0 1px rgba(20,22,26,.14),0 12px 28px rgba(20,22,26,.14)}
.mom .bgp{position:absolute;inset:0;background:var(--pat) 0 0/264px 264px;opacity:var(--po);pointer-events:none}
.mom > *{position:relative}
.momt{font-size:12.5px;font-weight:600;color:var(--mu)}
.rf{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12.5px;color:var(--mu);margin:2px 0 4px}
.sk{height:52px;border-radius:18px;background:var(--sf);box-shadow:var(--sh)}
.sk.tall{height:112px}
.emp{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center}
.emp b{font-size:16px;font-weight:700;margin-top:6px}
.emp span{font-size:12.5px;color:var(--mu)}
.toast{position:absolute;left:16px;right:16px;bottom:16px;height:52px;border-radius:26px;background:var(--bar);color:var(--bart);display:flex;align-items:center;gap:10px;padding:0 12px;font-size:14px;font-weight:600;--sf:#1E222A;--tx:#fff}
.fam{width:760px;flex:none;display:flex;flex-direction:column;gap:14px}
.fam h2{margin:0;font-size:22px}
.fam p{margin:0;font-size:14.5px;line-height:24px;color:#4A4F58;min-height:72px}
.famrow{position:relative;border-radius:26px;background:var(--bg);color:var(--tx);padding:24px 18px 20px;display:flex;align-items:flex-end;justify-content:space-around;overflow:hidden;box-shadow:0 0 0 1px rgba(20,22,26,.14),0 12px 28px rgba(20,22,26,.14)}
.famrow .bgp{position:absolute;inset:0;background:var(--pat) 0 0/264px 264px;opacity:var(--po)}
.famrow > *{position:relative}
.famrow figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:8px}
.famrow figcaption{font-size:12px;font-weight:600;color:var(--mu)}
@keyframes far{to{transform:translateX(260px)}}
@keyframes near{to{transform:translateX(170px)}}
@keyframes posts{to{transform:translateX(96px)}}
@keyframes city{to{transform:translateX(240px)}}
@keyframes lamps{to{transform:translateX(130px)}}
@keyframes tw{50%{opacity:.25}}
@keyframes sunp{50%{opacity:.34}}
@keyframes streak{0%{transform:translateX(-8px);opacity:0}30%{opacity:.75}100%{transform:translateX(24px);opacity:0}}
@keyframes sheen{0%{transform:translateX(-120px) skewX(-18deg)}22%,100%{transform:translateX(600px) skewX(-18deg)}}
@keyframes nfw{0%,6%{transform:translateY(125%)}13%{transform:translateY(-5%)}17%,52%{transform:translateY(0)}60%,100%{transform:translateY(125%)}}
@keyframes nwv{0%,17%,47%,100%{transform:rotate(0)}23%,35%{transform:rotate(-18deg)}29%,41%{transform:rotate(16deg)}}
@keyframes nbb{0%,17%{opacity:0;transform:scale(.5)}22%,49%{opacity:1;transform:scale(1)}54%,100%{opacity:0;transform:scale(.5)}}
@keyframes pop{0%,8%{transform:scale(.4);opacity:0}16%{transform:scale(1.12) rotate(-4deg);opacity:1}22%{transform:scale(.97) rotate(2deg)}28%,100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes pcnew{0%,6%{transform:scale(.86);opacity:.35}16%{transform:scale(1.05);opacity:1}24%,100%{transform:scale(1);opacity:1}}
@keyframes pcsh{0%,18%{left:-60%;opacity:0}22%{opacity:1}42%{left:130%;opacity:1}43%,100%{left:130%;opacity:0}}
@keyframes stamp{0%,22%{transform:scale(0) rotate(-30deg)}32%{transform:scale(1.25) rotate(6deg)}40%,100%{transform:scale(1) rotate(0)}}
@keyframes s1{0%,8%{opacity:0;transform:scale(.4)}12%,88%{opacity:1;transform:scale(1)}94%,100%{opacity:0}}
@keyframes s2{0%,14%{opacity:0;transform:scale(.4)}18%,88%{opacity:1;transform:scale(1)}94%,100%{opacity:0}}
@keyframes s3{0%,20%{opacity:0;transform:scale(.4)}24%,88%{opacity:1;transform:scale(1)}94%,100%{opacity:0}}
@keyframes s4{0%,26%{opacity:0;transform:scale(.4)}30%,88%{opacity:1;transform:scale(1)}94%,100%{opacity:0}}
@keyframes s5{0%,32%{opacity:0;transform:scale(.4)}37%{opacity:1;transform:scale(1.25)}42%,88%{opacity:1;transform:scale(1)}94%,100%{opacity:0}}
@keyframes mcap{0%,36%,56%,100%{transform:rotate(0)}44%{transform:rotate(-10deg) translateY(-1px)}}
@keyframes mmust{0%,37%,60%,100%{transform:translateY(0) scaleX(1)}46%{transform:translateY(-2.2px) scaleX(1.1)}}
@keyframes mglint{0%,38%{opacity:0;transform:translateX(-5px)}45%{opacity:1}54%,100%{opacity:0;transform:translateX(9px)}}
@keyframes thx{0%,38%{opacity:0;transform:translateY(4px)}44%,88%{opacity:1;transform:none}94%,100%{opacity:0}}
@keyframes scan{0%{opacity:0;transform:translateX(-5px)}40%{opacity:1}80%,100%{opacity:0;transform:translateX(9px)}}
@keyframes look{0%,100%{transform:translateX(0)}25%{transform:translateX(-2.4px)}75%{transform:translateX(2.4px)}}
@keyframes toast{0%,8%{transform:translateY(90px)}15%,70%{transform:translateY(0)}78%,100%{transform:translateY(90px)}}
@keyframes nod{0%,16%,40%,100%{transform:rotate(0)}24%{transform:rotate(-10deg)}32%{transform:rotate(4deg)}}
.mv-far{animation:far 52s linear infinite}
.mv-near{animation:near 14s linear infinite}
.mv-posts{animation:posts 3.2s linear infinite}
.mv-city{animation:city 40s linear infinite}
.mv-lamps{animation:lamps 4.333s linear infinite}
.mv-tw{animation:tw 2.8s ease-in-out infinite}
.mv-sunp{animation:sunp 4s ease-in-out infinite}
.mv-streak{opacity:0;animation:streak 1.5s ease-out infinite}
.mv-sheen{animation:sheen 9s ease-in-out infinite}
.mv-fw{animation:nfw 7s cubic-bezier(.3,1.2,.4,1) infinite}
.mv-fw .n-hand{animation:nwv 7s ease-in-out infinite}
.mv-fwb{animation:nbb 7s ease-out infinite}
.mv-fwloop .n-hand{animation:nwv 5s ease-in-out infinite}
.mv-pop{animation:pop 5s ease-out infinite}
.mv-new{animation:pcnew 6s ease-out infinite}
.mv-new::after{animation:pcsh 6s ease-in-out infinite}
.mv-stamp{animation:stamp 6s ease-out infinite}
.sf1{animation:s1 7s ease-out infinite}.sf2{animation:s2 7s ease-out infinite}.sf3{animation:s3 7s ease-out infinite}.sf4{animation:s4 7s ease-out infinite}.sf5{animation:s5 7s ease-out infinite}
.sf{transform-box:fill-box;transform-origin:50% 50%}
.react .n-cap{animation:mcap 7s ease-in-out infinite}
.react .n-must{animation:mmust 7s ease-in-out infinite}
.react .n-glint{animation:mglint 7s ease-in-out infinite}
.react .thx{animation:thx 7s ease-out infinite}
.scan .n-glint{animation:scan 1.3s ease-in-out infinite}
.scan .nsh{animation:bob 1.3s ease-in-out infinite}
.look .n-gls{animation:look 3.6s ease-in-out infinite}
.mv-toast{animation:toast 6s cubic-bezier(.3,1.2,.4,1) infinite}
.nod .n-cap{animation:nod 6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.mv-far,.mv-near,.mv-posts,.mv-city,.mv-lamps,.mv-tw,.mv-sunp,.mv-streak,.mv-sheen,.mv-fw,.mv-fw .n-hand,.mv-fwb,.mv-pop,.mv-new,.mv-new::after,.mv-stamp,.sf1,.sf2,.sf3,.sf4,.sf5,.react .n-cap,.react .n-must,.react .n-glint,.react .thx,.scan .n-glint,.scan .nsh,.look .n-gls,.mv-toast,.nod .n-cap{animation:none}}
`;

// ───────────────────────── الأوراق ─────────────────────────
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
<style>${L.CSS}${CSS10}</style>
</helmet>`;
const VOID = "path|circle|rect|line|polyline|ellipse|stop|polygon";
const closeAll = (html) => html.replace(new RegExp(`<(${VOID})\\b([^<>]*?)\\s*/>`, "g"), "<$1$2></$1>");
const boards = {};
function sheet(file, title, lead, w, h, body) {
  const html = closeAll(`${head(title)}
<div class="board" style="width:${w}px;height:${h}px">
<h1>${title}</h1>
<p class="lead">${lead}</p>
${body}
</div>
${L.tail(w, h)}`);
  if (new RegExp(`<(${VOID})\\b[^<>]*/>`).test(html)) throw new Error("بقي عنصرٌ بلا إغلاق في " + file);
  writeFileSync(path.join(proj, file), html);
  boards[file] = { w, h, title };
}
const W = (n) => 96 + n * 390 + (n - 1) * 56;
const rowOf = (cols) => `<div class="row">${cols.join("\n")}</div>`;

const ZERO = { amount: "0", trips: "لا رحلات بعد", hours: "0 ساعة" };
const BIG = { amount: "1,248.750", trips: "14 رحلة", hours: "9 ساعات" };
const E = {
  E1: ["المطوَّر ١ — «أفق الطريق»", "شمسٌ تطلع خلف السيارة نهاراً وقمرٌ ونجومٌ تلمع ليلاً، وتلالٌ بعيدةٌ وقريبة تمرّ بسرعتَين فتعطي عمقاً، وأعمدةُ طريقٍ صغيرة وغبارُ سرعةٍ خفيف."],
  E2: ["المطوَّر ٢ — «أضواء المدينة»", "أفقُ مبانٍ بنوافذَ مضيئة، وأعمدةُ إنارةٍ تمرّ خلف السيارة، وطريقٌ لامع، وضوءُ مصباح السيارة، ولمعةٌ تعبر الرأس كلَّ بضع ثوانٍ."],
};
const NOW = ["«الطريق» كما عُرض", "النسخةُ التي اخترتَها في اللوحة السابقة — للمقارنة."];

sheet(
  "Main.dc.html",
  "الكابتن · «الطريق» مطوَّراً",
  "الفكرةُ نفسُها والحجمُ المصغَّر نفسُه (لم يكبر الرأسُ بكسلاً واحداً). الحركةُ هنا هي التي ستظهر في التطبيق: تعمل والكابتن متّصل، وتسكن حين ينقطع، وتتوقّف لمن أوقف الحركات في هاتفه. كلُّ الأعمدة: متّصل برقمٍ كبير.",
  W(6),
  1130,
  rowOf([
    col(NOW[0] + " · نهاريّ", NOW[1], capPhone("A", { ...BIG, on: true, dark: false, pat: 2 })),
    col(E.E1[0] + " · نهاريّ", E.E1[1], capPhone("A", { on: true, dark: false, pat: 2, head: capHeadE("E1", { ...BIG, on: true, dark: false }) })),
    col(E.E2[0] + " · نهاريّ", E.E2[1], capPhone("A", { on: true, dark: false, pat: 2, head: capHeadE("E2", { ...BIG, on: true, dark: false }) })),
    col(NOW[0] + " · ليليّ", NOW[1], capPhone("A", { ...BIG, on: true, dark: true, pat: 2 })),
    col(E.E1[0] + " · ليليّ", "القمرُ والنجومُ بدل الشمس.", capPhone("A", { on: true, dark: true, pat: 2, head: capHeadE("E1", { ...BIG, on: true, dark: true }) })),
    col(E.E2[0] + " · ليليّ", "النوافذُ تلمع وضوءُ المصباح أوضح.", capPhone("A", { on: true, dark: true, pat: 2, head: capHeadE("E2", { ...BIG, on: true, dark: true }) })),
  ]),
);

sheet(
  "Rider-Road.dc.html",
  "الراكب · «الطريق» مطوَّراً",
  "الرأسُ نفسُه في تطبيق الراكب: سيارةُ الخدمة المختارة على الطريق، والحجمُ المصغَّر كما هو. الحركةُ دائمةٌ وهادئة.",
  W(6),
  1130,
  rowOf([
    col(NOW[0] + " · نهاريّ", NOW[1], riderPhone("A", { dark: false, pat: 2 })),
    col(E.E1[0] + " · نهاريّ", E.E1[1], riderPhone("A", { dark: false, pat: 2, head: riderHeadE("E1", { dark: false }) })),
    col(E.E2[0] + " · نهاريّ", E.E2[1], riderPhone("A", { dark: false, pat: 2, head: riderHeadE("E2", { dark: false }) })),
    col(NOW[0] + " · ليليّ", NOW[1], riderPhone("A", { dark: true, pat: 2 })),
    col(E.E1[0] + " · ليليّ", "القمرُ والنجومُ بدل الشمس.", riderPhone("A", { dark: true, pat: 2, head: riderHeadE("E1", { dark: true }) })),
    col(E.E2[0] + " · ليليّ", "النوافذُ تلمع وضوءُ المصباح أوضح.", riderPhone("A", { dark: true, pat: 2, head: riderHeadE("E2", { dark: true }) })),
  ]),
);

const strip = (v, st, dark) =>
  `<section class="ph strip ${dark ? "dk" : "lt"} p2"><div class="bgp"></div>${capHeadE(v, { ...st, dark })}<div class="bar"><span class="kn">${ico("power", 22)}</span><div class="tx"><b>${st.on ? "تستقبل الطلبات" : "اسحب لتبدأ الاستقبال"}</b><span>${st.on ? "اسحب للتوقّف" : "أو اضغط ثمّ أكّد"}</span></div><span class="ar">${ico("dchev", 20)}</span></div></section>`;
const STATES = [
  ["ربحٌ صفر · غير متّصل", { ...ZERO, on: false }],
  ["ربحٌ صفر · متّصل", { ...ZERO, on: true }],
  ["رقمٌ كبير · غير متّصل", { ...BIG, on: false }],
  ["رقمٌ كبير · متّصل", { ...BIG, on: true }],
];
const stateRow = (v, dark) => `<h2 class="rowt">${E[v][0]} · ${dark ? "ليليّ" : "نهاريّ"}</h2>${rowOf(STATES.map(([t, st]) => `<div class="col"><div class="scap">${t}</div>${strip(v, st, dark)}</div>`))}`;
sheet(
  "Captain-States.dc.html",
  "الكابتن · فحصُ الحالات الأربع",
  "كلُّ نسخةٍ مطوَّرة بربحٍ صفر وبرقمٍ كبير (1,248.750)، متّصلاً وغيرَ متّصل، نهاراً وليلاً. غيرُ المتّصل ساكنٌ وأهدأ لوناً؛ والرقمُ الكبير لا يلمس السيارةَ ولا الرسم.",
  W(4),
  150 + 4 * 340,
  [stateRow("E1", false), stateRow("E1", true), stateRow("E2", false), stateRow("E2", true)].join("\n"),
);

// عائلةُ نشمي
const FAM = {
  1: ["الشكل ١ — «الخطّ»", "نشمي مرسوماً بخطٍّ واحدٍ بسماكة أيقونات التطبيق نفسِها، بلونَين فقط ولمسةٍ برتقاليّة في حافّة القبّعة. هادئٌ وأنيق، يذوب في التصميم كأنه واحدةٌ من أيقوناته."],
  2: ["الشكل ٢ — «الملصق»", "نشمي بألوانه الكاملة مسطّحةً (القبّعةُ السوداء بحافّتها البرتقاليّة، النظّارة، اللحيةُ البرتقاليّة) وحافّةٌ بيضاء كالملصق المقصوص. أدفأ وأوضح حضوراً، ويبقى رسماً لا صورة."],
};
const famRow = (s, dark) =>
  `<div class="famrow ${dark ? "dk" : "lt"} p2"><div class="bgp"></div>
<figure><div class="mv-fwloop">${nashmi(s, "bust", 150)}</div><figcaption>التحيّة</figcaption></figure>
<figure class="react">${nashmi(s, "mark", 84)}<figcaption>العلامة الصغيرة</figcaption></figure>
<figure>${sticker(s, "وصلت", "pin", 112)}<figcaption>ملصق</figcaption></figure>
<figure>${sticker(s, "دقيقة وبنزل", "clock", 112, "mv-pop")}<figcaption>ملصق</figcaption></figure>
</div>`;
const fam = (s) => `<div class="fam"><h2>${FAM[s][0]}</h2><p>${FAM[s][1]}</p>${famRow(s, false)}${famRow(s, true)}</div>`;
const RULES = `<div class="rules"><h2>قواعد «غير مزعج» — مبنيّةٌ في الشكلَين</h2><ul>
<li>لا صوت، ولا نافذةَ تقطع العمل، ولا يغطّي زرّاً، ولا يؤخّر خطوة.</li>
<li>كلُّ حركةٍ قصيرة (ثانيتان تقريباً) وتظهر مرّةً واحدةً في لحظتها. هنا تتكرّر لتُشاهَد فقط.</li>
<li>من أوقف الحركات في هاتفه يرى رسماً ساكناً بلا حركة.</li>
<li>لا يظهر في المحفظة ولا الديون ولا الطوارئ ولا الشكاوى ولا الدعم، ولا على شاشة الكابتن أثناء القيادة.</li>
<li>ملصقاتُ الكابتن صفٌّ واحد بضغطةٍ واحدة وهو متوقّف، ولا تفتح شيئاً أثناء القيادة.</li>
<li>الأردن وحدَه: مفتاحٌ في لوحة الإدارة لكلِّ دولة، ومفتاحٌ مستقلّ لكلِّ فكرةٍ من الأربع. ليبيا والجزائر مطفأ، وشاشاتُهما كاملةٌ من دونه.</li>
<li>بطاقاتُ الأماكن من وجهة الرحلة المحفوظة أصلاً: لا تتبّعَ جديداً ولا إذنَ جديداً، وبلا نقاطٍ ولا قيمةٍ ماليّة.</li>
<li>النصوصُ على الملصقات اقتراح: «وصلت» و«دقيقة وبنزل» من كلامك، و«ولا يهمّك» و«يا نشمي!» من قاموس نشمي. أيُّ عبارةٍ أخرى تنتظر كلمتَك.</li>
</ul></div>`;
sheet(
  "Nashmi-Family.dc.html",
  "عائلةُ نشمي · شكلان للاختيار",
  "نشمي نفسُه (القبّعة، النظّارة، اللحية) مرسوماً بلغة التطبيق بدل الصورة الفوتوغرافيّة. الشكلان من الهندسة نفسِها، فأيُّهما اخترتَ تبقى الأفكارُ الأربع عائلةً واحدة. بلا أيِّ رصيد توليد: كلُّه رسمٌ داخل التطبيق.",
  96 + 760 * 2 + 390 + 56 * 2,
  800,
  `<div class="row">${fam(1)}${fam(2)}${RULES}</div>`,
);

const IDEAS = [
  ["لحظةُ الوصول", "يطلّ من حافّة الرأس، يلوّح ثانيتَين، وينزل وحدَه. الدفعُ والتقييمُ ظاهران ومتاحان طولَ الوقت.", farewellPhone],
  ["بطاقاتُ أماكن الأردن", "بطاقةٌ تُفتح بختم نشمي عند أوّل رحلةٍ مكتملة إلى المكان. للمتعة فقط.", cardsPhone],
  ["ملصقاتُ دردشة الرحلة", "صفٌّ واحدٌ فوق خانة الكتابة، والملصقُ يُرسل بضغطةٍ واحدة.", chatPhone],
  ["لمستُه بدل صورته", "علامةٌ صغيرة من قبّعته ونظّارته وشاربه تتفاعل مع ما يفعله المستخدم — هنا مع النجمة الخامسة.", ratePhone],
];
const nashmiRow = (s, dark) =>
  `<h2 class="rowt">${dark ? "ليليّ" : "نهاريّ"}</h2>` +
  rowOf([...IDEAS.map(([t, d, fn]) => col(t, d, fn(s, dark))), col("لمساتٌ أخرى للعلامة", "تحديثُ القائمة، القائمةُ الفارغة، وحفظُ مكان.", `<div class="momc">${moments(s, dark)}</div>`)]);
for (const s of [1, 2])
  sheet(
    `Nashmi-${s}.dc.html`,
    `نشمي · ${FAM[s][0]} على الأفكار الأربع`,
    FAM[s][1] + " الحركاتُ هنا تتكرّر لتُشاهَد؛ في التطبيق تظهر كلٌّ منها مرّةً واحدةً في لحظتها.",
    W(5),
    150 + 2 * 1014,
    nashmiRow(s, false) + "\n" + nashmiRow(s, true),
  );

// ── فهرسُ اللوحة
const gapX = 80, gapY = 120;
const place = {};
let y = 0;
place["Main.dc.html"] = [0, y];
place["Captain-States.dc.html"] = [boards["Main.dc.html"].w + gapX, y];
y += Math.max(1130, boards["Captain-States.dc.html"].h) + gapY;
place["Rider-Road.dc.html"] = [0, y];
y += 1130 + 520;
const nashmiTitleY = y - 320;
place["Nashmi-Family.dc.html"] = [0, y];
y += boards["Nashmi-Family.dc.html"].h + gapY;
place["Nashmi-1.dc.html"] = [0, y];
place["Nashmi-2.dc.html"] = [boards["Nashmi-1.dc.html"].w + gapX, y];
const order = Object.keys(place);
const canvas = {
  v: 3,
  createdOnFiles: { v: 1, at: "2026-12-25T16:00:00Z" },
  title: "TAXO — الرأس المطوَّر وعائلة نشمي (٢٥/١٢)",
  launch: { view: "canvas" },
  pages: [],
  boards: Object.fromEntries(order.map((f) => [f, { x: place[f][0], y: place[f][1], w: boards[f].w, h: boards[f].h, title: boards[f].title }])),
  order,
  notes: {
    t1: { x: 0, y: -320, text: "أوّلاً — الرأسُ البرتقاليّ «الطريق» مطوَّراً", kind: "title1", maxW: 2716 },
    t2: { x: 0, y: nashmiTitleY, text: "ثانياً — عائلةُ نشمي: شكلان على الأفكار الأربع", kind: "title1", maxW: 2716 },
  },
  designSystems: [],
};
writeFileSync(path.join(proj, "canvas.json"), JSON.stringify(canvas, null, 1));
for (const f of order) console.log(f, boards[f].w + "×" + boards[f].h, "@", place[f].join(","));
