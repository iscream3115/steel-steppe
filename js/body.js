'use strict';
// 병사마다의 체력과 안정도 (README '체력과 안정도')
// m.ti: 지친 정도 0(다 쉼)~100(탈진). u.fat는 서 있는 병사들의 평균이고, 달리기를 늦추는 것과 AI는 전처럼 이것을 본다
// m.jt: 흔들린 정도 0~110. 분대가 받은 제압(u.supp)을 탄과 포탄이 가까웠던 병사에게 더 얹는다. 평균은 u.supp와 같다. 고착, 공황, 패주는 전처럼 u.supp로 정한다
const VIGOR = {
  rest: .55, // 가만히 있거나 천천히 걸을 때 1초에 돌아오는 체력
  man: .15, // 병사마다 다른 정도 (체력이 줄고 차는 빠르기, 흔들림이 가라앉는 빠르기에 ±)
  wind: 16, // 탈진한 병사가 숨을 고르고 침착하게 겨누기까지 더 걸리는 시간(초). 쉰 병사는 8초
  sway: .5, // 탈진한 병사의 탄이 침착해진 뒤에도 더 퍼지는 몫
  prop: { heavy: .3, low: .7 }, // 삼각대에 얹은 총, 엎드리거나 참호와 창턱에 받친 총은 숨에 덜 흔들린다
  far: .3, crack: 1.6, // 옆 전우에게 간 사격에도 이만큼은 놀란다. 탄이 이 거리(m)를 스치면 크게 흔들린다
  // 총탄의 제압을 엄폐에 따라 받는 몫. 구덩이와 참호(내다볼 때, 고개를 숙였을 때), 벽돌집과 나무집, 트인 땅(서거나 뛸 때, 앉을 때, 엎드리거나 길 때). 트인 땅의 몫은 숲이나 밭의 엄폐만큼 다시 준다
  hole: .55, duck: .4, brick: .5, wood: .65, up: 1.35, knee: 1.15, low: 1,
  lull: .15, // 구덩이, 참호, 건물 안에서는 사격이 이어져도 이만큼은 가라앉는다. 밖에서는 1.5초 동안 총탄과 포탄이 없어야 가라앉는다
};
Object.assign(Sim.prototype, {
  tired(u, m) { return m ? m.ti ?? u.fat ?? 0 : 0; },
  shaken(u, m) { return m ? m.jt ?? u.supp : u.supp; },
  // 화면에 보일 값. 체력과 안정도 모두 1이 가장 좋다
  vital(u, m) { return { sta: 1 - this.tired(u, m) / 100, calm: 1 - Math.min(100, this.shaken(u, m)) / 100 }; },
  // k: 1초에 지치는 정도(빼기면 쉰다). kg: 든 총의 무게를 따진다
  tire(u, k, kg) {
    let s = 0, n = 0; for (let i = 0; i < u.men.length; i++) {
      const m = u.men[i]; if (!m.ok) continue; const e = 1 + VIGOR.man * (2 * hash2(u.id, i, 21) - 1); let f = this.tired(u, m);
      if (k > 0) f += k * DT / e * (kg ? .55 + .45 * Math.min(SA[m.w].kg, 16) / 4.6 : 1); else if (!(m.v > 2)) f += k * DT * e; // 자리로 뛰어가는 병사는 쉬지 못한다
      m.ti = clamp(f, 0, 100); s += m.ti; n++;
    }
    if (n) u.fat = s / n;
  },
  // 제압 v를 병사들에게 나눈다. W: 병사마다의 몫. 없으면 고르게
  jolt(u, v, W) {
    let s = 0, n = 0; if (W) for (let i = 0; i < u.men.length; i++) if (u.men[i].ok) { s += W[i]; n++; }
    for (let i = 0; i < u.men.length; i++) { const m = u.men[i]; if (m.ok) m.jt = Math.min(110, this.shaken(u, m) + v * (s > 0 ? W[i] * n / s : 1)); }
  },
  // 몸을 가린 것: 2 고개를 숙인 구덩이, 1 구덩이나 참호, 3 벽돌집, 4 나무집, 0 트인 땅
  shelter(u, m) {
    if (m.v > .5 && !m.tn) return 0; const b = this.map.inB(m.x, m.y); if (b) return b.kind === 'brick' ? 3 : 4;
    return m.tn || m.cv === 1 || this.map.fort[this.map.ci(m.x, m.y)] ? this.eff(m) === POSE.HOLED || m.p === POSE.PRONE ? 2 : 1 : 0;
  },
  // 총탄 제압을 받는 몫. 진영이나 공격과 수비로 가르지 않는다
  guard(u, m) {
    const V = VIGOR, k = this.shelter(u, m); if (k) return [0, V.hole, V.duck, V.brick, V.wood][k];
    return (m.p === POSE.PRONE || m.p === POSE.CRAWL ? V.low : m.p === POSE.KNEEL || m.p === POSE.WCL ? V.knee : V.up) * (1 - this.map.cover(m.x, m.y) * .45);
  },
  // 총탄에 눌린다. W: 탄이 가까웠던 몫. 분대가 받는 양은 병사들의 평균이다
  underFire(u, v, W) {
    let a = 0, n = 0; for (let i = 0; i < u.men.length; i++) { const m = u.men[i]; if (!m.ok) continue; const g = this.guard(u, m); a += g; n++; W[i] *= g; }
    if (n) this.addSupp(u, v * a / n, W);
  },
  // 사격을 받는 동안 가라앉는 몫: 가린 병사의 비율만큼
  lull(u) { let k = 0, n = 0; for (const m of u.men) if (m.ok) { n++; if (this.shelter(u, m)) k++; } return n ? VIGOR.lull * k / n : 0; },
  settleDown(u, v) { for (let i = 0; i < u.men.length; i++) { const m = u.men[i]; if (m.ok) m.jt = Math.max(0, Math.min(110, this.shaken(u, m)) - v * (1 + VIGOR.man * (2 * hash2(u.id, i, 23) - 1))); } },
  // 한 점(터진 자리, 쓰러진 전우)에서 가까울수록 큰 몫
  byDist(u, x, y, r) { return u.men.map(m => VIGOR.far + Math.exp(-dist2d(m.x, m.y, x, y) / r)); },
  // 날아간 탄들의 길에서 가까울수록 큰 몫. P: 탄이 닿은 자리 [x, y, z, k, …]
  byShots(u, x, y, P) {
    return u.men.map(m => { let w = VIGOR.far; if (!m.ok) return w; const ex = m.x - x, ey = m.y - y; for (let j = 0; j < P.length; j += 4) { const dx = P[j] - x, dy = P[j + 1] - y, q = clamp((ex * dx + ey * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(ex - dx * q, ey - dy * q); if (d < 9) w += Math.exp(-d / VIGOR.crack); } return w; });
  },
  // 숨이 조준을 흔드는 정도 0~1. 받친 총은 덜하다
  puff(u, m) { const f = this.tired(u, m) / 100; return !f ? 0 : f * (this.D(u).heavy && !this.D(u).mort && u.dep >= 1 && m === u.men.find(q => q.ok) ? VIGOR.prop.heavy : m.cv === 1 || m.tn || m.wi >= 0 || m.p === POSE.PRONE ? VIGOR.prop.low : 1); },
});
