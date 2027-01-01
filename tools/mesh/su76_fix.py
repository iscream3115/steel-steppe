# SU-76M: 원본에 보기륜이 다섯이고 궤도가 없다. 보기륜을 여섯으로 다시 놓고 궤도를 만든다
from car import *
C=Car('su76',5.3,5.75);x,gy,gz,_=C.gun([151],tip=2.52)
R=[-1.538,-.827,-.085,.645,1.396]
C.wheels([(-2.119,.646,.255)]+[(v,.29,.288) for v in R]+[(-1.12,.821,.14),(-.385,.827,.14),(1.017,.826,.14),(2.05,.70,.285,.08)],.88,full=(0,))
N=[-1.56+.598*i for i in range(6)];lb=C.L[C.q]
g4=lb==4+16*6;t=C.T[g4];C.put((C.G[t]+[N[5]-R[4],0,0]).reshape(-1,3),np.arange(len(t)*3).reshape(-1,3),C.U[g4],4+16*7)
for i in range(5):C.G[np.isin(C.r,np.where(C.L==4+16*(i+2))[0]),0]+=N[i]-R[i]
for i in(11,10,9,8):C.L[C.L==4+16*(i-0)]=4+16*(i+1)
W=C.W;C.W=np.array([W[0]]+[(v,.29,.288) for v in N]+list(W[6:]));C.B0=belt(C.W);E=np.roll(C.B0,-1,0)-C.B0;C.S=np.r_[0,np.cumsum(np.linalg.norm(E,axis=1))]
C.near((50,48,46),n=24);P0=C.P;C.P,C.F,C.X,C.B,b=[],[],[],[],(C.P,C.F,C.X,C.B)
C.links(.111,1.215,shoe(.30,.111,(.0,),.018,.06));C.P,C.F,C.X,C.B=[b[i]+[C.P,C.F,C.X,C.B][i] for i in range(4)]
C.save((-.05,gy,gz),x,gy)
