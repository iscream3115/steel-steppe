'use strict';
// 탄흔: 맞은 자리의 모델 표면을 잘라 내 그 위에 그대로 덮어씌운다. 그래서 곡면이나 모서리에서도 떠 보이지 않는다
// 재질 40 관통구 41 부분 관통 42 도탄(긁힌 홈) 43 저지(움푹 팬 자국) 44 고폭 그을음 45 소총탄 46 성형작약 47 얇은 철판 구멍
const HitDecal = {
  // 종류와 반지름(m)
  look(q) {
    const c = q.c, he = q.k === 'he'; if (q.r === 'he' || he) return [44, .2 + c * .0062, .5]; if (q.r === 'sa') return [45, .045, .05]; if (q.r === 'frag') return [45, .075, .08];
    if (q.r === 'skirt') return [47, c * .0022 + .03, .06]; if (q.k === 'heat') return [46, .34, .3];
    return { pen: [40, c * .0046 + .03, .2], part: [41, c * .0044 + .04, .2], ric: [42, c * .0027 + .035, .2] }[q.r] || [43, c * .004 + .045, .2];
  },
  // 정점 10개씩: 위치·법선·(u,v,씨앗)·재질
  drape(k, q) {
    const ex = Ext.M[k], xo = ex && ex.ok, m = xo ? 0 : vehModel(k), v = xo ? (q.p ? ex.vt : ex.vh) : q.p ? m.t : m.h, [id, R, dp] = this.look(q), N = V3.norm(q.n), dn = V3.dot(q.d, N); let T = V3.sub(q.d, V3.mul(N, dn)); T = Math.hypot(...T) > .05 ? V3.norm(T) : V3.norm(V3.cross(N, Math.abs(N[1]) > .9 ? [1, 0, 0] : [0, 1, 0]));
    const U = V3.cross(N, T), P = q.q, Rv = id === 42 ? R * .42 : R, seed = hash2(Math.round(P[0] * 500), Math.round(P[1] * 500), Math.round(P[2] * 500) + 9), a = id === 42 ? 0 : seed * TAU, ca = Math.cos(a), sa = Math.sin(a), A = V3.add(V3.mul(T, ca), V3.mul(U, sa)), B = V3.sub(V3.mul(U, ca), V3.mul(T, sa)), out = [], far = R * 1.5, sd = !xo || q.mv === 50 ? seed : q.mv === 52 ? 2 + Ext.wheel(ex.wh, P[0], P[1]) + seed * .9 : 20 + Ext.beltS(ex.belt, P[0], P[1]), run = q.r === 'run';
    const lim = id === 44 ? .1 : .3, w = (o, e) => v[o + e];
    for (let o = 0; o < v.length; o += 30) {
      const x0 = v[o] - P[0], y0 = v[o + 1] - P[1], z0 = v[o + 2] - P[2]; const mt = v[o + 9]; if (xo ? mt !== q.mv : !run && mt === 3) continue;
      const x1 = v[o + 10] - P[0], x2 = v[o + 20] - P[0]; if (Math.min(x0, x1, x2) > far || Math.max(x0, x1, x2) < -far) continue; const y1 = v[o + 11] - P[1], y2 = v[o + 21] - P[1]; if (Math.min(y0, y1, y2) > far || Math.max(y0, y1, y2) < -far) continue; const z1 = v[o + 12] - P[2], z2 = v[o + 22] - P[2]; if (Math.min(z0, z1, z2) > far || Math.max(z0, z1, z2) < -far) continue;
      if (w(o, 3) * N[0] + w(o, 4) * N[1] + w(o, 5) * N[2] < lim) continue;
      let L = [0, 10, 20].map(e => { const p = [v[o + e] - P[0], v[o + e + 1] - P[1], v[o + e + 2] - P[2]]; return [V3.dot(p, A) / R, V3.dot(p, B) / Rv, V3.dot(p, N), v[o + e], v[o + e + 1], v[o + e + 2], v[o + e + 3], v[o + e + 4], v[o + e + 5]]; });
      if (Math.min(L[0][2], L[1][2], L[2][2]) > dp || Math.max(L[0][2], L[1][2], L[2][2]) < -dp) continue;
      for (const [c, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) { const M = []; for (let i = 0; i < L.length; i++) { const p = L[i], n = L[(i + 1) % L.length], a0 = 1 - s * p[c], a1 = 1 - s * n[c]; if (a0 >= 0) M.push(p); if ((a0 >= 0) !== (a1 >= 0)) { const t = a0 / (a0 - a1); M.push(p.map((e, j) => e + (n[j] - e) * t)); } } L = M; if (L.length < 3) break; }
      for (let i = 1; i < L.length - 1; i++) for (const p of [L[0], L[i], L[i + 1]]) out.push(p[3] + N[0] * .002, p[4] + N[1] * .002, p[5] + N[2] * .002, p[6], p[7], p[8], p[0] * .5 + .5, p[1] * .5 + .5, sd, id);
    }
    return out;
  },
  cache: new Map(),
  verts(k, q, od) { let c = this.cache.get(q); if (!c) { c = new Float32Array(this.drape(k, Ext.fix(k, q, od))); if (this.cache.size > 4000) this.cache.clear(); this.cache.set(q, c); } return c; },
  // 차량 한 대의 탄흔 묶음. 되감기에서도 맞도록 그 시각까지의 것만 넣는다
  batch(W, id, k, tm, lists, od = 0) {
    const S = W.hitB[id] || (W.hitB[id] = { key: '', b: [null, null] }); const ex = Ext.M[k]; let key = ex && ex.ok ? 'x' : '', n = 0; for (const L of lists) if (L && L.length) { let c = 0; for (const q of L) if (q.t <= tm + .05) c++; key += c + ':' + L[0].t + ':' + L.length + '|'; n += c; }
    if (S.key !== key && (W.hitN = (W.hitN || 0) + 1) < 4) {
      S.key = key; const R = W.R; for (const p of [0, 1]) { const A = []; let s = 0; for (const L of lists) if (L) for (const q of L) if (q.t <= tm + .05 && (q.p ? 1 : 0) === p) { const v = this.verts(k, q, od); if (v.length) { A.push(v); s += v.length; } } if (!s) { if (S.b[p]) S.b[p].hide = 1; continue; } const all = new Float32Array(s); let o = 0; for (const v of A) { all.set(v, o); o += v.length; } if (!S.b[p]) { const B = S.b[p] = R.batch(R.mesh(all)); B.cast = 0; B.dec = 2; } else { R.remesh(S.b[p], all); S.b[p].hide = 0; } if (ex && ex.ok) S.b[p].ext = ex.x; }
    }
    return S.b;
  },
};
const HIT_GLSL = `in vec3 vW,vN;in vec4 vC,vT;flat in int vM;out vec4 o;
float ns(vec2 q,float s){vec2 c=normalize(q+1e-5);return vn(c*2.1+s)*.45+vn(c*5.+s*2.)*.33+vn(c*12.+s*3.)*.22;}
float groove(vec2 q,float s,out float u){u=q.x*.5+.5;float w=.26*pow(max(sin(3.1416*pow(clamp(u,0.,1.),.6)),0.),.8)*(.8+.4*vn(vec2(u*9.,s)));return w-abs(q.y+.10*(vn(vec2(u*3.,s+5.))-.5));}
// 표면의 높낮이: 기울기를 직접 구해 법선을 꺾는다
float hgt(vec2 q,float s,int m){float d=length(q);
 if(m==40||m==41){float r=(m==40?.125:.15)*(.86+.28*ns(q,s));float lip=smoothstep(r+.11,r+.015,d)*smoothstep(r-.05,r+.01,d);return m==40?lip*.10:lip*.07-smoothstep(r,0.,d)*.12;}
 if(m==42){float u,g=groove(q,s,u);return -smoothstep(0.,.16,g)*.10+smoothstep(-.09,-.01,g)*smoothstep(.03,-.01,g)*.05+vn(vec2(q.x*3.,q.y*44.+s))*.012*step(0.,g);}
 if(m==43)return -smoothstep(.24,.02,d)*.10+smoothstep(.32,.24,d)*smoothstep(.18,.26,d)*.035+vn(q*22.+s)*.02*smoothstep(.3,.2,d);
 if(m==44)return -smoothstep(.16,.02,d)*.05-smoothstep(.80,.88,vn(q*17.+s))*.02*smoothstep(1.,.4,d);
 if(m==45)return -smoothstep(.34,0.,d)*.12;
 if(m==46)return smoothstep(.17,.10,d)*smoothstep(.055,.09,d)*.05;
 return 0.;}
void main(){vec2 q=vC.rg*2.-1.;float s=fract(vC.b)*57.,d=length(q);int k=int(floor(vT.a+.01));vec3 n=normalize(vN);float px=length(fwidth(q)),fd=1.-smoothstep(.10,.35,px);
 vec3 dx=dFdx(vW),dy=dFdy(vW);vec2 qx=dFdx(q),qy=dFdy(q);float dt=qx.x*qy.y-qx.y*qy.x;vec3 T=(dx*qy.y-dy*qx.y)/dt,B=(dy*qx.x-dx*qy.x)/dt;float sc=length(T);
 vec3 c=vec3(.1);float a=0.,ro=.5,me=.6;float e=ns(q,s),f=vn(q*9.+s)*.5+vn(q*23.+s)*.3+vn(q*55.+s)*.2;
 vec3 st=vec3(.15,.148,.145)*(.55+.9*f),br=vec3(.40,.39,.37),dk=vec3(.010,.009,.008),pr=vec3(.085,.030,.016),tp=vec3(.075,.07,.105);
 if(vM==40||vM==41){float r=(vM==40?.125:.15)*(.86+.28*e),R=r+.055+.20*e*(.55+.9*f);float ex=smoothstep(R+.012+px,R-.012,d),pe=smoothstep(R+.05,R+.02,d);
  c=mix(pr,mix(st,tp,smoothstep(R*.5,R,d)*.5),ex);float soot=smoothstep(.85,.12,d+f*.35)*.55;a=max(pe,soot);c=mix(dk*1.6,c,pe*(1.-soot*.35));
  c=mix(c,br,smoothstep(r+.055,r+.012,d)*(.45+.5*f));
  if(vM==40){float ho=smoothstep(r+.004+px*.5,r-.022-px*.5,d);c=mix(c,vec3(.0015),ho);me*=1.-ho;ro=mix(ro,1.,ho);a=max(a,ho);}
  else{float ho=smoothstep(r,r*.25,d);c=mix(c,st*.30,ho*.9);float cr=smoothstep(.10,.0,abs(sin(atan(q.y,q.x)*2.5+s+f*2.2)))*smoothstep(.42,.16,d);c=mix(c,dk,cr*.75);}}
 else if(vM==42){float u,g=groove(q,s,u);float gr=smoothstep(-.012,.025,g),fl=smoothstep(-.10,-.05,g+(f-.5)*.13)*smoothstep(.02,.1,u)*smoothstep(1.,.9,u);float ln=vn(vec2(q.x*2.5,q.y*60.+s));
  c=mix(mix(pr,st*.8,step(.45,f)),mix(st,br,.25+.65*ln),gr);c=mix(c,tp*1.4,gr*smoothstep(.6,.95,u)*.45);a=max(gr,fl);float sp=smoothstep(.77,.81,vn(q*vec2(8.,34.)+s))*smoothstep(.35,.9,u)*step(abs(q.y),.7)*smoothstep(1.,.88,u);c=mix(c,st*1.5,sp*(1.-a));a=max(a,sp*.85);ro=mix(.6,.32,gr);me=mix(.3,.8,gr);}
 else if(vM==43){float R=.20+.20*e*(.5+f),ex=smoothstep(R+.02+px,R-.015,d);float ry=smoothstep(.62,.9,vn(vec2(atan(q.y,q.x)*5.+s,d*2.)))*smoothstep(.9,.25,d);c=mix(st,br,smoothstep(.26,.10,d)*.45*f*1.6);c=mix(c,st*.35,smoothstep(.12,.02,d)*.8);c=mix(dk*2.2,c,ex);a=max(ex,ry*.5);}
 else if(vM==44){float g=atan(q.y,q.x),r=vn(vec2(g*3.2+s,1.))*.6+vn(vec2(g*9.+s,d*3.))*.4;a=smoothstep(1.02,.08,d+(r-.35)*.62)*.92;c=mix(dk*1.3,vec3(.035,.031,.027),smoothstep(.15,.8,d)*f*1.4);ro=.95;me=0.;float p=smoothstep(.83,.87,vn(q*17.+s))*smoothstep(1.,.35,d);c=mix(c,st*1.2,p*.85);a=max(a,p*.85);float ct=smoothstep(.20,.05,d+(e-.5)*.12);c=mix(c,st*.6,ct*.8);me=max(p*.6,ct*.6);ro=mix(ro,.5,me);}
 else if(vM==45){float R=.30+.35*e;a=smoothstep(R+.10+px,R-.04,d);c=mix(st*.8,br*1.1,smoothstep(.40,.06,d));}
 else if(vM==46){float g=atan(q.y,q.x),r=vn(vec2(g*6.+s,d*1.5));a=smoothstep(1.,.1,d+(r-.4)*.7)*.85;c=mix(dk,vec3(.05,.042,.034),smoothstep(.2,.8,d));me=0.;ro=.95;float rm=smoothstep(.17,.12,d+(e-.5)*.04);c=mix(c,vec3(.20,.15,.12)*(.6+f),rm);me=rm*.6;ro=mix(ro,.45,rm);float ho=smoothstep(.085+px*.5,.06-px*.5,d);c=mix(c,vec3(.0015),ho);me*=1.-ho;a=max(a,max(rm,ho));}
 else{float R=.50+.16*e,ho=smoothstep(R+px*.5,R-.04-px*.5,d);a=smoothstep(R+.20,R+.10,d);c=mix(br*.7,vec3(.002),ho);me*=1.-ho;ro=mix(.5,1.,ho);}
 if(k==3){c*=.25;me*=.3;ro=.9;}if(a<.02)discard;
 if(fd>0.&&abs(dt)>1e-12){float E=max(.012,px*.7),h0=hgt(q,s,vM);vec2 g=vec2(hgt(q+vec2(E,0.),s,vM)-h0,hgt(q+vec2(0.,E),s,vM)-h0)/E;n=normalize(n-(normalize(T)*g.x+normalize(B)*g.y*(sc/max(length(B),1e-5)))*fd);}
 o=vec4(fog(lit(c,n,vW,ro,me,1.,0.),vW)*a,a);}`;
