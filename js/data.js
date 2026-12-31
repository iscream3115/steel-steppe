'use strict';
// 병기 · 부대 데이터. 수치는 공개된 역사 제원을 게임용으로 근사한 값이다.
const GE = 0, SU = 1;
const SIDE = [
  { key: 'GE', name: TR('독일군'), color: '#8fa6b8', dark: '#2f3d49' },
  { key: 'SU', name: TR('소련군'), color: '#c8614a', dark: '#532019' },
];
const EXP = [TR('징집병'), TR('신병'), TR('정규병'), TR('고참병'), TR('정예병')];

// ---- 소화기. 실제 제원: cal 탄약, mv 포구초속(m/s), rpm 발사속도(기계적 연사), mag 탄창/탄띠, rl 재장전(초), kg 중량, len 전장(mm), op 작동
// 게임 계수: rng 교전 한계(m), half 명중률 반감거리, p 근거리 발당 명중률, b 점사 발수, cd 조준 주기(초), pow 발당 제압력
const SA = {
  k98:   { n: 'Kar98k', cal: '7.92×57mm', mv: 760, rpm: 0, mag: 5, rl: 4, kg: 3.9, len: 1110, op: TR('볼트액션'), rng: 500, half: 165, p: .155, b: 1, cd: 3.6, pow: 1.3, snd: 'k98' },
  k98s:  { n: TR('Kar98k 저격형'), cal: '7.92×57mm', mv: 760, rpm: 0, mag: 5, rl: 6, kg: 4.6, len: 1110, op: TR('볼트액션, ZF39 4배율'), rng: 800, half: 420, p: .55, b: 1, cd: 6, pow: 4, snd: 'k98' },
  g43:   { n: 'Gewehr 43', cal: '7.92×57mm', mv: 745, rpm: 0, mag: 10, rl: 4, kg: 4.4, len: 1130, op: TR('반자동'), rng: 450, half: 150, p: .135, b: 2, cd: 3.6, pow: 1.2, snd: 'semi' },
  mp40:  { n: 'MP 40', cal: '9×19mm', mv: 400, rpm: 500, mag: 32, rl: 3.5, kg: 3.97, len: 833, op: TR('자동'), rng: 160, half: 48, p: .105, b: 6, cd: 2.8, pow: .8, snd: 'mp40' },
  stg:   { n: 'StG 44', cal: '7.92×33mm', mv: 685, rpm: 550, mag: 30, rl: 3.5, kg: 4.6, len: 940, op: TR('선택사격'), rng: 350, half: 98, p: .115, b: 4, cd: 2.8, pow: 1, snd: 'stg' },
  mg34:  { n: 'MG 34', cal: '7.92×57mm', mv: 765, rpm: 850, mag: 50, rl: 5.5, kg: 12.1, len: 1225, op: TR('자동, 50발 드럼'), rng: 700, half: 172, p: .07, b: 8, lo: .45, cd: 2.7, pow: 1.1, snd: 'mg34' },
  mg42:  { n: 'MG 42', cal: '7.92×57mm', mv: 755, rpm: 1200, mag: 50, rl: 5.5, kg: 11.6, len: 1220, op: TR('자동, 50발 탄띠'), rng: 750, half: 170, p: .068, b: 11, lo: .45, cd: 2.4, pow: 1.1, snd: 'mg42' },
  hmg34: { n: TR('MG 34 (라페테 삼각대)'), cal: '7.92×57mm', mv: 765, rpm: 850, mag: 250, rl: 11, kg: 31, len: 1225, op: TR('자동, 250발 탄띠'), rng: 1200, half: 280, p: .065, b: 12, lo: .45, cd: 2.9, pow: 1.2, snd: 'mg34' },
  hmg42: { n: TR('MG 42 (라페테 삼각대)'), cal: '7.92×57mm', mv: 755, rpm: 1200, mag: 250, rl: 12, kg: 32, len: 1220, op: TR('자동, 250발 탄띠'), rng: 1200, half: 280, p: .062, b: 16, lo: .45, cd: 2.9, pow: 1.2, snd: 'mg42' },
  p38:   { n: 'Walther P38', cal: '9×19mm', mv: 365, rpm: 0, mag: 8, rl: 2.5, kg: .8, len: 216, op: TR('반자동'), rng: 50, half: 18, p: .1, b: 2, cd: 2.6, pow: .7, snd: 'pistol' },
  mosin: { n: TR('모신나강 M1891/30'), cal: '7.62×54mmR', mv: 865, rpm: 0, mag: 5, rl: 4.3, kg: 4, len: 1232, op: TR('볼트액션'), rng: 500, half: 162, p: .148, b: 1, cd: 3.9, pow: 1.3, snd: 'mosin' },
  pu:    { n: TR('모신나강 저격형'), cal: '7.62×54mmR', mv: 865, rpm: 0, mag: 5, rl: 7, kg: 4.5, len: 1232, op: TR('볼트액션, PU 3.5배율'), rng: 800, half: 420, p: .55, b: 1, cd: 6, pow: 4, snd: 'mosin' },
  svt:   { n: 'SVT-40', cal: '7.62×54mmR', mv: 830, rpm: 0, mag: 10, rl: 4, kg: 3.9, len: 1226, op: TR('반자동'), rng: 450, half: 150, p: .13, b: 2, cd: 3.6, pow: 1.2, snd: 'semi' },
  ppsh:  { n: 'PPSh-41', cal: '7.62×25mm', mv: 488, rpm: 900, mag: 71, rl: 5.5, kg: 3.64, len: 843, op: TR('선택사격, 71발 드럼'), rng: 170, half: 46, p: .095, b: 9, cd: 3, pow: .8, snd: 'ppsh' },
  ppd:   { n: 'PPD-40', cal: '7.62×25mm', mv: 480, rpm: 900, mag: 71, rl: 5.5, kg: 3.63, len: 788, op: TR('선택사격, 71발 드럼'), rng: 170, half: 46, p: .095, b: 9, cd: 3, pow: .8, snd: 'ppsh' },
  dp28:  { n: 'DP-28', cal: '7.62×54mmR', mv: 840, rpm: 550, mag: 47, rl: 5.5, kg: 9.1, len: 1270, op: TR('자동, 47발 원반탄창'), rng: 650, half: 170, p: .07, b: 6, cd: 2.9, pow: 1.1, snd: 'dp28' },
  maxim: { n: TR('맥심 M1910/30'), cal: '7.62×54mmR', mv: 800, rpm: 600, mag: 250, rl: 10, kg: 64, len: 1067, op: TR('자동 수랭식, 250발 탄띠'), rng: 1100, half: 262, p: .062, b: 11, cd: 3, pow: 1.2, snd: 'maxim' },
  tt33:  { n: 'TT-33', cal: '7.62×25mm', mv: 480, rpm: 0, mag: 8, rl: 2.5, kg: .85, len: 195, op: TR('반자동'), rng: 50, half: 18, p: .1, b: 2, cd: 2.6, pow: .7, snd: 'pistol' },
  mgv:   { n: TR('차재 MG 34'), cal: '7.92×57mm', mv: 765, rpm: 850, mag: 150, rl: 6, kg: 12, len: 1225, op: TR('자동, 150발 탄띠'), rng: 800, half: 190, p: .055, b: 9, lo: .45, cd: 3.1, pow: 1.1, snd: 'mg34' },
  dt:    { n: TR('차재 DT'), cal: '7.62×54mmR', mv: 840, rpm: 600, mag: 63, rl: 6, kg: 10, len: 1180, op: TR('자동, 63발 원반탄창'), rng: 800, half: 190, p: .055, b: 8, cd: 2.8, pow: 1.1, snd: 'dp28' },
};
// ---- 포: pen = [100,500,1000,1500m] 수직 장갑 관통(mm), he 폭약 환산(kg), rl 재장전(초)
const GUN = {
  kwk20: { n: '2cm KwK 38', cal: 20, vel: 780, pen: [38, 24, 14, 8], he: .012, rl: 1.1, rng: 900, disp: 1.1, auto: 1 },
  tnsh:  { n: '20mm TNSh', cal: 20, vel: 800, pen: [33, 24, 14, 8], he: .01, rl: 1.2, rng: 900, disp: 1.2, auto: 1 },
  g37t:  { n: '3.7cm KwK 38(t)', cal: 37, vel: 740, pen: [55, 42, 30, 20], he: .04, rl: 4, rng: 1200 },
  k34t:  { n: '3.7cm KwK 34(t)', cal: 37, vel: 690, pen: [46, 36, 26, 19], he: .04, rl: 4, rng: 1200 },
  pak36: { n: '3.7cm PaK 36', cal: 37, vel: 760, pen: [55, 41, 29, 18], he: .04, rl: 3.5, rng: 1200 },
  k5042: { n: '5cm KwK L/42', cal: 50, vel: 685, pen: [73, 60, 45, 33], he: .17, rl: 4.5, rng: 1500 },
  k5060: { n: '5cm L/60', cal: 50, vel: 835, pen: [99, 78, 58, 44], he: .17, rl: 4.5, rng: 1700 },
  k7524: { n: '7.5cm KwK L/24', cal: 75, vel: 420, pen: [75, 72, 68, 64], he: .66, rl: 5, rng: 1500, disp: 1.15 },
  k7548: { n: '7.5cm L/43·L/48', cal: 75, vel: 750, pen: [135, 122, 108, 95], he: .68, rl: 5.5, rng: 2000 },
  k7570: { n: '7.5cm KwK 42 L/70', cal: 75, vel: 925, pen: [185, 168, 149, 132], he: .65, rl: 6, rng: 2500 },
  k8856: { n: '8.8cm L/56', cal: 88, vel: 780, pen: [162, 151, 138, 126], he: .9, rl: 6.5, rng: 2500, disp: .85 },
  k8871: { n: '8.8cm L/71', cal: 88, vel: 1000, pen: [232, 219, 204, 190], he: .95, rl: 8, rng: 3000, disp: .85 },
  s4520: { n: '45mm 20-K', cal: 45, vel: 757, pen: [60, 47, 36, 27], he: .11, rl: 4, rng: 1200, disp: 1.1 },
  s45m42:{ n: '45mm M-42', cal: 45, vel: 870, pen: [82, 67, 52, 41], he: .11, rl: 4, rng: 1400 },
  zis2:  { n: '57mm ZiS-2', cal: 57, vel: 990, pen: [145, 124, 102, 84], he: .2, rl: 5, rng: 2000 },
  f34:   { n: '76mm F-34', cal: 76, vel: 655, pen: [89, 78, 67, 58], he: .72, rl: 6.5, rng: 1800, disp: 1.1 },
  zis3:  { n: '76mm ZiS-3', cal: 76, vel: 680, pen: [92, 81, 70, 60], he: .72, rl: 5, rng: 1800 },
  d85:   { n: '85mm ZiS-S-53', cal: 85, vel: 792, pen: [126, 113, 99, 87], he: .76, rl: 7, rng: 2200, disp: 1.05 },
  a85:   { n: '85mm 52-K', cal: 85, vel: 792, pen: [126, 113, 99, 87], he: .76, rl: 5.5, rng: 2400, disp: .9 },
  m10t:  { n: '152mm M-10T', cal: 152, vel: 436, pen: [82, 76, 69, 63], he: 5.9, rl: 26, rng: 1500, disp: 1.25 },
  d100:  { n: '100mm D-10S', cal: 100, vel: 895, pen: [200, 185, 165, 148], he: 1.5, rl: 9.5, rng: 2500 },
  d25:   { n: '122mm D-25T', cal: 122, vel: 790, pen: [172, 160, 146, 134], he: 3.6, rl: 20, rng: 2500, disp: 1.1 },
  ml20:  { n: '152mm ML-20S', cal: 152, vel: 600, pen: [136, 128, 119, 110], he: 5.9, rl: 23, rng: 2000, disp: 1.2 },
  m3us:  { n: '75mm M3', cal: 75, vel: 620, pen: [95, 86, 76, 66], he: .67, rl: 5, rng: 1800 },
  ptrd:  { n: TR('PTRD 대전차총'), cal: 14.5, vel: 1010, pen: [36, 25, 14, 8], he: 0, rl: 7, rng: 500, disp: 1.2, small: 1 },
  schreck:{ n: TR('판처슈렉'), cal: 88, vel: 105, pen: [200, 200, 200, 200], he: .65, rl: 13, rng: 160, disp: .45, heat: 1, small: 1 },
  faust: { n: TR('판처파우스트'), cal: 140, vel: 45, pen: [190, 190, 190, 190], he: .8, rl: 8, rng: 60, disp: .22, heat: 1, small: 1 },
};
// 탄도: [철갑탄 무게 kg, 고폭탄 무게 kg, 고폭탄 포구속도 m/s]. 철갑탄 속도는 위의 vel
// 문헌으로 확인하지 못한 고폭탄 속도(어림값): 3.7cm, 5cm L/42, 7.5cm L/24, 8.8cm, 45mm M-42, 57mm, 85mm, 122mm, 152mm, 75mm M3. 무게도 일부는 어림값이다
const SHELL = {
  kwk20: [.148, .12, 800], tnsh: [.096, .096, 800], g37t: [.815, .61, 740], k34t: [.815, .61, 690], pak36: [.685, .625, 745], k5042: [2.06, 1.82, 450], k5060: [2.06, 1.82, 550], k7524: [6.8, 5.74, 420], k7548: [6.8, 5.74, 550], k7570: [6.8, 5.74, 700], k8856: [10.2, 9, 820], k8871: [10.2, 9.5, 750],
  s4520: [1.43, 2.14, 335], s45m42: [1.43, 2.14, 343], zis2: [3.14, 3.68, 700], f34: [6.3, 6.21, 680], zis3: [6.5, 6.21, 680], d85: [9.2, 9.54, 785], a85: [9.2, 9.54, 785], m10t: [51, 40, 436], d100: [15.8, 15.6, 900], d25: [25, 25, 800], ml20: [48.8, 43.6, 655], m3us: [6.8, 6.67, 600], ptrd: [.064, .064, 1010], schreck: [3.3, 3.3, 105], faust: [2.9, 2.9, 45],
};
// 공기저항은 속도의 제곱에 비례한다. bal: [포구속도, 저항 계수 1/m]
function bal(gk, am) { const g = GUN[gk], s = SHELL[gk], he = am === 'he' || am === 'smk', v = he ? s[2] : g.vel, r = g.cal / 2000; return [v, 1.225 * (g.heat ? .35 : v > 400 ? .33 : .25) * Math.PI * r * r / 2 / (he ? s[1] : s[0])]; }
const balT = (b, x) => (Math.exp(b[1] * x) - 1) / (b[1] * b[0]), balX = (b, t) => Math.log(1 + b[1] * b[0] * t) / b[1]; // 거리 → 시간, 시간 → 거리
const balY = (b, x) => { const q = 2 * b[1] * x; return 9.81 / (b[0] * b[0]) * (Math.exp(q) - 1 - q) / (4 * b[1] * b[1]); }; // 포구가 향한 직선에서 떨어진 높이 m
const balS = (b, x) => 9.81 / (b[0] * b[0]) * (Math.exp(2 * b[1] * x) - 1) / (2 * b[1]); // 그만큼 아래로 꺾인 기울기
function penAt(g, d) {
  const p = g.pen;
  if (d <= 100) return p[0];
  if (d <= 500) return lerp(p[0], p[1], (d - 100) / 400);
  if (d <= 1000) return lerp(p[1], p[2], (d - 500) / 500);
  return Math.max(p[3] * .6, lerp(p[2], p[3], (d - 1000) / 500));
}
// 경사장갑 실효두께: 포탄 구경이 장갑보다 크면(오버매치) 경사 효과가 줄어든다
function effArmor(t, slopeDeg, horizAng, cal, heat) {
  const c = Math.max(.17, Math.cos(slopeDeg * DEG) * Math.cos(clamp(horizAng, 0, 1.35)));
  const k = heat ? 1 : clamp(1.5 - .52 * (cal / Math.max(t, 1) - 1), .8, 1.5);
  return t / Math.pow(c, k);
}

// ---- 박격포 (곡사 보병화기)
const MORT = {
  m50g: { n: '5cm leGrW 36', cal: 50, he: .12, rl: 4, min: 50, rng: 500 },
  m50s: { n: '50mm RM-41', cal: 50, he: .11, rl: 4, min: 60, rng: 600 },
  m81:  { n: '8cm GrW 34', cal: 81, he: .53, rl: 5, min: 80, rng: 2400 },
  m82:  { n: '82mm BM-41', cal: 82, he: .42, rl: 5, min: 90, rng: 2900 },
};

// ---- 차량. 장갑 [두께, 경사각]
const V = (o) => Object.assign({ cls: 'veh', crew: 5, mgs: 1, trv: 14, smk: 0, pax: 0, kind: 'tank', radio: 1, turn: 32 }, o);
const UNITS = {
  // 독일
  pz2:   V({ s: GE, n: TR('2호 전차 F'), y: [41, 43.5], c: 70, gun: 'kwk20', ap: 90, he: 90, crew: 3, spd: 11, hf: [35, 13], hs: [15, 0], hr: [15, 5], tf: [30, 20], ts: [15, 20], dim: [4.81, 2.28, 2.15], mx: 1.93, look: 'pz2s' }),
  pz38t: V({ s: GE, n: TR('38(t) 전차'), y: [41, 42.9], c: 95, gun: 'g37t', ap: 45, he: 35, crew: 4, spd: 11, hf: [50, 15], hs: [30, 0], hr: [15, 10], tf: [50, 10], ts: [30, 10], dim: [4.61, 2.14, 2.25], mx: 2.106, look: 'pz38s' }),
  pz35t: V({ s: GE, n: TR('35(t) 전차'), y: [41, 41.95], c: 75, gun: 'k34t', ap: 42, he: 36, crew: 4, spd: 9.5, hf: [25, 17], hs: [16, 0], hr: [16, 10], tf: [25, 10], ts: [16, 14], dim: [4.9, 2.055, 2.37], mx: 2.03, look: 'pz35s' }),
  pz3j:  V({ s: GE, n: TR('3호 전차 J'), y: [41, 42.9], c: 125, gun: 'k5042', ap: 45, he: 45, spd: 11, hf: [50, 18], hs: [30, 0], hr: [50, 10], tf: [50, 15], ts: [30, 25], dim: [5.52, 2.95, 2.5], mx: 2.45, look: 'pz3s' }),
  pz3m:  V({ s: GE, n: TR('3호 전차 M'), y: [42.4, 44], c: 145, gun: 'k5060', ap: 45, he: 40, spd: 11, hf: [68, 18], hs: [30, 0], hr: [50, 10], tf: [65, 15], ts: [30, 25], smk: 2, dim: [5.52, 2.95, 2.5], ol: 6.41, look: 'pz3s', skirt: 1 }),
  pz4f1: V({ s: GE, n: TR('4호 전차 F1'), y: [41, 42.9], c: 130, gun: 'k7524', ap: 25, he: 52, spd: 11, hf: [50, 12], hs: [30, 0], hr: [20, 10], tf: [50, 10], ts: [30, 25], smk: 1, dim: [5.92, 2.88, 2.68], mx: 2.146, look: 'pz4s' }),
  pz4g:  V({ s: GE, n: TR('4호 전차 G'), y: [42.4, 43.6], c: 185, gun: 'k7548', ap: 45, he: 40, spd: 11, hf: [60, 12], hs: [30, 0], hr: [20, 10], tf: [50, 10], ts: [30, 25], smk: 2, dim: [5.92, 2.88, 2.68], ol: 6.63, look: 'pz4s' }),
  pz4h:  V({ s: GE, n: TR('4호 전차 H'), y: [43.3, 45.4], c: 200, gun: 'k7548', ap: 45, he: 40, spd: 10.5, hf: [80, 12], hs: [35, 0], hr: [20, 10], tf: [50, 10], ts: [38, 25], smk: 1, dim: [5.92, 2.88, 2.68], ol: 7.02, look: 'pz4', skirt: 1 }),
  tiger: V({ s: GE, n: TR('티거 I'), y: [42.8, 45.4], c: 370, gun: 'k8856', ap: 46, he: 46, spd: 10, trv: 8, turn: 24, hf: [102, 12], hs: [80, 0], hr: [82, 8], tf: [115, 8], ts: [82, 0], smk: 2, dim: [6.32, 3.56, 3.0], ol: 8.45, look: 'tiger' }),
  panther: V({ s: GE, n: TR('판터'), y: [43.5, 45.4], c: 320, gun: 'k7570', ap: 42, he: 40, spd: 12.5, trv: 12, hf: [82, 55], hs: [45, 32], hr: [40, 30], tf: [108, 12], ts: [45, 25], smk: 1, dim: [6.87, 3.27, 2.99], ol: 8.66, look: 'panther' }),
  tiger2: V({ s: GE, n: TR('티거 II'), y: [44.5, 45.4], c: 480, gun: 'k8871', ap: 42, he: 40, spd: 9.5, trv: 9, turn: 22, hf: [150, 50], hs: [80, 25], hr: [80, 30], tf: [180, 10], ts: [80, 21], dim: [7.38, 3.75, 3.09], ol: 10.29, look: 'tiger2' }),
  stug3b: V({ s: GE, n: TR('3호 돌격포 B'), y: [41, 42.5], c: 115, gun: 'k7524', ap: 14, he: 38, crew: 4, spd: 11, kind: 'spg', mgs: 0, hf: [50, 15], hs: [30, 0], hr: [30, 10], tf: [50, 12], ts: [30, 0], dim: [5.38, 2.92, 1.96], mx: 2.19, look: 'stugs' }),
  stug3g: V({ s: GE, n: TR('3호 돌격포 G'), y: [42.9, 45.4], c: 175, gun: 'k7548', ap: 32, he: 22, crew: 4, spd: 11, kind: 'spg', hf: [80, 16], hs: [33, 0], hr: [50, 10], tf: [80, 12], ts: [30, 11], smk: 2, dim: [5.5, 2.95, 2.16], ol: 6.77, look: 'stug', skirt: 1 }),
  marder: V({ s: GE, n: TR('마르더 III H'), y: [42.4, 44.9], c: 130, gun: 'k7548', ap: 24, he: 6, crew: 4, spd: 10.5, kind: 'spg', open: 1, hf: [40, 15], hs: [15, 0], hr: [15, 10], tf: [11, 20], ts: [10, 15], dim: [4.61, 2.16, 2.35], ol: 5.77, look: 'marder' }),
  hetzer: V({ s: GE, n: TR('헤처'), y: [44.4, 45.4], c: 175, gun: 'k7548', ap: 25, he: 16, crew: 4, spd: 10, kind: 'spg', hf: [60, 60], hs: [20, 40], hr: [20, 15], tf: [60, 60], ts: [20, 40], dim: [4.87, 2.63, 2.17], ol: 6.38, look: 'hetzer' }),
  jagdpanther: V({ s: GE, n: TR('야크트판터'), y: [44.2, 45.4], c: 390, gun: 'k8871', ap: 30, he: 27, spd: 12, kind: 'spg', hf: [80, 55], hs: [50, 30], hr: [40, 35], tf: [80, 55], ts: [50, 30], smk: 1, dim: [6.87, 3.27, 2.72], ol: 9.87, look: 'jpanther' }),
  sdkfz251: V({ s: GE, n: 'Sd.Kfz. 251', y: [41, 45.4], c: 40, gun: null, crew: 2, spd: 13, kind: 'ht', open: 1, pax: 11, hf: [13, 30], hs: [8, 30], hr: [8, 30], tf: [13, 30], ts: [8, 30], dim: [5.8, 2.1, 1.75], look: 'hts' }),
  sdkfz222: V({ s: GE, n: 'Sd.Kfz. 222', y: [41, 44.9], c: 55, gun: 'kwk20', ap: 90, he: 90, crew: 3, spd: 18, kind: 'car', open: 1, trv: 25, hf: [14, 35], hs: [8, 35], hr: [8, 35], tf: [10, 35], ts: [8, 35], dim: [4.8, 1.95, 2.0], look: 'cars' }),
  // 소련
  t26:   V({ s: SU, n: 'T-26', y: [41, 42.9], c: 60, gun: 's4520', ap: 60, he: 60, crew: 3, spd: 7, radio: 0, hf: [15, 15], hs: [15, 0], hr: [15, 0], tf: [15, 10], ts: [15, 10], dim: [4.62, 2.44, 2.24], mx: 2.0, look: 't26s' }),
  bt7:   V({ s: SU, n: 'BT-7', y: [41, 42.9], c: 70, gun: 's4520', ap: 70, he: 60, crew: 3, spd: 16, radio: 0, hf: [21, 20], hs: [15, 0], hr: [13, 10], tf: [15, 15], ts: [15, 15], dim: [5.66, 2.29, 2.42], mx: 2.426, look: 'bts' }),
  t60:   V({ s: SU, n: 'T-60', y: [41.7, 43.6], c: 55, gun: 'tnsh', ap: 380, he: 370, crew: 2, spd: 10.5, radio: 0, hf: [32, 25], hs: [15, 0], hr: [13, 10], tf: [25, 25], ts: [25, 25], dim: [4.1, 2.39, 1.75], mx: 1.45, look: 't60s' }),
  t70:   V({ s: SU, n: 'T-70', y: [42.3, 44.5], c: 85, gun: 's4520', ap: 50, he: 40, crew: 2, spd: 11.5, radio: 0, hf: [38, 50], hs: [17, 0], hr: [25, 30], tf: [50, 15], ts: [35, 20], dim: [4.29, 2.42, 2.04], look: 't70' }),
  t34a:  V({ s: SU, n: TR('T-34 (1941년형)'), y: [41, 42.9], c: 175, gun: 'f34', ap: 24, he: 53, crew: 4, spd: 13, radio: 0, trv: 22, hf: [45, 60], hs: [42, 38], hr: [45, 45], tf: [47, 28], ts: [45, 28], dim: [5.92, 3.0, 2.45], ol: 6.68, look: 't34a' }),
  t34b:  V({ s: SU, n: TR('T-34 (1943년형)'), y: [42.6, 44.7], c: 170, gun: 'f34', ap: 34, he: 60, crew: 4, spd: 13, trv: 22, hf: [46, 60], hs: [44, 38], hr: [45, 45], tf: [62, 25], ts: [52, 22], dim: [5.92, 3.0, 2.65], ol: 6.75, look: 't34b' }),
  t3485: V({ s: SU, n: 'T-34-85', y: [44.1, 45.4], c: 225, gun: 'd85', ap: 25, he: 30, spd: 13, trv: 24, hf: [46, 60], hs: [44, 38], hr: [45, 45], tf: [90, 18], ts: [75, 18], dim: [6.1, 3.0, 2.72], ol: 8.1, look: 't3485' }),
  kv1:   V({ s: SU, n: 'KV-1', y: [41, 43.6], c: 240, gun: 'f34', ap: 45, he: 65, spd: 7.5, turn: 22, trv: 12, hf: [78, 28], hs: [75, 0], hr: [70, 10], tf: [90, 12], ts: [77, 15], dim: [6.75, 3.32, 2.71], ol: 6.9, look: 'kvs' }),
  kv2:   V({ s: SU, n: 'KV-2', y: [41, 41.95], c: 290, gun: 'm10t', ap: 10, he: 26, crew: 6, spd: 6.5, turn: 18, trv: 6, hf: [78, 28], hs: [75, 0], hr: [70, 10], tf: [90, 5], ts: [75, 15], dim: [6.75, 3.32, 3.24], ol: 6.95, look: 'kv2s' }),
  is2:   V({ s: SU, n: 'IS-2', y: [44.2, 45.4], c: 380, gun: 'd25', ap: 8, he: 20, crew: 4, spd: 9.5, turn: 25, trv: 12, hf: [118, 55], hs: [90, 12], hr: [60, 30], tf: [105, 20], ts: [92, 18], dim: [6.77, 3.09, 2.73], ol: 9.83, look: 'is2' }),
  m4a2:  V({ s: SU, n: TR('셔먼 M4A2'), y: [42.9, 45.4], c: 170, gun: 'm3us', ap: 40, he: 57, spd: 11, trv: 24, mgs: 2, hf: [55, 52], hs: [38, 0], hr: [38, 10], tf: [80, 15], ts: [51, 5], dim: [5.92, 2.62, 2.74], look: 'm4' }),
  su76:  V({ s: SU, n: 'SU-76M', y: [43, 45.4], c: 95, gun: 'zis3', ap: 20, he: 40, crew: 4, spd: 10.5, kind: 'spg', open: 1, mgs: 0, hf: [32, 28], hs: [15, 0], hr: [15, 10], tf: [25, 25], ts: [10, 20], dim: [4.97, 2.74, 2.1], ol: 5.0, look: 'su76' }),
  su85:  V({ s: SU, n: 'SU-85', y: [43.6, 45.4], c: 200, gun: 'd85', ap: 24, he: 24, crew: 4, spd: 13, kind: 'spg', mgs: 0, hf: [46, 50], hs: [45, 25], hr: [45, 45], tf: [60, 50], ts: [45, 20], dim: [6.1, 3.0, 2.45], ol: 8.15, look: 'su85' }),
  su100: V({ s: SU, n: 'SU-100', y: [44.9, 45.4], c: 260, gun: 'd100', ap: 16, he: 17, crew: 4, spd: 12.5, kind: 'spg', mgs: 0, hf: [75, 50], hs: [45, 25], hr: [45, 45], tf: [75, 50], ts: [45, 20], dim: [6.1, 3.0, 2.25], ol: 9.45, look: 'su100' }),
  isu152:V({ s: SU, n: 'ISU-152', y: [43.4, 45.4], c: 300, gun: 'ml20', ap: 6, he: 15, spd: 9, turn: 22, kind: 'spg', mgs: 0, hf: [85, 35], hs: [75, 8], hr: [60, 25], tf: [95, 30], ts: [75, 15], dim: [6.77, 3.07, 2.48], ol: 9.05, look: 'isu' }),
  m3a1:  V({ s: SU, n: TR('M3A1 정찰차'), y: [42.6, 45.4], c: 35, gun: null, crew: 2, spd: 18, kind: 'car', open: 1, pax: 7, hf: [13, 25], hs: [7, 0], hr: [7, 0], tf: [13, 0], ts: [7, 0], dim: [5.62, 2.03, 2.0], look: 'scout' }),
  ba64:  V({ s: SU, n: 'BA-64', y: [42.4, 45.4], c: 32, gun: null, crew: 2, spd: 18, kind: 'car', radio: 1, hf: [12, 30], hs: [7, 30], hr: [7, 30], tf: [10, 20], ts: [8, 20], dim: [3.66, 1.74, 1.9], look: 'ba64' }),
};
// ---- 보병 · 포반
const rep = (w, n) => Array(n).fill(w);
const I = (o) => Object.assign({ cls: 'inf', gren: 0, atg: 0 }, o);
Object.assign(UNITS, {
  g_hq:   I({ s: GE, n: TR('소대 본부'), y: [41, 45.4], c: 22, men: ['mp40', 'k98', 'k98', 'k98'], gren: 4, hq: 1 }),
  g_cohq: I({ s: GE, n: TR('중대 본부'), y: [41, 45.4], c: 30, men: ['mp40', 'mp40', 'k98', 'k98', 'k98'], gren: 4, hq: 2, fo: 1 }),
  g_sq41: I({ s: GE, n: TR('소총분대'), y: [41, 42.9], c: 40, men: ['mp40', 'mg34', ...rep('k98', 8)], gren: 10, atg: 1 }),
  g_sq43: I({ s: GE, n: TR('척탄분대'), y: [42.9, 45.4], c: 44, men: ['mp40', 'mg42', 'mp40', ...rep('k98', 6)], gren: 9, atg: 1, faust: [43.7, 2] }),
  g_pg:   I({ s: GE, n: TR('기갑척탄분대'), y: [42.5, 45.4], c: 54, men: ['mp40', 'mg42', 'mg42', 'mp40', ...rep('k98', 5)], gren: 10, atg: 2, faust: [43.7, 2] }),
  g_sturm:I({ s: GE, n: TR('돌격분대 (StG)'), y: [44, 45.4], c: 56, men: ['stg', 'stg', 'stg', 'stg', 'stg', 'stg', 'mg42', 'k98'], gren: 10, atg: 1, faust: [43.7, 3] }),
  g_volk: I({ s: GE, n: TR('국민돌격대'), y: [44.8, 45.4], c: 22, men: ['mp40', ...rep('k98', 8)], gren: 4, faust: [43.7, 4], xp: -1 }),
  g_pio:  I({ s: GE, n: TR('공병분대'), y: [41, 45.4], c: 52, men: ['mp40', 'mp40', 'mg34', ...rep('k98', 6)], gren: 14, atg: 4, sat: 2 }),
  g_mg:   I({ s: GE, n: TR('중기관총반 (MG34)'), y: [41, 42.6], c: 34, men: ['hmg34', ...rep('k98', 4)], gren: 2, heavy: 1, sup: 1 }),
  g_mg42: I({ s: GE, n: TR('중기관총반 (MG42)'), y: [42.6, 45.4], c: 38, men: ['hmg42', ...rep('k98', 4)], gren: 2, heavy: 1, sup: 1 }),
  g_m50:  I({ s: GE, n: TR('5cm 박격포반'), y: [41, 42.9], c: 18, men: rep('k98', 3), mort: 'm50g', he: 40, heavy: 1, sup: 1 }),
  g_m81:  I({ s: GE, n: TR('8cm 박격포반'), y: [41, 45.4], c: 48, men: ['pistol', ...rep('k98', 5)], mort: 'm81', he: 42, smk: 6, heavy: 1, sup: 1 }),
  g_schr: I({ s: GE, n: TR('판처슈렉반'), y: [43.8, 45.4], c: 32, men: ['pistol', 'k98', 'mp40'], at: 'schreck', ap: 6, gren: 2 }),
  g_snip: I({ s: GE, n: TR('저격조'), y: [41, 45.4], c: 28, men: ['scope', 'mp40'], stealth: 1 }),
  g_fo:   I({ s: GE, n: TR('포병 관측반'), y: [41, 45.4], c: 24, men: ['mp40', 'k98', 'k98'], fo: 2, stealth: 1 }),
  g_pak36:I({ s: GE, cls: 'gun', n: '3.7cm PaK 36', y: [41, 42.9], c: 40, men: ['pistol', ...rep('k98', 4)], gun: 'pak36', ap: 60, he: 40, mv: .7, kg: 330, look: 'pak36' }),
  g_pak38:I({ s: GE, cls: 'gun', n: '5cm PaK 38', y: [41.4, 44], c: 65, men: ['pistol', ...rep('k98', 4)], gun: 'k5060', ap: 45, he: 25, mv: .5, kg: 930, look: 'pak38' }),
  g_pak40:I({ s: GE, cls: 'gun', n: '7.5cm PaK 40', y: [42, 45.4], c: 100, men: ['pistol', ...rep('k98', 5)], gun: 'k7548', ap: 35, he: 20, mv: .3, kg: 1425, look: 'pak40' }),
  g_88:   I({ s: GE, cls: 'gun', n: '8.8cm FlaK 36', y: [41, 45.4], c: 150, men: ['pistol', ...rep('k98', 7)], gun: 'k8856', ap: 40, he: 40, mv: 0, kg: 5000, look: 'flak88', big: 1 }),

  s_hq:   I({ s: SU, n: TR('소대 본부'), y: [41, 45.4], c: 18, men: ['ppsh', 'mosin', 'mosin'], gren: 3, hq: 1 }),
  s_cohq: I({ s: SU, n: TR('중대 본부'), y: [41, 45.4], c: 26, men: ['ppsh', 'ppsh', 'mosin', 'mosin'], gren: 4, hq: 2, fo: 1 }),
  s_sq41: I({ s: SU, n: TR('소총분대'), y: [41, 42.9], c: 34, men: ['svt', 'dp28', ...rep('mosin', 8)], gren: 8, atg: 2 }),
  s_sq41a:I({ s: SU, n: TR('소총분대 (4월 편제)'), y: [41, 41.99], c: 42, men: ['svt', 'dp28', 'ppsh', 'ppsh', ...rep('mosin', 7)], gren: 9, atg: 2 }),
  s_nkvd: I({ s: SU, n: TR('내무인민위원부 소총분대'), y: [41, 42.9], c: 42, men: ['ppsh', 'dp28', 'svt', 'svt', 'svt', ...rep('mosin', 5)], gren: 10, atg: 3 }),
  s_sq43: I({ s: SU, n: TR('소총분대'), y: [42.9, 45.4], c: 38, men: ['ppsh', 'dp28', 'ppsh', ...rep('mosin', 6)], gren: 9, atg: 2 }),
  s_smg:  I({ s: SU, n: TR('기관단총분대'), y: [42, 45.4], c: 42, men: [...rep('ppsh', 8), 'dp28'], gren: 14, atg: 2 }),
  s_guard:I({ s: SU, n: TR('근위소총분대'), y: [42.5, 45.4], c: 48, men: ['ppsh', 'dp28', 'dp28', 'ppsh', 'ppsh', ...rep('mosin', 5)], gren: 12, atg: 3, xp: 1 }),
  s_sap:  I({ s: SU, n: TR('돌격공병분대'), y: [42, 45.4], c: 50, men: [...rep('ppsh', 7), 'mosin', 'mosin'], gren: 18, atg: 5, xp: 1, sat: 2 }),
  s_mil:  I({ s: SU, n: TR('민병분대'), y: [41, 42.9], c: 20, men: rep('mosin', 10), gren: 4, atg: 2, xp: -1 }),
  s_mg:   I({ s: SU, n: TR('맥심 기관총반'), y: [41, 45.4], c: 30, men: ['maxim', ...rep('mosin', 4)], gren: 2, heavy: 1, sup: 1 }),
  s_m50:  I({ s: SU, n: TR('50mm 박격포반'), y: [41, 43], c: 16, men: rep('mosin', 2), mort: 'm50s', he: 40, heavy: 1, sup: 1 }),
  s_m82:  I({ s: SU, n: TR('82mm 박격포반'), y: [41, 45.4], c: 44, men: rep('mosin', 5), mort: 'm82', he: 42, smk: 6, heavy: 1, sup: 1 }),
  s_ptrd: I({ s: SU, n: TR('대전차총반'), y: [41.7, 45.4], c: 20, men: ['pistol', 'mosin'], at: 'ptrd', ap: 30, gren: 1, atg: 1 }),
  s_snip: I({ s: SU, n: TR('저격조'), y: [41, 45.4], c: 28, men: ['scope', 'ppsh'], stealth: 1 }),
  s_fo:   I({ s: SU, n: TR('포병 관측반'), y: [41, 45.4], c: 22, men: ['ppsh', 'mosin', 'mosin'], fo: 2, stealth: 1 }),
  s_45:   I({ s: SU, cls: 'gun', n: TR('45mm 대전차포'), y: [41, 42.6], c: 42, men: rep('mosin', 5), gun: 's4520', ap: 45, he: 35, mv: .7, kg: 560, look: 'g45' }),
  s_85:   I({ s: SU, cls: 'gun', n: TR('85mm 고사포 52-K'), y: [41, 45.4], c: 140, men: ['pistol', ...rep('mosin', 6)], gun: 'a85', ap: 35, he: 40, mv: 0, kg: 4300, look: 'aa85', big: 1 }),
  s_45m:  I({ s: SU, cls: 'gun', n: '45mm M-42', y: [42.6, 45.4], c: 55, men: rep('mosin', 5), gun: 's45m42', ap: 45, he: 35, mv: .7, kg: 625, look: 'g45' }),
  s_zis2: I({ s: SU, cls: 'gun', n: '57mm ZiS-2', y: [43.4, 45.4], c: 100, men: rep('mosin', 5), gun: 'zis2', ap: 35, he: 18, mv: .35, kg: 1250, look: 'zis2' }),
  s_zis3: I({ s: SU, cls: 'gun', n: '76mm ZiS-3', y: [42, 45.4], c: 85, men: rep('mosin', 6), gun: 'zis3', ap: 25, he: 45, mv: .3, kg: 1200, look: 'zis3' }),
});

for (const k in UNITS) if (UNITS[k].men) UNITS[k].men = UNITS[k].men.map(w => w === 'pistol' ? (UNITS[k].s === GE ? 'p38' : 'tt33') : w === 'scope' ? (UNITS[k].s === GE ? 'k98s' : 'pu') : w);

// ---- 편제 (퀵배틀 구매 단위). u: 첫 유닛이 본부
const F = {
  ge_inf41: { s: GE, n: TR('보병소대 (4개 분대)'), y: [41, 42.9], u: ['g_hq', 'g_sq41', 'g_sq41', 'g_sq41', 'g_sq41', 'g_m50'] },
  ge_inf41w:{ s: GE, n: TR('소모된 보병소대 (3개 분대)'), y: [41, 42.9], u: ['g_hq', 'g_sq41', 'g_sq41', 'g_sq41', 'g_m50'] },
  ge_inf43: { s: GE, n: TR('척탄병소대'), y: [42.9, 45.4], u: ['g_hq', 'g_sq43', 'g_sq43', 'g_sq43'] },
  ge_pg:    { s: GE, n: TR('기갑척탄소대 (차량화)'), y: [42.5, 45.4], u: ['g_hq', 'g_pg', 'g_pg', 'g_pg', 'sdkfz251', 'sdkfz251', 'sdkfz251'] },
  ge_sturm: { s: GE, n: TR('돌격소대'), y: [44, 45.4], u: ['g_hq', 'g_sturm', 'g_sturm', 'g_sq43'] },
  ge_volk:  { s: GE, n: TR('국민돌격대 소대'), y: [44.8, 45.4], u: ['g_hq', 'g_volk', 'g_volk', 'g_volk'] },
  ge_pio:   { s: GE, n: TR('공병반'), y: [41, 45.4], u: ['g_hq', 'g_pio', 'g_pio'] },
  ge_coy:   { s: GE, n: TR('중대 본부 + 관측반'), y: [41, 45.4], u: ['g_cohq', 'g_fo'] },
  ge_mg41:  { s: GE, n: TR('중기관총반 ×2'), y: [41, 42.6], u: ['g_mg', 'g_mg'] },
  ge_mg43:  { s: GE, n: TR('중기관총반 ×2'), y: [42.6, 45.4], u: ['g_mg42', 'g_mg42'] },
  ge_mort:  { s: GE, n: TR('8cm 박격포반 ×2'), y: [41, 45.4], u: ['g_m81', 'g_m81'] },
  ge_schr:  { s: GE, n: TR('판처슈렉반 ×2'), y: [43.8, 45.4], u: ['g_schr', 'g_schr'] },
  ge_snip:  { s: GE, n: TR('저격조'), y: [41, 45.4], u: ['g_snip'] },
  ge_pak36: { s: GE, n: '3.7cm PaK 36 ×2', y: [41, 42.9], u: ['g_pak36', 'g_pak36'] },
  ge_pak38: { s: GE, n: '5cm PaK 38 ×2', y: [41.4, 44], u: ['g_pak38', 'g_pak38'] },
  ge_pak40: { s: GE, n: '7.5cm PaK 40 ×2', y: [42, 45.4], u: ['g_pak40', 'g_pak40'] },
  ge_88:    { s: GE, n: '8.8cm FlaK 36', y: [41, 45.4], u: ['g_88'] },
  ge_222:   { s: GE, n: TR('장갑정찰대'), y: [41, 44.9], u: ['sdkfz222', 'sdkfz222'] },
  ge_pz2:   { s: GE, n: TR('2호 전차 반소대'), y: [41, 43.5], u: ['pz2', 'pz2'] },
  ge_pz38:  { s: GE, n: TR('38(t) 전차소대'), y: [41, 42.9], u: ['pz38t', 'pz38t', 'pz38t'] },
  ge_pz35:  { s: GE, n: TR('35(t) 전차소대 ×5'), y: [41, 41.95], u: ['pz35t', 'pz35t', 'pz35t', 'pz35t', 'pz35t'] },
  ge_pz3j:  { s: GE, n: TR('3호 전차 J 소대'), y: [41, 42.9], u: ['pz3j', 'pz3j', 'pz3j'] },
  ge_pz3m:  { s: GE, n: TR('3호 전차 M 소대'), y: [42.4, 44], u: ['pz3m', 'pz3m', 'pz3m'] },
  ge_pz4f:  { s: GE, n: TR('4호 전차 F1 반소대'), y: [41, 42.9], u: ['pz4f1', 'pz4f1'] },
  ge_pz4g:  { s: GE, n: TR('4호 전차 G 소대'), y: [42.4, 43.6], u: ['pz4g', 'pz4g', 'pz4g'] },
  ge_pz4h:  { s: GE, n: TR('4호 전차 H 소대'), y: [43.3, 45.4], u: ['pz4h', 'pz4h', 'pz4h'] },
  ge_panther:{ s: GE, n: TR('판터 반소대'), y: [43.5, 45.4], u: ['panther', 'panther'] },
  ge_tiger: { s: GE, n: TR('티거 I'), y: [42.8, 45.4], u: ['tiger'] },
  ge_tiger2:{ s: GE, n: TR('티거 II'), y: [44.5, 45.4], u: ['tiger2'] },
  ge_stugb: { s: GE, n: TR('3호 돌격포 B ×2'), y: [41, 42.5], u: ['stug3b', 'stug3b'] },
  ge_stugg: { s: GE, n: TR('3호 돌격포 G ×2'), y: [42.9, 45.4], u: ['stug3g', 'stug3g'] },
  ge_marder:{ s: GE, n: TR('마르더 III ×2'), y: [42.4, 44.9], u: ['marder', 'marder'] },
  ge_hetzer:{ s: GE, n: TR('헤처 ×2'), y: [44.4, 45.4], u: ['hetzer', 'hetzer'] },
  ge_jpan:  { s: GE, n: TR('야크트판터'), y: [44.2, 45.4], u: ['jagdpanther'] },

  su_inf41: { s: SU, n: TR('소총소대'), y: [41, 42.9], u: ['s_hq', 's_sq41', 's_sq41', 's_sq41', 's_m50'] },
  su_inf41a:{ s: SU, n: TR('소총소대 (4월 편제, 4개 분대)'), y: [41, 41.99], u: ['s_hq', 's_sq41a', 's_sq41a', 's_sq41a', 's_sq41a', 's_m50'] },
  su_nkvd:  { s: SU, n: TR('내무인민위원부 소대'), y: [41, 42.9], u: ['s_hq', 's_nkvd', 's_nkvd', 's_nkvd'] },
  su_inf43: { s: SU, n: TR('소총소대'), y: [42.9, 45.4], u: ['s_hq', 's_sq43', 's_sq43', 's_sq43'] },
  su_smg:   { s: SU, n: TR('기관단총소대'), y: [42, 45.4], u: ['s_hq', 's_smg', 's_smg', 's_smg'] },
  su_guard: { s: SU, n: TR('근위소총소대'), y: [42.5, 45.4], u: ['s_hq', 's_guard', 's_guard', 's_guard'] },
  su_mil:   { s: SU, n: TR('민병소대'), y: [41, 42.9], u: ['s_hq', 's_mil', 's_mil', 's_mil'] },
  su_sap:   { s: SU, n: TR('돌격공병반'), y: [42, 45.4], u: ['s_hq', 's_sap', 's_sap'] },
  su_coy:   { s: SU, n: TR('중대 본부 + 관측반'), y: [41, 45.4], u: ['s_cohq', 's_fo'] },
  su_mg:    { s: SU, n: TR('맥심 기관총반 ×2'), y: [41, 45.4], u: ['s_mg', 's_mg'] },
  su_mort:  { s: SU, n: TR('82mm 박격포반 ×2'), y: [41, 45.4], u: ['s_m82', 's_m82'] },
  su_ptrd:  { s: SU, n: TR('대전차총반 ×2'), y: [41.7, 45.4], u: ['s_ptrd', 's_ptrd'] },
  su_snip:  { s: SU, n: TR('저격조'), y: [41, 45.4], u: ['s_snip'] },
  su_45:    { s: SU, n: TR('45mm 대전차포 ×2'), y: [41, 42.6], u: ['s_45', 's_45'] },
  su_45m:   { s: SU, n: '45mm M-42 ×2', y: [42.6, 45.4], u: ['s_45m', 's_45m'] },
  su_85:    { s: SU, n: TR('85mm 고사포 52-K'), y: [41, 45.4], u: ['s_85'] },
  su_zis2:  { s: SU, n: '57mm ZiS-2 ×2', y: [43.4, 45.4], u: ['s_zis2', 's_zis2'] },
  su_zis3:  { s: SU, n: '76mm ZiS-3 ×2', y: [42, 45.4], u: ['s_zis3', 's_zis3'] },
  su_recon: { s: SU, n: TR('차량화 정찰대'), y: [42.6, 45.4], u: ['ba64', 'm3a1', 's_smg'] },
  su_t26:   { s: SU, n: TR('T-26 소대'), y: [41, 42.9], u: ['t26', 't26', 't26'] },
  su_bt:    { s: SU, n: TR('BT-7 소대'), y: [41, 42.9], u: ['bt7', 'bt7', 'bt7'] },
  su_t60:   { s: SU, n: TR('T-60 소대'), y: [41.7, 43.6], u: ['t60', 't60', 't60'] },
  su_t70:   { s: SU, n: TR('T-70 소대'), y: [42.3, 44.5], u: ['t70', 't70', 't70'] },
  su_t34a:  { s: SU, n: TR('T-34 (1941) 소대'), y: [41, 42.9], u: ['t34a', 't34a', 't34a'] },
  su_t34b:  { s: SU, n: TR('T-34 (1943) 소대'), y: [42.6, 44.7], u: ['t34b', 't34b', 't34b'] },
  su_t3485: { s: SU, n: TR('T-34-85 소대'), y: [44.1, 45.4], u: ['t3485', 't3485', 't3485'] },
  su_kv:    { s: SU, n: 'KV-1', y: [41, 43.6], u: ['kv1'] },
  su_kv2:   { s: SU, n: 'KV-2', y: [41, 41.95], u: ['kv2'] },
  su_is2:   { s: SU, n: 'IS-2', y: [44.2, 45.4], u: ['is2'] },
  su_m4:    { s: SU, n: TR('셔먼 M4A2 소대'), y: [42.9, 45.4], u: ['m4a2', 'm4a2', 'm4a2'] },
  su_su76:  { s: SU, n: 'SU-76M ×2', y: [43, 45.4], u: ['su76', 'su76'] },
  su_su85:  { s: SU, n: 'SU-85 ×2', y: [43.6, 45.4], u: ['su85', 'su85'] },
  su_su100: { s: SU, n: 'SU-100', y: [44.9, 45.4], u: ['su100'] },
  su_isu:   { s: SU, n: 'ISU-152', y: [43.4, 45.4], u: ['isu152'] },
};
for (const k in F) F[k].c = F[k].u.reduce((a, x) => a + UNITS[x].c, 0);

// ---- 지도 밖 포병 (delay: 요청~시사 초, salvo: 일제사 발수, gap: 일제사 간격, n: 총 발수)
const ARTY = {
  a_81:  { s: GE, n: TR('8cm 박격포 소대'), y: [41, 45.4], c: 60, he: .53, cal: 81, delay: 70, salvo: 3, gap: 5, n_: 72, smoke: 1 },
  a_105: { s: GE, n: TR('10.5cm 곡사포 포대'), y: [41, 45.4], c: 130, he: 1.4, cal: 105, delay: 130, salvo: 4, gap: 11, n_: 60, smoke: 1 },
  a_150: { s: GE, n: TR('15cm 곡사포 포대'), y: [41, 45.4], c: 190, he: 4.4, cal: 150, delay: 170, salvo: 4, gap: 20, n_: 32 },
  a_neb: { s: GE, n: TR('15cm 네벨베르퍼'), y: [42, 45.4], c: 150, he: 2.4, cal: 150, delay: 180, salvo: 6, gap: 3, n_: 36, wide: 1.9 },
  b_82:  { s: SU, n: TR('82mm 박격포 중대'), y: [41, 45.4], c: 55, he: .42, cal: 82, delay: 100, salvo: 3, gap: 5, n_: 80 , smoke: 1 },
  b_120: { s: SU, n: TR('120mm 중박격포 포대'), y: [41, 45.4], c: 110, he: 1.6, cal: 120, delay: 130, salvo: 4, gap: 9, n_: 48, smoke: 1 },
  b_76:  { s: SU, n: TR('76mm 사단포 포대'), y: [41, 45.4], c: 85, he: .72, cal: 76, delay: 150, salvo: 4, gap: 7, n_: 72, smoke: 1 },
  b_122: { s: SU, n: TR('122mm 곡사포 포대'), y: [41, 45.4], c: 150, he: 3.6, cal: 122, delay: 190, salvo: 4, gap: 14, n_: 44, smoke: 1 },
  b_kat: { s: SU, n: TR('132mm 카추샤'), y: [41.7, 45.4], c: 190, he: 4.9, cal: 132, delay: 230, salvo: 8, gap: 1.6, n_: 48, wide: 2.6 },
};

// ---- 날씨
const WEATHER = {
  clear:  { n: TR('맑음'), vis: 2500, light: 1 },
  overcast: { n: TR('흐림'), vis: 1800, light: .85 },
  rain:   { n: TR('비'), vis: 900, light: .65, rain: 1 },
  snow:   { n: TR('눈'), vis: 600, light: .7, snow: 1 },
  fog:    { n: TR('짙은 안개'), vis: 220, light: .7 },
  dawn:   { n: TR('여명'), vis: 1000, light: .55 },
  night:  { n: TR('야간'), vis: 180, light: .22 },
};

// ---- 시나리오 (역사적 상황에서 착상한 가상의 교전)
const SCENARIOS = [
  { id: 's41b', par: -510, name: TR('국경의 아침'), place: TR('우크라이나 서부'), date: TR('1941년 6월 24일'), y: 41.5, att: GE, type: 'attack', turns: 30, theme: 'village', season: 'summer', weather: 'clear', seed: 4101, w: 720, h: 640,
    text: TR('국경 돌파 사흘째. 독일 기갑 선봉이 도로 교차점의 마을로 접근한다. 소련 소총병과 구형 전차가 막아섰지만, 후방에서 독일군이 아직 모르는 신형 전차가 올라오고 있다.'),
    f: [['ge_coy', 'ge_inf41', 'ge_inf41', 'ge_mg41', 'ge_pz3j', 'ge_pz38', 'ge_pak36'], ['su_coy', 'su_inf41', 'su_inf41', 'su_mg', 'su_45', 'su_t26', ['su_t34a', 5]]], a: [['a_105'], ['b_76']], xp: [3, 1] },
  { id: 's41x', par: 750, name: TR('라데히우 전차전'), place: TR('우크라이나 서부 라데히우'), date: TR('1941년 6월 23일'), y: 41.48, att: SU, type: 'attack', turns: 55, theme: 'village', season: 'summer', weather: 'clear', seed: 4177, w: 1536, h: 1536,
    big: { vil: [[.31, .5, 135, TR('라데히우'), 4, .45], [.44, .19, 64, TR('북쪽 마을'), 2], [.45, .81, 58, TR('남쪽 농장'), 2], [.87, .52, 50, '', 0]], rds: [[[-.01, .55], 0, [.55, .46], 3, [1.01, .5]], [[.3, -.01], [.33, .25], 0, [.29, .78], [.34, 1.01]], [0, [.36, .33], 1, [.78, .16], [1.01, .2]], [0, [.39, .66], 2, [.8, .84], [1.01, .8]], [1, [.55, .46], 2]], hill: [[.38, .5, .32, .68, 3], [.12, .5, .74, .92, 1]] },
    text: TR('대대급 전투, 1.5km 전장. 독일 전차부대가 새벽에 라데히우를 차지했다. 소련 기계화군단이 되찾으러 동쪽에서 밀려온다. 트인 밭에서는 1km 밖에서도 포탄이 날아온다. 능선 뒤로 움직이고, 보병이 따라올 시간을 벌어라.'),
    hist: [TR('국경 전투 이틀째, 독일 제11기갑사단과 소련 제15기계화군단의 제10전차사단이 라데히우에서 맞붙었다. 소련 사단은 첫 전투에서 전차 46대를 잃고 독일 전차 5대를 부쉈다고 전해진다.'), TR('독일: 제11기갑사단(제15기갑연대). 소련: 제10전차사단의 BT-7, T-34와 차량화소총병.'), TR('이 전투의 자세한 부대 배치는 확인하지 못했다. 병력은 대대급으로 줄여 당시 편제에 맞춰 짰고, 마을, 길, 숲의 배치는 지어낸 것이다. 고도는 라데히우 근처의 오늘날 지형이다.')],
    f: [['ge_coy', 'ge_inf41', 'ge_inf41', 'ge_inf41', 'ge_mg41', 'ge_mort', 'ge_pz3j', 'ge_pz4f', 'ge_pak36', 'ge_pak38', 'ge_88', ['ge_pz2', 8], ['ge_pz3j', 14]], ['su_coy', 'su_inf41', 'su_inf41', 'su_inf41', 'su_inf41', 'su_mg', 'su_mort', 'su_45', 'su_bt', 'su_bt', 'su_t34a', 'su_t34a', ['su_bt', 6], ['su_inf41', 6], ['su_inf41', 8], ['su_t34a', 12]]], a: [['a_105', 'a_81'], ['b_76', 'b_122']], xp: [3, 1] },
  { id: 's41r', par: 190, name: TR('도로 위의 거인'), place: TR('리투아니아 라세이냐이'), date: TR('1941년 6월 24일'), y: 41.49, att: GE, type: 'attack', turns: 30, theme: 'forest', season: 'summer', weather: 'clear', seed: 4131, w: 680, h: 600, names: [TR('교차로 마을')], road: 'su_kv2',
    text: TR('독일 제6기갑사단의 보급로 한가운데에 소련 중전차 한 대가 버티고 섰다. 35(t)의 37mm 포로는 장갑을 뚫을 수 없다. 숲으로 다가가 주의를 끌고, 8.8cm 고사포와 공병으로 끝내야 한다.'),
    hist: [TR('6월 23일 소련 제2전차사단이 제6기갑사단을 들이받았고, 이튿날 KV 한 대가 라우스 전투단의 뒷길을 하루 가까이 막았다. 5cm 대전차포 4문과 8.8cm 1문이 당했고, 공병의 야간 폭파도 실패했다.'), TR('독일: 제11기갑연대의 35(t), 제57기갑공병대대, 제41대전차대대, 제411고사포연대. 소련: 제2전차사단 KV와 차량화소총병.'), TR('전차는 KV-1이라는 기록과 KV-2라는 기록이 엇갈려 KV-2로 정했다. 실제로는 거의 혼자였고, 게임에서도 소총소대 하나만 곁에 두었다. 병력은 독일군이 압도한다.')],
    f: [['ge_coy', 'ge_inf41', 'ge_pio', 'ge_mg41', 'ge_pz35', 'ge_pak38', 'ge_88'], ['su_coy', 'su_kv2', 'su_inf41']], a: [['a_105'], ['b_82']], xp: [3, 2] },
  { id: 's41y', par: 800, name: TR('근위대의 탄생'), place: TR('스몰렌스크 옐냐 북서방'), date: TR('1941년 8월 30일'), y: 41.66, att: SU, type: 'attack', turns: 34, theme: 'village', season: 'summer', weather: 'overcast', seed: 4142, w: 760, h: 680, names: [TR('사드키 마을')],
    text: TR('오전 7시 30분, 포병 준비사격이 독일군 전선을 덮는다. 한 달 넘게 버텨 온 독일 보병은 얇게 늘어서 있다. 돌출부의 목을 자르려면 사드키를 뚫어야 한다.'),
    hist: [TR('소련 제24군이 옐냐 돌출부를 남북에서 잘라 들어간 첫날이다. 북쪽에서는 제100, 제107소총사단이 제102전차사단의 지원을 받아 사드키 일대 4km 정면을 쳤다. 9월 6일 옐냐를 되찾았고, 제100사단은 첫 근위사단이 되었다.'), TR('독일: 제137보병사단의 보병중대와 배속 중기관총, 3.7cm 대전차포. 소련: 소총대대의 주공 중대와 82mm 박격포, 군 포병과 카추샤.'), TR('제102전차사단이 이날 쓴 전차의 종류는 확인하지 못해 당시 흔하던 T-26으로 넣었다. 독일 소대는 소모를 반영해 일부를 3개 분대로 줄였다.')],
    f: [['ge_coy', 'ge_inf41', 'ge_inf41w', 'ge_mg41', 'ge_pak36', 'ge_mort', ['ge_inf41w', 10]], ['su_coy', 'su_inf41', 'su_inf41', 'su_inf41', 'su_inf41', 'su_mg', 'su_mort', 'su_t26']], a: [['a_81'], ['b_76', 'b_122', 'b_kat']], xp: [2, 2] },
  { id: 's41k', par: -780, name: TR('카투코프의 매복'), place: TR('므첸스크 남서방 페르비 보인'), date: TR('1941년 10월 6일'), y: 41.76, att: GE, type: 'attack', turns: 32, theme: 'village', season: 'autumn', weather: 'overcast', seed: 4153, w: 880, h: 720, names: [TR('페르비 보인')],
    text: TR('오룔을 떠난 독일 제4기갑사단이 므첸스크 가도를 달린다. 길가의 숲에는 T-34가 숨어 있다. 소련군은 먼저 쏘지 말고 끌어들인 뒤 옆구리를 쳐라. 독일군의 5cm 포는 가까이에서만 통한다.'),
    hist: [TR('카투코프의 제4전차여단이 툴라로 향하던 제4기갑사단을 막아선 전투다. 라브리넨코 중위의 T-34 4대가 숲에서 나와 측면을 쳤다. 구데리안은 이날 T-34의 우위가 처음 뚜렷이 드러났다고 적었다. 그날 밤 첫눈이 내렸다.'), TR('독일: 제35기갑연대의 3호·4호 전차, 소총병, 8.8cm 고사포. 소련: 전차 약 60대(KV 7, T-34 22, 나머지 BT-7)를 가진 여단과 그 차량화소총대대.'), TR('격파 기록은 양쪽이 크게 다르다. 게임에서는 중대급으로 줄였고, 라브리넨코 소대는 5턴에 북쪽 숲에서 나타난다.')],
    f: [['ge_coy', 'ge_inf41w', 'ge_inf41w', 'ge_mg41', 'ge_pz3j', 'ge_pz3j', 'ge_pz4f', 'ge_pak38', 'ge_88', ['ge_pz3j', 6]], ['su_coy', 'su_inf41a', 'su_mg', 'su_45', 'su_bt', 'su_t34a', ['su_t34a', 5, .1], ['su_kv', 10]]], a: [['a_105'], ['b_82']], xp: [3, 2] },
  { id: 's41t', par: -820, name: TR('무기 공장의 도시'), place: TR('툴라 남쪽 외곽'), date: TR('1941년 10월 30일'), y: 41.83, att: GE, type: 'attack', turns: 34, theme: 'town', season: 'autumn', weather: 'dawn', seed: 4164, w: 760, h: 680, names: [TR('노동자 주택가')], ditch: [.42, -.05, .8],
    text: TR('새벽 5시 30분. 진흙을 뚫고 온 독일 선봉이 툴라를 단숨에 빼앗으려 한다. 막아선 것은 공장 노동자들과 내무부 병력, 그리고 포신을 낮춘 고사포다. 대전차호 때문에 전차는 큰길과 남쪽 끝으로만 들어갈 수 있다.'),
    hist: [TR('에버바흐 전투단과 그로스도이칠란트 연대가 툴라 남쪽 노동자 주택가를 공격했다. 시민들이 판 대전차호와 85mm 고사포, 노동자 연대가 네 차례의 전차 공격을 막았고, 오후에 제32전차여단이 도착했다.'), TR('독일: 소모된 그로스도이칠란트 보병과 제3기갑사단 전차. 소련: 툴라 노동자 연대(약 1500명), 내무인민위원부 연대, 제732고사포연대, 제32전차여단(T-34 7대와 T-60 22대 등).'), TR('하루의 전투를 30여 분으로 압축해 오후에 온 소련 전차를 12턴 증원으로 넣었다. 전날 밤 그로스도이칠란트의 한 중대는 60명만 남아 있어 독일 소대를 3개 분대로 했다.')],
    f: [['ge_coy', 'ge_inf41w', 'ge_inf41w', 'ge_inf41w', 'ge_pio', 'ge_mg41', 'ge_pz3j', 'ge_pz2'], ['su_coy', 'su_mil', 'su_mil', 'su_mil', 'su_mil', 'su_nkvd', 'su_nkvd', 'su_mg', 'su_mg', 'su_85', 'su_85', ['su_t34a', 12], ['su_t60', 12]]], a: [['a_105'], ['b_82', 'b_76']], xp: [3, 2] },
  { id: 's41d', par: 820, name: TR('철길 건널목'), place: TR('볼로콜람스크 두보세코보'), date: TR('1941년 11월 16일'), y: 41.88, att: GE, type: 'attack', turns: 30, theme: 'steppe', season: 'winter', weather: 'overcast', seed: 4175, w: 800, h: 680, names: [TR('두보세코보 대피역')], rail: .56,
    text: TR('얼어붙은 들판 너머로 독일 전차가 다가온다. 소련 소총중대에는 대전차포가 없다. 갓 받은 대전차총 몇 정과 대전차 수류탄, 그리고 철둑이 전부다. 모스크바까지 남은 거리는 약 100km.'),
    hist: [TR('판필로프 소장의 제316소총사단 제1075연대가 독일 제2기갑사단의 공격을 받았다. 연대장은 제4중대가 100명 넘게 잃으면서도 전차 몇 대를 부쉈다고 증언했다. 독일군은 그날 목표를 이루었다.'), TR('독일: 제2기갑사단의 전차와 소총병. 소련: 약 130명으로 다시 채운 제4중대와 첫 PTRD 대전차총.'), TR('영웅 28명이 전차 18대를 부쉈다는 이야기는 신문이 만든 것으로 1948년 소련 검찰 조사에서 밝혀졌다. 게임은 실제 중대 병력을 따랐고 사단 포병의 지원을 더했다.')],
    f: [['ge_coy', 'ge_inf41w', 'ge_inf41w', 'ge_mg41', 'ge_pz3j', 'ge_pz3j', 'ge_pz2', ['ge_pz4f', 6], ['ge_inf41w', 6]], ['su_coy', 'su_inf41', 'su_inf41', 'su_inf41', 'su_mg', 'su_ptrd', 'su_ptrd']], a: [['a_105', 'a_81'], ['b_76', 'b_82']], xp: [3, 3] },
  { id: 's41m', par: 770, name: TR('영하 30도'), place: TR('모스크바 북서방'), date: TR('1941년 12월 8일'), y: 41.95, att: SU, type: 'attack', turns: 32, theme: 'forest', season: 'winter', weather: 'snow', seed: 4122, w: 680, h: 640,
    text: TR('동계 반격. 얼어붙은 숲을 뚫고 나온 소련 사단이 독일군이 버티는 마을을 노린다. 짧은 시계와 눈이 공격자를 가려 준다.'),
    f: [['ge_coy', 'ge_inf41w', 'ge_inf41w', 'ge_inf41w', 'ge_mg41', 'ge_mg41', 'ge_mort', 'ge_pak38', ['ge_pz4f', 4]], ['su_coy', 'su_inf41', 'su_inf41', 'su_inf41', 'su_mg', 'su_ptrd', 'su_t34a', 'su_t60']], a: [['a_81', 'a_105'], ['b_82', 'b_76']], xp: [2, 2] },
  { id: 's42s', par: -570, name: TR('공장 지구'), place: TR('스탈린그라드'), date: TR('1942년 10월 14일'), y: 42.8, att: GE, type: 'attack', turns: 35, theme: 'city', season: 'autumn', weather: 'overcast', seed: 4210, w: 480, h: 480,
    text: TR('무너진 공장과 주택 사이의 근접전. 건물 하나, 층 하나를 두고 싸운다. 기관단총과 수류탄, 공병이 승부를 가른다.'),
    f: [['ge_coy', 'ge_inf41w', 'ge_inf41w', 'ge_pio', 'ge_pio', 'ge_mg43', 'ge_pz4g'], ['su_coy', 'su_smg', 'su_guard', 'su_guard', 'su_sap', 'su_mg', 'su_ptrd', 'su_snip', 'su_45m', ['su_t34b', 10]]], a: [['a_105'], ['b_120']], xp: [3, 2] },
  { id: 's43k', par: 320, name: TR('되돌아온 겨울'), place: TR('하리코프 남방'), date: TR('1943년 2월 22일'), y: 43.15, att: GE, type: 'meeting', turns: 30, theme: 'steppe', season: 'winter', weather: 'overcast', seed: 4302, w: 880, h: 680,
    text: TR('연료가 바닥난 소련 기동집단의 측면을 독일 기갑이 후려친다. 눈 덮인 벌판에서 양측 기갑이 마을과 고지를 향해 동시에 달려든다.'),
    f: [['ge_coy', 'ge_pg', 'ge_mg43', 'ge_pz4g', 'ge_pz3m', ['ge_tiger', 5]], ['su_coy', 'su_smg', 'su_inf43', 'su_ptrd', 'su_guard', 'su_t34b', 'su_t34b', 'su_t70', 'su_45m', ['su_t34b', 5]]], a: [['a_105'], ['b_82']], xp: [3, 2] },
  { id: 's43z', par: 820, name: TR('밀밭의 강철'), place: TR('쿠르스크 돌출부 남부'), date: TR('1943년 7월 12일'), y: 43.55, att: SU, type: 'attack', turns: 30, theme: 'steppe', season: 'summer', weather: 'clear', seed: 4307, w: 960, h: 720,
    text: TR('끝없는 밀밭 위로 소련 전차 제대가 돌격한다. 거리를 좁히지 못하면 독일 장포신 화포에 먼저 무너진다. 굴곡과 연막을 활용하라.'),
    f: [['ge_coy', 'ge_pg', 'ge_mg43', 'ge_pz4h', 'ge_pak40', 'ge_tiger', ['ge_tiger', 3], ['ge_pz4h', 9]], ['su_coy', 'su_guard', 'su_guard', 'su_smg', 'su_t34b', 'su_t34b', 'su_t34b', 'su_su76', 'su_zis3', ['su_t34b', 5], ['su_kv', 7]]], a: [['a_81', 'a_105'], ['b_122', 'b_kat']], xp: [3, 3] },
  { id: 's44b', par: -540, name: TR('늪지의 여름'), place: TR('벨라루스 보브루이스크 부근'), date: TR('1944년 6월 25일'), y: 44.5, att: SU, type: 'attack', turns: 32, theme: 'marsh', season: 'summer', weather: 'overcast', seed: 4406, w: 800, h: 680,
    text: TR('독일군이 통과 불가로 여긴 늪을 건너 소련군이 나타났다. 다리와 마을을 장악해 퇴로를 끊어라. 독일군은 증원이 올 때까지 버텨야 한다.'),
    f: [['ge_coy', 'ge_inf43', 'ge_inf43', 'ge_mg43', 'ge_schr', 'ge_pak40', 'ge_mort', ['ge_pg', 11], ['ge_stugg', 6]], ['su_coy', 'su_guard', 'su_inf43', 'su_sap', 'su_mg', 'su_t3485', 'su_su85', 'su_isu', ['su_t3485', 4], ['su_guard', 4]]], a: [['a_81'], ['b_122', 'b_120']], xp: [2, 3] },
  { id: 's44h', par: 570, name: TR('푸스타의 진흙'), place: TR('헝가리 데브레첸 평원'), date: TR('1944년 10월 12일'), y: 44.8, att: GE, type: 'meeting', turns: 30, theme: 'village', season: 'autumn', weather: 'rain', seed: 4410, w: 880, h: 680,
    text: TR('비에 젖은 평원에서 벌어진 기동전. 진흙에 빠진 중전차는 움직이지 않는 표적일 뿐이다.'),
    f: [['ge_coy', 'ge_pg', 'ge_mg43', 'ge_panther', 'ge_pz4h', 'ge_hetzer'], ['su_coy', 'su_smg', 'su_inf43', 'su_t3485', 'su_m4', 'su_su76', 'su_zis3']], a: [['a_neb'], ['b_120']], xp: [2, 2] },
  { id: 's45b', par: 560, name: TR('마지막 고지'), place: TR('베를린 동방'), date: TR('1945년 4월 17일'), y: 45.3, att: SU, type: 'attack', turns: 35, theme: 'town', season: 'spring', weather: 'dawn', seed: 4504, w: 760, h: 680,
    text: TR('베를린으로 가는 마지막 방어선. 소년과 노인까지 끌어모은 수비대가 판처파우스트를 들고 폐허에서 기다린다.'),
    f: [['ge_coy', 'ge_volk', 'ge_volk', 'ge_sturm', 'ge_mg43', 'ge_schr', 'ge_88', 'ge_hetzer', ['ge_tiger2', 7]], ['su_coy', 'su_guard', 'su_guard', 'su_smg', 'su_sap', 'su_mg', 'su_t3485', 'su_isu', ['su_is2', 5], ['su_t3485', 9]]], a: [['a_105', 'a_81'], ['b_kat', 'b_122']], xp: [2, 3] },
];
// 엔진 소리 종류: di 디젤, ga 대형 휘발유, ca 소형·차륜
for (const [k, u] of Object.entries(UNITS)) if (u.cls === 'veh') u.en = ['t34a', 't34b', 't3485', 'kv1', 'kv2', 'is2', 'su85', 'su100', 'isu152', 'm4a2'].includes(k) ? 'di' : u.kind === 'car' || u.kind === 'ht' || ['t60', 't70', 'su76', 't26', 'pz2', 'pz35t', 'pz38t', 'marder', 'hetzer'].includes(k) ? 'ca' : 'ga';
