import re,struct,zlib,sys,numpy as np
b=open(sys.argv[1],'rb').read()
def arr(tag):
    o=[]
    for m in re.finditer(re.escape(tag)+rb'([dfil])',b):
        t=m.group(1).decode(); n,e,c=struct.unpack('<III',b[m.end():m.end()+12])
        if e>1 or n>5e7: continue
        s={'d':8,'f':4,'i':4,'l':8}[t]; r=b[m.end()+12:m.end()+12+(c if e else n*s)]
        if e: r=zlib.decompress(r)
        o.append(np.frombuffer(r,{'d':'<f8','f':'<f4','i':'<i4','l':'<i8'}[t]))
    return o
V=arr(b'\x08Vertices')[0].reshape(-1,3).astype('f4'); I=arr(b'PolygonVertexIndex')[0]; U=arr(b'\x02UV'); X=arr(b'UVIndex')
print([u.shape for u in U],[x.shape for x in X],I.shape)
I=I.reshape(-1,3).copy(); assert (I[:,2]<0).all() and (I[:,:2]>=0).all(); I[:,2]=~I[:,2]
uv=U[0].reshape(-1,2).astype('f4'); x=X[0] if len(X) else np.arange(I.size); C=uv[x].reshape(-1,6)
print('min',V.min(0),'max',V.max(0),'uv',uv.min(0),uv.max(0))
for k in (b'Lcl Rotation',b'Lcl Scaling',b'UpAxis\x53',b'FrontAxis\x53',b'UpAxisSign'):
    for m in list(re.finditer(re.escape(k),b))[:2]: print(k,b[m.start():m.start()+90])
# API로 받은 FBX는 y가 위다. 'yup'을 붙이면 웹에서 받은 것과 같은 축(z가 위)으로 돌린다
if 'yup' in sys.argv[3:]: V=np.stack([V[:,0],-V[:,2],V[:,1]],1).astype('f4')
with open(sys.argv[2],'wb') as f: f.write(struct.pack('<II',len(V),len(I)));f.write(V.tobytes());f.write(I.astype('<i4').tobytes());f.write(C.astype('<f4').tobytes())
