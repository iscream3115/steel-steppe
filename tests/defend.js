// 수비 AI가 진지를 지키고, 적이 오는 쪽을 보고, 예비를 뚫린 곳에만 보내는가 (js/defend.js):  node tests/defend.js
const G = require('./battle.js'), fs = require('fs'), { ST } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o)), dist = (a, b, c, d) => Math.hypot(a - c, b - d);
const D = 1 - O.att, big = (n, pos) => { const o = copy(O), d = o.units.find(u => u.s === D); for (let i = 1; i < n; i++) { const c = copy(d); c.id += 'b' + i; for (const g of c.groups) for (const e of g.u) e.id += 'b' + i; o.units.push(c); } for (const u of o.units) { if (u.s === D) for (const g of u.groups) g.w = 0; else if (pos) u.pos = pos; } return o; };
const make = o => { const s = new G.Sim(G.Sim.fromOrder(o)), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; }, mine = s => s.units.filter(u => u.s === D && s.active(u)), sq = s => mine(s).filter(u => u.cls === 'inf' && !s.D(u).mort && !s.D(u).hq && !s.D(u).sup && !s.D(u).fo), step = (s, n) => { for (let i = 0; i < n * 10 && !s.over; i++) s.step(); };
const face = (s, a) => { const o = s.objs[0], L = sq(s).filter(u => s.groups[u.g].df === 1); return L.filter(u => (u.x - o.x) * Math.cos(a) + (u.y - o.y) * Math.sin(a) > 0).length / L.length; };
{ // 적이 오는 쪽을 본다
  const N = [768, 256], S = [768, 1280], [a] = make(big(3, N)), [b] = make(big(3, S)); ok('북쪽에서 오면 북쪽에 선다', face(a, -Math.PI / 2) > .75); ok('남쪽에서 오면 남쪽에 선다', face(b, Math.PI / 2) > .75);
  const o = big(3, N), A = o.units.filter(u => u.s !== D); if (A.length > 1) A[1].pos = S; else { const c = copy(A[0]); c.id += 'x'; c.pos = S; for (const g of c.groups) for (const e of g.u) e.id += 'x'; o.units.push(c); } const [c] = make(o), y = c.objs[0].y, L = sq(c).filter(u => c.groups[u.g].df === 1); ok('두 쪽에서 오면 두 쪽에 나눠 선다', L.some(u => u.y < y - 60) && L.some(u => u.y > y + 60));
  ok('갈 수 있는 자리에 선다', [a, b, c].every(s => mine(s).every(u => s.map.mv(s.map.ci(u.x, u.y), s.mvKind(u)))));
  const m = mine(a).filter(u => a.D(u).mort && a.D(u).mort !== 'm50g'); ok('박격포는 목표의 뒤에 있다', m.length && m.every(u => u.y > a.objs[0].y - 20)); ok('예비가 있다', a.groups.some(g => g.s === D && g.df === 2)); ok('미리 잡은 구역은 적이 오는 쪽이다', a.trp[D].length >= 3 && a.trp[D].every(p => p[1] < a.objs[0].y));
}
{ // 작은 수비대는 거점으로 묶인다
  const [s] = make(O), o = s.objs[0], n = s.units.filter(u => u.s === D).reduce((a, u) => a + u.men.length, 0); ok(`작은 수비대(${n}명)는 목표에 묶인다`, n < G.DEF.small && sq(s).every(u => dist(u.x, u.y, o.x, o.y) < o.r) && !mine(s).some(u => u.post2) && !s.groups.some(g => g.s === D && g.df === 2));
}
{ // 적이 보이지 않으면 아무도 움직이지 않는다
  const [s, C] = make(big(3)), P = mine(s).map(u => [u, u.x, u.y]); for (const u of s.units) if (u.s !== D) { u.x = s.groups[u.g].s ? 1500 : 30; u.supp = 0; } for (const b of s.batt) b.left = 0; s.missions = []; for (let m = 0; m < 3; m++) { C[D].think(); step(s, 60); }
  const q = P.filter(([u]) => s.alive(u) && u.cls !== 'veh'); ok('3분 뒤에도 처음 자리에 있다', q.length > 20 && q.filter(([u, x, y]) => dist(u.x, u.y, x, y) < 25).length > q.length * .95);
}
{ // 구멍이 나면 예비만 그리로 간다
  const [s, C] = make(big(3)), o = s.objs[0], L = sq(s).filter(u => s.groups[u.g].df === 1), v = L.sort((p, q) => dist(q.x, q.y, o.x, o.y) - dist(p.x, p.y, o.x, o.y)).find(u => !u.post2), at = v.post, res = s.groups.filter(g => g.s === D && g.df === 2).flatMap(g => g.u.map(i => s.units[i])); C[D].think(); ok('뚫리지 않으면 예비는 기다린다', res.every(u => !u.orders.length));
  for (const m of v.men) m.ok = 0; v.st = ST.DEAD; const e = s.units.filter(u => u.s !== D && u.cls === 'inf' && s.active(u)).slice(0, 2); for (const u of e) { u.x = at[0]; u.y = at[1]; } C[D].think(); ok('모르는 적에게는 반응하지 않는다', res.every(u => !u.orders.length));
  for (const u of e) s.known[D][u.id] = { x: u.x, y: u.y, lv: 2, seen: s.t, r: 0 }; C[D].think(); const go = res.filter(u => u.orders.length); ok('예비가 구멍으로 간다', go.length > 0 && go.every(u => { const p = s.lastPt(u); return dist(p[0], p[1], at[0], at[1]) < dist(u.x, u.y, at[0], at[1]) && dist(p[0], p[1], at[0], at[1]) < 100; })); ok('앞줄은 자리를 지킨다', L.filter(u => s.alive(u) && u.orders.length && !u.post2).length <= L.length / 3);
}
{ // 미리 잡은 구역
  const o = big(3); if (!o.arty.some(a => a.s === D)) o.arty.push({ s: D, k: D ? 'b_122' : 'a_105' }); const [s, C] = make(o), i = s.batt.findIndex(b => b.s === D), p = s.trp[D][0], f = mine(s).find(u => s.D(u).fo); s.missions = []; for (const b of s.batt) b.busy = 0;
  s.callArty(i, f.id, p[0] + 10, p[1], 60, 12, 0); const a = s.missions.pop(); s.batt[i].busy = 0; s.callArty(i, f.id, p[0], p[1] + 100, 60, 12, 0); const b = s.missions.pop(); s.batt[i].busy = 0; ok('미리 잡은 구역은 시사 없이 빨리 떨어진다', a.st === 2 && b.st === 0 && a.tn < b.tn * .5);
  s.known[D] = {}; C[D].barrage([]); ok('아는 적이 없으면 쏘지 않는다', !s.missions.length); const E = s.units.filter(u => u.s !== D && u.cls === 'inf' && u.men.length > 6).slice(0, 5).map(u => ({ u, x: p[0], y: p[1], n: 10 })); C[D].barrage(E); ok('적이 모이면 그 구역을 쏜다', s.missions.length === 1 && dist(s.missions[0].x, s.missions[0].y, p[0], p[1]) < 1);
  const c = G.Sim.load(s.save()); ok('저장', JSON.stringify(c.trp) === JSON.stringify(s.trp) && c.units.every((u, k) => JSON.stringify(u.post) === JSON.stringify(s.units[k].post)) && c.groups.every((g, k) => g.df === s.groups[k].df));
  for (const u of c.units) { delete u.post; delete u.post2; } for (const g of c.groups) delete g.df; delete c.trp; const P = mine(c).map(u => [u, u.x, u.y]), K = new G.Commander(c, D); K.think(); ok('예전 저장: 지금 자리를 지킨다', P.every(([u, x, y]) => u.cls === 'veh' || !u.orders.length && u.post && dist(u.post[0], u.post[1], x, y) < 1));
}
{ // 시나리오: 목표마다 나눠 서고, 시나리오가 정한 자리는 지키고, 조우전은 쓰지 않는다
  const go = c => { const s = new G.Sim(Object.assign({}, c, { rs: 1 })), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; };
  for (const c of G.SCENARIOS) {
    const [s, C] = go(c), d = s.def, bad = []; if (d < 0) { ok(c.id + ': 조우전은 예전 그대로', !s.trp && !s.units.some(u => u.post)); continue; }
    const g = s.groups.filter(g => g.s === d && !g.arr), U = s.units.filter(u => u.s === d && s.active(u)), [z0, z1] = G.Commander.zone(s, d), at = new Set(g.map(g => g.at)), I = U.filter(u => u.cls === 'inf');
    if (!g.every(g => g.df && s.objs[g.at]) || !at.has(0)) bad.push('목표'); if (!U.every(u => u.keep || u.x >= z0 && u.x <= z1 && s.map.mv(s.map.ci(u.x, u.y), s.mvKind(u)))) bad.push('구역'); if (!s.trp[d].length) bad.push('포격 구역'); if (g.length > 2 && s.objs.length > 1 && at.size < 2) bad.push('나누기');
    if (c.road && !U.some(u => u.keep && s.groups[u.g].key === c.road)) bad.push('길을 막은 전차');
    for (const u of s.units) if (u.s !== d) { u.x = d ? 6 : s.map.W - 6; } for (const b of s.batt) b.left = 0; s.missions = []; s.known[d] = {}; const P = I.map(u => [u, u.x, u.y]); C[d].think(); if (P.some(([u]) => u.orders.length)) bad.push('까닭 없이 움직임');
    const b = G.Sim.load(s.save()); if (JSON.stringify(b.trp) !== JSON.stringify(s.trp) || b.groups.some((q, i) => q.at !== s.groups[i].at)) bad.push('저장'); ok(c.id + ': 시나리오의 수비 배치 ' + bad.join(), !bad.length);
  }
  const [s, C] = go(G.SCENARIOS[0]), d = s.def; for (const u of s.units) { delete u.post; delete u.post2; } for (const g of s.groups) { delete g.df; delete g.at; } delete s.trp; C[d].think(); ok('예전 저장: 가까운 목표를 맡고 지금 자리를 지킨다', s.units.filter(u => u.s === d && u.cls === 'inf' && s.active(u)).every(u => u.post && !u.orders.length)); for (let i = 0; i < 600; i++) s.step(); C[d].think();
  const a = s.units.find(u => u.s === d && s.groups[u.g].arr); if (a) { for (const i of s.groups[a.g].u) { const u = s.units[i]; s.arrive(u); } C[d].think(); ok('뒤늦게 온 부대가 목표를 맡는다', s.objs[s.groups[a.g].at] && s.groups[a.g].df); }
}
{ // 뒤 물결은 전차가 내다보는 땅을 피해 온다
  const [s, C] = make(big(3)), c = C[D], M = s.map, o = s.objs[0], g = s.groups.find(g => g.s === D && g.u.some(i => sq(s).includes(s.units[i]))), u = g.u.map(i => s.units[i]).find(u => sq(s).includes(u)); g.w = 1; u.supp = 0; u.st = ST.OK; for (const e of s.units) e.spots = {}; s.known[D] = {};
  const V = s.units.find(e => e.s !== D && e.cls === 'inf'); V.cls = 'veh'; s.hulls = () => []; const see = (x, y, seen = s.t) => { s.known[D] = { [V.id]: { x, y, lv: 2, seen, r: 0, snd: 0 } }; for (const _ of c.peril()); }, come = () => { const q = c.comeUp(u, g, null, [], risk); let r; while (!(r = q.next()).done); return r.value; }, risk = () => 0, len = P => { let x = u.x, y = u.y, n = 0; for (const p of P) { n += dist(x, y, ...p); [x, y] = p; } return n; }; let round = 0, less = 0, wait = 0, hid = 0, tot = 0, never = 0;
  for (const _ of c.peril()); ok('아는 전차가 없으면 따지지 않는다', !c.pk.f); see(o.x, o.y, s.t - 999); s.t += 1000; see(o.x, o.y, 0); ok('오래전에 본 전차는 따지지 않는다', !c.pk.f);
  for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) { const A = a * 1.05, X = o.x + Math.cos(A) * 560, Y = o.y + Math.sin(A) * 560; if (!M.mv(M.ci(X, Y), 'inf')) continue; s.place(u, X, Y, 0); u.orders = []; delete u.inn; g.df = 1; u.post = [o.x + Math.cos(A) * 95, o.y + Math.sin(A) * 95]; see(o.x + Math.cos(A + b * 1.57 + .5) * 480, o.y + Math.sin(A + b * 1.57 + .5) * 480); const f = c.pk.f, P0 = M.path(X, Y, ...u.post, 'inf'), n0 = P0 ? c.bare(u, P0, f).n : 0; c.led = new Set(); if (!come()) { never++; continue; } tot++; const q = u.orders[0], here = f(M.ci(X, Y)); if (here) { if (q && !f(M.ci(...s.lastPt(u)))) hid++; else if (!q) never++; continue; } if (!q) { wait++; continue; } const n1 = c.bare(u, q.path, f).n; if (n1 <= G.DEF.late[3] + 8) less++; else console.log('  내다보이는 길이', n0.toFixed(0), n1.toFixed(0)); if (n0 > 100 && len(q.path) > len(P0) + 8) round++; }
  ok(`뒤 물결 ${tot}번: 가려서 옴 ${less}(돌아서 ${round}), 기다림 ${wait}, 들킨 자리에서 그늘로 ${hid}`, tot > 12 && !never && less + wait + hid === tot && less > 0 && hid > 0);
  { const X = o.x + 600, Y = o.y; s.place(u, X, Y, 0); u.orders = []; g.df = 1; u.post = [o.x + 80, o.y]; c.pk = { no: [], f: k => (k % M.nx + .5) * 8 < o.x + 560 ? 1 : 0 }; c.led = new Set(); const r = come(), e = u.orders[0]; ok('가려진 길이 없으면 그늘을 벗어나지 않고 기다린다', r && (!e || !c.pk.f(M.ci(...s.lastPt(u))))); }
  s.place(u, u.post[0] + 5, u.post[1], 0); ok('닿은 뒤에는 다른 수비대와 같다', !come() && u.inn === 1); g.w = 0; delete u.inn; s.place(u, o.x + 400, o.y, 0); ok('처음부터 있던 부대에는 쓰지 않는다', !come());
}
process.exit(bad ? 1 : 0);
