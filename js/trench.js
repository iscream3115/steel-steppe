'use strict';
// 거점의 겉모습: 땅이 실제로 파인 참호와 흙 둔덕, 교통호, 기관총과 대전차포 자리, 엄폐호. 치수는 research/strongpoints.md
// 참호가 지나는 4m 격자만 지면(js/gl.js 의 ter)에서 빼고, 25cm 간격의 조각으로 갈아 끼운다. 조각은 지면과 같은 셰이더로 그리고 정점마다 [흙이 드러난 정도, 벽, 그늘]을 더 준다
// 엔진의 높이(map.hAt)는 바꾸지 않는다. 화면의 높이만 R.dig 로 내린다. 차량과 넓은 것은 파이지 않은 높이(R.hg)를 쓴다
// 자료는 엔진의 sim.works(STRONGPOINTS.md). list() 가 보이는 것만 골라 [{ id, k, p, f }](참호, f 앞쪽이 +1 오른쪽 -1 왼쪽)와 [{ id, k, x, y, h }](mg, at, bunk) 로 바꾼다
const TR_K = { // 바닥의 반폭, 깊이(엔진의 dp), 벽이 벌어지는 폭, 앞과 뒤 둔덕의 높이(m). step: 앞쪽 발판의 깊이, sv: 발판이 시작하는 자리(병사는 가운데 선에 선다), o: 바닥을 뒤로 넓힌 폭. 병사의 HOLE 자세는 발이 90cm 아래다
// 기관총 자리: 사수와 부사수가 서서 쏜다(js/world.js 의 nest). 총은 앞턱의 땅에 놓여 총열이 52cm 위라, 사료의 1.5m 바닥에 서면 어깨가 닿지 않는다. 그래서 발 딛는 턱의 깊이로 판다. 앞 둔덕이 없는 것은 삼각대의 자리다
  fire: { a: .56, o: .06, d: 1.5, t: .16, f: .3, b: .2, step: .9, sv: -.16 }, comm: { a: .4, d: 1.5, t: .16, f: .2, b: .2 },
  mg: { r: .75, d: .92, t: .16, f: 0, b: .3 }, at: { r: 2, d: .45, t: .25, f: .14, b: .42 }, cave: { r: 1.1, d: .5, t: 1, f: 0, b: 0 } };
const ATD = { d: 2.3, end: 3, piece: 24, top: 1.9 }; // 자료로 놓는 대전차호: 깊이(지형의 대전차호와 같다. js/map.js 의 lineH), 끝이 얕아지는 길이, 한 조각의 길이, 파낸 흙이 덮는 너비(m)
const DUG = { L: 2.3, W: 2, H: [0, 0, .8, 1.05] }; // 엄폐호: 입구에서 가운데까지, 옆으로의 반폭, 등급마다 덮개의 높이(m)
class Trench {
  constructor(W, map) { this.W = W; this.R = W.R; this.map = map; this.nx = Math.ceil(map.W / 4); this.ny = Math.ceil(map.H / 4); this.at = new Map(); this.cell = new Map(); this.tile = new Map(); this.key = ''; this.B = []; this.R.dig = null; this.R.dugs = []; this.seen = new Map(); this.dsp = new WeakMap(); this.L = []; const w = W.season === 'winter'; if (Trench.key !== w || Trench.R !== this.R) { Trench.key = w; Trench.R = this.R; const P = buildDug(w); Trench.pm = {}; for (const k in P) Trench.pm[k] = this.R.mesh(P[k]); } }
  // 자료 하나를 모양들로 나눈다. o(x, y): 윗모서리까지의 거리(안쪽이 음수), 옆값 u: 앞쪽으로 벗어난 거리
  shapes(q) {
    if (q.k === 'ditch') return [{ dt: 1, hill: 1e-9, x: q.x, y: q.y, c: q.c, s: q.s, l: q.l, q0: q.q0, H: q.H, sp: q.sp, G: q.G, m: q.H + ATD.top + .3 }]; // hill: 참호의 벽과 발판을 찾는 셈에서는 뺀다
    const K = TR_K[q.k], S = [];
    if (q.p) for (let i = 0; i + 1 < q.p.length; i++) { const [x, y] = q.p[i], dx = q.p[i + 1][0] - x, dy = q.p[i + 1][1] - y, l = Math.hypot(dx, dy); if (l > .05) S.push({ K, x, y, c: dx / l, s: dy / l, l, f: q.f || 1, m: K.a + K.t + 2 }); }
    else if (q.k === 'bunk') { const c = Math.cos(q.h), s = Math.sin(q.h); S.push({ K: TR_K.comm, x: q.x + c * DUG.L, y: q.y + s * DUG.L, c, s, l: q.lone ? .4 : 1.7, f: 1, m: 2.6 }, { hill: DUG.H[q.lv] * (q.dead ? .6 : 1), x: q.x, y: q.y, c, s, m: 6 }); if (q.lone) S.push({ K: TR_K.comm, ramp: 1, fan: 1, x: q.x + c * (DUG.L + .8), y: q.y + s * (DUG.L + .8), c, s, l: 2, m: 3.6 }); /* 교통호가 없으면 맨땅에서 내려간다. 비스듬히 오는 병사가 벽에 걸리지 않게 밖으로 벌어진다 */ if (q.dead) S.push({ K: TR_K.cave, x: q.x - c * .3, y: q.y - s * .3, c, s, r: TR_K.cave.r, m: 4 }); }
    else { S.push({ K, x: q.x, y: q.y, c: Math.cos(q.h), s: Math.sin(q.h), r: q.r || K.r, m: (q.r || K.r) + K.t + 2 }); if (q.k === 'at') S.push({ K, ramp: 3.2, x: q.x - Math.cos(q.h) * 1.2, y: q.y - Math.sin(q.h) * 1.2, c: -Math.cos(q.h), s: -Math.sin(q.h), l: 4, m: 3 }); }
    return S;
  }
  static dist(S, x, y, out) {
    const px = x - S.x, py = y - S.y, u = px * S.c + py * S.s, v = py * S.c - px * S.s;
    if (S.r) { out[1] = u; return Math.hypot(px, py) - S.r - S.K.t; } const e = u < 0 ? -u : u > S.l ? u - S.l : 0, a = S.fan ? lerp(S.K.a, 1.35, clamp(u / S.l, 0, 1)) : S.ramp ? 1 : S.K.a; out[1] = S.ramp ? -1 : v * S.f; out[2] = u; const w = S.K.o ? v + S.K.o * S.f : v; return (e ? Math.hypot(e, w) : Math.abs(w)) - a - S.K.t;
  }
  // 대전차호의 단면. out: [깊이, 둑의 높이, 흙]. 무너뜨린 자리(G.f 1)는 메워지고, 폭약이 하나만 터진 자리(G.sd)는 그쪽 둑만 내려앉는다
  static ditch(S, x, y, d, out) {
    const px = x - S.x, py = y - S.y, a = S.q0 + clamp(px * S.c + py * S.s, 0, S.l), v = (py * S.c - px * S.s) / S.H; let k = 0, t = 1; for (const [p, q] of S.sp) k = Math.max(k, smooth(0, ATD.end, Math.min(a - p, q - a))); let D = ATD.d * (1 - smooth(.3 * S.H, S.H, d)) * k;
    for (const g of S.G) { const w = smooth(g.w / 2, g.w / 2 + 2, Math.abs(a - g.q)); if (w >= 1) continue; if (g.f) { D = lerp(Math.min(D, .1), D, w); t = Math.min(t, w); continue; } const z = v * g.sd, e = 1.3 * (1 - clamp(z, 0, 1)), c = z >= 0 ? Math.min(D, e) : z > -.25 ? lerp(Math.min(D, e), D, -z / .25) : D; D = lerp(c, D, w); }
    out[0] = D; out[1] = .34 * (.6 + .8 * vnoise(x * .8, y * .8, 6)) * k * t * smooth(S.H - .6, S.H + .4, d) * (1 - smooth(S.H + .5, S.H + ATD.top, d)); out[2] = k * (1 - smooth(S.H + .3, S.H + ATD.top, d + .7 * vnoise(x * 1.3, y * 1.3, 9))); return out;
  }
  // 이 자리의 [높이 차이, 흙, 벽, 그늘, 윗모서리까지의 거리]
  probe(x, y, L, out) {
    let o = 99, D = 0, t = .16, H = 0, no = 99, hill = 0, rp = 1, near = 1e9, dt = null; const q = Trench.q; for (const S of L) {
      if (S.dt) { const px = x - S.x, py = y - S.y, u = clamp(px * S.c + py * S.s, 0, S.l), e = Math.hypot(px - S.c * u, py - S.s * u); if (e < near) { near = e; dt = S; } continue; }
      if (S.hill) { const px = x - S.x, py = y - S.y, u = Math.max(Math.abs(px * S.c + py * S.s) - DUG.L + .1, 0), v = Math.max(Math.abs(py * S.c - px * S.s) - DUG.W, 0); hill = Math.max(hill, S.hill * (1 - smooth(0, 2.1, Math.hypot(u, v)))); continue; }
      const K = S.K, e = Trench.dist(S, x, y, q); if (e < no) { no = e; H = S.r || S.ramp ? lerp(K.b, K.f, smooth(-.2, .9, S.r ? q[1] / S.r : -1)) : q[1] > 0 ? K.f : K.b; if (S.ramp) H = 0; } if (S.ramp) rp = Math.min(rp, smooth(0, 1.1, e));
      if (e < 0) { let d = K.d; if (K.step) d = lerp(d, K.step, smooth(K.sv, K.sv + .1, q[1])); if (S.ramp) d *= 1 - clamp(q[2] / S.l, 0, 1); d *= Math.min(1, -e / K.t); if (d > D || e < o) { if (d >= D) { D = d; t = K.t; } } o = Math.min(o, e); }
    }
    const berm = no > .06 && no < 1.75 && H * rp > 0 ? H * (.75 + .5 * vnoise(x * 1.1, y * 1.1, 5)) * rp * smooth(.06, .42, no) * (1 - smooth(.7, 1.75, no)) : 0, up = Math.max(berm, hill);
    if (o < 0) { const top = hill, k = Math.min(1, -o / t); out[0] = lerp(top, -D, Math.min(1, k)); out[1] = 1; out[2] = 1; out[3] = clamp((top - out[0]) / 1.5, 0, 1); if (D < .001) out[0] = 0; }
    else { out[0] = up; out[1] = Math.max(clamp(1.25 - no / 1.5, 0, 1), hill > .05 ? clamp(hill * 2, 0, .8) : 0); out[2] = no < .02 ? 1 : 0; out[3] = 0; }
    if (dt && near < dt.m) { const g = Trench.ditch(dt, x, y, near, Trench.o3); if (o >= 0) out[0] = Math.max(out[0], g[1]) - g[0]; out[1] = Math.max(out[1], g[2]); out[3] = Math.max(out[3], clamp(g[0] / 3, 0, 1)); }
    out[4] = no; return out;
  }
  near(x, y) { if (!this.on || !(x >= 0 && y >= 0)) return undefined; const k = (y >> 2) * this.nx + (x >> 2); return this.mask[k] ? this.at.get(k) : undefined; }
  dig(x, y) { const L = this.near(x, y); return L ? this.probe(x, y, L, Trench.o1)[0] : 0; }
  // 화면에 보이는 것인가 (무너지는 효과)
  knows(id) { return this.L.some(q => q.id === id || q.id === id + 'x'); }
  // 풀이 나지 않는 자리인가 (js/terrain.js 의 Turf)
  bare(x, y) { const L = this.near(x, y); return L ? this.probe(x, y, L, Trench.o1)[4] < 1.05 || L.some(S => S.hill && !S.dt) && Trench.o1[0] > .1 || L.some(S => S.dt) && Trench.o1[1] > .3 : false; }
  // 4m 격자 하나의 조각. 1m 안에 참호가 없으면 성기게 나눈다
  patch(ci, cj, L) {
    const X0 = ci * 4, Y0 = cj * 4, V = [], I = [], I1 = [], hg = this.R.hg, o = [0, 0, 0, 0, 0], e1 = [0, 0, 0, 0, 0], id = new Map(), n0 = (x, y) => [hg(x - 3, y) - hg(x + 3, y), hg(x, y - 3) - hg(x, y + 3)];
    const vert = (i, j) => { const k = j * 17 + i, h = id.get(k); if (h !== undefined) return h; let x = X0 + i * .25, y = Y0 + j * .25; this.probe(x, y, L, o); const edge = i === 0 || j === 0 || i === 16 || j === 16; let w = o[4];
      if (w > -.42 && w < .13) { const gx = this.probe(x + .04, y, L, e1)[4] - this.probe(x - .04, y, L, e1)[4], gy = this.probe(x, y + .04, L, e1)[4] - this.probe(x, y - .04, L, e1)[4], g = Math.hypot(gx, gy) / .08, T = Trench.tw(L, x, y), to = w > -T / 2 ? 0 : w > -T - .13 ? -T : null; if (to !== null && g > .5) { let mx = (to - w) * gx / .08 / g / g, my = (to - w) * gy / .08 / g / g; const m = Math.hypot(mx, my); if (m > .17) { mx *= .17 / m; my *= .17 / m; } if (i === 0 || i === 16) mx = 0; if (j === 0 || j === 16) my = 0; x += mx; y += my; this.probe(x, y, L, o); if (to === 0 && !edge && Math.abs(o[4]) < .06) { o[0] = Math.max(o[0], this.probe(x + gx / .08 * .05, y + gy / .08 * .05, L, e1)[0]); o[3] *= .3; } } }
      else if (w < -.3) { const s = this.stepAt(L, x, y); if (s) { x += i === 0 || i === 16 ? 0 : s[0]; y += j === 0 || j === 16 ? 0 : s[1]; this.probe(x, y, L, o); } }
      const [a, b] = n0(x, y); let nx = a / 6, ny = b / 6; if (o[4] >= .02) { nx -= (this.probe(x + .12, y, L, e1)[0] - this.probe(x - .12, y, L, e1)[0]) / .24; ny -= (this.probe(x, y + .12, L, e1)[0] - this.probe(x, y - .12, L, e1)[0]) / .24; } const n = V3.norm([nx, 1, ny]), q = V.length / 9; V.push(x, hg(x, y) + o[0], y, n[0], n[1], n[2], o[1], o[2], o[3]); id.set(k, q); return q; };
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const m = this.probe(X0 + a + .5, Y0 + b + .5, L, o)[4], hl = L.some(S => S.hill && !S.dt), s0 = m < 2.7 || hl ? 1 : L.some(S => S.dt) ? 2 : 4; for (const [I_, st] of [[I, s0], [I1, Math.max(2, s0)]]) for (let j = b * 4; j < b * 4 + 4; j += st) for (let i = a * 4; i < a * 4 + 4; i += st) { const p = vert(i, j), q = vert(i + st, j), r = vert(i, j + st), s = vert(i + st, j + st), h = v => V[v * 9 + 1]; Math.abs(h(p) - h(s)) < Math.abs(h(q) - h(r)) ? I_.push(p, q, s, p, s, r) : I_.push(p, q, r, r, q, s); } }
    return { V, I, I1 };
  }
  // 발판의 모서리 가까이에 있는 점을 모서리로 옮기는 값
  stepAt(L, x, y) { let b = 99, v = 0, B = null; for (const S of L) if (!S.hill) { const e = Trench.dist(S, x, y, Trench.q); if (e < b) { b = e; v = Trench.q[1] - (S.K.sv || 0); B = S; } } if (!B || !B.K.step || Math.abs(v) > .12) return null; return [B.s * B.f * v, -B.c * B.f * v]; }
  static tw(L, x, y) { let b = 99, t = .16; for (const S of L) if (!S.hill) { const e = Trench.dist(S, x, y, Trench.q); if (e < b) { b = e; t = S.K.t; } } return t; }
  // 보이는 것만 고른다. 적의 진지는 UI(js/ui.js 의 Dig.look)가 works.kn 에 적은 '본 시각'을 읽기만 한다. 그래서 전술 지도와 그림이 같고, 저장을 불러와도 남는다
  // kn 의 모양: 분대 참호는 id 하나, 교통호는 점마다 id:번호(이웃한 두 점을 알아야 그 마디가 보인다), 무기 자리와 엄폐호는 id
  // UI 의 기록이 없으면 구덩이와 같은 showFort(칸)로 고르고 본 시각을 여기에만 기억한다. 어느 쪽이든 다시 보기로 그 앞으로 돌아가면 다시 숨는다
  list(W, tm) {
    const see = this.W.showFort, M = this.map, all = !see || see(-1), K = typeof Dig !== 'undefined' && Dig.look ? W.kn || {} : null, sn = this.seen, at = (id, x, y) => { if (all) return 1; if (K) return K[id] <= tm; const t = sn.get(id); if (t <= tm) return 1; if (see(M.ci(x, y))) { sn.set(id, tm); return 1; } return 0; }, L = [], end = {};
    const seg = (t, P, i) => K && !all ? t.k === 'fire' ? at(t.id) : at(t.id + ':' + i) && at(t.id + ':' + (i + 1)) : at(t.id + ':' + i, (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2) || !all && (at(t.id + ':' + i, ...P[i]) || at(t.id + ':' + i, ...P[i + 1]));
    for (const t of W.T) if (t.k === 'comm') { const n = t.p.length; end[t.b] = [t.p[n - 2], t.id + ':' + (n - 2)]; }
    for (const t of W.T) {
      let P = t.p, f = 1; const n = P.length; if (t.k === 'fire') { const dx = P[n - 1][0] - P[0][0], dy = P[n - 1][1] - P[0][1]; f = -dy * Math.cos(t.h) + dx * Math.sin(t.h) > 0 ? 1 : -1; } else { const [ax, ay] = P[n - 2], [bx, by] = P[n - 1], l = Math.hypot(bx - ax, by - ay), q = Math.max(.2, l - DUG.L - 1) / l; P = P.slice(0, -1).concat([[lerp(ax, bx, q), lerp(ay, by, q)]]); } // 교통호는 엄폐호의 입구에서 끝난다
      for (let i = 0, a = -1; i < n; i++) { const v = i < n - 1 && seg(t, P, i); if (v && a < 0) a = i; if (!v && a >= 0) { L.push({ id: t.id + ':' + a + '-' + i, k: t.k, p: P.slice(a, i + 1), f }); a = -1; } }
    }
    for (const q of W.N) if (at(q.id, q.x, q.y)) L.push(q);
    for (const d of W.D) { const e = end[d.id]; if (!at(d.id, d.x, d.y) && !(!K && e && sn.get(e[1]) <= tm)) continue; const dead = d.st === 1 && !(d.t > tm); L.push({ id: d.id + (dead ? 'x' : ''), k: 'bunk', x: d.x, y: d.y, h: e ? Math.atan2(e[0][1] - d.y, e[0][0] - d.x) : d.h, lv: d.lv, dead, lone: !e }); }
    return L;
  }
  // 자료로 놓은 대전차호(sim.obs 의 ditch). 엔진은 지형의 칸만 바꾸므로 깊이는 여기서 판다. 24m 조각으로 나눠, 둑이 무너지면 그 조각만 다시 만든다
  ditches(sim, tm) {
    const vs = this.W.eyeS ?? -2, L = []; for (const o of (vs === -1 ? sim.obs : sim.obsFor(vs)) || []) {
      if (o.k !== 'ditch' || !o.p || vs !== -1 && o.s !== vs && o.kt > tm) continue; const g = sim.obsGeo().L.find(v => v.o.id === o.id); if (!g) continue; let sp = this.dsp.get(o.p); if (!sp) { this.dsp.set(o.p, sp = []); let a = -1; for (let q = 0; q <= g.len + 1; q++) { const on = q <= g.len && !sim.obsBare(g, q); if (on && a < 0) a = q; if (!on && a >= 0) { if (q - 1 - a > 2) sp.push([a, q - 1]); a = -1; } } }
      // 폭약은 이쪽 둑과 저쪽 둑에서 하나씩 터진다. 먼저 터진 시각은 그 자리의 탄흔에 있다
      const G = [], hit = (q, sd) => { const [x, y] = sim.obsAt(g, q, sd * o.w / 4), c = (sim.craters || []).find(c => Math.hypot(c.x - x, c.y - y) < .3); return c ? c.t ?? 0 : 1e9; };
      for (const e of o.gap) { if (e.w < 2.5) continue; const q = e.q * g.len; if (!(e.t > tm)) G.push({ q, w: e.w, f: 1 }); else if (e.by === 'blast') for (const sd of [-1, 1]) if (hit(q, sd) <= tm) G.push({ q, w: e.w, sd }); } for (const e of o.wk || []) if (e.f > 0 && hit(e.q * g.len, e.sd) <= tm) G.push({ q: e.q * g.len, w: 4, sd: e.sd });
      for (const [ax, ay, c, s, l, q0] of g.S) { const n = Math.max(1, Math.round(l / ATD.piece)); for (let i = 0; i < n; i++) { const u = l * i / n, a = q0 + u, b = a + l / n; if (!sp.some(v => v[0] < b && v[1] > a)) continue; const N = G.filter(e => e.q > a - 9 && e.q < b + 9); L.push({ id: o.id + '~' + a.toFixed(0) + N.map(e => '/' + e.q.toFixed(1) + (e.f ? 'f' : e.sd)).join(''), k: 'ditch', x: ax + c * u, y: ay + s * u, c, s, l: l / n, q0: a, H: o.w / 2, sp, G: N }); } }
    }
    return L;
  }
  update(sim, tm) {
    const L = (sim.works ? this.list(sim.works, tm) : []).concat(sim.obs ? this.ditches(sim, tm) : []); this.sim = sim; this.L = L; let key = ''; for (const q of L) key += q.id + ','; const first = !this.made, t0 = performance.now(); this.made = 1; if (key === this.key && !this.todo) return; this.key = key; this.todo = 0; const R = this.R, at = new Map();
    for (const q of L) for (const S of this.shapes(q)) { const x1 = S.x + (S.l ? S.c * S.l : 0), y1 = S.y + (S.l ? S.s * S.l : 0), m = S.m; for (let j = Math.max(0, Math.floor((Math.min(S.y, y1) - m) / 4)); j <= Math.min(this.ny - 1, (Math.max(S.y, y1) + m) / 4); j++) for (let i = Math.max(0, Math.floor((Math.min(S.x, x1) - m) / 4)); i <= Math.min(this.nx - 1, (Math.max(S.x, x1) + m) / 4); i++) { if (!S.r && (!S.hill || S.dt)) { const cx = i * 4 + 2, cy = j * 4 + 2, u = clamp((cx - S.x) * S.c + (cy - S.y) * S.s, 0, S.l); if (Math.hypot(cx - S.x - S.c * u, cy - S.y - S.s * u) > m + 2.9) continue; } const k = j * this.nx + i; S.id = q.id; at.has(k) ? at.get(k).push(S) : at.set(k, [S]); } }
    this.at = at; this.on = at.size > 0; this.mask = new Uint8Array(this.nx * this.ny + this.nx + 1); for (const k of at.keys()) this.mask[k] = 1; R.dig = this.on ? (x, y) => this.dig(x, y) : null; const dirty = new Set(), T = k => (Math.floor(k / this.nx) >> 4) * 1024 + (k % this.nx >> 4);
    for (const [k, c] of this.cell) if (!at.has(k)) { this.cell.delete(k); this.hole(k, 0); dirty.add(T(k)); }
    // 싸우는 도중에 새로 알게 된 참호는 여러 프레임에 나눠 만든다. 화면이 멈칫하지 않게 한다
    for (const [k, S] of at) { if (!first && performance.now() - t0 > 4) { this.todo = 1; break; } const s = S.map(v => v.id).join(); let c = this.cell.get(k); if (c && c.s === s) continue; if (!c) this.hole(k, 1); c = this.patch(k % this.nx, Math.floor(k / this.nx), S); c.s = s; this.cell.set(k, c); dirty.add(T(k)); }
    for (const t of dirty) this.join(t, T); R.dugs = [...this.tile.values()]; R.dugV = (R.dugV || 0) + 1; if (this.todo) return; this.props(L); this.clear(); if (this.W.tf) this.W.tf.clear();
  }
  // 지면에서 격자 하나를 빼거나 되돌린다
  hole(k, on) { const R = this.R, gl = R.gl, m = R.ter, i = k % this.nx, j = Math.floor(k / this.nx), n = 4 / m.G; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.bs[1]); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const x = i * n + a, y = j * n + b, p = y * (m.nx + 1) + x; if (x >= m.nx || y >= m.ny) continue; gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, (y * m.nx + x) * 24, new Uint32Array(on ? 6 : [p, p + 1, p + m.nx + 1, p + m.nx + 1, p + 1, p + m.nx + 2])); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); }
  // 64m 구역의 조각들을 한 덩어리로 묶는다
  join(t, T) {
    const gl = this.R.gl, old = this.tile.get(t); if (old) { gl.deleteVertexArray(old.vao); old.bs.forEach(b => gl.deleteBuffer(b)); this.tile.delete(t); } let nv = 0, ni = 0, n1 = 0; const C = []; for (const [k, c] of this.cell) if (T(k) === t) { C.push(c); nv += c.V.length; ni += c.I.length; n1 += c.I1.length; } if (!ni) return;
    const v = new Float32Array(nv), ix = new Uint32Array(ni + n1); let a = 0, b = 0, y0 = 1e9, y1 = -1e9; for (const c of C) { const o = a / 9; v.set(c.V, a); a += c.V.length; for (const i of c.I) ix[b++] = i + o; c.o = o; } for (const c of C) for (const i of c.I1) ix[b++] = i + c.o; for (let i = 1; i < nv; i += 9) { y0 = Math.min(y0, v[i]); y1 = Math.max(y1, v[i]); }
    const m = this.R.vmesh(v, ix, 9), tx = t % 1024, ty = Math.floor(t / 1024); m.n0 = ni; m.n1 = n1; m.c = [tx * 64 + 32, (y0 + y1) / 2, ty * 64 + 32, 46 + (y1 - y0) / 2]; this.tile.set(t, m);
  }
  // 참호 안에서 옮기는 병사는 발판 뒤의 깊은 바닥으로 걷는다. 가운데 선에서 뒤로 옮길 값
  walk(x, y) { const L = this.near(x, y); if (!L) return null; let b = 0, B = null; for (const S of L) if (!S.hill) { const e = Trench.dist(S, x, y, Trench.q); if (e < b) { b = e; B = S; } } return B && B.K.step ? [B.s * B.f * .36, -B.c * B.f * .36] : null; }
  // 엄폐호의 덮개 밑으로 들어간 자리인가. 교통호가 없는 엄폐호(본부와 관측반)는 입구에서 가운데까지의 곧은 길로 가린다
  under(x, y) { const W = this.sim && this.sim.works; if (!W || !this.near(x, y)) return false; for (const d of W.D) if (d.st !== 1 && Math.hypot(x - d.x, y - d.y) < DUG.L - .1) { if (!W.T.some(t => t.b === d.id)) { const c = Math.cos(d.h), s = Math.sin(d.h), u = (x - d.x) * c + (y - d.y) * s; if (u > -.4 && Math.abs((y - d.y) * c - (x - d.x) * s) < .6) return true; continue; } const q = this.sim.wksLoc(x, y, .5); return !!q && q.g.t.b === d.id; } return false; }
  // 참호 위에 심긴 덤불과 키 큰 풀, 밀을 감추고, 참호가 사라지면 되돌린다
  clear() {
    for (const [B, i, d] of this.cut || []) { B.d.set(d, i * 16); B.dirty = 1; } for (const h of this.tr || []) if (h.p[6]) this.R.grove.show(h, 1); this.cut = []; this.tr = []; if (!this.on) return;
    for (const k in this.W.tix) { const h = this.W.tix[k]; if (h && !h.p[6] && this.bare(h.p[0], h.p[2])) { this.R.grove.show(h, 0); this.tr.push(h); } }
    const pm = this.W.pm, S = new Set(['bush', 'bushL', 'wheat', 'tall', 'reed'].map(k => pm[k]).filter(Boolean));
    for (const B of this.R.stat) if (S.has(B.m)) for (let i = 0; i < B.n; i++) { const o = i * 16; if (B.d[o] === 0 && B.d[o + 2] === 0 || !this.bare(B.d[o + 3], B.d[o + 11])) continue; this.cut.push([B, i, B.d.slice(o, o + 16)]); for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) B.d[o + k] = 0; B.dirty = 1; }
  }
  // 벽의 흙막이, 엄폐호의 문과 통나무
  props(L) {
    const R = this.R, hg = R.hg, W1 = [1, 1, 1, 0]; for (const B of this.B) { const i = R.stat.indexOf(B); if (i >= 0) R.stat.splice(i, 1); R.gl.deleteVertexArray(B.vao); R.gl.deleteBuffer(B.ib); } this.B = []; // 모형(mesh)은 함께 쓰므로 지우지 않는다
    const mk = (k, c, lod, cast) => { const B = R.batch(Trench.pm[k], true); B.c = c; if (lod) B.lod = lod; B.cast = cast; B.near = 1; this.B.push(B); return B; };
    for (const q of L) {
      if (q.k === 'fire') { const P = q.p, F = TR_K.fire, m = P[P.length >> 1], r = Math.max(...P.map(v => Math.hypot(v[0] - m[0], v[1] - m[1]))) + 2, B = mk('rev', [m[0], hg(...m), m[1], r], [0, 90, 0], 0);
        for (let i = 0; i + 1 < P.length; i++) { const [x, y] = P[i], dx = P[i + 1][0] - x, dy = P[i + 1][1] - y, l = Math.hypot(dx, dy), n = Math.max(1, Math.round(l / 1.5)), c = dx / l, s = dy / l; for (let j = 0; j < n; j++) { const u = (j + .5) / n * l, f = q.f || 1, w = F.a - F.o + .02, X = x + c * u - s * w * f, Y = y + s * u + c * w * f; if (this.probe(X - s * f * .3, Y + c * f * .3, this.near(X, Y) || [], Trench.o1)[4] < 0 || hash2(i, j, 7) < .12) continue; R.put(B, X, hg(X, Y), Y, [c * l / n / 1.5, 0, s * l / n / 1.5], [0, 1, 0], [-s * f, 0, c * f], 1, W1); } } }
      else if (q.k === 'ditch') for (const g of q.G) { if (!g.f || g.q < q.q0 || g.q >= q.q0 + q.l) continue; const X = (u, v) => [q.x + q.c * u - q.s * v, q.y + q.s * u + q.c * v], [mx, my] = X(g.q - q.q0, 0), B = mk('clod', [mx, hg(mx, my), my, q.H + 3], [0, 120, 0], 0); // 무너져 메워진 자리의 흙덩이
        for (let i = 0; i < 46; i++) { const [x, y] = X(g.q - q.q0 + (hash2(i, 1, 3) - .5) * (g.w + 2.6), (hash2(i, 2, 3) - .5) * 2.1 * q.H); R.putYaw(B, x, R.hf(x, y), y, hash2(i, 5, 3) * TAU, .08 + .26 * hash2(i, 3, 3) ** 2, W1); } }
      else if (q.k === 'bunk') { const c = Math.cos(q.h), s = Math.sin(q.h), x = q.x + c * (DUG.L - .48), y = q.y + s * (DUG.L - .48); R.putYaw(mk(q.dead ? 'wreck' : 'door' + q.lv, [x, hg(x, y), y, 5], null, 1), x, hg(x, y), y, q.h, 1, W1); }
    }
  }
}
Trench.o3 = [0, 0, 0]; Trench.q = [0, 0, 0]; Trench.o1 = [0, 0, 0, 0, 0];
function buildDug(winter) {
  const o = {}, mk = f => { const b = new MB(); f(b); return b.v; }, WD = [.36, .29, .21], h = (i, k) => hash2(i, k, 77), dn = (c, i) => V3.mul(c, .8 + .4 * h(i, 9));
  // 앞벽의 흙막이 1.5m: 말뚝 하나와 가로로 댄 가는 통나무. +z 가 앞, y 0 이 땅 높이
  o.rev = mk(b => { b.tube([[0, -1, -.05], [.01, .06, .02]], .045, 6, WD, MT.POST); for (let i = 0; i < 7; i++) { const y = -.84 + i * .125; b.tube([[-.77, y + (h(i, 1) - .5) * .03, .03 + y * .02], [.77, y + (h(i, 2) - .5) * .03, .03 + y * .02]], .052 + .016 * h(i, 3), 6, dn(WD, i), MT.POST); } });
  // 엄폐호의 입구: 문틀, 어두운 속, 문 위의 통나무 마구리 두 겹. +x 가 밖
  for (const lv of [2, 3]) o['door' + lv] = mk(b => { const N = lv, T = .28 + N * .165 + .05; b.poly([[.30, -1.45, -.46], [.30, .22, -.46], [.30, .22, .46], [.30, -1.45, .46]], [-3, 0, 0], [.012, .01, .009], 0); for (const s of [-1, 1]) b.tube([[.36, -1.5, s * .43], [.36, .28, s * .43]], .075, 7, dn(WD, s + 3), MT.POST); b.tube([[.36, .22, -.62], [.36, .22, .62]], .085, 7, WD, MT.POST);
    for (let j = 0; j < N; j++) for (let i = 0; i < 11 - j; i++) { const z = (i - (10 - j) / 2) * .19, y = .38 + j * .165; b.tube([[-1.2, y, z], [.42 + .1 * h(i, j), y, z]], .088, 8, dn(WD, i + j * 20), MT.POST); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.tube([[.42, -1.3 + i * .29, s * (.33 + i * .03)], [1.3, -1.3 + i * .29, s * (.31 + i * .03)]], .07, 6, dn(WD, i + 40), MT.POST);
    if (winter) for (let i = 0; i < 9; i++) b.ell([.22 + .1 * h(i, 5), T, (i - 4) * .22], [.3, .07, .17], 7, [.86, .89, .93], 0); else for (let i = 0; i < 7; i++) b.ell([.2, T, (i - 3) * .27], [.3, .08, .2], 6, [.30, .24, .16], MT.DIRT);
    b.poly([[.33, .16, -.38], [.36, -1.05, -.36], [.36, -1.05, -.02], [.33, .16, -.05]], [-3, 0, 0], [.27, .27, .22], MT.CLOTH); }); // 반쯤 젖힌 담요
  o.clod = mk(b => b.ell([0, .25, 0], [1.2, .7, 1], 6, winter ? [.40, .34, .27] : [.36, .25, .16], MT.DIRT));
  // 무너진 엄폐호: 내려앉아 어지럽게 꺾인 통나무
  o.wreck = mk(b => { for (let i = 0; i < 13; i++) { const x = -3.2 + 3.3 * h(i, 1), z = (h(i, 2) - .5) * 2.6, a = (h(i, 3) - .5) * 1.5, l = .7 + .7 * h(i, 4), y = -.25 + .35 * h(i, 5), t = (h(i, 6) - .5) * .9; b.tube([[x - Math.cos(a) * l, y - t * l * .6, z - Math.sin(a) * l], [x + Math.cos(a) * l, y + t * l * .6, z + Math.sin(a) * l]], .088, 8, V3.mul(dn(WD, i + 60), .8), MT.POST); } });
  return o;
}
