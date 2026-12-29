/* «لا تسكبها» — النسخةُ المطوّرة (الأمرُ السادس عشر). القواعدُ الثابتة: إصبعٌ واحد، بلا إنترنت، لا نقاطَ حسابٍ ولا جوائز.
   **ولا وضعَ مستحيل**: كلُّ توصيلةٍ تُبنى ثمّ يُحسب لها طريقٌ ناعمٌ ويُقاد عليه حسابيّاً قبل أن تُعرض؛ فإن سكبت القيادةُ الناعمةُ قهوةً فُتح الحيُّ أكثر.
   المنطقُ (`step`) لا يعرف الرسم (`draw`)، فيُقاس بلا شاشة. الوحدةُ 390×845. */
const TAU2=Math.PI*2,H2=Math.hypot,cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const PLAY={x0:18,x1:372,y0:172,y1:800},COLS=3,ROWS=5,CW=(PLAY.x1-PLAY.x0)/COLS,CH=(PLAY.y1-PLAY.y0)/ROWS;
const K=.078,LIMIT=.5,RATE=190;
/** الأحياء: ثلاثُ توصيلاتٍ لكلٍّ، ولكلٍّ وقتُه وقاعدتُه */
const HOODS=[{n:'صباح الحيّ',s:'هادئ. تعلّم المنحنى الناعم',k:'morning'},{n:'وسط البلد',s:'سيارات تعبر الشوارع',k:'traffic'},{n:'الغروب',s:'القطط خرجت تتمشّى',k:'cats'},{n:'ليل المدينة',s:'مطبّات وحفريات',k:'night'},{n:'مطر',s:'الأرض تنزلق، ارسم أنعم',k:'rain'}];
const CUP2=[{at:0,n:'ورقيّ',c:'#fff',b:'#F05A28'},{at:150,n:'برتقاليّ',c:'#F05A28',b:'#14161A'},{at:400,n:'حبريّ',c:'#14161A',b:'#F05A28'},{at:800,n:'نحاسيّ',c:'#D9905A',b:'#6B3417'},{at:1500,n:'ذهبيّ',c:'#F2C14E',b:'#8A5A12'}];
const DAILY=[{t:'5 توصيلات متتالية دون نقطة',k:'clean',n:5},{t:'اجمع 8 مكعبات سكر',k:'sugar',n:8},{t:'أوصل 10 طلبات',k:'done',n:10},{t:'ارفع المضاعف إلى ×5',k:'top',n:5},{t:'أوصل القهوة في الليل',k:'done',n:10},{t:'3 طلبات مستعجلة',k:'rush',n:3},{t:'اجمع 300 نقطة',k:'score',n:300}];
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

class Coffee2{
 /** save: {best, streak, goal(يومُ آخر هدفٍ تحقّق)} — day رقمُ اليوم */
 constructor(save,day){this.save=save;this.day=day;this.daily=DAILY[day%DAILY.length];this.reset()}
 reset(){Object.assign(this,{t:0,cup:100,score:0,done:0,combo:1,v:0,an:-Math.PI/2,x:195,y:752,vx:0,vy:0,ax:0,ay:0,sx:0,sy:0,ux:0,uy:0,wob:0,path:[],drawing:false,fx:[],drops:[],stop:0,over:null,flash:null,shake:0,learn:true,ev:[],slow:0,cheer:0,stat:{clean:0,sugar:0,done:0,top:1,rush:0,score:0},met:false,spilled:0,cold:0,lost:{}});
  /* أوّلُ حيٍّ في اليوم واحدٌ لكلِّ من يلعب: «مدينةُ اليوم» — وما بعده جديدٌ كلَّ مرّة */
  this.R=rng(this.day*7919+(this.plays?Math.random()*1e9:0));this.plays=(this.plays||0)+1;this.hood()}
 r(a,b){return a+this.R()*(b-a)}
 get mode(){return HOODS[Math.floor(this.done/3)%HOODS.length].k}
 say(t,c,l=1.5){this.flash={t,l,m:l,c}}
 speed(){return Math.min(345,124+this.done*11)}

 /* ——————————————————————————— الحيّ */
 hood(){const lv=this.done,p=lv<1?.5:Math.min(.9,.62+lv*.018);this.blocks=[];this.trees=[];this.ver=(this.ver||0)+1;this.g=null;this.dig=null;
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){const cx=PLAY.x0+(c+.5)*CW,cy=PLAY.y0+(r+.5)*CH,m=Math.max(44,58-lv*.9);if(H2(cx-this.x,cy-this.y)<88)continue;
   if(this.R()>p){this.plaza(cx,cy);continue}
   if(this.R()<.24){const R=this.r(26,Math.min(CW,CH)/2-m/2);this.blocks.push({k:'o',x:cx,y:cy,r:R,park:this.R()<.7?1:2,s:this.R()})}
   else{const w=this.r(50,CW-m),h=this.r(48,CH-m);this.blocks.push({k:'b',x:cx-w/2+this.r(-3,3),y:cy-h/2+this.r(-3,3),w,h,z:this.r(8,17),roof:Math.floor(this.R()*6),deco:Math.floor(this.R()*7),s:this.R()});if(this.R()<.6)this.trees.push({x:cx-w/2-9,y:cy+this.r(-h/3,h/3),r:this.r(6,8.5)});if(this.R()<.5)this.trees.push({x:cx+w/2+9,y:cy+this.r(-h/3,h/3),r:this.r(6,8.5)})}}
  this.trees=this.trees.filter(q=>H2(q.x-this.x,q.y-this.y)>46);this.drops=[];this.walk=Array.from({length:7},()=>{const b=this.blocks[Math.floor(this.R()*this.blocks.length)];return b?{b,p:this.R(),v:this.r(.03,.07)*(this.R()<.5?-1:1),c:Math.floor(this.R()*4)}:null}).filter(Boolean);
  this.next()}
 plaza(cx,cy){if(this.R()<.6)for(const[a,b]of[[-1,-1],[1,1]])this.trees.push({x:cx+a*this.r(14,22),y:cy+b*this.r(16,28),r:this.r(6,9),soft:1})}
 hit(x,y,m=9){if(x<PLAY.x0+m-4||x>PLAY.x1-m+4||y<PLAY.y0+m-4||y>PLAY.y1-m+4)return true;for(const b of this.blocks)if(b.k==='o'?H2(x-b.x,y-b.y)<b.r+m:x>b.x-m&&x<b.x+b.w+m&&y>b.y-m&&y<b.y+b.h+m)return true;return false}
 spot(min,clear=20,far=1e4){for(let i=0;i<500;i++){const x=this.r(PLAY.x0+22,PLAY.x1-22),y=this.r(PLAY.y0+22,PLAY.y1-22),d=H2(x-this.x,y-this.y);if(!this.hit(x,y,clear)&&d>min&&d<far&&(!this.g||H2(x-this.g.x,y-this.g.y)>64))return{x,y}}return null}

 /* ——— الطريقُ الناعم: أقصرُ طريقٍ بعرضٍ مريح، ثمّ يُصقل. يُستعمل للشرح وللضمان */
 /** بُعدُ كلِّ خليّةٍ (١٠×١٠) عن أقرب جدار — يُحسب مرّةً لكلِّ تغيّرٍ في الحيّ */
 field(){const n=this.ver+':'+this.blocks.length;if(this.fkey===n)return this.dist;this.fkey=n;const D=this.dist||(this.dist=new Float32Array(39*84));for(let y=0;y<84;y++)for(let x=0;x<39;x++){const X=x*10,Y=y*10;let d=Math.min(X-PLAY.x0+4,PLAY.x1+4-X,Y-PLAY.y0+4,PLAY.y1+4-Y);for(const b of this.blocks){const e=b.k==='o'?H2(X-b.x,Y-b.y)-b.r:Math.max(b.x-X,X-b.x-b.w,b.y-Y,Y-b.y-b.h);if(e<d)d=e}D[y*39+x]=d}return D}
 route(clear=17,from=this,to=this.g){const F=this.field();const s=10,W=39,H=84,id=(x,y)=>y*W+x,gx=Math.round(to.x/s),gy=Math.round(to.y/s),sx=Math.round(from.x/s),sy=Math.round(from.y/s),D=new Float64Array(W*H).fill(1e9),P=new Int32Array(W*H).fill(-1),Q=[[0,sx,sy]];D[id(sx,sy)]=0;
  const push=n=>{Q.push(n);let i=Q.length-1;while(i>0){const p=i-1>>1;if(Q[p][0]<=Q[i][0])break;[Q[p],Q[i]]=[Q[i],Q[p]];i=p}},pop=()=>{const a=Q[0],z=Q.pop();if(Q.length){Q[0]=z;let i=0;for(;;){let l=2*i+1,m=i;if(l<Q.length&&Q[l][0]<Q[m][0])m=l;if(l+1<Q.length&&Q[l+1][0]<Q[m][0])m=l+1;if(m===i)break;[Q[m],Q[i]]=[Q[i],Q[m]];i=m}}return a};
  while(Q.length){const[d,x,y]=pop();if(d>D[id(x,y)])continue;if(H2(x-gx,y-gy)<1.6){let k=id(x,y),o=[];while(k>=0){o.unshift({x:(k%W)*s,y:Math.floor(k/W)*s});k=P[k]}o[0]={x:from.x,y:from.y};o.push({x:to.x,y:to.y});return this.polish(o)}
   for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const X=x+a,Y=y+b;if(X<1||Y<1||X>=W||Y>=H)continue;const k=id(X,Y),f=F[k];if(f<clear)continue;const n=d+H2(a,b)+(f<clear+9?.7:0);if(n<D[k]){D[k]=n;P[k]=id(x,y);push([n,X,Y])}}}
  return null}
 polish(o,n=46){for(let i=0;i<n;i++)o=o.map((q,k)=>{if(k===0||k===o.length-1)return q;const z={x:(o[k-1].x+q.x+o[k+1].x)/3,y:(o[k-1].y+q.y+o[k+1].y)/3};return this.hit(z.x,z.y,12)?q:z});return o}
 /** قيادةٌ حسابيّةٌ على الطريق الناعم: كم تسكب؟ */
 cost(o){const v=this.speed(),dt=1/60,slip=this.mode==='rain'?1.35:1;let i=1,x=o[0].x,y=o[0].y,vx=0,vy=0,ax=0,ay=0,sx=0,sy=0,ux=0,uy=0,cup=0,sp=0;for(let n=0;n<1500&&i<o.length;n++){sp=Math.min(v,sp+250*dt);let m=sp*dt;const ox=x,oy=y;while(m>0&&i<o.length){const d=H2(o[i].x-x,o[i].y-y);if(d<=m){x=o[i].x;y=o[i].y;m-=d;i++}else{x+=(o[i].x-x)/d*m;y+=(o[i].y-y)/d*m;m=0}}
   const nx=(x-ox)/dt,ny=(y-oy)/dt;ax+=(cl((nx-vx)/dt,-4200,4200)-ax)*.3;ay+=(cl((ny-vy)/dt,-4200,4200)-ay)*.3;vx=nx;vy=ny;ux+=(-ax*K*slip-88*sx-6.4*ux)*dt;uy+=(-ay*K*slip-88*sy-6.4*uy)*dt;sx+=ux*dt;sy+=uy*dt;const s=H2(sx,sy);if(s>LIMIT)cup+=(s-LIMIT)*RATE*dt}return cup}
 /** يُفتح الحيُّ حتى يوجد طريقٌ لا تسكب القيادةُ الناعمةُ عليه إلا اليسير */
 fair(allow=5){for(let i=0;i<16;i++){const o=this.route();if(o&&this.cost(o)<=allow)return o;const solid=this.blocks.filter(b=>!b.dig);if(!solid.length)return o;
   /* الأقربُ إلى الخطّ المستقيم بين السيّارة والزبون هو الذي يضيّق الطريق */
   const dx=this.g.x-this.x,dy=this.g.y-this.y,L=H2(dx,dy)||1,off=b=>{const x=(b.k==='o'?b.x:b.x+b.w/2)-this.x,y=(b.k==='o'?b.y:b.y+b.h/2)-this.y,u=cl((x*dx+y*dy)/L/L,0,1);return H2(x-dx*u,y-dy*u)};solid.sort((a,b)=>off(a)-off(b));this.blocks.splice(this.blocks.indexOf(solid[0]),1);this.walk=this.walk.filter(w=>w.b!==solid[0]);this.ver++}return this.route(12)}

 /* ——————————————————————————— التوصيلة */
 next(){const lv=this.done,m=this.mode;this.g=null;this.rush=lv>3&&lv%4===2;
  this.g=lv===0?{x:214,y:PLAY.y0+64}:this.spot(this.rush?150:220,21,this.rush?300:1e4)||this.spot(120,18)||{x:195,y:PLAY.y0+40};
  if(lv===0)this.blocks=this.blocks.filter(b=>b.k==='o'?H2(b.x-214,b.y-this.g.y)>b.r+30:!(214>b.x-30&&214<b.x+b.w+30&&this.g.y>b.y-30&&this.g.y<b.y+b.h+30));
  this.ver++;this.way=this.fair(lv===0?0:5);let len=0;if(this.way)for(let i=1;i<this.way.length;i++)len+=H2(this.way[i].x-this.way[i-1].x,this.way[i].y-this.way[i-1].y);
  this.hot=this.hotMax=(len||400)/this.speed()*(this.rush?1.35:1.7)+Math.max(2.6,(this.rush?3.6:6.6)-lv*.16);this.clean=true;this.born=this.t;
  this.sugar=[];for(let i=0;i<(lv<1?1:2);i++){const s=this.spot(80,15);if(s)this.sugar.push(s)}
  this.cats=[];this.cars=[];this.hum=[];this.pud=[];this.digAt=0;
  const off=o=>!this.way||this.way.every(q=>H2(q.x-o.x,q.y-o.y)>26);
  if(m==='cats'||(lv>14&&this.R()<.4))for(let i=0;i<(lv>14?2:1);i++){const a=this.spot(110,18);if(!a)continue;const h=this.R()<.5;let L=0;for(let s=6;s<130;s+=6){if(this.hit(a.x+(h?s:0),a.y+(h?0:s),13))break;L=s}if(L>34)this.cats.push({x0:a.x,y0:a.y,h,L,x:a.x,y:a.y,p:this.R(),s:this.r(.55,.85),hit:0})}
  if(m==='traffic'||(lv>14&&this.R()<.35)){const row=1+Math.floor(this.R()*(ROWS-1));for(let i=0;i<(lv>14?2:1);i++){const y=PLAY.y0+((row+i*2-1)%(ROWS-1)+1)*CH,d=this.R()<.5?1:-1;for(let q=0;q<2;q++)this.cars.push({x:this.r(0,390)+q*230,y:y+(d>0?9:-9),d,v:this.r(48,70)+lv*1.2,c:Math.floor(this.R()*4),hit:0})}}
  if(m==='night'||lv>14){for(let i=0;i<2;i++){const s=this.spot(80,17);if(s&&off(s))this.hum.push({...s,a:this.R()<.5?0:Math.PI/2})}if(this.R()<.55)this.digAt=this.r(1,2)}
  if(m==='rain')for(let i=0;i<2;i++){const s=this.spot(80,16);if(s)this.pud.push({...s,r:this.r(18,27)})}}

 /* ——————————————————————————— الإصبع */
 down(x,y){if(this.over)return;const e=this.path.at(-1);if(H2(x-this.x,y-this.y)<66){this.drawing=true;this.path=[];this.ry={x,y}}else if(e&&H2(x-e.x,y-e.y)<48){this.drawing=true;this.ry={x,y}}else this.nudge=.6}
 move(x,y){if(!this.drawing)return;this.learn=false;const l=this.path.at(-1)||{x:this.x,y:this.y};this.ry={x:this.ry.x+(x-this.ry.x)*.55,y:this.ry.y+(y-this.ry.y)*.55};this.add(l,this.ry)}
 add(l,q){const d=H2(q.x-l.x,q.y-l.y),n=Math.floor(d/5);for(let i=1;i<=n;i++){const p={x:l.x+(q.x-l.x)*i/n,y:l.y+(q.y-l.y)*i/n},z=this.hit(p.x,p.y)?this.out(p):p;if(!z){this.drawing=false;this.bump={x:p.x,y:p.y,l:.45};this.ev.push('block');return}const e=this.path.at(-1);if(!e||H2(z.x-e.x,z.y-e.y)>1.5)this.path.push(z)}}
 out(p){let x=cl(p.x,PLAY.x0+6,PLAY.x1-6),y=cl(p.y,PLAY.y0+6,PLAY.y1-6);const m=9.5;for(let i=0;i<2;i++)for(const b of this.blocks){if(b.k==='o'){const d=H2(x-b.x,y-b.y)||1;if(d<b.r+m){x=b.x+(x-b.x)/d*(b.r+m);y=b.y+(y-b.y)/d*(b.r+m)}}else if(x>b.x-m&&x<b.x+b.w+m&&y>b.y-m&&y<b.y+b.h+m){const e=[x-b.x+m,b.x+b.w+m-x,y-b.y+m,b.y+b.h+m-y],k=e.indexOf(Math.min(...e));if(k===0)x=b.x-m;else if(k===1)x=b.x+b.w+m;else if(k===2)y=b.y-m;else y=b.y+b.h+m}}return H2(x-p.x,y-p.y)>30||this.hit(x,y,8.5)?null:{x,y}}
 up(){this.drawing=false}

 /* ——————————————————————————— لحظةٌ من اللعب */
 jolt(k,why){this.ux+=Math.cos(this.an)*this.v*k;this.uy+=Math.sin(this.an)*this.v*k;this.why=why;this.whyT=.8}
 step(dt){if(this.over){this.slow=Math.min(1,this.slow+dt*1.4);this.age(dt);return}this.t+=dt;this.shake=Math.max(0,this.shake-dt*4);this.cheer=Math.max(0,this.cheer-dt);if(this.whyT>0)this.whyT-=dt;if(this.nudge>0)this.nudge-=dt;if(this.bump&&(this.bump.l-=dt)<=0)this.bump=null;if(this.flash&&(this.flash.l-=dt)<=0)this.flash=null;
  let left=0;for(let i=0,l=this;i<this.path.length&&left<360;i++){left+=H2(this.path[i].x-l.x,this.path[i].y-l.y);l=this.path[i]}
  const want=this.stop>0?0:Math.min(this.speed(),Math.sqrt(2*330*Math.max(0,left-(this.drawing?0:2))));if(this.stop>0)this.stop-=dt;this.v+=cl(want-this.v,-430*dt,250*dt);
  let m=this.v*dt;const ox=this.x,oy=this.y;while(m>0&&this.path.length){const q=this.path[0],d=H2(q.x-this.x,q.y-this.y);if(d<=m){this.x=q.x;this.y=q.y;m-=d;this.path.shift()}else{this.x+=(q.x-this.x)/d*m;this.y+=(q.y-this.y)/d*m;m=0}}
  if(!this.drawing&&left<8&&this.v<6)this.path=[];if(!this.path.length&&this.v>0&&!this.drawing)this.v=Math.max(0,this.v-430*dt);
  const dx=this.x-ox,dy=this.y-oy;if(H2(dx,dy)>.2){const a=Math.atan2(dy,dx);let e=a-this.an;e=Math.atan2(Math.sin(e),Math.cos(e));this.an+=e*Math.min(1,dt*16)}
  const vx=dx/dt,vy=dy/dt,k=Math.min(1,dt*18);this.ax+=(cl((vx-this.vx)/dt,-4200,4200)-this.ax)*k;this.ay+=(cl((vy-this.vy)/dt,-4200,4200)-this.ay)*k;this.vx=vx;this.vy=vy;
  const slip=this.mode==='rain'?(this.pud.some(p=>H2(p.x-this.x,p.y-this.y)<p.r+6)?2:1.35):1;
  this.ux+=(-this.ax*K*slip-88*this.sx-6.4*this.ux)*dt;this.uy+=(-this.ay*K*slip-88*this.sy-6.4*this.uy)*dt;this.sx+=this.ux*dt;this.sy+=this.uy*dt;let s=H2(this.sx,this.sy);if(s>1.25){this.sx*=1.25/s;this.sy*=1.25/s;s=1.25}this.wob+=(Math.min(1,s*1.5)-this.wob)*Math.min(1,dt*7);
  if(s>LIMIT){const c=(s-LIMIT)*RATE*dt,w=this.whyT>0?this.why:'corner';this.cup-=c;this.spilled+=c;this.lost[w]=(this.lost[w]||0)+c;this.clean=false;if(Math.random()<dt*46)this.splash(2);this.ev.push('spill')}
  for(const h of this.hum){const lx=(this.x-h.x)*Math.cos(h.a)+(this.y-h.y)*Math.sin(h.a),ly=-(this.x-h.x)*Math.sin(h.a)+(this.y-h.y)*Math.cos(h.a),on=Math.abs(lx)<28&&Math.abs(ly)<9;if(on&&!h.on&&this.v>40){this.jolt(.052,'hump');this.shake=.7;this.ev.push('hump')}h.on=on}
  for(const c of this.cats){if(c.hit>0)c.hit-=dt;else{c.p=(c.p+dt*c.s*40/c.L)%2;const q=c.p<1?c.p:2-c.p;c.x=c.x0+(c.h?q*c.L:0);c.y=c.y0+(c.h?0:q*c.L)}if(H2(c.x-this.x,c.y-this.y)<21&&c.hit<=0){c.hit=1.6;this.stop=.7;this.jolt(.068,'cat');this.v*=.2;this.say('مياو!');this.ev.push('cat')}}
  for(const c of this.cars){if(c.hit>0){c.hit-=dt;continue}c.x+=c.d*c.v*dt;if(c.x>450)c.x=-60;if(c.x<-60)c.x=450;if(Math.abs(c.x-this.x)<30&&Math.abs(c.y-this.y)<20){c.hit=1.4;this.stop=.7;this.jolt(.07,'car');this.v*=.15;this.shake=.8;this.say('بيب بيب!');this.ev.push('car')}}
  if(this.digAt&&this.path.length>26&&this.t-this.born>this.digAt){const q=this.path[Math.min(this.path.length-1,24+Math.floor(this.v/12))];this.digAt=0;if(H2(q.x-this.g.x,q.y-this.g.y)>62&&H2(q.x-this.x,q.y-this.y)>54){this.blocks.push({k:'o',x:q.x,y:q.y,r:19,dig:1});this.ver++;const i=this.path.findIndex(p=>H2(p.x-q.x,p.y-q.y)<30);this.path=this.path.slice(0,Math.max(0,i));this.drawing=false;this.way=this.fair(14);this.hot+=1.8;this.hotMax=Math.max(this.hotMax,this.hot);this.say('حفريات! ارسم من جديد');this.ev.push('dig')}}
  this.sugar=this.sugar.filter(p=>{if(H2(p.x-this.x,p.y-this.y)>25)return true;this.score+=2;this.stat.sugar++;this.cup=Math.min(100,this.cup+4);this.burst(p.x,p.y,['#fff','#FFD9C2'],9);this.pop(p.x,p.y,'+2');this.ev.push('sugar');return false});
  if(H2(this.g.x-this.x,this.g.y-this.y)<25)this.arrive();
  this.hot-=dt;if(this.hot<=0&&!this.learn){const c=7*dt;this.cup-=c;this.lost.cold=(this.lost.cold||0)+c;this.cooled=true}else this.cooled=false;
  this.stat.done=this.done;this.stat.score=this.score;if(!this.met&&this.stat[this.daily.k]>=this.daily.n&&this.save.goal!==this.day){this.met=true;this.say('هدف اليوم تحقّق!',true,2.2);this.ev.push('goal');this.rain(60)}
  this.age(dt);if(this.cup<=0){this.cup=0;this.over=this.cooled?'بردت القهوة':'انسكبت القهوة';this.splash(40,1.8);this.ev.push('end')}}
 arrive(){const hot=this.hot>0,add=(10+(hot?5:0))*(this.rush?2:1)*this.combo;this.score+=add;if(this.clean){this.stat.clean++;this.combo=Math.min(5,this.combo+1);this.stat.top=Math.max(this.stat.top,this.combo)}else{this.stat.clean=0;this.combo=1}if(this.rush)this.stat.rush++;
  this.cup=Math.min(100,this.cup+Math.max(1,11-this.done*.75));this.burst(this.g.x,this.g.y,['#F05A28','#FFB27A','#fff','#14161A'],this.clean?26:14);this.pop(this.g.x,this.g.y-14,'+'+add);this.last={...this.g,t:this.t,clean:this.clean};this.cheer=1;
  this.say(this.clean?(this.combo>2?'ولا نقطة! ×'+this.combo:'ولا نقطة!'):hot?'وصلت سخنة':'وصلت',this.clean);this.done++;this.ev.push(this.clean?'perfect':'win');const keep=this.path;if(this.done%3===0){this.path=[];this.drawing=false;this.hood();const h=HOODS[Math.floor(this.done/3)%5];this.banner={...h,l:2.4};this.ev.push('hood')}else{this.next();this.path=keep}}
 age(dt){if(this.banner&&(this.banner.l-=dt)<=0)this.banner=null;for(const w of this.walk)w.p=(w.p+w.v*dt+1)%1;for(const q of this.fx){q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.g)q.vy+=q.g*dt;q.vx*=1-dt*(q.d||0);q.vy*=1-dt*(q.d||0);q.l-=dt;if(q.w)q.a=(q.a||0)+q.w*dt}this.fx=this.fx.filter(q=>q.l>0);for(const d of this.drops)d.r+=(d.R-d.r)*Math.min(1,dt*6)}
 splash(n,k=1){for(let i=0;i<n;i++){const a=Math.random()*TAU2,p=20+Math.random()*50;this.fx.push({x:this.x+this.sx*14,y:this.y+this.sy*14,vx:(this.sx*150+Math.cos(a)*p)*k,vy:(this.sy*150+Math.sin(a)*p)*k,d:2.4,l:.35+Math.random()*.4,m:.75,c:Math.random()<.3?'#B06A35':'#6B3417',s:2+Math.random()*3.2})}if(this.drops.length<90)for(let i=0;i<2;i++)this.drops.push({x:this.x+this.sx*(18+Math.random()*16)+Math.random()*10-5,y:this.y+this.sy*(18+Math.random()*16)+Math.random()*10-5,r:1,R:2.5+Math.random()*4.5})}
 burst(x,y,c,n){for(let i=0;i<n;i++){const a=i/n*TAU2+Math.random()*.3,p=90+Math.random()*90;this.fx.push({x,y,vx:Math.cos(a)*p,vy:Math.sin(a)*p-40,g:260,d:1.2,l:.5+Math.random()*.4,m:.9,c:c[i%c.length],s:3+Math.random()*2,sq:i%2,w:9})}}
 rain(n){for(let i=0;i<n;i++)this.fx.push({x:Math.random()*390,y:-20-Math.random()*220,vx:Math.random()*40-20,vy:150+Math.random()*120,g:60,l:3,m:3,c:['#F05A28','#FFB27A','#fff','#14161A'][i%4],s:4+Math.random()*3,sq:1,w:6,top:1})}
 pop(x,y,t){this.fx.push({x,y,vx:0,vy:-46,l:1,m:1,t})}
}
