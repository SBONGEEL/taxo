// لوحةُ «إكس» — الدفعةُ ١: الزبون كاملاً.  node build.mjs <مجلّد إخراجٍ على ويندوز>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { kit } from "./lib.mjs";
const out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
const { blobs, M: MX, MR, dc, local } = kit({ scripts: ["customer.js"], styles: ["customer.css"], blobsFile: "blobs.json", api: "MX" });
const GROUPS = [
  ["الدخول", [["welcome", "الترحيب"], ["phone", "رقم الهاتف"], ["code", "الرمز"], ["address", "العنوان"]]],
  ["الطلب", [["home", "الرئيسية"], ["sorted", "الترتيب والتصفية"], ["switch", "صنف من متجر آخر"], ["item", "الصنف وخياراته"], ["cart", "السلة"], ["pay", "الدفع"], ["payone", "طريقة دفع واحدة مفعّلة"]]],
  ["المتابعة", [["waiting", "بانتظار المتجر"], ["preparing", "يُجهَّز"], ["onway", "في الطريق"], ["done", "وصل، وتقييمان"]]],
  ["حين يحدث شيء", [["soldout", "نفد صنف"], ["cancelled", "اعتذر المتجر وعاد المبلغ"], ["atdoor", "الكابتن عند الباب ولا ردّ"], ["problem", "مشكلة في الطلب"]]],
  ["طلباتي وحسابي", [["rides", "طلباتي"], ["order", "تفاصيل طلب"], ["wallet", "المحفظة"], ["walletoff", "لا طريقة شحن مفعّلة"], ["topup", "شحن المحفظة"], ["addresses", "عناويني"], ["account", "حسابي"], ["offers", "عروضي"], ["notes", "الإشعارات"]]],
  ["الفراغ والخطأ وضعف الإنترنت", [["cartempty", "سلة فارغة"], ["cartmin", "أقل من الحد الأدنى"], ["ordersempty", "لا طلبات بعد"], ["closed", "متجر مغلق"], ["nostores", "لا متاجر قربك"], ["weak", "إنترنت بطيء"], ["offline", "لا إنترنت"], ["fail", "لم يصل ردّ"]]],
];
const boards = {}, order = [], notes = {};
const put = (f, title, id, theme, b) => {
  const w = (M) => `<div class="v v1 ${theme} live${["home", "sorted", "switch"].includes(id) ? "" : " inp now"}">${M.html()}</div>`;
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
