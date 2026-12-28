// 거점의 모양: 참호, 교통호, 무기 자리, 엄폐호 (js/works.js, STRONGPOINTS.md):  node tests/works.js
const G = require('./battle.js'), fs = require('fs'), { ST, WKS, POSE } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o)), dist = (a, b, c, d) => Math.hypot(a - c, b - d), DF = 1 - O.att;
const mk = (works, round, f) => { const o = copy(O); o.dig = [1, 1]; for (const g of o.units.find(u => u.s === DF).groups) g.w = 0; if (works !== undefined) o.works = works; if (round) o.round = round; if (f) f(o); const s = new G.Sim(G.Sim.fromOrder(o)), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; };
const sig = s => JSON.stringify([s.rng.s, s.holes, s.units.map(u => [u.x, u.y, u.st, u.men.map(m => [m.x, m.y, m.ok])])]);
{ // 값이 없으면 전과 같다
  const [a, A] = mk(), [b, B] = mk(0); for (const [s, C] of [[a, A], [b, B]]) { C.forEach(c => c.think()); for (let i = 0; i < 600; i++) s.step(); } ok('등급이 없거나 0이면 아무것도 바뀌지 않는다', !a.works && !b.works && sig(a) === sig(b));
}
const big = o => { const U = o.units.find(u => u.s === DF); for (let i = 0; i < 6; i++) { const g = copy(U.groups[1]); for (const e of g.u) e.id += 'x' + i; U.groups.push(g); } }; // 예비가 있는 수비대
{ // 등급마다의 모양
  const [p] = mk(1), sq = p.units.filter(u => u.s === DF && u.k.includes('sq') && p.active(u) && !p.map.bldAt(u.x, u.y)), wide = u => { const R = u.men.map(m => (m.gx - u.x) * -Math.sin(u.h) + (m.gy - u.y) * Math.cos(u.h)); return Math.max(...R) - Math.min(...R); };
  ok(`1등급: 참호는 없고 분대가 30m 안에 있다 (${Math.max(...sq.map(wide)).toFixed(0)}m)`, !p.works.T.length && !p.works.D.length && sq.length && sq.every(u => wide(u) <= 31));
  const [s] = mk(2), W = s.works, F = W.T.filter(t => t.k === 'fire'), C = W.T.filter(t => t.k === 'comm'), len = t => s.wksGeo().L.find(g => g.t === t).len; ok(`2등급: 참호 ${F.length}, 교통호 ${C.length}, 엄폐호 ${W.D.length}`, F.length > 0 && C.length === W.D.length && W.D.length > 0);
  ok('엄폐호는 50~100m 뒤에 있고 교통호가 잇는다', C.every(t => { const d = W.D.find(d => d.id === t.b), f = F.find(f => f.id === t.a), e = t.p.at(-1), l = dist(...t.p[0], d.x, d.y); return e[0] === d.x && e[1] === d.y && f.p.some(q => dist(...q, ...t.p[0]) < .1) && l > 49 && l < 101; }));
  ok('건물이나 물에 파지 않는다', W.T.every(t => t.p.every(q => !s.wksBad(...q)))); ok('분대가 참호 안에 선다', s.units.filter(u => u.s === DF && u.men.some(m => m.cv === 1 && s.wksLoc(m.x, m.y, .9))).length >= F.length - 1); ok('무기 자리', W.N.some(n => n.k === 'mg') && W.N.some(n => n.k === 'at'));
  const nf = s => s.works.T.filter(t => t.k === 'fire').length, [q] = mk(3, 0, big), [r] = mk(3, 1, big); ok(`사방이면 예비도 참호를 받는다 (${nf(q)} → ${nf(r)})`, nf(r) > nf(q) && r.works.D.every(d => d.lv === 3)); const L = G.Sim.load(s.save()); ok('저장', JSON.stringify(L.works) === JSON.stringify(W) && L.wksGeo().S.length === s.wksGeo().S.length); ok('병력은 그대로', p.mcount === s.mcount && q.mcount === r.mcount);
}
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
