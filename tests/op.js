// 작전 모드 시험: AI끼리 끝까지 돌려 규칙이 깨지지 않는지 보고 실제 결과와 견준다.  node tests/op.js [반복] [자세히 v 또는 -] [시작 시드]
const fs = require('fs'), path = require('path');
const src = ['op', 'op_cmd', 'op_ask', 'op_ai', 'op_polunino_map', 'op_polunino'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const { OP, OPS } = new Function(src + '\nreturn {OP,OPS};')(), D = OPS.polunino, N = +process.argv[2] || 40, V = process.argv[3] === 'v', S0 = +process.argv[4] || 1;
const bad = m => { throw Error(m); }, avg = a => a.reduce((p, q) => p + q, 0) / a.length, sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))); };
function check(op) {
  const S = op.S, side = {};
  for (const u of S.units) {
    if (!op.inn(u.x, u.y)) bad('지도 밖 ' + u.n); if (!isFinite(u.men + u.org + u.ammo) || u.men <= 0 || u.org < 0 || u.org > 100 || u.ammo < 0) bad('값 오류 ' + JSON.stringify(u));
    for (const k in u.eq) if (u.eq[k] < 0 || !Number.isInteger(u.eq[k])) bad('화기 수 ' + u.n + k + u.eq[k]);
    const k = u.x + ',' + u.y; if (side[k] !== undefined && side[k] !== u.s) bad('같은 칸에 양쪽 ' + k); side[k] = u.s;
    if (op.at(u.x, u.y, u.s).reduce((a, q) => a + q.sz, 0) > OP.STACK) bad('한도 초과 ' + k);
  }
}
const R = { key: [], div: [], ge: [], su: [], day1: [], deep: [], ammo: [], sh: [], tank: [] }, t0 = Date.now(), lv = {};
for (let q = S0; q < S0 + N; q++) {
  let op = new OP.Op(D, { seed: q, me: 1 }), first = null; const men0 = [0, 0]; D.units.forEach(u => { men0[u.s] += u.men; });
  while (!op.S.over) {
    if (q % 5 === 0) { const a = op.save(); op = new OP.Op(D, { load: a }); if (op.save() !== a) bad('저장이 달라짐'); }
    const r = op.advance({ auto: 1 }); check(op);
    if (op.S.turn === 4) R.day1.push(Math.max(...op.S.units.filter(u => u.s === 1 && u.g.startsWith('16')).map(u => u.y)));
    if (first === null && op.S.own[op.i(7, 16)] === 1) first = op.S.turn;
    if (V && q === S0) { const m = op.d.sites; console.log(`${r.date.m}/${r.date.d} ${r.date.p} 손실 ${r.loss} | 도착 ${r.arrive.map(a => a.n)}\n` + r.fights.map(f => `   (${f.x},${f.y}) ${f.a.join('+')} → ${f.d.join('+')} ${f.res} 손실 ${f.la}:${f.ld} 전차 ${f.ka}:${f.kd}`).join('\n')); }
  }
  const S = op.S, live = [0, 0]; S.units.forEach(u => { live[u.s] += u.men; }); for (const s of [0, 1]) if (live[s] + S.loss[s] > men0[s] || live[s] + S.loss[s] < men0[s] - 25 * 40) bad(`병력 합 ${live[s]}+${S.loss[s]}≠${men0[s]}`);
  const g = S.units.filter(u => u.s === 1 && u.g.startsWith('16')); R.key.push(first === null ? 99 : first); R.div.push(S.over.rows[1].v); R.ge.push(S.loss[0]); R.su.push(S.loss[1]); R.deep.push(S.over.rows[2].v); R.ammo.push(avg(g.map(u => u.ammo))); R.sh.push(S.art[1].sh); R.tank.push(g.reduce((a, u) => a + (u.eq.t34 || 0) + (u.eq.t70 || 0), 0)); lv[S.over.lv] = (lv[S.over.lv] || 0) + 1;
  if (V && q === S0) { for (let y = 0; y < 24; y++) console.log(String(y).padStart(2), [...Array(16)].map((_, x) => { const a = op.at(x, y); return a.length ? (a[0].s ? 'S' : 'G') + a.reduce((p, u) => p + u.sz, 0) : S.own[op.i(x, y)] ? ' +' : ' .'; }).join(' ')); }
}
const f = (n, a, h) => console.log(`${n.padEnd(22)} ${avg(a).toFixed(2)} ± ${sd(a).toFixed(2)}   실제 ${h}`);
console.log(`${N}번, ${Date.now() - t0}ms, 평가 ${JSON.stringify(lv)}`);
f('첫날 나아간 줄(y)', R.day1, '15 (폴루니노 북쪽 500m)'); console.log(`8일 안에 폴루니노 점령  ${(R.key.filter(v => v < 99).length / N * 100).toFixed(0)}%   실제 못 함`);
f('16근위 손실', R.div, '4000 이상'); f('소련 전체 손실', R.su, '자료 없음'); f('독일 손실', R.ge, '자료 없음'); f('16근위 탄약(정량)', R.ammo, '0.7'); f('소련 포탄(정량)', R.sh, '0.33~0.5'); f('255여단 남은 전차', R.tank, '자료 없음');
// 지휘 방식: 소련군의 공격은 한 턴 늦고, 독일군의 공격은 바로 나간다. 떼고 붙여도 병력과 화기의 합은 그대로다
const sum = (op, s) => { const o = { men: 0 }; for (const u of op.S.units) if (u.s === s) { o.men += u.men; for (const k in u.eq) if (u.eq[k]) o[k] = (o[k] || 0) + u.eq[k]; for (const k in u.broke) if (u.broke[k]) o['x' + k] = (o['x' + k] || 0) + u.broke[k]; } return JSON.stringify(Object.entries(o).sort()); };
let late = 0, soon = 0, held = 0, moved = 0;
for (let q = S0; q < S0 + 10; q++) for (const me of [0, 1]) {
  const op = new OP.Op(D, { seed: q, me }); let r = q + 3; const R = n => (r = (r * 48271) % 2147483647) % n;
  while (!op.S.over) {
    const S = op.S, mine = S.units.filter(u => op.mine(u) && op.fit(u)), foe = op.known(me); let u, e; for (const v of mine) { const f = foe.find(f => Math.abs(f.x - v.x) + Math.abs(f.y - v.y) === 1); if (f && !(me && op.planOf(v))) { u = v; e = f; break; } }
    if (me && S.plans.length) { const p = S.plans[R(S.plans.length)], was = JSON.stringify([p.to, p.art, p.u1]), k = R(5), lock = op.locked(p); k === 0 ? op.planEdit(p, { h: p.h + 1 }) : k === 1 ? op.planEdit(p, { art: R(5) }) : k === 2 ? op.planEdit(p, { to: [...p.to, [R(16), R(24)]] }) : k === 3 ? op.planEch(p, [...p.u1, ...p.u2][0]) : op.planEnd(p); if (lock && JSON.stringify([p.to, p.art, p.u1]) !== was) bad('내려간 명령이 바로 바뀜'); }
    if (!me) for (const v of mine.slice()) { if (!S.units.includes(v)) continue; const a = sum(op, 0), P = op.pieces(v), T = op.takers(v); if (P.length && T.length && !R(2) && op.give(v, T[R(T.length)], P[R(P.length)])) moved++; if (!R(6)) op.split(v); const w = op.at(v.x, v.y, 0).find(w => op.canMerge(v, w)); if (w && !R(3)) op.merge(v, w); if (!R(4)) v.res = 1; if (sum(op, 0) !== a) bad('떼고 붙이다 병력이나 화기가 바뀜'); check(op); if (new Set(S.units.map(x => x.id)).size !== S.units.length) bad('이름표가 겹침'); }
    let free = null; if (u && S.units.includes(u)) { const t = S.turn, w = op.command([u], e.x, e.y); if (me) { if (w === 'plan') { const p = op.planOf(u); if (t && p.h <= t) bad('소련군 공격이 바로 나감'); if (t) { free = u.n; late++; } } } else { if (w !== 'attack' || !u.atk) bad('독일군 공격이 나가지 않음'); soon++; } }
    const s1 = op.save(), b = new OP.Op(D, { load: s1 }); const rep = op.advance(); b.advance(); if (b.save() !== op.save()) bad('이어한 결과가 다름'); if (free && rep.fights.some(f => f.s === 1 && f.a.includes(free))) bad('계획한 턴에 공격함 ' + free); for (const f of rep.fights) if (f.came) held += f.came.length; check(op);
  }
}
if (!late || !soon || !held || !moved) bad(`지휘 방식이 쓰이지 않음 ${[late, soon, held, moved]}`); console.log(`지휘 방식: 소련군 계획 ${late}, 독일군 즉시 공격 ${soon}, 예비 출동 ${held}, 화기 넘김 ${moved}`);
// 상급의 요구: 신임은 포격과 보급만 바꾸고, 부대를 더하거나 빼지 않는다. 거절한 요구는 실패로 다시 벌하지 않는다
const asked = {};
for (const me of [0, 1]) for (const how of ['건의 없음', '거절', '미룸']) {
  const T = []; for (let q = S0; q < S0 + 10; q++) {
    let op = new OP.Op(D, { seed: q, me }); const seen = new Set();
    while (!op.S.over) {
      for (const a of op.openAsks()) { const n = op.S.units.length, t = op.S.trust, due = a.due; if (how === '거절' && op.canTalk(a)) { if (!op.askNo(a) || a.st !== 'no' || op.S.trust > t) bad('거절 오류'); } else if (how === '미룸' && op.canWait(a)) { if (!op.askWait(a) || a.due !== due + 4 || op.askWait(a) || op.askNo(a)) bad('미루기 오류'); } if (op.S.units.length !== n) bad('요구가 부대 수를 바꿈'); }
      if (op.S.turn % 7 === 3) { const s = op.save(); op = new OP.Op(D, { load: s }); if (op.save() !== s) bad('요구 저장이 달라짐'); }
      const r = op.advance({ auto: 1 }); check(op); for (const e of r.asks) if (e.ev !== 'new') { const k = e.id + e.ev; if (seen.has(e.id)) bad('요구가 두 번 끝남 ' + k); seen.add(e.id); const o = asked[e.id] = asked[e.id] || { done: 0, fail: 0 }; if (how === '건의 없음') o[e.ev]++; if (op.S.asks.find(a => a.id === e.id).due >= op.S.turn && e.ev === 'fail') bad('기한 전에 실패'); }
      if (!(op.S.trust >= 0 && op.S.trust <= 100) || op.guns(me) < 1 || op.favor(1 - me) !== 50) bad('신임 값 오류');
    }
    if (op.S.asks.some(a => a.st === 'open')) bad('끝나지 않은 요구'); if (op.S.asks.length !== D.asks.filter(a => a.s === me).length) bad('요구 수'); T.push(op.S.trust);
  }
  console.log(`상급의 요구: ${me ? '소련군' : '독일군'} ${how}, 끝난 뒤 신임 ${avg(T).toFixed(0)} (${Math.min(...T)}~${Math.max(...T)})`);
}
console.log('요구별 이룸/못 이룸: ' + Object.entries(asked).map(([k, o]) => `${k} ${o.done}/${o.fail}`).join(', '));
// 플레이어가 가만히 있거나 마구 명령해도 규칙이 깨지지 않아야 하고, 소련군이 가만히 있으면 좋은 평가를 받지 못해야 한다
for (const me of [0, 1]) for (const wild of [0, 1]) {
  const lv = {}, K = Math.max(3, Math.round(N / 5));
  for (let q = S0; q < S0 + K; q++) {
    const op = new OP.Op(D, { seed: q, me }); let r = q + 7; const R = n => (r = (r * 48271) % 2147483647) % n;
    while (!op.S.over) { if (wild) for (const u of op.S.units) if (op.mine(u) && !R(3)) { const x = R(16), y = R(24); op.command([u], x, y); } op.advance(); check(op); }
    lv[op.S.over.lv] = (lv[op.S.over.lv] || 0) + 1; if (op.S.over.lv === 'better') bad('제대로 싸우지 않았는데 좋은 평가');
  }
  console.log(`${me ? '소련군' : '독일군'} ${wild ? '마구 명령' : '가만히'}: ${JSON.stringify(lv)}`);
}
