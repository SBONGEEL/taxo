// يقيس عناصرَ شاشةٍ واحدة: الموضعُ والمقاسُ وما يقصّها.  node tools/probe.mjs <ملفّ html> <w> <h> <محدِّد،محدِّد…>
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const [file, w, h, sels] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), PORT = 9100 + Math.floor(Math.random() * 180);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "xpr"))}`, "--no-first-run", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 60; i++) { await sleep(400); try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch {} }
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wt = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wt.has(d.id)) { wt.get(d.id)(d); wt.delete(d.id); } }; const send = (method, params = {}) => new Promise((r) => { const i = ++id; wt.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 1, mobile: false }); await send("Page.navigate", { url: "file:///" + path.resolve(file).replaceAll("\\", "/") }); await sleep(2500);
  const r = await send("Runtime.evaluate", { returnByValue: true, expression: `${JSON.stringify(sels.split(","))}.map(function(s){return [].slice.call(document.querySelectorAll(s),0,4).map(function(e){var r=e.getBoundingClientRect(),c=getComputedStyle(e);return s+' ['+e.className+'] x'+Math.round(r.left)+' y'+Math.round(r.top)+' '+Math.round(r.width)+'×'+Math.round(r.height)+' pos:'+c.position+' ov:'+c.overflow+' disp:'+c.display+' flex:'+c.flex+' m:'+c.margin+' clip:'+c.clipPath+' ai:'+c.alignItems+' jc:'+c.justifyContent}).join('\\n')}).join('\\n')` });
  console.log(r.result.result.value);
} finally { edge.kill(); }
process.exit(0);
