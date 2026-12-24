// A wormhole: one smooth passage between two skies. Light paths through this shape of space have an exact formula,
// so both skies bend correctly and stay sharp, even on the way through. Lengths are in throat radii.
import { BAND, Bloom, HEAT, STARS } from "./blackhole";
import { clamp, drop, FILM, floats, HEAD, mix, noise3, norm, pass, picture, prog, smooth, target, type Make, type Target } from "./core";

const FS = HEAD + HEAT + `uniform vec2 uRes,uC;uniform vec3 uE,uSun,uPla,uPole;uniform mat3 uCam,uGal;uniform float uTan,uL,uPx,uHere,uZoom,uStars,uRim,uT,uHue;uniform sampler2D uNeb;uniform sampler3D uN3;out vec4 o;` + STARS + BAND + `
// the one integral behind every path here (Carlson's form)
float rf(float x,float y,float z){for(int i=0;i<6;i++){float a=sqrt(x),b=sqrt(y),c=sqrt(z),l=a*b+b*c+c*a;x=(x+l)*.25;y=(y+l)*.25;z=(z+l)*.25;}float m=(x+y+z)/3.;vec3 d=1.-vec3(x,y,z)/m;float e=d.x*d.y-d.z*d.z,f=d.x*d.y*d.z;return (1.+(e/24.-.1-3.*f/44.)*e+f/14.)/sqrt(m);}
float away(float y,float b){return b*rf(y*y,y*y+1.,max(y*y+1.-b*b,1e-9));}
// a: angle between the ray and the way to the throat. Gives the angle travelled around it; thru says whether it came out on the other side
float turn(float a,out bool thru){float y=abs(uL),b=sqrt(y*y+1.)*sin(a);thru=a<PI*.5&&b<1.;if(thru)return 2.*b*rf(0.,1.,max(1.-b*b,1e-9))-away(y,b);if(a<PI*.5)return 2.*b*rf(max(b*b-1.,0.),b*b,1e-9)-away(y,b);return away(y,b);}
float n3(vec3 p,float l){return textureLod(uN3,p,l).a;}
vec4 planet(vec3 d,vec3 X,vec3 Y){const float R=.3;float c=dot(d,uPla);if(c<.74)return vec4(0.,0.,0.,1.);vec3 U=normalize(uPole-uPla*dot(uPole,uPla)),V=cross(uPla,U);vec2 p=vec2(dot(d,V),dot(d,U))/R/c;float px=max(length(X),length(Y))/R,r=length(p);vec3 L=vec3(dot(uSun,V),dot(uSun,U),-dot(uSun,uPla));vec4 o=vec4(0.,0.,0.,1.);
 float few=1./(1.+px*px*.5),cov=smoothstep(1.+px*.7,1.-px*.7,r)*few;if(cov>0.){vec3 n=vec3(p,sqrt(max(1.-r*r,0.)));const float ti=.42;vec3 m=vec3(n.x,n.y*cos(ti)-n.z*sin(ti),n.y*sin(ti)+n.z*cos(ti));float lo=atan(m.x,m.z)+uT*.004,la=m.y,lod=clamp(log2(px*60.),0.,5.);vec3 q=vec3(sin(lo),la*3.,cos(lo));float w=n3(q*vec3(.5,.35,.5),lod)-.5,w2=n3(q*vec3(1.7,2.2,1.7)+w*.4,lod)-.5;float w3=n3(q*vec3(6.,9.,6.)+w2*.5,lod+2.6)-.5,b=la*7.5+w*.55+w2*.42+w3*.12,s=n3(vec3(b*.13,.3,.7)+w2*.02,0.),s2=n3(vec3(b*.41,.6,.2)+vec3(0.,w,w2)*.06,0.);
  vec3 a=mix(vec3(.44,.20,.10),vec3(.86,.66,.46),smoothstep(.34,.64,s));a=mix(a,vec3(.33,.13,.08),smoothstep(.5,.7,s2)*.8);a*=.86+.7*w2+.5*w3;float nl=dot(n,L),lit=smoothstep(-.06,.9,nl);
  // the ring's shadow across the cloud tops
  vec3 rn=vec3(0.,cos(ti),-sin(ti));float k=dot(n,rn)/dot(L,rn);vec3 h=n-L*k;float hr=length(h);if(k<0.)lit*=1.-.62*smoothstep(1.28,1.34,hr)*smoothstep(2.25,2.15,hr);
  vec3 col=a*lit*pow(max(n.z,0.),.4)*2.3*vec3(1.,.9,.76)+a*.006;float fr=pow(1.-n.z,3.);col+=vec3(1.,.72,.46)*fr*smoothstep(-.25,.5,nl)*1.1;o=vec4(col*cov,1.-cov);}
 {const float ti=.42;vec3 rn=vec3(0.,cos(ti),-sin(ti));float z=p.y*cos(ti)/sin(ti);vec3 h=vec3(p,z);float q=length(h);if(q>1.2&&q<2.35&&!(r<1.&&z<0.)){float lod=clamp(log2(px*50.),0.,5.),g=n3(vec3(q*1.9,.1,.5),lod+1.),f=n3(vec3(q*7.3,.7,.2),lod+3.2),j=n3(vec3(q*24.,.3,.8),lod+5.);f=f*.55+j*.45;float e=smoothstep(1.26,1.36,q)*smoothstep(2.24,2.16,q)*(1.-.85*smoothstep(.03,.0,abs(q-1.93)-px))*(.12+.88*smoothstep(.36,.62,g))*smoothstep(.12,.62,f+.12);
   float bl=dot(h,L);float sh=bl<0.?smoothstep(.93,1.05,length(h-L*bl)):1.;vec3 col=mix(vec3(.42,.27,.17),vec3(.95,.78,.60),smoothstep(.3,.65,f))*(sh*1.25+.008);float A=sat(e*.9)*few;o.rgb=o.rgb*(1.-A)+col*A;o.a*=1.-A;}}
 return o;}
// the cloud map, painted for this scene
vec3 cloud(vec3 d,vec3 X,vec3 Y){float rr=max(dot(d.xy,d.xy),1e-4);vec2 t=vec2(.5-atan(d.y,d.x)/(2.*PI),asin(clamp(d.z,-1.,1.))/PI+.5);vec2 dx=vec2((d.y*X.x-d.x*X.y)/rr/(2.*PI),X.z/sqrt(rr)/PI),dy=vec2((d.y*Y.x-d.x*Y.y)/rr/(2.*PI),Y.z/sqrt(rr)/PI);vec3 g=textureGrad(uNeb,t,dx,dy).rgb;return g*g*g;}
// sky 0: our own galaxy, cool and quiet. sky 1: inside a warm cloud, with a ringed planet and its sun
vec3 sky(float w,vec3 d,vec3 X,vec3 Y){float sp=max(.66,.85*uRes.y/1080.);vec3 c;
 if(w<.5){d=uGal*d;X=uGal*X;Y=uGal*Y;vec3 g=band(d,X,Y);float l=dot(g,vec3(.33)),m=dot(cloud(d.zxy,X.zxy,Y.zxy),vec3(.4));g=mix(vec3(dot(g,vec3(.3,.5,.2))),g,.85);c=g*(.35+min(l*7.,1.3))*vec3(.72,.86,1.22)*.5+vec3(.0008,.0012,.0024);
  c+=mix(vec3(.11,.27,.62),vec3(.45,.82,1.),sat(m*1.4))*m*.85;
  return c+stars(d,X,Y,150.,1.,sat(.3+l*3.)*uStars,.03,sp,0.)+stars(d,X,Y,64.,2.,.55*uStars,.09,sp,0.)+stars(d,X,Y,14.,3.,.7*uStars,.5,sp*1.2,1.);}
 vec3 g=cloud(d,X,Y);float l=dot(g,vec3(.33)),lod=clamp(log2(max(length(X),length(Y))*64.*9.),0.,5.);float f=n3(d*9.+g*.6,lod)*.6+n3(d*23.,lod+1.4)*.4;g*=.72+.56*f;
 float h=uHue;if(h!=0.){vec3 k=vec3(.57735);g=max(g*cos(h)+cross(k,g)*sin(h)+k*dot(k,g)*(1.-cos(h)),0.);g=mix(vec3(dot(g,vec3(.3,.55,.15))),g,.68);}c=g*3.4;float clr=1.-.75*sat(l*2.);
 c+=(stars(d,X,Y,120.,11.,.34*uStars,.035,sp,0.)+stars(d,X,Y,50.,12.,.5*uStars,.12,sp,0.))*clr+stars(d,X,Y,14.,13.,.6*uStars,.6,sp*1.2,1.);
 float s=acos(min(dot(d,uSun),1.)),px=max(length(X),length(Y));c+=vec3(1.,.86,.62)*(90.*min(1.,4.*uPx/px)*smoothstep(.03+px,.03-px*.2,s)/(1.+px*px*1200.)+.9*exp(-s*26.)+.16*exp(-s*7.));vec4 p=planet(d,X,Y);return c*p.a+p.rgb;}
vec3 view(vec2 p){vec3 q=vec3(p*uTan,-1.);float il=inversesqrt(dot(q,q));vec3 v=uCam*(q*il);float s=uTan*uZoom/uRes.y*il;vec3 ql=q*il,vx=uCam*(s*(vec3(1.,0.,0.)-ql*ql.x)),vy=uCam*(s*(vec3(0.,1.,0.)-ql*ql.y));
 float c=clamp(-dot(v,uE),-1.,1.),a=acos(c);vec3 t=v+c*uE;float tl=length(t);t=tl>1e-5?t/tl:normalize(cross(uE,vec3(.3,.5,.8)));bool thru,th2;float ph=turn(a,thru);float b=sqrt(uL*uL+1.)*sin(a),e=s*((thru||c<0.)?-1.:1.);if(a+e<1e-4)e=-e;float dp=(turn(a+e,th2)-ph)/e;
 vec3 d=cos(ph)*uE+sin(ph)*t,w=cross(uE,t),ea=sin(a)*uE+cos(a)*t,ed=-sin(ph)*uE+cos(ph)*t;float k=tl>1e-4?sin(ph)/tl:dp;vec3 X=ed*dp*dot(vx,ea)+w*k*dot(vx,w),Y=ed*dp*dot(vy,ea)+w*k*dot(vy,w);
 vec3 r=sky(thru?1.-uHere:uHere,d,X,Y);
 // thin gas caught at the throat: longest path where light just grazes it
 if(c>0.){float g=1./(.012+abs(b-1.));vec3 tint=mix(vec3(1.,.70,.42),vec3(.45,.72,1.),thru?uHere:1.-uHere);r+=tint*uRim*(g*.00045+(thru?.012*pow(b,9.):.014*exp(-(b-1.)*7.)));}return r;}
void main(){vec2 p=((uv-.5)*vec2(uRes.x/uRes.y,1.))*uZoom-uC;vec3 v=uCam*normalize(vec3(p*uTan,-1.));float c=-dot(v,uE),b=sqrt(uL*uL+1.)*sqrt(max(1.-c*c,0.)),px=uTan*uZoom/uRes.y*sqrt(uL*uL+1.);vec3 r=vec3(0.);
 // the edge folds a whole sky into a few pixels: cut each pixel into thin slices there
 int k=c>0.&&abs(b-1.)<px*5.+.012?8:1;vec2 e=normalize(p-(vec2(dot(uCam[0],-uE),dot(uCam[1],-uE))/max(dot(uCam[2],uE),.05))/uTan+1e-6)*uZoom/uRes.y*1.2;for(int i=0;i<k;i++)r+=min(view(p+e*((float(i)+.5)/float(k)-.5)),vec3(k>1?30.:300.));r/=float(k);
 o=vec4(min(r,vec3(300.)),1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb;c=mix(c,textureLod(uB,uv,0.).rgb,.13);vec2 e=uv-.5;c*=1.-.35*dot(e,e);o=vec4(grain(film(c*1.15,1.35),gl_FragCoord.xy),1.);}`;

const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sum = (a: number[], x: number, b: number[], y: number) => a.map((v, i) => v * x + b[i] * y), dir = (lon: number, lat: number) => [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
const ease = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
// How our own galaxy hangs at the start: the band rising behind the wormhole.
const GAL = (() => { const c = norm([-0.98, -0.16, -0.12]), t = [0, 0.55, 0.83], k = c[1] * t[1] + c[2] * t[2], y = norm(sum(t, 1, c, -k)), z = cross(c, y); return [0, 1, 2].flatMap((i) => [c[i], y[i], z[i]]); })();
const HUE: Record<string, number> = { amber: 0, rose: -0.5, teal: 2.55, violet: -1.45 };
const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 64, 4), p = prog(gl, FS), out = prog(gl, OUT), bloom = new Bloom(gl), [band, neb] = await Promise.all([picture(gl, "/scenes/space/bh-band.avif", { repeat: true }), picture(gl, "/scenes/space/bh-nebula.avif", { repeat: true })]);
  let hdr: Target | null = null, clock = -1;
  return {
    draw(f) {
      const o = f.opts, sp = Number(o.speed ?? 1); clock = f.still || clock < 0 ? f.t * sp : clock + f.dt * sp; const t = clock, ar = f.w / f.h, zoom = ar > 1.2 ? 1 : 1.15 / Math.max(0.45, ar);
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); hdr = target(gl, f.w, f.h); }
      // One leg of a trip: circle, go in, come out on the other side, turn around. The next leg starts there, seen in a mirror.
      const LEG = 60 * Number(o.every ?? 3), trip = o.travel === true, leg = trip ? Math.floor(t / LEG) : 0, x = trip ? t / LEG - leg : 0, far = mix(6.4, 2.8, Number(o.size ?? 0.5));
      const go = ease((x - 0.12) / 0.6), rest = far * (1 + 0.13 * Math.sin(t * 0.043)), l = trip ? rest * (1 - 2 * go) : rest, yaw = trip ? Math.PI * ease((x - 0.52) / 0.46) : 0, flip = leg % 2 ? -1 : 1;
      const lon = 0.35 + t * 0.0075, lat = 0.16 + 0.13 * Math.sin(t * 0.017), E = dir(lon, lat), R0 = [-Math.sin(lon) * flip, Math.cos(lon) * flip, 0], U0 = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
      const near = smooth(0.8, 3.4, Math.abs(l)), yw = yaw + (f.x - 0.5) * 0.07, pt = (f.y - 0.5) * 0.05, rl = 0.05 * Math.sin(t * 0.021), cy = Math.cos(yw), sy = Math.sin(yw);
      let F = sum(E, -cy, R0, sy), X = sum(R0, cy, E, sy), U = U0; [F, U] = [sum(F, Math.cos(pt), U, Math.sin(pt)), sum(U, Math.cos(pt), F, -Math.sin(pt))]; [X, U] = [sum(X, Math.cos(rl), U, Math.sin(rl)), sum(U, Math.cos(rl), X, -Math.sin(rl))];
      // past the middle, "outwards" points the other way
      if (l < 0) [F, X, U] = [F, X, U].map((v) => sum(v, 1, E, -2 * (v[0] * E[0] + v[1] * E[1] + v[2] * E[2])));
      const here = (leg + (l < 0 ? 1 : 0)) % 2;
      p.use().tex("uBand", 0, band).tex("uNeb", 1, neb).tex("uN3", 2, n3).f("uRes", f.w, f.h).f("uC", ar > 1.2 ? 0.19 * Math.min(ar, 2.1) * near : 0, 0.01).f("uZoom", zoom).f("uTan", 0.78).f("uPx", (0.78 * zoom) / f.h).f("uL", l).f("uE", E[0], E[1], E[2]).m3("uCam", [...X, ...U, ...F.map((v) => -v)]).m3("uGal", GAL)
        .f("uHere", here).f("uStars", Number(o.stars ?? 0.6)).f("uRim", Number(o.rim ?? 0.5) * 2).f("uHue", HUE[String(o.sky ?? "amber")] ?? 0).f("uT", t);
      const S = dir(-0.95, 0.3), P = dir(0.78, -0.06), N = norm([0.25, -0.35, 0.9]); p.f("uSun", S[0], S[1], S[2]).f("uPla", P[0], P[1], P[2]).f("uPole", N[0], N[1], N[2]); pass(gl, hdr); 
      const b = bloom.run(hdr.tex[0], f.w, f.h); out.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, b); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
