# 병사가 손에 드는 화기. 15크레딧 모델을 화기 좌표(원점 = 권총손잡이, +x 총구, 미터)로 맞추고 bake 가 다룰 수 있게 5배로 키운다
# python arm.py k98 orig.raw 색.png   → src2.raw src3.raw tex.rgb.  그다음 bake src3.raw tex.rgb 4096 arm.txt L0 12000 2048, 같은 것으로 L1 4500 1024 (모서리를 나눈 src2 는 줄일 때 틈이 벌어진다)
import sys,numpy as np
from PIL import Image
from smart import load,write
k,raw,png=sys.argv[1:4];K=5;UP=3
V,T,U,g=load(raw);G=np.stack([-V[:,0],V[:,2],V[:,1]],1);x0,x1=G[:,0].min(),G[:,0].max()
def at(i,f):G[g==i]=f(G[g==i].copy())
if k=='k98':                       # 조각: 0 1 원판, 2 꽂을대, 3 노리쇠 손잡이, 4 앞 총열, 5 가늠자, 6 나머지
    G*=1.11/(x1-x0);G-=[G[:,0].min()+.349,0,0];G-=[0,.0639-.036,-.0148]    # 전장 1110mm, 총열 축 y .036
    W=1.25;G[g!=3,2]*=W                                                   # 좌우로 눌려 나온 것을 되돌린다
    def sight(p):p[:,2]*=.5;p[:,1]-=.002;return p                         # 너무 넓은 가늠자
    def rod(p):b=p[:,0].min();p[:,0]=b+(p[:,0]-b)*.6;p[:,1]+=.0045;return p # 길고 처진 꽂을대
    at(5,sight);at(2,rod)
lb=np.ones(len(T),'u1')
if k=='mp40':                      # 전장 833mm, 손잡이 원점은 개머리판 끝에서 290mm, 총열 축 y .045. 탄창은 번호 2 로 따로 뗀다
    k0=.833/(x1-x0);G*=k0;G-=[G[:,0].min()+.29,.0597,0];G[:,2]*=.9
    c=G[T].mean(1);m=(c[:,0]>.23)&(c[:,0]<.31)&(c[:,1]<-.024);lb[m]=2;q=G[T[m]].reshape(-1,3);print('탄창',m.sum(),q.min(0).round(3),q.max(0).round(3))
print('범위',G.min(0).round(3),G.max(0).round(3))
write(G*K+[0,UP,0],T,U,lb)
a=np.asarray(Image.open(png).convert('RGB')).astype('f4');m=a.max(2);s=(m-a.min(2))/np.maximum(m,12);w=np.clip((s-.06)/.08,0,1)[...,None]
if k=='mp40':w=w*np.clip((a[...,:1]-a[...,2:])/10-.4,0,1);a=a*w*1.1+a*(1-w)*(.78-.36*m[...,None]/255)  # 푸른 쇠도 쇠로 본다. 이미 어두운 탄창은 덜 어둡게
else:a=a*w*1.1+a*(1-w)*np.array([.48,.49,.52],'f4')  # 쇠가 밝은 회색으로 나온다. 청색 산화 피막에 맞춰 어둡게
np.clip(a+.5,0,255).astype('u1').tofile('tex.rgb')
