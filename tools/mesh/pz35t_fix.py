# 35(t) 전용. 궤도를 고른 링크로 새로 만들고, 이미지에 없던 주퇴기 덮개, 구멍 뚫린 제퇴기, 앞 유도륜 밑의 작은 바퀴를 붙인다
import numpy as np,os,json
from smart import *
here=os.path.dirname(os.path.abspath(__file__));V,T,U,r=load();q=r[T[:,0]];N=r.max()+1;cnt=np.bincount(q,minlength=N)
P0=np.stack([-V[:,0],V[:,2]+.2439,V[:,1]],1);SX,SZ=5.181,4.444;C=lambda y:np.where(y<1.149,y,1.149+(y-1.149)*.886)   # 바퀴 위쪽만 눌러 높이를 2.37m 로
G=np.stack([P0[:,0]*SX,C(P0[:,1]*SX),P0[:,2]*SZ],1);PX,PZ=.15,.02
W=np.array(wheels(os.path.join(here,'pz35t.txt')));L=np.zeros(N,int);drop=[];BOX=[]
def belt(W):   # js/ext.js 의 belt 와 같은 볼록 외곽
    a=-np.arange(720)/720*2*np.pi;c,s=np.cos(a),np.sin(a);b=(W[:,0,None]*c+W[:,1,None]*s+W[:,2,None]).argmax(0);return np.stack([W[b,0]+c*W[b,2],W[b,1]+s*W[b,2]],1)
B=belt(W);E=np.roll(B,-1,0)-B;S=np.r_[0,np.cumsum(np.linalg.norm(E,axis=1))];at=lambda d:np.array([np.interp(d%S[-1],S,np.r_[B[:,m],B[0,m]]) for m in(0,1)])
for k in range(N):
    m=r==k;g=G[m];p=P0[m];a,z=g.min(0),g.max(0);c=(a+z)/2;y0=p[:,1].min()-.2439;x0,x1=p[:,0].min(),p[:,0].max();zi=np.abs(g[:,2]).min();BOX.append((a,z))
    if (y0>.068 and x0>-.165) or (p[:,1].max()-.2439>.18):L[k]=2 if x1>.35 and y0>.1 else 1;continue
    if zi<.62 or a[2]*z[2]<0:continue
    d=np.hypot(W[:,0]-c[0],W[:,1]-c[1]);i=int(d.argmin());R=np.hypot(g[:,0]-W[i,0],g[:,1]-W[i,1]).max()
    if d[i]<.05 and R<W[i,2]+.045:L[k]=4+16*(i+1);continue
    e=z-a
    if e[0]>4 and z[1]<1.2 and a[1]<.1:drop.append(k);continue   # 궤도 띠
    if zi>.7 and np.hypot(*(B-c[:2]).T).min()<(.15 if e.max()<.25 and cnt[k]<61 else .09) and e.max()<.4 and a[1]<1.1:drop.append(k)
# 판을 가로질러 반대편으로 잘못 이어진 삼각형 쌍은 대각선을 바꿔 잇는다. 포탑 왼쪽 옆판에 세로 틈으로 보였다
T=T.copy();U=U.copy();E={};nn=lambda t:(lambda n:(n/(np.linalg.norm(n)+1e-15),np.linalg.norm(n)/2))(np.cross(G[t[1]]-G[t[0]],G[t[2]]-G[t[0]]))
for i,t in enumerate(T):
    for a in range(3):E.setdefault((min(t[a],t[(a+1)%3]),max(t[a],t[(a+1)%3])),[]).append((i,a))
for (u,v),Q in E.items():
    if len(Q)!=2:continue
    (i,a),(j,b)=Q;ni,Ai=nn(T[i]);nj,Aj=nn(T[j])
    if ni@nj>-.6 or min(Ai,Aj)<.01 or T[i][a]!=T[j][(b+1)%3]:continue
    c,d=T[i][(a+2)%3],T[j][(b+2)%3];u0,v0=T[i][a],T[i][(a+1)%3];f,g=[c,u0,d],[d,v0,c];nf,Af=nn(f);ng,Ag=nn(g)
    if Af+Ag>.8*(Ai+Aj):continue
    uc,ud=U[i].reshape(3,2)[(a+2)%3],U[j].reshape(3,2)[(b+2)%3];ui,uj=U[i].reshape(3,2).copy(),U[j].reshape(3,2).copy()
    print('바꿔 이음',i,j,q[i],'넓이',round(Ai+Aj,3),'→',round(Af+Ag,3),nf.round(2),ng.round(2));T[i]=f;T[j]=g
    for k,h in((i,f),(j,g)):   # 색은 같은 점을 쓰고 방향도 비슷한 옆 삼각형에서 가져온다
        n0=nn(h)[0];B0=[m for m in np.where(q==q[i])[0] if m not in(i,j) and len(set(T[m])&set(h))==2];m=max(B0,key=lambda m:nn(T[m])[0]@n0);U[k]=np.tile(U[m].reshape(3,2).mean(0),3)
# 동축 기관총이 위아래 두 자루로 나왔다. 하나를 떼고 남은 것을 총가 가운데로 옮긴다
for k in np.where(L==1)[0]:
    p=P0[r==k];e=p.max(0)-p.min(0)
    if .06<e[0]<.08 and e[1]<.016 and e[2]<.02:
        if p[:,1].min()-.2439>.137:drop.append(k)
        else:g=G[r==k];G[r==k]=g+[0,1.895-(g[:,1].min()+g[:,1].max())/2,.225-(g[:,2].min()+g[:,2].max())/2]
print('궤도 조각 뗌',len(drop),cnt[drop].sum(),'바퀴',[int((L==4+16*(i+1)).sum()) for i in range(len(W))],'포탑',np.where(L==1)[0].tolist(),'포신',np.where(L==2)[0].tolist())
for k in drop:
    if cnt[k]>60 or BOX[k][0][1]>.95:print(' 뗀 것',k,cnt[k],BOX[k][0].round(2),BOX[k][1].round(2))
t=np.isin(r,np.where((L==1)|(L==2))[0]);G[t,0]=PX+(G[t,0]-PX)*.87   # 포탑은 폭에 맞춰 길이도 줄여 큐폴라를 둥글게
gun=[k for k in np.where(L==2)[0]];g=G[np.isin(r,gun)];tip=g[:,0].max();e=g[g[:,0]>tip-.03];gy,gz=(e[:,1].min()+e[:,1].max())/2,(e[:,2].min()+e[:,2].max())/2;rb=(e[:,1].max()-e[:,1].min())/2;print('포구',tip.round(3),gy.round(3),gz.round(3),'반지름',rb.round(3),'포신 뿌리',g[:,0].min().round(3))
keep=~np.isin(q,drop);nG,nT,nU,nL=[G],[T[keep]],[U[keep]],[L[q[keep]]];off=len(G)
A=G[T];ar=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1)
def put(P,F,uv,lab):
    global off
    nG.append(np.array(P));nT.append(np.array(F)+off);nU.append(np.array(uv) if np.ndim(uv)==2 else np.tile(uv,(len(F),1)));nL.append(np.full(len(F),lab));off+=len(P)
def lathe(P,cy,cz,n,uv,lab):   # x축 둘레로 돌린 면. P: (x, 반지름) 앞쪽으로
    a=np.arange(n)/n*2*np.pi;v=[[x,cy+R*np.sin(t),cz+R*np.cos(t)] for x,R in P for t in a];F=[]
    for i in range(len(P)-1):
        for j in range(n):
            A,B_,C_,D=i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j;F+=[(A,D,C_),(A,C_,B_)]
    v=np.array(v);f=np.array(F);nn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);o=np.array([0,cy,cz]);out=(nn*(v[f].mean(1)-o)*[0,1,1]).sum(1).sum()
    put(v,f if out>0 else f[:,::-1],uv,lab)
# 회색 바탕: 포탑 옆판의 큰 삼각형, 어두운 색: 궤도 띠
base=np.where(np.isin(q,np.where(L==2)[0]))[0];uv=U[base[np.argmax(ar[base])]];uv=np.tile(uv.reshape(3,2).mean(0),3);dk=np.where(np.isin(q,drop))[0];dk=dk[np.argsort(-ar[dk])][:40];duv=np.tile(U[dk[0]].reshape(3,2).mean(0),3)
root=g[:,0].min();cy=gy+.112;x0=root-.12
lathe([(x0,.062),(root+.36,.062),(root+.375,.069),(root+.41,.069),(root+.435,.045),(root+.437,.0)],cy,gz,18,uv,1)
R=rb+.006;x1=tip+.004;lathe([(tip-.2,rb*.8),(tip-.195,R),(x1-.005,R),(x1,R-.006),(x1,.0185),(x1-.05,.0185),(x1-.051,0)],gy,gz,16,uv,2)
for i in range(5):
    for j in range(8):
        a=(j+(i%2)/2)/8*2*np.pi;n=np.array([0,np.sin(a),np.cos(a)]);u=np.array([1.,0,0]);w=np.cross(n,u);c=np.array([tip-.17+i*.033,gy,gz])+n*(R+.0006);b=[c]+[c+.0075*(u*np.cos(k*np.pi/3)+w*np.sin(k*np.pi/3)) for k in range(6)];F=[(0,k+1,(k+1)%6+1) for k in range(6)];v=np.array(b)
        if np.cross(v[1]-v[0],v[2]-v[0])@n<0:F=[f[::-1] for f in F]
        put(v,F,duv,2)
# 유도륜 밑의 작은 바퀴: 첫 보기륜을 0.58배로 줄여 옮긴다. 궤도에 닿지 않아 돌지 않는다
f=np.isin(q,np.where(L==4+16*2)[0]);c=np.array([W[1,0],W[1,1],0]);M=(G-c)*[.58,.58,1]+[1.82,.295,0];put(M,T[f],U[f],0)
for s in(-1,1):
    v=np.array([[1.82+x,.295+y,s*z] for x in(-.03,.03) for y in(-.03,.03) for z in(.72,.9)]);F=[]
    for h in((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)):
        n=np.cross(v[h[1]]-v[h[0]],v[h[2]]-v[h[0]]);h=h if n@(v[list(h)].mean(0)-v.mean(0))>0 else h[::-1];F+=[(h[0],h[1],h[2]),(h[0],h[2],h[3])]
    put(v,F,uv,0)
# 궤도 링크
n=round(S[-1]/.115);pitch=S[-1]/n;P,F,X=[],[],[];print('링크',n,'간격',round(pitch,4))
for s in(-1,1):
    for i in range(n):
        d=(i+.5)*pitch;p,a,b=[at(d+e) for e in(0,-.045,.045)];t=(b-a)/np.linalg.norm(b-a);o=np.array([-t[1],t[0]])
        if o@(p-B.mean(0))<0:o=-o
        for l0,l1,u0,u1,w in((-.049,.049,.002,.022,.235),(-.03,-.008,.022,.042,.225),(-.02,.02,-.034,.002,.018)):
            v=[np.r_[p+t*x+o*u,s*.878+zz] for x in(l0,l1) for u in(u0,u1) for zz in(-w/2,w/2)];b0=len(P);P+=v;c=np.mean(v,0)
            for f in((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)):
                if(u0>.01 and f==(0,1,5,4))or(u0<0 and f==(2,3,7,6)):continue
                m=np.cross(v[f[1]]-v[f[0]],v[f[2]]-v[f[0]]);f=f if m@(np.mean([v[k] for k in f],0)-c)>0 else f[::-1];h=U[dk[(i*3+len(F))%len(dk)]];F+=[(b0+f[0],b0+f[1],b0+f[2]),(b0+f[0],b0+f[2],b0+f[3])];X+=[h,h]
put(P,F,np.array(X),3)
Q=np.concatenate(nG);used=np.unique(np.concatenate(nT));print('크기',Q[used].min(0).round(3),Q[used].max(0).round(3))
write(Q,np.concatenate(nT).astype('i4'),np.concatenate(nU),np.concatenate(nL))
yr=float(C(np.array((.0735+.2439)*SX)));json.dump({"piv":[PX,round(yr,3),PZ],"gy":round(float(gy),3),"mz":round(float(tip-PX),3),"pitch":round(pitch,5),"wh":W.round(4).tolist()},open(os.path.join(here,'pz35t.json'),'w'),separators=(',',':'))
