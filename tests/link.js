// 작전에서 고른 전투를 진짜 전투 엔진으로 싸우고, 결과가 전략맵에 맞게 돌아오는가. 같은 전투의 자동 판정과 손실도 견준다:  node tests/link.js  (전투 하나만: node tests/link.js 시드 진영 몇째 [난수 0~] [stay: 수비대가 물러나지 않는다])
const fs = require('fs'), path = require('path'), A = process.argv.slice(2), ID = process.env.OP || 'polunino'; // OP=velikiye 로 다른 작전
if (!A.length) {
  const { spawn } = require('child_process'), L = [[1, 1, 0], [2, 1, 2], [3, 1, 4], [4, 1, 7], [5, 0, 0], [6, 0, 2], [7, 0, 4], [8, 0, 7]]; let bad = 0;
  Promise.all(L.map(a => new Promise(r => { const p = spawn(process.execPath, [__filename, ...a.map(String)]); let t = ''; p.stdout.on('data', d => t += d); p.stderr.on('data', d => t += d); p.on('close', c => { if (c) bad++; r(t.trim()); }); }))).then(R => { console.log(R.join('\n')); console.log(bad ? `틀림: ${bad}판` : 'OK   모든 전투가 전략맵으로 돌아왔다'); process.exit(bad ? 1 : 0); });
} else {
  const [seed, me, skip, salt = 0] = A.map(Number), G = require('./battle.js'), src = ['util', 'op', 'op_cmd', 'op_ask', 'op_fight', 'op_ai', `op_${ID}_map`, 'op_' + ID].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
  const { OP, OPS } = new Function(src + '\nreturn { OP, OPS };')(), die = m => { console.log('틀림', A.join(' '), m); process.exit(1); };
  const op = new OP.Op(OPS[ID], { seed, me }); let p, n = 0; const GO = ID === 'polunino' ? [7, 16] : OPS[ID].hist.cells.find(c => c[2] === 1 && OPS[ID].line(c[0], c[1]) === 0 && c[0] > 5);
  find: while (!op.S.over) {
    for (const u of op.S.units) if (op.mine(u) && op.fit(u) && me === 1) { const e = op.known(1).find(e => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) === 1); op.command([u], e ? e.x : GO[0], e ? e.y : GO[1]); }
    p = op.advance({ hand: 1 }); if (p.hold === 'pick') p = op.fightPick(p.fights.map(f => f.id));
    while (p.hold === 'fight') { if (n++ >= skip) break find; p = op.fightAuto(); }
  }
  if (!p || p.hold !== 'fight') die('싸울 전투가 없다');
  const o = JSON.parse(JSON.stringify(p.order)), was = op.save(), auto = new OP.Op(OPS[ID], { load: was }), k = op.S.hold.rep.fights.length, all = S => S.units.reduce((a, u) => a + u.men, 0);
  const ra = auto.S.hold.rep; auto.fightAuto(); const fa = ra.fights[k];
  const t0 = Date.now(), cfg = G.Sim.fromOrder(o); cfg.rs += salt * 1e5; if (A[4] === 'stay') G.Commander.prototype.lost = () => false;
  const s = new G.Sim(cfg), C = [0, 1].map(i => new G.Commander(s, i)); C.forEach(c => c.deploy()); C.forEach(c => c.setup()); s.start();
  while (!s.over && s.t < o.turns * 60 + 600) { C.forEach(c => c.think()); for (let i = 0; i < 600 && !s.over; i++) s.step(); s.events.length = 0; }
  const res = JSON.parse(JSON.stringify(s.result())), sent = o.units.flatMap(u => u.groups.flatMap(g => g.u.map(e => ({ ...e, s: u.s, w: g.w })))), R = new Map(res.units.map(u => [u.id, u]));
  const e = op.fightCheck(o, res); if (e) die('fightCheck: ' + e);
  const men = {}; for (const u of op.S.units) men[u.id] = u.men; const rh = op.S.hold.rep, q = op.fightDone(res); if (q.err) die('fightDone: ' + q.err);
  const f = rh.fights[k]; if (!f || !f.hand) die('보고에 없다'); for (const u of f.us) if (u.men0 !== men[u.id] || u.men > u.men0) die('부대별 결과 ' + u.id);
  const c = [0, 1].map(i => { const L = sent.filter(e => e.s === i && e.men), t = e => R.get(e.id), I = L.filter(e => t(e).st !== 'never'); return { n: I.reduce((a, e) => a + e.men.length, 0), d: I.reduce((a, e) => a + e.men.length - t(e).men.length, 0), nv: L.length - I.length, out: I.filter(e => t(e).st === 'out').length, outMen: I.reduce((a, e) => a + (t(e).st === 'out' ? t(e).men.length : 0), 0), all: L.reduce((a, e) => a + e.men.length, 0) }; });
  // 살아 나간 병사는 작전 지도에서도 산 사람이다: 보고의 손실은 항복과 전투불능뿐이고, 진 쪽만 갈 곳이 없어 더 잃을 수 있다
  const dead = [0, 0]; for (const e of sent) { const r = R.get(e.id); if (r.st !== 'never') dead[e.s] += e.men ? e.men.length - (r.st === 'surr' ? 0 : r.men.length) : e.crew - (r.st === 'surr' ? 0 : r.crew); }
  const at = o.att, more = f.ld - dead[1 - at]; if (f.la !== dead[at] || more < 0 || f.res !== 'win' && more) die(`살아 나간 병사가 손실로 잡혔다 ${f.la}/${dead[at]} ${f.ld}/${dead[1 - at]}`);
  const line = i => `${i ? '소련' : '독일'} ${c[i].d}/${c[i].n}명 ${(100 * c[i].d / c[i].n).toFixed(0)}% (이탈 ${c[i].out}개 부대 ${c[i].outMen}명 생존, 못 들어옴 ${c[i].nv})`;
  console.log(`OK   ${A.join(' ')} ${o.goal.n || '이름 없음'} ${o.no} 부대 ${sent.length}, ${(s.t / 60).toFixed(0)}/${o.turns}분, 공격 ${o.att ? '소련' : '독일'}, 차지 ${res.own}${s.wd ? `, ${s.wd.s ? '소련' : '독일'} ${(s.wd.t / 60).toFixed(0)}분에 물러나기 시작` : ''} | ${line(1)}, ${line(0)} | 직접 ${f.res} 공 ${f.la} 수 ${f.ld} 차량 ${f.ka}/${f.kd}${more ? ', 갈 곳이 없어 더 잃음 ' + more : ''} | 자동 ${fa.res} 공 ${fa.la} 수 ${fa.ld} 차량 ${fa.ka}/${fa.kd} | ${((Date.now() - t0) / 1000).toFixed(0)}초`);
}
