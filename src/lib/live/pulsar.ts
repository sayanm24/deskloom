// A pulsar in the middle of its supernova remnant. The magnetic axis is tilted against the spin axis, so the two beams
// sweep round like a lighthouse and light up the gas they pass. Units: the picture is 2.4 high at the star.
import { drop, FILM, floats, HEAD, mix, noise3, norm, pass, prog, target, type Make, type Target } from "./core";
import { dice, Glow, put, rand, table } from "./sun";

type V = number[]; const D = 7, NP = 72;
const SPIN = norm([0.36, 0.83, 0.42]), TILT = 44 * (Math.PI / 180);
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const CAM = `uniform vec2 uC;uniform float uF,uAsp,uT;uniform mat3 uV;uniform vec3 uO,uE1,uE2;uniform float uPh;
const float D=${D}.,RS=.058,CT=${Math.cos(TILT).toFixed(5)},ST=${Math.sin(TILT).toFixed(5)},LAG=.17;
// The remnant is a slanted egg.
const mat3 AX=mat3(.94,-.34,0.,.34,.94,0.,0.,0.,1.);const vec3 SZ=vec3(2.05,1.22,1.6);
vec3 ro(){return uV*vec3(0.,0.,D);}
vec3 rd(vec2 v){return uV*normalize(vec3((v-.5)*vec2(uAsp,1.)-uC,-uF));}
vec2 pj(vec3 w,mat3 v){vec3 p=w*v;return (uF*p.xy/(D-p.z)+uC)/vec2(uAsp,1.)+.5;}
// Where the beam points, seen at distance r: light from further out left the star earlier.
vec3 beam(float r,float s){float a=uPh-r*LAG;return s*(uO*CT+(uE1*cos(a)+uE2*sin(a))*ST);}`;
const GAS = `uniform sampler3D uN3;
float sq(float x){return x*x;}
float a3(vec3 q,float l){return textureLod(uN3,q,l).a-.5;}
vec3 wb(vec3 p){return vec3(a3(p*.23+.1,1.),a3(p*.23+.43,1.),a3(p*.23+.77,1.));}`;
const NEB = HEAD + CAM + GAS + `uniform sampler2D uOld;uniform mat3 uV0;uniform float uKeep,uFrame,uAmt;uniform vec2 uC0;uniform vec3 uCa,uCb,uCc,uCs;layout(location=0)out vec4 o;layout(location=1)out vec4 od;
void main(){vec2 jj=fract(vec2(uFrame*.7549,uFrame*.5698))-.5;vec2 px=1./vec2(textureSize(uOld,0));vec3 O=ro(),d=rd(uv+jj*px);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803);
 const float R=2.5;float b=dot(O,d),q=b*b-dot(O,O)+R*R;vec3 L=vec3(0.);float T=1.,ds=0.,dw=0.;
 if(q>0.){q=sqrt(q);float t0=max(-b-q,.1),t1=-b+q;const int N=40;float dt=(t1-t0)/float(N);
  for(int i=0;i<N;i++){float t=t0+(float(i)+j)*dt;vec3 p=O+d*t;vec3 w=wb(p*2.2);vec3 e=(AX*p)/SZ+w*.55;float r=length(e),rr=length(p);if(r>1.25)continue;
   float lum=1./(.35+rr*rr*.9);float n1=a3(p*.55+w*.5,0.),n2=a3(p*1.5+w*.6+.4,.5),n3=a3(p*.33+.9,1.);
   float sh=smoothstep(.40,.78,r)*smoothstep(1.16,.86,r+n1*.7);float cl=pow(sat(.5+n1*2.2+n2*1.5),3.);
   vec3 c=mix(uCb,uCa,smoothstep(.55,.95,r+n3*1.6));c=mix(c,uCc,smoothstep(.8,1.12,r+n3));vec3 em=c*sh*(cl*1.9+.10)*lum;
   // cold wind light inside, combed round the spin axis
   float z=dot(p,uO);vec3 pl=p-uO*z;float ro_=length(pl);vec2 dr=vec2(dot(pl,uE1),dot(pl,uE2))/(ro_+.2);float si=a3(vec3(dr*.16,ro_*.95-z*.7-uT*.007)+w*.22,0.)+.5+a3(vec3(dr*.4+.3,ro_*2.6-z*1.9-uT*.011),0.)*.7;
   float sy=exp(-r*r*2.6)*(.10+1.7*pow(sat(si),3.2))*(.35+1.5*smoothstep(-.16,.2,a3(p*.6+.3,.5)));em+=mix(uCs,vec3(.75,.86,1.),.45*exp(-rr*rr*5.))*sy*.7;
   float ex=(sh*cl*.9+sy*.02)*uAmt;float a=1.-exp(-ex*dt);vec3 S=em*uAmt*dt;L+=T*S;float wt=T*dot(S,vec3(.4));ds+=wt*t;dw+=wt;T*=1.-a;}}
 float dist=dw>1e-4?ds/dw:D;vec3 P=O+d*dist;vec3 p0=P*uV0;vec2 pv=(uF*p0.xy/(D-p0.z)+uC0)/vec2(uAsp,1.)+.5;float in1=step(0.,pv.x)*step(pv.x,1.)*step(0.,pv.y)*step(pv.y,1.);
 o=mix(vec4(L,T),textureLod(uOld,pv,0.),uKeep*in1);od=vec4(dist);}`;
// Everything that moves too fast to be averaged over time: beams, the gas they light, wind rings and jets.
const FAST = HEAD + CAM + GAS + `uniform float uBeam,uStar;uniform vec3 uCw;out vec4 o;
float gas(vec3 p){p*=1.3;float n1=a3(p*.42+.3,0.),n2=a3(p*1.3+.6,0.),n3=a3(p*3.4,0.);return .30+2.6*exp(-n1*n1*120.)*(.4+n2*1.6)+max(0.,n2*2.4+n3*1.3+.25);}
float ph(vec3 q){float a=uPh-length(q)*LAG-atan(dot(q,uE2),dot(q,uE1));return a;}
void main(){vec3 O=ro(),d=rd(uv);float b=-dot(O,d);vec3 near=O+d*b;float bs=length(near);bool solid=bs<RS;float stop=solid?b-sqrt(RS*RS-bs*bs):1e3;vec3 L=vec3(0.);
 for(int k=0;k<2;k++){float s=k==0?1.:-1.,r=.4,u=0.,sn=1.;vec3 B;for(int i=0;i<4;i++){B=beam(r,s);float c=dot(d,B);sn=max(1.-c*c,.03);u=(dot(O,B)-c*dot(O,d))/sn;r=mix(r,clamp(u,.02,4.),.8);}
  float w=.012+.052*r,half_=2.6*w/sqrt(max(sn,.06)),tc=dot(B*max(u,0.)-O,d),m=0.;const int N=14;float dt=2.*half_/float(N);
  for(int i=0;i<N;i++){float t=tc-half_+(float(i)+.5)*dt;if(t>stop)continue;vec3 p=O+d*t;float l=length(p);if(l<RS)continue;vec3 ax=beam(l,s);float al=dot(p,ax);if(al<0.)continue;float x=length(p-ax*al)/(.012+.052*l);
   float prof=exp(-x*x*5.)*1.15+.42*exp(-sq((x-.78)*3.6));float fine=.75+.5*a3(vec3(l*.35-uT*.12,x*.22,float(k)*.5+.2),1.5)*2.;m+=prof*fine*(.30+.85*gas(p))/(.05+l*1.05)*dt/(.012+.052*l)*.052;}
  L+=mix(vec3(.55,.75,1.),vec3(.42,.60,1.),sat(r*.6))*m*smoothstep(4.4,1.2,r)*uBeam*6.*(1.-.65*smoothstep(.4,.08,sn));}
 // gas on the swept cone stays lit for a moment after the beam has gone
 for(int z=-1;z<2;z++){float ct=cos(${TILT.toFixed(4)}+float(z)*.035);float dv=dot(d,uO),ov=dot(O,uO);float A=dv*dv-ct*ct,B=ov*dv-ct*ct*dot(O,d),C=ov*ov-ct*ct*dot(O,O),q=B*B-A*C;if(q<0.)continue;q=sqrt(q);for(int i=0;i<2;i++){float t=(-B+(i==0?-q:q))/A;if(t<0.||t>stop)continue;vec3 p=O+d*t;float l=length(p);if(l>3.6||l<RS*1.2)continue;float s=dot(p,uO)>0.?1.:-1.;float a=ph(p)+(s<0.?PI:0.);a=mod(a,2.*PI);
   vec3 nn=normalize(p*dot(p,uO)/(l*l)-uO*1.);float gr=1./(abs(dot(nn,d))+.22);float gl=exp(-a*1.55)*smoothstep(0.,.12,a);float gg=gas(p);L+=smoothstep(0.,.4*l,q/abs(A))*mix(vec3(.42,.62,1.),vec3(.62,.42,1.),sat(a*.45))*gl*gg*gg*gr*.0125/(.12+l*.8)*smoothstep(3.6,1.,l)*uBeam;}}
 // wind: a flat torus with ripples that run outward, brighter where it comes towards us
 {float dv=dot(d,uO),ov=dot(O,uO);float H=.06,ta=(-H-ov)/dv,tb=(H-ov)/dv;if(ta>tb){float x=ta;ta=tb;tb=x;}ta=max(ta,b-1.6);tb=min(min(tb,b+1.6),stop);const int N=28;float dt=(tb-ta)/float(N),m=0.;if(tb>ta)for(int i=0;i<N;i++){vec3 p=O+d*(ta+(float(i)+.5)*dt);float z=dot(p,uO);vec3 pl=p-uO*z;float r=length(pl);if(r>1.5||r<.1)continue;vec3 e=pl/r;float c=dot(e,uE1),s=dot(e,uE2);
    float h=.004+.007*r,h2=.012+.038*r,vz=exp(-z*z/(h*h))+.14*exp(-z*z/(h2*h2));float wo=a3(vec3(c*.16,s*.16,.3+z*.3),0.);float x=r+wo*.16;
    float rip=a3(vec3(c*.13+.2,s*.13,x*1.15-uT*.026),1.)*1.3+a3(vec3(c*.24+.7,s*.24,x*3.1-uT*.068),.6)*1.2+a3(vec3(c*.5+.4,s*.5,x*7.-uT*.154),0.)*.9;float rg=exp(-sq((x-.40)/.026))*max(.1,.6+wo*1.1+.5*a3(vec3(c*.6,s*.6,uT*.02),1.));float body=smoothstep(.36,.62,x)*smoothstep(1.32,.72,x);
    float v=body*(.06+5.5*pow(sat(rip+.44),4.5));float mu=dot(e,-d);float dop=1./pow(1.-.46*mu,2.6);m+=(v*vz+rg*.75*exp(-z*z*3600.))*dop*dt;}
   L+=mix(uCw,vec3(.78,.88,1.),.35)*m*5.5;}
 // jets along the spin axis
 for(int k=0;k<2;k++){float s=k==0?1.:-1.;vec3 J=uO*s;float c=dot(d,J),sn=1.-c*c,u=(dot(O,J)-c*dot(O,d))/sn;u=max(u,0.);if(u>.02&&u<1.9){vec3 bend=(uE1*sin(u*3.1+.6-uT*.07)+uE2*cos(u*2.3-uT*.05))*.05*u*u*2.;float t=dot(J*u+bend-O,d);if(t<stop){vec3 p=O+d*t;float w=.014+.052*u;float x=length(p-J*u-bend)/w;float n=a3(vec3(x*.35*sign(dot(p-J*u,uE1)),u*.7-uT*.05,float(k)*.4),0.)*2.2+a3(vec3(x*.5,u*2.4-uT*.13,.6),0.)*1.6;float v=exp(-x*x*1.5)*(.6+n)+.14*exp(-x*x*.25);L+=mix(vec3(.7,.84,1.),uCw,.5)*max(v,0.)*smoothstep(.06,.2,u)*smoothstep(1.8,.45,u)*(k==0?.42:.16);}}}
 o=vec4(L,1.);}`;
/** Dipole field lines, turned with the star and bent back further out. */
const LVS = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;` + CAM + `uniform float uPx;out vec2 uv;out vec3 wp;flat out vec4 m0;out float gain;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
vec3 pt(float s,float k){float g=floor(k/7.),q=h1(g+.5),op=step(.70,h1(g+3.1)),j=k-g*7.;float ps=6.2832*(h1(g+1.7)+(h1(k+5.)-.5)*.02),L=mix(.13,.80,q*q)*(1.+(h1(k+2.)-.5)*.05);vec3 M=beam(0.,1.),X=normalize(cross(M,uO)),Y=cross(M,X);vec3 e=X*cos(ps)+Y*sin(ps),p;
 if(op>.5){float sg=h1(g+8.)>.5?1.:-1.,th0=.12+.5*q,r=RS+s*s*1.45;float th=th0*pow(r/RS,.36)*.62;p=(M*sg*cos(th)+e*sin(th))*r;}
 else{float t0=asin(sqrt(RS/L)),th=mix(t0,3.14159-t0,s),sn=sin(th);p=(M*cos(th)+e*sn)*L*sn*sn;p+=e*L*.015*sin(th*3.+uT*.5+k);}
 float r=length(p),a=-(r-RS)*(.55+.25*op),c=cos(a),z=sin(a);return p*c+cross(uO,p)*z+uO*dot(uO,p)*(1.-c);}
void main(){float k=float(gl_InstanceID);int i=gl_VertexID>>1;float sd=float(gl_VertexID&1)*2.-1.,st=1./${NP - 1}.,s=float(i)*st;vec3 w=pt(s,k);vec2 A=pj(pt(max(s-st,0.),k),uV)*vec2(uAsp,1.),B=pj(pt(min(s+st,1.),k),uV)*vec2(uAsp,1.),C=pj(w,uV)*vec2(uAsp,1.);vec2 t=B-A;float tl=length(t);t=tl>1e-6?t/tl:vec2(1.,0.);
 float g=floor(k/7.);float wd=mix(.0022,.0045,h1(k+4.))*uF/(D-dot(w,uV[2])),ww=max(wd,uPx*1.6);gain=wd/ww;C+=vec2(-t.y,t.x)*sd*ww;uv=vec2(s,sd);wp=w;m0=vec4(h1(k+.3),h1(g+6.),step(.70,h1(g+3.1)),mix(.13,.80,h1(g+.5)*h1(g+.5)));gl_Position=vec4(C/vec2(uAsp,1.)*2.-1.,0.,1.);}`;
const LFS = HEAD + CAM + `uniform sampler3D uR;uniform float uLn;in vec3 wp;flat in vec4 m0;in float gain;out vec4 o;
float n1(float x,float y){return textureLod(uR,vec3(x,y,y*7.3)/64.,0.).r;}
void main(){vec3 O=ro(),d=wp-O;float L=length(d);d/=L;float b=-dot(O,d),h=dot(O,O)-b*b,v=1.;if(h<RS*RS){if(L>b-sqrt(RS*RS-h)+.004)discard;}
 float s=clamp(uv.x,0.,1.),r=length(wp),y=m0.x*600.,len=m0.w*3.;float g=exp(-uv.y*uv.y*4.6)-.01;
 // plasma leaves both poles and streams along the line
 float x=m0.z>.5?s*s*10.-uT*1.7:abs(s-.5)*len*26.+uT*2.6;float f=n1(x,y)*.5+n1(x*2.7+uT,y+7.)*.3;f=.10+2.4*pow(f+.12,3.);float bl=.35+.65*smoothstep(.2,.9,.5+.5*sin(uT*.22+m0.y*40.));
 float e=f*bl*g*gain*(m0.z>.5?smoothstep(1.,.1,s)*.7:1.)*(.35+.10/(r+.05));vec3 c=mix(vec3(.38,.55,1.),vec3(.72,.50,1.),m0.y);o=vec4(mix(c,vec3(.85,.93,1.),sat(e*.8))*e*uLn,0.);}`;
const FP = 40, FMAX = 5400;
/** Filaments follow the edges between bubbles of gas, so they meet in a net, then get frayed by smooth noise. x,y,z and how far out. */
function net() {
  const r = rand(4242), G = 24, tab = new Float32Array(G * G * G * 3).map(() => r() * 2 - 1), sm = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
  const wob = (x: number, y: number, z: number, f: number, amp: number, o: V) => { x = x * f + 100; y = y * f + 100; z = z * f + 100; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k); for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2, g = (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * amp, n = ((((k + d) % G) * G + ((j + b) % G)) * G + ((i + a) % G)) * 3; o[0] += tab[n] * g; o[1] += tab[n + 1] * g; o[2] += tab[n + 2] * g; } };
  const ball = (): V => { for (;;) { const p = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]; if (Math.hypot(...p) < 1) return p; } }, dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const pts = new Float32Array(FMAX * FP * 4), inf = new Float32Array(FMAX * 4); let n = 0;
  const line = (at: (s: number) => V, id: number, light: number, wide: number) => { if (n >= FMAX) return; for (let i = 0; i < FP; i++) { const p = at(i / (FP - 1)), o: V = [0, 0, 0]; wob(p[0], p[1], p[2], 1.9, 0.2, o); wob(p[0], p[1], p[2], 4.7, wide < 0.006 ? 0.085 : 0.05, o); if (wide < 0.006) { wob(p[0] + id * 0.05, p[1], p[2], 10.5, 0.03, o); wob(p[0] + id * 3, p[1], p[2], 23, 0.006, o); } const e = [p[0] + o[0], p[1] + o[1], p[2] + o[2]], R = Math.hypot(...e), x = e[0] * 2.05, y = e[1] * 1.22; pts.set([x * 0.94 - y * 0.34, x * 0.34 + y * 0.94, e[2] * 1.6, R], (n * FP + i) * 4); } inf.set([r(), light, wide, r()], n * 4); n++; };
  for (const [count, min, power] of [[95, 0.4, 1], [420, 0.5, 0.42]]) {
    const seed = Array.from({ length: count }, () => { const p = ball(), l = Math.hypot(...p); return p.map((v) => (v / l) * (0.3 + 0.95 * Math.cbrt(l * l * l))); }), done = new Set<string>();
    for (let k = 0; k < count * 34; k++) {
      const p = ball().map((v) => v * 1.02); if (Math.hypot(...p) < min) continue; const n3: V = [0, 0, 0], d3: V = [9, 9, 9]; for (let i = 0; i < count; i++) { const g = seed[i], x = p[0] - g[0], y = p[1] - g[1], z = p[2] - g[2], d = x * x + y * y + z * z; if (d >= d3[2]) continue; const j = d < d3[0] ? 0 : d < d3[1] ? 1 : 2; d3.splice(j, 0, d); n3.splice(j, 0, i); d3.length = n3.length = 3; }
      const near = n3.sort((a, b) => a - b), key = near.join(); if (done.has(key)) continue; done.add(key);
      const [a, b, c] = near.map((i) => seed[i]), u = sub(b, a), v = sub(c, a), t = norm(cross(u, v)), h1 = (dot(b, b) - dot(a, a)) / 2, h2 = (dot(c, c) - dot(a, a)) / 2, uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), D = uu * vv - uv * uv; if (D < 1e-6) continue; const da = h1 - dot(u, p), db = h2 - dot(v, p), ka = (da * vv - db * uv) / D, kb = (db * uu - da * uv) / D, q = [0, 1, 2].map((i) => p[i] + u[i] * ka + v[i] * kb);
      const free = (s: number) => { const x = q[0] + t[0] * s, y = q[1] + t[1] * s, z = q[2] + t[2] * s, m = (x - a[0]) ** 2 + (y - a[1]) ** 2 + (z - a[2]) ** 2 - 1e-5; if (x * x + y * y + z * z > 1.25) return false; for (const g of seed) if ((x - g[0]) ** 2 + (y - g[1]) ** 2 + (z - g[2]) ** 2 < m) return false; return true; };
      if (!free(0)) continue; let s0 = 0, s1 = 0; while (s0 > -1.2 && free(s0 - 0.02)) s0 -= 0.02; while (s1 < 1.2 && free(s1 + 0.02)) s1 += 0.02; if (s1 - s0 < 0.05) continue; const mid = Math.hypot(...[0, 1, 2].map((i) => q[i] + (t[i] * (s0 + s1)) / 2)); if (mid < min) continue;
      const li = power * (0.12 + 1.5 * Math.pow(r(), 2.6)), many = 2 + Math.round(2 * Math.min(1, li)); s0 -= 0.02; s1 += 0.02;
      for (let m = 0; m < many; m++) { const x = r() - 0.5, y = r() - 0.5, g = 0.03 * power + 0.008, a0 = s0 + (s1 - s0) * r() * 0.3 * Math.min(1, m), a1 = s1 - (s1 - s0) * r() * 0.3 * Math.min(1, m), n1 = norm(u), n2 = cross(t, n1); line((s) => { const z = a0 + (a1 - a0) * s, w = g * (0.25 + Math.sin(s * 3.14)); return [0, 1, 2].map((i) => q[i] + t[i] * z + (n1[i] * x + n2[i] * y) * w); }, r(), li * (0.3 + r()) * (m ? 0.45 : 1), m === 0 ? (0.03 + 0.04 * r()) * (0.45 + 0.55 * power) : 0.001 + 0.0022 * Math.pow(r(), 3)); }
      // short fingers of gas, pointing out from the star
      for (let m = 0; m < (power < 1 ? 1 : 3); m++) { const z = s0 + (s1 - s0) * r(), b0 = [0, 1, 2].map((i) => q[i] + t[i] * z), l = (0.05 + 0.17 * r()) * (r() < 0.3 ? -0.8 : 1), k1 = (r() - 0.5) * 0.1, up = norm(b0); line((s) => [0, 1, 2].map((i) => b0[i] + up[i] * l * s + t[i] * k1 * s * s), r(), li * 0.9 * (0.3 + r()), 0.010 + 0.022 * r()); }
    }
  }
  return { pts, inf, n };
}
const FVS = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;` + CAM + `uniform sampler2D uP,uI;uniform float uPx;out vec2 uv;out vec4 wp;flat out vec4 m0;out float gain;
vec4 pt(int i){vec4 p=texelFetch(uP,ivec2(clamp(i,0,${FP - 1}),gl_InstanceID),0);p.xyz*=1.+.012*sin(uT*.05+p.w*5.);p.xyz+=.010*sin(p.yzx*4.+uT*vec3(.11,.09,.13));return p;}
void main(){int i=gl_VertexID>>1;float sd=float(gl_VertexID&1)*2.-1.;vec4 w=pt(i);m0=texelFetch(uI,ivec2(0,gl_InstanceID),0);vec2 A=pj(pt(i-1).xyz,uV)*vec2(uAsp,1.),B=pj(pt(i+1).xyz,uV)*vec2(uAsp,1.),C=pj(w.xyz,uV)*vec2(uAsp,1.);vec2 t=B-A;float tl=length(t);t=tl>1e-6?t/tl:vec2(1.,0.);
 float wd=m0.z*uF/(D-dot(w.xyz,uV[2])),ww=max(wd,uPx*1.5);gain=wd/ww;
 // a ribbon seen end-on would fan out into a star, so it fades instead
 gain*=smoothstep(.35,.85,tl/(length(pt(i+1).xyz-pt(i-1).xyz)*uF/(D-dot(w.xyz,uV[2]))+1e-5));C+=vec2(-t.y,t.x)*sd*ww;uv=vec2(float(i)/${FP - 1}.,sd);wp=vec4(w.xyz+(uV[0]*-t.y+uV[1]*t.x)*sd*m0.z,w.w);gl_Position=vec4(C/vec2(uAsp,1.)*2.-1.,0.,1.);}`;
const FFS = HEAD + CAM + GAS + `uniform float uBeam,uAmt,uLod;uniform vec3 uCa,uCb,uCc,uCs;in vec4 wp;flat in vec4 m0;in float gain;out vec4 o;
void main(){vec3 p=wp.xyz;float l=length(p),r=wp.w,s=clamp(uv.x,0.,1.);float g=exp(-uv.y*uv.y*4.6)-.01;float n1=a3(p*.33+.9,1.),n2=a3(p*1.1+.3,0.);
 // gas is a slice through one shared 3D noise, so neighbouring ribbons join into one torn cloud
 vec3 q=p-p/l*uT*.0022;q+=wb(q*6.)*.10;float f1=a3(q*2.2,max(0.,uLod+1.14)),f2=a3(q*4.9+.3,max(0.,uLod+2.29)),f3=a3(q*11.+.6,max(0.,uLod+3.46));bool wide=m0.z>.006;float tear=exp(-f1*f1*260.)*(.55+1.6*max(0.,f3+.2))+exp(-f2*f2*200.)*(.25+.9*max(0.,f3+.15));tear=wide?tear+.05+.35*max(0.,f1+f3*.8):.12+tear*1.3;
 float e=1.1*m0.y*smoothstep(0.,.15,s)*smoothstep(1.,.85,s)*tear*pow(max(0.,.8+n2*3.),1.5)*g*gain/(.30+l*l*.5);e*=mix(.35,1.,smoothstep(.15,.95,length(p-uV[2]*dot(p,uV[2]))));
 float h=r+n1*1.5+(m0.w-.5)*.28;vec3 c=mix(mix(uCb,uCs*.5+.5,.35),uCb,smoothstep(.35,.62,h));c=mix(c,uCa,smoothstep(.60,.84,h));c=mix(c,uCc,smoothstep(.86,1.1,h));c=mix(c,vec3(1.,.93,.85),sat(e*.12));
 // the beam lights each thread as it goes by, and the glow fades after it
 float lit=0.;for(int k=0;k<2;k++){float s2=k==0?1.:-1.;float a=acos(clamp(dot(p/l,beam(l,s2)),-1.,1.));lit+=exp(-a*a*90.);float co=acos(clamp(dot(p/l,uO*s2),-1.,1.))-${TILT.toFixed(4)};float lag=mod(uPh-l*LAG-atan(dot(p,uE2),dot(p,uE1))+(k==1?PI:0.),2.*PI);lit+=.55*exp(-co*co*70.)*exp(-lag*1.5)*smoothstep(0.,.1,lag);}
 o=vec4((c*(1.+lit*.8*uBeam)+vec3(.45,.62,1.)*lit*1.6*uBeam)*e*uAmt,0.);}`;
const COMP = HEAD + CAM + GAS + `uniform sampler2D uNe,uFa,uLi,uFi;uniform float uGl,uSt;out vec4 o;
vec3 stars(vec3 d){vec3 c=vec3(0.);d=d*uV;vec2 p=d.xy/-d.z*uSt;for(int i=0;i<3;i++){float z=i==0?90.:i==1?38.:13.;vec2 q=p*z+float(i)*17.3,k=floor(q),f=fract(q)-.5;vec2 h=h22(k+float(i)*7.);float m=h12(k+3.+float(i)*31.);m=pow(m,i==2?14.:34.)*(.3+m);float r=length(f-(h-.5)*.7);float sz=fwidth(q.x)*(.6+.7*m)+.004;vec3 t=mix(vec3(1.,.62,.36),vec3(.62,.78,1.),smoothstep(.1,.8,h12(k+9.)));c+=t*m*exp(-r*r/(sz*sz))*(i==2?7.:3.);}return c;}
void main(){vec3 O=ro(),d=rd(uv);float b=-dot(O,d);vec3 near=O+d*b;float bs=length(near);
 // the star's gravity bends what lies behind it
 vec3 db=normalize(d-near/max(bs,RS)*(.3*RS*RS/max(bs,RS)));vec4 N=texture(uNe,uv);vec3 c=stars(db)*pow(max(N.a,0.),1.6)+N.rgb+texture(uFi,uv).rgb+texture(uFa,uv).rgb;float app=RS*1.29;
 float e=smoothstep(app+fwidth(bs),app-fwidth(bs),bs);
 if(e>0.){float sa=min(bs/app,1.),ca=sqrt(1.-sa*sa);
  // bent light shows well over half of the surface: Beloborodov's relation between viewing and emission angle
  float cp=1.-(1.-ca)/(1.-.42);vec3 n=normalize(-d*cp+near/max(bs,1e-5)*sqrt(max(0.,1.-cp*cp)));vec3 M=beam(0.,1.);float mm=dot(n,M);float az=uPh;vec3 X=normalize(cross(M,uO)),Y=cross(M,X);vec3 s=vec3(dot(n,X),dot(n,Y),mm);
  float t1=a3(s*.24+.2,0.),t2=a3(s*.55+uT*.004,0.),t3=a3(s*1.4-uT*.006,.5);float cr=exp(-sq(t1*13.))*.6+exp(-sq(t2*9.))*.35;float cap=exp(-(1.-abs(mm))*26.),ring=exp(-sq((1.-abs(mm)-.075)*42.));
  vec3 sc=mix(vec3(.16,.34,1.),vec3(.55,.76,1.),sat(.45+t2*1.6+t3*1.3))*(.65+1.3*cr+t3*.7)*(.45+.55*ca)*4.2+vec3(.75,.88,1.)*(cap*26.+ring*5.)*(.4+.6*ca)+vec3(.35,.55,1.)*pow(1.-ca,3.)*1.6;c=mix(c,sc,e);}
 c+=texture(uLi,uv).rgb;float h=max(bs,app)/app;c+=vec3(.42,.62,1.)*(.55*exp(-(h-1.)*2.6)+.16/(h*h)+.035/h)*(1.-e*.8)*uGl;o=vec4(min(c,vec3(80.)),1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;uniform float uExp;out vec4 o;void main(){vec3 c=mix(texture(uI,uv).rgb,texture(uB,uv).rgb,.2);vec2 v=uv-.5;c*=uExp*(1.-.5*dot(v,v));c+=dot(c,vec3(.3,.5,.2))*smoothstep(1.,8.,dot(c,vec3(.33)))*.5;c=1.-exp(-c);c=mix(c,c*c*(3.-2.*c),.5);o=vec4(grain(pow(c,vec3(.88)),gl_FragCoord.xy),1.);}`;

/** Outer gas, inner gas, oldest gas, wind light inside, rings. */
const TINTS: Record<string, V[]> = {
  crab: [[1, 0.3, 0.1], [0.16, 0.66, 0.62], [0.95, 0.14, 0.09], [0.2, 0.4, 1], [0.35, 0.55, 1]],
  rose: [[1, 0.2, 0.42], [0.5, 0.32, 1], [0.8, 0.08, 0.3], [0.32, 0.34, 1], [0.6, 0.5, 1]],
  ember: [[1, 0.36, 0.07], [0.95, 0.52, 0.14], [0.85, 0.08, 0.03], [0.62, 0.2, 0.1], [1, 0.75, 0.5]],
  ice: [[0.3, 0.62, 1], [0.5, 0.9, 1], [0.2, 0.3, 0.9], [0.16, 0.42, 1], [0.5, 0.75, 1]],
  aurora: [[0.35, 0.95, 0.4], [0.12, 0.75, 0.75], [0.8, 0.75, 0.25], [0.12, 0.45, 0.8], [0.4, 0.75, 1]],
};
const make: Make = async (gl) => {
  floats(gl); const n3 = noise3(gl, 64, 4), rn = dice(gl), neb = prog(gl, NEB), fast = prog(gl, FAST), lin = prog(gl, LFS, LVS), fil = prog(gl, FFS, FVS), comp = prog(gl, COMP), out = prog(gl, OUT), glow = new Glow(gl, 7);
  const web = net(); const tp = table(gl, FP, FMAX), ti = table(gl, 1, FMAX); put(gl, tp, 0, FP, FMAX, web.pts); put(gl, ti, 0, 1, FMAX, web.inf);
  const e1 = norm(cross(SPIN, [0, 0, 1])), e2 = cross(SPIN, e1); let a: Target | null = null, b: Target | null = null, F: Target | null = null, S: Target | null = null, K: Target | null = null, C: Target | null = null, fr = 0, phase = NaN, old: V = [], oc: [number, number] = [0, 0], sig = "";
  return {
    draw(f) {
      const o = f.opts, t = f.t, spin = Number(o.spin ?? 1), zoom = Number(o.zoom ?? 1), ar = f.w / f.h, tn = TINTS[String(o.tint ?? "crab")] ?? TINTS.crab, amt = Number(o.neb ?? 0.7), ln = Number(o.lines ?? 0.7);
      const step = (2 * Math.PI) / 9 * spin; phase = Number.isNaN(phase) || f.still ? t * step + 0.6 : phase + step * f.dt;
      const ya = 0.22 * Math.sin(t * 0.021) + (f.x - 0.5) * 0.12, pa = 0.07 * Math.sin(t * 0.016 + 1) - (f.y - 0.5) * 0.08, cy = Math.cos(ya), sy = Math.sin(ya), cp = Math.cos(pa), sp = Math.sin(pa);
      const V: V = [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp], fo = (D / 2.4) * zoom * Math.min(1, 0.62 + 0.24 * ar), c: [number, number] = [ar > 1.2 ? 0.07 * ar : 0, 0.02];
      const vs = Math.min(0.6, 1100 / f.w), W = Math.round(f.w * vs), H = Math.round(f.h * vs), cs = Math.min(1, 2560 / Math.max(f.w, f.h)), fw = Math.round(f.w * cs), fh = Math.round(f.h * cs), fs = Math.min(1, 1440 / f.w), ks = Math.min(1, 2048 / fw), key = [zoom, String(o.tint), amt].join(), fresh = !a || a.w !== W || a.h !== H;
      if (fresh || !S || S.w !== fw || S.h !== fh) { [a, b, F, S, K, C].forEach((x) => drop(gl, x)); a = target(gl, W, H, { n: 2 }); b = target(gl, W, H, { n: 2 }); F = target(gl, f.w * fs, f.h * fs); S = target(gl, fw, fh); K = target(gl, fw * ks, fh * ks); C = target(gl, fw, fh); }
      const cam = (p: ReturnType<typeof prog>) => p.use().f("uC", c[0], c[1]).f("uF", fo).f("uAsp", ar).f("uT", t).m3("uV", V).f("uO", SPIN[0], SPIN[1], SPIN[2]).f("uE1", e1[0], e1[1], e1[2]).f("uE2", e2[0], e2[1], e2[2]).f("uPh", phase);
      const dye = (p: ReturnType<typeof prog>) => ["uCa", "uCb", "uCc", "uCs"].forEach((n, k) => p.f(n, tn[k][0], tn[k][1], tn[k][2]));
      const many = fresh || f.still ? 20 : key !== sig ? 4 : 1; sig = key; if (!old.length || many > 1) { old = V; oc = c; }
      for (let i = 0; i < many; i++) { [a, b] = [b!, a!]; cam(neb).tex("uN3", 0, n3).tex("uOld", 1, b.tex[0]).m3("uV0", old).f("uC0", oc[0], oc[1]).f("uKeep", many > 1 ? i / (i + 1) : 0.9).f("uFrame", fr++ % 256).f("uAmt", amt * 1.4); dye(neb); pass(gl, a); old = V; oc = c; }
      const be = Number(o.beam ?? 1), ct = Math.cos(TILT), st = Math.sin(TILT), aim = Math.max(...[1, -1].map((s) => { const m = [0, 1, 2].map((i) => s * (SPIN[i] * ct + (e1[i] * Math.cos(phase) + e2[i] * Math.sin(phase)) * st)); return m[0] * V[6] + m[1] * V[7] + m[2] * V[8]; })), beat = Math.pow(Math.max(0, aim), 5);
      cam(fast).tex("uN3", 0, n3).f("uBeam", be).f("uCw", tn[4][0], tn[4][1], tn[4][2]); pass(gl, F);
      const clear = (x: Target) => { gl.bindFramebuffer(gl.FRAMEBUFFER, x.fb); gl.viewport(0, 0, x.w, x.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      clear(K!); if (amt >= 0.02) { dye(cam(fil).tex("uP", 0, tp).tex("uI", 1, ti).tex("uN3", 2, n3).f("uPx", 1 / K!.h).f("uBeam", be).f("uAmt", amt * 1.4).f("uLod", Math.log2((64 * D) / (fo * K!.h)) + 0.3)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, FP * 2, web.n); }
      clear(S); if (ln >= 0.02) { cam(lin).tex("uR", 0, rn).f("uPx", 1 / fh).f("uLn", ln * 1.5); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, NP * 2, Math.round(mix(160, 620, ln))); } gl.disable(gl.BLEND);
      cam(comp).tex("uN3", 0, n3).tex("uNe", 1, a!.tex[0]).tex("uFa", 2, F!.tex[0]).tex("uLi", 3, S.tex[0]).tex("uFi", 4, K!.tex[0]).f("uSt", (1.6 * fo * 2.4) / D).f("uGl", 1 + beat * be * (o.calm === false ? 6 : 0.9)); pass(gl, C);
      const g = glow.run(C!.tex[0], fw, fh, 0.66); out.use().tex("uI", 0, C!.tex[0]).tex("uB", 1, g).f("uExp", 1.15); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
