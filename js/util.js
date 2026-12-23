'use strict';
// 공용 수학 / 난수 유틸리티
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist2d = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
// a 에서 b 로 가는 최단 각도차 (-PI..PI)
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function lerpAng(a, b, t) { return a + angDiff(a, b) * t; }

// 번역: TR('원문') 또는 TR`원문 ${값}`. HTML 은 태그 사이의 글만 옮긴다. '§' 뒤는 같은 말을 구별하는 표시다.
// 한국어이거나 시험(node)에서는 원문을 그대로 쓴다. 사전에 없는 글은 원문으로 나오고 TR.miss 에 모인다.
const TR = (() => {
  const lang = typeof LANG === 'undefined' ? 'ko' : LANG, D = lang === 'ko' ? null : LANGS[lang], K = /[가-힣]/, C = new Map(), miss = new Set();
  const day = { en: (y, m, d) => `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`, ru: (y, m, d) => `${d} ${['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][m - 1]} ${y} г.`, zh: (y, m, d) => `${y}年${m}月${d}日`, ja: (y, m, d) => `${y}年${m}月${d}日` };
  const text = t => {
    if (!K.test(t)) return t;
    const [, a, k, b] = /^([\s·]*)([^]*?)(\s*)$/.exec(t), q = /^(\d+)년 (\d+)월 (\d+)일$/.exec(k); if (q) return a + day[lang](+q[1], +q[2], +q[3]) + b;
    const id = [], key = k.replace(/\{(\d+)\}/g, (_, n) => { let i = id.indexOf(n); if (i < 0) i = id.push(n) - 1; return `{${i}}`; }), v = D[key];
    if (v === undefined) { miss.add(key); return t.replace(/§.*/, ''); }
    return a + v.replace(/\{(\d+)\}/g, (_, i) => `{${id[i]}}`) + b;
  };
  const html = s => s.split(/(<(?!\/?b>|br>)[^>]*>)/).map((p, i) => i % 2 ? p.replace(/(title|aria-label)="([^"{]+)"/g, (_, n, v) => `${n}="${text(v)}"`) : text(p)).join('');
  const tr = (s, ...v) => {
    if (typeof s === 'string') { if (!D) return s.replace(/§.*/, ''); let r = C.get(s); if (r === undefined) C.set(s, r = html(s)); return r; }
    if (!D) return s.reduce((a, t, i) => a + v[i - 1] + t);
    let r = C.get(s); if (!r) C.set(s, r = html(s.reduce((a, t, i) => a + `{${i - 1}}` + t)).split(/\{(\d+)\}/));
    let o = r[0]; for (let i = 1; i < r.length; i += 2) o += v[r[i]] + r[i + 1]; return o;
  };
  tr.miss = miss; tr.lang = lang;
  // 다른 언어로 저장한 이름을 지금 언어로 바꾼다
  tr.re = s => {
    if (typeof s !== 'string' || typeof LANGS === 'undefined') return s; const n = /\d+/.exec(s), g = n && s.replace(n[0], '{0}'); let k = K.test(s) ? s : null, h = 0;
    for (const l in LANGS) { if (k) break; for (const q in LANGS[l]) { if (LANGS[l][q] === s) { k = q; break; } if (g && LANGS[l][q] === g) { k = q; h = 1; break; } } }
    if (!k) return s; if (!h && g && K.test(s) && !(D && D[k])) { k = g; h = 1; if (s === g) h = 0; }
    const r = D ? D[k] === undefined ? tr(k) : D[k] : k.replace(/§.*/, ''); return h ? r === g && !D ? s : (D && D[g] || r).replace('{0}', n[0]) : r;
  };
  return tr;
})();

class RNG {
  constructor(s) { this.s = (s >>> 0) || 1; }
  next() {
    this.s = (this.s + 0x6D2B79F5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(TAU * this.next()); }
}

function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), a), lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), a), b);
}
function fbm(x, y, s, oct = 4) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { v += a * vnoise(x, y, s + i * 17); n += a; x *= 2.03; y *= 2.03; a *= 0.5; }
  return v / n;
}
