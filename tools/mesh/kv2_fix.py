# KV-2 전용. 앞코의 튄 점을 되돌리고, 한 장이던 앞판을 조종석 앞판과 경사판으로 꺾고, 포신을 수평으로 맞추고,
# 궤도를 고른 링크로 새로 만들고, 조종수 창과 포탑 뒤 기관총을 붙인다
import numpy as np,os,json
from PIL import Image
from smart import *
here=os.path.dirname(os.path.abspath(__file__));V,T,U,r=load();q=r[T[:,0]];N=r.max()+1
P0=np.stack([-V[:,0],V[:,2]+.2325,V[:,1]],1);SX,SZ,XO=7.66,7.2,.0195;C=lambda y:np.where(y<1.321,y,1.321+(y-1.321)*.853)   # 차체 6.75m, 바퀴 위쪽만 눌러 높이 3.24m. XO: 차체 가운데를 0 으로
k=np.argmax(P0[:,0]);print('튄 점',P0[k]);P0[k,0]=.3968
W=np.array(wheels(os.path.join(here,'kv2.txt')));L=np.zeros(N,int);drop=[]
# 앞판: 원래 (.261,.2205)~(.388,.1455) 한 장. x=.300 에서 잘라 그 선을 안쪽 아래로 내린다
XK=.300;line=lambda x:.2205+(x-.261)*(.1455-.2205)/(.388-.261);D=np.array([-.021,-.030]);P=P0.tolist();R=r.tolist();nT,nU,new=[],[],{}
def mid(a,b):
    k=(min(a,b),max(a,b))
    if k not in new:
        a,b=k;h=(XK-P[a][0])/(P[b][0]-P[a][0]);new[k]=len(P);P.append([P[a][i]+(P[b][i]-P[a][i])*h for i in range(3)]);R.append(R[a])
    return new[k]
for t,u in zip(T,U.reshape(-1,3,2)):
    p=P0[t];e=p[:,0]-XK
    if e.min()>=-1e-4 or e.max()<=1e-4 or np.abs(p[:,2]).max()>.146 or (np.ptp(p[:,0])<.05):nT.append(list(t));nU.append(u);continue
    i=[i for i in range(3) if (e[i]>0)!=(e[(i+1)%3]>0) and (e[i]>0)!=(e[(i+2)%3]>0)][0];a,b,c=(t[(i+j)%3] for j in range(3));ua,ub,uc=(u[(i+j)%3] for j in range(3));ea,eb,ec=(e[(i+j)%3] for j in range(3))
    m,n=mid(a,b),mid(a,c);um,un=ua+(ub-ua)*ea/(ea-eb),ua+(uc-ua)*ea/(ea-ec);nT+=[[a,m,n],[m,b,c],[m,c,n]];nU+=[[ua,um,un],[um,ub,uc],[um,uc,un]]
P0,r,T,U=np.array(P),np.array(R),np.array(nT),np.array(nU).reshape(-1,6);q=r[T[:,0]];cnt=np.bincount(q,minlength=N)
f=(np.abs(P0[:,0]-XK)<1e-6)&(np.abs(P0[:,1]-line(XK))<.006)&(np.abs(P0[:,2])<.146);print('꺾은 점',f.sum());P0[f,:2]+=D
for k in range(N):   # 앞판에 붙은 전조등과 기관총도 함께 옮긴다
    p=P0[r==k];a,z=p.min(0),p.max(0)
    if a[0]>.258 and z[0]<.352 and a[1]>.165 and z[1]<.215 and np.abs(p[:,2]).max()<.12:print('앞판 부품',k,cnt[k],a.round(3),z.round(3));P0[r==k,:2]+=[-.010,-.004]
g=P0[(r==303)];x0=g[:,0].min();f=np.isin(r,[303,359]);P0[f,1]-=(P0[f,0]-x0)*.0527   # 3도쯤 들린 포신을 수평으로
f=r==303;P0[f,0]=x0+(P0[f,0]-x0)*.848   # 포 포함 6.95m
G=np.stack([(P0[:,0]+XO)*SX,C(P0[:,1]*SX),P0[:,2]*SZ],1);PX,PZ=(.033+XO)*SX,.0
def belt(W):   # js/ext.js 의 belt 와 같은 볼록 외곽
    a=-np.arange(720)/720*2*np.pi;c,s=np.cos(a),np.sin(a);b=(W[:,0,None]*c+W[:,1,None]*s+W[:,2,None]).argmax(0);return np.stack([W[b,0]+c*W[b,2],W[b,1]+s*W[b,2]],1)
B=belt(W);E=np.roll(B,-1,0)-B;S=np.r_[0,np.cumsum(np.linalg.norm(E,axis=1))];at=lambda d:np.array([np.interp(d%S[-1],S,np.r_[B[:,m],B[0,m]]) for m in(0,1)])
for k in range(N):
    p=P0[r==k];g=G[r==k];a,z=p.min(0),p.max(0);c=(g.min(0)+g.max(0))/2
    if z[1]-.2325>.02:L[k]=2 if k in(303,359) else 1;continue
    if a[2]*z[2]<0:continue
    if z[0]-a[0]>.7 and z[1]<.18:drop.append(k);continue                                  # 궤도 띠
    if min(abs(a[2]),abs(z[2]))>.173 and z[2]-a[2]<.0125 and cnt[k]<40 and z[1]<.172:drop.append(k);continue   # 궤도 안쪽 돌기
    d=np.hypot(W[:,0]-c[0],W[:,1]-c[1]);i=int(d.argmin());R_=np.hypot(g[:,0]-W[i,0],g[:,1]-W[i,1]).max()
    if d[i]<.06 and R_<W[i,2]+.07 and min(abs(a[2]),abs(z[2]))>.14:L[k]=4+16*(i+1)
for k in(132,403,284,302):drop.append(k)   # 포탑 뒤의 엉성한 기관총
print('뗌',len(drop),cnt[drop].sum(),'바퀴',[int((L==4+16*(i+1)).sum()) for i in range(len(W))],'포탑',(L==1).sum())
g=G[r==303];tip=g[:,0].max();e=g[g[:,0]>tip-.12];gy,gz=(e[:,1].min()+e[:,1].max())/2,(e[:,2].min()+e[:,2].max())/2;print('포구',tip.round(3),gy.round(3),gz.round(3),'반지름',np.ptp(e[:,1]).round(3)/2)
keep=~np.isin(q,drop);nG,nT,nU,nL=[G],[T[keep]],[U[keep]],[L[q[keep]]];off=len(G);A=G[T];ar=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1)
def put(P,F,uv,lab):
    global off
    nG.append(np.array(P));nT.append(np.array(F)+off);nU.append(np.array(uv) if np.ndim(uv)==2 else np.tile(uv,(len(F),1)));nL.append(np.full(len(F),lab));off+=len(P)
def lathe(P,cy,cz,n,uv,lab):   # x축 둘레로 돌린 면
    a=np.arange(n)/n*2*np.pi;v=np.array([[x,cy+R*np.sin(t),cz+R*np.cos(t)] for x,R in P for t in a]);f=np.array([h for i in range(len(P)-1) for j in range(n) for A,B_,C_,D_ in[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)] for h in((A,D_,C_),(A,C_,B_))])
    m=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);out=(m*(v[f].mean(1)-[0,cy,cz])*[0,1,1]).sum();put(v,f if out>0 else f[:,::-1],uv,lab)
def box(c,ax,h,uv,lab):        # 가운데, 세 축, 반치수
    v=np.array([np.array(c)+sum(s*k*np.array(a) for s,k,a in zip(S_,h,ax)) for S_ in[(x,y,z) for x in(-1,1) for y in(-1,1) for z in(-1,1)]]);F=[]
    for f in((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)):
        m=np.cross(v[f[1]]-v[f[0]],v[f[2]]-v[f[0]]);f=f if m@(v[list(f)].mean(0)-v.mean(0))>0 else f[::-1];F+=[(f[0],f[1],f[2]),(f[0],f[2],f[3])]
    put(v,F,uv,lab)
flat=lambda i:np.tile(U[i].reshape(3,2).mean(0),3)
b=np.where(q==188)[0];uv=flat(b[np.argmax(ar[b])]);dk=np.where(np.isin(q,[k for k in drop if cnt[k]>1000]))[0];dk=dk[np.argsort(-ar[dk])][:40];duv=flat(dk[0])
# 조종수 창: 새 앞판에 붙인다
Y=lambda y:float(C(np.array(y*SX)));a=np.array([(.261+XO)*SX,Y(.2205)]);z=np.array([(XK+D[0]+XO)*SX,Y(line(XK)+D[1])]);t=(a-z)/np.linalg.norm(a-z);n=np.array([t[1],-t[0]]);n=n if n[0]>0 else -n;print('조종석 앞판',a.round(3),z.round(3),'기울기',np.degrees(np.arctan2(-t[0],t[1])).round(1))
ax=[np.r_[n,0],np.r_[t,0],[0,0,1.]];c=(a*.52+z*.48);box(np.r_[c+n*.02,0],ax,(.035,.095,.19),uv,0);box(np.r_[c+n*.058+t*.03,0],ax,(.004,.012,.11),duv,0);box(np.r_[c+n*.05+t*.1,0],ax,(.03,.014,.2),uv,0)
g=G[r==336];y,z_=(g[:,1].min()+g[:,1].max())/2,(g[:,2].min()+g[:,2].max())/2;x=a[0]+(z[0]-a[0])*(a[1]-y)/(a[1]-z[1]);lathe([(x-.12,.165),(x+.035,.155),(x+.075,.125),(x+.1,.07),(x+.105,.04),(x+.105,0)],y,z_,20,uv,0)
# 포탑 뒤 기관총: 무늬로만 그려진 흰 원 자리를 덮는다. 문짝에는 경첩과 손잡이
tx=np.asarray(Image.open('../srckv2/kv2_base_color.png').convert('RGB'));b=np.where((L[q]==1)&(A[:,:,0].max(1)<G[r==329][:,0].min()+.15))[0];o=[]
for i in b:
    p=G[T[i]];u=U[i].reshape(3,2);h=np.random.default_rng(1).dirichlet([1,1,1],4000);w=h@u;ct=tx[np.clip(((1-w[:,1])*4096).astype(int),0,4095),np.clip((w[:,0]*4096).astype(int),0,4095)].astype(int);c_=np.where(np.ptp(ct,axis=1)<14,ct.min(1),0);o+=list((h@p)[c_>95])
o=np.array(o);m=np.median(o,0);xr=G[r==329][:,0].min();print('흰 원',len(o),m.round(3),np.percentile(o,[5,95],0).round(3).tolist(),'뒤판',xr.round(3))
lathe([(xr+.03,.17),(xr-.02,.17),(xr-.035,.155),(xr-.035,.12),(xr-.09,.095),(xr-.115,.05),(xr-.115,.03),(xr-.2,.028),(xr-.2,.018),(xr-.42,.016),(xr-.42,0)],m[1],m[2],20,uv,1)
g=G[r==329];y0,y1=g[:,1].min(),g[:,1].max();zz=g[:,2].min() if m[2]>0 else g[:,2].max()
for h in(.2,.8):box([xr-.012,y0+(y1-y0)*h,zz*.86],np.eye(3),(.03,.06,.11),uv,1)
box([.1,1.595,.95],np.eye(3),(.95,.012,.045),uv,0)   # 차체 윗면 오른쪽 가장자리의 가는 틈을 밑에서 막는다
# 궤도 링크
n=round(S[-1]/.16);pitch=S[-1]/n;P,F,X=[],[],[];print('링크',n,'간격',round(pitch,4))
for s in(-1,1):
    for i in range(n):
        d=(i+.5)*pitch;p,a,b=[at(d+e) for e in(0,-.06,.06)];t=(b-a)/np.linalg.norm(b-a);o=np.array([-t[1],t[0]])
        if o@(p-B.mean(0))<0:o=-o
        for l0,l1,u0,u1,w in((-.071,.071,.002,.026,.72),(-.05,-.025,.026,.044,.67),(.02,.045,.026,.044,.67))+(((-.03,.03,-.07,.002,.03),) if i%2 else ()):
            v=[np.r_[p+t*x+o*u,s*1.3+zz] for x in(l0,l1) for u in(u0,u1) for zz in(-w/2,w/2)];b0=len(P);P+=v;c=np.mean(v,0)
            for f in((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)):
                if(u0>.01 and f==(0,1,5,4))or(u0<0 and f==(2,3,7,6)):continue
                m=np.cross(v[f[1]]-v[f[0]],v[f[2]]-v[f[0]]);f=f if m@(np.mean([v[k] for k in f],0)-c)>0 else f[::-1];h=U[dk[(i*3+len(F))%len(dk)]];F+=[(b0+f[0],b0+f[1],b0+f[2]),(b0+f[0],b0+f[2],b0+f[3])];X+=[h,h]
put(P,F,np.array(X),3)
Q=np.concatenate(nG);used=np.unique(np.concatenate(nT));print('크기',Q[used].min(0).round(3),Q[used].max(0).round(3))
write(Q,np.concatenate(nT).astype('i4'),np.concatenate(nU),np.concatenate(nL))
json.dump({"piv":[round(PX,3),round(Y(.2325+.004),3),PZ],"gy":round(float(gy),3),"mz":round(float(tip-PX),3),"pitch":round(pitch,5),"wh":W.round(4).tolist()},open(os.path.join(here,'kv2.json'),'w'),separators=(',',':'))
