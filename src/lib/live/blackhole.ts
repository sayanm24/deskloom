// A black hole with a hot gas disc. Every pixel follows the true path of light around a Schwarzschild hole:
// the paths are worked out once and kept in a table, so edges stay sharp at any size. Lengths are in hole radii.
import { clamp, drop, FILM, floats, HEAD, later, mix, norm, pass, picture, prog, target, wrap, type GL, type Make, type Prog, type Target, type Tex } from "./core";

/** Colour of a glowing body at a temperature, at even brightness. */
export const HEAT = `vec3 heat(float t){vec3 c=vec3(1.,exp(.555-4000./t),exp(1.56-10430./t));return c/dot(c,vec3(.2126,.7152,.0722));}`;
/**
 * Sharp stars. d: direction in the sky, a/b: the sky directions of one screen pixel across and up (radians), so bent light
 * moves and brightens the stars but never smears them. n: stars per face side, px: size of a star, glint: spikes on the brightest.
 */
export const STARS = `vec3 face(vec3 d,out vec2 p){vec3 a=abs(d);float f;if(a.x>a.y&&a.x>a.z){p=d.yz/a.x;f=d.x>0.?0.:1.;}else if(a.y>a.z){p=d.zx/a.y;f=d.y>0.?2.:3.;}else{p=d.xy/a.z;f=d.z>0.?4.:5.;}p=atan(p)*4./PI;return vec3(f,a);}
vec3 unface(float f,vec2 p){p=tan(p*PI/4.);float s=mod(f,2.)<.5?1.:-1.;return normalize(f<2.?vec3(s,p):f<4.?vec3(p.y,s,p.x):vec3(p,s));}
vec4 hs(vec3 p){uvec3 v=uvec3(p)*uvec3(1664525u,1013904223u,374761393u)+uvec3(uint(p.x*7.),uint(p.y*13.),0u);v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;uint w=v.x*2654435769u^v.y;w^=w>>15u;return vec4(v&0xffffffu,(w*2246822519u)>>8u)/16777216.;}
vec3 stars(vec3 d,vec3 a,vec3 b,float n,float seed,float fill,float lo,float px,float glint){vec2 p;float f=face(d,p).x;p=(p*.5+.5)*n;float aa=dot(a,a),bb=dot(b,b),ab=dot(a,b),det=aa*bb-ab*ab;if(det<=0.)return vec3(0.);
 float big=sqrt(max(aa,bb))*n*.6366;vec3 s=vec3(0.);float gain=min(uPx*uPx/sqrt(det),5.);if(big>.6)return vec3(0.);vec2 i=floor(p-.5);for(int k=0;k<4;k++){vec2 c=i+vec2(k&1,k>>1);if(any(lessThan(c,vec2(0.)))||any(greaterThanEqual(c,vec2(n))))continue;vec4 h=hs(vec3(c+1.,f*31.+seed+1.));if(h.z>fill)continue;
  vec3 q=unface(f,(c+h.xy)/n*2.-1.)-d;vec2 e=vec2(dot(q,a),dot(q,b));e=vec2(bb*e.x-ab*e.y,aa*e.y-ab*e.x)/det;float r=length(e)/px;float m=min(lo*pow(h.w+1e-4,-.95),60.*lo);float t=fract(h.z*91.7);t=t<.62?mix(5600.,11500.,t*t*2.6):mix(2900.,5400.,(t-.62)/.38);
  float g=exp(-r*r*1.35)+.035*exp(-r*.75);if(glint>0.){float even=smoothstep(.3,.08,abs(uPx*uPx/sqrt(det)-1.)+abs(aa-bb)/(aa+bb));vec2 w=abs(e)/px;float bs=sat((m/lo-9.)*.05)*even;g+=bs*glint*(exp(-w.x*w.x*1.8-w.y*.17)+exp(-w.y*w.y*1.8-w.x*.17))*.16;g+=bs*.01*exp(-r*.22);}
  s+=mix(vec3(1.),heat(t),.85)*m*g;}return s*gain*smoothstep(.6,.25,big);}`;
/** The real Milky Way (star counts by ESA Gaia, map by NASA), without its single stars. */
export const BAND = `uniform sampler2D uBand;vec3 band(vec3 d,vec3 a,vec3 b){float rr=max(dot(d.xy,d.xy),1e-4),cl=sqrt(rr);vec2 t=vec2(.5-atan(d.y,d.x)/(2.*PI),asin(clamp(d.z,-1.,1.))/(PI*.5)+.5);if(t.y<=0.||t.y>=1.)return vec3(0.);
 vec2 dx=vec2((d.y*a.x-d.x*a.y)/rr/(2.*PI),a.z/cl/(PI*.5)),dy=vec2((d.y*b.x-d.x*b.y)/rr/(2.*PI),b.z/cl/(PI*.5));vec3 c=textureGrad(uBand,t,dx,dy).rgb;return pow(c,vec3(2.4));}`;

/** Soft light spread, built from ever smaller copies. Returns a half-size picture to add on top. */
export class Bloom {
  private t: Target[] = []; private d: Prog; private u: Prog; private w = 0; private h = 0;
  constructor(private gl: GL, private n = 7) {
    this.d = prog(gl, HEAD + `uniform sampler2D uI;uniform vec2 uP;uniform float uTop;out vec4 o;vec3 s(float x,float y){return min(textureLod(uI,uv+uP*vec2(x,y),0.).rgb,vec3(uTop));}
void main(){o=vec4((s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(0.,0.)*.125)+(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125,1.);}`);
    this.u = prog(gl, HEAD + `uniform sampler2D uI,uS;uniform vec2 uP;uniform float uK;out vec4 o;vec3 s(float x,float y){return textureLod(uS,uv+uP*vec2(x,y),0.).rgb;}
void main(){vec3 c=s(0.,0.)*4.+(s(1.,0.)+s(-1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(1.,1.)+s(-1.,1.)+s(1.,-1.)+s(-1.,-1.);o=vec4(mix(textureLod(uI,uv,0.).rgb,c/16.,uK),1.);}`);
  }
  run(src: Tex, w: number, h: number, wide = 0.62): Tex {
    const gl = this.gl; if (w !== this.w || h !== this.h) { this.t.forEach((x) => drop(gl, x)); this.t = []; this.w = w; this.h = h; for (let i = 0; i < this.n * 2 - 1; i++) { const k = 2 ** ((i < this.n ? i : 2 * this.n - 2 - i) + 1); this.t.push(target(gl, Math.ceil(w / k), Math.ceil(h / k))); } }
    const n = this.n, t = this.t; for (let i = 0; i < n; i++) { const s = i ? t[i - 1] : { tex: [src], w, h }; this.d.use().tex("uI", 0, s.tex[0]).f("uP", 1 / s.w, 1 / s.h).f("uTop", i ? 1e4 : 60); pass(gl, t[i]); }
    for (let i = n; i < 2 * n - 1; i++) { const s = t[i - 1]; this.u.use().tex("uI", 0, t[2 * n - 2 - i].tex[0]).tex("uS", 1, s.tex[0]).f("uP", 1 / s.w, 1 / s.h).f("uK", wide); pass(gl, t[i]); }
    return t[2 * n - 2].tex[0];
  }
}

// --- Light paths. Table 1: 1/r and its slope along the path, by how close the light aims (rows) and the angle travelled (columns).
// Table 2: the angle at which the light has left again. Rows crowd around the aim where light circles the hole for ever.
const BC = 1.5 * Math.sqrt(3), KB = 60, NB = 320, NP = 1280, PM = 10.6;
function paths(gl: GL) {
  const a = new Float32Array(NB * 2 * NP * 2), out = new Float32Array(NB * 4), acc = (u: number) => -u + 1.5 * u * u, H = PM / (NP - 1);
  for (let j = 0; j < NB * 2; j++) {
    const far = j >= NB, w = (far ? j - NB : j) / (NB - 1), b = far ? BC + KB * Math.max(w, 1e-4) ** 3 : Math.max(0.02, BC - BC * Math.max(w, 1e-4) ** 3); let u = 0, v = 1 / b, end = 0;
    for (let i = 0; i < NP; i++) {
      const o = (j * NP + i) * 2; a[o] = u; a[o + 1] = v; if (u > 1.1) { v = 0; continue; } if (u < 0) { u = Math.max(-0.4, u + v * H); v -= 0.5 * H; continue; } // gone for good
      const u0 = u, v0 = v, h = H / 4; for (let k = 0; k < 4; k++) { const k1 = v, l1 = acc(u), k2 = v + h / 2 * l1, l2 = acc(u + h / 2 * k1), k3 = v + h / 2 * l2, l3 = acc(u + h / 2 * k2), k4 = v + h * l3, l4 = acc(u + h * k3); u += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); v += h / 6 * (l1 + 2 * l2 + 2 * l3 + l4); if (u > 1.1) break; }
      if (far && !end && u < 0 && u0 >= 0) { let t = u0 / (u0 - u); for (let k = 0; k < 4; k++) { const x = t * H, f = u0 + v0 * x + acc(u0) * x * x / 2 + (-v0 + 3 * u0 * v0) * x * x * x / 6; t -= f / ((v0 + acc(u0) * x) * H); } end = (i + t) * H; }
    }
    if (far) out[(j - NB) * 4] = end + 3 * Math.log(Math.max(w, 1e-4));
  }
  for (let j = 1; j >= 0; j--) out[j * 4] = 2 * out[(j + 1) * 4] - out[(j + 2) * 4];
  const lin = !!gl.getExtension("OES_texture_float_linear"), mk = (w: number, h: number, i: number, f: number, d: Float32Array, m: number): Tex => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, gl.FLOAT, d); wrap(gl, gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, m, m); return { t, kind: gl.TEXTURE_2D }; };
  return [mk(NP, NB * 2, lin ? gl.RG32F : gl.RG16F, gl.RG, a, gl.LINEAR), mk(NB, 1, gl.RGBA32F, gl.RGBA, out, gl.NEAREST)];
}
const PATH = `uniform sampler2D uPath,uExit;const float BC=${BC},KB=${KB}.,NB=${NB}.,NP=${NP}.,PM=${PM};
vec2 path(float b,float a){float v=b>BC?NB+pow((b-BC)/KB,1./3.)*(NB-1.):pow(max(BC-b,0.)/BC,1./3.)*(NB-1.);return textureLod(uPath,vec2((a/PM*(NP-1.)+.5)/NP,(v+.5)/(2.*NB)),0.).xy;}
float leave(float b){float w=pow((b-BC)/KB,1./3.),x=w*(NB-1.),i=min(floor(x),NB-2.);return mix(texelFetch(uExit,ivec2(i,0),0).r,texelFetch(uExit,ivec2(i+1.,0),0).r,x-i)-3.*log(max(w,1e-5));}`;

// --- The gas: threads drawn out by the turning disc, tiling both ways. r: threads, g: billows, b: fine streaks, a: clumps.
const GAS = HEAD + `out vec4 o;vec2 g2(vec2 p,vec2 n,float s){p=mod(p,n);float a=h12(p+s*17.31+.5)*6.2832;return vec2(cos(a),sin(a));}
float pn(vec2 p,vec2 n,float s){p*=n;vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),e=vec2(0,1);return 1.5*mix(mix(dot(g2(i,n,s),f),dot(g2(i+e.yx,n,s),f-e.yx),u.x),mix(dot(g2(i+e.xy,n,s),f-e.xy),dot(g2(i+1.,n,s),f-1.),u.x),u.y);}
float fb(vec2 p,vec2 n,float s,int k){float a=.5,r=0.;for(int i=0;i<k;i++){r+=a*pn(p,n,s+float(i));n*=2.;a*=.52;}return r;}
void main(){vec2 p=uv,w=vec2(fb(p,vec2(3,5),1.,4),fb(p,vec2(4,6),9.,4)),q=p+w*vec2(.07,.055);w=vec2(fb(q,vec2(6,14),21.,4),fb(q,vec2(6,16),31.,4));q+=w*vec2(.03,.018);
 float r=0.,a=.5,t=0.,pr=1.;vec2 n=vec2(3,12);for(int i=0;i<7;i++){float x=1.-abs(pn(q,n,40.+float(i)));x*=x;r+=a*x*pr;t+=a;pr=clamp(x*1.5,0.,1.);n*=vec2(1.9,2.);n=floor(n);a*=.62;}r/=t;
 float b=.5+.85*fb(q+.3,vec2(4,9),60.,7);float s=.5+.95*fb(p+w*.012,vec2(2,48),80.,5);float c=.5+fb(p+w*.05,vec2(2,3),95.,5);o=vec4(r,b,s,c);}`;

const FS = HEAD + HEAT + `uniform vec2 uRes,uC,uCam,uAge,uHalf;uniform vec4 uDye,uSeed,uHot,uFall;uniform mat3 uSky;uniform vec4 uRo;uniform int uFine;uniform float uTan,uD,uPx,uDop,uWhirl,uBright,uStars,uT0,uTint,uCold,uReach;uniform sampler2D uGas;out vec4 o;` + PATH + STARS + BAND + `
#define uRot mat2(uRo)
const float RI=2.85,RO=14.,HT=.022,LEAN=.36;
struct Ray{float b,c,sd,cd;vec2 v;};
// screen point -> closest aim of its light, and the angle already travelled when it passes the camera
Ray ray(vec2 p){float l=length(p)+1e-7,t=l*uTan,s=t/sqrt(1.+t*t);Ray r;r.v=p/l;r.b=max(uD*s/sqrt(1.-1./uD),.021);float x=asin(min(s,.999));for(int i=0;i<2;i++){float sn=sin(x),c=1.-cos(x);x-=(sn/r.b+c*c/(2.*r.b*r.b)-1./uD)/((1.-c)/r.b+c*sn/(r.b*r.b));}r.c=x;return r;}
float om(float r){return .70711*pow(r,-1.5);}
// where a ray meets the disc plane for the n-th time: 1/r, slope, angle around the disc
vec4 meet(vec2 p,float n){Ray r=ray(p);vec3 e2=vec3(-r.v.y*uCam.y,r.v.x,r.v.y*uCam.x);float a=atan(uCam.y,-r.v.y*uCam.x)+n*PI;vec2 u=path(r.b,r.c+a);vec3 x=cos(a)*vec3(uCam.x,0.,uCam.y)+sin(a)*e2;return vec4(u,atan(x.y,x.x),a);}
// one life of the gas: k.x copies around, k.y per step in log r; K leans the threads back even when young
vec4 gas(float r,float th,float q,vec4 g,vec2 k,float age,vec2 seed){const float K=5.;float w=om(r)*uWhirl,l=log(r),m=k.x/(2.*PI);vec2 t=vec2((th+K*l-w*age+q*.018)*m,l*k.y+q*.02*k.y)+seed;vec2 dr=vec2((K/r+1.5*w/r*age)*m,k.y/r);return textureGrad(uGas,t,vec2(g.y*m,0.)+dr*g.x,vec2(g.w*m,0.)+dr*g.z);}
// two ages of the same gas, faded into each other, so the threads wind up but never too far
vec4 mixed(float r,float th,float q,vec4 g,vec2 k){vec4 m=vec4(.5);float f=uHalf.x;return m+((gas(r,th,q,g,k,uAge.x,uSeed.xy)-m)*f+(gas(r,th,q,g,k,uAge.y,uSeed.zw)-m)*(1.-f))/sqrt(f*f+(1.-f)*(1.-f));}
vec3 glow(float t){vec3 c=pow(heat(t)*uDye.rgb,vec3(uDye.a));return c/dot(c,vec3(.25,.6,.15));}
vec4 broad(float r,float th,float n){float w=om(r)*uWhirl,l=log(r),f=uHalf.x;vec2 t=vec2((th+5.*l)/(2.*PI),l*.7),d=vec2(w/(2.*PI),0.);vec4 m=vec4(.5);return m+((textureLod(uGas,t-d*uAge.x+uSeed.xy,3.+n)-m)*f+(textureLod(uGas,t-d*uAge.y+uSeed.zw,3.+n)-m)*(1.-f))/sqrt(f*f+(1.-f)*(1.-f));}
void disc(vec2 p,vec2 px,float n,int N,inout vec3 L,inout float T){Ray r=ray(p);vec3 e1=vec3(uCam.x,0.,uCam.y),e2=vec3(-r.v.y*uCam.y,r.v.x,r.v.y*uCam.x);float a=atan(uCam.y,-r.v.y*uCam.x)+n*PI;vec2 u=path(r.b,r.c+a);if(u.x<-.06||u.x>.62)return;
 vec4 h0=vec4(u,0.,0.),hx=meet(p+uRot[0]*px.x,n),hy=meet(p+uRot[1]*px.y,n);vec3 P=cos(a)*e1+sin(a)*e2,Q=-sin(a)*e1+cos(a)*e2;float th0=atan(P.y,P.x),r0=1./max(u.x,.03);vec4 g=vec4(1./max(hx.x,.03)-r0,hx.z-th0,1./max(hy.x,.03)-r0,hy.z-th0);g.yw-=round(g.yw/(2.*PI))*2.*PI;g=clamp(g,vec4(-2.,-1.,-2.,-1.),vec4(2.,1.,2.,1.));
 float A=sqrt(uCam.y*uCam.y+r.v.y*r.v.y*uCam.x*uCam.x),mx=asin(min(HT*1.5/A,.97)),sg=mod(n,2.)<.5?1.:-1.,dd;N=int(clamp(2.*mx*(abs(u.y)+.35*u.x)/(max(u.x,.03)*.028),6.,float(N)));dd=2.*mx/float(N);float lam=r.b*uCam.x*r.v.x;vec2 a2=vec2(-u.x+1.5*u.x*u.x,u.y*(3.*u.x-1.));
 float stp=abs(u.y)*dd/max(u.x*u.x,.003)*.6*LEAN;g.xz=sign(g.xz)*sqrt(g.xz*g.xz+stp*stp*g.xz*g.xz/(dot(g.xz,g.xz)+1e-9));
 for(int i=0;i<N;i++){float d=(float(i)+.5)*dd-mx;if(a+d<.012)continue;float ui=u.x+d*(u.y+d*(a2.x*.5+d*a2.y/6.));if(ui<1./24.||ui>.55)continue;float ri=1./ui,du=u.y+d*(a2.x+d*a2.y*.5);vec3 X=P*cos(d)+Q*sin(d);float th=atan(X.y,X.x),q=-sg*A*sin(d)/HT;
  // threads shift less with height than they should, or a low view would smear them
  float tr=mix(r0,ri,LEAN),z=th-th0;z-=round(z/(2.*PI))*2.*PI;float tt=th0+z*LEAN;vec4 G=mixed(tr,tt,q,g,vec2(3.,3.1)),B=broad(ri,th,n);float ds=sqrt(ri*ri+du*du*ri*ri*ri*ri)*dd;
  float edge=ri+(B.g-.5)*4.5+(G.g-.5)*2.;float body=smoothstep(RI*.78,RI*1.08,ri+(G.r-.5)*.4)*(1.-smoothstep(RO*.6,RO*1.05,edge));
  // gas falling in from outside, along one trailing arm
  float arm=0.;if(uFall.w>0.){float x=th-uFall.x+1.9*log(ri/RO)+.5*(B.a-.5);x-=round(x/(2.*PI))*2.*PI;float w=x*ri*exp(.4*(1.-ri/RO));vec2 y=vec2(log(ri)*.7+uFall.z,w*.11);arm=uFall.w*exp(-w*w*.9)*smoothstep(uFall.y,uFall.y+4.,ri)*smoothstep(uReach,uReach*.62,ri)*pow(textureLod(uGas,y,1.5).r,2.)*1.3;}
  float th1=G.r*.6+G.g*.4,far=smoothstep(RI*1.2,RO*.8,ri);float up=.35+.8*G.g*B.g+.3*G.r,v=q/up;float den=(body*(mix(1.,.12,far)+1.5*smoothstep(.3,.75,th1)+.9*smoothstep(.45,.75,B.g))+arm)*exp(-v*v*1.9);if(den<.004)continue;
  float x=ri/RI,hot=pow(x,-.66)*pow(max(1.-.8*sqrt(1./max(x,1.)),.02)*1.9,.25)*(.8+.5*(G.r-.45)+.3*(B.g-.5));
  float gf=sqrt(max(1.-1.5/ri,.02))/(1.+om(ri)*lam);gf=pow(gf*1.12,uDop);hot*=gf;
  float I=pow(hot,4.2)*gf*(.12+2.6*G.r*G.r*G.r+.8*G.b*G.b*G.b)*(.45+1.1*B.a)*17.;vec3 c=glow(max(uT0*hot,uCold));
  // dust further out: dark by itself, lit from the bright middle
  float dust=smoothstep(RO*.3,RO*.9,ri+(B.g-.5)*7.+(G.g-.5)*3.),shade=dust<.01?0.:exp(-6.*max(0.,broad(ri*.9,th+.05,n).g*.6+G.g*.4-.4));
  c=c*I*mix(1.,.45,dust)+glow(uCold)*dust*shade*.03*pow(RO/ri,1.6)*(.3+G.r);
  if(uHot.w>0.){z=th-uHot.y-om(ri)*uWhirl*uHot.z;z-=round(z/(2.*PI))*2.*PI;float y=(ri-uHot.x)/.42,w=.5+uHot.z*.03;c+=glow(max(uT0*hot,uCold)*1.35)*uHot.w*exp(-y*y-z*z*ri*ri/(w*w))*(.15+3.*G.r*G.r)*7.*gf*gf;}
  float k=den*ds*mix(4.2,3.6,dust),s=1.-exp(-k);L+=T*c*s*(n>1.5?2.2:1.);T*=1.-s;if(T<.01)return;}}
vec3 back(vec2 p,vec2 px,Ray r){if(r.b<=BC+1e-5)return vec3(0.);float a=leave(r.b)-r.c;Ray k=ray(p*(1.+px.y/max(length(p),1e-6)));float da=leave(max(k.b,BC+2e-5))-k.c-a;float t=length(p)*uTan;
 vec3 e1=vec3(uCam.x,0.,uCam.y),e2=vec3(-r.v.y*uCam.y,r.v.x,r.v.y*uCam.x),n=cross(e1,e2);vec3 d=cos(a)*e1+sin(a)*e2,dr=(-sin(a)*e1+cos(a)*e2)*da,dt=n*sin(a)*px.y/max(length(p),px.y);
 // one pixel across and up, seen on the far sky
 vec2 u=r.v*uRot;vec3 X=uSky*(dr*u.x-dt*u.y),Y=uSky*(dr*u.y+dt*u.x);d=uSky*d;float z=uRes.y/1080.,sp=max(.62,.8*z);vec3 g=band(d,X,Y);float gl=dot(g,vec3(.33));
 vec3 s=(stars(d,X,Y,150.,1.,sat(.3+gl*3.)*uStars,.03,sp,0.)+stars(d,X,Y,64.,2.,.55*uStars,.09,sp,0.)+stars(d,X,Y,13.,3.,.6*uStars,.5,sp*1.15,1.));
 return s+mix(vec3(dot(g,vec3(.3,.5,.2))),g,.75)*vec3(.72,.86,1.22)*.36+vec3(.0007,.0009,.0016);}
vec3 trace(vec2 p,vec2 px,ivec3 N){vec3 L=vec3(0.);float T=1.;Ray r=ray(p);for(int n=0;n<3;n++){if(T<.01)break;disc(p,px,float(n),N[n],L,T);}return L*uBright+T*back(p,px,r);}
void main(){vec2 px=vec2(1./uRes.y),p=uRot*((uv-.5)*vec2(uRes.x/uRes.y,1.)*uTint-uC);px*=uTint;float b=ray(p).b;vec3 c=vec3(0.);
 // close to the shadow every image of the disc is squeezed into a few pixels: cut each pixel into thin slices there
 float e=uTan*uD*px.x;bool near=b>2.5-e&&b<3.4+e,ring=abs(b-2.62)<.05+e;int k=ring?18:near?6:1;vec2 v=normalize(p)*px.x*1.35;ivec3 N=ring?ivec3(12,8,5):near?ivec3(24,12,4):ivec3(uFine,18,4);
 for(int i=0;i<k;i++)c+=trace(p+v*((float(i)+.5)/float(k)-.5),px,N);c/=float(k);
 o=vec4(min(c,vec3(400.)),1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;uniform float uGlow;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb;c=mix(c,textureLod(uB,uv,0.).rgb,uGlow);vec2 e=uv-.5;c*=1.-.35*dot(e,e);o=vec4(grain(film(c*1.1,1.7),gl_FragCoord.xy),1.);}`;

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const R = Math.PI / 180, fr = (x: number) => x - Math.floor(x), rnd = (n: number) => fr(Math.sin(n * 127.1 + 11.7) * 43758.5453), TAU = 2 * Math.PI;
// How the Milky Way hangs behind the hole at the start: its bright middle lower left, the band rising to the right.
const MILKY = (() => { const c = norm([-0.9, -0.3, -0.2]), t = [0, 0.75, 0.66], k = dot(c, t), y = norm(t.map((v, i) => v - k * c[i])); return [c, y, cross(c, y)]; })();
/** Heat of the gas at the inner rim, the coldest it gets, then a dye (red, green, blue, strength). */
const LOOK: Record<string, number[]> = { real: [6900, 1500, 1, 1, 1, 1.1], ember: [4300, 1500, 1, 1, 1, 1.1], gold: [5600, 3300, 1, 0.95, 0.62, 1.15], blue: [17000, 8200, 0.8, 0.95, 1.12, 2.2], violet: [12000, 5400, 0.86, 0.55, 1.28, 1.6] };
const make: Make = async (gl) => {
  floats(gl); const g = prog(gl, GAS), p = prog(gl, FS), out = prog(gl, OUT), bloom = new Bloom(gl), [path, exit] = paths(gl), band = await picture(gl, "/scenes/space/bh-band.avif", { repeat: true });
  const gas = target(gl, 2048, 1024, { repeat: true, mip: true }); later(gl, () => { g.use(); pass(gl, gas); gl.deleteProgram(g.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gas.tex[0].t); gl.generateMipmap(gl.TEXTURE_2D); const a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 16); });
  let hdr: Target | null = null, clock = -1, swing = 0;
  return {
    draw(f) {
      const o = f.opts, sp = Number(o.speed ?? 1), ar = f.w / f.h, zoom = ar > 1.2 ? 1 : 1.2 / Math.max(0.45, ar); if (f.still || clock < 0) { clock = f.t * sp; swing = clock; } else { clock += f.dt * sp; swing += f.dt * sp; }
      const s = swing, dist = mix(46, 19, Number(o.size ?? 0.5)), D = dist * (1 + 0.05 * Math.sin(s * 0.021)), view = clamp(Number(o.angle ?? 9) + 2.2 * Math.sin(s * 0.027) + (f.y - 0.5) * 5, 2.5, 87) * R, az = s * 0.0035 + (f.x - 0.5) * 0.09, roll = (-11 + 2.5 * Math.sin(s * 0.019 + 1)) * R;
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); hdr = target(gl, f.w, f.h); }
      // two lives of the gas, half a life apart
      const LIFE = 34, c1 = clock / LIFE, c2 = c1 + 0.5, k = Math.sin(Math.PI * fr(c1)) ** 2, n1 = Math.floor(c1), n2 = Math.floor(c2) + 500;
      const hn = Math.floor(clock / 70), ha = clock - hn * 70 - 8, hot = ha < 0 || ha > 40 ? 0 : clamp(ha / 5) * clamp((40 - ha) / 22) ** 2, fn = Math.floor((clock + 20) / 150), fa = clock + 20 - fn * 150 - 50, fall = clamp(fa / 25) * clamp((95 - fa) / 35);
      const cr = Math.cos(roll), sr = Math.sin(roll), ca = Math.cos(az), sa = Math.sin(az), look = LOOK[String(o.color ?? "real")] ?? LOOK.real;
      p.use().tex("uPath", 0, path).tex("uExit", 1, exit).tex("uGas", 2, gas.tex[0]).tex("uBand", 3, band).f("uRes", f.w, f.h).f("uC", ar > 1.2 ? 0.2 * Math.min(ar, 2) - (f.x - 0.5) * 0.01 : 0, 0.02 - (f.y - 0.5) * 0.01).f("uTint", zoom).f("uCam", Math.cos(view), Math.sin(view)).f("uD", D).f("uTan", 0.72).f("uPx", (0.72 * zoom) / f.h).f("uReach", Math.min(22.5, D * 0.75)).i("uFine", f.h > 1500 ? 30 : 44)
        .f("uAge", LIFE * fr(c1), LIFE * fr(c2)).f("uHalf", k, 0).f("uSeed", rnd(n1), rnd(n1 + 0.3), rnd(n2), rnd(n2 + 0.3)).f("uWhirl", 1.6).f("uDop", o.doppler === false ? 0 : 0.55).f("uHot", 3.6 + 1.6 * rnd(hn), TAU * rnd(hn + 0.7), ha, hot).f("uFall", TAU * rnd(fn + 0.2) + clock * 0.02, mix(18, 6, clamp(fa / 50)), clock * 0.02, fall)
        .f("uBright", Number(o.bright ?? 0.5) * 2.4).f("uStars", Number(o.stars ?? 0.6)).f("uT0", look[0]).f("uCold", look[1]).f("uDye", look[2], look[3], look[4], look[5]).f("uRo", cr, sr, -sr, cr).m3("uSky", [0, 1, 2].map((i) => MILKY[i][0] * ca + MILKY[i][1] * sa).concat([0, 1, 2].map((i) => MILKY[i][1] * ca - MILKY[i][0] * sa), MILKY.map((v) => v[2]))); pass(gl, hdr);
      const b = bloom.run(hdr.tex[0], f.w, f.h); out.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, b).f("uGlow", 0.15); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
