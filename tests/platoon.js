// 소련군 소대 명령과 중대 공격 (js/platoon.js):  node tests/platoon.js
const G = require('./battle.js'), fs = require('fs'), { ST, SU, PLT } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), at = u => [u.x, u.y], flat = q => JSON.stringify(q, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => a[0] < b[0] ? -1 : 1)) : v);
// 적이 끼어들지 않게 독일군을 치운 전장. 소총소대 하나를 복사해 같은 부대의 네 소대로 만든다
const make = (np = 3, edit) => {
  const o = copy(O); let U = o.units.find(u => u.s === SU && u.groups.some(g => g.k === 'rifle' && g.u.length > 3)); const g0 = U.groups.find(g => g.k === 'rifle' && g.u.length > 3), hq = U.groups.find(g => g.k === 'hq'); let id = 9000;
  U.groups = [...(hq ? [hq] : []), ...Array.from({ length: np }, (_, i) => ({ ...copy(g0), no: i + 1, w: 0, u: copy(g0).u.map(e => ({ ...e, id: 'z' + id++ })) }))]; o.units = [U, ...o.units.filter(u => u.s !== SU)]; if (edit) edit(o);
  const s = new G.Sim(G.Sim.fromOrder(o)), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); s.start(); for (const u of s.units) if (u.s !== SU) { u.st = ST.GONE; u.orders = []; } s.over = null; return s;
}, rifles = s => s.groups.map((g, i) => i).filter(i => s.groups[i].s === SU && s.squads(i).length), step = (s, n) => { for (let i = 0; i < n * 10; i++) { s.step(); s.over = null; } }, plt = (s, i) => s.squads(i);
{
  const s = make(), R = rifles(s), u = plt(s, R[0])[1], B = s.bound(u); ok('분대를 누르면 본부가 앞장선 소대가 나온다', B && s.D(s.units[B[0]]).hq === 1 && B.length >= 4 && B.includes(u.id));
  ok('50mm 박격포와 중대 본부, 독일군은 따로', s.units.every(q => s.bound(q) === null || PLT.of.has(q.k) && q.s === SU) && s.units.filter(q => q.k === 's_m50' || q.k === 's_cohq').every(q => s.bound(q) === null));
  ok('돌입과 탑승은 소대로 내릴 수 없다', s.boundOrder(u, 'storm', 500, 500) === 'kind' && s.boundOrder(u, 'mount', 500, 500) === 'kind');
  const c0 = [0, 1].map(i => B.reduce((a, k) => a + at(s.units[k])[i], 0) / B.length), to = [768 + (768 - c0[0]) * .5, 768 + (768 - c0[1]) * .5].map((v, i) => c0[i] + (v - c0[i]) * .5);
  ok('소대 이동', s.boundOrder(u, 'quick', ...to) === '' && B.every(k => s.units[k].orders.length === 1)); ok('함께 일어선다', new Set(B.map(k => s.units[k].delay)).size === 1);
  const E = B.map(k => { const o = s.units[k].orders[0]; return [o.x, o.y]; }); let mn = 1e9, mx = 0; E.forEach((a, i) => E.forEach((b, j) => { if (i < j) mn = Math.min(mn, dist(a, b)); })); E.forEach(a => { mx = Math.max(mx, dist(a, to)); }); ok(`분대가 떨어져 선다 (가장 가까운 두 분대 ${mn.toFixed(0)}m, 가장 먼 분대 ${mx.toFixed(0)}m)`, mn >= 11 && mx < 90);
  const T = {}; let t = 0; while (B.some(k => s.units[k].orders.length) && t < 900) { step(s, 1); t++; for (const k of B) if (!s.units[k].orders.length && !T[k]) T[k] = t; } const V = Object.values(T); ok(`함께 도착한다 (${t}초, 차이 ${Math.max(...V) - Math.min(...V)}초)`, t < 900 && Math.max(...V) - Math.min(...V) <= 20);
  s.boundOrder(u, 'move', to[0] + 60, to[1]); s.boundOrder(u, 'move', to[0] + 120, to[1], { add: 1 }); ok('경유점 더하기', B.every(k => s.units[k].orders.length === 2));
  s.units[B[0]].st = ST.DEAD; const B2 = s.bound(u); ok('본부가 없어지면 선임 분대가 이끈다', B2 && B2.length === B.length - 1 && !s.D(s.units[B2[0]]).hq); step(s, 90); s.boundOrder(u, 'move', to[0], to[1]); ok('본부가 없으면 명령이 늦게 먹는다', s.units[B2[0]].delay >= PLT.late);
  const p = s.units[B2[1]]; p.st = ST.BROKEN; p.orders = []; s.boundOrder(u, 'move', to[0] + 80, to[1]); ok('패주한 분대는 소대에 남지만 명령을 받지 않는다', s.bound(u).includes(p.id) && !p.orders.length && s.units[B2[0]].orders.length === 1);
}
{ // 중대 공격
  const s = make(), R = rifles(s), u = plt(s, R[1])[0], C = s.coy(u); ok('한 중대의 세 소대', C && C.length === 3); const o = { x: s.objs[0].x, y: s.objs[0].y }, was = s.save(), P = s.coyPlan(C, o); ok('미리보기는 아무것도 바꾸지 않는다', s.save() === was && P.ps.length === 3 && P.min >= s.t + 60 && P.w === 270);
  const F = s.coyPlan(C, { ...o, form: 1 }), W = s.coyPlan(C, { ...o, swap: 1 }); ok('둘 앞, 하나 뒤', F.w === 180 && dist(F.ps[2].to, [o.x, o.y]) > 60 && dist(F.ps[2].to, [o.x, o.y]) < 100); ok('좌우 바꾸기', W.ps[0].g === P.ps[2].g && W.ps[2].g === P.ps[0].g);
  ok('소대가 하나면 안 된다', s.coyAttack([C[0]], { ...o, t: 1e3 }) === 'n'); ok('너무 이른 출발', s.coyAttack(C, { ...o, t: s.t + 10 }) === 'late' && !s.groups.some(g => g.co)); ok('공격 명령', s.coyAttack(C, { ...o, t: P.min }) === '' && C.every(i => s.groups[i].co));
  while (s.t < P.min - 2) step(s, 1); const L = C.map(i => plt(s, i).map(q => dist(at(q), P.ps.find(p => p.g === i).from))).flat(); ok(`출발 전에 출발선에 선다 (가장 먼 분대 ${Math.max(...L).toFixed(0)}m)`, Math.max(...L) < 75);
  const b = G.Sim.load(s.save()); ok('저장: 기다리는 중대 공격', C.every(i => { const q = b.groups[i].coy; return b.groups[i].co && q && q.t === P.min && q.x === o.x && q.P.length === 3 && q.plan.ps.length === 3; })); step(s, 20); step(b, 20); ok('출발하면 기다림이 지워진다', C.every(i => !s.groups[i].coy)); ok('저장한 전투도 똑같이 출발한다', flat(s.units) === flat(b.units) && C.every(i => plt(b, i).every(q => q.orders.length)));
  const d = G.Sim.load(s.save()); step(s, 40); step(d, 40); ok('저장: 나아가는 중', flat(s.units) === flat(d.units) && flat(s.groups) === flat(d.groups));
  const T = {}; let gap = 0; for (let t = 0; t < 1200 && C.some(i => plt(s, i).some(q => q.orders.length)); t++) { step(s, 1); const a = C.map(i => { const p = P.ps.find(p => p.g === i), L = plt(s, i), h = Math.atan2(p.to[1] - p.from[1], p.to[0] - p.from[0]); return L.reduce((z, q) => z + (q.x - p.to[0]) * Math.cos(h) + (q.y - p.to[1]) * Math.sin(h), 0) / L.length; }); gap = Math.max(gap, Math.max(...a) - Math.min(...a)); }
  ok(`소대끼리 나란히 나아간다 (가장 벌어졌을 때 ${gap.toFixed(0)}m)`, gap < 70); ok('다 가면 공격이 끝난다', (step(s, 3), !s.groups.some(g => g.co))); ok('목표에 닿는다', C.every(i => dist(at(plt(s, i)[0]), P.ps.find(p => p.g === i).to) < 70));
}
{ // 빠지기와 거두기, 넷인 중대, 다섯
  const s = make(4), C = s.coy(plt(s, rifles(s)[0])[0]), o = { x: s.objs[0].x, y: s.objs[0].y }; ok('넷이면 한 중대', C.length === 4); const F = s.coyPlan(C, { ...o, form: 1 }); ok('넷이면 둘 앞, 둘 뒤', F.w === 180 && F.ps.length === 4);
  s.coyAttack(C, { ...o, form: 1, t: F.min }); s.boundOrder(plt(s, C[0])[0], 'move', plt(s, C[0])[0].x, plt(s, C[0])[0].y); ok('따로 명령한 소대만 빠진다', !s.groups[C[0]].co && !s.groups[C[0]].coy && C.slice(1).every(i => s.groups[i].co && s.groups[i].coy.P.length === 3 && !s.groups[i].coy.P.includes(C[0]))); s.coyCancel(C); ok('거두기', !s.groups.some(g => g.co || g.coy) && plt(s, C[1]).every(q => !q.orders.length));
  const q = make(5), R = rifles(q); ok('다섯이면 셋과 둘', q.coy(plt(q, R[0])[0]).length === 3 && q.coy(plt(q, R[4])[0]).length === 2);
}
{ // 돌입한 분대는 건물 안에 있는 동안 따로, 나오라고 하면 소대로
  const s = make(), L = plt(s, rifles(s)[0]), u = L[1], b = s.map.bld.filter(b => !b.dead).sort((a, c) => dist([a.x, a.y], at(u)) - dist([c.x, c.y], at(u)))[0]; s.place(u, b.x - 30, b.y); ok('돌입 명령', s.order(u, 'storm', b.x, b.y)); ok('돌입하는 분대는 소대에서 떨어진다', s.bound(u) === null && s.bound(L[0]) && !s.bound(L[0]).includes(u.id));
  for (let t = 0; t < 240 && u.orders.length; t++) step(s, 1); ok('건물 안에서는 따로', s.map.bldAt(u.x, u.y) === b && s.bound(u) === null); const c = G.Sim.load(s.save()); ok('저장: 떨어진 분대', c.bound(c.units[u.id]) === null); s.boundOrder(L[0], 'move', L[0].x + 20, L[0].y); ok('소대 명령에 끌려 나오지 않는다', !u.orders.length);
  ok('밖으로 이동 명령', s.order(u, 'quick', b.x - 40, b.y) && s.bound(u) && s.bound(u).includes(u.id));
}
{ // 새 교범의 날짜, 시나리오에서는 꺼짐, 예전 저장
  const s = make(); ok('새 교범 전에는 분대로 풀 수 없다', s.unbind(rifles(s)[0], 1) === 'book'); const n = make(3, o => { o.date = { ...o.date, y: 1942, m: 11, d: 9 }; }), g = rifles(n)[0], u = plt(n, g)[1]; ok('새 교범 뒤에는 골라 쓴다', n.bound(u) && n.unbind(g, 1) === '' && n.bound(u) === null && n.unbind(g, 0) === '' && n.bound(u));
  ok('시나리오에서는 꺼져 있다', G.SCENARIOS.every(c => { const q = new G.Sim({ ...c, rs: 1 }); return !q.pltOn() && q.units.every(u => q.bound(u) === null && q.coy(u) === null); }));
}
{ // AI 소련군도 소대째 움직인다
  const s = new G.Sim(G.Sim.fromOrder(copy(O))), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); let n = 0, all = 0; for (let m = 0; m < 12 && !s.over; m++) { C.forEach(c => c.think()); for (const i of rifles(s)) { const L = plt(s, i).filter(u => u.st < ST.PANIC && u.supp <= 45), k = L.filter(u => u.orders.length).length; if (L.length > 1 && k) { all++; if (k === L.length) n++; } } for (let i = 0; i < 600; i++) s.step(); }
  ok(`AI: 움직이는 소대의 분대가 모두 함께 명령을 받는다 (${n}/${all})`, all > 10 && n / all > .75);
}
process.exit(bad ? 1 : 0);
