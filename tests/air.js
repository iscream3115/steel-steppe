// 항공지원 점검: 비행 경로, 떨어진 자리의 흩어짐, 피해, 저장:  node tests/air.js [반복] [0~3 기종, 4 저장. 없으면 모두]
const G = require('./battle.js'), N = +process.argv[2] || 12, only = process.argv[3]; let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); };
const dist = (u, x, y) => Math.hypot(u.x - x, u.y - y), med = a => a.sort((x, y) => x - y)[a.length >> 1];
const mk = (side, e, rs, wt) => { const m = new G.Sim(Object.assign(G.RANGE.cfg(side, e, wt), { rs })), C = [0, 1].map(s => new G.Commander(m, s)); C.forEach(c => c.deploy()); m.start(); m.events = []; return m; };
for (const [i, [side, e]] of [[0, 0], [1, 0], [0, 1], [1, 1]].entries()) {
  if (only !== undefined && +only !== i) continue;
  const k = G.RANGE.E[e].p[side][0], A = G.AIR[k], off = [], tm = []; let nb = 0, nr = 0, ng = 0, lo = 1e9, vh = 0, pit = 0; const R = [[0, 0, 0, 0], [0, 0, 0, 0]]; // 전차, 보병 표적일 때 각각 [판, 쓰러진 병사, 격파, 기동불능]
  for (let q = 1; q <= N; q++) {
    const m = mk(side, e, q), inf = q & 1, tx = m.map.rx(inf ? 300 : 300), ty = m.map.H * (inf ? .17 : .8), /* 홀수 판은 평지의 보병 분대, 짝수 판은 전차 */ ms = m.callAir(0, -1, tx, ty, 40, side ? Math.PI * .75 : Math.PI * .25); if (!ms) { ok('요청 ' + k, 0); break; }
    let t = 0; while (m.sky.length && t < 9000) { m.step(); t++; for (const p of m.airSnap()) { lo = Math.min(lo, p.z - m.airMap(p.x, p.y)); if (p.ph === 'dive') pit = Math.min(pit, p.p); } }
    if (t >= 9000) ok(k + ' 끝까지 돌아가지 않는다', 0); tm.push(t / 10);
    for (const v of m.events) if (v.k === 'bomb') { nb++; off.push(Math.hypot(v.x1 - tx, v.y1 - ty)); } else if (v.k === 'rkt') nr++; else if (v.k === 'strafe') ng++; else if (v.k === 'hit' && v.cal === 23) vh++;
    R[inf][0]++; for (const u of m.units) if (dist(u, tx, ty) < 150) { if (u.men.length) R[inf][1] += u.men.filter(x => !x.ok).length; else if (!m.alive(u)) R[inf][2]++; else if (u.immob) R[inf][3]++; }
  }
  console.log(`${A.n} (${k}): 폭탄 ${nb / N}발 중앙 오차 ${med(off).toFixed(0)}m 절반~90% ${off[Math.floor(off.length * .9)].toFixed(0)}m | 로켓 ${nr / N} 기총 ${(ng / N / 10).toFixed(1)}초 차량 명중 ${(vh / N).toFixed(1)} | 최저 ${lo.toFixed(0)}m 강하각 ${(-pit * 57.3).toFixed(0)}° | ${R.map((q, i) => (i ? '보병 표적: 병사 ' : '전차 표적: 병사 ') + (q[1] / q[0]).toFixed(1) + ' 격파 ' + (q[2] / q[0]).toFixed(1) + ' 기동불능 ' + (q[3] / q[0]).toFixed(1)).join(' / ')} | 임무 ${med(tm).toFixed(0)}초`);
  ok(k + ' 폭탄을 모두 떨어뜨린다', nb === N * A.num * A.ld.reduce((a, q) => a + q[1], 0)); ok(k + ' 땅에 부딪히지 않는다', lo > 25);
}
if (only === undefined || only === '4') { // 저장과 되살리기: 날고 있는 중에 저장해도 같은 결과
  const m = mk(1, 1, 3); m.callAir(0, -1, m.map.rx(500), 300, 60, Math.PI); for (let i = 0; i < 520; i++) m.step(); const b = G.Sim.load(m.save()); for (let i = 0; i < 1500; i++) { m.step(); b.step(); } ok('저장', JSON.stringify(m.airSnap()) === JSON.stringify(b.airSnap()) && m.rng.s === b.rng.s);
  const r = mk(0, 1, 1, 'rain'); ok('비가 오면 날지 못한다', !r.callAir(0, -1, 500, 300, 60, 0)); const c = mk(0, 1, 1); c.callAir(0, -1, 500, 300, 60, 0); c.cancelAir(0); ok('취소하면 출격이 돌아온다', c.wing[0].left === 1 && !c.sky.length);
}
process.exit(bad ? 1 : 0);
