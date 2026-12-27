'use strict';
// 화면을 싸고 곱게 그리는 장치들: 보이지 않는 것 걸러 내기, 여러 프레임을 섞는 계단 현상 제거(TAA)
const TAA_GLSL = `uniform sampler2D uA,uH,uDep;uniform vec2 uPx,uJ;uniform mat4 uRe;uniform float uNew;
vec3 tw(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 ti(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),.001);}
vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 cy(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),mx=textureSize(uA,0)-1;vec3 s=vec3(0.),m1=vec3(0.),m2=vec3(0.),lo=vec3(1e3),hi=vec3(-1e3);float ws=0.,z=1.,al=1.;vec2 zo=vec2(0.);
 for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 q=clamp(p+ivec2(x,y),ivec2(0),mx);vec4 t=texelFetch(uA,q,0);vec3 c=yc(tw(max(t.rgb,0.)));vec2 e=vec2(x,y)-uJ;float w=exp(-2.2*dot(e,e));s+=c*w;ws+=w;m1+=c;m2+=c*c;lo=min(lo,c);hi=max(hi,c);al=min(al,t.a);float d=texelFetch(uDep,q,0).r;if(d<z){z=d;zo=vec2(x,y);}}
 s/=ws;if(uNew>.5){o=vec4(ti(cy(s)),1.);return;}
 // 이 점이 지난 프레임에 있던 자리. 가장 가까운 이웃의 깊이를 써서 윤곽이 물체를 따라가게 한다
 vec2 n=(u+zo*uPx)*2.-1.;vec4 h=uRe*vec4(n,z*2.-1.,1.);vec2 v=(h.xy/h.w-n)*.5,q=u+v;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.){o=vec4(ti(cy(s)),1.);return;}
 // 지난 화면은 Catmull-Rom 으로 읽어 움직일 때 흐려지지 않게 한다
 vec2 f=q/uPx-.5,i=floor(f);f-=i;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),wc=w1+w2,c0=(i-.5)*uPx,c1=(i+.5+w2/wc)*uPx,c3=(i+2.5)*uPx;
 vec4 g=vec4(texture(uH,vec2(c1.x,c0.y)).rgb,1.)*wc.x*w0.y+vec4(texture(uH,vec2(c0.x,c1.y)).rgb,1.)*w0.x*wc.y+vec4(texture(uH,c1).rgb,1.)*wc.x*wc.y+vec4(texture(uH,vec2(c3.x,c1.y)).rgb,1.)*w3.x*wc.y+vec4(texture(uH,vec2(c1.x,c3.y)).rgb,1.)*wc.x*w3.y;
 vec3 b=yc(tw(max(g.rgb/g.a,0.)));m1/=9.;float mv=length(v/uPx);vec3 sd=sqrt(max(m2/9.-m1*m1,0.))*mix(1.6,1.05,min(mv,1.)),a0=max(lo,m1-sd),a1=min(hi,m1+sd);
 vec3 r=b-m1,k=abs(r)/max((a1-a0)*.5+abs((a1+a0)*.5-m1),1e-4);float t=max(k.x,max(k.y,k.z));if(t>1.)b=m1+r/t;
 o=vec4(ti(cy(mix(b,s,mix(mix(.06,.12,min(mv,1.)),.34,1.-clamp(al,0.,1.))))),1.);}`;
Object.assign(Renderer.prototype, {
  // 4x4 역행렬. 되짚기에 쓰므로 배정밀도로 계산한다
  inv4(m) {
    const a = [...m], o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[r * 4 + c]) > Math.abs(a[p * 4 + c])) p = r; for (let k = 0; k < 4; k++) { let t = a[c * 4 + k]; a[c * 4 + k] = a[p * 4 + k]; a[p * 4 + k] = t; t = o[c * 4 + k]; o[c * 4 + k] = o[p * 4 + k]; o[p * 4 + k] = t; } const d = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[c * 4 + k] /= d; o[c * 4 + k] /= d; } for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r * 4 + c]; for (let k = 0; k < 4; k++) { a[r * 4 + k] -= f * a[c * 4 + k]; o[r * 4 + k] -= f * o[c * 4 + k]; } } }
    return o;
  },
  // 화면을 한 점보다 작게 흔든 투영. 프레임마다 다른 자리를 찍어 모으면 한 점을 여러 번 찍은 것과 같아진다
  jitter() { const H = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; }, i = this.fr % 16 + 1, j = this.jit = [H(i, 2) - .5, H(i, 3) - .5], m = new Float32Array(this.VP), a = j[0] * 2 / this.cv.width, b = j[1] * 2 / this.cv.height; for (let c = 0; c < 4; c++) { m[c * 4] += a * m[c * 4 + 3]; m[c * 4 + 1] += b * m[c * 4 + 3]; } return m; },
  taa(VP) {
    const T = this.T, gl = this.gl, k = this.fr & 1, dst = T.his[k], A = this.pvp, B = this.inv4(VP), re = new Float32Array(16); if (A) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) re[c * 4 + r] = A[r] * B[c * 4] + A[4 + r] * B[c * 4 + 1] + A[8 + r] * B[c * 4 + 2] + A[12 + r] * B[c * 4 + 3];
    this.pass(this.pTaa, dst, { uA: T.main.t, uH: T.his[1 - k].t, uDep: T.main.d }, u => { gl.uniform2f(u.uPx, 1 / dst.w, 1 / dst.h); gl.uniform2f(u.uJ, ...this.jit); gl.uniformMatrix4fv(u.uRe, false, re); gl.uniform1f(u.uNew, A ? 0 : 1); }); this.pvp = VP; return dst;
  },
  // 언덕 뒤 가리기에 쓰는 성긴 높이판. 칸마다 가장 낮은 높이를 담아 잘못 가리는 일이 없게 한다
  lows(map) { const C = 16, nx = Math.ceil(map.W / C), ny = Math.ceil(map.H / C), g = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = 1e9; for (let b = 0; b < 5; b++) for (let a = 0; a < 5; a++) m = Math.min(m, this.hf(Math.min(map.W, (i + a / 4) * C), Math.min(map.H, (j + b / 4) * C))); g[j * nx + i] = m - .5; } this.low = { C, nx, ny, g }; this.hz = new Map(); },
  // 묶음 전체가 땅에 가렸는가. 구역별로 몇 프레임에 한 번만 다시 살피고, 눈이 많이 움직였으면 보이는 것으로 친다
  behind(c) {
    const e = this.eye, k = c[0] * 4096 + c[2], d = Math.hypot(c[0] - e[0], c[2] - e[2]); if (d < c[3] + 60) return 0; let q = this.hz.get(k); if (!q) this.hz.set(k, q = { f: -99, e: [1e9, 0, 0], v: 0 });
    const mv = Math.abs(q.e[0] - e[0]) + Math.abs(q.e[1] - e[1]) * 3 + Math.abs(q.e[2] - e[2]); if (this.fr - q.f < 12 && mv < 3) return q.v; if (mv > .01 || q.f < 0) { q.v = this.hid(c) ? 1 : 0; q.e = [e[0], e[1], e[2]]; } q.f = this.fr + (Math.abs(k) % 7 | 0); return q.v;
  },
  hid(c) {
    const { C, nx, ny, g } = this.low, e = this.eye, R = Math.min(c[3] * .72, c[3] - 12), P = []; let top = -1e9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const x = c[0] + a * R, z = c[2] + b * R; top = Math.max(top, this.hf(x, z)); P.push([x, z]); } top += 17;
    for (const [x, z] of P) { const dx = x - e[0], dz = z - e[2], L = Math.hypot(dx, dz), n = Math.ceil(L / (C * .5)); let b = 0; for (let i = 2; i < n - 2; i++) { const t = i / n, X = Math.floor((e[0] + dx * t) / C), Z = Math.floor((e[2] + dz * t) / C); if (X < 0 || Z < 0 || X >= nx || Z >= ny) continue; if (e[1] + 1 + (top - e[1]) * t < g[Z * nx + X]) { b = 1; break; } } if (!b) return 0; }
    return 1;
  },
  // 가까운 것부터 그리면 뒤에 가린 점을 칠하지 않는다. 속이 찬 건물을 먼저 그린다
  order() { const e = this.eye, L = this.stat; for (const B of L) { const c = B.c; B.z = c ? Math.hypot(c[0] - e[0], c[2] - e[2]) - c[3] * .5 + (B.own ? -150 : B.near ? 60 : 0) : -200; } L.sort((a, b) => a.z - b.z); },
});
// 나무 숲. 가까운 나무만 모형으로 그리고, 먼 나무와 그 그림자는 여덟 방향 × 세 높이에서 미리 찍어 둔 그림으로 그린다.
// 그림에는 색과 법선이 들어 있어 볕과 그늘을 모형과 똑같이 받는다
const IMP = { K: ['fir', 'oak', 'birch', 'fruit', 'fir2', 'oak2', 'birch2'], A: 8, E: [.12, .6, 1.12], S: 160, L: 4 };
const IMP_V = `layout(location=0)in vec3 p;layout(location=2)in vec4 c;layout(location=3)in vec4 r0;layout(location=4)in vec4 r1;layout(location=5)in vec4 r2;layout(location=6)in vec4 tint;
uniform mat4 uVP;uniform vec3 uFrom,uSd;uniform vec4 uLod;uniform float uTime;out vec2 vQ;out vec3 vW,vT;flat out vec4 vF;flat out vec4 vR;
void main(){float s=length(r0.xyz);vec3 C=vec3(r0.w,r1.w+c.g*s,r2.w);float D=distance(C,uLod.xyz);vec3 d=uSd.y>0.?uSd:normalize(uFrom-C);vec3 x=normalize(vec3(d.z,0.,-d.x)+vec3(1e-5,0.,0.)),y=cross(d,x);
 vec2 l=vec2(r0.x*d.x+r2.x*d.z,r0.z*d.x+r2.z*d.z);float a=atan(l.y,l.x)/6.28318*8.+8.,e=asin(clamp(d.y,0.,1.));e=e<.6?(e-.12)/.48:1.+(e-.6)/.52;e=clamp(e,0.,2.);
 vQ=p.xy*.5+.5;vF=vec4(a,e,c.r,uLod.w>0.?smoothstep(uLod.w-14.,uLod.w,D):1.);vT=tint.rgb;vR=vec4(r0.x,r0.z,r2.x,r2.z)/s;vec3 w=C+(x*p.x+y*p.y)*c.b*s;w.x+=sin(uTime*1.3+C.x*.35+C.z*.27)*(p.y+1.)*.03*s;vW=w;gl_Position=vF.w<=0.?vec4(2.,2.,2.,1.):uVP*vec4(w,1.);}`;
const IMP_T = `uniform sampler2D uIc,uIn;vec2 iuv(vec2 q,vec4 F,vec2 h){float a=mod(floor(F.x+h.x),8.),e=min(floor(F.y+h.y),2.);return(vec2(a,F.z*3.+e)+clamp(q,.01,.99))/vec2(8.,${IMP.K.length * 3}.);}`;
class Grove {
  constructor(R) {
    this.R = R; const V = '#version 300 es\nprecision highp float;precision highp int;\n', iv = `in vec2 vQ;in vec3 vW,vT;flat in vec4 vF;flat in vec4 vR;out vec4 o;`;
    R.pImp = R.prog(V + IMP_V, V + GLSL_LIGHT + IMP_T + iv + `uniform float uIr;
void main(){float g=ign();if(g>=vF.w)discard;vec2 q=iuv(vQ,vF,vec2(.5));vec4 t=texture(uIc,q,-.5);float a=clamp((t.a-.42)/max(fwidth(t.a),.12)+.5,0.,1.);if(a<.04+.92*fract(g*3.7+.13))discard;vec4 k=texture(uIn,q);vec3 m=k.xyz*2.-1.;vec3 n=normalize(vec3(vR.x*m.x+vR.y*m.z,m.y,vR.z*m.x+vR.w*m.z));
 vec3 c=t.rgb*t.rgb*vT*vT;if(uSnow>.5)c=mix(c,vec3(.72,.76,.82),smoothstep(.5,.95,n.y)*(vF.z==0.||vF.z==4.?.45:.2)*k.a);o=vec4(fog(lit(c,n,vW+n*uIr+uSun*.5,.85,0.,.75+.25*n.y,k.a*.55)+c*leak(.10),vW),1.);}`);
    R.pImpS = R.prog(V + IMP_V, V + IMP_T + iv + `void main(){if(texture(uIc,iuv(vQ,vF,vec2(.5))).a<.4)discard;o=vec4(1.);}`);
    const FV = `layout(location=0)in vec3 p;layout(location=1)in vec3 n0;layout(location=2)in vec4 c;uniform mat4 uVP;out vec3 vN;out vec4 vC;flat out int vM;void main(){vN=n0;vC=c;vM=int(c.a+.5);gl_Position=uVP*vec4(p,1.);}`;
    this.pB = R.prog(V + FV, V + `uniform sampler2D uLeaf;in vec3 vN;in vec4 vC;flat in int vM;layout(location=0)out vec4 o;layout(location=1)out vec4 q;void main(){vec3 n=normalize(vN),c;float lf=0.;if(vM>=20&&vM<28){int i=vM-20;vec2 z=clamp(vC.rg,.012,.988);z.y=1.-z.y;vec4 t=texture(uLeaf,(vec2(float(i%4),float(i/4))+z)/vec2(4.,2.));if(t.a<.45)discard;c=pow(t.rgb,vec3(2.2))*vC.b*vC.b*1.25;lf=1.;}else c=pow(vC.rgb*.97,vec3(2.2));o=vec4(sqrt(c),1.);q=vec4(n*.5+.5,lf);}`);
    this.pD = R.prog(V + 'out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p*.5+.5;gl_Position=vec4(p,0.,1.);}', V + `in vec2 u;uniform sampler2D uA,uB;layout(location=0)out vec4 o;layout(location=1)out vec4 q;void main(){vec4 c=textureLod(uA,u,2.),n=textureLod(uB,u,2.);float a=c.a;for(int l=3;l<9&&c.a<.02;l++){c=textureLod(uA,u,float(l));n=textureLod(uB,u,float(l));}float k=max(c.a,.004);vec4 m=n/k;o=vec4(c.rgb/k,a);q=vec4(normalize(m.xyz*2.-1.+1e-4)*.5+.5,m.a);}`);
    this.B = {}; this.L = {}; this.S = {}; this.reset();
  }
  // 계절이 바뀌면 그림을 다시 찍는다
  bake(pm) {
    const R = this.R, gl = R.gl, n = IMP.S, N = n * 4, W = n * IMP.A, H = n * IMP.K.length * 3, out = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, IMP.L + 1, gl.RGBA8, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; });
    const lv = Math.floor(Math.log2(N)) + 1, tmp = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, lv, gl.RGBA8, N, N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; }), rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, N, N);
    const fb = (a, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); a.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (d) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return f; }, f1 = fb(tmp, rd), f2 = fb(out), C = new Float32Array(4); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.dim = IMP.K.map((k, ki) => {
      const v = pm[k].arr; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < v.length; i += 10) { y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1]); } const cy = (y0 + y1) / 2; let r = 0; for (let i = 0; i < v.length; i += 10) r = Math.max(r, Math.hypot(v[i], v[i + 1] - cy, v[i + 2])); r *= 1.02;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, pm[k].b); [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, m, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, m, gl.FLOAT, false, 40, o); });
      for (let e = 0; e < 3; e++) for (let a = 0; a < IMP.A; a++) {
        const t = a / IMP.A * TAU, q = IMP.E[e], d = [Math.cos(t) * Math.cos(q), Math.sin(q), Math.sin(t) * Math.cos(q)], M = M4.mul(M4.ortho(r, r, .1, r * 4), M4.look(V3.add([0, cy, 0], V3.mul(d, r * 2)), [0, cy, 0], [0, 1, 0]));
        gl.bindFramebuffer(gl.FRAMEBUFFER, f1); gl.viewport(0, 0, N, N); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearBufferfv(gl.COLOR, 0, C); gl.clearBufferfv(gl.COLOR, 1, C); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.pB.p); gl.uniformMatrix4fv(this.pB.u.uVP, false, M); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.leafT); gl.uniform1i(this.pB.u.uLeaf, 2); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, pm[k].n);
        tmp.forEach((x, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.generateMipmap(gl.TEXTURE_2D); }); gl.bindFramebuffer(gl.FRAMEBUFFER, f2); gl.viewport(a * n, (ki * 3 + e) * n, n, n); gl.disable(gl.DEPTH_TEST); gl.useProgram(this.pD.p); gl.uniform1i(this.pD.u.uA, 4); gl.uniform1i(this.pD.u.uB, 5); gl.bindVertexArray(R.sky0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.deleteVertexArray(vao); return [cy, r];
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); for (const t of tmp) gl.deleteTexture(t); gl.deleteRenderbuffer(rd); gl.deleteFramebuffer(f1); gl.deleteFramebuffer(f2); if (this.T) this.T.forEach(t => gl.deleteTexture(t)); this.T = out; gl.activeTexture(gl.TEXTURE4); for (const t of out) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } gl.enable(gl.DEPTH_TEST);
    const own = m => { const b = R.batch(m); R.dyn.pop(); b.keep = 1; return b; }; for (const o of [this.B, this.S]) for (const k in o) { gl.deleteVertexArray(o[k].vao); gl.deleteBuffer(o[k].ib); }
    IMP.K.forEach((k, i) => { this.B[k] = own(pm[k]); this.S[k] = own(pm[k + 'L'] || pm[k]); if (this.L[k]) gl.deleteBuffer(this.L[k].b); const [cy, r] = this.dim[i], v = []; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) v.push(x, y, 0, 0, 1, 0, i, cy, r, 60); this.L[k] = R.mesh(v); });
  }
  reset() { for (const b of this.far || []) { this.R.gl.deleteVertexArray(b.vao); this.R.gl.deleteBuffer(b.ib); } this.far = []; this.cell = {}; this.near = {}; }
  // p: [x, 높이, z, 방향, 크기, 색조]
  add(k0, p, out) { // 같은 나무도 두 가지 모양을 섞어 심는다
    const R = this.R, k = k0 !== 'fruit' && hash2(Math.round(p[0] * 8), Math.round(p[2] * 8), 31) < .5 ? k0 + '2' : k0, C = out ? 420 : 128, a = Math.floor(p[0] / C), b = Math.floor(p[2] / C), id = k + (out ? '~' : '') + a + ',' + b; let q = this.cell[id]; if (!q) { q = this.cell[id] = R.batch(this.L[k]); R.dyn.pop(); const x = (a + .5) * C, z = (b + .5) * C; q.c = [x, R.hf(x, z) + 5, z, C * .75 + 22, 0]; this.far.push(q); }
    R.putYaw(q, ...p); if (!out || out < 200) { const n = Math.floor(p[0] / 32) * 4096 + Math.floor(p[2] / 32); (this.near[n] || (this.near[n] = [])).push([k, p]); }
    return { k: k0 === 'birch' ? k0 : k, p, B: [[q, q.n - 1]] };
  }
  // 나무 하나를 감추거나 다시 세운다 (쓰러진 나무는 js/world.js 가 그린다). 그림은 땅속 깊이 내려 감춘다
  show(h, on) { h.p[6] = on ? 0 : 1; for (const [b, i] of h.B) { const o = i * 16 + 7; if (on) b.d[o] += 1e4; else b.d[o] -= 1e4; b.dirty = 1; } }
  // 매 프레임: 모형으로 그릴 나무를 고른다. S 는 가까운 그림자에 쓰는 간단한 모형
  pick(cam, sr) {
    const R = this.R, e = R.eye, D = this.D = [70, 105, 130][R.q] * Math.min(3, 1 / (R.zk || 1)), F = R.planes(R.VP); for (const k of IMP.K) { this.B[k].n = 0; this.S[k].n = 0; } if (!this.far.length || R.noTree) return; const near = [], t = [0, 0, 0, 5], each = (x, z, r, f) => { for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++) for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) { const L = this.near[i * 4096 + j]; if (L) for (const q of L) if (!q[1][6]) f(q[0], q[1]); } };
    each(e[0], e[2], D, (k, p) => { const d = Math.hypot(p[0] - e[0], p[1] + 5 - e[1], p[2] - e[2]); if (d < D && !F.some(f => f[0] * p[0] + f[1] * (p[1] + 5) + f[2] * p[2] + f[3] < -(R.wat ? 24 : 9))) near.push([d, k, p]); });
    each(cam.x, cam.y, sr, (k, p) => { if (Math.hypot(p[0] - cam.x, p[2] - cam.y) < sr) R.putYaw(this.S[k], ...p); });
    near.sort((a, b) => a[0] - b[0]); for (const [d, k, p] of near) { t[0] = p[5][0]; t[1] = p[5][1]; t[2] = p[5][2]; t[3] = 5 + smooth(D - 14, D, d) * .49; R.putYaw(this.B[k], p[0], p[1], p[2], p[3], p[4], t); }
  }
  objs() { return IMP.K.map(k => this.B[k]); }
  draw(tm, sun) {
    const R = this.R, gl = R.gl; if (!this.far.length || R.noTree) return; const P = sun ? R.pImpS : R.pImp, u = P.u; R.setU(P, tm); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.T[0]); gl.uniform1i(u.uIc, 4); if (u.uIn) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.T[1]); gl.uniform1i(u.uIn, 5); gl.uniform1f(u.uIr, 1.7); }
    const e = R.eye0 || R.eye; gl.uniform3fv(u.uFrom, R.eye); gl.uniform3fv(u.uSd, sun || [0, -1, 0]); gl.uniform4f(u.uLod, e[0], e[1], e[2], sun ? 0 : this.D); R.drawB(this.far, sun ? 3 : 0); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null);
  }
}

// 건물, 나무껍질, 옷감 재질. 땅 재질과 같은 방법으로 512² 여덟 장을 굽는다
// 0 벽돌 1 회벽 2 통나무·판자 3 지붕널 4 철판 5 짚 6 나무껍질 7 옷감
const WALL_BAKE = `void main(){vec3 c=vec3(.5);float h=.5;
 if(uI==0){vec2 b=u*vec2(8.,24.);b.x+=.5*mod(floor(b.y),2.);ivec2 i=md(ivec2(floor(b)),24);i.x=i.x%8;vec2 f=fract(b)+(vec2(pn(u,60,3),pn(u,60,4))-.5)*vec2(.05,.14);float id=hs(i,1),e=min(smoothstep(0.,.07,f.x)*smoothstep(1.,.93,f.x),smoothstep(0.,.2,f.y)*smoothstep(1.,.8,f.y)),g=pf(u,40,9),ch=smoothstep(.62,.72,pf(u,26,30)+.12*(1.-e));e*=1.-ch*.7;h=.15*g+e*(.6+.16*id+.12*g);c=mix(vec3(.70,.60,.50)*(.8+.3*g),mix(vec3(.74,.44,.33),vec3(.92,.56,.42),id)*(.84+.3*g),smoothstep(.25,.6,e));c=mix(c,c*vec3(.66,.62,.62),step(.93,hs(i,5))*e*.8);}
 else if(uI==1){float a=pf(u,4,10),b=pf(u,24,12),g=pn(u,200,14);vec2 w=u+(vec2(pn(u,12,1),pn(u,12,2))-.5)*.06;vec3 k=pc(w,5,20,1.);float cr=smoothstep(.022,.0,k.y-k.x)*smoothstep(.5,.62,a);float st=pn(u*vec2(1.,.12)+vec2(0.,pn(u,4,3)*.02),40,40);h=.5+.22*a+.16*b+.05*g-cr*.4;c=vec3(.82)*(.8+.22*a+.12*b)*(1.-cr*.35)*(1.-.09*smoothstep(.55,.9,st));}
 else if(uI==2){float w=(pn(u,5,7)-.5)*.05;vec2 k=vec2(u.x,u.y+w);vec3 kn=pc(u*vec2(1.,1.),4,60,.8);float kd=smoothstep(.13,.02,kn.x)*step(.55,kn.z);k.y+=smoothstep(.4,.0,kn.x)*.012*sign(fract(u.y*4.)-.5)*step(.55,kn.z);float g1=pn(vec2(k.x*.12,k.y),130,11),g2=pn(vec2(k.x*.25,k.y),260,13),g3=pf(u,6,15),crk=smoothstep(.80,.9,pn(vec2(k.x*.1+.3,k.y),64,17))*smoothstep(.4,.6,pn(u,7,19));h=.35+.3*g1+.18*g2-crk*.4;c=mix(vec3(.56,.52,.48),vec3(1.,.92,.8),g1*.6+g2*.3)*(.72+.45*g3);c*=1.-crk*.65;c=mix(c,vec3(.4,.27,.18),kd*.8);h+=kd*.12;}
 else if(uI==3){vec2 b=u*vec2(8.,6.);b.x+=.5*mod(floor(b.y),2.);ivec2 i=md(ivec2(floor(b)),24);i.x=i.x%8;i.y=i.y%6;float id=hs(i,2);vec2 f=fract(b);f.y=clamp((f.y-(hs(i,7)-.5)*.1),0.,1.);float g=pn(vec2(u.x,u.y*.12),160,21),m=pf(u,12,25),e=smoothstep(0.,.05,f.x)*smoothstep(1.,.95,f.x);h=((1.-f.y)*.62+.14*id+.1*g)*mix(.25,1.,e)*smoothstep(0.,.05,f.y+.02);c=mix(vec3(.66),vec3(1.),id)*(.74+.34*g)*(.8+.35*m)*mix(.42,1.,e)*mix(.5,1.,smoothstep(.0,.12,1.-f.y));c=mix(c,vec3(.42,.52,.25),smoothstep(.60,.74,m)*.55);}
 else if(uI==4){float x=u.x*4.,s=abs(fract(x)*2.-1.),se=smoothstep(.90,.97,s),g=pf(u,8,31),dr=pn(vec2(u.x,u.y*.06),70,35);h=.4+se*.5+.05*g;c=vec3(.9)*(.82+.2*g+.1*dr);c*=1.-.3*se*smoothstep(.97,.90,s);}
 else if(uI==5){vec3 a=vec3(0.);float g=0.;for(int k=0;k<3;k++){float n=float(140+k*90);float z=pn(vec2(u.x+(pn(u,8,50+k)-.5)*.03,u.y*(.05+.03*float(k))),int(n),41+k);g+=z*(.5-.12*float(k));}float ro=fract(u.y*2.+pn(u,20,44)*.35+pn(u,70,45)*.2),d=pf(u,7,46);h=g*.85+.12*(1.-ro)*smoothstep(0.,.3,ro);c=mix(vec3(.42,.38,.30),vec3(1.05,.95,.72),g)*(.76+.32*d)*mix(.86,1.,smoothstep(.0,.3,ro));}
 else if(uI==6){vec2 w=vec2(u.x+(pn(u,9,61)-.5)*.09+(pn(u,40,63)-.5)*.02,u.y*.2);vec3 k=pc(w+vec2(0.,(pn(u,16,64)-.5)*.04),20,62,.95);vec2 w2=vec2(u.x+(pn(u,18,71)-.5)*.05,u.y);float r=smoothstep(.0,.55,k.y-k.x+.25*(pn(u,60,65)-.5)),g=pf(u,36,66),f=pn(vec2(w2.x,w2.y*.15),90,68);h=r*.7+.16*g+.14*f;c=mix(vec3(.56,.49,.43),vec3(.98,.92,.84),h)*(.75+.4*g);c=mix(c,vec3(.50,.58,.34),smoothstep(.56,.7,pf(u,5,69))*.4*r);}
 else{vec2 q=u*48.;float x=abs(fract(q.x+q.y)-.5)*2.,y=abs(fract(q.y*2.)-.5)*2.;h=.3+.45*x+.12*y+.12*pn(u,190,81);c=vec3(.74+.34*h)*(.92+.16*pf(u,10,82));}
 o=vec4(c,clamp(h,0.,1.));}`;
const WALL_N = 8, WALL_GLSL = `uniform highp sampler2DArray uBm,uBn;
// 재질 하나를 읽는다. q: 표면 위 자리(m), s: 무늬 한 장의 크기(m). 색은 평균 대비로 곱하고, 기울기는 T 에 쌓는다
void wl(float l,vec2 q,float s,float kn,float k,inout vec3 c,inout vec2 T,inout float ro,inout float ao){vec3 p=vec3(q/s,l);vec4 a=texture(uBm,p),n=texture(uBn,p);c=mix(c,c*a.rgb/textureLod(uBm,vec3(.5,.5,l),12.).rgb,k);T=mix(T,(n.xy*2.-1.)*kn,k);ro=mix(ro,n.b,k);ao*=mix(1.,n.a,k*.5);}
`;
// 멀리서 쓰는 단순한 모형: v(정점 10 float 씩)를 이어진 덩어리로 나누고, 덩어리마다 축 ax 를 따라 몇 군데를 잘라 그 테두리를 잇는다. 색은 잘린 자리의 바깥쪽 평균이다.
// 원래 모형에서 만들어 내므로 모형이 바뀌면 저절로 따라간다. all: 덩어리로 나누지 않고 한 통으로 본다 (총). cap: 양 끝을 막는다 (2 머리쓰개)
function lowMesh(v, ax, all, cap) {
  const o = [], n = v.length / 30, P = [], id = new Map(), up = i => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; }, A = (ax + 1) % 3, B = (ax + 2) % 3, area = t => { const a = t * 30, e = [0, 1, 2].map(k => v[a + 10 + k] - v[a + k]), f = [0, 1, 2].map(k => v[a + 20 + k] - v[a + k]); return Math.hypot(...V3.cross(e, f)) / 2; };
  const vid = i => { const k = [0, 1, 2].map(q => Math.round(v[i * 10 + q] * 2e3)).join(); let q = id.get(k); if (q === undefined) { id.set(k, q = P.length); P.push(q); } return q; }; const T = []; for (let t = 0; t < n; t++) { const a = vid(t * 3), b = vid(t * 3 + 1), c = vid(t * 3 + 2); P[up(a)] = up(b); P[up(b)] = up(c); T.push(a); }
  const G = new Map(); let sum = 0; for (let t = 0; t < n; t++) { const k = all ? 0 : up(T[t]), s = area(t), g = G.get(k) || { t: [], s: 0 }; g.t.push(t); g.s += s; sum += s; G.set(k, g); }
  for (const g of G.values()) {
    if (g.s < sum * .05) continue; if (g.t.length <= 12) { for (const t of g.t) for (let i = 0; i < 30; i++) o.push(v[t * 30 + i]); continue; }
    let lo = 1e9, hi = -1e9; for (const t of g.t) for (let i = 0; i < 3; i++) { const q = v[t * 30 + i * 10 + ax]; lo = Math.min(lo, q); hi = Math.max(hi, q); } const L = hi - lo, F = all ? [.03, .2, .4, .6, .8, .97] : cap === 2 ? [.25, .5, .8, .985] : L > .2 ? [.08, .4, .7, .93] : [.12, .5, .88], K = all ? 4 : 5, R = [];
    for (const f of F) { // 자른 자리의 테두리와 색
      const h = lo + L * f, r = { h, a0: 1e9, a1: -1e9, b0: 1e9, b1: -1e9, c: [0, 0, 0], w: 0, m: {} }, Q = [];
      for (const t of g.t) { const p = []; for (let i = 0; i < 3; i++) { const a = t * 30 + i * 10, b = t * 30 + (i + 1) % 3 * 10, x = v[a + ax], y = v[b + ax]; if (x < h !== y < h) { const k = (h - x) / (y - x); p.push([v[a + A] + (v[b + A] - v[a + A]) * k, v[a + B] + (v[b + B] - v[a + B]) * k]); } } if (p.length < 2) continue; Q.push([p, t * 30]); for (const q of p) { r.a0 = Math.min(r.a0, q[0]); r.a1 = Math.max(r.a1, q[0]); r.b0 = Math.min(r.b0, q[1]); r.b1 = Math.max(r.b1, q[1]); } }
      for (const [p, c] of Q) { const u = Math.hypot((p[0][0] + p[1][0] - r.a0 - r.a1) / (r.a1 - r.a0 + 1e-4), (p[0][1] + p[1][1] - r.b0 - r.b1) / (r.b1 - r.b0 + 1e-4)), w = (Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) + 1e-6) * (all ? 1 : u ** 12 + 1e-6); for (let k = 0; k < 3; k++) r.c[k] += (v[c + 6 + k] + v[c + 16 + k] + v[c + 26 + k]) / 3 * w; r.w += w; r.m[v[c + 9]] = (r.m[v[c + 9]] || 0) + w; }
      if (r.w) { r.c = r.c.map(q => q / r.w); r.m = +Object.entries(r.m).sort((p, q) => q[1] - p[1])[0][0]; R.push(r); }
    }
    if (R.length < 2) continue; R[0].h = lo; R[R.length - 1].h = hi; const rad = r => (r.a1 - r.a0 + r.b1 - r.b0) / 4; R.forEach((r, i) => { const p = R[Math.max(0, i - 1)], q = R[Math.min(R.length - 1, i + 1)]; r.s = all ? 0 : clamp((rad(p) - rad(q)) / (q.h - p.h), -2, 2); }); // s: 갈수록 좁아지는 기울기
    const at = (r, j) => { const a = (j + .5) / K * TAU, c = Math.cos(a), s = Math.sin(a), k = K === 4 ? Math.SQRT2 : 1.1, ea = (r.a1 - r.a0) / 2, eb = (r.b1 - r.b0) / 2, p = [0, 0, 0], q = [0, 0, 0]; p[ax] = r.h; p[A] = (r.a0 + r.a1) / 2 + c * ea * k; p[B] = (r.b0 + r.b1) / 2 + s * eb * k; q[A] = c / (ea + .004); q[B] = s / (eb + .004); const l = Math.hypot(q[A], q[B]); q[ax] = r.s * l; return [p, V3.norm(q)]; }, vt = (q, r, m, N) => o.push(...q[0], ...(N || q[1]), ...r.c, m);
    for (let i = 1; i < R.length; i++) for (let j = 0; j < K; j++) { const p = R[i - 1], q = R[i], a = at(p, j), b = at(p, j + 1), c = at(q, j + 1), d = at(q, j), m = p.m; vt(a, p, m); vt(b, p, m); vt(c, q, m); vt(a, p, m); vt(c, q, m); vt(d, q, m); }
    if (cap) for (const [r, s] of [[R[0], -1], [R[R.length - 1], 1]]) { const N = [0, 0, 0]; N[ax] = s; for (let j = 1; j < K - 1; j++) for (const k of [0, j, j + 1]) vt(at(r, k), r, r.m, N); }
  }
  return o;
}
// 집: 가까운 집만 자세한 모형을 그때그때 만들고, 먼 집은 단순한 모형을 한 묶음으로 그린다. 그림자(가장 가까운 단 빼고)와 물에 비친 모습은 늘 단순한 모형이다
const half = (() => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); return v => { f[0] = v; const x = u[0], e = (x >> 23 & 255) - 112; return e <= 0 ? 0 : x >> 16 & 0x8000 | e << 10 | x >> 13 & 1023; }; })();
class Houses {
  static D = 160; // 자세한 모형을 쓰는 거리(m, 배율을 셈한 값). 낮은 품질은 .6배, 세로 900줄이 넘는 화면은 1.5배까지
  static CAP = 2e6; // 간직하는 자세한 모형의 정점 수 (정점 하나에 40바이트). 넘으면 오래 안 본 집부터 버린다
  constructor(R, map, seed) {
    this.R = R; this.seed = seed; this.map = map; this.nv = 0; this.t = 0; this.eye = null; const gl = R.gl, S = 56, mo = v => { let q = 0; for (let i = 0; i < 16; i++) q |= (v[0] >> i & 1) << i * 2 | (v[1] >> i & 1) << i * 2 + 1; return q; };
    this.L = map.bld.map(b => { map.wins(b); return { b, id: b.id, op: 0, bk: 0, ct: 99, f: 0, w: null, r: null, dead: 0, occ: 0, see: 0, sw: null, sr: null }; });
    // 가까운 집끼리 잇달아 놓으면 이어진 구간이 길어져 적은 호출로 그린다
    const O = this.O = this.L.slice().sort((p, q) => mo([p.b.x >> 6, p.b.y >> 6]) - mo([q.b.x >> 6, q.b.y >> 6]) || p.id - q.id); let nv = 0, ni = 0; const P = [];
    for (const h of O) { const m = buildHouse(h.b, seed, 0, 99, 1); for (const k of ['w', 'r']) { const q = this.pack(h, m[k]), pad = k === 'w' ? 4 : 0, s = { v0: nv, i0: ni, nv: q.n + pad * 4, ni: q.I.length + pad * 6 }; h['s' + k] = s; P.push([s, q]); nv += s.nv; ni += s.ni; } }
    if (!O.length) return; const V = new Uint8Array(nv * S), I = new Uint32Array(ni); for (const [s, q] of P) { V.set(new Uint8Array(q.V), s.v0 * S); for (let i = 0; i < q.I.length; i++) I[s.i0 + i] = q.I[i] + s.v0; }
    const B = this.low = { sub: (sh, F, rf) => this.sub(sh, F, rf), vao: gl.createVertexArray(), ib: gl.createBuffer(), own: 1, m: { b: gl.createBuffer(), n: 0 }, n: 1, cast: 1, hide: 0, ver: 0, dirty: 0, id: 1e6, c: null };
    gl.bindVertexArray(B.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.m.b); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    for (const [l, n, t, nm, o] of [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.BYTE, true, 12], [2, 4, gl.HALF_FLOAT, false, 16], [3, 4, gl.SHORT, false, 24], [5, 4, gl.SHORT, false, 32], [4, 4, gl.FLOAT, false, 40]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, nm, S, o); }
    gl.bindVertexArray(null); R.stat.push(B);
  }
  // 정점 10 float 을 56바이트로 줄이고 제 집의 자리를 붙인다. 네모는 정점 넷으로 그린다
  pack(h, v) {
    const N = v.length / 10, E = [], I = []; for (let i = 0; i < N; i += 3) { const a = i * 10, b = E.length; let q = i + 6 <= N; for (let k = 0; q && k < 10; k++) q = v[a + k] === v[a + 30 + k] && v[a + 20 + k] === v[a + 40 + k]; if (q) { E.push(i, i + 1, i + 2, i + 5); I.push(b, b + 1, b + 2, b, b + 2, b + 3); i += 3; } else { E.push(i, i + 1, i + 2); I.push(b, b + 1, b + 2); } }
    const V = new ArrayBuffer(E.length * 56), D = new DataView(V), b = h.b, c = Math.round(Math.cos(b.yaw)), s = Math.round(Math.sin(b.yaw));
    E.forEach((e, i) => { const p = i * 56, a = e * 10; for (let k = 0; k < 3; k++) { D.setFloat32(p + k * 4, v[a + k], true); D.setInt8(p + 12 + k, Math.round(v[a + 3 + k] * 127)); } for (let k = 0; k < 4; k++) D.setUint16(p + 16 + k * 2, half(v[a + 6 + k]), true); [c, 0, -s, b.x, s, 0, c, b.y].forEach((q, k) => D.setInt16(p + 24 + k * 2, q, true)); [0, 1, 0, b.z].forEach((q, k) => D.setFloat32(p + 40 + k * 4, q, true)); });
    return { V, I, n: E.length };
  }
  // 유리를 걷어내거나 벽을 뚫은 집은 단순한 모형도 제자리에서 고친다
  relow(h) { const gl = this.R.gl, B = this.low, s = h.sw, q = this.pack(h, buildHouse(h.b, this.seed, h.op, 99, 1).w), n = Math.min(q.I.length, s.ni), I = new Uint32Array(s.ni).fill(s.v0); if (q.n > s.nv) return; for (let i = 0; i < n; i++) I[i] = q.I[i] + s.v0; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, B.m.b); gl.bufferSubData(gl.ARRAY_BUFFER, s.v0 * 56, new Uint8Array(q.V)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.ib); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, s.i0 * 4, I); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); B.ver++; }
  // 그릴 구간 [시작, 개수, ...]. 먼 그림자와 비침에는 모든 집, 화면과 가까운 그림자에는 자세한 모형이 아직 다 나타나지 않은 집
  sub(sh, F, rf) {
    const o = [], all = sh > 1 || rf; let e = -1; const add = s => { if (e === s.i0) o[o.length - 1] += s.ni; else o.push(s.i0, s.ni); e = s.i0 + s.ni; };
    for (const h of this.O) { if (h.dead || !all && h.w && h.f >= 1) continue; const b = h.b, y = b.z + 5; if (F.some(p => p[0] * b.x + p[1] * y + p[2] * b.y + p[3] < -h.b.rad)) continue; add(h.sw); if (!h.occ) add(h.sr); } return o;
  }
  make(h) { const R = this.R, b = h.b; b.brN = h.bk; const m = buildHouse(b, this.seed, h.op, h.ct), mk = v => { if (!v.length) return null; const q = R.batch(R.mesh(v), true); q.own = 1; q.det = 1; q.c = [b.x, b.z + 5, b.y, 26, 0]; R.putYaw(q, b.x, b.z, b.y, b.yaw, 1, [1, 1, 1, 5.49]); return q; }; h.w = mk(m.w); h.r = mk(m.r); h.nv = (m.w.length + m.r.length) / 10; this.nv += h.nv; h.f = 0; }
  free(h) { for (const k of ['w', 'r']) if (h[k]) { this.R.drop(h[k]); h[k] = null; } this.nv -= h.nv; h.f = 0; }
  // 병사가 들어가 지붕을 걷은 집은 안이 들여다보이므로 두 배 먼 곳까지 자세히 그린다
  // 매 프레임: 상태를 맞추고, 가까워진 집의 자세한 모형을 몇 채씩 만들어 점점이 섞어 가며 바꾼다
  update(tm, occ, cut, fell) {
    if (!this.low) return; const R = this.R, eye = R.eye, now = performance.now(), dt = clamp((now - this.t) / 1000, 0, .1), F = R.planes(R.VP), k = R.zk / (R.q > 0 ? 1 : .6) / clamp(R.ch / 900, 1, 1.5), D = Houses.D, J = !this.eye || Math.hypot(eye[0] - this.eye[0], eye[1] - this.eye[1], eye[2] - this.eye[2]) > 80; const Q = []; this.t = now;
    for (const h of this.L) {
      const b = h.b, dead = b.dead && tm >= b.dead ? 1 : 0, oc = occ.has(h.id) ? 1 : 0; if (dead !== h.dead || oc !== h.occ) { h.dead = dead; h.occ = oc; this.low.ver++; } if (dead) { fell(b); if (h.w) this.free(h); continue; }
      const op = h.op | (occ.get(h.id) || 0), ct = cut[h.id] ?? 99, bk = b.br ? b.br.filter(q => tm >= q[2]).length : 0, wall = op !== h.op || bk !== h.bk;
      if (wall || ct !== h.ct) { h.op = op; h.ct = ct; h.bk = b.brN = bk; if (wall) this.relow(h); if (h.w) { const v = buildHouse(b, this.seed, op, ct).w; this.nv += v.length / 10 - h.w.m.n; h.nv += v.length / 10 - h.w.m.n; R.remesh(h.w, new Float32Array(v)); } }
      if (!b.rad) b.rad = Math.hypot(b.w, b.h, b.fl) * CELL / 2 + 7; const d = Math.max(0, Math.hypot(b.x - eye[0], b.z + 3 - eye[1], b.y - eye[2]) - Math.max(b.w, b.h) * CELL / 2) * k, far = oc ? 2 : 1, on = ct < 99 || d < D * far * (h.f ? 1.08 : 1); h.d = d / far; if (ct < 99 && !h.w) { this.make(h); h.f = 1; } if (on) h.see = now;
      if (d < D * far * 1.25 && !h.w) { const v = !F.some(p => p[0] * b.x + p[1] * (b.z + 5) + p[2] * b.y + p[3] < -b.rad); if (v || d < D && Math.hypot(b.x - eye[0], b.y - eye[2]) < D * 1.25) Q.push([(v ? 0 : 1e4) + d, h]); }
      if (!h.w) continue; const f = clamp(h.f + (on ? dt : -dt) * 4, 0, 1), g = J || ct < 99 ? +on : f; if (g !== h.f || h.nw) { h.f = g; h.nw = 0; for (const q of [h.w, h.r]) if (q) { q.d[15] = g < 1 ? 5.49 * (1 - g) + 5 * g : 5; q.dirty = 1; } } h.w.hide = !h.f; if (h.r) h.r.hide = !h.f || oc;
    }
    Q.sort((a, b) => a[0] - b[0]); const lim = !this.eye ? 1e9 : J ? 12 : 2; for (const [q, h] of Q) { if (performance.now() - now > lim) break; this.make(h); h.see = now; h.nw = 1; if (J && q % 1e4 < D * (h.occ ? 2 : 1)) h.f = 1; h.w.hide = !h.f; if (h.r) h.r.hide = !h.f || h.occ; if (h.f) for (const q of [h.w, h.r]) if (q) q.d[15] = 5; }
    if (this.nv > Houses.CAP) for (const h of this.L.filter(h => h.w && !h.f && h.d > D * 1.3).sort((a, b) => a.see - b.see)) { if (this.nv <= Houses.CAP) break; this.free(h); }
    this.eye = eye.slice();
  }
}
// 비침 그림: 카메라가 보는 곳에서 둘러본 하늘, 땅, 숲, 건물을 작은 큐브에 담는다. 한 프레임에 한 면씩만 다시 그린다
class Mirror {
  constructor(R) {
    this.R = R; const gl = R.gl, n = this.n = 128, mk = n => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(n) + 1, R.hdr ? gl.RGBA16F : gl.RGBA8, n, n); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; };
    gl.activeTexture(gl.TEXTURE14); this.t = mk(n); this.no = mk(1); this.f = gl.createFramebuffer(); this.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rd); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, n, n);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rd); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.at = null; this.left = 0; this.ok = 0;
  }
  reset() { this.at = null; this.ok = 0; this.left = 0; }
  bind(u) { const gl = this.R.gl, on = this.ok && !this.cap; gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_CUBE_MAP, on ? this.t : this.no); gl.uniform1i(u.uEnv, 14); gl.uniform1f(u.uEk, on ? 1 : 0); }
  update(tm) {
    const R = this.R, c = R.cam; if (!this.left && (!this.at || Math.hypot(this.at[0] - c.x, this.at[2] - c.y) > 24)) { this.at = [c.x, R.hf(c.x, c.y) + 2.6, c.y]; this.left = 6; } if (!this.left) return;
    const n = this.ok ? 1 : 6; for (let i = 0; i < n && this.left; i++) this.face(--this.left, tm); if (!this.left) { const gl = R.gl; gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); this.ok = 1; }
  }
  face(i, tm) {
    const R = this.R, gl = R.gl, K = ['VP', 'eye', 'R', 'U', 'F', 'fov', 'cw', 'ch'], sv = K.map(k => R[k]), D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i], up = [[0, -1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, -1, 0]][i], e = this.at, V = M4.look(e, V3.add(e, D), up);
    R.eye = e; R.VP = M4.mul(M4.persp(Math.PI / 2, 1, .3, 3200), V); R.R = [V[0], V[4], V[8]]; R.U = [V[1], V[5], V[9]]; R.F = D; R.fov = Math.PI / 2; R.cw = R.ch = this.n; this.cap = 1; R.rf = 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.t, 0); gl.viewport(0, 0, this.n, this.n); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    R.setU(R.pTer, tm); Terra.bind(R, R.pTer, 0); R.drawT(R.ter); R.drawT(R.out); const H = R.stat.filter(B => B.own); if (H.length) { R.setU(R.pObj, tm); Terra.bind(R, R.pObj, 0); R.drawB(H); } if (R.grove.D) { R.eye0 = [1e6, 0, 0]; R.grove.draw(tm); R.eye0 = null; } R.sky(tm, 0);
    K.forEach((k, j) => { R[k] = sv[j]; }); this.cap = 0; R.rf = 0;
  }
}
