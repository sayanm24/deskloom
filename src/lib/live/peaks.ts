// Mirror lake. The mountains are photographed once (tools/bake) as colour, slope, depth and
// "when does the sun reach this rock", so the light can move across them live at full sharpness.
import { clamp, dayPart, drop, FILM, floats, HEAD, mips, mix, noise3, pass, picture, prog, Sky, SKY, smooth, target, type Make, type Target } from "./core";

const VIEW = `uniform vec2 uFit,uShift;const float TA=.600861,HZ=.30;
vec2 im(vec2 v){return (v-.5)*uFit+.5+uShift;}
vec3 ray(vec2 q){return normalize(vec3((q.x-.5)*2.*TA,(q.y-HZ)*1.125*TA,-1.));}
vec2 un(vec3 d){float k=1./max(-d.z,.02);return vec2(d.x*k/(2.*TA)+.5,d.y*k/(1.125*TA)+HZ);}
float far(float e){return 60.*exp(e*5.4524);}`;
// Mist in the valleys, a cloud cap on the summit and clouds in the sky. Half size, smoothed over time.
const VOL = HEAD + SKY + VIEW + `uniform sampler2D uD,uOld;uniform sampler3D uN3;uniform vec3 uS,uSun,uAmb;uniform float uT,uFrame,uMist,uCloud,uKeep;uniform vec2 uRes;out vec4 o;
float mist(vec3 p,float t){float h=p.y;float a=textureLod(uN3,vec3(p.x*.00034+t*.0016,h*.0009-t*.0006,p.z*.00034),0.).r,b=textureLod(uN3,vec3(p.x*.0014+t*.005,h*.0026-t*.002,p.z*.0014),0.).b;
 float n=a+.35*(b-.5);float v=smoothstep(.56,.72,n+.02)*exp(-max(h-20.-150.*(a-.45),0.)/60.)*.62;float w=smoothstep(.57,.7,n)*exp(-pow((h-640.-260.*(a-.5))/150.,2.))*.35;
 vec3 c=(p-vec3(650.,2230.,-7900.))/vec3(1900.,430.,1500.);float k=smoothstep(1.,.2,length(c))*smoothstep(.52,.76,n+.06);return (v+w*.7)*uMist+k*1.5*uMist;}
float puff(vec3 p,float t,bool f){float h=(p.y-3700.)/1900.;if(h<0.||h>1.)return 0.;vec3 q=p*.000105+vec3(t*.0021,0.,t*.0005);float c=textureLod(uN3,q*vec3(1.,1.6,1.),0.).r,m=textureLod(uN3,q*.27+.3,0.).a;float d=c-mix(.8,.36,uCloud*(.35+1.3*smoothstep(.35,.65,m)))-pow(abs(h-.35)*1.35,2.)*.55;
 if(f&&d>0.)d-=(1.-textureLod(uN3,q*5.3+vec3(t*.004,0.,0.),0.).b)*.16;return clamp(d*4.2,0.,1.);}
float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
void main(){vec2 q=im(uv);vec3 d=ray(q);vec4 D=texture(uD,q);float cov=D.g,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803);float end=mix(13000.,far(D.r),step(.5,cov));vec3 L=vec3(0.);float T=1.,mu=dot(d,uS);float ph=mix(hg(mu,.72),hg(mu,-.15),.5)*5.+.2;
 if(d.y>-.012){float s=900.;for(int i=0;i<18;i++){float n=900.*pow(14.4,(float(i)+1.)/18.),m=mix(s,min(n,end),j);if(s>end)break;float dt=min(n,end)-s;vec3 p=vec3(0.,5.5,0.)+d*m;float e=mist(p,uT)*.0016;
  if(e>1e-6){float sh=exp(-mist(p+uS*170.,uT)*.0016*420.);vec3 c=uSun*ph*sh+uAmb*1.05;float a=1.-exp(-e*dt);L+=T*a*c;T*=1.-a;}s=n;}}
 if(cov<.98&&d.y>.02){float a0=3700./d.y,a1=min(5600./d.y,60000.);vec3 cl=vec3(0.);float Tc=1.;float dt=(a1-a0)/28.;if(a0<60000.)for(int i=0;i<28;i++){vec3 p=d*(a0+(float(i)+j)*dt);float e=puff(p,uT,true);if(e>.001){float l=0.;for(int k=1;k<5;k++)l+=puff(p+uS*(110.*float(k*k)),uT,k<2)*110.*float(2*k-1);
   vec3 c=uSun*ph*(exp(-l*.0052)+.32*exp(-l*.0013))*(1.-.55*exp(-e*5.))*1.5+uAmb*(.55+.5*clamp((p.y-3700.)/1900.,0.,1.));float a=1.-exp(-e*dt*.0045);cl+=Tc*a*c;Tc*=1.-a;if(Tc<.02)break;}}
  float hz=exp(-a0*.000045);cl=mix(sky(d)*(1.-Tc),cl,hz);L+=T*cl;T*=Tc;}
 vec4 n=vec4(L,T),h=texture(uOld,uv);o=mix(n,h,uKeep);}`;
const LAND = HEAD + SKY + VIEW + `uniform sampler2D uC,uNm,uL,uD,uVol;uniform sampler3D uN3;uniform vec3 uS,uSun,uAmb,uM;uniform float uT,uP,uNight,uWind,uCloud;out vec4 o;
vec3 stars(vec3 d){vec3 c=vec3(0.);for(int k=0;k<2;k++){float s=k==0?170.:330.;vec2 p=vec2(atan(d.x,-d.z),d.y*1.1)*s,i=floor(p),f=fract(p)-.5;vec2 r=h22(i+float(k)*9.);float m=pow(h12(i+3.3),k==0?60.:34.);c+=mix(vec3(1.,.82,.66),vec3(.7,.82,1.),r.x)*m*smoothstep(.16,.0,length(f-(r-.5)*.6))*(.75+.25*sin(uT*(2.+r.y*4.)+r.x*40.))*(k==0?2.6:1.1);}
 float b=dot(d,normalize(vec3(.55,.52,.66)));float n=texture(uN3,d*.9).a,n2=texture(uN3,d*2.3).a;c+=vec3(.42,.5,.72)*exp(-b*b*22.)*(.04+.35*pow(n,2.2))*smoothstep(.75,.3,n2+.2*exp(-b*b*160.))*.5;return c;}
void main(){vec2 q=im(uv);vec3 d=ray(q);vec4 D=texture(uD,q);float cov=smoothstep(.12,.88,D.g);vec3 bg=sky(vec3(d.x,max(d.y,.002),d.z))+vec3(.0022,.0036,.0078)*uNight+stars(d)*uNight*smoothstep(0.,.12,d.y);vec3 c=bg;
 if(cov>0.){vec3 a=texture(uC,q).rgb;a*=a;vec3 n=texture(uNm,q).xyz*2.-1.;n.z=-n.z;n=normalize(n);vec3 l=texture(uL,q).rgb;float z=far(D.r);vec3 p=d*z/max(-d.z,.1)+vec3(0.,5.5,0.);float P=uP*1.0;
  float w=.007;float sh=smoothstep(-w,w,P-l.r*1.05)*smoothstep(-w,w,l.g*1.05-P);
  vec2 cs=p.xz+uS.xz/max(uS.y,.12)*(3900.-p.y);float cm=texture(uN3,vec3(cs.x*.000105+uT*.0021,.45,cs.y*.000105+uT*.0005)).r;sh*=1.-.72*smoothstep(.76-.3*uCloud,.98-.3*uCloud,cm)*uCloud;
  float snow=smoothstep(.45,.7,a.g);float nl=max(dot(n,uS),0.);vec3 ld=uSun*(nl+snow*.06*smoothstep(-.35,.3,dot(n,uS)))*sh;
  float ao=pow(l.b,1.35);vec3 H=sky(vec3(n.x,.06,n.z*.5-.3));vec3 am=mix(H*1.5,uAmb*2.2,.5+.5*n.y)*ao+uSun*.03*(1.-ao*.6)*vec3(1.,.93,.86);
  c=a*(ld+am*1.05);vec3 r=reflect(d,n);c+=uSun*sh*snow*pow(max(dot(r,uS),0.),14.)*.035;
  vec2 g=floor(q*vec2(4096.,2304.)*.5);float sp=h12(g);c+=uSun*sh*snow*nl*step(.9965,sp)*pow(.5+.5*sin(uT*(1.5+3.*h12(g+4.))+sp*9e3),12.)*.9;
  c+=a*vec3(.006,.0085,.015)*uNight*ao;
  float hh=max(p.y,0.);float f=1.-exp(-z*.000024*(.3+1.4*exp(-hh/700.)));c=mix(c,sky(vec3(d.x,.035,d.z))*1.02+vec3(.0022,.0036,.0078)*uNight,f);c=mix(bg,c,cov);}
 float pl=texture(uD,q).b;if(pl>.004){vec2 w=vec2(q.x*13.-uT*.34*uWind,q.y*46.+q.x*5.);float n=texture(uN3,vec3(w*.09,uT*.012)).r*.6+texture(uN3,vec3(w*.31,uT*.03)).b*.55;float k=pl*smoothstep(.34,.85,n+pl*.35)*(.55+.45*sin(uT*.21+q.x*5.))*uWind;c=mix(c,uSun*.62+uAmb*2.4,clamp(k,0.,.85));}
 vec4 v=vec4(0.);vec2 tx=1.15/vec2(textureSize(uVol,0));for(int i=-1;i<2;i++)for(int k=-1;k<2;k++)v+=texture(uVol,uv+vec2(i,k)*tx)*(i==0?2.:1.)*(k==0?2.:1.)/16.;o=vec4(c*v.a+v.rgb,1.);}`;
const OUT = HEAD + SKY + VIEW + FILM + `uniform sampler2D uScene,uD;uniform sampler3D uN3;uniform vec3 uS,uSun,uAmb;uniform float uT,uExp,uNight,uSnow,uRip;uniform vec2 uRes;out vec4 o;
vec3 at(vec3 r){vec2 q=un(r),v=(q-.5-uShift)/uFit+.5;v.x=v.x<0.?-v.x:v.x>1.?2.-v.x:v.x;return v.y>.995?sky(r):textureLod(uScene,v,0.).rgb;}
vec2 wav(vec2 p,float t){vec2 s=vec2(0.);float a=1.,f=1.;for(int i=0;i<5;i++){float g=2.399*float(i)+.4;vec2 k=vec2(cos(g),sin(g)*.6+.7);float w=dot(p,k)*f+t*sqrt(f)*1.7+4.*texture(uN3,vec3(p*.011*f,t*.006)).a;s+=k*cos(w)*a;a*=.72;f*=1.83;}return s;}
float flakes(vec2 p,float t){float s=0.;for(int i=0;i<5;i++){float z=1.+float(i)*.75;vec2 q=p*(5.+z*3.4)+vec2(t*(.42-.05*z)+sin(t*.5+z*2.)*.25,t*(1.25+.12*z));vec2 c=floor(q),f=fract(q)-.5,r=h22(c+z*17.);float R=.045+.05*r.x;s+=smoothstep(R,R*.2,length(f-(r-.5)*.75))*step(.45,r.y)*(1.15-z*.17);}return s;}
void main(){vec2 q=im(uv);vec3 d=ray(q);vec3 c=texture(uScene,uv).rgb;float cov=texture(uD,q).g,w=smoothstep(.6,.1,cov)*step(d.y,-.0008);
 if(w>0.){float s=5.5/-d.y;vec2 p=d.xz*s;float calm=smoothstep(.38,.66,texture(uN3,vec3(p*vec2(.0011,.0021)+uT*.0016,.2)).a);float am=mix(.0035,.02,calm)*uRip;
  vec2 g=wav(p*1.15,uT)*exp(-s*.012)+wav(p*.23+7.,uT*.8)*exp(-s*.0022)*.8;vec3 n=normalize(vec3(g.x*am,1.,g.y*am*1.2));
  float ro=am*(.35+2.2*smoothstep(20.,420.,s));vec3 R=vec3(0.);float j=h12(gl_FragCoord.xy);for(int i=0;i<7;i++){float k=(float(i)+j)/7.*2.-1.;vec3 m=normalize(n+vec3(0.,0.,k*ro*1.3)+vec3((fract(j*7.+float(i)*.618)-.5)*ro*.25,0.,0.));vec3 r=reflect(d,m);r.y=abs(r.y)+.0004;R+=at(normalize(r));}R/=7.;
  float F=.02+.98*pow(1.-max(dot(n,-d),0.),5.);vec3 body=vec3(.006,.022,.028)*(uSun*.55+uAmb*3.);vec3 wc=mix(body,R*.94,F);float hz=1.-exp(-s*.00035);wc=mix(wc,sky(vec3(d.x,.02,d.z)),hz*.35);c=mix(c,wc,w);}
 vec2 e=uv-.5;if(uSnow>0.){float k=flakes(vec2(e.x*uRes.x/uRes.y,e.y),uT)*uSnow;c=mix(c,uSun*.3+uAmb*1.5+.02,clamp(k,0.,1.)*.8);}
 c*=uExp*(1.-.55*dot(e,e));o=vec4(grain(film(c,1.35),gl_FragCoord.xy),1.);}`;

export const PEAK_TIMES: Record<string, number> = { dawn: 0.075, morning: 0.17, noon: 0.42, evening: 0.86, dusk: 0.955, night: 1.62 };
const make: Make = async (gl) => {
  floats(gl);
  const n3 = noise3(gl, 64, 4), sky = new Sky(gl), vol = prog(gl, VOL), land = prog(gl, LAND), out = prog(gl, OUT);
  const [C, N, L, D] = await Promise.all(["color", "normal", "light", "depth"].map((n) => picture(gl, `/scenes/peaks/${n}.avif`)));
  let a: Target | null = null, b: Target | null = null, sc: Target | null = null, fr = 0;
  return {
    draw(f) {
      const T = dayPart(f, PEAK_TIMES, 0.03), day = T <= 1, m = T - 1, el = (day ? Math.sin(T * Math.PI) * 37 : -Math.sin(m * Math.PI) * 50) * (Math.PI / 180), az = ((day ? 62 + T * 236 : m < 0.5 ? 298 : 62) * Math.PI) / 180;
      const S = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; sky.update(S, 0.6, 0.45);
      const night = day ? 0 : smooth(0.03, 0.2, m) * smooth(0.97, 0.8, m), moon = day ? 0 : smooth(0.1, 0.22, m) * smooth(0.9, 0.78, m), mz = ((62 + m * 236) * Math.PI) / 180, me = Math.sin(m * Math.PI) * 37 * (Math.PI / 180);
      const lit = moon > 0, dir = lit ? [Math.sin(mz) * Math.cos(me), Math.sin(me), -Math.cos(mz) * Math.cos(me)] : S, sun = lit ? [0.06, 0.072, 0.092].map((v) => v * moon) : sky.sun.map((v) => v * 7.6 * (day ? 1 : 0));
      const up = clamp(Math.sin(el) * 1.6), tw = smooth(-0.28, 0.02, el), amb = [mix(0.16, 0.34, up), mix(0.24, 0.5, up), mix(0.46, 0.86, up)].map((v, i) => v * 0.5 * tw * tw * (1 + 0.8 * clamp(el * 4)) + [0.0022, 0.0032, 0.0056][i] * night);
      const ex = mix(mix(1.3, 0.72, clamp(el * 3)) * mix(1, 0.74, smooth(0.3, 0.62, el)), 7.5, night) * mix(1, 1.7, smooth(0.03, -0.1, el) * (1 - night)), ar = f.w / f.h, fit = ar > 16 / 9 ? [0.965, (0.965 * 16) / 9 / ar] : [(0.965 * ar * 9) / 16, 0.965];
      const sh = [(f.x - 0.5) * 0.022, (f.y - 0.5) * 0.012 + (ar > 16 / 9 ? 0.035 : 0)], o = f.opts, cloud = Number(o.clouds ?? 0.5), mist = Number(o.mist ?? 0.6), vs = Math.min(0.5, 1200 / f.w), W = Math.round(f.w * vs), H = Math.round(f.h * vs), fresh = !a || a.w !== W || a.h !== H;
      if (fresh) { for (const t of [a, b, sc]) drop(gl, t); a = target(gl, W, H); b = target(gl, W, H); sc = target(gl, f.w, f.h); }
      const k = (p: ReturnType<typeof prog>) => p.use().f("uFit", fit[0], fit[1]).f("uShift", sh[0], sh[1]).f("uS", dir[0], dir[1], dir[2]).f("uSun", sun[0], sun[1], sun[2]).f("uAmb", amb[0], amb[1], amb[2]).f("uT", f.t).tex("uSky", 0, sky.t.tex[0]).tex("uN3", 1, n3).tex("uD", 2, D);
      const many = fresh || f.still ? 16 : 1; for (let i = 0; i < many; i++) { [a, b] = [b!, a!]; k(vol).tex("uOld", 3, b.tex[0]).f("uFrame", fr++ % 64).f("uMist", mist).f("uCloud", cloud).f("uKeep", many > 1 ? i / (i + 1) : 0.93).f("uRes", W, H); pass(gl, a); }
      k(land).tex("uC", 3, C).tex("uNm", 4, N).tex("uL", 5, L).tex("uVol", 6, a!.tex[0]).f("uP", day ? T : clamp(m)).f("uNight", night).f("uWind", Number(o.wind ?? 0.7)).f("uCloud", cloud); pass(gl, sc);
      k(out).tex("uScene", 3, sc!.tex[0]).f("uExp", ex).f("uNight", night).f("uSnow", Number(o.snow ?? 0)).f("uRip", Number(o.ripple ?? 0.5) * 2).f("uRes", f.w, f.h); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
void mips;
