'use strict';
// WebGPU 후처리. 장면(형태, 재질, 그림자)은 js/gl.js 의 WebGL2 가 그리고, 그 결과를 16비트 실수 화소로 한 번에 넘겨받아
// 화면에서 셈하는 빛(되비친 빛, 틈새 그늘, 맞닿은 그림자, 빛이 드는 안개)과 마감(TAA, 블룸, ACES, 색 보정)을 WGSL 로 한다.
// WebGPU 나 drawingBufferStorage 가 없는 브라우저, 품질 '낮음'에서는 js/gl.js 의 후처리가 그대로 화면을 만든다.
//
// 넘겨받는 그림(칸은 위에서부터, 너비 W, 높이 H): 0 빛(rgb)과 볕의 몫(a) / 1 깊이 둘, 바탕색 둘 / 2 연기와 불꽃(미리 곱한 색) / 3 그림자 세 단(512칸)
const GP = { S: 512, FX: 200, FY: 112, FZ: 64, FN: 2, FF: 640, FAR: 3200 };
// 넘기기 전에 WebGL 에서 칸마다 채우는 셰이더. 깊이는 16비트 실수 하나로 모자라 큰 몫과 나머지로 나눈다
const PACK_GLSL = `uniform highp sampler2D uA,uB,uC,uD;uniform int uK;uniform ivec2 uO,uJt;uniform vec2 uNF;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy)-uO;if(uK==0){o=vec4(clamp(texelFetch(uA,p,0).rgb,0.,6e4),texelFetch(uB,p,0).a);return;}
 if(uK==1){float z=texelFetch(uC,p,0).r;z=z>=.99999?${GP.FAR}.:uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));float h=floor(z*4.)*.25;vec4 g=texelFetch(uB,p,0);vec3 q=floor(g.rgb*31.+.5);float m=q.r*32.+q.g+1.;o=vec4(h,z-h,texelFetch(uA,p,0).a<.5?-m:m,q.b/32.);return;}
 if(uK==2){o=texelFetch(uA,p,0);o.a=clamp(o.a,0.,1.);return;}
 p=p*4+uJt;o=vec4(texelFetch(uD,p+ivec2(2048,0),0).r,texelFetch(uD,p+ivec2(0,2048),0).r,texelFetch(uD,p+ivec2(2048,2048),0).r,1.);}`;

const WG_U = `struct U{pv:mat4x4f,R:vec4f,Q:vec4f,F:vec4f,eye:vec4f,sun:vec4f,sunC:vec4f,fogC:vec4f,top:vec4f,px:vec4f,hp:vec4f,off:vec4f,jit:vec4f,ex:vec4f,mix:vec4f,slope:vec4f,offs:vec4f,powr:vec4f,shT:vec4f,hiT:vec4f,pe:vec4f,SM:array<mat4x4f,3>,lp:array<vec4f,10>,lc:array<vec4f,10>};
@group(0)@binding(0) var<uniform> u:U;const PI=3.14159265;
fn ign(p:vec2f)->f32{return fract(52.9829189*fract(dot(p+u.off.z*5.588238,vec2f(.06711056,.00583715))));}
fn h21(q:vec2f)->f32{var p=fract(q*vec2f(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
fn vpos(uv:vec2f,z:f32)->vec3f{return vec3f((vec2f(uv.x*2.-1.,1.-uv.y*2.)-u.off.xy)*vec2f(u.R.w,u.Q.w)*z,z);}
fn vuv(p:vec3f)->vec2f{let n=p.xy/(p.z*vec2f(u.R.w,u.Q.w))+u.off.xy;return vec2f(n.x*.5+.5,.5-n.y*.5);}
fn rel(p:vec3f)->vec3f{return u.R.xyz*p.x+u.Q.xyz*p.y+u.F.xyz*p.z;}
fn lum(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
`;
const WG_CS = '@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u)';
// 깊이를 펴고, 절반 크기의 법선과 거리를 만든다
const WG_DEP = WG_U + `@group(0)@binding(1) var I:texture_2d<f32>;@group(0)@binding(2) var oZ:texture_storage_2d<r32float,write>;
${WG_CS}{let p=vec2i(id.xy);if(any(p>=vec2i(u.px.xy))){return;}let t=textureLoad(I,p+vec2i(0,i32(u.px.y)),0);textureStore(oZ,p,vec4f(t.x+t.y,0.,0.,0.));}`;
const WG_NRM = WG_U + `@group(0)@binding(1) var Z:texture_2d<f32>;@group(0)@binding(2) var oN:texture_storage_2d<rgba32float,write>;
fn P(p:vec2i)->vec3f{let q=clamp(p,vec2i(0),vec2i(u.px.xy)-1);return vpos((vec2f(q)+.5)*u.px.zw,textureLoad(Z,q,0).r);}
${WG_CS}{if(any(id.xy>=vec2u(u.hp.xy))){return;}let p=vec2i(id.xy)*2;let c=P(p);if(c.z>${GP.FAR - 200}.){textureStore(oN,id.xy,vec4f(0.,0.,-1.,c.z));return;}
 let r=P(p+vec2i(1,0))-c;let l=c-P(p-vec2i(1,0));let t=P(p-vec2i(0,1))-c;let b=c-P(p+vec2i(0,1));
 var n=normalize(cross(select(l,r,p.x==0||abs(r.z)<abs(l.z)),select(b,t,p.y>0&&abs(t.z)<abs(b.z))));if(dot(n,c)>0.){n=-n;}textureStore(oN,id.xy,vec4f(n,c.z));}`;
// 되비친 빛과 틈새 그늘을 한 번에 구한다. 둘레를 서른두 칸으로 나누어 가려진 칸을 비트로 적으므로(visibility bitmask) 가는 풀잎과 가지 뒤로도 빛이 든다.
// 가린 물체의 밝기를 새로 가린 칸만큼 더하면 그 물체에서 되비쳐 오는 빛이 된다
const WG_GI = WG_U + `@group(0)@binding(1) var I:texture_2d<f32>;@group(0)@binding(2) var N:texture_2d<f32>;@group(0)@binding(3) var o:texture_storage_2d<rgba16float,write>;
override SL:i32=2;override ST:i32=6;
fn sect(a:f32,b:f32)->u32{let s=u32(clamp(a,0.,1.)*32.);let n=u32(clamp(ceil((b-a)*32.-.5),0.,32.));if(n==0u||s>31u){return 0u;}let m=select((1u<<n)-1u,0xffffffffu,n>31u);return m<<s;}
${WG_CS}{let p=vec2i(id.xy);let hs=vec2i(u.hp.xy);if(any(p>=hs)){return;}let h=textureLoad(N,p,0);let z=h.w;if(z>1200.){textureStore(o,p,vec4f(0.,0.,0.,1.));return;}
 let n=h.xyz;let P=vpos((vec2f(p)+.25)*u.hp.zw,z)*.9985;let V=-normalize(P);let R=clamp(z*.09,1.6,14.);let Ra=clamp(z*.03,.45,2.6);let rp=min(R/(z*u.Q.w)*u.hp.y*.5,u.hp.y*.4);
 let j=ign(vec2f(p));let e=h21(vec2f(p)+u.off.z*1.37);var gi=vec3f(0.);var ao=0.;let th=clamp(z*.012,.25,2.);
 for(var s=0;s<SL;s++){let f=PI*(f32(s)+j)/f32(SL);let w=vec2f(cos(f),sin(f));let d=vec3f(w,0.);let od=d-V*dot(d,V);let ax=normalize(cross(d,V));let pn=n-ax*dot(n,ax);let pl=max(length(pn),1e-4);let na=sign(dot(od,pn))*acos(clamp(dot(pn,V)/pl,-1.,1.));var mg=0u;var ma=0u;
  for(var k=0;k<2;k++){let sd=f32(k)*2.-1.;for(var i=0;i<ST;i++){let t=(f32(i)+.15+.85*fract(e+f32(s)*.618+f32(k)*.37))/f32(ST);let q=p+vec2i(round(vec2f(w.x,-w.y)*sd*max(t*t*rp,f32(i)+1.)));if(any(q<vec2i(0))||any(q>=hs)){break;}
   let g=textureLoad(N,q,0);if(g.w>1200.){continue;}let D=vpos((vec2f(q)+.25)*u.hp.zw,g.w)-P;let L=length(D);if(L<1e-3){continue;}let fr=D/L;let bk=normalize(D-V*th);
   var a=vec2f(acos(clamp(dot(fr,V),-1.,1.)),acos(clamp(dot(bk,V),-1.,1.)));a=clamp((a*sd-na+PI*.5)/PI,vec2f(0.),vec2f(1.));let b=sect(min(a.x,a.y),max(a.x,a.y));
   let nw=countOneBits(b&~mg);if(nw>0u&&L<R*1.6){let c=textureLoad(I,min(q*2+vec2i(i32(e*2.),i32(j*2.)),vec2i(u.px.xy)-1),0).rgb;let fl=smoothstep(R*1.6,R*.7,L);gi+=c*min(1.,7./max(lum(c),.01))*(f32(nw)/32.*fl*max(dot(n,fr),0.)*(max(-dot(g.xyz,fr),0.)*.8+.2));}
   mg|=b;if(L<Ra*(.6+.8*j)){ma|=b;}}}
  ao+=1.-f32(countOneBits(ma))/32.;}
 let fd=smoothstep(1100.,500.,z);textureStore(o,p,vec4f(gi/f32(SL)*1.57*fd,mix(1.,ao/f32(SL),fd)));}`;
// 지난 프레임의 값을 제자리로 되짚어 섞는다
const WG_GT = WG_U + `@group(0)@binding(1) var A:texture_2d<f32>;@group(0)@binding(2) var H:texture_2d<f32>;@group(0)@binding(3) var N:texture_2d<f32>;@group(0)@binding(4) var M:texture_2d<f32>;@group(0)@binding(5) var o:texture_storage_2d<rgba16float,write>;
${WG_CS}{let p=vec2i(id.xy);let hs=vec2i(u.hp.xy);if(any(p>=hs)){return;}let c=textureLoad(A,p,0);let z=textureLoad(N,p,0).w;if(u.off.w<.5||z>1200.){textureStore(o,p,c);return;}
 var m=vec4f(0.);var m2=vec4f(0.);for(var y=-1;y<2;y++){for(var x=-1;x<2;x++){let t=textureLoad(A,clamp(p+vec2i(x,y),vec2i(0),hs-1),0);m+=t;m2+=t*t;}}m/=9.;let s=sqrt(max(m2/9.-m*m,vec4f(0.)))*1.6+.004;
 let q=u.pv*vec4f(rel(vpos((vec2f(p)+.25)*u.hp.zw,z)),1.);let v=vec2f(q.x/q.w*.5+.5,.5-q.y/q.w*.5)*u.hp.xy-.25;let i=floor(v);let f=v-i;var a=vec4f(0.);var w=0.;
 for(var k=0;k<4;k++){let e=vec2i(k&1,k>>1);let r=vec2i(i)+e;if(any(r<vec2i(0))||any(r>=hs)){continue;}let g=(1.-abs(f32(e.x)-f.x))*(1.-abs(f32(e.y)-f.y))*step(abs(textureLoad(M,r,0).w-q.w),q.w*.04+.1);a+=textureLoad(H,r,0)*g;w+=g;}
 if(w<.05){textureStore(o,p,m);return;}a/=w;textureStore(o,p,mix(clamp(a,m-s,m+s),c,.09));}`;
// 같은 면끼리만 섞어 거칠음을 지운다
const WG_GB = WG_U + `@group(0)@binding(1) var A:texture_2d<f32>;@group(0)@binding(2) var N:texture_2d<f32>;@group(0)@binding(3) var o:texture_storage_2d<rgba16float,write>;override K:i32=1;
${WG_CS}{let p=vec2i(id.xy);let hs=vec2i(u.hp.xy);if(any(p>=hs)){return;}let h=textureLoad(N,p,0);var s=textureLoad(A,p,0);if(h.w>1200.){textureStore(o,p,s);return;}let P=vpos((vec2f(p)+.25)*u.hp.zw,h.w);var w=1.;
 for(var y=-1;y<2;y++){for(var x=-1;x<2;x++){if(x==0&&y==0){continue;}let q=p+vec2i(x,y)*K;if(any(q<vec2i(0))||any(q>=hs)){continue;}let g=textureLoad(N,q,0);let D=vpos((vec2f(q)+.25)*u.hp.zw,g.w)-P;let t=exp(-abs(dot(h.xyz,D))/(h.w*.004+.03))*pow(max(dot(h.xyz,g.xyz),0.),4.)*select(.6,.8,x*y==0);s+=textureLoad(A,q,0)*t;w+=t;}}textureStore(o,p,s/w);}`;
// 안개 상자: 화면을 200×112×64 칸으로 나누어 칸마다 짙기와 볕이 드는지를 적는다
const WG_FOG = WG_U + `fn fz(s:f32)->f32{return ${GP.FN}.*pow(${GP.FF / GP.FN}.,s);}const FS=vec3f(${GP.FX}.,${GP.FY}.,${GP.FZ}.);`;
const WG_FI = WG_FOG + `@group(0)@binding(1) var I:texture_2d<f32>;@group(0)@binding(2) var H:texture_3d<f32>;@group(0)@binding(3) var o:texture_storage_3d<rgba16float,write>;@group(0)@binding(4) var sm:sampler;
fn n3(x:vec3f)->f32{let i=floor(x);var f=x-i;f=f*f*(3.-2.*f);let a=i.xy+i.z*vec2f(37.,17.);let b=a+vec2f(37.,17.);return mix(mix(mix(h21(a),h21(a+vec2f(1.,0.)),f.x),mix(h21(a+vec2f(0.,1.)),h21(a+vec2f(1.,1.)),f.x),f.y),mix(mix(h21(b),h21(b+vec2f(1.,0.)),f.x),mix(h21(b+vec2f(0.,1.)),h21(b+vec2f(1.,1.)),f.x),f.y),f.z);}
fn shad(w:vec3f)->f32{for(var k=0;k<3;k++){let c=(u.SM[k]*vec4f(w,1.)).xyz;if(max(max(abs(c.x),abs(c.y)),abs(c.z))<.97){let q=(c.xy*.5+.5)*${GP.S}.;let t=textureLoad(I,vec2i(i32(q.x),3*i32(u.px.y)+${GP.S - 1}-i32(q.y)),0);return step(c.z*.5+.5-.0015,select(select(t.z,t.y,k==1),t.x,k==0));}}return 1.;}
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) id:vec3u){if(any(id>=vec3u(FS))){return;}
 let j=vec3f(h21(vec2f(id.xy)+f32(id.z)*3.1+u.off.z*.73),h21(vec2f(id.yx)+f32(id.z)*1.7+u.off.z*1.31),h21(vec2f(id.xy)*1.3+f32(id.z)*5.3+u.off.z*2.17));
 let c=(vec3f(id)+j)/FS;let w=u.eye.xyz+rel(vpos(c.xy,fz(c.z)));let y=w.y-u.eye.w;let b=exp(-clamp(y*.016,-1.,12.));
 let nn=n3(vec3f(w.x+u.jit.z*1.3,w.y*2.2,w.z+u.jit.z*.6)*.035)*.65+n3(vec3f(w.x+u.jit.z*2.1,w.y*2.,w.z)*.11)*.35;
 let d=b*(.55+.9*nn)+u.top.w*exp(-max(y,0.)*.16)*smoothstep(.25,.75,nn);var li=0.;for(var i=0;i<i32(u.mix.w);i++){let D=u.lp[i].xyz-w;let l2=dot(D,D);let f=max(0.,1.-l2/(u.lp[i].w*u.lp[i].w));li+=u.lc[i].w*f*f/(1.+l2*.06);}
 var v=vec4f(d*shad(w),d,li*d,b);if(u.off.w>.5){let m=(vec3f(id)+.5)/FS;let q=u.pv*vec4f(rel(vpos(m.xy,fz(m.z))),1.);let h=vec3f(q.x/q.w*.5+.5,.5-q.y/q.w*.5,log(q.w/${GP.FN}.)/log(${GP.FF / GP.FN}.));if(q.w>${GP.FN}.&&all(h>vec3f(0.))&&all(h<vec3f(1.))){let g=textureSampleLevel(H,sm,h,0.);v=vec4f(mix(g.xyw,v.xyw,.08),mix(g.z,v.z,.5)).xywz;}}textureStore(o,id,v);}`;
// 눈에서부터 쌓는다: 볕을 받아 흩어진 양, 짙기의 비, 볕이 든 몫, 불빛
const WG_FA = WG_FOG + `@group(0)@binding(1) var A:texture_3d<f32>;@group(0)@binding(2) var o:texture_storage_3d<rgba16float,write>;
${WG_CS}{if(id.x>=${GP.FX}u||id.y>=${GP.FY}u){return;}let q=vpos((vec2f(id.xy)+.5)/FS.xy,1.);let k=length(q);var s=vec4f(0.);var T=1.;var z0=0.;var S=0.;var L=0.;
 for(var i=0;i<${GP.FZ};i++){let z=fz((f32(i)+1.)/FS.z);let l=(z-z0)*k;z0=z;let v=textureLoad(A,vec3i(vec2i(id.xy),i),0);let e=u.fogC.w*l;S+=v.x*e*T;L+=v.z*l*T;T*=exp(-v.y*e);s+=vec4f(v.x,v.y,0.,v.w)*l;textureStore(o,vec3i(vec2i(id.xy),i),vec4f(S,s.y/max(s.w,1e-4),s.x/max(s.y,1e-4),L*.0006));}}`;
// 모두 합치기: 볕에는 맞닿은 그림자를, 둘레빛에는 틈새 그늘을 곱하고, 되비친 빛과 안개와 연기를 얹는다
const WG_CMP = WG_FOG + `@group(0)@binding(1) var I:texture_2d<f32>;@group(0)@binding(2) var Z:texture_2d<f32>;@group(0)@binding(3) var G:texture_2d<f32>;@group(0)@binding(4) var N:texture_2d<f32>;@group(0)@binding(5) var V:texture_3d<f32>;@group(0)@binding(6) var sm:sampler;@group(0)@binding(7) var o:texture_storage_2d<rgba16float,write>;override CN:i32=18;
fn glow(d:vec3f)->vec3f{let s=max(dot(d,u.sun.xyz),0.);return u.sunC.rgb*(pow(s,5.)*.09+pow(s,32.)*.14);}
fn skyc(d:vec3f)->vec3f{return mix(u.fogC.rgb,u.top.rgb,pow(clamp(d.y,0.,1.),.5));}
// 맞닿은 그림자: 그림자 지도가 놓치는 가까운 틈을 해 쪽으로 화면을 짚어 가며 찾는다
fn cont(P:vec3f,j:f32)->f32{let L=vec3f(dot(u.sun.xyz,u.R.xyz),dot(u.sun.xyz,u.Q.xyz),dot(u.sun.xyz,u.F.xyz));let len=clamp(P.z*.035,.22,2.4);let th=len*.3+P.z*.0015;let bi=P.z*.0009+.006;let a=vuv(P)*u.px.xy;
 for(var i=0;i<CN;i++){let t=(f32(i)+.2+.8*j)/f32(CN);let q=P+L*(len*t);if(q.z<.1){break;}let v=vuv(q)*u.px.xy;if(dot(v-a,v-a)<2.){continue;}let p=vec2i(v);if(any(p<vec2i(0))||any(p>=vec2i(u.px.xy))){break;}let d=q.z-textureLoad(Z,p,0).r;if(d>bi&&d<th){return smoothstep(.55,1.,t);}}return 1.;}
${WG_CS}{let p=vec2i(id.xy);if(any(p>=vec2i(u.px.xy))){return;}let H=i32(u.px.y);let a=textureLoad(I,p,0);let b=textureLoad(I,p+vec2i(0,H),0);let z=textureLoad(Z,p,0).r;let uv=(vec2f(p)+.5)*u.px.zw;let P=vpos(uv,z);let r=rel(P);let l=length(r);let d=r/l;var c=a.rgb;let sky=z>${GP.FAR - 2}.;
 let vz=clamp(log(max(z,${GP.FN}.)/${GP.FN}.)/log(${GP.FF / GP.FN}.),0.,1.);let v=textureSampleLevel(V,sm,vec3f(uv+(vec2f(ign(vec2f(p)),h21(vec2f(p)+u.off.z))-.5)/FS.xy*.8,vz-.5/FS.z),0.);
 if(!sky){let m=abs(b.z)-1.;let g=vec3f(floor(m/32.),m%32.,b.w*32.)/31.;let al=g*g;
  let hv=(vec2f(p)+.5)*.5-.25;let hi=floor(hv);let f=hv-hi;var s=vec4f(0.);var w=0.;for(var k=0;k<4;k++){let e=vec2i(k&1,k>>1);let q=clamp(vec2i(hi)+e,vec2i(0),vec2i(u.hp.xy)-1);let t=((1.-abs(f32(e.x)-f.x))*(1.-abs(f32(e.y)-f.y))+.02)/(abs(textureLoad(N,q,0).w-z)/z+.002);s+=textureLoad(G,q,0)*t;w+=t;}s/=w;
  var cs=1.;if(a.a>.03&&u.sun.w>0.&&z<500.){cs=mix(1.,cont(P*.9995,ign(vec2f(p))),u.sun.w*smoothstep(500.,300.,z));}
  c=c*(a.a*cs+(1.-a.a)*mix(1.,pow(s.a,u.mix.y),.9))+al*s.rgb*u.mix.x;
  let hy=clamp(r.y*.016,-12.,12.);var gg=exp(-clamp((u.eye.y-u.eye.w)*.016,-1.,12.));if(abs(hy)>.001){gg*=(1.-exp(-hy))/hy;}let up=smoothstep(40.,250.,r.y);
  let vis=mix(v.z,1.,clamp(1.-${GP.FF}./z,0.,1.));let k=1.-exp(-pow(l*u.fogC.w*mix(1.,min(gg,1.6),mix(.75,.95,up))*mix(v.y,1.,clamp(1.-${GP.FF}./z,0.,1.)),1.5));c=mix(c,mix(u.fogC.rgb,skyc(d),up)*(.62+.38*vis)+glow(d)*vis,k);}
 let ct=dot(d,u.sun.xyz);c+=u.sunC.rgb*v.x*u.mix.z*(.64/pow(1.36-1.2*ct,1.5)*.08+.05)+u.lc[0].rgb*v.w;
 let q=textureLoad(I,p+vec2i(0,2*H),0);c=c*(1.-q.a)+q.rgb;textureStore(o,p,vec4f(max(c,vec3f(0.)),select(1.,0.,b.z<0.)));}`;
const WG_TAA = WG_U + `@group(0)@binding(1) var A:texture_2d<f32>;@group(0)@binding(2) var H:texture_2d<f32>;@group(0)@binding(3) var Z:texture_2d<f32>;@group(0)@binding(4) var sm:sampler;@group(0)@binding(5) var o:texture_storage_2d<rgba16float,write>;
fn tw(c:vec3f)->vec3f{return c/(1.+max(c.r,max(c.g,c.b)));}fn ti(c:vec3f)->vec3f{return c/max(1.-max(c.r,max(c.g,c.b)),.001);}
fn yc(c:vec3f)->vec3f{return vec3f(dot(c,vec3f(.25,.5,.25)),dot(c,vec3f(.5,0.,-.5)),dot(c,vec3f(-.25,.5,-.25)));}fn cy(c:vec3f)->vec3f{let t=c.x-c.z;return vec3f(t+c.y,c.x+c.z,t-c.y);}
fn hs(q:vec2f)->vec4f{return vec4f(textureSampleLevel(H,sm,q,0.).rgb,1.);}
${WG_CS}{let p=vec2i(id.xy);let mx=vec2i(u.px.xy)-1;if(any(p>mx)){return;}var s=vec3f(0.);var m1=s;var m2=s;var lo=vec3f(1e3);var hi=vec3f(-1e3);var ws=0.;var z=1e9;var al=1.;var zo=vec2f(0.);
 for(var y=-1;y<2;y++){for(var x=-1;x<2;x++){let q=clamp(p+vec2i(x,y),vec2i(0),mx);let t=textureLoad(A,q,0);let c=yc(tw(t.rgb));let e=vec2f(f32(x),-f32(y))-u.jit.xy;let w=exp(-2.2*dot(e,e));s+=c*w;ws+=w;m1+=c;m2+=c*c;lo=min(lo,c);hi=max(hi,c);al=min(al,t.a);let d=textureLoad(Z,q,0).r;if(d<z){z=d;zo=vec2f(f32(x),f32(y));}}}
 s/=ws;let uv=(vec2f(p)+.5)*u.px.zw;let n=uv+zo*u.px.zw;let h=u.pv*vec4f(rel(vpos(n,z)),1.);let v=vec2f(h.x/h.w*.5+.5,.5-h.y/h.w*.5)-n;let q=uv+v;
 if(u.off.w<.5||any(q<vec2f(0.))||any(q>vec2f(1.))){textureStore(o,p,vec4f(ti(cy(s)),1.));return;}
 let P=u.px.zw;let fq=q*u.px.xy-.5;let i=floor(fq);let f=fq-i;let w0=f*(-.5+f*(1.-.5*f));let w1=1.+f*f*(-2.5+1.5*f);let w2=f*(.5+f*(2.-1.5*f));let w3=f*f*(-.5+.5*f);let wc=w1+w2;let c0=(i-.5)*P;let c1=(i+.5+w2/wc)*P;let c3=(i+2.5)*P;
 let g=hs(vec2f(c1.x,c0.y))*wc.x*w0.y+hs(vec2f(c0.x,c1.y))*w0.x*wc.y+hs(c1)*wc.x*wc.y+hs(vec2f(c3.x,c1.y))*w3.x*wc.y+hs(vec2f(c1.x,c3.y))*wc.x*w3.y;
 var b=yc(tw(max(g.rgb/g.a,vec3f(0.))));m1/=9.;let mv=min(length(v*u.px.xy),1.);let sd=sqrt(max(m2/9.-m1*m1,vec3f(0.)))*mix(1.6,1.05,mv);let a0=max(lo,m1-sd);let a1=min(hi,m1+sd);
 let r=b-m1;let k=abs(r)/max((a1-a0)*.5+abs((a1+a0)*.5-m1),vec3f(1e-4));let t=max(k.x,max(k.y,k.z));if(t>1.){b=m1+r/t;}textureStore(o,p,vec4f(ti(cy(mix(b,s,mix(mix(.06,.12,mv),.34,1.-al)))),1.));}`;
// 블룸: 밝기에 문턱을 두지 않고 여섯 단으로 줄였다가 다시 넓힌다. 첫 단에서는 홀로 튀는 점을 눌러 반짝임을 막는다
const WG_BD = WG_U + `@group(0)@binding(1) var A:texture_2d<f32>;@group(0)@binding(2) var sm:sampler;@group(0)@binding(3) var o:texture_storage_2d<rgba16float,write>;override K:i32=0;
${WG_CS}{let D=vec2f(textureDimensions(o));if(any(vec2f(id.xy)>=D)){return;}let v=(vec2f(id.xy)+.5)/D;let e=1./vec2f(textureDimensions(A));var s=vec3f(0.);var w=0.;
 for(var i=0;i<5;i++){var f=vec2f(0.);if(i>0){f=(vec2f(f32((i-1)&1),f32((i-1)>>1))*2.-1.)*e*1.2;}let c=min(textureSampleLevel(A,sm,v+f,0.).rgb,vec3f(60.));var t=select(1.,3.,i==0);if(K==0){t/=1.+max(c.r,max(c.g,c.b));}s+=c*t;w+=t;}textureStore(o,id.xy,vec4f(s/w,1.));}`;
const WG_BU = WG_U + `@group(0)@binding(1) var A:texture_2d<f32>;@group(0)@binding(2) var B:texture_2d<f32>;@group(0)@binding(3) var sm:sampler;@group(0)@binding(4) var o:texture_storage_2d<rgba16float,write>;
${WG_CS}{let D=vec2f(textureDimensions(o));if(any(vec2f(id.xy)>=D)){return;}let v=(vec2f(id.xy)+.5)/D;let e=1./vec2f(textureDimensions(A));var s=vec3f(0.);for(var y=-1;y<2;y++){for(var x=-1;x<2;x++){s+=textureSampleLevel(A,sm,v+vec2f(f32(x),f32(y))*e,0.).rgb*f32((2-abs(x))*(2-abs(y)));}}textureStore(o,id.xy,vec4f(mix(textureLoad(B,id.xy,0).rgb,s/16.,.62),1.));}`;
// 마감: 또렷하게, 블룸, 노출, ACES(RRT+ODT 근사, S. Hill), 색 보정(slope/offset/power 와 어두운 곳·밝은 곳의 색조), 비네트, 낟알
const WG_FIN = WG_U + `@group(0)@binding(1) var A:texture_2d<f32>;@group(0)@binding(2) var B:texture_2d<f32>;@group(0)@binding(3) var sm:sampler;
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);}
fn aces(x:vec3f)->vec3f{let a=mat3x3f(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;let b=(a*(a+.0245786)-.000090537)/(a*(.983729*a+.432951)+.238081);return clamp(mat3x3f(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*b,vec3f(0.),vec3f(1.));}
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f{let v=q.xy*u.px.zw;var c=textureLoad(A,vec2i(q.xy),0).rgb;var s=vec3f(0.);for(var i=0;i<4;i++){s+=min(textureSampleLevel(A,sm,v+(vec2f(f32(i&1),f32(i>>1))*2.-1.)*u.px.zw*.7,0.).rgb,vec3f(8.));}
 c=max(c+(min(c,vec3f(8.))-s*.25)*.5*u.ex.z,vec3f(0.));c=mix(c,textureSampleLevel(B,sm,v,0.).rgb,u.ex.y);c=aces(c*u.ex.x);c=pow(c,vec3f(1./2.2));
 c=pow(max(c*u.slope.rgb+u.offs.rgb,vec3f(0.)),u.powr.rgb);let l=lum(c);c=mix(vec3f(l),c,u.slope.w);c*=mix(u.shT.rgb,u.hiT.rgb,smoothstep(.05,.85,l));c=mix(c,c*c*(3.-2.*c),u.offs.w);
 let e=v-.5;c*=1.-dot(e,e)*u.powr.w;c+=(h21(q.xy+fract(u.jit.z)*61.)-.5)*.014;return vec4f(clamp(c,vec3f(0.),vec3f(1.))*u.ex.w,1.);}`;

// 색 보정의 바탕: 날씨와 계절마다 다르다. e 노출, s 채도, k 대비, sl 배율, of 바닥, pw 휘기, sh/hi 어두운 곳과 밝은 곳의 색조, m 땅안개, v 빛줄기의 세기
const GRADE = {
  clear: { e: 1.2, s: 1.06, k: .14, sl: [1, 1, 1], of: [0, .002, .006], pw: [1, 1, 1.01], sh: [.95, .99, 1.06], hi: [1.02, 1, .975], m: 0, v: .5 },
  dull: { e: 1.45, s: .92, k: .12, sl: [1, 1, .99], of: [0, .002, .005], pw: [1.01, 1, 1], sh: [.96, 1, 1.04], hi: [1.01, 1.005, .975], m: .5, v: .6 },
  dawn: { e: 1.16, s: .98, k: .16, sl: [1.01, 1, .99], of: [0, .001, .008], pw: [1, 1.01, 1.01], sh: [.93, .98, 1.1], hi: [1.04, 1, .94], m: .55, v: .42 },
  night: { e: 2.5, s: .66, k: .08, sl: [1, 1, 1], of: [0, .002, .006], pw: [1, 1, 1], sh: [.97, 1, 1.05], hi: [1.03, 1, .96], m: .8, v: .8 },
  snow: { e: 1.0, s: .86, k: .12, sl: [.995, 1, 1.01], of: [0, .002, .006], pw: [1.01, 1, .99], sh: [.94, .99, 1.07], hi: [1.02, 1.005, .975], m: .2, v: .8 },
};
class Gpu {
  // 되면 화면을 넘겨받고, 안 되면 조용히 null 을 준다
  static async open(R) {
    try {
      const gl = R.gl; if (!navigator.gpu || !gl.drawingBufferStorage || !R.hdr || !gl.getExtension('EXT_color_buffer_float') || new URLSearchParams(location.search).get('gpu') === '0') return null;
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad || ad.info && ad.info.isFallbackAdapter) return null;
      const m = ad.limits.maxTextureDimension2D, dev = await ad.requestDevice({ requiredLimits: { maxTextureDimension2D: Math.min(m, 16384) } }), G = new Gpu(R, dev); await G.build(); return G;
    } catch (e) { console.warn('WebGPU', e); return null; }
  }
  constructor(R, dev) {
    this.R = R; this.dev = dev; this.max = dev.limits.maxTextureDimension2D; this.f32 = new Float32Array(264); this.ub = dev.createBuffer({ size: this.f32.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.sm = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    const cv = this.cv = document.createElement('canvas'); cv.id = 'gp'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none'; R.cv.after(cv); this.cx = cv.getContext('webgpu'); this.fmt = navigator.gpu.getPreferredCanvasFormat(); this.cx.configure({ device: dev, format: this.fmt, alphaMode: 'opaque' });
    dev.lost.then(e => { console.warn('WebGPU', e.message); if (R.gp === this) { this.show(0); R.gp = null; R.gpOn = undefined; } }); dev.onuncapturederror = e => { if (!this.er) console.error('WebGPU', e.error.message); this.er = (this.er || 0) + 1; };
  }
  async build() {
    const d = this.dev, C = (code, constants) => d.createComputePipelineAsync({ layout: 'auto', compute: { module: d.createShaderModule({ code }), entryPoint: 'main', constants } }), L = { dep: C(WG_DEP), nrm: C(WG_NRM), gi2: C(WG_GI, { SL: 3, ST: 8 }), gi1: C(WG_GI, { SL: 1, ST: 6 }), gt: C(WG_GT), gb1: C(WG_GB, { K: 1 }), gb2: C(WG_GB, { K: 2 }), gb4: C(WG_GB, { K: 4 }), fi: C(WG_FI), fa: C(WG_FA), cmp: C(WG_CMP), taa: C(WG_TAA), bd0: C(WG_BD, { K: 0 }), bd: C(WG_BD, { K: 1 }), bu: C(WG_BU) }, P = this.P = {};
    for (const k in L) P[k] = await L[k]; const m = d.createShaderModule({ code: WG_FIN }); P.fin = await d.createRenderPipelineAsync({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: this.fmt }] }, primitive: { topology: 'triangle-list' } });
    const F = { size: [GP.FX, GP.FY, GP.FZ], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }; this.fv = [d.createTexture(F), d.createTexture(F), d.createTexture(F)].map(t => t.createView());
  }
  show(on) { this.cv.style.display = on ? '' : 'none'; this.R.cv.style.opacity = on ? '0' : ''; this.pv = null; }
  // 넘겨받을 그림의 크기. 그림이 너무 크면 0
  fit(w, h) { const W = Math.max(w, GP.S), H = h * 3 + GP.S; return W <= this.max && H <= this.max ? [W, H] : null; }
  size(w, h) {
    this.w = w; this.h = h; this.cv.width = w; this.cv.height = h; const d = this.dev, U = GPUTextureUsage, hw = this.hw = w >> 1, hh = this.hh = h >> 1; if (this.all) for (const t of this.all) t.destroy(); this.all = []; const mk = (W, H, format, usage = U.STORAGE_BINDING | U.TEXTURE_BINDING) => { const t = d.createTexture({ size: [Math.max(1, W), Math.max(1, H)], format, usage }); this.all.push(t); return t; }, v = (...a) => mk(...a).createView(), f = 'rgba16float';
    const [IW, IH] = this.fit(w, h); this.I = mk(IW, IH, f, U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT); const I = this.I.createView(), Z = v(w, h, 'r32float'), N = [v(hw, hh, 'rgba32float'), v(hw, hh, 'rgba32float')], g = [v(hw, hh, f), v(hw, hh, f)], gh = [v(hw, hh, f), v(hw, hh, f)], C = v(w, h, f), T = [v(w, h, f), v(w, h, f)], dn = [], up = []; for (let i = 1; i < 7; i++) { dn.push(v(w >> i, h >> i, f)); if (i < 6) up.push(v(w >> i, h >> i, f)); }
    const B = (p, ...r) => d.createBindGroup({ layout: this.P[p].getBindGroupLayout(0), entries: [{ buffer: this.ub }, ...r].map((resource, binding) => ({ binding, resource })).slice(/^b/.test(p) ? 1 : 0) }), sm = this.sm, V = this.fv, D = (a, b) => [Math.ceil(a / 8), Math.ceil(b / 8)], F = D(w, h), H = D(hw, hh);
    // 두 프레임을 번갈아 쓴다. 한 칸은 [셰이더, 묶음, 칸 수]
    this.seq = [0, 1].map(k => { const o = 1 - k, q = [['dep', B('dep', I, Z), F], ['nrm', B('nrm', Z, N[k]), H], ['gi', [B('gi1', I, N[k], g[0]), B('gi2', I, N[k], g[0])], H], ['gt', B('gt', g[0], gh[o], N[k], N[o], gh[k]), H], ['gb1', B('gb1', gh[k], N[k], g[0]), H], ['gb2', B('gb2', g[0], N[k], g[1]), H], ['gb4', B('gb4', g[1], N[k], g[0]), H],
      ['fi', B('fi', I, V[o], V[k], sm), [GP.FX / 4, GP.FY / 4, GP.FZ / 4]], ['fa', B('fa', V[k], V[2]), D(GP.FX, GP.FY)], ['cmp', B('cmp', I, Z, g[0], N[k], V[2], sm, C), F], ['taa', B('taa', C, T[o], Z, sm, T[k]), F]];
      dn.forEach((t, i) => q.push([i ? 'bd' : 'bd0', B(i ? 'bd' : 'bd0', i ? dn[i - 1] : T[k], sm, t), D(w >> i + 1, h >> i + 1)])); for (let i = 4; i >= 0; i--) q.push(['bu', B('bu', i === 4 ? dn[5] : up[i + 1], dn[i], sm, up[i]), D(w >> i + 1, h >> i + 1)]); q.fin = B('fin', T[k], up[0], sm); return q; }); this.pv = null;
  }
  // 화면 한 장. o: { VP 흔들지 않은 투영, L 해, l 선형 빛, np 연기 수 }
  frame(VP, L) {
    const R = this.R, d = this.dev, E = R.env, l = E.lin, f = this.f32, k = R.fr & 1, a = this.pv, e = R.eye, W = this.w, H = this.h, t = Math.tan(R.fov / 2), dk = E.sunC[1] < .3, G = GRADE[dk ? 'night' : E.snow ? 'snow' : E.kind === 'dawn' ? 'dawn' : E.sunC[1] < .5 ? 'dull' : 'clear'], dull = E.sunC[1] < .5, K = this.k || {}; /* k: 시험할 때 효과를 하나씩 끄는 배율 */
    d.queue.copyExternalImageToTexture({ source: R.cv }, { texture: this.I, premultipliedAlpha: true }, [R.cv.width, R.cv.height]);
    // 지난 프레임의 투영을 지금 눈에 견준 자리로 옮겨 둔다. 자리 값이 작아져 셈이 정확하다
    if (a) for (let r = 0; r < 4; r++) { for (let c = 0; c < 3; c++) f[c * 4 + r] = a[c * 4 + r]; f[12 + r] = a[r] * e[0] + a[4 + r] * e[1] + a[8 + r] * e[2] + a[12 + r]; }
    const li = Math.min(10, R.lights.length), q = R.q > 1, c = R.cam; let n = 16; const v = (x, w) => { f[n++] = x[0]; f[n++] = x[1]; f[n++] = x[2]; f[n++] = w; };
    v(R.R, t * R.cw / R.ch); v(R.U, t); v(R.F, R.near); v(e, R.hb); v(L, (dull && !dk ? .4 : dk ? .4 : .62) * (K.cs ?? 1)); v(l.sun, 0); v(l.fog, E.fog * (R.fogK ?? 1)); v(l.top, G.m); v([W, H, 1 / W], 1 / H); v([this.hw, this.hh, 2 / W], 2 / H); v([c.sx || 0, c.sy || 0, R.fr % 64], a ? 1 : 0); v([R.jit[0], R.jit[1], R.tm % 5000], 0);
    v([G.e, .055, q ? .55 : .4], R.fade); v([K.gi ?? 1, 1.25 * (K.ao ?? 1), G.v * (K.fog ?? 1)], li); v(G.sl, G.s); v(G.of, G.k); v(G.pw, .42); v(G.sh, 0); v(G.hi, 0); v(e, 0); for (let i = 1; i < 4; i++) { f.set(R.SMs.subarray(i * 16, i * 16 + 16), n); n += 16; } if (R.q < 1) f.set(f.subarray(n - 48, n - 32), n - 16);
    const s = [0, 0, 0]; for (let i = 0; i < 10; i++) { const o = R.lights[i], y = i < li ? Math.max(...o.c) : 0; f[n + i * 4] = f[n + i * 4 + 1] = f[n + i * 4 + 2] = 0; f[n + i * 4 + 3] = 1; f[n + 43 + i * 4] = y; if (y) { f.set(o.p, n + i * 4); f[n + i * 4 + 3] = o.r; for (let j = 0; j < 3; j++) s[j] += o.c[j]; } } const mx = Math.max(...s, 1e-6); for (let j = 0; j < 3; j++) f[n + 40 + j] = s[j] / mx;
    d.queue.writeBuffer(this.ub, 0, f); const enc = d.createCommandEncoder(), S = this.seq[k], ps = enc.beginComputePass(); for (const [p, b, g] of S) { const gi = p === 'gi'; ps.setPipeline(this.P[gi ? q ? 'gi2' : 'gi1' : p]); ps.setBindGroup(0, gi ? b[q ? 1 : 0] : b); ps.dispatchWorkgroups(...g); } ps.end();
    const r = enc.beginRenderPass({ colorAttachments: [{ view: this.cx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] }); r.setPipeline(this.P.fin); r.setBindGroup(0, S.fin); r.draw(3); r.end(); d.queue.submit([enc.finish()]); this.pv = VP;
  }
}
