// 한 분대가 본 적이 옆 소대 분대에 전해지는 데 걸리는 시간:  node tests/relay.js
const G = require('./battle.js');
function run(name, D, cut) {
  const T = []; for (let s = 1; s <= 10; s++) {
    const m = new G.Sim(Object.assign({}, G.SCENARIOS.find(x => x.id === 's41b'), { rs: s })); m.map.t.fill(0); m.map.b.fill(-1); m.map.hAt = () => 0; m.map.rawH = () => 0;
    const co = m.units.find(u => u.k === 'g_cohq'), gs = m.groups.filter(g => g.s === 0 && m.units[g.u[0]].k === 'g_hq').slice(0, 2), h = gs.map(g => m.units[g.u[0]]), q = gs.map(g => m.units[g.u[1]]), e = m.units.find(u => u.s === 1);
    for (const u of m.units) if (![co, ...h, ...q, e].includes(u)) u.st = 11;
    const Y = 320, put = (u, x, y) => { u.st = 0; m.place(u, x, y); u.spots = {}; }; put(co, 60, Y); put(h[0], 60 + D, Y - D); put(h[1], 60 + D, Y + D); put(q[0], 100 + D, Y - D - 40); put(q[1], 100 + D, Y + D + 40); put(e, 700, Y); e.spots = {};
    if (cut) { h[1].st = G.ST.GONE; } let t = 0; for (; t < 400; t += 2) { m.t = t; m._sm = m._vb = null; q[0].spots[e.id] = { lv: 2, seen: t, first: 0, x: 700, y: Y, los: 1, q: 1 }; m.updC2(); if (q[1].spots[e.id]) break; } T.push(t);
  } T.sort((a, b) => a - b); console.log(name, T[5] >= 400 ? '전해지지 않음' : T[5] + '초');
}
run('본부가 40m 안 (육성)', 40, 0); run('본부가 130m (수신호)', 90, 0); run('본부가 210m (전령)', 148, 0); run('옆 소대가 본부를 잃고 멀리 있음', 260, 1); run('옆 소대가 본부를 잃고 중대 본부 근처', 90, 1);
