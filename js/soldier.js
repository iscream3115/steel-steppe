'use strict';
// 병사: 실측 인체 비율(키 1.74m)의 관절 골격. 자세는 연속 함수로 계산하고, 자세가 바뀔 때는
// 직전 위치와 속도를 이어받아 감쇠시킨다(관성 보간). 쓰러질 때는 입자-구속 물리(래그돌)로 넘어간다.
const BODY = { waist: .16, neck: .38, sh: [.325, .178], hip: .088, thigh: .43, shin: .43, uarm: .30, farm: .33, ankle: .075 };
// 부위 모형. 원점은 위쪽 관절, 팔다리는 -Y 방향으로 뻗는다. +X 앞, +Z 오른쪽
// win: 0 여름, 1 겨울(소련군, 전차병), 2 독일군 1941년 외투, 3 독일군 1942년 말 이후 흰 방한복
function buildPart(p, side, Q, win, smg) {
  const b = new MB(), S = Q ? 10 : 5, CL = MT.CLOTH, LE = MT.LEATHER, G = side === GE, Z = [0, 0, 1], C = win === 2, K = win === 3, sq = C ? 1.15 : K ? 1.22 : win ? 1.1 : 1, fx = win > 1 && p === 'chest' ? sq : 1, U = [1, 1, 1], U2 = G ? [.86, .9, .93] : [.93, .9, .82];
  const bt = G ? [.1, .085, .075] : [.13, .1, .075], lt = G ? [.09, .075, .065] : [.33, .2, .11], cn = G ? [.42, .42, .32] : [.45, .42, .28], sk = [.70, .50, .39], base = p === 'chest' ? .16 : 0, at = (f, u, z) => [f * fx, u - base, z], ob = (f, u, z, sz, c, m = LE, k = 1) => b.obox(at(f, u, z), [1, 0, 0], [0, 1, 0], Z, sz, c, m, k);
  if (p === 'skirt') { // 외투 자락(2)과 방한복 밑단(3). 원점은 골반, 틀은 두 무릎의 방향을 따른다
    const B = C ? [[.03, .2, .14], [-.12, .205, .152], [-.34, .222, .17], [-.58, .25, .2], [-.575, .235, .185]] : [[.03, .21, .148], [-.08, .222, .162], [-.2, .228, .17], [-.195, .21, .155]], n = S + 6, N = B.length;
    b.loft(B.map((q, i) => { const r = []; for (let j = 0; j < n; j++) { const a = j / n * TAU, w = C && Q ? 1 + .035 * i * Math.sin(a * 5) / 3 : 1; r.push([Math.cos(a) * q[2] * w, q[0], Math.sin(a) * q[1] * w]); } return r; }), i => i === N - 1 ? [.55, .55, .55] : U, CL); return b.v;
  }
  if (p === 'pelvis') {
    const B = [[-.17, .178, .128], [-.09, .172, .125], [.0, .162, .115], [.09, .15, .108], [.17, .152, .108]]; b.tube(B.map(q => [0, q[0], 0]), B.map(q => [q[1] * sq, q[2] * sq]), S + 4, U, CL, { side: Z }); b.tube([[0, .075, 0], [0, .12, 0]], [[.155 * sq, .112 * sq]], S + 4, lt, LE, { side: Z, cap: 0 });
    if (Q) { ob(.113 * sq, .098, 0, [.01, .04, .055], [.5, .5, .48], 5);
      if (G) { for (const z of [-1, 1]) if (smg) for (let i = 0; i < 3; i++) ob(.115 * sq, .03, z * (.045 + i * .032), [.032, .17, .029], cn, CL, .95); else for (let i = 0; i < 3; i++) ob(.12 * sq - i * .012, .095, z * (.05 + i * .038), [.04, .07, .033], lt, LE, .85); b.tube([at(-.13, .03, .04), at(-.15, .06, -.12)], .042, 9, [.3, .34, .28], 1); ob(-.115, .0, .12, [.06, .16, .14], cn, CL, .9); b.ell(at(-.16, .0, .12), [.04, .07, .037], 7, [.28, .24, .2], CL); ob(-.05, -.05, -.175, [.15, .19, .016], [.13, .13, .13], 5); b.tube([at(-.05, .03, -.175), at(-.05, .15, -.16)], .011, 5, WC.wd, 6); }
      else { if (smg) ob(.09, .02, -.12, [.05, .14, .14], cn, CL, .92); else for (const z of [-1, 1]) ob(.118 * sq, .085, z * .075, [.04, .07, .09], lt, LE, .88); b.ell(at(-.12, -.01, .12), [.04, .075, .042], 7, [.36, .34, .22], CL); ob(-.05, -.05, -.172, [.14, .18, .018], cn, CL); b.tube([at(-.05, .03, -.172), at(-.05, .15, -.155)], .011, 5, WC.wd, 6); } }
  } else if (p === 'chest') {
    const B = [[-.05, .148, .106], [.05, .155, .11], [.15, .168, .118], [.24, .176, .12], [.30, .172, .112], [.342, .15, .092], [.372, .1, .074], [.395, .068, .064]]; b.tube(B.map(q => [0, q[0], 0]), B.map(q => [q[1] * sq, q[2] * sq]), S + 4, U, CL, { side: Z }); b.tube([[.004, .378, 0], [.012, .418, 0]], [[.066, .066], [.068, .068]], S + 2, V3.mul(U, .82), CL, { side: Z, cap: 0 });
    if (smg === 'crew') { if (Q) { b.tube([at(.115, .16, 0), at(.124, .4, 0)], .006, 4, V3.mul(U, .7), CL); for (const z of [-1, 1]) { ob(.105, .38, z * .08, [.012, .02, .09], V3.mul(U, .75), CL); if (G) ob(.1, .5, z * .036, [.01, .026, .034], [.5, .3, .36], CL); } b.tube([at(.04, .53, .07), at(.09, .5, 0), at(.04, .53, -.07)], .011, 6, [.05, .05, .05], 9); } return b.v; } // 목 아래 송화기 줄
    if (C) b.loft([[.375, .088, .1], [.42, .1, .105], [.465, .108, .108]].map(q => { const r = []; for (let j = 0; j < S + 4; j++) { const a = j / (S + 4) * TAU, c = Math.cos(a); r.push([c * q[1] - .012, q[0] - c * .03, Math.sin(a) * q[2]]); } return r; }), [.78, .84, .76], CL, { cap: 0 }); // 세운 외투 깃
    if (K) { const R = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, c = Math.cos(a); R.push([c * .092 - .012, .405 - c * .022, Math.sin(a) * .1]); } b.tube(R, .032, 7, V3.mul(U, .94), CL, { cap: 0 }); b.ell([-.135, .345, 0], [.05, .095, .1], 9, V3.mul(U, .96), CL); } // 뒤로 넘긴 두건
    if (!Q) { ob(-.15, .3, 0, [.09, .28, .24], cn, CL, .8); return b.v; }
    b.tube([at(.115, .16, 0), at(.124, .4, 0)], .006, 4, V3.mul(U, .75), CL); for (const e of C ? [-.05, .05] : [0]) for (let i = 0; i < (K ? 0 : 4); i++) b.ell(at(.121 + (i === 3 ? -.004 : 0), .2 + i * .065, .008 + e), [.005, .008, .008], 5, [.4, .4, .38], 5); for (const z of [-1, 1]) ob(.112, .36, z * .085, [.016, .1, .1], V3.mul(U, .95), CL, .9);
    if (G) { for (const z of [-1, 1]) { b.tube([at(.105, .13, z * .08), at(.124, .33, z * .085), at(.075, .478, z * .105), at(-.05, .485, z * .08), at(-.126, .33, z * .03), at(-.11, .13, 0)], [[.004, .014]], 4, lt, LE, { side: Z }); ob(.088, .5, z * .036, [.01, .028, .036], [.2, .24, .2], CL); } b.tube([at(-.145, .2, -.12), at(-.145, .2, .12)], .045, 8, [.4, .4, .3], CL); ob(-.14, .32, 0, [.05, .14, .16], [.35, .37, .28], CL, .92); }
    else { const n = 14, R = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, z = Math.cos(a), h = Math.sin(a); R.push(at(h * .142 + (h > 0 ? .012 : -.012), .29 + z * -.185, z * .135)); } b.tube(R, .036, 7, [.42, .38, .29], CL, { cap: 0 }); b.ell(at(-.17, .31, .01), [.085, .145, .115], 9, cn, CL); b.tube([at(-.17, .43, .01), at(-.18, .475, .01)], [.036, .052], 7, V3.mul(cn, .9), CL); for (const z of [-1, 1]) ob(.088, .5, z * .036, [.01, .026, .04], [.55, .16, .12], CL); }
  } else if (p === 'head') { // 원점 = 목 밑동
    b.tube([[-.012, -.03, 0], [.0, .04, 0], [.018, .1, 0]], [.058, .055, .053], S, sk, MT.SKIN); const hp = (x, y, z) => [.028 + x, .165 + y, z]; if (C || K) b.loft([[-.15, .08, .08, .074], [-.108, .094, .084, .074], [-.082, .1, .088, .072], [-.052, .06, .094, .078], [0, .048, .104, .09], [.05, .048, .114, .093], [.1, .04, .1, .084]].map(q => { const r = [], n = S + 4; for (let j = 0; j < n; j++) { const a = j / n * TAU, c = Math.cos(a); r.push(hp(c * (c > 0 ? q[1] : q[2]), q[0], Math.sin(a) * q[3])); } return r; }), C ? [.86, .88, .84] : [.6, .63, .6], CL); /* 머리와 목을 감싼 털실 두건 */ if (!Q) { b.ell(hp(0, 0, 0), [.098, .115, .078], 7, sk, MT.SKIN); return b.v; }
    const R = [[-.112, .022, .026, .042], [-.1, .045, .042, .03], [-.065, .078, .062, .012], [-.02, .09, .071, .002], [.03, .096, .076, -.004], [.075, .084, .069, -.008], [.105, .045, .042, -.01], [.114, .012, .012, -.012]]; b.loft(R.map(q => { const r = []; for (let j = 0; j < 14; j++) { const a = j / 14 * TAU, c = Math.cos(a); r.push(hp(q[3] + c * q[1], q[0], Math.sin(a) * q[2] * (c < 0 ? 1.03 : .97))); } return r; }), (i, j) => (j > 3 && j < 11 && i > 2) || i > 5 ? [.24, .16, .1] : V3.mul(sk, i < 2 ? .88 : 1), MT.SKIN);
    b.tube([hp(.09, .03, 0), hp(.112, -.008, 0), hp(.094, -.018, 0)], [.007, .012, .009], 6, V3.mul(sk, 1.03), MT.SKIN); for (const z of [-1, 1]) { b.box(...hp(.087, .024, z * .031), .012, .01, .021, [.1, .07, .06]); b.box(...hp(.09, .038, z * .031), .012, .006, .032, [.24, .16, .1]); if (win < 2) b.ell(hp(-.008, .0, z * .076), [.017, .029, .009], 6, sk, MT.SKIN); } b.box(...hp(.089, -.05, 0), .012, .007, .04, [.5, .28, .24]);
  } else if (p === 'uarm') b.tube([[0, .05, 0], [0, .032, 0], [0, -.015, 0], [0, -.1, 0], [0, -.2, 0], [0, -.3, 0], [0, -.335, 0]], [.026, .05, .062, .057, .052, .048, .03].map(v => v * sq), S, U, CL);
  else if (p === 'farm') { b.tube([[0, .03, 0], [0, 0, 0], [0, -.08, 0], [0, -.17, 0], [0, -.238, 0]], [.03, .048, .049, .042, .037].map(v => v * sq), S, U, CL); if (C) b.tube([[0, -.15, 0], [0, -.165, 0], [0, -.235, 0], [0, -.24, 0]], [.05, .056, .053, .04], S, V3.mul(U, .9), CL); const c = C ? [.5, .52, .5] : K ? V3.mul(U, .92) : win ? [.16, .14, .12] : sk, m = win > 1 ? CL : win ? LE : MT.SKIN; b.tube([[0, -.23, 0], [0, -.255, 0], [0, -.29, 0], [.004, -.335, 0], [.01, -.36, 0]], [[.026, .02], [.034, .021], [.043, .023], [.043, .025], [.03, .018]], S, c, m, { side: Z }); if (Q) { b.tube([[.012, -.335, 0], [.042, -.345, 0], [.052, -.315, 0], [.04, -.295, 0]], [[.041, .012]], 5, c, m, { side: Z }); b.tube([[.0, -.275, -.03], [.024, -.305, -.044], [.036, -.325, -.03]], .012, 5, c, m); } }
  else if (p === 'thigh') { if (C) b.tube([[0, .03, 0], [0, -.1, 0], [0, -.26, 0], [0, -.4, 0], [0, -.395, 0]], [[.1, .112], [.108, .116], [.112, .116], [.12, .122], [.105, .107]], S, i => i === 4 ? [.55, .55, .55] : U, CL, { side: Z }); b.tube([[0, .04, 0], [0, 0, 0], [0, -.12, 0], [0, -.26, 0], [0, -.37, 0], [0, -.43, 0], [.004, -.475, 0]], [[.075, .085], [.09, .1], [.092, .1], [.08, .086], [.066, .07], [.06, .064], [.042, .045]].map(v => [v[0] * (C ? 1 : sq), v[1] * (C ? 1 : sq)]), S, K ? U : U2, CL, { side: Z }); }
  else if (p === 'shin') { if (K) b.tube([[0, .03, 0], [-.004, -.07, 0], [-.01, -.2, 0], [-.004, -.31, 0], [-.002, -.35, 0], [-.002, -.345, 0]], [[.07, .072], [.08, .084], [.078, .082], [.072, .076], [.06, .064], [.05, .054]], S, U, CL, { side: Z }); b.tube([[.004, .035, 0], [0, 0, 0], [-.004, -.07, 0]], [[.045, .048], [.061, .064], [.063, .067]].map(v => [v[0] * sq, v[1] * sq]), S, U2, CL, { side: Z }); b.tube([[-.004, -.055, 0], [-.012, -.13, 0], [-.012, -.22, 0], [-.004, -.33, 0], [0, -.41, 0], [0, -.455, 0]], [[.064, .068], [.062, .069], [.058, .064], [.047, .051], [.045, .05], [.04, .045]], S, bt, LE, { side: Z }); }
  else if (p === 'foot') { b.tube([[-.08, -.032, 0], [-.045, -.022, 0], [.02, -.024, 0], [.09, -.038, 0], [.16, -.046, 0], [.2, -.052, 0]], [[.03, .034], [.037, .048], [.038, .046], [.046, .034], [.043, .026], [.026, .016]], S + 1, bt, LE, { side: Z }); if (Q) b.prof([[-.088, -.075], [.2, -.075], [.2, -.062], [-.088, -.058]], .078, V3.mul(bt, .55), LE); }
  return b.v;
}
// 총기별 파지점과 조작부 (총기 좌표계). mag: 탄창 위치, ch: 노리쇠·장전손잡이
const HOLD = {
  k98: { l: [.36, -.028, 0], ch: [-.025, .012, .06], ty: 'bolt' }, mosin: { l: [.4, -.025, 0], ch: [0, .03, .075], ty: 'bolt' }, g43: { l: [.36, -.03, 0], ch: [-.03, .05, -.04], mag: [.05, -.1, 0], ty: 'mag', side: -1 }, svt: { l: [.38, -.022, 0], ch: [.03, .045, .04], mag: [.06, -.11, 0], ty: 'mag', side: 1 },
  mp40: { l: [.262, -.05, 0], ch: [.05, .055, -.04], mag: [.268, -.12, 0], ty: 'mag', side: -1 }, ppsh: { l: [.1, -.115, 0], ch: [.02, .045, .045], mag: [.1, -.1, 0], ty: 'mag', side: 1 }, stg: { l: [.26, .012, 0], ch: [.0, .045, -.04], mag: [.13, -.12, 0], ty: 'mag', side: -1 },
  mg34: { l: [.45, -.0, 0], pl: [-.26, -.035, 0], ch: [.02, .03, .055], mag: [.06, .05, -.09], ty: 'belt' }, mg42: { l: [.42, .0, 0], pl: [-.26, -.03, 0], ch: [.02, .035, .055], mag: [.06, .05, -.09], ty: 'belt' }, dp28: { l: [.32, .01, 0], pl: [-.22, -.05, 0], ch: [.02, .03, .045], mag: [.09, .12, 0], ty: 'pan' },
  p38: { l: [.0, -.055, -.02], ch: [-.01, .04, 0], mag: [0, -.1, 0], ty: 'mag', side: -1 }, ptrd: { l: [.24, .005, 0], pl: [-.2, -.03, 0], ch: [-.03, .04, .06], ty: 'bolt' }, schreck: { l: [.24, -.02, 0], ch: [0, 0, 0], ty: 'rkt' }, faust: { l: [.2, .01, 0], ch: [0, 0, 0], ty: 'rkt' },
};
HOLD.k98s = HOLD.k98; HOLD.pu = Object.assign({}, HOLD.mosin, { ch: [-.02, -.005, .06] }); HOLD.tt33 = HOLD.p38; HOLD.ppd = HOLD.ppsh;
const PISTOL = { p38: 1, tt33: 1 }, SHORT = { mp40: 1, ppsh: 1, ppd: 1, stg: 1 }, BUTT = w => w === 'mp40' ? .3 : w === 'ptrd' ? .45 : SHORT[w] ? .4 : .365; // 어깨에서 손잡이까지
// 자세 벡터 배치 (3개씩)
const JN = { pel: 0, pu: 3, cu: 6, cf: 9, hu: 12, hf: 15, rf: 18, lf: 21, rp: 24, lp: 27, rd: 30, ld: 33, gr: 36, wd: 39, wu: 42, rh: 45, lh: 48, re: 51, le: 54, w: 57 }, JLEN = 60;
const k01 = v => (v + 1) / 2;
const HOLE_D = .9; // 참호 바닥 깊이 (m)
const AIMK = { walk: 1, run: 1, stand: 1, ready: 1, kneel: 1, aimstand: 1, cross: 1 };
// 장애물을 다루는 자세. cut 엎드려 철조망 끊기, cross 줄 넘기, probe·probek 엎드려·무릎 꿇고 지뢰 찾기, charge 엎드려 긴 폭약 밀어 넣기, lay 무릎 꿇고 폭약 상자 놓기
// charge 와 lay 는 m.jf(0..1)로 진행을 받는다. 없으면 되풀이한다. cross 는 병사가 움직인 거리로 발을 옮기고, m.cp(0..1, 줄 사이를 딛는 걸음의 때)가 있으면 거기에 맞춰 간다. 손의 도구는 J.tool 에 [이름, 위치, 틀]로 나온다 (모형은 js/infantry.js 의 buildTool)
const LOWK = { prone: 1, crawl: 1, cut: 1, probe: 1, charge: 1 }, CROSS = 6 / 7; // CROSS: 두 걸음에 나아가는 거리 (m). 철조망 한 묶음(3m)의 줄 사이가 일곱 칸이라 한 칸에 한 발씩 딛는다 (js/obst.js 의 bay)
const jobF = (m, T) => m.jf ?? (m.it / T) % 1, layBox = f => { const e = smooth(.12, .42, f); return [lerp(.26, .4, e), lerp(.6, .075, e), 0]; }, tubeX = f => .45 + 1.7 * f; // 상자의 자리, 긴 폭약의 앞 끝
// 속도(m/s)에 맞는 걸음: [뛰는 정도 0..1, 한 걸음 주기의 길이 m, 발이 땅에 붙은 비율]
function gait(v) { const g = smooth(1.75, 2.6, v); return [g, lerp(.55 + .65 * Math.min(v, 2.4), .65 + .5 * Math.min(v, 6), g), lerp(.62, lerp(.43, .34, smooth(2.2, 5, v)), g)]; }
function poseAt(o, kind, m, tm0) {
  const tm = m.it, S = Math.sin, C = Math.cos, s = (k, x, y, z) => { const i = JN[k]; o[i] = x; o[i + 1] = y; o[i + 2] = z; }, w = m.w, H = HOLD[w] || HOLD.k98, hs = m.seed, br = S(tm * 1.5 + hs * 9) * .004, lk = S(tm * .43 + hs * 31) * .45 + S(tm * .17 + hs * 77) * .4;
  s('pu', 0, 1, 0); s('cu', .05, 1, 0); s('cf', 1, 0, 0); s('hu', .12, 1, 0); s('hf', C(lk), 0, S(lk)); s('rp', 1, .1, .12); s('lp', 1, .1, -.12); s('rd', 1, 0, .2); s('ld', 1, 0, -.2); s('re', -.45, -1, .55); s('le', -.1, -1, -.5); s('w', 1, 1, 1); s('wu', 0, 1, 0); s('rh', .2, 1, .2); s('lh', .3, 1, -.1);
  const ready = (y, f) => { if (PISTOL[w]) { s('gr', .26 + f, y + .02, .14); s('wd', .85, -.35, -.25); } else if (H.pl && w !== 'ptrd') { s('gr', .1 + f, y - .06, .2); s('wd', .95, .12, -.3); } else { s('gr', .16 + f, y, .16); s('wd', .72, .3, -.62); s('wu', -.35, .9, .1); } };
  const down = (x, z, sd) => { if (H.pl) { s('gr', x, .085, z); s('wd', 1, .2, .05 * sd); s('wu', -.2, 1, 0); } else { s('gr', x, .035, z); s('wd', 1, 0, .05 * sd); s('wu', 0, .06, sd); } }; // 총을 옆에 내려놓는다. 양각대가 있으면 세워 둔다
  if (kind === 'walk' || kind === 'run') {
    // 보폭, 디딤 비율, 발 높이를 실제 속도에서 구한다. 몸 가까이 딛고 뒤로 밀며, 느린 뜀은 낮은 종종걸음이 된다
    const [g, L, st] = gait(m.sp), v = m.sp, ph = m.ph, D = L * st, hi = smooth(2.2, 5, v), fw = lerp(.42, .38, g) * D, lift = lerp(.05 + .03 * Math.min(1, v), .13 + .2 * hi, g), heel = lerp(.09, .11, g), toe = lerp(.2, .06, g), off = -lerp(.75, .95, g);
    for (const [f, d, z, q0] of [['rf', 'rd', 1, 0], ['lf', 'ld', -1, .5]]) { const p = (ph + q0) % 1; let x, y = BODY.ankle, pt = 0; if (p < st) { const t = p / st, e = Math.max(0, (t - .55) / .45); x = fw - D * t; y += e * e * heel; pt = e * off + Math.max(0, .2 - t) * 5 * toe; } else { const t = (p - st) / (1 - st), e = t * t * (3 - 2 * t); x = fw - D + D * e; y += heel * (1 - t) * (1 - t) + S(Math.PI * Math.pow(t, lerp(.8, .62, g))) * lift; pt = lerp(off, toe, smooth(.05, .85, t)); } s(f, x, y, z * lerp(.09, .07, g)); s(d, C(pt), S(pt), z * .1); }
    const b2 = C((ph - st / 2) * TAU * 2), tw = S((ph + .12) * TAU) * lerp(.08, .13 + .07 * hi, g); s('pel', 0, lerp(.88, .865 - .015 * hi, g) - b2 * lerp(-.014, .02 + .012 * hi, g), S((ph + .06) * TAU) * -.018); s('pu', lerp(.02, .07 + .05 * hi, g), 1, 0); s('cu', lerp(.08, .17 + .1 * hi, g), 1, S(ph * TAU) * .02); s('cf', C(tw), 0, S(tw)); s('hu', lerp(.12, .16, g), 1, 0); s('hf', C(lk * lerp(1, .3, g)), 0, S(lk * lerp(1, .3, g))); ready(lerp(1.1, 1.12, g), lerp(.02, .08, g)); o[JN.gr + 1] += S(ph * TAU * 2 + .6) * lerp(.01, .02, g); o[JN.gr] += tw * .12; if (!PISTOL[w] && !H.pl) s('wd', lerp(.72, .6, g), lerp(.3, .5, g), -.62);
  } else if (kind === 'stand') { s('pel', 0, .918 + br * .5, S(tm * .31 + hs * 6) * .02); s('rf', -.06, BODY.ankle, .13); s('lf', .09, BODY.ankle, -.13); s('rd', 1, 0, .4); s('cu', .06 + br, 1, 0); ready(1.1 + br, .0); }
  else if (kind === 'aimstand' || kind === 'kneel' || kind === 'ready') {
    if (kind === 'aimstand') { s('pel', -.02, .89, 0); s('rf', -.24, BODY.ankle, .15); s('lf', .24, BODY.ankle, -.12); s('rd', .7, 0, .6); s('cu', .14, 1, -.02); }
    else { s('pel', -.06, .455, .0); s('rf', -.43, .12, .13); s('rd', .35, -.92, .08); s('rp', .7, -1, .25); s('lf', .33, BODY.ankle, -.13); s('lp', .6, 1, -.1); s('cu', kind === 'ready' ? .16 : .24, 1, 0); s('pu', .06, 1, 0); }
    if (kind === 'ready') { const a = .25; s('cf', C(a), 0, S(a)); if (PISTOL[w]) { s('gr', .3, .74, .12); s('wd', .9, -.2, -.2); } else { s('gr', .16, .72, .17); s('wd', .86, .14, -.46); s('wu', -.1, 1, .15); } }
    else { const a = PISTOL[w] ? .1 : .62; s('cf', C(a), 0, S(a)); s('hf', 1, -.06, .0); s('hu', .5, 1, .2); const k = o[JN.cu], l = Math.hypot(k, 1), nb = [o[0] + BODY.waist * o[3] + BODY.sh[0] * k / l, o[1] + BODY.waist + BODY.sh[0] / l], sx = nb[0] - S(a) * BODY.sh[1], sz = C(a) * BODY.sh[1]; if (PISTOL[w]) s('gr', nb[0] + .5, nb[1] + .06, .05); else if (w === 'schreck' || w === 'faust') s('gr', sx + .3, nb[1] + (w === 'faust' ? .05 : .02), sz - .01); else s('gr', sx + BUTT(w), nb[1] + .078, sz - .06); o[JN.gr + 1] += br; s('wd', 1, S(tm * 1.1 + hs * 20) * .006, S(tm * .8 + hs * 5) * .006); s('re', -.2, -.8, .9); s('le', .0, -1, -.25); }
  } else if (kind === 'hole') { // 참호: 발은 구덩이 바닥, 가슴을 앞턱에 붙이고 숙여 턱 너머로 낮게 겨눈다
    const a = PISTOL[w] ? .15 : .55, bo = H.pl && w !== 'ptrd' ? .5 : .375, nx = .1, ny = bo - .085 + HOLE_D; s('pel', nx - .405, ny - .254 + br * .5, 0); s('pu', .85, 1, 0); s('cu', 1, .45, 0); s('cf', .45 * C(a), -C(a), S(a)); s('hu', .55, 1, .16); s('hf', C(m.fire ? 0 : lk * .5), -.03, S(m.fire ? 0 : lk * .5)); s('rf', -.62, .12, .16); s('lf', -.36, .1, -.16); s('rd', .8, 0, .5);
    const sx = nx - S(a) * BODY.sh[1] * .8, sz = C(a) * BODY.sh[1]; if (PISTOL[w]) s('gr', nx + .5, ny + .08, .06); else s('gr', sx + BUTT(w), ny + .085 + br * .5, sz - .06); s('wd', 1, m.pit || 0, 0); s('re', .1, -1, .9); s('le', .3, -1, -.6);
  } else if (kind === 'window') { // 창턱에 총열을 얹고 한쪽 무릎을 낮춰 겨눈다. m.bore: 바닥에서 총열까지 높이
    const bo = m.bore + (H.pl && w !== 'ptrd' ? .17 : 0), P = PISTOL[w], a = P ? .1 : .62, py = bo - .54; s('pel', -.06, py, 0); s('pu', .06, 1, 0); s('cu', .38, 1, 0); s('cf', C(a), 0, S(a)); s('hu', .5, 1, .2); s('hf', C(m.fire ? 0 : lk * .5), -.05, S(m.fire ? 0 : lk * .5)); s('rf', -.4, .12, .15); s('rd', .35, -.92, .08); s('rp', .7, -1, .25); s('lf', .3, BODY.ankle, -.13); s('lp', .6, 1, -.1);
    const nx = -.05 + BODY.sh[0] * .355, sx = nx - S(a) * BODY.sh[1], sz = C(a) * BODY.sh[1]; if (P) s('gr', nx + .5, bo, .05); else s('gr', sx + BUTT(w), bo + br * .5, sz - .06); s('wd', 1, m.pit || 0, 0); s('re', -.2, -.8, .9); s('le', 0, -1, -.3);
  } else if (kind === 'wlie') { // 중상: 등을 대고 누워 배를 움켜쥐고 뒤척인다. m.wk 0..1 로 힘이 빠진다
    const e = 1 - .85 * (m.wk || 0), q = S(tm * 1.9 + hs * 9), q2 = S(tm * 1.15 + hs * 40), k = Math.max(0, S(tm * .8 + hs * 20)); s('pel', 0, .125, 0); s('pu', -1, .06 + .05 * k * e, 0); s('cu', -1, .1 + .22 * k * e, q2 * .07 * e); s('cf', .12, 1, q * .3 * e); s('hu', -1, .28 + .25 * k * e, 0); s('hf', .3, 1, q2 * .8 * e + .15);
    s('rf', .52 - q * .17 * e, BODY.ankle + .01, .13); s('rp', .3, 1, .25); s('rd', 1, .25, .3); s('lf', .8 + q2 * .07 * e, .085, -.17); s('lp', .1, 1, -.4); s('ld', .25, 1, -.5); s('rh', -.1 + q * .03 * e, .27, .06); s('lh', -.17, .275 + br, -.04 + q2 * .03 * e); s('re', .1, .1, 1); s('le', .1, .1, -1); s('w', 0, 0, 0); s('gr', .2, .1, .5);
  } else if (kind === 'wsit') { // 다리 총상: 주저앉아 허벅지를 누르고 몸을 앞뒤로 흔든다
    const e = 1 - .8 * (m.wk || 0), q = S(tm * 2.1 + hs * 9), q2 = S(tm * .9 + hs * 30), g = (m.wk || 0) * .25; s('pel', -.16, .125, 0); s('pu', -.12 - g, 1, 0); s('cu', .34 + q * .09 * e - g, 1, .05 * q2); s('cf', 1, 0, .12 * q2); s('hu', .35 + .3 * k01(q2) * e, 1, .12 * q2); s('hf', 1, -.35 + .5 * Math.max(0, q2) * e, .25 * q2); s('rf', .5, BODY.ankle, .14); s('rp', .25, 1, .2); s('rd', 1, .1, .2); s('lf', .66, .085, -.16); s('lp', .1, 1, -.5); s('ld', .35, 1, -.4); s('rh', .17, .33, .15); s('lh', .23, .33, .06); s('re', -.3, -.2, 1); s('le', -.1, -.2, -1); s('w', 0, 0, 0); s('gr', .2, .1, .6);
  } else if (kind === 'wcrawl') { // 다리를 못 쓰고 팔로 끌며 기어간다
    const q = S(m.ph * TAU), n = Math.max(0, q), n2 = Math.max(0, -q); s('pel', -.6, .115, q * .025); s('pu', 1, .04, q * .05); s('cu', 1, .22, q * -.08); s('cf', .24, -1, q * .1); s('hu', .75, .7, 0); s('hf', 1, -.05, q * .25); s('rf', -1.44, .08, .12); s('lf', -1.4, .08, -.17); s('rp', .1, -.1, 1); s('lp', .1, -.1, -1); s('rd', -.7, -.3, .5); s('ld', -.7, -.3, -.6); s('rh', .32 + q * .2, .05 + n * .07, .2); s('lh', .32 - q * .2, .05 + n2 * .07, -.2); s('re', -.4, .1, 1); s('le', -.4, .1, -1); s('w', 0, 0, 0); s('gr', 0, .1, .6);
  } else if (kind === 'wclutch') { // 경상: 무릎을 꿇고 다친 팔이나 허벅지를 누른다
    const q = S(tm * 2.4 + hs * 9), L = m.bd === 'leg'; s('pel', -.07, .42, 0); s('rf', -.43, .12, .13); s('rd', .35, -.92, .08); s('rp', .7, -1, .25); s('lf', .32, BODY.ankle, -.13); s('lp', .6, 1, -.1); s('pu', .12, 1, 0); s('cu', (L ? .62 : .4) + q * .05, 1, .06); s('cf', C(.3), 0, S(.3)); s('hu', .5, 1, .25); s('hf', 1, -.5, .45); if (PISTOL[w]) { s('gr', .26, .5, .2); s('wd', .7, -.7, 0); } else { s('gr', .16, .5, .24); s('wd', .8, -.42, -.35); } s('lh', ...(L ? [.13, .45, .14] : [.14 + q * .008, .73, .11])); s('le', .6, -.8, -.4); s('w', 1, 0, 1);
  } else if (kind === 'duck') { // 창턱 아래로 웅크린다
    s('pel', -.08, .36, 0); s('rf', -.43, .12, .13); s('rd', .35, -.92, .08); s('rp', .7, -1, .25); s('lf', .3, BODY.ankle, -.13); s('lp', .6, 1, -.1); s('pu', .15, 1, 0); s('cu', .55, 1, 0); s('cf', C(.25), 0, S(.25)); s('hu', .5, 1, 0); if (PISTOL[w]) { s('gr', .34, .62, .12); s('wd', .9, -.2, -.2); } else { s('gr', .2, .6, .17); s('wd', .84, .2, -.5); s('wu', -.1, 1, .15); }
  } else if (kind === 'prone' || kind === 'crawl') {
    const bi = H.pl ? 1 : 0, q = kind === 'crawl' ? S(m.ph * TAU) : 0, cr = kind === 'crawl'; s('pel', -.6, cr ? .15 : .125, q * .03); s('pu', 1, .03, q * .06); s('cu', 1, bi ? .24 : cr ? .2 : .34, q * -.06); s('cf', bi ? .24 : .34, -1, .0); s('hu', .62, .8, 0); s('hf', 1, cr ? .1 : 0, 0); const yk = lk * .5; if (!m.fire && !cr) s('hf', C(yk), 0, S(yk));
    s('rf', -1.42 + Math.max(0, q) * .24, .09, .27); s('lf', -1.42 + Math.max(0, -q) * .24, .09, -.24); s('rp', .1, .1, 1); s('lp', .1, .1, -1); s('rd', -.55, -.35, .75); s('ld', -.55, -.35, -.75);
    if (cr) { s('gr', .12 + q * .13, .16, .2); s('wd', .9, .08, -.45); s('re', -.6, -.5, .9); s('le', -.4, -.5, -.9); } else { s('gr', bi ? .19 : .2, (bi ? .238 : .31) + br * .4, .12); s('wd', 1, bi ? .0 : .004, 0); s('re', -.35, -1, .75); s('le', bi ? -.5 : .15, -1, bi ? -.9 : -.35); }
  } else if (kind === 'gunner') { s('pel', -.25, .17, 0); s('cu', .16, 1, 0); s('rf', .36, BODY.ankle, .36); s('lf', .36, BODY.ankle, -.36); s('rp', .3, 1, .7); s('lp', .3, 1, -.7); s('rd', 1, .1, .4); s('ld', 1, .1, -.4); s('rh', .22, .53, .06); s('lh', .22, .53, -.08); s('w', 0, 0, 0); s('hf', 1, .02, 0); s('gr', .1, .3, .4); }
  else if (kind === 'crew') { const L = clamp((tm0 - (m.act ?? -9)) / 2.2, 0, 1), k = S(Math.min(L, 1) * Math.PI); s('pel', -.1, .46, 0); s('rf', -.43, .12, .13); s('rd', .35, -.92, .08); s('rp', .7, -1, .25); s('lf', .33, BODY.ankle, -.13); s('lp', .6, 1, -.1); s('cu', .28 - k * .1, 1, k * .15); s('rh', .36 - k * .2, .62 - k * .28 + (L > .5 && L < 1 ? S((L - .5) * TAU) * .5 : 0), .16 + k * .2); s('lh', .42, .74, -.13); s('w', 0, 0, 0); s('gr', 0, .3, .4); }
  else if (kind === 'cross') { // 한 발씩 무릎을 높이 들어 줄 너머를 딛는다. 총은 세워 들고 왼손으로 줄을 누른다
    const ph = m.ph, st = .68, D = CROSS * st, q = S((ph + .16) * TAU), dn = Math.max(0, S(ph * TAU * 2 + 1)); for (const [f, d, z, q0] of [['rf', 'rd', 1, 0], ['lf', 'ld', -1, .5]]) { const p = (ph + q0) % 1; let x, y = BODY.ankle, pt = 0; if (p < st) x = D * (.55 - p / st); else { const t = (p - st) / (1 - st), e = smooth(.12, .88, t), u = Math.pow(S(Math.PI * t), .7) * smooth(.03, .15, m.sp); x = D * (.55 - 1 + e); y += .48 * u; pt = -.55 * u; } s(f, x, y, z * .13); s(d, C(pt), S(pt), z * .18); }
    s('rp', 1, .25, .3); s('lp', 1, .25, -.3); s('pel', .02, .85 - .02 * dn, q * .045); s('pu', .1, 1, 0); s('cu', .3 + .05 * dn, 1, q * .05); s('cf', C(.15), 0, S(.15)); s('hu', .55, 1, 0); s('hf', 1, -.75, q * .15); s('gr', .2, 1.1, .27); s('wd', .3, .95, -.12); s('wu', -.95, .3, 0); s('lh', .34, .84 - .08 * dn, -.32 + q * .04); s('le', -.4, -.5, -.9); s('w', 1, 0, 1);
  }
  else if (kind === 'cut' || kind === 'probe' || kind === 'charge') { // 엎드려 하는 일. 총은 옆에 뉘어 둔다
    s('pel', -.6, .125, 0); s('pu', 1, .03, 0); s('cu', 1, .36, 0); s('cf', .36, -1, 0); s('hu', .62, .8, 0); s('rf', -1.42, .09, .27); s('lf', -1.42, .09, -.24); s('rp', .1, .1, 1); s('lp', .1, .1, -1); s('rd', -.55, -.35, .75); s('ld', -.55, -.35, -.75); s('re', -.2, -.8, .9); s('le', -.2, -.8, -.9);
    const sd = kind === 'charge' ? -1 : 1; s('w', 0, 0, 1); down(.02, .46 * sd, sd);
    if (kind === 'cut') { const c = tm / 3.4 + hs * 7, k = Math.floor(c), u = c - k, e = smooth(.82, 1, u), at = i => [[.24, 0], [.34, .1], [.42, -.04], [.3, -.12]][i & 3], y = lerp(at(k)[0], at(k + 1)[0], e), z = lerp(at(k)[1], at(k + 1)[1], e), sq = smooth(.32, .56, u) * (1 - smooth(.62, .74, u)), w2 = lerp(.12, .045, sq), x = .24 + .05 * smooth(0, .25, u) * (1 - e) - .02 * smooth(.56, .6, u) * (1 - smooth(.6, .7, u)); s('rh', x, y, z + w2); s('lh', x, y, z - w2); s('hf', 1, (y - .36) * 1.4, z * 1.2); }
    else if (kind === 'probe') { const c = tm / 2.3 + hs * 7, k = Math.floor(c), u = c - k, tri = i => { const j = ((i % 8) + 8) % 8; return (j < 5 ? j : 8 - j) / 2 - 1; }, z = lerp(tri(k), tri(k + 1), smooth(.72, 1, u)), d = smooth(.2, .55, u) * (1 - smooth(.62, .8, u)) * .13; s('rh', .16 + d, .23 - d * .22, .12 + z * .1); s('lh', .33, .06 + .02 * k01(S(tm * 1.3)), -.24 + S(tm * .8) * .07); s('hf', 1, -.25, z * .3); m.pz = z; }
    else { const f = jobF(m, 14), g = (i) => { const p = (f * 4 + i) % 1, q = p < .5 ? p * 2 : 1 - smooth(0, 1, p * 2 - 1); return [.14 + 1.7 / 8 * q, .115 + (p < .5 ? 0 : S((p - .5) * TAU) * .06), 0]; }, a = g(0), b = g(.5); s('rh', a[0], a[1], .31); s('lh', b[0] + .02, b[1], .19); s('hf', 1, -.1, .18); s('le', .1, -1, -.6); }
  }
  else if (kind === 'probek' || kind === 'lay') { // 무릎 꿇고 하는 일
    s('w', 0, 0, 1); down(0, .5, 1); s('rf', -.45, .12, .13); s('rd', .35, -.92, .08); s('rp', .7, -1, .25); s('lf', .32, BODY.ankle, -.2); s('lp', .6, 1, -.35); s('re', -.4, -.7, .7); s('le', -.2, -.7, -.8);
    if (kind === 'probek') { const c = tm / 2.6 + hs * 7, k = Math.floor(c), u = c - k, tri = i => { const j = ((i % 8) + 8) % 8; return (j < 5 ? j : 8 - j) / 2 - 1; }, a = lerp(tri(k), tri(k + 1), smooth(.72, 1, u)) * .26, d = smooth(.2, .55, u) * (1 - smooth(.62, .8, u)) * .13 - .06, X = C(a) * .93, Z = S(a) * .93; s('pel', -.1, .455, 0); s('pu', .1, 1, 0); s('cu', .5 + d * .4, 1, 0); s('hu', .5, 1, 0); s('hf', 1, -.45, a); s('rh', .1 + X * d, .68 - .36 * d, .17 + Z * d); s('lh', .1 + X * (d + .27), .68 - .36 * (d + .27), .15 + Z * (d + .27)); }
    else { const f = jobF(m, 7), e = smooth(.05, .42, f), B = layBox(f), g = smooth(.46, .58, f), j = S(tm * 7) * .012 * g; s('pel', lerp(-.08, -.14, e), lerp(.455, .42, e), 0); s('pu', lerp(.05, .7, e), 1, 0); s('cu', lerp(.12, 1.9, e), 1, 0); s('hu', lerp(.2, .9, e), 1, 0); s('hf', 1, -.7, 0); s('rh', lerp(B[0] - .03, .33 + j, g), lerp(B[1] + .02, .2, g), lerp(.17, .06, g)); s('lh', lerp(B[0] - .03, .33, g), lerp(B[1] + .02, .19 + j, g), lerp(-.17, -.07, g)); }
  }
  else if (kind === 'push') { // 포를 밀거나 다리 끝을 든다. m.ht: 손이 닿을 곳 [앞, 높이, 옆, 바퀴를 미는가]
    const H = m.ht || [.4, .5, 0, 0], lo = clamp((.98 - H[1]) / .62, 0, 1), sp = clamp(m.sp / .5, 0, 1), p = m.ph * TAU, D = .17 * sp, bk = clamp(Math.abs(H[0]) > .05 ? Math.sign(H[0]) : 1, -1, 1); s('pel', -.1 * bk * lo - .12 * H[3] * bk, .86 - .2 * lo - Math.abs(S(p)) * .02 * sp, 0);
    s('rf', -.16 * H[3] + D * C(p) + .04, BODY.ankle + Math.max(0, S(p)) * .07 * sp, .14); s('lf', .1 - D * C(p), BODY.ankle + Math.max(0, -S(p)) * .07 * sp, -.14); s('rp', 1, .1, .25); s('lp', 1, .1, -.25); s('cu', (H[3] ? .5 : .35 + .5 * lo) * bk, 1, clamp(H[2], -.4, .4) * .55 * (.4 + lo)); s('pu', .1 * bk + .2 * lo * bk, 1, 0); s('hf', 1, -.1, 0); s('hu', .2, 1, 0);
    const g = H[3] ? .13 : .1, x = clamp(H[0], -.6, .6), z = clamp(H[2], -.55, .55); s('rh', x + (H[3] ? g * .4 : -g * Math.sign(z || 1)) , H[1] + (H[3] ? .1 : 0), z + (H[3] ? .08 : g * .3)); s('lh', x - (H[3] ? g : -g * Math.sign(z || 1)), H[1] - (H[3] ? .06 : 0), z - (H[3] ? .1 : g * .3)); s('re', -.4, -.6, .8); s('le', -.4, -.6, -.8); s('w', 0, 0, 0); s('gr', 0, .3, .4);
  }
  else if (kind === 'stab') { // 총검이나 개머리판, 야전삽으로 내지른다
    const t = clamp((tm0 - m.mle) / .9, 0, 1), bk = smooth(0, .28, t) * (1 - smooth(.28, .42, t)), go = smooth(.28, .42, t) * (1 - smooth(.6, 1, t)); s('pel', -.05 - .06 * bk + .16 * go, .86 - .06 * go, 0); s('rf', -.34, BODY.ankle + .03 * go, .15); s('lf', .26 + .24 * go, BODY.ankle, -.13); s('rd', .6, -.2, .6); s('cu', .16 - .14 * bk + .3 * go, 1, 0); const a = lerp(.7, .25, go) + .25 * bk; s('cf', C(a), 0, S(a)); s('hf', 1, -.1, 0); s('hu', .3, 1, .1);
    if (PISTOL[w]) { s('gr', .3 - .2 * bk + .45 * go, 1.2 + .35 * bk, .2); s('wd', .6, .8 * (bk + .2) - .5 * go, 0); } else if (SHORT[w]) { s('gr', .16 + .3 * go, 1.12 + .3 * bk, .16); s('wd', .4 + .3 * go, .7 - .9 * go, -.5); s('wu', -.4, .8, .2); } else { s('gr', .06 - .2 * bk + .5 * go, 1.08 + .06 * bk, .17); s('wd', 1, .06 - .04 * go, -.12); } s('re', -.6, -.6, .7); s('le', .1, -1, -.5);
  }
  else if (kind === 'throw') { const t = clamp((tm0 - m.thr) / 1.5, 0, 1), up = smooth(.05, .4, t), go = smooth(.5, .66, t), dn = smooth(.75, 1, t), a = lerp(.9 * up, -.5, go) * (1 - dn); s('pel', lerp(-.06, .08, go), .89, 0); s('rf', -.28, BODY.ankle + go * .04, .13); s('lf', .28, BODY.ankle, -.13); s('cu', lerp(-.12 * up, .34, go), 1, 0); s('cf', C(a), 0, S(a)); s('hf', 1, .12, 0); s('gr', .16, 1.02, -.16); s('wd', .8, .3, -.4); s('w', 0, 1, 1); const wx = [.2, 1.05, .22], bk = [-.45, 1.58, .32], fw = [.55, 1.62, .1], P = go > 0 ? V3.add(V3.mul(bk, 1 - go), V3.mul(fw, go)) : V3.add(V3.mul(wx, 1 - up), V3.mul(bk, up)); s('rh', lerp(P[0], .3, dn), lerp(P[1] + S(go * Math.PI) * .22, 1.0, dn), P[2]); s('re', -.3, -.2, 1); }
  else if (kind === 'cmdr') { // 해치 밖으로 상반신을 내민 전차장. 테두리를 짚고 둘러보다가 가끔 쌍안경을 든다
    const u = (tm / 17 + hs * 5) % 1, g = smooth(.55, .6, u) * (1 - smooth(.86, .91, u)), y = (S(tm * .31 + hs * 40) * .75 + S(tm * .13 + hs * 17) * .5) * (1 - g * .6); m.bino = g; s('pel', 0, .918, 0); s('rf', 0, BODY.ankle, .1); s('lf', .02, BODY.ankle, -.1); s('cu', .05 + g * .04, 1, 0); s('cf', C(y * .35), 0, S(y * .35)); s('hf', C(y), -.04, S(y)); const c = C(y * .7), q = S(y * .7), h = 1.6 + br;
    s('rh', lerp(.27, .2 * c - .06 * q, g), lerp(1.16, h, g), lerp(.21, .2 * q + .06 * c, g)); s('lh', lerp(.27, .2 * c + .06 * q, g), lerp(1.16, h, g), lerp(-.21, .2 * q - .06 * c, g)); s('re', -.3, -.6, 1); s('le', -.3, -.6, -1); s('w', 0, 0, 0); s('gr', .3, .8, .3); }
  else if (kind === 'surr') { s('pel', 0, .918, 0); s('rf', 0, BODY.ankle, .11); s('lf', .02, BODY.ankle, -.11); s('rh', .08, 1.82 + br, .33); s('lh', .08, 1.8 - br, -.33); s('re', -.1, -.2, 1); s('le', -.1, -.2, -1); s('w', 0, 0, 0); s('gr', .5, .1, .5); }
  else if (kind === 'ride') { s('pel', 0, .13, 0); s('cu', .06, 1, 0); s('rf', .47, -.24, .12); s('lf', .5, -.24, -.14); s('rp', .6, 1, .1); s('lp', .6, 1, -.1); s('gr', .22, .36, .1); s('wd', .25, .93, -.2); s('wu', -1, .2, 0); }
  else if (kind === 'ridek') { const k = S(tm * .7 + hs * 9) * .03; s('pel', -.1, .3, 0); s('pu', .1, 1, 0); s('cu', .24 + k, 1, k); s('rf', -.42, .09, .16); s('rd', .3, -.95, .1); s('rp', .8, -.5, .3); s('lf', .24, BODY.ankle, -.17); s('lp', .6, 1, -.2); s('w', 1, 0, 0); s('gr', .17, .62, .19); s('wd', .3, .9, -.25); s('wu', -1, .2, 0); s('lh', .44, .62 + k, -.24); s('le', -.1, -.8, -.6); } // 무릎을 꿇고 왼손으로 손잡이를 붙든다
  else if (kind === 'climb') { const p = tm * 5.2, q = S(p), u = Math.max(0, q), v = Math.max(0, -q); s('pel', -.1, .78, .03 * q); s('pu', .15, 1, 0); s('cu', .42, 1, .08 * q); s('hf', 1, .25, 0); s('rf', .12 + .1 * u, BODY.ankle + .38 * u, .14); s('lf', .12 + .1 * v, BODY.ankle + .38 * v, -.14); s('rp', 1, .2, .35); s('lp', 1, .2, -.35); s('rh', .46, 1.12 + .22 * v, .2); s('lh', .46, 1.12 + .22 * u, -.2); s('re', -.4, -.7, .7); s('le', -.4, -.7, -.7); s('w', 0, 0, 0); s('gr', 0, .3, .4); }
  else if (kind === 'jump') { s('pel', -.05, .84, 0); s('cu', .28, 1, 0); s('rf', .2, .2, .15); s('lf', -.16, .3, -.15); s('rp', 1, .2, .25); s('lp', 1, .1, -.25); s('w', 1, 0, 0); s('gr', .2, 1.0, .2); s('wd', .6, .5, -.4); s('lh', .1, 1.25, -.52); s('le', -.3, -.4, -1); }
  if (m.bd === 'leg' && (kind === 'walk' || kind === 'run')) { const q = Math.max(0, C((m.ph - .15) * TAU)); o[JN.pel + 1] -= .055 * q; o[JN.cu] += .06 * q; o[JN.cu + 2] -= .13 * q; } // 절뚝임: 다친 오른발을 디딜 때 가라앉고 반대로 기운다
  if (m.af && AIMK[kind]) { // 몸이 향한 쪽과 다른 표적을 겨눈다: 다리는 그대로 두고 상체와 총만 돌린다
    if (kind === 'cross') { s('w', 1, 1, 1); s('wu', 0, 1, 0); } const y = clamp(m.am, -1.95, 1.95), c = C(y), q = S(y), r = (k, X, Y, Z) => s(k, X * c - Z * q, Y, X * q + Z * c), mv = (kind === 'walk' || kind === 'run' || kind === 'cross') && !PISTOL[w] && w !== 'schreck' && w !== 'faust', a = PISTOL[w] ? .1 : mv ? .56 : .62, ln = kind === 'run' ? .19 : mv ? .14 : .1, l = Math.hypot(ln, 1), sx = BODY.sh[0] * ln / l - S(a) * BODY.sh[1], sz = C(a) * BODY.sh[1], px = o[0] + BODY.waist * o[3], ny = o[1] + BODY.waist + BODY.sh[0] / l;
    if (mv && H.pl && w !== 'ptrd') { // 기관총은 허리춤에 끼고 쏜다: 개머리판은 오른쪽 옆구리에, 두 손은 골반 위 높이에 둔다
      const bob = S(m.ph * TAU * 2 + .6), g = kind === 'run' ? 1 : .6; r('cu', ln + .05, 1, 0); r('cf', C(.42), 0, S(.42)); r('hf', 1, -.04, 0); r('hu', .16, 1, 0); r('gr', .17, o[1] + .16 + bob * .012 * g, .225); o[JN.gr] += o[0]; r('wd', 1, .035 + bob * .02 * g + S(tm * 6 + hs * 20) * .02, -.02 + S(tm * 4.3 + hs * 5) * .024); r('wu', 0, 1, .05); r('re', -.9, -.5, .55); r('le', .1, -1, -.35); return;
    }
    if (mv) { // 이동 사격: 개머리판은 어깨에 붙이고 고개는 조준선 위로 들어 앞을 본다. 총구는 걸음에 맞춰 흔들린다
      const bob = S(m.ph * TAU * 2 + .6); r('cu', ln, 1, 0); r('cf', C(a), 0, S(a)); r('hf', 1, -.05, 0); r('hu', .3, 1, .1); r('gr', sx + (BUTT(w) - .01), ny + .03 + bob * .008, sz - .05); o[JN.gr] += px; r('wd', 1, .01 + bob * .012 + S(tm * 6 + hs * 20) * .014, S(tm * 4.3 + hs * 5) * .016); r('wu', 0, 1, .06); r('re', -.25, -.9, .75); r('le', 0, -1, -.25); return;
    }
    r('cu', ln, 1, 0); r('cf', C(a), 0, S(a)); r('hf', 1, -.06, 0); r('hu', .4, 1, .2); if (PISTOL[w]) r('gr', .5, ny + .06, .05); else r('gr', sx + BUTT(w), ny + .078, sz - .06); o[JN.gr] += px; r('wd', 1, S(tm * 6 + hs * 20) * .012, S(tm * 4.3 + hs * 5) * .012); r('re', -.2, -.8, .9); r('le', 0, -1, -.25);
  }
}
// 손 동작 시간표: [시각 0..1, 손, 지점]. 지점은 총기 좌표, 'P' 는 허리 탄입대
const BOLT_UP = H => V3.add(H.ch, [0, .035, -.005]), BOLT_BK = H => V3.add(H.ch, [-.1, .035, -.005]);
function reloadKeys(H) {
  const c = H.ch, m = H.mag, a = V3.add; if (H.k) return H.k;
  if (H.ty === 'bolt') return H.k = { R: [[0, 0], [.07, c], [.11, BOLT_UP(H)], [.17, BOLT_BK(H)], [.32, 'P'], [.46, [.03, .15, .01]], [.54, [.03, .085, .01]], [.6, [.03, .12, .02]], [.68, BOLT_BK(H)], [.76, BOLT_UP(H)], [.8, c], [.92, 0]], L: [] };
  if (H.ty === 'belt') return H.k = { L: [[0, 0], [.1, [.08, .13, 0]], [.18, [-.04, .24, -.02]], [.36, [.06, -.1, -.3]], [.52, [.06, .1, -.07]], [.6, [.06, .1, -.02]], [.68, [-.04, .24, -.02]], [.76, [.08, .13, 0]], [.9, 0]], R: [[0, 0], [.76, 0], [.82, a(c, [.08, 0, 0])], [.87, a(c, [-.1, 0, 0])], [.95, 0]], prop: [.36, .6] };
  if (H.ty === 'pan') return H.k = { L: [[0, 0], [.12, [.09, .13, -.08]], [.22, [.04, .3, -.12]], [.4, 'P'], [.56, [.04, .3, -.1]], [.66, [.09, .13, -.08]], [.72, [.09, .13, -.08]], [.88, 0]], R: [[0, 0], [.74, 0], [.8, a(c, [.05, 0, 0])], [.86, a(c, [-.08, 0, 0])], [.94, 0]], prop: [.14, .67], gap: [.35, .45] };
  if (H.ty === 'rkt') return H.k = { L: [[0, 0]], R: [[0, 0], [.2, 'P'], [.6, [-.4, .1, .1]], [.8, [-.4, .1, .1]], [1, 0]] };
  const L = [[0, 0], [.12, m], [.16, m], [.25, a(m, [-.03, -.22, -.04])], [.42, 'P'], [.58, a(m, [-.02, -.18, -.03])], [.67, m], [.71, m]], R = [[0, 0]], ch = [[.79, a(c, [.02, 0, 0])], [.86, a(c, [-.07, 0, 0])], [.89, a(c, [.02, 0, 0])]]; if (H.side < 0) L.push(...ch, [.97, 0]); else { L.push([.82, 0]); R.push([.72, 0], ...ch, [.96, 0]); } return H.k = { L, R, prop: [.15, .69], gap: [.36, .46] };
}
const CYCLE = H => H.cy || (H.cy = [[0, 0], [.18, H.ch], [.28, BOLT_UP(H)], [.44, BOLT_BK(H)], [.62, BOLT_UP(H)], [.74, H.ch], [1, 0]]);
// 시간표에서 위치를 읽는다. home: 원래 쥐던 자리, pouch: 허리 위치 (모두 뿌리 좌표)
function handKey(K, t, home, pouch, W) { let i = 0; while (i < K.length - 1 && K[i + 1][0] <= t) i++; const g = k => k[1] === 0 ? home : k[1] === 'P' ? pouch : W(k[1]), a = K[i], b = K[i + 1] || a, u = b === a ? 0 : (t - a[0]) / (b[0] - a[0]), e = u * u * (3 - 2 * u), A = g(a), B = g(b); return [lerp(A[0], B[0], e), lerp(A[1], B[1], e), lerp(A[2], B[2], e)]; }

const v3 = (a, k) => { const i = JN[k]; return [a[i], a[i + 1], a[i + 2]]; };
const frm = (u, f) => { u = V3.norm(u); f = V3.norm(V3.sub(f, V3.mul(u, V3.dot(f, u)))); return [f, u, V3.cross(f, u)]; };
// 두 마디 역기구학: a 에서 b 로, pole 쪽으로 굽힌다. 닿지 않으면 끝점을 당긴다
function ik2(a, b, A, C, pole) { let d = V3.sub(b, a), D = Math.hypot(...d) || .001; const n = V3.mul(d, 1 / D); D = clamp(D, Math.abs(A - C) + .02, A + C - .004); const e = V3.add(a, V3.mul(n, D)), x = (A * A - C * C + D * D) / (2 * D), y = Math.sqrt(Math.max(0, A * A - x * x)); let p = V3.sub(pole, V3.mul(n, V3.dot(pole, n))); const l = Math.hypot(...p); p = l < 1e-4 ? [0, 1, 0] : V3.mul(p, 1 / l); return [V3.add(a, V3.add(V3.mul(n, x), V3.mul(p, y))), e]; }

class Man {
  constructor(id, x, y, a) { this.seed = hash2(id, 3, 7); this.id = id; this.x = x; this.y = y; this.a = a; this.vx = this.vy = 0; this.sp = 0; this.ph = this.seed; this.tm = -1; this.off = new Float32Array(JLEN); this.vel = new Float32Array(JLEN); this.tg = new Float32Array(JLEN); this.cur = new Float32Array(JLEN); this.pv = new Float32Array(JLEN); this.kind = null; this.fl = 0; this.lean = 0; this.sh = null; this.rel = null; this.thr = -99; this.am = null; this.af = 0; this.seen = 0; this.it = 0; this.parts = null; }
  // 자세 갱신. dt 초. w: 총기
  step(kind, x, y, a, dt, tm, w, lock) {
    const jump = !this.kind || this.tm < 0 || tm < this.tm - .01 || tm - this.tm > 1.2 || Math.hypot(x - this.x, y - this.y) > 6; this.tm = tm; this.w = w;
    if (jump) { this.x = x; this.y = y; this.a = a; this.vx = this.vy = 0; this.kind = kind; this.off.fill(0); this.vel.fill(0); this.fl = LOWK[kind] ? 1 : 0; this.rag = null; } else if (dt > 0) {
      const k = 1 - Math.exp(-dt * 9), ox = this.x, oy = this.y; this.x += (x - this.x) * k; this.y += (y - this.y) * k; const vx = (this.x - ox) / dt, vy = (this.y - oy) / dt, k2 = 1 - Math.exp(-dt * 7), ax = vx - this.vx, ay = vy - this.vy; this.vx += ax * k2; this.vy += ay * k2; this.sp = Math.hypot(this.vx, this.vy); this.lean = lerp(this.lean, clamp((ax * Math.cos(this.a) + ay * Math.sin(this.a)) * .12, -.16, .2), k2); const da = angDiff(this.a, a); this.a += da * (1 - Math.exp(-dt * (Math.abs(da) > 1.5 ? 5 : 7)));
      if (kind === 'cross' && this.sp > (this.kind === 'cross' ? 1.1 : .75)) kind = 'walk'; /* 뛰어와 줄 앞에서 아직 느려지는 중이면 걷거나 뛰는 자세로 둔다. 좁은 걸음으로 그리면 발이 헛돈다 */
      const d = Math.hypot(this.x - ox, this.y - oy); this.ph = (this.ph + d / (kind === 'crawl' ? .8 : kind === 'wcrawl' ? .55 : kind === 'cross' ? CROSS : gait(this.sp)[1])) % 1;
    }
    if (kind === 'cross' && this.cp != null) { const e = this.cp - this.ph; this.ph = (this.ph + (e - Math.round(e)) * (jump || this.kind !== 'cross' ? 1 : 1 - Math.exp(-dt * 2)) + 1) % 1; }
    if (lock) { this.x = x; this.y = y; this.a = a; }
    // 실제 속도에 맞는 보행으로 고친다
    if (kind === 'walk' || kind === 'run') kind = this.sp < .25 ? 'stand' : this.sp > (this.kind === 'run' ? 1.95 : 2.2) ? 'run' : 'walk'; else if (kind === 'crawl' && this.sp < .12) kind = 'prone';
    const af = this.am !== null && AIMK[kind] ? 1 : 0;
    if (kind !== this.kind || af !== this.af) { const oa = this.af; this.af = af; poseAt(this.tg, kind, this, tm); const c = this.cur; for (let i = 0; i < JLEN; i++) { this.off[i] = c[i] - this.tg[i]; const q = i >= 3 && i < 18 ? 1.2 : 4; this.vel[i] = clamp(this.vel[i] * .5, -q, q); } const LO = { prone: 1, crawl: 1, cut: 1, probe: 1, charge: 1, wcrawl: 1, wlie: 2, wsit: 3 }, big = LO[kind] !== LO[this.kind]; this.om = big ? 4.6 : af && !oa ? 20 : 8; this.kind = kind; } else poseAt(this.tg, kind, this, tm);
    const w0 = this.om || 8, e = Math.exp(-w0 * dt), o = this.off, v = this.vel, c = this.cur, g = this.tg; for (let i = 0; i < JLEN; i++) { const q = v[i] + w0 * o[i]; const n = (o[i] + q * dt) * e; v[i] = (v[i] - w0 * q * dt) * e; o[i] = n; c[i] = g[i] + n; }
    for (const k of [3, 6]) { const l = Math.hypot(c[k], c[k + 1], c[k + 2]); if (l < .55) { const m = Math.hypot(g[k], g[k + 1], g[k + 2]) || 1; for (let i = k; i < k + 3; i++) c[i] = lerp(g[i] / m, c[i], l / .55); } } // 등뼈 방향이 뒤집히지 않게
    const pr = LOWK[kind] || kind === 'wcrawl' ? 1 : 0; this.fl += (pr - this.fl) * (1 - Math.exp(-dt * 5));
  }
  hit(dx, dy, p) { const c = Math.cos(this.a), s = Math.sin(this.a), f = (dx * c + dy * s) * p, r = (-dx * s + dy * c) * p; for (const [k, m] of [['cu', 1.7], ['pel', .7], ['hu', 1.3]]) { this.vel[JN[k]] += f * m; this.vel[JN[k] + 2] += r * m; } this.vel[JN.pel + 1] -= p * .9; }
  // 관절 위치 (뿌리 좌표). gy(x,z): 발밑 지면 높이차
  joints(gy) {
    const o = this.cur, tm = this.tm, J = {}, A = V3.add, M = V3.mul, w = this.w, H = HOLD[w]; let pel = v3(o, 'pel'), pu = V3.norm(v3(o, 'pu')), cu = v3(o, 'cu'), hold = o[JN.w + 2] > .3; cu[0] += this.lean * (1 - this.fl); const cf0 = v3(o, 'cf');
    // 사격 반동
    let bk = 0, cl = 0; if (this.sh && H) { const [t0, n, gap] = this.sh, big = gap > .3 || n < 2; for (let i = Math.max(0, Math.min(n, Math.ceil((tm - t0) / gap)) - 5); i < n; i++) { const d = tm - t0 - i * gap; if (d < 0 || d > 1) continue; bk += Math.exp(-d * 22) * (big ? .045 : .014); cl += (Math.exp(-d * 8) - Math.exp(-d * 40)) * (big ? .13 : .022); } cu[0] -= bk * 1.4 * (1 - this.fl); }
    const cr = frm(cu, cf0), pw = pu, pf = frm(pw, V3.add(M(cf0, .5), [this.fl > .5 ? 0 : .5, this.fl > .5 ? -.5 : 0, 0])), ws = A(pel, M(pw, BODY.waist)), nb = A(ws, M(cr[1], BODY.neck)), sh = z => A(ws, A(M(cr[1], BODY.sh[0]), M(cr[2], z * BODY.sh[1])));
    J.pel = pel; J.pF = pf; J.ws = ws; J.cF = cr; J.nb = nb; J.hF = frm(v3(o, 'hu'), v3(o, 'hf')); const sR = sh(1), sL = sh(-1);
    // 총
    let gr = v3(o, 'gr'), wd = V3.norm(v3(o, 'wd')), wu = v3(o, 'wu'), rl = -1, cy = -1; if (H) { if (this.rel && tm >= this.rel[0] && tm < this.rel[1]) rl = (tm - this.rel[0]) / (this.rel[1] - this.rel[0]); else if (H.ty === 'bolt' && this.sh) { const d = tm - this.sh[0]; if (d > .28 && d < 1.4) cy = (d - .28) / 1.12; }
      const e = rl >= 0 ? smooth(0, .1, rl) * (1 - smooth(.9, 1, rl)) : 0, p = 1 - this.fl * .75; if (e > 0) { gr = A(gr, [-.09 * e * p, -.17 * e * p, .02 * e]); wd = V3.norm(A(wd, [0, (H.ty === 'belt' ? -.05 : .28) * e * p, -.16 * e * p])); wu = A(wu, [0, 0, (H.side < 0 ? .5 : -.35) * e]); } if (cy >= 0) { const q = Math.sin(cy * Math.PI); wu = A(wu, [0, 0, -.22 * q]); gr = A(gr, [0, -.012 * q, 0]); } if (bk || cl) { gr = A(gr, M(wd, -bk)); wd = V3.norm(A(wd, [0, cl, 0])); } }
    const zz = V3.norm(V3.cross(wd, wu)), uu = V3.cross(zz, wd), W = p => A(gr, A(M(wd, p[0]), A(M(uu, p[1]), M(zz, p[2])))); J.gr = gr; J.wF = [wd, uu, zz]; J.hold = hold && !!H; let rh = v3(o, 'rh'), lh = v3(o, 'lh'); const aR = clamp(o[JN.w], 0, 1), aL = clamp(o[JN.w + 1], 0, 1);
    if (H) { let hr = W([-.03, -.045, .012]); const pl = H.pl && this.fl > .5; const ht = pl ? H.pl : H.pl && this.af && w !== 'ptrd' ? [.2, H.l[1] - .03, 0] : H.l, hd = tm - (this.hT ?? -9), hq = this.hW === w && this.hG && hd >= 0 && hd < .6 ? 1 - Math.exp(-hd * 12) : 1; this.hG = hq < 1 ? this.hG.map((v, i) => lerp(v, ht[i], hq)) : ht; this.hT = tm; this.hW = w; let hl = W(this.hG); // 기관총을 들고 쏠 때는 몸통 앞쪽을 받친다. 쥐는 자리가 바뀌면 손이 총을 따라 미끄러져 옮겨 간다
      if (rl >= 0) { const K = reloadKeys(H), pr = A(pel, A(M(pf[0], .14), A(M(pw, .1), M(pf[2], .1)))), pL = A(pel, A(M(pf[0], .14), A(M(pw, .1), M(pf[2], -.1)))); if (K.R && K.R.length) hr = handKey(K.R, rl, hr, pr, W); if (K.L && K.L.length) hl = handKey(K.L, rl, hl, pL, W); if (K.prop && rl > K.prop[0] && rl < K.prop[1]) { J.nm = 1; if (!K.gap || rl < K.gap[0] || rl > K.gap[1]) J.prop = hl; } } else if (cy >= 0) hr = handKey(CYCLE(H), cy, hr, hr, W); rh = [lerp(rh[0], hr[0], aR), lerp(rh[1], hr[1], aR), lerp(rh[2], hr[2], aR)]; lh = [lerp(lh[0], hl[0], aL), lerp(lh[1], hl[1], aL), lerp(lh[2], hl[2], aL)]; }
    J.sR = sR; J.sL = sL;[J.eR, J.wR] = ik2(sR, rh, BODY.uarm, BODY.farm, v3(o, 're'));[J.eL, J.wL] = ik2(sL, lh, BODY.uarm, BODY.farm, v3(o, 'le')); J.hR = A(pel, M(pf[2], BODY.hip)); J.hL = A(pel, M(pf[2], -BODY.hip)); let rf = v3(o, 'rf'), lf = v3(o, 'lf'); if (gy) { rf[1] += gy(rf[0], rf[2]); lf[1] += gy(lf[0], lf[2]); }
    [J.kR, J.aR] = ik2(J.hR, rf, BODY.thigh, BODY.shin, v3(o, 'rp'));[J.kL, J.aL] = ik2(J.hL, lf, BODY.thigh, BODY.shin, v3(o, 'lp')); J.rd = v3(o, 'rd'); J.ld = v3(o, 'ld'); if (JOBT[this.kind]) J.tool = JOBT[this.kind](J, this); return J;
  }
}
// 일하는 손에 맞춰 도구를 놓는다. 손목에서 팔이 뻗은 쪽으로 6cm 가 쥐는 자리다
const PALM = (e, w) => V3.add(w, V3.mul(V3.norm(V3.sub(w, e)), .06)), STICK = (k, o, d) => { d = V3.norm(d); const r = V3.norm(V3.cross(d, [0, 1, 0])); return [k, o, [d, V3.cross(r, d), r]]; };
const JOBT = {
  cut(J) { const a = PALM(J.eR, J.wR), b = PALM(J.eL, J.wL), p = V3.add(V3.mul(V3.add(a, b), .5), [.23, .03, 0]); return [STICK('cutR', p, V3.sub(p, a)), STICK('cutL', p, V3.sub(p, b))]; },
  probe(J, m) { return [STICK('rod', PALM(J.eR, J.wR), [.97, -.2, (m.pz || 0) * .24])]; },
  probek(J) { const a = PALM(J.eR, J.wR), b = PALM(J.eL, J.wL); return [STICK('pole', a, V3.sub(b, a))]; },
  charge(J, m) { return [STICK('tube', [tubeX(jobF(m, 14)), .1, .26], [1, 0, 0])]; },
  lay(J, m) { const f = jobF(m, 7), B = layBox(f), q = V3.mul(V3.add(J.wR, J.wL), .5); return [STICK('box', f < .44 ? [q[0] + .05, Math.max(.075, q[1] - .02), q[2]] : B, [1, 0, 0])]; },
};
// ---- 래그돌: 입자 16개(+총 2개), 거리 구속, 관절 범위, 버티는 힘 (Verlet)
const RN = ['pel', 'nb', 'hd', 'sR', 'sL', 'eR', 'eL', 'wR', 'wL', 'hR', 'hL', 'kR', 'kL', 'aR', 'aL', 'ws'], RR = [.11, .1, .1, .07, .07, .05, .05, .045, .045, .1, .1, .06, .06, .06, .06, .11, .03, .03];
const RW = [.5, .6, 1, .8, .8, 2.5, 2.5, 4, 4, .6, .6, 1.2, 1.2, 2.5, 2.5, .5, 3, 3]; // 무게의 역수: 몸통은 무겁고 손발은 가볍다
const RC = (() => { const s = BODY.sh[1], h = BODY.hip, d = Math.hypot; return [[0, 15, BODY.waist], [15, 1, BODY.neck], [1, 2, .17], [3, 4, 2 * s], [1, 3, d(s, BODY.neck - BODY.sh[0])], [1, 4, d(s, BODY.neck - BODY.sh[0])], [15, 3, d(s, BODY.sh[0])], [15, 4, d(s, BODY.sh[0])], [9, 10, 2 * h], [0, 9, h], [0, 10, h], [15, 9, d(h, BODY.waist)], [15, 10, d(h, BODY.waist)], [3, 5, BODY.uarm], [4, 6, BODY.uarm], [5, 7, BODY.farm], [6, 8, BODY.farm], [9, 11, BODY.thigh], [10, 12, BODY.thigh], [11, 13, BODY.shin], [12, 14, BODY.shin]]; })();
const RM = [[2, 3, .19], [2, 4, .19], [11, 12, .13], [13, 14, .13], [11, 14, .12], [12, 13, .12], [9, 13, .3], [10, 14, .3], [1, 11, .3], [1, 12, .3], [3, 7, .2], [4, 8, .2], [7, 15, .17], [8, 15, .17], [5, 15, .16], [6, 15, .16], [7, 0, .16], [8, 0, .16], [7, 8, .08], [11, 10, .412], [12, 9, .412], [5, 4, .285], [6, 3, .285]], RX = [[11, 10, .564], [12, 9, .564]]; // 최소 거리와 최대 거리
const RB = [[0, 1], [1, 2], [3, 5], [4, 6], [5, 7], [6, 8], [9, 11], [10, 12], [11, 13], [12, 14]]; // 나무에 걸리는 마디
class Rag {
  // P: 관절 세계좌표, H(x,z): 지면 높이. o: { vel(i,p) 처음 속도, gun 총의 두 점, wu 총의 위쪽, hit [부위, 방향, 세기], way 쓰러지는 꼴, seed, col 둘레의 물체 }
  constructor(P, H, o) {
    this.H = H; this.col = o.col; this.p = RN.map(n => P[n].slice()); this.t = this.acc = this.done = this.rest = 0; const s = o.seed, g = o.gun, h = o.hit; if (g) this.p.push(g[0].slice(), g[1].slice());
    const p = this.p, hp = h && p[h[0]]; this.q = p.map((a, i) => { const v = o.vel(i < 16 ? i : 7, a); let x = v[0], y = v[1], z = v[2]; if (h) { const k = h[2] * (Math.exp(-((Math.hypot(a[0] - hp[0], a[1] - hp[1], a[2] - hp[2]) / .32) ** 2)) + (i < 5 || i === 15 ? .22 : 0)); x += h[1][0] * k; y += h[1][1] * k; z += h[1][2] * k; } return [a[0] - x / 60, a[1] - y / 60, a[2] - z / 60]; });
    this.h = new Float32Array(p.length); this.on = new Uint8Array(p.length); this.out = new Uint8Array(p.length); this.gl = g ? Math.hypot(...V3.sub(g[1], g[0])) : 0; this.wu = o.wu || [0, 1, 0]; this.gs = 0;
    // 버티는 힘. leg: 다리가 풀리는 데 걸리는 시간(초), arm: 팔을 쓰는 시간, grab: 움켜쥐는 부위(-1 없음, -2 앞을 짚음), curl: 앞으로 웅크림, drop: 총을 놓는 순간
    const w = o.way || 'limp', b = h ? h[0] : 0, r = 1 + (s - .5) * .7; let leg = [0, 0], arm = 0, grab = -1, curl = 0, drop = .15 + s * .3;
    if (w === 'head') { leg = [.07, .07]; drop = .05 + s * .12; } else if (w === 'leg') { const q = b === 9 || b === 11 || b === 13; leg = q ? [.05, .75 * r] : [.75 * r, .05]; arm = 1; grab = b < 11 ? b : q ? 11 : 12; curl = .5; drop = .25; }
    else if (w === 'run') { leg = [.1 + s * .15, .25 - s * .15]; arm = .7; grab = -2; drop = .15 + s * .2; } else if (w === 'fold') { leg = [1.05 * r, .95 * r]; arm = 1.3; grab = b === 0 || b > 8 ? 0 : 15; curl = 1; drop = .35 + s * .4; } else if (w === 'back') { leg = [.65 * r, .75 * r]; arm = .8; grab = s < .6 ? 15 : -1; drop = .2 + s * .3; } else if (w === 'faint') { arm = .5; drop = 0; }
    this.bal = { fold: .1, back: .045, leg: .05 }[w] || 0; this.leg = leg; this.arm = arm; this.grab = grab; this.curl = curl; this.drop = s > .86 && w !== 'head' && w !== 'limp' ? 99 : drop; const D = (a, c) => Math.hypot(p[a][0] - p[c][0], p[a][1] - p[c][1], p[a][2] - p[c][2]); this.L = [D(9, 13), D(10, 14)]; this.G = g ? [D(7, 16), D(7, 17), D(8, 16), D(8, 17)] : null;
  }
  // 두 점 사이 거리. md: 0 고정, 1 이보다 가까워지지 않는다, 2 이보다 멀어지지 않는다
  ds(a, b, L, md) { const A = this.p[a], B = this.p[b], x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], D = Math.sqrt(x * x + y * y + z * z) || .001; if (md === 1 && D >= L || md === 2 && D <= L) return; const k = (D - L) / D / (RW[a] + RW[b]), i = k * RW[a], j = k * RW[b]; A[0] += x * i; A[1] += y * i; A[2] += z * i; B[0] -= x * j; B[1] -= y * j; B[2] -= z * j; }
  // b 가 a 에서 n 방향으로 lo..hi 안에 있게 한다
  lm(a, b, n, lo, hi, s = 1, w = .5) { const A = this.p[a], B = this.p[b], d = ((B[0] - A[0]) * n[0] + (B[1] - A[1]) * n[1] + (B[2] - A[2]) * n[2]) * s, e = d < lo ? Math.min(lo - d, .05) : d > hi ? Math.max(hi - d, -.05) : 0; if (!e) return; const k = e * s * w / (RW[a] + RW[b]), i = k * RW[a], j = k * RW[b]; A[0] -= n[0] * i; A[1] -= n[1] * i; A[2] -= n[2] * i; B[0] += n[0] * j; B[1] += n[1] * j; B[2] += n[2] * j; }
  frame(a, b, r, l) { const p = this.p, u = V3.norm(V3.sub(p[b], p[a])), d = V3.sub(p[r], p[l]), R = V3.norm(V3.sub(d, V3.mul(u, V3.dot(d, u)))); return [V3.cross(u, R), u, R]; }
  // 관절이 돌아가는 범위
  limits() {
    const p = this.p, B = this.frame(0, 15, 9, 10), C = this.frame(15, 1, 3, 4);
    this.lm(15, 1, B[0], -.12, .28, 1, .8); this.lm(15, 1, B[2], -.14, .14, 1, .8); this.lm(15, 1, B[1], .2, 1, 1, .8); this.lm(0, 15, C[1], .08, 1, 1, .8); this.lm(4, 3, B[0], -.18, .18, 1, .9); this.lm(4, 3, B[2], .25, 1, 1, .9); this.lm(10, 9, C[2], .12, 1, 1, .9); this.lm(10, 9, C[0], -.09, .09, 1, .9); // 허리: 뒤로 20도, 앞으로 50도, 비틀림 35도
    this.lm(1, 2, C[0], -.08, .12); this.lm(1, 2, C[2], -.08, .08); this.lm(1, 2, C[1], .09, 1); // 목
    for (const s of [1, -1]) {
      const o = s > 0 ? 0 : 1, h = 9 + o, k = 11 + o, a = 13 + o, sh = 3 + o, e = 5 + o, w = 7 + o;
      this.lm(h, k, B[0], -.13, 1); // 엉덩이. 옆으로 벌어지는 범위는 반대쪽 관절과의 거리(RM, RX)로 잡는다
      let L = V3.sub(p[a], p[h]), l = Math.hypot(...L) || .001, q = V3.mul(V3.cross(B[2], L), 1 / l), m = Math.hypot(...q); if (m > .1) { q = V3.mul(q, 1 / m); const g = .5 * smooth(.1, .3, m); this.lm(h, k, q, .012, 1, 1, g); this.lm(a, k, q, .012, 1, 1, g); this.lm(h, k, V3.mul(V3.cross(L, q), 1 / l), -.16, .16); } // 무릎은 앞으로만 굽는다
      this.lm(sh, e, C[0], -.17, 1); // 어깨
      L = V3.sub(p[w], p[sh]); l = Math.hypot(...L) || .001; const u = V3.dot(L, C[1]) / l, f = V3.dot(L, C[0]) / l; q = V3.add(V3.sub(V3.mul(C[0], u), V3.mul(C[1], f)), V3.mul(C[2], .5 * s)); q = V3.sub(q, V3.mul(L, V3.dot(q, L) / (l * l))); m = Math.hypot(...q); if (m > .3) { q = V3.mul(q, 1 / m); const g = .5 * smooth(.3, .6, m); this.lm(sh, e, q, .008, 1, 1, g); this.lm(w, e, q, .008, 1, 1, g); } // 팔꿈치는 젖혀지지 않는다
    }
    return [B, C];
  }
  // 힘을 주는 근육: 목표로 당기되 몸통이 그만큼 되밀린다
  pull(i, x, y, z, k, by) { const P = this.p[i], B = this.p[by], dx = (x - P[0]) * k, dy = (y - P[1]) * k, dz = (z - P[2]) * k, l = Math.sqrt(dx * dx + dy * dy + dz * dz), m = l > .02 ? .02 / l : 1, r = m * RW[by] / RW[i]; P[0] += dx * m; P[1] += dy * m; P[2] += dz * m; B[0] -= dx * r; B[1] -= dy * r; B[2] -= dz * r; }
  sub() {
    const p = this.p, q = this.q, n = p.length, t = this.t, H = this.H, C = this.col, dm = t > 2.5 ? .95 : this.lie ? .965 : .994;
    for (let i = 0; i < n; i++) { const a = p[i], b = q[i]; for (let k = 0; k < 3; k++) { const v = clamp((a[k] - b[k]) * dm, -.2, .2); b[k] = a[k]; a[k] += v; } a[1] -= 9.8 / 3600; this.h[i] = (C && C.floor ? C.floor(this, i, H) : H(a[0], a[2])) + RR[i]; this.on[i] = 0; }
    const F = this.limits(), Bf = F[0], Cf = F[1], ar = this.arm > t ? 1 - t / this.arm : 0;
    if (this.curl && t < 1) { const a = this.curl * .0011 * (1 - t); for (let k = 0; k < 3; k++) { p[1][k] += Bf[0][k] * a; p[2][k] += Bf[0][k] * a; p[0][k] -= Bf[0][k] * a * .8; } }
    if (ar > 0 && this.grab !== -1) for (const s of [0, 1]) { if (n > 16 && t < this.drop && s === 0) continue; const w = 7 + s; if (this.grab === -2) { const S = p[3 + s]; this.pull(w, S[0] + Cf[0][0] * .42, S[1] + Cf[0][1] * .42 - .22, S[2] + Cf[0][2] * .42, .1 * ar, 15); } else { const G = p[this.grab], o = this.grab > 8 ? .08 : .15, z = s ? -.05 : .05; this.pull(w, G[0] + Bf[0][0] * o + Bf[2][0] * z, G[1] + Bf[0][1] * o + Bf[2][1] * z, G[2] + Bf[0][2] * o + Bf[2][2] * z, .09 * ar, 15); } }
    const lg = Math.max(this.leg[0], this.leg[1]); if (this.bal && t < lg) { // 다리에 힘이 남은 동안은 균형을 잡으려 한다
      const k = this.bal * (1 - (t / lg) ** 2), a = p[13], b = p[14], w = this.leg[0] / (this.leg[0] + this.leg[1]), fx = a[0] * w + b[0] * (1 - w), fz = a[2] * w + b[2] * (1 - w), P = p[0], N = p[1], f = this.curl * .16 * Math.min(1, t * 2.5);
      for (const i of [0, 9, 10, 15]) { const x = clamp((fx - P[0]) * k, -.012, .012), z = clamp((fz - P[2]) * k, -.012, .012); p[i][0] += x; p[i][2] += z; }
      const x = clamp((P[0] + Bf[0][0] * f - N[0]) * k * 1.3, -.016, .016), z = clamp((P[2] + Bf[0][2] * f - N[2]) * k * 1.3, -.016, .016); for (const i of [1, 2, 3, 4]) { p[i][0] += x; p[i][2] += z; }
    }
    for (let it = 0; it < 9; it++) {
      if (it & 1) this.limits();
      for (const r of RM) this.ds(r[0], r[1], r[2], 1); for (const r of RX) this.ds(r[0], r[1], r[2], 2);
      for (const s of [0, 1]) if (t < this.leg[s]) { const u = t / this.leg[s]; this.ds(9 + s, 13 + s, this.L[s] * (1 - .7 * u * u), 1); } // 무릎이 차츰 풀린다
      if (n > 16 && t < this.drop) { const G = this.G; this.ds(7, 16, G[0]); this.ds(7, 17, G[1]); if (t < this.drop * .6) { this.ds(8, 16, G[2]); this.ds(8, 17, G[3]); } }
      for (const r of RC) this.ds(r[0], r[1], r[2]); if (n > 16) this.ds(16, 17, this.gl);
      if (C) C.push(this);
      for (let i = 0; i < n; i++) if (p[i][1] < this.h[i]) { p[i][1] = this.h[i]; this.on[i] = 1; }
    }
    let mv = 0; for (let i = 0; i < n; i++) { // 땅과의 마찰. 거의 멈춘 것은 그 자리에 붙는다
      const a = p[i], b = q[i]; if (this.on[i]) { if (b[1] < a[1]) b[1] = a[1]; const vx = a[0] - b[0], vz = a[2] - b[2], pl = (i === 13 || i === 14) && t < this.leg[i - 13], f = pl || Math.abs(vx) + Math.abs(vz) < .003 ? 1 : i > 15 ? .3 : .22; b[0] += vx * f; b[2] += vz * f; if (f === 1 && !pl) { a[0] = b[0]; a[2] = b[2]; } }
      if (i < 16) mv = Math.max(mv, Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]));
    }
    // 관절 제한이 헛힘을 보태지 못하게 한다: 몸이 가진 에너지(움직임 + 높이)는 근육이 풀린 뒤로 늘지 않는다
    let ke = 0, pe = 0; for (let i = 0; i < 16; i++) { const a = p[i], b = q[i], x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], m = 1 / RW[i]; ke += m * (x * x + y * y + z * z) * 1800; pe += m * a[1] * 9.8; }
    const cap = (this.E ?? 1e9) + (t < Math.max(...this.leg, this.arm) ? .25 : 0); if (ke + pe > cap && ke > 1e-9) { const s = Math.sqrt(Math.max(0, cap - pe) / ke); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[i][k] = p[i][k] - (p[i][k] - q[i][k]) * s; ke = Math.max(0, cap - pe); mv *= s; } this.E = ke + pe; this.lie = this.on[0] || this.on[15] || this.on[9] || this.on[10];
    if (n > 16 && t > this.drop && this.on[16] + this.on[17]) this.gs = Math.min(1, this.gs + .06);
    if (t > 2 && this.lie) { const f = 1 - smooth(2, 3, t); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i][k] = q[i][k] + (p[i][k] - q[i][k]) * f; mv *= f; } // 누운 몸은 서서히 멎는다
    this.t += 1 / 60; this.rest = mv < .004 ? this.rest + 1 : 0; if (this.t > 1 && this.rest > 14 || this.t > 6) this.done = 1;
  }
  wake(H, col) { this.H = H; this.col = col; this.q = this.p.map(p => p.slice()); this.t = .5; this.leg = [0, 0]; this.arm = this.curl = 0; this.lie = 0; this.acc = this.done = this.rest = 0; this.E = 1e9; this.out.fill(0); } // 바닥이 바뀌면 다시 떨어진다
  step(dt) { if (this.done) return; this.acc = Math.min(this.acc + dt, .25); while (this.acc >= 1 / 60 && !this.done) { this.acc -= 1 / 60; this.sub(); } }
  joints() {
    const p = this.p, J = {}, S = V3.sub, A = V3.add, M = V3.mul; RN.forEach((n, i) => J[n] = p[i]); J.cF = this.frame(15, 1, 3, 4); J.pF = this.frame(0, 15, 9, 10); J.hF = frm(S(J.hd, J.nb), J.cF[0]);
    for (const s of [0, 1]) { // 발은 무릎이 굽는 쪽을 향하고, 땅에 눌리면 발목이 펴진다
      const h = p[9 + s], k = p[11 + s], a = p[13 + s], sh = V3.norm(S(a, k)), m = S(k, M(A(h, a), .5)), l = Math.hypot(...m); let d = V3.norm(A(M(J.pF[0], .1), A(M(J.pF[2], s ? -.035 : .035), M(m, Math.min(1, l * 3) / (l || 1) * .12)))); d = V3.norm(A(d, M(sh, .35 - V3.dot(d, sh)))); const lo = -(a[1] - this.h[13 + s] + RR[13] - .035) / .2; if (d[1] < lo) { d = V3.norm(A(d, M(sh, 1.6))); if (d[1] < lo) { const g = Math.hypot(d[0], d[2]) || 1, y = Math.max(lo, -.95), c = Math.sqrt(1 - Math.min(1, y * y)) / g; d = [d[0] * c, y, d[2] * c]; } } J[s ? 'ld' : 'rd'] = d;
    }
    if (this.gl) { const d = V3.norm(S(p[17], p[16])), z = V3.norm([-d[2], .02, d[0]]), sd = V3.dot(this.wu, z) < 0 ? -1 : 1, u0 = V3.add(M(this.wu, 1 - this.gs), M(z, this.gs * sd)), r = V3.norm(V3.cross(d, u0)); J.gr = p[16]; J.wF = [d, V3.cross(r, d), r]; J.hold = 1; } return J;
  }
}
// 쓰러지는 병사 둘레의 물체. 벽과 창틀, 나무, 차체와 포
class RagCol {
  constructor() { this.box = []; this.tree = []; this.b = null; this.in = null; this.g = 0; this.w = null; }
  local(p) { const b = this.b, c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), x = p[0] - b.x, y = p[2] - b.y; return [x * c + y * s, y * c - x * s]; }
  // 입자 밑의 바닥: 건물 안이면 마루, 창밖으로 나갔으면 땅
  floor(r, i, H) { const p = r.p[i]; return this.in !== null && !r.out[i] ? this.in : this.ground ? this.ground(p[0], p[2]) : H(p[0], p[2]); }
  push(r) {
    const p = r.p, q = r.q, n = p.length, mv = (i, x, y, z) => { const a = p[i], b = q[i]; a[0] += x; a[1] += y; a[2] += z; b[0] += x * .9; b[1] += y * .9; b[2] += z * .9; };
    if (this.b) { const b = this.b, X = b.w * CELL / 2 - .7, Z = b.h * CELL / 2 - .7, c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
      for (let i = 0; i < n; i++) { const R = i > 15 ? .04 : RR[i], l = this.local(p[i]); let dx = 0, dz = 0;
        if (this.in !== null && !r.out[i]) { // 안쪽: 네 벽. 창이 있으면 창턱에 걸친다
          for (let sd = 0; sd < 4; sd++) { const ax = sd & 1, sg = sd < 2 ? 1 : -1, d = l[ax] * sg - (ax ? Z : X), al = l[1 - ax]; if (d < -.17 - R) continue; const y = p[i][1] - this.g, w = this.w.find(w => w.s === sd && Math.abs(al - w.p) < w.w / 2 && y > w.cy - w.h / 2 - .2 && y < w.cy + w.h / 2);
            if (w) { const e = w.cy - w.h / 2 + .04 + R - y; if (e > 0) { mv(i, 0, e, 0); r.on[i] = 1; } if (d > .2 + R) r.out[i] = 1; continue; } const e = -(d + .17 + R) * sg; ax ? dz = e : dx = e; }
        } else { const ex = X + .19 + R - Math.abs(l[0]), ez = Z + .19 + R - Math.abs(l[1]); if (ex > 0 && ez > 0 && p[i][1] < b.z + b.fl * 3) { if (r.out[i] && Math.min(ex, ez) > .4 + R) { r.out[i] = 0; continue; } if (ex < ez) dx = ex * Math.sign(l[0]); else dz = ez * Math.sign(l[1]); } }
        if (dx || dz) mv(i, dx * c - dz * s, 0, dx * s + dz * c); } }
    for (const T of this.tree) for (const [a, b] of RB) { const A = p[a], B = p[b], x = B[0] - A[0], z = B[2] - A[2], l = x * x + z * z, u = l > 1e-6 ? clamp(((T[0] - A[0]) * x + (T[1] - A[2]) * z) / l, 0, 1) : .5, dx = A[0] + x * u - T[0], dz = A[2] + z * u - T[1], d = Math.sqrt(dx * dx + dz * dz) || .001, R = T[2] + lerp(RR[a], RR[b], u) * .9; if (d < R) { const k = (R - d) / d; mv(a, dx * k * (1 - u * .5), 0, dz * k * (1 - u * .5)); mv(b, dx * k * (.5 + u * .5), 0, dz * k * (.5 + u * .5)); } }
    for (const V of this.box) { const B = V.B, o = V.o; for (let i = 0; i < n; i++) { const R = i > 15 ? .03 : RR[i], d = V3.sub(p[i], o), f = V3.dot(d, B[0]), u = V3.dot(d, B[1]), z = V3.dot(d, B[2]), ef = V.l + R - Math.abs(f), ez = V.w + R - Math.abs(z), eu = V.h + R - u; if (ef <= 0 || ez <= 0 || eu <= 0) continue; const m = Math.min(ef, ez, eu), k = m === eu ? V3.mul(B[1], eu) : m === ef ? V3.mul(B[0], ef * Math.sign(f)) : V3.mul(B[2], ez * Math.sign(z)); mv(i, ...k); if (m === eu) r.on[i] = 1; } }
  }
}
// 외투 자락의 틀: 두 무릎의 가운데를 향하고, 벌어진 만큼 넓어진다. 다리가 크게 엇갈리면(무릎쏴) 짧아져 허벅지를 감싼 천만 남는다
function skirt(J) {
  const S = V3.sub, M = V3.mul, a = V3.norm(S(J.kR, J.hR)), b = V3.norm(S(J.kL, J.hL)), k = lerp(.32, 1, smooth(.2, .75, V3.dot(a, b))), m = V3.add(a, b), l = Math.hypot(...m), u = V3.norm(V3.add(M(J.pF[1], .3), M(m, l > .1 ? -.7 / l : 0))), [f, y, r] = frm(u, Math.abs(V3.dot(u, J.pF[0])) > .8 ? M(J.pF[1], V3.dot(u, J.pF[0]) > 0 ? -1 : 1) : J.pF[0]), d = S(J.kR, J.kL), e = Math.max(...[J.kR, J.kL].map(q => Math.abs(V3.dot(S(q, J.pel), f))));
  return ['skirt', J.pel, [M(f, clamp((e + .1) / .19, 1, 1 + k * .9)), M(y, k), M(r, 1 + clamp((Math.abs(V3.dot(d, r)) - .2) * 1.4, 0, .5))]];
}
// 관절 → 그릴 부위 목록 [이름, 위치, 틀]
function manParts(J) {
  const S = V3.sub, cr = J.cF, pf = J.pF, L = (n, a, b, h) => [n, a, frm(S(a, b), h)], arm = (s, e, w, z) => { const bend = V3.sub(V3.mul(V3.add(s, w), .5), e), l = Math.hypot(...bend), h = l > .02 ? bend : cr[0]; return [L('uarm', s, e, h), L('farm', e, w, h)]; }, leg = (h, k, a, d) => { const m = V3.sub(k, V3.mul(V3.add(h, a), .5)), l = Math.hypot(...m), f = l > .03 ? m : pf[0], sh = V3.norm(S(k, a)); let fd = V3.norm(d); return [L('thigh', h, k, f), L('shin', k, a, f), ['foot', a, frmF(fd, sh)]]; };
  return [['pelvis', J.pel, pf], ['chest', J.ws, cr], ['head', J.nb, J.hF], ...arm(J.sR, J.eR, J.wR, 1), ...arm(J.sL, J.eL, J.wL, -1), ...leg(J.hR, J.kR, J.aR, J.rd), ...leg(J.hL, J.kL, J.aL, J.ld), skirt(J)];
}
function frmF(f, u) { u = V3.sub(u, V3.mul(f, V3.dot(u, f))); const l = Math.hypot(...u); u = l < .05 ? (Math.abs(f[1]) < .9 ? V3.norm(V3.sub([0, 1, 0], V3.mul(f, f[1]))) : [1, 0, 0]) : V3.mul(u, 1 / l); return [f, u, V3.cross(f, u)]; }
function buildMag(k) { const b = new MB(); if (k === 'ppsh' || k === 'ppd') b.lathe([0, 0, 0], [1, 0, 0], [[-.032, .06], [-.03, .076], [.03, .076], [.034, .055]], 14, WC.st2, 5); else if (k === 'dp28') b.lathe([0, 0, 0], [0, 1, 0], [[0, .1], [.004, .128], [.022, .13], [.034, .1], [.037, .03]], 18, WC.st2, 5); else if (k === 'mg34' || k === 'mg42') b.lathe([0, -.055, 0], [0, 0, -1], [[-.045, .05], [-.04, .062], [.03, .062], [.035, .05]], 12, WC.gr, 1); /* 총에 달린 것과 같은 50발 드럼 */ else if (k === 'stg') b.tube([[0, .1, 0], [.01, 0, 0], [.04, -.09, 0]], [[.012, .029]], 6, WC.st2, 5, { side: [0, 0, 1] }); else if (k === 'mp40') b.box(0, -.02, 0, .036, .2, .02, WC.st, 5); else b.box(0, 0, 0, .07, k === 'g43' || k === 'svt' ? .1 : .09, .024, WC.st, 5); return b.v; }
