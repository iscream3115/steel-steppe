# T-34 1943년형의 차대로 SU-85, SU-100 을 만든다: 포탑과 차체 앞 윗부분을 떼고 전투실, 포방패, 포를 새로 붙인다
# python su.py <su85|su100> <t34b src.raw> <색.png> <out.raw> <out.rgb>   → bake out.raw out.rgb 8192 <코드>.txt …
import sys,os,numpy as np
from kit import Kit,smooth
k,src,png,out,rgb=sys.argv[1:6];here=os.path.dirname(os.path.abspath(__file__));big=k=='su100'
GR=np.array([74,80,60.])
def paint(p):x,y,z=p.T;a=np.sin(1.7*x+1.1*z+.6*y+1.2*np.sin(1.3*z-.9*x))*.5+np.sin(3.1*x-2.3*z+1.9*y)*.3;return GR*(1+.055*a[:,None])+np.array([2.,0,-2])*a[:,None]
K=Kit(src,png,os.path.join(here,k+'.txt'),paint);c=K.c
K.recolor(lambda a:np.maximum(smooth(1.04,1.12,a[...,1]/((a[...,0]+a[...,2])/2+.01)),smooth(1.12,1.22,a[...,0]/(a[...,1]+.01))*smooth(40,60,a[...,0])),65)
x,y,z=c.T;az=np.abs(z)
NX,NY=2.72,.80;TY,TX=2.2,1.05;RX,RY,RT=-.95,1.12,-.74;WB,WT=1.285,.89     # 앞판 아래 끝, 지붕, 뒤판, 너비
sl=(NX-TX)/(TY-NY);px=lambda yy:NX-(yy-NY)*sl                                  # 앞판의 x
K.keep=~((x>-1.05)&(y>1.6)|(x>RX+.02)&(x<2.05)&(y>1.17)&(az<1.3)|(x>2.0)&(x<2.45)&(y>1.17)&(az<.95)|(x>1.9)&(y>.93)&(az<.9)&(x>2.72-(y-.8)*1.9-.02))
n=np.array([1,sl,0])/np.hypot(1,sl);d=np.array([-sl,1,0])/np.hypot(1,sl)        # 앞판의 법선과 위쪽 방향
F=lambda yy,zz,h=0.:np.array([px(yy),yy,zz])+n*h                               # 앞판 위의 자리
zs=lambda yy:WB-(yy-1.13)/(TY-1.13)*(WB-WT)                                     # 옆판의 z
sn=np.array([0,(WB-WT)/(TY-1.13),1]);sn/=np.linalg.norm(sn)
S=lambda xx,yy,e,h=0.:np.array([xx,yy,e*zs(yy)])+np.array([0,sn[1],e*sn[2]])*h   # 옆판 위의 자리
bx=lambda yy:RX+(yy-RY)/(TY-RY)*(RT-RX)
# ---- 전투실
K.loft([[(bx(1.11),1.11,-WB),(px(1.11),1.11,-WB),(px(1.11),1.11,WB),(bx(1.11),1.11,WB)],[(RT,TY,-WT),(TX,TY,-WT),(TX,TY,WT),(RT,TY,WT)]])
K.loft([[(px(.8),.8,e),(px(1.11),1.11,e),(1.9,1.11,e),(1.9,.8,e)] for e in(-.975,.975)])
a=[(px(1.14),1.14,-WB),(TX,TY,-WT),(TX,TY,WT),(px(1.14),1.14,WB)];K.weld(a[:2]);K.weld(a[1:3],.008);K.weld(a[2:]);K.edge(*a);K.edge((RT,TY,-WT),(TX,TY,-WT));K.edge((RT,TY,WT),(TX,TY,WT));K.edge((RT,TY,-WT),(RT,TY,WT))
for e in(-1,1):K.weld([(RT,TY,e*WT),(bx(1.2),1.2,e*zs(1.2))]);K.weld([(RT,TY,e*WT),(TX,TY,e*WT)],.007);K.edge((RT,TY,e*WT),(bx(1.2),1.2,e*zs(1.2)))
K.weld([(RT,TY,-WT),(RT,TY,WT)],.007)
def slab(Q,h,base=F):   # 앞판에 붙인 판. Q: (y, z)
    q=[base(*p) for p in Q];K.plate([v-n*.005 for v in q],h+.005,up=n);return q
# ---- 조종수 해치와 잠망경 둘
q=slab([(1.27,-.74),(1.27,-.14),(1.76,-.14),(1.76,-.74)],.032);K.edge(*[v for v in q],q[0]);slab([(1.30,-.71),(1.30,-.17),(1.62,-.17),(1.62,-.71)],.044)
for z0 in(-.6,-.28):
    K.loft([[F(1.63,z0-.085,-.01),F(1.63,z0+.085,-.01),F(1.63,z0+.085,.075),F(1.63,z0-.085,.075)],[F(1.75,z0-.085,-.01),F(1.75,z0+.085,-.01),F(1.75,z0+.085,.105),F(1.75,z0-.085,.105)]])
    K.loft([[F(1.645,z0-.055,.07),F(1.645,z0+.055,.07),F(1.645,z0+.055,.092),F(1.645,z0-.055,.092)],[F(1.715,z0-.055,.08),F(1.715,z0+.055,.08),F(1.715,z0+.055,.107),F(1.715,z0-.055,.107)]],'glass')
for z0 in(-.64,-.24):K.tube([F(1.785,z0-.07,.03),F(1.785,z0+.07,.03)],.028)
# ---- 앞 아래: 견인 고리 둘과 예비 궤도
for z0 in(-.78,.78):K.tube([F(.9,z0,.0),F(.92,z0,.09),F(1.02,z0,.1),F(1.05,z0,.03)],.02);K.loft([[F(.87,z0-.05,-.01),F(.87,z0+.05,-.01),F(.87,z0+.05,.02),F(.87,z0-.05,.02)],[F(1.09,z0-.05,-.01),F(1.09,z0+.05,-.01),F(1.09,z0+.05,.02),F(1.09,z0-.05,.02)]])
for z0 in(-.27,.27):
    q=lambda y0,y1,a,b,h0,h1,m='steel':K.loft([[F(yy,a,h0),F(yy,b,h0),F(yy,b,h1),F(yy,a,h1)] for yy in(y0,y1)],m)
    q(.9,1.02,z0-.25,z0+.25,0,.035);q(.945,.975,z0-.2,z0+.2,.03,.055);q(.9,1.02,z0-.035,z0+.035,.03,.085) if z0<0 else None
K.tube([F(1.045,-.55,.03),F(1.045,.55,.03)],.011)
# ---- 포방패. 바깥 테는 차체에, 둥근 포방패는 포와 함께 움직인다
gy,gz=(1.66,.22) if big else (1.72,.22);r=.43 if big else .395;o=F(gy,gz)
K.lathe(o,n,[(-.02,r+.06),(.05,r+.05),(.085,r+.01),(.085,r-.05)],None,40)
for i in range(12):t=(i+.5)/12*2*np.pi;K.bolt(o+d*np.cos(t)*(r+.025)+np.array([0,0,1])*np.sin(t)*(r+.025)+n*.06,n,.022,.03)
K.L=1;gx=o[0];A=(0,gy,gz);X=(1,0,0);e=.03 if big else 0
K.lathe(A,X,[(gx-.32,.2),(gx-.3,r-.03),(gx-.05,r-.02),(gx+.13,r-.05),(gx+.3,.27+e),(gx+.46,.2+e),(gx+.56,.175+e),(gx+.575,.15+e)],None,40)
K.lathe(o+np.array([.06,.13,-.215]),X,[(-.2,.05),(.05,.045),(.06,.035)],None,14);K.lathe(o+np.array([.105,.13,-.215]),X,[(0,.022),(.01,.022)],'dark',12)   # 조준경 구멍
for t in(-.9,.9,2.25,-2.25):K.bolt((gx+.3,gy+np.cos(t)*.245,gz+np.sin(t)*.245),(1,.5*np.cos(t),.5*np.sin(t)),.02,.03)
K.L=2;mz=6.5 if big else 5.2;ra,rb,ri=(.105,.078,.05) if big else (.088,.06,.0425);s0=gx+.54
K.lathe(A,X,[(s0,ra+.03),(s0+.5,ra+.028),(s0+.53,ra+.004),(s0+.56,ra),(mz-.5,rb+.004),(mz-.06,rb),(mz-.05,rb+.006),(mz-.01,rb+.006),(mz,rb),(mz,ri),(mz-.2,ri)],None,32);K.lathe(A,X,[(mz-.15,ri+.002),(mz-.14,ri+.002)],'dark',20)
K.L=0
# ---- 지붕: 전차장 자리(오른쪽), 포수 조준구, 환풍기, 뒤쪽 해치
cz,cx=(.74,.33) if big else (.56,.32)
def ring(h,R,m=None,nn=32,o_=None):K.lathe(o_ or (cx,TY,cz),(0,1,0),[(a,b) for a,b in zip(h,R)],m,nn)
if big:   # SU-100: 옆으로 불룩한 받침과 관측창 달린 큐폴라
    a=np.linspace(-.5*np.pi,.5*np.pi,15);P=[(cx+np.sin(t)*.4,cz+np.cos(t)*.4) for t in a];L=[]
    for yy,g in((1.3,.0),(1.42,.6),(1.52,.9),(1.62,1.),(TY+.002,1.)):
        zz=zs(yy)-.06;L.append([(p[0],yy,zz+(max(p[1],zz)-zz)*g) for p in P]+[(cx-.4,yy,.45),(cx+.4,yy,.45)][::1])
    K.loft(L);K.weld([(p[0],TY,p[1]) for p in P],.009)
    ring((-.01,.05,.06,.2,.215,.225),(.345,.345,.325,.315,.3,.0));ring((.215,.24,.25,.255),(.265,.265,.25,0))
    for i in range(5):
        t=i/5*2*np.pi+.0;u=np.array([np.cos(t),0,np.sin(t)]);w=np.array([-u[2],0,u[0]]);C0=np.array([cx,TY+.128,cz])+u*.318;K.loft([[C0+w*a_+u*b_+np.array([0,h_,0]) for a_,b_ in((-.09,-.02),(.09,-.02),(.09,.014),(-.09,.014))] for h_ in(-.035,.035)]);K.loft([[C0+w*a_+u*b_+np.array([0,h_,0]) for a_,b_ in((-.065,0),(.065,0),(.065,.018),(-.065,.018))] for h_ in(-.014,.014)],'glass')
    K.box(cx-.26,cx+.26,TY+.25,TY+.262,cz-.008,cz+.008,'dark');[K.tube([(cx-.05,TY+.262,cz+e_*.11),(cx,TY+.29,cz+e_*.11),(cx+.05,TY+.262,cz+e_*.11)],.01) for e_ in(-1,1)]
    for z0 in(-.2,.18):ring((-.01,.03,.06,.1,.125),(.17,.17,.155,.1,.0),None,24,(-.42,TY,z0))
else:     # SU-85: 지붕에 고정된 장갑 덮개와 관측창 셋
    ring((-.01,.03,.15,.21,.245,.25),(.3,.3,.265,.21,.1,0))
    for t in(0,1.9,-1.9):
        u=np.array([np.cos(t),0,np.sin(t)]);w=np.array([-u[2],0,u[0]]);C0=np.array([cx,TY+.11,cz])+u*.272;K.loft([[C0+w*a_+u*b_+np.array([0,h_,0]) for a_,b_ in((-.08,-.04),(.08,-.04),(.08,.018),(-.08,.018))] for h_ in(-.04,.045)]);K.loft([[C0+w*a_+u*b_+np.array([0,h_,0]) for a_,b_ in((-.055,0),(.055,0),(.055,.024),(-.055,.024))] for h_ in(-.016,.018)],'glass')
    K.box(-.68,-.3,TY-.01,TY+.07,.12,.62);ring((.065,.085,.1),(.13,.13,0),None,20,(-.49,TY,.37))
ring((-.01,.05,.055,.15,.165),(.15,.15,.1,.1,.06),None,20,(.3,TY,-.42));K.box(.385,.405,TY+.085,TY+.135,-.47,-.37,'glass')   # 포수 조준구
hx0,hx1,hz0,hz1=(-.28,.1,-.1,.24) if 0 else (-.66,-.14,-.66,-.2)
K.box(hx0-.03,hx1+.03,TY-.01,TY+.014,hz0-.03,hz1+.03);K.box(hx0,hx1,TY,TY+.032,hz0,hz1);K.edge((hx0,TY,hz0),(hx1,TY,hz0),(hx1,TY,hz1),(hx0,TY,hz1),(hx0,TY,hz0))
for x0 in(hx0+.1,hx1-.1):K.tube([(x0-.05,TY+.03,hz0-.03),(x0+.05,TY+.03,hz0-.03)],.02)
K.tube([((hx0+hx1)/2-.07,TY+.03,hz1-.08),((hx0+hx1)/2-.06,TY+.06,hz1-.08),((hx0+hx1)/2+.06,TY+.06,hz1-.08),((hx0+hx1)/2+.07,TY+.03,hz1-.08)],.009)
for z0 in(-.84,.84):[K.bolt((x0,TY,z0),(0,1,0)) for x0 in np.linspace(RT+.08,TX-.08,9) if not(big and z0>0 and abs(x0-cx)<.5)]
[K.bolt((TX-.05,TY,z0),(0,1,0)) for z0 in np.linspace(-.7,.7,8)]
# ---- 뒤판: 해치와 권총 구멍
bn=np.array([-(TY-RY),RT-RX,0]);bn/=np.linalg.norm(bn);B=lambda yy,zz,h=0.:np.array([bx(yy),yy,zz])+bn*h
K.plate([B(yy,zz,-.005) for yy,zz in((1.72,-.3),(1.72,.34),(2.1,.34),(2.1,-.3))],.032,up=bn);[K.tube([B(1.715,zz-.05,.025),B(1.715,zz+.05,.025)],.02) for zz in(-.18,.22)];K.edge(B(1.72,-.3),B(1.72,.34),B(2.1,.34),B(2.1,-.3),B(1.72,-.3))
K.lathe(B(1.93,-.58),bn,[(-.01,.075),(.015,.07),(.06,.035),(.065,0)],None,16)
# ---- 옆: 손잡이, 권총 구멍, 공구, 연료통
for e in(-1,1):
    for x0,x1 in((-.55,-.15),(.8,1.15)) if big and e>0 else ((-.45,.15),(.35,.95)):K.tube([S(x0,1.78,e,0),S(x0,1.78,e,.07),S(x1,1.78,e,.07),S(x1,1.78,e,0)],.012)
    K.lathe(S(-.5,1.98,e),(0,sn[1],e*sn[2]),[(-.01,.075),(.015,.07),(.06,.035),(.065,0)],None,16)
    for i in range(2):   # 바깥 연료통: 띠 두 줄과 받침
        xa=-1.08-i*.86;q=(0,1.395,e*1.215)
        K.lathe((xa-.74,*q[1:]),X,[(0,.0),(0,.14),(.012,.165),(.05,.172),(.69,.172),(.728,.165),(.74,.14),(.74,0)],None,28)
        for f in(.16,.58):K.lathe((xa-.74+f,*q[1:]),X,[(-.022,.178),(.022,.178)],None,28);K.box(xa-.74+f-.03,xa-.74+f+.03,1.13,1.26,*sorted((e*1.05,e*1.33)))
        K.lathe((xa-.37,1.565,e*1.215),(0,1,0),[(0,.035),(.03,.035),(.035,0)],None,12)
    K.tube([(-.8,1.19,e*1.38),(.1,1.185,e*1.4),(.9,1.19,e*1.38),(1.6,1.2,e*1.33)],.017,'steel')    # 견인줄
K.box(.55,1.45,1.13,1.33,-1.44,-1.245);K.box(.54,1.46,1.325,1.345,-1.45,-1.235);[K.box(x0-.03,x0+.03,1.24,1.35,-1.462,-1.44,'steel') for x0 in(.75,1.25)]   # 공구함
K.box(-.5,.55,1.135,1.165,1.36,1.47,'steel');K.tube([(-.55,1.2,1.3),(.5,1.2,1.3)],.018,'wood');K.box(.45,.62,1.15,1.25,1.26,1.34,'steel')   # 톱과 도끼
# ---- 전조등(왼쪽 앞)과 경적
h=np.array([1.86,1.5,-1.19]);K.lathe(h,(1,.0,0),[(-.1,.03),(-.07,.07),(0,.095),(.03,.095),(.035,.085)],None,22);K.lathe(h,(1,0,0),[(.03,.084),(.042,.06),(.045,0)],'steel',22);K.tube([h+[-.03,-.08,0],(1.8,1.3,-1.17)],.018)
K.save(out,rgb)
