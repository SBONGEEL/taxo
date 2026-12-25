// يمشي في التطبيق بضغطٍ حقيقيّ (إحداثيّاتٌ لا استدعاءُ دوال) من الترحيب إلى التقييم.  node tools/walk.mjs <مجلّد الإخراج> [w] [h]
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const [dir, w = "390", h = "844"] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9300 + Math.floor(Math.random() * 250);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "xwk"))}`, "--no-first-run", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 60; i++) { await sleep(400); try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch {} }
let bad = 0;
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wt = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wt.has(d.id)) { wt.get(d.id)(d); wt.delete(d.id); } if (d.method === "Runtime.exceptionThrown") { bad++; console.log("EXC", d.params.exceptionDetails.exception?.description?.slice(0, 300)); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wt.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }), ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result?.result?.value;
  await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: "file:///" + path.join(dir, "Main.html").replaceAll("\\", "/") }); await sleep(2500);
  const where = () => ev(`(function(){var v=document.querySelector('.v');if(v.classList.contains('inp'))return v.querySelector('.px').className.replace('scr px s-','').split(' ')[0];return v.classList.contains('at')?'store':'home'})()`);
  const tap = async (sel, want, wait = 750) => {
    const p = await ev(`(function(){var a=[].filter.call(document.querySelectorAll(${JSON.stringify(sel)}),function(e){var r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width&&c.visibility!=='hidden'});for(var i=0;i<a.length;i++){a[i].scrollIntoView({block:'nearest'});var r=a[i].getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(h&&(a[i].contains(h)||h.contains(a[i])&&h!==document.body))return [x,y]}return null})()`);
    if (!p) { bad++; console.log("✗ لا يُبلغ:", sel, "في", await where()); return; }
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", clickCount: 1 });
    await sleep(wait); const at = await where(), ok = !want || at === want; if (!ok) bad++; console.log(ok ? "✓" : "✗", sel, "→", at, ok ? "" : "المطلوب " + want);
  };
  await tap(".cta", "phone"); await tap(".cta", "code"); await tap(".cta", "address"); await tap(".cta", "home");
  await tap(".s1", "store"); await tap(".store .it .ip", "item"); await tap('[data-x="ip"]', "item"); await tap(".cta", "cart");
  console.log("السلة:", await ev("document.querySelector('.px .al').textContent")); await tap('.px [data-x="less"]', "cart"); await tap('.pl0 [data-x="tostore"]', "store");
  await tap(".store .ad:not(.has)", "store", 900); await tap(".cart", "cart"); await tap(".cta", "pay"); await tap('[data-v="wallet"]', "pay"); await tap(".cta", "waiting"); await sleep(4400); console.log("وحده →", await where()); await sleep(5400); console.log("وحده →", await where()); await sleep(9300); console.log("وحده →", await where());
  await tap('[data-v="5"]', "done"); await tap(".cta", "home"); console.log("السلة بعد التسليم ظاهرة؟", await ev("document.querySelector('.cart').classList.contains('on')"));
  for (const k of ["rides", "wallet", "offers", "account"]) await tap(`${k === "rides" ? ".home" : ".px"} .bt [data-go="${k}"]`, k); await tap(".px .rw[data-x=addresses]", "addresses"); await tap(".adr:nth-child(2)", "addresses"); await tap('.px [data-x="back"]', "account"); await tap(".px [data-a=theme]", "account"); console.log("ليلي؟", await ev("document.querySelector('.v').classList.contains('dark')"));
  await tap(".px .bt .hm", "home"); console.log(bad ? "✗ أخطاء " + bad : "المشوارُ كاملٌ بلا خطأ");
} finally { edge.kill(); }
process.exit(bad ? 1 : 0);
