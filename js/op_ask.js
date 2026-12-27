'use strict';
// 작전 모드: 상급의 요구 (OPERATIONS.md '상급 부대와 증원'). 플레이어의 진영에만 온다.
// 따르는 정도(신임)는 군의 포격과 보급 배분만 바꾼다. 부대를 더 주거나 빼지 않고, 작전의 승패 평가에도 들어가지 않는다
{
  const { Op } = OP, cl = (v, a, b) => Math.max(a, Math.min(b, v)), COST = { done: 15, fail: -12, no: [-8, -3], wait: [-4, -1] };
  Object.assign(Op.prototype, {
    favor(s) { return s === this.S.me && this.S.trust !== undefined ? this.S.trust : 50; },
    favorGuns(s) { const t = this.favor(s); return t >= 65 ? 1 : t <= 35 ? -1 : 0; },
    favorSupply(s) { return .8 + .4 * this.favor(s) / 100; },
    askDef(a) { return this.d.asks.find(q => q.id === a.id); },
    openAsks() { return (this.S.asks || []).filter(a => a.st === 'open'); },
    // 지친 부대의 건의는 상급도 받아들인다. 실제 제16근위사단은 손실 4000명, 소총탄 0.7정량에서 하루를 건의했다
    worn() { const L = this.S.units.filter(u => this.mine(u)); if (!L.length) return true; const n = L.reduce((a, u) => a + u.men, 0), w = k => L.reduce((a, u) => a + u[k] * u.men, 0) / n; return w('org') < 60 || w('ammo') <= .7 || n < .7 * L.reduce((a, u) => a + u.men0, 0); },
    askNew() {
      const S = this.S, out = []; for (const q of this.d.asks || []) if (q.s === S.me && q.t === S.turn && !S.asks.some(a => a.id === q.id)) {
        // 이미 차지한 곳을 빼앗으라고는 하지 않는다
        const a = { id: q.id, st: 'open', due: q.due, kind: (q.kind === 'take' || q.kind === 'attack') && q.to.every(c => S.own[this.i(...c)] === S.me) ? 'hold' : q.kind, wait: 0, hit: 0 }; S.asks.push(a); out.push({ id: a.id, ev: 'new' });
      } return out;
    },
    // 지금 이 상태로 기한이 되면 요구를 이룬 것인가
    askMet(a) {
      const S = this.S, q = this.askDef(a); if (a.kind === 'attack') return a.hit > 0;
      return a.kind === 'reach' ? S.units.some(u => this.mine(u) && this.deep(u.x, u.y) >= q.y) : q.to.every(c => S.own[this.i(...c)] === S.me);
    },
    askEnd(a, st, d) { a.st = st; a.by = this.S.turn; this.S.trust = cl(this.S.trust + d, 0, 100); return { id: a.id, ev: st, d }; },
    // 턴이 끝난 뒤. 지키라는 요구는 기한까지 기다리고 나머지는 이루는 즉시 끝난다
    askTurn(rep) {
      const S = this.S, out = []; if (!S.asks) return out;
      for (const a of this.openAsks()) {
        const q = this.askDef(a); if (a.kind === 'attack' && rep.fights.some(f => f.s === S.me && q.to.some(([x, y]) => Math.abs(f.x - x) + Math.abs(f.y - y) <= 1) && f.a.some(n => this.d.units.some(u => u.n === n && !u.ai)))) a.hit = 1;
        const met = this.askMet(a), end = S.turn > a.due; if (met && (end || a.kind !== 'hold')) out.push(this.askEnd(a, 'done', COST.done)); else if (end) out.push(this.askEnd(a, 'fail', COST.fail));
      }
      return S.turn < this.d.turns ? out.concat(this.askNew()) : out;
    },
    // 거절과 미루기는 기한의 앞쪽 절반에만 할 수 있다. 다 끝나 갈 때 발뺌하지 못한다
    canTalk(a) { const q = this.askDef(a); return a.st === 'open' && !a.wait && this.S.turn <= q.t + (q.due - q.t) / 2; },
    canWait(a) { return this.canTalk(a) && a.due + 4 < this.d.turns; },
    askCost(k) { return COST[k][this.worn() ? 1 : 0]; },
    askNo(a) { if (!this.canTalk(a)) return false; this.askEnd(a, 'no', this.askCost('no')); return true; },
    askWait(a) { if (!this.canWait(a)) return false; this.S.trust = cl(this.S.trust + this.askCost('wait'), 0, 100); a.due += 4; a.wait = 1; return true; }
  });
}
