// 총탄과 포탄이 건물을 뚫고 지나가는지 게임 코드와 따로 센다 (0이어야 한다):  node tests/walls.js s42s 2
const G=require("./battle.js"),id=(process.argv[2]||"s42s"),n=+process.argv[3]||2,s0=+process.argv[4]||1;
const ins=(b,x,y,e)=>Math.abs(x-b.x)<b.w*4-.7-e&&Math.abs(y-b.y)<b.h*4-.7-e;
let R={sa:0,saB:0,gun:0,gunB:0},ex=[],T=0,ms=0,sc=[];
for(let q=s0;q<s0+n;q++){const m=new G.Sim(Object.assign({},G.SCENARIOS.find(x=>x.id===id),{rs:q})),C=[0,1].map(i=>new G.Commander(m,i));C.forEach(c=>c.deploy());C.forEach(c=>c.setup());m.start();
const thru=(x0,y0,z0,x1,y1,z1,b0)=>{const D=Math.hypot(x1-x0,y1-y0),B=m.map.bld.filter(b=>!b.dead&&!ins(b,x0,y0,-.02)&&!ins(b,x1,y1,-.05)&&Math.min(x0,x1)<b.x+b.w*4&&Math.max(x0,x1)>b.x-b.w*4&&Math.min(y0,y1)<b.y+b.h*4&&Math.max(y0,y1)>b.y-b.h*4);if(!B.length)return null;for(let d=0;d<D;d+=.2){const f=d/D,x=x0+(x1-x0)*f,y=y0+(y1-y0)*f,z=z0+(z1-z0)*f+(b0?f*G.balY(b0,D)-G.balY(b0,d):0);for(const b of B)if(ins(b,x,y,.25)&&z<b.z+b.fl*3-.3)return b}return null};
const ev=m.ev.bind(m);m.ev=(k,o)=>{if(k==='sa'){const u=m.units[o.u],mm=o.i>=0?u.men[o.i]:null,z=m.map.hAt(o.x,o.y)+(u.cls==='veh'?m.D(u).dim[2]*.75:(mm.z||0)+1);for(let i=0;i<o.n;i++){R.sa++;if(thru(o.x,o.y,z,o.b[i*4],o.b[i*4+1],o.b[i*4+2])){R.saB++;if(ex.length<3)ex.push([u.k,o.w,m.t|0])}}}
if(k==='gun'){R.gun++;if(thru(o.x,o.y,o.z0,o.x1,o.y1,o.z1,o.b))R.gunB++}return ev(k,o)};
const t=Date.now();while(!m.over){C.forEach(c=>c.think());for(let i=0;i<600;i++)m.step();m.events.length=0;T++}ms+=Date.now()-t;const v=m.score?m.score():0;sc.push(m.over&&m.over.sc||'')}
console.log(id,'총탄',R.sa,'관통',R.saB,'포탄',R.gun,'관통',R.gunB,'턴',T,'턴당',Math.round(ms/T)+'ms',JSON.stringify(ex));
