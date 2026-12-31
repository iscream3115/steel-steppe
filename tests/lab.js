// 시험장의 장면이 진짜 엔진에서 열리고, 30초 안에 볼 것이 나오고, 같은 씨앗이면 같은 싸움이 되는지 본다:  node tests/lab.js  (all: 장면마다 한 판을 끝까지. 장면의 id를 더 적으면 그 장면만)
const fs = require('fs'), path = require('path'), G = require('./battle.js'), all = process.argv.includes('all'), only = process.argv.slice(2).filter(a => a !== 'all');
const src = fs.readFileSync(path.join(__dirname, '../js/lab.js'), 'utf8').replace("'use strict';", ''), names = ['UNITS', 'ARTY', 'SIDE', 'Sim', 'smooth', 'clamp', 'dist2d'].filter(k => G[k] !== undefined);
const make = (search, host) => new Function('location', ...names, src + '\nreturn Lab;')({ search, hostname: host }, ...names.map(k => G[k])), Lab = make('?lab', 'example.org');
let bad = 0; const ok = (v, m) => { if (!v) bad++; console.log((v ? 'OK   ' : '틀림 ') + m); };
ok(Lab.on && make('', 'localhost').on && make('', '127.0.0.1').on && !make('', 'iscream3115.github.io').on && !make('', '').on, '?lab이나 내 컴퓨터의 서버에서만 켜진다');
const play = (o, T) => {
  Object.assign(Lab.S, { dig: 2, obs: 1, shy: 1, ...o }); const s = new G.Sim(Object.assign(G.Sim.fromOrder(Lab.order()), { lab: 1, mg: 2, rs: 5 })), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); Lab.prep(C); C.forEach(c => c.setup()); Lab.put(s); Lab.brave(C); s.start(); let first = 0, hid = 0;
  const n = i => s.units.reduce((a, u) => a + (u.s === i ? u.men.filter(m => m.ok).length : 0), 0), n0 = [n(0), n(1)];
  while (!s.over && s.t < T) { if (Math.round(s.t * 10) % 200 === 0) C.forEach(c => { if (!o.still || c.s !== o.side) c.think(); }); s.step(); if (!first && (s.events.some(e => e.k === 'boom' || e.k === 'sa') || s.units.some(u => s.groups[u.g].rsv && u.spd > .5))) first = s.t; s.events.length = 0; hid = Math.max(hid, s.units.reduce((a, u) => a + u.men.filter(m => m.du === 2).length, 0)); }
  return { s, first, hid, n0, n: [n(0), n(1)], key: s.t + '/' + s.units.map(u => [u.x.toFixed(2), u.y.toFixed(2), u.st, u.sa]).join() };
};
for (const c of Lab.SC) {
  if (only.length && !only.includes(c.id)) continue;
  const r = play({ sc: c.id, side: c.side }, all ? 1e9 : 60), w = r.s.works, line = `독일 ${r.n[0]}/${r.n0[0]} 소련 ${r.n[1]}/${r.n0[1]}, 첫 사격이나 폭발이나 증원의 걸음 ${r.first}초, 엄폐호에 든 병사 ${r.hid}, 참호 ${w.T.filter(t => t.k === 'fire').length} 엄폐호 ${w.D.length}, 장애물 ${r.s.obs ? r.s.obs.length : 0}`;
  ok(r.first && r.first <= 30, `${c.n}: ${line}` + (all ? `, ${(r.s.t / 60).toFixed(1)}분에 끝남: ${r.s.over.why}` : '')); if (all) continue;
  ok(play({ sc: c.id, side: c.side }, 60).key === r.key, `${c.n}: 같은 씨앗이면 1분 뒤의 상태가 같다`);
  const q = play({ sc: c.id, side: 1 - c.side, dig: 0, obs: 0 }, 5).s; ok(!q.works && !q.obs, `${c.n}: 진지와 장애물을 끄고 진영을 바꿔도 열린다`);
}
if (!all && (!only.length || only.includes('shell'))) { // 두 단계: 적이 안 보일 때는 들어가고, 적이 보이면 나와서 싸운다
  const a = play({ sc: 'shell', side: 0 }, 30), b = play({ sc: 'shell', side: 0 }, 72), c = play({ sc: 'shell', side: 0 }, 150), now = r => r.s.units.reduce((n, u) => n + u.men.filter(m => m.ok && m.du === 2).length, 0), seen = r => Object.values(r.s.known[0]).filter(e => e.lv > 1 && !e.snd).length;
  ok(a.hid > 0 && b.hid >= 8 && !seen(b), `포격 대피: 적이 안 보일 때 30초 안에 ${a.hid}명, 가장 많을 때 ${b.hid}명이 엄폐호로 들어간다`); ok(seen(c) > 2 && !now(c), `포격 대피: 2분 30초에 적 ${seen(c)}개가 보이고, 엄폐호에 남은 병사 ${now(c)}명`);
}
if (!all && (!only.length || only.includes('relief'))) { // 전차가 가만히 내다볼 때 증원이 움직이는 모습. 장면 하나를 한 씨앗으로 본다
  const [a, b] = [1, 0].map(shy => { const { s } = play({ sc: 'relief', side: 1, shy, still: 1 }, 360); return ['북', '남'].map((_, i) => { const U = s.units.filter(u => s.groups[u.g].op === 'gl' + i); return { in: U.filter(u => u.inn || Math.hypot(u.x - s.objs[0].x, u.y - s.objs[0].y) < 100).length, far: U.every(u => u.x < 140), n: U.reduce((q, u) => q + u.men.filter(m => m.ok).length, 0), all: U.length }; }); });
  ok(a[0].in === a[0].all && a[1].far, `증원: 북쪽 소대는 숲으로 와서 닿고(남은 병사 ${a[0].n}), 남쪽 소대는 작은 숲에서 기다린다(${a[1].n})`); ok(!b[1].far && b[1].n < a[1].n, `증원: 피하기를 끄면 남쪽 소대도 들판으로 온다(남은 병사 ${b[1].n})`);
  ok(G.Commander.prototype.peril.toString().includes('DEF.late'), '피하기를 꺼도 다른 전투의 규칙은 그대로다');
}
process.exit(bad ? 1 : 0);
