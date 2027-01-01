# 있는 모델의 차대에 새 부품을 만들어 붙일 때 쓰는 공용 도구. 쓰는 곳: tools/mesh/pz4h.py, tools/mesh/su.py
# 색 그림을 8192로 키워 왼쪽 위에는 원래 색을, 나머지에는 새 부품의 색을 앞·뒤·왼쪽·오른쪽·위에서 비춘 그림으로 둔다
import numpy as np,struct
from PIL import Image,ImageDraw,ImageFilter
Image.MAX_IMAGE_PIXELS=None
PX=480;X0,X1,Y1,Z1=-3.4,5.1,3.0,1.8            # 비춘 그림의 배율(px/m)과 담는 범위
PAN={'R':(0,4096,4080,1440),'L':(4096,4096,4080,1440),'T':(0,5552,4080,1728),'F':(4096,5552,1728,1440),'B':(5840,5552,1728,1440),'S':(4096,0,1024,1024)}
SW={'dark':(0,0),'steel':(1,0),'wood':(0,1),'glass':(1,1)}   # 'S' 안의 단색 칸
def noise(w,h,o,seed):    # 여러 굵기를 섞은 얼룩, -1..1 쯤
    r=np.random.default_rng(seed);a=np.zeros((h,w),'f4')
    for s,k in o:
        n=r.standard_normal((max(2,int(h/s)+2),max(2,int(w/s)+2))).astype('f4');a+=k*np.asarray(Image.fromarray(n).resize((w,h),Image.BICUBIC))
    return a
class Kit:
    def __init__(s,src,png,cfg,paint):   # paint(점 (N,3), 밝기) -> 도색 (N,3)
        C={}
        for l in open(cfg,encoding='utf8'):
            q=l.split();C.setdefault(q[0],[float(x) for x in q[1:]]) if q else 0
        s.s,s.o,(s.yl,s.yk)=C['scale'],C['origin'],C.get('ylow',[0,C['scale'][1]]);b=open(src,'rb').read();nv,nt=struct.unpack('<II',b[:8]);s.nv=nv
        V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8');s.T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3).copy();s.U=np.frombuffer(b,'<f4',nt*6,8+nv*12+nt*12).reshape(-1,3,2).copy()
        h=V[:,2]-s.o[1];s.G=np.stack([(-V[:,0]-s.o[0])*s.s[0],np.where(h<s.yl,h*s.yk,s.yl*s.yk+(h-s.yl)*s.s[1]),(V[:,1]-s.o[2])*s.s[2]],1)
        s.c=s.G[s.T].mean(1);s.keep=np.ones(nt,bool);s.tx=np.asarray(Image.open(png).convert('RGB')).copy();assert s.tx.shape[0]==4096;s.paint=paint;s.P,s.F,s.M,s.n=[],[],[],0;s.ed=[];s.L,s.lb=255,[]   # L: 지금 만드는 부품의 번호(0 차체, 1 포탑, 2 포신, 255 규칙 파일대로)
    # ---- 새 면. m: None 이면 도색, 아니면 SW 의 이름
    def put(s,p,f,m=None,fix=True):
        p,f=np.array(p,'f8'),np.array(f,int);a=p[f]
        if fix and (a[:,0]*np.cross(a[:,1]-p.mean(0),a[:,2]-p.mean(0))-p.mean(0)*np.cross(a[:,1]-p.mean(0),a[:,2]-p.mean(0))).sum()<0:f=f[:,::-1]
        s.P.append(p);s.F.append(f+s.n);s.M+=[m]*len(f);s.lb+=[s.L]*len(f);s.n+=len(p)
    def loft(s,R,m=None):      # 점 수가 같은 단면들(점 목록)을 이어 막은 덩어리
        n=len(R[0]);p=[q for r in R for q in r];f=[]
        for i in range(len(R)-1):
            for j in range(n):a,b,c,d=i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j;f+=[(a,b,c),(a,c,d)]
        e=(len(R)-1)*n
        for j in range(1,n-1):f+=[(0,j+1,j),(e,e+j,e+j+1)]
        s.put(p,f,m)
    def box(s,x0,x1,y0,y1,z0,z1,m=None):s.loft([[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)],[(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)]],m)
    @staticmethod
    def fr(ax):ax=np.array(ax,float);ax/=np.linalg.norm(ax);u=np.cross(ax,[0,1,0] if abs(ax[1])<.9 else [1,0,0]);u/=np.linalg.norm(u);return ax,u,np.cross(ax,u)
    def lathe(s,o,ax,R,m=None,n=28,k=(1,1)):   # R: (축 위 거리, 반지름), k: 타원 배율
        ax,u,w=s.fr(ax);a=(np.arange(n)+.5)/n*2*np.pi;s.loft([[np.array(o)+ax*x+(u*np.cos(t)*k[0]+w*np.sin(t)*k[1])*max(r,1e-4) for t in a] for x,r in R],m)
    def tube(s,L,r,m=None,n=10):               # 꺾은선을 따라가는 대롱
        L=np.array(L,float);Q=[]
        for i,p in enumerate(L):
            d=L[min(i+1,len(L)-1)]-L[max(i-1,0)];_,u,w=s.fr(d);Q.append([p+(u*np.cos(t)+w*np.sin(t))*r for t in np.arange(n)/n*2*np.pi])
        s.loft(Q,m)
    def plate(s,Q,t,m=None,up=None):           # 평평한 볼록 다각형에 두께 t 를 up 쪽으로 준다
        Q=np.array(Q,float);n=np.cross(Q,np.roll(Q,-1,0)).sum(0);n/=np.linalg.norm(n);n=-n if up is not None and n@np.array(up)<0 else n;s.loft([Q,Q+n*t],m);return n
    def weld(s,L,r=.011):[s.tube([a,b],r,None,6) for a,b in zip(L,L[1:])]
    def bolt(s,o,ax,r=.018,h=.012,n=6):s.lathe(o,ax,[(-.01,r),(h,r),(h+.004,r*.7)],None,n)
    def edge(s,*L):s.ed+=[(np.array(a,float),np.array(b,float)) for a,b in zip(L,L[1:])]   # 닳은 모서리를 그릴 선
    # ---- 색
    def posmap(s,N=1024):   # 원래 색 그림의 칸마다 차량에서의 자리
        u=s.U.mean(1);i=np.clip(((1-u[:,1])*N).astype(int),0,N-1)*N+np.clip((u[:,0]*N).astype(int),0,N-1);n=np.bincount(i,minlength=N*N).astype('f4');p=np.stack([np.bincount(i,s.c[:,k],N*N) for k in range(3)],1)/np.maximum(n,1)[:,None];p=p.reshape(N,N,3);h=n.reshape(N,N)>0
        for _ in range(12):
            for d in((0,1),(0,-1),(1,1),(1,-1)):q=np.roll(p,d[1],d[0]);g=np.roll(h,d[1],d[0])&~h;p[g]=q[g];h=h|g
        return p
    def recolor(s,mask,ref,gain=1.):        # mask(그림 (N,3)) -> 도색 비율 0..1, ref: 원래 도색의 밝기. 자국과 음영은 그대로 두고 색만 바꾼다
        p=s.posmap();out=s.tx
        for y in range(0,4096,512):
            for x in range(0,4096,512):
                a=s.tx[y:y+512,x:x+512].astype('f4');q=np.stack([np.asarray(Image.fromarray(p[y//4:y//4+128,x//4:x//4+128,k].astype('f4')).resize((512,512),Image.BILINEAR)) for k in range(3)],2);w=mask(a)[...,None];l=(a.mean(2)/ref)**gain
                out[y:y+512,x:x+512]=np.clip(a*(1-w)+w*s.paint(q.reshape(-1,3)).reshape(512,512,3)*l[...,None]+.5,0,255)
    def sheet(s):
        A=np.full((8192,8192,3),40,'u1');A[:4096,:4096]=s.tx
        for n,(k,(ox,oy,w,h)) in enumerate(PAN.items()):
            if k=='S':
                for m,(i,j) in SW.items():A[oy+j*512:oy+j*512+512,ox+i*512:ox+i*512+512]=np.clip(np.array({'dark':(34,33,31),'steel':(66,63,58),'wood':(112,84,54),'glass':(40,52,54)}[m])*(1+.08*noise(512,512,[(60,1),(6,.7)],n+i+j*2))[...,None],0,255)
                continue
            u,v=np.meshgrid((np.arange(w)+.5)/PX,(np.arange(h)+.5)/PX);a={'R':(X0+u,Y1-v,0*u+1.4),'L':(X0+u,Y1-v,0*u-1.4),'T':(X0+u,0*u+1.9,v-Z1),'F':(0*u+1.9,Y1-v,u-Z1),'B':(0*u-1.3,Y1-v,u-Z1)}[k];p=np.stack(a,2).reshape(-1,3)
            l=1+.045*noise(w,h,[(260,1),(70,.8),(9,.45)],n+1)+(.03*np.asarray(Image.fromarray(noise(w,h//30,[(14,1),(5,.6)],n+9)).resize((w,h),Image.BICUBIC)) if k!='T' else 0)
            c=s.paint(p).reshape(h,w,3)*l[...,None];I=Image.new('L',(w,h),0);D=ImageDraw.Draw(I);f={'R':lambda q:((q[0]-X0)*PX,(Y1-q[1])*PX),'L':lambda q:((q[0]-X0)*PX,(Y1-q[1])*PX),'T':lambda q:((q[0]-X0)*PX,(q[2]+Z1)*PX),'F':lambda q:((q[2]+Z1)*PX,(Y1-q[1])*PX),'B':lambda q:((q[2]+Z1)*PX,(Y1-q[1])*PX)}[k]
            for a_,b_ in s.ed:
                if k=='R' and a_[2]+b_[2]<-.01 or k=='L' and a_[2]+b_[2]>.01:continue
                D.line([f(a_),f(b_)],fill=255,width=7)
            e=np.asarray(I.filter(ImageFilter.GaussianBlur(3)),'f4')/255*np.clip(.35+noise(w,h,[(40,.5),(6,.5)],n+20),0,1);c=c*(1-e[...,None]*.5)+np.array([138,136,126])*e[...,None]*.5
            if k!='T':d=np.clip((1.15-a[1])/.7,0,1)*np.clip(.5+noise(w,h,[(120,.4),(20,.3)],n+30),0,1)*.45;c=c*(1-d[...,None])+np.array([104,92,70])*d[...,None]   # 아래쪽 흙먼지
            A[oy:oy+h,ox:ox+w]=np.clip(c+.5,0,255)
        return A
    def uv(s,P,F):
        a=P[F];n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15;o=np.zeros((len(F),3,2))
        for i in range(len(F)):
            if s.M[i]:j=SW[s.M[i]];q=np.array([(4096+j[0]*512+r,j[1]*512+t) for r,t in((180,180),(330,190),(250,330))]);o[i]=q;continue
            x,y,z=n[i]*(1,1.05,1);k='T' if abs(y)>=max(abs(x),abs(z)) else ('F' if x>0 else 'B') if abs(x)>abs(z) else ('R' if z>0 else 'L');ox,oy=PAN[k][:2];p=a[i]
            o[i]={'T':lambda:np.stack([ox+(p[:,0]-X0)*PX,oy+(p[:,2]+Z1)*PX],1),'F':lambda:np.stack([ox+(p[:,2]+Z1)*PX,oy+(Y1-p[:,1])*PX],1),'R':lambda:np.stack([ox+(p[:,0]-X0)*PX,oy+(Y1-p[:,1])*PX],1)}[{'B':'F','L':'R'}.get(k,k)]()
        o/=8192;o[...,1]=1-o[...,1];return o
    def save(s,out,rgb):
        P=np.concatenate(s.P);F=np.concatenate(s.F);Q=np.concatenate([s.G,P]);y=Q[:,1];O=np.stack([-(Q[:,0]/s.s[0]+s.o[0]),Q[:,2]/s.s[2]+s.o[2],np.where(y<s.yl*s.yk,y/s.yk,s.yl+(y-s.yl*s.yk)/s.s[1])+s.o[1]],1).astype('<f4')
        U=s.U[s.keep]*.5;U[...,1]+=.5;T=np.concatenate([s.T[s.keep],F+s.nv]).astype('<i4');U=np.concatenate([U,s.uv(P,F)]).astype('<f4').reshape(-1,6)
        open(out,'wb').write(struct.pack('<II',len(O),len(T))+O.tobytes()+T.tobytes()+U.tobytes());open(rgb,'wb').write(s.sheet().tobytes())
        if any(l!=255 for l in s.lb):open(out+'.lab','wb').write(bytes([255])*int(s.keep.sum())+bytes(s.lb))
        print(out,len(T),'뗀 면',(~s.keep).sum(),'새 면',len(F))
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
