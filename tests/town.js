// 도시 전투의 엔진: 자료에 정한 자리의 건물(field.bld), 포위된 수비대(order.back), 새 교범 뒤 소련군 AI의 소대와 분대:  node tests/town.js
const G = require('./battle.js'), fs = require('fs'), { ST, T } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o)), dist = (a, b, c, d) => Math.hypot(a - c, b - d);
const D = 1 - O.att, make = (o, f) => { const s = new G.Sim(G.Sim.fromOrder(o)); if (f) f(s); const C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; }, town = o => { o.field.bld = []; for (let j = 0; j < 14; j++) for (let i = 0; i < 20; i++) o.field.bld.push({ x: 420 + i * 36, y: 520 + j * 36, w: i % 5 ? 8 : 24, h: i % 5 ? 8 : 16, fl: i % 5 ? 1 : 3, kind: i % 5 ? 'wood' : 'brick' }); return o; };
{ // 건물
  const o = town(copy(O)), B = o.field.bld; B.push({ x: 300, y: 300, w: 56, h: 24, fl: 3, kind: 'brick' }, { x: 300, y: 330, w: 16, h: 8, fl: 1, kind: 'wood', st: 1 }); const s = new G.Sim(G.Sim.fromOrder(o)), m = s.map;
  ok(`거의 모두 놓는다 (${m.bld.length}/${B.length - 1})`, m.bld.length >= B.length * .97); ok('정한 자리에서 두 칸 안이다', m.bld.every(b => B.some(q => Math.abs(q.x - b.x) <= 24 && Math.abs(q.y - b.y) <= 24 && q.fl === b.fl && q.kind === b.kind)));
  const b = m.bldAt(300, 300); ok('크기와 층수', b && b.w === 7 && b.h === 3 && b.fl === 3 && b.kind === 'brick'); ok('폐허', m.t.includes(T.RUBBLE)); ok('드나들 수 있다', m.bld.every(b => m.gates(b).length)); ok('길을 막지 않는다', m.roads.filter(r => r.w).every(r => r.pts.every(([x, y]) => x < 0 || y < 0 || x >= m.W || y >= m.H || !m.bldAt(x, y))));
  ok('겹치지 않는다', m.bld.every(b => { for (let j = b.j; j < b.j + b.h; j++) for (let i = b.i; i < b.i + b.w; i++) if (m.b[j * m.nx + i] !== b.id) return false; return true; }));
  const e = copy(O); e.field.bld = []; ok('빈 목록이면 집이 없다', !new G.Sim(G.Sim.fromOrder(e)).map.bld.length); ok('목록이 없으면 전처럼 마을을 채운다', new G.Sim(G.Sim.fromOrder(O)).map.bld.length > 10);
  // 벽 검사: 추려 본 결과가 하나씩 모두 본 결과와 같다
  let same = 1; const r = new G.RNG(5), all = (x0, y0, x1, y1) => { let q = null; for (const c of m.bld) { const L = m.bld; m.bld = [c]; m.box = null; const h = m.wall(x0, y0, 3, x1, y1, 3); m.bld = L; if (h && (!q || h[0] < q[0])) q = h; } m.box = null; return q; };
  for (let i = 0; i < 60; i++) { const p = [r.range(350, 1150), r.range(450, 1050), r.range(350, 1150), r.range(450, 1050)], z = [m.wall(p[0], p[1], 3, p[2], p[3], 3), all(...p)]; if (!!z[0] !== !!z[1] || z[0] && z[0][0] !== z[1][0]) same = 0; } ok('벽 검사', same);
}
{ // 물러날 곳
  const at = (back, pos) => { const o = copy(O); if (back) o.back = back; if (pos) for (const u of o.units) if (u.s !== D) u.pos = pos; return make(o); };
  const [n] = at(); ok('모르면 지금처럼', n.outs(D) === null && !n.ring(D)); const [r, C] = at([]); ok('빈 목록이면 포위', r.ring(D) && !r.ring(1 - D));
  const [w] = at([[768, 1280], [1280, 768]]); ok('적이 온 쪽은 물러날 곳에서 뺀다', JSON.stringify(w.outs(D)) === '[[1,1]]' && w.exit(D).join() === '1,1'); ok('물러날 곳이 모두 적이면 포위', at([[1280, 768]])[0].ring(D));
  const u = r.units.find(u => u.s === D && u.cls === 'inf' && r.active(u)), o = r.objs[0]; r.place(u, o.x - 200, o.y - 150); r.flee(u, 120); const e = r.lastPt(u); ok('포위되면 목표 쪽으로 달아난다', dist(e[0], e[1], o.x, o.y) < dist(u.x, u.y, o.x, o.y)); u.x = 4; u.st = ST.BROKEN; ok('포위되면 전장을 떠나지 못한다', !r.gone(u));
  const v = w.units.find(u => u.s === D && u.cls === 'inf' && w.active(u)); w.flee(v, 120); ok('길이 있으면 그쪽으로 달아난다', w.lastPt(v)[1] > v.y); v.y = w.map.H - 4; ok('그 가장자리에서 떠난다', w.gone(v));
  const k = G.ORD.wd[3]; G.ORD.wd[3] = 0; for (const s of [r, n]) { for (const u of s.units) if (u.s === D && u.men.length) u.men.forEach((m, i) => { if (i % 3) m.ok = 0; }); s.units.filter(u => u.s !== D && s.alive(u)).forEach(u => { s.known[D][u.id] = { x: u.x, y: u.y, lv: 3, seen: s.t, r: 0 }; }); } ok('포위되지 않은 수비대는 가망이 없으면 물러난다', new G.Commander(n, D).lost()); ok('포위된 수비대는 버틴다', !C[D].lost() && !r.wd); G.ORD.wd[3] = k;
  const q = r.units.filter(u => u.s === D && u.cls === 'inf')[1]; q.st = ST.OFF; r.arrive(q); ok('포위된 수비대의 뒤 물결은 목표 곁에서 나온다', q.st === ST.OK && dist(q.x, q.y, o.x, o.y) < 120); ok('저장', G.Sim.load(r.save()).ring(D));
}
{ // 양쪽에서 끼인 수비대: 뒤는 두 쪽 모두에서 먼 옆이다
  const o = copy(O), A = o.units.filter(u => u.s !== D); A[0].pos = [768, 256]; A[1].pos = [768, 1280]; const [s] = make(o), g = s.objs[0], m = s.units.filter(u => u.s === D && s.D(u).mort && s.D(u).mort !== 'm50g'); ok('남북에서 오면 박격포는 동서 옆에 선다', m.length && m.every(u => Math.abs(u.x - g.x) > Math.abs(u.y - g.y) * .7));
}
{ // 소대와 분대
  const late = o => { o.date = { y: 1942, m: 12, d: 14, p: 1 }; return o; }, L = s => s.groups.filter(g => g.s === 1 && g.u.some(i => G.PLT.of.has(s.units[i].k) && s.alive(s.units[i]))), near = s => { const m = s.map; for (const g of L(s)) for (const i of g.u) { const u = s.units[i]; if (s.active(u)) { u.x = 760; u.y = 760; } } };
  const [a, A] = make(town(late(copy(O)))); A[1].loose(); ok('트인 곳에서는 소대로 묶는다', L(a).filter(g => !g.sq).length > L(a).length / 2); near(a); A[1].loose(); ok('시가지에서는 분대로 푼다', L(a).every(g => g.sq)); for (const g of L(a)) for (const i of g.u) { a.units[i].x = 1500; a.units[i].y = 1500; } A[1].loose(); ok('시가지를 나오면 다시 묶는다', L(a).every(g => !g.sq));
  const [b, B] = make(town(copy(O))); near(b); B[1].loose(); ok('새 교범 전에는 풀지 않는다', L(b).every(g => !g.sq)); near(a); A[0].loose(); ok('다른 편 지휘관은 건드리지 않는다', L(a).every(g => !g.sq));
}
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
