# 85mm 52-K: 기둥 높이를 줄여 포축을 1.56m 로 맞추고, 하얗게 나온 받침 나사를 칠한다
from gun import *
C=Gun('k52',6.9,6.9,.56);C.code='aa85';S=C.sel;m=np.ones(len(C.G),bool);C.G[:,1]=np.interp(C.G[:,1],[0,.75,1.45,9],[0,.75,1.19,8.74]);C.refresh()
O=S(lambda a,z,c:a[1]>.60 and abs(c[2])<1.2 and -1.9<c[0]<4 and not(c[1]<1.05 and z[0]<-1.2));B=[174,192,106,190]
C.label(O,1);C.label(B,2);x,gy,_,r=C.gun([174]);print('포구',x,gy,r,'윗부분',len(O));C.whiten('tex.png',C.color(68))
C.finish([0,gy],x,[0,.4,.4],{"rec":.6},'fieldgun\nwz 99\n')
