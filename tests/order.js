// 작전이 넘긴 자료로 싸우고 결과를 돌려주는가 (js/order.js, OPERATIONS.md '주고받는 자료'):  node tests/order.js
const G = require('./battle.js'), fs = require('fs'), { ST } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o));
const make = o => { const s = new G.Sim(G.Sim.fromOrder(o)), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; }, run = (s, C, m) => { while (!s.over && s.t < m * 60) { C.forEach(c => c.think()); for (let i = 0; i < 600; i++) s.step(); s.events.length = 0; } };
const sent = o => new Map(o.units.flatMap(u => u.groups.flatMap(g => g.u.map(e => [e.id, { ...e, s: u.s, w: g.w }]))));
{
  const [s, C] = make(O), E = sent(O), M = s.map; ok('보낸 부대가 모두 있다', s.units.length === E.size && s.units.every(u => E.has(u.oid)));
  ok('병사와 무기가 명단대로', s.units.every(u => { const e = E.get(u.oid); return !e.men || e.men.length === u.men.length && e.men.every(m => u.men.some(q => q.no === m[0] && q.w === m[1])); }));
  const z = O.field.z, d = []; for (let j = 2; j < z.n - 2; j++) for (let i = 2; i < z.n - 2; i++) { const x = i / (z.n - 1) * M.W, y = j / (z.n - 1) * M.H; d.push(Math.abs(M.rawH(x, y) + M.z0 - z.m[j * z.n + i])); } d.sort((a, b) => a - b); ok(`고도가 자료와 맞다 (중앙 ${d[d.length >> 1].toFixed(1)}m)`, d[d.length >> 1] < 1.5);
  ok('길이 있다', O.field.road.every(r => r.p.filter(([x, y]) => x > 0 && y > 0 && x < M.W && y < M.H).every(([x, y]) => [G.T.ROAD, G.T.PAVED, G.T.BRIDGE].includes(M.type(x, y)))));
  ok('갈 수 있는 자리에 선다', s.units.every(u => u.st === ST.OFF || M.mv(M.ci(u.x, u.y), s.mvKind(u)))); ok('뒤 물결은 기다린다', s.units.every(u => (u.st === ST.OFF) === !!E.get(u.oid).w)); ok('진흙', s.ground === 'mud');
  run(s, C, 3); const b = G.Sim.load(s.save()); for (let i = 0; i < 300; i++) { s.step(); b.step(); } ok('저장', JSON.stringify(s.units) === JSON.stringify(b.units)); run(s, C, 45);
  const r = copy(s.result()), R = new Map(r.units.map(u => [u.id, u])); ok('결과: 부대가 하나도 빠지지 않는다', R.size === E.size && r.no === O.no && [-1, 0, 1].includes(r.own));
  ok('결과: 병사가 늘지 않고 싸우지 않은 부대는 그대로다', [...E.values()].every(e => { const q = R.get(e.id); return !e.men || q.men.every(m => e.men.some(n => n[0] === m[0])) && new Set(q.men.map(m => m[0])).size === q.men.length && (q.st !== 'never' || q.men.length === e.men.length); }));
  ok('결과: 탄약이 늘지 않는다', r.units.every(q => Object.values(q.ammo).every(v => v >= 0 && v <= E.get(q.id).ammo + .01))); ok('뒤 물결이 들어왔다', [...E.values()].some(e => e.w && R.get(e.id).st !== 'never')); ok('그만두면 상대가 차지한다', s.result(1).own === 0);
  { const g = s.objs[0], ov = s.over; g.cont = 1; g.own = 1; s.over = { why: '', lose: 0 }; const a = s.result().own; s.over = { why: '' }; ok('붕괴하면 상대가 차지하고, 시간이 다 되면 가리지 못한 것이다', a === 1 && s.result().own === -1); s.over = ov; }
}
{ // 옆에서 온 부대는 옆 가장자리에 서고, 정원에 못 미친 분대도 싸운다
  const o = copy(O); o.units[0].pos = [768, 256]; for (const g of o.units[0].groups) for (const e of g.u) if (e.men && e.men.length > 5) e.men.splice(1, 5); const [s, C] = make(o), L = s.units.filter(u => u.st !== ST.OFF && s.groups[u.g].op === o.units[0].id); ok('옆에서 공격', L.length > 5 && L.every(u => u.y < s.map.H * .2)); ok('줄어든 분대의 값', s.value[1] < make(O)[0].value[1]); run(s, C, 4); ok('NaN 없음', s.units.every(u => isFinite(u.x + u.y + u.supp + u.mor)));
}
process.exit(bad ? 1 : 0);
