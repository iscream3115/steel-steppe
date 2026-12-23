# bake 결과(<이름>.geo .col .nrm 두 벌)를 js/m_<차종>.js 로 묶는다
# python pack.py 차종 L0 4096 L1 1024 '{"piv":[..],"wh":[[..]],...}'
import sys,base64,io,json,os
from PIL import Image
k,a,sa,b,sb,meta=sys.argv[1],sys.argv[2],int(sys.argv[3]),sys.argv[4],int(sys.argv[5]),json.loads(sys.argv[6])
B=lambda x:base64.b64encode(x).decode()
tone=meta.pop('tone',None) # 도색 보정 [빨강, 초록, 파랑 배율]: 녹색 도장에만 걸고, 붉은 얼룩은 도장색으로 덮는다
def paint(i):
    import numpy as np
    a=np.asarray(i).astype('f4');m=a.mean(2)+1e-3;w=np.clip((a[...,1]/((a[...,0]+a[...,2])/2+1e-3)-1)/.12,0,1)[...,None];g=a[w[...,0]>.9].mean(0);t=np.array(tone,'f4')
    red=np.clip((a[...,0]/(a[...,1]+1e-3)-1.12)/.1,0,1)[...,None];a=a*(1-red)+red*(m[...,None]*g/g.mean());w=np.maximum(w,red)
    return Image.fromarray(np.clip(a*(1-w)+a*t*w+.5,0,255).astype('u1'))
def im(p,s,q,r=None):
    i=Image.frombytes('RGB',(s,s),open(p,'rb').read())
    if tone and p.endswith('.col'):i=paint(i)
    if r and r<s:i=i.resize((r,r),Image.LANCZOS)
    o=io.BytesIO();i.save(o,'WEBP',quality=q,method=5);print(p,len(o.getvalue())//1024,'KB');return B(o.getvalue())
d=dict(meta,geo=B(open(a+'.geo','rb').read()),col=im(a+'.col',sa,84),nrm=im(a+'.nrm',sa,86,2048),geo1=B(open(b+'.geo','rb').read()),col1=im(b+'.col',sb,84),nrm1=im(b+'.nrm',sb,88))
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','js','m_%s.js'%k)
open(out,'w',encoding='utf-8').write('// Meshy 모델을 tools/mesh 로 줄여 구운 것. 직접 고치지 않는다\nEXT_DATA.%s=%s;\n'%(k,json.dumps(d,separators=(',',':'))));print(os.path.getsize(out)//1024,'KB')
