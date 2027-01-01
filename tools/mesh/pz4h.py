# 4호 전차 H: pz_late.py pz4h 가 만든 raw(긴 L/48 포)에 치마장갑을 두르고 짙은 노랑 바탕의 위장을 입힌다
# python pz4h.py <pz_late 의 raw> <색.png> <out.raw> <out.rgb>   → bake out.raw out.rgb 8192 pz4h.txt …
import sys,os,numpy as np
from kit import Kit,smooth
src,png,out,rgb=sys.argv[1:5];here=os.path.dirname(os.path.abspath(__file__))
Y,GR,BR=np.array([150,131,88.]),np.array([86,95,58.]),np.array([112,74,50.])
def paint(p):   # 뿌려 칠한 넓은 띠. 초록과 적갈색
    x,y,z=p.T;a=np.sin(2.3*x+1.5*y+.8*z+1.3*np.sin(1.9*y+1.1*x+.9*z))+.35*np.sin(5.1*x-3.7*y+2.9*z);b=np.sin(1.9*x-1.7*y-1.2*z+2.4+1.2*np.sin(2.3*z+1.4*x))+.35*np.sin(4.7*x+4.1*y-3.1*z+1)
    g,r=smooth(.62,.84,a)[:,None],smooth(.72,.94,b)[:,None];c=Y+(BR-Y)*r*.9;return c+(GR-c)*g*.92
K=Kit(src,png,os.path.join(here,'pz4f1.txt'),paint)
K.recolor(lambda a:smooth(5,10,a[...,2]-a[...,0])*smooth(26,40,a.mean(2)),67,.9)
# ---- 차체 치마장갑: 난간에 건 판 5장(5mm). js/vehicles.js 의 pz4s 와 같은 자리
W=.9;x0=-2.3;yb,yt=.58,1.6
for e in(-1,1):
    for i in range(5):
        a,b=x0+i*W+.008,x0+(i+1)*W-.008;j=((i*7+(e>0)*3)%5)*.005;z=e*(1.585+j);f=.34 if i==4 else 0;r=.16 if i==0 else 0
        Q=[(a+r,yb+j,z),(b-f,yb+j,z),(b,yb+j+f*.75,z),(b,yt-j,z),(a,yt-j,z),(a,yb+j+r,z)];K.plate(Q,.012,up=(0,0,e));K.edge(*Q,Q[0])
        for q in(a+.16,b-.16):K.plate([(q-.03,yt-.13,z+e*.012),(q+.03,yt-.13,z+e*.012),(q+.03,yt+.075,z+e*.012),(q-.03,yt+.075,z+e*.012)],.01,up=(0,0,e));K.bolt((q,yt-.09,z+e*.022),(0,0,e));K.box(q-.03,q+.03,yt+.06,yt+.075,*sorted((z+e*.022,z-e*.07)))
    K.tube([(x0-.02,yt+.045,e*1.545),(x0+5*W+.02,yt+.045,e*1.545)],.017)
    for x in(-2.0,-.75,.5,1.05):K.tube([(x,yt+.045,e*1.545),(x,1.69,e*1.22)],.014);K.box(x-.05,x+.05,1.64,1.74,*sorted((e*1.2,e*1.255)))
    for x in(-2.1,1.9):K.tube([(x,yt+.045,e*1.545),(x,1.33,e*1.34)],.014)
# ---- 포탑 치마장갑(8mm). 옆의 문짝 두 장은 관측창 자리에서 갈라진다
ty0,ty1=1.86,2.36;L=[(.72,.98),(.3,1.25),(-.3,1.3),(-.88,1.3),(-1.42,1.08),(-1.84,.62),(-1.93,.02)]
for e in(-1,1):
    for i,(a,b) in enumerate(zip(L,L[1:])):
        a,b=np.array(a),np.array(b);d=(b-a)/np.linalg.norm(b-a)*.006;n=np.array([d[1],-d[0]])/.006;n=n if n@((a+b)/2-(-.6,0))>0 else -n;a,b=a+d,b-d
        v=lambda q,y:(q[0],y,e*q[1]);hi=ty1-(.05 if i==0 else 0);Q=[v(a,ty0),v(b,ty0),v(b,ty1),v(a,hi)];K.plate(Q,.014,up=(n[0],0,e*n[1]));K.edge(*Q,Q[0])
        m=(a+b)/2
        if i in(1,2):   # 문 경첩과 손잡이
            for y in(1.96,2.26):o=a if i==1 else b;K.tube([v(o+n*.02,y-.04),v(o+n*.02,y+.04)],.016)
            h=(b if i==1 else a)+d*(-14 if i==1 else 14)+n*.03;K.tube([v(h,2.06),v(h,2.16)],.011)
        else:
            for y in(1.93,2.29):K.bolt(v(m+n*.014,y),(n[0],0,e*n[1]))
    for x,z,y in((.3,1.25,2.3),(-.88,1.3,2.3),(-1.42,1.08,2.2)):K.tube([(x,y,e*(z-.01)),(x+(.0 if x>-1 else .12),y-.02,e*(z-.5))],.014);K.tube([(x,1.95,e*(z-.01)),(x+(.0 if x>-1 else .12),2.0,e*(z-(.38 if x>-1 else .5)))],.014)
# ---- 차체 앞 아래의 예비 궤도와 받침대
for i in range(7):
    z=-.57+i*.19
    K.loft([[(2.70+dx,y,z+dz) for dx,dz in((-.03,-.085),(.035,-.085),(.035,.085),(-.03,.085))] for y in(.70,.82)],'steel');K.box(2.72,2.765,.735,.785,z-.06,z+.06,'steel')
K.tube([(2.755,.845,-.68),(2.755,.845,.68)],.012)
# ---- 차체 뒤로 옮긴 안테나 받침
K.lathe((-2.2,1.74,-1.08),(0,1,0),[(0,.045),(.07,.045),(.09,.03),(.16,.022),(.16,.0)],None,14)
K.save(out,rgb)
