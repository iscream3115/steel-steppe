'use strict';
// 결정론적 전투 시뮬레이션 (0.1초 틱). 렌더러/UI 와 완전히 분리되어 node 에서도 실행된다.
const DT = .1, TURN = 60;
const ST = { OK: 0, PIN: 1, PANIC: 2, BROKEN: 3, SURR: 4, KO: 5, BURN: 6, BAIL: 7, OFF: 8, RIDE: 9, DEAD: 10, GONE: 11 };
const ST_N = [TR('양호'), TR('제압됨'), TR('공황'), TR('패주'), TR('항복'), TR('격파'), TR('격파·화재'), TR('유기'), TR('증원 대기'), TR('탑승 중'), TR('전멸'), TR('이탈')];
const POSE = { STAND: 0, RUN: 1, KNEEL: 2, PRONE: 3, DEAD: 4, WALK: 5, CRAWL: 6, READY: 7, AIMST: 8, HOLE: 9, HOLED: 10, WIN: 11, WLIE: 12, WSIT: 13, WCR: 14, WCL: 15, RIDE: 16, CLIMB: 17, JUMP: 18, CROSS: 19, SEAT: 20, CUT: 40, PROBE: 41, CHARGE: 42, HIDDEN: -1, DUG: -2 };
// CROSS: 철조망을 넘는 중. CUT, PROBE, CHARGE: 끊기, 지뢰 찾기, 폭약 놓기. m.p에는 쓰지 않고 snapshot()이 화면에만 준다
const US = 19, MS = 6;
const DROP = { calm: 20, at: [.3, 1.1], stay: 3.5, crawl: [30, 18] }; // crawl: 이동하던 분대가 기기 시작하고 다시 일어나는 supp. 첫 사격에 엎드리기: 이만큼 조용했으면 다시 놀란다, 병사마다 걸리는 시간, 엎드려 있는 시간(초)
const LIGHT = .3; // 근접전에서 맞은 병사 가운데 경상의 비율
// 탄이 몸에 닿았을 때의 굴림. 그림에 없는 작은 땅의 굴곡과 장구류 때문에 스치고 끝날 확률: 엎드려 가만히 있으면 높고, 서서 움직이면 낮다
const GRAZE = { prone: .44, low: .34, up: .25, crawl: .35, move: .23 }, GDOWN = .08, GLIGHT = .31, FLOW = .17, FMID = .5; // GDOWN: 사격에 눌린 병사가 몸을 더 낮춘 몫. FLOW, FMID: 엎드리거나 앉은 병사가 파편에 드러나는 정도. GLIGHT: 경상이 될 확률. 나머지는 전투불능
// 자세별로 드러나는 몸: [반폭, 아래, 위, 총구 높이] (m)
const MBODY = [[.24, 0, 1.72, 1.4], [.25, 0, 1.6, 1.2], [.25, 0, 1.12, 1.05], [.26, 0, .34, .3], null, [.24, 0, 1.7, 1.25], [.27, 0, .42, .3], [.25, 0, 1.2, 1.05], [.24, 0, 1.72, 1.42], [.2, 0, .42, .3], [.16, 0, .1, .2], [.23, .9, 1.65, 1.35], null, null, null, [.26, 0, 1, 1], [.25, -.2, .92, .75], [.25, 0, 1.6, 1.3], [.25, 0, 1.4, 1.2]];
// 자세별 눈높이와 눈에 띄는 정도
const EYE = [1.6, 1.5, 1.05, .45, 0, 1.6, .45, 1.05, 1.6, .55, .35, 1.45, 0, 0, 0, .9], SHOW = [1.7, 1.6, 1, .4, 0, 1.6, .5, 1, 1.6, .45, .06, .8, 0, 0, 0, 1];
// 움직임이 눈을 끄는 정도. 멈춘 것은 처음 20초 동안 점점 배경에 묻힌다 (양쪽 모두 같다)
const LK_N = { radio: TR('무전'), voice: TR('육성'), sign: TR('수신호'), run: TR('전령') };
const MOTION = (v, still) => v > 3 ? 3.6 : v > 1.6 ? 2.7 : v > .8 ? 1.6 : v > .1 ? .85 : lerp(.5, .24, clamp(still / 20, 0, 1));
// 식별: 관측이 쌓이면 q 가 오른다. ID1 부터 종류, 1 이상이면 정확한 정체. 소리: 1 총성, 2 포성, 3 엔진음
const ID1 = .35, SND_N = ['', TR('총성'), TR('포성'), TR('엔진음')];
// 정체를 확신하기 전에 무엇으로 보이는가. 크기와 시기가 비슷한 다른 차종으로 잘못 볼 수 있다
const lookAs = (u, e, y) => { const d = UNITS[e.k]; if (e.cls !== 'veh' || !d.hf) return e.k; const C = Object.keys(UNITS).filter(k => { const q = UNITS[k]; return k !== e.k && q.s === d.s && q.cls === 'veh' && q.hf && (q.kind === 'tank') === (d.kind === 'tank') && (q.kind === 'spg') === (d.kind === 'spg') && q.y && y >= q.y[0] && y <= q.y[1] && Math.abs(q.dim[0] - d.dim[0]) < 1.3; }), h = hash2(u, e.id * 7 + 3, 5); if (!C.length || h < .55) return e.k; if (C.includes('tiger') && h > .72) return 'tiger'; return C[Math.floor((h - .55) / .45 * C.length) % C.length]; }; // 소련군은 4호 전차도 곧잘 티거로 보고했다
// 차량 관측: [해치를 열었을 때, 닫고 정면, 닫고 옆]. 큐폴라가 있고 전차장이 지휘에만 전념하면 닫아도 잘 본다
const OPT = { mid: [.95, .5, .28] }; for (const k of ['pz3j', 'pz3m', 'pz4f1', 'pz4g', 'pz4h', 'tiger', 'panther', 'tiger2', 'stug3g']) OPT[k] = [1.05, .62, .42]; for (const k of ['t26', 'bt7', 't60', 't70', 't34a', 't34b', 'kv1', 'kv2', 'hetzer']) OPT[k] = [.8, .42, .14];
const GPART = { shield: [TR('방패 파손'), TR('방패')], sight: [TR('조준기 파손'), TR('조준기')], recoil: [TR('주퇴기 파손'), TR('포미')], gear: [TR('포가 손상'), TR('포가')], wheel: [TR('바퀴 파손'), TR('바퀴')], tube: [TR('포신 파손'), TR('포신')] };
// 차체 기관총의 좌우 사격각 (rad). 동축기관총은 주포가 향한 곳만 쏜다. ROOF: 포탑 없는 차량의 지붕 기관총
const BOW = { pz38t: .26, pz35t: .26, pz3j: .26, pz3m: .26, pz4f1: .26, pz4g: .26, pz4h: .26, tiger: .26, panther: .26, tiger2: .26, jagdpanther: .26, t34a: .21, t34b: .21, t3485: .21, kv1: .26, kv2: .26, m4a2: .4 }, ROOF = { stug3g: .45, marder: .45, hetzer: 9 }, MGLIM = { ht: .45, car: 1.2 };
// 거리에 따른 사격 방식: [거리(m), 한 번에 쏘는 발수(기본의 배수), 쏘는 간격(기본의 배수)]. 가까우면 길게 자주, 멀면 끊어서 드물게
const CAD = {
  mg: [[40, 1.8, .45], [120, 1.35, .7], [250, .95, .95], [450, .6, 1.55], [700, .45, 2.1]],
  smg: [[12, 1.8, .35], [30, 1.5, .45], [60, 1.25, .55], [100, 1, .7], [130, .6, .95], [160, .3, 1.15]],
  semi: [[25, 1.7, .55], [80, 1, .8], [180, .55, .85], [450, .5, 1.35]],
  bolt: [[30, 1, .68], [100, 1, .85], [220, 1, 1.05], [500, 1, 1.6]],
};
const cadOf = w => w.b === 1 ? 'bolt' : !w.rpm ? 'semi' : /^(mg|dp|maxim)/.test(w.snd) && w.snd !== 'mp40' ? 'mg' : 'smg', CADH = { mg: 170, smg: 47, semi: 150, bolt: 165 }; // CADH: 표의 거리가 기준으로 삼은 총의 half
// 탄 퍼짐의 표준편차 (1/1000 라디안: 100m 에서 10cm). 정규병이 멈춰서 침착하게 겨눴을 때의 값이다
const MIL = { k98: 2.1, mosin: 2.2, g43: 2.4, svt: 2.5, k98s: .8, pu: .8, stg: 3, mp40: 4.5, ppsh: 4.8, ppd: 4.8, p38: 8, tt33: 8, mg34: 2.6, mg42: 2.7, dp28: 2.7, hmg34: 1.9, hmg42: 2, maxim: 2, mgv: 4.2, dt: 4.2 };
const BIPOD = { mg34: 1.6, mg42: 1.6, dp28: .6 }; // 양각대 기관총의 탄이 100m 너머에서 길게 쏠수록 더 퍼지는 정도. 삼각대와 차재 기관총에는 없다
const HASTY = 3.2; // 급히 쏘거나 총격을 받으며 쏠 때 탄이 더 퍼지는 정도 (steady 참고)
const CRAWL_V = .85; // 엎드려 기는 속도 한계 (m/s)
const MOVE = {
  move: { n: TR('이동'), inf: 1.35, veh: .4 }, quick: { n: TR('급속이동'), inf: 2.5, veh: .7 }, fast: { n: TR('질주'), inf: 4.1, veh: 1 },
  slow: { n: TR('포복'), inf: .5, veh: .15 }, hunt: { n: TR('수색전진'), inf: 1.05, veh: .35 }, rev: { n: TR('후진'), inf: 1.2, veh: .3 }, storm: { n: TR('돌입'), inf: 2.5, veh: .35 }, mount: { n: TR('탑승'), inf: 2.2, veh: .5 }, breach: { n: TR('길 내기'), inf: 1.35, veh: .4 },
};

// 거치 화기를 겨누기: [받침 위에서 도는 각, 그 빠르기 °/s, 받침째 옮기는 빠르기 °/s, 겨눈 것으로 치는 오차]
const HAND = 2.5, HLAY = d => d.mort ? d.men.length > 4 ? [5, 8, 20, .02] : [5, 8, 40, .02] : [22, 60, d.men[0] === 'maxim' ? 32 : 40, .035];
const EMPF = { m50g: .75, m50s: .75, m81: .75, m82: .75, mg: .46 }; // 사수 앞으로 놓이는 거리(m)
class Sim {
  constructor(cfg) {
    this.cfg = cfg = Object.assign({ mg: 3 }, cfg); this.map = new GameMap(cfg); // mg: 지도 생성 판. 예전 저장 파일은 1이나 2 for (const b of this.map.bld) this.map.wins(b);
    this.rng = new RNG((cfg.seed * 31 + (cfg.rs || 1) * 977) >>> 0);
    this.t = 0; this.tick = 0; this.started = false; this.over = null;
    this.units = []; this.groups = []; this.batt = []; this.missions = []; this.wing = []; this.sky = []; this.proj = []; this.smokes = []; this.craters = []; this.fell = []; this.events = [];
    this.wx = WEATHER[cfg.weather] || WEATHER.clear;
    this.ground = cfg.season === 'winter' ? 'snow' : (cfg.mud !== undefined ? cfg.mud >= .5 : cfg.season === 'autumn' || cfg.season === 'spring' || this.wx.rain) ? 'mud' : 'dry';
    this.known = [{}, {}]; this.msgs = []; this.mcount = 0;
    this.def = cfg.type === 'attack' ? 1 - cfg.att : -1; this.rg = cfg.range ? this.def : -1; // rg: 사격장에서 표적이 된 쪽 (js/range.js)
    this.objs = this.map.objs.map(o => Object.assign({ own: this.def }, o));
    if (cfg.order) this.muster(cfg.order); // 작전에서 넘어온 명단 (js/order.js)
    for (const s of [0, 1]) {
      for (const f of cfg.f[s]) Array.isArray(f) ? this.addForm(s, f[0], f[1], f[2]) : this.addForm(s, f, 0);
      for (const a of cfg.a[s]) this.batt.push({ s, k: a, left: ARTY[a].n_, busy: 0 }); for (const k of cfg.p ? cfg.p[s] : []) { const w = this.wing.find(q => q.s === s && q.k === k); w ? w.left++ : this.wing.push({ s, k, left: 1, busy: 0 }); } // 항공지원 (js/air.js)
    }
    { const L = cfg.order ? cfg.order.obs : cfg.obs; if (L && L.length) this.obsInit(L); if (cfg.order) this.wksInit(cfg.order); } // 방어 시설 (js/obs.js), 거점의 모양 (js/works.js)
    this.value = [0, 1].map(s => this.units.filter(u => u.s === s && !this.fixed(u)).reduce((a, u) => a + this.worth(u), 0));
  }
  worth(u) { return UNITS[u.k].c * (u.f0 || 1); } // f0: 정원에 못 미친 채 시작한 부대의 몫
  addForm(s, key, arr, ay) {
    const gi = this.groups.length, g = { s, n: F[key].n, key, u: [], arr, ay };
    this.groups.push(g);
    for (const k of F[key].u) {
      const d = UNITS[k], xp = clamp((this.cfg.xp ? this.cfg.xp[s] : 2) + (d.xp || 0) + (this.rng.chance(.18) ? 1 : this.rng.chance(.18) ? -1 : 0), 0, 4); this.addUnit(s, k, gi, xp, arr);
    }
  }
  // ro: 작전의 명단 { men: [[번호, 무기]], crew, ammo }. 없으면 정원대로
  addUnit(s, k, gi, xp, arr, ro) {
      const d = UNITS[k], id = this.units.length, A = ro ? Math.min(ro.ammo, d.cls === 'inf' ? 1.5 : 1) : 1, W = ro && ro.men ? ro.men.map(m => m[1]) : d.men, am = v => A === 1 ? v : Math.round(v * A), g = this.groups[gi];
      const u = { id, s, k, g: gi, cls: d.cls, xp, x: 0, y: 0, h: s === GE ? 0 : Math.PI, tur: 0, spd: 0, st: arr ? ST.OFF : ST.OK, arr,
        supp: 0, mor: 100, fat: 0, hitT: -99, shotT: -99, recT: -99, dep: 1, orders: [], delay: 0, tf: null, arc: null, hide: 0, face: null,
        spots: {}, vt: -1, it: -1, rl: 0, aim: 0, shots: 0, atT: 0, atCd: 0, c2: 1, car: -1, pax: [], ki: 0, kv: 0, mi: 0,
        ap: 0, he: 0, smk: d.smk || 0, gren: am(d.gren || 0), sat: am(d.sat || 0), atg: am(d.atg || 0), faust: 0, sa: 0, immob: 0, gunOut: 0, cm: 0, crew: 0, holdT: 0 };
      if (d.cls === 'veh') { u.crew = ro ? ro.crew : d.crew; u.men = []; u.ap = am(d.ap || 0); u.he = am(d.he || 0); u.sa = am(d.mgs || !d.gun ? 3200 : 0); }
      else {
        u.men = W.map(w => !ro && w === 'ppsh' && this.cfg.y < 41.85 ? 'ppd' : w).map((w, i) => ({ w, ok: 1, x: 0, y: 0, cd: this.rng.range(0, 3), p: 0, mag: SA[w].mag }));
        u.sa = am(W.reduce((a, w) => a + ({ k98: 60, mosin: 60, k98s: 60, pu: 60, p38: 16, tt33: 16, g43: 90, svt: 90, mp40: 192, ppsh: 284, ppd: 284, stg: 210 }[w] || 1000), 0));
        u.ap = am(d.ap || 0); u.he = am(d.he || 0); u.mi = this.mcount; this.mcount += u.men.length;
        if (d.faust && this.cfg.y >= d.faust[0]) u.faust = d.faust[1];
      }
      u.sa0 = u.sa; u.ap0 = u.ap; u.he0 = u.he; if (ro) { u.am = ro.ammo; u.gr0 = u.gren; if (ro.men) { ro.men.forEach((m, i) => { u.men[i].no = m[0]; }); u.f0 = Math.min(1, W.length / d.men.length); } }
      this.units.push(u); g.u.push(id); return u;
  }
  // ---- 조회
  D(u) { return UNITS[u.k]; }
  alive(u) { return u.st < ST.SURR; }
  active(u) { return u.st < ST.SURR || u.st === ST.RIDE; }
  nOK(u) { let n = 0; for (const m of u.men) n += m.ok; return n; }
  floor(u) { if (u.cls === 'veh' || !u.men) return 0; const b = this.map.bldAt(u.x, u.y); if (!b) return 0; const m = u.men.find(q => q.ok); return m ? m.z || 0 : 0; }
  // 이 건물에서 창이 남는 층. 높은 층부터 채운다. 박격포는 1층
  load(b, f, u) { let n = 0; for (const e of this.units) { if (e === u || e.s !== u.s || e.cls !== 'inf' || !this.alive(e)) continue; const o = e.orders[e.orders.length - 1], [x, y] = o ? [o.x, o.y] : [e.x, e.y]; if (this.map.bldAt(x, y) === b && (o && o.f !== undefined ? o.f : e.f || 0) === f) n += this.nOK(e); } return n; }
  room(b, f, u) { return this.map.wins(b).filter(w => w.f === f).length - this.load(b, f, u); }
  pickF(u, b) { if (this.D(u).mort) return 0; const n = Math.min(this.nOK(u), 6); let r = 0, bs = -1e9; for (let f = b.fl - 1; f >= 0; f--) { const q = this.room(b, f, u); if (q >= n) return f; if (q > bs) { bs = q; r = f; } } return r; }
  eyeZ(u) { const d = this.D(u); return this.map.hAt(u.x, u.y) + (u.cls === 'veh' ? d.dim[2] * .95 : this.floor(u) + (u.supp > 45 || u.hide ? 1 : 1.5)); }
  midZ(u) { const d = this.D(u); return this.map.hAt(u.x, u.y) + (u.cls === 'veh' ? d.dim[2] * .8 : this.floor(u) + .9); }
  actSmokes() { // k: 'd' 폭발 먼지 (금방 생겨 곧 가라앉는다), 'f' 불타는 차량의 연기, 없으면 연막
    if (this._sm) return this._sm; this.smokes = this.smokes.filter(s => this.t < s.t0 + s.life);
    return this._sm = this.smokes.filter(s => this.t >= s.t0).map(s => { const a = this.t - s.t0; return s.k ? { x: s.x, y: s.y, r: s.r, o: s.o * smooth(0, s.k === 'f' ? 8 : .4, a) * (1 - smooth(s.life * .5, s.life, a)), h: s.k === 'f' ? 12 : s.r * 1.3 } : { x: s.x, y: s.y, r: s.r * smooth(0, 9, a) * (1 - .6 * smooth(s.life * .7, s.life, a)), o: 1, h: 9 }; });
  }
  haze(k, x, y, r, life, o) { this.smokes.push({ k, x, y, r, life, o, t0: this.t }); }
  losU(a, b) { return this.see(a.x, a.y, this.eyeZ(a), b.x, b.y, this.midZ(b), a.id, b.id, 1); }
  losP(a, x, y, h = .5) { const b = this.map.bldAt(x, y); return this.see(a.x, a.y, this.eyeZ(a), x, y, this.map.hAt(x, y) + (b ? b.fl * 1.5 : h), a.id, -1); }
  range(u) { const d = this.D(u); return d.gun && !u.wk ? GUN[d.gun].rng : d.mort ? MORT[d.mort].rng : Math.max(...(u.cls === 'veh' ? [this.vmg(u)] : d.men).map(w => SA[w].rng)); }
  vmg(u) { return u.s === GE ? 'mgv' : 'dt'; }
  homeX(s) { return s === GE ? 0 : this.map.W; }
  ev(k, o) { o.k = k; o.t = this.t; this.events.push(o); return o; }
  txt(u, s, c) { this.ev('txt', { u: u.id, s, c: c || 0 }); }

  // ---- 명령
  lastPt(u) { const o = u.orders[u.orders.length - 1]; return o ? [o.x, o.y] : [u.x, u.y]; }
  mvKind(u) { return u.cls !== 'veh' ? (u.cls === 'gun' ? 'trk' : 'inf') : this.D(u).kind === 'car' ? 'whl' : 'trk'; }
  order(u, k, x, y, o = {}) {
    if (!this.alive(u) || u.st < ST.PANIC && this.fixed(u)) return false; if (k === 'storm') { const r = this.orderStorm(u, x, y, o); if (r && this.pltOn()) u.sb = 1; return r; } if (k === 'breach' && !o.go) return this.orderBreach(u, x, y, o); // sb: 돌입한 분대는 소대에서 떨어진다 (js/platoon.js)
    const d = this.D(u);
    if (d.mv === 0 && !u.wk || (u.cls === 'veh' && u.immob)) return false;
    x = clamp(x, 3, this.map.W - 3); y = clamp(y, 3, this.map.H - 3);
    const [px, py] = this.lastPt(u), path = this.wksPath(u, px, py, x, y, this.obsPath(u, px, py, o.path || this.map.path(px, py, x, y, this.mvKind(u), this.obsRisk(u, o.risk))));
    if (!path) return false;
    const e = path[path.length - 1];
    if (!u.orders.length && u.spd < .1) u.delay = this.started ? (u.c2 ? 1.5 : 5) + (4 - u.xp) * (u.c2 ? .8 : 1.8) + this.rng.range(0, 2) : 0;
    u.orders.push({ k, x: e[0], y: e[1], path, i: 0, f: u.cls === 'inf' && this.map.bldAt(e[0], e[1]) ? o.f ?? this.pickF(u, this.map.bldAt(e[0], e[1])) : undefined, wait: o.wait || 0, tid: o.tid === undefined ? -1 : o.tid });
    u.face = null; u.hide = 0;
    return true;
  }
  clear(u) { u.orders = []; u.delay = 0; u.holdT = 0; }
  place(u, x, y, h, f) {
    const bl = u.cls === 'inf' && this.map.bldAt(x, y); u.f = bl ? f ?? this.pickF(u, bl) : 0;
    u.x = x; u.y = y; if (h !== undefined) u.h = h; u.tur = 0;
    u.trl = []; delete u.as; u.gs = 0; if (u.men.length) { this.settle(u); for (const m of u.men) { m.x = m.gx; m.y = m.gy; m.z = bl ? u.f * 3 : 0; delete m.tr; delete m.dr; m.h = u.h; m.v = 0; } }
  }
  start() {
    this.started = true; this.holes = []; if (this.obs) this.obsLay(); if (this.works) this.wksLay(); if (this.obs) this.obsWatch();
    for (const u of this.units) if (u.s === this.def && u.cls === 'inf' && u.rk !== 'open' && this.alive(u) && u.st !== ST.RIDE && ![T.BLDG, T.WATER, T.BRIDGE, T.PAVED, T.DITCH, T.RAIL].includes(this.map.type(u.x, u.y))) for (const m of u.men) if (!m.cv || m.cv < (this.works ? 1 : .7)) { this.holes.push([+m.gx.toFixed(2), +m.gy.toFixed(2), this.map.ci(u.x, u.y), +u.h.toFixed(2)]); m.cv = 1; }
    for (const u of this.units) if (u.s === this.def && u.cls !== 'veh' && u.rk !== 'open' && this.alive(u) && this.map.type(u.x, u.y) !== T.BLDG) this.map.fort[this.map.ci(u.x, u.y)] = 1;
    if (this.rg >= 0) this.rangeStart();
  }

  // ---- 메인 스텝
  step() {
    this.t = +(this.t + DT).toFixed(2); this.tick++; this._sm = this._vb = this._mg = this._ob = null;
    const tk = this.tick;
    if (this.w0 && tk % 100 === 0) this.waves();
    for (const u of this.units) {
      if (u.st === ST.OFF && this.t >= (u.arr - 1) * TURN) this.arrive(u);
      if (u.st === ST.RIDE) { this.rideOn(u); continue; } if (u.bd) this.boardStep(u);
      if (!this.alive(u)) continue; if (u.s === this.rg) { this.rangeStep(u); continue; }
      this.updState(u);
      if ((tk + u.id) % 10 === 0) this.spot(u);
      if ((tk + u.id) % 5 === 0) this.pickTargets(u);
      const ob = this.obs && this.obsNear(u.x, u.y) ? [u.x, u.y, ...u.men.flatMap(m => [m.x, m.y])] : null; this.move(u); if (ob) { this.obsUnit(u, ob[0], ob[1]); if (!this.alive(u)) continue; }
      if (u.spd > .1) u.mvT = this.t; if (u.men.length) { this.moveMen(u); if (ob) { this.obsMen(u, ob.slice(2)); if (!this.alive(u)) continue; } this.cqb(u); this.dropNade(u); if (!this.alive(u)) continue; if (this.works) { this.wksMen(u); if ((tk + u.id) % 5 === 0) this.wksHide(u); } }
      if (!u.bd) this.fire(u);
    }
    this.updProj(); this.updArty(); this.updAir();
    if (tk % 20 === 0) this.updC2(); if (tk % 10 === 0 && this.pltOn()) this.pltTick();
    if (tk % 5 === 0) this.updKnown(); if (this.obs && tk % 20 === 0) { this.obsLook(); if (tk % 100 === 0) this.obsWatch(); }
    if (tk % 10 === 0) this.rg >= 0 ? this.rangeFill() : this.updObjs();
  }
  arrive(u) {
    const g = this.groups[u.g], i = g.u.indexOf(u.id); let y = this.map.H / 2 + (i - g.u.length / 2) * 14;
    const x = u.s === GE ? 6 + (i % 2) * 8 : this.map.W - 6 - (i % 2) * 8;
    const r = this.map.roads[0].pts, p = u.s === GE ? r[1] : r[r.length - 2]; y = clamp(p[1] + (i - g.u.length / 2) * 13, 8, this.map.H - 8);
    const B = this.outs(u.s); if (B && !B.length && !g.rsv) { // 포위된 수비대의 뒤 물결은 목표 곁에서 나온다
      const o = this.objs[0], M = this.map, k = this.mvKind(u); for (let q = 0; q < 160; q++) { const a = (q + u.id) * 2.4, d = 12 + q * .6, X = clamp(o.x + Math.cos(a) * d, 8, M.W - 8), Y = clamp(o.y + Math.sin(a) * d, 8, M.H - 8); if (q < 159 && (!M.mv(M.ci(X, Y), k) || this.units.some(f => f !== u && this.alive(f) && dist2d(f.x, f.y, X, Y) < 9))) continue; u.st = ST.OK; this.place(u, X, Y, u.s === GE ? 0 : Math.PI); return; }
    }
    if (g.pos) { const [ax, e] = B && !g.rsv ? B[0] : this.side(g), M = this.map, k = this.mvKind(u), c = g.pos[1 - ax]; for (let q = 0; q < 40; q++) { const a = clamp(c + (i - g.u.length / 2) * 14 + (q & 1 ? -1 : 1) * q * 8, 8, (ax ? M.W : M.H) - 8), b = (ax ? M.H : M.W) * e + (e ? -1 : 1) * (6 + (i % 2) * 8), X = ax ? a : b, Y = ax ? b : a; if (q < 39 && !M.mv(M.ci(X, Y), k)) continue; u.st = ST.OK; this.place(u, X, Y, u.s === GE ? 0 : Math.PI); break; } return; }
    if (g.ay) { let q = 0, X = x; y = clamp(this.map.H * g.ay + (i - g.u.length / 2) * 14, 8, this.map.H - 8); while (q++ < 12 && !this.map.mv(this.map.ci(X, y), this.mvKind(u))) y = clamp(y + 8, 8, this.map.H - 8); }
    u.st = ST.OK; this.place(u, x, y); if (i === 0) this.ev('msg', { s: u.s, m: TR`증원 도착: ${g.n}` });
  }
  // 해치. hw: 열어 두라는 명령, ht: 지금 열려 있는가. 위험하면 스스로 닫고 조용해지면 다시 연다
  hatch(u) { const d = this.D(u); if (u.cls !== 'veh' || d.open || d.kind === 'ht') return; const ok = u.hw !== 0 && !u.cmd && u.supp < 22 && this.t - (u.hsT ?? -99) > 14; if (ok !== !!u.ht) u.ht = ok ? 1 : 0; }
  hatchHit(u, why) { u.ht = 0; u.cmd = 1; u.crew--; u.mor -= 15; this.addSupp(u, 25); this.txt(u, TR`전차장 ${why}`, 2); if (u.crew < 1) this.bail(u); }
  updState(u) {
    if (this.tick % 5 === u.id % 5) this.hatch(u);
    const q = this.t - u.hitT;
    { const v = (q > 1.5 ? 1 : u.men.length ? this.lull(u) : 0) * DT * (2 + u.xp * .8 + (u.c2 ? 1.2 : 0)) * (u.st === ST.PANIC ? .8 : 1); if (u.men.length) this.settleDown(u, v); u.supp = Math.max(0, u.supp - v); }
    u.supp = Math.min(u.supp, 110);
    if (u.spd < 1.5 && u.men.length) this.tire(u, -VIGOR.rest);
    if (u.cls === 'veh') { if (u.supp > 95 && u.mor < 45 && this.rng.chance(.01)) this.bail(u); return; }
    // 버티는 시간: 쏟아지는 사격이 이어지면 쌓이고, 뜸해지면 가라앉는다. 엄폐와 지휘관, 경험이 견디게 한다
    const cov = this.covU(u), n = this.nOK(u), hold = this.nerve(u);
    if (u.supp > 74 && q < 6) u.sn = (u.sn || 0) + DT * (u.c2 ? .85 : 1.25) * (1.25 - cov * .7) * (1 + (1 - n / u.men.length) * 1.4) * (u.supp > 95 ? 1.35 : 1); else if (u.sn > 0) u.sn = Math.max(0, u.sn - DT * (u.supp < 40 ? 1.6 : .5));
    if (u.st < ST.BROKEN && u.mor < 26 && u.sn > hold * .6 && this.rng.chance(DT * .06)) { u.st = ST.BROKEN; u.orders = []; this.txt(u, TR('패주!'), 3); this.flee(u, 120); }
    if (u.st === ST.OK && u.supp > 62 + u.xp * 3) u.st = ST.PIN;
    else if (u.st === ST.PIN) {
      if (u.supp < 38) u.st = ST.OK;
      else if (u.supp > 80 && u.sn > hold && this.rng.chance(DT * .05 * (1.7 - u.xp * .25) * (1.7 - u.mor / 100))) { u.st = ST.PANIC; u.orders = []; this.txt(u, TR('공황!'), 3); this.flee(u, 60); }
    } else if (u.st === ST.PANIC && u.supp < 25 && !u.orders.length) u.st = ST.OK;
    if (u.cls === 'gun' && (u.st === ST.BROKEN || u.st === ST.PANIC && u.supp > 70 && this.rng.chance(.004)) && !u.gunOut) this.gunKill(u, -1, 1);
    if (u.st === ST.BROKEN || u.st === ST.PANIC) {
      if (this.tick % 20 === u.id % 20) {
        const e = this.nearEnemy(u, 32);
        if (e && this.rng.chance(.22) && !this.units.some(f => f.s === u.s && f !== u && this.alive(f) && f.st < 2 && dist2d(f.x, f.y, u.x, u.y) < 45)) { u.st = ST.SURR; u.orders = []; this.txt(u, TR('항복'), 3); return; }
        if (u.st === ST.BROKEN && !u.orders.length) this.flee(u, 120);
      }
      if (u.st === ST.BROKEN && this.gone(u)) { u.st = ST.GONE; this.txt(u, TR('전장 이탈'), 3); }
    }
    if (u.st === ST.OK && u.supp > 20 && !u.orders.length && (this.tick + u.id) % 20 === 0 && u.cls === 'inf' && cov < .15 && !u.hide && !u.men.some(m => m.ok && m.cv === 1)) this.seekCover(u, 18);
  }
  nerve(u) { return (38 + u.xp * 17) * (.55 + .45 * clamp(u.mor, 0, 100) / 100); } // 사격이 쏟아지는 속에서 버티는 시간 (초)
  nearEnemy(u, r) { let b = null, bd = r; for (const e of this.units) if (e.s !== u.s && this.alive(e) && e.st < 2) { const d = dist2d(e.x, e.y, u.x, u.y); if (d < bd) { bd = d; b = e; } } return b; }
  flee(u, D) {
    if (u.cls === 'gun' || u.s === this.rg) return; if (this.works && u.st === ST.PANIC && u.tn && !this.wksFoe(u)) return; // 참호 안의 겁먹은 분대는 포탄 속으로 뛰어나가지 않고 웅크린다
    const f = this.refuge(u, D); if (f) { this.order(u, 'fast', f[0], f[1]); u.delay = 0; return; }
    const hx = this.homeX(u.s) ? 1 : -1; let bx = u.x + hx * D, by = u.y, bs = -1;
    for (let i = 0; i < 10; i++) { const x = clamp(u.x + hx * D * this.rng.range(.4, 1.1), 2, this.map.W - 2), y = clamp(u.y + this.rng.range(-D, D) * .6, 4, this.map.H - 4), s = this.map.cover(x, y) + this.rng.range(0, .1); if (this.map.type(x, y) !== T.WATER && s > bs) { bs = s; bx = x; by = y; } }
    this.order(u, 'fast', bx, by); u.delay = 0;
  }
  seekCover(u, R) {
    if (u.s === this.rg) return;
    let b = null, bs = this.map.cover(u.x, u.y) + .12;
    for (let i = 0; i < 14; i++) { const a = this.rng.range(0, TAU), r = this.rng.range(6, R), x = u.x + Math.cos(a) * r, y = u.y + Math.sin(a) * r; if (x < 4 || y < 4 || x > this.map.W - 4 || y > this.map.H - 4 || !this.map.mv(this.map.ci(x, y), 'inf')) continue; const s = this.map.cover(x, y) - r * .004; if (s > bs) { bs = s; b = [x, y]; } }
    if (b) { this.order(u, 'quick', b[0], b[1]); u.delay = .5; }
  }
  // ct: 조용하다가 처음 사격을 받은 때. 병사들은 명령을 기다리지 않고 저마다 엎드린다
  // W: 병사마다의 몫 (js/body.js)
  addSupp(u, v, W) { if (this.t - u.hitT > DROP.calm && u.men.length) u.ct = this.t; v *= (1.35 - u.xp * .15) * (u.sh === undefined ? 1 : this.wksOut(u)); if (u.men.length) this.jolt(u, v, W); u.supp += v; u.hitT = this.t; }
  dropping(u) { const o = u.orders[0]; return u.ct !== undefined && this.t - u.ct < DROP.stay + 2 && u.cls === 'inf' && !u.as && !u.bd && !(o && (o.k === 'fast' || o.k === 'storm' || o.k === 'mount')); } // 질주와 돌입은 멈추지 않는다
  // 맞은 자리를 적어 둔다: [시각, 탄의 방향, 몸에서 벗어난 x, y, 발밑에서 잰 높이, 세기]. 화면에서 쓰러지는 꼴을 정한다
  hitAt(m, a, x, y, z, p) { m.kh = [+this.t.toFixed(1), +a.toFixed(2), +(x - m.x).toFixed(2), +(y - m.y).toFixed(2), +(z - this.map.hAt(m.x, m.y) - (m.z || 0)).toFixed(2), +p.toFixed(2)]; }
  graze(m) { const p = this.eff(m); return m.sg ? GRAZE.move : p === POSE.CRAWL ? GRAZE.crawl : m.v > .5 && !m.tn ? GRAZE.move : p === POSE.PRONE ? GRAZE.prone : p === POSE.KNEEL || p === POSE.HOLE || p === POSE.HOLED || p === POSE.WIN || p === POSE.WCL ? GRAZE.low : GRAZE.up; }
  // 총에 맞은 병사: 스치거나, 경상(움켜쥐었다가 다시 싸운다)이거나, 전투불능(즉사하거나, 눕거나, 앉거나, 기어서 물러난다). far: 사격에 맞았다 (근접전은 스치지 않는다). 스쳤으면 1을 돌려준다
  shotAt(u, i, src, far, fa) { // fa: 쏜 부대가 없을 때(항공 기총) 탄이 날아온 쪽
    const m = u.men[i], r = this.rng, t = this.t; if (!m || !m.ok) return; const from = fa ?? Math.atan2(this.units[src].y - m.y, this.units[src].x - m.x);
    const q = far ? r.range(0, 1) : 1, g = far ? this.graze(m) + (u.supp > 45 ? GDOWN : 0) : 0; if (q < g) { this.addSupp(u, 6, this.byDist(u, m.x, m.y, 1.5)); m.cd += r.range(.6, 1.6); return 1; }
    if (!m.wl && (far ? q < g + GLIGHT : r.chance(LIGHT))) { m.wl = r.chance(.6) ? 'arm' : 'leg'; m.wu = +(t + r.range(6, 14)).toFixed(1); m.w0 = t; m.cd = Math.max(m.cd, m.wu - t); this.addSupp(u, 6, this.byDist(u, m.x, m.y, 1.5)); u.mor -= 22 / u.men.length; return; }
    if (r.chance(.55)) this.wound(m, from + Math.PI);
    this.casualty(u, i, src);
  }
  // 폭발에 쓰러진 병사. 폭심 가까이는 대개 즉사하고, 멀수록 파편상을 입고 몸부림친다. n: 거리 / 살상 반경
  blastAt(u, i, src, x, y, n) { const m = u.men[i]; if (this.rng.chance(clamp(.08 + n * .85, .08, .65))) this.wound(m, Math.atan2(m.y - y, m.x - x)); this.casualty(u, i, src); }
  // 중상: 눕기, 앉기, 기어서 물러나기. away: 물러날 방향
  wound(m, away) {
    const r = this.rng, t = this.t, q = r.range(.45, 1);
      const bl = this.map.bldAt(m.x, m.y), low = m.cv === 1 || bl, k = q > .85 && !low ? POSE.WCR : q > .66 ? POSE.WSIT : POSE.WLIE; m.w0 = t; m.wT = +(t + r.range(...(k === POSE.WCR ? [18, 45] : k === POSE.WSIT ? [25, 70] : [12, 45]))).toFixed(1); m.wp = low && m.cv === 1 ? POSE.WSIT : k; m.wa = +(away + r.range(-.5, .5)).toFixed(2);
  }
  down(m) { return m.ok ? m.p : m.wT > this.t ? m.wp : POSE.DEAD; }
  casualty(u, i, src) {
    const m = u.men[i]; if (!m || !m.ok) return;
    m.ok = 0; const n = this.nOK(u); if (m.sg !== undefined) this.tumble(u, m);
    this.addSupp(u, 14, this.byDist(u, m.x, m.y, 5)); u.mor -= 105 / u.men.length * (1.25 - u.xp * .12) * (u.c2 ? .85 : 1.1);
    if (src >= 0) this.units[src].ki++;
    // 분대 지원화기 인계
    const team = ['mg34', 'mg42', 'dp28', 'hmg34', 'hmg42', 'maxim', 'k98s', 'pu'];
    if (team.includes(m.w)) { const o = u.men.find(q => q.ok && !q.du && !team.includes(q.w)); if (o) { const w = o.w; o.w = m.w; m.w = w; o.cd = 6; o.mag = m.mag; for (const [q, v] of [[m, o.w], [o, w]]) (q.wh || (q.wh = [])).push([+(this.t + (o.w[0] === 'h' || o.w === 'maxim' ? 0 : HAND)).toFixed(1), v]); } } // wh: 되감아 볼 때 그 시각에 든 무기를 알 수 있게 적어 둔다
    if (n && this.D(u).heavy) u.gs = 0; // 다음 사람이 사수 자리로 간다
    if (!n && this.D(u).heavy && u.car < 0 && u.cls === 'inf' && u.dep > 0) u.we = R3([this.t, ...this.tube(u, i), u.h + u.tur, m.z || 0]); // 임자 잃은 거치 화기는 그 자리에 남는다
    if (!n) { if (u.car >= 0) this.offCar(u); u.st = ST.DEAD; u.orders = []; this.ev('dead', { u: u.id }); }
  }
  ko(u, burn, src) {
    if (!this.alive(u)) return;
    if (u.pax.length) this.killPax(u, burn ? .5 : .3);
    u.st = burn ? ST.BURN : ST.KO; u.spd = 0; u.orders = []; u.koT = this.t; if (burn) this.haze('f', u.x + 2.5, u.y, 5, 260, .9);
    if (src >= 0) this.units[src].kv++;
    this.ev('ko', { u: u.id, x: u.x, y: u.y, burn: burn ? 1 : 0 }); this.txt(u, burn ? TR('격파 · 화재!') : TR('격파!'), 2);
  }
  bail(u) { if (u.pax.length) this.killPax(u, .1); u.st = ST.BAIL; u.spd = 0; u.orders = []; u.koT = this.t; this.txt(u, TR('승무원 탈출'), 3); }

  // ---- 색적
  // 두 점 사이 시야: 지형, 식생, 건물, 연기와 먼지, 차량과 잔해
  see(x0, y0, z0, x1, y1, z1, a, b, unit) {
    const v = this.map.los(x0, y0, z0, x1, y1, z1, this.actSmokes(), unit); if (v <= .04) return 0;
    const B = this._vb || (this._vb = this.units.filter(q => q.cls === 'veh' && q.st !== ST.OFF && q.st !== ST.GONE).map(q => ({ id: q.id, x: q.x, y: q.y, h: q.h, d: this.D(q).dim, z: this.map.hAt(q.x, q.y) + this.D(q).dim[2] * .85 }))), dx = x1 - x0, dy = y1 - y0, D = Math.hypot(dx, dy); if (D < 9) return v;
    for (const q of B) { if (q.id === a || q.id === b) continue; const f = ((q.x - x0) * dx + (q.y - y0) * dy) / D; if (f < 4 || f > D - 4) continue; const l = Math.abs((q.y - y0) * dx - (q.x - x0) * dy) / D; if (l > 3.6) continue; const t = Math.abs(angDiff(q.h, Math.atan2(dy, dx))); if (l < (Math.abs(Math.sin(t)) * q.d[0] + Math.abs(Math.cos(t)) * q.d[1]) * .46 && lerp(z0, z1, f / D) < q.z) return 0; }
    return v;
  }
  // 1초마다 분대원 한 명의 눈으로 살핀다. 상대는 몇 명씩 번갈아 보고, 실제로 보인 병사만 알게 된다
  spot(u) {
    const d = this.D(u), wx = this.wx, M = this.map, r = this.rng, t = this.t, veh = u.cls === 'veh', tk = Math.floor(this.tick / 10) + u.id; let ox = u.x, oy = u.y, oz = this.eyeZ(u), oh = u.h + u.tur, op = 0;
    if (!veh) { const bl = M.bldAt(u.x, u.y); let L = u.men.filter(m => m.ok && m.du !== 2 && !(m.wu > t)); if (bl && bl.wn) { const W = L.filter(m => m.wi >= 0 && bl.wn[m.wi]); if (W.length) L = W; } if (!L.length) return; const m = L[tk % L.length]; ox = m.x ?? u.x; oy = m.y ?? u.y; oh = m.h ?? u.h; op = m.p ?? 0; oz = M.hAt(ox, oy) + (m.z || 0) + (EYE[op] || 1.5); }
    const O = veh ? OPT[u.k] || OPT.mid : null, open = veh && (d.open || u.ht), shutV = veh && !open; // 해치를 닫으면 좁은 관측창으로 땅에 붙은 병사를 가려내기 어렵다
    for (const e of this.units) {
      if (e.s === u.s || !this.alive(e)) continue;
      const D = dist2d(ox, oy, e.x, e.y), ev = e.cls === 'veh', sp = u.spots[e.id], fir = t - e.shotT < 4, big = t - e.recT < 5;
      if (sp && t - sp.seen > 9 && sp.lv === 2) sp.lv = 1;
      if (sp && t - sp.seen > (sp.rep ? 240 : 80)) { delete u.spots[e.id]; continue; }
      this.listen(u, e, D);
      const mx = wx.vis * (big ? 1.7 : fir ? 1.25 : 1) * (ev ? 1.1 : .8), ed = this.D(e), hid = e.hide ? .65 : 1, um = MOTION(e.spd, t - (e.mvT ?? -99)) * hid; let v = 0, sig = 0; const seen = [];
      if (D < mx) {
        if (ev) {
          v = this.see(ox, oy, oz, e.x, e.y, this.midZ(e), u.id, e.id, 1);
          if (v > .06) { sig = ed.dim[0] > 5.3 ? 2.4 : 1.8; if (e.spd < .5 && D > 20 && !M.ground(ox, oy, oz, e.x, e.y, M.hAt(e.x, e.y) + ed.dim[2] * .35)) sig *= .45; sig *= (1 - M.conceal(e.x, e.y) * (fir ? .5 : .92)) * um * (fir ? 2.6 : 1); } // 차체를 숨긴 전차는 덜 띈다
        } else {
          // 뛰거나 쏘는 병사가 먼저 눈에 들어온다. 그런 병사 중 한 명과 나머지 중 몇 명을 번갈아 살핀다
          const L = [], A = []; e.men.forEach((m, i) => { if (m.ok && m.du !== 2) (m.v > .8 && !m.tn || t - (m.ft ?? -99) < 3 ? A : L).push(i); }); const K = Math.min(L.length, D > 350 ? 2 : 3), Q = []; if (A.length) Q.push([A[tk % A.length], A.length]); for (let j = 0; j < K; j++) Q.push([L[(tk * K + j) % L.length], L.length / K]);
          for (const [i, n] of Q) {
            const m = e.men[i], X = m.x ?? e.x, Y = m.y ?? e.y, mp = this.eff(m), B = MBODY[mp] || MBODY[0], eb = M.inB(X, Y), fm = t - (m.ft ?? -99) < 3; if (eb && eb !== M.bldAt(ox, oy) && !(this.atWin(m, eb) && this.covers(eb.wn[m.wi], Math.atan2(oy - Y, ox - X)))) continue;
            const q = this.see(ox, oy, oz, X, Y, M.hAt(X, Y) + (m.z || 0) + B[2] * .85, u.id, e.id, 1); if (q <= .06) continue;
            const g = .075 * (shutV ? SHOW[mp] < .6 ? fm ? .6 : .35 : SHOW[mp] < 1.1 ? .65 : .85 : 1) * (SHOW[mp] ?? 1) * MOTION(m.tn ? Math.min(m.v || 0, .5) : m.v || 0, t - (m.mvT ?? -99)) * hid * (fm ? 7 : 1) * (1 - M.conceal(X, Y) * (fm ? .5 : .92)) * (m.cv && m.cv < 1 && !(m.v > .5) ? 1 - m.cv * .5 : 1); v = Math.max(v, q); sig += g * q * n + (fm ? .13 : 0); seen.push([i, g * q]);
          }
          if (seen.length) sig = (sig / v + .02) * (ed.stealth ? .5 : 1);
          if (e.cls === 'gun') { const q = this.see(ox, oy, oz, e.x, e.y, M.hAt(e.x, e.y) + (ed.big ? 1.9 : .95), u.id, e.id, 1); if (q > .06) { v = Math.max(v, q); sig += (ed.big ? .9 : .38) * (1 - M.conceal(e.x, e.y) * (fir ? .5 : .92)) * um * (fir ? 2 : 1); } }
        }
        if (v > .06) {
          if (big) sig = sig * 2 + .9;
          const ang = Math.abs(angDiff(oh, Math.atan2(e.y - oy, e.x - ox)));
          let ob = (.75 + u.xp * .13) * (1 - Math.min(u.supp, 90) / 130) * (d.fo ? 1.4 : 1) * (d.stealth ? 1.2 : 1) * (u.spd > 1.8 ? .5 : 1);
          if (veh) ob *= open ? O[0] * (ang < 1 ? 1 : .7) * (u.cmd ? .6 : 1) : ang < .6 ? O[1] : ang < 1.9 ? O[2] : O[2] * .7;
          else ob *= D < 20 ? 1 : ang < .9 ? 1.15 : ang < 1.6 ? .6 : .25; // 보병도 등 뒤는 잘 못 본다
          if (u.arc && u.arc.w < 1 && Math.abs(angDiff(u.arc.a, Math.atan2(e.y - u.y, e.x - u.x))) < u.arc.w) ob *= 1.3; // 맡은 구역을 지켜본다
          const look = (ev ? .5 : e.cls === 'gun' ? .3 : .28) * ob * v * (.4 + .6 * wx.light) * (fir ? 1.3 : 1) * Math.pow(160 / (D + 40), 1.8), known = p => { p.q = this.rg >= 0 ? 1 : Math.min(1, (p.q || 0) + look); if (p.snd || p.rep) { p.snd = p.r = p.rep = 0; p.first = t; } }; // 볼수록 정체가 또렷해진다
          if (sp) ob *= sp.snd ? 1.6 : sp.rep ? 1.9 : 2.6;
          const rate = sig * ob * v * (.45 + .55 * wx.light) * .42 * Math.pow(150 / (D + 25), 1.75), mark = P => { if (!seen.length) return; const S = P.m || (P.m = {}); for (const [i, g] of seen) if (D < 14 || this.rg >= 0 || r.chance(clamp(g * 24 * Math.pow(150 / (D + 25), .8) * 1, .05, .97))) { S[i] = +t.toFixed(1); e.men[i].sn = S[i]; } };
          if (D < 14 || this.rg >= 0 || r.chance(1 - Math.exp(-rate))) { // 사격장의 표적은 시야만 트이면 바로 보인다
            if (!sp) { const P = u.spots[e.id] = { lv: D < 60 || rate > .5 ? 2 : 1, seen: t, first: t, x: e.x, y: e.y, los: v, vt: t }; if (seen.length) { const b = seen.reduce((a, c) => c[1] > a[1] ? c : a)[0]; P.m = { [b]: +t.toFixed(1) }; e.men[b].sn = P.m[b]; } known(P); }
            else { sp.lv = 2; sp.seen = sp.vt = t; sp.x = e.x; sp.y = e.y; sp.los = v; mark(sp); known(sp); }
            continue;
          }
          if (sp && sp.lv === 2) { sp.los = v; sp.vt = t; if (r.chance(!ev && um < .5 && !fir ? shutV ? .22 : .5 : .75)) { sp.seen = t; sp.x = e.x; sp.y = e.y; mark(sp); known(sp); } continue; } // 이미 본 표적은 쉽게 놓치지 않는다
        }
      }
      if (sp) { if (ev || !(t - (sp.vt ?? -9) < 2.6)) sp.los = 0; }
    }
  }
  // 소리: 방향은 비교적 잘 알지만 거리는 어림잡는다. 거듭 들으면 짐작이 좁혀진다
  listen(u, e, D) {
    const sp = u.spots[e.id], t = this.t, d = this.D(e); if (sp && !sp.snd && t - sp.seen < 12) return;
    const gun = t - e.recT < 1.1 && e.shotT === e.recT, sa = !gun && t - e.shotT < 1.1, eng = e.cls === 'veh' && e.spd > 1; if (!gun && !sa && !eng) return;
    const cal = gun ? (GUN[d.gun || d.at] || { cal: 50 }).cal : 0, big = d.dim && d.dim[0] > 5, k = gun ? 2 : sa ? 1 : 3, R = (gun ? 900 + cal * 14 : sa ? (d.sup ? 900 : 600) : big ? 380 : 220) * (this.wx.rain ? .7 : 1) * (t - u.shotT < 1.5 ? .5 : 1) * (u.cls === 'veh' ? (u.spd > .5 ? .35 : .6) * (u.ht || this.D(u).open ? 1 : .6) : 1) * (1 - Math.min(u.supp, 90) / 220);
    const r = this.rng; if (D > R || !r.chance((gun ? .8 : sa ? .35 : .2) * (1 - .8 * D / R))) return;
    const a = Math.atan2(e.y - u.y, e.x - u.x) + r.gauss() * (k === 3 ? .2 : .11), f = D * clamp(1 + r.gauss() * .24, .5, 1.6), x = clamp(u.x + Math.cos(a) * f, 4, this.map.W - 4), y = clamp(u.y + Math.sin(a) * f, 4, this.map.H - 4), r0 = D * (k === 3 ? .38 : .33);
    if (!sp) { u.spots[e.id] = { lv: 1, seen: t, first: t, x, y, los: 0, snd: k, r: r0, n: 1, q: 0 }; return; }
    if (!sp.snd) { sp.seen = t; if (dist2d(sp.x, sp.y, x, y) > r0 * 1.8) { sp.snd = k; sp.x = x; sp.y = y; sp.r = r0; sp.n = 1; } return; } // 보았던 적이 자리를 옮겨 쏜다
    sp.n = (sp.n || 0) + 1; sp.r = sp.r || r0; const w = eng ? .5 : 1 / Math.min(6, sp.n); sp.x += (x - sp.x) * w; sp.y += (y - sp.y) * w; sp.r = Math.max(r0 * .42, sp.r + (r0 - sp.r) * w * .2 - sp.r * .1); sp.seen = t; if (k !== 3) sp.snd = k;
  }
  // 이 부대가 지금 겨눌 수 있는 병사들. 하나도 안 보이면 null
  seenMen(u, e) { const sp = u.spots[e.id], S = sp && sp.m; if (!sp || sp.vt === undefined) return e.men.filter(m => m.ok && m.du !== 2); const L = S ? e.men.filter((m, i) => m.ok && m.du !== 2 && this.t - (S[i] ?? -99) < 6) : []; return L.length ? L : null; }
  updKnown() {
    for (const s of [0, 1]) {
      const K = {};
      for (const u of this.units) if (u.s === s && this.alive(u)) for (const id in u.spots) {
        const p = u.spots[id], k = K[id]; if (!this.alive(this.units[id])) continue;
        const s0 = p.snd ? 1 : 0, q = Math.max(p.q ?? 1, k ? k.q : 0), s1 = k && k.snd ? 1 : 0; // 눈으로 본 정보가 소리보다 앞서고, 소리끼리는 더 정확한 쪽을 쓴다
        if (!k || p.lv > k.lv || (p.lv === k.lv && (s0 < s1 || s0 === s1 && (s0 ? p.r < k.r : p.seen > k.seen)))) K[id] = { lv: p.lv, seen: p.seen, x: p.x, y: p.y, q, snd: p.snd || 0, r: p.r || 0 }; else k.q = q;
      }
      this.known[s] = K; for (const id in K) this.units[id].kl = K[id].lv;
    }
  }
  // 두 부대가 소식을 주고받는 방법과 걸리는 시간. 무전기가 없는 전차는 해치를 닫으면 수신호도 못 본다
  link(a, b) {
    const D = dist2d(a.x, a.y, b.x, b.y), rad = u => u.cls === 'veh' ? this.D(u).radio : this.D(u).fo, shut = u => u.cls === 'veh' && !u.ht && !this.D(u).open, S = shut(a) || shut(b), busy = 1 + Math.max(a.supp, b.supp) / 60;
    if (rad(a) && rad(b)) return ['radio', 5 * busy];
    if (!S && D < 60) return ['voice', 3 * busy];
    if (D < (S ? 60 : 200) && this.losU(a, b) > .15) return ['sign', (S ? 14 : 9) * busy];
    return D < 350 ? ['run', (12 + D / 2.4) * Math.min(busy, 1.6)] : null;
  }
  // 소식 보내기: 받는 쪽이 모르거나 더 오래된 것만 알고 있을 때. 도착할 때까지는 옛 정보다
  tell(a, b, l, W) {
    for (const id in a.spots) {
      const p = a.spots[id], q = b.spots[id], k = b.id * 1000 + +id; if (W.has(k) || this.t - p.seen > 235 || !this.alive(this.units[id])) continue;
      if (q && (q.lv === 2 || (p.snd && !q.snd) || (p.seen < q.seen + 8 && !(q.snd && !p.snd)))) continue;
      W.add(k); this.msgs.push({ to: b.id, id: +id, at: this.t + l[1], x: p.x, y: p.y, seen: p.seen, q: p.q ?? 1, snd: p.snd || 0, r: p.r || 0, k: l[0] });
    }
  }
  updC2() {
    const t = this.t; this.msgs = this.msgs.filter(m => {
      if (m.at > t) return true; const u = this.units[m.to], p = u.spots[m.id]; if (!this.alive(u) || !this.alive(this.units[m.id]) || p && (p.lv === 2 || p.seen >= m.seen || m.snd && !p.snd)) return false;
      u.spots[m.id] = { lv: 1, seen: m.seen, first: p ? p.first : t, x: m.x, y: m.y, los: 0, q: Math.max(m.q, p ? p.q || 0 : 0), snd: m.snd, r: m.r, n: 1, rep: m.k }; return false;
    });
    const W = new Set(this.msgs.map(m => m.to * 1000 + m.id));
    for (const s of [0, 1]) {
      const us = this.units.filter(u => u.s === s && this.alive(u)), co = us.find(u => this.D(u).hq === 2);
      for (const u of us) {
        const hq = this.units[this.groups[u.g].u[0]], L = hq === u || !this.alive(hq) ? co : hq; u.lk = 0; u.ld = 0;
        if (hq === u && u.cls !== 'veh' && (!co || co === u)) { u.c2 = 1; u.lk = 'self'; }
        else if (!L || L === u) u.c2 = u.cls === 'veh' && this.D(u).radio ? 1 : 0;
        else { const l = this.link(u, L); if (l) { [u.lk, u.ld] = l; this.tell(u, L, l, W); this.tell(L, u, l, W); } u.c2 = l && (l[0] !== 'run' || hq === u) ? 1 : 0; }
      }
      for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) { const a = us[i], b = us[j]; if (Math.abs(a.x - b.x) < 35 && Math.abs(a.y - b.y) < 35 && dist2d(a.x, a.y, b.x, b.y) < 35) { const l = this.link(a, b); if (l && l[0] !== 'run') { this.tell(a, b, l, W); this.tell(b, a, l, W); } } } // 바로 옆 부대끼리는 소속이 달라도 소리쳐 알린다
    }
  }

  // ---- 이동
  terr(u) {
    const k = this.map.ci(u.x, u.y), kind = this.mvKind(u); let v = TT[this.map.t[k]][kind] || .15;
    const road = this.map.t[k] === T.PAVED || this.map.t[k] === T.BRIDGE || this.map.t[k] === T.BLDG;
    if (!road) { if (this.ground === 'mud') v *= kind === 'whl' ? .45 : kind === 'trk' ? .7 : .85; else if (this.ground === 'snow') v *= kind === 'whl' ? .6 : kind === 'trk' ? .85 : .8; }
    return v;
  }
  move(u) {
    const d = this.D(u), o = u.orders[0]; let want = 0, tx, ty;
    const inf = u.cls !== 'veh', setT = d.heavy ? 8 : 0; if (u.wz > this.t) { u.spd = u.st === ST.PIN ? 0 : .12; return; } // 철조망을 넘는 중
    if (inf && u.orders.length && this.dropping(u) && this.t - u.ct < DROP.stay) { u.spd = u.st === ST.PIN ? 0 : .12; return; } // 처음 사격을 받으면 잠깐 멈춘다
    if (u.bd) { u.spd = 0; return; } if (u.cls === 'veh' && u.pax.length && u.delay <= 0) { let q = 0; for (const id of u.pax) q = Math.max(q, this.units[id].bd === 1 ? 2 : this.units[id].bd ? 1 : 0); u.hb = q; } else u.hb = 0; // 타거나 내리는 동안 차는 기다려 준다
    u.lv = 0; if (u.as && !(o && o.k === 'storm' && o.b === u.as.b)) this.stormEnd(u);
    if (u.br && !(o && o.k === 'breach')) this.breachEnd(u);
    if (u.cls === 'gun') return this.gunMove(u);
    if (o && o.k === 'breach' && o.i >= o.path.length && !(u.delay > 0)) return this.breach(u, o);
    if (u.as || o && o.k === 'storm' && o.i >= o.path.length && !(u.delay > 0) && u.st !== ST.PIN) return this.storm(u, o);
    if (u.delay > 0) u.delay -= DT;
    else if (o && !(inf && u.st === ST.PIN) && !u.immob) {
      if (o.i >= o.path.length) {
        if (o.wait > 0) o.wait -= DT; else u.orders.shift();
      } else {
        const M = MOVE[o.k];
        if (o.k === 'mount' && o.tid >= 0) { const c = this.units[o.tid]; if (!this.alive(c)) { u.orders = []; return; } if (dist2d(u.x, u.y, c.x, c.y) < 9 && c.spd < 1) { const q = u.orders; if (this.mount(u, c)) return; u.orders = q; q.shift(); return; } }
        let stop = false;
        if (o.k === 'hunt') {
          const tg = u.vt >= 0 || (u.it >= 0 && (!inf || dist2d(u.x, u.y, this.units[u.it].x, this.units[u.it].y) < 260)) || (inf && u.supp > 22);
          if (tg) u.holdT = this.t + 7; stop = this.t < u.holdT;
        }
        if (inf && setT && u.dep > 0) { u.dep = Math.max(0, u.dep - DT / setT * 1.4); stop = true; }
        if (!stop) {
          [tx, ty] = o.path[o.i]; const bA = u.cls === 'inf' && this.map.inB(u.x, u.y), L = o.path[o.path.length - 1];
          if (bA && this.map.bldAt(L[0], L[1]) !== bA) { u.lv = 1; if (this.map.inB(tx, ty) !== bA && u.men.some(m => m.ok && m.z > .1)) tx = undefined; }
          if (tx !== undefined)
          if (inf) {
            let v = (o.k === 'breach' && dist2d(u.x, u.y, o.x, o.y) > BRCH.slow ? MOVE.quick : M).inf * (d.heavy ? .8 : 1); // 길을 내러 가는 분대는 급속으로 다가가다가 장애물 앞에서 걷는다
            if (u.fat > 70) v = Math.min(v, 1.7);
            want = v * this.terr(u) * (u.pace || 1);
            // 탄이 쏟아지면 기고, 잦아들면 일어나 뛴다. 고참은 압박 속에서도 전력으로 뛸 수 있다
            { const q = o.k === 'fast' || d.heavy ? [45, 34] : DROP.crawl; if (u.supp > q[0]) u.cr = 1; else if (u.cr && u.supp < q[1]) { u.cr = 0; u.crT = this.t; } if (u.cr) want = Math.min(want, CRAWL_V); if (u.cr) v = Math.min(v, 1.5); }
            if (v > 1) this.tire(u, (v > 3 ? 1.6 : v > 2 ? .55 : .05) * (d.heavy ? 1.5 : 1), 1);
          } else {
            const last = o.i === o.path.length - 1 && u.orders.length === 1;
            want = d.spd * M.veh * clamp(this.terr(u), 0, 1.35) * .8;
            const D = dist2d(u.x, u.y, tx, ty); if (last) want = Math.min(want, 1 + D * .5);
          }
        }
      }
    }
    if (inf && !want && setT && !(o && u.delay <= 0 && u.st !== ST.PIN) && u.dep < 1) u.dep = Math.min(1, u.dep + DT / setT);
    if (tx === undefined) {
      u.spd = inf ? 0 : Math.max(0, u.spd - 5 * DT);
      if (u.spd > .3) { u.x = clamp(u.x + Math.cos(u.h) * u.spd * DT * (u.back ? -1 : 1), 2, this.map.W - 2); u.y = clamp(u.y + Math.sin(u.h) * u.spd * DT * (u.back ? -1 : 1), 2, this.map.H - 2); }
      if (u.face !== null) { const a = angDiff(u.h, u.face), r = (d.heavy ? HLAY(d)[2] : inf ? 100 : u.immob ? 0 : d.turn) * DEG * DT; u.h += clamp(a, -r, r); if (Math.abs(a) < .02) u.face = null; }
      return;
    }
    const D = dist2d(u.x, u.y, tx, ty), dir = Math.atan2(ty - u.y, tx - u.x);
    if (inf) {
      u.h += clamp(angDiff(u.h, dir), -4 * DT, 4 * DT);
      u.spd = want; const s = Math.min(D, want * DT); u.x += Math.cos(dir) * s; u.y += Math.sin(dir) * s;
      if (D <= want * DT + .3) this.next(u, o);
    } else {
      if (u.hb) want = u.hb > 1 ? 0 : Math.min(want, 2.4); const rev = o.k === 'rev'; u.back = rev;
      const a = angDiff(u.h, rev ? dir + Math.PI : dir), r = d.turn * DEG * DT * (d.kind === 'car' ? clamp(u.spd / 3, .25, 1.3) : 1);
      u.h += clamp(a, -r, r);
      want *= Math.abs(a) > .9 && D < 30 ? (d.kind === 'car' ? .3 : 0) : Math.abs(a) > .5 ? .35 : 1;
      // 앞차 간격
      const mvA = rev ? u.h + Math.PI : u.h;
      for (const v of this.units) if (v !== u && v.cls === 'veh' && v.st !== ST.OFF && v.st !== ST.RIDE) {
        const q = dist2d(u.x, u.y, v.x, v.y); if (q > 14) continue;
        const b = angDiff(mvA, Math.atan2(v.y - u.y, v.x - u.x));
        if (this.alive(v) && Math.abs(b) < .6 && q < 11 && (v.spd > .5 || v.id < u.id)) want *= v.spd > .5 ? .5 : .75;
        if (q < 6.5 && q > .1) { const f = (6.5 - q) * .5 * DT * 4; const nx = u.x + (u.x - v.x) / q * f, ny = u.y + (u.y - v.y) / q * f; if (this.map.mv(this.map.ci(nx, ny), this.mvKind(u))) { u.x = nx; u.y = ny; } }
      }
      u.spd += clamp(want - u.spd, -6 * DT, 2.2 * DT);
      const nx = u.x + Math.cos(mvA) * u.spd * DT, ny = u.y + Math.sin(mvA) * u.spd * DT;
      const kd = this.mvKind(u), ck = this.map.ci(nx, ny);
      if (this.map.mv(ck, kd) || !this.map.mv(this.map.ci(u.x, u.y), kd)) { u.x = clamp(nx, 2, this.map.W - 2); u.y = clamp(ny, 2, this.map.H - 2); }
      else { u.spd *= .5; u.stuck = (u.stuck || 0) + DT; if (u.stuck > 1) { u.stuck = 0; const p = this.map.path(u.x, u.y, o.x, o.y, kd, this.obsRisk(u)); if (p) { o.path = p; o.i = 0; const c = this.map.ci(u.x, u.y); p.unshift([(c % this.map.nx + .5) * CELL, (((c / this.map.nx) | 0) + .5) * CELL]); } else u.orders.shift(); } }
      const bog = TT[this.map.t[ck]].bog * (this.ground === 'mud' ? 4 : this.ground === 'snow' ? 1.2 : .4) * (d.dim[2] > 2.95 ? 1.6 : 1);
      if (this.rng.chance(bog * u.spd * DT * 2.2e-5)) { u.immob = 1; u.orders = []; this.txt(u, TR('차체가 빠졌다'), 3); }
      if (D < Math.max(2.2, u.spd * .45)) this.next(u, o);
    }
  }
  // 거치 화기를 a 쪽으로 돌린다. 조금은 받침 위에서 총만 돌리고, 크게는 받침째 들어 옮긴다. 다 겨눴으면 참
  lay(u, a) {
    const [lim, v, r, tol] = HLAY(this.D(u)), rel = angDiff(u.h, a), l = lim * DEG; u.tur += clamp(angDiff(u.tur, clamp(rel, -l, l)), -v * DEG * DT, v * DEG * DT);
    if (Math.abs(rel) > l * .95 && u.dep >= 1 && u.face === null && !u.orders.length) { const q = r * DEG * DT * (u.st === ST.PIN ? .5 : 1); u.h += clamp(rel, -q, q); u.gh = u.h; const L = u.men.filter(m => m.ok), s = this.crewSlot(u, 1), c = Math.cos(u.h), z = Math.sin(u.h); if (L.length > 1 && !this.map.bldAt(u.x, u.y)) { L[1].gx = u.x + c * s[0] - z * s[1]; L[1].gy = u.y + z * s[0] + c * s[1]; } } return Math.abs(angDiff(u.h + u.tur, a)) < tol;
  }
  atGun(u) { const m = u.men.find(q => q.ok); return !!m && (this.map.bldAt(u.x, u.y) || Math.hypot(m.x - u.x, m.y - u.y) < .7); }
  // 박격포 포신이나 기관총이 놓인 자리. i: 사수
  tube(u, i) { const m = this.map.bldAt(u.x, u.y) && (u.men[i] || u.men.find(q => q.ok)) || u, a = u.h + u.tur, d = EMPF[this.D(u).mort || 'mg']; return [(m.x ?? u.x) + Math.cos(a) * d, (m.y ?? u.y) + Math.sin(a) * d]; }
  // 휴대 대전차 화기는 그것을 든 병사의 자리에서 나간다
  shellBy(u, m, ...q) { const { x, y } = u; if (m && m.x !== undefined) { u.x = m.x; u.y = m.y; } this.shell(u, ...q); u.x = x; u.y = y; this.events[this.events.length - 1].i = u.men.indexOf(m); }
  next(u, o) { o.i++; if (o.i >= o.path.length && u.cls === 'inf') { const b = this.map.bldAt(u.x, u.y); u.f = b ? o.f ?? this.pickF(u, b) : 0; } if (o.i >= o.path.length && o.wait <= 0 && o.k !== 'storm' && o.k !== 'breach') u.orders.shift(); }
  // ---- 병사 개인 행동. 분대는 2~3개 조로 나뉘어 움직이고, 멈추면 각자 주변의 엄폐물을 찾아간다
  teams(u) { const n = u.men.length, nt = n > 8 ? 3 : n > 5 ? 2 : 1; return [nt, Math.ceil(n / nt)]; }
  crewSlot(u, k) { // 화포와 중화기 조원의 자리 [앞, 오른쪽]
    if (u.cls === 'gun') { const b = this.D(u).big ? 1.6 : 1; return [[-.6, -.7, -1.7, -2.4, -2.9, -3.3, -1.2, -3.6][k] * b, [-.75, .75, -.5, .9, -1.3, .3, 1.7, 1.4][k] * b]; }
    if (k === 1 && !this.D(u).mort) return this.works && this.wksNest(u.x, u.y) ? u.men[0].w === 'maxim' ? [.35, .58] : [.4, -.58] : [-.35, -.95]; // 기관총 자리에서는 구덩이 안에 붙어 선다. 부사수는 총 왼쪽에 엎드려 탄띠를 댄다
    return [[0, .3, -2.6, -3.4, -4.6, -5.4, -6][k] ?? -6, [0, -.62, 1.9, -2.1, 3.4, -3.8, .4][k] ?? 0];
  }
  // 나무 둥치 위치 (화면에 그리는 나무와 같은 식)
  trunks(x, y, f) { const m = this.map, s = this.cfg.seed, a = Math.floor(x / CELL), b = Math.floor(y / CELL); for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) { if (i < 0 || j < 0 || i >= m.nx || j >= m.ny) continue; const k = j * m.nx + i; if (m.t[k] === T.FOREST) for (let q = 0; q < 2; q++) if (!(m.down[k] >> q & 1)) f((i + hash2(k, q, s)) * CELL, (j + hash2(k, q + 40, s)) * CELL); } }
  // 큰 폭탄은 둘레의 나무를 바깥쪽으로 쓰러뜨린다. fell: [칸, 둥치, 시각, 넘어가는 방향, 0 부러짐 · 1 산산조각 · 2 뿌리째 뽑힘]
  fellBy(x, y, he) {
    const m = this.map, s = this.cfg.seed, R = 2 * Math.cbrt(he), a0 = Math.max(0, Math.floor((x - R * 1.3) / CELL)), a1 = Math.min(m.nx - 1, Math.floor((x + R * 1.3) / CELL)), b0 = Math.max(0, Math.floor((y - R * 1.3) / CELL)), b1 = Math.min(m.ny - 1, Math.floor((y + R * 1.3) / CELL));
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const k = j * m.nx + i, t = m.t[k]; if (t !== T.FOREST && t !== T.ORCHARD) continue;
      for (const q of t === T.FOREST ? [0, 1] : [2]) { if (q < 2 && m.down[k] >> q & 1) continue; const X = (i + (q < 2 ? hash2(k, q, s) : .5)) * CELL, Y = (j + (q < 2 ? hash2(k, q + 40, s) : .5)) * CELL, d = Math.hypot(X - x, Y - y); if (d > R * (.7 + .6 * hash2(k, q + 90, s))) continue; m.fellTree(k, q); this.fell.push([k, q, ...R3([this.t, Math.atan2(Y - y, X - x) + (hash2(k, q + 91, s) - .5) * .8]), d < R * .35 ? 1 : d < 3.4 * Math.pow(he, .19) ? 2 : 0]); } }
  }
  // 멈춘 분대의 자리 잡기: 위협 방향을 보고 구덩이·참호·나무·벽 뒤를 고른다
  settle(u) {
    const M = this.map, n = u.men.length, c = Math.cos(u.h), s = Math.sin(u.h), bl = M.bldAt(u.x, u.y), [nt, per] = this.teams(u), kd = this.mvKind(u), G = []; u.gs = 1; u.gh = u.h; let ord = 0; const gap = this.gap(u), OB = u.cls === 'inf' ? this.hulls(u, 1) : [], hot = this.t - (u.ct ?? -99) < 12, dw = hot ? .35 : .75, far = hot ? 14 : 7; // hot: 사격을 받아 엎드린 분대는 더 멀리까지 엄폐물을 찾는다
    if (u.cls === 'inf') for (const e of this.units) if (e !== u && e.men.length && this.alive(e) && e.st !== ST.OFF && e.st !== ST.RIDE && Math.abs(e.x - u.x) < 45 && Math.abs(e.y - u.y) < 45) for (const m of e.men) if (m.ok) G.push(e.gs && m.gx !== undefined ? [m.gx, m.gy] : [m.x, m.y]);
    u.wb = -1; if (bl && u.cls === 'inf') { for (const m of u.men) if (!m.ok) { m.gx = m.x ?? u.x; m.gy = m.y ?? u.y; } this.settleIn(u, bl); if (!this.D(u).mort) return; }
    const W = (f, r) => [u.x + c * f - s * r, u.y + s * f + c * r], heavy = u.cls === 'gun' || this.D(u).heavy;
    for (let i = 0; i < n; i++) {
      const m = u.men[i], h1 = hash2(u.id, i, 1), h2 = hash2(u.id, i, 2); m.cv = 0; m.tk = 0; if (!m.ok) { m.gx = m.x ?? u.x; m.gy = m.y ?? u.y; continue; } let p;
      if (bl && u.cls === 'inf' && ord > 1) continue; if (heavy) { p = W(...this.crewSlot(u, ord++)); if (bl) p = [clamp(p[0], bl.i * CELL + .7, (bl.i + bl.w) * CELL - .7), clamp(p[1], bl.j * CELL + .7, (bl.j + bl.h) * CELL - .7)]; }
      else {
        const t = Math.floor(i / per), j = i % per, sp = 2.5 * gap, r0 = (t - (nt - 1) / 2) * (per * sp + 1.4) + (j - (per - 1) / 2) * sp + (h1 - .5) * 1.1, f0 = (nt === 3 && t === 1 ? 2 : -1.2) - (j & 1 ? 2.1 * gap : 0) + (h2 - .5) * 1.8, q = W(f0, r0); let bs = -1e9;
        const test = (x, y, val, tk = 0) => { if (x < 2 || y < 2 || x > M.W - 2 || y > M.H - 2) return; const k = M.ci(x, y); if (M.t[k] === T.WATER || M.b[k] >= 0 && M.bldAt(x, y) || !M.mv(k, kd) || OB.length && this.inHull(OB, x, y, .5)) return; let v = val * 9 - Math.hypot(x - q[0], y - q[1]) * dw; for (const g of G) { const d = Math.hypot(x - g[0], y - g[1]); if (d < 1.5) v -= 22; else if (d < 2.6 * gap) v -= 3.5; } if (v > bs) { bs = v; p = [x, y]; m.cv = val; m.tk = tk; } };
        test(q[0], q[1], M.cover(q[0], q[1]) * .5); for (let e = 0; e < 9; e++) { const a = hash2(u.id * 9 + i, e, 3) * TAU, d = 1 + 4 * hash2(u.id * 9 + i, e, 4); test(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d, M.cover(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d) * .5); }
        if (this.holes) for (const o of this.holes) if (Math.abs(o[0] - q[0]) < 9 && Math.abs(o[1] - q[1]) < 9) test(o[0], o[1], 1);
        if (this.works && !heavy) for (const o of this.wksGeo().S) if (Math.abs(o[0] - q[0]) < 12 && Math.abs(o[1] - q[1]) < 12) test(o[0], o[1], 1);
        for (const o of this.craters) if (o.r > .7 && Math.abs(o.x - q[0]) < far && Math.abs(o.y - q[1]) < far) test(o.x - c * o.r * .3, o.y - s * o.r * .3, .62);
        this.trunks(q[0], q[1], (x, y) => { if (Math.hypot(x - q[0], y - q[1]) < 7) test(x - c * .62 + s * .2, y - s * .62 - c * .2, .7, 1); });
        for (let e = 1; e < 4; e++) { const x = q[0] + c * e * 2.2, y = q[1] + s * e * 2.2, b = M.bldAt(x, y); if (b) { const v = (e - 1) * 2.2; for (const w of [v, v + 1.1]) if (!M.bldAt(q[0] + c * (w + .6), q[1] + s * (w + .6))) test(q[0] + c * w, q[1] + s * w, .6, 1); break; } }
        for (let R = 6; bs < -14 && R < 15; R += 3) for (let e = 0; e < 10; e++) { const a = (e + h1) * TAU / 10, x = q[0] + Math.cos(a) * R, y = q[1] + Math.sin(a) * R; test(x, y, M.cover(x, y) * .5); } // 다른 분대가 이미 차지했으면 더 멀리 찾는다
        if (!p) p = q;
      }
      m.gx = clamp(p[0], 1, M.W - 1); m.gy = clamp(p[1], 1, M.H - 1); G.push(p);
    }
  }
  // ---- 건물 안: 맨 위층 창 하나에 한 명씩 붙는다. 창이 모자라면 나머지는 안에서 대기하다가 빈 창을 메운다
  threat(u) { const e = u.vt >= 0 && u.ap > 0 && this.D(u).at ? this.units[u.vt] : u.it >= 0 ? this.units[u.it] : u.vt >= 0 ? this.units[u.vt] : u.tf && u.tf.id === undefined ? u.tf : null; if (e) return u.wa = Math.atan2(e.y - u.y, e.x - u.x); if (u.face !== null) u.wa = u.face; return u.arc && u.arc.w < Math.PI ? u.arc.a : u.wa ?? u.h; }
  covers(w, a, hv) { return Math.cos(w.a - a) > (hv ? .77 : WARC); }
  // 창 w 에서 a 쪽을 겨눌 때 설 자리. 총열이 창 가운데를 지나 조금 나가게 한다
  winPos(w, a, m, hv) { const l = hv ? .9 : .908, d = w.a + clamp(angDiff(w.a, a), -l, l), R = hv ? 1.3 : m.w === 'mg34' || m.w === 'mg42' ? 1.03 : m.w === 'dp28' ? .84 : { mp40: 1, ppsh: 1, ppd: 1, stg: 1 }[m.w] ? .7 : m.w === 'p38' || m.w === 'tt33' ? .62 : .84, q = hv ? 0 : .085, c = Math.cos(d), s = Math.sin(d); return [w.x - c * R + s * q, w.y - s * R - c * q, d]; }
  atWin(m, b) { const w = m.wi >= 0 && b.wn && b.wn[m.wi]; return w && Math.abs((m.z || 0) - w.f * 3) < .3 && dist2d(m.x, m.y, w.x, w.y) < 2.6; }
  settleIn(u, bl) {
    const F = this.map.wins(bl), used = new Set(); u.f = clamp(u.f || 0, 0, bl.fl - 1); u.wbf = u.f; for (const e of this.units) if (e !== u && e.wb === bl.id && e.f === u.f && this.alive(e)) for (const m of e.men) if (m.ok && m.wi >= 0) used.add(m.wi);
    const D = this.D(u), hv = D.heavy && !D.mort, th = this.threat(u), men = u.men.map((m, i) => ({ m, i })).filter(o => o.m.ok); u.wb = bl.id; u.wt = th;
    const lead = men[0], pr = o => (o === lead && (hv || D.at) ? 9 : { mg34: 6, mg42: 6, dp28: 6, k98s: 5, pu: 5 }[o.m.w] || (o === lead ? 1 : 2)), S = F.map((w, i) => ({ w, i })).filter(c => c.w.f === u.f && !used.has(c.i)).map(({ w, i }) => ({ w, i, v: Math.cos(w.a - th) + hash2(bl.id, i, u.id) * .02 })).sort((a, b) => b.v - a.v), crew = D.mort ? 2 : 0;
    const cho = S.slice(0, Math.max(0, men.length - crew)), free = new Set(cho.map(o => o.i)), L = men.slice(crew).sort((a, b) => pr(b) - pr(a)), take = (o, k) => { o.m.wi = k; free.delete(k); o.done = 1; }; for (const o of men) { o.old = o.m.wi ?? -1; o.m.wi = -1; o.m.cv = .6; o.m.tk = 0; }
    for (const o of L) if (pr(o) > 4) { const k = cho.filter(c => free.has(c.i) && this.covers(c.w, th, hv && o === lead)); if (k.length) take(o, k.some(c => c.i === o.old) ? o.old : k[Math.floor(k.length / 2)].i); }
    for (const o of L) if (!o.done && free.has(o.old)) take(o, o.old);
    for (const c of cho) if (free.has(c.i)) { let b = null, bd = 1e9; for (const o of L) if (!o.done) { const d = dist2d(o.m.x || u.x, o.m.y || u.y, c.w.x, c.w.y); if (d < bd) { bd = d; b = o; } } if (b) take(b, c.i); }
    let r = 0; for (const o of men) { const m = o.m; let p; if (m.wi >= 0) p = this.winPos(F[m.wi], th, m, hv && o === lead); else { const a = th + 2.4 * ++r + hash2(u.id, o.i, 8), q = .5 + .45 * r; p = [bl.x + Math.cos(a) * q, bl.y + Math.sin(a) * q]; } m.gx = clamp(p[0], bl.i * CELL + .9, (bl.i + bl.w) * CELL - .9); m.gy = clamp(p[1], bl.j * CELL + .9, (bl.j + bl.h) * CELL - .9); }
  }
  // 이 병사가 창 너머로 쏠 표적. 분대 표적이 다른 벽 쪽이면 제 창에서 보이는 적을 찾는다
  winTarget(u, m, cx, hv) {
    const w = this.map.bldAt(u.x, u.y).wn[m.wi]; if (!w) return null; const ok = e => this.covers(w, Math.atan2(e.y - w.y, e.x - w.x), hv); if (cx && ok(cx)) return cx; if (u.tf || u.hide) return null;
    let b = null, bd = 1e9; for (const id in u.spots) { const e = this.units[id]; if (e.cls === 'veh' || !this.valid(u, +id) || !this.inArc(u, e.x, e.y) || !ok(e)) continue; const D = dist2d(u.x, u.y, e.x, e.y); if (D < bd && this.t - u.spots[id].first > 2) { bd = D; b = e; } } return b;
  }
  // 이동 중 자리: 분대가 지나온 길을 따라 조별로 간격을 두고 걷는다
  march(u, i, k) {
    let f, r; { const [nt, per] = this.teams(u), t = Math.floor(i / per), j = i % per, h1 = hash2(u.id, i, 1), h2 = hash2(u.id, i, 2), n = u.men.length, g = u.gap || 1, sp = 3.1 * g; f = (n - 1) * sp * .42 + (nt - 1) * 2 - i * sp - t * 4.2 + (h1 - .5) * 1.7; r = ((j + t) & 1 ? 1 : -1) * (1.3 + h2 * 2.1) * g + Math.sin(this.t * (.13 + .1 * h2) + h1 * 40) * .7 * g + (nt > 1 ? (t & 1 ? 2.4 : -1.2) : 0); if (this.map.type(u.x, u.y) >= T.ROAD && this.map.type(u.x, u.y) <= T.PAVED) r = (j & 1 ? 1 : -1) * (2 + h2 * .7) + Math.sin(this.t * .17 + h1 * 40) * .25; }
    if (u.tn) { r = 0; f = Math.min(0, f - 2); } let x = u.x, y = u.y, a = u.h; if (f >= 0) { const o = u.orders[0], L = o && o.path && o.path[o.path.length - 1]; if (L && o.i < o.path.length) f = Math.min(f, dist2d(u.x, u.y, L[0], L[1])); x += Math.cos(a) * f; y += Math.sin(a) * f; }
    else { let d = -f; const L = u.trl; for (let q = L.length - 1; q >= 0 && d > 0; q--) { const dx = L[q][0] - x, dy = L[q][1] - y, l = Math.hypot(dx, dy); if (l < .05) continue; a = Math.atan2(-dy, -dx); const e = Math.min(l, d); x += dx / l * e; y += dy / l * e; d -= e; } if (d > 0) { x -= Math.cos(a) * d; y -= Math.sin(a) * d; } }
    return [clamp(x - Math.sin(a) * r, 1, this.map.W - 1), clamp(y + Math.cos(a) * r, 1, this.map.H - 1)];
  }
  // 다음에 디딜 곳. 건물은 문이나 1층 창으로만 드나들고, 층은 계단으로 오르내리며, 막아선 건물은 모퉁이로 돌아간다. 곧장 갈 수 있으면 null
  nav(u, m, tx, ty, tf, home, hs) {
    const M = this.map; if (m.tr) { if (Math.hypot(m.tr[0] - m.x, m.tr[1] - m.y) < .3) delete m.tr; else return m.tr; }
    const A = M.inB(m.x, m.y); let B = M.inB(tx, ty), via = 0; if (B && B !== home) { tx = u.x + (hs - .5) * 2.6; ty = u.y + (hs * 7 % 1 - .5) * 2.6; via = 1; B = M.inB(tx, ty); }
    const gate = (b, out) => { const G = M.gates(b); if (!out && u.as && u.as.b === b.id && G[u.as.g]) m.dr = [b.id, 0, u.as.g]; if (!m.dr || m.dr[0] !== b.id || m.dr[1] !== out || !G[m.dr[2]]) { let k = -1, bd = 1e9; G.forEach((g, i) => { const [p, q] = out ? [g.i, g.o] : [g.o, g.i], d = dist2d(m.x, m.y, p[0], p[1]) + dist2d(tx, ty, q[0], q[1]) * .7 + g.w * 8 + (out ? cut(b, g.o[0], g.o[1], tx, ty) : cut(b, m.x, m.y, g.o[0], g.o[1])) * 9; if (d < bd) { bd = d; k = i; } }); if (k < 0) return null; m.dr = [b.id, out, k]; } return G[m.dr[2]]; };
    const X = b => b.w * CELL / 2 - .7, Z = b => b.h * CELL / 2 - .7, cut = (b, x0, y0, x1, y1) => { // 선분이 벽 안쪽을 지나는가
      let a = 0, c = 1; for (const [p, d, l] of [[x0 - b.x, x1 - x0, X(b) + .2], [y0 - b.y, y1 - y0, Z(b) + .2]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > l) return 0; continue; } const u0 = (-l - p) / d, u1 = (l - p) / d; a = Math.max(a, Math.min(u0, u1)); c = Math.min(c, Math.max(u0, u1)); } return a < c ? 1 : 0; };
    if (!A) m.z = 0; else {
      const z1 = (B === A ? tf : 0) * 3; if (Math.abs((m.z || 0) - z1) > .02) {
        const S = M.stair(A), d = Math.hypot(S[0] - m.x, S[1] - m.y), fl0 = Math.abs((m.z || 0) / 3 - Math.round((m.z || 0) / 3)) < .01; if (fl0 && d < 5) { let w = 0, px = 0, py = 0; this.near4(m, q => { const ex = m.x - q.x, ey = m.y - q.y, l = Math.hypot(ex, ey); if (l > .95 || !(q.wq >= this.tick - 1)) return; if (Math.hypot(S[0] - q.x, S[1] - q.y) < d) w = 1; if (l < .8) { px += l > .02 ? ex / l : hs - .5; py += l > .02 ? ey / l : .5 - hs; } }); if (w) { m.wq = this.tick; const l = Math.hypot(px, py), x = m.x + px / (l || 1) * .7 * DT, y = m.y + py / (l || 1) * .7 * DT; if (l > .1 && M.inB(x, y) === A) { m.x = x; m.y = y; } return [m.x, m.y, 3]; } } // 계단 앞에서는 앞사람 뒤에 줄을 선다
        if (d > .7 && Math.abs((m.z || 0) / 3 - Math.round((m.z || 0) / 3)) < .01) return S;
        const up = z1 > (m.z || 0) ? 1 : -1; let w = 0; this.near4(m, q => { const e = ((q.z || 0) - (m.z || 0)) * up; if (e > 0 && e < .95 && q.sd === up && Math.abs((q.z || 0) / 3 - Math.round((q.z || 0) / 3)) > .003 && Math.hypot(q.x - S[0], q.y - S[1]) < 1) w = 1; }); if (w) { m.wq = this.tick; return [m.x, m.y, 3]; } m.sd = up; // 앞사람이 오르내리면 간격을 둔다
        m.z = +((m.z || 0) + clamp(z1 - (m.z || 0), -.85 * DT, (u.as ? 1.15 : .7) * DT) * (u.supp > 45 && !u.as ? .6 : 1)).toFixed(3); const a = m.z * 2.1, ex = S[0] + Math.cos(a) * .5 - m.x, ey = S[1] + Math.sin(a) * .5 - m.y, e = Math.hypot(ex, ey), s = Math.min(1, 1.3 * DT / (e || 1)); m.x += ex * s; m.y += ey * s; m.h += clamp(angDiff(m.h, (a + up * 1.57) % TAU), -3 * DT, 3 * DT); return [m.x, m.y, 2];
      }
      if (B === A) return via ? [tx, ty] : null;
      const g = gate(A, 1); if (!g) return null; if (Math.hypot(g.i[0] - m.x, g.i[1] - m.y) < .5) { delete m.dr; return m.tr = [g.o[0], g.o[1], g.w, g.x, g.y]; } return g.i;
    }
    if (B) { const g = gate(B, 0); if (!g) return null; if (Math.hypot(g.o[0] - m.x, g.o[1] - m.y) < .5) { delete m.dr; return m.tr = [g.i[0], g.i[1], g.w, g.x, g.y]; } [tx, ty] = g.o; via = 1; }
    // 막아선 건물 돌아가기
    const D = Math.hypot(tx - m.x, ty - m.y), n = Math.min(12, Math.ceil(D / 2.5)); if (D < 1) return via ? [tx, ty] : null; let b = null; for (let i = 0; i <= n && !b; i++) { const q = Math.min(D, i * 2.5), c = M.bldAt(m.x + (tx - m.x) / D * q, m.y + (ty - m.y) / D * q); if (c && cut(c, m.x, m.y, tx, ty)) b = c; }
    if (!b) return via ? [tx, ty] : null; let r = null, bd = 1e9; for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = b.x + i * (X(b) + .95), y = b.y + j * (Z(b) + .95), d = Math.hypot(x - m.x, y - m.y); if (d < .7) continue; const v = d + Math.hypot(tx - x, ty - y) + cut(b, m.x, m.y, x, y) * 40 + (M.inB(x, y) ? 25 : 0); if (v < bd) { bd = v; r = [x, y]; } } return r;
  }
  // ---- 간격 인식. 트인 곳에서는 넓게, 숲·건물 곁과 길에서는 좁게, 포격을 받은 뒤에는 더 넓게 벌린다
  gap(u) { const M = this.map, c = M.cover(u.x, u.y), t = M.type(u.x, u.y); let g = t >= T.ROAD && t <= T.PAVED ? .95 : c > .45 ? .85 : c > .2 ? 1.15 : 1.75; if (g > .9) for (let i = 0; i < 4; i++) if (M.bldAt(u.x + (i < 2 ? i * 16 - 8 : 0), u.y + (i > 1 ? i * 16 - 40 : 0))) { g = .85; break; } return this.t - (u.shT ?? -99) < 90 ? g * (g > 1.5 ? 1.2 : 1.3) : g; }
  // 비켜야 할 덩치: 차량과 잔해, 포 [유닛, cos, sin, 앞뒤 반, 좌우 반]
  hulls(u, now) {
    let L = this._ob; if (!L || now) { L = []; for (const e of this.units) if (e.cls !== 'inf' && e.st !== ST.OFF && e.st !== ST.RIDE && e.st !== ST.GONE) { const d = this.D(e), g = e.cls === 'gun'; L.push([e, Math.cos(e.h), Math.sin(e.h), g ? d.big ? 3.2 : 1.7 : d.dim[0] / 2, g ? d.big ? 1.8 : .9 : d.dim[1] / 2]); } if (!now) this._ob = L; }
    return L.filter(o => o[0] !== u && Math.abs(o[0].x - u.x) < 48 && Math.abs(o[0].y - u.y) < 48);
  }
  inHull(L, x, y, e) { for (const o of L) { const dx = x - o[0].x, dy = y - o[0].y; if (Math.abs(dx * o[1] + dy * o[2]) < o[3] + e && Math.abs(dy * o[1] - dx * o[2]) < o[4] + e) return o; } return null; }
  // 덩치를 피해 디딜 곳. 달려오는 차량 앞에서는 옆으로 뛰고(s=1), 가는 길을 막으면 모퉁이로 돌아간다
  round(L, m, tx, ty, hole) {
    let r = null; for (const o of L) {
      const e = o[0], c = o[1], s = o[2], lx = o[3] + .45, ly = o[4] + .45, dx = m.x - e.x, dy = m.y - e.y; if (dx * dx + dy * dy > 700) continue;
      const x = dx * c + dy * s, y = dy * c - dx * s, W = (p, q) => [e.x + p * c - q * s, e.y + p * s + q * c];
      if (e.spd > .7) { const q = e.back ? -x : x; if (!hole && q > -o[3] && q < o[3] + 1.5 + e.spd * 1.7 && Math.abs(y) < ly + .35) { const g = y > 0 ? 1 : -1; r = W(x, g * (ly + .9)); r.push(1); return r; } continue; }
      let gx = (tx - e.x) * c + (ty - e.y) * s, gy = (ty - e.y) * c - (tx - e.x) * s; if (Math.abs(gx) < lx && Math.abs(gy) < ly) { if (hole) continue; if (lx - Math.abs(gx) < ly - Math.abs(gy)) gx = (gx < 0 ? -1 : 1) * (lx + .1); else gy = (gy < 0 ? -1 : 1) * (ly + .1); [tx, ty] = r = W(gx, gy); }
      if (Math.abs(x) < lx - .3 && Math.abs(y) < ly - .3) { if (hole) continue; r = lx - Math.abs(x) < ly - Math.abs(y) ? W((x < 0 ? -1 : 1) * (lx + .3), y) : W(x, (y < 0 ? -1 : 1) * (ly + .3)); return r; }
      const cut = (x0, y0, x1, y1) => { let a = 0, b = 1; for (const [p, d, l] of [[x0, x1 - x0, lx - .32], [y0, y1 - y0, ly - .32]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > l) return 0; continue; } const u0 = (-l - p) / d, u1 = (l - p) / d; a = Math.max(a, Math.min(u0, u1)); b = Math.min(b, Math.max(u0, u1)); } return a < b ? 1 : 0; };
      if (!cut(x, y, gx, gy)) continue; let bd = 1e9, b = null, bc = 0; for (const i of [-1, 1]) for (const j of [-1, 1]) { const id = e.id * 4 + i + 1 + (j + 1) / 2, p = i * (lx + .1), q = j * (ly + .1), d = Math.hypot(p - x, q - y); if (d < .35) continue; const w = W(p, q), v = d + Math.hypot(gx - p, gy - q) + cut(x, y, p, q) * 30 - (m.ob === id ? 2.5 : 0) + (this.map.bldAt(w[0], w[1]) || !this.map.mv(this.map.ci(w[0], w[1]), 'inf') ? 40 : 0); if (v < bd) { bd = v; b = w; bc = id; } } if (b) { m.ob = bc; return b; }
    } return r;
  }
  // 가까운 병사를 빨리 찾는 4m 칸 나누기. 한 단계에 한 번 만든다
  mgrid() {
    const w = Math.ceil(this.map.W / 4) + 1, h = Math.ceil(this.map.H / 4) + 1; if (!this._gh || this._gh.length !== w * h) { this._gh = new Int32Array(w * h); this._gn = new Int32Array(this.mcount); this._gm = new Array(this.mcount); this._gu = new Int32Array(this.mcount); }
    const H = this._gh.fill(-1); let k = 0; for (const u of this.units) if (u.men.length && u.st !== ST.OFF && u.st !== ST.RIDE && u.st !== ST.GONE) for (const m of u.men) if (m.ok && m.du !== 2) { const c = clamp(m.y / 4 | 0, 0, h - 1) * w + clamp(m.x / 4 | 0, 0, w - 1); this._gm[k] = m; this._gu[k] = u.id; this._gn[k] = H[c]; H[c] = k++; } return this._mg = { w, h };
  }
  near4(m, f) { const g = this._mg || this.mgrid(), a = m.x / 4 - .5 | 0, b = m.y / 4 - .5 | 0; for (let j = Math.max(0, b); j <= b + 1 && j < g.h; j++) for (let i = Math.max(0, a); i <= a + 1 && i < g.w; i++) for (let k = this._gh[j * g.w + i]; k >= 0; k = this._gn[k]) { const q = this._gm[k]; if (q !== m && q.ok && Math.abs((q.z || 0) - (m.z || 0)) < 1) f(q, this._gu[k]); } }
  // 도는 빠르기 (라디안/초). 엎드리면 느리고, 빨리 달릴수록 크게 돌며, 무거운 총을 들거나 다치면 굼뜨다
  turnV(u, m, h) { const p = m.p, v = m.v || 0, b = p === POSE.CRAWL ? 1.1 : p === POSE.PRONE ? 1.3 : p === POSE.WCL ? .9 : p === POSE.KNEEL || p === POSE.HOLED ? 2.8 : 5 / (1 + .2 * v); return b * (.82 + .36 * h) * (({ mg34: .72, mg42: .72, dp28: .78, ptrd: .7, ptrs: .7 })[m.w] || 1) * (m.wl === 'leg' ? .6 : m.wl ? .85 : 1) * (1 - Math.min(u.fat || 0, 100) * .002) * (this.t - u.hitT < 6 ? 1.12 : 1); }
  moveMen(u) {
    const fd = u.cls === 'gun' && u.dep < 1 ? 1 : 0, fn = fd ? this.nOK(u) : 0, as = u.as || null, mv = u.spd > .1 || !!fd, M = this.map, t = this.t, blg = M.bldAt(u.x, u.y), cov = M.cover(u.x, u.y), o = u.orders[0], slow = mv && o && o.k === 'slow', heavy = !!this.D(u).heavy, gun = u.cls === 'gun', n = u.men.length; if (!u.trl) u.trl = []; if (blg) M.wins(blg); // 불러온 직후에도 창 목록이 있어야 한다
    if (mv) { const L = u.trl, e = L[L.length - 1]; if (!e || dist2d(e[0], e[1], u.x, u.y) > 1.6) { L.push([+u.x.toFixed(2), +u.y.toFixed(2)]); if (L.length > 30) L.shift(); } if (u.gs) { u.gs = 0; u.mt0 = t; } }
    else if (!as) { if (!u.gs || Math.abs(angDiff(u.gh, u.h)) > (gun || heavy ? .12 : 1.0)) this.settle(u); }
    if (!blg && u.wb >= 0) { u.wb = -1; delete u.wa; for (const m of u.men) m.wi = -1; } else if (blg && !mv && !gun && !u.lv && !as && (u.wb !== blg.id || u.wbf !== u.f || (this.tick + u.id) % 10 === 0)) { const D = this.D(u), hv = D.heavy && !D.mort; let need = u.wb !== blg.id || u.wbf !== u.f; if (!need && !D.mort) { const th = this.threat(u), ld = u.men.find(m => m.ok), W = blg.wn.filter(w => w.f === u.f && this.covers(w, th)).length; let N = 0, k = 0; for (const m of u.men) if (m.ok) { N++; if (m.wi >= 0 && this.covers(blg.wn[m.wi], th, hv && m === ld)) k++; } need = k < Math.min(W, N) && (!hv || !this.covers(blg.wn[ld.wi] || { a: th + 3 }, th, 1)) && Math.abs(angDiff(u.wt ?? 9, th)) > .3 || !hv && k < Math.min(W, N) && u.wn !== N; u.wn = N; if (need && hv) u.dep = Math.min(u.dep, .4); } if (need) this.settle(u); }
    const con = (u.supp > 9 || t - u.hitT < 18 || (u.it >= 0 && t - u.shotT < 12)) && !(o && o.k === 'fast') && !gun && !heavy, [nt, per] = this.teams(u), atu = !mv && u.vt >= 0 && u.ap > 0 && u.cls === 'inf' && !!this.D(u).at, tg = u.it >= 0 ? this.units[u.it] : null, shoot = tg && t - u.shotT < 8, kd = this.mvKind(u), OB = u.lv ? [] : this.hulls(u); let ord = 0; if ((this.tick + u.id) % 10 === 0 || u.gap === undefined) { const g = this.gap(u); u.gap = u.gap === undefined ? g : +(u.gap + clamp(g - u.gap, -.12, .12)).toFixed(3); }
    const dp = this.dropping(u); for (let i = 0; i < n; i++) {
      const m = u.men[i]; if (m.ok && m.sg) { ord++; continue; } if (!m.ok) { m.p = POSE.DEAD; if (m.wp === POSE.WCR && m.wT > t && t - m.w0 > 1.5) { const s = .24 * DT * (1 - .6 * (t - m.w0) / (m.wT - m.w0)); m.h += clamp(angDiff(m.h ?? 0, m.wa), -.9 * DT, .9 * DT); const X = m.x + Math.cos(m.h) * s, Y = m.y + Math.sin(m.h) * s; if (X > 1 && Y > 1 && X < M.W - 1 && Y < M.H - 1 && !M.bldAt(X, Y) && M.mv(M.ci(X, Y), 'inf')) { m.x = X; m.y = Y; } } continue; } if (m.h === undefined) { m.h = u.h; m.v = 0; } if (m.du && this.wksWalk(u, m) || m.bz && u.br && this.breachWalk(u, m)) { ord++; continue; } const k = ord++, hs = hash2(u.id, i, 6), hv = heavy && k < 2, T0 = Math.floor(i / per);
      let tx, ty; if (fd) { const q = this.pushSlot(u, k, fn, 1 - u.dep), c = Math.cos(u.h), s = Math.sin(u.h); tx = u.x + c * q[0] - s * q[1]; ty = u.y + s * q[0] + c * q[1]; if (u.supp < 60 && u.st < ST.PIN && !(m.wu > t) && Math.hypot(tx - m.x, ty - m.y) < .4) { const l = Math.hypot(tx - m.x, ty - m.y), q = l < .16 ? 1 : .16 / l; m.x += (tx - m.x) * q; m.y += (ty - m.y) * q; m.v = u.spd; m.mvT = t; m.a = u.bk && u.spd ? u.h + Math.PI : u.h; m.h += clamp(angDiff(m.h, m.a), -3 * DT, 3 * DT); m.p = POSE.WALK; m.pt = 0; m.cv = 0; continue; } } else if (u.bd === 1) { tx = m.bx ?? m.x; ty = m.by ?? m.y; } else if (mv) [tx, ty] = heavy && k < 2 ? this.march(u, k, k) : this.march(u, i, k); else if (u.lv) { tx = u.x + (hs - .5) * 2; ty = u.y + (hash2(u.id, i, 7) - .5) * 2; } else { tx = m.gx; ty = m.gy; }
      let win = null; if (blg && !mv && !u.lv && m.wi >= 0 && blg.wn && blg.wn[m.wi]) { const w = blg.wn[m.wi], h1 = heavy && !this.D(u).mort && k === 0, e = atu && k === 0 ? (m.eT = t, this.units[u.vt]) : m.et >= 0 ? this.units[m.et] : null, a = e && this.alive(e) && t - (m.eT || 0) < 6 ? Math.atan2(e.y - w.y, e.x - w.x) : u.it >= 0 || u.tf ? u.wt ?? w.a : w.a + (hs - .5) * .5; win = this.winPos(w, this.covers(w, a, h1) ? a : w.a, m, h1); [tx, ty] = win; }
      const nv = gun ? null : as && m.gb !== undefined ? this.nav(u, m, tx, ty, m.gf || 0, m.gb >= 0 ? M.bld[m.gb] : null, hs) : this.nav(u, m, tx, ty, u.lv || !blg ? 0 : u.f || 0, blg, hs); if (nv) {
        if (nv[2] === 3) { m.v = 0; m.p = u.supp > 45 ? POSE.KNEEL : POSE.READY; m.pt = 0; continue; }
        if (nv[2] === 2) { m.v = .9; m.mvT = t; m.p = u.supp > 45 ? POSE.CRAWL : POSE.WALK; m.pt = 0; continue; } // 계단을 오르내린다
        tx = nv[0]; ty = nv[1]; win = null;
      }
      const ins = M.inB(m.x, m.y), cq = t - (m.qS ?? -9) < .35, cr3 = cq && ins && m.qd < 4.5 && m.qd > 1.1 && !CQSMG[m.w] && (hs < .5 || !(m.mag > 0) || m.rlT > t) && u.supp < 60; let dg = 0; if (cr3 && !m.tr) { tx = m.qx; ty = m.qy; win = null; } // 소총수는 총검을 겨누고 달려든다
 if (OB.length && !ins && !m.tr) { const r = this.round(OB, m, tx, ty, !mv && m.cv === 1 && m.v < .3); if (r) { tx = r[0]; ty = r[1]; dg = r[2] ? 2 : 1; } } // 차량, 잔해, 포를 비킨다
      if (!mv && !as && !cq && !dg && !win && !m.tr && !(ins && m.wi >= 0) && !gun && !hv && m.v < .3 && (this.tick + i) % 10 === 0) this.near4(m, (q, id) => { const d = Math.hypot(m.x - q.x, m.y - q.y); if (d < .7 && q.v < .3 && (id < u.id || id === u.id && u.men.indexOf(q) < i)) { const a = d > .02 ? Math.atan2(m.y - q.y, m.x - q.x) : hs * TAU, x = q.x + Math.cos(a) * 1.3, y = q.y + Math.sin(a) * 1.3; if ((ins ? M.inB(x, y) === ins : !M.bldAt(x, y)) && M.mv(M.ci(x, y), kd) && x > 1 && y > 1 && x < M.W - 1 && y < M.H - 1) { m.gx = x; m.gy = y; if (m.cv === 1) m.cv = .5; } } }); // 겹쳐 앉았으면 한 걸음 물러난다
      let ow = 0; if (this.obs && !win && !m.tr && !ins) { const r = this.obsMan(u, m, tx, ty); if (r) { [tx, ty] = r; ow = 1; } } const wz = m.wz > t; // 철조망을 넘는 동안에는 한 걸음씩 옮기고(3m에 8초), 엎드리지 못한다
      let dx = tx - m.x, dy = ty - m.y, D = Math.hypot(dx, dy), go = D > (fd ? .1 : dg ? .15 : nv ? .2 : mv ? .5 : win ? .75 : .28), ov = 0;
      if (win && !go && D > .01 && m.v < .3) { const k = Math.min(1, .9 * DT / D); m.x += dx * k; m.y += dy * k; } // 창가에서 옆으로 조금씩 옮겨 선다
      if (mv && !fd && !m.tr && dg < 2) { if (t - (u.mt0 || 0) < (k ? .3 + T0 * .5 + hs * 1.9 : 0)) go = false; else if (con && n > 3) { const g = nt > 1 ? T0 : i & 1, N = nt > 1 ? nt : 2; if ((Math.floor(t / 6.5 + u.id * .37) % N) === g && D < 17) { go = false; ov = 1; } } if (m.wt && D < 3.2 && !ov) go = false; m.wt = !go && !ov; }
      if (ow) { go = D > .2; ov = 0; m.wt = false; } // 좁은 길 앞에서는 자리를 잡지 않고 차례로 지난다
      const pin = as && as.ph > 2 || cr3 ? false : u.st === ST.PIN || (fd ? u.supp >= 60 : mv && !gun ? !!u.cr || t - (u.crT ?? -9) < hs * 1.6 : u.supp > 45 + (hs - .5) * 24), base = Math.max(u.spd, as ? 3.3 : blg && !mv ? 1.7 : con || u.supp > 12 ? 3.4 : 1.9);
      let vt = !go ? 0 : (gun ? Math.max(u.spd * 1.35, 1.2) : D < 1.6 ? Math.min(base, .5 + D * 1.6) : D < 5 ? base * 1.12 : Math.min(5.6, base * 1.35 + (D - 5) * .22)) * (.91 + .16 * hs + .05 * Math.sin(t * (.5 + hs * .4) + i * 2.1)); if (dg > 1) vt = 3.6; else if (pin || slow) vt = Math.min(vt, CRAWL_V * (.9 + .25 * hs)); vt = Math.min(vt, 5.8); if (m.tr && go) vt = m.tr[2] ? .85 : Math.max(1.2, Math.min(vt, 2.4));
      const hurt = m.wu > t; const dr = dp && !wz && !ins && t - u.ct > DROP.at[0] + (DROP.at[1] - DROP.at[0]) * hash2(u.id, i, 11) * (1.6 - u.xp * .2) && t - u.ct < DROP.stay; if (hurt || dr) { go = false; vt = 0; } else if (wz) vt = Math.min(vt, .38); else if (m.wl === 'leg') vt = Math.min(vt * .75, 2.8);
      const want = go ? Math.atan2(dy, dx) : 0, tv = this.turnV(u, m, hs), off = go ? Math.abs(angDiff(m.h, want)) : 0; if (off > .7 && !m.tr) vt = Math.min(vt, off > 1.9 ? .35 : off > 1.2 ? .9 : 1.7); // 크게 돌 때는 먼저 늦추고 돌아선다. 경상: 잠시 멈춰 상처를 누르고, 다리를 다치면 절뚝인다
      m.v += clamp(vt - m.v, -7 * DT, (3.4 + 1.6 * hash2(u.id, i, 9)) * DT); if (!go && m.v < .3) m.v = 0; if (m.v > .1) m.mvT = t; if (m.v > 1) m.rnT = t;
      if (go && m.v > 0) {
        dx /= D; dy /= D; // 가까운 병사를 비켜 간다. 앞을 막은 병사는 닿기 전에 옆으로 돌고, 코앞이면 걸음을 늦춘다
        let sl = 1; if (!m.tr) { const ux = dx, uy = dy, R = gun || ins ? .95 : 1.35; this.near4(m, (q, id) => { const ex = m.x - q.x, ey = m.y - q.y, d = Math.hypot(ex, ey); if (d > 2.6 || d < .01 || gun && id === u.id && d > .7) return; if (d < R) { const w = (R - d) * .95; dx += ex / d * w; dy += ey / d * w; } const fw = -(ex * ux + ey * uy), sd = ey * ux - ex * uy; if (fw > .2 && fw < D && Math.abs(sd) < .75 && !ins) { const g = (Math.abs(sd) > .08 ? sd > 0 : hs < .5) ? 1 : -1, w = .55 * (1 - fw / 2.8) * (1.1 - Math.abs(sd)); dx -= uy * g * w; dy += ux * g * w; if (fw < .9 && Math.abs(sd) < .4) sl = .55; } }); }
        if (m.v > .9 && D > 1.3 && !m.tr && !ins && dg < 2) { const a = Math.atan2(dy, dx), e = angDiff(m.h, a), k = m.v > 2.4 ? .45 : .9; if (Math.abs(e) > k) { const b = m.h + (e > 0 ? k : -k); dx = Math.cos(b); dy = Math.sin(b); } } // 몸이 향한 쪽으로만 달린다
        const l = Math.hypot(dx, dy) || 1, st = Math.min(m.v * DT * sl, D); dx = dx / l * st; dy = dy / l * st; let nx = m.x + dx, ny = m.y + dy; const wall = M.inB(m.x, m.y), bad = (x, y) => !m.tr && M.inB(x, y) !== wall || (!M.mv(M.ci(x, y), kd) && M.mv(M.ci(m.x, m.y), kd));
        if ((m.sk || 0) < (M.inB(nx, ny) !== wall ? 14 : 3) && bad(nx, ny)) { m.sk = (m.sk || 0) + DT; if (!bad(nx, m.y) && Math.abs(dx) > .02) ny = m.y; else if (!bad(m.x, ny) && Math.abs(dy) > .02) nx = m.x; else { const g = hs < .5 ? 1 : -1; nx = m.x - dy * g; ny = m.y + dx * g; if (bad(nx, ny)) { nx = m.x; ny = m.y; } } } else if (m.sk) m.sk = m.sk > 3 && !bad(nx, ny) && D < 2 ? 0 : m.sk >= 3 ? m.sk : Math.max(0, m.sk - DT * .3);
        if (Math.hypot(nx - m.x, ny - m.y) > .01) m.a = Math.atan2(ny - m.y, nx - m.x); m.x = nx; m.y = ny;
      } else if (!go) {
        m.sk = 0; if ((mv || ins) && !win && !m.tr && !gun && !hv && !hurt && !pin && !(m.wi >= 0 && !mv && !u.lv)) { // 서서 기다리는 동안에도 붙어 선 사람과 한 걸음 벌린다
          let px = 0, py = 0; this.near4(m, q => { const ex = m.x - q.x, ey = m.y - q.y, d = Math.hypot(ex, ey); if (d > .85) return; const w = 1.1 - d; px += (d > .02 ? ex / d : hs - .5) * w; py += (d > .02 ? ey / d : .5 - hs) * w; }); const l = Math.hypot(px, py);
          if (l > .2) { const x = m.x + px / l * .55 * DT, y = m.y + py / l * .55 * DT; if (M.inB(x, y) === ins && (ins || !M.bldAt(x, y) && M.mv(M.ci(x, y), kd))) { m.x = x; m.y = y; } }
        }
      }
      const mov = m.v > .25, atk = atu && k === 0 ? this.units[u.vt] : null; let ha = mov ? m.a ?? u.h : atk && !win ? Math.atan2(atk.y - m.y, atk.x - m.x) : go && D > .3 ? want : t - (m.aT ?? -9) < 1 ? m.aa : win ? win[2] : shoot && !hv ? Math.atan2(tg.y - m.y, tg.x - m.x) : hv ? u.h + u.tur : gun || mv ? u.h : blg ? Math.atan2(m.y - blg.y, m.x - blg.x) : u.h + clamp(((m.gx - u.x) * -Math.sin(u.h) + (m.gy - u.y) * Math.cos(u.h)) * .035, -.6, .6) + (hs - .5) * .5;
      m.h += clamp(angDiff(m.h, ha), -tv * DT, tv * DT); const sup = u.supp > 18 + (hs - .5) * 10, hole = !mv && !mov && (m.cv === 1 || m.tn), lmg = m.w === 'mg34' || m.w === 'mg42' || m.w === 'dp28';
      const p = u.st === ST.SURR ? POSE.STAND : wz ? mov ? POSE.WALK : POSE.KNEEL : dr && !mov ? hole ? POSE.HOLED : POSE.PRONE : cq && !mov && !hurt && ins ? (u.supp > 70 || hs < .3 ? POSE.KNEEL : POSE.AIMST) : as && !mov && !hurt && !pin && !(m.wi >= 0) ? (as.ph > 2 ? hs < .35 ? POSE.KNEEL : POSE.AIMST : POSE.STAND) : hurt && !mov ? (hole ? POSE.HOLED : pin ? POSE.PRONE : POSE.WCL) : mov ? (pin || slow ? POSE.CRAWL : m.v > 2.35 ? POSE.RUN : POSE.WALK) : hole ? (sup || pin || u.hide || u.dk ? POSE.HOLED : POSE.HOLE) : pin || slow ? POSE.PRONE : ov ? (sup || lmg || t - u.hitT < 6 ? POSE.PRONE : POSE.KNEEL) : mv ? POSE.READY : gun || hv && !win ? (hv && this.D(u).mort || gun ? POSE.KNEEL : POSE.PRONE)
        : blg ? (win && (!sup || heavy && !k) ? POSE.WIN : POSE.READY) : u.hide || sup || lmg || (cov < .2 && t - u.hitT < 60) ? POSE.PRONE : shoot || atk ? (m.tk && hs > .45 ? POSE.AIMST : POSE.KNEEL) : hs < .25 && cov < .3 ? POSE.PRONE : POSE.READY;
      if (p === m.p) m.pt = 0; else if (mov || m.p === undefined || (m.pt = (m.pt || 0) + DT) > .1 + hs * .7) { m.p = p; m.pt = 0; }
    }
  }

  // ---- 표적 선정
  inArc(u, x, y) { const a = u.arc; if (!a) return true; const D = dist2d(u.x, u.y, x, y); return D <= a.r && (a.w >= Math.PI || Math.abs(angDiff(a.a, Math.atan2(y - u.y, x - u.x))) <= a.w); }
  penRatio(gk, e, D, fx, fy, as) { // as: 이 차종이라고 여기고 어림한다
    const d = as ? UNITS[as] : this.D(e), g = GUN[gk], a = Math.abs(angDiff(e.h, Math.atan2(fy - e.y, fx - e.x)));
    const hv = a < .85 ? d.hf : a > 2.35 ? d.hr : d.hs, tv = a < .85 ? d.tf : a > 2.35 ? d.tr || d.ts : d.ts;
    const ob = a < .85 ? a : a > 2.35 ? Math.PI - a : Math.abs(Math.PI / 2 - a);
    const p = penAt(g, D);
    return Math.max(p / effArmor(hv[0], hv[1], ob, g.cal, g.heat), .92 * p / effArmor(tv[0], tv[1], ob, g.cal, g.heat));
  }
  valid(u, id, need = .05) { if (id < 0) return false; const e = this.units[id], sp = u.spots[id]; return this.alive(e) && sp && sp.lv === 2 && sp.los > need && this.t - sp.seen < 4; }
  pickTargets(u) {
    const d = this.D(u), gk = u.wk ? null : d.gun, veh = u.cls === 'veh'; const hvy = d.heavy && u.dep > 0; let bv = -1, bvs = 0, bi = -1, bis = 0;
    const forced = u.tf && u.tf.id !== undefined ? u.tf.id : -1;
    if (forced >= 0 && !this.alive(this.units[forced])) { u.tf = null; }
    if (this.rg >= 0 && !u.tf && !u.arc) { u.vt = u.it = -1; return; } // 사격장: 표적이나 사격구역을 받은 부대만 쏜다
    const rngI = veh ? 650 : u.cls === 'gun' ? 0 : this.range(u) * (d.mort ? 1 : .8);
    for (const id in u.spots) {
      const sp = u.spots[id], e = this.units[id]; if (sp.lv < 2 || !this.valid(u, +id)) continue;
      const D = dist2d(u.x, u.y, e.x, e.y); if (this.t - sp.first < 2.6 - u.xp * .45) continue;
      if (u.tf && u.tf.id === undefined && !u.tf.light && D > 60) continue;
      if (+id !== forced && !this.inArc(u, e.x, e.y)) continue;
      if (u.hide && D > (u.hide === 2 && e.cls !== 'veh' ? u.hd || 140 : 35) && +id !== forced) continue; if (u.hd && u.hide === 2 && e.cls !== 'veh') u.hide = 0; // 2: 수비 AI가 전차를 보내고 뒤따르는 보병을 기다린다
      if (this.rg >= 0 && !u.arc && +id !== forced) continue;
      const ev = e.cls === 'veh', ed = this.D(e), near = 1 / (D + 120);
      if (ev) {
        let s = 0;
        const K = gk || (d.at);
        if (K && !u.gunOut && D < GUN[K].rng && (u.ap > 0 || (gk && u.he > 0))) {
          const r = this.penRatio(K, e, D, u.x, u.y, (sp.q ?? 1) < 1 ? lookAs(u.s, e, this.cfg.y) : 0); s = near * (r > 1.05 ? 4 : r > .85 ? 1.6 : GUN[K].cal >= 100 ? 1 : .12) * (ed.gun ? 1.6 : .8);
          if (Math.abs(angDiff(e.h + e.tur, Math.atan2(u.y - e.y, u.x - e.x))) < .3) s *= 1.4;
          if (u.cls === 'gun' && r < .8 && D > 150 && this.t - u.hitT > 20 && +id !== forced) s = 0;
        }
        if (+id === forced) s = 9; if (+id === u.vt) s *= 1.5;
        if (s > bvs) { bvs = s; bv = +id; }
        if (e.pax.length && !ed.pax && D < rngI && !u.gunOut) { const q = near * 1.6; if (q > bis) { bis = q; bi = +id; } } // 전차에 탄 보병
        if ((ed.open || ed.hs[0] < 9 || e.ht && D < (d.men && d.men[0] === 'scope' ? 450 : 180)) && D < rngI * .6 && !u.gunOut) { const q = near * .5; if (q > bis) { bis = q; bi = +id; } }
      } else {
        if (e.st === ST.SURR) continue;
        let s = near * (e.cls === 'gun' ? 2 : 1) * (e.spd > 1.5 ? 1.5 : 1) * (e.supp > 80 ? .5 : 1) * (.4 + sp.los) * (D > rngI && !gk ? 0 : 1);
        if (veh && this.D(e).at) s *= 1.8; if (u.gp0) s *= this.obsPrey(u, e);
        if (+id === forced) s = 9; if (+id === u.it) s *= 1.35; else if (hvy) s *= 1 - .3 * Math.abs(angDiff(u.h, Math.atan2(e.y - u.y, e.x - u.x))) / Math.PI; // 받침을 크게 돌려야 하는 표적은 뒤로 미룬다
       
        if (s > bis) { bis = s; bi = +id; }
      }
    }
    if (d.mort && bi < 0 && !u.tf && u.c2 && !u.hide) { // 관측자 유도 간접사격
      for (const f of this.units) if (f.s === u.s && this.alive(f) && (this.D(f).hq || this.D(f).fo) && dist2d(f.x, f.y, u.x, u.y) < 260) for (const id in f.spots) if (this.units[id].cls !== 'veh' && this.valid(f, +id)) { const D = dist2d(u.x, u.y, this.units[id].x, this.units[id].y); if (D > MORT[d.mort].min && D < MORT[d.mort].rng) bi = +id; }
    }
    if (bv !== u.vt) { u.vt = bv; if (bv >= 0) { u.aim = 0; u.shots = 0; } }
    if (bi !== u.it) { u.it = bi; u.itT = this.t; if (bv < 0) { u.aim = 0; u.shots = 0; } }
  }

  // 쏘는 자리에서 표적까지 건물에 막히는가. m: 쏘는 병사. 병사 한 명이라도 트여 있으면 쏠 수 있다
  blocked(u, m, tg, B) { // B: 포탄의 탄도. 있으면 곡선을 따라 본다
    const M = this.map, x = m ? m.x : u.x, y = m ? m.y : u.y, z = M.hAt(x, y) + (m ? (m.z || 0) + 1.2 : this.eyeZ(u) - M.hAt(x, y) - .3), veh = tg.cls === 'veh';
    if (tg.id !== undefined && !veh && tg.men) { for (const q of this.seenMen(u, tg) || []) if (!M.wall(x, y, z, q.x, q.y, M.hAt(q.x, q.y) + (q.z || 0) + 1)) return false; }
    const b = M.bldAt(tg.x, tg.y), z1 = M.hAt(tg.x, tg.y) + (veh ? this.D(tg).dim[2] * .6 : tg.cls ? this.floor(tg) + 1 : b ? 1.4 : .6), D = Math.max(1, dist2d(x, y, tg.x, tg.y)), w = B && balY(B, D); return !!M.wall(x, y, z, tg.x, tg.y, z1, veh || tg.cls ? 0 : .7, null, B ? q => lerp(z, z1, q) + q * w - balY(B, q * D) : undefined);
  }

  // ---- 사격
  fire(u) {
    const d = this.D(u);
    if (u.st >= ST.PANIC || u.delay > 0 && u.spd > 0) return;
    const o = u.orders[0], mk = o && u.spd > .1 ? o.k : null, mv = u.spd > .25;
    const T0 = u.tf && u.tf.id === undefined ? u.tf : null;
    if (u.cls === 'veh' && u.pax.length && !d.pax) { // 보병이 타고 있으면 포탑을 돌리거나 쏘지 않는다. 싸울 때가 되면 먼저 내리게 한다
      const e = u.it >= 0 ? this.units[u.it] : null; if (u.vt >= 0 || u.tf || e && dist2d(e.x, e.y, u.x, u.y) < 350) this.dismount(u, 0); const r = 20 * DEG * DT; u.tur += clamp(-u.tur, -r, r); return;
    }
    // 주포
    if (!d.gun && u.cls === 'veh') { // 기관총만 단 차량
      const q = u.it >= 0 ? this.units[u.it] : T0, lm = d.look === 'ba64' ? 9 : MGLIM[d.kind] || .45, rel = q ? angDiff(u.h, Math.atan2(q.y - u.y, q.x - u.x)) : 0; u.tur += clamp(angDiff(u.tur, clamp(rel, -lm, lm)), -1.1 * DT, 1.1 * DT);
      if (Math.abs(rel) > lm && !mv && !u.immob && !o) { const r = d.turn * .6 * DEG * DT; u.h += clamp(rel, -r, r); }
    }
    if (d.gun && !u.gunOut) {
      u.rl -= DT; let tg = null, e = null, cox = 0; // cox: 주포는 쉬고 동축기관총만 겨눈다
      if (u.vt >= 0) { e = this.units[u.vt]; }
      else if (T0) { tg = T0; cox = T0.light; }
      else if (u.it >= 0 && (u.cls === 'gun' ? u.he > 0 || this.units[u.it].cls === 'gun' && u.ap > 0 : 1)) { e = this.units[u.it]; cox = u.tf && u.tf.light; }
      if (e) tg = e;
      if (e && u.cls === 'veh' && e.cls === 'inf' && !cox && !(u.tf && u.tf.id === e.id) && this.spare(u, e, d)) cox = 1;
      const still = Math.abs(u.tur) < .02;
      if (tg) {
        const a = Math.atan2(tg.y - u.y, tg.x - u.x), rel = angDiff(u.h, a), lim = d.kind === 'tank' || d.kind === 'car' ? 9 : d.big ? 9 : u.cls === 'gun' ? .45 : .18;
        const gp = u.gp || {}, tr = (d.trv || 14) * (d.kind === 'spg' ? .5 : 1) * (gp.gear ? .3 : 1) * DEG * DT; u.tur += clamp(angDiff(u.tur, clamp(rel, -lim, lim)), -tr, tr);
        if (Math.abs(rel) > lim * .95 && !mv && (!u.immob || u.cls === 'gun' && d.mv) && (!o || o.k === 'hunt')) { const r = (u.cls === 'gun' ? (u.dep < 1 ? 0 : gp.wheel ? 3 * DEG : d.big ? 12 * DEG : this.slewV(u)) : d.turn * .7 * DEG) * DT; u.h += clamp(rel, -r, r); u.tur = clamp(u.tur, -lim, lim); }
        const D = dist2d(u.x, u.y, tg.x, tg.y);
        if (Math.abs(angDiff(u.h + u.tur, a)) < .025) u.aim += DT * (mv ? .5 : 1) * (1 - Math.min(u.supp, 90) / 140); else u.aim = Math.min(u.aim, .5);
        const need = (2.6 + D / 260) * (1.45 - u.xp * .15) * (u.shots ? .45 : 1) * (GUN[d.gun].auto ? .5 : 1) * (gp.sight ? 1.6 : 1);
        if (!cox && u.rl <= 0 && u.aim > need && (u.cls !== 'gun' || (u.dep >= 1 && u.st === ST.OK)) && !(mv && (d.kind === 'spg' || D > 380 || mk === 'fast' || mk === 'rev'))) {
          const ev = e && e.cls === 'veh'; let am = ev ? (u.ap > 0 ? 'ap' : u.he > 0 ? 'he' : null) : u.he > 0 ? 'he' : e && e.cls === 'gun' && u.ap > 0 ? 'ap' : null;
          if (T0 && T0.smoke && !e) am = u.smk > 0 ? 'smk' : null;
          const los = e ? 1 : this.losP(u, tg.x, tg.y);
          if (am && los > .04 && e && !this.aimPt(u, e, tg, d.gun, am)) u.rl = .5; // 보이지만 포탄이 넘어가지 못한다
          else if (am && los > .04 && !this.blocked(u, null, tg, bal(d.gun, am))) {
            u[am]--; u.rl = GUN[d.gun].rl * (1.45 - u.xp * .13) * this.rng.range(.9, 1.15) * (u.crew && u.crew < d.crew ? 1.35 : 1) * (d.cls === 'gun' ? 1 + (1 - this.nOK(u) / u.men.length) : 1) * (gp.recoil ? 2.4 : 1) * (GUN[d.gun].auto ? clamp(.6 + D / 700, .7, 1.8) : 1) + (GUN[d.gun].auto ? 0 : clamp((D - 300) / 400, 0, 2.5)); // 멀면 탄착을 보고 고쳐 겨눈 뒤 쏜다
            this.shell(u, d.gun, e, tg, am, mv); u.shots++; if (u.cls === 'veh' && e && e.cls === 'inf' && am === 'he' && !GUN[d.gun].auto && u.shots % 3 === 0) u.rl += 3 + dist2d(u.x, u.y, e.x, e.y) / 160; // 흙먼지가 가라앉기를 기다려 효과를 살핀다
          }
        }
      } else if (!still && !mv) { const r = 8 * DEG * DT; if (u.arc) { const w = angDiff(u.h, u.arc.a), l = d.kind === 'tank' ? 9 : .18; u.tur += clamp(angDiff(u.tur, clamp(w, -l, l)), -r, r); } else u.tur += clamp(-u.tur, -r, r); }
      else if (u.arc && d.kind === 'tank') { const r = d.trv * DEG * DT; u.tur += clamp(angDiff(u.tur, angDiff(u.h, u.arc.a)), -r, r); }
    }
    // 박격포
    if (d.mort) {
      u.rl -= DT; const M = MORT[d.mort], tg = T0 || (u.it >= 0 ? this.units[u.it] : null);
      const laid = tg && !mv && u.dep >= 1 ? this.lay(u, Math.atan2(tg.y - u.y, tg.x - u.x)) : false; if (mv) u.tur = 0;
      if (laid && u.rl <= 0 && u.st === ST.OK && this.atGun(u)) {
        const D = dist2d(u.x, u.y, tg.x, tg.y), sm = T0 && T0.smoke, am = sm ? 'smk' : 'he';
        const obs = !T0 || this.losP(u, tg.x, tg.y) > .04 || (u.c2 && this.units.some(f => f.s === u.s && this.alive(f) && (this.D(f).hq || this.D(f).fo) && this.losP(f, tg.x, tg.y) > .05));
        if (u[am] > 0 && D > M.min && D < M.rng && obs) {
          u[am]--; u.rl = M.rl * this.rng.range(.9, 1.2); if (u.aimT !== (tg.id === undefined ? -2 : tg.id)) { u.aimT = tg.id === undefined ? -2 : tg.id; u.shots = 0; }
          const s = (D * .022 + 5) / (1 + u.shots * .3) + 4, x = tg.x + this.rng.gauss() * s, y = tg.y + this.rng.gauss() * s; u.shots++; u.shotT = this.t;
          const fl = 9 + D / 180; const P = this.tube(u); this.proj.push({ kind: 'arc', x0: P[0], y0: P[1], x1: x, y1: y, t0: this.t, t1: this.t + fl, he: M.he, cal: M.cal, src: u.id, smk: sm ? 1 : 0 });
          this.ev('mortar', { u: u.id, x: P[0], y: P[1], a: u.h + u.tur });
        }
      }
      if (tg) return;
    }
    // 대전차 휴대화기
    if (d.at && u.vt >= 0 && u.ap > 0 && !mv && u.st === ST.OK) {
      u.rl -= DT; const e = this.units[u.vt], m = u.men.find(q => q.ok); u.aim += DT * (1 - Math.min(this.shaken(u, m), 90) / 120) * (1 - .35 * this.puff(u, m)); const on = m && m.v < .3 && Math.abs(angDiff(m.h ?? u.h, Math.atan2(e.y - m.y, e.x - m.x))) < .2;
      if (on && u.rl <= 0 && u.aim > 2.5 + (u.shots ? 0 : 1) && !this.blocked(u, m, e)) { u.ap--; u.rl = GUN[d.at].rl; this.shellBy(u, m, d.at, e, e, 'ap', false); u.shots++; }
    }
    // 근접 대전차 공격
    if (u.cls === 'inf' && (u.faust || u.atg) && u.st === ST.OK && u.hide !== 1 && (u.atCd -= DT) <= 0) {
      let b = null, bd = 1e9; for (const id in u.spots) { const e = this.units[id]; if (e.cls !== 'veh' || !this.valid(u, +id, .1)) continue; const D = dist2d(u.x, u.y, e.x, e.y); if (D < bd && !this.blocked(u, null, e)) { bd = D; b = e; } }
      const fr = this.cfg.y < 44 ? 32 : this.cfg.y < 44.8 ? 60 : 90;
      if (b && u.faust && bd < fr * .9 && this.map.type(u.x, u.y) !== undefined) { u.faust--; u.atCd = 9; const m = u.men.filter(q => q.ok && !(q.wu > this.t) && !q.sg).sort((p, q) => dist2d(p.x, p.y, b.x, b.y) - dist2d(q.x, q.y, b.x, b.y)).find(q => !this.blocked(u, q, b)); if (m) { m.aa = Math.atan2(b.y - m.y, b.x - m.x); m.aT = this.t; } this.shellBy(u, m, 'faust', b, b, 'ap', false); this.txt(u, TR('판처파우스트!'), 1); }
      else if (b && u.atg && bd < 22) {
        u.atg--; u.atCd = 6; const p = .34 + u.xp * .05 - (b.spd > 2 ? .15 : 0), th = this.D(b).hs[0];
        this.ev('boom', { x: b.x + this.rng.range(-1, 1), y: b.y + this.rng.range(-1, 1), he: .5, cal: 60 }); this.scar(b, b.x + (u.x - b.x) * .02, b.y + (u.y - b.y) * .02, .5, 76, 1); this.addSupp(b, 25);
        if (this.rng.chance(p * (th > 60 ? .5 : 1))) this.rng.chance(.55) ? this.ko(b, this.rng.chance(.4), u.id) : this.damage(b, u.id);
        else this.txt(b, TR('대전차 수류탄'), 0);
      } else u.atCd = .7;
    }
    // 소화기
    const cx = u.it >= 0 ? this.units[u.it] : T0 && !T0.smoke ? T0 : null;
    if (u.cls === 'veh') {
      if ((d.mgs || !d.gun) && cx && u.sa > 0) {
        const ca = Math.atan2(cx.y - u.y, cx.x - u.x), D = dist2d(u.x, u.y, cx.x, cx.y), hr = Math.abs(angDiff(u.h, ca)), spg = d.gun && d.kind === 'spg', ok = D < 750 && (cx.id !== undefined || (this.tick + u.id) % 5 || this.losP(u, cx.x, cx.y) > .05);
        // 총마다 따로 쏜다. 0 동축(또는 지붕), 1 차체. 각이 맞지 않는 총은 쉰다
        for (const b of [0, 1]) {
          const T = b ? 'bwT' : 'atT', C = b ? 'bwM' : 'cm', on = b ? hr < (BOW[u.k] || 0) : spg ? hr < (ROOF[u.k] || 0) : Math.abs(angDiff(u.h + u.tur, ca)) < (d.gun ? .05 + 1.5 / D : .12); u[T] = (u[T] || 0) - DT; if (!on || !ok || u[T] > 0 || u.sa <= 0) continue; if (this.blocked(u, null, cx)) { u[T] = .5; continue; }
          const mk = this.vmg(u), W = SA[mk]; if (!(u[C] > 0)) u[C] = W.mag; const [n1, k, f] = this.cadence(W, D), nb = Math.min(n1, u[C]); this.burst(u, null, mk, cx, D, (mv ? .35 : 1) * f, nb, b); u[C] -= nb; u[T] = W.cd * k * this.rng.range(.85, 1.3) + nb * 60 / W.rpm + (u[C] <= 0 ? W.rl : 0);
        }
      }
      return;
    }
    if (!cx || u.cls === 'gun') { return; }
    if (mk === 'fast' || mk === 'slow' && !u.tf || (d.heavy && u.dep < 1)) return;
    const D = dist2d(u.x, u.y, cx.x, cx.y);
    const laid = !d.heavy || d.mort || this.map.bldAt(u.x, u.y) ? 1 : this.lay(u, Math.atan2(cx.y - u.y, cx.x - u.x)) && this.atGun(u);
    if (cx.id === undefined && (this.tick + u.id) % 20 === 0) cx.los = this.losP(u, cx.x, cx.y); if (cx.id === undefined && !(cx.los > .05)) return;
    const bh = this.map.bldAt(u.x, u.y), hvy = d.heavy && !d.mort, ld = hvy ? u.men.find(m => m.ok) : null, D0 = D, c0 = cx;
    if (D < 32 && u.gren > 0 && !mv && !u.as && !(bh && cx.cls && this.map.bldAt(cx.x, cx.y) === bh) && u.supp < 60 && (!cx.cls || cx.cls !== 'veh') && this.rng.chance(DT * .16) && !this.blocked(u, null, cx)) {
      u.gren--; const s = 1.5 + D * .1; const L = u.men.filter(m => m.ok && m.v < .5 && !m.du && !m.bz), gm = L.length ? this.rng.pick(L) : u.men.find(m => m.ok); gm.cd = Math.max(gm.cd, 2); this.ev('thr', { u: u.id, i: u.men.indexOf(gm), x: gm.x, y: gm.y }); this.proj.push({ kind: 'arc', gren: 1, x0: gm.x, y0: gm.y, x1: cx.x + this.rng.gauss() * s, y1: cx.y + this.rng.gauss() * s, t0: this.t + .87, t1: this.t + 3, he: .13, cal: 30, src: u.id });
    }
    for (const m of u.men) {
      if (!m.ok || m.du || m.bz) continue; m.cd -= DT; if (this.t - (m.qS ?? -9) < .3) continue; if (m.cd > 0 || m.wu > this.t) continue; if (!mv && m.v > .5) { m.cd = .3; continue; } // 자리로 뛰는 중
      if (m.v > .5 && (m.p === POSE.CRAWL || Math.abs(angDiff(m.a ?? m.h, Math.atan2(c0.y - m.y, c0.x - m.x))) > 1.9)) { m.cd = .4; continue; } // 기면서, 또는 등 뒤로는 못 쏜다
      let cx = c0, D = D0; if (m.tr) { m.cd = .4; continue; } const ib = this.map.inB(m.x, m.y); if (ib && (mv || ib !== bh) && !(c0.cls && this.map.inB(c0.x, c0.y) === ib)) { m.cd = .5; continue; } if (ib && u.as && !(m.wi >= 0)) { m.cd = .5; continue; } if (bh && !mv) { const c0 = cx.cls && this.map.bldAt(cx.x, cx.y) === bh ? null : cx; if (!this.atWin(m, bh)) { m.cd = .6; continue; } cx = this.winTarget(u, m, c0, m === ld); if (!cx) { m.cd = .6; continue; } if (cx !== c0) D = dist2d(u.x, u.y, cx.x, cx.y); m.et = cx.id ?? -1; m.eT = this.t; }
      if (m === ld && !laid) { m.cd = .1; continue; }
      const w = SA[m.w]; if (D > w.rng || u.sa <= 0) { m.cd = 1; continue; } if (this.blocked(u, m, cx)) { m.cd = .6; continue; }
      if (u.st === ST.PIN && this.rng.chance(.4 + .45 * smooth(20, 80, this.shaken(u, m)))) { m.cd = w.cd; continue; }
      if (bh && !mv && m.wi >= 0 && bh.wn[m.wi]) { const w = bh.wn[m.wi]; if (Math.abs(angDiff(m.h, this.winPos(w, Math.atan2(cx.y - w.y, cx.x - w.x), m, m === ld)[2])) > (m === ld ? .05 : .35)) { m.cd = .1; continue; } } // 창에서도 먼저 겨눈다
      if (m.v <= .5 && !bh && m !== ld) { const a = Math.atan2(cx.y - m.y, cx.x - m.x); m.aa = a; m.aT = this.t; if (Math.abs(angDiff(m.h, a)) > .5) { m.cd = .1; continue; } } // 몸부터 돌려 겨눈다
      const [n1, k, f] = this.cadence(w, D), nb = Math.min(n1, m.mag); this.burst(u, m, m.w, cx, D, f * (m.v > .5 ? (m.p === POSE.RUN ? .11 : .22) : mv ? .75 : 1) * (m.wl === 'arm' ? .7 : 1), nb); m.mag -= nb;
      m.cd = w.cd * k * this.rng.range(.75, 1.35) * (m.v > .5 ? 2.4 : 1) * (1 + Math.min(this.shaken(u, m), 80) / 70) * (u.sa < u.sa0 * .15 ? 2.5 : 1) + (w.rpm ? nb * 60 / w.rpm : 0);
      if (m.mag <= 0) { m.mag = w.mag; m.cd += w.rl * (1.25 - u.xp * .08); m.rlT = this.t + m.cd; this.ev('rel', { u: u.id, x: m.x, y: m.y, w: m.w, i: u.men.indexOf(m), d: +((w.rpm ? nb * 60 / w.rpm : .1) + (w.rpm ? .45 : 1.5)).toFixed(2) }); }
    }
  }
  // 한 발씩 실제로 날려 보낸다. 겨눈 병사에서 벗어난 탄은 그 방향으로 계속 날아가 다른 병사, 벽, 나무, 땅에 맞는다
  // 스스로 쏠 때 보병에게 고폭탄을 아끼는가. 직접 찍은 표적과 지면 사격에는 따지지 않는다
  spare(u, e, d) {
    const q = this.D(e), D = dist2d(u.x, u.y, e.x, e.y); if (D < 60) return false; const key = q.sup || q.at || e.faust, spg = d.kind === 'spg', n = (this.seenMen(u, e) || []).length;
    if (e.supp > 85 && !spg) return true; // 이미 머리를 못 든다. 기관총이면 된다
    if (u.he <= d.he * .25 && !key) return true; // 남은 고폭탄은 기관총과 대전차 화기 몫이다
    return !key && n < 2 && D > 120;
  }
  // 이 거리에서 한 번에 쏠 발수, 간격 배수, 끊어 쏠 때의 정확도
  cadence(w, D) {
    const c = cadOf(w), T = CAD[c], d = D * CADH[c] / w.half; let i = 1; while (i < T.length - 1 && d > T[i][0]) i++; const [a, b] = [T[i - 1], T[i]], q = clamp((d - a[0]) / (b[0] - a[0]), 0, 1), f = lerp(a[1], b[1], q);
    const n = w.b === 1 ? 1 : Math.max(1, Math.round(w.b * f * this.rng.range(.7, 1.3))); const k = lerp(a[2], b[2], q); return [n, k, (n < w.b ? 1 + .45 * (1 - n / w.b) : 1) * (k > 1 ? 1 + .6 * (k - 1) : 1)]; // 끊어서 천천히 겨눠 쏘면 한 발 한 발은 더 정확하다
  }
  // 침착한 조준 0~1: 멈춰서 같은 표적을 몇 초 겨누면 정확해지고, 총알이 날아들면 금세 흐트러진다
  // 숨이 찬 병사는 더 오래 걸리고, 탄이 스친 병사일수록 크게 흐트러진다 (js/body.js)
  steady(u, m) { return smooth(1, 8 + (m ? VIGOR.wind * this.puff(u, m) : 0), this.t - Math.max(u.itT ?? this.t, u.mvT ?? -99, m && m.rnT || -99)) * (1 - smooth(4, 34, this.shaken(u, m))); }
  burst(u, m, wk, tg, D, af, nb, bw) {
    const w = SA[wk], r = this.rng, M = this.map; u.sa = Math.max(0, u.sa - nb); u.shotT = this.t; if (m) m.ft = this.t;
    const mx = m ? m.x : u.x, my = m ? m.y : u.y, pe = w.p * Math.pow(.5, D / w.half) * (.7 + u.xp * .15) * af * (1 - Math.min(this.shaken(u, m), 85) / 110);
    const pt = tg.id === undefined, veh = tg.cls === 'veh', ax = tg.x + (veh ? 0 : r.gauss() * (1.2 + D * .008)), ay = tg.y + (veh ? 0 : r.gauss() * (1.2 + D * .008));
    const oz = M.hAt(mx, my) + (u.cls === 'veh' ? this.D(u).dim[2] * .75 : (m ? m.z || 0 : this.floor(u)) + (MBODY[m ? m.p : 0] || MBODY[0])[3]), sg = D * MIL[wk] / 1000 * (1.3 - u.xp * .15) * (1 + HASTY * (1 - (m && m.v > .5 ? 0 : this.steady(u, m)))) * (m ? 1 + VIGOR.sway * this.puff(u, m) : 1) * (1 + (D / w.half / 6) ** 2) / Math.sqrt(af * (1 - Math.min(this.shaken(u, m), 85) / 110)) + .04, ga = nb > 1 ? .84 : 0, gb = Math.sqrt(1 - ga * ga), gx = r.gauss() * ga, gy = r.gauss() * ga; // 연발은 한 덩어리로 묶여 날아간다: 조준의 어긋남(ga)은 함께, 총의 떨림(gb)은 따로
    let L = null; if (veh && !pt && tg.pax.length) { L = this.riders(tg); if (!L.length) L = null; } if (!pt && !veh) { const e = tg, eb = M.bldAt(e.x, e.y), same = eb === M.bldAt(u.x, u.y), ba = Math.atan2(my - e.y, mx - e.x); L = (this.seenMen(u, e) || []).filter(q => !(eb && !same && M.inB(q.x, q.y) && !(this.atWin(q, eb) && this.covers(eb.wn[q.wi], ba)) || M.wall(mx, my, M.hAt(mx, my) + (m ? m.z || 0 : 0) + 1.2, q.x, q.y, M.hAt(q.x, q.y) + (q.z || 0) + 1))); if (!L.length) L = null; }
    const tb = M.bldAt(tg.x, tg.y), tf = tb ? r.int(0, tb.fl - 1) : 0, k0 = L ? r.int(0, L.length - 1) : 0, near = this.near(u, mx, my, L ? tg.x : ax, L ? tg.y : ay, D), hits = [], pts = [];
    const lo = w.lo || 1; // 독일 기관총: 앞에 이는 흙먼지를 보고 탄착을 끌어올리므로 낮게 빗나가는 탄이 적다
    const bp = (BIPOD[wk] || 0) * Math.sqrt(clamp((D - 100) / 400, 0, 1)); // 양각대: 반동에 총이 튀어 길게 쏠수록, 멀수록 탄이 벌어진다
    for (let j = 0; j < nb; j++) {
      const sj = sg * (1 + bp * (.4 + .6 * Math.min(1, j / 6))); let x = ax, y = ay, z; const q = L && L[(k0 + (nb > 5 ? Math.floor(j / 3) : 0)) % L.length];
      if (q) { const B = MBODY[q.p] || MBODY[0]; x = q.x; y = q.y; z = M.hAt(x, y) + (q.z || 0) + (B[1] + B[2]) / 2; } else z = M.hAt(x, y) + (veh ? this.D(tg).dim[2] * .55 : (tg.cls ? this.floor(tg) : tb ? tf * 3 : 0) + (tb ? 1.3 : .6));
      const dv = gy + r.gauss() * gb, Da = Math.max(3, dist2d(mx, my, x, y)), ld = tg.spd ? r.gauss() * tg.spd * Da / w.mv * .6 : 0, h = this.bullet(u, mx, my, oz, Math.atan2(y - my, x - mx) + ((gx + r.gauss() * gb) * sj + ld) / Da, z + dv * (dv < 0 ? lo : 1) * sj * .8, Da, w.mv, near);
      pts.push(+h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2), h.k); if (h.e) { h.j = j; hits.push(h); }
    }
    this.ev('sa', { u: u.id, x: mx, y: my, tx: L ? +L[k0].x.toFixed(2) : ax, ty: L ? +L[k0].y.toFixed(2) : ay, w: wk, n: nb, i: m ? u.men.indexOf(m) : -1, p: m ? m.p : -1, b: pts, bw: bw ? 1 : 0 }); this.tally(u.id, 'n', nb);
    for (const e of this.units) {
      if (e.s === u.s || !this.alive(e)) continue;
      const q = dist2d(e.x, e.y, tg.x, tg.y), main = !pt && e.id === tg.id; if (!main && q > 12) continue;
      const f = main ? 1 : (pt ? .55 : .3) * (1 - q / 14); if (f <= 0) continue;
      if (e.cls === 'veh') {
        const d = this.D(e); if (main || pt) { this.addSupp(e, d.open ? 1.5 : .3); if (main || q < 6) { e.hsT = this.t; if (e.ht && r.chance(pe * nb * f * .09)) { this.hatchHit(e, TR('피격')); continue; } } }
        if ((d.open || d.hs[0] < 8) && r.chance(pe * nb * f * (d.open ? .1 : .04))) { e.crew--; this.txt(e, TR('승무원 피격'), 2); if (e.pax.length && r.chance(.5)) { const p = this.units[e.pax[0]], i = p.men.findIndex(x => x.ok); if (i >= 0) this.casualty(p, i, u.id); } if (e.crew < 1) this.bail(e); }
        if (e.pax.length && !d.pax) this.scatter(e, nb * w.pow * f * .5);
        continue;
      }
      this.underFire(e, nb * w.pow * f * .62 * (e.men.length < 5 ? 1.15 : 1) * Math.min(1, .35 + pe * 14), this.byShots(e, mx, my, pts));
    }
    for (const h of hits) if (this.active(h.e)) { const q = h.e.men[h.i]; this.tally(u.id, 'h'); if (!q.ok) continue; const kh = q.kh; this.hitAt(q, Math.atan2(h.y - my, h.x - mx), h.x, h.y, h.z, w.pow); if (this.shotAt(h.e, h.i, u.id, 1)) { q.kh = kh; pts[h.j * 4 + 3] = 7; this.ev('grz', { u: h.e.id, i: h.i, a: +Math.atan2(h.y - my, h.x - mx).toFixed(2), d: +(h.j * (w.rpm ? 60 / w.rpm : 0) + dist2d(mx, my, h.x, h.y) / w.mv).toFixed(2) }); } }
  }
  // 탄이 지나갈 길 가까이에 있는 적 병사와 차량
  near(u, x, y, tx, ty, D) {
    const c = (tx - x) / D, s = (ty - y) / D, I = [], V = []; // 간격이 넓은 분대는 중심에서 멀리까지 퍼져 있다
    for (const e of this.units) {
      if (e.st === ST.OFF || e.st === ST.RIDE && !this.ext(e) || e.st === ST.GONE || e.id === u.id) continue; const dx = e.x - x, dy = e.y - y, f = dx * c + dy * s; const far = e.sh === undefined ? 0 : 90; if (f < 2 - 34 - far || f > D + 240 + far) continue;
      if (Math.abs(dy * c - dx * s) > 36 + far + f * .03) continue;
      if (e.cls === 'veh') { if (e.s !== u.s || !this.alive(e)) V.push(e); } else if (e.s !== u.s && this.active(e) && e.st !== ST.SURR) I.push(e);
    }
    return { I, V };
  }
  // 탄 하나의 길. zt: 거리 Da 에서의 높이. 돌려주는 k: 0 허공 1 땅 2 벽 3 나무 4 병사 5 차량 6 방패
  bullet(u, x0, y0, z0, a, zt, Da, mv, nr) {
    const M = this.map, r = this.rng, c = Math.cos(a), s = Math.sin(a), g = 4.9 / (mv * mv) * 1.7, zs = q => z0 + (zt - z0) * q / Da + g * q * (Da - q), out = (q, k) => ({ x: x0 + c * q, y: y0 + s * q, z: zs(q), k }), b0 = M.inB(x0, y0);
    let S = Math.min(Da + 220, 1100), H = { k: 0 }, he = null, hb = null;
    for (const e of nr.V) { const dx = e.x - x0, dy = e.y - y0, f = dx * c + dy * s, d = this.D(e).dim, t = Math.abs(angDiff(e.h, a)), w = (Math.abs(Math.sin(t)) * d[0] + Math.abs(Math.cos(t)) * d[1]) / 2; if (f < 4 || f > S || Math.abs(dy * c - dx * s) > w) continue; const z = zs(f) - M.hAt(e.x, e.y); if (z > .1 && z < d[2] * (e.pax.length && !this.D(e).pax ? .5 : .95)) { S = f - d[1] * .4; H = { k: 5 }; } }
    for (const e of nr.I) {
      for (let i = 0; i < e.men.length; i++) {
        const m = e.men[i]; if (!m.ok || m.du === 2) continue; const dx = m.x - x0, dy = m.y - y0, f = dx * c + dy * s; if (f < 1.5 || f >= S) continue; const B = MBODY[this.eff(m)] || MBODY[0]; if (Math.abs(dy * c - dx * s) > B[0]) continue;
        const z = zs(f) - M.hAt(m.x, m.y) - (m.z || 0); if (z < B[1] || z > B[2]) continue; const mb = M.bldAt(m.x, m.y), mi = M.inB(m.x, m.y); if (mi && mi !== b0 && !(this.atWin(m, mi) && this.covers(mi.wn[m.wi], a + Math.PI))) continue;
        S = f; he = [e, i, m]; hb = mi;
      }
    }
    const st = 3; let wood = null; const wl = S > 0 && M.wall(x0, y0, z0, x0 + c * S, y0 + s * S, zs(S), 0, hb); if (wl) { S = Math.max(.1, wl[0] * S - .05); he = null; H = { k: 2 }; } // 길 전체에서 벽에 막힌다
    for (let q = st; q < S; q += st) {
      const x = x0 + c * q, y = y0 + s * q; if (x < 0 || y < 0 || x > M.W || y > M.H) { S = q; he = null; H = { k: 0 }; break; }
      const k = M.ci(x, y), b = M.b[k], z = zs(q), gz = M.hAt(x, y);
      if (b < 0 && z <= gz && (q > Da * .7 || q > Da - 30)) { let lo = q - st, hi = q; for (let n = 0; n < 5; n++) { const h = (lo + hi) / 2; zs(h) <= M.hAt(x0 + c * h, y0 + s * h) ? hi = h : lo = h; } S = lo; he = null; H = { k: 1 }; break; }
      if (q > Da + 2 && M.t[k] === T.FOREST && z < gz + 9 && r.chance(.12)) { this.trunks(x, y, (tx, ty) => { const f = (tx - x0) * c + (ty - y0) * s, d = Math.abs((ty - y0) * c - (tx - x0) * s); if (f > Da + 2 && f < S && d < .9 && (!wood || f < wood)) wood = f; }); if (wood) { S = Math.max(q - st, wood - .2); he = null; H = { k: 3 }; break; } }
    }
    if (he && he[2].sg) { const [e, i] = he, c = this.units[e.car]; if (Math.abs(angDiff(c.h, a)) > 2.2 && r.chance(.6)) return out(S - .5, 5); const o = out(S, 4); o.e = e; o.i = i; return o; } // 전차 위의 병사는 가릴 것이 없다. 앞에서 오는 탄은 포탑이 얼마쯤 막는다
    if (he) {
      const [e, i, m] = he, hole = m.cv === 1 || m.tn || hb, front = e.cls === 'gun' && !(e.gp && e.gp.shield) && Math.abs(angDiff(e.h + e.tur, a + Math.PI)) < 1;
      if (front && r.chance(.55)) { if (r.chance(.02)) this.gunPart(e, 'sight'); const o = out(S - 1.2, 6); return o; }
      if (!hole && r.chance(M.cover(m.x, m.y) * (M.fort[M.ci(m.x, m.y)] ? .7 : .92))) return out(S - .5, M.type(m.x, m.y) === T.FOREST ? 3 : 1);
      const o = out(S, 4); o.e = e; o.i = i; return o;
    }
    return out(S, H.k);
  }
  shell(u, gk, e, tg, am, mv) {
    const g = GUN[gk], D = Math.max(5, dist2d(u.x, u.y, tg.x, tg.y)), a = Math.atan2(tg.y - u.y, tg.x - u.x), r = this.rng;
    u.recT = this.t; u.shotT = this.t;
    const f = (g.disp || 1) * (1.4 - u.xp * .17) * (1 + Math.min(u.supp, 90) / 110) / Math.min(2.6, 1 + u.shots * .45) * (mv ? 4.5 : 1) * (u.gp ? (u.gp.sight ? 2.4 : 1) * (u.gp.gear ? 1.4 : 1) : 1);
    const km = D / 1000, lat = r.gauss() * (km * 1.8 + .16) * f * (g.heat ? 7 : 1), pr = { kind: 'dir', g: gk, am, x0: u.x, y0: u.y, z0: this.eyeZ(u) - .3, src: u.id, t0: this.t, hit: -1 }, B0 = bal(gk, am), xp = 1.4 - u.xp * .17;
    // 거리 눈대중: 첫 발은 거리를 잘못 짚은 만큼 짧거나 길다. 탄착을 보며 고쳐 쏘고, 움직이는 표적은 고치기 어렵다
    if (!(u.shots > 0) || u.re === undefined) u.re = r.gauss() * .16 * xp * (g.disp || 1) * (u.gp && u.gp.sight ? 1.6 : 1); else u.re = u.re * (mv || e && e.spd > 2 ? .75 : .42) + r.gauss() * .02; u.re = clamp(u.re, -.45, .45);
    const de = g.heat ? 0 : balY(B0, D * (1 + u.re)) / (1 + u.re) - balY(B0, D); // 잘못 짚은 거리로 조준했을 때 표적 앞에서의 높이 차이
    const layV = k => g.heat ? r.gauss() * (km * 2.8 * Math.pow(780 / g.vel, .3) * Math.pow(km + .05, .25) + .1) * f * k : de + r.gauss() * (km * 2.4 + .08) * f;
    let ix, iy, iz, far = 0;
    if (e && e.cls === 'veh') {
      const H = this.D(e).dim[2], as = angDiff(e.h, a + Math.PI), T = balT(B0, D);
      const gz = this.map.hAt(e.x, e.y), ap = this.aimPt(u, e, tg, gk, am), hd = !this.map.ground(u.x, u.y, this.eyeZ(u), e.x, e.y, gz + H * .35) || ap && ap[2] > H * .5, z0 = hd ? .55 * H : .06 * H;
      const lead = e.spd * Math.abs(Math.sin(as)) * r.gauss() * D / g.vel * .55;
      const vz = layV(5), z = (z0 + H * .94) / 2 + vz, lt = lat + lead;
      const px = e.x + Math.cos(e.h) * e.spd * T, py = e.y + Math.sin(e.h) * e.spd * T; pr.a = Math.atan2(py - u.y, px - u.x); pr.lt = lt; pr.dz = z; pr.th = (gz + z - pr.z0 + balY(B0, D)) / D; pr.sl = pr.th - balS(B0, D);
      const h = z > z0 ? this.trace(pr, e, px, py) : null, ca = Math.cos(pr.a), sa = Math.sin(pr.a);
      if (h) { pr.hit = e.id; ix = h.w[0]; iy = h.w[2]; iz = h.w[1]; }
      else { far = 1; ix = u.x + ca * D - sa * lt; iy = u.y + sa * D + ca * lt; } // 빗나간 탄은 땅이나 벽에 닿을 때까지 날아간다
      this.addSupp(e, 3);
    } else if (e && e.cls === 'gun') { // 화포: 방패와 포신을 겨눈다. 구덩이에 들어앉은 포는 아래쪽이 가려진다
      const B = this.gunBox(e), ap = this.aimPt(u, e, tg, gk, am), z0 = ap && ap[2] > .7 ? .6 : this.map.fort[this.map.ci(e.x, e.y)] && !this.D(e).big ? .4 : .05, vz = layV(3), z = (z0 + B.h) / 2 + vz, gz = this.map.hAt(e.x, e.y); pr.a = a; pr.lt = lat; pr.dz = z;
      const hit = Math.abs(lat) < B.w && z > z0 && z < B.h, q = hit ? D - .4 : z <= z0 ? D - Math.min(1 + (z0 - z) * 9, 25) : this.overB(u, a, D, D + Math.min(2 + (z - B.h) * 13, 45), pr);
      if (hit) { pr.hit = e.id; pr.gx = e.x; pr.gy = e.y; iz = gz + z; } ix = u.x + Math.cos(a) * q - Math.sin(a) * lat; iy = u.y + Math.sin(a) * q + Math.cos(a) * lat;
    } else {
      let up = .2, a1 = a, D1 = D; if (e && !this.map.bldAt(e.x, e.y)) { const p = this.aimPt(u, e, tg, gk, am); if (p) { tg = { x: p[0], y: p[1] }; up = p[2]; a1 = Math.atan2(p[1] - u.y, p[0] - u.x); D1 = Math.max(3, dist2d(u.x, u.y, p[0], p[1])); } } // 보병은 분대 중심이 아니라 눈에 띈 병사를 겨눈다
      const b = this.map.bldAt(tg.x, tg.y), l2 = lat * .8, q = g.heat ? r.gauss() * (D * .016 + 1.2) * f * .75 : D * u.re * .085 + r.gauss() * (D * .007 + 1.2) * f;
      if (b && Math.abs(l2) < 4 + b.w * 2) { ix = tg.x - Math.sin(a) * l2 - Math.cos(a) * 2; iy = tg.y + Math.cos(a) * l2 - Math.sin(a) * 2; pr.bl = b.id; iz = b.z + (e ? this.floor(e) : r.int(0, b.fl - 1) * 3) + 1.4; }
      else { pr.a = a1; ix = u.x + Math.cos(a1) * (D1 + q) - Math.sin(a1) * l2; iy = u.y + Math.sin(a1) * (D1 + q) + Math.cos(a1) * l2; iz = this.map.hAt(ix, iy) + up; }
    }
    const z1 = iz === undefined ? this.map.hAt(ix, iy) + .2 : iz, L0 = Math.max(1, dist2d(u.x, u.y, ix, iy)), th = far ? pr.th : (z1 - pr.z0 + balY(B0, L0)) / L0, F = this.arc(u.x, u.y, pr.z0, (ix - u.x) / L0, (iy - u.y) / L0, th, B0, far ? 1e4 : L0, far || pr.hit >= 0);
    if (F.k) { ix = u.x + (ix - u.x) / L0 * F.x; iy = u.y + (iy - u.y) / L0 * F.x; iz = F.z; if (!far) { pr.hit = -1; delete pr.gx; delete pr.gy; } if (F.b) pr.bl = F.b.id; else if (!far) delete pr.bl; }
    pr.x1 = ix; pr.y1 = iy; pr.z1 = iz === undefined ? z1 : iz; pr.t1 = this.t + balT(B0, F.x); if (pr.a === undefined) pr.a = a; pr.d = D;
    if (g.cal >= 75 && !g.heat && this.ground !== 'mud' && u.cls !== 'inf') this.haze('d', u.x + Math.cos(a) * 7, u.y + Math.sin(a) * 7, 2 + g.cal / 60, 2.6, .5); // 포구 폭풍이 일으킨 먼지
    this.tally(u.id, 'sn'); this.proj.push(pr); this.ev('gun', { u: u.id, g: gk, x: u.x, y: u.y, a, x1: pr.x1, y1: pr.y1, z0: pr.z0, z1: pr.z1, t1: pr.t1, b: B0 });
  }
  // 포탄이 실제로 닿을 수 있는 조준점 [x, y, 땅에서의 높이]. 능선이나 건물에 걸리면 더 높은 곳, 다른 병사를 고른다. 없으면 null
  aimPt(u, e, tg, gk, am) {
    const M = this.map, B = bal(gk, am), z0 = this.eyeZ(u) - .3, P = [], H = e && e.cls === 'veh' ? this.D(e).dim[2] : 0, ok = (x, y, h) => { const L = Math.max(1, dist2d(u.x, u.y, x, y)), z = M.hAt(x, y) + h, F = this.arc(u.x, u.y, z0, (x - u.x) / L, (y - u.y) / L, (z - z0 + balY(B, L)) / L, B, L, !!H); return !F.k; };
    if (H) P.push([e.x, e.y, H * .4], [e.x, e.y, H * .75]);
    else if (e && e.cls === 'gun') P.push([e.x, e.y, .5], [e.x, e.y, 1]);
    else if (e && !M.bldAt(e.x, e.y)) { const L = this.seenMen(u, e) || [], n = L.length, k = Math.floor(this.t * 3) + u.id; for (let i = 0; i < Math.min(n, 4); i++) { const m = L[(k + i) % n]; P.push([m.x, m.y, .2 + (m.z || 0)], [m.x, m.y, (m.z || 0) + (MBODY[m.p] || MBODY[0])[2] * .8]); } P.push([e.x, e.y, .2]); }
    else return [tg.x, tg.y, 1.4]; // 건물과 땅은 겨눈 곳 그대로
    return P.find(p => ok(...p)) || null;
  }
  // 포탄이 그리는 곡선을 따라가 처음 닿는 곳. (c,s) 방향, th 포구 기울기, B 탄도, L 겨눈 곳까지의 거리. 돌려주는 k: 0 겨눈 곳에 닿음 1 땅 2 벽 3 전장 밖
  arc(x0, y0, z0, c, s, th, B, L, veh) {
    const M = this.map, h = x => z0 + x * th - balY(B, x), st = 4, E = L < 1e4 ? L - 6 : 6000; let X = L, k = 0;
    for (let x = 24; x < E; x += st) {
      const px = x0 + c * x, py = y0 + s * x; if (px < -150 || py < -150 || px > M.W + 150 || py > M.H + 150) { X = x; k = 3; break; }
      if (h(x) < M.hAt(px, py) - (L < 1e4 ? .35 : 0)) { let lo = x - st, hi = x; for (let n = 0; n < 5; n++) { const q = (lo + hi) / 2; h(q) < M.hAt(x0 + c * q, y0 + s * q) ? hi = q : lo = q; } X = lo; k = 1; break; }
    }
    if (X > 6000) { X = 6000; k = 3; }
    const w = M.wall(x0, y0, z0, x0 + c * X, y0 + s * X, h(X), veh ? -1e9 : 0, null, q => h(q * X)); if (w) { const q = Math.max(1, w[0] * X - .3); return { x: q, z: h(q), k: 2, b: w[1] }; }
    return { x: X, z: h(X), k };
  }
  // 표적을 넘어간 포탄이 뒤쪽 건물에 걸리는가
  overB(u, a, D, q, pr) { for (let s = D + 3; s < q; s += 3) { const b = this.map.bldAt(u.x + Math.cos(a) * s, u.y + Math.sin(a) * s); if (b && !b.dead) { pr.bl = b.id; return s - 1; } } return q; }
  updProj() {
    const P = this.proj; if (!P.length) return; this.proj = [];
    for (const p of P) {
      if (this.t < p.t1) { this.proj.push(p); continue; }
      if (p.kind === 'arc') { this._shut = p.inb >= 0 ? this.map.bld[p.inb] : null; p.smk ? this.smoke(p.x1, p.y1, 13, 75) : this.blast(p.x1, p.y1, p.he, p.cal, p.src, -1, 1, 1, p.iz); this._shut = null; continue; }
      if (p.kind === 'bomb') { const B = BOMB[p.b]; this.blast(p.x1, p.y1, B.he, B.cal, -1, -1, 2, .8); continue; } if (p.kind === 'rkt') { this.blast(p.x1, p.y1, RS82.he, RS82.cal, -1, -1, 2); continue; }
      const g = GUN[p.g];
      if (p.hit >= 0 && this.units[p.hit].st !== ST.OFF && (p.gx !== undefined ? this.gunHit(p, g, this.units[p.hit]) : this.impact(p, g, this.units[p.hit]))) continue;
      else if (p.am === 'smk') this.smoke(p.x1, p.y1, 11, 60);
      else if (p.am === 'he' || g.heat) {
        this.blast(p.x1, p.y1, g.he, g.cal, p.src, -1, 0, g.heat ? .35 : 1, p.z1);
        if (p.bl !== undefined) this.hitBld(this.map.bld[p.bl], g.he * 22 + g.cal * .06);
      } else this.ev('dust', { x: p.x1, y: p.y1, cal: g.cal });
    }
  }
  hitBld(b, v) { if (!b || b.dead) return; b.hp -= v; if (b.hp <= 0) { this.map.collapse(b, this.t); this.ev('collapse', { b: b.id, x: b.x, y: b.y }); for (const u of this.units) if (this.alive(u) && u.cls !== 'veh' && Math.abs(u.x - b.x) < b.w * 4 && Math.abs(u.y - b.y) < b.h * 4) { u.men.forEach((m, i) => { if (m.ok && this.rng.chance(.35)) this.casualty(u, i, -1); }); if (this.alive(u)) this.addSupp(u, 80); u.f = 0; for (const m of u.men) { m.z = 0; m.wi = -1; delete m.tr; delete m.dr; } } } }
  // 포탄의 궤적을 표적 차량의 좌표계로 옮긴다
  local(p, e, x, y) {
    const B = hullBasis(this.map, x, y, e.h), sl = p.sl || 0, n = Math.hypot(1, sl), D = [Math.cos(p.a) / n, sl / n, Math.sin(p.a) / n], P = [-Math.sin(p.a) * p.lt, p.dz, Math.cos(p.a) * p.lt], R = vehGeo(e.k).r;
    return { B, o: inv3(B, V3.sub(P, V3.mul(D, R))), d: inv3(B, D) };
  }
  trace(p, e, x, y) {
    const { B, o, d } = this.local(p, e, x, y), h = vehRay(e.k, o, d, this.D(e).gun ? e.tur : 0)[0]; if (!h) return null;
    const w = mul3(B, h.part ? fromTur(h.p, vehGeo(e.k).piv, e.tur) : h.p); return { h, w: [x + w[0], this.map.hAt(x, y) + w[1], y + w[2]] };
  }
  // 차량에 탄흔을 남긴다
  mark(e, recs, g, src, D) { const L = e.hl || (e.hl = []); for (const q of recs) { q.t = +this.t.toFixed(2); q.g = g; if (src >= 0) q.s = src; if (D) q.D = Math.round(D); L.push(q); } while (L.length > 60) L.shift(); }
  impact(p, g, e) {
    if (p.dz === undefined) { p.dz = this.D(e).dim[2] * (p.v || .5); p.lt = 0; } // 이전 판 저장 파일의 날아가던 포탄
    const r = this.rng, src = p.src, S = this.units[src] || { id: -1, s: p.s, x: p.x0, y: p.y0 }, { B, o, d } = this.local(p, e, e.x, e.y), live = this.alive(e);
    const pen = (p.am === 'he' ? g.cal * (g.cal > 100 ? .45 : .32) : penAt(g, p.d)) * (1 + r.gauss() * .07), { rec, out } = shellHit(e.k, o, d, this.D(e).gun ? e.tur : 0, g, p.am, pen, r, this.cfg.y);
    if (!out) { p.hit = -1; const q = r.range(8, 30); p.x1 += Math.cos(p.a) * q; p.y1 += Math.sin(p.a) * q; return false; } // 그사이 움직여 빗나갔다
    this.tally(src, 'sh'); this.mark(e, rec, p.g, src, p.d); const gz = this.map.hAt(e.x, e.y), wp = v => { const w = mul3(B, v); return [e.x + w[0], gz + w[1], e.y + w[2]]; }, w = wp(out.p), n = mul3(B, out.n), rf = mul3(B, out.ref), K = out.r, pct = v => +v.toFixed(3);
    if (p.am === 'he' || g.heat) this.blast(w[0], w[2], g.he * .8, g.cal, src, e.id, 0, g.heat ? .35 : 1);
    const ev = { u: e.id, x: pct(w[0]), y: pct(w[2]), z: pct(w[1]), cal: g.cal, r: K, zn: out.z, n: n.map(pct), rf: rf.map(pct), run: rec.some(q => q.r === 'run') ? 1 : 0 }; if (K === 'pen') ev.pen = 1; if (K === 'ric') ev.ric = 1; if (p.am === 'he') ev.he = 1; if (g.heat) ev.heat = 1; this.ev('hit', ev);
    if (!live) return true;
    if (e.pax.length) this.scatter(e, 20 + g.cal * .2); this.addSupp(e, 12 + g.cal * .15); S.hits = (S.hits || 0) + 1; const nm = zoneName(e.k, out.z), q = out.k || 0, dm = this.D(e), light = dm.dim[0] < 5;
    if (out.trk && !e.immob) { e.immob = 1; e.orders = []; e.trk = this.t; this.txt(e, TR('궤도 파손'), 2); if (S.s !== e.s) this.evade(e, S); }
    if (K === 'run' || K === 'skirt') { if (!out.trk) this.txt(e, TR`${nm} 명중`, 0); return true; }
    if (K === 'gun') { if (g.cal > 30 && !e.gunOut && dm.gun && r.chance(.45)) { e.gunOut = 1; this.txt(e, TR('포신 파손'), 2); } else this.txt(e, TR('포신 명중'), 1); return true; }
    const pre = out.via ? TR`${out.via} 도탄 → ` : '';
    if (K === 'pen') {
      const C = out.comps, last = rec[rec.length - 1]; last.in = C; let pw = clamp(.2 + g.cal / 230 + (q - 1) * .22, .12, .95) * (g.cal < 25 ? .45 : 1) * (g.cal < 40 && !light ? .75 : 1);
      pw *= C.includes('ammo') ? 1.12 : C.includes('crew') ? 1 : C.includes('eng') ? .8 : .55; this.txt(e, TR`${pre}${nm} 관통`, 2);
      if (r.chance(Math.min(.96, pw))) { const fuel = (LAY[e.k] || LAY0)[3] ? .75 : .5, am = C.includes('ammo') && r.chance(.45), fi = C.includes('eng') && r.chance(fuel); last.ko = 1; if (am) this.txt(e, TR('탄약 유폭'), 3); else if (fi) this.txt(e, TR('기관실 화재'), 3); this.ko(e, am || fi || r.chance(.3), src); }
      else { this.damage(e, src, C); if (this.alive(e)) this.evade(e, S); }
    } else if (K === 'part') { this.txt(e, TR`${pre}${nm} 부분 관통`, 1); this.addSupp(e, 22); if (r.chance(.35)) this.damage(e, src, out.h && out.h.part ? ['crew', 'gun'] : out.z[0] === 'r' ? ['eng'] : ['crew', 'trans']); if (this.alive(e)) this.evade(e, S); }
    else {
      this.txt(e, `${pre}${nm}${TR.lang === 'ko' ? ' ' : ': '}${RESN[K]}`, 0);
      if (out.z === 'vp' || rec[rec.length - 1].vp) { if (r.chance(.4)) { e.crew--; e.mor -= 12; this.txt(e, TR('관측창 피격 · 승무원 부상'), 2); if (e.crew < 1) this.bail(e); } }
      else if (g.cal >= 100 && r.chance(.22)) this.damage(e, src, ['crew', 'trans', 'gun']);
      if (g.cal > 40 && this.alive(e) && q > .55 && r.chance(.5)) this.evade(e, S);
    }
    return true;
  }
  // 손상. C: 탄이 지나간 내부 부분들. 없으면 아무 데나
  damage(e, src, C) {
    const r = this.rng, d = this.D(e), w = { crew: 5, eng: 5, trans: 3.5, gun: 2.5, ammo: 0 }, L = (C && C.length ? C : ['crew', 'eng', 'gun']).filter(c => w[c]), T = L.reduce((a, c) => a + w[c], 0); let k = r.next() * T, c = L[0] || 'crew'; for (const q of L) { if ((k -= w[q]) <= 0) { c = q; break; } }
    if (c === 'crew') { e.crew -= r.int(1, 2); e.mor -= 25; this.addSupp(e, 35); this.txt(e, TR('승무원 사상'), 2); }
    else if (c === 'eng' || c === 'trans') { if (!e.immob) { e.immob = 1; e.orders = []; this.txt(e, c === 'eng' ? TR('기관 정지') : TR('변속기 파손'), 2); } else { e.mor -= 15; this.addSupp(e, 20); } }
    else if (d.gun && !e.gunOut) { e.gunOut = 1; this.txt(e, TR('주포 손상'), 2); }
    if (e.crew <= 1 || (e.supp > 75 && r.chance(.3 - e.xp * .05)) || (e.immob && e.gunOut)) { this.bail(e); if (src >= 0) this.units[src].kv++; }
  }
  evade(e, S) {
    if (S.id < 0 || e.immob || (e.tf && e.tf.id === S.id) || !this.alive(e)) return;
    const d = this.D(e), D = dist2d(e.x, e.y, S.x, S.y), mine = S.cls === 'veh' && d.gun && !e.gunOut ? this.penRatio(d.gun, S, D, e.x, e.y) : S.cls === 'gun' && e.he > 0 ? 1.2 : 0;
    const theirs = this.D(S).gun ? this.penRatio(this.D(S).gun, e, D, S.x, S.y) : .5;
    if (theirs < .9 || (mine > 1 && e.spots[S.id] && e.spots[S.id].lv === 2 && this.rng.chance(.4 + e.xp * .1))) return;
    if (e.evT && this.t - e.evT < 25) return; e.evT = this.t;
    if (e.smk > 0 && d.dim) { e.smk--; const a = Math.atan2(S.y - e.y, S.x - e.x); for (const q of [-.45, 0, .45]) this.smoke(e.x + Math.cos(a + q) * 16, e.y + Math.sin(a + q) * 16, 9, 32); }
    const a = Math.atan2(e.y - S.y, e.x - S.x); this.clear(e); this.order(e, 'rev', e.x + Math.cos(a) * 45, e.y + Math.sin(a) * 45); e.delay = .4; this.txt(e, TR('후퇴 기동'), 1);
  }
  // 근처에서 터진 고폭탄: 직격이면 그을음, 가까우면 파편 자국을 남긴다
  scar(u, x, y, he, cal, arc) {
    const B = hullBasis(this.map, u.x, u.y, u.h), hash = q => hash2(Math.round(x * 10) + q, Math.round(y * 10), u.id + 3), dd = dist2d(x, y, u.x, u.y), [L, W] = this.D(u).dim, tur = this.D(u).gun ? u.tur : 0, rec = [];
    const cast = (P, dr, res) => { const h = vehRay(u.k, inv3(B, P), inv3(B, V3.norm(dr)), tur)[0]; if (h) { const z = zoneOf(u.k, h); if (z !== 'run') rec.push({ p: h.part, q: R3(h.p), n: R3(h.n), d: R3(h.part ? toTur(inv3(B, V3.norm(dr)), null, tur) : inv3(B, V3.norm(dr))), c: res === 'he' ? cal : 14, r: res, z }); } };
    if (arc && dd < Math.max(L, W) * .5) cast([x - u.x, 9, y - u.y], [.05, -1, .03], 'he');
    const n = Math.min(4, Math.round(he * 1.5 + .5)), E = [x - u.x, .5, y - u.y]; if (dd > W * .5) for (let i = 0; i < n; i++) cast(E, [-E[0] + (hash(i) - .5) * L * .7, .9 + hash(i + 9) * 1.1 - E[1], -E[2] + (hash(i + 5) - .5) * L * .7], 'frag');
    if (rec.length) this.mark(u, rec, 'he', -1);
  }
  smoke(x, y, r, life) { this.smokes.push({ x, y, r, life, t0: this.t }); this.ev('smk', { x, y }); }
  // 폭풍은 폭약량, 파편은 포탄 구경(탄피 무게)을 따른다. fk: 파편이 적은 탄(성형작약)
  fragR(cal, fk = 1) { return 3.6 * Math.pow(Math.max(cal, 33) / 37, 1.1) * fk * (cal < 25 ? .5 : 1); } // 서 있는 병사의 절반이 맞는 거리 (m)
  blast(x, y, he, cal, src, skip = -1, arc = 0, fk = 1, iz) { // iz: 터진 높이. 건물 안에서는 층을 가른다
    const M = this.map, r = this.rng, R = he > 10 ? 34.2 * Math.cbrt(he / 10) : 13 * Math.pow(he, .42), F = this.fragR(cal, fk), wood = M.type(x, y) === T.FOREST, side = src >= 0 ? this.units[src].s : -1, air = arc && wood && cal > 70 && he < 10, big = he > 10, fr = Math.max(R * 1.7, F * 3), Rs = Math.max(R * 1.05, F * 1.6);
    this.ev('boom', { x, y, he, cal, a: arc, f: +F.toFixed(1) });
    if (he > .3 && x > 0 && y > 0 && x < M.W && y < M.H && ![T.WATER, T.BLDG, T.BRIDGE].includes(M.type(x, y))) this.craters.push({ x, y, r: he > 10 ? 2.6 * Math.pow(he, .19) : .9 + Math.pow(he, .5) * 1.25, t: this.t });
    if (this.works) this.wksBoom(x, y, he, src); if (this.obs && he >= BRCH.he && !air) this.obsShell(x, y, he, side); if (big) this.fellBy(x, y, he);
    if (he >= .1 && M.type(x, y) !== T.WATER) this.haze('d', x, y, .8 + 3.4 * Math.pow(he, .36), 5 + 2.5 * Math.pow(he, .36), { dry: .9, snow: .75, mud: .6 }[this.ground]);
    const hb = M.bldAt(x, y), z0 = M.hAt(x, y) + (air ? 6 : .5); const bf = !hb ? 0 : arc && iz === undefined ? hb.fl - 1 : iz === undefined ? 0 : clamp(Math.floor((iz - hb.z) / 3), 0, hb.fl - 1); if (hb && he >= .4) this.hitBld(hb, he * 14); if (big) for (const b of M.bld) if (b !== hb && !b.dead) { const q = Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w * 4), Math.max(0, Math.abs(y - b.y) - b.h * 4)); if (q < 40) this.hitBld(b, he * 5 * Math.exp(-q / 5)); } // 큰 폭탄은 옆 건물도 무너뜨린다
    for (const u of this.units) {
      if (!this.alive(u) && !this.ext(u) || u.id === skip && u.cls === 'veh') continue; const D = dist2d(x, y, u.x, u.y); if (this.works && arc && cal >= 50 && D < WKS.hit && u.cls === 'inf') this.wksHit(u, he); if (D > fr + (u.cls === 'veh' ? 16 : u.sh === undefined ? 36 : 126)) continue;
      if (u.cls === 'veh') {
        const d = this.D(u), S = side !== u.s ? src : -1; if (he > .03 && D < Math.max(R * .5, F * .8) + 2) this.scar(u, x, y, he, cal, arc);
        if (u.ht && D < F * 2.5) { u.hsT = this.t; if (r.chance(.3 * (1 - Math.exp(-.35 * (F / Math.max(D, 1)) ** 2)))) { this.hatchHit(u, TR('파편상')); if (!this.alive(u)) continue; } }
        if (D < Rs) this.addSupp(u, 25 * Math.min(1, .35 + he) * (1 - D / Rs) * (d.open ? 2 : .8));
        if (u.pax.length && !d.pax && D < Math.max(R, F * 2)) this.scatter(u, 15);
        const q = Math.max(0, D - 1.6), pen = cal * .17 * fk * Math.exp(-q / (cal * .13)); // 가까운 파편이 뚫는 두께 (mm)
        if (big && D < 1.2 * Math.cbrt(he)) this.ko(u, r.chance(.35), S); // 폭탄 구덩이 안: 뒤집히고 부서진다
        else if (D < 2.2 + cal / 55 && he > 1) { const q = d.hs[0] < 20 ? .7 : cal > 119 ? .4 : .22; if (r.chance(q)) (d.hs[0] < 20 && r.chance(.6)) || (cal > 145 && r.chance(.35)) ? this.ko(u, r.chance(.4), S) : this.damage(u, S); }
        else if (d.open && r.chance(.5 * (1 - Math.exp(-.4 * (F / Math.max(D, 1)) ** 2)))) { u.crew--; this.txt(u, TR('승무원 파편상'), 2); if (u.crew < 1) this.bail(u); }
        else if (pen > d.hs[0] && r.chance(.35)) { this.txt(u, TR('파편 관통'), 2); this.damage(u, S); }
        else if (cal > 70 && !u.immob && D < 1.2 + cal / 45 && r.chance(.3)) { u.immob = 1; u.orders = []; u.trk = this.t; this.txt(u, TR('궤도 파손'), 2); }
        continue;
      }
      if (u.cls === 'gun' && u.id !== skip) this.gunBlast(u, D, he, cal, F, side !== u.s ? src : -1);
      if (he > .3 && D < 30) u.shT = this.t; const cov = u.car >= 0 ? 0 : M.cover(u.x, u.y), k = M.ci(u.x, u.y), fort = M.fort[k], bl = M.bldAt(u.x, u.y);
      const shut = this._shut; this.addSupp(u, (18 + 34 * Math.pow(he, .3)) * Math.exp(-D / Rs) * (1 - (u.tn ? this.covU(u) : cov) * .4) * (shut && (bl !== shut || (u.f || 0) !== bf) ? .15 : shut && side === u.s ? .4 : 1), this.byDist(u, x, y, Rs * .4));
      for (let i = 0; i < u.men.length; i++) {
        const m = u.men[i]; if (!m.ok || m.du === 2) continue; const q = Math.hypot(m.x - x, m.y - y); if (q > fr || shut && M.inB(m.x, m.y) !== shut && !this.rng.chance(.04)) continue; // 건물 안에서 터진 것은 벽이 막는다. 같은 층은 폭음에 얼이 빠진다
        const rm = shut && Math.round((m.z || 0) / 3) === bf ? 1 : 0; if (shut && !rm && !this.rng.chance(.06)) continue; if (rm && q < 8) m.qT = Math.max(m.qT || 0, this.t + this.rng.range(1.2, 3.4) * (1 - q / 16));
        const mp = this.eff(m), low = [POSE.PRONE, POSE.CRAWL, POSE.HOLED].includes(mp), mid = [POSE.KNEEL, POSE.READY, POSE.HOLE, POSE.WIN, POSE.WCL].includes(mp), pit = m.tn || m.cv === 1 && m.v < .3, cv = 1 - cov * (fort && wood ? .45 : fort ? .82 : bl ? (bl === hb ? 1 - (1 - .35 * cov) * Math.pow(.2, Math.abs(Math.round((m.z || 0) / 3) - bf)) : .9) : wood ? .1 : .7);
        const p = .92 * Math.exp(-Math.pow(q / (R * (rm ? .6 : .42)), 1.6)) * (low ? .42 + .5 * Math.exp(-q / (R * .15)) : mid ? .7 : 1) * (1 - (m.tn ? .1 : (m.cv || 0) * (m.v > .3 ? 0 : .1))) * cv;
        if (r.chance(p)) { this.blastAt(u, i, side !== u.s ? src : -1, x, y, q / R); if (!this.active(u)) break; continue; }
        // 파편: 거리의 제곱에 반비례해 성겨진다. 낮은 자세, 구덩이, 땅의 굴곡과 벽이 막는다
        let A = pit ? (air ? .5 : mp === POSE.HOLED ? .02 : .1) : low ? (air ? .8 : FLOW) : mid ? FMID : 1; if (bl) A *= bl === hb ? .5 * Math.pow(.12, Math.abs(Math.round((m.z || 0) / 3) - bf)) : .1; else A *= wood ? .7 : fort && !pit ? .6 : 1 - cov * .6;
        if (A > .03 && q > 4 && !bl && !M.ground(x, y, z0, m.x, m.y, M.hAt(m.x, m.y) + (low ? .25 : 1))) A *= .12;
        if (r.chance(1 - Math.exp(-.69 * A * (F / Math.max(q, .6)) ** 2 * Math.exp(-q / 60)))) this.fragAt(u, i, side !== u.s ? src : -1, x, y, q / F); if (!this.active(u)) break;
      }
    }
  }
  // 파편상. 멀수록 느려진 작은 파편이라 경상이 많다. n: 거리 / 파편 반경
  fragAt(u, i, src, x, y, n) {
    const m = u.men[i], r = this.rng, t = this.t;
    if (!m.wl && r.chance(clamp(.18 + n * .16, .18, .5))) { m.wl = r.chance(.5) ? 'arm' : 'leg'; m.wu = +(t + r.range(6, 14)).toFixed(1); m.w0 = t; m.cd = Math.max(m.cd, m.wu - t); this.addSupp(u, 6, this.byDist(u, m.x, m.y, 1.5)); u.mor -= 22 / u.men.length; return; }
    if (r.chance(.65)) this.wound(m, Math.atan2(m.y - y, m.x - x)); this.casualty(u, i, src);
  }

  // ---- 화포의 부위 파손: 방패, 조준기, 주퇴기, 포가(선회·고저), 바퀴, 포신·폐쇄기
  gunBox(u) { const d = this.D(u); return d.big ? { w: 1.05, h: 2.3, y: 1.65 } : { w: { pak36: .8, pak38: .92, pak40: 1, g45: .7 }[d.look] || .85, h: { pak36: 1.16, pak38: 1.14, pak40: 1.25, g45: 1.2 }[d.look] || 1.38, y: .8 }; }
  gunPart(u, k, src = -1) {
    if (u.cls !== 'gun' || u.gunOut) return; const G = u.gp || (u.gp = {}); if (G[k]) { if (k !== 'shield' && k !== 'sight' && this.rng.chance(.3)) this.gunKill(u, src); return; }
    G[k] = +this.t.toFixed(1) || .1; this.txt(u, GPART[k][0], 2); if (k === 'wheel') { u.immob = 1; u.orders = []; } if (G.recoil && G.gear && G.sight) this.gunKill(u, src);
  }
  gunBlast(u, D, he, cal, F, src) {
    if (u.gunOut) return; const r = this.rng; if (he > .3 && D < .8 + cal / 65 && r.chance(.8)) { this.gunKill(u, src); return; }
    const p = .6 * Math.exp(-((D / (F * .45)) ** 2)) * (cal < 35 ? .35 : 1) * (this.map.fort[this.map.ci(u.x, u.y)] ? .7 : 1); if (r.chance(p)) this.gunPart(u, r.pick(['sight', 'sight', 'recoil', 'gear', 'wheel', 'wheel']), src);
  }
  // 포를 못 쓰게 되면 살아남은 조원은 소총을 들고 물러난다. ab: 망가지지는 않고 버려진 포
  gunKill(u, src, ab) {
    if (u.cls !== 'gun') return; u.gunOut = 1; u.wk = { x: u.x, y: u.y, h: u.h + u.tur, t: this.t, ab: ab ? 1 : 0, fd: +(1 - u.dep).toFixed(3) }; u.cls = 'inf'; u.immob = 0; u.vt = -1; u.tur = 0; u.orders = []; u.tf = null; u.arc = null; u.gs = 0; this.txt(u, ab ? TR('포를 버림') : TR('포 파괴!'), 3);
    if (!ab) { this.ev('gko', { x: u.x, y: u.y, u: u.id }); u.mor -= 18; this.addSupp(u, 30); if (src >= 0) this.units[src].kv++; } if (this.alive(u) && u.st < ST.PANIC) this.flee(u, 90);
  }
  // 포탄이 화포에 직접 맞았다. lt 옆으로, dz 높이 (m)
  gunHit(p, g, e) {
    if (e.cls !== 'gun' || dist2d(p.gx, p.gy, e.x, e.y) > 1.5) return false;
    const r = this.rng, src = p.src, S = this.units[src], he = p.am === 'he' || g.heat, B = this.gunBox(e), side = Math.abs(angDiff(e.h + e.tur, p.a + Math.PI)) > 1, z = p.dz, l = Math.abs(p.lt), zn = l < .2 && Math.abs(z - B.y) < .25 ? 'tube' : z < .5 ? (l > B.w * .5 ? 'wheel' : 'gear') : side ? 'recoil' : 'shield';
    this.tally(src, 'sh'); (e.ghl || (e.ghl = [])).push({ t: +this.t.toFixed(2), y: +z.toFixed(2), z: +(-p.lt).toFixed(2), c: g.cal, he: he ? 1 : 0, f: side ? 0 : 1, zn, g: p.g, D: Math.round(p.d), s: src }); S.hits = (S.hits || 0) + 1;
    this.ev('hit', { u: e.id, x: p.x1, y: p.y1, z: p.z1, cal: g.cal, r: 'pen', zn: 'gun', n: [-Math.cos(p.a), .2, -Math.sin(p.a)], rf: [0, 1, 0], run: 0, pen: 1, he: he ? 1 : 0 }); this.addSupp(e, 20 + g.cal * .3); this.txt(e, TR`${GPART[zn][1]} 명중`, 1);
    if (he) this.blast(p.x1 + Math.cos(p.a) * .3, p.y1 + Math.sin(p.a) * .3, g.he, g.cal, src, e.id, 0, g.heat ? .35 : 1);
    else for (let i = 0; i < e.men.length; i++) { const m = e.men[i]; if (!m.ok) continue; const dx = m.x - p.x0, dy = m.y - p.y0, f = Math.cos(p.a) * dy - Math.sin(p.a) * dx; if (Math.abs(f - p.lt) < .32 && z < 1.3 && r.chance(.7)) { this.casualty(e, i, src); break; } }
    if (e.cls !== 'gun') return true; const q = he ? .1 + g.he * 1.15 : g.cal < 30 ? .05 : zn === 'tube' ? .85 : zn === 'shield' ? .12 : .35;
    if (r.chance(.03 + (he ? g.he * .08 : .01))) { this.txt(e, TR('포탄 유폭'), 3); this.gunKill(e, src); const h = e.h; this.blast(e.x - Math.cos(h) * 1.5 - Math.sin(h) * 1.5, e.y - Math.sin(h) * 1.5 + Math.cos(h) * 1.5, .6, 60, src); }
    else if (r.chance(q * (zn === 'tube' ? 1.6 : 1))) this.gunKill(e, src);
    else { if (zn === 'shield') { if (g.cal > 40 && he) this.gunPart(e, 'shield', src); if (r.chance(.55)) this.gunPart(e, r.pick(p.lt > 0 ? ['sight', 'gear'] : ['recoil', 'gear']), src); } else if (g.cal > 30 || r.chance(.4)) this.gunPart(e, zn === 'tube' ? 'recoil' : zn, src); }
    return true;
  }

  // ---- 지도 밖 포병
  callArty(bi, obs, x, y, r, n, smk) {
    const b = this.batt[bi], A = ARTY[b.k]; if (b.busy || b.left <= 0) return false;
    n = Math.min(n, b.left); const o = obs >= 0 ? this.units[obs] : null, pre = !this.started;
    const q = o ? { 2: .75, 1: 1 }[this.D(o).fo] || 1.4 : 1.6;
    const reg = !pre && !smk && !!this.trp && this.trp[b.s].some(p => dist2d(p[0], p[1], x, y) < DEF.reg); // 미리 잡아 둔 구역: 시사 없이 바로 효력사
    b.busy = 1; const e = pre || reg ? 12 : r * .5 + 70 * q;
    this.missions.push({ b: bi, s: b.s, x, y, r: r * (A.wide || 1), n, smk: smk ? 1 : 0, obs, st: pre || reg ? 2 : 0, tn: this.t + A.delay * q * (pre ? .15 : reg ? .35 : 1), t0: this.t, ex: this.rng.gauss() * e, ey: this.rng.gauss() * e, sp: 0 });
    return true;
  }
  updArty() {
    if (!this.missions.length) return;
    this.missions = this.missions.filter(m => {
      if (this.t < m.tn) return true; const b = this.batt[m.b], A = ARTY[b.k], g = () => this.rng.gauss();
      const sh = (x, y, dl, smk) => this.proj.push({ kind: 'arc', off: 1, x0: x - (b.s === GE ? 1 : -1) * 350, y0: y, x1: x, y1: y, t0: this.t + dl - 3, t1: this.t + dl, he: A.he, cal: A.cal, src: -1 - 0, smk });
      if (m.st < 2) {
        if (m.st === 0) { m.st = 1; this.ev('msg', { s: b.s, m: TR`${A.n}: 시사 개시` }); }
        sh(m.x + m.ex, m.y + m.ey, 3.2, m.smk); m.sp++;
        const o = m.obs >= 0 ? this.units[m.obs] : null, see = o && this.alive(o) && o.st < 2 && this.losP(o, m.x, m.y, 3) > .04;
        const f = see ? .42 : .8; m.ex *= f; m.ey *= f; m.tn = this.t + (see ? 17 : 24);
        if (Math.hypot(m.ex, m.ey) < 16 || m.sp >= 4) { m.st = 2; this.ev('msg', { s: b.s, m: TR`${A.n}: 효력사!` }); }
        return true;
      }
      const k = Math.min(A.salvo, m.n); for (let i = 0; i < k; i++) sh(m.x + m.ex + g() * m.r * .5, m.y + m.ey + g() * m.r * .5, 3 + i * A.gap / A.salvo * .8, m.smk);
      m.n -= k; b.left -= k; m.tn = this.t + A.gap * this.rng.range(.9, 1.25);
      if (m.n <= 0) { b.busy = 0; this.ev('msg', { s: b.s, m: TR`${A.n}: 사격 임무 종료` }); return false; } return true;
    });
  }
  cancelArty(bi) { this.missions = this.missions.filter(m => m.b !== bi); this.batt[bi].busy = 0; }

  // ---- 목표 · 승패
  updObjs() {
    if (this.over) return; // 승패가 난 뒤 남은 1분을 마저 셈하는 동안 살아남은 병사가 목표를 되찾지 않는다
    for (const o of this.objs) {
      const n = [0, 0]; for (const u of this.units) if (this.alive(u) && u.st < ST.PANIC && dist2d(u.x, u.y, o.x, o.y) < o.r) n[u.s] += u.cls === 'veh' ? 1.5 : 1;
      const w = n[0] && !n[1] ? 0 : n[1] && !n[0] ? 1 : -1; o.cont = n[0] && n[1] ? 1 : 0;
      if (w >= 0 && w !== o.own) { o.own = w; this.ev('msg', { s: -1, m: TR`${SIDE[w].name}이 '${o.n}' 점령` }); }
    }
    const eff = [0, 1].map(s => 1 - this.loss(s));
    for (const s of [0, 1]) if (eff[s] < .16 && !(this.wd && this.wd.s === s)) { this.over = { why: TR`${SIDE[s].name}의 전투력이 붕괴했다`, lose: s }; if (true) for (const o of this.objs) o.own = 1 - s; }
    if (this.t >= this.cfg.turns * TURN - .01) this.over = this.over || { why: TR('제한 시간 종료') };
  }
  loss(s) { let v = 0; for (const u of this.units) if (u.s === s && !this.fixed(u)) { const c = this.worth(u); v += u.st === ST.OFF ? 0 : u.st >= ST.SURR && u.st !== ST.RIDE ? c : u.st === ST.BROKEN ? c * .8 : u.wk ? c * (.65 + .35 * (1 - this.nOK(u) / u.men.length)) : u.men.length ? c * (1 - this.nOK(u) / u.men.length) : u.gunOut ? c * .4 : 0; } return v / this.value[s]; }
  score() {
    const tp = this.objs.reduce((a, o) => a + o.pts, 0) || 1, sc = [0, 1].map(s => Math.round(600 * this.objs.reduce((a, o) => a + (o.own === s ? o.pts : 0), 0) / tp + 400 * this.loss(1 - s)));
    const d = sc[0] - sc[1], w = Math.abs(d) < 90 ? -1 : d > 0 ? 0 : 1, lv = Math.abs(d) < 90 ? TR('무승부') : Math.abs(d) < 250 ? TR('전술적 승리') : Math.abs(d) < 480 ? TR('승리') : TR('완전한 승리');
    return { sc, w, lv };
  }

  // ---- 재생용 프레임 (평탄 배열)
  snapshot() {
    const U = new Float32Array(this.units.length * US), M = new Float32Array(this.mcount * MS);
    for (const u of this.units) {
      let q = u.id * US; const kn = this.known[1 - u.s][u.id], dead = !this.active(u);
      U[q++] = u.x; U[q++] = u.y; U[q++] = u.h; U[q++] = u.h + u.tur; U[q++] = u.spd; U[q++] = u.st; U[q++] = u.supp;
      U[q++] = dead ? (u.st === ST.OFF || u.st === ST.GONE ? 0 : u.kl === 2 ? 2 : 0) : kn ? kn.lv : 0; U[q++] = kn ? kn.x : u.x; U[q++] = kn ? kn.y : u.y;
      U[q++] = u.men.length ? this.nOK(u) : u.crew; U[q++] = u.shotT; U[q++] = this.map.hAt(u.x, u.y) + this.floor(u); U[q++] = u.recT; U[q++] = dead || !kn || (kn.q ?? 1) >= 1 ? 2 : kn.snd ? 2 + kn.snd : kn.q >= ID1 ? 1 : 0; U[q++] = kn ? kn.r || 0 : 0; U[q++] = u.ht && this.active(u) ? 1 : 0; U[q++] = u.cls === 'gun' || this.D(u).heavy ? 1 - u.dep : 0; U[q] = u.car;
      for (let i = 0; i < u.men.length; i++) { const m = u.men[i], k = (u.mi + i) * MS; M[k + 5] = (m.z || 0) + (m.tr && m.tr[2] && m.ok ? .95 * smooth(.68, .2, Math.hypot(m.x - m.tr[3], m.y - m.tr[4])) : 0); M[k] = m.x; M[k + 1] = m.y; M[k + 2] = u.st === ST.OFF || u.st === ST.GONE ? -1 : m.du === 2 ? POSE.DUG : m.ok && m.bz && m.bz < 4 && !m.v ? POSE.CUT + m.bz - 1 : m.ok && m.sg === 2 ? POSE.SEAT + m.sl : m.ok && m.wz > this.t && (m.p === POSE.WALK || m.p === POSE.RUN || m.p === POSE.STAND) ? POSE.CROSS : this.down(m); M[k + 3] = m.h ?? u.h; M[k + 4] = m.sn === undefined ? 0 : m.ok ? this.t - m.sn < 9 ? 1 : 0 : 1; }
    }
    const n = this.units.length, K = new Uint8Array(n * n); for (const u of this.units) if (this.alive(u)) for (const id in u.spots) { const p = u.spots[id]; K[u.id * n + +id] = p.lv === 2 && this.t - p.seen < 9 ? 2 : 1; }
    return { t: this.t, U, M, K, ob: this.objs.map(o => o.own), A: this.sky.length ? this.airSnap() : null };
  }

  // ---- 저장/불러오기
  save() {
    const o = { v: 2 }; for (const k of ['cfg', 't', 'tick', 'started', 'over', 'units', 'groups', 'batt', 'missions', 'wing', 'sky', 'airN', 'proj', 'smokes', 'craters', 'fell', 'holes', 'known', 'msgs', 'objs', 'value', 'mcount', 'ai', 'w0', 'wd', 'trp', 'halt', 'obs', 'works']) if (this[k] !== undefined) o[k] = this[k];
    o.rs = this.rng.s; o.bl = this.map.bld.map(b => b.br ? [b.hp, b.dead, b.br] : [b.hp, b.dead]); o.ft = []; this.map.fort.forEach((v, i) => { if (v) o.ft.push(i); });
    return JSON.stringify(o);
  }
  static load(js) {
    const o = JSON.parse(js), s = new Sim(Object.assign({ mg: 1 }, o.cfg));
    for (const k in o) if (!['v', 'rs', 'bl', 'ft'].includes(k)) s[k] = o[k];
    s.rng.s = o.rs; o.bl.forEach((b, i) => { s.map.bld[i].hp = b[0]; if (b[2]) { s.map.bld[i].br = b[2]; s.map.bld[i].gt = null; } if (b[1]) s.map.collapse(s.map.bld[i], b[1]); }); for (const f of s.fell) s.map.fellTree(f[0], f[1]); for (const i of o.ft) s.map.fort[i] = 1; if (s.obs && s.started) s.obsDig(); for (const u of s.units) { const b = s.map.bldAt(u.x, u.y); if (b) s.map.wins(b); }
    for (const u of s.units) { u.cm = u.cm || 0; for (const m of u.men) { if (m.w === 'pistol') m.w = u.s === GE ? 'p38' : 'tt33'; if (m.w === 'scope') m.w = u.s === GE ? 'k98s' : 'pu'; if (m.mag === undefined) m.mag = SA[m.w].mag; } } // 이전 판 저장 파일
    if (!o.v) for (const u of s.units) { const b = u.cls === 'inf' && s.map.bldAt(u.x, u.y); if (!b) continue; const W = s.map.wins(b), k = W.findIndex(w => w.f === b.fl - 1); u.f = u.wbf = b.fl - 1; for (const m of u.men) { if (s.map.inB(m.x, m.y)) m.z = u.f * 3; if (m.wi >= 0) m.wi += k; } } // 맨 위층에만 서던 이전 판
    for (const u of s.units) if (u.st === ST.RIDE && u.men.some(m => m.ok && m.sl === undefined)) { const c = s.units[u.car]; if (s.allot(u, c)) for (const m of u.men) { if (m.ok) m.sg = 2; } else { s.offCar(u); u.st = ST.OK; s.place(u, c.x - Math.cos(c.h) * 6, c.y - Math.sin(c.h) * 6, c.h); } }
    return s;
  }
}
