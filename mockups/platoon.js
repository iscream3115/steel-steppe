'use strict';
// 소대 명령 화면의 시험대 (mockups/platoon.html). 화면과 규칙은 모두 게임의 것이고, 르제프 작전의 첫 전투를 바로 열어 줄 뿐이다
Game.autosave = () => {}; // 시험대가 실제 저장을 덮어쓰지 않게
// 르제프 작전의 첫 전투를 바로 연다. ?side=0 이면 독일군, ?n=2 면 셋째 전투
{
  const A = new URLSearchParams(location.search), me = +(A.get('side') ?? 1), op = new OP.Op(OPS.polunino, { seed: +(A.get('seed') || 1), me }); let n = +(A.get('n') || 0), p;
  find: for (let k = 0; k < 40 && !op.S.over; k++) { for (const u of op.S.units) if (op.mine(u) && op.fit(u) && me === 1) { const e = op.known(1).find(e => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) === 1); op.command([u], e ? e.x : 7, e ? e.y : 16); } p = op.advance({ hand: 1 }); if (p.hold === 'pick') p = op.fightPick(p.fights.map(f => f.id)); while (p.hold === 'fight') { if (!n--) break find; p = op.fightAuto(); } }
  Game.begin(Sim.fromOrder(JSON.parse(JSON.stringify(p.order))), me, 'wego');
}
