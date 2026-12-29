/* الحيُّ ثلاثيُّ الأبعاد — محرّكٌ صغيرٌ مكتوبٌ هنا على WebGL مباشرةً: لا مكتبةَ ولا نموذجَ يُنزَّل. كلُّ شكلٍ يُبنى حساباً (أبنيةٌ، شوارع، سيّارات، أشجار، ناس).
   x يميناً وy أعلى وz نحو الناظر. السيرُ على اليمين. */
const N=6,P=74,RW=14,BL=P-RW,LO=3.4,WORLD=N*P;
const hx=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)/255,(n>>8&255)/255,(n&255)/255]};
const rng3=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
/* ——— مصفوفات */
const M4={mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o},
 persp(f,as,n,z){const t=1/Math.tan(f/2),o=new Float32Array(16);o[0]=t/as;o[5]=t;o[10]=(z+n)/(n-z);o[11]=-1;o[14]=2*z*n/(n-z);return o},
 look(e,c){let z=[e[0]-c[0],e[1]-c[1],e[2]-c[2]],l=Math.hypot(...z);z=z.map(v=>v/l);let x=[z[2],0,-z[0]];l=Math.hypot(...x);x=x.map(v=>v/l);const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*e[0]+x[1]*e[1]+x[2]*e[2]),-(y[0]*e[0]+y[1]*e[1]+y[2]*e[2]),-(z[0]*e[0]+z[1]*e[1]+z[2]*e[2]),1])},
 /** موضعٌ ودورانٌ حول الرأسيّ (a اتّجاهُ السير: ٠ نحو ‎-z) وميلان */
 place(x,y,z,a,s=1,pitch=0,roll=0){const c=Math.cos(-a),n=Math.sin(-a),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);const R=[c*cr+n*sp*sr,cp*sr,-n*cr+c*sp*sr,-c*sr+n*sp*cr,cp*cr,n*sr+c*sp*cr,n*cp,-sp,c*cp];return new Float32Array([R[0]*s,R[1]*s,R[2]*s,0,R[3]*s,R[4]*s,R[5]*s,0,R[6]*s,R[7]*s,R[8]*s,0,x,y,z,1])}};
/* ——— باني الأشكال: لكلِّ رأسٍ موضعٌ وعمودٌ ولونٌ وثلاثةُ أرقامٍ للخامة:
   w[2] > 0.5 واجهةٌ بنوافذ (بذرتُها) · ‎-1 إسفلت · ‎-2 طلاءُ سيّارة · ‎-3 زجاج · ‎-4 يضيء بلا ضباب · ‎-5 ظلٌّ شفافيّتُه w[0] */
const ASPHALT=[0,0,-1],PAINT=[0,0,-2],GLASS=[0,0,-3],LIT=[0,0,-4],PLAIN=[-1,-1,0];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>{const l=Math.hypot(...a)||1;return a.map(q=>q/l)};
const pw=(v,e)=>Math.sign(v)*Math.abs(v)**e;
class Geo{constructor(){this.v=[]}
 /** n عمودٌ واحدٌ أو ثلاثة · w خامةٌ واحدةٌ أو ثلاث */
 tri(a,b,c,k,n,w){const N=n||unit(cross(sub(b,a),sub(c,a))),one=typeof N[0]==='number',W=w||PLAIN,flat=typeof W[0]==='number';[a,b,c].forEach((q,i)=>{const m=one?N:N[i],h=flat?W:W[i];this.v.push(q[0],q[1],q[2],m[0],m[1],m[2],k[0],k[1],k[2],h[0],h[1],h[2])});return this}
 quad(a,b,c,d,k,n,w){const f=w&&typeof w[0]!=='number',o=n&&typeof n[0]!=='number';this.tri(a,b,c,k,o?[n[0],n[1],n[2]]:n,f?[w[0],w[1],w[2]]:w);return this.tri(a,c,d,k,o?[n[0],n[2],n[3]]:n,f?[w[0],w[2],w[3]]:w)}
 /** صندوقٌ من مركز قاعدته؛ `win` بذرةُ نوافذه أو خامتُه */
 box(x,y,z,w,h,d,k,top=k,win=0){const X=x-w/2,Y=x+w/2,Z=z-d/2,W=z+d/2,T=y+h,mat=Array.isArray(win)?win:null;const s=(a,b,l)=>{const q=mat||(win?[[0,0,win],[l,0,win],[l,h,win],[0,h,win]]:null);this.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],T,b[1]],[a[0],T,a[1]],k,null,q)};s([X,W],[Y,W],w);s([Y,W],[Y,Z],d);s([Y,Z],[X,Z],w);s([X,Z],[X,W],d);return this.quad([X,T,W],[Y,T,W],[Y,T,Z],[X,T,Z],top,null,mat)}
 flat(x,z,w,d,y,k,m){const X=x-w/2,Y=x+w/2,Z=z-d/2,W=z+d/2;return this.quad([X,y,W],[Y,y,W],[Y,y,Z],[X,y,Z],k,[0,1,0],m)}
 /** سطحٌ أملس من دالّة موضع؛ العمودُ من الجيران، و`col` تعطي [لون، خامة] لكلِّ خليّة، و`null` تُسقطها. `mid` مركزٌ يُعرف به الخارج */
 skin(nu,nv,pos,col,mid){const P=[],M=[];for(let i=0;i<=nu;i++){P.push([]);M.push([]);for(let j=0;j<=nv;j++)P[i].push(pos(i/nu,j/nv))}
  for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const e=1e-3,u=i/nu,v=j/nv,a=sub(pos(Math.min(1,u+e),v),pos(Math.max(0,u-e),v)),b=sub(pos(u,v+e),pos(u,v-e));let n=unit(cross(a,b));if(dot(n,sub(P[i][j],mid(u)))<0)n=n.map(q=>-q);M[i].push(n)}
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const c=col((i+.5)/nu,(j+.5)/nv);if(!c)continue;let q=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];const p=q.map(([a,b])=>P[a][b]),f=cross(sub(p[2],p[0]),sub(p[3],p[1]));if(dot(f,sub(p[0].map((v,d)=>(v+p[2][d])/2),mid((i+.5)/nu)))<0)q=q.reverse();this.quad(...q.map(([a,b])=>P[a][b]),c[0],q.map(([a,b])=>M[a][b]),c[1])}return this}
 ell(x,y,z,rx,ry,rz,k,m,n=10){const pos=(u,v)=>{const t=u*Math.PI,f=v*6.2832;return[x+Math.sin(t)*Math.cos(f)*rx,y+Math.cos(t)*ry,z+Math.sin(t)*Math.sin(f)*rz]};for(let i=0;i<n/2;i++)for(let j=0;j<n;j++){const q=[[i,j+1],[i,j],[i+1,j],[i+1,j+1]].map(([a,b])=>pos(a/(n/2),b/n));this.quad(...q,k,q.map(p=>unit([(p[0]-x)/rx/rx,(p[1]-y)/ry/ry,(p[2]-z)/rz/rz])),m)}return this}
 /** شكلٌ آخرُ موضوعاً ومُداراً حول الرأسيّ — ليصير جزءاً من هذا فلا يُرسم وحدَه */
 add(o,x,z,a){const c=Math.cos(-a),n=Math.sin(-a),v=o.v;for(let i=0;i<v.length;i+=12)this.v.push(c*v[i]+n*v[i+2]+x,v[i+1],-n*v[i]+c*v[i+2]+z,c*v[i+3]+n*v[i+5],v[i+4],-n*v[i+3]+c*v[i+5],v[i+6],v[i+7],v[i+8],v[i+9],v[i+10],v[i+11]);return this}
 ball(x,y,z,r,k,sy=1,n=8){return this.ell(x,y,z,r,r*sy,r,k,null,n)}
 /** قرصٌ على مستوى x؛ s وجهُه */
 disc(x,y,z,r0,r1,k,s,m,n=18,a0=0,a1=6.2832){for(let i=0;i<n;i++){const a=a0+(a1-a0)*i/n,b=a0+(a1-a0)*(i+1)/n,p=(t,r)=>[x,y+Math.sin(t)*r,z+Math.cos(t)*r],q=[p(a,r0),p(b,r0),p(b,r1),p(a,r1)];this.quad(...(s>0?q:q.reverse()),k,[s,0,0],m)}return this}
 /** عجلة: إطارٌ داكن، وجنطٌ بخمسة أذرعٍ ومركزٍ برتقاليّ كعجلات سيّارة TAXO */
 wheel(x,y,z,r,w,k,hub,core,n=20){const o=w/2;for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,p=(t,X)=>[x+X,y+Math.sin(t)*r,z+Math.cos(t)*r],N=t=>[0,Math.sin(t),Math.cos(t)];this.quad(p(a,-o),p(a,o),p(b,o),p(b,-o),k,[N(a),N(a),N(b),N(b)])}
  for(const s of[-1,1]){const X=x+o*s;this.disc(X,y,z,r*.72,r,k,s,null,n).disc(X-.012*s,y,z,0,r*.73,hx('#23272F'),s,PAINT,n);for(let i=0;i<5;i++){const a=i/5*6.2832,d=(t,q,l)=>[X+.004*s,y+Math.sin(t)*q+Math.cos(t)*l,z+Math.cos(t)*q-Math.sin(t)*l],q=[d(a,r*.1,-r*.1),d(a,r*.1,r*.1),d(a,r*.72,r*.15),d(a,r*.72,-r*.15)];const f=cross(sub(q[1],q[0]),sub(q[2],q[0]));this.quad(...(f[0]*s>0?q:q.reverse()),hub,[s,0,0],PAINT)}this.disc(X+.008*s,y,z,0,r*.17,core,s,LIT,10)}return this}
 /** خطٌّ سميكٌ على مستوى z يُرى من الخلف */
 seg(a,b,z,t,k,m){const d=unit([b[0]-a[0],b[1]-a[1],0]),n=[-d[1]*t/2,d[0]*t/2],q=[[a[0]-n[0],a[1]-n[1],z],[b[0]-n[0],b[1]-n[1],z],[b[0]+n[0],b[1]+n[1],z],[a[0]+n[0],a[1]+n[1],z]];return this.quad(...q,k,[0,0,1],m)}}

/** المدينة: حجرٌ فاتحٌ وشبابيكُ وشرفات، ودكاكينُ بمظلّاتٍ مخطّطة، وحدائقُ بسروٍ وزيتون، وأعمدةٌ أثريّة، وتلالٌ مأهولةٌ حولها */
function buildCity(seed){let g=new Geo();const ground=g,blocks=[];const r=rng3(seed),sh=new Geo(),pick=a=>a[r()*a.length|0],WALL=['#F4EBDC','#EFE2CC','#F7F1E6','#E9DCC6','#F2E4D2','#FBF6EC','#EBD3BC','#DDE4E8','#F6D9C2'].map(hx),ROOF=['#D9CCB8','#CFC2AE','#E2D6C4','#C7B8A2'].map(hx),SHOP=['#E8622E','#2B8C82','#3B6DA6','#D79F3B','#B4483F','#6A8F4E'].map(hx),ASPH=hx('#565B66'),LINE=hx('#F6F3EC'),EDGE_Y=hx('#E9BE57'),WALK=hx('#DDD6CA'),CURB=hx('#C2BAAD'),GRASS=hx('#86B86F'),SAND=hx('#CDC6A2'),TRUNK=hx('#7A5A3E'),INKC=hx('#2A2F38'),WHITE=hx('#FBFAF6'),STONE=hx('#EADBC0');
 const mid=WORLD/2,HF=RW/2;g.flat(mid,mid,WORLD+1500,WORLD+1500,-.08,SAND);
 for(let i=0;i<=N;i++){for(let j=0;j<N;j++){const c=(j+.5)*P;g.flat(c,i*P,P-RW,RW,0,ASPH,ASPHALT);g.flat(i*P,c,RW,P-RW,0,ASPH,ASPHALT)}for(let j=0;j<=N;j++)g.flat(j*P,i*P,RW,RW,0,ASPH,ASPHALT)}
 /* وسطُ الشارع متقطّعٌ، وحافتاه خطٌّ أصفرُ رفيع، وعند كلِّ تقاطعٍ ممرُّ مشاةٍ وخطُّ وقوف */
 for(let i=0;i<=N;i++)for(let j=0;j<N;j++){const c=(j+.5)*P;for(let s=0;s<8;s++){const t=j*P+HF+6+s*7;if(t<(j+1)*P-HF-7){g.flat(t+1.6,i*P,3.4,.2,.02,LINE);g.flat(i*P,t+1.6,.2,3.4,.02,LINE)}}
  for(const s of[-1,1]){g.flat(c,i*P+s*(HF-.42),P-RW-8,.13,.02,EDGE_Y);g.flat(i*P+s*(HF-.42),c,.13,P-RW-8,.02,EDGE_Y)}
  for(const[e,q]of[[j*P+HF+1.9,-1],[(j+1)*P-HF-1.9,1]]){for(let s=-5;s<=5;s++){g.flat(e,i*P+s*1.2,2.5,.62,.022,LINE);g.flat(i*P+s*1.2,e,.62,2.5,.022,LINE)}
   /* خطُّ الوقوف على يمين السائر وحدَه */const w=e-q*2.1;g.flat(w,i*P+q*HF/2,.34,HF-.9,.022,LINE);g.flat(i*P-q*HF/2,w,HF-.9,.34,.022,LINE)}}
 const sun=[.55,.42];const shade3=(x,z,w,d,h)=>{const a=[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],b=a.map(p=>[p[0]+sun[0]*h,p[1]+sun[1]*h]),H=[a[0],a[1],b[1],b[2],b[3],a[3]];for(let i=1;i<5;i++)sh.tri([H[0][0],.21,H[0][1]],[H[i+1][0],.21,H[i+1][1]],[H[i][0],.21,H[i][1]],[0,0,0],[0,1,0])};
 const soft=(x,z,R)=>{for(let i=0;i<9;i++){const a=i/9*6.2832,b=(i+1)/9*6.2832;sh.tri([x,.215,z],[x+Math.cos(b)*R,.215,z+Math.sin(b)*R],[x+Math.cos(a)*R,.215,z+Math.sin(a)*R],[0,0,0],[0,1,0])}};
 const GREEN=['#6CA564','#7DB56C','#5B9560','#8FBF72'].map(hx);
 const tree=(x,z,s=1)=>{g.box(x,.1,z,.3*s,2.2*s,.3*s,TRUNK);const k=pick(GREEN);g.ball(x,3.3*s,z,1.7*s,k,.92,8);g.ball(x+.75*s,2.75*s,z+.45*s,1.2*s,k.map(v=>v*.93),.9,6);soft(x+sun[0]*2.4*s,z+sun[1]*2.4*s,1.7*s)};
 const cypress=(x,z,s=1)=>{g.box(x,.1,z,.24*s,.9*s,.24*s,TRUNK);g.ell(x,3.6*s,z,.78*s,3*s,.78*s,pick(['#3F7A54','#4A8659','#386E4C'].map(hx)),null,6);soft(x+sun[0]*2*s,z+sun[1]*2*s,.9*s)};
 const lamp=(x,z,dx,dz)=>{g.box(x,.18,z,.14,5.6,.14,INKC);g.box(x+dx*.8,5.7,z+dz*.8,dx?1.7:.13,.11,dz?1.7:.13,INKC);g.box(x+dx*1.5,5.58,z+dz*1.5,.5,.12,.5,hx('#FFE9B8'),undefined,LIT)};
 const bed=(x,z,w,d)=>{g.box(x,.18,z,w,.34,d,STONE,GREEN[0]);for(let k=0;k<Math.max(w,d);k++)g.ball(x+(r()-.5)*w*.8,.62,z+(r()-.5)*d*.8,.2,pick(['#F06A3A','#F6C445','#F4F0EA','#C95B8C'].map(hx)),.8,4)};
 /* عمودٌ أثريّ */const column=(x,z,h)=>{g.box(x,.2,z,1.5,.4,1.5,STONE);for(let i=0;i<10;i++){const a=i/10*6.2832,b=(i+1)/10*6.2832,p=(t,R,y)=>[x+Math.cos(t)*R,y,z+Math.sin(t)*R],n=t=>[Math.cos(t),0,Math.sin(t)];g.quad(p(b,.52,.6),p(a,.52,.6),p(a,.43,h),p(b,.43,h),STONE.map(v=>v*(i%2?.95:1)),[n(b),n(a),n(a),n(b)])}g.box(x,h,z,1.35,.45,1.35,STONE)};
 /* مظلّةُ دكّانٍ مخطّطة على وجهٍ من البناء: (x,z) مركزُ الوجه، l طولُه، (dx,dz) إلى الشارع */
 const awning=(x,z,l,dx,dz,c)=>{const n=Math.max(3,Math.round(l/1.3)),q=l/n;for(let k=0;k<n;k++){const t=-l/2+(k+.5)*q,a=dx?[x,z+t]:[x+t,z],p=(o,e,y)=>dx?[a[0]+dx*e,y,a[1]+o]:[a[0]+o,y,a[1]+dz*e],K=k%2?WHITE:c;let f=[p(-q/2,0,3.35),p(q/2,0,3.35),p(q/2,1.5,2.75),p(-q/2,1.5,2.75)];if(cross(sub(f[1],f[0]),sub(f[2],f[0]))[1]<0)f=f.reverse();g.quad(...f,K);const e=[p(-q/2,1.5,2.75),p(q/2,1.5,2.75),p(q/2,1.5,2.5),p(-q/2,1.5,2.5)];const m=[dx,0,dz];g.quad(...(dot(cross(sub(e[1],e[0]),sub(e[2],e[0])),m)<0?e.reverse():e),K,m)}
  dx?g.box(x+dx*.12,3.45,z,.24,.75,l*.9,c.map(v=>v*.9)):g.box(x,3.45,z+dz*.12,l*.9,.75,.24,c.map(v=>v*.9))};
 const balcony=(x,y,z,l,dx,dz,k)=>{dx?g.box(x+dx*.55,y,z,1.1,.16,l,k):g.box(x,y,z+dz*.55,l,.16,1.1,k);dx?g.box(x+dx*1.05,y+.16,z,.07,.85,l,INKC):g.box(x,y+.16,z+dz*1.05,l,.85,.07,INKC)};
 const solids=[],parks=[];let ruin=false;
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){g=new Geo();const cx=(i+.5)*P,cz=(j+.5)*P,park=(i*5+j*3+seed)%7===2;g.box(cx,0,cz,BL,.18,BL,CURB,park?GRASS:WALK);parks.push(park);
  /* الرصيفُ أبيضُ وأسودُ عند الزوايا */
  for(const s of[-1,1])for(const e of[-1,1])for(let k=0;k<5;k++){const t=e*(BL/2-1-k*1.7),K=k%2?INKC:WHITE;g.box(cx+t,.004,cz+s*(BL/2-.06),1.7,.2,.2,K);g.box(cx+s*(BL/2-.06),.004,cz+t,.2,.2,1.7,K)}
  if(park){g.flat(cx,cz,BL-6,3.4,.2,WALK);g.flat(cx,cz,3.4,BL-6,.2,WALK);
   if(!ruin){ruin=true;g.box(cx,.18,cz,19,.5,11,STONE);for(let k=0;k<6;k++){column(cx-7.5+k*3,cz-3.6,8.2);if(k<3)column(cx-7.5+k*3,cz+3.6,k===2?4.4:8.2)}g.box(cx,8.65,cz-3.6,17.2,.9,1.5,STONE);shade3(cx,cz-3.6,17,1.4,9)}
   else{g.box(cx,.18,cz,9,.55,9,STONE,hx('#7FC1DB'),0);g.box(cx,.18,cz,1.3,1.7,1.3,STONE);g.ball(cx,2.2,cz,.75,hx('#BFE3EF'),.8,9);for(const[a,b]of[[-8,-8],[8,-8],[-8,8],[8,8]])bed(cx+a,cz+b,4,1.6)}
   for(let k=0;k<22;k++){const x=cx+(r()-.5)*(BL-7),z=cz+(r()-.5)*(BL-7);if(Math.abs(x-cx)>3&&Math.abs(z-cz)>3&&(Math.abs(x-cx)>11||Math.abs(z-cz)>8))r()<.6?tree(x,z,.8+r()*.5):cypress(x,z,.8+r()*.5)}}
  else{const cols=r()<.5?2:3,rows=r()<.5?2:3,cw=(BL-9)/cols,cd=(BL-9)/rows;for(let a=0;a<cols;a++)for(let b=0;b<rows;b++){const bx=cx-BL/2+4.5+(a+.5)*cw,bz=cz-BL/2+4.5+(b+.5)*cd;if(r()<.09){tree(bx,bz,1.2);bed(bx,bz+4,3.4,1.4);cypress(bx+4,bz,1);continue}
    const w=cw-1.2-r()*2,d=cd-1.2-r()*2,fl=r()<.16?6+(r()*5|0):2+(r()*3|0),h=3.4+fl*3.1,k=pick(WALL),rf=pick(ROOF),trim=k.map(v=>v*.93);g.box(bx,.18,bz,w,h,d,k,rf,1+r()*90);
    /* حافّةُ السطح وحزامُ الطابق الأرضيّ */g.box(bx,h+.18,bz,w+.5,.6,d+.5,trim,rf);g.box(bx,3.5,bz,w+.24,.2,d+.24,trim);
    /* خزّاناتٌ وبيتُ درجٍ */g.box(bx-w*.2,h+.78,bz+d*.15,w*.26,2.1,d*.24,k,rf);for(let q=0;q<2+r()*3;q++)g.box(bx+w*(.1+q*.12),h+.78,bz-d*.22,1.1,1.5,1.1,hx('#F6F6F4'),hx('#DADDE0'));
    if(r()<.4)for(let q=0;q<3;q++)g.box(bx-w*.3+q*1.5,h+1,bz-d*.28,1.2,.08,1.9,hx('#27405E'),undefined,GLASS);
    const face=[];if(b===0)face.push([bx,bz-d/2,w,0,-1]);if(b===rows-1)face.push([bx,bz+d/2,w,0,1]);if(a===0)face.push([bx-w/2,bz,d,-1,0]);if(a===cols-1)face.push([bx+w/2,bz,d,1,0]);
    for(const[x,z,l,dx,dz]of face){awning(x,z,l*.9,dx,dz,pick(SHOP));if(r()<.75){const col=r()<.5?-.24:.24;for(let q=1;q<fl;q++)balcony(x+(dx?0:l*col),3.4+q*3.1+.1,z+(dx?l*col:0),2.6,dx,dz,trim)}}shade3(bx,bz,w,d,h)}
   for(let k=0;k<4;k++){const t=(k+.5)/4*BL-BL/2;for(const s of[-1,1]){if(r()<.6)tree(cx+t,cz+s*(BL/2-1.8),.7);if(r()<.3)(r()<.5?cypress:tree)(cx+s*(BL/2-1.8),cz+t,.62)}}}
  for(const s of[-1,1]){lamp(cx+s*BL*.25,cz-BL/2+.7,0,-1);lamp(cx-BL/2+.7,cz+s*BL*.25,-1,0)}
  solids.push([cx-BL/2,cz-BL/2,cx+BL/2,cz+BL/2]);blocks.push({x:cx,z:cz,g})}
 g=ground;
 /* أعمدةُ الإشارات من المدينة: لكلِّ تقاطعٍ أربعةٌ توضع في أقرب كتلة */
 const post=lightGeo();for(let i=0;i<=N;i++)for(let j=0;j<=N;j++)for(const[x,z]of[[0,-1],[1,0],[0,1],[-1,0]])if(i-x>=0&&j-z>=0&&i-x<=N&&j-z<=N)blocks[Math.min(i,N-1)*N+Math.min(j,N-1)].g.add(post,i*P,j*P,Math.atan2(x,-z));
 /* حولَ الأطراف خضرةٌ وبيوت */
 for(let k=0;k<130;k++){const s=k%4,t=r()*(WORLD+60)-30,o=HF+5+r()*34,x=s===0?-o:s===1?WORLD+o:t,z=s===2?-o:s===3?WORLD+o:t;r()<.45?tree(x,z,1+r()*.7):r()<.5?cypress(x,z,1+r()*.6):g.box(x,-.05,z,8+r()*6,6+r()*10,8+r()*6,pick(WALL),pick(ROOF),1+r()*90)}
 /* تلالٌ بيوتُها فوق بعضها، كما تُرى المدينةُ من شارعها */
 for(let k=0;k<9;k++){const a=k/9*6.2832+.3,R=WORLD*.5+215+r()*60,hx0=mid+Math.cos(a)*R,hz=mid+Math.sin(a)*R,rx=95+r()*40,ry=36+r()*26;g.ell(hx0,-6,hz,rx,ry,rx,hx(k%2?'#B9BE93':'#C9C09C'),null,16);for(let q=0;q<46;q++){const f=a+Math.PI+(r()-.5)*2.4,t=.18+r()*.72,x=hx0+Math.cos(f)*rx*t,z=hz+Math.sin(f)*rx*t,y=-6+ry*Math.sqrt(Math.max(0,1-t*t));g.box(x,y-5,z,8+r()*7,9+r()*7,8+r()*7,pick(WALL),pick(ROOF),1+r()*90)}}
 return{g,sh,blocks,solids,parks}}
/** قبّةُ السماء وغيومُها — تُرسم حول الكاميرا وتتبعها */
function skyGeo(){const g=new Geo(),S=[[-12,'#E9E4D8'],[0,'#F6E3CB'],[6,'#E9E6DC'],[14,'#C6DEEE'],[30,'#93C4E8'],[58,'#66A7DD'],[90,'#5297D4']].map(([a,c])=>[a*Math.PI/180,hx(c)]),R=560,n=28,p=(a,t)=>[Math.cos(a)*Math.cos(t)*R,Math.sin(a)*R,Math.cos(a)*Math.sin(t)*R];
 for(let i=0;i<S.length-1;i++)for(let q=0;q<4;q++){const m=k=>{const f=k/4;return[S[i][0]+(S[i+1][0]-S[i][0])*f,S[i][1].map((v,c)=>v+(S[i+1][1][c]-v)*f)]},[a,ka]=m(q),[b]=m(q+1);for(let j=0;j<n;j++){const t=j/n*6.2832,u=(j+1)/n*6.2832;g.quad(p(a,t),p(a,u),p(b,u),p(b,t),ka,[0,1,0],LIT)}}
 const r=rng3(11);for(let k=0;k<13;k++){const t=k/13*6.2832+r()*.3,a=.2+r()*.26,c=p(a,t),s=1+r()*.9;for(const[dx,dy,q]of[[0,0,15],[-17,-3,11],[16,-3,12],[30,-6,8],[-29,-6,7]])g.ell(c[0]*.96-Math.sin(t)*dx*s,c[1]+dy*s,c[2]*.96+Math.cos(t)*dx*s,q*s,q*.55*s,q*s,hx('#FFFDF8'),LIT,10)}return g}

/* ——— سيّارةُ TAXO: فضيّةٌ انسيابيّة، سقفُها زجاجٌ داكن، ومراياها وخطُّ جانبها برتقاليّان، وضوءُها الخلفيُّ شريطٌ واحد */
const curve=(T,z)=>{let i=0;while(i<T.length-2&&z>T[i+1][0])i++;const a=T[Math.max(0,i-1)],b=T[i],c=T[i+1],d=T[Math.min(T.length-1,i+2)],h=c[0]-b[0],t=clamp3((z-b[0])/h);return b.slice(1).map((v,k)=>{const m0=(c[k+1]-a[k+1])/(c[0]-a[0])*h,m1=(d[k+1]-v)/(d[0]-b[0])*h,t2=t*t,t3=t2*t;return(2*t3-3*t2+1)*v+(t3-2*t2+t)*m0+(3*t2-2*t3)*c[k+1]+(t3-t2)*m1})},clamp3=v=>Math.max(0,Math.min(1,v));
/* z، نصفُ العرض، أعلى، أسفل */
const HULL=[[-2.37,.004,.562,.558],[-2.35,.66,.70,.40],[-2.22,.82,.77,.32],[-1.95,.90,.83,.27],[-1.4,.945,.90,.25],[-.8,.935,.955,.25],[0,.925,.98,.25],[.8,.94,1.0,.25],[1.4,.965,1.035,.26],[1.95,.93,1.05,.30],[2.24,.86,1.02,.37],[2.35,.72,.97,.46],[2.37,.004,.702,.698]];
/* z، نصفُ العرض، أعلى */
const CABIN=[[-1.08,.76,.955],[-.7,.775,1.11],[-.3,.765,1.265],[.1,.74,1.375],[.5,.725,1.415],[.9,.725,1.385],[1.3,.735,1.29],[1.7,.75,1.165],[2.06,.76,1.045]];
/* أدقُّ عند الطرفين حيث الانحناء */const zAt=u=>2.37*(u-.5-Math.cos(Math.PI*u)*.5);
const hull=(z,s,c,out=0)=>{const[w,t,b]=curve(HULL,z),m=(t+b)/2,h=(t-b)/2;return[pw(c,.46)*(w+out)*(s>0?1-.10*s:1),m+pw(s,.62)*(h+out),z]};
function carGeo(col,taxo,tall=1){const g=new Geo(),k=hx(col),SILL=hx('#1A1D23'),GL=hx(taxo?'#0F141C':'#1B2530'),OR=hx('#F26A21'),RED=hx('#E3342A'),TY=hx('#15171B'),HB=hx(taxo?'#C9CED6':'#AEB5BF');
 g.skin(taxo?46:24,taxo?30:18,(u,v)=>hull(zAt(u),Math.sin(v*6.2832),Math.cos(v*6.2832)),(u,v)=>{const s=Math.sin(v*6.2832),z=zAt(u);if(Math.abs(z)>1.96)return[k,PAINT];if(s<-.62)return[SILL,PLAIN];if(taxo&&s<-.44&&Math.abs(z-.05)<.98)return[OR,LIT];if(s<-.44)return[SILL,PLAIN];return[k,PAINT]},u=>[0,.62,zAt(u)*.86]);
 const zc=u=>-1.08+3.14*u;g.skin(taxo?30:16,taxo?24:14,(u,v)=>{const z=zc(u),[w,t]=curve(CABIN,z),a=v*Math.PI,s=Math.sin(a),c=Math.cos(a);return[pw(c,.55)*w*(1-.2*Math.max(0,s)),.90+(t-.90)*pw(s,.6),z]},(u,v)=>{const s=Math.sin(v*Math.PI),z=zc(u);if(z>1.78)return[k,PAINT];if(s>.60&&s<.83&&z>-.62)return[k,PAINT];if(!taxo&&s>=.83&&z>-.1&&z<1.1)return[k,PAINT];if(s<=.6&&Math.abs(z-.42)<.06)return[SILL,PLAIN];return[GL,GLASS]},u=>[0,.7,zc(u)]);
 /* شريطٌ على سطح الجسم: يلفُّ من جانبٍ إلى جانبٍ عبر المقدّمة أو المؤخّرة */
 const band=(z0,z1,s0,s1,K,out,m)=>{const e=z1,n=8,q=[];for(let i=0;i<=n;i++)q.push([z0+(e-z0)*i/n,1]);for(let i=n;i>=0;i--)q.push([z0+(e-z0)*i/n,-1]);const at=([z,x],s)=>{const p=hull(z,s,x*Math.sqrt(1-s*s),out);p[2]+=Math.sign(e)*out*(Math.abs(z)-Math.abs(z0))/Math.abs(e-z0)*1.4;return p};for(let i=0;i<q.length-1;i++){let f=[at(q[i],s0),at(q[i+1],s0),at(q[i+1],s1),at(q[i],s1)];const c=cross(sub(f[1],f[0]),sub(f[2],f[0])),o=[f[0][0]+f[1][0],0,Math.sign(e)*2];if(dot(c,o)<0)f=f.reverse();g.quad(...f,K,null,m)}};
 if(taxo){band(-2.05,-2.35,.30,.44,OR,.012,LIT);band(1.98,2.35,.40,.62,RED,.012,LIT);
  /* TAXO على المؤخّرة */const L=.11,H=.11,y=.64,z=2.40;let x=-.34;const s=(a,b,c,d)=>g.seg([x+a*L,y+b*H],[x+c*L,y+d*H],z,.026,SILL);s(0,1,1,1);s(.5,0,.5,1);x+=.19;s(0,0,.5,1);s(.5,1,1,0);s(.22,.36,.78,.36);x+=.19;s(0,0,1,1);s(0,1,1,0);x+=.19;s(.08,.05,.92,.05);s(.08,.95,.92,.95);s(.05,0,.05,1);s(.95,0,.95,1)}
 else{for(const s of[-1,1])g.box(s*.62,.80,2.31,.38,.11,.1,RED,undefined,LIT)}
 for(const s of[-1,1]){g.ell(s*.70,.665,-2.20,.17,.045,.10,hx('#FFF7E2'),LIT,8);/* المرايا */g.ell(s*1.0,1.0,-.56,.115,.075,.15,taxo?OR:k,PAINT,9);g.box(s*.9,.94,-.54,.16,.04,.08,SILL);
  /* أقواسُ العجلات */for(const z of[-1.42,1.42])g.disc(s*.905,.37,z,0,.445,hx('#0E1013'),s,PLAIN,16)}
 g.box(0,.34,-2.30,1.05,.15,.08,SILL);g.box(0,.33,2.27,1.16,.2,.12,SILL);g.box(0,.445,2.385,.42,.10,.03,hx('#F7F7F4'));
 for(const x of[-.815,.815])for(const z of taxo?[1.42]:[-1.42,1.42])g.wheel(x,.37,z,.37,.23,TY,HB,taxo?OR:HB,taxo?20:10);
 if(col==='#F2C12E')g.box(0,1.40,.5,.6,.2,.24,hx('#FFFDF4'),undefined,LIT);
 if(tall!==1)for(let i=1;i<g.v.length;i+=12)g.v[i]*=tall;return g}
const frontWheel=()=>new Geo().wheel(0,0,0,.37,.23,hx('#15171B'),hx('#C9CED6'),hx('#F26A21'));
/** ظلٌّ ناعمُ الحافّة تحت السيّارة — ثلاثُ حلقاتٍ تتلاشى */
function shadowGeo(){const g=new Geo(),ring=q=>{const w=.78+q*.42,d=2.15+q*.5,o=[];for(let i=0;i<28;i++){const a=i/28*6.2832;o.push([pw(Math.cos(a),.4)*w,.03,pw(Math.sin(a),.4)*d])}return o},A=[.62,.44,.16,0],R=[0,.33,.7,1].map(ring),K=[.06,.05,.09],w=a=>[a,0,-5];for(let i=0;i<28;i++){const j=(i+1)%28;g.tri([0,.03,0],R[0][j],R[0][i],K,[0,1,0],w(A[0]));for(let q=0;q<3;q++)g.quad(R[q][j],R[q+1][j],R[q+1][i],R[q][i],K,[0,1,0],[w(A[q]),w(A[q+1]),w(A[q+1]),w(A[q])])}return g}
/** عمودُ ضوءٍ فوق الهدف يُرى من بعيد، يتلاشى إلى أعلى */
function beamGeo(col){const g=new Geo(),k=hx(col),n=20,p=(a,y)=>[Math.cos(a)*2.5,y,Math.sin(a)*2.5];for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832;for(const[y0,y1,m,q]of[[0,5,.5,.22],[5,16,.22,0]])g.quad(p(b,y0),p(a,y0),p(a,y1),p(b,y1),k,[0,1,0],[[m,0,-5],[m,0,-5],[q,0,-5],[q,0,-5]])}return g}

function personGeo(shirt){const g=new Geo(),s=hx(shirt),sk=hx('#D9A27E');for(const x of[-.13,.13])g.box(x,0,0,.2,.82,.22,hx('#2B3140'));g.box(0,.8,0,.52,.66,.3,s);g.ball(0,1.68,0,.2,sk,1.12,8);g.ball(0,1.76,.03,.215,hx('#33241C'),.8,8);g.box(-.34,.86,0,.14,.56,.16,s);return g}
const armGeo=shirt=>new Geo().box(0,0,0,.14,.62,.16,hx(shirt)).box(0,.6,0,.15,.16,.16,hx('#D9A27E'));
function ringGeo(col){const g=new Geo(),k=hx(col),n=40;for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,p=(t,r,y)=>[Math.cos(t)*r,y,Math.sin(t)*r];g.quad(p(b,2.6,.05),p(a,2.6,.05),p(a,3.2,.05),p(b,3.2,.05),k,[0,1,0]);g.quad(p(a,3.2,.05),p(b,3.2,.05),p(b,3.2,1),p(a,3.2,1),k.map(v=>v*.9+.1),[0,1,0])}return g}
const chevGeo=()=>{const k=hx('#FFFFFF'),g=new Geo();for(const s of[-1,1])g.quad([0,.05,-.9],[0,.05,-.2],[s*1.1,.05,.7],[s*1.1,.05,0],k,[0,1,0]);return g};
const pinGeo=col=>{const g=new Geo(),k=hx(col);g.ball(0,1.2,0,.75,k,1,12);for(let i=0;i<12;i++){const a=i/12*6.283,b=(i+1)/12*6.283;g.tri([Math.cos(b)*.6,.8,Math.sin(b)*.6],[Math.cos(a)*.6,.8,Math.sin(a)*.6],[0,-.6,0],k)}return g};
/* ——— الإشارة: عمودٌ بعد التقاطع وذراعٌ فوق حارتي ورأسٌ كبيرٌ معلَّق — يراه من يقف عند الخطّ ومن يأتي من بعيد. الشكلُ في إطار التقاطع: الأمامُ ‎-z */
const LX=LO,LZ=-(RW/2+1.1),LY=q=>6.62-q*.66,LAMP=['#FF3B2A','#FFB81F','#21D06B'];
const lightGeo=()=>{const g=new Geo(),k=hx('#20242C'),o=-LZ;g.box(o,.1,LZ,.24,7.1,.24,k);g.box((o+LX-.4)/2,6.95,LZ,o-LX+.4,.16,.16,k);g.box(LX,4.86,LZ-.08,1.12,2.42,.1,k);g.quad([LX-.56,4.86,LZ+.04],[LX+.56,4.86,LZ+.04],[LX+.56,7.28,LZ+.04],[LX-.56,7.28,LZ+.04],hx('#F4F1EA'),[0,0,1]);g.box(LX,4.96,LZ+.12,.92,2.2,.34,k);['#5A1A14','#5C4412','#0F4A2A'].forEach((c,q)=>g.ell(LX,LY(q),LZ+.3,.27,.27,.1,hx(c),null,8));return g};
const bulb=(col,q)=>new Geo().ell(LX,LY(q),LZ+.32,.3,.3,.14,hx(col),LIT,10);
const haloGeo=(col,q)=>{const g=new Geo(),k=hx(col),n=20,p=(a,r)=>[LX+Math.cos(a)*r,LY(q)+Math.sin(a)*r,LZ+.5];for(let i=0;i<n;i++)g.tri([LX,LY(q),LZ+.5],p(i/n*6.2832,1.35),p((i+1)/n*6.2832,1.35),k,[0,0,1],[[.62,0,-5],[0,0,-5],[0,0,-5]]);return g};

/** خطُّ الطريق على الشارع: شريطٌ عريضٌ بحافّةٍ بيضاء، يُبنى من نقاط الطريق */
function ribbonGeo(pts,from=0){const g=new Geo(),n=pts.length;if(n-from<2)return g;const at=[];for(let i=from;i<n;i++){const a=pts[Math.max(from,i-1)],b=pts[Math.min(n-1,i+1)],d=unit([b[0]-a[0],0,b[1]-a[1]]);at.push([pts[i][0],pts[i][1],-d[2],d[0]])}const W=hx('#FFFFFF'),K=hx('#6B4FD8'),q=(o,i,y)=>[at[i][0]+at[i][2]*o,y,at[i][1]+at[i][3]*o];for(let i=0;i<at.length-1;i++)for(const[a,b,k,y]of[[-.78,-.58,W,.034],[-.58,.58,K,.034],[.58,.78,W,.034]]){let f=[q(a,i,y),q(b,i,y),q(b,i+1,y),q(a,i+1,y)];g.quad(...(cross(sub(f[1],f[0]),sub(f[2],f[0]))[1]<0?f.reverse():f),k,[0,1,0])}return g}
/* ——— الرسّام */
class Gfx{constructor(cv){this.cv=cv;const gl=this.gl=cv.getContext('webgl',{antialias:true,alpha:false,powerPreference:'low-power'});if(!gl)throw new Error('webgl');
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
 const p=this.p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,`attribute vec3 p,n,c,w;uniform mat4 V,M;uniform vec3 E;varying vec3 C,W,Nn,Q;varying float D,L;void main(){vec4 q=M*vec4(p,1.);gl_Position=V*q;vec3 m=normalize(mat3(M[0].xyz,M[1].xyz,M[2].xyz)*n);Nn=m;L=max(dot(m,normalize(vec3(-.55,.95,-.42))),0.);C=c;W=w;Q=q.xyz-E;D=length(Q);}`));
 gl.attachShader(p,sh(gl.FRAGMENT_SHADER,`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 C,W,Nn,Q;varying float D,L;uniform vec4 T;uniform vec3 F,E;uniform float G;
float h(vec2 v){return fract(sin(dot(v,vec2(12.98,78.23)))*43758.54);}
vec3 env(vec3 d){return d.y>0.?mix(vec3(.97,.92,.85),vec3(.42,.66,.88),smoothstep(0.,.75,d.y)):mix(vec3(.80,.76,.70),vec3(.30,.31,.35),smoothstep(0.,.35,-d.y));}
void main(){
 if(T.a>0.){gl_FragColor=T;return;}
 if(W.z<-4.5){gl_FragColor=vec4(C,W.x);return;}
 if(W.z<-3.5){gl_FragColor=vec4(C,1.);return;}
 vec3 c=C,N=normalize(Nn);float lit=L,ao=1.,gloss=0.;
 if(W.z>.5){vec2 q=vec2(W.x/2.7,(W.y-3.4)/3.1),f=fract(q),i=floor(q);ao=mix(.80,1.,clamp(W.y/7.,0.,1.));
  /* مداميكُ الحجر */c*=.975+.05*h(vec2(floor(W.x/.9+mod(floor(W.y/.45),2.)*.5),floor(W.y/.45)));
  if(W.y>3.5){vec2 a=abs(f-vec2(.5,.47));if(a.x<.23&&a.y<.30){if(a.x<.185&&a.y<.255){float r=h(i+W.z);vec3 g=mix(vec3(.26,.36,.46),vec3(.60,.74,.84),f.y*.9+.2*r);c=r>.84?vec3(1.,.87,.62):g;if(a.x<.012)c=vec3(.93);gloss=.25;ao=1.;}else c=mix(c,vec3(1.),.5);}else if(f.y>.12&&f.y<.17&&a.x<.27)c*=.86;}
  else if(W.y>.35&&W.y<2.75){float k=fract(W.x/3.1);if(k>.07&&k<.93){c=mix(vec3(.18,.24,.30),vec3(.50,.62,.70),W.y/3.2);gloss=.3;ao=1.;}else c*=.9;}}
 else if(W.z<-.5&&W.z>-1.5){vec2 g=Q.xz+E.xz;c*=.965+.05*h(floor(g*6.));}
 vec3 a=mix(vec3(.70,.64,.60),vec3(.80,.88,.98),N.y*.5+.5);vec3 l=c*ao*(a*.76+vec3(1.,.92,.78)*lit*.62);
 if(W.z<-1.5||gloss>0.){vec3 v=normalize(Q),r=reflect(v,N);float fr=pow(1.-max(dot(-v,N),0.),3.);vec3 e=env(r);float s=pow(max(dot(r,normalize(vec3(-.55,.95,-.42))),0.),48.);if(W.z<-2.5)l=mix(c,e,.22+.62*fr)+s*.8;else if(W.z<-1.5)l=l*.74+e*(.10+.40*fr)*mix(vec3(1.),c,.5)+s*.5;else l=mix(l,e,gloss*(.35+fr));}
 l=mix(l,c,G);float k=clamp((D-90.)/520.,0.,1.);l=mix(l,F,k*(1.7-k)*1.05*step(-3.5,W.z));gl_FragColor=vec4(l,1.);}`));
 gl.linkProgram(p);gl.useProgram(p);this.u={};for(const k of['V','M','E','T','F','G'])this.u[k]=gl.getUniformLocation(p,k);this.a=['p','n','c','w'].map(k=>gl.getAttribLocation(p,k));this.a.forEach(i=>gl.enableVertexAttribArray(i));gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);this.sky=hx('#EDE4D6')}
 mesh(g,m){const gl=this.gl,o=m||{b:gl.createBuffer()},d=new Float32Array(g.v);gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.bufferData(gl.ARRAY_BUFFER,d,m?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);o.n=d.length/12;this.last=null;return o}
 begin(V,E){const gl=this.gl,k=this.sky;gl.viewport(0,0,this.cv.width,this.cv.height);gl.clearColor(k[0],k[1],k[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(this.u.V,false,V);gl.uniform3fv(this.u.E,E);gl.uniform3fv(this.u.F,k);gl.uniform4f(this.u.T,0,0,0,0);gl.uniform1f(this.u.G,0);this.last=null}
 draw(m,M,{glow=0,tint=null,both=false,blend=false,depth=true,from=0}={}){if(m.n<=from)return;const gl=this.gl;if(this.last!==m.b){gl.bindBuffer(gl.ARRAY_BUFFER,m.b);this.a.forEach((i,k)=>gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,k*12));this.last=m.b}gl.uniformMatrix4fv(this.u.M,false,M);gl.uniform1f(this.u.G,glow);if(both)gl.disable(gl.CULL_FACE);if(tint)gl.uniform4fv(this.u.T,tint);if(tint||blend){gl.enable(gl.BLEND);gl.depthMask(false)}if(!depth)gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,from,m.n-from);if(tint)gl.uniform4f(this.u.T,0,0,0,0);if(tint||blend)gl.disable(gl.BLEND);gl.depthMask(true);if(both)gl.enable(gl.CULL_FACE)}}
