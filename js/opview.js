'use strict';
// 작전 모드의 화면 (시제품). 규칙은 js/op.js 에 있고 여기서는 보여 주고 명령만 받는다. 겉모습은 나중에 UI 팀의 디자인으로 바꾼다.
const OpView = (() => {
  const $ = id => document.getElementById(id), KEY = 'steppe.op', COL = ['#8fa6b8', '#c96a54'], D = OPS.polunino, esc = s => String(s).replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;');
  const KIND = { inf: '보병', mot: '차량화보병', eng: '공병', rec: '정찰', tank: '전차', at: '대전차포' }, SIZE = { 1: '중대', 2: '대대', 5: '연대' }, RES = { rout: '적이 무너져 흩어졌다', win: '적을 밀어냈다', draw: '결판이 나지 않았다', fail: '공격이 막혔다' };
  let op, sel = new Set(), cell = null, hover = null, gun = false, sup = null, note = '', aim = 0, c = 44, bg = null, anim = null, last = null, dpr = 1;
  const cv = $('map'), g = cv.getContext('2d'), store = { get() { try { const v = localStorage.getItem(KEY); return v && JSON.parse(v).v === 2 ? v : null; } catch (e) { return null; } }, set(v) { try { v === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, v); } catch (e) { /* 저장 불가 환경 */ } } };

  // ---- 바탕: 고도의 음영, 숲, 물길, 길 ----
  function ground() {
    const m = op.m, W = m.ew, H = m.eh, raw = atob(m.e), E = (x, y) => raw.charCodeAt(Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))), t = document.createElement('canvas'); t.width = W; t.height = H;
    const q = t.getContext('2d'), im = q.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (E(x + 1, y) - E(x - 1, y) + E(x, y + 1) - E(x, y - 1)) * 1.1, h = E(x, y) / 255, i = (y * W + x) * 4; im.data[i] = 118 + h * 62 + s; im.data[i + 1] = 122 + h * 42 + s; im.data[i + 2] = 82 + h * 30 + s; im.data[i + 3] = 255; }
    q.putImageData(im, 0, 0);
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const b = bg.getContext('2d'), k = c * dpr / .512; b.imageSmoothingQuality = 'high'; b.drawImage(t, 0, 0, bg.width, bg.height);
    const path = p => { b.beginPath(); for (let i = 0; i < p.length; i += 2) b[i ? 'lineTo' : 'moveTo'](p[i] * k, p[i + 1] * k); };
    b.fillStyle = 'rgba(38,62,30,.62)'; for (const p of m.lines.wood) { path(p); b.fill(); }
    b.lineJoin = 'round'; b.strokeStyle = '#4d7390'; b.lineWidth = 2.2 * dpr; for (const p of m.lines.water) { path(p); b.stroke(); }
    b.strokeStyle = '#6e5334'; b.lineWidth = 1.8 * dpr; for (const p of m.lines.road) { path(p); b.stroke(); }
    for (const p of m.lines.rail) { path(p); b.strokeStyle = '#22221c'; b.lineWidth = 4 * dpr; b.stroke(); b.setLineDash([6 * dpr, 6 * dpr]); b.strokeStyle = '#cfc9b4'; b.lineWidth = 2 * dpr; b.stroke(); b.setLineDash([]); }
  }
  function size() { dpr = window.devicePixelRatio || 1; const f = $('field'); c = Math.max(40, Math.min(58, Math.floor((f.offsetWidth - 18) / D.w))); cv.width = D.w * c * dpr; cv.height = D.h * c * dpr; cv.style.width = D.w * c + 'px'; cv.style.height = D.h * c + 'px'; ground(); draw(); }

  // ---- 말 ----
  function sign(x, y, w, h, type) { // 병과 기호
    g.strokeRect(x, y, w, h); g.beginPath(); if (type === 'tank') g.ellipse(x + w / 2, y + h / 2, w * .34, h * .28, 0, 0, 7);
    else if (type === 'rec') { g.moveTo(x, y + h); g.lineTo(x + w, y); } else if (type === 'eng') { g.moveTo(x + w * .22, y + h * .75); g.lineTo(x + w * .22, y + h * .3); g.lineTo(x + w * .78, y + h * .3); g.lineTo(x + w * .78, y + h * .75); g.moveTo(x + w / 2, y + h * .3); g.lineTo(x + w / 2, y + h * .75); }
    else { g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); if (type === 'mot') { g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); } } g.stroke();
  }
  function counter(px, py, o) {
    const w = c * .8, h = c * .66, x = px - w / 2, y = py - h / 2; g.globalAlpha = o.dim ? .62 : 1;
    if (o.n > 1) { g.fillStyle = '#1a1b16'; g.fillRect(x + 3, y + 3, w, h); g.fillStyle = COL[o.s]; g.fillRect(x + 2, y + 2, w, h); }
    g.fillStyle = COL[o.s]; g.fillRect(x, y, w, h); g.lineWidth = o.on ? 3 : 1; g.strokeStyle = o.on ? '#ffd36b' : '#14150f'; g.strokeRect(x, y, w, h);
    g.strokeStyle = g.fillStyle = '#14150f'; g.lineWidth = 1.3; g.textBaseline = 'middle'; g.textAlign = 'center';
    if (o.lv === 1) { g.font = `700 ${c * .4}px sans-serif`; g.fillText('?', px, py + 1); } else {
      sign(x + w * .08, y + h * .12, w * .42, h * .42, o.type); g.font = `700 ${c * .22}px sans-serif`; g.fillText(o.n > 1 ? '×' + o.n : SIZE[o.sz][0] === '연' ? 'Ⅲ' : o.sz > 1 ? 'Ⅱ' : 'Ⅰ', x + w * .76, y + h * .34);
      g.font = `600 ${c * .22}px sans-serif`; g.fillText(o.men, px, y + h * .74);
      if (o.org !== undefined) { g.fillStyle = '#14150f'; g.fillRect(x, y + h - 4, w, 4); g.fillStyle = o.org > 55 ? '#b9d98f' : o.org > 25 ? '#e8b84c' : '#e8674c'; g.fillRect(x, y + h - 4, w * o.org / 100, 4); }
    }
    if (o.res) { g.fillStyle = '#f1ecda'; g.font = `700 ${c * .2}px sans-serif`; g.fillText('예비', x + w / 2, y - c * .06); }
    if (o.mine && !o.go) { g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(x + w - 3, y + 3, 2.6, 0, 7); g.fill(); } g.globalAlpha = 1;
  }
  const mid = (x, y) => [(x + .5) * c, (y + .5) * c];
  function reachThis(u) { let a = OP.TYPE[u.type].mp * (.6 + .4 * u.org / 100), x = u.x, y = u.y, n = 0; for (const [X, Y] of u.path) { a -= op.cost(u, x, y, X, Y); if (a < 0) break; n++; x = X; y = Y; if (op.known(u.s).some(e => e.lv > 1 && Math.abs(e.x - x) + Math.abs(e.y - y) === 1)) break; } return n; }
  function arrow(u, on) { const n = reachThis(u); let [x, y] = mid(u.x, u.y); g.lineWidth = on ? 3.5 : 2; u.path.forEach(([X, Y], i) => { const [a, b] = mid(X, Y); g.strokeStyle = u.atk && i === u.path.length - 1 ? '#ff5b3d' : i < n ? '#ffe08a' : 'rgba(255,224,138,.45)'; g.setLineDash(i < n ? [] : [4, 5]); g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke(); x = a; y = b; }); g.setLineDash([]); g.fillStyle = u.atk ? '#ff5b3d' : '#ffe08a'; g.beginPath(); g.arc(x, y, on ? 5 : 3.5, 0, 7); g.fill(); }
  function draw() {
    if (!op || !bg) return; const S = op.S, me = S.me; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) { const o = S.own[op.i(x, y)]; g.fillStyle = o ? 'rgba(200,80,55,.17)' : 'rgba(90,130,170,.2)'; g.fillRect(x * c, y * c, c, c); if (sup) { const d = sup[op.i(x, y)]; if (d < 1e8) { g.fillStyle = `rgba(255,214,90,${Math.max(.08, .55 - d / 90)})`; g.fillRect(x * c, y * c, c, c); } } }
    g.strokeStyle = 'rgba(15,16,10,.22)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= D.w; x++) { g.moveTo(x * c, 0); g.lineTo(x * c, D.h * c); } for (let y = 0; y <= D.h; y++) { g.moveTo(0, y * c); g.lineTo(D.w * c, y * c); } g.stroke();
    // 전선
    g.strokeStyle = '#f4ead0'; g.lineWidth = 2.5; g.beginPath(); for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) { const o = S.own[op.i(x, y)]; if (x + 1 < D.w && S.own[op.i(x + 1, y)] !== o) { g.moveTo((x + 1) * c, y * c); g.lineTo((x + 1) * c, (y + 1) * c); } if (y + 1 < D.h && S.own[op.i(x, y + 1)] !== o) { g.moveTo(x * c, (y + 1) * c); g.lineTo((x + 1) * c, (y + 1) * c); } } g.stroke();
    for (const s of D.sites) { const [x, y] = mid(s.x, s.y); g.fillStyle = s.key ? '#ffd36b' : '#e9e4d3'; g.fillRect(x - c * .3, y - c * .3, c * .6, c * .6); g.fillStyle = '#4b3a28'; for (const [a, b] of [[-.2, -.18], [.05, -.22], [-.08, .06], [.12, .08]]) g.fillRect(x + a * c, y + b * c, c * .13, c * .11); }
    if (anim) { const t = Math.min(1, (performance.now() - anim.t0) / 900); const seen = {}; for (const id in anim.m) { const p = anim.m[id], u = anim.u[id], q = Math.min(p.length - 1.0001, t * (p.length - 1)), i = Math.max(0, Math.floor(q)), a = p[i], b = p[i + 1] || a, f = Math.max(0, q - i), [x, y] = mid(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); const k = Math.round(x) + ',' + Math.round(y); if (seen[k]) continue; seen[k] = 1; counter(x, y, { s: u.s, type: u.type, sz: u.sz, n: 1, men: u.men }); } names(); if (t < 1) { requestAnimationFrame(draw); return; } anim = null; draw(); return; }
    const own = S.units.filter(u => u.s === me), foe = op.known(me), P = new Map(); for (const u of own) { const k = op.i(u.x, u.y); (P.get(k) || P.set(k, []).get(k)).push(u); }
    for (const L of P.values()) { const u = L.slice().sort((a, b) => b.sz - a.sz)[0], m = L.filter(q => op.mine(q)), [x, y] = mid(u.x, u.y); counter(x, y, { s: me, type: u.type, sz: u.sz, n: L.length, men: L.reduce((a, q) => a + q.men, 0), org: L.reduce((a, q) => a + q.org, 0) / L.length, on: L.some(q => sel.has(q.id)), dim: !m.length, mine: m.length, go: !m.length || m.every(q => q.path.length || q.res || op.planOf(q)), res: L.some(q => q.res) }); }
    const F = new Map(); for (const e of foe) { const k = op.i(e.x, e.y); (F.get(k) || F.set(k, []).get(k)).push(e); }
    for (const L of F.values()) { const e = L.slice().sort((a, b) => b.lv - a.lv || b.sz - a.sz)[0], [x, y] = mid(e.x, e.y), all = L.every(q => q.lv > 2); counter(x, y, { s: 1 - me, lv: e.lv, type: e.type, sz: e.sz, n: L.length, men: all ? L.reduce((a, q) => a + op.unit(q.id).men, 0) : '약 ' + Math.max(1, Math.round(L.reduce((a, q) => a + ({ 1: 140, 2: 550, 5: 1800 })[q.sz], 0) / 100)) * 100, dim: e.t < S.turn }); }
    for (const u of own) if (u.path.length && op.mine(u)) arrow(u, sel.has(u.id));
    // 공격 계획: 제1제대는 실선, 제2제대는 점선
    if (me === 1) for (const p of S.plans) {
      const T = p.to.map(([x, y]) => mid(x, y)), hot = p.id === aim || [...p.u1, ...p.u2].some(i => sel.has(i)); g.lineWidth = hot ? 3.5 : 2; g.strokeStyle = '#ff5b3d';
      for (const id of [...p.u1, ...p.u2]) { const u = op.unit(id); if (!u) continue; g.setLineDash(p.u2.includes(id) ? [4, 6] : []); g.beginPath(); g.moveTo(...mid(u.x, u.y)); g.lineTo(...T[0]); g.stroke(); }
      g.setLineDash([10, 5]); g.beginPath(); T.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.stroke(); g.setLineDash([]);
      T.forEach(([x, y], i) => { g.beginPath(); g.arc(x + c * .34, y + c * .32, c * .17, 0, 7); g.fillStyle = '#7a1f10'; g.fill(); g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${c * .22}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x + c * .34, y + c * .33); });
    }
    for (const id of S.art[me].fire || []) { const [x, y] = mid(id % D.w, Math.floor(id / D.w)); g.strokeStyle = '#ff5b3d'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, c * .44, 0, 7); g.moveTo(x - c * .5, y); g.lineTo(x + c * .5, y); g.moveTo(x, y - c * .5); g.lineTo(x, y + c * .5); g.stroke(); }
    if (last) for (const f of last.fights) { const x = (f.x + .84) * c, y = (f.y + .16) * c; g.fillStyle = '#ffcf4a'; g.strokeStyle = '#7a1f10'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 12; i++) { const r = i % 2 ? c * .08 : c * .17, a = i * Math.PI / 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }
    // 상급이 요구한 곳
    for (const a of op.openAsks()) for (const [X, Y] of op.askDef(a).to) { const x = X * c, y = Y * c; g.fillStyle = '#ffd36b'; g.strokeStyle = '#14150f'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + c * .1, y + c * .98); g.lineTo(x + c * .1, y + c * .62); g.lineTo(x + c * .36, y + c * .71); g.lineTo(x + c * .13, y + c * .82); g.lineTo(x + c * .13, y + c * .98); g.closePath(); g.fill(); g.stroke(); }
    names(); if (hover) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(hover[0] * c + 1, hover[1] * c + 1, c - 2, c - 2); }
  }
  function names() { g.font = `700 ${Math.max(12, c * .26)}px "Malgun Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; for (const s of D.sites) { const [x, y] = mid(s.x, s.y); g.strokeStyle = 'rgba(20,21,15,.85)'; g.lineWidth = 3.5; const t = s.n + (s.est ? '?' : ''); g.strokeText(t, x, y - c * .38); g.fillStyle = s.key ? '#ffd36b' : '#f1ecda'; g.fillText(t, x, y - c * .38); } }

  // ---- 옆 판 ----
  const when = t => { const d = op.date(t); return `${d.m}/${d.d} ${d.p}`; }, place = (x, y) => { const s = op.site(x, y); return s ? s.n : `${x + 1}열 ${y + 1}행`; };
  const planned = () => op.S.me === 1 ? op.S.plans.reduce((a, p) => a + (op.S.turn >= p.h ? p.art : 0), 0) : 0;
  // 독일군: 고른 부대 하나를 떼고 붙인다
  function groupUI() {
    if (op.cmd(op.S.me) !== 'kg' || !sel.size) return ''; if (sel.size > 1) return '<h2>전투단 편성</h2><p class="dim">떼고 붙이려면 위에서 부대를 하나만 켜 두세요.</p>'; const u = op.unit([...sel][0]); if (!u) return '';
    const P = op.pieces(u), T = op.takers(u), M = op.at(u.x, u.y, u.s).filter(v => op.canMerge(u, v)); let h = `<h2>전투단 편성</h2><div class="acts"><button data-act="res" aria-pressed="${!!u.res}">예비로 두기</button><button data-act="split" ${op.canSplit(u) ? '' : 'disabled'}>중대 떼어 내기</button></div>`;
    if (P.length && T.length) h += `<div class="give"><select id="g-what" aria-label="넘길 것">${P.map(k => `<option value="${k}">${OP.PIECE[k][0]}</option>`).join('')}</select><select id="g-to" aria-label="받을 부대">${T.map(v => `<option value="${v.id}">${esc(v.n)}</option>`).join('')}</select><button data-act="give">넘기기</button></div>`;
    else h += '<p class="dim">넘기려면 같은 칸이나 옆 칸에 아군이 있어야 합니다.</p>';
    for (const v of M) h += `<button class="u" data-join="${v.id}">${esc(v.n)} 합치기 <small>(${v.men}명)</small></button>`; return h;
  }
  // 소련군: 공격 계획
  function planUI() {
    if (op.cmd(op.S.me) !== 'ech') return ''; const S = op.S; let h = '<h2>공격 계획</h2>'; if (!S.plans.length) return h + `<p class="dim">부대를 고르고 적이 있는 칸을 오른쪽 클릭하면 계획이 생깁니다. ${S.turn ? '공격은 빨라도 다음 턴에 시작합니다.' : '첫 공격은 미리 준비해 두어 이번 턴에 바로 시작합니다.'}</p>`;
    for (const p of S.plans) {
      const lock = op.locked(p), q = { ...p, ...(p.chg || {}) }, E = (L, t, k) => `<small>${t}</small>` + L.map(id => op.unit(id)).filter(Boolean).map(u => `<button class="e" data-ech="${p.id}:${u.id}" title="누르면 ${k === 1 ? '제2' : '제1'}제대로 옮긴다">${esc(u.n)} <small>조직력 ${Math.round(u.org)}</small></button>`).join(''), ready = Math.max(0, Math.min(3, p.h - p.made));
      h += `<div class="plan"><b>${q.to.map(([x, y]) => esc(place(x, y))).join(' → ')}</b><div class="row"><small>${lock ? '공격하는 중' : '시작'}</small><span>${lock ? '' : `<button data-h="${p.id}:-1" ${p.h <= op.lead() ? 'disabled' : ''} aria-label="한 턴 일찍">−</button> `}${when(p.h)}${lock ? '' : ` <button data-h="${p.id}:1" ${p.h >= D.turns - 1 ? 'disabled' : ''} aria-label="한 턴 늦게">+</button>`}</span></div>${lock ? '' : `<small>준비 ${ready}턴: 첫 공격의 화력 +${ready * 6}%</small>`}`
        + E(q.u1, '제1제대', 1) + (q.u2.length ? E(q.u2, '제2제대', 2) : '') + `<div class="row"><small>제2제대 투입</small><button data-gap="${p.id}">${q.gap < 0 ? '앞 제대가 지치면' : q.gap ? q.gap + '턴 뒤 또는 지치면' : '함께 공격'}</button></div><div class="row"><small>턴마다 포격</small><button data-art="${p.id}">${q.art}회</button></div><div class="acts"><button data-next="${p.id}" aria-pressed="${aim === p.id}">다음 목표</button><button data-end="${p.id}">${p.end ? '그만두는 중' : '그만두기'}</button></div>${p.chg ? '<small class="late">바꾼 내용은 다음 턴부터 듣습니다.</small>' : ''}</div>`;
    }
    return h;
  }
  // 상급의 요구
  const day = t => { const d = op.date(t); return `${d.m}월 ${d.d}일 ${d.p}`; }, sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);
  function askUI() {
    const S = op.S, me = S.me, t = Math.round(op.favor(me)), k = op.favorGuns(me), v = Math.round((op.favorSupply(me) - 1) * 100), O = op.openAsks(); let h = `<h2>${D.boss[me]}의 요구</h2>`;
    if (!O.length) h += '<p class="dim">지금은 요구가 없습니다.</p>';
    for (const a of O) {
      const q = op.askDef(a), left = a.due - S.turn + 1, met = op.askMet(a); h += `<div class="ask"><b>${q.n}${a.kind !== q.kind ? ' (이미 차지했으니 지켜라)' : ''}</b><div class="row"><small>기한 ${day(a.due)}까지${a.wait ? ' (하루 미룸)' : ''}</small><small class="${met ? 'ok' : left <= 1 ? 'late' : ''}">${met ? '지금은 이룬 상태' : left <= 1 ? '이번 턴이 마지막' : left + '턴 남음'}</small></div>`;
      if (op.canTalk(a) && !met) h += `<div class="acts">${op.canWait(a) ? `<button data-wait="${a.id}">하루 미루기 (신임 ${sg(op.askCost('wait'))})</button>` : ''}<button data-no="${a.id}">거절 (신임 ${sg(op.askCost('no'))})</button></div>`;
      h += `<details><summary>실제로는</summary><small>${q.why}${q.inf ? ' 명령문은 찾지 못해 전투 기록에서 짐작한 요구다.' : ''}</small></details></div>`;
    }
    h += `<div class="row"><span>신임 ${t}</span><small>포격 ${sg(k)}회, 보급 ${sg(v)}%</small></div><div class="bar"><i style="width:${t}%"></i></div>`; if (O.some(a => op.canTalk(a)) && op.worn()) h += '<p class="dim">부대가 지쳐 있어 상급이 사정을 받아들입니다.</p>'; $('ask').innerHTML = h;
  }
  const pct = v => Math.round(v * 100) + '%';
  function side() {
    const S = op.S, me = S.me, d = op.date(), n = (S.art[me].fire || []).length, k = op.shots(me);
    $('o-name').textContent = D.title + ' · ' + D.names[me]; $('o-date').textContent = `${d.m}월 ${d.d}일 ${d.p} (${S.turn + 1}/${D.turns}턴)`; $('o-wx').textContent = op.mud > .9 ? '큰비, 깊은 진흙' : op.mud > .5 ? '진흙' : '땅이 조금 마름'; $('o-art').textContent = `포격 ${Math.min(k, n + planned())}/${k}회, 포탄 ${S.art[me].sh.toFixed(2)}정량`;
    const L = cell ? op.at(cell[0], cell[1], me) : []; let h = '<h2>고른 부대</h2>';
    if (!L.length) h += '<p class="dim">지도에서 아군 말을 누르세요. 노란 점은 아직 명령이 없는 부대입니다.</p>';
    for (const u of L) {
      const eq = Object.entries(u.eq).filter(([k, v]) => v && OP.EQ[k].n).map(([k, v]) => `${OP.EQ[k].n} ${v}`).join(', '), br = Object.values(u.broke).reduce((a, b) => a + b, 0);
      h += `<button class="u${sel.has(u.id) ? ' on' : ''}" data-u="${u.id}" ${op.mine(u) ? '' : 'disabled'} aria-pressed="${sel.has(u.id)}"><b><span>${esc(u.n)}</span><span>${u.men}명</span></b><small>${KIND[u.type]} ${SIZE[u.sz]}${op.mine(u) ? '' : ' · AI가 지휘'}${u.res ? ' · 예비' : ''}${u.s === 1 && op.planOf(u) ? ' · 공격 계획에 있음' : ''}${u.est ? ' · 추정 편성' : ''}${u.sup === 0 ? ' · 보급이 끊김' : ''}<br>${eq}${br ? `<br>고장 차량 ${br}대` : ''}</small><div class="row"><small>조직력 ${Math.round(u.org)}</small><small>탄약 ${u.ammo.toFixed(2)}정량</small></div><div class="bar"><i style="width:${u.org}%"></i></div><div class="bar a"><i style="width:${Math.min(100, u.ammo / 1.5 * 100)}%"></i></div></button>`;
    }
    if (note) h += `<p class="note" role="status">${note}</p>`;
    if (sel.size) h += `<div class="acts"><button id="a-halt">명령 취소</button><button id="a-none">고르기 해제</button></div>`;
    h += `<div class="acts"><button id="a-gun" aria-pressed="${gun}" ${k ? '' : 'disabled'}>포격 지점 고르기 (${Math.max(0, k - n - planned())}회 남음)</button></div>`; h += groupUI() + planUI(); $('sel').innerHTML = h;
    let p = '<h2>보급 순서</h2>'; const G = [...new Set(S.units.filter(u => op.mine(u)).map(u => u.g))]; for (const q of G) { const U = S.units.filter(u => u.s === me && u.g === q); p += `<div class="row"><span>${esc(q)}<br><small>${U.reduce((a, u) => a + u.men, 0)}명, 탄약 ${(U.reduce((a, u) => a + u.ammo, 0) / U.length).toFixed(2)}</small></span><button data-g="${esc(q)}">${['나중', '보통', '먼저'][S.pri[q]]}</button></div>`; } $('pri').innerHTML = p;
    $('b-go').disabled = !!S.over || !!anim; $('b-sup').setAttribute('aria-pressed', !!sup);
  }
  function report() {
    const me = op.S.me; if (!last) { $('rep').innerHTML = `<p>${D.brief[me === 1 ? 0 : 1]}</p>`; return; }
    let h = `<p class="dim">${last.date.m}월 ${last.date.d}일 ${last.date.p}</p><p>이번 턴 손실: 아군 ${last.loss[me]}명</p><p class="dim">작전 전체: 아군 ${op.S.loss[me]}명</p>`; for (const a of last.arrive) if (a.s === me) h += `<div class="f good">${a.to ? `${esc(a.n)}: ${esc(a.to)}에 붙음` : `도착: ${esc(a.n)}`}</div>`;
    for (const a of last.asks || []) h += `<div class="f ${a.ev === 'done' ? 'good' : a.ev === 'fail' ? 'bad' : 'new'}">${{ new: '새 요구', done: '요구를 이뤘다', fail: '요구를 이루지 못했다' }[a.ev]}: ${op.askDef(a).n}${a.d ? ` <small>(신임 ${sg(a.d)})</small>` : ''}</div>`;
    for (const [x, y] of last.took || []) h += `<div class="f good">목표 점령: ${esc(place(x, y))}</div>`;
    if (!last.fights.length) h += '<p>큰 전투는 없었다.</p>';
    last.fights.forEach((f, i) => { const at = f.s === me, won = f.res === 'win' || f.res === 'rout', s = op.site(f.x, f.y), n = op.at(f.x, f.y), good = at === won; h += `<button class="f ${good ? 'good' : 'bad'}" data-f="${i}"><b>${s ? esc(s.n) : `${f.x + 1}열 ${f.y + 1}행`}: ${at ? '아군 공격' : '적의 공격'}</b><br>${at ? RES[f.res] : { rout: '아군이 무너졌다', win: '아군이 밀려났다', draw: '버티고 있다', fail: '공격을 막아 냈다' }[f.res]}<br><small>${(at ? f.a : f.d).map(esc).join(', ')}${!at && f.came && f.came.length ? `<br>예비가 달려옴: ${f.came.map(esc).join(', ')}` : ''}<br>아군 손실 ${at ? f.la : f.ld}명${(at ? f.ka : f.kd) ? `, 차량 ${at ? f.ka : f.kd}대` : ''} · 적 손실 약 ${Math.round((at ? f.ld : f.la) / 10) * 10}명</small></button>`; }); $('rep').innerHTML = h;
  }
  const all = () => { side(); askUI(); report(); draw(); };
  function tip(e) {
    if (!hover || anim) { $('tip').hidden = true; return; } const [x, y] = hover, S = op.S, me = S.me, s = op.site(x, y), F = op.known(me).filter(q => q.x === x && q.y === y), t = [];
    t.push((s ? s.n + (s.est ? ' (위치 추정)' : '') + ' · ' : '') + (op.wood(x, y) ? '숲' : s ? '마을' : '들판') + (op.has(x, y, 1) ? ', 길' : '') + (op.has(x, y, 2) ? ', 철도' : '')); const f = S.fort[me][op.i(x, y)]; if (S.own[op.i(x, y)] === me && f > .1) t.push(`진지 ${pct(f)}`);
    for (const q of F) { const u = op.unit(q.id); t.push((q.lv === 1 ? '적: 무언가 있다' : q.lv === 2 ? `적: ${KIND[q.type]} ${SIZE[q.sz]}쯤` : `적: ${u.n}, ${u.men}명${q.weak ? ', 흐트러짐' : ''}`) + (q.t < S.turn ? ` (${S.turn - q.t}턴 전)` : '')); }
    const A = [...sel].map(id => op.unit(id)).filter(u => u && Math.abs(u.x - x) + Math.abs(u.y - y) === 1); if (F.length && A.length) { const w = op.guess(A, x, y, (S.art[me].fire || []).filter(i => i === op.i(x, y)).length); if (w) t.push('공격 예상: ' + (w.r > 1.9 ? '유리' : w.r > 1.3 ? '조금 유리' : w.r > .8 ? '팽팽함' : '불리')); }
    const T = $('tip'); T.textContent = t.join('\n'); T.hidden = false; T.style.left = Math.min(innerWidth - 280, e.clientX + 16) + 'px'; T.style.top = Math.min(innerHeight - T.offsetHeight - 8, e.clientY + 14) + 'px';
  }
  // ---- 입력 ----
  const where = e => { const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / c), y = Math.floor((e.clientY - r.top) / c); return op && op.inn(x, y) ? [x, y] : null; };
  const plan = id => op.S.plans.find(p => p.id === +id), late = r => { note = r === 'late' ? '이미 명령이 내려갔습니다. 바꾼 내용은 다음 턴부터 듣습니다.' : ''; all(); };
  function pick(x, y, add) {
    note = ''; if (aim) { const p = plan(aim); aim = 0; if (p) return late(op.planEdit(p, { to: [...(p.chg && p.chg.to || p.to), [x, y]] })); }
    if (gun) { const S = op.S, a = S.art[S.me].fire = S.art[S.me].fire || [], id = op.i(x, y), k = a.indexOf(id); if (a.length < op.shots(S.me)) a.push(id); else if (k >= 0) S.art[S.me].fire = a.filter(q => q !== id); return all(); }
    const L = op.at(x, y, op.S.me).filter(u => op.mine(u)); if (!add) sel.clear(); L.forEach(u => sel.add(u.id)); cell = [x, y]; all();
  }
  function send(x, y, force) { const U = [...sel].map(id => op.unit(id)).filter(Boolean); if (!U.length) return; const r = op.command(U, x, y, force); note = r === 'none' ? '갈 수 있는 길이 없습니다.' : r === 'locked' ? '이 부대는 이미 공격 명령을 받았습니다. 계획을 그만두면 다음 턴부터 움직일 수 있습니다.' : r === 'plan' ? `공격 계획을 세웠습니다. ${op.S.turn ? '빨라도 다음 턴에 시작합니다.' : '이번 턴에 시작합니다.'}` : ''; all(); }
  function go() {
    if (!op || op.S.over || anim) return; const me = op.S.me, U = {}; for (const u of op.S.units) U[u.id] = { s: u.s, type: u.type, sz: u.sz, men: u.men }; const saw = new Set(op.known(me).map(e => e.id)); last = op.advance(); const now = new Set(op.known(me).map(e => e.id)), m = {};
    for (const id in last.moves) if (U[id].s === me || saw.has(id) && now.has(id)) m[id] = last.moves[id]; // 보지 못한 적의 움직임은 보여 주지 않는다
    last.fights = last.fights.filter(f => f.s === me || op.S.own[op.i(f.x, f.y)] === me || op.S.units.some(u => u.s === me && u.bat === last.t)); for (const id of [...sel]) if (!op.unit(id)) sel.delete(id); sel.clear(); gun = false; aim = 0; note = ''; if (sup) sup = op.reach(me); store.set(op.save());
    $('tip').hidden = true; anim = { t0: performance.now(), m, u: U }; all(); setTimeout(() => { anim = null; all(); if (op.S.over) ending(); }, 1000);
  }
  // ---- 창 ----
  const dlg = h => { $('dlg').innerHTML = h ? `<div>${h}</div>` : ''; };
  function menu() {
    const s = store.get(); op = null; last = null; dlg(`<small>강철 초원 · 작전 시제품</small><h1>${D.title}</h1><p class="dim">${D.sub}</p><p>${D.brief[0]}</p><button class="side" data-side="1"><b>소련군: 제16근위소총사단</b><br><small>대대 9개와 제255전차여단을 지휘한다. 양옆 사단은 AI가 움직인다.</small></button><button class="side" data-side="0"><b>독일군: 폴루니노 구역</b><br><small>무너진 전선의 중대들과, 하나씩 도착하는 제6사단의 대대들을 지휘한다.</small></button>${s ? '<button class="side" data-side="load"><b>이어하기</b></button>' : ''}<p class="dim">전투는 모두 자동으로 판정한다. 직접 싸우는 전투와는 아직 이어지지 않았다. 지도: © OpenStreetMap contributors (ODbL), 고도: AWS Terrain Tiles.</p>`);
  }
  function help() { dlg(`<h1>도움말</h1><ul><li><b>왼쪽 클릭</b>: 부대 고르기. Shift를 누르면 더 고른다. 같은 칸의 부대는 왼쪽 판에서 하나씩 켜고 끈다.</li><li><b>오른쪽 클릭</b>: 이동. 적이 보이는 칸이면 공격한다. Shift를 누르면 적이 보이지 않는 적의 땅도 공격한다. 실선은 이번 턴에 갈 수 있는 곳이다.</li><li><b>독일군</b>: 공격 명령이 바로 나간다. 소대와 화기를 옆 부대에 넘기고, 대대에서 중대를 떼어 낸다. 예비로 둔 부대는 두 칸 안의 아군이 공격받으면 스스로 달려간다.</li><li><b>소련군</b>: 공격은 계획으로 한다. 계획을 세우거나 고치면 다음 턴부터 듣고, 미리 준비할수록 첫 공격이 강하다. 제1제대가 지치면 제2제대가 이어받는다. 이동은 바로 된다.</li><li><b>상급의 요구</b>: 지도의 노란 깃발이 요구한 곳이다. 이루면 신임이 오르고, 못 이루면 떨어진다. 신임은 군이 주는 포격과 보급만 바꾸고, 부대 수와 마지막 평가에는 상관없다. 무리한 요구는 미루거나 거절할 수 있고, 부대가 지쳤을 때는 신임을 덜 잃는다.</li><li><b>턴 진행</b> (Space): 양쪽이 동시에 움직인다. 하루는 새벽, 낮, 저녁, 밤의 4턴이다.</li><li><b>조직력</b>: 싸우면 떨어지고 쉬면 돌아온다. ${OP.FIT} 아래면 공격하지 못한다.</li><li><b>보급</b>: 길을 따라 자동으로 온다. 왼쪽 판에서 어느 연대가 먼저 받을지 정한다.</li><li><b>포격</b>: 고른 칸의 적을 누른다. 공격할 칸에 함께 쏘면 수비 화력이 준다.</li><li>한 칸에는 대대 3개까지 들어간다.</li></ul><button data-close class="main">닫기</button>`); }
  function ending() {
    const o = op.S.over, N = { land: ['폴루니노', v => v ? '소련군' : '독일군'], loss: ['제16근위사단 손실', v => v + '명'], deep: ['제16근위사단이 닿은 곳', v => v >= 16 ? '폴루니노 너머' : `폴루니노 북쪽 ${((16 - v) * .512).toFixed(1)}km`] };
    dlg(`<h1>${{ better: '실제보다 나은 결과', same: '실제와 비슷한 결과', worse: '실제보다 못한 결과' }[o.lv]}</h1><table><tr><th></th><th>이번 작전</th><th>실제</th></tr>${o.rows.map(r => `<tr><td>${N[r.k][0]}</td><td>${N[r.k][1](r.v)}</td><td>${r.k === 'deep' ? '폴루니노 앞' : N[r.k][1](r.h) + (r.k === 'loss' ? ' 이상' : '')}</td></tr>`).join('')}</table><p class="dim">전체 손실: 독일군 ${op.S.loss[0]}명, 소련군 ${op.S.loss[1]}명. 독일군이 이 기간에 실제로 잃은 수는 찾지 못했다.</p>${op.S.asks.length ? `<p class="dim">${D.boss[op.S.me]}의 요구 (평가에는 넣지 않는다): ${op.S.asks.map(a => `${op.askDef(a).n} — ${{ done: '이룸', fail: '못 이룸', no: '거절', open: '진행 중' }[a.st]}`).join(', ')}</p>` : ''}<button data-close>지도 보기</button> <button data-menu class="main">처음으로</button>`);
  }
  function start(v) { if (v === 'load') { op = new OP.Op(D, { load: store.get() }); const S = op.S; if (!S.asks) { S.asks = []; S.trust = 50; } } else op = new OP.Op(D, { me: +v, seed: Date.now() % 1e9 | 1 }); sel.clear(); cell = null; last = null; aim = 0; note = ''; sup = null; gun = false; dlg(''); size(); all(); const u = op.S.units.find(q => op.mine(q)); if (u) $('field').scrollTop = (u.y + .5) * c - $('field').clientHeight / 2; if (op.S.over) ending(); }

  cv.addEventListener('click', e => { const p = where(e); if (p && !anim) pick(p[0], p[1], e.shiftKey); });
  cv.addEventListener('contextmenu', e => { e.preventDefault(); const p = where(e); if (p && !anim && !op.S.over) { if (gun || aim) { gun = false; aim = 0; all(); } else if (sel.size) send(p[0], p[1], e.shiftKey); } });
  cv.addEventListener('mousemove', e => { const p = where(e), k = p + ''; if (k !== hover + '') { hover = p; draw(); } if (op) tip(e); }); cv.addEventListener('mouseleave', () => { hover = null; $('tip').hidden = true; draw(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.side !== undefined) start(d.side); else if (d.close !== undefined) dlg(''); else if (d.menu !== undefined) menu();
    else if (d.u) { sel.has(d.u) ? sel.delete(d.u) : sel.add(d.u); all(); } else if (d.g) { op.S.pri[d.g] = (op.S.pri[d.g] + 1) % 3; side(); } else if (d.f) { const f = last.fights[d.f]; $('field').scrollTop = (f.y + .5) * c - $('field').clientHeight / 2; hover = [f.x, f.y]; draw(); }
    else if (d.wait || d.no) { const a = op.S.asks.find(q => q.id === (d.wait || d.no)); d.wait ? op.askWait(a) : op.askNo(a); store.set(op.save()); all(); }
    else if (d.act) {
      const u = op.unit([...sel][0]); if (!u) return; if (d.act === 'res') { op.halt(u); u.res = u.res ? 0 : 1; } else if (d.act === 'split') { const v = op.split(u); if (v) { sel.clear(); sel.add(v.id); cell = [v.x, v.y]; } }
      else { const v = op.unit($('g-to').value), k = $('g-what').value; note = op.give(u, v, k) ? `${OP.PIECE[k][0]}를 ${esc(v.n)}에 넘겼습니다.` : '받을 부대나 그 칸이 꽉 찼습니다.'; } all();
    } else if (d.join) { op.merge(op.unit([...sel][0]), op.unit(d.join)); all(); }
    else if (d.ech) { const [p, id] = d.ech.split(':'), r = op.planEch(plan(p), id); if (r) late(r); else { note = '제1제대에는 부대가 하나 있어야 합니다.'; all(); } }
    else if (d.h) { const [p, k] = d.h.split(':'), q = plan(p); late(op.planEdit(q, { h: q.h + +k })); }
    else if (d.gap) { const p = plan(d.gap), v = p.chg && p.chg.gap !== undefined ? p.chg.gap : p.gap; late(op.planEdit(p, { gap: v >= 3 ? -1 : v + 1 })); }
    else if (d.art) { const p = plan(d.art), v = p.chg && p.chg.art !== undefined ? p.chg.art : p.art; late(op.planEdit(p, { art: (v + 1) % 5 })); }
    else if (d.next) { aim = aim === +d.next ? 0 : +d.next; note = aim ? '지도에서 다음 목표를 누르세요.' : ''; all(); } else if (d.end) late(op.planEnd(plan(d.end)));
    else if (b.id === 'a-halt') { note = ''; sel.forEach(id => { const u = op.unit(id), p = u && op.planOf(u); if (!u) return; if (p && op.locked(p)) { note = '이미 공격 명령을 받은 부대는 계획에서 그만두기를 누르세요.'; return; } if (p) op.leave(u); op.halt(u); }); all(); } else if (b.id === 'a-none') { sel.clear(); cell = null; all(); } else if (b.id === 'a-gun') { gun = !gun; all(); }
    else if (b.id === 'b-go') go(); else if (b.id === 'b-help') help(); else if (b.id === 'b-quit') menu(); else if (b.id === 'b-sup') { sup = sup ? null : op.reach(op.S.me); all(); }
  });
  document.addEventListener('keydown', e => { if ($('dlg').innerHTML) { if (e.key === 'Escape' && op) dlg(''); return; } if (e.key === ' ') { e.preventDefault(); if (e.target.blur) e.target.blur(); go(); } else if (e.key === 'Escape') { gun = false; aim = 0; note = ''; sel.clear(); all(); } });
  addEventListener('resize', () => { if (op) size(); }); menu(); return { get op() { return op; } };
})();
