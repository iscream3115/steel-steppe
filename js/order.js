'use strict';
// 작전과 전투 잇기의 전투 쪽: 작전이 넘긴 자료(order)로 전투를 시작하고, 끝난 상태(result)를 돌려준다. 자료의 모양은 OPERATIONS.md '주고받는 자료'
// 쓰는 법: sim = new Sim(Sim.fromOrder(order)) … 끝나면 sim.result()
const ORD = { mor: [40, .6], edge: .17, stop: 120, wd: [.5, 1.5, 720, 200], // 시작 사기 = 40 + 0.6 × 조직력 (사용자가 정함). edge: 공격 쪽이 늘어서는 가장자리 띠의 폭. stop: 공격 그치기를 이때부터 본다(초). wd: AI 수비대가 물러날 때 [잃은 병력이나 전투력, 아는 적 / 남은 아군, 물러나는 데 주는 시간(초), 이보다 적은 병력으로 시작한 수비대(뒤 물결까지, 승무원 제외)는 끝까지 버틴다]. 200은 역사가 아니라 손실을 재서 정한 값이다
  n: { hq: TR('중대 본부 + 관측반'), rifle: TR('소총소대') } };
Sim.fromOrder = o => {
  if (!o || o.v !== 1) throw Error('order.v'); let h = 7; for (const c of o.no) h = (h * 31 + c.charCodeAt(0)) % 99991;
  const f = o.field, d = o.date, arty = s => o.arty.filter(a => a.s === s).map(a => a.k);
  return { id: 'op', op: o.op, order: o, big: {}, name: o.goal.n || TR('작전 전투'), place: '', date: TR(`${d.y}년 ${d.m}월 ${d.d}일`), y: +(d.y - 1900 + (d.m - 1 + d.d / 31) / 12).toFixed(3), type: 'attack', att: o.att, turns: o.turns,
    w: f.w, h: f.h, seed: f.seed, rs: h + 1, theme: f.theme || 'village', season: o.season, weather: o.weather, mud: o.mud, f: [[], []], a: [arty(0), arty(1)] };
};
Object.assign(Sim.prototype, {
  // 명단으로 부대를 만든다. 뒤 물결은 자리가 날 때 들어온다
  muster(o) {
    for (const s of [0, 1]) for (const U of o.units) if (U.s === s) for (const G of U.groups) {
      const d = UNITS[G.u[0].k], g = { s, n: ORD.n[G.k] || d.n, key: 'op_' + G.k + s, u: [], op: U.id, w: U.near ? 0 : G.w || 0, pos: U.pos }; if (g.w) g.arr = 1; if (U.near) g.fix = 1; if (U.late) { g.w = g.w || 1; g.rsv = 1; g.arr = U.late + 1; } // fix: 옆 거점의 부대, rsv: 정한 시각에 오는 옆 칸의 예비 (arr 턴이 시작할 때)
      const gi = this.groups.length; this.groups.push(g);
      for (const e of G.u) {
        const w0 = UNITS[e.k].men?.[0], M = e.men && [...e.men.filter(m => m[1] === w0), ...e.men.filter(m => m[1] !== w0)]; // 거치 화기를 든 사람이 사수 자리에 선다
        const u = this.addUnit(s, e.k, gi, e.xp, g.rsv ? g.arr : g.w ? 1e6 : 0, M ? { ...e, men: M } : e); u.oid = e.id; u.mor = clamp(ORD.mor[0] + ORD.mor[1] * U.org, 0, 100);
        if (s === this.def && !(hash2(u.id, 3, o.field.seed) < o.dig[s] * 1.15)) u.rk = 'open'; // 진지를 다 파지 못했으면 일부는 맨땅에 있다
      }
    }
    this.w0 = [0, 1].map(s => this.units.filter(u => u.s === s && u.st !== ST.OFF && !this.fixed(u)).length);
  },
  fixed(u) { return !!this.groups[u.g].fix; }, // 옆 거점의 부대: 자기 칸에서 쏘기만 한다. 수비대의 붕괴, 후퇴, 병력 셈에는 넣지 않는다
  // 적이 온 가장자리들. 옆 거점은 전장에 처음부터 있던 부대라 뺀다
  from(s) { return new Set(this.groups.filter(g => g.s !== s && !g.fix).map(g => this.side(g).join())); },
  // 공격 그치기(order.stop): 들어온 병사 가운데 이 비율이 쓰러지거나 달아났고 목표를 차지하지 못했으면 공격이 멈춘다. 승무원과 아직 안 온 물결은 세지 않는다
  // 뒤에 올 보병이 남아 있으면 그치지 않는다(사용자가 정함). 모두 들어온 뒤에 들어온 병사 전체로 센다
  // AI의 공격이면 전투가 끝난다. 플레이어의 공격이면 sim.halt에 적기만 하고, 물을지는 화면이 정한다
  more(s) { return this.groups.some(g => g.s === s && g.u.some(i => { const u = this.units[i]; return u.men.length && u.st === ST.OFF && (g.w && !g.in || u.arr < 1e6); })); }, // 아직 들어올 보병이 있는가. 차례를 기다리는 물결은 arr가 1e6이라 g.in으로 가린다
  stall() {
    const o = this.cfg.order, a = o.att, g = this.objs[0]; if (!o.stop || this.halt || this.over || this.wd || this.t < ORD.stop || g.own === a || this.more(a)) return; let n0 = 0, k = 0; const at = [0, 0];
    for (const u of this.units) { if (!u.men.length || u.st === ST.OFF) continue; const n = this.alive(u) && u.st < ST.PANIC || u.st === ST.RIDE ? this.nOK(u) : 0; if (dist2d(u.x, u.y, g.x, g.y) < g.r) at[u.s] += n; if (u.s === a) { n0 += u.men.length; k += n; } }
    if (n0 - k <= n0 * o.stop || at[a] > at[1 - a]) return; // 목표 안에서 이미 더 많으면 거의 이긴 것이다
    this.halt = { s: a, n0, n: n0 - k }; if (o.me !== a) { this.over = { why: TR`${SIDE[a].name}이 들어온 보병의 절반을 잃고 공격을 그쳤다`, lose: a, halt: 1 }; for (const q of this.objs) q.own = 1 - a; }
  },
  // 싸우는 부대가 처음보다 줄면 다음 묶음이 들어온다
  waves() {
    if (this.wd) this.leave(); this.stall();
    for (const g of this.groups) if (g.rsv && !g.in) { if (this.wd && this.wd.s === g.s) { g.in = 1; for (const i of g.u) this.units[i].arr = 1e6; } else if (this.t >= (g.arr - 1) * TURN) g.in = 1; } // 자리가 비었는지와 상관없이 온다. 물러나는 중이면 오지 않는다
    for (const s of [0, 1]) {
      if (this.wd && this.wd.s === s) continue;
      const G = this.groups.filter(g => g.s === s && g.w && !g.in && !g.rsv).sort((a, b) => a.w - b.w); if (!G.length) continue; const n = this.units.filter(u => u.s === s && (this.active(u) && u.st < ST.PANIC || u.st === ST.RIDE) && !this.fixed(u) && !this.groups[u.g].rsv).length;
      if (n + G[0].u.length > this.w0[s]) continue; G[0].in = 1; for (const i of G[0].u) this.units[i].arr = this.t / TURN + 1;
      this.ev('msg', { s, m: TR`증원 도착: ${G[0].n}` });
    }
  },
  // 이 묶음이 들어오는 가장자리: 싸움 전에 있던 칸의 쪽. [축 0 x·1 y, 끝 0·1]
  side(g) { const [x, y] = g.pos || [this.homeX(g.s), this.map.H / 2], a = x - this.map.W / 2, b = y - this.map.H / 2; return Math.abs(a) + Math.abs(b) < 60 ? [0, g.s === GE ? 0 : 1] : Math.abs(a) >= Math.abs(b) ? [0, a > 0 ? 1 : 0] : [1, b > 0 ? 1 : 0]; },
  // 수비 쪽이 물러날 수 있는 가장자리들. 작전이 order.back(물러날 이웃 칸들의 가운데)을 주었을 때만 안다. 빈 목록이면 포위된 것이고, 모르면 null
  outs(s) { const o = this.cfg.order, b = o && s !== o.att && o.back; if (!b) return null; const bad = this.from(s), L = []; for (const pos of b) { const e = this.side({ s, pos }), k = e.join(); if (!bad.has(k)) { bad.add(k); L.push(e); } } return L; },
  ring(s) { const L = this.outs(s); return !!L && !L.length; },
  // 물러날 가장자리: 적이 들어온 쪽은 피한다. 자기 편 쪽이 비어 있으면 그쪽, 아니면 부대들에게서 가까운 쪽
  exit(s) {
    const B = this.outs(s); if (B && B.length) return B[0]; // 작전이 좋은 곳부터 적어 준다
    const M = this.map, bad = this.from(s), home = [0, s === GE ? 0 : 1]; if (!bad.has(home.join())) return home;
    const U = this.units.filter(u => u.s === s && this.alive(u) && !this.fixed(u)), n = U.length || 1, x = U.reduce((a, u) => a + u.x, 0) / n, y = U.reduce((a, u) => a + u.y, 0) / n, L = [[0, 0, x], [0, 1, M.W - x], [1, 0, y], [1, 1, M.H - y]].filter(e => !bad.has(e[0] + ',' + e[1])).sort((a, b) => a[2] - b[2]);
    return L.length ? L[0].slice(0, 2) : home;
  },
  toEdge(u, [a, e]) { const q = a ? u.y : u.x; return e ? (a ? this.map.H : this.map.W) - q : q; },
  gone(u) { const L = this.outs(u.s); return L ? L.some(e => this.toEdge(u, e) < 9) : Math.abs(u.x - this.homeX(u.s)) < 9; }, // 패주한 부대가 전장을 떠났는가
  // 무너진 수비대가 달아나는 곳. 길이 있으면 그 가장자리, 포위됐으면 목표 쪽의 가려진 자리다. order.back이 없으면 null(지금처럼 자기 편 가장자리)
  refuge(u, D) {
    const L = this.outs(u.s); if (!L) return null; const M = this.map, o = this.objs[0], R = this.rng, in_ = !L.length, e = in_ ? null : L.sort((a, b) => this.toEdge(u, a) - this.toEdge(u, b))[0]; let b = null, bs = -1;
    const h = e ? e[0] ? e[1] ? Math.PI / 2 : -Math.PI / 2 : e[1] ? 0 : Math.PI : dist2d(u.x, u.y, o.x, o.y) > 35 ? Math.atan2(o.y - u.y, o.x - u.x) : R.range(0, TAU), far = in_ ? Math.max(25, Math.min(D, dist2d(u.x, u.y, o.x, o.y))) : D;
    for (let i = 0; i < 10; i++) { const a = h + R.range(-.55, .55), r = far * R.range(.4, 1.1), x = clamp(u.x + Math.cos(a) * r, 2, M.W - 2), y = clamp(u.y + Math.sin(a) * r, 2, M.H - 2), v = M.cover(x, y) + R.range(0, .1); if (M.mv(M.ci(x, y), 'inf') && v > bs) { bs = v; b = [x, y]; } }
    return b || [u.x, u.y];
  },
  // 물러나는 쪽: 가장자리에 닿은 부대는 전장을 떠난다. 더 물러날 부대가 없거나 시간이 다 되면 전투가 끝난다
  leave() {
    const { s, t, e } = this.wd; if (this.over) return; let n = 0;
    for (const u of this.units) if (u.s === s && this.alive(u) && !this.fixed(u)) {
      if (u.wd && u.st < ST.PANIC && this.toEdge(u, e) < 14) { for (const i of u.pax) this.units[i].st = ST.GONE; u.pax = []; u.st = ST.GONE; u.orders = []; u.spd = 0; this.txt(u, TR('전장 이탈'), 3); }
      else if (!u.immob && u.st < ST.BROKEN) n++;
    }
    if (!n || this.t - t > ORD.wd[2]) { this.over = { why: TR`${SIDE[s].name}이 전장에서 물러났다`, lose: s }; for (const o of this.objs) o.own = 1 - s; }
  },
  // 전투가 끝난 상태. quit: 그만둔 쪽 (상대가 땅을 차지한다)
  result(quit) {
    const o = this.cfg.order, g = this.objs[0], r2 = v => +Math.max(0, v).toFixed(3), L = [];
    for (const u of this.units) {
      const d = this.D(u), e = u.am, q = { id: u.oid, st: u.st === ST.OFF ? 'never' : u.st === ST.SURR ? 'surr' : [ST.PANIC, ST.BROKEN, ST.GONE].includes(u.st) ? 'out' : 'ok' }, ammo = {}, left = (a, b) => r2(Math.min(1, a / b) * e);
      if (u.sa0) ammo.sa = left(u.sa, u.sa0); if (u.ap0 + u.he0) ammo.gun = left(u.ap + u.he, u.ap0 + u.he0); if (u.gr0) ammo.gren = left(u.gren, u.gr0);
      // 격파된 전차에서는 일부만 살아 나온다
      if (d.cls === 'veh') { const hurt = u.st === ST.BURN ? .6 : u.st === ST.KO ? .42 : 0; q.crew = 0; for (let i = 0; i < u.crew; i++) if (hash2(u.id, i, u.kv + 11) >= hurt) q.crew++; q.veh = u.st === ST.BURN ? 'burn' : u.st === ST.KO ? 'dead' : u.st === ST.BAIL ? 'left' : u.immob ? 'immob' : u.gunOut ? 'gun' : 'ok'; if (q.veh === 'dead' || q.veh === 'burn') q.st = 'ok'; }
      else { q.men = u.men.filter(m => m.ok).map(m => [m.no, m.w]); if (d.gun || d.mort) q.gun = u.gunOut || u.wk && !u.wk.ab ? 0 : 1; }
      if (this.wd && u.s === this.wd.s && !this.fixed(u) && q.st === 'ok' && this.active(u)) { q.st = 'out'; if (d.cls === 'veh' && u.immob) q.veh = 'left'; } // 물러나던 중에 끝났다. 움직이지 못하는 차는 버린다
      q.ammo = ammo; L.push(q);
    }
    const hl = this.over && this.over.halt; return { v: 1, no: o.no, ...(hl ? { stop: 1 } : {}), ...(this.obs ? { obs: this.obsResult() } : {}), own: hl ? 1 - o.att : quit === 0 || quit === 1 ? 1 - quit : this.wd && this.over?.lose === undefined ? 1 - this.wd.s : g.cont && this.over?.lose === undefined ? -1 : g.own, units: L };
  }
});
