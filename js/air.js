'use strict';
// 항공지원. 요청하면 몇 분 뒤 편대가 전장 밖에서 날아와 정해 준 구역을 공격하고 돌아간다. 설계는 AIR.md, 화면과 소리는 js/airview.js
// sim.wing 부를 수 있는 편대 { s 진영, k 기종, left 남은 출격, busy }, sim.sky 진행 중인 임무 { w, s, k, x, y, r 구역, a 진입 방위, t1 도착 시각, st 0 대기 1 비행, pl 비행기 }
// z 땅 기준이 아닌 높이(m). v 는 m/s: cr 순항, dv 급강하 때. n 기수, zi 진입 높이, dp 강하각, rz 투하 높이, ld 폭탄 [이름, 발], ps 공격 횟수, sg 조준 오차 [옆, 앞뒤]
const AIR = {
  ju87b: { s: GE, n: 'Ju 87 B', y: [41, 42.4], kind: 'dive', num: 3, wait: [130, 210], cr: 78, dv: 150, zi: 2100, dp: 69 * DEG, rz: 480, ld: [['sc250', 1], ['sc50', 4]], ps: 1, sg: [18, 21], siren: 1, dim: [11.1, 13.8] },
  ju87d: { s: GE, n: 'Ju 87 D', y: [42.4, 45.4], kind: 'dive', num: 3, wait: [130, 210], cr: 84, dv: 155, zi: 2100, dp: 69 * DEG, rz: 500, ld: [['sc250', 1], ['sc50', 4]], ps: 1, sg: [18, 21], siren: 1, dim: [11.5, 13.8] },
  il2: { s: SU, n: 'Il-2', y: [41, 42.9], kind: 'low', num: 2, wait: [140, 240], cr: 102, dv: 118, zi: 470, dp: 24 * DEG, rz: 190, ld: [['fab100', 4]], rk: 8, ps: 3, sg: [18, 34], dim: [11.6, 14.6] },
  il2m: { s: SU, n: 'Il-2', y: [42.9, 45.4], kind: 'low', num: 2, wait: [140, 240], cr: 100, dv: 115, zi: 470, dp: 24 * DEG, rz: 190, ld: [['fab100', 4]], rk: 4, ps: 3, sg: [18, 34], dim: [11.6, 14.6] },
};
// 폭탄: he 폭약(TNT 환산 kg), cal 파편 세기를 정하는 지름(mm)
const BOMB = { sc50: { n: 'SC 50', he: 25, cal: 200 }, sc250: { n: 'SC 250', he: 130, cal: 368 }, fab100: { n: 'FAB-100', he: 70, cal: 267 } };
GUN.vya23 = { n: '23mm VYa', cal: 23, vel: 905, pen: [31, 24, 16, 10], he: .02, rl: .1, rng: 1200, disp: 1, auto: 1 };
const AG = 9.81, RS82 = { he: .36, cal: 82, v: 330 };
// 높이 h 에서 아래로 vz(양수)로 떨어진 것이 땅에 닿기까지
const fallT = (h, vz) => (Math.sqrt(vz * vz + 2 * AG * Math.max(0, h)) - vz) / AG;

Object.assign(Sim.prototype, {
  // 날 수 없는 날씨인가
  airOut() { return this.wx.rain || this.wx.snow || ['fog', 'night'].includes(this.cfg.weather) ? 1 : 0; },
  airMap(x, y) { return this.map.hAt(clamp(x, 1, this.map.W - 1), clamp(y, 1, this.map.H - 1)); },
  // 요청: x, y, r 공격 구역, a 비행기가 들어오는 쪽을 향한 방위(날아가는 방향)
  callAir(wi, obs, x, y, r, a) {
    const w = this.wing[wi], A = w && AIR[w.k]; if (!A || w.busy || w.left <= 0 || this.airOut()) return null;
    const o = obs >= 0 ? this.units[obs] : null, q = (o ? { 2: .8, 1: 1 }[this.D(o).fo] || 1.3 : 1.4) * (this.cfg.weather === 'clear' ? 1 : 1.25), T = this.rng.range(A.wait[0], A.wait[1]) * q;
    const m = { id: this.airN = (this.airN || 0) + 1, w: wi, s: w.s, k: w.k, x, y, r, a, obs, st: 0, t0: this.t, t1: +(this.t + (this.rg >= 0 ? 12 : this.started ? T : T * .6)).toFixed(1), est: Math.max(1, Math.round((A.wait[0] + A.wait[1]) / 2 * q / 60)), pl: [] };
    w.busy = 1; w.left--; this.sky.push(m); return m;
  },
  // 아직 오지 않았으면 물리고, 와 있으면 공격을 멈추고 돌아가게 한다
  cancelAir(wi) {
    const m = this.sky.find(q => q.w === wi); if (!m) return 0; if (!m.st) { this.sky = this.sky.filter(q => q !== m); this.wing[wi].busy = 0; this.wing[wi].left++; return 1; }
    for (const p of m.pl) if (p.ph !== 'out') { p.ld = []; p.rk = p.ps = 0; p.ph = p.ph === 'dive' ? 'pull' : 'out'; p.pt = this.t; } return 2;
  },
  updAir() {
    if (!this.sky.length) return;
    this.sky = this.sky.filter(m => {
      const A = AIR[m.k], w = this.wing[m.w];
      if (!m.st) {
        if (!m.wn && m.t1 - this.t < 45 && this.rg < 0) { m.wn = 1; this.ev('msg', { s: m.s, m: TR`${A.n} 편대: 곧 도착한다` }); }
        if (this.t < m.t1) return true; m.st = 1; this.airIn(m, A); this.ev('msg', { s: m.s, m: TR`${A.n} 편대: 표적 구역으로 진입` }); this.ev('msg', { s: 1 - m.s, m: TR('적기 접근!') });
      }
      for (const p of m.pl) this.airFly(p, m, A);
      m.pl = m.pl.filter(p => p.ph !== 'out' || p.x > -2600 && p.y > -2600 && p.x < this.map.W + 2600 && p.y < this.map.H + 2600);
      if (!m.dn && m.pl.every(p => p.ph === 'out')) { m.dn = 1; this.ev('msg', { s: m.s, m: TR`${A.n} 편대: 공격을 마치고 돌아간다` }); }
      if (m.pl.length) return true; w.busy = 0; return false;
    });
  },
  // 편대가 전장 밖에 나타난다. 앞뒤로 간격을 두고 비스듬히 늘어선다
  airIn(m, A) {
    const c = Math.cos(m.a), s = Math.sin(m.a), z0 = this.airMap(m.x, m.y), zi = z0 + A.zi * (this.cfg.weather === 'clear' || A.kind !== 'dive' ? 1 : .75);
    for (let i = 0; i < A.num; i++) {
      const D = 3200 + i * (A.kind === 'dive' ? 300 : 420), L = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 45;
      m.pl.push({ id: m.id * 8 + i, x: m.x - c * D - s * L, y: m.y - s * D + c * L, z: zi + i * 12, a: m.a, p: 0, b: 0, v: A.cr, wa: 0, wp: 0, ph: 'in', pt: this.t, ps: A.ps, ld: A.ld.flatMap(q => Array(q[1]).fill(q[0])), rk: A.rk || 0, sd: i & 1 ? 1 : -1 });
      this.airAim(m.pl[i], m, A);
    }
  },
  // 이번 공격에서 노릴 자리. 구역 안의 한 곳을 고르고 거기에 조준 오차가 붙는다
  airAim(p, m, A) {
    const r = this.rng, q = m.r * .75 * Math.sqrt(r.next()), g = r.range(0, TAU), k = this.cfg.weather === 'clear' ? 1 : 1.35, bomb = p.ld.length ? 1 : .4, u = r.gauss() * A.sg[1] * k * bomb, l = r.gauss() * A.sg[0] * k * bomb, c = Math.cos(m.a), s = Math.sin(m.a);
    p.tx = m.x + Math.cos(g) * q + c * u - s * l; p.ty = m.y + Math.sin(g) * q + s * u + c * l; p.nb = p.nr = 0;
  },
  // 기수와 방위를 원하는 쪽으로 돌리며 0.1초 날아간다. g 돌 때 버티는 하중
  airTurn(p, a, pt, v, g, roll) {
    const w = g * AG / p.v, k = DT * w * 2.2, wa = clamp(angDiff(p.a, a) * 1.4, -w, w) / Math.max(.3, Math.cos(p.p)), wp = clamp((pt - p.p) * 2, -w, w);
    p.wa += clamp(wa - p.wa, -k, k); p.wp += clamp(wp - p.wp, -k, k); p.a = angDiff(0, p.a + p.wa * DT); p.p += p.wp * DT; p.v += clamp(v - p.v, -9 * DT, 11 * DT);
    const b = roll ?? clamp(Math.atan(p.v * p.wa * Math.cos(p.p) / AG), -1.15, 1.15); p.b += clamp(b - p.b, -2.2 * DT, 2.2 * DT);
    const c = Math.cos(p.p) * p.v * DT; p.x += Math.cos(p.a) * c; p.y += Math.sin(p.a) * c; p.z += Math.sin(p.p) * p.v * DT;
  },
  airPh(p, ph) { p.ph = ph; p.pt = this.t; },
  airFly(p, m, A) {
    const gz = this.airMap(p.tx, p.ty), H = p.z - gz, dx = p.tx - p.x, dy = p.ty - p.y, D = Math.hypot(dx, dy), to = Math.atan2(dy, dx), dive = A.kind === 'dive', zi = gz + A.zi * (this.cfg.weather === 'clear' || !dive ? 1 : .75), lvl = z => clamp((z - p.z) / 260, -.3, .3);
    if (p.ph === 'in') {
      this.airTurn(p, to, lvl(zi), A.cr, 1.6); const R = p.v * p.v / ((dive ? 3.4 : 2) * AG), D0 = Math.max(0, H - R * (1 - Math.cos(A.dp))) / Math.tan(A.dp) + R * Math.sin(A.dp);
      if (D <= D0) { if (Math.abs(angDiff(p.a, to)) < .2 && D > D0 * .85) { this.airPh(p, 'dive'); if (A.siren) this.ev('siren', { x: p.tx, y: p.ty }); } else this.airPh(p, 'turn'); }
    } else if (p.ph === 'dive') {
      // 폭탄은 곧게 겨눈 자리보다 짧게 떨어지므로 그만큼 표적 너머를 보고 내려온다
      const bomb = p.ld.length > 0, vz = A.dv * Math.sin(A.dp), over = bomb ? A.rz / Math.tan(A.dp) - A.dv * Math.cos(A.dp) * fallT(A.rz, vz) : 0; if (bomb && !dive && p.dr === undefined && D - Math.cos(p.p) * p.v * fallT(H, -Math.sin(p.p) * p.v) < 22) p.dr = this.t;
      this.airTurn(p, to, Math.atan2(-H, D + over), A.dv, dive ? 3.4 : 2.2, dive && p.p > -.95 ? Math.PI * p.sd : dive ? 0 : undefined);
      if (dive && this.tick % 10 === 0) for (const u of this.units) if (this.alive(u)) { const q = dist2d(u.x, u.y, p.tx, p.ty); if (q < 320) this.addSupp(u, 3.2 * Math.exp(-q / 160)); } // 사이렌과 내리꽂히는 비행기
      const S = Math.hypot(D, H); if (!dive && S < 760 && S > 320 && Math.abs(angDiff(p.a, to)) < .06) { this.airGun(p, S); if (p.rk && p.ps < A.ps && S < 560) { this.airRkt(p, S); p.rk--; } }
      if (bomb ? dive ? H <= A.rz : H < 90 : S <= 330 || H < 110) { this.airPh(p, 'pull'); if (bomb) p.dr = this.t; }
      else if (D < 25 && !dive) this.airPh(p, 'pull');
    } else if (p.ph === 'pull') {
      this.airTurn(p, p.a, .2, dive ? 110 : A.cr, dive ? 5.2 : 4); if (p.p > .1) { if (--p.ps > 0) { this.airAim(p, m, A); this.airPh(p, 'turn'); } else this.airPh(p, 'out'); }
    } else if (p.ph === 'turn') { // 크게 돌아 같은 쪽에서 다시 들어간다
      const c = Math.cos(m.a), s = Math.sin(m.a), f = (p.x - p.tx) * c + (p.y - p.ty) * s, wx = p.tx - c * 1900 - s * 1300 * p.sd, wy = p.ty - s * 1900 + c * 1300 * p.sd; this.airTurn(p, Math.atan2(wy - p.y, wx - p.x), lvl(zi), A.cr, 1.7);
      if (f < -1700 || dist2d(p.x, p.y, wx, wy) < 350) this.airPh(p, 'in');
    } else this.airTurn(p, this.t - p.pt < 2.5 ? p.a : p.s1 ?? (p.s1 = m.s === GE ? Math.PI : 0), lvl(gz + 420), A.cr, 1.5);
    // 투하: 큰 폭탄부터. 급강하 때는 한꺼번에, 얕은 강하 때는 줄지어
    if (p.ld.length && p.dr !== undefined && this.t >= p.dr) { if (dive) { for (const k of p.ld) this.airDrop(p, k); p.ld = []; } else { this.airDrop(p, p.ld.shift()); p.dr = this.t + .25; if (!p.ld.length && p.ph === 'dive') this.airPh(p, 'pull'); } }
    if (!isFinite(p.x + p.y + p.z)) throw Error('air NaN');
  },
  // 땅에서 솟은 건물 지붕까지 셈해 떨어지는 자리를 정한다
  airDrop(p, k) {
    const B = BOMB[k], r = this.rng, vh = Math.cos(p.p) * p.v, vz = -Math.sin(p.p) * p.v, n = p.nb++, sp = k === 'sc50' ? ((n - 1) % 2 ? 1 : -1) * (3 + ((n - 1) >> 1) * 1.6) : 0, ox = -Math.sin(p.a) * sp, oy = Math.cos(p.a) * sp; let t = fallT(p.z - this.airMap(p.tx, p.ty), vz), x, y;
    for (let i = 0; i < 3; i++) { x = p.x + ox + Math.cos(p.a) * vh * t; y = p.y + oy + Math.sin(p.a) * vh * t; const b = this.map.bldAt(x, y); t = fallT(p.z - this.airMap(x, y) - (b && !b.dead ? b.fl * 2.5 : 0), vz); }
    const e = p.v * t * .008; x += r.gauss() * e; y += r.gauss() * e; const q = { kind: 'bomb', b: k, x0: +(p.x + ox).toFixed(1), y0: +(p.y + oy).toFixed(1), z0: +(p.z - 1).toFixed(1), x1: +x.toFixed(2), y1: +y.toFixed(2), z1: +this.airMap(x, y).toFixed(1), vz: +vz.toFixed(1), t0: this.t, t1: +(this.t + t).toFixed(2) };
    this.proj.push(q); this.ev('bomb', { b: k, p: p.id, x0: q.x0, y0: q.y0, z0: q.z0, x1: q.x1, y1: q.y1, z1: q.z1, vz: q.vz, d: +t.toFixed(2) });
  },
  // 겨눈 자리에 흩어짐을 더한 땅의 한 점. ml 산포 (밀)
  airHit(p, S, ml, off) { const r = this.rng, e = Math.max(.12, -p.p), f = off + r.gauss() * S * ml * .001 / Math.sin(e), l = r.gauss() * S * ml * .001; return [p.tx + Math.cos(p.a) * f - Math.sin(p.a) * l, p.ty + Math.sin(p.a) * f + Math.cos(p.a) * l]; },
  airRkt(p, S) { const [x, y] = this.airHit(p, S, 11, 0), d = S / RS82.v; this.proj.push({ kind: 'rkt', x1: x, y1: y, t1: +(this.t + d).toFixed(2) }); this.ev('rkt', { p: p.id, x0: p.x, y0: p.y, z0: p.z, x1: +x.toFixed(1), y1: +y.toFixed(1), z1: +this.airMap(x, y).toFixed(1), d: +d.toFixed(2) }); },
  // 기총 0.1초분: 23mm 두 발(하나는 철갑, 하나는 고폭)과 7.62mm 여섯 발. 앞에서 표적을 지나 뒤로 훑는다
  airGun(p, S) {
    const off = lerp(26, -26, clamp((S - 330) / 430, 0, 1)), L = [], tn = Math.tan(Math.max(.12, -p.p)), c = Math.cos(p.a), s = Math.sin(p.a), M = this.map, r = this.rng;
    for (let i = 0; i < 8; i++) {
      const [x, y] = this.airHit(p, S, i < 2 ? 2.6 : 3.4, off); L.push(+x.toFixed(1), +y.toFixed(1)); if (x < 0 || y < 0 || x > M.W || y > M.H) continue; let stop = 0;
      for (const u of this.units) {
        if (!this.alive(u) && !this.ext(u) || dist2d(u.x, u.y, x, y) > (u.sh === undefined ? 45 : 135)) continue;
        if (u.cls === 'veh') { // 땅에 닿기 전에 차체에 걸리는가
          const dx = x - u.x, dy = y - u.y, f = dx * c + dy * s, lt = -dx * s + dy * c; if (i > 1 || stop || Math.abs(lt) > 4 || f < -5 || f > 12) continue;
          if (this.impact({ src: -1, s: 1 - u.s, g: 'vya23', am: i ? 'he' : 'ap', a: p.a, sl: -tn, dz: f * tn, lt, d: S, x0: p.x, y0: p.y, x1: x, y1: y }, GUN.vya23, u)) stop = 1; continue;
        }
        if (dist2d(u.x, u.y, x, y) < 16) this.addSupp(u, .8);
        for (let j = 0; j < u.men.length; j++) {
          const m = u.men[j]; if (!m.ok || stop || m.du === 2) continue; const dx = m.x - x, dy = m.y - y, B = MBODY[this.eff(m)] || MBODY[0], z = -(dx * c + dy * s) * tn; if (Math.abs(-dx * s + dy * c) > B[0] || z < B[1] - .3 || z > B[2]) continue;
          if (M.inB(m.x, m.y) && !r.chance(.12) || (m.tn || m.cv === 1 && m.v < .3) && r.chance(.5) || M.type(m.x, m.y) === T.FOREST && r.chance(.3)) continue; this.shotAt(u, j, -1, 1, p.a + Math.PI); if (!this.active(u)) break;
        }
      }
      if (i === 1 && !stop) this.blast(x, y, GUN.vya23.he, 23, -1);
    }
    this.ev('strafe', { p: p.id, x: p.x, y: p.y, z: p.z, L });
  },
  // 화면에 넘길 비행기들의 상태
  airSnap() { const L = []; for (const m of this.sky) for (const p of m.pl) L.push({ id: p.id, k: m.k, s: m.s, x: p.x, y: p.y, z: p.z, a: p.a, p: p.p, b: p.b, v: p.v, ph: p.ph, ld: p.ld.length, rk: p.rk }); return L; },
});
