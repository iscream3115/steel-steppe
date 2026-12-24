# Sd.Kfz. 222 전용. 포탑 위 철망이 막힌 판으로 나와서, 판을 떼고 철망살을 만들어 넣는다. 전조등도 실물 크기로 줄인다
import numpy as np,os
from smart import *
V,T,U,r=load();G=np.stack([-V[:,0],V[:,2]+.216,V[:,1]],1)*5.03;q=r[T[:,0]]
C=lambda y:np.where(y<.93,y,.93+(y-.93)*.8655);D=lambda y:np.where(y<.93,y,.93+(y-.93)/.8655)   # 바퀴 위쪽만 눌러 높이를 2.17m 에서 2.00m 로 맞춘다(D 는 그 반대)
W=wheels(os.path.join(os.path.dirname(os.path.abspath(__file__)),'sdkfz222.txt'));L=np.zeros(r.max()+1,'u1')
for k in range(len(L)):
    g=G[r==k];a,z=g.min(0),g.max(0);n=(q==k).sum();zi=np.abs(g[:,2]).min()
    if a[1]>1.635 and -.8<z[0]<1.6 and not(a[0]>.75 and z[1]<1.7):L[k]=2 if z[0]>1.5 else 1
    else:
        for x,y,R in W:
            if np.hypot(g[:,0]-x,g[:,1]-y).max()<R+.02 and zi>.59:L[k]=4
    if 2.08<(a[0]+z[0])/2<2.18 and z[0]-a[0]<.13 and .8<a[1] and z[1]<1.23 and .15<z[1]-a[1] and zi>.38 :   # 전조등
        c=np.array([(a[0]+z[0])/2,a[1],(a[2]+z[2])/2]);g=c+(g-c)*.76;m=(g[:,1].min()+g[:,1].max())/2;g[:,1]=D(C(m)+g[:,1]-m);G[r==k]=g;print('전조등',k)
A=G[T];n=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]);e=np.linalg.norm(A-np.roll(A,1,1),axis=2).max(1);alt=np.linalg.norm(n,axis=1)/(e+1e-12)
pane=(A[:,:,1].min(1)>1.88)&(A[:,:,1].max(1)>2.1)&(alt>.05);print('뗀 철망 판',pane.sum())
# 철망살: 판마다 네 귀퉁이 사이를 4.5cm 간격, 7mm 폭의 띠로 채운다. 앞뒤 두 겹
hull=np.bincount(q).argmax();best=np.where((q==q[np.argmax(alt)])&(alt>.1))[0];uv=U[best[0]].reshape(3,2).mean(0);NP,NT=[],[]
def bar(p,s,w):
    d=(s-p)/np.linalg.norm(s-p);c=np.cross(d,w);c/=np.linalg.norm(c);c*=.0035;b=len(NP);NP.extend([p-c,p+c,s+c,s-c]);NT.extend([(b,b+1,b+2),(b,b+2,b+3)]);b=len(NP);NP.extend([p-c,p+c,s+c,s-c]);NT.extend([(b,b+2,b+1),(b,b+3,b+2)])
for sg in(1,-1):
    for Q in([(-.34,1.92,.555),(.20,1.92,.55),(.20,2.15,.46),(-.30,2.15,.455)],[(.235,1.92,.55),(.51,1.92,.405),(.41,2.14,.352),(.22,2.14,.445)],[(.505,1.915,.40),(.56,1.915,.07),(.47,2.14,.02),(.415,2.15,.35)]):
        a,b,c,d=[np.array(p)*[1,1,sg] for p in Q];w=np.cross(b-a,d-a);w/=np.linalg.norm(w)
        for m,(p0,p1,s0,s1) in((round(np.linalg.norm(b-a)/.045),(a,b,d,c)),(round(np.linalg.norm(d-a)/.045),(a,d,b,c))):
            for i in range(1,m):t=i/m;bar(p0+(p1-p0)*t,s0+(s1-s0)*t,w)
k=~pane;lb=np.concatenate([L[q[k]],np.ones(len(NT),'u1')]);print('부품 조각',{i:int((L==i).sum()) for i in range(5)},'철망살',len(NT))
write(np.concatenate([G,NP])*[1,0,1]+np.outer(C(np.concatenate([G,NP])[:,1]),[0,1,0]),np.concatenate([T[k],np.array(NT)+len(G)]).astype('i4'),np.concatenate([U[k],np.tile(uv,(len(NT),3))]),lb)
