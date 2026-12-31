'use strict';
// 종이와 연필: 화면의 판, 지도, 부대 기호, 작전 지도를 그리는 도구. js/ui.js 와 js/armory.js 가 쓴다
const FAM = { ko: '"Noto Serif KR",Batang,"Apple SD Gothic Neo",serif', zh: '"Noto Serif SC","Songti SC",SimSun,serif', ja: '"Noto Serif JP","Yu Mincho","Hiragino Mincho ProN",serif' }[LANG] || 'Cambria,"Noto Serif","Times New Roman",serif', PFT = (px, w = 700) => `${w} ${px}px ${FAM}`, MONO = px => `700 ${px}px "Courier New",${FAM}`;
const SC = ['#24497d', '#ab261d'], INK = '#25211a', PAP = '#efe6cb', RED = '#a82c22'; // 진영 색, 먹색, 종이색, 경고색
const Paper = (() => {
const rnd = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
// ---- 질감: 작은 타일을 한 번만 만든다 (그림 파일 없음)
const tile = (() => { const C = {}; return (k, w, f) => { if (C[k]) return C[k]; const c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d'), d = g.createImageData(w, w), r = rnd(k.length * 97 + k.charCodeAt(0)); for (let i = 0; i < w * w; i++) { const q = f(r, i % w, i / w | 0); d.data.set(q, i * 4); } g.putImageData(d, 0, 0); return C[k] = `url(${c.toDataURL()})`; }; })();
const wrapNoise = (n, seed) => { const r = rnd(seed), a = Array.from({ length: n * n }, r); return (x, y) => { const X = x * n, Y = y * n, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, q = (p, s) => a[(s % n + n) % n * n + (p % n + n) % n], e = t => t * t * (3 - 2 * t), U = e(u), V = e(v); return (q(i, j) * (1 - U) + q(i + 1, j) * U) * (1 - V) + (q(i, j + 1) * (1 - U) + q(i + 1, j + 1) * U) * V; }; };
const TX = {
  paper: () => { const a = wrapNoise(5, 3), b = wrapNoise(40, 9); return tile('paper', 256, (r, x, y) => { const v = a(x / 256, y / 256) * .6 + b(x / 256, y / 256) * .25 + r() * .15; return [92, 66, 28, v * 46]; }); },
  cloth: () => tile('cloth', 64, (r, x, y) => { const v = (x + y) % 4 < 2 ? 1 : 0, w = (x % 2) ^ (y % 2); return [0, 0, 0, 22 + v * 20 + w * 16 + r() * 22]; }),
};

// ---- 연필: 같은 선을 조금씩 어긋나게 여러 번 긋는다
function pencil(g, pts, col, w = 2, o = {}) {
  if (pts.length < 2) return; const r = rnd((pts[0][0] * 7 + pts[0][1] * 13 | 0) + pts.length); g.save(); g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; if (o.dash) g.setLineDash(o.dash);
  for (let k = 0; k < 3; k++) { g.globalAlpha = (o.a || 1) * [.75, .5, .4][k]; g.lineWidth = w * [1, .7, .55][k]; const j = o.j === undefined ? w * .42 : o.j; g.beginPath(); pts.forEach((p, i) => { const x = p[0] + (r() - .5) * j * 2, y = p[1] + (r() - .5) * j * 2; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } g.restore();
}
const circ = (x, y, r, a0 = 0, n = 30, over = .25) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + i / n * (TAU + over), q = r * (1 + .05 * Math.sin(a * 1.5 + x)); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });

// ---- 전장 지도. 지형, 높이, 길, 건물은 모두 지도 생성기가 만든 값이다
// 지도(GameMap)에서 그리는 데 필요한 것만 추린다. 높이는 한 변을 많아야 100칸으로 잰다
const model = m => {
  const st = Math.max(10, Math.ceil(Math.max(m.W, m.H) / 100)), hx = Math.floor(m.W / st), hy = Math.floor(m.H / st), h = new Float32Array((hx + 1) * (hy + 1)); for (let j = 0; j <= hy; j++) for (let i = 0; i <= hx; i++) h[j * (hx + 1) + i] = m.rawH(i / hx * m.W, j / hy * m.H);
  return { W: m.W, H: m.H, nx: m.nx, ny: m.ny, hx, hy, h, t: Uint8Array.from(m.t), bld: m.bld.map(b => [(b.i + b.w / 2) * CELL, (b.j + b.h / 2) * CELL, b.w * CELL, b.h * CELL]), roads: m.roads.map(q => q.pts || q), objs: m.objs.map(o => ({ n: o.n, x: o.x, y: o.y, r: o.r, pts: o.pts })) };
};
const mods = new Map(), of = s => { let m = mods.get(s.id); if (!m) mods.set(s.id, m = model(new GameMap({ mg: 3, ...s }))); return m; }; // 시나리오의 지도는 한 번만 만든다
const contours = m => {
  if (m.C) return m.C; const nx = m.hx, ny = m.hy, h = m.h; let lo = 1e9, hi = -1e9; for (let k = 0; k < h.length; k++) { lo = Math.min(lo, h[k]); hi = Math.max(hi, h[k]); }
  const dz = [1, 1.25, 2, 2.5, 5].find(v => (hi - lo) / v < 19) || 10, C = [];
  for (let n = Math.ceil(lo / dz); n * dz < hi; n++) { const L = n * dz + .013, seg = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i, v = [h[q], h[q + 1], h[q + nx + 2], h[q + nx + 1]], P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], e = []; for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if (a < L !== b < L) { const t = (L - a) / (b - a), p = P[k], r = P[(k + 1) % 4]; e.push([(p[0] + (r[0] - p[0]) * t) / nx, (p[1] + (r[1] - p[1]) * t) / ny]); } } if (e.length >= 2) seg.push(e[0], e[1]); if (e.length === 4) seg.push(e[2], e[3]); } C.push([n, seg]); }
  return m.C = C;
};
const MAPS = {
  ge: { bg: '#e2d8ba', fo: '#b9bd8f', tree: '#5c6b3f', wh: '#d3bd7e', pl: '#cbb08c', wa: '#8fb0b4', rub: '#b9a68c', co: '#9b6a3c', rd: '#3a332a', rf: '#efe7cd', bd: '#26221c', gr: 'rgba(40,40,50,.35)', ink: '#26221c' },
  su: { bg: '#e6dfc4', fo: '#a5c08a', tree: '#3f6b3c', wh: '#e0cd8f', pl: '#d8c19b', wa: '#86b3c4', rub: '#c4ad8e', co: '#b0713a', rd: '#5a3524', rf: '#f3d9a8', bd: '#2b1d18', gr: 'rgba(90,60,40,.35)', ink: '#2b1d18' },
};
function drawMap(g, m, W, H, th, o = {}) {
  const c = MAPS[th], sx = W / m.W, sy = H / m.H, r = rnd(5), px = 8 * sx, cells = m.t, at = (i, j) => i < 0 || j < 0 || i >= m.nx || j >= m.ny ? -1 : cells[j * m.nx + i]; g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  const each = (t, f, st = 1) => { for (let j = 0; j < m.ny; j += st) for (let i = (j / st % 2) * st >> 1; i < m.nx; i += st) if (t.includes(at(i, j))) f((i + .5) * px, (j + .5) * 8 * sy, i, j); };
  const area = (t, col, k) => { g.fillStyle = col; g.beginPath(); each(t, (x, y) => { g.moveTo(x + px * k, y); g.arc(x, y, px * k, 0, TAU); }); g.fill(); };
  area([3], c.pl, .75); area([2], c.wh, .75); area([5], c.fo, 1); area([12], c.rub, .7); area([9, 10, 11], c.wa, .9);
  const gap = Math.max(1, Math.round(5 / px)); g.strokeStyle = c.wa; g.lineWidth = 1.2; g.beginPath(); each([8], (x, y) => { g.moveTo(x - 3.2, y); g.lineTo(x + 3.2, y); }, gap + 1 & ~1 || 2); g.stroke();
  g.strokeStyle = c.co; for (const [k, s] of contours(m)) { const big = k % 4 === 0; g.lineWidth = (big ? 1.1 : .55) * (o.k || 1); g.globalAlpha = big ? .9 : .6; g.beginPath(); for (let i = 0; i < s.length; i += 2) { g.moveTo(s[i][0] * W, s[i][1] * H); g.lineTo(s[i + 1][0] * W, s[i + 1][1] * H); } g.stroke(); } g.globalAlpha = 1;
  const step = Math.max(2, Math.round(9 / px)), q = Math.min(3, Math.max(1.8, px * .45)); g.strokeStyle = c.tree; g.lineWidth = .9; each([5], (x0, y0) => { const x = x0 + (r() - .5) * px, y = y0 + (r() - .5) * px; g.beginPath(); g.arc(x, y, q, Math.PI * .9, TAU * 1.03); g.moveTo(x, y); g.lineTo(x, y + q * 1.3); g.stroke(); }, step);
  g.fillStyle = c.tree; each([14], (x, y) => { g.beginPath(); g.arc(x, y, 1.2, 0, TAU); g.fill(); }, 2);
  for (const p of [[c.rd, 9], [c.rf, 5]]) { g.strokeStyle = p[0]; g.lineWidth = Math.max(p[1] === 9 ? 2.6 : 1.2, p[1] * sx); g.lineJoin = 'round'; for (const R of m.roads) { g.beginPath(); R.forEach((v, i) => i ? g.lineTo(v[0] * sx, v[1] * sy) : g.moveTo(v[0] * sx, v[1] * sy)); g.stroke(); } }
  // 철길은 가로 침목, 대전차호는 톱니로 나타낸다
  for (const [t, ln] of [[16, 1], [15, 0]]) { const L = []; for (let j = 0; j < m.ny; j++) { let a = 0, n = 0; for (let i = 0; i < m.nx; i++) if (at(i, j) === t) { a += i; n++; } if (n) L.push([(a / n + .5) * px, (j + .5) * 8 * sy]); } if (!L.length) continue; g.strokeStyle = g.fillStyle = c.bd; g.lineWidth = 1.4; if (ln) { g.beginPath(); L.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); } L.forEach(([x, y], i) => { if (i % 2) return; g.beginPath(); if (ln) { g.moveTo(x - 3.5, y); g.lineTo(x + 3.5, y); g.stroke(); } else { g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y); g.lineTo(x - 3, y + 3); g.fill(); } }); }
  g.fillStyle = c.bd; for (const b of m.bld) { const w = Math.max(2.6, b[2] * sx * .85), h = Math.max(2.6, b[3] * sy * .85); g.fillRect(b[0] * sx - w / 2, b[1] * sy - h / 2, w, h); }
  if (o.grid !== 0) { const u = m.W > 1200 ? 200 : 100; g.strokeStyle = c.gr; g.lineWidth = .7; g.fillStyle = c.ink; g.font = `${o.gf || 9}px "Courier New",monospace`; g.textAlign = 'left'; g.textBaseline = 'top'; for (let i = 1; i * u < m.W; i++) { const x = i * u * sx; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.globalAlpha = .65; g.fillText(40 + i * u / 100, x + 2, 2); g.globalAlpha = 1; } for (let i = 1; i * u < m.H; i++) { const y = i * u * sy; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.globalAlpha = .65; g.fillText(70 - i * u / 100, 2, y + 1); g.globalAlpha = 1; } }
}
// 명령서의 전장 지도: 목표, 우리 쪽 공격 방향이나 방어선, 축척. 독일군은 서쪽, 소련군은 동쪽에서 시작한다
function sketch(cv, s, side, col) {
  const m = s.m, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * 2; cv.height = H * 2; const g = cv.getContext('2d'); g.scale(2, 2); drawMap(g, m, W, H, side ? 'su' : 'ge'); const X = v => v / m.W * W, Y = v => v / m.H * H, d = side ? -1 : 1, own = col(side), def = s.type === 'attack' && s.att !== side;
  const label = (t, x, y, c) => { g.font = PFT(12); const w = g.measureText(t).width / 2 + 3; x = Math.max(w, Math.min(W - w, x)); g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = '#efe6cb'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  const O = [...m.objs].sort((a, b) => b.pts - a.pts); for (const o of O) pencil(g, circ(X(o.x), Y(o.y), Math.max(10, X(o.r))), s.type === 'attack' ? col(1 - s.att) : MAPS.ge.ink, 2);
  if (def) for (const o of O.slice(0, 3)) { const R = Math.max(10, X(o.r)) + 9, P = Array.from({ length: 13 }, (_, i) => { const a = (side ? Math.PI : 0) + (i - 6) * .16; return [X(o.x) + Math.cos(a) * R, Y(o.y) + Math.sin(a) * R]; }); pencil(g, P, own, 2.6); P.forEach(([x, y], i) => { if (i % 2) return; const a = (side ? Math.PI : 0) + (i - 6) * .16; pencil(g, [[x, y], [x + Math.cos(a) * 6, y + Math.sin(a) * 6]], own, 2); }); }
  else [...O].sort((a, b) => a.y - b.y).slice(0, 3).forEach((o, i, l) => { const x0 = side ? W * .97 : W * .03, y0 = H * (l.length > 1 ? .22 + .56 * i / (l.length - 1) : .5), R = Math.max(10, X(o.r)) + 7, tx = X(o.x), ty = Y(o.y), a = Math.atan2(ty - y0, tx - x0), x1 = tx - Math.cos(a) * R, y1 = ty - Math.sin(a) * R; if ((x1 - x0) * d < 14) return; const mx = (x0 + x1) / 2, my = y0 + (y1 - y0) * .25, P = Array.from({ length: 15 }, (_, k) => { const t = k / 14, u = 1 - t; return [u * u * x0 + 2 * u * t * mx + t * t * x1, u * u * y0 + 2 * u * t * my + t * t * y1]; }), e = Math.atan2(y1 - P[12][1], x1 - P[12][0]); pencil(g, P, own, 3); for (const q of [-2.6, 2.6]) pencil(g, [[x1, y1], [x1 + Math.cos(e + q) * 11, y1 + Math.sin(e + q) * 11]], own, 3); });
  g.font = PFT(12); const taken = O.map(o => { const R = Math.max(10, X(o.r)) * .8; return [X(o.x) - R, Y(o.y) - R, X(o.x) + R, Y(o.y) + R]; }).concat([[W - X(m.W > 1200 ? 400 : 200) - 14, H - 21, W, H]]);
  for (const o of O) { const R = Math.max(10, X(o.r)), x = X(o.x), y = Y(o.y), w = g.measureText(o.n).width / 2 + 3, C = [[x, y + R + 9], [x, y - R - 9], [x + R + w + 2, y], [x - R - w - 2, y], [x + w, y + R + 9], [x - w, y + R + 9], [x + w, y - R - 9], [x - w, y - R - 9]].map(([a, b]) => { a = Math.max(w, Math.min(W - w, a)); const q = [a - w, b - 8, a + w, b + 8]; return [a, b, q, taken.reduce((s, k) => s + Math.max(0, Math.min(q[2], k[2]) - Math.max(q[0], k[0])) * Math.max(0, Math.min(q[3], k[3]) - Math.max(q[1], k[1])), b < 8 || b > H - 8 ? 1e4 : 0)]; }), c = C.reduce((a, b) => b[3] < a[3] - 1 ? b : a); taken.push(c[2]); label(o.n, c[0], c[1], MAPS.ge.ink); }
  const u = m.W > 1200 ? 400 : 200, w = X(u); g.fillStyle = '#efe6cbdd'; g.fillRect(W - w - 14, H - 21, w + 14, 21); g.strokeStyle = g.fillStyle = MAPS.ge.ink; g.lineWidth = 1.6; g.beginPath(); g.moveTo(W - w - 7, H - 9); g.lineTo(W - w - 7, H - 5); g.lineTo(W - 7, H - 5); g.lineTo(W - 7, H - 9); g.stroke(); g.font = MONO(11); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(u + 'm', W - w / 2 - 7, H - 13);
}

// ---- 부대 기호. 당시 양쪽 군대의 전술 기호를 단순하게 고쳤다
function sym(g, k, s, x, y, z, col, w = 1.6) {
  g.save(); g.translate(x, y); g.scale(z, z); g.strokeStyle = g.fillStyle = col; g.lineWidth = w / z; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); const L = (...a) => a.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); let fl = 0;
  if (k === 'tank' || k === 'spg') { L([-.95, 0], [0, -.6], [.95, 0], [0, .6], [-.95, 0]); if (s) L([0, 0], [0, -1]); if (k === 'spg') L([-.4, .32], [.4, -.32]); }
  else if (k === 'gun') { L([0, -.95], [0, .8]); if (s) { L([-.5, .35], [0, -.1], [.5, .35]); L([-.3, -.6], [0, -.95], [.3, -.6]); } else { L([-.55, .25], [-.55, .7], [.55, .7], [.55, .25]); L([-.28, -.62], [0, -.95], [.28, -.62]); } }
  else if (k === 'mg') { L([0, .8], [0, -.9]); L([-.35, -.5], [0, -.95], [.35, -.5]); if (s) L([-.5, .8], [.5, .8]); else { L([-.5, .15], [.5, .15]); L([-.5, .45], [.5, .45]); } }
  else if (k === 'mort') { g.arc(0, .42, .42, 0, TAU); L([0, 0], [0, -.95]); if (!s) L([-.3, -.62], [0, -.95], [.3, -.62]); }
  else if (k === 'ht') { L([-.95, -.45], [.95, -.45], [.7, .25], [-.7, .25], [-.95, -.45]); for (const v of [-.45, .45]) { g.moveTo(v + .18, .55); g.arc(v, .55, .18, 0, TAU); } }
  else if (k === 'at') { L([-.7, .75], [0, -.85], [.7, .75]); L([-.42, .1], [.42, .1]); }
  else if (k === 'snip') { g.arc(0, 0, .6, 0, TAU); L([-.95, 0], [.95, 0]); L([0, -.95], [0, .95]); }
  else if (k === 'fo') { L([0, -.8], [.85, .65], [-.85, .65], [0, -.8]); g.moveTo(.14, .2); g.arc(0, .2, .14, 0, TAU); }
  else if (k === 'hq1' || k === 'hq2') { L([-.5, .95], [-.5, -.85]); if (s) L([-.5, -.85], [.75, -.85], [.75, -.1], [-.5, -.1]); else L([-.5, -.85], [.8, -.45], [-.5, -.05]); fl = k === 'hq2'; }
  else if (s) { g.arc(0, .45, .85, Math.PI, TAU); L([-.85, .45], [-.85, .75]); L([.85, .45], [.85, .75]); }
  else { L([-.85, 0], [.85, 0]); L([-.85, -.4], [-.85, .4]); L([.85, -.4], [.85, .4]); L([0, 0], [0, -.75]); }
  if (fl) g.fill(); g.stroke(); g.restore();
}
// 부대가 어떤 기호를 쓰는지
const kind = k => { const d = UNITS[k]; return d.cls === 'veh' ? d.kind === 'tank' || d.kind === 'spg' ? d.kind : 'ht' : d.cls === 'gun' ? 'gun' : d.mort ? 'mort' : d.hq ? 'hq' + d.hq : d.fo ? 'fo' : d.sup ? 'mg' : d.at ? 'at' : d.stealth ? 'snip' : 'sq'; };
// ---- 동부전선 작전 지도: 직접 그린 그림 (tools/maps/draw.py). AT 은 시나리오의 그림 위 좌표
// 같은 해면 한국어는 뒤쪽 연도를 줄인다
const span = (a, b) => TR(a) + ' ~ ' + (TR.lang === 'ko' && a.slice(0, 5) === b.slice(0, 5) ? b.slice(6) : TR(b));
const SHEET = {
  19: [span('1941년 6월 22일', '1941년 8월 25일'), TR('독일군의 침공')], 20: [span('1941년 8월 26일', '1941년 12월 5일'), TR('모스크바로 가는 길')], 21: [span('1941년 12월 5일', '1942년 5월 7일'), TR('소련군의 겨울 공세')],
  23: [span('1942년 7월 24일', '1942년 11월 18일'), TR('스탈린그라드로 가는 길')], 26: [span('1943년 2월 19일', '1943년 3월 18일'), TR('하리코프 반격')], 27: [span('1943년 7월 4일', '1943년 8월 1일'), TR('쿠르스크 전투')],
  30: [span('1944년 6월 22일', '1944년 8월 19일'), TR('바그라티온 작전')], 31: [span('1944년 8월 19일', '1944년 12월 31일'), TR('발칸과 헝가리')], 32: [span('1945년 1월 12일', '1945년 3월 30일'), TR('오데르강까지')],
};
const AT = { s41b: [19, 816, 997], s41x: [19, 854, 1053], s41r: [19, 775, 459], s41y: [20, 744, 723], s41k: [20, 1201, 1076], s41t: [20, 1356, 852], s41d: [20, 1138, 451], s41m: [21, 1295, 546], s42s: [23, 1343, 734], s43k: [26, 1050, 830], s43z: [27, 1220, 987], s44b: [30, 1358, 929], s44h: [31, 803, 564], s45b: [32, 634, 702], polunino: [21, 983, 502], velikiye: [21, 541, 493] };
// 표에 없는 시나리오는 날짜가 맞는 지도의 가운데를 보여 준다
const at = s => AT[s.id] || [s.y < 41.65 ? 19 : s.y < 41.92 ? 20 : s.y < 42.5 ? 21 : s.y < 43.1 ? 23 : s.y < 43.4 ? 26 : s.y < 44 ? 27 : s.y < 44.65 ? 30 : s.y < 45 ? 31 : 32, 1050, 800];
// ---- 초시계: 바늘은 이번 1분에서 지난 초
const face = {}, watch = (cv, sec, s) => {
  const N = 136, g = cv.getContext('2d'); if (cv.width !== N) cv.width = cv.height = N;
  if (!face[s]) { const c = face[s] = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.scale(N / 128, N / 128); g.translate(64, 64); const C = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }; g.shadowColor = '#0009'; g.shadowBlur = 8; g.shadowOffsetY = 4; const q = g.createLinearGradient(-60, -60, 60, 60); q.addColorStop(0, '#e6e6e0'); q.addColorStop(.5, '#75776f'); q.addColorStop(1, '#c9cac2'); C(58, q); g.shadowColor = '#0000'; C(51, s ? '#ece5d0' : '#16171a'); g.strokeStyle = g.fillStyle = s ? '#1f1a14' : '#e9e2c4'; for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, k = i % 5 ? 45 : 42; g.lineWidth = i % 5 ? .8 : 2.2; g.beginPath(); g.moveTo(Math.sin(a) * 48, -Math.cos(a) * 48); g.lineTo(Math.sin(a) * k, -Math.cos(a) * k); g.stroke(); } g.font = MONO(11); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 3; i <= 12; i += 3) { const a = i / 12 * TAU; g.fillText(i * 5, Math.sin(a) * 33, -Math.cos(a) * 33); } }
  g.clearRect(0, 0, N, N); g.drawImage(face[s], 0, 0); g.save(); g.scale(N / 128, N / 128); g.translate(64, 64); const a = sec / 60 * TAU; g.strokeStyle = g.fillStyle = '#c9362a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-Math.sin(a) * 10, Math.cos(a) * 10); g.lineTo(Math.sin(a) * 43, -Math.cos(a) * 43); g.stroke(); g.beginPath(); g.arc(0, 0, 3.5, 0, TAU); g.fill(); g.restore();
};
return { TX, pencil, circ, model, of, MAPS, drawMap, sketch, sym, kind, SHEET, AT, at, watch };
})();
