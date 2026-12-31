// 거점의 모양: 참호, 교통호, 무기 자리, 엄폐호 (js/works.js, STRONGPOINTS.md):  node tests/works.js
const G = require('./battle.js'), fs = require('fs'), { ST, WKS, POSE } = G, O = JSON.parse(fs.readFileSync(__dirname + '/order.json')); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'OK  ' : '틀림', n); }, copy = o => JSON.parse(JSON.stringify(o)), dist = (a, b, c, d) => Math.hypot(a - c, b - d), DF = 1 - O.att;
const mk = (works, round, f) => { const o = copy(O); o.dig = [1, 1]; for (const g of o.units.find(u => u.s === DF).groups) g.w = 0; if (works !== undefined) o.works = works; if (round) o.round = round; if (f) f(o); const s = new G.Sim({ ...G.Sim.fromOrder(o), mg: 2 }) /* 진지의 규칙만 본다. 땅은 예전 것으로 고정한다 */, C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start(); return [s, C]; };
const sig = s => JSON.stringify([s.rng.s, s.holes, s.units.map(u => [u.x, u.y, u.st, u.men.map(m => [m.x, m.y, m.ok])])]);
{ // 값이 없으면 전과 같다
  const [a, A] = mk(), [b, B] = mk(0); for (const [s, C] of [[a, A], [b, B]]) { C.forEach(c => c.think()); for (let i = 0; i < 600; i++) s.step(); } ok('등급이 없거나 0이면 아무것도 바뀌지 않는다', !a.works && !b.works && sig(a) === sig(b));
}
const big = o => { const U = o.units.find(u => u.s === DF); for (let i = 0; i < 6; i++) { const g = copy(U.groups[1]); for (const e of g.u) e.id += 'x' + i; U.groups.push(g); } }; // 예비가 있는 수비대
{ // 등급마다의 모양
  const [p] = mk(1), sq = p.units.filter(u => u.s === DF && u.k.includes('sq') && p.active(u) && !p.map.bldAt(u.x, u.y)), wide = u => { const R = u.men.map(m => (m.gx - u.x) * -Math.sin(u.h) + (m.gy - u.y) * Math.cos(u.h)); return Math.max(...R) - Math.min(...R); };
  ok(`1등급: 참호는 없고 분대가 30m 안에 있다 (${Math.max(...sq.map(wide)).toFixed(0)}m)`, !p.works.T.length && !p.works.D.length && sq.length && sq.every(u => wide(u) <= 31));
  const [s] = mk(2), W = s.works, F = W.T.filter(t => t.k === 'fire'), C = W.T.filter(t => t.k === 'comm'), len = t => s.wksGeo().L.find(g => g.t === t).len; ok(`2등급: 참호 ${F.length}, 교통호 ${C.length}, 엄폐호 ${W.D.length}`, F.length > 0 && C.length > 0);
  ok('엄폐호는 50~100m 뒤에 있고 교통호가 잇는다', C.every(t => { const d = W.D.find(d => d.id === t.b), f = F.find(f => f.id === t.a), e = t.p.at(-1), l = dist(...t.p[0], d.x, d.y); return e[0] === d.x && e[1] === d.y && f.p.some(q => dist(...q, ...t.p[0]) < .1) && l > 49 && l < 101; }));
  ok('건물이나 물에 파지 않는다', W.T.every(t => t.p.every(q => !s.wksBad(...q)))); ok('분대가 참호 안에 선다', s.units.filter(u => u.s === DF && u.men.some(m => m.cv === 1 && s.wksLoc(m.x, m.y, .9))).length >= F.length - 1); ok('무기 자리', W.N.some(n => n.k === 'mg') && W.N.some(n => n.k === 'at'));
  { // 본부와 관측반
    const H = s.units.filter(u => u.s === DF && s.wksHQ(u) && u.rk !== 'open' && s.active(u) && !s.fixed(u) && !s.map.bldAt(u.x, u.y)), N = W.D.filter((d, i) => s.wksLone(i)), of = u => N.find(d => dist(d.x, d.y, u.x, u.y) <= WKS.hq[1] + .1); ok(`본부와 관측반 ${H.length}개 가운데 ${H.filter(of).length}개에 자기 엄폐호`, H.length > 0 && H.filter(of).length >= H.length * .7 && N.length + C.length === W.D.length); ok('1등급에는 없다', !p.works.D.length);
    ok('구덩이와 겹치지 않고 입구가 부대를 본다', N.every(d => s.units.every(e => e.s !== DF || !s.active(e) || e.men.every(m => dist(m.gx, m.gy, d.x, d.y) > 4.9)) && H.some(u => { const a = Math.atan2(u.y - d.y, u.x - d.x) - d.h; return Math.cos(a) > .99; })));
  }
  const nf = s => s.works.T.filter(t => t.k === 'fire').length, [q] = mk(3, 0, big), [r] = mk(3, 1, big); ok(`사방이면 예비도 참호를 받는다 (${nf(q)} → ${nf(r)})`, nf(r) > nf(q) && r.works.D.every(d => d.lv === 3)); const L = G.Sim.load(s.save()); ok('저장', JSON.stringify(L.works) === JSON.stringify(W) && L.wksGeo().S.length === s.wksGeo().S.length); ok('병력은 그대로', p.mcount === s.mcount && q.mcount === r.mcount);
}
// 분대 하나만 남기고 포탄을 떨어뜨린다. n: 떨어뜨릴 수, he: 폭약, at: 참호에서 벗어난 거리
const lab = (works = 2, q = 1) => { const [s] = mk(works), [C, f, u] = s.works.T.filter(t => t.k === 'comm').map(C => { const f = s.works.T.find(t => t.id === C.a); return [C, f, s.units.find(u => u.s === DF && s.active(u) && u.men.length > 5 && u.men.filter(m => { const l = s.wksLoc(m.x, m.y, .9); return l && (l.g.t === f || l.g.t === C); }).length > 4)]; }).find(q => q[2]); for (const e of s.units) if (e !== u) e.st = ST.GONE; s.waves = () => {}; s.updObjs = () => {}; s.missions = []; s.rng = new G.RNG(q * 7919 + 13); return [s, u, s.works.D.find(d => d.id === C.b), f]; };
const shell = (s, u, w = .45, off = 25) => { s.blast(u.x + off, u.y, .001, 81, -1, -1, 1); s.wksHit(u, w); }, live = u => u.men.filter(m => m.ok).length, inn = (u, k = 2) => u.men.filter(m => m.ok && m.du === k).length, foe = (s, u, D) => { const e = s.units.find(e => e.s !== DF && e.men.length > 5 && e.cls === 'inf'); e.st = ST.OK; s.place(e, u.x + Math.cos(u.h) * D, u.y + Math.sin(u.h) * D, u.h + Math.PI); s.known[DF][e.id] = { x: e.x, y: e.y, seen: s.t, r: 0, lv: 2, q: 1 }; return e; };
{ // 포격 때의 대피
  const [s, u, d] = lab(), n = live(u), x = u.x, y = u.y; let out = 0, tmax = 0, dug = 0; for (let i = 0; i < 900; i++) { if (i % 50 === 0) shell(s, u); s.step(); if (inn(u)) { tmax = tmax || s.t; const M = s.snapshot().M; dug = Math.max(dug, u.men.filter((m, j) => M[(u.mi + j) * 6 + 2] === POSE.DUG).length); } for (const m of u.men) if (m.du === 1 && m.v > 0 && !m.tn) out++; }
  ok(`포격이 이어지면 들어간다 (${n}명 가운데 ${inn(u)}명, 첫 사람 ${tmax.toFixed(0)}초)`, inn(u) >= 4 && inn(u) <= WKS.cap && tmax < 60); ok('감시병이 둘 넘게 남는다', n - inn(u) - inn(u, 1) >= 2); ok('안에 있는 병사는 화면에 DUG로 적힌다', dug >= 4); ok(`참호를 벗어나지 않고 옮긴다 (벗어난 걸음 ${out})`, out < 5); ok('분대의 자리는 그대로', dist(x, y, u.x, u.y) < 1);
  const L = G.Sim.load(s.save()), v = L.units[u.id]; for (let i = 0; i < 100; i++) { L.step(); s.step(); } ok('저장하고 이어도 같다', JSON.stringify(v.men.map(m => [m.x, m.y, m.du])) === JSON.stringify(u.men.map(m => [m.x, m.y, m.du]))); ok('직격이 아니면 안은 무사하다', live(u) === n);
  for (let i = 0; i < 900; i++) s.step(); ok('그치면 자리로 돌아온다', u.men.every(m => !m.du && dist(m.x, m.y, m.gx, m.gy) < 1.5) && u.sh === undefined);
}
// 본부 하나만 남긴다. side: 어느 편의 본부가 쓰는가
const hq = (works, side) => {
  const [s] = mk(works), by = d => s.units.find(u => u.s === DF && s.wksHQ(u) && s.active(u) && dist(u.x, u.y, d.x, d.y) < WKS.hq[1] + .1), i = s.works.D.findIndex((d, i) => s.wksLone(i) && by(d)), d = s.works.D[i], h = by(d), u = side === DF ? h : s.units.find(u => u.s === side && s.wksHQ(u));
  for (const e of s.units) if (e !== u) e.st = ST.GONE; if (u !== h) { u.st = ST.OK; s.place(u, h.x, h.y, h.h); } s.waves = s.updObjs = () => {}; s.missions = []; for (let k = 0; k < 50; k++) s.step(); return [s, u, d, i];
};
for (const side of [DF, 1 - DF]) for (const works of [2, 3]) { // 본부의 대피. 적의 본부가 빼앗아도 쓴다
  const [s, u, d, i] = hq(works, side), n = live(u), tick = k => { while (k--) s.step(); }; for (let k = 0; k < 8; k++) { shell(s, u); tick(50); } ok(`${side === DF ? '' : '빼앗은 '}본부 ${n}명 가운데 ${inn(u)}명이 들어간다 (${works}등급)`, inn(u) === n - 1 && u.sh === i);
  const L = G.Sim.load(s.save()); for (let k = 0; k < 100; k++) L.step(); tick(100); ok('저장해도 같다', JSON.stringify(L.units[u.id].men) === JSON.stringify(u.men));
  if (works === 2) { tick(600); ok('그치면 돌아온다', u.men.every(m => !m.du && dist(m.x, m.y, m.gx, m.gy) < 1.5) && u.sh === undefined && live(u) === n); } else { s.blast(d.x, d.y, 1, 82, -1, -1, 1); ok('82mm 직격을 견딘다', !d.st && inn(u) === n - 1); s.blast(d.x, d.y, 6.8, 152, -1, -1, 1); ok('152mm에 무너진다', d.st === 1); }
}
{ // 기관총 자리: 두 사람이 구덩이 안에 있고, 자리를 다시 잡아도 구덩이의 병사로 셈한다
  const [s] = mk(2), n = s.works.N.find(n => n.k === 'mg'), u = s.units.find(u => u.s === DF && s.active(u) && dist(u.x, u.y, n.x, n.y) < .1), m = u.men, inn = () => m.slice(0, 2).every(e => dist(e.x, e.y, n.x, n.y) < .95); for (const e of s.units) if (e !== u) e.st = ST.GONE; s.waves = s.updObjs = () => {}; s.missions = []; for (let i = 0; i < 50; i++) s.step();
  ok('사수와 부사수가 지름 1.5m 안에 있다', inn()); ok('가슴 위가 나온 병사로 셈한다', m.slice(0, 2).every(e => s.eff(e) === POSE.HOLE)); u.h += 1.2; u.gs = 0; for (let i = 0; i < 100; i++) s.step(); ok('총을 크게 돌려도 그대로', inn() && m.slice(0, 2).every(e => s.eff(e) === POSE.HOLE)); u.supp = 80; u.hitT = s.t; for (let i = 0; i < 12; i++) { u.supp = 80; s.step(); } ok('눌리면 몸을 숨긴다', m.slice(0, 2).every(e => s.eff(e) === POSE.HOLED)); m[1].ft = s.t; u.supp = 80; for (let i = 0; i < 5; i++) s.step(); ok('쏘는 동안은 드러난다', s.eff(m[1]) === POSE.HOLE);
}
{ // 폐허와 본 참호
  const [s] = mk(2), [x, y] = s.works.T[0].p[2]; ok('폐허가 아닌 자리에 있다', !s.wksBad(x, y)); s.map.t[s.map.ci(x, y)] = 12; ok('폐허에는 놓지 않는다', s.wksBad(x, y)); s.works.kn['t0:1'] = 12.5; ok('본 참호를 저장에 남긴다', G.Sim.load(s.save()).works.kn['t0:1'] === 12.5);
}
{ // 적이 가까우면
  { // 가벼운 포탄 한두 발, 멀리서도 쏠 수 있는 적
    const run = (s, u, L, w, n = 300, e) => { let k = 0, dk = 0, b = 0; for (let i = 0; i < n; i++) { if (L.includes(i)) shell(s, u, w); if (e) s.known[DF][e.id] = { x: e.x, y: e.y, seen: s.t, r: 0, lv: 2, q: 1 }; s.step(); k = Math.max(k, u.men.filter(m => m.ok && m.du === 1 || m.du === 2).length); dk = Math.max(dk, u.dk); b = Math.max(b, inn(u, 1)); } return [k, dk, b]; }, every = (n, k) => Array.from({ length: k }, (_, i) => i * n);
    const go = (L, w) => { const [s, u] = lab(); return run(s, u, L, w)[0]; }; ok('50mm 한 발, 네 발에는 들어가지 않는다', !go([0], .12) && !go(every(40, 4), .12)); ok('82mm 두 발에는 들어가지 않고 이어지면 들어간다', !go([0, 30], .42) && go(every(40, 5), .42) > 3); ok('122mm 두 발이면 들어간다', !go([0], 3.6) && go([0, 60], 3.6) > 3);
    { const [s, u] = lab(); run(s, u, every(50, 12), .45, 600); const k = inn(u); let i = 0; while (!u.men.some(m => m.du === 3) && i++ < 400) s.step(); const m = run(s, u, [0, 30], .12, 500); ok(`나오던 병사는 50mm 두 발에 되돌아가지 않는다 (${k} → ${inn(u)})`, k > 3 && !m[2] && !u.men.some(m => m.ok && m.du)); }
    const far = (s, u) => { for (const a of [0, .2, -.2, .4, -.4, .7, -.7]) { const h = u.h; u.h = h + a; const e = foe(s, u, 260); u.h = h; e.orders = []; if (s.losP(u, e.x, e.y, 1) > .05) return e; } return null; };
    { const [s, u] = lab(), e = far(s, u); ok('260m에 보이는 적이 있다', !!e); const [k, dk] = run(s, u, every(50, 6), 3.6, 300, e); ok('쏠 수 있는 적이 있으면 큰 포격에도 남고 고개도 숙이지 않는다', !k && !dk); }
    { const [s, u] = lab(); run(s, u, every(50, 12), .45, 600); const k = inn(u), e = far(s, u); run(s, u, every(50, 6), .45, 350, e); ok(`들어가 있다가 그런 적이 나타나면 포탄 속에서도 나온다 (${k} → ${inn(u)})`, k > 3 && !u.men.some(m => m.ok && m.du)); }
    { const [s, u] = lab(), e = far(s, u); s.known[DF][e.id] = { x: e.x, y: e.y, seen: s.t, r: 0, lv: 2, q: 1 }; ok('숨어서 기다리는 분대는 쏘기로 한 거리만 따진다', s.wksShot(u) && !(u.hide = 2, u.hd = 140, s.wksShot(u)) && (u.hd = 220, s.wksShot(u))); u.hide = 0; s.known[DF][e.id].lv = 1; ok('소리로만 아는 적은 따지지 않는다', !s.wksShot(u)); }
  }
  const [s, u] = lab(); foe(s, u, 80); for (let i = 0; i < 200; i++) { if (i % 50 === 0) shell(s, u); s.step(); } ok('적이 가까우면 들어가지 않는다', !u.men.some(m => m.du)); const [a, b] = lab(); for (let i = 0; i < 700; i++) { if (i % 50 === 0) shell(a, b); a.step(); } const k = inn(b), e = foe(a, b, 90); for (let i = 0; i < 20; i++) a.step(); const k1 = inn(b); for (let i = 0; i < 100; i++) { a.known[DF][e.id] = { x: e.x, y: e.y, seen: a.t, r: 0, lv: 2, q: 1 }; a.step(); } ok(`적이 90m면 바로 나온다 (${k} → ${k1} → ${inn(b)})`, k > 3 && !inn(b)); { const [a, b] = lab(); for (let i = 0; i < 700; i++) { if (i % 50 === 0) shell(a, b); a.step(); } const e = foe(a, b, 50); for (let i = 0; i < 60; i++) { if (i % 20 === 0) shell(a, b); a.known[DF][e.id] = { x: e.x, y: e.y, seen: a.t, r: 0, lv: 2, q: 1 }; a.step(); } ok('50m면 포탄이 떨어져도 나온다', !inn(b)); } const [c, g] = lab(); for (let i = 0; i < 700; i++) { if (i % 50 === 0) shell(c, g); c.step(); } c.order(g, 'quick', g.x + 60, g.y); for (let i = 0; i < 10; i++) c.step(); ok('명령을 받아도 나온다', !inn(g));
}
{ // 제압과 공황
  const [s, u] = lab(); for (let i = 0; i < 700; i++) { if (i % 50 === 0) shell(s, u); s.step(); } const a = u.supp; s.addSupp(u, 10); const b = u.supp - a, k = u.sh; delete u.sh; const c = u.supp; s.addSupp(u, 10); ok(`안에 있는 만큼 덜 눌린다 (${b.toFixed(1)}, 모두 밖이면 ${(u.supp - c).toFixed(1)})`, b < (u.supp - c) * .7); u.sh = k; u.st = ST.PANIC; u.supp = 90; s.flee(u, 60); ok('참호 안의 겁먹은 분대는 뛰어나가지 않는다', !u.orders.length); u.st = ST.BROKEN; s.flee(u, 120); ok('패주하면 달아난다', u.orders.length === 1);
}
{ // 직격
  const fill = (lv, he, off) => { const [s, u, d] = lab(lv); for (let i = 0; i < 700; i++) { if (i % 50 === 0) shell(s, u); s.step(); } const n = inn(u), w = u.men.filter(m => m.du === 2); s.blast(d.x + off, d.y, he, 122, -1, -1, 1); return [d.st, n, w.filter(m => !m.ok).length]; }; const a = fill(2, .42, 0), b = fill(2, 3.6, 0), c = fill(3, 3.6, 0), e = fill(2, 3.6, 5), f = fill(3, 50, 5);
  ok('박격포탄 직격은 견딘다', !a[0] && !a[2] && a[1] > 3); ok(`2등급은 122mm 직격에 무너진다 (${b[1]}명 가운데 ${b[2]}명)`, b[0] === 1 && b[2] > 0); ok('3등급은 122mm를 견딘다', !c[0] && !c[2]); ok('5m 옆의 122mm는 괜찮다', !e[0] && !e[2]); ok('50kg 폭탄은 옆에 떨어져도 무너뜨린다', f[0] === 1);
}
{ // 엄폐: 참호에서 걷는 병사와 트인 땅에서 걷는 병사
  const [s, u] = lab(), m = u.men[0]; m.p = POSE.WALK; m.v = 2; m.tn = 1; ok('참호에서 걸어도 구덩이의 자세로 셈한다', s.eff(m) === POSE.HOLE && s.graze(m) === s.graze({ ...m, p: POSE.HOLE, v: 0 })); m.tn = 0; ok('밖에서는 그대로', s.eff(m) === POSE.WALK);
  const hit = tn => { let h = 0; for (let q = 0; q < 60; q++) { const [s, u] = lab(2, q + 1), n = live(u); for (const m of u.men) { m.p = POSE.WALK; m.v = 2; m.cv = 0; m.tn = tn; } s.blast(u.x + 8, u.y, .42, 82, -1, -1, 1); h += n - live(u); } return h; }, A = hit(0), B = hit(1); ok(`8m 옆의 82mm에 걷던 병사가 쓰러진 수: 밖 ${A}, 참호 ${B}`, B < A * .6);
}
{ // 빼앗은 편도 똑같이 쓴다. 길은 참호를 따라간다
  const [s, u, d, f] = lab(), e = s.units.find(e => e.s !== DF && e.men.length > 5 && e.cls === 'inf'); u.st = ST.GONE; e.st = ST.OK; e.orders = []; s.place(e, ...f.p[f.p.length >> 1], f.h + Math.PI); for (let i = 0; i < 900; i++) { if (i % 50 === 0) shell(s, e); s.step(); } ok(`빼앗은 분대도 들어간다 (${inn(e)}명)`, inn(e) > 2);
  const [a, b, c] = lab(); a.order(b, 'move', c.x, c.y); const P = b.orders[0].path; ok('엄폐호까지 교통호로 간다', P.length > 4 && P.slice(0, -1).every(q => a.wksLoc(q[0], q[1], .5))); let o = 0, n = 0; for (let i = 0; i < 900; i++) { a.step(); if (b.spd > .5) for (const m of b.men) if (m.ok) { n++; o += m.tn ? 1 : 0; } } ok(`옮기는 병사는 대개 참호 안에 있다 (${(o / n * 100).toFixed(0)}%)`, o / n > .7);
}
console.log(bad ? bad + '개 틀림' : '모두 맞음'); process.exit(bad ? 1 : 0);
