# 76mm ZiS-3: 구멍 난 방패를 새로 만들고, 들려 있던 포신을 수평으로 눕힌다
from gun import *
CODE=globals().get('CODE','zis3');C=Gun(CODE,5.9,5.4,-.27);S=C.sel;X0=-.27
W=S(lambda a,z,c:min(abs(a[2]),abs(z[2]))>.57 and a[1]<.3 and a[0]>-.6 and z[1]>.6 and a[2]*z[2]>0);T=S(lambda a,z,c:z[1]<.56 and c[0]<-.9 or a[0]<-2.5)
C.drop[[55,75,71,19,11,44,17]]=1;O=S(lambda a,z,c:c[1]>.58);O=[k for k in O if k not in W and k not in T]
B=[k for k in(63,65,76,34,68) if k in O];g,h=C.tilt(63,.72,2.6);print('기울기',g.round(2),h)
C.rot([k for k in O if k not in(77,4,72,37)],-g,-.05,1.0);m=C.mask([k for k in O if k not in(77,)]);C.G[m,1]-=.03;C.refresh()
C.label(O,1);C.label(B,2);C.label(W,4+16);C.label([k for k in T if k not in(69,78)],3);print('다리 면',C.legs([69,78],-.16,.2))
C.bolts(.495,.42,.57);C.drop[S(lambda a,z,c:a[1]>1.33)]=1;x,gy,_,r=C.gun([63],tip=2.50);print('포구',x,gy,r)
if CODE=='zis2':x=C.barrel(63,.98,3.2,gy,.040,.057,r=.056)   # 57mm ZiS-2: 같은 포가, 제퇴기 없는 긴 포신
uv=C.paint([55]);fl=C.color(55);X=lambda y,z:.13-(y-.9)*.30-max(0,abs(z)-.57)*.25
ys=[.52,.80,.97,1.07,1.19,1.33];zs=[.15,.24,.38,.57]
def half(e):
    L=[]
    for i in range(5):
        for j in range(3):
            if e<0 and i==3 and j==1:continue   # 조준창
            L.append([(e*zs[j],ys[i]),(e*zs[j+1],ys[i]),(e*zs[j+1],ys[i+1]),(e*zs[j],ys[i+1])])
    for i in(2,3):L.append([(e*.57,ys[i]),(e*.80,ys[i]+(.03 if i==2 else 0)),(e*.80,ys[i+1]),(e*.57,ys[i+1])])
    L.append([(e*.57,ys[4]),(e*.80,ys[4]),(e*.73,ys[5]),(e*.57,ys[5])]);L.append([(0,1.21),(e*.15,ys[4]),(e*.15,ys[5]),(0,ys[5])]);return L
C.plate(half(1)+half(-1),X,.008,uv)
C.rivets([(e*z,y) for e in(-1,1) for z,y in[(.19,.60),(.19,.74),(.19,.88),(.19,1.02),(.19,1.26),(.48,.60),(.48,.74),(.48,.88),(.48,1.02),(.48,1.26),(.62,1.03),(.62,1.26),(.75,1.05),(.75,1.18)]],X,fl)
for e in(-1,1):   # 윗단 경첩과 버팀대
    for z in(.3,.66):C.box((X(1.19,e*z)+.01,1.19,e*z),(.01,.02,.05),fl,1)
    a,b=np.array([X(1.05,e*.4)-.01,1.05,e*.4]),np.array([-.18,.84,e*.17]);d=b-a;l=np.linalg.norm(d);C.lathe(a,d,[(0,.014),(l,.014)],fl,1,8)
C.finish([-.05,gy],x+.05,[0,.495,.465],{"sh":[round(.13+.05-(gy-.9)*.30-.035,3),0,.30,.57,.25,.08],"tr":[-.14,.5,.3,.3],"rec":.3})
