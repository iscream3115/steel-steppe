'use strict';
// 엔진 쪽이다. 겉모습은 js/obst.js(그래픽 팀)가 그린다
// 방어 시설: 철조망과 지뢰밭. 칸의 지형이 아니라 띠(꺾은선과 깊이)로 다룬다. 규칙과 자료의 모양은 OBSTACLES.md
// 자료가 없으면(sim.obs가 없으면) 아무 일도 하지 않고 난수도 쓰지 않는다. 장애물의 효과는 양쪽에 같다
const OBS = { off: { wire: 35, ap: 45, at: 70, ditch: 90 }, deep: { ap: 20, at: 20 }, row: 3, // 진지에서 띠의 가운데까지(m), 지뢰밭의 깊이(m), 철조망 한 줄의 깊이(m)
  bare: 80, cell: 150, // 참호가 없는 칸에서 가운데부터의 거리, 옆 칸에서 진지 고리의 가장 큰 반지름(m)
  climb: [5.5, 10.5], // 한 줄을 넘는 시간(초)
  track: 1.5, foot: .2, // 지뢰를 밟는 폭(m): 전차의 두 궤도, 병사의 발과 걸리는 줄
  see: 250, find: 12, gun: 500, // 철조망이 보이는 거리, 천천히 다가간 공병이 지뢰밭을 알아보는 거리, 지키는 기관총이 길과 빈틈을 맡는 거리(m)
  cost: { row: 2.5, ap: 12, at: 60, wall: 200 } }; // 길 찾기에서 아는 장애물의 값. 풀밭 한 칸이 1이다
Object.assign(Sim.prototype, {
  obsInit(L) { this.obs = JSON.parse(JSON.stringify(L)).map((o, i) => ({ ...o, id: o.id ?? 'o' + i, n: o.n || 1, d: o.d || 0, w: o.w || (o.k === 'wire' ? (o.n || 1) * OBS.row : OBS.deep[o.k] || 8), left: o.left ?? 1, gap: o.gap || [], kn: o.kn || o.k === 'ditch' ? 1 : 0, ...(o.kn || o.k === 'ditch' ? { kt: 0 } : {}), hit: 0, pop: [] })); },
  // 막을 쪽(front)만 적힌 띠를 진지 앞에 놓는다. 전투를 시작할 때 부른다. 한 칸의 띠는 칸 둘레의 고리를 네 쪽으로 나눈 것이라 이웃한 쪽과 모퉁이에서 이어지고,
  // 종류가 다른 띠는 같은 고리를 키운 것이라 q가 같으면 한 줄로 늘어선다. q의 0은 서쪽(북·남을 막는 띠)이나 북쪽(서·동을 막는 띠) 끝이다
  obsLay() { const ring = {}; for (const o of this.obs) if (!o.p && o.front && OBS.off[o.k]) o.p = this.obsLine(o, ring); this._og = null; this.obsDig(); },
  // 띠 하나의 선. 배치하는 동안에는 이미 자리를 잡은 부대(put)만 보고 미리 어림한다. 아무것도 바꾸지 않는다
  obsLine(o, ring, put) {
    const M = this.map, mid = [M.W / 2, M.H / 2];
      const c = o.pos || mid, own = dist2d(...c, ...mid) < 60, g = own ? this.objs[0] : { x: c[0], y: c[1] }, dx = o.front[0] - c[0], dy = o.front[1] - c[1], ax = Math.abs(dx) >= Math.abs(dy), a = ax ? dx > 0 ? 0 : Math.PI : dy > 0 ? Math.PI / 2 : -Math.PI / 2;
      const { R, r } = ring[c + '/' + o.s] ||= this.obsRing(o.s, g, own, put), k = 1 + OBS.off[o.k] / r, P = []; for (let i = 0; i <= 12; i++) { const h = a + (i / 12 - .5) * Math.PI / 2, f = R(h) * k; P.push([clamp(g.x + Math.cos(h) * f, 6, M.W - 6), clamp(g.y + Math.sin(h) * f, 6, M.H - 6)].map(v => +v.toFixed(1))); }
      if (ax ? P[0][1] > P[12][1] : P[0][0] > P[12][0]) P.reverse(); return P.filter((q, i) => !i || dist2d(...q, ...P[i - 1]) > 1);
  },
  // 대전차호는 띠를 따라 지형의 칸을 판다. 느려지고 엄폐가 되는 것과 차량이 못 지나가는 것은 지형 '대전차호' 그대로다. 난 길의 칸은 비운다. 판 칸은 저장하지 않고 불러온 뒤 다시 판다
  obsDig() {
    const M = this.map, W = this._dg || (this._dg = new Map()); for (const [k, t] of W) M.t[k] = t; W.clear(); const L = this.obsGeo().L.filter(g => g.o.k === 'ditch'); if (!L.length) return;
    const no = [T.ROAD, T.PAVED, T.RAIL, T.WATER, T.BRIDGE, T.ICE, T.BLDG, T.MARSH], open = new Set(); for (const g of L) for (const e of g.o.gap) if (e.w >= 2.5) for (let v = -g.o.w / 2 - 4; v <= g.o.w / 2 + 4; v += 2) open.add(M.ci(...this.obsAt(g, e.q * g.len, v)));
    for (const g of L) {
      let p = null; for (let q = 0; q <= g.len; q++) { if (this.obsBare(g, q)) { p = null; continue; } const [x, y] = this.obsAt(g, q, 0), a = Math.floor(x / CELL), b = Math.floor(y / CELL), C = p && a !== p[0] && b !== p[1] ? [[a, p[1]], [a, b]] : [[a, b]]; p = [a, b];
        for (const [i, j] of C) { const k = j * M.nx + i; if (i < 0 || j < 0 || i >= M.nx || j >= M.ny || W.has(k) || open.has(k) || no.includes(M.t[k]) || M.b[k] >= 0) continue; W.set(k, M.t[k]); } }
    }
    for (const k of W.keys()) M.t[k] = T.DITCH; // 다 고른 뒤에 판다. 비워 둘 곳을 고르는 셈이 지형을 읽는다
  },
  // 그 편이 지키는 칸이면 참호를 둘러싼 고리, 빼앗긴 칸에 남은 장애물이면 칸의 가운데에서 정한 거리. R: 방향마다의 반지름, r: 가장 짧은 반지름
  obsRing(s, g, own, put) {
    const U = this.units.filter(u => u.s === s && (!put || u.put) && u.cls !== 'veh' && !u.post2 && this.alive(u) && u.st !== ST.OFF && u.st !== ST.RIDE && (own ? s === this.def && !this.fixed(u) : this.fixed(u) && dist2d(...this.groups[u.g].pos, g.x, g.y) < 60)).map(u => [u.x - g.x, u.y - g.y]);
    const raw = h => Math.min(own ? 1e9 : OBS.cell, Math.max(40, ...U.map(([x, y]) => x * Math.cos(h) + y * Math.sin(h)))), top = Math.max(...Array.from({ length: 48 }, (_, i) => raw(i * TAU / 48))), lo = U.length ? top * .7 : OBS.bare; return { R: h => U.length ? Math.max(lo, raw(h)) : lo, r: lo };
  },
  // ---- 띠의 기하. q: 선을 따라 잰 거리(m), v: 선에서 벗어난 거리(부호는 어느 쪽인가)
  obsGeo() {
    if (this._og) return this._og; const M = this.map, G = { L: [], near: new Map(), R: {} };
    this.obs.forEach((o, i) => {
      if (!o.p || o.p.length < 2 || !OBS.off[o.k]) return; const S = []; let len = 0; for (let j = 0; j + 1 < o.p.length; j++) { const [ax, ay] = o.p[j], dx = o.p[j + 1][0] - ax, dy = o.p[j + 1][1] - ay, l = Math.hypot(dx, dy); if (l < .01) continue; S.push([ax, ay, dx / l, dy / l, l, len]); len += l; }
      const g = { o, i, S, len }; G.L.push(g); const D = new Set(), r = Math.ceil((o.w / 2 + 30) / CELL);
      for (let q = 0; q <= len; q += 6) { const [x, y] = this.obsAt(g, q, 0), a = Math.floor(x / CELL), b = Math.floor(y / CELL); for (let j = Math.max(0, b - r); j <= Math.min(M.ny - 1, b + r); j++) for (let k = Math.max(0, a - r); k <= Math.min(M.nx - 1, a + r); k++) D.add(j * M.nx + k); }
      for (const k of D) G.near.has(k) ? G.near.get(k).push(g) : G.near.set(k, [g]);
    });
    return this._og = G;
  },
  // ---- 지키는 기관총이 맡는 곳: 자기 편 철조망과 대인 지뢰밭의 길과 빈틈. 전투가 시작될 때와 10초마다 정한다. 플레이어의 기관총도 같다
  // 적이 낸 길은 보았거나 터져서 아는 것(kn)만 맡는다. u.gp0: [x, y] 맡은 곳. 가만히 있는 기관총만 맡고, 사격구역(u.arc)이나 표적을 정해 주면 그것이 먼저다
  obsHoles(g, s) {
    const o = g.o, L = o.gap.filter(e => (e.s === s || e.kn) && e.w >= 1).map(e => [e.q * g.len, 3]); let a = -1; const lo = o.span ? o.span[0] * g.len : 0, hi = o.span ? o.span[1] * g.len : g.len;
    for (let q = lo; q <= hi; q += 2) { const b = q + 2 <= hi && this.obsBare(g, q); if (b && a < 0) a = q; else if (!b && a >= 0) { if (q - a < 40) L.push([(a + q) / 2, 2]); a = -1; } } return L.length ? L : [[(lo + hi) / 2, 1]];
  },
  obsWatch() {
    const s = this.def, U = this.units.filter(u => u.s === s && this.obsGun(u)); if (!U.length) return; for (const u of U) delete u.gp0; const P = []; for (const g of this.obsGeo().L) if (g.o.s === s && (g.o.k === 'wire' || g.o.k === 'ap')) for (const [q, w] of this.obsHoles(g, s)) P.push([...this.obsAt(g, q, 0), w, 0]);
    for (const u of U) { let b = null, bs = 0; for (const p of P) { const D = dist2d(u.x, u.y, p[0], p[1]); if (D > OBS.gun) continue; const v = p[2] / (1 + p[3]) / (1 + D / 300); if (v > bs && this.losP(u, p[0], p[1], .8) > .1) { bs = v; b = p; } } if (b) { b[3]++; u.gp0 = [+b[0].toFixed(1), +b[1].toFixed(1)]; } }
  },
  obsGun(u) { return u.cls === 'inf' && this.alive(u) && u.st <= ST.PIN && !u.orders.length && !this.fixed(u) && PLACE(this.D(u)) === 'mg'; },
  // 표적의 값에 곱한다: 장애물에 붙은 적, 그 가운데 맡은 곳의 적을 먼저 쏜다
  obsPrey(u, e) { const L = this.obsNear(e.x, e.y); if (!L || !L.some(g => g.o.s === u.s && g.o.k !== 'at' && g.o.k !== 'ditch')) return 1; return dist2d(e.x, e.y, ...u.gp0) < 40 ? 2 : 1.4; },
  obsNear(x, y) { return this.obsGeo().near.get(this.map.ci(x, y)); },
  obsAt(g, q, v) { let s = g.S[0]; for (const t of g.S) if (t[5] <= q) s = t; const e = q - s[5]; return [s[0] + s[2] * e - s[3] * v, s[1] + s[3] * e + s[2] * v]; },
  obsLoc(g, x, y) { let b = null, bd = 1e9; const n = g.S.length; for (let i = 0; i < n; i++) { const [ax, ay, cx, cy, l, q0] = g.S[i], px = x - ax, py = y - ay, t = px * cx + py * cy, e = clamp(t, 0, l), v = py * cx - px * cy, d = Math.hypot(px - cx * e, py - cy * e); if (d < bd) { bd = d; b = { q: q0 + e, v: Math.sign(v || 1) * d, out: !i && t < 0 || i === n - 1 && t > l }; } } return b; },
  // 이 자리(q)에 길이 났거나 처음부터 놓이지 않았는가. pad: 길의 가장자리를 봐주는 폭
  obsGap(g, q, pad = 0) { return g.o.gap.find(e => Math.abs(e.q * g.len - q) <= e.w / 2 + pad); },
  // span: 쪽의 일부만 막는 띠. 철조망은 3m 마디로 끊어진다. 물, 건물에는 없고 길 위의 철조망은 치워 둔다. 화면도 이것으로 그릴 마디를 고른다
  obsBare(g, q) { const o = g.o; if (o.span && (q < o.span[0] * g.len || q > o.span[1] * g.len)) return true; if (o.k === 'wire' && o.left < 1 && hash2(g.i, Math.floor(q / 3), 77) >= o.left) return true; const t = this.map.type(...this.obsAt(g, q, 0)); return t === T.WATER || t === T.BRIDGE || t === T.ICE || t === T.BLDG || t === T.MARSH || (o.k === 'wire' || o.k === 'ditch') && (t === T.ROAD || t === T.PAVED || t === T.RAIL); },
  // 그 편이 아는 장애물. 화면은 이것만 그린다
  obsFor(s) { return (this.obs || []).filter(o => o.s === s || o.kn).map(o => ({ ...o, gap: o.gap.filter(e => e.s === s || e.kn), ...(o.wk ? { wk: o.wk.filter(e => e.s === s) } : {}) })); },
  // ---- 길 찾기: 아는 것만 비싸게 셈하고, 아는 길은 비워 둔다. 모르는 지뢰밭은 셈하지 않는다(길이 휘면 드러난다)
  obsRisk(u, risk) {
    if (!this.obs) return risk; const kd = this.mvKind(u), G = this.obsGeo(), key = u.s + kd + (u.cls === 'gun' ? 'g' : ''), M = this.map; let R = G.R[key];
    if (R === undefined) {
      R = null; const roll = kd === 'whl' || u.cls === 'gun';
      for (const g of G.L) {
        const o = g.o, c = o.k === 'ditch' || o.s !== u.s && !o.kn ? 0 : o.k === 'wire' ? roll ? OBS.cost.wall : kd === 'inf' ? o.n * OBS.cost.row : .3 : o.k === 'ap' ? kd === 'inf' || u.cls === 'gun' ? OBS.cost.ap * Math.min(1, o.d * 2) * o.left : 0 : u.cls === 'veh' ? OBS.cost.at * o.left : 0; if (!c) continue; if (!R) R = new Float32Array(M.nx * M.ny);
        let a0 = -1, b0 = -1; const free = new Set(this.obsWays(g, u).map(e => M.ci(...this.obsAt(g, e.q * g.len, 0)))), set = (a, b) => { const k = b * M.nx + a; if (!free.has(k)) R[k] = Math.max(R[k], c); };
        for (let q = 0; q <= g.len; q++) { if (this.obsBare(g, q)) { a0 = -1; continue; } const [x, y] = this.obsAt(g, q, 0), a = clamp(Math.floor(x / CELL), 0, M.nx - 1), b = clamp(Math.floor(y / CELL), 0, M.ny - 1); if (a0 >= 0 && a !== a0 && b !== b0) set(a, b0); set(a, b); a0 = a; b0 = b; } // 비스듬히 새지 않게 모서리도 막는다
      }
      G.R[key] = R;
    }
    return R ? risk ? k => R[k] + risk(k) : k => R[k] : risk;
  },
  obsWays(g, u) { const w = u.cls === 'inf' ? 1 : 2.5; return g.o.gap.filter(e => (e.s === u.s || e.kn) && e.w >= w); }, // 이 부대가 알고 지날 수 있는 길
  obsMind(u, g) { const k = g.o.k; return (g.o.s === u.s || g.o.kn) && (u.cls === 'veh' ? k !== 'ap' && (k !== 'wire' || this.mvKind(u) === 'whl') : k !== 'at' && k !== 'ditch'); }, // 알고 피해야 할 장애물인가
  // 길 찾기는 8m 칸으로 하므로, 좁은 길을 지나는 곳에는 들머리와 날머리를 끼워 넣는다
  obsPath(u, x, y, P) {
    if (!this.obs || !P) return P; const G = this.obsGeo().L.filter(g => this.obsMind(u, g) && this.obsWays(g, u).length); if (!G.length) return P; const out = [], pad = u.cls === 'inf' ? 3 : 8;
    for (const p of P) {
      const D = dist2d(x, y, p[0], p[1]), n = Math.max(1, Math.ceil(D / 4)), pre = new Map(); for (let i = 0; i <= n; i++) { const X = lerp(x, p[0], i / n), Y = lerp(y, p[1], i / n); for (const g of G) { const l = this.obsLoc(g, X, Y), b = pre.get(g); if (b && !l.out && !b.out && l.v * b.v < 0 && Math.abs(l.v) < 9) { const e = this.obsWays(g, u).sort((a, c) => Math.abs(a.q * g.len - l.q) - Math.abs(c.q * g.len - l.q))[0], q = e.q * g.len; if (Math.abs(q - l.q) < 14) for (const v of [Math.sign(b.v), 0, Math.sign(l.v)]) out.push(this.obsAt(g, q, v * (g.o.w / 2 + pad))); } pre.set(g, l); } }
      if (p === P[P.length - 1] || !G.some(g => { const l = this.obsLoc(g, ...p); return !l.out && Math.abs(l.v) < g.o.w / 2 + pad && this.obsWays(g, u).some(e => Math.abs(e.q * g.len - l.q) < 14); })) out.push(p); [x, y] = p; // 띠 안의 칸은 들머리와 날머리가 대신한다
    }
    return out;
  },
  // 병사는 분대가 지나는 좁은 길로 한 사람씩 모여든다
  obsMan(u, m, tx, ty) {
    const L = this.obsNear(m.x, m.y); if (!L) return null;
    for (const g of L) { if (g.o.k === 'at' || !this.obsMind(u, g)) continue; const W = this.obsWays(g, u); if (!W.length) continue; const h = g.o.w / 2 + .6, a = this.obsLoc(g, m.x, m.y), b = this.obsLoc(g, tx, ty); if (a.out || b.out) continue; const s = Math.sign(a.v), dir = Math.sign(Math.abs(b.v) < h ? this.obsLoc(g, u.x, u.y).v : b.v); if (Math.abs(a.v) >= h && b.v * s >= h) continue; // 설 자리가 띠 안이면 분대가 있는 쪽을 따른다
      const e = W.reduce((p, c) => Math.abs(c.q * g.len - a.q) < Math.abs(p.q * g.len - a.q) ? c : p), q = e.q * g.len; if (Math.abs(q - a.q) > 16) continue; const on = Math.abs(q - a.q) < Math.max(.35, e.w / 2 - .3);
      if (Math.abs(a.v) < h) { if (on || Math.abs(q - a.q) < e.w / 2 + .6) return this.obsAt(g, q, dir * (h + .8)); continue; } return this.obsAt(g, q, on && dir !== s ? -s * (h + .8) : s * (h + .4)); }
    return null;
  },
  // ---- 효과. 움직이기 전의 자리와 견준다. 놓은 편도 똑같이 밟는다. 다만 어디인지 알아서 길 찾기가 피한다
  obsUnit(u, x0, y0) {
    if (u.x === x0 && u.y === y0) return; const L = this.obsNear(u.x, u.y); if (!L) return; const veh = u.cls === 'veh', roll = u.cls === 'gun' || this.mvKind(u) === 'whl';
    for (const g of L) {
      const o = g.o, k = o.k; if (k === 'ap' || k === 'ditch' || !veh && k === 'at') continue; const b = this.obsLoc(g, u.x, u.y), a = this.obsLoc(g, x0, y0); if (b.out || a.out && k === 'wire') continue;
      if (k === 'at') { if (Math.abs(b.v) > o.w / 2 || this.obsGap(g, b.q, .75) || this.obsBare(g, b.q) || !this.rng.chance(1 - Math.exp(-o.d * o.left * OBS.track * dist2d(x0, y0, u.x, u.y) / o.w))) continue; this.obsPop(g, u, u.x, u.y); this.mineTank(u); return; }
      const n = this.obsRow(o, a.v, b.v); if (!n || this.obsGap(g, b.q, veh ? .75 : .4) || this.obsBare(g, b.q)) continue;
      if (roll) { u.x = x0; u.y = y0; u.spd = 0; if (o.s !== u.s) this.obsKnow(o); if (this.t - (u.obT ?? -99) < 20) { u.orders = []; this.txt(u, TR('철조망에 막혔다'), 2); } else this.obsTurn(u); u.obT = this.t; return; }
      if (veh) { o.gap.push({ q: +(b.q / g.len).toFixed(4), w: 3, s: u.s, kn: 1, t: +this.t.toFixed(1), by: 'tank' }); this.ev('cut', { x: u.x, y: u.y, id: o.id }); this._og = null; return; } // 궤도가 눌러 놓은 길은 모두에게 보인다
      u.wz = +(this.t + n * (OBS.climb[0] + OBS.climb[1]) / 2).toFixed(1);
    }
  },
  obsRow(o, a, b) { let n = 0; for (let i = 0; i < o.n; i++) { const r = (i - (o.n - 1) / 2) * o.w / o.n; if (a < r !== b < r) n++; } return n; }, // 이 걸음에 넘은 줄 수
  obsMen(u, B) {
    const L = this.obsNear(u.x, u.y); if (!L) return;
    for (let i = 0; i < u.men.length; i++) {
      const m = u.men[i], x0 = B[i * 2], y0 = B[i * 2 + 1]; if (!m.ok || m.sg || m.bz || m.x === x0 && m.y === y0) continue;
      for (const g of L) {
        const o = g.o; if (o.k === 'at' || o.k === 'ditch') continue; const b = this.obsLoc(g, m.x, m.y); if (b.out || Math.abs(b.v) > o.w / 2 + 1 || this.obsGap(g, b.q, .4)) continue;
        if (o.k === 'wire') { const n = this.obsRow(o, this.obsLoc(g, x0, y0).v, b.v); if (n && !this.obsBare(g, b.q)) m.wz = +(this.t + n * this.rng.range(...OBS.climb)).toFixed(1); continue; }
        if (Math.abs(b.v) > o.w / 2 || !this.rng.chance(1 - Math.exp(-o.d * o.left * OBS.foot * dist2d(x0, y0, m.x, m.y) / o.w)) || this.obsBare(g, b.q)) continue;
        this.obsPop(g, u, m.x, m.y); this.blastAt(u, i, -1, m.x, m.y, 0); this.blast(m.x, m.y, .18, 50, -1); if (!this.alive(u)) return;
        this.addSupp(u, 25); u.mor -= 4; if (u.orders.length) { u.delay = Math.max(u.delay, 8); this.obsTurn(u); } return;
      }
    }
  },
  // 지뢰 하나가 터졌다. 그 편은 이제 여기가 지뢰밭인 줄 안다
  obsPop(g, u, x, y) { const o = g.o; o.hit++; o.left = +Math.max(0, o.left - 1 / Math.max(1, o.d * g.len)).toFixed(4); o.pop.push([+x.toFixed(1), +y.toFixed(1), +this.t.toFixed(1)]); this.ev('mine', { x, y, at: o.k === 'at' ? 1 : 0, u: u.id }); if (u.s !== o.s) this.obsKnow(o); },
  obsKnow(o) { if (o.kn) return; o.kn = 1; o.kt = +this.t.toFixed(1); this._og = null; if (o.k !== 'wire') this.ev('msg', { s: 1 - o.s, m: TR('지뢰밭이다!') }); },
  obsTurn(u) { const o = u.orders[0]; if (!o || o.k === 'storm' || !(o.i < o.path.length)) return; const p = this.map.path(u.x, u.y, o.x, o.y, this.mvKind(u), this.obsRisk(u)); if (p) { o.path = this.obsPath(u, u.x, u.y, p); o.i = 0; } }, // 새로 안 것을 피해 길을 다시 찾는다
  // 대전차 지뢰: 궤도가 끊기고 승무원은 대개 산다. 장갑차와 정찰차는 부서지기 쉽다
  mineTank(u) {
    const d = this.D(u), r = this.rng; this.blast(u.x, u.y, 5, 60, -1, u.id, 0, .3); u.spd = 0; u.orders = []; this.addSupp(u, 30); if (u.pax.length && !d.pax) this.scatter(u, 30);
    if (r.chance(d.kind === 'car' ? .85 : d.kind === 'ht' ? .4 : .02)) { this.ko(u, r.chance(.15), -1); return; }
    u.immob = 1; u.trk = this.t; this.txt(u, TR('지뢰! 궤도 파손'), 3); if (r.chance(.12) && u.crew > 1) { u.crew--; this.txt(u, TR('승무원 부상'), 2); }
  },
  // 알아보기: 철조망은 눈에 보이면, 지뢰밭은 천천히 다가간 공병이 안다
  obsLook() {
    const n = this.tick / 20 | 0; for (const g of this.obsGeo().L) {
      const o = g.o; if (o.kn) continue; const p = o.k === 'wire' ? this.obsAt(g, (n * .381966 % 1) * g.len, 0) : null;
      for (const u of this.units) { if (u.s === o.s || !this.alive(u) || u.st > ST.PIN) continue; if (p) { if ((u.id + n) % 4 || dist2d(u.x, u.y, p[0], p[1]) > OBS.see || this.losP(u, p[0], p[1], 1) < .3) continue; } else { if (!this.D(u).sat || u.cls !== 'inf' || u.spd > 1.6) continue; const l = this.obsLoc(g, u.x, u.y); if (l.out || Math.abs(l.v) > o.w / 2 + OBS.find) continue; } this.obsKnow(o); break; }
      if (o.kn) return; // 자료가 바뀌었다. 나머지는 다음에 본다
    }
  },
  obsResult() { return this.obs.map(o => ({ id: o.id, left: +o.left.toFixed(3), hit: o.hit, gap: o.gap.map(({ q, w, s, kn }) => ({ q, w, s, kn: kn ? 1 : 0 })), kn: o.kn })); }
});
