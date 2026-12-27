'use strict';
// 화면 안: 1942년 소련 소총소대를 통째로 명령하고, 중대 공격을 내린다. 게임에는 아직 넣지 않았다 (mockups/platoon.html 로 연다)
// 규칙은 시스템 팀이 정한다. Mock 은 그 함수들의 자리를 대신하는 임시 규칙이고, Plt 가 화면이다
const Mock = {
  RIFLE: /^s_(sq|guard|mil|nkvd)/, MIN: 60, GAP: 90,
  // 함께 움직여야 하는 부대들의 번호. 묶이지 않으면 null
  bound(sim, u) { const d = q => sim.units[q]; if (u.s !== SU || sim.cfg.y >= 43 || !(this.RIFLE.test(u.k) || u.k === 's_hq')) return null; const L = sim.groups[u.g].u.filter(i => this.RIFLE.test(d(i).k)); return L.length ? sim.groups[u.g].u.filter(i => L.includes(i) || d(i).k === 's_hq').filter(i => sim.active(d(i))) : null; },
  // 중대: 묶인 소대들의 번호 (sim.groups)
  coy(sim, s) { return sim.groups.map((g, i) => i).filter(i => sim.groups[i].s === s && sim.groups[i].u.some(q => { const b = sim.active(sim.units[q]) && this.bound(sim, sim.units[q]); return b && b.length; })).slice(0, 3); },
  // 미리보기: 고르는 동안 자리를 돌려준다. 아무것도 바꾸지 않는다
  plan(sim, P, q) {
    const pos = P.map(g => { const U = sim.groups[g].u.map(i => sim.units[i]).filter(u => sim.active(u) && this.bound(sim, u)); return [g, U.reduce((a, u) => a + u.x, 0) / U.length, U.reduce((a, u) => a + u.y, 0) / U.length, U.length]; });
    const cx = pos.reduce((a, p) => a + p[1], 0) / pos.length, cy = pos.reduce((a, p) => a + p[2], 0) / pos.length, D = dist2d(cx, cy, q.x, q.y), a = Math.atan2(q.y - cy, q.x - cx), f = [Math.cos(a), Math.sin(a)], r = [-f[1], f[0]], n = pos.length;
    const L = pos.map(p => [p, (p[1] - cx) * r[0] + (p[2] - cy) * r[1]]).sort((a, b) => a[1] - b[1]).map(p => p[0]); if (q.swap) L.reverse(); // 왼쪽 소대가 왼쪽 자리로
    const lane = L.map((p, i) => { const two = q.form === 1 && n > 2, back = two && i === 1, off = two ? (back ? 0 : i ? .5 : -.5) * this.GAP : (i - (n - 1) / 2) * this.GAP, dep = back ? -85 : 0, at = d => [clamp(cx + r[0] * off + f[0] * d, 8, sim.map.W - 8), clamp(cy + r[1] * off + f[1] * d, 8, sim.map.H - 8)]; return { g: p[0], n: p[3], from: [p[1], p[2]], a: at(dep), b: at(D + dep) }; });
    const line = q.form === 1 && n > 2 ? 2 : n; return { D, a, lane, w: line * this.GAP, c: [cx, cy], f, r };
  },
  give(sim, p, t) {
    for (const l of p.lane) { const U = sim.groups[l.g].u.map(i => sim.units[i]).filter(u => sim.active(u) && this.bound(sim, u)); U.forEach((u, i) => { const o = (i - (U.length - 1) / 2) * 22, x = p.r[0] * o, y = p.r[1] * o; sim.clear(u); sim.order(u, 'quick', l.a[0] + x, l.a[1] + y); const w = u.orders[u.orders.length - 1]; if (w) w.wait = t; sim.order(u, 'quick', l.b[0] + x, l.b[1] + y); }); }
  }
};

const Plt = {
  q: null, live: null, // q: 짜고 있는 중대 공격 { x, y, t, form, swap }, live: 내린 명령
  T: [60, 120, 180, 300],
  ids(id) { const s = Game.sim, u = s.units[id]; return u.s === Game.side && Mock.bound(s, u) || [id]; },
  // 고른 것이 묶인 소대로만 되어 있으면 그 소대들
  groups() { const s = Game.sim, S = Game.selU().filter(u => u.s === Game.side); return S.length && S.every(u => Mock.bound(s, u)) ? [...new Set(S.map(u => u.g))] : []; },
  no(g) { const s = Game.sim, k = s.groups.filter(q => q.s === s.groups[g].s && q.key === s.groups[g].key); return k.length > 1 ? k.indexOf(s.groups[g]) + 1 + '소대' : s.groups[g].n; },
  start() { const c = Mock.coy(Game.sim, Game.side); this.q = { P: c, x: null, t: 120, form: 0, swap: 0 }; Game.mode = 'coy'; const M = c.map(g => this.mid(g)), cam = Game.cam; Object.assign(cam, { x: M.reduce((a, m) => a + m[0], 0) / M.length + Math.cos(cam.yaw) * 35, y: M.reduce((a, m) => a + m[1], 0) / M.length + Math.sin(cam.yaw) * 35, go: { d: Math.max(330, cam.dist), p: Math.max(.8, cam.pitch) } }); Game.follow = 0; Game.sel = c.flatMap(g => this.ids(Game.sim.groups[g].u[0])); UI.all(); },
  stop() { this.q = null; Game.mode = null; UI.all(); },
  mid(g) { const G = Game, U = G.sim.groups[g].u.map(i => G.sim.units[i]).filter(u => Mock.bound(G.sim, u) && G.sim.active(u)).map(u => G.v[u.id]); return U.length && [U.reduce((a, s) => a + s.x, 0) / U.length, U.reduce((a, s) => a + s.y, 0) / U.length, U]; },
  mmss: t => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0'),
  // ---- 지도 위
  under(G, c, T) {
    for (const g of this.groups()) { const m = this.mid(g); if (!m) continue; const own = SC[G.side], P = m[2]; // 소대를 두르는 띠: 반마다 원을 그리고 이어 붙인 바깥선
      const pts = P.flatMap(s => Array.from({ length: 14 }, (_, i) => [s.x + Math.cos(i * TAU / 14) * 9, s.y + Math.sin(i * TAU / 14) * 9])).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = A => { const h = []; for (const p of A) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...half(pts), ...half(pts.slice().reverse())];
      const o = T.line([...H, H[0]]); c.closePath(); c.fillStyle = own + '1e'; c.fill(); Overlay.ink(c, own, 2.2); const lo = o.reduce((a, p) => !a || p[1] > a[1] ? p : a, null); if (lo && !this.q) Overlay.tag(c, `${this.no(g)} · ${P.length - 1}개 분대 ${P.reduce((a, s) => a + s.n, 0)}명`, lo[0], lo[1] + 13, '#fff7df', 12, own); }
    const q = this.q, m = q && q.x === null && Overlay.aim(G), p = q ? (q.x !== null ? Mock.plan(G.sim, q.P, q) : m && Mock.plan(G.sim, q.P, { ...q, x: m[0], y: m[1] })) : this.live && G.sim.t < this.live.t0 ? this.live.p : null; if (p && p.D > 20) this.arrows(G, c, T, p, q && q.x === null, q ? q.t : this.live.t0 - G.sim.t);
  },
  arrows(G, c, T, p, ghost, t) {
    const own = SC[G.side], { r, f } = p, at = (o, d) => [p.c[0] + r[0] * o + f[0] * d, p.c[1] + r[1] * o + f[1] * d], W = p.w / 2;
    T.line([at(-W, 0), at(W, 0), at(W, p.D), at(-W, p.D)]); c.closePath(); c.fillStyle = own + '16'; c.fill(); // 공격하는 너비
    for (const s of [-W, W]) { T.line([at(s, 0), at(s, p.D)]); Overlay.ink(c, own, 1.3, [3, 6]); } T.line([at(-W, 0), at(W, 0)]); Overlay.ink(c, INK, 2.4, [12, 5]); T.line([at(-W, p.D), at(W, p.D)]); Overlay.ink(c, own, 2.4);
    p.lane.forEach((l, i) => { T.line([l.from, l.a]); Overlay.ink(c, own, 1.3, [2, 5]); const n = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) || 1, e = [l.b[0] - (l.b[0] - l.a[0]) / n * 14, l.b[1] - (l.b[1] - l.a[1]) / n * 14], o = T.line([l.a, e]); Overlay.ink(c, own, ghost ? 3 : 5, ghost && [10, 7]); if (o.length > 3) Overlay.head(c, o[o.length - 1], o[o.length - 3], own, 5); const s = T.P(l.a[0], l.a[1]); if (s) Overlay.tag(c, this.no(l.g), s[0], s[1], '#fff7df', 12, own); });
    const h = T.P(...at(0, p.D)), b = T.P(...at(-W, 0)); if (b) Overlay.say(c, '출발선', b[0] - 26, b[1], INK, 12); if (h) Overlay.tag(c, `중대 공격 · ${Math.round(p.D)}m · ${this.mmss(t)} 뒤 출발`, h[0], h[1] - 24, INK, 13);
  },
  // ---- 판
  card() {
    const G = Game, s = G.sim, L = this.groups(); if (!L.length) return 0; const el = $('#card'), one = L.length === 1, row = i => { const u = s.units[i], v = G.v[i], n0 = UNITS[u.k].men.length; return `<tr><td>${UNITS[u.k].n}</td><td>${v.n}/${n0}</td><td class="${v.st ? 'bad' : ''}">${u.c2 || u.k === 's_hq' ? ST_N[v.st] : '지휘 두절'}</td><td><u><s style="width:${clamp(v.supp, 0, 100)}%"></s></u></td></tr>`; };
    const live = this.live && s.t < this.live.t0 && L.some(g => this.live.P.includes(g)), h = one ? `<h2>${s.groups[L[0]].n}<small>${this.no(L[0])}</small></h2>` : `<h2>소총중대<small>소대 ${L.length}개</small></h2>`;
    const body = one ? `<table class="pt"><tr><th></th><th>병력</th><th>상태</th><th>제압</th></tr>${this.ids(s.groups[L[0]].u[0]).map(row).join('')}</table>` : `<table class="pt"><tr><th></th><th>분대</th><th>병력</th><th>상태</th></tr>${L.map(g => { const I = this.ids(s.groups[g].u[0]), bad = I.filter(i => G.v[i].st).length; return `<tr><td>${this.no(g)}</td><td>${I.length - 1}</td><td>${I.reduce((a, i) => a + G.v[i].n, 0)}</td><td class="${bad ? 'bad' : ''}">${bad ? `${bad}개 반 흔들림` : '전투 가능'}</td></tr>`; }).join('')}</table>`;
    if (setH(el, h + (live ? `<p class="lv"><b>중대 공격 ${this.mmss(this.live.t0 - s.t)} 뒤 출발</b><button data-p="edit">고치기</button><button data-p="drop">거두기</button></p>` : '') + body + `<p class="why">분대장에게는 무전기도 지도도 없습니다. 소대장이 소리와 몸짓으로 모두를 이끌어, 명령은 소대 전체에 내려갑니다.</p>`)) { document.documentElement.style.setProperty('--ch', el.offsetHeight + 'px'); el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const l = this.live; this.live = null; if (b.dataset.p === 'edit') { this.q = { ...l.q }; G.mode = 'coy'; } else for (const g of l.P) for (const i of this.ids(s.groups[g].u[0])) s.clear(s.units[i]); G.refresh(); UI.all(); }); }
    return 1;
  },
  panel() {
    const q = this.q, el = $('#cmds'); el.hidden = false; $('#sup').hidden = true; const set = q.x !== null, bt = (k, v, t, on) => `<button data-${k}="${v}" class="${on ? 'on' : ''}">${t}</button>`;
    if (!setH(el, `<div class="coy"><h3>중대 공격</h3><div class="ro"><b>방향</b><p>${set ? `${Math.round(Mock.plan(Game.sim, q.P, q).D)}m 앞까지. 지도를 다시 누르면 바뀝니다` : '지도에서 공격이 닿을 곳을 누르세요'}</p></div><div class="ro"><b>소대 자리</b><p>${bt('form', 0, '모두 나란히', !q.form)}${q.P.length > 2 ? bt('form', 1, '둘 앞, 하나 뒤', q.form) : ''}${bt('swap', 1, '좌우 바꾸기', q.swap)}</p></div><div class="ro"><b>출발</b><p>${this.T.map(t => bt('t', t, t / 60 + '분 뒤', q.t === t)).join('')}</p></div><div class="ed"><button data-x="1">취소</button><button data-go="1" class="go" ${set ? '' : 'disabled'}>공격 명령</button></div></div>`)) return;
    el.querySelectorAll('button').forEach(b => b.onclick = () => { b.blur(); const d = b.dataset; if (d.x) return this.stop(); if (d.go) return this.go(); if (d.form) q.form = +d.form; if (d.swap) q.swap = q.swap ? 0 : 1; if (d.t) q.t = +d.t; UI.cmds(); });
  },
  go() { const q = this.q, s = Game.sim, p = Mock.plan(s, q.P, q); Mock.give(s, p, q.t); this.live = { q: { ...q }, P: q.P, p, t0: s.t + q.t }; this.q = null; Game.mode = null; Game.A.ui(540); Game.refresh(); UI.all(); },
};

// ---- 게임에 끼우기
{
  const w = (o, k, f) => { const old = o[k]; o[k] = function (...a) { return f.call(this, old.bind(this), ...a); }; }, G = Game;
  w(G, 'select', (old, ids) => { if (Plt.q) Plt.q = null, G.mode = null; old([...new Set(ids.flatMap(i => Plt.ids(i)))]); });
  w(G, 'click', (old, x, y, ev) => {
    if (G.mode === 'coy') { const g = G.R.pick(x, y); if (g) { Plt.q.x = g[0]; Plt.q.y = g[1]; G.A.ui(540); UI.cmds(); UI.hint(); } return; }
    const h = !G.mode && ev.shiftKey && G.unitAt(x, y); if (h && h.s === G.side && G.sel.includes(h.id)) { const b = Plt.ids(h.id); return G.select(G.sel.filter(i => !b.includes(i))); } old(x, y, ev);
  });
  w(G, 'rclick', (old, ...a) => { if (Plt.q) return Plt.stop(); old(...a); });
  w(G, 'cycle', (old, d) => { const U = G.sim.units.filter(u => u.s === G.side && G.sim.alive(u) && Plt.ids(u.id)[0] === u.id); if (!U.length) return; const i = U.findIndex(u => u.id === G.sel[0]), u = U[(i + d + U.length) % U.length]; G.select([u.id]); G.cam.x = u.x; G.cam.y = u.y; });
  w(UI, 'card', old => { if (G.phase !== 'demo' && Plt.card()) return; old(); });
  w(UI, 'cmds', old => { if (Plt.q && G.canOrder()) return Plt.panel(); old(); const el = $('#cmds'), had = el.querySelector('[data-coy]'); if (had) had.remove(); if (el.hidden || !Plt.groups().length) return; const b = document.createElement('button'); b.dataset.coy = 1; b.innerHTML = '<span>중대 공격</span><kbd>J</kbd>'; b.onclick = () => Plt.start(); el.querySelectorAll('.grp')[1].append(b); });
  // 소대를 고르면 늘 본부가 끼므로 포병 지원은 접어 두고, 누르면 편다
  w(UI, 'arty', old => { old(); const e = $('#sup'); e.classList.toggle('fold1', !!Plt.groups().length && !Plt.open && G.mode !== 'arty' && G.mode !== 'air'); });
  $('#sup').addEventListener('click', e => { if (Plt.groups().length && e.target.closest('h3')) { Plt.open = !Plt.open; UI.arty(); } });
  w(UI, 'hint', old => { if (G.mode === 'coy') return void setH($('#hint'), (Plt.q.x === null ? '공격이 닿을 곳을 클릭' : '방향을 고치려면 다시 클릭') + '<small>우클릭으로 취소</small>'); old(); });
  addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || !G.sim || !$('#modal').hidden) return; if (e.code === 'KeyJ' && G.canOrder() && Plt.groups().length) Plt.start(); else if (e.code === 'Escape' && Plt.q) { Plt.stop(); e.stopImmediatePropagation(); } else if (e.code === 'Enter' && Plt.q && Plt.q.x !== null) { Plt.go(); e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  // 기다리는 동안에는 분대마다의 길을 숨기고 소대 화살표만 보인다
  w(Overlay, 'draw', (old, g, dt) => { const l = Plt.live, on = l && g.phase !== 'demo' && g.sim.t < l.t0, H = on ? l.P.flatMap(i => Plt.ids(g.sim.groups[i].u[0])).map(i => g.sim.units[i]).map(u => [u, u.orders]) : []; for (const [u] of H) u.orders = []; try { old(g, dt); } finally { for (const [u, o] of H) u.orders = o; } });
  // 표식보다 먼저 그리려고 Air.overlay 에 이어 붙인다. 소대에 내린 명령의 이름표는 하나만 남긴다
  let seen = []; w(Air, 'overlay', (old, g, c, T) => { old(g, c, T); seen = []; if (g.phase !== 'demo' && g.phase !== 'play') Plt.under(g, c, T); });
  const names = new Set(Object.values(MOVE).map(m => m.n)); w(Overlay, 'tag', (old, c, t, x, y, ...r) => { if (names.has(t.split(' · ')[0]) && Plt.groups().length) { if (seen.some(q => q[0] === t && Math.hypot(q[1] - x, q[2] - y) < 170)) return 0; seen.push([t, x, y]); } return old(c, t, x, y, ...r); });
  const st = document.createElement('style'); st.textContent = `.sup.fold1 #art>:not(h3),.sup.fold1 #airp>:not(h3){display:none}.sup.fold1 h3{cursor:pointer;border:0}.sup.fold1 h3::after{content:' ▸ 펴기';font-weight:400;font-size:12px}.pt{width:100%;border-collapse:collapse;font-size:12.5px;margin:4px 0}.pt th{font-weight:400;text-align:left;font-size:11.5px;color:var(--dim,#5b5140)}.pt td,.pt th{padding:2px 6px 2px 0;border-bottom:1px solid var(--line)}.pt .bad{color:var(--red);font-weight:700}.pt u{display:block;width:44px;height:7px;border:1px solid var(--ink);text-decoration:none}.pt s{display:block;height:100%;background:var(--ink)}.why{font-size:12px;line-height:1.45;margin:5px 0 0;border-left:3px solid var(--ink);padding-left:7px}.lv{display:flex;gap:6px;align-items:center;color:var(--red);font-size:13px;margin:4px 0}.lv b{flex:1}.lv button,.coy .ro button{border:1px solid var(--ink);background:none;font-size:12.5px;padding:1px 7px;color:var(--ink)}
.coy{grid-column:1/-1}.coy h3{font-size:14px;border-bottom:1.5px solid var(--ink);padding-bottom:2px;margin:0 0 4px}.coy .ro{display:grid;grid-template-columns:74px 1fr;align-items:center;min-height:27px;font-size:13px}.coy .ro p{margin:0;display:flex;gap:6px;flex-wrap:wrap}.coy .ro .on{background:var(--ink);color:#f3ead0;font-weight:700}.coy .ed{display:flex;justify-content:flex-end;gap:10px;margin-top:6px}.coy .ed button{border:1px solid var(--ink);background:none;padding:3px 14px;font-size:13px;color:var(--ink)}.coy .ed .go{border:2px solid var(--red);color:var(--red);font-weight:700}.coy .ed .go:disabled{opacity:.4}`; document.head.append(st);
}
Game.autosave = () => {}; // 화면 안이 실제 저장을 덮어쓰지 않게
// 열자마자 1942년 여름의 소련군 공격으로 시작한다
{ const s = SCENARIOS.find(q => q.id === 's41y'); Game.begin({ ...s, id: 'mock', name: '소대 단위 명령 (화면 안)', date: '1942년 8월', y: 42.6, rs: 11, seed: 4207, f: [s.f[0], ['su_coy', 'su_inf41', 'su_inf41', 'su_inf41', 'su_mg', 'su_mort', 'su_t34a']] }, SU, 'wego'); }
