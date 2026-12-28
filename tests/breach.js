// 길 내기: 가위, 손으로 지뢰 찾기, 폭약, 포탄, 저장 (js/breach.js, OBSTACLES.md):  node tests/breach.js
const G = require('./battle.js'), fs = require('fs'), { ST, POSE, BRCH } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o));
const X = 400, Y = 400, belt = (k, o = {}) => [{ id: 'a', k, s: 0, p: [[X - 90, Y], [X + 90, Y]], kn: 1, ...o }];
// 빈 풀밭에 한 부대만 남긴다. tests/obs.js와 같은 자리다
const lab = (k, obs) => { const o = copy(O); o.obs = obs; const s = new G.Sim(G.Sim.fromOrder(o)); s.map.t.fill(0); s.map.b.fill(-1); s.map.bld.length = 0; const u = s.addUnit(1, k, s.groups.findIndex(g => g.s === 1), 2, 0); for (const e of s.units) if (e !== u) e.st = ST.GONE; s.place(u, X, Y - 40, Math.PI / 2); s.started = true; s.known = [{}, {}]; return [s, u]; };
const run = (s, sec, f) => { for (let i = 0; i < sec * 10; i++) { s.step(); if (f && f()) return true; } return false; };
{ // 가위
  const [s, u] = lab('s_sq41', belt('wire', { n: 3 })); ok('소총분대는 가위만 쓴다', String(s.canBreach(u, 'a')) === 'cut'); ok('명령', s.order(u, 'breach', X + 10, Y, { ob: 'a' })); let t0 = 0, cut = 0, wz = 0, near = 1e9, P = new Set();
  run(s, 400, () => { const m = u.br && u.men[u.br.m]; if (m) { if (!t0 && m.bz === 1) t0 = s.t; if (m.bz === 1 && s.tick % 10 === 0) { P.add(s.snapshot().M[(u.mi + u.br.m) * 6 + 2]); cut++; } if (m.wz > s.t) wz++; for (const e of u.men) if (e !== m) near = Math.min(near, Math.abs(e.y - Y)); } return s.obs[0].gap.length; });
  const g = s.obs[0].gap[0]; ok(`줄 셋을 끊는 데 ${(s.t - t0).toFixed(0)}초`, g && s.t - t0 > 90 && s.t - t0 < 115); ok('폭 1.5m, 낸 편만 안다', g && g.w === 1.5 && g.by === 'cut' && g.s === 1 && !g.kn); ok('고른 자리에 난다', g && Math.abs(g.q * 180 - 100) < 1.5); ok('끊는 자세를 화면에 준다', P.has(POSE.CUT)); ok('일하는 병사는 줄에 걸리지 않는다', !wz); ok(`나머지는 뒤에서 기다린다 (가장 가까이 ${near.toFixed(1)}m)`, near > 7);
  run(s, 1); ok('끝나면 명령이 풀린다', !u.orders.length && !u.br && u.men.every(m => !m.bz)); s.order(u, 'quick', X + 10, Y + 40); let c = 0; run(s, 120, () => { if (u.men.some(m => m.wz > s.t)) c++; return !u.orders.length; }); ok('그 길로 걸리지 않고 지난다', u.y > Y + 30 && !c); ok('이미 난 길에는 명령할 수 없다', !s.order(u, 'breach', X + 10, Y, { ob: 'a' })); ok('결과에 남는다', s.result().obs[0].gap.length === 1);
}
{ // 눌리면 멈추고, 그만두면 이어서 한다
  const [s, u] = lab('s_sq41', belt('wire', { n: 3 })); s.order(u, 'breach', X, Y, { ob: 'a' }); run(s, 300, () => s.obs[0].wk && s.obs[0].wk[0].f === 1); const t = u.br.t; for (let i = 0; i < 100; i++) { u.st = ST.PIN; u.supp = 90; s.step(); } ok('제압되면 멈춘다', u.br && u.br.t - t < 1 && s.obs[0].wk[0].f === 1);
  u.st = ST.OK; u.supp = 0; const m = u.br.m; s.casualty(u, m, -1); run(s, 30); ok('일하던 병사가 쓰러지면 다른 병사가 잇는다', u.br && u.br.m !== m && u.men[u.br.m].ok); s.clear(u); run(s, 1); ok('명령을 지우면 그만둔다', !u.br && u.men.every(e => !e.bz)); s.order(u, 'breach', X + 1, Y, { ob: 'a' }); run(s, 90, () => u.br && u.br.f > 0); ok('하던 자리에서 이어서 한다', u.br && u.br.f >= .33);
  const j = s.save(), a = G.Sim.load(j), b = G.Sim.load(j); for (const e of [a, b]) run(e, 200); ok('저장하고 불러와도 같은 결과', a.save() === b.save() && a.obs[0].gap.length === 1);
}
{ // 공병
  const [s, u] = lab('s_sap', belt('wire', { n: 4 })), h = u.men.filter(m => m.ok).length; ok('공병은 폭약도 쓴다', String(s.canBreach(u, 'a')) === 'cut,blast'); s.order(u, 'breach', X, Y, { ob: 'a' }); run(s, 200, () => s.obs[0].gap.length); const g = s.obs[0].gap[0]; ok(`폭약은 네 줄을 한 번에 4m로 튼다 (${s.t.toFixed(0)}초)`, g && g.w === 4 && g.by === 'blast' && g.kn === 1 && u.sat === 1); ok('자기 폭약에 다치지 않는다', u.men.filter(m => m.ok).length === h);
  const [a, b] = lab('s_sap', belt('wire', { n: 2 })); a.order(b, 'breach', X, Y, { ob: 'a', by: 'cut' }); let t0 = 0; run(a, 200, () => { if (!t0 && b.br && b.men[b.br.m].bz === 1) t0 = a.t; return a.obs[0].gap.length; }); ok(`공병의 가위는 두 배 빠르다 (줄 둘 ${(a.t - t0).toFixed(0)}초)`, a.t - t0 > 29 && a.t - t0 < 42 && b.sat === 2);
  const [c, d] = lab('s_sap', belt('ap', { d: 1, w: 12 })); c.order(d, 'breach', X, Y, { ob: 'a' }); run(c, 600, () => c.obs[0].gap.length); const q = c.obs[0].gap[0]; ok(`대인 지뢰밭 12m: 폭약 둘로 10m, 나머지는 손으로 (${c.t.toFixed(0)}초)`, q && !d.sat && !c.obs[0].hit && c.t > 150 && c.t < 330);
  const [e, f] = lab('s_sap', belt('at', { d: 1, w: 3 })); ok('대전차 지뢰는 손으로', String(e.canBreach(f, 'a')) === 'probe'); e.order(f, 'breach', X, Y, { ob: 'a' }); let P = new Set(), t1 = 0; run(e, 500, () => { if (f.br && f.men[f.br.m].bz === 2) { t1 ||= e.t; P.add(e.snapshot().M[(f.mi + f.br.m) * 6 + 2]); } return e.obs[0].gap.length; }); ok(`3m에 ${(e.t - t1).toFixed(0)}초, 전차가 지날 폭 4m`, e.obs[0].gap[0].w === 4 && e.t - t1 > 175 && e.t - t1 < 215 && P.has(POSE.PROBE));
}
{ // 할 수 없는 것
  const [s, u] = lab('s_sq41', belt('ap', { d: 1 })); ok('공병이 아니면 지뢰를 치우지 못한다', !s.canBreach(u, 'a') && !s.order(u, 'breach', X, Y, { ob: 'a' })); const [a, b] = lab('s_sap', belt('ap', { d: 1, kn: 0 })); ok('모르는 지뢰밭은 고르지 못한다', !a.canBreach(b, 'a')); const [c, d] = lab('t34b', belt('wire')); ok('차량은 못 한다', !c.canBreach(d, 'a')); ok('없는 장애물', !s.canBreach(u, 'zz'));
}
{ // 포탄
  const f = (he, n, L) => { const [s] = lab('s_sq41', belt('wire', { n })); for (const [x, y] of L) s.blast(X + x, Y + y, he, 82, -1, -1, 1); return s.obs[0]; };
  const a = f(.42, 1, [[0, 0]]), b = f(3.7, 3, [[0, 0]]), c = f(3.7, 3, [[0, -3], [0, 0], [0, 3]]), d = f(25, 2, [[0, 0]]), e = f(3.7, 1, [[0, 6]]); ok(`82mm: 한 줄에 ${a.gap[0] && a.gap[0].w}m`, a.gap.length === 1 && a.gap[0].w >= 1 && a.gap[0].w < 1.5 && a.gap[0].by === 'shell'); ok('122mm 한 발은 세 줄을 다 끊지 못한다', !b.gap.length && b.sc.length === 1); ok(`한자리에 겹쳐야 길이 된다 (${c.gap[0] && c.gap[0].w}m)`, c.gap.length === 1); ok(`50kg 폭탄은 두 줄을 한 번에 (${d.gap[0] && d.gap[0].w}m)`, d.gap.length === 1); ok('빗나가면 그대로', !e.gap.length && !e.sc);
  const [s, u] = lab('s_sq41', belt('wire', { n: 2 })); s.blast(X, Y - 1.5, 3.7, 122, -1, -1, 1); s.order(u, 'breach', X, Y, { ob: 'a' }); let t0 = 0; run(s, 300, () => { if (!t0 && u.br && u.men[u.br.m].bz === 1) t0 = s.t; return s.obs[0].gap.length; }); ok(`포탄이 끊은 줄은 다시 끊지 않는다 (${(s.t - t0).toFixed(0)}초)`, t0 && s.t - t0 < 35);
}
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
