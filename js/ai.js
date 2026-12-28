'use strict';
// 지휘관 AI: 초기 배치와 매 분(실시간은 20초) 명령. 자기 편이 실제로 발견한 적 정보만 사용한다.
const LANE = { far: 170, share: 80, stand: 60, wait: 180, tank: 200, sap: 300, long: 480, near: 150, cost: 10 }; // 장애물이 이만큼 가까우면 길을 낸다(m), 한 길을 함께 쓰는 폭, 나머지가 띠에서 떨어져 기다리는 거리, 이보다 오래 걸리면 기다리지 않고 간다(초), 일을 맡길 전차와 공병까지의 거리, 이보다 오래 걸리면 내지 않는다(초), 길이 이만큼 가까우면 그리로 돈다, 그 옆으로 넘는 값
class Commander {
  constructor(sim, side) { this.sim = sim; this.s = side; this.r = new RNG(sim.cfg.seed * 13 + side * 7 + (sim.cfg.rs || 1)); if (!sim.ai) sim.ai = [{}, {}]; this.mem = sim.ai[side]; }
  mine() { return this.sim.units.filter(u => u.s === this.s && this.sim.alive(u)); }
  // 배치 구역 [x0,x1]
  static zone(sim, s) {
    const W = sim.map.W, t = sim.cfg.type; let a, b; if (sim.cfg.order) { const q = s === sim.cfg.att ? ORD.edge : .62; return s === GE ? [0, q * W] : [W - q * W, W]; } if (sim.cfg.range) return (s === GE) === (s === sim.cfg.att) ? [0, 200] : [W - 200, W];
    if (t !== 'attack') { a = 0; b = .17; } else if (s === sim.cfg.att) { a = 0; b = .16; } else { a = 0; b = sim.cfg.big ? .48 : .6; }
    return s === GE ? [a * W, b * W] : [W - b * W, W - a * W];
  }
  free(x, y, min, kind) { const m = this.sim.map; if (!m.mv(m.ci(x, y), kind)) return false; const b = kind === 'inf' && m.bldAt(x, y); let n = 0; return !this.sim.units.some(u => u.put && dist2d(u.x, u.y, x, y) < min && !(b && b.fl > 1 && m.bldAt(u.x, u.y) === b && ++n < b.fl)); } // 여러 층 건물에는 층마다 한 부대씩
  bestPos(cx, cy, R, score, kind, min = 9, n = 70) {
    const m = this.sim.map; let b = null, bs = -1e9;
    for (let i = 0; i < n; i++) {
      const a = this.r.range(0, TAU), q = Math.sqrt(this.r.next()) * R, x = clamp(cx + Math.cos(a) * q, 6, m.W - 6), y = clamp(cy + Math.sin(a) * q, 6, m.H - 6);
      if (!this.free(x, y, min, kind)) continue; const s = score(x, y); if (s > bs) { bs = s; b = [x, y]; }
    }
    return b;
  }
  view(x, y, h, pts) { const m = this.sim.map; let v = 0; const b = m.bldAt(x, y), z = m.hAt(x, y) + h + (b ? (b.fl - 1) * 3 : 0); for (const p of pts) v += m.los(x, y, z, p[0], p[1], m.hAt(p[0], p[1]) + 1.2) > .1 ? 1 : 0; return v / pts.length; }
  deploy() {
    if (this.sim.cfg.range) return this.rangeUp();
    const sim = this.sim, m = sim.map, [z0, z1] = Commander.zone(sim, this.s), dir = this.s === GE ? 1 : -1;
    const us = sim.units.filter(u => u.s === this.s && u.st !== ST.OFF), groups = sim.groups.filter(g => g.s === this.s && !g.arr && !g.fix);
    const defend = sim.def === this.s; const inZ = x => x >= z0 + 3 && x <= z1 - 3;
    for (const u of us) u.put = 0;
    if (defend) { this.guardUp(groups); return this.sideUp(); } if (sim.cfg.order) return this.lineUp(groups); // 수비는 js/defend.js
    const eyes = sim.objs.map(o => [o.x, o.y]).concat([[m.W / 2, m.H * .25], [m.W / 2, m.H * .5], [m.W / 2, m.H * .75]]);
    const n = groups.length; groups.forEach((g, i) => {
      const cy = m.H * (.14 + .72 * ((i * 2 + 1) % (2 * n)) / (2 * n)) , d0 = sim.D(sim.units[g.u[0]]), cx = this.s === GE ? lerp(z0, z1, d0.cls === 'veh' ? .5 : .7) : lerp(z1, z0, d0.cls === 'veh' ? .5 : .7);
      for (const id of g.u) { const u = sim.units[id]; const p = u.cls === 'gun' && !sim.D(u).mv ? this.bestPos(lerp(z0, z1, .6), m.H / 2, m.H * .42, (x, y) => inZ(x) && m.type(x, y) !== T.FOREST ? this.view(x, y, 1.8, eyes) * 3 + m.conceal(x, y) : -99, 'inf', 14, 160) : this.bestPos(cx, cy, 58, (x, y) => inZ(x) ? m.conceal(x, y) + m.cover(x, y) - dist2d(x, y, cx, cy) * .006 - this.view(x, y, 2, eyes) * 2.5 : -99, sim.mvKind(u), u.cls === 'veh' ? 13 : 14) || this.bestPos(cx, cy, 140, (x) => inZ(x) ? 0 : -99, sim.mvKind(u), 9) || [cx, cy]; sim.place(u, p[0], p[1], dir > 0 ? 0 : Math.PI); u.put = 1; }
    });
  }
  // 공격: 저마다 온 쪽의 가장자리에 늘어선다. 옆에서 온 부대는 옆에 선다. 적의 옆 거점이 있는 칸(전장의 3분의 1)에는 서지 않는다
  lineUp(groups) {
    const sim = this.sim, m = sim.map, E = {}; for (const g of groups) { const [a, e] = sim.side(g), k = a * 2 + e; (E[k] = E[k] || []).push(g); }
    for (const k in E) {
      const a = k >> 1, e = k & 1, L = E[k], N = a ? m.H : m.W, W = a ? m.W : m.H, dep = q => a ? (e ? m.H - q.y : q.y) : (e ? m.W - q.x : q.x), dist = (x, y) => dep({ x, y }), inn = (x, y) => { const q = dist(x, y); return q > 5 && q < N * ORD.edge - 3; };
      const F = [0, 1, 2].filter(j => !sim.groups.some(g => g.fix && g.s !== this.s && (g.pos[1 - a] * 3 / W | 0) === j && dep({ x: g.pos[0], y: g.pos[1] }) < N / 3)), cut = F.length && F.length < 3;
      L.forEach((g, i) => {
        const d0 = sim.D(sim.units[g.u[0]]), s0 = a ? .2 : .1, t = ((i * 5 % L.length) + .5) / L.length, c = cut ? W / 3 * (F[t * F.length | 0] + .15 + .7 * (t * F.length % 1)) : W * (s0 + (1 - 2 * s0) * t), q = N * ORD.edge * (d0.mort || d0.hq === 2 || d0.cls === 'gun' ? .3 : .68), b = e ? N - q : q, cx = a ? c : b, cy = a ? b : c;
        for (const id of g.u) { const u = sim.units[id], kd = sim.mvKind(u), p = this.bestPos(cx, cy, 60, (x, y) => inn(x, y) ? m.conceal(x, y) + m.cover(x, y) - dist2d(x, y, cx, cy) * .008 : -99, kd, u.cls === 'veh' ? 13 : 12) || this.bestPos(cx, cy, 160, (x, y) => inn(x, y) ? 0 : -99, kd, 8) || [cx, cy]; sim.place(u, p[0], p[1], Math.atan2(sim.objs[0].y - p[1], sim.objs[0].x - p[0])); u.put = 1; }
      });
    }
  }
  setup(human) { if (this.sim.cfg.range) return; // 시작 직후 계획 수립
    const sim = this.sim, gs = sim.groups.map((g, i) => i).filter(i => sim.groups[i].s === this.s);
    this.mem.goal = {}; let k = 0;
    const O = sim.objs.map((o, i) => i).sort((a, b) => sim.objs[b].pts - sim.objs[a].pts), seq = [0, 0, 1, 0, 2, 0, 1];
    for (const i of gs) this.mem.goal[i] = O[seq[k++ % seq.length] % O.length];
    // 큰 전장: 저마다 맡은 구역이 있다. 수비는 곁의 목표를 지키고, 공격은 자기 앞의 목표부터 친다. 늦게 오는 부대는 주 목표로 간다
    if (sim.cfg.big) for (const i of gs) { const g = sim.groups[i], us = g.u.map(q => sim.units[q]).filter(u => u.put); if (g.arr || !us.length) { this.mem.goal[i] = O[0]; continue; } const y = us.reduce((a, u) => a + u.y, 0) / us.length, x = us.reduce((a, u) => a + u.x, 0) / us.length, df = sim.def === this.s; let b = 0, bs = 1e9; sim.objs.forEach((o, j) => { const v = (df ? dist2d(x, y, o.x, o.y) : Math.abs(y - o.y) + Math.abs(x - o.x) * .4) - o.pts * 25; if (v < bs) { bs = v; b = j; } }); this.mem.goal[i] = b; }
    if (sim.def !== this.s) { const b = sim.batt.findIndex(q => q.s === this.s); if (b >= 0 && sim.def >= 0) { const o = sim.objs[O[0]]; sim.callArty(b, -1, o.x, o.y, 55, Math.round(sim.batt[b].left * .4), 0); } }
  }
  // 이 부대가 직접 보고 들었거나 전해 받은 적만
  enemies(u) { const K = u.spots; return Object.keys(K).map(id => ({ id: +id, u: this.sim.units[id], x: K[id].x, y: K[id].y, lv: K[id].lv, r: K[id].r || 0, cls: K[id].snd ? ['', 'inf', 'gun', 'veh'][K[id].snd] : this.sim.units[id].cls, age: this.sim.t - K[id].seen })).filter(e => this.sim.alive(e.u) && e.age < 90); }
  think() { for (const _ of this.plan()); }
  // 목표가 멀고 적이 가까이 없으면 전차에 보병을 태워 함께 간다. 소련군은 1942년부터 흔히 그랬고, 독일군은 가끔이다
  lift() {
    const sim = this.sim, S = this.mine(), far = q => { let d = 1e9; for (const o of sim.objs) if (o.own !== this.s) d = Math.min(d, dist2d(q.x, q.y, o.x, o.y)); return d; }, hot = q => this.enemies(q).some(e => dist2d(e.x, e.y, q.x, q.y) < 420);
    if (sim.def === this.s) return; const p = this.s === SU ? sim.cfg.y > 42 ? .9 : .45 : .35;
    for (const c of S) {
      if (c.cls !== 'veh' || c.lt || c.pax.length || c.spd > .5 || c.immob || c.keep || !sim.paxCap(c) || c.supp > 10 || c.vt >= 0) continue; const D = far(c); if (D < 380 || D > 1e8 || hot(c)) continue; if (!c.fe) { c.fe = 1; if (!sim.D(c).pax && !this.r.chance(p)) { c.lt = 1; continue; } }
      const R = D > 600 && c.fe < 2 ? 460 : 105, L = S.filter(u => { const d = sim.D(u); return u.cls === 'inf' && u.st === ST.OK && !d.mort && !d.fo && !u.keep && !u.bd && u.supp < 10 && !(u.orders[0] && u.orders[0].k === 'mount') && sim.canMount(u, c) && !hot(u) && !S.some(q => q !== c && q.fe === 2 && q.ft === u.id && q.rw > sim.t) && dist2d(u.x, u.y, c.x, c.y) < R; }).sort((a, b) => dist2d(a.x, a.y, c.x, c.y) - sim.nOK(a) * 14 - dist2d(b.x, b.y, c.x, c.y) + sim.nOK(b) * 14);
      const u = L[0]; if (!u) { c.lt = 1; continue; }
      if (dist2d(u.x, u.y, c.x, c.y) > 105) { const a = Math.atan2(c.y - u.y, c.x - u.x); sim.clear(c); c.fe = 2; c.ft = u.id; if (sim.order(c, 'quick', u.x + Math.cos(a) * 14, u.y + Math.sin(a) * 14)) { c.rw = sim.t + 110; sim.clear(u); u.rw = sim.t + 110; } else c.lt = 1; continue; } // 멀리 있으면 태우러 간다
      c.lt = 1; u.rw = 0; sim.clear(u); if (sim.order(u, 'mount', c.x, c.y, { tid: c.id })) { sim.clear(c); c.rw = sim.t + 70; }
    }
  }
  // 명령을 부대 하나씩 나눠 세운다. 실시간 전투는 여러 화면에 나눠 돌려 끊기지 않게 한다
  // 작전 전투의 수비대: 크게 잃었고, 아는 적이 남은 아군(뒤 물결까지)보다 훨씬 많으면 버틸 가망이 없다
  lost() {
    const sim = this.sim, s = this.s, w = (a, u) => a + sim.worth(u) * (u.men.length ? sim.nOK(u) / u.men.length : 1), A = sim.units.filter(u => u.s === s && u.men.length && !sim.fixed(u) && !sim.groups[u.g].rsv), n = A.reduce((a, u) => a + u.men.length, 0) || 1; if (n < ORD.wd[3] || sim.ring(s)) return false;
    const k = A.reduce((a, u) => a + (u.st === ST.SURR ? 0 : sim.nOK(u)), 0); if (Math.max(sim.loss(s), 1 - k / n) < ORD.wd[0]) return false;
    const own = sim.units.filter(u => u.s === s && !sim.fixed(u) && (sim.active(u) && u.st < ST.PANIC || u.st === ST.OFF || u.st === ST.RIDE)).reduce(w, 0), foe = Object.keys(sim.known[s]).map(i => sim.units[i]).filter(u => sim.alive(u)).reduce(w, 0);
    if (foe < own * ORD.wd[1]) return false; sim.wd = { s, t: sim.t, e: sim.exit(s) }; return true;
  }
  // 물러나는 부대와 적 사이에 연막을 친다. 가진 연막탄만 쓴다. 박격포는 첫 1분 동안 남아 쏘고, 포대는 관측반이나 본부가 살아 있어야 부른다
  veil(L) {
    const sim = this.sim, t = sim.t, S = new Set(), P = []; if (t - sim.wd.t > 200) return S;
    for (const [u, D] of [...L].reverse()) { if (D > 600 || D < 40) continue; const e = this.enemies(u).sort((a, b) => dist2d(a.x, a.y, u.x, u.y) - dist2d(b.x, b.y, u.x, u.y))[0], k = Math.min(50, D * .35) / D, x = lerp(u.x, e.x, k), y = lerp(u.y, e.y, k); if (![...P, ...sim.smokes.filter(s => !s.k && t < s.t0 + s.life - 25).map(s => [s.x, s.y])].some(q => dist2d(q[0], q[1], x, y) < 24)) P.push([x, y]); }
    if (!P.length) return S;
    const U = L.map(q => q[0]), o = U.filter(u => sim.D(u).fo || sim.D(u).hq).sort((a, b) => (sim.D(b).fo || 0) - (sim.D(a).fo || 0))[0], Q = P.slice(0, 6), cx = Q.reduce((a, q) => a + q[0], 0) / Q.length, cy = Q.reduce((a, q) => a + q[1], 0) / Q.length, R = clamp(Math.max(...Q.map(q => dist2d(q[0], q[1], cx, cy))), 35, 90);
    if (o) sim.batt.forEach((b, i) => { if (b.s !== this.s || b.left < 4 || !ARTY[b.k].smoke || sim.missions.some(m => m.b === i && (m.smk || m.st === 2))) return; if (b.busy) sim.cancelArty(i); sim.callArty(i, o.id, cx, cy, R, Math.min(b.left, 18), 1); }); // 이미 효력사 중인 포격은 끊지 않는다
    let n = 0; if (t - sim.wd.t < 50) for (const f of U) { const d = sim.D(f); if (!(f.smk > 0) || f.st > ST.OK) continue; const q = [...P.slice(n), ...P.slice(0, n)].find(([x, y]) => { const r = dist2d(f.x, f.y, x, y); return d.mort ? r > MORT[d.mort].min && r < MORT[d.mort].rng && (f.c2 || sim.losP(f, x, y) > .05) : f.cls === 'veh' && d.gun && f.vt < 0 && r < 700 && sim.losP(f, x, y) > .06; }); if (!q) continue; sim.clear(f); f.hide = 0; f.arc = null; f.tf = { x: q[0], y: q[1], smoke: 1, exp: t + 50 }; S.add(f.id); n++; }
    return S;
  }
  // 뒤에 있는 절반이 먼저 빠지고, 적에게 가까운 절반은 1분 더 엄호한 뒤 따라간다. 밀 수 없는 포는 버린다
  *pullOut(risk) {
    const sim = this.sim, { t, e } = sim.wd, M = sim.map, D = u => this.enemies(u).reduce((a, q) => Math.min(a, dist2d(q.x, q.y, u.x, u.y)), 1e4), L = this.mine().filter(u => u.st < ST.PANIC && !u.immob && !sim.fixed(u)).map(u => [u, D(u)]).sort((a, b) => b[1] - a[1]), all = sim.t - t > 50, sm = this.veil(L);
    for (const [i, [u]] of L.entries()) {
      if (!all && i >= L.length / 2 || u.wd && u.orders.length || sm.has(u.id)) continue; u.wd = 1; u.hide = 0; u.keep = 0; u.tf = null; u.arc = null;
      if (u.cls === 'gun') { sim.gunKill(u, -1, 1); if (!sim.alive(u)) continue; } sim.clear(u);
      const q = e[1] ? (e[0] ? M.H : M.W) - 4 : 4, k = (e[0] ? u.x : u.y);
      for (const o of [0, 60, -60, 160, -160]) { const z = clamp(k + o, 8, (e[0] ? M.W : M.H) - 8); if (sim.order(u, 'quick', e[0] ? z : q, e[0] ? q : z, { risk })) break; }
      yield;
    }
  }
  // 새 교범 뒤의 소련군 AI: 집이 들어찬 곳에서는 분대마다, 트인 곳에서는 소대로 움직인다
  loose() {
    const sim = this.sim, B = sim.map.bld; if (this.s !== SU || !sim.cfg.order) return;
    sim.groups.forEach((g, i) => { if (g.s !== SU) return; const u = g.u.map(q => sim.units[q]).find(q => PLT.of.has(q.k) && sim.alive(q)); if (!u) return; let n = 0; for (const b of B) if (!b.dead && Math.abs(b.x - u.x) < PLT.town[0] && Math.abs(b.y - u.y) < PLT.town[0]) n++; if (g.sq ? n < PLT.town[2] : n >= PLT.town[1]) sim.unbind(i, !g.sq); });
  }
  *plan() {
    if (this.sim.cfg.range) return;
    this.loose();
    const sim = this.sim; if (!this.mem.goal) this.setup(); const m = sim.map, defend = sim.def === this.s, dir = this.s === GE ? 1 : -1;
    // 위험 지도: 노출된 셀은 비용 증가
    const DG = sim.cfg.big ? yield* this.danger() : null, BW = Math.ceil(m.nx / 4), dg = DG ? (x, y) => DG[(Math.floor(clamp(y, 0, m.H - 1) / 32)) * BW + Math.floor(clamp(x, 0, m.W - 1) / 32)] : null; this.dg = dg;
    const risk = DG ? k => .9 * (1 - TT[m.t[k]].con) + 1.1 * Math.min(4, DG[(((k / m.nx) | 0) >> 2) * BW + ((k % m.nx) >> 2)]) : k => .9 * (1 - TT[m.t[k]].con);
    if (sim.cfg.order && defend && (sim.wd || this.lost())) { yield* this.pullOut(risk); return; }
    if (defend) { this.led = new Set(); yield* this.guard(risk, dir); return; }
    this.lanes(risk); this.lift(); this.want = []; this.led = new Set(); // led: 이번에 명령을 정한 소대
    for (const gk in this.mem.goal) {
      const g = sim.groups[gk], us = g.u.map(i => sim.units[i]).filter(u => sim.alive(u) && u.st < ST.PANIC); if (!us.length) continue;
      let o = sim.objs[this.mem.goal[gk]];
      if (o.own === this.s && !o.cont) { const lost = sim.objs.filter(q => q.own !== this.s); if (lost.length && !defend && this.r.chance(.6)) { lost.sort((a, b) => dist2d(a.x, a.y, us[0].x, us[0].y) - dist2d(b.x, b.y, us[0].x, us[0].y)); o = lost[0]; this.mem.goal[gk] = sim.objs.indexOf(o); } }
      const counter = defend && o.own !== this.s, hold = defend ? !counter : o.own === this.s;
      for (const [i, u] of us.entries()) { if (sim.alive(u)) this.unit(u, i, us, o, this.enemies(u), hold, counter, risk, dir); yield; }
    }
    for (const gi in sim.groups) if (sim.groups[gi].s === this.s && this.mem.goal[gi] === undefined) this.mem.goal[gi] = 0;
    this.screen(); this.arty();
  }
  // 큰 전장: 우리가 아는 적의 전차, 포, 기관총에서 내다보이는 곳. 32m 칸마다 그런 적의 수를 센다. 능선 뒤와 골짜기는 0이다
  *danger() {
    const sim = this.sim, m = sim.map, BW = Math.ceil(m.nx / 4), BH = Math.ceil(m.ny / 4), D = new Uint8Array(BW * BH), S = new Map(); for (const u of this.mine()) for (const e of this.enemies(u)) if (e.r < 60 && (e.cls !== 'inf' || UNITS[e.u.k].sup) && !S.has(e.id)) S.set(e.id, e);
    const L = [...S.values()].sort((a, b) => a.age - b.age).slice(0, 10); let c = 0;
    for (const e of L) { const z = m.hAt(e.x, e.y) + (e.cls === 'veh' ? 2 : 1.2), R = e.cls === 'inf' ? 700 : 1200; for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) { const x = i * 32 + 16, y = j * 32 + 16; if (x > m.W || y > m.H || dist2d(x, y, e.x, e.y) > R) continue; if (m.los(e.x, e.y, z, x, y, m.hAt(x, y) + 1.5) > .1) D[j * BW + i]++; if (++c % 80 === 0) yield; } }
    return D;
  }
  // 적이 든 건물: 먼저 기관총과 전차로 창을 누르고, 눌리면 가까운 분대가 돌입한다
  assault(u, us, E) {
    const sim = this.sim, d = sim.D(u), m = sim.map, r = this.r; if (!sim.canStorm(u) || d.sup || d.hq || d.fo || d.at || d.stealth || sim.nOK(u) < Math.max(4, u.men.length * .5) || u.fat > 75 || u.supp > 35) return false;
    const mine = m.bldAt(u.x, u.y), hold = sim.def === this.s; let b = null, bd = 1e9, L = null; const lim = hold ? 45 : 110; const B = new Map();
    for (const e of E) { if (e.cls !== 'inf' || e.r > 8 || e.age > 60) continue; const q = m.bldAt(e.x, e.y); if (!q) continue; (B.get(q) || B.set(q, []).get(q)).push(e); }
    for (const [q, l] of B) { const D = dist2d(u.x, u.y, q.x, q.y), v = D + l.length * 22; if (D < lim && v < bd) { bd = v; b = q; L = l; } } if (!b) return false; bd = dist2d(u.x, u.y, b.x, b.y); // 가깝고 적이 적은 건물부터
    const F = sim.units.filter(f => f.s === u.s && f !== u && sim.alive(f) && dist2d(f.x, f.y, b.x, b.y) < 450), go = F.filter(f => f.orders[0] && f.orders[0].k === 'storm' && f.orders[0].b === b.id).length; if (go > 1) return false;
    if (mine === b) { sim.clear(u); return sim.order(u, 'storm', b.x, b.y); }
    const quiet = L.filter(e => e.u.supp > 38 || e.u.st >= ST.PIN || sim.t - e.u.shotT > 25).length >= L.length * .6, men = L.reduce((a, e) => a + (e.u.s !== this.s ? sim.nOK(e.u) : 0), 0), wait = u.stW && u.stW[0] === b.id ? sim.t - u.stW[1] : 0; if (!u.stW || u.stW[0] !== b.id) u.stW = [b.id, sim.t];
    const near = F.filter(f => f.cls === 'inf' && dist2d(f.x, f.y, b.x, b.y) < 120 && sim.canStorm(f)).reduce((a, f) => a + sim.nOK(f), sim.nOK(u));
    if (quiet && near >= men * .9 || wait > 115 && near >= men * 1.4) { sim.clear(u); u.tf = null; if (sim.order(u, 'storm', b.x, b.y)) return true; }
    let n = 0; for (const f of F.concat(bd > 25 ? [u] : [])) { const w = sim.D(f); if (n > 3 || f.tf || f.as || f.st > ST.OK || w.mort || w.fo || f.cls === 'veh' && f.vt >= 0 || f.cls === 'gun' && !(f.he > 6)) continue; if (f.cls === 'inf' && dist2d(f.x, f.y, b.x, b.y) > 300) continue; if (sim.losP(f, b.x, b.y) < .05) continue; f.tf = { x: b.x, y: b.y, exp: sim.t + 45 }; n++; }
    if (n && bd < 60 && !u.orders.length) return true; return false;
  }
  unit(u, i, us, o, E, hold, counter, risk, dir) {
    const sim = this.sim, d = sim.D(u), m = sim.map, r = this.r, D = dist2d(u.x, u.y, o.x, o.y);
    if (u.pax.length && (D < 230 || E.some(e => dist2d(e.x, e.y, u.x, u.y) < 300))) sim.dismount(u);
    if (u.bd) return; if (u.rw > sim.t && !(u.fe === 2 && !u.lt || u.cls === 'inf')) { if (u.pax.length ? !u.pax.some(i => sim.units[i].bd) : !sim.units.some(q => q.s === u.s && sim.alive(q) && q.orders[0] && q.orders[0].k === 'mount' && q.orders[0].tid === u.id)) u.rw = 0; else if (!E.some(e => dist2d(e.x, e.y, u.x, u.y) < 300)) return; } else if (u.rw > sim.t && !E.some(e => dist2d(e.x, e.y, u.x, u.y) < 380)) return;
    if (u.orders[0] && u.orders[0].k === 'mount') { const c = sim.units[u.orders[0].tid]; if (!E.some(e => dist2d(e.x, e.y, u.x, u.y) < 380) && c && sim.alive(c) && c.spd < 2) return; sim.clear(u); }
    if (u.supp > 45 && u.cls === 'inf' && !hold && !u.as && u.st < ST.PANIC && !u.keep && u.orders[0] && ['quick', 'fast'].includes(u.orders[0].k) && D > 60) sim.clear(u); // 사격 속으로 기어가지 않는다. 엎드려 맞서 쏘고, 뜸해지면 다시 나아간다
    if (this.ln && u.cls !== 'veh') risk = this.ln.rk; // 지원 조와 끄는 포도 난 길로 간다
    if (this.ln && !hold && this.ln.J.some(j => j.u === u.id)) { if (u.cls === 'inf') { this.eyeing(u, E); this.prep(u, E, D); } return; } // 길을 내는 부대는 그대로 두고, 앞을 내다보는 적을 누른다
    if (u.supp > 45 || u.immob || u.keep) return;
    if (u.tf && u.tf.exp && sim.t > u.tf.exp) u.tf = null;
    const seen = Object.keys(u.spots).filter(id => sim.valid(u, +id)).map(id => sim.units[id]);
    // 간접 지원: 최근 확인된 적 위치에 제압사격
    if (!u.tf && !seen.length && (d.sup || u.cls === 'veh' && u.he > 12 && !hold) && r.chance(.5)) { const c = E.filter(e => e.cls !== 'veh' && e.r < 35 && e.age < 45 && dist2d(e.x, e.y, u.x, u.y) < sim.range(u) * .8 && !sim.units.some(f => f.s === u.s && sim.alive(f) && dist2d(f.x, f.y, e.x, e.y) < 30)); if (c.length) { const e = r.pick(c); if (d.mort || sim.losP(u, e.x, e.y) > .06) { u.tf = { x: e.x, y: e.y, exp: sim.t + 35 }; return; } } }
    if (u.as || u.orders[0] && u.orders[0].k === 'storm') return;
    if (u.cls === 'inf' && this.assault(u, us, E)) return;
    if (hold && sim.def === this.s && u.cls !== 'veh') return this.stay(u, E, seen, risk);
    if (u.cls === 'gun' && u.orders.length && seen.some(e => e.cls === 'veh' || dist2d(e.x, e.y, u.x, u.y) < 700)) { sim.clear(u); return; } // 밀고 가다 적을 보면 그 자리에 편다
    const B = u.cls === 'inf' && !d.sup ? sim.bound(u) : null; if (B && this.led.has(u.g)) return; // 묶인 소대는 한 부대가 대표로 정해 함께 움직인다
    if ((B ? B.some(q => sim.units[q].orders.length) : u.orders.length) && r.chance(.75)) { if (B) this.led.add(u.g); return; }
    if (B) this.led.add(u.g);
    if (u.cls === 'gun') { if (!d.mv || hold || seen.length || D < 260) return; }
    if (d.sup || d.fo === 2) { // 지원화기: 목표가 보이는 사격 진지로
      if (hold && dist2d(u.x, u.y, o.x, o.y) < 260) return;
      if (seen.length || (u.pos && sim.losP(u, o.x, o.y, 2) > .1)) return;
      const lead = us[0], p = this.bestPos(lerp(u.x, o.x, .45), lerp(u.y, o.y, .45), 130, (x, y) => { const q = dist2d(x, y, o.x, o.y); return (q < 120 ? -1 : 0) - q * .0012 + this.view(x, y, 1.4, [[o.x, o.y], [o.x + 20, o.y + 25], [o.x - 20, o.y - 25]]) * 1.5 + m.cover(x, y) + m.conceal(x, y); }, sim.mvKind(u), 0, 40);
      if (p) { sim.clear(u); sim.order(u, 'quick', p[0], p[1], { risk }); u.pos = 1; } return;
    }
    if (u.cls === 'veh') {
      const thin = d.hs[0] < 14 || !d.gun;
      if (seen.some(e => e.cls === 'veh' || e.cls === 'gun')) return;
      if (hold && D < 170) return;
      if (thin && D < 230 && !hold) return;
      const stand = hold ? 70 : D > 280 ? D - r.range(90, 150) : d.kind === 'spg' || d.at ? 130 : 45;
      const inf = sim.units.filter(q => q.s === u.s && q.cls === 'inf' && sim.alive(q) && dist2d(q.x, q.y, o.x, o.y) < D + 40).length;
      if (!hold && D < 200 && !inf && r.chance(.7)) return; // 보병 없이 시가지 진입 금지
      let st = stand, wait = 0;
      if (sim.cfg.big && !hold) { // 먼 거리: 전차는 보병 곁을 크게 앞서지 않고, 멀리서 받쳐 쏜다
        const L = sim.units.filter(q => q.s === u.s && q.cls === 'inf' && !sim.D(q).sup && !sim.D(q).hq && sim.alive(q) && q.st < ST.PANIC && Math.abs(q.y - u.y) < 320).map(q => dist2d(q.x, q.y, o.x, o.y)).sort((a, b) => a - b); if (L.length) { const front = L[Math.floor(L.length * .3)] - 90; if (D < front && D > 120) return; wait = Math.max(0, front); }
        st = D > 480 ? Math.max(D - r.range(170, 260), wait, 45) : Math.max(stand, Math.min(wait, D));
      }
      const a = Math.atan2(u.y - o.y, u.x - o.x) + r.range(-.45, .45) * (sim.cfg.big && st > 300 ? .4 : 1);
      let p = this.bestPos(o.x + Math.cos(a) * st, o.y + Math.sin(a) * st, 45, (x, y) => this.view(x, y, 2, [[o.x, o.y]]) + m.conceal(x, y) * .5 - (this.dg && !hold && D > 420 ? this.dg(x, y) * .45 : 0) - (m.type(x, y) === T.FOREST ? 1 : 0) - (m.type(x, y) === T.MARSH ? 2 : 0), sim.mvKind(u), 0, 26);
      if (p && this.ln && this.ln.V.length && inf) { // 아는 지뢰밭과 대전차호 앞에서 멈춰 받쳐 쏜다. 함께 갈 보병이 없으면 그냥 간다
        const P = m.path(u.x, u.y, p[0], p[1], sim.mvKind(u), sim.obsRisk(u, risk)), W = P || [p], c = this.crossing(u, W, this.ln.V); if (c && c.d < 45) return;
        if (c) { let q = c.d - 30, x = u.x, y = u.y; for (const w of W) { const l = dist2d(x, y, w[0], w[1]); if (l >= q) { p = [lerp(x, w[0], q / l), lerp(y, w[1], q / l)]; break; } q -= l; [x, y] = w; } }
      }
      if (p) { sim.clear(u); sim.order(u, D > 380 && !E.length ? 'quick' : 'hunt', p[0], p[1], this.dg ? { risk } : undefined); } return;
    }
    // 보병: 교대 전진
    if (hold) { if (D > 80 && !seen.length) { const p = this.bestPos(o.x + dir * 15, o.y, 45, (x, y) => m.cover(x, y) + m.conceal(x, y) * .4, 'inf', 0, 25); if (p && B) sim.boundOrder(u, 'quick', p[0], p[1], { risk, calm: 1 }); else if (p) { sim.clear(u); sim.order(u, 'quick', p[0], p[1], { risk }); } } return; }
    const phase = Math.floor(sim.t / 60), near = E.length ? Math.min(...E.map(e => dist2d(e.x, e.y, u.x, u.y))) : 999;
    if (!counter && D > 70) this.eyeing(u, E); // 앞길을 내다보는 적을 적어 두고 연막을 부를 때 쓴다
    if (near < 220 && (phase + (B ? u.g : i)) % 2 && !counter && r.chance(.8)) return; // 엄호조
    if (!counter && this.halt(u, i, us, near, D) || !counter && this.prep(u, E, D)) return;
    if (!B && d.hq && i === 0 && us.length > 1 && D < 90) return;
    if (u.fat > 65) return;
    let step = near > 600 && sim.cfg.big ? 300 : near > 350 ? 170 : near > 140 ? 85 : 48;
    let tx, ty; if (this.ln && this.ln.J.length) { const a = this.await(u, m.path(u.x, u.y, o.x, o.y, 'inf', sim.obsRisk(u, risk))); if (a < 15) { if (m.cover(u.x, u.y) < .15 && !u.orders.length) sim.seekCover(u, 25); return; } step = Math.min(step, a); }
    if (D <= step + 15) { const p = this.bestPos(o.x, o.y, 28, (x, y) => m.cover(x, y) + r.range(0, .3), 'inf', 0, 20); if (!p) return; [tx, ty] = p; }
    else {
      const full = m.path(u.x, u.y, o.x, o.y, 'inf', sim.obsRisk(u, risk)); if (!full) return; let q = step, px = u.x, py = u.y; tx = o.x; ty = o.y;
      for (const w of full) { const l = dist2d(px, py, w[0], w[1]); if (l >= q) { tx = lerp(px, w[0], q / l); ty = lerp(py, w[1], q / l); break; } q -= l; [px, py] = w; }
      const p = this.bestPos(tx, ty, 24, (x, y) => m.cover(x, y) * 1.4 + m.conceal(x, y) - (this.dg ? this.dg(x, y) * .3 : 0) - dist2d(x, y, tx, ty) * .01, 'inf', 0, 22); if (p) [tx, ty] = p;
    }
    const k = near < 70 || near > 260 ? 'quick' : r.chance(.3) ? 'fast' : 'quick'; if (B) { sim.boundOrder(u, k, tx, ty, { risk, calm: 1 }); return; }
    sim.clear(u); sim.order(u, k, tx, ty, { risk });
  }
  // ---- 길 내기: 아는 장애물이 앞을 막으면 가까운 곳에 길을 하나 내고, 나머지는 잠시 기다렸다가 그 길로 간다. 자기 편이 아는 장애물만 본다
  // mem.lane: [{ id 장애물, q 자리(m), u 일하는 부대, t 시작한 때, end 그만둘 때, wait 나머지가 기다려 주는 때 }]
  lanes(risk) {
    const sim = this.sim, m = sim.map, t = sim.t; this.ln = null; if (!sim.obs) return; const G = sim.obsGeo().L.filter(g => g.o.s !== this.s && g.o.kn); if (!G.length) return;
    const F = G.filter(g => g.o.k === 'wire' || g.o.k === 'ap'), V = G.filter(g => g.o.k === 'at' || g.o.k === 'ditch'), way = (g, q, r) => g.o.gap.some(e => (e.s === this.s || e.kn) && e.w >= (V.includes(g) ? 2.5 : 1) && Math.abs(e.q * g.len - q) < r), J = this.mem.lane = (this.mem.lane || []).filter(j => {
      const u = sim.units[j.u], g = G.find(g => g.o.id === j.id), o = u.orders[0], on = sim.alive(u) && u.st < ST.PANIC && o && (j.tk || o.k === 'breach' && o.ob === j.id); if (on && g && t < j.end && !way(g, j.q, 3)) return true; if (on && !j.tk) sim.clear(u); return false; });
    // 난 길이 가까우면 그 옆으로 넘는 것을 비싸게 셈한다
    let X = null; for (const g of F) { const W = g.o.gap.filter(e => (e.s === this.s || e.kn) && e.w >= 1).map(e => e.q * g.len); if (!W.length) continue; if (!X) X = new Float32Array(m.nx * m.ny); const free = new Set(W.map(q => m.ci(...sim.obsAt(g, q, 0)))); let p = null; for (let q = 0; q <= g.len; q += 2) { if (sim.obsBare(g, q) || !W.some(e => Math.abs(e - q) < LANE.near)) { p = null; continue; } const k = m.ci(...sim.obsAt(g, q, 0)), i = k % m.nx, j = k / m.nx | 0; for (const c of p && i !== p[0] && j !== p[1] ? [k, p[1] * m.nx + i] : [k]) if (!free.has(c)) X[c] = LANE.cost; p = [i, j]; } }
    this.ln = { F, V, J, rk: X ? k => risk(k) + X[k] : risk }; const mine = this.mine(), busy = new Set(J.map(j => j.u)), ok = u => !busy.has(u.id) && u.st === ST.OK && u.supp < 35 && !u.as && !u.bd && !u.keep && !(u.vt >= 0), P = u => [u.x, u.y];
    for (const gk in this.mem.goal) {
      const o = sim.objs[this.mem.goal[gk]], us = sim.groups[gk].u.map(i => sim.units[i]).filter(u => sim.alive(u) && u.st < ST.PANIC); if (o.own === this.s || !us.length) continue; const inf = us.filter(u => u.cls === 'inf' && !sim.D(u).sup && !sim.D(u).fo && u.st !== ST.RIDE), veh = us.filter(u => u.cls === 'veh' && !u.immob && sim.D(u).gun);
      const lead = L => L.sort((a, b) => dist2d(...P(a), o.x, o.y) - dist2d(...P(b), o.x, o.y))[0], u = lead(inf), v = lead(veh);
      if (F.length && u && F.some(g => Math.abs(sim.obsLoc(g, u.x, u.y).v) < LANE.far)) { const c = this.crossing(u, m.path(u.x, u.y, o.x, o.y, 'inf', sim.obsRisk(u, this.ln.rk)), F); if (c && c.d < LANE.far && !(c.g.o.k === 'wire' && c.g.o.n < 2)) this.lane(c, mine, inf, ok, busy); }
      const D = V.filter(g => g.o.k === 'ditch'); if (v && D.some(g => Math.abs(sim.obsLoc(g, v.x, v.y).v) < 500)) { const c = this.crossing(v, [[o.x, o.y]], D); if (c && !way(c.g, c.q, 150)) this.lane(c, mine, [], ok, busy); }
    }
  }
  // 전차, 공병, 소총분대의 차례로 일을 맡길 부대를 찾는다
  lane({ g, q }, mine, inf, ok, busy) {
    const sim = this.sim, J = this.ln.J, t = sim.t, id = g.o.id, k = g.o.k, [x, y] = sim.obsAt(g, q, 0), D = u => dist2d(u.x, u.y, x, y), by = (a, b) => D(a) - D(b); if (J.some(j => j.id === id && Math.abs(j.q - q) < LANE.share)) return;
    const put = (u, s, tk) => { busy.add(u.id); J.push({ id, q, u: u.id, t, end: t + s + 150, wait: s < LANE.wait ? t + s + 30 : 0, ...(tk ? { tk } : {}) }); };
    if (k === 'wire') for (const u of mine.filter(u => u.cls === 'veh' && sim.mvKind(u) !== 'whl' && sim.D(u).hs[0] >= 14 && !u.immob && !u.pax.length && ok(u) && D(u) < LANE.tank).sort(by)) {
      if (Object.keys(u.spots).some(i => sim.valid(u, +i) && sim.units[i].cls !== 'inf')) continue; const s = Math.sign(sim.obsLoc(g, u.x, u.y).v) || 1, was = [u.orders, u.delay], A = sim.obsAt(g, q, s * (g.o.w / 2 + 9)), B = sim.obsAt(g, q, -s * (g.o.w / 2 + 5)); sim.clear(u);
      if (sim.order(u, 'quick', ...A) && sim.order(u, 'quick', ...B) && !this.crossing(u, u.orders.flatMap(o => o.path), this.ln.V)) { put(u, D(u) / 4 + 10, 1); return; } [u.orders, u.delay] = was;
    }
    const est = u => { const n = u.sat || 0; return D(u) / 1.6 + (k === 'wire' ? n ? 25 : g.o.n * (sim.D(u).sat ? BRCH.sap : BRCH.cut) : k === 'ditch' ? n > 1 ? 60 : 1e9 : (c => c * 25 + Math.max(0, g.o.w - c * BRCH.deep) * BRCH.probe)(Math.min(n, Math.ceil(g.o.w / BRCH.deep)))); };
    const L = mine.filter(u => sim.D(u).sat && u.cls === 'inf' && D(u) < LANE.sap).sort(by).concat(k === 'wire' ? inf.filter(u => !sim.D(u).hq && !sim.D(u).sat && D(u) < LANE.far).sort(by) : []);
    for (const u of L) { if (!ok(u) || sim.nOK(u) < 5 || !sim.canBreach(u, id)) continue; const s = est(u), was = [u.orders, u.delay]; if (s > LANE.long) continue; sim.clear(u); if (sim.order(u, 'breach', x, y, { ob: id, risk: this.ln.rk })) { put(u, s); return; } [u.orders, u.delay] = was; }
  }
  // 이 길이 처음으로 들어서는, 아직 트이지 않은 띠. d: 거기까지의 거리(m)
  crossing(u, P, G) {
    if (!P || !G.length) return null; const sim = this.sim, w = u.cls === 'inf' ? 1 : 2.5; let x = u.x, y = u.y, d = 0; const A = G.map(g => sim.obsLoc(g, x, y));
    for (const p of P) { const l = dist2d(x, y, p[0], p[1]), n = Math.max(1, Math.ceil(l / 4)); for (let i = 1; i <= n; i++) { const X = lerp(x, p[0], i / n), Y = lerp(y, p[1], i / n); for (const [j, g] of G.entries()) { const b = sim.obsLoc(g, X, Y), a = A[j]; A[j] = b; const h = Math.max(3, g.o.w / 2); if (a.out || b.out || Math.abs(b.v) > h || Math.abs(a.v) <= h || sim.obsBare(g, b.q) || g.o.gap.some(e => (e.s === this.s || e.kn) && e.w >= w && Math.abs(e.q * g.len - b.q) < e.w / 2 + 6)) continue; return { g, q: b.q, d: d + l * i / n, x: X, y: Y }; } } d += l; [x, y] = p; }
    return null;
  }
  // 앞의 띠에 길을 내는 중이면 멀찍이 선다. 돌려주는 값: 나아가도 되는 거리(m)
  await(u, P) {
    const sim = this.sim, L = this.ln, J = L && L.J.filter(j => sim.t < j.wait && j.u !== u.id); if (!J || !J.length) return 1e9; const c = this.crossing(u, P, L.F); if (!c || c.d < 25 || !J.some(j => j.id === c.g.o.id && Math.abs(j.q - c.q) < LANE.share)) return 1e9; return Math.max(0, c.d - LANE.stand);
  }
  // 공격 중지: 소대가 병력의 45%를 잃으면 멈춰 받쳐 쏜다. 4분 뒤 앞이 잠잠하면 다시 나아간다. 보병 전체가 40% 아래로 줄면 공격을 거둔다
  halt(u, i, us, near, D) {
    const sim = this.sim, t = sim.t, f = L => { let a = 0, b = 0; for (const q of L) if (q.men.length && q.st !== ST.OFF && sim.D(q).cls === 'inf') { a += sim.alive(q) ? sim.nOK(q) : 0; b += q.men.length; } return b ? a / b : 1; };
    if (near > 350 || D < 60) return false; const g = u.g ?? sim.groups.findIndex(q => q.u.includes(u.id)), M = this.mem.stop || (this.mem.stop = {}), all = f(sim.units.filter(q => q.s === this.s)), me = f(sim.groups[g].u.map(k => sim.units[k]));
    if (all < .4) M[g] = 1e9; else if (me < .55 && M[g] === undefined) M[g] = t + 240;
    if (!(M[g] > t)) return false; if (sim.map.cover(u.x, u.y) < .15 && !u.orders.length) sim.seekCover(u, 30); return true;
  }
  // 전진 준비: 앞길을 내다보며 쏘는 적이 있으면 먼저 기관총과 전차로 누르고 연막을 부른다. 100초까지만 기다린다
  prep(u, E, D) {
    const sim = this.sim, t = sim.t, L = E.filter(e => e.r < 40 && e.age < 60 && dist2d(e.x, e.y, u.x, u.y) < 420 && (e.cls !== 'veh') && !(e.u.supp > 38 || e.u.st >= ST.PIN || t - e.u.shotT > 25) && sim.losP(u, e.x, e.y) > .05); // 조용하거나 눌린 적은 뺀다
    if (!L.length) { u.pw = 0; return false; }
    if (!u.pw || t - u.pw > 200) u.pw = t; const w = v => (UNITS[v.u.k].sup || v.cls === 'gun' ? 3 : 1) / (60 + dist2d(v.x, v.y, u.x, u.y)); L.sort((a, b) => w(b) - w(a)); const e = L[0];
    let n = 0; for (const f of sim.units) { // 화력 지원조
      if (n > 2) break; if (f.s !== this.s || f === u || !sim.alive(f) || f.tf || f.as || f.st > ST.OK || f.vt >= 0 || f.it >= 0 || f.orders.length && f.cls === 'inf') continue; const q = sim.D(f); if (!(q.sup || f.cls === 'veh') || q.fo || q.mort && !(f.he > 8)) continue;
      if (dist2d(f.x, f.y, e.x, e.y) > sim.range(f) * .8 || !q.mort && sim.losP(f, e.x, e.y) < .06 || q.mort && sim.units.some(k => k.s === this.s && sim.alive(k) && dist2d(k.x, k.y, e.x, e.y) < 50)) continue;
      f.tf = { x: e.x, y: e.y, light: f.cls === 'veh' && e.cls === 'inf' && !UNITS[e.u.k].sup ? 1 : 0, exp: t + 40 }; n++;
    }
    return t - u.pw < 100 && !sim.smokes.some(s => !s.k && t > s.t0 + 4 && t < s.t0 + s.life - 20 && dist2d(s.x, s.y, e.x, e.y) < 70);
  }
  // 이 분대를 내다보는 기관총, 포, 전차. 한 분대가 하나씩 꼽는다
  eyeing(u, E) {
    const sim = this.sim, t = sim.t; let b = null, bv = 0;
    for (const e of E) { const q = UNITS[e.u.k], D = dist2d(e.x, e.y, u.x, u.y); if (e.r > 40 || e.age > 60 || D < 90 || D > 650 || t - e.u.shotT > 60 && e.cls !== 'veh') continue; const v = (e.cls === 'veh' || e.cls === 'gun' ? 3 : q.sup ? 2.5 : 1) / (150 + D); if (v > bv && sim.losP(u, e.x, e.y) > .05) { bv = v; b = e; } }
    if (b) this.want.push([u.id, b.x, b.y]);
  }
  // 연막: 여러 분대를 막는 적의 바로 앞을 가린다. 박격포, 전차, 포대 차례로 찾는다
  screen() {
    const sim = this.sim, t = sim.t, W = this.want; if (!W || !W.length || t < 30 || t < (this.mem.smT || 0)) return;
    let b = null, bn = 0; for (const p of W) { const n = W.filter(q => dist2d(q[1], q[2], p[1], p[2]) < 40).length; if (n > bn) { bn = n; b = p; } }
    const u = sim.units[b[0]], D = dist2d(u.x, u.y, b[1], b[2]); if (D < 90) return; const k = Math.min(45, D * .3) / D, x = lerp(b[1], u.x, k), y = lerp(b[2], u.y, k); if (sim.smokes.some(s => !s.k && t < s.t0 + s.life - 15 && dist2d(s.x, s.y, x, y) < 25)) return;
    const S = this.mine(); let ok = 0;
    for (const f of S) { const d = sim.D(f); if (ok > 1) break; if (!d.mort || !(f.smk > 0) || f.st > ST.OK || f.orders.length) continue; const q = dist2d(f.x, f.y, x, y); if (q < MORT[d.mort].min || q > MORT[d.mort].rng || !(f.c2 || sim.losP(f, x, y) > .05)) continue; f.tf = { x, y, smoke: 1, exp: t + 25 }; ok++; }
    if (!ok) for (const f of S) { const d = sim.D(f); if (f.cls !== 'veh' || !d.gun || !(f.smk > 0) || f.vt >= 0 || f.st > ST.OK || dist2d(f.x, f.y, x, y) > 700 || sim.losP(f, x, y) < .06) continue; f.tf = { x, y, smoke: 1, exp: t + 20 }; ok++; break; }
    if (!ok) { const bi = sim.batt.findIndex(q => q.s === this.s && !q.busy && q.left >= 14 && ARTY[q.k].smoke), o = S.find(f => (sim.D(f).fo || sim.D(f).hq) && f.st < ST.PANIC && dist2d(f.x, f.y, x, y) < 700); if (bi >= 0 && o && (this.mem.smN || 0) < 3 && sim.callArty(bi, o.id, x, y, 26, 6, 1)) { this.mem.smN = (this.mem.smN || 0) + 1; ok = 1; } }
    if (ok) this.mem.smT = t + 100;
  }
  arty() {
    const sim = this.sim, S = this.mine(), O = S.filter(u => (sim.D(u).fo || sim.D(u).hq) && !sim.fixed(u)).map(u => [u, this.enemies(u)]); // 관측반과 본부가 저마다 아는 만큼 요청한다
    sim.batt.forEach((b, bi) => {
      if (b.s !== this.s || b.busy || b.left <= 0) return; let best = null, bs = 1.4, obs = null;
      for (const [f, E] of O) for (const e of E) {
        if (e.u.spd > 1.5 || e.age > 60 || e.r > 60) continue; if (S.some(f => dist2d(f.x, f.y, e.x, e.y) < 75 + ARTY[b.k].cal * .3 + (ARTY[b.k].wide ? 40 : 0))) continue;
        let v = 0; for (const q of E) if (dist2d(q.x, q.y, e.x, e.y) < 45) v += (q.cls === 'gun' ? 1.6 : q.cls === 'inf' ? 1 : .4) * (q.r > 20 ? .6 : 1); if (v <= 1.4) continue; v += (sim.losP(f, e.x, e.y, 2) > .05 ? 1.5 : 0) + (sim.D(f).fo || 0) * .2; if (v > bs) { bs = v; best = e; obs = f; }
      }
      if (!best || sim.t < 30) return;
      if (obs) sim.callArty(bi, obs.id, best.x, best.y, 32, Math.ceil(ARTY[b.k].n_ * .34), 0);
    });
  }
}
