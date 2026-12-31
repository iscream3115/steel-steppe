'use strict';
// 장면 구성(지면 텍스처, 식생, 건물, 유닛)과 시각효과
function envFor(c) {
  const w = c.weather, win = c.season === 'winter', L = WEATHER[w].light, dawn = w === 'dawn', ngt = w === 'night', dull = !['clear', 'dawn'].includes(w);
  const fogC = ngt ? [.035, .045, .075] : dawn ? [.75, .62, .55] : win ? [.72, .77, .82] : dull ? [.6, .64, .66] : [.70, .78, .84];
  return {
    kind: w, sun: V3.norm(dawn ? [.75, .28, .35] : ngt ? [-.4, .7, -.3] : win ? [-.6, .45, .5] : [-.5, .8, .45]),
    sunC: ngt ? [.13, .17, .28] : dawn ? [1.06, .75, .5] : dull ? [.42, .42, .41] : win ? [.88, .84, .76] : [1.05, .98, .84],
    amb: ngt ? [.15, .19, .3] : dawn ? [.40, .45, .57] : dull ? [.62, .65, .68] : win ? [.52, .58, .68] : [.46, .51, .57],
    fogC, top: ngt ? [.01, .015, .04] : dawn ? [.24, .36, .57] : dull ? [.5, .55, .6] : win ? [.42, .56, .74] : [.25, .45, .74],
    fog: { clear: .00055, overcast: .0008, rain: .0018, snow: .0024, fog: .0062, dawn: .0014, night: .0022 }[w], cloud: { clear: .38, dawn: .5, night: .4 }[w] || .88,
    cs: { clear: .62, dawn: .4 }[w] || 0, warm: dull ? .2 : 1, soft: dull ? .09 : .028, // 구름 그림자의 짙기, 해 쪽 둘레빛의 온기, 해의 겉보기 크기
    snow: win ? 1 : 0, wet: WEATHER[w].rain ? 1 : c.season === 'autumn' ? .35 : 0,
    base: win ? [.84, .87, .91] : c.season === 'autumn' ? [.38, .35, .23] : c.season === 'spring' ? [.35, .37, .23] : [.35, .365, .24],
  };
}
function groundTexture(map, env) {
  const p = map.p, win = p.season === 'winter', S = Math.min(4096, Math.max(map.W, map.H) * 4) / Math.max(map.W, map.H), W = Math.round(map.W * S), H = Math.round(map.H * S);
  const s = document.createElement('canvas'); s.width = map.W; s.height = map.H; const g = s.getContext('2d'), im = g.createImageData(map.W, map.H), b = env.base;
  const col = win ? { [T.FOREST]: [.62, .64, .64], [T.BRUSH]: [.76, .78, .8], [T.RUBBLE]: [.6, .58, .57], [T.BLDG]: [.62, .6, .58], [T.PLOW]: [.76, .76, .78], [T.DITCH]: [.45, .4, .36], [T.RAIL]: [.6, .59, .58] }
    : { [T.FOREST]: [.26, .29, .165], [T.BRUSH]: [.31, .35, .17], [T.WHEAT]: [.66, .55, .27], [T.PLOW]: [.315, .25, .185], [T.TALL]: V3.mul(b, 1.12), [T.MARSH]: [.27, .30, .18], [T.RUBBLE]: [.38, .34, .3], [T.BLDG]: [.37, .33, .26], [T.ORCHARD]: [.35, .41, .19], [T.WATER]: [.25, .23, .17], [T.BRIDGE]: [.3, .27, .2], [T.DITCH]: [.25, .19, .13], [T.RAIL]: [.36, .33, .29] };
  Terra.cells(map, (i, t, x, y, q) => { const c = map.tint && [T.WHEAT, T.PLOW, T.TALL, T.GRASS].includes(t) && map.tint.get(q) || col[t] || b, m = .93 + .14 * vnoise(x / 26, y / 26, 71); for (let k = 0; k < 3; k++) im.data[i * 4 + k] = clamp(c[k] * m * 255, 0, 255); im.data[i * 4 + 3] = 255; });
  g.putImageData(im, 0, 0);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c0 = cv.getContext('2d'); let c = c0; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(s, 0, 0, W, H); c.scale(S, S);
  const raw = document.createElement('canvas'); raw.width = W; raw.height = H; const c2 = raw.getContext('2d'); c2.drawImage(cv, 0, 0); c2.scale(S, S); // 길을 뺀 그림. 화면의 길은 셰이더가 그리고, 길이 든 그림은 미니맵이 쓴다
  const line = (pts, w, st, a, off = 0) => { c.globalAlpha = a; c.strokeStyle = st; c.lineWidth = w; c.beginPath(); pts.forEach((q, i) => { const n = pts[Math.min(i + 1, pts.length - 1)], m = pts[Math.max(i - 1, 0)], d = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1, x = q[0] - (n[1] - m[1]) / d * off, y = q[1] + (n[0] - m[0]) / d * off; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
  c.lineJoin = 'round';
  for (const r of map.roads) { const pv = r.ty === T.PAVED; line(r.pts, r.w + 3.5, win ? '#a7a7a4' : '#5b4c33', .45); line(r.pts, r.w, pv ? (win ? '#8a8a8a' : '#6b675f') : win ? '#9a948a' : p.season === 'autumn' ? '#4a3826' : '#8a7350', .92); if (!pv) { for (const o of [-1.05, 1.05]) line(r.pts, .75, p.season === 'autumn' ? '#22180f' : win ? '#6f675c' : '#59482f', .6, o); } else { c.globalAlpha = .12; c.fillStyle = '#000'; } }
  if (map.line) for (c of [c0, c2]) { c.lineJoin = 'round'; const L = map.line, pts = []; for (let y = L.rail ? 0 : L.y0; y <= (L.rail ? map.H : L.y1); y += 4) if (L.rail || Math.abs(y - L.gy) > 8) pts.push([L.x(y), y]); else if (pts.length && pts[pts.length - 1]) pts.push(null); const S2 = []; let q = []; for (const o of pts) if (o) q.push(o); else { S2.push(q); q = []; } S2.push(q); for (const g of S2) if (g.length > 1) if (L.rail) { line(g, 6.5, win ? '#8f8c88' : '#6b6358', .7); line(g, 3.6, win ? '#77736e' : '#57504a', .9); } else { line(g, 13, win ? '#8b7a68' : '#6d5236', .75); line(g, 7.5, '#3c2a1b', .9); line(g, 2.6, '#261a11', .9); } }
  cv.raw = raw; return cv;
}

// 정밀 모델의 전차장 해치 [x, z, 반지름] (포탑 축 기준)
const HATCH = { t60: [.055, -.177, .28, .445] }; // [x, z, 반지름, 높이]. 높이는 해치 위로 손잡이가 솟은 모델에만 적는다
class World {
  static LO = 110; // 이보다 멀리 보이는 병사는 단순한 모형으로 그린다 (m, 배율을 셈한 거리)
  constructor(R) { this.R = R; this.hitB = {}; this.saH = {}; this.dynB = {}; this.L = {}; this.po = {}; this.rel = {}; this.tro = {}; this.tub = {}; this.muz = {}; this.odo = {}; this.mk = new Set(); this.men = new Map(); this.shots = {}; this.thr = {}; this.grz = {}; this.mzl = {}; this.mot = {}; this.fst = {}; this.blast = []; this.it = 0; this.ltm = 0; this.lrt = 0; this.fr = 0; }
  // 필요할 때 한 번 만들어 두는 인스턴스 배치
  lazy(k, f) { let B = this.L[k]; if (!B) { B = this.L[k] = this.R.batch(this.R.mesh(f())); B.k = k; B.f = f; } return B; }
  // 먼 병사의 부위, 총, 머리쓰개는 단순한 모형으로 바꿔 그린다
  low(B) { if (B.lo) return B.lo; const k = B.k; if (!k || !'PWH'.includes(k[0])) return B.lo = B; const g = k[0] === 'W'; return B.lo = this.R.batch(this.R.mesh(lowMesh(B.f(), g || k.startsWith('Pfoot') ? 0 : 1, g, k[0] === 'H' ? 2 : !/^P(u|f)arm|^P(thigh|shin|skirt)/.test(k)))); }
  // 화면에 그릴 모델: 정밀 모델이 준비됐으면 그것을, 아니면 기본 모델을 거리에 맞춰 고른다
  veh(k, d, hiQ) { const e = Ext.get(k, this.R); return e ? e.lod[d > 65 * hiQ ? 1 : 0] : this.vehicle(k, d > 130 * hiQ ? 1 : 0); }
  vehicle(k, lo) { const id = 'V' + k + lo; return this.L[id] || (this.L[id] = (() => { const m = lo ? buildVehicle(UNITS[k], lo) : vehModel(k), R = this.R; return { h: R.batch(R.mesh(m.h)), t: R.batch(R.mesh(m.t)), piv: m.piv, mz: m.mz }; })()); }
  setup(sim) {
    const R = this.R, map = sim.map, c = sim.cfg, env = envFor(c); this.sim = sim; this.env = env; this.map = map; this.tix = {}; this.nfell = new Map(); const fm = [...(sim._dg ? sim._dg.keys() : []), ...sim.fell.map(f => f[0])].map(k => [k, map.t[k]]); for (const [k, t] of sim._dg || []) map.t[k] = t; /* 자료로 놓은 대전차호의 칸은 싸움을 시작할 때 바뀐다. 불러온 저장도 바뀌기 전의 땅으로 칠하고, 호는 js/trench.js 가 판다 */ for (const f of sim.fell) map.t[f[0]] = f[1] === 2 ? T.ORCHARD : T.FOREST; // 나무를 모두 세운 처음 모습으로 만들고, 쓰러진 것은 시각에 맞춰 felled 가 그린다
    this.rel = {}; this.tro = {}; this.tub = {}; this.muz = {}; this.odo = {}; this.men.clear(); this.shots = {}; this.thr = {}; this.grz = {}; this.mzl = {}; this.mot = {}; this.fst = {}; this.blast = []; this.mk.clear(); if (this.tf) this.tf.clear(); for (const i in this.hitB) for (const b of this.hitB[i].b) if (b) R.drop(b); this.hitB = {}; this.saH = {}; HitDecal.cache.clear();
    R.clearStatic(); this.tex = groundTexture(map, env); R.setMap(map, this.tex, env);
    if (this.season !== c.season) { this.season = c.season; R.atlas(leafAtlas(c.season), 'leafT'); const P = buildProps(c.season); this.pm = {}; for (const k in P) this.pm[k] = R.mesh(P[k]); for (const k of IMP.K) this.pm[k].arr = P[k]; R.grove.bake(this.pm); for (const k of IMP.K) delete this.pm[k].arr; for (const k of ['tracer', 'flag', 'crater', 'grass', 'flower', 'hole', 'hole2', 'table', 'decT', 'decS', ...IMP.K, ...IMP.K.map(k => k + 'L').filter(k => this.pm[k])]) { if (this.dynB[k]) R.dyn.splice(R.dyn.indexOf(this.dynB[k]), 1); this.dynB[k] = R.batch(this.pm[k]); } const D = this.dynB; D.tracer.cast = D.grass.cast = D.flower.cast = D.crater.cast = 0; D.decT.dec = D.decS.dec = 1; D.grass.keep = D.flower.keep = D.decT.keep = 1; }
    this.bc = new Int16Array(map.nx * map.ny).fill(-1); for (const b of map.bld) for (let j = b.j; j < b.j + b.h; j++) for (let i = b.i; i < b.i + b.w; i++) this.bc[j * map.nx + i] = b.id; this.cox = {}; this.bow = {}; this.cut = {}; this.aim = {};
    for (const k of ['grass', 'flower', 'decT']) this.dynB[k].n = 0;
    // 식생은 구역별로 묶어 화면 밖 구역을 건너뛴다
    const B = {}, CH = 128, st = (k, x = 0, y = 0, far = 0, lod = null) => { const a = Math.floor(x / CH), b = Math.floor(y / CH), id = k + (lod ? '*' : '') + a + ',' + b; if (B[id]) return B[id]; const q = B[id] = R.batch(this.pm[k], true); q.c = [(a + .5) * CH, R.hf((a + .5) * CH, (b + .5) * CH) + 5, (b + .5) * CH, CH * .75 + 22, far]; q.lod = lod; return q; }, s = c.seed, winter = c.season === 'winter';
    R.grove.reset(); const BN = [0, 170], BF = [170, 1e9, 0]; // [가까운 끝, 먼 끝, 먼 그림자에서의 가까운 끝]. 덤불은 멀면 간단한 모형으로 바꿔 그린다. 나무는 js/scene.js 의 Grove 가 맡는다
    const tint = (i, k) => { const q = .82 + .36 * hash2(i, k, s); return [q * (.95 + .1 * hash2(i, k + 1, s)), q, q * .97, 5]; };
    const tree = (x, y, q, out = 0) => { const con = c.theme === 'forest' || winter ? .72 : c.theme === 'marsh' ? .35 : .25, n = fbm(x / 60, y / 60, s + 500), k = n * .7 + hash2(q, 9, s) * .5 < con ? 'fir' : hash2(q, 8, s) < .4 ? 'birch' : 'oak'; const z = .7 + .55 * hash2(q, 7, s); const p = [x, R.hf(x, y) - .1, y, hash2(q, 6, s) * TAU, z, tint(q, 5)]; return R.grove.add(k, p, out); };
    if (map.line?.rail) for (let y = 4; y < map.H; y += 8) { const L = map.line, x0 = L.x(y - 4), x1 = L.x(y + 4), xc = (x0 + x1) / 2, h0 = R.hf(x0, y - 4), h1 = R.hf(x1, y + 4), f = V3.norm([x1 - x0, h1 - h0, 8]), r = V3.norm(V3.cross(f, [0, 1, 0])); R.put(st('rail', xc, y), xc, (h0 + h1) / 2, y, f, V3.cross(r, f), r, 1, [1, 1, 1, 5]); }
    for (let j = 0; j < map.ny; j++) for (let i = 0; i < map.nx; i++) {
      const k = j * map.nx + i, t = map.t[k], rx = q => (i + hash2(k, q, s)) * CELL, ry = q => (j + hash2(k, q + 40, s)) * CELL, sc = q => .8 + .4 * hash2(k, q + 80, s), cx = (i + .5) * CELL, cy = (j + .5) * CELL;
      const pl = (n, m, far = 0) => { if (m === 'bush' && this.pm.bushL) { for (let q = 0; q < n; q++) { const x = rx(q), y = ry(q), p = [x, R.hf(x, y), y, hash2(k, q + 20, s) * TAU, sc(q), tint(k, q)]; R.putYaw(st('bush', cx, cy, 0, BN), ...p); R.putYaw(st('bushL', cx, cy, 0, BF), ...p); } return; } const b = st(m, cx, cy, far); if (far) b.near = 1; for (let q = 0; q < n; q++) { const x = rx(q), y = ry(q); R.putYaw(b, x, R.hf(x, y), y, hash2(k, q + 20, s) * TAU, sc(q), tint(k, q)); } };
      if (t === T.FOREST) { for (let q = 0; q < 2; q++) this.tix[k * 3 + q] = tree(rx(q), ry(q), k * 3 + q); if (hash2(k, 3, s) < .5) { pl(1, 'bush'); for (const b of [st('bush', cx, cy, 0, BN)].concat(this.pm.bushL ? [st('bushL', cx, cy, 0, BF)] : [])) this.tix[k * 3].B.push([b, b.n - 1]); } }
      else if (t === T.BRUSH) pl(3, 'bush'); else if (t === T.ORCHARD) this.tix[k * 3 + 2] = R.grove.add('fruit', [cx, R.hf(cx, cy), cy, k, sc(1), tint(k, 1)]);
      else if (t === T.WHEAT) pl(24, 'wheat', 420); else if (t === T.TALL) pl(10, 'tall', 380); else if (t === T.MARSH) pl(9, 'reed', 420);
      else if (t === T.RUBBLE) R.putYaw(st('rubble', cx, cy), cx, R.hf(cx, cy) - .1, cy, hash2(k, 2, s) * TAU, .85 + .3 * hash2(k, 1, s), tint(k, 1));
      else if (t === T.BRIDGE) R.putYaw(st('plank', cx, cy), cx, map.deck, cy, 0, 1, [1, 1, 1, 5]);
    }
    // 전장 밖: 땅 그림의 숲 자리에 먼 나무 모형을 심는다. 가까운 둘레만 조금 자세한 모형을 쓴다
    { const M = Terra.M - 40, st2 = 11; for (let j = 0, q = 0; j < (map.H + 2 * M) / st2; j++) for (let i = 0; i < (map.W + 2 * M) / st2; i++, q++) { const x = (i + hash2(q, 1, s)) * st2 - M, y = (j + hash2(q, 2, s)) * st2 - M, od = Math.max(-x, -y, x - map.W, y - map.H); if (od < 6 || hash2(q, 3, s) < od / 2200) continue; if (od > 24 ? Terra.wood(c, x, y) : fbm(x / 120, y / 120, s + 100) > .6) tree(x, y, q + 1e5, od); else if (hash2(q, 4, s) < .006) tree(x, y, q + 1e5, od); } }
    for (const b of map.bld) if (b.kind === 'wood' && hash2(b.id, 1, s) < .8) for (let e = 0; e < 4; e++) if (hash2(b.id, e + 2, s) < .5) { const a = e * Math.PI / 2, x = b.x + Math.cos(a) * (b.w * 4 + 4), y = b.y + Math.sin(a) * (b.h * 4 + 4); if (map.type(x, y) === T.GRASS || map.type(x, y) === T.TALL) R.putYaw(st('fence', x, y), x, R.hf(x, y), y, a + Math.PI / 2, 1, tint(b.id, e)); }
    if (c.range) for (const d of RANGE.M) for (let y = 12; y < map.H; y += 58) { const x = map.rx(d); if (map.type(x, y) !== T.BLDG) R.putYaw(st('mark', x, y), x, R.hf(x, y), y, 0, 1, [1, 1, 1, 5]); }
    this.houses = new Houses(R, map, s); this.obst = new Obst(this, map); this.trench = new Trench(this, map);
    for (const [k, t] of fm) map.t[k] = t;
    this.stRub = R.batch(this.pm.rubble, true); this.rubDone = {}; this.stRub0 = 0;
    for (const k of new Set(sim.units.filter(u => u.cls === 'veh').map(u => u.k))) { this.vehicle(k, 0); this.vehicle(k, 1); Ext.get(k, R); }
    for (const u of sim.units) if (u.cls === 'gun') Ext.get(UNITS[u.k].look, R);
  }
  tint(u) { const c = this.sim.cfg, w = c.season === 'winter' ? 2 : 0; return u.s === GE ? (c.y < 43.1 ? [.40, .43, .47, w] : [.74, .63, .41, w || 1]) : [.37, .45, .25, w]; }
  // 복장 번호: js/soldier.js 의 buildPart 참고. wr 는 병기고에서 골라 입힌 옷
  wear(s, crew) { const w = this.wr ?? (this.sim.cfg.season !== 'winter' ? 0 : s !== GE ? 1 : this.sim.cfg.y > 42.5 ? 3 : 2); return crew && w ? 1 : w; }
  stint(s) { const w = this.wear(s); return s === GE ? (w ? (w === 3 ? [.8, .82, .84, 0] : [.38, .42, .42, 0]) : [.36, .41, .35, 0]) : (w ? [.82, .83, .82, 0] : [.56, .49, .31, 0]); }
  htint(s, h) { if (h === 'panzer') return [.12, .125, .13, 0]; const w = this.wear(s); return h === 'stahl' ? (w === 3 ? [.78, .8, .82, 0] : [.27, .3, .27, 0]) : h === 'ssh' ? (w ? [.76, .78, .78, 0] : [.28, .33, .2, 0]) : h === 'ushanka' || h === 'tanker' ? [1, 1, 1, 0] : this.stint(s); }
  // 화포 한 문. 그 시각까지의 탄흔과 파손을 모형에 반영한다
  // 외부 모델 화포. h: 포가 방향, a: 포신 방향, fd: 다리를 접은 정도(0 펼침, 1 다 접음), od: 바퀴가 굴러간 거리
  putGunX(e, u, x, y, h, a, rec, D) {
    const R = this.R, G = e.gun, q = e.lod[Math.hypot(x - R.eye[0], y - R.eye[2]) * R.zk > 65 * (R.q > 0 ? 1 : .55) ? 1 : 0], { t, ns = 0, nw = 0, wr = 0, fd = 0, od = 0, L = [] } = D; let [f, n, r] = this.basis(x, y, h), y0 = R.hf(x, y); const w = wr ? .5 : EXT_LUM, T = [w, w, w, Ext.roll(t[3], od)], W1 = [1, 1, 1, 0];
    if (nw) { const k = nw * (wr ? .26 : .2), c = Math.cos(k), s = Math.sin(k), n2 = V3.add(V3.mul(n, c), V3.mul(r, s)); r = V3.sub(V3.mul(r, c), V3.mul(n, s)); n = n2; y0 -= .04; }
    let O = [x, y0, y]; const lf = .13 * smooth(0, .12, fd); if (lf) { const wy = gunWheel(UNITS[u.k].look), c = Math.cos(lf), s = Math.sin(lf), F = V3.sub(V3.mul(f, c), V3.mul(n, s)), N = V3.add(V3.mul(n, c), V3.mul(f, s)); O = V3.sub(V3.add(O, V3.mul(n, wy)), V3.mul(N, wy)); f = F; n = N; } // 다리를 들면 축을 중심으로 앞으로 기운다
    const at = p => V3.add(O, V3.add(V3.mul(f, p[0]), V3.add(V3.mul(n, p[1]), V3.mul(r, p[2] || 0)))), tn = (F, S, k) => { const c = Math.cos(k), s = Math.sin(k); return [V3.add(V3.mul(F, c), V3.mul(S, s)), V3.sub(V3.mul(S, c), V3.mul(F, s))]; }, put = (B, o, F, N, S) => B && R.put(B, ...o, F, N, S, 1, T);
    put(q.base, O, f, n, r); if (nw !== -1) put(q.whL, O, f, n, r); if (nw !== 1) put(q.whR, O, f, n, r);
    if (G.tr) for (const s of [-1, 1]) { const [F, S] = tn(f, r, s * fd * G.tr[3]); put(s < 0 ? q.trL : q.trR, at([G.tr[0], G.tr[1], G.tr[2] * s]), F, n, S); }
    const [F, S] = tn(f, r, angDiff(h, a)), o = at(e.piv); put(q.up, o, F, n, S); if (ns !== -1) put(q.shL, o, F, n, S); if (ns !== 1) put(q.shR, o, F, n, S);
    { let X = F, N = n; if (wr) { const c = Math.cos(.13), s = Math.sin(.13); X = V3.sub(V3.mul(F, c), V3.mul(n, s)); N = V3.add(V3.mul(n, c), V3.mul(F, s)); } put(q.tube, V3.sub(o, V3.mul(X, rec * (G.rec || .25))), X, N, S); }
    const H = L.filter(q => Math.sign(q.z) !== ns || !ns); if (H.length && G.sh) { const B = this.lazy(['XH', u.k, u.id, H.length, H[H.length - 1].t, ns].join('_'), () => { const b = new VB(); for (const q of H.slice(-12)) { const p = Ext.face(e, q.y - e.piv[1], q.z); if (!p) continue; const R0 = q.he ? clamp(q.c * .0022, .07, .2) : q.c * .00062, c = V3.add(p[0], V3.mul(p[1], .004)); b.lathe(c, p[1], [[0, R0], [.008, R0 * .92], [.009, .001]], q.he ? 9 : 12, q.he ? [.07, .065, .06] : [.02, .02, .02], 0, { cap: 0 }); if (!q.he) b.lathe(V3.sub(c, V3.mul(p[1], .003)), p[1], [[0, R0 * 1.7], [.006, R0 * 1.6], [.007, .001]], 12, [.42, .4, .37], 5, { cap: 0 }); } return b.v; }); if (B.m.n) R.put(B, ...o, F, n, S, 1, W1); }
    return V3.add(o, V3.add(V3.mul(F, e.mz), V3.mul(n, e.gy - e.piv[1]))); // 포구 자리
  }
  putGun(u, x, y, h, tm, rec, dk, s) {
    const R = this.R, d = UNITS[u.k], L = (u.ghl || []).filter(q => q.t <= tm && q.f && q.zn !== 'wheel'), G = u.gp || {}, wr = u.wk && !u.wk.ab && tm >= u.wk.t, ns = G.shield && G.shield <= tm ? (u.id & 1 ? 1 : -1) : 0, nw = (G.wheel && G.wheel <= tm || wr) && !d.big ? (u.id & 2 ? 1 : -1) : 0, plain = !L.length && !ns && !nw && !wr, fd = s && s.fold || 0;
    const ex = Ext.get(d.look, R); if (ex) return this.putGunX(ex, u, x, y, s ? s.h : h, h, rec, { t: this.tint(u), L, ns, nw, wr, fd, od: s ? this.gunOdo(u, s) : 0 });
    if (!d.big) { // 몸통, 다리, 바퀴를 따로 놓는다. 다리를 들면 축을 중심으로 앞으로 기운다
      const od = s ? this.gunOdo(u, s) : 0, k0 = d.look, wy = gunWheel(k0), lf = .13 * smooth(0, .12, fd), t = this.tint(u), o = plain ? { pt: 'b' } : { pt: 'b', h: L.slice(-12).map(q => [q.y, q.z, q.c, q.he]), ns, nw, wr }, key = plain ? k0 : [k0, u.id, L.length, ns, nw, wr ? 1 : 0, L.length ? L[L.length - 1].t : 0].join('_'); let [f, n, r] = this.basis(x, y, h), y0 = R.hf(x, y) - (nw ? .04 : 0);
      if (nw || wr) { const a = nw * (wr ? .26 : .2), c = Math.cos(a), s = Math.sin(a), n2 = V3.add(V3.mul(n, c), V3.mul(r, s)); r = V3.sub(V3.mul(r, c), V3.mul(n, s)); n = n2; } if (wr) for (let i = 0; i < 3; i++) t[i] *= .5;
      const ax = V3.add([x, y0, y], V3.mul(n, wy)), tn = (F, S, k) => { const c = Math.cos(k), s = Math.sin(k); return [V3.add(V3.mul(F, c), V3.mul(S, s)), V3.sub(V3.mul(S, c), V3.mul(F, s))]; };
      for (const s of [-1, 1]) if (nw !== s) { const [F, N] = tn(f, n, -od / wy); R.put(this.lazy('GW' + k0 + s, () => buildGun(k0, { pt: 'w', sd: s })), ...ax, F, N, r, 1, t); }
      const [F, N] = tn(f, n, -lf), O = V3.sub(ax, V3.mul(N, wy)), at = p => V3.add(O, V3.add(V3.mul(F, p[0]), V3.add(V3.mul(N, p[1]), V3.mul(r, p[2])))); R.put(this.lazy('GB' + key, () => buildGun(k0, o)), O[0] - F[0] * rec * .18, O[1] - F[1] * rec * .18, O[2] - F[2] * rec * .18, F, N, r, 1, t);
      for (const s of [-1, 1]) { const [Ft, Rt] = tn(F, r, BOXT[k0] ? 0 : s * .3 * smooth(.12, .88, fd)); R.put(this.lazy('GT' + k0 + s, () => buildGun(k0, { pt: 't', sd: s })), ...at([-.05, .46, s * .18]), Ft, N, Rt, 1, t); }
      if (!fd && !wr) R.put(this.lazy('GA' + k0, () => buildGun(k0, { pt: 'a' })), x, y0, y, f, n, r, 1, t); return;
    }
    const q = plain ? this.lazy('G' + d.look, () => buildGun(d.look)) : this.lazy(['G', d.look, u.id, L.length, ns, nw, wr ? 1 : 0, L.length ? L[L.length - 1].t : 0].join('_'), () => buildGun(d.look, { h: L.slice(-12).map(q => [q.y, q.z, q.c, q.he]), ns, nw, wr })); let [f, n, r] = this.basis(x, y, h); const t = this.tint(u);
    if (nw || wr) { const a = nw * (wr ? .26 : .2), c = Math.cos(a), s = Math.sin(a), n2 = V3.add(V3.mul(n, c), V3.mul(r, s)); r = V3.sub(V3.mul(r, c), V3.mul(n, s)); n = n2; }
    if (wr) for (let i = 0; i < 3; i++) t[i] *= .5; R.put(q, x - f[0] * rec * .18, R.hf(x, y) - (nw ? .04 : 0), y - f[2] * rec * .18, f, n, r, 1, t);
  }
  gunOdo(u, s) { const o = this.odo[u.id] || (this.odo[u.id] = { x: s.x, y: s.y, r: 0 }), dx = s.x - o.x, dy = s.y - o.y; if (Math.hypot(dx, dy) < 12) o.r += dx * Math.cos(s.h) + dy * Math.sin(s.h); o.x = s.x; o.y = s.y; return o.r; }
  // 탄흔 자국을 넓은 기울기에 맞춰 눕히고, 굽은 땅에 묻히지 않을 만큼만 띄운다
  lay(c) {
    const M = this.layC || (this.layC = new WeakMap()); let q = M.get(c); if (q) return q; const hf = this.R.hf, w = c.r * 2.75, e = w * .7, y = hf(c.x, c.y), gx = (hf(c.x + e, c.y) - hf(c.x - e, c.y)) / 2 / e, gy = (hf(c.x, c.y + e) - hf(c.x, c.y - e)) / 2 / e, n = V3.norm([-gx, 1, -gy]); let up = 0; for (let i = 0; i < 24; i++) { const a = i * TAU / 12, d = w * (i < 12 ? .45 : .85), X = Math.cos(a) * d, Y = Math.sin(a) * d; up = Math.max(up, hf(c.x + X, c.y + Y) - y - gx * X - gy * Y); }
    const f = V3.norm(V3.sub([Math.cos(c.x), 0, Math.sin(c.x)], V3.mul(n, n[0] * Math.cos(c.x) + n[2] * Math.sin(c.x)))); M.set(c, q = [V3.mul(f, w * 2), n, V3.mul(V3.cross(f, n), w * 2), .05 + Math.min(up, .7)]); return q;
  }
  basis(x, y, h, flat) { const R = this.R; let n = [0, 1, 0]; if (!flat) { const e = flat === 0 ? .9 : 2.2, H = flat === 0 ? R.hf : R.hg; n = V3.norm([-(H(x + e, y) - H(x - e, y)), 2 * e, -(H(x, y + e) - H(x, y - e))]); } let f = [Math.cos(h), 0, Math.sin(h)]; f = V3.norm(V3.sub(f, V3.mul(n, V3.dot(f, n)))); return [f, n, V3.cross(f, n)]; }
  // 병사 한 명의 부위들을 뿌리 좌표계(o, bs)에 놓는다. L: manParts 결과와 무기·모자 배치
  // lo: 단순한 모형. rec: 배치를 간직할 곳 { B 묶음들, d 자리를 뺀 배치 }
  putMan(L, s, o, bs, Q, tint, smg, lo, rec) {
    const win = this.wear(s, smg === 'crew'), [f, u, r] = bs;
    for (const [n, p, F, t] of L) { if (n === 'skirt' && win < 2) continue; let B = t === undefined ? this.lazy('P' + n + s + Q + win + (Q && n === 'pelvis' ? smg : smg === 'crew' && n === 'chest' ? 'c' : ''), () => buildPart(n, s, Q, win, smg)) : n; if (lo) B = this.low(B); const d = this.slot(B), i = B.n++ * 16, X = F[0], Y = F[1], Z = F[2], c = t || tint;
      for (let k = 0, j = i; k < 3; k++, j += 4) { const a = f[k], b = u[k], e = r[k]; d[j] = a * X[0] + b * X[1] + e * X[2]; d[j + 1] = a * Y[0] + b * Y[1] + e * Y[2]; d[j + 2] = a * Z[0] + b * Z[1] + e * Z[2]; const q = a * p[0] + b * p[1] + e * p[2]; d[j + 3] = o[k] + q; if (rec) rec.p.push(q); }
      d[i + 12] = c[0]; d[i + 13] = c[1]; d[i + 14] = c[2]; d[i + 15] = c[3]; if (rec) { rec.B.push(B); for (let k = 0; k < 16; k++) rec.d.push(d[i + k]); } }
  }
  slot(B) { if (B.n * 16 + 16 > B.d.length) { const q = new Float32Array(B.d.length * 2); q.set(B.d); B.d = q; } B.dirty = 1; return B.d; }
  // 간직한 배치를 자리만 바꿔 다시 적는다
  stamp(c, o) { const S = c.d, p = c.p, L = c.B; for (let n = 0, a = 0, b = 0; n < L.length; n++, a += 16, b += 3) { const B = L[n], i = B.n * 16; let d = B.d; if (i + 16 > d.length) d = this.slot(B); B.n++; B.dirty = 1; for (let k = 0; k < 16; k++) d[i + k] = S[a + k]; d[i + 3] = o[0] + p[b]; d[i + 7] = o[1] + p[b + 1]; d[i + 11] = o[2] + p[b + 2]; } }
  // 화면에서의 크기로 고쳐 본 거리. 확대하면 가까워진다
  seen(x, y, h) { const R = this.R, e = R.eye; return Math.hypot(x - e[0], h - e[1], y - e[2]) * R.zk / clamp(R.ch / 900, 1, 1.5) / (R.q > 0 ? 1 : .7); }
  every(d) { return d < 60 ? 1 : d < 130 ? 2 : d < 260 ? 4 : 7; } // 자세를 몇 프레임에 한 번 셈하는가
  // 이번 프레임에는 자세를 새로 셈하지 않는가. 병사마다 다른 프레임에 셈한다
  rests(m, tm, k) { return k > 1 && m.parts && m.J && m.tm >= 0 && tm >= m.tm && tm - m.tm < .5 && (this.fr + m.id) % k !== 0; }
  // 손에 드는 화기의 묶음들. 외부 모델이 있으면 그것을, 없거나 멀면 코드로 만든 것을 쓴다
  arm(w, Q, nm, near) { const e = Q && Ext.arm(w, this.R, near); return e ? w === 'k98s' ? [e, this.lazy('SCzf39', () => buildWeapon('zf39', 1))] : e.mag && !nm ? [e, e.mag] : [e] : [this.lazy('W' + w + Q + (nm ? 'n' : ''), () => buildWeapon(w, Q, nm))]; }
  outfit(J, s, w, hat, Q) { // 관절 → 부위 + 총 + 탄창 + 머리쓰개
    const L = manParts(J), W1 = [1, 1, 1, 7]; if (w && J.hold) { for (const B of this.arm(w, Q, J.nm, this.nr)) L.push([B, J.gr, J.wF, B.ext ? ARM_LUM : W1]); if (J.prop && Q) { const e = Ext.arm(w, this.R, this.nr), B = e && e.pm || this.lazy('MG' + w, () => buildMag(w)); L.push([B, J.prop, J.wF, B.ext ? ARM_LUM : W1]); } }
    if (J.bd) { const i = J.bd === 'arm' ? 3 : 7, th = this.wear(s) > 1 ? 1.18 : 1; L.push([this.lazy('BD' + J.bd + th, () => { const b = new MB(), r = (J.bd === 'arm' ? .069 : .112) * th, y = J.bd === 'arm' ? -.15 : -.2; b.tube([[0, y + .05, 0], [0, y, 0], [0, y - .05, 0]], [r * .97, r, r * .96], 10, [.78, .75, .68], MT.CLOTH); b.ell([r * .72, y, r * .5], [r * .36, .026, r * .5], 7, [.36, .04, .03], MT.CLOTH); return b.v; }), L[i][1], L[i][2], W1]); } // 붕대
    if (J.gren) L.push([this.lazy('GR' + s, () => { const b = new MB(); if (s === GE) { b.tube([[0, -.1, 0], [0, .13, 0]], .012, 6, WC.wd, 6); b.lathe([0, .13, 0], [0, 1, 0], [[0, .033], [.075, .033]], 10, [.25, .28, .22], 1); } else { b.tube([[0, -.08, 0], [0, .05, 0]], .013, 7, WC.st, 5); b.lathe([0, .05, 0], [0, 1, 0], [[0, .026], [.09, .026]], 9, [.24, .3, .18], 1); } return b.v; }), J.gren, J.hF, W1]);
    if (hat) L.push([this.lazy('H' + hat + Q, () => buildHat(hat === 'panzer' ? 'm43' : hat, Q)), V3.add(J.nb, V3.add(V3.mul(J.hF[0], .028), V3.mul(J.hF[1], .147))), J.hF, this.htint(s, hat)]); return L;
  }
  // 분대 참호에서 쏘는 병사를 앞벽에 붙일 값 [dx, dy]. 발판이 없는 쪽을 보면 null
  rim(x, y, a) {
    const L = this.trench.near(x, y); if (!L) return null; const q = Trench.q; let b = 0, B = null, v = 0; for (const S of L) if (S.l && S.K.step) { const e = Trench.dist(S, x, y, q); if (e < b) { b = e; B = S; v = q[1]; } } if (!B) return null;
    const nx = -B.s * B.f, ny = B.c * B.f, k = .36 - v; return Math.cos(a) * nx + Math.sin(a) * ny > .5 ? [nx * k, ny * k] : null;
  }
  // 깊은 기관총 자리에서 od 0 사수, 1 부사수가 설 곳. 그려진 바닥(R.hf)이 얕으면 null 이고 지금처럼 앉아 쏜다. 총은 앞턱의 땅 위에 놓인다
  // F 가운데에서 총까지, gy 총이 놓인 높이, fl 발이 딛는 높이, mb 발에서 총열까지. 바닥이 너무 깊으면 어깨가 닿는 높이(1.44m, 맥심은 손이 가슴에 오는 1.34m)까지만 내려선다
  nest(x, y, a, emp, od) {
    const S = this.sim, n = ((S.works && S.works.N) || []).find(q => q.k === 'mg' && Math.hypot(q.x - x, q.y - y) < 1); if (!n) return null; const R = this.R, mx = emp === 'maxim', r = n.r || TR_K.mg.r, F = r + .28, gx = mx ? .6 : .5, c = Math.cos(a), s = Math.sin(a), at = (f, v) => [n.x + c * f - s * v, n.y + s * f + c * v], g = at(F, 0), gy = Math.max(R.hf(...g), R.hg(...g)), f0 = at(F - gx, 0); let fl = R.hf(...f0), mb = gy + .52 - fl; if (mb < 1.15) return null; const mh = mx ? 1.34 : 1.44; if (mb > mh) { fl += mb - mh; mb = mh; }
    const o = { cx: n.x, cy: n.y, F, gy, fl, mb, gx, a, sd: mx ? -1 : 1 }; if (!od) { [o.x, o.y] = f0; return o; } const f = F - .63, v = mx ? .58 : -.58, t = o.sd * .45, C = Math.cos(t), Z = Math.sin(t), L = (p, q, h) => { p -= f; q -= v; return [p * C + q * Z, gy + h - fl, q * C - p * Z]; }; [o.x, o.y] = at(f, v); o.a = a + t; o.fh = L(F + .03, mx ? .2 : -.17, .46); o.fb = L(F - .1, mx ? .42 : -.36, mx ? .25 : .28); return o;
  }
  // 철조망을 넘는 병사가 줄 사이를 딛는 걸음의 때(0..1). 비스듬히 넘거나 줄 간격이 3m 와 다르면 null
  wireStep(x, y, a) {
    const S = this.sim, L = S.obs && S.obsNear(x, y); for (const g of L || []) { const o = g.o, n = o.n || 1, sp = o.w / n; if (o.k !== 'wire' || Math.abs(sp - 3) > .3) continue; const v = S.obsLoc(g, x, y).v, d = (S.obsLoc(g, x + Math.cos(a) * .2, y + Math.sin(a) * .2).v - v) / .2; if (Math.abs(v) > o.w / 2 + 2 || Math.abs(d) < .85) continue; const q = ((Math.sign(d) * v + (n - 1) / 2 * sp) * 3 / sp + .2265) / CROSS; return q - Math.floor(q); } return null;
  }
  // 가위질하는 병사를 앞줄의 낮은 옆줄(가운데에서 1.25m, js/obst.js 의 Z)까지 당길 거리. 가위의 날은 병사의 자리에서 58cm 앞이다
  cutStep(x, y, a) {
    const S = this.sim, L = S.obs && S.obsNear(x, y); let b = 9; for (const g of L || []) { const o = g.o, n = o.n || 1; if (o.k !== 'wire') continue; const v = S.obsLoc(g, x, y).v, d = S.obsLoc(g, x + Math.cos(a) * .2, y + Math.sin(a) * .2).v < v ? -1 : 1; for (let i = 0; i < n; i++) { const e = (S.rowV(o, i) - v) * d; if (e > 1.2 && e < b) b = e; } } return b < 3 ? clamp(b - 1.83, -.3, .6) : 0;
  }
  // 살아 있는 병사 갱신과 배치. o: 뿌리 높이를 정하는 함수, k: 갱신 간격(먼 병사는 드문드문)
  live(m, kind, x, y, a, tm, dt, w, s, hat, Q, tint, H, flat, k = 1, lock, bs) {
    m.it = this.it + m.seed * 50; if (m.rag) { m.rag = null; m.tm = -1; } const slow = this.rests(m, tm, k);
    if (!slow) { const d = m.tm < 0 ? 0 : clamp(tm - m.tm, 0, 1.2), p0 = m.ph; m.step(kind, x, y, a, d, tm, w, lock); if (this.A && k === 1 && d > 0 && (m.kind === 'run' || m.kind === 'walk') && (Math.floor(p0 * 2) !== Math.floor(m.ph * 2)) && Math.hypot(m.x - this.R.eye[0], m.y - this.R.eye[2]) < 22) this.A.step(m.x, H(m.x, m.y), m.y, m.kind === 'run'); }
    const mx = slow && !lock ? m.x + (m.vx * (tm - m.tm) || 0) : m.x, my = slow && !lock ? m.y + (m.vy * (tm - m.tm) || 0) : m.y, h = H(mx, my); if (slow && m.fc) { m.o = [mx, h, my]; this.stamp(m.fc, m.o); return m; } const B = bs || (() => { const f = [Math.cos(m.a), 0, Math.sin(m.a)]; if (flat && m.fl > .03) { const n = V3.norm(V3.add(V3.mul(this.basis(mx, my, 0, 0)[1], m.fl), [0, 1 - m.fl, 0])), g = V3.norm(V3.sub(f, V3.mul(n, V3.dot(f, n)))); return [g, n, V3.cross(g, n)]; } return [f, [0, 1, 0], [-f[2], 0, f[0]]]; })();
    if (!slow) { const J = m.joints(Q && flat && m.fl < .3 ? (f, r) => clamp(H(mx + B[0][0] * f + B[2][0] * r, my + B[0][2] * f + B[2][2] * r) - h, -.3, .3) : null); if (kind === 'throw') { const t = tm - m.thr; if (t < .87) J.gren = J.wR; } J.bd = tm > (m.bt ?? 1e9) ? m.bd : 0; m.J = J; this.nr = Math.hypot(m.x - this.R.eye[0], m.y - this.R.eye[2]) < 7; m.parts = this.outfit(J, s, w, hat, Q); this.nr = 0; }
    const o = [mx, h, my], lo = !Q && this.seen(mx, my, h) > World.LO; m.o = o; m.B = B; m.fc = k > 1 && !bs ? { B: [], d: [], p: [] } : null; this.putMan(m.parts, s, o, B, Q, tint, m.crew ? 'crew' : w === 'mp40' || w === 'stg' || w === 'ppsh' || w === 'ppd' ? 1 : 0, lo, m.fc); return m;
  }
  muzzle(m, key, w, tm) { const J = m.J, l = muzzleOf(w), q = this.mzl[key] = this.wp(m, V3.add(J.gr, V3.add(V3.mul(J.wF[0], l[0]), V3.mul(J.wF[1], l[1])))); q.t = tm; q.v = [m.vx, m.vy]; } // 총구의 자리
  wp(m, p) { const [f, u, r] = m.B, o = m.o; return [o[0] + f[0] * p[0] + u[0] * p[1] + r[0] * p[2], o[1] + f[1] * p[0] + u[1] * p[1] + r[1] * p[2], o[2] + f[2] * p[0] + u[2] * p[1] + r[2] * p[2]]; }
  // 손의 도구(가위, 탐침, 긴 폭약)의 [모형, 자리, 틀]
  toolAt(m, [k, o, F]) { const v = f => V3.add(V3.mul(m.B[0], f[0]), V3.add(V3.mul(m.B[1], f[1]), V3.mul(m.B[2], f[2]))); return [k, this.wp(m, o), ...F.map(v)]; }
  putTool([k, q, a, b, c]) { this.R.put(this.lazy('TL' + k, () => buildTool(k)), ...q, a, b, c, 1, [1, 1, 1, 7]); }
  tools(m) { if (m.J && m.J.tool) for (const T of m.J.tool) this.putTool(this.toolAt(m, T)); }
  // 놓아 둔 긴 폭약은 터질 때까지 남는다. 터진 시각은 엔진이 적은 길(gap)이나 폭발 사건에서 안다
  tubes(tm) { for (const k in this.tub) { const c = this.tub[k]; if (tm < c.t0) { delete this.tub[k]; continue; } if (c.p && tm > c.t + .02 && !c.n) { c.n = 1; if (tm - c.t > .5) this.tubeIn(c); } /* 시각을 건너뛰었으면 다 밀어 넣은 자리에 둔다 */ if (c.p && tm > c.t + .02 && tm < (c.end ?? c.t0 + BRCH.lay + BRCH.fuse * 2 + 1)) this.putTool(c.p); } }
  tubeIn(c) { if (c.r) return; c.r = 1; c.p[1] = V3.add(c.p[1], V3.mul(c.p[2], 1.7 * (1 - c.f))); }
  tubeBoom(x, y, t) { for (const k in this.tub) { const c = this.tub[k]; if (c.p && t > c.t && Math.hypot(c.p[1][0] - x, c.p[1][2] - y) < 5) c.end = t; } }
  // 전사: 마지막 자세와 속도에서 래그돌로 이어진다. o: { kh 맞은 자리, col() 둘레의 물체 }
  fall(m, was, x, y, a, tm, dt, w, s, hat, Q, tint, H, fz, bd, o = {}) {
    if (m.rag && m.rz !== fz) { m.rag.wake(H, null); if (!(tm - bd < 1.5)) while (!m.rag.done) m.rag.sub(); m.rp = null; } m.rz = fz; // 딛고 있던 층이 무너졌다
    if (m.rag && m.rag.col && m.rag.done) for (const V of m.rag.col.box) if (Math.hypot(V.u.pose.o[0] - V.o[0], V.u.pose.o[2] - V.o[2]) > .3) { m.rag.wake(H, null); m.rp = null; break; } // 기대고 있던 차가 떠났다
    if (!m.rag) {
      const cold = !m.J || !m.o || m.tm < 0 || tm - m.tm > .7 || tm < m.tm || Math.hypot(m.x - x, m.y - y) > 4; if (cold) { if (this.cold-- <= 0) return; m.tm = -1; m.it = m.seed * 40; m.step(m.seed < .6 ? 'stand' : 'prone', x, y, a + m.seed * 3, 0, tm, w); m.J = m.joints(null); m.o = [x, H(x, y), y]; const f = [Math.cos(m.a), 0, Math.sin(m.a)]; m.B = [f, [0, 1, 0], [-f[2], 0, f[0]]]; }
      const J = m.J, P = {}; for (const n of RN) P[n] = this.wp(m, n === 'hd' ? V3.add(J.nb, V3.mul(J.hF[1], .17)) : J[n]); const len = w && J.hold ? muzzleOf(w)[0] * .8 : 0, F = m.B[0], sd = m.seed, y0 = m.o[1], bl = this.blast.find(b => Math.abs(tm - b.t) < .5 && Math.hypot(b.x - m.x, b.y - m.y) < b.r), kh = o.kh && (cold || Math.abs(tm - o.kh[0]) < .6) ? o.kh : null;
      let way = 'limp', hit = null, I = [0, 0, 0]; const low = ['prone', 'crawl'].includes(m.kind), hurt = ['wlie', 'wsit', 'wcrawl'].includes(m.kind);
      if (hurt) way = 'faint';
      else if (kh && !(bl && !cold && bl.t > kh[0])) { // 맞은 점에서 가장 가까운 부위를 찾는다
        const h = [m.o[0] + kh[2], y0 + kh[4], m.o[2] + kh[3]], d = [Math.cos(kh[1]), -.04, Math.sin(kh[1])]; let b = 0, bd = 1e9; RN.forEach((n, i) => { const q = Math.hypot(P[n][0] - h[0], (P[n][1] - h[1]) * 1.1, P[n][2] - h[2]) + (i > 4 && i < 9 ? .06 : 0); if (q < bd) { bd = q; b = i; } });
        const fr = -(d[0] * F[0] + d[2] * F[2]); let p = .55 + kh[5] * .6; if (b === 2 || b === 1 && sd < .5) way = 'head'; else if (low) p *= .35; else if (m.sp > 1.8) way = 'run'; else if (b > 10 && b < 15) way = 'leg'; else if (fr > .5) way = sd < .5 ? 'fold' : 'back'; else way = fr < -.5 && sd < .55 ? 'run' : 'fold'; if (way === 'fold') p *= .45; hit = [b, d, p];
      } else if (bl) { const dx = m.x - bl.x, dy = m.y - bl.y, l = Math.hypot(dx, dy) + .4, p = clamp(bl.r / l, .6, 3.2) * 1.5; I = [dx / l * p, .8 + p * .75, dy / l * p]; }
      else if (!low) { way = m.sp > 1.8 ? 'run' : sd < .4 ? 'fold' : sd < .75 ? 'back' : 'head'; const q = hash2(m.id, 4, 4) * TAU; hit = [15, [Math.cos(q), 0, Math.sin(q)], .5]; }
      const g = hash2(m.id, 6, 4) - .5, bw = m.B, wu = J.wF ? V3.add(V3.add(V3.mul(bw[0], J.wF[1][0]), V3.mul(bw[1], J.wF[1][1])), V3.mul(bw[2], J.wF[1][2])) : null, vx = Math.min(1, 5 / (Math.hypot(m.vx, m.vy) || 1));
      m.rag = new Rag(P, H, { vel: (i, p) => { const k = clamp((p[1] - y0) / 1.5, 0, 1); return [m.vx * vx + I[0] * k + g * k * .6 * F[2], I[1] * (i === 5 || i === 6 ? 1.6 : 1), m.vy * vx + I[2] * k - g * k * .6 * F[0]]; }, gun: len ? [this.wp(m, J.gr), this.wp(m, V3.add(J.gr, V3.mul(J.wF[0], len)))] : null, wu, hit, way, seed: sd, col: o.col ? o.col() : null }); if (m.hole) m.rag.leg = [0, 0]; if (cold) while (!m.rag.done) m.rag.sub(); m.rp = null;
    } else m.rag.step(dt);
    if (!m.rp || m.rq !== Q || m.rw !== w || !m.rag.done) { m.rw = w; const J = m.rag.joints(); m.rp = this.outfit(J, s, w, hat, Q); m.rq = Q; } m.tm = tm; m.kind = null; m.parts = m.fc = null; const lo = !Q && this.seen(x, y, H(x, y)) > World.LO, c = m.rc; if (c && c.L === m.rp && c.lo === lo) { this.stamp(c, [0, 0, 0]); return; } m.rc = m.rag.done ? { L: m.rp, lo, B: [], d: [], p: [] } : null; this.putMan(m.rp, s, [0, 0, 0], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], Q, tint, 0, lo, m.rc);
  }
  // 쓰러지는 병사 둘레의 벽, 나무, 차체, 참호. 없으면 null
  around(m, x, y, bh, fz, tm) {
    const C = new RagCol(), R = this.R; let any = 0;
    if (fz !== null && bh) { C.b = bh; C.in = fz + .14; C.g = fz; const f = Math.round((fz - bh.z) / 3); C.w = (bh.wn || this.map.wins(bh)).filter(w => w.f === f); C.ground = (q, w) => R.hf(q, w); any = 1; }
    else { for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const q = this.stands(x + a, y + b, tm); if (q) { C.b = q; any = 1; break; } }
      this.sim.trunks(x, y, (a, b) => { if (Math.hypot(a - x, b - y) < 2.6) { C.tree.push([a, b, .16]); any = 1; } });
      for (const u of this.sim.units) { if (u.cls === 'inf' || !u.pose || Math.hypot(u.pose.o[0] - x, u.pose.o[2] - y) > 6.5) continue; const d = UNITS[u.k].dim || [1, 1.3, .8], g = u.cls === 'gun'; C.box.push({ u, B: u.pose.B, o: u.pose.o.slice(), l: g ? .45 : d[0] * .47, w: g ? .6 : d[1] * .47, h: g ? .75 : d[2] * .6 }); any = 1; }
      if (m.hole) { const [hx, hy] = m.hole; C.ground = (q, w) => { const d = Math.hypot(q - hx, w - hy), b = lerp(-.88, -.06, m.rag ? smooth(0, .7, m.rag.t) : 0); return R.hf(q, w) + (d < .5 ? b : d < .68 ? lerp(b, .2, (d - .5) / .18) : d < .92 ? .22 : Math.max(0, .22 * (1 - (d - .92) / .4))); }; any = 1; } }
    return any ? C : null;
  }
  // 폭탄에 쓰러진 나무: 부러진 그루터기와 바깥쪽으로 넘어가는 줄기. 구덩이에 걸린 것은 뿌리째 밀려난다. 되감으면 다시 선다
  felled(tm) {
    const R = this.R, L = this.sim.fell; for (const f of L) {
      const id = f[0] * 3 + f[1], h = this.tix[id], on = tm >= f[2]; if (!h) continue; if (on !== (this.nfell.get(id) || false)) { this.nfell.set(id, on); R.grove.show(h, !on); } if (!on) continue;
      const p = h.p, g = f[4], e = Math.min(1, (tm - f[2]) / 1.9), dx = Math.cos(f[3]), dz = Math.sin(f[3]), z = p[4], y = p[1] + .1, far = Math.hypot(p[0] - R.eye[0], y - R.eye[1], p[2] - R.eye[2]) * R.zk, t = [p[5][0], p[5][1], p[5][2], 5], bt = h.k === 'birch' ? [1.7, 1.75, 1.8, 5] : t; if (g === 1 || far > 900) continue;
      if (!g) R.putYaw(this.lazy('STUMP', () => { const b = new MB(), c = [.27, .21, .15], w = [.66, .52, .34]; b.tube([[0, -.6, 0], [0, .1, 0], [0, .62, 0]], [.34, .27, .23], 9, c, MT.BARK); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = hash2(i, 2, 9), r = .15; b.tube([[Math.cos(a) * r, .5, Math.sin(a) * r], [Math.cos(a) * r * 1.1, .72 + q * .42, Math.sin(a) * r * 1.1]], [.075, .008], 4, w, MT.WOOD); } return b.v; }), p[0], y, p[2], p[3], z, bt);
      const l = 7 * z, o = g ? 2.6 : .5, y1 = g ? R.hf(p[0] + dx * o, p[2] + dz * o) + .75 : y + .45 * z, el = Math.atan2(R.hf(p[0] + dx * (l + o), p[2] + dz * (l + o)) + .5 - y1, l), a = lerp(Math.PI / 2, el, e * e * (1 + .05 * Math.sin(e * 9) * (1 - e))), U = [Math.cos(a) * dx, Math.sin(a), Math.cos(a) * dz], S = [-dz, 0, dx], F = V3.cross(U, S), c = Math.cos(p[3]), s = Math.sin(p[3]), B = this.dynB[far > 110 && this.dynB[h.k + 'L'] ? h.k + 'L' : h.k];
      R.put(B, p[0] + dx * o * e, lerp(y, y1, e) + (g ? 1.2 * Math.sin(e * Math.PI) : 0), p[2] + dz * o * e, V3.add(V3.mul(F, c), V3.mul(S, s)), U, V3.sub(V3.mul(S, c), V3.mul(F, s)), z, t);
    }
  }
  shock(t, x, y, he) { const r = 4 + 9 * Math.pow(he, .4); this.blast = this.blast.filter(b => t - b.t < 1 && b.t <= t); this.blast.push({ t, x, y, r }); for (const m of this.men.values()) { if (m.rag || m.tm < 0 || !m.kind) continue; const dx = m.x - x, dy = m.y - y, l = Math.hypot(dx, dy); if (l < r * 1.6) m.hit(dx / (l + .3), dy / (l + .3), clamp(1.3 * (1 - l / (r * 1.6)), 0, 1)); } }
  soldier(id, x, y, a) { let m = this.men.get(id); if (!m) this.men.set(id, m = new Man(id, x, y, a)); return m; }
  hat(u, i) { const c = this.sim.cfg, q = hash2(u.id, i, 31), w = c.season === 'winter'; if (u.s === GE) return i === 0 && q < .5 && c.y > 43 ? 'm43' : q < .12 ? 'm43' : 'stahl'; return w ? (q < .65 ? 'ushanka' : 'ssh') : q < .32 ? 'pilot' : 'ssh'; }
  // 전투가 막 시작된 때(첫 명령을 내리는 동안) 엔진은 아직 자세를 정하지 않아 모두 서 있다. 구덩이 자리의 병사는 처음부터 들어가 있게 그린다
  inPit(id, M) { const L = this.sim.holes; if (!L || !L.length) return false; if (!this.ip || this.ip.L !== L) { const S = new Set(); for (const u of this.sim.units) for (let i = 0; i < u.men.length; i++) { const x = M[(u.mi + i) * MS], y = M[(u.mi + i) * MS + 1]; if (L.some(o => Math.abs(o[0] - x) < .4 && Math.abs(o[1] - y) < .4)) S.add(u.mi + i); } this.ip = { L, S }; } return this.ip.S.has(id); }
  // 옆으로 1.2m 사이인 두 자리는 2인호 하나로 그린다 (js/works.js 의 wksPairs)
  pits(L) {
    if (this.pt && this.pt.L === L && this.pt.n === L.length && this.pt.v === this.R.dugV) return this.pt.P; const P = [];
    for (let i = 0; i < L.length; i++) { const a = L[i], b = L[i + 1]; if (b && a[3] === b[3]) { const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.cos(a[3]), s = Math.sin(a[3]); if (Math.abs(dx * c + dy * s) < .06 && Math.abs(Math.abs(dy * c - dx * s) - 1.2) < .06) { P.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2], a[3], 1]); i++; continue; } } P.push(a); }
    this.pt = { L, n: L.length, v: this.R.dugV, P: P.filter(o => !this.trench.bare(o[0], o[1])) }; return this.pt.P;
  }
  mark(u, s, W, tw) { const D = this.dynB.decT, k = u.id + ':' + Math.round(s.x / .9) + ',' + Math.round(s.y / .9); if (this.mk.has(k)) return; const t = this.map.type(s.x, s.y); if ([T.WATER, T.BRIDGE, T.PAVED, T.BLDG].includes(t)) return; this.mk.add(k); if (D.n >= 5000) { D.d.copyWithin(0, 1500 * 16, D.n * 16); D.n -= 1500; } const [f, n, r] = this.basis(s.x, s.y, s.h), c = this.env.snow ? [.5, .47, .44] : [.2, .155, .11]; this.R.put(D, s.x, this.R.hf(s.x, s.y) + .05, s.y, V3.mul(f, 1.35), n, V3.mul(r, W), 1, [c[0], c[1], c[2], tw / W]); }
  // 화면 시각에 서 있는 건물. 시뮬레이션은 화면보다 앞서 있어 map.b 로는 알 수 없다
  stands(x, y, tm) { const b = this.map.bld[this.bc[this.map.ci(x, y)]]; return b && !(b.dead && tm >= b.dead) ? b : null; }
  // 잔해 더미의 볼록한 높이 (props 의 rubble 과 같은 모양)
  mound(x, y, tm) { const c = this.map.ci(x, y), b = this.map.bld[this.bc[c]]; if (b ? !(b.dead && tm >= b.dead) : this.map.t[c] !== T.RUBBLE) return 0; const d = Math.hypot(x / CELL % 1 - .5, y / CELL % 1 - .5) * CELL / 3.85; return d < 1 ? Math.max(0, .78 * Math.sqrt(1 - d * d) - .1) : 0; }
  // 탄흔 흙더미의 높이 (props 의 crater 와 같은 단면). 칸별로 모아 두고 가까운 것만 본다
  pit(x, y, tm) {
    const C = this.sim.craters, n = C.length, key = (i, j) => i * 4096 + j; if (this.pgA !== C || this.pgN > n) { this.pgA = C; this.pgN = 0; this.pg = new Map(); }
    for (; this.pgN < n; this.pgN++) { const c = C[this.pgN], q = c.r * 1.4; for (let j = Math.floor((c.y - q) / CELL); j <= Math.floor((c.y + q) / CELL); j++) for (let i = Math.floor((c.x - q) / CELL); i <= Math.floor((c.x + q) / CELL); i++) { const k = key(i, j); this.pg.has(k) ? this.pg.get(k).push(c) : this.pg.set(k, [c]); } }
    const L = this.pg.get(key(Math.floor(x / CELL), Math.floor(y / CELL))); if (!L) return 0; let h = 0; for (const c of L) { if (tm < c.t) continue; const d = Math.hypot(c.x - x, c.y - y) / c.r; if (d > 1.4) continue; const P = [[0, .02], [.12, .02], [.5, .05], [.78, .19], [.95, .17], [1.25, .05], [1.4, -.02]]; let i = 1; while (i < 6 && P[i][0] < d) i++; h = Math.max(h, lerp(P[i - 1][1], P[i][1], (d - P[i - 1][0]) / (P[i][0] - P[i - 1][0])) * c.r + .1 * Math.min(1, (1.4 - d) * 3)); } return h;
  }
  // v: 유닛별 보간 상태, tm: 재생 시각
  draw(v, M, tm, shown) {
    this.hitN = 0;
    const R = this.R, sim = this.sim, map = this.map, eye = R.eye; const rt = performance.now() / 1000, dt = clamp(tm - this.ltm, 0, .5); this.it += clamp(rt - this.lrt, 0, .1); this.lrt = rt; this.ltm = tm; R.live = dt > 0; this.fr++; this.cold = 5; const FP = R.planes(R.VP), vis = (x, y, z, r) => !FP.some(p => p[0] * x + p[1] * y + p[2] * z + p[3] < -r); const RD = [], occ = new Map(), CUT = this.cut || {}, W1 = [1, 1, 1, 0], far = (x, y, h = 0) => Math.hypot(x - eye[0], h - eye[1], y - eye[2]), hiQ = (R.q > 0 ? 1 : .55) / R.zk;
    for (const u of sim.units) {
      const s = v[u.id], cr = s.car >= 0 ? sim.units[s.car] : null, vs = s.st === ST.RIDE ? !!cr && shown(cr, v[s.car]) : shown(u, s); if (u.wk && tm >= u.wk.t && (vs || u.wk.seen)) { u.wk.seen = 1; this.putGun(u, u.wk.x, u.wk.y, u.wk.h, tm, 0, [.6, .6, .6], { x: u.wk.x, y: u.wk.y, h: u.wk.h, fold: u.wk.fd || 0 }); } if (!vs) { delete this.muz[u.id]; continue; } const d = UNITS[u.k];
      if (s.st === ST.OFF || s.st === ST.GONE) continue;
      if (u.cls === 'veh') {
        const br = map.type(s.x, s.y) === T.BRIDGE, y = br ? map.deck : R.hg(s.x, s.y), q = this.veh(u.k, far(s.x, s.y, y), hiQ), ex = q.ext;
        const t = this.tint(u).slice(), ko = s.st >= ST.KO; if (s.st === ST.BURN) t[3] = 3; else if (ko) { t[0] *= .6; t[1] *= .6; t[2] *= .6; }
        const od = this.odo[u.id] || (this.odo[u.id] = { x: s.x, y: s.y, h: s.h, d: 0, r: 0 }), st = Math.hypot(s.x - od.x, s.y - od.y); if (st < 12) { od.r += ((s.x - od.x) * Math.cos(s.h) + (s.y - od.y) * Math.sin(s.h) < 0 ? -st : st) + Math.abs(angDiff(s.h, od.h)) * 1.2; od.d += st + Math.abs(angDiff(s.h, od.h)) * 1.2; if (st > .001 && d.kind !== 'car') this.mark(u, s, d.dim[1], d.dim[1] * .16); } od.x = s.x; od.y = s.y; od.h = s.h; if (ex) { const w = ko ? .55 : EXT_LUM; t[0] = t[1] = t[2] = w; t[3] = Ext.roll(t[3], od.r); } else t[3] += (od.d / .15 % 1) * .49;
        const [f, n, r] = this.basis(s.x, s.y, s.h, br), rk = tm >= s.recT ? tm - s.recT : 9, rec = rk < .08 ? rk / .08 : clamp(1 - (rk - .08) * 2.2, 0, 1), sway = s.spd > .5 && !ko ? Math.sin(tm * 7 + u.id) * .012 * Math.min(1, s.spd / 6) : 0, rock = rk < 1.2 && !ko ? Math.sin(rk * 14) * Math.exp(-rk * 5) * .025 : 0, f2 = V3.norm(V3.add(f, V3.mul(n, sway + rock))), n2 = V3.cross(r, f2);
        R.put(q.h, s.x, y, s.y, f2, n2, r, 1, t); const a = s.tur - s.h + (s.st === ST.BURN ? .25 : 0), ca = Math.cos(a), sa = Math.sin(a), tf = V3.add(V3.mul(f2, ca), V3.mul(r, sa)), tr = V3.cross(tf, n2);
        const o = V3.add([s.x, y, s.y], V3.add(V3.add(V3.add(V3.mul(f2, q.piv[0]), V3.mul(n2, q.piv[1])), V3.mul(r, q.piv[2] || 0)), V3.mul(tf, ex ? 0 : -rec * .12))); R.put(q.t, o[0], o[1], o[2], tf, n2, tr, 1, t); if (ex) R.put(q.g, o[0] - tf[0] * rec * .3, o[1] - tf[1] * rec * .3, o[2] - tf[2] * rec * .3, tf, n2, tr, 1, t); u.pose = { B: [f2, n2, r], o: [s.x, y, s.y], T: [tf, n2, tr], to: o };
        if ((u.hl && u.hl.length || this.saH[u.id]) && far(s.x, s.y, y) < 420) { const [bh, bt] = HitDecal.batch(this, u.id, u.k, tm, [u.hl, this.saH[u.id]], od.r); if (bh) R.put(bh, s.x, y, s.y, f2, n2, r, 1, t); if (bt) R.put(bt, o[0], o[1], o[2], tf, n2, tr, 1, t); }
        if (u.trk && tm >= u.trk && s.st !== ST.OFF) { const b = this.lazy('TRK' + u.k, () => trackStrip(u.k)), L = d.dim[0], sd = u.hl && u.hl.some(h => h.r === 'run' && h.q[2] < 0) ? -1 : 1, z = sd * d.dim[1] * .41, ph = this.basis(s.x - f[0] * (L * .5 + 1) + r[0] * z, s.y - f[2] * (L * .5 + 1) + r[2] * z, s.h); const X = s.x - f[0] * (L * .5 + 1) + r[0] * z, Y = s.y - f[2] * (L * .5 + 1) + r[2] * z; R.put(b, X, R.hf(X, Y) + .03, Y, ...ph, 1, [1, 1, 1, 0]); }
        const hw = ko ? 0 : s.ht; od.hz = od.ht === undefined || tm < od.ht || tm - od.ht > 2 ? hw : od.hz + clamp(hw - od.hz, -(tm - od.ht) * 1.6, (tm - od.ht) * .8); od.ht = tm; // 닫을 때가 더 빠르다
        if (od.hz > .01 && far(s.x, s.y, y) < 260 * hiQ) this.cmdr(u.k, u.s, 90000 + u.id, od.hz, [s.x, y, s.y], [f2, n2, r], o, [tf, n2, tr], tm, dt, far(s.x, s.y, y) < 42 * hiQ ? 1 : 0, t);
        s.mz = q.mz; s.my = ex ? ex.gy : q.piv[1] + .3; this.muz[u.id] = V3.add(o, V3.add(V3.mul(tf, q.mz + .1), V3.mul(n2, ex ? ex.gy - q.piv[1] : d.kind === 'tank' || d.kind === undefined ? .35 : 0)));
        const mg = d.gun ? d.kind === 'spg' ? [.5, d.dim[2] - q.piv[1] + .15, .3] : [Math.min(1.25, q.mz * .4), ex ? ex.gy - q.piv[1] : .35, .3] : [q.mz, ex ? ex.gy - q.piv[1] : .1, 0]; this.cox[u.id] = V3.add(o, V3.add(V3.mul(tf, mg[0]), V3.add(V3.mul(n2, mg[1]), V3.mul(tr, mg[2])))); this.cox[u.id].v = [Math.cos(s.h) * s.spd, Math.sin(s.h) * s.spd]; if (BOW[u.k]) { const B = d.dim; this.bow[u.id] = V3.add([s.x, y, s.y], V3.add(V3.mul(f2, B[0] * .4), V3.add(V3.mul(n2, B[2] * .52), V3.mul(r, B[1] * .2)))); this.bow[u.id].v = this.cox[u.id].v; }
        continue;
      }
      const b = this.stands(s.x, s.y, tm); if (b && !occ.has(b.id)) occ.set(b.id, 0); const st = this.stint(u.s), still = s.spd < .1, gn = u.cls === 'gun' || u.wk && tm < u.wk.t; let emp = null, ld = -1, dp = 0, set = 0; if (d.at) for (let i = 0; i < u.men.length && ld < 0; i++) { const p = M[(u.mi + i) * MS + 2]; if (p >= 0 && p !== POSE.DEAD && !(p >= POSE.WLIE && p <= POSE.WCR)) ld = i; }
      if (u.we && tm >= u.we[0]) { const [, x, y, a, z] = u.we, b = this.stands(x, y, tm), k = d.mort || d.men[0]; if (b || !(z > .1)) { const e = b ? this.basis(0, 0, a, 1) : this.basis(x, y, a, 0), h = b ? b.z + z + .14 : R.hf(x, y); R.put(this.lazy('E' + k, () => buildEmplaced(k)), x, h, y, e[0], e[1], e[2], 1, W1); } }
      if (gn) { const rk = tm >= s.recT ? tm - s.recT : 9, rec = rk < .06 ? rk / .06 : clamp(1 - (rk - .06) * 2.5, 0, 1), a = s.tur, [f, n, r] = this.basis(s.x, s.y, a); const t = this.tint(u); const y = R.hf(s.x, s.y); u.pose = { B: [f, n, r], o: [s.x, y, s.y] }; const mp = this.putGun(u, s.x, s.y, a, tm, rec, null, s); s.mz = 2.6; s.my = .9; const L = { pak36: 1.1, pak38: 2.25, pak40: 2.7, g45: 1.35, zis2: 3.15, zis3: 2.4, flak88: 4.0, aa85: 4.75 }[d.look], gy = { flak88: 1.75, aa85: 1.55, zis2: .9, zis3: .9, pak40: .83 }[d.look] || .71; this.muz[u.id] = mp || V3.add([s.x, y, s.y], V3.add(V3.mul(f, L), V3.mul(n, gy))); }
      else if (d.heavy && s.n > 0 && !(s.car >= 0)) emp = d.mort || d.men[0];
      const cre = gn ? 2 : emp ? (d.mort ? 2 : 1) : 0, tk = gn ? s.recT : 0, hid = !shown(u, { vis: 0 }); let ord = 0; // hid: 적 부대는 실제로 보인 병사만 그린다
      for (let i = 0; i < u.men.length; i++) {
        const k = (u.mi + i) * MS; let p = M[k + 2]; if (p < 0) continue; if (p === POSE.STAND && tm < 1.2 && s.st !== ST.SURR && this.inPit(u.mi + i, M)) p = POSE.HOLE; const jb = p >= POSE.CUT ? p === POSE.CUT ? 'cut' : p === POSE.PROBE ? 'probe' : 'charge' : null; if (jb) p = POSE.PRONE; /* 길을 내는 병사 (js/breach.js) */ if (p >= POSE.SEAT) { if (cr) RD.push([u, i, p - POSE.SEAT, s.car, i === ld]); continue; } let x = M[k], y = M[k + 1]; const a = M[k + 3], id = u.mi + i, dead = p === POSE.DEAD, hurt = p >= POSE.WLIE && p <= POSE.WCR, mm = u.men[i], od = dead || hurt ? 9 : ord++, bh = this.stands(x, y, tm);
        const hole = p === POSE.HOLE || p === POSE.HOLED; if (this.trench.on) { const go = !hole && !dead && !hurt, w = go && this.trench.walk(x, y), o = this.tro[id]; if (go && this.trench.under(x, y)) continue; if (w || o) { const e = 1 - Math.exp(-dt * 7), q = this.tro[id] = o || [0, 0]; for (const j of [0, 1]) q[j] += ((w ? w[j] : 0) - q[j]) * e; x += q[0]; y += q[1]; } } const m = this.soldier(id, x, y, a); if (!dead || m.fz === undefined) m.fz = bh && Math.abs(x - bh.x) < bh.w * CELL / 2 - .7 && Math.abs(y - bh.y) < bh.h * CELL / 2 - .7 ? bh.z + M[k + 5] : bh && M[k + 5] > .02 ? bh.z + M[k + 5] : null; // 벽 바깥 둘레는 땅이다
        if (bh && m.fz !== null) { const f = Math.round(M[k + 5] / 3); occ.set(bh.id, (occ.get(bh.id) || 0) | 1 << f); if (CUT[bh.id] !== undefined && M[k + 5] > CUT[bh.id] * 3 + 1.8) { m.tm = -1; m.J = null; if (!dead && !hurt) ord += 0; continue; } } // 들여다보는 층보다 위에 있는 병사는 감춘다
        const fz = bh ? m.fz : null, on = fz !== null; // fz: 서 있던 층 높이. 건물이 무너지면 사라진다
        const gq = emp && !d.mort && od < 2 && still && !on && s.fold < 1 ? this.nest(s.x, s.y, s.tur, emp, od) : null, nq = gq && s.st < ST.SURR && ![POSE.RUN, POSE.WALK, POSE.CROSS, POSE.CRAWL].includes(p) && Math.hypot(x - s.x, y - s.y) < (od ? 1.8 : .6) ? gq : null; if (nq) { x = nq.x; y = nq.y; } // 깊은 기관총 자리: 사수와 부사수가 턱에 붙어 선다
        const tq = hole && !nq && !on ? this.rim(x, y, a) : null, low = !hole && !dead && !hurt && !on && [POSE.RUN, POSE.WALK, POSE.STAND].includes(p) && this.trench.on && R.hf(x, y) < R.hg(x, y) - 1.1 ? 1 : 0; m.tre = tq ? 1 : 0; m.low = (m.low || 0) + (low - (m.low || 0)) * (1 - Math.exp(-dt * 5)); if (tq) m.tw = tq; else if (!dead && !hurt) m.tw = null; if (m.tw) { x += m.tw[0]; y += m.tw[1]; } const cs = jb === 'cut' ? this.cutStep(x, y, a) : 0; if (cs || m.cs) { m.cs = (m.cs || 0) + (cs - (m.cs || 0)) * (1 - Math.exp(-dt * 4)); if (Math.abs(m.cs) < .002) m.cs = 0; x += Math.cos(a) * m.cs; y += Math.sin(a) * m.cs; } // 참호 안: 쏠 때는 앞벽에 붙고, 깊은 쪽으로 옮길 때는 몸을 숙인다
        m.sink = m.sink ?? (hole ? HOLE_D : 0); m.sink += ((hole ? HOLE_D : hurt && m.sink > .3 ? .45 : 0) - m.sink) * (1 - Math.exp(-dt * 6)); const sk = dead ? Math.min(m.sink, .1) : m.sink, H0 = on ? () => fz + .14 : nq ? () => nq.fl : (q, w) => { const v = map.type(q, w) === T.BRIDGE ? map.deck : R.hf(q, w) + Math.max(this.mound(q, w, tm), this.pit(q, w, tm)); if (v < R.hg(q, w) - .3) return Math.min(R.hg(q, w) - sk, v); return v - sk; }, zo = p === POSE.CLIMB || p === POSE.JUMP ? M[k + 5] : 0, H = zo ? (q, w) => H0(q, w) + zo : H0, h0 = H(x, y), df = far(x, y, h0), Q = df < 42 * hiQ ? 1 : 0;
        if (emp && od === 0) { const go = [POSE.RUN, POSE.WALK, POSE.CROSS, POSE.CRAWL, POSE.CLIMB, POSE.JUMP].includes(p); set = still && s.fold < 1 && (!on || !go && !(p === POSE.READY && !d.mort)); dp = set && !go && (on || !!nq || Math.hypot(x - s.x, y - s.y) < .6); const X = gq ? gq.cx : set && !on ? s.x : x, Y = gq ? gq.cy : set && !on ? s.y : y, fw = set ? (gq ? gq.F : d.mort ? .75 : emp === 'maxim' ? .47 : .46) : -1.35, tb = on && set && bh && !d.mort, ea = tb ? a : set ? s.tur : a, ex = X + Math.cos(ea) * fw, ey = Y + Math.sin(ea) * fw, eh = tb ? h0 + (bh.kind === 'wood' ? .7 : .5) : gq ? gq.gy : on ? h0 : R.hf(ex, ey); m.tb = tb ? eh - h0 : 0; if (tb) R.putYaw(this.dynB.table, x, eh, y, a, 1, W1); if (set || emp === 'maxim') { const eb = set ? ea : ea + Math.PI, e = on ? this.basis(0, 0, eb, 1) : this.basis(ex, ey, eb, gq ? undefined : 0); R.put(this.lazy('E' + emp + (gq ? 'p' : ''), () => buildEmplaced(emp, !!gq)), ex, eh, ey, e[0], e[1], e[2], 1, W1); this.muz[u.id] = V3.add([ex, eh, ey], V3.add(V3.mul(e[0], muzzleOf(emp)[0]), V3.mul(e[1], muzzleOf(emp)[1]))); } }
        if (hid && !(M[k + 4] > 0) || !vis(x, h0 + .8, y, 3.5)) { if (!dead) { m.tm = -1; m.J = null; } continue; }
        const every = this.every(this.seen(x, y, h0)); if (!dead && !hurt && m.fc && !(emp && od < 2) && this.rests(m, tm, every)) { this.live(m, null, x, y, a, tm, dt, null, u.s, null, Q, st, H, !on, every); if (m.mw && df < 400) this.muzzle(m, u.id + ',' + i, m.mw, tm); if (jb && df < 160 && m.kind === jb) this.tools(m); continue; } // 쉬는 프레임: 간직한 자세를 옮겨 적기만 한다
        const w = this.arms(u, i, m, tm, i === ld, dead || hurt, set && od === 0 && !d.mort ? dp ? 1 : 2 : 0, d.mort && od === 0), hat = this.hat(u, i), key = u.id + ',' + i; if ((dead || hurt) && m.gun && tm >= m.gun[3] && df < 260) { const [gx, gy, ga] = m.gun, e = on ? this.basis(0, 0, ga, 1) : this.basis(gx, gy, ga, 0); for (const B of this.arm(w || m.gun[4], Q)) R.put(B, gx, (on ? h0 : R.hf(gx, gy) + this.pit(gx, gy, tm)) + .035, gy, e[0], e[2], V3.mul(e[1], -1), 1, B.ext ? ARM_LUM : [1, 1, 1, 7]); } else if (!dead && !hurt) m.gun = null; // 떨어뜨린 총은 옆으로 누워 있다
        if (dead) { this.fall(m, 0, x, y, a, tm, dt, w, u.s, hat, Q, st, H, bh ? fz ?? -1 : null, (map.bld[this.bc[map.ci(x, y)]] || {}).dead, { kh: mm.kh, col: () => this.around(m, x, y, bh, fz, tm) }); continue; } m.hole = hole ? [x, y] : hurt ? m.hole : null;
        let q = p === POSE.RUN ? 'run' : p === POSE.WALK ? 'walk' : p === POSE.CRAWL ? 'crawl' : p === POSE.PRONE ? 'prone' : p === POSE.KNEEL ? 'kneel' : p === POSE.READY && on ? 'duck' : p === POSE.READY || p === POSE.HOLED ? 'ready' : p === POSE.HOLE ? 'hole' : p === POSE.CLIMB ? 'climb' : p === POSE.JUMP ? 'jump' : p === POSE.WIN ? 'window' : p === POSE.AIMST ? 'aimstand' : p === POSE.CROSS ? 'cross' : 'stand', hold = 1, ha = a;
        m.bd = mm.wl && tm >= mm.w0 - .05 || p === POSE.WCL ? mm.wl : 0; if (mm.wl) m.bt = mm.wu - 1.5;
        if (hurt) { q = p === POSE.WLIE ? 'wlie' : p === POSE.WSIT ? 'wsit' : 'wcrawl'; hold = 0; m.wk = clamp((tm - mm.w0) / Math.max(1, mm.wT - mm.w0), 0, 1); if (!m.gun && w) m.gun = [x - Math.sin(a) * .62 + Math.cos(a) * .15, y + Math.cos(a) * .62 + Math.sin(a) * .15, a + (m.seed - .5) * 1.6, tm, w]; }
        else if (p === POSE.WCL) { q = 'wclutch'; if (m.kind !== 'wclutch') m.hit(-Math.cos(a), -Math.sin(a), .8); }
        if (hurt) { /* 제 동작을 한다 */ } else if (s.st === ST.SURR) { q = 'surr'; hold = 0; } else if ((emp ? dp : still) && od < cre && s.st < ST.SURR && !(emp && [POSE.RUN, POSE.WALK, POSE.CROSS, POSE.CRAWL].includes(p))) { if (emp && !d.mort) { q = 'gunner'; ha = m.tb ? a : s.tur; } else q = 'crew'; hold = 0; }
        if (nq) { q = od ? 'mgfeed' : 'mgstand'; hold = 0; ha = nq.a; m.mb = nq.mb; m.gx = nq.gx; m.mx = emp === 'maxim' ? 1 : 0; m.sd = nq.sd; m.fh = nq.fh; m.fb = nq.fb; }
        if (gn && s.fold > 0 && !hurt && s.st < ST.PIN && (p === POSE.WALK || p === POSE.CROSS)) { const S = this.sim.pushSlot(u, od, s.n, s.fold), c = Math.cos(s.h), z = Math.sin(s.h); if (S.length > 2 && Math.hypot(s.x + c * S[0] - z * S[1] - x, s.y + z * S[0] + c * S[1] - y) < .5) { const X = s.x + c * S[2] - z * S[3] - x, Y = s.y + z * S[2] + c * S[3] - y; m.ht = [X * Math.cos(a) + Y * Math.sin(a), S[4], -X * Math.sin(a) + Y * Math.cos(a), od < 2 && s.n > 2 ? 1 : 0]; q = 'push'; hold = 0; } } // 포에 붙어 민다
        const G0 = this.grz[key]; if (G0 && tm >= G0[0] && tm < G0[0] + .3 && m.gzT !== G0[0]) { m.gzT = G0[0]; if (!hurt) m.hit(Math.cos(G0[1]), Math.sin(G0[1]), .6); } // 탄이 스치면 움찔한다
        const T0 = this.thr[key], E0 = this.mle && this.mle[key]; if (E0 !== undefined && tm >= E0 && tm < E0 + .9 && !hurt && s.st < ST.SURR) { q = 'stab'; m.mle = E0; } if (T0 !== undefined && tm >= T0 && tm < T0 + 1.5 && q !== 'surr') { q = 'throw'; m.thr = T0; }
        const S0 = this.shots[key]; m.sh = S0 && tm >= S0[0] && tm < S0[0] + 4 ? S0 : null; m.fire = !!m.sh; const am = this.aim[key]; m.am = am && tm > am[0] - .3 && tm < am[0] + am[3] ? angDiff(m.a, Math.atan2(am[2] - y, am[1] - x)) : null; if (still && m.am !== null && Math.abs(m.am) < .3) m.am = null; m.rel = this.rel[key]; m.act = gn ? s.recT + od * .25 : d.mort ? this.mot[u.id] ?? -9 : -9;
        m.bore = b && b.kind === 'wood' ? 1.13 : .97; const pt = am && m.am === null && tm > am[0] - .3 && tm < am[0] + am[3] ? clamp((R.hf(am[1], am[2]) + 1 - h0 - (hole ? .5 : 1)) / Math.max(6, Math.hypot(am[1] - x, am[2] - y)), -.35, .3) : 0; m.pit = (m.pit || 0) + (pt - (m.pit || 0)) * (1 - Math.exp(-(m.tm < 0 ? dt : clamp(tm - m.tm, 0, .5)) * 6)); const HH = m.tb && od === 0 && still ? (q, w) => H(q, w) + m.tb : H;
        if (q === 'cross') m.cp = this.wireStep(x, y, a); if (p === POSE.RUN && this.tub[key]) { const c = this.tub[key]; if (c.p && tm > c.t && tm - c.t < 3) this.tubeIn(c); } /* 다 놓고 뛰어 물러난다 */ if (jb && q === 'prone') { q = jb; m.am = null; if (jb === 'charge') { let c = this.tub[key]; if (!c || tm < c.t0 || tm - c.t > 3) c = this.tub[key] = { t0: tm, i: u.id }; c.t = tm; c.n = c.r = 0; m.jf = c.f = clamp((tm - c.t0) / BRCH.lay, 0, 1); } } // 길을 내는 일. 폭약은 놓는 시간에 맞춰 밀어 넣는다
        this.live(m, q, x, y, ha, tm, dt, hold ? w : null, u.s, hat, Q, st, HH, !on, every); m.mw = hold ? w : null;
        if (emp && !set && od < 2 && !on && !hurt && m.J && df < 200) this.load(m, emp, od);
        if (m.mw && df < 400) this.muzzle(m, key, w, tm); if (jb && df < 160) { this.tools(m); const c = q === 'charge' && this.tub[key]; if (c && m.J.tool) c.p = this.toolAt(m, m.J.tool[0]); }
      }
    }
    for (const [u, i, n, ci, ld] of RD) { // 차량에 탄 병사: 차체와 함께 기울고 흔들린다
      const c = sim.units[ci], P = c.pose, q = seats(c.k)[n]; if (!P || !q) continue; const w = V3.add(P.o, mul3(P.B, [q[0], this.seatY(c.k, n), q[2]])); if (!vis(...w, 3)) continue; const cs = Math.cos(q[3]), sn = Math.sin(q[3]), F = V3.add(V3.mul(P.B[0], cs), V3.mul(P.B[2], sn)), h = v[ci].h + q[3], df = far(w[0], w[2], w[1]), m = this.soldier(u.mi + i, w[0], w[2], h);
      this.live(m, q[4] ? 'ridek' : 'ride', w[0], w[2], h, tm, dt, this.held(u, i, tm, ld), u.s, this.hat(u, i), df < 50 * hiQ ? 1 : 0, this.stint(u.s), () => w[1], 0, this.every(this.seen(w[0], w[2], w[1])), 1, [F, P.B[1], V3.cross(F, P.B[1])]);
    }
    this.tubes(tm);
    this.houses.update(tm, occ, CUT, b => { if (this.rubDone[b.id]) return; this.rubDone[b.id] = 1; for (let j = b.j; j < b.j + b.h; j++) for (let i = b.i; i < b.i + b.w; i++) R.putYaw(this.stRub, (i + .5) * CELL, b.z, (j + .5) * CELL, hash2(i, j, 3) * TAU, 1.05, [1, 1, 1, 5]); });
    if (this.fr % 40 === 0 && this.A) { let n = 0, q = 0; const A = this.A; A.hf = R.hf; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const t = map.type(R.cam.x + i * 12, R.cam.y + j * 12); q++; if (t === T.BLDG) n += 2.2; else if (t === T.FOREST) n += 1; else if (t === T.RUBBLE) n += .8; } A.space = .22 + .6 * Math.min(1, n / q); }
    this.trench.update(sim, tm); this.obst.update(sim, tm, this.eyeS ?? -2); for (const [x, z, r] of this.obst.pops) { const [f, n, q] = this.basis(x, z, x, 0), y = R.hf(x, z), l = this.lay({ x, y: z, r }); if (r > .6) R.put(this.dynB.crater, x, y + .06, z, f, n, q, r, W1); R.put(this.dynB.decS, x, y + l[3], z, l[0], l[1], l[2], 1, [.17, .135, .10, hash2(x | 0, z | 0, 6)]); } // 지뢰가 터진 자리
    this.felled(tm); this.ncr = 0; for (const c of sim.craters) if (tm >= c.t) { this.ncr++; const [f, n, r] = this.basis(c.x, c.y, c.x, 0), y = R.hf(c.x, c.y); R.put(this.dynB.crater, c.x, y + .12, c.y, f, n, r, c.r, W1); const q = this.lay(c); R.put(this.dynB.decS, c.x, y + q[3], c.y, q[0], q[1], q[2], 1, R.env.snow ? [.30, .27, .24, hash2(c.x | 0, c.y | 0, 6)] : [.20, .155, .11, hash2(c.x | 0, c.y | 0, 6)]); }
    if (this.fortN === undefined || (sim.tick % 50 === 0) || this.fortS !== sim.started) { this.fortS = sim.started; this.fl = []; map.fort.forEach((f, i) => { if (f) this.fl.push(i); }); this.fortN = 1; }
    if (sim.holes && sim.holes.length) for (const o of this.pits(sim.holes)) { if (this.showFort && !this.showFort(o[2])) continue; R.putYaw(this.dynB[o[4] ? 'hole2' : 'hole'], o[0], R.hf(o[0], o[1]) - .05, o[1], o[3] ?? o[0], .72, W1); } else for (const i of this.fl) { const x = (i % map.nx + .5) * CELL, y = (((i / map.nx) | 0) + .5) * CELL; if (this.showFort && !this.showFort(i)) continue; for (const o of [[-1.8, -1], [1.8, 1], [.2, 2.6]]) R.putYaw(this.dynB.hole, x + o[0], R.hf(x + o[0], y + o[1]) - .05, y + o[1], i, .8, W1); }
    for (const o of sim.objs) R.putYaw(this.dynB.flag, o.x, R.hf(o.x, o.y), o.y, Math.sin(tm * .7) * .15 + .3, 1.3, o.vo === GE ? [.45, .5, .55, 0] : o.vo === SU ? [.72, .14, .1, 0] : [.85, .83, .75, 0]);
    this.turf(map);
  }
  // 자리의 높이. 정밀 모델은 보이는 차체 윗면에 맞춘다
  seatY(k, n) {
    const q = seats(k)[n], e = Ext.M[k]; if (UNITS[k].pax || !Ext.has(k) || !e || !e.ok || Ext.off) return q[1]; const C = e.sy || (e.sy = {}); if (C[n] !== undefined) return C[n]; let top = -9;
    for (const [dx, dz] of [[0, 0], [.14, 0], [-.14, 0]]) { const x = q[0] + dx, z = q[2] + dz, V = e.vh; for (let i = 0; i < V.length; i += 30) { const ax = V[i], az = V[i + 2], bx = V[i + 10] - ax, bz = V[i + 12] - az, cx = V[i + 20] - ax, cz = V[i + 22] - az, D = bx * cz - bz * cx; if (Math.abs(D) < 1e-9) continue; const u = ((x - ax) * cz - (z - az) * cx) / D, w = (bx * (z - az) - bz * (x - ax)) / D; if (u < 0 || w < 0 || u + w > 1) continue; const y = V[i + 1] + u * (V[i + 11] - V[i + 1]) + w * (V[i + 21] - V[i + 1]); if (y > top && y < q[1] + .45) top = y; } } return C[n] = top > .5 ? top : q[1];
  }
  // 전차장 해치의 자리. 정밀 모델은 보이는 포탑 윗면에 맞춘다
  hatchAt(k) {
    const m = vehModel(k), c = m.hc; if (!c) return null; const e = Ext.M[k]; if (!Ext.has(k) || !e || !e.ok || Ext.off) return c; if (e.hc) return e.hc; const v = e.vt, X = c.x + m.piv[0] - e.piv[0], Y = c.y + m.piv[1] - e.piv[1], H = HATCH[k] || [X, c.z + (m.piv[2] || 0) - (e.piv[2] || 0), c.r]; let top = -9;
    for (let i = 0; i < v.length; i += 10) if (Math.hypot(v[i] - H[0], v[i + 2] - H[1]) < H[2] && v[i + 1] < Y + .3) top = Math.max(top, v[i + 1]); return e.hc = { p: 1, x: H[0], y: H[3] ?? (top > -9 ? top : Y), z: H[1], r: H[2] };
  }
  // 해치를 연 전차장: 뚜껑, 어두운 입구, 상반신. g 0..1 로 올라온다
  cmdr(k, s, id, g, bo, B, to, T, tm, dt, Q, tint) {
    const h = this.hatchAt(k); if (!h || UNITS[k].open) return; const R = this.R, F = h.p ? T : B, O = h.p ? to : bo, at = (x, y, z) => V3.add(O, mul3(F, [x, y, z])), W1 = [1, 1, 1, 0], lt = Ext.has(k) && Ext.M[k] && Ext.M[k].ok ? this.tintV(s) : tint, L = LID[k], w = smooth(0, .45, g) * 1.85;
    if (L === 'w') { // T-34 1941년형: 포탑 윗면 절반을 차지하는 큰 해치 하나가 앞으로 젖혀진다
      const f = V3.sub(V3.mul(F[1], Math.sin(w)), V3.mul(F[0], Math.cos(w))), r2 = V3.mul(F[2], -1), n2 = V3.cross(r2, f); R.put(this.lazy('HHOLEW', () => { const b = new MB(); b.box(0, .004, 0, .48, .012, .76, [.035, .034, .03], 0); return b.v; }), ...at(h.x, h.y, 0), F[0], F[1], F[2], 1, W1);
      R.put(this.lazy('HLIDW', () => { const b = new VB(); b.box(.27, .035, 0, .52, .05, .8, VC.Q, 4); b.box(.27, .0, 0, .42, .03, .68, VC.D, 4); b.box(.12, .075, .22, .12, .05, .12, VC.R, 4); for (const z of [-.27, .27]) b.box(0, .02, z, .08, .08, .14, VC.R, 4); return b.v; }), ...at(h.x + .27, h.y + .02, 0), f, n2, r2, 1, lt);
    } else {
      R.put(this.lazy('HHOLE', () => { const b = new MB(); b.lathe([0, 0, 0], [0, 1, 0], [[0, 1.06], [.05, 1.06], [.05, .96], [.012, .95], [.01, .01]], 20, [.035, .034, .03], 0); return b.v; }), ...at(h.x, h.y, h.z), F[0], F[1], F[2], h.r, W1);
      const lid = (half, a) => { const f = V3.add(V3.mul(F[0], Math.cos(a)), V3.mul(F[2], Math.sin(a))), f2 = V3.add(V3.mul(f, Math.cos(w)), V3.mul(F[1], Math.sin(w))), r2 = V3.cross(f, F[1]), n2 = V3.cross(r2, f2), p = V3.sub(at(h.x, h.y + .03, h.z), V3.mul(f, h.r * 1.04)); R.put(this.lazy('HLID' + half, () => { const b = new VB(), c = half ? 0 : 1; if (half) { // 반원판: 윗면, 아랫면, 둥근 테두리
          const n = 14, P = []; for (let i = 0; i <= n; i++) { const q = -Math.PI / 2 + i / n * Math.PI; P.push([Math.cos(q), Math.sin(q)]); } const tri = (A, N, k) => { for (const v of A) b.vtx(v, N, k, 4); };
          for (let i = 0; i < n; i++) { const [p, q] = [P[i], P[i + 1]], N = V3.norm([p[0] + q[0], 0, p[1] + q[1]]); tri([[0, .11, 0], [q[0], .11, q[1]], [p[0], .11, p[1]]], [0, 1, 0], VC.Q); tri([[0, 0, 0], [p[0], 0, p[1]], [q[0], 0, q[1]]], [0, -1, 0], VC.D); tri([[p[0], 0, p[1]], [p[0], .11, p[1]], [q[0], .11, q[1]]], N, VC.Q); tri([[p[0], 0, p[1]], [q[0], .11, q[1]], [q[0], 0, q[1]]], N, VC.Q); }
          b.box(.42, -.04, 0, .34, .08, .5, VC.st, 5); } else { b.lathe([1, 0, 0], [0, 1, 0], [[0, 1], [.1, 1.02], [.16, .8]], 20, VC.Q, 4); b.lathe([1, 0, 0], [0, -1, 0], [[0, .82], [.05, .8]], 18, VC.D, 4); b.box(1.1, -.07, 0, .5, .07, .12, VC.st, 5); } b.box(0, .02, 0, .14, .12, .5, VC.R, 4); return b.v; }), ...p, f2, n2, r2, h.r, lt); };
      if (L === 's') { lid(1, Math.PI / 2); lid(1, -Math.PI / 2); } else if (L !== 'n') lid(0, L === 'f' ? Math.PI : 0);
    }
    const up = smooth(.3, 1, g); if (up < .05) return; const b = at(h.x - (L === 'f' ? .02 : -.02), h.y - 1.13 - .75 * (1 - up), h.z), wn = this.sim.cfg.season === 'winter', hat = s === GE ? 'panzer' : 'tanker', tn = s === GE ? [.13, .135, .14, 0] : wn ? [.42, .38, .28, 0] : [.3, .33, .3, 0];
    const mn = this.soldier(id, b[0], b[2], 0); mn.crew = 1; const m = this.live(mn, 'cmdr', b[0], b[2], 0, tm, dt, null, s, hat, Q, tn, () => b[1], 0, 1, 1, F);
    if (m.bino > .7 && m.J) { const J = m.J, c = V3.mul(V3.add(J.wR, J.wL), .5), z = V3.norm(V3.sub(J.wR, J.wL)), f = V3.norm(V3.cross([0, 1, 0], z)), D = p => mul3(F, p); R.put(this.lazy('BINO', () => { const b = new MB(); for (const q of [-.032, .032]) b.lathe([-.06, 0, q], [1, 0, 0], [[0, .014], [.03, .016], [.06, .024], [.13, .027], [.131, .02]], 10, [.07, .07, .065], 5); b.box(0, 0, 0, .03, .02, .06, [.07, .07, .065], 5); return b.v; }), ...V3.add([b[0], b[1], b[2]], D(V3.add(c, V3.mul(f, .05)))), D(f), D([0, 1, 0]), D(z), 1, W1); }
  }
  tintV(s) { return this.sim.cfg.season === 'winter' ? [.8, .8, .78, 0] : s === GE ? [.42, .41, .38, 0] : [.3, .33, .22, 0]; }
  // 시각 tm 에 손에 든 무기. 되감아 볼 때도 그때 것을 보인다. ld: 대전차 화기를 맡은 병사
  held(u, i, tm, ld) {
    const m = u.men[i], h = m.wh && m.wh.find(q => tm < q[0]), w = h ? h[1] : m.w, key = u.id + ',' + i, F = this.fst[key], S = this.shots[key]; if (F !== undefined && tm >= F && tm < F + 1.6) return 'faust';
    if (ld && !(S && tm >= S[0] && tm < S[0] + 2.2)) return UNITS[u.k].at; return w === 'maxim' ? null : w === 'hmg34' ? 'mg34' : w === 'hmg42' ? 'mg42' : w;
  }
  // 쓰러진 병사는 들고 있던 것을 떨어뜨리고, 넘겨받는 병사가 집어 갈 때까지 그대로 둔다
  arms(u, i, m, tm, ld, dn, dp, mo) {
    const w = this.held(u, i, tm, ld); if (!dn) { m.lw = dp || mo ? null : [w, tm]; const h = u.men[i].wh; return dp === 2 ? h && h[h.length - 1][1] || (u.s === GE ? 'p38' : 'tt33') : dp || mo ? null : w; } // 거치 총으로 가는 중이면 아직 제 총을 들고 있다
    if (m.lw && tm >= m.lw[1] && tm < m.lw[1] + HAND) return m.lw[0]; return u.we && tm >= u.we[0] && (u.men[i].w[0] === 'h' || u.men[i].w === 'maxim') ? null : w;
  }
  // 옮길 때는 나눠 진다: 사수는 포신, 부사수는 포판이나 삼각대
  load(m, k, od) {
    const hv = k[0] === 'h', J = m.J, D = p => mul3(m.B, p), F = J.cF; if (k === 'maxim' || hv && !od) return; const big = k === 'm81' || k === 'm82', g = k === 'm81' || k === 'm50g' ? [.42, .42, .38] : [.29, .35, .21];
    const q = this.lazy('LD' + (hv ? 'h' : k) + od, () => { const b = new MB(); if (hv) { const c = [.36, .37, .34]; b.box(0, 0, 0, .06, .5, .07, c, 5); for (const s of [-1, 1]) b.tube([[0, .22, s * .05], [-.02, -.42, s * .13]], .018, 6, c, 5); b.tube([[.02, .2, 0], [.02, -.4, 0]], .02, 6, c, 5); }
      else if (!od) { const L = big ? 1.14 : .55, r = big ? .05 : .03; b.tube([[-L * .55, 0, 0], [L * .45, 0, 0]], [r, r * .95], 14, g, 1); b.lathe([L * .45, 0, 0], [1, 0, 0], [[-.03, r * 1.15], [0, r * 1.15], [.001, r * .8], [-.05, r * .75]], 14, WC.st, 5, { cap: 0 }); }
      else b.lathe([0, 0, 0], [-1, 0, 0], [[0, big ? .28 : .15], [.04, big ? .26 : .14], [.06, .08]], 14, g, 1); return b.v; });
    const p = hv || od ? V3.add(J.nb, V3.add(V3.mul(F[0], -.24), V3.mul(F[1], -.24))) : V3.add(J.nb, V3.add(V3.mul(F[2], .17), V3.mul(F[1], big ? .06 : .03))); this.R.put(q, ...this.wp(m, p), D(F[0]), D(F[1]), D(F[2]), 1, [1, 1, 1, 0]);
  }
  // 카메라 주변 풀밭 (js/terrain.js 의 Turf)
  turf() { (this.tf = this.tf || new Turf(this)).update(); }
}

class FX {
  constructor(R, A) { this.R = R; this.A = A; this.P = []; this.tr = []; this.txt = []; this.lt = []; this.lq = []; this.buf = new Float32Array(9000 * 16); this.raw = new Float32Array(9000 * 16); this.key = new Float32Array(9000); this.ord = []; this.n = 0; }
  clear() { this.P = []; this.tr = []; this.txt = []; this.lt = []; this.lq = []; this.R.lights = []; }
  add(t, life, p, v, g, s0, s1, c, a, o = {}) { if (this.P.length < 7000) this.P.push({ t, life, p, v, g, s0, s1, c, a, dr: o.dr || 0, glow: o.glow || 0, sd: Math.random(), hard: o.hard || 0, y0: o.y0, ty: o.ty ?? (o.hard ? o.glow ? FT.SPARK : FT.CHUNK : o.glow ? FT.GLOW : s1 > .8 ? FT.BILLOW : FT.WISP), h: o.h || 0, hl: o.hl || 1, gr: o.gr || 0, b: o.b || 0, w: o.w || 0, al: o.al || null, st: o.st || 1, fi: o.fi || 0 }); }
  // 종류(ty)는 js/fx.js 의 FT. h·hl 뜨거움과 식는 시간, gr 커지는 빠르기, b 떠오르는 속도, w 바람을 타는 정도, al 세울 방향, st 길이 비, fi 나타나는 시간
  late(t, f) { this.lq.push([t, f]); } // 화면이 그 시각에 닿으면 실행
  light(t, d, p, r, c) { this.lt.push({ t, d, p, r, c }); }
  sm(t, x, y, z, n, c, sz, life, sp, up, a0 = .5) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = Math.random(); this.add(t, life * (.6 + .7 * Math.random()), [x + Math.cos(a) * sz * .3 * q, y + q * sz * .4, z + Math.sin(a) * sz * .3 * q], [Math.cos(a) * sp * q + .5, up * (.4 + Math.random()), Math.sin(a) * sp * q], 0, sz * .45, sz * (1 + Math.random() * .6), V3.mul(c, .8 + .4 * Math.random()), a0, { dr: 1.6 }); } }
  // 이벤트 처리. see(uid): 화면에 보이는가
  handle(e, sim, see, side) {
    const R = this.R, t = e.t, A = this.A, hf = R.hf, W = R.W, near = (x, z) => Math.hypot(x - R.eye[0], z - R.eye[2]), rnd = k => (Math.random() - .5) * k, soil = R.env.snow ? [.8, .82, .85] : R.env.wet > .5 ? [.3, .24, .18] : [.48, .39, .28];
    if (e.k === 'sa') {
      const w = SA[e.w], u = sim.units[e.u], n = e.n || w.b, D = dist2d(e.x, e.y, e.tx, e.ty) || 1, dx = (e.tx - e.x) / D, dz = (e.ty - e.y) / D, gy = [POSE.PRONE, POSE.CRAWL].includes(e.p) ? .3 : e.p === POSE.KNEEL ? 1.05 : e.p === POSE.HOLE ? .8 : 1.35, bl = u.cls === 'veh' ? null : gy, fx = u.cls === 'veh' ? 1.2 : .33 + muzzleOf(e.w)[0], em = (e.w[0] === 'h' || e.w === 'maxim' || u.cls === 'veh') && W.muz[u.id];
      W.shots[e.u + ',' + e.i] = [t, n, w.rpm ? 60 / w.rpm : .45]; const mm = e.i >= 0 && !em && W.mzl[e.u + ',' + e.i], m0 = em && u.cls !== 'veh' ? em.slice() : mm ? mm.slice() : [e.x + dx * (u.cls === 'veh' ? 1.6 : fx), sim.map.hAt(e.x, e.y) + (bl === null ? UNITS[u.k].dim[2] * .75 : sim.floor(u) + bl), e.y + dz * (u.cls === 'veh' ? 1.6 : fx)], y1 = hf(e.tx, e.ty) + .8, gap = w.rpm ? 60 / w.rpm : .45, cl = near(e.x, e.y) * R.zk; // 배율로 당겨 보면 그만큼 가까이 있는 것처럼 자세히 그린다
      const key = e.u + ',' + e.i; if (e.i >= 0) W.aim[key] = [t, e.tx, e.ty, n * gap + 2.2];
      const bp = i => e.b && e.b.length > i * 4 + 3 ? [e.b[i * 4], e.b[i * 4 + 2], e.b[i * 4 + 1], e.b[i * 4 + 3]] : [e.tx, y1 - .7, e.ty, 1]; // 시뮬레이션이 계산한 그 탄의 끝점
      for (let i = 0; i < n; i++) { const dl = i * gap, tc = w.rpm ? (i % 4 === 0) : Math.random() < .12, V = see(e.u);
        // 총구 효과는 그 발이 나가는 순간의 총구 자리에서 만든다. 연사 중에도 사수와 함께 움직인다
        const hb = bp(i), hd = Math.hypot(hb[0] - m0[0], hb[2] - m0[2]) / w.mv;
        if (tc || V && cl < 420) this.late(t + dl, tm => {
          const q = u.cls === 'veh' ? (e.bw && W.bow[u.id] || W.cox[u.id]) : em ? W.muz[u.id] : W.mzl[key], ok = q && (q.t === undefined || Math.abs(tm - q.t) < .12), p = ok ? [q[0], q[1], q[2]] : m0, vx = ok && q.v ? q.v[0] : 0, vz = ok && q.v ? q.v[1] : 0;
          const cc = u.s === GE ? [1.5, 1.15, .5] : [.7, 1.45, .6], b = bp(i), dd = Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) || 1, ft = dd / w.mv;
          if (tc) { this.tr.push({ t: t + dl, d: ft, a: p, b, c: cc, l: 9, w: .8 }); if (b[3] === 1 && dd > 60 && Math.random() < .4) { const a = Math.random() * .5 - .25, L = 40 + Math.random() * 110, ux = (b[0] - p[0]) / dd, uz = (b[2] - p[2]) / dd; this.tr.push({ t: t + dl + ft, d: L / (w.mv * .4), a: b.slice(0, 3), b: [b[0] + (ux - uz * a) * L, b[1] + L * (.1 + Math.random() * .35), b[2] + (uz + ux * a) * L], c: cc, l: 5, w: .55 }); } }
          else if (V && cl < 320) this.tr.push({ t: t + dl, d: ft, a: p, b, c: [.5, .48, .42], l: 3.5, w: .22 }); // 예광탄이 아닌 탄은 희미하게만, 320m 안에서만 보인다
          if (V && cl < 420) { this.add(tm, .05, V3.add(p, [dx * .04, 0, dz * .04]), [dx * 2 + vx, 0, dz * 2 + vz], 0, .16, .34, [1.4, .95, .4], .9, { glow: 1 }); if (cl < 160) { this.add(tm, .5 + Math.random() * .5, p, [dx * 2.2 + rnd(.6) + vx * .4, .35, dz * 2.2 + rnd(.6) + vz * .4], 0, .05, .42, [.72, .71, .68], .16, { dr: 4 }); this.light(tm, .05, p, 9, [5, 3.2, 1.3]); } if (cl < 45) { const bk = u.cls === 'veh' ? .1 : w.len / 1000 - .4; this.add(tm, 1.1, [p[0] - dx * bk, p[1], p[2] - dz * bk], [-dz * (1.4 + Math.random()) + vx, 1.6 + Math.random(), dx * (1.4 + Math.random()) + vz], -9.8, .014, .014, [.85, .62, .25], 1, { hard: 1 }); } }
        });
        if (hb[3] && near(hb[0], hb[2]) < 450) this.strike(t + dl + hd, hb, dx, dz, soil, near(hb[0], hb[2]), i * gap + hd); }
      A.shot(e.w, n, m0[0], m0[1], m0[2], [e.tx, y1, e.ty]);
      this.bullets(e, t, sim, m0, n, gap, w.mv);
    } else if (e.k === 'rel') { const d = e.d || 0; W.rel[e.u + ',' + e.i] = [t + d, t + d + SA[e.w].rl]; if (see(e.u) && near(e.x, e.y) < 45) A.reload(e.w, e.x, hf(e.x, e.y) + 1, e.y, d); }
    else if (e.k === 'thr') W.thr[e.u + ',' + e.i] = t;
    else if (e.k === 'grz') W.grz[e.u + ',' + e.i] = [t + e.d, e.a];
    else if (e.k === 'mle') { (W.mle || (W.mle = {}))[e.u + ',' + e.i] = t; if (near(e.x, e.y) < 90) this.late(t + .28, () => A.melee(e.x, hf(e.x, e.y) + 1.2, e.y)); }
    else if (e.k === 'gun') { if (e.g === 'faust' && e.i >= 0) W.fst[e.u + ',' + e.i] = t;
      this.late(t, tm => { const t = tm; const g = GUN[e.g], u = sim.units[e.u], ca = Math.cos(e.a), sa = Math.sin(e.a), vv = u.cls === 'veh' && W.cox[u.id] ? W.cox[u.id].v : [0, 0], mz = u.cls === 'inf' && W.mzl[e.u + ',' + e.i], M = u.cls !== 'inf' ? W.muz[u.id] : mz && Math.abs(tm - mz.t) < .3 ? mz : null, x = M ? M[0] : e.x + ca, z = M ? M[2] : e.y + sa, y = M ? M[1] : e.z0, s = g.cal / 75;
      const D = dist2d(x, z, e.x1, e.y1), b = e.b || bal(e.g, 'ap'); this.tr.push({ t, d: Math.max(.05, balT(b, D)), bl: b, L: Math.max(1, D), a: [x, y, z], b: [e.x1, e.z1, e.y1], c: g.heat ? [1.4, .8, .4] : u.s === GE ? [1.6, 1.0, .5] : [1.6, .7, .35], l: g.heat ? 2 : 16, w: 1.5 + s, smk: g.heat });
      if (see(e.u) || g.cal > 30) this.gunFx(t, [x, y, z], ca, sa, vv, s, g, u, soil, u.cls !== 'inf');
      if (g.heat) { this.sm(t, e.x - ca * 2, y, e.y - sa * 2, 8, [.78, .77, .74], 1.4, 2.4, 2.5, .4, .45); this.add(t, .1, [e.x - ca * 1.2, y, e.y - sa * 1.2], [-ca * 8, 0, -sa * 8], 0, .3, .9, [1.6, .9, .35], .9, { glow: 1 }); } A.gun(g.cal, x, y, z, [e.x1, e.z1, e.y1], g.vel, g.heat); R.shake = Math.max(R.shake, clamp(.07 * s / (1 + near(x, z) / 9), 0, .12)); });
    } else if (e.k === 'mine') { // 지뢰. 땅속에서 터져 불빛은 짧고 흙이 좁고 높게 솟는다
      this.mn = e; const at = e.at, he = at ? 5 : .3, nr = near(e.x, e.y), y = hf(e.x, e.y), rn = Math.random, sn = R.env.snow; W.shock(t, e.x, e.y, he); this.boomFx({ x: e.x, y: e.y, he: at ? 2.6 : .22 }, t, sim, nr, soil); const d = sn ? [.42, .40, .38] : [.27, .21, .155];
      for (let i = 0; i < (at ? 9 : 5); i++) { const a = rn() * TAU, l = i < 3 ? .1 : .3; this.jet(t + .02 + rn() * .03, (at ? 1.3 : .8) + rn() * .5, [e.x, y - .1, e.y], V3.norm([Math.cos(a) * l, 1, Math.sin(a) * l]), (at ? 13 : 4.6) * (.7 + rn() * .5), V3.mul(d, .85 + rn() * .4), .9, .8); }
      A.boom(he, e.x, y, e.y); R.shake = Math.max(R.shake, clamp(.32 * Math.pow(he, .36) / (1 + nr / 16), 0, .4));
    } else if (e.k === 'boom') {
      if (this.mn && this.mn.t === t && this.mn.x === e.x && this.mn.y === e.y) return; // 지뢰의 폭발은 mine 이 이미 그렸다
      W.shock(t, e.x, e.y, e.he); W.tubeBoom(e.x, e.y, t);
      const s = Math.pow(e.he, .36), nr = near(e.x, e.y); this.boomFx(e, t, sim, nr, soil); A.boom(e.he, e.x, hf(e.x, e.y), e.y); R.shake = Math.max(R.shake, clamp(.32 * s / (1 + nr / 16), 0, .4));
    } else if (e.k === 'hit') this.hitFx(e, t, sim);
    else if (e.k === 'ko') { const nr = near(e.x, e.y); this.koFx(e, t, nr); if (e.burn) { A.boom(1.6, e.x, hf(e.x, e.y) + 1.6, e.y); R.shake = Math.max(R.shake, clamp(.35 / (1 + nr / 14), 0, .35)); } }
    else if (e.k === 'gko') { const y = hf(e.x, e.y) + .7; for (let i = 0; i < 26; i++) this.add(t, 1.4 + Math.random(), [e.x, y, e.y], [rnd(12), 3 + Math.random() * 8, rnd(12)], -9.8, .05 + Math.random() * .06, .05, [.14, .13, .12], 1, { hard: 1 }); this.sm(t, e.x, y, e.y, 14, [.2, .19, .18], 1.6, 6, 1.4, 1.8, .6); for (let i = 0; i < 12; i++) this.add(t + 1 + i * .9, 3, [e.x + rnd(.6), y, e.y + rnd(.6)], [.4, .9, rnd(.3)], 0, .15, 1.1, [.22, .21, .2], .3, { dr: .6 }); }
    else if (e.k === 'dust') this.sm(t, e.x, hf(e.x, e.y), e.y, 9, soil, .6 + e.cal / 45, 2, 2.2, 2.5, .5);
    else if (e.k === 'collapse') { this.collapseFx(e, t, sim, near(e.x, e.y)); A.collapse(e.x, 2, e.y); R.shake = Math.max(R.shake, clamp(.3 / (1 + near(e.x, e.y) / 20), 0, .3)); }
    else if (e.k === 'dug') { // 엄폐호가 무너진다: 통나무 조각이 튀고, 내려앉은 자리에서 흙먼지가 낮게 퍼진다. 모르는 엄폐호는 알리지 않는다
      if (W.trench.knows(e.id)) { const y = R.hg(e.x, e.y) + .5, c = [.42, .36, .29]; for (let i = 0; i < 34; i++) this.add(t, 1.2 + Math.random() * 1.1, [e.x + rnd(1.6), y, e.y + rnd(1.6)], [rnd(7), 3 + Math.random() * 7, rnd(7)], -9.8, .06 + Math.random() * .12, .06, [.24, .19, .13], 1, { hard: 1 }); this.sm(t, e.x, y, e.y, 16, c, 2.2, 3.4, 1.6, 3.2, .6); this.sm(t + .5, e.x, y - .3, e.y, 12, c, 2.8, 2.2, .7, 5, .4); this.late(t + .15, () => A.collapse(e.x, y, e.y)); R.shake = Math.max(R.shake, clamp(.25 / (1 + near(e.x, e.y) / 20), 0, .25)); }
    }
    else if (e.k === 'mortar') { const y = hf(e.x, e.y) + (MORT[UNITS[sim.units[e.u].k].mort].cal > 60 ? 1.1 : .57); W.mot[e.u] = t; this.add(t, .1, [e.x, y, e.y], [0, 3, 0], 0, .3, .8, [1.6, 1.05, .45], .8, { glow: 1 }); this.light(t, .1, [e.x, y, e.y], 12, [9, 5, 2]); this.sm(t, e.x, y, e.y, 7, [.7, .69, .66], .9, 2.2, .7, 1.4, .4); A.mortar(e.x, y, e.y, MORT[UNITS[sim.units[e.u].k].mort].cal); }
    else if (e.k === 'txt' && see(e.u)) this.txt.push({ t, u: e.u, s: e.s, c: e.c });
  }
  // 탄 하나가 박히는 자리. k: 1 땅 2 벽 3 나무 4 사람 6 방패 (5 차량은 bullets 에서)
  strike(t, b, dx, dz, soil, nr, dl) {
    if (b[3] === 7) { this.add(t, .4, [b[0], b[1], b[2]], [dx * .6, .4, dz * .6], -1, .04, .24, [.5, .46, .38], .45, { dr: 3 }); b = [b[0] + dx * 1.1, b[1], b[2] + dz * 1.1, 1]; } // 스친 탄: 옷에서 먼지가 일고 바로 뒤 땅에 박힌다
    const R = this.R, k = b[3], rnd = q => (Math.random() - .5) * q, p = [b[0], b[1], b[2]], far = nr > 200;
    if (k === 1) {
      if (R.W.map.type(p[0], p[2]) === T.WATER) { this.add(t, .55, p, [rnd(.4), 3.4, rnd(.4)], -9.8, .07, .3, [.85, .9, .93], .7, { dr: .5 }); return; }
      p[1] = R.hf(p[0], p[2]) + .05; const h = 1.6 + Math.random() * 1.8; const c = V3.mul(soil, 1.25); this.jet(t, .6 + Math.random() * .4, p, V3.norm([dx * .25 + rnd(.4), 1, dz * .25 + rnd(.4)]), h * .75, V3.mul(soil, .9), .95, .8); this.add(t, 1 + Math.random() * .6, p, [dx * .7 + rnd(.5), h * .6, dz * .7 + rnd(.5)], -.6, .12, .6, c, .5, { dr: 2, ty: FT.WISP, w: 1 });
      if (!far) for (let i = 0; i < 3; i++) this.add(t, .7, p, [rnd(2) + dx, 2 + Math.random() * 2.4, rnd(2) + dz], -9.8, .03, .025, V3.mul(soil, .5), 1, { hard: 1 });
    } else if (k === 2) { const c = [.6, .55, .48]; this.add(t, .9, p, [-dx * 1.6 + rnd(.5), .5, -dz * 1.6 + rnd(.5)], -.6, .08, .55, c, .6, { dr: 3 }); if (!far) for (let i = 0; i < 5; i++) this.add(t, .9, p, [-dx * (1 + Math.random() * 3) + rnd(2), 1 + Math.random() * 2, -dz * (1 + Math.random() * 3) + rnd(2)], -9.8, .03, .025, V3.mul(c, .7), 1, { hard: 1 }); }
    else if (k === 3) { this.add(t, .6, p, [-dx + rnd(.5), .4, -dz + rnd(.5)], -1, .06, .32, [.52, .42, .3], .5, { dr: 3 }); if (!far) for (let i = 0; i < 5; i++) this.add(t, .9, p, [-dx * 2.4 * Math.random() + rnd(2.4), 1 + Math.random() * 2, -dz * 2.4 * Math.random() + rnd(2.4)], -9.8, .03, .02, [.62, .47, .28], 1, { hard: 1 }); }
    else if (k === 4) this.add(t, .45, p, [dx * .8, .3, dz * .8], -1.5, .05, .26, [.3, .2, .17], .5, { dr: 3 });
    else if (k === 6) { for (let i = 0; i < 7; i++) this.add(t, .15 + Math.random() * .2, p, [-dx * 5 + rnd(8), Math.random() * 4, -dz * 5 + rnd(8)], -9, .016, .008, [2, 1.4, .6], 1, { glow: 1, hard: 1 }); this.A.ping(...p, dl); }
  }
  // 소총·기관총탄이 차량을 때릴 때: 실제 표면에 자국과 불똥, 땡그랑 소리
  bullets(e, t, sim, m, n, gap, mv) {
    const R = this.R; if (!e.b) return; for (const u of sim.units) {
      if (u.cls !== 'veh' || !u.pose || u.st === ST.OFF || Math.hypot(u.x - R.eye[0], u.y - R.eye[2]) > 500) continue; const { B, o, T, to } = u.pose, d = UNITS[u.k], a = V3.sub(m, o), H = R.W.saH, S = H[u.id] || (H[u.id] = []);
      for (let i = 0; i < n; i++) { if (e.b[i * 4 + 3] !== 5 || dist2d(e.b[i * 4], e.b[i * 4 + 1], u.x, u.y) > d.dim[0] * .6 + 1) continue; const q = [e.b[i * 4], e.b[i * 4 + 2], e.b[i * 4 + 1]], fl = Math.hypot(q[0] - m[0], q[2] - m[2]) / mv, D = V3.norm(V3.sub(q, m)), st = V3.add(q, V3.mul(D, -9)), rel = V3.sub(st, o), tur = Math.atan2(V3.dot(T[0], B[2]), V3.dot(T[0], B[0])), lo = inv3(B, rel), ld = inv3(B, D), h = vehRay(u.k, lo, ld, tur)[0]; if (!h) continue;
        const tt = t + i * gap + fl, w = h.part ? V3.add(to, mul3(T, h.p)) : V3.add(o, mul3(B, h.p)), wn = mul3(h.part ? T : B, h.n), z = zoneOf(u.k, h); if (z !== 'run') { S.push({ t: tt, p: h.part, q: h.p, n: h.n, d: h.part ? toTur(ld, null, tur) : ld, c: 8, r: 'sa' }); if (S.length > 60) S.splice(0, 20); }
        for (let j = 0; j < 7; j++) this.add(tt, .12 + Math.random() * .22, w, [wn[0] * 5 + (Math.random() - .5) * 9, wn[1] * 5 + Math.random() * 4, wn[2] * 5 + (Math.random() - .5) * 9], -9, .016, .008, [2, 1.4, .6], 1, { glow: 1, hard: 1 }); this.A.ping(w[0], w[1], w[2], i * gap + fl); }
    }
  }
  // 피탄 효과: 맞은 판의 방향으로 불똥이 튀고, 결과에 따라 모양이 다르다
  hitFx(e, t, sim) {
    const R = this.R, p = [e.x, e.z, e.y], n = e.n || [0, 1, 0], f = e.rf || n, z = clamp(e.cal / 75, .25, 2), K = e.r || (e.pen ? 'pen' : 'ric'), rnd = k => (Math.random() - .5) * k, near = Math.hypot(e.x - R.eye[0], e.y - R.eye[2]), N = near > 500 ? .5 : 1;
    const spark = (c, dir, v, sp, life, s = .03) => { for (let i = 0; i < c * N; i++) { const q = v * (.25 + Math.random()); this.add(t, life * (.35 + Math.random()), p, [dir[0] * q + rnd(sp), dir[1] * q + rnd(sp) + 1, dir[2] * q + rnd(sp)], -10, s * (.6 + Math.random() * .8), s * .4, [2, 1.3 + Math.random() * .4, .5], 1, { glow: 1, hard: 1 }); } };
    const flash = (s, c) => { this.add(t, .07, V3.add(p, V3.mul(n, .1)), [0, 0, 0], 0, .3 * s, .9 * s, c || [2, 1.6, .9], 1, { glow: 1 }); this.light(t, .1, V3.add(p, V3.mul(n, .5)), 9 + 9 * s, [20 * s, 14 * s, 6 * s]); };
    const flakes = c => { for (let i = 0; i < c * N; i++) this.add(t, 1.2, p, [n[0] * 3 + rnd(5), n[1] * 3 + Math.random() * 3, n[2] * 3 + rnd(5)], -9.8, .02 + Math.random() * .03 * z, .02, [.16, .15, .13], 1, { hard: 1 }); };
    if (K === 'pen' || K === 'part') { flash(1.5 * z); spark(46 * z, n, 13, 12, .5, .04); spark(20 * z, f, 20, 7, .4); flakes(10); for (let i = 0; i < 6; i++) this.add(t + i * .03, 1.4 + Math.random(), p, [n[0] * (2 + i) + rnd(.8), .7 + Math.random(), n[2] * (2 + i) + rnd(.8)], 0, .12 * z, .9 * z, [.2, .19, .18], .55, { dr: 2.4 }); if (K === 'pen' && e.u !== undefined) { for (let i = 0; i < 14; i++) this.add(t + .15 + i * .32, 1.6 + Math.random(), p, [n[0] * .5 + rnd(.2), .7 + Math.random() * .4, n[2] * .5 + rnd(.2)], 0, .06, .55 * z + .15, [.13, .125, .12], .42 * (1 - i / 15), { dr: 1 }); } }
    else if (K === 'ric') { flash(z); spark(50 * z, f, 26, 8, .55); spark(12, n, 8, 8, .35); flakes(6); if (e.cal > 18) { const L = 60 + Math.random() * 90; this.tr.push({ t: t + .01, d: L / 260, a: p, b: [p[0] + f[0] * L + rnd(14), p[1] + Math.max(f[1] * L, 4) + Math.random() * 12, p[2] + f[2] * L + rnd(14)], c: [1.6, .95, .4], l: 8, w: .7 + z * .5 }); } this.sm(t, ...p, 2, [.5, .48, .45], .4, 1.2, .8, .7, .4); }
    else if (K === 'run') { flash(z); spark(26 * z, n, 9, 9, .4); flakes(16); for (let i = 0; i < 5 * z; i++) this.add(t, 1.6, p, [n[0] * 5 + rnd(6), 2 + Math.random() * 6, n[2] * 5 + rnd(6)], -9.8, .06 + Math.random() * .05, .06, [.1, .095, .09], 1, { hard: 1 }); this.sm(t, ...p, 6, R.env.snow ? [.8, .82, .85] : [.45, .38, .29], .8 * z, 1.8, 1.4, 1, .45); }
    else { flash(1.1 * z); spark(40 * z, n, 9, 13, .4); flakes(8); this.sm(t, ...p, 3, [.42, .4, .38], .5 * z, 1.4, .8, .9, .45); }
    if (e.heat) { flash(2.4 * z); spark(60, n, 14, 16, .6, .05); this.sm(t, ...p, 8, [.2, .19, .18], 1, 2.6, 1.6, 1.4, .6); }
    this.A.hit(e, K); if (near < 60) R.shake = Math.max(R.shake, clamp(.1 * z / (1 + near / 8), 0, .12));
  }
  build(tm, sim, v, shown) {
    if (this.lq.length) { const L = this.lq; this.lq = []; for (const q of L) if (q[0] <= tm) q[1](tm); else if (q[0] < tm + 5) this.lq.push(q); }
    const R = this.R, B = this.buf; let n = 0; const LT = [];
    const K = this.key, Z = this.raw, E3 = R.eye, F3 = R.F, put = (x, y, z, s, c, a, rot, sd, ty = FT.WISP, age = 0, heat = 0, st = 1) => { if (n >= 8900) return; const o = n * 16; K[n++] = (x - E3[0]) * F3[0] + (y - E3[1]) * F3[1] + (z - E3[2]) * F3[2]; Z[o] = x; Z[o + 1] = y; Z[o + 2] = z; Z[o + 3] = s; Z[o + 4] = c[0]; Z[o + 5] = c[1]; Z[o + 6] = c[2]; Z[o + 7] = a; Z[o + 8] = rot; Z[o + 9] = ty; Z[o + 10] = age; Z[o + 11] = sd; Z[o + 12] = heat; Z[o + 13] = st; };
    const tilt = (x, y, z) => Math.atan2(-(x * R.R[0] + y * R.R[1] + z * R.R[2]), x * R.U[0] + y * R.U[1] + z * R.U[2]); // 화면에서 세로축이 그 방향을 보게 하는 각
    this.P = this.P.filter(p => tm < p.t + p.life + .05); for (const p of this.P) { const s = tm - p.t; if (s < 0) continue; const k = s / p.life; if (k > 1) continue;
      const e = p.dr ? Math.exp(-p.dr * s) : 1, q = p.dr ? (1 - e) / p.dr : s, w = p.w ? p.w * s * (1 - Math.exp(-s * .6)) : 0, x = p.p[0] + p.v[0] * q + w * .9, z = p.p[2] + p.v[2] * q + w * .36, y = p.p[1] + p.v[1] * q + .5 * p.g * s * s + p.b * s, ty = p.ty;
      if (ty === FT.CHUNK || ty === FT.SPARK) { const g = R.hf(x, z); if (y < g) { if (ty === FT.CHUNK) put(x, g + .02, z, p.s1, p.c, 1 - k * k, p.sd * 6, p.sd, ty); continue; } if (ty === FT.CHUNK) { put(x, y, z, lerp(p.s0, p.s1, k), p.c, 1, p.sd * 6 + s * 9 * (p.sd - .5), p.sd, ty); continue; }
        const vx = p.v[0] * e, vy = p.v[1] * e + p.g * s, vz = p.v[2] * e, sz = lerp(p.s0, p.s1, k), l = Math.hypot(vx, vy, vz); put(x, y, z, sz, p.c, p.a * (1 - k * k), tilt(vx, vy, vz), p.sd, ty, 0, 0, clamp(l * .016 / sz, 1, 14)); continue; }
      const sz = p.gr ? p.s1 + (p.s0 - p.s1) * Math.exp(-p.gr * s) : lerp(p.s0, p.s1, Math.sqrt(k)), rot = p.al ? tilt(p.al[0], p.al[1], p.al[2]) : p.sd * 6 + s * .25 * (p.sd - .5); if (ty === FT.FLASH || ty === FT.GLOW) { put(x, y, z, sz, p.c, p.a * (1 - k * k), rot, p.sd, ty, 0, 0, p.st); continue; }
      const f = p.a * Math.min(1, p.fi ? s / p.fi : s * 30 + .3) * (ty === FT.BILLOW ? 1 - smooth(.55, 1, k) : ty === FT.JET ? 1 - smooth(.3, 1, k) : (1 - k) * (1 - k * .3)); put(x, ty === FT.JET ? y : Math.max(y, R.hf(x, z) + sz * .25), z, sz, p.c, f, rot, p.sd, ty, ty === FT.BILLOW ? .05 + .95 * Math.pow(k, .8) : 0, p.h ? p.h * Math.max(0, 1 - s / p.hl) : 0, p.st); }
    for (const s of sim.smokes) { if (s.k) continue; const a = tm - s.t0; if (a < 0 || a > s.life) continue; const g = smooth(0, 9, a), f = 1 - smooth(s.life * .7, s.life, a); for (let i = 0; i < 26; i++) { const r = Math.sqrt(hash2(i, 1, 4)) * s.r * g, q = i * 2.4 + s.x; put(s.x + Math.cos(q) * r + a * .06, R.hf(s.x, s.y) + 1 + hash2(i, 2, 4) * 5.5 * g, s.y + Math.sin(q) * r, (2.5 + 3 * hash2(i, 3, 4)) * (.35 + .65 * g), [.86, .87, .88], .8 * f * Math.min(1, a), i + a * .03, hash2(i, 5, 5), i % 4 ? FT.BILLOW : FT.WISP, .35 + .3 * hash2(i, 6, 4) + .12 * Math.sin(a * .15 + i)); } }
    this.fires = []; for (const u of sim.units) { if (u.cls !== 'veh') continue; const s = v[u.id]; if (!shown(u, s)) continue; const y = R.hf(s.x, s.y);
      if (s.st === ST.BURN) this.burn(put, u, s, tm, y, LT);
      else if (s.st === ST.KO) for (let i = 0; i < 9; i++) { const k = (tm * .085 + i / 9) % 1, w = hash2(i, u.id, 3); put(s.x + k * k * 8 + Math.sin(i * 2.1 + tm * .3) * (.4 + k), y + 1.8 + k * 9, s.y + k * k * 3 + Math.cos(i * 1.7 + tm * .2) * (.4 + k), (.5 + k * 2.6) * (.8 + .4 * w), [.33, .32, .31], .5 * (1 - k) * Math.min(1, k * 9), i + tm * .1, w, i & 1 ? FT.WISP : FT.BILLOW, .3 + k * .6); }
      else if (s.st < ST.SURR) { const mv = s.spd > 1, L = UNITS[u.k].dim[0], c = Math.cos(s.h), q = Math.sin(s.h); if (mv) { const N = 12, w = (R.env.wet > .5 ? .08 : R.env.wet ? .16 : .3) * Math.min(1, s.spd / 6); for (let i = 0; i < N; i++) { const k = (tm * .5 + i / N) % 1, bk = L * .45 + k * s.spd * 1.9, sd = (i & 1 ? 1 : -1) * UNITS[u.k].dim[1] * .4 * (1 + k * .6); put(s.x - c * bk - q * sd + Math.sin(i * 5) * .4, y + .3 + k * 1.7, s.y - q * bk + c * sd, .45 + k * 2.3, R.env.snow ? [.92, .94, .97] : [.56, .47, .34], w * (1 - k) * Math.min(1, k * 8), i * 2 + k, hash2(i, 1, 1)); } } for (let i = 0; i < 4; i++) { const k = (tm * (mv ? 1.1 : .5) + i / 4) % 1; put(s.x - c * (L * .52 + k * 1.2), y + 1.1 + k * .9, s.y - q * (L * .52 + k * 1.2), .12 + k * .7, [.34, .33, .33], (mv ? .2 : .09) * (1 - k), i + k, hash2(i, 4, 1)); } } }
    if (R.env.snow && sim.cfg.weather === 'snow') for (let i = 0; i < 1600; i++) { const S = i < 700 ? 26 : 70, f = (a, o) => { const q = (a - o) % S; return o + (q < 0 ? q + S : q) - S / 2; }; put(f(hash2(i, 1, 1) * S + tm * 2.2 + Math.sin(tm + i) * .6, R.eye[0]), f(hash2(i, 2, 1) * S - tm * 2.2, R.eye[1]), f(hash2(i, 3, 1) * S + tm * .9, R.eye[2]), i < 700 ? .022 : .05, [.95, .97, 1], .85, 0, .5, FT.DOT); }
    const O = this.ord; O.length = n; for (let i = 0; i < n; i++) O[i] = i; O.sort((a, b) => K[b] - K[a]); for (let i = 0; i < n; i++) { const o = O[i] * 16; for (let k = 0, q = i * 16; k < 14; k++) B[q + k] = Z[o + k]; } this.n = n;
    this.lt = this.lt.filter(l => tm < l.t + l.d); for (const l of this.lt) { if (tm < l.t) continue; const k = 1 - (tm - l.t) / l.d; LT.push({ p: l.p, r: l.r, c: V3.mul(l.c, k * k) }); } const pw = l => (l.c[0] * l.r) / (6 + Math.hypot(l.p[0] - R.cam.x, l.p[2] - R.cam.y)); R.lights = LT.sort((a, b) => pw(b) - pw(a)).slice(0, 10);
    this.tr = this.tr.filter(q => tm < q.t + q.d + .1); for (const q of this.tr) { const s = tm - q.t; if (s < 0 || s > q.d) continue; const X = q.bl ? Math.min(q.L, balX(q.bl, s)) : 0, k = q.bl ? X / q.L : s / q.d, d = V3.sub(q.b, q.a), l = V3.dot(d, d) ** .5 || 1, p = V3.add(q.a, V3.mul(d, k)); let f = V3.mul(d, 1 / l); if (q.bl) { const h = balY(q.bl, q.L); p[1] += k * h - balY(q.bl, X); f = V3.norm(V3.add(f, [0, h / q.L - balS(q.bl, X), 0])); } // 포물선을 따라 날며 점점 느려진다
      if (q.smk && Math.random() < .7) this.add(tm, 1.4, p.slice(), [0, .3, 0], 0, .1, .5, [.8, .79, .76], .35); const dc = Math.hypot(p[0] - R.eye[0], p[1] - R.eye[1], p[2] - R.eye[2]) * R.zk, far = q.bl ? 0 : smooth(80, 360, dc), w = q.w * Math.max(.6, dc / 85) * (1 + far * .8), len = q.l * (1 + far * .7), br = 1 + far * .3, // 먼 총탄은 한 화소보다 가늘어져 사라지므로 조금 굵고 길고 밝게 그린다
        r = V3.norm(V3.cross(f, [0, 1, 0])); R.put(R.W.dynB.tracer, p[0], p[1], p[2], V3.mul(f, Math.min(len, l * k + .3)), V3.mul(V3.cross(r, f), w), V3.mul(r, w), 1, [q.c[0] * br, q.c[1] * br, q.c[2] * br, 4]); }
  }
}
Object.assign(FX.prototype, FxLib);
