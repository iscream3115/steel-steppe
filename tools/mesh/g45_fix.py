# 45mm 53-K: 들린 포신을 눕히고, 틈이 벌어진 방패를 떼고 새로 만들고, 포 높이를 낮춘다
from gun import *
CODE=globals().get('CODE','g45');C=Gun(CODE,4.0,3.1,-.625);S=C.sel
W=S(lambda a,z,c:min(abs(a[2]),abs(z[2]))>.52 and z[1]-a[1]>.5 and a[2]*z[2]>0);T=S(lambda a,z,c:z[1]<.47 and c[0]<-.9)
g=C.pts(137);f=g[(abs(g[:,2])<.3)&(g[:,1]>.6)];c,a=np.linalg.lstsq(np.stack([np.ones(len(f)),-f[:,1]],1),f[:,0],rcond=None)[0];uv=C.paint([137]);fl=C.color(137)
D=S(lambda p,z,m:m[1]>.55 and abs(m[2])>.05 and abs(m[0]-c+a*m[1])<.07 and max(z-p)<.2)+[137,109];C.drop[D]=1;print('뗀 조각',len(D),C.cnt[D].sum())
O=S(lambda a,z,c:a[1]>.49 and not(z[0]-a[0]>2));O=[k for k in O if k not in W and k not in T]+[124]
B=[k for k in(103,121,92,122,72,159,61,49,96) if k in O];g,h=C.tilt(103,0,1.1);print('기울기',g.round(2),h)
C.rot([k for k in O if k not in(124,67,85)],-g,-.05,.88);m=C.mask(O);y=C.G[m,1];C.G[m,1]=np.where(y>.72,y-.11,np.interp(y,[.43,.72],[.43,.61]));C.refresh()
C.label(O,1);C.label(B,2);C.label(W,4+16);C.label(T,3);C.stretch(T+[140],-.35,-1.9,1.06,.5);print('다리 면',C.legs([140],-.24,.14))
m=(C.q==108)&(abs(C.M[:,2])>.5)&(np.hypot(C.M[:,0],C.M[:,1]-.385)>.1);C.tl[m]=4+16   # 차축과 한 조각인 바퀴 안쪽
C.bolts(.385,.36,.52);C.drop[S(lambda a,z,c:max(z-a)<.16 and (abs(c[2])>.3 and c[1]>.56 or c[1]>.86 and abs(c[2])>.1) )]=1;x,gy,_,r=C.gun([103],tip=1.47);print('포구',x,gy,r)
if CODE=='m42':x=C.barrel(103,.60,2.49,gy,.032,.045,1.12)   # 1942년형 M-42: 포신만 1m 길다
X=lambda y,z:.05-(y-.8)*.42-max(0,abs(z)-.33)*.7
ys=[.47,.80,.95,1.05,1.20];zs=[.10,.18,.33,.44,.51]
def half(e):
    L=[]
    for i in range(4):
        for j in range(4):
            if e<0 and i==2 and j==1:continue   # 조준창
            q=[(zs[j],ys[i]),(zs[j+1],ys[i]),(zs[j+1],ys[i+1]),(zs[j],ys[i+1])]
            if i==3 and j==2:q[2]=(.43,1.185)
            if i==3 and j==3:q[2]=(.495,1.12);q[3]=(.43,1.185)
            L.append([(e*p,y) for p,y in q])
    for i in(2,3):L.append([(0,ys[i]),(e*.10,ys[i]),(e*.10,ys[i+1]),(0,ys[i+1])])
    return L
C.plate(half(1)+half(-1),X,.007,uv)
C.rivets([(e*z,y) for e in(-1,1) for z,y in[(.14,.55),(.14,.67),(.14,.78),(.14,.90),(.29,.55),(.29,.67),(.29,.78),(.29,.92),(.38,.55),(.38,.7),(.38,.86),(.38,1.0),(.14,1.15),(.29,1.15)]],X,fl,1,.009)
for e in(-1,1):   # 접는 윗단의 경첩, 버팀대
    for z in(.16,.28):C.box((X(1.05,e*z)+.008,1.05,e*z),(.008,.016,.03),fl,1)
    a=np.array([X(.9,e*.25)-.01,.9,e*.25]);d=np.array([-.24,.56,e*.10])-a;C.lathe(a,d,[(0,.011),(np.linalg.norm(d),.011)],fl,1,8)
C.finish([-.05,gy],x+.05,[0,.385,.385],{"sh":[round(.05+.05-(gy-.8)*.42-.035,3),0,.42,.33,.7,.08],"tr":[-.2,.4,.2,.36],"rec":.22})
