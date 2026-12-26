// لوحةُ «إكس» — شاشةُ المكالمة داخل التطبيق (أمرُ المالك ٢٦/١٢، أوّلاً/٢).  node build-call.mjs <مجلّد إخراجٍ على ويندوز>
// القياساتُ والألوانُ والكلماتُ من الشيفرة نفسِها: rn/packages/delivery/call/CallScreen.tsx وCallButtons.tsx وkit/look.ts
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const out = process.argv[2], proj = join(out, "project");
mkdirSync(proj, { recursive: true });

const FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&family=Unbounded:wght@600;800&display=swap">';
const CSS = `html,body{margin:0;height:100%;background:#0B0C0F}
.c{position:relative;box-sizing:border-box;width:100%;height:100vh;max-width:430px;margin:0 auto;overflow:hidden;direction:rtl;font-family:'Readex Pro',system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none}
.c *{box-sizing:border-box}
.c.light{--ink:#14161A;--sf:#FFFFFF;--tx:#14161A;--mu:#5B616B;--ln:#DDE1E8;--bg:#EEF0F4;--sk:#E6E9EF;--ac:#F05A28;--bar:#14161A;--hd:linear-gradient(160deg,#FF9A5C 0%,#F05A28 46%,#D9440F 100%);--rw:linear-gradient(90deg,#FFFFFF 0%,#F1F3F7 65%,#D5DAE3 100%);--sh:0 1px 2px rgba(20,22,26,.05),0 8px 18px rgba(20,22,26,.07),0 20px 36px rgba(20,22,26,.07)}
.c.dark{--ink:#FFF3EA;--sf:#181B21;--tx:#F3F4F6;--mu:#A4ABB6;--ln:#2A2E37;--bg:#090A0C;--sk:#252A33;--ac:#FF6A33;--bar:#1D2027;--hd:linear-gradient(160deg,#A8461A 0%,#84300F 46%,#521C07 100%);--rw:linear-gradient(90deg,#F3F4F6 0%,#D5D9E0 65%,#AEB4BF 100%);--sh:0 0 0 1px rgba(255,255,255,.05),0 14px 28px rgba(0,0,0,.5)}
.c button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer}
.c .n{font-family:'Unbounded','Readex Pro',sans-serif;font-weight:600;font-variant-numeric:tabular-nums;unicode-bidi:isolate}
.c .call{position:absolute;inset:0;background:var(--hd);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:70px 24px 44px;text-align:center}
.c .top b{display:block;font-size:13.5px;line-height:20px;font-weight:700}.c .top .n{font-size:13px;line-height:20px}
.c .x{position:relative;width:220px;height:260px;margin:0 auto}
.c .rb{position:absolute;left:88px;top:-15px;width:44px;height:290px;border-radius:22px;box-shadow:0 12px 24px rgba(90,26,4,.36)}
.c .rb.k{background:linear-gradient(90deg,#2A2D34 0%,#14161A 60%,#08090B 100%);transform:rotate(40deg)}
.c .rb.w{background:var(--rw);transform:rotate(-40deg)}
.c .face{position:absolute;left:50px;top:70px;width:120px;height:120px;border-radius:60px;background:var(--sf);color:var(--tx);display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:700;box-shadow:0 14px 16px rgba(50,14,2,.4)}
.c .who{margin:0;font-size:23px;line-height:32px;font-weight:700}
.c .say{min-height:54px;margin-top:4px;display:flex;align-items:center;justify-content:center;font-size:16px;line-height:23px;font-weight:700}.c .say .n{font-size:20px}
.c .bt{display:flex;justify-content:center;gap:44px}
.c .big{min-width:92px;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:13.5px;line-height:20px;font-weight:700}
.c .disc{width:72px;height:72px;border-radius:36px;display:flex;align-items:center;justify-content:center;color:#fff;border:2.5px solid #fff}
.c .page{position:absolute;inset:0;background:var(--bg);color:var(--tx);padding:70px 14px 0;text-align:right}
.c .page h2{margin:0 4px 12px;font-size:20px;line-height:30px}
.c .card{background:var(--sf);border-radius:28px;box-shadow:var(--sh);padding:16px;margin-bottom:14px}
.c .row{display:flex;align-items:center;gap:12px}.c .row .f{flex:1;min-width:0}
.c .row b{display:block;font-size:15px;line-height:22px;font-weight:600}.c .row small{display:block;font-size:12px;line-height:18px;color:var(--mu);font-weight:500}
.c .av{width:46px;height:46px;border-radius:23px;background:var(--sk);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;flex:none}
.c .rd{width:46px;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center;flex:none;background:var(--sk)}.c .rd.a{background:var(--ac);color:#14161A}
.c .hr{height:1px;background:var(--ln);margin:12px 0}
.c .ic{width:40px;height:40px;border-radius:14px;background:var(--sk);display:flex;align-items:center;justify-content:center;flex:none}
.c .note{margin:4px 6px 0;font-size:12.5px;line-height:20px;color:var(--mu);font-weight:500}
`;
const P = {
  phone: "M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4.5 6a2 2 0 0 1 2-2z",
  close: "M6 6l12 12M18 6L6 18",
  mic: "M12 14.5a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5.5a3 3 0 0 0 3 3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21",
  micOff: "M15 11V6a3 3 0 0 0-6 0v5.5a3 3 0 0 0 3 3M6 11.5a6 6 0 0 0 9.5 4.9M18 11.5v.5M12 17.5V21M4 4l16 16",
  voice: "M4 5h16v11h-8l-4 4v-4H4zM8.5 9.5v2M12 8v5M15.5 9.5v2",
};
/** يعمل في اللوحة وعلى القرص: حالةٌ واحدةٌ تُرسم، والأزرارُ تنقل بينها */
function run(root, first, P) {
  const ic = (d, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${`<path d="${P[d]}"/>`}</svg>`;
  const G = "#157A4C", R = "#C62F2F", B = "var(--bar)";
  let muted = false, at = 0, who = "سامر", tick, next;
  const big = (go, label, paint, d, on) => `<button class="big" data-go="${go}"><span class="disc" style="background:${on ? "#fff" : paint};color:${on ? "#14161A" : "#fff"}">${ic(d, 28)}</span>${label}</button>`;
  const call = (words, buttons) => `<div class="call"><div class="top"><b>مكالمة من داخل التطبيق</b><span class="n">⁦#4821⁩</span></div><div><div class="x"><i class="rb k"></i><i class="rb w"></i><div class="face">${who[0]}</div></div><p class="who">${who}</p><div class="say">${words}</div></div><div class="bt">${buttons}</div></div>`;
  const clock = () => { const s = Math.floor((Date.now() - at) / 1000); return `<span class="n">${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}</span>`; };
  const line = (go, d, a, b) => `<button class="row" style="width:100%;text-align:right" data-go="${go}"><span class="ic">${ic(d, 20)}</span><span class="f"><b>${a}</b><small>${b}</small></span></button>`;
  const S = {
    order: () => `<div class="page"><h2>طلبك</h2><div class="card"><div class="row"><span class="av">س</span><span class="f"><b>سامر</b><small>الكابتن، في الطريق إليك</small></span><button class="rd a" aria-label="مكالمة من التطبيق مع الكابتن" data-go="calling">${ic("voice", 22)}</button><button class="rd" aria-label="اتصال عادي بالكابتن" data-go="order">${ic("phone", 20)}</button></div></div><div class="card">${line("store", "voice", "كلم المتجر من التطبيق", "شاورما الحارة")}<div class="hr"></div>${line("order", "phone", "اتصال عادي", "من رقمك إلى رقمه")}</div><p class="note">تختفي هذه الأزرار كلها مع الرقم حين يُسلَّم الطلب أو يُلغى.</p></div>`,
    calling: () => call("يرن عنده…", big("over", "إلغاء", R, "close")),
    incoming: () => call("يتصل بك", big("on", "رد", G, "phone") + big("over", "رفض", R, "close")),
    on: () => call(clock(), big("mute", muted ? "افتح صوتي" : "اكتم صوتي", B, muted ? "micOff" : "mic", muted) + big("over", "إنهاء", R, "close")),
    weak: () => call("الشبكة ضعيفة…", big("mute", "اكتم صوتي", B, "mic") + big("over", "إنهاء", R, "close")),
    noanswer: () => call("الكابتن لم يرد", big("order", "إغلاق", B, "close")),
    over: () => call("انتهت المكالمة", big("order", "إغلاق", B, "close")),
  };
  let now;
  const show = (id) => {
    clearInterval(tick); clearTimeout(next); now = id; root.innerHTML = S[id]();
    if (id === "on") tick = setInterval(() => { const s = root.querySelector(".say"); if (s) s.innerHTML = clock(); }, 500);
    if (id === "calling" && moved) next = setTimeout(() => { at = Date.now(); show("on"); }, 2500);
    if (id === "over" && moved) next = setTimeout(() => show("order"), 2400);
  };
  let moved = false;
  if (first === "on" || first === "muted") at = Date.now() - 83000;
  if (first === "muted") muted = true;
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    const go = b.dataset.go; moved = true;
    if (go === "mute") { muted = !muted; if (!at) at = Date.now(); return show("on"); }
    if (go === "store") { who = "شاورما الحارة"; muted = false; return show("calling"); }
    if (go === "calling") { who = "سامر"; muted = false; }
    if (go === "on") at = Date.now();
    show(go === "order" && now === "order" ? "order" : go);
  });
  show(first === "muted" ? "on" : first);
}
const code = (id) => `var P=${JSON.stringify(P)};${run.toString()}`;
const dc = (title, tone, id) => `<!doctype html>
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
${CSS}</style>
</helmet>
<div class="c ${tone}"></div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
componentDidMount() { ${code()}
var go = function () { var r = document.querySelector('.c'); if (!r) return false; run(r, '${id}', P); return true; }; var t = 0; (function w() { if (!go() && t++ < 40) setTimeout(w, 100); })(); }
renderVals() { return {}; }
}
</script>
</body>
</html>
`;
const local = (tone, id) => `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${FONT}<style>${CSS}</style></head><body><div class="c ${tone}"></div><script>${code()};run(document.querySelector('.c'),'${id}',P)</script></body></html>`;

const boards = {}, order = [], notes = {};
const put = (f, title, tone, id, x, y) => {
  writeFileSync(join(proj, f + ".dc.html"), dc(title, tone, id));
  writeFileSync(join(out, f + ".html"), local(tone, id));
  boards[f + ".dc.html"] = { x, y, w: 390, h: 844, title, is_interactive: true, radius: 36, expand: "fill" };
  order.push(f + ".dc.html");
};
const LIST = [["order", "الزران في الطلب"], ["calling", "يتصل"], ["incoming", "مكالمة واردة"], ["on", "المكالمة جارية"], ["muted", "صوته مكتوم"], ["weak", "الشبكة ضعيفة"], ["noanswer", "لم يرد"], ["over", "انتهت"]];
put("Main", "ابدأ من هنا — اضغط زر المكالمة", "light", "order", 0, 0);
LIST.forEach(([id, name], i) => { const x = 900 + i * 430; put(`K-${id}-light`, `${name}، نهاري`, "light", id, x, 0); put(`K-${id}-dark`, `${name}، ليلي`, "dark", id, x, 960); });
notes.s0 = { x: 0, y: 900, w: 390, size: "m", text: "المكالمة داخل التطبيق: بين الزبون والكابتن، وبين الزبون والمتجر.\n\nزرها أولاً والاتصال العادي بجانبه. ويختفيان مع الرقم حين ينتهي الطلب." };
writeFileSync(join(proj, "canvas.json"), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-26T21:50:00Z" }, title: "TAXO Market Delivery — شاشة المكالمة", launch: { view: "canvas" }, boards, order, notes, designSystems: [] }, null, 1));
console.log("built", order.length);
