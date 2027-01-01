# 7.5cm PaK 40: 좁고 높은 방패를 떼고 실물처럼 낮고 넓은 두 겹 방패를 만든다. 포신을 수평으로, 포 높이를 낮추고, 다리를 늘인다
from gun import *
C=Gun('pak40',4.94,5.3,-.075);S=C.sel
W=S(lambda a,z,c:min(abs(a[2]),abs(z[2]))>.58 and a[1]<.1 and z[0]<.5 and a[0]>-.5)
T=S(lambda a,z,c:z[1]<.60 and c[0]<-.45 or a[0]<-2);O=S(lambda a,z,c:c[1]>.56 and a[1]>.44 and not(z[0]-a[0]>2 and a[1]<.1))
C.drop[[163,147,129]]=1;O=[k for k in O if k not in(163,147,129)+tuple(W)+tuple(T)];B=[164,140,153,124,162,189]
g,h=C.tilt(164,.4,1.9);print('기울기',g.round(2),h);R=[k for k in O if k not in(179,)];C.rot(R,-g,0,1.05)
m=C.mask(O);hi=C.G[m,1];C.G[m,1]=np.where(hi>.9,hi-.11,np.interp(hi,[.44,.9],[.44,.79]));C.refresh()
C.label(O,1);C.label(B,2);C.label(W,4+16);C.label([k for k in T if k!=158],3);C.stretch(T,-.45,-1.9,1.42,.45);print('다리 면',C.legs([158],-.28,.16))
C.bolts(.41,.38,.6);x,gy,_,r=C.gun([164],tip=2.62);print('포구',x,gy,r)
uv=C.paint([163]);fl=C.color(163);X=lambda y,z:.13-(y-.85)*.34-max(0,abs(z)-.45)*.62
def half(e):
    q=lambda a,b,c,d:[(e*p[0],p[1]) for p in(a,b,c,d)];y=[.55,.86,1.13,1.25];L=[]
    for i in range(3):
        L.append(q((.15,y[i]),(.45,y[i]),(.45,y[i+1]),(.15,y[i+1])))
    L.append(q((0,y[2]),(.15,y[2]),(.15,y[3]),(0,y[3]-.03)));L.append(q((.45,y[0]),(.55,y[0]+.03),(.55,y[1]),(.45,y[1])));L.append(q((.45,y[1]),(.55,y[1]),(.55,y[2]),(.45,y[2])));L.append(q((.45,y[2]),(.55,y[2]),(.55,y[3]),(.45,y[3])))
    L.append(q((.55,y[1]),(.90,y[1]+.02),(.90,y[2]),(.55,y[2])));L.append(q((.55,y[2]),(.90,y[2]),(.84,1.20),(.55,y[3])));return L
Q=half(1)+half(-1);C.plate(Q,X,.006,uv);C.plate(Q,lambda y,z:X(y,z)-.05,.006,uv)
C.rivets([(e*z,y) for e in(-1,1) for z,y in[(.2,.62),(.2,.78),(.2,.94),(.2,1.08),(.4,.62),(.4,.78),(.4,.94),(.4,1.08),(.3,1.2),(.5,.92),(.5,1.18),(.62,.92),(.62,1.16),(.82,.94),(.82,1.12)]],X,fl)
for e in(-1,1):   # 방패 두 겹을 잇는 기둥과 버팀대
    for z,y in((.3,.62),(.3,1.19),(.7,.95)):C.box((X(y,e*z)-.028,y,e*z),(.022,.02,.02),fl,1)
    C.box((-.06,.80,e*.27),(.13,.016,.016),fl,1)
C.box((X(1.02,-.3)+.008,1.02,-.3),(.008,.035,.075),fl,1,np.array([[1,-.0,0],[-.32,.95,0],[0,0,1]]))   # 조준창 덮개
C.finish([-.07,gy],x+.07,[0,.41,.41],{"sh":[round(.13+.07-(gy-.85)*.34+.012-.075,3),0,.34,.45,.62,.1],"tr":[-.2,.45,.3,.42],"rec":.3})
