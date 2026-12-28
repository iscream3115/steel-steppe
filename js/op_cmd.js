'use strict';
// 작전 모드의 지휘 방식. 병사와 무기의 성능은 같고, 편성과 명령만 다르다 (OPERATIONS.md '지휘 방식')
// 독일군(kg): 소대 단위로 떼고 붙이고, 명령이 바로 나가며, 예비가 옆 칸의 전투로 달려간다
// 소련군(ech): 공격은 계획으로만 한다. 세우거나 바꾸면 한 턴 뒤부터 실행되고, 제1제대에 이어 제2제대가 들어간다
{
  const { Op, D4 } = OP, near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y), size = m => m <= 220 ? 1 : 2;
  // 떼어 낼 수 있는 덩어리: [이름, 병사, 화기]
  const PIECE = { rifle: [TR('소총 소대'), 40, { mg34: 3 }], heavy: [TR('박격포 반'), 14, { mor8: 2 }], p37: [TR('3.7cm 대전차포 소대'), 12, { p37: 2 }], p50: [TR('5cm 대전차포 소대'), 14, { p50: 2 }], ig75: [TR('7.5cm 보병포'), 8, { ig75: 1 }], f88: [TR('8.8cm 고사포'), 10, { f88: 1 }], stug: [TR('돌격포 2대'), 8, { stug: 2 }] };
  OP.PIECE = PIECE;
  Object.assign(Op.prototype, {
    cmd(s) { return this.d.cmd[s]; },
    // ---- 독일군: 떼고 붙이기 ----
    pieces(u) { return this.cmd(u.s) !== 'kg' || this.S.hold ? [] : Object.keys(PIECE).filter(k => { const [, m, e] = PIECE[k]; return u.men - m >= (k === 'rifle' ? 60 : 20) && Object.keys(e).every(q => (u.eq[q] || 0) >= e[q]); }); },
    // 같은 칸이나 옆 칸의 부대에만 바로 넘길 수 있다
    takers(u) { return this.S.units.filter(v => v !== u && v.s === u.s && this.mine(v) && near(u, v) <= (u.got === this.S.turn + 1 ? 0 : 1) && v.type !== 'tank'); }, // 이번 턴에 받은 부대는 다시 옆 칸으로 넘기지 못한다
    blend(a, b, n) { const t = Math.max(1, b.men + n); b.org = (b.org * b.men + a.org * n) / t; b.ammo = (b.ammo * b.men + a.ammo * n) / t; },
    give(a, b, k) {
      if (!a || !b || !this.pieces(a).includes(k) || !this.takers(a).includes(b)) return false; const [, m, e] = PIECE[k], sz = size(b.men + m);
      if (b.men + m > 900 || sz > b.sz && !this.room(b.x, b.y, b.s, sz - b.sz)) return false;
      const ro = this.rolled(a, b); this.blend(a, b, m); if (near(a, b)) b.got = this.S.turn + 1; else if (a.got) b.got = Math.max(a.got, b.got || 0); a.men -= m; b.men += m; for (const q in e) { a.eq[q] -= e[q]; b.eq[q] = (b.eq[q] || 0) + e[q]; } a.sz = Math.min(a.sz, size(a.men)); b.sz = Math.max(b.sz, sz); if (ro) this.hand(a, b, m, e); return true;
    },
    // 중대 하나(병력과 화기의 1/3)를 떼어 새 전투단을 만든다
    canSplit(u) { return !this.S.hold && this.cmd(u.s) === 'kg' && u.sz === 2 && u.men >= 210 && this.room(u.x, u.y, u.s, 1); },
    split(u) {
      if (!this.canSplit(u)) return null; const S = this.S, ro = this.rolled(u), m = Math.round(u.men / 3), eq = {}; S.nid = (S.nid || 0) + 1; for (const k in u.eq) { const n = Math.floor(u.eq[k] / 3); if (n) { eq[k] = n; u.eq[k] -= n; } }
      const v = { ...u, id: 'n' + S.nid, cut: S.nid, sz: 1, men: m, men0: m, eq, broke: {}, path: [], atk: 0, res: 0, dug: 0 }; v.n = this.name(v); delete v.ro; if (S.eve && S.eve[u.id] !== undefined) S.eve[v.id] = S.eve[u.id]; if (ro) this.hand(u, v, m, eq); u.men -= m; u.sz = size(u.men); S.units.push(v); return v;
    },
    canMerge(a, b) { return !this.S.hold && this.cmd(a.s) === 'kg' && a !== b && a.s === b.s && a.x === b.x && a.y === b.y && a.men + b.men <= 900; },
    merge(a, b) { if (!this.canMerge(a, b)) return false; if (this.rolled(a, b)) this.pool(a, b); this.blend(b, a, b.men); if (b.got) a.got = Math.max(b.got, a.got || 0); a.men += b.men; for (const k in b.eq) a.eq[k] = (a.eq[k] || 0) + b.eq[k]; for (const k in b.broke) a.broke[k] = (a.broke[k] || 0) + b.broke[k]; a.sz = size(a.men); if (b.type === 'eng') a.type = 'eng'; if (a.cut && !b.cut) { a.src = b.src; a.cut = 0; a.n = this.name(a); } this.S.units = this.S.units.filter(u => u !== b); return true; },
    // 예비로 둔 전투단은 두 칸 안의 아군이 공격받으면 스스로 달려간다
    reserve(x, y, s, busy, rep) {
      const S = this.S, out = []; if (this.cmd(s) !== 'kg') return out; const from = S.units.filter(u => u.s === s && u.res && !u.moved && u.org > 40 && u.bat !== S.turn && !busy.has(this.i(u.x, u.y)) && Math.abs(u.x - x) + Math.abs(u.y - y) <= 2 && Math.abs(u.x - x) + Math.abs(u.y - y) > 0).sort((a, b) => b.org - a.org).slice(0, 2);
      for (const u of from) { if (!this.room(x, y, s, u.sz)) continue; const r = this.route(u, x, y, 0); if (!r || r.length > 3) continue; u.x = x; u.y = y; u.moved = 1; for (const p of r) rep.moves[u.id].push(p); u.org = Math.max(10, u.org - 4); out.push(u.n); }
      return out;
    },
    // ---- 소련군: 공격 계획 ----
    planOf(u) { return (this.S.plans || []).find(p => p.u1.includes(u.id) || p.u2.includes(u.id)); },
    lead() { return this.S.turn === 0 ? this.d.h0 || 0 : this.S.turn + 1; }, // 가장 이른 공격 시각. 첫날의 공격은 오래전에 준비했다
    locked(p) { return p.st === 'go' || this.S.turn > 0 && p.h <= this.S.turn; }, // 이미 명령이 내려가 이번 턴에는 바꿀 수 없다
    planAdd(U, x, y) {
      const S = this.S, L = U.filter(u => this.mine(u) && u.men > 0 && !(this.planOf(u) && this.locked(this.planOf(u)))); if (!L.length) return null;
      for (const u of L) { this.leave(u); this.halt(u); } let p = S.plans.find(q => !this.locked(q) && q.to.length === 1 && q.to[0][0] === x && q.to[0][1] === y);
      if (!p) { S.nid = (S.nid || 0) + 1; p = { id: S.nid, to: [[x, y]], h: this.lead(), made: S.turn === 0 ? -3 : S.turn, st: 'set', u1: [], u2: [], art: 2, gap: 2, end: 0, chg: null }; S.plans.push(p); }
      for (const u of L) (u.ech > 1 ? p.u2 : p.u1).push(u.id); if (!p.u1.length) { p.u1 = p.u2; p.u2 = []; } return p;
    },
    leave(u) { for (const p of this.S.plans) { p.u1 = p.u1.filter(i => i !== u.id); p.u2 = p.u2.filter(i => i !== u.id); } this.S.plans = this.S.plans.filter(p => p.u1.length + p.u2.length); },
    // 바꾼 내용은 공격 전이면 바로, 이미 시작했으면 다음 턴부터 듣는다. 목표를 바꾸면 준비를 다시 한다
    planEdit(p, c) {
      if (this.locked(p)) { p.chg = { ...(p.chg || {}), ...c }; return 'late'; } if (c.h !== undefined) c.h = Math.max(this.lead(), Math.min(this.d.turns - 1, c.h));
      if (c.to && c.to[0] + '' !== p.to[0] + '') { p.made = this.S.turn; c.h = Math.max(this.lead(), p.h); } Object.assign(p, c); return 'now';
    },
    planEch(p, id) { const a = p.chg && p.chg.u1 ? p.chg : p, u1 = a.u1.slice(), u2 = a.u2.slice(), i = u1.indexOf(id); if (i >= 0) { if (u1.length < 2) return null; u1.splice(i, 1); u2.push(id); } else { u2.splice(u2.indexOf(id), 1); u1.push(id); } return this.planEdit(p, { u1, u2 }); },
    planEnd(p) { if (this.locked(p)) { p.end = 1; return 'late'; } this.S.plans = this.S.plans.filter(q => q !== p); return 'now'; },
    // 목표 앞 back 칸 거리로 다가선다. AI와 계획이 함께 쓴다
    closeUp(u, t, back, south) {
      const foe = this.known(u.s), now = near(u, t), C = []; this.used = this.used || new Set(); if (now <= back) return;
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const d = Math.abs(x - t.x) + Math.abs(y - t.y); if (d >= back && d <= back + 2 && d < now && !foe.some(e => e.x === x && e.y === y) && this.deep(x, y) <= this.deep(t.x, t.y) + south) C.push({ x, y, q: (d - back) * 2.5 + near(u, { x, y }) * .6 + this.at(x, y, u.s).length * 1.5 + this.count(x, y) * 2 }); }
      C.sort((p, q) => p.q - q.q); for (const c of C.slice(0, 6)) if (this.order(u, c.x, c.y, 0)) { this.used.add(c.x + ',' + c.y + '#' + u.id); break; }
    },
    runPlans() {
      const S = this.S, fire = S.art[1].fire = S.art[1].fire || []; this.used = new Set();
      for (const p of S.plans) {
        const g = L => L.map(id => this.unit(id)).filter(Boolean), A = g(p.u1), B = g(p.u2), t = { x: p.to[0][0], y: p.to[0][1] };
        for (const u of [...A, ...B]) this.halt(u);
        if (S.turn < p.h) { A.forEach(u => this.closeUp(u, t, 1, 0)); B.forEach(u => this.closeUp(u, t, 3, 0)); continue; }
        p.st = 'go'; const avg = A.reduce((a, u) => a + u.org, 0) / Math.max(1, A.length), second = p.in = p.in || avg < 50 || p.gap >= 0 && S.turn >= p.h + p.gap ? 1 : 0, fit = u => u.org > 30 && u.ammo > .2;
        for (const u of [...A, ...(second ? B : [])]) if (fit(u)) { this.order(u, t.x, t.y, 1); u.prep = S.turn === p.h ? Math.max(0, Math.min(3, p.h - p.made)) : 0; }
        if (!second) B.forEach(u => this.closeUp(u, t, 2, 0));
        for (let i = 0; i < p.art && fire.length < this.shots(1); i++) fire.push(this.i(t.x, t.y));
      }
    },
    // 턴이 끝난 뒤: 늦게 듣는 변경을 적용하고, 차지한 목표를 넘긴다
    endPlans() {
      const S = this.S, out = []; for (const p of S.plans) {
        if (p.chg) { if (p.chg.to && p.chg.to[0] + '' !== p.to[0] + '') { p.st = 'set'; p.made = S.turn; p.h = S.turn; p.in = 0; } Object.assign(p, p.chg); p.chg = null; }
        p.u1 = p.u1.filter(i => this.unit(i)); p.u2 = p.u2.filter(i => this.unit(i)); if (!p.u1.length) { p.u1 = p.u2; p.u2 = []; }
        while (p.to.length && S.own[this.i(...p.to[0])] === 1 && this.at(p.to[0][0], p.to[0][1], 1).length) { out.push(p.to.shift()); }
        if (p.end || !p.to.length) for (const id of [...p.u1, ...p.u2]) { const u = this.unit(id); if (u) this.halt(u); }
      }
      S.plans = S.plans.filter(p => p.to.length && !p.end && p.u1.length); return out;
    },
    // 화면과 시험이 쓰는 명령 하나: 적이 있는 칸이면 공격, 아니면 이동. 무엇이 됐는지 돌려준다
    command(U, x, y, force) { // force: 적이 보이지 않아도 적의 땅이면 공격한다
      const foe = this.known(U[0].s).some(e => e.x === x && e.y === y) || !!force && this.S.own[this.i(x, y)] !== U[0].s; if (foe && this.cmd(U[0].s) === 'ech') return this.planAdd(U, x, y) ? 'plan' : 'locked'; let ok = 0, lock = 0;
      for (const u of U) { if (this.S.plans.length && this.planOf(u)) { if (this.locked(this.planOf(u))) { lock++; continue; } this.leave(u); } if (u.x === x && u.y === y) { this.halt(u); ok++; } else if (this.order(u, x, y, foe)) { u.res = 0; ok++; } }
      return ok ? foe ? 'attack' : 'move' : lock ? 'locked' : 'none';
    }
  });
}
