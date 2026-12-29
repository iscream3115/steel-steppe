'use strict';
// 수비 AI: 진지를 지키고, 적이 오는 쪽을 보고, 예비는 뚫린 곳에만 간다. 작전 전투와 수비 쪽이 있는 시나리오에서 쓴다. 목표가 여럿이면 묶음마다 맡은 목표(g.at)가 있다. 조우전은 쓰지 않는다
// 앞에서 뒤로: 경계 분대 → 주 진지(목표를 둘러싼 활 모양) → 예비 → 본부와 박격포. 기관총은 양 끝에서 이웃 소대의 앞을 비스듬히 쏜다
// 적이 오는 쪽은 작전 지도에서 맞붙은 칸이다(sim.side). 싸움이 시작된 뒤에는 자기 편이 발견한 적(sim.known)만 쓴다
const DEF = { small: 200, // 이보다 적은 수비대는 펴지 않고 목표에 거점으로 묶는다
  line: [130, 58], gap: [110, 62], // 주 진지까지의 거리와 소대 하나의 폭(m): [보통, 거점]
  row: 4, deep: .5, // 한 쪽을 막는 앞줄의 소대는 이만큼까지. 남는 소대는 이 비율의 거리에 둘째 줄로 선다
  out: 105, res: .25, // 경계 분대가 주 진지에서 더 나가는 거리, 예비 소대의 비율
  tank: 700, // 전차가 이 안에 있고 보병이 멀면 숨어서 기다린다
  back: 160, // 경계 분대는 적이 이만큼 다가오면 주 진지로 돌아온다
  near: [260, 110], // 이 안에 아는 적이 없는 소대는 앞이 조용하다: [작전과 큰 전장, 좁은 시나리오]
  keep: 55, // 길을 막고 선 전차에 적 보병이 이만큼 다가오면 뚫린 것으로 친다
  screen: 12, // 앞줄이 그 전차보다 앞에 서는 거리
  side: 230, // 옆 거점의 부대가 자기 칸 가운데에서 떨어져 서는 거리
  late: [900, 180, 6, 60], // 뒤 물결: 전차가 내다본다고 보는 거리(m), 본 지 이만큼 지난 전차까지(초), 내다보이는 칸을 피하는 무게, 이만큼은 뛰어 건넌다(m)
  hold: [140, 200], // 숨어서 기다리다가 쏘기 시작하는 거리: [소총분대, 기관총]
  trp: [230, 330], reg: 45, bar: [50, 35] }; // 미리 잡은 사격 구역: 목표에서의 거리, 이 안의 요청은 시사 없이 바로 쏜다, 저지 포격이 자기 편에서 떨어지는 거리(구경에 따라 더한다)와 퍼지는 반지름(m)
Object.assign(Commander.prototype, {
  // 적이 들어오는 쪽들 [{ a 방향, w 그쪽에서 오는 작전 부대의 비율 }]
  fronts() {
    const sim = this.sim, M = new Map(); let n = 0; for (const g of sim.groups) if (g.s !== this.s && !g.fix) { const [a, e] = sim.side(g), k = a * 2 + e; if (!M.has(k)) M.set(k, new Set()); if (!M.get(k).has(g.op)) { M.get(k).add(g.op); n++; } }
    return [...M].map(([k, S]) => ({ a: [Math.PI, 0, -Math.PI / 2, Math.PI / 2][k], w: S.size / n })).sort((p, q) => q.w - p.w || p.a - q.a);
  },
  // 옆 거점의 부대: 자기 칸 안의 가려지고 싸움터가 보이는 자리. 그 뒤로는 명령을 받지 않고 쏘기만 한다
  sideUp() {
    const sim = this.sim, m = sim.map, o = sim.objs[0];
    for (const g of sim.groups) if (g.fix && g.s === this.s) { const [cx, cy] = g.pos, P = [0, .25, .5].map(t => [lerp(o.x, cx, t), lerp(o.y, cy, t)]), h = Math.atan2(o.y - cy, o.x - cx); for (const i of g.u) {
      const u = sim.units[i], d = sim.D(u), p = this.bestPos(cx, cy, DEF.side, (x, y) => { const t = m.type(x, y); return u.cls === 'gun' && (t === T_.BLDG || t === T_.FOREST) ? -50 : m.cover(x, y) * 1.3 + m.conceal(x, y) * .9 + (d.mort ? 0 : this.view(x, y, 1.5, P) * 1.6); }, sim.mvKind(u), 14) || this.bestPos(cx, cy, DEF.side, () => 0, sim.mvKind(u), 9) || [cx, cy];
      sim.place(u, p[0], p[1], d.mort ? h : Math.atan2(o.y - p[1], o.x - p[0])); u.put = 1; u.post = [+p[0].toFixed(1), +p[1].toFixed(1)]; } }
  },
  guardUp(groups) {
    const sim = this.sim, O = sim.objs, m = sim.map; if (sim.trp) sim.trp[this.s] = []; if (sim.cfg.order) return this.layOut(groups, O[0], 0);
    const seq = sim.cfg.big ? [0, 3, 1, 0, 2, 3, 0, 1, 2] : [0, 1, 0, 2, 0, 1]; groups.forEach((g, i) => { g.at = seq[i % seq.length] % O.length; });
    if (sim.cfg.road) for (const g of groups) if (g.key === sim.cfg.road) for (const i of g.u) { const X = m.W * .52, q = m.roads[0].pts.reduce((a, c) => Math.abs(c[0] - X) < Math.abs(a[0] - X) ? c : a), u = sim.units[i]; sim.place(u, q[0], q[1], this.s === GE ? 0 : Math.PI); u.put = u.keep = 1; g.df = 3; } // 길을 막고 선 전차
    O.forEach((o, j) => { const L = groups.filter(g => g.at === j && g.key !== sim.cfg.road); if (L.length) this.layOut(L, o, j); });
  },
  // 목표 하나의 둘레에 진지를 편다
  layOut(groups, o, at) {
    const sim = this.sim, m = sim.map, F = this.fronts(), [z0, z1] = Commander.zone(sim, this.s), D = u => sim.D(u), U = g => g.u.map(i => sim.units[i]);
    const men = sim.units.reduce((a, u) => a + (u.s === this.s && !sim.fixed(u) && !sim.groups[u.g].rsv ? u.men.length : 0), 0), rifle = groups.filter(g => U(g).some(u => PLACE(D(u)) === 'sq')), full = rifle.filter(g => sim.cfg.order || U(g).reduce((a, u) => a + u.men.length, 0) > 20), sm = (sim.cfg.order ? men < DEF.small : full.length < 3) ? 1 : 0, kin = (a, r) => [clamp(o.x + Math.cos(a) * r, z0 + 6, z1 - 6), clamp(o.y + Math.sin(a) * r, 8, m.H - 8)];
    const nr = sm || rifle.length < 3 ? 0 : Math.max(1, Math.round(rifle.length * DEF.res)), res = nr ? full.slice(-nr) : [], line = rifle.filter(g => !res.includes(g));
    for (const f of F) f.L = []; for (const g of line) F.reduce((b, f) => f.w * (line.length + 1) - f.L.length > b.w * (line.length + 1) - b.L.length + 1e-9 ? f : b).L.push(g);
    if (sim.cfg.order && !sm) for (const g of groups) g.hf = 1; // 숨어서 기다리는 수비대
    const span = Math.min(2.4, TAU / F.length * .9); // 한 쪽이 맡는 활의 각도
    const KV = !at && !sim.cfg.order && sim.units.find(u => u.s === this.s && u.keep); // 길을 막고 선 전차가 있으면 앞줄은 그 앞에 서서 공병을 막는다
    for (const f of F) { f.n = Math.min(DEF.row, Math.ceil(f.L.length * .7), Math.max(1, Math.floor(span * 185 / DEF.gap[sm]))); f.r = Math.max(DEF.line[sm], f.n * DEF.gap[sm] / span); if (KV && f === F[0]) { f.a = Math.atan2(KV.y - o.y, KV.x - o.x); f.r = Math.max(f.r, dist2d(KV.x, KV.y, o.x, o.y) + DEF.screen); } f.h = Math.min(span, Math.max(1, f.n) * DEF.gap[sm] / f.r) / 2; f.pts = []; for (const q of [70, 130, 200, 280]) for (const t of [-.8, -.3, .3, .8]) f.pts.push(kin2(o, f.a + t * f.h, f.r + q, m)); f.way = this.route(f, o); }
    const sx = F.reduce((a, f) => a + Math.cos(f.a) * f.w, 0), sy = F.reduce((a, f) => a + Math.sin(f.a) * f.w, 0), gapTo = a => Math.min(...F.map(f => Math.abs(angDiff(a, f.a)))); let rear = Math.atan2(-sy, -sx); // 뒤쪽. 양쪽에서 오면 어느 쪽에서도 먼 옆이다
    if (Math.hypot(sx, sy) < .3) for (let i = 0; i < 8; i++) if (gapTo(i * Math.PI / 4) > gapTo(rear) + .01) rear = i * Math.PI / 4;
    const T = (x, y) => m.type(x, y), road = (x, y) => T(x, y) === T_.ROAD || T(x, y) === T_.PAVED ? 1.5 : 0, inZ = x => x >= z0 + 3 && x <= z1 - 3;
    // c 바라는 자리, R 찾는 반지름, P 내다봐야 할 곳, k [시야, 엄폐, 은폐]의 무게, h 바라보는 방향
    const put = (u, c, R, P, k, h) => {
      const d = D(u), kd = sim.mvKind(u), v = u.cls === 'veh', gun = u.cls === 'gun', far = (x, y) => dist2d(x, y, c[0], c[1]) * .012;
      const ok = q => q && inZ(q[0]) ? q : null, p = ok(this.bestPos(c[0], c[1], R, (x, y) => { if (!inZ(x)) return -99; const t = T(x, y); if (gun && (t === T_.BLDG || t === T_.FOREST)) return -50; return (P ? this.view(x, y, v ? 2 : 1.3, P) * k[0] : 0) + m.cover(x, y) * k[1] + m.conceal(x, y) * k[2] - road(x, y) - far(x, y); }, kd, v ? 15 : 17)) || ok(this.bestPos(c[0], c[1], R * 2 + 40, x => inZ(x) ? 0 : -99, kd, 9)) || c;
      sim.place(u, p[0], p[1], h); u.put = 1; u.post = [+p[0].toFixed(1), +p[1].toFixed(1)];
    };
    for (const f of F) f.L.forEach((g, i) => { // 주 진지. 소대마다 분대를 나란히 세우고 본부와 소형 박격포는 그 뒤에 둔다
      const two = i >= f.n, r = two ? f.r * DEF.deep : f.r, k = two ? f.L.length - f.n : f.n, th = two ? ((i - f.n + .5) / k - .5) * 1.7 * f.h : (i - (k - 1) / 2) * DEF.gap[sm] / f.r, S = U(g).filter(u => PLACE(D(u)) === 'sq'), out = !sm && !two && f.L.length > 1 && i % 2 === 0 && this.s === GE && S.length > 2 ? S[S.length - 1] : null, w = (two ? .7 : 1) * DEF.gap[sm] / r / Math.max(1, S.length); g.df = 1;
      S.forEach((u, j) => { const a = f.a + th + (j - (S.length - 1) / 2) * w; put(u, kin(a, r), sm ? 26 : 32, f.pts, two ? [1, 1.8, .9] : [1.6, 1.3, .9], a); if (u === out) { u.post2 = u.post; put(u, kin(a, f.r + DEF.out), 45, f.pts, [1.4, 1.3, 1.6], a); } });
      for (const u of U(g)) if (!S.includes(u)) put(u, kin(f.a + th, r - (sm ? 22 : 34)), 30, null, [0, 1.4, .9], f.a + th);
    });
    const B = this.belts(); let n = 0; const turn = {}, next = k => { const L = F.map(f => [f, (turn[k + f.a] || 0)]).sort((p, q) => (p[1] + .5) / p[0].w - (q[1] + .5) / q[0].w), f = L[0][0]; turn[k + f.a] = L[0][1] + 1; return [f, L[0][1] % 2 ? 1 : -1, L[0][1]]; };
    for (const g of groups) {
      if (line.includes(g)) continue; if (res.includes(g)) g.df = 2; else g.df = 3; const c = res.includes(g) ? kin(rear + (n++ % 2 ? .9 : -.9) * (nr > 1 ? 1 : 0), 35) : null;
      for (const u of U(g)) {
        const d = D(u), k = PLACE(d);
        if (c) put(u, c, 48, null, [0, 1.5, 1], F[0].a);
        else if (k === 'mg') { const [f, q, i] = next('mg'), a = f.a + q * f.h * (i > 1 ? .35 : .85), x = (sim.obs ? [35, 70, 130, 200] : [70, 130, 200, 280]).flatMap(r => [.1, .5, .9].map(t => kin2(o, f.a - q * f.h * t, f.r + r, m))), t = kin2(o, f.a - q * f.h * .5, f.r + 150, m), b = kin(a, f.r - 14); for (const p of B) if (Math.abs(angDiff(f.a, Math.atan2(p[1] - o.y, p[0] - o.x))) < Math.max(f.h, .5) + .2) for (let j = 0; j < p[2]; j++) x.push([p[0], p[1]]); // 철조망의 길과 빈틈을 내다보는 자리
          put(u, b, 45, x, [3, 1.3, .9], Math.atan2(t[1] - b[1], t[0] - b[0])); } // 반대쪽 절반의 앞을 비스듬히
        else if (k === 'gun') { const [f, q] = next('gun'), P = f.way.length ? f.way : f.pts, b = kin(f.a + q * f.h * .7, f.r - 25), t = P[P.length >> 1]; put(u, b, 95, P, [3, 1, 1.5], Math.atan2(t[1] - b[1], t[0] - b[0])); }
        else if (k === 'fo') { const [f] = next('fo'); put(u, kin(f.a, f.r - 20), 80, f.pts, [3.2, 1, 1.2], f.a); }
        else if (k === 'veh') put(u, kin(rear, 60), 70, F[0].pts, [.8, .2, 1], F[0].a);
        else put(u, kin(rear, k === 'mort' ? sm ? 60 : 105 : 25), k === 'mort' ? 55 : 40, null, [0, 1.3, 1], F[0].a);
      }
    }
    this.register(F, o, at, B);
  },
  // 앞에 놓일 자기 편 띠의 길과 빈틈 [[x, y, 무게, 띠]]. 띠의 자리는 전투를 시작할 때 정해지므로 앞줄의 소대를 놓은 뒤 어림한다
  belts() {
    const sim = this.sim, ring = {}, L = []; if (!sim.obs) return L; sim.obs.forEach((o, i) => { if (o.s !== this.s || o.k !== 'wire' && o.k !== 'ap' || !o.p && (!o.front || o.pos && dist2d(...o.pos, sim.map.W / 2, sim.map.H / 2) > 60)) return; const p = o.p || sim.obsLine(o, ring, 1), S = []; let len = 0; for (let j = 0; j + 1 < p.length; j++) { const dx = p[j + 1][0] - p[j][0], dy = p[j + 1][1] - p[j][1], l = Math.hypot(dx, dy); if (l < .01) continue; S.push([...p[j], dx / l, dy / l, l, len]); len += l; } if (!S.length) return; const g = { o, i, S, len }; for (const [q, w] of sim.obsHoles(g, this.s)) L.push([...sim.obsAt(g, q, 0), w, g]); }); return L;
  },
  // 저지 포격 구역: 적이 가장 많이 오는 쪽의 장애물 바로 앞. 자기 편에서 가장 가까운 거리를 지키는 데까지 당겨 놓는다. sim.trp에 [x, y, 1]로 적는다
  bar(f, o, B) {
    const sim = this.sim, m = sim.map, L = B.filter(p => Math.abs(angDiff(f.a, Math.atan2(p[1] - o.y, p[0] - o.x))) < 1); if (!L.length) return; const c = L.reduce((a, p) => p[2] > a[2] || p[2] === a[2] && Math.abs(angDiff(f.a, Math.atan2(p[1] - o.y, p[0] - o.x))) < Math.abs(angDiff(f.a, Math.atan2(a[1] - o.y, a[0] - o.x))) ? p : a), a = Math.atan2(c[1] - o.y, c[0] - o.x);
    const near = Math.min(...sim.batt.filter(b => b.s === this.s).map(b => this.safe(b, 1))), U = sim.units.filter(u => u.s === this.s && u.put && !u.post2); for (let r = dist2d(c[0], c[1], o.x, o.y) + c[3].o.w / 2 + 12, i = 0; i < 20; i++, r += 6) { const p = kin2(o, a, r, m); if (U.some(u => dist2d(u.x, u.y, p[0], p[1]) < near + 4)) continue; const T = sim.trp[this.s]; if (r < 330) T.unshift([...p.map(v => Math.round(v)), 1]); return; }
  },
  // 자기 편에서 이만큼 떨어진 곳에만 떨어뜨린다. bar: 미리 재어 둔 저지 포격은 참호의 병사 앞에 더 가까이, 더 좁게 쏜다
  safe(b, bar) { const A = ARTY[b.k]; return (bar ? DEF.bar[0] : 80) + A.cal * .3 + (A.wide ? 40 : 0); },
  // 전차가 올 길: 적 쪽 가장자리에서 목표까지의 길 가운데 목표에서 120~520m인 곳
  route(f, o) { const m = this.sim.map, c = Math.cos(f.a), s = Math.sin(f.a), q = (c ? m.W : m.H) / 2 - 60, p = m.path(clamp(o.x + c * q, 30, m.W - 30), clamp(o.y + s * q, 30, m.H - 30), o.x, o.y, 'trk'), P = []; if (!p) return P; let l = 0, x = p[0][0], y = p[0][1]; for (const w of p) { const L = dist2d(x, y, w[0], w[1]); for (let t = 0; t < L; t += 8) { if ((l += 8) < 35) continue; l = 0; const X = lerp(x, w[0], t / L), Y = lerp(y, w[1], t / L), r = dist2d(X, Y, o.x, o.y); if (r > 120 && r < 520) P.push([X, Y]); } [x, y] = w; } return P; },
  // 미리 잡는 사격 구역: 접근로의 가운데 둘과 양옆 하나씩. sim.trp[편] = [[x, y], …]. 화면이 읽어도 된다
  register(F, o, at, B = []) {
    const sim = this.sim, m = sim.map; if (!sim.trp) sim.trp = [[], []]; const L = sim.trp[this.s]; if (!sim.batt.some(b => b.s === this.s)) return;
    for (const f of F) { const mid = r => f.way.reduce((b, p) => Math.abs(dist2d(p[0], p[1], o.x, o.y) - r) < Math.abs(dist2d(b[0], b[1], o.x, o.y) - r) ? p : b, kin2(o, f.a, r + 1e-6, m)); for (const p of [mid(Math.max(DEF.trp[0], f.r + 130)), mid(Math.max(DEF.trp[1], f.r + 230)), ...at ? [] : [kin2(o, f.a - .55, f.r + 150, m), kin2(o, f.a + .55, f.r + 150, m)]]) if (!L.some(q => dist2d(q[0], q[1], p[0], p[1]) < 60)) L.push(p.map(v => Math.round(v))); }
    if (!at && B.length) this.bar(F[0], o, B);
  },
  // 우리 편이 아는 적: 지금 60초 안에 확인했고 자리가 뚜렷한 것
  foes() { const sim = this.sim, K = sim.known[this.s], L = []; for (const i in K) { const u = sim.units[i], e = K[i]; if (sim.alive(u) && sim.t - e.seen < 60 && (e.r || 0) < 45) L.push({ u, x: e.x, y: e.y, veh: u.cls === 'veh', n: u.men.length ? sim.nOK(u) : 0 }); } return L; },
  // 매번의 결정: 뚫린 곳을 찾고, 예비를 보내고, 나머지는 진지를 지킨다
  *guard(risk, dir) {
    const sim = this.sim, s = this.s, op = !!sim.cfg.order, up = u => sim.alive(u) && u.st < ST.PANIC, K = this.foes(), fit = u => u.cls === 'inf' && PLACE(sim.D(u)) === 'sq' && up(u), G = sim.groups.filter(g => g.s === s && !g.fix && g.u.some(i => up(sim.units[i]))), O = sim.objs.map((o, j) => j).sort((a, b) => sim.objs[b].pts - sim.objs[a].pts), use = new Map();
    const calm = g => !K.some(e => g.u.some(i => up(sim.units[i]) && dist2d(sim.units[i].x, sim.units[i].y, e.x, e.y) < DEF.near[op || sim.cfg.big ? 0 : 1])), n = g => g.u.reduce((a, i) => a + (fit(sim.units[i]) ? sim.nOK(sim.units[i]) : 0), 0), hub = g => { const u = g.u.map(i => sim.units[i]).find(up); return [u.x, u.y]; };
    for (const g of G) { if (g.at === undefined && !op) { const c = hub(g); g.at = g.arr ? O.find(j => sim.objs[j].own !== s) ?? O[0] : O.reduce((a, j) => dist2d(...c, sim.objs[j].x, sim.objs[j].y) < dist2d(...c, sim.objs[a].x, sim.objs[a].y) ? j : a); } if (!g.df) this.relieve(g, sim.objs[g.at || 0], K); } // 뒤늦게 온 부대
    for (const j of O) {
      const o = sim.objs[j], P = sim.units.filter(u => u.s === s && u.post && sim.groups[u.g].df === 1 && (sim.groups[u.g].at || 0) === j), lost = P.filter(u => !up(u)), Q = j === O[0] && !op ? sim.units.filter(u => u.s === s && u.keep && sim.alive(u)) : [], R = P.length ? Math.max(70, Math.min(o.r, P.reduce((a, u) => a + dist2d(u.post[0], u.post[1], o.x, o.y), 0) / P.length - 20)) : 100;
      const B = K.filter(e => !e.veh && (dist2d(e.x, e.y, o.x, o.y) < R || lost.some(u => dist2d(u.post[0], u.post[1], e.x, e.y) < 45) || Q.some(u => dist2d(u.x, u.y, e.x, e.y) < DEF.keep))).sort((a, b) => dist2d(a.x, a.y, o.x, o.y) - dist2d(b.x, b.y, o.x, o.y)); if (!B.length && o.own === s) continue;
      // 가까운 구멍부터 막는다. 예비가 모자라면 앞이 조용한 이웃 소대가 돕는다. 다른 목표를 지키는 소대는 더 중요한 목표만 돕는다
      const b = B[0] || { x: o.x, y: o.y }, need = 1.3 * B.filter(e => dist2d(e.x, e.y, b.x, b.y) < 90).reduce((a, e) => a + e.n, 0) || 8, S = G.filter(g => n(g) > 3 && !use.has(g) && (g.df === 2 || g.df === 1 && (calm(g) || Q.some(u => dist2d(u.x, u.y, b.x, b.y) < DEF.keep)) && ((g.at || 0) === j || sim.objs[g.at].pts < o.pts))).sort((p, q) => q.df - p.df || dist2d(...hub(p), b.x, b.y) - dist2d(...hub(q), b.x, b.y)); let a = 0;
      for (const g of S) { if (a >= need) break; a += n(g); use.set(g, b); }
    }
    if (op && G.some(g => (g.w || g.rsv) && g.u.some(i => up(sim.units[i]) && sim.units[i].cls === 'inf' && !sim.units[i].inn))) yield* this.peril(); else this.pk = null;
    for (const g of G) { const o = sim.objs[g.at || 0], out = !op && o.own !== s, us = g.u.map(i => sim.units[i]).filter(up), b = use.get(g); for (const [i, u] of us.entries()) { if (up(u)) { const E = this.enemies(u); if (this.pk && this.pk.f && (yield* this.comeUp(u, g, b, E, risk))) ; else if (b && fit(u)) this.plug(u, b, E, us, risk); else this.unit(u, i, us, o, E, !(out && u.cls === 'veh'), out && u.cls === 'veh', risk, dir); } yield; } }
    this.barrage(K);
  },
  // 새로 온 소대: 비어 있고 적이 없는 앞 진지를 이어받고, 없으면 예비가 된다
  relieve(g, o, K) {
    const sim = this.sim, U = g.u.map(i => sim.units[i]), T = sim.units.filter(u => u.s === this.s && u.post && !u.heir && sim.groups[u.g].df === 1 && !sim.alive(u) && !K.some(e => dist2d(e.x, e.y, ...u.post) < 110)); g.df = 2;
    if (!g.w && !g.arr) { g.df = 1; for (const u of U) u.post = [u.x, u.y]; return; } // 이 파일이 생기기 전의 저장: 지금 자리를 지킨다
    for (const u of U) { if (!sim.alive(u)) continue; if (PLACE(sim.D(u)) === 'sq' && T.length && !sim.bound(u)) { const q = T.shift(); q.heir = 1; u.post = q.post2 || q.post; g.df = 1; continue; } const p = this.bestPos(o.x, o.y, 60, (x, y) => sim.map.cover(x, y) + sim.map.conceal(x, y) * .4, sim.mvKind(u), 12, 40); u.post = p || [o.x, o.y]; }
  },
  // 자기 편이 본 적 전차가 내다보는 땅을 16m 칸으로 잰다. this.pk = { f: 칸 번호 → 그런 전차의 수(3까지), 아는 전차가 없으면 null, no: 길을 못 찾고 기다리는 자리들 }
  *peril() {
    const sim = this.sim, m = sim.map, K = sim.known[this.s], R = Math.min(DEF.late[0], sim.wx.vis), L = Object.keys(K).map(i => [sim.units[i], K[i]]).filter(([u, e]) => u.cls === 'veh' && sim.alive(u) && e.lv === 2 && !e.snd && sim.t - e.seen < DEF.late[1]).sort((a, b) => b[1].seen - a[1].seen || a[0].id - b[0].id).slice(0, 8).map(([, e]) => [e.x, e.y, m.hAt(e.x, e.y) + 2.2]);
    this.pk = { f: null, no: [] }; if (!L.length) return; const nx = (m.nx + 1) >> 1, ny = (m.ny + 1) >> 1, S = new Uint8Array(nx * ny); let c = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = Math.min(m.W - 1, i * 16 + 8), y = Math.min(m.H - 1, j * 16 + 8), z = m.hAt(x, y) + 1.2; let v = 0; for (const e of L) { if (v > 2) break; if (dist2d(x, y, e[0], e[1]) >= R) continue; if (m.los(e[0], e[1], e[2], x, y, z) > .1) v++; if (++c % 80 === 0) yield; } S[j * nx + i] = v; }
    this.pk.f = k => S[(((k / m.nx) | 0) >> 1) * nx + ((k % m.nx) >> 1)];
  },
  // 길 P에서 내다보이는 길이(m)와, 처음 내다보이기 직전의 자리(없으면 null)
  bare(u, P, f) {
    const m = this.sim.map; let n = 0, x = u.x, y = u.y, hid = null, open = 0; for (const w of P) { const l = dist2d(x, y, w[0], w[1]), k = Math.max(1, Math.ceil(l / 6)); for (let i = 1; i <= k; i++) { const X = lerp(x, w[0], i / k), Y = lerp(y, w[1], i / k); if (f(m.ci(X, Y))) { n += l / k; open = 1; } else if (!open) hid = [X, Y]; } [x, y] = w; } return { n, hid };
  },
  // 뒤 물결이 진지까지 오는 길: 전차가 내다보는 땅을 돌아서 온다. 진지까지 길이 없으면 목표 곁의 가려진 자리로 가고, 거기도 못 가면 가려진 데까지만 와서 기다린다. 이 함수가 정했으면 true
  // u.inn: 진지에 닿았다. 그 뒤로는 다른 수비대와 같다
  *comeUp(u, g, b, E, risk) {
    const sim = this.sim, m = sim.map, o = sim.objs[0]; if (u.inn || u.cls !== 'inf' || !(g.w || g.rsv) || !u.post) return false; if (dist2d(u.x, u.y, ...u.post) < 40 || dist2d(u.x, u.y, o.x, o.y) < 90) { u.inn = 1; return false; }
    const { f, no } = this.pk, B = sim.bound(u); if (B && this.led.has(u.g)) return true; if (B) this.led.add(u.g); if (u.supp > 45 || u.as) return true;
    const dash = DEF.late[3], here = f(m.ci(u.x, u.y)), q = u.orders[0], rk = k => risk(k) + f(k) * DEF.late[2], way = p => m.path(u.x, u.y, p[0], p[1], 'inf', sim.obsRisk(u, rk)), at = p => dist2d(u.x, u.y, p[0], p[1]);
    if (q && !here && this.bare(u, u.orders.flatMap(e => e.path.slice(e.i)), f).n <= dash) return true;
    const go = (p, k, path) => { if (B) sim.boundOrder(u, k, p[0], p[1], { risk: rk, calm: 1 }); else { sim.clear(u); sim.order(u, k, p[0], p[1], { risk: rk, path }); } return true; }, halt = h => { if (h && at(h) > 25) return go(h, 'quick'); if (q) sim.clear(u); this.duck(u, E); return true; };
    if (here) { // 들킨 자리에서는 갈 길이 없으면 가까운 그늘로 뛴다
      yield; const P = way(u.post); if (P && this.bare(u, P, f).n <= dash) return go(u.post, 'quick', P);
      let h = null, bs = 1e9; for (let i = 0; i < 160; i++) { const a = i * 2.4, r = 8 + i * 1.4, x = u.x + Math.cos(a) * r, y = u.y + Math.sin(a) * r; if (x < 6 || y < 6 || x > m.W - 6 || y > m.H - 6 || !m.mv(m.ci(x, y), 'inf') || f(m.ci(x, y))) continue; const v = r - m.cover(x, y) * 20; if (v < bs) { bs = v; h = [x, y]; } } return h ? go(h, 'fast') : true;
    }
    const by = no.find(e => at(e) < 60); if (by) { const h = by[2] && [by[2][0] + u.x - by[0], by[2][1] + u.y - by[1]]; return halt(h && h[0] > 6 && h[1] > 6 && h[0] < m.W - 6 && h[1] < m.H - 6 && m.mv(m.ci(...h), 'inf') && !f(m.ci(...h)) ? h : null); } // 곁의 부대가 방금 길을 찾아보고 멈추기로 했다
    const to = b && PLACE(sim.D(u)) === 'sq' ? [b.x, b.y] : u.post; yield; const P = way(to); let c = P && this.bare(u, P, f); if (c && c.n <= dash) return go(to, 'quick', P);
    const near = this.bestPos(o.x, o.y, 85, (x, y) => (f(m.ci(x, y)) ? -9 : 0) + m.cover(x, y), 'inf', 12, 40); if (near && !f(m.ci(...near))) { yield; const Q = way(near), d = Q && this.bare(u, Q, f); if (d && d.n <= dash) { u.post = near.map(v => +v.toFixed(1)); g.df = 2; return go(near, 'quick', Q); } if (d && (!c || d.n < c.n)) c = d; }
    no.push([u.x, u.y, c && c.hid]); return halt(c && c.hid);
  },
  // 진지를 지킨다: 밀려났으면 앞이 조용할 때 돌아가고, 경계 분대는 적이 다가오면 주 진지로 물러난다
  stay(u, E, seen, risk) {
    const sim = this.sim; this.duck(u, E); if (u.orders.length || sim.D(u).mv === 0) return; if (!u.post) { u.post = [u.x, u.y]; return; } const near = E.reduce((a, e) => Math.min(a, dist2d(e.x, e.y, u.x, u.y)), 1e4), go = (p, k) => { if (sim.bound(u)) { if (!this.led.has(u.g)) { this.led.add(u.g); sim.boundOrder(u, k, p[0], p[1], { risk, calm: 1 }); } } else { sim.clear(u); sim.order(u, k, p[0], p[1], { risk }); } };
    if (u.post2 && near < DEF.back) { u.post = u.post2; delete u.post2; if (near > 45) go(u.post, 'fast'); return; }
    if (u.cls === 'gun') return; const D = dist2d(u.x, u.y, u.post[0], u.post[1]); if (D < (sim.bound(u) ? 70 : 22) || u.supp > 15 || seen.length || E.some(e => e.age < 40 && dist2d(e.x, e.y, u.post[0], u.post[1]) < 70)) return; go(u.post, 'quick');
  },
  // 전차를 막을 수 없는 보병은 쏘아서 자리를 드러내지 않는다. 숨어서 전차를 보내고, 보병이 140m 안에 오면 쏜다(sim.pickTargets)
  duck(u, E) {
    const d = this.sim.D(u); if (!this.sim.cfg.order || d.mort || u.cls !== 'inf' || u.wk) return; const near = (k, r) => E.some(e => (e.cls === 'veh') === k && e.r < 60 && dist2d(e.x, e.y, u.x, u.y) < r);
    u.hide = !d.at && near(true, DEF.tank) && !near(false, 140) ? 2 : 0; if (!u.hide) this.wait(u, d, near);
  },
  // 사격 군기(작은 거점은 빼고. 재 보니 열세인 거점에는 도움이 되지 않았다): 쏘아서 자리를 드러내면 박격포가 떨어진다. 참호에 숨어 있다가 적이 장애물 앞까지 오면 쏜다. 기관총은 조금 더 멀리서 연다
  wait(u, d, near) {
    delete u.hd; if (!u.post || d.fo || d.mort || d.at || !this.sim.groups[u.g].hf) return; const r = DEF.hold[PLACE(d) === 'mg' ? 1 : 0]; if (near(false, r)) return; u.hide = 2; u.hd = r;
  },
  // 뚫린 곳을 막는다: 구멍의 안쪽에서 가려진 자리를 잡아 쏘고, 눌린 적이나 보이지 않는 적에게는 다가간다
  plug(u, b, E, us, risk) {
    const sim = this.sim, m = sim.map, o = sim.objs[sim.groups[u.g].at || 0]; if (u.keep || u.supp > 45 || u.as || u.orders[0] && u.orders[0].k === 'storm' || this.assault(u, us, E)) return; if (sim.cfg.order && !sim.D(u).at && this.foes().some(e => e.veh && e.u.st < ST.KO && dist2d(e.x, e.y, u.x, u.y) < 350 && sim.losP(u, e.x, e.y, 1.5) > .05)) { this.duck(u, E); return; } const B = sim.bound(u); if (B && this.led.has(u.g)) return; // 전차가 내다보는 땅은 건너지 않는다
    u.hide = 0; const near = E.filter(e => e.age < 20 && dist2d(e.x, e.y, u.x, u.y) < 110), D = dist2d(u.x, u.y, b.x, b.y); if (near.some(e => e.u.supp < 45) || u.orders.length && dist2d(...sim.lastPt(u), b.x, b.y) < 90) { if (B) this.led.add(u.g); return; }
    const a = dist2d(b.x, b.y, o.x, o.y) > 25 ? Math.atan2(o.y - b.y, o.x - b.x) : Math.atan2(u.y - b.y, u.x - b.x), q = D > 75 ? 48 : 12, p = this.bestPos(b.x + Math.cos(a) * q, b.y + Math.sin(a) * q, 30, (x, y) => this.view(x, y, 1.3, [[b.x, b.y]]) * .8 + m.cover(x, y) * 1.3 + m.conceal(x, y) * .4, 'inf', 0, 30); if (!p) return;
    if (B) { this.led.add(u.g); sim.boundOrder(u, D > 75 ? 'quick' : 'hunt', p[0], p[1], { risk, calm: 1 }); } else { sim.clear(u); sim.order(u, D > 75 ? 'quick' : 'hunt', p[0], p[1], { risk }); }
  },
  // 미리 잡은 구역에 적이 모이면 관측반이나 본부가 부른다. 움직이는 적은 포탄이 떨어질 때쯤의 자리로 본다. 아는 적이 구역 밖이면 보통의 요청(arty)을 쓴다
  barrage(K) {
    const sim = this.sim, o = sim.objs[0], T = sim.trp && sim.trp[this.s] || [], S = this.mine(), O = S.filter(u => (sim.D(u).fo || sim.D(u).hq) && u.st < ST.PANIC && !sim.fixed(u)); if (!O.length) return;
    sim.batt.forEach((b, i) => {
      if (b.s !== this.s || b.busy || b.left <= 0) return; let z = null, bs = 2.4; const lead = ARTY[b.k].delay * .35 + 5;
      for (const p of T) { if (S.some(f => dist2d(f.x, f.y, p[0], p[1]) < this.safe(b, p[2])) || sim.missions.some(q => dist2d(q.x, q.y, p[0], p[1]) < 60)) continue; let v = 0; for (const e of K) { const D = dist2d(e.x, e.y, o.x, o.y) || 1, q = Math.min(D, e.u.spd > .5 ? Math.min(e.u.spd, 2) * lead : 0) / D; if (dist2d(lerp(e.x, o.x, q), lerp(e.y, o.y, q), p[0], p[1]) < 65) v += e.veh ? .3 : e.n / 9; } if (v > bs) { bs = v; z = p; } }
      if (z) { const f = O.sort((p, q) => (sim.D(q).fo || 0) - (sim.D(p).fo || 0) || p.id - q.id)[0]; sim.callArty(i, f.id, z[0], z[1], z[2] ? DEF.bar[1] : 60, Math.ceil(ARTY[b.k].n_ * .34), 0); }
    });
    this.arty();
  }
});
// 배치할 때의 갈래
const T_ = T, PLACE = d => d.cls === 'veh' ? 'veh' : d.cls === 'gun' || d.gun ? 'gun' : d.mort ? 'mort' : d.fo === 2 ? 'fo' : d.hq ? 'hq' : d.sup ? 'mg' : 'sq';
const kin2 = (o, a, r, m) => [clamp(o.x + Math.cos(a) * r, 8, m.W - 8), clamp(o.y + Math.sin(a) * r, 8, m.H - 8)];
