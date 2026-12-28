'use strict';
// 소련군 소총소대는 통째로 움직인다: 소대장이 소리와 몸짓으로 이끌어 명령이 분대마다 갈라지지 않는다. 화면과 주고받는 모양은 README '소대 명령'
// 르제프 작전의 전투(order가 있는 전투)에서만 켠다. 시나리오는 그대로다
const PLT = { of: new Set(['s_hq', 's_sq41', 's_sq41a', 's_sq43', 's_mil', 's_nkvd', 's_guard']), book: 19421109, town: [70, 6, 3], // book: 새 보병 교범. 이날부터는 소대와 분대 명령을 골라 쓴다. town: AI가 소대를 푸는 곳 [이 거리 안에, 집이 이만큼이면 풀고, 이보다 적으면 다시 묶는다]
  gap: 18, rad: 60, wide: 90, back: 80, wait: [60, 120], late: 6 }; // 분대 사이 최소 간격, 소대의 최대 반지름, 중대 공격에서 소대마다의 폭, 뒷줄의 거리(m), 출발까지 [보통, 중대 본부가 없을 때], 소대장이 없을 때 늦어지는 시간(초)
Object.assign(Sim.prototype, {
  pltOn() { return !!this.cfg.order; },
  // 건물에 돌입한 분대: 안에 있거나 건물로 가는 동안은 따로 명령받는다. 밖으로 나가라는 명령을 받으면 소대로 돌아온다
  apart(u) { return !!u.sb && (!!u.as || u.orders.some(o => o.k === 'storm' || o.k === 'breach') || !!this.map.bldAt(...this.lastPt(u))); },
  // 소대 gi에서 함께 움직이는 부대. 이끄는 부대가 먼저다. 공황에 빠진 분대도 남지만 명령은 받지 않는다
  squads(gi) {
    const g = this.groups[gi]; if (!this.pltOn() || g.s !== SU || g.sq) return [];
    return g.u.map(i => this.units[i]).filter(u => PLT.of.has(u.k) && this.alive(u) && !this.apart(u)).sort((a, b) => (this.D(b).hq || 0) - (this.D(a).hq || 0) || (a.st >= ST.PANIC) - (b.st >= ST.PANIC) || a.id - b.id);
  },
  bound(u) { if (!this.pltOn() || !PLT.of.has(u.k)) return null; const L = this.squads(u.g); return L.length > 1 && L.includes(u) ? L.map(q => q.id) : null; },
  // 새 교범이 나온 뒤에는 소대를 분대로 풀거나 다시 묶을 수 있다. 성공하면 '', 아직이면 'book'
  unbind(gi, on) { const d = this.cfg.order && this.cfg.order.date; if (!d || d.y * 1e4 + d.m * 100 + d.d < PLT.book) return 'book'; const g = this.groups[gi]; if (on) { g.sq = 1; this.coyOut(gi); } else delete g.sq; return ''; },
  // 소대 이동. 성공하면 '', 아니면 까닭 (state, path, kind)
  boundOrder(u, k, x, y, o = {}) {
    if (!MOVE[k] || k === 'storm' || k === 'mount' || k === 'breach') return 'kind'; if (!this.bound(u)) return 'state';
    const e = this.pltMarch(u.g, k, x, y, o); if (!e) this.coyOut(u.g); return e;
  },
  // 분대마다의 자리: 처음 명령할 때의 간격을 지킨다. 너무 붙었으면 벌리고 너무 퍼졌으면 좁힌다
  pltForm(gi, L) {
    const g = this.groups[gi]; if (this.started && g.fm && (g.fs || g.co) && L.every(u => g.fm[u.id])) return g.fm; g.fs = this.started ? 1 : 0; // fs: 전투가 시작된 뒤에 정한 간격. 배치 중의 것은 다시 잰다
    const P = L.map(u => [u.x, u.y]), n = P.length, c = [0, 1].map(i => P.reduce((a, p) => a + p[i], 0) / n), r = Math.max(...P.map(p => dist2d(p[0], p[1], ...c))), q = r > PLT.rad ? PLT.rad / r : 1; for (const p of P) { p[0] = (p[0] - c[0]) * q; p[1] = (p[1] - c[1]) * q; }
    for (let t = 0; t < 12; t++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = P[i], b = P[j], D = dist2d(...a, ...b); if (D >= PLT.gap) continue; const w = D > .5 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : i * 2 + j, m = (PLT.gap - D) / 2 + .1; a[0] -= Math.cos(w) * m; a[1] -= Math.sin(w) * m; b[0] += Math.cos(w) * m; b[1] += Math.sin(w) * m; }
    g.fm = {}; L.forEach((u, i) => { g.fm[u.id] = P[i].map(v => +v.toFixed(1)); }); return g.fm;
  },
  // 자리 곁에서 몸을 가릴 곳을 고른다. 다른 분대의 자리와 적이 있는 것으로 아는 건물은 피한다
  nook(s, x, y, used) {
    const M = this.map, K = this.known[s], foe = new Set(Object.keys(K).map(i => M.bldAt(K[i].x, K[i].y)).filter(Boolean)); let b = null, bs = -1e9;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const D = Math.hypot(i, j) * 6, p = x + i * 6, q = y + j * 6; if (D > 13 || p < 4 || q < 4 || p > M.W - 4 || q > M.H - 4 || !M.mv(M.ci(p, q), 'inf')) continue;
      const h = M.bldAt(p, q); if (h && foe.has(h) || used.some(e => dist2d(e[0], e[1], p, q) < 12 || h && M.bldAt(e[0], e[1]) === h)) continue; const v = M.cover(p, q) - D * .02; if (v > bs) { bs = v; b = [p, q]; }
    }
    return b;
  },
  // o: add 경유점, risk 길 찾기의 위험, calm 눌린 분대는 빼기(AI), dl 명령이 먹는 시간, fm 새 대형
  pltMarch(gi, k, x, y, o = {}) {
    const g = this.groups[gi], A = this.squads(gi); if (o.fm) g.fm = o.fm; if (!A.length) return 'state'; const F = this.pltForm(gi, A), hq = this.units[g.u[0]], L = A.filter(u => u.st < ST.PANIC && !(o.calm && u.supp > 45)); if (!L.length) return 'state';
    const b = this.map.bldAt(x, y), used = [], O = [...L].sort((p, q) => Math.hypot(...F[p.id]) - Math.hypot(...F[q.id])); let ok = 0, dl = 0;
    for (const [i, u] of O.entries()) { // 가운데에 가까운 분대부터. 건물을 짚었으면 첫 분대가 그 건물로 간다
      const was = [u.orders, u.delay, u.holdT], [fx, fy] = F[u.id]; if (!o.add) this.clear(u); let hit = 0;
      for (const m of [1, .5, 0]) { const px = clamp(x + fx * m, 4, this.map.W - 4), py = clamp(y + fy * m, 4, this.map.H - 4), p = b && !i ? [x, y] : this.nook(g.s, px, py, used) || (m ? null : [px, py]); if (p && this.order(u, k, p[0], p[1], { risk: o.risk })) { used.push(this.lastPt(u)); hit = 1; break; } }
      if (hit) { ok++; u.sb = 0; dl = Math.max(dl, u.delay); } else [u.orders, u.delay, u.holdT] = was;
    }
    if (!ok) return 'path';
    if (this.started && !o.add) { const d = o.dl ?? dl + (this.alive(hq) && hq.st < ST.PANIC ? 0 : PLT.late); for (const u of O) if (u.orders.length) u.delay = d; } // 함께 일어선다
    g.mv = 1; return '';
  },
  // 1초마다: 앞선 분대가 뒤처진 분대를 기다리고, 때가 된 중대 공격이 출발한다
  pltTick() {
    const S = {}; for (const [gi, g] of this.groups.entries()) {
      if (g.co && !g.co.go && this.t >= g.co.t) { const c = g.co; c.go = 1; delete g.coy; if (this.pltMarch(gi, 'quick', c.to[0], c.to[1], { dl: .5 })) delete g.co; }
      for (const i of g.u) { const u = this.units[i]; if (u.sb && !this.apart(u)) u.sb = 0; } if (!g.mv) continue; const L = this.squads(gi).filter(u => u.orders.length); for (const i of g.u) this.units[i].pace = 0;
      if (!L.length) { g.mv = 0; if (g.co && g.co.go) delete g.co; continue; } const k = g.co && g.co.go ? 'c' + g.co.id : gi; (S[k] = S[k] || []).push(...L);
    }
    for (const k in S) {
      const R = S[k].map(u => { let d = 0, x = u.x, y = u.y; for (const o of u.orders) for (let i = o.i; i < o.path.length; i++) { const p = o.path[i]; d += dist2d(x, y, p[0], p[1]); [x, y] = p; } return [u, d]; }), near = Math.min(...R.map(r => r[1])), far = Math.max(0, ...R.filter(([u, d]) => u.st === ST.OK && !u.cr && d < near + 150).map(r => r[1])); // 눌린 분대와 한참 떨어진 분대는 기다리지 않는다
      for (const [u, d] of R) if (far - d > 12 && u.supp < 15) u.pace = clamp(1 - (far - d - 12) / 40, .25, 1);
    }
  },
  // ---- 중대 공격. g.co: 엔진이 쓰는 값, g.coy: 출발을 기다리는 동안 화면이 읽는 값 { P 함께 가는 소대, x, y, t, form, swap, plan }
  // 한 소대가 빠진다
  coyOut(gi) { const g = this.groups[gi], c = g.co; delete g.co; delete g.coy; if (c) for (const q of this.groups) if (q.coy && q.co && q.co.id === c.id) { q.coy.P = q.coy.P.filter(i => i !== gi); q.coy.plan.ps = q.coy.plan.ps.filter(p => p.g !== gi); } },
  // 함께 공격할 소대: 같은 작전 부대의 소총소대를 셋씩 묶고, 하나만 남으면 앞 중대에 붙인다
  coy(u) {
    if (this.fixed(u) || !this.bound(u)) return null; const G = this.groups, me = G[u.g], L = G.map((g, i) => i).filter(i => G[i].s === me.s && G[i].op === me.op && G[i].u.some(q => PLT.of.has(this.units[q].k))), C = []; for (let i = 0; i < L.length; i += 3) C.push(L.slice(i, i + 3)); if (C.length > 1 && C[C.length - 1].length === 1) C[C.length - 2].push(...C.pop());
    const r = C.find(c => c.includes(u.g)).filter(i => this.squads(i).some(q => q.st < ST.PANIC)); return r.length > 1 ? r : null;
  },
  // form 0 나란히, 1 뒤에 하나(넷이면 둘). swap: 좌우 바꾸기
  coyPlan(groups, { x, y, form = 0, swap = 0 }) {
    const M = this.map, L = [...new Set(groups)].map(g => ({ g, us: this.squads(g).filter(u => u.st < ST.PANIC) })).filter(p => p.us.length); if (L.length < 2) return null;
    for (const p of L) { p.x = p.us.reduce((a, u) => a + u.x, 0) / p.us.length; p.y = p.us.reduce((a, u) => a + u.y, 0) / p.us.length; }
    const n = L.length, cx = L.reduce((a, p) => a + p.x, 0) / n, cy = L.reduce((a, p) => a + p.y, 0) / n, h = Math.atan2(y - cy, x - cx), c = Math.cos(h), s = Math.sin(h), al = (p, q) => (p - x) * c + (q - y) * s, la = (p, q) => (q - y) * c - (p - x) * s; // al: 목표에서 앞쪽으로, la: 오른쪽으로
    L.sort((a, b) => la(a.x, a.y) - la(b.x, b.y) || a.g - b.g); if (swap) L.reverse();
    const nb = form && n > 2 ? n > 3 ? 2 : 1 : 0, nf = n - nb, w = nf * PLT.wide, a0 = Math.min(-40, Math.max(...L.map(p => al(p.x, p.y)))), at = (a, l) => [clamp(x + c * a - s * l, 20, M.W - 20), clamp(y + s * a + c * l, 20, M.H - 20)];
    const rear = nb === 1 ? [L.splice(1, 1)[0]] : nb ? L.splice(2, 2) : [], row = (R, b) => R.map((p, i) => { const l = (i - (R.length - 1) / 2) * PLT.wide; return { g: p.g, from: at(a0 - b, l), to: at(-b, l), us: p.us }; }), ps = [...row(L, 0), ...row(rear, PLT.back)];
    const co = this.units.some(u => u.s === SU && this.alive(u) && this.D(u).hq === 2 && this.groups[u.g].op === this.groups[ps[0].g].op), run = Math.max(...ps.flatMap(p => p.us.map(u => dist2d(u.x, u.y, ...p.from)))) / 2.2 + 10;
    return { min: this.t + Math.max(PLT.wait[co ? 0 : 1], Math.min(300, Math.ceil(run / 10) * 10)), w, line: [at(a0, -w / 2), at(a0, w / 2)], ps: ps.map(({ g, from, to }) => ({ g, from, to })), h };
  },
  coyAttack(groups, o) {
    const p = this.coyPlan(groups, o); if (!p) return 'n'; if (o.t < p.min - 5) return 'late'; const id = 1 + Math.max(0, ...this.groups.map(g => g.co ? g.co.id : 0)), c = Math.cos(p.h), s = Math.sin(p.h), was = p.ps.map(q => this.groups[q.g].fm);
    for (const q of p.ps) if (!this.map.path(...q.from, ...q.to, 'inf')) return 'path';
    for (const q of p.ps) { // 소대는 분대를 옆으로 벌리고 본부가 뒤에 선다
      const L = this.squads(q.g), S = L.filter(u => !this.D(u).hq).sort((a, b) => (a.y - b.y) * c - (a.x - b.x) * s), fm = {}; for (const u of L) { const i = S.indexOf(u), a = i < 0 ? -20 : 0, l = i < 0 ? 0 : (i - (S.length - 1) / 2) * 28; fm[u.id] = [+(c * a - s * l).toFixed(1), +(s * a + c * l).toFixed(1)]; }
      const e = this.pltMarch(q.g, 'quick', ...q.from, { fm }); if (e) { p.ps.forEach((q, i) => { this.groups[q.g].fm = was[i]; }); return e; }
    }
    for (const q of p.ps) this.coyOut(q.g);
    for (const q of p.ps) { const g = this.groups[q.g]; g.co = { id, t: o.t, from: q.from, to: q.to, h: p.h }; g.coy = { P: p.ps.map(e => e.g), x: o.x, y: o.y, t: o.t, form: o.form || 0, swap: o.swap || 0, plan: JSON.parse(JSON.stringify(p)) }; }
    return '';
  },
  coyCancel(groups) { for (const i of groups) { const g = this.groups[i]; if (g.co && !g.co.go) { this.coyOut(i); for (const u of this.squads(i)) this.clear(u); } } }
});
