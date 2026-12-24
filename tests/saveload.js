// 저장 후 불러온 전투가 원본과 똑같이 진행되는지 확인:  node tests/saveload.js [시나리오…]
const G = require('./battle.js');
let bad = 0;
for (const sc of G.SCENARIOS) { if (process.argv.length > 2 && !process.argv.includes(sc.id)) continue;
  const a = new G.Sim(Object.assign({}, sc, { rs: 2 })), C = [new G.Commander(a, 0), new G.Commander(a, 1)];
  C.forEach(c => c.deploy()); C.forEach(c => c.setup()); a.start(); C.forEach(c => c.think());
  for (let i = 0; i < 1500; i++) { a.step(); if (i % 600 === 599) C.forEach(c => c.think()); }
  const b = G.Sim.load(a.save()); for (let i = 0; i < 600; i++) { a.step(); b.step(); }
  const k = s => JSON.stringify(s.units.map(u => [u.x.toFixed(2), u.y.toFixed(2), u.st, u.sa, u.men.filter(m => m.ok).length]));
  const ok = k(a) === k(b); if (!ok) bad++; console.log(sc.id, ok ? 'OK' : '불일치');
}
process.exit(bad ? 1 : 0);
