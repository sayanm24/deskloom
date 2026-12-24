// The Sun in extreme ultraviolet. Magnetic charges under the surface give one field; it combs the surface fibres,
// bends the coronal loops (traced as real 3D lines) and streaks the glow above the edge.
import { clamp, drop, floats, FILM, HEAD, mips, mix, noise3, norm, pass, prog, target, type GL, type Make, type Target, type Tex } from "./core";

type V = number[]; const R = Math.PI / 180, NP = 64, NQ = 96, NF = 96;
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (m: V, v: V): V => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]], flip = (m: V): V => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
export const rand = (s: number) => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Plain random values in 3D, smooth when read between the points. */
export function dice(gl: GL, N = 64): Tex {
  const r = rand(77), d = new Uint8Array(N * N * N * 4); for (let i = 0; i < d.length; i++) d[i] = r() * 256;
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, Math.log2(N) + 1, gl.RGBA8, N, N, N); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, N, N, N, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_3D);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return { t, kind: gl.TEXTURE_3D };
}
export function table(gl: GL, w: number, h: number): Tex { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return { t, kind: gl.TEXTURE_2D }; }
export const put = (gl: GL, t: Tex, y: number, w: number, h: number, d: Float32Array) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, h, gl.RGBA, gl.FLOAT, d); };

/** Soft light spill: shrink in steps, then grow back, so it never looks boxy. */
export class Glow {
  private d: Target[] = []; private u: Target[] = []; private down; private up;
  constructor(private gl: GL, private n = 6) {
    this.down = prog(gl, HEAD + `uniform sampler2D uI;out vec4 o;void main(){vec2 e=1./vec2(textureSize(uI,0));vec4 c=textureLod(uI,uv,0.)*4.;for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;c+=textureLod(uI,uv+k*e,0.)*2.+textureLod(uI,uv+k.yx*vec2(1.,-1.)*vec2(2.,0.)*e*float(i<2)+k.yx*vec2(0.,2.)*e*float(i>1),0.);}o=min(c/16.,vec4(60.));}`);
    this.up = prog(gl, HEAD + `uniform sampler2D uI,uB;uniform float uK;out vec4 o;void main(){vec2 e=1./vec2(textureSize(uI,0));vec4 c=vec4(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)c+=textureLod(uI,uv+vec2(x,y)*e,0.)*float((2-abs(x))*(2-abs(y)));o=mix(textureLod(uB,uv,0.),c/16.,uK);}`);
  }
  run(src: Tex, w: number, h: number, k = 0.62): Tex {
    const gl = this.gl, W = w >> 1, H = h >> 1; if (!this.d[0] || this.d[0].w !== W || this.d[0].h !== H) { [...this.d, ...this.u].forEach((t) => drop(gl, t)); this.d = []; this.u = []; for (let i = 0; i < this.n; i++) { this.d.push(target(gl, W >> i, H >> i)); if (i < this.n - 1) this.u.push(target(gl, W >> i, H >> i)); } }
    let s = src; for (const t of this.d) { this.down.use().tex("uI", 0, s); pass(gl, t); s = t.tex[0]; }
    for (let i = this.n - 2; i >= 0; i--) { this.up.use().tex("uI", 0, s).tex("uB", 1, this.d[i].tex[0]).f("uK", k); pass(gl, this.u[i]); s = this.u[i].tex[0]; } return s;
  }
}

const CAM = `uniform vec2 uC;uniform float uF,uD,uAsp;
vec3 rd(vec2 v){return normalize(vec3((v-.5)*vec2(uAsp,1.)-uC,-uF));}
vec2 pj(vec3 p){return (uF*p.xy/(uD-p.z)+uC)/vec2(uAsp,1.)+.5;}
float hit(vec3 d){float b=uD*d.z,q=b*b-uD*uD+1.;return q<0.?-1.:-b-sqrt(q);}
vec2 hm(vec3 p){return p.xy/sqrt(1.+p.z)*.49+.5;}`;
const BOIL = `uniform float uE;
// Two slices through the noise, each moving straight up through the surface, so patterns change in place instead of sliding.
float boil(sampler3D s,vec3 m,float f,float l,float k,float rise,int c){float e=uE*k,r=0.,w=0.;for(int i=0;i<2;i++){float a=e+float(i)*.5,g=fract(a),t=1.-abs(2.*g-1.);vec3 j=vec3(.37,.71,.13)*floor(a)+float(i)*.29;r+=t*(textureLod(s,m*(f+g*rise)+j,l)[c]-.5);w+=t*t;}return r/sqrt(w);}`;
const TILT = `const mat3 TW=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
`;
const FIELD = `uniform sampler2D uQ,uL;uniform int uNq,uNf;uniform sampler3D uN3;uniform mat3 uM;`;
// Field on the near half of the Sun.
const MAG = HEAD + FIELD + `layout(location=0)out vec4 o;layout(location=1)out vec4 oa;
float pot(vec3 m){return textureLod(uN3,m*4.6,0.).g*.6+textureLod(uN3,m*9.7+.3,0.).g*.4;}
void main(){vec2 X=(uv-.5)/.49;float r2=dot(X,X);if(r2>1.12){o=oa=vec4(0.);return;}r2=min(r2,1.);vec3 p=normalize(vec3(X*sqrt(2.-r2),1.-r2)),m=uM*p,B=vec3(0.);
 vec3 wn=vec3(textureLod(uN3,m*7.,0.).a,textureLod(uN3,m*7.+.4,0.).a,textureLod(uN3,m*7.+.7,0.).a)-.5;vec3 wm=vec3(textureLod(uN3,m*21.,0.).a,textureLod(uN3,m*21.+.4,0.).a,textureLod(uN3,m*21.+.7,0.).a)-.5;float sp=0.;
 for(int i=0;i<uNq;i++){vec4 q=texelFetch(uQ,ivec2(i,0),0);vec3 d=p-q.xyz;float l=dot(d,d);B+=q.w*d/(l*sqrt(l));float a=abs(q.w);if(a>.12){float R=.036*a+.006;vec3 e=p-normalize(q.xyz)+transpose(uM)*(wn*R*1.3+wm*R*.7);sp=max(sp,1.-length(e)/(R*2.));}}
 float bz=dot(B,p);vec3 h=B-p*bz;h+=cross(p,h)*.38;float s=length(B);vec3 T=normalize(cross(vec3(0.,1.,.001),p)),U=cross(p,T);mat3 W=transpose(uM);float c=pot(m);const float e=.007;vec3 g=T*(pot(uM*normalize(p+T*e))-c)+U*(pot(uM*normalize(p+U*e))-c);h+=(g*420.+cross(p,g)*190.)*(1.-smoothstep(20.,150.,s));
 // dark filaments lie along their own spine
 float fl=0.;vec3 fd=vec3(0.);for(int i=0;i+1<uNf;i++){vec4 a=texelFetch(uL,ivec2(i,0),0),b=texelFetch(uL,ivec2(i+1,0),0);if(b.w<=0.)continue;vec3 v=b.xyz-a.xyz,w=p+W*wn*.03-a.xyz;float k=clamp(dot(w,v)/dot(v,v),0.,1.);float d=length(w-v*k),wd=mix(abs(a.w),b.w,k),q=exp(-d*d/(wd*wd));if(q>fl){fl=q;fd=normalize(v+.35*length(v)*normalize(cross(v,p)));}}
 h=mix(h,fd*60.,smoothstep(.1,.5,fl));h-=p*dot(h,p);float hl=length(h);
 o=vec4(h/(hl+9.)*(.34+.7*smoothstep(8.,90.,s)),bz);oa=vec4(s/(s+60.),sp,fl,textureLod(uN3,m*.62+.2,0.).a);}`;
// Field in the air beside the Sun, on the plane through its centre.
const AIRF = HEAD + CAM + FIELD + `out vec4 o;void main(){vec3 d=rd(uv);float b=uD*d.z;vec3 p=vec3(0.,0.,uD)-d*b;float r=length(p);vec3 B=p/(r*r*r)*7.;float s=0.;for(int i=0;i<uNq;i++){vec4 q=texelFetch(uQ,ivec2(i,0),0);vec3 e=p-q.xyz;float l=dot(e,e)+.0004;vec3 k=q.w*e/(l*sqrt(l));B+=k;s+=abs(q.w)/(l+.004);}
 vec3 w=vec3(textureLod(uN3,p*2.3+uM[0]*.1,0.).a,textureLod(uN3,p*2.3+.4,0.).a,0.)-.5;B+=length(B)*w*.9;o=vec4(normalize(B.xy+1e-5),length(B),s);}`;
const LIC1 = HEAD + CAM + BOIL + TILT + `uniform sampler2D uMag,uAir;uniform sampler3D uR;uniform mat3 uM;uniform float uCell,uPx;out vec4 o;
// Near the edge the surface is seen edge-on; stretching the noise back keeps it from turning into lines.
vec3 sq(vec3 p,float mu){return uM*vec3(p.xy,p.z*mix(.4,1.,smoothstep(.02,.62,mu)));}
void main(){vec3 d=rd(uv);float h=hit(d);float f=1./(64.*uCell),a=0.,w=0.;const int K=9;
 if(h>0.){vec3 p0=vec3(0.,0.,uD)+d*h;float mu=dot(p0,-d),l=max(0.,log2(uPx/(uCell*pow(max(mu,.03),.25)))+.6);for(int s=-1;s<2;s+=2){vec3 p=p0;for(int i=s<0?1:0;i<K;i++){if(i>0){vec3 t=texture(uMag,hm(p)).xyz;p=normalize(p+t*float(s)*uCell*1.25);}float g=1.-float(i)/float(K);a+=g*boil(uR,sq(p,mu),f,l,.7,f*.02,0);w+=g*g;}}}
 else{vec3 p0=vec3(0.,0.,uD)-d*uD*d.z;float r=length(p0),z=1.6+smoothstep(1.02,1.5,r)*1.6;for(int s=-1;s<2;s+=2){vec3 p=p0;for(int i=s<0?1:0;i<K;i++){if(i>0){vec2 t=texture(uAir,pj(p)).xy;p.xy+=t*float(s)*uCell*z*.73;}float g=1.-float(i)/float(K);vec3 k=TW*p;a+=g*.71*(boil(uR,k,f/z,.3,.5,f*.02,0)+boil(uR,TW*k,f/z,.3,.5,f*.02,1));w+=g*g;}}}
 o=vec4(a/sqrt(w)*.95+.5,0.,0.,1.);}`;
const LIC2 = HEAD + CAM + `uniform sampler2D uMag,uAir,uI;uniform float uCell,uT;out vec4 o;
void main(){vec3 d=rd(uv);float h=hit(d);vec3 a=vec3(0.);float w=0.;const int K=8;vec3 p0=vec3(0.,0.,uD)+d*(h>0.?h:-uD*d.z);bool on=h>0.;float st=uCell*(on?4.5:4.2);
 for(int s=-1;s<2;s+=2){vec3 p=p0;for(int i=s<0?1:0;i<K;i++){if(i>0){if(on){vec3 t=texture(uMag,hm(p)).xyz;p=normalize(p+t*float(s)*st);}else p.xy+=texture(uAir,pj(p)).xy*float(s)*st;}
  // a ripple in the weights makes the fibres stream along the field
  float x=float(i*s),g=(1.-abs(x)/float(K))*(1.+(on?.85:.15)*cos(x*1.15-uT*1.7));vec2 q=pj(p);a+=g*(vec3(textureLod(uI,q,0.).r,textureLod(uI,q,2.).r,textureLod(uI,q,3.4).r)-.5);w+=g*g;}}
 a/=sqrt(w);o=vec4(a*vec3(.75,1.1,1.5)+.5,1.);}`;

/** Thin glowing lines in 3D. Each one is a ribbon turned to the camera; POS gives its points. */
const RIB = (pos: string) => `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;
uniform sampler2D uP,uI;uniform sampler3D uN3;uniform mat3 uW;uniform int uBase;uniform float uT,uPx,uAge;uniform vec3 uA,uB2;` + CAM + `
out vec2 uv;out vec3 wp;flat out vec4 m0;flat out vec4 m1;out float gain;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
` + pos + `
void main(){int i=gl_VertexID>>1;float sd=float(gl_VertexID&1)*2.-1.;vec4 a=POS(max(i-1,0)),b=POS(min(i+1,${NP - 1})),c=POS(i);META vec3 w=uW*c.xyz;vec2 A=pj(uW*a.xyz)*vec2(uAsp,1.),B=pj(uW*b.xyz)*vec2(uAsp,1.),C=pj(w)*vec2(uAsp,1.);
 vec2 t=B-A;float tl=length(t);t=tl>1e-6?t/tl:vec2(1.,0.);float wd=m0.w*uF/(uD-w.z),ww=max(wd,uPx*1.7);gain=wd/ww;C+=vec2(-t.y,t.x)*sd*ww;uv=vec2(c.w,sd);wp=w;gl_Position=vec4(C/vec2(uAsp,1.)*2.-1.,0.,1.);}`;
// Traced loops and prominence threads. m0: phase, light, length, width. m1: kind, shared phase, open, height.
const PTS = `vec4 POS(int i){vec4 p=texelFetch(uP,ivec2(i,uBase+gl_InstanceID),0);vec4 q=texelFetch(uI,ivec2(1,uBase+gl_InstanceID),0);float h=max(length(p.xyz)-1.,0.);vec3 k=normalize(vec3(sin(q.y*9.),cos(q.y*7.),sin(q.y*5.+1.)));p.xyz+=k*h*(.05*sin(uT*.33+q.y*40.)+.012*sin(uT*1.3+q.y*17.+h*30.));vec3 e=p.xyz*9.;p.xyz+=(sin(e.yzx+k*3.)+.45*sin(e.zxy*2.3+q.y*50.))*min(h,.35)*(.035+.03*q.y);return p;}
#define META m0=texelFetch(uI,ivec2(0,uBase+gl_InstanceID),0);m1=texelFetch(uI,ivec2(1,uBase+gl_InstanceID),0);`;
// An eruption: a twisted rope of threads, held at both feet, that rises, swells and tears.
const ROPE = `vec3 wob(vec3 q){return vec3(textureLod(uN3,q,1.6).a,textureLod(uN3,q+.37,1.6).a,textureLod(uN3,q+.71,1.6).a)-.5;}
#define FALL (h1(k+8.)>.86)
#define FRAY (h1(k+11.)>.72)
vec4 POS(int i){float s=float(i)/${NP - 1}.,k=float(gl_InstanceID),a=uAge,r1=h1(k+1.),r2=h1(k+2.3),r3=h1(k+4.7),bd=floor(h1(k+13.)*5.);vec3 up=normalize(uA+uB2),x=normalize(uB2-uA),z=cross(x,up);float hw=length(uB2-uA)*.5;
 // some threads fall back inside the arch, the rest follow it in five strands wound round each other
 bool fall=FALL;float s0=fall?mix(.1,.9,r3):r3*.7-.35,s1=fall?s0+(r3-.5)*-.25:s0+mix(.3,.75,h1(k+9.));float f=s;s=clamp(mix(s0,s1,s),0.,1.);float th=s*3.14159,si=sin(th),g=smoothstep(.28,1.,a);float H=.04+.05*smoothstep(0.,.3,a)+1.15*pow(g,1.8);
 vec3 c=normalize(mix(uA,uB2,.5-.5*cos(th)));vec3 lift=x*(-cos(th))*(hw*.9+H*.38)*si+up*H*pow(si,.9)*(1.+.26*g*cos(th))+x*(.16*g*si)+z*(.14*g*sin(s*5.+uT*.05)*si);
 if(fall)lift*=1.-f*f*(.3+.5*r1);c+=lift;float rho=(.012+.19*H*(1.-.35*g))*(.42+.58*si),wide=1.+.9*sin(s*9.+bd*2.6+uT*.07);
 float an=6.2832*(bd/5.+s*(1.3+.25*bd)*(1.-.3*g))+uT*.08,am=6.2832*(r2+s*2.);vec3 e1=x*.6*si+up*(1.-.4*si);c+=(e1*cos(an)+z*sin(an))*rho*(.35+.75*h1(bd+3.))+(e1*cos(am)+z*sin(am))*rho*sqrt(r1)*(FRAY?1.5:.32*wide+.1);
 c+=wob(c*1.5+vec3(0.,uT*.010,r2*.04))*(.02+.42*H*(.5+g))*si;c+=(sin(c.yzx*13.+r1*2.+uT*.06)+.5*sin(c.zxy*29.+r2*3.)+.3*sin(c.yxz*47.+bd))*.026*(H+.04)*si;return vec4(c,s);}
#define META {float k=float(gl_InstanceID);m0=vec4(h1(k+3.),(.05+.62*pow(h1(k+6.),3.5))*mix(.17,.42,smoothstep(.25,.6,uAge))*(.35+1.3*h1(floor(h1(k+13.)*5.)+7.)),.35+uAge*.8,mix(.0010,.0046,pow(h1(k+9.4),4.))*(1.+1.2*smoothstep(.35,1.,uAge)));if(FALL)m0.y*=.7*(1.-.7*uAge);else if(FRAY)m0*=vec4(1.,.22,1.,5.);m1=vec4(1.,h1(k+5.),0.,1.);}`;
const RIBF = HEAD + CAM + `uniform sampler3D uR,uN3;uniform float uT,uAge,uGain;in vec3 wp;flat in vec4 m0;flat in vec4 m1;in float gain;out vec4 o;
float n1(float x,float y){return textureLod(uR,vec3(x,y,y*7.3)/64.,0.).r;}
void main(){vec3 d=wp-vec3(0.,0.,uD);float L=length(d);d/=L;float h=hit(d);if(h>0.&&L>h+.03)discard;float vis=h>0.?smoothstep(.012,-.002,L-h):1.;
 float r=length(wp),ht=max(r-1.,0.),s=clamp(uv.x,0.,1.),g=exp(-uv.y*uv.y*4.6)-.01,y=m0.x*640.;float x=s*m0.z*150.;
 if(m1.x<.5){ // hot: blooms and dims over a minute, brighter at the feet, light running along
  float en=pow(.5001+.5*sin(uT*(.05+.09*m1.y)+m1.y*90.),2.2)*1.25+.12;float fl=.45*n1(x*.35-uT*2.2,y)+.55*n1(x-uT*(2.+3.*m0.x),y+9.);fl=.25+2.2*fl*fl;float foot=exp(-min(s,mix(1.-s,1.,m1.z))*m0.z*16.)*1.3;float tip=mix(1.,exp(-s*m0.z*2.4)*pow(1.-s,1.6)*.8,m1.z);
  float end=smoothstep(-.01,.05+.05*m0.z,s*m0.z)*smoothstep(-.01,.05+.05*m0.z,(1.-s)*m0.z);float e=m0.y*en*fl*end*(.5+foot)*tip*exp(-ht*2.1)*g*gain*vis*uGain;
  // now and then the plasma cools and rains down both sides
  float rn=smoothstep(.72,1.,sin(uT*.11+m1.y*51.))*step(m1.z,.5);float half_=min(s,1.-s)*m0.z;float drop_=smoothstep(.70,.95,n1(half_*60.+uT*2.6,y+31.))*smoothstep(0.,.02,half_);o=vec4(e,h>0.?0.:e*rn*drop_*5.,h>0.?rn*drop_*g*gain*.3*vis:0.,0.);return;}
 float a=uAge,er=step(0.,a);float c=n1(x*.8+(er>0.?uT*.7*sign(.5-s):sin(uT*.2+y)*1.5),y)*.6+n1(x*2.7-uT*.6,y+5.)*.4;float tear=er*smoothstep(.4,1.,a);c=smoothstep(.28+.1*tear,.8,c);if(er>0.){vec3 q=wp*3.6;q.x+=uT*.02;float k=textureLod(uN3,q,0.).a*.65+textureLod(uN3,q*3.1,0.).a*.35;c*=.12+3.2*smoothstep(.40,.66,k)*(1.+tear);}float en=er>0.?smoothstep(0.,.08,a)*smoothstep(1.,.72,a):1.;
 float ends=er>0.?.55+1.1*exp(-ht*5.):smoothstep(0.,.1,min(s,1.-s));float e=m0.y*(c*1.6+.12)*ends*en*g*gain*vis;float lit=1.+er*2.6*exp(-ht*9.)*smoothstep(.3,.5,a);o=vec4(e*.10*er*lit*uGain,h>0.?e*.12*er:e*lit,h>0.?e*1.3*(1.-.5*tear):0.,0.);}`;

const COMP = HEAD + CAM + BOIL + TILT + `uniform sampler2D uMag,uAct,uAir,uI,uS;uniform sampler3D uN3,uR;uniform mat3 uM;uniform float uT,uPx,uUnit,uWhite,uDisc,uHaze,uActv;out vec4 o;
vec3 sq(vec3 p,float mu){return uM*vec3(p.xy,p.z*mix(.4,1.,smoothstep(.02,.62,mu)));}
float lv=0.;
float b3(vec3 m,float f,float k,int c){return boil(uN3,TW*m,f,max(0.,lv+log2(f)),k,f*.05,c);}
float tn(vec3 m,float f){return textureLod(uN3,m*f,0.).a-.5;}
void main(){vec3 d=rd(uv);float h=hit(d);vec4 S=texture(uS,uv);vec3 L=texture(uI,uv).rgb-.5;float b=uD*d.z;vec3 q=vec3(0.,0.,uD)-d*b;float r=length(q),edge=smoothstep(uPx*.8,-uPx*.8,r-1.);float hot=0.,cool=0.,air0=0.;
 if(edge>0.){vec3 p=h>0.?vec3(0.,0.,uD)+d*h:q/r;float mu=clamp(dot(p,-d),0.,1.);vec3 m=uM*p,w=sq(p,mu);lv=log2(uPx*uUnit*64./mix(.3,1.,smoothstep(0.,.7,mu)))-.35;vec4 B=texture(uMag,hm(p)),A=texture(uAct,hm(p));float act=A.x*uActv,sp=A.y,fil=A.z;
  float big=tn(m,.8)+.5*tn(m,1.9),mid=b3(w,4.5,.12,3),mo=b3(w,9.5,.25,3),fine=b3(w,27.,.5,3),tiny=b3(w,71.,1.2,3),net=b3(w,2.7,.05,1),gr=max(b3(w,23.,.6,1),b3(w.zxy,17.3,.6,1))-.13,gr2=b3(w,49.,1.1,1);
  float in1=min(1.,sp*6.),um=smoothstep(.44,.58,sp+(L.x*.05+fine*.1)*in1),pen=smoothstep(.03,.14,sp+(L.x*.16+mo*.16)*in1);
  if(uWhite>.5){float ld=.30+.70*pow(mu,.7);float c=1.+(gr*.95+gr2*.3+fine*.2)*smoothstep(-.05,.4,mu)*(1.-pen)+mid*.10+net*.06;c+=smoothstep(.12,.4,act)*smoothstep(.02,.22,mo*.6+gr2*.5+fine*.4)*.38*(1.05-mu)*(1.-pen);
   c*=mix(1.,.56+L.x*.6+L.y*.25,pen);c*=mix(1.,.10+fine*.12+gr2*.08,um);c=ld*max(c,.02);hot=c*mix(.45,1.,pow(mu,.6));cool=c-hot;}
  else{float q0=smoothstep(.12,.45,act),lm=smoothstep(.12,.55,mu),lg=mix((L.x*.9*lm+L.y*.4)*smoothstep(.03,.17,length(B.xyz)),L.x*.85*lm+L.y*.8+L.z*.35,q0);
   // cool layer: ragged bright clumps over dark lanes. Light in the Sun's air spreads over many stops, so add in stops.
   float k=mo*3.3+mid*2.3+fine*2.6+tiny*1.7+net*.9+lg*.95+big*1.4+gr2*.5;k+=act*2.1+smoothstep(.3,.7,act)*(gr*2.+fine*2.6+L.x*2.2)*1.1;k-=fil*2.6*(1.+L.x+mo);k-=pen*.9+um*2.6;cool=exp(k*.86-.85);
   // hot layer: darker, combed by the field, very bright over the active ground
   float j=mid*2.3+mo*2.6+fine*2.2+tiny*1.5+lg*1.25+big*2.5;j+=act*3.4+smoothstep(.35,.75,act)*(fine*3.2+gr*2.6+L.x*3.);j-=fil*2.8*(1.+L.x*.8);j-=pen*1.2+um*3.;j-=smoothstep(.60,.70,A.w)*1.4;hot=exp(j*.92-2.);
   float lb=1./(mu+.16);cool*=mix(.72,1.,pow(mu,.5))+.55*exp(-mu*9.);hot*=.62+.34*lb*.6;hot+=.10*exp(-mu*7.);air0=pow(1.-mu,5.)*.5;}
  float ab=exp(-S.b*1.25);if(uWhite>.5)air0=0.;hot=(hot*uDisc*ab+air0*(.75+1.05*A.x)*uHaze)*edge;cool=(cool*ab+air0*.7)*edge;}
 if(edge<1.&&uWhite<.5){vec4 F=texture(uAir,uv);vec3 n=q/r,tg=normalize(cross(n,vec3(0.,0.,1.)));float z=r-1.,e=1.-edge;float act=1.-exp(-F.w*.0075*uActv);
  // grass of spicules
  float g=0.;for(int i=0;i<3;i++){float fi=float(i),tl=(tn(n+fi*.3,6.+fi*2.)*2.4)+(fi-1.)*.25;vec3 u=normalize(n+tg*tl*z);float c=boil(uR,uM*u,5.2+fi*1.7,0.,1.3-fi*.2,.25,i)+.5,lo=tn(uM*u,9.)+.5;float H=.0035+.030*pow(sat(c),2.4)*(.4+1.2*lo)*(1.+.5*act);g+=smoothstep(H,H*.15,z)*(.55+c*.5);}
  float st=exp((L.x*mix(.9,.25,smoothstep(.04,.25,z))+L.y*.9+L.z*.4)*(.8-.35*smoothstep(0.,.3,z)));float lat=tn(n,1.4)*1.6+tn(n,3.7);float base=exp(-z/.030)*.55+exp(-z/.115)*(.20+1.05*act)+exp(-z/.42)*(.05+.16*act)*(.7+lat);
  float ray=.72+.7*smoothstep(-.3,.4,L.z*.7+lat*.4);hot+=base*st*mix(1.,ray,smoothstep(.02,.3,z))*uHaze*e*1.15;cool+=(g*.62+exp(-z/.02)*.45*st+exp(-z/.09)*.07*(1.+2.*act)*st)*e;}
 o=vec4(hot+S.r*(1.-uWhite),cool+S.g*(1.-uWhite),0.,1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;uniform vec3 uHot,uCool;uniform float uExp,uGlow;out vec4 o;
void main(){vec2 c=texture(uI,uv).rg,b=texture(uB,uv).rg;c=mix(c,b,uGlow);vec3 e=(c.x*uHot+c.y*uCool)*uExp;
 // each colour layer fills up at its own pace, like film: deep orange first, white last
 vec3 k=1.-exp(-e);k=mix(k,k*k*(3.-2.*k),.45);vec2 v=uv-.5;k*=1.-.35*dot(v,v);o=vec4(grain(pow(k,vec3(.86)),gl_FragCoord.xy),1.);}`;

/** Colour of the hot and cool layers, how bright the surface, loops, haze and cool layer are. */
const LOOKS: Record<string, { hot: V; cool: V; disc: number; loop: number; haze: number; exp: number; white?: number }> = {
  film: { hot: [2.3, 1.06, 0.2], cool: [2.75, 0.5, 0.05], disc: 0.28, loop: 1, haze: 1, exp: 0.8 },
  gold: { hot: [2.2, 1.28, 0.24], cool: [0.62, 0.3, 0.045], disc: 1, loop: 1.15, haze: 1, exp: 1 },
  fire: { hot: [0.9, 0.22, 0.05], cool: [3, 0.6, 0.085], disc: 0.3, loop: 0.8, haze: 0.7, exp: 0.9 },
  teal: { hot: [0.3, 1.7, 1.75], cool: [0.05, 0.4, 0.46], disc: 0.75, loop: 1.35, haze: 0.8, exp: 0.95 },
  violet: { hot: [1.65, 0.62, 2.1], cool: [0.42, 0.1, 0.62], disc: 0.95, loop: 1.1, haze: 1.05, exp: 0.95 },
  white: { hot: [2.15, 1.86, 1.5], cool: [2.3, 1.2, 0.42], disc: 1, loop: 0, haze: 0, exp: 1.05, white: 1 },
};

interface Region { at: V; q: V[]; base: number; n: number; cyc: number; lon: number; lat: number }
const place = (lat: number, lon: number): V => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
const frame = (n: V): [V, V] => { const e = norm(cross([0, 1, 0], n)); return [e, cross(n, e)]; };
const PER = 300;
/** One group of spots: its charges, then loops traced through their field. Returns points and one row of facts per line. */
function grow(seed: number, lat: number, lon: number) {
  const r = rand(seed), n0 = place(lat, lon), [e, u] = frame(n0), at = (x: number, y: number, d: number) => { const p = norm(add(add(n0, e, x), u, y)); return p.map((v) => v * (1 - d)); };
  const S = 0.07 + 0.09 * r(), tilt = (r() - 0.35) * 0.5, sg = lat > 0 ? 1 : -1, q: V[] = [];
  const pole = (x: number, y: number, s: number, k: number) => q.push([...at(x, y, 0.028 + 0.016 * r()), s * k]);
  pole(-S, -S * tilt, sg, 0.95 + 0.25 * r()); const m = 3 + Math.floor(r() * 3); for (let i = 0; i < m; i++) pole(S * (0.55 + r() * 0.95), S * tilt + (r() - 0.5) * S * 1.3, -sg, (0.72 + 0.4 * r()) / m * (i ? 1 : 1.7));
  if (r() < 0.65) { const a = S * (2.1 + r() * 1.3), b = (r() - 0.5) * 0.22; pole(a, b, sg, 0.55 + 0.2 * r()); pole(a + S * (0.8 + r()), b + (r() - 0.5) * 0.08, -sg, 0.5 + 0.25 * r()); }
  for (let i = 0; i < 5; i++) pole((r() - 0.5) * S * 3.4, (r() - 0.5) * S * 2.2, r() < 0.5 ? 1 : -1, 0.07 + 0.09 * r());
  const B = (p: V, o: V) => { let x = 0, y = 0, z = 0; for (const c of q) { const a = p[0] - c[0], b = p[1] - c[1], d = p[2] - c[2], l = a * a + b * b + d * d, k = c[3] / (l * Math.sqrt(l)); x += a * k; y += b * k; z += d * k; } const g = 0.38, X = x + g * (p[1] * z - p[2] * y), Y = y + g * (p[2] * x - p[0] * z), Z = z + g * (p[0] * y - p[1] * x), l = Math.hypot(X, Y, Z) || 1; o[0] = X / l; o[1] = Y / l; o[2] = Z / l; };
  const pts = new Float32Array(PER * NP * 4), inf = new Float32Array(PER * 2 * 4); let n = 0; const b1: V = [0, 0, 0], b2: V = [0, 0, 0];
  for (let tries = 0; tries < 190 && n < PER; tries++) {
    const c = q[Math.floor(Math.pow(r(), 1.5) * q.length)], big = Math.abs(c[3]), cn = norm(c.slice(0, 3)), [ce, cu] = frame(cn), rad = 0.006 + 0.055 * Math.sqrt(big) * Math.pow(r(), 0.8), an = r() * 6.283, ph = r(), many = 2 + Math.floor(r() * r() * 13), sp = 0.0016 + 0.005 * r(), light = (0.22 + 1.5 * Math.pow(r(), 3.2)) * Math.min(1, 0.45 + many / 12);
    for (let j = 0; j < many && n < PER; j++) {
      let p = norm(add(add(cn, ce, Math.cos(an) * rad + (r() - 0.5) * sp * 2.2), cu, Math.sin(an) * rad + (r() - 0.5) * sp * 2.2)); const dir = c[3] > 0 ? 1 : -1, path: V[] = [p], len = [0]; let top = 0, back = false;
      for (let i = 0; i < 170; i++) { const h = Math.hypot(...p) - 1, ds = (0.004 + h * 0.11) * dir; B(p, b1); B(add(p, b1, ds / 2), b2); p = add(p, b2, ds); path.push(p); len.push(len[i] + Math.abs(ds)); const R1 = Math.hypot(...p); top = Math.max(top, R1 - 1); if (R1 < 0.999) { back = true; break; } if (R1 > 1.8) break; }
      const L = len[len.length - 1]; if (top < 0.007 || L < 0.03) break; if (!back && r() < 0.35) continue;
      const cap = back ? L : Math.min(L, 0.25 + 0.4 * ph), y = n * NP * 4; let k = 0;
      for (let i = 0; i < NP; i++) { const s = (i / (NP - 1)) * cap; while (k < len.length - 2 && len[k + 1] < s) k++; const f = clamp((s - len[k]) / (len[k + 1] - len[k])), a = path[k], b = path[k + 1]; for (let z = 0; z < 3; z++) pts[y + i * 4 + z] = mix(a[z], b[z], f); pts[y + i * 4 + 3] = i / (NP - 1); }
      inf.set([r(), light * (0.45 + r()) * (top < 0.03 ? 1.2 : 1), cap, 0.0013 + 0.0026 * r() * r() + 0.0012 * Math.min(1, top * 3), 0, ph, back ? 0 : 1, top], n * 8); n++;
    }
  }
  return { q, pts, inf, n };
}
/** A prominence: cool threads hung along a curved spine. Dark against the Sun, bright beside it. */
function thread(seed: number, lat: number, lon: number) {
  const r = rand(seed), M = 9, dir = (r() - 0.5) * 1.5, len = 0.24 + 0.26 * r(), pts = new Float32Array(PER * NP * 4), inf = new Float32Array(PER * 8), a1 = r() * 6, a2 = r() * 6, H = 0.04 + 0.035 * r();
  const n0 = place(lat, lon), [e, u] = frame(n0), dx = Math.cos(dir), dy = Math.sin(dir), sp = (s: number, side: number, h: number): V => { const x = (s - 0.5) * len, y = 0.035 * Math.sin(s * 5 + a1) + 0.012 * Math.sin(s * 13 + a2) + side; return norm(add(add(n0, e, x * dx - y * dy), u, x * dy + y * dx)).map((v) => v * (1 + h)); };
  const spine = Array.from({ length: M }, (_, i) => [...sp(i / (M - 1), 0, 0), 0.009 + 0.007 * Math.sin((i / (M - 1)) * 3.14)]), arch = (s: number) => H * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(s))), 0.35) * (0.72 + 0.28 * Math.sin(s * 11 + a2));
  for (let k = 0; k < PER; k++) {
    const kind = r(), s0 = r(), l = 0.15 + 0.4 * r(), hh = 0.35 + 0.65 * Math.sqrt(r()), side = (r() - 0.5) * 0.014, tw = r() * 6.28, sl = (r() - 0.5) * 0.1, out = (r() < 0.5 ? -1 : 1) * (0.012 + 0.035 * r()), y = k * NP * 4;
    for (let i = 0; i < NP; i++) { const f = i / (NP - 1); let p: V; if (kind < 0.42) { const s = clamp(s0 - l / 2 + f * l); p = sp(s, side + 0.004 * Math.sin(s * 22 + tw), arch(s) * hh + 0.003 * Math.sin(s * 30 + tw)); } else if (kind < 0.8) { const s = s0 + sl * f * f, t = arch(s0) * hh; p = sp(s, side * (1 + f), t * (1 - f) * (1 - 0.2 * f) + 0.001); } else { const s = s0 + sl * f * 1.6; p = sp(s, side + out * f * f, arch(s0) * hh * (1 - f * f)); } pts.set(p, y + i * 4); pts[y + i * 4 + 3] = f; }
    inf.set([r(), 0.1 + 0.5 * Math.pow(r(), 2.5), kind < 0.42 ? l * len : arch(s0) * hh, 0.0011 + 0.0022 * r() * r(), 1, r(), 0, H], k * 8);
  }
  return { spine, pts, inf };
}

const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 64, 4), rn = dice(gl), mag = prog(gl, MAG), air = prog(gl, AIRF), l1 = prog(gl, LIC1), l2 = prog(gl, LIC2), rib = prog(gl, RIBF, RIB(PTS)), rope = prog(gl, RIBF, RIB(ROPE)), comp = prog(gl, COMP), out = prog(gl, OUT), glow = new Glow(gl);
  const HOT = 13, COLD = 6, rows = (HOT + COLD) * PER, tp = table(gl, NP, rows), ti = table(gl, 2, rows), tq = table(gl, NQ, 1), tl = table(gl, NF, 1), dq = new Float32Array(NQ * 4), dl = new Float32Array(NF * 4), field = target(gl, 640, 640, { n: 2 }), beside = target(gl, 384, 240);
  // two belts of active regions, and prominences between them
  const reg: Region[] = Array.from({ length: HOT }, (_, i) => { const up = i < 7, k = up ? i / 7 : (i - 7) / 6 + 0.06; return { at: [], q: [], base: i * PER, n: 0, cyc: NaN, lon: k * 360 * R, lat: (up ? 21 : -11) * R }; }), cold: { spine: V[]; at: V; base: number; cyc: number; lon: number; lat: number }[] = Array.from({ length: COLD }, (_, i) => ({ spine: [], at: [], base: (HOT + i) * PER, cyc: NaN, lon: (i * 60 + 21) * R, lat: (i % 2 ? 38 : 4) * R }));
  let A: Target | null = null, B: Target | null = null, S: Target | null = null, C: Target | null = null, time = 0, last = NaN;
  return {
    draw(f) {
      const o = f.opts, sp = Number(o.speed ?? 1), L = LOOKS[String(o.look ?? "film")] ?? LOOKS.film, act = Number(o.active ?? 0.6), zoom = Number(o.zoom ?? 1), er = Number(o.erupt ?? 0.5), wh = L.white ?? 0;
      // speed changes must not make the picture jump
      time = Number.isNaN(last) || f.still || Math.abs(f.t - last) > 1 ? f.t * sp : time + (f.t - last) * sp; last = f.t; const t = time;
      const ar = f.w / f.h, D = 3.2, rad = Math.min(1.15, 0.3 + 0.52 * ar) * zoom, F = rad * Math.sqrt(D * D - 1), cs = Math.min(1, 2560 / Math.max(f.w, f.h)), fw = Math.round(f.w * cs), fh = Math.round(f.h * cs), px = 1 / fh, cx = rad - ar * 0.225 + (0.5 - f.x) * 0.03, cy = -0.13 - 0.1 * (zoom - 1) + (0.5 - f.y) * 0.02;
      const spin = (t0: number) => { const a = 0.25 * R * t0 + (0.5 - f.x) * 0.02, b = -14 * R, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); return [cb * ca, sb * ca, -sa, -sb, cb, 0, cb * sa, sb * sa, ca]; };
      const W = spin(t), M = flip(W), lonAt = (l: number) => l + 0.25 * R * t;
      // a region is made anew while it is behind the Sun
      const born = (l: number) => Math.floor(lonAt(l) / (2 * Math.PI) + 0.5); let slow = 0;
      reg.forEach((g, i) => { const c = born(g.lon); if (c === g.cyc || (slow && !f.still && !Number.isNaN(g.cyc))) return; slow++; g.cyc = c; const r = rand(i * 131 + c * 977 + 5), la = g.lat + (r() - 0.5) * 11 * R, lo = g.lon + (r() - 0.5) * 16 * R, x = grow(i * 77 + c * 1009 + 11, la, lo); g.q = x.q; g.n = x.n; g.at = place(la, lo); put(gl, tp, g.base, NP, PER, x.pts); put(gl, ti, g.base, 2, PER, x.inf); });
      cold.forEach((g, i) => { const c = born(g.lon); if (c === g.cyc || (slow && !f.still && !Number.isNaN(g.cyc))) return; slow++; g.cyc = c; const r = rand(i * 57 + c * 613 + 3), la = g.lat + (r() - 0.5) * 12 * R, lo = g.lon + (r() - 0.5) * 20 * R, x = thread(i * 31 + c * 401 + 7, la, lo); g.spine = x.spine; g.at = place(la, lo); put(gl, tp, g.base, NP, PER, x.pts); put(gl, ti, g.base, 2, PER, x.inf); });
      const near = (p: V) => mul(W, p)[2] > -0.35, seen = reg.filter((g) => near(g.at)), hung = cold.filter((g) => near(g.at)); let nq = 0, nf = 0;
      for (const g of seen) for (const q of g.q) if (nq < NQ) { const w = mul(W, q); dq.set([w[0], w[1], w[2], q[3] * mix(0.35, 1.15, act)], nq++ * 4); }
      for (const g of hung) g.spine.forEach((q, i) => { if (nf < NF) { const w = mul(W, q); dl.set([w[0], w[1], w[2], i ? q[3] : -q[3]], nf++ * 4); } });
      put(gl, tq, 0, NQ, 1, dq); put(gl, tl, 0, NF, 1, dl);
      const ls = Math.min(1, 1920 / Math.max(fw, fh)), w = Math.round(fw * ls), h = Math.round(fh * ls);
      if (!A || A.w !== w || A.h !== h || !S || S.w !== fw || S.h !== fh) { [A, B, S, C].forEach((x) => drop(gl, x)); A = target(gl, w, h, { mip: true }); B = target(gl, w, h); S = target(gl, fw, fh); C = target(gl, fw, fh); }
      const unit = px / rad / ls, cell = Math.max(0.0021, 2.1 * unit), cam = (p: ReturnType<typeof prog>) => p.use().f("uC", cx, cy).f("uF", F).f("uD", D).f("uAsp", ar).f("uT", t).f("uE", t / 40).f("uPx", px).m3("uM", M).m3("uW", W);
      cam(mag).tex("uQ", 0, tq).tex("uL", 1, tl).tex("uN3", 2, n3).i("uNq", nq).i("uNf", nf); pass(gl, field);
      cam(air).tex("uQ", 0, tq).tex("uN3", 2, n3).i("uNq", nq); pass(gl, beside);
      cam(l1).tex("uMag", 0, field.tex[0]).tex("uAir", 1, beside.tex[0]).tex("uR", 2, rn).f("uCell", cell).f("uPx", unit); pass(gl, A); mips(gl, A.tex[0]);
      cam(l2).tex("uMag", 0, field.tex[0]).tex("uAir", 1, beside.tex[0]).tex("uI", 2, A.tex[0]).f("uCell", cell); pass(gl, B!);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, S.w, S.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!wh) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); cam(rib).tex("uP", 0, tp).tex("uI", 1, ti).tex("uR", 2, rn).tex("uN3", 3, n3).f("uAge", -1).f("uGain", L.loop * mix(0.35, 1.5, act));
        for (const g of [...seen, ...hung]) { rib.i("uBase", g.base); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, NP * 2, "n" in g ? Math.round(g.n * mix(0.4, 1, Math.min(1, act * 1.6))) : PER); }
        if (er >= 0.02) {
          const gap = 150 - er * 110, life = 62, now = Math.floor((t + 40) / gap); cam(rope).tex("uP", 0, tp).tex("uI", 1, ti).tex("uR", 2, rn).tex("uN3", 3, n3).f("uGain", L.loop);
          for (let i = now; i > now - 3; i--) { const t0 = i * gap - 40, age = (t - t0) / life; if (age < 0 || age > 1) continue; const r = rand(i * 71 + 9), an = (148 + 44 * r()) * R, mid = t0 + life * 0.5, dp = 0.31 + 0.1 * r(), k = Math.sqrt(1 - dp * dp), c = mul(flip(spin(mid)), [Math.cos(an) * k, Math.sin(an) * k, dp]), wd = 0.08 + 0.07 * r(), tw = (r() - 0.5) * 1.1, d = mul(flip(spin(mid)), [-Math.sin(an) * Math.cos(tw), Math.cos(an) * Math.cos(tw), Math.sin(tw)]); const a = norm(add(c, d, -wd)), b = norm(add(c, d, wd)); rope.f("uAge", age).f("uA", a[0], a[1], a[2]).f("uB2", b[0], b[1], b[2]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, NP * 2, 1100); }
        }
        gl.disable(gl.BLEND);
      }
      cam(comp).tex("uMag", 0, field.tex[0]).tex("uAct", 1, field.tex[1]).tex("uAir", 2, beside.tex[0]).tex("uI", 3, B!.tex[0]).tex("uS", 4, S.tex[0]).tex("uN3", 5, n3).tex("uR", 6, rn).f("uUnit", 1 / rad).f("uWhite", wh).f("uDisc", L.disc).f("uHaze", L.haze).f("uActv", mix(0.5, 1.15, act)); pass(gl, C);
      const g = glow.run(C!.tex[0], fw, fh); out.use().tex("uI", 0, C!.tex[0]).tex("uB", 1, g).f("uHot", L.hot[0], L.hot[1], L.hot[2]).f("uCool", L.cool[0], L.cool[1], L.cool[2]).f("uExp", L.exp * Number(o.bright ?? 1)).f("uGlow", wh ? 0.05 : 0.16); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
