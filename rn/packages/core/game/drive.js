/* منطقُ القيادة: السيّارةُ والمرورُ والإشاراتُ والطريقُ والرحلة — بلا رسمٍ ولا شاشة، فيُجرَّب وحدَه */
const DIR=[[0,-1],[1,0],[0,1],[-1,0]],clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>{while(a>Math.PI)a-=6.283185;while(a<-Math.PI)a+=6.283185;return a};
const nodeAt=(i,j)=>[i*P,j*P],inside=(i,j)=>i>=0&&j>=0&&i<=N&&j<=N;
/** نقطةٌ على حارة اليمين من العقدة (i,j) بالاتّجاه d على مسافة s */
const lane=(i,j,d,s,o=LO)=>{const[fx,fz]=DIR[d];return[i*P+fx*s-fz*o,j*P+fz*s+fx*o]};
const EDGE=RW/2+1.4;
/** منعطفٌ من حارةٍ إلى حارة: منحنىً يمرّ بتقاطع الحارتين */
function bend(i,j,d,e,k){const a=lane(i-DIR[d][0],j-DIR[d][1],d,P-EDGE),b=lane(i,j,e,EDGE);if(d===e)return[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];const c=d%2?[b[0],a[1]]:[a[0],b[1]],u=1-k;return[u*u*a[0]+2*u*k*c[0]+k*k*b[0],u*u*a[1]+2*u*k*c[1]+k*k*b[1]]}
/** الإشارةُ لمن يسير بالاتّجاه d عند العقدة: 0 حمراء · 1 صفراء · 2 خضراء */
const signal=(i,j,d,t)=>{const p=(t+((i+j)%2)*9)%18,v=d%2===0;return v?(p<7.6?2:p<9?1:0):(p>=9&&p<16.6?2:p>=16.6?1:0)};
/** كم ثانيةً بقيت على تبدّل الإشارة */
const signalLeft=(i,j,d,t)=>{const p=(t+((i+j)%2)*9)%18;return d%2===0?(p<7.6?7.6-p:p<9?9-p:18-p):(p<9?9-p:p<16.6?16.6-p:18-p)};
/** أقصى زاويةٍ للعجلتين عند هذه السرعة — قويّةٌ في الحيّ، وتهدأ مع السرعة ولا تضعف */
const lock=v=>.68/(1+Math.max(0,Math.abs(v)-5)*.095);
const PEOPLE=[['سلمى','#E8763F'],['أبو أحمد','#3E6FA8'],['ليان','#B9524A'],['يوسف','#2E8F86'],['هناء','#8A5FA8']],PLACES=['المخبز','الحديقة','المدرسة','السوق','المكتبة','النادي','بيت الجدّة'];

class Drive{
 constructor(seed=7,done=0){this.seed=seed;this.level=Math.min(8,done>>1);this.r=rng3(seed*13+5);this.city=buildCity(seed);this.t=0;this.wheel=0;this.gas=0;this.brake=0;this.gear=1;this.ev=[];this.total=0;this.reset()}
 reset(){const p=lane(1,2,1,24);this.car={x:p[0],z:p[1],a:Math.PI/2,v:0,st:0,pitch:0,roll:0,spin:0};this.cars=[];const n=9+this.level;for(let k=0;k<n;k++){let i,j,d,s,q;do{i=this.r()*(N+1)|0;j=this.r()*(N+1)|0;d=this.r()*4|0;s=EDGE+4+this.r()*(P-2*EDGE-8);q=lane(i,j,d,s)}while(!inside(i+DIR[d][0],j+DIR[d][1])||Math.hypot(q[0]-p[0],q[1]-p[1])<26||this.cars.some(c=>c.i===i&&c.j===j&&c.d===d&&Math.abs(c.s-s)<12));this.cars.push({i,j,d,s,turn:null,k:0,v:0,want:8.5+this.r()*4,x:q[0],z:q[1],a:Math.atan2(DIR[d][0],-DIR[d][1]),skin:k%6,hit:0})}
  this.phase='roam';this.wait=2.4;this.route=[];this.ride=null;this.rate=5;this.notes=[];this.over=0;this.lastRed=0;this.bumpT=0;this.done=0}
 say(k,x){this.ev.push([k,x])}
 cut(n,why){if(this.phase!=='carry'&&this.phase!=='fetch')return;this.rate=Math.max(1,this.rate-n);this.notes.push(why);this.say('cut',why)}
 /** أيُّ طريقٍ أنا عليه الآن وبأيِّ اتّجاه */
 where(){const c=this.car,fx=Math.sin(c.a),fz=-Math.cos(c.a),gx=Math.round(c.x/P),gz=Math.round(c.z/P),ox=Math.abs(c.x-gx*P),oz=Math.abs(c.z-gz*P);let vert=ox<oz;if(ox<RW/2+1&&oz<RW/2+1)vert=Math.abs(fz)>Math.abs(fx);const d=vert?(fz<0?0:2):(fx>0?1:3);let i,j;if(vert){i=gx;j=d===0?Math.ceil(c.z/P-.02):Math.floor(c.z/P+.02)}else{j=gz;i=d===1?Math.floor(c.x/P+.02):Math.ceil(c.x/P-.02)}i=clamp(i,0,N);j=clamp(j,0,N);const s=vert?Math.abs(c.z-j*P):Math.abs(c.x-i*P);return{i,j,d,s}}
 plan(){const w=this.where(),g=this.goal;if(!g)return this.route=[];const same=w.i===g.i&&w.j===g.j&&w.d===g.d&&w.s<g.s+1.5;let path=null;if(same)path=[];else{const s0=[w.i+DIR[w.d][0],w.j+DIR[w.d][1],w.d],key=q=>q.join(),seen=new Map([[key(s0),null]]),Q=[s0];let end=null;while(Q.length){const q=Q.shift(),[i,j,d]=q;if(i===g.i&&j===g.j&&(g.d+2)%4!==d){end=q;break}for(const e of[d,(d+1)%4,(d+3)%4]){const n=[i+DIR[e][0],j+DIR[e][1],e];if(!inside(n[0],n[1])||!inside(i,j)||seen.has(key(n)))continue;seen.set(key(n),q);Q.push(n)}}if(!end)return;path=[];for(let q=end;q;q=seen.get(key(q)))path.unshift(q);path.push([g.i+DIR[g.d][0],g.j+DIR[g.d][1],g.d])}
  const R=[];const line=(i,j,d,a,b)=>{const n=Math.max(1,Math.round((b-a)/3));for(let k=0;k<=n;k++)R.push(lane(i,j,d,a+(b-a)*k/n))};
  if(same)line(w.i,w.j,w.d,w.s,g.s);else{if(w.s<P-EDGE)line(w.i,w.j,w.d,Math.max(w.s,0),P-EDGE);for(let k=0;k<path.length-1;k++){const[i,j,d]=path[k],e=path[k+1][2];for(let q=1;q<=8;q++)R.push(bend(i,j,d,e,q/8));const last=k===path.length-2;line(i,j,e,EDGE,last?g.s:P-EDGE)}}
  this.route=R;this.ri=0;this.rev=(this.rev||0)+1}
 /** المنعطفُ التالي على الطريق: ‎{side: -1 يسار · 1 يمين · 0 مستقيم، far} */
 nextTurn(){const R=this.route;let d=0,i=this.ri;if(R.length-i<4)return{side:0,far:this.left||0};const h=k=>Math.atan2(R[k+1][0]-R[k][0],-(R[k+1][1]-R[k][1]));let base=h(i);for(let k=i;k<R.length-2;k++){d+=Math.hypot(R[k+1][0]-R[k][0],R[k+1][1]-R[k][1]);const t=wrap(h(k+1)-base);if(Math.abs(t)>.5)return{side:Math.sign(t),far:d};if(Math.abs(wrap(h(k+1)-h(k)))<.01&&d>12)base=h(k+1)}return{side:0,far:this.left||d}}
 place(kind){const w=this.where();let g,q;const n=kind==='fetch'?[70,230]:[170,420];for(let k=0;k<400;k++){const i=this.r()*(N+1)|0,j=this.r()*(N+1)|0,d=this.r()*4|0;if(!inside(i+DIR[d][0],j+DIR[d][1]))continue;g={i,j,d,s:24+this.r()*(P-48)};q=lane(i,j,d,g.s);const l=Math.hypot(q[0]-this.car.x,q[1]-this.car.z);if(l>n[0]&&l<n[1]&&!(i===w.i&&j===w.j))break}g.at=lane(g.i,g.j,g.d,g.s,LO+1.1);g.man=lane(g.i,g.j,g.d,g.s,RW/2+1.3);return g}
 accept(){if(this.phase!=='ask')return;this.goal=this.place('fetch');this.phase='fetch';this.plan();this.say('go')}
 step(dt){this.t+=dt;const c=this.car;
  /* المقودُ والدوّاستان — **أسرعُ منذ ٣١/١٢** (أمرُ المالك الرابع): من 44 كم/س إلى نحو 70، وانطلاقٌ أقوى، والفرملةُ والمقودُ أهدأُ مع السرعة فتبقى سهلة */
  const want=clamp(this.wheel,-1,1)*lock(c.v);c.st+=(want-c.st)*Math.min(1,dt*13);
  const top=30,f=this.gear,pull=this.gas*(10.5*(1-Math.min(1,Math.abs(c.v)/top))+.4);let ac=pull*f-Math.sign(c.v)*(.55+.012*c.v*c.v)*(Math.abs(c.v)>.05?1:0);if(this.brake){const b=14*this.brake;ac-=Math.sign(c.v)*Math.min(b,Math.abs(c.v)/dt)}
  const v0=c.v;c.v+=ac*dt;if(!this.gas&&Math.abs(c.v)<.12)c.v=0;if(f>0&&c.v<0&&!this.gas)c.v=Math.min(0,c.v+4*dt);c.v=clamp(c.v,-4.5,top);const acc=(c.v-v0)/dt;c.pitch+=(clamp(acc*.0045,-.05,.04)-c.pitch)*Math.min(1,dt*8);const yaw=c.v/2.7*Math.tan(c.st);c.a=wrap(c.a+yaw*dt);c.roll+=(clamp(yaw*c.v*.0045,-.05,.05)-c.roll)*Math.min(1,dt*7);
  c.x+=Math.sin(c.a)*c.v*dt;c.z-=Math.cos(c.a)*c.v*dt;c.spin+=c.v*dt/.33;
  this.brakeOn=this.brake>.1||acc<-3;if(this.phase==='carry'&&acc<-12.5&&v0>9&&this.t-this.bumpT>2){this.bumpT=this.t;this.cut(.25,'فرملة قوية')}
  /* السرعة */if(c.v>22&&(this.phase==='carry'||this.phase==='fetch')){this.over+=dt;if(this.over>2.2){this.over=-4;this.cut(.5,'سرعة زائدة')}}else this.over=Math.min(this.over+0,Math.max(0,this.over-dt));
  /* الأرصفةُ وحدودُ الحيّ */
  const fx=Math.sin(c.a),fz=-Math.cos(c.a);for(const o of[1.35,-1.35]){const x=c.x+fx*o,z=c.z+fz*o,R=.95;for(const[a,b,A,B]of this.near(x,z)){const nx=clamp(x,a+.9,A-.9),nz=clamp(z,b+.9,B-.9),dx=x-nx,dz=z-nz,l=Math.hypot(dx,dz);if(l<R){let ux,uz,p;if(l>1e-4){ux=dx/l;uz=dz/l;p=R-l}else{const m=[[x-a,-1,0],[A-x,1,0],[z-b,0,-1],[B-z,0,1]].sort((q,w)=>q[0]-w[0])[0];ux=m[1];uz=m[2];p=m[0]+R}c.x+=ux*p;c.z+=uz*p;const im=-(fx*ux+fz*uz)*Math.sign(c.v)*Math.abs(c.v);if(im>2.2&&this.t-this.bumpT>1){this.bumpT=this.t;this.say('bump',im);this.cut(.5,'لمست الرصيف')}c.v*=im>1?.35:.985}}}
  const lo=-RW/2+1.2,hi=WORLD+RW/2-1.2;if(c.x<lo||c.x>hi||c.z<lo||c.z>hi){c.x=clamp(c.x,lo,hi);c.z=clamp(c.z,lo,hi);c.v*=.96}
  this.lights();this.traffic(dt);this.ridePhase(dt)}
 near(x,z){const i=Math.floor(x/P),j=Math.floor(z/P),o=[];for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)if(a>=0&&b>=0&&a<N&&b<N)o.push(this.city.solids[a*N+b]);return o}
 /** عبرتَ خطَّ الوقوف والإشارةُ حمراء؟ */
 lights(){const w=this.where(),ni=w.i+DIR[w.d][0],nj=w.j+DIR[w.d][1],past=w.s>P-RW/2+.5&&w.s<P-1,k=ni+','+nj+','+w.d;if(this.car.v>1&&past&&inside(ni,nj)&&this.gate!==k){this.gate=k;if(signal(ni,nj,w.d,this.t)===0){this.say('red');this.cut(1,'إشارة حمراء')}}if(w.s>EDGE+4&&w.s<P-RW)this.gate=null;this.ahead=inside(ni,nj)?{i:ni,j:nj,d:w.d,far:P-RW/2-w.s,c:signal(ni,nj,w.d,this.t)}:null}
 /** سيّارةٌ علقت وجهاً لوجهٍ معي تُنقل إلى شارعٍ بعيد، فلا يُحبس اللاعب */
 respawn(c){const me=this.car;for(let k=0;k<200;k++){const i=this.r()*(N+1)|0,j=this.r()*(N+1)|0,d=this.r()*4|0,s=EDGE+4+this.r()*(P-2*EDGE-8);if(!inside(i+DIR[d][0],j+DIR[d][1]))continue;const q=lane(i,j,d,s);if(Math.hypot(q[0]-me.x,q[1]-me.z)<130||this.cars.some(o=>o!==c&&Math.hypot(o.x-q[0],o.z-q[1])<14))continue;Object.assign(c,{i,j,d,s,turn:null,k:0,v:0,x:q[0],z:q[1],hit:0,stuck:0,jam:0});return}}
 traffic(dt){const me=this.car,all=this.cars;for(const c of all){if(c.v<.1&&Math.abs(me.v)<.5&&Math.hypot(me.x-c.x,me.z-c.z)<10)c.jam=(c.jam||0)+dt;else c.jam=0;if(c.jam>11&&['fetch','carry'].includes(this.phase)){this.respawn(c);continue}const fx=Math.sin(c.a),fz=-Math.cos(c.a);let gap=60;const see=(x,z,r)=>{const dx=x-c.x,dz=z-c.z,f=dx*fx+dz*fz,l=Math.abs(-dx*fz+dz*fx);if(f>0&&f<24&&l<r+f*.03)gap=Math.min(gap,f-5.1)};if(c.v<.1)c.stuck=(c.stuck||0)+dt;else if(c.v>1)c.stuck=0;/* تشابكٌ عند تقاطع: من طال وقوفُه بلا إشارةٍ يمضي */const free=c.stuck>6;if(c.stuck>8)c.stuck=0;if(!free)for(const o of all)if(o!==c&&!(o.turn&&c.turn&&o.d!==c.d&&all.indexOf(o)<all.indexOf(c)))see(o.x,o.z,1.7);see(me.x,me.z,1.9);
   if(!c.turn){const ni=c.i+DIR[c.d][0],nj=c.j+DIR[c.d][1],far=P-EDGE-.6-c.s;if(signal(ni,nj,c.d,this.t)!==2&&far>-.2){c.stuck=0;gap=Math.min(gap,Math.max(0,far))}}
   const want=c.hit>0?0:Math.min(c.turn&&c.turn!==c.d+10?5.2:c.want,Math.sqrt(Math.max(0,gap-.4)*7));c.hit-=dt;c.v+=clamp(want-c.v,-9*dt,2.6*dt);if(c.v<.03)c.v=0;let m=c.v*dt;
   if(!c.turn){c.s+=m;if(c.s>=P-EDGE){const ni=c.i+DIR[c.d][0],nj=c.j+DIR[c.d][1],op=[c.d,c.d,(c.d+1)%4,(c.d+3)%4].filter(e=>inside(ni+DIR[e][0],nj+DIR[e][1]));const e=op[this.r()*op.length|0];c.i=ni;c.j=nj;c.turn=e+10;c.k=0;c.len=e===c.d?2*EDGE:(e===(c.d+1)%4?9.5:19)}}
   else{const e=c.turn-10;c.k+=m/c.len;if(c.k>=1){c.d=e;c.turn=null;c.s=EDGE+(c.k-1)*c.len}}
   const p=c.turn?bend(c.i,c.j,c.d,c.turn-10,c.k):lane(c.i,c.j,c.d,c.s),dx=p[0]-c.x,dz=p[1]-c.z;if(c.turn){const q=bend(c.i,c.j,c.d,c.turn-10,Math.min(1,c.k+.04)),b=bend(c.i,c.j,c.d,c.turn-10,Math.max(0,c.k-.04));c.a=Math.atan2(q[0]-b[0],-(q[1]-b[1]))}else c.a=Math.atan2(DIR[c.d][0],-DIR[c.d][1]);c.x=p[0];c.z=p[1];
   /* تلامسٌ معي */const X=me.x-c.x,Z=me.z-c.z;if(X*X+Z*Z<30){const mf=[Math.sin(me.a),-Math.cos(me.a)];for(const a of[1.3,-1.3])for(const b of[1.3,-1.3]){const ux=me.x+mf[0]*a-c.x-fx*b,uz=me.z+mf[1]*a-c.z-fz*b,l=Math.hypot(ux,uz)||1;if(l<1.95){const rel=Math.hypot(mf[0]*me.v-fx*c.v,mf[1]*me.v-fz*c.v);me.x+=ux/l*(1.95-l);me.z+=uz/l*(1.95-l);if(rel>1.6&&this.t-this.bumpT>1.2){this.bumpT=this.t;this.say('crash',rel);if(Math.abs(me.v)>1.5)this.cut(1,'صدمت سيارة')}me.v*=.25;c.hit=1.4;c.v*=.2}}}}}
 ridePhase(dt){const c=this.car;if(this.phase==='roam'){this.wait-=dt;if(this.wait<=0){const q=PEOPLE[this.r()*PEOPLE.length|0];this.ride={who:q[0],shirt:q[1],to:PLACES[this.r()*PLACES.length|0]};this.phase='ask';this.say('ask')}return}
  if(this.phase==='fetch'||this.phase==='carry'){const g=this.goal,l=Math.hypot(c.x-g.at[0],c.z-g.at[1]);
   /* الطريقُ يتقدّم معي، ويُعاد رسمُه إن خرجتُ عنه */
   let best=1e9,bi=this.ri;for(let k=Math.max(0,this.ri-3);k<Math.min(this.route.length,this.ri+26);k++){const q=this.route[k],e=Math.hypot(q[0]-c.x,q[1]-c.z);if(e<best){best=e;bi=k}}this.ri=bi;this.off=best>8.5?(this.off||0)+dt:0;if(this.off>.7||!this.route.length){this.off=0;this.plan();this.say('replan')}
   let left=0;for(let k=this.ri;k<this.route.length-1;k++)left+=Math.hypot(this.route[k+1][0]-this.route[k][0],this.route[k+1][1]-this.route[k][1]);this.left=left;
   if(l<4.2&&Math.abs(c.v)<.6){this.hold=(this.hold||0)+dt;if(this.hold>.35){this.hold=0;c.v=0;if(this.phase==='fetch'){this.phase='board';this.anim=0;this.say('board')}else{this.phase='leave';this.anim=0;this.say('arrive')}}}else this.hold=0;return}
  if(this.phase==='board'){c.v*=.8;this.anim+=dt/1.5;if(this.anim>=1){this.phase='carry';this.rate=5;this.notes=[];this.goal=this.place('carry');this.plan();this.say('carry')}}
  if(this.phase==='leave'){c.v*=.8;this.anim+=dt/1.6;if(this.anim>=1){this.phase='rated';this.stars=Math.round(this.rate*2)/2;this.total+=this.stars;this.done++;this.goal=null;this.route=[];this.say('rated')}}}
 next(){this.phase='roam';this.wait=1.6;this.ride=null}
 /** قائدٌ آليٌّ للتجربة: يتبع الخطَّ ويحترم الإشارةَ والسيّارات */
 auto(){const c=this.car;this.gear=1;if(!this.route.length||!['fetch','carry'].includes(this.phase)){this.gas=0;this.brake=1;this.wheel=0;return}let k=this.ri,d=0;const ahead=5+Math.abs(c.v)*.55;while(k<this.route.length-1&&d<ahead){d+=Math.hypot(this.route[k+1][0]-this.route[k][0],this.route[k+1][1]-this.route[k][1]);k++}const q=this.route[k],h=wrap(Math.atan2(q[0]-c.x,-(q[1]-c.z))-c.a),lim=lock(c.v);this.wheel=clamp(Math.atan(2*2.7*Math.sin(h)/Math.max(4,d))/lim,-1,1);
  let v=14;const f=this.route[Math.min(this.route.length-1,this.ri+7)],e=Math.abs(wrap(Math.atan2(f[0]-c.x,-(f[1]-c.z))-c.a));if(e>.2)v=5.4;if(this.left<30)v=Math.min(v,Math.sqrt(Math.max(0,this.left-1.2)*5));const s=this.ahead;if(s&&s.c!==2&&s.far>-.5&&s.far<26&&!(s.c===1&&s.far<6))v=Math.min(v,Math.sqrt(Math.max(0,s.far-3.2)*6));const fx=Math.sin(c.a),fz=-Math.cos(c.a);for(const o of this.cars){const dx=o.x-c.x,dz=o.z-c.z,a=dx*fx+dz*fz,l=Math.abs(-dx*fz+dz*fx);if(a>0&&a<22&&l<2.2)v=Math.min(v,Math.sqrt(Math.max(0,a-6.2)*6))}
  if(this.left<2.6)v=0;this.gas=c.v<v?clamp((v-c.v)*.8,0,1):0;this.brake=c.v>v+.3?clamp((c.v-v)*.35,.05,.75):v===0?.5:0}
}
if(typeof module!=='undefined')module.exports={Drive};
