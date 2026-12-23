// يقصّ ورقةَ الأيقونات المجسّمة (٣×٣ على أبيض) إلى تسع صورٍ شفّافة — المعالجةُ على canvas داخل Edge بلا واجهة (لا مكتباتِ صور هنا).
// الاستعمال: node slice.mjs <sheet.png> <out-dir>
import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const [sheet, outDir] = process.argv.slice(2);
const root = path.dirname(fileURLToPath(import.meta.url));
const NAMES = ["wallet", "shield", "earnings", "vehicle", "support", "invite", "gift", "packages", "intercity"];
const PAGE = `<!doctype html><meta charset="utf-8"><title>loading</title><canvas id="c"></canvas><script>
const NAMES=${JSON.stringify(NAMES)};
const img=new Image();img.onload=()=>{
  const W=img.width,H=img.height,c=document.getElementById('c');c.width=W;c.height=H;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);
  const d=x.getImageData(0,0,W,H),p=d.data;
  // خلفيّة = ما يتّصل بالحافّة عبر بكسلاتٍ محايدةٍ فاتحة (أبيضُ أو ظلٌّ رماديّ). الكريميُّ دافئٌ فيوقف الانتشار.
  const bg=new Uint8Array(W*H),st=[];
  const ok=(i)=>{const r=p[i*4],g=p[i*4+1],b=p[i*4+2];const mn=Math.min(r,g,b),mx=Math.max(r,g,b);return mn>222&&mx-mn<9;};
  for(let i=0;i<W;i++){st.push(i,(H-1)*W+i);}for(let j=0;j<H;j++){st.push(j*W,j*W+W-1);}
  while(st.length){const i=st.pop();if(bg[i]||!ok(i))continue;bg[i]=1;const X=i%W,Y=(i-X)/W;if(X>0)st.push(i-1);if(X<W-1)st.push(i+1);if(Y>0)st.push(i-W);if(Y<H-1)st.push(i+W);}
  for(let i=0;i<W*H;i++){if(!bg[i])continue;const v=Math.min(p[i*4],p[i*4+1],p[i*4+2]);const a=Math.max(0,250-v)*1.6;p[i*4]=10;p[i*4+1]=12;p[i*4+2]=16;p[i*4+3]=Math.min(90,a);}
  // حافّةٌ ناعمة: بكسلُ الأيقونة الملاصقُ للخلفيّة يأخذ شفافيّةً جزئيّةً إن كان فاتحاً جدّاً.
  for(let Y=1;Y<H-1;Y++)for(let X=1;X<W-1;X++){const i=Y*W+X;if(bg[i])continue;if(bg[i-1]||bg[i+1]||bg[i-W]||bg[i+W]){const v=Math.min(p[i*4],p[i*4+1],p[i*4+2]);if(v>200)p[i*4+3]=Math.round(255*(1-(v-200)/80));}}
  x.putImageData(d,0,0);
  const out={},cw=W/3,ch=H/3;
  for(let n=0;n<9;n++){
    const cx=(n%3)*cw,cy=Math.floor(n/3)*ch;let x0=1e9,y0=1e9,x1=-1,y1=-1;
    for(let Y=Math.floor(cy);Y<cy+ch;Y++)for(let X=Math.floor(cx);X<cx+cw;X++){const i=Y*W+X;if(!bg[i]){if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;}}
    const bw=x1-x0+1,bh=y1-y0+1,S=Math.max(bw,bh)+16,t=document.createElement('canvas');t.width=t.height=224;
    const k=224/S;t.getContext('2d').drawImage(c,x0,y0,bw,bh,(S-bw)/2*k,(S-bh)/2*k,bw*k,bh*k);
    out[NAMES[n]]=t.toDataURL('image/webp',0.92);
  }
  window.OUT=out;document.title='READY';
};img.src='/sheet.png';
</script>`;
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/sheet.png")) { res.writeHead(200, { "content-type": "image/png" }); res.end(readFileSync(sheet)); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE);
}).listen(9389, "127.0.0.1");
const PORT = 9379;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(root, "prof")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; wait.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.navigate", { url: "http://127.0.0.1:9389/" });
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) { await sleep(500); const r = await send("Runtime.evaluate", { expression: "document.title" }); ready = r.result?.result?.value === "READY"; }
  const r = await send("Runtime.evaluate", { expression: "JSON.stringify(window.OUT)", returnByValue: true });
  const out = JSON.parse(r.result.result.value);
  for (const [name, url] of Object.entries(out)) { const buf = Buffer.from(url.split(",")[1], "base64"); writeFileSync(path.join(outDir, `ico-${name}.webp`), buf); console.log(name, buf.length); }
  ws.close();
} catch (e) { console.log("ERR", String(e)); }
edge.kill(); server.close(); process.exit(0);
