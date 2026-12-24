'use strict';
// 화포를 접어서 밀고 다니기. u.dep: 1 방열(쏠 수 있다) … 0 다 접음(밀 수 있다). 무게는 부대 자료의 kg
// 접는 중 → 이동 → 펴는 중. 짧은 방향 바꾸기는 다리를 벌린 채 뒤끝을 들어 돌린다
const GTL = { pak36: 2.35 }; // 축에서 다리 끝까지 (m). 없으면 2.7
Object.assign(Sim.prototype, {
  // 포를 다룰 수 있는 조원
  hands(u) { let n = 0; for (const m of u.men) if (m.ok && !(m.wu > this.t) && Math.hypot(m.x - u.x, m.y - u.y) < 6) n++; return n; },
  // 다 접거나 펴는 데 걸리는 시간(초). 조원이 줄면 오래 걸린다
  foldT(u, open, n = this.hands(u)) { const d = this.D(u); return (open ? 7 + d.kg / 95 : 5 + d.kg / 140) * Math.max(1, d.men.length * .8 / Math.max(1, n)); },
  // 땅의 저항과 비탈을 이기고 미는 속도(m/s). 조원 힘이 모자라면 0
  pushV(u, x, y, a, n = this.hands(u)) {
    const M = this.map, d = this.D(u), t = M.type(x, y), rd = t >= T.ROAD && t <= T.PAVED || t === T.BRIDGE, rr = rd ? .035 : .08 / Math.max(.4, TT[t].inf) * (this.ground === 'mud' ? 1.8 : this.ground === 'snow' ? 1.5 : 1), c = Math.cos(a) * 3, s = Math.sin(a) * 3;
    const g = clamp((M.hAt(x + c, y + s) - M.hAt(x - c, y - s)) / 6, -.3, .3), F = n * 250 * (u.fat > 70 ? .8 : 1), q = F / (d.kg * 9.8 * Math.max(rr * .5, rr + g)); if (q < .5) return 0;
    return d.mv * Math.min(1.4, Math.pow(q / (d.men.length * 250 / (d.kg * 9.8 * .08)), .7));
  },
  // 접고, D m 를 밀고, 펴는 데 걸리는 시간
  pushTime(u, D) { const v = this.pushV(u, u.x, u.y, u.h) || this.D(u).mv * .5; return this.foldT(u) * u.dep + D / v + this.foldT(u, 1); },
  gunMove(u) {
    const d = this.D(u), o = u.orders[0], busy = u.st < ST.PIN && u.supp < 60; u.spd = 0; if (u.delay > 0) { u.delay -= DT; if (u.dep === 1 || o) return; }
    if (o && (u.immob || o.k === 'mount')) { u.orders = []; return; }
    if (o && o.i >= o.path.length) { if (o.wait > 0) o.wait -= DT; else u.orders.shift(); if (u.orders.length) return; }
    const n = busy ? this.hands(u) : 0;
    if (!u.orders.length) {
      delete u.bk; if (u.dep < 1) { if (n) u.dep = u.dep > .9999 ? 1 : Math.min(1, u.dep + DT / this.foldT(u, 1, n)); return; }
      if (u.face !== null) { const a = angDiff(u.h, u.face), r = this.slewV(u) * DT; u.h += clamp(a, -r, r); if (Math.abs(a) < .02) u.face = null; } return;
    }
    if (!n) return; const [tx, ty] = o.path[o.i], D = dist2d(u.x, u.y, tx, ty), dir = Math.atan2(ty - u.y, tx - u.x);
    if (u.bk === undefined) { let L = 0, x = u.x, y = u.y; for (let i = o.i; i < o.path.length; i++) { L += dist2d(x, y, ...o.path[i]); [x, y] = o.path[i]; } if (L < .3) { this.next(u, o); return; } if (!this.pushV(u, u.x, u.y, Math.atan2(y - u.y, x - u.x), n)) { u.orders = []; this.txt(u, TR('밀 사람이 모자라다'), 1); return; } u.bk = Math.abs(angDiff(u.h, Math.atan2(y - u.y, x - u.x))) > 1.9 && L < 90 ? 1 : 0; } // 가까운 뒤쪽으로는 포구를 적에게 둔 채 다리부터 끌고 간다
    if (u.dep > 0) { u.dep = Math.max(0, u.dep - DT / this.foldT(u, 0, n)); u.tur *= .9; if (u.dep === 0) u.tur = 0; return; }
    const v = this.pushV(u, u.x, u.y, dir, n), hd = u.bk ? dir + Math.PI : dir, off = angDiff(u.h, hd), r = clamp(26 * Math.pow(450 / d.kg, .3), 14, 30) * DEG * DT * Math.min(1, n / 3); u.h += clamp(off, -r, r);
    if (!v) { u.stk = (u.stk || 0) + DT; if (u.stk > 4) { u.stk = 0; u.orders = []; this.txt(u, TR('더 밀 수 없다'), 1); } return; } u.stk = 0;
    u.fat = Math.min(100, u.fat + DT * (.55 + d.kg / 9000 * d.men.length / n)); if (Math.abs(off) > .4 && D > .6) return; // 방향부터 잡는다
    u.spd = v * (1 - Math.abs(off)); const s = Math.min(D, u.spd * DT); u.x += Math.cos(dir) * s; u.y += Math.sin(dir) * s; if (D <= s + .3) this.next(u, o);
  },
  // 다리를 벌린 채 포를 돌리는 빠르기
  slewV(u) { return 14 * Math.pow(Math.min(1, 450 / this.D(u).kg), .4) * Math.min(1, this.hands(u) / 3) * DEG; },
  // 다리 끝 [뒤, 옆, 높이]. f: 접은 정도
  trailEnd(u, f) { const L = GTL[this.D(u).look] || 2.7, a = lerp(.32, .02, smooth(.12, .88, f)); return [-L * Math.cos(a), .18 + L * Math.sin(a), .1 + .4 * smooth(0, .12, f)]; },
  // 접을 때와 밀 때 조원의 자리 [앞, 옆, 손 앞, 손 옆, 손 높이]. k: 몇 번째, n: 모두 몇 명
  pushSlot(u, k, n, f) {
    const [ex, ez, eh] = this.trailEnd(u, f), W = s => [-.52, s * 1.0, -.05, s * .8, .72], E = s => [ex - .05, s * (ez + .36), ex + .1, s * ez, eh], M = s => [ex * .62, s * (ez * .66 + .42), ex * .62 + .1, s * (ez * .66), .12 + eh * .8], C = [ex - .5, 0, ex, 0, eh];
    const L = n === 1 ? [C] : n === 2 ? [E(-1), E(1)] : n === 3 ? [W(-1), W(1), C] : [W(-1), W(1), E(-1), E(1), M(-1), M(1)]; return L[k] || [ex - 1.6 - (k - 6) * .5, k & 1 ? .8 : -.8];
  },
});
