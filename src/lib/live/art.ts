// Anime pictures brought to life: figure and background are separate layers, hair and cloth follow
// a painted motion map, eyes blink, lights breathe, and the weather belongs to each scene.
import { drop, HEAD, mips, pass, picture, prog, target, type Frame, type Make, type Target } from "./core";

interface Art { eyes: number[][]; lash: number[]; pivot: [number, number]; chest: number; weather: number; tint: number[]; glow: number[] }
// Positions are in the picture's own 1024 x 576 grid, measured from the top left.
const ART: Record<string, Art> = {
  lantern: { eyes: [[501, 199, 20, 14], [568, 223, 17, 14]], lash: [0.14, 0.06, 0.08], pivot: [600, 400], chest: 330, weather: 1, tint: [1, 0.62, 0.32], glow: [1, 0.55, 0.25] },
  moonhair: { eyes: [[503, 238, 13, 9.5], [549, 248, 11.5, 9.5]], lash: [0.32, 0.16, 0.14], pivot: [520, 300], chest: 390, weather: 2, tint: [1, 0.85, 0.75], glow: [1, 0.9, 0.78] },
  citynight: { eyes: [[555, 212, 18, 13], [629, 201, 19, 13.5]], lash: [0.2, 0.1, 0.12], pivot: [600, 300], chest: 400, weather: 3, tint: [0.7, 0.82, 1], glow: [1, 0.86, 0.6] },
  rainwalk: { eyes: [[600, 236, 15, 12.5], [656, 226, 15.5, 12.5]], lash: [0.15, 0.09, 0.09], pivot: [555, 380], chest: 380, weather: 4, tint: [0.82, 0.93, 1], glow: [1, 0.9, 0.7] },
};
const FS = HEAD + `uniform sampler2D uB,uF,uA,uM,uL;uniform vec4 uE[2];uniform vec3 uLash,uTint,uGl;uniform vec2 uPv,uFit,uCam,uRes;uniform float uT,uBl,uCh,uW,uDen,uGust,uPar;uniform int uK;out vec4 o;
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3)*.0625;}
// Wind travels across the picture from left to right, so strands move one after another.
vec2 wind(vec2 q,float s){float g=.55+.9*fb(vec2(q.x*1.6-uT*.42,uT*.11+s));float a=uT*1.25-q.x*7.+q.y*5.+s;return vec2(sin(a)+.45*sin(a*1.9+1.3)+.22*sin(a*3.7+q.y*22.),.55*cos(a*.93+.6)+.3*sin(a*2.1+q.x*17.))*g*uGust;}
vec2 blink(vec2 q,out float lid){lid=0.;if(uBl<=.001)return q;for(int i=0;i<2;i++){vec4 e=uE[i];vec2 d=(q-e.xy)/e.zw;if(abs(d.x)<1.25&&d.y>-1.4&&d.y<1.75){float w=sqrt(max(0.,1.-d.x*d.x*.72)),L=mix(1.05,-.62,uBl)*w-(1.-w)*.25;float f=smoothstep(1.25,1.02,abs(d.x));if(d.y>L){float y=mix(1.16,1.75,clamp((d.y-L)/(1.75-L),0.,1.));q.y=mix(q.y,e.y+e.w*y,f);}lid=max(lid,f*smoothstep(.2,.06,abs(d.y-L-.04))*smoothstep(1.12,.9,abs(d.x))*smoothstep(.15,.5,uBl));}}return q;}
vec2 flowUv(vec2 q,vec2 dir,float ph){return q-dir*ph;}
vec4 spark(vec2 p,float n,float sp,float sz,vec3 col){vec4 r=vec4(0.);for(int i=0;i<2;i++){float k=float(i);vec2 g=p*n*(1.+k*.6)+vec2(k*7.3+sin(uT*.13+k)*.4,-uT*sp*(1.+k*.4)*n);vec2 c=floor(g),f=fract(g)-.5;vec2 h=h22(c+k*31.);if(h.x>.42*uDen+.08)continue;vec2 w=(h-.5)*.6+.12*vec2(sin(uT*(.6+h.y)+h.x*40.),cos(uT*(.5+h.x)+h.y*40.));float d=length(f-w);float tw=.45+.55*sin(uT*(1.+2.*h.y)+h.x*60.);r.rgb+=col*(exp(-d*d*sz)*.9+exp(-d*d*sz*9.)*1.2)*max(tw,0.);}return r;}
vec4 petal(vec2 p,float n,float sp,float s,vec3 c1,vec3 c2){vec4 r=vec4(0.);vec2 g=p*n+vec2(-uT*sp*.75-.25*sin(uT*.4+s),uT*sp);vec2 c=floor(g);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 id=c+vec2(x,y),h=h22(id+s*17.);if(h.x>.5*uDen+.04)continue;vec2 w=vec2(x,y)+.5+(h-.5)*.8+vec2(sin(uT*(.7+h.y)+h.x*30.),cos(uT*(.9+h.x)+h.y*20.))*.16-fract(g);float a=uT*(1.1+h.y*1.6)+h.x*40.;w=mat2(cos(a),sin(a),-sin(a),cos(a))*w;w.y*=.95+1.3*abs(sin(a*.8+h.y*9.));float z=.085+.055*h.y;w/=z;float d=max(length(vec2(w.x,abs(w.y)+.62))-1.177,.2-length(vec2(w.x-.98,w.y)));float m=smoothstep(.05,-.05,d);r=mix(r,vec4(mix(c1,c2,clamp(.5+.6*w.x,0.,1.)),1.),m*.92);}return r;}
float rain(vec2 p,float n,float sp,float s){p.x+=p.y*.11;vec2 g=vec2(p.x*n,p.y*n*.07+uT*sp);float col=floor(g.x);g.y+=h12(vec2(col,s))*9.;vec2 c=vec2(col,floor(g.y)),f=fract(g);vec2 h=h22(c+s*13.);if(h.x>.55*uDen+.1)return 0.;float x=abs(f.x-.2-.6*h.y);return smoothstep(.055,0.,x)*smoothstep(0.,.08,f.y)*smoothstep(.55+.3*h.y,.1,f.y);}
vec3 lift(vec2 p){ // paper lanterns drifting up, far away
 vec3 r=vec3(0.);for(int i=0;i<3;i++){float k=float(i),n=3.4+k*2.6;vec2 g=p*n+vec2(k*3.7,-uT*(.05+.018*k)*n*.5);vec2 c=floor(g),h=h22(c+k*23.);if(h.x>.34*uDen+.06)continue;vec2 f=fract(g)-.5-(h-.5)*.5;f.x+=.05*sin(uT*.6+h.y*30.);float b=smoothstep(.075,.055,max(abs(f.x)*(1.15+f.y*2.2),abs(f.y)*.82));float gl=exp(-dot(f,f)*70.);float fl=.86+.14*sin(uT*(5.+3.*h.y)+h.x*50.);r+=(vec3(1.5,.72,.26)*b*(.62-f.y*4.)+vec3(1.,.42,.13)*gl*.42)*fl*(1.-k*.24);}return r;}
void main(){vec2 q0=(uv-.5)*uFit+.5;vec2 px=vec2(uRes.x/uRes.y,1.);
 // background layer
 float db=texture(uA,q0).g;vec2 qb=q0-uCam*(db*.35-.15)*uPar;vec3 mv=texture(uM,qb).rgb;qb-=wind(qb*.8+3.,2.)*mv.b*vec2(.0042,.0016)*uW;vec3 li=texture(uL,qb).rgb;vec3 c;
 if(li.g>.01){vec2 dir=vec2(.045,.0)*li.g;float a=fract(uT*.028),b=fract(uT*.028+.5);vec2 wv=vec2(0.,.004*(fb(qb*6.+uT*.05)-.45))*li.g;vec3 ca=texture(uB,flowUv(qb,dir,a)+wv).rgb,cb=texture(uB,flowUv(qb,dir,b)+wv).rgb;c=mix(ca,cb,abs(a*2.-1.));}else c=texture(uB,qb).rgb;
 vec3 L0=c;float cell=h12(floor(qb*vec2(210.,118.)));float fl=uK==3?mix(1.,.5+.65*smoothstep(.22,.62,vn(qb*vec2(80.,46.)+vec2(uT*.11,uT*.27))),step(qb.y,.52)):.86+.14*sin(uT*2.1+qb.x*9.)*sin(uT*3.3+qb.x*5.)+.06*sin(uT*7.+qb.x*30.);
 float pul=1.;if(uK==2)fl=.97+.05*sin(uT*.8);c*=mix(1.,fl*pul*1.12,li.r);c+=uGl*li.b*(.05+.05*sin(uT*.9)+.12*(fl-.8)*step(uK==3?9.:0.,1.))*.9;
 if(uK==2){vec2 g=floor(qb*vec2(64.,36.));float s=h12(g);vec2 f=fract(qb*vec2(64.,36.))-.5-(h22(g)-.5)*.6;float dk=smoothstep(.3,.12,max(L0.r,max(L0.g,L0.b)));c+=vec3(.8,.9,1.)*step(.8,s)*smoothstep(.09,0.,length(f))*dk*pow(.5+.5*sin(uT*(1.+3.*s)+s*90.),3.)*step(.45,qb.y);}
 if(uK==3){float s=fract(uT/9.+.35),id=floor(uT/9.+.35);vec2 a=vec2(.1+.75*h12(vec2(id,3.)),.97),v=normalize(vec2(-.82,-.34));vec2 r=(qb-a)*px-v*px*s*3.2*.6;float al=dot(r,v),ac=abs(dot(r,vec2(-v.y,v.x)));float tr=smoothstep(.0016,0.,ac)*smoothstep(-.24,0.,al)*step(al,.003)*smoothstep(.0,.02,s)*smoothstep(.34,.2,s);c+=vec3(.85,.93,1.)*tr*smoothstep(.55,.66,qb.y)*1.3;}
 if(uK==1){vec3 lf=lift((q0-uCam*.01)*px);c+=lf*smoothstep(.22,.42,q0.y);float ms=fb(vec2(q0.x*3.-uT*.05,q0.y*7.));c=mix(c,vec3(.13,.17,.36),smoothstep(.3,.0,q0.y)*ms*.55);}
 if(uK==4){float r1=rain(q0*px,46.,2.3,1.)*.32+rain(q0*px+.3,30.,2.1,5.)*.42;c=mix(c*vec3(.86,.93,.98),vec3(.86,.94,1.),r1*.5);float ms=fb(vec2(q0.x*2.5-uT*.04,q0.y*5.+uT*.01));c=mix(c,vec3(.74,.84,.87),smoothstep(.55,.0,q0.y)*ms*.42);}
 // figure layer
 vec2 qf=q0-uCam*(texture(uA,q0).g*.55+.35)*uPar;vec3 mf=texture(uM,qf).rgb;float br=sin(uT*1.55);qf.y-=br*.0011*smoothstep(uCh-.25,uCh+.05,qf.y)*(1.-mf.g);
 float an=mf.g*(.0085*sin(uT*.52)+.003*sin(uT*1.13))*uW;vec2 rv=(qf-uPv)*px;qf+=vec2(rv.y*an,-rv.x*an)/px;qf-=wind(qf,0.)*mf.r*vec2(.0125,.0062)*uW;
 float lid;vec2 qe=blink(qf,lid);float al=texture(uA,qf).r;vec3 f=texture(uF,qe).rgb;f=mix(f,uLash,lid*.92);if(uK==1){float un=mf.g;f*=1.+un*(.04*sin(uT*2.1)+.02*sin(uT*5.3)-.02);}
 // light from the scene touches the edges of the figure
 float rim=clamp(al-texture(uA,qf+vec2(uK==3?.0045:-.003,-.004)).r,0.,1.);f+=uTint*rim*(.16+.05*sin(uT*1.1));if(uK==4)f*=vec3(.93,.97,1.);c=mix(c,f,al);
 if(uK==4){float e=clamp(al-texture(uA,qf+vec2(0.,.006)).r,0.,1.)*step(.5,q0.y);float sp=step(.72,h12(floor(q0*px*150.)+floor(uT*11.)));c+=vec3(.8,.92,1.)*e*sp*.7;
  for(int i=0;i<6;i++){float k=float(i);vec2 a=vec2(.215+k*.138,.60-.09*abs(sin(k*1.9)));if(k<1.)a=vec2(.222,.583);if(k>4.)a=vec2(.912,.585);if(k==1.)a=vec2(.398,.465);if(k==4.)a=vec2(.745,.495);if(k==2.||k==3.)continue;float t=fract(uT*(.62+.07*k)+k*.37);vec2 r=(q0-a+vec2(0.,t*t*.75))*px;float dr=smoothstep(.0035,.0015,length(r*vec2(1.,.55)))*step(.08,t);c=mix(c,vec3(.88,.96,1.),dr*.85);}}
 // in front of everything
 vec2 pf=(q0-uCam*.05)*px;
 if(uK==1){c+=spark(pf,7.,.028,90.,vec3(1.,.62,.24)).rgb*.55;vec4 p=petal(pf,3.2,.16,1.,vec3(1.,.72,.84),vec3(1.,.9,.95));c=mix(c,p.rgb,p.a*.85);}
 if(uK==2){vec4 p=petal(pf+.3,5.4,.13,2.,vec3(.98,.62,.68),vec3(1.,.84,.84));c=mix(c,p.rgb*.86,p.a*.8);p=petal(pf,2.7,.2,4.,vec3(1.,.64,.7),vec3(1.,.87,.86));c=mix(c,p.rgb,p.a*.95);c+=spark(pf,8.,.012,120.,vec3(1.,.93,.8)).rgb*.35;}
 if(uK==3)c+=spark(pf,6.,.016,60.,vec3(.55,.75,1.)).rgb*.3+spark(pf+.4,9.,.022,140.,vec3(1.,.8,.5)).rgb*.22;
 if(uK==4){float r=rain(pf,15.,2.6,9.)*.5+rain(pf+.2,8.5,3.,3.)*.55;c=mix(c,vec3(.9,.96,1.),r*.42);}
 o=vec4(c,1.);}`;
const OUT = HEAD + `uniform sampler2D uI;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb,b=textureLod(uI,uv,3.).rgb*.45+textureLod(uI,uv,5.).rgb*.55;c+=max(b-.6,0.)*.22;vec2 e=uv-.5;c*=1.-.32*dot(e,e);o=vec4(c+(h12(gl_FragCoord.xy)-.5)/255.,1.);}`;

export const art = (name: string): Make => async (gl, opts) => {
  const a = ART[name], [B, F, A, M, L] = await Promise.all(["back", "front", "cut", "move", "light"].map((n) => picture(gl, `/scenes/${name}/${n}.avif`))), p = prog(gl, FS), out = prog(gl, OUT); void opts;
  let t: Target | null = null, next = 2.4, from = -9, twice = false;
  const blink = (f: Frame) => { if (f.opts.eyes !== undefined) return Number(f.opts.eyes); if (f.t > next) { from = f.t; twice = !twice && Math.random() < 0.22; next = f.t + (twice ? 0.32 : 2.6 + Math.random() * 4.2); } if (f.t < from) { from = -9; next = f.t + 2; } const x = (f.t - from) / 0.24; return x < 0 || x > 1 ? 0 : x < 0.38 ? x / 0.38 : x < 0.52 ? 1 : 1 - (x - 0.52) / 0.48; };
  return { draw(f) {
    const o = f.opts, ar = f.w / f.h, k = 0.965, fit = ar > 16 / 9 ? [k, (k * 16) / 9 / ar] : [(k * ar * 9) / 16, k]; if (!t || t.w !== f.w || t.h !== f.h) { drop(gl, t); t = target(gl, f.w, f.h, { byte: true, mip: true }); }
    p.use().tex("uB", 0, B).tex("uF", 1, F).tex("uA", 2, A).tex("uM", 3, M).tex("uL", 4, L).f("uLash", a.lash[0], a.lash[1], a.lash[2]).f("uTint", a.tint[0], a.tint[1], a.tint[2]).f("uGl", a.glow[0], a.glow[1], a.glow[2]).f("uPv", a.pivot[0] / 1024, 1 - a.pivot[1] / 576).f("uFit", fit[0], fit[1])
      .f("uCam", (f.x - 0.5) * 1.6 + 0.28 * Math.sin(f.t * 0.21), (f.y - 0.5) + 0.16 * Math.sin(f.t * 0.17)).f("uRes", f.w, f.h).f("uT", f.t).f("uBl", blink(f)).f("uCh", 1 - a.chest / 576).f("uW", Number(o.wind ?? 0.55) * 1.8).f("uDen", Number(o.weather ?? 0.5) * 2).f("uGust", 1).f("uPar", Number(o.amount ?? 0.4) * 0.05).i("uK", a.weather);
    a.eyes.forEach((e, i) => p.f(`uE[${i}]`, e[0] / 1024, 1 - e[1] / 576, e[2] / 1024, e[3] / 576)); pass(gl, t); mips(gl, t.tex[0]); out.use().tex("uI", 0, t.tex[0]); pass(gl, null, f.w, f.h);
  } };
};
