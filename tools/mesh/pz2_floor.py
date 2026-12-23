# 2호 전차 F 전용. src.raw 가 있는 작업 폴더에서 돌리면 src2.raw 를 만들고, 그것을 bake 에 넣는다
# 포탑 밑이 뚫려 있어 돌리면 검은 틈이 보인다: 포탑 바닥 모양의 판을 차체 상판 바로 아래에 깐다
import numpy as np,struct
b=open('src.raw','rb').read();nv,nt=struct.unpack('<II',b[:8]);V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3);T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3);U=np.frombuffer(b,'<f4',nt*6,8+nv*12+nt*12).reshape(-1,6)
sx,sy,sz=2.5356720,2.1511399,2.4017192;O=(.0036405,-.46844199,.000522);hb,yk=.467,2.4849586
P=np.stack([-V[:,0]-O[0],V[:,2]-O[1],V[:,1]-O[2]],1).astype('f8')*[sx,1,sz];h=P[:,1].copy();P[:,1]=np.where(h<hb,h*yk,hb*yk+(h-hb)*sy);m=P[T].mean(1);A=P[T];n=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]);n/=np.linalg.norm(n,axis=1)[:,None]+1e-15
k=np.where((abs(m[:,0]+.78)<.02)&(abs(m[:,2])<.1)&(abs(m[:,1]-1.525)<.012)&(n[:,1]>.9))[0];print('상판 삼각형',len(k));uv=U[k[0]].reshape(3,2).mean(0)
H=[(1.045,.505),(.8,.62),(.56,.815),(.3,.82),(.03,.82),(-.2,.75),(-.42,.63),(-.6,.44),(-.69,.2),(-.72,0)];H=[(.18+(x-.18)*1.045,z*1.045) for x,z in H];C=H+[(x,-z) for x,z in H[-2::-1]]
R=[[(.18,0)]]+[[(.18+(x-.18)*f,z*f) for x,z in C] for f in(.25,.5,.75,1)];pts=[p for r in R for p in r];y=1.519;gy=hb+(y-hb*yk)/sy+O[1]
Q=np.array([[-(x/sx+O[0]),z/sz+O[2],gy] for x,z in pts],'<f4');N=len(C);F=[]
for i in range(N):
    j=(i+1)%N;F.append((0,1+i,1+j))
    for r in range(3):a=1+r*N;F+=[(a+i,a+N+i,a+N+j),(a+i,a+N+j,a+j)]
F=np.array(F,'<i4');q=np.array([[x,y,z] for x,z in pts]);t=q[F];c=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])[:,1];print('위를 봄',(c>0).sum(),len(c))
if c.sum()<0:F=F[:,::-1]
open('src2.raw','wb').write(struct.pack('<II',nv+len(Q),nt+len(F))+V.tobytes()+Q.tobytes()+T.tobytes()+(F+nv).astype('<i4').tobytes()+U.tobytes()+np.tile(uv,(len(F),3)).astype('<f4').tobytes())
