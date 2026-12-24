// Spiral galaxy, like a long exposure that moves. A face-on map of young stars, glowing gas and dust (baked once from log-spiral noise)
// is laid on folded sheets at real heights, with a smooth 3D bulge, bar and disc around it, so dust hides and reddens what lies behind.
// The spiral pattern turns as one, as real arms do; single stars overtake it and light up as they cross an arm, so the arms never wind up.
import { clamp, drop, FILM, floats, HEAD, mips, mix, noise3, pass, picture, prog, target, type Make, type Prog, type Target } from "./core";

const MAP = `uniform sampler2D uDisc,uForm;uniform float uDust;const float EDGE=1.3;const vec3 RED=vec3(.7,1.,1.34);
vec3 un(vec3 e){return 8.*pow(e,vec3(2.5));}vec2 muv(vec2 p){return p/(2.*EDGE)+.5;}`;
const VIEW = `uniform mat3 uR;uniform vec3 uPos;uniform float uAsp,uF;uniform vec2 uOff;vec3 ray(vec2 v){return normalize(uR*vec3(((v-.5)*2.*vec2(uAsp,1.)-uOff)/uF,-1.));}
vec3 eye(vec3 p){return (p-uPos)*uR;}vec2 ndc(vec3 e){return (e.xy/max(-e.z,1e-3)*uF+uOff)/vec2(uAsp,1.);}`;
const TONE = `uniform vec3 uOldC,uCoreC,uYoung,uGas;`;
const FS = HEAD + MAP + VIEW + TONE + `uniform sampler3D uN3;uniform float uSpin,uT,uPh;uniform vec4 uSat;uniform mat3 uB;out vec4 o;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
// old stars: thick disc, bulge, bar and a faint halo. xy already turns with the bar.
vec3 old(vec3 p,float arm){float r=length(p.xy),z=abs(p.z);float e=exp(-z/.03);vec3 c=uOldC*exp(-r/.19)*(2.*e/(1.+e*e))*8.*(1.+.9*arm);
 float b=length(vec3(p.xy*vec2(1.,1.18),p.z*1.5));c+=uCoreC*(exp(-pow(b/.006,.52))*2100.+4.6*exp(-b/.055));float q=length(vec3(p.x/.2,p.y/.05,p.z/.045));c+=mix(uCoreC,uOldC,.5)*exp(-pow(q,2.4))*8.;return c+uOldC*.10*exp(-length(p)/.24);}
float turn(float r){return .0125/(r+.1)-.0115;}
void main(){vec3 d=ray(uv);float t0=-uPos.z/d.z;vec3 col=vec3(0.);
 vec2 p0=uPos.xy+d.xy*t0;mat2 S=rot(-uSpin);float far=max(length(p0)/1.6,1.);vec2 dx=dFdx(muv(S*p0)),dy=dFdy(muv(S*p0));
 float tau1=0.,tau2=0.,arm=0.;vec3 mid=vec3(0.),lit=vec3(0.);
 if(d.z<0.&&length(p0)<EDGE*1.05){
  // three folded sheets: upper dust, young stars and gas, lower dust
  vec2 a=S*p0;float k=.026;float h=(textureGrad(uForm,muv(a),dx,dy).r-.5)*k;
  vec2 pa=S*(uPos.xy+d.xy*((h+.006-uPos.z)/d.z)),pb=S*(uPos.xy+d.xy*((h*.7-uPos.z)/d.z)),pc=S*(uPos.xy+d.xy*((h-.007-uPos.z)/d.z));
  pa=S*(uPos.xy+d.xy*(((textureGrad(uForm,muv(pa),dx,dy).r-.5)*k+.006-uPos.z)/d.z));pc=S*(uPos.xy+d.xy*(((textureGrad(uForm,muv(pc),dx,dy).r-.5)*k-.007-uPos.z)/d.z));
  // fine structure flows with the stars, faster than the arms near the core; two copies trade places before either shears
  float r=length(pb);vec3 n=vec3(0.);float ws=0.;for(int i=0;i<2;i++){float f=fract(uPh+float(i)*.5);mat2 q=rot((f-.5)*-turn(r)*70.);float w=1.-abs(2.*f-1.);vec2 z=q*pb*7.;ws+=w*w;n+=w*(vec3(texture(uN3,vec3(z,.2+.37*float(i))).a,texture(uN3,vec3(z*2.7,.6+.37*float(i))).a,texture(uN3,vec3(q*pa*9.,.8)).a)-.5);}n/=sqrt(ws);
  float up=smoothstep(.35,.65,texture(uN3,vec3(pa*2.1,.13)).a);
  float da=un(textureGrad(uDisc,muv(pa),dx,dy).rgb).b,dc=un(textureGrad(uDisc,muv(pc),dx,dy).rgb).b;vec3 m=un(textureGrad(uDisc,muv(pb),dx,dy).rgb);arm=textureGrad(uForm,muv(pb),dx,dy).g*1.2;
  float sl=1./max(-d.z,.25)*.62;tau1=da*mix(.25,.9,up)*exp(2.*n.z)*uDust*sl;tau2=dc*mix(.85,.2,up)*exp(2.*n.x)*uDust*sl;
  mid=(uYoung*m.r*exp(1.6*n.x+1.4*n.y)+uGas*m.g*exp(1.4*n.y));vec3 near=un(textureLod(uDisc,muv(pb),5.).rgb);lit=(uYoung*near.r*.5+uGas*near.g*.3+uOldC*exp(-r/.22)*.9)*.055;
 }
 // light of the old stars in front of and behind the dust
 vec3 fr=vec3(0.),bk=vec3(0.);float L=.42/max(abs(d.z),.3);float s=0.;for(int i=0;i<12;i++){float n=L*pow((float(i)+1.)/12.,2.),m=(s+n)*.5,w=n-s;vec3 a=uPos+d*(t0-m),b=uPos+d*(t0+m);a.xy=S*a.xy;b.xy=S*b.xy;if(d.z<0.){fr+=old(a,arm)*w;bk+=old(b,arm)*w;}s=n;}
 vec3 T1=exp(-tau1*RED),T2=exp(-tau2*RED);col=fr+(1.-T1)*lit+T1*(mid+(1.-T2)*lit*.7+T2*bk);
 // a small companion galaxy, further away
 {vec3 e=eye(uB*uSat.xyz);vec2 q=(ndc(e)-(uv*2.-1.))*vec2(uAsp,1.)*-e.z/uF/uSat.w;q=rot(.7)*q*vec2(1.,1.5);float r=length(q);if(r<4.){float n=texture(uN3,vec3(q*.35,.4)).a,n2=texture(uN3,vec3(q*1.1,.7)).a;vec3 c=uOldC*exp(-r*2.1)*1.5+uYoung*exp(-r*r*1.8)*pow(max(n*.6+n2*.6-.18,0.),3.)*2.2+uGas*exp(-r*r*2.2)*pow(max(n2-.35,0.)*2.2,6.)*.9;c*=exp(-RED*exp(-r*r*1.4)*pow(max(texture(uN3,vec3(q*.6+3.,.1)).a-.3,0.)*2.2,3.)*1.3);col+=c*.55*exp(-(tau1+tau2)*RED)*smoothstep(4.,2.5,r);}}
 o=vec4(col+vec3(.0011,.0011,.0014),1.);}`;

const RND = `uvec3 pc(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(int a,int b){return vec3(pc(uvec3(a,b,7))>>8u)/16777216.;}`;
// Single stars of the galaxy. A star is dim between the arms and bright inside one.
const STARV = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;` + MAP + VIEW + TONE + RND + `uniform float uSpin,uT,uPx,uField,uShow;uniform vec2 uRes;out vec3 c;out float sg;
void main(){int id=gl_VertexID;vec3 a=h3(id,1),b=h3(id,2);bool fld=float(id)<uField;vec2 p;float sp=uSpin;vec3 m;
 if(fld){float r=.05-.24*log(1.-a.x*.985);sp=0.;float n=floor(.0125/(r+.1)*20000./6.2831853+.5),th=6.2831853*(a.y+fract(n*uT));p=r*vec2(cos(th),sin(th));}
 else{// pick the likeliest of a few places, so stars gather where the map says they are born
  float best=0.,sum=0.;p=vec2(9.);for(int i=0;i<7;i++){vec3 q=h3(id,10+i);float r=sqrt(q.x)*1.12,th=q.y*6.2831853;vec2 z=r*vec2(cos(th),sin(th));float w=pow(textureLod(uDisc,muv(z),2.).r,3.2)+1e-5;sum+=w;if(q.z*sum<w)p=z;}}
 float cs=cos(-uSpin),sn=sin(-uSpin);vec2 w=p,k=p;if(fld)k=mat2(cs,sn,-sn,cs)*p;else w=mat2(cs,-sn,sn,cs)*p;
 m=un(textureLod(uDisc,muv(k),1.).rgb);float hz=(textureLod(uForm,muv(k),0.).r-.5)*.026;float z=(b.x+b.y-1.)*(fld?.055:.022)+(fld?0.:hz*.7);
 float yg=clamp(textureLod(uDisc,muv(k),2.).r*2.4-.45,0.,1.);float L=pow(b.z+.0012,-.78);float hot=fld?yg*step(.35,a.z):1.;
 c=mix(mix(vec3(1.,.62,.34),vec3(1.,.86,.7),a.z),mix(vec3(.62,.76,1.),vec3(.86,.92,1.),fract(a.z*7.)),hot);L*=fld?mix(.35,1.,yg):.25+.9*yg;
 float tau=m.b*uDust*smoothstep(.012,-.012,z-hz)*1.3;c*=exp(-tau*RED);
 vec3 e=eye(vec3(w,z));gl_Position=vec4(ndc(e),0.,1.);if(e.z>-.05)gl_Position=vec4(9.,9.,9.,1.);L=min(L,60.)*.021*uShow*pow(2.6/-e.z,2.);
 sg=uPx*(.62+.24*smoothstep(.25,1.4,L)+.35*smoothstep(1.,4.,L));gl_PointSize=ceil(sg*6.)+1.;c*=L*(.62*.62*uPx*uPx)/(sg*sg);}`;
const STARF = `#version 300 es
precision highp float;in vec3 c;in float sg;out vec4 o;void main(){vec2 q=(gl_PointCoord-.5)*(ceil(sg*6.)+1.);o=vec4(c*exp(-dot(q,q)/(2.*sg*sg)),1.);}`;
// Stars of our own galaxy in front, tiny galaxies far behind, and now and then a supernova.
const SKYV = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;` + MAP + VIEW + RND + `uniform float uSpin,uPx,uNear,uBoom,uSeed,uShow;uniform mat3 uB;out vec3 c;flat out vec4 g;flat out float kind;out float R;
void main(){int id=gl_VertexID;vec3 a=h3(id,3),b=h3(id,4),q=h3(id,5);float s=0.;vec3 e;kind=0.;
 if(id==0){kind=2.;float sum=0.;vec2 p=vec2(.5);for(int i=0;i<24;i++){vec3 z=h3(int(uSeed)*31+i,77);float r=.25+.7*z.x,th=z.y*6.2831853;vec2 y=r*vec2(cos(th),sin(th));float w=pow(textureLod(uDisc,muv(y),4.).r,6.)+1e-6;sum+=w;if(z.z*sum<w)p=y;}float cs=cos(uSpin),sn=sin(uSpin);e=eye(vec3(mat2(cs,sn,-sn,cs)*p,.004));c=mix(vec3(.8,.88,1.),vec3(1.,.8,.62),smoothstep(1.,.25,uBoom))*uBoom;s=uBoom>.002?300.*uPx:0.;g=vec4(uBoom);}
 else if(float(id)<uNear){// foreground stars sit at many depths, so they slide past each other
  float z=mix(.75,2.35,a.z);e=eye(uB*vec3((a.xy*2.-1.)*vec2(max(uAsp,1.)*1.25,1.35)*(z+.35)/uF,2.6-z));float L=pow(b.x+.0009,-1.02)*.034;float t=b.y;
  c=t<.3?vec3(1.,.6,.34):t<.62?vec3(1.,.82,.6):t<.86?vec3(1.,.96,.9):vec3(.66,.79,1.);c*=L*uShow;s=uPx*(L>1.2?min(24.+L*4.2,115.):9.);kind=L>1.2?1.:0.;g=vec4(L,0.,0.,0.);}
 else{// far galaxies: fixed on the sky
  e=vec3((a.xy*2.-1.)*vec2(uAsp,1.)*1.12/uF,-1.);e.xy-=uOff/uF;float z=.75+3.4*pow(b.x,5.);kind=3.;s=z*uPx*11.;g=vec4(mix(.16,1.,q.x),q.y*3.14159,mix(1.,2.2,q.z),z);c=mix(vec3(1.,.55,.3),vec3(.66,.78,1.),smoothstep(.3,.95,b.y))*mix(.07,.34,b.z*b.z)*uShow;}
 gl_Position=vec4(ndc(e),0.,1.);if(e.z>-.02||s<=0.)gl_Position=vec4(9.,9.,9.,1.);R=s;gl_PointSize=s;}`;
const SKYF = `#version 300 es
precision highp float;precision highp sampler2D;in vec3 c;flat in vec4 g;flat in float kind;in float R;uniform float uPx;out vec4 o;
float ray(vec2 p,float w,float l){return exp(-abs(p.y)/w)*exp(-abs(p.x)/l)+exp(-abs(p.x)/w)*exp(-abs(p.y)/l);}
void main(){vec2 q=(gl_PointCoord-.5)*R/uPx;q.y=-q.y;float r=length(q),f=0.;vec3 k=c;
 if(kind<.5)f=exp(-r*r/.95)+.018*exp(-r*.9);
 else if(kind<2.5){float L=kind<1.5?g.x:g.x*55.;float sg=.75+.16*min(L,7.);f=exp(-r*r/(2.*sg*sg))*1.3+.02/(1.+r*r*.5);float cs=.9455,sn=.3256;vec2 z=mat2(cs,sn,-sn,cs)*q;f+=ray(z,.5,2.+min(L,16.)*(kind<1.5?.62:.5))*.13;k=mix(c,vec3(dot(c,vec3(.33))),.55*exp(-r*r/(3.*sg*sg)));f*=smoothstep(.5,.3,length(gl_PointCoord-.5));if(kind>1.5)f=f*7.+.03*exp(-r/16.)*smoothstep(.5,.2,length(gl_PointCoord-.5));}
 else{float cs=cos(g.y),sn=sin(g.y);vec2 z=mat2(cs,sn,-sn,cs)*q/g.w;float e=length(z*vec2(1.,1./g.x));float arm=g.x>.35&&g.w>2.?.5+.5*cos(2.*atan(z.y/g.x,z.x)-log(e+.2)*5.):.6;f=(exp(-pow(e*1.7,1./g.z*1.25)*1.9)*(.5+arm)+.5*exp(-e*e*3.5))*smoothstep(.5,.36,length(gl_PointCoord-.5));k=mix(c,c.r*vec3(1.,.78,.55)*1.2,exp(-e*2.2));}
 o=vec4(k*f,1.);}`;
const COPY = HEAD + `uniform sampler2D uI;out vec4 o;void main(){o=vec4(min(texture(uI,uv).rgb,vec3(12.)),1.);}`;
const OUT = HEAD + FILM + `uniform sampler2D uI,uB;uniform float uExp;out vec4 o;void main(){vec3 c=texture(uI,uv).rgb+(textureLod(uB,uv,.8).rgb*.45+textureLod(uB,uv,2.4).rgb*.33+textureLod(uB,uv,4.2).rgb*.22)*.075;vec2 e=uv-.5;c*=uExp*(1.-.35*dot(e,e));o=vec4(grain(film(c,1.35),gl_FragCoord.xy),1.);}`;

const LOOK: Record<string, { old: number[]; core: number[]; young: number[]; gas: number[] }> = {
  natural: { old: [1, 0.79, 0.58], core: [1, 0.74, 0.46], young: [0.42, 0.62, 1], gas: [1, 0.24, 0.38] },
  blue: { old: [0.62, 0.74, 1], core: [0.95, 0.86, 0.78], young: [0.22, 0.5, 1.15], gas: [0.35, 0.45, 1.1] },
  gold: { old: [1, 0.68, 0.34], core: [1, 0.72, 0.36], young: [0.95, 0.72, 0.42], gas: [1, 0.36, 0.14] },
};
const R = Math.PI / 180, FIELD = 42000, BORN = 78000, NEAR = 4200, FAR = 260;
/** Camera axes for a tilt, a walk round the galaxy and a roll. */
function eye(inc: number, az: number, roll: number) {
  const ci = Math.cos(inc), si = Math.sin(inc), ca = Math.cos(az), sa = Math.sin(az), cr = Math.cos(roll), sr = Math.sin(roll), X = [ca, sa, 0], Y = [-sa * ci, ca * ci, si];
  return [...X.map((v, i) => v * cr + Y[i] * sr), ...X.map((v, i) => -v * sr + Y[i] * cr), sa * si, -ca * si, ci];
}
const make: Make = async (gl) => {
  floats(gl); const main = prog(gl, FS), stars = prog(gl, STARF, STARV), sky = prog(gl, SKYF, SKYV), copy = prog(gl, COPY), out = prog(gl, OUT), none = gl.createVertexArray();
  const [disc, form] = await Promise.all(["disc", "form"].map((n) => picture(gl, `/scenes/space/gx-${n}.avif`))), n3 = noise3(gl, 64, 4);
  let hdr: Target | null = null, bl: Target | null = null, go = 0, last = -1;
  return {
    draw(f) {
      const o = f.opts, T = f.t, sp = Number(o.speed ?? 0.5) * 2, ar = f.w / f.h, sn = Math.sin;
      // time is added up, so changing the speed never makes anything jump
      go = last < 0 || f.still ? T * sp : go + f.dt * sp; last = T; const spin = (go * 0.0115) % (Math.PI * 2);
      const tilt = Number(o.tilt ?? 56), inc = clamp(tilt + 3.4 * sn(T * 0.021 + 0.6) + 1.5 * sn(T * 0.047) + (f.y - 0.5) * -5, 0, 82) * R, az = 0.1 * sn(T * 0.017) + 0.05 * sn(T * 0.039 + 1) + (f.x - 0.5) * 0.11, roll = (-24 + 2.5 * sn(T * 0.013)) * R, D = 2.6 * (1 + 0.035 * sn(T * 0.029 + 2));
      const M = eye(inc, az, roll), Z = M.slice(6), rest = eye(tilt * R, 0, -24 * R);
      const F = 2.35 * mix(0.8, 2.1, Number(o.zoom ?? 0.4)) * Math.min(1, (ar / 1.6) ** 0.75), px = Math.max(0.6, f.h / 1080) * Math.min(1, (ar / 1.4) ** 0.3), look = LOOK[String(o.colour ?? "natural")] ?? LOOK.natural;
      if (!hdr || hdr.w !== f.w || hdr.h !== f.h) { drop(gl, hdr); drop(gl, bl); hdr = target(gl, f.w, f.h); bl = target(gl, f.w / 4, f.h / 4, { mip: true }); }
      const c = (p: Prog) => { p.use().tex("uDisc", 0, disc).tex("uForm", 1, form).tex("uN3", 2, n3).m3("uR", M).m3("uB", rest).f("uPos", Z[0] * D, Z[1] * D, Z[2] * D).f("uAsp", ar).f("uF", F).f("uOff", 0.05 * Math.min(ar, 1.8), -0.02).f("uSpin", spin).f("uT", (go / 20000) % 1).f("uDust", Number(o.dust ?? 0.5) * 2.7).f("uPx", px); for (const [k, v] of [["uOldC", look.old], ["uCoreC", look.core], ["uYoung", look.young], ["uGas", look.gas]] as const) p.f(k, v[0], v[1], v[2]); return p; };
      c(main).f("uPh", (go / 70) % 1).f("uSat", -0.96, 0.6, -0.3, 0.066); pass(gl, hdr);
      // supernova: a fast rise, then a slow fade, somewhere new in an arm each time
      const s0 = T + 19, every = 34, age = s0 % every, boom = o.nova === false ? 0 : (age < 0.7 ? (age / 0.7) ** 2 : Math.exp(-(age - 0.7) / 3.4)) * clamp((every - age) / 3), show = Number(o.stars ?? 0.5) * 2;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(none);
      c(stars).f("uField", FIELD).f("uShow", show).f("uRes", f.w, f.h); gl.drawArrays(gl.POINTS, 0, FIELD + BORN);
      c(sky).f("uNear", NEAR).f("uShow", show).f("uBoom", boom).f("uSeed", Math.floor(s0 / every)); gl.drawArrays(gl.POINTS, 0, NEAR + FAR);
      gl.disable(gl.BLEND); gl.bindVertexArray(null);
      copy.use().tex("uI", 0, hdr.tex[0]); pass(gl, bl); mips(gl, bl!.tex[0]); out.use().tex("uI", 0, hdr.tex[0]).tex("uB", 1, bl!.tex[0]).f("uExp", 1); pass(gl, null, f.w, f.h);
    },
  };
};
export default make;
