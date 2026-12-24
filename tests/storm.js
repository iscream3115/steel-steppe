// 건물 돌입을 여러 조건으로 잰다:  node tests/storm.js [공격 부대] [수비 부대] [횟수] [출발 거리 m] [남은 수비병] [층]
// 제압: 수비가 얼마나 눌린 채로 맞는가. 결과는 건물 확보 비율과 양쪽 사상, 걸린 시간
const G = require('./battle.js'), ak = process.argv[2] || 'g_pio', dk = process.argv[3] || 's_guard', N = +process.argv[4] || 30, sc = 's42s', D0 = +process.argv[5] || 14, DN = +process.argv[6] || 99, FL = +process.argv[7] || 0;
const S0 = G.UNITS[ak].s;
for (const fl of FL ? [FL] : [2, 3]) for (const [nm, sup, gr] of [['눌리지 않은 수비', 0, 1], ['제압된 수비', 60, 1], ['제압, 수류탄 없음', 60, 0], ['빈 건물', -1, 1]]) {
  let win = 0, al = 0, dl = 0, tm = 0, sur = 0, ph = {}, lo = {}, un = 0;
  for (let q = 0; q < N; q++) {
    const m = new G.Sim(Object.assign({}, G.SCENARIOS.find(x => x.id === sc), { rs: q + 1 })); new G.Commander(m, 0).deploy(); new G.Commander(m, 1).deploy(); m.start();
    const B = m.map.bld.filter(b => b.kind === 'brick' && b.fl === fl && b.w * b.h > 1), b = B[q % B.length], u = m.units.find(v => v.k === ak) || Object.assign(m.units.find(v => v.s === S0 && v.cls === 'inf' && v.men.length > 7)), d = m.units.find(v => v.s === 1 - S0 && (v.k === dk || v.cls === 'inf' && v.men.length > 7));
    for (const v of m.units) if (v !== u && v !== d) { v.st = G.ST.OFF; v.arr = 99999; } if (sup < 0) { d.st = G.ST.OFF; d.arr = 99999; }
    const gt = m.map.gates(b)[0], a = gt.a; let x = b.x + Math.cos(a) * (b.w * 4 + D0), y = b.y + Math.sin(a) * (b.h * 4 + D0); x = Math.max(8, Math.min(m.map.W - 8, x)); y = Math.max(8, Math.min(m.map.H - 8, y)); m.place(u, x, y, a + Math.PI); m.place(d, b.x, b.y, a); u.c2 = d.c2 = 1; if (!gr) u.gren = 0; d.men.forEach((z, k) => { if (k >= DN) z.ok = 0; }); const D9 = d.men.filter(z => !z.ok).length;
    if (!m.order(u, 'storm', b.x, b.y)) { un++; continue; } let i = 0; const seen = {}, A0 = () => u.men.filter(z => !z.ok).length;
    for (; i < 2400; i++) { if (sup > 0 && !(u.as && u.as.ph > 2)) d.supp = Math.max(d.supp, sup); m.step(); if (u.as && !seen[u.as.ph]) { seen[u.as.ph] = 1; lo[u.as.ph] = (lo[u.as.ph] || 0) + A0(); } m.events.length = 0; if (!m.alive(u) || u.st > 1 || !u.orders.length) break; }
    for (const k in seen) ph[k] = (ph[k] || 0) + 1; const ok = m.alive(u) && u.st < 2 && !m.foes(b, u.s).length && m.map.inB(u.x, u.y) === b; win += ok; al += u.men.filter(z => !z.ok).length; dl += d.men.filter(z => !z.ok).length - D9; sur += d.st === G.ST.SURR; tm += i / 10;
  }
  const n = N - un; console.log(`${fl}층 ${nm}: 확보 ${Math.round(100 * win / n)}% 공격측 사상 ${(al / n).toFixed(1)} 수비측 사상 ${(dl / n).toFixed(1)} 항복 ${sur} 시간 ${Math.round(tm / n)}초 | 단계별 도달:그때까지 사상 ${Object.keys(ph).map(k => k + ' ' + ph[k] + ':' + (lo[k] / ph[k]).toFixed(1)).join(', ')}${un ? ' 불가 ' + un : ''}`);
}
