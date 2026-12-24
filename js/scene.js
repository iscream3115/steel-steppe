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
const IMP = { K: ['fir', 'oak', 'birch', 'fruit'], A: 8, E: [.12, .6, 1.12], S: 160, L: 4 };
const IMP_V = `layout(location=0)in vec3 p;layout(location=2)in vec4 c;layout(location=3)in vec4 r0;layout(location=4)in vec4 r1;layout(location=5)in vec4 r2;layout(location=6)in vec4 tint;
uniform mat4 uVP;uniform vec3 uFrom,uSd;uniform vec4 uLod;uniform float uTime;out vec2 vQ;out vec3 vW,vT;flat out vec4 vF;flat out vec4 vR;
void main(){float s=length(r0.xyz);vec3 C=vec3(r0.w,r1.w+c.g*s,r2.w);float D=distance(C,uLod.xyz);vec3 d=uSd.y>0.?uSd:normalize(uFrom-C);vec3 x=normalize(vec3(d.z,0.,-d.x)+vec3(1e-5,0.,0.)),y=cross(d,x);
 vec2 l=vec2(r0.x*d.x+r2.x*d.z,r0.z*d.x+r2.z*d.z);float a=atan(l.y,l.x)/6.28318*8.+8.,e=asin(clamp(d.y,0.,1.));e=e<.6?(e-.12)/.48:1.+(e-.6)/.52;e=clamp(e,0.,2.);
 vQ=p.xy*.5+.5;vF=vec4(a,e,c.r,uLod.w>0.?smoothstep(uLod.w-14.,uLod.w,D):1.);vT=tint.rgb;vR=vec4(r0.x,r0.z,r2.x,r2.z)/s;vec3 w=C+(x*p.x+y*p.y)*c.b*s;w.x+=sin(uTime*1.3+C.x*.35+C.z*.27)*(p.y+1.)*.03*s;vW=w;gl_Position=vF.w<=0.?vec4(2.,2.,2.,1.):uVP*vec4(w,1.);}`;
const IMP_T = `uniform sampler2D uIc,uIn;vec2 iuv(vec2 q,vec4 F,vec2 h){float a=mod(floor(F.x+h.x),8.),e=min(floor(F.y+h.y),2.);return(vec2(a,F.z*3.+e)+clamp(q,.01,.99))/vec2(8.,12.);}`;
class Grove {
  constructor(R) {
    this.R = R; const V = '#version 300 es\nprecision highp float;precision highp int;\n', iv = `in vec2 vQ;in vec3 vW,vT;flat in vec4 vF;flat in vec4 vR;out vec4 o;`;
    R.pImp = R.prog(V + IMP_V, V + GLSL_LIGHT + IMP_T + iv + `uniform float uIr;
void main(){float g=ign();if(g>=vF.w)discard;vec2 q=iuv(vQ,vF,vec2(.5));vec4 t=texture(uIc,q,-.5);float a=clamp((t.a-.42)/max(fwidth(t.a),.12)+.5,0.,1.);if(a<.04+.92*fract(g*3.7+.13))discard;vec4 k=texture(uIn,q);vec3 m=k.xyz*2.-1.;vec3 n=normalize(vec3(vR.x*m.x+vR.y*m.z,m.y,vR.z*m.x+vR.w*m.z));
 vec3 c=t.rgb*t.rgb*vT*vT;if(uSnow>.5)c=mix(c,vec3(.72,.76,.82),smoothstep(.5,.95,n.y)*.45*k.a);o=vec4(fog(lit(c,n,vW+n*uIr+uSun*.5,.85,0.,.75+.25*n.y,k.a*.55),vW),1.);}`);
    R.pImpS = R.prog(V + IMP_V, V + IMP_T + iv + `void main(){if(texture(uIc,iuv(vQ,vF,vec2(.5))).a<.4)discard;o=vec4(1.);}`);
    const FV = `layout(location=0)in vec3 p;layout(location=1)in vec3 n0;layout(location=2)in vec4 c;uniform mat4 uVP;out vec3 vN;out vec4 vC;flat out int vM;void main(){vN=n0;vC=c;vM=int(c.a+.5);gl_Position=uVP*vec4(p,1.);}`;
    this.pB = R.prog(V + FV, V + `uniform sampler2D uLeaf;in vec3 vN;in vec4 vC;flat in int vM;layout(location=0)out vec4 o;layout(location=1)out vec4 q;void main(){vec3 n=normalize(vN),c;float lf=0.;if(vM>=20){int i=vM-20;vec2 z=clamp(vC.rg,.012,.988);z.y=1.-z.y;vec4 t=texture(uLeaf,(vec2(float(i%4),float(i/4))+z)/vec2(4.,2.));if(t.a<.45)discard;c=pow(t.rgb,vec3(2.2))*vC.b*vC.b*1.25;lf=1.;}else c=pow(vC.rgb*.97,vec3(2.2));o=vec4(sqrt(c),1.);q=vec4(n*.5+.5,lf);}`);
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
  add(k, p, out) {
    const R = this.R, C = out ? 420 : 128, a = Math.floor(p[0] / C), b = Math.floor(p[2] / C), id = k + (out ? '~' : '') + a + ',' + b; let q = this.cell[id]; if (!q) { q = this.cell[id] = R.batch(this.L[k]); R.dyn.pop(); const x = (a + .5) * C, z = (b + .5) * C; q.c = [x, R.hf(x, z) + 5, z, C * .75 + 22, 0]; this.far.push(q); }
    R.putYaw(q, ...p); if (!out || out < 200) { const n = Math.floor(p[0] / 32) * 4096 + Math.floor(p[2] / 32); (this.near[n] || (this.near[n] = [])).push([k, p]); }
  }
  // 매 프레임: 모형으로 그릴 나무를 고른다. S 는 가까운 그림자에 쓰는 간단한 모형
  pick(cam, sr) {
    const R = this.R, e = R.eye, D = this.D = [70, 105, 130][R.q], F = R.planes(R.VP); for (const k of IMP.K) { this.B[k].n = 0; this.S[k].n = 0; } if (!this.far.length || R.noTree) return; const near = [], r = Math.max(D, Math.hypot(cam.x - e[0], cam.y - e[2]) + sr), t = [0, 0, 0, 5];
    for (let i = Math.floor((e[0] - r) / 32); i <= Math.floor((e[0] + r) / 32); i++) for (let j = Math.floor((e[2] - r) / 32); j <= Math.floor((e[2] + r) / 32); j++) { const L = this.near[i * 4096 + j]; if (L) for (const [k, p] of L) {
      const d = Math.hypot(p[0] - e[0], p[1] + 5 - e[1], p[2] - e[2]); if (d < D && !F.some(f => f[0] * p[0] + f[1] * (p[1] + 5) + f[2] * p[2] + f[3] < -(R.wat ? 24 : 9))) near.push([d, k, p]);
      if (Math.hypot(p[0] - cam.x, p[2] - cam.y) < sr) R.putYaw(this.S[k], ...p); } }
    near.sort((a, b) => a[0] - b[0]); for (const [d, k, p] of near) { t[0] = p[5][0]; t[1] = p[5][1]; t[2] = p[5][2]; t[3] = 5 + smooth(D - 14, D, d) * .49; R.putYaw(this.B[k], p[0], p[1], p[2], p[3], p[4], t); }
  }
  objs() { return IMP.K.map(k => this.B[k]); }
  draw(tm, sun) {
    const R = this.R, gl = R.gl; if (!this.far.length || R.noTree) return; const P = sun ? R.pImpS : R.pImp, u = P.u; R.setU(P, tm); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.T[0]); gl.uniform1i(u.uIc, 4); if (u.uIn) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.T[1]); gl.uniform1i(u.uIn, 5); gl.uniform1f(u.uIr, 1.7); }
    const e = R.eye0 || R.eye; gl.uniform3fv(u.uFrom, R.eye); gl.uniform3fv(u.uSd, sun || [0, -1, 0]); gl.uniform4f(u.uLod, e[0], e[1], e[2], sun ? 0 : this.D); R.drawB(this.far); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null);
  }
}
