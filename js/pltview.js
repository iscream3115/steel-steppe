'use strict';
// 소대를 통째로 명령하는 화면과 중대 공격. 누가 묶이는지, 어디로 가는지는 모두 엔진(js/platoon.js)이 정한다 (sim.bound, sim.coyPlan …). 그 함수가 없거나 bound 가 null 이면 아무것도 바뀌지 않는다
const Plt = {
  q: null, then: null, gs: [], T: [60, 120, 180, 300], // q: 짜고 있는 중대 공격 { P, x, y, d, form, swap }, then: 분대를 고르면 내릴 명령 { k, g, hit }, gs: 통째로 고른 소대들
  WHY: { state: TR('명령을 받을 수 있는 분대가 없습니다'), path: TR('갈 수 없는 곳이거나 움직일 수 없는 유닛입니다'), late: TR('출발 시각이 너무 이릅니다. 더 늦게 고르세요'), n: TR('함께 공격할 소대가 둘은 있어야 합니다'), kind: TR('소대 전체에는 내릴 수 없는 명령입니다') },
  say(e) { if (e) Game.toast(this.WHY[e] || this.WHY.path); return e; },
  // ---- 누가 함께 움직이는가
  b(u) { const s = Game.sim; if (!s.bound || u.s !== Game.side || Game.phase === 'demo') return null; const L = s.bound(u); return L && L.length ? L : null; },
  // 누르면 함께 골라지는 부대. 배치할 때는 자리를 따로 옮길 수 있게 하나씩 고른다
  ids(id) { return Game.phase !== 'setup' && this.b(Game.sim.units[id]) || [id]; },
  whole(g) { const s = Game.sim, U = s.groups[g].u.map(i => s.units[i]).filter(u => s.active(u)); for (const u of U) { const L = this.b(u); if (L) return L; } return U.map(u => u.id); },
  // 고른 것이 묶인 소대로만, 저마다 통째로 되어 있으면 그 소대들
  groups(S = Game.selU()) { const N = new Set(S.map(u => u.id)), G = new Set(); if (!S.length || !Game.sim.bound) return []; for (const u of S) { if (G.has(u.g) && this.b(u)) continue; const L = this.b(u); if (!L || !L.every(i => N.has(i))) return []; G.add(u.g); } return [...G]; },
  // 소대에서 한 분대만 고른 상태. 그 분대에는 탑승, 하차, 돌입, 층 선택만 따로 내린다
  solo(S = Game.selU()) { const L = Game.phase !== 'setup' && S.length === 1 && this.b(S[0]); return !!L && L.length > 1; },
  // ---- 새 교범(1942년 11월 9일)부터는 소대마다 분대로 풀어 쓰거나 다시 묶는다. 풀면 엔진이 분대를 묶지 않으므로 나머지 화면은 다른 보병과 똑같이 움직인다
  book() { const s = Game.sim, d = s.bound && s.unbind && s.cfg.order && s.cfg.order.date; return !!d && d.y * 1e4 + d.m * 100 + d.d >= PLT.book; },
  loose(S = Game.selU()) { const s = Game.sim; return this.book() ? [...new Set(S.map(u => u.g))].filter(g => s.groups[g].sq && s.groups[g].s === Game.side && s.groups[g].u.filter(i => PLT.of.has(s.units[i].k) && s.active(s.units[i])).length > 1) : []; },
  tied(S = Game.selU()) { return this.book() ? [...new Set(S.filter(u => this.b(u)).map(u => u.g))] : []; },
  // 고른 소대들을 풀거나(1) 묶는다(0). 글쇠 I 는 묶인 소대가 있으면 풀고 없으면 묶는다
  free(on) {
    const G = Game, s = G.sim, T = this.tied(), L = on === undefined ? T.length ? T : this.loose() : on ? T : this.loose(), k = on === undefined ? +(T.length > 0) : on; if (!L.length || !G.canOrder()) return; const was = L.some(g => this.live(g)), one = G.sel.length === 1 && k;
    if (G.mode === 'coy' || G.mode === 'who') this.stop(); for (const g of L) s.unbind(g, k); this.apT = 0; const I = one ? G.sel : L.flatMap(g => this.whole(g)); G.select([...new Set(I)], 1); G.refresh(); G.toast(k ? was ? TR('분대마다 명령합니다. 기다리던 중대 공격에서는 빠졌습니다') : TR('이제 분대마다 따로 명령합니다') : TR('소대를 묶었습니다. 이제 함께 움직입니다'), 3);
  },
  swap(on) { return Game.phase === 'play' ? '' : `<button data-free="${on}">${on ? TR('분대마다 명령') : TR('소대로 묶기')}<kbd> I</kbd></button>`; },
  ONE: ['breach', 'storm', 'mount', 'unmount', 'floor', 'los'],
  // 건물에 돌입해 소대와 따로 명령받는 분대들
  apart() { const G = Game, s = G.sim, n = performance.now(); if (!s.bound) return new Set(); if (this.ap && this.apS === s && n - this.apT < 250) return this.ap; const A = this.ap = new Set(); this.apS = s; this.apT = n; for (const u of s.units) if (u.s === G.side && u.sb && s.alive(u) && s.apart(u)) A.add(u.id); return A; },
  // 통째로 고른 소대는 분대가 빠지거나 돌아와도 그대로 소대를 고른 것이다
  tidy() { const G = Game; if (!this.gs.length || G.phase === 'play') return; const L = this.gs.flatMap(g => this.whole(g)); if (L.join() !== G.sel.join()) { G.sel = L; if (!L.length) this.gs = []; } },
  picked() { this.gs = this.groups(); },
  no(g) { const s = Game.sim, a = s.groups[g], k = s.groups.filter(q => q.s === a.s && q.key === a.key); return k.length > 1 ? TR`${k.indexOf(a) + 1}소대` : a.n; },
  mid(g) { const G = Game, P = this.whole(g).map(i => G.v[i]); return P.length && [P.reduce((a, s) => a + s.x, 0) / P.length, P.reduce((a, s) => a + s.y, 0) / P.length, P]; },
  mmss: t => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); },
  // ---- 명령. 소대에 내릴 것은 여기서 내리고, 따로 다룰 부대만 돌려준다
  move(us, k, g, fresh) {
    const s = Game.sim; if (!s.bound || k === 'storm' || k === 'mount') return us; const L = new Map(), rest = []; for (const u of us) { const b = this.b(u); b ? L.set(b[0], b) : rest.push(u); } if (!L.size) return us;
    const at = b => { const P = b.map(i => s.units[i]).filter(u => s.alive(u)).map(u => fresh ? [u.x, u.y] : s.lastPt(u)); return P.length ? [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length] : [g[0], g[1]]; }, M = [...L.values()].map(b => [b, at(b)]), n = M.length, cx = M.reduce((a, m) => a + m[1][0], 0) / n, cy = M.reduce((a, m) => a + m[1][1], 0) / n;
    const E = M.map(([b, m]) => s.boundOrder(s.units[b[0]], k, clamp(g[0] + (n > 1 ? m[0] - cx : 0), 4, s.map.W - 4), clamp(g[1] + (n > 1 ? m[1] - cy : 0), 4, s.map.H - 4), { add: fresh ? 0 : 1 })).filter(Boolean); if (E.length) this.say(E[0]); return rest;
  },
  // 돌입과 탑승은 분대 하나에 내린다: 소대를 고른 채라면 어느 분대인지 먼저 묻는다
  asks(us, k) { return (k === 'storm' || k === 'breach' || k === 'mount') && us.length > 1 && us.some(u => this.b(u)); },
  who(k, g, hit) { this.then = { k, g, hit }; Game.mode = 'who'; UI.card(); UI.cmds(); UI.hint(); },
  can(u, k) { const s = Game.sim; return k === 'breach' ? Lane.can(u) : k === 'storm' ? s.canStorm(u) : u.cls === 'inf' && u.st !== ST.RIDE; },
  one(id) { // 분대 하나를 고른다
    const G = Game, u = G.sim.units[id], t = G.mode === 'who' && this.then; if (!u || !G.sim.active(u) || t && !this.can(u, t.k)) return; this.then = null; G.mode = null; G.select([id], 1);
    if (!t) return; if (!t.g) return G.setMode(t.k); G.moveTo([u], t.k, t.g, t.hit, 1); G.A.ui(540); G.refresh(); UI.hint();
  },
  stopCoy(us) { const s = Game.sim, P = [...new Set(us.map(u => u.g))].filter(g => this.live(g)); if (P.length) s.coyCancel(P); return P.length; },
  // ---- 중대 공격
  live(g) { const s = Game.sim, c = s.groups[g].coy; return c && s.t < c.t ? c : null; }, // 출발을 기다리는 명령 { P, x, y, t, form, swap, plan }
  coy() { const s = Game.sim, L = Game.canOrder() && s.coyPlan ? this.groups() : [], c = L.length && s.coy(s.units[this.whole(L[0])[0]]); return c && c.length > 1 ? c : null; },
  plan(x, y) { const q = this.q, k = [Game.sim.t, q.P, Math.round(x / 3), Math.round(y / 3), q.form, q.swap].join(); if (this.pk !== k) { this.pk = k; this.pv = Game.sim.coyPlan(q.P, { x, y, form: q.form, swap: q.swap }); } return this.pv && this.pv.ps ? this.pv : null; },
  start(P = this.coy(), c) {
    const G = Game; if (!P) return; this.pk = null; const M = P.map(g => this.mid(g)).filter(Boolean), cam = G.cam; G.select(P.flatMap(g => this.whole(g)));
    this.q = c ? { P, x: c.x, y: c.y, d: this.T.find(t => t >= c.t - G.sim.t - 1) || 300, form: c.form, swap: c.swap } : { P, x: null, y: null, d: 120, form: 0, swap: 0 }; G.mode = 'coy'; if (c) this.fix();
    else if (M.length) { G.follow = 0; Object.assign(cam, { x: M.reduce((a, m) => a + m[0], 0) / M.length + Math.cos(cam.yaw) * 35, y: M.reduce((a, m) => a + m[1], 0) / M.length + Math.sin(cam.yaw) * 35, go: { d: clamp(Math.max(...M.map(m => Math.hypot(m[0] - M[0][0], m[1] - M[0][1]))) * 1.5, Math.max(330, cam.dist), 800), p: Math.max(.8, cam.pitch) } }); }
    UI.all();
  },
  late(d, p) { return !!p && Game.sim.t + d < p.min - .5; },
  fix() { const q = this.q, p = q.x !== null && this.plan(q.x, q.y); if (p && this.late(q.d, p)) q.d = this.T.find(t => !this.late(t, p)) || 300; },
  point(g) { this.q.x = g[0]; this.q.y = g[1]; this.fix(); Game.A.ui(540); UI.cmds(); UI.hint(); },
  stop() { this.q = this.then = null; if (Game.mode === 'coy' || Game.mode === 'who') Game.mode = null; UI.card(); UI.cmds(); UI.hint(); },
  go() { const q = this.q, s = Game.sim, p = q && q.x !== null && this.plan(q.x, q.y); if (!p) return; if (this.say(s.coyAttack(q.P, { x: q.x, y: q.y, t: Math.max(s.t + q.d, p.min), form: q.form, swap: q.swap }))) return; this.stop(); Game.A.ui(540); Game.refresh(); },
  // ---- 지도 위. 부대 표식보다 먼저 그린다
  // 지금 보일 중대 공격들: [계획, 아직 고르는 중, 남은 초]
  shows(G) {
    const q = G.mode === 'coy' && this.q; if (q) { const m = q.x === null ? Overlay.aim(G) : [q.x, q.y], p = m && this.plan(m[0], m[1]); return p ? [[p, q.x === null, Math.max(q.d, p.min - G.sim.t)]] : []; }
    const D = new Set(), R = []; for (const g of this.groups()) { const l = this.live(g), k = l && [l.t, l.x, l.y].join(); if (l && l.plan && !D.has(k)) { D.add(k); R.push([l.plan, false, l.t - G.sim.t]); } } return R;
  },
  mini(G, c, X, Y) { if (G.sim.bound) for (const [p, ghost] of this.shows(G)) for (const l of p.ps) { const a = [X(l.from[0]), Y(l.from[1])], b = [X(l.to[0]), Y(l.to[1])]; c.beginPath(); c.moveTo(...a); c.lineTo(...b); Overlay.ink(c, SC[G.side], 1.8, ghost && [4, 3]); Overlay.head(c, b, a, SC[G.side], 1.8, 6); } },
  under(G, c, T) {
    if (!G.sim.bound) return; const own = SC[G.side], L = this.groups(), coy = G.mode === 'coy' && this.q;
    for (const g of L) { const m = this.mid(g); if (!m) continue; const P = m[2], pts = P.flatMap(s => Array.from({ length: 14 }, (_, i) => [s.x + Math.cos(i * TAU / 14) * 9, s.y + Math.sin(i * TAU / 14) * 9])).sort((a, b) => a[0] - b[0] || a[1] - b[1]); // 소대를 두르는 띠: 분대마다 원을 그리고 이어 붙인 바깥선
      const half = A => { const h = []; for (const p of A) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...half(pts), ...half(pts.reverse())], o = T.line([...H, H[0]]); c.closePath(); c.fillStyle = own + '1e'; c.fill(); Overlay.ink(c, own, 2.2);
      const lo = o.reduce((a, p) => !a || p[1] > a[1] ? p : a, null); if (lo && !coy) Overlay.tag(c, TR`${this.no(g)} · ${P.reduce((a, s) => a + s.n, 0)}명`, lo[0], lo[1] + 13, '#fff7df', 12, own); }
    for (const q of this.shows(G)) this.arrows(G, c, T, ...q);
  },
  arrows(G, c, T, p, ghost, t) {
    const own = SC[G.side], n = p.ps.length; if (!n) return; let fx = 0, fy = 0; for (const l of p.ps) { fx += l.to[0] - l.from[0]; fy += l.to[1] - l.from[1]; } const D = Math.hypot(fx, fy) / n; if (D < 5) return; fx /= n; fy /= n; const [A, B] = p.line, A1 = [A[0] + fx, A[1] + fy], B1 = [B[0] + fx, B[1] + fy];
    T.line([A, B, B1, A1]); c.closePath(); c.fillStyle = own + '16'; c.fill(); for (const s of [[A, A1], [B, B1]]) { T.line(s); Overlay.ink(c, own, 1.3, [3, 6]); } T.line([A, B]); Overlay.ink(c, INK, 2.4, [12, 5]); T.line([A1, B1]); Overlay.ink(c, own, 2.4); // 공격하는 너비, 출발선, 닿을 선
    for (const l of p.ps) { const m = this.mid(l.g), a = l.from, b = l.to, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.max(0, L - 14) / L; if (m) { T.line([[m[0], m[1]], a]); Overlay.ink(c, own, 1.3, [2, 5]); } const o = T.line([a, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]]); Overlay.ink(c, own, ghost ? 3 : 5, ghost && [10, 7]); if (o.length > 3) Overlay.head(c, o[o.length - 1], o[o.length - 3], own, 5); const s = T.P(a[0], a[1]); if (s) Overlay.tag(c, this.no(l.g), s[0], s[1], '#fff7df', 12, own); }
    const e = T.P(A[0], A[1]), h = T.P((A1[0] + B1[0]) / 2, (A1[1] + B1[1]) / 2); if (e) Overlay.say(c, TR('출발선'), e[0] - 26, e[1], INK, 12); if (h) Overlay.tag(c, TR`중대 공격 · ${Math.round(D)}m · ${this.mmss(t)} 뒤 출발`, h[0], h[1] - 24, INK, 13);
  },
  // ---- 판
  row(i, k) { const s = Game.sim, u = s.units[i], v = Game.v[i], ap = this.apart().has(i), ok = Game.phase !== 'play' && (!k || this.can(u, k)); return `<tr class="${ok ? 'pk' : ''}" ${ok ? `data-one="${i}" tabindex="0"` : ''}><td title="${UNITS[u.k].n}">${UNITS[u.k].hq ? UNITS[u.k].n : TR`${s.groups[u.g].u.filter(q => !UNITS[s.units[q].k].hq).indexOf(i) + 1}분대`}</td><td>${v.n}/${UNITS[u.k].men.length}</td><td class="${v.st || !u.c2 && !ap ? 'bad' : ''}">${ap && !v.st ? TR('따로 명령') : !v.st && Dig.in(u) ? TR`엄폐호 ${Dig.in(u)}명` : !v.st && Lane.now(u) ? Lane.now(u).t : !v.st && Bar.hung(u) ? TR('철조망 넘는 중') : u.c2 || v.st ? ST_N[v.st] : TR('지휘 두절')}</td><td><u title="${Math.round(v.supp)}%"><s style="width:${clamp(v.supp, 0, 100)}%"></s></u></td></tr>`; },
  // 소대를 고른 카드의 글. 소대가 아니면 빈 글
  card() {
    const G = Game, s = G.sim, L = this.groups(); if (!L.length || G.phase === 'setup' && G.sel.length === 1) return ''; const who = G.mode === 'who' && this.then, l = G.phase !== 'play' && L.map(g => this.live(g)).find(Boolean);
    const th = a => `<tr>${a.map(t => `<th>${t}</th>`).join('')}</tr>`, of = g => this.whole(g).concat(s.groups[g].u.filter(i => this.apart().has(i)));
    const body = L.length === 1 ? th(['', TR('병력'), TR('상태'), TR('제압')]) + of(L[0]).map(i => this.row(i, who && who.k)).join('') : th(['', TR('분대'), TR('병력'), TR('상태')]) + L.map(g => { const I = this.whole(g), n = I.filter(i => G.v[i].st).length; return `<tr class="pk" data-pl="${g}" tabindex="0"><td>${this.no(g)}</td><td>${I.filter(i => !UNITS[s.units[i].k].hq).length}</td><td>${I.reduce((a, i) => a + G.v[i].n, 0)}</td><td class="${n ? 'bad' : ''}">${n ? TR`${n}개 분대 흔들림` : ST_N[0]}</td></tr>`; }).join('');
    return (L.length === 1 ? `<h2>${esc(s.groups[L[0]].n)}<small>${esc(this.no(L[0]))}</small></h2>` : TR`<h2>소총중대<small>소대 ${L.length}개</small></h2>`) + (l ? TR`<p class="lv"><b>중대 공격 ${this.mmss(l.t - s.t)} 뒤 출발</b><button data-e="edit">고치기</button><button data-e="drop">거두기</button></p>` : '') + `<table class="pt">${body}</table><p class="why">${who ? who.k === 'storm' ? TR('돌입할 분대를 고르세요.') : who.k === 'breach' ? TR('길을 낼 분대를 고르세요.') : TR('탑승할 분대를 고르세요.') : this.book() ? `${TR('소대가 함께 움직입니다. 1942년 11월의 새 교범에는 분대마다 뛰는 구령도 있습니다.')} ${this.swap(1)}` : TR('분대장에게는 무전기도 지도도 없습니다. 소대장이 소리와 몸짓으로 모두를 이끌어, 명령은 소대 전체에 내려갑니다.')}</p>${G.selU().map(u => Bar.note(u)).find(Boolean) || ''}${Flow.note(G.selU())}`;
  },
  // 분대 하나를 고른 카드에 덧붙이는 글
  note(u) { if (this.loose().length) return `<p class="why">${TR('분대마다 따로 명령받는 소대입니다. 묶으면 함께 움직이고 중대 공격을 할 수 있습니다.')} ${this.swap(0)}</p>`; if (Game.phase === 'setup' || Game.phase === 'play' || Game.sel.length > 1) return ''; const a = this.apart().has(u.id); return a || this.solo([u]) ? `<p class="why">${a ? u.orders.some(o => o.k === 'breach') ? TR('길을 내는 동안 소대와 따로 움직입니다. 다 내면 소대로 돌아옵니다.') : TR('건물에 돌입해 소대와 따로 명령받습니다. 밖으로 나오라고 명령하면 소대로 돌아옵니다.') : TR('소대에서 이 분대만 골랐습니다. 탑승, 하차, 돌입, 층 선택, 길 내기만 따로 내릴 수 있습니다.')} <button data-pl="${u.g}">${TR('소대 고르기')}</button>${!a && this.book() ? ' ' + this.swap(1) : ''}</p>` : ''; },
  tap(e) {
    const t = e.target.closest('[data-one],[data-pl],[data-e],[data-free]'), G = Game; if (!t || G.phase === 'calc') return; const d = t.dataset; if (d.free) return this.free(+d.free); if (d.one) return this.one(+d.one); if (d.pl) { const w = G.mode === 'who' && this.then; G.select(this.whole(+d.pl), 1); if (w) this.who(w.k, w.g, w.hit); return; }
    if (!G.canOrder()) return; const g = this.groups().find(g => this.live(g)), l = g !== undefined && this.live(g); if (!l) return; if (d.e === 'edit') return this.start(l.P, l); G.sim.coyCancel(l.P); G.A.ui(480); G.refresh();
  },
  panel() {
    const q = this.q, el = $('#cmds'), p = q.x !== null && this.plan(q.x, q.y), n = q.P.length, bt = (k, v, t, on, no) => `<button data-${k}="${v}" class="${on ? 'on' : ''}" aria-pressed="${!!on}" ${no ? 'disabled' : ''}>${t}</button>`, ro = (a, b) => `<div class="ro"><b>${a}</b><p>${b}</p></div>`; el.hidden = false; $('#sup').hidden = true;
    const D = p && p.ps.length ? Math.round(p.ps.reduce((a, l) => a + Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]), 0) / p.ps.length) : 0;
    if (!setH(el, `<div class="coy"><h3>${TR('중대 공격')}</h3>${ro(TR('방향§공격'), p ? TR`${D}m 앞까지. 지도를 다시 누르면 바뀝니다` : TR('지도에서 공격이 닿을 곳을 누르세요'))}${ro(TR('소대 자리'), bt('form', 0, TR('모두 나란히'), !q.form) + (n > 2 ? bt('form', 1, n > 3 ? TR('둘 앞, 둘 뒤') : TR('둘 앞, 하나 뒤'), q.form) : '') + bt('swap', 1, TR('좌우 바꾸기'), q.swap))}${ro(TR('출발'), this.T.map(t => bt('t', t, TR`${t / 60}분 뒤`, q.d === t, this.late(t, p))).join(''))}<div class="ed"><button data-x="1">${TR('취소')}<kbd> Esc</kbd></button><button data-go="1" class="go" ${p ? '' : 'disabled'}>${TR('공격 명령')}<kbd> Enter</kbd></button></div></div>`)) return;
    el.querySelectorAll('button').forEach(b => b.onclick = () => { b.blur(); const d = b.dataset; if (d.x) return this.stop(); if (d.go) return this.go(); if (d.form) q.form = +d.form; if (d.swap) q.swap = q.swap ? 0 : 1; if (d.t) q.d = +d.t; this.fix(); UI.cmds(); });
  },
  hint() { const m = Game.mode, q = `<small>${TR('우클릭으로 취소')}</small>`; return (m === 'who' ? this.then.k === 'storm' ? TR('돌입할 분대를 고르세요.') : this.then.k === 'breach' ? TR('길을 낼 분대를 고르세요.') : TR('탑승할 분대를 고르세요.') : this.q.x === null ? TR('공격이 닿을 곳을 클릭') : TR('방향을 고치려면 다시 클릭')) + q; },
};
