// 작전 모드 시험: AI끼리 끝까지 돌려 규칙이 깨지지 않는지 보고 실제 결과와 견준다.  node tests/op.js [반복] [자세히 v 또는 -] [시작 시드]
const fs = require('fs'), path = require('path');
const src = ['util', 'op', 'op_cmd', 'op_ask', 'op_fight', 'op_ai', 'op_polunino_map', 'op_polunino'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const { OP, OPS } = new Function(src + '\nreturn {OP,OPS};')(), D = OPS.polunino, N = +process.argv[2] || 40, V = process.argv[3] === 'v', S0 = +process.argv[4] || 1;
const bad = m => { throw Error(m); }, avg = a => a.reduce((p, q) => p + q, 0) / a.length, sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))); };
// 처음에 있던 병사와 도착한 병사는 부대에 있거나, 손실이거나, 흩어진 부대의 남은 병사다. 한 명도 사라지거나 되살아나지 않는다
const PUT = [0, 1].map(s => t => D.units.reduce((a, u) => a + (u.s === s && (u.t || 0) <= t ? u.men : 0), 0));
function count(op, more = [0, 0]) { const S = op.S, live = [0, 0]; S.units.forEach(u => { live[u.s] += u.men; }); for (const s of [0, 1]) { const g = S.gone ? S.gone[s] : 0; if (live[s] + S.loss[s] + more[s] + g !== PUT[s](S.turn)) bad(`병력 합 ${s}: ${live[s]}+${S.loss[s]}+${more[s]}+${g}≠${PUT[s](S.turn)}`); } }
function check(op) {
  const S = op.S, side = {}; if (!S.hold) count(op);
  for (const u of S.units) {
    if (!op.inn(u.x, u.y)) bad('지도 밖 ' + u.n); if (!isFinite(u.men + u.org + u.ammo) || u.men <= 0 || u.org < 0 || u.org > 100 || u.ammo < 0) bad('값 오류 ' + JSON.stringify(u));
    for (const k in u.eq) if (u.eq[k] < 0 || !Number.isInteger(u.eq[k])) bad('화기 수 ' + u.n + k + u.eq[k]);
    const k = u.x + ',' + u.y; if (side[k] !== undefined && side[k] !== u.s) bad('같은 칸에 양쪽 ' + k); side[k] = u.s;
    if (op.at(u.x, u.y, u.s).reduce((a, q) => a + q.sz, 0) > OP.STACK) bad('한도 초과 ' + k);
  }
}
const R = { key: [], div: [], ge: [], su: [], day1: [], deep: [], ammo: [], sh: [], tank: [] }, t0 = Date.now(), lv = {};
for (let q = S0; q < S0 + N; q++) {
  let op = new OP.Op(D, { seed: q, me: 1 }), first = null;
  while (!op.S.over) {
    if (q % 5 === 0) { const a = op.save(); op = new OP.Op(D, { load: a }); if (op.save() !== a) bad('저장이 달라짐'); }
    const r = op.advance({ auto: 1 }); check(op);
    if (op.S.turn === 4) R.day1.push(Math.max(...op.S.units.filter(u => u.s === 1 && u.g.startsWith('16')).map(u => u.y)));
    if (first === null && op.S.own[op.i(7, 16)] === 1) first = op.S.turn;
    if (V && q === S0) { const m = op.d.sites; console.log(`${r.date.m}/${r.date.d} ${r.date.p} 손실 ${r.loss} | 도착 ${r.arrive.map(a => a.n)}\n` + r.fights.map(f => `   (${f.x},${f.y}) ${f.a.join('+')} → ${f.d.join('+')} ${f.res} 손실 ${f.la}:${f.ld} 전차 ${f.ka}:${f.kd}`).join('\n')); }
  }
  const S = op.S;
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
// 전투와 잇기: 가짜 전투 엔진이 아무 결과나 돌려줘도 병사와 화기가 맞아야 한다. 틀린 결과는 받지 않고 아무것도 바꾸지 않아야 한다
{
  const K = new Function(['util', 'data'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n') + '\nreturn {UNITS,ARTY,WEATHER};')();
  for (const k in OP.KIT) { const a = OP.KIT[k], b = K.UNITS[k]; if (!b || (a.c ? a.c !== b.crew : a.m.join() !== b.men.join())) bad('정원이 js/data.js 와 다름 ' + k); }
  const live = e => e.m ? e.m.length : e.c, lives = u => u.ro.L.reduce((a, e) => a + live(e), 0), n = { fight: 0, sent: 0, max: 0, wave: 0, wrong: 0, empty: 0, auto: 0, dead: [0, 0], win: 0, ka: 0, m120: 0, near: 0, late: 0, came: 0 }, ids = new Set();
  // 명단이 부대의 병력, 화기와 맞는가
  const roll = (op, u) => {
    const r = u.ro; if (lives(u) + r.rear !== u.men || r.men !== u.men || r.rear < 0) bad(`명단 ${u.n} ${lives(u)}+${r.rear}≠${u.men}`);
    for (const k in OP.TEAM[u.s]) { if (r.L.filter(e => e.q === k && !e.b).length !== (u.eq[k] || 0)) bad('명단의 화기 ' + u.n + ' ' + k); if (OP.EQ[k].v && r.L.filter(e => e.q === k && e.b).length > (u.broke[k] || 0)) bad('고장 차량 ' + u.n); }
    for (const e of r.L) if (e.m && new Set(e.m.map(m => m[0])).size !== e.m.length) bad('병사 번호가 겹침 ' + e.id); if (new Set(r.L.map(e => e.id)).size !== r.L.length) bad('부대 번호가 겹침');
  };
  const fake = (o, R) => { // 0~1 의 피해로 아무렇게나 싸운다
    const hurt = [R(), R()], units = [], come = R() < .5; for (const u of o.units) for (const g of u.groups) for (const e of g.u) {
      if (g.w && !(u.late && come)) { units.push({ id: e.id, st: 'never', ...(e.men ? { men: e.men } : { crew: e.crew, veh: 'ok' }) }); continue; }
      const st = R() < .1 ? 'surr' : R() < .1 ? 'out' : 'ok', h = hurt[u.s], ammo = { sa: +(e.ammo * R()).toFixed(3), gun: +(e.ammo * R()).toFixed(3) };
      if (e.men) { const men = e.men.filter(() => R() > h).map(m => m.slice()); if (men.length && R() < .2) men[0][1] = (e.men.find(m => /mg34|dp28/.test(m[1])) || men[0])[1]; units.push({ id: e.id, st, men, gun: R() < h / 2 ? 0 : 1, ammo }); }
      else { const veh = R() > h ? 'ok' : ['immob', 'gun', 'left', 'dead', 'burn'][Math.floor(R() * 5)]; units.push({ id: e.id, st, crew: veh === 'ok' ? e.crew : Math.floor(R() * (e.crew + 1)), veh, ammo }); }
    }
    return { v: 1, no: o.no, own: Math.floor(R() * 3) - 1, units };
  };
  for (let q = S0; q < S0 + Math.max(6, Math.round(N / 2)); q++) for (const me of [0, 1]) {
    let op = new OP.Op(D, { seed: q, me }), r = q * 7919 + me + 1; const R = () => (r = (r * 48271) % 2147483647) / 2147483647, again = () => { const a = op.save(); op = new OP.Op(D, { load: a }); if (op.save() !== a) bad('멈춘 동안의 저장이 달라짐'); }; let turns = 0;
    while (!op.S.over) {
      if (++turns > 40) bad('턴이 끝나지 않음'); const S = op.S;
      // 편성을 바꿔도 명단이 따라온다
      if (!me) for (const v of op.S.units.filter(u => u.s === 0)) { if (!op.S.units.includes(v)) continue; const P = op.pieces(v), T = op.takers(v), w = op.at(v.x, v.y, 0).find(w => op.canMerge(v, w)); if (P.length && T.length && R() < .3) op.give(v, T[Math.floor(R() * T.length)], P[Math.floor(R() * P.length)]); if (R() < .1) op.split(v); if (w && op.S.units.includes(w) && R() < .15) op.merge(v, w); }
      if (R() < .2) { const b = new OP.Op(D, { load: op.save() }); for (const u of b.S.units) if (u.ro) { b.enlist(u); roll(b, u); } }
      for (const u of op.S.units.filter(u => op.mine(u) && op.fit(u))) { const e = op.known(me).find(e => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) === 1); if (e && R() < .7) op.command([u], e.x, e.y); else if (R() < .3) op.command([u], D.hist.key[0], D.hist.key[1] + (me ? 0 : 1)); }
      const t = op.S.turn; let p = op.advance({ hand: 1 });
      if (p.hold === 'pick') { if (op.advance() !== null) bad('멈춘 동안 턴이 넘어감'); if (!p.fights.length || p.fights.some(f => !f.own.length || f.own.some(i => op.unit(i).s !== me))) bad('고를 전투'); again(); p = op.fightPick(p.fights.filter(() => R() < .7).map(f => f.id)); }
      while (p.hold === 'fight') {
        const s1 = op.save(), o = p.order; if (JSON.stringify(op.brief()) !== JSON.stringify(o) || op.save() !== s1) bad('명단을 부르는 것만으로 바뀜'); again(); if (JSON.stringify(op.pending().order) !== JSON.stringify(o)) bad('이어한 전투의 자료가 다름'); if (JSON.stringify(JSON.parse(JSON.stringify(o))) !== JSON.stringify(o)) bad('저장할 수 없는 값');
        const E = o.units.flatMap(u => u.groups.flatMap(g => g.u.map(e => ({ ...e, s: u.s, w: g.w })))), first = E.filter(e => !e.w); n.fight++; n.sent += E.length; n.max = Math.max(n.max, first.length); n.wave += first.length < E.length ? 1 : 0; if (first.length > OP.CAP || !E.length) bad('부대 수 ' + first.length); for (const s of [0, 1]) { const all = E.filter(e => e.s === s).length, now = first.filter(e => e.s === s).length; if (now < Math.min(all, 28)) bad(`작은 쪽이 뒤 물결로 밀림 ${now}/${all}`); } if (new Set(E.map(e => e.id)).size !== E.length) bad('같은 부대를 두 번 넘김');
        for (const s of [0, 1]) if (!first.some(e => e.s === s)) n.empty++; for (const e of E) if (!K.UNITS[e.k] || K.UNITS[e.k].s !== e.s || (e.men ? !e.men.length : e.crew < 1)) bad('넘긴 부대 ' + JSON.stringify(e));
        for (const u of o.units) { roll(op, op.unit(u.id)); if (!(u.pos[0] >= 0 && u.pos[0] <= o.field.w && u.pos[1] >= 0 && u.pos[1] <= o.field.h)) bad('전장 밖'); } if (o.arty.some(a => !K.ARTY[a.k] || K.ARTY[a.k].s !== a.s) || !K.WEATHER[o.weather]) bad('포병이나 날씨'); n.m120 += o.arty.some(a => a.k === 'b_120') ? 1 : 0;
        const mx = s => { const L = o.units.filter(u => u.s === s && !u.near && !u.late); return L.reduce((a, u) => a + u.pos[0], 0) / L.length; }; if (mx(1) < mx(0)) bad('소련군이 동쪽에 있지 않음'); if (o.field.z.m.length !== 625 || o.field.z.m.some(v => !(v > 100 && v < 300)) || !['road', 'water', 'rail', 'wood'].every(k => o.field[k].every(L => (L.p || L).every(p => p.every(v => v >= -201 && v <= o.field.w + 201))))) bad('전장 자료'); if (!['steppe', 'village', 'forest', 'marsh', 'town', 'city'].includes(o.field.theme) || o.field.road.some(q => !['dirt', 'paved'].includes(q.k)) || o.field.water.some(q => !(q.w > 0)) || o.field.vil.some(v => !(v.r > 0) || !['wood', 'brick'].includes(v.kind))) bad('전장 자료의 종류');
        if (R() < .1) { n.auto++; p = op.fightAuto(); continue; }
        const res = fake(o, R), s2 = op.save(), i = Math.floor(R() * res.units.length), copy = () => JSON.parse(JSON.stringify(res));
        const wrong = [x => { x.no = 'x'; }, x => { x.units.splice(i, 1); }, x => { x.units.push({ ...x.units[i] }); }, x => { x.own = 2; }, x => { const e = x.units.find(e => e.men); e.men = [...e.men, [999, 'k98']]; }, x => { const e = x.units.find(e => e.men && e.men.length); if (e) e.men.push(e.men[0]); else x.no = 0; }, x => { x.units[i].st = '?'; }, x => { x.units.find(e => e.ammo).ammo.sa = 9; }];
        for (const f of wrong) { const x = copy(); f(x); if (!op.fightDone(x).err || op.save() !== s2) bad('틀린 결과를 받아들임 ' + f); n.wrong++; }
        // 옆 거점과 늦게 오는 예비: 전투단이 지킬 때만, 전장 안의 다른 칸에서, 공격받지 않고 아직 싸우지 않은 부대만
        { const b = new OP.Op(D, { load: op.save() }), h = b.S.hold.cur; delete h.stop; delete h.N; delete h.R; const w = b.brief(); if (w.stop || w.units.some(u => u.near || u.late) || w.units.length !== o.units.filter(u => !u.near && !u.late).length) bad('이 규칙 전에 멈춘 전투가 달라짐'); if (b.fightDone(fake(w, () => .4)).err) bad('이 규칙 전에 멈춘 전투를 끝내지 못함'); }
        const NB = o.units.filter(u => u.near || u.late), hold = op.S.hold, ce = op.again(hold), at0 = {}; if (o.stop !== .5) bad('공격 그치기의 문턱'); if (NB.length && o.att === 0) bad('소련군이 지키는데 옆 부대가 옴'); if (NB.filter(u => u.late).length > 1) bad('예비가 둘'); if (o.seen.some(e => NB.some(u => u.late && u.id === e.id))) bad('오기 전의 예비를 미리 알림');
        for (const q of NB) { const u = op.unit(q.id), dx = Math.abs(u.x - ce.x), dy = Math.abs(u.y - ce.y); at0[q.id] = [u.x, u.y]; if (u.s !== ce.s || !(dx + dy) || dx > 2 || dy > 2 || hold.busy.includes(op.i(u.x, u.y)) || u.bat === op.S.turn) bad('옆 부대 ' + u.n); if (q.near ? q.groups.some(g => g.w) : dx + dy !== 1 || q.late !== 15 || q.groups.some(g => g.w !== 1)) bad('옆 부대의 물결 ' + u.n); }
        if (NB.filter(u => u.near).flatMap(u => u.groups).reduce((a, g) => a + g.u.length, 0) > 30) bad('옆 부대가 너무 많음'); n.near += NB.some(u => u.near) ? 1 : 0; n.late += NB.some(u => u.late) ? 1 : 0;
        const M = new Map(res.units.map(e => [e.id, e])), before = {}, L0 = op.S.hold.rep.loss.slice(); for (const u of o.units) before[u.id] = { men: op.unit(u.id).men, dead: u.groups.flatMap(g => g.u).reduce((a, e) => { const x = M.get(e.id), was = e.men ? e.men.length : e.crew; return a + (x.st === 'never' ? 0 : was - (x.st === 'surr' ? 0 : e.men ? x.men.length : x.crew)); }, 0) };
        const S = op.S, rep = S.hold.rep, k = rep.fights.length; p = op.fightDone(res); if (p.err) bad('바른 결과를 물리침: ' + p.err); if (op.fightDone(res).err === undefined) bad('같은 결과를 두 번 받음'); const f = rep.fights[k], dead = [0, 0]; for (const u of o.units) dead[u.s] += before[u.id].dead; n.dead[0] += dead[0]; n.dead[1] += dead[1]; if (!f.hand || f.us.length !== o.units.filter(u => u.s === me).length || f.us.some(x => !!x.near !== !!o.units.find(u => u.id === x.id).near) || f.us.some(x => x.men0 !== before[x.id].men || x.men !== x.men0 - before[x.id].dead || Object.values(x.lost).some(v => !(v > 0)))) bad('부대별 결과'); n.ka += f.ka + f.kd;
        if ([f.s === 0 ? f.la : f.ld, f.s === 1 ? f.la : f.ld].some((v, s) => s === f.s ? v !== dead[s] : v < dead[s])) bad(`손실 ${f.la}:${f.ld} ≠ ${dead}`); if (f.res === 'win') n.win++;
        if (p.hold) for (const q of NB) { const u = op.unit(q.id); if (!u) continue; const in_ = q.groups.some(g => g.u.some(e => M.get(e.id).st !== 'never')), home = u.x === at0[q.id][0] && u.y === at0[q.id][1]; if (q.near && !home) bad('옆 거점이 자리를 옮김'); if (q.late && !in_ && !home) bad('오지 않은 예비가 옮겨짐'); if (q.late && in_ && res.own !== 1 - ce.s && u.x === ce.x && u.y === ce.y) n.came++; }
        for (const u of o.units) { const v = op.unit(u.id); if (v && before[u.id].men - before[u.id].dead < v.men) bad('되살아난 병사 ' + u.n); for (const e of (v && v.ro ? v.ro.L : [])) ids.add(e.id); }
      }
      if (p.hold) bad('끝나지 않은 전투'); if (p.t !== t || op.S.turn !== t + 1 || op.S.hold) bad('턴이 제대로 끝나지 않음'); check(op);
    }
  }
  // 뒤가 우군으로 꽉 찼으면 지나서 빠지고, 적에게 에워싸였으면 무너진다
  for (const ring of [0, 1]) {
    const op = new OP.Op(D, { seed: 1, me: 0 }), S = op.S, u = S.units.find(u => u.s === 0 && u.sz === 2), foe = S.units.filter(u => u.s === 1).slice(0, 4), pals = S.units.filter(q => q.s === 0 && q !== u).slice(0, 8), men = u.men, X = 7, Y = 16, rep = { loss: [0, 0], moves: { [u.id]: [[X, Y]] }, fights: [] };
    S.units = [u, ...foe.slice(0, 3 + ring), ...(ring ? [] : pals)]; [u.x, u.y] = [X, Y]; [[0, -1], [0, 1], [1, 0], [-1, 0]].forEach(([a, b], i) => { if (foe[i]) [foe[i].x, foe[i].y] = [X + a, Y + b]; }); if (!ring) for (const q of pals) [q.x, q.y] = [X - 1, Y]; if (!ring && op.room(X - 1, Y, 0, u.sz)) bad('옆 칸이 차지 않음');
    op.fall(u, [], false, rep, 1); const P = rep.moves[u.id];
    if (ring ? u.men : u.men !== men || u.x === X && u.y === Y || !op.room(u.x, u.y, 0, 0) || op.at(u.x, u.y, 1).length || P.length < 3 || P.some((p, i) => i && Math.abs(p[0] - P[i - 1][0]) + Math.abs(p[1] - P[i - 1][1]) !== 1)) bad('물러나기 ' + (ring ? '포위' : '꽉 찬 우군 칸') + ' ' + JSON.stringify([men, u.men, P]));
  }
  if (!n.win || !n.auto || !n.wave || !n.m120 || !n.near) bad('시험하지 못한 경우가 있음 ' + JSON.stringify(n)); if (n.empty) bad('한쪽이 빈 전투 ' + n.empty);
  console.log(`옆 거점이 도운 전투 ${n.near}번, 예비가 오는 전투 ${n.late}번 (와서 칸에 남음 ${n.came}번)`);
  console.log(`전투와 잇기: 전투 ${n.fight}번, 넘긴 부대 평균 ${(n.sent / n.fight).toFixed(0)}개, 첫 물결 최대 ${n.max}개, 나눠 들어간 전투 ${n.wave}번, 도중에 자동 판정 ${n.auto}번, 물리친 틀린 결과 ${n.wrong}개, 병사 수 오차 0`);
}
// 도착표를 고치기 전에 시작한 저장(rev 가 없다)은 옛 도착표를, 새 작전은 새 도착표를 따른다. 어느 쪽이든 화기는 꼭 한 번 온다
for (const old of [0, 1]) for (const stop of [0, 2, 3, 10, 16, 21]) for (let q = 1; q <= 3; q++) {
  let op = new OP.Op(D, { seed: q, me: q % 2 }); const got = {}, note = r => { for (const a of r.arrive) got[a.n] = (got[a.n] || []).concat(r.t + 1); }; if (old) delete op.S.rev;
  while (!op.S.over) { if (op.S.turn === stop) op = new OP.Op(D, { load: op.save() }); note(op.advance({ auto: 1 })); }
  for (const a of D.assets) { const t = old && a.was ? a.was.t : a.t; if (String(got[a.n]) !== String(t)) bad(`${old ? '옛' : '새'} 저장(턴 ${stop})의 ${a.n}: 턴 ${got[a.n]}에 옴, 맞는 턴 ${t}`); }
}
console.log('옛 저장과 새 작전의 화기 도착: 맞음');
