# 포탑이 돌아간 채 나온 모델을 정면으로 돌려놓는다 (fbx2raw 다음, bake 전)
# python turn.py src.raw out.raw 설정.json
# 설정: scale·origin 은 <차종>.txt 와 같은 값. ring [y, x, z, 반지름] 안쪽 위와 box [y, x] 위쪽 앞이 포탑이다.
#       yaw 포탑이 돌아간 각도(도), gun [x0, x1, z, 기울기] 돌린 뒤 링 중심 기준 포신 축 z + 기울기·x 를 x0~x1 사이에서 서서히 0으로 당긴다
import sys,json,struct,numpy as np
b=open(sys.argv[1],'rb').read();nv,nt=struct.unpack('<II',b[:8]);V=np.frombuffer(b,'<f4',nv*3,8).reshape(-1,3).astype('f8');T=np.frombuffer(b,'<i4',nt*3,8+nv*12).reshape(-1,3).copy();UV=b[8+nv*12+nt*12:]
c=json.load(open(sys.argv[3]));S=np.array(c['scale']);O=np.array(c['origin']);P=(np.stack([-V[:,0],V[:,2],V[:,1]],1)-O)*S
ry,cx,cz,R=c['ring'];by,bx=c['box'];m=P[T].mean(1);t=(m[:,1]>by)&(m[:,0]>bx)|(m[:,1]>ry)&(np.hypot(m[:,0]-cx,m[:,2]-cz)<R)
u=np.unique(T[t]);new=np.full(nv,-1);new[u]=nv+np.arange(len(u));Q=P[u].copy();T[t]=new[T[t]]
a=np.radians(c['yaw']);x,z=Q[:,0]-cx,Q[:,2]-cz;x,z=x*np.cos(a)+z*np.sin(a),-x*np.sin(a)+z*np.cos(a)
x0,x1,g0,g1=c['gun'];w=np.clip((x-x0)/(x1-x0),0,1);w=w*w*(3-2*w);z=z-w*(g0+g1*np.maximum(x,x1));Q[:,0]=x+cx;Q[:,2]=z # 링 중심도 차체 중심선으로 온다
P=np.concatenate([P,Q])/S+O;V=np.stack([-P[:,0],P[:,2],P[:,1]],1).astype('<f4');print('turret tris',int(t.sum()))
with open(sys.argv[2],'wb') as f:f.write(struct.pack('<II',len(V),nt));f.write(V.tobytes());f.write(T.astype('<i4').tobytes());f.write(UV)
