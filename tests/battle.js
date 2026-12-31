// AI 대 AI 자동 전투로 시뮬레이션을 검증한다:  node tests/battle.js [시나리오id] [반복]
const fs = require('fs'), path = require('path');
const src = ['util', 'data', 'gl', 'map', 'land', 'models', 'infantry', 'vehicles', 'armor', 'sim', 'body', 'cqb', 'push', 'ride', 'air', 'ai', 'range', 'order', 'platoon', 'defend', 'obs', 'breach', 'works'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const G = new Function(src + '\nreturn {RANGE,AIR,BOMB,seats,SA,Sim,Commander,SCENARIOS,UNITS,ST_N,ST,SIDE,GE,SU,GUN,TURN,vehGeo,vehModel,vehRay,zoneOf,plateAt,shellHit,zoneName,ZN,ARM,effArmor,penAt,balY,RNG,TT,T,PLT,ORD,DEF,OBS,BRCH,WKS,POSE,ARTY};')();
module.exports = G;
if (require.main === module) {
  const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2] : null, N = +process.argv[3] || 3, S0 = +process.argv[4] || 1; // 세 번째 인자: 시작 시드
  for (const sc of G.SCENARIOS) {
    if (only && sc.id !== only) continue;
    for (let q = S0; q < S0 + N; q++) {
      const t0 = Date.now(), sim = new G.Sim(Object.assign({}, sc, { rs: q })), C = [new G.Commander(sim, 0), new G.Commander(sim, 1)];
      C.forEach(c => c.deploy()); C.forEach(c => c.setup()); sim.start();
      let turn = 0, worst = 0; const ev = {};
      while (!sim.over) {
        C.forEach(c => c.think()); const t1 = Date.now();
        for (let i = 0; i < 600; i++) { sim.step(); if (i % 2 === 0) sim.snapshot(); }
        worst = Math.max(worst, Date.now() - t1);
        for (const e of sim.events) { const k = e.k === 'txt' ? e.s.replace(/^(포탑|차체) (전면|측면|후면) /, '') : e.k; ev[k] = (ev[k] || 0) + 1; } sim.events.length = 0; turn++;
        for (const u of sim.units) if (!isFinite(u.x + u.y + u.h + u.tur + u.supp)) throw Error('NaN ' + u.k);
      }
      const r = sim.score(), men = s => { let a = 0, b = 0; sim.units.filter(u => u.s === s).forEach(u => { a += u.men.length; b += u.men.filter(m => !m.ok).length; }); return `${b}/${a}`; };
      const veh = s => { const v = sim.units.filter(u => u.s === s && u.cls === 'veh'); return `${v.filter(u => !sim.active(u) && u.st !== 8).length}/${v.length}`; };
      console.log(`${sc.id}#${q} ${turn}턴 점수 ${r.sc.join(':')} ${r.w < 0 ? '' : G.SIDE[r.w].name} ${r.lv} | 사상 독${men(0)} 소${men(1)} 차량 독${veh(0)} 소${veh(1)} | ${sim.over.why} | ${Date.now() - t0}ms 최악턴 ${worst}ms`);
      if (only) console.log(JSON.stringify(ev));
    }
  }
}
