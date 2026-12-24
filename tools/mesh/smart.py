# 스마트 토폴로지(15크레딧) 모델 공용. 부품이 저마다 떨어진 조각이라 조각째 부품 번호(0 차체, 1 포탑, 2 포신, 3 궤도, 4 바퀴)를 정한다
import numpy as np,struct
def groups(n,pairs):
    p=np.arange(n)
    def f(a):
        while p[a]!=a:p[a]=p[p[a]];a=p[a]
        return a
    for a,b in pairs:p[f(b)]=f(a)
    return np.unique([f(i) for i in range(n)],return_inverse=True)[1]
def load(path='src.raw'):   # 점(원본 축), 삼각형, UV, 점마다 조각 번호
    b=open(path,'rb').read();nv,nt=struct.unpack('<II',b[:8]);V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8');T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3);U=np.frombuffer(b,'<f4',nt*6,8+nv*12+nt*12).reshape(-1,6)
    return V,T,U,groups(nv,[(t[0],t[i]) for t in T for i in(1,2)])
def wheels(txt):return [[float(x) for x in l.split()[1:]] for l in open(txt,encoding='utf8') if l.startswith('wheel')]
def save(n,G,T,U,lb):       # G: 게임 축(+x 앞, y 위, z 오른쪽), 미터
    O=np.stack([-G[:,0],G[:,2],G[:,1]],1).astype('<f4');open(n+'.raw','wb').write(struct.pack('<II',len(O),len(T))+O.tobytes()+T.astype('<i4').tobytes()+U.astype('<f4').tobytes());open(n+'.raw.lab','wb').write(lb.astype('u1').tobytes());print(n,len(O),len(T))
def write(G,T,U,lb):        # src3: 그대로(먼 모델용), src2: 32도보다 꺾인 모서리에서 점을 나눈 것(가까운 모델용)
    save('src3',G,T,U,lb);A=G[T];n=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15;E={};P=[]
    for i,t in enumerate(T):
        for a,c in((0,1),(1,2),(2,0)):E.setdefault((min(t[a],t[c]),max(t[a],t[c])),[]).append(i)
    for (a,c),Q in E.items():
        for i in Q[1:]:
            if n[Q[0]]@n[i]>.848:P+=[(3*Q[0]+int(np.where(T[Q[0]]==v)[0][0]),3*i+int(np.where(T[i]==v)[0][0])) for v in(a,c)]
    r=groups(len(T)*3,P);k=np.unique(r,return_index=True)[1];save('src2',G[T.ravel()[k]],r.reshape(-1,3).astype('i4'),U,lb)
