// Saturn. The rings come from Cassini's own scans of their lit and unlit sides, so every ringlet sits where it really is.
// Lengths are in Saturn radii, the rings lie in y = 0 and the north pole is up.
import { clamp, drop, FILM, floats, HEAD, mips, mix, noise3, pass, picture, prog, target, type Frame, type GL, type Make, type Prog, type Target } from "./core";

/** Stars that stay sharp at any size, over the soft glow of the Milky Way. Shared with Jupiter. */
export const STARS = `uniform sampler2D uStars;uniform float uStar;
vec3 stars(vec3 d,float px){vec3 c=textureLod(uStars,vec2(atan(d.z,d.x)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5),2.6).rgb;c*=c*.35;
 for(int k=0;k<2;k++){float N=k==0?34.:90.,la=asin(clamp(d.y,-1.,1.))*N,ro=floor(la);float n=max(3.,floor(2.*PI*cos((ro+.5)/N)*N)),lo=(atan(d.z,d.x)/(2.*PI)+.5)*n;vec2 id=vec2(mod(floor(lo),n),ro+float(k)*300.),r=h22(id+7.),q=vec2(fract(lo)-.5-(r.x-.5)*.7,la-ro-.5-(r.y-.5)*.7)/N;
  float m=h12(id+31.7)*(uTan>.2?step(.62,h12(id+9.)):1.),b=pow(m,k==0?16.:9.)*(k==0?1.5:.42),s=px*(k==0?.85+.5*pow(m,30.):.8);vec3 t=mix(vec3(1.,.74,.5),vec3(.66,.8,1.),h12(id+3.1));c+=t*b*exp(-dot(q,q)/(s*s));}
 return c*uStar;}`;
/** Camera shared by both planets: it looks at the planet's middle, and uC slides the picture without bending it. */
export const EYE = `uniform vec3 uRo,uX,uY,uZ,uS;uniform vec2 uC;uniform float uAsp,uTan,uT,uPx;
vec3 eye(vec2 v){vec2 p=((v-.5)*vec2(uAsp,1.)-uC)*2.*uTan;return normalize(uX*p.x+uY*p.y-uZ);}`;

const FS = HEAD + EYE + STARS + `uniform sampler3D uN3;uniform vec2 uGo;uniform sampler2D uMap,uLit,uDark,uTau,uMoons,uTurb;uniform vec4 uM[6];uniform float uSpin,uBack,uNear,uGain;out vec4 o;
const float Q=.902,R0=1.10009,RW=1.24444;
float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
vec4 ringTex(sampler2D s,float r,float w){float l=log2(max(w*4096./RW,1.));return .5*(textureLod(s,vec2((r-w*.24-R0)/RW,.5),l)+textureLod(s,vec2((r+w*.24-R0)/RW,.5),l));}
// Lifts the contrast between neighbouring ringlets the way a processed Cassini frame does, and calms the colour a little.
vec3 crisp(sampler2D s,float r,float w,float k){vec3 a=ringTex(s,r,w).rgb,m=ringTex(s,r,max(w,.0004)*22.).rgb;float l=dot(a,vec3(.33)),n=dot(m,vec3(.33));a*=pow(clamp((l+.01)/(n+.01),.3,2.),k);return mix(vec3(dot(a,vec3(.33))),a,.78);}
float tauAt(float r,float w){float t=ringTex(uTau,r,w).r;return t*t*5.*step(R0,r)*step(r,R0+RW);}
float n1(float x,float s){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h12(vec2(i,s)),h12(vec2(i+1.,s)),f)-.5;}
// Ringlets finer than Cassini's scan, faded out before they get smaller than a pixel.
float fine(float r,float w){float s=0.,f=3800.;for(int i=0;i<7;i++){s+=n1(r*f,float(i))*smoothstep(.55,.2,w*f)*(i<2?.5:.34);f*=2.17;}return s;}
float moonShade(vec3 p){float s=1.;for(int i=0;i<6;i++){vec3 v=uM[i].xyz-p;float a=dot(v,uS);if(a>0.){float m=length(v-uS*a),r=uM[i].w;s*=smoothstep(r*.72,r*1.18,m);}}return s;}
// How much sun gets past the planet, with a thin red rim where the air bends it.
vec3 globeShade(vec3 p,float w){vec3 e=vec3(1.,1./Q,1.),a=p*e,b=uS*e;float t=dot(a,b)/dot(b,b);if(t>0.)return vec3(1.);float m=length(a-b*t);return vec3(smoothstep(1.-w,1.+w,m))+vec3(.5,.2,.07)*.05*smoothstep(.985,1.,m)*smoothstep(1.02,1.,m);}
// Light from the rings on the planet's night side, added up over the ring face that point can see.
vec3 ringShine(vec3 p,vec3 n){float side=step(0.,p.y*uS.y);vec3 s=vec3(0.);for(int i=0;i<14;i++){float a=(float(i)+.5)/14.*2.*PI;vec2 cs=vec2(cos(a),sin(a));for(int k=0;k<3;k++){float r=k==0?1.38:k==1?1.74:2.13;vec3 q=vec3(cs.x*r,0.,cs.y*r),v=q-p;float l=length(v);v/=l;float c=dot(n,v);if(c<=0.)continue;float m=dot(q,uS);float sh=m>0.?1.:smoothstep(.93,1.07,length(q-uS*m));s+=(k==0?vec3(.10,.095,.09):k==1?mix(vec3(.09,.085,.07),vec3(.58,.55,.48),side):mix(vec3(.26,.24,.2),vec3(.36,.33,.28),side))*sh*c*abs(v.y)*r*.38/(l*l);}}return s*(2.*PI/14.)/PI;}
// Close to the ring plane the smooth glow breaks up: a fine grain that rides with the ice, and dark space showing between the lumps.
float lumps(vec3 q){vec2 p=(q-uRo).xz/uNear,g=p-uGo;float D=length(p),w=max(length(dFdx(p)),length(dFdy(p))),s=0.,f=.35;for(int i=0;i<5;i++){float a=smoothstep(.3,.06,w*f);if(a>0.){float ld=max(0.,log2(w*f*64.));s+=(textureLod(uN3,vec3(g*f,float(i)*.17+.06),ld).b-.52)*a*min(1.,.25+float(i)*.25);}f*=2.3;}return max(.0,1.+s*.6*smoothstep(40.,6.,D));}
struct Ring{vec3 L;float T;};
Ring ringAt(vec3 q,float r,float w,vec3 d,float haze){Ring o;float mu=max(abs(d.y),.012),m0=max(abs(uS.y),.02),lit=step(0.,uRo.y*uS.y);float t=tauAt(r,w),f=fine(r,w);t*=1.+f*1.1;vec3 a=crisp(uLit,r,w,.9),b=crisp(uDark,r,w,.55);
 // The thin rings look denser at a low angle, as they do to a real camera.
 float thin=(1.-exp(-t*(1./mu+1./m0)))/(1.-exp(-(t+1e-4)*8.));a*=clamp(thin,.6,2.6)*(1.+f*.55);b*=mix(1.,clamp(.55/mu,.7,1.7),exp(-t*1.4))*(1.+f*.8);
 float c=dot(d,uS),ph=acos(clamp(-c,-1.,1.));float rock=.30+.95*pow(1.-ph/PI,1.7)+.3*exp(-ph*9.);
 float dusty=exp(-t*2.2)*smoothstep(0.,.02,t);float fw=hg(c,.72)*.10;
 vec3 L=mix(b*(1.05+fw*.12),a*rock*1.7,lit);L+=b*fw*dusty*.55;L+=vec3(.72,.76,.9)*fw*.05*smoothstep(0.,.0012,t)*step(r,1.24);
 // Slow clumps and faint spokes ride round with the ice.
 float an=atan(q.z,q.x),om=.055*pow(1.7/r,1.5),P=60.,k0=fract(uT/P),k1=fract(uT/P+.5);vec2 g=vec2(3.,r*7.);
 float s0=textureLod(uTurb,vec2((an+om*(k0-.5)*P+floor(uT/P)*2.4)/(2.*PI)*3.,g.y),1.5).r,s1=textureLod(uTurb,vec2((an+om*(k1-.5)*P+floor(uT/P+.5)*2.4)/(2.*PI)*3.+.5,g.y+.3),1.5).r;float st=mix(s1,s0,1.-abs(2.*k0-1.))-.5;L*=1.+st*.1;
 float sa=an+uT*.03+(r-1.7)*.35,sp=smoothstep(.5,.78,textureLod(uTurb,vec2(sa/(2.*PI)*5.,.13+r*.01),3.5).g)*smoothstep(.48,.66,textureLod(uTurb,vec2(sa/(2.*PI)*2.,.7),5.).b)*smoothstep(1.6,1.7,r)*smoothstep(1.945,1.86,r);L*=1.-sp*mix(-.35,.2,lit)*smoothstep(0.,.5,c+.9);
 if(uNear>0.){float D=length(q.xz-uRo.xz)/uNear;L=mix(vec3(dot(L,vec3(.3,.5,.2)))*vec3(1.04,1.,.95),L,mix(.45,.85,smoothstep(3.,45.,D)))*lumps(q)*1.15;float far=smoothstep(2.,20.,D);far*=far;L*=mix(.035,1.,far);t*=mix(.25,1.,far);}
 vec3 sun=globeShade(q,max(.004,w))*moonShade(q);float az=dot(q.xz,uS.xz)/(r*length(uS.xz)+1e-4);vec3 glow=vec3(1.,.86,.6)*.05*pow(.5+.5*az,2.)/(r*r);
 o.L=L*sun*uGain+(a*.8+b*.3)*glow;o.T=exp(-t/mu);return o;}
// Soft bands inside the bands: dozens of them, each a little lighter, warmer or cooler than the next.
vec3 bands(float la,float w){float a=0.,b=0.,f=9.,g=.5;for(int i=0;i<5;i++){float k=smoothstep(.7,.25,w*f)*g;a+=n1(la*f+3.,float(i)+20.)*k;b+=n1(la*f*.7+9.,float(i)+40.)*k;f*=2.1;g*=.72;}return vec3(1.)+a*vec3(.23,.26,.34)+b*vec3(.13,.02,-.13);}
vec3 zonal(vec3 n,vec3 p,float w){float la=asin(clamp(n.y,-1.,1.)),lo=atan(n.z,n.x);float al=abs(la);
 // The jet at the equator runs ahead of the rest, in two overlapping passes so nothing ever smears.
 float u=(.0085*exp(-pow(la/.42,4.))+.0022*sin(la*17.)*smoothstep(.3,.6,al))*uSpin,P=56.,k0=fract(uT/P),k1=fract(k0+.5),m=1.-abs(2.*k0-1.);vec3 c=vec3(0.);
 // North pole: the six-sided jet stream, with a small dark eye.
 float th=PI*.5-la,hx=.2182,x6=mod(lo+uT*.0022*uSpin,PI/3.)-PI/6.,hs=.866/cos(x6)*1.045,near=smoothstep(.5,.24,th)*smoothstep(.03,.12,th);float te=la>0.?th/mix(1.,hs,near):th;la=la>0.?PI*.5-te:la;
 for(int i=0;i<2;i++){float k=i==0?k0:k1,a=(lo+u*(k-.5)*P)/(2.*PI)+uSpin*uT*.0011+float(i)*.37+floor(uT/P+float(i)*.5)*.217;float cl=max(cos(la),.12);vec2 q=vec2(a*7.,la*4.4);if(la>1.02){float ra=(PI*.5-la)*1.5,an=a*2.*PI-ra*2.2;q=vec2(cos(an),sin(an))*ra+.5;}
  vec3 t=textureGrad(uTurb,q,vec2(w*1.5/cl,0.),vec2(0.,w*4.)).rgb-.5,t2=textureGrad(uTurb,q*vec2(3.,3.7)+.3,vec2(w*5./cl,0.),vec2(0.,w*15.)).rgb-.5;
  float e=(t.r*.6+t2.g*.4);float lw=la+(t.g*.7+t2.r*.3)*.016*smoothstep(1.5,1.2,al);vec3 s=textureGrad(uMap,vec2(a,lw/PI+.5),vec2(w*.3,0.),vec2(0.,w*.35)).rgb*bands(lw,w);
  float busy=.07+.15*smoothstep(.35,.75,al)+.08*smoothstep(.06,.0,abs(al-.36));s*=1.+e*busy+t2.b*busy*.4;s*=mix(vec3(1.),vec3(1.06,1.,.9),clamp(e*2.,-1.,1.)*.35);c+=s*(i==0?m:1.-m);}
 if(la>0.){float e=(te-hx);c*=1.-.28*exp(-pow(e/.011,2.))+.16*exp(-pow((e-.03)/.018,2.));c=mix(c,dot(c,vec3(.33))*vec3(1.22,1.04,.66),.62*smoothstep(.03,-.03,e));c*=1.-.62*smoothstep(.055,.012,te)+.22*exp(-pow((te-.062)/.012,2.))+.10*sin(te*210.)*smoothstep(.2,.05,te);}
 return c;}
float ringShade(vec3 p,float w){float t=-p.y/uS.y;if(t<=0.)return 1.;vec3 q=p+uS*t;float r=length(q.xz),k=clamp(length(vec2(dFdx(r),dFdy(r)))*.8,w*.5,.03)+.003+.012*t;return mix(exp(-tauAt(r,k)*(1.+fine(r,k)*.9)/max(abs(uS.y),.05)),1.,.012);}
vec3 globe(vec3 p,vec3 n,vec3 d,float w){float m0=dot(n,uS),mu=max(dot(n,-d),.02);vec3 c=zonal(n,p,w/max(mu,.25));
 // Winter air is clear and blue, so the half that leans away from the sun turns cool.
 float win=smoothstep(.05,-.62,n.y*sign(uS.y))*smoothstep(0.,.2,abs(uS.y));c=mix(c,c*vec3(.60,.80,1.16),win*.85);c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.94)*vec3(1.06,1.03,.98);
 float sh=ringShade(p,w);
 vec3 k=vec3(.94,.90,.80);float s0=.5*(m0+sqrt(m0*m0+.0032));s0*=smoothstep(-.075,.03,m0);vec3 lam=pow(vec3(s0),k)*pow(vec3(mu),k-1.)*vec3(1.,.99,1.);lam*=mix(vec3(.72,.86,1.16),vec3(1.),smoothstep(0.,.32,m0));
 vec3 L=c*lam*sh*moonShade(p)*1.28;L+=c*ringShine(p,n)*mix(.2,.8,uBack)*uGain*vec3(.86,.96,1.1);
 // A pale veil of haze at the very edge.
 L=mix(L,vec3(.80,.86,.98)*s0*sh*.8,.55*pow(1.-mu,3.5));return L*1.14;}
vec4 moonAt(int i,vec3 ro,vec3 d,float px){vec4 m=uM[i];vec3 v=m.xyz-ro;float b=dot(v,d);if(b<0.||m.w<=0.)return vec4(0.);float dp=sqrt(max(dot(v,v)-b*b,0.)),w=px*b,rr=max(m.w,w*1.15),cov=smoothstep(rr+w*.6,rr-w*1.3,dp);if(cov<=0.)return vec4(0.);
 vec3 h=(ro+d*b-m.xyz)/rr;float z=sqrt(max(0.,1.-dot(h,h)));vec3 n=normalize(h-d*z);float m0=dot(n,uS),mu=max(z,.05);vec3 a;float lo=atan(n.z,n.x)-atan(m.z,m.x);vec2 u=vec2(lo/(2.*PI)+.5,asin(clamp(n.y,-1.,1.))/PI+.5);float ld=max(0.,log2(w/rr*512./PI));vec3 g=textureLod(uMoons,u,ld).rgb;vec3 e=textureLod(uMoons,u+vec2(.004,0.),ld).rgb;
 if(i==5){float s=smoothstep(-.18,1.,m0);vec3 t=vec3(.95,.62,.24)*s*(.75+.25*mu)*(1.+.05*textureLod(uTurb,u*vec2(1.,2.),2.).r);t+=vec3(.35,.45,.9)*pow(1.-mu,3.)*.35*smoothstep(-.3,.5,m0)+mix(vec3(1.,.72,.4),vec3(.5,.65,1.),smoothstep(.9,1.,1.-mu))*pow(1.-mu,5.)*hg(dot(d,uS),.7)*.10*globeShade(m.xyz,.05);return vec4(t*.8,cov);}
 float x=i==1?g.r:i==2||i==4?g.g:g.b;a=(i==1?vec3(1.,1.02,1.05)*1.25:i==0?vec3(.78,.77,.75):vec3(.9,.88,.84))*mix(.45,1.35,x);float l=pow(max(m0,0.),.72);vec3 pl=normalize(-m.xyz);float ps=max(dot(n,pl),0.)*.03;return vec4(a*(l*globeShade(m.xyz,.05)+ps*vec3(1.,.85,.6))*.95*pow(min(1.,m.w/rr*1.4),1.2),cov);}
vec3 moons(vec3 c,vec3 ro,vec3 d,float lo,float hi){for(int i=0;i<6;i++){float b=dot(uM[i].xyz-ro,d);if(b<lo||b>=hi)continue;vec4 k=moonAt(i,ro,d,uPx);c=mix(c,k.rgb,k.a);}return c;}
void main(){vec3 ro=uRo,d=eye(uv);float px=uPx;vec3 c=stars(d,px);
 vec3 e=vec3(1.,1./Q,1.),a=ro*e,b=d*e;float A=dot(b,b),B=dot(a,b)/A,C=dot(a,a)-1.,q=B*B-C/A;float ml=sqrt(max(dot(a,a)-B*B*A,0.)),wp=px*length(ro+d*max(-B,0.));float tp=q>0.?-B-sqrt(q):-B;bool hit=B<0.&&ml<1.+wp;float edge=B<0.?smoothstep(1.+wp*.35,1.-wp*1.9,ml):0.;vec3 p=ro+d*tp,n=normalize(p*vec3(1.,1./(Q*Q),1.));
 float tr=-ro.y/d.y;if(!hit&&edge<=0.)tp=1e9;vec3 rq=ro+d*tr;float r=length(rq.xz),wr=clamp(length(vec2(dFdx(r),dFdy(r)))*.72,0.,.2);bool ring=tr>0.;Ring R;R.L=vec3(0.);R.T=1.;
 float cs=dot(d,uS),mu=max(abs(d.y),.02);
 if(ring){if(r>R0&&r<R0+RW)R=ringAt(rq,r,wr,d,0.);
  // Dust too fine to see by day: the G ring, and the blue E ring that Enceladus feeds.
  float f=hg(cs,.66)*.055*uBack;vec3 gs=globeShade(rq,.01);R.L+=gs*f*(vec3(.8,.85,1.)*.05*(exp(-pow((r-2.79)/.035,2.))+.4*smoothstep(2.72,2.8,r)*smoothstep(3.1,2.8,r))+vec3(.34,.5,1.)*.021*exp(-pow(abs(r-3.95)/(r<3.95?.55:1.3),1.25))+vec3(.4,.52,1.)*.006*smoothstep(1.5,2.6,r)*exp(-max(r-3.,0.)*.4))/(mu+.05);}
 // Back to front: everything behind the ring plane, the ring, what is before it, with the planet where it belongs.
 if(!ring)tr=1e9;if(!hit)tp=1e9;bool front=ring&&B<0.&&tr<(hit?tp:-B);float ts=r>2.36?2e9:tr;float h=max(ml-1.,0.),sd=dot(normalize((a-b*B)*e),uS);
 vec3 rim=B<0.?vec3(.60,.73,.95)*smoothstep(-.08,.5,sd)*(.40*exp(-h/.0028)+.13*exp(-h/.011)+.07*exp(-pow((h-.0085)/.0014,2.)))*(1.-edge)*ringShade(normalize(a-b*B)/e*1.001,wp):vec3(0.);
 // With the sun behind, the air bends its light round the edge as a thin bright line.
 if(B<0.)rim+=vec3(1.,.9,.74)*exp(-abs(ml-1.)/max(.0012,wp*.75))*(hg(cs,.955)*.022+hg(cs,.6)*.012)*uBack*max(.0012/max(.0012,wp*.75),.45);
 if(front){c=moons(c,ro,d,tp,2e9);if(edge>0.)c=mix(c,globe(p,n,d,wp),edge);c+=rim;c*=uNear>0.?mix(1.,.01,smoothstep(1.24,1.5,r)):1.;c=moons(c,ro,d,ts,tp);c=c*R.T+R.L;c=moons(c,ro,d,0.,min(ts,tp));}
 else{c=moons(c,ro,d,ts,2e9);if(ring)c=c*R.T+R.L;if(edge>0.)c=mix(c,globe(p,n,d,wp),edge);else c=moons(c,ro,d,0.,ts);c+=rim;if(edge>0.)c=moons(c,ro,d,0.,tp);}
 // Enceladus vents ice from its south pole.
 {vec4 m=uM[1];vec3 v=m.xyz-ro;float b=dot(v,d);if(b>0.&&m.w>0.){vec3 h=(ro+d*b-m.xyz)/m.w;float y=-h.y-.8,x=length(h.xz);float s=max(px*b/m.w,.3);if(y>-1.&&y<14.){float j=exp(-max(y,0.)*.42)*exp(-pow(x/(.35+s+.22*max(y,0.)),2.))*smoothstep(-.6,.4,y);c+=vec3(.6,.75,1.)*j*(.10+hg(cs,.6)*.10*uBack)*globeShade(m.xyz,.05).r;}}}
 o=vec4(min(c,vec3(60.)),1.);}`;
/** Final colour with a soft glow round bright parts. */
export const DEVELOP = HEAD + FILM + `uniform sampler2D uI,uB;uniform float uGlow,uPunch,uExp;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb+(textureLod(uB,uv,.6).rgb*.42+textureLod(uB,uv,2.2).rgb*.3+textureLod(uB,uv,3.8).rgb*.18+textureLod(uB,uv,5.2).rgb*.1)*uGlow;vec2 e=uv-.5;c*=uExp*(1.-.32*dot(e,e));o=vec4(grain(film(c,uPunch),gl_FragCoord.xy),1.);}`;
export const SMALL = HEAD + `uniform sampler2D uI;out vec4 o;void main(){vec2 t=1./vec2(textureSize(uI,0));vec3 c=vec3(0.);for(int i=0;i<4;i++)c+=min(texture(uI,uv+t*(vec2(i&1,i>>1)*2.-1.)).rgb,vec3(20.));o=vec4(c*.25,1.);}`;

// A block with about a dozen broken faces. xyz: which way the nearest face points, w: how far out it is.
const FACETS = `vec4 facet(vec3 n,vec3 s){float m=1e3,t[13];vec3 d[13];for(int i=0;i<13;i++){float f=float(i),y=1.-(f+.5)*2./13.,a=f*2.39996+s.x*6.28;vec3 c=vec3(cos(a)*sqrt(1.-y*y),y,sin(a)*sqrt(1.-y*y))+(fract(s.yzx*vec3(17.3,31.7,23.1)+f*vec3(.618,.755,.57))-.5)*.75;c=normalize(c);d[i]=c;t[i]=(.70+.32*fract(s.z*41.+f*.317))/max(dot(n,c),.05);m=min(m,t[i]);}
 vec3 N=vec3(0.);for(int i=0;i<13;i++)N+=d[i]*exp((m-t[i])*19.);return vec4(normalize(N),min(m,1.35));}
`;
// What the ring is like where a piece of ice floats: its colour, and how crowded it is.
const ON_RING = `uniform sampler2D uLit,uTau;uniform vec3 uRo;uniform float uNear,uMuch;
const float R0=1.10009,RW=1.24444;
float ringR(vec2 w){return length(uRo.xz+(uR.xz*w.x+uF.xz*w.y)*uNear);}
float dense(float r){float t=textureLod(uTau,vec2((r-R0)/RW,.5),1.).r;return 1.-exp(-t*t*5.*1.6);}
vec3 tone(float r){vec3 c=textureLod(uLit,vec2((r-R0)/RW,.5),2.).rgb;return mix(vec3(.97,.985,1.),c/max(max(c.r,.001),c.g),.22)*mix(.45,1.,smoothstep(.02,.5,c.g));}
`;
// Ice boulders. Every one is a real lump of geometry, shaped and lit from 3D noise, drifting past the camera.
const ICEV = `#version 300 es
precision highp float;precision highp sampler3D;layout(location=0)in vec3 aP;layout(location=1)in vec4 aI;layout(location=2)in vec4 aR;uniform sampler3D uN3;uniform vec3 uX,uY,uZ,uF,uR;uniform vec2 uC;uniform float uAsp,uTan,uT;out vec3 vO,vW,vC;out vec4 vI;flat out vec4 vR;
` + ON_RING + `` + FACETS + `vec3 lump(vec3 n){vec4 f=facet(n,aR.yzw);vec3 q=n*.17+aR.yzw;float a=textureLod(uN3,q,0.).a-.5,c=textureLod(uN3,q*3.1+.7,0.).b;return n*(vec3(1.)+vec3(.35,-.18,.12)*(aR.yzw-.5)*2.)*(f.w*(1.+a*.95)-(c-.5)*.17);}
vec3 spin(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
void main(){vec3 o=lump(normalize(aP)),k=normalize(aR.yzw-.5);float a=aR.x+uT*(aR.y-.5)*.22;float rr=ringR(aI.xz);vC=tone(rr);o=spin(o,k,a)*smoothstep(-.02,.03,dense(rr)*uMuch-aR.w);vR=vec4(k,a);vO=aP;vec3 w=aI.xyz+o*aI.w;vW=w;vI=vec4(aR.yzw,aI.w);vec3 p=uR*w.x+vec3(0.,1.,0.)*w.y+uF*w.z;float z=-dot(p,uZ);vec2 s=(vec2(dot(p,uX),dot(p,uY))/z/(2.*uTan)+uC)*2./vec2(uAsp,1.);gl_Position=vec4(s*z,z*1.0002-.1,z);}`;
const ICEF = `#version 300 es
precision highp float;precision highp sampler3D;in vec3 vO,vW,vC;in vec4 vI;flat in vec4 vR;uniform sampler3D uN3;uniform vec3 uS,uF,uR,uRing,uZ;uniform vec2 uGo;uniform float uSun,uPx,uUnder;out vec4 o;
float sat(float x){return clamp(x,0.,1.);}
` + FACETS + `vec3 spin(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
vec3 world(vec3 n){n=spin(n,vR.xyz,vR.w);return uR*n.x+vec3(0.,1.,0.)*n.y+uF*n.z;}
void main(){float z=length(vW),px=uPx*z/vI.w;vec3 n=normalize(vO),q=n*.42+vI.xyz,V=-normalize(uR*vW.x+vec3(0.,1.,0.)*vW.y+uF*vW.z);float ld=max(0.,log2(px*.42*64.));
 vec2 e=vec2(.014,0.);float h=textureLod(uN3,q,ld).a;vec3 g=vec3(textureLod(uN3,q+e.xyy,ld).a,textureLod(uN3,q+e.yxy,ld).a,textureLod(uN3,q+e.yyx,ld).a)-h;vec3 q2=q*4.1;float h2=textureLod(uN3,q2,ld+2.).b;vec3 g2=vec3(textureLod(uN3,q2+e.xyy*2.5,ld+2.).b,textureLod(uN3,q2+e.yxy*2.5,ld+2.).b,textureLod(uN3,q2+e.yyx*2.5,ld+2.).b)-h2;
 vec3 on=facet(n,vI.xyz).xyz,fine=(g*3.4+g2*1.5)*smoothstep(.12,.015,px);vec3 N=world(normalize(on-fine)),N0=world(on);
 // Neighbours throw shade: deeper in the layer is darker, with soft patches that ride along.
 float deep=exp(min(0.,vW.y+.98)*2.4),pat=textureLod(uN3,vec3((vW.xz-uGo)*.13-uS.xz*vW.y*.2,.4),1.).b,sh=mix(1.,smoothstep(.28,.5,pat+deep*.2),.45)*mix(1.,deep,.6);
 float nl=sat(dot(N,uS)),frost=smoothstep(.36,.54,h+.3*(h2-.5)),nv=sat(dot(N,V));
 // Frost is white and rough. Bare ice is darker, bluer and shiny, and glows where the sun shines through a thin edge.
 vec3 ice=mix(vec3(.70,.80,.89),vec3(.985,.985,.98),frost)*mix(.78,1.,h2);float soft=sat((dot(N0,uS)+.45)/1.45);vec3 c=ice*(vec3(1.,.985,.955)*nl*1.8+vec3(.36,.50,.68)*(soft-soft*nl)*.42)*sh*uSun;
 float thin=pow(sat(dot(-V,uS)*.6+.4),2.)*pow(1.-nv,2.);c+=vec3(.52,.76,1.)*thin*.6*sh*uSun;
 c+=ice*(uRing*(.17-.13*N.y*uUnder)+vec3(1.,.88,.7)*.05*sat(dot(N,-uZ))+vec3(.010,.013,.018));
 vec3 H=normalize(uS+V);float nh=sat(dot(N,H)),fr=.03+.97*pow(1.-sat(dot(V,H)),5.);c+=vec3(1.,.98,.95)*step(1e-3,nl)*sh*uSun*(pow(nh,240.)*9.*(1.-frost*.7)+pow(nh,26.)*.8)*(fr*4.+.25);
 // Single crystals flash as the block turns.
 vec3 cell=floor(n*70.)+vI.xyz*90.;float tw=fract(sin(dot(cell,vec3(12.99,78.23,37.72)))*43758.5);c+=vec3(1.)*pow(sat(dot(normalize(N+(fract(vec3(tw*7.,tw*13.,tw*29.))-.5)*1.1),H)),260.)*7.*sh*nl*uSun*smoothstep(.03,.006,px);
 c*=mix(vec3(1.),vC,.45);o=vec4(min(c,vec3(9.)),1.);}`;
// The small stuff: a hundred thousand and more specks, each a lit lump a few pixels wide, thinning out where the ring does.
const DUSTV = `#version 300 es
precision highp float;precision highp sampler3D;layout(location=0)in vec4 aS;uniform vec3 uX,uY,uZ,uF,uR,uS;uniform vec2 uC,uSide;uniform vec4 uGo4;uniform float uAsp,uTan,uT,uH,uSizes[5];uniform int uPer;out vec3 vC;out vec4 vK;
` + ON_RING + `void main(){int t=gl_VertexID/uPer;float a0=uSizes[t],L=a0*1000.,W=(uSide.y-uSide.x)*L+2.;vec2 g=uGo4.xy;float x=mod(aS.x*W+g.x,W)+uSide.x*L-1.,z=mod(aS.y*L+g.y,L),h=fract(aS.z*17.),y=-1.02-.16*aS.w*aS.w+pow(h,14.)*.3+sin(uT*.11+aS.z*40.)*a0*.4;vec3 w=vec3(x,y,z),p=uR*x+vec3(0.,1.,0.)*y+uF*z;float zc=-dot(p,uZ),a=a0*(.6+1.5*aS.w*aS.w*aS.w),px=a/zc/(2.*uTan)*uH,k=uH/1080.;float rr=ringR(w.xz);
 px*=smoothstep(9.*k,4.5*k,px)*smoothstep(1.,.8,z/L);float on=step(fract(aS.z*7.3),dense(rr)*(.12+uMuch))*step(.3,zc);vec2 s=(vec2(dot(p,uX),dot(p,uY))/zc/(2.*uTan)+uC)*2./vec2(uAsp,1.);gl_Position=on<.5||px<.25?vec4(3.,3.,3.,1.):vec4(s*zc,zc*1.0002-.1,zc);
 gl_PointSize=2.*max(px,.8)+1.;vC=mix(tone(rr),vec3(.95,.97,1.),.5)*mix(.55,1.05,h);vK=vec4(max(px,.8),min(1.,px*px/.64),aS.z*50.,exp(min(0.,y+1.)*5.));}`;
const DUSTF = `#version 300 es
precision highp float;precision highp sampler3D;in vec3 vC;in vec4 vK;uniform vec3 uX,uY,uZ,uS,uRing;uniform float uSun,uUnder;out vec4 o;
void main(){vec2 q=(gl_PointCoord*2.-1.)*vec2(1.,-1.)*(vK.x+.5)/vK.x;float an=atan(q.y,q.x);float rim=1.-.17*sin(an*2.+vK.z)-.12*sin(an*3.+vK.z*1.7)-.07*sin(an*5.+vK.z*3.1);float d=length(q)/rim;float a=clamp((1.-d)*vK.x+.5,0.,1.)*vK.y;if(a<.02)discard;d=min(d,.98);
 vec3 n=vec3(q/rim,sqrt(1.-d*d));n=normalize(n+.35*vec3(sin(q.y*4.+vK.z),sin(q.x*5.+vK.z*2.),0.));vec3 N=uX*n.x+uY*n.y+uZ*n.z;float nl=max(dot(N,uS),0.);vec3 c=vC*(vec3(1.,.985,.955)*(nl*2.4+.42)*vK.w*uSun+uRing*(.12-.1*N.y*uUnder));o=vec4(c*a,a);}`;
const TIERS = [0.012, 0.024, 0.05, 0.1], SHARE = [1, 0.8, 0.5, 0.3], PER = 1500, REACH = 170, FAR = 40, SPECKS = [0.0016, 0.003, 0.006, 0.012, 0.021], MANY = 64000;
class Ice {
  private p: Prog; private q: Prog; private dots: WebGLVertexArrayObject; private lods: [number, number][] = []; private vao: WebGLVertexArrayObject; private ib: WebGLBuffer; private seed: Float32Array; private data = new Float32Array(8 * PER * 4); private ms: WebGLFramebuffer | null = null; private rb: WebGLRenderbuffer[] = []; out: Target | null = null;
  constructor(private gl: GL) {
    // One ball at six levels of detail, from 20 to 20 480 faces.
    const g = (1 + Math.sqrt(5)) / 2; let v: V[] = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit), ix = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]; const all: number[] = [];
    for (let l = 0; l < 6; l++) {
      this.lods.push([all.length * 4, ix.length]); for (const i of ix) all.push(i); if (l === 5) break;
      const m = new Map<number, number>(), nx: number[] = [], mid = (a: number, b: number) => { const k = Math.min(a, b) * 1e5 + Math.max(a, b); let i = m.get(k); if (i === undefined) { i = v.length; v.push(unit([0, 1, 2].map((j) => v[a][j] + v[b][j]))); m.set(k, i); } return i; };
      for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], d = mid(a, b), e = mid(b, c), h = mid(c, a); nx.push(a, d, h, b, e, d, c, h, e, d, e, h); } ix = nx;
    }
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao); const vb = gl.createBuffer(), eb = gl.createBuffer(); this.ib = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v.flat()), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(all), gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (const k of [1, 2]) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null);
    let q = 9; const rnd = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; }; this.seed = Float32Array.from({ length: PER * 4 * 8 }, rnd); this.p = prog(gl, ICEF, ICEV); this.q = prog(gl, DUSTF, DUSTV);
    this.dots = gl.createVertexArray()!; gl.bindVertexArray(this.dots); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: SPECKS.length * MANY * 4 }, rnd), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  draw(f: Frame, set: (p: Prog) => Prog, view: { tan: number; cx: number; ar: number; go: number[] }) {
    const { gl } = this, { tan, cx, ar, go } = view, n = [0, 0, 0, 0, 0, 0], list: number[][] = [[], [], [], [], [], []], sd = this.seed, D = this.data, lo = (-0.5 * ar - cx) * 2 * tan, hi = (0.5 * ar - cx) * 2 * tan, wrap = (x: number, m: number) => x - Math.floor(x / m) * m;
    for (let i = 0; i < PER * 4; i++) {
      const k = i * 8, t = (i / PER) | 0; if (sd[k + 5] > SHARE[t]) continue; const a0 = TIERS[t], L = Math.min(FAR, a0 * REACH), W = (hi - lo) * L + 2, sz = sd[k + 3];
      // Ice nearer the planet orbits faster, so lanes slowly slide past each other.
      const x = wrap(sd[k] * W + go[0] + Math.sin(f.t * 0.05 + sd[k + 4] * 6.3) * a0, W) + lo * L - 1, z = wrap(sd[k + 1] * L + go[1], L), up = sd[k + 2] ** 9 * 0.62, y = -1.03 + a0 * 0.9 + up + Math.sin(f.t * 0.11 + sd[k + 5] * 6.3) * a0 * 0.35;
      const s = a0 * (0.7 + 1.9 * sz * sz * sz) * (1 - (z / L) ** 4); if (z < 0.1 || s < 0.001 || x + s * 2 < z * lo || x - s * 2 > z * hi) continue;
      const px = ((s / z / (2 * tan)) * f.h); const l = px > 170 ? 5 : px > 60 ? 4 : px > 20 ? 3 : px > 6 ? 2 : px > 2 ? 1 : 0; list[l].push(x, y, z, s, sd[k + 4] * 6.3, sd[k + 5], sd[k + 6], sd[k + 7]);
    }
    let at = 0; list.forEach((q, l) => { n[l] = q.length / 8; D.set(q, at); at += q.length; });
    if (!this.out || this.out.w !== f.w || this.out.h !== f.h) {
      drop(gl, this.out); this.rb.forEach((r) => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(this.ms); this.out = target(gl, f.w, f.h); this.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); const many = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
      this.rb = ([[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([k, to]) => { const r = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, k, f.w, f.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, to, gl.RENDERBUFFER, r); return r; });
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, at); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, f.w, f.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.bindVertexArray(this.vao);
    set(this.p.use()); let off = 0;
    this.lods.forEach(([start, count], l) => { if (n[l]) { gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, off); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, off + 16); gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, start, n[l]); } off += n[l] * 32; });
    // Specks go last: they test against the boulders, and blend because they are smaller than a pixel far away.
    gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.dots); const q = set(this.q.use()).f("uGo4", go[0], go[1], 0, 0).f("uSide", lo, hi).f("uH", f.h).i("uPer", MANY); SPECKS.forEach((v, i) => q.f(`uSizes[${i}]`, v)); gl.drawArrays(gl.POINTS, 0, SPECKS.length * MANY); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.out.fb); gl.blitFramebuffer(0, 0, f.w, f.h, 0, 0, f.w, f.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
}

export type V = number[];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
/** Direction from a longitude and a height above the ring plane, in degrees. */
export const dir = (lon: number, lat: number): V => { const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; };
export const basis = (z: V, roll: number, up: V = [0, 1, 0]) => { const x = unit(cross(up, z)), y = cross(z, x), c = Math.cos(roll), s = Math.sin(roll); return { X: x.map((v, i) => v * c + y[i] * s), Y: y.map((v, i) => y[i] * c - x[i] * s), Z: z }; };
export const wave = (t: number, period: number, off = 0) => Math.sin((t / period + off) * Math.PI * 2);

// Moons: distance, size, seconds for one orbit at normal speed, start angle. Drawn closer and larger than life so they stay in the picture.
const MOONS = [[2.62, 0.0072, 210, 0.86], [3.12, 0.0092, 268, 0.1], [3.62, 0.0135, 330, 0.62], [4.25, 0.0142, 410, 0.4], [5.05, 0.0185, 520, 0.985], [6.3, 0.05, 720, 0.545]];
const RATE = 0.15, DEEP = 0.045;
function scene(f: Frame) {
  const o = f.opts, v = String(o.view ?? "wide"), ar = f.w / f.h, z = Number(o.size ?? 0.5), wide = clamp(ar / 1.78, 0.45, 1.25), mx = f.x - 0.5, my = f.y - 0.5, sun = Number(o.light ?? 0.35), under = o.side === "dark", behind = v === "behind", low = v === "low", land = ar > 1.2;
  let lon = 12 * wave(f.t, 380) + mx * 7, lat = 17 + 5 * wave(f.t, 290, 0.1) + my * 6, dist = 15, rad = mix(0.2, 0.46, z) * Math.min(1, wide + 0.1), cx = land ? mix(0.2, 0.46, z) * wide : 0, cy = 0.01, roll = -0.2 + 0.02 * wave(f.t, 330), sl = 24 + 125 * sun, sb = under ? -19 : 19;
  if (behind) { lat = 15 + 0.7 * wave(f.t, 170) + my * 1.2; dist = 24; rad = mix(0.14, 0.32, z) * Math.min(1, wide + 0.1); cx = land ? mix(0.12, 0.34, z) * wide : 0; roll = 0.12; lon = 0.9 * wave(f.t, 230) + mx * 1.4; sl = 180 + mix(-2, 2, sun); sb = under ? 13.9 : -13.9; }
  const h = DEEP * (1 + 0.1 * wave(f.t, 97) + my * 0.35);
  if (low) {
    // Standing in the A ring, turned away from the planet so the ringlets run off to the horizon beside it.
    const ro = [0, h, 2.12], yaw = (land ? 37 : 24) + 1.5 * wave(f.t, 310) - mx * 7, tan = Math.tan((mix(31, 21, z) * Math.PI) / 180) / Math.min(1, wide + 0.25);
    return { ro, S: dir(90 + mix(-5, 185, sun), under ? -16 : 16), tan, cx: 0, cy: 0, roll: -0.05 + 0.012 * wave(f.t, 140) - mx * 0.02, Z: dir(90 - yaw, -3.2 - 1.2 * my).map((v) => v), behind, low, under, ar, h };
  }
  const Z = dir(lon + 90, lat), S = dir(90 - sl, sb), ro = Z.map((q) => q * dist), tan = Math.tan(Math.asin(1 / dist)) / (2 * rad);
  return { ro, S, tan, cx: cx - mx * 0.012, cy: cy - my * 0.012, roll, Z, behind, low, under, ar, h };
}
const OVER = HEAD + `uniform sampler2D uI;out vec4 o;void main(){o=texture(uI,uv);}`;
const make: Make = async (gl, first) => {
  floats(gl); let ice: Ice | null = first.view === "low" ? new Ice(gl) : null; const n3 = noise3(gl, 64, 4), p = prog(gl, FS), dev = prog(gl, DEVELOP), small = prog(gl, SMALL), over = prog(gl, OVER);
  const rp = (n: string, o = {}) => picture(gl, `/scenes/saturn/${n}`, o);
  const [map, lit, dark, tau, moons, turb, stars] = await Promise.all([rp("planet.avif", { repeat: true, srgb: true }), rp("ring-lit.png", { srgb: true }), rp("ring-dark.png", { srgb: true }), rp("ring-depth.png"), rp("moons.avif", { repeat: true }), picture(gl, "/scenes/jupiter/turb.avif", { repeat: true }), picture(gl, "/scenes/earth/stars.avif", { repeat: true })]);
  gl.bindTexture(gl.TEXTURE_2D, turb.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  let hdr: Target | null = null, bl: Target | null = null;
  return {
    draw(f) {
      const s = scene(f), b = basis(s.Z, s.roll), o = f.opts, sp = Number(o.speed ?? 0.5) * 2, F = unit([-s.Z[0], 0, -s.Z[2]]), R = cross(F, [0, 1, 0]);
      // How far the ice has slid by, in units of the camera's height over the rings: towards us and a little to the right.
      const go = [f.t * RATE * sp * 0.55, -f.t * RATE * sp], gw = [R[0] * go[0] + F[0] * go[1], R[2] * go[0] + F[2] * go[1]].map((v) => v % 1e3);
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); drop(gl, bl); hdr = target(gl, f.w, f.h); bl = target(gl, f.w / 4, f.h / 4, { mip: true }); }
      const cam = (q: Prog) => q.f("uX", b.X[0], b.X[1], b.X[2]).f("uY", b.Y[0], b.Y[1], b.Y[2]).f("uZ", b.Z[0], b.Z[1], b.Z[2]).f("uS", s.S[0], s.S[1], s.S[2]).f("uC", s.cx, s.cy).f("uAsp", s.ar).f("uTan", s.tan).f("uT", f.t).f("uPx", (2 * s.tan) / f.h).tex("uN3", 7, n3);
      cam(p.use()).tex("uMap", 0, map).tex("uLit", 1, lit).tex("uDark", 2, dark).tex("uTau", 3, tau).tex("uMoons", 4, moons).tex("uTurb", 5, turb).tex("uStars", 6, stars)
        .f("uRo", s.ro[0], s.ro[1], s.ro[2]).f("uGo", gw[0], gw[1]).f("uSpin", sp).f("uBack", s.behind ? 1 : 0.12).f("uNear", s.low ? s.h : 0).f("uGain", s.low ? 1.45 : 1).f("uStar", Number(o.stars ?? 0.6) * (s.behind ? 1.1 : s.low ? 0.9 : 1.6));
      MOONS.forEach(([a, r, P, k], i) => { const an = ((f.t * sp) / P + k) * Math.PI * 2; p.f(`uM[${i}]`, Math.cos(an) * a, Math.sin(an + i) * a * 0.004, -Math.sin(an) * a, o.moons === false ? 0 : r); });
      pass(gl, hdr);
      if (s.low) {
        ice ??= new Ice(gl); const rc = s.under ? [0.16, 0.145, 0.12] : [0.5, 0.46, 0.39];
        ice.draw(f, (q) => cam(q).f("uF", F[0], F[1], F[2]).f("uR", R[0], R[1], R[2]).f("uRing", rc[0], rc[1], rc[2]).f("uGo", go[0], go[1]).f("uSun", 1).f("uUnder", s.under ? -1 : 1).f("uRo", s.ro[0], s.ro[1], s.ro[2]).f("uNear", s.h).f("uMuch", Number(o.ice ?? 0.6)).tex("uLit", 1, lit).tex("uTau", 3, tau), { tan: s.tan, cx: s.cx, ar: s.ar, go });
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); over.use().tex("uI", 0, ice.out!.tex[0]); pass(gl, hdr); gl.disable(gl.BLEND);
      }
      small.use().tex("uI", 0, hdr.tex[0]); pass(gl, bl); mips(gl, bl!.tex[0]);
      dev.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, bl!.tex[0]).f("uGlow", s.behind ? 0.24 : 0.07).f("uPunch", 1.45).f("uExp", s.behind ? 1.3 : 1); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
