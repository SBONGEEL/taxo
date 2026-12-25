// لوحةُ «إكس» — الدفعةُ ٢: المتجرُ والكاشيرُ والإيصال.  node build-merchant.mjs <مجلّد إخراجٍ على ويندوز>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { kit } from "./lib.mjs";
const out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });
const { blobs, M, MR, dc, local } = kit({ scripts: ["customer.js", "merchant.js"], styles: ["customer.css", "merchant.css"], blobsFile: "blobs-merchant.json", api: "MM" });
// المالُ يتطابق أو لا يُبنى: النقدُ والمحفظةُ = مبيعات اليوم، والطلبُ نفسُه 7.25 كما عند الزبون
const s = M.sums; if (Math.abs(s.cash + s.wal - s.tot) > 1e-9 || Math.abs(s.a - 7.25) > 1e-9) throw new Error("الأرقامُ لا تتطابق " + JSON.stringify(s));
const GROUPS = [
  ["التسجيل", [["mwelcome", "الترحيب"], ["mphone", "رقم المتجر"], ["minfo", "بيانات المتجر"], ["mplace", "الموقع والدوام"], ["mdocs", "الوثائق"], ["mwait", "قيد المراجعة"], ["mfix", "وثيقة تحتاج إعادة"]]],
  ["الطلبات", [["morders", "الطلبات الجارية"], ["mnew", "طلب جديد"], ["mprep", "يُجهَّز"], ["mready", "سلّم للكابتن"], ["mrefuse", "الاعتذار"], ["mhist", "السجل"], ["mold", "طلب من السجل"]]],
  ["القائمة", [["mmenu", "القائمة والتوفّر"], ["medit", "تعديل صنف"], ["mopts", "الخيارات"]]],
  ["المال ومتجري", [["mmoney", "المال"], ["mstat", "كشف التسوية"], ["mday", "تقرير اليوم"], ["mstore", "متجري"], ["mprof", "بيانات المتجر"], ["mlim", "النطاق وأقل طلب"], ["mhours", "أوقات العمل"], ["mdevice", "الجهاز والطابعة"], ["mpause", "إيقاف مؤقت"]]],
  ["الفراغ والخطأ", [["mnotes", "الإشعارات"], ["mempty", "لا طلبات"], ["mpaused", "متوقف مؤقتاً"], ["moffline", "لا إنترنت"], ["mpaper", "انتهى الورق"], ["mlate", "جاهز ولا كابتن"]]],
];
const POS = [["cpair", "ربط الجهاز"], ["cidle", "بانتظار الطلبات"], ["cnew", "طلب جديد"], ["cprep", "يُجهَّز"], ["cready", "سلّم للكابتن"], ["crefuse", "الاعتذار"], ["cpause", "إيقاف مؤقت"], ["cpaper", "انتهى الورق"], ["coff", "لا إنترنت"], ["s2idle", "الشاشة الثانية: ترحيب"], ["s2ready", "الشاشة الثانية: جاهز"]];
const boards = {}, order = [], notes = {};
const put = (f, title, id, cls, b, w = 390, h = 844) => {
  const x = (m) => `<div class="v v1 ${cls} inp now">${m.html()}</div>`;
  writeFileSync(join(proj, f + ".dc.html"), dc(title, x(MR), id, w, h)); writeFileSync(join(out, f + ".html"), local(x(M), id));
  boards[f + ".dc.html"] = { ...b, w, h, title, ...(id === "receipt" ? {} : { is_interactive: true }), radius: w > 400 ? 28 : 36, ...(w > 400 ? {} : { expand: "fill" }) }; order.push(f + ".dc.html");
};
put("Main", "ابدأ من هنا — تطبيق المتجر يعمل", "mwelcome", "light live flow", { page: "p0", x: 0, y: 0 });
put("Kasheer", "الكاشير يعمل — اضغط «اقبل الطلب»", "cnew", "pos light flow", { page: "p0", x: 860, y: 0 }, 1280, 800);
GROUPS.forEach(([g, list], gi) => {
  const pg = "p" + (gi + 1); let i = 0;
  for (const [id, name] of list) { const x = (i % 4) * 920, y = Math.floor(i / 4) * 1000; put(`X-${id}-light`, `${name}، نهاري`, id, "light live", { page: pg, x, y }); put(`X-${id}-dark`, `${name}، ليلي`, id, "dark live", { page: pg, x: x + 430, y }); i++; }
  notes["t" + gi] = { x: 0, y: -190, text: g, kind: "title1", maxW: 1740, page: pg };
});
POS.forEach(([id, name], i) => { put(`W-${id}-light`, `${name}، نهاري`, id, "pos light", { page: "p6", x: 0, y: i * 930 }, 1280, 800); put(`W-${id}-dark`, `${name}، ليلي`, id, "pos dark", { page: "p6", x: 1360, y: i * 930 }, 1280, 800); });
notes.tp = { x: 0, y: -190, text: "الكاشير بشاشتيه", kind: "title1", maxW: 2640, page: "p6" };
put("R-receipt", "الإيصال، ورق 80 مم", "receipt", "rcv light", { page: "p7", x: 0, y: 0 }, 1280, 980);
notes.s0 = { x: 450, y: 0, w: 340, size: "m", page: "p0", text: "الهاتف: سجّل متجراً، ثم اقبل الطلب وجهّزه وسلّمه.\n\nالشاشة العريضة: جهاز الكاشير.\n\nالشريط الأسود طبخك، والثاني طريق الكابتن. حين يلتقيان، سلّم الطلب." };
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-25T10:00:00Z" }, title: "TAXO MERCHANT — إكس، الدفعة 2: المتجر", launch: { view: "canvas", page: "p0" }, pages: [{ id: "p0", name: "ابدأ من هنا" }, ...GROUPS.map(([g], i) => ({ id: "p" + (i + 1), name: g })), { id: "p6", name: "الكاشير" }, { id: "p7", name: "الإيصال" }], boards, order, notes, designSystems: [] }, null, 1));
console.log("built", order.length, "blobs", Object.keys(blobs).length, JSON.stringify(s));
