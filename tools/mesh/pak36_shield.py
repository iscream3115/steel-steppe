# 3.7cm PaK 36 전용. 평평하게 나온 방패의 양옆을 실물처럼 뒤로 꺾고 날개판 아래 모서리를 비스듬히 자른다.
# src.raw 가 있는 작업 폴더에서 돌리면 src2.raw 를 만들고, 그것을 bake 에 넣는다
import numpy as np,struct,math
b=open('src.raw','rb').read();nv,nt=struct.unpack('<II',b[:8]);V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8')
x,y,z=-V[:,0],V[:,2].copy(),V[:,1].copy();s=np.sign(z);w=abs(z)
C,N=(.24807,.14647),(.8682,.4961);D=(x-C[0])*N[0]+(y-C[1])*N[1]   # 방패 앞면에서의 거리
Z0,ANG,LOW,UP=.150,math.radians(40),-.070,1.4                    # 꺾는 자리, 각도, 가운데 판의 밑변, 날개 밑변이 올라가는 기울기
k=(y>-.08)&(w>Z0)&(w<.27)&((D<.012)|(D<.045)&(w>.2))&((D>-.017)|(D>-.045)&((w>.235)|(y>.115)&(y<.142)))&(x>.1)&(x<.4)
r=(w>.155)&(w<.225)&(x>.19)&(x<.32)&(y>-.02)&(y<.03)&~k;y[r]=-.02+(y[r]+.02)*.3  # 방패 뒤 현가 받침이 꺾인 날개를 뚫지 않게 조금 낮춘다
lo=LOW+(w-Z0)*UP;d=np.where(k,np.maximum(lo-y,0),0);y+=d;x=x-d*N[1]/N[0]          # 면을 따라 올린다
q=np.where(k,w-Z0,0);x=x-q*math.sin(ANG);w=w-q*(1-math.cos(ANG))
O=np.stack([-x,s*w,y],1).astype('<f4');open('src2.raw','wb').write(b[:8]+O.tobytes()+b[8+nv*12:]);print('방패 날개 점',int(k.sum()),'받침 점',int(r.sum()))
