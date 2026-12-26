// Two New Yorks face to face: Midtown Manhattan as it really stands, and the Midtown of another Earth hanging upside down over it,
// coming closer very slowly. Real footprints and heights, photographed wall materials with their own roughness, daylight worked out
// for every canyon beforehand (tools/bake/city), one low sun with sharp shadows, and glass that mirrors the towers around it.
import { Bloom } from "./blackhole";
import { city, STRIDE } from "./city";
import { bitmap, clamp, drop, FILM, floats, HEAD, later, mips, mix, noise3, pass, prog, smooth, target, type Frame, type GL, type Make, type Prog, type Target, type Tex } from "./core";

const SUN = norm([0.86, 0.3, 0.36]), GAP = 556, WIDE = 700, SH = 920, NEAR = 4, FAR = 6000, NL = 26, SHOW = ["sea", "galaxy", "cloudsea", "orbit", "lantern", "nebula", "peaks", "saturn", "wormhole", "blackhole", "citynight", "sun", "moonhair", "pulsar", "jupiter", "rainwalk"];
const TONES: Record<string, number[]> = { fire: [1, 0.36, 0.1], crimson: [1, 0.12, 0.08], storm: [0.25, 0.5, 1], violet: [0.6, 0.25, 1] };
function norm(a: number[]) { const l = Math.hypot(a[0], a[1], a[2]); return a.map((x) => x / l); }
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (a: number[], b: number[]) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const view = (e: number[], x: number[], y: number[], z: number[]) => [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
const COMMON = HEAD.replace("in vec2 uv;", "") + `uniform vec3 uSun,uCam,uFire,uS,uC;uniform float uT,uP,uGap;uniform sampler3D uN;
float n3(vec3 p){return texture(uN,p).a;}float n3l(vec3 p,float l){return textureLod(uN,p,l).a;}
const vec3 SUNC=vec3(9.2,5.0,2.35);
// the bright air near the horizon, warmer towards the sun
vec3 haze(vec3 d){vec2 h=normalize(d.xz+1e-5),s=normalize(uSun.xz);float a=dot(h,s)*.5+.5;return mix(vec3(.17,.24,.39),vec3(.86,.47,.28),pow(a,2.4))+uFire*.05*uP;}
vec3 env(vec3 d){float e=abs(d.y);vec3 c=haze(d)*exp(-e*3.4);c+=vec3(.10,.17,.30)*exp(-e*1.4)*smoothstep(.02,.25,e);return c+vec3(.028,.030,.040)*smoothstep(.0,.5,e)+SUNC*.6*pow(max(dot(vec3(d.x,abs(d.y),d.z),vec3(uSun.x,abs(uSun.y),uSun.z)),0.),220.);}`;
const VSC = `#version 300 es
precision highp float;invariant gl_Position;layout(location=0) in vec4 aP;layout(location=1) in vec4 aN;layout(location=2) in vec4 aT;layout(location=3) in float aB;uniform mat4 uVP;uniform vec3 uS,uC;out vec3 vP,vL,vN,vT;out vec2 vU;flat out vec4 vI;
void main(){vL=aP.xyz*.1;vN=aN.xyz/127.;vP=vL*uS+uC;vU=abs(vN.y)>.9?vL.xz:vec2(aP.w*.1,vL.y);vT=aT.rgb/255.;vI=vec4(aN.w,aT.w,aB*.1,0.);gl_Position=uVP*vec4(vP,1.);}`;
const DEPTH = `#version 300 es
precision mediump float;void main(){}`;
const LIT = `uniform highp sampler2DShadow uSh;uniform mat4 uShM;uniform sampler3D uL0,uL1;uniform sampler2D uHt;uniform vec4 uLp[${NL}],uLn[${NL}],uLc[${NL}];layout(location=0) out vec4 o;layout(location=1) out vec4 oN;
float shadow(vec3 l,vec3 n){vec4 q=uShM*vec4(l+n*.55,1.);vec3 p=q.xyz*.5+.5;float e=max(abs(q.x),abs(q.y));if(e>.99)return 1.;float s=0.,k=1./float(textureSize(uSh,0).x);for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=textureLod(uSh,vec3(p.xy+(vec2(x,y)-1.5)*k*.9,p.z-.0002),0.);return mix(s/16.,1.,smoothstep(.93,.99,e));}
float hard(vec3 l){vec4 q=uShM*vec4(l,1.);vec3 p=q.xyz*.5+.5;return max(abs(q.x),abs(q.y))>.99?1.:textureLod(uSh,vec3(p.xy,p.z-.0004),0.);}
// daylight and bounced light, worked out beforehand
vec2 day(vec3 l,vec3 n){vec3 p=l+n*4.5,q=vec3(p.x/1600.+.5,p.z/1600.+.5,p.y/384.);vec3 a=textureLod(uL0,q,0.).rgb,b=textureLod(uL1,q,0.).rgb;a*=a*1.6;b*=b*1.6;vec3 w=n*n;float s=(n.x>0.?a.r:a.g)*w.x+(n.z>0.?a.b:b.r)*w.z+(n.y>0.?b.g:.08)*w.y;float f=smoothstep(.46,.5,max(abs(q.x-.5),abs(q.y-.5)))+step(1.,q.z);return mix(vec2(s,b.b),vec2(.34+.12*n.y,.07+.25*exp(-l.y*.1)),min(f,1.));}
const vec3 SKYE=vec3(.86,1.16,1.80),BNC=vec3(3.5,2.35,1.45);
// what a pane mirrors: the towers across the street if there are any, else the sky
vec3 mirror(vec3 l,vec3 r){float t=3.;for(int i=0;i<24;i++){vec3 p=l+r*t;if(p.y>470.||p.y<0.)break;float h=textureLod(uHt,p.xz/2048.+.5,0.).r*510.;if(h>p.y+1.){p-=r*t*.03;float s=mix(hard(p-r*2.),.35,smoothstep(150.,420.,t));vec2 dl=day(p-r*3.,vec3(0.,0.,1.)),a=vec2(p.x+p.z,p.y)/3.7,c=floor(a),f=fract(a);float g=step(.25,f.x)*step(.3,f.y),far=smoothstep(60.,300.,t);
  return mix(vec3(.13,.13,.135),vec3(.06),g*(1.-far*.5))*(SKYE*dl.x+BNC*dl.y+SUNC*.42*s)+vec3(1.,.66,.34)*.55*mix(g*step(.80,h12(c)),.09,far);}t*=1.16;t+=1.4;}return env(r*uS);}
vec3 light(vec3 a,vec3 n,vec3 g,vec3 P,vec3 l,float f0,float ro,float sh){vec3 V=normalize(uCam-P)*uS,L=uSun*uS;L.y=abs(L.y);float nv=max(dot(n,V),.03),nl=max(dot(n,L),0.);vec2 d=day(l,g);vec3 c=a*(SKYE*d.x+BNC*d.y);
 if(nl>0.&&sh>0.){vec3 H=normalize(V+L);float al=ro*ro,a2=al*al,nh=max(dot(n,H),0.),q=nh*nh*(a2-1.)+1.;float D=a2/max(3.14*q*q,1e-7),k=(ro+1.)*(ro+1.)/8.,G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);float F=f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.);c+=SUNC*nl*sh*(a+min(D*G*F,8.));}
 // fire between the two cities
 float up=l.y/(uGap*.5);c+=a*uFire*(.10+.9*uP)*.35*smoothstep(.1,1.,up)*(max(n.y,0.)*.8+.35);
 // the boards light the square
 if(l.z<620.&&l.z>-160.&&abs(l.x)<230.&&l.y<150.)for(int i=0;i<${NL};i++){vec3 q=uLp[i].xyz-l;float e=dot(q,q),A=uLp[i].w;q/=sqrt(e);float w=max(dot(n,q),0.)*max(dot(uLn[i].xyz,-q)+.05,0.);if(w<=0.)continue;c+=(a+f0*pow(max(dot(reflect(-V,n),q),0.),2.+20.*(1.-ro)))*uLc[i].rgb*w*A/(3.14*e+A);}
 return c;}
void put(vec3 c,vec3 n,float wet){c=clamp(c,0.,300.);if(!(c.r+c.g+c.b<1e4))c=vec3(0.);o=vec4(c/(1.+max(c.r,max(c.g,c.b))),1.);oN=vec4(n*uS*.5+.5,wet);}`;
const FSC = COMMON + LIT + `in vec3 vP,vL,vN,vT;in vec2 vU;flat in vec4 vI;uniform mediump sampler2DArray uCo,uNo,uEm;
const float TS[16]=float[16](44.,44.,30.,44.,44.,44.,118.,118.,22.,22.,22.,30.,37.,2.6,14.,5.);
void main(){vec3 g=normalize(vN),V=normalize(uCam-vP)*uS;int m=int(vI.x+.5);float id=vI.y,ts=TS[m];bool win=m<13;vec2 off=win?vec2(floor(mod(id,13.)),floor(mod(id*.37,11.)))*3.7:vec2(id*1.7,id*.9);vec2 u=(vU+off)/ts;u.y=-u.y;
 vec3 T=g.y>.9?vec3(1.,0.,0.):normalize(vec3(-g.z,0.,g.x)),B=g.y>.9?vec3(0.,0.,-1.):normalize(cross(g,T));if(B.y<0.&&g.y<.9)B=-B;
 vec3 c=texture(uCo,vec3(u,float(m))).rgb,nr=texture(uNo,vec3(u,float(m))).rgb;float ro=nr.b;vec2 nx=(nr.rg*2.-1.)*(m==13?1.4:1.7);vec3 n=normalize(g+T*nx.x+B*nx.y);
 float far=max(length(dFdx(vU)),length(dFdy(vU))),dirt=n3(vL*.011+id*.13),fine=n3(vL*.15),drip=n3(vec3(vU.x*.55+id,vL.y*.012,.3));
 vec3 em=vec3(0.);float gl=win?smoothstep(.34,.12,ro):0.;
 if(m>=14){c=mix(vec3(dot(c,vec3(.33))),c,.6);if(m==15){float k=h12(vec2(id,3.));c=(k<.45?vec3(.075,.074,.075):k<.8?vec3(.17,.165,.155):vec3(.36,.355,.345))*(.55+.75*dirt)*(.8+.4*fine);c*=1.-.45*smoothstep(.55,.72,n3(vec3(vL.xz*.03,id)));ro=.85;}else{vec3 vt=mix(vec3(dot(vT,vec3(.33))),vT,.35);c*=vt*vt*.55*(.55+.8*dirt);ro=.55+.3*fine;}}
 else if(m==13){c*=mix(vec3(1.),vT,.55)*.62*(.55+.75*dirt)*(.7+.5*drip);ro=.92;}
 else{ // walls take the building's own stone, glass stays glass
  vec3 w=c*pow(vT,vec3(1.35))*(m>1&&m<5?.85:m==11?1.05:1.5);w*=.55+.55*dirt+.35*drip;if(m>10)w=c*(m==12?.30:.55);w*=.86+.28*fine;c=mix(w,c*(m==12?.16:.40)*mix(vec3(1.),vT,.8),gl);ro=mix(clamp(ro+.12*(dirt-.5),.35,1.),.05+.05*h12(vec2(id,1.)),gl);
  vec2 ce=floor((vU+off)/3.7);float lit=mix(.10,.62,pow(h12(vec2(id,7.)),1.6)),r=h12(ce+id*3.1),fl=h12(vec2(ce.y,id*5.3)),on=step(r,lit)*step(.12,fl);on=mix(on,lit*.88,smoothstep(1.2,3.5,far));vec3 e=texture(uEm,vec3(u,float(m))).rgb;e=e*e*(m>7&&m<11?1.5:3.4)*mix(vec3(1.),vec3(1.,.74,.46),.35+.5*h12(vec2(id,9.)));em=e*on*(.35+1.3*h12(ce+id));
  // shops along the street
  if(vI.z<1.&&vL.y<6.2){float b=floor(vU.x/7.),k=h12(vec2(b,id));vec3 s=texture(uEm,vec3(vU.x/20.+k,-vL.y/15.,5.)).rgb;float sg=smoothstep(4.3,4.6,vL.y)*smoothstep(5.9,5.6,vL.y);em=(s*s*5.+vec3(1.,.72,.45)*.30*smoothstep(4.2,2.,vL.y))*(.4+k)+sg*mix(vec3(1.),.5+.5*cos(6.28*(k*3.+vec3(0.,.33,.67))),.7)*1.6*step(.35,k);c*=.4;}
  vec2 tl=(vec2(h12(ce+id),h12(ce+id+9.))-.5)*.014*(1.-smoothstep(.10,.8,far));n=normalize(n+(T*tl.x+B*tl.y)*gl);}
 float f0=mix(.04,.085,gl);if(win&&gl>.5&&(m==11||m==12||m==2))f0=.34;float nl=dot(g,vec3(uSun.x*uS.x,abs(uSun.y),uSun.z)),sh=nl>0.?shadow(vL,g):0.;vec3 co=light(c,n,g,vP,vL,f0,max(ro,.06),sh);
 float fr=f0+(1.-f0)*pow(1.-max(dot(n,V),0.),5.);if(gl>.02){vec3 r=reflect(-V,n);co+=mix(mirror(vL+g*1.5,r),env(r*uS)*.55+vec3(.035,.04,.05),smoothstep(.25,.85,far)*.75)*fr*gl*1.2;}else co+=SKYE*day(vL,g).x*.35*fr*(1.-ro);
 put(co+em,n,0.);}`;
const VSB = `#version 300 es
precision highp float;layout(location=0) in vec4 aP;layout(location=1) in vec4 aQ;uniform mat4 uVP;uniform vec3 uS,uC;out vec3 vP,vL,vN;out vec4 vQ;void main(){vL=aP.xyz;vP=vL*uS+uC;vQ=aQ;vN=vec3(cos(aP.w),0.,sin(aP.w));gl_Position=uVP*vec4(vP,1.);}`;
const FSB = COMMON + LIT + `in vec3 vP,vL,vN;in vec4 vQ;uniform mediump sampler2DArray uAd;
vec3 ad(vec2 q,float as,float k){vec2 c=q-.5;float w=16./9.;if(as<w)c.x*=as/w;else c.y*=w/as;c*=.90;return texture(uAd,vec3(c.x+.5+.03*sin(uT*.05+k*6.),.5-c.y,floor(k*15.99))).rgb;}
void main(){vec3 n=normalize(vN);vec2 q=vQ.xy;float as=vQ.z,id=vQ.w,T=16.+12.*h12(vec2(id,3.)),t=uT/T+id*7.,i=floor(t),f=smoothstep(.93,1.,fract(t));vec3 c=mix(ad(q,as,h12(vec2(i,id*91.))),ad(q,as,h12(vec2(i+1.,id*91.))),f);c*=c;
 vec2 e=min(q,1.-q)*vec2(as,1.);float fr=step(.018,min(e.x,e.y)),far=length(fwidth(vL));vec2 px=fract(q*vec2(as,1.)*90.)-.5;c*=mix(1.,1.5*smoothstep(.55,.15,length(px)),smoothstep(.12,.03,far));vec3 s=light(vec3(.02),n,n,vP,vL,.05,.35,shadow(vL,n));put(s+c*fr*(7.+3.*h12(vec2(id,4.))),n,0.);}`;
const VSK = `#version 300 es
precision highp float;layout(location=0) in vec4 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;layout(location=4) in vec2 i2;uniform mat4 uVP;uniform vec3 uS,uC;uniform float uT;out vec3 vP,vL,vN;flat out vec3 vI;
void main(){vec2 d=i0.zw*i1.z,s=vec2(-i0.w,i0.z);float v=i1.w>.5?0.:4.+6.*fract(i2.y*7.3),q=mod(i2.x*i1.x+uT*v,i1.x);if(i1.z<0.)q=i1.x-q;vec2 b=i0.xy+i0.zw*q+s*i1.y,l=s*i1.z*aP.x+d*aP.z,m=s*i1.z*aN.x+d*aN.z;vL=vec3(b.x+l.x,aP.y+.05,b.y+l.y);vN=vec3(m.x,aN.y,m.y);vP=vL*uS+uC;vI=vec3(aP.w,i2.y,i1.w);gl_Position=uVP*vec4(vP,1.);}`;
const FSK = COMMON + LIT + `in vec3 vP,vL,vN;flat in vec3 vI;void main(){vec3 n=normalize(vN);float p=vI.x,k=fract(vI.y*13.7);vec3 a=k<.30?vec3(.72,.40,.03):k<.5?vec3(.015):k<.68?vec3(.55):k<.84?vec3(.20,.21,.22):k<.92?vec3(.10,.13,.22):vec3(.26,.03,.03),e=vec3(0.);float ro=.28,f0=.05,on=1.-vI.z;if(p==1.){a=vec3(.012);ro=.08;f0=.08;}if(p==2.)e=vec3(7.,6.2,5.)*on;if(p==3.)e=vec3(4.,.12,.06)*on;if(p==4.)e=vec3(3.,2.4,1.4)*step(k,.30);vec3 V=normalize(uCam-vP)*uS;vec3 c=light(a,n,n,vP,vL,f0,ro,shadow(vL,n));c+=mirror(vL+vec3(0.,1.5,0.),reflect(-V,n))*(f0+(1.-f0)*pow(1.-max(dot(n,V),0.),5.));put(c+e,n,0.);}`;
const VSG = `#version 300 es
precision highp float;layout(location=0) in vec4 aP;uniform mat4 uVP;uniform vec3 uS,uC;out vec3 vP,vL;void main(){vL=aP.xyz;vP=vL*uS+uC;gl_Position=uVP*vec4(vP,1.);}`;
const FSG = COMMON + LIT + `in vec3 vP,vL;uniform sampler2D uGr;uniform mediump sampler2DArray uCo;
void main(){vec3 n=vec3(0.,1.,0.);vec2 p=vL.xz;vec3 m=texture(uGr,p/2048.+.5).rgb;float f=length(fwidth(p)),g1=n3(vec3(p*.017,.1)),g2=n3(vec3(p*.11,.4)),g3=n3(vec3(p*.8,.7)),road=m.g;vec3 st=texture(uCo,vec3(p/5.,15.)).rgb,cc=texture(uCo,vec3(p/9.,14.)).rgb;
 vec3 as=vec3(.040,.041,.044)*(.55+.9*g1)*(.75+.5*g3)*(.7+.6*st.r),pv=cc*vec3(.36,.35,.335)*(.5+.7*g2)*(1.-.4*smoothstep(.35,.05,f)*step(.965,max(fract(p.x/1.8),fract(p.y/1.8)))),a=mix(pv,as,road);a=mix(a,vec3(.42,.41,.38)*(.45+.8*g2),m.r*road*.85);a=mix(a,vec3(.035,.055,.02)*(.4+1.4*g2),m.b);
 float pud=smoothstep(.50,.62,g1*.65+g2*.35),wet=mix(.16,.85,pud)*(1.-m.b)*mix(.6,1.,road);a*=mix(1.,.5,wet);vec3 rp=(vec3(n3(vec3(p*.5,uT*.03)),0.,n3(vec3(p*.5+.5,uT*.03)))-vec3(.5,0.,.5))*mix(.10,.012,pud)*smoothstep(2.,.2,f),nn=normalize(n+rp);
 put(light(a,nn,n,vP,vL+vec3(0.,.3,0.),.03,mix(.75,.22,wet),shadow(vL,n)),nn,wet);}`;
const VSR = `#version 300 es
precision highp float;precision highp sampler3D;layout(location=0) in vec4 aP;layout(location=1) in vec3 aN;uniform mat4 uVP;uniform vec3 uS,uC;uniform float uT,uP,uGap,uDeb;uniform sampler3D uN;out vec3 vP,vL,vQ;flat out float vI;
float h(float n){return fract(sin(n*91.345)*47453.5453);}void main(){float i=float(gl_InstanceID)+(uS.y<0.?500.:0.),a=h(i)*6.283,r=60.+640.*sqrt(h(i+.3)),l=fract(h(i+.6)+uT*(.0006+.0010*h(i+.7))),H=uGap*.52,s=(.5+4.6*pow(h(i+.9),5.))*smoothstep(0.,.08,l)*smoothstep(1.,.86,l)*step(h(i+.55),uDeb)*(.35+.65*uP);
vec3 q=normalize(aP.xyz-vec3(0.,.5,0.));float d=textureLod(uN,q*.21+h(i+.11),0.).a*1.6+textureLod(uN,q*.6+h(i+.12),0.).a*.6;q*=vec3(1.,.5+.4*h(i+.4),.65+.4*h(i+.41))*(.15+d*.75);vQ=q;float t=uT*(h(i+.8)-.5)*.12+i,c=cos(t),z=sin(t),b=t*.7+i;q.xz=mat2(c,z,-z,c)*q.xz;q.xy=mat2(cos(b),sin(b),-sin(b),cos(b))*q.xy;
vL=vec3(cos(a)*r,30.+l*H,sin(a)*r-60.)+q*s;vP=vL*uS+uC;vI=h(i+.77);gl_Position=s<.01?vec4(2.,2.,2.,1.):uVP*vec4(vP,1.);}`;
const FSR = COMMON + LIT + `in vec3 vP,vL,vQ;flat in float vI;void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));n*=sign(dot(n,uCam-vP));vec3 b=vec3(n3(vQ*.9),n3(vQ*.9+.3),n3(vQ*.9+.6))-.5;n=normalize(n+b*1.3)*uS;vec3 a=mix(vec3(.07,.065,.06),vec3(.22,.20,.18),n3(vQ*.7+vI))*(.5+.9*n3(vQ*2.3));put(light(a,n,n,vP,vL,.04,.85,hard(vL)),n,0.);}`;
const VSS = `#version 300 es
precision highp float;uniform mat4 uVP;uniform float uT,uP,uGap,uPs;out float vA;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_VertexID),s=mod(i,2.)*2.-1.,a=h(i)*6.283,r=560.*sqrt(h(i+.3)),l=fract(h(i+.6)+uT*(.002+.005*h(i+.7)));vec3 p=vec3(cos(a)*r+sin(uT*.2+i)*4.,s*(uGap*.5-l*(uGap*.4)),sin(a)*r+cos(uT*.17+i)*4.);gl_Position=uVP*vec4(p,1.);gl_PointSize=clamp(uPs*(.3+.6*h(i+.8))/gl_Position.w,1.,3.5);vA=smoothstep(0.,.1,l)*smoothstep(1.,.7,l)*step(h(i+.2),uP*.8)*(.5+.5*sin(uT*(1.+3.*h(i+.5))+i))*min(1.,uPs/gl_Position.w);}`;
const FSS = `#version 300 es
precision highp float;uniform vec3 uFire;in float vA;layout(location=0) out vec4 o;layout(location=1) out vec4 oN;void main(){vec2 d=gl_PointCoord-.5;float a=vA*smoothstep(.25,.02,dot(d,d));vec3 c=(uFire+.1)*2.2*a;o=vec4(c/(1.+max(c.r,max(c.g,c.b))),0.);oN=vec4(0.);}`;
const RAY = `in vec2 uv;uniform vec3 uX,uY,uZ;uniform vec2 uTan;uniform sampler2D uD;float lin(float d){return 2.*${NEAR}.*${FAR}./(${FAR + NEAR}.-(d*2.-1.)*${FAR - NEAR}.);}vec3 rayAt(vec2 u){vec2 q=(u*2.-1.)*uTan;return uZ+uX*q.x+uY*q.y;}`;
const SKY = COMMON + RAY + `layout(location=0) out vec4 o;layout(location=1) out vec4 oN;void main(){vec3 d=normalize(rayAt(uv));vec3 c=haze(d)*mix(1.,.55,smoothstep(0.,.35,abs(d.y)));o=vec4(c/(1.+max(c.r,max(c.g,c.b))),1.);oN=vec4(0.);}`;
const AO = COMMON + RAY + `uniform sampler2D uNr;uniform vec2 uPx;out vec4 o;void main(){float d=textureLod(uD,uv,0.).r;vec4 nr=textureLod(uNr,uv,0.);if(d>.99999||dot(nr.xyz,nr.xyz)<.1){o=vec4(1.,FAR_,0.,0.);return;}float z=lin(d);vec3 P=uCam+rayAt(uv)*z,n=normalize(nr.xyz*2.-1.);float a=0.,R=16.,j=h12(gl_FragCoord.xy)*6.283;vec2 k=R/(z*uTan)*.5;
 for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,t=float(i)*2.39996+j;vec2 u=uv+vec2(cos(t),sin(t))*k*f*f;vec3 q=uCam+rayAt(u)*lin(textureLod(uD,u,0.).r)-P;float l=dot(q,q);a+=max(dot(q,n)-.02*z*.05,0.)/sqrt(l+.5)*smoothstep(R*R*1.6,R*R*.2,l);}o=vec4(pow(clamp(1.-a/14.*2.9,0.,1.),1.5),z,0.,1.);}`.replace("FAR_", FAR + ".");
const BLUR = HEAD + `uniform sampler2D uI;uniform vec2 uPx;uniform float uV;out vec4 o;void main(){vec4 c=textureLod(uI,uv,0.);vec4 s=vec4(0.);float w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec4 q=textureLod(uI,uv+(vec2(x,y)+.5)*uPx,0.);float z=uV>.5?q.a:q.g,z0=uV>.5?c.a:c.g,k=exp(-abs(z-z0)/(z0*.02+1.));s+=q*k;w+=k;}s/=max(w,1e-4);o=uV>.5?vec4(s.rgb,c.a):vec4(s.r,c.gba);}`;
// The air: haze with real shafts of sunlight between the towers, torn cloud where the two skies touch, and veins of fire in it
const VOL = COMMON + RAY + `uniform highp sampler2DShadow uSa,uSb;uniform mat4 uMa,uMb;uniform float uFx;layout(location=0) out vec4 o;layout(location=1) out vec4 oT;
float by(ivec2 p){int x=p.x&3,y=p.y&3,q=x^y;return (float(((q&1)<<3)|((y&1)<<2)|((q&2))|((y&2)>>1))+.5)/16.;}
void main(){vec3 rd=rayAt(uv);float z=lin(textureLod(uD,uv,0.).r),zl=min(z,3600.),len=length(rd);rd/=len;float ts=zl*len,t1=z>800.?3600.*len:ts,Ts=1.;vec3 Ls=vec3(0.);bool cut=false;const int N=52;float j=by(ivec2(gl_FragCoord.xy));vec3 L=vec3(0.),hz=haze(rd);float T=1.;vec3 S=vec3(uSun.x,abs(uSun.y),uSun.z);float mu=dot(rd,uSun),ph=.55+1.5*pow(max(mu,0.),6.)+.25*mu;
 float pt=0.;for(int i=0;i<N;i++){float fe=(float(i)+1.)/float(N),te=t1*fe*mix(fe,1.,.25),t=mix(pt,te,j),dt=te-pt;pt=te;vec3 p=uCam+rd*t;bool lo=p.y<0.;vec3 l=lo?vec3(p.x,p.y+uGap*.5,p.z):vec3(-p.x,uGap*.5-p.y,p.z);
  vec4 q=lo?uMa*vec4(l,1.):uMb*vec4(l,1.);float s=1.;if(max(abs(q.x),abs(q.y))<.99){vec3 k=q.xyz*.5+.5;s=lo?textureLod(uSa,k,0.):textureLod(uSb,k,0.);}
  float hh=max(l.y,0.),de=.00020+.00050*exp(-hh/45.)+.00050*smoothstep(600.,1700.,t);vec3 e=(hz*.62*mix(.45,1.,smoothstep(0.,160.,hh))+SUNC*.125*ph*s+vec3(1.,.62,.34)*.16*exp(-hh/18.))*de;float ex=de;
  // torn cloud between the worlds
  float yc=p.y/(uGap*.17);if(abs(yc)<1.6&&t>120.){vec3 w=vec3(p.x*.0016+uT*.0011,p.y*.0042,p.z*.0016+uT*.0006);float ld=clamp(log2(t/500.),0.,3.);w+=(vec3(n3l(w*.6,1.),n3l(w*.6+.4,1.),n3l(w*.6+.7,1.))-.5)*.35;float n=n3l(w,ld)*.55+n3l(w*2.7+.2,ld)*.27+n3l(w*6.3+.5,ld)*.13+n3l(w*15.,ld+.5)*.05,cd=smoothstep(.575,.73,n)*exp(-yc*yc*2.2)*smoothstep(330.,900.,t);if(cd>.002){float o1=n3l(w+S*vec3(.06,.05,.06),ld+.5)*.55+n3l(w*2.7+.2+S*.16,ld+.5)*.27+.09,li=exp(-max(o1-.36,0.)*13.),k=cd*.0085*uFx;e+=k*(SUNC*(.012+.105*li)*ph+vec3(.10,.135,.21)+uFire*(.03+.20*uP)*exp(-abs(yc)*2.6)*(.25+li));ex+=k;}
   // veins of fire, like the face of the sun
   float r1=n3l(vec3(p.x*.0011+uT*.0009,p.y*.0035,p.z*.0011),0.),v=1.-abs(r1*2.-1.),v2=1.-abs(n3l(vec3(p.x*.0043-uT*.0011,p.y*.011,p.z*.0043)+r1*.5,0.)*2.-1.),fi=pow(smoothstep(.86,1.,v),2.)*pow(max(v2,0.),7.)*exp(-yc*yc*5.);e+=(uFire+vec3(.6,.4,.22)*fi)*fi*uFx*uP*.024*smoothstep(150.,420.,t);}
  float tr=exp(-ex*dt);if(!cut&&pt>=ts-.01){float w=clamp((ts-(pt-dt))/dt,0.,1.),k=exp(-ex*dt*w);Ls=L+T*e*(1.-k)/ex;Ts=T*k;cut=true;}L+=T*e*(1.-tr)/ex;T*=tr;}
 // far towers melt into the whole depth of air and cloud behind them
 vec3 all=L+T*hz*1.05;if(z>3600.){L=all;T=0.;}else if(z>800.){float f=smoothstep(850.,1650.,ts);L=mix(Ls,all,f);T=Ts*(1.-f);}
 o=vec4(L,zl);oT=vec4(T);}`;
const MIXS = COMMON + RAY + `uniform sampler2D uI,uNr,uA,uV,uW;uniform mat4 uVP;uniform vec2 uPx;uniform float uAs;out vec4 o;
vec3 un(vec4 c){return c.rgb/max(1.-max(c.r,max(c.g,c.b)),.004);}
float arc(vec2 p,vec2 a,vec2 b,float s,float w){vec2 d=b-a;float l=length(d);d/=l;vec2 q=p-a;float t=dot(q,d)/l;if(t<0.||t>1.)return 0.;float e=t*(1.-t)*4.,k=dot(q,vec2(-d.y,d.x)),o1=((n3l(vec3(t*.7*l*2.,s,.1),0.)-.5)*.34+(n3l(vec3(t*3.1*l*2.,s*1.7,.4),0.)-.5)*.11+(n3l(vec3(t*11.*l*2.,s*2.3,.7),0.)-.5)*.03)*l*e;float x=abs(k-o1);return w*(.0021/(x+.0007)*exp(-x*22.)+.010/(x*8.+.09)*exp(-x*17.)*smoothstep(0.,.3,t)*smoothstep(1.,.7,t))*smoothstep(0.,.03,t)*smoothstep(1.,.97,t);}
void main(){vec3 c=un(textureLod(uI,uv,0.));float dz=textureLod(uD,uv,0.).r,z=lin(dz);vec4 nr=textureLod(uNr,uv,0.);
 vec4 A=vec4(0.);vec3 V=vec3(0.);float T=0.,w=0.,wa=0.,ao=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 u=uv+(vec2(x,y)-.5)*uPx*2.;vec4 v=textureLod(uV,u,0.);float k=exp(-abs(v.a-min(z,3600.))/(z*.02+1.))+1e-4;V+=v.rgb*k;T+=textureLod(uW,u,0.).r*k;w+=k;vec2 a=textureLod(uA,u,0.).rg;float k2=exp(-abs(a.g-z)/(z*.01+.5))+1e-4;ao+=a.r*k2;wa+=k2;}V/=w;T/=w;ao/=wa;
 float lum=max(c.r,max(c.g,c.b));if(dz<.99999)c*=mix(ao,1.,smoothstep(.5,1.6,lum));
 if(nr.a>.02&&dz<.99999){vec3 P=uCam+rayAt(uv)*z,n=normalize(nr.xyz*2.-1.),v=normalize(P-uCam),r=reflect(v,n);float F=.04+.96*pow(1.-max(dot(-v,n),0.),4.);vec3 hit=env(r);float t=1.2,j=h12(gl_FragCoord.xy);t+=j*1.2;for(int i=0;i<34;i++){vec3 q=P+n*.3+r*t;vec4 k=uVP*vec4(q,1.);vec2 u=k.xy/k.w*.5+.5;if(k.w<1.||u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float zz=lin(textureLod(uD,u,0.).r),dd=k.w-zz;if(dd>0.&&dd<2.5+t*.18){float l=clamp(log2(t*.10*(1.3-nr.a))+.5,0.,5.);vec2 bl=vec2(0.,uPx.y*exp2(l)*.8);hit=(un(textureLod(uI,u,l))*2.+un(textureLod(uI,u+bl,l))+un(textureLod(uI,u-bl,l)))*.25;break;}t*=1.17;}c+=min(hit,vec3(14.))*nr.a*mix(F,1.,.30)*1.25;}
 c=c*T+V;
 o=vec4(c,1.);}`;
const BOLT = COMMON + `in vec2 uv;uniform vec4 uAB[9];uniform vec3 uK[9];uniform float uAs;uniform sampler2D uI;out vec4 o;` + MIXS.slice(MIXS.indexOf("float arc("), MIXS.indexOf("void main(){vec3 c=un")) + `void main(){vec3 c=textureLod(uI,uv,0.).rgb;vec2 p=vec2(uv.x*uAs,uv.y);float s=0.,r=0.;for(int i=0;i<9;i++)if(uK[i].y>.001){float a=arc(p,uAB[i].xy,uAB[i].zw,uK[i].x,uK[i].y);if(i<5)s+=a;else r+=a;}c+=s*mix(vec3(.62,.75,1.3),uFire+.5,.35)*2.6+r*(uFire*1.3+vec3(.9,.6,.4));o=vec4(c,1.);}`;
const RAYS = HEAD + `uniform sampler2D uI;uniform vec2 uC;uniform float uJ;out vec4 o;void main(){vec2 d=(uC-uv)*.8/32.,p=uv+d*h12(gl_FragCoord.xy);vec3 s=vec3(0.);float w=1.;for(int i=0;i<32;i++){s+=min(max(textureLod(uI,p,1.).rgb-1.6,0.),vec3(4.))*w;w*=.94;p+=d;}o=vec4(s/16.,1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB,uY;uniform float uF,uA;out vec4 o;void main(){vec2 q=(uv-.5)*vec2(min(uA,1.8),1.),d=(uv-.5)*dot(q,q)*.0011;vec3 c=vec3(textureLod(uI,uv+d,0.).r,textureLod(uI,uv,0.).g,textureLod(uI,uv-d,0.).b);c=mix(c,textureLod(uB,uv,0.).rgb,.045)+textureLod(uY,uv,0.).rgb*.05;c*=1.-.38*dot(q,q);c=film(max(c-.006,0.)*1.36,.92);c=mix(c,vec3(1.,.97,.92),uF);o=vec4(grain(c,gl_FragCoord.xy),1.);}`;

interface Mesh { vao: WebGLVertexArrayObject; n: number; count: number }
type At = [number, number, number, number, number?][]; // place, size, kind, offset, divisor
function mesh(gl: GL, parts: { v: BufferSource; stride: number; at: At }[], n: number, count = 1, ix?: Uint32Array<ArrayBuffer>): Mesh {
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); for (const { v, stride, at } of parts) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); for (const [i, s, k, o, d] of at) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, k, false, stride, o); if (d) gl.vertexAttribDivisor(i, d); } }
  if (ix) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); } gl.bindVertexArray(null); return { vao, n: ix ? -ix.length : n, count };
}
/** x y z w h d part narrowing: a car out of blocks */
function boxes(list: number[][]) {
  const o: number[] = []; for (const [x, y, z, w, h, d, part, nar = 0] of list) for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { if (a === 1 && s < 0) continue; const n = [0, 0, 0]; n[a] = s; const U = [0, 0, 0], V = [0, 0, 0]; U[(a + 1) % 3] = 1; V[(a + 2) % 3] = s; for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const c = [0, 1, 2].map((m) => (n[m] + U[m] * i + V[m] * k) / 2), t = 1 - nar * (c[1] + 0.5); o.push(x + c[0] * w * (nar ? 1 - 0.18 * (c[1] + 0.5) : 1), y + (c[1] + 0.5) * h, z + c[2] * d * t, part, ...n); } } return new Float32Array(o);
}
function ball(seg: number) { const o: number[] = [], P = (a: number, v: number) => { const c = Math.cos(a), s = Math.sin(a), r = Math.sin(v * Math.PI), y = -Math.cos(v * Math.PI); return [c * r / 2, 0.5 + y / 2, s * r / 2, 0, c * r, y, s * r]; }, rows = seg >> 1; for (let i = 0; i < seg; i++) for (let j = 0; j < rows; j++) { const a = (i / seg) * 6.28318, b = ((i + 1) / seg) * 6.28318, u = j / rows, v = (j + 1) / rows; o.push(...P(a, u), ...P(b, v), ...P(b, u), ...P(a, u), ...P(a, v), ...P(b, v)); } return new Float32Array(o); }
const CAR = [[0, 0.3, 0, 1.85, 0.7, 4.6, 0, 0.02], [0, 1, -0.25, 1.65, 0.55, 2.7, 1, 0.38], [0, 1.52, -0.25, 1.2, 0.05, 1.5, 0], [0, 1.57, -0.25, 0.7, 0.2, 0.25, 4], [0.62, 0.6, 2.31, 0.36, 0.17, 0.04, 2], [-0.62, 0.6, 2.31, 0.36, 0.17, 0.04, 2], [0.66, 0.68, -2.31, 0.36, 0.15, 0.04, 3], [-0.66, 0.68, -2.31, 0.36, 0.15, 0.04, 3]];
const GONE = "A picture for this wallpaper is missing. Reinstall DeskLoom to get it back.";
function finish(gl: GL, t: WebGLTexture, k = gl.TEXTURE_2D_ARRAY as number, edge = gl.REPEAT as number): Tex { gl.generateMipmap(k); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(k, w, edge); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(k, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameterf(k, a.TEXTURE_MAX_ANISOTROPY_EXT, 8); return { t, kind: k }; }
/** A tall strip of square pictures as layers. */
async function layers(gl: GL, src: string, n: number, fmt: number, small: boolean): Promise<Tex> {
  const px = await bitmap(src, GONE, () => 1, { premultiplyAlpha: "none" }), s = px.width, S = small ? s / 2 : s, parts = await Promise.all(Array.from({ length: n }, (_, i) => createImageBitmap(px, 0, i * s, s, s, { premultiplyAlpha: "none", colorSpaceConversion: "none", resizeWidth: S, resizeHeight: S, resizeQuality: "high" }))); px.close();
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(S) + 1, fmt, S, S, n); parts.forEach((p, i) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); p.close(); }); return finish(gl, t);
}
/** Light stored as 64 floors side by side. */
async function floorsOf(gl: GL, src: string): Promise<Tex> {
  const px = await bitmap(src, GONE, () => 1, { premultiplyAlpha: "none" }), g = new OffscreenCanvas(2048, 2048).getContext("2d", { willReadFrequently: true })!; g.drawImage(px, 0, 0); px.close(); const d = new Uint32Array(g.getImageData(0, 0, 2048, 2048).data.buffer), o = new Uint32Array(256 * 256 * 64); for (let k = 0; k < 64; k++) for (let y = 0; y < 256; y++) { const s = ((k >> 3) * 256 + y) * 2048 + (k & 7) * 256; o.set(d.subarray(s, s + 256), (k * 256 + y) * 256); }
  const t = gl.createTexture()!, T = gl.TEXTURE_3D; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t); gl.texStorage3D(T, 1, gl.RGBA8, 256, 256, 64); gl.texSubImage3D(T, 0, 0, 0, 0, 256, 256, 64, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(o.buffer)); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T, w, gl.CLAMP_TO_EDGE); for (const w of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T, w, gl.LINEAR); return { t, kind: T };
}

const make: Make = async (gl) => {
  floats(gl); const D = "/scenes/incursion/", small = gl.canvas.width < 1200, none = { premultiplyAlpha: "none" as const }, n3 = noise3(gl, 64, 4), pC = prog(gl, FSC, VSC), pB = prog(gl, FSB, VSB), pK = prog(gl, FSK, VSK), pG = prog(gl, FSG, VSG), pR = prog(gl, FSR, VSR), pS = prog(gl, FSS, VSS), dC = prog(gl, DEPTH, VSC), sky = prog(gl, SKY), ao = prog(gl, AO), blur = prog(gl, BLUR), vol = prog(gl, VOL), mx = prog(gl, MIXS), bolt = prog(gl, BOLT), rays = prog(gl, RAYS), out = prog(gl, OUT), bloom = new Bloom(gl);
  const [ny, co, no, em, l0, l1, gr, ht, ads] = await Promise.all([city(), layers(gl, D + "c.avif", 16, gl.SRGB8_ALPHA8, small), layers(gl, D + "n.avif", 16, gl.RGBA8, small), layers(gl, D + "e.avif", 16, gl.SRGB8_ALPHA8, small), floorsOf(gl, D + "l0.avif"), floorsOf(gl, D + "l1.avif"), bitmap(D + "g.avif", GONE, () => 1, none), bitmap(D + "h.avif", GONE, () => 1, none), Promise.all(SHOW.map((s) => bitmap(`/scenes/thumbs/${s}.jpg`, GONE, () => 1, {})))]);
  const flat = (px: ImageBitmap, soft: boolean): Tex => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, px); px.close(); const r = finish(gl, t, gl.TEXTURE_2D, gl.CLAMP_TO_EDGE); if (!soft) for (const w of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, w, gl.NEAREST); return r; }, ground = flat(gr, true), high = flat(ht, false);
  // the boards show DeskLoom's own wallpapers; their colours also light the square
  const ad = gl.createTexture()!, tint: number[][] = [], one = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!; one.imageSmoothingQuality = "high"; gl.bindTexture(gl.TEXTURE_2D_ARRAY, ad); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, 640, 360, SHOW.length); ads.forEach((p, i) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 640, 360, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); one.drawImage(p, 0, 0, 1, 1); const c = one.getImageData(0, 0, 1, 1).data; tint.push([c[0], c[1], c[2]].map((x) => (x / 255) ** 1.8)); p.close(); }); const show: Tex = finish(gl, ad, gl.TEXTURE_2D_ARRAY, gl.CLAMP_TO_EDGE);
  const bv: number[] = [], lights: { p: number[]; n: number[]; a: number; id: number }[] = [];
  for (let i = 0; i < ny.boards.length; i += 7) { const [ax, az, bx, bz, y0, y1, id] = ny.boards.subarray(i, i + 7), l = Math.hypot(bx - ax, bz - az), n = [(bz - az) / l, 0, -(bx - ax) / l], q = [[ax, y0, az, 1, 0], [bx, y0, bz, 0, 0], [bx, y1, bz, 0, 1], [ax, y1, az, 1, 1]]; for (const k of [0, 1, 2, 0, 2, 3]) bv.push(q[k][0], q[k][1], q[k][2], Math.atan2(n[2], n[0]), q[k][3], q[k][4], l / (y1 - y0), id); lights.push({ p: [(ax + bx) / 2 + n[0], (y0 + y1) / 2, (az + bz) / 2 + n[2]], n, a: l * (y1 - y0), id }); }
  const worth = (l: { p: number[]; a: number }) => l.a / (80 + Math.abs(l.p[2] - 170)); lights.sort((a, b) => worth(b) - worth(a)); lights.length = Math.min(NL, lights.length);
  const cv: number[] = []; for (let i = 0; i < ny.lanes.length; i += 8) { const L = ny.lanes.subarray(i, i + 8), n = Math.floor(L[4] / (L[7] ? 13 : 30)); for (let k = 0; k < n; k++) { const r = frac12(i * 1.3 + k, 5), s = (k + r * 0.55) / n; if (L[7] && (r < 0.12 || Math.hypot(L[0] + L[2] * s * L[4], L[1] + L[3] * s * L[4] - 200) > 520)) continue; cv.push(...L, s, r); } }
  const f32 = gl.FLOAT, car = boxes(CAR), rock = ball(16), at7: At = [[0, 4, f32, 0], [1, 3, f32, 16]], M = {
    solid: mesh(gl, [{ v: new Uint8Array(ny.solid, 0, ny.count * STRIDE), stride: STRIDE, at: [[0, 4, gl.SHORT, 0], [1, 4, gl.BYTE, 8], [2, 4, gl.UNSIGNED_BYTE, 12], [3, 1, gl.SHORT, 16]] }], 0, 1, ny.index), board: mesh(gl, [{ v: new Float32Array(bv), stride: 32, at: [[0, 4, f32, 0], [1, 4, f32, 16]] }], bv.length / 8),
    car: mesh(gl, [{ v: car, stride: 28, at: at7 }, { v: new Float32Array(cv), stride: 40, at: [[2, 4, f32, 0, 1], [3, 4, f32, 16, 1], [4, 2, f32, 32, 1]] }], car.length / 7, cv.length / 10), rock: mesh(gl, [{ v: rock, stride: 28, at: at7 }], rock.length / 7, 150), ground: mesh(gl, [{ v: new Float32Array([-6000, 0, -6000, 0, 6000, 0, -6000, 0, 6000, 0, 6000, 0, -6000, 0, -6000, 0, 6000, 0, 6000, 0, -6000, 0, 6000, 0]), stride: 16, at: [[0, 4, f32, 0]] }], 6) }, bare = gl.createVertexArray();
  const draw = (m: Mesh) => { gl.bindVertexArray(m.vao); if (m.n < 0) gl.drawElements(gl.TRIANGLES, -m.n, gl.UNSIGNED_INT, 0); else gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, m.count); };
  // shadows: nothing that casts one moves, so each city's are drawn once, very sharp
  const SZ = Math.min(small ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), turn = [[1, 1, 1], [-1, -1, 1]], shade = turn.map((s) => {
    const L = [SUN[0] * s[0], SUN[1], SUN[2]], x = norm(cross([0, 1, 0], L)), y = cross(L, x), e = [0, 60, -120].map((v, i) => v + L[i] * 1600), m = mul([1 / SH, 0, 0, 0, 0, 1 / SH, 0, 0, 0, 0, -2 / 3200, 0, 0, 0, -1, 1], view(e, x, y, L)), t = { t: gl.createTexture()!, kind: gl.TEXTURE_2D as number };
    gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return { t, m };
  });
  later(gl, () => { gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthFunc(gl.LESS); for (const s of shade) { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.t.t, 0); gl.drawBuffers([gl.NONE]); gl.viewport(0, 0, SZ, SZ); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); dC.use().m4("uVP", s.m).f("uS", 1, 1, 1).f("uC", 0, 0, 0); draw(M.solid); gl.deleteFramebuffer(fb); } gl.bindVertexArray(bare); gl.disable(gl.DEPTH_TEST); });

  let w = 0, h = 0, ms: WebGLFramebuffer | null = null, rb: WebGLRenderbuffer[] = [], G: Target | null = null, dep: WebGLTexture | null = null, A: Target[] = [], V: Target[] = [], H: (Target | null)[] = [], Y: Target | null = null;
  const size = (W: number, Hh: number) => {
    if (w === W && h === Hh) return; w = W; h = Hh; [G, ...A, ...V, ...H, Y].forEach((x) => drop(gl, x)); rb.forEach((r) => gl.deleteRenderbuffer(r)); if (ms) gl.deleteFramebuffer(ms); if (dep) gl.deleteTexture(dep);
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); rb = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.RGBA8, gl.COLOR_ATTACHMENT1], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([f, a]) => { const r = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; });
    G = target(gl, w, h, { mip: true }); const nr = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, nr); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); dep = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, dep); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    for (const t of [nr, dep]) { gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, nr, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dep, 0); G.tex.push({ t: nr, kind: gl.TEXTURE_2D });
    const a = Math.ceil(w / 2), b = Math.ceil(h / 2); A = [target(gl, a, b, { near: true }), target(gl, a, b)]; V = [target(gl, a, b, { n: 2, near: true }), target(gl, a, b), target(gl, a, b)]; H = [target(gl, w, h, { mip: true }), target(gl, w, h, { mip: true })]; Y = target(gl, Math.ceil(w / 4), Math.ceil(h / 4));
  };
  const arr = (p: Prog, n: string, v: number[], k: 3 | 4 = 4) => { const u = gl.getUniformLocation(p.p, n); if (k === 4) gl.uniform4fv(u, v); else gl.uniform3fv(u, v); };
  const lp = lights.flatMap((l) => [...l.p, l.a]), ln = lights.flatMap((l) => [...l.n, 0]);
  return { draw(f: Frame) {
    const o = f.opts, len = clamp(Number(o.every ?? 6), 0.25, 60) * 60, u = typeof o.at === "number" ? o.at : f.still ? 0.8 : (f.t / len) % 1, P = smooth(0, 1, u) * 0.85 + 0.15 * u; size(f.w, f.h); const as = f.w / f.h;
    const gap = mix(WIDE, GAP, u), q = smooth(0.7, 1, u) * Number(o.shake ?? 0.3) * 0.5, sx = q * (Math.sin(f.t * 9.3) + Math.sin(f.t * 14.1)), sy = q * (Math.sin(f.t * 11.7 + 1) + Math.sin(f.t * 16.2));
    const an = (f.x - 0.5) * 0.05 + 0.012 * Math.sin(f.t * 0.021), cam = [-8 + (f.x - 0.5) * 24 + sx, -gap * 0.5 + mix(268, 226, u) + (f.y - 0.5) * 16 + sy, mix(520, 372, u)], pit = mix(0.02, 0.03, u), Z = norm([Math.sin(an) * Math.cos(pit), Math.sin(pit), -Math.cos(an) * Math.cos(pit)]), X = norm(cross(Z, [0, 1, 0])), Yv = cross(X, Z), tan = Math.tan(((as < 1 ? 74 : 62) * Math.PI) / 360);
    const VP = mul([1 / (tan * as), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, -(FAR + NEAR) / (FAR - NEAR), -1, 0, 0, (-2 * FAR * NEAR) / (FAR - NEAR), 0], view(cam, X, Yv, Z.map((x) => -x)));
    const tone = TONES[String(o.tone ?? "fire")] ?? TONES.fire, k = Number(o.glow ?? 0.6) / 0.6, fire = tone.map((c) => c * k * 2 * (1 + 0.04 * Math.sin(f.t * 0.7) + 0.02 * Math.sin(f.t * 1.9)));
    const lc = lights.flatMap((l) => { const T = 16 + 12 * frac12(l.id, 3), t = f.t / T + l.id * 7, i = Math.floor(t), g = smooth(0.93, 1, t - i), c = (n: number) => tint[Math.floor(frac12(n, l.id * 91) * 15.99)], a = c(i), b = c(i + 1), m = 11 * Number(o.screens ?? 0.6) / 0.6; return [...a.map((x, j) => mix(x, b[j], g) * m), 0]; });
    const F = f.still || o.at !== undefined ? 0 : Math.max(Math.pow(smooth(1 - 3.2 / len, 1 - 0.3 / len, u), 2), 1 - smooth(0, 4 / len, u));
    const all = (p: Prog) => p.use().m4("uVP", VP).f("uSun", SUN[0], SUN[1], SUN[2]).f("uCam", cam[0], cam[1], cam[2]).f("uFire", fire[0], fire[1], fire[2]).f("uT", f.t).f("uP", P).f("uGap", gap).tex("uN", 7, n3).f("uX", X[0], X[1], X[2]).f("uY", Yv[0], Yv[1], Yv[2]).f("uZ", Z[0], Z[1], Z[2]).f("uTan", tan * as, tan).f("uPx", 1 / f.w, 1 / f.h).f("uAs", as);
    // the solid world, four samples a pixel
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(bare); all(sky); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    const place = (p: Prog, i: number) => p.f("uS", turn[i][0], turn[i][1], turn[i][2]).f("uC", 0, ((i ? 1 : -1) * gap) / 2, 0);
    // first only how far everything is, so hidden walls are never lit
    gl.colorMask(false, false, false, false); all(dC); for (const i of [0, 1]) { place(dC, i); draw(M.solid); } gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL);
    for (const [p, m] of [[pC, M.solid], [pB, M.board], [pK, M.car], [pG, M.ground], [pR, M.rock]] as const) {
      all(p).tex("uL0", 3, l0).tex("uL1", 4, l1).tex("uHt", 6, high); arr(p, "uLp", lp); arr(p, "uLn", ln); arr(p, "uLc", lc); if (p === pC || p === pG) p.tex("uCo", 0, co); if (p === pC) p.tex("uNo", 1, no).tex("uEm", 2, em); if (p === pB) p.tex("uAd", 0, show); if (p === pG) p.tex("uGr", 1, ground); if (p === pR) p.f("uDeb", Number(o.rocks ?? 0.5));
      for (const i of [0, 1]) { place(p, i).tex("uSh", 5, shade[i].t).m4("uShM", shade[i].m); draw(m); }
    }
    gl.bindVertexArray(bare); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); all(pS).f("uPs", f.h * 0.8); gl.drawArrays(gl.POINTS, 0, 1400); gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G!.fb); for (const i of [0, 1]) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.drawBuffers(i ? [gl.NONE, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, i ? gl.COLOR_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); } gl.readBuffer(gl.COLOR_ATTACHMENT0); mips(gl, G!.tex[0]);
    const d = { t: dep!, kind: gl.TEXTURE_2D }, [c0, nr] = G!.tex;
    all(ao).tex("uD", 0, d).tex("uNr", 1, nr); pass(gl, A[0]); blur.use().tex("uI", 0, A[0].tex[0]).f("uPx", 1 / A[0].w, 1 / A[0].h).f("uV", 0); pass(gl, A[1]);
    all(vol).tex("uD", 0, d).tex("uSa", 1, shade[0].t).tex("uSb", 2, shade[1].t).m4("uMa", shade[0].m).m4("uMb", shade[1].m).f("uFx", Number(o.clouds ?? 0.6) / 0.6); pass(gl, V[0]); blur.use().tex("uI", 0, V[0].tex[0]).f("uPx", 1 / A[0].w, 1 / A[0].h).f("uV", 1); pass(gl, V[1]); blur.tex("uI", 0, V[0].tex[1]); pass(gl, V[2]);
    all(mx).tex("uD", 0, d).tex("uI", 1, c0).tex("uNr", 2, nr).tex("uA", 3, A[1].tex[0]).tex("uV", 4, V[1].tex[0]).tex("uW", 5, V[2].tex[0]); pass(gl, H[0]);
    // lightning between towers that face each other
    const ab: number[] = [], kk: number[] = [], scr = (p: number[]) => { const c = [0, 1, 3].map((r) => VP[r] * p[0] + VP[4 + r] * p[1] + VP[8 + r] * p[2] + VP[12 + r]); return [(c[0] / c[2] * 0.5 + 0.5) * as, c[1] / c[2] * 0.5 + 0.5]; };
    for (let i = 0; i < 9; i++) { const v = f.t * 0.16 + i * 0.37, n = Math.floor(v), x = (v - n) / 0.38, r = (j: number) => frac12(n * 1.7 + i * 9.1, j), on = i < 4 && r(1) < Number(o.bolts ?? 0.5) * (0.2 + 0.8 * P) * 0.9 ? Math.exp(-x * 7) * (0.6 + 0.4 * Math.sin(x * 80)) + 0.7 * Math.exp(-Math.abs(x - 0.2) * 34) : 0, a = [(r(2) - 0.5) * 900, -gap * 0.5 + 150 + 120 * r(3), -200 - 500 * r(4)], b = [a[0] + (r(5) - 0.5) * 160, gap * 0.5 - 150 - 120 * r(6), a[2]]; ab.push(...scr(a), ...scr(b)); kk.push(n * 0.37 + i, Math.max(0, on) * 0.6, 0); }
    all(bolt).tex("uI", 0, H[0]!.tex[0]); arr(bolt, "uAB", ab); arr(bolt, "uK", kk, 3); pass(gl, H[1]); mips(gl, H[1]!.tex[0]);
    const sc = scr([0, 0, 0]); rays.use().tex("uI", 0, H[1]!.tex[0]).f("uC", sc[0] / as, sc[1]); pass(gl, Y); const bl = bloom.run(H[1]!.tex[0], f.w, f.h); out.use().tex("uI", 0, H[1]!.tex[0]).tex("uB", 1, bl).tex("uY", 2, Y!.tex[0]).f("uF", F).f("uA", as); pass(gl, null, f.w, f.h);
  } };
};
const fr = (x: number) => x - Math.floor(x);
/** The same dice as h12 in the shaders. */
function frac12(x: number, y: number) { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(x * 0.1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); }
export default make;
