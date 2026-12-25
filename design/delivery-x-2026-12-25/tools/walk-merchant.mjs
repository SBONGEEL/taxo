// يمشي في تطبيق المتجر والكاشير بضغطٍ حقيقيّ.  node tools/walk-merchant.mjs <مجلّد الإخراج> [w] [h]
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
  const say = (n, ok) => { if (!ok) bad++; console.log(ok ? "✓" : "✗", n); }, m = () => ev("JSON.stringify(document.querySelector('.v').__S.m)"), x = (k) => `.px [data-x="${k}"]`;
  // الهاتف: تسجيلٌ ⇐ اعتماد ⇐ طلبٌ ⇐ تجهيز ⇐ تسليم
  await open("Main.html", w, h);
  await tap(".cta", "mphone"); await tap(".cta", "minfo"); await tap(".cta", "mplace"); await tap(".cta", "mdocs"); await tap(".cta", "mwait"); await sleep(5600); say("اعتُمد وحده", (await where()) === "morders");
  await tap('[data-v="#4821"]', "mnew"); await tap(x("maccept"), "mprep"); await tap(x("mdone0"), "mready"); await sleep(6900); say("أُغلق بعد دفع الكابتن: " + (await m()), (await where()) === "morders" && !(await m()).includes("4821"));
  await tap('[data-v="#4819"]', "mprep"); await tap(x("mrefuse"), "mrefuse"); await tap(x("refused"), "morders"); say("خرج 4819", !(await m()).includes("4819"));
  await tap(x("mnotes"), "mnotes"); await tap(x("morders"), "morders"); await tap(x("mpause"), "mpause"); await tap(".cta", "mpaused"); await tap(x("resume"), "morders");
  await tap(x("mhist"), "mhist"); await tap(x("h1"), "mhist"); await tap(x("h2"), "mhist"); await tap(x("h0"), "mhist"); await tap('[data-v="#4805"]', "mold"); await tap(x("mhist"), "mhist");
  await tap(x("mmenu"), "mmenu"); await tap(x("t2"), "mmenu", 900); say("نزل إلى المشروبات", (await ev("document.querySelector('.px .sc').scrollTop")) > 200); await tap(x("t0"), "mmenu", 900); await tap(x("sold"), "mmenu"); await tap(x("medit"), "medit"); await tap(x("mopts"), "mopts"); await tap(".cta", "medit"); await tap(".cta", "mmenu");
  await tap(x("mmoney"), "mmoney"); await tap(x("mday"), "mday"); await tap(x("mmoney"), "mmoney"); await tap(x("mstat"), "mstat"); await tap(x("mmoney"), "mmoney");
  await tap(x("mstore"), "mstore"); await tap(x("mprof"), "mprof"); await tap(".cta", "mstore"); await tap(x("mlim"), "mlim"); await tap(x("stu"), "mlim"); say("النطاق صار 6", (await ev("document.querySelector('.lsv b').textContent")) === "6"); await tap(".cta", "mstore"); await tap(x("mhours"), "mhours"); await tap(".cta", "mstore"); await tap(x("mdevice"), "mdevice"); await tap(x("mstore"), "mstore"); await tap(x("theme"), "mstore"); say("ليلي", await ev("document.querySelector('.v').classList.contains('dark')"));
  // الكاشير: الأربعةُ حتى الفراغ
  await open("Kasheer.html", 1280, 800);
  await tap(x("crefuse"), "crefuse"); await tap(x("cback"), "cnew"); await tap(x("caccept"), "cprep"); await sleep(3600); say("وصل طلبٌ جديد أثناء التجهيز", (await m()).includes("4822"));
  await tap(x("cpause"), "cpause"); await tap(x("coffd"), "cnew"); await tap(x("cresume"), "cnew"); await tap('[data-v="#4821"]', "cprep"); await tap(x("cdone"), "cready"); await sleep(7000); say("أُغلق 4821، وفُتح التالي", (await where()) === "cnew" && !(await m()).includes("4821"));
  await tap(x("crefuse"), "crefuse"); await tap(x("crefused")); say("خرج 4822", !(await m()).includes("4822")); await open("W-coff-light.html", 1280, 800); await tap(x("cretry"), "cnew"); await open("W-cpaper-light.html", 1280, 800); await tap(x("cnew"), "cnew");
  await open("W-cpair-light.html", 1280, 800); await tap(x("key"), "cpair", 200); await tap(x("key"), null, 1500); say("ارتبط ⇐ انتظار", (await where()) === "cidle");
  // كلُّ زرٍّ في كلِّ شاشة: ضغطُه يغيّر شيئاً
  const dead = []; const { readdirSync } = await import("node:fs");
  for (const f of readdirSync(dir).filter((f) => /^[XW]-.*-light\.html$/.test(f))) {
    const pos = f[0] === "W"; await open(f, pos ? 1280 : w, pos ? 800 : h); const N = await ev("document.querySelectorAll('.px button').length");
    const r = await ev(`(function(){var v=document.querySelector('.v'),o=[],st=JSON.stringify(v.__S),snap=function(){return document.querySelector('.px').innerHTML+document.querySelector('.toast').className+document.querySelector('.toast').textContent+v.className+document.querySelector('.px').className};for(var i=0;i<${N};i++){var b=document.querySelectorAll('.px button')[i];if(!b)continue;var t=(b.textContent||b.getAttribute('aria-label')).trim().slice(0,24);if(/\\bon\\b|\\bcur\\b|sel/.test(b.className)&&!/swt/.test(b.className)||document.querySelector('.px').className.indexOf('s-'+b.dataset.x+' ')>0)continue;document.querySelector('.toast').className='toast';document.querySelector('.toast').textContent='';var a=snap();b.click();if(snap()===a)o.push(t||b.dataset.x);var g=v.__home||(v.__home='${f.slice(2, -11)}');v.__S.m=JSON.parse(st).m;v.__S.co=null;v.__S.off=0;v.__go(g,1)}return o.join(' | ')})()`);
    if (r) dead.push(f + ": " + r);
  }
  say("لا زرَّ بلا أثر" + (dead.length ? "\n  " + dead.join("\n  ") : ""), !dead.length);
  console.log("الشاشات التي مرّ بها:", seen.size, bad ? "✗ أخطاء " + bad : "المشوارُ كاملٌ بلا خطأ");
} finally { edge.kill(); }
process.exit(bad ? 1 : 0);
