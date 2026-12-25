// يصوّر الشاشاتِ كلَّها ويصفّها في ورقةٍ واحدة، ويفحص كلَّ شاشة.  node tools/sheet.mjs <مجلّد الإخراج> <light|dark> <out.png> [w] [h] [id,id…] [X|W]
import { spawn } from "node:child_process";
import { writeFileSync, readdirSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const [dir, theme, out, w = "390", h = "844", ids = "", pre = "X"] = process.argv.slice(2);
const files = (ids ? ids.split(",") : readdirSync(dir).filter((f) => f.startsWith(pre + "-") && f.endsWith(theme + ".html")).map((f) => f.slice(2, -6 - theme.length))).map((i) => `${pre}-${i}-${theme}.html`);
const PORT = 9600 + Math.floor(Math.random() * 300), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "xsh"))}`, "--no-first-run", "--hide-scrollbars", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
for (let i = 0; i < 60; i++) { await sleep(400); try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch {} }
// فاحصٌ لا يعتمد على العين: نصٌّ مقصوصٌ أو خارج الشاشة، وزرٌّ أصغرُ من أن يُلمس، وقوسٌ أو رقمٌ هنديّ
const CHECK = `(function(){var o=[],v=document.querySelector('.v'),V=v.getBoundingClientRect(),R=v.classList.contains('asking')?v.querySelector('.askb'):v.classList.contains('inp')?v.querySelector('.px'):v.querySelector('.home');R.querySelectorAll('*').forEach(function(e){var r=e.getBoundingClientRect(),t=(e.textContent||'').trim();if(e.tagName==='BUTTON'&&r.width&&(r.height<40||r.width<40)&&!e.closest('.tb'))o.push('صغير '+Math.round(r.width)+'x'+Math.round(r.height)+':'+(t||e.getAttribute('aria-label')).slice(0,18));if(e.children.length||!t)return;var c=getComputedStyle(e);if(e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&c.display!=='inline')o.push('فيض:'+t.slice(0,26));if(r.width&&(r.left<V.left-1||r.right>V.right+1)&&!e.closest('.sr,.tb,.mp'))o.push('خارج:'+t.slice(0,26));if(/[()\\[\\]\\u0660-\\u0669]/.test(t))o.push('رمز:'+t.slice(0,26));});return Array.from(new Set(o)).join(' | ')})()`;
try {
  const open = async () => { const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json(); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const wt = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wt.has(d.id)) { wt.get(d.id)(d); wt.delete(d.id); } if (d.method === "Runtime.exceptionThrown") console.log("EXC", d.params.exceptionDetails.exception?.description?.slice(0, 300)); }; return (method, params = {}) => new Promise((r) => { const i = ++id; wt.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }); };
  const send = await open(); await send("Page.enable"); await send("Runtime.enable"); const shots = [];
  for (const f of files) {
    await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 1.5, mobile: false });
    await send("Page.navigate", { url: "file:///" + path.join(dir, f).replaceAll("\\", "/") }); await sleep(2100);
    const c = await send("Runtime.evaluate", { expression: CHECK, returnByValue: true }); console.log(f.slice(2, -5), "→", c.result?.result?.value || "نظيف", c.result?.exceptionDetails ? "EXC" : "");
    const s = path.join(dir, "shots", f.replace(".html", `-${w}.jpg`)); mkdirSync(path.dirname(s), { recursive: true });
    writeFileSync(s, Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 88 })).result.data, "base64")); shots.push("file:///" + s.replaceAll("\\", "/"));
  }
  const cols = Math.min(+w > 800 ? 2 : 6, shots.length), iw = Math.min(+w, Math.floor(1900 / cols) - 16), ih = Math.round((iw * h) / w), html = `<body style="margin:0;background:#8b919c;display:grid;grid-template-columns:repeat(${cols},${iw}px);gap:14px;padding:14px;width:max-content">${shots.map((s) => `<img src="${s}" style="width:${iw}px;border-radius:24px;display:block">`).join("")}</body>`;
  const p = path.join(dir, "_sheet.html"); writeFileSync(p, html); const W = cols * (iw + 14) + 14, H = Math.ceil(shots.length / cols) * (ih + 14) + 14;
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await send("Page.navigate", { url: "file:///" + p.replaceAll("\\", "/") }); await sleep(1500);
  writeFileSync(out, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); console.log("saved", out, shots.length);
} finally { edge.kill(); }
process.exit(0);
