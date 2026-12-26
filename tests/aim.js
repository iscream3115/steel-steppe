// 총이 보는 쪽과 탄이 나가는 쪽이 같은가, 무기를 제대로 넘겨받는가:  node tests/aim.js [시나리오id] [시드]
const G = require('./battle.js'), id = process.argv[2] || 's41t', sd = +process.argv[3] || 1; let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); };
const ad = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI, HV = { hmg34: 1, hmg42: 1, maxim: 1 };
{ // 전투 한 판: 거치 기관총, 박격포, 소총
  const s = new G.Sim(Object.assign({}, G.SCENARIOS.find(q => q.id === id), { rs: sd })), C = [0, 1].map(q => new G.Commander(s, q)), B = { '거치 기관총': [], '박격포': [], '소총·기관단총 (멈춰서)': [] }; C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start();
  for (let i = 0; i < 9000 && !s.over; i++) {
    if (i % 600 === 0) C.forEach(c => c.think()); s.step();
    for (const e of s.events) { const u = s.units[e.u]; if (e.k === 'sa' && e.i >= 0) { const m = u.men[e.i], a = Math.atan2(e.b[1] - e.y, e.b[0] - e.x); if (HV[e.w]) B['거치 기관총'].push(ad(s.map.bldAt(u.x, u.y) ? m.h : u.h + u.tur, a)); else if (m.v < .3) B['소총·기관단총 (멈춰서)'].push(ad(m.h, a)); } else if (e.k === 'mortar') { const p = s.proj.filter(q => q.src === e.u && q.t0 === e.t).pop(); if (p) B['박격포'].push(ad(e.a, Math.atan2(p.y1 - e.y, p.x1 - e.x))); } } s.events.length = 0;
  }
  for (const k in B) { const L = B[k].sort((a, b) => a - b), q = f => L[Math.min(L.length - 1, L.length * f | 0)]; if (L.length) { console.log(`   ${k}: ${L.length}번, 어긋남 중앙 ${q(.5).toFixed(1)}° 90% ${q(.9).toFixed(1)}°`); ok(`${k} 방향`, q(.5) < 10 && (k[0] === '소' || q(.9) < 20)); } }
}
{ // 넘겨받기: 기관총 사수가 쓰러지면 다음 사람이 자리로 가서 쏜다
  const s = new G.Sim(Object.assign(G.RANGE.cfg(0, 0), { rs: 3 })), C = [0, 1].map(q => new G.Commander(s, q)); C.forEach(c => c.deploy()); s.start(); const T = s.units.filter(u => u.s === s.rg && u.cls === 'inf')[3]; // 400m. 박격포 최소 사거리 밖
  for (const k of ['g_mg', 'g_m81']) {
    const u = s.units.find(q => q.k === k); u.tf = { id: T.id }; u.h += 2; const shots = () => { const n = s.events.filter(e => e.u === u.id && (e.k === 'mortar' || HV[e.w])).length; s.events.length = 0; return n; };
    for (let i = 0; i < 200; i++) s.step(); ok(`${k} 뒤돌아 있다가 돌려서 쏜다`, shots() > 0); const w = u.men[0].w; s.casualty(u, 0, -1); s.step(); const m = u.men.find(q => q.ok); if (k === 'g_mg') ok('기관총이 다음 사람에게', m.w === w && u.men[0].w !== w && m.wh.length === 1);
    shots(); for (let i = 0; i < 200; i++) s.step(); u.tf = u.tf || { id: T.id }; for (let i = 0; i < 100; i++) s.step(); ok(`${k} 이어받아 쏜다`, shots() > 0 && Math.hypot(m.x - u.x, m.y - u.y) < .7);
    u.men.forEach((q, i) => s.casualty(u, i, -1)); ok(`${k} 모두 쓰러지면 무기가 남는다`, !!u.we && Math.hypot(u.we[1] - u.x, u.we[2] - u.y) < 1); ok(`${k} 저장`, JSON.stringify(G.Sim.load(s.save()).units[u.id].we) === JSON.stringify(u.we));
  }
}
process.exit(bad ? 1 : 0);
