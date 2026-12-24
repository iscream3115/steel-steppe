# 5cm PaK 38 전용. 모서리처럼 꺾여 나온 방패 옆판을 폈다가 실물처럼 끝만 둥글게 말고, 옆판에 있던 조준창을 앞면으로 옮긴다.
# 실물에 없는 앞쪽 손잡이는 눌러 없애고, 오른쪽 창은 판으로 막는다. 바퀴 폭, 아래 방패 폭, 다리 길이도 실물에 맞춘다. src.raw 가 있는 작업 폴더에서 돌리면 src2.raw 를 만든다
import numpy as np,struct,math
b=open('src.raw','rb').read();nv,nt=struct.unpack('<II',b[:8]);V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8');T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3)
x,y,z=-V[:,0],V[:,2].copy(),V[:,1].copy();s=np.sign(z);w=abs(z);P=np.stack([x,y,z],1)
A=P[T];m=A.mean(1);n=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]);a=np.linalg.norm(n,axis=1);n/=a[:,None]+1e-15
x0=lambda y:.1066-(y-.2201)*.5735              # 가운데 판 앞면의 x
F,CO=.110,.60                                  # 옆판이 시작되는 |z|, 옆판을 따라간 길이에 대한 |z| 비율
FLAT,R,ANG,K=.190,.163,math.radians(45),.83    # 새 방패: 평평한 반폭, 둥근 부분의 반지름과 각도, 옆판 길이를 줄이는 비율
U=np.frombuffer(b,'<f4',nt*6,8+nv*12+nt*12).reshape(-1,6);keep=np.ones(nt,bool);NP=[];NT=[];NU=[]
X=x.copy();W=w.copy();cnt=0
def roll(u,d):                                 # 판을 따라간 길이 u, 앞면에서의 높이 d → 새 (x 차이, |z|)
    th=np.clip((u-FLAT)/R,0,ANG);ex=np.maximum(u-FLAT-R*ANG,0)
    return -R*(1-np.cos(th))-ex*math.sin(ANG)+d*np.cos(th),np.minimum(u,FLAT)+R*np.sin(th)+ex*math.cos(ANG)+d*np.sin(th)
for sg in(-1,1):
    q=(m[:,2]*sg>.13)&(m[:,2]*sg<.25)&(m[:,1]>-.02)&(m[:,1]<.25)&(m[:,0]>-.1)&(m[:,0]<.2)&(n@np.array([.6045,.2337,.7617*sg])>.97)
    t=(m[q,2]*sg-F)/CO;Y=m[q,1];M=np.stack([t,t*Y,t*t,t*t*Y],1);v=m[q,0]-x0(Y);wt=np.sqrt(a[q]);c=np.zeros(4)
    ok=np.ones(len(v),bool)
    for _ in range(6):c=np.linalg.lstsq(M[ok]*wt[ok,None],v[ok]*wt[ok],rcond=None)[0];r=v-M@c;ok=(r>-.004)&(r<.02)  # 앞면만 남긴다
    tt=(w-F)/CO;xf=x0(y)+tt*(c[0]+c[1]*y)+tt*tt*(c[2]+c[3]*y)
    g=1+(.62-1)*np.clip(tt/.03,0,1);d=(x-xf)*g
    k=(z*sg>F)&(w<.272)&(y>-.047)&(y<.275)&(d<.030)&(d>-.042)&(x<.21)
    g3=k[T].all(1)&(d[T].mean(1)>.012)&(y[T].mean(1)>.137)&(y[T].mean(1)<.190)&(tt[T].mean(1)<.11);keep&=~g3   # 창을 가로지르는 손잡이
    dx,dz=roll(F+tt[k]*K,np.minimum(d[k],.004));X[k]=x0(y[k])+dx;W[k]=dz
    if sg>0:                                   # 오른쪽 창을 막는 판. 색은 바로 아래 판에서 가져온다
        tg=np.linspace(.012,.095,24);yg=np.linspace(.112,.216,30);Tg,Yg=np.meshgrid(tg,yg)
        cl=np.where(k[T].all(1)&(n[:,0]>.4)&(abs(d[T].mean(1))<.002)&(y[T].mean(1)<.10)&(y[T].mean(1)>-.02))[0];cu=np.stack([tt[T[cl]].mean(1),y[T[cl]].mean(1)],1)
        for dd,fl in((.0065,0),(-.0165,1)):
            dx,dz=roll(F+Tg.ravel()*K,dd);o=nv+sum(map(len,NP));NP.append(np.stack([-(x0(Yg.ravel())+dx),dz,Yg.ravel()],1))
            for r_ in range(29):
                for c_ in range(23):
                    q0=o+r_*24+c_
                    for t3 in((q0,q0+1,q0+25),(q0,q0+25,q0+24)):
                        NT.append(t3 if fl else t3[::-1]);e_=np.argmin(((cu-(tg[c_],yg[r_]-.11))**2).sum(1));NU.append(np.tile(U[cl[e_]].reshape(3,2).mean(0),3))
    cnt+=int(k.sum());print('옆판',sg,int(k.sum()),'남은 오차',np.abs(r[ok]).mean().round(4),'가장자리',W[k].max().round(3))
e=(y<-.044)&(x>.205)&(x<.27)&(w<.29);W[e]*=1.2                                  # 아래 방패
h=np.hypot(x-.14,y+.0872);q=(w>.28)&(h<.2)&~e;W[q]+=.064                          # 바퀴를 바깥으로
q=(y<-.03)&(x<-.3);dl=np.clip(-.3-x[q],0,.52)*.2;X[q]-=dl;W[q]+=dl*.32           # 다리 늘이기
O=np.concatenate([np.stack([-X,s*W,y],1)]+NP).astype('<f4');T2=np.concatenate([T[keep],np.array(NT,'<i4')]);U2=np.concatenate([U[keep],np.array(NU,'<f4')])
open('src2.raw','wb').write(struct.pack('<II',len(O),len(T2))+O.tobytes()+T2.astype('<i4').tobytes()+U2.astype('<f4').tobytes());print('지운 면',int((~keep).sum()),'막은 판',len(NT))
