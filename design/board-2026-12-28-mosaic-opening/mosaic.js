/* «إيقاعُ المدينة» المطوّرة — فسيفساءُ ٤×٩ بلاطاتٍ مربّعة، تتبدّل مع كلِّ نقرة: أقراصٌ ⇐ بتلاتٌ تدور فتلتقي زهوراً ⇐ منعطفاتٌ تتّصل طرقاً ⇐ أعمدةٌ
   تنزلق كالشوارع، ثمّ يولد الاسمُ من حركتها. كلُّ عنصرٍ صورةٌ أو شكلٌ يتحرّك بالموضع والدوران والحجم والشفافيّة وحدَها — فتُنقل إلى الهاتف كما هي.
   ولا لحظةَ فارغة: تحت البلاط حقلٌ برتقاليٌّ بنقشِ المنعطفات نفسِها، يبقى حتى يصير رأسَ الرئيسيّة. */
const PAL={l:['#F05A28','#14161A','#FFFFFF','#FF8A4C'],d:['#C94A1E','#0D0E11','#FFE8D8','#E8763F']};
const CW=97.5,CC=4,CR=9;
const shade=(h,k)=>{const n=parseInt(h.slice(1),16),f=v=>Math.max(0,Math.min(255,Math.round(k>0?v+(255-v)*k:v*(1+k))));return`rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`};
/** صورُ البلاط: قاعدةٌ بحافّةٍ مضاءة، وقرصٌ وبتلةٌ ومنعطفٌ بظلٍّ على ما تحتها — ضوءٌ واحدٌ من أعلى اليسار */
const SPR={};function sprites(th){if(SPR[th])return SPR[th];const S=3,N=Math.ceil((CW+.6)*S),out={};PAL[th].forEach((c,i)=>{for(const k of['base','disc','petal','arc']){const cv=document.createElement('canvas');cv.width=cv.height=N;const x=cv.getContext('2d'),W=N;
  const dark=i===1,lin=(a,b)=>{const g=x.createLinearGradient(0,0,W,W);g.addColorStop(0,shade(c,a));g.addColorStop(1,shade(c,b));return g};
  if(k==='base'){x.fillStyle=lin(dark?.09:.10,dark?-.1:-.07);x.fillRect(0,0,W,W);x.fillStyle=`rgba(255,255,255,${dark?.13:.42})`;x.fillRect(0,0,W,2.2);x.fillRect(0,0,2.2,W);x.fillStyle=`rgba(20,8,0,${dark?.5:.16})`;x.fillRect(0,W-2.6,W,2.6);x.fillRect(W-2.6,0,2.6,W)}
  else{x.shadowColor='rgba(30,10,0,.42)';x.shadowBlur=20;x.shadowOffsetX=5;x.shadowOffsetY=9;x.fillStyle=lin(dark?.16:.16,dark?-.1:-.10);
   const rim=()=>{x.shadowColor='transparent';x.lineWidth=2.4;x.strokeStyle=`rgba(255,255,255,${dark?.22:.55})`;x.stroke()};
   if(k==='disc'){x.beginPath();x.arc(W/2,W/2,W*.37,0,7);x.fill();rim();x.beginPath();x.arc(W/2,W/2,W*.15,0,7);x.fillStyle=PAL[th][(i+2)%4];x.shadowColor='rgba(30,10,0,.3)';x.shadowBlur=9;x.shadowOffsetX=1;x.shadowOffsetY=3;x.fill()}
   if(k==='petal'){x.beginPath();x.moveTo(0,W);x.arc(0,W,W*.985,-Math.PI/2,0);x.closePath();x.fill();rim();for(const r of[.62,.36]){x.beginPath();x.arc(0,W,W*r,-Math.PI/2,0);x.lineWidth=2.6;x.strokeStyle=`rgba(${dark?'255,255,255,.16':'20,10,4,.14'})`;x.stroke()}}
   if(k==='arc')for(const[cx,cy,a]of[[0,W,-Math.PI/2],[W,0,Math.PI/2]]){x.shadowColor='rgba(30,10,0,.42)';x.shadowBlur=18;x.shadowOffsetX=4;x.shadowOffsetY=7;x.beginPath();x.arc(cx,cy,W*.665,a,a+Math.PI/2);x.arc(cx,cy,W*.335,a+Math.PI/2,a,true);x.closePath();x.fillStyle=lin(.14,-.1);x.fill();rim();x.beginPath();x.arc(cx,cy,W*.5,a,a+Math.PI/2);x.setLineDash([W*.075,W*.082]);x.lineWidth=W*.026;x.strokeStyle=dark?'rgba(255,255,255,.6)':'rgba(20,12,6,.5)';x.stroke();x.setLineDash([])}}
  out[k+i]=cv.toDataURL('image/png')}});
 /* النقشُ الباقي على الحقل البرتقاليّ: المنعطفاتُ نفسُها خيوطَ ضوء */
 const r=document.createElement('canvas');r.width=390*2;r.height=880*2;const x=r.getContext('2d');x.scale(2,2);relief(x);out.relief=r.toDataURL('image/png');return SPR[th]=out}
function relief(x){x.lineWidth=CW*.33;for(let b=0;b<CR;b++)for(let a=0;a<CC;a++){const f=(a*3+b*5+a*b)%2,X=a*CW,Y=b*CW;for(const[cx,cy,s]of f?[[0,0,0],[CW,CW,Math.PI]]:[[0,CW,-Math.PI/2],[CW,0,Math.PI/2]]){x.beginPath();x.arc(X+cx,Y+cy,CW/2,s,s+Math.PI/2);x.strokeStyle=(a+b)%2?'rgba(255,255,255,.075)':'rgba(60,14,0,.055)';x.stroke()}}}
/** لوحُ الطريقة الثالثة: برتقاليُّ الرأس نفسُه والحروفُ ثقوبٌ فيه */
function plate(g){const S=4,cv=document.createElement('canvas');cv.width=390*S;cv.height=845*S;const x=cv.getContext('2d');x.scale(S,S);const a=165*Math.PI/180,w=390,h=905,L=Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a)),cx=195,cy=-60+h/2,dx=Math.sin(a)*L/2,dy=-Math.cos(a)*L/2,G=x.createLinearGradient(cx-dx,cy-dy,cx+dx,cy+dy);(g.dark?[[0,'#A8481C'],[.48,'#7E3010'],[1,'#4F1C08']]:[[0,'#FF9550'],[.48,'#F05A28'],[1,'#D9440F']]).forEach(q=>G.addColorStop(...q));x.fillStyle=G;x.fillRect(0,0,390,845);x.save();x.translate(0,-16);relief(x);x.restore();
 x.globalCompositeOperation='destination-out';x.font=`700 ${g.F}px Unbounded`;x.textAlign='center';x.textBaseline='alphabetic';const m=x.measureText('TAO'),b=422.5+(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2;for(const[k,p]of[['T',g.T],['A',g.A],['O',g.O]]){const q=x.measureText(k);x.fillText(k,195+(k==='O'?g.O.x-(g.O.off||0):p.x),b)}
 for(const r of[40,-40]){x.save();x.translate(195+g.X.x,422.5+g.X.y);x.rotate(r*Math.PI/180);x.beginPath();x.roundRect(-2.4*g.u,-10.5*g.u,4.8*g.u,21*g.u,2.4*g.u);x.fill();x.restore()}return cv.toDataURL('image/png')}
/** نقاطٌ داخل الحروف — للطريقة الثانية */
function dots(g){const P=9.4,cv=document.createElement('canvas');cv.width=390;cv.height=140;const x=cv.getContext('2d',{willReadFrequently:true});x.font=`700 ${g.F}px Unbounded`;x.textAlign='center';const m=x.measureText('TAO'),b=70+(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2,out=[];const take=(k,c)=>{const d=x.getImageData(0,0,390,140).data;for(let y=P/2;y<140;y+=P*.87)for(let i=(Math.round(y/P)%2)*P/2;i<390;i+=P)if(d[((y|0)*390+(i|0))*4+3]>150)out.push({x:i-195,y:y-70,k,c});x.clearRect(0,0,390,140)};
 for(const[k,p]of[['T',g.T.x],['A',g.A.x],['O',g.O.x]]){x.fillText(k,195+p,b);take(k,0)}
 for(const[r,c]of[[40,0],[-40,1]]){x.save();x.translate(195+g.X.x,70+g.X.y);x.rotate(r*Math.PI/180);x.beginPath();x.roundRect(-2.4*g.u,-10.5*g.u,4.8*g.u,21*g.u,2.4*g.u);x.fill();x.restore();take('X',c)}return out}

function sceneMosaic(g,way){const th=g.dark?'d':'l',P=PAL[th],S=sprites(th),els=[],B=[0,250,500,750,1000,1250],END=way==='c'?2310:1330;
 const pick=(c,r,k)=>(c*3+r*5+k*2+(c*r)%3)%4,H=x=>{const s=Math.sin(x*127.1)*43758.5453;return s-Math.floor(s)};
 els.push({img:S.relief,w:390,h:880,x:0,y:0,z:'m0',o:1});
 for(let r=0;r<CR;r++)for(let c=0;c<CC;c++){const x=(c+.5)*CW-195,y=(r+.5)*CW-CR*CW/2,d=(c+(CR-1-r))*13,b=pick(c,r,0);let f=pick(c,r,1);if(f===b)f=(b+1)%4;let f2=pick(c,r,3);if(f2===b)f2=(b+2)%4;let f3=pick(c,r,2);if(f3===b)f3=(b+3)%4;const col=c%2?1:-1,dir=(c+r)%2?1:-1,flower=((c%2)?((r%2)?90:0):((r%2)?180:270));
  /* تنزلق الأعمدةُ بلاطةً كاملةً وتعود الأطرافُ من الجهة الأخرى، فلا يظهر فراغ */
  const wrapY=[[B[4]-10,y],[B[4]+210,y+col*CW,'io']],edge=(col>0&&r===CR-1)||(col<0&&r===0),gx=x,cell=(extra)=>({x:gx,y:wrapY,...extra});
  /* الخروج: كلُّ طريقةٍ تفتح الفسيفساءَ من وسطها إلى أطرافها — والحقلُ المنقوشُ تحتها */
  const far=Math.hypot(c-1.5,(r+col*0-4)*.8),q=END+far*(way==='c'?0:46)+H(c*9+r)*50,spin=(H(c+r*4)-.5)*90;
  const outS=way==='c'?[]:[[q,1],[q+300,0,'in']],outO=way==='c'?[[END,1],[END+1,0]]:[[q+299,1],[q+300,0]],outR=way==='c'?0:[[q,0],[q+300,spin,'in']];
  const put=(e,extraS=[])=>els.push({...e,z:'g'});
  const dup=edge?[0,-col*CR*CW]:[0];
  for(const dy of dup){const Y=dy?[[0,y+dy],[B[4]-10,y+dy],[B[4]+210,y+dy+col*CW,'io']]:wrapY,vis=dy?[[B[4]-12,0],[B[4]-11,1]]:null,mix=o=>dy?[...vis,...o.filter(k=>k[0]>B[4])]:o;
   /* القاعدة: تنقلب مع الموجة الأولى */
   put({img:S['base'+b],w:CW+.6,h:CW+.6,x,y:Y,rot:outR,sx:dy?1:[[d,0],[d+230,1,'exp']],s:way==='c'?1:outS,o:mix([[d-1,dy?1:0],[d,1],...outO])});
   if(!dy){/* القرص */
    put({img:S['disc'+f],w:CW,h:CW,x,y,rot:[[B[1]-40,-60],[B[1]+240,0,'out']],s:[[B[1]-50+d*.55,0],[B[1]+140+d*.55,1,'back'],[B[2]-10+d*.4,1],[B[2]+110+d*.4,0,'in']],o:[[B[1]-60,0],[B[1]-50,1],[B[2]+150+d*.4,1],[B[2]+151+d*.4,0]]});
    /* البتلة: تدخل، ثمّ تدور ربعاً فتصير أربعٌ زهرة */
    put({img:S['petal'+f2],w:CW,h:CW,x,y,rot:[[B[2]+30+d*.4,flower-180],[B[2]+240+d*.4,flower-90,'back'],[B[3]-20+d*.25,flower-90],[B[3]+190+d*.25,flower,'back']],s:[[B[2]+20+d*.4,.2],[B[2]+200+d*.4,1,'back'],[B[3]+0+d*.25,1],[B[3]+90+d*.25,1.07,'out'],[B[3]+200+d*.25,1,'io'],[B[4]-45,1],[B[4]+40,.25,'in']],o:[[B[2]+19+d*.4,0],[B[2]+20+d*.4,1],[B[4]+20,1],[B[4]+41,0]]})}
   /* المنعطف: طرقٌ تتّصل، تنزلق مع عمودها، ثمّ تدور ربعاً أخيراً */
   const a0=((c*3+r*5+c*r)%2)*90;
   put({img:S['arc'+f3],w:CW+.6,h:CW+.6,x,y:Y,rot:way==='c'?[[B[4]-60,a0-90],[B[4]+110,a0,'back'],[B[5]+dir*20,a0],[B[5]+230,a0+90,'back'],[B[5]+500,a0+90],[B[5]+730,a0+180,'back']]:[[B[4]-60,a0-90],[B[4]+110,a0,'back'],[B[5]-10,a0],[B[5]+170,a0+90*dir,'back'],[q,a0+90*dir],[q+300,a0+90*dir+spin,'in']],s:dy?(way==='c'?1:outS):[[B[4]-70,.2],[B[4]+90,1,'back'],...outS.map(k=>[Math.max(k[0],B[4]+91),...k.slice(1)])],o:dy?mix(outO.map(k=>k)):[[B[4]-71,0],[B[4]-70,1],...outO]})}}
 /* ضوءٌ قُطريٌّ يعبر مع النقرات */
 for(const[a,k]of[[B[1]-60,.55],[B[3]-60,.8],[B[5]-90,.6]])els.push({sheen:1,w:190,h:1300,x:[[a,-420],[a+430,420,'io']],y:0,rot:24,o:[[a,0],[a+90,k],[a+330,k],[a+430,0]],z:'g'});
 const beats=[[0,130,.2],[40,392,.1],[250,196,.16],[330,523,.1],[500,147,.2],[580,440,.1],[750,220,.16],[830,587,.1],[1000,165,.2],[1080,494,.1],[1250,247,.16]];
 const letters=(t0,step,extra={})=>{/* الحروفُ الحقيقيّةُ في أماكنها */};

 if(way==='a'){/* ١ — تتركّب: قضيبا الـX العملاقان يعبران الشاشة ويدفعان البلاط، وحولَهما تنهض بقيّةُ الحروف من قطع الفسيفساء */
  const X=g.X,A=g.Ak,T=g.Tk,O=g.O,ink=g.ink,big=9,t=1290;
  const xb=(c,r,late)=>bar(g,c,{x:[[t+late,r>0?-620:620],[t+330+late,0,'out'],[1760,0],[2060,X.x,'soft']],y:[[t+late,r>0?-740:740],[t+330+late,0,'out'],[1760,0],[2060,X.y,'soft']],rot:[[t,r*.9],[1700,r*.9],[2060,r,'back']],s:[[t,big*1.25],[1700,big],[2060,1,'io']],o:[[t+late-1,0],[t+late,1]]});
  /* T: عارضةٌ وساق — من بلاطتين */
  els.push({w:T.w,h:T.s,r:2,c:ink,x:[[1560,-340],[1900,T.x,'soft']],y:[[1560,-150],[1900,T.y-T.h/2+T.s/2,'soft']],rot:[[1560,-90],[1900,0,'back']],s:[[1560,2.6],[1900,1,'io']],o:[[1559,0],[1560,1],[2095,1],[2140,0]]},
   {w:T.s,h:T.h,r:2,c:ink,x:[[1610,-300],[1930,T.x,'soft']],y:[[1610,360],[1930,T.y,'soft']],rot:[[1610,90],[1930,0,'back']],s:[[1610,2.6],[1930,1,'io']],o:[[1609,0],[1610,1],[2095,1],[2140,0]]});
  /* A: ضلعان يتأرجحان ثمّ عارضتُها */
  for(const k of[-1,1])els.push({w:A.s,h:A.l,r:2,c:ink,x:[[1660,A.x+k*230],[1990,A.x+k*A.dx,'soft']],y:[[1660,430],[1990,A.y,'soft']],rot:[[1660,-k*160],[1990,-k*A.a*-1*-1,'back']],s:[[1660,2.2],[1990,1,'io']],o:[[1659,0],[1660,1],[2095,1],[2140,0]]});
  els.push({w:A.bw,h:A.s*.8,r:1,c:ink,x:A.x,y:A.y+A.h*.18,sx:[[1920,0],[2070,1,'back']],o:[[1919,0],[1920,1],[2095,1],[2140,0]]});
  /* O: حلقةٌ من منعطفات الفسيفساء تُغلق */
  els.push({ring:1,w:O.w,h:O.h,r:O.r,b:O.b,c:ink,x:[[1690,330],[2040,O.x,'soft']],y:[[1690,-420],[2040,O.y,'soft']],rot:[[1690,-300],[2040,0,'out']],s:[[1690,2.8],[2040,1,'io']],o:[[1689,0],[1690,1],[2095,1],[2140,0]]});
  els.push(xb(INK,40,60),xb('#FFFFFF',-40,0));
  for(const[k,p]of[['T',g.T.x],['A',g.A.x],['O',null]])els.push({t:k,x:k==='O'?g.O.x-(g.O.off||0):p,y:0,o:[[2070,0],[2115,1]],s:[[2095,1],[2180,1.06,'out'],[2300,1,'io']]});
  beats.push([1290,98,.34],[1350,196,.3],[1600,330,.12],[1680,392,.12],[1760,494,.12],[1990,220,.5,'pad',.9],[2060,659,.5,'bell'],[2120,784,.5,'bell'],[2180,988,.6,'bell']);return{dur:3000,land:2320,beats,els,cam:1,late:1}}

 if(way==='b'){/* ٢ — تتجمّع: أقراصُ الفسيفساء تنفرط حبّاتٍ، تدور دورةً حول الوسط، ثمّ تلتقي حروفاً وتذوب فيها */
  const D=dots(g),n=D.length,ink=g.ink;D.forEach((p,i)=>{const cx=(Math.floor(H(i+3)*CC)+.5)*CW-195,cy=(Math.floor(H(i*2+7)*CR)+.5)*CW-CR*CW/2,ax=cx+(H(i*5)-.5)*60,ay=cy+(H(i*7)-.5)*60,a=Math.atan2(ay,ax)+1.5,R=95+H(i*3)*95,mx=Math.cos(a)*R,my=Math.sin(a)*R*1.25,t=1290+H(i*11)*130,e=1800+(p.x+195)/390*150+H(i)*50,c=P[Math.floor(H(i*13)*4)],to=p.c?'#FFFFFF':p.k==='X'?INK:ink;
   for(const[col,o]of[[c,[[t-1,0],[t,1],[e-150,1],[e,0]]],[to,[[e-150,0],[e-40,1],[e+190,1],[e+250,0]]]])els.push({w:11.4,h:11.4,r:5.7,c:col,x:[[t,ax],[t+330,mx,'io'],[e,p.x,'io']],y:[[t,ay],[t+330,my,'io'],[e,p.y,'io']],s:[[t,.4],[t+200,3.1,'out'],[e-60,1.15,'io'],[e+30,1.2,'out'],[e+120,.8,'io']],o})});
  const tl=x=>1880+(x+195)/390*150;
  for(const[k,x]of[['T',g.T.x],['A',g.A.x],['O',g.O.x-(g.O.off||0)]]){const t=tl(x);els.push({t:k,x,y:0,o:[[t,0],[t+110,1]],s:[[t+60,1],[t+150,1.07,'out'],[t+270,1,'io']]})}
  for(const[c,r]of[[INK,40],['#FFFFFF',-40]]){const t=tl(g.X.x);els.push(bar(g,c,{x:g.X.x,y:g.X.y,rot:[[t,r*.55],[t+240,r,'back']],s:[[t,.86],[t+240,1,'back']],o:[[t,0],[t+90,1]]}))}
  beats.push([1310,392,.1],[1360,494,.1],[1410,587,.1],[1460,659,.1],[1510,784,.1],[1620,165,.4],[1900,262,.12],[1950,330,.12],[2000,392,.12],[1960,220,.5,'pad',.9],[1990,659,.5,'bell'],[2050,784,.5,'bell'],[2110,988,.6,'bell']);return{dur:2960,land:2290,beats,els,cam:1}}

 /* ٣ — تنفتح: كنّا داخل حرفٍ من الاسم طوالَ الوقت. تبتعد العدسةُ فتظهر الفسيفساءُ الحيّةُ مالئةً الحروفَ الأربعة، ثمّ تهدأ حبراً */
 els.push({w:460,h:960,r:0,c:g.dark?'#FFF3EA':'#14161A',x:0,y:0,z:'g',o:[[1640,0],[1980,g.dark?.5:.58],[2310,g.dark?.5:.58],[2311,0]]});
 els.push({img:plate(g),w:390,h:845,z:'p',x:0,y:0,s:[[1290,64],[2010,1,'zoom']],ox:g.X.x,oy:g.X.y,o:[[1289,0],[1290,1],[2320,1],[2390,0]]});
 for(const[k,x,i]of[['T',g.T.x,0],['A',g.A.x,1],['O',g.O.x-(g.O.off||0),2]]){const t=2060+i*45;els.push({t:k,x,y:0,o:[[t,0],[t+150,1]],s:[[t+60,1],[t+170,1.06,'out'],[t+300,1,'io']]})}
 for(const[c,r]of[[INK,40],['#FFFFFF',-40]])els.push(bar(g,c,{x:g.X.x,y:g.X.y,rot:[[2040,r],[2160,r*1.16,'out'],[2320,r,'io']],o:[[2030,0],[2150,1]],s:[[2100,1],[2190,1.1,'out'],[2320,1,'io']]}));
 beats.push([1290,98,.5],[1330,196,.4,'pad',.8],[1500,220,.12],[1750,247,.12],[2000,220,.5,'pad',.9],[2060,659,.5,'bell'],[2110,784,.5,'bell'],[2160,988,.6,'bell']);
 return{dur:3040,land:2390,beats,els,cam:1}}
