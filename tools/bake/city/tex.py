"""Facade and wall materials (ambientCG, CC0) into three tall strips: colour, relief+roughness, lit rooms."""
import cv2,numpy as np,glob,os,json
from PIL import Image
L=[('Facade021C',0),('Facade022C',0),('Facade023C',0),('Facade024C',0),('Facade025C',0),('Facade017',0),('Facade012',0),('Facade014',0),('Facade018A','Facade018C'),('Facade019A','Facade019C'),('Facade020A','Facade020C'),('Facade006','Facade023C'),('Facade001','Facade023C'),('Bricks097',0),('Concrete034',0),('Gravel023',0)]
S=1024;g=lambda n,k:next(iter(glob.glob(f'tex/{n}/*_{k}.jpg')),None);C=[];N=[];M=[];info=[]
def rd(n,k,d):
    f=g(n,k);m=cv2.imread(f) if f else np.full((S,S,3),d,'u1')
    if m.shape[0]*2==m.shape[1]:m=np.vstack([m,m])
    return cv2.resize(m,(S,S),interpolation=cv2.INTER_AREA)
def count(m,ax):
    p=m.astype('f4').mean(ax);p-=p.mean();F=np.abs(np.fft.rfft(p));F[:3]=0;return int(F[:90].argmax())
for n,e in L:
    c=rd(n,'Color',128);r=rd(n,'Roughness',200)[...,0];nr=rd(n,'NormalGL',128);ao=rd(n,'AmbientOcclusion',255)[...,0];em=rd(e or n,'Emission',0)
    if n[0]!='F':em[:]=0
    lum=em.max(2).astype('f4')/255;c=c.astype('f4')*(1-np.clip(lum*1.6,0,.9)[...,None])*(.35+.65*ao.astype('f4')/255)[...,None];C.append(np.clip(c,0,255).astype('u1'));nr=nr.copy();nr[...,0]=r;N.append(nr);M.append(em) # normal b,g,r -> rough,ny,nx
    q=g(n,'Metalness');src=rd(n,'Roughness',200)[...,0];info.append((n,count(src,0),count(src,1),[round(float(x)) for x in C[-1].reshape(-1,3).mean(0)[::-1]],round(float(em.mean()),1)))
print(*info,sep='\n');o='/home/claude/deskloom-repo/public/scenes/incursion';os.makedirs(o,exist_ok=True)
for n,x,q in (('c',C,62),('n',N,60),('e',M,58)): Image.fromarray(np.vstack(x)[...,::-1].copy()).save(f'{o}/{n}.avif',quality=q,speed=6);print(n,os.path.getsize(f'{o}/{n}.avif')//1024,'KB')
