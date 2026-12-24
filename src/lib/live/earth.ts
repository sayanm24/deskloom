// Home planet. NASA's picture of the Earth, lit by where the Sun is at this moment, so day, night,
// season and the Moon's phase are true for the country in view.
import { clamp, FILM, floats, HEAD, mix, noise3, pass, picture, prog, sunColour, subsolar, target, mips, type Frame, type Make, type Target, drop } from "./core";
import { nearest, PLACES, placeKey, type Place } from "../places";

const FS = HEAD + `uniform sampler2D uDay,uMix,uRel,uMoon,uStars;uniform sampler3D uN3;uniform vec3 uS,uMoonS,uMp;uniform mat3 uM,uSky;uniform float uT,uAsp,uR,uLights,uAur,uCl;uniform vec2 uC;out vec4 o;
const vec3 bR=vec3(5.802,13.558,33.1)*1e-3*6360.;const float bM=.0045*6360.,HR=.00150,HM=.00036,AT=1.017;
vec2 ll(vec3 n){return vec2(atan(-n.z,n.x)/(2.*PI)+.5,asin(clamp(n.y,-1.,1.))/PI+.5);}
vec4 tex(sampler2D s,vec3 n,vec2 dx,vec2 dy){return textureGrad(s,ll(n),dx,dy);}
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),q=b*b-dot(o,o)+r*r;if(q<0.)return vec2(1e9,-1e9);q=sqrt(q);return vec2(-b-q,-b+q);}
float air(float m){return 1./(max(m,-.02)+.15*pow(max(93.885-degrees(acos(clamp(m,-.05,1.))),1.),-1.253));}
vec3 sunAt(float h,float mu){float g=smoothstep(-.045-.09*sqrt(h/.02),.05,mu);float am=min(air(mu),38.);return exp(-(bR*HR*exp(-h/HR)+bM*HM*exp(-h/HM))*am*.95-vec3(.1,.3,.01)*am*.028)*g;}
void main(){vec2 p=(uv-.5)*vec2(uAsp,1.);vec2 q=(p-uC)/uR;const float D=5.2;float k=sqrt(D*D-1.);vec3 ro=vec3(0.,0.,D),d=normalize(vec3(q,-k));vec3 bgd=uSky*normalize(vec3(p*.9,-1.));
 vec3 c=vec3(0.);vec3 st=texture(uStars,vec2(atan(bgd.z,bgd.x)/(2.*PI)+.5,asin(bgd.y)/PI+.5)).rgb;st*=st;float sl=dot(st,vec3(.33));c+=st*(.16+2.2*smoothstep(.18,.8,sl))*(1.+.35*sin(uT*2.3+h12(floor(uv*900.))*60.)*smoothstep(.3,.8,sl));
 {vec2 m=(p-uMp.xy)/uMp.z;float r2=dot(m,m);if(r2<1.03){vec3 n=vec3(m,sqrt(max(0.,1.-r2)));vec2 t=vec2(atan(n.x,n.z)/(2.*PI)+.5,asin(clamp(n.y,-1.,1.))/PI+.5);vec3 a=textureLod(uMoon,t,1.).rgb;a*=a;float l=max(dot(n,uMoonS),0.);c=mix(c,a*(pow(l,.75)*1.5+.004)*vec3(1.,.97,.92),smoothstep(1.02,.97,sqrt(r2)));}}
 vec3 S=uS;vec2 g=sph(ro,d,1.),A=sph(ro,d,AT);vec3 N0=normalize(ro+d*g.x);vec3 n=uM*(g.y>0.?N0:vec3(0.,0.,1.));vec2 t0=ll(n),dx=dFdx(t0),dy=dFdy(t0);if(abs(dx.x)>.5)dx.x-=sign(dx.x);if(abs(dy.x)>.5)dy.x-=sign(dy.x);
 vec3 SE=uM*S;float edge=smoothstep(1.,1.-1.6*fwidth(length(q)),length(q));
 if(g.y>0.&&edge>0.){vec3 s=tex(uDay,n,dx,dy).rgb;s*=s*mix(1.,s.g,.1);vec4 rl=tex(uRel,n,dx,dy);float nl0=dot(n,SE);vec3 E=normalize(cross(vec3(0.,1.,0.),n)),Nn=cross(n,E);
  // clouds slide with the winds and slowly change shape
  vec3 nz=vec3(texture(uN3,n*1.3+uT*.0011).a,texture(uN3,n*1.3+.4-uT*.0009).a,texture(uN3,n*1.3+.7).a)-.5;float dr=uT*.00042;mat2 R=mat2(cos(dr),sin(dr),-sin(dr),cos(dr));vec3 cn=n;cn.xz=R*cn.xz;cn=normalize(cn+nz*.016);vec3 cs=cn+SE*.007;
  float f1=texture(uN3,cn*9.+uT*.002).b,f2=texture(uN3,cn*27.-uT*.003).b;float cl=tex(uMix,cn,dx,dy).g;float cu=tex(uMix,normalize(cn+SE*.0035),dx,dy).g;float sh=tex(uMix,normalize(cs),dx,dy).g;cl=clamp(cl*(.86+.3*f1+.16*f2)-(1.-cl)*.12*(1.-f2),0.,1.)*uCl;cl=smoothstep(.03,.95,cl);sh=smoothstep(.1,.9,sh)*uCl;
  vec4 mx=tex(uMix,n,dx,dy);float w=mx.b;vec3 rn=normalize(n+(E*-(rl.r-.502)+Nn*-(rl.g-.502))*1.15*(1.-w));float nl=max(dot(rn,SE),0.);vec3 su=sunAt(0.,nl0)*4.6;vec3 amb=vec3(.10,.16,.27)*smoothstep(-.04,.5,nl0)*.3;
  s=mix(s,vec3(.0035,.013,.034)+s*vec3(.35,.55,.75),w);vec3 v=-(uM*d);vec3 col=s*(su*nl*(1.-.72*sh*smoothstep(0.,.25,nl0))+amb);
  vec3 h=normalize(SE+v);float nh=max(dot(n,h),0.),ro2=.052;float dd=ro2/(PI*pow(nh*nh*(ro2-1.)+1.,2.));float F=.02+.98*pow(1.-max(dot(v,h),0.),5.);col+=su*w*min(dd*F*.25,3.)*(1.-cl)*max(nl0,0.)*1.3;
  float relief=clamp((cl-cu)*2.6,-.6,.8);vec3 cc=vec3(.9,.93,.96)*(sunAt(.0012,nl0+.02)*4.3*clamp(max(nl0,0.)*.92+.06*smoothstep(-.1,.1,nl0)+relief*.35*smoothstep(-.05,.3,nl0),0.,1.2)+amb*1.7);col=mix(col,cc,cl*.96);
  float nt=smoothstep(.06,-.16,nl0);float cy=mx.r;cy=pow(cy,1.5);vec3 cc2=mix(vec3(1.,.55,.22),vec3(1.,.83,.6),smoothstep(.3,1.,cy));col+=cc2*cy*3.2*nt*(1.-cl*.8)*uLights*(.93+.07*sin(uT*3.+h12(floor(t0*3000.))*50.));col+=vec3(.0035,.0055,.011)*nt*(s*5.+cl*1.6);
  float fl=h12(floor(t0*vec2(90.,45.))+floor(uT*1.7));float fp=fract(uT*1.7);col+=vec3(.6,.7,1.)*step(.9975,fl)*smoothstep(.45,.9,cl)*nt*exp(-fp*7.)*(.5+.5*sin(uT*70.))*smoothstep(.6,.2,abs(n.y))*.7;
  c=mix(c,col,edge);}
 if(A.y>0.){float a=max(A.x,0.),b=g.y>0.?mix(A.y,g.x,edge):A.y;const int NS=14;float dt=(b-a)/float(NS);vec3 L=vec3(0.),T=vec3(1.);float mu=dot(d,S),pr=.0597*(1.+mu*mu),gg=.76,pm=.1194*((1.-gg*gg)*(1.+mu*mu))/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));
  for(int i=0;i<NS;i++){vec3 x=ro+d*(a+(float(i)+.5)*dt);float r=length(x),hh=max(r-1.,0.);float er=exp(-hh/HR),em=exp(-hh/HM);vec3 e=bR*er+bM*em*.35;vec3 sT=sunAt(hh,dot(x,S)/r);vec3 z=(bR*er*(pr*sT+.03*sT)+bM*em*.35*pm*sT)*dt;L+=T*z;T*=exp(-e*dt);}
  c=c*mix(vec3(1.),T,.8)+L*mix(9.5,4.6,g.y>0.?edge*smoothstep(.12,.55,dot(-d,N0)):0.);
  if(uAur>0.){for(int i=0;i<10;i++){float rr=1.0085+.0019*float(i);vec2 h=sph(ro,d,rr);for(int z=0;z<2;z++){float t=z==0?h.x:h.y;if(t<0.||t>1e8||(z==1&&g.y>0.))continue;vec3 x=uM*((ro+d*t)/rr);vec3 mp=normalize(vec3(.05,.985,.16));float la=abs(dot(x,mp));float az=atan(x.z,x.x);float wv=.018*(texture(uN3,vec3(x.xz*.9,uT*.006)).a-.5)*2.;float band=exp(-pow((la-.918-wv)/.0085,2.))+.5*exp(-pow((la-.934+wv)/.005,2.));float ray=.35+.9*pow(texture(uN3,vec3(az*3.2,la*2.,uT*.02)).b,2.);float nn=smoothstep(.02,-.22,dot(x,SE));float hgt=float(i)/9.;c+=mix(vec3(.1,1.,.42),vec3(.62,.16,.7),smoothstep(.35,1.,hgt))*band*ray*nn*uAur*.034*(1.-hgt*.65)*smoothstep(0.,.35,abs(dot(d,x*uM))+.12);}}}}
 o=vec4(c,1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb+(textureLod(uB,uv,1.).rgb*.4+textureLod(uB,uv,2.6).rgb*.35+textureLod(uB,uv,4.2).rgb*.25)*.07;o=vec4(grain(film(c*1.05,1.75),gl_FragCoord.xy),1.);}`;
const COPY = HEAD + `uniform sampler2D uI;out vec4 o;void main(){o=vec4(min(texture(uI,uv).rgb,vec3(20.)),1.);}`;

type V = number[]; const R = Math.PI / 180;
const at = (lat: number, lon: number): V => [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
/** Everything about this instant: what is under the camera, the clock used, and where the Sun is. */
function moment(f: Frame) {
  const o = f.opts, view = String(o.view ?? "turn"), home = PLACES.find((p) => placeKey(p) === o.country) ?? PLACES[0]; let when = f.now, lon = home[3], lat = clamp(home[2] * 0.7, -38, 38);
  if (view === "turn") { lon = home[3] - (f.t * 360) / (60 * Number(o.turn ?? 6)); lat = home[2] * 0.42; }
  if (view === "day") { const ms = (f.t * 864e5) / (60 * Number(o.turn ?? 6)); when = new Date(+f.now + ms); lon = home[3] - (ms / 864e5) * 360; lat = 14; }
  if (view === "year") { when = new Date(+f.now + ((f.t / (60 * Number(o.turn ?? 6))) * 365.2422 | 0) * 864e5 + 0); lat = home[2] * 0.3; }
  lon = ((((lon + 180) % 360) + 360) % 360) - 180; return { view, home, when, lat, lon, sun: subsolar(when) };
}
const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 64, 4), p = prog(gl, FS), out = prog(gl, OUT), copy = prog(gl, COPY); let hdr: Target | null = null, bl: Target | null = null; void sunColour;
  const [day, mx, rel, moon, stars] = await Promise.all([picture(gl, "/scenes/earth/day.avif", { repeat: true }), picture(gl, "/scenes/earth/mix.avif", { repeat: true }), picture(gl, "/scenes/earth/relief.avif", { repeat: true }), picture(gl, "/scenes/earth/moon.avif", { repeat: true }), picture(gl, "/scenes/earth/stars.avif", { repeat: true })]);
  return {
    label(f) {
      if (f.opts.label === false) return ""; const m = moment(f), pl: Place | undefined = m.view === "home" || m.view === "year" ? m.home : m.view === "day" ? undefined : nearest(m.lat / 0.42 * 0.8, m.lon) ?? nearest(m.lat, m.lon);
      const fmt = (o: Intl.DateTimeFormatOptions, tz?: string) => new Intl.DateTimeFormat(undefined, { ...o, timeZone: tz }).format(m.when), orbit = f.opts.orbit === false ? "" : orbitMark(m.sun.ecl, fmt({ day: "numeric", month: "long" }, m.home[4]));
      if (m.view === "year") return `<b>${m.home[0]}</b><span>${fmt({ day: "numeric", month: "long", year: "numeric" }, m.home[4])}</span>${orbit}`;
      const solar = () => { const h = (((m.when.getTime() / 36e5 + m.lon / 15) % 24) + 24) % 24; return `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")} by the sun`; };
      const q = pl ?? (m.view === "day" ? m.home : undefined);
      return (q ? `<b>${q[0]}</b><span>${q[1]}, ${fmt({ weekday: "long", hour: "2-digit", minute: "2-digit" }, q[4])}</span>` : `<b>Open ocean</b><span>${solar()}</span>`) + orbit;
    },
    draw(f) {
      const m = moment(f), S0 = at(m.sun.lat, m.sun.lon), o = f.opts, lon = (m.lon + (f.x - 0.5) * 9) * R, lat = (m.lat + (f.y - 0.5) * 6) * R, Z = at(lat, lon), X = unit(cross([0, 1, 0], Z)), Y = cross(Z, X), M = [...X, ...Y, ...Z], S = [dot(S0, X), dot(S0, Y), dot(S0, Z)];
      // Moon: a short version of the standard formula, good to about a degree.
      const n = m.when.getTime() / 864e5 - 10957.5, Mm = (134.963 + 13.064993 * n) * R, lm = (218.316 + 13.176396 * n + 6.289 * Math.sin(Mm)) * R, el = lm - m.sun.ecl, MS = [Math.sin(el), 0.08 * Math.sin((93.272 + 13.22935 * n) * R), -Math.cos(el)];
      const g = m.sun.gmst + lon, cg = Math.cos(g), sg = Math.sin(g), gal = [-0.0548755604, 0.4941094279, -0.867666149, -0.8734370902, -0.44482963, -0.1980763734, -0.4838350155, 0.7469822445, 0.4559837762];
      // screen -> sky -> galaxy, so the Milky Way turns with the real sky
      const eq = [X, Y, Z].map((v) => { const la = Math.asin(clamp(v[1], -1, 1)), ra = m.sun.gmst + Math.atan2(-v[2], v[0]), q = [Math.cos(la) * Math.cos(ra), Math.cos(la) * Math.sin(ra), Math.sin(la)]; return [gal[0] * q[0] + gal[1] * q[1] + gal[2] * q[2], gal[6] * q[0] + gal[7] * q[1] + gal[8] * q[2], gal[3] * q[0] + gal[4] * q[1] + gal[5] * q[2]]; }); void cg; void sg;
      const ar = f.w / f.h, z = Number(o.size ?? 0.5), rad = mix(0.32, 0.72, z), cx = ar > 1.2 ? mix(0.12, 0.3, z) * Math.min(1, ar / 1.78) : 0, cy = mix(0, -0.13, z);
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); drop(gl, bl); hdr = target(gl, f.w, f.h); bl = target(gl, f.w / 4, f.h / 4, { mip: true }); }
      p.use().tex("uDay", 0, day).tex("uMix", 1, mx).tex("uRel", 2, rel).tex("uMoon", 3, moon).tex("uStars", 4, stars).tex("uN3", 5, n3).f("uS", S[0], S[1], S[2]).f("uMoonS", MS[0], MS[1], MS[2]).f("uMp", -0.34 * ar, 0.3 + (f.y - 0.5) * 0.01, 0.034).m3("uM", M).m3("uSky", eq.flat()).f("uT", f.t).f("uAsp", ar).f("uR", rad).f("uC", cx - (f.x - 0.5) * 0.015, cy - (f.y - 0.5) * 0.01).f("uLights", Number(o.lights ?? 0.6) * 1.7).f("uAur", o.aurora === false ? 0 : 1).f("uCl", Number(o.clouds ?? 0.9)); pass(gl, hdr);
      copy.use().tex("uI", 0, hdr.tex[0]); pass(gl, bl); mips(gl, bl!.tex[0]); out.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, bl!.tex[0]); pass(gl, null, f.w, f.h);
    },
  };
};
/** A small map of the year: the Sun, the Earth's path, and where the Earth is on it today. */
function orbitMark(ecl: number, date: string) {
  const a = ecl + Math.PI, x = 60 + 46 * Math.cos(a), y = 30 - 18 * Math.sin(a), tick = [0, 90, 180, 270].map((d) => { const r = d * R; return `<circle cx="${60 + 46 * Math.cos(r)}" cy="${30 - 18 * Math.sin(r)}" r="1.1" fill="#fff" opacity=".5"/>`; }).join("");
  return `<svg viewBox="0 0 120 60" width="120" height="60" aria-label="Earth's place around the Sun on ${date}"><ellipse cx="60" cy="30" rx="46" ry="18" fill="none" stroke="#fff" stroke-opacity=".32"/>${tick}<circle cx="60" cy="30" r="9" fill="#ffc861" opacity=".22"/><circle cx="60" cy="30" r="4.6" fill="#ffd88a"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#8fc4ff" stroke="#0a1020" stroke-width="1"/></svg><small>${date}</small>`;
}
export default make;
