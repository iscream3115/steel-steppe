# Sd.Kfz. 251 전용. 궤도를 고른 간격의 링크로 새로 만들고, 없는 오른쪽 전조등을 왼쪽에서 복사한다. 바퀴는 겹쳐 있어 조각마다 번호를 적는다(번호표의 위 네 자리 = 번호 + 1)
import numpy as np,os,json,re
from smart import *
here=os.path.dirname(os.path.abspath(__file__));V,T,U,r=load();y=(V[:,2]+.1853)*6.11
G=np.stack([-V[:,0]*6.11,np.where(y<.93,y,.93+(y-.93)*.867),V[:,1]*5.98],1);q=r[T[:,0]]   # 바퀴 위쪽만 눌러 높이를 1.75m 로 맞춘다
W=np.array(wheels(os.path.join(here,'sdkfz251.txt')));N=r.max()+1;L=np.zeros(N,int);cnt=np.bincount(q,minlength=N);BW=8   # 앞 8개가 궤도 바퀴
def belt(W):   # js/ext.js 의 belt 와 같은 볼록 외곽
    a=-np.arange(720)/720*2*np.pi;c,s=np.cos(a),np.sin(a);b=(W[:,0,None]*c+W[:,1,None]*s+W[:,2,None]).argmax(0);return np.stack([W[b,0]+c*W[b,2],W[b,1]+s*W[b,2]],1)
B=belt(W[:BW]);E=np.roll(B,-1,0)-B;l=np.linalg.norm(E,axis=1);S=np.r_[0,np.cumsum(l)]
at=lambda d:np.array([np.interp(d%S[-1],S,np.r_[B[:,m],B[0,m]]) for m in(0,1)])
drop=[]
for k in range(N):
    g=G[r==k];a,z=g.min(0),g.max(0);c=(a+z)/2;zi=np.abs(g[:,2]).min()
    if a[1]>1.76:L[k]=1;continue
    if zi<.65 or z[1]>1:continue
    d=np.hypot(W[:,0]-c[0],W[:,1]-c[1]);R=np.array([np.hypot(g[:,0]-w[0],g[:,1]-w[1]).max() for w in W]);i=int(d.argmin())
    if d[i]<.045 and R[i]<W[i,2]+.035:L[k]=4+16*(i+1);continue
    db=np.hypot(*(B-c[:2]).T).min()
    if zi>.68 and (z-a).max()<.45 and db<.13 and c[0]<1.6:drop.append(k);continue
    o=[i for i in range(len(W)) if R[i]<W[i,2]+.012]
    if o and zi>.7:
        m=abs(c[2]);o.sort(key=lambda i:((0 if i in(0,7,8) else .0 if (i%2==0)==(.79<m<.925) else 1),d[i]));L[k]=4+16*(o[0]+1)
print('궤도 조각 뗌',len(drop),'삼각형',cnt[drop].sum(),'바퀴',[int((L==4+16*(i+1)).sum()) for i in range(9)],'포탑',int((L==1).sum()))
M=G[T].mean(1);lb=L[q];f=(np.hypot(M[:,0]-W[8,0],M[:,1]-W[8,1])<W[8,2]+.02)&(np.abs(M[:,2])>.735)&(q==np.bincount(q[M[:,0]>2]).argmax());lb[f]=4+16*9;print('앞바퀴',f.sum())   # 앞바퀴 둘은 차축과 한 조각이다
keep=~np.isin(q,drop);nG,nT,nU,nL=[G],[T[keep]],[U[keep]],[lb[keep]];off=len(G)
# 전조등: 왼쪽(z<0) 조각을 오른쪽으로 뒤집어 복사
H=[k for k in range(N) if (lambda g:g[:,0].min()>2.4 and g[:,2].max()<-.54 and g[:,1].min()>1 and cnt[k]<100)(G[r==k])];t=T[np.isin(q,H)];nG.append(G*[1,1,-1]);nT.append(t[:,::-1]+off);nU.append(U[np.isin(q,H)].reshape(-1,3,2)[:,::-1].reshape(-1,6));nL.append(np.zeros(len(t),int));off+=len(G);print('전조등 조각',len(H),len(t))
# 궤도 링크: 바닥판과 고무 덧판을 같은 간격으로 놓는다
A=G[T];ar=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1)
dk=np.array(drop);dark=[k for k in dk if cnt[k]<30];big=sorted(np.where(np.isin(q,dark))[0],key=lambda i:-ar[i])[:40]
n=round(S[-1]/.14);pitch=S[-1]/n;P,F,X=[],[],[];print('링크',n,'간격',round(pitch,4))
for s in(-1,1):
    for i in range(n):
        d=(i+.5)*pitch;p,a,b=[at(d+e) for e in(0,-.05,.05)];t=(b-a)/np.linalg.norm(b-a);o=np.array([-t[1],t[0]])
        if o@(p-B.mean(0))<0:o=-o
        for lt,u0,u1,w in((.118,.004,.034,.272),(.07,.034,.078,.2)):
            v=[np.r_[p+t*x+o*u,s*.845+zz] for x in(-lt/2,lt/2) for u in(u0,u1) for zz in(-w/2,w/2)];b0=off+len(P);P+=v;c=np.mean(v,0)
            for f in((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)):
                if u0>.02 and f==(0,1,5,4):continue
                m=np.cross(v[f[1]]-v[f[0]],v[f[2]]-v[f[0]]);f=f if m@(np.mean([v[k] for k in f],0)-c)>0 else f[::-1]
                h=U[big[(i*3+len(F))%len(big)]];F+=[(b0+f[0],b0+f[1],b0+f[2]),(b0+f[0],b0+f[2],b0+f[3])];X+=[h,h]
nG.append(np.array(P));nT.append(np.array(F));nU.append(np.array(X));nL.append(np.full(len(F),3))
# 조종석 바닥의 틈으로 땅이 비쳐서 바로 아래에 판을 댄다
off+=len(P);i=np.where((lb==0)&(ar>.05))[0][0]
nG.append(np.array([(-.1,.8,-.6),(-.1,.8,.6),(1.25,.8,.6),(1.25,.8,-.6)]));nT.append(np.array([(0,1,2),(0,2,3)])+off);nU.append(U[[i,i]]);nL.append(np.zeros(2,int))
write(np.concatenate(nG),np.concatenate(nT).astype('i4'),np.concatenate(nU),np.concatenate(nL))
json.dump({"piv":[.1,1.755,.025],"gy":1.99,"mz":.63,"pitch":round(pitch,5),"bw":BW,"wh":W.round(4).tolist()},open(os.path.join(here,'sdkfz251.json'),'w'),separators=(',',':'))
