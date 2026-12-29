// 병사마다의 체력과 안정도, 상태별 명중률 (js/body.js):  node tests/body.js
const G = require('./battle.js'), fs = require('fs'), { ST } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o));
const X = 300, Y = 400, H = 10;
const lab = (k = 's_sq41', side = 1) => { const s = new G.Sim(G.Sim.fromOrder(copy(O))); s.map.t.fill(0); s.map.b.fill(-1); s.map.bld.length = 0; s.map.hAt = () => 0; s.map.fort.fill(0); const u = s.addUnit(side, k, s.groups.findIndex(g => g.s === side), 2, 0), e = s.addUnit(1 - side, side ? 'g_sq41' : 's_sq41', s.groups.findIndex(g => g.s === 1 - side), 2, 0); for (const q of s.units) if (q !== u && q !== e) q.st = ST.GONE; s.place(u, X, Y, Math.PI / 2); s.place(e, X + 200, Y, Math.PI); s.started = true; s.known = [{}, {}]; return [s, u, e]; };
const run = (s, sec, f) => { for (let i = 0; i < sec * 10; i++) { s.step(); if (f) f(); } }, avg = (u, k) => { const L = u.men.filter(m => m.ok); return L.reduce((a, m) => a + (m[k] || 0), 0) / L.length; };
{ // 체력
  const [s, u, e] = lab(); e.st = ST.GONE; u.xp = 2; ok('쉰 상태로 시작한다', u.men.every(m => s.vital(u, m).sta === 1 && s.vital(u, m).calm === 1));
  s.order(u, 'quick', X, Y + 200); run(s, 60); const q = u.fat, L = u.men.map(m => m.ti); ok(`급속 60초에 ${q.toFixed(0)}만큼 지친다`, q > 15 && q < 60); ok(`병사마다 다르다 (${Math.min(...L).toFixed(0)}~${Math.max(...L).toFixed(0)})`, Math.max(...L) - Math.min(...L) > 5); const mg = u.men.find(m => m.w === 'dp28'); ok('기관총 사수가 더 지친다', !mg || mg.ti > q); ok('u.fat는 병사들의 평균', Math.abs(q - avg(u, 'ti')) < 1e-9);
  s.clear(u); const f = u.fat; run(s, 30); ok(`30초 쉬면 ${f.toFixed(0)} → ${u.fat.toFixed(0)}`, u.fat < f - 10); const js = s.save(), a = G.Sim.load(js), b = G.Sim.load(js); for (const z of [a, b]) run(z, 20); ok('저장하고 불러와도 같다', a.save() === b.save());
  const o = JSON.parse(js); for (const z of o.units) for (const m of z.men) { delete m.ti; delete m.jt; delete m.rnT; } const c = G.Sim.load(JSON.stringify(o)), w = c.units[u.id]; ok('예전 저장 파일은 분대의 값을 물려받는다', Math.abs(c.vital(w, w.men[0]).sta - (1 - w.fat / 100)) < 1e-9); run(c, 5); ok('이어서 돈다', isFinite(w.fat) && isFinite(w.men[0].ti));
}
{ // 안정도
  const [s, u, e] = lab(); u.supp = 0; u.men.forEach((m, i) => { m.x = X; m.y = Y + i * 4; }); s.addSupp(u, 30, s.byShots(u, X + 200, Y, [X - 50, Y, 0, 0])); ok(`탄이 스친 병사 ${u.men[0].jt.toFixed(0)}, 끝의 병사 ${u.men[u.men.length - 1].jt.toFixed(0)}`, u.men[0].jt > 2 * u.men[u.men.length - 1].jt); ok('평균은 분대의 제압과 같다', Math.abs(avg(u, 'jt') - u.supp) < 1e-9);
  const S = u.supp; run(s, 8); ok(`가라앉는다 (${S.toFixed(0)} → ${u.supp.toFixed(0)})`, u.supp < S); s.addSupp(u, 40, s.byDist(u, u.men[5].x, u.men[5].y, 4)); const j = u.men.map(m => m.jt); ok('포탄 가까이의 병사가 가장 크게 흔들린다', j.indexOf(Math.max(...j)) === 5);
}
// 상태별 명중률: 100m와 200m에서 엎드린 분대를 겨눈다
const rate = (wk, D, o = {}) => {
  const side = wk === 'k98' || wk === 'mg34' ? 0 : 1, [s, u, e] = lab(side ? 's_sq41' : 'g_sq41', side); s.t = 1000; s.place(e, X + D, Y, Math.PI); e.men.forEach((m, i) => { m.x = X + D + (i % 2) * 2; m.y = Y + (i - 4) * 3; m.p = 3; m.cv = 0; }); u.spots = { [e.id]: { lv: 2, seen: s.t, vt: s.t, first: 0, los: 1, m: { 0: s.t, 1: s.t, 2: s.t } } };
  const a = u.men[0], w = G.SA[wk]; a.w = wk; a.x = X; a.y = Y; a.p = 3; a.v = 0; let h = 0, n = 0; s.shotAt = () => { h++; }; s.addSupp = () => {}; u.itT = 0; u.mvT = a.rnT = 1000 - (o.stop ?? 600); a.ti = o.ti || 0; a.jt = o.jt || 0;
  while (n < 9000) { u.sa = 9999; s.burst(u, a, wk, e, D, 1, w.b); n += w.b; } return h / n * 100;
};
const C = [['쉰 병사, 자리 잡음', {}], ['쉰 병사, 멈춘 지 5초', { stop: 5 }], ['지친 병사(60), 멈춘 지 5초', { stop: 5, ti: 60 }], ['지친 병사(60), 10초', { stop: 10, ti: 60 }], ['지친 병사(60), 20초', { stop: 20, ti: 60 }], ['탈진(100), 10초', { stop: 10, ti: 100 }], ['탈진(100), 60초', { stop: 60, ti: 100 }], ['흔들림 10', { jt: 10 }], ['흔들림 20', { jt: 20 }], ['흔들림 40', { jt: 40 }], ['흔들림 80', { jt: 80 }]], W = [['k98', 100], ['k98', 200], ['mosin', 100], ['mosin', 200], ['mg34', 200], ['dp28', 200]];
console.log('엎드린 분대에 100발당 명중'.padEnd(20), W.map(w => (w[0] + ' ' + w[1] + 'm').padStart(11)).join('')); const T = {}; for (const [n, o] of C) { T[n] = W.map(w => rate(...w, o)); console.log(n.padEnd(22), T[n].map(v => v.toFixed(1).padStart(11)).join('')); }
const r0 = T[C[0][0]], lt = (a, b) => a.every((v, i) => v < b[i]); ok('지치면 멈춘 직후에 덜 맞힌다', lt(T[C[3][0]], r0)); ok('탈진하면 숨을 골라도 덜 맞힌다', lt(T[C[6][0]], r0)); ok('흔들릴수록 덜 맞힌다', lt(T[C[8][0]], r0) && lt(T[C[10][0]], T[C[8][0]]));
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
