'use strict';
// 작전 모드의 화면. 규칙은 js/op.js 에 있고 여기서는 보여 주고 명령만 받는다. 겉모습은 op.css, 종이와 연필은 js/paper.js
const OpView = (() => {
  const M = 20; // M: 지도 둘레의 칸 번호 자리
  const KIND = { inf: TR('보병'), mot: TR('차량화보병'), eng: TR('공병'), rec: TR('정찰'), tank: TR('전차'), at: TR('대전차포') }, SIZE = { 1: TR('중대'), 2: TR('대대'), 5: TR('연대') }, PH = [TR('새벽'), TR('낮'), TR('저녁'), TR('밤')];
  const RES = { rout: TR('적이 무너져 흩어졌다'), win: TR('적을 밀어냈다'), draw: TR('결판이 나지 않았다'), fail: TR('공격이 막혔다') }, DEF = { rout: TR('아군이 무너졌다'), win: TR('아군이 밀려났다'), draw: TR('버티고 있다'), fail: TR('공격을 막아 냈다') };
  let op, on = false, side = 1, sel = new Set(), cell = null, hover = null, gun = false, sup = null, note = '', aim = 0, c = 44, bg = null, anim = null, last = null, dpr = 1, cv, g, loop0, own = new Set(), D, E, N;
  // 저장 열쇠. 폴루니노는 작전이 하나뿐이던 때의 이름을 그대로 쓴다. fk: 그 작전에서 싸우던 전투
  const tail = id => id === 'polunino' ? '' : '.' + id, KEY = () => 'steppe.op' + tail(D.id), fk = id => 'steppe.opb' + tail(id);
  const store = { get() { try { const v = localStorage.getItem(KEY()); return v && JSON.parse(v).v === 2 ? v : null; } catch (e) { return null; } }, set(v) { try { v === null ? localStorage.removeItem(KEY()) : localStorage.setItem(KEY(), v); } catch (e) { /* 저장 불가 환경 */ } } };

  // ---- 바탕: 등고선, 숲, 물길, 길. 한 칸이 q 화소인 종이 지도
  const relief = m => { const W = m.ew, H = m.eh, r = atob(m.e), a = Float32Array.from(r, v => v.charCodeAt(0)), b = new Float32Array(W * H), cl = (v, n) => v < 0 ? 0 : v >= n ? n - 1 : v; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += a[cl(y + j, H) * W + cl(x + i, W)]; b[y * W + x] = s / 9; } return { W, H, at: (x, y) => b[cl(y, H) * W + cl(x, W)], lo: b.reduce((p, v) => Math.min(p, v)), hi: b.reduce((p, v) => Math.max(p, v)) }; };
  // 칸마다의 이름: 마을, 독일군 거점, 시가 구역 번호. 거점과 구역은 km 자리로 적혀 있다 (자료의 모양은 OPERATIONS.md)
  const cells = d => { const C = new Map(), at = (x, y) => { const k = y * d.w + x; return C.get(k) || C.set(k, { post: [], blk: [] }).get(k); }, km = v => Math.floor(v / .512); for (const s of d.sites) at(s.x, s.y).site = s; for (const p of d.posts || []) at(km(p.km[0]), km(p.km[1])).post.push(p); for (const [n, x, y] of d.blocks || []) at(km(x), km(y)).blk.push(n); return C; };
  const spot = q => q ? q.site ? q.site.n : q.post.length ? q.post.slice(0, 2).map(p => p.n).join(', ') : q.blk.length ? TR`시가 구역 ${q.blk.join('·')}` : '' : '';
  const cellOf = (x, y) => N.get(y * D.w + x);
  function use(id) { if (D && D.id === id || !OPS[id]) return; D = OPS[id]; E = relief(OPMAP[D.map]); N = cells(D); }
  use('polunino');
  const guess = s => D.units.every(u => u.s !== s || u.est); // 그 진영의 부대가 모두 추정인 작전
  const snow = () => D.season === 'winter', soil = m => snow() ? TR('눈 덮인 언 땅') : m > .9 ? TR('깊은 진흙') : m > .5 ? TR('진흙') : TR('땅이 조금 마름');
  function ground(q) {
    const m = OPMAP[D.map], W = E.W, H = E.H, t = document.createElement('canvas'), o = document.createElement('canvas'), z = q / 44, k = q / .512, P = Paper.MAPS.ge; t.width = W; t.height = H; o.width = D.w * q; o.height = D.h * q; const a = t.getContext('2d'), im = a.createImageData(W, H), b = o.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (E.at(x + 1, y) - E.at(x - 1, y) + E.at(x, y + 1) - E.at(x, y - 1)) * .9, h = (E.at(x, y) - E.lo) / (E.hi - E.lo), i = (y * W + x) * 4; const B = snow() ? [229, 229, 219] : [222, 216, 186], K = snow() ? [6, 0, -10] : [8, -6, -24]; for (let j = 0; j < 3; j++) im.data[i + j] = B[j] + h * K[j] + s; im.data[i + 3] = 255; }
    a.putImageData(im, 0, 0); b.imageSmoothingQuality = 'high'; b.drawImage(t, 0, 0, o.width, o.height);
    const path = p => { b.beginPath(); for (let i = 0; i < p.length; i += 2) b[i ? 'lineTo' : 'moveTo'](p[i] * k, p[i + 1] * k); };
    const tr = document.createElement('canvas'), n = Math.max(12, Math.round(22 * z)); tr.width = tr.height = n; const e = tr.getContext('2d'); e.strokeStyle = P.tree; e.lineWidth = Math.max(.8, z); for (const [x, y] of [[.28, .3], [.78, .72]]) { e.beginPath(); e.arc(x * n, y * n, n * .15, Math.PI * .9, TAU * 1.03); e.moveTo(x * n, y * n); e.lineTo(x * n, y * n + n * .2); e.stroke(); }
    const pat = b.createPattern(tr, 'repeat'); for (const p of m.lines.wood) { path(p); b.fillStyle = snow() ? '#b5c2aacc' : '#b4c090cc'; b.fill(); b.fillStyle = pat; b.fill(); }
    // 등고선
    const dz = [6, 9, 12, 15, 18, 24, 30].find(v => (E.hi - E.lo) / v < 14) || 36, sx = o.width / W, sy = o.height / H; b.strokeStyle = P.co;
    for (let L = Math.ceil(E.lo / dz); L * dz < E.hi; L++) { const v = L * dz + .013, big = L % 4 === 0; b.lineWidth = (big ? 1.3 : .7) * Math.max(.7, z); b.globalAlpha = big ? .8 : .5; b.beginPath(); for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const Q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], h = Q.map(p => E.at(p[0], p[1])), s = []; for (let i = 0; i < 4; i++) { const A = h[i], B = h[(i + 1) % 4]; if (A < v !== B < v) { const u = (v - A) / (B - A), p = Q[i], r = Q[(i + 1) % 4]; s.push([(p[0] + (r[0] - p[0]) * u + .5) * sx, (p[1] + (r[1] - p[1]) * u + .5) * sy]); } } for (let i = 0; i + 1 < s.length; i += 2) { b.moveTo(...s[i]); b.lineTo(...s[i + 1]); } } b.stroke(); } b.globalAlpha = 1;
    // 집이 들어찬 시가지. 강과 길보다 밑에 깐다
    if (m.lines.city) { const t = document.createElement('canvas'), n = Math.max(10, Math.round(13 * z)); t.width = t.height = n; const e = t.getContext('2d'); e.fillStyle = P.bd + '66'; for (const [x, y, w, h] of [[.08, .1, .3, .2], [.55, .06, .2, .34], [.12, .55, .2, .32], [.52, .62, .36, .2]]) e.fillRect(x * n, y * n, w * n, h * n); const c = b.createPattern(t, 'repeat'); for (const p of m.lines.city) { path(p); b.fillStyle = '#b9a98455'; b.fill(); b.fillStyle = c; b.fill(); } }
    if (m.g.some(t => t.includes('c'))) { b.fillStyle = '#a8946a38'; m.g.forEach((t, y) => { for (let x = 0; x < D.w; x++) if (t[x] === 'c') b.fillRect(x * q, y * q, q, q); }); }
    const [far, wide] = (D.land || {}).river || [1e9, 0], len = p => { let a = 0; for (let i = 2; i < p.length; i += 2) a += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return a; };
    b.lineJoin = b.lineCap = 'round'; b.strokeStyle = snow() ? '#7f9fae' : '#6d9bab'; m.lines.water.forEach((p, i) => { b.lineWidth = Math.max((i < m.deep ? 4 : 2.4) * z, i < m.deep || len(p) > far ? wide / 1000 * k : 0); path(p); b.stroke(); });
    const thin = m.bld ? .55 : 1; for (const [s, w] of [[P.rd, 3.2], [P.rf, 1.5]]) { b.strokeStyle = s; m.lines.road.forEach((p, i) => { b.lineWidth = w * z * (m.paved && m.paved[i] ? 1 : thin); path(p); b.stroke(); }); }
    b.lineCap = 'butt'; for (const p of m.lines.rail) { path(p); b.strokeStyle = P.bd; b.lineWidth = 1.6 * z; b.stroke(); b.setLineDash([1.6 * z, 6 * z]); b.lineWidth = 7 * z; b.stroke(); b.setLineDash([]); }
    // 건물이 한 채씩 있는 지도. 벽돌집은 진하고 나무집은 옅다
    if (m.bld) for (let i = 0; i < m.bld.length; i += 6) { const [x, y, w, h, , br] = m.bld.slice(i, i + 6), a = Math.max(1, w / 1000 * k), e = Math.max(1, h / 1000 * k); b.fillStyle = br ? P.bd : P.bd + '99'; b.fillRect(x / 1000 * k - a / 2, y / 1000 * k - e / 2, a, e); }
    // 큰 강의 다리: 길이 강을 건너는 자리에서 칸 경계에 가장 가까운 곳
    for (const [x, y, X, Y, v] of m.riv || []) { if (v !== 2) continue; const ex = (x + X + 1) / 2 * .512, ey = (y + Y + 1) / 2 * .512; let at = [ex, ey], best = .4; for (const w of m.lines.water.slice(0, m.deep || 0)) for (const l of m.lines.road) for (let i = 2; i < w.length; i += 2) for (let j = 2; j < l.length; j += 2) { const ax = w[i - 2], ay = w[i - 1], ux = w[i] - ax, uy = w[i + 1] - ay, bx = l[j - 2], by = l[j - 1], vx = l[j] - bx, vy = l[j + 1] - by, n = ux * vy - uy * vx; if (!n) continue; const t = ((bx - ax) * vy - (by - ay) * vx) / n, s = ((bx - ax) * uy - (by - ay) * ux) / n; if (t < 0 || t > 1 || s < 0 || s > 1) continue; const p = [ax + ux * t, ay + uy * t, Math.atan2(vy, vx)], d = Math.hypot(p[0] - ex, p[1] - ey); if (d < best) { best = d; at = p; } }
      b.save(); b.translate(at[0] * k, at[1] * k); b.rotate(at[2] === undefined ? X === x ? Math.PI / 2 : 0 : at[2]); b.fillStyle = PAP; b.fillRect(-7 * z, -3.4 * z, 14 * z, 6.8 * z); b.strokeStyle = INK; b.lineWidth = 1.8 * z; b.beginPath(); for (const e of [-1, 1]) { b.moveTo(-9 * z, e * 5.6 * z); b.lineTo(-6 * z, e * 3.4 * z); b.lineTo(6 * z, e * 3.4 * z); b.lineTo(9 * z, e * 5.6 * z); } b.stroke(); b.restore(); }
    b.strokeStyle = 'rgba(40,40,50,.2)'; b.lineWidth = Math.max(.6, .8 * z); b.beginPath(); for (let x = 1; x < D.w; x++) { b.moveTo(x * q, 0); b.lineTo(x * q, o.height); } for (let y = 1; y < D.h; y++) { b.moveTo(0, y * q); b.lineTo(o.width, y * q); } b.stroke();
    // 시가 구역 번호와 거점의 정확한 자리. 말이 놓이면 가려지고, 그때는 칸에 마우스를 올려 읽는다
    b.font = MONO(Math.max(9, 11 * z)); b.textAlign = 'center'; b.textBaseline = 'middle'; b.lineJoin = 'round'; for (const [n, x, y] of D.blocks || []) { b.lineWidth = 3.4 * z; b.strokeStyle = '#efe6cbee'; b.strokeText(n, x * k, y * k); b.fillStyle = INK; b.fillText(n, x * k, y * k); }
    for (const { km: [x, y] } of D.posts || []) { const r = 4 * z; b.beginPath(); b.moveTo(x * k, y * k - r * 1.2); b.lineTo(x * k + r * 1.15, y * k + r * .8); b.lineTo(x * k - r * 1.15, y * k + r * .8); b.closePath(); b.fillStyle = SC[0]; b.strokeStyle = PAP; b.lineWidth = 1.2 * z; b.fill(); b.stroke(); }
    b.fillStyle = P.bd; if (!m.bld) for (const s of D.sites) for (const [x, y, w, h] of [[-.22, -.12, .15, .1], [.02, -.17, .11, .13], [.2, -.05, .1, .13], [-.12, .06, .12, .12], [.08, .09, .16, .09]]) b.fillRect((s.x + .5 + x) * q, (s.y + .5 + y) * q, w * q, h * q);
    return o;
  }
  // 차지한 땅의 빛깔과 전선. 전선은 양쪽 색을 나란히 그어 어느 쪽 땅인지 보인다
  function front(b, own, q) {
    const at = (x, y) => own[y * D.w + x]; for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) { b.fillStyle = at(x, y) ? 'rgba(171,38,29,.1)' : 'rgba(36,73,125,.1)'; b.fillRect(x * q, y * q, q, q); }
    b.save(); b.lineWidth = Math.max(1.4, q * .055); b.lineCap = 'square'; const d = q * .035; for (const s of [0, 1]) { b.strokeStyle = SC[s]; b.beginPath(); for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) { if (at(x, y) !== s) continue; for (const [a, e] of OP.D4) { const X = x + a, Y = y + e; if (X < 0 || Y < 0 || X >= D.w || Y >= D.h || at(X, Y) === s) continue; const u = (x + .5 + a * .5) * q - a * d, v = (y + .5 + e * .5) * q - e * d; b.moveTo(u - e * q / 2, v - a * q / 2); b.lineTo(u + e * q / 2, v + a * q / 2); } } b.stroke(); } b.restore();
  }
  const by = i => [i - 1, i + 1].some(j => { const o = N.get(j); return o && (o.site || o.post.length); }); // 옆 칸에도 이름이 있나
  // 칸에 맞추면 글자가 너무 눌리는 이름은 뒤를 줄인다. 온전한 이름은 칸에 마우스를 올리면 나온다
  const fitT = (b, t, m) => { if (b.measureText(t).width * .74 <= m) return t; let n = t.length - 1; while (n > 2 && b.measureText(t.slice(0, n).trim() + '…').width * .74 > m) n--; return t.slice(0, n).trim() + '…'; };
  function names(b, q) { b.font = PFT(Math.max(11, q * .28), 900); b.textAlign = 'center'; b.textBaseline = 'alphabetic'; b.lineJoin = 'round'; for (const s of D.sites) { const x = (s.x + .5) * q, y = (s.y + .5) * q - q * .4, m = by(s.y * D.w + s.x) ? q * 1.02 : q * 2.6, t = fitT(b, s.n + (s.est ? '?' : ''), m), l = Math.min(m, b.measureText(t).width); b.strokeStyle = '#efe6cbee'; b.lineWidth = 3.5; b.strokeText(t, x, y, m); b.fillStyle = s.key ? RED : INK; b.fillText(t, x, y, m); if (s.key) b.fillRect(x - l / 2, y + 2, l, 1.5); }
    // 거점의 이름은 칸마다 하나. 더 있으면 +n 으로 적는다. 옆 칸에도 이름이 있으면 칸 너비에 맞춘다
    if (D.posts) for (const [i, v] of N) { if (v.site || !v.post.length) continue; const t = v.post[0].n + (v.post.length > 1 ? ` +${v.post.length - 1}` : ''), x = (i % D.w + .5) * q, y = (Math.floor(i / D.w) + .5) * q - q * .4; b.font = PFT(Math.max(10, q * .23), 700); b.lineWidth = 3; b.strokeStyle = '#efe6cbee'; b.fillStyle = SC[0]; const m = by(i) ? q * .96 : q * 1.9, w = fitT(b, t, m); b.strokeText(w, x, y, m); b.fillText(w, x, y, m); }
  }
  function size() {
    dpr = window.devicePixelRatio || 1; const f = $('#op .field'); c = clamp(Math.floor((f.clientWidth - 14 - M * 2) / D.w), 38, 62); const W = D.w * c + M * 2, H = D.h * c + M * 2; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const G = ground(Math.round(c * dpr)); bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const b = bg.getContext('2d'); b.scale(dpr, dpr); b.fillStyle = '#e6dcc0'; b.fillRect(0, 0, W, H); b.drawImage(G, M, M, D.w * c, D.h * c); b.strokeStyle = b.fillStyle = INK; b.lineWidth = 1.4; b.strokeRect(M, M, D.w * c, D.h * c); b.textAlign = 'center'; b.textBaseline = 'middle'; b.font = MONO(11);
    for (let x = 0; x < D.w; x++) { b.fillText(x + 1, M + (x + .5) * c, M / 2); } for (let y = 0; y < D.h; y++) { b.fillText(y + 1, M / 2, M + (y + .5) * c); b.fillText(y + 1, W - M / 2, M + (y + .5) * c); }
    b.font = PFT(11, 600); b.textAlign = 'left'; b.fillText(TR('한 칸 512m'), M, H - M / 2 + 1); b.textAlign = 'right'; b.fillText('© OpenStreetMap contributors (ODbL)', W - M, H - M / 2 + 1); draw();
  }

  // ---- 말. 아군은 흰 종이에 진영 색 테두리, 적은 진영 색으로 칠한 조각이다
  function sign(type, s, x, y, z, col) {
    if (type === 'rec' || type === 'eng') { g.save(); g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); if (type === 'rec') { g.rect(x - z, y - z * .6, z * 2, z * 1.2); g.moveTo(x - z, y + z * .6); g.lineTo(x + z, y - z * .6); } else { g.moveTo(x - z * .8, y + z * .55); g.lineTo(x - z * .8, y - z * .45); g.lineTo(x + z * .8, y - z * .45); g.lineTo(x + z * .8, y + z * .55); g.moveTo(x, y - z * .45); g.lineTo(x, y + z * .55); } g.stroke(); g.restore(); return; }
    Paper.sym(g, { inf: 'sq', mot: 'ht', tank: 'tank', at: 'gun' }[type] || 'sq', s, x, y, z, col, 1.6);
  }
  function counter(px, py, o) {
    const w = c * .86, h = c * .72, x = px - w / 2, y = py - h / 2, own = o.s === op.S.me, col = SC[o.s], pa = own ? PAP : col, ink = own ? col : '#f6eed6'; g.save(); g.globalAlpha = o.dim ? .72 : 1; g.lineWidth = 1.6; g.strokeStyle = own ? col : '#f6eed6';
    if (o.n > 1) { g.fillStyle = pa; g.fillRect(x + 3, y + 3, w, h); g.strokeRect(x + 3, y + 3, w, h); }
    g.shadowColor = '#0007'; g.shadowBlur = 3; g.shadowOffsetY = 1.5; g.fillStyle = pa; g.fillRect(x, y, w, h); g.shadowColor = '#0000'; g.strokeRect(x, y, w, h); if (o.on) { g.strokeStyle = RED; g.lineWidth = 2.6; g.strokeRect(x - 3, y - 3, w + 6, h + 6); }
    g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center';
    if (o.lv === 1) { g.font = PFT(c * .46, 900); g.fillText('?', px, py + 1); } else {
      sign(o.type, o.s, x + w * .3, y + h * .31, c * .17, ink); g.font = PFT(c * .27, 900); g.fillText(o.n > 1 ? '×' + o.n : { 1: 'I', 2: 'II', 5: 'III' }[o.sz], x + w * .78, y + h * .31); g.font = MONO(c * .27); g.fillText(o.men, px, y + h * .7);
      if (o.org !== undefined) { g.fillStyle = '#25211a33'; g.fillRect(x + 1, y + h - 4, w - 2, 3); g.fillStyle = o.org > 25 ? col : RED; g.fillRect(x + 1, y + h - 4, (w - 2) * o.org / 100, 3); }
    }
    if (o.res) { g.font = PFT(Math.max(10, c * .24), 900); g.lineWidth = 3; g.strokeStyle = PAP; g.strokeText(TR('예비'), px, y - 6); g.fillStyle = INK; g.fillText(TR('예비'), px, y - 6); }
    if (o.mine && !o.go) { g.fillStyle = RED; g.strokeStyle = PAP; g.lineWidth = 1.5; g.beginPath(); g.arc(x + w - 1, y + 1, 4, 0, TAU); g.fill(); g.stroke(); } g.restore();
  }
  const mid = (x, y) => [(x + .5) * c, (y + .5) * c];
  function reachThis(u) { let a = OP.TYPE[u.type].mp * (.6 + .4 * u.org / 100), x = u.x, y = u.y, n = 0; for (const [X, Y] of u.path) { a -= op.cost(u, x, y, X, Y); if (a < 0) break; n++; x = X; y = Y; if (op.known(u.s).some(e => e.lv > 1 && Math.abs(e.x - x) + Math.abs(e.y - y) === 1)) break; } return n; }
  const head = (P, col, w) => { const [x, y] = P[P.length - 1], [a, b] = P[P.length - 2], e = Math.atan2(y - b, x - a); for (const q of [-2.6, 2.6]) Paper.pencil(g, [[x, y], [x + Math.cos(e + q) * c * .24, y + Math.sin(e + q) * c * .24]], col, w); };
  // 말의 숫자를 덮지 않게 선의 앞(a)과 뒤(b)를 조금 자르고, 종이색을 밑에 깔아 어디서나 보이게 한다
  const trim = (P, a, b) => { const cut = (p, q, d) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(.45, d * c / l); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, n = P.length - 1, Q = P.slice(); Q[0] = cut(P[0], P[1], a); if (b) Q[n] = cut(P[n], P[n - 1], b); return Q; };
  const halo = (P, w) => { g.save(); g.globalAlpha = .85; g.strokeStyle = PAP; g.lineWidth = w + 3.5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); g.restore(); };
  // 이동은 먹색, 공격은 붉은 연필. 이번 턴에 닿는 데까지 실선이고 그 뒤는 점선
  function arrow(u, hot) { const n = reachThis(u), P = trim([[u.x, u.y], ...u.path].map(p => mid(...p)), .38, u.atk ? .3 : 0), col = u.atk ? RED : INK, w = hot ? 3 : 2; halo(P, w); if (n) Paper.pencil(g, P.slice(0, n + 1), col, w); if (n < P.length - 1) Paper.pencil(g, P.slice(n), col, w, { dash: [4, 6], a: .75 }); head(P, col, w); }
  function draw() {
    if (!op || !bg || !on) return; const S = op.S, me = S.me; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(dpr, 0, 0, dpr, M * dpr, M * dpr); g.save(); g.beginPath(); g.rect(-1, -1, D.w * c + 2, D.h * c + 2); g.clip(); front(g, S.own, c);
    if (sup) { for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) { const d = sup[op.i(x, y)]; if (d < 1e8) { g.fillStyle = `rgba(196,140,20,${Math.max(.08, .6 - d / 85)})`; g.fillRect(x * c, y * c, c, c); } } }
    if (anim) { const t = Math.min(1, (performance.now() - anim.t0) / 900), seen = {}; names(g, c); for (const id in anim.m) { const p = anim.m[id], u = anim.u[id], q = Math.min(p.length - 1.0001, t * (p.length - 1)), i = Math.max(0, Math.floor(q)), a = p[i], b = p[i + 1] || a, f = Math.max(0, q - i), [x, y] = mid(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), k = Math.round(x) + ',' + Math.round(y); if (seen[k]) continue; seen[k] = 1; counter(x, y, { s: u.s, type: u.type, sz: u.sz, n: 1, men: u.men }); } g.restore(); if (t < 1) requestAnimationFrame(draw); return; }
    const own = S.units.filter(u => u.s === me), foe = op.known(me), P = new Map(), F = new Map(); for (const u of own) { const k = op.i(u.x, u.y); (P.get(k) || P.set(k, []).get(k)).push(u); } for (const e of foe) { const k = op.i(e.x, e.y); (F.get(k) || F.set(k, []).get(k)).push(e); }
    for (const L of P.values()) { const u = L.slice().sort((a, b) => b.sz - a.sz)[0], m = L.filter(q => op.mine(q)), [x, y] = mid(u.x, u.y); counter(x, y, { s: me, type: u.type, sz: u.sz, n: L.length, men: L.reduce((a, q) => a + q.men, 0), org: L.reduce((a, q) => a + q.org, 0) / L.length, on: L.some(q => sel.has(q.id)), dim: !m.length, mine: m.length, go: !m.length || m.every(q => q.path.length || q.res || op.planOf(q)), res: L.some(q => q.res) }); }
    for (const L of F.values()) { const e = L.slice().sort((a, b) => b.lv - a.lv || b.sz - a.sz)[0], [x, y] = mid(e.x, e.y), all = L.every(q => q.lv > 2); counter(x, y, { s: 1 - me, lv: e.lv, type: e.type, sz: e.sz, n: L.length, men: all ? L.reduce((a, q) => a + op.unit(q.id).men, 0) : '~' + Math.max(1, Math.round(L.reduce((a, q) => a + ({ 1: 140, 2: 550, 5: 1800 })[q.sz], 0) / 100)) * 100, dim: e.t < S.turn }); }
    names(g, c); for (const u of own) if (u.path.length && op.mine(u)) arrow(u, sel.has(u.id));
    // 공격 계획: 제1제대는 실선, 제2제대는 점선
    if (me === 1) for (const p of S.plans) {
      const T = p.to.map(([x, y]) => mid(x, y)), hot = p.id === aim || [...p.u1, ...p.u2].some(i => sel.has(i)), w = hot ? 3 : 2;
      for (const id of [...p.u1, ...p.u2]) { const u = op.unit(id); if (!u) continue; const A = trim([mid(u.x, u.y), T[0]], .3, .3); halo(A, w); Paper.pencil(g, A, RED, w, p.u2.includes(id) ? { dash: [5, 7] } : {}); head(A, RED, w); }
      if (T.length > 1) { const A = trim(T, .3, .3); halo(A, w); Paper.pencil(g, A, RED, w, { dash: [12, 5] }); head(A, RED, w); }
      T.forEach(([x, y], i) => { g.fillStyle = RED; g.strokeStyle = PAP; g.lineWidth = 1.5; g.beginPath(); g.arc(x + c * .38, y + c * .36, c * .17, 0, TAU); g.fill(); g.stroke(); g.fillStyle = PAP; g.font = MONO(c * .24); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x + c * .38, y + c * .37); });
    }
    for (const id of S.art[me].fire || []) { const [x, y] = mid(id % D.w, Math.floor(id / D.w)), r = c * .54; Paper.pencil(g, Paper.circ(x, y, c * .46), RED, 2.4); for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) Paper.pencil(g, [[x + a * r * .7, y + b * r * .7], [x + a * r * 1.05, y + b * r * 1.05]], RED, 2.4); }
    if (last && !S.hold) for (const f of last.fights) { const x = (f.x + .1) * c, y = (f.y + .13) * c, r = c * .13; for (const q of [-1, 1]) Paper.pencil(g, [[x - r, y - r * q], [x + r, y + r * q]], RED, 2.6); }
    // 상급이 요구한 곳: 깃발
    for (const a of op.openAsks()) for (const [X, Y] of op.askDef(a).to) { const x = X * c, y = Y * c; g.fillStyle = RED; g.strokeStyle = PAP; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + c * .06, y + c * .99); g.lineTo(x + c * .06, y + c * .6); g.lineTo(x + c * .36, y + c * .7); g.lineTo(x + c * .1, y + c * .81); g.lineTo(x + c * .1, y + c * .99); g.closePath(); g.stroke(); g.fill(); }
    if (hover) { g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(hover[0] * c + 1, hover[1] * c + 1, c - 2, c - 2); } g.restore();
  }

  // ---- 옆 종이 ----
  const west = TR.lang === 'en' || TR.lang === 'ru', md = (m, d) => west ? new Date(Date.UTC(2000, m - 1, d)).toLocaleDateString(TR.lang === 'en' ? 'en-GB' : 'ru', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : TR`${m}월 ${d}일`, dm = (d, p) => md(d.m, d.d) + (west ? ', ' : ' ') + PH[p], day = t => dm(op.date(t), t % 4), place = (x, y) => spot(cellOf(x, y)) || TR`${x + 1}열 ${y + 1}행`, sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v), pct = v => Math.round(v * 100) + '%', dis = v => v ? '' : 'disabled';
  const planned = () => op.S.me === 1 ? op.S.plans.reduce((a, p) => a + (op.S.turn >= p.h ? p.art : 0), 0) : 0, bar = (n, v, t, lo) => `<div class="m"><span>${n}</span><u class="${lo ? 'lo' : ''}"><s style="width:${clamp(v, 0, 100)}%"></s></u><b>${t}</b></div>`;
  // 독일군: 고른 부대 하나를 떼고 붙인다
  function groupUI() {
    if (op.cmd(op.S.me) !== 'kg' || !sel.size) return ''; const H = `<h2>${TR('전투단 편성')}</h2>`; if (sel.size > 1) return H + `<p class="dim">${TR('떼고 붙이려면 위에서 부대를 하나만 골라 두세요.')}</p>`; const u = op.unit([...sel][0]); if (!u) return '';
    const P = op.pieces(u), T = op.takers(u), J = op.at(u.x, u.y, u.s).filter(v => op.canMerge(u, v)); let h = H + `<div class="acts"><button data-act="res" aria-pressed="${!!u.res}">${TR('예비로 두기')}</button><button data-act="split" ${dis(op.canSplit(u))}>${TR('중대 떼어 내기')}</button></div>`;
    if (P.length && T.length) h += `<div class="give"><select id="g-what" aria-label="${TR('넘길 것')}">${P.map(k => `<option value="${k}">${OP.PIECE[k][0]}</option>`).join('')}</select><select id="g-to" aria-label="${TR('받을 부대')}">${T.map(v => `<option value="${v.id}">${esc(v.n)}</option>`).join('')}</select><button data-act="give" class="tg">${TR('넘기기')}</button></div>`;
    else h += `<p class="dim">${TR('넘기려면 같은 칸이나 옆 칸에 아군이 있어야 합니다.')}</p>`;
    for (const v of J) h += `<button class="e" data-join="${v.id}"><span>${TR`${esc(v.n)} 합치기`}</span><small>${TR`${v.men}명`}</small></button>`; return h;
  }
  // 소련군: 공격 계획
  function planUI() {
    if (op.cmd(op.S.me) !== 'ech') return ''; const S = op.S; let h = `<h2>${TR('공격 계획')}</h2>`; if (!S.plans.length) return h + `<p class="dim">${TR('부대를 고르고 적이 있는 칸을 오른쪽 클릭하면 계획이 생깁니다.')} ${op.lead() > S.turn ? TR('공격은 빨라도 다음 턴에 시작합니다.') : TR('첫 공격은 미리 준비해 두어 이번 턴에 바로 시작합니다.')}</p>`;
    for (const p of S.plans) {
      const lock = op.locked(p), q = { ...p, ...(p.chg || {}) }, L = (a, t, tip) => `<small class="dim">${t}</small>` + a.map(id => op.unit(id)).filter(Boolean).map(u => `<button class="e" data-ech="${p.id}:${u.id}" title="${tip}"><span>${esc(u.n)}</span><small>${TR`조직력 ${Math.round(u.org)}`}</small></button>`).join(''), ready = clamp(p.h - p.made, 0, 3);
      h += `<div class="plan"><b>${q.to.map(([x, y]) => esc(place(x, y))).join(' → ')}</b><div class="ln2"><small class="dim">${lock ? TR('공격하는 중') : TR('공격 시작')}</small><span>${lock ? '' : `<button class="tg" data-h="${p.id}:-1" ${dis(p.h > op.lead())} aria-label="${TR('한 턴 일찍')}">−</button> `}${day(p.h)}${lock ? '' : ` <button class="tg" data-h="${p.id}:1" ${dis(p.h < D.turns - 1)} aria-label="${TR('한 턴 늦게')}">+</button>`}</span></div>${lock ? '' : `<small>${TR`준비 ${ready}턴: 첫 공격의 화력 +${ready * 6}%`}</small>`}`
        + L(q.u1, TR('제1제대'), TR('누르면 제2제대로 옮긴다')) + (q.u2.length ? L(q.u2, TR('제2제대'), TR('누르면 제1제대로 옮긴다')) : '') + `<div class="ln2"><small>${TR('제2제대 투입')}</small><button class="tg" data-gap="${p.id}">${q.gap < 0 ? TR('앞 제대가 지치면') : q.gap ? TR`${q.gap}턴 뒤 또는 지치면` : TR('함께 공격')}</button></div><div class="ln2"><small>${TR('턴마다 포격')}</small><button class="tg" data-art="${p.id}">${TR`${q.art}회`}</button></div><div class="acts"><button data-next="${p.id}" aria-pressed="${aim === p.id}">${TR('다음 목표')}</button><button data-end="${p.id}">${p.end ? TR('그만두는 중') : TR('그만두기')}</button></div>${p.chg ? `<small class="late">${TR('바꾼 내용은 다음 턴부터 듣습니다.')}</small>` : ''}</div>`;
    }
    return h;
  }
  // 상급의 요구
  function askUI() {
    const S = op.S, me = S.me, t = Math.round(op.favor(me)), k = op.favorGuns(me), v = Math.round((op.favorSupply(me) - 1) * 100), O = op.openAsks(); let h = `<h2>${TR`${D.boss[me]}의 요구`}</h2>`; if (!O.length) h += `<p class="dim">${TR('지금은 요구가 없습니다.')}</p>`;
    for (const a of O) {
      const q = op.askDef(a), left = a.due - S.turn + 1, met = op.askMet(a); h += `<div class="ask"><b>${q.n}${a.kind !== q.kind ? ` (${TR('이미 차지했으니 지켜라')})` : ''}</b><div class="ln2"><small>${TR`기한 ${day(a.due)}까지`}${a.wait ? ` (${TR('하루 미룸')})` : ''}</small><small class="${met ? 'ok' : left <= 1 ? 'late' : ''}">${met ? TR('지금은 이룬 상태') : left <= 1 ? TR('이번 턴이 마지막') : TR`${left}턴 남음`}</small></div>`;
      if (op.canTalk(a) && !met) h += `<div class="acts">${op.canWait(a) ? `<button data-wait="${a.id}">${TR`하루 미루기 (신임 ${sg(op.askCost('wait'))})`}</button>` : ''}<button data-no="${a.id}">${TR`거절 (신임 ${sg(op.askCost('no'))})`}</button></div>`;
      h += `<details><summary>${TR('실제로는')}</summary><small>${q.why}${q.inf ? ' ' + TR('명령문은 찾지 못해 전투 기록에서 짐작한 요구다.') : ''}</small></details></div>`;
    }
    h += `<div class="tr">${bar(TR('신임'), t, t, t <= 35)}<small class="dim">${TR`이번 배분: 포격 ${sg(k)}회, 보급 ${sg(v)}%`}</small></div>`; if (O.some(a => op.canTalk(a)) && op.worn()) h += `<p class="dim">${TR('부대가 지쳐 있어 상급이 사정을 받아들입니다.')}</p>`; setH($('#o-ask'), lock(h));
  }
  // 적의 땅에 맞닿은 아군이 길을 낼 준비가 되었으면 그 까닭. 적 부대의 것은 플레이어가 알 수 없으므로 묻지 않는다
  const LANED = { night: TR('이 칸에서 밤을 보냄'), plan: TR('공격 계획'), first: TR('작전 전부터') };
  const laned = u => { const S = op.S; if (!OP.OBS.on || u.s !== S.me || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => op.inn(u.x + a, u.y + b) && S.own[op.i(u.x + a, u.y + b)] !== u.s)) return ''; const k = op.laned(u); return k && `<br><span class="ok" title="${TR('이 칸에서 바로 공격하면 적의 철조망과 지뢰밭에 미리 낸 길을 쓴다. 칸을 떠나면 없어진다.')}">${TR('길 준비됨')}: ${LANED[k]}</span>`; };
  // 멈춘 동안에는 명령을 받지 않는다. 부대를 눌러 살펴볼 수는 있다
  const lock = h => op.S.hold ? h.replace(/<(button|select)(?! class="u")/g, '<$1 disabled') : h;
  function side1() {
    const S = op.S, me = S.me, n = (S.art[me].fire || []).length, k = op.shots(me), left = Math.max(0, k - n - planned());
    setH($('#o-top'), `<b>${D.title}</b><span>${D.names[me]}</span><span class="dim">${!snow() && op.mud > .9 ? TR('큰비, 깊은 진흙') : soil(op.mud)}${op.see && op.see() < .6 ? `, ${TR('짙은 안개').toLowerCase()}` : ''}</span><span>${TR`포격 ${Math.min(k, n + planned())}/${k}회`}</span><span>${TR`포탄 ${S.art[me].sh.toFixed(2)}정량`}</span>`);
    const L = cell ? op.at(cell[0], cell[1], me) : []; let h = `<h2>${TR('고른 부대')}</h2>`; if (!L.length) h += `<p class="dim">${TR('지도에서 아군 말을 누르세요. 붉은 점은 아직 명령이 없는 부대입니다.')}</p>`;
    for (const u of L) {
      const eq = Object.entries(u.eq).filter(([k, v]) => v && OP.EQ[k].n).map(([k, v]) => `${OP.EQ[k].n} ×${v}`).join(', '), br = Object.values(u.broke).reduce((a, b) => a + b, 0), T = [`${KIND[u.type]} ${SIZE[u.sz]}`, !op.mine(u) && TR('AI가 지휘'), u.res && TR('예비'), u.s === 1 && op.planOf(u) && TR('공격 계획에 있음'), u.est && (guess(u.s) ? TR('병력과 자리는 추정') : TR('추정 편성'))].filter(Boolean).join(' · ');
      h += `<button class="u" data-u="${u.id}" ${dis(op.mine(u))} aria-pressed="${sel.has(u.id)}"><span class="h"><span>${esc(u.n)}</span><span>${TR`${u.men}명`}</span></span><small>${T}${u.sup === 0 ? ` · <span class="late">${TR('보급이 끊김')}</span>` : ''}<br>${eq}${br ? `<br>${TR`고장 차량 ${br}대`}` : ''}${laned(u)}</small>${bar(TR('조직력'), u.org, Math.round(u.org), u.org <= OP.FIT)}${bar(TR('탄약'), u.ammo / 1.5 * 100, u.ammo.toFixed(2), u.ammo < .3)}</button>`;
    }
    if (note) h += `<p class="note" role="status">${note}</p>`; if (sel.size) h += `<div class="acts"><button id="a-halt">${TR('명령 취소')}</button><button id="a-none">${TR('고르기 해제')}</button></div>`;
    h += `<div class="acts"><button id="a-gun" aria-pressed="${gun}" ${dis(k)}>${TR`포격 지점 고르기 (${left}회 남음)`}</button></div>` + groupUI() + planUI(); setH($('#o-sel'), lock(h));
    let p = `<h2>${TR('보급 순서')}</h2>`; for (const q of new Set(S.units.filter(u => op.mine(u)).map(u => u.g))) { const U = S.units.filter(u => u.s === me && u.g === q); p += `<div class="ln2"><span>${esc(op.group(q))}<br><small class="dim">${TR`${U.reduce((a, u) => a + u.men, 0)}명, 탄약 ${(U.reduce((a, u) => a + u.ammo, 0) / U.length).toFixed(2)}`}</small></span><button class="tg" data-g="${esc(q)}">${[TR('나중'), TR('보통§보급 순서'), TR('먼저')][S.pri[q]]}</button></div>`; } setH($('#o-pri'), lock(p));
    setH($('#o-turn'), `<div class="when"><span>${day(S.turn)}</span><span class="ty">${Math.min(S.turn + 1, D.turns)}/${D.turns}</span></div><button class="stamp" id="o-go" ${dis(!S.over && !anim)}>${S.hold ? S.hold.cur ? TR('전투 명령서') : TR('교전 보고') : TR('턴 진행')}</button>`); $('#o-sup').setAttribute('aria-pressed', !!sup);
  }
  // 직접 싸운 전투에 덧붙이는 말: 그친 공격, 도운 옆 거점, 온 예비. 적의 옆 거점과 예비는 이름을 밝히지 않는다
  const extra = (f, at) => [f.stop && (at ? TR('아군이 공격을 그쳤다') : TR('적이 공격을 그쳤다')), !at && f.nb && f.nb.length && TR`옆 거점의 사격: ${f.nb.map(esc).join(', ')}`, !at && f.late && f.late.length && TR`도착한 예비: ${f.late.map(esc).join(', ')}`].filter(Boolean);
  const fightT = f => { const at = f.s === op.S.me; return [at, at === (f.res === 'win' || f.res === 'rout'), at ? RES[f.res] : DEF[f.res]]; };
  function report() {
    const S = op.S, me = S.me; let h = `<h2>${TR('보고')}</h2>`; if (S.hold) { setH($('#o-rep'), h + `<p>${TR('부대가 맞붙어 턴이 멈춰 있습니다. 전투를 모두 판정하면 이번 턴의 보고가 올라옵니다.')}</p>`); return; } if (!last) { setH($('#o-rep'), h + `<p>${D.brief[me === 1 ? 0 : 1]}</p>`); return; }
    h += `<p><b>${day(last.t)}</b></p><p>${TR`이번 턴 손실 ${last.loss[me]}명, 작전 전체 ${S.loss[me]}명`}</p>`; for (const a of last.arrive) if (a.s === me) h += `<div class="f good">${a.to ? TR`${esc(a.n)}: ${esc(a.to)}에 붙음` : TR`도착: ${esc(a.n)}`}</div>`;
    for (const a of last.asks || []) h += `<div class="f ${a.ev === 'done' ? 'good' : a.ev === 'fail' ? 'bad' : 'new'}"><b>${{ new: TR('새 요구'), done: TR('요구를 이뤘다'), fail: TR('요구를 이루지 못했다') }[a.ev]}</b><br>${op.askDef(a).n}${a.d ? ` <small>(${TR`신임 ${sg(a.d)}`})</small>` : ''}</div>`;
    for (const [x, y] of last.took || []) h += `<div class="f good">${TR`목표 점령: ${esc(place(x, y))}`}</div>`; if (!last.fights.length) h += `<p class="dim">${TR('큰 전투는 없었다.')}</p>`;
    last.fights.forEach((f, i) => { const [at, good, t] = fightT(f), car = at ? f.ka : f.kd; h += `<button class="f ${good ? 'good' : 'bad'}" data-f="${i}"><b>${esc(place(f.x, f.y))}: ${at ? TR('아군 공격') : TR('적의 공격')}</b>${f.hand ? ` <small>(${TR('직접 지휘')})</small>` : ''}<br>${t}<br><small>${(at ? f.a : f.d).map(esc).join(', ')}${!at && f.came && f.came.length ? `<br>${TR`예비가 달려옴: ${f.came.map(esc).join(', ')}`}` : ''}${extra(f, at).map(v => `<br>${v}`).join('')}<br>${TR`아군 손실 ${at ? f.la : f.ld}명`}${car ? `, ${TR`차량 ${car}대`}` : ''} · ${TR`적 손실 약 ${Math.round((at ? f.ld : f.la) / 10) * 10}명`}</small></button>`; }); setH($('#o-rep'), h);
  }
  const all = () => { side1(); askUI(); report(); draw(); };
  const odds = r => r > 1.9 ? TR('유리') : r > 1.3 ? TR('조금 유리') : r > .8 ? TR('팽팽함') : TR('불리');
  const foeT = q => { const u = op.unit(q.id); return q.lv === 1 ? TR('무언가 있다') : q.lv === 2 || !u ? TR`${KIND[q.type]} ${SIZE[q.sz]}쯤` : TR`${u.n}, ${u.men}명` + (q.weak ? ', ' + TR('흐트러짐') : ''); };
  function tip(e) {
    const T = $('#opt'); if (!hover || anim) { T.hidden = true; return; } const [x, y] = hover, S = op.S, me = S.me, s = op.site(x, y), F = op.known(me).filter(q => q.x === x && q.y === y), i = op.i(x, y), f = S.fort[me][i];
    const v = cellOf(x, y) || { post: [], blk: [] }, t = [[s && s.n + (s.est ? ` (${TR('위치 추정')})` : ''), [op.wood(x, y) ? TR('숲') : v.blk.length || op.town && op.town(x, y) ? TR('시가지') : s ? TR('마을') : TR('들판'), op.has(x, y, 1) && TR('길'), op.has(x, y, 2) && TR('철도')].filter(Boolean).join(', ')].filter(Boolean).join(' · ')]; for (const p of v.post) t.push(TR`거점 ${p.n}` + (p.est ? ` (${TR('위치 추정')})` : '') + (S.over && p.lost ? ` · ${TR`실제로 잃은 날 ${md(...p.lost.split('.').map(Number))}`}` : '')); if (v.blk.length) t.push(TR`시가 구역 ${v.blk.join('·')}`); if (op.river) { const V = [[0, -1, TR('북쪽')], [1, 0, TR('동쪽')], [0, 1, TR('남쪽')], [-1, 0, TR('서쪽')]].map(([a, e, n]) => [op.inn(x + a, y + e) ? op.river(x, y, x + a, y + e) : 0, n]), at = k => V.filter(q => q[0] === k).map(q => q[1]).join(', '); if (at(2)) t.push(TR`강 건너 ${at(2)}: 다리`); if (at(1)) t.push(TR`강 건너 ${at(1)}: 다리 없음, 보병만 건넌다`); } if (S.own[i] === me && f > .1) t.push(TR`진지 ${pct(f)}`);
    for (const q of F) t.push(TR`적: ${foeT(q)}` + (q.t < S.turn ? ` (${TR`${S.turn - q.t}턴 전`})` : ''));
    const A = [...sel].map(id => op.unit(id)).filter(u => u && Math.abs(u.x - x) + Math.abs(u.y - y) === 1); if (F.length && A.length) { const w = op.guess(A, x, y, (S.art[me].fire || []).filter(q => q === i).length); if (w) t.push(TR`공격 예상: ${odds(w.r)}`); }
    T.textContent = t.join('\n'); T.hidden = false; T.style.left = Math.min(innerWidth - T.offsetWidth - 8, e.clientX + 16) + 'px'; T.style.top = Math.min(innerHeight - T.offsetHeight - 8, e.clientY + 14) + 'px';
  }

  // ---- 입력 ----
  const where = e => { const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left - M) / c), y = Math.floor((e.clientY - r.top - M) / c); return op && op.inn(x, y) ? [x, y] : null; }, look = (x, y) => { const f = $('#op .field'); f.scrollTop = M + (y + .5) * c - f.clientHeight / 2; f.scrollLeft = M + (x + .5) * c - f.clientWidth / 2; };
  const plan = id => op.S.plans.find(p => p.id === +id), late = r => { note = r === 'late' ? TR('이미 명령이 내려갔습니다. 바꾼 내용은 다음 턴부터 듣습니다.') : ''; all(); };
  function pick(x, y, add) {
    note = ''; if (aim) { const p = plan(aim); aim = 0; if (p) return late(op.planEdit(p, { to: [...(p.chg && p.chg.to || p.to), [x, y]] })); }
    if (gun) { const S = op.S, a = S.art[S.me].fire = S.art[S.me].fire || [], id = op.i(x, y), k = a.indexOf(id); if (a.length < op.shots(S.me)) a.push(id); else if (k >= 0) S.art[S.me].fire = a.filter(q => q !== id); return all(); }
    const L = op.at(x, y, op.S.me).filter(u => op.mine(u)); if (!add) sel.clear(); L.forEach(u => sel.add(u.id)); cell = [x, y]; all();
  }
  function send(x, y, force) { const U = [...sel].map(id => op.unit(id)).filter(Boolean); if (!U.length) return; if (op.S.hold) { note = TR('맞붙은 전투를 먼저 판정해야 합니다.'); return all(); } const r = op.command(U, x, y, force); note = r === 'none' ? TR('갈 수 있는 길이 없습니다.') : r === 'locked' ? TR('이 부대는 이미 공격 명령을 받았습니다. 계획을 그만두면 다음 턴부터 움직일 수 있습니다.') : r === 'plan' ? TR('공격 계획을 세웠습니다.') + ' ' + (op.lead() > op.S.turn ? TR('빨라도 다음 턴에 시작합니다.') : TR('이번 턴에 시작합니다.')) : ''; all(); }
  function go() {
    if (!op || op.S.over || anim) return; if (op.S.hold) return resume(); const me = op.S.me, U = {}; for (const u of op.S.units) U[u.id] = { s: u.s, type: u.type, sz: u.sz, men: u.men }; const saw = new Set(op.known(me).map(e => e.id)), rep = op.advance({ hand: 1 }), now = new Set(op.known(me).map(e => e.id)), m = {}, mv = rep.hold ? op.S.hold.rep.moves : rep.moves;
    for (const id in mv) if (U[id].s === me || saw.has(id) && now.has(id)) m[id] = mv[id]; // 보지 못한 적의 움직임은 보여 주지 않는다
    own.clear(); saved(null); sel.clear(); gun = false; aim = 0; note = ''; settle(rep); const a = anim = { t0: performance.now(), m, u: U }; all(); setTimeout(() => { if (anim !== a) return; anim = null; if (!on) return; all(); resume(); }, 1000);
  }
  // 규칙이 돌려준 것을 받아 저장한다. 멈췄으면 S.hold 에 까닭이 남고, 턴이 끝났으면 보고가 온다
  function settle(rep) {
    if (!rep.hold) { const me = op.S.me; last = rep; last.fights = last.fights.filter(f => f.s === me || op.S.own[op.i(f.x, f.y)] === me || op.S.units.some(u => u.s === me && u.bat === last.t)); }
    if (sup) sup = op.reach(op.S.me); store.set(op.save()); $('#opt').hidden = true;
  }
  const step = rep => { if (rep.err) { note = esc(rep.err); return all(); } settle(rep); all(); resume(); };
  // 멈춘 자리의 창을 연다. 창을 닫고 지도를 보다가 다시 열 때와 저장한 작전을 이어할 때도 쓴다
  function resume() { if (op.S.over) return ending(); const p = op.pending(); if (!p) return; if (p.hold === 'pick') clash(p.fights, ids => step(op.fightPick(ids))); else orders(p.order); }
  // ---- 직접 싸우기: 작전 화면을 접고 전장(js/game.js)을 연다. 싸우던 전투는 시나리오의 저장과 다른 자리에 둔다
  const saved = v => { try { const F = fk(D.id); if (v === null) return localStorage.removeItem(F); const q = localStorage.getItem(F), no = op.S.hold && op.S.hold.cur && op.brief().no; return q && no && JSON.parse(q).cfg.order.no === no ? q : null; } catch (e) { return null; } };
  function hide() { on = false; anim = null; $('#op').hidden = true; if (loop0) { Game.loop = loop0; loop0 = null; } }
  function fight(o) { const q = saved(); store.set(op.save()); hide(); q ? Game.resume(q) : Game.begin(Sim.fromOrder(o), o.me, 'wego'); }
  // 전장에서 돌아온다. res 가 없으면 싸우다 저장했거나 아직 시작하지 않은 것이라 명령서로 간다
  function home(res) { Game.quit(); show(); if (res) back(res); else resume(); }
  // 끝난 전투를 들고 작전 지도로 간다. 전투 화면의 '작전 지도로' 단추가 부른다
  function done() { Game.reveal = 0; home(made()); }
  const made = () => { try { return Game.sim.result(...gone()); } catch (e) { console.error(e); return {}; } }; // 오류가 나도 보고서와 단추는 살아 있어야 한다
  const gone = () => Game.sim.cfg.out ? [Game.sim.cfg.order.me] : [];
  // 보고서의 제목. 가리지 못한 땅은 막던 쪽이 지킨 것이다
  function verdict() { const s = Game.sim, o = s.cfg.order, w = made().own ?? -1, good = (w < 0 ? 1 - o.att : w) === o.me, at = o.att === o.me; return { t: at ? good ? TR('목표를 차지했다') : TR('목표를 차지하지 못했다') : good ? TR('목표를 지켜 냈다') : TR('목표를 빼앗겼다'), p: TR('살아남은 병사와 남은 탄약은 작전 지도로 돌아갑니다.') }; }
  // 엔진이 돌려준 결과(OPERATIONS.md 의 result)를 반영하고 결과 창을 보인 뒤 다음 전투나 보고로 간다
  function back(res) {
    const B = op.S.hold, rep0 = B && B.rep, k = rep0 && rep0.fights.length; let rep; try { rep = op.fightDone(res); } catch (e) { rep = { err: e.stack || e }; }
    // 결과를 옮기지 못하면 전투 앞의 작전으로 되돌리고 명령서를 다시 연다. 싸우던 전투의 저장을 남기면 자동 판정 단추가 숨어 나갈 수 없다
    if (rep.err) { console.error(B && B.cur && B.cur.no, rep.err); saved(null); const v = store.get(); if (v) op = new OP.Op(D, { load: v }); note = TR('전투 결과를 작전에 옮기지 못했습니다. 다시 싸우거나 자동 판정으로 넘기세요.'); all(); resume(); return rep; }
    saved(null); const f = rep0.fights[k]; settle(rep); all(); outcome({ ...f, t: rep0.t }, resume); return rep;
  }

  // ---- 창 ----
  const dlg = (h, big) => { const e = $('#opd'); e.className = 'shade' + (h ? ' on' : ''); e.hidden = !h; e.innerHTML = h ? `<section class="p sh2${big ? ' big' : ''}" role="dialog" aria-modal="true">${h}</section>` : ''; };
  function help() {
    dlg(`<h1>${TR('작전 교범')}</h1><ul class="sc">${[
      ...(D.posts || D.blocks ? [[TR('거점과 시가 구역'), TR('세모는 독일군 거점의 자리, 작은 숫자는 소련군 계획도의 시가 구역 번호다. 말에 가려지면 칸에 마우스를 올려 읽는다.')]] : []),
      ...(OPMAP[D.map].riv ? [[TR('강과 다리'), TR('큰 강은 다리로만 차량이 건넌다. 보병은 언 강을 건널 수 있지만 느리고, 강을 건너 공격하면 불리하다.')]] : []),
      [TR('왼쪽 클릭'), TR('부대 고르기. Shift를 누르면 더 고른다. 같은 칸의 부대는 왼쪽 종이에서 하나씩 켜고 끈다.')],
      [TR('오른쪽 클릭'), TR('이동. 적이 보이는 칸이면 공격한다. Shift를 누르면 적이 보이지 않는 적의 땅도 공격한다. 실선은 이번 턴에 갈 수 있는 곳이다.')],
      [TR('말'), TR('흰 종이는 아군, 진영 색으로 칠한 것은 적이다. 붉은 점은 아직 명령이 없는 아군이다. I는 중대, II는 대대, III은 연대이고 아래 숫자는 병력이다.')],
      [TR('독일군'), TR('공격 명령이 바로 나간다. 소대와 화기를 옆 부대에 넘기고, 대대에서 중대를 떼어 낸다. 예비로 둔 부대는 두 칸 안의 아군이 공격받으면 스스로 달려간다.')],
      [TR('소련군'), TR('공격은 계획으로 한다. 계획을 세우거나 고치면 다음 턴부터 듣고, 미리 준비할수록 첫 공격이 강하다. 제1제대가 지치면 제2제대가 이어받는다. 이동은 바로 된다.')],
      [TR('상급의 요구'), TR('지도의 붉은 깃발이 요구한 곳이다. 이루면 신임이 오르고, 못 이루면 떨어진다. 신임은 군이 주는 포격과 보급만 바꾸고, 부대 수와 마지막 평가에는 상관없다. 무리한 요구는 미루거나 거절할 수 있고, 부대가 지쳤을 때는 신임을 덜 잃는다.')],
      [TR('턴 진행 (Space)'), TR('양쪽이 동시에 움직인다. 하루는 새벽, 낮, 저녁, 밤의 4턴이다.')],
      [TR('조직력'), TR`싸우면 떨어지고 쉬면 돌아온다. ${OP.FIT} 아래면 공격하지 못한다.`],
      [TR('보급'), TR('길을 따라 자동으로 온다. 왼쪽 종이에서 어느 연대가 먼저 받을지 정한다.')],
      ...(OP.OBS.on ? [[TR('길 준비'), TR('공격할 칸의 바로 앞 칸에서 밤을 보낸 부대는 적의 철조망과 지뢰밭에 미리 길을 내고 공격한다. 밤에 옮기거나 싸운 부대는 다음 밤에야 준비되고, 칸을 떠나면 준비가 없어진다.')]] : []),
      [TR('포격'), TR('고른 칸의 적을 누른다. 공격할 칸에 함께 쏘면 수비 화력이 준다.')],
      [TR('한 칸'), TR('대대 3개까지 들어간다.')]].map(q => `<li><b>${q[0]}</b>: ${q[1]}</li>`).join('')}</ul><div class="go"><button class="stamp" data-close>${TR('닫기')}</button></div>`);
  }
  function ending() {
    const S = op.S, o = S.over, R = D.rows || o.rows[0].k === 'cells' && { cells: [TR('소련군이 차지한 칸'), (v, r) => `${v}/${r.of}`], loss: [TR`${D.names[1]} 손실`, v => TR`${v}명`] } || { land: [D.sites.find(s => s.key).n, v => SIDE[v].name], loss: [TR('제16근위사단 손실'), v => TR`${v}명`, h => TR`${h}명 이상`], deep: [TR('제16근위사단이 닿은 곳'), v => v >= 16 ? TR('폴루니노 너머') : TR`폴루니노 북쪽 ${((16 - v) * .512).toFixed(1)}km`, () => TR('폴루니노 앞')] };
    dlg(`<div class="hd"><span>${TR('작전 결과 보고')}</span><span>${D.title}</span></div><h1>${{ better: TR('실제보다 나은 결과'), same: TR('실제와 비슷한 결과'), worse: TR('실제보다 못한 결과') }[o.lv]}</h1><div class="sc"><table><tr><th></th><th>${TR('이번 작전')}</th><th>${TR('실제')}</th></tr>${o.rows.map(r => `<tr><td>${R[r.k][0]}</td><td>${R[r.k][1](r.v, r)}</td><td>${r.h === null ? TR('자료 없음') : (R[r.k][2] || R[r.k][1])(r.h, r)}</td></tr>`).join('')}</table><p>${TR`전체 손실: 독일군 ${S.loss[0]}명, 소련군 ${S.loss[1]}명.`} ${D.histT || o.rows.some(r => r.h === null) ? D.histT || '' : TR('독일군이 이 기간에 실제로 잃은 수는 찾지 못했다.')}</p>${S.asks.length ? `<h2>${TR`${D.boss[S.me]}의 요구`}</h2><p class="dim">${TR('평가에는 넣지 않는다.')}</p><table>${S.asks.map(a => `<tr><td>${op.askDef(a).n}</td><td>${{ done: TR('이룸'), fail: TR('못 이룸'), no: TR('거절'), open: TR('진행 중') }[a.st]}</td></tr>`).join('')}</table>` : ''}</div><div class="go"><button class="slipb" data-close>${TR('지도 보기')}</button><button class="stamp" data-quit>${TR('메뉴로')}</button></div>`);
  }
  // ---- 교전 선택: 맞붙은 전투마다 직접 싸울지 맡길지 고른다
  // L: op.fights() 의 전투들, done(직접 싸울 전투의 번호들)
  function clash(L, done) {
    const me = op.S.me, line = (u, f) => `<div>${esc(u.n)} <small class="dim">${TR`${u.men}명`} · ${TR`조직력 ${Math.round(u.org)}`}</small>${f.lane && f.lane.includes(u.id) ? ` <small class="ok" style="white-space:nowrap">${TR('길 준비됨')}</small>` : ''}</div>`; L.forEach(f => { if (f.pick) own.add(f.id); });
    const show = () => {
      const top = $('#opd .sc') ? $('#opd .sc').scrollTop : 0, n = L.filter(f => own.has(f.id)).length;
      dlg(`<div class="hd"><span>${TR('교전 보고')}</span><span>${day(op.S.turn)}</span></div><h1>${TR`${L.length}곳에서 맞붙었습니다`}</h1><p>${TR('직접 싸울 전투를 고르세요. 나머지는 자동으로 판정합니다.')}</p><div class="sc">${L.map((f, i) => {
        const at = f.att === me, k = f.guns, o = own.has(f.id);
        return `<div class="cl"><canvas data-c="${i}"></canvas><div><h3>${esc(place(f.x, f.y))}</h3><p>${at ? TR('아군 공격') : TR('적의 공격')}${f.r === null ? '' : ` · ${TR`예상: ${odds(f.r)}`}`}${k ? ` · ${TR`포격 ${k}회`}` : ''}</p><div class="two2"><div><h4>${TR('아군')}</h4>${f.own.map(q => op.unit(q)).filter(Boolean).map(u => line(u, f)).join('')}${at && f.lane ? `<small class="dim">${f.lane.length ? TR('철조망과 지뢰밭이 있으면 미리 낸 길을 씁니다.') : TR('준비한 부대가 없어 새로 낸 길이 없습니다.')}</small>` : ''}</div><div><h4 class="e">${TR('알려진 적')}</h4>${f.foe.length ? f.foe.map(q => `<div>${esc(foeT(q))}</div>`).join('') : TR('아직 모름')}</div></div></div><span class="pick"><button data-own="${i}" class="${o ? 'on' : ''}" aria-pressed="${o}">${TR('직접 싸우기')}</button><button data-auto="${i}" class="${o ? '' : 'on'}" aria-pressed="${!o}">${TR('자동 판정')}</button></span></div>`;
      }).join('')}</div><div class="go"><button class="slipb" data-close>${TR('지도 보기')}</button><span class="dim">${n ? TR`직접 ${n}곳, 자동 ${L.length - n}곳` : TR('모두 자동 판정')}</span><button class="stamp" id="cl-go">${n ? TR('전장으로') : TR('판정')}</button></div>`, 1);
      $('#opd .sc').scrollTop = top; $('#opd').querySelectorAll('[data-c]').forEach(e => crop(e, L[e.dataset.c]));
      $('#opd').querySelectorAll('[data-own],[data-auto]').forEach(b => b.onclick = () => { const o = b.dataset.own !== undefined, f = L[o ? b.dataset.own : b.dataset.auto]; o ? own.add(f.id) : own.delete(f.id); show(); }); $('#cl-go').onclick = () => { dlg(''); done(L.filter(f => own.has(f.id)).map(f => f.id)); };
    }; show();
  }
  // 지도에서 그 자리 둘레를 오려 붙이고, 공격이 들어오는 쪽에 화살표를 긋는다
  function crop(e, f) {
    const w = e.clientWidth, h = e.clientHeight, k = c * 3.4 / w, W = w * k * dpr, H = h * k * dpr, x = clamp((M + (f.x + .5) * c) * dpr - W / 2, 0, cv.width - W), y = clamp((M + (f.y + .5) * c) * dpr - H / 2, 0, cv.height - H); e.width = w * 2; e.height = h * 2; const q = e.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(cv, x, y, W, H, 0, 0, e.width, e.height);
    const z = e.width / W * dpr, at = (X, Y) => [(M + (X + .5) * c) * z - x * z / dpr, (M + (Y + .5) * c) * z - y * z / dpr], r = c * z; q.lineCap = 'round';
    for (const [X, Y] of f.from || f.foe.map(u => [u.x, u.y])) { const a = at(X, Y), b = at(f.x, f.y), n = Math.atan2(b[1] - a[1], b[0] - a[0]), p = [a[0] + (b[0] - a[0]) * .36, a[1] + (b[1] - a[1]) * .36], t = [a[0] + (b[0] - a[0]) * .66, a[1] + (b[1] - a[1]) * .66]; for (const [col, lw] of [[PAP, 13], [RED, 7]]) { q.strokeStyle = col; q.lineWidth = lw; q.beginPath(); q.moveTo(...p); q.lineTo(...t); for (const v of [-2.5, 2.5]) { q.moveTo(...t); q.lineTo(t[0] + Math.cos(n + v) * r * .17, t[1] + Math.sin(n + v) * r * .17); } q.stroke(); } }
  }
  // ---- 전투 명령서: 직접 싸우기로 한 전투의 시작 화면. o.units 에는 적의 전부가 있으므로 적은 o.seen 에 있는 것만 보인다
  function orders(o) {
    const me = o.me, at = o.att === me, sv = saved(), W = WEATHER[o.weather], num = L => L.reduce((a, g) => a + g.u.length, 0), men = L => L.reduce((a, g) => a + g.u.reduce((b, e) => b + (e.men ? e.men.length : e.crew), 0), 0), us = o.units.filter(u => u.s === me), G = us.filter(u => !u.late && !u.near).flatMap(u => u.groups), rest = num(G.filter(g => g.w)), kn = op.known(me).filter(e => o.seen.some(q => q.id === e.id)), ar = o.arty.filter(a => a.s === me);
    dlg(`<div class="hd"><span>${TR('전투 명령서')}</span><span>${dm(o.date, o.date.p)}</span></div><h1>${esc(o.goal.n || place(...op.xy(op.S.hold.cur.id)))}</h1><p>${at ? TR('이곳을 차지하고 지켜라.') : TR('이곳을 지켜라.')} ${W.n}, ${soil(o.mud)} · ${TR`제한 시간 ${o.turns}분`}</p>${note ? `<p class="note" role="status">${note}</p>` : ''}
      <div class="ob"><div><canvas id="ob-map"></canvas><small class="dim">${TR`가로세로 ${(o.field.w / 1000).toFixed(1)}km. 붉은 원이 목표입니다.`}</small></div><div class="sc"><h2>${TR('아군')}</h2><table>${us.map(u => `<tr><td>${esc(u.n)}<br><small class="dim">${KIND[u.type]} · ${TR`조직력 ${u.org}`}${u.near ? ` · ${TR('옆 거점, 사격으로만 도움')}` : u.late ? ` · ${TR`${u.late}분에 도착`}` : ''}</small></td><td class="n">${TR`${men(u.groups)}명`}</td><td class="n">${TR`${num(u.groups)}개 반`}</td></tr>`).join('')}</table>${rest ? `<p class="note">${TR`처음에는 ${num(G) - rest}개 반이 싸우고, 나머지 ${rest}개 반은 예비로 남습니다.`}</p>` : ''}${Fire.brief(ar)}${Bar.text(o).length || Dig.brief(o) ? `<h2>${TR('방어 시설§명령서')}</h2>${[Dig.brief(o), ...Bar.text(o)].filter(Boolean).map(t => `<div>${t}</div>`).join('')}` : ''}<h2>${TR('알려진 적')}</h2>${kn.length ? kn.map(e => `<div>${esc(foeT(e))}</div>`).join('') : `<p class="dim">${TR('아직 모름')}</p>`}</div></div>
      <div class="go"><button class="slipb" data-close>${TR('지도 보기')}</button>${sv ? `<span class="dim">${TR('싸우던 전투가 저장되어 있습니다.')}</span>` : `<button class="slipb" id="ob-auto">${TR('자동 판정으로 넘기기')}</button>`}<button class="stamp" id="ob-go">${sv ? TR('이어서 싸우기') : TR('전투 개시')}</button></div>`, 1);
    field($('#ob-map'), o, kn); if (!sv) $('#ob-auto').onclick = () => { dlg(''); step(op.fightAuto()); };
    $('#ob-go').onclick = e => { const b = e.currentTarget; b.disabled = true; b.textContent = TR('전장을 만드는 중'); setTimeout(() => fight(o), 40); };
  }
  // 전장의 약도. 소련군이 늘 동쪽에 오게 돌린 지도라서 북쪽 화살표를 넣는다
  function field(e, o, kn) {
    const F = o.field, q = 330, k = q / F.w, n = F.z.n, m = F.z.m, P = Paper.MAPS.ge, b = e.getContext('2d'); e.style.width = e.style.height = q + 'px'; e.width = e.height = q * 2; b.scale(2, 2); b.fillStyle = snow() ? '#e6e5da' : '#ded8ba'; b.fillRect(0, 0, q, q);
    const line = (L, col, w, dash) => { b.strokeStyle = col; b.lineWidth = w; b.setLineDash(dash || []); for (const l of L) { b.beginPath(); l.forEach((p, i) => b[i ? 'lineTo' : 'moveTo'](p[0] * k, p[1] * k)); b.stroke(); } b.setLineDash([]); }; b.lineJoin = 'round';
    b.fillStyle = snow() ? '#b5c2aa' : '#b4c090'; for (const l of F.wood) { b.beginPath(); l.forEach((p, i) => b[i ? 'lineTo' : 'moveTo'](p[0] * k, p[1] * k)); b.fill(); }
    const lo = Math.min(...m), hi = Math.max(...m), dz = [1, 2, 3, 5, 8, 12, 20].find(v => (hi - lo) / v < 9) || 30, s = q / (n - 1); b.strokeStyle = P.co; b.lineWidth = .9; b.globalAlpha = .7; b.beginPath();
    for (let L = Math.ceil(lo / dz); L * dz < hi; L++) { const v = L * dz + .013; for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const Q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], h = Q.map(p => m[p[1] * n + p[0]]), t = []; for (let i = 0; i < 4; i++) { const A = h[i], B = h[(i + 1) % 4], u = (v - A) / (B - A); if (A < v !== B < v) t.push([(Q[i][0] + (Q[(i + 1) % 4][0] - Q[i][0]) * u) * s, (Q[i][1] + (Q[(i + 1) % 4][1] - Q[i][1]) * u) * s]); } for (let i = 0; i + 1 < t.length; i += 2) { b.moveTo(...t[i]); b.lineTo(...t[i + 1]); } } } b.stroke(); b.globalAlpha = 1;
    for (const v of F.water) line([v.p], '#6d9bab', Math.max(1.8, v.w * k)); const rd = F.road.map(v => [[v.p], v.k === 'paved' ? 1.6 : 0]); for (const [l, w] of rd) line(l, P.rd, 3.4 + w); for (const [l, w] of rd) line(l, P.rf, 1.7 + w); line(F.rail, P.bd, 1.6); line(F.rail, P.bd, 6, [1.6, 6]);
    b.fillStyle = P.bd; if (F.bld) for (const v of F.bld) { b.fillStyle = v.kind === 'brick' ? P.bd : P.bd + '99'; const w = Math.max(1.5, v.w * k), h = Math.max(1.5, v.h * k); b.fillRect(v.x * k - w / 2, v.y * k - h / 2, w, h); } else for (const v of F.vil) for (const [x, y, w, h] of [[-26, -12, 13, 8], [-4, -17, 9, 11], [12, -6, 9, 11], [-14, 5, 10, 9], [5, 9, 14, 8]]) b.fillRect(v.pos[0] * k + x, v.pos[1] * k + y, w, h);
    b.strokeStyle = RED; b.lineWidth = 2.4; b.beginPath(); b.arc(o.goal.pos[0] * k, o.goal.pos[1] * k, o.goal.r * k, 0, TAU); b.stroke();
    Bar.sketch(b, o, k);
    // 같은 칸에서 온 부대는 한 자리에 모은다. 적은 지금 있는 자리를 아는 것만 그린다
    const see = o.units.filter(u => { if (u.s === o.me) return true; const e = kn.find(q => q.id === u.id), v = op.unit(u.id); return e && e.x === v.x && e.y === v.y; }), C = new Map(); for (const u of see) { const i = u.pos + '|' + u.s; (C.get(i) || C.set(i, []).get(i)).push(u); }
    for (const L of C.values()) { const u = L[0], mine = u.s === o.me, x = clamp(u.pos[0] * k, 21, q - 21), y = clamp(u.pos[1] * k, 14, q - 14); b.fillStyle = mine ? PAP : SC[u.s]; b.strokeStyle = mine ? SC[u.s] : '#f6eed6'; b.lineWidth = 1.6; b.fillRect(x - 17, y - 11, 34, 22); if (u.late) b.setLineDash([4, 3]); b.strokeRect(x - 17, y - 11, 34, 22); b.setLineDash([]); if (u.late && mine) { b.fillStyle = SC[u.s]; b.font = PFT(11, 900); b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText(TR`${u.late}분`, x, y + (y > q - 30 ? -19 : 19)); } Paper.sym(b, { inf: 'sq', mot: 'ht', tank: 'tank', at: 'gun' }[u.type] || 'sq', u.s, x - (L.length > 1 ? 6 : 0), y, 7, mine ? SC[u.s] : '#f6eed6', 1.6); if (L.length > 1) { b.fillStyle = mine ? SC[u.s] : '#f6eed6'; b.font = PFT(11, 900); b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText('×' + L.length, x + 9, y); } }
    const a = -Math.PI / 2 + F.rot * Math.PI / 2, X = q - 24, Y = q - 24; b.strokeStyle = b.fillStyle = INK; b.lineWidth = 2; b.beginPath(); b.moveTo(X - Math.cos(a) * 12, Y - Math.sin(a) * 12); b.lineTo(X + Math.cos(a) * 9, Y + Math.sin(a) * 9); for (const v of [-2.5, 2.5]) { b.moveTo(X + Math.cos(a) * 9, Y + Math.sin(a) * 9); b.lineTo(X + Math.cos(a) * 9 + Math.cos(a + v) * 7, Y + Math.sin(a) * 9 + Math.sin(a + v) * 7); } b.stroke(); b.font = PFT(11, 900); b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText('N', X + Math.cos(a) * 17, Y + Math.sin(a) * 17);
  }
  // ---- 직접 싸운 전투의 결과. f: 보고의 전투 하나. us 는 아군 부대별 변화다: [{ n, men0, men, org0, org, ammo0, ammo, lost: { 화기: 수 } }]
  function outcome(f, done) {
    const [at, good, t] = fightT(f), n = (a, b, k = 0) => `<td class="n">${a.toFixed(k)} → ${b.toFixed(k)}</td>`, foe = Math.round((at ? f.ld : f.la) / 10) * 10, car = at ? f.kd : f.ka, us = f.us || [];
    dlg(`<div class="hd"><span>${TR('전투 결과 보고')}</span><span>${day(f.t === undefined ? op.S.turn : f.t)}</span></div><h1>${esc(place(f.x, f.y))}: ${t}</h1><p>${at ? TR('아군 공격') : TR('적의 공격')} · ${TR`아군 손실 ${at ? f.la : f.ld}명`} · ${TR`적 손실 약 ${foe}명`}${car ? ` · ${TR`적 차량 ${car}대`}` : ''}</p>${extra(f, at).length ? `<p>${extra(f, at).join('<br>')}</p>` : ''}<div class="sc">${us.length ? `<table><tr><th>${TR('부대')}</th><th>${TR('병력')}</th><th>${TR('조직력')}</th><th>${TR('탄약')}</th><th>${TR('잃은 화기와 차량')}</th></tr>${us.map(u => `<tr><td>${esc(u.n)}${u.near ? ` <small class="dim">${TR('옆 거점')}</small>` : u.late ? ` <small class="dim">${TR('예비')}</small>` : ''}</td>${n(u.men0, u.men)}${n(u.org0, u.org)}${n(u.ammo0, u.ammo, 2)}<td>${Object.entries(u.lost || {}).filter(q => q[1]).map(([k, v]) => `${OP.EQ[k].n} ${v}`).join(', ') || TR('없음')}</td></tr>`).join('')}</table>` : ''}<p class="dim">${good ? TR('살아남은 병사와 남은 탄약은 그대로 작전 지도로 돌아갑니다.') : TR('물러난 부대는 작전 지도에서 조직력을 되찾아야 다시 공격할 수 있습니다.')}</p></div><div class="go"><button class="stamp" id="oc-go">${TR('작전 지도로')}</button></div>`, 1); $('#oc-go').onclick = () => { dlg(''); if (done) done(); };
  }

  // ---- 메뉴의 작전 쪽 (js/ui.js 의 Menu 가 부른다) ----
  function page(id) {
    if (id) use(id); const sv = store.get(), G = [], L = Object.values(OPS), has = d => { try { return !!localStorage.getItem('steppe.op' + tail(d.id)); } catch (e) { return false; } }; UI.skin(side); { const P = L.map(d => ({ id: d.id, name: d.title })); Menu.wall(P[L.indexOf(D)], P, 0); } for (const u of D.units) if (u.s === side) { const q = G.find(v => v[0] === u.g && v[3] === (u.t || 0)); q ? (q[1]++, q[2] += u.men) : G.push([u.g, 1, u.men, u.t || 0]); }
    Menu.put('', `<h3>${TR('이어지는 작전')}</h3><ul data-k="op">${L.map((d, i) => `<li><button data-op="${d.id}" class="${d === D ? 'on' : ''}" aria-pressed="${d === D}"><i>${i + 1}</i>${d.title}<small>${d.start[0]}. ${d.start[1] + 1}${has(d) ? ` · ${TR('저장 있음')}` : ''}</small></button></li>`).join('')}</ul>`,
      `<section class="p order"><div class="hd"><span>${TR('작전 명령서')}</span></div><h2>${D.title}</h2><div class="meta"><span>${D.sub}</span><span>${TR`${D.turns}턴`}</span></div><p>${D.brief[side ? 0 : 1]}</p><div class="num"><b>${TR('지휘할 진영')}</b>${Menu.box('os', Menu.SD, side)}<b>${TR('맡은 부대')}</b><span>${D.own ? D.own[side] : D.id !== 'polunino' ? `${D.names[side]}${D.units.some(u => u.s === side && u.ai) ? `. ${TR('옆 사단은 AI가 움직인다.')}` : ''}` : side ? TR('제16근위소총사단과 제255전차여단. 양옆 사단은 AI가 움직인다.') : TR('무너진 전선의 중대들과, 하나씩 도착하는 제6사단의 대대들')}</span></div>${guess(side) ? `<p class="dim">${TR('부대의 병력과 자리는 자료로 확인하지 못해 추정한 것이다.')}</p>` : ''}
      <div class="sk opsk"><canvas id="opsk"></canvas><div data-k="of"><h3>${D.names[side]}</h3><ul>${G.map(q => `<li><span>${esc((D.gn || {})[q[0]] || q[0])}</span><b>${TR`${q[2]}명`}</b>${q[3] ? `<em>${TR`${q[3] + 1}턴 도착`}</em>` : ''}</li>`).join('')}</ul></div></div><p class="credit">© OpenStreetMap contributors (ODbL), AWS Terrain Tiles</p>
      <div class="go">${sv ? `<button class="slipb" id="op-load">${TR('저장한 작전 이어하기')}<small>${(s => { const d = new Date(Date.UTC(...D.start) + Math.floor(s.turn / 4) * 864e5); return `${SIDE[s.me].name}, ${dm({ m: d.getUTCMonth() + 1, d: d.getUTCDate() }, s.turn % 4)}`; })(JSON.parse(sv))}</small></button>` : ''}<button class="stamp" id="op-go">${TR('작전 개시')}</button></div></section>`);
    $('#fs').querySelectorAll('[data-op]').forEach(b => b.onclick = () => page(b.dataset.op)); $('#mp').querySelectorAll('[data-os]').forEach(b => b.onclick = () => { side = +b.dataset.os; page(); }); $('#op-go').onclick = () => open(side); if (sv) $('#op-load').onclick = () => open('load');
    const e = $('#opsk'), h = clamp(e.parentNode.clientHeight, 150, 520), w = Math.min(290, h * D.w / D.h) | 0, H = w * D.h / D.w | 0, q = w / D.w; e.style.width = w + 'px'; e.style.height = H + 'px'; e.width = w * 2; e.height = H * 2; const b = e.getContext('2d'); b.scale(2, 2); b.drawImage(ground(40), 0, 0, w, H); front(b, Array.from({ length: D.w * D.h }, (_, i) => D.line(i % D.w, Math.floor(i / D.w))), q); for (const a of D.axis) { const P = a.to.map(([x, y]) => [(x + .5) * q, (y + .5) * q]); const U = D.deep ? D.units.filter(u => u.g.startsWith(a.g)) : [], av = v => U.reduce((n, u) => n + u[v] + .5, 0) / U.length * q; P.unshift(a.from ? [(a.from[0] + .5) * q, (a.from[1] + .5) * q] : U.length ? [av('x'), av('y')] : [P[0][0], P[0][1] - q * 2]); Paper.pencil(b, P, SC[1], 2.4); const [x, y] = P[P.length - 1], [i, j] = P[P.length - 2], r = Math.atan2(y - j, x - i); for (const v of [-2.6, 2.6]) Paper.pencil(b, [[x, y], [x + Math.cos(r + v) * 9, y + Math.sin(r + v) * 9]], SC[1], 2.4); }
    b.font = PFT(12, 900); b.textAlign = 'center'; b.lineJoin = 'round'; const T = []; for (const s of D.sites.slice().sort((a, b) => (b.key || 0) - (a.key || 0) || (a.est || 0) - (b.est || 0))) { const l = b.measureText(s.n).width / 2 + 3, x = clamp((s.x + .5) * q, l, w - l), y = (s.y + .5) * q - 7; if (T.some(t => Math.abs(t[0] - x) < t[2] + l && Math.abs(t[1] - y) < 26)) continue; T.push([x, y, l]); b.lineWidth = 3.5; b.strokeStyle = PAP; b.strokeText(s.n, x, y); b.fillStyle = s.key ? RED : INK; b.fillText(s.n, x, y); }
  }
  function build() {
    const r = $('#op'); r.innerHTML = `<header class="p bar"><div id="o-top" style="display:contents"></div><nav><button id="o-sup" aria-pressed="false">${TR('보급로')}</button><button id="o-help" title="F1">${TR('도움말')}</button><button data-quit>${TR('메뉴로')}</button></nav></header><div class="col"><section class="p sc grow" id="o-sel"></section><section class="p sc pri" id="o-pri"></section></div><div class="field"><canvas></canvas></div><div class="col"><div class="p sc grow"><section id="o-ask"></section><section id="o-rep" aria-live="polite" style="margin-top:13px"></section></div><section class="p go2" id="o-turn"></section></div><div id="opt" class="p" hidden></div><div id="opd" class="shade" hidden></div>`;
    cv = r.querySelector('.field canvas'); g = cv.getContext('2d');
    cv.addEventListener('click', e => { const p = where(e); if (p && !anim) pick(p[0], p[1], e.shiftKey); });
    cv.addEventListener('contextmenu', e => { e.preventDefault(); const p = where(e); if (p && !anim && !op.S.over) { if (gun || aim) { gun = false; aim = 0; all(); } else if (sel.size) send(p[0], p[1], e.shiftKey); } });
    cv.addEventListener('mousemove', e => { const p = where(e), k = p + ''; if (k !== hover + '') { hover = p; draw(); } if (op) tip(e); }); cv.addEventListener('mouseleave', () => { hover = null; $('#opt').hidden = true; draw(); }); r.addEventListener('click', click);
  }
  function click(e) {
    const b = e.target.closest('button'); if (!b || !op) return; const d = b.dataset; if (d.close !== undefined) return dlg(''); if (d.quit !== undefined) return quit(); if (b.id === 'o-help') return help(); if (anim) return;
    if (d.u) { sel.has(d.u) ? sel.delete(d.u) : sel.add(d.u); all(); } else if (d.g) { op.S.pri[d.g] = (op.S.pri[d.g] + 1) % 3; all(); } else if (d.f) { const f = last.fights[d.f]; look(f.x, f.y); hover = [f.x, f.y]; draw(); }
    else if (d.wait || d.no) { const a = op.S.asks.find(q => q.id === (d.wait || d.no)); d.wait ? op.askWait(a) : op.askNo(a); store.set(op.save()); all(); }
    else if (d.act) {
      const u = op.unit([...sel][0]); if (!u) return; if (d.act === 'res') { op.halt(u); u.res = u.res ? 0 : 1; } else if (d.act === 'split') { const v = op.split(u); if (v) { sel.clear(); sel.add(v.id); cell = [v.x, v.y]; } }
      else { const v = op.unit($('#g-to').value), k = $('#g-what').value; note = op.give(u, v, k) ? TR`${esc(v.n)}에 넘겼습니다: ${OP.PIECE[k][0]}` : TR('받을 부대나 그 칸이 꽉 찼습니다.'); } all();
    } else if (d.join) { op.merge(op.unit([...sel][0]), op.unit(d.join)); all(); }
    else if (d.ech) { const [p, id] = d.ech.split(':'), r = op.planEch(plan(p), id); if (r) late(r); else { note = TR('제1제대에는 부대가 하나 있어야 합니다.'); all(); } }
    else if (d.h) { const [p, k] = d.h.split(':'), q = plan(p); late(op.planEdit(q, { h: q.h + +k })); }
    else if (d.gap) { const p = plan(d.gap), v = p.chg && p.chg.gap !== undefined ? p.chg.gap : p.gap; late(op.planEdit(p, { gap: v >= 3 ? -1 : v + 1 })); }
    else if (d.art) { const p = plan(d.art), v = p.chg && p.chg.art !== undefined ? p.chg.art : p.art; late(op.planEdit(p, { art: (v + 1) % 5 })); }
    else if (d.next) { aim = aim === +d.next ? 0 : +d.next; note = aim ? TR('지도에서 다음 목표를 누르세요.') : ''; all(); } else if (d.end) late(op.planEnd(plan(d.end)));
    else if (b.id === 'a-halt') { note = ''; sel.forEach(id => { const u = op.unit(id), p = u && op.planOf(u); if (!u) return; if (p && op.locked(p)) { note = TR('이미 공격 명령을 받은 부대는 계획에서 그만두기를 누르세요.'); return; } if (p) op.leave(u); op.halt(u); }); all(); } else if (b.id === 'a-none') { sel.clear(); cell = null; all(); } else if (b.id === 'a-gun') { gun = !gun; all(); }
    else if (b.id === 'o-go') go(); else if (b.id === 'o-sup') { sup = sup ? null : op.reach(op.S.me); all(); }
  }
  // 작전 화면이 열려 있는 동안 글쇠는 여기서만 듣는다. 뒤의 3D 화면은 가려져 있으므로 그리지 않는다
  addEventListener('keydown', e => { if (!on) return; e.stopPropagation(); if (e.key === 'F1') { e.preventDefault(); return $('#opd').hidden ? help() : 0; } if (!$('#opd').hidden) { if (e.key === 'Escape' && $('#opd [data-close]')) dlg(''); return; } if (e.key === ' ') { if (e.target.tagName === 'SELECT') return; e.preventDefault(); if (e.target.blur) e.target.blur(); if (!e.repeat) go(); } else if (e.key === 'Escape') { gun = false; aim = 0; note = ''; sel.clear(); all(); } }, true);
  addEventListener('resize', () => { if (on) size(); });
  function open(v) {
        if (v === 'load') { op = new OP.Op(D, { load: store.get() }); const S = op.S; if (!S.asks) { S.asks = []; S.trust = 50; } } else op = new OP.Op(D, { me: +v, seed: Date.now() % 1e9 | 1 });
    last = null; own.clear(); show(); resume();
  }
  function show() {
    use(op.d.id); side = op.S.me; if (!cv) build(); on = true; sel.clear(); cell = hover = sup = anim = null; aim = 0; note = ''; gun = false; UI.skin(side); $('#menu').hidden = true; $('#op').hidden = false; dlg(''); if (!loop0) { loop0 = Game.loop; Game.loop = t => { Game.last = t; requestAnimationFrame(q => Game.loop(q)); }; }
    all(); size(); const B = op.S.hold, u = op.S.units.find(q => op.mine(q)); if (B && B.cur) look(...op.xy(B.cur.id)); else if (u) look(u.x, u.y);
  }
  function quit() { if (op && (op.S.turn || !store.get())) store.set(op.save()); /* 방금 연 새 작전이 예전 저장을 지우지 않게 한다 */ hide(); $('#menu').hidden = false; Menu.show('op'); }
  return { get side() { return side; }, get on() { return on; }, get op() { return op; }, fk, cell: (d, x, y) => spot(cells(d).get(y * d.w + x)), page, open, quit, back, home, done, gone, verdict };
})();
if (new URLSearchParams(location.search).has('op') && Menu.tab) Menu.show('op'); // 예전 주소 op.html
