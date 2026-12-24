# 3호 돌격포 B 전용. 작업 폴더의 src.raw 로 src2.raw, src3.raw 와 부품 번호(.lab)를 만든다
import numpy as np,os
from smart import *
V,T,U,r=load();h=V[:,2]+.1921
G=np.stack([-V[:,0]*5.711,np.where(h<.21,h*5.711,.21*5.711+(h-.21)*4.93),V[:,1]*5.725],1)   # 바퀴 높이까지는 둥글게 두고 그 위만 줄여 1.96m 로 맞춘다
W=wheels(os.path.join(os.path.dirname(os.path.abspath(__file__)),'stug3b.txt'));L=np.zeros(r.max()+1,'u1')
for k in range(len(L)):
    g=G[r==k];a,z=g.min(0),g.max(0);n=(r[T[:,0]]==k).sum();zi=np.abs(g[:,2]).min()
    if n>1000 and zi>1:L[k]=3
    elif .85<a[0] and z[0]<2.25 and a[1]>1.47 and z[1]<1.9 and a[2]>-.2 and z[2]<.36 and n>=12:L[k]=2 if z[0]>2 else 1
    else:
        for x,y,R in W:
            if np.hypot(g[:,0]-x,g[:,1]-y).max()<R+.02 and zi>(.92 if R<.2 else 1.1):L[k]=4
print('부품 조각',{i:int((L==i).sum()) for i in range(5)});write(G,T,U,L[r[T[:,0]]])
