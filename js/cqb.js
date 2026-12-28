'use strict';
// 시가지 근접전: 건물 돌입, 층별 소탕, 백병전, 공병의 벽 폭파
// 돌입 단계(u.as.ph): 1 문 옆에 붙기, 2 수류탄이나 폭약, 3 조별 진입, 4 층마다 소탕
// 방 안에서 방아쇠를 한 번 당길 때 맞힐 확률. 연발총이 유리하고, 볼트를 당기는 소총은 다음 발이 늦다
const CQP = { ppsh: .66, ppd: .64, mp40: .62, stg: .68, pistol: .42, p38: .42, tt33: .42, svt: .55, mg34: .5, mg42: .52, dp28: .5, k98: .52, k98s: .45, mosin: .5, pu: .43 };
const CQSMG = { ppsh: 1, ppd: 1, mp40: 1, stg: 1, pistol: 1, p38: 1, tt33: 1 };
Object.assign(Sim.prototype, {
  canStorm(u) { const d = this.D(u); return u.cls === 'inf' && !d.heavy && !d.mort && this.alive(u); },
  // 그 건물 안에 살아 있는 적 병사 [부대, 번호, 층]. f 를 주면 그 층만
  foes(b, s, f) {
    const L = []; for (const e of this.units) if (e.s !== s && e.men.length && e.st < ST.SURR && Math.abs(e.x - b.x) < 60 && Math.abs(e.y - b.y) < 60) e.men.forEach((m, i) => { if (m.ok && this.map.inB(m.x, m.y) === b) { const k = Math.round((m.z || 0) / 3); if (f === undefined || k === f) L.push([e, i, k]); } });
    return L;
  },
  // 들어갈 곳 고르기. 공병은 폭약이 있으면 벽돌벽을 뚫는다: 창 없는 벽이 먼저다
  entry(u, b, px, py) {
    const M = this.map, G = M.gates(b); let g = -1, bs = 1e9, br = null;
    G.forEach((q, i) => { const v = dist2d(px, py, q.o[0], q.o[1]) + (q.br ? -4 : q.w * 7); if (v < bs) { bs = v; g = i; } });
    if (u.sat > 0 && b.kind === 'brick' && !(b.br && b.br.length > 2)) {
      let bv = 1e9; for (let s = 0; s < 4; s++) { const len = (s & 1 ? b.w : b.h) * CELL / 2 - .7, n = Math.max(2, Math.round(len * 2 / 2.7)); for (let i = 1; i < n; i++) { const p = -len + len * 2 / n * i, q = M.brGate(b, s, p); if (M.bldAt(q.o[0], q.o[1]) || !M.mv(M.ci(q.o[0], q.o[1]), 'inf')) continue; const v = dist2d(px, py, q.o[0], q.o[1]) - (s === b.blind ? 9 : 0); if (v < bv) { bv = v; br = [s, p]; } } }
      if (bv > bs + 25) br = null;
    }
    return br ? { g: -1, br } : { g, br: null };
  },
  orderStorm(u, x, y, o = {}) {
    const M = this.map, b = M.bldAt(x, y); if (!b || !this.canStorm(u)) return this.order(u, u.cls === 'gun' ? 'move' : u.cls === 'veh' ? 'hunt' : 'quick', x, y, o);
    const [px, py] = this.lastPt(u), A = M.inB(px, py), E = A === b ? { g: -1, br: null } : this.entry(u, b, px, py); if (A !== b && E.g < 0 && !E.br) return false;
    const q = E.br ? M.brGate(b, ...E.br) : M.gates(b)[E.g], hop = A && A !== b && dist2d(px, py, q.o[0], q.o[1]) < 34; let path = [];
    if (A !== b && !hop) { path = M.path(px, py, q.o[0], q.o[1], 'inf', o.risk); if (!path) return false; path.push([q.o[0], q.o[1]]); }
    if (!u.orders.length && u.spd < .1) u.delay = this.started ? (u.c2 ? 1.5 : 5) + (4 - u.xp) * (u.c2 ? .8 : 1.8) + this.rng.range(0, 2) : 0;
    u.orders.push({ k: 'storm', x: b.x, y: b.y, path, i: 0, f: o.f, wait: 0, tid: -1, b: b.id, g: E.g, br: E.br }); u.face = null; u.hide = 0; return true;
  },
  stormEnd(u) { if (!u.as) return; delete u.as; const b = this.map.bldAt(u.x, u.y); u.gs = 0; u.wb = -1; if (b) { const n = [0, 0, 0, 0, 0, 0]; for (const m of u.men) if (m.ok) n[Math.round((m.z || 0) / 3)]++; u.f = clamp(n.indexOf(Math.max(...n)), 0, b.fl - 1); } else u.f = 0; for (const m of u.men) { delete m.gb; delete m.gf; } },
  // 방 안의 자리: 네 귀퉁이부터 나눠 맡는다
  roomPos(b, k, sd) { const X = b.w * CELL / 2 - 1.9, Y = b.h * CELL / 2 - 1.9, q = [[-1, -1], [1, 1], [1, -1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0], [.4, .4], [-.4, -.4]][k % 10], j = hash2(sd, k, 9) - .5, w = hash2(sd, k, 10) - .5; return [b.x + clamp(q[0] * X * .85 + j * 1.4, -X, X), b.y + clamp(q[1] * Y * .85 + w * 1.4, -Y, Y)]; },
  // 건물 안으로 수류탄을 던진다. n: 몇 발
  nade(u, b, f, x0, y0, x1, y1, n) {
    const L = u.men.filter(m => m.ok && !(m.wu > this.t) && !(m.nT > this.t - 1)).sort((p, q) => dist2d(p.x, p.y, x0, y0) - dist2d(q.x, q.y, x0, y0));
    for (let i = 0; i < n && i < L.length && u.gren > 0; i++) { const m = L[i], a = this.rng.range(0, TAU), r = this.rng.range(.2, 1.3), X = b.w * CELL / 2 - 1.2, Y = b.h * CELL / 2 - 1.2; u.gren--; m.nT = this.t; m.cd = Math.max(m.cd, 2); m.qT = Math.max(m.qT || 0, this.t + 1.4); m.aa = Math.atan2(y1 - m.y, x1 - m.x); m.aT = this.t; this.ev('thr', { u: u.id, i: u.men.indexOf(m), x: m.x, y: m.y }); this.proj.push({ kind: 'arc', gren: 1, inb: b.id, iz: +(b.z + f * 3 + .4).toFixed(2), x0: m.x, y0: m.y, x1: clamp(x1 + Math.cos(a) * r, b.x - X, b.x + X), y1: clamp(y1 + Math.sin(a) * r, b.y - Y, b.y + Y), t0: this.t + .87 + i * .3, t1: this.t + 3 + i * .3, he: .13, cal: 30, src: u.id }); }
  },
  // 계단 밑에서 위아래 층으로: 계단 둘레와 방 안쪽에 나눠 던진다
  upNade(u, b, f, F, k) { const S = this.map.stair(b), n = F.filter(q => q[2] === f).length > 2 ? 3 : 1; for (let i = 0; i < n; i++) { const w = (i - 1) * .9 * (n > 1), g = Math.atan2(b.y - S[1], b.x - S[0]) + w, R = (k ? 5.5 : 3.2) + (i === 1 ? 1.5 : 0); this.nade(u, b, f, S[0], S[1], S[0] + Math.cos(g) * R, S[1] + Math.sin(g) * R, 1); } },
  blastIn(b, x, y, he, cal, src, fk, iz) { this._shut = b; this.blast(x, y, he, cal, src, -1, 0, fk, iz); this._shut = null; },
  storm(u, o) {
    const t = this.t, M = this.map, b = M.bld[o.b]; u.spd = 0; if (!b || b.dead) { this.stormEnd(u); u.orders.shift(); return; }
    let a = u.as; const In = M.inB(u.x, u.y);
    if (!a) { a = u.as = { b: b.id, ph: In === b ? 4 : 1, t0: t, pt: t, g: o.g, br: o.br, hop: In && In !== b ? 1 : 0, f: In === b ? u.f || 0 : 0, fl: 0, n: 0 }; u.gs = 0; u.wb = In && In !== b ? u.wb : -1; for (const m of u.men) { if (!a.hop) m.wi = -1; m.gb = In ? In.id : -1; m.gf = Math.round((m.z || 0) / 3); } if (a.ph === 1) this.txt(u, TR('돌입 준비'), 0); }
    if (a.ph < 3 && u.st === ST.PIN) { a.pt += DT; return; }
    const L = u.men.filter(m => m.ok), n = L.length, [nt] = this.teams(u), tm = k => Math.min(nt - 1, Math.floor(k * nt / Math.max(1, n))), G = a.br ? M.brGate(b, ...a.br) : M.gates(b)[a.g];
    if (a.ph < 4 && !G) { this.stormEnd(u); u.orders.shift(); return; }
    if (a.ph < 3) { // 문 양쪽 벽에 붙는다. 이웃 건물에서 건너올 때는 한 조가 뛰는 동안 나머지가 창에서 엄호한다
      const c = Math.cos(G.a), s = Math.sin(G.a), H = (Math.abs(c) > .5 ? b.h : b.w) * CELL / 2 - .7, p0 = Math.abs(c) > .5 ? G.y - b.y : G.x - b.x, sg = Math.abs(c) > .5 ? Math.sign(c) : -Math.sign(s), base = a.br && a.ph < 3 ? 4.2 : 1.15; let near = 0, out = 0; const cnt = [0, 0];
      L.forEach((m, k) => {
        if (a.hop && t < a.t0 + tm(k) * 4.5) { return; } out++; m.wi = -1; m.gb = -1; m.gf = 0; m.cv = .4;
        let sd = k & 1, row = cnt[sd]++, al = base + row * .85, w = .9; const room = q => H - (q ? 1 : -1) * p0 * sg; // 벽이 모자라면 둘째 줄로 선다
        if (al > room(sd) + .6) { al = base + (row % 3) * .85; w = 1.75; }
        const v = sd ? 1 : -1; let x = G.x + c * w - s * al * v, y = G.y + s * w + c * al * v; if (M.bldAt(x, y) || !M.mv(M.ci(x, y), 'inf')) { x = G.o[0] + c * (.6 + row * .8); y = G.o[1] + s * (.6 + row * .8); } m.gx = x; m.gy = y; if (dist2d(m.x, m.y, x, y) < 1.4) { near++; if (m.v < .3) { m.aa = Math.atan2(G.y - m.y, G.x - m.x); m.aT = t; } }
      });
      if (a.hop && out === n) { a.hop = 0; a.pt = t; } if (!a.hop && (u.x !== G.o[0] || u.y !== G.o[1])) { u.x = G.o[0]; u.y = G.o[1]; u.f = 0; }
      if (a.ph === 1) { if (!a.hop && (near >= n * .7 && t - a.pt > 1.2 || t - a.pt > 14)) { a.ph = 2; a.pt = t; const F = this.foes(b, u.s), D = F.filter(q => q[2] === 0).length; if (a.br) { a.wait = 5; this.txt(u, TR('폭약 설치'), 1); } else if (F.length && u.gren > 0) { this.nade(u, b, 0, G.o[0], G.o[1], G.x - c * 3, G.y - s * 3, D > 2 ? 3 : 1); a.wait = 3.5; } else a.wait = .4; } }
      else if (t - a.pt > a.wait) {
        if (a.br) { // 벽 폭파
          u.sat--; const k = (b.br || (b.br = [])).push([...a.br, +t.toFixed(1)]); b.gt = null; a.g = M.gates(b).findIndex(q => q.br === k); a.br = null; for (const e of this.units) if (e.s !== u.s && this.alive(e) && e.men.some(m => m.ok && M.inB(m.x, m.y) === b)) { this.addSupp(e, 38); for (const m of e.men) if (m.ok) m.qT = t + this.rng.range(1.5, 4); }
          this.blastIn(b, G.i[0], G.i[1], 1.2, 40, u.id, .45, b.z + 1); this.txt(u, TR('벽 폭파!'), 3); if (b.dead || a.g < 0) { this.stormEnd(u); u.orders.shift(); return; }
        }
        a.ph = 3; a.pt = t; if (!this.alive(u)) return; this.txt(u, TR('돌입!'), 1);
      } return;
    }
    if (a.ph === 3) { // 한 조씩 뛰어든다
      let inn = 0; L.forEach((m, k) => { if (t < a.pt + tm(k) * 2 + (k % Math.ceil(n / nt)) * .35) return; if (m.gb !== b.id) { [m.gx, m.gy] = this.roomPos(b, k, u.id); m.gb = b.id; m.gf = 0; m.cv = .5; } if (M.inB(m.x, m.y) === b) inn++; });
      if (inn && In !== b) { u.x = b.x; u.y = b.y; u.f = 0; u.wb = -1; } if (inn >= n * .7 || inn && t - a.pt > 11) { a.ph = 4; a.pt = t; a.f = 0; a.n = 0; } else if (t - a.pt > 22) { this.stormEnd(u); u.orders.shift(); } return;
    }
    // 층마다 소탕. 한 층에서 너무 많이 잃으면 거기서 멈추고 차지한 층을 지킨다
    if (a.n0 === undefined) a.n0 = n;
    if (In !== b) { u.x = b.x; u.y = b.y; } const F = this.foes(b, u.s), Fh = F.filter(q => q[2] === a.f), on = L.filter(m => M.inB(m.x, m.y) === b && Math.abs((m.z || 0) - a.f * 3) < .5).length; if (on > n / 2) u.f = a.f;
    L.forEach((m, k) => { if (a.next !== undefined || t < a.pt + (a.n ? tm(k) * 2.4 : 0)) return; const h = Math.floor((t - a.pt) / 5); if (m.gs !== a.f * 100 + h || m.gb !== b.id) { m.gs = a.f * 100 + h; m.gb = b.id; m.gf = a.f; m.wi = -1; m.cv = .5; [m.gx, m.gy] = this.roomPos(b, k + h * 3, u.id + a.f); const q = Fh[(k * 7 + h) % Math.max(1, Fh.length)]; if (q) { const e = q[0].men[q[1]]; if (dist2d(m.x, m.y, e.x, e.y) > 5) { m.gx = e.x; m.gy = e.y; } } } });
    if (a.n0 - n >= Math.max(3, a.n0 * .35) && Fh.length && n < Fh.length * 1.2) { const lo = L.filter(m => (m.z || 0) < a.f * 3 - 1.5).length; this.stormEnd(u); u.orders.shift(); if (lo) u.f = Math.max(0, a.f - 1); this.txt(u, TR('소탕 중단'), 1); return; }
    if (a.next !== undefined) { const S = M.stair(b), g = Math.atan2(b.y - S[1], b.x - S[0]); L.forEach((m, k) => { const w = g + (k & 1 ? 1 : -1) * (1.15 - (k >> 1) * .24), R = 2.9 + (k >> 1) * 1.15, X = b.w * CELL / 2 - .9, Y = b.h * CELL / 2 - .9; m.gx = clamp(S[0] + Math.cos(w) * R, b.x - X, b.x + X); m.gy = clamp(S[1] + Math.sin(w) * R, b.y - Y, b.y + Y); m.gf = a.f; m.gb = b.id; }); if (t < a.tn) return; // 계단 양옆으로 벌려 선다. 굴러 내려오는 수류탄에 한꺼번에 당하지 않게
      if (!a.re && u.gren > 1 && F.filter(q => q[2] === a.next).length > 1) { a.re = 1; this.upNade(u, b, a.next, F, 1); a.tn = t + 2.4; return; } delete a.re;
      a.f = a.next; delete a.next; a.pt = t; a.n++; a.ct = 0; a.n0 = n; return; }
    a.ct = !Fh.length && on >= Math.min(3, Math.ceil(n * .4)) ? (a.ct || 0) + DT : 0; if (a.ct < 1.8 && t - a.pt < 50) return; if (a.ct >= 1.8) { a.fl |= 1 << a.f; if (b.fl > 1) this.txt(u, TR`${a.f + 1}층 확보`, 0); } else a.fl |= 1 << a.f;
    let nx = -1, bd = 99; for (let f = 0; f < b.fl; f++) { const has = F.some(q => q[2] === f); if (a.fl >> f & 1 && !(has && a.n < b.fl * 2 && a.ct >= 1.8)) continue; const v = Math.abs(f - a.f) * 2 - (has ? 1 : 0) + (f < a.f ? .5 : 0); if (v < bd) { bd = v; nx = f; } }
    if (nx < 0 || nx === a.f) { this.stormEnd(u); u.orders.shift(); u.f = clamp(o.f ?? this.pickF(u, b), 0, b.fl - 1); this.txt(u, F.length ? TR('소탕 중단') : TR('건물 확보'), F.length ? 1 : 0); return; }
    a.next = nx; a.tn = t + 1.5; if (F.some(q => q[2] === nx) && u.gren > 0) { this.upNade(u, b, nx, F, 0); a.tn = t + 2.4; }
  },
  // 코앞의 적. 먼저 본 쪽, 적을 보고 있던 쪽, 덜 눌린 쪽이 먼저 쏜다
  cqb(u) {
    const t = this.t, M = this.map, r = this.rng; if ((this.tick + u.id) % 5 === 0 || u.cq === undefined) { u.cq = 0; for (const e of this.units) if (e.s !== u.s && e.men.length && e.st < ST.SURR && Math.abs(e.x - u.x) < 32 && Math.abs(e.y - u.y) < 32) { u.cq = 1; break; } } if (!u.cq) return;
    // 건물 안은 칸막이벽 때문에 방 하나(6.5m)쯤만 서로 보인다
    const E = []; for (const e of this.units) if (e.s !== u.s && e.men.length && e.st < ST.SURR && Math.abs(e.x - u.x) < 40 && Math.abs(e.y - u.y) < 40) e.men.forEach((q, j) => { if (q.ok && q.du !== 2) E.push([e, j, q, M.inB(q.x, q.y)]); }); const hit = new Set();
    for (let i = 0; i < u.men.length; i++) {
      const m = u.men[i]; if (!m.ok || m.wu > t || m.du === 2) continue; const A = M.inB(m.x, m.y); let b = null, d = A ? 6.5 : 3.2; for (const e of E) { if (e[3] !== A || !e[2].ok) continue; const dx = Math.abs(e[2].x - m.x); if (dx > d || Math.abs((e[2].z || 0) - (m.z || 0)) > 1.3) continue; const q = Math.hypot(dx, e[2].y - m.y); if (q < d) { d = q; b = e; } }
      if (!b) { if (m.qE !== undefined && t - m.qS > 1.5) delete m.qE; continue; }
      const [e, j, q] = b, w = SA[m.w], xp = u.xp, dir = Math.atan2(q.y - m.y, q.x - m.x), an = Math.abs(angDiff(m.h, dir)), key = e.id * 32 + j, z3 = (m.z || 0) / 3, st = Math.abs(z3 - Math.round(z3)) > .01; hit.add(key);
      if (m.qE === undefined) m.qT = Math.max(m.qT || 0, t + Math.max(.15, .4 + .4 * an + ((m.v || 0) > 1 ? .25 : 0) + (u.supp > 80 ? 1.4 : u.supp > 55 ? .9 : u.supp > 28 ? .35 : 0) + (st ? .35 : 0) - xp * .08 + r.range(0, .4))); else if (m.qE !== key) m.qT = Math.max(m.qT, t + .25);
      m.qE = key; m.qS = t; m.aa = dir; m.aT = t; m.qx = q.x; m.qy = q.y; m.qd = +d.toFixed(2); u.qS = t; if (!u.spots[e.id] && t < m.qT) continue; if (t < m.qT || an > .8 || m.tr) continue;
      const nerve = (.72 + .12 * xp) * (1 - Math.min(u.supp, 90) / 145) * (st ? .75 : 1) * (u.st === ST.PIN && !u.as ? .7 : 1), smg = CQSMG[m.w], arm = m.mag > 0 && u.sa > 0;
      if (d < 1.6 && !(smg && arm && d > .8) && !(arm && r.chance(.35))) { // 총검, 개머리판, 야전삽
        m.qT = t + r.range(1.2, 2); m.ft = t; this.ev('mle', { u: u.id, i, x: m.x, y: m.y }); this.addSupp(e, 5); if (r.chance(.5 * nerve * (Math.abs(angDiff(q.h ?? 0, dir + Math.PI)) > 1.2 ? 1.35 : 1))) { this.cqn = (this.cqn || 0) + 1; this.hitAt(q, dir, q.x, q.y, M.hAt(q.x, q.y) + (q.z || 0) + .95, .5); this.shotAt(e, j, u.id); } continue;
      }
      if (!arm || M.wall(m.x, m.y, M.hAt(m.x, m.y) + (m.z || 0) + 1.2, q.x, q.y, M.hAt(q.x, q.y) + (q.z || 0) + 1)) { if (m.mag <= 0) m.mag = w.mag; m.qT = t + .5; continue; }
      const nb = Math.min(this.cadence(w, d)[0], m.mag), p = clamp((CQP[m.w] || .45) * (w.b > 2 ? .8 + .2 * nb / w.b : 1) * (1.08 - d / 24) * nerve * (q.p === POSE.PRONE || q.p === POSE.CRAWL ? .8 : 1), .05, .85), ok = r.chance(p), pts = [], oz = M.hAt(q.x, q.y) + (q.z || 0); u.sa = Math.max(0, u.sa - nb); m.mag -= nb; m.ft = u.shotT = t;
      for (let k = 0; k < nb; k++) { const on = ok && k === nb >> 1, L = on ? d : d + r.range(.6, 2), g = dir + (on ? 0 : r.gauss() * .16); pts.push(+(m.x + Math.cos(g) * L).toFixed(2), +(m.y + Math.sin(g) * L).toFixed(2), +(oz + r.range(.4, 1.6)).toFixed(2), on ? 4 : 2); }
      this.ev('sa', { u: u.id, x: m.x, y: m.y, tx: +q.x.toFixed(2), ty: +q.y.toFixed(2), w: m.w, n: nb, i, p: m.p, b: pts, bw: 0 }); this.addSupp(e, w.rpm ? 5 : 3.5); m.qT = t + clamp(w.cd * .65, .5, 1.9) * r.range(.8, 1.25) + (w.rpm ? nb * 60 / w.rpm : 0); m.cd = Math.max(m.cd, .5);
      if (m.mag <= 0) { m.mag = w.mag; const c = w.rl * (1.2 - xp * .08); m.qT += c; m.rlT = t + c; this.ev('rel', { u: u.id, x: m.x, y: m.y, w: m.w, i, d: .4 }); }
      if (ok) { this.cqn = (this.cqn || 0) + 1; this.hitAt(q, dir, q.x, q.y, M.hAt(q.x, q.y) + (q.z || 0) + (q.p === POSE.PRONE || q.p === POSE.CRAWL ? .2 : .8 + (i * 7 + j * 3) % 9 * .09), w.pow); this.shotAt(e, j, u.id); }
    }
    // 밀린 쪽: 물러나거나, 갇혔으면 손을 든다
    if (hit.size && (this.tick + u.id) % 10 === 0 && u.cls === 'inf' && u.st < ST.BROKEN) {
      const B = M.inB(u.x, u.y), n = this.nOK(u), F = Math.max(hit.size, E.filter(e => e[3] === B && (B || Math.hypot(e[2].x - u.x, e[2].y - u.y) < 9) && Math.abs((e[2].z || 0) - (u.f || 0) * 3) < 1.5).length), lost = n / u.men.length; if (F < n * 1.4 || lost > .6) return; const nk = u.k === 's_nkvd' ? .4 : 1, p = .07 * Math.min(3, F / n) * (1.7 - u.xp * .25) * (1.6 - clamp(u.mor, 0, 100) / 100) * nk; if (!r.chance(p)) return;
      const sh = B && this.foes(B, u.s).some(q => q[2] < (u.f || 0)); if (sh || r.chance(.3)) { u.st = ST.SURR; u.orders = []; this.stormEnd(u); this.txt(u, TR('항복'), 3); } else { u.st = ST.PANIC; u.orders = []; this.stormEnd(u); this.txt(u, TR('건물에서 물러난다'), 2); this.flee(u, 60); }
    }
  },
  // 위층에 몰린 수비병은 계단 아래로 수류탄을 굴린다
  dropNade(u) { if (u.as || u.gren <= 0 || (this.tick + u.id) % 20 || u.cls !== 'inf' || u.st !== ST.OK || u.supp > 50) return; const b = this.map.inB(u.x, u.y); if (!b || !(u.f > 0) || !this.rng.chance(.2)) return; const F = this.foes(b, u.s, u.f - 1); if (!F.length) return; const S = this.map.stair(b), e = F[0][0].men[F[0][1]]; this.nade(u, b, u.f - 1, S[0], S[1], S[0] + (e.x - S[0]) * .5, S[1] + (e.y - S[1]) * .5, 1); },
});
// 뚫린 벽: 문처럼 드나든다. s: 면, p: 벽을 따라간 위치
GameMap.prototype.brGate = function (b, s, p) { const n = (s & 1 ? b.h : b.w) * CELL / 2 - .7, q = s < 2 ? 1 : -1, x = b.x + (s & 1 ? p : q * n), y = b.y + (s & 1 ? q * n : p), c = s & 1 ? 0 : q, e = s & 1 ? q : 0; return { w: 0, a: Math.atan2(e, c), x, y, i: [x - c * 1.1, y - e * 1.1], o: [x + c * 1.35, y + e * 1.35] }; };
