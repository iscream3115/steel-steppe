# BA-64: 바퀴 네 개와 기관총 포탑. 궤도가 없다
from car import *
C=Car('ba64',3.83,3.95)
C.turret(lambda a,z,c:(c[1]>1.66 and a[1]>1.62 and not(a[1]<1.68 and z[0]>.1)) or a[1]>1.70)
x,gy,gz,_=C.gun([85])
C.wheels(wl([(-.887,.402,.395),(1.317,.392,.395)],3.83/3.9,0),.55)
C.pitch=.2;C.save((-.71,1.65,0),x,gy)
