// لوحةُ «إكس» — الدفعةُ ١: الزبون كاملاً.  node build.mjs <مجلّد إخراجٍ على ويندوز>
// الرئيسيّةُ وصفحةُ المتجر من مصدر العائلة المعتمد نفسِه (../delivery-family-2026-12-25/src) — لا نسخةَ ثانيةً منهما.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), fam = join(here, "..", "delivery-family-2026-12-25", "src"), out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
const rd = (p) => readFileSync(p, "utf8");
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
const css = rd(join(fam, "market.css")) + rd(join(here, "src/customer.css"));
const js0 = (fm + rd(join(here, "src/customer.js"))).replace(/^\s*\/\/.*$/gm, "");
const bf = join(here, "src/blobs.json"), blobs = existsSync(bf) ? JSON.parse(rd(bf)) : {};
const jsR = js0.replace("{/*BLOBS*/}", JSON.stringify(blobs));
const MX = new Function(js0 + ";return MX")(), MR = new Function(jsR + ";return MX")();
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
const live = `.v.live{width:100%;height:100vh;height:100dvh;max-width:430px;margin:0 auto}.v.live .sb{display:block;height:42px;visibility:hidden}`;
export const GROUPS = [
  ["الدخول", [["welcome", "الترحيب"], ["phone", "رقم الهاتف"], ["code", "الرمز"], ["address", "العنوان"]]],
  ["الطلب", [["home", "الرئيسية"], ["item", "الصنف وخياراته"], ["cart", "السلة"], ["pay", "الدفع"]]],
  ["المتابعة", [["waiting", "بانتظار المتجر"], ["preparing", "يُجهَّز"], ["onway", "في الطريق"], ["done", "وصل، والتقييم"]]],
  ["حين يحدث شيء", [["soldout", "نفد صنف"], ["cancelled", "اعتذر المتجر وعاد المبلغ"], ["atdoor", "الكابتن عند الباب ولا ردّ"], ["problem", "مشكلة في الطلب"]]],
  ["طلباتي وحسابي", [["rides", "طلباتي"], ["order", "تفاصيل طلب"], ["wallet", "المحفظة"], ["topup", "شحن المحفظة"], ["addresses", "عناويني"], ["account", "حسابي"], ["offers", "عروضي"], ["notes", "الإشعارات"]]],
  ["الفراغ والخطأ وضعف الإنترنت", [["cartempty", "سلة فارغة"], ["cartmin", "أقل من الحد الأدنى"], ["ordersempty", "لا طلبات بعد"], ["closed", "متجر مغلق"], ["nostores", "لا متاجر قربك"], ["weak", "إنترنت بطيء"], ["offline", "لا إنترنت"], ["fail", "لم يصل ردّ"]]],
];
const dc = (title, inner, id) => `<!doctype html>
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
${css}${live}</style>
</helmet>
${inner}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
componentDidMount() { ${jsR}
var go = function () { var r = document.querySelector('.v'); if (!r) return false; MX.mount(r, '${id}'); return true; }; var t = 0; (function w() { if (!go() && t++ < 40) setTimeout(w, 100); })(); }
renderVals() { return {}; }
}
</script>
</body>
</html>
`;
const local = (body, id) => `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FONT}<style>${css}${live}</style></head><body>${body}<script>${js0};MX.mount(document.querySelector('.v'),'${id}')</script></body></html>`;
const boards = {}, order = [], notes = {};
const put = (f, title, id, theme, b) => {
  const w = (M) => `<div class="v v1 ${theme} live${id === "home" ? "" : " inp now"}">${M.html()}</div>`;
  writeFileSync(join(proj, f + ".dc.html"), dc(title, w(MR), id)); writeFileSync(join(out, f + ".html"), local(w(MX), id));
  boards[f + ".dc.html"] = { ...b, w: 390, h: 844, title, is_interactive: true, radius: 36, expand: "fill" }; order.push(f + ".dc.html");
};
put("Main", "ابدأ من هنا — التطبيق كله يعمل", "welcome", "light", { page: "p0", x: 0, y: 0 });
GROUPS.forEach(([g, list], gi) => {
  const pg = "p" + (gi + 1); let i = 0;
  for (const [id, name] of list) { const x = (i % 4) * 920, y = Math.floor(i / 4) * 1000; put(`X-${id}-light`, `${name}، نهاري`, id, "light", { page: pg, x, y }); put(`X-${id}-dark`, `${name}، ليلي`, id, "dark", { page: pg, x: x + 430, y }); i++; }
  notes["t" + gi] = { x: 0, y: -190, text: g, kind: "title1", maxW: 1740, page: pg };
});
notes.s0 = { x: 450, y: 0, w: 620, size: "l", page: "p0", text: "اضغط «ابدأ» وامشِ في التطبيق: عنوان، متجر، سلة، دفع، ثم يتابع الطلب نفسه حتى الباب.\n\nشريط X الأسود هو المتجر، والأبيض هو الكابتن. يمتلئان مع طلبك ويلتقيان حين يصل، ويفترقان حين ينقطع شيء." };
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-25T08:00:00Z" }, title: "TAXO Market — إكس، الدفعة 1: الزبون", launch: { view: "focused", file: "Main.dc.html" }, pages: [{ id: "p0", name: "ابدأ من هنا" }, ...GROUPS.map(([g], i) => ({ id: "p" + (i + 1), name: g }))], boards, order, notes, designSystems: [] }, null, 1));
console.log("built", order.length, "blobs", Object.keys(blobs).length);
