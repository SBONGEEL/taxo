// لوحةُ «إكس» — الدفعةُ ٤: قسمُ التوصيل في لوحة الإدارة.  node build-panel.mjs <مجلّد إخراجٍ على ويندوز>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { here, rd } from "./lib.mjs";
const out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
const css = rd(join(here, "src", "panel.css")), js = rd(join(here, "src", "panel.js")).replace(/^\s*\/\/.*$/gm, "");
const PP = new Function(js + ";return PP")();
const icons = [...new Set([...js.matchAll(/ms\('([a-z_0-9]+)'\)|'([a-z]+(?:_[a-z]+)*)'/g)].map((m) => m[1] || m[2]).concat(["group", "route", "payments", "settings", "chevron_left", "package_2", "expand_more"]))];
// أسماءُ الأيقونات وحدَها من الشيفرة: ما ليس أيقونةً يُسقط الطلبَ كلَّه، فتُصفّى بقائمةٍ معروفة
const KNOWN = "account_balance_wallet add badge bar_chart bolt calendar_month call cancel check chevron_left close contrast description directions_car error expand_more gavel group image info lock menu monitoring package_2 pause payments person_remove person_search photo_camera point_of_sale report route schedule search settings storefront timer tune undo verified visibility_off warning wifi wifi_off wrong_location".split(" ");
const missing = [...js.matchAll(/ms\('([a-z_0-9]+)'\)/g)].map((m) => m[1]).filter((i) => !KNOWN.includes(i));
if (missing.length) throw new Error("أيقونةٌ ليست في القائمة: " + missing);
const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;700;800&display=swap"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=' + KNOWN.join(",") + '&display=block">';
const s = PP.sums, near = (a, b) => Math.abs(a - b) < 1e-9;
if (!near(s.today.c + s.today.w, s.today.sales) || !near(s.bill[0], 42) || !near(s.today.sales, s.stores.reduce((t, x) => t + x[2], 0)) || !near(s.rep[0], 8)) throw new Error("الأرقامُ لا تتطابق " + JSON.stringify(s));
const dc = (title, inner, id, w, h) => `<!doctype html>
<html lang="ar" dir="rtl">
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
componentDidMount() { ${js}
var go = function () { var r = document.querySelector('.p'); if (!r) return false; PP.mount(r, '${id}'); return true; }; var t = 0; (function w() { if (!go() && t++ < 40) setTimeout(w, 100); })(); }
renderVals() { return {}; }
}
</script>
</body>
</html>
`;
const local = (body, id) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FONT}<style>${css}</style></head><body>${body}<script>${js};PP.mount(document.querySelector('.p'),'${id}')</script></body></html>`;
const boards = {}, order = [], notes = {}, W = 1440, H = 900;
const put = (f, title, id, cls, b, w = W, h = H) => {
  const x = `<div class="p ${cls}">${PP.html(id, cls.includes("ph"))}</div>`;
  writeFileSync(join(proj, f + ".dc.html"), dc(title, x, id, w, h)); writeFileSync(join(out, f + ".html"), local(x, id));
  boards[f + ".dc.html"] = { ...b, w, h, title, is_interactive: true, radius: w > 400 ? 20 : 36 }; order.push(f + ".dc.html");
};
// ما يطول عن 900 يُعرض كاملاً في لوحه
const TALL = { decstore: 960, dectaxo: 980, stores: 1000 }, PHT = { decide: 1212, decstore: 1420, now: 1210, stores: 1330 };
const GROUPS = [
  ["التوصيل الآن", [["now", "التوصيل الآن"], ["order", "طلب بلا كابتن"], ["orderc", "طلب معه كابتن"], ["cancel", "إلغاء طلب"], ["nowempty", "لا طلبات"]]],
  ["المتاجر", [["stores", "المتاجر"], ["review", "مراجعة متجر جديد"], ["reviewok", "جاهز للاعتماد"], ["store", "صفحة المتجر"], ["terms", "شروط المتجر"]]],
  ["البلاغات والقرارات", [["reports", "بلاغات الزبائن"], ["decide", "البلاغ: لا اختيار مسبق"], ["decstore", "ردّ على المتجر"], ["dectaxo", "ردّ على TAXO"], ["undels", "طلبات لم تُسلَّم"], ["undecide", "لم يُسلَّم، نقداً"], ["undwallet", "لم يُسلَّم، محفظة"], ["undok", "بعد اعتمادك الخيارات"]]],
  ["المال والأجهزة", [["settle", "مستحقّات المتاجر"], ["stat", "كشف متجر"], ["payout", "تسجيل الصرف"], ["topup", "شحن المحافظ"], ["devices", "أجهزة الكاشير"], ["pair", "تسليم جهاز"], ["paircode", "رمز الربط"]]],
  ["التقارير والإعدادات", [["stats", "تقرير 7 أيام"], ["statsday", "تقرير اليوم"], ["setgen", "التشغيل"], ["setfee", "الرسوم والعمولة"], ["settime", "الأوقات"], ["setopt", "قرارات المشرف"], ["capt", "في صفحة الكابتن"]]],
];
put("Main", "ابدأ من هنا — اللوحة تعمل", "now", "light", { page: "p0", x: 0, y: 0 });
notes.s0 = { x: 1500, y: 0, w: 360, size: "m", page: "p0", text: "جرّب: افتح «البلاغات والقرارات»، ثم بلاغ لينا، واختر من يدفع.\n\nعلامة X عند كل طلب: الأسود تجهيز المتجر، والبرتقالي طريق الكابتن.\n\nالأسماء والأرقام للتجربة." };
GROUPS.forEach(([g, list], gi) => {
  const pg = "p" + (gi + 1);
  list.forEach(([id, name], i) => { put(`X-${id}-light`, `${name}، نهاري`, id, "light", { page: pg, x: 0, y: i * 1120 }, W, TALL[id]); put(`X-${id}-dark`, `${name}، ليلي`, id, "dark", { page: pg, x: 1520, y: i * 1120 }, W, TALL[id]); });
  notes["t" + gi] = { x: 0, y: -240, text: g, kind: "title1", maxW: 2960, page: pg };
});
[["now", "التوصيل الآن"], ["stores", "المتاجر"], ["decide", "قرار البلاغ"], ["decstore", "ردّ على المتجر"]].forEach(([id, name], i) => { put(`M-${id}-light`, `${name}، نهاري`, id, "ph light", { page: "p6", x: i * 940, y: 0 }, 390, PHT[id]); put(`M-${id}-dark`, `${name}، ليلي`, id, "ph dark", { page: "p6", x: i * 940 + 430, y: 0 }, 390, PHT[id]); });
notes.tm = { x: 0, y: -240, text: "على الهاتف", kind: "title1", maxW: 3640, page: "p6" };
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-26T02:30:00Z" }, title: "لوحة الإدارة — إكس، الدفعة 4: التوصيل", launch: { view: "canvas", page: "p0" }, pages: [{ id: "p0", name: "ابدأ من هنا" }, ...GROUPS.map(([g], i) => ({ id: "p" + (i + 1), name: g })), { id: "p6", name: "على الهاتف" }], boards, order, notes, designSystems: [] }, null, 1));
console.log("built", order.length, JSON.stringify(s.today), JSON.stringify(s.bill));
