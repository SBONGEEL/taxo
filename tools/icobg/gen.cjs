// يولّد taxo2/icobg.css: بلاطةُ أيقونات TAXO (X وسيّارة ودبّوس ومسار) كما في لوحة v43 (icoLayer في gen.mjs) — ساكنةً، شفافيّتُها مخبوزةٌ في اللون
const fs = require("fs");
const hash = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const P = {
  x: () => `<g><rect x="10" y="1" width="4" height="22" rx="2" transform="rotate(45 12 12)"/><rect x="10" y="1" width="4" height="22" rx="2" transform="rotate(-45 12 12)"/></g>`,
  car: () => `<path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>`,
  pin: () => `<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>`,
  route: () => `<path d="M5 19C16 1 31 25 43 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-dasharray="4.5 4" stroke-linecap="round"/><circle cx="5" cy="19" r="3.4"/><circle cx="43" cy="6" r="3.4"/>`,
};
const KINDS = ["x", "car", "pin", "route"], GAP = 76, W = GAP * 6, ROWS = 8, RH = GAP * 0.62, H = Math.round(RH * ROWS), seed = 7;
function tile(c) {
  const out = [];
  let j = 0;
  for (let r = 0; r < ROWS; r++) for (let col = 0; col < 6; col++, j++) {
    const kind = KINDS[(r * 2 + col + seed) % 4];
    const w = kind === "route" ? 42 : 26, h = kind === "route" ? 21 : 26, vb = kind === "route" ? 48 : 24;
    const x = 14 + col * GAP + (r % 2 ? GAP / 2 : 0) + (hash(j + seed) - 0.5) * 16;
    const y = 6 + r * RH + (hash(j * 3 + seed) - 0.5) * 10;
    const rot = Math.round((hash(j * 7 + seed) - 0.5) * 50 + (kind === "route" ? -12 : 0));
    const k = w / vb;
    for (const dx of [0, -W]) for (const dy of [0, -H]) {
      const X = x + dx, Y = y + dy;
      if (X + w < 0 || Y + h < 0 || X > W || Y > H) continue;
      out.push(`<use href="#${kind[0]}" transform="translate(${Math.round(X)} ${Math.round(Y)})rotate(${rot} ${w / 2} ${h / 2})scale(${+k.toFixed(3)})"/>`);
    }
  }
  const defs = KINDS.map((n) => `<symbol id="${n[0]}" overflow="visible">${P[n]()}</symbol>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" fill="${c}" color="${c}"><defs>${defs}</defs>${out.join("")}</svg>`;
}
const url = (c) => `url("data:image/svg+xml,${tile(c).replace(/"/g, "'").replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}")`;
const INK = "20,22,26", CREAM = "242,239,232";
const V = { page: [0.05, 0.06], list: [0.035, 0.045], map: [0.03, 0.04], head: [0.09, 0.09] };
const css = [`/* ═══ خلفيّةُ أيقونات TAXO الشفّافة — أمرُ المالك العشرون/1ج و٣، معتمدةٌ في لوحة v28/v43 ═══════════════════════════════
 * **مولَّدٌ** من \`tools/icobg/gen.cjs\` (لا يُحرَّر باليد) — بلاطةٌ ${W}×${H} من X والسيّارة والدبّوس والمسار، ساكنةٌ، **والشفافيّةُ مخبوزةٌ في اللون**
 * فلا طبقةَ ولا \`opacity\` ولا كلفةَ رسم: صورةُ خلفيّةٍ واحدةٌ تتمرّر مع المحتوى (\`background-attachment: local\`).
 * الشفافيّةُ كما اعتُمدت: الصفحاتُ والتسجيل ٥٪ فاتحاً و٦٪ داكناً · القوائمُ الطويلة ولوحةُ المشرف ٣٫٥/٤٫٥٪ · فوق الخرائط ٣/٤٪ · الرأسُ البرتقاليّ ٩٪.
 * **نسخةٌ واحدةٌ في كلِّ تطبيق، متطابقةٌ بايتاً** كأخواتها في \`taxo2/\`. */`];
// جذورُ الشاشات الحاملة (صفحاتُ التطبيقين)، وجذورُ القوائم الطويلة بشفافيّة القوائم
const PAGES = ["t2-page", "t2-m-page", "t2-restore", "t2-r10", "t2-ax", "t2-clq-page", "t2-acc", "t2-sub", "t2-gu", "t2-wal", "t2-svc", "t2-store", "t2-settings", "t2-rdt", "t2-dsp", "t2-co", "t2-cardpay", "t2-wds", "t2-wdl", "t2-vdocs", "t2-ucd", "t2-rst", "t2-pending", "t2-missions", "t2-fb", "t2-ern", "t2-debt", "t2-cts"];
const LISTS = ["t2-notifs", "t2-log"];
for (const [v, [l, d]] of Object.entries(V)) {
  const extra = v === "list" ? LISTS : [];
  const sel = v === "page" ? ".t2" : [`.t2 .t2-ico-${v}`, `.t2.t2-ico-${v}`, ...extra.map((c) => `.t2.${c}`)].join(",\n");
  const dsel = v === "page" ? "html.dark .t2:not(.t2-day),\n.t2.t2-night"
    : [`html.dark .t2:not(.t2-day) .t2-ico-${v}`, `html.dark .t2.t2-ico-${v}:not(.t2-day)`, `.t2.t2-night .t2-ico-${v}`, `.t2.t2-night.t2-ico-${v}`,
      ...extra.flatMap((c) => [`html.dark .t2.${c}:not(.t2-day)`, `.t2.t2-night.${c}`])].join(",\n");
  const ink = v === "head" ? INK : null;
  css.push(`${sel} {\n  --t2-ico: ${url(`rgba(${INK},${l})`)};\n}`);
  if (!ink) css.push(`${dsel} {\n  --t2-ico: ${url(`rgba(${CREAM},${d})`)};\n}`);
}
css.push(`/* الحاملات: جذورُ الصفحات (تتمرّر الخلفيّةُ مع محتواها)، وكلُّ ما وُسم \`t2-ico\` صراحةً (ورقةٌ، رأسٌ، طبقةٌ فوق الخريطة) */
${[...PAGES, ...LISTS].map((c) => `.t2.${c}`).join(",\n")},
.t2 .t2-ico,
.t2.t2-ico {
  background-image: var(--t2-ico);
  background-size: ${W}px ${H}px;
  background-attachment: local;
}
/* طبقةٌ فوق الخريطة (\`MapView\` في التطبيقين): شفّافةٌ إلا أيقوناتِها، لا تلتقط لمساً ولا تُقرأ */
.t2.t2-ico-layer {
  position: absolute;
  inset: 0;
  min-height: 0;
  background-color: transparent;
  background-attachment: scroll;
  pointer-events: none;
}`);
fs.writeFileSync(process.argv[2], css.join("\n") + "\n");
console.log(fs.statSync(process.argv[2]).size);
