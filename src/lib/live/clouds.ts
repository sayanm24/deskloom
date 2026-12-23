// Above the clouds. A slow flight over a sea of cloud, marched through real 3D density and lit by the sun.
import { clamp, dayPart, drop, FILM, floats, HEAD, mips, mix, noise3, pass, prog, Sky, SKY, smooth, target, type Make, type Target } from "./core";

const CAM = `uniform float uAsp,uTan;uniform vec2 uCam;vec3 ray(vec2 v){return normalize(vec3((v.x-.5)*2.*uTan*uAsp+uCam.x,(v.y-.5)*2.*uTan+uCam.y,-1.));}
vec2 proj(vec3 p){float z=max(-p.z,1e-3);return vec2((p.x/z-uCam.x)/(2.*uTan*uAsp)+.5,(p.y/z-uCam.y)/(2.*uTan)+.5);}`;
const VOL = HEAD + SKY + CAM + `uniform sampler3D uN3;uniform sampler2D uOld;uniform vec3 uS,uSun,uAmb,uPos,uMove;uniform float uT,uKeep,uFrame,uTall,uFlash;layout(location=0)out vec4 o;layout(location=1)out vec4 od;
float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
float lod=0.;
float dens(vec3 p,bool f){float r=length(p.xz);vec3 w=p+uPos;vec2 q=w.xz;float a=textureLod(uN3,vec3(q*.0000236,.21),0.).a,b=textureLod(uN3,vec3(q*.000071+.3,.57+uT*.0004),0.).a,c=textureLod(uN3,vec3(q*.000019+.6,.83),0.).a;
 float tw=smoothstep(.6,.8,c+.22*(b-.5))*uTall*smoothstep(1500.,6000.,r);float top=1960.+1150.*(a-.5)+1250.*(b-.5)+tw*2000.;float y=w.y;if(y>top+260.||y<700.)return 0.;
 vec3 e=w*.00036+vec3(0.,-uT*.0012,uT*.0007);float n=textureLod(uN3,e,0.).r;float n2=textureLod(uN3,e*2.7+.4,0.).r;float m=clamp((n*.66+n2*.34-.25)/.42,0.,1.);float d=clamp(m-1.+clamp((top-y)/mix(480.,800.,tw),0.,1.6),0.,1.);
 float wisp=smoothstep(.62,.8,textureLod(uN3,w*vec3(.00011,.0006,.00016)+.7,0.).a)*smoothstep(420.,60.,abs(y-2350.))*.09;d=max(d,wisp);if(d<=0.)return 0.;
 if(f){vec3 k=e*4.1+(textureLod(uN3,e*3.1,0.).a-.5)*.14;float t=textureLod(uN3,k,lod).b*.45+textureLod(uN3,k*2.9+.3,lod+1.5).b*.33+textureLod(uN3,k*8.1+.6,lod+3.).b*.22;float g=(1.-t)*.82;d=clamp((d-g*(1.-d*.6))/(1.-g*.8),0.,1.);}return d;}
void main(){vec3 d=ray(uv);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803),T=1.,ds=0.,dw=0.;vec3 L=vec3(0.);float mu=dot(d,uS),ph=mix(hg(mu,.78),hg(mu,-.2),.5)*4.4+.14;
 float t=30.,hi=3950.-uPos.y;if(d.y>0.)hi=hi/d.y;float end=d.y>0.?min(hi,46000.):min(46000.,(uPos.y-650.)/max(-d.y,1e-4));t+=max(50.,t*.03)*j;int miss=9;float dt=50.;
 for(int i=0;i<150;i++){if(t>end||T<.012)break;vec3 p=d*t;lod=max(0.,log2(t*.0011*.00036*4.1*64.));float big=max(70.,t*.034);if(miss>=5){if(dens(p,false)>0.){miss=0;t=max(20.,t-big*.8);dt=max(16.,t*.0075);}else t+=big;continue;}
  float e=dens(p,true);if(e>.002){miss=0;float l=0.;for(int k=1;k<6;k++)l+=dens(p+uS*(44.*float(k*k)),k<3)*44.*float(2*k-1);float h=clamp((p.y+uPos.y-1000.)/1500.,0.,1.);
   vec3 c=uSun*(ph*exp(-l*.02)+.15*exp(-l*.0046)+.035*exp(-l*.0012))*(1.-.5*exp(-e*9.))*1.8+uAmb*(.28+.8*h*h)*(1.-.62*dens(p+vec3(0.,110.,0.),false));c+=vec3(.55,.65,1.)*uFlash*exp(-pow(length(p.xz-vec2(-5200.,-17000.))/3600.,2.))*exp(-max(0.,h-.5)*2.);
   float s=1.-exp(-e*dt*.021);float hz=exp(-pow(t*.0000365,1.25));vec3 fc=sky(normalize(vec3(d.x,.018,d.z)));c=mix(fc,c,hz);L+=T*s*c;ds+=T*s*t;dw+=T*s;T*=1.-s;}else miss++;t+=dt;dt=min(dt*1.03,big);}
 if(T<.02){L/=1.-T;T=0.;}float dist=dw>.02?ds/dw:60000.;vec4 n=vec4(L,T);vec2 pv=proj(d*dist+uMove);float in1=step(0.,pv.x)*step(pv.x,1.)*step(0.,pv.y)*step(pv.y,1.);o=mix(n,textureLod(uOld,pv,0.),uKeep*in1);od=vec4(dist);}`;
const OUT = HEAD + SKY + CAM + FILM + `uniform sampler2D uV;uniform sampler3D uN3;uniform vec3 uS,uSun,uAmb;uniform float uT,uNight,uExp,uDisc,uBirds,uPlane;uniform vec2 uRes;out vec4 o;
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
float bird(vec2 p,float s,float f){p/=s;float w=sin(f);vec2 k=vec2(abs(p.x),p.y);float a=seg(k,vec2(0.),vec2(.45,.2*w+.06))-.045*(1.-k.x);float b=seg(k,vec2(.45,.2*w+.06),vec2(1.,.42*w-.12*(1.-w)*.5))-.028*(1.15-k.x);float c=seg(p,vec2(0.,-.02),vec2(0.,.05))-.055;return min(min(a,b),c)*s;}
void main(){vec3 d=ray(uv);vec4 c=vec4(0.);vec2 tx=1.05/vec2(textureSize(uV,0));for(int i=-1;i<2;i++)for(int k=-1;k<2;k++)c+=texture(uV,uv+vec2(i,k)*tx)*(i==0?2.:1.)*(k==0?2.:1.)/16.;
 vec3 s=sky(d);float mu=dot(d,uS);vec2 hp=d.xz/(max(d.y,0.)+.05)*.35+vec2(uT*.0015,0.);float hw=texture(uN3,vec3(hp*.1,.2)).a;hp+=hw*.7;float hn=texture(uN3,vec3(hp.x*.11,hp.y*.6,.6)).r*.6+texture(uN3,vec3(hp.x*.37,hp.y*1.9,.3)).a*.4;float ha=smoothstep(.5,.85,hn)*smoothstep(.38,.6,hw)*.4*smoothstep(.02,.16,d.y);s=mix(s,uSun*.42+uAmb*1.1+uSun*pow(max(mu,0.),12.)*.9,ha);
 if(d.y<0.){float g=1.-exp(d.y*14.);s=mix(s,vec3(.012,.03,.05)*(uSun.g*.5+uAmb.b*2.),g*.75);}s+=vec3(.0024,.0038,.0082)*uNight*(d.y>0.?1.:exp(d.y*9.)*.9+.1);if(uNight>0.&&d.y>0.){vec2 p=vec2(atan(d.x,-d.z),d.y)*210.,i=floor(p);vec2 r=h22(i);float bd=dot(d,normalize(vec3(.6,.42,.6)));float mw=exp(-bd*bd*24.)*(.12+.9*pow(texture(uN3,d*1.1).a,2.4))*.02;s+=smoothstep(0.,.1,d.y)*(mw*vec3(.8,.9,1.2)+mix(vec3(1.,.85,.7),vec3(.7,.82,1.),r.x)*pow(h12(i+3.),38.)*smoothstep(.17,0.,length(fract(p)-.5-(r-.5)*.6))*(.8+.2*sin(uT*3.+r.y*60.))*1.8)*uNight;}
 float px=1.5/uRes.y;vec2 q=(uv-.5)*vec2(uAsp,1.);
 if(uPlane>0.){float k=fract(uT/95.+.18);vec2 a=mix(vec2(-.62*uAsp,.12),vec2(.62*uAsp,.35),k),v=normalize(vec2(1.24*uAsp,.23)),r=q-a;float al=dot(r,v),ac=abs(dot(r,vec2(-v.y,v.x))),age=-al;if(age>.006&&age<.55){float wd=.0009+age*.0085;float n=texture(uN3,vec3(q*vec2(5.,9.)-vec2(0.,uT*.002),.4)).a;float ct=smoothstep(wd,wd*.25,ac+(n-.5)*age*.02)*exp(-age*4.6)*(age<.03?smoothstep(.006,.03,age):1.);s=mix(s,uSun*.72+uAmb*1.5,ct*.62);}
  float pl=smoothstep(px,0.,seg(r,-v*.0035,v*.0035)-.0006);float wg=smoothstep(px,0.,seg(r,vec2(-.0016,.0022),vec2(-.0008,-.0022))-.0003);s=mix(s,uSun*.5+uAmb*1.2,max(pl,wg)*.8);s+=vec3(3.,.4,.3)*uNight*.05*step(.93,fract(uT*.9))*smoothstep(.004,0.,length(r));}
 s+=uSun*uDisc*(smoothstep(.999955,.999972,mu)*150.+pow(max(mu,0.),900.)*.5+pow(max(mu,0.),70.)*.05);vec3 col=s*c.a+c.rgb;
 col+=uSun*pow(max(mu,0.),6.)*.018*(1.-c.a);
 if(uBirds>0.){float cy=fract(uT/70.+.55);if(cy<.62){float k=cy/.62;vec2 a=vec2(mix(.62*uAsp,-.66*uAsp,k),mix(-.1,.13,k)+.012*sin(uT*.35));float m=9.;for(int i=0;i<13;i++){float f=float(i),sd=mod(f,2.)*2.-1.,rk=ceil(f*.5);vec2 b=a+vec2(rk*.027,sd*rk*.0125-rk*.002)+vec2(sin(uT*.7+f*2.1),cos(uT*.9+f*1.7))*.0022;float gl=smoothstep(-.3,.5,sin(uT*.5+f*.6));m=min(m,bird(q-b,.0088*(1.-rk*.02),uT*mix(6.2,1.2,gl*.0+.0)+f*.55));}col=mix(col,uAmb*.35+uSun*.015,smoothstep(px*.8,-px*.4,m)*.92);}}
 vec2 e=uv-.5;col*=uExp*(1.-.5*dot(e,e));o=vec4(grain(film(col,1.2),gl_FragCoord.xy),1.);}`;
export const CLOUD_TIMES: Record<string, number> = { sunrise: 0.03, golden: 0.085, noon: 0.42, evening: 0.9, sunset: 0.975, night: 1.45 };
const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 64, 4), sky = new Sky(gl), vol = prog(gl, VOL), out = prog(gl, OUT);
  let a: Target | null = null, b: Target | null = null, fr = 0, z = 0;
  return {
    draw(f) {
      const o = f.opts, T = dayPart(f, CLOUD_TIMES, 0.05), day = T <= 1, q = T - 1, el = ((day ? Math.sin(T * Math.PI) * 55 : -Math.sin(q * Math.PI) * 45) * Math.PI) / 180, az = ((T < 0.5 || T > 1.5 ? -17 : 13) * Math.PI) / 180;
      const S = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; sky.update(S, 2.7, 0.8);
      const moon = day ? 0 : smooth(0.08, 0.2, q) * smooth(0.92, 0.8, q), night = day ? 0 : smooth(0.03, 0.17, q) * smooth(0.97, 0.83, q), me = 0.14 + 0.26 * Math.sin(q * Math.PI), D = moon > 0 ? [Math.sin(0.2) * Math.cos(me), Math.sin(me), -Math.cos(0.2) * Math.cos(me)] : S;
      const sun = moon > 0 ? [0.05, 0.06, 0.077].map((v) => v * moon) : sky.sun.map((v) => v * 7.4 * (day ? 1 : 0)), up = clamp(Math.sin(el) * 1.6), tw = smooth(-0.28, 0.02, el), amb = [mix(0.2, 0.33, up), mix(0.27, 0.5, up), mix(0.52, 0.88, up)].map((v, i) => v * 0.5 * tw * tw * (0.7 + 1.1 * clamp(el * 3)) + [0.0022, 0.0032, 0.0056][i] * night);
      const sp = Number(o.flight ?? 0.5) * 80, dz = f.still ? 0 : sp * f.dt; z -= dz; const pos = [900 + 260 * Math.sin(f.t * 0.013), 2720 + 90 * Math.sin(f.t * 0.041), z - 400 - (f.still ? f.t * sp : 0)];
      const ar = f.w / f.h, tan = 0.46, cam: [number, number] = [(f.x - 0.5) * 0.09 + 0.03 * Math.sin(f.t * 0.05), -0.1 + (f.y - 0.5) * 0.05 + 0.012 * Math.sin(f.t * 0.083)], vs = Math.min(0.5, 1100 / f.w), W = Math.round(f.w * vs), H = Math.round(f.h * vs), fresh = !a || a.w !== W || a.h !== H;
      if (fresh) { drop(gl, a); drop(gl, b); a = target(gl, W, H, { n: 2 }); b = target(gl, W, H, { n: 2 }); }
      const c = (p: ReturnType<typeof prog>) => p.use().f("uS", D[0], D[1], D[2]).f("uSun", sun[0], sun[1], sun[2]).f("uAmb", amb[0], amb[1], amb[2]).f("uT", f.t).f("uAsp", ar).f("uTan", tan).f("uCam", cam[0], cam[1]).tex("uSky", 0, sky.t.tex[0]).tex("uN3", 1, n3);
      const st = f.t % 11, flash = night * Number(o.storm ?? 1) * (Math.exp(-st * 9) + 0.7 * Math.exp(-Math.abs(st - 0.32) * 22)) * 0.5;
      const many = fresh || f.still ? 14 : 1; for (let i = 0; i < many; i++) { [a, b] = [b!, a!]; c(vol).tex("uOld", 2, b.tex[0]).f("uPos", pos[0], pos[1], pos[2]).f("uMove", 0, 0, i ? 0 : -dz).f("uKeep", many > 1 ? i / (i + 1) : 0.9).f("uFrame", fr++ % 64).f("uTall", Number(o.towers ?? 0.7)).f("uFlash", flash); pass(gl, a); }
      c(out).tex("uV", 2, a!.tex[0]).f("uNight", night).f("uDisc", moon > 0 ? 0.35 : 1).f("uBirds", o.birds === false || night > 0.5 ? 0 : 1).f("uPlane", o.plane === false ? 0 : 1).f("uRes", f.w, f.h).f("uExp", mix(mix(1.3, 0.72, clamp(el * 2.4)), 7.5, night) * mix(1, 1.6, smooth(0.03, -0.1, el) * (1 - night))); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
void mips;
