// 벨리키예루키 1부: AI끼리 끝까지 돌려 규칙이 깨지지 않는지 보고, 실제로 떨어진 칸과 견준다.  node tests/opvl.js [반복] [v]
const fs = require('fs'), path = require('path'), N = +process.argv[2] || 60, V = process.argv[3] === 'v';
const src = ['util', 'op', 'op_cmd', 'op_ask', 'op_fight', 'op_ai', 'op_velikiye_map', 'op_velikiye'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const { OP, OPS, OPMAP } = new Function(src + '\nreturn {OP,OPS,OPMAP};')(), D = OPS.velikiye, C = D.hist.cells, M = OPMAP.velikiye, bad = m => { throw Error(m); }, avg = a => a.reduce((p, q) => p + q, 0) / a.length;
if (M.g.length !== D.h || M.g.some(r => r.length !== D.w) || M.f.some(r => r.length !== D.w) || M.bld.length % 6 || M.paved.length !== M.lines.road.length) bad('지도 자료의 크기');
{ const T = {}, id = new Set(); for (const u of D.units) { if (id.has(u.id)) bad('같은 번호 ' + u.id); id.add(u.id); if (D.line(u.x, u.y) !== u.s) bad(`남의 땅에 선 부대 ${u.n} ${u.x},${u.y}`); const k = u.x + ',' + u.y; if ((T[k] = (T[k] || 0) + u.sz) > OP.STACK) bad('한도 ' + k); if (!D.gn[u.g]) bad('묶음 이름 ' + u.g); } }
const men0 = [0, 1].map(s => D.units.reduce((a, u) => a + (u.s === s ? u.men : 0), 0)), first = C.map(() => []), own = C.map(() => 0), loss = [[], []], div = [], sc = [], lv = {}, asks = {};
for (let q = 1; q <= N; q++) {
  let op = new OP.Op(D, { seed: q, me: q % 2 });
  while (!op.S.over) {
    if (q % 5 === 0) { const a = op.save(); op = new OP.Op(D, { load: a }); if (op.save() !== a) bad('저장이 달라짐'); }
    const r = op.advance({ auto: 1 }), S = op.S; if (r.t < D.h0 && r.fights.length) bad('돌격 시각 전에 싸움');
    for (const s of [0, 1]) if (S.units.reduce((a, u) => a + (u.s === s ? u.men : 0), 0) + S.loss[s] + S.gone[s] !== men0[s]) bad('병력 합');
    for (const u of S.units) if (!op.inn(u.x, u.y) || !(u.men > 0 && u.org >= 0 && u.ammo >= 0) || op.at(u.x, u.y, 1 - u.s).length) bad('부대 ' + JSON.stringify(u));
    C.forEach((c, i) => { if (first[i].length < q && S.own[op.i(c[0], c[1])] === 1) first[i].push(S.turn); });
    if (V && q === 1) { console.log(`${r.date.m}/${r.date.d} ${r.date.p} 손실 ${r.loss}`); for (const f of r.fights) console.log(`   (${f.x},${f.y}) ${f.a.join('+')} → ${f.d.join('+')} ${f.res} ${f.la}:${f.ld} 전차 ${f.ka}:${f.kd}`); }
    for (const e of r.asks) if (e.ev !== 'new') { const o = asks[e.id] = asks[e.id] || { done: 0, fail: 0 }; o[e.ev]++; }
  }
  const S = op.S; C.forEach((c, i) => { if (first[i].length < q) first[i].push(99); own[i] += S.own[op.i(c[0], c[1])]; }); loss[0].push(S.loss[0]); loss[1].push(S.loss[1]); div.push(S.over.rows[1].v); sc.push(S.over.rows[0].v); lv[S.over.lv] = (lv[S.over.lv] || 0) + 1;
  if (V && q === 1) for (let y = 0; y < D.h; y++) console.log(String(y).padStart(2), [...Array(D.w)].map((_, x) => { const a = op.at(x, y); return a.length ? (a[0].s ? 'S' : 'G') + a.reduce((p, u) => p + u.sz, 0) : S.own[op.i(x, y)] ? ' +' : ' .'; }).join(' '));
}
console.log(`${N}번, 평가 ${JSON.stringify(lv)}, 빼앗은 칸 ${avg(sc).toFixed(1)}/${C.length} (실제 ${C.filter(c => c[2]).length}), 손실: 257사단 ${avg(div).toFixed(0)}/${D.units.reduce((a, u) => a + (u.g.startsWith('257') ? u.men : 0), 0)}, 소련 전체 ${avg(loss[1]).toFixed(0)}/${men0[1]}, 독일 ${avg(loss[0]).toFixed(0)}/${men0[0]}`);
C.forEach((c, i) => { const F = first[i].filter(v => v < 99); console.log(`(${c[0]},${c[1]}) ${((D.sites.find(s => s.x === c[0] && s.y === c[1]) || {}).n || '').padEnd(10)} 실제 ${c[2] ? '소련' : '독일'}  끝에 소련 ${(own[i] / N * 100).toFixed(0)}%  처음 ${F.length ? '턴 ' + avg(F).toFixed(1) : '-'}`); });
console.log('요구별 이룸/못 이룸:', Object.entries(asks).map(([k, o]) => `${k} ${o.done}/${o.fail}`).join(', '));
// 플레이어가 가만히 있을 때와, 닿은 적을 모두 칠 때
for (const me of [0, 1]) for (const how of ['가만히', '마구 공격']) {
  const L = {}, c = []; for (let q = 1; q <= 20; q++) {
    const op = new OP.Op(D, { seed: q, me });
    while (!op.S.over) { if (how !== '가만히') for (const u of op.S.units.filter(u => op.mine(u) && op.fit(u) && !op.planOf(u))) { const e = op.known(me).find(e => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) === 1); if (e) op.command([u], e.x, e.y); else if (me) op.command([u], 9, 6); } op.advance(); }
    L[op.S.over.lv] = (L[op.S.over.lv] || 0) + 1; c.push(op.S.over.rows[0].v);
  }
  console.log(`${me ? '소련군' : '독일군'} ${how}: ${JSON.stringify(L)}, 빼앗은 칸 ${avg(c).toFixed(1)}`);
}
// 물러날 칸: 보낸 칸이 있으면 직접 싸운 수비대가 살아남을 자리가 있고, 비어 있으면 없다
{
  const cnt = {}; let bad = 0;
  for (let q = 1; q <= 12; q++) {
    const op = new OP.Op(D, { seed: q, me: q % 2 });
    while (!op.S.over) {
      let p = op.advance({ hand: 1 }); if (p.hold === 'pick') p = op.fightPick(p.fights.map(f => f.id));
      while (p.hold === 'fight') {
        const o = p.order, c = op.again(op.S.hold); cnt[o.back.length] = (cnt[o.back.length] || 0) + 1;
        for (const b of o.back) if (Math.abs(Math.hypot(b[0] - o.goal.pos[0], b[1] - o.goal.pos[1]) - 512) > 1) bad++;
        for (const u of c.A) if (o.back.some(b => { const a = o.units.find(e => e.id === u.id).pos; return a[0] === b[0] && a[1] === b[1]; })) bad++;
        // 실제로 물러나게 해 본다
        let live = 0; for (const u of c.D) { const t = new OP.Op(D, { load: op.save() }), v = t.unit(u.id), B = t.S.hold; t.fall(v, t.again(B).A, false, B.rep, true); if (v.men > 0) live++; }
        if (!!live !== !!o.back.length) bad++;
        p = op.fightAuto();
      }
    }
  }
  console.log(`물러날 칸의 수마다 전투: ${JSON.stringify(cnt)}, 틀림 ${bad}`); if (bad) process.exitCode = 1;
}
// 돌격대의 공병: 소총분대 하나를 대신한다. 병력과 화기와 부대 수는 그대로이고, 잃으면 다시 생기지 않는다
{
  let bad = 0, seen = 0; const S0 = D.units.filter(u => u.sap), men = D.units.filter(u => u.g.startsWith('257/')).reduce((a, u) => a + u.men, 0); if (S0.length !== 5 || men !== 3045) bad++;
  const op = new OP.Op(D, { seed: 3, me: 1 }), nr = new OP.Op({ ...D, units: D.units.map(u => ({ ...u, sap: 0 })) }, { seed: 3, me: 1 }), of = u => u.ro.L.filter(e => e.k === 's_sap');
  for (const q of S0) {
    const u = op.unit(q.id), v = nr.unit(q.id), all = r => r.rear + r.L.reduce((a, e) => a + (e.m ? e.m.length : e.c), 0); op.enlist(u); nr.enlist(v);
    if (of(u).length !== 1 || of(v).length || u.ro.L.length !== v.ro.L.length || u.men !== 330 || all(u.ro) !== 330 || JSON.stringify(u.eq) !== JSON.stringify(v.eq) || !of(u)[0].m.some(m => m[1] === 'dp28') || op.groups(u).find(g => g.k === 'rifle').u[1].k !== 's_sap') bad++;
    u.eq.dp -= 3; op.enlist(u); if (of(u).length !== 1) bad++; // 화기를 잃어도 소총분대부터 없어진다
    u.ro.L.splice(u.ro.L.indexOf(of(u)[0]), 1); u.ro.rear += 9; op.enlist(u); if (of(u).length) bad++;
  }
  for (let q = 1; q <= 6; q++) { const op = new OP.Op(D, { seed: q, me: 1 }); while (!op.S.over) { let p = op.advance({ hand: 1, auto: 1 }); if (p.hold === 'pick') p = op.fightPick(p.fights.map(f => f.id)); while (p.hold === 'fight') { const n = p.order.units.reduce((a, u) => a + u.groups.reduce((b, g) => b + g.u.filter(e => e.k === 's_sap').length, 0), 0); if (n && p.order.obs.length) seen++; if (n > 5) bad++; p = op.fightAuto(); } } }
  console.log(`돌격대의 공병: 공병과 장애물이 함께 나온 전투 ${seen}번, 틀림 ${bad}`); if (bad || !seen) process.exitCode = 1;
}
