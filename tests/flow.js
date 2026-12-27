// 작전 전투의 흐름: 옆 거점의 부대(near), 정한 시각에 오는 예비(late), 공격 그치기(stop):  node tests/flow.js
const G = require('./battle.js'), fs = require('fs'), { ST } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o)), dist = (a, b, c, d) => Math.hypot(a - c, b - d);
const D = 1 - O.att, A = O.att, make = o => { const s = new G.Sim(G.Sim.fromOrder(o)), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; }, run = (s, C, m) => { while (!s.over && s.t < m * 60 - 1) { C.forEach(c => c.think()); for (let i = 0; i < 600 && !s.over; i++) s.step(); s.events.length = 0; } };
// 수비대의 첫 부대를 베껴 옆 칸에 더한다
const add = (o, f, pos) => { const u = copy(o.units.find(u => u.s === D)), k = o.units.length; u.id = 'n' + k; Object.assign(u, f, { pos }); u.groups = u.groups.filter(g => g.u.length).slice(0, 4); for (const g of u.groups) { g.w = f.late ? 1 : 0; for (const e of g.u) e.id = 'n' + k + '_' + e.id; } o.units.push(u); return u; };
const C1 = [768, 256], C2 = [A ? 1280 : 256, 256], base = make(O)[0], sum = s => [s.value[D], s.w0[D], s.loss(D)].join();
{ // 옆 거점
  const o = copy(O); add(o, { near: 1 }, C1); add(o, { near: 1 }, C2); const [s, C] = make(o), N = s.units.filter(u => s.fixed(u)), at = new Map(N.map(u => [u.id, [u.x, u.y]])), ins = u => { const p = s.groups[u.g].pos; return Math.abs(u.x - p[0]) <= 256 && Math.abs(u.y - p[1]) <= 256; };
  ok(`자기 칸 안에 선다 (${N.length}개)`, N.length > 5 && N.every(u => u.st === ST.OK && ins(u))); ok('붕괴와 자리 셈에 넣지 않는다', sum(s) === sum(base)); ok('적이 온 쪽은 그대로다', [...s.from(A)].length === [...base.from(A)].length);
  ok('명령을 받지 않는다', N.every(u => !s.order(u, 'quick', 700, 700) && !u.orders.length)); ok('공격 쪽은 옆 거점이 있는 칸에 서지 않는다', s.units.filter(u => u.s === A && s.active(u)).every(u => N.every(q => dist(u.x, u.y, q.x, q.y) > 40)));
  const c = G.Sim.load(s.save()); ok('저장', c.fixed(c.units[N[0].id]) && c.loss(D) === s.loss(D)); run(s, C, 12);
  ok('자기 자리를 지킨다', N.every(u => !s.active(u) || u.mor < 60 || dist(u.x, u.y, ...at.get(u.id)) < 12)); ok('쏜다', N.some(u => u.shotT > 0)); const v = s.loss(D); for (const u of N) for (const m of u.men) m.ok = 0; ok('쓰러져도 수비대의 손실이 아니다', s.loss(D) === v);
  const [d] = make(o); d.wd = { s: D, t: 0, e: [0, D] }; const r = d.result(), R = new Map(r.units.map(u => [u.id, u])); ok('수비대가 물러나도 옆 거점은 남는다', d.units.filter(u => d.fixed(u)).every(u => R.get(u.oid).st === 'ok') && d.units.filter(u => u.s === D && !d.fixed(u) && d.active(u)).every(u => R.get(u.oid).st === 'out'));
}
{ // 정한 시각에 오는 예비
  const o = copy(O); add(o, { late: 5 }, C1); const [s, C] = make(o), L = s.units.filter(u => s.groups[u.g].rsv); ok('처음에는 없다', L.length && L.every(u => u.st === ST.OFF)); ok('처음부터 병력 셈에 든다', s.value[D] > base.value[D] && s.w0[D] === base.w0[D]); ok('아는 적에게 알리지 않는다', L.every(u => !s.known[A][u.id]));
  while (s.t < 298) s.step(); ok('시각 전에는 오지 않는다', L.every(u => u.st === ST.OFF)); s.step(); while (s.t < 301) s.step(); ok('5분에 자기 칸 쪽 가장자리로 온다', L.every(u => u.st === ST.OK && u.y < 40 && Math.abs(u.x - C1[0]) < 256)); C[D].think(); ok('온 뒤에는 예비로 쓴다', L.every(u => s.groups[u.g].df)); ok('저장', G.Sim.load(s.save()).groups.some(g => g.rsv && g.in));
  const [w] = make(o); w.wd = { s: D, t: 0, e: [0, D] }; w.objs[0].own = D; w.t = 200; w.waves(); ok('수비대가 물러나면 오지 않는다', w.units.filter(u => w.groups[u.g].rsv).every(u => u.arr >= 1e6)); ok('못 들어오면 never', w.result().units.filter(u => u.id[0] === 'n').every(u => u.st === 'never'));
}
{ // 공격 그치기
  const at = (me, f) => { const o = copy(O); o.stop = .5; o.me = me; const [s] = make(o); s.t = 300; if (f) f(s); s.stall(); return s; }, half = q => s => { const L = s.units.filter(u => u.s === A && s.active(u)).flatMap(u => u.men); L.forEach((m, i) => { m.ok = i / L.length < q ? 0 : 1; }); };
  ok('절반이 안 되면 계속한다', !at(D, half(.48)).over); const a = at(D, half(.55)); ok('절반을 잃으면 AI의 공격은 끝난다', a.over && a.over.halt && a.over.lose === A && a.objs[0].own === D); const r = a.result(); ok('결과에 적는다', r.stop === 1 && r.own === D && r.units.length === a.units.length);
  const p = at(A, half(.55)); ok('플레이어의 공격은 알리기만 한다', !p.over && p.halt.s === A && p.halt.n > p.halt.n0 / 2 && !p.result().stop); const h = JSON.stringify(p.halt); p.t = 400; p.stall(); ok('한 번만', JSON.stringify(p.halt) === h && G.Sim.load(p.save()).halt.s === A); p.over = { why: '', halt: 1 }; ok('플레이어가 그치면 수비 쪽 땅이다', p.result(A).own === D && p.result(A).stop === 1);
  ok('시작하자마자는 보지 않는다', !at(D, s => { half(.6)(s); s.t = 60; }).over); ok('목표를 차지했으면 그치지 않는다', !at(D, s => { half(.6)(s); s.objs[0].own = A; }).over); ok('달아난 부대도 센다', at(D, s => { for (const u of s.units) if (u.s === A && u.men.length) u.st = ST.PANIC; }).over);
  ok('목표 안에서 이미 더 많으면 그치지 않는다', !at(D, s => { half(.55)(s); const g = s.objs[0]; for (const u of s.units) if (u.s === A) { u.x = g.x; u.y = g.y; } else if (u.x) u.x = 5; }).over); const o = copy(O), [n] = make(o); n.t = 300; half(.9)(n); n.stall(); ok('명령서에 없으면 예전 그대로', !n.over && !n.halt);
  ok('물러나는 수비대 앞에서는 그치지 않는다', !at(D, s => { half(.6)(s); s.wd = { s: D, t: 290, e: [0, D] }; }).over);
}
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
