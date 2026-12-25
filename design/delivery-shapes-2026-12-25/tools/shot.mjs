// node shot.mjs <page.html> <out.png> <w> <h> [dsf] [--js=تعبير يُنفَّذ قبل اللقطة] [--mobile]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const a = process.argv.slice(2).filter((x) => !x.startsWith("--"));
const js = (process.argv.find((x) => x.startsWith("--js=")) || "").slice(5);
const [pg, out, w = 1200, h = 900, dsf = 1] = a;
const PORT = 9600 + Math.floor(Math.random() * 300);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(here, "prof" + PORT)}`, "--no-first-run", "--hide-scrollbars", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok;
for (let i = 0; i < 60 && !ok; i++) { await sleep(400); try { ok = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === "Runtime.exceptionThrown") console.log("EXC", d.params.exceptionDetails.exception?.description); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +dsf, mobile: false });
  await send("Page.navigate", { url: "file:///" + path.join(here, pg).replaceAll("\\", "/") });
  await sleep(3200);
  if (js) { const r = await send("Runtime.evaluate", { expression: js, returnByValue: true, awaitPromise: true }); console.log(JSON.stringify(r.result?.result?.value ?? r.result)); await sleep(1500); }
  // فاحص: نصٌّ يفيض عن صندوقه، أو زرٌّ انكسر نصُّه سطرَين
  const chk = await send("Runtime.evaluate", { returnByValue: true, expression: `(function(){var o=[];document.querySelectorAll('.v *').forEach(function(e){if(e.children.length&&!['BUTTON'].includes(e.tagName))return;var t=(e.textContent||'').trim();if(!t)return;var v=e.closest('.v').getBoundingClientRect(),r=e.getBoundingClientRect();if(e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&getComputedStyle(e).display!=='inline')o.push('فيض:'+t.slice(0,30));if(e.tagName==='BUTTON'){var g=document.createRange();g.selectNodeContents(e);var ys=new Set([].map.call(g.getClientRects(),function(c){return Math.round(c.top/14)}));if(!e.querySelector('img')&&r.height<30)o.push('زرّ صغير:'+t.slice(0,20));}if(!e.closest('.street,.signs,.rail,[data-bleed]')&&r.width&&(r.left<v.left-2||r.right>v.right+2)&&r.right>v.left&&r.left<v.right)o.push('خارج الحافّة:'+t.slice(0,30));if(/[()\\[\\]]/.test(t))o.push('قوس:'+t.slice(0,30));});return Array.from(new Set(o)).join(' | ')})()` });
  console.log("CHECK", chk.result?.result?.value || "نظيف");
  const s = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.resolve(here, out), Buffer.from(s.result.data, "base64")); console.log("saved", out);
  ws.close();
} finally { edge.kill(); }
process.exit(0);
