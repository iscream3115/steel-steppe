'use strict';
// 작전의 방어 시설: 자료, 저장, 명령서와 결과. 엔진 없이 가짜 결과로 본다. 실행: node tests/opobs.js
const fs = require('fs'), path = require('path');
const src = ['util', 'op', 'op_cmd', 'op_ask', 'op_fight', 'op_ai', 'op_polunino_map', 'op_polunino', 'op_velikiye_map', 'op_velikiye'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const { OP, OPS } = new Function(src + '\nreturn { OP, OPS };')(); let fails = 0; const bad = m => { fails++; if (fails < 30) console.log('실패:', m); };
const DIR = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }, copy = o => JSON.parse(JSON.stringify(o));
const sig = op => JSON.stringify([op.S.seed, op.S.units.map(u => [u.id, u.x, u.y, u.men, u.org, u.ammo, u.eq]), op.S.own, op.S.loss]);
// 아무도 다치지 않는 결과. 장애물은 조금 상한다
const fake = (o, own) => ({ v: 1, no: o.no, own, units: o.units.flatMap(u => u.groups.flatMap(g => g.u.map(e => e.men ? { id: e.id, st: 'ok', men: e.men, gun: 1, ammo: { sa: e.ammo } } : { id: e.id, st: 'ok', crew: e.crew, veh: 'ok', ammo: { sa: e.ammo } }))), ...(o.obs ? { obs: o.obs.map(e => ({ id: e.id, left: e.left * .9, hit: 1, kn: 1, gap: [...e.gap, { q: .5, w: 4, s: o.att, kn: 1 }] })) } : {}) });
const look = (op, tag) => { for (const i in op.S.obs) for (const k in op.S.obs[i]) { const [x, y] = op.xy(+i), [a, b] = DIR[k]; if (!op.inn(x + a, y + b)) bad(tag + ' 지도 밖'); for (const [t, o] of Object.entries(op.S.obs[i][k])) if (!(o.left >= 0 && o.left <= 1) || o.gap.length > 16 || o.gap.some(g => !(g.q >= 0 && g.q <= 1 && g.w > 0)) || (t === 'wire' ? !(o.n > 0 && o.n < 5) : !(o.d > 0 && o.d <= 1))) bad(tag + ' 값 ' + JSON.stringify(o)); } };
for (const id of ['polunino', 'velikiye']) {
  const D = OPS[id]; // 자료: 칸이 지도 안, 막는 쪽이 진짜 방향, 독일군 거점은 실제로 부대가 선 곳
  for (const [x, y, g, k] of D.works) if (x < 0 || y < 0 || x >= D.w || y >= D.h || !OP.OBS.G[g] || !k || [...k].some(c => !DIR[c])) bad(id + ' 자료 ' + [x, y, g, k]); if (new Set(D.works.map(w => w[0] + ',' + w[1])).size !== D.works.length) bad(id + ' 같은 칸이 두 번');
  // 끄면 상태에도 명령서에도 나타나지 않는다. 켜도 자동 판정의 결과는 같다
  const A = []; for (const on of [0, 1]) { OP.OBS.on = on; const R = []; for (let q = 1; q <= 4; q++) { const op = new OP.Op(D, { seed: q, me: q % 2 }); while (!op.S.over) { op.advance({ auto: 1 }); if (!on && (op.S.obs || op.S.keep)) bad('껐는데 상태가 생김'); if (on) look(op, id); } R.push(sig(op)); } A.push(R.join()); } if (A[0] !== A[1]) bad(id + ': 자동 판정이 달라짐');
  // 직접 싸우기
  const n = { g: [0, 0, 0, 0], named: 0, near: 0, f: 0, obs: 0, lane: 0, kept: 0 }; for (let q = 1; q <= 3; q++) {
    let op = new OP.Op(D, { seed: q, me: 1 }); for (let t = 0; t < 10 && !op.S.over; t++) {
      let p = op.advance({ auto: 1, hand: 1 }); if (p.hold === 'pick') p = op.fightPick(p.fights.map(f => f.id).slice(0, 3));
      while (p.hold === 'fight') {
        const o = p.order; n.f++; if (!o.obs) { bad('obs 가 없음'); break; } if (JSON.stringify(op.brief()) !== JSON.stringify(o)) bad('명령서가 부를 때마다 다름'); op = new OP.Op(D, { load: op.save() }); if (JSON.stringify(op.brief()) !== JSON.stringify(o)) bad('저장하면 명령서가 달라짐');
        for (const e of o.obs) { n.obs++; if (!e.front || !['wire', 'at', 'ap'].includes(e.k) || (e.k === 'wire' ? !e.n : !e.d)) bad('띠 ' + JSON.stringify(e)); const L = e.gap.filter(g => g.s === o.att); if (L.length) n.lane++; if (new Set(L.map(g => g.q + '/' + g.w)).size < L.filter(g => g.w !== 4).length) bad('같은 자리에 길을 두 번 냄'); if (L.length && e.s !== o.att && !e.kn) bad('길을 냈는데 모름'); }
        // 막는 쪽은 자기 칸에서 한 칸(512m) 떨어진 이웃이다. 다투는 칸이 아니면 옆 거점이 선 칸이어야 한다
        for (const e of o.obs) { const d = [e.front[0] - e.pos[0], e.front[1] - e.pos[1]]; if (Math.abs(d[0]) + Math.abs(d[1]) !== 512 || d[0] && d[1]) bad('막는 쪽 ' + d); const i = +e.id.split('/')[0]; if (i !== op.S.hold.cur.id) { n.near++; if (!o.units.some(u => u.near && u.pos.join() === e.pos.join())) bad('옆 거점이 없는 칸의 장애물'); } }
        { const cur = op.S.hold.cur, g = o.works || 0, P = op.post(cur.id, cur.s).g, W = D.works.find(w => op.i(w[0], w[1]) === cur.id); n.g[g]++; if (g > P || P < 2 && g !== P || g > 1 && (!W || o.dig[cur.s] !== 1) || o.dig[1 - cur.s] !== 0) bad('진지 ' + [g, P, o.dig]); if (!!o.round !== (g > 1 && W[3].length > 2)) bad('사방 방어'); }
        // 포병의 이름은 확인한 부대만, 그 부대가 돕는 묶음의 전투에만 붙는다. 스스로 가진 120mm 박격포는 전투에 나온 부대의 이름이다
        for (const a of o.arty) { const L = o.units.filter(u => u.s === a.s && !u.near && !u.late); if (a.n === '') bad('빈 포병 이름'); if (a.n) n.named++; if (a.n && !L.some(u => u.n === a.n) && !D.batt.some(b => b.n === a.n && b.s === a.s && b.k.includes(a.k) && op.S.turn >= (b.t || 0) && L.some(u => b.g.some(g => op.unit(u.id).g.startsWith(g))))) bad('포병 이름 ' + a.n); }
        const s0 = op.save(), own = q % 2, res = fake(o, own);
        for (const f of [r => { r.obs.push({ id: 'x', left: 1, gap: [] }); }, r => { if (r.obs[0]) r.obs[0].left = 2; else r.no = 0; }, r => { if (r.obs[0]) r.obs[0].gap = [{ q: 3, w: 1, s: 0 }]; else r.no = 0; }]) { const r = copy(res); f(r); if (!op.fightDone(r).err || op.save() !== s0) bad('틀린 방어 시설을 받아들임'); }
        p = op.fightDone(res); if (p.err) { bad(p.err); break; }
        for (const e of o.obs) { const [i, k, t] = e.id.split('/'), w = op.S.obs[i][k][t]; if (op.S.hold && (w.left > e.left || !w.gap.some(g => g.w === 4) || !w.kn)) bad('결과가 남지 않음'); n.kept++; } look(op, id);
      }
    }
    // 지금의 엔진처럼 obs 를 돌려주지 않아도 받는다
  }
  if (!n.f || !n.obs || !n.lane || !n.kept || !n.near || !n.named) bad(id + ' 시험하지 못함 ' + JSON.stringify(n)); console.log(id, `직접 싸운 전투 ${n.f}번, 띠 ${n.obs}개, 길이 난 띠 ${n.lane}개, 옆 거점의 띠 ${n.near}개, 이름을 아는 포병 ${n.named}개, 진지 등급 0~3: ${n.g.join(' ')}`);
}
{ // 규칙 전의 저장: 끄고 하던 작전을 켜고 이어한다. 하루 지킨 칸, 고치기, 주인이 바뀐 칸
  const D = OPS.polunino; OP.OBS.on = 0; const a = new OP.Op(D, { seed: 5, me: 1 }); for (let t = 0; t < 6; t++) a.advance({ auto: 1 }); OP.OBS.on = 1; const b = new OP.Op(D, { load: a.save() }); b.advance({ auto: 1 }); if (!b.S.obs) bad('옛 저장에 방어 시설이 생기지 않음');
  const op = new OP.Op(D, { seed: 1, me: 0 }), S = op.S, u = S.units.find(u => u.id === 'r187'); S.units = [u]; op.works(); const I = op.i(7, 4), J = op.i(4, 8); u.x = 7; u.y = 4; S.turn = 5;
  const W = S.obs[I].n.wire; W.left = .3; W.gap.push({ q: .5, w: 4, s: 1, kn: 1 }); for (let t = 0; t < 4; t++) op.obsDay(); if (W.left !== .64 || W.gap.length !== 1) bad('고치기 ' + JSON.stringify(W));
  u.x = 4; u.y = 8; S.own[op.i(4, 7)] = 1; for (let t = 0; t < 3; t++) op.obsDay(); if (S.obs[J]) bad('하루가 안 됐는데 철조망'); op.obsDay(); if (!S.obs[J] || S.obs[J].n.wire.n !== 1 || Object.keys(S.obs[J]).length !== 1) bad('하루 지킨 칸'); for (let t = 0; t < 12; t++) op.obsDay(); if (S.obs[J].n.wire.n !== 2 || S.obs[J].n.ap) bad('저절로 2등급이 됨');
  u.s = 1; S.own[J] = 1; for (let t = 0; t < 4; t++) op.obsDay(); if (S.obs[J].n.wire.s !== 1 || !S.obs[J].n.wire.kn) bad('새 주인'); u.moved = 1; const k = S.keep[J][1]; op.obsDay(); if (S.keep[J][1] !== k) bad('움직였는데 지킨 날이 늘어남');
}
{ // 진지의 등급: 있던 진지에 들어가면 그 등급, 빈 땅은 0에서 하루 뒤 1, 빼앗은 진지는 하루 동안 1
  const D = OPS.polunino, op = new OP.Op(D, { seed: 1, me: 0 }), S = op.S, P = op.i(7, 16), E = op.i(4, 9), g = (i, s) => op.post(i, s).g; op.works(); S.turn = 13;
  const u = S.units.find(u => u.id === 'r187'); S.units = [u]; [u.x, u.y] = [7, 16]; if (g(P, 0) !== 3 || op.post(P, 0).k.join('') !== 'new') bad('있던 진지에 들어감'); if (g(op.i(3, 4), 0) !== 2) bad('전선의 등급');
  [u.x, u.y] = [4, 9]; op.obsDay(); if (g(E, 0) !== 0) bad('갓 온 부대'); for (let t = 0; t < 3; t++) op.obsDay(); if (g(E, 0) !== 1) bad('하루 지킨 부대'); for (let t = 0; t < 40; t++) op.obsDay(); if (g(E, 0) !== 1) bad('저절로 2등급');
  u.s = 1; [u.x, u.y] = [7, 16]; S.own[P] = 1; op.obsDay(); if (g(P, 1) !== 1) bad('갓 빼앗은 진지'); for (let t = 0; t < 3; t++) op.obsDay(); if (g(P, 1) !== 3) bad('돌려 고친 진지 ' + g(P, 1)); u.s = 0; S.own[P] = 0; op.obsDay(); if (g(P, 0) !== 1) bad('되찾은 진지');
  // 전선(4행, 북쪽만)을 옆에서 공격하면 참호가 보지 않는다. 폴루니노는 사방 방어
  const w = (x, y, A) => op.posts({ id: op.i(x, y), x, y, s: 0, A: A.map(([x, y]) => ({ x, y })) }, [.6, 0]); let r = w(3, 4, [[3, 3]]); if (r.works !== 2 || r.round || r.dig[0] !== 1) bad('앞에서 온 공격'); r = w(3, 4, [[2, 4]]); if (r.works !== 1 || r.dig[0] !== .6) bad('옆에서 온 공격'); r = w(3, 4, [[2, 4], [3, 3]]); if (r.works !== 2) bad('두 쪽에서 온 공격');
  S.obs[P].n.wire.s = 0; for (const k of ['at', 'ap']) S.obs[P].n[k].s = 0; r = w(7, 16, [[7, 17]]); if (r.works !== 3 || r.round !== 1) bad('사방 방어 ' + JSON.stringify(r));
}
{ // 밤을 보낸 공격에만 길: 두 진영이 같고, 옮기거나 싸운 밤은 세지 않는다. 밤을 보낸 부대의 쪽과 병력만 센다
  const D = OPS.polunino, op = new OP.Op(D, { seed: 1, me: 0 }), S = op.S, P = op.i(7, 16), n = k => op.S.obs[P][k].wire.gap.filter(g => g.s === 1).length; op.works(); S.turn = 11;
  const [a, b] = S.units.filter(u => u.s === 1 && u.type === 'inf' && !u.ai), g = S.units.find(u => u.id === 'r187'); S.units = [a, b, g]; const at = (u, x, y) => { [u.x, u.y] = [x, y]; }, c = { id: P, x: 7, y: 16, s: 0, A: [a, b] };
  at(a, 7, 15); at(b, 8, 16); at(g, 4, 9); a.moved = 0; b.moved = 1; a.prep = b.prep = 0; op.obsDay(); S.turn = 12; if (op.laned(a) !== 'night' || op.laned(b)) bad('밤을 보낸 부대'); if (op.laned(g) !== 'night') bad('독일군도 같다');
  const old = JSON.stringify([a, b]); op.lanes(c); if (n('n') !== 3 || n('e') !== 0) bad('밤을 보낸 쪽만 길 ' + [n('n'), n('e')]); if (JSON.stringify([a, b]) !== old) bad('부대가 바뀜');
  b.moved = 0; op.obsDay(); if (op.laned(b)) bad('낮은 밤이 아니다'); S.turn = 15; b.bat = 15; op.obsDay(); if (op.laned(b)) bad('밤에 싸운 부대'); if (op.laned(a) !== 'night') bad('머문 부대');
  at(a, 7, 14); if (op.laned(a)) bad('칸을 떠난 부대'); op.obsDay(); at(a, 7, 15); a.moved = 1; S.turn = 16; op.obsDay(); if (op.laned(a)) bad('돌아온 부대'); const t = new OP.Op(D, { load: op.save() }); if (t.laned(t.unit(g.id)) !== 'night') bad('저장'); delete S.eve; if (op.laned(g)) bad('옛 저장');
}
{ // 길은 어느 쪽에서 공격해 전장이 돌아가도 같은 땅에 있어야 한다: q 의 자리를 작전 지도로 되돌려 견준다
  const D = OPS.polunino, op = new OP.Op(D, { seed: 1 }), z = 512, [x, y] = [7, 16];
  for (let rot = 0; rot < 4; rot++) { const f = op.field(x, y, rot), a = f.at(x, y); for (const k in DIR) {
    const b = f.at(x + DIR[k][0], y + DIR[k][1]), [g] = op.turnQ([{ q: .2, w: 1, s: 0, kn: 0 }], k, a, b), dx = b[0] - a[0], dy = b[1] - a[1], e = (g.q - .5) * z, P = dx ? [a[0] + dx / 2, a[1] + e] : [a[0] + e, a[1] + dy / 2]; // 전장에서 q 의 자리
    const m = k === 'n' || k === 's' ? [-.3, DIR[k][1] / 2] : [DIR[k][0] / 2, -.3], u = f.at(x + 1, y), v = f.at(x, y + 1), Q = [0, 1].map(i => a[i] + m[0] * (u[i] - a[i]) + m[1] * (v[i] - a[i])); // 작전 지도의 서쪽이나 북쪽 끝에서 0.2
    if (Math.hypot(P[0] - Q[0], P[1] - Q[1]) > 1) bad(`길이 옮겨감 rot ${rot} ${k}: ${P} ${Q}`); if (op.turnQ([g], k, a, b)[0].q !== .2) bad('되돌리기');
  } }
}
console.log(fails ? `실패 ${fails}` : '작전의 방어 시설 통과'); process.exit(fails ? 1 : 0);
