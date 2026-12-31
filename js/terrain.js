'use strict';
// 지형의 겉모습: 지면 재질(처음 한 번 GPU 로 굽는다), 재질 배치도, 땅과 물 셰이더, 전장 밖 풍경
// 재질 번호: 0 풀 1 마른 풀 2 흙덩이 3 다져진 길 4 낙엽 5 눈 6 돌포장 7 진흙
const MAT_N = 8, MAT_S = 1024;
const BAKE_GLSL = `
float hs(ivec2 c,int s){uint n=uint(c.x)*374761393u+uint(c.y)*668265263u+uint(s)*1274126177u;n=(n^(n>>13))*1274126177u;n^=n>>16;return float(n&0xffffffu)/16777215.;}
ivec2 md(ivec2 c,int p){return ivec2(((c.x%p)+p)%p,((c.y%p)+p)%p);}
float pn(vec2 u,int N,int s){vec2 p=u*float(N);ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(md(i,N),s),hs(md(i+ivec2(1,0),N),s),f.x),mix(hs(md(i+ivec2(0,1),N),s),hs(md(i+ivec2(1,1),N),s),f.x),f.y);}
float pf(vec2 u,int N,int s){float a=.5,r=0.;for(int o=0;o<5;o++){r+=a*pn(u,N,s+o);N*=2;a*=.5;}return r/.97;}
vec3 pc(vec2 u,int N,int s,float j){vec2 p=u*float(N);ivec2 i=ivec2(floor(p));float a=9.,b=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 c=i+ivec2(x,y),m=md(c,N);float d=length(vec2(c)+.5+(vec2(hs(m,s),hs(m,s+1))-.5)*j-p);if(d<a){b=a;a=d;id=hs(m,s+2);}else if(d<b)b=d;}return vec3(a,b,id);}
// 겹쳐 누운 풀잎이나 나뭇잎. 높이, 잎 번호, 잎을 따라간 자리
vec3 blades(vec2 u,int N,int L,float len,float wid,int s,float leaf){vec3 r=vec3(0.);for(int l=0;l<L;l++){vec2 p=u*float(N)+float(l)*vec2(.37,.61);ivec2 i=ivec2(floor(p));for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 c=i+ivec2(x,y),m=md(c,N);int q=s+l*7;float an=hs(m,q)*6.283,id=hs(m,q+3);vec2 d=p-vec2(c)-vec2(hs(m,q+1),hs(m,q+2));d=vec2(d.x*cos(an)+d.y*sin(an),d.y*cos(an)-d.x*sin(an));float t=d.x/(len*(.7+.6*id))+.5;if(t<0.||t>1.)continue;float w=wid*(leaf>.5?2.*sqrt(t*(1.-t)):1.-t*.85),e=abs(d.y+(t-.5)*(t-.5)*(id-.5)*len*.9)/w;if(e>1.)continue;float h=(float(l)+id)/float(L)*.62+.38*(leaf>.5?.5+.5*t:t)*(1.-e*e*.5);if(h>r.x)r=vec3(h,id,t);}}return r;}
`;
const MAT_BAKE = `void main(){vec3 c;float h;
 if(uI<2){vec3 b=blades(u,uI==0?44:36,6,uI==0?1.5:1.7,uI==0?.05:.045,11+uI*50,0.);float g=pf(u,9,3),m=pn(u,6,40);h=mix(.10+.12*g,.2+.8*b.x,step(.001,b.x));
  if(uI==0){c=mix(vec3(.24,.20,.13)*(.6+.8*g),mix(vec3(.24,.32,.13),vec3(.46,.50,.22),b.y)*(.45+.75*b.x),step(.001,b.x));c=mix(c,c*vec3(1.35,1.12,.8),step(.86,b.y));}
  else{float k=step(.001,b.x)*smoothstep(.2,.5,m+b.y*.6);c=mix(vec3(.42,.34,.23)*(.6+.7*g),mix(vec3(.50,.43,.23),vec3(.78,.68,.42),b.y)*(.5+.7*b.x),k);c=mix(c,vec3(.36,.42,.18)*(.5+.7*b.x),step(.72,b.y)*k);h=mix(.12+.14*g,h,k);}}
 else if(uI==2){vec2 w=u+(vec2(pn(u,24,5),pn(u,24,6))-.5)*.02;vec3 a=pc(w,14,20,.9),b=pc(w,34,24,.9),d=pc(w,90,28,.9);float f=pf(u,12,30);h=.12+.42*smoothstep(.75,.1,a.x)*step(.35,a.z)+.25*smoothstep(.7,.1,b.x)*step(.3,b.z)+.1*(1.-d.x)+.2*f;c=mix(vec3(.23,.165,.115),vec3(.44,.335,.24),h)*(.8+.4*b.z)*(.85+.3*f);vec3 t=blades(u,14,2,1.1,.02,90,0.);if(t.x>.0&&t.y>.6){c=vec3(.55,.46,.29);h+=.08;}}
 else if(uI==3){float f=pf(u,5,50),g=pf(u,40,55);vec3 a=pc(u,46,60,.95),b=pc(u,130,64,.95);float s=smoothstep(.42,.25,a.x)*step(.80,a.z),t=smoothstep(.45,.2,b.x)*step(.55,b.z);h=.3+.22*f+.12*g+.28*s*sqrt(max(0.,1.-a.x*2.))+.1*t;c=vec3(.52,.44,.33)*(.72+.35*f+.25*g);c=mix(c,mix(vec3(.44,.42,.39),vec3(.68,.63,.55),fract(a.z*37.)),s);c=mix(c,c*(.75+.6*fract(b.z*17.)),t);float cr=smoothstep(.05,.0,pc(u+(vec2(pn(u,30,1),pn(u,30,2))-.5)*.03,11,70,1.).y-pc(u+(vec2(pn(u,30,1),pn(u,30,2))-.5)*.03,11,70,1.).x)*smoothstep(.45,.6,f);h-=cr*.15;c*=1.-cr*.4;}
 else if(uI==4){vec3 a=blades(u,30,5,.95,.20,120,1.),t=blades(u,9,2,1.6,.018,160,0.);float f=pf(u,10,80);h=mix(.1*f,.15+.7*a.x,step(.001,a.x));c=mix(vec3(.17,.13,.09),mix(vec3(.30,.20,.11),vec3(.55,.40,.22),a.y)*(.5+.65*a.x),step(.001,a.x));c=mix(c,vec3(.27,.31,.13)*(.6+.7*f),smoothstep(.56,.66,pf(u,7,95)));if(t.x>0.){c=vec3(.29,.23,.17)*(.7+.5*t.y);h=max(h,.86);}}
 else if(uI==5){float f=pf(u,3,200),r=pf(u*vec2(1.,3.)+vec2(0.,pn(u,3,9)*.12),6,210),g=pn(u,300,220);h=.35+.35*r*f+.2*f+.035*g;c=vec3(.93,.95,.98)*(.94+.06*r+.03*g);}
 else if(uI==6){vec2 q=u+(vec2(pn(u,40,1),pn(u,40,2))-.5)*.006;vec3 a=pc(q,30,240,.42);float e=a.y-a.x,s=smoothstep(.03,.22,e),f=pf(u,50,250);h=.12+s*(.55+.2*(1.-a.x))+.1*f;c=mix(vec3(.25,.215,.17)*(.7+.5*f),mix(vec3(.40,.39,.38),vec3(.60,.57,.53),a.z)*(.8+.3*f),s);}
 else{float f=pf(u,5,300),g=pf(u,22,310);vec3 a=pc(u+(vec2(pn(u,16,4),pn(u,16,5))-.5)*.05,12,320,.9);h=.15+.45*f+.18*g+.22*smoothstep(.6,.1,a.x)*step(.55,a.z);c=mix(vec3(.17,.125,.085),vec3(.36,.275,.195),h)*(.85+.3*g);}
 o=vec4(c,clamp(h,0.,1.));}`;
class Terra {
  // 색(평균 대비로 쓴다)+높이, 법선+거칠기+틈새 그늘을 배열 텍스처 두 장에 굽는다
  static bake(R) {
    [R.matT, R.matN] = Terra.bakeSet(R, MAT_BAKE, MAT_N, MAT_S, [1.1, .9, 1.9, 1.0, 1.0, 1.2, 1.5, 1.8], [.9, .94, .95, .9, .92, .7, .72, .6]);
    [R.bldT, R.bldN] = Terra.bakeSet(R, WALL_BAKE, WALL_N, 512, [1.5, .55, .7, 1.3, 1.4, 1.0, 1.7, .5], [.84, .92, .78, .82, .46, .95, .92, .93]);
  }
  static bakeSet(R, src, cnt, n, K, Ro) {
    const gl = R.gl, V = '#version 300 es\nprecision highp float;precision highp int;\n', vs = V + 'out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p*.5+.5;gl_Position=vec4(p,0.,1.);}', lv = Math.log2(n) + 1;
    const P1 = R.prog(vs, V + BAKE_GLSL + 'in vec2 u;out vec4 o;uniform int uI;' + src);
    const P2 = R.prog(vs, V + `in vec2 u;out vec4 o;uniform sampler2D uA;uniform int uI,uM;uniform float uK,uRo;const int N=${n};float f(ivec2 p){return texelFetch(uA,(p+N)%N,0).a;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=texelFetch(uA,p,0);if(uM==0){o=c;return;}float a=f(p+ivec2(-1,-1)),b=f(p+ivec2(0,-1)),d=f(p+ivec2(1,-1)),e=f(p+ivec2(-1,0)),g=f(p+ivec2(1,0)),h=f(p+ivec2(-1,1)),i=f(p+ivec2(0,1)),j=f(p+ivec2(1,1));
 vec2 s=vec2(a+2.*e+h-d-2.*g-j,a+2.*b+d-h-2.*i-j)*uK;s/=sqrt(1.+dot(s,s));float m=textureLod(uA,u,3.).a*.5+textureLod(uA,u,5.).a*.5;o=vec4(s*.5+.5,clamp(uRo+(.5-c.a)*.12,0.,1.),clamp(.86+(c.a-m)*1.5,.25,1.));}`);
    const arr = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, gl.RGBA8, n, n, cnt); return t; };
    gl.activeTexture(gl.TEXTURE4); const A0 = arr(), A1 = arr();
    const tmp = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tmp); gl.texStorage2D(gl.TEXTURE_2D, lv, R.hdr ? gl.RGBA16F : gl.RGBA8, n, n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(R.sky0);
    for (let i = 0; i < cnt; i++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tmp, 0); gl.useProgram(P1.p); gl.uniform1i(P1.u.uI, i); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.generateMipmap(gl.TEXTURE_2D);
      gl.useProgram(P2.p); gl.uniform1i(P2.u.uA, 4); gl.uniform1f(P2.u.uK, K[i]); gl.uniform1f(P2.u.uRo, Ro[i]); for (let m = 0; m < 2; m++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, m ? A1 : A0, 0, i); gl.uniform1i(P2.u.uM, m); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.deleteTexture(tmp); gl.deleteFramebuffer(fb); gl.deleteProgram(P1.p); gl.deleteProgram(P2.p);
    const af = gl.getExtension('EXT_texture_filter_anisotropic'); for (const t of [A0, A1]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (af) gl.texParameterf(gl.TEXTURE_2D_ARRAY, af.TEXTURE_MAX_ANISOTROPY_EXT, 8); } return [A0, A1];
  }

  // 1m 격자로 땅 종류를 읽는다. 칸 경계를 잡음으로 흔들어 8m 계단이 보이지 않게 한다
  static cells(map, f) {
    const s = map.p.seed, W = map.W, H = map.H, N = (x, y, k) => vnoise(x, y, s + k) - .5; let q = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x + .5 + N(x / 9, y / 9, 61) * 5 + N(x / 2.6, y / 2.6, 62) * 2, Y = y + .5 + N(x / 9, y / 9, 63) * 5 + N(x / 2.6, y / 2.6, 64) * 2; const k = map.ci(X, Y); f(q++, map.t[k], x, y, k); }
  }
  // 재질 배치도 두 장. a: 흙, 길, 낙엽, 포장  b: 늘 그늘진 정도, 물이 고이는 정도, 고랑(동서), 고랑(남북)
  static control(map) {
    const W = map.W, H = map.H, s = map.p.seed, S = Math.min(2, 2048 / Math.max(W, H)), w = Math.round(W * S), h = Math.round(H * S), mk = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
    const ty = [mk(W, H), mk(W, H)], im = ty.map(c => c.getContext('2d').createImageData(W, H)), A = im[0].data, B = im[1].data, SO = { [T.PLOW]: 1, [T.BLDG]: .75, [T.RUBBLE]: .8, [T.DITCH]: 1, [T.RAIL]: .5, [T.WATER]: .9, [T.BRIDGE]: .9, [T.WHEAT]: .55, [T.MARSH]: .35, [T.BRUSH]: .12, [T.ORCHARD]: .1 };
    const hx = map.nx + 1, avg = new Float32Array(map.vh.length); for (let j = 0; j <= map.ny; j++) for (let i = 0; i <= map.nx; i++) { let a = 0, n = 0; for (let v = -4; v <= 4; v += 2) for (let u = -4; u <= 4; u += 2) { a += map.vh[clamp(j + v, 0, map.ny) * hx + clamp(i + u, 0, map.nx)]; n++; } avg[j * hx + i] = clamp((a / n - map.vh[j * hx + i]) / 1.1, 0, 1); }
    Terra.cells(map, (q, t, x, y) => { const k = q * 4; A[k] = (SO[t] || 0) * 255; A[k + 1] = 0; A[k + 2] = t === T.FOREST ? 255 : t === T.BRUSH || t === T.ORCHARD ? 70 : 0; A[k + 3] = 255; const i = Math.min(map.nx, Math.round(x / CELL)), j = Math.min(map.ny, Math.round(y / CELL)); B[k] = 0; B[k + 1] = Math.max(t === T.MARSH ? 200 : 0, avg[j * hx + i] * 170); B[k + 2] = 0; B[k + 3] = 255; });
    ty.forEach((c, i) => c.getContext('2d').putImageData(im[i], 0, 0));
    const C = [mk(w, h), mk(w, h), mk(w, h)], g = C.map(c => { const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.lineJoin = 'round'; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); return x; }); g[0].drawImage(ty[0], 0, 0, w, h); g[1].drawImage(ty[1], 0, 0, w, h); g.forEach(x => x.scale(S, S));
    const line = (c, pts, lw, st, off = 0) => { c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); pts.forEach((q, i) => { const n = pts[Math.min(i + 1, pts.length - 1)], m = pts[Math.max(i - 1, 0)], d = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1, x = q[0] - (n[1] - m[1]) / d * off, y = q[1] + (n[0] - m[0]) / d * off; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
    for (const f of map.fields) if (f.ty === T.PLOW || f.ty === T.WHEAT) { g[2].fillStyle = f.dir ? '#0f0' : '#00f'; g[2].fillRect(f.x, f.y, f.w, f.h); }
    // 길: 가장자리는 풀이 섞이고 바퀴 자국 사이에는 풀이 남는다. 자국에는 물이 고인다
    for (const r of map.roads) { const pv = r.ty === T.PAVED; if (pv) { line(g[0], r.pts, r.w + 1.6, 'rgba(255,0,0,.5)'); line(g[0], r.pts, r.w - .4, '#f0f'); } else for (const [d, a] of [[3, .16], [2, .19], [1, .23], [0, .3], [-.9, .45], [-1.8, 1]]) line(g[0], r.pts, r.w + d, `rgba(0,255,0,${a})`); line(g[2], r.pts, r.w + 1, '#000'); if (pv) line(g[1], r.pts, r.w, '#001000'); else { line(g[0], r.pts, .8, 'rgba(0,70,0,.7)'); line(g[1], r.pts, r.w, '#003800'); for (const o of [-1.05, 1.05]) line(g[1], r.pts, .8, '#00e000', o); } }
    // 나무 밑과 건물 둘레의 옅은 그늘
    const sh = g[2]; const dab = (x, y, r, a) => { const q = sh.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,0,0,${a})`); q.addColorStop(1, 'rgba(255,0,0,0)'); sh.fillStyle = q; sh.fillRect(x - r, y - r, r * 2, r * 2); }; sh.globalCompositeOperation = 'lighter';
    map.t.forEach((t, k) => { if (t !== T.FOREST) return; const i = k % map.nx, j = (k / map.nx) | 0; for (let e = 0; e < 2; e++) dab((i + hash2(k, e, s)) * CELL, (j + hash2(k, e + 40, s)) * CELL, 5, .55); });
    for (const b of map.bld) for (let e = 0; e < 6; e++) { sh.fillStyle = 'rgba(255,0,0,.13)'; const d = e * .55 - .4; sh.fillRect(b.i * CELL + .7 - d, b.j * CELL + .7 - d, b.w * CELL - 1.4 + d * 2, b.h * CELL - 1.4 + d * 2); }
    const P = g.map(x => x.getImageData(0, 0, w, h).data), a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4);
    for (let k = 0; k < a.length; k += 4) { const pv = Math.min(P[0][k], P[0][k + 2]) > 200 && P[0][k + 1] < 40; a[k] = pv ? 0 : P[0][k]; a[k + 1] = P[0][k + 1]; a[k + 2] = pv ? 0 : P[0][k + 2]; a[k + 3] = pv ? 255 : 0; b[k] = 255 - P[2][k]; b[k + 1] = P[1][k + 1]; b[k + 2] = P[2][k + 1]; b[k + 3] = P[2][k + 2]; }
    return { w, h, a, b };
  }
  // 전장 밖 풍경 그림. 조각보 같은 밭과 숲. 나무도 같은 식(wood)으로 심는다
  static wood(p, x, y) { return fbm(x / 150, y / 150, p.seed + 100, 3) > ({ forest: .46, marsh: .53 }[p.theme] || .57); }
  static outside(map, env) {
    const p = map.p, M = Terra.M, N = 512, D = Math.max(map.W, map.H) + 2 * M, d = new Uint8Array(N * N * 4), win = p.season === 'winter', b = env.base, s = p.seed;
    const cr = win ? [[.84, .87, .91], [.78, .79, .81], [.81, .83, .86]] : p.season === 'summer' ? [[.62, .53, .28], [.36, .27, .19], [.40, .41, .23], [.33, .39, .2]] : p.season === 'autumn' ? [[.33, .25, .17], [.48, .42, .25], [.38, .36, .22]] : [[.33, .25, .17], [.32, .38, .19], [.38, .38, .24]];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + .5) / N * D - M, y = (j + .5) / N * D - M, od = Math.max(-x, -y, x - map.W, y - map.H), k = (j * N + i) * 4; let c = b, a = 0;
      if (od > 24) { const u = (x * .93 + y * .36) / 210, v = (y * .93 - x * .36) / 130, iv = Math.floor(v), iu = Math.floor(u + hash2(iv, 3, s)), h = hash2(iu, iv, s + 8), fu = u + hash2(iv, 3, s) - iu, fv = v - iv; if (h < .55 && p.theme !== 'forest') { c = cr[Math.floor(h / .55 * cr.length)]; if (Math.min(fu * 210, fv * 130) < 5) c = V3.mul(b, .75); } if (Terra.wood(p, x, y)) { c = win ? [.62, .64, .64] : [.20, .22, .12]; a = 1; } }
      const n = .9 + .2 * vnoise(x / 40, y / 40, s + 3); for (let q = 0; q < 3; q++) d[k + q] = clamp(c[q] * n, 0, 1) * 255; d[k + 3] = a * 255;
    }
    return { n: N, D, d };
  }
  static tex(R, k, w, h, d, f) { const gl = R.gl; if (R[k]) gl.deleteTexture(R[k]); const t = R[k] = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t); if (f) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, d); else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); } for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, f ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v); const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af && !f) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  static setMap(R, map, env) { const c = Terra.control(map), o = Terra.outside(map, env); Terra.tex(R, 'ctA', c.w, c.h, c.a); Terra.tex(R, 'ctB', c.w, c.h, c.b); Terra.tex(R, 'outT', o.n, o.n, o.d); Terra.tex(R, 'hgT', map.nx + 1, map.ny + 1, map.vh, 1); R.outD = o.D; R.ct = c; }
  // 땅·물·풀 셰이더에 넘길 값. 텍스처 자리: 0 땅 그림, 5 바깥, 6·7 배치도, 10·11 재질, 12 높이
  static bind(R, P, q = R.q) {
    const gl = R.gl, u = P.u, t = (k, i, x, a) => { if (!u[k]) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(a ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, x); gl.uniform1i(u[k], i); };
    t('uTex', 0, R.tex); t('uOut', 5, R.outT); t('uCa', 6, R.ctA); t('uCb', 7, R.ctB); t('uMat', 10, R.matT, 1); t('uMn', 11, R.matN, 1); t('uHg', 12, R.hgT); t('uBm', 5, R.bldT, 1); t('uBn', 6, R.bldN, 1);
    if (u.uSize) gl.uniform2f(u.uSize, R.map.W, R.map.H); if (u.uOr) gl.uniform2f(u.uOr, Terra.M, R.outD); if (u.uQ) gl.uniform1i(u.uQ, q); if (u.uRd) { const e = Terra.road(R.map.p.season); gl.uniform3fv(u.uRd, e[0]); gl.uniform3fv(u.uPv, e[1]); } if (u.uWl) gl.uniform1f(u.uWl, R.wat ? -1.25 : -99);
  }
  // 흙길과 포장도로의 색
  static road(s) { const h = c => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16) / 255); return s === 'winter' ? [h('#9a948a'), h('#8a8a8a')] : [h(s === 'autumn' ? '#54412e' : '#8a7350'), h('#6b675f')]; }
  // 물 표면: 강 칸과 그 이웃 칸. 겹치지 않게 깔아야 반투명이 두 번 칠해지지 않는다
  static water(R, map) {
    const S = new Set(), v = [], ix = []; for (let j = 0; j < map.ny; j++) for (let i = 0; i < map.nx; i++) if ([T.WATER, T.ICE, T.BRIDGE].includes(map.t[j * map.nx + i])) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) S.add((j + b + 1) * 4096 + i + a + 1);
    map.wc = null; if (!S.size) return null; map.wc = [...S].map(q => [(q % 4096 - .5) * CELL, (Math.floor(q / 4096) - .5) * CELL]); for (const q of S) { const i = q % 4096 - 1, j = Math.floor(q / 4096) - 1, b = v.length / 6; for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) v.push((i + a) * CELL, -1.25, (j + c) * CELL, 0, 1, 0); ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } return R.vmesh(v, ix);
  }
}
Terra.M = 1200; // 전장 밖으로 그리는 너비 (m)

// 풀밭의 큰 얼룩. 땅과 풀포기가 같은 식을 써서 색이 어긋나지 않는다
const MEADOW_GLSL = `
float dryk(vec2 p,float wet){return smoothstep(.40,.70,vn(p*.045+9.)*.40+vn(p*.012+3.)*.35+vn(p*.31)*.25-wet*.25);}
vec3 meadow(vec2 p,float dry){return mix(vec3(.86,.93,.80),vec3(1.10,1.03,.88),dry)*(.80+.24*vn(p*.31)+.18*vn(p*.95+4.));}
`;
const TER_GLSL = MEADOW_GLSL + `in vec3 vN,vW,vE;out vec4 o;uniform sampler2D uTex,uOut,uCa,uCb;uniform highp sampler2DArray uMat,uMn;uniform vec2 uSize,uOr;uniform vec3 uRd,uPv;uniform int uQ;uniform float uWl;
vec3 sC,sN;float sR,sA,sW,sH;vec2 dx,dy;
// 재질 하나를 얹는다. 무늬가 되풀이되지 않게 두 자리를 섞어 읽고, 높은 알갱이가 위로 오도록 높이로 섞는다
void lay(int i,float m,float w,vec2 p,float kn){if(w<.02)return;vec2 q=p/m,ax=dx/m,ay=dy/m;float l=float(i);vec4 a=textureGrad(uMat,vec3(q,l),ax,ay),n=textureGrad(uMn,vec3(q,l),ax,ay);
 if(uQ>1&&length(ax)+length(ay)<.12){float k=smoothstep(.35,.65,vn(p*.13+l*7.)+(a.a-.5)*.3);if(k>.01){vec2 r=vec2(q.y,-q.x)*.83+.37;vec2 bx=vec2(ax.y,-ax.x)*.83,by=vec2(ay.y,-ay.x)*.83;vec4 a2=textureGrad(uMat,vec3(r,l),bx,by),n2=textureGrad(uMn,vec3(r,l),bx,by);n2.xy=vec2(1.-n2.y,n2.x);a=mix(a,a2,k);n=mix(n,n2,k);}}
 vec3 c=a.rgb/max(textureLod(uMat,vec3(.5,.5,l),12.).rgb,.02);w*=exp(a.a*5.);sC+=c*w;sN+=vec3((n.xy*2.-1.)*kn,0.)*w;sR+=n.b*w;sA+=n.a*w;sH+=a.a*w;sW+=w;}
void main(){vec2 p=vW.xz,wq=p*.45,P=p;vec3 fn=vN;float dg=vE.x+vE.y+vE.z>0.?1.:0.,wl=step(.001,vE.y);/* wl: 참호의 깎은 벽. 대전차호의 비탈은 완만해서 면이 아니라 부드러운 법선으로 칠한다 */if(dg>0.){fn=normalize(cross(dFdy(vW),dFdx(vW)));if(fn.y<0.)fn=-fn;if(fn.y<.6&&wl>0.)P=abs(fn.x)>abs(fn.z)?vec2(p.y,vW.y):vec2(p.x,vW.y);}dx=dFdx(P);dy=dFdy(P);vec2 q=max(-p,p-uSize);float od=max(q.x,q.y),d=length(vW-uEye);
 float n1=vn(p*.31),n2=vn(p*1.3);float rw=1.-.8*step(.02,texture(uCa,p/uSize).g+texture(uCa,p/uSize).a);vec2 wp=p+(vec2(vn(wq),vn(wq+31.))-.5)*1.1*rw,uv=wp/uSize;float ot=smoothstep(-3.,9.,od+(n1-.5)*8.);
 vec3 c=texture(uTex,uv).rgb;vec4 A=texture(uCa,uv),B=texture(uCb,uv);
 if(ot>0.){vec4 x=texture(uOut,(wp+uOr.x)/uOr.y);c=mix(c,x.rgb,ot);A=mix(A,vec4(0.,0.,x.a,0.),ot);B=mix(B,vec4(1.-x.a*.35,0.,0.,0.),ot);}
 float jt=(n2-.5)*.5+(n1-.5)*.3,so=smoothstep(.2,.8,A.r*(1.-.35*uSnow)+jt*step(.03,A.r)),n5=vn(p*3.9+2.),re=A.g+((n2-.5)*.42+(n1-.5)*.34+(n5-.5)*.30)*smoothstep(.02,.2,A.g)*(1.-smoothstep(.85,1.,A.g)),rd=smoothstep(.42,.60,re),li=smoothstep(.2,.8,A.b+jt*step(.03,A.b)),pv=smoothstep(.3,.6,A.a);
 float dry=dryk(p,B.g);so*=(1.-rd)*(1.-pv);float ex=smoothstep(.25,.75,vE.x+(n5-.5)*.55+(n2-.5)*.4);if(uSnow>.5)ex*=mix(.55*smoothstep(.35,.7,n2*.6+n5*.4),1.,max(wl>0.?smoothstep(.72,.56,fn.y)*smoothstep(.004,.03,vE.z):smoothstep(.93,.70,normalize(vN).y+(n5-.5)*.22+(n2-.5)*.12)*smoothstep(.02,.2,vE.z),vE.z*.75));if(dg>0.){so=max(so,ex);li*=1.-ex;rd*=1.-ex;pv*=1.-ex;}li*=(1.-rd)*(1.-pv)*(1.-so);float gr=max(0.,1.-so-rd-li-pv);
 // 길섶: 밟혀서 마르고 짧은 풀에 흙이 비친다
 float vg=smoothstep(.05,.45,re)*(1.-rd);dry=mix(dry,1.,vg*.8*(1.-uWet));float rut=smoothstep(.30,.75,B.g)*rd;c=mix(c,uRd,vg*.38);c=mix(c,uRd*mix(1.,.66,rut),rd);c=mix(c,uPv,pv);if(dg>0.)c=mix(c,mix(vec3(.37,.295,.215),vec3(.30,.245,.19),uSnow)*(1.-.35*uWet)*(.86+.28*n1),ex);
 sC=vec3(0.);sN=vec3(0.);sR=sA=sW=sH=0.;
 if(uSnow>.5){float th=smoothstep(.35,.75,n2*.5+n1*.5);lay(5,7.,gr+li*.8+so*.62*(1.-dg*ex)+rd*(.25+.4*th)+pv*.35*th,P,.9);lay(2,3.6,so*mix(.38,1.,dg*ex),P,1.);lay(3,4.,rd*.8,p,.8);lay(6,4.2,pv,p,1.);lay(4,3.4,li*.12,p,1.);}
 else{float mu=clamp(uWet*1.1,0.,1.);lay(0,2.6,gr*(1.-dry*.85),P,1.);lay(1,3.1,gr*dry,P,1.);lay(2,3.4,so*(1.-mu*.5),P,1.2);lay(7,5.,(so*.5+rd)*mu,p,1.1);lay(3,4.2,rd*(1.-mu),p,1.);lay(4,3.,li,p,1.);lay(6,4.2,pv,p,1.);
  // 풀밭의 큰 얼룩: 마른 곳은 누렇고 낮은 곳은 짙다
  c*=mix(vec3(1.),meadow(p,dry),gr*(1.-ot*.5));}
 sC/=sW;sN/=sW;sR/=sW;sA/=sW;sH/=sW;float near=1.-smoothstep(60.,420.,d);
 sC=mix(vec3(dot(sC,vec3(.33))),sC,.6);if(uQ>0&&gr+so>.1&&uSnow<.5){vec4 z=texture(uMat,vec3(p/13.+.3,4.)),z2=texture(uMat,vec3(p.yx/47.,7.));sC*=mix(1.,(.55+z.a*.95)*(.62+z2.a*.95),(gr+so*.5)*smoothstep(6.,50.,d)*.85);}c=lin(c)*sC;vec3 N=normalize(vN);vec2 t=sN.xy;
 // 바퀴 자국은 살짝 패어 있다
 if(rd>.05&&uSnow<.5&&d<160.){vec2 e=vec2(.35,0.)/uSize.x,f=vec2(0.,.35)/uSize.y;t+=vec2(texture(uCb,uv+e).g-texture(uCb,uv-e).g,texture(uCb,uv+f).g-texture(uCb,uv-f).g)*.55*rd*(1.-smoothstep(60.,160.,d));}
 // 고랑
 float fw=length(fwidth(p));float fu=smoothstep(.45,.15,fw)*max(so,.4)*(1.-uSnow*.4)*(1.-dg*ex);if(fu>0.&&B.b+B.a>.1){vec2 fp=mix(p,wp,.15);float x=(B.b>B.a?fp.x:fp.y)*6.283/1.05,k=smoothstep(.3,.7,max(B.b,B.a))*fu*(1.-rd);float s=sin(x);t+=(B.b>B.a?vec2(1.,0.):vec2(0.,1.))*-cos(x)*.42*k;c*=1.+s*.22*k;sA*=1.+min(s,0.)*.3*k;}
 // 중간 거리에서도 땅이 매끈해 보이지 않게 큰 굴곡을 얹는다
 if(uQ>0){vec2 m1=texture(uMn,vec3(p/23.,2.)).xy*2.-1.,m2=texture(uMn,vec3(p/61.,7.)).xy*2.-1.;t+=(m1*.30+m2*.34)*(1.-smoothstep(300.,1100.,d))*(1.-pv)*(1.-uSnow*.45);}
 if(dg>0.){N=normalize(mix(N,fn,smoothstep(.72,.55,fn.y)*smoothstep(.004,.03,vE.z)*wl));if(fn.y<.6)t*=.6;}vec3 n=normalize(N+(fn.y<.6&&wl>0.?(abs(fn.x)>abs(fn.z)?vec3(0.,t.y,t.x):vec3(t.x,t.y,0.)):vec3(t.x,0.,t.y)));
 float ro=sR,ao=sA*mix(1.,B.r,.55)*(1.-.62*vE.z);
 if(uSnow>.5){c=mix(c,c*vec3(.95,.98,1.04),.6);float sp=step(.9965,h21(floor(p*80.)))*(1.-smoothstep(12.,70.,d))*(1.-rd);c+=sp*.5*uSunC*max(dot(n,uSun),0.);}
 // 강가의 젖은 흙
 float bk=1.-smoothstep(uWl+.05,uWl+.75,vW.y+(n2-.5)*.3);c*=1.-.5*bk*(1.-uSnow);ro=mix(ro,.45,bk*(1.-uSnow));
 // 웅덩이: 낮은 곳과 바퀴 자국에만 고인다
 float pud=0.;if(uWet>0.){float wt=B.g*(.55+.45*uWet)+(n1-.5)*.75+(vn(p*.11+5.)-.5)*.5+(n2-.5)*.18-(sH-.45)*.35+(rd+so*.35)*.12;pud=smoothstep(.70,.78,wt)*step(od,0.)*uWet;float dm=smoothstep(.2,.65,wt);c*=mix(1.,.55,uWet*(.45+.55*dm));ro=mix(ro,mix(.75,.42,dm),uWet*(1.-gr*.5));ro=mix(ro,.06,pud);n=normalize(mix(n,vec3(0.,1.,0.),pud*.97));c=mix(c,vec3(.030,.025,.018),pud*.75);ao=mix(ao,1.,pud);}
 vec3 L=lit(c,n,vW,ro,0.,ao,0.)+c*leak(.36*A.b*(1.-uSnow))*ao;if(pud>0.){vec3 v=normalize(uEye-vW);float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);L+=skyc(r)*mix(.45,.9,smoothstep(.0,.25,r.y))*f*pud;}
 o=vec4(fog(L,vW),1.);}`;

const WAT_GLSL = `in vec3 vN,vW;out vec4 o;uniform float uTime;uniform sampler2D uRef;uniform vec3 uRp,uR,uF;uniform sampler2D uHg;uniform vec2 uSize;
float wv(vec2 p){float t=uTime;return vn(p*.55+vec2(t*.10,t*.32))*.55+vn(p*1.45-vec2(t*.28,-t*.5))*.28+vn(p*3.7+vec2(t*.6,t*.9))*.12+vn(p*8.3-vec2(t*.9,-t*.7))*.05;}
void main(){vec2 p=vW.xz;float d=length(uEye-vW);vec3 v=normalize(uEye-vW);
 vec2 hn=uSize/${CELL}.;float bed=texture(uHg,(p/${CELL}.+.5)/(hn+1.)).r,dp=max(vW.y-bed,0.);
 if(uSnow>.5){float cr=smoothstep(.03,.0,abs(fb(p*.35)-.5))*.5;vec3 c=lin(mix(vec3(.62,.72,.80),vec3(.86,.89,.93),smoothstep(.42,.6,fb(p*.2+3.))));c=mix(c,vec3(.12,.2,.26),cr);vec3 n=normalize(vec3((vn(p*2.)-.5)*.08,1.,(vn(p*2.+9.)-.5)*.08));o=vec4(fog(lit(c,n,vW,.25,0.,1.,0.),vW),1.);return;}
 float e=.07+d*.0012,h=wv(p),k=.15*(1.-smoothstep(20.,260.,d)*.85);vec3 n=normalize(vec3(-(wv(p+vec2(e,0.))-h)/e*k,1.,-(wv(p+vec2(0.,e))-h)/e*k));
 float fr=.02+.98*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);r.y=abs(r.y)+.02;float s=shadow(vW,vec3(0.,1.,0.))*cloud(vW);
 // 비스듬히 보면 건너편 강둑과 나무가 비친다
 float bnk=smoothstep(.10,.30,r.y+(vn(p*.09+r.xz*2.)-.5)*.16);vec3 sk=skyc(r)+glow(r)*.6,re;
 if(uRp.z>.5){vec2 q=gl_FragCoord.xy*uRp.xy+vec2(dot(n.xz,uR.xz)*.22,-dot(n.xz,normalize(uF.xz))*.55);vec4 m=texture(uRef,clamp(q,.002,.998));m+=texture(uRef,clamp(q+n.zx*vec2(.05,.12),.002,.998));m*=.5;re=m.rgb+sk*(1.-m.a);}else re=mix(uAmb*vec3(.10,.13,.07),sk,bnk);
 vec3 dc=vec3(.052,.060,.034)*(uAmb*.9+uSunC*s*.32);vec3 c=mix(dc,re,fr)+uSunC*s*pow(max(dot(r,uSun),0.),mix(500.,120.,smoothstep(20.,300.,d)))*3.;
 float a=1.-exp(-dp*3.2);a=mix(a,1.,fr*smoothstep(.0,.15,dp));float fo=smoothstep(.10,.0,abs(dp-.07-.05*sin(uTime*.8+p.x*.6+p.y*.4)))*smoothstep(.45,.7,vn(p*3.+uTime*.2))*.25;c=mix(c,(uAmb+uSunC*s*.5)*.45,fo);
 o=vec4(fog(c+pts(vec3(.1),n,vW),vW)*a,a);}`;

// 카메라 둘레의 풀밭. 9m 구획마다 한 번 만들어 두고, 카메라가 옮겨 가면 구획만 갈아 끼운다
class Turf {
  constructor(W) { this.W = W; this.C = new Map(); this.key = ''; this.n = 0; }
  clear() { this.C.clear(); this.key = ''; this.n = 0; }
  make(a, b, st, holes) {
    const W = this.W, R = W.R, map = W.map, snow = W.env.snow, N = Math.round(9 / st), ct = R.ct, g = { d: new Float32Array(16 * 16), n: 0 }, fl = { d: new Float32Array(16 * 4), n: 0 };
    const cr = holes.filter(c => Math.abs(c.x - a * 9 - 4.5) < 5 + c.r * 3.2 && Math.abs(c.y - b * 9 - 4.5) < 5 + c.r * 3.2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const A = a * N + i, B = b * N + j, x = (A + hash2(A, B, 2)) * st, y = (B + hash2(A, B, 3)) * st; if (x < 0 || y < 0 || x > map.W || y > map.H) continue;
      let t = map.type(x, y); if (t === T.DITCH && W.sim._dg) t = W.sim._dg.get(map.ci(x, y)) ?? t; const k = (Math.min(ct.h - 1, y / map.H * ct.h | 0) * ct.w + Math.min(ct.w - 1, x / map.W * ct.w | 0)) * 4; if (t !== T.GRASS && t !== T.BRUSH && t !== T.FOREST && t !== T.TALL && t !== T.FELL && t !== T.ORCHARD && t !== T.ROAD && t !== T.PAVED) continue; if (ct.a[k + 1] > 120 || ct.a[k + 3] || t === T.PAVED && ct.a[k] > 60) continue; // 길은 칸이 아니라 실제 너비로 가린다
      const q0 = hash2(A, B, 1), pt = fbm(x / 14, y / 14, 91, 3); if (snow ? pt < .52 || q0 > .22 : q0 > (t === T.FOREST ? .4 : .55 + pt * .8)) continue; let bn = 1; for (const c of cr) { const d = Math.hypot(c.x - x, c.y - y) / c.r; if (d < 3.2) bn = Math.min(bn, d < 1.45 ? 0 : c.t === undefined ? 1 : (d - 1.45) / 1.75 + .5 * (fbm((x - c.x) / c.r / d * 2.2 + c.x, (y - c.y) / c.r / d * 2.2 + c.y, 17, 2) - .5)); } if (bn < .3 || bn < .7 && q0 > bn * .5) continue; // 폭발 자리는 풀이 벗겨지고 둘레는 그을린다
      const q = (.82 + .34 * hash2(A, B, 4)) * clamp(.25 + bn * .85, .3, 1); if (W.trench && W.trench.bare(x, y)) continue; const mw = W.obst && W.obst.mown(x, y); R.putYaw(!snow && q0 < .03 && pt > .54 && !mw ? fl : g, x, R.hf(x, y), y, A * 7 + B, ((snow ? .25 : .5) + .5 * hash2(A, B, 5) + (snow ? .3 : .9) * Math.max(0, pt - .45)) * (mw && !snow ? .42 : 1), [q, q, q, 5]);
    }
    return { g: g.d.slice(0, g.n * 16), f: fl.d.slice(0, fl.n * 16) };
  }
  update() {
    const W = this.W, R = W.R, cam = R.cam, G = W.dynB.grass, F = W.dynB.flower; if (cam.dist * R.zk > 170) { G.hide = F.hide = 1; return; } G.hide = F.hide = 0;
    const st = [1.5, .9, .75][R.q], r = [30, 50, 74][R.q], k0 = R.zk < 1 ? clamp(1 - r * .5 / cam.dist, .55, 1) : .55, x = lerp(R.eye[0], cam.x, k0), y = lerp(R.eye[2], cam.y, k0); R.turfC = [x, y, r];
    const H = W.sim.holes || [], n = W.ncr + H.length; if (n !== this.n || st !== this.st) {
      if (st === this.st && H.length === this.nh && n > this.n && n - this.n < 40) for (const c of W.sim.craters.slice(this.n - H.length, W.ncr)) { const q = c.r * 3.2; for (let j = Math.floor((c.y - q) / 9); j <= (c.y + q) / 9; j++) for (let i = Math.floor((c.x - q) / 9); i <= (c.x + q) / 9; i++) this.C.delete(i + ',' + j); } // 새 탄흔 둘레만 다시 심는다
      else this.C.clear(); this.key = ''; this.n = n; this.nh = H.length; this.st = st; }
    const ci = Math.floor(x / 9), cj = Math.floor(y / 9), key = ci + ',' + cj; if (key === this.key) return;
    let hs = null, done = 1; const t0 = performance.now(), k = Math.ceil(r / 9) + 1, L = [];
    for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) { const d = Math.hypot(a, b); if (d * 9 < r + 9) L.push([d, ci + a, cj + b]); } L.sort((a, b) => a[0] - b[0]); const use = [];
    for (const [, a, b] of L) { const id = a + ',' + b; let c = this.C.get(id); if (!c) { if (performance.now() - t0 > 5) { done = 0; continue; } hs = hs || W.sim.craters.slice(0, W.ncr).concat(H.map(o => ({ x: o[0], y: o[1], r: .6 }))); this.C.set(id, c = this.make(a, b, st, hs)); } use.push(c); }
    for (const [B, f] of [[G, 'g'], [F, 'f']]) { let m = 0; for (const c of use) m += c[f].length; if (B.d.length < m) B.d = new Float32Array(m * 1.3 + 16 | 0); let o = 0; for (const c of use) { B.d.set(c[f], o); o += c[f].length; } B.n = m / 16; B.dirty = 1; }
    if (done) this.key = key; if (this.C.size > 1500) this.C.clear();
  }
}
