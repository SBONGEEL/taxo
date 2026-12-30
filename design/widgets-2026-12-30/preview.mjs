// preview.mjs <خرج> <ملف…> — يعرض ملفّات اللوحة جنباً إلى جنب محلّيّاً ويصوّرها؛ ويطبع ما يفيض عن صندوقه
import { spawn } from "node:child_process";
import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const D = dirname(fileURLToPath(import.meta.url));
const blobs = JSON.parse(readFileSync(join(D, "blobs.json"), "utf8"));
const file = { sedan: "sedan-side", women: "women", gift: "gift", earn: "earn", sched: "sched" };
const index = JSON.parse(readFileSync(join(D, "out/project/canvas.json"), "utf8"));
const names = process.argv.slice(3);
let body = "", W = 0, H = 0;
for (const n of names) {
  let h = readFileSync(join(D, `out/project/${n}.dc.html`), "utf8").split("</helmet>")[1].split("</x-dc>")[0];
  for (const [k, u] of Object.entries(blobs)) h = h.replaceAll(u, `/img/${file[k]}.webp`);
  const b = index.boards[`${n}.dc.html`];
  body += `<div data-n="${n}" style="flex:none">${h}</div>`; W += b.w + 14; H = Math.max(H, b.h);
}
const page = `<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@500;600;700&family=Unbounded:wght@700;800&display=swap"><body style="margin:0;background:#777"><div style="display:flex;gap:14px;align-items:flex-start">${body}</div></body></html>`;
const srv = http.createServer((q, r) => {
  if (q.url === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(page); return; }
  try { r.writeHead(200, { "content-type": "image/webp" }); r.end(readFileSync(join(D, q.url.slice(1)))); } catch { r.end(); }
}).listen(5188, "127.0.0.1");
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=9388", `--user-data-dir=${D}/chr`, "--hide-scrollbars", "--no-first-run", "--disable-extensions", "about:blank"], { stdio: "ignore" });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
let list = null;
for (let i = 0; i < 60 && !list; i++) { try { list = await (await fetch("http://127.0.0.1:9388/json")).json(); } catch { await nap(400); } }
const ws = new WebSocket(list.find((x) => x.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const e = JSON.parse(m.data); if (e.id) { wait.get(e.id)?.(e.result ?? e.error); wait.delete(e.id); } };
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1.5, mobile: false });
await send("Page.navigate", { url: "http://127.0.0.1:5188/" });
await nap(2500);
const r = await send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `document.fonts.ready.then(()=>{const out=[];for(const p of document.querySelectorAll('[data-n]'))for(const s of p.querySelectorAll('section')){const b=s.getBoundingClientRect();if(s.scrollHeight>s.clientHeight+1)out.push(p.dataset.n+' «'+s.getAttribute('aria-label')+'» يفيض طولاً '+(s.scrollHeight-s.clientHeight));for(const e of s.querySelectorAll('div,span,button')){if(e.children.length||!e.textContent.trim())continue;const g=document.createRange();g.selectNodeContents(e);const c=g.getBoundingClientRect();if(c.left<b.left+6||c.right>b.right-6)out.push(p.dataset.n+' «'+s.getAttribute('aria-label')+'» يخرج: '+e.textContent.trim().slice(0,30)+' '+Math.round(c.left-b.left)+'/'+Math.round(b.right-c.right))}const T=[...s.querySelectorAll('div,span')].filter(e=>!e.children.length&&e.textContent.trim()).map(e=>{const g=document.createRange();g.selectNodeContents(e);return[e.textContent.trim(),g.getBoundingClientRect()]});for(let i=0;i<T.length;i++)for(let j=i+1;j<T.length;j++){const x=T[i][1],y=T[j][1];if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>3&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>9)out.push(p.dataset.n+' تداخل: '+T[i][0].slice(0,22)+' × '+T[j][0].slice(0,22))}}return out.join('\\n')||'لا فيضَ ولا تداخل'})` });
console.log(r.result?.value ?? JSON.stringify(r));
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(process.argv[2], Buffer.from(shot.data, "base64"));
chrome.kill(); srv.close(); process.exit(0);
