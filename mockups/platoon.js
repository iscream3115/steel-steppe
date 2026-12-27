'use strict';
// 소대 명령 화면의 시험대 (mockups/platoon.html). 화면은 게임의 것(js/platoon.js) 그대로이고, 엔진의 소대 함수가 아직 없으면 같은 모양의 간단한 대역을 끼운다. 규칙이 아니라 화면을 보려는 것이다
if (!Sim.prototype.bound) Object.assign(Sim.prototype, {
  in_(u) { return u.as || this.map.bldAt(u.x, u.y); },
  bound(u) { const R = /^s_(sq|guard|mil|nkvd)/, ok = q => (R.test(q.k) || q.k === 's_hq') && this.active(q) && q.st !== ST.OFF && !this.in_(q); if (!this.cfg.order || u.s !== SU || this.cfg.y > 42.85 || !ok(u)) return null; const L = this.groups[u.g].u.filter(i => ok(this.units[i])); return L.some(i => R.test(this.units[i].k)) ? L : null; },
  ctr(L) { return [0, 1].map(k => L.reduce((a, i) => a + this.units[i][k ? 'y' : 'x'], 0) / L.length); },
  boundOrder(u, k, x, y, { add } = {}) {
    if (k === 'storm' || k === 'mount') return 'kind'; const L = this.bound(u), T = L.map(i => this.units[i]).filter(q => this.alive(q) && q.st < ST.PANIC); if (!T.length) return 'state'; const P = T.map(q => add ? this.lastPt(q) : [q.x, q.y]), cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length; let n = 0; if (!add) this.coyCancel([u.g]);
    T.forEach((q, i) => { if (!add) this.clear(q); if (this.order(q, k, clamp(x + clamp(P[i][0] - cx, -60, 60), 3, this.map.W - 3), clamp(y + clamp(P[i][1] - cy, -60, 60), 3, this.map.H - 3))) n++; }); return n ? '' : 'path';
  },
  coy(u) { const op = g => this.groups[g].op, L = this.groups.map((g, i) => i).filter(i => this.groups[i].s === u.s && op(i) === op(u.g) && this.groups[i].u.some(q => this.units[q].st !== ST.OFF && this.bound(this.units[q]))), C = []; for (let i = 0; i < L.length; i += 3) L.length - i === 1 && C.length ? C[C.length - 1].push(L[i]) : C.push(L.slice(i, i + 3)); const c = C.find(c => c.includes(u.g)); return c && c.length > 1 ? c : null; },
  coyPlan(G, { x, y, form, swap }) {
    const P = G.map(g => { const L = this.bound(this.units[this.groups[g].u.find(i => this.bound(this.units[i]))]); return [g, ...this.ctr(L)]; }), n = P.length, cx = P.reduce((a, p) => a + p[1], 0) / n, cy = P.reduce((a, p) => a + p[2], 0) / n, a = Math.atan2(y - cy, x - cx), D = dist2d(cx, cy, x, y), f = [Math.cos(a), Math.sin(a)], r = [-f[1], f[0]], S = 90, at = (o, d) => [cx + r[0] * o + f[0] * d, cy + r[1] * o + f[1] * d];
    P.sort((p, q) => (p[1] - q[1]) * r[0] + (p[2] - q[2]) * r[1]); if (swap) P.reverse(); const w = (form ? 2 : n) * S;
    return { min: this.t + 60, w, line: [at(-w / 2, 0), at(w / 2, 0)], ps: P.map((p, i) => { const back = form && (n > 3 ? i % 2 : i === 1), o = form ? n > 3 ? (i < 2 ? -.5 : .5) * S : back ? 0 : (i ? .5 : -.5) * S : (i - (n - 1) / 2) * S, d = back ? -85 : 0; return { g: p[0], from: at(o, d), to: at(o, D + d) }; }) };
  },
  coyAttack(G, q) {
    if (G.length < 2) return 'n'; const plan = this.coyPlan(G, q); if (q.t < plan.min - .5) return 'late'; this.coyCancel(G);
    for (const l of plan.ps) { const u = this.units[this.groups[l.g].u.find(i => this.bound(this.units[i]))]; if (this.boundOrder(u, 'quick', ...l.from)) continue; for (const i of this.bound(u)) { const o = this.units[i].orders; if (o.length) o[o.length - 1].wait = q.t - this.t; } this.boundOrder(u, 'quick', ...l.to, { add: 1 }); this.groups[l.g].coy = { P: G, ...q, plan }; } return '';
  },
  coyCancel(G) { for (const g of G) { const q = this.groups[g]; if (!q.coy) continue; if (this.t < q.coy.t) for (const i of q.u) this.clear(this.units[i]); delete q.coy; } },
});
Game.autosave = () => {}; // 시험대가 실제 저장을 덮어쓰지 않게
// 르제프 작전의 첫 전투를 바로 연다. ?side=0 이면 독일군, ?n=2 면 셋째 전투
{
  const A = new URLSearchParams(location.search), me = +(A.get('side') ?? 1), op = new OP.Op(OPS.polunino, { seed: +(A.get('seed') || 1), me }); let n = +(A.get('n') || 0), p;
  find: for (let k = 0; k < 40 && !op.S.over; k++) { for (const u of op.S.units) if (op.mine(u) && op.fit(u) && me === 1) { const e = op.known(1).find(e => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) === 1); op.command([u], e ? e.x : 7, e ? e.y : 16); } p = op.advance({ hand: 1 }); if (p.hold === 'pick') p = op.fightPick(p.fights.map(f => f.id)); while (p.hold === 'fight') { if (!n--) break find; p = op.fightAuto(); } }
  Game.begin(Sim.fromOrder(JSON.parse(JSON.stringify(p.order))), me, 'wego');
}
