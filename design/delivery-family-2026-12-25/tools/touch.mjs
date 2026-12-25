// node touch.mjs <page> <w> <h> [css إضافيّ] — سحبُ إصبعٍ على كلِّ لسانٍ (أو على الشاشة وحدَها) ثلاثَ مرّات
import { spawn } from "node:child_process";
import path from "node:path";
const here = process.cwd(), PORT = 9300 + Math.floor(Math.random() * 600);
const [pg, w0, h0, css = ""] = process.argv.slice(2), W = +w0, H = +h0;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(here, "proft" + PORT)}`, "--no-first-run", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok; for (let i = 0; i < 90 && !ok; i++) { await sleep(400); try { ok = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === "Runtime.exceptionThrown") console.log("EXC", d.params.exceptionDetails.exception?.description); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.navigate", { url: "file:///" + path.join(here, pg).replaceAll("\\", "/") }); await sleep(2800);
  if (css) await ev(`(()=>{const e=document.createElement('style');e.textContent=${JSON.stringify(css)};document.head.appendChild(e)})()`);
  const cur = "(document.querySelector('.pg.on .v')||document.querySelector('.v'))";
  const drag = async (Y, d) => { const X = W / 2; await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: X, y: Y }] }); for (let k = 1; k <= 20; k++) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: X, y: Y - k * d }] }); await sleep(16); } await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(900); };
  const n = (await ev("document.querySelectorAll('.tabs button').length")) || 1;
  for (const r of [1, 2]) for (let i = 0; i < n; i++) {
    if (n > 1) { await ev(`document.querySelectorAll('.tabs button')[${i}].click()`); await sleep(700); }
    const sel = await ev(`${cur}.classList.contains('at')?'.store .sc':'.home .sc'`), top = () => ev(`Math.round(${cur}.querySelector('${sel}').scrollTop)`);
    const a = await top(); await drag(Math.round(H * 0.72), 12); const b = await top(); await drag(Math.round(H * 0.5), -14); const c = await top();
    console.log(`جولة ${r} لسان ${i + 1} ${sel}: ${a} ⇐ ${b} ⇐ ${c}`);
  }
  ws.close();
} finally { edge.kill(); }
process.exit(0);
