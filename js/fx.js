'use strict';
// 폭발, 불, 연기, 먼지의 그림과 움직임. 시뮬레이션과 상관없다.
// 덩어리 하나하나를 미리 부피로 그려 두되, 여섯 방향에서 빛을 받은 밝기를 따로 담는다.
// 그래서 화면에서는 그림 한 장을 읽는 값으로 해, 하늘, 불빛을 어느 쪽에서든 받을 수 있다.
// 그림판(8×8칸): 0~3줄 뭉게연기 두 벌(16장면), 4줄 옅은 먼지 8가지, 5줄 흙기둥 8가지, 6~7줄 불길(16장면 되풀이)
const FT = { BILLOW: 0, WISP: 1, JET: 2, FLAME: 3, CHUNK: 4, SPARK: 5, FLASH: 6, GLOW: 7, DOT: 8 };
const FX_HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;\n';
const FX_VS = FX_HEAD + 'out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(u*2.-1.,0.,1.);}';
const FX_NOISE = FX_HEAD + `in vec2 u;out vec4 o;uniform float uZ;
vec3 hh(ivec3 c){uvec3 q=uvec3(c)*uvec3(1597334673u,3812015801u,2798796415u);uint n=q.x^q.y^q.z;n^=n>>15;return vec3(n*uvec3(1597334673u,3812015801u,2798796415u)>>8)/16777216.;}
ivec3 wr(ivec3 c,int f){return ((c%f)+f)%f+f*7;}
float wo(vec3 p,int f){p*=float(f);ivec3 i=ivec3(floor(p));vec3 r=fract(p);float d=9.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec3 g=ivec3(x,y,z);vec3 q=vec3(g)+hh(wr(i+g,f))-r;d=min(d,dot(q,q));}return clamp(1.-sqrt(d),0.,1.);}
float va(vec3 p,int f,int s){p*=float(f);ivec3 i=ivec3(floor(p));vec3 r=fract(p);r=r*r*(3.-2.*r);float v=0.;for(int k=0;k<8;k++){ivec3 g=ivec3(k&1,(k>>1)&1,k>>2);vec3 w=mix(1.-r,r,vec3(g));v+=w.x*w.y*w.z*hh(wr(i+g,f)+s*97).x;}return v;}
void main(){vec3 p=vec3(u,uZ);o=vec4(wo(p,4)*.58+wo(p,8)*.28+wo(p,16)*.14,wo(p,8)*.6+wo(p,18)*.4,va(p,4,0)*.5+va(p,8,1)*.27+va(p,16,2)*.15+va(p,32,3)*.08,va(p,4,4)*.6+va(p,8,5)*.4);}`;
// 굽기는 두 단계다. 한 칸의 밀도를 작은 부피에 담고, 그 부피를 앞에서 뒤로 훑으며 여섯 방향의 빛을 잰다.
// 한 셰이더에서 다 하면 드라이버가 견디지 못하는 PC가 있다. 기울기가 필요 없는 textureLod 만 쓴다
const fxDen = ty => FX_HEAD + `in vec2 u;out vec4 o;uniform sampler3D uN;uniform float uT,uZ;uniform vec3 uSd;const int uTy=${ty};
// 밀도와 뜨거운 정도. p 는 한 칸 안의 -1~1
vec2 den(vec3 p){
 if(uTy==0){float r=length(p);if(r>.98)return vec2(0.);vec3 s=p*(.40-.12*uT)+uSd;vec4 n=textureLod(uN,s,0.),m=textureLod(uN,s*2.1+.37,0.);float b=n.r*.68+m.r*.32,d=.60+.18*uT-r+(b-.55)*1.15;
  float a=smoothstep(0.,mix(.08,.42,uT),d)*smoothstep(mix(-.3,.44,uT),mix(.05,.72,uT),n.b)*smoothstep(.98,.84,r);return vec2(a*mix(1.,.34,uT),smoothstep(.60,.34,b)*.75+smoothstep(.10,.5,d)*.45);}
 if(uTy==1){float r=length(p*vec3(1.,1.25,1.));vec4 n=textureLod(uN,p*.30+uSd,0.);return vec2(smoothstep(0.,.65,.62-r+(n.b-.5)*1.7+(n.r-.5)*.35)*smoothstep(.98,.7,r)*.16,0.);}
 float h=p.y*.5+.5;
 if(uTy==2){float w=.07+.50*pow(h,.85);vec4 n=textureLod(uN,vec3(p.x/w*.13,h*.22,p.z/w*.13)+uSd,0.),m=textureLod(uN,vec3(p.x,p.y*.6,p.z)*.55+uSd.zxy,0.);float r=length(p.xz)/w,top=.42+.75*n.a,d=1.-r+(n.r-.55)*2.3+(m.r-.5)*.8;
  float a=smoothstep(0.,.35,d)*smoothstep(top,top-.35,h+(m.g-.5)*.3)*smoothstep(0.,.05,h);a=max(a*mix(1.,.45,h),smoothstep(.60,.72,m.g)*smoothstep(1.25,.8,r)*smoothstep(top+.32,top,h)*.8);return vec2(a*smoothstep(1.,.9,max(abs(p.x),h)),0.);}
 vec4 n=textureLod(uN,vec3(p.x*.34,h*.45-uT,p.z*.34)+uSd,0.),m=textureLod(uN,vec3(p.x*.7,h*.8-uT*2.,p.z*.7)+uSd.yzx,0.);float w=.46*pow(max(1.-h,0.),.65)*smoothstep(-.05,.22,h)+.015;vec2 q=p.xz+(vec2(n.a,n.b)-.5)*1.1*h;
 float d=1.-length(q)/w+(n.r-.56)*2.4*(.25+h)+(m.r-.5)*1.;return vec2(smoothstep(0.,.6,d)*.34*smoothstep(1.,.85,h),smoothstep(-.1,1.1,d)*(1.15-h*.65));}
void main(){vec2 d=den(vec3(u,uZ)*2.-1.);o=vec4(d.x,d.y,0.,1.);}`;
const FX_BAKE = FX_HEAD + `in vec2 u;layout(location=0)out vec4 A;layout(location=1)out vec4 B;uniform sampler3D uV;uniform float uK;
float D(vec3 p){return textureLod(uV,p,0.).r;}
float tau(vec3 p,vec3 d){return D(p+d*.045)*.10+D(p+d*.12)*.19+D(p+d*.26)*.34;}
void main(){float T=1.,ht=0.,W=0.;vec3 a=vec3(0.),b=vec3(0.);
 for(int i=0;i<32;i++){vec3 p=vec3(u,1.-(float(i)+.5)/32.);vec2 d=textureLod(uV,p,0.).rg;if(d.x>.004&&T>.01){float k=1.-exp(-d.x*uK*.0625),w=T*k;
  vec3 x=vec3(tau(p,vec3(1,0,0)),tau(p,vec3(0,1,0)),tau(p,vec3(0,0,1)))*uK,y=vec3(tau(p,vec3(-1,0,0)),tau(p,vec3(0,-1,0)),tau(p,vec3(0,0,-1)))*uK;
  a+=w*mix(exp(-x),exp(-x*.22),.32);b+=w*mix(exp(-y),exp(-y*.22),.32);ht+=w*d.y;W+=w;T*=1.-k;}}
 if(W<.002){A=vec4(.6,.6,.6,0.);B=vec4(.4,.4,.4,0.);}else{A=vec4(a/W,1.-T);B=vec4(b/W,clamp(ht/W,0.,1.));}}`;
// 화면에 그리는 셰이더. 빛 계산은 덩어리마다 꼭짓점에서 한 번만 한다
const FX_DRAW_V = `layout(location=0)in vec4 a;layout(location=1)in vec4 c;layout(location=2)in vec4 k;layout(location=3)in vec4 e;uniform mat4 uVP;uniform vec3 uR,uU,uF;
uniform mat4 uSM[4];uniform int uSN;uniform highp sampler2D uShRaw;uniform vec3 uGnd;uniform vec4 uLP[10];uniform vec3 uLC[10];uniform int uLN;
out vec2 u;out vec3 vW;flat out vec4 vC;flat out vec4 vK;flat out vec4 vE;flat out vec3 l0,l1,l2,l3,l4,l5,vFo;flat out vec4 vU;flat out float vX;
// 비교 텍스처(sampler2DShadow)를 꼭짓점 셰이더에서 읽으면 윈도우 크롬(D3D11)에서 컨텍스트가 끊긴다. 깊이를 그대로 읽어 견준다
float sun1(vec3 w){for(int i=0;i<uSN;i++){vec3 q=(uSM[i]*vec4(w,1.)).xyz;if(max(max(abs(q.x),abs(q.y)),abs(q.z))<.97){q=q*.5+.5;return step(q.z-.0004,textureLod(uShRaw,(q.xy+vec2(float(i&1),float(i>>1)))*.5,0.).r);}}return 1.;}
void li(vec3 d,vec3 c,vec3 X,vec3 Y,vec3 Z){vec3 q=vec3(dot(d,X),dot(d,Y),dot(d,Z)),p=max(q,0.),n=max(-q,0.);p*=p;n*=n;l0+=c*p.x;l1+=c*n.x;l2+=c*p.y;l3+=c*n.y;l4+=c*p.z;l5+=c*n.z;}
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;u=q;float cs=cos(k.x),sn=sin(k.x);vec3 X=uR*cs+uU*sn,Y=uU*cs-uR*sn,Z=-uF;vec3 w=a.xyz+X*q.x*a.w+Y*q.y*a.w*e.y;vW=w;vC=c;vK=k;vE=e;vX=a.w;gl_Position=uVP*vec4(w,1.);
 int ty=int(k.y+.5);float bs=ty==0?(k.w<.5?0.:16.):ty==1?32.:ty==2?40.:48.;float f=ty==0?clamp(k.z,0.,1.)*14.99:ty==3?fract(k.z)*16.:floor(fract(k.w*7.3)*8.),f1=ty==3?mod(floor(f)+1.,16.):ty==0?min(floor(f)+1.,15.):f;vU=vec4(bs+floor(f),bs+f1,fract(f),ty==0||ty==1?(fract(k.w*13.7)<.5?-1.:1.):fract(k.w*5.1)<.5?-1.:1.);
 l0=l1=l2=l3=l4=l5=vec3(0.);if(ty<5||ty==8){float m=vU.w;vec3 M=X*m;vec3 sd=a.xyz;float s=sun1(sd+vec3(0.,min(a.w*.4,2.),0.));vec3 v=normalize(a.xyz-uEye);li(uSun,uSunC*s*1.05,M,Y,Z);l5+=uSunC*s*max(dot(-uSun,Z),0.)*pow(max(dot(v,uSun),0.),6.)*1.6;
  l0+=mix(uGnd,uAmb,M.y*.5+.5);l1+=mix(uGnd,uAmb,.5-M.y*.5);l2+=mix(uGnd,uAmb,Y.y*.5+.5);l3+=mix(uGnd,uAmb,.5-Y.y*.5);l4+=mix(uGnd,uAmb,Z.y*.5+.5);l5+=mix(uGnd,uAmb,.5-Z.y*.5);
  for(int i=0;i<uLN;i++){vec3 d=uLP[i].xyz-a.xyz;float r=dot(d,d),g=max(0.,1.-r/(uLP[i].w*uLP[i].w));if(g>0.)li(d/sqrt(r+.01),uLC[i]*g*g*.8/(1.+r*.06),M,Y,Z);}}
 vFo=fog(vec3(0.),a.xyz);vE.z=clamp(fog(vec3(1.),a.xyz).g-vFo.g,0.,1.);}`;
const FX_DRAW_F = `in vec2 u;in vec3 vW;flat in vec4 vC;flat in vec4 vK;flat in vec4 vE;flat in vec3 l0,l1,l2,l3,l4,l5,vFo;flat in vec4 vU;flat in float vX;out vec4 o;uniform vec3 uF;uniform sampler2D uDep,uFA,uFB,uDet;uniform vec2 uNF,uPx;
vec3 hot(float x){return mix(mix(vec3(.80,.15,.025),vec3(1.,.30,.045),smoothstep(.08,.42,x)),vec3(1.,.74,.36),smoothstep(.42,1.,x))*x*x;}
void main(){int ty=int(vK.y+.5);float z=texture(uDep,gl_FragCoord.xy*uPx).r,sd=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)),vd=dot(vW-uEye,uF),so=clamp((sd-vd)/(ty>3?.05:clamp(vX*.45,.08,1.6)),0.,1.);if(so<=0.)discard;so*=ty>3?1.:smoothstep(.2,1.2+vX*.6,vd);float T=vE.z,d=length(u);
 if(ty>3){if(ty==5){float a=smoothstep(1.,.0,abs(u.x))*smoothstep(1.,.5,abs(u.y));vec3 c=vC.rgb*vC.rgb*vC.a*a*7.;o=vec4(c*so*T,0.);return;}
  if(ty==7){float a=max(1.-d,0.);a=a*a*a*.55+pow(a,9.);o=vec4(vC.rgb*vC.rgb*vC.a*a*so*T*8.,0.);return;}
  if(ty==6){float y=u.y*.5+.5,x=u.x*vU.w,n=vn(vec2(x*5.+vK.w*40.,y*2.6))*.6+vn(vec2(x*13.-y*4.,y*7.+vK.w*70.))*.4,w=(.05+.62*pow(y,.7)*pow(max(1.-y,0.),.45))*(.35+1.2*n),a=smoothstep(w,w*.1,abs(x))*smoothstep(1.,.55,y+n*.25)*smoothstep(0.,.06,y);o=vec4(hot(clamp(a*1.15,0.,1.))*vC.a*so*T*17.,a*.25*vC.a);return;}
  vec2 q=u;float r=d;if(ty==4){float g=atan(u.y,u.x)+vK.w*40.;r=d*(1.12+.22*sin(g*3.)+.14*sin(g*5.+1.7));}float a=smoothstep(1.,.75,r);if(a<=0.)discard;vec3 L=(l2+l4)*.5*(.75+.35*u.y);if(ty==8)a=1.-smoothstep(0.,1.,d);a*=vC.a*so;o=vec4((lin(vC.rgb)*L*T+vFo)*a,a);return;}
 vec2 q=clamp(vec2(u.x*vU.w,u.y)*.5+.5,.012,.988);vec2 c0=(vec2(mod(vU.x,8.),floor(vU.x/8.))+q)/8.;vec4 A=texture(uFA,c0),B=texture(uFB,c0);if(vU.z>0.&&ty!=1&&ty!=2){vec2 c1=(vec2(mod(vU.y,8.),floor(vU.y/8.))+q)/8.;A=mix(A,texture(uFA,c1),vU.z);B=mix(B,texture(uFB,c1),vU.z);}
 float n=texture(uDet,u*vec2(.5,.5)*(.35+vX*.05)+vK.w*9.).r,a=A.a;a=clamp(a+(n-.5)*1.5*a*(1.-a),0.,1.);a*=vC.a*so;if(a<.003)discard;
 vec3 L=l0*A.r+l1*B.r+l2*A.g+l3*B.g+l4*A.b+l5*B.b,c=lin(vC.rgb)*L*.62*(.85+.3*n);
 if(ty==3){vec3 f=hot(clamp(B.a*vE.x*1.05,0.,1.))*8.;o=vec4((f*T)*a*1.5,a*.35);return;}
 if(vE.x>0.)c+=hot(clamp(vE.x*(B.a*.95+.10+.25*vE.x),0.,1.))*15.;
 o=vec4((c*T+vFo)*a,a);}`;
class FxArt {
  constructor(R) { this.R = R; this.bake(); }
  bake() {
    const R = this.R, gl = R.gl, M = 64, N = 192, W = N * 8, f = gl.createFramebuffer(), pN = R.prog(FX_VS, FX_NOISE), pD = [0, 1, 2, 3].map(t => R.prog(FX_VS, fxDen(t))), pB = R.prog(FX_VS, FX_BAKE); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    const vol = (n, w) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, n, n, n); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, w); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindTexture(gl.TEXTURE_3D, null); return t; };
    const fill = (t, u) => { gl.viewport(0, 0, M, M); for (let i = 0; i < M; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); gl.uniform1f(u, (i + .5) / M); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } };
    const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, W, W); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, null); return t; };
    gl.activeTexture(gl.TEXTURE4); const nt = vol(M, gl.REPEAT), vt = vol(M, gl.CLAMP_TO_EDGE); this.a = mk(); this.b = mk(); const g = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, g); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.a, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.b, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.bindVertexArray(R.sky0); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.useProgram(pN.p); fill(nt, pN.u.uZ); gl.flush();
    for (let i = 0; i < (this.lim || 64); i++) {
      const ty = i < 32 ? 0 : i < 40 ? 1 : i < 48 ? 2 : 3, s = ty === 0 ? i >> 4 : ty === 3 ? 0 : i, P = pD[ty]; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.useProgram(P.p); gl.bindTexture(gl.TEXTURE_3D, nt); gl.uniform1i(P.u.uN, 4); if (P.u.uT) gl.uniform1f(P.u.uT, ty === 0 ? (i & 15) / 15 : ty === 3 ? (i & 15) / 16 : 0); gl.uniform3f(P.u.uSd, hash2(s, 1, 9), hash2(s, 2, 9), hash2(s, 3, 9)); fill(vt, P.u.uZ);
      gl.bindFramebuffer(gl.FRAMEBUFFER, g); gl.useProgram(pB.p); gl.bindTexture(gl.TEXTURE_3D, vt); gl.uniform1i(pB.u.uV, 4); gl.uniform1f(pB.u.uK, [15, 9, 15, 6][ty]); gl.viewport((i & 7) * N, (i >> 3) * N, N, N); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.flush();
    }
    gl.bindTexture(gl.TEXTURE_3D, null); for (const t of [this.a, this.b]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); for (const x of [f, g]) gl.deleteFramebuffer(x); for (const x of [nt, vt]) gl.deleteTexture(x); for (const x of [pN, pB, ...pD]) gl.deleteProgram(x.p); gl.enable(gl.DEPTH_TEST);
  }
  bind(P) { const gl = this.R.gl; gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.a); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.b); gl.uniform1i(P.u.uFA, 5); gl.uniform1i(P.u.uFB, 6); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, this.R.sm); gl.uniform1i(P.u.uShRaw, 13); }
}
// 사건마다의 움직임. world.js 의 FX.handle 과 build 가 부른다
// 그리는 구덩이 반지름. 시뮬레이션의 값은 포탄에 맞춘 식이라 큰 폭탄에서는 실제(250kg 이면 지름 12m 안팎)보다 훨씬 커진다
const craterR = r => r < 4.5 ? r : 4.5 + (r - 4.5) * .16;
const FxLib = {
  soilC(R) { return R.env.snow ? [.8, .82, .85] : R.env.wet > .5 ? [.3, .24, .18] : [.48, .39, .28]; },
  // 뭉게연기 하나. h: 처음의 뜨거움, hl: 식는 데 걸리는 시간
  puff(t, life, p, v, s0, s1, c, a, o = {}) { this.add(t, life, p, v, o.g || 0, s0, s1, c, a, Object.assign({ ty: FT.BILLOW, dr: 2, gr: 2.2, w: 1 }, o)); },
  // 땅에서 솟는 흙기둥. dir 쪽으로 len 만큼 빠르게 자란 뒤 가라앉는다
  jet(t, life, p, dir, len, c, a, wd = 1) { const q = len / 2; this.add(t, life, p, V3.mul(dir, q * 8), -2.4 - len * .12, q * .12, q * wd, c, a, { ty: FT.JET, dr: 8, gr: 8, al: dir, st: 1 / wd }); },
  // 항공 폭탄. k 는 250kg 이 1. 포탄 효과를 키운 것이 아니라 높은 기둥, 땅을 훑는 고리, 포물선으로 떨어지는 흙줄기, 오래 남는 연기로 짠다
  bombFx(e, t, sim, near, soil) {
    const R = this.R, hf = R.hf, W = R.W, rn = Math.random, rnd = q => (rn() - .5) * q, k = clamp(Math.cbrt(e.he / 130), .4, 1.6), y = hf(e.x, e.y), ty = sim.map.type(e.x, e.y), wt = ty === T.WATER, hard = W.stands && W.stands(e.x, e.y, t) || ty === T.PAVED || ty === T.RUBBLE, sn = R.env.snow, lo = near > 900 ? .5 : near > 450 ? .75 : 1, tk = Math.sqrt(k);
    const d = wt ? [.50, .54, .55] : hard ? [.46, .40, .35] : sn ? [.40, .38, .36] : [.27, .21, .155], lt = wt ? [.62, .66, .68] : hard ? [.60, .55, .49] : soil, p = [e.x, y + 1.5 * k, e.y], mix = q => V3.add(V3.mul(d, 1 - q), V3.mul(lt, q)), n = q => Math.round(q * lo);
    this.light(t, .5, [e.x, y + 9 * k, e.y], 190 * k, [330 * k, 180 * k, 62 * k]);
    this.add(t, .14, p, [0, 0, 0], 0, 13 * k, 25 * k, [1.8, 1.25, .65], 1, { ty: FT.GLOW }); for (let i = 0; i < 4; i++) this.add(t, .11, p, [rnd(4), 12, rnd(4)], 0, 8 * k, 14 * k, [1, 1, 1], 1, { ty: FT.FLASH, al: V3.norm([rnd(2.2), 1, rnd(2.2)]), st: 1.2 });
    if (!wt) for (let i = 0; i < n(15); i++) { const a = rn() * TAU, q = rn() * 24 * k; this.puff(t, 2 + rn() * 1.8, p, [Math.cos(a) * q, (8 + 30 * rn()) * k, Math.sin(a) * q], 2.2 * k, (5 + rn() * 3) * k, sn ? [.30, .29, .28] : [.17, .15, .135], .93, { h: 1.1, hl: .3 + .45 * rn(), dr: 2.6, gr: 5, b: 1 }); }
    // 기둥: 가운데 줄기는 가늘고 높게, 둘레는 낮게 벌어진다
    for (let i = 0; i < n(24); i++) { const c = i < 6, a = i * 2.4 + rn(), lean = c ? rn() * .3 : .22 + Math.pow(rn(), 1.4) * 1.15, L = (c ? 40 + rn() * 18 : (27 + rn() * 11) / (1 + lean * .35)) * k * (hard ? .8 : 1); this.jet(t + .02 + (c ? i * .035 : rn() * .06), (c ? 2.7 : 1.7) * tk + rn() * .9, [e.x + rnd(3 * k), y - .4, e.y + rnd(3 * k)], V3.norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), L, V3.mul(mix(rn() * .3), .75 + rn() * .5), .97, c ? .55 : .62); }
    // 기둥을 채우고 천천히 무너지는 흙먼지
    for (let i = 0; i < n(32); i++) { const a = rn() * TAU, h = i / n(32), q = (5 + 15 * h) * k * Math.sqrt(rn()); this.puff(t + .08 + rn() * .25, (4.5 + rn() * 4) * tk, [e.x + rnd(4 * k), y + rn() * 3 * k, e.y + rnd(4 * k)], [Math.cos(a) * q, h * 56 * k, Math.sin(a) * q], 2 * k, (6 + 3 * h + rn() * 3.4) * k, mix(.1 + rn() * .35), .9, { dr: 1.6, gr: 1.5, b: -.35 }); }
    // 충격파가 일으키는 얇은 먼지, 그 뒤로 땅을 훑으며 부풀어 오르는 고리
    for (let i = 0; i < n(30); i++) { const a = i / n(30) * TAU + rnd(.2), q = (105 + rn() * 25) * k; this.puff(t + .03, 1.1 + rn() * .5, [e.x, y + .4, e.y], [Math.cos(a) * q, .3, Math.sin(a) * q], 1.2 * k, (4 + rn()) * k, lt, .32, { ty: FT.WISP, dr: 3.2, gr: 3, y0: y }); }
    for (let i = 0; i < n(64); i++) { const a = i / n(64) * TAU + rnd(.35), q = (14 + 40 * Math.sqrt(rn())) * k, u = Math.cos(a), v = Math.sin(a), x = e.x + u * 5 * k, z = e.y + v * 5 * k, g = (hf(e.x + u * 22 * k, e.y + v * 22 * k) - y) / (22 * k); this.puff(t + .04 + rn() * .12, (5 + rn() * 6) * tk, [x, hf(x, z) + .8 * k, z], [u * q, q * g + .8 + rn() * 1.6, v * q], 2 * k, (6.4 + rn() * 3.4) * k, mix(.7 + rn() * .3), .5, { ty: i % 2 ? FT.BILLOW : FT.WISP, dr: 2, gr: 1.3, b: .1 }); }
    // 포물선을 그리며 떨어지는 흙줄기: 덩어리 하나가 지나간 길을 따라 먼지가 차례로 남는다
    const g = 9.8, na = n(wt ? 16 : 13); for (let i = 0; i < na; i++) { const a = i / na * TAU + rnd(.5), up = (17 + rn() * 12) * tk, q = (9 + rn() * 11) * tk, T1 = 2 * up / g, c = V3.mul(mix(rn() * .3), .85), X = s => e.x + Math.cos(a) * q * s, Z = s => e.y + Math.sin(a) * q * s;
      this.add(t, T1 + .2, p, [Math.cos(a) * q, up, Math.sin(a) * q], -g, .42 * k, .3 * k, V3.mul(d, .7), 1, { hard: 1 }); for (let j = 1; j < 17; j++) { const s = .085 * j * tk; this.puff(t + s, 1.1 + rn() * 1.1, [X(s), y + 1.5 * k + up * s - g * s * s / 2, Z(s)], [0, (up - g * s) * .25, 0], .6 * k, (2.6 - .08 * j + rn() * .6) * k, c, .85 - .042 * j, { ty: j & 1 ? FT.WISP : FT.BILLOW, dr: 1.5, gr: 2.5, b: -.8 }); }
      if (near < 600 && !wt) this.jet(t + T1, .5 + rn() * .3, [X(T1), hf(X(T1), Z(T1)), Z(T1)], [0, 1, 0], (1.4 + rn()) * k, lt, .8); }
    for (let i = 0; i < n(110); i++) { const a = rn() * TAU, q = (3 + rn() * 22) * tk; this.add(t, 3.4 + rn() * 1.6, p, [Math.cos(a) * q, (8 + rn() * 27) * tk, Math.sin(a) * q], -g, .07 + .22 * rn() * rn(), .06, V3.mul(d, .7), 1, { hard: 1 }); if (i % 4 === 0 && !wt) this.add(t, .5 + rn() * .9, p, [Math.cos(a) * q * 2, (10 + rn() * 28) * k, Math.sin(a) * q * 2], -g, .08, .04, [1.9, 1.05, .4], 1, { glow: 1, hard: 1, dr: 1 }); }
    // 오래 남아 바람에 흘러가는 연기 기둥과 땅에 깔린 먼지
    if (!wt) for (let i = 0; i < n(20); i++) { const h = i / n(20); this.puff(t + .7 + rn() * 1.2, (16 + rn() * 16) * tk, [e.x + rnd((8 + 6 * h) * k), y + (2 + 30 * h) * k, e.y + rnd((8 + 6 * h) * k)], [rnd(3), .3 + 3.4 * h * k, rnd(3)], 4.2 * k, (8 + 5 * h + rn() * 3) * k, V3.add(V3.mul(d, .45), [.17, .165, .16]), .55, { ty: i % 3 ? FT.BILLOW : FT.WISP, dr: .45, gr: .22, b: .02 + .14 * h, fi: 1.1 }); }
    for (let i = 0; i < n(14); i++) { const a = rn() * TAU, q = (8 + rn() * 20) * k, x = e.x + Math.cos(a) * q, z = e.y + Math.sin(a) * q; this.puff(t + 1.4 + rn() * 1.6, (11 + rn() * 11) * tk, [x, hf(x, z) + 1.6 * k, z], [Math.cos(a) * 1.5, .2, Math.sin(a) * 1.5], 3 * k, (6 + rn() * 3) * k, lt, .30, { ty: FT.WISP, dr: .4, gr: .3, fi: 1.5 }); }
  },
  boomFx(e, t, sim, near, soil) {
    if (e.he > 12) return this.bombFx(e, t, sim, near, soil);
    const R = this.R, W = R.W, rn = Math.random, rnd = k => (rn() - .5) * k, s = Math.pow(e.he, .36), y = R.hf(e.x, e.y), ty = sim.map.type(e.x, e.y), wt = ty === T.WATER, bd = W.stands && W.stands(e.x, e.y, t), hard = bd || ty === T.PAVED || ty === T.RUBBLE, sn = R.env.snow, lo = near > 700 ? .5 : 1, big = clamp(s, .25, 2.4);
    const d = wt ? [.86, .91, .94] : hard ? [.50, .43, .37] : sn ? [.50, .49, .48] : [.30, .235, .17], lt = wt ? [.88, .92, .95] : hard ? [.62, .57, .51] : soil, p = [e.x, y + .45 * s, e.y];
    this.light(t, .30, [e.x, y + 1.8 * s, e.y], 34 * s + 8, [60 * s, 32 * s, 11 * s]);
    if (!wt) {
      this.add(t, .09, p, [0, 0, 0], 0, 2.6 * s, 4.4 * s, [1.8, 1.2, .6], 1, { ty: FT.GLOW }); for (let i = 0; i < 3; i++) this.add(t, .075, p, [rnd(1), 3, rnd(1)], 0, 1.8 * s, 2.8 * s, [1, 1, 1], 1, { ty: FT.FLASH, al: V3.norm([rnd(1.8), 1, rnd(1.8)]), st: 1.2 });
      for (let i = 0; i < 7 * lo; i++) { const a = rn() * TAU, q = rn() * 6 * s; this.puff(t, 1.5 + rn() * 1.4, p, [Math.cos(a) * q, (3 + 7 * rn()) * s, Math.sin(a) * q], .7 * s, (1.9 + rn()) * s, [.17, .155, .14], .95, { h: 1.05, hl: .16 + .22 * rn() * big, dr: 3, gr: 5, b: .5 }); }
    }
    // 흙기둥: 가운데가 높고 가장자리는 옆으로 눕는다
    const nj = Math.round((wt ? 7 : 6 + 4 * big) * (lo < 1 ? .7 : 1)); for (let i = 0; i < nj; i++) { const a = i * 2.4 + rn(), lean = i < 3 ? rn() * .28 : .35 + rn() * .95, L = (i < 3 ? 8.5 + rn() * 4.5 : 5.5 + rn() * 4.5) * s * (hard ? .8 : 1) * (wt ? 1.2 : 1); this.jet(t + .015 + rn() * .03, (.85 + rn() * .6) * Math.pow(big, .5), [e.x, y - .1, e.y], V3.norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), L, V3.mul(d, .75 + rn() * .5), .97, i < 3 ? .75 : .9); }
    // 뒤따라 오르는 흙먼지와 바닥으로 번지는 먼지
    if (!wt) for (let i = 0; i < 9; i += 1 / lo) { const a = rn() * TAU, q = (3.4 - i * .3) * s * rn(); this.puff(t + .05 + rn() * .1, (2.4 + rn() * 2) * Math.pow(big, .3), [e.x, y + rn() * s, e.y], [Math.cos(a) * q, i * 1.7 * s, Math.sin(a) * q], .7 * s, (2.2 + rn() * 1.3) * s, V3.mul(d, .9 + rn() * .35), .85, { dr: 2.1, gr: 2.2, b: -.12 }); }
    for (let i = 0; i < 16 * lo; i++) { const a = i / 16 / lo * TAU + rnd(.5), q = (8 + rn() * 9) * s; this.puff(t + .02, (2.6 + rn() * 2.4) * Math.pow(big, .3), [e.x, y + .2, e.y], [Math.cos(a) * q, .5, Math.sin(a) * q], .5 * s, (2 + rn()) * s, lt, .55, { ty: rn() < .4 ? FT.WISP : FT.BILLOW, dr: 2.7, gr: 2 }); }
    // 돌과 흙덩이, 불똥
    for (let i = 0; i < (20 * s + 8) * lo; i++) { const a = rn() * TAU, q = (3 + rn() * 11) * s; this.add(t, 2.6, p, [Math.cos(a) * q, (5 + rn() * 12) * s, Math.sin(a) * q], -9.8, (.05 + .10 * rn()) * Math.min(1.6, .5 + s * .6), .05, bd ? [.42, .24, .18] : V3.mul(d, .75), 1, { hard: 1 }); if (i % 3 === 0 && !wt) this.add(t, .4 + rn() * .6, p, [Math.cos(a) * q * 1.8, (5 + rn() * 14) * s, Math.sin(a) * q * 1.8], -9.8, .035, .02, [1.9, 1.05, .4], 1, { glow: 1, hard: 1, dr: 1.2 }); }
    if (e.f && !wt && near < 350) for (let i = 0; i < clamp(e.f * 3, 8, 30); i++) { const a = rn() * TAU, q = e.f * (.35 + rn() * 1.5), x = e.x + Math.cos(a) * q, z = e.y + Math.sin(a) * q; this.jet(t + .02 + q / 900, .5 + rn() * .35, [x, R.hf(x, z), z], V3.norm([Math.cos(a) * .6, 1, Math.sin(a) * .6]), .5 + rn() * .7, lt, .75); } // 파편이 땅을 긁는 자리
    // 오래 남아 바람에 흘러가는 연기
    if (s > .3) for (let i = 0; i < (3 + 3 * big) * lo; i++) { const a = rn() * TAU; this.puff(t + .25 + rn() * .5, (6 + rn() * 5) * Math.pow(big, .4), [e.x + Math.cos(a) * s, y + (.4 + rn() * 4) * s, e.y + Math.sin(a) * s], [Math.cos(a) * 1.8 * s, 1.1 * s, Math.sin(a) * 1.4 * s], 1.4 * s, (3.4 + rn() * 1.8) * s, wt ? [.85, .88, .9] : V3.add(V3.mul(d, .5), [.17, .165, .16]), .5, { ty: i % 3 ? FT.BILLOW : FT.WISP, dr: 1, gr: .6, b: i & 1 ? .2 : .03, fi: .5 }); }
  },
  koFx(e, t, near) {
    const R = this.R, rn = Math.random, rnd = k => (rn() - .5) * k, y = R.hf(e.x, e.y) + 1.5, p = [e.x, y, e.y]; if (!e.burn) { for (let i = 0; i < 10; i++) this.puff(t + i * .06, 3 + rn() * 3, [e.x + rnd(1.5), y, e.y + rnd(1.5)], [rnd(1.6), 1.4 + rn() * 1.6, rnd(1.6)], .5, 2.2 + rn(), [.24, .235, .23], .6, { b: .4 }); return; }
    this.light(t, .8, [e.x, y + 1.5, e.y], 40, [55, 27, 8]); this.add(t, .12, p, [0, 0, 0], 0, 3, 5, [1.8, 1.15, .55], 1, { ty: FT.GLOW });
    for (let i = 0; i < 3; i++) this.add(t, .1, p, [0, 5, 0], 0, 2.4, 3.6, [1, 1, 1], 1, { ty: FT.FLASH, al: V3.norm([rnd(1.6), 1, rnd(1.6)]), st: 1.3 });
    for (let i = 0; i < 16; i++) { const a = rn() * TAU, q = rn() * 5; this.puff(t + rn() * .12, 2.6 + rn() * 2.4, p, [Math.cos(a) * q, 5 + rn() * 12, Math.sin(a) * q], 1, 2.6 + rn() * 1.6, [.085, .08, .075], .97, { h: 1.1, hl: .5 + rn() * .7, dr: 2, gr: 3, b: .9 }); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; this.puff(t, 2.2, [e.x, y - 1.2, e.y], [Math.cos(a) * 11, .4, Math.sin(a) * 11], .8, 2.6, this.soilC(R), .5, { dr: 2.6 }); }
    for (let i = 0; i < 34; i++) this.add(t, .8 + rn() * 1.5, p, [rnd(20), 6 + rn() * 15, rnd(20)], -9.8, .045, .02, [1.9, 1, .35], 1, { glow: 1, hard: 1 }); for (let i = 0; i < 14; i++) this.add(t, 2.6, p, [rnd(14), 5 + rn() * 9, rnd(14)], -9.8, .06 + rn() * .12, .06, [.13, .125, .12], 1, { hard: 1 });
    for (let i = 0; i < 6; i++) this.puff(t + .4 + rn() * .6, 7 + rn() * 4, [e.x + rnd(2), y + 2 + rn() * 4, e.y + rnd(2)], [rnd(2), 3, rnd(2)], 1.8, 5 + rn() * 2, [.10, .097, .093], .7, { dr: .8, gr: .7, b: .9, fi: .6 });
  },
  collapseFx(e, t, sim, near) {
    const R = this.R, rn = Math.random, rnd = k => (rn() - .5) * k, b = sim.map.bld[e.b] || {}, hw = (b.w || 2) * CELL / 2, hh = (b.h || 2) * CELL / 2, y = R.hf(e.x, e.y), fl = b.fl || 2, br = b.kind !== 'wood', c = br ? [.55, .47, .40] : [.46, .41, .34], area = clamp(hw * hh / 60, .8, 3);
    for (let i = 0; i < 30 * Math.sqrt(area); i++) { const a = rn() * TAU, q = 4 + rn() * 7, u = Math.cos(a), v = Math.sin(a); this.puff(t + rn() * .7, 6 + rn() * 6, [e.x + u * hw * .9, y + .5 + rn() * 1.5, e.y + v * hh * .9], [u * q, .3 + rn(), v * q], 1.2, 4.2 + rn() * 2.6, V3.mul(c, .85 + rn() * .25), .85, { dr: .9, gr: .9, b: .12 }); } // 바닥을 타고 밀려 나온다
    for (let i = 0; i < 22 * area; i++) this.puff(t + rn() * 1.1, 5 + rn() * 6, [e.x + rnd(hw * 1.7), y + rn() * fl * 2.6, e.y + rnd(hh * 1.7)], [rnd(3), 1 + rn() * 4.5, rnd(3)], 1.6, 4 + rn() * 2.4, V3.mul(c, .85 + rn() * .3), .85, { dr: 1, gr: .9, b: .3 });
    for (let i = 0; i < 8; i++) this.puff(t + 1.5 + rn() * 2, 10 + rn() * 7, [e.x + rnd(hw * 2), y + 2 + rn() * 5, e.y + rnd(hh * 2)], [rnd(2), .8, rnd(2)], 3.5, 7 + rn() * 3, V3.mul(c, 1.08), .42, { ty: FT.WISP, dr: .5, gr: .4, b: .15, fi: 1.4 });
    for (let i = 0; i < 80; i++) this.add(t + rn() * .8, 2.6, [e.x + rnd(hw * 2), y + rn() * fl * 3, e.y + rnd(hh * 2)], [rnd(9), rn() * 5, rnd(9)], -9.8, .08 + rn() * .13, .1, br ? [.45 + rnd(.1), .26, .2] : [.36, .27, .18], 1, { hard: 1 });
  },
  gunFx(t, M, ca, sa, vv, s, g, u, soil, veh) {
    const [x, y, z] = M, rn = Math.random, rnd = k => (rn() - .5) * k, D = [ca, 0, sa], gy = this.R.hf(x, z), P = q => [x + ca * q, y, z + sa * q], L = 1.15 * Math.pow(s, .8);
    this.add(t, .07, P(L * .9), [ca * 5 + vv[0], 0, sa * 5 + vv[1]], 0, L * .75, L * 1.05, [1, 1, 1], 1, { ty: FT.FLASH, al: D, st: 1.35 }); this.add(t, .06, P(.3 * s), [vv[0], 0, vv[1]], 0, 1.1 * s, 1.7 * s, [1.5, .95, .45], .8, { ty: FT.GLOW }); this.light(t, .14, M, 16 + 16 * s, [26 * s, 16 * s, 6 * s]);
    if (g.cal <= 30) return; for (const q of [-1, 1]) this.add(t, .06, [x - sa * q * L * .45, y, z + ca * q * L * .45], [vv[0], 0, vv[1]], 0, L * .6, L * .8, [1, 1, 1], .9, { ty: FT.FLASH, al: V3.norm([-sa * q - ca * .25, .1, ca * q - sa * .25]), st: .8 });
    for (let i = 0; i < 4; i++) this.puff(t + .01, .8 + rn() * .6, P(.5 * s), [ca * (9 - i * 2) * s + rnd(1.5), rnd(1), sa * (9 - i * 2) * s + rnd(1.5)], .22 * s, (.9 + rn() * .5) * s, [.55, .53, .50], .6, { h: .8, hl: .10, dr: 4, gr: 5 });
    for (let i = 0; i < 8; i++) this.puff(t + .02, 1.8 + rn() * 2, P(.3), [ca * (11 - i * 1.3) * s + rnd(1.6), .4 + rnd(.7), sa * (11 - i * 1.3) * s + rnd(1.6)], .3 * s, (1.3 + rn() * .6) * s + .2, [.74, .73, .70], .42, { ty: i & 1 ? FT.WISP : FT.BILLOW, dr: 2.4, gr: 2, b: .15 });
    if (veh && y - gy < 4) for (let i = 0; i < 12; i++) { const a = Math.atan2(sa, ca) + rnd(2.8), q = (3 + rn() * 7) * s; this.puff(t, 1.5 + rn() * 1.8, [x - ca * .6, gy + .12, z - sa * .6], [Math.cos(a) * q, .3 + rn() * .6, Math.sin(a) * q], .3 * s, (1.4 + rn() * .7) * s, soil, .42, { ty: i % 3 ? FT.WISP : FT.BILLOW, dr: 2.8, gr: 2.2 }); } // 포구 바람에 이는 땅의 먼지
  },
  // 불타는 차량. 시각만으로 정해지므로 되감아도 같은 모습이다
  burn(put, u, s, tm, y, LT) {
    const R = this.R, W = R.W, id = u.id; R.put(W.dynB.decS, s.x, y + .05, s.y, ...[[7.5, 0, 0], [0, 1, 0], [0, 0, 7.5]], 1, [.05, .045, .04, .6]);
    for (let i = 0; i < 36; i++) { const w = hash2(i, id, 3), k = Math.pow((tm * .06 + i / 36) % 1, 1.5), q = .5 + k * 2.4, wx = k * k * 22 + k * 5; put(s.x + wx + Math.sin(i * 2.1 + tm * .3) * q, y + 2 + 32 * k, s.y + wx * .4 + Math.cos(i * 1.7 + tm * .2) * q, (1.15 + 6 * k) * (.8 + .4 * w), V3.mul([.085, .08, .076], 1 + k * 1.6), .96 * Math.min(1, k * 60) * (1 - smooth(.5, 1, k)), i * 2.4 + tm * .12 * (w - .5), w, FT.BILLOW, .15 + k * .7, k < .06 ? .5 * (1 - k / .06) : 0, 1); }
    this.fires.push([s.x, y + 1.5, s.y]); const fk = .75 + .25 * Math.sin(tm * 13 + id) * Math.sin(tm * 7.3); LT.push({ p: [s.x, y + 2.6, s.y], r: 24, c: [15 * fk, 7 * fk, 1.8 * fk] }); const c = Math.cos(s.h), q = Math.sin(s.h);
    for (let i = 0; i < 9; i++) { const a = -1.9 + i * .42, b = (hash2(i, id, 8) - .5) * 1.7, z = (.7 + .75 * hash2(i, id, 7)) * (.9 + .2 * Math.sin(tm * 9 + i * 3)); put(s.x + c * a - q * b, y + 1.25 + z * 1.25, s.y + q * a + c * b, z, [1, 1, 1], .9, Math.sin(tm * 1.7 + i) * .13 - .12, hash2(i, id, 5), FT.FLAME, tm * (.95 + .5 * hash2(i, id, 6)) + i * .37, 1, 1.3); }
    for (let i = 0; i < 12; i++) { const k = (tm * .4 + i / 12) % 1; put(s.x + Math.sin(i * 5 + tm * 2) * (1 + k * 2) + k * 4, y + 2 + k * 10, s.y + Math.cos(i * 4 + tm * 1.6) * (1 + k * 2) + k * 1.5, .03, [1.9, .95, .3], 1 - k, 0, .5, FT.SPARK, 0, 0, 1.6); }
  },
};
