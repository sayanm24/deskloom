// Jupiter. Every cloud band rides its own jet stream, and the small swirls are carried by a real flow, solved once and stored.
// Lengths are in Jupiter radii and the north pole is up.
import { clamp, drop, floats, HEAD, mips, mix, noise3, pass, picture, prog, target, type Frame, type Make, type Target } from "./core";
import { basis, DEVELOP, dir, EYE, SMALL, STARS, unit, wave, type V } from "./saturn";

const FS = HEAD + EYE + STARS + `uniform sampler2D uMap,uSpot,uTurb,uFlow,uMoons,uIo;uniform sampler3D uN3;uniform vec4 uM[4],uFl[6];uniform float uSpin,uDrift[12],uNight,uClose,uRich,uSpeed,uAur;out vec4 o;
const float Q=.9351;
// Edges of the bands from north to south, in radians.
const float EDGE[11]=float[11](1.16,.925,.545,.412,.323,.126,-.126,-.345,-.57,-.785,-1.10);
const vec2 GRS=vec2(-.8448,-.3555),GA=vec2(.176,.098);
float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
vec4 tg(sampler2D s,vec2 u,vec2 k,vec2 dx,vec2 dy){return textureGrad(s,u,dx*k,dy*k);}
// Follows the stored flow back in time: where was the cloud that is here now?
vec2 back(vec2 g,float s){vec2 p=g;for(int i=0;i<3;i++){vec2 v=(textureLod(uFlow,p,0.).rg*255.-128.)/50.;p-=vec2(v.x,-v.y)*(s/3./6.2832);}return p;}
float busy(float la){float b=.24;b+=.58*smoothstep(-.37,-.33,la)*smoothstep(-.11,-.15,la);b+=.42*smoothstep(.11,.15,la)*smoothstep(.35,.31,la);b+=.42*smoothstep(.55,.85,la)+.36*smoothstep(-.48,-.75,la);b+=.12*exp(-pow((abs(la)-.126)/.03,2.));return b;}
const vec2 K1=vec2(15./6.28318,3.75),K2=vec2(49./6.28318,12.1);
// One band's clouds: colour and height. Two copies of the flow take turns, so detail is always fresh and never smears.
vec4 band(vec2 p,float drift,vec2 dx,vec2 dy,vec2 lt,float amp,float id){vec2 q=vec2(p.x-drift,p.y);const float P=27.;vec3 c=vec3(0.);float h=0.,n=0.;float cl=max(cos(p.y),.2);
 for(int i=0;i<2;i++){float f=uT*uSpeed/P+float(i)*.5,k=fract(f),m=1.-abs(2.*k-1.),r=floor(f)+float(i)*.5;if(m<.004)continue;float s=(k-.5)*.72;vec2 j=vec2(r*.377+id*.13,r*.219+id*.41);
  vec2 g=q*K1+j,b=back(g,s),d=(b-g)/K1;vec2 g2=q*K2+j.yx*1.7+d*K2*.6,b2=back(g2,s*1.25);d+=(b2-g2)/K2*.8;
  vec3 t=tg(uTurb,b,K1,dx,dy).rgb-.5,t2=tg(uTurb,b2,K2,dx,dy).rgb-.5;float pt=.08+.46*smoothstep(-.10,.26,abs(t.b)+t.g*.5-.04);float e=t.r*.66+t.g*.3+(t2.r+t2.g*.4)*pt;
  vec2 u=q+d*amp*.62;u.y=clamp(u.y+(t.r*.62+t2.r*pt*.7)*amp*.085,-1.55,1.55);vec3 a=tg(uMap,u/vec2(6.28318,3.14159)+.5,vec2(1./6.28318,1./3.14159),dx,dy).rgb;a*=vec3(1.)+(t.g*.6+t2.g*pt*.8)*amp*vec3(.10,.34,.66);vec2 l=lt*.0065;float e2=(textureLod(uTurb,b+l*K1,max(0.,log2(length(dx*K1)*1024.))).r-.5)*.66+(tg(uTurb,b2+l*.45*K2,K2,dx,dy).r-.5)*pt*.6+t2.r*pt*.4+t2.g*.4*pt+t.g*.3;
  c+=a*m;h+=e*m;n+=(e-e2)*m;}
 float w=1.;{float k=fract(uT*uSpeed/P),m=1.-abs(2.*k-1.);w=1./sqrt(m*m+(1.-m)*(1.-m));}
 h*=w*amp;n*=w*amp;return vec4(c*(1.+h*.62)*mix(vec3(1.),h>0.?vec3(1.03,1.02,1.):vec3(1.10,.98,.82),clamp(abs(h)*1.5,0.,1.)),n);}
vec4 clouds(vec2 p,vec2 dx,vec2 dy,vec2 lt){
 // The jets bend round the Great Red Spot.
 vec2 e=vec2(mod(p.x-GRS.x+3.14159,6.28318)-3.14159,p.y-GRS.y)/GA;float rr=length(e);vec2 q=p;float hug=1./max(pow(rr/1.27,2.),1.);q.y=GRS.y+(p.y-GRS.y)*(1.-hug*smoothstep(4.5,2.2,rr));
 float wob=(textureLod(uTurb,vec2(p.x*6./6.28318-uT*uSpeed*.0006,p.y*1.3),4.).g-.5)*.05,la=q.y+wob*.5;int i=0;for(int j=0;j<11;j++)if(la<EDGE[j])i=j+1;
 float amp=busy(q.y)*mix(1.,1.3,uClose);amp+=.9*exp(-pow((e.x+2.9)/1.9,2.)-pow((e.y-.75)/.75,2.));float w=.009;
 vec4 c=band(q,uDrift[i],dx,dy,lt,amp,float(i));float up=i>0?EDGE[i-1]-la:1.,dn=i<11?la-EDGE[i]:1.;
 if(up<w)c=mix(band(q,uDrift[i-1],dx,dy,lt,amp,float(i-1)),c,smoothstep(-w,w,up));else if(dn<w)c=mix(band(q,uDrift[i+1],dx,dy,lt,amp,float(i+1)),c,smoothstep(-w,w,dn));
 if(rr<1.62){// The spot turns against the clock, fastest near its rim.
  float am=smoothstep(1.55,1.12,rr+.10*(textureLod(uTurb,vec2(p.x*3.1,p.y*4.+uT*.001),3.).r-.5));vec3 a=vec3(0.);float h=0.,n=0.;const float P=44.;float om=.034*uSpeed;
  for(int i=0;i<2;i++){float f=uT*uSpeed/P+float(i)*.5,k=fract(f),m=1.-abs(2.*k-1.),sp=.115*smoothstep(0.,.75,rr)*smoothstep(1.55,1.,rr);float an=-(uT*om+(sp-.034)*(k-.5)*P);mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an));vec2 v=R*e;
   vec2 u=v*vec2(.150,.077)/GA*GA;vec2 s=vec2(u.x-.0128,u.y-.0104);a+=textureGrad(uSpot,.5+s/vec2(.5584,.3144),dx*1.55,dy*2.5).rgb*m;
   vec2 g=v*vec2(.34,.34)+float(i)*.37+floor(f)*.23,b=back(g,(k-.5)*.5);float t=textureGrad(uTurb,b,dx*1.9,dy*3.4).r-.5,t2=textureGrad(uTurb,b*2.7+.2,dx*5.2,dy*9.).g-.5;float x=t*.6+t2*.4;h+=x*m;n+=(x-(textureGrad(uTurb,b+(R*(lt/GA))*.0016,dx*1.9,dy*3.4).r-.5)*.6-t2*.4)*m;}
  // Real colour of the spot: brick red in the middle, a pale collar outside.
  float core=smoothstep(1.06,.55,rr);a=mix(a,a*vec3(.96,.66,.52),core*.55);c=mix(c,vec4(a*(1.+h*.42),n*.9),am);}
 // Near the poles the map runs out of detail: a tangle of blue-grey storms takes over, seen from above so nothing pinches.
 float pole=smoothstep(.98,1.2,abs(p.y));if(pole>0.){float s=sign(p.y),r=(1.5708-abs(p.y));vec2 g=vec2(cos(p.x),sin(p.x)*s)*r;float a=uT*uSpeed*.0012;g=mat2(cos(a),-sin(a),sin(a),cos(a))*g*1.15+(s>0.?.3:.71);float ld=log2(max(length(dy),length(dx)*cos(p.y))*1.15*1024.);float k=fract(uT*uSpeed/27.);vec3 t=vec3(0.);
  for(int i=0;i<2;i++){float f=fract(k+float(i)*.5),m=1.-abs(2.*f-1.);t+=(textureLod(uTurb,back(g+float(i)*.37,(f-.5)*.6),max(0.,ld)).rgb*.65+textureLod(uTurb,back(g*2.6+.2+float(i)*.21,(f-.5)*.6),max(0.,ld+1.4)).rgb*.35-.5)*m;}
  vec3 k1=mix(vec3(.075,.105,.135),vec3(.34,.33,.29),smoothstep(-.22,.24,t.r+t.g*.4));k1*=1.+t.b*.5;c=mix(c,vec4(k1,t.r*.12),pole*.92);}
 return c;}
float moonShade(vec3 p){float s=1.;for(int i=0;i<4;i++){vec3 v=uM[i].xyz-p;float a=dot(v,uS);if(a>0.){float m=length(v-uS*a),r=uM[i].w;s*=smoothstep(r*.62,r*1.22,m);}}return s;}
float globeShade(vec3 p){vec3 e=vec3(1.,1./Q,1.),a=p*e,b=uS*e;float t=dot(a,b)/dot(b,b);if(t>0.)return 1.;return smoothstep(.985,1.015,length(a-b*t));}
vec3 globe(vec3 p,vec3 n,vec3 d,vec2 ll,vec2 dx,vec2 dy){float m0=dot(n,uS),mu=max(dot(n,-d),.02),cl=max(cos(ll.y),.15);vec3 E=normalize(vec3(-n.z,0.,-n.x)+1e-5),N=cross(n,E);E=normalize(vec3(n.z,0.,-n.x)+1e-5)*1.;N=cross(n,E);
 vec4 k=clouds(ll,dx,dy,vec2(dot(uS,E)/cl,dot(uS,N)));vec3 c=k.rgb;float g=dot(c,vec3(.3,.55,.15));c=max(mix(vec3(g),c,mix(.55,1.25,uRich)),0.);c=pow(c,vec3(mix(1.05,1.5,uRich)))*mix(1.02,1.32,uRich)*vec3(1.06,.995,.94);
 // Clouds have height: the side that faces a low sun is lit, the far side falls into shade.
 float s0=.5*(m0+sqrt(m0*m0+.0016));s0*=smoothstep(-.05,.03,m0);float rel=clamp(1.+k.a*mix(.95,1.35,uClose)*(1.-.55*max(m0,0.)),.45,1.7);
 vec3 kk=vec3(.98,.95,.89),lam=pow(vec3(s0),kk)*pow(vec3(mu),kk-1.);lam*=mix(vec3(1.12,.93,.80),vec3(1.),smoothstep(0.,.2,m0));vec3 L=c*lam*rel*moonShade(p)*mix(1.95,1.7,uClose);
 L=mix(L,vec3(.62,.72,.86)*s0*.85,.42*pow(1.-mu,4.));
 // Night: a little light from the moons, and lightning glowing up through the clouds.
 float nt=smoothstep(.08,-.12,m0);L+=c*nt*vec3(.0042,.0052,.0075)*(.4+mu)*(1.+uNight);
 for(int i=0;i<6;i++){if(uFl[i].w<.004||dot(n,uFl[i].xyz)<.9)continue;float a=length(cross(n,uFl[i].xyz));if(a>.16)continue;float tx=.35+1.3*smoothstep(.05,.5,g)*(1.+k.a*3.);L+=vec3(.62,.76,1.)*uFl[i].w*nt*(exp(-a*a/.00010)*2.*tx+exp(-a*a/.0009)*.6*tx*tx+exp(-a/.022)*.10*tx);}
 return L;}
vec4 moonAt(int i,vec3 ro,vec3 d){vec4 m=uM[i];vec3 v=m.xyz-ro;float b=dot(v,d);if(b<0.||m.w<=0.)return vec4(0.);float dp=sqrt(max(dot(v,v)-b*b,0.)),w=uPx*b,cov=smoothstep(m.w+w*.6,m.w-w*1.5,dp);if(cov<=0.)return vec4(0.);
 vec3 h=(ro+d*b-m.xyz)/m.w;float z=sqrt(max(0.,1.-dot(h,h)));vec3 n=normalize(h-d*z);float m0=dot(n,uS);float lo=atan(-n.z,n.x)-atan(-m.z,m.x);vec2 u=vec2(lo/6.28318+.5,asin(clamp(n.y,-1.,1.))/PI+.5);float ld=max(0.,log2(w/m.w*512./PI/max(z,.3)));
 vec3 a;if(i==0){a=textureLod(uIo,u,ld).rgb;a*=a*vec3(1.35,1.3,1.);}else{vec3 g=textureLod(uMoons,u,ld).rgb;float x=i==1?g.r:i==2?g.g:g.b;x*=x;a=i==1?mix(vec3(.55,.42,.30),vec3(1.12,1.1,1.06),smoothstep(.12,.42,x)):i==2?mix(vec3(.20,.175,.15),vec3(.80,.77,.72),smoothstep(.08,.6,x)):mix(vec3(.11,.095,.08),vec3(.62,.59,.55),smoothstep(.12,.75,x));}
 float l=pow(max(m0,0.),i==1?.7:.6)*smoothstep(0.,.05,m0);vec3 pl=normalize(-m.xyz);float ps=max(dot(n,pl),0.)*max(0.,.5+.5*dot(normalize(m.xyz),uS))*.045;return vec4(a*(l*1.45*globeShade(m.xyz)+ps*vec3(1.,.86,.7)+.0015),cov);}
vec3 moons(vec3 c,vec3 ro,vec3 d,float lo,float hi){for(int i=0;i<4;i++){float b=dot(uM[i].xyz-ro,d);if(b<lo||b>=hi)continue;vec4 k=moonAt(i,ro,d);c=mix(c,k.rgb,k.a);}return c;}
vec2 sph(vec3 a,vec3 b,float r){float A=dot(b,b),B=dot(a,b)/A,q=B*B-(dot(a,a)-r*r)/A;if(q<0.)return vec2(1e9,-1e9);q=sqrt(q);return vec2(-B-q,-B+q);}
void main(){vec3 ro=uRo,d=eye(uv);vec3 c=stars(d,uPx);
 vec3 e=vec3(1.,1./Q,1.),a=ro*e,b=d*e;float A=dot(b,b),B=dot(a,b)/A,q=B*B-(dot(a,a)-1.)/A,ml=sqrt(max(dot(a,a)-B*B*A,0.)),wp=uPx*length(ro+d*max(-B,0.));float tp=q>0.?-B-sqrt(q):-B,edge=B<0.?smoothstep(1.+wp*.35,1.-wp*1.9,ml):0.;bool hit=edge>0.;vec3 p=ro+d*tp,n=normalize(p*vec3(1.,1./(Q*Q),1.));
 vec2 ll=vec2(atan(-n.z,n.x),asin(clamp(n.y,-1.,1.))),dx=dFdx(ll),dy=dFdy(ll);if(abs(dx.x)>3.)dx.x-=sign(dx.x)*6.28318;if(abs(dy.x)>3.)dy.x-=sign(dy.x)*6.28318;ll.x+=uSpin;ll.x=mod(ll.x+3.14159,6.28318)-3.14159;
 float cs=dot(d,uS),tb=hit?tp:2e9;c=moons(c,ro,d,tb,2e9);
 // The faint dust ring shows best with the sun behind it.
 vec3 rg=vec3(0.);float tr=-ro.y/d.y;if(tr>0.){vec3 r3=ro+d*tr;float r=length(r3.xz),w=length(vec2(dFdx(r),dFdy(r)))+.004;float f=smoothstep(1.725-w,1.74+w,r)*smoothstep(1.808+w,1.80-w,r)*(1.-.35*exp(-pow((r-1.79)/(.006+w),2.)))+.13*smoothstep(1.35,1.68,r)*smoothstep(1.76,1.70,r)+.035*smoothstep(1.8,1.84,r)*smoothstep(3.1,1.9,r);rg=vec3(1.,.80,.60)*f*(hg(cs,.72)*.026+.003)*globeShade(r3)/(abs(d.y)+.07)*.16;}
 if(!(hit&&tr<tp))c+=rg;
 float h=max(ml-1.,0.),sd=dot(normalize((a-b*B)*e),uS);
 if(hit)c=mix(c,globe(p,n,d,ll,dx,dy),edge);if(B<0.){c+=vec3(.55,.66,.86)*.13*smoothstep(-.06,.5,sd)*exp(-h/mix(.0022,.0035,uClose))*(1.-edge);c+=vec3(1.,.80,.55)*exp(-abs(ml-1.)/max(.0014,wp*.8))*hg(cs,.9)*.010*smoothstep(-.5,.1,sd);
  // A dim layer of airglow marks the edge of the night side.
  c+=vec3(.20,.30,.42)*.030*exp(-abs(ml-1.0015)/max(.0016,wp*.8))*smoothstep(.1,-.2,sd);}
 // Northern and southern lights: curtains standing on an oval that is off-centre, like the magnetic pole.
 if(uAur>0.&&B<0.&&ml<1.03){for(int i=0;i<9;i++){float hh=float(i)/8.,rr=1.002+.0185*hh;vec2 s=sph(a,b,rr);for(int z=0;z<2;z++){float t=z==0?s.x:s.y;if(t<0.||t>1e8||(z==1&&hit))continue;vec3 x=normalize((ro+d*t)*e);float ca=cos(uSpin),sa=sin(uSpin);vec3 xm=vec3(ca*x.x+sa*x.z,x.y,-sa*x.x+ca*x.z);vec3 mp=normalize(x.y>0.?vec3(.13,.98,.12):vec3(-.08,-.99,.06));float co=acos(clamp(dot(xm,mp),-1.,1.)),az=atan(xm.z,xm.x);
   float wv=(textureLod(uN3,vec3(xm.xz*1.3,uT*.006),0.).a-.5)*.045,l=exp(-pow((co-.235-wv)/.0075,2.))+.45*exp(-pow((co-.205+wv*1.4)/.012,2.))+.05*smoothstep(.23,.12,co);float ray=.3+1.1*pow(textureLod(uN3,vec3(az*2.6,co*3.,uT*.03),0.).b,2.2);
   c+=mix(vec3(.46,.56,1.),vec3(.78,.42,.86),hh)*l*ray*(1.-hh*.75)*uAur*smoothstep(.16,-.16,dot(x,uS))*.026/(.25+abs(dot(d,x)));}}}
 if(hit&&tr<tp)c+=rg;// Up close the camera flies inside every orbit, so no moon can stand before the clouds.
 if(uClose<.5||!hit)c=moons(c,ro,d,0.,tb);
 o=vec4(min(c,vec3(60.)),1.);}`;

// Io, Europa, Ganymede and Callisto: distance, size, seconds for one orbit at normal speed, start angle. Closer in than life, so they often cross the disc.
const MOONS = [[2.35, 0.031, 300, 0.7], [3.05, 0.027, 430, 0.825], [4.1, 0.045, 660, 0.6], [5.6, 0.041, 980, 0.62]];
// How fast each band slides, north to south, in radians a second.
const JETS = [0.0012, 0.0021, 0.0013, -0.0017, 0.0042, 0.0014, 0.0068, -0.0024, -0.0008, 0.0021, 0.003, 0.0014], TAU = Math.PI * 2, SPOT = -0.8448;
const deg = 180 / Math.PI, hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function scene(f: Frame) {
  const o = f.opts, v = String(o.view ?? "whole"), ar = f.w / f.h, z = Number(o.size ?? 0.5), wide = clamp(ar / 1.78, 0.45, 1.25), land = ar > 1.2, mx = f.x - 0.5, my = f.y - 0.5, sun = Number(o.light ?? 0.35), sp = Number(o.speed ?? 0.5) * 2, close = v === "close", night = v === "night";
  if (close) {
    // Juno's view: low over the south, looking up across the bands to the curved edge.
    const lon = SPOT * deg - 13 + 4 * wave(f.t * sp, 420) + mx * 5, lat = -38 + 2 * wave(f.t * sp, 350, 0.2) + my * 3, ro = dir(-lon, lat).map((q) => q * mix(1.6, 1.22, z)), aim = dir(-(lon + 2.5 - mx * 2), lat + 14.5 + my * 1.5), Z = unit(ro.map((q, i) => q - aim[i]));
    return { ro, Z, S: dir(-lon + mix(18, 88, sun), 8), tan: 0.5 / Math.min(1, wide + 0.25), cx: 0, cy: land ? -0.02 : 0, roll: 0.1 + 0.015 * wave(f.t, 210), ar, close, night, spin: 0, sp };
  }
  const lon = 8 * wave(f.t, 410) + mx * 8, lat = (night ? 17 : 3.5) + 3 * wave(f.t, 330, 0.2) + my * 6, dist = 30, rad = (night ? mix(0.3, 0.56, z) : mix(0.26, 0.52, z)) * Math.min(1, wide + 0.12), cx = land ? mix(0.2, 0.42, z) * wide : 0, Z = dir(lon + 90, lat);
  return { ro: Z.map((q) => q * dist), Z, S: night ? dir(90 - mix(142, 164, sun), 5) : dir(90 - mix(8, 118, sun), 3), tan: Math.tan(Math.asin(1 / dist)) / (2 * rad), cx: cx - mx * 0.012, cy: (night ? -0.03 : 0) - my * 0.012, roll: (night ? -0.3 : -0.11) + 0.015 * wave(f.t, 300), ar, close, night, spin: 0.35 - (f.t * sp * TAU) / 420, sp };
}
const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 64, 4), p = prog(gl, FS), dev = prog(gl, DEVELOP), small = prog(gl, SMALL);
  const jp = (n: string, srgb = false) => picture(gl, `/scenes/jupiter/${n}.avif`, { repeat: true, srgb });
  const [map, spot, turb, flow, moons, io, stars] = await Promise.all([jp("clouds", true), jp("spot", true), jp("turb"), jp("flow"), jp("moons"), jp("io"), picture(gl, "/scenes/earth/stars.avif", { repeat: true })]);
  for (const t of [turb, flow]) { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); }
  let hdr: Target | null = null, bl: Target | null = null;
  return {
    draw(f) {
      const s = scene(f), b = basis(s.Z, s.roll, s.close ? unit(s.ro) : undefined), o = f.opts, v3 = (n: string, v: V) => p.f(n, v[0], v[1], v[2]);
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); drop(gl, bl); hdr = target(gl, f.w, f.h); bl = target(gl, f.w / 4, f.h / 4, { mip: true }); }
      p.use().tex("uMap", 0, map).tex("uSpot", 1, spot).tex("uTurb", 2, turb).tex("uFlow", 3, flow).tex("uMoons", 4, moons).tex("uIo", 5, io).tex("uStars", 6, stars).tex("uN3", 7, n3);
      v3("uRo", s.ro); v3("uX", b.X); v3("uY", b.Y); v3("uZ", b.Z); v3("uS", s.S);
      p.f("uC", s.cx, s.cy).f("uAsp", s.ar).f("uTan", s.tan).f("uT", f.t).f("uPx", (2 * s.tan) / f.h).f("uSpin", s.spin % TAU).f("uSpeed", s.sp).f("uNight", s.night ? 1 : 0).f("uClose", s.close ? 1 : 0).f("uRich", Number(o.rich ?? 0.5)).f("uAur", o.storms === false ? 0 : s.night ? 1 : 0.6).f("uStar", s.close ? 0.55 : 0.9);
      JETS.forEach((u, i) => p.f(`uDrift[${i}]`, (f.t * s.sp * u) % TAU));
      MOONS.forEach(([a, r, P, k], i) => { const an = ((f.t * s.sp) / P + k) * TAU; p.f(`uM[${i}]`, Math.cos(an) * a, Math.sin(an + i * 1.9) * a * 0.012, -Math.sin(an) * a, o.moons === false ? 0 : r); });
      // Lightning: six storm sites, each flickering a few times and then moving on.
      for (let i = 0; i < 6; i++) {
        const P = 2.6 + i * 0.83, k = f.t / P + i * 0.37, n = Math.floor(k) * 13 + i * 101, u = (k % 1) * P, on = Math.exp(-u * 7) + 0.8 * Math.exp(-Math.abs(u - 0.16 - hash(n) * 0.1) * 26) + 0.5 * Math.exp(-Math.abs(u - 0.38) * 20), la = [0.88, 0.62, 0.24, -0.24, -0.6, -0.86][Math.floor(hash(n + 5) * 6)] + (hash(n + 7) - 0.5) * 0.1;
        // Near the last place, so a storm seems to linger; always on the side in view.
        const lo = 90 + (hash(Math.floor(k / 5) * 17 + i) - 0.5) * 130 + (hash(n + 3) - 0.5) * 9, q = dir(lo, la * deg); p.f(`uFl[${i}]`, q[0], q[1], q[2], o.storms === false ? 0 : on * (0.35 + 0.65 * hash(n + 9)) * (s.night ? 1.1 : 0.5));
      }
      pass(gl, hdr); small.use().tex("uI", 0, hdr.tex[0]); pass(gl, bl); mips(gl, bl!.tex[0]);
      dev.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, bl!.tex[0]).f("uGlow", s.night ? 0.14 : 0.06).f("uPunch", 1.45).f("uExp", s.night ? 1.6 : 1); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
