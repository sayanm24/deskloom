import sys,numpy as np
from PIL import Image
N=int(sys.argv[1]);b=np.fromfile(sys.argv[2],'f4').reshape(N,N,6)[::-1];out=sys.argv[3];q=int(sys.argv[4])
# north-up picture; the page flips it back when loading
e=lambda a,m:np.clip(a/m,0,1)**.4
Y,H,D,Z,M=[b[...,i] for i in range(5)]
f=lambda *c:Image.fromarray((np.clip(np.dstack(c),0,1)*255+.5).astype('u1'))
im=f(e(Y,8),e(H,8),e(D,8));im.save(out+'/gx-disc.avif',quality=q,subsampling='4:4:4',speed=5)
s=f(Z*.55+.5,np.clip(M,0,1.2)/1.2,np.zeros_like(Z)).resize((2048,2048),Image.LANCZOS) if N>2048 else f(Z*.55+.5,np.clip(M,0,1.2)/1.2,0*Z)
s.save(out+'/gx-form.avif',quality=q-6,subsampling='4:4:4',speed=5)
import os
for n in('gx-disc','gx-form'):print(n,os.path.getsize(f'{out}/{n}.avif')//1024,'KB')
d=np.asarray(Image.open(out+'/gx-disc.avif')).astype(int)-np.asarray(im).astype(int);print('err',np.sqrt((d**2).mean((0,1))))
