'use strict';
// 지형 생성, 시야(LOS), 길찾기. 좌표: x 동쪽, y 남쪽, z 높이 (m). 서쪽이 독일군, 동쪽이 소련군.
const CELL = 8;
const T = { GRASS: 0, TALL: 1, WHEAT: 2, PLOW: 3, BRUSH: 4, FOREST: 5, ROAD: 6, PAVED: 7, MARSH: 8, WATER: 9, ICE: 10, BRIDGE: 11, RUBBLE: 12, BLDG: 13, ORCHARD: 14, DITCH: 15, RAIL: 16, FELL: 17 };
// inf/trk/whl 이동계수, con 은폐, cov 엄폐, op 시야차단(/m), ht 식생높이, bog 빠짐 위험
const TT = [
  { n: TR('풀밭'), inf: 1, trk: 1, whl: .75, con: .08, cov: .05, op: 0, ht: 0, bog: .3 },
  { n: TR('키 큰 풀'), inf: .95, trk: .95, whl: .65, con: .35, cov: .07, op: .006, ht: .9, bog: .4 },
  { n: TR('밀밭'), inf: .9, trk: .95, whl: .6, con: .5, cov: .06, op: .012, ht: 1.2, bog: .4 },
  { n: TR('경작지'), inf: .85, trk: .8, whl: .45, con: .1, cov: .12, op: 0, ht: 0, bog: 1 },
  { n: TR('덤불'), inf: .8, trk: .75, whl: .4, con: .55, cov: .15, op: .045, ht: 2, bog: .6 },
  { n: TR('숲'), inf: .7, trk: .3, whl: 0, con: .65, cov: .42, op: .05, ht: 13, bog: .9 },
  { n: TR('흙길'), inf: 1.1, trk: 1.3, whl: 1.3, con: 0, cov: .02, op: 0, ht: 0, bog: .15 },
  { n: TR('포장도로'), inf: 1.12, trk: 1.4, whl: 1.5, con: 0, cov: 0, op: 0, ht: 0, bog: 0 },
  { n: TR('늪'), inf: .4, trk: .18, whl: 0, con: .3, cov: .08, op: .004, ht: 1, bog: 6 },
  { n: TR('강'), inf: 0, trk: 0, whl: 0, con: 0, cov: 0, op: 0, ht: 0, bog: 0 },
  { n: TR('빙판'), inf: .7, trk: 0, whl: 0, con: 0, cov: 0, op: 0, ht: 0, bog: 0 },
  { n: TR('다리'), inf: 1, trk: 1, whl: 1, con: 0, cov: .1, op: 0, ht: 0, bog: 0 },
  { n: TR('폐허'), inf: .65, trk: .35, whl: 0, con: .6, cov: .58, op: .03, ht: 2.2, bog: .5 },
  { n: TR('건물'), inf: .7, trk: 0, whl: 0, con: .75, cov: .6, op: 0, ht: 0, bog: 0 },
  { n: TR('과수원'), inf: .95, trk: .7, whl: .4, con: .35, cov: .18, op: .014, ht: 5, bog: .5 },
  { n: TR('대전차호'), inf: .45, trk: 0, whl: 0, con: .4, cov: .6, op: 0, ht: 0, bog: 0 },
  { n: TR('철둑'), inf: .9, trk: .7, whl: .3, con: .15, cov: .3, op: 0, ht: 0, bog: .1 },
  { n: TR('쓰러진 나무'), inf: .55, trk: .3, whl: 0, con: .45, cov: .48, op: .02, ht: 1.6, bog: .6 },
];

const SHIFT = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]; // 정한 자리에 못 놓는 건물이 비켜 보는 순서
const WARC = Math.cos(52 * DEG); // 창 하나가 맡는 사격 범위: 벽에 수직인 방향에서 좌우 52도
class GameMap {
  constructor(p) {
    this.p = p; this.W = p.w; this.H = p.h;
    this.nx = p.w / CELL; this.ny = p.h / CELL;
    this.t = new Uint8Array(this.nx * this.ny);
    this.b = new Int16Array(this.nx * this.ny).fill(-1);
    this.fort = new Uint8Array(this.nx * this.ny); // 1 개인호
    this.vh = new Float32Array((this.nx + 1) * (this.ny + 1));
    this.down = new Uint8Array(this.nx * this.ny); // 쓰러진 둥치 (비트 0, 1)
    this.deck = 0; this.bld = []; this.roads = []; this.fields = []; this.objs = [];
    this.gen();
  }
  ci(x, y) { return clamp(Math.floor(y / CELL), 0, this.ny - 1) * this.nx + clamp(Math.floor(x / CELL), 0, this.nx - 1); }
  type(x, y) { return this.t[this.ci(x, y)]; }
  rawH(x, y) {
    const fx = clamp(x / CELL, 0, this.nx - .001), fy = clamp(y / CELL, 0, this.ny - .001);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, w = this.nx + 1, h = this.vh, k = j * w + i;
    const H0 = (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + w] * (1 - u) + h[k + w + 1] * u) * v; return this.line ? H0 + this.lineH(x, y) : H0;
  }
  // 대전차호(깊이 2.3m, 폭 8m)와 철둑(높이 1.1m)의 단면
  lineH(x, y) {
    const L = this.line, d = Math.abs(x - L.x(y)); if (d > 5) return 0;
    if (L.rail) return 1.1 * (1 - smooth(2, 5, d)); if (y < L.y0 || y > L.y1) return 0;
    return -2.3 * (1 - smooth(1.2, 4, d)) * smooth(L.y0, L.y0 + 9, y) * (1 - smooth(L.y1 - 9, L.y1, y)) * smooth(6, 10, Math.abs(y - L.gy));
  }
  hAt(x, y) { return this.t[this.ci(x, y)] === T.BRIDGE ? this.deck : this.rawH(x, y); }

  gen() {
    if (this.p.range) return this.genRange(); if (this.p.order) return this.genField();
    const p = this.p, r = new RNG(p.seed), { nx, ny, W, H, t } = this, s = p.seed;
    const th = p.theme, winter = p.season === 'winter';
    const land = p.mg >= 3 && LAND[p.id], amp = { steppe: 27, village: 19, forest: 19, marsh: 7, town: 12, city: 5 }[th];
    const w1 = nx + 1;
    if (!land) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = i * CELL, y = j * CELL;
      this.vh[j * w1 + i] = amp * (fbm(x / 230, y / 230, s) * 1.5 + .22 * fbm(x / 60, y / 60, s + 9, 2));
    }
    // 큰 전장: 완만하고 긴 능선을 더한다. 1km 넘게 트인 곳과 가려진 골짜기가 번갈아 나온다
    if (p.big && !land) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) this.vh[j * w1 + i] = this.vh[j * w1 + i] * .55 + amp * 2.1 * fbm(i * CELL / 560, j * CELL / 560, s + 31, 2);
    // 중심지 배치: 공격형은 방어측으로 치우친다
    const df = p.type === 'attack' ? (p.att === GE ? .64 : .36) : .5;
    const vx = W * df, vy = H * r.range(.42, .58);
    const back = p.type === 'attack' ? W * (p.att === GE ? .85 : .15) : W * .5;
    const cs = [[vx, vy, { steppe: 58, village: 84, forest: 72, marsh: 72, town: 120, city: 999 }[th]]];
    if (p.big) { cs.length = 0; for (const v of p.big.vil) cs.push([v[0] * W, v[1] * H, v[2]]); }
    else if (th !== 'city') cs.push([p.type === 'attack' ? back : vx + r.range(-30, 30), vy > H / 2 ? H * .2 : H * .8, 44]);
    // 강
    let riverX = null;
    if (th === 'marsh' || (p.river)) {
      const rx = W * (p.type === 'attack' ? (p.att === GE ? .47 : .53) : .5) + (p.type === 'attack' ? 0 : 70);
      riverX = y => rx + 26 * Math.sin(y / 95 + s) + 14 * Math.sin(y / 41 + s * 2);
    }
    if (land) this.relief(land, riverX);
    if (riverX) {
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const d = Math.abs(i * CELL - riverX(j * CELL)), k = j * w1 + i;
        this.vh[k] = lerp(-2.4, this.vh[k], smooth(8, 60, d) * .92 + (d > 13 ? .08 : 0));
      }
    }
    // 마을 터 고르기
    for (const [cx, cy, R] of cs) if (R < 900) {
      const h0 = this.rawH(cx, cy);
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const d = dist2d(i * CELL, j * CELL, cx, cy), k = j * w1 + i;
        if (d < R * 1.6) this.vh[k] = lerp(lerp(this.vh[k], h0, land ? .4 : .7), this.vh[k], smooth(R * .6, R * 1.6, d));
      }
    }
    // 식생
    let fT = { steppe: .625, village: .61, forest: .47, marsh: .55, town: .66, city: 2 }[th];
    const wd = (x, y) => { let n = fbm(x / 120, y / 120, s + 100); for (const [cx, cy, R] of cs) if (R < 900) n -= .25 * (1 - smooth(R * .8, R * 1.7, dist2d(x, y, cx, cy))); return n; };
    if (land && land.wood) { const N = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) N.push(wd((i + .5) * CELL, (j + .5) * CELL)); N.sort((a, b) => b - a); fT = N[Math.floor(N.length * land.wood)]; } // 숲의 몫을 그 지역에 맞춘다
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + .5) * CELL, y = (j + .5) * CELL, k = j * nx + i;
      const n = wd(x, y), g = fbm(x / 70, y / 70, s + 200);
      t[k] = n > fT ? T.FOREST : n > fT - .035 ? T.BRUSH : g > .6 && !winter ? T.TALL : hash2(i, j, s) < .018 ? T.BRUSH : T.GRASS;
      if (th === 'marsh' && n < .47 && this.rawH(x, y) < 3 && fbm(x / 50, y / 50, s + 300) > .47) t[k] = T.MARSH;
    }
    // 밭
    if (land && land.farm) this.farm({ share: land.farm, strip: land.strip, V: cs, s });
    const nf = land ? 0 : Math.round({ steppe: 11, village: 9, forest: 3, marsh: 3, town: 6, city: 0 }[th] * (p.big ? W * H / 9e5 : 1));
    for (let q = 0; q < nf; q++) {
      const fw = p.big ? r.int(10, 30) : r.int(8, 17), fh = p.big ? r.int(9, 24) : r.int(7, 14), fi = r.int(0, nx - fw), fj = r.int(0, ny - fh);
      const ty = p.season === 'summer' ? (r.chance(.75) ? T.WHEAT : T.PLOW) : winter ? T.GRASS : (r.chance(.6) ? T.PLOW : T.TALL);
      this.fields.push({ x: fi * CELL, y: fj * CELL, w: fw * CELL, h: fh * CELL, ty, dir: r.chance(.5) });
      for (let j = fj; j < fj + fh; j++) for (let i = fi; i < fi + fw; i++) {
        const k = j * nx + i, edge = j === fj || i === fi;
        if (t[k] === T.FOREST || t[k] === T.MARSH) continue;
        t[k] = edge && hash2(i, j, s + 5) < .3 ? T.BRUSH : ty;
      }
    }
    if (riverX) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const y = (j + .5) * CELL, d = Math.abs((i + .5) * CELL - riverX(y));
      if (d < 12.5) t[j * nx + i] = winter ? T.ICE : T.WATER;
      else if (d < 21 && hash2(i, j, s + 7) < .4) t[j * nx + i] = T.BRUSH;
    }
    // 도로
    const main = [], cross = [], ph = r.range(0, 6);
    if (p.big) for (const [i, L] of p.big.rds.entries()) this.addRoad(this.curve(L.map(q => typeof q === 'number' ? [cs[q][0], cs[q][1]] : [q[0] * W, q[1] * H]), i), i ? T.ROAD : p.big.pav ? T.PAVED : T.ROAD, i ? 5 : 6.5);
    else for (let x = -8; x <= W + 8; x += 8) main.push([x, clamp(vy + (th === 'city' ? 0 : 34 * Math.sin((x - vx) / 130) * smooth(0, 200, Math.abs(x - vx)) + 24 * Math.sin((x - vx) / 77)), 20, H - 20)]);
    if (!p.big) for (let y = -8; y <= H + 8; y += 8) {
      let x = vx + (th === 'city' ? 0 : 26 * Math.sin((y - vy) / 110));
      if (riverX) { const rx = riverX(y); if (Math.abs(x - rx) < 40) x = rx + (vx < rx ? -40 : 40); }
      else if (cs[1]) x = lerp(x, cs[1][0], smooth(vy, cs[1][1], y > vy === cs[1][1] > vy ? y : vy) * 1);
      cross.push([clamp(x, 16, W - 16), y]);
    }
    const paved = th === 'city' || th === 'town';
    if (!p.big) this.addRoad(main, paved ? T.PAVED : T.ROAD, paved ? 7 : 5.5), this.addRoad(cross, paved ? T.PAVED : T.ROAD, paved ? 7 : 5);
    if (th === 'city') {
      for (let x = vx % 72; x < W; x += 72) if (Math.abs(x - vx) > 30) this.addRoad([[x, -8], [x, H + 8]], T.PAVED, 6);
      for (let y = vy % 72; y < H; y += 72) if (Math.abs(y - vy) > 30) this.addRoad([[-8, y], [W + 8, y]], T.PAVED, 6);
    }
    if (riverX) this.deck = 1.2;
    if (p.ditch || p.rail) { // 남북으로 달리는 대전차호나 철길
      const f = p.ditch ? p.ditch[0] : p.rail, x0 = W * f, a = p.rail ? 10 : 16, wv = p.rail ? 260 : 120, X = y => x0 + a * Math.sin(y / wv + s), L = { x: X, rail: p.rail ? 1 : 0 };
      if (p.ditch) { L.y0 = H * p.ditch[1]; L.y1 = H * p.ditch[2]; L.gy = main.reduce((b, q) => Math.abs(q[0] - X(q[1])) < Math.abs(b[0] - X(b[1])) ? q : b)[1]; }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const y = (j + .5) * CELL, k = j * nx + i, d = Math.abs((i + .5) * CELL - X(y)); if (d > (p.rail ? 4.2 : 5.7) || t[k] === T.ROAD || t[k] === T.PAVED) continue; if (p.rail) t[k] = T.RAIL; else if (y > L.y0 && y < L.y1 && Math.abs(y - L.gy) > 9) t[k] = T.DITCH; }
      this.line = L;
    }
    // 건물
    const ruin = th === 'city' || p.y > 45;
    const free = (...a) => this.free(...a), put = (...a) => this.put(...a);
    if (th === 'city') {
      for (let j = 1; j < ny - 2; j++) for (let i = 1; i < nx - 2; i++) {
        if (!r.chance(p.mg >= 2 ? .3 : .16)) continue;
        const big = r.chance(.12), w = big ? 5 : r.int(2, 3), h = big ? 3 : r.int(2, 3);
        if (!free(i, j, w, h, 1)) continue;
        if (r.chance(.28)) { for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) t[b * nx + a] = T.RUBBLE; }
        else put(i, j, w, h, big ? 2 : r.int(2, 4), 'brick');
      }
      for (let k = 0; k < t.length; k++) if (t[k] === T.GRASS || t[k] === T.TALL) t[k] = hash2(k, 3, s) < .17 ? T.RUBBLE : hash2(k, 4, s) < .08 ? T.BRUSH : T.GRASS;
    } else for (const [cx, cy, R] of cs) {
      const bk = p.big && p.big.vil[cs.findIndex(c => c[0] === cx && c[1] === cy)][5] || .1;
      const cap = Math.round(th === 'town' ? R / 2.4 : R / 3); let made = 0;
      for (let q = 0; q < 2500 && made < cap; q++) {
        const rd = r.pick(this.roads), pt = r.pick(rd.pts);
        const d = dist2d(pt[0], pt[1], cx, cy); if (d > R) continue;
        const i = Math.floor((pt[0] + r.range(-24, 24)) / CELL), j = Math.floor((pt[1] + r.range(-24, 24)) / CELL);
        const brick = th === 'town' ? r.chance(.8) : r.chance(bk), barn = !brick && r.chance(.25);
        const w = brick ? r.int(1, 3) : barn ? 2 : 1, h = brick ? r.int(1, 2) : 1;
        if (!free(i, j, w, h, 1)) continue;
        if (ruin && r.chance(.3)) { for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) t[b * nx + a] = T.RUBBLE; }
        else put(i, j, w, h, brick ? r.int(2, 3) : 1, brick ? 'brick' : 'wood');
        made++;
      }
      for (let q = 0; q < R / 9; q++) {
        const i = Math.floor((cx + r.range(-R, R)) / CELL), j = Math.floor((cy + r.range(-R, R)) / CELL);
        if (free(i, j, 2, 2)) for (let b = j; b < j + 2; b++) for (let a = i; a < i + 2; a++) t[b * nx + a] = r.chance(.5) ? T.ORCHARD : T.BRUSH;
      }
    }
    // 목표 지점
    const names = { steppe: TR('집단농장'), village: TR('마을'), forest: TR('숲속 마을'), marsh: TR('강변 마을'), town: TR('시가지'), city: TR('중앙 광장') };
    if (p.big) { // 마을마다 하나, 그리고 서로 떨어진 가장 높은 곳들
      p.big.vil.forEach((v, i) => { if (v[4]) this.objs.push({ x: cs[i][0], y: cs[i][1], r: v[2] > 80 ? 48 : 38, n: v[3], pts: v[4] }); });
      for (const [f0, f1, g0, g1, pts] of p.big.hill) { let b = null, bh = -1e9; for (let y = H * g0; y < H * g1; y += 16) for (let x = W * f0; x < W * f1; x += 16) { const c = this.type(x, y), h = this.rawH(x, y); if (h > bh && c !== T.MARSH && c !== T.WATER && c !== T.FOREST && this.objs.every(o => dist2d(x, y, o.x, o.y) > 180)) { bh = h; b = [x, y]; } } if (b) this.objs.push({ x: b[0], y: b[1], r: 44, n: TR`${Math.round(land ? this.z0 + bh : 200 + bh)} 고지`, pts }); }
      return;
    }
    this.objs.push({ x: vx, y: vy, r: 40, n: p.names?.[0] || names[th], pts: 3 });
    let bx = 0, by = 0, bh = -1e9;
    const lo = p.type === 'attack' ? (p.att === GE ? .45 : .2) : .38, hi = p.type === 'attack' ? (p.att === GE ? .8 : .55) : .62;
    for (let y = 60; y < H - 60; y += 16) for (let x = W * lo; x < W * hi; x += 16) {
      const c = this.type(x, y), h = this.rawH(x, y);
      if (h > bh && dist2d(x, y, vx, vy) > 130 && c !== T.MARSH && c !== T.WATER) { bh = h; bx = x; by = y; }
    }
    this.objs.push({ x: bx, y: by, r: 36, n: th === 'city' ? TR('북측 공장') : TR`${Math.round(land ? this.z0 + bh : 100 + bh)} 고지`, pts: 2 });
    if (riverX) { const pt = main.find(q => q[0] >= riverX(q[1])); this.objs.push({ x: pt[0], y: pt[1], r: 32, n: TR('다리'), pts: 2 }); }
    else if (cs[1] && dist2d(cs[1][0], cs[1][1], bx, by) > 90) this.objs.push({ x: cs[1][0], y: cs[1][1], r: 32, n: TR('외곽 부락'), pts: 1 });
  }
  // 이 자리에 집을 지을 수 있는가
  free(i, j, w, h, pad = 0) {
    const { t, nx, ny, p } = this;
      for (let b = j - pad; b < j + h + pad; b++) for (let a = i - pad; a < i + w + pad; a++) {
        if (a < 1 || b < 1 || a >= nx - 1 || b >= ny - 1) return false;
        const c = t[b * nx + a];
        if (p.mg >= 2 && pad && (c === T.ROAD || c === T.PAVED) && (a < i || b < j || a >= i + w || b >= j + h)) continue; // 둘레의 길은 괜찮다. 나머지 칸도 마저 살펴 집이 겹치지 않게 한다
        if (c === T.ROAD || c === T.PAVED || c === T.WATER || c === T.ICE || c === T.BRIDGE || c === T.BLDG || c === T.MARSH || c >= T.DITCH) return pad && (c === T.ROAD || c === T.PAVED) && (a < i || b < j || a >= i + w || b >= j + h) ? true : false;
      }
      return true;
  }
  put(i, j, w, h, fl, kind) {
    const { t, nx } = this, w1 = nx + 1;
      const id = this.bld.length, hp = kind === 'wood' ? 26 * w * h : 60 * w * h;
      this.bld.push({ id, i, j, w, h, fl, kind, hp, hp0: hp, dead: 0, x: (i + w / 2) * CELL, y: (j + h / 2) * CELL });
      let hm = 0; for (let b = j; b <= j + h; b++) for (let a = i; a <= i + w; a++) hm += this.vh[b * w1 + a];
      hm /= (w + 1) * (h + 1);
      for (let b = j; b <= j + h; b++) for (let a = i; a <= i + w; a++) this.vh[b * w1 + a] = hm;
      this.bld[id].z = hm;
      for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) { t[b * nx + a] = T.BLDG; this.b[b * nx + a] = id; }
  }
  // 작전 지도의 한 조각으로 만든 전장 (OPERATIONS.md 의 field). 고도, 길, 물길, 숲, 마을은 자료대로, 밭과 덤불은 theme 과 seed 로 채운다
  genField() {
    const p = this.p, f = p.field || p.order.field, s = f.seed, r = new RNG(s), { nx, ny, W, H, t } = this, w1 = nx + 1, n = f.z.n, Z = f.z.m, winter = p.season === 'winter', z0 = Math.min(...Z) - 4; this.z0 = z0;
    // 64m 격자를 부드럽게 잇는다. 작은 굴곡은 엎드린 병사를 가려 줄 만큼만
    const zat = (i, j) => Z[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)], cub = (a, b, c, d, q) => b + .5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a)));
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = i * CELL, y = j * CELL, u = x / W * (n - 1), v = y / H * (n - 1), a = Math.min(n - 2, Math.floor(u)), b = Math.min(n - 2, Math.floor(v)), q = [-1, 0, 1, 2].map(e => cub(zat(a - 1, b + e), zat(a, b + e), zat(a + 1, b + e), zat(a + 2, b + e), u - a)); this.vh[j * w1 + i] = cub(...q, v - b) - z0 + 3.4 * (fbm(x / 95, y / 95, s + 9, 3) - .5) + 1.1 * (fbm(x / 34, y / 34, s + 19, 2) - .5); }
    const near = (L, x, y) => { let d = 1e9; for (let i = 0; i + 1 < L.length; i++) { const [ax, ay] = L[i], bx = L[i + 1][0] - ax, by = L[i + 1][1] - ay, q = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1), 0, 1); d = Math.min(d, Math.hypot(x - ax - bx * q, y - ay - by * q)); } return d; };
    const inside = (P, x, y) => { let c = false; for (let i = 0, k = P.length - 1; i < P.length; k = i++) if (P[i][1] > y !== P[k][1] > y && x < (P[k][0] - P[i][0]) * (y - P[i][1]) / (P[k][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    for (const w of f.water) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const d = near(w.p, i * CELL, j * CELL); if (d < 26) this.vh[j * w1 + i] -= (w.w > 4 ? 1.5 : .9) * (1 - smooth(w.w / 2 + 1, 26, d)); } // 물길이 파 놓은 골
    const V = f.vil.map(v => [v.pos[0], v.pos[1], v.r || 120, v]);
    for (const [cx, cy, R] of V) { const h0 = this.rawH(clamp(cx, 0, W), clamp(cy, 0, H)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const d = dist2d(i * CELL, j * CELL, cx, cy), k = j * w1 + i; if (d < R * 1.4) this.vh[k] = lerp(lerp(this.vh[k], h0, .35), this.vh[k], smooth(R * .5, R * 1.4, d)); } }
    // 숲은 자료대로. 덤불과 키 큰 풀은 난수로
    const bT = { steppe: .66, village: .62, forest: .57, marsh: .58, town: .64, city: .66 }[f.theme] || .62;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + .5) * CELL, y = (j + .5) * CELL, k = j * nx + i, jx = x + 18 * (fbm(x / 40, y / 40, s + 60, 2) - .5) * 2, jy = y + 18 * (fbm(x / 40, y / 40, s + 70, 2) - .5) * 2, wd = f.wood.some(P => inside(P, jx, jy));
      let b = fbm(x / 120, y / 120, s + 100); for (const [cx, cy, R] of V) b -= .2 * (1 - smooth(R * .8, R * 1.6, dist2d(x, y, cx, cy)));
      t[k] = wd ? (hash2(i, j, s + 3) < .06 ? T.BRUSH : T.FOREST) : b > bT + .05 ? T.FOREST : b > bT ? T.BRUSH : fbm(x / 70, y / 70, s + 200) > .6 && !winter ? T.TALL : hash2(i, j, s) < .02 ? T.BRUSH : T.GRASS;
    }
    // 농지의 몫은 자료가 없어 어림했다 [미확인]. 전선이 된 땅이라 거두거나 갈지 못한 밭이 섞인다
    if (p.mg >= 3) this.farm({ share: { steppe: .6, village: .6, forest: .35, marsh: .35, town: .4 }[f.theme] ?? .3, V, s, stay: .45, mown: [...p.order.goal.pos, 420] });
    const nf = p.mg >= 3 ? 0 : Math.round(({ steppe: 11, village: 9, forest: 3, marsh: 3, town: 6 }[f.theme] || 5) * W * H / 9e5);
    for (let q = 0; q < nf; q++) {
      const fw = r.int(10, 30), fh = r.int(9, 24), fi = r.int(0, nx - fw), fj = r.int(0, ny - fh), ty = p.season === 'summer' ? (r.chance(.75) ? T.WHEAT : T.PLOW) : winter ? T.GRASS : r.chance(.6) ? T.PLOW : T.TALL; this.fields.push({ x: fi * CELL, y: fj * CELL, w: fw * CELL, h: fh * CELL, ty, dir: r.chance(.5) });
      for (let j = fj; j < fj + fh; j++) for (let i = fi; i < fi + fw; i++) { const k = j * nx + i; if (t[k] === T.FOREST) continue; t[k] = (j === fj || i === fi) && hash2(i, j, s + 5) < .3 ? T.BRUSH : ty; }
    }
    // 물길: 걸어서 건너는 개울은 늪 칸으로 놓는다. 깊은 물은 강이고 길이 건너는 곳에 다리가 선다
    for (const w of f.water) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const d = near(w.p, (i + .5) * CELL, (j + .5) * CELL), k = j * nx + i; if (d < Math.max(w.w / 2, 4.2)) t[k] = w.wade ? T.MARSH : winter ? T.ICE : T.WATER; else if (d < 17 && hash2(i, j, s + 7) < .4) t[k] = T.BRUSH; }
    for (const L of f.rail) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (near(L, (i + .5) * CELL, (j + .5) * CELL) < 4.2) t[j * nx + i] = T.RAIL;
    const dense = L => { const O = [L[0]]; for (let i = 0; i + 1 < L.length; i++) { const [a, b] = L[i], [c, d] = L[i + 1], m = Math.max(1, Math.ceil(dist2d(a, b, c, d) / 8)); for (let q = 1; q <= m; q++) O.push([lerp(a, c, q / m), lerp(b, d, q / m)]); } return O; };
    for (const L of f.road) this.addRoad(dense(L.p), L.k === 'paved' ? T.PAVED : T.ROAD, L.k === 'paved' ? 6.5 : 5); if (!this.roads.length) this.roads.push({ pts: dense([[-8, H / 2], [W + 8, H / 2]]), ty: T.GRASS, w: 0 }); // 길이 없는 전장: 증원이 들어오는 줄로만 쓴다
    // 자리가 정해진 건물 (field.bld): 8m 칸에 맞추고, 길이나 물이나 다른 집에 걸리면 두 칸까지 비켜 보고, 그래도 안 되면 한 칸 줄인다. 있으면 마을을 난수로 채우지 않는다
    for (const q of f.bld || []) {
      const w0 = Math.max(1, Math.round(q.w / CELL)), h0 = Math.max(1, Math.round(q.h / CELL)), fl = clamp(q.fl || 1, 1, q.kind === 'brick' ? 4 : 1);
      find: for (const [w, h] of [[w0, h0], [w0 - 1, h0], [w0, h0 - 1]]) if (w && h) for (const [a, b] of SHIFT) {
        const i = Math.round(q.x / CELL - w / 2) + a, j = Math.round(q.y / CELL - h / 2) + b; if (!this.free(i, j, w, h)) continue;
        if (q.st) for (let d = j; d < j + h; d++) for (let c = i; c < i + w; c++) t[d * nx + c] = T.RUBBLE; else this.put(i, j, w, h, fl, q.kind === 'brick' ? 'brick' : 'wood'); break find;
      }
    }
    for (const [cx, cy, R, v] of V) {
      const P = this.roads.filter(q => q.w).flatMap(q => q.pts).filter(q => dist2d(q[0], q[1], cx, cy) < R), cap = f.bld ? 0 : Math.round(R / 3); let made = 0;
      for (let q = 0; q < 2500 && made < cap; q++) {
        const pt = P.length > 6 && q < 1800 ? r.pick(P) : [cx + r.range(-R, R) * .7, cy + r.range(-R, R) * .7], i = Math.floor((pt[0] + r.range(-24, 24)) / CELL), j = Math.floor((pt[1] + r.range(-24, 24)) / CELL), brick = r.chance(v.kind === 'brick' ? .8 : .06), barn = !brick && r.chance(.25), w = brick ? r.int(1, 3) : barn ? 2 : 1, h = brick ? r.int(1, 2) : 1;
        if (!this.free(i, j, w, h, 1)) continue; if (r.chance(.12)) { for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) t[b * nx + a] = T.RUBBLE; } else this.put(i, j, w, h, brick ? r.int(2, 3) : 1, brick ? 'brick' : 'wood'); made++;
      }
      for (let q = 0; q < R / 9; q++) { const i = Math.floor((cx + r.range(-R, R)) / CELL), j = Math.floor((cy + r.range(-R, R)) / CELL); if (this.free(i, j, 2, 2)) for (let b = j; b < j + 2; b++) for (let a = i; a < i + 2; a++) t[b * nx + a] = r.chance(.5) ? T.ORCHARD : T.BRUSH; }
    }
    const g = p.order.goal, [gx, gy] = g.pos; this.objs.push({ x: gx, y: gy, r: g.r, n: g.n || TR`${Math.round(z0 + this.rawH(gx, gy))} 고지`, pts: 3 });
  }
  // 점들을 부드럽게 잇는 길
  curve(P, n) {
    const O = [], s = this.p.seed + n * 17; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], L = dist2d(b[0], b[1], c[0], c[1]), m = Math.max(1, Math.ceil(L / 8)), nx = -(c[1] - b[1]) / L, ny = (c[0] - b[0]) / L; for (let q = 0; q < m; q++) { const t = q / m, f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t), w = Math.sin(Math.PI * t) * 16 * Math.sin(L * t / 70 + s); O.push([f(0) + nx * w, f(1) + ny * w]); } } O.push(P[P.length - 1]); return O;
  }
  addRoad(pts, ty, w) {
    this.roads.push({ pts, ty, w });
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.ceil(dist2d(ax, ay, bx, by) / 3);
      for (let q = 0; q <= n; q++) {
        const x = lerp(ax, bx, q / n), y = lerp(ay, by, q / n);
        if (x < 0 || y < 0 || x >= this.W || y >= this.H) continue;
        const k = this.ci(x, y);
        if (this.t[k] === T.WATER || this.t[k] === T.ICE || this.t[k] === T.BRIDGE) this.t[k] = T.BRIDGE; else this.t[k] = ty;
      }
    }
  }
  bldAt(x, y) { const id = this.b[this.ci(x, y)]; return id >= 0 && !this.bld[id].dead ? this.bld[id] : null; }
  // 나무 하나가 쓰러진다. q: 숲 칸의 둥치 0·1, 과수원은 2. 숲은 둥치 둘이 다 쓰러져야 트인다
  fellTree(k, q) { if (q === 2) { if (this.t[k] === T.ORCHARD) this.t[k] = T.GRASS; return; } this.down[k] |= 1 << q; if (this.down[k] === 3 && this.t[k] === T.FOREST) this.t[k] = T.FELL; }
  collapse(b, tm) {
    b.dead = tm || .1;
    for (let j = b.j; j < b.j + b.h; j++) for (let i = b.i; i < b.i + b.w; i++) { this.t[j * this.nx + i] = T.RUBBLE; this.b[j * this.nx + i] = -1; }
  }
  // ---- 건물의 창. 화면 모형과 시뮬레이션이 같은 자료를 쓴다. 면: 0 +X, 1 +Z, 2 -X, 3 -Z
  street(b) { // 정면은 가까운 길을 본다
    let bs = -1, bd = 9; for (let d = 0; d < 4; d++) { if (b.kind === 'wood' && b.w !== b.h && !(d & 1)) continue; const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][d]; for (let e = 0; e < 6; e++) { const x = b.x + dx * ((b.w / 2 + e + .5) * CELL), y = b.y + dy * ((b.h / 2 + e + .5) * CELL), t = this.type(x, y); if ((t === T.ROAD || t === T.PAVED) && e < bd) { bd = e; bs = d; } } }
    return bs >= 0 ? bs : b.kind === 'wood' && b.w !== b.h ? 1 + 2 * (hash2(b.id, 5, this.p?.seed || 7) < .5) : Math.floor(hash2(b.id, 5, 7) * 4);
  }
  wins(b) {
    if (b.wn) return b.wn; const X = b.w * CELL / 2 - .7, Z = b.h * CELL / 2 - .7, L = [], dr = [], d = b.front = this.street(b); b.yaw = 0; b.blind = -1;
    const put = (s, p, f, o, to = L) => { const yaw = b.yaw, n = s & 1 ? Z : X, q = s < 2 ? 1 : -1, lx = s & 1 ? p : q * n, lz = s & 1 ? q * n : p, c = Math.cos(yaw), e = Math.sin(yaw); to.push(Object.assign({ s, p, f, x: b.x + lx * c - lz * e, y: b.y + lx * e + lz * c, a: Math.atan2((s & 1 ? q : 0) * c + (s & 1 ? 0 : q) * e, (s & 1 ? 0 : q) * c - (s & 1 ? q : 0) * e) }, o)); };
    if (b.kind === 'wood') { // 통나무집: 정면 창 셋, 옆면 둘, 문간 쪽 하나, 뒤는 막힌 벽
      b.yaw = (d - 1) * Math.PI / 2; const o = { cy: 1.6, w: .8, h: .95, g: 1.13 }; for (const p of [-.62, 0, .62]) put(1, p * X, 0, o); put(2, -1.3, 0, o); put(2, 1.3, 0, o); put(0, -1.4, 0, o); if (b.w > 1) { put(3, -X * .5, 0, o); put(3, X * .5, 0, o); } put(0, .8, 0, {}, dr);
    } else { // 벽돌집: 2.7m 간격. 절반쯤은 옆면 하나가 창 없는 방화벽이다
      if (b.w * b.h <= 6 && hash2(b.id, 6, 7) < .55) b.blind = (d + (hash2(b.id, 7, 7) < .5 ? 1 : 3)) % 4;
      for (let f = 0; f < b.fl; f++) for (let s = 0; s < 4; s++) { if (s === b.blind) continue; const len = s & 1 ? X : Z, n = Math.max(2, Math.round(len * 2 / 2.7)), st = len * 2 / n; for (let i = 0; i < n; i++) if (f === 0 && s === d && i === (n >> 1)) put(s, -len + st * (i + .5), 0, {}, dr); else put(s, -len + st * (i + .5), f, { cy: 1.56, w: st * .42, h: 1.32, g: 1.02, i }); }
    }
    b.see = Array.from({ length: b.fl }, (_, f) => Uint8Array.from({ length: 72 }, (_, i) => L.some(w => w.f === f && Math.cos(w.a - (i + .5) * TAU / 72) > WARC) ? 1 : 0)); b.dr = dr; // 층마다 볼 수 있는 방향
    return b.wn = L;
  }
  // 벽 안쪽에 있으면 그 건물
  inB(x, y) { const b = this.bldAt(x, y); return b && Math.abs(x - b.x) < b.w * CELL / 2 - .7 && Math.abs(y - b.y) < b.h * CELL / 2 - .7 ? b : null; }
  // 선분이 처음 부딪히는 건물 벽: [비율 0..1, 건물] 또는 null. 양 끝이 벽 안쪽인 건물은 뺀다 (창은 따로 본다)
  // e1: 끝점을 건물 안으로 봐 줄 여유, skip: 뺄 건물
  // Z: 비율 0..1 에서의 높이. 없으면 직선
  wall(x0, y0, z0, x1, y1, z1, e1 = 0, skip = null, Z = q => lerp(z0, z1, q)) {
    const dx = x1 - x0, dy = y1 - y0; let best = 1, hit = null;
    let B = this.box; if (!B || B.length !== this.bld.length * 4) { B = this.box = new Float64Array(this.bld.length * 4); this.bld.forEach((b, i) => B.set([b.x - b.w * CELL / 2, b.x + b.w * CELL / 2, b.y - b.h * CELL / 2, b.y + b.h * CELL / 2], i * 4)); } // 선분과 겹치지 않는 건물은 여기서 거른다
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
    for (let i = 0, k = 0; k < B.length; i++, k += 4) {
      if (B[k] > xb || B[k + 1] < xa || B[k + 2] > yb || B[k + 3] < ya) continue; const b = this.bld[i];
      if (b.dead || b === skip) continue; const X = b.w * CELL / 2 - .7, Y = b.h * CELL / 2 - .7, ax = x0 - b.x, ay = y0 - b.y; if (ax > X && ax + dx > X || ax < -X && ax + dx < -X || ay > Y && ay + dy > Y || ay < -Y && ay + dy < -Y) continue;
      if (Math.abs(ax) < X && Math.abs(ay) < Y || Math.abs(ax + dx) < X + e1 && Math.abs(ay + dy) < Y + e1) continue;
      let a = 0, c = 1; if (Math.abs(dx) > 1e-9) { const p = (-X - ax) / dx, q = (X - ax) / dx; a = Math.max(a, Math.min(p, q)); c = Math.min(c, Math.max(p, q)); } if (Math.abs(dy) > 1e-9) { const p = (-Y - ay) / dy, q = (Y - ay) / dy; a = Math.max(a, Math.min(p, q)); c = Math.min(c, Math.max(p, q)); }
      if (a >= c || a >= best) continue; const top = b.z + b.fl * 3 + (b.kind === 'wood' ? 1.2 : 0), za = Z(a), zc = Z(c); if (za > top) { if (zc > top) continue; a += (c - a) * (za - top) / (za - zc); if (a >= best) continue; } // 지붕으로 떨어진다
      best = a; hit = b;
    }
    return hit ? [best, hit] : null;
  }
  stair(b) { return [b.x - (b.w * CELL / 2 - .7) * .35, b.y + (b.h * CELL / 2 - .7) * .35]; }
  // 드나들 수 있는 곳: 문과 1층 창. w: 창이면 1, i·o: 벽 안쪽과 바깥쪽에 서는 자리
  gates(b) {
    this.wins(b); return b.gt || (b.gt = [...b.dr.map(q => [q, 0]), ...b.wn.filter(q => !q.f).map(q => [q, 1])].map(([q, w]) => { const c = Math.cos(q.a), s = Math.sin(q.a); return { w, a: q.a, x: q.x, y: q.y, i: [q.x - c * 1.1, q.y - s * 1.1], o: [q.x + c * 1.35, q.y + s * 1.35] }; }).concat((b.br || []).map((q, k) => Object.assign(this.brGate(b, q[0], q[1]), { br: k + 1 }))).filter(g => { const [x, y] = g.o; return x > 1 && y > 1 && x < this.W - 1 && y < this.H - 1 && !this.bldAt(x, y) && this.mv(this.ci(x, y), 'inf'); }));
  }
  // 동 +X, 남 +Y
  winInfo(b, f = b.fl - 1) { this.wins(b); const n = [0, 0, 0, 0]; for (const w of b.wn) if (w.f === f) n[(Math.round(w.a / (Math.PI / 2)) + 8) % 4]++; const N = [TR('동'), TR('남'), TR('서'), TR('북')], L = N.map((q, i) => n[i] ? `${q} ${n[i]}` : '').filter(Boolean), z = N.filter((q, i) => !n[i]); return TR`창 ${L.join(' · ')}${z.length ? TR` · ${z.join('·')}쪽은 막힌 벽` : ''}`; }
  sees(b, a, f) { if (!b.wn) this.wins(b); return b.see[clamp(f, 0, b.fl - 1)][Math.floor((a / TAU - Math.floor(a / TAU)) * 72) % 72]; }
  cover(x, y) {
    const k = this.ci(x, y); let c = TT[this.t[k]].cov;
    if (this.t[k] === T.BLDG) { const b = this.bldAt(x, y); c = b && b.kind === 'brick' ? .74 : .5; }
    return this.fort[k] ? Math.max(c, .62) : c;
  }
  conceal(x, y) { const k = this.ci(x, y); return Math.max(TT[this.t[k]].con, this.fort[k] ? .5 : 0); }

  // 투과율 0..1. smokes: [{x,y,r}] 활성 연막
  // unit: 끝점이 부대일 때. 건물 안팎은 그쪽을 향한 창이 있어야 서로 보인다
  los(x0, y0, z0, x1, y1, z1, smokes, unit) {
    const dx = x1 - x0, dy = y1 - y0, D = Math.hypot(dx, dy);
    const B0 = this.inB(x0, y0), B1 = this.inB(x1, y1) || (unit ? null : this.bldAt(x1, y1)), b0 = B0 ? B0.id : -1, b1 = B1 ? B1.id : -1, fl = (b, z) => Math.floor((z - this.bld[b].z) / 3);
    if (b0 >= 0 && b0 === b1 && fl(b0, z0) !== fl(b1, z1)) return 0; // 같은 건물의 다른 층
    if (this.wall(x0, y0, z0, x1, y1, z1, unit ? 0 : .7)) return 0;
    if (b0 !== b1) { const a = Math.atan2(dy, dx); if (b0 >= 0 && !this.sees(this.bld[b0], a, fl(b0, z0)) || unit && b1 >= 0 && !this.sees(this.bld[b1], a + Math.PI, fl(b1, z1))) return 0; }
    if (D < 4) return 1;
    const n = Math.ceil(D / 4); let tr = 1; const st = D / n;
    for (let i = 1; i < n; i++) {
      const f = i / n, x = x0 + dx * f, y = y0 + dy * f, z = lerp(z0, z1, f), k = this.ci(x, y);
      const ty = this.t[k], g = ty === T.BRIDGE ? this.deck : this.rawH(x, y);
      if (g > z) return 0;
      const b = this.b[k];
      if (b >= 0) continue; // 벽은 위에서 정확히 쟀다
      const q = TT[ty];
      if (q.op && z < g + q.ht && i * st > 9 && (n - i) * st > 7) { tr *= Math.exp(-q.op * st); if (tr < .04) return 0; }
    }
    if (smokes) for (const s of smokes) {
      const f = clamp(((s.x - x0) * dx + (s.y - y0) * dy) / (D * D), 0, 1), d = dist2d(x0 + dx * f, y0 + dy * f, s.x, s.y);
      if (d < s.r && lerp(z0, z1, f) < this.rawH(s.x, s.y) + (s.h || 9)) { tr *= Math.exp(-3.2 * (s.o ?? 1) * (1 - d / s.r)); if (tr < .04) return 0; }
    }
    return tr;
  }
  // 지형만으로 (x1,y1,z1) 이 보이는가 - 헐다운 판정
  ground(x0, y0, z0, x1, y1, z1) {
    const D = dist2d(x0, y0, x1, y1), n = Math.ceil(D / 4);
    for (let i = 1; i < n; i++) { const f = i / n; if (this.rawH(lerp(x0, x1, f), lerp(y0, y1, f)) > lerp(z0, z1, f)) return false; }
    return true;
  }
  mv(k, kind) { const v = TT[this.t[k]][kind]; return v; }

  // A*. kind: inf/trk/whl, risk: 셀별 추가비용 함수(선택)
  path(x0, y0, x1, y1, kind, risk) {
    if (kind !== 'inf') return this.route(x0, y0, x1, y1, kind, risk);
    // 보병은 건물을 꿰뚫지 않는다. 문이나 1층 창으로만 나가고 들어간다
    const A = this.bldAt(x0, y0), B = this.bldAt(x1, y1), P = [], Q = []; let sx = x0, sy = y0, gx = x1, gy = y1;
    if (B) { x1 = clamp(x1, B.x - B.w * CELL / 2 + 1.6, B.x + B.w * CELL / 2 - 1.6); y1 = clamp(y1, B.y - B.h * CELL / 2 + 1.6, B.y + B.h * CELL / 2 - 1.6); if (A === B) return [[x1, y1]]; }
    const pick = (b, fx, fy, tx, ty, key) => { let r = null, bd = 1e9; for (const g of this.gates(b)) { const d = dist2d(fx, fy, ...(key ? g.o : g.i)) + dist2d(tx, ty, ...(key ? g.i : g.o)) + g.w * 8; if (d < bd) { bd = d; r = g; } } return r; };
    if (A) { const g = pick(A, x0, y0, x1, y1, 0); if (g) { P.push(g.i, g.o); [sx, sy] = g.o; } }
    if (B) { const g = pick(B, sx, sy, x1, y1, 1); if (g) { [gx, gy] = g.o; Q.push(g.i, [x1, y1]); } }
    const free = !(A && !P.length || B && !Q.length), M = this.route(sx, sy, gx, gy, kind, risk, free) || (free ? this.route(sx, sy, gx, gy, kind, risk) : null); return M && [...P, ...M, ...Q].map(p => [p[0], p[1]]);
  }
  route(x0, y0, x1, y1, kind, risk, blk) {
    const { nx, ny } = this, N = nx * ny, s = this.ci(x0, y0); let g = this.ci(x1, y1);
    if (!this.mv(g, kind)) { // 통과 불가면 가까운 칸으로
      let best = -1, bd = 1e9; const gi = g % nx, gj = (g / nx) | 0;
      for (let j = Math.max(0, gj - 6); j <= Math.min(ny - 1, gj + 6); j++) for (let i = Math.max(0, gi - 6); i <= Math.min(nx - 1, gi + 6); i++) {
        const d = Math.hypot(i - gi, j - gj); if (d < bd && this.mv(j * nx + i, kind)) { bd = d; best = j * nx + i; }
      }
      if (best < 0) return null; g = best; x1 = (g % nx + .5) * CELL; y1 = (((g / nx) | 0) + .5) * CELL;
    }
    if (s === g) return [[x1, y1]];
    if (!this._g) { this._g = new Float32Array(N); this._f = new Int32Array(N); this._c = new Uint8Array(N); }
    const G = this._g.fill(1e9), from = this._f.fill(-1), C = this._c.fill(0);
    const hk = [], hv = [];
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hv[p] <= v) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => { const r = hk[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hv[c + 1] < hv[c]) c++; if (hv[c] >= v) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return r; };
    const gi = g % nx, gj = (g / nx) | 0;
    const cost = k => { const v = blk && this.b[k] >= 0 ? 0 : this.mv(k, kind); return v ? 1 / v + (kind !== 'inf' ? TT[this.t[k]].bog * .25 : 0) + (risk ? risk(k) : 0) : 0; };
    G[s] = 0; push(s, 0);
    while (hk.length) {
      const k = pop(); if (C[k]) continue; C[k] = 1; if (k === g) break;
      const i = k % nx, j = (k / nx) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const q = b * nx + a; if (C[q]) continue; const c = cost(q); if (!c) continue;
        if (di && dj && (!this.mv(j * nx + a, kind) || !this.mv(b * nx + i, kind) || blk && (this.b[j * nx + a] >= 0 || this.b[b * nx + i] >= 0))) continue;
        const v = G[k] + c * (di && dj ? 1.414 : 1);
        if (v < G[q]) { G[q] = v; from[q] = k; push(q, v + Math.hypot(a - gi, b - gj) * .7); }
      }
    }
    if (from[g] < 0) return null;
    const cells = []; for (let k = g; k !== s; k = from[k]) cells.push(k); cells.reverse();
    // 직선화: 직선 비용이 경로 비용과 비슷하면 중간점을 생략
    const P = cells.map(k => [(k % nx + .5) * CELL, (((k / nx) | 0) + .5) * CELL]), cum = cells.map(k => G[k]);
    P[P.length - 1] = [x1, y1];
    const line = (ax, ay, bx, by) => { const D = dist2d(ax, ay, bx, by), n = Math.max(1, Math.ceil(D / 3)); let c = 0; for (let i = 0; i <= n; i++) { const v = cost(this.ci(lerp(ax, bx, i / n), lerp(ay, by, i / n))); if (!v) return 1e9; c += v; } return c / (n + 1) * D / CELL; };
    const out = []; let cx = x0, cy = y0, cc = 0, i = 0;
    while (i < P.length) {
      let best = i;
      for (let j = P.length - 1; j > i; j = j - Math.max(1, (j - i) >> 2)) if (line(cx, cy, P[j][0], P[j][1]) <= (cum[j] - cc) * 1.1 + .4) { best = j; break; }
      out.push(P[best]); cx = P[best][0]; cy = P[best][1]; cc = cum[best]; i = best + 1;
    }
    return out;
  }
}
