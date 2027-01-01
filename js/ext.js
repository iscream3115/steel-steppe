'use strict';
// 외부에서 만든 고해상도 차량 모델. tools/mesh 로 줄이고 구운 것을 차종별 js/m_<차종>.js 에 담아 두고, 화면에 필요할 때만 불러온다.
// 판정은 모든 차량이 js/armor.js 의 장갑 모델로 하고, 여기서는 보이는 모습과 탄흔이 붙는 표면만 맡는다.
// 화포는 EXT_GUN 에 모양 이름(data.js 의 look)으로 적는다. 부품은 받침, 윗부분, 포신, 방패·다리·바퀴 좌우로 나뉘고 js/world.js 의 putGunX 가 놓는다
// 병사가 드는 화기는 EXT_ARM 에 화기 이름(SA 의 키)과 모델 이름을 적는다. 원점과 방향은 js/infantry.js 의 buildWeapon 과 같다
// 재질 50 고정부 51 궤도(외곽선을 따라 돈다) 52 바퀴(굴러간다)
const EXT_LIST = ['t3485', 't34b', 't34a', 'pz4f1', 'pz3j', 'pz38t', 't26', 't60', 'kv1', 'bt7', 'pz2', 'stug3b', 'sdkfz222', 'sdkfz251', 'pz35t', 'kv2', 'pz4g', 'pz3m', 'pz4h', 'su85', 'su100', 'tiger', 'm4a2', 'stug3g', 'panther', 'hetzer', 'su76', 'is2', 'marder', 'isu152', 'tiger2', 't70', 'ba64', 'm3a1', 'jagdpanther'], EXT_GUN = ['pak36', 'pak38', 'flak88', 'pak40', 'zis3', 'g45', 'aa85', 'zis2'], EXT_ARM = { k98: 'k98', k98s: 'k98', mp40: 'mp40' }, EXT_DATA = {}, EXT_LUM = .86, ARM_LUM = [1, 1, 1, 7]; // EXT_LUM: 텍스처 밝기 보정
const Ext = {
  M: {}, off: 0, NB: 96, // 바퀴는 한쪽에 14개까지(uWh)
  has(k) { return EXT_LIST.includes(k) || EXT_GUN.includes(k) || Object.values(EXT_ARM).includes(k); },
  // 손에 드는 화기의 묶음. near: 아주 가까이서 볼 때. 아직 없으면 null
  arm(w, R, near) { const m = EXT_ARM[w] && this.get(EXT_ARM[w], R); return m ? m.lod[near ? 0 : 1] : null; },
  // 준비됐으면 모델, 아니면 불러오기를 시작하고 null
  get(k, R) { if (!this.has(k) && PLANE_API.has(k)) return this.M[k] || (this.M[k] = PLANE_API.make(k, R)); /* 코드로 만든 비행기와 폭탄 */ if (this.off || !this.has(k)) return null; const m = this.M[k]; if (m) return m.ok ? m : null; const o = this.M[k] = { ok: 0 }; const s = document.createElement('script'); s.src = 'js/m_' + k + '.js'; s.onload = () => this.build(k, o, R).catch(e => { o.err = e; console.warn('모델을 읽지 못해 기본 모델을 쓴다', k, e); }); s.onerror = () => { o.err = 1; }; document.head.append(s); return null; },
  bytes(b) { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; },
  // 바퀴들을 감싼 궤도 안쪽 선을 같은 간격 NB개 점으로 만든다. 진행 방향은 차가 앞으로 갈 때 궤도가 도는 쪽
  belt(wh) {
    const P = []; for (let i = 0; i < 720; i++) { const a = -i / 720 * TAU, c = Math.cos(a), s = Math.sin(a); let b = null, h = -1e9; for (const w of wh) { const q = w[0] * c + w[1] * s + w[2]; if (q > h) { h = q; b = w; } } P.push([b[0] + c * b[2], b[1] + s * b[2]]); }
    const L = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; L.push(L[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); } const T = L[P.length], out = new Float32Array(this.NB * 2); let j = 0;
    for (let i = 0; i < this.NB; i++) { const s = i / this.NB * T; while (L[j + 1] < s) j++; const f = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]), a = P[j], b = P[(j + 1) % P.length]; out[i * 2] = a[0] + (b[0] - a[0]) * f; out[i * 2 + 1] = a[1] + (b[1] - a[1]) * f; } return { p: out, L: T };
  },
  beltS(B, x, y) { let bd = 1e9, bs = 0; const n = this.NB, p = B.p; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[i * 2], ay = p[i * 2 + 1], dx = p[j * 2] - ax, dy = p[j * 2 + 1] - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), d = Math.hypot(ax + dx * t - x, ay + dy * t - y); if (d < bd) { bd = d; bs = (i + t) / n * B.L; } } return bs; },
  // 압축된 정점 → 엔진 정점 10개 값. 색 자리에 (u, v, 궤도 위치 또는 바퀴 번호)를 넣는다
  geo(buf, D, B) {
    const dv = new DataView(buf.buffer), out = [[], [], []], G = D.gun; let o = 0;
    for (let l = 0; l < 5; l++) {
      const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true); o += 8; const vs = o; o += nv * 14; const A = new Float32Array(nv * 10), pv = l === 1 || l === 2 ? D.piv : [0, 0];
      for (let i = 0; i < nv; i++) { const q = vs + i * 14, a = i * 10; A[a] = dv.getInt16(q, true) / 5000 - pv[0]; A[a + 1] = dv.getInt16(q + 2, true) / 5000 - pv[1]; A[a + 2] = dv.getInt16(q + 4, true) / 5000 - (pv[2] || 0); A[a + 3] = dv.getInt8(q + 6) / 127; A[a + 4] = dv.getInt8(q + 7) / 127; A[a + 5] = dv.getInt8(q + 8) / 127; A[a + 6] = dv.getUint16(q + 10, true) / 65535; A[a + 7] = dv.getUint16(q + 12, true) / 65535; if (l === 3 && !G) { A[a + 8] = this.beltS(B, A[a], A[a + 1]); A[a + 9] = 51; } else if (l === 4) { const wn = dv.getUint8(q + 9); A[a + 8] = wn ? wn - 1 : this.wheel(D.wh, A[a], A[a + 1]); A[a + 9] = 52; } else A[a + 9] = 50; }
      const V = new Float32Array(ni * 10); for (let i = 0; i < ni; i++) { const j = dv.getUint16(o + i * 2, true) * 10; V.set(A.subarray(j, j + 10), i * 10); } o += (ni + (ni & 1)) * 2; if (G) out[l] = V; else out[l === 1 ? 1 : l === 2 ? 2 : 0].push(V);
    }
    if (G) return this.parts(out, G);
    return out.map(L => { let n = 0; for (const v of L) n += v.length; const r = new Float32Array(n); n = 0; for (const v of L) { r.set(v, n); n += v.length; } return r; });
  },
  // 화포 부품 나누기. G.sh [x, z, 기울기, 꺾인 z, 꺾인 정도, 두께]: 윗부분에서 x + y*기울기 + (|z|-꺾인 z)*꺾인 정도 가 x 와 x+두께 사이이고 |z|가 z보다 큰 면은 방패(뒤 네 값은 생략 가능), G.tr [x, y, z, 각]: 오른쪽 다리 경첩과 다 접을 때 도는 각. 이름 끝 L 은 z<0 (왼쪽)
  parts(v, G) {
    const out = { base: v[0], up: [], tube: v[2] }, cut = (V, n, f) => { const S = [[], [], []]; for (let i = 0; i < V.length; i += 30) { const z = (V[i + 2] + V[i + 12] + V[i + 22]) / 3; S[f && !f(V, i, z) ? 2 : z < 0 ? 0 : 1].push(V.subarray(i, i + 30)); } const J = L => { const r = new Float32Array(L.length * 30); L.forEach((t, i) => r.set(t, i * 30)); return r; }; out[n + 'L'] = J(S[0]); out[n + 'R'] = J(S[1]); return J(S[2]); };
    out.up = cut(v[1], 'sh', (V, i, z) => { if (!G.sh || Math.abs(z) < G.sh[1]) return 0; const [c, , a = 0, z0 = 0, b = 0, t = 9] = G.sh; for (let j = i; j < i + 30; j += 10) { const q = V[j] + V[j + 1] * a + Math.max(0, Math.abs(V[j + 2]) - z0) * b - c; if (q < 0 || q > t) return 0; } return 1; }); cut(v[3], 'tr'); cut(v[4], 'wh');
    if (G.tr) for (const [n, s] of [['trL', -1], ['trR', 1]]) { const V = out[n]; for (let i = 0; i < V.length; i += 10) { V[i] -= G.tr[0]; V[i + 1] -= G.tr[1]; V[i + 2] -= G.tr[2] * s; } } return out;
  },
  // 방패 앞면에서 높이 y, 좌우 z 인 곳 [자리, 법선]. 좌표는 윗부분 기준이고, 방패가 없는 자리면 null
  face(m, y, z) { const V = m.shv[z < 0 ? 'shL' : 'shR']; let b = null; for (let i = 0; i < V.length; i += 30) { if (V[i + 3] + V[i + 13] + V[i + 23] <= 0) continue; const ay = V[i + 1], az = V[i + 2], by = V[i + 11] - ay, bz = V[i + 12] - az, cy = V[i + 21] - ay, cz = V[i + 22] - az, d = by * cz - bz * cy; if (Math.abs(d) < 1e-9) continue; const p = ((y - ay) * cz - (z - az) * cy) / d, q = (by * (z - az) - bz * (y - ay)) / d; if (p < -.01 || q < -.01 || p + q > 1.01) continue; const x = V[i] + (V[i + 10] - V[i]) * p + (V[i + 20] - V[i]) * q; if (!b || x > b[0][0]) b = [[x, y, z], V3.norm([V[i + 3], V[i + 4], V[i + 5]])]; } return b; },
  wheel(wh, x, y) { let b = 0, d = 1e9; wh.forEach((w, i) => { const q = Math.hypot(x - w[0], y - w[1]) - w[2]; if (q < d) { d = q; b = i; } }); return b; },
  async tex(R, b64, max) {
    const gl = R.gl, im = await createImageBitmap(new Blob([this.bytes(b64)], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), s = Math.min(max, im.width), im2 = s < im.width ? await createImageBitmap(im, { resizeWidth: s, resizeHeight: s, resizeQuality: 'high' }) : im;
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im2); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.bindTexture(gl.TEXTURE_2D, null); im.close(); return t;
  },
  async build(k, o, R) {
    /* D.bw: 궤도가 감는 바퀴 수. 반궤도 차량의 앞바퀴는 뒤에 적는다 */ const D = EXT_DATA[k], B = D.arm ? { p: new Float32Array(this.NB * 2), L: 1 } : this.belt(D.bw ? D.wh.slice(0, D.bw) : D.wh), wu = new Float32Array(42); if (!D.arm) D.wh.forEach((w, i) => wu.set(w, i * 3)); const step = () => new Promise(r => setTimeout(r)), max = R.q > 0 ? 4096 : 2048;
    o.piv = D.piv; o.gy = D.gy; o.mz = D.mz; o.wh = D.wh; o.belt = B; o.lod = [];
    for (const [i, g, c, n] of [[0, D.geo, D.col, D.nrm], [1, D.geo1, D.col1, D.nrm1]]) {
      const P = this.geo(this.bytes(g), D, B), [h, t, u] = D.gun ? [] : P; await step(); const x = { c: await this.tex(R, c, max), n: await this.tex(R, n, max), belt: B, wh: wu, P: D.pitch }; await step();
      if (D.arm) { const am = (v, q = [0, 0, 0]) => { const w = Float32Array.from(v); for (let j = 0; j < w.length; j += 10) for (let c = 0; c < 3; c++) w[j + c] = w[j + c] / D.arm - q[c]; const b = R.batch(R.mesh(w)); b.ext = x; return b; }, b = am(t); if (u.length) { b.mag = am(u); b.pm = am(u, D.mag); } /* mag 꽂힌 탄창, pm 손에 든 탄창 */ o.lod.push(b); await step(); continue; } /* 화기는 D.arm 배로 키워 구웠다 */ const mk = (v, y = 0) => { const b = R.batch(R.mesh(v)); b.ext = x; b.body = y; return b; }; if (D.gun) { const q = {}; for (const n in P) q[n] = P[n].length ? mk(P[n], n === 'base' || n[0] === 'w' ? 0 : n[0] === 't' && n !== 'tube' ? D.gun.tr[1] : D.piv[1]) : null; if (!i) { o.gun = D.gun; o.shv = P; o.x = x; } o.lod.push(q); await step(); continue; } if (!i) { o.vh = h; o.vt = new Float32Array(t.length + u.length); o.vt.set(t); o.vt.set(u, t.length); o.x = x; } o.lod.push({ h: mk(h), t: mk(t, D.piv[1]), g: mk(u, D.piv[1]), piv: D.piv, mz: D.mz, ext: o }); await step();
    }
    const hc = UNITS[k] && o.vh && vehModel(k).hc; if (hc && !hc.p) { let y = -9; const v = o.vh; for (let i = 0; i < v.length; i += 10) if (Math.hypot(v[i] - hc.x, v[i + 2] - hc.z) < hc.r && v[i + 1] < hc.y + .3) y = Math.max(y, v[i + 1]); o.hc = { p: 0, x: hc.x, y: y > -9 ? y : hc.y, z: hc.z, r: hc.r }; } // 포탑 없는 차량의 전차장 해치는 차체에 있다(포탑에 있는 것은 js/world.js 의 hatch 가 찾는다)
    delete EXT_DATA[k]; o.ok = 1; HitDecal.cache.clear();
  },
  // 바퀴와 궤도가 굴러간 거리(m)를 색조 넷째 값의 소수부에 싣는다
  roll(w, od) { return w + ((od % 60 + 60) % 60) / 60 * .49; },
  // 판정 모델 위의 피탄점을 보이는 모델의 표면으로 옮긴다. od: 맞았을 때 굴러간 거리
  fix(k, q, od = 0) {
    const m = this.M[k]; if (!m || !m.ok) return q; if (q.fx) return q.fx; const v = q.p ? m.vt : m.vh, op = vehModel(k).piv, P = q.p ? [q.q[0] + op[0] - m.piv[0], q.q[1] + op[1] - m.piv[1], q.q[2] + (op[2] || 0) - (m.piv[2] || 0)] : q.q, d = V3.norm(q.d), o = V3.sub(P, V3.mul(d, 1.2)); let bt = 1e9, bi = -1, bn = 1e9, near = null;
    for (let i = 0; i < v.length; i += 30) {
      const ax = v[i + 10] - v[i], ay = v[i + 11] - v[i + 1], az = v[i + 12] - v[i + 2], bx = v[i + 20] - v[i], by = v[i + 21] - v[i + 1], bz = v[i + 22] - v[i + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; if (nx * d[0] + ny * d[1] + nz * d[2] >= 0) continue;
      const cx = v[i] + (ax + bx) / 3 - P[0], cy = v[i + 1] + (ay + by) / 3 - P[1], cz = v[i + 2] + (az + bz) / 3 - P[2], cd = cx * cx + cy * cy + cz * cz; if (cd < bn && (nx * q.n[0] + ny * q.n[1] + nz * q.n[2]) > 0) { bn = cd; near = [cx + P[0], cy + P[1], cz + P[2]]; }
      const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, D = ax * px + ay * py + az * pz; if (Math.abs(D) < 1e-12) continue; const sx = o[0] - v[i], sy = o[1] - v[i + 1], sz = o[2] - v[i + 2], a = (sx * px + sy * py + sz * pz) / D; if (a < 0 || a > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, b = (d[0] * qx + d[1] * qy + d[2] * qz) / D; if (b < 0 || a + b > 1) continue; const t = (bx * qx + by * qy + bz * qz) / D; if (t > 0 && Math.abs(t - 1.2) < Math.abs(bt - 1.2)) { bt = t; bi = i; }
    }
    let p, n = q.n; if (bi >= 0 && Math.abs(bt - 1.2) < .5) { p = V3.add(o, V3.mul(d, bt)); const e = [0, 1, 2].map(j => v[bi + 3 + j] + v[bi + 13 + j] + v[bi + 23 + j]); n = V3.norm(e); } else p = near || P;
    const f = Object.assign({}, q, { q: p, n, od, mv: bi >= 0 ? v[bi + 9] : 50 }); Object.defineProperty(q, 'fx', { value: f, configurable: true }); return f; // 저장 파일에 섞이지 않도록 열거되지 않는 속성으로 둔다
  },
};
// 정점 셰이더 공용: 궤도와 바퀴를 굴린다. 탄흔(40~47)도 c.b 에 실린 표시를 보고 같이 움직인다
const EXT_VERT = `uniform vec3 uWh[14];uniform vec2 uBt[96];uniform vec2 uBL;flat out vec3 vR0,vR1,vR2;
vec4 blt(float s){float f=fract(s/uBL.x)*96.;int i=min(int(f),95);vec2 a=uBt[i],b=uBt[(i+1)%96];return vec4(mix(a,b,f-float(i)),normalize(b-a));}
void roll(int m,float b,float tw,inout vec3 P,inout vec3 N,out vec2 cs){cs=vec2(1.,0.);float od=fract(tw)/.49*60.;
 if(m==52){vec3 w=uWh[int(b+.5)];float a=-od/w.z;cs=vec2(cos(a),sin(a));P.xy=w.xy+mat2(cs.x,cs.y,-cs.y,cs.x)*(P.xy-w.xy);}
 else{vec4 A=blt(b),B=blt(b+(m==51?mod(od,uBL.y):od));vec2 q=P.xy-A.xy;cs=vec2(dot(A.zw,B.zw),A.z*B.w-A.w*B.z);P.xy=B.xy+mat2(cs.x,cs.y,-cs.y,cs.x)*q;}
 N.xy=mat2(cs.x,cs.y,-cs.y,cs.x)*N.xy;}
`;
