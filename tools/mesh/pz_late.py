# 이미 만든 모델에서 후기형을 만든다. python pz_late.py pz4f1|pz4g|pz4h|pz3j|pz3m <원본 src.raw> <색.png> <out.raw>
# 네 차종 모두: 포탑 아래 바닥판(원본에 포탑 밑면이 없어 포탑을 돌리면 차체 지붕에 구멍이 보인다). pz4f1, pz3j 는 이것만 한다
# pz4g: 4호 F1 → G. 긴 L/43 포와 제퇴기, 포탑 옆과 장전수 앞의 관측창 없앰
# pz4h: pz4g 와 같고 포만 더 긴 L/48. 치마장갑과 위장은 이어서 pz4h.py 가 입힌다
# pz3m: 3호 J → M. 긴 L/60 포, 포방패와 차체 앞의 덧댄 장갑판, 포탑 옆 관측창 없앰, 연막탄 발사기, 뒤쪽 큰 소음기
import numpy as np,struct,sys,os
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
k,src,png,out=sys.argv[1:5];here=os.path.dirname(os.path.abspath(__file__));base={'pz4g':'pz4f1','pz4h':'pz4f1','pz3m':'pz3j'}.get(k,k);four=base=='pz4f1';late=k!=base
C={}
for l in open(os.path.join(here,base+'.txt'),encoding='utf8'):
    q=l.split();C.setdefault(q[0],[float(x) for x in q[1:]]) if q else 0
s,o,(yl,yk)=C['scale'],C['origin'],C['ylow'];b=open(src,'rb').read();nv,nt=struct.unpack('<II',b[:8])
V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8');T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3).copy();U=np.frombuffer(b,'<f4',nt*6,8+nv*12+nt*12).reshape(-1,3,2).copy()
h=V[:,2]-o[1];G=np.stack([(-V[:,0]-o[0])*s[0],np.where(h<yl,h*yk,yl*yk+(h-yl)*s[1]),(V[:,1]-o[2])*s[2]],1)   # 게임 축, 미터
tx=np.asarray(Image.open(png).convert('RGB'));N=tx.shape[0];colr=lambda u:tx[np.clip(((1-u[...,1])*N).astype(int),0,N-1),np.clip((u[...,0]*N).astype(int),0,N-1)]
c=G[T].mean(1);A=G[T];nn=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]);ar=np.linalg.norm(nn,axis=1)/2;nn/=ar[:,None]*2+1e-15
def pick(m):   # 상자 안 면들의 가운데 색과 가장 가까운 점의 UV
    i=np.where(m)[0];q=U[i].mean(1);w=colr(q).astype(int);j=np.abs(w-np.median(w,0)).sum(1).argmin();print('  색',w[j]);return q[j]
def flat(x0,x1,y0,y1,z0,z1,m=.05,d=.1):   # 관측창을 둘레 판의 평면으로 눌러 없앤다
    inb=lambda p,e:(p[:,0]>x0-e)&(p[:,0]<x1+e)&(p[:,1]>y0-e)&(p[:,1]<y1+e)&(p[:,2]>z0)&(p[:,2]<z1)
    r=inb(c,m)&~inb(c,0);a=np.median(nn[r],0);a/=np.linalg.norm(a);g=r&(nn@a>.97);a=(nn[g]*ar[g,None]).sum(0);a/=np.linalg.norm(a);e=np.median(c[g]@a);v=inb(G,0)&(np.abs(G@a-e)<d)
    print('관측창',a.round(2),'점',v.sum(),'튀어나온 높이',(G[v]@a-e).max().round(3));G[v]-=np.outer(G[v]@a-e,a);t=inb(c,.004)&(np.abs(c@a-e)<d);U[t]=pick(g)
P,F,UV,off=[],[],[],0
def put(p,f,uv,out=None):
    global off
    p,f=np.array(p,float),np.array(f);P.append(p);F.append(f+off);UV.append(np.tile(uv,(len(f),3,1)));off+=len(p)
def frame(ax):
    ax=np.array(ax,float);ax/=np.linalg.norm(ax);u=np.cross(ax,[0,1,0] if abs(ax[1])<.9 else [1,0,0]);u/=np.linalg.norm(u);return ax,u,np.cross(ax,u)
def lathe(o_,ax,R,uv,n=28):   # R: (축 위 거리, 반지름)
    ax,u,w=frame(ax);a=np.arange(n)/n*2*np.pi;p=[np.array(o_)+ax*x+(u*np.cos(t)+w*np.sin(t))*r for x,r in R for t in a];f=[]
    for i in range(len(R)-1):
        for j in range(n):A_,B_,C_,D_=i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j;f+=[(A_,B_,C_),(A_,C_,D_)]
    p=np.array(p);f=np.array(f)
    q=p[f];m=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);k_=np.linalg.norm(m,axis=1)>1e-10;f=f[k_];put(p,f,uv)
def prism(L,z0,z1,uv):        # 옆모습 윤곽(x, y)을 z 로 민 볼록하지 않아도 되는 얇은 판. L: 앞뒤 짝 [(앞), (뒤)] 목록
    p=[];f=[]
    for a,b_ in L:p+=[(*a,z0),(*b_,z0),(*a,z1),(*b_,z1)]
    q=lambda a,b_,c_,d:[(a,b_,c_),(a,c_,d)]
    for i in range(len(L)-1):
        a=i*4;f+=q(a,a+2,a+6,a+4)+q(a+1,a+5,a+7,a+3)+q(a,a+4,a+5,a+1)+q(a+2,a+3,a+7,a+6)
    e=(len(L)-1)*4;f+=q(0,1,3,2)+q(e,e+2,e+3,e+1);p=np.array(p,float);f=np.array(f);v=p[f];vol=(v[:,0]*np.cross(v[:,1],v[:,2])).sum();put(p,f if vol>0 else f[:,::-1],uv)
def box(x0,x1,y0,y1,z0,z1,uv):prism([((x1,y0),(x0,y0)),((x1,y1),(x0,y1))],z0,z1,uv)
gy,gz=(2.0995,.001) if four else (1.947,-.010);cut=1.79 if four else 1.815;R=np.hypot(c[:,1]-gy,c[:,2]-gz);keep=~((c[:,0]>cut)&(R<.14)&late);print('포신 면 뗌',(~keep).sum())
dark=pick((c[:,1]<.1)&(np.abs(c[:,2])>1.1))
if four:lathe((-.05,1.73,0),(0,1,0),[(0,1.18),(.032,1.18),(.032,0)],dark,48)   # 바닥판
else:box(-.95,1.2,1.60,1.632,-.965,.965,dark)
if not late:pass
elif four:
    for z in((.6,1.2),(-1.2,-.6)):flat(-.0,.41,1.98,2.25,*z)
    flat(.6,1.1,1.98,2.21,.44,.66,.03)
    g=pick((np.abs(c[:,0]-.55)<.1)&(np.abs(c[:,1]-2.1)<.1)&(np.abs(c[:,2])>.6));a=(0,gy,gz);X=(1,0,0)
    D=.395 if k=='pz4h' else 0   # L/48 은 L/43 보다 이만큼 길다
    lathe(a,X,[(1.36,.0),(1.36,.128),(1.72,.128),(1.80,.1),(1.81,.0)],g);lathe(a,X,[(1.7,.076),(2.1,.071),(3.33+D,.057),(3.36+D,.05),(3.6+D,.05)],g);a=(D,gy,gz)
    lathe(a,X,[(3.29,.057),(3.33,.078),(3.39,.095),(3.405,.095),(3.405,.05)],g);lathe(a,X,[(3.465,.05),(3.465,.095),(3.505,.095),(3.505,.05)],g);lathe(a,X,[(3.565,.05),(3.565,.095),(3.655,.092),(3.67,.08),(3.67,.0375),(3.52,.0375)],g);lathe(a,X,[(3.6,0),(3.6,.0385)][::-1],dark)
    for e in(-1,1):box(3.395+D,3.575+D,*sorted((gy+e*.045,gy+e*.092)),gz-.05,gz+.05,g)
else:
    for z in((.5,1.2),(-1.2,-.5)):flat(.215,.65,1.84,2.09,*z)
    f=(G[:,0]>1.485)&(G[:,0]<1.9)&(np.hypot(G[:,1]-gy,G[:,2]-gz)<.13);G[f,1]=gy+(G[f,1]-gy)*1.198   # 눌린 포 덮개를 둥글게
    g=pick((np.abs(c[:,0]-.75)<.1)&(np.abs(c[:,1]-1.95)<.1)&(np.abs(c[:,2])>.5));a=(0,gy,gz);X=(1,0,0)
    lathe(a,X,[(1.7,.064),(2.05,.060),(3.56,.043),(3.57,.049),(3.65,.049),(3.65,.025),(3.5,.025)],g);lathe(a,X,[(3.58,.026),(3.58,0)],dark)
    M=[(1.10,2.19),(1.205,2.12),(1.28,2.05),(1.32,1.96),(1.315,1.86),(1.275,1.75),(1.24,1.69)];prism([((x+.02,y),(x,y)) for x,y in M],-.56,.56,g)   # 포방패 앞 20mm 판
    for z in(-.5,.5):
        for y,e in((2.1,1.25),(1.8,1.322)):lathe((1.1,y,z),X,[(0,.018),(e-1.1,.018),(e-1.093,.011),(e-1.093,0)],g,10)
    lathe((1.3,1.965,.345),X,[(0,.03),(.12,.03),(.121,.013),(.24,.013),(.24,0)],g,12)   # 동축 기관총
    x0,x1=1.765,1.785   # 차체 앞 20mm 판. 조종수 창과 기관총 자리를 비운다
    for z in((-.95,-.73),(-.2,.43),(.82,.95)):box(x0,x1,1.29,1.635,*z,g)
    for z in((-.73,-.2),(.43,.82)):box(x0,x1,1.6,1.635,*z,g);box(x0,x1,1.29,1.325,*z,g)
    for z in(-.88,-.1,.12,.33,.88):
        for y in(1.335,1.59):lathe((1.6,y,z),X,[(0,.016),(.19,.016),(.197,.01),(.197,0)],g,8)
    for e in(-1,1):   # 치마장갑. js/vehicles.js 의 pz3s 와 같은 자리(판 5장, x -2.2~2.0, y .5~1.42)
        w=.84
        for i in range(5):
            x=-2.2+(i+.5)*w;j=(i*7+(e>0)*3)%5*.006;zz=e*(1.605+j*.5);l,r_=x-w*.49,x+w*.49
            prism([((r_,.5+(.2 if i==4 else j)),(l,.5+(0 if i else .15))),((r_,1.42-j),(l,1.42))],zz-.006,zz+.006,g);box(x-.025,x+.025,1.33,1.47,*sorted((e*1.565,e*1.595)),g)
            for q in(-.25,.25):lathe((x+q,1.47,e*1.575),(0,-.62,-e),[(0,.012),(.19,.012)],g,6)
        lathe((-2.2,1.47,e*1.575),X,[(0,0),(0,.018),(4.2,.018),(4.2,0)],g,8)
    for e in(-1,1):   # 연막탄 발사기 3개씩
        for i in range(3):lathe((.62,1.99+i*.1,e*(.965-i*.05)),(.86,.36,e*.36),[(0,0),(0,.045),(.17,.045),(.17,.038),(.05,.038),(.05,0)],g,14);lathe((.69,2.02+i*.1,e*(.995-i*.05)),(0,-.2,-e),[(0,.02),(.17,.02)],g,8)
    lathe((-2.56,1.13,-.62),(0,0,1),[(0,0),(0,.12),(.03,.145),(1.21,.145),(1.24,.12),(1.24,0)],g,24)   # 도하용 소음기
    for z in(-.4,.4):box(-2.72,-2.3,1.27,1.29,z-.03,z+.03,g);lathe((-2.2,1.13,z),(-1,0,0),[(0,.05),(.3,.05)],g,14)
    lathe((-2.56,1.2,0),(0,1,0),[(0,.06),(.17,.06),(.18,.085),(.24,.085),(.25,.07),(.25,0)],g,18)
P=np.concatenate(P);y=P[:,1];Pr=np.stack([-(P[:,0]/s[0]+o[0]),P[:,2]/s[2]+o[2],np.where(y<yl*yk,y/yk,yl+(y-yl*yk)/s[1])+o[1]],1)
y=G[:,1];O=np.stack([-(G[:,0]/s[0]+o[0]),G[:,2]/s[2]+o[2],np.where(y<yl*yk,y/yk,yl+(y-yl*yk)/s[1])+o[1]],1)
O=np.concatenate([O,Pr]).astype('<f4');T=np.concatenate([T[keep],np.concatenate(F)+nv]).astype('<i4');U=np.concatenate([U[keep],np.concatenate(UV)]).astype('<f4').reshape(-1,6)
# raw 는 축이 (-x, z, y) 라 게임 축과 손잡이가 같다. 새 부품의 앞뒷면은 위에서 밖을 보게 맞춘다
open(out,'wb').write(struct.pack('<II',len(O),len(T))+O.tobytes()+T.tobytes()+U.tobytes());print(k,len(O),len(T),'새 면',sum(map(len,F)))
