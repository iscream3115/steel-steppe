// 병사들의 간격과 움직임을 잰다:  node tests/spacing.js s41b 3 [시작 시드] [분]
// 겹침: 같은 층의 가장 가까운 병사와 0.45m 안. 차체 속: 전차나 잔해, 포의 바닥 넓이 안에 선 시간. 옆걸음: 1.5m/s 넘게 움직이면서 몸이 60도 넘게 딴 쪽을 본 시간
const G = require('./battle.js'), id = process.argv[2] || 's41b', n = +process.argv[3] || 2, s0 = +process.argv[4] || 1, mins = +process.argv[5] || 12;
const TAU = Math.PI * 2, ad = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const R = { man: 0, own: 0, oth: 0, crew: 0, hull: 0, gun: 0, mv: 0, side: 0, far: 0 }, nn = [], nnm = [], turn = [], gap = []; let ms = 0, T = 0;
for (let q = s0; q < s0 + n; q++) {
  const m = new G.Sim(Object.assign({}, G.SCENARIOS.find(x => x.id === id), { rs: q })), C = [0, 1].map(i => new G.Commander(m, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); m.start();
  const prev = new Map(), st0 = new Map();
  for (let k = 0; k < mins && !m.over; k++) {
    C.forEach(c => c.think()); T++;
    for (let i = 0; i < 600; i++) {
      const a = performance.now(); m.step(); ms += performance.now() - a; m.events.length = 0;
      if (i % 5) continue;
      const L = [], B = [];
      for (const u of m.units) {
        if (u.st === G.ST.OFF || u.st === G.ST.RIDE || u.st === G.ST.GONE) continue;
        const d = G.UNITS[u.k]; if (u.cls !== 'inf' && d.dim) B.push({ u, c: Math.cos(u.h), s: Math.sin(u.h), l: d.dim[0] / 2, w: d.dim[1] / 2 });
        if (m.alive(u)) for (const o of u.men) if (o.ok && !o.sg) L.push([o, u]); // 차에 오르내리는 병사는 뺀다
      }
      L.sort((p, r) => p[0].x - r[0].x);
      for (let p = 0; p < L.length; p++) {
        const [o, u] = L[p]; let bd = 1e9, bu = null;
        for (const dir of [-1, 1]) for (let r = p + dir; r >= 0 && r < L.length; r += dir) { const e = L[r][0], dx = Math.abs(e.x - o.x); if (dx > bd || dx > 12) break; if (Math.abs((e.z || 0) - (o.z || 0)) > 1.5) continue; const D = Math.hypot(dx, e.y - o.y); if (D < bd) { bd = D; bu = L[r][1]; } }
        const crew = u.cls === 'gun' || G.UNITS[u.k].heavy, bl = m.map.bldAt(o.x, o.y); R.man++; if (bd < .45) crew && bu === u ? R.crew++ : bu === u ? R.own++ : R.oth++;
        if (!bl && !crew && bd < 1e9) { (o.v > .5 ? nnm : nn).push(bd); }
        for (const b of B) { if (b.u === u) continue; const x = o.x - b.u.x, y = o.y - b.u.y; if (Math.abs(x) > 6 || Math.abs(y) > 6) continue; if (Math.abs(x * b.c + y * b.s) < b.l - .1 && Math.abs(y * b.c - x * b.s) < b.w - .1) b.u.cls === 'gun' ? R.gun++ : R.hull++; }
        const pv = prev.get(o); if (pv && !bl) { const v = Math.hypot(o.x - pv[0], o.y - pv[1]) / .5; if (v > 1.5 && v < 8) { R.mv++; if (Math.abs(ad(o.h, Math.atan2(o.y - pv[1], o.x - pv[0]))) > 1.05) R.side++; } const w = Math.abs(ad(pv[2], o.h)) / .5; if (w > .3) turn.push(w); }
        prev.set(o, [o.x, o.y, o.h]);
        if (u.cls === 'inf' && !bl && u.spd > .1 && Math.hypot(o.x - u.x, o.y - u.y) > 45) R.far++;
      }
    }
  }
}
const pc = v => (100 * v / R.man).toFixed(2) + '%', med = (A, f = .5) => { A.sort((a, b) => a - b); return A.length ? A[Math.floor(A.length * f)].toFixed(2) : '-'; };
console.log(`${id} ${T}분 | 겹침 분대 안 ${pc(R.own)} 다른 분대 ${pc(R.oth)} 조원 ${pc(R.crew)} | 차체 속 ${pc(R.hull)} 포 속 ${pc(R.gun)} | 간격 멈춤 ${med(nn, .1)}/${med(nn)} 이동 ${med(nnm, .1)}/${med(nnm)}m | 옆걸음 ${(100 * R.side / (R.mv || 1)).toFixed(1)}% | 선회 ${(med(turn) * 57.3).toFixed(0)}/${(med(turn, .95) * 57.3).toFixed(0)}도/초 | 뒤처짐 ${pc(R.far)} | 1분 ${Math.round(ms / T)}ms`);
