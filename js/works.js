'use strict';
// 엔진 쪽이다. 겉모습은 그래픽 팀이 그린다
// 거점의 모양: 분대 참호, 교통호, 무기 자리, 엄폐호. 규칙과 자료의 모양은 STRONGPOINTS.md, 사료는 콘텐츠 팀의 research/strongpoints.md
// 명령서에 등급(order.works)이 없으면 sim.works가 없고, 아무 일도 하지 않으며 난수도 쓰지 않는다. 참호의 효과는 양쪽에 같다
const WKS = { half: 15, step: 3, kink: 1.1, w: 1, dp: 1.5, // 분대 참호: 가운데에서 끝까지(m), 꺾이는 간격, 들쭉날쭉한 폭, 너비, 깊이
  pair: 7, slot: 2.6, // 2인호 사이, 참호 안에서 설 자리 사이(m)
  back: [50, 100], cap: 6, dr: 2.2, // 엄폐호: 참호에서 뒤로(m), 들어가는 사람, 덮개의 반지름(m)
  he: [0, 0, 1, 4.5], kill: .7, // 덮개가 견디는 직격탄의 폭약(kg, 등급마다), 무너졌을 때 안의 병사가 쓰러질 확률
  hq: [7, 15], door: 3.2, // 본부와 관측반의 엄폐호: 부대에서의 거리, 가운데에서 입구 앞까지(m)
  hit: 45, load: [1.5, 1.4, 3, 15], calm: 20, // 포탄이 이 안에 떨어지면(m) 폭약(kg)의 제곱근을 쌓는다. load: [이만큼 쌓이면 들어간다, 한 발의 몫, 쌓이는 한도, 줄어드는 시간(초)]. 이만큼 잠잠하면(초) 나온다
  near: 110, lead: 60, dead: 40, // 아는 적이 이만큼 다가오면(m) 들어가지 않고, 들어갔어도 나온다. 더 멀어도 쏠 수 있는 적이면 같다(wksShot). lead: 숨어 기다리는 분대는 쏘기로 한 거리보다 이만큼 먼저 나온다. dead: 감시병이 모두 쓰러졌으면
  v: 2.6 }; // 참호 안에서 옮기는 빠르기(m/s)
Object.assign(Sim.prototype, {
  wksInit(o) { if (o.works >= 1) this.works = { lv: Math.min(3, Math.round(o.works)), rnd: o.round ? 1 : 0, T: [], N: [], D: [], kn: {} }; },
  wksBad(x, y, e = 0) { const M = this.map; if (x < 6 || y < 6 || x > M.W - 6 || y > M.H - 6) return true; for (const [a, b] of e ? [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]] : [[0, 0]]) if (M.bldAt(x + a, y + b) || [T.BLDG, T.WATER, T.BRIDGE, T.PAVED, T.DITCH, T.RAIL, T.ICE, T.MARSH, T.RUBBLE].includes(M.type(x + a, y + b))) return true; return false; },
  // 전투를 시작할 때 수비대가 선 자리에 진지를 놓는다. 병력은 늘지 않고 모양만 바뀐다
  wksLay() {
    const W = this.works, o = this.objs[0], s = this.def, F = [...this.from(s)].map(k => { const [a, e] = k.split(','); return [[Math.PI, 0], [-Math.PI / 2, Math.PI / 2]][a][e]; }), sq = u => u.cls === 'inf' && !this.D(u).heavy && !this.D(u).mort && !this.D(u).fo && !this.D(u).hq && !this.D(u).at && u.men.length > 5;
    for (const u of this.units) {
      if (u.s !== s || u.rk === 'open' || !this.alive(u) || u.st === ST.OFF || u.st === ST.RIDE || this.fixed(u) || u.cls === 'veh') continue;
      if (u.cls === 'gun' || this.D(u).heavy && !this.D(u).mort) { if (!this.wksBad(u.x, u.y)) W.N.push({ id: 'n' + W.N.length, k: u.cls === 'gun' ? 'at' : 'mg', s, x: +u.x.toFixed(2), y: +u.y.toFixed(2), h: +u.h.toFixed(3) }); if (u.cls !== 'gun' && u.men[1]) { const [f, r] = this.crewSlot(u, 1), c = Math.cos(u.h), z = Math.sin(u.h); this.wksPut(u.men[1], u.x + c * f - z * r, u.y + z * f + c * r, u.h); } continue; }
      if (!sq(u)) continue; if (W.lv < 2) { if (!u.post2) this.wksPairs(u); continue; }
      const [x, y] = u.post2 || [u.x, u.y], a = Math.atan2(y - o.y, x - o.x), front = dist2d(x, y, o.x, o.y) > 45 && F.some(f => Math.abs(angDiff(f, a)) < 1.75); if (!front && !W.rnd) { this.wksPairs(u); continue; } // 앞쪽만인 거점의 예비는 2인호
      const T = this.wksFire(x, y, front ? u.post2 ? a : u.h : a); if (!T) { if (!u.post2) this.wksPairs(u); continue; } this.wksDug(T, o);
      if (u.post2) this.wksPairs(u); else { const S = this.wksGeo().S.filter(q => q[2] === T.i), L = u.men, n = L.length, k = S.length; if (k < n / 2) continue; u.h = T.t.h; L.forEach((m, i) => { const q = S[Math.min(k - 1, Math.round(i * (k - 1) / Math.max(1, n - 1)))], e = k < n ? (i & 1 ? .7 : 0) : 0; this.wksPut(m, q[0] + Math.cos(u.h + Math.PI / 2) * e, q[1] + Math.sin(u.h + Math.PI / 2) * e, u.h); }); u.gs = 1; u.gh = u.h; }
    }
    if (W.lv > 1) for (const u of this.units) if (u.s === s && this.wksHQ(u) && u.rk !== 'open' && this.alive(u) && u.st !== ST.OFF && u.st !== ST.RIDE && !this.fixed(u) && !this.map.bldAt(u.x, u.y)) this.wksOwn(u);
    this._wg = null;
  },
  wksHQ(u) { const d = this.D(u); return u.cls === 'inf' && !!(d.hq || d.fo); },
  // 본부와 관측반의 엄폐호: 자리 바로 뒤에 있고 교통호가 없다. 입구는 부대를 본다
  wksOwn(u) {
    const W = this.works, men = this.units.filter(e => e.s === u.s && e.cls !== 'veh' && this.alive(e) && dist2d(e.x, e.y, u.x, u.y) < 60).flatMap(e => [[e.x, e.y], ...e.men.map(m => [m.gx ?? m.x, m.gy ?? m.y])]);
    for (let r = WKS.hq[0]; r <= WKS.hq[1]; r += 2) for (const e of [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.7, -1.7]) {
      const a = u.h + Math.PI + e, X = u.x + Math.cos(a) * r, Y = u.y + Math.sin(a) * r; if (this.wksBad(X, Y, 3) || this.map.type(X, Y) === T.ROAD || W.D.some(d => dist2d(d.x, d.y, X, Y) < 11) || this.wksLoc2All(X, Y) < 6 || men.some(p => dist2d(...p, X, Y) < 5)) continue;
      W.D.push({ id: 'd' + W.D.length, s: u.s, x: +X.toFixed(2), y: +Y.toFixed(2), h: +(a + Math.PI).toFixed(3), cap: WKS.cap, lv: W.lv, st: 0 }); return;
    }
  },
  wksLoc2All(x, y) { let b = 1e9; for (const g of this.wksGeo().L) { const [X, Y] = this.wksAt(g, this.wksLoc2(g, x, y)); b = Math.min(b, dist2d(x, y, X, Y)); } return b; },
  wksLone(i) { const d = this.works.D[i]; return !!d && !this.works.T.some(t => t.b === d.id); }, // 교통호가 없는 엄폐호인가
  // 병사가 엄폐호를 드나드는 길. 교통호가 있으면 그 안으로, 없으면 입구 앞을 지나 곧게
  wksIO(i, x, y, X, Y, out) { if (!this.wksLone(i)) return this.wksWay(x, y, X, Y); const d = this.works.D[i], p = [d.x + Math.cos(d.h) * WKS.door, d.y + Math.sin(d.h) * WKS.door]; return out && dist2d(x, y, d.x, d.y) > WKS.door ? [[X, Y]] : [p, [X, Y]]; },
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
  wksLoc(x, y, r = 3) { const L = this.wksGeo().near.get(this.map.ci(x, y)); if (!L) return null; let b = null, bd = r; for (const g of L) for (const [ax, ay, cx, cy, l, q0] of g.S) { const px = x - ax, py = y - ay, e = clamp(px * cx + py * cy, 0, l), d = Math.hypot(px - cx * e, py - cy * e); if (d < bd) { bd = d; b = { g, q: q0 + e, d }; } } return b; },
  // ---- 엄폐. 참호 바닥의 병사(m.tn)는 멈춰 있든 옮기든 구덩이의 병사와 같다. 자세도 구덩이의 것으로 본다
  eff(m) { const p = m.p; if (m.tn > 1 && m.ok) return m.tn > 2 ? POSE.HOLED : POSE.HOLE; return !m.tn || p === POSE.HOLE || p === POSE.HOLED || !m.ok ? p : p === POSE.PRONE || p === POSE.CRAWL ? POSE.HOLED : POSE.HOLE; },
  covU(u) { const c = this.map.cover(u.x, u.y); return u.tn ? Math.max(c, .62) : c; }, // .62는 구덩이가 있는 칸의 엄폐(map.cover)
  wksNest(x, y) { return this.works.N.find(n => n.k === 'mg' && dist2d(n.x, n.y, x, y) < 1); }, // 이 자리의 기관총 자리
  wksMen(u) {
    const N = u.cls === 'inf' && this.D(u).heavy && !this.D(u).mort && this.wksNest(u.x, u.y), low = N && (u.st === ST.PIN || u.dk || u.supp > 45); // 기관총 자리의 조원은 엎드린 자세로 적히지만 구덩이의 병사로 셈한다. m.tn 2: 가슴 위가 나온다, 3: 눌려서 몸을 숨겼다(쏘는 동안은 아니다)
    u.tn = u.cls === 'inf' && this.wksLoc(u.x, u.y, .9) ? 1 : 0;
    for (const m of u.men) { if (!m.ok || m.sg) { if (m.tn) m.tn = 0; continue; } if (N && dist2d(m.x, m.y, N.x, N.y) < .95) { m.tn = low && this.t - (m.ft ?? -99) > 3 ? 3 : 2; continue; } if (m.tn !== undefined && m.v < .05 && (this.tick + u.id) % 10) continue; m.tn = !(m.z > .1) && this.wksLoc(m.x, m.y, .9) ? 1 : 0; }
  },
  // ---- 참호를 따라가는 길. 한 분대의 참호와 교통호는 한 갈래로 이어진다. 두 끝이 같은 갈래에 있을 때만 찾는다
  wksWay(x0, y0, x1, y1, r = 3) {
    const a = this.wksLoc(x0, y0, r), b = this.wksLoc(x1, y1, r); if (!a || !b) return null; const G = this.wksGeo().L, root = g => g.t.a || g.t.id; if (root(a.g) !== root(b.g)) return null;
    const run = (g, p, q) => { const P = [this.wksAt(g, p)]; for (const s of p < q ? g.S : g.S.slice().reverse()) if (s[5] > Math.min(p, q) + .05 && s[5] < Math.max(p, q) - .05) P.push([s[0], s[1]]); P.push(this.wksAt(g, q)); return P; }; if (a.g === b.g) return run(a.g, a.q, b.q);
    const c = a.g.t.k === 'comm' ? a : b, f = c === a ? b : a, j = this.wksLoc2(f.g, ...c.g.t.p[0]), P = [...run(f.g, f.q, j), ...run(c.g, 0, c.q)]; return c === a ? P.reverse() : P;
  },
  wksLoc2(g, x, y) { let b = 0, bd = 1e9; for (const [ax, ay, cx, cy, l, q0] of g.S) { const e = clamp((x - ax) * cx + (y - ay) * cy, 0, l), d = Math.hypot(x - ax - cx * e, y - ay - cy * e); if (d < bd) { bd = d; b = q0 + e; } } return b; },
  // 부대의 길: 참호에서 같은 갈래의 참호로 가는 보병은 그 안으로 간다
  wksPath(u, x, y, X, Y, P) { if (!this.works || u.cls !== 'inf' || !P) return P; const W = this.wksWay(x, y, X, Y); if (!W) return P; let l = 0; for (let i = 1; i < W.length; i++) l += dist2d(...W[i - 1], ...W[i]); return l > 2.5 * dist2d(x, y, X, Y) + 10 ? P : [...W.slice(1).map(q => q.map(v => +v.toFixed(2))), [X, Y]]; },

  // ---- 포격 때의 대피. 가까이에 포탄이 잇달아 떨어지면 분대의 일부가 엄폐호로 들어가고, 셋에 하나(적어도 둘)는 참호에 남아 지켜본다
  // m.du: 1 들어가는 중, 2 안에 있음, 3 나오는 중. m.dw: 남은 길. u.sh: 쓰는 엄폐호의 번호. 분대의 자리는 참호 그대로다
  // u.b1: 가까이에 마지막 포탄이 떨어진 때, u.bl: 쌓인 포격, u.bh: 엄폐호에 들어갈 만한 포격이 마지막으로 떨어진 때
  wksHit(u, he) { const [on, one, cap, dec] = WKS.load, t = this.t; u.bl = +Math.min(cap, (u.bl || 0) * Math.exp(-(t - (u.b1 ?? -99)) / dec) + Math.min(one, Math.sqrt(he))).toFixed(3); u.b1 = t; if (u.bl >= on) u.bh = t; },
  // 참호에 남아 싸울 까닭: 가까이 온 적, 또는 제 무기가 닿고 보이는 적. 숨어서 기다리는 분대는 쏘기로 한 거리까지만 따진다
  wksShot(u) {
    if (this.wksFoe(u)) return true; const d = this.D(u), R = u.hide ? u.hide === 2 ? (u.hd || 140) + WKS.lead : 0 : this.range(u) * .8, K = this.known[u.s], L = []; if (R <= WKS.near || !u.men.some(m => m.ok && !m.du)) return false;
    for (const i in K) { const e = this.units[i], k = K[i]; if (k.lv < 2 || k.snd || !this.alive(e) || e.st >= ST.PANIC || this.t - k.seen > 20 || e.cls === 'veh' && !d.at) continue; const D = dist2d(k.x, k.y, u.x, u.y); if (D < R && this.inArc(u, k.x, k.y)) L.push([D, k]); }
    return L.sort((a, b) => a[0] - b[0]).slice(0, 6).some(([, k]) => this.losP(u, k.x, k.y, 1) > .05);
  },
  wksHide(u) {
    const t = this.t, W = this.works; if (u.b1 === undefined && u.sh === undefined) { u.dk = 0; return; } const bh = u.bh ?? -99, hot = t - bh < 8, foe = (t - u.b1 < 12 || u.sh !== undefined) && this.wksShot(u); u.dk = (t - bh < 12 || t - u.b1 < 4) && !foe ? 1 : 0; // dk: 포탄이 떨어지는 동안 구덩이와 참호의 병사는 고개를 숙인다. 쏠 적이 있으면 숙이지 않는다
    if (u.sh === undefined && this.wksHQ(u)) { // 본부와 관측반: 한 사람만 남아 지켜본다
      if (t - bh > 3 || u.st > ST.PANIC || u.orders.length || u.spd > .1 || u.bd || u.as || foe) return; const i = W.D.findIndex((d, j) => !d.st && dist2d(d.x, d.y, u.x, u.y) < WKS.hq[1] + 1 && this.wksLone(j) && !this.units.some(e => e.sh === j)), d = W.D[i]; if (!d) return;
      const L = u.men.filter(m => m.ok && !(m.wu > t) && !m.tr && !(m.z > .1)).sort((a, b) => dist2d(a.x, a.y, d.x, d.y) - dist2d(b.x, b.y, d.x, d.y)); let k = 0; for (const m of L.slice(0, Math.min(d.cap, L.length - 1))) { m.du = 1; m.dw = this.wksIO(i, m.x, m.y, d.x, d.y).map(q => q.map(v => +v.toFixed(2))); m.dt = +(t + k++ * .5).toFixed(2); } if (k) u.sh = i; return;
    }
    if (u.sh === undefined) {
      if (!u.tn || t - bh > 3 || u.st > ST.PANIC || u.orders.length || u.spd > .1 || u.bd || u.as || this.D(u).heavy || this.D(u).mort || foe) return;
      const f = this.wksLoc(u.x, u.y, 3), c = f && W.T.find(q => q.k === 'comm' && q.a === (f.g.t.a || f.g.t.id)), i = c ? W.D.findIndex(d => d.id === c.b) : -1, d = W.D[i]; if (!d || d.st) return;
      let used = 0; for (const e of this.units) if (e.sh === i) { if (e.s !== u.s) return; for (const m of e.men) if (m.ok && m.du) used++; }
      const L = u.men.filter(m => m.ok && !(m.wu > t) && !m.tr), lmg = m => m.w === 'mg34' || m.w === 'mg42' || m.w === 'dp28' ? 1 : 0, n = Math.min(d.cap - used, L.length - Math.max(2, Math.ceil(L.length / 3))); if (n < 1) return;
      let k = 0; for (const m of L.sort((a, b) => lmg(a) - lmg(b) || dist2d(a.x, a.y, ...c.p[0]) - dist2d(b.x, b.y, ...c.p[0])).slice(0, n)) { const P = this.wksWay(m.x, m.y, d.x, d.y); if (!P) continue; m.du = 1; m.dw = P.map(q => q.map(v => +v.toFixed(2))); m.dt = +(t + k++ * .5).toFixed(2); } if (k) u.sh = i; return;
    }
    const d = W.D[u.sh], go = !d || d.st || u.orders.length || u.st > ST.PANIC || t - bh > WKS.calm || foe; let n = 0, k = 0; if (go && !foe) u.bl = 0; // 나올 때는 처음부터 다시 쌓는다: 뒤이은 한두 발에 되돌아가지 않는다
    for (const m of u.men) {
      if (!m.du) continue; if (!m.ok) { if (m.du !== 2) delete m.du; delete m.dw; continue; } n++; if (!go && m.du === 3 && hot && d && m.dw && m.dw.length) { const P = this.wksIO(u.sh, m.x, m.y, d.x, d.y); if (P && dist2d(m.x, m.y, d.x, d.y) < dist2d(m.x, m.y, m.gx, m.gy)) { m.du = 1; m.dt = t; m.dw = P.map(q => q.map(v => +v.toFixed(2))); } } if (!go || m.du === 3) continue; // 나오다가 다시 떨어지면 가까운 쪽으로
      const P = this.wksIO(u.sh, m.x, m.y, m.gx, m.gy, 1); m.du = 3; m.dt = +(t + k++ * .5).toFixed(2); m.dw = (P || []).map(q => q.map(v => +v.toFixed(2))); if (!m.dw.length) { delete m.du; delete m.dw; }
    } if (!n) delete u.sh;
  },
  // 들어가면 안 되는 적: 자기 편이 지금 알고 있는 적. 감시병이 모두 쓰러졌으면 코앞에 와서야 안다
  wksFoe(u, R = WKS.near) { const K = this.known[u.s], r = u.men.some(m => m.ok && !m.du) ? R : WKS.dead; for (const i in K) { const e = this.units[i], k = K[i]; if (this.alive(e) && e.st < ST.PANIC && this.t - k.seen < 20 && (k.r || 0) < 30 && dist2d(k.x, k.y, u.x, u.y) < r) return true; } return false; },
  wksOut(u) { let n = 0, k = 0; for (const m of u.men) if (m.ok) { n++; if (m.du === 2) k++; } return n ? 1 - .8 * k / n : 1; }, // 엄폐호 안의 병사는 사격과 포격에 거의 눌리지 않는다
  // 드나드는 병사의 걸음. true면 이 병사의 움직임은 끝났다
  wksWalk(u, m) {
    if (m.du === 2) { m.v = 0; m.p = POSE.HOLED; return true; } const t = this.t; m.wi = -1; if (m.wu > t || t < m.dt) { m.v = 0; m.p = POSE.HOLED; return true; }
    const q = m.dw && m.dw[0]; if (!q) { m.v = 0; if (m.du === 1) { const d = this.works.D[u.sh]; m.du = 2; m.p = POSE.HOLED; if (d) { m.x = d.x; m.y = d.y; } } else delete m.du; delete m.dw; delete m.dt; return m.du === 2; }
    const D = Math.hypot(q[0] - m.x, q[1] - m.y), v = WKS.v * (m.wl === 'leg' ? .75 : 1), s = Math.min(D, v * DT); if (D > .01) { m.a = Math.atan2(q[1] - m.y, q[0] - m.x); m.x += (q[0] - m.x) / D * s; m.y += (q[1] - m.y) / D * s; m.h += clamp(angDiff(m.h, m.a), -5 * DT, 5 * DT); } if (D - s < .15) m.dw.shift(); m.v = v; m.mvT = t; m.p = POSE.WALK; m.pt = 0; return true;
  },
  // 엄폐호에 떨어진 포탄. 덮개가 견디면 안은 무사하고, 못 견디면 무너진다. 큰 폭탄은 바로 옆에 떨어져도 무너뜨린다
  wksBoom(x, y, he, src) {
    for (const d of this.works.D) { if (d.st || he <= WKS.he[d.lv] || dist2d(d.x, d.y, x, y) > Math.max(WKS.dr, he > 10 ? 1.5 * Math.cbrt(he) : 0)) continue; d.st = 1; d.t = +this.t.toFixed(1); const i = this.works.D.indexOf(d); this.ev('dug', { x: d.x, y: d.y, id: d.id });
      for (const u of this.units) if (u.sh === i) { this.txt(u, TR('엄폐호 붕괴'), 3); for (let j = 0; j < u.men.length; j++) if (u.men[j].ok && u.men[j].du === 2 && this.rng.chance(WKS.kill)) this.casualty(u, j, src >= 0 && this.units[src].s !== u.s ? src : -1); this.addSupp(u, 40); } }
  }
});
