// 보병 화기의 명중률과 전차포의 초탄 명중률:  node tests/accuracy.js
const G = require('./battle.js');
function lab(sc, rs) { const m = new G.Sim(Object.assign({}, G.SCENARIOS.find(x => x.id === sc), { rs })); m.map.t.fill(0); m.map.b.fill(-1); m.map.bld = []; m.map.W = 4000; m.map.fort.fill(0); m.map.hAt = () => 0; m.map.rawH = () => 0; m.map.ground = () => true; return m; }
const Y = 320, X = 100;
function inf(sc, uk, ek, w, D, p) { // 실제로 보이는 분대원 셋을 겨누어 쏜다. 100발당 명중
  const m = lab(sc, 7), u = m.units.find(q => q.k === uk), e = m.units.find(q => q.k === ek); for (const q of m.units) if (q !== u && q !== e) q.st = 11;
  u.xp = 1; m.place(u, X, Y, 0); m.place(e, X + D, Y, Math.PI); u.spots = { [e.id]: { lv: 2, seen: m.t, vt: m.t, first: 0, los: 1, m: { 0: m.t, 1: m.t, 2: m.t } } };
  e.men.forEach((q, i) => { q.x = X + D + (i % 2) * 2; q.y = Y + (i - 4) * 3; q.p = p; q.cv = 0; q.ok = 1; }); let h = 0, n = 0; m.shotAt = () => { h++; }; m.addSupp = () => {};
  const a = u.men[0]; a.x = X; a.y = Y; a.p = 2; a.w = w; const s = G.SA[w]; while (n < 6000) { u.sa = 9999; u.supp = 0; m.burst(u, a, w, e, D, 1, s.b); n += s.b; } m.events.length = 0; return (h / n * 100).toFixed(1);
}
function gun(sc, uk, ek, D, xp, o = {}) { // 정지한 전차가 전면을 보인 전차에 쏘는 첫 발과 넷째 발
  const m = lab(sc, 7), U = G.UNITS[uk], u = m.units.find(q => q.cls === 'veh' && q.s === U.s), e = m.units.find(q => q.cls === 'veh' && q.s !== U.s); u.k = uk; e.k = ek; u.xp = xp; m.place(u, X, Y, 0); m.place(e, X + D, Y, Math.PI); if (o.hd) m.map.ground = () => false;
  const f = K => { let h = 0; for (let i = 0; i < 1500; i++) for (let k = 0; k <= K; k++) { u.shots = k; u.supp = o.supp || 0; e.spd = o.spd || 0; e.h = o.spd ? Math.PI / 2 : Math.PI; m.proj = []; m.shell(u, U.gun, e, e, 'ap', false); if (k === K && m.proj[0].hit >= 0) h++; m.events.length = 0; } return Math.round(h / 15); }; return f(0) + '/' + f(3);
}
if (process.argv[2] !== 'gun') for (const [sc, uk, ek, w] of [['s41b', 'g_sq41', 's_sq41', 'k98'], ['s41b', 'g_sq41', 's_sq41', 'mg34'], ['s41b', 'g_sq41', 's_sq41', 'mp40'], ['s41b', 's_sq41', 'g_sq41', 'mosin'], ['s41b', 's_sq41', 'g_sq41', 'dp28'], ['s41b', 's_sq41', 'g_sq41', 'ppsh']])
  console.log(G.SA[w].n.padEnd(16), '100발당 명중 (선/엎드린)', [50, 100, 200, 300].map(D => `${D}m ${inf(sc, uk, ek, w, D, 0)}/${inf(sc, uk, ek, w, D, 3)}`).join('  '));
if (process.argv[2] !== 'inf') for (const [sc, a, b] of [['s41b', 't34a', 'pz3j'], ['s41b', 'pz3j', 't34a'], ['s41b', 'pz4g', 't34a'], ['s41b', 'tiger', 't34b'], ['s41b', 't3485', 'panther'], ['s41b', 't26', 'pz3j']])
  console.log(`${G.UNITS[a].n} → ${G.UNITS[b].n}`.padEnd(30), '첫 발/넷째 발 %', [300, 500, 800, 1000, 1500].map(D => `${D}m ${gun(sc, a, b, D, 2)}`).join('  '), '| 신병 500m', gun(sc, a, b, 500, 1), '| 움직이는 표적 500m', gun(sc, a, b, 500, 2, { spd: 6 }), '| 차체 은폐 500m', gun(sc, a, b, 500, 2, { hd: 1 }));
