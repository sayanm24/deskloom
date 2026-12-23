// Golden sea. A real wave spectrum summed on the graphics card (FFT), so waves cross, build and break
// the way water does. The ten patterns are ten sea states; blending their energy morphs one into the next.
import { clamp, dayPart, drop, FILM, floats, HEAD, mips, mix, noise3, pass, prog, Sky, SKY, smooth, target, wrap, type Make, type Target, type Tex } from "./core";

/** wind m/s, wind angle, two swells as [height, length, angle, how focused], sharpness of the crests */
interface State { name: string; u: number; a: number; s: [number, number, number, number]; s2: [number, number, number, number]; chop: number }
export const WAVES: State[] = [
  { name: "Morning glass", u: 2.6, a: 0.4, s: [0.35, 70, 0.1, 10], s2: [0.1, 34, -0.6, 6], chop: 0.85 },
  { name: "Silk ripples", u: 4.6, a: -0.5, s: [0.4, 48, -0.2, 6], s2: [0.2, 26, 0.7, 5], chop: 1.04 },
  { name: "Long swell", u: 3.4, a: 0.2, s: [2.1, 145, 0.05, 16], s2: [0.4, 60, -0.5, 6], chop: 1.16 },
  { name: "Crossing swells", u: 4.2, a: 0.7, s: [1.5, 96, 0.72, 14], s2: [1.4, 82, -0.76, 14], chop: 1.22 },
  { name: "Sea breeze", u: 7.4, a: -0.3, s: [0.7, 80, -0.1, 6], s2: [0.3, 40, 0.6, 5], chop: 1.28 },
  { name: "Trade wind", u: 10, a: 0.5, s: [1.3, 110, 0.35, 8], s2: [0.5, 52, -0.4, 6], chop: 1.34 },
  { name: "Groundswell lines", u: 4.8, a: -0.1, s: [3.2, 185, 0, 34], s2: [0.3, 58, 0.5, 6], chop: 1.34 },
  { name: "Whitecaps", u: 13, a: -0.55, s: [1.8, 120, -0.35, 8], s2: [0.7, 60, 0.4, 5], chop: 1.40 },
  { name: "Gale", u: 18, a: 0.25, s: [3.2, 165, 0.15, 8], s2: [1.2, 84, -0.5, 5], chop: 1.46 },
  { name: "After the storm", u: 5.6, a: 0.9, s: [3.4, 160, -0.2, 9], s2: [1.5, 98, 0.55, 7], chop: 1.28 },
];
const LEN = [397, 59, 8.7];
const SPEC = HEAD + `uniform highp sampler2D uG;uniform float uT,uM;uniform int N;uniform vec4 uW[2],uA[2],uB[2];uniform vec3 uL;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
const float G=9.81;
float spread(vec2 k,float a,float p){float c=dot(normalize(k),vec2(sin(a),cos(a)));return c>0.?pow(c,p)*(.32+.2*sqrt(p)):0.;}
float wind(vec2 k,vec4 w){float l=length(k),kp=G/(w.x*w.x)*.77,q=l/kp;float a=.0081*exp(-1.25/(q*q))/(2.*l*l*l*l);float r=(sqrt(q)-1.)/.09;a*=pow(2.6,exp(-.5*r*r));float p=mix(9.,1.6,smoothstep(1.,9.,q));float c=dot(normalize(k),vec2(sin(w.y),cos(w.y)));return a*(pow(max(c,0.),p)*(.32+.2*sqrt(p))+.05*smoothstep(3.,20.,q))*exp(-l*l*.000012);}
float swell(vec2 k,vec4 s){float l=length(k),kp=6.2832/s.y,x=log(l/kp)/.2;return s.x*s.x/16.*exp(-.5*x*x)/(.2*2.5066*l*l)*spread(k,s.z,s.w);}
float P(vec2 k){float r=0.;for(int i=0;i<2;i++)r+=(i==0?1.-uM:uM)*(wind(k,uW[i])+swell(k,uA[i])+swell(k,uB[i]));return r;}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int t=c.x/N;ivec2 q=ivec2(c.x-t*N,c.y);float L=uL[t],dk=2.*PI/L;vec2 n=vec2(q.x<N/2?q.x:q.x-N,q.y<N/2?q.y:q.y-N),k=n*dk;float l=length(k);
 float lo=t==0?0.:PI*float(N)/uL[t-1]*.45,hi=PI*float(N)/L*(t==2?1.:.45);if(l<1e-5||l<lo||l>=hi||q.x==N/2||q.y==N/2){o0=o1=vec4(0.);return;}
 ivec2 m=ivec2((N-q.x)%N+t*N,(N-q.y)%N);vec2 a=texelFetch(uG,c,0).rg*sqrt(P(k))*dk*.5,b=texelFetch(uG,m,0).rg*sqrt(P(-k))*dk*.5;b.y=-b.y;
 float w=sqrt(G*l*(1.+l*l*7.4e-5))*uT,cs=cos(w),sn=sin(w);vec2 h=vec2(a.x*cs+a.y*sn,a.y*cs-a.x*sn)+vec2(b.x*cs-b.y*sn,b.y*cs+b.x*sn);float ch=mix(uW[0].z,uW[1].z,uM);
 vec2 ih=vec2(-h.y,h.x);vec2 Dx=ih*k.x/l*ch,Dz=ih*k.y/l*ch,sx=ih*k.x,sz=ih*k.y;vec2 xx=-h*k.x*k.x/l*ch,zz=-h*k.y*k.y/l*ch,xz=-h*k.x*k.y/l*ch;
 #define PK(A,B) vec2(A.x-B.y,A.y+B.x)
 o0=vec4(PK(h,Dx),PK(Dz,xz));o1=vec4(PK(sx,sz),PK(xx,zz));}`;
const FFT = HEAD + `uniform highp sampler2D u0,u1;uniform int N,uSub,uV;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int t=c.x/N,i=uV==1?c.y:c.x-t*N,h=uSub/2,e=(i/uSub)*h+i%h;ivec2 a=uV==1?ivec2(c.x,e):ivec2(e+t*N,c.y),b=a+(uV==1?ivec2(0,N/2):ivec2(N/2,0));
 float g=2.*PI*float(i%uSub)/float(uSub);vec2 w=vec2(cos(g),sin(g));vec4 p=texelFetch(u0,b,0),q=texelFetch(u1,b,0);
 o0=texelFetch(u0,a,0)+vec4(w.x*p.x-w.y*p.y,w.y*p.x+w.x*p.y,w.x*p.z-w.y*p.w,w.y*p.z+w.x*p.w);o1=texelFetch(u1,a,0)+vec4(w.x*q.x-w.y*q.y,w.y*q.x+w.x*q.y,w.x*q.z-w.y*q.w,w.y*q.z+w.x*q.w);}`;
const SPLIT = HEAD + `uniform highp sampler2D u0,u1,uOld;uniform int N,uC;uniform float uDt,uFoam;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){ivec2 c=ivec2(gl_FragCoord.xy)+ivec2(uC*N,0);vec4 a=texelFetch(u0,c,0),b=texelFetch(u1,c,0);float J=(1.+b.z)*(1.+b.w)-a.w*a.w;float old=texture(uOld,uv).a*exp(-uDt*(uC==0?.32:.55));
 float f=max(old,clamp((uFoam-J)*3.6,0.,1.));o0=vec4(a.y,a.x,a.z,J);o1=vec4(b.xy/max(vec2(.35),1.+b.zw),b.x*b.x+b.y*b.y,f);}`;
// Clouds over the sea, used at half size for the view and small for what the water mirrors.
const CLOUD = `uniform sampler3D uN3;uniform vec3 uS,uSun,uAmb;uniform float uT,uCov;
float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
float lod=0.;
float dens(vec3 p,bool f){float h=(p.y-1100.)/1900.;if(h<0.||h>1.)return 0.;vec3 w=vec3(uT*7.,0.,-uT*10.);vec3 q=(p+w)*.00023+vec3(0.,0.,h*.12);vec2 c2=(p.xz+w.xz)*.000047;float m=textureLod(uN3,vec3(c2,.37),0.).a*.62+textureLod(uN3,vec3(c2*2.7,.71),0.).a*.38;float cv=smoothstep(.68-.34*uCov,.8-.3*uCov,m);cv*=smoothstep(3300.,7600.,length(p.xz));if(cv<=0.)return 0.;
 vec4 n=textureLod(uN3,q,0.);float b=clamp((n.r-.3)/.55,0.,1.);float ht=.25+.75*cv,x=h/ht;float g=smoothstep(0.,.09,h)*clamp((1.-x)*1.5,0.,1.);float d=clamp((b*sqrt(g)-(1.-cv*.86))/max(cv*.86,.05),0.,1.);if(d<=0.)return 0.;
 if(f){vec3 e=q*4.3+vec3(0.,-uT*.004,0.);e+=(textureLod(uN3,e*.7,0.).a-.5)*.16;float t=textureLod(uN3,e,lod).b*.48+textureLod(uN3,e*2.9+.3,lod+1.5).b*.33+textureLod(uN3,e*8.3+.6,lod+3.).b*.19;t=mix(1.-t,t,clamp(h*7.,0.,1.));float k=(1.-t)*.78;d=clamp((d-k*(1.-d*.55))/(1.-k*.8),0.,1.);}return d*mix(.45,1.,clamp(h*3.,0.,1.));}
vec4 cloud(vec3 d,float j,int n){if(d.y<.012)return vec4(0,0,0,1);float a=1100./d.y,b=min(3000./d.y,a+18000.);if(a>70000.)return vec4(0,0,0,1);float mu=dot(d,uS),ph=mix(hg(mu,.8),hg(mu,-.2),.45)*4.2+.12,big=(b-a)/float(n)*1.6,fine=max(big*.2,16.),T=1.,t=a+big*j,dt=big;vec3 L=vec3(0.);int miss=9;
 for(int i=0;i<n*3;i++){if(t>b||T<.012)break;vec3 p=d*t;lod=max(0.,log2(t*.0011*.00023*4.3*64.));float e=dens(p,miss<6);if(miss>=6){if(e>0.){miss=0;t-=big*.85;dt=fine;continue;}t+=big;continue;}
  if(e>.002){miss=0;float l=0.;for(int k=1;k<6;k++)l+=dens(p+uS*(30.*float(k*k)),k<3)*30.*float(2*k-1);float h=(p.y-1100.)/1900.;
   vec3 c=uSun*(ph*exp(-l*.022)+.2*exp(-l*.0052)+.07*exp(-l*.0013))*(1.-.55*exp(-e*9.))*1.75+uAmb*(.5+1.*h);float s=1.-exp(-e*dt*.026);L+=T*s*c;T*=1.-s;}else miss++;t+=dt;dt=min(dt*1.02,big);}
 float hz=exp(-a*.000032);return vec4(L*hz,mix(1.,T,hz));}
vec4 high(vec3 d){if(d.y<.02)return vec4(0,0,0,1);vec2 p=d.xz/(d.y+.03)*.5+vec2(uT*.0016,0.);float w=texture(uN3,vec3(p*.09,.2)).a;p+=w*.6;float n=texture(uN3,vec3(p.x*.12,p.y*.55,.6)).r*.6+texture(uN3,vec3(p.x*.4,p.y*1.7,.3)).a*.4;float a=smoothstep(.5,.86,n)*smoothstep(.36,.6,w)*.42*smoothstep(.03,.2,d.y);return vec4((uSun*(.16+hg(dot(d,uS),.7)*1.6)+uAmb)*a,1.-a);}
`;
const VIEWC = HEAD + CLOUD + `uniform sampler2D uOld;uniform float uKeep,uFrame,uAsp,uTan;uniform vec2 uCam;uniform int uEnv;out vec4 o;
void main(){vec3 d;if(uEnv==1){float a=(uv.x-.5)*2.*PI,e=uv.y*uv.y*PI*.5;d=vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e));}else d=normalize(vec3((uv.x-.5)*2.*uTan*uAsp+uCam.x,(uv.y-.5)*2.*uTan+uCam.y,-1.));
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803);vec4 c=cloud(d,j,uEnv==1?12:36),h=high(d);c=vec4(c.rgb+h.rgb*c.a,c.a*h.a);o=mix(c,texture(uOld,uv),uKeep);}`;
const ENV = HEAD + SKY + `uniform sampler2D uCl;uniform vec3 uSun;uniform float uNight;out vec4 o;void main(){float a=(uv.x-.5)*2.*PI,e=uv.y*uv.y*PI*.5;vec3 d=vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e));vec4 c=texture(uCl,uv);o=vec4((sky(d)+vec3(.002,.0034,.0075)*uNight)*c.a+c.rgb,1.);}`;
const BACK = HEAD + SKY + `uniform sampler2D uCl;uniform vec3 uS,uSun;uniform float uAsp,uTan,uNight,uT,uDisc;uniform vec2 uCam;out vec4 o;
void main(){vec3 d=normalize(vec3((uv.x-.5)*2.*uTan*uAsp+uCam.x,(uv.y-.5)*2.*uTan+uCam.y,-1.));vec4 c=vec4(0.);vec2 t=1.1/vec2(textureSize(uCl,0));for(int i=-1;i<2;i++)for(int k=-1;k<2;k++)c+=texture(uCl,uv+vec2(i,k)*t)*(i==0?2.:1.)*(k==0?2.:1.)/16.;
 vec3 s=sky(vec3(d.x,max(d.y,.0015),d.z));float mu=dot(d,uS);float ta=c.a*c.a;s+=uSun*uDisc*smoothstep(.999955,.999972,mu)*140.*ta*ta;s+=uSun*uDisc*(pow(max(mu,0.),900.)*.5+pow(max(mu,0.),60.)*.03);
 if(uNight>0.){vec2 p=vec2(atan(d.x,-d.z),d.y)*210.,i=floor(p);vec2 r=h22(i);s+=(vec3(.0022,.0036,.0078)+mix(vec3(1.,.85,.7),vec3(.7,.82,1.),r.x)*pow(h12(i+3.),46.)*smoothstep(.17,0.,length(fract(p)-.5-(r-.5)*.6))*(.8+.2*sin(uT*3.+r.y*60.))*1.6*smoothstep(0.,.12,d.y))*uNight;}
 o=vec4(s*c.a+c.rgb,1.);}`;
const SEAVS = `#version 300 es
precision highp float;layout(location=0)in vec2 g;uniform sampler2D uD0,uD1,uD2;uniform vec3 uL;uniform float uAsp,uTan,uH,uFar;uniform vec2 uCam,uOff;out vec2 wp;out vec3 vp;out float vh;
void main(){float dn=mix(.0009,uTan-uCam.y+.6,g.y*g.y*(.35+.65*g.y));vec3 d=vec3((g.x*1.6)*uTan*uAsp+uCam.x,-dn,-1.);float t=uH/dn;vec2 p=d.xz*t;float s=length(p);if(s>uFar){p*=uFar/s;s=uFar;}
 vec2 q=p+uOff;float tx=s*dn*.0+s*.0022;vec3 D=textureLod(uD0,q/uL.x,max(0.,log2(tx*2.*float(textureSize(uD0,0).x)/uL.x))).xyz+textureLod(uD1,q/uL.y,max(0.,log2(tx*2.*float(textureSize(uD1,0).x)/uL.y))).xyz*exp(-s*.0022)+textureLod(uD2,q/uL.z,1.).xyz*exp(-s*.03);
 D*=mix(1.,.0,smoothstep(uFar*.75,uFar,s));vec3 w=vec3(p.x+D.x,D.y,p.y+D.z);wp=q;vp=w-vec3(0.,uH,0.);vh=D.y;vec3 v=vp;float z=-v.z;gl_Position=vec4((v.x-uCam.x*z)/(uTan*uAsp),(v.y-uCam.y*z)/uTan,(z*1.0001-.4),z);}`;
const SEAFS = HEAD + SKY + `in vec2 wp;in vec3 vp;in float vh;uniform sampler2D uS0,uS1,uS2,uEnvT,uF0;uniform sampler3D uN3;uniform vec3 uL,uS,uSun,uAmb;uniform float uVar,uHs,uFoamy,uNight,uT;out vec4 o;
vec3 env(vec3 d,float l){float a=atan(d.x,-d.z)/(2.*PI)+.5,e=asin(clamp(d.y,0.,1.))/(PI*.5);return textureLod(uEnvT,vec2(a,sqrt(e)),l).rgb;}
void main(){float s=length(vp);vec3 V=-vp/s;vec2 dx=dFdx(wp),dy=dFdy(wp);float fp=max(length(dx),length(dy));vec4 a=texture(uS0,wp/uL.x),b=texture(uS1,wp/uL.y),c=texture(uS2,wp/uL.z);
 vec4 b2=texture(uS2,wp.yx/uL.z*.37+.2);vec2 sl=a.xy+b.xy+c.xy*.9+b2.yx*.32;float lost=max(0.,a.z-dot(a.xy,a.xy))+max(0.,b.z-dot(b.xy,b.xy))+max(0.,c.z-dot(c.xy,c.xy));float v2=clamp(lost*.5+.00022+uVar*.12*smoothstep(.0,.25,fp),.00022,.045);
 vec3 n=normalize(vec3(-sl.x,1.,-sl.y));float nv=dot(n,V);if(nv<.02){n=normalize(n+V*(.02-nv));nv=.02;}float sg=sqrt(v2);
 float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));vec3 r=reflect(-V,n);r.y=abs(r.y)+sg*.32*(1.-nv);r=normalize(r);vec3 refl=env(r,clamp(log2(1.+sg*46.),0.,6.));
 vec3 h=normalize(V+uS);float nh=max(dot(n,h),1e-3),al=2.*v2,t2=(1.-nh*nh)/(nh*nh);float D=exp(-t2/al)/(PI*al*nh*nh*nh*nh);float vhh=max(dot(V,h),0.);float sp=(.02+.98*pow(1.-vhh,5.))*D/(4.*max(nv,.09));
 vec3 deep=vec3(.0035,.019,.031),tur=vec3(.018,.115,.108);float crest=max(0.,vh/max(uHs,.35)+.12);float back=pow(max(dot(uS,-V),0.),4.);float sss=(1.5*crest*back*pow(.5-.5*dot(uS,n),2.)+.035*crest)*clamp(.3+uHs*.4,0.,1.1);
 vec3 body=deep*(uSun*.16*max(uS.y,.05)*4.+uAmb*3.)+tur*(uSun*sss*.75+uAmb*crest*.4);vec3 col=mix(body,refl,F)+uSun*min(sp,60.)*1.;
 float fm=clamp(a.a*(.3+.5*b.a)+b.a*.42*exp(-s*.003),0.,1.)*uFoamy;if(fm>.004){vec2 q=wp+(vec2(texture(uN3,vec3(wp*.013,.1)).a,texture(uN3,vec3(wp*.013,.6)).a)-.5)*9.;float w=1.-texture(uN3,vec3(q*.031,uT*.006)).b,w2=1.-texture(uN3,vec3(q*.097,uT*.012)).b,w3=1.-texture(uN3,vec3(q*.33,.5)).b;float pt=clamp((w*.3+w2*.42+w3*.28-.38)*2.6,0.,1.);float m=smoothstep(1.-fm*1.05,1.22-fm*.55,pt)*smoothstep(.0,.1,fm)*(.55+.45*w3);m=mix(m,fm*.38,smoothstep(90.,700.,s));
  vec3 fc=vec3(.86,.9,.92)*(uSun*(max(dot(n,uS),0.)*.8+.12)+uAmb*2.1)*(.62+.38*w3);col=mix(col,fc,clamp(m,0.,.88));}
 float hz=1.-exp(-pow(s*.00021,1.35));col=mix(col,sky(normalize(vec3(-V.x,.012,-V.z)))+vec3(.0022,.0036,.0078)*uNight,hz*.92);o=vec4(col,1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uBl;uniform float uExp;uniform vec2 uSp;uniform vec3 uSun;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb;c=mix(c,textureLod(uBl,uv,1.5).rgb*.4+textureLod(uBl,uv,3.5).rgb*.35+textureLod(uBl,uv,5.).rgb*.25,.055);vec2 e=uv-.5;c*=uExp*(1.-.5*dot(e,e));o=vec4(grain(film(c,1.15),gl_FragCoord.xy),1.);}`;
const COPY = HEAD + `uniform sampler2D uI;out vec4 o;void main(){vec3 c=min(texture(uI,uv).rgb,vec3(60.));o=vec4(c,1.);}`;
export const SEA_TIMES: Record<string, number> = { sunrise: 0.045, golden: 0.085, noon: 0.4, evening: 0.9, sunset: 0.98, night: 1.42 };

const make: Make = async (gl) => {
  floats(gl); const big = gl.canvas.width > 1300, N = big ? 512 : 256, W = N * 3, bits = Math.log2(N);
  const spec = prog(gl, SPEC), fft = prog(gl, FFT), split = prog(gl, SPLIT), vc = prog(gl, VIEWC), envp = prog(gl, ENV), back = prog(gl, BACK), sea = prog(gl, SEAFS, SEAVS), out = prog(gl, OUT), copy = prog(gl, COPY), n3 = noise3(gl, 64, 4), sky = new Sky(gl);
  const g = new Float32Array(W * N * 2); let sd = 987654321; const rnd = () => { sd ^= sd << 13; sd ^= sd >>> 17; sd ^= sd << 5; return (sd >>> 0) / 4294967296; };
  for (let i = 0; i < g.length; i += 2) { const r = Math.sqrt(-2 * Math.log(rnd() + 1e-9)), a = rnd() * 6.2831853; g[i] = r * Math.cos(a); g[i + 1] = r * Math.sin(a); }
  const gt: Tex = { t: gl.createTexture()!, kind: gl.TEXTURE_2D }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gt.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, W, N, 0, gl.RG, gl.FLOAT, g); wrap(gl, gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.NEAREST, gl.NEAREST);
  let A = target(gl, W, N, { n: 2, float: true, near: true }), B = target(gl, W, N, { n: 2, float: true, near: true });
  let cas = LEN.map(() => target(gl, N, N, { n: 2, repeat: true, mip: true })), was = LEN.map(() => target(gl, N, N, { n: 2, repeat: true, mip: true }));
  const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an) for (const c of [...cas, ...was]) { gl.bindTexture(gl.TEXTURE_2D, c.tex[1].t); gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
  const gx = big ? 640 : 320, gy = big ? 420 : 220, pts = new Float32Array((gx + 1) * (gy + 1) * 2), idx = new Uint32Array(gx * gy * 6);
  for (let j = 0, k = 0; j <= gy; j++) for (let i = 0; i <= gx; i++) { pts[k++] = (i / gx) * 2 - 1; pts[k++] = j / gy; }
  for (let j = 0, k = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const a = j * (gx + 1) + i, b = a + gx + 1; idx.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
  const none = gl.createVertexArray(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(none);
  let ca: Target | null = null, cb: Target | null = null, hdr: Target | null = null, bl: Target | null = null, dep: WebGLRenderbuffer | null = null, fr = 0, ea = target(gl, 192, 96), eb = target(gl, 192, 96), cam = 3; const ev = target(gl, 256, 128, { mip: true });
  gl.bindTexture(gl.TEXTURE_2D, ev.tex[0].t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  const now = (f: { t: number; opts: Record<string, unknown> }) => { const w = String(f.opts.wave ?? "loop"); if (w !== "loop") { const i = clamp(+w, 0, 9); return [i, i, 0]; } const hold = Number(f.opts.hold ?? 45), c = f.t / hold + 4, i = Math.floor(c) % 10; return [i, (i + 1) % 10, smooth(0.62, 1, c % 1)]; };
  return {
    label: (f) => { const [a, b, m] = now(f); return f.opts.waveName ? WAVES[m > 0.5 ? b : a].name : ""; },
    draw(f) {
      const [ia, ib, m] = now(f), P = [WAVES[ia], WAVES[ib]], T = dayPart(f, SEA_TIMES, 0.05), day = T <= 1, q = T - 1, mi = (fn: (s: State) => number) => mix(fn(P[0]), fn(P[1]), m);
      const el = (day ? Math.sin(T * Math.PI) * 62 : -Math.sin(q * Math.PI) * 45) * (Math.PI / 180), az = ((T < 0.5 || T > 1.5 ? -9 : 8) * Math.PI) / 180, S = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; sky.update(S, 0.01, 1.1);
      const moon = day ? 0 : smooth(0.08, 0.2, q) * smooth(0.92, 0.8, q), night = day ? 0 : smooth(0.03, 0.17, q) * smooth(0.97, 0.83, q), me = (0.12 + 0.3 * Math.sin(q * Math.PI)), ma = 0.12, D = moon > 0 ? [Math.sin(ma) * Math.cos(me), Math.sin(me), -Math.cos(ma) * Math.cos(me)] : S;
      const sun = moon > 0 ? [0.05, 0.06, 0.077].map((v) => v * moon) : sky.sun.map((v) => v * 7.4 * (day ? 1 : 0)), up = clamp(Math.sin(el) * 1.6), tw = smooth(-0.28, 0.02, el), amb = [mix(0.2, 0.34, up), mix(0.23, 0.5, up), mix(0.38, 0.86, up)].map((v, i) => v * 0.5 * tw * tw * (0.7 + 1.1 * clamp(el * 3)) + [0.0022, 0.0032, 0.0056][i] * night);
      const hs = Math.hypot(mi((s) => s.s[0]), mi((s) => s.s2[0]), mi((s) => 0.0246 * s.u * s.u)), u = mi((s) => s.u), cov = Number(f.opts.clouds ?? 0.5), ar = f.w / f.h, tan = 0.42, ct: [number, number] = [(f.x - 0.5) * 0.05, 0.06 + (f.y - 0.5) * 0.03], off = [(f.x - 0.5) * 1.6, -f.t * 0.35];
      const goal = 2.4 + hs * 0.5; cam += (goal - cam) * (f.still ? 1 : Math.min(1, f.dt * 0.6));
      const vs = Math.min(0.5, 1200 / f.w), CW = Math.round(f.w * vs), CH = Math.round(f.h * vs), fresh = !ca || ca.w !== CW || ca.h !== CH;
      if (fresh) { for (const t of [ca, cb, hdr, bl]) drop(gl, t); if (dep) gl.deleteRenderbuffer(dep); ca = target(gl, CW, CH); cb = target(gl, CW, CH); hdr = target(gl, f.w, f.h); bl = target(gl, f.w / 4, f.h / 4, { mip: true }); dep = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, dep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, hdr.w, hdr.h); gl.bindFramebuffer(gl.FRAMEBUFFER, hdr.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dep); }
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(none);
      // Waves. A single frame has no past, so foam gets a short run-up.
      const waves = (t: number, dt: number) => {
        spec.use().tex("uG", 0, gt).i("N", N).f("uT", t).f("uM", m).f("uL", LEN[0], LEN[1], LEN[2]); P.forEach((s, i) => { spec.f(`uW[${i}]`, s.u, s.a, s.chop, 0).f(`uA[${i}]`, ...s.s).f(`uB[${i}]`, ...s.s2); }); pass(gl, A);
        fft.use().i("N", N); for (const v of [0, 1]) { fft.i("uV", v); for (let b = 1; b <= bits; b++) { fft.i("uSub", 1 << b).tex("u0", 0, A.tex[0]).tex("u1", 1, A.tex[1]); pass(gl, B); [A, B] = [B, A]; } }
        [cas, was] = [was, cas]; split.use().i("N", N).f("uDt", dt).f("uFoam", mix(0.62, 0.93, smooth(5, 17, u))); for (let c = 0; c < 3; c++) { split.i("uC", c).tex("u0", 0, A.tex[0]).tex("u1", 1, A.tex[1]).tex("uOld", 2, was[c].tex[1]); pass(gl, cas[c]); cas[c].tex.forEach((t) => mips(gl, t)); }
      };
      if (fresh || f.still) for (let i = 8; i > 0; i--) waves(f.t - i * 0.25, 0.25); waves(f.t, f.dt);
      const c = (p: ReturnType<typeof prog>) => p.f("uS", D[0], D[1], D[2]).f("uSun", sun[0], sun[1], sun[2]).f("uAmb", amb[0], amb[1], amb[2]).f("uT", f.t);
      const view = (p: ReturnType<typeof prog>) => p.f("uAsp", ar).f("uTan", tan).f("uCam", ct[0], ct[1]);
      const many = fresh || f.still ? 14 : 1; for (let i = 0; i < many; i++) { [ca, cb] = [cb!, ca!]; view(c(vc.use())).tex("uN3", 0, n3).tex("uOld", 1, cb.tex[0]).f("uCov", cov).f("uFrame", fr++ % 64).f("uKeep", many > 1 ? i / (i + 1) : 0.93).i("uEnv", 0); pass(gl, ca); [ea, eb] = [eb, ea]; vc.i("uEnv", 1).tex("uOld", 1, eb.tex[0]); pass(gl, ea); }
      envp.use().tex("uSky", 0, sky.t.tex[0]).tex("uCl", 1, ea.tex[0]).f("uNight", night); pass(gl, ev); mips(gl, ev.tex[0]);
      view(c(back.use())).tex("uSky", 0, sky.t.tex[0]).tex("uCl", 1, ca!.tex[0]).f("uNight", night).f("uDisc", moon > 0 ? 0.35 : 1); pass(gl, hdr);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao); view(c(sea.use())).f("uL", LEN[0], LEN[1], LEN[2]).f("uH", cam).f("uFar", 9000).f("uOff", off[0], off[1]).f("uVar", 0.003 + 0.00512 * u).f("uHs", hs).f("uFoamy", smooth(4.5, 9, u)).f("uNight", night).tex("uSky", 0, sky.t.tex[0]).tex("uEnvT", 1, ev.tex[0]).tex("uN3", 2, n3);
      cas.forEach((t, i) => sea.tex("uD" + i, 3 + i, t.tex[0]).tex("uS" + i, 6 + i, t.tex[1])); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); gl.bindVertexArray(none); gl.disable(gl.DEPTH_TEST);
      copy.use().tex("uI", 0, hdr!.tex[0]); pass(gl, bl); mips(gl, bl!.tex[0]);
      out.use().tex("uI", 0, hdr!.tex[0]).tex("uBl", 1, bl!.tex[0]).f("uExp", mix(mix(1.35, 0.72, clamp(el * 2.4)), 8, night) * mix(1, 1.6, smooth(0.03, -0.1, el) * (1 - night))); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
