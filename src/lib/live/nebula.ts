// Star nursery. Pillars and cliffs of dust in glowing gas, lit from above and behind by young stars.
// The world never repeats: it is built one thin slice at a time ahead of the camera (shape first, then the light that gets
// through to every point) and kept in a 3D ring, so each frame only has to march through it and add the fine detail.
import { drop, FILM, floats, HEAD, mips, mix, noise3, norm, pass, prog, target, wrap, type GL, type Make, type Prog, type Target } from "./core";

// The ring: NX slices along the flight, each NZ deep and NY tall, in cells of DX, DZ and DY.
const NX = 384, NY = 128, NZ = 176, DX = 0.08, DY = 0.0625, DZ = 0.075, FRONT = -2.2, ELEV = 0.74, STARS = 7500; // ELEV: height of the light, radians
const BANDS = [[6.2, -4.4], [4.3, -6.8], [3.3, -10.2]]; // rows of pillars: spacing, depth
const SHAPE = HEAD + `uniform sampler3D uN3;uniform vec4 uF,uC,uG;uniform float uPil;out vec4 o;
// lod: nothing finer than the slices can hold
float N(float x,vec2 q,float s,float k){return textureLod(uN3,vec3(x,q*s+k),s>.3?1.6:0.).a-.5;}
float smx(float a,float b,float k){float h=clamp(.5+.5*(a-b)/k,0.,1.);return mix(b,a,h)+k*h*(1.-h);}
void main(){float y=uv.y*${NY * DY}.,z=${FRONT}-uv.x*${(NZ * DZ).toFixed(3)};vec2 q=vec2(y,z);
 vec3 w=vec3(N(uF.x,q,.11,0.),N(uF.x+.3,q,.11,.33),N(uF.x+.6,q,.11,.67)),v=vec3(N(uF.y,q,.37,.1),N(uF.y+.4,q,.37,.5),N(uF.y+.7,q,.37,.8));
 vec3 p=vec3(0.,q)+w*vec3(3.2,1.5,3.2)+v*vec3(1.1,.5,1.1);
 // ground: a near ridge, a valley, and a wall of cliffs at the back
 float far=smoothstep(-8.,-13.5,p.z),near=smoothstep(-4.8,-2.6,p.z);float r1=textureLod(uN3,vec3(uG.x,.15,p.z*.05),0.).a-.5,r2=1.-abs(textureLod(uN3,vec3(uG.y,.65,p.z*.13),0.).a-.5)*4.;
 float H=-.5+near*(1.1+3.4*r1)+far*(1.7+6.*r1+1.1*r2)+.6*r2;float m=(H-p.y)*.85;
 for(int b=0;b<3;b++){vec3 B=b==0?vec3(${BANDS[0].map((v) => v.toFixed(2))},uC.x):b==1?vec3(${BANDS[1].map((v) => v.toFixed(2))},uC.y):vec3(${BANDS[2].map((v) => v.toFixed(2))},uC.z);float c0=floor(B.z),f0=fract(B.z);
  for(int k=-1;k<2;k++){float id=c0+float(k);vec2 h=h22(vec2(id,float(b)*7.+3.)),g=h22(vec2(id+.5,float(b)*7.+5.));if(g.y>uPil)continue;
   float top=mix(3.3,6.6,h.y*h.y)+float(b)*.35,rad=mix(.3,.72,g.x)*(b==0?.85:1.1);float dx=(f0-float(k)-.5-(h.x-.5)*.5)*B.x+p.x;float up=p.y/top;
   dx+=(g.x-.5)*.9*(1.-up)*(1.-up)*2.;float dz=p.z-(B.y+(h.y-.5)*1.4)+(p.y-2.)*.18;
   float R=rad*(.62+.85*pow(sat(1.-up),1.6)+.42*exp(-pow((up-.86)*6.,2.)));float cap=smoothstep(1.06,.9,up);float s=(R*sqrt(cap)-length(vec2(dx,dz*.9)))*1.5;s=min(s,(top-p.y)*1.6);
   // a thinner finger beside it
   float d2=dx-(g.y>.4?.9:-.9)*rad*1.9,t2=top*mix(.5,.78,h.x);float s2=(rad*.42*(1.+1.4*pow(sat(1.-p.y/t2),1.4))-length(vec2(d2,dz)))*1.5;s2=min(s2,(t2-p.y)*1.6);m=smx(m,smx(s,s2,.12),.22);}}
 float n1=textureLod(uN3,vec3(uF.z,q*vec2(.55,1.1)),2.7).a-.5,n2=abs(textureLod(uN3,vec3(uF.w,q*vec2(.8,1.3)+.3),2.9).a-.5);
 m+=n1*.95-n2*.75+.08+v.x*.45;o=vec4(m,0.,0.,1.);}`;
// How much starlight, and how much soft light from the front, reaches each point of a slice.
const LIGHT = HEAD + `uniform sampler2D uM;uniform vec2 uD1,uD2;out vec4 o;const vec2 S=vec2(${(NZ * DZ).toFixed(3)},${NY * DY}.);
float go(vec2 d,float len,float k){float s=0.,a=0.;for(int i=0;i<30;i++){float n=len*pow((float(i)+1.)/30.,1.7),m=(s+n)*.5;vec2 q=uv+d*m/S;if(q.y>1.||q.x<0.)break;a+=clamp(textureLod(uM,q,0.).r*1.6,0.,1.)*(n-s);s=n;}return exp(-a*k);}
void main(){float m=textureLod(uM,uv,0.).r;float low=uv.y*8.;o=vec4(m,go(uD1,7.,3.4)*(.04+.96*smoothstep(.2,4.6,low)),go(uD2,2.6,1.7)*(.3+.7*smoothstep(0.,4.,low)),1.);}`;

const CAM = `uniform float uAsp,uTan,uCamY;uniform mat3 uR;vec3 ray(vec2 v){return normalize(uR*vec3((v.x*2.-1.)*uTan*uAsp,(v.y*2.-1.)*uTan,-1.));}`;
const VOL = HEAD + CAM + `uniform sampler3D uN3,uVol;uniform vec4 uO1,uO2;uniform vec3 uL,uRimA,uRimB,uDust,uFill,uGasA,uGasB,uGasC;uniform vec2 uJit;uniform float uAt,uT,uDens,uFrame,uRays,uGlow,uPix;layout(location=0)out vec4 o;layout(location=1)out vec4 od;
vec4 vol(vec3 p){return textureLod(uVol,vec3((${FRONT}-p.z)/${(NZ * DZ).toFixed(3)},p.y/${NY * DY}.,uAt+p.x/${(NX * DX).toFixed(3)}),0.);}
// fine structure: streaks pulled out along the light, breaking into threads
vec3 along(vec3 p){return vec3(p.x,(p.y*.8+p.z*.35)*.55,p.z*.8-p.y*.35);}
vec3 bend(vec3 q){return textureLod(uN3,q*.83+vec3(uO1.x,-uT*.010,0.),0.).xyw;}
float mid(vec3 q,vec3 a,float lod){return textureLod(uN3,q*2.9+vec3(uO1.y,-uT*.026,.3)+(a.zxy-.5)*.5,lod).a;}
float tip(vec3 q,float b,float lod){return textureLod(uN3,q*9.7+vec3(uO1.z,-uT*.07,.6)+(b-.5)*.6,lod+1.7).a;}
float cutb(vec3 a,float b){return (a.x-.62)*.8-abs(b-.5)*1.15+.09;}float cutc(float c){return .017-abs(c-.5)*.25;}
void main(){vec3 d=ray(uv+uJit);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFrame,vec2(.06711056,.00583715)))),T=1.,ds=0.,dw=0.;vec3 L=vec3(0.),ro=vec3(0.,uCamY,0.);
 float t=2.3/-d.z,end=15.2/-d.z;t+=t*.03*j;float mu=dot(d,uL);
 for(int i=0;i<130;i++){if(t>end||T<.016)break;vec3 p=ro+d*t;vec4 v=vol(p);v.r=max(v.r,.1-p.y*1.2);v.gb*=.03+.97*smoothstep(.1,2.8,p.y);if(p.y>7.9){v.r=-1.;v.g=1.;}
  float fade=smoothstep(2.2,3.2,-p.z);float m=v.r-(1.-fade)*1.5;float lod=max(0.,log2(t*uPix*2.9*128.));
  float st=clamp(-m*.42,t*.0036,t*.035);float e=0.,fb=0.;vec3 q=along(p),fa=vec3(0.);if(m>-.42){fa=bend(q);fb=mid(q,fa,lod);float f=m+cutb(fa,fb);if(f>-.03)e=clamp((f+cutc(tip(q,fb,lod)))*5.,0.,1.);e*=e*(3.-2.*e);}else st=max(st,t*.02);
  // glowing gas: thin everywhere, thicker where it boils off a lit surface
  float g=textureLod(uN3,p*vec3(.13,.09,.13)+vec3(uO2.x,-uT*.0015,.1),0.).a,g2=textureLod(uN3,p*vec3(.57,.38,.57)+vec3(uO2.y,-uT*.006,.5),0.).a;float th=pow(sat(g*.8+g2*.55-.38),2.)*2.4;float skin=0.;if(m>-1.3){vec3 k=vec3(p.x,p.y*.72+p.z*.5,p.z*.72-p.y*.5)*vec3(1.7,.42,1.7)+vec3(uO2.z,-uT*.02,.2);float h=textureLod(uN3,k+(g2-.5)*.25,0.).a;skin=exp(min(m,0.)*3.)*smoothstep(.34,.60,g2+.06)*(.35+3.2*exp(-abs(h-.5)*13.))*.9;}
  float lit=mix(.7,v.g*v.g*1.2,uRays);vec3 gc=mix(mix(uGasB,uGasC,sat(g2*3.-1.1)),uGasA,smoothstep(1.,5.8,p.y+(g-.5)*5.));L+=T*(gc*th*.32+mix(uRimB,uGasC,.45)*skin*1.3)*lit*st*uGlow*fade;
  if(e>.002){vec3 lq=along(uL),qa=q+lq*.055;vec4 va=vol(p+uL*.055),vb=vol(p+uL*.18);float ba=mid(qa,fa,lod+.3);
   float s0=clamp((mix(v.r,va.r,.24)+cutb(fa,mix(fb,ba,.24))+cutc(tip(q+lq*.013,fb,lod)))*5.,0.,1.),s1=clamp((va.r+cutb(fa,ba)+cutc(tip(qa,ba,lod+.3)))*3.4,0.,1.),s2=clamp((vb.r+cutb(fa,mid(q+lq*.18,fa,lod+1.)))*1.55,0.,1.);
   float ion=vb.g*exp(-(s0*1.1+s1*1.7+s2*2.7));vec3 f=vec3(.03,.05,.055);float s3=clamp((vol(p+f).r+cutb(fa,mid(q+along(f),fa,lod+.5)))*1.55,0.,1.);
   vec3 k=vec3(p.x,p.y*.72+p.z*.5,p.z*.72-p.y*.5)*vec3(1.,.4,1.)*19.+vec3(uO1.w,-uT*.09,0.);float h=textureLod(uN3,k+(g2-.5)*2.,lod+2.7).a;ion*=.5+2.*exp(-abs(h-.5)*14.);vec3 c=mix(uRimB,uRimA,sat(ion*1.7))*ion*(.75+2.3*pow(1.-e,2.))+uDust*v.b*(.2+1.7*sat(e-s3+.12))+uFill*(.25+v.b*sat(1.3-e*.6));
   float s=1.-exp(-e*st*30.*uDens);L+=T*s*c;ds+=T*s*t;dw+=T*s;T*=1.-s;}
  t+=st*(.75+.5*fract(j+float(i)*.754));}
 if(T<.015){L/=1.-T;T=0.;}float dist=dw>.05?ds/dw:end;vec4 n=vec4(L,T);
 o=vec4(L,T);od=vec4(dist);}`;
// Each frame is marched at reduced size with a slightly shifted grid; the samples are collected here at full size, following the camera.
const KEEP = HEAD + CAM + `uniform sampler2D uCur,uCurZ,uOld,uOldW;uniform mat3 uPrev;uniform vec3 uMove;uniform vec2 uJit;uniform float uMax,uClamp;layout(location=0)out vec4 o;layout(location=1)out vec4 od;
vec4 cr(sampler2D s,vec2 u){vec2 z=vec2(textureSize(s,0)),p=u*z,c=floor(p-.5)+.5,f=p-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d,q=(c+d/m)/z,l=(c-1.)/z,h=(c+2.)/z;
 vec4 r=(textureLod(s,vec2(q.x,l.y),0.)*m.x*a.y+textureLod(s,vec2(l.x,q.y),0.)*a.x*m.y+textureLod(s,q,0.)*m.x*m.y+textureLod(s,vec2(h.x,q.y),0.)*e.x*m.y+textureLod(s,vec2(q.x,h.y),0.)*m.x*e.y);return max(r/(m.x*a.y+a.x*m.y+m.x*m.y+e.x*m.y+m.x*e.y),0.);}
void main(){ivec2 sz=textureSize(uCur,0);vec2 q=(uv-uJit)*vec2(sz)-.5;ivec2 i=ivec2(floor(q+.5));float k=float(textureSize(uOld,0).x)/float(sz.x);vec2 df=(q-vec2(i))*k;float w=exp(-dot(df,df)*1.1)+.02;
 vec4 m=vec4(0.),v=vec4(0.);float z=1e9;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 e=clamp(i+ivec2(x,y),ivec2(0),sz-1);vec4 c=texelFetch(uCur,e,0);m+=c;v+=c*c;z=min(z,texelFetch(uCurZ,e,0).r);}m/=9.;v=sqrt(max(v/9.-m*m,0.));
 vec4 c=mix(textureLod(uCur,(q+.5)/vec2(sz),0.),texelFetch(uCur,clamp(i,ivec2(0),sz-1),0),sat(w));vec3 d=ray(uv),e=(d*z+uMove)*uPrev;float ez=max(-e.z,1e-3);vec2 pv=vec2(e.x/(ez*uTan*uAsp),e.y/(ez*uTan))*.5+.5;float in1=step(0.,pv.x)*step(pv.x,1.)*step(0.,pv.y)*step(pv.y,1.);
 vec4 h=cr(uOld,pv);float W=textureLod(uOldW,pv,0.).g*in1;vec4 lo=m-v*1.5-.002,hi=m+v*1.5+.002,hc=clamp(h,lo,hi);float off=length((h-hc)/(v+.02));h=mix(h,hc,uClamp);W*=mix(1.,exp(-off*.6),uClamp);
 o=(h*W+c*w)/(W+w);od=vec4(z,min(W+w,uMax),0.,1.);}`;
// What lies far behind: folds of gas in three depths, cut by dark lanes.
const BACK = HEAD + CAM + `uniform sampler3D uN3;uniform vec4 uO3;uniform float uT,uGlow;uniform vec3 uGasA,uGasB,uGasC,uRimA;out vec4 o;
float N(vec3 k){return textureLod(uN3,k,0.).a-.5;}
// one fold of gas: x how thick it is, y bright threads in it, z dust in front of it
vec3 fold(vec2 q,float s,float ox,float z){vec3 k=vec3(q.x*s+ox,q.y*s,z+uT*.0006);vec2 w=vec2(N(k*.6+.5),N(k*.6+.8));k.xy+=w*.3;vec2 v=vec2(N(k*2.1+.1),N(k*2.1+.6));k.xy+=v*.10;
 float a=N(k),b=N(k*2.7+.2),c=N(k*7.3+.7),e=textureLod(uN3,k*19.3+.4,0.).a-.5,g=textureLod(uN3,k*47.+.1,1.).a-.5;float f=a+b*.5+c*.26+e*.14+g*.07;
 float r=exp(-abs(b+c*.35+e*.15)*16.)*.6+exp(-abs(a*.8+b*.3+c*.25+e*.12+.02)*22.);
 float l=N(k*1.7+.35)+N(k*4.6+.15)*.5+c*.35+e*.2;return vec3(f,r,l);}
void main(){vec3 d=ray(uv);vec2 q=d.xy/-d.z;vec3 c=vec3(0.);float cut=1.;
 for(int i=0;i<3;i++){float ox=i==0?uO3.x:i==1?uO3.y:uO3.z;vec3 f=fold(q,i==0?.36:i==1?.27:.2,ox,.2+float(i)*.27);
  float h=q.y+f.x*.55+(float(i)-1.)*.08;vec3 g=mix(mix(uGasB,uGasC,smoothstep(-.22,.02,h)),uGasA,smoothstep(-.06,.2,h));
  float glow=exp(-pow(max(h-.02,0.)/.30,1.2))*.95+.045;float body=smoothstep(-.30,.38,f.x);body=pow(body,2.6)*1.25;float dust=smoothstep(.04,.24,f.z+.10*(1.-glow));
  c*=mix(vec3(1.),vec3(.34,.22,.15),dust*.8);c+=g*(body*1.35+f.y*(.14+.75*body))*glow*(1.-.72*dust)*.62;c+=uRimA*f.y*f.y*body*glow*.10*(1.-dust);cut*=1.-.75*dust;}
 o=vec4(c*uGlow*6.,cut);}`;
const STARV = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;` + CAM + `uniform float uPx,uShow,uGo,uCount;uniform sampler2D uV,uZ;out vec3 c;flat out float big;out float R;out vec2 at;
uvec3 pc(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}vec3 h3(int a,int b,int k){return vec3(pc(uvec3(a,b+4096,k))>>8u)/16777216.;}
void main(){int id=gl_VertexID;float u=float(id)/uCount;vec3 h=h3(id,0,1);
 // each star waits in a lane as wide as the view; when it slides out it comes back as a different star
  float z=mix(9.,70.,pow(h.x,.6)),wide=z*uTan*uAsp*2.5;float x=h.y*wide-uGo;float n=floor(x/wide);x-=(n+.5)*wide;vec3 a=h3(id,int(mod(-n,4096.)),2),b=h3(id,int(mod(-n,4096.)),3);
  vec3 p=vec3(x,0.,-z);p.y=(a.x*2.-1.)*z*uTan*1.25+z*.03;float L=pow(b.x+.0016,-1.0)*.026;
  float cl=step(u,.07);if(cl>.5){p.y=z*uTan*(.52+.36*(a.x+a.y-1.));float g=floor(h.z*3.);p.x=x*.35+(g-1.)*wide*.3;L*=2.2;}
  c=b.y<.22?vec3(1.,.55,.3):b.y<.45?vec3(1.,.8,.58):b.y<.7?vec3(1.,.95,.9):vec3(.62,.77,1.);if(cl>.5)c=vec3(.66,.8,1.);
  L*=uShow;big=L>1.1?min(L,16.):0.;R=uPx*(big>0.?min(24.+L*8.,190.):9.);c*=min(L,16.);
  vec3 e=p*uR;vec2 q=vec2(e.x/(uTan*uAsp),e.y/uTan)/max(-e.z,1e-3);at=q*.5+.5;gl_Position=vec4(q,0.,1.);if(e.z>-.1)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=R;
  float T=textureLod(uV,at,0.).a,Z=textureLod(uZ,at,0.).r;c*=z<Z?1.:T*T*.85+T*.15;}`;
const STARF = `#version 300 es
precision highp float;in vec3 c;flat in float big;in float R;uniform float uPx;out vec4 o;
float ry(vec2 p,float w,float l){return exp(-abs(p.y)/w)*exp(-abs(p.x)/l)+exp(-abs(p.x)/w)*exp(-abs(p.y)/l);}
void main(){vec2 q=(gl_PointCoord-.5)*R/uPx;float r=length(q),f;vec3 k=c;if(big<=0.)f=exp(-r*r/.95)+.02*exp(-r*.9);else{float s=.8+.13*min(big,8.);f=exp(-r*r/(2.*s*s))*1.3+.03/(1.+r*r*.35);vec2 z=mat2(.94,.34,-.34,.94)*q;f+=ry(z,.55,2.+big*1.15)*.13;k=mix(c,vec3(dot(c,vec3(.33))),.6*exp(-r*r/(3.*s*s)));f*=smoothstep(.5,.28,length(gl_PointCoord-.5));}o=vec4(k*f,1.);}`;
// Young stars still wrapped in dust, each blowing two thin jets out of the pillar it sits in.
const JETV = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;` + CAM + `uniform sampler3D uVol;uniform float uAt,uPx,uH,uCell,uFr;out float R,z,sc;flat out vec4 h;
float h1(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
void main(){float id=float(gl_VertexID)-4.,c=uCell+id;h=vec4(h1(vec2(c,1.)),h1(vec2(c,2.)),h1(vec2(c,3.)),h1(vec2(c,4.)));vec3 best=vec3(0.,-9.,-9.);
 for(int i=0;i<10;i++){float x=(id-uFr+.15+.7*h1(vec2(c,20.+float(i))))*3.4,zz=-mix(3.6,9.,h1(vec2(c,40.+float(i))));for(int k=0;k<40;k++){float y=6.4-float(k)*.12;if(textureLod(uVol,vec3((${FRONT}-zz)/${(NZ * DZ).toFixed(3)},y/${NY * DY}.,uAt+x/${(NX * DX).toFixed(3)}),0.).r>.12){if(y>best.y)best=vec3(x,y,zz);break;}}}
 best.y+=.05;vec3 e=(best-vec3(0.,uCamY,0.))*uR;z=length(best-vec3(0.,uCamY,0.));sc=uH/(2.*uTan*-e.z);R=min(sc*mix(1.3,2.3,h.y),900.);gl_Position=vec4(e.x/(-e.z*uTan*uAsp),e.y/(-e.z*uTan),0.,1.);if(best.y<2.6||h.x>.62)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=R;}`;
const JETF = `#version 300 es
precision highp float;precision highp sampler2D;precision highp sampler3D;in float R,z,sc;flat in vec4 h;uniform sampler2D uV,uZ;uniform sampler3D uN3;uniform float uT,uPx;uniform vec2 uRes;uniform vec3 uRimA,uRimB;out vec4 o;
void main(){vec2 q=(gl_PointCoord-.5)*2.;q.y=-q.y;vec2 u=gl_FragCoord.xy/uRes;float a=(h.z-.5)*1.3,l=R*.5;vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*q;float s=sign(p.x),x=abs(p.x)/mix(.86,.6,step(0.,s)*h.w),y=p.y*l/uPx;
 y+=sin(x*7.+h.x*40.)*x*1.6;float k=textureLod(uN3,vec3(x*1.7-uT*.012*(1.+.3*s)+h.w*5.,h.x,.5),0.).a;float kn=smoothstep(.48,.66,k);float w=.7+x*1.2+kn*.8;
 float j=exp(-y*y/(w*w))*(.22+1.5*kn)*smoothstep(1.,.9,x)*exp(-x*1.3)*smoothstep(.0,.05,x);float b=exp(-pow((x-.95+y*y*uPx/l*.09)*l/uPx*.45,2.))*exp(-y*y/26.)*.5;
 float r=length(q)*l/uPx;float star=exp(-r*r/2.4)*2.2+.05*exp(-r/7.)+.35/(1.+r*r*.6)*smoothstep(30.,0.,r);vec3 c=mix(uRimB,uRimA,.35+.65*exp(-x*2.5))*(j+b)*1.1+vec3(1.,.62,.34)*star*.8;
 float T=textureLod(uV,u,0.).a,Z=textureLod(uZ,u,0.).r;c*=mix(T,1.,smoothstep(.35,-.15,z-Z))*smoothstep(1.,.86,length(q));o=vec4(c,1.);}`;
// Light streaming between the towers, gathered towards the point the light comes from.
const RAYS = HEAD + `uniform sampler2D uV,uBk;uniform vec2 uSun;out vec4 o;void main(){vec2 d=(uSun-uv)*vec2(.72,.62);float s=0.,w=0.,j=h12(gl_FragCoord.xy)*.6;for(int i=0;i<36;i++){float f=(float(i)+j)/36.;vec2 q=uv+d*f*.8;if(q.y>1.)break;float k=exp(-f*1.6);float a=textureLod(uV,q,0.).a;s+=k*a;w+=k;}float m=max(s/max(w,.01)-.3,0.)*1.4;o=vec4(m*m*(1.-textureLod(uV,uv,0.).a*.8),0.,0.,1.);}`;
const JOIN = HEAD + `uniform sampler2D uV,uBk,uRy;uniform vec3 uRayC;out vec4 o;void main(){vec4 v=texture(uV,uv);vec2 z=1./vec2(textureSize(uV,0));vec4 n=(texture(uV,uv+vec2(z.x,0.))+texture(uV,uv-vec2(z.x,0.))+texture(uV,uv+vec2(0.,z.y))+texture(uV,uv-vec2(0.,z.y)))*.25;v=max(v+clamp((v-n)*.7,-v*.35-.004,v*.35+.004),0.);v.a=min(v.a,1.);vec3 T=pow(vec3(max(v.a,1e-4)),vec3(.78,1.,1.3));if(v.a<.0005)T=vec3(0.);vec2 t=1./vec2(textureSize(uRy,0));float r=0.;for(int i=0;i<4;i++)r+=texture(uRy,uv+t*(vec2(i&1,i>>1)-.5)*1.4).r*.25;o=vec4(texture(uBk,uv).rgb*T+v.rgb+uRayC*r*smoothstep(-.1,.9,uv.y),1.);}`;
const COPY = HEAD + `uniform sampler2D uI;out vec4 o;void main(){o=vec4(min(texture(uI,uv).rgb,vec3(10.)),1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;uniform float uExp;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb+(textureLod(uB,uv,.8).rgb*.45+textureLod(uB,uv,2.4).rgb*.33+textureLod(uB,uv,4.2).rgb*.22)*.09;vec2 e=uv-.5;c*=uExp*(1.-.5*dot(e,e));o=vec4(grain(film(c,1.75),gl_FragCoord.xy),1.);}`;

type C3 = [number, number, number];
/** a: high thin gas, b: gas low down, c: between them, rim and edge: lit skin of the dust, dust: its own colour, fill: soft light in the shadows. */
const LOOK: Record<string, { a: C3; b: C3; c: C3; rim: C3; edge: C3; dust: C3; fill: C3 }> = {
  hubble: { a: [0.06, 0.34, 0.46], b: [0.72, 0.3, 0.09], c: [0.5, 0.13, 0.24], rim: [1, 0.8, 0.56], edge: [0.85, 0.3, 0.1], dust: [0.05, 0.028, 0.018], fill: [0.002, 0.006, 0.009] },
  red: { a: [0.26, 0.07, 0.1], b: [0.6, 0.24, 0.13], c: [0.56, 0.13, 0.2], rim: [1, 0.79, 0.6], edge: [0.72, 0.24, 0.12], dust: [0.032, 0.02, 0.014], fill: [0.004, 0.005, 0.011] },
  webb: { a: [0.07, 0.16, 0.42], b: [0.9, 0.4, 0.12], c: [0.36, 0.24, 0.42], rim: [1, 0.74, 0.44], edge: [0.92, 0.34, 0.08], dust: [0.06, 0.026, 0.014], fill: [0.003, 0.005, 0.011] },
  violet: { a: [0.2, 0.11, 0.5], b: [0.12, 0.4, 0.6], c: [0.62, 0.12, 0.5], rim: [0.86, 0.8, 1], edge: [0.6, 0.18, 0.62], dust: [0.028, 0.02, 0.05], fill: [0.005, 0.004, 0.012] },
};
const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
/** The ring of slices round the camera. */
function world(gl: GL, n3: ReturnType<typeof noise3>) {
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, NZ, NY, NX); wrap(gl, gl.TEXTURE_3D, gl.CLAMP_TO_EDGE, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  const shape = prog(gl, SHAPE), light = prog(gl, LIGHT), m = target(gl, NZ, NY), fb = gl.createFramebuffer()!, fract = (v: number) => v - Math.floor(v); let from = 0, to = 0, sig = "";
  const slice = (i: number, pil: number) => {
    const x = (i + 0.5) * DX, cell = (w: number, k: number) => { const c = x / w + k; return ((Math.floor(c) % 8192) + 8192) % 8192 + fract(c); };
    shape.use().tex("uN3", 0, n3).f("uF", fract(x * 0.11), fract(x * 0.37), fract(x * 1.1), fract(x * 1.3)).f("uG", fract(x * 0.043), fract(x * 0.13), 0, 0).f("uC", cell(BANDS[0][0], 0.2), cell(BANDS[1][0], 0.7), cell(BANDS[2][0], 0.4), 0).f("uPil", pil); pass(gl, m);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, ((i % NX) + NX) % NX); gl.viewport(0, 0, NZ, NY);
    light.use().tex("uM", 0, m.tex[0]).f("uD1", Math.cos(ELEV), Math.sin(ELEV)).f("uD2", -0.8, 0.6); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return { t: { t, kind: gl.TEXTURE_3D }, /** Build what is missing for a camera at x. */ at(x: number, pil: number, most = NX) {
    const a = Math.floor(x / DX) - NX / 2 + 24, b = a + NX, s = String(pil); if (s !== sig || a > to || b < from || a < from) { sig = s; from = a; to = a; }
    for (; to < b && most-- > 0; to++) slice(to, pil); from = Math.max(from, a); return to >= b;
  } };
}
const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 128, 4), ring = world(gl, n3), march = prog(gl, VOL), back = prog(gl, BACK), stars = prog(gl, STARF, STARV), keep = prog(gl, KEEP), jets = prog(gl, JETF, JETV), beams = prog(gl, RAYS), join = prog(gl, JOIN), copy = prog(gl, COPY), out = prog(gl, OUT), none = gl.createVertexArray();
  let cur: Target | null = null, a: Target | null = null, b: Target | null = null, hdr: Target | null = null, bk: Target | null = null, bl: Target | null = null, ry: Target | null = null, fr = 0, go = 0, last = -1, prev: number[] = [];
  return {
    warm: (f) => ring.at(f.t * Number(f.opts.speed ?? 0.5) * 0.11 + 6, mix(0.3, 0.94, Number(f.opts.pillars ?? 0.5)), 16),
    draw(f) {
      const o = f.opts, T = f.t, sp = Number(o.speed ?? 0.5) * 0.11, dx = last < 0 || f.still ? 0 : f.dt * sp; go = last < 0 || f.still ? T * sp + 6 : go + dx; last = T;
      const ar = f.w / f.h, tan = 0.46 * Math.min(1, 1.9 / ar) * Math.max(1, (1.2 / ar) ** 0.35), W = Math.round(Math.min(f.w, f.w > 2000 ? 1280 : 960)), H = Math.round((W * f.h) / f.w), hw = Math.min(f.w, 2560), hh = Math.round((hw * f.h) / f.w), fresh = !a || a.w !== hw || a.h !== hh;
      if (fresh) { for (const t of [a, b, cur]) drop(gl, t); a = target(gl, hw, hh, { n: 2 }); b = target(gl, hw, hh, { n: 2 }); cur = target(gl, W, H, { n: 2 }); }
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); drop(gl, bk); drop(gl, bl); drop(gl, ry); ry = target(gl, f.w / 4, f.h / 4); hdr = target(gl, f.w, f.h); bk = target(gl, f.w, f.h); bl = target(gl, f.w / 4, f.h / 4, { mip: true }); }
      const yaw = -0.16 + (f.x - 0.5) * 0.07, pit = 0.05 + (f.y - 0.5) * 0.05, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sn = Math.sin(pit), M = [cy, 0, -sy, sy * sn, cp, cy * sn, sy * cp, -sn, cy * cp]; if (!prev.length || f.still) prev = M;
      const look = LOOK[String(o.colour ?? "hubble")] ?? LOOK.hubble, fract = (v: number) => v - Math.floor(v), show = Number(o.stars ?? 0.5) * 2; ring.at(go, mix(0.3, 0.94, Number(o.pillars ?? 0.5)));
      const c = (p: Prog) => p.use().f("uAsp", ar).f("uTan", tan).f("uCamY", 3.2).m3("uR", M).f("uT", T).tex("uN3", 0, n3).f("uGasA", ...look.a).f("uGasB", ...look.b).f("uGasC", ...look.c).f("uRimA", ...look.rim).f("uRimB", ...look.edge);
      const L = norm([0, Math.sin(ELEV), -Math.cos(ELEV)]), px = Math.max(0.6, f.h / 1080), rays = Number(o.rays ?? 0.5), many = f.still ? 20 : fresh ? 8 : 1;
      for (let i = 0; i < many; i++) {
        [a, b] = [b!, a!]; const n = (fr % 64) + 1, jit = [(halton(n, 2) - 0.5) / W, (halton(n, 3) - 0.5) / H]; c(march).f("uT", T % 10000).tex("uVol", 1, ring.t).f("uAt", fract(go / DX / NX)).f("uO1", fract(go * 0.83), fract(go * 2.9), fract(go * 9.7), fract(go * 19)).f("uO2", fract(go * 0.13), fract(go * 0.57), fract(go * 1.7), 0).f("uL", L[0], L[1], L[2]).f("uFrame", fr++ % 64).f("uJit", jit[0], jit[1])
          .f("uDens", mix(0.45, 2.2, Number(o.dust ?? 0.5))).f("uRays", mix(0.5, 1, rays)).f("uGlow", 0.16).f("uPix", (tan * 2) / Math.min(f.h, 1080)).f("uDust", ...look.dust).f("uFill", ...look.fill); pass(gl, cur);
        c(keep).tex("uCur", 1, cur!.tex[0]).tex("uCurZ", 2, cur!.tex[1]).tex("uOld", 3, b.tex[0]).tex("uOldW", 4, b.tex[1]).m3("uPrev", i ? M : prev).f("uMove", i ? 0 : dx, 0, 0).f("uJit", jit[0], jit[1]).f("uMax", f.still ? (i ? 64 : 0.001) : 7).f("uClamp", f.still ? 0 : 1); pass(gl, a);
      }
      prev = M; c(back).f("uO3", fract(go * 0.0032), fract(go * 0.0021 + 0.4), fract(go * 0.0014 + 0.7), 0).f("uGlow", 0.16); pass(gl, bk);
      const [lx, ly, lz] = [0, 3, 6].map((k) => L[1] * M[k + 1] + L[2] * M[k + 2]);
      beams.use().tex("uV", 0, a!.tex[0]).f("uSun", lx / -lz / tan / ar / 2 + 0.5, ly / -lz / tan / 2 + 0.5); pass(gl, ry);
      join.use().tex("uV", 0, a!.tex[0]).tex("uBk", 1, bk!.tex[0]).tex("uRy", 2, ry!.tex[0]).f("uRayC", (look.a[0] + look.rim[0] * 0.25) * 0.24 * rays, (look.a[1] + look.rim[1] * 0.25) * 0.24 * rays, (look.a[2] + look.rim[2] * 0.25) * 0.24 * rays); pass(gl, hdr);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(none); c(stars).tex("uV", 1, a!.tex[0]).tex("uZ", 2, a!.tex[1]).f("uPx", px).f("uShow", show).f("uGo", go).f("uCount", STARS); gl.drawArrays(gl.POINTS, 0, STARS);
      const cell = go / 3.4; c(jets).tex("uV", 1, a!.tex[0]).tex("uZ", 2, a!.tex[1]).tex("uVol", 3, ring.t).f("uAt", fract(go / DX / NX)).f("uPx", px).f("uH", f.h).f("uRes", f.w, f.h).f("uCell", Math.floor(cell) % 4096).f("uFr", fract(cell)); gl.drawArrays(gl.POINTS, 0, 9); gl.disable(gl.BLEND); gl.bindVertexArray(null);
      copy.use().tex("uI", 0, hdr.tex[0]); pass(gl, bl); mips(gl, bl!.tex[0]); out.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, bl!.tex[0]).f("uExp", 1.5 * mix(0.55, 1.45, Number(o.bright ?? 0.5))); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
void mix;
