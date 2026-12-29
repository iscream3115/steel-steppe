'use strict';
// 차량에 타고 내리기. 병사마다 제 자리로 걸어가 기어오르고, 뛰어내려 흩어진다
// u.car 탄 차량, u.bd 1 오르는 중 -1 내리는 중, m.sl 자리 번호, m.sg 0 걸어가는 중 1 오르는 중 2 앉음 3 뛰어내리는 중, m.rp 그 동작의 진행
const SEAT = {};
// 차종별 자리 [앞, 높이, 오른쪽, 몸이 향하는 쪽, 무릎앉기, 오르내리는 곳 앞, 오른쪽]. 전차는 장갑 모델의 윗면을 재서 정한다
function seats(k) {
  if (SEAT[k]) return SEAT[k]; const d = UNITS[k], [L, W] = d.dim, S = [];
  if (d.pax) { for (let i = 0; i < d.pax; i++) { const z = (i & 1 ? 1 : -1) * (d.kind === 'ht' ? .44 : .62); S.push([-.15 - (i >> 1) * .52, d.kind === 'ht' ? 1.12 : .8, z, i & 1 ? -1.57 : 1.57, 0, -L / 2 - .75, i & 1 ? .5 : -.5]); } return SEAT[k] = S; }
  if (d.cls !== 'veh' || d.open || d.kind !== 'tank' && d.kind !== 'spg') return SEAT[k] = S;
  const P = vehModel(k).piv, top = (x, z) => { const h = vehRay(k, [x, 9, z], [0, -1, 0], 0)[0]; return h ? [9 - h.t, h.part] : null; };
  // 전투실이나 포탑이 솟은 곳은 앉지 못한다. 뒤에서부터 가운데 줄을 훑어 그 뒷벽을 찾는다
  let x0 = -L / 2, yd = 0; for (let x = -L / 2 + .5; x < L / 2; x += .1) { const t = top(x, .3); if (!t) continue; if (x < -L / 2 + 1.1) yd = Math.max(yd, t[0]); if (t[1] || t[0] > yd + .4) break; x0 = x; } if (d.kind === 'spg') x0 = Math.min(x0, 0);
  const lim = d.kind === 'spg' ? x0 - .1 : Math.max(x0, P[0] + .5), add = s => { if (!S.some(q => Math.hypot(q[0] - s[0], q[2] - s[2]) < .55)) S.push(s); };
  const flat = (x, z, e) => { const a = top(x, z), b = top(x - e, z), c = top(x + e, z); return a && b && c && !a[1] && !b[1] && !c[1] && Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]) < .3 && a[0] > .6 && a[0] < 2 ? Math.max(a[0], b[0], c[0]) : 0; };
  for (const x of [x0 - .3, x0 - 1]) if (x > -L / 2 + .45) for (const z of [-.36, .36]) { const y = flat(x, z, .15); if (y) add([x, y, z, 0, 1, -L / 2 - .75, z]); } // 포탑 뒤
  const side = (x, s) => { for (const q of [.55, .4, .24]) { const z = s * (W / 2 - q), y = flat(x, z, .16), e = top(x, s * (W / 2 - q + .34)); if (!y || top(x, z - s * .2)?.[1] || e && y - e[0] < .18 && q > .24) continue; add([x, y, z, s * 1.57, 0, x, s * (W / 2 + .75)]); return; } };
  for (let x = -L / 2 + .55; x <= lim; x += .64) for (const s of [-1, 1]) side(x, s);
  { const y = flat(-L / 2 + .42, 0, .12); if (y) add([-L / 2 + .42, y, 0, Math.PI, 0, -L / 2 - .75, 0]); }
  return SEAT[k] = S.slice(0, L < 5 || W < 2.5 ? 6 : L < 6.3 ? 11 : 13);
}
Object.assign(Sim.prototype, {
  paxCap(u) { return u.cls === 'veh' ? seats(u.k).length : 0; },
  canMount(p, c) { return p.cls === 'inf' && c.cls === 'veh' && p.s === c.s && this.alive(c) && !p.bd && c.pax.reduce((a, i) => a + this.nOK(this.units[i]), 0) + this.nOK(p) <= this.paxCap(c); },
  // 차체 밖에 드러난 채 타고 있는 부대인가
  ext(u) { return u.st === ST.RIDE && !this.D(this.units[u.car]).pax; },
  riders(c) { const L = []; if (!this.D(c).pax) for (const id of c.pax) for (const m of this.units[id].men) if (m.ok && m.sg === 2) L.push(m); return L; },
  // 차체 좌표 → 전장 [x, y, 그 자리 땅에서의 높이]
  onHull(c, x, y, z) { const M = this.map, [f, n, r] = hullBasis(M, c.x, c.y, c.h), X = c.x + f[0] * x + n[0] * y + r[0] * z, Y = c.y + f[2] * x + n[2] * y + r[2] * z; return [X, Y, M.hAt(c.x, c.y) + f[1] * x + n[1] * y + r[1] * z - M.hAt(X, Y)]; },
  // 자리를 나눈다. 가까운 자리부터 채운다
  allot(u, c) {
    const Q = seats(c.k), used = new Set(); for (const id of c.pax) if (id !== u.id) for (const m of this.units[id].men) if (m.ok && m.sl !== undefined) used.add(m.sl);
    const F = Q.map((s, i) => i).filter(i => !used.has(i)).slice(0, this.nOK(u)), G = F.map(i => this.onHull(c, Q[i][5], 0, Q[i][6])), men = u.men.filter(m => m.ok); if (F.length < men.length) return false;
    for (const m of men) { let b = 0, bd = 1e9; F.forEach((s, j) => { if (s < 0) return; const v = dist2d(m.x ?? u.x, m.y ?? u.y, G[j][0], G[j][1]) + j * .15; if (v < bd) { bd = v; b = j; } }); m.sl = F[b]; F[b] = -1; m.sg = 0; m.rp = 0; } return true;
  },
  // 걸어가 오르기 시작한다. now: 배치 단계에서는 바로 앉는다
  mount(u, c, now) {
    if (!this.canMount(u, c) || !this.allot(u, c)) return false; c.pax.push(u.id); u.car = c.id; u.orders = []; u.spd = 0; u.tf = null; delete u.as; for (const m of u.men) { delete m.tr; delete m.dr; }
    if (now) { for (const m of u.men) if (m.ok) m.sg = 2; this.aboard(u); this.rideOn(u); } else { u.bd = 1; u.bT = this.t; } return true;
  },
  aboard(u) { const c = this.units[u.car]; u.st = ST.RIDE; u.bd = 0; u.spd = 0; u.x = c.x; u.y = c.y; u.vt = u.it = -1; u.wb = -1; u.dep = 0; u.gs = 0; },
  // 탄 채로 간다
  rideOn(u) { const c = this.units[u.car]; u.x = c.x; u.y = c.y; u.h = c.h; u.supp = Math.max(0, u.supp - DT * 3); this.settleDown(u, DT * 3); this.tire(u, -VIGOR.rest); for (const m of u.men) if (m.ok) this.sit(c, m); },
  sit(c, m) { const s = seats(c.k)[m.sl], p = this.onHull(c, s[0], s[1], s[2]); m.x = p[0]; m.y = p[1]; m.z = p[2]; m.h = c.h + s[3]; m.v = 0; m.p = POSE.RIDE; m.cv = 0; },
  // 모두 내리게 한다. hard: 차가 달리고 있어도 뛰어내린다
  dismount(c, hard) {
    for (const id of c.pax.slice()) { const p = this.units[id]; if (this.started) this.alight(p, hard); else { this.offCar(p); p.st = ST.OK; const a = c.h + Math.PI + this.rng.range(-.8, .8); this.place(p, clamp(c.x + Math.cos(a) * 7, 2, this.map.W - 2), clamp(c.y + Math.sin(a) * 7, 2, this.map.H - 2), c.h); p.dep = 0; } }
  },
  alight(u, hard) {
    if (u.bd === -1) { if (hard) u.bh = 1; return; } const c = this.units[u.car], M = this.map; let k = 0; if (u.st === ST.RIDE) { u.st = ST.OK; u.orders = []; u.vt = u.it = -1; }
    u.bd = -1; u.bT = this.t; u.bh = hard ? 1 : 0; u.gs = 0; u.trl = []; u.wb = -1; u.face = null; u.delay = 0; u.spd = 0; u.dep = 0;
    for (const m of u.men) if (m.ok) { if (m.sg) { m.jd = +(k++ * .1 + this.rng.range(.1, hard ? .6 : 1)).toFixed(2); m.gx = m.x; m.gy = m.y; } else { delete m.sg; delete m.sl; } }
    // 적의 반대쪽, 모르면 차 뒤로 모인다
    let e = null, bd = 1e9; for (const id in c.spots) { const q = c.spots[id], D = dist2d(q.x, q.y, c.x, c.y); if (D < bd) { bd = D; e = q; } } const a0 = e ? Math.atan2(c.y - e.y, c.x - e.x) : c.h + Math.PI;
    for (const da of [0, .7, -.7, 1.4, -1.4, 2.2, -2.2, 3.1]) { const x = c.x + Math.cos(a0 + da) * 8, y = c.y + Math.sin(a0 + da) * 8; if (x > 3 && y > 3 && x < M.W - 3 && y < M.H - 3 && M.mv(M.ci(x, y), 'inf') && !M.bldAt(x, y)) { u.x = x; u.y = y; u.f = 0; break; } }
    u.h = e ? a0 + Math.PI : c.h;
  },
  offCar(u) { const c = this.units[u.car]; if (c) c.pax = c.pax.filter(i => i !== u.id); u.car = -1; u.bd = 0; for (const m of u.men) { delete m.sl; delete m.sg; delete m.rp; delete m.js; delete m.jd; if (m.z && !this.map.inB(m.x, m.y)) m.z = 0; } },
  // 뛰어내릴 땅. 제 쪽, 뒤, 반대쪽 순서로 빈 곳을 찾는다
  landing(c, m) { const s = seats(c.k)[m.sl], [L, W] = this.D(c).dim, M = this.map, Q = [[s[5], s[6]], [-L / 2 - 1, s[2]], [s[0], -Math.sign(s[2] || 1) * (W / 2 + 1)], [L / 2 + 1, s[2]]]; for (const [x, z] of Q) { const p = this.onHull(c, x * (Math.abs(x) > L / 2 ? 1.12 : 1), 0, z * (Math.abs(z) > W / 2 ? 1.25 : 1)); if (p[0] > 1 && p[1] > 1 && p[0] < M.W - 1 && p[1] < M.H - 1 && M.mv(M.ci(p[0], p[1]), 'inf') && !M.bldAt(p[0], p[1])) return p; } return this.onHull(c, s[5], 0, s[6]); },
  // 타고 내리는 동작 한 걸음
  boardStep(u) {
    const c = this.units[u.car], Q = seats(c.k), box = !!this.D(c).pax, r = this.rng;
    if (u.bd === 1 && (!this.alive(c) || u.orders.length || u.st !== ST.OK || u.supp > 45 || !box && (c.vt >= 0 || c.tf) || this.t - u.bT > 50)) { if (this.t - u.bT > 50) this.txt(u, TR('차에 오르지 못했다'), 1); this.alight(u, 0); }
    let left = 0; for (const m of u.men) {
      if (!m.ok || m.sg === undefined) continue; left++; const s = Q[m.sl];
      if (m.sg === 0) { // 오르는 곳에 닿으면, 앞사람이 다 오른 뒤에 매달린다
        const p = this.onHull(c, s[5], 0, s[6]); m.bx = p[0]; m.by = p[1]; if (c.spd < .3 && !(m.wu > this.t) && dist2d(m.x, m.y, p[0], p[1]) < .55 && !c.pax.some(id => this.units[id].men.some(q => q.ok && q.sg === 1 && q.rp < (box ? .6 : .8) && Math.hypot(Q[q.sl][5] - s[5], Q[q.sl][6] - s[6]) < .5))) { m.sg = 1; m.rp = 0; m.v = 0; }
      } else if (m.sg === 1) { // 먼저 몸을 끌어올리고, 그다음 자리로 옮긴다
        if (u.bd < 0) { m.sg = 3; m.rp = 0; const p = this.landing(c, m); m.js = [m.x, m.y, m.z, p[0], p[1]]; continue; }
        m.rp += DT / (box ? 1.5 : 2.6 - u.xp * .15) * (m.wl ? .7 : 1); const t = Math.min(1, m.rp), a = smooth(.45, 1, t), b = smooth(0, .12, t) * Math.min(1, .5 / Math.max(.5, Math.hypot(s[0] - s[5], s[2] - s[6]))), p = this.onHull(c, lerp(lerp(s[5], s[0], b), s[0], a), s[1] * smooth(0, .72, t), lerp(lerp(s[6], s[2], b), s[2], a)); const h = Math.atan2(s[2] - s[6], s[0] - s[5]) + c.h;
        m.x = p[0]; m.y = p[1]; m.z = Math.max(0, p[2]); m.h += clamp(angDiff(m.h, t < .8 ? h : c.h + s[3]), -6 * DT, 6 * DT); m.p = POSE.CLIMB; m.v = 0; m.mvT = this.t; if (t >= 1) { m.sg = 2; m.rp = 0; this.sit(c, m); }
      } else if (m.sg === 2) {
        this.sit(c, m); if (u.bd < 0 && (m.jd -= DT) <= 0 && (c.spd < 3.2 || u.bh || !this.alive(c))) { const p = this.landing(c, m), T = .55, cs = Math.cos(c.h) * c.spd * (c.back ? -T : T), sn = Math.sin(c.h) * c.spd * (c.back ? -T : T); m.sg = 3; m.rp = 0; m.js = [m.x, m.y, m.z, p[0] + cs * .7, p[1] + sn * .7]; m.jv = c.spd; }
      } else { // 뛰어내린다. 달리는 차에서는 다칠 수 있다
        m.rp += DT / .55; const t = Math.min(1, m.rp), J = m.js; m.x = lerp(J[0], J[3], t); m.y = lerp(J[1], J[4], t); m.z = Math.max(0, J[2] * (1 - t * t) + .35 * t * (1 - t)); m.p = POSE.JUMP; m.mvT = this.t; const a = Math.atan2(J[4] - J[1], J[3] - J[0]); m.h += clamp(angDiff(m.h, a), -8 * DT, 8 * DT); m.a = m.h;
        if (t >= 1) { m.z = 0; m.v = 1.4; delete m.js; delete m.sg; delete m.sl; delete m.rp; delete m.jd; if (m.jv > 4 && !m.wl && r.chance((m.jv - 4) * .035)) { m.wl = 'leg'; m.w0 = this.t; m.wu = +(this.t + r.range(5, 11)).toFixed(1); m.cd = Math.max(m.cd, m.wu - this.t); } delete m.jv; left--; }
      }
    }
    if (u.bd === 1) { if (!u.men.some(m => m.ok && m.sg !== 2)) this.aboard(u); } else if (!left) this.offCar(u);
  },
  // 총격이나 포격, 피격에 놀라 뛰어내린다
  scatter(c, v) { if (this.D(c).pax) return; for (const id of c.pax) { const p = this.units[id]; if (this.active(p)) this.addSupp(p, v); } this.dismount(c, 1); },
  // 타고 있던 병사가 쓰러지면 차 옆으로 떨어진다
  tumble(u, m) { const c = this.units[u.car]; if (!c || !m.sg) { delete m.sg; delete m.sl; return; } const p = m.js ? [m.js[3], m.js[4]] : this.landing(c, m); m.x = p[0]; m.y = p[1]; m.z = 0; for (const k of ['sg', 'sl', 'rp', 'js', 'jd', 'jv']) delete m[k]; },
  killPax(c, p) { for (const id of c.pax.slice()) { const q = this.units[id]; q.men.forEach((m, i) => { if (m.ok && m.sg && this.rng.chance(p)) this.casualty(q, i, -1); }); if (this.active(q)) { this.addSupp(q, 75); this.alight(q, 1); } } },
});
