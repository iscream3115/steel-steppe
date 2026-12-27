'use strict';
// 작전 모드의 AI (시제품). 아는 적 정보만 쓴다. 제대로 된 작전 AI는 OPERATIONS.md의 5단계에서 만든다.
{
  const { Op, D4, FIT } = OP, near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  // full 이 거짓이면 플레이어의 진영이다. 이때는 AI 부대만 움직인다
  Op.prototype.think = function (s, full) {
    const S = this.S, L = S.units.filter(u => u.s === s && (full || !this.mine(u))), fire = S.art[s].fire = full ? [] : S.art[s].fire || [];
    if (!L.length) return; L.forEach(u => this.halt(u)); this.used = new Set();
    if (s === 1) this.push(L, fire, full); else this.guard(L, fire);
  };
  // 공격하는 쪽: 묶음마다 목표를 차례로 노린다
  Op.prototype.push = function (L, fire, full) {
    const S = this.S, foe = this.known(1), G = {}; for (const u of L) { const k = this.d.axis.find(a => u.g.startsWith(a.g)); if (k) (G[k.g] = G[k.g] || { a: k, u: [] }).u.push(u); }
    let shots = this.shots(1) - fire.length;
    for (const { a, u: U } of Object.values(G)) {
      // 적이 지키는 첫 목표로 간다. 앞이 비어 있으면 축의 주 목표(main)까지 곧장 나아간다
      const live = foe.filter(e => !e.weak), open = a.to.filter(([x, y]) => S.own[this.i(x, y)] !== 1), goal = open.find(([x, y]) => live.some(e => Math.abs(e.x - x) + Math.abs(e.y - y) <= 1)) || open.find(q => a.to.indexOf(q) >= a.main) || a.to[a.to.length - 1], gp = { x: goal[0], y: goal[1] };
      // 구역을 받은 축(only)은 무너진 적이 남은 칸도 친다. 시가지에서는 돌아갈 길이 없어 잔병 하나가 길을 막는다
      const able = U.filter(u => u.org > 40 && u.ammo > .25 && u.men > u.men0 * .25), E = (a.only ? foe : live).filter(e => U.some(u => near(u, e) <= 5) && !(a.only && !a.to.some(([x, y]) => e.x === x && e.y === y))).sort((p, q) => near(p, gp) - near(q, gp) || this.deep(p.x, p.y) - this.deep(q.x, q.y));
      const lead = U.filter(u => u.ech === 1), tired = lead.reduce((q, u) => q + u.org, 0) / Math.max(1, lead.length) < 55; let done = false;
      // AI도 플레이어처럼 한 턴 먼저 정한 목표만 공격한다
      const was = S.aim[a.g] || [], next = []; let hit = 0;
      for (const e of E) {
        const A = able.filter(u => near(u, e) === 1), id = this.i(e.x, e.y); if (!A.length || next.includes(id)) continue; const sup = full && shots > 0 ? Math.min(3, shots) : 0, w = this.guess(A, e.x, e.y, sup); if (!w || a.hold || w.r < (a.min || .4)) continue; // hold: 마주 보고 지키기만 하는 축. min: 이만큼 유리하지 않으면 지켜보기만 하는 축
        if (next.length < 3) next.push(id); if (this.night || S.turn < (this.d.h0 || 0) || S.turn > 0 && !was.includes(id) || hit && S.turn > 1) continue;
        for (const u of A) this.order(u, e.x, e.y, 1); for (let i = 0; i < sup; i++) { fire.push(id); shots--; } done = true; hit++;
      }
      S.aim[a.g] = next;
      // 다음 턴에 칠 곳을 미리 두드린다. 공격에 쓸 포탄은 남긴다
      if (full && S.turn > 1 && !this.night) for (const id of next) if (shots > 0 && !fire.includes(id) && S.art[1].sh > .5) { fire.push(id); shots--; }
      for (const u of U) {
        if (u.path.length || u.org < 45 || u.ammo < .3) continue; const adj = E.find(e => near(u, e) === 1); if (adj && !done) continue;
        // 제2제대는 앞 제대가 지칠 때까지 두 칸 뒤를 따른다
        const t = E[0] && near(E[0], gp) < 4 ? E[0] : gp; this.closeUp(u, t, u.ech > 1 && !tired ? 3 : 1, tired ? 1 : 0);
      }
    }
  };
  Op.prototype.count = function (x, y) { let n = 0; for (const k of this.used) if (k.startsWith(x + ',' + y + '#')) n++; return n; };
  // 막는 쪽: 지킬 곳의 순서를 두고, 가까운 부대로 채운다
  Op.prototype.guard = function (L, fire) {
    const S = this.S, foe = this.known(0); L.forEach(u => { u.res = 0; });
    // 약해진 부대는 같은 칸의 부대에 합친다
    for (const u of L.filter(u => u.men < 130)) { const v = this.at(u.x, u.y, 0).find(q => q !== u && L.includes(q) && q.men > 0 && q.org > 30 && this.canMerge(q, u)); if (v && this.merge(v, u)) L.splice(L.indexOf(u), 1); }
    const free = new Set(L.filter(u => !(u.dug && S.fort[0][this.i(u.x, u.y)] > .3 && !this.cut(u)))), A = this.d.anchor.filter(([x, y]) => S.own[this.i(x, y)] === 0 || foe.some(e => e.x === x && e.y === y));
    // 가까운 접근로에 적이 있는 거점부터
    const val = ([x, y, v]) => v + (foe.some(e => Math.abs(e.x - x) + Math.abs(e.y - y) <= 4) ? 1.5 : 0);
    for (const [x, y] of A.slice().sort((p, q) => val(q) - val(p))) {
      const e = foe.filter(q => q.x === x && q.y === y);
      if (e.length) { const N = L.filter(u => Math.abs(u.x - x) + Math.abs(u.y - y) === 1 && u.org > 60 && u.ammo > .4 && !u.path.length && !this.site(u.x, u.y)); if (N.length) { const w = this.guess(N, x, y, 1); if (w && w.r > 1.2) { N.forEach(u => { this.order(u, x, y, 1); free.delete(u); }); fire.push(this.i(x, y)); } } continue; }
      let need = (this.site(x, y) ? 3 : 2) - this.at(x, y, 0).filter(u => { const k = free.has(u) && u.org > 15; if (k) free.delete(u); return k; }).reduce((a, u) => a + u.sz, 0);
      while (need > 0) { let b = null, bd = 1e9; for (const u of free) { if (u.org < 25) continue; const d = Math.abs(u.x - x) + Math.abs(u.y - y) - (u.sz > 1 ? 3 : 0); if (d < bd) { bd = d; b = u; } } if (!b) break; free.delete(b); if (this.order(b, x, y, 0)) need -= b.sz; }
    }
    // 지친 부대는 뒤로 빠져 쉰다
    for (const u of free) if (this.zoc(u.x, u.y, 0) || this.cut(u)) { const c = this.d.rest.map(([x, y]) => ({ x, y })).sort((p, q) => near(u, p) - near(u, q))[0]; if (c) this.order(u, c.x, c.y, 0); }
    // 적과 떨어진 부대는 예비로 둔다
    for (const u of L) if (!u.path.length && u.org > 45 && !u.dug && !this.zoc(u.x, u.y, 0) && !(this.site(u.x, u.y) || {}).key) u.res = 1;
    // 모인 적에게 포격한다
    let n = this.shots(0) - fire.length - 1; for (const e of foe.filter(e => e.lv > 1).sort((p, q) => q.sz - p.sz)) { if (n-- <= 0) break; fire.push(this.i(e.x, e.y)); }
  };
  Op.prototype.cut = function (u) { return u.sup === 0; };
}
