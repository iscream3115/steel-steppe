// 쓰러지는 병사: 관절이 꺾이는지, 떠는지, 얼마나 걸리는지:  node tests/ragdoll.js
const fs = require('fs'), path = require('path');
const G = new Function(['util', 'data', 'gl', 'map', 'soldier'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n') + '\nreturn {Man,Rag,RagCol,RN,RC,V3,JN,poseAt,TAU};')(), { V3, RN } = G;
const ID = { hd: 2, nb: 1, ws: 15, pel: 0, kR: 11, kL: 12, sL: 4 };
function make(kind, part, dir, pow, way, seed, v = 0, H = () => 0, col = null) {
  const m = new G.Man(Math.round(seed * 1000), 0, 0, 0); m.step(kind, 0, 0, 0, 0, 0, 'k98'); const J = m.joints(null), P = {}; for (const n of RN) P[n] = n === 'hd' ? V3.add(J.nb, V3.mul(J.hF[1], .17)) : J[n];
  return new G.Rag(P, H, { vel: () => [v, 0, 0], gun: [J.gr, V3.add(J.gr, V3.mul(J.wF[0], .62))], wu: J.wF[1], hit: part ? [ID[part], dir, pow] : null, way, seed, col });
}
module.exports = { G, make };
if (require.main === module) {
  let bad = 0; const T = []; let subs = 0, ms = 0;
  for (const [kind, v] of [['stand', 0], ['aimstand', 0], ['kneel', 0], ['prone', 0], ['run', 3.6]]) for (const [part, way] of [['hd', 'head'], ['ws', 'fold'], ['nb', 'back'], ['kR', 'leg'], ['kL', 'leg'], ['ws', 'run'], [null, 'limp']]) {
    let st = 0, mx = 0, str = 0, kn = 0, el = 0, low = 9, late = 0, n = 0, dx = 0, dz = 0;
    for (const a of [0, 1, 2, 3]) for (const s of [.1, .5, .9]) {
      const d = [Math.cos(a * Math.PI / 2), 0, Math.sin(a * Math.PI / 2)], r = make(kind, part, d, 1.4, way, s, v), t0 = process.hrtime.bigint(); let p1 = null;
      while (!r.done) { r.sub(); subs++; if (r.t > 2.5) for (let i = 0; i < 16; i++) late = Math.max(late, Math.hypot(...V3.sub(r.p[i], r.q[i])) * 60); }
      ms += Number(process.hrtime.bigint() - t0) / 1e6; n++; st += r.t; mx = Math.max(mx, r.t); const B = r.frame(0, 15, 9, 10);
      for (const [i, j, L] of G.RC) str = Math.max(str, Math.abs(Math.hypot(...V3.sub(r.p[i], r.p[j])) / L - 1)); for (const p of r.p) { low = Math.min(low, p[1]); if (!isFinite(p[0] + p[1] + p[2])) bad++; }
      for (const o of [0, 1]) { const h = r.p[9 + o], k = r.p[11 + o], an = r.p[13 + o], L = V3.sub(an, h), q = V3.cross(B[2], L), l = Math.hypot(...q); if (l / Math.hypot(...L) > .3) kn = Math.min(kn, V3.dot(V3.sub(k, h), q) / l); }
      const h = V3.sub(r.p[2], r.p[0]); dx += h[0] * d[0] + h[2] * d[2]; dz += Math.abs(r.p[2][1]);
    }
    console.log(kind.padEnd(9), way.padEnd(5), '멈춤', (st / n).toFixed(1), '최대', mx.toFixed(1) + '초 | 뼈 늘어남', (str * 100).toFixed(1) + '% 무릎 반대로', (-kn * 100).toFixed(1) + 'cm 바닥 아래', Math.min(0, low * 100).toFixed(1) + 'cm 늦은 떨림', late.toFixed(2) + 'm/s | 머리가 탄 방향으로', (dx / n).toFixed(2) + 'm 머리 높이', (dz / n).toFixed(2));
    if (str > .06 || kn < -.05 || mx > 6) bad++;
  }
  // 벽, 창틀, 나무를 뚫지 않는지
  let all = 0;
  const V = V3, go = (name,mk,chk)=>{let bad=0,n=0,T=0;const X={};for(let d=0;d<8;d++)for(const s of [.1,.3,.5,.7,.9])for(const w of ['fold','back','head','limp']){const C=mk();const r=make('stand',w==='head'?'hd':w==='limp'?null:'nb',[Math.cos(d*.785),0,Math.sin(d*.785)],1.8,w,s,w==='limp'?3:0,()=>0,C);while(!r.done)r.sub();n++;T+=r.t;const e=chk(r,X);if(e)bad++}all+=bad;console.log(name,'이상',bad,'/',n,'평균',(T/n).toFixed(2),JSON.stringify(X))};
  const N=5.3;const bld=()=>({x:-N+.75,y:0,z:0,w:1.5,h:1.5,fl:2,yaw:0});
  const w0=[{s:0,p:0,cy:1.56,w:1.1,h:1.32,f:0}];
  go('안쪽 벽, 창',()=>{const C=new G.RagCol();C.b=bld();C.in=.14;C.g=0;C.w=w0;C.ground=()=>-.4;return C},(r,X)=>{let o=0,b=0;for(let i=0;i<16;i++){if(r.out[i])o++;const d=r.p[i][0]-.75;if(!r.out[i]&&d>-.17+.02&&!(Math.abs(r.p[i][2])<.56))b=1}if(o)X[o>13?'밖으로':'창틀에 걸침']=(X[o>13?'밖으로':'창틀에 걸침']||0)+1;return b});
  go('바깥벽',()=>{const C=new G.RagCol();C.b={x:N+.8,y:0,z:0,w:1.5,h:1.5,fl:1,yaw:0};return C},r=>r.p.slice(0,16).some((p,i)=>p[0]>.8-.19));
  go('나무',()=>{const C=new G.RagCol();C.tree=[[.55,.1,.16],[-.6,0,.16]];return C},(r)=>{let b=0;for(const T of [[.55,.1],[-.6,0]])for(const [i,j] of [[0,1],[9,11],[11,13],[10,12],[12,14]])for(let u=0;u<=1;u+=.1){const x=r.p[i][0]*(1-u)+r.p[j][0]*u-T[0],z=r.p[i][2]*(1-u)+r.p[j][2]*u-T[1];if(Math.hypot(x,z)<.12)b=1}return b});
  bad += all;
  console.log('한 번 계산', (ms / subs * 1000).toFixed(0) + 'µs, 이상', bad); process.exitCode = bad ? 1 : 0;
}
