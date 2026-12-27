// 방어 시설: 철조망, 지뢰밭, 난 길, 아는 것, 저장과 결과 (js/obs.js, OBSTACLES.md):  node tests/obs.js
const G = require('./battle.js'), fs = require('fs'), { ST } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o)), dist = (a, b, c, d) => Math.hypot(a - c, b - d);
// 사격장처럼 빈 땅: 한 부대만 남기고 풀밭을 가로지르게 한다
const X = 400, Y = 400, lab = (k, obs, f) => { const o = copy(O); if (obs) o.obs = obs; const s = new G.Sim(G.Sim.fromOrder(o)); s.map.t.fill(0); s.map.b.fill(-1); s.map.bld.length = 0; const u = s.addUnit(1, k, s.groups.findIndex(g => g.s === 1), 2, 0); for (const q of s.units) if (q !== u) { q.st = ST.GONE; } s.place(u, X, Y - 40, Math.PI / 2); s.started = true; s.holes = []; if (s.obs) s.obsLay(); s.waves = () => {}; s.updObjs = () => {}; if (f) f(s, u); s.order(u, 'quick', X, Y + 60); return [s, u]; };
const go = (s, m, f) => { let n = 0; while (n++ < m * 600 && (s.units.at(-1).orders.length || n < 100)) { s.step(); if (f) f(); } return s.t; }, belt = (k, o = {}) => [{ id: 'a', k, s: 0, p: [[X - 90, Y], [X + 90, Y]], ...o }], dead = u => u.men.filter(m => !m.ok).length;
{ // 철조망
  const t0 = go(...[lab('s_sq41')[0], 5]), [s, u] = lab('s_sq41', belt('wire', { n: 3, kn: 1 })); const t1 = go(s, 6);
  ok(`세 줄이 분대를 늦춘다 (${t0.toFixed(0)}초 → ${t1.toFixed(0)}초)`, t1 - t0 > 15 && t1 - t0 < 60); ok('끝내 넘는다', u.y > Y + 50 && u.men.every(m => !m.ok || m.y > Y)); ok('저장', G.Sim.load(s.save()).obs[0].n === 3);
  const [a, b] = lab('t34b', belt('wire', { n: 3, kn: 1 })); go(a, 4); ok('전차는 눌러서 길을 낸다', b.y > Y + 50 && a.obs[0].gap.length === 1 && a.obs[0].gap[0].kn); ok('그 길은 3m', a.obs[0].gap[0].w === 3 && Math.abs(a.obs[0].gap[0].q - .5) < .1);
  const [c, d] = lab('ba64', belt('wire', { n: 3 })); go(c, 4); ok('바퀴차는 뚫지 못하고 돌아간다', c.obs[0].gap.length === 0 && (d.y < Y || c.t < 240)); ok('막히면 알게 된다', c.obs[0].kn === 1);
}
{ // 난 길
  const [s, u] = lab('s_sq41', belt('wire', { n: 4, kn: 1, gap: [{ q: .55, w: 1.5, s: 1, kn: 1 }] })); let side = 0, held = 0; const L = u.men.map(m => m.y < Y); go(s, 5, () => { u.men.forEach((m, i) => { if (m.wz > s.t) held++; const w = m.y < Y; if (w !== L[i]) { L[i] = w; side = Math.max(side, Math.abs(m.x - (X + 9))); } }); });
  ok(`병사들이 좁은 길로 지난다 (가장 벗어난 병사 ${side.toFixed(1)}m)`, side > 0 && side < 1.6 && !held); ok('분대도', u.y > Y + 50);
  const [a, b] = lab('t34b', belt('at', { d: 3, kn: 1, gap: [{ q: .3, w: 4, s: 1, kn: 1 }] })); go(a, 5); ok('전차가 지뢰밭의 길로 지난다', b.y > Y + 50 && !b.immob && !a.obs[0].hit);
  const [c, d] = lab('t34b', belt('at', { d: 3, gap: [{ q: .3, w: 4, s: 0, kn: 0 }] })); go(c, 5); ok('적이 비워 둔 길은 모른다', d.immob && c.obs[0].hit === 1);
}
{ // 지뢰
  let im = 0, ko = 0, h = 0, n = 0, sq = 0; for (let i = 0; i < 40; i++) { const f = s => { s.rng = new G.RNG(i * 7919 + 13); }, [s, u] = lab('t34b', belt('at', { d: 1 }), f); go(s, 3); if (u.immob) im++; if (u.st === ST.KO || u.st === ST.BURN) ko++; const [a, b] = lab('s_sq41', belt('ap', { d: .5 }), f); go(a, 5); n += b.men.length; h += dead(b); if (a.obs[0].hit) sq++; }
  ok(`대전차 지뢰 1m에 1개: 40대 가운데 ${im}대가 멈추고 ${ko}대가 부서진다 (셈 78%)`, im > 24 && im < 38 && ko <= 3); ok(`대인 지뢰 0.5개: 병사 ${n}명 가운데 ${h}명이 쓰러진다, 40개 분대 가운데 ${sq}개가 밟는다`, h / n > .04 && h / n < .3);
  const [s, u] = lab('s_sq41', belt('at', { d: 4 })); go(s, 4); ok('보병은 대전차 지뢰를 밟아도 괜찮다', !s.obs[0].hit && !dead(u)); const [a] = lab('t34b', belt('ap', { d: 4 })); go(a, 4); ok('전차는 대인 지뢰에 멈추지 않는다', !a.obs[0].hit);
  const [p, q] = lab('t34b', belt('at', { d: 4 })); ok('모르는 지뢰밭은 보여 주지도, 길에 드러내지도 않는다', !p.obsFor(1).length && p.obsFor(0).length === 1 && q.orders[0].path.every(e => Math.abs(e[0] - X) < 9)); go(p, 3); ok('밟으면 안다', p.obsFor(1).length === 1 && p.obs[0].pop.length === 1 && p.obs[0].left < 1);
  const r = p.result().obs[0]; ok('결과', r.id === 'a' && r.hit === 1 && r.kn === 1 && r.left < 1 && Array.isArray(r.gap)); const [e, g] = lab('s_sap', belt('ap', { d: 2 })); g.orders = []; e.order(g, 'move', X, Y - 18); go(e, 2); ok('천천히 다가간 공병은 찾아낸다', e.obs[0].kn === 1 && !e.obs[0].hit);
}
{ // 엔진이 놓는 자리와 저장
  const f = [[768, 256]], mk = () => { const o = copy(O); o.obs = [{ k: 'wire', s: 1 - O.att, front: f[0], n: 2 }, { k: 'ap', s: 1 - O.att, front: f[0], d: .5 }, { k: 'at', s: 1 - O.att, front: f[0], d: .5 }]; const s = new G.Sim(G.Sim.fromOrder(o)), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; }, [s, C] = mk(), g = s.objs[0], U = s.units.filter(u => u.s === 1 - O.att && u.cls === 'inf' && !u.post2 && s.active(u)), D = o => Math.min(...U.map(u => Math.abs(s.obsLoc(s.obsGeo().L.find(q => q.o === o), u.x, u.y).v)));
  ok('진지의 앞, 막을 쪽에 놓는다', s.obs.every(o => o.p && o.p.every(p => p[1] < g.y))); ok(`철조망, 대인, 대전차의 차례로 멀다 (${s.obs.map(o => D(o).toFixed(0)).join(', ')}m)`, D(s.obs[0]) > 22 && D(s.obs[0]) < 45 && D(s.obs[1]) > D(s.obs[0]) && D(s.obs[2]) > D(s.obs[1]));
  const run = (s, C, m) => { for (let q = 0; q < m && !s.over; q++) { C.forEach(c => c.think()); for (let i = 0; i < 600 && !s.over; i++) s.step(); s.events.length = 0; } }; run(s, C, 3); const js = s.save(), a = G.Sim.load(js), b = G.Sim.load(js); for (const q of [a, b]) for (let i = 0; i < 900; i++) q.step(); ok('불러온 두 전투가 똑같다', a.save() === b.save()); for (let i = 0; i < 900; i++) s.step(); ok('이어서 한 전투와도 똑같다', JSON.stringify(s.obs) === JSON.stringify(a.obs) && s.units.every((u, i) => Math.abs(u.x - a.units[i].x) < 1e-6));
}
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
