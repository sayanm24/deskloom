import numpy as np,ctypes,time,os,cv2
from PIL import Image
H=np.load('h.npy').astype('f4').copy();s=np.array([.86,.30,.36],'f4');s/=np.linalg.norm(s);o=np.zeros((64,256,256,7),'f4');P=ctypes.POINTER(ctypes.c_float);p=lambda a:a.ctypes.data_as(P);t=time.time();ctypes.CDLL('./light.so').bake(p(H),1024,p(s),p(o));print(round(time.time()-t),'s')
ok=o[...,6:7];v=o[...,:6]*ok;w=ok.copy()
for _ in range(3): # cells inside walls take their neighbours' light
    a=np.zeros_like(v);b=np.zeros_like(w)
    for ax in(0,1,2):
        for d in(1,-1):a+=np.roll(v,d,ax);b+=np.roll(w,d,ax)
    m=(w<.5)&(b>0);v=np.where(m,a/np.maximum(b,1),v);w=np.where(m,1,w)
print('mean',v[ok[...,0]>0].mean(0),'max',v.max((0,1,2)));v=np.clip(np.sqrt(np.clip(v/1.6,0,1))*255,0,255).astype('u1')
g=lambda c:np.vstack([np.hstack([v[r*8+k][...,c] for k in range(8)]) for r in range(8)])
D='/home/claude/deskloom-repo/public/scenes/incursion/'
for n,c in(('l0',[0,1,2]),('l1',[3,4,5])):Image.fromarray(g(c)).save(D+n+'.avif',quality=78,subsampling='4:4:4',speed=5);print(n,os.path.getsize(D+n+'.avif')//1024)
Image.fromarray(cv2.cvtColor(cv2.imread('ground.png'),cv2.COLOR_BGR2RGB)).save(D+'g.avif',quality=60,speed=6);print('g',os.path.getsize(D+'g.avif')//1024)
Image.fromarray(np.clip(H/2,0,255).astype('u1')).convert('RGB').save(D+'h.avif',quality=95,subsampling='4:4:4');print('h',os.path.getsize(D+'h.avif')//1024)
cv2.imwrite('/tmp/k.jpg',np.hstack([cv2.resize(cv2.imread('ground.png')[1200:2400,1500:2700],(700,700)),cv2.resize(v[2][...,[4,3,5]],(700,700)),cv2.resize(np.clip(H,0,255).astype('u1')[256:768,256:768],(700,700))[...,None].repeat(3,2)]))
