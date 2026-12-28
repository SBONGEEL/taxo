/* مسرحُ الافتتاحيّة: يقيس الحروفَ من الخطّ، يبني عناصرَ المشهد، ويرسم أيَّ لحظةٍ منه. والنسخةُ الأولى تعمل عليه كما كانت. */
const $=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
const st={app:'r',th:'l',sp:1,snd:false},calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const HEAD=()=>st.app==='r'?{x:334.5,y:58.6,w:79,b:201}:{x:333,y:61.6,w:82,b:206};
const CAR=()=>st.app==='r'?{x:-111.6,y:-281.5,w:129,road:160.5}:{x:-111.6,y:-270.5,w:129,road:169};
const bg=()=>`${st.app==='r'?'rider':'captain'}-${st.th}.webp`;
const clampT=v=>Math.max(0,Math.min(1,v));
/** مقاييسُ العلامة على حجمٍ معيّن — من الخطّ نفسِه */
function geo(F){const u=.055*F,LH=F*1.5,p=document.createElement('div');p.style.cssText=`position:absolute;visibility:hidden;direction:ltr;letter-spacing:.5px;font:700 ${F}px/${LH}px Unbounded;white-space:nowrap`;p.textContent='TA';document.body.append(p);
 const n=p.firstChild,R=(a,b)=>{const r=document.createRange();r.setStart(n,a);r.setEnd(n,b);return r.getBoundingClientRect()},t=R(0,1),a=R(1,2),L=t.left,taW=a.right-L,xw=1.1*F;p.textContent='O';const o=p.getBoundingClientRect();p.remove();
 const Q=8,cv=document.createElement('canvas'),c=cv.getContext('2d',{willReadFrequently:true});cv.width=F*2*Q;cv.height=F*2*Q;c.font=`700 ${F*Q}px Unbounded`;
 const ink=ch=>{const m=c.measureText(ch),w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;c.clearRect(0,0,cv.width,cv.height);c.fillText(ch,m.actualBoundingBoxLeft+Q,m.actualBoundingBoxAscent+Q);const d=c.getImageData(0,0,cv.width,cv.height).data;
  /* أوّلُ شوطٍ ممتلئٍ في صفّ: [بدايتُه، نهايتُه] */
  const row=y=>{const Y=Math.round(y*h)+Q;let s=-1;for(let x=0;x<cv.width;x++){const on=d[(Y*cv.width+x)*4+3]>128;if(on&&s<0)s=x;if(!on&&s>=0)return[(s-Q)/Q,(x-Q)/Q]}return[0,0]},col=x=>{const X=Math.round(x*w)+Q;let s=-1;for(let y=0;y<cv.height;y++){const on=d[(y*cv.width+X)*4+3]>128;if(on&&s<0)s=y;if(!on&&s>=0)return[(s-Q)/Q,(y-Q)/Q]}return[0,0]};
  return{w:w/Q,h:h/Q,off:(m.actualBoundingBoxRight-m.actualBoundingBoxLeft)/2/Q-m.width/2/Q,cy:(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2/Q-(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2/Q,row,col}};
 const W=taW+2+xw+o.width,h=W/2,T=ink('T'),Tx=t.width/2-h+T.off,tb=T.col(.04),ts=T.row(.9);const Tk={w:T.w,h:T.h,s:(tb[1]-tb[0]+ts[1]-ts[0])/2,x:Tx,y:T.cy};
 const A=ink('A'),lo=A.row(.96),hi=A.row(.55),dxl=((hi[0]+hi[1])-(lo[0]+lo[1]))/2,dy=A.h*.41,an=Math.atan2(dxl,dy),Ax=(a.left-L)+a.width/2-h+A.off,Ak={w:A.w,h:A.h,s:(lo[1]-lo[0])*Math.cos(an),l:A.h/Math.cos(an)*.94,a:an*180/Math.PI,dx:A.w/2-((lo[0]+lo[1])/2+dxl/dy*A.h*.46),bw:A.w*.5,tw:(r=>r[1]-r[0])(A.row(.05)),x:Ax,y:A.cy};
 const O=ink('O'),Ox=taW+2+xw+o.width/2-h+O.off,ob=O.row(.5);
 const e=[-h-13,(a.left-L)-h+1,taW-h+3,taW+1+xw-h+1,h+13];
 return{F,LH,u,W,dark:st.th==='d',T:{x:t.width/2-h},A:{x:(a.left-L)+a.width/2-h},X:{x:taW+1+xw/2-h,y:0},Tk,Ak:{...Ak,x:Ax},O:{x:Ox,y:O.cy,w:O.w,h:O.h,r:O.h/2,b:ob[1]-ob[0]},
  cell:[0,1,2,3].map(i=>e[i+1]-e[i]),cellX:[0,1,2,3].map(i=>(e[i]+e[i+1])/2),cellH:F*1.75,ink:st.th==='d'?'#FFF3EA':INK,top:'car-top.webp',side:'sedan-side.webp',car:CAR()}}
/** الحروفُ التي يحملها المشهدُ تُوضع بمركز صندوقها كما يرسمها المتصفّح */
function build(ph,make,F){const g=geo(F),s=$('.stage',ph),sc=make(g);
 s.innerHTML=`<div class="real" style="background-image:url(${bg()})"></div><div class="pan"></div>${sc.dark0?'<div class="lay ink0" style="background:#14161A"></div>':''}${sc.city?'<div class="sky"><div class="mid zb"></div></div>':''}${sc.cam?'<div class="mid zg"></div><div class="mid zp"></div>':''}<div class="mid zm"></div>${sc.city?'<div class="mid zf"></div><div class="mid zc"></div>':''}`;
 const box={b:$('.zb',s),m:$('.zm',s),f:$('.zf',s),c:$('.zc',s),g:$('.zg',s),p:$('.zp',s),m0:$('.pan',s)},els=[];
 for(const e of sc.els){if(e.ground)continue;for(const q of e.oc?[e,{...e,c:'#FF8A4C',oc:0,o:[[1480,1],[1640,0]]}]:[e]){let d;const into=box[q.z||'m'];
  if(q.t){d=document.createElement('div');d.className='lt';d.textContent=q.t;d.style.cssText=`font-size:${g.F}px;line-height:${g.LH}px;height:${g.LH}px;margin-top:${-g.LH/2}px;color:${q.tc||g.ink}`;into.append(d);d.style.marginLeft=-d.offsetWidth/2+'px'}
  else{d=document.createElement(q.img?'img':'div');if(q.img){d.src=q.img;d.alt=''}const pos=`width:${q.w}px;height:${q.h}px;margin:${-q.h/2}px 0 0 ${-q.w/2}px;`;
   d.style.cssText=pos+(q.sheen?`background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,246,236,${g.dark?.2:.42}) 50%,rgba(255,255,255,0));border-radius:0`:q.ring?`border:${q.b}px solid ${q.c};border-radius:${q.r}px`:q.q?`background:${q.c};border-radius:${q.r}px 0 0 0`:q.glow?`background:radial-gradient(circle,${g.dark?'rgba(255,170,96,.5),rgba(255,120,50,.16) 42%,rgba(255,120,50,0) 68%':'rgba(255,240,214,.75),rgba(255,206,150,.28) 42%,rgba(255,200,140,0) 68%'})`:q.cone?`background:linear-gradient(90deg,rgba(255,240,214,0),rgba(255,240,214,.62));clip-path:polygon(0 0,100% 40%,100% 60%,0 100%)`:q.beam?`background:${q.c};border-radius:${q.r}px`:q.img?'':`background:${q.c};border-radius:${q.r}px`);if(q.z==='m0')d.style.cssText=`position:absolute;left:0;top:44px;width:${q.w}px;height:${q.h}px;max-width:none`;into.append(d)}
  els.push([d,q])}}
 return{g,sc,els,box,pan:$('.pan',s),ink:$('.ink0',s)}}
function frame(b,t){for(const[d,e]of b.els){const v=(k,z)=>e[k]===undefined?z:val(e[k],t),s=v('s',1),o=v('o',1);d.style.opacity=o;if(e.z==='m0')continue;if(o>0)d.style.transform=e.ox!==undefined?`translate(${e.ox}px,${e.oy}px) scale(${s}) translate(${-e.ox}px,${-e.oy}px)`:`translate(${v('x',0)}px,${v('y',0)}px) rotate(${v('rot',0)}deg) scale(${s*v('sx',1)},${s*v('sy',1)})`}
 if(b.ink)b.ink.style.opacity=t<1885?1:0;const H=HEAD(),L=b.sc.land,end=b.sc.dur-(b.sc.city?90:80),q=EASE.io(clampT((t-L)/(end-L))),k=1+(H.w/b.g.W-1)*q,f=1-clampT((t-(b.sc.dur-90))/90);
 b.box.m.style.transform=`translate(${(H.x-195)*q}px,${(H.y-422.5)*q}px) scale(${k})`;b.pan.style.transform=`translateY(${-(845-H.b)*q}px)`;b.pan.style.borderRadius=`0 0 ${b.sc.cam?34*clampT(q*7):34}px ${b.sc.cam?34*clampT(q*7):34}px`;b.pan.style.opacity=f;b.box.m.style.opacity=f;
 /* الكاميرا: تقترب من الفسيفساء مائلةً ثمّ تستقيم، ودفعةٌ صغيرةٌ مع كلِّ نقرة */
 if(b.sc.cam){const k=1-EASE.out(clampT(t/1300)),B=[250,500,750,1000,1250];let p=0;for(const q of B)if(t>=q&&t<q+230)p=Math.sin((t-q)/230*Math.PI)*.016;b.box.g.style.transform=`scale(${1+.21*k+p}) rotate(${-4*k}deg)`;b.box.g.style.opacity=f;b.box.p.style.opacity=f}
 if(b.sc.city){for(const z of[b.box.b.parentNode,b.box.f]){z.style.transform=`translateY(${b.sc.lift*q}px)`;z.style.opacity=f}b.box.c.style.opacity=f}}
/* ——— الصوت: نقراتٌ خشبيّةٌ ناعمةٌ مع قيام الأبنية، وسادةٌ دافئة، وأجراسٌ ثلاثةٌ عند الاسم — مولَّدةٌ كلُّها هنا */
let AC=null;const tone=(f,d=.12,kind='tick',vol=1)=>{try{AC=AC||new AudioContext();if(AC.state==='suspended')AC.resume();const n=AC.currentTime,o=AC.createOscillator(),a=AC.createGain(),lp=AC.createBiquadFilter();lp.type='lowpass';
 if(kind==='pad'){o.type='triangle';lp.frequency.setValueAtTime(300,n);lp.frequency.linearRampToValueAtTime(1100,n+d*1.4);a.gain.setValueAtTime(.0001,n);a.gain.linearRampToValueAtTime(.09*vol,n+.18);a.gain.exponentialRampToValueAtTime(.0008,n+d*2.6);o.frequency.value=f;o.start(n);o.stop(n+d*2.7)}
 else if(kind==='bell'){o.type='sine';lp.frequency.value=5200;a.gain.setValueAtTime(.0001,n);a.gain.linearRampToValueAtTime(.085*vol,n+.012);a.gain.exponentialRampToValueAtTime(.0006,n+d*2.2);o.frequency.value=f;o.start(n);o.stop(n+d*2.3)}
 else{o.type='sine';lp.frequency.value=2400;o.frequency.setValueAtTime(f*1.9,n);o.frequency.exponentialRampToValueAtTime(f,n+.022);a.gain.setValueAtTime(.075*vol,n);a.gain.exponentialRampToValueAtTime(.0008,n+d);o.start(n);o.stop(n+d+.02)}
 o.connect(lp).connect(a).connect(AC.destination)}catch{}};
function play(ph){cancelAnimationFrame(ph.r);const b=build(ph,ph.make,ph.F);if(calm){frame(b,b.sc.dur);return}let t0=0,n=0;frame(b,0);const run=x=>{t0=t0||x;const t=(x-t0)*st.sp;if(st.snd&&ph.vis)while(n<b.sc.beats.length&&b.sc.beats[n][0]<=t){const q=b.sc.beats[n++];tone(q[1],q[3]?q[2]:.13,q[3]||'tick')}frame(b,Math.min(t,b.sc.dur));if(t<b.sc.dur+20)ph.r=requestAnimationFrame(run)};ph.r=requestAnimationFrame(run)}
