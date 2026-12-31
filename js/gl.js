'use strict';
// 외부 라이브러리 없는 소형 WebGL2 렌더러. 월드 좌표: X=동, Y=높이, Z=남
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(f, as, n, z) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); },
  ortho(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, c, u) {
    const z = V3.norm(V3.sub(e, c)), x = V3.norm(V3.cross(u, z)), y = V3.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V3.dot(x, e), -V3.dot(y, e), -V3.dot(z, e), 1]);
  },
};
const V3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

const GLSL_NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec3 bump(vec3 n,vec3 w,float h){vec3 dx=dFdx(w),dy=dFdy(w),r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g);}
`;
// 하늘빛과 안개. 하늘, 안개, 입자가 같은 식을 써서 지평선에서 색이 이어진다
const GLSL_SKY = `
uniform vec3 uSun,uSunC,uAmb,uFogC,uTop,uEye;uniform float uFog,uHb;
vec3 glow(vec3 d){float s=max(dot(d,uSun),0.);return uSunC*(pow(s,5.)*.09+pow(s,32.)*.14);}
vec3 skyc(vec3 d){return mix(uFogC,uTop,pow(clamp(d.y,0.,1.),.5));}
vec3 fog(vec3 c,vec3 w){vec3 d=w-uEye;float l=length(d);d/=l;float a=clamp((w.y-uEye.y)*.016,-12.,12.),g=exp(-clamp((uEye.y-uHb)*.016,-1.,12.))*(abs(a)>.001?(1.-exp(-a))/a:1.);float up=smoothstep(40.,250.,w.y-uEye.y);return mix(c,mix(uFogC,skyc(d),up)+glow(d),1.-exp(-pow(l*uFog*mix(1.,min(g,1.6),mix(.75,.95,up)),1.5)));}
`;
const GLSL_LIGHT = GLSL_SKY + `
vec4 gG=vec4(0.);uniform vec3 uGnd;uniform vec4 uCs;uniform float uFrm,uEk;uniform samplerCube uEnv;uniform float uSnow,uWet,uSoft,uWarm;uniform mat4 uSM[4];uniform vec4 uSR,uSB;uniform int uSN;uniform highp sampler2DShadow uShadow;uniform highp sampler2D uShRaw;uniform sampler2D uDet;uniform vec4 uLP[10];uniform vec3 uLC[10];uniform int uLN;
// 프레임마다 달라지는 고른 잡음. TAA 가 여러 프레임을 섞어 매끈해진다
float ign(){return fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrm*5.588238,vec2(.06711056,.00583715))));}
// 그림자 한 단. 가까운 두 단은 가리는 물체와의 거리를 재서 멀수록 가장자리를 흐린다. 넓게 볼 때는 흐림이 한 칸보다 작아 재지 않는다
float shc(vec3 w,vec3 n,int k){float R=uSR[k],px=1./2048.;vec3 c=(uSM[k]*vec4(w+n*(R*.0016+.012),1.)).xyz*.5+.5;c.z-=(.04+R*.0009)*uSB[k];
 float a=ign()*6.283,r=px*1.7,t=0.;mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));vec2 tl=vec2(float(k&1),float(k>>1));
 const vec2 P[8]=vec2[8](vec2(-.33,-.94),vec2(.94,-.33),vec2(-.81,.41),vec2(.2,.72),vec2(-.35,-.23),vec2(.45,.1),vec2(-.92,-.3),vec2(.65,.75));
 bool sf=uSoft>0.&&k<2&&R<180.;if(sf){float sr=max(uSoft*9./R,px*2.),b=0.,q=0.;for(int i=0;i<5;i++){float z=textureLod(uShRaw,(clamp(c.xy+m*P[i]*sr,.001,.999)+tl)*.5,0.).r;if(z<c.z){b+=z;q++;}}if(q<.5)return 1.;
  r=clamp((c.z-b/q)/uSB[k]*uSoft*.5/R,px*1.3,sr);c.z-=r*R*.5*uSB[k];for(int i=0;i<3;i++)t+=texture(uShadow,vec3((clamp(c.xy+m*P[i+3].yx*r*.6,.001,.999)+tl)*.5,c.z));}
 for(int i=0;i<4;i++)t+=texture(uShadow,vec3((clamp(c.xy+m*P[i]*r,.001,.999)+tl)*.5,c.z));return t/(sf?7.:4.);}
float shadow(vec3 w,vec3 n){for(int k=0;k<uSN;k++){vec3 c=(uSM[k]*vec4(w,1.)).xyz;float e=max(max(abs(c.x),abs(c.y)),abs(c.z));if(e<1.){float s=shc(w,n,k);if(e>.86){float t=smoothstep(.86,.99,e);s=mix(s,k+1<uSN?shc(w,n,k+1):1.,t);}return s;}}return 1.;}
float cloud(vec3 w){if(uCs.x<=0.)return 1.;vec2 p=(w.xz-uSun.xz/max(uSun.y,.25)*w.y+uCs.yz)*uCs.w;return 1.-uCs.x*smoothstep(.47,.60,texture(uDet,p).r*.75+texture(uDet,p*2.7+.4).r*.25);}
// 잎 사이로 새고 잎을 지나 번지는 볕. 그늘진 잎과 숲 바닥이 새까매지지 않게 한다
vec3 leak(float k){return uSunC*vec3(.95,1.,.62)*k*(1.-uCs.x*.5);}
vec3 pts(vec3 a,vec3 n,vec3 w){vec3 s=vec3(0.);for(int i=0;i<uLN;i++){vec3 d=uLP[i].xyz-w;float l2=dot(d,d),r=uLP[i].w;float f=max(0.,1.-l2/(r*r));s+=uLC[i]*f*f*(max(dot(n,d)/sqrt(l2+.01),0.)*.8+.2)/(1.+l2*.06);}return a*s;}
// 둘레빛: 위는 하늘, 아래는 땅에서 되비친 볕, 옆은 해 쪽이 따뜻하고 반대쪽이 푸르다
vec3 ambl(vec3 n){return mix(uGnd,uAmb,smoothstep(-1.,1.,n.y))*(1.+vec3(.24,.06,-.16)*dot(n.xz,uSun.xz)*uWarm);}
// 비치는 풍경. 거칠수록 흐린 단계를 읽는다
vec3 envr(vec3 r,float ro){if(uEk<.5)return mix(uGnd,skyc(r),smoothstep(-.3,.3,r.y));return textureLod(uEnv,r,sqrt(ro)*5.5-.6).rgb;}
vec3 lit(vec3 a,vec3 n,vec3 w,float ro,float me,float ao,float tr){vec3 v=normalize(uEye-w);float nl=dot(n,uSun),d=max(nl,0.),s=1.;if(nl>0.||tr>0.)s=shadow(w,tr>0.?uSun:n)*cloud(w);
 vec3 am=ambl(n)*ao,df=a*(1.-me);vec3 o=df*(am+uSunC*s*(d+tr*(max(-nl,0.)*.55+.22*pow(max(dot(-v,uSun),0.),4.))));
 vec3 h=normalize(v+uSun);float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.),nv=max(dot(n,v),.05),al=ro*ro,q=nh*nh*(al*al-1.)+1.;vec3 f0=mix(vec3(.04),a,me);vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
 vec3 sp=d*F*min(al*al/(3.1416*q*q),60.)*.5/max(mix(2.*d*nv,d+nv,al),.05)*(1.-tr);o+=uSunC*s*sp;
 if(tr<.3){vec3 r=reflect(-v,n);vec4 k=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;vec2 ab=vec2(-1.04,1.04)*a4+k.zw;o+=envr(mix(r,n,ro*ro*.6),ro)*(f0*ab.x+ab.y)*ao*ao*(1.-tr);}
 vec3 su=uSunC*s*(df*(d+tr*(max(-nl,0.)*.55+.22*pow(max(dot(-v,uSun),0.),4.)))+sp);gG=vec4(df,dot(su,vec3(.2126,.7152,.0722)));return o+pts(a,n,w);}
`;
class Renderer {
  constructor(cv) {
    this.cv = cv; const gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: true, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 를 사용할 수 없습니다');
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); this.lights = []; this.shake = 0; this.fade = 1;
    const V = '#version 300 es\nprecision highp float;precision highp int;\n', FS = V + 'in vec2 u;out vec4 o;', vFS = V + 'out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    const objV = sh => V + `layout(location=0)in vec3 p;layout(location=1)in vec3 n0;layout(location=2)in vec4 c;layout(location=3)in vec4 r0;layout(location=4)in vec4 r1;layout(location=5)in vec4 r2;layout(location=6)in vec4 tint;
uniform mat4 uVP;uniform float uTime,uPk;uniform vec3 uTurf,uEye;out vec3 vN,vW,vL,vG;out vec4 vC;out vec4 vT;flat out int vM;
${EXT_VERT}void main(){int m=int(c.a+.5);vec3 P=p,n=n0;vec2 cs=vec2(1.,0.);if(m==51||m==52)roll(m,c.b,tint.w,P,n,cs);else if(m>=40&&m<48&&c.b>=2.){if(c.b<20.)roll(52,floor(c.b)-2.,tint.w,P,n,cs);else roll(0,c.b-20.,tint.w,P,n,cs);}if(m==24)P*=smoothstep(uTurf.z,uTurf.z*.72,length(vec2(r0.w,r2.w)-uTurf.xy));if(m==3){float f=fract(tint.w)*2.;P.xy+=(c.rg*2.-1.)*.15*f;}vec4 q=vec4(P,1.);vec3 w=vec3(dot(r0,q),dot(r1,q),dot(r2,q));
if(m==2||(m>=20&&m<28)){float k=m>=24?c.g*.22:p.y*p.y*.0016+.02*c.r;w.x+=(sin(uTime*1.4+w.x*.35+w.z*.27)+.35*sin(uTime*4.3+w.x*2.1+w.z))*k;w.z+=cos(uTime*1.15+w.x*.3+w.z*.4)*k*.6;}
if(m==17){float k=p.x*.16;w+=vec3(r2.x,0.,r2.z)*0.;w.y+=sin(uTime*5.-p.x*3.)*k*.5;w.z+=sin(uTime*4.2-p.x*2.6)*k;}
vec4 vc=c;if(m==34||m==35){vec3 d=vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n)),s=cross(d,uEye-w);vc.a=c.b;vc.b=max(c.b,length(uEye-w)*uPk*.75);w+=s/max(length(s),1e-5)*(c.r*2.-1.)*vc.b;}
vM=m;vC=vc;vL=p;vG=n;vW=w;vN=vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n));vR0=vec3(r0.x*cs.x+r0.y*cs.y,r0.y*cs.x-r0.x*cs.y,r0.z);vR1=vec3(r1.x*cs.x+r1.y*cs.y,r1.y*cs.x-r1.x*cs.y,r1.z);vR2=vec3(r2.x*cs.x+r2.y*cs.y,r2.y*cs.x-r2.x*cs.y,r2.z);vT=tint;gl_Position=uVP*vec4(w,1.);${sh ? 'gl_Position.z=max(gl_Position.z,-gl_Position.w*.9999);' : ''}}`; // 그림자를 그릴 때는 높이 뜬 비행기도 잘리지 않게 앞면에 붙인다
    const LEAF = `uniform sampler2D uLeaf;vec4 leaf(int m,vec2 q){int i=m-20;vec2 b=vec2(float(i%4),float(i/4)),z=clamp(q,.012,.988);z.y=1.-z.y;return texture(uLeaf,(b+z)/vec2(4.,2.),-.4);}`;
    const CUT = `uniform vec4 uFoc;bool cut(vec3 w){if(uFoc.w>.5)return true;vec3 dv=uFoc.xyz-uEye;float L=length(dv);dv/=L;float t=dot(w-uEye,dv);return L<95.&&t<L-1.&&length(w-uEye-dv*t)<min(2.5+L*.16,8.);}`;
    this.pObj = this.prog(objV(0), V + GLSL_NOISE + GLSL_LIGHT + MEADOW_GLSL + LEAF + CUT + WALL_GLSL + `uniform sampler2D uTex,uCb;uniform vec2 uSize;in vec3 vN,vW,vL,vG;in vec4 vC;in vec4 vT;flat in int vM;flat in vec3 vR0,vR1,vR2;uniform sampler2D uVA,uVN;uniform float uBody,uLv;out vec4 o;
// 줄기를 한 바퀴 도는 자리(0..1). 이음매에서 기울기가 튀지 않는 쪽을 고른다
float around(vec3 g){float a=atan(g.z,g.x)/6.28318,b=fract(a);return fwidth(a)<=fwidth(b)+1e-5?a:b;}
vec2 tri(vec3 g,vec3 l){g=abs(g);return g.y>g.x&&g.y>g.z?l.xz:g.x>g.z?l.zy:l.xy;}
void main(){vec3 n=normalize(vN);int m=vM,k=int(floor(vT.a+.01));vec3 c=vC.rgb;float ro=.85,me=0.,ao=1.,h=0.,fz=0.,tr=0.;vec2 T=vec2(0.);if(k==5&&ign()<fract(vT.a)*2.04)discard;
 if(m==34||m==35){float s=(vC.r*2.-1.)*vC.b,f=max(fwidth(s),1e-5),t=vC.a,a;if(m==34){float u=(fract(vC.g*9.)-.5)/9.,b=min(abs(u-s*.6),abs(u+s*.6));t=mix(.0026,.0045,smoothstep(.003,.012,f));a=max(clamp((t-abs(s))/f+.5,0.,1.)*min(1.,2.*t/f),clamp((.0022-b)/f+.5,0.,1.)*(1.-smoothstep(.003,.012,f)));a=max(a,mix(mix(.75,.36,smoothstep(.02,.07,f)),.07,smoothstep(.12,.7,f))*smoothstep(.006,.02,f)*smoothstep(1.,.2,abs(s)/vC.b));}else a=clamp((t-abs(s))/f+.5,0.,1.)*min(1.,2.*t/f+.12);
  if(a<ign()*.96+.02)discard;vec3 v=normalize(uEye-vW);o=vec4(fog(lit(lin(m==34?vT.rgb*(.8+.4*vn(vW.xz*3.)):vec3(.33,.27,.2)),normalize(v+vec3(0.,.8,0.)),vW,m==34?.6:.9,0.,1.,0.),vW),1.);return;}
 if(m==33){float r=length(vL.xz);if(smoothstep(.9,1.5,r+(vn(vW.xz*3.1)-.5)*.6)>ign()*.96+.02)discard;m=16;}
 if(k==4){o=vec4(c*vT.rgb*vT.rgb*5.,1.);return;}
 if(m>=20&&m<28){if(m<24&&vL.y>1.7&&cut(vW))discard;vec4 t=leaf(m,vC.rg);float a=clamp((t.a*1.25-.5)/max(fwidth(t.a),.08)+.5,0.,1.);if(a<.04+.92*ign())discard;c=lin(t.rgb)*vC.b*vC.b*1.25*(k==5?vT.rgb*vT.rgb:vec3(1.));if(m<24){vec2 e=vec2(.006,0.);float q0=t.g,gx=leaf(m,vC.rg+e.xy).g-q0,gy=leaf(m,vC.rg+e.yx).g-q0;n=normalize(n+(dFdx(vW)*gx+dFdy(vW)*-gy)/max(length(dFdx(vW)),1e-4)*1.6);}if(uSnow>.5&&m<24)c=mix(c,vec3(.72,.76,.82),smoothstep(.55,.95,n.y+vn(vW.xz*3.)*.4-.1)*(m==20?.45:.2));if(m==24){float lu=dot(t.rgb,vec3(.3,.6,.1));vec2 uv=vW.xz/uSize;if(uSnow>.5)c=mix(vec3(.38,.32,.23),vec3(.62,.63,.66),smoothstep(.55,.0,vC.g))*(.5+lu);else c=mix(c,lin(texture(uTex,uv).rgb)*meadow(vW.xz,dryk(vW.xz,texture(uCb,uv).g))*vT.rgb*vT.rgb*clamp(lu*lu*13.,.35,2.4),.78);}float g=m>=24?.45+.55*vC.g:.72+.28*vC.b;if(!gl_FrontFacing&&m<24)n=normalize(n+vec3(0.,.2,0.));o=vec4(fog(lit(c,n,vW,.85,0.,g,m==20?.5:.8)+c*leak(m<24?.15*vC.b:.12),vW),uLv);return;}
 vec2 q=tri(vG,vL);float pd=length(fwidth(q)),D=1.-smoothstep(.002,.02,pd),D2=1.-smoothstep(.01,.09,pd);float g=vn(q*3.)*.6+vn(q*9.)*.4;
 if(m>=50){vec3 t=texture(uVA,vC.rg).rgb,N=(texture(uVN,vC.rg).rgb*255.-128.)/127.;float L=length(N);ao*=clamp((L-.45)/.55,0.,1.)*.9+.1;if(L>.2){N/=L;n=normalize(vec3(dot(vR0,N),dot(vR1,N),dot(vR2,N)));}
  float mx=max(t.r,max(t.g,t.b)),mn=min(t.r,min(t.g,t.b)),pt=m==51?0.:smoothstep(.06,.14,(mx-mn)/max(mx,.05));vec3 dn=fwidth(n);c=t*vT.rgb;
  if(k==2){float a=fb(vL.xz*1.6+vL.y*1.9);c=mix(c,mix(vec3(.78,.80,.81)*(.55+mx*1.1),c,smoothstep(.46,.62,a)*.85+.06),m==51?.1:max(pt,.35));}
  c*=1.+.16*(vn(q*31.)-.5)*D;ro=mix(.44,.56,pt)+.16*vn(q*7.)+.1*(vn(q*37.)-.5)*D;me=mix(m==51?.65:.35,.0,pt);
  if(k<3){float du=smoothstep(1.15,.05,vL.y+uBody+(vn(q*2.3)-.5)*.5)*.5+smoothstep(.6,1.,vG.y)*.12*vn(q*2.);if(m==51)du*=.7;c=mix(c,mix(vec3(.40,.33,.25),vec3(.74,.76,.78),uSnow*.75)*(.45+mx*.9),du*(1.-uWet*.2));ro=mix(ro,.92,du);me*=1.-du;}ro=min(1.,sqrt(ro*ro+min(dot(dn,dn)*.6,.2)));}
 else if(m==1||m==4){c*=vT.rgb;float ly=vL.y+(m==4?1.5:0.);float nn=fb(q*1.3+vL.y);if(k==1){float a=vn(vL.xz*1.35+vL.y*1.1),b=vn(vL.zx*1.25+vL.y*1.2+31.);c=mix(c,c*vec3(.52,.64,.5),smoothstep(.54,.62,a)*.85);c=mix(c,c*vec3(.6,.47,.4),smoothstep(.56,.64,b)*.8);}
  if(k==2){float a=fb(vL.xz*1.6+vL.y*1.9);c=mix(vec3(.80,.82,.83),c,smoothstep(.46,.62,a)*.85+.06);}
  float st=vn(vec2(q.x*9.,q.y*.7))*smoothstep(.45,.8,vn(q*1.1+5.));c*=.84+.22*nn+.1*(vn(q*22.)-.5)*D;c=mix(c,c*vec3(.62,.5,.4),st*.35);
  float ch=smoothstep(.76,.8,vn(q*14.)*.55+vn(q*3.1+2.)*.5)*D2;c=mix(c,vec3(.24,.21,.19),ch*.7);ro=mix(.62,.42,ch);me=ch*.5;h=vn(q*40.)*.0007*D+ch*-.001;
  if(k<3){float du=smoothstep(1.15,.05,ly+(vn(q*2.3)-.5)*.5)*.62+smoothstep(.6,1.,vG.y)*.16*vn(q*2.);c=mix(c,mix(vec3(.40,.33,.25),vec3(.74,.76,.78),uSnow*.75),du*(1.-uWet*.2));ro=mix(ro,.92,du);}}
 else if(m==3){c=vec3(.19,.175,.16)*(vC.b*2.)*(.7+.6*g);c=mix(c,vec3(.34,.27,.2),smoothstep(.35,.75,vn(q*5.))*.55*(1.-uSnow*.5));ro=.5;me=.45;}
 else if(m==5){c*=.8+.4*g;c=mix(c,c*vec3(1.35,.95,.7),smoothstep(.6,.8,vn(q*17.))*.35);ro=.36+.2*vn(q*30.)*D;me=.72;}
 else if(m==6||m==13||m==29){wl(2.,m==13?vec2(q.x,vL.y):m==29?vec2(vL.y,vL.x+vL.z*1.31):q,1.6,m==13?.9:.7,D2*.9+.1,c,T,ro,ao);c*=.98;ro=mix(ro,.62,.3);}
 else if(m==28){float wa=around(vG);vec2 b=abs(vG.y)<.75?vec2(wa*1.8,vL.y+vL.x*.4*step(.35,abs(vG.y))):vec2(vL.x,vL.z);wl(6.,b,.9,1.4,1.,c,T,ro,ao);c*=.82+.3*vn(vec2(vL.y*.9,wa*3.));c=mix(c,c*vec3(.72,.86,.5),smoothstep(.55,.8,vn(vec2(wa*4.+3.,vL.y*.7))*.6+smoothstep(1.8,.0,vL.y)*.35)*(1.-uSnow*.7));}
 else if(m==7){c*=vT.rgb;float f=fb(q*7.),f2=vn(q*vec2(19.,9.));c*=.80+.34*f;wl(7.,q,.11,.7,D,c,T,ro,ao);h=f*.02+f2*.006;ro=.95;fz=1.;c=mix(c,vec3(.36,.29,.21),.16*(1.-uSnow)*vn(q*5.));}
 else if(m==8){c*=.86+.24*vn(q*22.);c=mix(c,vec3(.32,.25,.2),smoothstep(.55,.8,vn(q*13.))*.3);h=vn(q*190.)*.0004*D;ro=.5;tr=.22;}
 else if(m==9){c*=.75+.5*vn(q*25.);h=vn(q*60.)*.0008+vn(q*170.)*.0004;ro=.40+.25*vn(q*21.);}
 else if(m==10){float wa=around(vG),y=vL.y;c*=.90+.14*vn(vec2(wa*5.,y*1.7));c=mix(c,vec3(.74,.62,.52),smoothstep(.55,.8,vn(vec2(wa*3.+9.,y*2.3)))*.22);
  float ln=smoothstep(.70,.80,vn(vec2(wa*7.,y*34.)))*smoothstep(.30,.55,vn(vec2(wa*4.+3.,y*5.))),sc=smoothstep(.78,.86,vn(vec2(wa*4.+1.,y*2.6+4.))+(vn(vec2(wa*22.,y*26.))-.5)*.16),bs=smoothstep(.75,.0,y+(vn(vec2(wa*12.,y*7.))-.5)*1.1)*.8;c=mix(c,vec3(.20,.17,.15),ln*.75*D2);c=mix(c,vec3(.10,.09,.08),max(sc,bs*.9));h=-(ln*.002+sc*.004)+bs*vn(vec2(wa*14.,y*9.))*.010;ro=.72;}
 else if(m==11){vec3 c0=c;wl(0.,q,2.08,1.,1.,c,T,ro,ao);c*=.78+.4*fb(q*.8);c*=mix(1.,.72,smoothstep(.5,.8,vn(vec2(q.x*2.2,q.y*.35)))*.6);}
 else if(m==12){float f=fb(q*.7),s=smoothstep(.53,.57,fb(q*.9+7.)+(vn(q*11.)-.5)*.05)*step(.7,vL.y);vec3 b=vec3(.56,.36,.27);vec2 Tb=vec2(0.);float rb=.85,ab=1.;wl(1.,q,2.6,1.,1.,c,T,ro,ao);if(s>0.){wl(0.,q,2.08,1.,1.,b,Tb,rb,ab);c=mix(c,b,s);T=mix(T,Tb,s);ro=mix(ro,rb,s);ao*=mix(1.,ab*.9,s);}c*=.80+.36*f;h=(1.-s)*.014;c*=mix(vec3(.86,.83,.78),vec3(1.),smoothstep(-.1,1.5,vL.y+(vn(q*1.7)-.5)*.8));c*=1.-.12*smoothstep(.55,.85,vn(vec2(q.x*3.1,q.y*.3+3.)));}
 else if(m==14){vec2 b=vec2(abs(vG.x)>abs(vG.z)?vL.z:vL.x,vL.y*1.45);wl(3.,b,1.92,1.2,1.,c,T,ro,ao);c=mix(c,vec3(.25,.29,.14),smoothstep(.55,.75,fb(q*.9))*.45*(1.-uSnow));}
 else if(m==15){vec2 b=vec2(abs(vG.x)>abs(vG.z)?vL.z:vL.x,vL.y*1.45);wl(4.,b,2.,1.,1.,c,T,ro,ao);float ru=smoothstep(.47,.66,fb(b*.55+3.)*.75+fb(b*vec2(5.,.7))*.28);c=mix(c*(.85+.25*fb(b*1.3)),vec3(.36,.20,.12)*(.6+.8*fb(b*4.)),ru*.8);me=.45*(1.-ru);ro=mix(.42,.9,ru);}
 else if(m==16){float f=fb(q*4.);c*=.6+.8*f;h=f*.05+vn(q*20.)*.008;ro=.97;}
 else if(m==17){c*=vT.rgb;c*=.85+.3*vn(vL.xy*3.);ro=.9;if(!gl_FrontFacing)n=-n;}
 else if(m==18){float t=vn(floor(vL.xy+vL.zz)+3.);c=vec3(.030,.038,.042);n=normalize(n+vec3(vn(q*2.3)-.5,vn(q*2.1+7.)-.5,vn(q*2.7+3.)-.5)*.05);ro=.05+.12*t;}
 else if(m==19){vec2 b=vec2(abs(vG.x)>abs(vG.z)?vL.z:vL.x,vL.y*1.45);wl(5.,b,2.3,1.2,1.,c,T,ro,ao);c*=.82+.36*fb(b*vec2(1.9,.8));c=mix(c,c*vec3(.62,.72,.5),smoothstep(.5,.75,fb(q*.6+4.))*.6);}
 else{c*=.86+.28*g;if(m==0&&k==0&&vT.r!=1.)c*=1.;}
 if(k==5&&m<50&&m!=1&&m!=4&&m!=7)c*=mix(vec3(1.),vT.rgb,.6);
 c=lin(c);if(pd>3.*length(fwidth(vL)))h=0.;if(h!=0.)n=bump(n,vW,h);if(T!=vec2(0.)){vec3 g=abs(vG),N=g.y>g.x&&g.y>g.z&&(m<14||m>19||m==16)?vec3(T.x,0.,T.y):g.x>g.z?vec3(0.,T.y,T.x):vec3(T.x,T.y,0.);n=normalize(n+vec3(dot(vR0,N),dot(vR1,N),dot(vR2,N)));}
 if(k==3){vec3 c0=c;float z=fb(q*1.6);c=mix(vec3(.012,.011,.01),vec3(.10,.036,.014),smoothstep(.45,.7,z));c+=vec3(.05)*smoothstep(.62,.75,vn(q*4.));if(m>=50)c=mix(c*.75,vec3(.8,.72,.66)*dot(c0,vec3(.16)),.5);ro=.95;me=0.;}
 if(uSnow>.5&&k==5)c=mix(c,vec3(.70,.74,.80),smoothstep(.35,.7,n.y+g*.3-.12));
 if(uSnow>.5&&k<3&&m!=8&&m!=16)c=mix(c,vec3(.68,.72,.78),smoothstep(.75,1.,vG.y)*smoothstep(.45,.65,vn(q*2.4))*.55);
 if(uWet>.5){ro*=.55;c*=.75;}
 ao*=mix(.62,1.,smoothstep(0.,.7,vL.y+(k>=5||m==4||(m>=7&&m<=9)?1.:0.)));if(m==3)ao*=.8;vec3 L=lit(c,n,vW,ro,me,ao,tr);if(fz>0.)L+=c*ambl(n)*pow(1.-max(dot(n,normalize(uEye-vW)),0.),3.)*.9*ao;if(m==28||m==10)L+=c*leak(.12); // 모직의 보풀은 가장자리가 밝다
 o=vec4(fog(L,vW),uLv);}`);
    this.pObjS = this.prog(objV(1), V + LEAF + `uniform vec3 uEye;` + `in vec4 vC;flat in int vM;out vec4 o;void main(){if(vM>=20&&vM<28&&leaf(vM,vC.rg).a<.42)discard;if(vM>=30&&vM<50)discard;o=vec4(1.);}`);
    this.pDec = this.prog(objV(0), V + GLSL_NOISE + GLSL_LIGHT + `in vec3 vW,vN;in vec4 vC,vT;flat in int vM;out vec4 o;void main(){vec2 q=vC.rg;float a;vec3 c=lin(vT.rgb);if(vM==30){float z=abs(q.y-.5)*2.;float tr=smoothstep(1.,.95,z)*smoothstep(1.-vT.a*2.,1.-vT.a*2.+.05,z);float st=.6+.4*step(.45,fract(vW.x*3.3+vW.z*3.3));a=tr*st*(.5+.5*vn(vW.xz*3.))*.62;}else{vec2 p=q*2.-1.;float d=length(p);vec2 e=p/max(d,.001);float s=vT.a*31.,r=vn(e*2.3+s)*.5+vn(e*7.+s*2.)*.35+vn(e*17.+s)*.15,n=vn(vW.xz*2.3)*.6+vn(vW.xz*7.)*.4;a=smoothstep(1.02,.52,d+(r-.45)*.8)*(.7+.3*n);float k=smoothstep(.86,.48,d+(r-.5)*.5+(n-.5)*.3);c=mix(c,vec3(.012,.010,.009),k*.8);float g=smoothstep(.70,.80,vn(vW.xz*4.7+s))*smoothstep(1.,.45,d);c=mix(c,c*1.7,g*(1.-k));a=max(a*.92,g*.8)*smoothstep(.98,.72,d);}if(a<.01)discard;o=vec4(fog(lit(c,normalize(vN),vW,.95,0.,1.,0.),vW)*a,a);}`);
    this.pHit = this.prog(objV(0), V + GLSL_NOISE + GLSL_LIGHT + HIT_GLSL);
    const terV = V + `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 e;uniform mat4 uVP;out vec3 vN,vW,vE;void main(){vN=n;vW=p;vE=e;gl_Position=uVP*vec4(p,1.);}`;
    this.pTer = this.prog(terV, V + GLSL_NOISE + GLSL_LIGHT + TER_GLSL);
    this.pTerS = this.prog(terV, V + 'out vec4 o;void main(){o=vec4(1.);}');
    this.pWat = this.prog(terV, V + GLSL_NOISE + GLSL_LIGHT + WAT_GLSL);
    this.pSky = this.prog(V + `out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p;gl_Position=vec4(p,.99999,1.);}`, V + GLSL_NOISE + 'vec4 gG=vec4(0.);' + GLSL_SKY + `in vec2 u;out vec4 o;uniform vec3 uF,uR,uU;uniform float uCloud,uTime,uNight,uDisc;
float dn(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.;a*=.5;}return s;}
void main(){vec3 d=normalize(uF+uR*u.x+uU*u.y);float h=max(d.y,0.),s=max(dot(d,uSun),0.);vec3 c=skyc(d)+glow(d);float disc=smoothstep(.99965,.9999,s);
 if(uNight>.5&&d.y>.02){vec2 g=floor(d.xz/(d.y+.4)*240.);c+=step(.9965,h21(g))*.35*h21(g+7.);}
 if(d.y>.01){vec2 p=d.xz/(d.y+.1)*.85+uTime*.0035;float n=dn(p),w=dn(p+uSun.xz*.09);float k=smoothstep(.72-uCloud*.42,.95-uCloud*.38,n+.12),l=clamp(.62+(n-w)*3.2,0.,1.);vec3 lt=uAmb*.75+uSunC*.42*l+uSunC*pow(s,12.)*.9*(1.-k*.8);vec3 dk=uFogC*.62+uAmb*.1;c=mix(c,mix(dk,lt,l),k*smoothstep(.01,.16,d.y)*.94);disc*=1.-k;}
 c+=uSunC*disc*22.*uDisc;o=vec4(c,1.);}`);
    this.pPart = this.prog(V + GLSL_SKY + FX_DRAW_V, V + GLSL_NOISE + GLSL_SKY + FX_DRAW_F);
    // 후처리
    this.pAO = this.prog(vFS, FS + GLSL_NOISE + `uniform sampler2D uDep;uniform vec2 uNF,uPx,uTan;uniform float uFrm;float ld(vec2 p){float z=texture(uDep,p).r;return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}vec3 vp(vec2 p){float z=ld(p);return vec3((p*2.-1.)*uTan*z,z);}
void main(){vec3 P=vp(u);if(P.z>420.){o=vec4(1.);return;}vec3 r=vp(u+vec2(uPx.x,0.))-P,l=P-vp(u-vec2(uPx.x,0.)),t=vp(u+vec2(0.,uPx.y))-P,b=P-vp(u-vec2(0.,uPx.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));if(n.z>0.)n=-n;float R=clamp(P.z*.03,.22,2.2),a=h21(gl_FragCoord.xy+uFrm*7.3)*6.28,s=0.;
 for(int i=0;i<12;i++){float q=(float(i)+.5)/12.;float g=a+float(i)*2.4;vec2 off=vec2(cos(g),sin(g))*q*R/(P.z*uTan);vec3 d=vp(u+off)-P;float L=length(d);s+=max(dot(n,d)/(L+.001)-.12,0.)*smoothstep(R*1.8,R*.3,L);}o=vec4(vec3(clamp(1.-s/12.*2.3,0.,1.)),1.);}`);
    this.pMul = this.prog(vFS, FS + `uniform sampler2D uA;uniform vec2 uPx;void main(){float s=0.;for(int y=-1;y<3;y++)for(int x=-1;x<3;x++)s+=texture(uA,u+(vec2(x,y)-.5)*uPx).r;o=vec4(vec3(s/16.),1.);}`);
    this.pDn = this.prog(vFS, FS + `uniform sampler2D uA;uniform vec2 uPx;uniform float uT;void main(){vec3 c=texture(uA,u).rgb*4.;for(int i=0;i<4;i++)c+=texture(uA,u+(vec2(i&1,i>>1)*2.-1.)*uPx).rgb;c/=8.;c=min(c,vec3(24.));if(uT>0.){float l=max(c.r,max(c.g,c.b));c*=max(l-uT,0.)/max(l,.001);}o=vec4(c,1.);}`);
    this.pUp = this.prog(vFS, FS + `uniform sampler2D uA;uniform vec2 uPx;uniform float uT;void main(){vec3 c=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)c+=texture(uA,u+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.*uT,1.);}`);
    this.pRay = this.prog(vFS, FS + GLSL_NOISE + `uniform sampler2D uDep,uA;uniform vec3 uS;void main(){vec2 d=(uS.xy-u)/24.,p=u+d*h21(gl_FragCoord.xy);float s=0.,w=1.;for(int i=0;i<24;i++){float z=texture(uDep,p).r;s+=(z>=.9999?1.:0.)*w*min(dot(texture(uA,p).rgb,vec3(.33)),3.);w*=.955;p+=d;}float a=length((uS.xy-u)*vec2(1.6,1.));o=vec4(vec3(s/24.*uS.z*smoothstep(1.3,.0,a)),1.);}`);
    this.pPack = this.prog(vFS, V + PACK_GLSL);
    this.pTaa = this.prog(vFS, FS + TAA_GLSL);
    this.pFin = this.prog(vFS, FS + GLSL_NOISE + `uniform sampler2D uA,uB,uC;uniform vec2 uPx;uniform vec4 uG;uniform vec3 uTn;uniform float uTime,uRayK,uFade;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture(uA,u).rgb;vec3 s=vec3(0.);for(int i=0;i<4;i++)s+=min(texture(uA,u+(vec2(i&1,i>>1)*2.-1.)*uPx*.7).rgb,8.);c=max(mix(c,c+(min(c,8.)-s*.25)*.5,uG.w),0.);c+=texture(uB,u).rgb*uG.y;c+=texture(uC,u).r*uTn*uRayK;c=aces(c*uG.x);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,uG.z);c=mix(c,c*c*(3.-2.*c),.12);c=mix(c,c*mix(vec3(.93,.98,1.06),vec3(1.05,1.01,.93),l),.6);vec2 q=u-.5;c*=1.-dot(q,q)*.42;c+=(h21(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.018;o=vec4(c*uFade,1.);}`);
    // 그림자 맵 (2048 네 장을 바둑판으로)
    this.sm = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sm); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 4096, 4096);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.smR = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.NONE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(this.smR, k, v); gl.bindSampler(13, this.smR); this.SMs = new Float32Array(64); this.sr = [1, 1, 1, 1]; this.sb = [1, 1, 1, 1]; this.sc = []; this.fr = 0;
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sm, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.smK = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.smK); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 4096); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    this.fbK = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbK); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.smK, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.pKeep = this.prog(vFS, V + `uniform highp sampler2D uD;uniform ivec2 uO;void main(){gl_FragDepth=texelFetch(uD,ivec2(gl_FragCoord.xy)+uO,0).r;}`);
    this.pb = gl.createBuffer(); this.pv = gl.createVertexArray(); gl.bindVertexArray(this.pv); gl.bindBuffer(gl.ARRAY_BUFFER, this.pb);
    [[0, 4, 0], [1, 4, 16], [2, 4, 32], [3, 4, 48]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 64, o); gl.vertexAttribDivisor(l, 1); });
    gl.bindVertexArray(null); this.sky0 = gl.createVertexArray();
    this.dyn = []; this.stat = []; this.q = 2; this.near = .5; this.atlas(detailTex(), 'detT'); Terra.bake(this); this.grove = new Grove(this); this.env3 = new Mirror(this); this.fxa = new FxArt(this); this.rw = cv.width; this.rh = cv.height; this.ready = Gpu.open(this).then(g => { this.gp = g; this.gpOn = undefined; return g; });
  }
  // 빛을 셈하는 셰이더는 바탕색과 볕의 몫을 둘째 그림에도 적는다. js/gpu.js 가 되비친 빛과 맞닿은 그림자를 셈할 때 쓴다
  prog(v, f) {
    if (f.includes('vec4 gG=') && f.includes('out vec4 o;') && f.includes('void main(){')) f = f.replace('out vec4 o;', 'layout(location=0)out vec4 o;layout(location=1)out vec4 oG;').replace('void main(){', 'void main0(){') + 'void main(){gG=vec4(0.);main0();oG=vec4(sqrt(clamp(gG.rgb,0.,1.)),clamp(gG.a/max(dot(o.rgb,vec3(.2126,.7152,.0722)),1e-4),0.,1.));}';
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) + s.split('\n').map((l, i) => i + 1 + ':' + l).join('\n').slice(0, 3000)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  // 정점 10 float: pos3 normal3 color3 재질(1=도색가능, 2=바람)
  mesh(arr) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return { b, n: arr.length / 10 }; }
  batch(mesh, stat) {
    const gl = this.gl, B = { m: mesh, d: new Float32Array(16 * 16), n: 0, vao: gl.createVertexArray(), ib: gl.createBuffer(), dirty: 1, hide: 0, cast: 1, id: this.bn = (this.bn || 0) + 1, ver: 0 };
    gl.bindVertexArray(B.vao); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.b);
    [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
    gl.bindBuffer(gl.ARRAY_BUFFER, B.ib); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindVertexArray(null); (stat ? this.stat : this.dyn).push(B); return B;
  }
  remesh(B, arr) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, B.m.b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); B.m.n = arr.length / 10; B.ver++; }
  drop(B) { const gl = this.gl; for (const L of [this.dyn, this.stat]) { const i = L.indexOf(B); if (i >= 0) L.splice(i, 1); } gl.deleteVertexArray(B.vao); gl.deleteBuffer(B.ib); gl.deleteBuffer(B.m.b); }
  clearStatic() { const gl = this.gl; for (const B of this.stat) { gl.deleteVertexArray(B.vao); gl.deleteBuffer(B.ib); if (B.own) gl.deleteBuffer(B.m.b); } this.stat = []; }
  // f,u,r: 기저 벡터(전방, 위, 오른쪽)
  put(B, x, y, z, f, u, r, s, t) {
    if (B.n * 16 + 16 > B.d.length) { const q = new Float32Array(B.d.length * 2); q.set(B.d); B.d = q; }
    const d = B.d; let i = B.n++ * 16; for (let k = 0; k < 3; k++) { d[i++] = f[k] * s; d[i++] = u[k] * s; d[i++] = r[k] * s; d[i++] = k === 0 ? x : k === 1 ? y : z; }
    d[i++] = t[0]; d[i++] = t[1]; d[i++] = t[2]; d[i] = t[3]; B.dirty = 1;
  }
  putYaw(B, x, y, z, a, s, t) { const c = Math.cos(a), q = Math.sin(a); this.put(B, x, y, z, [c, 0, q], [0, 1, 0], [-q, 0, c], s, t); }

  setMap(map, texCv, env) {
    const gl = this.gl; this.env = env; this.map = map; this.dig = null; this.dugs = []; this.sc = []; this.pvp = null; this.env3.reset();
    if (this.ter) { for (const k of ['ter', 'out', 'wat']) if (this[k]) { gl.deleteVertexArray(this[k].vao); this[k].bs.forEach(b => gl.deleteBuffer(b)); this[k] = null; } gl.deleteTexture(this.tex); }
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, texCv.raw || texCv); texCv.raw = null; gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    const W = map.W, H = map.H, hg = (x, y) => { const cx = clamp(x, 0, W), cy = clamp(y, 0, H), d = Math.hypot(x - cx, y - cy); return map.rawH(cx, cy) + (d > 0 ? smooth(0, 260, d) * (fbm(x / 170, y / 170, map.p.seed + 77) * 40 - 8) + smooth(250, 1100, d) * fbm(x / 480, y / 480, map.p.seed + 78, 2) * 55 : 0); };
    const hf = (x, y) => this.dig ? hg(x, y) + this.dig(x, y) : hg(x, y); this.hf = hf; this.hg = hg; let hb = 0; // hf: 화면의 땅 높이, hg: 참호를 파기 전의 높이
     for (const v of map.vh) hb += v; this.hb = hb / map.vh.length;
    const G = map.line ? 2 : 4; this.ter = this.grid(0, 0, W / G, H / G, G, hf); Object.assign(this.ter, { G, nx: Math.round(W / G), ny: Math.round(H / G) }); const M = Terra.M; this.out = this.grid(-M, -M, (W + 2 * M) / 16, (H + 2 * M) / 16, 16, (x, y) => hf(x, y) - (x > 0 && y > 0 && x < W && y < H ? 1.2 : 0), (x, y) => x >= 16 && y >= 16 && x < W - 32 && y < H - 32);
    this.lows(map); this.wat = Terra.water(this, map); Terra.setMap(this, map, env);
  }
  grid(x0, y0, nx, ny, st, hf, skip) {
    nx = Math.round(nx); ny = Math.round(ny); const v = new Float32Array((nx + 1) * (ny + 1) * 6), ix = []; let q = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st, y = y0 + j * st, e = st * .75, dx = hf(x + e, y) - hf(x - e, y), dz = hf(x, y + e) - hf(x, y - e), n = V3.norm([-dx, 2 * e, -dz]); v[q++] = x; v[q++] = hf(x, y); v[q++] = y; v[q++] = n[0]; v[q++] = n[1]; v[q++] = n[2]; }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (skip && skip(x0 + i * st, y0 + j * st)) continue; const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + nx + 1, a + 1, a + nx + 2); }
    return this.vmesh(v, ix);
  }
  // 참호의 조각들. 보이는 구역만 그리고, 멀거나 먼 그림자면(lo) 50cm 간격의 성긴 것을 쓴다
  drawDug(lo) {
    if (!this.dugs.length) return; const gl = this.gl, F = this.planes(this.VP), e = this.eye; for (const m of this.dugs) { const c = m.c; if (F.some(p => p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -c[3])) continue; const q = lo || this.rf || Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) * this.zk > 230; gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, q ? m.n1 : m.n0, gl.UNSIGNED_INT, q ? m.n0 * 4 : 0); }
  }
  vmesh(v, ix, w = 6) {
    const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer(), e = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v instanceof Float32Array ? v : new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, w * 4, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, w * 4, 12); if (w > 6) { gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, w * 4, 24); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length, bs: [b, e] };
  }
  camera(c) { // {x,y,yaw,pitch,dist}
    const w = this.rw, h = this.rh, cp = Math.cos(c.pitch), g = this.hf(c.x, c.y) + (c.h ?? 1.4), d = [Math.cos(c.yaw) * cp, -Math.sin(c.pitch), Math.sin(c.yaw) * cp];
    const e = [c.x - d[0] * c.dist, g - d[1] * c.dist, c.y - d[2] * c.dist]; const mn = this.hf(e[0], e[2]) + (c.lo ?? 1.6); let look = [c.x, g, c.y]; const bl = this.map && this.map.bldAt && e[0] > 0 && e[2] > 0 && e[0] < this.map.W && e[2] < this.map.H ? this.map.bldAt(e[0], e[2]) : null, up = bl ? Math.max(0, bl.z + bl.fl * 3.1 + 2.2 - e[1]) : 0; this.lift = (this.lift || 0) + (up - (this.lift || 0)) * .16; if (this.lift > .02) e[1] += this.lift; if (e[1] < mn) { look = V3.add(look, [0, (mn - e[1]) * .6, 0]); e[1] = mn; }
    if (this.shake > .002) { const k = this.shake, q = performance.now() / 1000, j = [Math.sin(q * 61) * k, Math.sin(q * 73 + 1) * k, Math.sin(q * 67 + 2) * k]; e[0] += j[0]; e[1] += Math.abs(j[1]); e[2] += j[2]; look = V3.add(look, V3.mul(j, .4)); }
    this.near = c.near ?? clamp(c.dist * .02, .25, 1.2); this.eye = e; this.V = M4.look(e, look, [0, 1, 0]); this.zk = 1 / (c.zm || 1); this.fov = c.fov ? c.fov * DEG : 2 * Math.atan(Math.tan(22.5 * DEG) * this.zk); /* zm: 광학 배율. zk: 배율만큼 가깝게 보이는 거리의 비 */ const pr = M4.persp(this.fov, w / h, this.near, 3200); pr[8] = -(c.sx || 0); pr[9] = -(c.sy || 0); this.VP = M4.mul(pr, this.V);
    this.R = [this.V[0], this.V[4], this.V[8]]; this.U = [this.V[1], this.V[5], this.V[9]]; this.F = [-this.V[2], -this.V[6], -this.V[10]]; this.cam = c;
  }
  project(x, y, z) { const m = this.VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w < .5) return null; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * this.cw, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * this.ch, w]; }
  ray(sx, sy) { const t = Math.tan(this.fov / 2), a = this.cw / this.ch, x = (sx / this.cw * 2 - 1) * t * a, y = (1 - sy / this.ch * 2) * t; return V3.norm(V3.add(this.F, V3.add(V3.mul(this.R, x), V3.mul(this.U, y)))); }
  pick(sx, sy) {
    const d = this.ray(sx, sy), e = this.eye; let t = 1, p = 0;
    while (t < 3000) { const x = e[0] + d[0] * t, y = e[1] + d[1] * t, z = e[2] + d[2] * t; if (y < this.hf(x, z)) { let a = p, b = t; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; e[1] + d[1] * m < this.hf(e[0] + d[0] * m, e[2] + d[2] * m) ? b = m : a = m; } return [e[0] + d[0] * b, e[2] + d[2] * b]; } p = t; t += Math.max(.6, (y - this.hf(x, z)) * .35); }
    return null;
  }
  setU(P, tm) {
    const gl = this.gl, u = P.u, E = this.env, l = E.lin || (E.lin = this.linEnv(E)); gl.useProgram(P.p); this.cur = P; this.cx = null; if (u.uVA) { gl.uniform1i(u.uVA, 8); gl.uniform1i(u.uVN, 9); } const f3 = (k, v) => { if (u[k]) gl.uniform3fv(u[k], v); }, f1 = (k, v) => { if (u[k]) gl.uniform1f(u[k], v); };
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, this.VP); f3('uSun', E.sun); f3('uSunC', l.sun); f3('uAmb', l.amb); f3('uGnd', l.gnd); f3('uFogC', l.fog); f3('uTop', l.top); f1('uFog', this.nf ? 0 : E.fog * (this.fogK ?? 1)); f1('uHb', this.hb); f3('uEye', this.eye); f1('uPk', 2 * Math.tan(this.fov / 2) / this.rh); f1('uTime', tm % 5000); f1('uFrm', this.fr % 64); if (u.uEnv) this.env3.bind(u); f1('uSnow', E.snow); f1('uWet', E.wet);
    if (u['uSM[0]']) { gl.uniformMatrix4fv(u['uSM[0]'], false, this.SMs); gl.uniform4fv(u.uSR, this.sr); gl.uniform4fv(u.uSB, this.sb); gl.uniform1i(u.uSN, this.q > 0 ? 4 : 2); f1('uSoft', this.q > 1 ? E.soft : 0); f1('uWarm', E.warm); if (u.uCs) gl.uniform4f(u.uCs, this.q > 0 ? E.cs : 0, -tm * 3.2 % 1600, -tm * 1.4 % 1600, 1 / 1600); } if (u.uShadow) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sm); gl.uniform1i(u.uShadow, 1); if (u.uShRaw) { gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, this.sm); gl.uniform1i(u.uShRaw, 13); } }
    if (u.uLeaf) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.leafT); gl.uniform1i(u.uLeaf, 2); } if (u.uDet) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.detT); gl.uniform1i(u.uDet, 3); }
    if (u.uLN) { const n = Math.min(10, this.lights.length); gl.uniform1i(u.uLN, n); if (n) { const p = new Float32Array(40), c = new Float32Array(30); for (let i = 0; i < n; i++) { p.set(this.lights[i].p, i * 4); p[i * 4 + 3] = this.lights[i].r; c.set(this.lights[i].c, i * 3); } gl.uniform4fv(u['uLP[0]'], p); gl.uniform3fv(u['uLC[0]'], c); } }
    if (u.uFoc) gl.uniform4f(u.uFoc, this.cam.x, this.hf(this.cam.x, this.cam.y) + 1.2, this.cam.y, this.noTree ? 1 : 0); f3('uR', this.R); f3('uU', this.U); f3('uF', this.F); if (u.uNF) gl.uniform2f(u.uNF, this.near, 3200); if (u.uTan) gl.uniform2f(u.uTan, Math.tan(this.fov / 2) * this.cw / this.ch, Math.tan(this.fov / 2));
  }
  // 땅에서 되비치는 빛에는 햇빛 몫도 넣는다. 그래서 그늘진 벽과 처마 밑이 새까매지지 않는다
  linEnv(E) { const p = (c, k) => c.map(v => Math.pow(v, 2.2) * k), d = E.sunC[1] < .3, a = p(E.amb, d ? 2.6 : 3.5), b = p(E.base, 1), s = p(E.sunC, d ? 6 : 4.1), sy = V3.norm(E.sun)[1]; return { sun: s, amb: a, gnd: [0, 1, 2].map(i => a[i] * (.30 + b[i] * .8) + s[i] * sy * b[i] * .30), fog: p(E.fogC, d ? 2.2 : 1.75), top: p(E.top, d ? 2.2 : 1.5) }; }
  atlas(t, k) { const gl = this.gl; if (this[k]) gl.deleteTexture(this[k]); const x = this[k] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.d); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (k === 'leafT') { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 6); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  planes(m) { const r = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]]) { const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]) || 1; r.push(p.map(v => v / l)); } return r; }
  // 서 있는 것들의 상태를 한 수로 줄인 값. 건물이 무너지거나 나무가 쓰러지면 달라진다
  // 단순한 집 묶음(Houses)은 어느 집을 그릴지 그때그때 고른다. 정점마다 제 집의 자리가 들어 있어 한 번에 여러 채를 그린다
  drawLow(B, sh, F) { const gl = this.gl, L = B.sub(sh, F, this.rf); if (!L.length) return; if (this.cur.u.uLv) gl.uniform1f(this.cur.u.uLv, 1); gl.bindVertexArray(B.vao); gl.vertexAttrib4f(6, 1, 1, 1, 5); for (let i = 0; i < L.length; i += 2) { gl.drawElements(gl.TRIANGLES, L[i + 1], gl.UNSIGNED_INT, L[i] * 4); this.tris += L[i + 1] / 3; } }
  shSig() { let h = (this.noTree ? 7 : 3) + (this.dugV || 0) * 64; const f = B => { h = Math.imul(h ^ (B.hide ? 0 : B.n * 4 + 1) + (B.ver + (B.dirty ? 1 : 0)) * 65537 + B.id * 1009, 16777619); }; for (const B of this.stat) if (B.cast && !B.det) f(B); for (const B of this.grove.far) f(B); return h; }
  drawB(list, sh, dec) { const gl = this.gl, F = this.planes(this.VP), lu = this.cur.u.uLv; let lv = -1; for (const B of list) { if (B.det && (sh > 1 || this.rf)) continue; if (B.sub) { if (!dec) { this.drawLow(B, sh, F); lv = 1; } continue; } if (!B.n || B.hide || (sh && (!B.cast || ((sh !== 2 || this.sr[1] > 200) && B.near))) || (B.dec || 0) !== (dec || 0)) continue; const c = B.c; if (this.rf && (B.near || !B.cast)) continue; if (B.out && (!this.q || this.rf) && (sh || Math.hypot(c[0] - this.eye[0], c[2] - this.eye[2]) > 900)) continue; if (B.lod) { const q = Math.hypot(c[0] - this.eye[0], c[1] - this.eye[1], c[2] - this.eye[2]) * this.zk * (this.rf ? 3 : 1) / (this.q > 0 ? 1 : .6); if (sh > 1 && !B.lod[0] || q < (sh > 1 ? B.lod[2] : B.lod[0]) || q >= B.lod[1]) continue; } if (c && F.some(p => p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -c[3])) continue; if (c && !sh && !this.rf && this.behind(c)) continue; if (c && !sh && c[4] && Math.hypot(c[0] - this.eye[0], c[2] - this.eye[2]) * Math.max(this.zk, .33) - c[3] > c[4]) continue; if (B.dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, B.ib); gl.bufferData(gl.ARRAY_BUFFER, B.d.subarray(0, B.n * 16), gl.DYNAMIC_DRAW); B.dirty = 0; B.ver++; } if (B.ext && B.ext !== this.cx) this.bindExt(B.ext); if (B.ext && this.cur.u.uBody) gl.uniform1f(this.cur.u.uBody, B.body || 0); if (lu) { const v = this.live && !B.keep && !B.c ? 0 : 1; if (v !== lv) gl.uniform1f(lu, lv = v); } gl.bindVertexArray(B.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, B.m.n, B.n); this.tris += B.m.n / 3 * B.n; } }
  bindExt(x) { const gl = this.gl, u = this.cur.u; this.cx = x; if (u['uWh[0]']) gl.uniform3fv(u['uWh[0]'], x.wh); if (u['uBt[0]']) gl.uniform2fv(u['uBt[0]'], x.belt.p); if (u.uBL) gl.uniform2f(u.uBL, x.belt.L, x.P); if (u.uVA) { gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, x.c); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, x.n); } }
  drawT(m) { if (!m) return; const gl = this.gl; gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
  // 화면 크기에 맞춘 렌더 타깃
  targets() {
    const gl = this.gl, w = this.rw, h = this.rh, G = this.gp && this.gpOn, key = w + 'x' + h + ':' + (this.q > 0) + (G ? 'g' : ''); if (this.tk === key) return; this.tk = key; this.pvp = null; if (this.T) { for (const t of this.T.all) { if (t.t) gl.deleteTexture(t.t); if (t.g) gl.deleteTexture(t.g); if (t.r) gl.deleteRenderbuffer(t.r); if (t.d) gl.deleteTexture(t.d); if (t.rd) gl.deleteRenderbuffer(t.rd); gl.deleteFramebuffer(t.f); } }
    const all = [], [IF, TY] = this.hdr ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE], tx = (W, H, i, f, t, lin) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, W, H, 0, f, t, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, lin], [gl.TEXTURE_MAG_FILTER, lin], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
    const mk = (W, H, dep) => { W = Math.max(1, W | 0); H = Math.max(1, H | 0); const o = { w: W, h: H, f: gl.createFramebuffer(), t: tx(W, H, IF, gl.RGBA, TY, gl.LINEAR) }; gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); if (dep) { o.d = tx(W, H, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.d, 0); } all.push(o); return o; };
    const T = this.T = { all, main: mk(w, h, 1), ref: this.q > 0 ? mk(w / 2, h / 2, 1) : null, his: [], bl: [] };
    if (G) { const m = T.main; T.pt = mk(w, h); m.g = tx(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, m.g, 0); this.gp.size(w, h); }
    else { T.his.push(mk(w, h), mk(w, h)); T.ao = mk(w / 2, h / 2); T.ray = mk(w / 4, h / 4); for (let i = 1; i < 7; i++) T.bl.push(mk(w >> i, h >> i)); }
    T.part = { w, h, f: gl.createFramebuffer() }; all.push(T.part); gl.bindFramebuffer(gl.FRAMEBUFFER, T.part.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.main.t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  pass(P, dst, tex, set) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : this.rw, dst ? dst.h : this.rh); this.setU(P, this.tm); let i = 4; for (const k in tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[k]); if (P.u[k]) gl.uniform1i(P.u[k], i); i++; } if (set) set(P.u); gl.bindVertexArray(this.sky0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  render(tm, parts, np) {
    const gl = this.gl, E = this.env, c = this.cam; this.tm = tm; this.tris = 0; this.targets(); const T = this.T;
    // 그림자 네 단: 카메라가 보는 곳 둘레 두 단은 매번, 들판을 덮는 먼 두 단은 드문드문 다시 그린다
    const L = V3.norm(E.sun), st = v => 120 * Math.pow(1.2, Math.round(Math.log(v / 120) / Math.log(1.2))), Rs = [clamp(c.dist * this.zk * .55, 7, 90), st(clamp(c.dist * this.zk * 1.6, 70, 460)), st(clamp(c.dist * 1.7, 420, 900)), 1300], VP = this.VP, C = this.sc, sg = this.shSig(); let used = 0; this.fr++; this.grove.pick(c, Rs[0] * 1.6 + 10);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.enable(gl.SCISSOR_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (let k = 0; k < (this.q > 0 ? 4 : 2); k++) {
      const R = Rs[k], keep = k > 0, fw = [.12, .3, .5, .35][k] * R, g = keep ? R * .12 : 0, sn = v => g ? Math.round(v / g) * g : v, fx = sn(c.x + Math.cos(c.yaw) * fw), fz = sn(c.y + Math.sin(c.yaw) * fw), key = fx + ',' + fz + ',' + R + ',' + sg, X = (k & 1) * 2048, Y = (k >> 1) * 2048, o = C[k], sh = k > 1 ? 3 : k + 1;
      // 서 있는 것(땅, 나무, 건물)의 그림자는 따로 간직해 두고, 보는 곳이나 풍경이 달라질 때만 다시 그린다. 한 프레임에 한 단씩만 고친다
      const jump = !o || Math.hypot(o.x - fx, o.z - fz) > R * .4 || o.R > R * 1.5 || o.R < R / 1.5, fresh = !keep || jump || o.key !== key && !used; if (keep && fresh) used = 1;
      if (!fresh && (k > 2 || k > 1 && this.fr % 6)) continue;
      if (fresh) {
        const D = Math.max(450, R * 1.25), hc = this.hf(fx, fz), M = M4.mul(M4.ortho(R, R, 1, D * 2), M4.look(V3.add([fx, hc, fz], V3.mul(L, D)), [fx, hc, fz], [0, 1, .01])), q = [M[12] * 1024, M[13] * 1024]; M[12] += (Math.round(q[0]) - q[0]) / 1024; M[13] += (Math.round(q[1]) - q[1]) / 1024;
        C[k] = keep ? { key, x: fx, z: fz, R, M } : null; this.SMs.set(M, k * 16); this.sr[k] = R; this.sb[k] = 1 / (D * 2 - 1); this.VP = M; const own = keep && k < 3, x = own ? 0 : X, y = own ? (k - 1) * 2048 : Y; if (own) gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbK);
        gl.viewport(x, y, 2048, 2048); gl.scissor(x, y, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); this.setU(this.pTerS, tm); this.drawT(this.ter); this.drawDug(k > 1); this.setU(this.pObjS, tm); this.drawB(this.stat, sh); if (k) this.grove.draw(tm, L); else this.drawB(Object.values(this.grove.S), 1); if (own) gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
      }
      if (k > 2) continue; gl.viewport(X, Y, 2048, 2048); gl.scissor(X, Y, 2048, 2048); this.VP = keep ? C[k].M : this.VP;
      if (keep) { gl.useProgram(this.pKeep.p); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.smK); gl.uniform1i(this.pKeep.u.uD, 4); gl.uniform2i(this.pKeep.u.uO, -X, (k - 1) * 2048 - Y); gl.depthFunc(gl.ALWAYS); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(this.sky0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.bindTexture(gl.TEXTURE_2D, null); }
      this.setU(this.pObjS, tm); this.drawB(this.dyn, sh);
    }
    gl.disable(gl.SCISSOR_TEST);
    this.VP = VP; gl.disable(gl.POLYGON_OFFSET_FILL);
    this.env3.update(tm); this.VP = this.jitter(); const rf = this.wat && T.ref ? this.mirror(tm) : 0;
    this.order(); const mf = T.main, G = this.gp && this.gpOn, two = v => { if (G) gl.drawBuffers([gl.COLOR_ATTACHMENT0, v ? gl.COLOR_ATTACHMENT1 : gl.NONE]); }; this.nf = G ? 1 : 0; gl.bindFramebuffer(gl.FRAMEBUFFER, mf.f); two(1); gl.viewport(0, 0, this.rw, this.rh); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    this.setU(this.pTer, tm); Terra.bind(this, this.pTer); this.drawT(this.ter); this.drawDug(); this.drawT(this.out); two(0);
    if (this.wat) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.setU(this.pWat, tm); Terra.bind(this, this.pWat); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, rf ? T.ref.t : this.detT); gl.uniform1i(this.pWat.u.uRef, 4); gl.uniform3f(this.pWat.u.uRp, 1 / this.rw, 1 / this.rh, rf); this.drawT(this.wat); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.disable(gl.BLEND); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-3, -3); this.setU(this.pDec, tm); this.drawB(this.dyn, 0, 1); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
    two(1); this.setU(this.pObj, tm); Terra.bind(this, this.pObj); if (this.turfC) gl.uniform3fv(this.pObj.u.uTurf, this.turfC); this.drawB(this.dyn); this.drawB(this.stat); this.drawB(this.grove.objs()); this.grove.draw(tm); two(0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); this.setU(this.pHit, tm); this.drawB(this.dyn, 0, 2); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
    two(1); this.sky(tm, 1); this.nf = 0;
    const w = this.rw, h = this.rh;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); if (G) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.pt.f); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (!G && this.q > 0) { this.pass(this.pAO, T.ao, { uDep: T.main.d }, u => gl.uniform2f(u.uPx, 1 / w, 1 / h)); gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); this.pass(this.pMul, T.part, { uA: T.ao.t }, u => gl.uniform2f(u.uPx, 1 / T.ao.w, 1 / T.ao.h)); gl.disable(gl.BLEND); }
    if (np) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindFramebuffer(gl.FRAMEBUFFER, G ? T.pt.f : T.part.f); gl.viewport(0, 0, w, h); this.setU(this.pPart, tm); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.main.d); gl.uniform1i(this.pPart.u.uDep, 4); this.fxa.bind(this.pPart); gl.uniform2f(this.pPart.u.uPx, 1 / w, 1 / h); gl.bindVertexArray(this.pv); gl.bindBuffer(gl.ARRAY_BUFFER, this.pb); gl.bufferData(gl.ARRAY_BUFFER, parts.subarray(0, np * 16), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np); gl.disable(gl.BLEND); }
    if (G) { this.VP = VP; this.pack(); this.gp.frame(VP, L); } else this.post(VP, L);
    gl.bindVertexArray(null); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); for (const B of this.dyn) if (!B.keep) B.n = 0; this.live = 1;
  }
  // js/gpu.js 에 넘길 그림을 화면 버퍼에 칸칸이 늘어놓는다
  pack() {
    const gl = this.gl, T = this.T, P = this.pPack, w = this.rw, h = this.rh, H = this.cv.height, j = this.fr * 7 % 16; gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.setU(P, this.tm); [T.main.t, T.main.g, T.main.d, this.sm].forEach((t, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[['uA', 'uB', 'uC', 'uD'][i]], 4 + i); }); gl.bindSampler(7, this.smR); gl.uniform2i(P.u.uJt, j & 3, j >> 2); gl.bindVertexArray(this.sky0);
    for (let k = 0; k < 4; k++) { const s = k > 2, W = s ? GP.S : w, h1 = s ? GP.S : h, y = H - Math.min(k, 3) * h - h1; if (k === 2) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.pt.t); } gl.uniform1i(P.u.uK, k); gl.uniform2i(P.u.uO, 0, y); gl.viewport(0, y, W, h1); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindSampler(7, null); for (let i = 4; i < 8; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
  }
  // WebGPU 를 쓰지 않을 때의 후처리
  post(VP, L) {
    const gl = this.gl, T = this.T, E = this.env, w = this.rw, h = this.rh, px = (s, k = 1) => u => { gl.uniform2f(u.uPx, k / s.w, k / s.h); gl.uniform1f(u.uT, 0); }; this.VP = VP; const hs = this.taa(VP); let s = hs; for (let i = 0; i < T.bl.length; i++) { const sr = s; this.pass(this.pDn, T.bl[i], { uA: s.t }, u => { gl.uniform2f(u.uPx, 1 / sr.w, 1 / sr.h); gl.uniform1f(u.uT, i ? 0 : 1.5); }); s = T.bl[i]; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.bl.length - 1; i > 0; i--) this.pass(this.pUp, T.bl[i - 1], { uA: T.bl[i].t }, u => { gl.uniform2f(u.uPx, 1 / T.bl[i].w, 1 / T.bl[i].h); gl.uniform1f(u.uT, .85); }); gl.disable(gl.BLEND);
    const sd = V3.dot(this.F, L), sp = sd > .1 ? this.project(...V3.add(this.eye, V3.mul(L, 1000))) : null, rk = this.q > 1 && sp && E.cloud < .7 ? smooth(.1, .5, sd) : 0; if (rk) this.pass(this.pRay, T.ray, { uDep: T.main.d, uA: T.bl[1].t }, u => gl.uniform3f(u.uS, sp[0] / this.cw, 1 - sp[1] / this.ch, 1));
    const l = E.lin.sun, ln = Math.max(...l), dk = E.sunC[1] < .3; this.pass(this.pFin, null, { uA: hs.t, uB: T.bl[0].t, uC: T.ray.t }, u => { gl.uniform2f(u.uPx, 1 / w, 1 / h); gl.uniform4f(u.uG, dk ? 1.25 : E.snow ? .5 : E.sunC[1] < .5 ? .72 : .62, .10, .84, this.q > 0 ? .55 : .3); gl.uniform3f(u.uTn, l[0] / ln, l[1] / ln, l[2] / ln); gl.uniform1f(u.uRayK, rk * .34); gl.uniform1f(u.uFade, this.fade); });
  }
  sky(tm, disc) {
    const gl = this.gl, E = this.env; this.setU(this.pSky, tm); const S = this.pSky.u, t = Math.tan(this.fov / 2), a = this.cw / this.ch; gl.uniform3fv(S.uR, V3.mul(this.R, t * a)); gl.uniform3fv(S.uU, V3.mul(this.U, t)); gl.uniform1f(S.uCloud, E.cloud); gl.uniform1f(S.uDisc, disc); gl.uniform1f(S.uNight, E.sunC[1] < .3 ? 1 : 0);
    gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(this.sky0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // 강물에 비친 풍경: 수면에 대해 뒤집은 눈으로 땅, 나무, 건물, 부대를 절반 크기로 한 번 더 그린다. 물이 화면에 있을 때만 그린다
  mirror(tm) {
    const F = this.planes(this.VP), W = this.map.wc, h = -1.25; if (!W || this.env.snow > .5 || this.eye[1] < h || !W.some(c => !F.some(p => p[0] * c[0] + p[1] * h + p[2] * c[1] + p[3] < -9))) return 0;
    const gl = this.gl, VP = this.VP, eye = this.eye, M = M4.mul(VP, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * h, 0, 1])), P = [0, 1, 0, -h + .12], t = this.T.ref;
    for (let i = 0; i < 4; i++) M[i * 4 + 2] = P[i] * .6 - M[i * 4 + 3]; // 수면을 가까운 절단면으로 삼아 물속 땅이 비치지 않게 한다
    this.VP = M; this.eye = [eye[0], 2 * h - eye[1], eye[2]]; this.rf = 1; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    this.setU(this.pTer, tm); Terra.bind(this, this.pTer, 0); this.drawT(this.ter); this.drawDug(); this.drawT(this.out);
    this.setU(this.pObj, tm); Terra.bind(this, this.pObj, 0); this.drawB(this.dyn); this.drawB(this.stat); this.eye0 = [1e6, 0, 0]; this.grove.draw(tm); /* 물에 비친 나무는 모두 그림으로 그린다 */ this.eye0 = null; this.VP = VP; this.eye = eye; this.rf = 0; return 1;
  }
  resize() { const d = Math.min(devicePixelRatio || 1, this.q > 0 ? 2 : 1) * (this.q > 0 ? 1 : .8), w = this.cv.clientWidth, h = this.cv.clientHeight; this.cw = w; this.ch = h; this.size(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d))); }
  // 그림의 크기(rw, rh). WebGPU 를 쓰면 WebGL 의 캔버스는 넘겨줄 그림을 담는 더 큰 상자가 된다
  size(w, h) {
    const gl = this.gl, m = this.gp && this.q > 0 && w * h > 4096 ? this.gp.fit(w, h) : null, on = m ? 1 : 0; if (this.rw === w && this.rh === h && this.gpOn === on) return; const [W, H] = m || [w, h], cv = this.cv; this.rw = w; this.rh = h; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (gl.drawingBufferStorage && (on || this.f16)) { this.f16 = on; while (gl.getError()); gl.drawingBufferStorage(on ? gl.RGBA16F : gl.RGBA8, W, H); if (on && (gl.getError() || gl.drawingBufferWidth !== W || gl.drawingBufferHeight !== H)) { this.gp.show(0); this.gp = null; this.gpOn = undefined; return this.size(w, h); } } this.gpOn = on; if (this.gp) this.gp.show(on);
  }
}
