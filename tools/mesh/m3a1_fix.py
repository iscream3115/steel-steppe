# M3A1 정찰차: 바퀴 네 개. 가운데 기둥의 기관총만 돈다
from car import *
C=Car('m3a1',5.9,5.7)
C.turret(lambda a,z,c:a[1]>2.10 and c[0]>-1.3)
x,gy,gz,_=C.gun([212])
C.wheels([(-1.438,.506,.50),(1.786,.50,.50)],.62)
C.pitch=.2;C.save((-.47,2.10,0),x,gy)
