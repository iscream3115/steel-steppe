'use strict';
// 엔진 쪽이다. 겉모습은 그래픽 팀이 그린다
// 거점의 모양: 분대 참호, 교통호, 무기 자리, 엄폐호. 규칙과 자료의 모양은 STRONGPOINTS.md, 사료는 콘텐츠 팀의 research/strongpoints.md
// 명령서에 등급(order.works)이 없으면 sim.works가 없고, 아무 일도 하지 않으며 난수도 쓰지 않는다. 참호의 효과는 양쪽에 같다
const WKS = { half: 15, step: 3, kink: 1.1, w: 1, dp: 1.5, // 분대 참호: 가운데에서 끝까지(m), 꺾이는 간격, 들쭉날쭉한 폭, 너비, 깊이
  pair: 7, slot: 2.6, // 2인호 사이, 참호 안에서 설 자리 사이(m)
  back: [50, 100], cap: 6, dr: 2.2, // 엄폐호: 참호에서 뒤로(m), 들어가는 사람, 덮개의 반지름(m)
  he: [0, 0, 1, 4.5], kill: .7, // 덮개가 견디는 직격탄의 폭약(kg, 등급마다), 무너졌을 때 안의 병사가 쓰러질 확률
  hit: 45, two: 20, calm: 20, // 포탄이 이 안에(m), 이 시간 안에 둘 떨어지면(초) 들어가고, 이만큼 잠잠하면(초) 나온다
  near: 110, dead: 40, // 아는 적이 이만큼 다가오면(m) 들어가지 않고, 들어갔어도 나온다. 감시병이 모두 쓰러졌으면 뒤의 값
  v: 2.2 }; // 참호 안에서 옮기는 빠르기(m/s)
Object.assign(Sim.prototype, {
  wksInit(o) { if (o.works >= 1) this.works = { lv: Math.min(3, Math.round(o.works)), rnd: o.round ? 1 : 0, T: [], N: [], D: [] }; },
  wksBad(x, y, e = 0) { const M = this.map; if (x < 6 || y < 6 || x > M.W - 6 || y > M.H - 6) return true; for (const [a, b] of e ? [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]] : [[0, 0]]) if (M.bldAt(x + a, y + b) || [T.BLDG, T.WATER, T.BRIDGE, T.PAVED, T.DITCH, T.RAIL, T.ICE, T.MARSH].includes(M.type(x + a, y + b))) return true; return false; },
  // 전투를 시작할 때 수비대가 선 자리에 진지를 놓는다. 병력은 늘지 않고 모양만 바뀐다
  wksLay() {
    const W = this.works, o = this.objs[0], s = this.def, F = [...this.from(s)].map(k => { const [a, e] = k.split(','); return [[Math.PI, 0], [-Math.PI / 2, Math.PI / 2]][a][e]; }), sq = u => u.cls === 'inf' && !this.D(u).heavy && !this.D(u).mort && !this.D(u).fo && !this.D(u).hq && !this.D(u).at && u.men.length > 5;
    for (const u of this.units) {
      if (u.s !== s || u.rk === 'open' || !this.alive(u) || u.st === ST.OFF || u.st === ST.RIDE || this.fixed(u) || u.cls === 'veh') continue;
      if (u.cls === 'gun' || this.D(u).heavy && !this.D(u).mort) { if (!this.wksBad(u.x, u.y)) W.N.push({ id: 'n' + W.N.length, k: u.cls === 'gun' ? 'at' : 'mg', s, x: +u.x.toFixed(2), y: +u.y.toFixed(2), h: +u.h.toFixed(3) }); continue; }
      if (!sq(u)) continue; if (W.lv < 2) { if (!u.post2) this.wksPairs(u); continue; }
      const [x, y] = u.post2 || [u.x, u.y], a = Math.atan2(y - o.y, x - o.x), front = dist2d(x, y, o.x, o.y) > 45 && F.some(f => Math.abs(angDiff(f, a)) < 1.75); if (!front && !W.rnd) { this.wksPairs(u); continue; } // 앞쪽만인 거점의 예비는 2인호
      const T = this.wksFire(x, y, front ? u.post2 ? a : u.h : a); if (!T) { if (!u.post2) this.wksPairs(u); continue; } this.wksDug(T, o);
      if (u.post2) this.wksPairs(u); else { const S = this.wksGeo().S.filter(q => q[2] === T.i), L = u.men, n = L.length, k = S.length; if (k < n / 2) continue; u.h = T.t.h; L.forEach((m, i) => { const q = S[Math.min(k - 1, Math.round(i * (k - 1) / Math.max(1, n - 1)))], e = k < n ? (i & 1 ? .7 : 0) : 0; this.wksPut(m, q[0] + Math.cos(u.h + Math.PI / 2) * e, q[1] + Math.sin(u.h + Math.PI / 2) * e, u.h); }); u.gs = 1; u.gh = u.h; }
    }
    this._wg = null;
  },
  wksPut(m, x, y, h) { m.x = m.gx = +x.toFixed(2); m.y = m.gy = +y.toFixed(2); m.h = h; m.cv = 1; m.tk = 0; },
  // 등급 1: 분대마다 너비 30m 안에 2인호. 구덩이 하나를 두 사람의 자리로 적는다
  wksPairs(u) {
    if (this.wksBad(u.x, u.y)) return; const n = u.men.length, k = Math.ceil(n / 2), sp = Math.min(WKS.pair, (WKS.half * 2 - 2) / Math.max(1, k - 1)), c = Math.cos(u.h), s = Math.sin(u.h);
    u.men.forEach((m, i) => { const j = i >> 1, r = (j - (k - 1) / 2) * sp + (i & 1 ? .6 : -.6), f = (hash2(u.id, j, 61) - .5) * 3.4 + (j & 1 ? -1.2 : 1.2), x = u.x + c * f - s * r, y = u.y + s * f + c * r; if (this.wksBad(x, y, .8)) return; this.wksPut(m, x, y, u.h); this.holes.push([m.gx, m.gy, this.map.ci(u.x, u.y), +u.h.toFixed(2)]); }); u.gs = 1; u.gh = u.h;
  },
  // 분대 참호: 앞을 보고 옆으로 30m, 꺾인 선. 건물이나 물을 만나면 거기서 끝난다
  wksFire(x, y, h) {
    const W = this.works, c = Math.cos(h), s = Math.sin(h), at = r => { const f = Math.abs(r) < .1 ? 0 : (Math.round(r / WKS.step) & 1 ? 1 : -1) * WKS.kink * (.6 + .4 * hash2(Math.round(x), Math.round(r + 50), 62)); return [x + c * f - s * r, y + s * f + c * r]; }, ok = p => !this.wksBad(p[0], p[1], 1) && !W.T.some(t => t.k === 'fire' && t.p.some(q => dist2d(...q, ...p) < 5)); if (!ok([x, y])) return null;
    const P = [[x, y]]; let l = 0; for (const g of [1, -1]) for (let r = WKS.step; r <= WKS.half; r += WKS.step) { const p = at(r * g); if (!ok(p)) break; g > 0 ? P.push(p) : P.unshift(p); if (g < 0) l++; } if (P.length < 4) return null;
    const t = { id: 't' + W.T.length, k: 'fire', s: this.def, p: P.map(q => q.map(v => +v.toFixed(2))), w: WKS.w, dp: WKS.dp, h: +h.toFixed(3) }; W.T.push(t); this._wg = null; return { t, i: W.T.length - 1, j: l };
  },
  // 엄폐호는 참호의 50~100m 뒤. 가까운 곳부터 찾고, 교통호를 곧게 낼 수 없으면 없다
  wksDug({ t, j }, o) {
    const W = this.works, [x, y] = t.p[j]; let b = null; for (let r = WKS.back[0]; r <= WKS.back[1] && !b; r += 8) for (const e of [0, .25, -.25, .5, -.5, .8, -.8]) {
      const a = t.h + Math.PI + e, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (this.wksBad(X, Y, 3) || [T.ROAD].includes(this.map.type(X, Y)) || W.D.some(d => dist2d(d.x, d.y, X, Y) < 11) || W.T.some(q => q.p.some(p => dist2d(...p, X, Y) < 6))) continue;
      const n = Math.max(2, Math.round(r / 9)), P = [[x, y]]; let bad = 0; for (let i = 1; i <= n; i++) { const k = i < n ? (i & 1 ? 1 : -1) * 1.8 : 0, q = i / n; P.push([lerp(x, X, q) - Math.sin(a) * k, lerp(y, Y, q) + Math.cos(a) * k]); const [ax, ay] = P[i - 1], [bx, by] = P[i]; for (let v = .25; v <= 1; v += .25) if (this.wksBad(lerp(ax, bx, v), lerp(ay, by, v))) bad = 1; } if (bad) continue; b = [X, Y, a, P]; break;
    }
    if (!b) return; const d = { id: 'd' + W.D.length, s: this.def, x: +b[0].toFixed(2), y: +b[1].toFixed(2), h: +(b[2] + Math.PI).toFixed(3), cap: WKS.cap, lv: W.lv, st: 0 }; W.D.push(d); // h: 입구가 보는 쪽(교통호가 닿는 쪽)
    W.T.push({ id: 't' + W.T.length, k: 'comm', s: this.def, p: b[3].map(q => q.map(v => +v.toFixed(2))), w: WKS.w, dp: WKS.dp, a: t.id, b: d.id }); this._wg = null;
  },
  // ---- 기하. L: 참호마다의 마디, near: 칸마다 가까운 참호, S: 설 자리 [x, y, 참호 번호]
  wksGeo() {
    if (this._wg) return this._wg; const M = this.map, G = { L: [], near: new Map(), S: [] };
    this.works.T.forEach((t, i) => {
      const S = []; let len = 0; for (let j = 0; j + 1 < t.p.length; j++) { const [ax, ay] = t.p[j], dx = t.p[j + 1][0] - ax, dy = t.p[j + 1][1] - ay, l = Math.hypot(dx, dy); S.push([ax, ay, dx / l, dy / l, l, len]); len += l; } const g = { t, i, S, len }; G.L.push(g);
      for (let q = 0; q <= len; q += 2) { const [x, y] = this.wksAt(g, q); for (const a of [-3, 0, 3]) for (const b of [-3, 0, 3]) { const k = M.ci(x + a, y + b), L = G.near.get(k); if (!L) G.near.set(k, [g]); else if (!L.includes(g)) L.push(g); } }
      if (t.k === 'fire') { const n = Math.max(1, Math.floor((len - 1) / WKS.slot)); for (let j = 0; j <= n; j++) { const [x, y] = this.wksAt(g, .5 + j * (len - 1) / n); G.S.push([+x.toFixed(2), +y.toFixed(2), i]); } }
    }); return this._wg = G;
  },
  wksAt(g, q) { let s = g.S[0]; for (const t of g.S) if (t[5] <= q) s = t; const e = q - s[5]; return [s[0] + s[2] * e, s[1] + s[3] * e]; },
  // 가장 가까운 참호의 자리 { g, q 선을 따라 잰 거리, d 벗어난 거리 }
  wksLoc(x, y, r = 3) { const L = this.wksGeo().near.get(this.map.ci(x, y)); if (!L) return null; let b = null, bd = r; for (const g of L) for (const [ax, ay, cx, cy, l, q0] of g.S) { const px = x - ax, py = y - ay, e = clamp(px * cx + py * cy, 0, l), d = Math.hypot(px - cx * e, py - cy * e); if (d < bd) { bd = d; b = { g, q: q0 + e, d }; } } return b; }
});
