// 시험장의 장면이 진짜 엔진에서 열리고, 30초 안에 볼 것이 나오고, 같은 씨앗이면 같은 싸움이 되는지 본다:  node tests/lab.js  (all: 장면마다 한 판을 끝까지)
const fs = require('fs'), path = require('path'), G = require('./battle.js'), all = process.argv[2] === 'all';
const src = fs.readFileSync(path.join(__dirname, '../js/lab.js'), 'utf8').replace("'use strict';", ''), names = ['UNITS', 'ARTY', 'SIDE', 'Sim', 'smooth', 'clamp', 'dist2d'].filter(k => G[k] !== undefined);
const make = (search, host) => new Function('location', ...names, src + '\nreturn Lab;')({ search, hostname: host }, ...names.map(k => G[k])), Lab = make('?lab', 'example.org');
let bad = 0; const ok = (v, m) => { if (!v) bad++; console.log((v ? 'OK   ' : '틀림 ') + m); };
ok(Lab.on && make('', 'localhost').on && make('', '127.0.0.1').on && !make('', 'iscream3115.github.io').on && !make('', '').on, '?lab이나 내 컴퓨터의 서버에서만 켜진다');
const play = (o, T) => {
  Object.assign(Lab.S, { dig: 2, obs: 1, ...o }); const s = new G.Sim(Object.assign(G.Sim.fromOrder(Lab.order()), { lab: 1, rs: 5 })), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); let first = 0, hid = 0;
  const n = i => s.units.reduce((a, u) => a + (u.s === i ? u.men.filter(m => m.ok).length : 0), 0), n0 = [n(0), n(1)];
  while (!s.over && s.t < T) { if (Math.round(s.t * 10) % 200 === 0) C.forEach(c => c.think()); s.step(); if (!first && s.events.some(e => e.k === 'boom' || e.k === 'sa')) first = s.t; s.events.length = 0; hid = Math.max(hid, s.units.reduce((a, u) => a + u.men.filter(m => m.du === 2).length, 0)); }
  return { s, first, hid, n0, n: [n(0), n(1)], key: s.t + '/' + s.units.map(u => [u.x.toFixed(2), u.y.toFixed(2), u.st, u.sa]).join() };
};
for (const c of Lab.SC) {
  const r = play({ sc: c.id, side: c.side }, all ? 1e9 : 60), w = r.s.works, line = `독일 ${r.n[0]}/${r.n0[0]} 소련 ${r.n[1]}/${r.n0[1]}, 첫 사격이나 폭발 ${r.first}초, 엄폐호에 든 병사 ${r.hid}, 참호 ${w.T.filter(t => t.k === 'fire').length} 엄폐호 ${w.D.length}, 장애물 ${r.s.obs ? r.s.obs.length : 0}`;
  ok(r.first && r.first <= 30, `${c.n}: ${line}` + (all ? `, ${(r.s.t / 60).toFixed(1)}분에 끝남: ${r.s.over.why}` : '')); if (all) continue;
  ok(play({ sc: c.id, side: c.side }, 60).key === r.key, `${c.n}: 같은 씨앗이면 1분 뒤의 상태가 같다`);
  const q = play({ sc: c.id, side: 1 - c.side, dig: 0, obs: 0 }, 5).s; ok(!q.works && !q.obs, `${c.n}: 진지와 장애물을 끄고 진영을 바꿔도 열린다`);
}
process.exit(bad ? 1 : 0);
