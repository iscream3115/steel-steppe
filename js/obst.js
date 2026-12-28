'use strict';
// 방어 시설의 겉모습: 철조망, 지뢰밭의 푯말과 낸 길의 깃발, 터진 자리, 대전차호의 무너진 둑. 규칙과 자료는 OBSTACLES.md
// 그리는 것은 sim.obsFor(편)이 준 것뿐이다. 다시 보기에서는 지금 보는 시각(tm)보다 늦게 난 길, 터진 자리, 알게 된 일을 빼고 그린다
// 재질 34 줄, 35 가는 말뚝: 정점의 법선에 줄의 방향을, 색에 [어느 쪽 끝, 줄을 따라 잰 길이, 반폭]을 넣는다. js/gl.js 가 카메라를 향해 펴고, 한 점보다 가늘면 그만큼 옅게 한다
function wireStrip(b, P, m = 34, w = .017) {
  let u = 0; const D = P.map((_, i) => V3.norm(V3.sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])));
  for (let i = 0; i + 1 < P.length; i++) { const l = Math.hypot(...V3.sub(P[i + 1], P[i])), v = (k, s) => b.vtx(P[i + k], D[i + k], [s, u + k * l, w], m); v(0, 0); v(0, 1); v(1, 1); v(0, 0); v(1, 1); v(1, 0); u += l; }
}
// 글자 푯말. 멀리서는 흰 판으로만 보인다
const MINE_TXT = { D: ['M', 'I', 'N', 'E', 'N'], R: ['M', 'И', 'H', 'Ы'] }, GLYPH = { M: '10001110111010110001100011000110001', I: '01110001000010000100001000010001110', N: '10001110011010110011100011000110001', E: '11111100001000011110100001000011111', 'И': '10001100011001110101110011000110001', H: '10001100011000111111100011000110001', 'Ы': '10001100011000111001101011010111001' };
function buildObst(winter) {
  const o = {}, h = (i, k, s = 41) => hash2(i, k, s), mk = f => { const b = new MB(); f(b); return b.v; }, WD = [.34, .28, .21], H = .46, Z = 1.25, py = .4, S0 = .76, S1 = .58; // 낮은 줄 그물. 병사는 발을 50cm까지 들어 넘고 가위는 24~42cm 를 자르므로(js/soldier.js 의 cross, cut) 줄은 모두 46cm 아래에 둔다. S0, S1: 가운데와 옆 말뚝의 높이
  const post = (b, x, z, y, r, seg, s, lean = .05) => { const T = [x + (h(s, 1) - .5) * lean * 2, y, z + (h(s, 2) - .5) * lean * 2], c = V3.mul(WD, .85 + .3 * h(s, 3)); b.tube([[x, -.45, z], V3.mul(V3.add([x, 0, z], T), .5), T], [r, r * .95, r * .85], seg, c, MT.POST); if (winter && seg > 4) b.ell(V3.add(T, [0, .012, 0]), [r * 1.15, .035, r * 1.15], 7, [.86, .89, .93], 0); };
  const sag = (A, B, d, n, s) => { const P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push(V3.add(V3.add(V3.mul(A, 1 - t), V3.mul(B, t)), [0, -d * 4 * t * (1 - t), i && i < n ? (h(s, i) - .5) * .05 : 0])); } return P; };
  // 말뚝 한 벌: 가운데 말뚝과 양옆의 낮은 말뚝. 경사 울타리(두 겹 앞치마)
  o.post = mk(b => { post(b, 0, 0, S0, .045, 8, 1); for (const s of [-1, 1]) post(b, .1 * s, s * Z, S1, .034, 6, 3 + s); });
  o.postM = mk(b => { post(b, 0, 0, S0, .045, 4, 1); for (const s of [-1, 1]) wireStrip(b, [[0, -.1, s * Z], [0, S1, s * Z]], 35, .034); });
  // 한 칸의 줄. x 0..1 을 말뚝 사이의 길이로 늘린다
  const bay = (n, v) => mk(b => { let k = v * 50; const L = (A, B, d) => wireStrip(b, sag(A, B, d * (.6 + .8 * h(k, 5)), n, k++));
    for (const y of [.25, H]) L([0, y, 0], [1, y, 0], .04); L([0, .12, 0], [1, H, 0], .03); L([0, H, 0], [1, .12, 0], .03);
    for (const s of [-1, 1]) { L([0, py, s * Z], [1, py, s * Z], .04); L([0, .2, s * Z], [1, .24, s * Z], .03); for (const t of [.36, .7]) L([0, lerp(H, py, t), s * Z * t], [1, lerp(H, py, t), s * Z * t], .07); L([0, H, 0], [1, py, s * Z], .05); L([0, py, s * Z], [1, H, 0], .05); L([0, H, 0], [0, py, s * Z], .02); }
  });
  o.bay0 = bay(4, 1); o.bay1 = bay(4, 2); o.bayM = bay(1, 1);
  o.far = mk(b => { wireStrip(b, [[0, -.1, 0], [0, S0, 0]], 35, .045); wireStrip(b, [[0, H, 0], [1, H, 0]]); wireStrip(b, [[0, .22, 0], [1, .22, 0]]); for (const s of [-1, 1]) { wireStrip(b, [[0, .42, s * Z * .6], [1, .42, s * Z * .6]]); wireStrip(b, [[0, H, 0], [1, py, s * Z]]); } });
  // 끊긴 끝: 말뚝(x 0)에서 늘어져 땅에 닿고 끝이 말린다
  o.end = mk(b => { let k = 0; for (const [y, z] of [[.25, 0], [.36, .05], [H, 0], [.42, -.05], [py, Z], [py, -Z], [.43, .7], [.43, -.7]]) { const P = [[0, y, z]], q = .55 + .4 * h(k, 1), dz = (h(k, 2) - .5) * .7, r = .05 + .07 * h(k, 3); for (let i = 1; i < 5; i++) { const t = i / 4; P.push([q * t, Math.max(.03, y * (1 - Math.pow(t, .7))), z + dz * t]); } for (let i = 1; i < 6; i++) { const a = i * 1.25; P.push([q + Math.sin(a) * r * .5, .03 + r * (1 - Math.cos(a)), z + dz + (h(k, 4) - .5) * .06 * i]); } wireStrip(b, P); k++; } });
  // 전차가 밟고 지나간 자리: 줄이 땅에 눌려 엉키고 말뚝은 부러져 눕는다. x 0..1 이 눌린 폭
  o.flat = mk(b => { for (let k = 0; k < 11; k++) { const z = (k / 10 - .5) * 2.7, P = []; for (let i = 0; i <= 6; i++) P.push([i / 6 * 1.1 - .05, .025 + .05 * h(k, i + 9) * h(k, i + 3), z + (h(k, i) - .5) * .7]); wireStrip(b, P); }
    b.tube([[.3, .05, -.5], [.5, .055, .5]], [.05, .046], 7, WD, MT.POST); b.tube([[.55, .045, .7], [.62, .05, 1.35]], [.045, .04], 7, V3.mul(WD, 1.15), MT.POST); b.tube([[.12, .03, 1], [.2, .035, 1.3]], [.03, .028], 6, WD, MT.POST); });
  for (const [n, W] of Object.entries(MINE_TXT)) o['sign' + n] = mk(b => { // 지뢰 푯말. 판은 +x 를 본다
    b.tube([[0, -.35, 0], [0, .98, 0]], [.026, .022], 6, WD, MT.POST); b.box(.03, .84, 0, .022, .26, .6, [.80, .78, .70], 0); const q = .6 / (W.length * 6 + 1); W.forEach((c, i) => { const G = GLYPH[c]; for (let r = 0; r < 7; r++) for (let x = 0; x < 5; x++) if (G[r * 5 + x] === '1') { const y = .84 + (3 - r) * .027, z = .3 - (i * 6 + x + 1.5) * q; b.poly([[.0425, y - .0135, z - q / 2], [.0425, y + .0135, z - q / 2], [.0425, y + .0135, z + q / 2], [.0425, y - .0135, z + q / 2]], [0, y, z], [.45, .07, .05], 0); } }); });
  o.sign0 = mk(b => { wireStrip(b, [[0, -.1, 0], [0, .72, 0]], 35, .026); b.box(.03, .84, 0, .022, .26, .6, [.72, .58, .52], 0); });
  o.pen = mk(b => { b.tube([[0, -.3, 0], [0, .95, 0]], [.014, .011], 5, [.5, .42, .3], MT.POST); const n = 5, P = (u, v) => [u * .34, .93 - v * .24 * (1 - u * .55) - u * .06, Math.sin(u * 6) * .03 * u]; for (let i = 0; i < n; i++) b.poly([P(i / n, 0), P((i + 1) / n, 0), P((i + 1) / n, 1), P(i / n, 1)], [0, .8, -9], [1, 1, 1], 17); });
  // 치운 지뢰밭: 깃발 사이의 끈(x 0..1), 캐내 길옆에 치워 둔 지뢰
  o.tape = mk(b => { const n = 4, y = t => .62 - .22 * t * (1 - t) * 4 * .5; for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, q = [[a, y(a), 0], [c, y(c), 0], [c, y(c) + .05, .012], [a, y(a) + .05, .012]]; b.poly(q, [.5, .6, -9], [1, 1, 1], 17); } });
  o.liftA = mk(b => { for (const [x, z, a] of [[0, 0, .3], [.17, .06, 1.2], [.05, .19, 2.4]]) b.tube([[x, .05, z], [x + Math.cos(a) * .13, .055, z + Math.sin(a) * .13]], [.05, .05], 9, [.30, .32, .25], 0); });
  o.liftT = mk(b => { for (const [x, y, z] of [[0, 0, 0], [.02, .085, .015], [.36, 0, .1]]) b.tube([[x, y - .02, z], [x, y + .06, z], [x, y + .085, z]], [.16, .16, .1], 14, [.30, .31, .24], 0); });
  return o;
}
class Obst {
  // wc: 줄의 색, wg: 풀밭의 줄(밝은 풀 위에서 보이게 어둡다), mw: 철조망을 친 2m 칸
  constructor(W, map) { this.W = W; this.R = W.R; this.map = map; this.L = new Map(); this.ramps = []; this.pops = []; this.R.fill = null; const w = W.season === 'winter'; if (Obst.key !== W.season || Obst.R !== this.R) { Obst.key = W.season; Obst.R = this.R; const P = buildObst(w); Obst.pm = {}; for (const k in P) Obst.pm[k] = this.R.mesh(P[k]); } this.mw = new Map(); this.ts = new WeakMap(); this.wk = new Map(); this.wc = w ? [.31, .29, .275, 0] : [.43, .39, .35, 0]; this.wg = w ? this.wc : [.17, .13, .11, 0]; }
  // 꺾은선 위의 비율 q 와 옆으로 벌어진 거리 d 를 자리로 바꾼다. 꺾이는 곳에서 줄이 끊기지 않게 모서리의 방향을 섞는다
  line(p) {
    const n = p.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const len = S[n - 1] || 1, sg = i => V3.norm([p[i + 1][0] - p[i][0], 0, p[i + 1][1] - p[i][1]]);
    const N = p.map((_, i) => { const a = sg(Math.max(0, i - 1)), b = sg(Math.min(n - 2, i)), m = V3.norm(V3.add(a, b)), k = 1 / Math.max(.5, V3.dot(m, b)); return [-m[2] * k, m[0] * k]; });
    return { len, at: (q, d = 0) => { const s = clamp(q, 0, 1) * len; let i = 0; while (i < n - 2 && s > S[i + 1]) i++; const t = (s - S[i]) / ((S[i + 1] - S[i]) || 1), nx = lerp(N[i][0], N[i + 1][0], t), ny = lerp(N[i][1], N[i + 1][1], t); return [lerp(p[i][0], p[i + 1][0], t) + nx * d, lerp(p[i][1], p[i + 1][1], t) + ny * d]; }, dir: q => { const s = clamp(q, 0, 1) * len; let i = 0; while (i < n - 2 && s > S[i + 1]) i++; const f = sg(i); return Math.atan2(f[2], f[0]); } };
  }
  batch(k, c, lod, cast) { const B = this.R.batch(Obst.pm[k], true); B.c = c; if (lod) B.lod = lod; B.cast = cast ? 1 : 0; B.near = 1; return B; }
  // 엔진이 비워 둔 마디인가(길, 늪, 물, 남은 비율). 철조망은 3m 마디 i, 지뢰밭은 선 위의 비율 q 로 묻는다. 자리와 마디는 js/obs.js 의 obsBare 와 같아야 한다
  bare(e, sim, q) { const g = sim.obsGeo && sim.obsGeo().L.find(v => v.o.id === e.o.id); return !!g && sim.obsBare(g, q * e.g.len); }
  build(o, vs, sim) {
    const R = this.R, g = this.line(o.p), e = { o, g, k: o.k, mask: -1, B: [], S: [], seed: Math.round(o.p[0][0] * 7 + o.p[0][1] * 3) }, rows = Math.max(1, o.n || 1); e.dep = o.w || (o.k === 'wire' ? rows * 3 : o.k === 'ditch' ? 8 : 20);
    const ball = (q0, q1, far = 0) => { const a = g.at(q0), b = g.at(q1), m = g.at((q0 + q1) / 2), r = Math.max(Math.hypot(a[0] - m[0], a[1] - m[1]), Math.hypot(b[0] - m[0], b[1] - m[1])) + e.dep * .6 + 3; return [m[0], R.hf(m[0], m[1]) + 1, m[1], r, far]; };
    if (o.k === 'wire') {
      const nb = Math.max(1, Math.ceil(g.len / 3 - .1)), K = 16; e.nb = nb; e.rows = rows; e.st = e.dep / rows; e.sq = i => i >= nb ? 1 : i * 3 / g.len; e.lf = o.left; e.br = Array.from({ length: nb }, (_, i) => this.bare(e, sim, (e.sq(i) + e.sq(i + 1)) / 2)); for (let s = 0; s <= g.len; s += 1.5) if (!e.br[Math.min(nb - 1, s / 3 | 0)]) for (let d = -e.dep / 2 - .5; d <= e.dep / 2 + .5; d += 1.5) { const [x, y] = g.at(s / g.len, d); this.mw.set((x >> 1) * 8192 + (y >> 1), e); } this.W.tf?.clear();
      for (let i = 0; i < nb; i += K) { const j = Math.min(nb, i + K), c = ball(e.sq(i), e.sq(j)), q = { i, j, m: -1, b: {} }; for (const [k, lod, cast] of [['post', [0, 40, 0], 1], ['bay0', [0, 40, 0]], ['bay1', [0, 40, 0]], ['postM', [40, 130, 0], 1], ['bayM', [40, 130, 0]], ['far', [130, 1e9, 130]]]) e.B.push(q.b[k] = this.batch(k, c, lod, cast)); q.c = c; e.S.push(q); }
    } else if (o.k === 'at' || o.k === 'ap') { // 놓은 편은 글자 푯말, 알아낸 편은 붉은 깃발
      const own = vs === -1 || vs === o.s, n = Math.max(1, Math.round(g.len / (own ? 22 : 12))), K = own ? 3 : 8;
      for (let j = 0; j <= n; j += K) { const c = ball(j / n, Math.min(1, (j + K - 1) / n), 300), Bs = own ? [this.batch(o.s === GE ? 'signD' : 'signR', c, [0, 50, 0], 1), this.batch('sign0', c, [50, 1e9, 50])] : [this.batch('pen', c, null, 1)]; e.B.push(...Bs);
        for (const s of [-1, 1]) for (let i = j; i < Math.min(n + 1, j + K); i++) { const q = i / n, [x, y] = g.at(q, s * (e.dep / 2 + .8)); if (this.wet(x, y) || this.bare(e, sim, q)) continue; for (const B of Bs) R.putYaw(B, x, R.hf(x, y), y, g.dir(q) + s * Math.PI / 2 + (hash2(i, s + 2, e.seed) - .5) * .5, 1, own ? [1, 1, 1, 0] : [.75, .12, .09, 0]); } }
    }
    return e;
  }
  // 철조망을 친 띠의 풀은 밟혀 짧다. 낮은 줄이 풀에 묻히지 않게 한다 (js/terrain.js 의 Turf)
  mown(x, y) { const e = this.mw.get((x >> 1) * 8192 + (y >> 1)); return e && !e.off; }
  wet(x, y) { const t = this.map.type(x, y); return t === T.WATER || t === T.BLDG || t === T.BRIDGE || t === T.ICE; }
  // 전차에 눌린 길인가. 낸 방법(by)이 없으면 폭으로 안다: 3m 는 궤도, 1.5m 는 손, 4m 는 폭약
  static flat(g) { return g.by ? g.by === 'tank' : Math.abs(g.w - 3) < .01; }
  // 철조망 한 토막을 다시 놓는다. A: 지금 열려 있는 길(b 가 있으면 그 비트의 줄만 끊겼다). 줄이 앞뒤로 흔들리는 폭은 15cm 다: 넘는 병사가 줄 사이(43cm)를 딛으므로 더 크면 발이 줄에 겹친다
  lay(e, q, A) {
    const R = this.R, g = e.g, W1 = [1, 1, 1, 0], hf = R.hf, wc = this.wc; for (const k in q.b) q.b[k].n = 0; for (const k of ['end', 'flat']) if (q.b[k]) q.b[k].n = 0;
    const need = k => q.b[k] || (e.B.push(q.b[k] = this.batch(k, q.c, [0, 130, 0], 0)), q.b[k]), P = (r, i) => { const w = i > 0 && i < e.nb, d = (r - (e.rows - 1) / 2) * e.st + (hash2(i, r * 5 + 1, e.seed) - .5) * .15, [x, y] = g.at(e.sq(i) + (w ? (hash2(i, r * 5 + 2, e.seed) - .5) * .66 / g.len : 0) , d); return [x, hf(x, y), y]; };
    const put = (k, a, b, s = 1) => { const d = V3.sub(b, a), l = Math.hypot(d[0], d[2]) || 1, t = this.map.type((a[0] + b[0]) / 2, (a[2] + b[2]) / 2); R.put(q.b[k] || need(k), a[0], a[1], a[2], d, [0, s, 0], [-d[2] / l, 0, d[0] / l], 1, t === T.PLOW || t === T.ROAD || t === T.PAVED || t === T.RUBBLE || t === T.DITCH ? wc : this.wg); };
    for (let r = 0; r < e.rows; r++) for (let i = q.i; i < q.j; i++) {
      const a = P(r, i), b = P(r, i + 1), L = [e.sq(i) * g.len, e.sq(i + 1) * g.len], wa = this.wet(a[0], a[2]), wb = this.wet(b[0], b[2]), yaw = Math.atan2(b[2] - a[2], b[0] - a[0]), G = A.filter(v => (v.b === undefined || v.b >> r & 1) && v.q * g.len + v.w / 2 > L[0] && v.q * g.len - v.w / 2 < L[1]), sz = .94 + .12 * hash2(i, r * 5 + 3, e.seed);
      const inA = G.some(v => Math.abs(v.q * g.len - L[0]) < v.w / 2), stake = (p, i2) => { const s = .94 + .12 * hash2(i2, r * 5 + 3, e.seed); for (const k of ['post', 'postM']) R.putYaw(q.b[k], ...p, yaw, s, W1); };
      if (e.br[i]) { if (i && !e.br[i - 1] && !wa && !inA) stake(a, i); continue; }
      if (!wa && !inA) stake(a, i); if (i === e.nb - 1 && !wb && !G.some(v => Math.abs(v.q * g.len - L[1]) < v.w / 2)) stake(b, i + 1); if (wa || wb) continue;
      if (!G.length) { const f = hash2(i, r * 5 + 4, e.seed), k = f < .5 ? 'bay0' : 'bay1'; f % .5 < .25 ? put(k, a, b, sz) : put(k, b, a, sz); put('bayM', a, b, sz); put('far', a, b, sz); continue; }
      // 길이 걸친 칸: 남은 쪽은 말뚝에서 늘어진 끝으로, 눌린 길에는 납작한 줄을 깐다
      const mix = t => { const x = lerp(a[0], b[0], t), y = lerp(a[2], b[2], t); return [x, hf(x, y), y]; }, l = L[1] - L[0], lo = Math.max(0, Math.min(...G.map(v => v.q * g.len - v.w / 2 - L[0])) / l), hi = Math.min(1, Math.max(...G.map(v => v.q * g.len + v.w / 2 - L[0])) / l);
      if (lo > .06) put('end', a, mix(lo)); if (hi < .94) put('end', b, mix(hi)); for (const v of G) if (Obst.flat(v)) put('flat', mix(Math.max(0, (v.q * g.len - v.w / 2 - L[0]) / l)), mix(Math.min(1, (v.q * g.len + v.w / 2 - L[0]) / l)), hash2(i, r, 9) < .5 ? .8 : 1.2);
    }
  }
  // 언제 끊겼는가. 엔진은 한 턴을 먼저 다 셈하므로, 적힌 것을 그대로 그리면 줄이 미리 끊겨 보인다. o.sc 와 o.wk 에는 시각이 없어 여기서 적어 둔다(엔진이 적어 주면 그것을 쓴다)
  // 끊은 포탄의 구덩이(sim.craters)에 시각이 있으면 그것을, 없으면 처음 본 때의 엔진 시각을 쓴다. 가위는 낸 편만 알아야 하므로 일하는 부대로 편을 가리고, 모르면 그리지 않는다
  note(sim) {
    for (const o of sim.obs || []) {
      if (!o.p || !o.sc && !o.wk && !this.wk.has(o.id)) continue; let g = null; const geo = () => g || (g = sim.obsGeo().L.find(v => v.o.id === o.id));
      for (const c of o.sc || []) if (!this.ts.has(c)) { let t = c[3]; if (t === undefined && geo()) { t = sim.t; const C = sim.craters || []; for (let i = C.length - 1; i >= 0; i--) { const h = C[i], b = Math.abs(h.x - o.p[0][0]) < g.len + 9 && sim.obsLoc(g, h.x, h.y); if (b && Math.abs(b.q - c[0]) < .011 && Math.abs(b.v) < o.w / 2 + c[1]) { t = h.t; break; } } } this.ts.set(c, t); }
      let W = this.wk.get(o.id); if (!W) this.wk.set(o.id, W = []);
      for (const w of o.wk || []) {
        let e = W.find(v => v.w === w); if (!e) W.push(e = { w, q: w.q, sd: w.sd, s: w.s, H: [], f: 0 }); const L = v => Math.abs(v - w.q) * (geo() ? g.len : 1) < 2.5, u = e.s === undefined || w.f !== e.f ? sim.units.find(v => v.br && v.br.id === o.id && v.br.q === w.q) : null;
        if (e.s === undefined) { const v = u || sim.units.find(v => v.orders.some(d => d.ob === o.id && d.sd === w.sd && L(d.q))); if (v) e.s = v.s; } // 불러온 저장에서는 명령으로 안다
        if (w.f !== e.f && (o.k === 'wire' || w.f - e.f > .2)) { const l = e.H.length ? e.H[e.H.length - 1][0] : 0; e.H.push([Math.max(l, u && u.br.by === 'cut' ? sim.t - u.br.t : sim.t), e.f = w.f]); }
      }
      for (const e of W) if (e.end === undefined && !(o.wk || []).includes(e.w)) { const G = o.gap.find(v => Math.abs(v.q - e.q) < 2e-4); e.end = G ? G.t ?? 0 : sim.t; }
    }
  }
  // 그 시각까지 한 만큼. 길이 다 났으면 gap 이 대신 그린다
  done(e, tm) { if (e.end <= tm) return 0; let f = 0; for (const [t, v] of e.H) if (!(t > tm)) f = v; return f; }
  // 낸 길의 노란 깃발(위험을 알리는 붉은 깃발과 가른다). 지뢰밭은 길을 따라 5m 마다 한 쌍, 철조망은 앞뒤에 한 쌍씩
  // 손으로 지뢰를 치운 길에는 깃발을 잇는 끈과 캐낸 지뢰를 더한다. 치우다 만 길(v0..v1)은 튼 데까지만
  flags(e, A) {
    const R = this.R, g = e.g; for (const k of ['fl', 'tp', 'lm']) if (e[k]) e[k].n = 0; if (e.k !== 'wire' && e.k !== 'at' && e.k !== 'ap') return; const wire = e.k === 'wire', m = g.at(.5), C = far => [m[0], R.hf(m[0], m[1]), m[1], g.len / 2 + e.dep, far], need = (k, n, far, cast) => { if (!e[k]) { e.B.push(e[k] = this.batch(n, C(far), null, cast)); } return e[k]; };
    for (const v of A) { if (Obst.flat(v) || v.by === 'shell' || wire && v.b !== undefined) continue; const D = e.dep / 2 + (wire ? .3 : 0), v0 = v.v0 ?? -D, v1 = v.v1 ?? D, n = wire ? 1 : Math.max(1, Math.round(Math.abs(v1 - v0) / 5)), c = [.88, .66, .08, 0], hand = !wire && v.by !== 'blast', tc = R.env.snow ? [.30, .24, .19, 0] : [.80, .77, .66, 0];
      for (const s of [-1, 1]) { let a = null; for (let i = 0; i <= n; i++) { const [x, y] = g.at(v.q + s * (v.w / 2 + .15) / g.len, lerp(v0, v1, i / n)), b = [x, R.hf(x, y), y]; R.putYaw(need('fl', 'pen', 420, 1), ...b, g.dir(v.q) + .6 + hash2(i, s + 3, e.seed), 1, c);
        if (hand && a) { const d = V3.sub(b, a), l = Math.hypot(d[0], d[2]) || 1; R.put(need('tp', 'tape', 160), a[0], a[1], a[2], d, [0, 1, 0], [-d[2] / l, 0, d[0] / l], 1, tc); if ((i + s) & 1) { const [X, Y] = g.at(v.q + s * (v.w / 2 + .6) / g.len, lerp(v0, v1, (i - .5) / n)); R.putYaw(need('lm', e.k === 'at' ? 'liftT' : 'liftA', 90, 1), X, R.hf(X, Y), Y, hash2(i, s, e.seed) * TAU, 1, [1, 1, 1, 0]); } } a = b; } } }
  }
  // 폭약으로 무너뜨린 대전차호의 둑. 화면의 땅 높이(R.hf)도 함께 메워 병사와 차가 그 위로 지난다
  ditch(e, A) {
    const R = this.R; this.ramps = this.ramps.filter(q => q.e !== e); if (e.rb) { R.drop(e.rb); e.B.splice(e.B.indexOf(e.rb), 1); e.rb = null; } this.fill(); if (!A.length) return; const H = e.dep / 2 + 1.5, b = new MB();
    const N = A.map(v => { const [x, y] = e.g.at(v.q), a = e.g.dir(v.q), c = Math.cos(a), s = Math.sin(a), at = (u, w) => [x + c * u - s * w, y + s * u + c * w], h = q => R.hf(...at(0, q)); return { e, x, y, c, s, H, w: v.w, h0: h(-H), h1: h(H), at }; }); this.ramps.push(...N); this.fill();
    for (const q of N) { const U = q.w / 2 + 3, nu = 14, nw = 14, V = (i, j) => { const u = (i / nu * 2 - 1) * U, w = (j / nw * 2 - 1) * H, [x, y] = q.at(u, w), edge = Math.max(Math.abs(u) / U, Math.abs(w) / H); return [x, R.hf(x, y) + (edge > .99 ? -.06 : .05 + .05 * hash2(i, j, 5)), y]; };
      const G = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nw; j++) G.push(V(i, j)); const at = (i, j) => G[clamp(i, 0, nu) * (nw + 1) + clamp(j, 0, nw)], nr = (i, j) => { const n = V3.norm(V3.cross(V3.sub(at(i, j + 1), at(i, j - 1)), V3.sub(at(i + 1, j), at(i - 1, j)))); return n[1] < 0 ? V3.mul(n, -1) : n; }, col = R.env.snow ? [.42, .35, .28] : [.40, .27, .17];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) b.vtx(at(i + a, j + c), nr(i + a, j + c), V3.mul(col, .85 + .3 * hash2(i + a, j + c, 8)), MT.DIRT);
      for (let i = 0; i < 26; i++) { const u = (hash2(i, 1, 3) - .5) * 2 * (q.w / 2 + 2), w = (hash2(i, 2, 3) - .5) * 1.7 * H, [x, y] = q.at(u, w), z = .06 + .2 * hash2(i, 3, 3) ** 2; b.ell([x, R.hf(x, y) + .05 + z * .3, y], [z * 1.2, z * .7, z], 6, V3.mul(col, .8 + .3 * hash2(i, 4, 3)), MT.DIRT); } }
    const m = e.g.at(.5), B = R.batch(R.mesh(b.v), true); B.own = 1; B.c = [m[0], R.hf(m[0], m[1]), m[1], e.g.len / 2 + H + 6, 0]; R.put(B, 0, 0, 0, [1, 0, 0], [0, 1, 0], [0, 0, 1], 1, [1, 1, 1, 0]); e.B.push(e.rb = B);
  }
  fill() { const L = this.ramps; this.R.fill = L.length ? (x, y, h) => { for (const q of L) { const dx = x - q.x, dy = y - q.y, u = Math.abs(dx * q.c + dy * q.s), w = dy * q.c - dx * q.s; if (u > q.w / 2 + 3 || Math.abs(w) > q.H) continue; const t = (w / q.H + 1) / 2, top = lerp(q.h0, q.h1, t) - .55 * Math.sin(t * Math.PI); if (top > h) h = lerp(top, h, smooth(q.w / 2, q.w / 2 + 3, u)); } return h; } : null; }
  // vs: 보는 편. -1 은 모두(시연, 모두 보기)
  update(sim, tm, vs) {
    const L = vs === -1 ? sim.obs : sim.obsFor ? sim.obsFor(vs) : null, seen = new Set(); this.pops.length = 0; if (this.vs !== vs) { this.reset(); this.vs = vs; } if (sim.obs) this.note(sim);
    for (const o of L || []) {
      if (!o.p || o.p.length < 2 || vs !== -1 && o.s !== vs && o.kt > tm) continue; seen.add(o.id); let e = this.L.get(o.id); if (!e) this.L.set(o.id, e = this.build(o, vs, sim)); e.o = o; if (e.off) { e.off = 0; for (const B of e.B) B.hide = 0; if (e.k === 'wire') this.W.tf?.clear(); }
      if (o.pop && o.k === 'ap') for (const p of o.pop) if (!(p[2] > tm)) this.pops.push([p[0], p[1], .5]); // 대전차 지뢰의 구덩이는 엔진의 탄흔(sim.craters)이 그린다
      const G = o.gap || []; let m = 1; if (e.lf !== o.left && e.br) { e.lf = o.left; e.br = e.br.map((_, i) => this.bare(e, sim, (e.sq(i) + e.sq(i + 1)) / 2)); e.mask = -1; for (const q of e.S) q.m = -1; } for (let i = 0; i < G.length; i++) if (!(G[i].t > tm)) m = Math.imul(m, 31) + i + 7 | 0;
      const wire = o.k === 'wire', P = []; if (wire && o.sc) for (let i = 0; i < o.sc.length; i++) { const c = o.sc[i]; if (this.ts.get(c) > tm) continue; m = Math.imul(m, 31) + c[0] * 100 + c[2] | 0; P.push({ q: c[0] / e.g.len, w: c[1], b: c[2], by: 'shell' }); } // 포탄에 끊긴 줄은 누구에게나 보인다
      for (const w of this.wk.get(o.id) || []) { if (vs !== -1 && w.s !== vs) continue; const f = this.done(w, tm); if (!f) continue; m = Math.imul(m, 31) + f * 100 + w.q * 9999 | 0; if (!wire) { P.push({ q: w.q, w: o.k === 'at' ? 4 : 1.5, by: 'cut', v0: w.sd * e.dep / 2, v1: w.sd * (e.dep / 2 - f) }); continue; } let b = 0; for (let i = 0; i < f; i++) b |= 1 << (w.sd > 0 ? e.rows - 1 - i : i); P.push({ q: w.q, w: 1.5, b, by: 'cut' }); }
      if (m === e.mask) continue; e.mask = m; const A = G.filter(v => !(v.t > tm)).concat(P);
      for (const q of e.S) { const a = e.sq(q.i) * e.g.len, b = e.sq(q.j) * e.g.len, V = A.filter(v => v.q * e.g.len + v.w / 2 > a && v.q * e.g.len - v.w / 2 < b), k = V.map(v => v.q + ',' + v.w + ',' + (v.b ?? '')).join(); if (q.m !== k) { q.m = k; this.lay(e, q, V); } } this.flags(e, A); if (e.k === 'ditch') this.ditch(e, A);
    }
    for (const [id, e] of this.L) if (!seen.has(id) && !e.off) { e.off = 1; for (const B of e.B) B.hide = 1; if (e.k === 'wire') this.W.tf?.clear(); }
  }
  reset() { for (const e of this.L.values()) for (const B of e.B) { const R = this.R, i = R.stat.indexOf(B); if (i >= 0) R.stat.splice(i, 1); R.gl.deleteVertexArray(B.vao); R.gl.deleteBuffer(B.ib); if (B.own) R.gl.deleteBuffer(B.m.b); } this.L.clear(); if (this.mw.size) this.W.tf?.clear(); this.mw.clear(); this.ramps = []; this.R.fill = null; }
}
