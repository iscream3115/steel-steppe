'use strict';
// 작전과 전투 잇기: 맞붙은 전투를 고르고, 부대 명단을 넘기고, 싸운 결과를 돌려받는다. 자료의 모양은 OPERATIONS.md '주고받는 자료'
// 전투 엔진을 부르지 않는다. brief()가 만든 자료를 엔진에 넘기고, 엔진이 돌려준 자료를 fightDone()에 넣는 것은 화면의 일이다
{
  const { Op, EQ } = OP, rep = (w, n) => Array(n).fill(w), CAP = 100, HOLD = 35, NEAR = 30, LATE = 15, STOP = .5, SIDE_CELLS = 3, CELL = 512;
  // 전투 부대의 정원과 무기. js/data.js 의 UNITS 와 같아야 한다 (tests/op.js 가 견준다). c: 승무원
  const KIT = {
    g_hq: { m: ['mp40', ...rep('k98', 3)] }, g_cohq: { m: ['mp40', 'mp40', ...rep('k98', 3)] }, g_fo: { m: ['mp40', 'k98', 'k98'] },
    g_sq41: { m: ['mp40', 'mg34', ...rep('k98', 8)], sq: 1 }, g_pio: { m: ['mp40', 'mp40', 'mg34', ...rep('k98', 6)], sq: 1 }, g_mg: { m: ['hmg34', ...rep('k98', 4)] },
    g_m50: { m: rep('k98', 3) }, g_m81: { m: ['p38', ...rep('k98', 5)] }, g_pak36: { m: ['p38', ...rep('k98', 4)] }, g_pak38: { m: ['p38', ...rep('k98', 4)] }, g_88: { m: ['p38', ...rep('k98', 7)] }, stug3b: { c: 4 },
    s_hq: { m: ['ppsh', 'mosin', 'mosin'] }, s_cohq: { m: ['ppsh', 'ppsh', 'mosin', 'mosin'] }, s_fo: { m: ['ppsh', 'mosin', 'mosin'] },
    s_sq41: { m: ['svt', 'dp28', ...rep('mosin', 8)], sq: 1 }, s_sap: { m: [...rep('ppsh', 7), 'mosin', 'mosin'], sq: 1 }, s_mg: { m: ['maxim', ...rep('mosin', 4)] }, s_m50: { m: rep('mosin', 2) }, s_m82: { m: rep('mosin', 5) }, s_45: { m: rep('mosin', 5) }, kv1: { c: 5 }, t34a: { c: 4 }, t70: { c: 2 }
  };
  // NEAR: 사격으로 돕는 옆 거점의 전투 부대 수 한도. LATE: 옆 칸의 예비가 들어오는 시각(분). STOP: 공격 쪽의 뒤 물결이 모두 들어온 뒤에 병사의 이만큼을 잃었으면 공격을 그친다. 셋 다 사료가 아니라 재서 정한 추정이다 (research/battle-flow.md)
  // 작전의 화기 하나가 전투의 어느 부대인가. 여기에 없는 7.5cm 보병포와 76mm 연대포는 아직 전투에 나오지 않는다. 120mm 박격포는 4문마다 지도 밖 포병 한 포대로 보낸다
  const TEAM = [{ mg34: 'g_sq41', mor5: 'g_m50', mor8: 'g_m81', p37: 'g_pak36', p50: 'g_pak38', f88: 'g_88', stug: 'stug3b' }, { dp: 's_sq41', maxim: 's_mg', mor5: 's_m50', mor8: 's_m82', p45: 's_45', kv1: 'kv1', t34: 't34a', t70: 't70' }];
  const HQ = [['g_hq', 'g_cohq', 'g_fo'], ['s_hq', 's_cohq', 's_fo']], ARM = ['k98', 'mosin'], GUNW = { mg34: ['mg34', 'hmg34'], dp: ['dp28'] }, GUNS = [['a_105', 'a_150', 'a_81'], ['b_122', 'b_76', 'b_kat']];
  const live = e => e.m ? e.m.length : e.c, sum = (L, f) => L.reduce((a, e) => a + f(e), 0), front = r => sum(r.L, live), bad = m => ({ err: m });
  Object.assign(OP, { KIT, TEAM, CAP });

  Object.assign(Op.prototype, {
    // ---- 명단: u.ro = { men 맞춘 병력, rear 후방 인원, n 다음 번호, L: [{ id, k 부대 종류, q 작전 화기, xp, n 다음 병사 번호, m: [[번호, 무기]], c 승무원, b 고장 }] } ----
    // 처음 싸울 때 만들고, 그 뒤 자동 판정이나 편성으로 바뀐 병력과 화기에 맞춘다. 늘 앞줄 + 후방 = u.men 이다
    enlist(u) {
      const q0 = u.ro ? null : this.d.units.find(q => q.id === u.id), r = u.ro = u.ro || { men: u.men, rear: u.men, n: 0, L: [], ...(q0 && q0.sap ? { sp: q0.sap } : {}) }, T = TEAM[u.s], arm = ARM[u.s], fresh = new Set();
      const make = (k, q) => { const e = { id: `${u.id}.${++r.n}`, k, q, xp: this.vet(u) }; if (KIT[k].c) { e.c = 0; } else { e.m = []; e.n = 0; } r.L.push(e); fresh.add(e); return e; };
      const drop = e => { r.rear += live(e); r.L.splice(r.L.indexOf(e), 1); };
      // 그동안의 손실은 대부분 앞줄에서 난다
      const d = r.men - u.men; if (d > 0) { const F = front(r), f = Math.min(F, Math.max(d - r.rear, Math.round(d * .9))); this.fell(r.L, f); r.rear -= d - f; } else r.rear -= d;
      r.men = u.men;
      for (const k in T) {
        const size = e => live(e) + (e.k === 's_sap' ? 1.5 : 0), V = EQ[k].v, want = u.eq[k] || 0, on = () => r.L.filter(e => e.q === k && !e.b); let L = on().sort((a, b) => size(a) - size(b)), out = L.length - want;
        for (const e of L) { if (out-- <= 0) break; if (V && r.L.filter(q => q.q === k && q.b).length < (u.broke[k] || 0)) e.b = 1; else drop(e); }
        for (let n = want - on().length; n > 0; n--) {
          const fix = V ? r.L.find(e => e.q === k && e.b) : GUNW[k] && r.L.filter(e => KIT[e.k].sq && !e.q).sort((a, b) => live(b) - live(a))[0]; if (fix) { fix.b = 0; fix.q = k; continue; }
          let kit = T[k]; if (k === 'mg34') { if (u.type === 'eng') kit = 'g_pio'; else if (r.L.filter(e => e.k === 'g_mg').length < Math.round(want * (u.sz > 1 ? .3 : .18))) kit = 'g_mg'; }
          if (k === 'dp' && r.sp > 0) { kit = 's_sap'; r.sp--; } // 공병분대는 새로 더하지 않고 소총분대 하나를 대신한다. 처음 짤 때만 만들고, 잃으면 다시 생기지 않는다
          make(kit, k);
        }
        if (V) for (let L = r.L.filter(e => e.q === k && e.b), n = L.length - (u.broke[k] || 0); n > 0; n--) drop(L.pop());
      }
      for (const e of r.L.slice()) if (KIT[e.k].sq && !e.q && live(e) < 3) drop(e);
      // 소대 본부는 분대 셋마다, 중대 본부와 관측반은 소대 셋마다
      const sq = r.L.filter(e => KIT[e.k].sq).length, np = Math.ceil(sq / 3), nc = sq > 2 ? Math.ceil(np / 3) : 0;
      HQ[u.s].forEach((k, i) => { const L = r.L.filter(e => e.k === k), n = i ? nc : np; for (let j = L.length; j < n; j++) make(k, ''); for (let j = L.length; j > n; j--) drop(L[j - 1]); });
      // 후방 인원으로 자리를 채운다. 새로 만든 반은 정원까지, 줄어든 반은 절반까지. 후방이 병력의 1/4을 넘으면 줄어든 반도 정원까지 채운다
      const keep = u.sz > 1 ? Math.round(u.men * .1) : 0, most = Math.round(u.men * .25), full = e => KIT[e.k].c || (fresh.has(e) || r.rear > most ? KIT[e.k].m.length : Math.ceil(KIT[e.k].m.length / 2)), rank = e => KIT[e.k].c ? 0 : KIT[e.k].sq ? 3 : e.q ? 1 : 2;
      for (const g of [0, 1, 2, 3]) { const L = r.L.filter(e => !e.b && rank(e) === g); for (let go = true; go && r.rear > keep;) { go = false; for (const e of L) if (live(e) < full(e) && r.rear > keep) { r.rear--; if (e.m) { e.m.push([e.n, fresh.has(e) ? KIT[e.k].m[e.n] : arm]); e.n++; } else e.c++; go = true; } } }
      // 화기는 누군가 들고 있어야 한다
      for (const e of r.L) if (GUNW[e.q] && e.m.length && !e.m.some(m => GUNW[e.q].includes(m[1]))) e.m[Math.min(1, e.m.length - 1)][1] = e.k === 'g_mg' ? 'hmg34' : GUNW[e.q][0];
      return r;
    },
    vet(u) { const q = this.rnd(); return Math.max(0, Math.min(4, (u.xp === undefined ? (this.d.xp || [2, 2])[u.s] : u.xp) + (q < .18 ? 1 : q > .82 ? -1 : 0))); },
    fell(L, n) { let t = sum(L, live); for (; n > 0 && t > 0; n--, t--) { let k = Math.floor(this.rnd() * t); for (const e of L) { if (k >= live(e)) { k -= live(e); continue; } if (e.m) e.m.splice(k, 1); else e.c--; break; } } },
    // 편성으로 병력을 옮길 때 분대도 함께 옮긴다. 명단이 아직 없으면 할 일이 없다
    rolled(a, b) { if (!a.ro && !(b && b.ro)) return false; this.enlist(a); if (b) this.enlist(b); return true; },
    hand(a, b, men, eq) {
      const A = a.ro, B = b.ro = b.ro || { men: 0, rear: 0, n: 0, L: [] }, go = [];
      for (const k in eq) { const L = A.L.filter(e => e.q === k && !e.b); for (let i = 0; i < eq[k] && i < L.length; i++) go.push(L[Math.floor(i * L.length / eq[k])]); }
      A.L = A.L.filter(e => !go.includes(e)); B.L.push(...go); let d = men - sum(go, live);
      for (; d < 0; d++) { const e = go.reduce((p, q) => live(q) > live(p) ? q : p); if (e.m) e.m.pop(); else e.c--; A.rear++; }
      const n = Math.min(d, A.rear); A.rear -= n; if (d > n) this.fell(A.L, d - n); B.rear += d; A.men -= men; B.men += men;
    },
    pool(a, b) { a.ro.L.push(...b.ro.L); a.ro.rear += b.ro.rear; a.ro.men += b.ro.men; },

    // ---- 고르기: advance({ hand: 1 }) 이 접촉까지 진행하고 멈춘다 ----
    // 플레이어의 부대가 낀 전투만 고를 수 있다. 적은 아는 만큼만 적는다
    fights() {
      const B = this.S.hold, me = this.S.me; if (!B) return []; const out = [];
      for (const [id, L] of B.list.slice(B.k)) {
        const [x, y] = this.xy(id), A = L.map(i => this.unit(i)).filter(Boolean); if (!A.length) continue; const s = A[0].s, D = this.at(x, y, 1 - s); if (!D.length) continue; const own = s === me ? A : D; if (!own.some(u => this.mine(u))) continue;
        const g = s === me ? this.guess(A, x, y, this.sup(B, s, id)) : null;
        out.push({ id, x, y, att: s, own: own.map(u => u.id), foe: this.known(me).filter(e => s === me ? e.x === x && e.y === y : A.some(u => u.id === e.id)), from: s === me ? A.map(u => [u.x, u.y]) : null, r: g ? g.r : null, guns: this.sup(B, me, id), ...(s === me && OBS.on ? { lane: A.filter(u => this.laned(u)).map(u => u.id) } : {}), pick: B.pick.includes(id) ? 1 : 0 });
      }
      return out;
    },
    xy(id) { const x = id % this.w; return [x, (id - x) / this.w]; },
    sup(B, s, id) { const p = B.plan[s].find(q => q[0] === id); return p ? p[1] : 0; },
    // 지금 멈춰 있는 까닭. 저장한 작전을 이어할 때도 쓴다: null, { hold: 'pick', fights }, { hold: 'fight', order }
    pending() { const B = this.S.hold; return !B ? null : B.cur ? { hold: 'fight', order: this.brief() } : { hold: 'pick', fights: this.fights() }; },
    // 직접 싸울 전투의 번호들. 고른 것부터 벌어지고, 나머지는 자동으로 판정한다
    fightPick(ids) { const B = this.S.hold; if (!B || B.cur) return bad('고를 때가 아니다'); const ok = new Set(this.fights().map(f => f.id)); B.pick = [...new Set(ids)].filter(i => ok.has(i)); const n = q => B.pick.includes(q[0]) ? B.pick.indexOf(q[0]) : 99; B.list = B.list.map((q, i) => [q, i]).sort((a, b) => n(a[0]) - n(b[0]) || a[1] - b[1]).map(q => q[0]); return this.run(B); },
    // 전투단이 지키는 칸이 공격받을 때 옆에서 돕는 부대: N 은 자기 칸에서 쏘기만 하고, R 은 맞닿은 칸에서 LATE 분에 들어온다
    // 이번 턴에 공격받는 칸의 부대와 이미 싸운 부대는 뺀다. 요새나 역 같은 거점(anchor)의 마지막 부대는 자리를 비우지 않는다
    beside(B, c) {
      const S = this.S, { x, y, s } = c; if (this.cmd(s) !== 'kg') return { N: [], R: null }; const busy = new Set(B.busy), x0 = Math.max(0, Math.min(this.w - SIDE_CELLS, x - 1)), y0 = Math.max(0, Math.min(this.h - SIDE_CELLS, y - 1)), d = u => Math.abs(u.x - x) + Math.abs(u.y - y);
      const L = S.units.filter(u => u.s === s && d(u) > 0 && u.x >= x0 && u.x < x0 + SIDE_CELLS && u.y >= y0 && u.y < y0 + SIDE_CELLS && this.fit(u) && u.bat !== S.turn && !busy.has(this.i(u.x, u.y))).sort((a, b) => d(a) - d(b) || a.men - b.men);
      const R = L.find(u => d(u) === 1 && u.men <= 420 && u.org > 40 && !u.moved && !(this.d.anchor.some(a => a[0] === u.x && a[1] === u.y) && this.at(u.x, u.y, s).length === 1)) || null;
      return { N: L.filter(u => u !== R), R };
    },
    begin(B, c) { const { N, R } = this.beside(B, c); this.S.fno = (this.S.fno || 0) + 1; for (const u of [...c.A, ...c.D, ...N, ...(R ? [R] : [])]) this.enlist(u); if (OBS.on) this.lanes(c); B.cur = { ...(OBS.on ? { obs: 1 } : {}), stop: STOP, N: N.map(u => u.id), R: R ? R.id : null, no: this.S.fno, id: c.id, s: c.s, A: c.A.map(u => u.id), D: c.D.map(u => u.id), came: c.came, da: c.da }; },
    again(B) { const q = B.cur, [x, y] = this.xy(q.id), U = L => L.map(i => this.unit(i)); return { id: q.id, x, y, s: q.s, A: U(q.A), D: U(q.D), N: U(q.N || []), R: q.R ? this.unit(q.R) : null, came: q.came, da: q.da, busy: new Set(B.busy) }; },
    // 시작한 전투를 그만두고 자동 판정에 맡긴다
    fightAuto() { const B = this.S.hold; if (!B || !B.cur) return bad('벌어진 전투가 없다'); const c = this.again(B); B.cur = null; this.settle(B, c); B.k++; return this.run(B); },

    // ---- 넘기는 자료. 상태를 바꾸지 않으므로 몇 번을 불러도 같다 ----
    brief() {
      const B = this.S.hold; if (!B || !B.cur) return null; const S = this.S, c = this.again(B), { x, y, s } = c, att = 1 - s, d = this.date(), sup = this.sup(B, att, c.id), f = this.field(x, y, this.turned(c)), now = this.phase;
      const guns = (s, n) => { const o = []; for (let i = 0; i < Math.min(3, n); i++) { const k = (this.d.guns || GUNS)[s][i], b = this.battery(s, k, s === att ? c.A : c.D); o.push({ s, k, ...(b ? { n: b } : {}) }); } return o; }, form = (u, s) => ({ id: u.id, n: u.n, s, type: u.type, org: Math.round(u.org), pos: f.at(u.x, u.y), groups: this.groups(u) }), U = [...c.A.map(u => form(u, att)), ...c.D.map(u => form(u, s))], T = c.N.map(u => ({ ...form(u, s), near: 1 }));
      const own = L => { const s = L[0].s, n = Math.floor(sum(L, u => u.eq.mor12 || 0) / 4); return s && n ? [{ s, k: 'b_120', n: L.slice().sort((a, b) => (b.eq.mor12 || 0) - (a.eq.mor12 || 0))[0].n }] : []; }; // 부대가 스스로 가진 박격포라 그 부대의 이름을 붙인다
      this.waves(U, this.trim(T)); if (c.R) { const u = { ...form(c.R, s), late: LATE }; for (const g of u.groups) g.w = 1; U.push(u); } U.push(...T.filter(u => u.groups.length)); const digs = [0, 1].map(q => q === s ? +S.fort[s][c.id].toFixed(2) : 0);
      return {
        v: 1, op: S.id, no: c.id + ':' + S.turn + ':' + B.cur.no, me: S.me, att, turns: 45, cap: CAP, ...(B.cur.stop ? { stop: B.cur.stop } : {}),
        date: { y: d.y, m: d.m, d: d.d, p: now }, weather: now === 3 ? 'night' : this.see() < .6 ? 'fog' : now === 0 ? 'dawn' : this.d.season === 'winter' ? 'overcast' : this.mud >= 1 ? 'rain' : 'overcast', season: this.d.season || 'summer', mud: this.mud,
        field: f.data, goal: { n: this.place(x, y), pos: f.at(x, y), r: 120 }, ...(B.cur.obs ? this.posts(c, digs) : { dig: digs }), ...(this.d.back ? { back: this.back(c.D).map(p => f.at(...p)) } : {}), units: U, ...(B.cur.obs ? { obs: this.obsOut(c, f, T) } : {}), arty: [...guns(att, sup), ...own(c.A), ...guns(s, c.da), ...own(c.D)],
        seen: this.known(S.me).filter(e => U.some(u => u.id === e.id && !u.late)).map(e => ({ id: e.id, lv: e.lv }))
      };
    },
    // 소대로 묶는다. 묶음의 첫 부대가 지휘반이다. 한 부대: { id, k, xp, ammo, men: [[번호, 무기]] } 또는 { id, k, xp, ammo, crew }
    groups(u) {
      const L = u.ro.L.filter(e => !e.b && live(e) > 0), G = [], pack = e => ({ id: e.id, k: e.k, xp: e.xp, ammo: +Math.min(u.ammo, 1.5).toFixed(2), ...(e.m ? { men: e.m.map(m => m.slice()) } : { crew: e.c }) }), of = k => L.filter(e => e.k === k), H = HQ[u.s];
      const sq = L.filter(e => KIT[e.k].sq), hq = of(H[0]), m5 = of(u.s ? 's_m50' : 'g_m50'), add = (k, E, no) => { if (E.length) G.push({ k, no, u: E.map(pack) }); };
      const nc = Math.max(of(H[1]).length, of(H[2]).length); for (let i = 0; i < nc; i++) add('hq', [of(H[1])[i], of(H[2])[i]].filter(Boolean), i + 1);
      const np = Math.max(hq.length, Math.ceil(sq.length / 3)); for (let i = 0; i < np; i++) add('rifle', [hq[i], ...sq.slice(i * 3, i * 3 + 3), m5[i]].filter(Boolean), i + 1);
      for (const k of new Set(L.map(e => e.k))) { if (H.includes(k) || KIT[k].sq) continue; const E = m5.length && k === m5[0].k ? m5.slice(np) : of(k), n = KIT[k].c && k !== 'stug3b' ? 3 : 2; for (let i = 0; i < E.length; i += n) add(k, E.slice(i, i + n), i / n + 1); }
      return G;
    },
    // 한꺼번에 싸우는 부대가 CAP 을 넘으면 양쪽을 같은 비율로 나눠 여러 물결(w)로 만든다. 앞 물결에도 병과가 고루 섞인다
    // 병력 비율로 나누되, 적은 쪽도 HOLD 개까지는 처음부터 선다. 작은 수비대가 본부만 남고 분대는 뒤로 밀리지 않게
    // 옆 거점은 가까운 칸부터 NEAR 개까지만 보낸다. 묶음째로 넣는다. 돌려주는 값은 보내는 부대의 수
    trim(T) { let k = 0; for (const u of T) { const G = []; for (const g of u.groups) if (k + g.u.length <= NEAR) { g.w = 0; G.push(g); k += g.u.length; } u.groups = G; } return k; },
    waves(U, used = 0) {
      const CAP = OP.CAP - used, n = g => g.u.length, T = [0, 1].map(s => sum(U.filter(u => u.s === s), u => sum(u.groups, n))), all = T[0] + T[1], low = s => Math.min(T[s], HOLD);
      for (const s of [0, 1]) {
        const lim = all <= CAP ? 1e9 : Math.max(low(s), Math.min(CAP - low(1 - s), Math.floor(CAP * T[s] / all))), G = []; for (const u of U) if (u.s === s) for (const g of u.groups) { const same = u.groups.filter(q => q.k === g.k); G.push([g.k === 'hq' ? (g.no - 1) / same.length : (g.no - .5) / same.length, g]); }
        let w = 0, k = 0; G.sort((a, b) => a[0] - b[0]); for (const [, g] of G) { if (k && k + n(g) > lim) { w++; k = 0; } g.w = w; k += n(g); }
      }
    },
    // 소련군이 전장의 동쪽(+x)에 오도록 지도를 돌린다. rot: 시계 방향 90도의 횟수
    turned(c) { let X = 0, Y = 0; for (const u of c.A) { X += u.x - c.x; Y += u.y - c.y; } if (c.s) { X = -X; Y = -Y; } return Math.abs(X) > Math.abs(Y) ? X > 0 ? 0 : 2 : Y > 0 ? 3 : 1; },
    // 작전 지도에서 3x3칸(1,536m)을 잘라 전장 좌표(m, 왼쪽 위가 0)로 바꾼다. 길과 물길은 꺾은선, 고도는 격자다
    field(x, y, rot) {
      const m = this.m, N = SIDE_CELLS, W = N * CELL, x0 = Math.max(0, Math.min(this.w - N, x - 1)), y0 = Math.max(0, Math.min(this.h - N, y - 1)), h = W / 2;
      const spin = (a, b) => { a -= h; b -= h; const [p, q] = [[a, b], [-b, a], [-a, -b], [b, -a]][rot]; return [p + h, q + h]; }, back = (a, b) => { a -= h; b -= h; const [p, q] = [[a, b], [b, -a], [-a, -b], [-b, a]][rot]; return [p + h, q + h]; };
      const at = (cx, cy) => spin((cx - x0 + .5) * CELL, (cy - y0 + .5) * CELL).map(Math.round), pad = 200, P = {}, G = { vil: { r: 120, kind: 'wood' }, road: 'dirt', river: [1e9, 6], brook: 3, wade: 1, theme: 'steppe', ...this.d.land };
      for (const k of ['road', 'rail', 'water', 'wood']) {
        P[k] = []; for (const [no, L] of (m.lines[k] || []).entries()) {
          // 길은 { k 종류, p }, 물길은 { w 폭, wade 걸어서 건넘, p }
          let km = 0; if (k === 'water') for (let i = 2; i < L.length; i += 2) km += Math.hypot(L[i] - L[i - 2], L[i + 1] - L[i - 1]); const dress = p => k === 'road' ? { k: m.paved && m.paved[no] ? 'paved' : G.road, p } : k === 'water' ? m.deep && no < m.deep ? { w: G.river[1], wade: 0, p } : { w: km > G.river[0] ? G.river[1] : G.brook, wade: G.wade, p } : p;
          const q = []; for (let i = 0; i < L.length; i += 2) q.push([L[i] * 1000 - x0 * CELL, L[i + 1] * 1000 - y0 * CELL]);
          if (k === 'wood') { let a = q; for (const [i, v, sg] of [[0, -pad, 1], [0, W + pad, -1], [1, -pad, 1], [1, W + pad, -1]]) a = cutPoly(a, i, v, sg); if (a.length > 2) P[k].push(a.map(p => spin(p[0], p[1]).map(Math.round))); continue; }
          let run = []; const end = () => { if (run.length > 1) P[k].push(dress(run.map(p => spin(p[0], p[1]).map(Math.round)))); run = []; };
          for (let i = 0; i + 1 < q.length; i++) { const c = cutLine(q[i], q[i + 1], -pad, W + pad); if (!c) { end(); continue; } if (!run.length || run[run.length - 1] + '' !== c[0] + '') { end(); run.push(c[0]); } run.push(c[1]); } end();
        }
      }
      const raw = this.raw = this.raw || (typeof atob === 'function' ? atob(m.e) : Buffer.from(m.e, 'base64').toString('latin1')), kx = m.ew / this.w, ky = m.eh / this.h, E = (i, j) => raw.charCodeAt(Math.max(0, Math.min(m.eh - 1, j)) * m.ew + Math.max(0, Math.min(m.ew - 1, i))) / 3 + (m.base === undefined ? 150 : m.base);
      const n = 25, z = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [a, b] = back(i * W / (n - 1), j * W / (n - 1)), u = (x0 + a / CELL) * kx - .5, v = (y0 + b / CELL) * ky - .5, p = Math.floor(u), q = Math.floor(v), s = u - p, t = v - q; z.push(+((E(p, q) * (1 - s) + E(p + 1, q) * s) * (1 - t) + (E(p, q + 1) * (1 - s) + E(p + 1, q + 1) * s) * t).toFixed(1)); }
      const vil = this.d.sites.filter(s => s.x >= x0 && s.x < x0 + N && s.y >= y0 && s.y < y0 + N).map(s => ({ n: s.n, pos: at(s.x, s.y), r: s.r || G.vil.r, kind: s.kind || G.vil.kind }));
      // 건물: 작전 지도에 자리가 있으면 그대로 보낸다. 가운데 좌표와 x축, y축 길이(m)
      const bld = []; if (m.bld) for (let i = 0; i < m.bld.length; i += 6) { const [bx, by, bw, bh, fl, br] = m.bld.slice(i, i + 6), a = bx - x0 * CELL, b = by - y0 * CELL; if (a < 0 || b < 0 || a > W || b > W) continue; const [p, q] = spin(a, b).map(Math.round); bld.push({ x: p, y: q, w: rot & 1 ? bh : bw, h: rot & 1 ? bw : bh, fl, kind: br ? 'brick' : 'wood' }); }
      return { at, data: { ...(m.bld ? { bld } : {}), w: W, h: W, x0, y0, rot, theme: G.theme, seed: 1000 + this.i(x0, y0), z: { n, m: z }, ...P, vil } };
    },

    // ---- 돌려받는 자료를 확인하고 반영한다. 틀리면 { err } 를 돌려주고 아무것도 바꾸지 않는다 ----
    fightCheck(o, R) {
      if (!R || R.no !== o.no) return '다른 전투의 결과다'; if (![-1, 0, 1].includes(R.own)) return '땅의 주인이 없다'; if (!Array.isArray(R.units)) return '부대가 없다'; const M = new Map();
      for (const r of R.units) { if (M.has(r.id)) return '두 번 돌아온 부대 ' + r.id; M.set(r.id, r); }
      for (const u of o.units) for (const g of u.groups) for (const e of g.u) {
        const r = M.get(e.id); if (!r) return '돌아오지 않은 부대 ' + e.id; M.delete(e.id); if (!['ok', 'out', 'surr', 'never'].includes(r.st)) return '모르는 상태 ' + e.id;
        if (e.men) { if (!Array.isArray(r.men)) return '병사 명단이 없다 ' + e.id; const had = new Set(e.men.map(m => m[0])); for (const m of r.men) if (typeof m[1] !== 'string' || !had.delete(m[0])) return '넘기지 않은 병사 ' + e.id + '/' + m[0]; if (r.st === 'never' && r.men.length !== e.men.length) return '싸우지 않은 부대의 병사가 줄었다 ' + e.id; }
        else { if (!Number.isInteger(r.crew) || r.crew < 0 || r.crew > e.crew) return '승무원 수 ' + e.id; if (r.st === 'never' && r.crew !== e.crew) return '싸우지 않은 전차의 승무원이 줄었다 ' + e.id; if (r.st !== 'never' && !['ok', 'immob', 'gun', 'left', 'dead', 'burn'].includes(r.veh)) return '차량 상태 ' + e.id; }
        for (const k in r.ammo || {}) if (!(r.ammo[k] >= 0 && r.ammo[k] <= e.ammo + .01)) return '탄약이 늘었다 ' + e.id;
      }
      return M.size ? '넘기지 않은 부대 ' + [...M.keys()][0] : '';
    },
    fightDone(R) {
      const S = this.S, B = S.hold; if (!B || !B.cur) return bad('벌어진 전투가 없다'); const o = this.brief(), e = this.fightCheck(o, R) || this.obsCheck(o, R); if (e) return bad(e); this.obsIn(o, R);
      const c = this.again(B), att = 1 - c.s, own = R.own < 0 ? c.s : R.own, M = new Map(R.units.map(r => [r.id, r])), U = [], a0 = B.rep.loss.slice(), lost = [0, 0], late = [];
      for (const q of o.units) {
        const u = this.unit(q.id), r = u.ro, eq0 = { ...u.eq }, held = q.near || own === u.s, sent = q.groups.flatMap(g => g.u); let dead = 0, out = 0, used = 0, in_ = 0;
        for (const p of sent) {
          const x = M.get(p.id), e = r.L.find(e => e.id === p.id); if (x.st === 'never') continue; in_++; const was = live(e), gone = x.st === 'surr', key = e.q;
          if (e.m) {
            e.m = gone ? [] : x.men.map(m => [m[0], m[1]]); if (x.st === 'out') out += e.m.length;
            // 화기는 들고 나온 사람이 있거나 싸움터를 지켰으면 남는다
            const kept = key && (held && x.gun !== 0 || !gone && (GUNW[key] ? e.m.some(m => GUNW[key].includes(m[1])) : e.m.length > 0 && x.gun !== 0)); if (key && !kept) { u.eq[key]--; e.q = ''; }
            dead += was - e.m.length; if (!KIT[e.k].sq && !e.q && key || !e.m.length) { r.rear += e.m.length; r.L.splice(r.L.indexOf(e), 1); }
          } else {
            e.c = gone ? 0 : x.crew; dead += was - e.c; const go = gone && x.veh === 'ok' ? 'immob' : x.veh; // 버린 차량은 땅을 지킨 쪽이 되찾는다
            if (go !== 'ok') { const fix = go === 'gun' && !gone || held && (go === 'gun' || go === 'immob' || go === 'left' || go === 'dead' && this.rnd() < .45); u.eq[key]--; lost[u.s]++; if (fix) { u.broke[key] = (u.broke[key] || 0) + 1; e.b = 1; } else { r.rear += e.c; r.L.splice(r.L.indexOf(e), 1); } }
          }
          const A = Object.values(x.ammo || {}); if (A.length) used += p.ammo - sum(A, v => v) / A.length;
        }
        const men0 = u.men, org0 = u.org, ammo0 = u.ammo, eq = {}; u.men -= dead; r.men = u.men; B.rep.loss[u.s] += dead;
        if (in_) { u.ammo = Math.max(0, u.ammo - used / sent.length); u.org = Math.max(3, Math.min(100, u.org - ((u.s === att ? 9 : q.near ? 1 : 4) + 90 * dead / Math.max(1, men0) + 20 * out / Math.max(1, men0)))); }
        u.bat = S.turn; for (const k in eq0) if (eq0[k] > u.eq[k]) eq[k] = eq0[k] - u.eq[k];
        if (q.late && in_) late.push(u.n);
        if (q.late && in_ && (own !== u.s || this.room(c.x, c.y, u.s, u.sz))) { if (B.rep.moves[u.id]) B.rep.moves[u.id].push([c.x, c.y]); this.halt(u); u.x = c.x; u.y = c.y; u.moved = 1; u.res = 0; c.D.push(u); } // 온 예비는 떠난 칸을 비우고 싸운 칸에 남는다
        if (u.s === S.me) U.push({ ...(q.near ? { near: 1 } : q.late ? { late: 1 } : {}), id: u.id, n: u.n, men0, men: u.men, org0: Math.round(org0), org: Math.round(u.org), ammo0: +ammo0.toFixed(2), ammo: +u.ammo.toFixed(2), lost: eq });
      }
      B.cur = null; this.prune(); c.A = c.A.filter(u => S.units.includes(u)); c.D = c.D.filter(u => S.units.includes(u)); const L = B.rep.loss;
      B.rep.fights.push({ x: c.x, y: c.y, came: c.came, s: att, a: o.units.filter(u => u.s === att).map(u => u.n), d: o.units.filter(u => u.s !== att && !u.near && !(u.late && !late.includes(u.n))).map(u => u.n), ...(o.units.some(u => u.near) ? { nb: o.units.filter(u => u.near).map(u => u.n) } : {}), ...(late.length ? { late } : {}), ...(R.stop ? { stop: 1 } : {}), res: own === att ? 'win' : R.own < 0 ? 'draw' : 'fail', la: L[att] - a0[att], ld: L[c.s] - a0[c.s], ka: lost[att], kd: lost[c.s], hand: 1, us: U });
      this.after(B, c, own === att ? 'win' : 'fail', 1); B.k++; return this.run(B);
    }
  });
  // ---- 방어 시설: 철조망과 지뢰밭 (OBSTACLES.md, research/obstacles.md) ----
  // on 이 0이면 상태도 명령서도 예전과 똑같다. 자동 판정에는 쓰지 않는다: 참호 fort 가 이미 진지 전체의 단단함을 나타낸다
  // G: 등급마다 철조망의 줄 수와 정면 1m의 지뢰 수. 사용자가 정한 기준이고 수는 추정이다. 1은 하루 이틀, 2는 몇 주, 3은 이름난 거점
  // 턴이 지나 저절로 오르는 것은 1등급까지다: 하루 지키면 철조망 한 줄, 이틀이면 두 줄. 대전차 지뢰는 길이 있는 칸에만 놓는다
  const OBS = { on: 1, G: [{}, { wire: 1, at: .2 }, { wire: 2, at: .5, ap: .5 }, { wire: 3, at: 1, ap: 1 }], LANE: [1.5, 3], most: 6, gaps: 16 }, SIDE = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
  const spot = (i, k, n) => { let h = (i * 73856093 ^ k.charCodeAt(0) * 19349663 ^ n * 83492791) >>> 0; h = Math.imul(h ^ h >>> 13, 1274126177) >>> 0; return ((h ^ h >>> 16) >>> 0) % 1000 / 1000; }; // 작전의 난수를 쓰지 않는 자리 정하기
  OP.OBS = OBS;
  Object.assign(Op.prototype, {
    // S.obs: { 칸: { 쪽: { 종류: { s 놓은 편, n 줄 수 또는 d 밀도, left 남은 비율, gap: [{ q, w, s, kn }], kn 상대가 아는가 } } } }. S.keep: { 칸: [지킨 편, 턴] }
    // 이 규칙이 생기기 전의 저장은 여기서 처음 만든다. 처음 지키던 편이 아직 가진 칸에만 놓는다
    works() {
      const S = this.S; if (S.obs) return S.obs; S.obs = {}; S.keep = {};
      for (const [x, y, g, dirs, more] of this.d.works || []) { const i = this.i(x, y), s = this.d.line(x, y); if (S.own[i] === s) for (const k of dirs) this.lay(i, k, s, { ...OBS.G[g], ...more }); }
      for (const u of S.units) { const i = this.i(u.x, u.y); if (S.fort[u.s][i] >= .3) S.keep[i] = [u.s, 4]; } // 이미 자리를 파고 있던 부대는 하루 지킨 것으로 본다
      return S.obs;
    },
    // 칸 i 의 k 쪽에 놓는다. 다리 없는 강 쪽에는 놓지 않고, 숲에는 대전차 지뢰를 놓지 않는다. 지키는 쪽만 아는 순찰로가 하나 있다
    lay(i, k, s, G) {
      const [x, y] = this.xy(i), [a, b] = SIDE[k], X = x + a, Y = y + b; if (!this.inn(X, Y) || this.river(x, y, X, Y) === 1) return; const O = this.S.obs[i] = this.S.obs[i] || {}, D = O[k] = O[k] || {}, q = +(.15 + .7 * spot(i, k, 0)).toFixed(3);
      for (const t of ['wire', 'at', 'ap']) { if (!G[t] || t === 'at' && (this.wood(x, y) || this.wood(X, Y))) continue; const o = D[t], v = t === 'wire' ? 'n' : 'd'; if (o) o[v] = Math.max(o[v], G[t]); else D[t] = { s, [v]: G[t], left: 1, gap: [{ q, w: 1.5, s, kn: 0 }], kn: 0 }; }
      if (!Object.keys(D).length) delete O[k]; if (!Object.keys(O).length) delete this.S.obs[i];
    },
    // 턴이 끝날 때: 옮기지도 싸우지도 않은 부대가 하루(4턴) 지킨 칸은 적의 땅을 보는 쪽에 장애물을 놓고, 있던 것은 고친다. 빼앗은 칸의 장애물은 하루 뒤 새 주인의 것이 된다
    obsDay() {
      if (!OBS.on) return; const S = this.S, O = this.works(), K = {}, near = new Map(); for (const u of S.units) { const i = this.i(u.x, u.y), q = near.get(i) || { s: u.s, ok: 0 }; if (!u.moved && u.bat !== S.turn) q.ok = 1; if (u.bat === S.turn) q.hit = 1; near.set(i, q); }
      for (const [i, q] of near) {
        if (S.own[i] !== q.s) continue; const was = S.keep[i], n = was && was[0] === q.s ? was[1] : 0, t = q.ok && !q.hit ? n + 1 : n; K[i] = [q.s, t]; if (t === n || t % 4) continue;
        for (const k in O[i] || {}) for (const o of Object.values(O[i][k])) { if (o.s !== q.s) { o.s = q.s; o.kn = 1; } o.left = Math.min(1, +(o.left + .34).toFixed(2)); o.gap = o.gap.slice(0, 1).map(g => ({ ...g, w: 1.5, s: q.s, kn: 0 })); }
        const [x, y] = this.xy(i); if (this.town(x, y)) continue; const G = { wire: Math.min(2, t / 4), at: this.has(x, y, 1) ? OBS.G[1].at : 0 };
        for (const k in SIDE) { const [a, b] = SIDE[k]; if (this.inn(x + a, y + b) && S.own[this.i(x + a, y + b)] !== q.s) this.lay(i, k, q.s, G); }
      }
      S.keep = K;
      // 밤 턴 내내 한 칸에 머문 부대(옮기지도 싸우지도 않음). 그 칸에 있는 동안은 옆 칸을 칠 준비가 된 것으로 본다
      const E = {}; for (const u of S.units) { const i = this.i(u.x, u.y); if (this.night && !u.moved && u.bat !== S.turn || S.eve && S.eve[u.id] === i) E[u.id] = i; } S.eve = E;
    },
    // 이 부대가 지금 칸에서 바로 공격하면 밤사이 낸 길을 받는가. 받으면 까닭: first 작전 전부터 준비, plan 공격 계획, night 그 칸에서 밤을 보냄. 못 받으면 ''
    // 두 진영, AI와 플레이어가 같다. 바뀌는 것은 길뿐이고, 자동 판정이 쓰는 prep 은 건드리지 않는다
    laned(u) { const S = this.S, R = this.d.ready; return R && u.s === R[0] && S.turn <= R[1] ? 'first' : u.prep > 0 ? 'plan' : S.eve && S.eve[u.id] === this.i(u.x, u.y) ? 'night' : ''; },
    // 준비한 공격은 밤사이 낸 길이 있다: 보병은 중대마다 하나, 전차는 다섯 대에 하나. 한쪽에 OBS.most 개까지. 길을 낸 쪽은 그 지뢰밭을 안다
    // 지난 공격 때 낸 길은 다시 쓴다
    // ready: 작전이 시작되기 전부터 준비한 공격으로 보는 [편, 이 턴까지]
    lanes(c) {
      const O = this.works()[c.id]; if (!O) return; const att = 1 - c.s, W = this.d.lane || OBS.LANE;
      for (const k in O) {
        const [a, b] = SIDE[k], A = c.A.filter(u => u.x === c.x + a && u.y === c.y + b && this.laned(u)); if (!A.length) continue;
        const veh = sum(A, u => sum(Object.keys(u.eq).filter(q => EQ[q].v), q => u.eq[q])), t = Math.min(OBS.most, Math.ceil(veh / 5)), f = Math.min(OBS.most - t, sum(A.filter(u => u.type !== 'tank'), u => u.sz === 1 ? 1 : u.sz === 2 ? 3 : 9)), n = t + f;
        for (const e in O[k]) { const o = O[k][e]; if (o.s === att) continue; o.kn = 1; for (let j = 0; j < n; j++) { const car = Math.floor((j + 1) * t / n) > Math.floor(j * t / n); if (e === 'at' && !car) continue; const q = +((j + .3 + .4 * spot(c.id, k, j + 1)) / n).toFixed(3), w = car ? W[1] : W[0]; if (!o.gap.some(g => g.s === att && g.w >= w && Math.abs(g.q - q) < .02)) o.gap.push({ q, w, s: att, kn: 0 }); } o.gap = o.gap.slice(0, 1).concat(o.gap.slice(1).slice(1 - OBS.gaps)); }
      }
    },
    // 편 s 가 칸 i 를 지킬 때 쓰는 진지: { g 등급 0~3, k 막는 쪽 }. 모양은 research/strongpoints.md
    // 2~3등급은 작전 자료(works)에 있던 진지에 들어갔을 때만이다. 새로 온 부대는 0이고, 하루 지키면 1이다. 빼앗은 진지는 하루 동안 1이다가 돌려 고치면 제 등급이 된다(장애물의 주인이 바뀌는 때와 같다)
    post(i, s) {
      const [x, y] = this.xy(i), w = (this.d.works || []).find(w => w[0] === x && w[1] === y), O = this.works()[i] || {}, K = this.S.keep[i], day = K && K[0] === s && K[1] >= 4;
      if (w) { const o = Object.keys(O).length ? Object.values(Object.values(O)[0])[0].s : this.d.line(x, y); return { g: o === s || day ? w[2] : 1, k: Object.keys(SIDE).filter(k => w[3].includes(k) || O[k]) }; }
      return { g: day ? 1 : 0, k: Object.keys(O) };
    },
    // 명령서의 works, round, dig (STRONGPOINTS.md). 막는 쪽이 셋 이상이면 사방 방어다. 앞쪽만인 진지를 다른 쪽에서만 공격하면 참호가 그쪽을 보지 않으므로 1등급으로 친다
    // 몇 주 동안 판 2~3등급 진지에는 맨땅에 있는 부대가 없다(dig 1). 자동 판정의 fort 는 바꾸지 않는다
    posts(c, digs) {
      const P = this.post(c.id, c.s), W = P.g > 1 ? this.d.works.find(w => this.i(w[0], w[1]) === c.id)[3] : '', round = W.length > 2 ? 1 : 0, face = round || c.A.some(u => [...W].some(k => u.x === c.x + SIDE[k][0] && u.y === c.y + SIDE[k][1])), g = P.g > 1 && !face ? 1 : P.g;
      return { dig: g > 1 ? digs.map((v, q) => q === c.s ? 1 : v) : digs, ...(g ? { works: g } : {}), ...(round ? { round } : {}) };
    },
    // 이 전투를 돕는 포병의 이름. 작전 자료(batt)에 사료로 확인한 부대가 있을 때만 준다. g: 이 묶음의 부대가 낀 전투, t: 이 턴부터
    battery(s, k, L) { const b = (this.d.batt || []).find(b => b.s === s && b.k.includes(k) && this.S.turn >= (b.t || 0) && L.some(u => b.g.some(g => u.g.startsWith(g)))); return b ? b.n : ''; },
    // 명령서의 obs: 다투는 칸과, 옆 거점(near)이 선 칸의 것. 전장이 돌아가면 엔진이 재는 q 의 0(서쪽이나 북쪽 끝)이 반대가 될 수 있어 turnQ 로 맞춘다
    obsOut(c, f, T) {
      const L = [], pos = f.at(c.x, c.y), ids = new Set([c.id, ...c.N.filter(u => T.some(q => q.id === u.id && q.groups.length)).map(u => this.i(u.x, u.y))]);
      for (const i of ids) { const O = this.S.obs[i] || {}, [x, y] = this.xy(i), at = i === c.id ? pos : f.at(x, y); for (const k in O) for (const e in O[k]) { const o = O[k][e], front = f.at(x + SIDE[k][0], y + SIDE[k][1]); L.push({ id: `${i}/${k}/${e}`, k: e, s: o.s, pos: at, front, ...(e === 'wire' ? { n: o.n } : { d: o.d }), left: o.left, gap: this.turnQ(o.gap, k, at, front), kn: o.kn }); } }
      return L;
    },
    turnQ(G, k, a, b) { const now = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? b[0] > a[0] : b[1] < a[1], flip = now !== (k === 'n' || k === 'e'); return G.map(g => ({ ...g, q: +(flip ? 1 - g.q : g.q).toFixed(3) })); },
    obsCheck(o, R) { const M = new Set((o.obs || []).map(e => e.id)), one = v => v >= 0 && v <= 1; for (const e of R.obs || []) if (!M.delete(e.id) || !one(e.left) || !Array.isArray(e.gap) || e.gap.some(g => !one(g.q) || !(g.w > 0) || g.s !== 0 && g.s !== 1)) return '방어 시설 ' + e.id; return ''; },
    obsIn(q, R) { const M = new Map((q.obs || []).map(e => [e.id, e])); for (const e of R.obs || []) { const [i, k, t] = e.id.split('/'), o = this.S.obs[i][k][t], w = M.get(e.id); o.left = Math.min(o.left, +e.left.toFixed(2)); o.kn = o.kn || e.kn ? 1 : 0; o.gap = this.turnQ(e.gap, k, w.pos, w.front).sort((a, b) => b.w - a.w).slice(0, OBS.gaps).map(g => ({ q: g.q, w: +g.w.toFixed(1), s: g.s, kn: g.kn ? 1 : 0 })); } }
  });
  // 선분과 다각형을 네모 안으로 자른다
  function cutLine(a, b, lo, hi) { let t0 = 0, t1 = 1; for (const i of [0, 1]) { const d = b[i] - a[i]; if (Math.abs(d) < 1e-9) { if (a[i] < lo || a[i] > hi) return null; continue; } let p = (lo - a[i]) / d, q = (hi - a[i]) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); } if (t0 >= t1) return null; const at = t => t === 0 ? a : t === 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return [at(t0), at(t1)]; }
  function cutPoly(P, i, v, sg) { const out = [], ok = p => (p[i] - v) * sg >= 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length]; if (ok(p)) out.push(p); if (ok(p) !== ok(q)) { const t = (v - p[i]) / (q[i] - p[i]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); return out; }
}
