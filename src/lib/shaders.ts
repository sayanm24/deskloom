// Original procedural wallpapers. Each defines `vec3 scene(vec2 uv, vec2 p)`:
// uv is 0..1, p is centred and aspect-correct (y up).
export const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uPtr; uniform vec3 uAud; uniform sampler2D uBands;
out vec4 o;
#define TAU 6.2831853
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float stars(vec2 p,float sz){vec2 g=floor(p),f=fract(p)-.5;vec2 r=h22(g);float d=length(f-(r-.5)*.8);float t=.6+.4*sin(uTime*(1.+r.x*2.)+r.y*TAU);return smoothstep(sz*r.x,0.,d)*t*step(.72,r.y);}
`;
export const TAIL = `
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;vec3 c=scene(uv,p);c+=(h21(gl_FragCoord.xy+fract(uTime))-.5)/255.;o=vec4(c,1.);}`;

export const SHADERS: Record<string, string> = {
  blackhole: `
vec3 disk(vec3 p,vec3 d){float r=length(p.xz);if(r<1.7||r>6.5)return vec3(0);
 float a=atan(p.z,p.x);float w=uTime*2.2/pow(r,1.5);
 float n1=fbm(vec2(r*3.2,cos(a+w)*2.+7.)),n2=fbm(vec2(r*6.,sin(a+w)*3.+3.));
 float den=(n1*.8+n2*.7);den=pow(den,2.2)*2.6*smoothstep(1.7,2.3,r)*smoothstep(6.5,3.,r);
 float dop=1.+.65*dot(normalize(vec3(-p.z,0.,p.x)),d);
 vec3 c=mix(vec3(1.,.35,.09),vec3(1.,.83,.6),smoothstep(4.2,1.8,r));return c*den*pow(dop,2.4)*(1.+uAud.x*.5);}
vec3 scene(vec2 uv,vec2 p){
 vec2 m=(uPtr-.5)*vec2(.5,.22);
 vec3 ro=vec3(0.,1.15+m.y*2.,-11.);ro.xz*=rot(m.x+sin(uTime*.05)*.15);
 vec3 f=normalize(-ro),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);p*=rot(.22);
 vec3 d=normalize(f*1.35+(p.x-.12)*r+p.y*u);vec3 x=ro,v=d;vec3 col=vec3(0);float hit=0.;
 vec3 L=cross(x,v);float h2=dot(L,L);
 for(int i=0;i<110;i++){float r2=dot(x,x),rl=sqrt(r2);if(rl<1.){hit=1.;break;}if(rl>14.&&dot(x,v)>0.)break;
  float dt=clamp(rl*.13,.05,.55);vec3 a=-1.5*h2*x/(r2*r2*rl);vec3 nx=x+v*dt;v+=a*dt;
  if(x.y*nx.y<0.){float t=x.y/(x.y-nx.y);col+=disk(mix(x,nx,t),normalize(v))*.95;}
  x=nx;}
 if(hit<.5){vec3 n=normalize(v);vec2 s=vec2(atan(n.z,n.x),asin(clamp(n.y,-1.,1.)));
  col+=vec3(.8,.88,1.)*(stars(s*34.,.12)+stars(s*70.+9.,.14)*.6);
  float g=fbm(s*2.6+3.);col+=vec3(.05,.07,.17)*g*g*1.6+vec3(.16,.05,.1)*pow(fbm(s*3.7-5.),3.)*1.2;}
 col=1.-exp(-col*1.35);return pow(col,vec3(.88));}`,
  aurora: `
float ridge(float x,float s,float a){return a*(fbm(vec2(x*s,s*3.1))-.5)+a*.35*abs(fract(x*s*.7)-.5);}
vec3 scene(vec2 uv,vec2 p){
 vec2 m=(uPtr-.5);vec2 q=p;vec3 c=mix(vec3(.055,.12,.2),vec3(.012,.025,.075),smoothstep(-.25,.5,p.y));
 c+=vec3(.75,.85,1.)*(stars(p*30.+m,.1)+stars(p*62.+5.,.12)*.5)*smoothstep(-.1,.3,p.y);
 for(int i=0;i<3;i++){float k=float(i);float x=p.x*1.3+k*1.7+m.x*.12*(k+1.);
  float base=-.02+k*.085+.12*sin(x*1.4+uTime*.08+k)+.09*(fbm(vec2(x*1.6-uTime*.05,k+uTime*.03))-.5);
  float h=p.y-base;float ray=.55+.45*ns(vec2(x*26.+sin(uTime*.2+k)*2.,uTime*.35));ray*=.6+.4*ns(vec2(x*7.,uTime*.2+k));
  float b=smoothstep(-.11,.05,h)*exp(-max(h,0.)*(5.2-k*.8))*ray;
  vec3 g=mix(vec3(.12,.95,.55),vec3(.45,.25,.9),smoothstep(.02,.34,h));c+=g*b*(.62-.12*k)*(1.+uAud.x*.6);}
 for(int i=0;i<4;i++){float k=float(i);float y=-.17-k*.082+ridge(p.x+m.x*.03*(k+1.)+k*9.,1.7+k*.6,.3-k*.03);
  float s=smoothstep(.002,-.002,p.y-y);vec3 g=mix(vec3(.05,.13,.17),vec3(.008,.016,.035),k/3.);
  g+=vec3(.03,.11,.09)*smoothstep(-.12,0.,p.y-y)*(1.-k/4.);c=mix(c,g,s);}
 return c;}`,
  rainglass: `
vec3 city(vec2 p){vec3 c=mix(vec3(.035,.05,.12),vec3(.2,.1,.2),smoothstep(.45,-.45,p.y));
 for(int i=0;i<46;i++){float k=float(i);vec2 q=vec2(h11(k*1.7)*2.2-1.1,-.46+h11(k*3.1+4.)*.95*h11(k+9.));float r=.03+.075*h11(k*5.3);
  float d=length(p-q);vec3 g=h11(k*7.7)<.4?vec3(1.,.55,.2):h11(k*7.7)<.65?vec3(1.,.2,.28):h11(k*7.7)<.85?vec3(.25,.6,1.):vec3(1.,.9,.7);
  float tw=.75+.25*sin(uTime*(.4+h11(k)*.8)+k);c+=g*(smoothstep(r,r*.82,d)*.36+smoothstep(r*1.05,r*.9,d)*smoothstep(r*.75,r*.95,d)*.24)*tw;}
 return c;}
vec3 drops(vec2 p,float s,float t){vec2 a=vec2(6.,1.3)*s;vec2 g=p*a;float col=floor(g.x);g.y+=t*(.25+.35*h11(col+s))+h11(col*3.+s)*9.;
 vec2 id=floor(g),f=fract(g)-.5;vec2 r=h22(id+s);if(r.x<.2)return vec3(0);
 float y=t*.4+r.y*TAU;float sx=(r.x-.5)*.55+.07*sin(p.y*22.+r.y*9.);float sy=.36*-sin(y+sin(y+sin(y)*.5));
 vec2 e=(f-vec2(sx,sy))/a*vec2(1.,1.)*s*6.;float d=smoothstep(.34,.12,length(e)*1.45);
 float tr=smoothstep(.12,.0,abs(f.x-sx))*smoothstep(sy,sy+.05,f.y)*smoothstep(.5,sy,f.y);
 return vec3(e*d*-3.,max(d,tr*.6));}
vec3 scene(vec2 uv,vec2 p){float t=uTime*.8;vec3 a=drops(p,1.2,t),b=drops(p*1.13+3.1,2.1,t*1.15);
 vec2 g=p*36.;vec2 id=floor(g);vec2 r=h22(id);vec2 e=fract(g)-.5-(r-.5)*.6;float life=fract(t*.05+r.x);float s=smoothstep(.3*r.y+.03,.12*r.y,length(e))*step(.12,r.y)*smoothstep(0.,.1,life)*smoothstep(1.,.5,life);
 vec2 off=a.xy*.9+b.xy*.7+e*-.35*s;float m=clamp(a.z+b.z+s,0.,1.);vec2 q=p+(uPtr-.5)*.05;
 vec3 fog=city(q)*.8+vec3(.04,.05,.08);vec3 clr=city(q+off)*1.7+vec3(.03);
 vec3 c=mix(fog,clr,smoothstep(.05,.6,m));c+=vec3(.7,.8,1.)*(pow(clamp(-a.y-b.y,0.,1.),2.)*1.1+smoothstep(.3,.9,s)*max(0.,e.y)*.8);return c*(1.-.35*dot(p,p));}`,
  nightdrive: `
vec3 scene(vec2 uv,vec2 p){vec2 m=uPtr-.5;p.x+=m.x*.05;float hz=-.06+m.y*.015;vec3 c;
 float y=p.y-hz;
 if(y>0.){c=mix(vec3(.98,.42,.25),vec3(.36,.12,.38),smoothstep(0.,.22,y));c=mix(c,vec3(.05,.045,.17),smoothstep(.13,.55,y));
  vec2 s=vec2(p.x,y-.13);float d=length(s);float sun=smoothstep(.172,.168,d);float bars=smoothstep(-.02,.02,sin(y*95.-uTime*.5)*.5+.5-(.13-y)*4.6);
  c=mix(c,mix(vec3(1.,.36,.36),vec3(1.,.87,.48),smoothstep(0.,.3,y)),sun*mix(1.,bars,step(y,.15)));c+=vec3(1.,.4,.25)*.16*exp(-d*5.)*(1.+uAud.x);
  c+=vec3(.9,.85,1.)*stars(p*40.,.1)*smoothstep(.2,.45,y);
  float cl=fbm(vec2(p.x*2.+uTime*.01,y*13.));c=mix(c,vec3(.55,.18,.36),smoothstep(.52,.8,cl)*.55*smoothstep(.02,.1,y)*smoothstep(.36,.12,y)*(1.-sun*.6));
  for(int i=0;i<2;i++){float k=float(i);float x=p.x*(9.+k*6.)+k*31.+m.x*(k+1.)*.6;float id=floor(x);float ed=abs(fract(x)-.5);
   float b=(.03+.12*pow(h11(id+k*7.),2.))*smoothstep(.1,.5,abs((id+.5-k*31.)/(9.+k*6.)))*(1.35-k*.4);if(y<b&&ed<.46){vec2 w=vec2(fract(x)*6.,y*150.);float lit=step(.62,h21(floor(w)+id*3.))*step(.25,fract(w.x))*step(.35,fract(w.y));
    c=mix(vec3(.12,.05,.17),vec3(.05,.025,.1),k)+lit*mix(vec3(1.,.65,.35),vec3(.4,.8,1.),h11(id*2.))*.55*(k+.4);}}
 }else{float z=.11/(-y+.004);float x=p.x*z*2.1;float sp=uTime*2.6;vec3 rd=mix(vec3(.055,.035,.085),vec3(.33,.12,.19),exp(y*22.));
  float road=smoothstep(.62,.6,abs(x));float ln=smoothstep(.022,.012,abs(x))*step(.5,fract(z*.9+sp*.5));float eg=smoothstep(.03,.012,abs(abs(x)-.55));
  vec2 g=vec2(x*1.6,z*1.4+sp*.8);float gr=max(smoothstep(.06*z*.22+.03,0.,abs(fract(g.x)-.5)),smoothstep(.05*z*.3+.03,0.,abs(fract(g.y)-.5)));
  vec3 side=vec3(.07,.02,.1)+vec3(.95,.2,.5)*gr*.5*exp(y*3.)*smoothstep(16.,2.,z);
  c=mix(side,rd,road);c+=vec3(1.,.85,.6)*ln*road*.9*smoothstep(12.,1.,z)+vec3(.3,.8,1.)*eg*.6*smoothstep(14.,1.,z);
  c+=vec3(1.,.45,.3)*exp(-abs(p.x)*9.)*exp(y*7.)*.35*road;}
 return c;}`,
  warp: `
vec3 scene(vec2 uv,vec2 p){p-=(uPtr-.5)*.12;p*=rot(uTime*.012);float r=length(p),a=atan(p.y,p.x);vec3 c=vec3(.01,.014,.04);
 float n=fbm(p*2.2+vec2(uTime*.02,0.)),n2=fbm(p*3.1-vec2(0.,uTime*.03)+n);c+=vec3(.09,.12,.36)*pow(n2,2.)*1.5+vec3(.36,.11,.27)*pow(n,3.)*1.3;
 for(int i=0;i<5;i++){float k=float(i);float seg=70.+k*24.;float id=floor((a/TAU+.5)*seg);float h=h11(id+k*57.);float z=fract(h*7.+uTime*(.045+.05*h)*(1.+uAud.x*.5));
  float rr=z*z*1.35+.015;float w=(abs(fract((a/TAU+.5)*seg)-.5))*r*TAU/seg;float len=.004+z*z*.075;
  float s=smoothstep(.0009+.0022*z,0.,w)*smoothstep(len,0.,abs(r-rr))*smoothstep(0.,.25,z);c+=mix(vec3(.6,.75,1.),vec3(1.,.82,.68),h11(id*3.+k))*s*1.5;}
 c+=vec3(.35,.45,.9)*.06/(r*7.+.25);return c;}`,
  ink: `
vec3 scene(vec2 uv,vec2 p){float t=uTime*.045;vec2 m=(uPtr-.5)*.5;p*=1.5;vec2 q=vec2(fbm(p+t),fbm(p+vec2(5.2,1.3)-t));
 vec2 r=vec2(fbm(p+3.2*q+vec2(1.7,9.2)+t*1.6+m),fbm(p+3.2*q+vec2(8.3,2.8)-t*1.2));float f=fbm(p+3.4*r);
 vec3 c=mix(vec3(.02,.07,.13),vec3(.03,.33,.4),smoothstep(.2,.75,f));c=mix(c,vec3(.96,.46,.3),smoothstep(.45,.95,length(r)*f*1.35));
 c=mix(c,vec3(.98,.88,.72),smoothstep(.62,.95,f*q.y*2.3));c=mix(c,vec3(.02,.035,.1),smoothstep(.55,.25,r.x)*.75);
 float e=f-fbm(p+3.4*r+vec2(.02,.03));return c*(1.+e*4.)*(1.+uAud.x*.25);}`,
  pulse: `
vec3 scene(vec2 uv,vec2 p){p-=(uPtr-.5)*.05;float r=length(p),a=atan(p.x,p.y)/TAU;vec3 c=mix(vec3(.045,.03,.11),vec3(.012,.012,.04),smoothstep(0.,.9,r));
 float b=uAud.x;c+=vec3(.42,.13,.42)*.11*exp(-r*2.6)*(1.+b*3.);
 float s=abs(fract(a+.5)*2.-1.);float n=88.;float id=floor(s*n)/n;float v=texture(uBands,vec2(id*.92+.02,.5)).r;v=max(v,.05+.035*sin(id*30.+uTime*1.3)+.03*sin(id*11.-uTime));
 float R=.2+b*.018;float w=abs(fract(s*n)-.5)*r*TAU/(n*2.);float h=v*.21;
 float bar=smoothstep(.0028,.0016,w)*smoothstep(R,R+.003,r)*smoothstep(R+h+.004,R+h,r);vec3 g=mix(vec3(1.,.62,.28),vec3(.95,.25,.56),smoothstep(.2,.4,r));g=mix(g,vec3(.35,.6,1.),smoothstep(.55,1.,s));
 c+=g*bar*1.25+g*.02/(abs(r-R)+.022)*(.5+b);c=mix(c,vec3(.03,.022,.075),smoothstep(R-.006,R-.009,r));
 for(int i=0;i<3;i++){float k=float(i);float z=fract(uTime*.07+k/3.);c+=vec3(.5,.3,.8)*.1*(1.-z)*smoothstep(.004,0.,abs(r-R-.03-z*.75));}
 c+=vec3(.7,.75,1.)*stars(p*26.,.07)*smoothstep(R+.1,R+.35,r)*.7;return c;}`,
};

/** Picture + depth map + camera motion. */
export const SCENE = `#version 300 es
precision highp float;
uniform vec2 uRes,uPtr,uImgSize;uniform float uTime,uAmount,uFocus,uSpeed,uBeat,uShimmer,uFill;uniform int uMotion;uniform vec3 uAud;
uniform sampler2D uImg,uDepth;out vec4 o;
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;float ra=uRes.x/uRes.y,ia=uImgSize.x/uImgSize.y;
 vec2 s=ra>ia?vec2(1.,ia/ra):vec2(ra/ia,1.);if(uFill<.5){vec2 t=ra>ia?vec2(ra/ia,1.):vec2(1.,ia/ra);s=t;}if(uFill>1.5)s=vec2(1.);
 vec2 fit=s;float t=uTime*uSpeed;vec2 cam=(uPtr-.5)*vec2(1.6,1.);float zoom=1.;
 if(uMotion==1)cam+=vec2(sin(t*.45)*.55,sin(t*.31)*.12);
 if(uMotion==2)cam+=vec2(cos(t*.5),sin(t*.5))*.45;
 if(uMotion==3)zoom-=.035*(.5-.5*cos(t*.4));
 if(uMotion==4){cam.x+=sin(t*.16)*.9;zoom-=.02*(.5-.5*cos(t*.23));}
 zoom-=uAud.x*uBeat*.05;vec2 off=cam*uAmount*.075;float edge=1.-abs(uAmount)*.075;
 vec2 p=(uv-.5)*fit*zoom*edge+.5;vec2 q=p;
 if(uAmount>.001){float prev=1.,pd=0.;for(int i=0;i<=28;i++){float l=1.-float(i)/28.;vec2 c=p-off*(l-uFocus);float d=textureLod(uDepth,c,0.).r;
   if(d>=l){float a=d-l,b=prev-pd;float k=clamp(b/(a+b+1e-4),0.,1.);q=mix(p-off*(prev-uFocus),c,k);break;}prev=l;pd=d;q=c;}}
 float dep=textureLod(uDepth,q,0.).r;
 if(uShimmer>0.){float w=(1.-dep)*uShimmer;q+=vec2(sin(q.y*70.+t*2.1)+sin(q.y*31.-t*1.3),cos(q.x*42.+t*1.7))*.0011*w;}
 vec3 c=texture(uImg,q).rgb;c*=1.+uAud.x*uBeat*.4*(1.-dep*.5);
 if(uFill<.5&&(q.x<0.||q.y<0.||q.x>1.||q.y>1.))c=vec3(0.);o=vec4(c,1.);}`;

/** Particles are a pure function of time, so they loop forever and cost almost nothing on the CPU. */
export const PV = `#version 300 es
precision highp float;uniform vec2 uRes,uPtr;uniform float uTime,uSpeed;uniform highp int uKind;out vec4 v;out float vk;
float h(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
void main(){float i=float(gl_VertexID);float a=h(i+1.),b=h(i*1.7+3.),c=h(i*2.3+7.),z=.35+.65*h(i*3.1+11.);float t=uTime*uSpeed;vec2 p;float s,al=1.,r=0.;
 if(uKind==1){float y=fract(b-t*(.035+.05*z));p=vec2(a+.03*sin(t*.7+c*6.28),y);s=.009*z;al=.85*z;}
 else if(uKind==2){float y=fract(b-t*(.9+.5*z));p=vec2(a+(y-.5)*.06,y);s=.075*z;al=.32*z;}
 else if(uKind==3){float y=fract(b-t*(.03+.035*z));p=vec2(fract(a+t*.018+.05*sin(t*.6+c*6.28)),y);s=.021*z;r=t*(1.+c)+c*6.28;al=.9;}
 else if(uKind==4){float y=fract(b+t*(.05+.09*z));p=vec2(a+.035*sin(t*1.3+c*6.28+y*7.),y);s=.0065*z*(1.-y*.5);al=(1.-y)*(.6+.4*sin(t*7.+c*40.));}
 else if(uKind==5){p=vec2(a+.07*sin(t*.23+c*6.28)+.03*sin(t*.61+b*9.),.08+b*.6+.06*cos(t*.29+c*9.));s=.017*z;al=pow(max(0.,sin(t*(.5+c*.6)+a*30.)),2.);}
 else if(uKind==6){p=vec2(fract(a+t*.008*z+.02*sin(t*.3+c*6.28)),fract(b+t*.006*(c-.4)));s=.0055*z;al=.4*z*(.6+.4*sin(t*.8+c*20.));}
 else{float y=fract(b+t*(.02+.05*z));p=vec2(a+.02*sin(t*1.1+c*6.28+y*9.),y);s=.017*z;al=.5*smoothstep(1.,.85,y);}
 p+=(uPtr-.5)*.05*z;p=p*1.12-.06;gl_Position=vec4(p*2.-1.,0.,1.);gl_PointSize=max(1.5,s*uRes.y);v=vec4(c,al,r,z);vk=z;}`;
export const PF = `#version 300 es
precision highp float;uniform highp int uKind;in vec4 v;in float vk;out vec4 o;
void main(){vec2 q=gl_PointCoord-.5;float c=cos(v.z),s=sin(v.z);vec2 r=mat2(c,-s,s,c)*q;float d=length(q),a=0.;vec3 k=vec3(1.);
 if(uKind==1)a=smoothstep(.5,.12,d);
 else if(uKind==2){a=smoothstep(.02,.0,abs(q.x-q.y*-.08))*smoothstep(.5,.1,abs(q.y));k=vec3(.8,.88,1.);}
 else if(uKind==3){r.y*=1.+.9*abs(sin(v.z*.7));float e=length(r*vec2(1.25,2.));a=smoothstep(.5,.44,e)*smoothstep(-.02,.05,.42-r.x-abs(r.y)*.3);k=mix(vec3(1.,.72,.8),vec3(1.,.88,.91),v.x)*(.82+.3*r.x+.2*v.x);}
 else if(uKind==4){a=smoothstep(.5,0.,d);k=mix(vec3(1.,.4,.1),vec3(1.,.8,.4),a);}
 else if(uKind==5){a=pow(smoothstep(.5,0.,d),2.4)*.9;k=mix(vec3(.75,1.,.35),vec3(1.,1.,.8),smoothstep(.12,0.,d));}
 else if(uKind==6){a=smoothstep(.5,.1,d);k=vec3(1.,.95,.85);}
 else{a=smoothstep(.5,.47,d)*(.12+.88*smoothstep(.32,.48,d))+smoothstep(.09,.03,length(q-vec2(-.17,-.18)))*.9;k=vec3(.82,.93,1.);}
 a*=v.y;o=vec4(k*a,(uKind==4||uKind==5)?0.:a);}`;
export const PARTICLE_ID: Record<string, number> = { snow: 1, rain: 2, petals: 3, embers: 4, fireflies: 5, dust: 6, bubbles: 7 };
export const MOTION_ID: Record<string, number> = { none: 0, sway: 1, orbit: 2, breathe: 3, drift: 4 };
