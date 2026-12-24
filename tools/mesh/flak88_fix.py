# 8.8cm FlaK 36 전용. 스마트 토폴로지(15크레딧) 모델을 굽기 전에 고친다.
# 구멍 난 방패를 떼고 실물처럼 가운데 위가 트인 방패를 새로 만든다. 받침, 기둥, 포가 높이를 줄여 포신 높이를 1.75m 로 맞춘다.
# src.raw → src2.raw (각진 모서리를 나눠 면이 또렷하다, 가까운 모델용), src3.raw (안 나눈 것, 먼 모델용)
import numpy as np,struct,math,sys
from PIL import Image
b=open('src.raw','rb').read();nv,nt=struct.unpack('<II',b[:8]);V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8');T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3);U=np.frombuffer(b,'<f4',nt*6,8+nv*12+nt*12).reshape(-1,6)
S,CX,GY=7.25,-.084,-.2048
p=np.arange(nv)
def f(a):
    while p[a]!=a:p[a]=p[p[a]];a=p[a]
    return a
for t in T:
    a=f(t[0]);p[f(t[1])]=a;p[f(t[2])]=a
r=np.array([f(i) for i in range(nv)]);P=np.stack([-V[:,0],V[:,2],V[:,1]],1)
sh=[k for k in np.unique(r) if (lambda q:q[:,2].max()-q[:,2].min()>.2 and q[:,1].max()-q[:,1].min()>.2)(P[r==k])];assert len(sh)==1
old=r[T[:,0]]==sh[0]
drop=old.copy()                                              # 옛 방패에 박혀 있던 볼트도 함께 뗀다
for k in np.unique(r):
    q=P[r==k];c=q.mean(0);t=r[T[:,0]]==k
    if t.sum()<90 and abs(c[2])>.04 and c[1]>-.05 and abs(c[0]+.366*c[1]-.025)<.03:drop|=t
print('뗀 볼트 면',int(drop.sum()-old.sum()))
y=np.interp(P[:,1],[-.205,-.161,-.125,-.033,.05,.3],np.cumsum([0,.019,.036,.052,.060,.25]))   # 높이 줄이기
G=np.stack([(P[:,0]-CX)*S,y*S,P[:,2]*S],1)
# 새 방패(미터)
NP=[];NT=[];NU=[]
tu=U[old].reshape(-1,3,2);tx=np.asarray(Image.open(sys.argv[1]).convert('L').resize((1024,1024))).astype('f4')
def uvat(t,s,q):return t[0]+(.08+.44*s)*(t[1]-t[0])+(.08+.40*q)*(t[2]-t[0])
best=None
for t in tu:
    e=t[1]-t[0],t[2]-t[0];ar=abs(e[0][0]*e[1][1]-e[0][1]*e[1][0])
    if ar<3e-4:continue
    c=np.array([tx[min(1023,int((1-w[1])*1024)),min(1023,int(w[0]*1024))] for w in(uvat(t,s,q) for s in np.linspace(0,1,9) for q in np.linspace(0,1,9))]);v=c.std()/c.mean()
    if best is None or v<best[0]:best=(v,t,c.mean(),ar)
print('방패 색 자리',best[2].round(1),best[3].round(5))
def tri(A,B,C):
    k=sum(map(len,NP));NP.append(np.array([A,B,C],'f8'));NT.append((k,k+1,k+2))
    NU.append(np.concatenate([uvat(best[1],min(1,max(0,(w[2]+1.2)/2.4)),min(1,max(0,(w[1]-.6)/1.6))) for w in(A,B,C)]))
def quad(A,B,C,D):tri(A,B,C);tri(A,C,D)
H0,H1,SL,SY,TH=.66,2.10,.30,1.16,.014                         # 밑, 위, 틈 반폭, 틈 바닥, 두께
fx=lambda y:.41+(H1-y)*.27
zf=lambda y:.78-(y-H0)/(H1-H0)*.08                            # 앞판 바깥 끝
wl=lambda y:.44-(y-H0)/(H1-H0)*.12                            # 옆판 길이
A4=math.radians(40);w3=lambda y,q,d:np.array([fx(y)-q*wl(y)*math.sin(A4)+d*math.cos(A4),y,zf(y)+q*wl(y)*math.cos(A4)+d*math.sin(A4)])
f3=lambda y,z,d:np.array([fx(y)+d,y,z])
def plate(F,sg,ys,us,edge):                                   # F(y,u,d): 앞면 d=0, 뒷면 d=-TH
    def q4(a,b_,c,d,fl):
        L=[a,b_,c,d];L=[w*np.array([1,1,sg]) for w in L]
        if (sg<0)!=fl:L=L[::-1]
        quad(*L)
    for i in range(len(ys)-1):
        for j in range(len(us)-1):
            c=[(ys[i],us[j]),(ys[i],us[j+1]),(ys[i+1],us[j+1]),(ys[i+1],us[j])];q4(*[F(yy,uu,0) for yy,uu in c],True);q4(*[F(yy,uu,-TH) for yy,uu in c],False)
    y0,y1,u0,u1=ys[0],ys[-1],us[0],us[-1]
    for i in range(len(ys)-1):
        if 'o' in edge:q4(F(ys[i],u1,0),F(ys[i],u1,-TH),F(ys[i+1],u1,-TH),F(ys[i+1],u1,0),True)
        if 'i' in edge:q4(F(ys[i],u0,-TH),F(ys[i],u0,0),F(ys[i+1],u0,0),F(ys[i+1],u0,-TH),True)
    for j in range(len(us)-1):
        if 't' in edge:q4(F(y1,us[j],0),F(y1,us[j+1],0),F(y1,us[j+1],-TH),F(y1,us[j],-TH),True)
        if 'b' in edge:q4(F(y0,us[j],-TH),F(y0,us[j+1],-TH),F(y0,us[j+1],0),F(y0,us[j],0),True)
def rivet(F,sg,yy,uu,R=.016):
    c=F(yy,uu,0);e1=F(yy+.01,uu,0)-c;e1/=np.linalg.norm(e1);n=F(yy,uu,1)-F(yy,uu,0);n-=e1*(n@e1);n/=np.linalg.norm(n);e2=np.cross(n,e1);M=np.array([1,1,sg]);t=c+n*.009
    ring=[c+R*(math.cos(a)*e1+math.sin(a)*e2) for a in np.arange(6)*math.pi/3];mid=[c+n*.007+R*.6*(math.cos(a)*e1+math.sin(a)*e2) for a in np.arange(6)*math.pi/3]
    for i in range(6):
        for g in((ring[i],ring[(i+1)%6],mid[(i+1)%6]),(ring[i],mid[(i+1)%6],mid[i]),(mid[i],mid[(i+1)%6],t)):tri(*[w*M for w in(g if sg>0 else g[::-1])])
Yl,Yu=np.linspace(H0,SY,3),np.linspace(SY,H1,4)
for sg in(1,-1):
    FF=lambda yy,u,d:f3(yy,SL+u*(zf(yy)-SL),d)
    plate(FF,sg,Yl,np.linspace(0,1,3),'b');plate(FF,sg,Yu,np.linspace(0,1,3),'ti')
    plate(lambda yy,u,d:f3(yy,u*SL,d),sg,Yl,np.linspace(0,1,2),'bt')
    plate(w3,sg,np.concatenate([Yl,Yu[1:]]),np.linspace(0,1,3),'otb')
    for yy in np.linspace(H0+.08,H1-.08,8):rivet(FF,sg,yy,.93);rivet(w3,sg,yy,.09)
    for yy in np.linspace(SY+.08,H1-.08,5):rivet(FF,sg,yy,.10)
    for u in(.35,.65):rivet(FF,sg,H0+.08,u)
    for yy in(1.0,1.75):                                      # 뒤쪽 받침대: 방패에서 포가까지
        a,c_,h=np.array([fx(yy)-TH,yy,.42]),np.array([.02,yy-.08,.30]),.025
        for u_,v_ in(((0,h,0),(0,0,h)),((0,0,h),(0,-h,0)),((0,-h,0),(0,0,-h)),((0,0,-h),(0,h,0))):
            g=[a+u_,a+v_,c_+v_,c_+u_];M=np.array([1,1,sg]);quad(*[w*M for w in(g if sg<0 else g[::-1])])
Q=np.concatenate(NP);N=np.array(NT)
# 방패 점 합치기
kq,iv=np.unique(np.round(Q,5),axis=0,return_inverse=True);N=iv.ravel()[N];N=N[(N[:,0]!=N[:,1])&(N[:,1]!=N[:,2])&(N[:,0]!=N[:,2])];NU=np.array(NU)[:len(N)] if len(N)==len(NU) else None;assert NU is not None
G=np.concatenate([G,kq]);T2=np.concatenate([T[~drop],N+nv]);U2=np.concatenate([U[~drop],NU])
def save(name,G,T):
    O=np.stack([-G[:,0],G[:,2],G[:,1]],1).astype('<f4');open(name,'wb').write(struct.pack('<II',len(O),len(T))+O.tobytes()+T.astype('<i4').tobytes()+U2.astype('<f4').tobytes());print(name,len(O),len(T))
save('src3.raw',G,T2)
# 32도보다 꺾인 모서리에서 점을 나눈다
A=G[T2];n=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15
E={}
for i,t in enumerate(T2):
    for a,c in((0,1),(1,2),(2,0)):E.setdefault((min(t[a],t[c]),max(t[a],t[c])),[]).append(i)
q=np.arange(len(T2)*3)
def g(a):
    while q[a]!=a:q[a]=q[q[a]];a=q[a]
    return a
for (a,c),L in E.items():
    for i in L[1:]:
        if n[L[0]]@n[i]>.848:
            for v in(a,c):q[g(3*i+int(np.where(T2[i]==v)[0][0]))]=g(3*L[0]+int(np.where(T2[L[0]]==v)[0][0]))
R=np.array([g(i) for i in range(len(q))]);k,iv=np.unique(R,return_inverse=True);save('src2.raw',G[T2.ravel()[k]],iv.reshape(-1,3).astype('i4'))
