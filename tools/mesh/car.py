# 15크레딧(스마트 토폴로지) 차량 공용. 원본을 미터로 맞추고, 바퀴 조각에 번호를 붙이고, 궤도를 고른 링크로 새로 만들고, 규칙 파일과 json 을 쓴다
# 쓰는 법은 tiger_fix.py, m4a2_fix.py. 작업 폴더에 src.raw 가 있어야 한다. 게임 축: +x 앞, y 위, z 오른쪽, 미터
import numpy as np,os,json
import smart
here=os.path.dirname(os.path.abspath(__file__))
def belt(W):   # js/ext.js 의 belt 와 같은 볼록 외곽
    a=-np.arange(720)/720*2*np.pi;c,s=np.cos(a),np.sin(a);b=(W[:,0,None]*c+W[:,1,None]*s+W[:,2,None]).argmax(0);return np.stack([W[b,0]+c*W[b,2],W[b,1]+s*W[b,2]],1)
class Car:
    def __init__(s,code,sx,sz,x0=0,yl=9,yk=1,src='src.raw'):   # x0: 차체 가운데가 0 이 되게 더하는 값, yl/yk: 이 높이 위는 yk 배로 누른다
        s.code=code;V,T,U,r=smart.load(src);y=(V[:,2]-V[:,2].min())*sx
        s.Y=lambda y:np.where(y<yl,y,yl+(y-yl)*yk);s.G=np.stack([-V[:,0]*sx+x0,s.Y(y),V[:,1]*sz],1);s.T,s.U,s.r=T.copy(),U.copy(),r;s.q=r[T[:,0]];s.N=r.max()+1;s.cnt=np.bincount(s.q,minlength=s.N)
        o=np.argsort(r,kind='stable');g=s.G[o];i=np.r_[0,np.cumsum(np.bincount(r,minlength=s.N))][:-1];s.a,s.z=np.minimum.reduceat(g,i),np.maximum.reduceat(g,i);s.c=(s.a+s.z)/2;s.zi=np.minimum(np.abs(s.a[:,2]),np.abs(s.z[:,2]));s.zi[s.a[:,2]*s.z[:,2]<0]=0
        s.L=np.zeros(s.N,int);s.drop=np.zeros(s.N,bool);s.cut=np.zeros(len(T),bool);s.P,s.F,s.X,s.B=[],[],[],[];s.n=len(s.G);A=s.G[T];s.ar=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1);s.M=A.mean(1);s.tl=np.full(len(T),-1);s.edge=[]
    def pts(s,k):return s.G[s.r==k]
    def turret(s,f,lab=1):   # f(a,z,c) -> 포탑 조각인가
        for k in range(s.N):
            if f(s.a[k],s.z[k],s.c[k]):s.L[k]=lab
    def wheels(s,W,zw,tol=.06,ext=.05,keep=(),full=()):   # W: [x,y,r] 뒤에서 앞 순서. zw: 이보다 밖에 있는 조각만. ext: 반지름보다 이만큼 커도 바퀴(기동륜 이는 넷째 값으로). full: 살까지 따로인 바퀴 번호
        s.W=np.array([w[:3] for w in W]);e=[w[3] if len(w)>3 else ext for w in W]
        for k in range(s.N):
            if s.zi[k]<zw or s.L[k] or k in keep:continue
            g=s.pts(k);d=np.hypot(s.W[:,0]-s.c[k,0],s.W[:,1]-s.c[k,1]);R=np.array([np.hypot(g[:,0]-w[0],g[:,1]-w[1]).max() for w in s.W]);o=[i for i in range(len(W)) if R[i]<s.W[i,2]+e[i] and (d[i]<tol or R[i]<s.W[i,2]*.8 or i in full)]
            if o:i=min(o,key=lambda i:d[i]);s.L[k]=4+16*(i+1)
        s.B0=belt(s.W);E=np.roll(s.B0,-1,0)-s.B0;s.S=np.r_[0,np.cumsum(np.linalg.norm(E,axis=1))];print('바퀴 면',[int(s.cnt[s.L==4+16*(i+1)].sum()) for i in range(len(W))])
    def at(s,d):return np.array([np.interp(d%s.S[-1],s.S,np.r_[s.B0[:,m],s.B0[0,m]]) for m in(0,1)])
    def untrack(s,z0,z1,out=.16,inn=.14,keep=()):   # 원본 궤도 조각을 뗀다: 모든 점이 외곽선에서 out 밖, inn 안 사이
        B=np.array([s.at(d) for d in np.linspace(0,s.S[-1],600,endpoint=False)]);m=B.mean(0);dk=[]
        for k in range(s.N):
            if s.L[k] or s.zi[k]<z0 or np.abs(s.c[k,2])>z1+.1 or k in keep:continue
            g=s.pts(k)[:,:2];D=np.hypot(g[:,None,0]-B[None,:,0],g[:,None,1]-B[None,:,1]);j=D.argmin(1);d=D[np.arange(len(g)),j];o=((g-m)**2).sum(1)>((B[j]-m)**2).sum(1)
            if (d[o]<out).all() and (d[~o]<inn).all():s.drop[k]=1;dk.append(k)
        f=np.where(np.isin(s.q,dk))[0];s.dk=f[np.argsort(-s.ar[f])][:60];print('궤도 조각 뗌',len(dk),'면',len(f))
        for k in dk:
            if s.cnt[k]>80:print('  큰 것',k,s.cnt[k],s.a[k].round(2),s.z[k].round(2))
    def links(s,pitch,zc,boxes,zs=(-1,1)):   # boxes: (l0,l1,u0,u1,폭,z 치우침,몇 칸마다). l 은 진행 방향, u 는 바깥 방향. 마지막 값이 음수면 홀수 칸
        n=round(s.S[-1]/pitch);s.pitch=p0=s.S[-1]/n;m=s.B0.mean(0);print('링크',n,'간격',round(p0,4));P,F,X=[],[],[]
        for e in zs:
            for i in range(n):
                d=(i+.5)*p0;p,a,b=[s.at(d+h) for h in(0,-.05,.05)];t=(b-a)/np.linalg.norm(b-a);o=np.array([-t[1],t[0]]);o=o if o@(p-m)>0 else -o
                for l0,l1,u0,u1,w,zz,ev in boxes:
                    if i%abs(ev)!=(0 if ev>0 else 1):continue
                    v=[np.r_[p+t*x+o*u,e*(zc+zz)+h] for x in(l0,l1) for u in(u0,u1) for h in(-w/2,w/2)];b0=len(P);P+=v;c=np.mean(v,0)
                    for f in((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5)):
                        if u0>.005 and f==(0,1,5,4) or u1<.01 and f==(2,3,7,6):continue
                        k=np.cross(v[f[1]]-v[f[0]],v[f[2]]-v[f[0]]);f=f if k@(np.mean([v[j] for j in f],0)-c)>0 else f[::-1];h=s.U[s.dk[(i*7+len(F))%len(s.dk)]];F+=[(b0+f[0],b0+f[1],b0+f[2]),(b0+f[0],b0+f[2],b0+f[3])];X+=[h,h]
        s.put(P,F,np.array(X),3)
    # ---- 새 부품
    def flat(s,i):return np.tile(s.U[i].reshape(3,2).mean(0),3)
    def color(s,k,dark=False):   # 조각 k 의 가장 큰 면의 색
        f=np.where(s.q==k)[0];return s.flat(f[np.argmax(s.ar[f])])
    def put(s,P,F,uv,lab=0):
        P,F=np.array(P,float),np.array(F,int);s.P.append(P);s.F.append(F+s.n);s.X.append(np.array(uv) if np.ndim(uv)==2 else np.tile(uv,(len(F),1)));s.B.append(np.full(len(F),lab));s.n+=len(P)
    def box(s,c,h,uv,lab=0,ax=np.eye(3),skip=()):
        v=np.array([np.array(c)+sum(e*k*np.array(a) for e,k,a in zip(S,h,ax)) for S in[(x,y,z) for x in(-1,1) for y in(-1,1) for z in(-1,1)]]);F=[]
        for i,f in enumerate(((0,1,3,2),(4,5,7,6),(0,1,5,4),(2,3,7,6),(0,2,6,4),(1,3,7,5))):   # 뒤 앞 아래 위 왼쪽 오른쪽
            if i in skip:continue
            m=np.cross(v[f[1]]-v[f[0]],v[f[2]]-v[f[0]]);f=f if m@(v[list(f)].mean(0)-v.mean(0))>0 else f[::-1];F+=[(f[0],f[1],f[2]),(f[0],f[2],f[3])]
        s.put(v,F,uv,lab)
    def lathe(s,o,ax,R,uv,lab=0,n=24):   # R: (축 위 거리, 반지름)
        ax=np.array(ax,float);ax/=np.linalg.norm(ax);u=np.cross(ax,[0,1,0] if abs(ax[1])<.9 else [1,0,0]);u/=np.linalg.norm(u);w=np.cross(ax,u);a=np.arange(n)/n*2*np.pi;o=np.array(o,float)
        v=np.array([o+ax*x+(u*np.cos(t)+w*np.sin(t))*max(r,1e-4) for x,r in R for t in a]);f=np.array([h for i in range(len(R)-1) for j in range(n) for A,B,C,D in[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)] for h in((A,D,C),(A,C,B))])
        k=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);g=v[f].mean(1)-o;g-=np.outer(g@ax,ax);e=(k*g).sum();e=e if abs(e)>1e-9 else 1;s.put(v,f if e>0 else f[:,::-1],uv,lab)
    def prism(s,Q,z0,z1,uv,lab=0):   # 옆에서 본 다각형(x, y)을 z 로 두껍게
        Q=np.array(Q,float);n=len(Q);A=(Q[:,0]*np.roll(Q[:,1],-1)-np.roll(Q[:,0],-1)*Q[:,1]).sum();Q=Q if A>0 else Q[::-1];c=Q.mean(0);v=[(x,y,z) for z in(z0,z1) for x,y in Q]+[(*c,z0),(*c,z1)];F=[]
        for j in range(n):k=(j+1)%n;F+=[(j,n+k,n+j),(j,k,n+k),(2*n,k,j),(2*n+1,n+j,n+k)]
        v=np.array(v);f=np.array(F);k=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);s.put(v,f if (k*(v[f].mean(1)-v.mean(0))).sum()>0 else f[:,::-1],uv,lab)
    def floor(s,pieces,y,uv,lab=1,grow=1.0,up=False,n=40):   # 포탑 밑을 막는 판: 조각들의 아래 둘레(볼록)를 y 높이에 깐다
        g=np.concatenate([s.pts(k) for k in pieces]);g=g[g[:,1]<g[:,1].min()+.05][:,[0,2]];a=np.arange(n)/n*2*np.pi;h=g[(g@np.stack([np.cos(a),np.sin(a)])).argmax(0)];h=h[np.r_[True,np.abs(np.diff(h,axis=0)).sum(1)>1e-6]];c=h.mean(0);h=c+(h-c)*grow;v=np.array([(x,y,z) for x,z in h]+[(c[0],y,c[1])]);m=len(h);F=[(j,(j+1)%m,m) for j in range(m)]
        k=np.cross(v[F[0][1]]-v[F[0][0]],v[F[0][2]]-v[F[0][0]])[1];s.put(v,F if (k>0)==up else [f[::-1] for f in F],uv,lab)
    def quad(s,Q,uv,out,lab=0):   # 네 모서리 판 한 장. out 쪽을 본다
        Q=np.array(Q,float);k=np.cross(Q[1]-Q[0],Q[2]-Q[0])@np.array(out,float);s.put(Q,[(0,1,2),(0,2,3)] if k>0 else [(0,2,1),(0,3,2)],uv,lab)
    def round(s,pieces,yk):   # 높이를 누를 때 납작해진 포신을 다시 둥글게
        for k in pieces:f=s.r==k;y=s.G[f,1];c=(y.min()+y.max())/2;s.G[f,1]=c+(y-c)/yk
    def near(s,rgb,tex='tex.png',n=60):   # 그림에서 이 색에 가장 가까운 면들. 원본에 궤도가 없을 때 링크 색으로 쓴다
        from PIL import Image
        Image.MAX_IMAGE_PIXELS=None;i=np.asarray(Image.open(tex).convert('RGB').resize((1024,1024)),float);u=s.U.reshape(-1,3,2).mean(1);c=i[np.clip(((1-u[:,1])*1023).astype(int),0,1023),np.clip((u[:,0]*1023).astype(int),0,1023)];s.dk=np.argsort(np.abs(c-rgb).sum(1)+(s.ar<1e-4)*99)[:n]
    def gun(s,pieces,tip=None,end=.12):   # 포신 조각들. 포구 x 를 tip 으로 맞춰 늘인다. (포구 x, y, z) 를 돌려준다
        f=np.isin(s.r,pieces);s.L[list(pieces)]=2;g=s.G[f];a,z=g[:,0].min(),g[:,0].max()
        if tip:k=(tip-a)/(z-a);s.G[f,0]=a+(g[:,0]-a)*k;print('포신 배율',round(k,3));z=tip
        g=s.G[f];e=g[g[:,0]>z-end];return z,(e[:,1].min()+e[:,1].max())/2,(e[:,2].min()+e[:,2].max())/2,np.ptp(e[:,1])/2
    def save(s,piv,tip,gy,rules='',extra=None):
        t=s.tl.copy();l=s.L[s.q];l=np.where(t>=0,t,l);k=~s.drop[s.q]&~s.cut;G=np.concatenate([s.G]+s.P);T=np.concatenate([s.T[k]]+s.F).astype('i4');U=np.concatenate([s.U[k]]+s.X);B=np.concatenate([l[k]]+s.B);u=np.unique(T);print('크기',G[u].min(0).round(3),G[u].max(0).round(3),'면',len(T),'부품',{n:int(((B&15)==i).sum()) for i,n in enumerate('차체 포탑 포신 궤도 바퀴'.split())})
        smart.write(G,T,U,B);s.out=(G,T,U,B);z=np.abs(s.P[0][:,2]) if s.P else np.array([1,1.4])
        open(os.path.join(here,s.code+'.txt'),'w',encoding='utf8').write('scale 1 1 1\norigin 0 0 0\nturret 9 9\ngun 9 0.1 %.3f 0.0 9 0\ntrack %.3f %.3f 0.04 1.25 1.3 0.04 0.15\n'%(gy,z.min(),z.max())+rules+''.join('wheel %.4f %.4f %.4f\n'%tuple(w) for w in s.W))
        json.dump(dict({"piv":[round(float(v),3) for v in piv],"gy":round(float(gy),3),"mz":round(float(tip-piv[0]),3),"pitch":round(s.pitch,5) if hasattr(s,'pitch') else .14,"wh":s.W.round(4).tolist()},**(extra or {})),open(os.path.join(here,s.code+'.json'),'w'),separators=(',',':'))
def shoe(w,p,hz=(0,),th=.022,horn=.075,hw=.03):   # 흔한 철 링크: 판, 접지 돌기 둘, 안쪽 이
    return [(-.47*p,.47*p,.002,th,w,0,1),(-.35*p,-.14*p,th,th*2,w*.94,0,1),(.1*p,.32*p,th,th*2,w*.94,0,1)]+[(-.2*p,.2*p,-horn,.002,hw,z,1) for z in hz]
def wl(L,k,o):return [(w[0]*k+o,w[1]*k,w[2]*k)+tuple(w[3:]) for w in L]   # 조각 목록에서 읽은 바퀴 자리를 배율 k, 치우침 o 로 옮긴다
