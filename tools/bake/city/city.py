"""Real Midtown (NYC Open Data footprints, OpenStreetMap building parts and streets) -> city.bin, ground, heights."""
import json,numpy as np,math,re,random,struct,collections,cv2
from shapely.geometry import Polygon,LineString,Point,MultiPolygon,box as sbox
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely import affinity
import mapbox_earcut as ec
random.seed(5);LAT,LON=40.75642,-73.98657;kx=111320*math.cos(math.radians(LAT));ky=111132;c,s=math.cos(math.radians(29)),math.sin(math.radians(29))
def P(lon,lat): e,n=(lon-LON)*kx,(lat-LAT)*ky;return (-c*e+s*n, s*e+c*n)
RMAX=1750
def num(v,d=None):
    m=re.search(r'[\d.]+',str(v or ''));return float(m[0])*(0.3048 if "'" in str(v) or 'ft' in str(v) else 1) if m else d
# streets
el=json.load(open('roads.json'))['elements'];W={'primary':19,'trunk':19,'secondary':17,'tertiary':11,'residential':9.5,'unclassified':8,'pedestrian':0};roads=[];parks=[]
for x in el:
    g=[P(p['lon'],p['lat']) for p in x.get('geometry',[])];t=x['tags']
    if len(g)<2:continue
    if t.get('leisure')=='park': 
        if len(g)>3:parks.append(Polygon(g).buffer(0))
    elif t['highway'] in W: roads.append((LineString(g),W[t['highway']],t.get('name','')))
RT=STRtree([r[0] for r in roads]);sq=unary_union([r[0] for r in roads if r[2] in('Broadway','7th Avenue')]).intersection(sbox(-140,-70,140,560))
def rd(p): q=Point(p);i=RT.nearest(q);return q.distance(roads[i][0])
# buildings
fo=[]
for f in json.load(open('foot.json'))['features']:
    p=f['properties'];h=num(p.get('height_roof'),0)*.3048
    if h<3 or not f['geometry']:continue
    for poly in f['geometry']['coordinates']:
        g=Polygon([P(*q[:2]) for q in poly[0]]).buffer(0)
        if g.is_empty or g.geom_type!='Polygon' or g.area<12 or math.hypot(*g.centroid.coords[0])>RMAX:continue
        fo.append(dict(g=g,b=0,t=h,y=int(num(p.get('construction_year'),1925)),tag={},r=None))
pa=[];el=json.load(open('parts.json'))['elements']
def ring(x):
    if x['type']=='way':return [[(q['lon'],q['lat']) for q in x['geometry']]]
    segs=[[(q['lon'],q['lat']) for q in m['geometry']] for m in x.get('members',[]) if m.get('role')=='outer' and m.get('geometry')];o=[]
    while segs:
        r=segs.pop()
        while r[0]!=r[-1]:
            for i,z in enumerate(segs):
                if z[0]==r[-1]:r+=z[1:];segs.pop(i);break
                if z[-1]==r[-1]:r+=z[::-1][1:];segs.pop(i);break
            else:break
        o.append(r)
    return o
for x in el:
    t=x['tags'];h=num(t.get('height')) or (num(t.get('building:levels'),0)*3.6)
    if 'building:part' not in t or t['building:part']=='no' or not h:continue
    for r in ring(x):
        if len(r)<4:continue
        g=Polygon([P(*q) for q in r]).buffer(0)
        if g.geom_type!='Polygon' or g.area<.6 or math.hypot(*g.centroid.coords[0])>RMAX:continue
        b=num(t.get('min_height')) or num(t.get('building:min_level'),0)*3.6
        if b<h:pa.append(dict(g=g,b=b,t=h,y=int(num(t.get('start_date'),0) or 0),tag=t,r=t.get('roof:shape'),rh=num(t.get('roof:height'),0) or 0))
T=STRtree([p['g'] for p in pa]);keep=[]
for f in fo:
    ix=[i for i in T.query(f['g']) if pa[i]['g'].intersects(f['g'])];cov=unary_union([pa[i]['g'].buffer(.05) for i in ix]).intersection(f['g']).area/f['g'].area if ix else 0
    if cov<.55:keep.append(f)
    else:
        for i in ix:
            if not pa[i]['y']:pa[i]['y']=f['y']
B=keep+pa;print('buildings',len(keep),'parts',len(pa),'highest',sorted(round(b['t']) for b in B)[-6:])
rec=[];boxes=0
STONE=[(236,220,196),(224,214,200),(214,196,170),(200,192,182),(238,232,220)];BRICK=[(208,150,124),(190,132,108),(214,176,146),(170,120,102),(226,200,170),(196,160,138)];GREY=[(210,212,215),(190,194,200),(228,226,222),(172,178,186)];GLASS=[(196,214,226),(176,204,208),(206,206,200),(160,184,204),(188,190,196)]
j=lambda t,a=10:tuple(int(min(255,max(0,x+random.uniform(-a,a)))) for x in t)
def hexc(v):
    m=re.match(r'#([0-9a-fA-F]{6})$',str(v or ''));return tuple(int(m[1][i:i+2],16) for i in(0,2,4)) if m else None
def prism(g,b,t,mat,tint,flag=0,seed=None,wall=None):
    """flag 1 parapet, 2 to a point, 4 no top"""
    p=list(g.simplify(.12).exterior.coords)[:-1]
    if len(p)<3:return
    if Polygon(p).exterior.is_ccw is False:p=p[::-1]
    if len(p)>250:p=list(g.simplify(1).exterior.coords)[:-1][:250]
    rec.append((p,b,t,mat,tint,flag,random.randrange(256) if seed is None else seed,wall or [0]*len(p)))
screens=[]
def screen(a,b_,y0,y1,k=None): screens.append((*a,*b_,y0,y1,random.random() if k is None else k))
def roof(g,t,old,tint,big):
    """things on the roof, kept off the edges"""
    global boxes
    A=g.area;r=math.hypot(*g.centroid.coords[0])
    if A<70 or r>1300:return
    q=g.buffer(-2.2)
    if q.is_empty:return
    if q.geom_type!='Polygon':q=max(q.geoms,key=lambda z:z.area)
    x0,y0,x1,y1=q.bounds;mr=g.minimum_rotated_rectangle.exterior.coords;an=math.degrees(math.atan2(mr[1][1]-mr[0][1],mr[1][0]-mr[0][0]));n=min(16,2+int(A/110)) if r<900 else min(5,1+int(A/300));used=[]
    def place(w,d,tries=9):
        for _ in range(tries):
            x,y=random.uniform(x0,x1),random.uniform(y0,y1);b=affinity.rotate(sbox(x-w/2,y-d/2,x+w/2,y+d/2),an,origin=(x,y))
            if q.contains(b) and not any(b.intersects(u) for u in used):used.append(b);return b
    m=max(3,min(12,math.sqrt(A)*.33));b=place(m,m*random.uniform(.5,1))
    if b:prism(b,t,t+random.uniform(3,5.5)*(1.4 if t>90 else 1),13 if old else 14,j(tint),1)
    if old and t>18 and random.random()<.62:
        for _ in range(1+(random.random()<.25)):
            b=place(4.4,4.4)
            if b:
                o=b.centroid;z=t+random.uniform(2.5,6);prism(o.buffer(1.75,quad_segs=3),z,z+3.6,14,j((92,72,56)),4);prism(o.buffer(1.95,quad_segs=3),z+3.6,z+5,14,(70,62,56),2)
                for a,e in((1,1),(1,-1),(-1,1),(-1,-1)):prism(sbox(o.x+a*1.1-.13,o.y+e*1.1-.13,o.x+a*1.1+.13,o.y+e*1.1+.13),t,z,14,(60,56,54),4)
    for _ in range(n):
        w=random.choice([1.4,2,2.6,3.6,5]);b=place(w,w*random.uniform(.5,1.6))
        if b:prism(b,t,t+random.uniform(.8,2.6),14,j(random.choice([(150,152,154),(120,122,124),(185,184,180),(96,98,102)])),0)
    if t>120 and random.random()<.4:o=q.centroid;prism(o.buffer(.35,quad_segs=1),t,t+random.uniform(12,30),14,(120,120,122),2)
for x in B:
    g=x['g'];t,b=x['t'],x['b'];tag=x['tag'];yr=x['y'] or 1930;H=t;old=yr<1955;cx,cy=g.centroid.coords[0];col=hexc(tag.get('building:colour'));mt=(tag.get('building:material') or '')+(tag.get('building:facade:material') or '');rnd=random.Random(int(cx/9)*991+int(cy/9)) # neighbouring parts share a look
    if 'glass' in mt or (not old and H>70 and rnd.random()<.55):mat=rnd.choice([2,12,12,11,5,4]);tint=j(rnd.choice(GLASS))
    elif not old and H>45:mat=rnd.choice([0,3,4,5,5,1]);tint=j(rnd.choice(GREY))
    elif old and H>55:mat=rnd.choice([10,10,8,8,6,7,1,0]);tint=j(rnd.choice(STONE+BRICK[3:]))
    else:mat=rnd.choice([8,10,9,8,10]);tint=j(rnd.choice(BRICK+STONE[:3]))
    if col:
        m=max(col);k=(m*.35+165)/max(m,1);v=[c_*k for c_ in col];a=sum(v)/3;tint=j([a+(z-a)*.55 for z in v],5)
    p=list(g.simplify(.12).exterior.coords)[:-1];wall=[]
    gg=Polygon(p)
    if not gg.exterior.is_ccw:p=p[::-1]
    for i in range(len(p)):
        a,e=p[i],p[(i+1)%len(p)];l=math.dist(a,e);blank=0
        if l>0:
            nx,ny=(e[1]-a[1])/l,-(e[0]-a[0])/l;mid=((a[0]+e[0])/2+nx*2,(a[1]+e[1])/2+ny*2);d=rd(mid)
            if l<1.6:blank=1
            elif old and H<62 and d>24 and rnd.random()<.6:blank=1
            Z=sq.distance(Point(mid)) if -90<mid[1]<560 and abs(mid[0])<190 else 99
            if Z<34 and l>7 and b<12 and H>14 and d<30:
                y=max(b,rnd.uniform(6.5,10));lim=min(H*(.94 if H<70 or math.hypot(*mid)<48 or Z<20 else .66),118)
                # walls that look at the square carry the boards
                while y<lim-6:
                    hh=min(rnd.uniform(9,32),lim-y);f=rnd.uniform(.0,.12);k=1-rnd.uniform(0,.12)
                    if rnd.random()<(.95 if Z<27 else .75):
                        o=.9;screen((a[0]+(e[0]-a[0])*f+nx*o,a[1]+(e[1]-a[1])*f+ny*o),(a[0]+(e[0]-a[0])*k+nx*o,a[1]+(e[1]-a[1])*k+ny*o),y,y+hh)
                    y+=hh+rnd.uniform(1.2,4)
        wall.append(blank)
    fl=1 if H>8 and not x['r'] in('dome','pyramidal','onion','cone','hipped','gabled') and g.area>30 else 0;rh=x.get('rh',0);sd=rnd.randrange(256)
    if x['r'] in('pyramidal','cone','dome','onion','hipped') and rh>0:prism(gg,b,t-rh,mat,tint,4,sd,wall);prism(gg,t-rh,t,14,j((104,116,108)),2,sd)
    elif not tag and old and H>62 and g.area>350 and gg.convex_hull.area<gg.area*1.35: # the stepped towers of the twenties
        z=0;q=gg;st=[.55,.75,.89,1]
        for i,k in enumerate(st):
            y=H*k;prism(q,z,y,mat,tint,1,sd,wall if i==0 else None);prism(q.buffer(.35,join_style=2),y-.9,y-.1,14,j(tint,6),0,sd);z=y;n=q.buffer(-random.uniform(2.2,4.2),join_style=2)
            if n.is_empty or n.geom_type!='Polygon' or n.area<110:H=y;break
            if i<3:q=n
        g=q
    else:
        prism(gg,b,t,mat,tint,fl,sd,wall)
        if old and fl and 14<H<62 and rnd.random()<.6 and b<2:prism(gg.buffer(.45,join_style=2),H-.2,H+.55,14,j(tint,8),0,sd)
    if t-b>4 and not(x['r'] in('dome','pyramidal','onion','cone')):roof(g,H,old,tint,0)
print('prisms',len(rec),'points',sum(len(r[0]) for r in rec),'boards',len(screens))
# cars: long straight lanes
names=collections.defaultdict(list)
for l,w,n in roads:
    if n:names[n]+=[(p,w) for p in l.coords]
lanes=[];OW={}
for n,v in names.items():
    a=np.array([p for p,_ in v]);w=max(q for _,q in v)
    if len(a)<6 or w<9:continue
    m=a.mean(0);u,sv,vt=np.linalg.svd(a-m);d=vt[0];off=np.abs((a-m)@vt[1]).max();ext=(a-m)@d
    if off>5 or ext.max()-ext.min()<400:continue
    d=d if d[abs(d).argmax()]>0 else -d;ext=(a-m)@d;lo,hi=max(ext.min(),-1100-m@d),min(ext.max(),1100-m@d)
    if hi-lo<250 or np.linalg.norm(m-d*(m@d))>950:continue
    way=1 if (hash(n)&1) else -1;num_=re.search(r'(\d+)',n);way=(1 if int(num_[1])%2 else -1) if num_ else 1
    k=max(1,int((w-3)/3.3));parked=w<14
    for i in range(k):lanes.append((*(m+d*lo),*d,hi-lo,(i-(k-1)/2)*3.2,way,0))
    for e in(-1,1):lanes.append((*(m+d*lo),*d,hi-lo,e*(w/2-1),way,1))
print('lanes',len(lanes))
# ground: r tone, g road, b paint
G=4096;SZ=2048;im=np.zeros((G,G,3),'u1');px=lambda p:np.int32([[(x+SZ/2)/SZ*G*16,(z+SZ/2)/SZ*G*16] for x,z in p]);road=np.zeros((G,G),'u1');paint=np.zeros((G,G),'u1');park=np.zeros((G,G),'u1')
for l,w,n in roads:
    if w:cv2.polylines(road,[px(l.coords)],False,255,int(w/SZ*G),cv2.LINE_AA,4)
av=[r for r in roads if r[1]>=17]
for l,w,n in av:
    for o in np.arange(-w/2+3.3,w/2-1,3.3):
        try:q=l.offset_curve(o)
        except Exception:continue
        for q in getattr(q,'geoms',[q]):
            for t in np.arange(0,q.length,9):
                a,b=q.interpolate(t),q.interpolate(min(q.length,t+3));cv2.line(paint,*[tuple(int(v) for v in z) for z in px([(a.x,a.y),(b.x,b.y)])],190,1,cv2.LINE_AA,4)
    for i in RT.query(l):
        m,w2,n2=roads[i]
        if n2==n or w2<8 or not m.intersects(l):continue
        I=m.intersection(l);I=I if I.geom_type=='Point' else I.centroid;s0=l.project(I);dd=l.interpolate(min(l.length,s0+1));aa=l.interpolate(max(0,s0-1));v=np.array([dd.x-aa.x,dd.y-aa.y]);v/=np.linalg.norm(v)+1e-9;u=np.array([-v[1],v[0]])
        for e in(-1,1):
            for t in np.arange(-w/2+.8,w/2-.4,1.3):
                a=np.array([I.x,I.y])+v*e*(w2/2+1.2)+u*t;b=a+v*e*3.2;cv2.line(paint,*[tuple(int(k) for k in z) for z in px([a,b])],210,1,cv2.LINE_AA,4)
for q in parks:cv2.fillPoly(park,[px(q.exterior.coords)] if q.geom_type=='Polygon' else [px(z.exterior.coords) for z in q.geoms],255,cv2.LINE_AA,4)
im=cv2.merge([paint,road,park]);cv2.imwrite('ground.png',im)
# heights, 2 m a cell
N=1024;hm=np.zeros((N,N),'f4')
for r in sorted(rec,key=lambda r:r[2]):
    if r[2]-r[1]<.5 or (r[5]&2):continue
    cv2.fillPoly(hm,[np.int32([[(x+1024)/2*16-8,(z+1024)/2*16-8] for x,z in r[0]])],float(r[2]),8,4)
np.save('h.npy',hm);m=hm[:,::-1];S=hm+m;k=np.unravel_index(S.argmax(),S.shape);print('tallest facing pair',S.max(),'at x',k[1]*2-1024,'z',k[0]*2-1024)
S2=S[312:812,412:612];print('near centre',S2.max())
# file
out=bytearray(struct.pack('<4sIIII',b'NYC1',len(rec),len(screens),len(lanes),0))
for p,b,t,mat,tint,fl,sd,wall in rec:
    tri=ec.triangulate_float32(np.array(p,'f4'),np.array([len(p)],'u4')) if not fl&2 else np.zeros(0,'u4')
    out+=struct.pack('<BBBBBBBBhhH',len(p),len(tri)//3,mat,fl,*tint,sd,int(round(b*10)),int(round(t*10)),0)
    out+=np.int16(np.round(np.clip(np.array(p)*10,-32000,32000))).tobytes()+np.uint8([w for w in wall[:len(p)]]+[0]*(len(p)-len(wall))).tobytes()+np.uint8(tri).tobytes()
    if len(out)&1:out+=b'\0'
while len(out)&3:out+=b'\0'
out+=np.array(screens,'f4').tobytes()+np.array(lanes,'f4').tobytes();open('/home/claude/deskloom-repo/public/scenes/incursion/city.bin','wb').write(out);print('bin',len(out)//1024,'KB')
