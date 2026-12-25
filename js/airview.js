'use strict';
// 항공지원의 화면과 소리, 요청 메뉴. 규칙은 js/air.js. 모형과 소리는 정식 자료가 올 때까지의 임시다 (바꿔 끼울 이름은 AIR.md)
const AFONT = '600 12px "Segoe UI","Malgun Gothic","Microsoft YaHei UI","Yu Gothic UI",sans-serif';

// ---- 임시 모형. 앞 +x, 위 +y, 오른쪽 +z, 원점은 무게중심. 칠은 윗면과 아랫면을 가른다
const PCOL = { ju: [[.25, .3, .235], [.5, .56, .6]], il: [[.25, .31, .19], [.52, .61, .68]], gl: [.2, .27, .3], bk: [.05, .05, .055], st: [.25, .25, .26] };
// 단면을 이은 동체. s: [x, 가운데 높이, 반폭, 반높이]
function airBody(b, s, C, seg = 14) { return b.loft(s.map(([x, y, w, h]) => Array.from({ length: seg }, (_, j) => { const a = j / seg * TAU; return [x, y + Math.sin(a) * h, Math.cos(a) * w]; })), (i, j) => Math.sin(j % seg / seg * TAU) > -.25 ? C[0] : C[1]); }
// 날개: 단면 [바깥쪽 z, 높이, 앞전 x, 뒷전 x, 두께]를 한쪽씩 잇는다. v 1 이면 수직꼬리(z 와 높이를 바꾼다)
function airWing(b, s, C, v) {
  for (const q of v ? [1] : [1, -1]) b.loft(s.map(([z, y, f, r, t]) => [[f, 0], [lerp(f, r, .12), .42], [lerp(f, r, .38), .5], [r, .03], [r, -.03], [lerp(f, r, .38), -.5], [lerp(f, r, .12), -.4]].map(([x, k]) => v ? [x, z, y + k * t] : [x, y + k * t, z * q])), (i, j) => v || j < 4 ? C[0] : C[1]); return b;
}
function airMark(b, s, c, u, w, r) { // 국적 표시. c 중심, u·w 판 위의 두 방향
  const n = V3.cross(u, w), P = (x, y) => V3.add(c, V3.add(V3.mul(u, x * r), V3.mul(w, y * r))), in0 = V3.sub(c, n), quad = (x, y, X, Y, col, l) => b.poly([P(x, y), P(X, y), P(X, Y), P(x, Y)].map(p => V3.add(p, V3.mul(n, l))), in0, col, 0);
  if (s === GE) { for (const [k, col, l] of [[.34, [.85, .85, .82], 0], [.2, [.04, .04, .045], .012]]) { quad(-1, -k, 1, k, col, l); quad(-k, -1, k, 1, col, l); } return; }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + Math.PI / 2, o = P(Math.cos(a), Math.sin(a)), e = q => P(Math.cos(a + q) * .39, Math.sin(a + q) * .39); b.poly([o, e(.628), c, e(-.628)], in0, [.62, .06, .05], 0); }
}
function tmpPlane(k) {
  const b = new VB(), ge = AIR[k].s === GE, C = ge ? PCOL.ju : PCOL.il, X = [1, 0, 0], Z = [0, 0, 1], Y = [0, 1, 0];
  if (ge) {
    airBody(b, [[4.1, .05, .34, .4], [3.6, -.02, .52, .66], [2.6, -.02, .56, .74], [1.2, .02, .56, .74], [-.8, .06, .55, .72], [-3, .12, .42, .56], [-5.4, .22, .22, .36], [-7, .3, .07, .16]], C);
    airBody(b, [[3.8, -.62, .3, .16], [3.4, -.72, .4, .3], [2.3, -.7, .36, .26], [1.6, -.6, .2, .1]], C); // 턱 밑 냉각기
    airBody(b, [[1.5, .6, .3, .1], [.8, .8, .4, .46], [-.4, .84, .42, .5], [-1.9, .8, .4, .46], [-2.9, .6, .28, .2]], [PCOL.gl, C[0]]); for (const x of [.7, 0, -.8, -1.6, -2.3]) b.box(x, 1.02, 0, .06, .64, .86, C[0], 0); b.box(-.8, 1.33, 0, 3, .05, .06, C[0], 0);
    airWing(b, [[.35, -.42, 1.5, -1.75, .46], [2.25, -.98, 1.45, -1.6, .42], [6.2, -.1, .75, -.95, .2], [6.9, .02, .3, -.8, .08]], C); // 꺾인 날개
    b.z2(s => { b.tube([[.9, -1, s * 2.3], [.75, -1.6, s * 2.3], [.6, -2.1, s * 2.3]], [[.36, .2], [.3, .17], [.26, .16]], 8, C[0], 0); b.ell([.45, -2.25, s * 2.3], [.72, .42, .2], 10, C[0], 0); b.lathe([.5, -2.5, s * 2.3], [0, 0, 1], [[-.1, .36], [.1, .36]], 14, PCOL.bk, 0); b.lathe([1.35, -1.05, s * 2.3], X, [[0, .1], [.25, .05]], 8, PCOL.st, 0); b.box(1.62, -1.05, s * 2.3, .04, .5, .07, [.35, .26, .16], 0); // 바퀴 덮개와 사이렌
      b.tube([[-6, .35, s * .1], [-6.1, .05, s * 1.3]], [.05, .05], 5, C[1], 0); airMark(b, GE, [-.1, -.19, s * 5.1], X, [0, -.22 * s, -.975], .5); airMark(b, GE, [-.1, -.5, s * 5.1], X, [0, .22 * s, .975], .5); airMark(b, GE, [-3.6, .15, s * .4], s > 0 ? X : [-1, 0, 0], Y, .36); });
    airWing(b, [[0, .42, -5.7, -7.1, .16], [2.3, .42, -5.85, -7.05, .1]], C); airWing(b, [[.3, 0, -5.5, -7.1, .16], [1.75, 0, -6, -7.2, .1]], C, 1); b.cone([-2.8, 1, 0], [-3.7, 1.18, 0], .03, .02, 5, PCOL.bk, 0);
  } else {
    airBody(b, [[4.3, 0, .3, .32], [3.8, -.02, .5, .56], [2.6, -.02, .56, .68], [1, 0, .58, .72], [-1, .04, .55, .7], [-3.2, .14, .4, .52], [-5.4, .26, .2, .32], [-6.9, .34, .06, .14]], C);
    const m2 = k === 'il2m'; airBody(b, m2 ? [[1.5, .58, .28, .08], [.8, .78, .38, .42], [-.4, .82, .4, .46], [-1.9, .76, .38, .42], [-2.7, .5, .26, .16]] : [[1.5, .58, .28, .08], [.8, .78, .38, .42], [-.4, .8, .4, .42], [-1.4, .62, .34, .22], [-2.4, .44, .2, .1]], [PCOL.gl, C[0]]); for (const x of m2 ? [.75, -.1, -1, -1.9] : [.75, -.1, -.9]) b.box(x, .96, 0, .06, .62, .82, C[0], 0);
    airWing(b, [[.4, -.5, 1.55, -1.85, .5], [2.3, -.5, 1.5, -1.8, .44], [6.7, -.05, .55, -1.05, .2], [7.3, .02, .05, -.85, .08]], C); b.box(3, .62, 0, 1.6, .16, .26, C[0], 0); // 기수 위 흡입구
    b.z2(s => { const n0 = b.v.length; airBody(b, [[2.3, -.62, .02, .02], [1.9, -.7, .24, .28], [.4, -.76, .28, .34], [-1, -.72, .22, .24], [-1.7, -.6, .03, .03]], C, 8); for (let i = n0; i < b.v.length; i += 10) b.v[i + 2] += s * 2.35; // 바퀴 주머니
      b.cone([1.4, -.48, s * 2.9], [2.5, -.46, s * 2.9], .05, .035, 6, PCOL.bk, 0); b.cone([1.4, -.46, s * 3.2], [2, -.45, s * 3.2], .03, .02, 5, PCOL.bk, 0);
      airMark(b, SU, [-.25, -.02, s * 5.2], X, [0, -.1 * s, -.99], .62); airMark(b, SU, [-.25, -.38, s * 5.2], X, [0, .1 * s, .99], .62); airMark(b, SU, [-3.7, .18, s * .39], s > 0 ? X : [-1, 0, 0], Y, .45); });
    airWing(b, [[0, .5, -5.4, -6.7, .16], [2.45, .54, -5.75, -6.6, .08]], C); airWing(b, [[.3, 0, -5.1, -7, .16], [1.75, 0, -5.9, -7.1, .08]], C, 1); if (m2) b.cone([-2.6, .8, 0], [-3.6, .95, 0], .035, .02, 5, PCOL.bk, 0);
  }
  b.lathe([ge ? 4.05 : 4.25, ge ? .05 : 0, 0], X, [[0, .33], [.25, .3], [.55, .16], [.7, .02]], 12, ge ? [.6, .6, .56] : [.5, .08, .06], 0); return b.v;
}
function tmpProp() { const b = new VB(); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, u = [0, Math.cos(a), Math.sin(a)], w = [.5, -Math.sin(a) * .86, Math.cos(a) * .86]; b.poly([V3.mul(u, .2), V3.add(V3.mul(u, .9), V3.mul(w, .13)), V3.mul(u, 1.65), V3.add(V3.mul(u, .9), V3.mul(w, -.13))], [-1, 0, 0], PCOL.bk, 0); b.poly([V3.mul(u, .2), V3.add(V3.mul(u, .9), V3.mul(w, .13)), V3.mul(u, 1.65), V3.add(V3.mul(u, .9), V3.mul(w, -.13))], [1, 0, 0], PCOL.bk, 0); } return b.v; }
function tmpBomb(k) { const b = new VB(), r = BOMB[k].cal / 2000, L = r * 8, c = k === 'fab100' ? [.2, .22, .2] : [.3, .33, .32]; b.lathe([0, 0, 0], [1, 0, 0], [[-L * .3, r * .3], [-L * .1, r * .85], [L * .15, r], [L * .38, r * .8], [L * .5, .01]], 10, c, 0); b.box(-L * .4, 0, 0, L * .22, r * 2, .02, c, 0); b.box(-L * .4, 0, 0, L * .22, .02, r * 2, c, 0); return b.v; }

const Air = {
  q: { r: 80, w: 0, c: null }, bm: [], V: {},
  // ---- 화면
  // 두 프레임 사이의 비행기 자리
  view(G, a, b, k) { const A = a.A || [], B = b.A || []; G.air = B.map(p => { const o = A.find(q => q.id === p.id) || p; return Object.assign({}, p, { x: lerp(o.x, p.x, k), y: lerp(o.y, p.y, k), z: lerp(o.z, p.z, k), a: lerpAng(o.a, p.a, k), p: lerp(o.p, p.p, k), b: lerpAng(o.b, p.b, k), v: lerp(o.v, p.v, k) }); }); },
  basis(a, p, b = 0) { const F = [Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p)], r = [-Math.sin(a), 0, Math.cos(a)], u = V3.cross(r, F), c = Math.cos(b), s = Math.sin(b); return [F, V3.add(V3.mul(u, c), V3.mul(r, s)), V3.sub(V3.mul(r, c), V3.mul(u, s))]; },
  draw(G, tm) {
    const W = G.W, R = G.R, N = [1, 1, 1, 0]; for (const p of G.air || []) {
      const [F, U, Z] = this.basis(p.a, p.p, p.b), ge = AIR[p.k].s === GE, at = (x, y, z) => V3.add([p.x, p.z, p.y], V3.add(V3.mul(F, x), V3.add(V3.mul(U, y), V3.mul(Z, z)))), g = tm * 47 + p.id, c = Math.cos(g), s = Math.sin(g), U2 = V3.add(V3.mul(U, c), V3.mul(Z, s)), Z2 = V3.sub(V3.mul(Z, c), V3.mul(U, s));
      const e = Ext.get(p.k, R), l = Math.hypot(p.x - R.eye[0], p.z - R.eye[1], p.y - R.eye[2]) * R.zk > 150 ? 1 : 0;
      if (e) { // 모델링 팀의 모델. 매단 폭탄과 로켓탄은 남은 만큼만
        const t = e.tint || N; R.put(e.lod[l].b, p.x, p.z, p.y, F, U, Z, 1, t); e.disc ? R.put(e.disc, ...at(...e.prop), F, U2, Z2, 1, e.discT || t) : R.put(e.lod[l].p, ...at(...e.prop), F, U2, Z2, 1, t);
        for (const k in e.hp || {}) { const n = k === 'rs82' ? p.rk || 0 : k === 'sc50' ? p.ld - 1 : p.ld, q = Ext.get(k, R); if (q) for (const h of e.hp[k].slice(0, Math.max(0, n))) R.put(q.lod[l].b, ...at(...h), F, U, Z, 1, q.tint || N); } continue;
      }
      R.put(W.lazy('AIR' + p.k, () => tmpPlane(p.k)), p.x, p.z, p.y, F, U, Z, 1, N); R.put(W.lazy('APROP', tmpProp), ...at(ge ? 4.4 : 4.6, ge ? .05 : 0, 0), F, U2, Z2, 1, N);
      if (ge) for (let i = 0; i < p.ld; i++) R.put(W.lazy('AB' + (i ? 'sc50' : 'sc250'), () => tmpBomb(i ? 'sc50' : 'sc250')), ...(i ? at(.1, -.75, (i & 1 ? 1 : -1) * (3.1 + (i > 2 ? .7 : 0))) : at(.3, -1.05, 0)), F, U, Z, 1, N);
    }
    this.bm = this.bm.filter(q => tm < q.t + q.d && tm > q.t - 1); for (const q of this.bm) { const s = tm - q.t; if (s < 0) continue; const k = s / q.d, y = q.z0 - q.vz * s - .5 * AG * s * s, vh = Math.hypot(q.x1 - q.x0, q.y1 - q.y0) / q.d, [F, U, Z] = this.basis(Math.atan2(q.y1 - q.y0, q.x1 - q.x0), -Math.atan2(q.vz + AG * s, vh)), e = Ext.get(q.b, R); R.put(e ? e.lod[0].b : W.lazy('AB' + q.b, () => tmpBomb(q.b)), lerp(q.x0, q.x1, k), y, lerp(q.y0, q.y1, k), F, U, Z, 1, e && e.tint || N); }
  },
  // 시뮬레이션 사건의 효과
  fx(G, e) {
    const fx = G.fx, R = G.R, A = G.A, t = e.t, rnd = k => (Math.random() - .5) * k;
    if (e.k === 'bomb') { this.bm.push(e); if (e.b !== 'sc50' && (e.b === 'sc250' || e.p % 2 === 0)) A.air ? A.air('bombfall', e.x1, e.z1, e.y1, e.d - 3.1) : A.whistle(e.x1, e.z1 + 40, e.y1, Math.max(1, e.d)); }
    else if (e.k === 'rkt') { const a = [e.x0, e.z0 - .8, e.y0], b = [e.x1, e.z1, e.y1]; fx.tr.push({ t, d: e.d, a, b, c: [1.7, 1, .45], l: 5, w: 2.2, smk: 1 }); for (let i = 0; i < 7; i++) fx.add(t + i * .03, 1.6, V3.add(a, V3.mul(V3.sub(b, a), i * .012)), [rnd(1), .3, rnd(1)], 0, .25, 1.3, [.8, .79, .77], .4, { dr: 2 }); A.air ? A.air('rs82', ...a) : A.gun(60, ...a, null, RS82.v, 1); }
    else if (e.k === 'strafe') {
      const near = Math.hypot(e.x - R.eye[0], e.y - R.eye[2]), soil = R.env.snow ? [.8, .82, .85] : R.env.wet > .5 ? [.3, .24, .18] : [.48, .39, .28];
      for (let i = 0; i < e.L.length; i += 2) { const s = i & 2 ? 1 : -1, x = e.L[i], y = e.L[i + 1], d0 = dist2d(e.x, e.y, x, y) || 1, nx = -(y - e.y) / d0, ny = (x - e.x) / d0, a = [e.x + nx * s * 2.9, e.z - .4, e.y + ny * s * 2.9], b = [x, this.hf(R, x, y), y], d = Math.hypot(d0, e.z - b[1]) / 820, dl = i * .012; if (i < 4 || i === 8) fx.tr.push({ t: t + dl, d, a, b, c: i < 4 ? [1.6, .8, .4] : [.7, 1.45, .6], l: i < 4 ? 14 : 9, w: i < 4 ? 1.6 : .9 }); if (i !== 2 && Math.hypot(x - R.eye[0], y - R.eye[2]) < 700) fx.strike(t + dl + d, [x, b[1], y, 1], (x - e.x) / d0, (y - e.y) / d0, soil, 250, 0); if (i < 4 && near < 900) fx.add(t + dl, .06, a, [0, 0, 0], 0, .3, .7, [1.7, 1.1, .5], .9, { glow: 1 }); }
      A.air ? A.air('vya23', e.x, e.z, e.y) : A.gun(20, e.x, e.z, e.y, null, 905);
    }
  },
  hf(R, x, y) { return R.hf(x, y); },
  // 구역과 진입 화살표. 고르는 중에는 마우스를 따라온다
  overlay(G, c, P, ring, seg) {
    const sim = G.sim, arrow = (x, y, r, a) => { const d = [Math.cos(a), Math.sin(a)], x0 = x - d[0] * (r + 150), y0 = y - d[1] * (r + 150), x1 = x - d[0] * r * .2, y1 = y - d[1] * r * .2; seg(x0, y0, x1, y1); for (const s of [-1, 1]) seg(x1, y1, x1 - d[0] * 22 + d[1] * s * 13, y1 - d[1] * 22 - d[0] * s * 13); };
    const say = (t, p) => { if (!p) return; p[1] -= 34; c.font = AFONT; c.lineWidth = 3; c.strokeStyle = 'rgba(15,15,12,.8)'; c.strokeText(t, p[0], p[1]); c.fillStyle = '#ffb35c'; c.fillText(t, p[0], p[1]); };
    c.save(); c.strokeStyle = '#ff9a3c'; c.lineWidth = 2.2; const live = G.phase !== 'play' && G.phase !== 'calc';
    if (live) for (const m of sim.sky) if (m.s === G.side && !m.dn) { c.strokeStyle = '#ff9a3c'; c.lineWidth = 2.2; c.setLineDash([9, 5]); ring(m.x, m.y, m.r); c.stroke(); c.setLineDash([]); arrow(m.x, m.y, m.r, m.a); say(`${AIR[m.k].n} · ${this.eta(sim, m)}`, P(m.x, m.y, 2)); }
    if (G.mode === 'air' && live) { const g = G.R.pick(G.mouse[0], G.mouse[1]), q = this.q.c; if (g) { c.strokeStyle = '#ffd968'; c.lineWidth = 2.4; const o = q || g; ring(o[0], o[1], this.q.r); c.stroke(); if (q && dist2d(q[0], q[1], g[0], g[1]) > 4) arrow(q[0], q[1], this.q.r, Math.atan2(q[1] - g[1], q[0] - g[0])); } }
    // 하늘의 비행기: 작은 점으로 보일 때도 어디 있는지 알 수 있게
    for (const p of G.air || []) { const q = G.R.project(p.x, p.z, p.y); if (!q || q[0] < 0 || q[1] < 0 || q[0] > G.R.cw || q[1] > G.R.ch) continue; const own = p.s === G.side, y = q[1] - clamp(9000 / q[2], 12, 60); c.fillStyle = p.s === GE ? '#8fb6d0' : '#ff7a5c'; c.strokeStyle = 'rgba(15,15,12,.85)'; c.lineWidth = 2; c.beginPath(); if (own) { c.moveTo(q[0], y + 7); c.lineTo(q[0] - 6, y - 3); c.lineTo(q[0] + 6, y - 3); } else { c.moveTo(q[0], y + 7); c.lineTo(q[0] - 6, y); c.lineTo(q[0], y - 7); c.lineTo(q[0] + 6, y); } c.closePath(); c.stroke(); c.fill(); if (q[2] * G.R.zk < 1600) { c.font = AFONT; c.strokeStyle = 'rgba(15,15,12,.8)'; c.lineWidth = 3; c.strokeText(AIR[p.k].n, q[0], y - 15); c.fillText(AIR[p.k].n, q[0], y - 15); } }
    c.restore();
  },
  mini(G, c, X, Y) { for (const m of G.sim.sky) if (m.s === G.side && !m.dn) { c.strokeStyle = '#ff9a3c'; c.lineWidth = 1.5; c.beginPath(); c.arc(X(m.x), Y(m.y), X(m.r), 0, TAU); c.moveTo(X(m.x - Math.cos(m.a) * (m.r + 150)), Y(m.y - Math.sin(m.a) * (m.r + 150))); c.lineTo(X(m.x), Y(m.y)); c.stroke(); } for (const p of G.air || []) { c.save(); c.translate(X(p.x), Y(p.y)); c.rotate(p.a); c.fillStyle = p.s === GE ? '#9fd0ee' : '#ff8a70'; c.strokeStyle = '#111'; c.lineWidth = 1; c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -4); c.lineTo(-2, 0); c.lineTo(-4, 4); c.closePath(); c.fill(); c.stroke(); c.restore(); } },
  // ---- 요청
  eta(sim, m) { if (m.st) return m.dn ? TR('돌아가는 중') : m.pl.some(p => p.ph === 'dive' || p.ph === 'pull') ? TR('공격 중') : TR('접근 중'); const s = m.t1 - sim.t; if (s < 45) return TR('곧 도착'); return TR`약 ${Math.max(1, Math.round((m.est * 60 - (sim.t - m.t0)) / 60))}분 뒤`; },
  panel() {
    const G = Game, sim = G.sim, el = $('#art'); if (!el) return; let d = $('#airp'); const W = sim.wing.map((w, i) => [w, i]).filter(q => q[0].s === G.side), o = G.spotter(); if (!o || !W.length) { if (d) d.remove(); return; } if (d && d.contains(document.activeElement)) return;
    if (!d || d.parentNode !== el) { d = document.createElement('div'); d.id = 'airp'; d.className = 'art'; el.append(d); } const no = sim.airOut();
    d.innerHTML = `<h3 class="dim" style="font-size:12px;font-weight:500">${TR('항공 지원')}</h3>` + W.map(([w, i]) => { const m = sim.sky.find(q => q.w === i); return `<button data-w="${i}" class="${G.mode === 'air' && this.q.w === i ? 'on' : ''}" ${!m && (no || w.left <= 0) ? 'disabled' : ''}>${AIR[w.k].n} ×${AIR[w.k].num}<kbd>${m ? this.eta(sim, m) + (m.dn ? '' : ' ✕') : no ? TR('날씨로 불가') : TR`출격 ${w.left}회`}</kbd></button>`; }).join('') + `<p><select id="a-w">${[[40, TR('좁게 40m')], [80, TR('보통 80m')], [130, TR('넓게 130m')]].map(q => `<option value="${q[0]}" ${q[0] === this.q.r ? 'selected' : ''}>${q[1]}</option>`).join('')}</select></p>`;
    d.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const i = +b.dataset.w; b.blur(); if (!G.canOrder()) return; if (sim.wing[i].busy) { const r = sim.cancelAir(i); if (r) G.toast(r === 1 ? TR('항공지원 요청을 취소했습니다') : TR('편대를 돌려보냅니다')); UI.arty(); return; } this.q.w = i; this.q.c = null; HINT.air = TR('공격할 구역의 중심을 클릭'); G.mode = 'air'; UI.cmds(); UI.hint(); }); $('#a-w').onchange = e => { this.q.r = +e.target.value; e.target.blur(); };
  },
  // 첫 클릭은 구역, 두 번째 클릭은 비행기가 들어올 쪽. 끝났으면 1
  click(G, g) {
    if (!this.q.c) { this.q.c = [g[0], g[1]]; HINT.air = TR('비행기가 들어올 쪽을 클릭. 우클릭으로 취소'); return 0; }
    const [x, y] = this.q.c, o = G.spotter(), m = o && G.sim.callAir(this.q.w, o.id, x, y, this.q.r, Math.atan2(y - g[1], x - g[0])); this.q.c = null; HINT.air = TR('공격할 구역의 중심을 클릭'); if (m) G.toast(G.sim.rg >= 0 ? TR`${AIR[m.k].n} 편대를 불렀습니다. 곧 도착합니다` : TR`${AIR[m.k].n} 편대를 불렀습니다. 약 ${m.est}분 뒤에 도착합니다`, 6); return 1;
  },
  // ---- 임시 소리. 엔진은 고른 반복음, 사이렌은 속도에 따라 높아진다. 다가오면 높고 멀어지면 낮다
  engine(A, ge) { return A.mk('aeng' + ge, 2, (d, s) => { const L = d.length, f0 = ge ? 38 : 34; let a = 0, n = 0; for (let i = 0; i < L; i++) { const t = i / s, w = TAU * t; n = Math.random() * 2 - 1; a += .16 * (n - a); let v = 0; for (let h = 1; h < 15; h++) v += Math.sin(w * f0 * h + h * h * 1.3) * (h % 3 === 0 ? 1 : .45) / Math.pow(h, ge ? .85 : .7); d[i] = Math.tanh((v * (.8 + .2 * Math.sin(w * (ge ? 7 : 9.5))) + a * (ge ? 1.3 : 2)) * .55) * .7; } A.seam(d, s * .05); }); },
  siren(A) { return A.mk('asir', 2, (d, s) => { for (let i = 0; i < d.length; i++) { const w = TAU * i / s; d[i] = Math.tanh(1.6 * (Math.sin(w * 440 + .6 * Math.sin(w * 5)) + .5 * Math.sin(w * 660 + .4 * Math.sin(w * 7)) + .4 * Math.sin(w * 880) + .16 * Math.sin(w * 1320))) * .5 * (.88 + .12 * Math.sin(w * 11)); } }); },
  sound(G, run) {
    const A = G.A, c = A.c; if (!c || c.state !== 'running') return; const t = c.currentTime, e = A.eye, L = run ? G.air || [] : [], use = new Set();
    for (const p of L) {
      const d = Math.hypot(p.x - e[0], p.z - e[1], p.y - e[2]); if (d > 4200) continue; const ge = p.s === GE ? 1 : 0; let v = this.V[p.id]; if (!v && Object.keys(this.V).length >= 6) continue; use.add('' + p.id);
      if (!v) { v = this.V[p.id] = { G: c.createGain(), S: c.createGain(), F: c.createBiquadFilter(), P: c.createStereoPanner(), D: d, t }; v.G.gain.value = v.S.gain.value = 0; v.F.type = 'lowpass'; v.F.Q.value = .3; v.F.frequency.value = 400; const ring = (k, G, f) => A.ring3 && A.ring3(k, G) || f(); v.e = ring(ge ? 'air_jumo' : 'air_am38', v.G, () => A.src(this.engine(A, ge), v.G, Math.random())); if (ge) v.s = ring('air_siren', v.S, () => A.src(this.siren(A), v.S, 0)); v.G.connect(v.F); v.S.connect(v.F); v.F.connect(v.P); v.P.connect(A.m); }
      const F = [Math.cos(p.a) * Math.cos(p.p), Math.sin(p.p), Math.sin(p.a) * Math.cos(p.p)], vr = ((p.x - e[0]) * F[0] + (p.z - e[1]) * F[1] + (p.y - e[2]) * F[2]) / Math.max(d, 1) * p.v, dop = clamp(343 / (343 + vr), .7, 1.6), g = 1.5 / (1 + d / 170), si = v.s && (p.ph === 'dive' || p.ph === 'pull') ? smooth(85, 145, p.v) : 0;
      v.G.gain.setTargetAtTime(g * (ge ? .55 : .7), t, .12); v.S.gain.setTargetAtTime(si * .75 / (1 + d / 420), t, .15); v.F.frequency.setTargetAtTime(clamp(9000 / (1 + d / 260), 350, 9000), t, .1); v.P.pan.setTargetAtTime(clamp(((p.x - e[0]) * A.R[0] + (p.y - e[2]) * A.R[2]) / (d + 12), -1, 1) * .8, t, .1);
      v.e.playbackRate.setTargetAtTime(dop * (.86 + p.v / 600), t, .1); if (v.s) v.s.playbackRate.setTargetAtTime(Math.min(dop * p.v / 160, 1.8), t, .12); // 최고 약 700Hz. 더 높이면 귀에 거슬린다
      { const ap = -vr / Math.max(p.v, 1), miss = d * Math.sqrt(Math.max(0, 1 - ap * ap)), tc = d * ap / p.v; if (vr > 0) v.pa = 0; else if (A.air && !v.pa && tc < 1 && miss < 200) { v.pa = 1; const q = p.v * tc; A.air('air_pass', p.x + F[0] * q, p.z + F[1] * q, p.y + F[2] * q); } } // 곁을 스쳐 지나갈 때
    }
    for (const k in this.V) if (!use.has(k)) { const v = this.V[k]; delete this.V[k]; v.G.gain.setTargetAtTime(0, t, .15); v.S.gain.setTargetAtTime(0, t, .15); setTimeout(() => { v.e.stop(); if (v.s) v.s.stop(); v.P.disconnect(); }, 900); }
  },
};
{ const g = FX.prototype.clear; FX.prototype.clear = function () { g.call(this); Air.bm = []; }; }
