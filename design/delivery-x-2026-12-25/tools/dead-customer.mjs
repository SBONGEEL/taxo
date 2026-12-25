// يضغط كلَّ زرٍّ في كلِّ شاشةٍ من لوحة الزبون، ويطبع ما لا أثرَ لضغطه.  node tools/dead-customer.mjs <مجلّد الإخراج>
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const dir = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9300 + Math.floor(Math.random() * 250);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "xdd"))}`, "--no-first-run", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 60; i++) { await sleep(400); try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch {} }
let bad = 0;
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wt = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wt.has(d.id)) { wt.get(d.id)(d); wt.delete(d.id); } if (d.method === "Runtime.exceptionThrown") { bad++; console.log("EXC", d.params.exceptionDetails.exception?.description?.slice(0, 200)); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wt.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }), ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true }); if (r.result?.exceptionDetails) console.log("خطأ", r.result.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.result?.value; };
  await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const f of readdirSync(dir).filter((f) => /^X-.*-light\.html$/.test(f))) {
    const go = async () => { await send("Page.navigate", { url: "file:///" + path.join(dir, f).replaceAll("\\", "/") }); await sleep(900); };
    await go(); const scope = await ev("(function(){var v=document.querySelector('.v');return v.classList.contains('asking')?'.ask':v.classList.contains('inp')?'.px':v.classList.contains('at')?'.store':'.home'})()"), N = await ev(`document.querySelectorAll('${scope} button').length`), out = [];
    for (let i = 0; i < N; i++) {
      if (i) await go();
      const r = await ev(`(function(){var v=document.querySelector('.v'),b=document.querySelectorAll('${scope} button')[${i}];if(!b)return '';if(/\\bon\\b|sel/.test(b.className)||!b.offsetWidth||b.disabled)return '';var s=function(){return v.innerHTML+v.className+JSON.stringify(v.__S||'')},a=s();b.click();return s()===a?(b.textContent||b.getAttribute('aria-label')||'').trim().slice(0,26)+' ['+(b.dataset.x||b.dataset.a||b.dataset.go||'')+']':''})()`);
      if (r) out.push(r);
    }
    if (out.length) { bad++; console.log("✗", f, out.join(" | ")); }
  }
  console.log(bad ? "✗ " + bad : "لا زرَّ بلا أثر");
} finally { edge.kill(); }
process.exit(bad ? 1 : 0);
