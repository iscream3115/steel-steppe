# 15크레딧(스마트 토폴로지) 견인포 공용. car.py 의 Car 에 화포 부품 번호(0 받침, 1 좌우로 도는 윗부분, 2 포신, 3 다리, 4 바퀴)와 방패 만들기를 더한다
# 쓰는 법은 pak40_fix.py, zis3_fix.py, g45_fix.py, aa85_fix.py. 원점은 바퀴 축 아래 땅, +x 포구, y 위, z 오른쪽, 미터
from car import *
class Gun(Car):
    def sel(s,f):return [k for k in range(s.N) if not s.drop[k] and f(s.a[k],s.z[k],s.c[k])]
    def refresh(s):
        o=np.argsort(s.r,kind='stable');i=np.r_[0,np.cumsum(np.bincount(s.r,minlength=s.N))][:-1];g=s.G[o];s.a,s.z=np.minimum.reduceat(g,i),np.maximum.reduceat(g,i);s.c=(s.a+s.z)/2;s.M=s.G[s.T].mean(1)
    def mask(s,K):return np.isin(s.r,list(K))
    def label(s,K,l):s.L[list(K)]=l
    def rot(s,K,deg,px,py):   # 옆에서 볼 때 (px, py) 를 중심으로 돌린다. +면 포구가 올라간다
        m=s.mask(K);t=np.radians(deg);x,y=s.G[m,0]-px,s.G[m,1]-py;s.G[m,0]=px+x*np.cos(t)-y*np.sin(t);s.G[m,1]=py+x*np.sin(t)+y*np.cos(t);s.refresh()
    def tilt(s,k,x0,x1):   # 조각 k 의 축이 기운 각(도)
        g=s.pts(k);g=g[(g[:,0]>=x0)&(g[:,0]<=x1)];e=np.polyfit(g[:,0],g[:,1],1);return np.degrees(np.arctan(e[0])),len(g)
    def legs(s,K,hx,hz,hy=9):   # 조각 K 에서 x<hx, |z|>hz 인 면은 다리
        m=np.isin(s.q,list(K))&(s.M[:,0]<hx)&(abs(s.M[:,2])>hz)&(s.M[:,1]<hy);s.tl[m]=3;return m.sum()
    def stretch(s,K,x0,x1,kx,kz=1):   # 다리를 늘인다: x0 에서 x1 까지만 늘이고 그 뒤(발톱)는 모양 그대로 옮긴다
        m=s.mask(K)&(s.G[:,0]<x0);d=np.clip(x0-s.G[m,0],0,x0-x1)*(kx-1);s.G[m,0]-=d;s.G[m,2]+=np.sign(s.G[m,2])*d*(kz)*.5;s.refresh()
    def paint(s,K):   # 조각 K 의 고른 색 자리. (가로 0~1, 세로 0~1) → uv
        f=np.where(np.isin(s.q,list(K)))[0];u=s.U[f].reshape(-1,3,2);e1,e2=u[:,1]-u[:,0],u[:,2]-u[:,0];a=abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]);t=u[np.argmax(a)];return lambda p,q:t[0]+(.08+.44*np.clip(p,0,1))*(t[1]-t[0])+(.08+.4*np.clip(q,0,1))*(t[2]-t[0])
    def plate(s,Q,X,th,uv,lab=1,n=2):   # Q: 칸마다 네 모서리 (z, y). X(y, z): 앞면의 x. 이웃 칸과 나누지 않는 변에는 옆면을 세운다
        P,F,C=[],[],[];zs=np.array([p for c in Q for p in c]);z0,y0=zs.min(0);z1,y1=zs.max(0)
        def tri(v):
            b=len(P);P.extend(v);F.append((b,b+1,b+2));C.append(np.concatenate([uv((p[2]-z0)/(z1-z0),(p[1]-y0)/(y1-y0)) for p in v]))
        def quad(a,b,c,d,out):
            k=np.cross(b-a,c-a)+np.cross(c-a,d-a);v=[a,b,c,d] if k@out>0 else [d,c,b,a];tri([v[0],v[1],v[2]]);tri([v[0],v[2],v[3]])
        f=lambda z,y,d:np.array([X(y,z)-d,y,z]);key=lambda p,q:tuple(sorted([(round(p[0],4),round(p[1],4)),(round(q[0],4),round(q[1],4))]));E={}
        for c in Q:
            c=np.array(c,float);m=c.mean(0)
            g=lambda i,j:(c[0]*(1-i/n)+c[1]*i/n)*(1-j/n)+(c[3]*(1-i/n)+c[2]*i/n)*j/n
            for i in range(n):
                for j in range(n):
                    h=[g(i,j),g(i+1,j),g(i+1,j+1),g(i,j+1)];quad(*[f(*p,0) for p in h],np.array([1,0,0]));quad(*[f(*p,th) for p in h],np.array([-1,0,0]))
            for i in range(4):E.setdefault(key(c[i],c[(i+1)%4]),[]).append((c[i],c[(i+1)%4],m))
        for v in E.values():
            if len(v)>1:continue
            a,b,m=v[0];o=(a+b)/2-m;e=b-a;o=np.array([0,-e[0]*1.,e[1]])*(1 if np.array([-e[0],e[1]])@o[::-1]>0 else -1);quad(f(*a,0),f(*b,0),f(*b,th),f(*a,th),o)
        s.put(P,F,np.array(C),lab)
    def rivets(s,L,X,uv,lab=1,r=.011):
        for z,y in L:e=1e-3;n=np.cross([X(y+e,z)-X(y,z),e,0],[X(y,z+e)-X(y,z),0,e]);n=n if n[0]>0 else -n;s.lathe((X(y,z),y,z),n,[(0,r),(.005,r*.8),(.008,0)],uv,lab,6)
    def whiten(s,tex,uv,lim=175):   # 그림에서 하얗게 나온 쇠막대를 uv 색으로
        from PIL import Image
        im=np.asarray(Image.open(tex).convert('L').resize((1024,1024)));u=s.U.reshape(-1,3,2).mean(1);m=im[np.clip(((1-u[:,1])*1023).astype(int),0,1023),np.clip((u[:,0]*1023).astype(int),0,1023)]>lim;s.U[m]=np.tile(uv,(m.sum(),1));print('하얀 면',m.sum())
    def bolts(s,wy,r,zw):   # 바퀴 원판에 박힌 작은 조각은 바퀴와 함께 돈다
        for k in range(s.N):
            if s.L[k]!=4+16 and not s.drop[k] and np.hypot(s.c[k,0],s.c[k,1]-wy)<r and abs(s.c[k,2])>zw and max(s.z[k]-s.a[k])<.3:s.L[k]=4+16;s.tl[s.q==k]=-1
    def barrel(s,k,x0,tip,gy,r1,cal,flare=1.,r=0):   # 조각 k 의 x0 앞을 잘라 내고 곧은 포신을 tip 까지 새로 잇는다. r1 포구 반지름, cal 구경(m), r 자른 곳 반지름(안 주면 잰다)
        f=s.q==k;s.cut[f&(s.M[:,0]>x0)]=1;g=s.G[s.T[f&(abs(s.M[:,0]-x0)<.15)].ravel()];r=r or np.ptp(g[:,1])/2;uv=s.color(k);print('포신 자른 곳 반지름',round(r,3));L=tip-x0
        s.lathe((x0,gy,0),(1,0,0),[(-.06,r+.004),(0,r+.004),(.005,r),(L*.55,(r*.45+r1*.55)),(L-.10,r1),(L-.095,r1*flare),(L,r1*flare),(L,cal/2),(L-.12,cal/2)],uv,2,20);s.lathe((tip-.10,gy,0),(1,0,0),[(0,cal/2),(.002,0)],s.flat(s.dk[0]) if hasattr(s,'dk') else uv,2,14);return tip
    def finish(s,piv,mz,wh,gun,rules=''):
        s.W=np.array([wh]);s.pitch=.1;s.save(piv,mz+piv[0],piv[1],rules,{"gun":gun})
