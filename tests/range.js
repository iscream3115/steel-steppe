// 사격장 점검: 표적이 제자리에서 버티는가, 명령받은 부대만 쏘는가, 다시 세우면 새것인가, 저장이 맞는가:  node tests/range.js
const G = require('./battle.js'); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); };
for (let e = 0; e < 3; e++) for (const side of [0, 1]) {
  const m = new G.Sim(Object.assign(G.RANGE.cfg(side, e), { rs: 3 })), C = [0, 1].map(s => new G.Commander(m, s)); C.forEach(c => c.deploy()); m.start(); C.forEach(c => { c.setup(); c.think(); });
  const tg = m.units.filter(u => u.s === m.rg), sh = m.units.filter(u => u.s !== m.rg), p0 = tg.map(u => [u.x, u.y]), n = `${G.RANGE.E[e].y} ${side ? '소련군' : '독일군'} `;
  const off = sh.filter(u => !(u.y > 5 && u.y < m.map.H - 5)).length, near = sh.filter(u => Object.values(u.spots).filter(q => q.lv === 2).length < tg.length * .7).map(u => u.k); console.log(n, '사수', sh.length, '표적', tg.length, '밖', off, '덜 보임', near.join(' '));
  for (let i = 0; i < 300; i++) m.step(); ok(n + '명령 없이는 쏘지 않는다', !m.units.some(u => u.rs));
  const V = tg.filter(u => u.cls === 'veh'), I = tg.filter(u => u.cls !== 'veh'); sh.forEach((u, i) => { u.tf = { id: (u.cls === 'veh' || u.cls === 'gun' || m.D(u).at ? V[i % V.length] : I[i % I.length]).id }; });
  for (let i = 0; i < 1200; i++) m.step(); const b = G.Sim.load(m.save()); for (let i = 0; i < 300; i++) { m.step(); b.step(); }
  const k = s => JSON.stringify(s.units.map(u => [u.x.toFixed(2), u.st, u.rs, u.men.filter(q => q.ok).length])); ok(n + '저장', k(m) === k(b));
  ok(n + '표적은 제자리', tg.every((u, i) => u.x === p0[i][0] && u.y === p0[i][1])); ok(n + '표적은 쏘지 않는다', !tg.some(u => u.rs)); ok(n + '끝나지 않는다', !m.over && !tg.some(u => [G.ST.PANIC, G.ST.BROKEN, G.ST.SURR, G.ST.GONE].includes(u.st)));
  const dead = tg.filter(u => !m.alive(u)).length, idle = sh.filter(u => !u.rs && !m.D(u).mort).map(u => u.k); console.log('   쓰러진 표적', dead, '안 쏜 부대', idle.join(' '), '총탄', sh.reduce((a, u) => a + (u.rs ? u.rs.h : 0), 0) + '/' + sh.reduce((a, u) => a + (u.rs ? u.rs.n : 0), 0), '포탄', sh.reduce((a, u) => a + (u.rs ? u.rs.sh : 0), 0) + '/' + sh.reduce((a, u) => a + (u.rs ? u.rs.sn : 0), 0));
  const r = m.rangeReset(); ok(n + '다시 세우기', r.units.every(u => r.alive(u) && u.men.every(q => q.ok)) && r.t === 0); r.score();
}
process.exit(bad ? 1 : 0);
