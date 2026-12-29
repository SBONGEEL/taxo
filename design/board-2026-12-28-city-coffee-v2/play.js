/* تشغيلُ «لا تسكبها» المطوّرة: الحفظُ على الهاتف وحدَه، والصوتُ والاهتزازُ بمفتاحيهما، وعرضٌ حيٌّ قبل البدء */
const TOP=new Image();TOP.src='car-top.webp';
const DAY=Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
const game2=(()=>{const ph=$('#gm2 .phone'),cv=$('canvas',ph),c=cv.getContext('2d'),S=2,KEY='taxo.coffee2';let last=0,on=false,buzz=true,vis=true;
 const load=()=>{try{return{best:0,streak:0,goal:0,plays:0,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{return{best:0,streak:0,goal:0,plays:0}}},save=s=>{try{localStorage.setItem(KEY,JSON.stringify(s))}catch{}};
 const g=new Coffee2(load(),DAY),A={g,run:false,demo:true};
 const dark=()=>st.th==='d',paint=()=>{c.setTransform(S,0,0,S,0,0);paintGame(g,c,dark(),S)};A.paint=paint;
 const ic={s:v=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/>${v?'<path d="M16.5 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/>':'<path d="M17 9.500l5 5M22 9.500l-5 5"/>'}</svg>`,b:v=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="4" width="8" height="16" rx="2"/>${v?'<path d="M4.500 9v6M19.500 9v6M2 10.500v3M22 10.500v3"/>':'<path d="M3 3l18 18"/>'}</svg>`};
 const icons=()=>{$('.so',ph).innerHTML=ic.s(on);$('.bz',ph).innerHTML=ic.b(buzz)};icons();$('.so',ph).onclick=()=>{on=!on;icons();if(on)tone(660,.3,'bell')};$('.bz',ph).onclick=()=>{buzz=!buzz;icons();if(buzz)navigator.vibrate?.(14)};
 const chord=(a,d=.4,k='bell',gap=60)=>a.forEach((f,i)=>setTimeout(()=>tone(f,d,k),i*gap));
 const SFX={spill:()=>tone(150+Math.random()*60,.07,'tick',.7),hump:()=>tone(110,.16),cat:()=>{tone(880,.12);setTimeout(()=>tone(660,.16),90)},car:()=>{tone(392,.14,'bell');setTimeout(()=>tone(392,.14,'bell'),150)},sugar:()=>chord([1046,1318],.14,'bell',50),win:()=>chord([523,659],.3),perfect:()=>chord([523,659,784],.4),hood:()=>chord([392,523,659,784],.5,'bell',80),goal:()=>chord([523,659,784,1046],.6,'bell',90),dig:()=>{tone(130,.2);setTimeout(()=>tone(120,.2),120)},block:()=>tone(180,.07),end:()=>chord([392,330,262],.6,'pad',150)};
 const VIB={spill:6,hump:18,cat:[14,40,14],car:[22,40,22],sugar:8,win:12,perfect:[10,30,16],goal:[12,40,12,40,24],end:[40,60,60],dig:20,block:8};let vt=0;
 const react=ev=>{for(const e of new Set(ev)){if(e==='spill'&&Math.random()>.3)continue;if(on)SFX[e]?.();if(buzz&&VIB[e]&&performance.now()-vt>70){vt=performance.now();navigator.vibrate?.(VIB[e])}}};
 const box=h=>{$('.msg',ph)?.remove();if(h)ph.insertAdjacentHTML('beforeend',`<div class="msg">${h}</div>`)};
 const cups=b=>`<div class="cups" aria-label="الأكواب">${CUP2.map(k=>`<u class="${b>=k.at?'':'no'}" style="background:${k.c};border-color:${k.b}"></u>`).join('')}</div>`;
 const WHY={corner:'أكثر ما سُكب عند المنعطفات. ارسمها أوسع.',cold:'تأخرت فبردت. اختر طريقاً أقصر.',cat:'القطط أربكتك. انتظرها حتى تمرّ.',car:'السيارات العابرة سكبت أكثر قهوتك.',hump:'المطبّات سكبتها. دُر حولها.'};
 const end=()=>{const s=g.save,old=s.best,rec=g.score>old,goal=g.met&&s.goal!==DAY;s.plays++;if(rec)s.best=g.score;if(goal){s.streak=s.goal===DAY-1?s.streak+1:1;s.goal=DAY}save(s);if(rec&&old){g.rain(90);if(on)SFX.goal()}
  const w=Object.entries(g.lost).sort((a,b)=>b[1]-a[1])[0]?.[0],nx=CUP2.find(k=>k.at>s.best);
  box(`<b>${rec&&old?'رقم جديد!':g.over}</b><i>${g.score}</i><span>توصيلات: ${g.done}${rec||!old?'':` · رقمك ${old}`}</span>${goal?`<span class="ok">تحقق هدف اليوم. أيام متتالية: ${s.streak}</span>`:`<span>${WHY[w]||''}</span>`}${cups(s.best)}${nx?`<span>الكوب التالي عند ${nx.at}</span>`:''}<button>مرة أخرى</button>`);$('.msg button',ph).onclick=start};
 const hello=()=>{const s=g.save,done=s.goal===DAY;box(`<b>لا تسكبها</b><span>ارسم الطريق بإصبعك من السيارة إلى الزبون</span><span class="ok">${done?`هدف اليوم تحقق. أيام متتالية: ${s.streak}`:`هدف اليوم: ${g.daily.t}`}</span>${s.best?`<span>رقمك ${s.best}</span>`:''}${cups(s.best)}<button>ابدأ</button>`);$('.msg button',ph).onclick=start};
 /* قبل البدء تقود السيّارةُ نفسَها على الطريق الناعم: المدينةُ حيّةٌ خلف الكلام */
 const demo=()=>{if(g.over){g.reset();return}if(!g.path.length&&g.way){g.learn=false;g.path=g.way.slice(1).map(q=>({...q}))}g.cup=100;g.hot=Math.max(g.hot,2);g.score=0};
 const loop=n=>{if(!vis){last=n;return}const dt=Math.min(.033,(n-last)/1000||.016);last=n;if(A.demo)demo();for(let i=0;i<2;i++)g.step(dt/2);const ev=g.ev;g.ev=[];if(!A.demo)react(ev);else g.flash=null;paint();$('.sc',ph).textContent=A.demo?g.save.best||0:g.score;if(g.over&&!A.demo&&!A.done&&g.slow>=1){A.done=true;end()}A.raf=requestAnimationFrame(loop)};
 function start(){box('');A.demo=false;A.done=false;g.reset();if(g.save.plays<1)g.learn=true;else g.learn=g.save.plays<3;const h=HOODS[0];g.banner={...h,l:1.9};last=performance.now()}A.start=start;
 const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*390/r.width,(e.clientY-r.top)*845/r.height]};
 cv.onpointerdown=e=>{e.preventDefault();if(A.demo)return;cv.setPointerCapture(e.pointerId);g.down(...pos(e))};cv.onpointermove=e=>{if(A.demo)return;for(const q of e.getCoalescedEvents?.()||[e])g.move(...pos(q))};cv.onpointerup=cv.onpointercancel=()=>g.up();
 new IntersectionObserver(e=>{const v=e[0].isIntersecting;if(v&&!vis){vis=true;last=performance.now();cancelAnimationFrame(A.raf);A.raf=requestAnimationFrame(loop)}else vis=v},{threshold:.15}).observe(ph);
 A.go=()=>{hello();last=performance.now();A.raf=requestAnimationFrame(loop)};A.stop=()=>cancelAnimationFrame(A.raf);return A})();
document.fonts.ready.then(()=>{TOP.complete?game2.go():TOP.onload=game2.go});
