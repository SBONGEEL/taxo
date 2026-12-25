// لوحةُ «إكس» — الدفعةُ ٣: Taxo Man داخل تطبيق الكابتن.  node build-captain.mjs <مجلّد إخراجٍ على ويندوز>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { kit } from "./lib.mjs";
const out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
const { blobs, M, MR, dc, local } = kit({ scripts: ["customer.js", "merchant.js", "captain.js"], styles: ["customer.css", "merchant.css", "captain.css"], blobsFile: "blobs-captain.json", api: "CM" });
// ما يأخذه − ما يدفعه = ربحُه + حصّةُ TAXO في كلِّ طلب، و#4821 هو نفسُه عند الزبون (8.25) وعند المتجر (7.25)
const s = M.sums; for (const [no, a, b] of s.all) if (Math.abs(a - b) > 1e-9) throw new Error("لا يتطابق " + no);
if (Math.abs(s.a - 7.25) > 1e-9 || Math.abs(s.take - 8.25) > 1e-9) throw new Error("الطلبُ يختلف عن الزبون والمتجر " + JSON.stringify(s));
const GROUPS = [
  ["الدخول", [["serv", "خدماتي"], ["intro", "أول مرة"], ["bdebt", "عليه دين"], ["bsub", "اشتراك منتهٍ"], ["bride", "رحلة جارية"], ["soon", "قبل الإطلاق"]]],
  ["الاستقبال", [["wait", "بانتظار طلب"], ["cash", "كم معك نقداً"], ["zero", "لا نقد معه"], ["off", "متوقف"]]],
  ["العرض", [["offer", "عرض نقدي"], ["offerw", "عرض مدفوع"], ["offer2", "طلب ثانٍ على الطريق"]]],
  ["المتجر", [["go", "إلى المتجر"], ["nready", "لم يجهز بعد"], ["store", "دفع واستلام"], ["leave", "ترك الطلب"]]],
  ["الزبون", [["drive", "إلى الزبون"], ["door", "عند الباب"], ["wrong", "رمز خاطئ"], ["lock", "ثلاثة رموز خاطئة"], ["done", "سُلّم"], ["two", "طلبان معاً"], ["fail", "تعذّر التسليم"], ["review", "عند المشرف"], ["net", "لا إنترنت"]]],
  ["المال", [["hist", "سجل التوصيل"], ["old", "طلب من السجل"], ["debt", "المستحقات"], ["paid", "بعد السداد"]]],
];
const boards = {}, order = [], notes = {};
const put = (f, title, id, cls, b) => {
  const x = (m) => `<div class="v v1 ${cls} inp now">${m.html()}</div>`;
  writeFileSync(join(proj, f + ".dc.html"), dc(title, x(MR), id)); writeFileSync(join(out, f + ".html"), local(x(M), id));
  boards[f + ".dc.html"] = { ...b, w: 390, h: 844, title, is_interactive: true, radius: 36, expand: "fill" }; order.push(f + ".dc.html");
};
put("Main", "ابدأ من هنا — Taxo Man يعمل", "serv", "light live flow", { page: "p0", x: 0, y: 0 });
GROUPS.forEach(([g, list], gi) => {
  const pg = "p" + (gi + 1);
  list.forEach(([id, name], i) => { const x = (i % 4) * 920, y = Math.floor(i / 4) * 1000; put(`X-${id}-light`, `${name}، نهاري`, id, "light live", { page: pg, x, y }); put(`X-${id}-dark`, `${name}، ليلي`, id, "dark live", { page: pg, x: x + 430, y }); });
  notes["t" + gi] = { x: 0, y: -190, text: g, kind: "title1", maxW: 1740, page: pg };
});
notes.s0 = { x: 450, y: 0, w: 340, size: "m", page: "p0", text: "افتح Taxo Man وابدأ. يصلك طلب بعد ثوانٍ: اقبله، ادفع للمتجر، ثم سلّم.\n\nرمز سلمى 7305، ورمز نادين 2946.\n\nالشريط الأسود ما تدفعه، والأبيض ما تأخذه. ينفدان مع وقت العرض، ويلتقيان عند التسليم." };
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-25T18:30:00Z" }, title: "Taxo Man — إكس، الدفعة 3: الكابتن", launch: { view: "canvas", page: "p0" }, pages: [{ id: "p0", name: "ابدأ من هنا" }, ...GROUPS.map(([g], i) => ({ id: "p" + (i + 1), name: g }))], boards, order, notes, designSystems: [] }, null, 1));
console.log("built", order.length, "blobs", Object.keys(blobs).length, JSON.stringify(s));
