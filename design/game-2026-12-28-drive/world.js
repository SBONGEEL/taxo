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
/* ——— باني الأشكال: لكلِّ رأسٍ موضعٌ وعمودٌ ولونٌ وإحداثيّا نوافذ */
class Geo{constructor(){this.v=[]}
 tri(a,b,c,k,n,w){if(!n){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=Math.hypot(...n)||1;n=n.map(q=>q/l)}[a,b,c].forEach((q,i)=>this.v.push(q[0],q[1],q[2],n[0],n[1],n[2],k[0],k[1],k[2],w?w[i][0]:-1,w?w[i][1]:-1,w?w[i][2]:0));return this}
 quad(a,b,c,d,k,n,w){this.tri(a,b,c,k,n,w&&[w[0],w[1],w[2]]);return this.tri(a,c,d,k,n,w&&[w[0],w[2],w[3]])}
 /** صندوقٌ من مركز قاعدته؛ `win` بذرةُ نوافذه */
 box(x,y,z,w,h,d,k,top=k,win=0){const X=x-w/2,Y=x+w/2,Z=z-d/2,W=z+d/2,T=y+h;const s=(a,b,l)=>{const q=win?[[0,0,win],[l,0,win],[l,h,win],[0,h,win]]:null;this.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],T,b[1]],[a[0],T,a[1]],k,null,q)};s([X,W],[Y,W],w);s([Y,W],[Y,Z],d);s([Y,Z],[X,Z],w);s([X,Z],[X,W],d);return this.quad([X,T,W],[Y,T,W],[Y,T,Z],[X,T,Z],top)}
 flat(x,z,w,d,y,k){const X=x-w/2,Y=x+w/2,Z=z-d/2,W=z+d/2;return this.quad([X,y,W],[Y,y,W],[Y,y,Z],[X,y,Z],k)}
 /** جسمٌ من مقاطعَ متتاليةٍ على z: كلُّ مقطعٍ [z, نصفُ العرض السفليّ, نصفُ العرض العلويّ, y أسفل, y أعلى, شطفة] */
 loft(S,k,roof,glass){const ring=([z,b,t,y0,y1,c])=>[[-b,y0+c,z],[-b*.98,y0+(y1-y0)*.55,z],[-t,y1-c,z],[-t+c*1.6,y1,z],[t-c*1.6,y1,z],[t,y1-c,z],[b*.98,y0+(y1-y0)*.55,z],[b,y0+c,z],[b-c,y0,z],[-b+c,y0,z]];for(let i=0;i<S.length-1;i++){const A=ring(S[i]),B=ring(S[i+1]);for(let j=0;j<10;j++){const q=(j+1)%10,col=j===3?roof:glass&&j!==8?glass:k;this.quad(B[j],A[j],A[q],B[q],col)}}for(const[s,f]of[[S[0],1],[S.at(-1),0]]){const R=ring(s);for(let j=1;j<9;j++)f?this.tri(R[0],R[j],R[j+1],glass||k):this.tri(R[0],R[j+1],R[j],glass||k)}return this}
 wheel(x,y,z,r,w,k,hub){const n=14;for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,p=(t,q,X)=>[x+X,y+Math.sin(t)*q,z+Math.cos(t)*q],o=w/2;this.quad(p(a,r,-o),p(a,r,o),p(b,r,o),p(b,r,-o),k);for(const s of[-1,1]){const A=p(a,r,o*s),B=p(b,r,o*s),C=[x+o*s,y,z],D=p(a,r*.6,o*s*1.04),E=p(b,r*.6,o*s*1.04),F=[x+o*s*1.04,y,z];s>0?this.tri(C,B,A,k).tri(F,E,D,i%2?hub:hub.map(v=>v*.7)):this.tri(C,A,B,k).tri(F,D,E,i%2?hub:hub.map(v=>v*.7))}}return this}
 ball(x,y,z,r,k,sy=1,n=8){for(let i=0;i<n;i++)for(let j=0;j<n/2;j++){const q=(a,b)=>{const t=b/(n/2)*Math.PI,f=a/n*6.2832;return[x+Math.sin(t)*Math.cos(f)*r,y+Math.cos(t)*r*sy,z+Math.sin(t)*Math.sin(f)*r]};this.quad(q(i+1,j),q(i,j),q(i,j+1),q(i+1,j+1),k)}return this}}

/** المدينة: كتلٌ بأبنيةٍ ودكاكينَ وحدائق، وشوارعُ بخطوطها وممرّاتها وإشاراتها */
function buildCity(seed){const r=rng3(seed),g=new Geo(),sh=new Geo(),pick=a=>a[r()*a.length|0],WALL=['#F3E6D6','#FFD9BE','#F2B48C','#E9EDF2','#D9C7B4','#F7F2EA','#E58A5E','#CBD6DE','#FFF0DC'].map(hx),ROOF=['#C9B6A2','#B7A999','#D8CBBB','#A8705A'].map(hx),SHOP=['#F05A28','#2E8F86','#3E6FA8','#D9A441','#B9524A'].map(hx),ASPH=hx('#4A4E58'),LINE=hx('#F4F1EA'),WALK=hx('#D9D2C6'),CURB=hx('#B9B1A4'),GRASS=hx('#8FBF7E'),SAND=hx('#C9C29A'),TRUNK=hx('#7A5A3E'),INKC=hx('#20242C');
 const mid=WORLD/2;g.flat(mid,mid,WORLD+900,WORLD+900,-.06,SAND);
 for(let i=0;i<=N;i++){g.flat(mid,i*P,WORLD+RW,RW,0,ASPH);g.flat(i*P,mid,RW,WORLD+RW,.004,ASPH)}
 /* خطوطُ الوسط والممرّات */
 for(let i=0;i<=N;i++)for(let j=0;j<N;j++){for(let s=0;s<8;s++){const t=j*P+RW/2+5+s*7;if(t<(j+1)*P-RW/2-4){g.flat(t+1.6,i*P,3.4,.22,.02,LINE);g.flat(i*P,t+1.6,.22,3.4,.02,LINE)}}
  for(const e of[j*P+RW/2+1.8,(j+1)*P-RW/2-1.8])for(let s=-5;s<=5;s++){g.flat(e,i*P+s*1.2,2.4,.62,.022,LINE);g.flat(i*P+s*1.2,e,.62,2.4,.022,LINE)}}
 const sun=[.55,.42];const shade3=(x,z,w,d,h)=>{const a=[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],b=a.map(p=>[p[0]+sun[0]*h,p[1]+sun[1]*h]),H=[a[0],b[1]&&a[1],b[1],b[2],b[3],a[3]];/* هيكلُ المستطيلين المزاحين */for(let i=1;i<5;i++)sh.tri([H[0][0],.21,H[0][1]],[H[i+1][0],.21,H[i+1][1]],[H[i][0],.21,H[i][1]],[0,0,0],[0,1,0])};
 const tree=(x,z,s=1)=>{g.box(x,.18,z,.36*s,2.1*s,.36*s,TRUNK);const k=pick([hx('#6FAE74'),hx('#86C07F'),hx('#5C9C6B')]);g.ball(x,3.3*s+.18,z,1.75*s,k,.95,8);g.ball(x+.7*s,2.7*s+.18,z+.4*s,1.15*s,k.map(v=>v*.93),.9,7);shade3(x,z,2.2*s,2.2*s,2.6*s)};
 const lamp=(x,z,dx,dz)=>{g.box(x,.18,z,.16,5.4,.16,INKC);g.box(x+dx*.8,5.5,z+dz*.8,dx?1.7:.16,.14,dz?1.7:.16,INKC);g.box(x+dx*1.5,5.36,z+dz*1.5,.5,.14,.5,hx('#FFE9B8'))};
 const solids=[];
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){const cx=(i+.5)*P,cz=(j+.5)*P,park=(i*5+j*3+seed)%7===2;g.box(cx,0,cz,BL,.18,BL,CURB,park?GRASS:WALK);
  if(park){g.flat(cx,cz,BL-8,3,.2,WALK);g.flat(cx,cz,3,BL-8,.2,WALK);g.box(cx,.18,cz,9,.5,9,WALL[3],hx('#8CC4DE'));g.box(cx,.18,cz,1.2,1.6,1.2,WALL[3]);for(let k=0;k<26;k++){const x=cx+(r()-.5)*(BL-8),z=cz+(r()-.5)*(BL-8);if(Math.abs(x-cx)>3&&Math.abs(z-cz)>3&&Math.hypot(x-cx,z-cz)>8)tree(x,z,.8+r()*.6)}}
  else{const cols=r()<.5?2:3,rows=r()<.5?2:3,cw=(BL-9)/cols,cd=(BL-9)/rows;for(let a=0;a<cols;a++)for(let b=0;b<rows;b++){if(r()<.07){tree(cx-BL/2+4.5+(a+.5)*cw,cz-BL/2+4.5+(b+.5)*cd,1.2);continue}const w=cw-1.5-r()*2,d=cd-1.5-r()*2,h=(r()<.2?18+r()*16:6+r()*9),x=cx-BL/2+4.5+(a+.5)*cw,z=cz-BL/2+4.5+(b+.5)*cd,k=pick(WALL),rf=pick(ROOF);g.box(x,.18,z,w,h,d,k,rf,1+r()*90);g.box(x,h+.18,z,w+.5,.55,d+.5,k.map(v=>v*.94),rf);g.box(x-w*.2,h+.7,z+d*.15,w*.24,1.8,d*.22,hx('#E9EDF2'),hx('#D3D8DF'));if(r()<.5)g.box(x+w*.24,h+.7,z-d*.2,1.6,2.1,1.6,hx('#EFEFEF'),hx('#C9CED6'));
    const c=pick(SHOP);if(b===0)g.box(x,2.9,z-d/2-.7,w*.86,.22,1.4,c);if(b===rows-1)g.box(x,2.9,z+d/2+.7,w*.86,.22,1.4,c);if(a===0)g.box(x-w/2-.7,2.9,z,1.4,.22,d*.86,c);if(a===cols-1)g.box(x+w/2+.7,2.9,z,1.4,.22,d*.86,c);shade3(x,z,w,d,h)}
   for(let k=0;k<4;k++){const t=(k+.5)/4*BL-BL/2;if(r()<.8)tree(cx+t,cz-BL/2+1.8,.72);if(r()<.8)tree(cx+t,cz+BL/2-1.8,.72)}}
  for(const s of[-1,1]){lamp(cx+s*BL*.25,cz-BL/2+.7,0,-1);lamp(cx-BL/2+.7,cz+s*BL*.25,-1,0)}
  solids.push([cx-BL/2,cz-BL/2,cx+BL/2,cz+BL/2])}
 /* حزامٌ أخضرُ وبيوتٌ خلف الأطراف، فلا تنتهي المدينةُ بحافّة */
 for(let k=0;k<150;k++){const s=k%4,t=r()*(WORLD+60)-30,o=RW/2+5+r()*34,x=s===0?-o:s===1?WORLD+o:t,z=s===2?-o:s===3?WORLD+o:t;r()<.7?tree(x,z,1+r()):g.box(x,0,z,9+r()*6,6+r()*14,9+r()*6,pick(WALL),pick(ROOF),1+r()*90)}
 for(let k=0;k<44;k++){const a=k/44*6.283,R=WORLD*.98+r()*60;g.box(mid+Math.cos(a)*R,-2,mid+Math.sin(a)*R,60+r()*50,16+r()*30,60+r()*50,hx('#B9C6C8').map(v=>v*(.92+r()*.12)))}
 return{g,sh,solids}}
/** سيّارةٌ بمقاطعَ حقيقيّة: غطاءٌ وزجاجٌ مائلٌ وسقفٌ وصندوق — وسيّارةُ TAXO بخطٍّ برتقاليٍّ وعلامةٍ على السقف */
function carGeo(col,taxo){const g=new Geo(),k=hx(col),gl=hx('#1D2430'),ty=hx('#17191E'),hb=hx('#C9CFD8');
 g.loft([[-2.28,.70,.66,.36,.72,.10],[-2.12,.86,.80,.27,.84,.10],[-1.2,.92,.86,.24,.95,.09],[-.5,.93,.88,.24,1.0,.08],[.9,.93,.88,.24,1.02,.08],[1.8,.92,.85,.26,1.0,.09],[2.16,.85,.78,.32,.92,.10],[2.28,.72,.68,.42,.82,.09]],k,k.map(v=>Math.min(1,v*1.05)));
 g.loft([[-.98,.80,.72,.94,.99,.02],[-.28,.80,.62,.95,1.42,.06],[.25,.80,.62,.96,1.46,.06],[1.0,.80,.62,.97,1.42,.06],[1.72,.78,.70,.97,1.02,.02]],k,k,gl);
 for(const s of[-1,1]){g.box(s*.62,.62,-2.27,.38,.13,.06,hx('#FFF6DC'));g.box(s*.62,.70,2.27,.4,.12,.06,hx('#D8362A'));g.box(s*.98,.98,-.62,.16,.12,.2,k)}
 g.box(0,.42,-2.29,.9,.16,.05,gl);g.box(0,.46,2.29,.5,.14,.05,hx('#F4F4F4'));
 if(taxo){for(const s of[-1,1])g.box(s*.935,.55,.1,.02,.13,3.1,hx('#F05A28'));g.box(0,1.46,.36,.72,.20,.26,hx('#F05A28'),hx('#FF8A4C'));g.box(0,1.5,.225,.5,.10,.02,hx('#14161A'));g.box(0,1.5,.495,.5,.10,.02,hx('#14161A'))}
 for(const x of[-.86,.86])for(const z of taxo?[1.38]:[-1.42,1.38])g.wheel(x,.33,z,.33,.22,ty,hb);return g}
const frontWheel=()=>new Geo().wheel(0,0,0,.33,.22,hx('#17191E'),hx('#C9CFD8'));
function personGeo(shirt){const g=new Geo(),s=hx(shirt),sk=hx('#D9A27E');for(const x of[-.13,.13])g.box(x,0,0,.2,.82,.22,hx('#2B3140'));g.box(0,.8,0,.52,.66,.3,s);g.ball(0,1.68,0,.2,sk,1.12,8);g.ball(0,1.76,.03,.215,hx('#33241C'),.8,8);g.box(-.34,.86,0,.14,.56,.16,s);return g}
const armGeo=shirt=>new Geo().box(0,0,0,.14,.62,.16,hx(shirt)).box(0,.6,0,.15,.16,.16,hx('#D9A27E'));
function ringGeo(col){const g=new Geo(),k=hx(col),n=40;for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,p=(t,r,y)=>[Math.cos(t)*r,y,Math.sin(t)*r];g.quad(p(b,2.6,.05),p(a,2.6,.05),p(a,3.2,.05),p(b,3.2,.05),k,[0,1,0]);g.quad(p(a,3.2,.05),p(b,3.2,.05),p(b,3.2,1),p(a,3.2,1),k.map(v=>v*.9+.1),[0,1,0])}return g}
const chevGeo=()=>{const k=hx('#FFB27A'),g=new Geo();for(const s of[-1,1])g.quad([0,.05,-.9],[0,.05,-.2],[s*1.1,.05,.7],[s*1.1,.05,0],k,[0,1,0]);return g};
const pinGeo=col=>{const g=new Geo(),k=hx(col);g.ball(0,1.2,0,.75,k,1,12);for(let i=0;i<12;i++){const a=i/12*6.283,b=(i+1)/12*6.283;g.tri([Math.cos(b)*.6,.8,Math.sin(b)*.6],[Math.cos(a)*.6,.8,Math.sin(a)*.6],[0,-.6,0],k)}return g};
const lightGeo=()=>new Geo().box(0,.18,0,.18,4.6,.18,hx('#20242C')).box(0,4.0,0,.5,1.5,.42,hx('#20242C'));
const bulb=col=>new Geo().ball(0,0,0,.2,hx(col),1,8);

/* ——— الرسّام */
class Gfx{constructor(cv){this.cv=cv;const gl=this.gl=cv.getContext('webgl',{antialias:true,alpha:false,powerPreference:'low-power'});if(!gl)throw new Error('webgl');
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
 const p=this.p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,`attribute vec3 p,n,c,w;uniform mat4 V,M;uniform vec3 E;varying vec3 C,W,Nn;varying float D;varying float L;void main(){vec4 q=M*vec4(p,1.);gl_Position=V*q;vec3 m=normalize(mat3(M[0].xyz,M[1].xyz,M[2].xyz)*n);Nn=m;L=max(dot(m,normalize(vec3(-.55,.95,-.42))),0.);C=c;W=w;D=distance(q.xyz,E);}`));
 gl.attachShader(p,sh(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 C,W,Nn;varying float D,L;uniform vec4 T;uniform vec3 F;uniform float G;float h(vec2 v){return fract(sin(dot(v,vec2(12.98,78.23)))*43758.54);}void main(){vec3 c=C;float glow=G;if(W.z>.5){vec2 q=vec2(W.x/2.7,(W.y-3.4)/3.1);vec2 f=fract(q),i=floor(q);if(W.y>3.5&&f.x>.24&&f.x<.76&&f.y>.16&&f.y<.74){float r=h(i+W.z);vec3 g=mix(vec3(.30,.40,.50),vec3(.62,.74,.82),f.y+.25*r);c=r>.8?vec3(1.,.86,.62):g;}else if(W.y<2.9&&f.x>.1&&f.x<.9&&W.y>.3){c=mix(vec3(.24,.30,.37),c,.18);}}vec3 a=mix(vec3(.62,.56,.56),vec3(.70,.78,.90),Nn.y*.5+.5);vec3 l=c*(a*.72+vec3(1.,.90,.74)*L*.62);l=mix(l,c,glow);float k=clamp((D-70.)/300.,0.,1.);l=mix(l,F,k*k*(3.-2.*k)*.96);gl_FragColor=vec4(mix(l,T.rgb,step(.001,T.a)*1.),T.a>0.?T.a:1.);}`));
 gl.linkProgram(p);gl.useProgram(p);this.u={};for(const k of['V','M','E','T','F','G'])this.u[k]=gl.getUniformLocation(p,k);this.a=['p','n','c','w'].map(k=>gl.getAttribLocation(p,k));this.a.forEach(i=>gl.enableVertexAttribArray(i));gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);this.sky=hx('#F6D9BC')}
 mesh(g){const gl=this.gl,b=gl.createBuffer(),d=new Float32Array(g.v);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);return{b,n:d.length/12}}
 begin(V,E){const gl=this.gl,k=this.sky;gl.viewport(0,0,this.cv.width,this.cv.height);gl.clearColor(k[0],k[1],k[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(this.u.V,false,V);gl.uniform3fv(this.u.E,E);gl.uniform3fv(this.u.F,k);gl.uniform4f(this.u.T,0,0,0,0);gl.uniform1f(this.u.G,0);this.last=null}
 draw(m,M,{glow=0,tint=null,both=false}={}){const gl=this.gl;if(this.last!==m.b){gl.bindBuffer(gl.ARRAY_BUFFER,m.b);this.a.forEach((i,k)=>gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,k*12));this.last=m.b}gl.uniformMatrix4fv(this.u.M,false,M);gl.uniform1f(this.u.G,glow);if(both)gl.disable(gl.CULL_FACE);if(tint){gl.uniform4fv(this.u.T,tint);gl.enable(gl.BLEND)}gl.drawArrays(gl.TRIANGLES,0,m.n);if(tint){gl.uniform4f(this.u.T,0,0,0,0);gl.disable(gl.BLEND)}if(both)gl.enable(gl.CULL_FACE)}}
