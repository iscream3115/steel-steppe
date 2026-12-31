// 시나리오의 땅이 실제 고도와 농지 몫을 따르고, 예전 저장 파일의 땅은 바뀌지 않는가 (js/land.js):  node tests/land.js
const G = require('./battle.js'), { T } = G; let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, sum = m => { let h = 0; for (const v of m.t) h = (h * 31 + v) >>> 0; for (const v of m.vh) h = (h * 31 + Math.round(v * 100)) >>> 0; return h; };
const R = m => { const h = Array.from(m.vh).sort((a, b) => a - b); return h[Math.floor(h.length * .975)] - h[Math.floor(h.length * .025)]; }, part = (m, ...k) => m.t.reduce((a, v) => a + k.includes(v), 0) / m.t.length, M = {};
for (const sc of G.SCENARIOS) { const s = new G.Sim({ ...sc, rs: 1 }); M[sc.id] = s.map; ok(`${sc.id}: 부대가 갈 수 있는 자리에 있다`, s.units.every(u => u.st === G.ST.OFF || isFinite(s.map.hAt(u.x, u.y)))); ok(`${sc.id}: 목표가 전장 안에 있다`, s.objs.length > 1 && s.objs.every(o => o.x > 0 && o.y > 0 && o.x < s.map.W && o.y < s.map.H)); }
ok(`헝가리 평원은 평평하고 툴라는 굴곡이 크다 (${R(M.s44h).toFixed(0)}m, ${R(M.s41t).toFixed(0)}m)`, R(M.s44h) < 8 && R(M.s41t) > 18);
ok(`쿠르스크 남부는 밭이 많고 숲이 적다 (숲 ${(part(M.s43z, T.FOREST) * 100).toFixed(0)}%)`, part(M.s43z, T.WHEAT, T.PLOW) > .4 && part(M.s43z, T.FOREST) < .12);
{ const sc = G.SCENARIOS.find(s => s.id === 's43z'), a = new G.Sim({ ...sc, rs: 1 }), b = G.Sim.load(a.save()), o = new G.Sim({ ...sc, rs: 1, mg: 2 }), q = G.Sim.load(o.save()); ok('저장하고 불러와도 같은 땅', sum(a.map) === sum(b.map)); ok('예전 판의 저장은 예전 땅', sum(o.map) === sum(q.map) && sum(o.map) !== sum(a.map) && !o.map.tint); }
console.log(bad ? `틀림: ${bad}` : 'OK   모두 맞다'); process.exit(bad ? 1 : 0);
