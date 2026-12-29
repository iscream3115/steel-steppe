'use strict';
// 게임 진행과 입력. 화면은 js/ui.js
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const CMDS = [
  [TR('이동'), [['move', TR('이동'), '1'], ['quick', TR('급속'), '2'], ['fast', TR('질주'), '3'], ['slow', TR('포복'), '4'], ['hunt', TR('수색전진'), '5'], ['storm', TR('돌입'), '7'], ['rev', TR('후진'), '6'], ['breach', TR('길 내기'), '8'], ['mount', TR('탑승'), 'M'], ['unmount', TR('하차'), 'U'], ['wait', TR('대기 +10초'), 'P'], ['floor', TR('층 선택'), 'K']]],
  [TR('전투'), [['target', TR('사격'), 'F'], ['light', TR('경사격'), 'G'], ['smoke', TR('연막'), 'B'], ['arc', TR('사격구역'), 'C'], ['face', TR('방향'), 'V'], ['hide', TR('은폐'), 'H'], ['hatch', TR('해치'), 'O'], ['los', TR('시야확인'), 'L'], ['undo', TR('지점취소'), 'Backspace', '⌫'], ['stop', TR('정지'), 'Delete', 'Del']]],
];
const HINT = { breach: TR('길을 낼 장애물을 클릭'), target: TR('표적 유닛이나 지면을 클릭'), light: TR('주포 없이 기관총·소총만 쏠 표적을 클릭'), smoke: TR('연막탄을 쏠 지점을 클릭'), arc: TR('방향과 거리를 정할 지점을 클릭 (Ctrl: 전방위)'), face: TR('바라볼 방향을 클릭'), los: TR('마우스로 시야와 거리를 확인. 우클릭으로 종료'), mount: TR('탑승할 아군 차량을 클릭'), storm: TR('쳐들어갈 건물을 클릭. 문 옆에 붙어 수류탄을 던진 뒤 조별로 들어간다'), arty: TR('포격 중심점을 클릭'), air: '' };

const ZOOM = [1, 1.5, 2, 3, 4, 6, 8, 10]; // 카메라 배율
const VIEWH = [[12, .07], [32, .2], [65, .32], [120, .42], [190, .52], [290, .64], [430, .8], [620, 1.05], [880, 1.45]]; // 높이 단축키: 거리, 기울기

const Game = {
  phase: 'menu', side: 0, sel: [], mode: null, cam: { x: 300, y: 300, yaw: 0, pitch: .55, dist: 220 }, keys: {}, frames: [], ft: 0, speed: 1, paused: false, mouse: [0, 0], float: [], follow: 0, art: { r: 40, n: .34, smk: 0 },
  init() {
    try { this.R = new Renderer($('#gl')); } catch (e) { $('#menu').innerHTML = TR`<div class="fold"><div class="p title"><h1>강철 초원</h1><p>이 브라우저에서 WebGL2를 켤 수 없어 실행하지 못했습니다. 크롬, 엣지, 파이어폭스 최신판에서 하드웨어 가속을 켜고 다시 열어 주세요.</p><p>${esc(e.message).slice(0, 300)}</p></div></div>`; return; }
    this.A = new Sound(); this.W = new World(this.R); this.W.A = this.A; this.R.W = this.W; this.fx = new FX(this.R, this.A); this.ov = $('#ov'); this.c2 = this.ov.getContext('2d');
    try { const g = localStorage.getItem('steppe.gfx'), v = localStorage.getItem('steppe.vol'); if (g !== null) this.R.q = clamp(+g || 0, 0, 2); if (v !== null) this.A.vol = clamp(+v || 0, 0, 1); } catch (e) { /* 저장 불가 환경 */ }
    Input.bind(this); Lab.init(); Menu.show('sc'); this.demo(); this.last = performance.now(); requestAnimationFrame(t => this.loop(t));
  },
  // ---- 전투 시작/종료
  demo() { // 메뉴 배경 자동 전투
    const s = SCENARIOS.find(q => q.id === 's43z'), sim = new Sim(Object.assign({}, s, { rs: 7 })); this.C = [new Commander(sim, 0), new Commander(sim, 1)]; this.C.forEach(c => c.deploy()); this.C.forEach(c => c.setup()); sim.start(); this.C.forEach(c => c.think()); this.enter(sim); this.phase = 'demo'; this.nt = 20; Object.assign(this.cam, { x: sim.objs[0].x, y: sim.objs[0].y, yaw: 2.4, pitch: .3, dist: 170 });
  },
  enter(sim) { Object.assign(this.cam, { zm: 1, zt: 1, go: null }); this.zoomUI(); this.sim = sim; this.pl = []; this.reveal = 0; this.follow = 0; this.W.fortN = undefined; this.W.setup(sim); this.fx.clear(); this.sel = []; this.mode = null; this.float = []; this.frames = [sim.snapshot(), sim.snapshot()]; this.ft = sim.t; this.evs = []; this.ei = 0; this.v = sim.units.map(() => ({})); this.updView(); this.mmBg = this.mmM = this.mmAt = null; sim.events = []; },
  begin(cfg, side, mode) {
    this.side = side; this.kind = mode; this.A.init(); const sim = new Sim(cfg); this.C = [new Commander(sim, 0), new Commander(sim, 1)]; this.C.forEach(c => c.deploy()); sim.pl = { side, mode }; sim.cfg.pl = sim.pl;
    this.enter(sim); this.phase = 'setup'; this.openHud(); const z = Commander.zone(sim, side), W = sim.map; Object.assign(this.cam, { x: (z[0] + z[1]) / 2, y: W.H / 2, yaw: side === GE ? 0 : Math.PI, pitch: .62, dist: 260 }); this.toast(TR('배치 단계: 유닛을 고르고 밝은 구역 안을 우클릭하면 옮길 수 있습니다.'), 9); if (cfg.range) this.toast(TR('사격장: 부대를 골라 사격(F)이나 우클릭으로 표적을 정해 주면 쏩니다. 사격구역(C)을 주면 그 안의 표적을 알아서 쏩니다.'), 14);
  },
  resume(js) { if (this.arm) Armory.close(); const sim = Sim.load(js); for (const o of [...sim.groups, ...sim.objs]) o.n = TR.re(o.n); { const q = SCENARIOS.find(v => v.id === sim.cfg.id); for (const k of ['name', 'date', 'place', 'text']) if (sim.cfg[k]) sim.cfg[k] = q ? q[k] : TR.re(sim.cfg[k]); } /* 다른 언어로 저장한 전투 */ this.side = sim.cfg.pl.side; this.kind = sim.cfg.pl.mode; this.C = [new Commander(sim, 0), new Commander(sim, 1)]; this.enter(sim); this.phase = sim.started ? (this.kind === 'rt' ? 'rt' : 'orders') : 'setup'; this.paused = true; this.A.init(); this.openHud(); const u = sim.units.find(q => q.s === this.side && sim.alive(q)); Object.assign(this.cam, { x: u ? u.x : sim.map.W / 2, y: u ? u.y : sim.map.H / 2, yaw: this.side ? Math.PI : 0, pitch: .6, dist: 220 }); },
  openHud() { $('#b-rng').hidden = this.sim.rg < 0; UI.fit(); this.ob = this.sim.cfg.big || !UI.low ? 1 : 0; $('#menu').hidden = true; $('#hud').hidden = false; $('#modal').hidden = true; UI.bk = 0; UI.skin(this.side); UI.all(); Lab.bar(); },
  quit() { $('#hud').hidden = true; $('#menu').hidden = false; $('#modal').hidden = true; this.mode = null; $('#gl').style.cursor = ''; Menu.show(this.sim.cfg.lab ? 'lab' : 'sc'); this.demo(); },
  // 사격장: 표적을 새로 세운다
  rangeUp() {
    if (this.phase === 'calc') return; if (this.phase === 'play') this.endPlay(); if (this.phase === 'setup') return;
    const m = this.sim.rangeReset(), c = this.cam, k = [c.zm, c.zt], S = this.sel, p = this.phase; this.C = [new Commander(m, 0), new Commander(m, 1)]; this.enter(m); [c.zm, c.zt] = k; this.zoomUI(); this.phase = p; this.nt = 0; this.sel = S; if (p === 'rt') this.paused = false; UI.all(); this.toast(TR('표적을 새로 세웠습니다'), 3);
  },
  foe() { return this.C[1 - this.side]; },
  go() { // 실행 버튼
    UI.floors([]);
    const sim = this.sim; if (this.phase === 'setup') { this.C.forEach((c, s) => { if (s !== this.side) c.setup(); }); sim.start(); Flow.start(); this.W.fortN = undefined; this.paused = false; if (this.kind === 'rt') { this.phase = 'rt'; this.nt = 0; UI.all(); return; } this.phase = 'orders'; this.refresh(); UI.all(); this.toast(TR('첫 명령을 내린 뒤 1분 실행을 누르세요.'), 6); return; }
    if (this.phase === 'orders') { if (sim.over) return this.report(); this.autosave(); this.mode = null; this.foe().think(); sim.events = []; this.frames = [sim.snapshot()]; this.phase = 'calc'; this.cn = 0; UI.all(); }
    else if (this.phase === 'play') { this.endPlay(); }
    else if (this.phase === 'rt') { this.paused = !this.paused; UI.turn(); }
  },
  calc() { const t = performance.now(); while (this.cn < 600 && performance.now() - t < 14) { this.sim.step(); if (++this.cn % 2 === 0) this.frames.push(this.sim.snapshot()); } if (this.cn >= 600) { this.evs = this.sim.events; this.sim.events = []; this.ei = 0; this.ft = this.frames[0].t; this.phase = 'play'; this.paused = false; UI.all(); } },
  endPlay() { Dig.rest(this); this.phase = 'orders'; this.ft = this.frames[this.frames.length - 1].t; this.updView(); this.sel = this.sel.filter(id => this.sim.alive(this.sim.units[id])); Plt.tidy(); UI.all(); if (this.sim.over && !this.sim.rep) { this.sim.rep = 1; this.report(); } else Flow.ask(); },
  replay() { if (this.frames.length < 3) return; this.phase = 'play'; this.seek(this.frames[0].t); this.paused = false; UI.all(); },
  seek(t) { this.fx.clear(); this.ft = t; this.ei = this.evs.findIndex(e => e.t >= t); if (this.ei < 0) this.ei = this.evs.length; this.W.saH = {}; this.W.rubDone = {}; this.W.stRub.n = this.W.stRub0; this.W.stRub.dirty = 1; },
  autosave() { if (this.sim.cfg.lab) return false; try { localStorage.setItem(this.sim.cfg.order ? OpView.fk(this.sim.cfg.order.op) : 'steppe.save', this.sim.save()); return true; } catch (e) { return false; } },
  canOrder() { return ['setup', 'orders', 'rt'].includes(this.phase) && !(this.phase === 'rt' && this.sim.over); },
  report() { this.phase === 'rt' && (this.paused = true); UI.report(); },
  toast(s, d = 4) { const e = document.createElement('div'); e.className = 'p toast'; e.textContent = s; const t = $('#toasts'); t.append(e); while (t.children.length > 5) t.firstChild.remove(); setTimeout(() => e.remove(), d * 1000); },

  // ---- 보간된 표시 상태
  updView() {
    const F = this.frames; let i = F.length - 2; if (F.length === 1) { i = 0; } else if (this.phase === 'play' || this.phase === 'calc') i = clamp(Math.floor((this.ft - F[0].t) / .2), 0, F.length - 2); else for (i = F.length - 2; i > 0 && F[i].t > this.ft; i--);
    const a = F[i], b = F[Math.min(i + 1, F.length - 1)], k = b.t > a.t ? clamp((this.ft - a.t) / (b.t - a.t), 0, 1) : 1, A = a.U, B = b.U;
    for (const u of this.sim.units) { const q = u.id * US, s = this.v[u.id]; s.x = lerp(A[q], B[q], k); s.y = lerp(A[q + 1], B[q + 1], k); if (Math.abs(A[q] - B[q]) > 40) { s.x = B[q]; s.y = B[q + 1]; } s.h = lerpAng(A[q + 2], B[q + 2], k); s.tur = lerpAng(A[q + 3], B[q + 3], k); s.spd = lerp(A[q + 4], B[q + 4], k); const n = k > .5 ? B : A; s.st = n[q + 5]; s.supp = lerp(A[q + 6], B[q + 6], k); s.vis = n[q + 7]; s.kx = n[q + 8]; s.ky = n[q + 9]; s.n = n[q + 10]; s.shotT = B[q + 11] <= this.ft ? B[q + 11] : A[q + 11]; s.z = n[q + 12]; s.recT = B[q + 13] <= this.ft ? B[q + 13] : A[q + 13]; s.idn = n[q + 14]; s.er = n[q + 15]; s.ht = n[q + 16]; s.fold = lerp(A[q + 17], B[q + 17], k); s.car = n[q + 18]; }
    if (!this.M || this.M.length !== a.M.length) this.M = new Float32Array(a.M.length); const M = this.M, P = a.M, Q = b.M; for (let j = 0; j < M.length; j += MS) { const far = Math.abs(P[j] - Q[j]) > 20; M[j] = far ? Q[j] : lerp(P[j], Q[j], k); M[j + 1] = far ? Q[j + 1] : lerp(P[j + 1], Q[j + 1], k); M[j + 2] = Q[j + 2]; M[j + 3] = lerpAng(P[j + 3], Q[j + 3], k); M[j + 4] = Q[j + 4]; M[j + 5] = lerp(P[j + 5], Q[j + 5], k); } this.K = b.K;
    this.sim.objs.forEach((o, j) => { o.vo = (k > .5 ? b : a).ob[j]; }); Air.view(this, a, b, k);
  },
  shown(u, s) { return this.phase === 'demo' || this.reveal || this.sim.rg >= 0 || u.s === this.side || s.vis === 2; },
  // 우리 편이 지금 아는 만큼의 이름. idn: 0 정체 모름, 1 종류만, 2 확인, 3~5 소리만 들음
  sure(u, s) { return u.s === this.side || this.phase === 'demo' || this.reveal || this.sim.rg >= 0 || s.idn === 2; },
  as(u) { return lookAs(this.side, u, this.sim.cfg.y); },
  see(id) { return this.shown(this.sim.units[id], this.v[id]); },
  pumpEvents() {
    const E = this.evs, seen = id => this.see(id); while (this.ei < E.length && E[this.ei].t <= this.ft) { const e = E[this.ei++]; if (this.ft - e.t > 1.2) continue; if (e.k === 'msg') { if (this.phase !== 'demo' && (e.s < 0 || e.s === this.side)) this.toast(e.m, 5); continue; } Air.fx(this, e); this.fx.handle(e, this.sim, seen, this.side); }
    for (let i = this.ei; i < E.length && E[i].t < this.ft + 1.6; i++) { const e = E[i]; if (e.k === 'sa' && e.i >= 0 && !e.am && e.t < this.ft + .3) { e.am = 1; this.W.aim[e.u + ',' + e.i] = [e.t, e.tx, e.ty, 2.2]; } if (e.k === 'boom' && e.a === 1 && !e.wh) { e.wh = 1; this.A.whistle(e.x, this.R.hf(e.x, e.y) + 8, e.y, Math.max(.3, e.t - this.ft)); } if (e.k === 'mortar' && !e.wh && e.t < this.ft + .6) { e.wh = 1; this.A.drop(e.x, this.R.hf(e.x, e.y) + 1, e.y, e.t - this.ft); } }
  },

  // ---- 메인 루프
  loop(now) {
    requestAnimationFrame(t => this.loop(t)); const dt = clamp((now - this.last) / 1000, 0, .1); this.last = now; const sim = this.sim, R = this.R; R.shake *= Math.exp(-dt * 6.5);
    if (this.arm) { if (!R.cam) { R.resize(); R.camera(this.cam); } this.arm.frame(now); R.resize(); if (this.ov.width !== R.cw || this.ov.height !== R.ch) { this.ov.width = R.cw; this.ov.height = R.ch; } R.lights = []; R.camera(this.cam); this.A.eye = R.eye; this.A.R = R.R; const at = now / 1000; this.fx.build(at, { smokes: [], units: [], cfg: this.W.sim.cfg }, [], () => false); R.render(at, this.fx.buf, this.fx.n); this.c2.clearRect(0, 0, R.cw, R.ch); this.arm.over(this.c2); return; }
    if (this.phase === 'demo') return; // 메뉴의 작전 지도가 화면을 다 덮으므로 그 뒤는 그리지 않는다
    if (this.phase === 'calc') this.calc();
    else if (this.phase === 'play') { if (!this.paused) { this.ft += dt * this.speed; this.updView(); this.pumpEvents(); const e = this.frames[this.frames.length - 1].t; if (this.ft >= e) this.endPlay(); } else this.updView(); UI.prog(); }
    else if (this.phase === 'rt' || this.phase === 'demo') {
      if (!this.paused || this.phase === 'demo') {
        this.ft += dt * (this.phase === 'demo' ? 1 : this.speed); let g = 0;
        if (this.pl && this.pl.length) { const a = performance.now(); while (this.pl.length && performance.now() - a < 3) if (this.pl[0].next().done) this.pl.shift(); }
        while (this.frames[this.frames.length - 1].t < this.ft + .01 && g++ < 60) { if (sim.over && this.phase === 'rt') { this.ft = this.frames[this.frames.length - 1].t; break; } if (sim.t >= this.nt) { this.nt = sim.t + 20; this.pl = this.phase === 'demo' ? [this.C[0].plan(), this.C[1].plan()] : [this.foe().plan()]; } sim.step(); sim.step(); this.frames.push(sim.snapshot()); if (this.frames.length > 4) this.frames.shift(); for (const e of sim.events) this.evs.push(e); sim.events = []; }
        if (this.evs.length > 3000) { this.evs.splice(0, this.ei); this.ei = 0; } this.pumpEvents();
        if (this.phase === 'demo' && (sim.over || sim.t > 600)) { this.demo(); return; }
      }
      this.updView(); if (this.phase === 'rt') { if ((this.uit = (this.uit || 0) + dt) > .35) { this.uit = 0; Plt.tidy(); UI.clock(); UI.card(); UI.arty(); UI.oob(); } if (sim.over && !sim.rep) { sim.rep = 1; this.report(); } else Flow.ask(); }
    }
    this.moveCam(dt); R.resize(); if (this.ov.width !== R.cw || this.ov.height !== R.ch) { this.ov.width = R.cw; this.ov.height = R.ch; }
    R.camera(this.cam); this.A.eye = R.eye; this.A.R = R.R;
    const sh = (u, s) => this.shown(u, s), own = i => sim.def === this.side || sim.rg >= 0 || this.phase === 'demo' || this.reveal || sim.units.some(u => u.s !== this.side && this.v[u.id].vis === 2 && sim.map.ci(this.v[u.id].x, this.v[u.id].y) === i); this.W.showFort = own; this.W.eyeS = this.phase === 'demo' || this.reveal ? -1 : this.side;
    this.W.cut = {}; for (const id of this.sel) { const u = sim.units[id], s = this.v[id]; if (u.cls !== 'inf' || !this.shown(u, s) || s.st >= ST.SURR) continue; const b = sim.map.bldAt(s.x, s.y); if (!b) continue; const f = clamp(Math.round((s.z - b.z) / 3), 0, b.fl - 1); if (f < b.fl - 1 || this.W.cut[b.id] !== undefined) this.W.cut[b.id] = Math.max(this.W.cut[b.id] ?? 0, f); } // 고른 부대가 있는 층까지만 보인다
    const tm = this.ft; this.W.draw(this.v, this.M, tm, sh); Air.draw(this, tm); this.fx.build(tm, sim, this.v, sh); R.render(now / 1000, this.fx.buf, this.fx.n);
    const run = !this.paused && ['play', 'rt', 'demo'].includes(this.phase), E = this.W.env, el = []; if (this.A.c) { for (const u of sim.units) if (u.cls === 'veh') { const s = this.v[u.id]; if (s.st < ST.SURR && (sh(u, s) || s.vis === 1)) { const d = UNITS[u.k]; el.push({ id: u.id, x: s.x, y: R.hf(s.x, s.y) + 1, z: s.y, spd: s.spd, tr: d.kind !== 'car', big: d.dim[0] > 6.2, en: d.en }); } } this.A.tick(el, { snow: E.snow, season: sim.cfg.season, rain: sim.wx.rain, night: sim.cfg.weather === 'night' }, this.fx.fires, run); Air.sound(this, run); }
    if (this.phase !== 'demo') { Overlay.draw(this, dt); if ((this.mt = (this.mt || 0) + dt) > .15) { this.mt = 0; Overlay.mini(this); } } else this.c2.clearRect(0, 0, R.cw, R.ch);
  },
  // 광학 배율: 자리를 옮기지 않고 쌍안경처럼 화각만 좁힌다
  zoom(d) { const c = this.cam, i = ZOOM.indexOf(c.zt || 1); c.zt = d ? ZOOM[clamp(i + d, 0, ZOOM.length - 1)] : 1; this.zoomUI(); },
  zoomUI() { const e = $('#zm b'); if (!e) return; const z = this.cam.zt || 1; e.textContent = z + '×'; $('#zm').className = z > 1 ? 'on' : ''; },
  // 정해진 높이로 부드럽게 옮겨 간다. 1 병사 눈높이 … 9 바로 위
  height(n) { const h = VIEWH[n - 1], big = this.sim.cfg.big; this.cam.go = { d: n === 9 && big ? 1500 : h[0], p: h[1] }; },
  moveCam(dt) {
    const c = this.cam, k = this.keys, v = clamp(c.dist, 25, this.sim.cfg.big ? 900 : 500) * 1.1 / (c.zm || 1) * dt * (k.ShiftLeft ? 2.2 : 1); if (this.phase === 'demo') { c.yaw += dt * .025; return; }
    const zt = c.zt || 1; c.zm = Math.abs(Math.log(zt / c.zm)) < .004 ? zt : c.zm * Math.pow(zt / c.zm, 1 - Math.exp(-dt * 9)); const tn = 1 / Math.sqrt(c.zm);
    if (c.go) { const q = 1 - Math.exp(-dt * 6); c.dist *= Math.pow(c.go.d / c.dist, q); c.pitch += (c.go.p - c.pitch) * q; if (k.KeyR || k.KeyT || Math.abs(Math.log(c.go.d / c.dist)) < .004) c.go = null; }
    let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), r = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    if (f || r) { this.follow = 0; c.x += (Math.cos(c.yaw) * f - Math.sin(c.yaw) * r) * v; c.y += (Math.sin(c.yaw) * f + Math.cos(c.yaw) * r) * v; }
    if (k.KeyQ) c.yaw -= dt * 1.5 * tn; if (k.KeyE) c.yaw += dt * 1.5 * tn; if (k.KeyR) c.pitch += dt * .8 * tn; if (k.KeyT) c.pitch -= dt * .8 * tn;
    if (this.follow && this.sel.length) { const s = this.v[this.sel[0]]; c.x = lerp(c.x, s.x, Math.min(1, dt * 5)); c.y = lerp(c.y, s.y, Math.min(1, dt * 5)); }
    c.pitch = clamp(c.pitch, .03, 1.5); c.x = clamp(c.x, -40, this.sim.map.W + 40); c.y = clamp(c.y, -40, this.sim.map.H + 40);
  },
  // ---- 선택/명령
  unitAt(mx, my) { let b = null, bd = 26; for (const u of this.sim.units) { const p = Overlay.pos[u.id]; if (!p) continue; const d = Math.min(Math.hypot(p[0] - mx, p[1] - my), Math.hypot(p[2] - mx, p[3] - my) * .9); if (d < bd) { bd = d; b = u; } } return b; },
  selU() { return this.sel.map(i => this.sim.units[i]).filter(u => this.sim.active(u)); },
  // one: 준 그대로 고른다. 아니면 묶인 소대는 통째로 고른다 (js/pltview.js)
  select(ids, one) { if (Lane.asking()) UI.floors([]); if (this.mode === 'coy' || this.mode === 'who') { this.mode = null; UI.hint(); } this.sel = one ? ids : [...new Set(ids.flatMap(i => Plt.ids(i)))]; Plt.picked(); UI.floors([]); UI.oob(); if (!ids.length) this.mode = null; UI.card(); UI.cmds(); if (ids.length) this.A.ui(620); },
  setMode(m) { UI.floors([]); this.mode = this.mode === m ? null : m; UI.cmds(); UI.hint(); },
  spotter() { return this.selU().find(u => u.s === this.side && (this.sim.D(u).fo || this.sim.D(u).hq)); },
  instant(k) {
    const sim = this.sim; if (!this.canOrder()) return; if (k === 'stop' || k === 'undo') { if (Plt.stopCoy(this.selU()) && k === 'undo') { this.refresh(); this.A.ui(480); return; } } for (const u of k === 'wait' || k === 'unmount' ? Flow.free(this.selU()) : this.selU()) {
      if (k === 'stop') { sim.clear(u); u.tf = null; u.arc = null; u.hide = 0; } else if (k === 'hide') u.hide = u.hide ? 0 : 1; else if (k === 'hatch') { u.hw = u.hw === 0 ? 1 : 0; sim.hatch(u); } else if (k === 'undo') { u.orders.pop(); if (!u.orders.length) u.delay = 0; }
      else if (k === 'wait') { const o = u.orders[u.orders.length - 1]; if (o) o.wait = (o.wait + 10) % 70; else u.orders.push({ k: 'move', x: u.x, y: u.y, path: [], i: 0, wait: 10, tid: -1 }); }
      else if (k === 'unmount') { if (u.pax.length) sim.dismount(u); else if (u.car >= 0) sim.dismount(sim.units[u.car]); }
    } this.refresh(); this.A.ui(480);
  },
  refresh() { if (this.phase === 'setup' || this.phase === 'orders' || (this.phase === 'rt' && this.paused)) { if (this.phase !== 'orders') { const s = this.sim.snapshot(); this.frames = [s, s]; this.ft = s.t; this.updView(); } } UI.card(); UI.cmds(); },
  click(mx, my, ev) {
    const sim = this.sim, m = this.mode, hit = this.unitAt(mx, my), g = this.R.pick(mx, my);
    if (m === 'lab') { if (g && this.canOrder()) Lab.fire(g); return; } if (m === 'coy') { if (g && this.canOrder()) Plt.point(g); return; } if (m === 'who') { if (hit && hit.s === this.side && (this.sel.includes(hit.id) || Plt.apart().has(hit.id))) Plt.one(hit.id); return; }
    if (!m) { if (hit && (hit.s === this.side || this.v[hit.id].vis)) { const B = Plt.ids(hit.id); if (ev.shiftKey && hit.s === this.side) this.select(this.sel.includes(hit.id) ? this.sel.filter(i => !B.includes(i)) : [...this.sel.filter(i => sim.units[i].s === this.side), hit.id]); else this.select([hit.id]); } else if (!ev.shiftKey) this.select([]); return; }
    if (!g || !this.canOrder()) return; const us = this.selU().filter(u => u.s === this.side); if (!us.length) return;
    if (m === 'breach') return Lane.click(us, g[0], g[1], mx, my);
    if (MOVE[m]) { this.moveTo(us, m, g, hit); UI.floors(us, mx, my, g); }
    else if (m === 'target' || m === 'light' || m === 'smoke') { const e = hit && hit.s !== this.side && this.v[hit.id].vis === 2 && m !== 'smoke' ? hit : null; for (const u of us) this.setTarget(u, e, g, m); this.mode = null; }
    else if (m === 'arc') { for (const u of us) { const D = Math.max(20, dist2d(u.x, u.y, g[0], g[1])); u.arc = { a: Math.atan2(g[1] - u.y, g[0] - u.x), w: ev.ctrlKey ? Math.PI : .55, r: D }; if (!ev.ctrlKey && u.cls !== 'veh' && !u.orders.length) u.face = u.arc.a; } this.mode = null; }
    else if (m === 'face') { for (const u of us) { const a = Math.atan2(g[1] - u.y, g[0] - u.x); if (this.phase === 'setup') { sim.place(u, u.x, u.y, a); } else { sim.clear(u); u.face = a; } } this.mode = null; }
    else if (m === 'arty' || m === 'air') return this.aim(g);
    this.A.ui(540); this.refresh(); UI.hint(); UI.arty();
  },
  // 포격과 항공지원의 조준. 전장과 지도 어느 쪽을 눌러도 여기로 온다. g: 전장 좌표
  aim(g) {
    const sim = this.sim; if (!this.canOrder()) return; if (this.mode === 'arty') { const o = this.spotter(); if (o) { const b = sim.batt[this.art.b], A = ARTY[b.k]; if (sim.callArty(this.art.b, o.id, g[0], g[1], this.art.r, Math.max(3, Math.ceil(A.n_ * this.art.n)), this.art.smk && A.smoke)) { const ms = sim.missions[sim.missions.length - 1]; this.toast(TR`${A.n} 사격 요청. ${Math.round(ms.tn - sim.t)}초 뒤 ${ms.st === 2 ? TR('사격 개시') : TR('시사')}`); } } this.mode = null; }
    else if (Air.click(this, g)) this.mode = null;
    this.A.ui(540); this.refresh(); UI.hint(); UI.arty();
  },
  setTarget(u, e, g, m) {
    const sim = this.sim; if (e) { u.tf = { id: e.id, light: m === 'light' ? 1 : 0 }; return; } const d = sim.D(u); if (m === 'smoke' && !(u.smk > 0 && (d.mort || d.gun))) { this.toast(TR`${d.n}: 쏠 수 있는 연막탄이 없습니다`); return; }
    if (sim.losP(u, g[0], g[1]) < .04 && !d.mort) { this.toast(TR`${d.n}: 그 지점이 보이지 않습니다`); return; } u.tf = { x: g[0], y: g[1], light: m === 'light' ? 1 : 0, smoke: m === 'smoke' ? 1 : 0, los: 1 };
  },
  // 병력이 들어가기로 한 건물: [건물, 층]
  dest(u) { const o = u.orders[u.orders.length - 1], b = u.cls === 'inf' && u.st !== ST.RIDE && this.sim.map.bldAt(o ? o.x : u.x, o ? o.y : u.y); return b ? [b, o && o.f !== undefined ? o.f : u.f || 0] : null; },
  // 여럿을 한 건물에 넣을 때: 창이 남는 만큼은 모두 그 건물로, 나머지는 곁에 둔다
  fits(us, g) { const b = this.sim.map.bldAt(g[0], g[1]); if (!b || us.length < 2) return new Set(); let n = this.sim.map.wins(b).length; const S = new Set(); for (const u of us) if (u.cls === 'inf' && u.st !== ST.RIDE && (n -= this.sim.nOK(u)) >= 0) S.add(u.id); return S; },
  setFloor(us, f) { // f: 층 번호, -1 이면 층마다 나눈다
    const sim = this.sim; let i = 0; for (const u of us) { const d = this.dest(u); if (!d) continue; const b = d[0], k = f < 0 ? b.fl - 1 - i++ % b.fl : Math.min(f, b.fl - 1), o = u.orders[u.orders.length - 1]; if (this.phase === 'setup') sim.place(u, u.x, u.y, u.h, k); else if (o) o.f = k; else if (k !== u.f) sim.order(u, 'quick', u.x, u.y, { f: k }); }
    this.A.ui(500); this.refresh(); UI.floors(us);
  },
  moveTo(us, k, g, hit, fresh) {
    us = Flow.free(us); if (!us.length) return;
    if (Plt.asks(us, k)) return Plt.who(k, g, hit); us = Plt.move(us, k, g, fresh); if (!us.length) return; const fit = this.fits(us, g);
    if (k === 'storm' && !this.sim.map.bldAt(g[0], g[1])) { this.toast(TR('돌입할 건물을 클릭하세요')); return; }
    const sim = this.sim, cx = us.reduce((a, u) => a + sim.lastPt(u)[0], 0) / us.length, cy = us.reduce((a, u) => a + sim.lastPt(u)[1], 0) / us.length; let bad = 0;
    if (k === 'mount') { const c = hit; if (!c || c.s !== this.side || c.cls !== 'veh') { this.toast(TR('탑승할 아군 차량을 클릭하세요')); return; } for (const u of us) { if (!sim.canMount(u, c)) { this.toast(TR`${sim.D(u).n}: 이 차량에 탈 수 없습니다`); continue; } if (this.phase === 'setup' && dist2d(u.x, u.y, c.x, c.y) < 60) sim.mount(u, c, 1); else sim.order(u, 'mount', c.x, c.y, { tid: c.id }); } this.mode = null; return; }
    for (const u of us) { if (u.st === ST.RIDE) continue; if (fresh) sim.clear(u); const [lx, ly] = us.length > 1 && !fresh ? sim.lastPt(u) : [u.x, u.y], ox = us.length > 1 ? clamp(lx - cx, -70, 70) : 0, oy = us.length > 1 ? clamp(ly - cy, -70, 70) : 0; const kk = u.cls === 'veh' && k === 'slow' ? 'slow' : u.cls === 'gun' ? 'move' : k; const q = fit.has(u.id) || k === 'storm' && sim.canStorm(u) ? 0 : 1; if (!sim.order(u, kk, g[0] + ox * q, g[1] + oy * q)) bad++; }
    if (bad) this.toast(bad === us.length ? TR('갈 수 없는 곳이거나 움직일 수 없는 유닛입니다') : TR`${bad}개 유닛은 갈 수 없습니다`);
  },
  rclick(mx, my, ev) {
    if (this.mode) { UI.floors([]); Plt.q = Plt.then = null; if (this.mode === 'who') { this.mode = null; UI.card(); } this.mode = null; UI.cmds(); UI.hint(); return; } if (!this.canOrder()) return; let us = this.selU().filter(u => u.s === this.side); if (!us.length) return; const hit = this.unitAt(mx, my), g = this.R.pick(mx, my), sim = this.sim; if (!g) return;
    if (!(hit && hit.s !== this.side && this.v[hit.id].vis === 2)) { us = Flow.free(us); if (!us.length) return; }
    if (this.phase === 'setup') { const z = Commander.zone(sim, this.side); if (g[0] < z[0] || g[0] > z[1]) return this.toast(TR('배치 구역 밖입니다')); const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cy = us.reduce((a, u) => a + u.y, 0) / us.length; let bad = 0; const fit = this.fits(us, g); for (const u of us) { const q = fit.has(u.id) ? 0 : 1, x = clamp(g[0] + (u.x - cx) * q, z[0] + 2, z[1] - 2), y = clamp(g[1] + (u.y - cy) * q, 3, sim.map.H - 3); if (u.st === ST.RIDE || !sim.map.mv(sim.map.ci(x, y), sim.mvKind(u))) { bad++; continue; } sim.clear(u); sim.place(u, x, y); } if (bad) this.toast(TR('그 지형에는 둘 수 없습니다')); }
    else if (Plt.solo(us) && !(hit && hit.s === this.side && hit.cls === 'veh' && sim.paxCap(hit)) && !(sim.map.bldAt(g[0], g[1]) && this.held(sim.map.bldAt(g[0], g[1])))) return this.toast(TR('소대에 속한 분대는 따로 움직일 수 없습니다. 소대를 고르세요'));
    else if (hit && hit.s !== this.side && this.v[hit.id].vis === 2) for (const u of us) this.setTarget(u, hit, g, 'target'); else if (hit && hit.s === this.side && hit.cls === 'veh' && us.every(u => u.cls === 'inf') && sim.paxCap(hit)) this.moveTo(us, 'mount', g, hit);
    else { if (sim.bound) { const gb = sim.map.bldAt(g[0], g[1]), B = us.filter(u => Plt.b(u)), hot = gb && this.held(gb); if (B.length && hot && Plt.asks(us, 'storm')) return Plt.who('storm', g); if (B.length && !hot) { us = Plt.move(us, 'quick', g, !ev.shiftKey); if (!us.length) { this.A.ui(540); this.refresh(); UI.floors(this.selU(), mx, my, g); return; } } }
       const fit = this.fits(us, g), gb = sim.map.bldAt(g[0], g[1]), hot = gb && this.held(gb); for (const u of us) if (hot && sim.canStorm(u)) this.moveTo([u], 'storm', g, null, !ev.shiftKey); else this.moveTo([u], u.cls === 'veh' ? 'hunt' : 'quick', us.length > 1 && !fit.has(u.id) ? [g[0] + clamp(u.x - us[0].x, -60, 60), g[1] + clamp(u.y - us[0].y, -60, 60)] : g, null, !ev.shiftKey); }
    this.A.ui(540); this.refresh(); UI.floors(us, mx, my, g);
  },
  held(b) { const s = this.sim; return s.units.some(e => e.s !== this.side && e.cls === 'inf' && this.v[e.id].vis === 2 && s.alive(e) && s.map.bldAt(this.v[e.id].x, this.v[e.id].y) === b); }, // 적이 든 것을 보고 있는 건물
  cycle(d) { const us = this.sim.units.filter(u => u.s === this.side && this.sim.alive(u) && Plt.ids(u.id)[0] === u.id); if (!us.length) return; const i = us.findIndex(u => u.id === this.sel[0]), u = us[(i + d + us.length) % us.length]; this.select([u.id]); this.cam.x = u.x; this.cam.y = u.y; },
};

const Input = {
  bind(G) {
    const cv = $('#gl'); let dn = null, box = null, wz = 0; this.box = () => box;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => { G.A.init(); if (document.activeElement) document.activeElement.blur(); dn = { b: e.button, x: e.clientX, y: e.clientY, mv: 0, lx: e.clientX, ly: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { G.mouse = [e.clientX, e.clientY]; if (!dn || G.phase === 'demo') return; const dx = e.clientX - dn.lx, dy = e.clientY - dn.ly; dn.lx = e.clientX; dn.ly = e.clientY; dn.mv += Math.abs(dx) + Math.abs(dy); if (dn.mv < 6) return; const c = G.cam;
      if (dn.b === 2) { const q = 1 / Math.sqrt(c.zm || 1); c.go = null; c.yaw += dx * .005 * q; c.pitch = clamp(c.pitch + dy * .004 * q, .03, 1.5); } else if (dn.b === 1) { const v = c.dist * .0016 / (c.zm || 1); c.x += (-Math.sin(c.yaw) * -dx + Math.cos(c.yaw) * dy) * v; c.y += (Math.cos(c.yaw) * -dx + Math.sin(c.yaw) * dy) * v; G.follow = 0; } else if (!G.mode) box = [dn.x, dn.y, e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', e => { const d = dn, b = box; dn = null; box = null; if (!d || G.phase === 'demo') return; if (d.b === 0 && b) { const x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]); G.select(G.sim.units.filter(u => { const p = Overlay.pos[u.id]; return u.s === G.side && G.sim.alive(u) && p && p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1; }).map(u => u.id)); } else if (d.mv < 6) d.b === 0 ? G.click(e.clientX, e.clientY, e) : d.b === 2 && G.rclick(e.clientX, e.clientY, e); });
    cv.addEventListener('dblclick', e => { const u = G.unitAt(e.clientX, e.clientY); if (u && u.s === G.side && !G.mode) G.select(Plt.b(u) ? Plt.whole(u.g) : G.sim.groups[u.g].u.filter(i => G.sim.alive(G.sim.units[i]))); });
    cv.addEventListener('wheel', e => { e.preventDefault(); if (G.phase !== 'demo' && e.ctrlKey) { wz += e.deltaY; if (Math.abs(wz) > 40) { G.zoom(wz < 0 ? 1 : -1); wz = 0; } } else if (G.phase !== 'demo') { const c = G.cam, o = c.dist; c.go = null; c.dist = clamp(c.dist * Math.exp(e.deltaY * .0012), 7, G.sim.cfg.big ? 1700 : 900); if (c.dist < o) { const g = G.R.pick(e.clientX, e.clientY), k = 1 - c.dist / o; if (g && !G.follow) { c.x = lerp(c.x, g[0], k * .7); c.y = lerp(c.y, g[1], k * .7); } } } }, { passive: false });
    addEventListener('blur', () => { G.keys = {}; });
    addEventListener('keyup', e => { G.keys[e.code] = 0; });
    addEventListener('keydown', e => {
      if (/SELECT|INPUT/.test(e.target.tagName) && e.target.type !== 'range') return; if (e.key === 'F1') { e.preventDefault(); return UI.help(); } if (e.key === 'F2' && !$('#hud').hidden) { e.preventDefault(); if (!e.repeat) UI.hud(1); return; } if (!$('#modal').hidden) { if (e.key === 'Escape') { $('#modal').hidden = true; UI.bk = 0; } return; } if (G.phase === 'demo' || e.ctrlKey && e.code !== 'ControlLeft' || e.altKey) return; G.keys[e.code] = 1; if (e.repeat) return;
      if (e.code === 'Space') { e.preventDefault(); if (G.phase === 'play' || G.phase === 'rt') { G.paused = !G.paused; UI.turn(); } } else if (e.code === 'Enter') { e.preventDefault(); G.mode === 'coy' ? Plt.go() : G.go(); } else if (e.code === 'Escape') { if (G.mode === 'coy' || G.mode === 'who') Plt.stop(); else if (G.mode) { UI.floors([]); G.mode = null; UI.cmds(); UI.hint(); } else G.select([]); } else if (e.code === 'Tab') { e.preventDefault(); G.follow = G.follow ? 0 : 1; if (G.sel.length) G.toast(G.follow ? TR('카메라가 유닛을 따라갑니다') : TR('카메라 추적 해제'), 2); } else if (e.code === 'KeyN') UI.oob(1); else if (e.code === 'KeyJ') Plt.start(); else if (e.code === 'KeyI') Plt.free(); else if (e.code === 'KeyY') { G.R.noTree = G.R.noTree ? 0 : 1; G.toast(G.R.noTree ? TR('나뭇잎 숨김') : TR('나뭇잎 표시'), 2); } else if (e.key === ',' || e.key === '.') G.cycle(e.key === '.' ? 1 : -1);
      else if (e.code === 'KeyX' || e.code === 'KeyZ') G.zoom(e.code === 'KeyX' ? 1 : -1);
      else if (/^Digit[1-9]$/.test(e.code) && (e.shiftKey || !G.sel.length)) G.height(+e.code[5]);
      else { const k = e.code.replace(/^(Key|Digit)/, ''); for (const g of CMDS) for (const c of g[1]) if (c[2] === k && G.sel.length && G.canOrder()) UI.cmd(c[0]); }
    });
    $('#zm').onclick = e => { const b = e.target.closest('button'); if (b) { b.blur(); G.zoom(+b.dataset.z); } }; $('#zm').title = TR('배율 (Z, X)'); $('#oob').onclick = UI.oobClick; $('#card').onclick = e => Plt.tap(e); $('#card').onkeydown = e => { if (e.key === 'Enter' && e.target.closest('tr')) { e.stopPropagation(); Plt.tap(e); } }; $('#sup').addEventListener('click', e => { if (e.target.closest('h3')) Fire.fold(); }); $('#b-oob').innerHTML = `${TR('소대 목록')}<kbd> N</kbd>`; $('#b-oob').onclick = e => { e.currentTarget.blur(); UI.oob(1); }; $('#b-ui').title = TR('판을 모두 숨기거나 다시 펴기'); $('#b-ui').onclick = e => { e.currentTarget.blur(); UI.hud(1); }; UI.hud();
    // 지도: 끌면 그곳을 보고, 포격이나 항공지원을 정하는 중이면 누른 곳을 조준한다
    const mm = $('#mm'), at = e => { const r = mm.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1) * G.sim.map.W, clamp((e.clientY - r.top) / r.height, 0, 1) * G.sim.map.H]; }, aim = () => (G.mode === 'arty' || G.mode === 'air' || G.mode === 'coy') && G.canOrder(), jump = e => { if (!(e.buttons & 1)) return; [G.cam.x, G.cam.y] = at(e); G.follow = 0; };
    mm.addEventListener('pointerdown', e => { if (!aim()) return jump(e); if (e.button === 0) { if (G.mode === 'coy') return Plt.point(at(e)); G.aim(at(e)); if (!aim()) G.mmAt = null; } else if (e.button === 2) { Plt.q = null; G.mode = G.mmAt = null; Air.q.c = null; UI.cmds(); UI.hint(); } }); mm.addEventListener('pointermove', e => { G.mmAt = aim() ? at(e) : null; if (!G.mmAt) jump(e); }); mm.addEventListener('pointerleave', () => { G.mmAt = null; }); mm.addEventListener('contextmenu', e => e.preventDefault());
    $('#b-help').title = TR('도움말 (F1)'); for (const [i, n] of [['#b-help', TR('도움말')], ['#b-snd', TR('소리 켜짐')], ['#b-save', TR('저장')], ['#b-end', TR('전투 종료')]]) $(i).textContent = n; $('#b-help').onclick = () => UI.help(); $('#b-snd').onclick = e => { G.A.init(); e.target.textContent = G.A.toggle() ? TR('소리 켜짐') : TR('소리 꺼짐'); }; $('#b-save').onclick = () => { if (G.phase === 'play' || G.phase === 'calc') return G.toast(TR('턴 재생이 끝난 뒤 저장할 수 있습니다')); G.toast(G.autosave() ? TR('저장했습니다. 메뉴의 이어하기로 불러옵니다.') : TR('저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.')); }; $('#b-end').onclick = () => UI.endAsk(); $('#b-rng').textContent = TR('표적 새로 세우기'); $('#b-rng').onclick = e => { e.target.blur(); G.rangeUp(); };
  },
};
Game.init();
