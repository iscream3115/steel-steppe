'use strict';
// 시험장: 정해진 장면을 바로 열어 되풀이해 보는 곳. 주소에 ?lab 이 있거나 내 컴퓨터의 시험 서버에서만 메뉴에 나온다
// 장면은 작전이 넘기는 것과 같은 전투 명령서(OPERATIONS.md의 order)로 만들고 Sim.fromOrder로 시작한다. 전투의 규칙과 값은 실제 전투 그대로다
// 실제와 다른 것은 하나뿐이다: 시험 포격은 부르는 시간과 시사 없이 바로 떨어지고, 포격 대피의 준비 포격도 일찍 시작한다. 포탄의 위력, 발수, 간격은 ARTY 그대로다
// 저장하지 않는다(cfg.lab 이 있으면 Game.autosave가 아무 일도 하지 않는다). 문구는 한국어만 있다
const Lab = {
  on: (() => { try { return new URLSearchParams(location.search).has('lab') || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname); } catch (e) { return false; } })(),
  DIG: [[2, '참호와 엄폐호'], [1, '2인호만'], [0, '맨땅']], ON: [[1, '켬'], [0, '끔']], MODE: [['rt', '실시간'], ['wego', '1분 턴제']],
  S: { sc: 'shell', side: 0, mode: 'rt', dig: 2, obs: 1, see: 0, pos: 0, shy: 1, seed: 1 }, gun: 'b_122', log: [],

  // ---- 장면. n: 이름, land: 지형의 씨앗(앞이 트인 것으로 골랐다), kn: 장애물의 자리를 알고 시작한다, side: 처음 고르는 진영, see: 볼 것, rv: 적을 모두 보이며 시작한다
  // at: 목표의 자리, cam: 처음 보는 곳, put: 플레이어 전차의 처음 자리, late: 도중에 서쪽에서 오는 독일군 [이름, 온 쪽, 시각(분)], lg: 그 묶음들
  // prep: 준비 포격이 이만큼 뒤에 시작한다(초. 실제로는 122mm가 46초), come: 공격하는 쪽이 모두 이때 동쪽 끝에 나타난다(분)
  SC: [
    { id: 'shell', land: 4150, n: '포격 대피', side: 0, p: '참호와 엄폐호가 있는 독일군 소대에, 적이 보이지 않는 채로 122mm 포격이 떨어집니다. 포격이 멎을 즈음 동쪽에서 소련군 소총소대가 나타나 공격합니다. 시험 포격으로 원하는 곳에 바로 쏠 수 있습니다.', see: '적이 안 보일 때는 엄폐호로 들어가는가. 적이 보이면 나와서, 포격이 떨어져도 참호를 지키며 싸우는가. 50mm 박격포 한두 발에는 들어가지 않는가.', def: 0,
      w: 1152, turns: 10, arty: [[1, 'b_122'], [1, 'b_82'], [1, 'b_120'], [1, 'b_kat']], hill: 1, prep: 3, come: 1.2,
      ge: [['hq', ['g_cohq', 'g_fo']], ['rifle', ['g_hq', 'g_sq41', 'g_sq41', 'g_sq41', 'g_m50']], ['g_mg', ['g_mg']]], su: [['hq', ['s_cohq', 's_fo']], ['rifle', ['s_hq', 's_sq41', 's_sq41', 's_sq41', 's_m50']], ['s_mg', ['s_mg', 's_mg']]] },
    { id: 'breach', land: 4122, n: '장애물 돌파', side: 1, p: '소련군 소총소대에 돌격공병분대, T-34 한 대, 연막을 쏠 수 있는 82mm 박격포 중대가 붙었습니다. 철조망과 대인, 대전차 지뢰밭 뒤를 독일군 분대 둘과 기관총이 지킵니다. 장애물의 자리는 정찰로 알고 있고, 대전차 지뢰밭에는 밤에 낸 전차 길이 하나 있습니다. 대인 지뢰밭은 공병의 폭약 둘로 뚫립니다.', see: '소대와 전차가 진지를 누르는 동안 공병이 길을 낼 수 있는가. 길이 나면 보병과 전차가 그 길로 지나가는가.', def: 0,
      w: 768, h: 448, turns: 15, arty: [[1, 'b_82']], obs: ['wire', 'ap', 'at'], kn: 1,
      ge: [['rifle', ['g_sq41', 'g_sq41']], ['g_mg', ['g_mg']]], su: [['rifle', ['s_hq', 's_sq41', 's_sq41', 's_sq41', 's_m50']], ['t34a', ['t34a']], ['s_sap', ['s_sap']]] },
    { id: 'hold', land: 4121, n: '작은 수비대 방어', side: 0, p: '독일군 중대 124명이 지키는 마을을 소련군 대대 436명이 공격합니다. 편성은 작전 「폴루니노」의 전투와 같습니다.', see: '기관총과 포격이 공격을 철조망 앞에서 묶는가. 수비대가 언제 무너지거나 버티는가.', def: 0,
      w: 1024, turns: 20, stop: .5, arty: [[1, 'b_122'], [1, 'b_76'], [0, 'a_105']], obs: ['wire', 'ap'],
      ge: [['hq', ['g_cohq', 'g_fo']], ...[0, 1, 2].map(i => ['rifle', ['g_hq', 'g_sq41', 'g_sq41', ...(i < 2 ? ['g_sq41'] : []), ...(i ? [] : ['g_m50'])]]), ['g_mg', ['g_mg', 'g_mg']], ['g_m81', ['g_m81']], ['g_pak36', ['g_pak36']]],
      su: [...[0, 1, 2].map(() => ['hq', ['s_cohq', 's_fo']]), ...Array.from({ length: 9 }, () => ['rifle', ['s_hq', 's_sq41', 's_sq41', 's_sq41', 's_m50']]), ...[2, 2, 2, 2, 1].map(n => ['s_mg', Array(n).fill('s_mg')]), ...[2, 2, 2, 2, 1].map(n => ['s_m82', Array(n).fill('s_m82')]), ['s_45', ['s_45', 's_45']]] },
    { id: 'relief', land: 4136, n: '증원', side: 1, rv: 1, p: '소련군 T-34 세 대가 동쪽의 높은 땅에서 들판을 내다봅니다. 그 너머 독일군 진지로 소총소대 둘이 서쪽에서 옵니다. 북쪽 소대에게는 진지 곁까지 돌아가는 숲이 있고, 남쪽 소대 앞은 트인 들판뿐입니다. 어떻게 움직이는지 보이게 적을 모두 보이며 시작합니다.', see: '북쪽 소대는 숲으로 돌아서 오고, 남쪽 소대는 작은 숲에서 기다리는가. 전차를 옮기거나 물리면 길을 다시 찾는가. ‘증원이 전차를 피함’을 끄면 들판을 그대로 건너오는가.', def: 0,
      w: 768, h: 576, turns: 8, arty: [], hill: 1, at: [330, 290], cam: { x: 215, y: 290, pitch: .95, dist: 430 }, put: [[690, 215], [705, 290], [690, 365]],
      wood: [[[-20, 40], [330, 20], [415, 120], [395, 215], [325, 225], [290, 130], [250, 95], [100, 110], [90, 270], [-20, 270]], [[-20, 430], [95, 435], [105, 530], [-20, 540]]],
      ge: [['rifle', ['g_hq', 'g_sq41', 'g_sq41']], ['g_mg', ['g_mg']]], su: [['t34a', ['t34a', 't34a', 't34a']]],
      late: [['북', [-330, 230], .1], ['남', [-330, 480], .1]], lg: [['rifle', ['g_hq', 'g_sq41', 'g_sq41', 'g_sq41']]] },
  ],
  get sc() { return this.SC.find(q => q.id === this.S.sc); },
  // 부대 하나의 명단: 정원을 다 채우고 탄약은 기준량이다
  unit(id, s, L, pos) {
    const no = {}; let n = 0; return { id, n: s ? '시험 소련군' : '시험 독일군', s, type: 'inf', org: 90, pos, groups: L.map(([k, U]) => ({ k, no: no[k] = (no[k] || 0) + 1, w: 0, u: U.map(q => { const d = UNITS[q]; return { id: id + '.' + ++n, k: q, xp: 2, ammo: 1, ...(d.men ? { men: d.men.map((m, i) => [i, m]) } : { crew: d.crew }) }; }) })) };
  },
  order() {
    const o = this.S, c = this.sc, W = c.w, H = c.h || W, m = W / 2, k = H / 2, n = 17, z = [], at = c.at || [m, k];
    // 완만한 땅. hill: 관측반이 목표를 내려다보게 동쪽을 조금 높인다
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / (n - 1), y = j / (n - 1); z.push(+(200 + 1.6 * Math.sin(x * 5 + 1) + 1.4 * Math.cos(y * 6) + (c.hill ? 9 * Math.min(1, Math.max(0, (x - .62) / .28)) : 0)).toFixed(1)); }
    return {
      v: 1, op: 'lab', no: c.id, me: o.side, att: 1 - c.def, turns: c.turns, cap: 100, ...(c.stop ? { stop: c.stop } : {}), date: { y: 1942, m: 7, d: 30, p: 1 }, weather: 'overcast', season: 'summer', mud: 0,
      field: { w: W, h: H, theme: 'steppe', seed: c.land, z: { n, m: z }, road: [{ k: 'dirt', p: [[-20, k + 60], [m, k + 20], [W + 20, k - 40]] }], rail: [], water: [], wood: c.wood || [[[W * .86, H * .1], [W * .98, H * .12], [W * .97, H * .3], [W * .88, H * .28]], [[W * .87, H * .72], [W * .98, H * .7], [W * .98, H * .9], [W * .89, H * .88]]], vil: c.id === 'hold' ? [{ n: '시험 마을', pos: [m, k], r: 90, kind: 'wood' }] : [] },
      goal: { n: c.id === 'hold' ? '시험 마을' : '시험 진지', pos: at, r: c.id === 'hold' ? 120 : 70 }, back: [[-m, k]], dig: [0, 1].map(s => s === c.def && o.dig ? 1 : 0), ...(o.dig ? { works: o.dig } : {}),
      units: [this.unit('ge', 0, c.ge, c.def === 0 ? [m, k] : [0, k]), this.unit('su', 1, c.su, c.def === 1 ? [m, k] : [W, k])].map(u => c.come && u.s !== c.def ? { ...u, late: c.come } : u).concat((c.late || []).map(([n, pos, late], i) => ({ ...this.unit('gl' + i, 0, c.lg, pos), n: n + '쪽 증원', late }))),
      // 작전의 2등급 진지와 같은 철조망 2줄, 지뢰 1m에 0.5개. 옆으로 돌아가지 못하게 북쪽과 남쪽에도 있다. 돌파 장면(kn)은 5분 안에 볼 수 있게 대인 지뢰밭의 깊이가 20m가 아니라 10m이고, 작전의 '밤에 낸 길'처럼 전차 길이 있다
      ...(c.obs && o.obs ? { obs: c.obs.flatMap(b => [[W, k], [m, 0], [m, H]].map((front, i) => ({ id: 'lab/' + 'ens'[i] + '/' + b, k: b, s: c.def, front, kn: c.kn ? 1 : 0, ...(b === 'wire' ? { n: 2 } : { d: .5 }), ...(c.kn && b === 'ap' ? { w: 10 } : {}), ...(c.kn && b === 'at' && !i ? { gap: [{ q: .42, w: 4, s: 1 - c.def, kn: 0 }] } : {}) }))) } : {}),
      arty: c.arty.map(([s, k]) => ({ s, k })), seen: [],
    };
  },

  // ---- 시작과 다시 시작
  // fresh: 새 씨앗. at: 기록에서 읽은 카메라와 고른 부대
  run(fresh, at) {
    const o = this.S, G = Game, c = G.cam, same = this.cur === o.sc + o.side && G.sim && G.sim.cfg.lab, keep = same && { x: c.x, y: c.y, yaw: c.yaw, pitch: c.pitch, dist: c.dist, zm: c.zm, zt: c.zt };
    if (fresh) o.seed = 1 + (Math.random() * 99998 | 0); this.log = []; this.cur = o.sc + o.side; this.open = 0;
    const cfg = Object.assign(Sim.fromOrder(this.order()), { id: 'lab', lab: 1, mg: 2 /* 예전 땅. 작은 수비대를 직접 보고 정할 때까지 조건을 바꾸지 않는다 */, name: '시험장: ' + this.sc.n, rs: o.seed }); G.begin(cfg, o.side, o.mode);
    if (!keep && !at) Object.assign(c, { x: G.sim.objs[0].x + (o.side ? 60 : 0), dist: 230, ...this.sc.cam }); if (keep) Object.assign(c, keep);
    this.prep(G.C); if (!o.pos) { G.C[o.side].setup(); this.put(G.sim); G.go(); } // 공격하는 쪽의 준비 포격도 실제와 같이 쏜다
    this.brave(G.C); G.reveal = o.see; $('#toasts').innerHTML = ''; if (at) this.back(at); G.zoomUI(); G.toast(`${this.sc.n} · 씨앗 ${o.seed}` + (at ? '. 명령은 되살리지 않았습니다' : ''), 4); this.bar();
  },
  // 정한 자리에 세운다. 배치 단계에서 옮기는 것과 같다
  put(s) { const c = this.sc, o = s.objs[0]; if (c.put) s.units.filter(u => u.s === 1 - c.def && u.cls === 'veh').forEach((u, i) => { const p = c.put[i]; if (p) s.place(u, p[0], p[1], Math.atan2(o.y - p[1], o.x - p[0])); }); },
  // 준비 포격은 공격하는 쪽의 지휘관이 setup에서 부른다. 부른 뒤에 시각만 당긴다(배치부터 할 때도 같다)
  prep(C) { const p = this.sc.prep; if (p) for (const c of C) { const f = c.setup; c.setup = function () { f.call(this); for (const m of this.sim.missions) if (m.s === this.s) m.tn = p; }; } },
  // '증원이 전차를 피함'을 끈다: 이 전투의 지휘관만 전차가 내다보는 땅을 재지 않는다. 그러면 뒤 물결이 다른 수비대와 같이 움직인다(js/defend.js의 comeUp)
  brave(C) { if (this.sc.late && !this.S.shy) for (const c of C) if (c) c.peril = function* () { this.pk = null; }; },
  // 설정 하나를 바꾼다. 싸우는 중이면 같은 씨앗으로 다시 시작한다. 보이기는 그대로 이어진다
  set(k, v) {
    const o = this.S; if (k !== 'see' && k !== 'mode' && k !== 'sc' && k !== 'side' && typeof o[k] === 'number') v = +v; if (k === 'side' || k === 'see') v = +v; o[k] = v; if (k === 'sc') { o.side = this.sc.side; o.see = this.sc.rv || 0; }
    if (Menu.tab === 'lab' && !$('#menu').hidden) return this.page(); if (k === 'see') { Game.reveal = v; return this.bar(); } this.run(); this.open = 1; this.bar();
  },

  // ---- 시험 포격: 고른 포가 부르는 시간과 시사 없이 바로 쏜다. s를 2로 두어 어느 편의 AI도 이 포를 제 것으로 세지 않는다
  aim() { const G = Game; if (!G.canOrder()) return G.toast('턴 재생이 끝난 뒤 쏠 수 있습니다'); G.mode = G.mode === 'lab' ? null : 'lab'; UI.hint(); this.bar(); },
  fire(g) {
    const G = Game, s = G.sim, k = this.gun, A = ARTY[k]; let i = s.batt.findIndex(b => b.s === 2 && b.k === k && !b.busy); if (i < 0) i = s.batt.push({ s: 2, k, left: 0, busy: 0 }) - 1; s.batt[i].left = A.n_;
    const n = Math.max(3, Math.ceil(A.n_ * G.art.n)), r = G.art.r, t = s.started; s.started = false; s.callArty(i, -1, g[0], g[1], r, n, 0); s.started = t; const m = s.missions[s.missions.length - 1]; m.tn = s.t; m.ex = m.ey = 0;
    this.log.push(`${Math.round(s.t)}초 ${A.n} ${n}발 (${Math.round(g[0])}, ${Math.round(g[1])}) 반지름 ${r}m`); G.toast(`${A.n} ${n}발: ${G.phase === 'rt' && !G.paused ? '3초 뒤 떨어집니다' : '시간이 흐르기 시작하면 떨어집니다'}`, 3);
    G.mode = null; UI.hint(); this.bar();
  },
  field(G, c, T) { if (G.mode !== 'lab') return; const g = G.R.pick(G.mouse[0], G.mouse[1]); if (g) { T.ring(g[0], g[1], G.art.r * (ARTY[this.gun].wide || 1)); Overlay.ink(c, RED, 2.2, [6, 5]); } },

  // ---- 기록: 사람이 읽는 글과, 붙여 넣으면 같은 장면이 열리는 한 줄
  text() {
    const G = Game, s = G.sim, o = this.S, c = G.cam, f = v => +v.toFixed(2), nm = (L, v) => L.find(q => q[0] === v)[1], t = G.phase === 'play' ? G.ft : s.t, U = G.sel.map(i => s.units[i]).filter(Boolean);
    const line = u => { const v = G.v[u.id], own = u.s === G.side || G.reveal; return `- ${UNITS[own ? u.k : G.as(u)].n} #${u.id} (${SIDE[u.s].name}): ` + (own ? `${ST_N[v.st]}, ` + (u.men.length ? `병력 ${v.n}/${u.men.length}` : `승무원 ${v.n}`) + `, 제압 ${Math.round(v.supp)}%, 사기 ${Math.round(u.mor)}%, 명령 ${u.orders.map(q => MOVE[q.k] ? MOVE[q.k].n : q.k).join(' → ') || '없음'}, 자리 ${Math.round(v.x)},${Math.round(v.y)}` : '적 부대'); };
    return [`[시험장 기록] ${this.sc.n} · ${SIDE[o.side].name} · ${nm(this.MODE, o.mode)} · ${Math.floor(t / 60)}분 ${Math.floor(t % 60)}초`, `진지 ${nm(this.DIG, o.dig)}, 장애물 ${this.sc.obs ? nm(this.ON, o.obs) : '없는 장면'}, 적 모두 보이기 ${nm(this.ON, o.see)}${this.sc.late ? `, 증원이 전차를 피함 ${nm(this.ON, o.shy)}` : ''}, 씨앗 ${o.seed}`,
      U.length ? '고른 부대' : '고른 부대 없음', ...U.slice(0, 12).map(line), ...(U.length > 12 ? [`- 그 밖에 ${U.length - 12}개`] : []), ...(this.log.length ? ['시험 포격', ...this.log.slice(-8).map(q => '- ' + q)] : []), ...(s.over ? ['끝난 까닭: ' + Flow.why(s)] : []),
      '플레이어의 명령과 시험 포격은 되살리지 못합니다. 아래 줄을 시험장에 붙여 넣으면 같은 장면이 처음부터 열립니다.', `LAB1;sc=${o.sc};side=${o.side};mode=${o.mode};dig=${o.dig};obs=${o.obs};see=${o.see};shy=${o.shy};seed=${o.seed};t=${f(t)};cam=${[c.x, c.y, c.yaw, c.pitch, c.dist, c.zt || 1].map(f)};sel=${G.sel}`].join('\n');
  },
  async copy() {
    const s = this.text(); let ok = 0; try { await navigator.clipboard.writeText(s); ok = 1; } catch (e) { /* 파일로 연 화면이나 권한이 없을 때 */ }
    if (!ok) { const e = document.createElement('textarea'); e.value = s; e.style.cssText = 'position:fixed;opacity:0'; document.body.append(e); e.select(); try { ok = document.execCommand('copy'); } catch (q) { /* 아래에서 글을 보여 준다 */ } e.remove(); }
    if (ok) Game.toast('기록을 복사했습니다', 3); else UI.modal(`<section class="p dlg" role="dialog"><h2>기록</h2><p>복사하지 못했습니다. 아래 글을 직접 복사하세요.</p><textarea class="labt" readonly>${esc(s)}</textarea><div class="go"><button class="slipb" data-x>닫기</button></div></section>`);
  },
  // 붙여 넣은 글에서 설정을 읽는다. 모르는 값이 있으면 아무것도 바꾸지 않는다
  read(s) {
    const m = /LAB1;([^\s]+)/.exec(s); if (!m) return null; const q = Object.fromEntries(m[1].split(';').map(v => v.split('='))), has = (L, v) => L.some(e => String(e[0]) === v), num = L => (L || '').split(',').filter(Boolean).map(Number), cam = num(q.cam), sel = num(q.sel);
    if (!this.SC.some(c => c.id === q.sc) || !['0', '1'].includes(q.side) || !has(this.MODE, q.mode) || !has(this.DIG, q.dig) || !has(this.ON, q.obs) || !has(this.ON, q.see) || !has(this.ON, q.shy = q.shy || '1') || !/^\d{1,6}$/.test(q.seed) || cam.length !== 6 || ![...cam, ...sel].every(Number.isFinite)) return null;
    return { S: { sc: q.sc, side: +q.side, mode: q.mode, dig: +q.dig, obs: +q.obs, see: +q.see, shy: +q.shy, seed: +q.seed, pos: 0 }, cam, sel, t: +q.t || 0 };
  },
  paste(s) { const r = this.read(s); if (!r) return false; Object.assign(this.S, r.S); this.run(0, r); return true; },
  back(r) { const G = Game, c = G.cam, m = G.sim.map, [x, y, yaw, pitch, dist, z] = r.cam; Object.assign(c, { x: clamp(x, -40, m.W + 40), y: clamp(y, -40, m.H + 40), yaw, pitch: clamp(pitch, .03, 1.5), dist: clamp(dist, 7, 1700), zt: ZOOM.includes(z) ? z : 1, zm: ZOOM.includes(z) ? z : 1, go: null }); if (G.phase === 'rt') G.paused = true; G.select(r.sel.filter(i => G.sim.units[i] && G.sim.alive(G.sim.units[i])), 1); UI.turn(); },
  // 붙여 넣는 칸
  box: () => `<textarea class="labt" placeholder="기록을 여기에 붙여 넣으면 그 장면이 열립니다" aria-label="기록 붙여 넣기"></textarea>`,
  boxOn(e) { const t = e.querySelector('.labt'); t.onkeydown = q => q.stopPropagation(); t.oninput = () => { if (!t.value.trim() || this.paste(t.value)) return; t.value = ''; t.placeholder = '시험장의 기록이 아닙니다. LAB1로 시작하는 줄까지 붙여 넣으세요'; }; },
  opts(all) { const o = this.S, b = (k, n, L, off) => `<b>${n}</b>` + (off ? '<span>이 장면에는 없음</span>' : `<span class="pick">${L.map(q => `<button data-lk="${k}" data-lv="${q[0]}" class="${q[0] === o[k] ? 'on' : ''}" aria-pressed="${q[0] === o[k]}">${q[1]}</button>`).join('')}</span>`); return `<div class="num">${all ? b('sc', '장면', this.SC.map(q => [q.id, q.n])) : ''}${b('side', '진영', Menu.SD)}${b('mode', '진행 방식', this.MODE)}${b('dig', '진지', this.DIG)}${b('obs', '장애물', this.ON, !this.sc.obs)}${b('see', '적 모두 보이기', this.ON)}${this.sc.late ? b('shy', '증원이 전차를 피함', this.ON) : ''}${b('pos', '배치부터 하기', this.ON)}</div>`; },
  optsOn(e) { e.querySelectorAll('[data-lk]').forEach(b => b.onclick = () => this.set(b.dataset.lk, b.dataset.lv)); },

  // ---- 메뉴의 화면
  page() {
    const c = this.sc, o = this.S; UI.skin(o.side); Menu.wall(SCENARIOS.find(q => q.id === 's43z') || SCENARIOS[0], 0, 0);
    Menu.put('', `<h3>시험 장면</h3><ul data-k="lab">${this.SC.map((q, i) => `<li><button data-ls="${q.id}" class="${q === c ? 'on' : ''}"><i>${i + 1}</i>${q.n}</button></li>`).join('')}</ul>`,
      `<section class="p order"><div class="hd"><span>시험장</span><span class="ty">씨앗 ${o.seed}</span></div><h2>${c.n}</h2><div class="labp" data-k="labp"><p>${c.p}</p><h3>볼 것</h3><p>${c.see}</p>${this.opts()}<h3>기록 열기</h3>${this.box()}<p>전투 규칙은 실제 전투와 같고, 저장하지 않습니다. 시험 포격만 부르는 시간 없이 떨어집니다.</p></div><div class="go"><button class="slipb" id="l-same">같은 씨앗으로</button><button class="stamp" id="l-go">시작</button></div></section>`);
    document.querySelectorAll('[data-ls]').forEach(b => { b.onclick = () => this.set('sc', b.dataset.ls); b.ondblclick = () => this.run(1); }); const m = $('#mp'); this.optsOn(m); this.boxOn(m); $('#l-go').onclick = () => this.run(1); $('#l-same').onclick = () => this.run();
  },
  // ---- 전투 화면의 띠와 설정 판
  bar() {
    let e = $('#lab'); const G = Game, on = this.on && G.sim && G.sim.cfg.lab; $('#b-save').hidden = !!on; if (!e) { if (!on) return; e = document.createElement('div'); e.id = 'lab'; e.className = 'labs'; $('#hud .tools').before(e); } e.hidden = !on; if (!on) return;
    const sl = (id, L, v, n) => `<select id="${id}" aria-label="${n}">${L.map(q => `<option value="${q[0]}" ${q[0] == v ? 'selected' : ''}>${q[1]}</option>`).join('')}</select>`;
    e.innerHTML = `<div class="p row"><button id="l-re" title="같은 씨앗으로 다시 시작">다시 시작<kbd>F4</kbd></button><button id="l-new" title="새 씨앗으로 다시 시작 (Shift+F4)">새 씨앗</button><button id="l-set" class="${this.open ? 'on' : ''}" aria-expanded="${!!this.open}">설정</button><button id="l-arty" class="${G.mode === 'lab' ? 'on' : ''}" title="고른 포로 바로 쏜다">시험 포격</button><button id="l-copy" title="기록 복사 (F8)">기록 복사<kbd>F8</kbd></button></div>`
      + (this.open ? `<div class="p pan">${this.opts(1)}<div class="num"><b>시험 포격</b><span>${sl('l-gun', Object.keys(ARTY).filter(k => ARTY[k].y[0] <= 42.6 && ARTY[k].y[1] >= 42.6).map(k => [k, ARTY[k].n]), this.gun, '포')}${sl('l-r', [[25, '좁게 25m'], [40, '보통 40m'], [75, '넓게 75m']], G.art.r, '넓이')}${sl('l-n', [[.15, '짧게'], [.34, '보통'], [1, '전량']], G.art.n, '발수')}</span></div>${this.box()}<p>적 모두 보이기 말고는 바꾸면 같은 씨앗(${this.S.seed})으로 다시 시작합니다.</p></div>` : '');
    const f = (i, g) => { $(i).onclick = q => { q.currentTarget.blur(); g(); }; }; f('#l-re', () => this.run()); f('#l-new', () => this.run(1)); f('#l-set', () => { this.open = !this.open; this.bar(); }); f('#l-arty', () => this.aim()); f('#l-copy', () => this.copy());
    if (this.open) { this.optsOn(e); this.boxOn(e); $('#l-gun').onchange = q => { this.gun = q.target.value; }; $('#l-r').onchange = q => { G.art.r = +q.target.value; }; $('#l-n').onchange = q => { G.art.n = +q.target.value; }; }
  },
  // 보고서: 작전으로 돌아가는 대신 다시 시작한다
  rep(m) { const b = m.querySelector('#q1'), a = document.createElement('button'); b.textContent = '다시 시작 (F4)'; b.onclick = () => this.run(); a.className = 'slipb'; a.textContent = '장면 고르기'; a.onclick = () => { Game.reveal = 0; Game.quit(); }; b.before(a); },
  init() {
    if (!this.on) return; HINT.lab = '포탄이 떨어질 곳을 클릭'; Menu.TABS.push(['lab', '시험장']);
    addEventListener('keydown', e => { if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || $('#hud').hidden || !Game.sim.cfg.lab) return; if (e.key === 'F4') { e.preventDefault(); this.run(e.shiftKey); } else if (e.key === 'F8') { e.preventDefault(); this.copy(); } });
  },
};
