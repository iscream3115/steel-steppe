'use strict';
// 장갑 구획과 탄도 계산. 화면에 보이는 차량 모델의 삼각형에 포탄의 궤적을 직접 쏘아 맞은 자리를 찾고,
// 그 자리가 어느 장갑판인지 가려 실제 두께와 입사각으로 관통을 판정한다. (시뮬레이션·병기고·탄흔이 함께 쓴다)

// ---- 구획 이름
const ZN = { nl: TR('차체 전면 하부'), nu: TR('차체 전면 하단판'), gl: TR('차체 전면 경사판'), dp: TR('조종석 전면판'), dh: TR('조종수 해치'), su: TR('차체 측면 상부'), sl: TR('차체 측면 하부'), ru: TR('차체 후면 상부'), rl: TR('차체 후면 하부'), tp: TR('차체 상판'), bt: TR('차체 바닥'), tm: TR('포방패'), tf: TR('포탑 전면'), ts: TR('포탑 측면'), tr: TR('포탑 후면'), tt: TR('포탑 상판'), cu: TR('전차장 큐폴라'), mg: TR('기관총 볼마운트'), vp: TR('관측창'), gun: TR('포신'), run: TR('궤도·현가부'), skirt: TR('치마장갑') };
const ZS = { dp: TR('전투실 전면'), su: TR('전투실 측면'), tp: TR('전투실 상판'), cu: TR('전차장 해치') }; // 돌격포·자주포에서 달라지는 이름
// ---- 실제 장갑 [두께 mm, 수직에서 기운 각도]. 각도가 없으면 주조·곡면이라 모델 표면의 실제 방향을 쓴다. late: 그 시기부터 바뀌는 값
const ARM = {
  pz2: { nl: [35], nu: [35, 13], gl: [15, 74], dp: [30, 9], su: [15, 0], sl: [15, 0], ru: [15, 7], rl: [15, 8], tp: [10], bt: [5], tm: [30], tf: [30, 20], ts: [15, 21], tr: [15, 22], tt: [10], cu: [15], mg: [30] },
  pz38t: { nl: [50, 19], nu: [50, 19], gl: [15, 75], dp: [50, 17], su: [30, 0], sl: [30, 0], ru: [15, 12], rl: [15, 0], tp: [8], bt: [8], tm: [50], tf: [50, 10], ts: [30, 10], tr: [22, 16], tt: [10], cu: [30], mg: [40] },
  pz35t: { nl: [25, 25], nu: [25, 20], gl: [12, 78], dp: [25, 17], su: [16, 0], sl: [16, 0], ru: [16, 15], rl: [16, 0], tp: [8], bt: [8], tm: [25], tf: [25, 10], ts: [15, 14], tr: [15, 14], tt: [8], cu: [16], mg: [25] },
  pz3j: { nl: [50, 21], nu: [50, 21], gl: [25, 84], dp: [50, 9], su: [30, 0], sl: [30, 0], ru: [50, 17], rl: [50, 9], tp: [17], bt: [16], tm: [50], tf: [57, 15], ts: [30, 25], tr: [30, 12], tt: [10], cu: [50], mg: [45] },
  pz3m: { nl: [50, 21], nu: [50, 21], gl: [25, 84], dp: [70, 9], su: [30, 0], sl: [30, 0], ru: [50, 17], rl: [50, 9], tp: [17], bt: [16], tm: [70], tf: [57, 15], ts: [30, 25], tr: [30, 12], tt: [10], cu: [50], mg: [50] },
  pz4f1: { nl: [50, 14], nu: [50, 14], gl: [20, 73], dp: [50, 10], su: [30, 0], sl: [30, 0], ru: [20, 12], rl: [20, 9], tp: [11], bt: [10], tm: [50], tf: [50, 11], ts: [30, 26], tr: [30, 16], tt: [10], cu: [50], mg: [45] },
  pz4g: { nl: [50, 14], nu: [50, 14], gl: [20, 73], dp: [50, 10], su: [30, 0], sl: [30, 0], ru: [20, 12], rl: [20, 9], tp: [11], bt: [10], tm: [50], tf: [50, 11], ts: [30, 26], tr: [30, 16], tt: [10], cu: [50], mg: [45], late: [43, { nl: [80, 14], nu: [80, 14], dp: [80, 10] }] },
  pz4h: { nl: [80, 14], nu: [80, 14], gl: [20, 72], dp: [80, 10], su: [30, 0], sl: [30, 0], ru: [20, 12], rl: [20, 9], tp: [11], bt: [10], tm: [50], tf: [50, 11], ts: [30, 26], tr: [30, 16], tt: [16], cu: [95], mg: [70] },
  tiger: { nl: [100, 25], nu: [100, 25], gl: [61, 80], dp: [100, 9], su: [80, 0], sl: [62, 0], ru: [82, 9], rl: [82, 9], tp: [26], bt: [26], tm: [135], tf: [100, 8], ts: [82, 0], tr: [82, 0], tt: [26], cu: [82], mg: [90] },
  panther: { nl: [60, 55], gl: [82, 55], su: [42, 40], sl: [40, 0], ru: [40, 30], rl: [40, 30], tp: [16], bt: [22], tm: [100], tf: [100, 12], ts: [45, 25], tr: [45, 28], tt: [16], cu: [100], mg: [75] },
  tiger2: { nl: [100, 50], gl: [150, 50], su: [80, 25], sl: [80, 0], ru: [80, 30], rl: [80, 30], tp: [40], bt: [33], tm: [180], tf: [180, 10], ts: [80, 21], tr: [80, 21], tt: [44], cu: [100], mg: [110] },
  stug3b: { nl: [50, 21], nu: [50, 21], gl: [30, 80], dp: [50, 10], su: [38, 5], sl: [30, 0], ru: [30, 10], rl: [30, 10], tp: [13], bt: [16], tm: [50], cu: [16] },
  stug3g: { nl: [80, 21], nu: [80, 21], gl: [30, 80], dp: [80, 10], su: [30, 11], sl: [30, 0], ru: [30, 10], rl: [50, 10], tp: [17], bt: [16], tm: [65], cu: [30] },
  marder: { nl: [50, 15], nu: [50, 15], gl: [11, 67], dp: [50, 15], su: [12, 10], sl: [15, 0], ru: [10, 20], rl: [15, 0], tp: [8], bt: [10], tm: [11], tf: [11, 20], ts: [10, 15], tr: [10, 10], tt: [8], cu: [10] },
  hetzer: { nl: [60, 40], gl: [60, 60], su: [20, 40], sl: [20, 15], ru: [20, 15], rl: [20, 15], tp: [8], bt: [10], tm: [75], cu: [10] },
  jagdpanther: { nl: [60, 55], gl: [80, 55], su: [50, 30], sl: [40, 0], ru: [40, 35], rl: [40, 28], tp: [16], bt: [20], tm: [100], cu: [16], mg: [65] },
  sdkfz251: { nl: [12, 20], nu: [14.5, 21], gl: [10, 78], dp: [14.5, 28], su: [8, 35], sl: [8, 20], ru: [8, 31], rl: [8, 20], tp: [8], bt: [6], tm: [10], tf: [10, 25], ts: [8, 30] },
  sdkfz222: { nl: [14.5, 35], nu: [14.5, 35], gl: [8, 60], dp: [14.5, 37], su: [8, 35], sl: [8, 35], ru: [8, 40], rl: [8, 30], tp: [5], bt: [5], tm: [10], tf: [14.5, 35], ts: [8, 35], tr: [8, 35], tt: [1] },
  t26: { nl: [15, 20], nu: [15, 20], gl: [10, 70], dp: [15, 12], su: [15, 0], sl: [15, 0], ru: [15, 0], rl: [15, 0], tp: [10], bt: [6], tm: [15], tf: [15], ts: [15], tr: [15], tt: [10], cu: [10] },
  bt7: { nl: [20, 20], nu: [22, 18], gl: [15, 61], dp: [15, 20], su: [15, 0], sl: [15, 0], ru: [13, 35], rl: [13, 10], tp: [10], bt: [6], tm: [15], tf: [15], ts: [15, 15], tr: [15, 15], tt: [10], cu: [10] },
  t60: { nl: [20, 30], nu: [20, 30], gl: [15, 70], dp: [35, 16], dh: [35, 60], su: [15, 0], sl: [15, 0], ru: [13, 50], rl: [25, 0], tp: [13], bt: [10], tm: [25], tf: [25, 25], ts: [25, 25], tr: [25, 25], tt: [13], cu: [13] },
  t70: { nl: [45, 30], nu: [45, 30], gl: [35, 61], dp: [35, 45], dh: [35, 50], su: [15, 0], sl: [15, 0], ru: [15, 70], rl: [25, 40], tp: [10], bt: [10], tm: [55], tf: [35, 23], ts: [35, 23], tr: [35, 23], tt: [10], cu: [15] },
  t34a: { nl: [45, 53], gl: [45, 60], dh: [60, 58], su: [40, 40], sl: [45, 0], ru: [40, 47], rl: [40, 45], tp: [16], bt: [15], tm: [45], tf: [45], ts: [45, 30], tr: [45, 30], tt: [15], cu: [15], mg: [40] },
  t34b: { nl: [45, 53], gl: [45, 60], dh: [60, 58], su: [45, 40], sl: [45, 0], ru: [40, 47], rl: [45, 45], tp: [20], bt: [20], tm: [60], tf: [70], ts: [53, 22], tr: [53, 22], tt: [20], cu: [50], mg: [45] },
  t3485: { nl: [45, 53], gl: [45, 60], dh: [75, 58], su: [45, 40], sl: [45, 0], ru: [45, 47], rl: [45, 45], tp: [20], bt: [20], tm: [90], tf: [90], ts: [75, 20], tr: [52, 12], tt: [20], cu: [60], mg: [45] },
  kv1: { nl: [75, 30], nu: [75, 30], gl: [40, 68], dp: [75, 30], su: [75, 0], sl: [75, 0], ru: [60, 35], rl: [70, 25], tp: [35], bt: [35], tm: [90], tf: [80, 20], ts: [75, 15], tr: [75, 15], tt: [40], cu: [40], mg: [70] },
  kv2: { nl: [75, 30], nu: [75, 30], gl: [40, 68], dp: [75, 30], su: [75, 0], sl: [75, 0], ru: [60, 35], rl: [70, 25], tp: [35], bt: [35], tm: [110], tf: [75, 0], ts: [75, 15], tr: [75, 0], tt: [35], cu: [35], mg: [70] },
  is2: { nl: [100, 30], gl: [120, 60], su: [90, 15], sl: [90, 0], ru: [60, 49], rl: [60, 41], tp: [30], bt: [20], tm: [105], tf: [100], ts: [90, 20], tr: [90, 30], tt: [36], cu: [90] },
  m4a2: { nl: [60], nu: [60], gl: [51, 56], dh: [51, 35], su: [38, 0], sl: [38, 0], ru: [38, 10], rl: [38, 0], tp: [19], bt: [19], tm: [89], tf: [76], ts: [51, 5], tr: [51, 0], tt: [25], cu: [40], mg: [51] },
  su76: { nl: [30, 30], nu: [35, 30], gl: [26, 60], dp: [25, 27], su: [12, 17], sl: [15, 0], ru: [10, 10], rl: [15, 0], tp: [10], bt: [10], tm: [15], ts: [10], tr: [10], tt: [8], cu: [10] },
  su85: { nl: [45, 53], gl: [45, 50], dh: [60, 50], su: [45, 20], sl: [45, 0], ru: [40, 47], rl: [45, 45], tp: [20], bt: [20], tm: [75], cu: [45] },
  su100: { nl: [45, 55], gl: [75, 50], dh: [75, 50], su: [45, 20], sl: [45, 0], ru: [40, 47], rl: [45, 45], tp: [20], bt: [20], tm: [110], cu: [90] },
  isu152: { nl: [90, 30], nu: [90, 30], gl: [60, 72], dp: [90, 30], su: [75, 15], sl: [90, 0], ru: [60, 41], rl: [60, 41], tp: [25], bt: [20], tm: [120], cu: [25] },
  m3a1: { nl: [6, 0], nu: [12.7, 5], gl: [6, 70], dp: [12.7, 25], su: [6.4, 0], sl: [6.4, 0], ru: [6.4, 0], rl: [6.4, 0], tp: [6], bt: [4], tm: [6], tf: [6], ts: [6] },
  ba64: { nl: [9, 40], nu: [12, 30], gl: [6, 60], dp: [15, 30], su: [9, 30], sl: [6, 35], ru: [6, 40], rl: [6, 40], tp: [5], bt: [4], tm: [10], tf: [10, 20], ts: [10, 20], tr: [10, 20], tt: [0] },
};
// 내부 배치: 기관실 [뒤, 앞] (차체 길이에 대한 비율, 0 = 중앙), 변속기 앞(1)·뒤(0), 연료 1 휘발유 0 경유
const LAY = { marder: [-.12, .2, 1, 1], su76: [.05, .45, 1, 1], t60: [.05, .42, 1, 1], t70: [-.05, .42, 1, 1], hetzer: [-.5, -.2, 1, 1], sdkfz251: [.2, .5, 1, 1], m3a1: [.15, .5, 1, 1], ba64: [.15, .5, 1, 1], sdkfz222: [-.5, -.15, 0, 1], t26: [-.5, -.2, 1, 1], bt7: [-.5, -.15, 0, 1], t34a: [-.5, -.13, 0, 0], t34b: [-.5, -.13, 0, 0], t3485: [-.5, -.13, 0, 0], su85: [-.5, -.13, 0, 0], su100: [-.5, -.13, 0, 0], kv1: [-.5, -.15, 0, 0], kv2: [-.5, -.15, 0, 0], pz35t: [-.5, -.15, 0, 1], is2: [-.5, -.15, 0, 0], isu152: [-.5, -.17, 0, 0], m4a2: [-.5, -.14, 1, 0] }, LAY0 = [-.5, -.16, 1, 1];

function plates(k, year = 0) { const a = ARM[k]; return a.late && year >= a.late[0] ? Object.assign({}, a, a.late[1]) : a; }

// ---- 차량 모델과 광선 추적용 삼각형 (차종마다 한 번만 만든다)
const VMOD = {}, VGEO = {}, TAGS = ['', 'run', 'gun', 'mg', 'hatch', 'cup', 'junk', 'skirt'];
function vehModel(k) { return VMOD[k] || (VMOD[k] = buildVehicle(UNITS[k], 0)); }
function vehGeo(k) {
  if (VGEO[k]) return VGEO[k]; const m = vehModel(k), mk = (v, g = []) => {
    const n = v.length / 30, tg = new Uint8Array(n), out = []; for (let i = 0; i < g.length; i += 3) tg.fill(TAGS.indexOf(g[i + 2]), g[i] / 3, g[i + 1] / 3);
    for (let i = 0; i < n; i++) { if (tg[i] === 6) continue; const o = i * 30, mt = v[o + 9]; if (!tg[i] && (mt === 6 || mt === 7 || mt === 0)) continue; const gl = Math.abs(v[o + 6] - .12) < .004 && Math.abs(v[o + 8] - .19) < .004; out.push(v[o], v[o + 1], v[o + 2], v[o + 10] - v[o], v[o + 11] - v[o + 1], v[o + 12] - v[o + 2], v[o + 20] - v[o], v[o + 21] - v[o + 1], v[o + 22] - v[o + 2], tg[i], gl ? 2 : v[o + 6] > .98 ? 1 : 0); }
    return new Float32Array(out);
  }, h = mk(m.h, m.hg), t = mk(m.t, m.tg); let r = 0; for (let i = 0; i < h.length; i += 11) r = Math.max(r, Math.hypot(h[i], h[i + 1], h[i + 2])); return VGEO[k] = { h, t, piv: m.piv, fy: m.fy || 0, r: Math.max(r, 5) + 1 };
}
// 삼각형 배열과 광선의 교점 전부
function triHits(T, o, d, part, out) {
  const [ox, oy, oz] = o, [dx, dy, dz] = d;
  for (let i = 0; i < T.length; i += 11) {
    const ax = T[i + 3], ay = T[i + 4], az = T[i + 5], bx = T[i + 6], by = T[i + 7], bz = T[i + 8], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, D = ax * px + ay * py + az * pz; if (D < 1e-9 && D > -1e-9) continue;
    const sx = ox - T[i], sy = oy - T[i + 1], sz = oz - T[i + 2], u = (sx * px + sy * py + sz * pz) / D; if (u < 0 || u > 1) continue;
    const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) / D; if (v < 0 || u + v > 1) continue;
    const t = (bx * qx + by * qy + bz * qz) / D; if (t < .002) continue; let n = V3.norm([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]); if (n[0] * dx + n[1] * dy + n[2] * dz > 0) n = [-n[0], -n[1], -n[2]];
    out.push({ t, part, n, tag: T[i + 9], c: T[i + 10], p: [ox + dx * t, oy + dy * t, oz + dz * t] });
  }
}
const toTur = (p, piv, a) => { const c = Math.cos(a), s = Math.sin(a), x = p[0] - (piv ? piv[0] : 0), y = p[1] - (piv ? piv[1] : 0), z = p[2] - (piv && piv[2] || 0); return [x * c + z * s, y, -x * s + z * c]; }; // piv[2]: 포탑이 차체 가운데에서 옆으로 치우친 거리
const fromTur = (p, piv, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[2] * s + (piv ? piv[0] : 0), p[1] + (piv ? piv[1] : 0), p[0] * s + p[2] * c + (piv && piv[2] || 0)]; };
// 차체 좌표계의 광선 → 가까운 순서의 교점. 포탑 교점은 포탑 좌표계로 들어 있다
function vehRay(k, o, d, tur) { const g = vehGeo(k), L = []; triHits(g.h, o, d, 0, L); triHits(g.t, toTur(o, g.piv, tur), toTur(d, null, tur), 1, L); return L.sort((a, b) => a.t - b.t); }

// ---- 맞은 자리 → 구획
function zoneOf(k, h) {
  const d = UNITS[k], A = ARM[k], [nx, ny] = h.n, nz = Math.abs(h.n[2]), tag = TAGS[h.tag], g = VGEO[k], L = d.dim[0] / 2, x = h.p[0];
  if (tag === 'run' || tag === 'skirt') return tag;
  if (tag === 'gun') return h.p[0] > vehModel(k).mz * .42 || h.c !== 1 && Math.abs(ny) + nz > .5 && h.p[0] > 1.6 ? 'gun' : 'tm';
  if (tag === 'mg') return A.mg ? 'mg' : A.dp ? 'dp' : 'gl';
  if (tag === 'cup') return 'cu';
  if (h.part) {
    if (d.kind === 'spg' && d.look !== 'marder') return 'tm';
    if (tag === 'hatch') return ny > .7 ? 'tt' : 'cu';
    if (ny > .9 && (h.c === 1 || x < .7)) return A.tt ? 'tt' : 'tm';
    if (h.c === 0 && x > .3 && (nx > .3 || (nz < .85 && x > .7))) return 'tm';
    if (nx > nz * .85) return A.tf ? 'tf' : 'tm'; return nx < -nz * .85 && A.tr ? 'tr' : A.ts ? 'ts' : 'tm';
  }
  if (tag === 'hatch') return ny > .7 ? 'tp' : 'cu';
  if (ny < -.93) return 'bt';
  if (nx > .1 && ny > .3 && nx > nz * .5 && x > L * .12) { const step = A.dp && x < L - .5 && ny < .62; if (A.dh && !step && h.c === 0 && nx > .25 && x < L - .3) return 'dh'; if (step) return 'dp'; if (ny > .97 && x < L * .3) return 'tp'; return ny < .45 && A.dp ? (x < L - .5 ? 'dp' : 'nu') : 'gl'; }
  if (ny > .9) return 'tp';
  if (nx > nz) { if (ny < -.12) return 'nl'; if (A.dp && x < L - .5) return 'dp'; return A.nu ? 'nu' : ny > .12 ? 'gl' : 'nl'; }
  if (-nx > nz) return h.p[1] > g.fy ? 'ru' : 'rl';
  return h.p[1] > g.fy - .02 ? 'su' : 'sl';
}
const zoneName = (k, z) => { const d = UNITS[k]; return (d.kind === 'spg' && ZS[z]) || (z === 'nu' && !ARM[k].gl ? TR('차체 전면') : ZN[z]) || z; };
// 구획의 두께와 실제 입사각(수직 = 0). 평판은 자료의 경사각을, 곡면은 모델 표면을 쓴다
function plateAt(k, h, d, year) {
  let z = zoneOf(k, h), A = plates(k, year), vp = 0; if (h.c === 2 && !h.tag) { vp = 1; h.vp = 1; }
  const q = A[z] || A[{ tf: 'tm', dp: 'gl', nu: 'nl', cu: 'tp', mg: 'dp' }[z]] || UNITS[k].hs; let n = h.n;
  if (q[1] !== undefined) { const l = Math.hypot(n[0], n[2]); if (l > .12) { const a = q[1] * DEG, c = Math.cos(a) / l; n = [n[0] * c, Math.sin(a) * (n[1] < -.02 ? -1 : 1), n[2] * c]; } }
  const c = clamp(-V3.dot(n, d), 0, 1); return { z, mm: q[0] * (vp ? .6 : 1), sl: q[1], a: Math.acos(c) / DEG, n };
}

// ---- 포탄 한 발의 전 과정. o·d: 차체 좌표계의 시작점과 방향, pen: 수직 관통력, r: 난수
// 돌려주는 값 { rec: 남는 탄흔들, out: 마지막 결과 }.  결과 r: pen 관통 part 부분관통 ric 도탄 stop 저지 run 현가부 gun 포신 skirt 치마장갑
const R3 = v => v.map(q => Math.round(q * 1000) / 1000);
function shellHit(k, o, d, tur, g, am, pen, r, year) {
  const G = vehGeo(k), rec = []; let out = null, dir = d.slice(), org = o, p0 = pen, run = 0, sk = 0, bounce = 0, trk = 0; const he = am === 'he';
  const put = (h, res, pl) => { const dl = h.part ? toTur(dir, null, tur) : dir, q = { p: h.part, q: R3(h.p), n: R3(h.n), d: R3(dl), c: g.cal, r: res, z: pl ? pl.z : zoneOf(k, h) }; if (pl) { q.mm = Math.round(pl.mm); q.a = Math.round(pl.a); q.ef = Math.round(pl.ef); } q.pen = Math.round(p0); if (he || g.heat) q.k = he ? 'he' : 'heat'; if (h.vp) q.vp = 1; rec.push(q); return q; };
  const world = h => h.part ? { p: fromTur(h.p, G.piv, tur), n: fromTur(h.n, null, tur) } : { p: h.p, n: h.n };
  const fin = (h, q, x) => { const w = world(h); out = Object.assign({ r: q.r, z: q.z, p: w.p, n: w.n, d: dir.slice(), part: h.part, h, trk, q }, x); };
  for (let leg = 0; leg < 2 && !out; leg++) {
    let last = null; for (const h of vehRay(k, org, dir, tur)) {
      if (leg && h.t < .06) continue; const z = zoneOf(k, h); if (z === 'bt' && h.p[1] > .75) continue; /* 해치나 흙받이의 밑면 */ last = h;
      if (z === 'skirt') { if (sk) continue; sk = 1; const q = put(h, 'skirt'); if (he) { fin(h, Object.assign(q, { r: 'stop' })); break; } p0 -= g.small && !g.heat ? 12 : 5; if (g.heat) p0 *= .8; else if (g.small && r.next() < .5) { p0 *= .5; q.tum = 1; } if (p0 < 1) { fin(h, q); break; } continue; }
      if (z === 'run') { if (run) continue; run = 1; const q = put(h, 'run'); trk = r.next() < (.12 + g.cal / 300) * clamp(6 / UNITS[k].dim[0], .8, 1.2) ? 1 : 0; if (he) { trk = r.next() < .3 + g.cal / 160 ? 1 : 0; fin(h, q); break; } const soak = 18 + r.next() * 30; if (p0 < soak + 6 || r.next() < .22) { fin(h, q); break; } p0 -= soak; continue; }
      const pl = plateAt(k, h, dir, year); if (z === 'gun') pl.mm = 35;
      let ef = effArmor(pl.mm, Math.min(pl.a, 82), 0, g.cal, g.heat); pl.ef = ef; const q = p0 / ef;
      if (z === 'gun') { fin(h, put(h, 'gun', pl)); break; }
      if (q > 1) { fin(h, put(h, 'pen', pl), { k: q, comps: inside(k, h, dir, tur, clamp(.5 + (q - 1) * 1.6 + g.cal / 70, .6, 3.4)) }); break; }
      if (q > .87 && !(pl.a > 68)) { fin(h, put(h, 'part', pl), { k: q }); break; }
      const ric = !he && !g.heat && pl.a > 38 + r.next() * 22, e = put(h, ric ? 'ric' : 'stop', pl); fin(h, e, { k: q });
      if (ric && !leg) { const w = world(h), n = w.n, c = V3.dot(dir, n), nd = V3.norm(V3.sub(dir, V3.mul(n, 1.72 * c))), sv = out; sv.ref = nd; out = null; bounce = sv; org = V3.add(w.p, V3.mul(nd, .03)); dir = nd; p0 *= .5 + .2 * Math.sin(pl.a * DEG); }
      break;
    }
    if (bounce && !out) { const b = bounce; if (leg || !vehRay(k, org, dir, tur).some(h => h.t > .06 && h.t < 5 && zoneOf(k, h) !== 'run')) { out = b; break; } } // 튕긴 탄이 차체 상판 같은 곳에 다시 맞을 수 있다
    if (!bounce && !out) { if (last && rec.length) { const q = rec[rec.length - 1], h = { p: q.q, n: q.n, part: q.p }; fin(h, q, { thru: 1 }); } break; }
  }
  if (bounce && out && out !== bounce) out.via = zoneName(k, bounce.z); if (out && !out.ref) out.ref = V3.norm(V3.sub(out.d, V3.mul(out.n, 1.8 * V3.dot(out.d, out.n)))); if (out) out.trk = trk;
  return { rec, out };
}
// 관통한 탄이 차 안에서 지나가는 부분들
function inside(k, h, d, tur, len) {
  const G = VGEO[k], [e0, e1, ft] = LAY[k] || LAY0, D = UNITS[k], L = D.dim[0], p = h.part ? fromTur(h.p, G.piv, tur) : h.p, C = new Set(), yr = G.piv[1];
  for (let s = .1; s <= len; s += .15) {
    const x = (p[0] + d[0] * s) / L, y = p[1] + d[1] * s, z = Math.abs(p[2] + d[2] * s); if (y < .3 || z > D.dim[1] / 2 || Math.abs(x) > .5) break;
    if (y > yr && D.kind === 'tank') { C.add('crew'); if (h.part && Math.hypot(p[0] + d[0] * s - G.piv[0], p[2] + d[2] * s - (G.piv[2] || 0)) < .45) C.add('gun'); if (h.part && y < yr + .35) C.add('ammo'); continue; }
    if (x > e0 && x < e1) C.add('eng'); else if (ft ? x > .33 : x < e0 + .1) C.add('trans'); else { C.add('crew'); if (z > .45 || y < G.fy * .9) C.add('ammo'); }
  }
  return [...C];
}
const COMP = { crew: TR('승무원실'), eng: TR('기관실'), ammo: TR('탄약고'), trans: TR('변속기'), gun: TR('포미') };

// 차체의 기울기까지 반영한 좌표축. world.js 의 basis 와 같은 식이다
function hullBasis(map, x, y, h) { const e = 2.2, n = V3.norm([-(map.hAt(x + e, y) - map.hAt(x - e, y)), 2 * e, -(map.hAt(x, y + e) - map.hAt(x, y - e))]); let f = [Math.cos(h), 0, Math.sin(h)]; f = V3.norm(V3.sub(f, V3.mul(n, V3.dot(f, n)))); return [f, n, V3.cross(f, n)]; }
const inv3 = (B, v) => [V3.dot(B[0], v), V3.dot(B[1], v), V3.dot(B[2], v)], mul3 = (B, v) => V3.add(V3.add(V3.mul(B[0], v[0]), V3.mul(B[1], v[1])), V3.mul(B[2], v[2]));
// 탄흔 기록 한 줄: 무엇이 어디에 맞아 어떻게 되었나
const RCOL = { pen: '#c0291d', part: '#a85a12', ric: '#1f5f94', stop: '#25211a', run: '#7a5a10', gun: '#7a5a10', skirt: '#5a5344', he: '#5a5344' };
function hitLine(k, q) {
  const g = GUN[q.g], w = g ? g.n : q.r === 'he' || q.r === 'frag' ? TR('고폭탄') : `${q.c}mm`; if (q.r === 'he') return TR`${zoneName(k, q.z)} 고폭탄 직격`;
  return `${w}${q.D ? ` ${q.D}m` : ''} → ${zoneName(k, q.z)}${q.vp ? TR('(관측창)') : ''}${q.mm ? TR` ${q.mm}mm·${q.a}° (실효 ${q.ef} / 관통력 ${q.pen})` : ''} <b style="color:${RCOL[q.r] || '#fff'}">${RESN[q.r] || ''}</b>${q.in && q.in.length ? ` <small>${q.in.map(c => COMP[c]).join('·')}</small>` : ''}`;
}
const RESN = { pen: TR('관통'), part: TR('부분 관통'), ric: TR('도탄'), stop: TR('저지'), run: TR('명중'), gun: TR('명중'), skirt: TR('명중') };
