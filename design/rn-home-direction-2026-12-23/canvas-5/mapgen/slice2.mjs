// يقصّ ورقةَ الأيقونات المجسّمة (٣×٣ على أبيض) إلى تسع صورٍ شفّافة — بلا جارٍ على الحافّة:
// كلُّ قطعةٍ متّصلةٍ تُنسب إلى الخانة التي فيها مركزُها، ويُرسم لكلِّ أيقونةٍ بكسلاتُها وحدَها (وظلُّها القريب)، لا مستطيلُ الخانة كلُّه.
// الاستعمال: node slice2.mjs <sheet.png> <out-dir>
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
  const d=x.getImageData(0,0,W,H),p=d.data,N=W*H;
  const bg=new Uint8Array(N),st=[];
  const ok=(i)=>{const r=p[i*4],g=p[i*4+1],b=p[i*4+2];const mn=Math.min(r,g,b),mx=Math.max(r,g,b);return mn>222&&mx-mn<9;};
  for(let i=0;i<W;i++){st.push(i,(H-1)*W+i);}for(let j=0;j<H;j++){st.push(j*W,j*W+W-1);}
  while(st.length){const i=st.pop();if(bg[i]||!ok(i))continue;bg[i]=1;const X=i%W,Y=(i-X)/W;if(X>0)st.push(i-1);if(X<W-1)st.push(i+1);if(Y>0)st.push(i-W);if(Y<H-1)st.push(i+W);}
  // القطعُ المتّصلة من بكسلات الأيقونات، وكلُّ قطعةٍ لخانة مركزها
  const lab=new Int32Array(N).fill(-1),cw=W/3,ch=H/3;let comps=[];
  for(let s=0;s<N;s++){if(bg[s]||lab[s]>=0)continue;const id=comps.length;let q=[s],sx=0,sy=0,n=0;lab[s]=id;
    while(q.length){const i=q.pop();const X=i%W,Y=(i-X)/W;sx+=X;sy+=Y;n++;
      for(const j of [i-1,i+1,i-W,i+W]){if(j<0||j>=N)continue;if(Math.abs((j%W)-X)>1)continue;if(!bg[j]&&lab[j]<0){lab[j]=id;q.push(j);}}}
    comps.push({n,cell:Math.min(2,Math.floor(sx/n/cw))+3*Math.min(2,Math.floor(sy/n/ch))});}
  // صاحبُ كلِّ بكسل: أيقونتُه، والخلفيّةُ (الظلّ) تأخذ صاحبَ أقرب بكسل أيقونةٍ حتى 26 بكسلاً
  const own=new Int8Array(N).fill(-1);let fr=[];
  for(let i=0;i<N;i++){if(lab[i]>=0){own[i]=comps[lab[i]].cell;fr.push(i);}}
  for(let step=0;step<26&&fr.length;step++){const nx=[];for(const i of fr){const X=i%W;for(const j of [i-1,i+1,i-W,i+W]){if(j<0||j>=N)continue;if(Math.abs((j%W)-X)>1)continue;if(own[j]<0){own[j]=own[i];nx.push(j);}}}fr=nx;}
  const out={},report={};
  for(let n=0;n<9;n++){
    let x0=1e9,y0=1e9,x1=-1,y1=-1,cnt=0;
    for(let i=0;i<N;i++){if(lab[i]>=0&&comps[lab[i]].cell===n){const X=i%W,Y=(i-X)/W;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;cnt++;}}
    x0=Math.max(0,x0-10);y0=Math.max(0,y0-10);x1=Math.min(W-1,x1+10);y1=Math.min(H-1,y1+14);
    const bw=x1-x0+1,bh=y1-y0+1,o=new ImageData(bw,bh),q=o.data;
    for(let Y=0;Y<bh;Y++)for(let X=0;X<bw;X++){const i=(Y+y0)*W+(X+x0),k=(Y*bw+X)*4;if(own[i]!==n)continue;
      if(!bg[i]){q[k]=p[i*4];q[k+1]=p[i*4+1];q[k+2]=p[i*4+2];let a=255;
        if(bg[i-1]||bg[i+1]||bg[i-W]||bg[i+W]){const v=Math.min(p[i*4],p[i*4+1],p[i*4+2]);if(v>200)a=Math.round(255*(1-(v-200)/80));}q[k+3]=a;}
      else{const v=Math.min(p[i*4],p[i*4+1],p[i*4+2]);q[k]=10;q[k+1]=12;q[k+2]=16;q[k+3]=Math.min(90,Math.max(0,250-v)*1.6);}}
    const t0=document.createElement('canvas');t0.width=bw;t0.height=bh;t0.getContext('2d').putImageData(o,0,0);
    const S=Math.max(bw,bh)+8,t=document.createElement('canvas');t.width=t.height=256;const k2=256/S;
    const g=t.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(t0,0,0,bw,bh,(S-bw)/2*k2,(S-bh)/2*k2,bw*k2,bh*k2);
    out[NAMES[n]]=t.toDataURL('image/webp',0.93);report[NAMES[n]]=[x0,y0,x1,y1,cnt];
  }
  window.OUT=out;window.REP=report;document.title='READY';
};img.src='/sheet.png';
</script>`;
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/sheet.png")) { res.writeHead(200, { "content-type": "image/png" }); res.end(readFileSync(sheet)); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE);
}).listen(9389, "127.0.0.1");
const PORT = 9379;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(root, "prof-slice")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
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
  for (let i = 0; i < 90 && !ready; i++) { await sleep(500); const r = await send("Runtime.evaluate", { expression: "document.title" }); ready = r.result?.result?.value === "READY"; }
  const r = await send("Runtime.evaluate", { expression: "JSON.stringify({o:window.OUT,r:window.REP})", returnByValue: true });
  const { o, r: rep } = JSON.parse(r.result.result.value);
  for (const [name, url] of Object.entries(o)) { const buf = Buffer.from(url.split(",")[1], "base64"); writeFileSync(path.join(outDir, `ico-${name}.webp`), buf); console.log(name, buf.length, JSON.stringify(rep[name])); }
  ws.close();
} catch (e) { console.log("ERR", String(e)); }
edge.kill(); server.close(); process.exit(0);
