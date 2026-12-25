'use strict';
// 사격장: 정해진 거리에 표적을 세워 두고 무기를 시험한다. 표적은 실제 부대와 같은 규칙으로 맞고 다치고 부서지지만 쏘지도 움직이지도 않는다
// cfg.range 1, 쏘는 쪽이 cfg.att, 표적이 sim.def. u.rk 표적의 종류: open 평지, hole 개인호, bldg 건물, veh 차량, gun 화포
const RANGE = {
  X0: 100, M: [100, 200, 300, 400, 500, 600, 800, 1000, 1200], // 사선의 위치, 거리 표지 (m)
  // [역할, 거리, 옆 위치(전장 폭의 비율), 옆으로 돌려세움]
  T: [['inf', 100, .06, 0, 'open'], ['inf', 200, .115, 0, 'open'], ['inf', 300, .17, 0, 'open'], ['inf', 400, .225, 0, 'open'], ['inf', 600, .27, 0, 'open'], ['inf', 800, .315, 0, 'open'],
    ['inf', 200, .37, 0, 'hole'], ['inf', 400, .425, 0, 'hole'], ['inf', 250, .485, 0, 'bldg', 'wood'], ['inf', 400, .545, 0, 'bldg', 'brick'], ['mg', 300, .6, 0, 'hole'], ['gun', 500, .6, 0, 'gun'],
    ...[0, 1, 2, 3, 4].flatMap(i => [[i, 300, .66 + i * .07, 0, 'veh'], [i, 600, .69 + i * .07, 1, 'veh'], [i, 1000, .665 + i * .07, 0, 'veh']])],
  E: [
    { y: 41.6, date: TR('1941년 여름'),
      f: [['ge_coy', 'ge_inf41', 'ge_mg41', 'ge_snip', 'ge_mort', 'ge_pak36', 'ge_pak38', 'ge_88', 'ge_222', 'ge_pz38', 'ge_pz3j', 'ge_pz4f', 'ge_stugb'], ['su_coy', 'su_inf41', 'su_mg', 'su_snip', 'su_mort', 'su_45', 'su_85', 'su_t26', 'su_bt', 'su_t34a', 'su_kv', 'su_kv2']],
      a: [['a_81', 'a_105', 'a_150'], ['b_82', 'b_120', 'b_122']], p: [['ju87b'], ['il2']], t: [{ inf: 'g_sq41', mg: 'g_mg', gun: 'g_pak38', v: ['sdkfz251', 'pz38t', 'pz3j', 'pz4f1', 'stug3b'] }, { inf: 's_sq41', mg: 's_mg', gun: 's_45', v: ['t26', 'bt7', 't60', 't34a', 'kv1'] }] },
    { y: 43.55, date: TR('1943년 여름'),
      f: [['ge_coy', 'ge_inf43', 'ge_mg43', 'ge_snip', 'ge_mort', 'ge_pak40', 'ge_88', 'ge_marder', 'ge_pz3m', 'ge_pz4h', 'ge_stugg', 'ge_panther', 'ge_tiger'], ['su_coy', 'su_inf43', 'su_smg', 'su_mg', 'su_ptrd', 'su_snip', 'su_mort', 'su_45m', 'su_zis2', 'su_zis3', 'su_t70', 'su_t34b', 'su_kv', 'su_su76', 'su_isu']],
      a: [['a_81', 'a_105', 'a_150', 'a_neb'], ['b_82', 'b_120', 'b_122', 'b_kat']], p: [['ju87d'], ['il2m']], t: [{ inf: 'g_sq43', mg: 'g_mg42', gun: 'g_pak40', v: ['pz3m', 'pz4h', 'stug3g', 'panther', 'tiger'] }, { inf: 's_sq43', mg: 's_mg', gun: 's_zis3', v: ['t70', 'su76', 't34b', 'm4a2', 'kv1'] }] },
    { y: 45.2, date: TR('1945년 봄'),
      f: [['ge_coy', 'ge_sturm', 'ge_mg43', 'ge_schr', 'ge_snip', 'ge_mort', 'ge_pak40', 'ge_88', 'ge_pz4h', 'ge_hetzer', 'ge_panther', 'ge_jpan', 'ge_tiger2'], ['su_coy', 'su_guard', 'su_mg', 'su_snip', 'su_mort', 'su_zis2', 'su_zis3', 'su_t3485', 'su_m4', 'su_su85', 'su_su100', 'su_is2', 'su_isu']],
      a: [['a_81', 'a_105', 'a_150', 'a_neb'], ['b_82', 'b_120', 'b_122', 'b_kat']], p: [['ju87d'], ['il2m']], t: [{ inf: 'g_sq43', mg: 'g_mg42', gun: 'g_pak40', v: ['pz4h', 'hetzer', 'stug3g', 'panther', 'tiger2'] }, { inf: 's_sq43', mg: 's_mg', gun: 's_zis3', v: ['t3485', 'm4a2', 'su85', 'is2', 'isu152'] }] },
  ],
  // 한 판의 설정. side 쏘는 쪽, e 시기 번호, wt 날씨
  cfg(side, e = 1, wt = 'clear') {
    const E = RANGE.E[e], f = [], a = [[], []]; f[side] = E.f[side]; f[1 - side] = ['rg' + e + (1 - side)]; a[side] = E.a[side]; const p = [[], []]; p[side] = E.p[side];
    return { id: 'range', range: 1, name: TR('사격장'), date: E.date, y: E.y, att: side, type: 'attack', turns: 9999, theme: 'steppe', season: wt === 'snow' ? 'winter' : 'summer', weather: wt, seed: 77, w: 1440, h: 720, f, a, p, xp: [2, 2] };
  },
};
RANGE.E.forEach((E, e) => { for (const s of [0, 1]) { const u = RANGE.T.map(t => typeof t[0] === 'number' ? E.t[s].v[t[0]] : E.t[s][t[0]]); F['rg' + e + s] = { s, n: TR('표적'), y: [0, 0], u, c: u.reduce((a, k) => a + UNITS[k].c, 0) }; } });

// ---- 지형: 고른 풀밭과 뒤쪽의 흙둑, 표적 건물 두 채
GameMap.prototype.rx = function (d) { return this.p.att === GE ? RANGE.X0 + d : this.W - RANGE.X0 - d; };
GameMap.prototype.genRange = function () {
  const { nx, ny, W, H, t } = this, s = this.p.seed, w1 = nx + 1, dep = x => this.p.att === GE ? x : W - x;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) this.vh[j * w1 + i] = .5 * fbm(i * CELL / 90, j * CELL / 90, s, 2) + 5 * smooth(1330, 1375, dep(i * CELL));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const D = dep((i + .5) * CELL); t[j * nx + i] = D > 1385 ? T.FOREST : D > 1330 && hash2(i, j, s) < .12 ? T.BRUSH : T.GRASS; }
  const rx = this.rx(-60), R = []; for (let y = -8; y <= H + 8; y += 8) R.push([rx, y]); this.addRoad(R, T.ROAD, 5);
  for (const q of RANGE.T) if (q[4] === 'bldg') {
    const brick = q[5] === 'brick', w = brick ? 2 : 1, h = brick ? 2 : 1, fl = brick ? 3 : 1, i = Math.floor(this.rx(q[1]) / CELL), j = Math.floor(H * q[2] / CELL), id = this.bld.length, hp = (brick ? 60 : 26) * w * h; let z = 0;
    this.bld.push({ id, i, j, w, h, fl, kind: q[5], hp, hp0: hp, dead: 0, x: (i + w / 2) * CELL, y: (j + h / 2) * CELL });
    for (let b = j; b <= j + h; b++) for (let a = i; a <= i + w; a++) z += this.vh[b * w1 + a] / ((w + 1) * (h + 1));
    for (let b = j; b <= j + h; b++) for (let a = i; a <= i + w; a++) this.vh[b * w1 + a] = z; this.bld[id].z = z;
    for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) { t[b * nx + a] = T.BLDG; this.b[b * nx + a] = id; }
  }
};

// ---- 배치: 쏘는 쪽은 사선에 한 줄로, 표적은 정해진 자리에
Commander.prototype.rangeUp = function () {
  const sim = this.sim, m = sim.map, us = sim.units.filter(u => u.s === this.s), out = this.s === GE ? 0 : Math.PI;
  if (this.s === sim.def) {
    let b = 0; us.forEach((u, i) => { const q = RANGE.T[i]; u.rk = q[4]; let x = m.rx(q[1]), y = m.H * q[2]; if (q[4] === 'bldg') { const B = m.bld[b++]; x = B.x; y = B.y; } sim.place(u, x, y, out + (q[3] ? Math.PI / 2 : 0)); if (q[4] === 'bldg') u.face = out; });
    return;
  }
  const wt = u => u.cls === 'veh' ? 16 : u.cls === 'gun' ? 18 : u.men.length > 5 ? 27 : 14, sum = us.reduce((a, u) => a + wt(u), 0), k = m.H * .92 / sum; let y = m.H * .04;
  for (const u of us) { const w = wt(u) * k, d = sim.D(u); sim.place(u, m.rx(d.mort ? -34 : d.hq || d.fo ? -14 : u.cls === 'veh' ? -8 : 0), y + w / 2, out); y += w; }
};

Object.assign(Sim.prototype, {
  // 표적은 버티고 서 있기만 한다. 맞으면 엎드리고 쓰러지지만 달아나거나 항복하지 않는다
  rangeStep(u) { u.sn = 0; u.mor = Math.max(u.mor, 60); if (u.orders.length) u.orders = []; this.updState(u); if (u.men.length && this.alive(u)) this.moveMen(u); },
  // 쏘는 쪽의 탄약은 떨어지지 않는다
  rangeFill() { for (const u of this.units) if (u.s !== this.rg) { const d = this.D(u); u.ap = u.ap0; u.he = u.he0; u.sa = u.sa0; u.smk = d.smk || 0; u.gren = d.gren || 0; u.atg = d.atg || 0; u.sat = d.sat || 0; } for (const b of this.batt) b.left = ARTY[b.k].n_; for (const w of this.wing) w.left = 1; },
  rangeStart() { const k = this.tick; for (this.tick = 0; this.tick < 120; this.tick += 10) for (const u of this.units) if (u.s !== this.rg) this.spot(u); this.tick = k; this.updC2(); this.updKnown(); },
  // 기록: n 쏜 총탄, h 맞힌 총탄, sn 쏜 포탄, sh 직접 맞힌 포탄
  tally(id, k, n = 1) { if (this.rg < 0 || !(id >= 0)) return; const u = this.units[id], r = u.rs || (u.rs = { n: 0, h: 0, sn: 0, sh: 0 }); r[k] += n; },
  // 표적과 지형, 다친 사수를 모두 새것으로 되돌린다. 쏘는 쪽은 지금 자리에 남는다
  rangeReset() {
    const c = Object.assign({}, this.cfg, { rs: (this.cfg.rs || 1) + 1 }), m = new Sim(c); for (const s of [0, 1]) new Commander(m, s).deploy();
    for (const u of this.units) { const q = m.units[u.id]; if (u.s === this.rg || u.st === ST.RIDE || !m.map.mv(m.map.ci(u.x, u.y), m.mvKind(q))) continue; m.place(q, u.x, u.y, u.h, u.f); q.arc = u.arc; q.hw = u.hw; }
    m.pl = this.pl; m.start(); return m;
  },
});
