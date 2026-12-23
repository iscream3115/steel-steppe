// 소리 짐작의 오차와 정체를 알아보는 데 걸리는 시간:  node tests/contact.js
const G = require('./battle.js'), med = a => a.sort((x, y) => x - y)[a.length >> 1];
function lab(rs, id) { const m = new G.Sim(Object.assign({}, G.SCENARIOS.find(x => x.id === id), { rs })); m.map.t.fill(0); m.map.b.fill(-1); m.map.fort.fill(0); m.map.hAt = () => 0; m.map.rawH = () => 0; m.map.ground = () => true; for (const q of m.units) q.st = 11; return m; }
const pick = (m, k, x) => { const u = m.units.find(q => q.k === k); u.st = 0; m.place(u, x, 320); u.men.forEach((q, i) => { q.x = x; q.y = 308 + i * 3; q.p = 0; }); return u; };
for (const [n, id, k, how] of [['소총 분대', 's41b', 's_sq41', 'sa'], ['대전차포', 's41b', 's_45', 'gun'], ['전차 엔진', 's41b', 't26', 'eng']]) for (const D of [150, 300, 500]) {
  const first = [], e1 = [], e10 = [], sh = [];
  for (let s = 1; s <= 30; s++) { const m = lab(s, id), u = pick(m, 'g_sq41', 100), e = pick(m, k, 100 + D); let t0 = 0, c = 0; for (let t = 1; t <= 90; t++) { m.t = t; if (how === 'eng') e.spd = 3; else if (t % 3 === 0) { e.shotT = t; if (how === 'gun') e.recT = t; } m.listen(u, e, D); const p = u.spots[e.id]; if (p) { const er = Math.hypot(p.x - e.x, p.y - e.y); if (!t0) { t0 = t; e1.push(er); } } if (t === 60 && p) { e10.push(Math.hypot(p.x - e.x, p.y - e.y)); sh.push(p.r); } } first.push(t0 || 999); }
  console.log(n.padEnd(8), D + 'm', '처음 들음', med(first) >= 999 ? '거의 못 들음' : med(first) + '초', e1.length ? `첫 오차 ${med(e1).toFixed(0)}m` : '', e10.length ? `1분 뒤 ${med(e10).toFixed(0)}m (화면의 원 ${med(sh).toFixed(0)}m)` : '');
}
for (const [n, id, w, k] of [['보병 → 달리는 T-26', 's41b', 'g_sq41', 't26'], ['보병 → 걷는 분대', 's41b', 'g_sq41', 's_sq41'], ['보병 → 쏘는 45mm 포', 's41b', 'g_sq41', 's_45']]) for (const D of [150, 300, 500, 700]) {
  const a = [], b = [], c = []; for (let s = 1; s <= 30; s++) { const m = lab(s, id), u = pick(m, w, 60), e = pick(m, k, 60 + D); let A = 300, B = 300, C = 300; for (let t = 1; t < 300; t++) { m.t = t; m.tick = t * 10; m._sm = m._vb = null; if (k === 's_45') { if (t % 5 === 0) e.shotT = e.recT = t; } else { e.spd = k === 't26' ? 5 : 1.4; e.men.forEach(q => q.v = 1.4); } m.spot(u); const p = u.spots[e.id]; if (p && p.lv === 2) { A = Math.min(A, t); if (p.q >= .35) B = Math.min(B, t); if (p.q >= 1) { C = t; break; } } } a.push(A); b.push(B); c.push(C); }
  console.log(n, D + 'm', `발견 ${med(a)}초 · 종류 ${med(b)}초 · 정체 ${med(c)}초`);
}
