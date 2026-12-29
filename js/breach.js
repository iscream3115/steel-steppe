'use strict';
// 엔진 쪽이다. 단추와 진행 표시는 UI, 겉모습은 그래픽과 모델링 팀이 그린다
// 길 내기: 가위로 철조망을 끊고, 손으로 지뢰를 찾고, 폭약으로 한 번에 트고, 포탄이 줄을 끊는다. 규칙은 OBSTACLES.md
// 모두 추정값이다. 낸 길은 장애물의 gap에 남아 두 편이 함께 쓴다
const BRCH = { cut: 30, sap: 15, probe: 60, // 줄 하나를 끊는 시간(초), 공병의 시간, 손으로 지뢰를 찾아 1m 나아가는 시간
  lay: 6, fuse: 8, safe: 9, tnt: 1.5, deep: 5, // 폭약: 놓는 시간, 도화선이 타는 시간(초), 물러날 거리(m), 폭약(kg), 지뢰밭에서 한 번에 트는 깊이(m)
  w: { cut: 1.5, ap: 1.5, at: 4, blast: 4 }, // 길의 폭(m)
  back: 12, arm: 1.8, slow: 40, // 분대가 띠에서 떨어져 기다리는 거리, 끊을 줄에서 병사까지의 거리, 기다릴 자리까지 이만큼 남으면 급속을 그치고 걷는다(m). 걸어야 모르던 지뢰밭을 알아본다
  he: .2, sh: 1.7 }; // 줄을 끊는 가장 작은 포탄의 폭약(kg), 끊기는 폭 = 이 값 x 폭약의 세제곱근(m)
Object.assign(Sim.prototype, {
  // 이 부대가 이 장애물에 쓸 수 있는 방법. 없으면 false. cut 가위, probe 손으로 찾기, blast 폭약
  canBreach(u, id) {
    const o = (this.obs || []).find(q => q.id === id), d = this.D(u); if (!o || !o.p || !OBS.off[o.k] || o.s !== u.s && !o.kn || u.cls !== 'inf' || !this.alive(u) || u.st === ST.OFF || u.st === ST.RIDE || d.heavy || d.mort || d.fo || this.fixed(u)) return false;
    const L = o.k === 'wire' ? ['cut'] : d.sat && o.k !== 'ditch' ? ['probe'] : []; if (u.sat > 0 && o.k !== 'at') L.push('blast'); return L.length ? L : false;
  },
  // o.ob: 장애물의 id, o.by: 방법(없으면 폭약이 있고 줄이 둘 이상이거나 대인 지뢰밭일 때 폭약). x, y에서 가장 가까운 자리에 길을 낸다
  orderBreach(u, x, y, o) {
    const L = this.canBreach(u, o.ob), g = L && this.obsGeo().L.find(q => q.o.id === o.ob); if (!g) return false;
    const b = this.obsLoc(g, x, y), q = clamp(b.q, 1, g.len - 1), [px, py] = this.lastPt(u), a = this.obsLoc(g, px, py), sd = a.v < 0 ? -1 : 1; if (this.obsBare(g, q) || this.obsWays(g, u).some(e => Math.abs(e.q * g.len - q) < e.w / 2 + 1)) return false; // 이미 지날 수 있다
    const by = L.includes(o.by) ? o.by : L.includes('blast') && (g.o.k !== 'wire' || g.o.n > 1) ? 'blast' : L[0], [X, Y] = this.obsAt(g, q, sd * (g.o.w / 2 + BRCH.back));
    if (!this.order(u, 'breach', X, Y, { go: 1, wait: 0, risk: o.risk })) return false; Object.assign(u.orders[u.orders.length - 1], { ob: o.ob, q: +(q / g.len).toFixed(4), sd, by }); if (this.pltOn()) u.sb = 1; return true;
  },
  breachEnd(u) { const m = u.br && u.men[u.br.m]; if (m) delete m.bz; delete u.br; },
  rowV(o, i) { return (i - (o.n - 1) / 2) * o.w / o.n; }, // i번째 줄이 가운데 선에서 떨어진 거리
  // 자리에 닿은 분대가 틱마다 하는 일. 한 사람이 나가 일하고 나머지는 뒤에서 엄호한다
  breach(u, o) {
    u.spd = 0; const g = this.obsGeo().L.find(q => q.o.id === o.ob), done = () => { this.breachEnd(u); u.orders.shift(); if (u.orders[0]) this.obsTurn(u); }; if (!g) return done(); const O = g.o, q = o.q * g.len;
    if (!u.br && this.obsWays(g, u).some(e => Math.abs(e.q * g.len - q) < e.w / 2 + 1)) return done();
    const W = O.wk || (O.wk = []); let w = W.find(e => e.s === u.s && e.sd === o.sd && Math.abs(e.q - o.q) * g.len < 2.5); if (!w) W.push(w = { q: o.q, sd: o.sd, f: 0, s: u.s, ts: [] }); // 하다 만 자리는 이어서 한다. s: 일하는 편, ts: 줄을 끊은 시각(sd 쪽 줄부터). f: 끊은 줄 수, 지뢰밭은 튼 깊이(m)
    const B = u.br || (u.br = { id: O.id, q: w.q, f: 0, by: o.by, m: -1, t: 0, ph: 0 }), M = u.men; if (B.by === 'blast' && !(u.sat > 0) && !B.ph) { if (O.k === 'ditch') return done(); B.by = O.k === 'wire' ? 'cut' : 'probe'; B.t = 0; }
    let m = M[B.m]; if (!m || !m.ok || m.sg || m.tr) { if (m) delete m.bz; const [X, Y] = this.obsAt(g, w.q * g.len, o.sd * O.w / 2), lmg = e => e.w === 'mg34' || e.w === 'mg42' || e.w === 'dp28' ? 1 : 0; const L = M.map((e, i) => [e, i]).filter(([e]) => e.ok && !(e.wu > this.t) && !e.sg && !e.tr).sort(([a], [b]) => lmg(a) - lmg(b) || dist2d(a.x, a.y, X, Y) - dist2d(b.x, b.y, X, Y)); if (!L.length) return; if (B.ph < 2) { B.t = 0; B.ph = 0; } B.m = L[0][1]; m = L[0][0]; }
    const dp = O.k === 'ditch' ? O.w / 2 : BRCH.deep, q0 = w.q * g.len, all = O.k === 'wire' ? O.n : O.w; let v, at = 0;
    if (B.by === 'cut') { while (w.f < O.n && this.rowCut(g, q0, o.sd > 0 ? O.n - 1 - w.f : w.f)) { w.f++; w.ts.push(+this.t.toFixed(1)); } if (w.f < O.n) v = this.rowV(O, o.sd > 0 ? O.n - 1 - w.f : w.f) + o.sd * BRCH.arm; }
    else if (B.by === 'probe') v = o.sd * (O.w / 2 - w.f + .8); else v = o.sd * (O.w / 2 - (O.k === 'wire' ? 0 : w.f) + .6);
    if (w.f < all) {
      if (B.ph === 2) v += o.sd * (BRCH.safe + 2); const [X, Y] = this.obsAt(g, q0, v), D = dist2d(m.x, m.y, X, Y); at = D < .35; const free = u.st < ST.PIN && !(m.wu > this.t); m.bz = B.ph === 2 ? 4 : at && free ? { cut: 1, probe: 2, blast: 3 }[B.by] : 4; m.bx2 = +X.toFixed(2); m.by2 = +Y.toFixed(2); const [fx, fy] = this.obsAt(g, q0, v - o.sd * 3); m.bh = +Math.atan2(fy - Y, fx - X).toFixed(3);
      if (B.by === 'cut') { if (at && free) { const T = this.D(u).sat ? BRCH.sap : BRCH.cut; B.t += DT; if (B.t >= T) { B.t = 0; w.f++; w.ts.push(+this.t.toFixed(1)); } B.f = (w.f + B.t / T) / O.n; } }
      else if (B.by === 'probe') { if (at && free) { w.f = Math.min(O.w, +(w.f + DT / BRCH.probe).toFixed(5)); B.f = w.f / O.w; } }
      else if (!B.ph) { if (at && free) { B.t += DT; if (B.t >= BRCH.lay) { B.ph = 2; B.t = 0; u.sat--; } } }
      else { // 도화선에 불이 붙었다. 눌려도 멈추지 않는다
        B.t += DT; if (B.t >= BRCH.fuse && (dist2d(m.x, m.y, ...this.obsAt(g, q0, v - o.sd * (BRCH.safe + 2))) > BRCH.safe - 1 || B.t > BRCH.fuse * 2)) { const [bx, by] = this.obsAt(g, q0, O.k === 'wire' ? 0 : o.sd * (O.w / 2 - w.f - dp / 2)); B.ph = 0; B.t = 0; w.f = O.k === 'wire' ? O.n : Math.min(O.w, w.f + dp); B.f = w.f / all; this.txt(u, TR('폭파!'), 1); this._bx = 1; this.blast(bx, by, BRCH.tnt, 40, u.id, -1, 0, .45); this._bx = 0; if (!this.alive(u) || !u.br) return; }
      }
    }
    if (w.f >= all) { const k = B.by; W.splice(W.indexOf(w), 1); this.obsOpen(g, w.q, k === 'blast' ? BRCH.w.blast : O.k === 'wire' ? BRCH.w.cut : BRCH.w[O.k], u.s, k === 'blast' ? 1 : 0, k === 'blast' ? 'blast' : 'cut', k === 'cut' ? { sd: w.sd, ts: w.ts } : {}); this.txt(u, TR('길을 냈다'), 1); done(); }
  },
  obsOpen(g, q, w, s, kn, by, more) { const o = g.o; o.gap.push({ q: +q.toFixed(4), w: +w.toFixed(2), s, kn, t: +this.t.toFixed(1), by, ...more }); const [x, y] = this.obsAt(g, q * g.len, 0); this.ev('cut', { x, y, id: o.id }); this._og = null; if (o.k === 'ditch') this.obsDig(); },
  // 일하는 병사의 걸음과 자세. true면 이 병사의 움직임은 끝났다. m.bz: 1 끊기, 2 찾기, 3 폭약 놓기, 4 오가거나 멈춤
  breachWalk(u, m) {
    const t = this.t, dx = m.bx2 - m.x, dy = m.by2 - m.y, D = Math.hypot(dx, dy), run = u.br.by === 'blast'; m.wi = -1; m.cv = 0; if (m.wu > t || u.st >= ST.PIN && !(run && u.br.ph === 2)) { m.v = 0; m.p = POSE.PRONE; return true; }
    if (D < .3) { m.v = 0; m.h += clamp(angDiff(m.h, m.bh), -4 * DT, 4 * DT); m.p = m.bz === 3 ? POSE.KNEEL : POSE.PRONE; return true; }
    const near = D < 8 && !run, V = near ? CRAWL_V : 2.6 * (m.wl === 'leg' ? .75 : 1), s = Math.min(D, V * DT); m.a = Math.atan2(dy, dx); m.x += dx / D * s; m.y += dy / D * s; m.h += clamp(angDiff(m.h, m.a), -5 * DT, 5 * DT); m.v = V; m.mvT = t; m.pt = 0; m.p = near ? POSE.CRAWL : V > 2.35 ? POSE.RUN : POSE.WALK; return true;
  },
  // ---- 포탄: 맞은 자리의 줄만 끊긴다. 모든 줄이 한자리에서 끊겨야 길이 된다. o.sc: [[자리 q(m), 폭(m), 끊긴 줄의 비트, 시각], …]
  rowCut(g, q, i) { return (g.o.sc || []).some(e => e[2] >> i & 1 && Math.abs(e[0] - q) < e[1] / 2 - .5); },
  obsShell(x, y, he, side) {
    const L = this.obsNear(x, y), w = BRCH.sh * Math.cbrt(he); if (!L || this._bx) return; // 길 내기의 폭약은 따로 셈한다
    for (const g of [...L]) {
      const o = g.o; if (o.k !== 'wire') continue; const b = this.obsLoc(g, x, y); if (b.out || Math.abs(b.v) > o.w / 2 + w || this.obsBare(g, b.q) || this.obsGap(g, b.q)) continue; let k = 0; for (let i = 0; i < o.n; i++) if (Math.abs(this.rowV(o, i) - b.v) < w / 2) k |= 1 << i; if (!k) continue;
      const S = o.sc || (o.sc = []); S.push([+b.q.toFixed(2), +w.toFixed(2), k, +this.t.toFixed(1)]); if (S.length > 60) S.shift();
      let lo = b.q - w / 2, hi = b.q + w / 2; for (let i = 0; i < o.n && hi > lo; i++) { if (k >> i & 1) continue; let bl = 0, bh = 0; for (const e of S) if (e[2] >> i & 1) { const l = Math.max(lo, e[0] - e[1] / 2), h = Math.min(hi, e[0] + e[1] / 2); if (h - l > bh - bl) { bl = l; bh = h; } } lo = bl; hi = bh; }
      if (hi - lo >= 1) this.obsOpen(g, (lo + hi) / 2 / g.len, hi - lo, side < 0 ? 1 - o.s : side, 1, 'shell');
    }
  }
});
