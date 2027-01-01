# 야크트판터: 판터(panther_fix.py)의 차대에서 포탑을 떼고, 앞판과 옆판을 그대로 위로 이어 전투실을 올리고 8.8cm 포를 단다. 새 생성 없음
# 작업 폴더에는 판터의 src.raw 와 그림을 쓴다
from gun import *
k=1.0362;o=1.07;C=Car('jagdpanther',9.45,9.3,o,1.9,.94)
T=[i for i in range(C.N) if C.c[i,1]>2.02 and C.a[i,1]>1.86 and -2.55*k<C.c[i,0]-o<.9 and i!=479];C.drop[T]=1
C.drop[[i for i in range(C.N) if not C.drop[i] and i not in(479,398,387) and C.a[i,1]>1.8 and C.a[i,0]>-.95 and abs(C.c[i,2])<1.3]]=1;C.drop[387]=1
GX,GY,TY=2.05,2.0,2.66;g=C.pts(479);m=C.r==479;c=(g[:,1].min()+g[:,1].max())/2
C.G[m,1]=GY+(g[:,1]-c)*1.17;C.G[m,2]*=1.12;C.G[m,0]+=6.44-g[:,0].max();C.L[479]=2
C.wheels(wl([(-3.30,.685,.30),(-2.75,.49,.405),(-2.255,.485,.405),(-1.735,.49,.405),(-1.225,.487,.405),(-.675,.49,.405),(-.17,.485,.405),(.435,.49,.405,.12),(.89,.47,.39),(1.81,.80,.385,.06)],k,o),.86,tol=.1)
C.untrack(.9,1.66,.16,.3)
C.links(.15,1.295,shoe(.66,.15,(-.13,.13)))
fl=C.color(398);uv=Gun.paint(C,[398]);R=lambda *p:(p[0]*k+o,p[1]*k,p[2])
C.quad([R(-4.1,1.79,-1.285),R(1.03,1.855,-1.275),R(1.62,1.40,-1.585),R(-3.9,1.40,-1.585)],fl,(0,1,-1.5))
# ---- 전투실. 원래 앞판(398)과 옆판의 면을 재서 그 기울기로 잇는다
h=C.pts(398);f=h[(h[:,0]>2.2)&(h[:,1]>1.2)];print('앞판 점',f[np.argsort(f[:,1])][[0,-1]].round(3));Y0=f[:,1].max();x0=f[f[:,1]>Y0-.02][:,0].max();x1=f[f[:,1]<f[:,1].min()+.02];sl=(x1[:,0].max()-x0)/(Y0-f[:,1].min())
s=h[(h[:,0]>-1)&(h[:,0]<2.2)];zt=abs(h[h[:,1]>Y0-.03][:,2]).max();Y0-=.004;print('앞판 기울기',round(sl,3),'지붕 높이',Y0,'반폭',zt)
sd=.60;X=lambda y:x0-(y-Y0)*sl;Z=lambda y:zt-(y-Y0)*sd;B=lambda y:-.86+(y-Y0)*.5
def plate(q,out):   # 네 모서리를 4x4 로 나눠 칠의 결을 입힌다
    q=np.array(q,float);N=4;g=lambda i,j:(q[0]*(1-i/N)+q[1]*i/N)*(1-j/N)+(q[3]*(1-i/N)+q[2]*i/N)*j/N;P,F,U=[],[],[]
    for i in range(N):
        for j in range(N):
            v=[g(*a) for a in((i,j),(i+1,j),(i+1,j+1),(i,j+1))];w=[uv(*a) for a in((i/N,j/N),((i+1)/N,j/N),((i+1)/N,(j+1)/N),(i/N,(j+1)/N))]
            if np.cross(v[1]-v[0],v[2]-v[0])@np.array(out,float)<0:v=v[::-1];w=w[::-1]
            b=len(P);P+=v;F+=[(b,b+1,b+2),(b,b+2,b+3)];U+=[np.concatenate([w[0],w[1],w[2]]),np.concatenate([w[0],w[2],w[3]])]
    C.put(P,F,np.array(U),0)
c=lambda x,y,e:(x(y),y,e*Z(y));n=np.array([1,sl,0])/np.hypot(1,sl);d=np.array([-sl,1,0])/np.hypot(1,sl);Fp=lambda y,z,h=0.:np.array([X(y),y,z])+n*h
plate([c(X,Y0,-1),c(X,Y0,1),c(X,TY,1),c(X,TY,-1)],n);plate([c(B,Y0,-1),c(B,Y0,1),c(B,TY,1),c(B,TY,-1)],(-1,.5,0));plate([c(B,TY,-1),c(X,TY,-1),c(X,TY,1),c(B,TY,1)],(0,1,0))
for e in(-1,1):plate([c(B,Y0,e),c(X,Y0,e),c(X,TY,e),c(B,TY,e)],(0,sd,e))
def rod(a,b,r,u=fl,lab=0,n=8):a,b=np.array(a,float),np.array(b,float);C.lathe(a,b-a,[(0,r),(np.linalg.norm(b-a),r)],u,lab,n)
E=[(x,y,e) for x in(X,B) for y in(Y0,TY) for e in(-1,1)]
for e in(-1,1):rod(c(X,Y0,e),c(X,TY,e),.012);rod(c(B,Y0,e),c(B,TY,e),.012);rod(c(B,TY,e),c(X,TY,e),.010)   # 용접선
for x in(X,B):rod(c(x,TY,-1),c(x,TY,1),.010);rod(c(x,Y0,-1),c(x,Y0,1),.010)
# ---- 포방패: 앞판에 볼트로 붙인 테와 돼지머리 모양 주조 덮개
q=Fp(GY-.03,0);C.lathe(q,n,[(-.03,.58),(.05,.57),(.075,.53),(.075,.40)],fl,0,36)
for i in range(10):
    t=(i+.5)/10*2*np.pi;C.lathe(q+d*np.cos(t)*.50+np.array([0,0,1])*np.sin(t)*.50+n*.07,n,[(0,.03),(.022,.028),(.028,0)],fl,0,6)
C.lathe((GX,GY,0),(1,0,0),[(-.35,.30),(-.25,.42),(.02,.43),(.17,.42),(.30,.375),(.42,.30),(.56,.225),(.74,.19),(.86,.18),(.88,.15),(.88,.09)],fl,2,36)
# ---- 지붕: 잠망경, 해치 둘, 환기구, 조준경 호
def scope(x,z,a=0.):t=np.radians(a);ax=np.array([[np.cos(t),0,np.sin(t)],[0,1,0],[-np.sin(t),0,np.cos(t)]]);C.box((x,TY+.05,z),(.075,.055,.105),fl,0,ax);C.box(np.array([x,TY+.075,z])+ax[0]*.07,(.01,.022,.07),DK,0,ax)
DK=C.flat(C.dk[0]);XT=X(TY);BT=B(TY);W=Z(TY)
def lid(x,z,r):C.lathe((x,TY-.01,z),(0,1,0),[(0,r+.03),(.022,r+.03),(.024,r),(.05,r-.005),(.058,r-.03),(.06,0)],fl,0,26);C.box((x-r,TY+.035,z),(.04,.02,.09),fl);rod((x+r*.4,TY+.075,z-.06),(x+r*.4,TY+.075,z+.06),.011)
lid(BT+.42,.46,.235);lid(BT+.42,-.46,.235);scope(BT+.95,.56,0);scope(BT+.95,-.60,20);scope(XT-.20,.52,-15);scope(BT+.14,0,180)
C.lathe((XT-.36,TY-.01,.12),(0,1,0),[(0,.17),(.04,.17),(.065,.14),(.07,0)],fl,0,22);C.lathe((XT-.28,TY-.005,-.38),(0,1,0),[(0,.25),(.018,.25),(.02,.0)],fl,0,26);C.box((XT-.20,TY+.05,-.38),(.05,.06,.045),fl)   # 환풍기, 조준경 덮개
for e in(-1,1):rod((XT-.1,TY+.03,e*(W-.08)),(XT-.02,TY+.03,e*(W-.08)),.022)
# ---- 뒤판: 둥근 출입문, 권총 구멍 둘
bn=np.array([-1,.5,0])/np.hypot(1,.5);ym=(Y0+TY)/2+.02;p=np.array([B(ym),ym,0]);C.lathe(p,bn,[(-.02,.29),(.02,.29),(.022,.26),(.045,.25),(.05,0)],fl,0,28);C.box(p+bn*.04+np.array([0,0,.27]),(.03,.10,.03),fl)
for z in(-.62,.62):C.lathe(np.array([B(ym),ym,z]),bn,[(-.01,.075),(.015,.07),(.05,.035),(.055,0)],fl,0,14)
# ---- 앞판: 조종수 잠망경 구멍 둘
q=Fp(1.72,-.62);C.box(q+n*.01,(.02,.07,.16),fl,0,np.array([n,d,[0,0,1]]));C.box(q+n*.028,(.006,.035,.12),DK,0,np.array([n,d,[0,0,1]]))
C.save((GX,GY,0),6.44,GY)
