/* «لا تسكبها» — يرسم اللاعبُ الطريق بإصبعه وتتبعه السيّارةُ وعليها القهوة. المنحنى الناعمُ يحفظها، والزاويةُ الحادّةُ تسكبها.
   محرّكٌ مستقلٌّ عن الرسم: `step` للمنطق و`draw` للعرض. الوحدةُ 390×845. */
const TAU=Math.PI*2,rnd=(a,b)=>a+Math.random()*(b-a),hyp=Math.hypot,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const AREA={x0:16,x1:374,y0:168,y1:792};
const CUPS=[{at:0,n:'ورقيّ',c:'#fff',b:'#F05A28'},{at:100,n:'برتقاليّ',c:'#F05A28',b:'#14161A'},{at:300,n:'حبريّ',c:'#14161A',b:'#F05A28'},{at:700,n:'ذهبيّ',c:'#E9B44C',b:'#7A4A12'}];
const HINTS={3:'انتبه للمطبّات',4:'بركة ماء: السيارة تنزلق',5:'قطة تعبر الطريق',7:'حفريات مفاجئة: ارسم من جديد'};
class Coffee{
 constructor(best){this.best=best;this.reset()}
 reset(){Object.assign(this,{t:0,cup:100,score:0,done:0,combo:1,v:0,an:-Math.PI/2,x:195,y:742,px:195,py:742,vx:0,vy:0,ax:0,ay:0,sx:0,sy:0,ux:0,uy:0,path:[],drawing:false,fx:[],drops:[],stop:0,over:null,clean:true,flash:null,shake:0,learn:true,ev:[]});this.map()}
 say(t,c){this.flash={t,l:1.5,c}}
 /* ——— الخريطة: شوارعُ عريضةٌ بين كتلٍ مدوّرة، تضيق مع التقدّم */
 map(){const lv=this.done,cw=(AREA.x1-AREA.x0)/3,ch=(AREA.y1-AREA.y0)/5,p=lv<1?.34:Math.min(.86,.5+lv*.025);this.blocks=[];
  for(let r=0;r<5;r++)for(let c=0;c<3;c++){const cx=AREA.x0+(c+.5)*cw,cy=AREA.y0+(r+.5)*ch;if(hyp(cx-this.x,cy-this.y)<92||Math.random()>p)continue;
   const m=Math.max(42,58-lv*1.2);if(Math.random()<.26){const R=rnd(24,Math.min(cw,ch)/2-m/2);this.blocks.push({k:'o',x:cx,y:cy,r:R})}
   else{const w=rnd(44,cw-m),h=rnd(44,ch-m);this.blocks.push({k:'b',x:cx-w/2,y:cy-h/2,w,h,c:Math.random()<.2?1:0})}}
  this.drops=[];this.goal();}
 hit(x,y,m=9){if(x<AREA.x0-6+m||x>AREA.x1+6-m||y<AREA.y0-6+m||y>AREA.y1+6-m)return true;for(const b of this.blocks)if(b.k==='o'?hyp(x-b.x,y-b.y)<b.r+m:x>b.x-m&&x<b.x+b.w+m&&y>b.y-m&&y<b.y+b.h+m)return true;return false}
 spot(min,clear=20,from=this){for(let i=0;i<400;i++){const x=rnd(AREA.x0+18,AREA.x1-18),y=rnd(AREA.y0+18,AREA.y1-18);if(!this.hit(x,y,clear)&&hyp(x-from.x,y-from.y)>min&&(!this.g||hyp(x-this.g.x,y-this.g.y)>70||from!==this))return{x,y}}return{x:195,y:AREA.y0+30}}
 goal(){const lv=this.done;this.g=null;this.g=lv===0?{x:206,y:AREA.y0+56}:this.spot(230);if(lv===0)this.blocks=this.blocks.filter(b=>b.k==='o'?hyp(b.x-206,b.y-AREA.y0-56)>b.r+34:!(206>b.x-34&&206<b.x+b.w+34&&AREA.y0+56>b.y-34&&AREA.y0+56<b.y+b.h+34));
  const d=hyp(this.g.x-this.x,this.g.y-this.y);this.hot=this.hotMax=d/this.speed()*2.1+Math.max(3,8-lv*.28);this.clean=true;this.hum=[];this.pud=[];this.cats=[];this.dig=null;this.digAt=lv>=7&&Math.random()<.6?rnd(1.2,2.4):0;
  this.sugar=Array.from({length:lv<1?1:2},()=>this.spot(80,14));
  if(lv>=3)for(let i=0;i<(lv>8?2:1);i++){const s=this.spot(90,16);this.hum.push({...s,a:Math.random()<.5?0:Math.PI/2})}
  if(lv>=4&&Math.random()<.7)this.pud.push({...this.spot(90,18),r:rnd(20,28)});
  if(lv>=5&&Math.random()<.75){const a=this.spot(110,18);const h=Math.random()<.5;let L=0;for(let s=6;s<120;s+=6){if(this.hit(a.x+(h?s:0),a.y+(h?0:s),14))break;L=s}if(L>36)this.cats.push({x0:a.x,y0:a.y,h,L,x:a.x,y:a.y,p:0,s:rnd(.5,.9)+lv*.02,hit:0})}
  while(!this.reach()&&this.blocks.length)this.blocks.splice(Math.floor(Math.random()*this.blocks.length),1);
  if(HINTS[lv])this.say(HINTS[lv])}
 /** أيُبلَغ الهدفُ بعرضٍ مريح؟ — مسحٌ على شبكةٍ من ١٢ */
 reach(){const s=12,W=33,H=70,k=(x,y)=>y*W+x,a=[[Math.round(this.x/s),Math.round(this.y/s)]],seen=new Set([k(...a[0])]);while(a.length){const[x,y]=a.pop();if(hyp(x*s-this.g.x,y*s-this.g.y)<18)return true;for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+i,Y=y+j;if(X<0||Y<0||X>=W||Y>=H||seen.has(k(X,Y)))continue;seen.add(k(X,Y));if(!this.hit(X*s,Y*s,15))a.push([X,Y])}}return false}
 speed(){return Math.min(330,122+this.done*9)}
 /* ——— الإصبع */
 down(x,y){if(this.over)return;const e=this.path.at(-1);if(hyp(x-this.x,y-this.y)<64){this.drawing=true;this.path=[];this.ry={x,y}}else if(e&&hyp(x-e.x,y-e.y)<46){this.drawing=true;this.ry={x,y}}else this.nudge=.6}
 move(x,y){if(!this.drawing)return;this.learn=false;const l=this.path.at(-1)||{x:this.x,y:this.y};
  /* تنعيمٌ خفيفٌ يمحو رعشةَ الإصبع ولا يمحو الزاوية */
  this.ry={x:this.ry.x+(x-this.ry.x)*.55,y:this.ry.y+(y-this.ry.y)*.55};this.add(l,this.ry)}
 add(l,q){const d=hyp(q.x-l.x,q.y-l.y),n=Math.floor(d/5);for(let i=1;i<=n;i++){const p={x:l.x+(q.x-l.x)*i/n,y:l.y+(q.y-l.y)*i/n};const z=this.hit(p.x,p.y)?this.out(p):p;if(!z){this.drawing=false;this.bump={x:p.x,y:p.y,l:.45};this.ev.push('block');return}const e=this.path.at(-1);if(!e||hyp(z.x-e.x,z.y-e.y)>1.5)this.path.push(z)}}
 /** لامس مبنى ⇒ ينزلق الخطُّ على حافّته؛ وتوغّل فيه ⇒ لا طريق */
 out(p){let x=clamp(p.x,AREA.x0+4,AREA.x1-4),y=clamp(p.y,AREA.y0+4,AREA.y1-4);const m=9.5;for(let i=0;i<2;i++)for(const b of this.blocks){if(b.k==='o'){const d=hyp(x-b.x,y-b.y)||1;if(d<b.r+m){x=b.x+(x-b.x)/d*(b.r+m);y=b.y+(y-b.y)/d*(b.r+m)}}
   else if(x>b.x-m&&x<b.x+b.w+m&&y>b.y-m&&y<b.y+b.h+m){const e=[x-b.x+m,b.x+b.w+m-x,y-b.y+m,b.y+b.h+m-y],k=e.indexOf(Math.min(...e));if(k===0)x=b.x-m;else if(k===1)x=b.x+b.w+m;else if(k===2)y=b.y-m;else y=b.y+b.h+m}}
  return hyp(x-p.x,y-p.y)>30||this.hit(x,y,8.5)?null:{x,y}}
 up(){this.drawing=false}
 splash(n,k=1){for(let i=0;i<n;i++)this.fx.push({x:this.x+this.sx*12,y:this.y+this.sy*12,vx:this.sx*120*k+rnd(-40,40),vy:this.sy*120*k+rnd(-40,40),l:rnd(.35,.65),c:'#5B2A12',s:rnd(2,4)});if(this.drops.length<70)this.drops.push({x:this.x+this.sx*20,y:this.y+this.sy*20,r:rnd(2,5)})}
 step(dt){if(this.over)return;this.t+=dt;this.shake=Math.max(0,this.shake-dt*4);if(this.nudge>0)this.nudge-=dt;if(this.bump&&(this.bump.l-=dt)<=0)this.bump=null;if(this.flash&&(this.flash.l-=dt)<=0)this.flash=null;
  /* السير على الخطّ: تسارعٌ وكبحٌ، والاتّجاهُ من نقطةٍ أبعدَ قليلاً */
  let left=0;for(let i=0,l=this;i<this.path.length&&left<260;i++){left+=hyp(this.path[i].x-l.x,this.path[i].y-l.y);l=this.path[i]}
  const want=this.stop>0?0:Math.min(this.speed(),Math.sqrt(2*300*Math.max(0,left-(this.drawing?0:2))));if(this.stop>0)this.stop-=dt;
  this.v+=clamp(want-this.v,-420*dt,250*dt);let m=this.v*dt;const ox=this.x,oy=this.y;
  while(m>0&&this.path.length){const q=this.path[0],d=hyp(q.x-this.x,q.y-this.y);if(d<=m){this.x=q.x;this.y=q.y;m-=d;this.path.shift()}else{this.x+=(q.x-this.x)/d*m;this.y+=(q.y-this.y)/d*m;m=0}}
  if(!this.drawing&&left<8&&this.v<6)this.path=[]; /* بقيّةُ خطٍّ لا تُحرّكها ⇒ تُمحى */
  if(!this.path.length&&this.v>0&&!this.drawing)this.v=Math.max(0,this.v-420*dt);
  const dx=this.x-ox,dy=this.y-oy;if(hyp(dx,dy)>.2){const a=Math.atan2(dy,dx);let e=a-this.an;e=Math.atan2(Math.sin(e),Math.cos(e));this.an+=e*Math.min(1,dt*16)}
  /* القهوةُ نابضٌ يدفعه تغيّرُ السرعة */
  const vx=dx/dt,vy=dy/dt,k=Math.min(1,dt*18);this.ax+=(clamp((vx-this.vx)/dt,-4200,4200)-this.ax)*k;this.ay+=(clamp((vy-this.vy)/dt,-4200,4200)-this.ay)*k;this.vx=vx;this.vy=vy;
  const slip=this.pud.some(p=>hyp(p.x-this.x,p.y-this.y)<p.r+6)?1.9:1;
  this.ux+=(-this.ax*.072*slip-88*this.sx-6.4*this.ux)*dt;this.uy+=(-this.ay*.072*slip-88*this.sy-6.4*this.uy)*dt;this.sx+=this.ux*dt;this.sy+=this.uy*dt;
  let s=hyp(this.sx,this.sy);if(s>1.25){this.sx*=1.25/s;this.sy*=1.25/s;s=1.25}
  if(s>.5){this.cup-=(s-.5)*200*dt;this.clean=false;if(Math.random()<dt*34)this.splash(2);this.ev.push('spill')}
  /* المفاجآت */
  for(const h of this.hum){const lx=(this.x-h.x)*Math.cos(h.a)+(this.y-h.y)*Math.sin(h.a),ly=-(this.x-h.x)*Math.sin(h.a)+(this.y-h.y)*Math.cos(h.a),on=Math.abs(lx)<28&&Math.abs(ly)<9;if(on&&!h.on&&this.v>40){this.uy+=(Math.random()<.5?-1:1)*this.v*.052;this.ux+=this.v*.03;this.shake=.7;this.ev.push('hump')}h.on=on}
  for(const c of this.cats){if(c.hit>0)c.hit-=dt;else{c.p=(c.p+dt*c.s*40/c.L)%2;const q=c.p<1?c.p:2-c.p;c.x=c.x0+(c.h?q*c.L:0);c.y=c.y0+(c.h?0:q*c.L)}if(hyp(c.x-this.x,c.y-this.y)<21&&c.hit<=0){c.hit=1.6;this.stop=.7;this.ux+=Math.cos(this.an)*this.v*.075;this.uy+=Math.sin(this.an)*this.v*.075;this.v*=.2;this.say('مياو!');this.ev.push('cat')}}
  if(this.digAt&&this.path.length>26&&this.hotMax-this.hot>this.digAt){const q=this.path[Math.min(this.path.length-1,24+Math.floor(this.v/12))];if(hyp(q.x-this.g.x,q.y-this.g.y)>60){this.dig={x:q.x,y:q.y,r:20,l:0};this.blocks.push({k:'o',x:q.x,y:q.y,r:20,dig:1});const i=this.path.findIndex(p=>hyp(p.x-q.x,p.y-q.y)<31);this.path=this.path.slice(0,Math.max(0,i));this.drawing=false;this.say('حفريات! ارسم من جديد');this.ev.push('dig')}this.digAt=0}
  this.sugar=this.sugar.filter(p=>{if(hyp(p.x-this.x,p.y-this.y)>24)return true;this.score+=2;this.cup=Math.min(100,this.cup+4);this.burst(p.x,p.y,'#fff',7);this.ev.push('sugar');return false});
  /* الوصول */
  if(hyp(this.g.x-this.x,this.g.y-this.y)<24){const hot=this.hot>0,add=(10+(hot?5:0))*this.combo;this.score+=add;this.combo=this.clean?Math.min(5,this.combo+1):1;this.cup=Math.min(100,this.cup+Math.max(1,12-this.done*.8));this.burst(this.g.x,this.g.y,'#F05A28',16);this.say(this.clean?'ولا نقطة! '+add+'+':(hot?'وصلت سخنة ':'وصلت ')+add+'+',this.clean);this.done++;this.ev.push('win');const keep=this.path;if(this.done%3===0){this.path=[];this.drawing=false;this.map()}else{this.goal();this.path=keep}}
  this.hot-=dt;if(this.hot<=0&&!this.learn){this.cup-=7*dt;this.cold=true}else this.cold=false;
  for(const q of this.fx){q.x+=q.vx*dt;q.y+=q.vy*dt;q.l-=dt}this.fx=this.fx.filter(q=>q.l>0);
  if(this.cup<=0){this.cup=0;this.over=this.cold?'بردت القهوة':'انسكبت القهوة';this.splash(26,1.6);this.ev.push('end')}}
 burst(x,y,c,n){for(let i=0;i<n;i++){const a=i/n*TAU;this.fx.push({x,y,vx:Math.cos(a)*110,vy:Math.sin(a)*110,l:.55,c,s:4})}}
 /* ——— الرسم */
 draw(c,night){const P=night?{g:'#0F1116',r:'#1A1D24',b:'#2A2F3A',b2:'#3A2A22',sh:'#07080A',t:'#F4F5F7',m:'#8D94A3'}:{g:'#CDD3DF',r:'#E3E7EF',b:'#fff',b2:'#FFD9C2',sh:'#AEB6C6',t:'#14161A',m:'#6B7280'},RR=(x,y,w,h,r)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fill()},O=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
  c.save();c.fillStyle=P.g;c.fillRect(0,0,390,845);if(this.shake>0)c.translate(rnd(-3,3)*this.shake,rnd(-3,3)*this.shake);
  c.fillStyle=P.r;RR(AREA.x0-10,AREA.y0-12,AREA.x1-AREA.x0+20,AREA.y1-AREA.y0+24,30);
  for(const b of this.blocks){if(b.dig)continue;c.fillStyle=P.sh;if(b.k==='o'){O(b.x+2,b.y+5,b.r);c.fillStyle=night?'#24402F':'#BFE0C8';O(b.x,b.y,b.r);c.fillStyle=night?'#2F5540':'#9CCBA9';O(b.x-b.r*.2,b.y-b.r*.1,b.r*.42);O(b.x+b.r*.34,b.y+b.r*.26,b.r*.28)}
   else{RR(b.x+2,b.y+6,b.w,b.h,16);c.fillStyle=b.c?P.b2:P.b;RR(b.x,b.y,b.w,b.h,16);c.fillStyle=night?'rgba(255,196,120,.5)':'rgba(20,22,26,.07)';for(let i=0;i<3;i++)if(b.w>54)RR(b.x+12+i*((b.w-34)/2),b.y+12,10,10,3)}}
  for(const p of this.pud){c.fillStyle=night?'#24405A':'#A9CBE8';c.beginPath();c.ellipse(p.x,p.y,p.r*1.15,p.r*.85,.4,0,TAU);c.fill();c.fillStyle='rgba(255,255,255,.5)';c.beginPath();c.ellipse(p.x-6,p.y-5,p.r*.35,p.r*.14,.4,0,TAU);c.fill()}
  for(const h of this.hum){c.save();c.translate(h.x,h.y);c.rotate(h.a);for(let i=0;i<7;i++){c.fillStyle=i%2?INK:'#FFB27A';RR(-28+i*8,-6,8,12,i===0||i===6?4:0)}c.restore()}
  c.fillStyle='#6B3417';for(const d of this.drops)O(d.x,d.y,d.r);
  /* الخطّ */
  if(this.path.length){c.lineCap=c.lineJoin='round';c.beginPath();c.moveTo(this.x,this.y);for(const p of this.path)c.lineTo(p.x,p.y);c.strokeStyle='rgba(240,90,40,.28)';c.lineWidth=17;c.stroke();c.strokeStyle=OR;c.lineWidth=7;c.stroke();const e=this.path.at(-1);c.fillStyle=OR;O(e.x,e.y,8);c.fillStyle='#fff';O(e.x,e.y,3.4)}
  if(this.bump){c.strokeStyle=OR;c.lineWidth=3;c.globalAlpha=this.bump.l/.45;c.beginPath();c.arc(this.bump.x,this.bump.y,20-this.bump.l*30,0,TAU);c.stroke();c.globalAlpha=1}
  for(const s of this.sugar){const y=s.y+Math.sin(this.t*4+s.x)*2;c.fillStyle='rgba(240,90,40,.24)';O(s.x,y,15);c.fillStyle='rgba(20,22,26,.3)';RR(s.x-7,y-4,16,16,4);c.fillStyle='#fff';RR(s.x-8,y-8,16,16,4);c.fillStyle='#E4E7EE';RR(s.x-8,y+3,16,5,3)}
  /* الزبون: وقتُ السخونة حلقةٌ حوله */
  const q=Math.max(0,this.hot/this.hotMax),u=Math.sin(this.t*5)*2;c.fillStyle='rgba(240,90,40,.18)';O(this.g.x,this.g.y,27+u);c.strokeStyle=q>.3?OR:'#D33A2C';c.lineWidth=5;c.lineCap='round';c.beginPath();c.arc(this.g.x,this.g.y,22,-Math.PI/2,-Math.PI/2+TAU*q);c.stroke();c.fillStyle=night?'#fff':INK;O(this.g.x,this.g.y,15);c.fillStyle=night?INK:'#fff';O(this.g.x,this.g.y-3.5,4.2);c.beginPath();c.arc(this.g.x,this.g.y+8,7,Math.PI,0);c.fill();
  for(const b of this.blocks)if(b.dig){c.save();c.translate(b.x,b.y);c.fillStyle=night?'#3B2A1E':'#B98B63';O(0,0,b.r);for(let i=0;i<5;i++){const a=i/5*TAU;c.save();c.translate(Math.cos(a)*b.r,Math.sin(a)*b.r);c.fillStyle=OR;c.beginPath();c.moveTo(0,-9);c.lineTo(6,6);c.lineTo(-6,6);c.fill();c.fillStyle='#fff';c.fillRect(-3.4,-1,6.8,3);c.restore()}c.restore()}
  for(const k of this.cats){const f=k.p<1?1:-1,w=Math.sin(this.t*12)*2*(k.hit>0?0:1);c.save();c.translate(k.x,k.y);if(k.h)c.scale(f,1);else c.rotate(f*Math.PI/2);c.strokeStyle=c.fillStyle=night?'#C9CEDA':INK;c.lineWidth=4;c.lineCap='round';c.beginPath();c.moveTo(-10,0);c.quadraticCurveTo(-20,-4+w,-19,-13);c.stroke();c.beginPath();c.ellipse(0,0,12,7,0,0,TAU);c.fill();O(12,-2,6.5);c.beginPath();c.moveTo(8,-6);c.lineTo(9,-13);c.lineTo(13,-8);c.moveTo(13,-8);c.lineTo(17,-12);c.lineTo(17,-4);c.fill();c.fillStyle=OR;O(14,-2,1.5);c.restore()}
  /* السيّارةُ والقهوة */
  if(night){const a=this.an;c.save();c.translate(this.x,this.y);c.rotate(a);const gl=c.createLinearGradient(20,0,112,0);gl.addColorStop(0,'rgba(255,222,170,.42)');gl.addColorStop(1,'rgba(255,222,170,0)');c.fillStyle=gl;c.beginPath();c.moveTo(18,-7);c.lineTo(112,-34);c.lineTo(112,34);c.lineTo(18,7);c.fill();c.restore()}
  if(this.nudge>0){c.strokeStyle=OR;c.lineWidth=4;c.globalAlpha=this.nudge/.6;c.beginPath();c.arc(this.x,this.y,34+(.6-this.nudge)*40,0,TAU);c.stroke();c.globalAlpha=1}
  c.save();c.translate(this.x,this.y);c.rotate(this.an+Math.PI/2);c.fillStyle='rgba(20,22,26,.22)';RR(-15,-29,34,64,13);c.drawImage(TOP,-17,-34,34,68);c.restore();
  const cu=CUPS.filter(k=>this.best>=k.at).at(-1);c.save();c.translate(this.x,this.y);c.fillStyle='rgba(20,22,26,.3)';O(1.5,2.5,14);c.fillStyle=cu.c;O(0,0,14);c.strokeStyle=cu.b;c.lineWidth=2.4;c.beginPath();c.arc(0,0,12.6,0,TAU);c.stroke();c.beginPath();c.arc(0,0,10.8,0,TAU);c.clip();c.fillStyle='#3A1A0A';O(0,0,11);const f=.45+.55*this.cup/100;c.fillStyle='#8A4A22';O(this.sx*9,this.sy*9,10.6*f);c.fillStyle='rgba(255,226,190,.55)';O(this.sx*9-3,this.sy*9-3,2.6*f);c.restore();
  if(!this.cold&&this.hot>0)for(let i=0;i<2;i++){const p=(this.t*.9+i*.5)%1;c.fillStyle=`rgba(${night?'255,255,255':'120,124,134'},${.35*(1-p)})`;O(this.x+Math.sin(p*6+i*2)*4-this.vx*.03*p,this.y-14-p*20,2.5+p*4)}
  for(const p of this.fx){c.fillStyle=p.c;c.globalAlpha=Math.min(1,p.l*2.4);O(p.x,p.y,p.s)}c.globalAlpha=1;
  /* الدرسُ الأوّل: إصبعٌ يرسم منحنى ناعماً */
  if(this.learn){const T=(this.t%2.6)/2,p=Math.min(1,Math.max(0,T)),B=k=>({x:(1-k)**3*195+3*(1-k)**2*k*70+3*(1-k)*k*k*340+k**3*this.g.x,y:(1-k)**3*742+3*(1-k)**2*k*560+3*(1-k)*k*k*400+k**3*this.g.y});c.strokeStyle='rgba(240,90,40,.75)';c.lineWidth=7;c.lineCap='round';c.setLineDash([2,14]);c.beginPath();for(let k=0;k<=p;k+=.03){const z=B(k);k?c.lineTo(z.x,z.y):c.moveTo(z.x,z.y)}c.stroke();c.setLineDash([]);const z=B(p);c.fillStyle='rgba(20,22,26,.25)';O(z.x+2,z.y+4,17);c.fillStyle='#FFD9C2';O(z.x,z.y,15);c.strokeStyle=OR;c.lineWidth=3;c.beginPath();c.arc(z.x,z.y,15,0,TAU);c.stroke()}
  c.restore();
  /* كوبُ الحال في الأعلى */
  c.save();c.translate(195,120);c.rotate(clamp(this.sx,-1,1)*.12);c.beginPath();c.moveTo(-23,-22);c.lineTo(23,-22);c.lineTo(17,22);c.lineTo(-17,22);c.closePath();c.fillStyle=cu.c;c.fill();c.save();c.clip();const y=20-40*this.cup/100;c.rotate(-clamp(this.sx,-1,1)*.55);c.fillStyle='#6B3417';c.fillRect(-50,y,100,80);c.fillStyle='#A5602F';c.fillRect(-50,y,100,4);c.restore();c.strokeStyle=night&&cu.c===INK?'#fff':cu.b;c.lineWidth=3;c.stroke();c.restore();
  if(this.combo>1){c.fillStyle=OR;RR(232,104,48,30,15);c.fillStyle=INK;c.font='700 15px Unbounded';c.textAlign='center';c.fillText('×'+this.combo,256,125)}
  if(this.flash){const a=Math.min(1,this.flash.l*3);c.globalAlpha=a;c.font='700 17px "Readex Pro"';c.textAlign='center';c.direction='rtl';const w=c.measureText(this.flash.t).width+34;c.fillStyle=this.flash.c?OR:(night?'#fff':INK);RR(195-w/2,196,w,40,20);c.fillStyle=this.flash.c?INK:(night?INK:'#fff');c.fillText(this.flash.t,195,222);c.globalAlpha=1}}
}
