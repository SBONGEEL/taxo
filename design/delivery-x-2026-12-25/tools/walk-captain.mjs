// يمشي في Taxo Man بضغطٍ وسحبٍ حقيقيَّين.  node tools/walk-captain.mjs <مجلّد الإخراج> [w] [h]
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const [dir, w = "390", h = "844"] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9300 + Math.floor(Math.random() * 250);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "xwm"))}`, "--no-first-run", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 60; i++) { await sleep(400); try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch {} }
let bad = 0, seen = new Set();
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wt = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wt.has(d.id)) { wt.get(d.id)(d); wt.delete(d.id); } if (d.method === "Runtime.exceptionThrown") { bad++; console.log("EXC", d.params.exceptionDetails.exception?.description?.slice(0, 300)); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wt.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }), ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result?.result?.value;
  await send("Page.enable"); await send("Runtime.enable");
  const open = async (f, W, H) => { await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: false }); await send("Page.navigate", { url: "file:///" + path.join(dir, f).replaceAll("\\", "/") }); await sleep(2300); };
  const where = async () => { const a = await ev("document.querySelector('.px').className.replace('scr px s-','').split(' ')[0]"); seen.add(a); return a; };
  const state = () => ev("(function(){return document.querySelector('.px').innerHTML.replace(/style=\"[^\"]*\"/g,'')+document.querySelector('.toast').textContent+document.querySelector('.toast').className+document.querySelector('.v').className})()");
  const tap = async (sel, want, wait = 650) => {
    await ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(e)e.scrollIntoView({block:'center'})})()`); await sleep(260);
    const p = await ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;var r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,q=document.elementFromPoint(x,y);return q&&(e.contains(q)||q.contains(e)&&q.tagName!=='SECTION')?[x,y]:null})()`);
    if (!p) { bad++; console.log("✗ لا يُبلغ:", sel, "في", await where()); return; }
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", clickCount: 1 });
    await sleep(wait); const at = await where(); if (want && at !== want) { bad++; console.log("✗", sel, "→", at, "المطلوب", want); } else console.log("✓", sel, "→", at);
  };
  const say = (n, ok) => { if (!ok) bad++; console.log(ok ? "✓" : "✗", n); }, m = () => ev("JSON.stringify(document.querySelector('.v').__S.hold.map(function(a){return a.no}))"), x = (k) => `.px [data-x="${k}"]`;
  const text = (s) => ev(`(document.querySelector(${JSON.stringify(s)})||{textContent:''}).textContent`);
  const drag = async (want, far = 1) => {
    const p = await ev("(function(){var k=document.querySelector('.knb').getBoundingClientRect(),b=document.querySelector('.sld').getBoundingClientRect();return [k.left+k.width/2,k.top+k.height/2,b.left+30]})()"), to = p[0] - (p[0] - p[2]) * far;
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p[0], y: p[1], button: "left", clickCount: 1 });
    for (let i = 1; i <= 12; i++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p[0] + ((to - p[0]) * i) / 12, y: p[1], button: "left", buttons: 1 }); await sleep(16); }
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to, y: p[1], button: "left", clickCount: 1 }); await sleep(700); say("سحب " + far + " ⇐ " + (await where()), (await where()) === want);
  };
  const code = async (c) => { for (const d of c) { const k = await ev(`(function(){var b=[].filter.call(document.querySelectorAll('.kpp button.n'),function(e){return e.textContent==='${d}'})[0].getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`); for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: k[0], y: k[1], button: "left", clickCount: 1 }); await sleep(120); } await sleep(1000); };
  // المشوارُ كلُّه: دخولٌ ⇐ عرضٌ ⇐ متجر ⇐ طلبٌ ثانٍ ⇐ تسليمان
  await open("Main.html", w, h);
  await tap(x("intro"), "intro"); await tap(x("start"), "wait"); await tap('.tls ' + '[data-x="cash"]', "cash"); await tap(x("cp"), "cash"); say("النقد 25", (await text(".csh .lsv b")) === "25.00"); await tap(x("csave"), "wait"); say("حُفظ 25", (await text(".tl b")) === "25.00");
  await sleep(4600); say("وصل العرض وحده", (await where()) === "offer"); await tap(x("yes"), "go"); await tap(x("store"), "store");
  await tap(x("slh"), "store"); await drag("store", 0.4); await sleep(6800); say("عرضٌ ثانٍ والأوّل معه", (await where()) === "offer2"); await tap(x("yes"), "store", 900); say("طلبان: " + (await m()), (await m()) === '["#4821","#4824"]');
  await drag("store"); say("الثاني بلا دفع", !(await text(".sld")).includes("7.25")); await drag("drive"); say("إلى سلمى أوّلاً", (await text(".iw b")) === "سلمى");
  await tap(x("two"), "two"); await tap('[data-v="#4821"]', "drive"); await tap(x("door"), "door"); await tap('.chr [data-v="10"]', "door"); say("الباقي 1.75", (await text(".chg")).includes("1.75"));
  await code("1111"); say("خطأٌ أوّل: " + (await text(".cdl small")), (await text(".cdl small")) === "بقيت محاولتان"); await tap(x("key"), "door", 200); await tap(x("del"), "door", 200); say("مُسح", (await text(".otp")) === "");
  await code("7305"); say("سُلّم والربح 1.00", (await where()) === "done" && (await text(".dwn .amt b")) === "1.00"); say("صافي اليوم 5.50", (await text(".bigm")).includes("5.50")); await tap(".cta", "drive");
  await tap(x("door"), "door"); await code("1111"); await code("2222"); await code("3333"); say("ثلاثةٌ ⇐ القفل", (await where()) === "lock"); await sleep(5600); say("أكّد الزبون، والصافي 6.25", (await where()) === "done" && (await text(".bigm")).includes("6.25")); await tap(".cta", "wait"); say("لا طلبَ بيده", (await m()) === "[]" && (await text(".cr2 .amt b")) === "6.25");
  await tap(x("hist"), "hist"); await tap('[data-v="#4821"]', "old"); await tap(x("hist"), "hist"); await tap('.bt [data-x="wait"]', "wait"); await tap(x("theme"), "wait"); say("ليلي", await ev("document.querySelector('.v').classList.contains('dark')")); await tap(".onl", "wait"); say("توقّف", (await text(".onl")) === "غير متّصل"); await tap(x("toride"), "serv");
  // الرفض، ونفادُ الوقت، والترك، والتعذّر
  await open("Main.html", w, h); await ev("document.querySelector('.v').__go('offer',1)"); await sleep(7600); say("نفد الوقت ⇐ انتظار", (await where()) === "wait"); await sleep(4600); await tap(x("nocash"), "cash"); await tap(x("csave"), "wait"); await sleep(4600); await tap(x("no"), "wait"); await sleep(4600); await tap(x("yes"), "go"); await tap(x("leave"), "leave"); await tap(x("back"), "go"); await tap(x("leave"), "leave"); await tap(x("left"), "wait"); say("تُرك: " + (await m()), (await m()) === "[]");
  await open("X-drive-light.html", w, h); await tap(x("fail"), "fail"); await tap(x("send"), "fail"); await tap('[data-v="3"]', "fail"); await tap(x("send"), "fail"); await tap(x("snap"), "fail"); await tap(x("send"), "review"); say("السبب", (await text(".tt b")) === "ليس معه الثمن"); await tap(".cta", "wait");
  await open("X-bdebt-light.html", w, h); await tap('.isk .cta', "debt"); await tap(".cta", "paid"); await tap(".cta", "wait");
  // كلُّ زرٍّ في كلِّ شاشة: ضغطُه يغيّر شيئاً
  const dead = []; const { readdirSync } = await import("node:fs");
  for (const f of readdirSync(dir).filter((f) => /^X-.*-light\.html$/.test(f))) {
    await open(f, w, h); const id = f.slice(2, -11);
    const r = await ev(`(function(){var v=document.querySelector('.v'),o=[],snap=function(){return document.querySelector('.px').innerHTML+document.querySelector('.toast').className+document.querySelector('.toast').textContent+v.className+document.querySelector('.px').className},N=document.querySelectorAll('.px>*:not(.dim) button').length,H=v.__S.hold.slice(),O=v.__S.o;for(var i=0;i<N;i++){var b=document.querySelectorAll('.px>*:not(.dim) button')[i];if(!b)continue;var t=(b.textContent||b.getAttribute('aria-label')).trim().slice(0,24);if(/\\bon\\b|sel/.test(b.className)&&!/onl/.test(b.className)||b.dataset.x==='${id}'||b.dataset.x==='del')continue;document.querySelector('.toast').className='toast';document.querySelector('.toast').textContent='';var a=snap();b.click();if(snap()===a)o.push(t||b.dataset.x);v.__S.hold=H.slice();v.__S.o=O;v.__S.off=0;v.__go('${id}',1)}return o.join(' | ')})()`);
    if (r) dead.push(id + ": " + r);
  }
  say("لا زرَّ بلا أثر" + (dead.length ? "\n  " + dead.join("\n  ") : ""), !dead.length);
  console.log("الشاشات التي مرّ بها:", seen.size, bad ? "✗ أخطاء " + bad : "المشوارُ كاملٌ بلا خطأ");
} finally { edge.kill(); }
process.exit(bad ? 1 : 0);
