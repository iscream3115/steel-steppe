'use strict';
// 작전 모드의 전략 엔진: 동시 이동, 접촉, 보급, 자동 판정. 설계는 OPERATIONS.md, 시험은 tests/op.js
// 화면과 전투 엔진을 모른다. 상태(this.S)는 숫자와 글로만 이루어져 그대로 저장한다.
const OPMAP = {}, OPS = {};
const OP = (() => {
  const D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const PHASE = [TR('새벽'), TR('낮'), TR('저녁'), TR('밤')];
  // 화기 한 문의 몫. 같은 무기는 어느 진영이 써도 같다. s: 보병에게, h: 전차에게, 이름은 화면에 쓴다
  const EQ = {
    rifle: { s: .01, h: 0 }, mg34: { s: .11, h: 0, n: 'MG 34' }, dp: { s: .08, h: 0, n: TR('DP 기관총') }, maxim: { s: .14, h: 0, n: TR('맥심 기관총') },
    mor5: { s: .1, h: 0, n: TR('5cm 박격포') }, mor8: { s: .32, h: 0, n: TR('8cm 박격포') }, mor12: { s: .5, h: 0, n: TR('120mm 박격포') },
    ig75: { s: .5, h: .1, n: TR('7.5cm 보병포') }, rg76: { s: .5, h: .15, n: TR('76mm 연대포') }, p45: { s: .15, h: .25, n: TR('45mm 대전차포') },
    kv1: { s: 1.2, h: .5, n: 'KV-1', v: 1 }, p37: { s: .1, h: .14, n: TR('3.7cm 대전차포') }, p50: { s: .2, h: .5, n: TR('5cm 대전차포') }, f88: { s: 1, h: 1.4, n: TR('8.8cm 고사포') },
    stug: { s: 1.1, h: .5, n: TR('3호 돌격포'), v: 1 }, t34: { s: 1.2, h: .5, n: 'T-34', v: 1 }, t70: { s: .45, h: .15, n: 'T-70', v: 1 }
  };
  const TYPE = { inf: { mp: 18, off: 1 }, mot: { mp: 18, off: 1 }, eng: { mp: 18, off: 1 }, rec: { mp: 20, off: 1.1 }, tank: { mp: 20, off: 1.9 }, at: { mp: 12, off: 1.7 } };
  const STACK = 6, FIT = 22; // 한 칸의 한도(중대 1, 대대 2, 연대 5), 이보다 조직력이 낮으면 공격하지 못한다
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  class Op {
    constructor(def, o = {}) {
      this.d = def; this.w = def.w; this.h = def.h; this.m = OPMAP[def.map]; this.rv = new Map((this.m.riv || []).map(([a, b, c, d, k]) => [[this.i(a, b), this.i(c, d)].sort((p, q) => p - q).join(), k]));
      if (o.load) { this.S = JSON.parse(o.load); for (const u of this.S.units) if (u.src) u.n = this.name(u); return; } // 언어를 바꾸고 이어해도 이름이 맞게
      const n = this.w * this.h, S = this.S = { v: 2, rev: def.rev || 0, asks: [], trust: 50, plans: [], aim: {}, nid: 0, id: def.id, turn: 0, seed: (o.seed || 1) >>> 0, me: o.me === undefined ? 1 : o.me, units: [], own: [], fort: [Array(n).fill(0), Array(n).fill(0)], intel: [{}, {}], art: def.art.map(a => ({ sh: a.start })), pri: {}, log: [], day: [], loss: [0, 0], over: null };
      for (let i = 0; i < n; i++) S.own.push(def.line(i % this.w, Math.floor(i / this.w)));
      for (const u of def.units) if (!u.t) this.put(u);
      this.look(); this.askNew();
    }
    rnd() { let t = this.S.seed = (this.S.seed + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    // ---- 지형과 시간 ----
    i(x, y) { return y * this.w + x; }
    inn(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
    wood(x, y) { return this.m.g[y][x] === 'w'; }
    town(x, y) { return this.m.g[y][x] === 'c'; } // 시가지
    // 두 옆 칸 사이의 큰 강: 0 없음, 1 다리 없음 (보병만 건넌다), 2 다리
    river(ax, ay, x, y) { if (!this.rv.size) return 0; const a = this.i(ax, ay), b = this.i(x, y); return this.rv.get(a < b ? a + ',' + b : b + ',' + a) || 0; }
    // 공격하는 쪽이 얼마나 깊이 들어왔나. 작전마다 정할 수 있고, 정하지 않으면 남쪽으로 갈수록 깊다
    deep(x, y) { return this.d.deep ? this.d.deep(x, y) : y; }
    see() { return this.d.see ? this.d.see(this.S.turn) : 1; } // 1 보통, 안개가 짙으면 1보다 작다
    has(x, y, b) { return (+this.m.f[y][x] & b) > 0; } // 1 도로, 2 철도, 4 개울
    site(x, y) { return this.d.sites.find(s => s.x === x && s.y === y); }
    // 칸의 이름: 마을, 거점(둘까지), 시가 구역 번호, 몇 열 몇 행 차례. 작전 화면과 같은 차례다
    place(x, y) {
      const s = this.site(x, y), here = (a, b) => Math.floor(a / .512) === x && Math.floor(b / .512) === y; if (s) return s.n;
      const P = (this.d.posts || []).filter(p => here(...p.km)).slice(0, 2).map(p => p.n), B = (this.d.blocks || []).filter(b => here(b[1], b[2])).map(b => b[0]);
      return P.length ? P.join(', ') : B.length ? TR`시가 구역 ${B.join('·')}` : TR`${x + 1}열 ${y + 1}행`;
    }
    get phase() { return this.S.turn % 4; }
    get mud() { return this.d.mud(this.S.turn); }
    get night() { return this.phase === 3; }
    date(t = this.S.turn) { const d = new Date(Date.UTC(...this.d.start) + Math.floor(t / 4) * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), p: PHASE[t % 4] }; }
    cost(u, ax, ay, x, y) {
      const T = TYPE[u.type], rv = this.river(ax, ay, x, y), road = rv !== 1 && this.has(ax, ay, 1) && this.has(x, y, 1); if (rv === 1 && this.veh(u)) return Infinity; // 얼음은 전차를 받치지 못한다
      let c = road ? .7 + .3 * this.mud : (1 + .45 * this.mud) * T.off * (this.wood(x, y) ? 1.7 : 1);
      if (rv === 1) c += 4;
      if (T.off > 1.5 && !road) c *= 1 + .5 * this.mud;
      return c * (this.night ? 1.5 : 1);
    }
    // ---- 부대 ----
    put(q) {
      const S = this.S, u = { id: q.id, src: q.id, cut: 0, s: q.s, n: q.n, type: q.type || 'inf', sz: q.sz || 2, g: q.g, x: q.x, y: q.y, men: q.men, men0: q.men, eq: { ...q.eq }, broke: {}, org: q.org || 90, ammo: q.ammo || 1.2, est: q.est ? 1 : 0, ai: q.ai ? 1 : 0, ech: q.ech || 1, path: [], atk: 0, res: 0, prep: 0, acc: 0, stop: false, moved: 0, sup: 1, dug: q.dug || 0, bat: 0 };
      if (!(u.g in S.pri)) S.pri[u.g] = 1;
      if (q.dug) { const i = this.i(u.x, u.y); S.fort[u.s][i] = Math.max(S.fort[u.s][i], q.dug); }
      S.units.push(u); return u;
    }
    // 부대의 이름. src: 갈라져 나온 처음 부대, cut: 떼어 낸 번호
    name(u) { const q = this.d.units.find(q => q.id === u.src), n = q ? q.n : u.n; return u.cut ? TR`${n} / 떼어 낸 중대 ${u.cut}` : n; }
    group(g) { return (this.d.gn || {})[g] || g; }
    at(x, y, s) { return this.S.units.filter(u => u.x === x && u.y === y && (s === undefined || u.s === s)); }
    unit(id) { return this.S.units.find(u => u.id === id); }
    mine(u) { return u.s === this.S.me && !(u.ai && this.S.me === 1); } // 양옆 소련 사단은 플레이어가 소련군일 때도 AI가 움직인다
    fit(u) { return u.org > FIT && u.men > 60; }
    zoc(x, y, s) { return D4.some(([a, b]) => this.S.units.some(u => u.s !== s && u.x === x + a && u.y === y + b && u.org > 30 && u.men > 90)); } // 흩어진 패잔병은 길을 막지 못한다
    fire(u) { let s = u.men * EQ.rifle.s, h = u.men / 100 * .035; for (const k in u.eq) { s += EQ[k].s * u.eq[k] * (EQ[k].v ? .6 - .3 * this.mud : 1); h += EQ[k].h * u.eq[k]; } return { s, h }; }
    veh(u) { let n = 0; for (const k in u.eq) if (EQ[k].v) n += u.eq[k]; return n; }
    // 조직력과 탄약이 줄면 화력도 준다
    eff(u) { return (.25 + .75 * u.org / 100) * cl(.25 + u.ammo * 1.1, .25, 1); }
    cover(x, y, s) { return 1 + 1.5 * this.S.fort[s][this.i(x, y)] + (this.site(x, y) || this.town(x, y) ? .9 : 0) + ((this.site(x, y) || {}).fort || 0) + (this.wood(x, y) ? .3 : 0); }
    // ---- 길 찾기: 아는 적이 있는 칸은 목적지일 때만 들어간다 ----
    route(u, tx, ty, att) {
      const n = this.w * this.h, d = new Float64Array(n).fill(1e9), p = new Int32Array(n).fill(-1), q = [], s0 = this.i(u.x, u.y), goal = this.i(tx, ty), foe = this.known(u.s), bad = new Set(foe.map(e => this.i(e.x, e.y)));
      if (bad.has(goal) && !att) return null;
      d[s0] = 0; q.push(s0); const done = new Uint8Array(n);
      while (q.length) {
        let b = 0; for (let i = 1; i < q.length; i++) if (d[q[i]] < d[q[b]]) b = i;
        const c = q.splice(b, 1)[0]; if (done[c]) continue; done[c] = 1; if (c === goal) break;
        const x = c % this.w, y = (c - x) / this.w;
        for (const [a, e] of D4) {
          const X = x + a, Y = y + e; if (!this.inn(X, Y)) continue; const j = this.i(X, Y); if (done[j] || bad.has(j) && j !== goal) continue;
          let k = this.cost(u, x, y, X, Y); if (foe.some(f => f.lv > 1 && Math.abs(f.x - X) + Math.abs(f.y - Y) === 1)) k += 3; // 적 곁은 돌아간다
          if (j !== goal && !this.room(X, Y, u.s, u.sz)) k += 2.5; // 붐비는 칸
          if (d[c] + k < d[j]) { d[j] = d[c] + k; p[j] = c; q.push(j); }
        }
      }
      if (goal !== s0 && p[goal] < 0) return null;
      const r = []; for (let c = goal; c !== s0; c = p[c]) r.unshift([c % this.w, Math.floor(c / this.w)]); return r;
    }
    order(u, x, y, atk) { const r = this.route(u, x, y, atk); if (!r) return false; u.path = r; u.atk = atk ? 1 : 0; return true; }
    halt(u) { u.path = []; u.atk = 0; }
    // ---- 적 정보: 1 무언가, 2 병과와 규모, 3 정확한 부대 ----
    look() {
      const S = this.S, now = S.turn;
      for (const s of [0, 1]) {
        const I = S.intel[s], own = S.units.filter(u => u.s === s);
        for (const e of S.units) {
          if (e.s === s) continue; let r = 99; for (const u of own) r = Math.min(r, near(u, e) - (u.type === 'rec' ? 1 : 0));
          const o = I[e.id]; if (r <= (this.night || this.see() < .6 ? 1 : 2)) I[e.id] = { x: e.x, y: e.y, lv: Math.max(e.bat === now && r <= 1 ? 3 : 0, Math.min(3, (o ? o.lv : 0) + (r <= 1 || !o ? 1 : 0))), t: now, sz: e.sz, type: e.type, weak: 0 };
          const q = I[e.id]; if (q && q.t === now) q.weak = q.lv > 2 ? (e.men > 90 && e.org > 30 ? 0 : 1) : o ? o.weak : 0; // 무너진 부대인지 안다
        }
        for (const id in I) { const o = I[id]; if (!this.unit(id)) delete I[id]; else if (o.t < now) { if ((now - o.t) % 2 === 0) o.lv--; if (o.lv < 1 || own.some(u => u.x === o.x && u.y === o.y)) delete I[id]; } }
      }
    }
    known(s) { const I = this.S.intel[s]; return Object.keys(I).map(id => ({ id, ...I[id] })); }
    // ---- 한 전투의 힘 견주기 (예상과 판정이 함께 쓴다) ----
    // A: 공격 부대, D: [부대, 몫]. 옆 칸 수비대는 1/4만 돕는다
    weigh(A, D, x, y, sup, defArt) {
      const s = 1 - A[0].s, dirs = new Set(A.map(u => u.x + ',' + u.y)).size, cov = this.cover(x, y, s), dim = this.night ? .75 : 1;
      let as = 0, ah = 0, av = 0, ds = 0, dh = 0; for (const u of A) { const f = this.fire(u), e = this.eff(u); as += f.s * e; ah += f.h * e; av += this.veh(u); }
      for (const [u, k] of D) { const f = this.fire(u), e = this.eff(u) * k; ds += f.s * e; dh += f.h * e; }
      const quiet = 1 - Math.min(.5, .18 * Math.sqrt(sup)) * this.see(), stop = av ? cl(dh * .5 / (av * .12 + .5), 0, 1) : 0; // 수비 화력을 누르는 포격, 전차를 막는 정도
      const shock = av * .2 * (1 - stop) * (1 - .35 * this.mud) * (this.town(x, y) ? .7 : 1);
      if (this.rv.size) for (const u of A) if (this.river(u.x, u.y, x, y) === 1) as -= this.fire(u).s * this.eff(u) * .4; // 언 강을 건너 공격한다
      // 공격하는 보병은 움직이느라 화기를 다 쓰지 못한다 (.8)
      const wide = as < 22 ? as : 22 + (as - 22) * .45; // 512m 정면에 한꺼번에 나설 수 있는 병력은 한정된다
      const pa = (wide * .8 + shock) * (1 + .15 * (dirs - 1)) * dim * (1 + .06 * Math.max(...A.map(u => u.prep || 0))), pd = ds * quiet * cov + defArt * 2;
      return { pa, pd, r: pa / Math.max(.4, pd), ds: ds * quiet, dh: dh * quiet, as, ah, av, cov };
    }
    // 전투단은 옆 칸의 전투를 더 빨리 돕는다
    aid(s) { return this.d.cmd[s] === 'kg' ? .32 : .2; }
    helpers(x, y, s, not) { return this.S.units.filter(u => u.s === s && Math.abs(u.x - x) + Math.abs(u.y - y) === 1 && this.fit(u) && !(not && not.has(this.i(u.x, u.y)))).map(u => [u, this.aid(s)]); }
    // 아는 만큼만으로 하는 예상
    guess(A, x, y, sup) {
      const s = A[0].s, D = [], G = (e, k) => { const u = this.unit(e.id); D.push([e.lv >= 3 && u ? u : { men: [0, 140, 550, 0, 0, 1800][e.sz] || 550, eq: { mg34: 8 * e.sz, mor8: 2 * e.sz }, org: 75, ammo: 1 }, k]); };
      for (const e of this.known(s)) { const d = Math.abs(e.x - x) + Math.abs(e.y - y); if (!d) G(e, 1); else if (d === 1) G(e, this.aid(1 - s)); }
      return D.length ? this.weigh(A, D, x, y, sup, 1) : null;
    }
    // ---- 한 턴 ----
    advance(o = {}) {
      const S = this.S; if (S.over || S.hold) return null; const rep = { t: S.turn, date: this.date(), moves: {}, fights: [], arrive: [], loss: [0, 0] };
      for (const s of [0, 1]) this.think(s, o.auto || s !== S.me);
      if (S.plans.length) this.runPlans();
      for (const u of S.units) { rep.moves[u.id] = [[u.x, u.y]]; u.moved = 0; }
      const B = this.battles(this.move(rep), rep);
      // o.hand: 직접 싸울 전투를 고르도록 멈춘다 (js/op_fight.js). 멈춘 자리는 S.hold 에 남아 그대로 저장된다
      if (o.hand) { S.hold = B; const F = this.fights(); if (F.length) return { hold: 'pick', fights: F }; S.hold = null; }
      return this.run(B);
    }
    // 남은 전투를 차례로 치르고 턴을 마친다
    run(B) {
      const S = this.S, rep = B.rep;
      // 전차가 모두 고장 난 전차대대처럼 싸울 부대가 없으면 자동으로 판정한다
      while (B.k < B.list.length) { const c = this.meet(B, B.list[B.k]); if (c && B.pick.includes(c.id)) { this.begin(B, c); const o = this.brief(); if ([0, 1].every(s => o.units.some(u => u.s === s && u.groups.length))) return { hold: 'fight', order: o }; B.cur = null; } if (c) this.settle(B, c); B.k++; }
      S.hold = null; this.prune(); if (this.d.mop) this.mop(); if (this.obsDay) this.obsDay(); this.rest(); this.supply();
      S.art.forEach(a => { a.fire = []; });
      S.turn++;
      for (const q of this.d.units) if (q.t === S.turn) { const spot = this.entry(q); this.put({ ...q, x: spot[0], y: spot[1] }); rep.arrive.push({ s: q.s, n: q.n }); }
      // 도착표를 고친 화기(rev, was): 그 전에 시작한 저장은 옛 도착표를 끝까지 따른다. 그러지 않으면 새 도착 턴을 이미 지난 저장에서 화기가 영영 오지 않는다
      for (const a of this.d.assets || []) { const q = a.was && (S.rev || 0) < a.rev ? { ...a, ...a.was } : a; if (q.t === S.turn) this.attach(q, rep); }
      rep.took = S.plans.length ? this.endPlans() : []; this.look(); S.loss[0] += rep.loss[0]; S.loss[1] += rep.loss[1]; S.log.push({ t: rep.t, f: rep.fights, a: rep.arrive, l: rep.loss }); rep.asks = this.askTurn(rep); if (S.turn >= this.d.turns) S.over = this.judge(); return rep;
    }
    entry(q) { for (let r = 0; r < 6; r++) for (let x = Math.max(0, q.x - r); x <= Math.min(this.w - 1, q.x + r); x++) if (!this.at(x, q.y, 1 - q.s).length && this.room(x, q.y, q.s, q.sz || 2)) return [x, q.y]; return [q.x, q.y]; }
    // 증강 화기는 가리킨 지점에 가장 가까운 부대에 붙는다
    attach(q, rep) { const L = this.S.units.filter(u => u.s === q.s && u.type !== 'tank' && u.sz <= 2 && this.S.own[this.i(u.x, u.y)] === q.s).sort((a, b) => near(a, q) - near(b, q) || b.sz - a.sz), u = L[0]; if (!u) return; for (const k in q.eq) u.eq[k] = (u.eq[k] || 0) + q.eq[k]; rep.arrive.push({ s: q.s, n: q.n, to: u.n }); }
    room(x, y, s, sz) { return this.at(x, y, s).reduce((a, u) => a + u.sz, 0) + sz <= STACK; }
    move(rep) {
      const S = this.S, N = 12, hits = new Map(), go = S.units.filter(u => u.path.length);
      for (const u of go) { u.acc = 0; u.stop = u.org < 12; }
      for (let k = 0; k < N; k++) {
        for (let i = go.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [go[i], go[j]] = [go[j], go[i]]; }
        for (const u of go) {
          if (u.stop || !u.path.length || u.men <= 25) continue; u.acc += TYPE[u.type].mp / N * (.6 + .4 * u.org / 100);
          const [x, y] = u.path[0], c = this.cost(u, u.x, u.y, x, y); let foe = this.at(x, y, 1 - u.s);
          // 흩어진 패잔병은 밀어내며 지나간다
          if (foe.length && u.sz > 1 && this.fit(u) && foe.every(e => e.org <= 30 || e.men <= 90)) { for (const e of foe) { this.cas(e, e.men * .15, rep); this.fall(e, [u], false, rep); e.stop = true; } this.prune(); foe = this.at(x, y, 1 - u.s); }
          if (foe.length) { // 접촉
            if (u.atk && this.fit(u)) { const id = this.i(x, y); if (!hits.has(id)) hits.set(id, []); hits.get(id).push(u); } else this.halt(u);
            u.stop = true; continue;
          }
          if (u.acc < c) continue; if (!this.room(x, y, u.s, u.sz)) { u.acc = c; continue; }
          u.acc -= c; u.x = x; u.y = y; u.path.shift(); u.moved = 1; S.own[this.i(x, y)] = u.s; rep.moves[u.id].push([x, y]); if (this.zoc(x, y, u.s)) u.stop = true;
        }
      }
      for (const u of S.units) { if (!u.path.length) u.atk = 0; u.acc = 0; u.stop = false; if (u.type === 'tank' && u.moved) this.bog(u); }
      return hits;
    }
    bog(u) { for (const k in u.eq) if (EQ[k].v) { let b = 0; for (let i = 0; i < u.eq[k]; i++) if (this.rnd() < .015 + .05 * this.mud) b++; u.eq[k] -= b; u.broke[k] = (u.broke[k] || 0) + b; } }
    cas(u, n, rep) { n = Math.min(u.men, Math.round(n)); u.men -= n; rep.loss[u.s] += n; const f = n / Math.max(1, u.men + n); for (const k in u.eq) if (!EQ[k].v) u.eq[k] = Math.max(0, u.eq[k] - (this.rnd() < u.eq[k] * f % 1 ? 1 : 0) - Math.floor(u.eq[k] * f)); return n; }
    wreck(us, n) { // 차량 손실. 절반쯤은 나중에 고칠 수 있다
      let out = 0; n = Math.floor(n) + (this.rnd() < n % 1 ? 1 : 0);
      for (; n > 0; n--) { const L = []; for (const u of us) for (const k in u.eq) if (EQ[k].v) for (let i = 0; i < u.eq[k]; i++) L.push([u, k]); if (!L.length) break; const [u, k] = L[Math.floor(this.rnd() * L.length)]; u.eq[k]--; out++; if (this.rnd() < .45) u.broke[k] = (u.broke[k] || 0) + 1; }
      return out;
    }
    // 포격: 진영마다 한 턴에 할 수 있는 수가 있고 포탄을 쓴다
    guns(s) { const g = this.d.art[s].guns; let n = 0; for (const [t, k] of g) if (this.S.turn >= t) n = k; return Math.max(1, n + this.favorGuns(s)); }
    shots(s) { return Math.min(this.guns(s), Math.floor(this.S.art[s].sh / this.d.art[s].use)); }
    battles(hits, rep) {
      const S = this.S, left = [this.shots(0), this.shots(1)], spend = (s, n) => { S.art[s].sh -= n * this.d.art[s].use; left[s] -= n; };
      const plan = [new Map(), new Map()]; for (const s of [0, 1]) for (const id of S.art[s].fire || []) plan[s].set(id, (plan[s].get(id) || 0) + 1);
      // 전투가 없는 칸에도 지시한 포격은 떨어진다
      const shell = (s, id, k) => { const x = id % this.w, y = Math.floor(id / this.w); for (const u of this.at(x, y, 1 - s)) { this.cas(u, u.men * .022 * k / Math.pow(this.cover(x, y, u.s), .8) * (.6 + .8 * this.rnd()), rep); u.org = Math.max(5, u.org - 6 * k / Math.sqrt(this.cover(x, y, u.s))); } };
      for (const s of [0, 1]) for (const [id, k] of plan[s]) { const n = Math.min(k, left[s]); if (n < 1) { plan[s].delete(id); continue; } plan[s].set(id, n); spend(s, n); shell(s, id, n); }
      const list = [...hits.entries()].sort((a, b) => b[1].length - a[1].length);
      return { rep, k: 0, left, pick: [], cur: null, busy: [...hits.keys()], plan: plan.map(m => [...m]), list: list.map(([id, L]) => [id, L.map(u => u.id)]) };
    }
    // 한 전투에 낀 부대를 정한다. 막는 부대가 없으면 그냥 들어간다
    meet(B, [id, ids]) {
      const S = this.S, rep = B.rep, left = B.left, busy = new Set(B.busy), A0 = ids.map(i => this.unit(i)).filter(Boolean);
        const x = id % this.w, y = Math.floor(id / this.w), A = A0.filter(u => S.units.includes(u) && u.men > 0 && Math.abs(u.x - x) + Math.abs(u.y - y) === 1); if (!A.length) return null; const s = 1 - A[0].s, had = this.at(x, y, s).length, came = had ? this.reserve(x, y, s, busy, rep) : [], Du = this.at(x, y, s);
        if (!Du.length) { this.enter(B, { id, x, y, A }); return null; }
        // 수비 쪽 포병은 남은 사격으로 스스로 돕는다
        const da = Math.min(2, left[s]); if (da) { S.art[s].sh -= da * this.d.art[s].use; left[s] -= da; }
        return { id, x, y, s, A, D: Du, came, da, busy };
    }
    enter(B, { id, x, y, A }) { for (const u of A.sort((p, q) => q.org - p.org)) if (this.room(x, y, u.s, u.sz)) { u.x = x; u.y = y; u.path = u.path.slice(1); if (!u.path.length) u.atk = 0; this.S.own[id] = u.s; B.rep.moves[u.id].push([x, y]); } }
    // 자동 판정
    settle(B, c) {
      const S = this.S, rep = B.rep, { id, x, y, s, A, D: Du, came, da, busy } = c;
        const w = this.weigh(A, [...Du.map(u => [u, 1]), ...this.helpers(x, y, s, busy)], x, y, this.sup(B, 1 - s, id), da), r = w.r * (.8 + .4 * this.rnd()), am = A.reduce((a, u) => a + u.men, 0), dm = Du.reduce((a, u) => a + u.men, 0), a0 = rep.loss.slice();
        // 무너지기 시작하면 공격 쪽의 손실은 줄고, 버티면 끝까지 얻어맞는다
        const la = (w.ds * 25 + da * 55) * (this.night ? .65 : 1) * cl(Math.sqrt(am / 1400), .6, 1.7) * cl(1.5 - .4 * r, .35, 1.25) * (.8 + .4 * this.rnd()), ld = w.pa / Math.pow(w.cov, 1.2) * 4.2 * cl(.5 + .4 * r, .5, 1.6) * (.8 + .4 * this.rnd());
        for (const u of A) { const n = this.cas(u, Math.min(la * u.men / am, u.men * .4), rep); u.org -= 9 + 90 * n / Math.max(1, u.men + n) + (r < .8 ? 6 : 0); u.ammo -= .3; }
        for (const u of Du) { const n = this.cas(u, Math.min(ld * u.men / dm, u.men * .4), rep); u.org -= 4 + 90 * n / Math.max(1, u.men + n) + 5 * Math.min(r, 2); u.ammo -= .16; }
        const ka = this.wreck(A, Math.min(w.av * .4, w.dh * .55)), kd = this.wreck(Du, w.ah * .1 + w.av * .05);
        const res = r > 3 ? 'rout' : r > 1.5 ? 'win' : r > .8 ? 'draw' : 'fail';
        for (const u of [...A, ...Du]) { u.bat = S.turn; u.org = cl(u.org, 3, 100); u.ammo = Math.max(0, u.ammo); }
        rep.fights.push({ x, y, came, s: 1 - s, a: A.map(u => u.n), d: Du.map(u => u.n), res, la: rep.loss[1 - s] - a0[1 - s], ld: rep.loss[s] - a0[s], ka, kd });
        this.after(B, c, res);
    }
    // 이긴 쪽이 칸을 차지한다
    after(B, c, res, hand) {
      const rep = B.rep, { x, y, s, A, D: Du } = c;
      if (res === 'win' || res === 'rout') { const f = rep.fights[rep.fights.length - 1], b = rep.loss[s]; for (const u of Du) this.fall(u, A, res === 'rout', rep, hand); f.ld += rep.loss[s] - b; if (!this.at(x, y, s).length) this.enter(B, c); }
      else for (const u of A) this.halt(u);
    }
    // 25명 아래로 줄어든 부대는 흩어진다. 남은 병사는 S.gone 에 센다
    prune() { const S = this.S; S.gone = S.gone || [0, 0]; S.units = S.units.filter(u => { if (u.men > 25) return true; S.gone[u.s] += u.men; return false; }); }
    // 물러난다. 갈 곳이 없으면 무너져 사라진다
    fall(u, A, rout, rep, hand) {
      const S = this.S; this.halt(u); S.fort[u.s][this.i(u.x, u.y)] *= .5; if (rout) { this.cas(u, u.men * .2, rep); u.org = Math.min(u.org, 12); }
      const home = this.home(u); let ok = false;
      for (let k = 0; k < (rout ? 2 : 1); k++) {
        const L = D4.map(([a, b]) => [u.x + a, u.y + b]).filter(([x, y]) => this.inn(x, y) && !this.at(x, y, 1 - u.s).length && this.room(x, y, u.s, u.sz) && !A.some(q => q.x === x && q.y === y));
        if (!L.length) { if (!k && hand) ok = this.through(u, rep); break; } L.sort((p, q) => (Math.abs(p[0] - home[0]) + Math.abs(p[1] - home[1]) + (this.zoc(p[0], p[1], u.s) ? 2 : 0)) - (Math.abs(q[0] - home[0]) + Math.abs(q[1] - home[1]) + (this.zoc(q[0], q[1], u.s) ? 2 : 0)));
        [u.x, u.y] = L[0]; S.own[this.i(u.x, u.y)] = u.s; if (rep.moves[u.id]) rep.moves[u.id].push([u.x, u.y]); ok = true;
      }
      if (!ok) this.cas(u, u.men, rep);
    }
    // (x, y)의 수비대가 직접 싸우다 물러날 수 있는 이웃 칸. fall()과 through()의 조건과 같다: 적이 없고, 한 부대라도 들어갈 자리가 있거나 우군을 지나 네 칸 안에 빈자리가 있다.
    // 보급 칸에 가까운 곳부터 적는다. 빈 배열이면 포위된 것이다
    back(D) {
      const u0 = D[0], { x, y, s } = u0, home = this.home(u0), far = p => Math.abs(p[0] - home[0]) + Math.abs(p[1] - home[1]) + (this.zoc(p[0], p[1], s) ? 2 : 0);
      const open = p => this.inn(...p) && !this.at(...p, 1 - s).length, fits = p => D.some(u => this.room(...p, s, u.sz));
      const way = c => { const seen = new Set([this.i(x, y), this.i(...c)]); let E = [c]; for (let n = 0; n < 4 && E.length; n++) { if (E.some(fits)) return true; const N = []; for (const p of E) for (const [a, b] of D4) { const q = [p[0] + a, p[1] + b]; if (!open(q) || seen.has(this.i(...q))) continue; seen.add(this.i(...q)); N.push(q); } E = N; } return false; };
      return D4.map(([a, b]) => [x + a, y + b]).filter(c => open(c) && way(c)).sort((p, q) => far(p) - far(q));
    }
    // 물러날 때 향하는 보급 칸. 여럿이면 가장 가까운 곳
    home(u) { const h = this.d.src[u.s]; return Array.isArray(h[0]) ? h.slice().sort((a, b) => Math.abs(a[0] - u.x) + Math.abs(a[1] - u.y) - Math.abs(b[0] - u.x) - Math.abs(b[1] - u.y))[0] : h; }
    // 직접 싸운 전투의 생존자는 옆 칸이 우군으로 꽉 찼을 뿐이면 그 칸을 지나 가장 가까운 빈자리로 빠진다. 적의 칸은 지나지 못한다.
    // 자동 판정에는 쓰지 않는다: 쉰 명 남짓한 패잔병이 살아나 폴루니노 뒤를 막으면 소련군의 공격이 줄어 실제와 멀어진다
    through(u, rep) {
      const home = this.home(u), far = p => Math.abs(p[0] - home[0]) + Math.abs(p[1] - home[1]), seen = new Set([this.i(u.x, u.y)]); let E = [[[u.x, u.y]]];
      for (let n = 0; n < 4 && E.length; n++) {
        const N = []; for (const P of E) for (const [a, b] of D4) { const [x, y] = P[P.length - 1], p = [x + a, y + b]; if (!this.inn(p[0], p[1]) || seen.has(this.i(p[0], p[1])) || this.at(p[0], p[1], 1 - u.s).length) continue; seen.add(this.i(p[0], p[1])); N.push([...P, p]); }
        const end = P => P[P.length - 1], G = N.filter(P => this.room(...end(P), u.s, u.sz)).sort((P, Q) => far(end(P)) - far(end(Q)))[0];
        if (G) { [u.x, u.y] = end(G); this.S.own[this.i(u.x, u.y)] = u.s; if (rep.moves[u.id]) rep.moves[u.id].push(...G.slice(1)); return true; }
        E = N;
      }
      return false;
    }
    // 포위전: 자기 땅을 따라 보급 칸까지 이어지지 않고, 곁에 자기 부대도 없는 땅은 가까이 있는 적의 것이 된다
    // reach()를 쓰지 않는다: 적이 노려보는 칸까지 끊긴 것으로 보므로, 외딴 전초 하나가 둘레의 땅을 모두 빼앗게 된다
    mop() {
      const S = this.S, own = S.own.slice(); for (const s of [0, 1]) {
        const src = this.d.src[s], q = (Array.isArray(src[0]) ? src : [src]).map(p => this.i(...p)).filter(i => own[i] === s), tied = new Set(q);
        while (q.length) { const c = q.pop(), x = c % this.w, y = (c - x) / this.w; for (const [a, b] of D4) { const j = this.i(x + a, y + b); if (this.inn(x + a, y + b) && own[j] === s && !tied.has(j)) { tied.add(j); q.push(j); } } }
        own.forEach((o, i) => { if (o !== s || tied.has(i)) return; const at = { x: i % this.w, y: Math.floor(i / this.w) }; if (!S.units.some(u => u.s === s && near(u, at) <= 1) && S.units.some(u => u.s !== s && this.fit(u) && near(u, at) <= 5)) S.own[i] = 1 - s; });
      }
    }
    rest() {
      const S = this.S; for (const u of S.units) {
        u.prep = 0; const z = this.zoc(u.x, u.y, u.s), i = this.i(u.x, u.y);
        if (u.bat !== S.turn || S.turn === 0 && !z) u.org = Math.min(95, u.org + (z ? 5 : u.moved ? 4 : 10) * (u.ammo > .15 ? 1 : .4));
        if (!u.moved && u.bat !== S.turn) S.fort[u.s][i] = Math.min(1, S.fort[u.s][i] + (u.type === 'eng' ? .25 : .14) * (z ? .7 : 1)); else if (!u.moved) S.fort[u.s][i] = Math.min(1, S.fort[u.s][i] + .03);
        if (this.night && !z) for (const k in u.broke) { let n = 0; for (let j = 0; j < u.broke[k]; j++) if (this.rnd() < .5) n++; u.broke[k] -= n; u.eq[k] += n; }
      }
    }
    // ---- 보급: 보급로의 길이가 도착하는 양을, 연대의 우선순위가 순서를 정한다 ----
    reach(s) {
      const n = this.w * this.h, d = new Float64Array(n).fill(1e9), src = this.d.src[s], q = (Array.isArray(src[0]) ? src : [src]).map(p => this.i(...p)).filter((i, k, L) => L.length < 2 || this.S.own[i] === s); for (const i of q) d[i] = 0; // 보급이 들어오는 칸은 여럿일 수 있다
      // 적의 땅과, 적이 노려보는데 아군이 지키지 않는 칸은 막힌다
      const S = this.S, no = S.own.map(o => o !== s ? 1 : 0); for (const u of S.units) if (u.s !== s && u.org > 30 && u.men > 90) for (const [a, b] of D4) if (this.inn(u.x + a, u.y + b)) { const j = this.i(u.x + a, u.y + b); if (!no[j]) no[j] = 2; }
      for (const u of S.units) if (u.s === s && no[this.i(u.x, u.y)] === 2) no[this.i(u.x, u.y)] = 0; const shut = (x, y) => no[this.i(x, y)] > 0;
      while (q.length) { let b = 0; for (let i = 1; i < q.length; i++) if (d[q[i]] < d[q[b]]) b = i; const c = q.splice(b, 1)[0], x = c % this.w, y = (c - x) / this.w; for (const [a, e] of D4) { const X = x + a, Y = y + e; if (!this.inn(X, Y) || shut(X, Y)) continue; const j = this.i(X, Y), rv = this.river(x, y, X, Y), k = rv === 1 ? 14 : this.has(x, y, 1) && this.has(X, Y, 1) ? 1 + .5 * this.mud : (2 + 2 * this.mud) * (this.wood(X, Y) ? 1.4 : 1); if (d[c] + k < d[j] - 1e-9) { d[j] = d[c] + k; q.push(j); } } }
      return d;
    }
    supply() {
      const S = this.S; for (const s of [0, 1]) {
        const d = this.reach(s), A = this.d.art[s]; let pool = this.d.dep[s] / 4 * (this.night ? 1.3 : .9) * this.favorSupply(s);
        S.art[s].sh = Math.min(A.max, S.art[s].sh + A.day / 4 * (1 - .4 * this.mud) * this.favorSupply(s));
        for (const u of S.units.filter(u => u.s === s).sort((a, b) => S.pri[b.g] - S.pri[a.g] || a.ammo - b.ammo)) {
          const c = d[this.i(u.x, u.y)], e = u.sup = c > 1e8 ? 0 : cl(1.15 - c / 60, .1, 1), want = Math.max(0, (S.pri[u.g] > 1 ? 1.5 : 1.2) - u.ammo), got = Math.min(want, pool / u.sz, .3) * e; u.ammo += got; pool = Math.max(0, pool - got * u.sz);
        }
      }
    }
    // ---- 실제 결과와 견주기 ----
    judge() {
      if (this.d.hist.cells) return this.tally(); const S = this.S, H = this.d.hist, own = S.own[this.i(...H.key)], L = S.units, lost = g => { let a = 0, b = 0; for (const q of this.d.units) if (q.g && q.g.startsWith(g)) { if (q.t > S.turn) continue; a += q.men; const u = this.unit(q.id); b += u ? u.men : 0; } return a - b; };
      let deep = 0; for (const u of L) if (u.g.startsWith(H.grp)) deep = Math.max(deep, u.y); const div = lost(H.grp);
      const rows = [{ k: 'land', v: own, h: H.own }, { k: 'loss', v: div, h: H.loss }, { k: 'deep', v: deep, h: H.deep }];
      // 소련군 쪽에서 본 점수. 땅 3점, 손실 2점. 나아가지 않고 병력만 아끼면 깊이에서 크게 잃는다
      let p = (own === 1 ? 3 : 0) + cl((H.loss - div) / H.loss * 3, -2, own === 1 ? 2 : .6) + cl((deep - H.deep) / 3, -4, .5); if (S.me === 0) p = -p;
      return { rows, p, lv: p > 1.2 ? 'better' : p < -1.2 ? 'worse' : 'same' };
    }
    // 빼앗은 칸으로 견준다. hist.cells: [x, y, 실제로 끝에 누가 차지했나]. 실제 손실을 모르면 loss 를 비워 두고 점수에 넣지 않는다
    tally() {
      const S = this.S, H = this.d.hist, C = H.cells, got = C.filter(c => S.own[this.i(c[0], c[1])] === 1).length, was = C.filter(c => c[2] === 1).length; let lost = 0;
      for (const q of this.d.units) if (q.g && q.g.startsWith(H.grp) && !(q.t > S.turn)) { const u = this.unit(q.id); lost += q.men - (u ? u.men : 0); }
      const rows = [{ k: 'cells', v: got, h: was, of: C.length }, { k: 'loss', v: lost, h: H.loss === undefined ? null : H.loss }]; let p = (got - was) * (H.step || 1); if (S.me === 0) p = -p;
      return { rows, p, lv: p > 1.2 ? 'better' : p < -1.2 ? 'worse' : 'same' };
    }
    save() { return JSON.stringify(this.S); }
  }
  return { Op, EQ, TYPE, PHASE, D4, STACK, FIT };
})();
