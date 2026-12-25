// 작전 모드 시험: AI끼리 끝까지 돌려 규칙이 깨지지 않는지 보고 실제 결과와 견준다.  node tests/op.js [반복] [자세히 v 또는 -] [시작 시드]
const fs = require('fs'), path = require('path');
const src = ['op', 'op_ai', 'op_polunino_map', 'op_polunino'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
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
// 플레이어가 가만히 있거나 마구 명령해도 규칙이 깨지지 않아야 하고, 소련군이 가만히 있으면 좋은 평가를 받지 못해야 한다
for (const me of [0, 1]) for (const wild of [0, 1]) {
  const lv = {}, K = Math.max(3, Math.round(N / 5));
  for (let q = S0; q < S0 + K; q++) {
    const op = new OP.Op(D, { seed: q, me }); let r = q + 7; const R = n => (r = (r * 48271) % 2147483647) % n;
    while (!op.S.over) { if (wild) for (const u of op.S.units) if (op.mine(u) && !R(3)) { const x = R(16), y = R(24); op.order(u, x, y, op.known(me).some(e => e.x === x && e.y === y)); } op.advance(); check(op); }
    lv[op.S.over.lv] = (lv[op.S.over.lv] || 0) + 1; if (op.S.over.lv === 'better') bad('제대로 싸우지 않았는데 좋은 평가');
  }
  console.log(`${me ? '소련군' : '독일군'} ${wild ? '마구 명령' : '가만히'}: ${JSON.stringify(lv)}`);
}
