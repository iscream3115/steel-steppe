// 분대가 사격과 포격 속에서 얼마나 버티는가: 1분 손실, 3분 손실, 절반을 잃는 시간:  node tests/survive.js [판 수]
const G = require(process.env.ROOT ? process.env.ROOT + '/tests/battle.js' : './battle.js'), N = +process.argv[2] || 30, { ST, T } = G, med = L => L.sort((a, b) => a - b)[L.length >> 1];
function run(where, by, seed) {
  const m = new G.Sim(Object.assign(G.RANGE.cfg(0, 0), { rs: seed })), C = [0, 1].map(s => new G.Commander(m, s)); C.forEach(c => c.deploy()); m.start();
  const tg = m.units.filter(u => u.s === m.rg && u.cls === 'inf' && u.x > 320 && u.men.length > 6), brick = m.map.bld.find(b => b.kind === 'brick'), e = where === '건물' ? tg.find(u => m.map.bldAt(u.x, u.y) === brick) : where === '참호' ? tg.find(u => u.men.some(q => q.cv === 1) || m.map.fort[m.map.ci(u.x, u.y)]) : tg.find(u => !m.map.bldAt(u.x, u.y) && !m.map.fort[m.map.ci(u.x, u.y)]);
  if (where === '숲') { const M = m.map; for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) M.t[M.ci(e.x + a * 8, e.y + b * 8)] = T.FOREST; e.gs = 0; }
  for (const u of m.units) if (u !== e) u.st = ST.GONE; const L = [];
  if (by !== '포격') for (const k of by === '기관총' ? ['g_mg'] : ['g_sq41']) { const u = m.units.find(q => q.k === k); u.st = ST.OK; const d = where === '숲' ? 90 : 200; m.place(u, e.x - d, e.y, 0); u.gs = 0; u.dep = 1; L.push(u); }
  let half = 300, one = 0, three = 0; const n0 = e.men.length, r = m.rng;
  for (let i = 0; i < 3000; i++) {
    for (const u of L) { u.sa = 5000; u.gren = 0; u.tf = { id: e.id }; } if (by === '포격' && i % 80 === 40 && i < 1200) { const a = r.range(0, 6.28), q = 30 * Math.sqrt(r.next()); m.blast(e.x + Math.cos(a) * q, e.y + Math.sin(a) * q, .5, 81, -1); }
    m.step(); m.events.length = 0; const lost = n0 - e.men.filter(q => q.ok).length; if (i === 599) one = lost; if (i === 1799) three = lost; if (half === 300 && lost * 2 >= n0) half = i / 10; if (i > 1799 && half < 300) break;
  }
  return [one, three, half];
}
const A = f => f.reduce((a, b) => a + b, 0) / f.length; let S = 0;
for (const by of ['소총 분대', '기관총', '포격']) for (const w of ['평지', '숲', '참호', '건물']) { if (process.argv[3] && by !== process.argv[3]) continue; const R = []; for (let s = 1; s <= N; s++) R.push(run(w, by, s)); const h = med(R.map(q => q[2])); S += A(R.map(q => q[1])); console.log(by.padEnd(6), w, '1분', A(R.map(q => q[0])).toFixed(2), '3분', A(R.map(q => q[1])).toFixed(2), '절반', h >= 300 ? '5분 넘게' : h.toFixed(0) + '초'); }
