// Pointer trails and click effects on a see-through canvas. Runs only while something is alive: no mouse, no frames.
import { prog, type GL, type Prog } from "./live/core";
import type { TrailCfg } from "./types";

/** id, name, its own two colours */
export const TRAILS = [["none", "None", "", ""], ["sparkles", "Sparkles", "#fff0b3", "#ffb0e0"], ["comet", "Comet", "#7ad7ff", "#7a5bff"], ["bubbles", "Bubbles", "#bfeaff", "#ffc4f0"], ["petals", "Petals", "#ffdfe9", "#ff86ab"], ["snow", "Snow", "#ffffff", "#a9d8ff"], ["fire", "Fire", "#ffc23d", "#ff3b12"], ["rainbow", "Rainbow", "", ""], ["pixels", "Pixel hearts", "#ff4f7a", "#ff9ac0"], ["stars", "Stars", "#ffe36b", "#ff9a2e"], ["ink", "Ink", "#2741b8", "#9c35bd"]] as const;
export const CLICKS = [["none", "None"], ["ripple", "Ripple"], ["burst", "Burst"], ["hearts", "Hearts"], ["shock", "Shockwave"], ["confetti", "Confetti"]] as const;

const NOISE = `float h1(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 rain(float h){return .5+.5*cos(6.28318*(h+vec3(0.,.33,.67)));}
// Light fades through a deeper colour, never to grey, so it also shows on a white page.
vec3 deep(vec3 k){float m=max(k.r,max(k.g,k.b));vec3 c=k/max(m,.01);return c*c*mix(vec3(1),c,.6)*m*.94;}
vec4 glow(vec3 k,float hot,float al){return vec4(mix(mix(deep(k),k,smoothstep(.1,.6,hot)),vec3(1),smoothstep(.55,1.,hot)*.95)*al,al);}
`;
const SVS = `#version 300 es
layout(location=0)in vec4 A;layout(location=1)in vec4 B;layout(location=2)in vec4 C;uniform vec2 R;out vec2 q;flat out vec4 b,c;flat out float px;out float lit;
void main(){vec2 k=vec2((gl_VertexID<<1)&2,gl_VertexID&2)-1.;k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=k;vec2 p=k;int t=int(B.x);lit=1.;
if(t==3||t==12){float z=cos(B.w);p.x*=mix(.22,1.,abs(z))*sign(z+.0001);lit=z;}if(t==13)p.y*=B.w;
float s=sin(A.w),o=cos(A.w);p=mat2(o,s,-s,o)*p*A.z+A.xy;px=1.5/A.z;b=B;c=C;gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,0,1);}`;
const SFS = `#version 300 es
precision highp float;in vec2 q;flat in vec4 b,c;flat in float px;in float lit;uniform float T;uniform vec3 K1,K2;out vec4 o;
${NOISE}
float star5(vec2 p,float r,float f){const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-k1.x,k1.y);p.x=abs(p.x);p-=2.*max(dot(k1,p),0.)*k1;p-=2.*max(dot(k2,p),0.)*k2;p.x=abs(p.x);p.y-=r;vec2 ba=f*vec2(-k1.y,k1.x)-vec2(0,1);float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);}
float d2(vec2 v){return dot(v,v);}
float heart(vec2 p){p.x=abs(p.x);if(p.y+p.x>1.)return sqrt(d2(p-vec2(.25,.75)))-.35355;return sqrt(min(d2(p-vec2(0.,1.)),d2(p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y);}
void main(){int t=int(b.x);float a=b.y,s=b.z,l=length(q);vec3 k=c.rgb;float A=c.a;o=vec4(0);
if(t==0){float X=sqrt(abs(q.x))+sqrt(abs(q.y)),core=smoothstep(.98,.6,X),h=pow(max(0.,1.-l),2.6)*.75,al=min(1.,core+h*(1.-core));o=glow(k,core*.8+h*.7,al);o.a+=smoothstep(1.2,.8,X)*(1.-al)*.14;o.rgb+=k*(h*.5+core*.25);o*=A;}
else if(t==1){float h=max(0.,1.-l);h*=h*h;float w=smoothstep(.42,.16,l);o=glow(k,w*.95+h*.4,min(1.,h*.85+w*.8));o.rgb+=k*h*.5;o*=A;}
else if(t==2){float r=l/.9,e=smoothstep(1.,1.-px*1.6,r),f=pow(r,3.2),an=atan(q.y,q.x);vec3 film=mix(k,rain(r*1.1+an*.16+s*3.+T*.25+vn(q*2.+T*.4)*.5),.55);
 float hi=smoothstep(.2,.02,length((q-vec2(-.36,-.42))*mat2(.8,.6,-.6,.8)*vec2(1.,1.9))),lo=smoothstep(.1,.0,abs(r-.78))*smoothstep(.75,.2,abs(an-.78)),al=f*.86+.08;
 vec3 col=mix(film,deep(film),.35)*(al+.07)+vec3(1)*(hi*.95+lo*.5);float pop=smoothstep(.93,1.,a);o=vec4(col,min(1.,al+hi*.9+lo*.45))*e*A;if(pop>0.){float g=smoothstep(.12,.0,abs(r-.98))*(.4+.6*step(.5,fract(an*2.2+s)));o=vec4(film+.3,1)*g*(1.-pop)*A;}}
else if(t==3){vec2 p=vec2(q.x,q.y);float y=(p.y+1.)*.5,w=.74*sin(3.14159*pow(clamp(y,0.,1.),.72))*(1.-.12*y),n=smoothstep(.16,.0,abs(p.x))*.2,top=.96-n,m=smoothstep(px,-px,abs(p.x)-w)*smoothstep(px,-px,p.y-top)*smoothstep(-1.,-.97,p.y);
 float v=abs(sin(atan(p.x,p.y+1.25)*22.));vec3 col=mix(K2,k,smoothstep(.0,.75,y));col=mix(col,K2,smoothstep(.4,.0,v)*.16*(1.-y));float sh=.84+.16*abs(lit)+.14*lit*(p.x*.8-p.y*.3)+pow(abs(lit),14.)*.08;if(lit<0.)col=mix(col,K2,.3);o=vec4(min(col*sh,vec3(1)),1)*m*A;}
else if(t==4){if(s<.62){float an=atan(q.y,q.x),g=1.0471976;an=abs(mod(an+g*.5,g)-g*.5);vec2 p=l*vec2(cos(an),sin(an));float d=abs(p.y)-.045;d=min(d,1.);d=max(d,p.x-.92);for(int i=0;i<3;i++){float u=.32+float(i)*.22,z=.3-float(i)*.07;vec2 w=p-vec2(u,0);w=mat2(.5,-.866,.866,.5)*w;d=min(d,max(abs(w.y)-.036,max(-w.x,w.x-z)));}
 d=min(d,abs(l-.2)-.035);float m=smoothstep(px*.9,-px*.6,d),h=pow(max(0.,1.-l),2.)*.3;float rim=smoothstep(.09,.0,d)*(1.-m);o=vec4(mix(k,vec3(1),.6)*m+deep(K2)*(rim*.5+h*.7),m+rim*.5+h*.7)*A;}else{float h=smoothstep(.8,.3,l),g=smoothstep(1.,.3,l)*(1.-h)*.5;o=vec4(mix(k,vec3(1),.5)*h+deep(K2)*g,h+g)*A;}}
else if(t==5){vec2 p=q*vec2(1.45,1.);p.x+=(fbm(vec2(q.y*1.3+T*1.6,s*37.))-.5)*.9*smoothstep(.6,-.9,q.y);p.y-=.22;float n=fbm(p*vec2(1.7,1.1)+vec2(s*31.,s*17.+T*2.3)),d=length(p*vec2(1.,p.y<0.?.72:1.25)),f=1.-d-(n-.22)*(.7+a*1.1)-a*.3,e=smoothstep(0.,.5,f);float h=clamp(f*1.55*(1.-a*.8)+.16*(1.-a),0.,1.);
 vec3 col=h<.4?mix(K2*vec3(.62,.35,.4),K2,h/.4):h<.72?mix(K2,K1,(h-.4)/.32):mix(K1,vec3(1.,.96,.82),(h-.72)/.28);o=vec4(col*(1.+h*.25),1)*e*mix(.5,.7,h)*smoothstep(0.,.12,a)*A;}
else if(t==6){vec2 g=floor((q*.5+.5)*9.);int x=int(g.x),y=int(g.y);int M[9]=int[9](0,108,254,254,254,124,56,16,0);bool on=y>=0&&y<9&&((M[y]>>(8-x))&1)==1;bool ed=false;for(int i=0;i<4;i++){ivec2 u=ivec2(x,y)+ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1))[i];if(u.x>=0&&u.x<9&&u.y>=0&&u.y<9&&((M[u.y]>>(8-u.x))&1)==1)ed=true;}
 if(on){vec3 col=(x+y>9)?k*.8:k;if((x==2&&y==2)||(x==3&&y==2)||(x==2&&y==3))col=vec3(1);o=vec4(col,1)*A;}else if(ed)o=vec4(k*.14+vec3(.02,.0,.06),1)*A;}
else if(t==7){float d=star5(vec2(q.x,-q.y),.72,.5)-.11;float m=smoothstep(px,-px,d);vec3 col=mix(K1,K2,clamp(q.y*.6+.5+q.x*.2,0.,1.));float bev=smoothstep(-.2,.0,d);vec2 dir=normalize(q+.0001);col*=1.+bev*.45*dot(dir,vec2(-.55,-.83));col+=vec3(1)*smoothstep(.22,.0,length((q-vec2(-.2,-.24))*vec2(1.,1.7)))*.65;float hl=exp(-max(d,0.)*6.)*.4;o=vec4(col*m+mix(K1,K2,.6)*hl*(1.-m),m+hl*.8*(1.-m))*A;}
else if(t==8){float an=atan(q.y,q.x),n=.5+.28*sin(an*3.+s*40.)+.18*sin(an*5.+s*90.+l*2.),n2=fbm(q*3.+s*23.),d=l*1.02+(n-.5)*.3+(n2-.45)*.34,f=.68-d-a*.1,m=smoothstep(-.03,.12+a*.34,f),rim=smoothstep(.2,.02,f)*.4,wash=.72+.28*vn(q*3.+s*9.);o=vec4(k*(1.-rim*.55)*wash,1)*m*(.74+rim*.55)*A;}
else if(t==9){float r=1.-pow(1.-a,2.2),R0=r*.84,w=.07*(1.-a*.3),e=0.,g=0.;vec2 n=q/max(l,.001);for(int i=0;i<3;i++){float d=(l-R0+float(i)*w*2.7)/w,m=exp(-d*d)*(1.-float(i)*.3)*step(float(i)*w*2.7,R0+w);e+=m;g+=-d*m*1.6;}float li=dot(n,vec2(-.55,-.83))*g,f=pow(1.-a,1.15);vec3 c1=mix(deep(k),k,.5);o=vec4(c1*e*.75+vec3(1)*max(li,0.)*1.1,min(1.,e*.75+max(li,0.)+max(-li,0.)*.35))*f*A;}
else if(t==10){float r=.86*(1.-pow(1.-a,3.)),f=pow(1.-a,1.5),an=atan(q.y,q.x),n=.72+.5*vn(vec2(cos(an)*2.4+s*9.,sin(an)*2.4+a*3.)),w=.02+.06*(1.-a),g=exp(-pow((l-r)/w,2.)),cr=exp(-pow((l-r*1.004)/(.008+.012*(1.-a)),2.)),in2=smoothstep(r*.45,r,l)*step(l,r)*.42;vec3 ch=vec3(exp(-pow((l-r*.975)/w,2.)),g,exp(-pow((l-r*1.025)/w,2.)));float al=min(1.,g*.8*n+in2*n);o=glow(k,cr*.9+g*.45*n,al);o.rgb=mix(o.rgb,ch*al,.22);o=(o+vec4(vec3(1),1)*cr*.75*(1.-o.a))*f*A;}
else if(t==11){float d=heart(vec2(q.x*.78,-q.y*.78+.52))/.78;float m=smoothstep(px,-px,d);vec3 col=mix(k*1.05,k*.62,smoothstep(-.8,.95,q.y+q.x*.3));float bev=smoothstep(-.3,.0,d);col*=1.+bev*.4*dot(normalize(q+.0001),vec2(-.5,-.85));col+=vec3(1)*smoothstep(.25,.02,length(mat2(.82,-.57,.57,.82)*(q-vec2(-.42,-.38))*vec2(1.,2.1)))*.8;float hl=exp(-max(d,0.)*7.)*.3;o=vec4(col*m+mix(deep(k),k,.3)*hl*(1.-m),m+hl*.85*(1.-m))*A;}
else if(t==12){vec2 p=abs(q)-vec2(.62,.9)*(s<.3?vec2(.55,1.):vec2(1,.75));bool ro=s>.8;float d=ro?l-.75:max(p.x,p.y);float m=smoothstep(px,-px,d),sp=pow(abs(lit),18.);vec3 z=k*(lit<0.?.72:.9+.12*lit)*(1.+.14*q.y*sign(lit)-.1*q.x);o=vec4(min(z+sp*.4,vec3(1)),1)*m*A;}
else if(t==13){float x=q.x*.5+.5,w=pow(x,.8)*(1.-smoothstep(.9,1.,x)),y=abs(q.y)/max(w,.001),m=smoothstep(1.,.25,y)*smoothstep(0.,.3,x),h=smoothstep(.45,1.,x)*smoothstep(.7,.1,y);o=glow(k,h*.95+m*.25,m)*A;}
else{float h=max(0.,1.-l);h=h*h*(1.6-.6*h);o=glow(k,h*1.05,min(1.,h*1.1))*A;}
}`;
const RVS = `#version 300 es
layout(location=0)in vec4 A;layout(location=1)in vec2 B;uniform vec2 R;out vec4 v;out vec2 w;void main(){v=A;w=B;gl_Position=vec4(A.x/R.x*2.-1.,1.-A.y/R.y*2.,0,1);}`;
const RFS = `#version 300 es
precision highp float;in vec4 v;in vec2 w;uniform float T;uniform int M;uniform vec3 K1,K2;out vec4 o;
${NOISE}
void main(){float t=clamp(v.z,0.,1.),s=clamp(v.w/max(w.y,.01),-1.,1.),l=w.x,aa=1.5/max(w.y,1.),e=smoothstep(1.,1.-aa,abs(s));
if(M==0){float n=fbm(vec2(l*.012-T*1.3,s*2.6)),u=1.-abs(s),body=pow(u,1.6)*(.45+n*1.1),core=exp(-s*s*22.)*pow(1.-t,1.6),f=pow(1.-t,1.35);vec3 k=mix(K1,K2,smoothstep(0.,.7,t+abs(s)*.3));float I=clamp(body*1.35*f+core,0.,1.);o=glow(k,core*1.1+body*f*.55,I);}
else if(M==1){float h=s*.5+.5,f=smoothstep(1.,.35,t);float u=h*.8*6.;vec3 c=clamp(abs(mod(u+vec3(0,4,2),6.)-3.)-1.,0.,1.);c=c*c*(3.-2.*c);c=mix(c,vec3(1),.2);float fold=sin(l*.021+s*1.5)*.5+sin(l*.0113-s*.8)*.5,sp=pow(.5+.5*sin(l*.021+s*1.5+1.),10.);c=c*(.9+.14*fold)+sp*.3;o=vec4(min(c,vec3(1)),1)*e*f*.95;}
else{float n=vn(vec2(l*.02,s*1.7)),fr=min(9.,w.y*.4),dry=vn(vec2(l*.009,s*fr))*.65+vn(vec2(l*.014+7.,s*fr*2.4))*.35,ed=vn(vec2(l*.055,s>0.?3.:9.)),x=abs(s)+(ed-.5)*.2,m=smoothstep(.95,.95-aa*2.-.04,x),wet=smoothstep(t*1.25-.2,t*1.25+.16,.25+n*.4+dry*.55),rim=smoothstep(.45,.9,x)*.35;vec3 k=mix(K1,K2,clamp(n*.9-.1+t*.3,0.,1.));o=vec4(k*(1.-rim),1)*m*wet*(.86+rim*.3);}
}`;

const MAX = 1400, F = 12, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), rnd = (a: number, b: number) => a + (b - a) * Math.random();
type V3 = [number, number, number]; const rgb = (h: string): V3 => { const n = parseInt(h.slice(1), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
interface P { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; rot: number; vr: number; type: number; seed: number; tilt: number; vt: number; k: V3; drag: number; g: number; sway: number; fade: number; grow: number; wait: number }
const PARTY: V3[] = ["#ff5a5f", "#ffcf4d", "#4fd18b", "#4db8ff", "#a77bff", "#ff8ad0"].map(rgb);

export class Trails {
  private gl!: GL; private sp!: Prog; private rb!: Prog; private sv!: WebGLVertexArrayObject; private rv!: WebGLVertexArrayObject; private sbuf!: WebGLBuffer; private rbuf!: WebGLBuffer; private data = new Float32Array(MAX * F); private mesh = new Float32Array(6 * 2 * 700);
  private list: P[] = []; private line: { x: number; y: number; t: number; l: number }[] = []; private head: { x: number; y: number } | null = null; private to = { x: 0, y: 0 }; private left = 0; private raf = 0; private last = 0; private t = 0; private c: TrailCfg | null = null; private k1: V3 = [1, 1, 1]; private k2: V3 = [1, 1, 1];
  /** Frames drawn so far; it stands still while the mouse rests. */ frames = 0;
  constructor(private cv: HTMLCanvasElement, /** screen pixels per drawing unit */ public scale = 1) {
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(this.raf); this.raf = 0; }); cv.addEventListener("webglcontextrestored", () => this.build()); this.build();
  }
  private build() {
    const gl = this.cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "low-power" }) as GL | null; if (!gl) throw new Error("no webgl"); this.gl = gl; this.sp = prog(gl, SFS, SVS); this.rb = prog(gl, RFS, RVS);
    this.sv = gl.createVertexArray()!; this.sbuf = gl.createBuffer()!; gl.bindVertexArray(this.sv); gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
    this.rv = gl.createVertexArray()!; this.rbuf = gl.createBuffer()!; gl.bindVertexArray(this.rv); gl.bindBuffer(gl.ARRAY_BUFFER, this.rbuf); gl.bufferData(gl.ARRAY_BUFFER, this.mesh.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  }
  set(c: TrailCfg) { this.c = c; this.k1 = rgb(c.color); this.k2 = rgb(c.color2); if (c.kind === "none") this.line = []; }
  /** The canvas follows its box; call it when the size may have changed. */
  fit(w: number, h: number) { if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } }
  move(x: number, y: number) { if (!this.c || this.c.kind === "none") return; this.to = { x, y }; if (!this.head || Math.hypot(x - this.head.x, y - this.head.y) > 1400 * this.scale) { this.head = { x, y }; this.line = []; } this.wake(); }
  /** The mouse left: the next move starts a new trail instead of a line across the screen. */
  lift() { this.head = null; }
  private wake() { if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.tick); } }
  private add(p: Partial<P>) { if (this.list.length >= MAX) return; this.list.push({ x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 10, rot: 0, vr: 0, type: 0, seed: Math.random(), tilt: 0, vt: 0, k: this.k1, drag: 0, g: 0, sway: 0, fade: 0.3, grow: 0, wait: 0, ...p }); }
  private tint(): V3 { const t = Math.random(), a = this.k1, b = this.k2; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  private get z() { return this.scale * (0.45 + (this.c?.size ?? 0.5) * 1.1); }
  /** One step of the path: what the chosen trail leaves behind at this spot. vx, vy: how fast the mouse goes. */
  private drop(x: number, y: number, vx: number, vy: number) {
    const c = this.c!, z = this.z, L = 0.5 + c.length * 1.3, S = this.scale, j = (n: number) => rnd(-n, n) * z;
    switch (c.kind) {
      case "sparkles": this.add({ type: 0, x: x + j(9), y: y + j(9), vx: vx * 0.05 + j(16), vy: vy * 0.05 + j(16), g: 26 * S, drag: 1.4, life: L * rnd(0.45, 1), size: z * rnd(4, 13) * (Math.random() < 0.15 ? 1.6 : 1), rot: rnd(-0.3, 0.3), vr: rnd(-1.4, 1.4), k: this.tint(), sway: -1, fade: 0.5 }); if (Math.random() < 0.5) this.add({ type: 1, x: x + j(6), y: y + j(6), vx: j(12), vy: j(12), g: 34 * S, life: L * rnd(0.3, 0.7), size: z * rnd(2, 4), k: this.tint(), fade: 0.6 }); break;
      case "comet": if (Math.random() < 0.6) this.add({ type: Math.random() < 0.3 ? 0 : 1, x: x + j(5), y: y + j(5), vx: vx * 0.12 + j(26), vy: vy * 0.12 + j(26), drag: 2, life: L * rnd(0.3, 0.8), size: z * rnd(2, 6.5), k: this.tint(), fade: 0.7, sway: -1 }); break;
      case "bubbles": this.add({ type: 2, x: x + j(8), y: y + j(8), vx: j(14), vy: rnd(-16, -52) * S, g: -14 * S, drag: 0.6, life: L * rnd(0.9, 1.7), size: z * rnd(4, 14) * (Math.random() < 0.2 ? 1.5 : 1), sway: 12 * S, k: this.tint(), fade: 0, grow: 0.25, rot: 0 }); break;
      case "petals": this.add({ type: 3, x: x + j(8), y: y + j(8), vx: vx * 0.06 + j(20), vy: vy * 0.04 + rnd(4, 26) * S, g: 34 * S, drag: 1.1, life: L * rnd(1, 1.8), size: z * rnd(6, 11), rot: rnd(0, 6.28), vr: rnd(-2.2, 2.2), tilt: rnd(0, 6.28), vt: rnd(2, 5.5) * (Math.random() < 0.5 ? -1 : 1), sway: 26 * S, k: this.k1, fade: 0.28, grow: 0.12 }); break;
      case "snow": { const s = Math.random(); this.add({ type: 4, seed: s, x: x + j(12), y: y + j(12), vx: vx * 0.04 + j(10), vy: rnd(8, 34) * S, g: 12 * S, drag: 0.8, life: L * rnd(1, 1.9), size: z * (s < 0.62 ? rnd(5, 11) : rnd(2, 4.5)), rot: rnd(0, 6.28), vr: rnd(-1, 1), sway: 16 * S, k: this.tint(), fade: 0.35, grow: 0.15 }); break; }
      case "fire": this.add({ type: 5, x: x + j(4), y: y + j(3), vx: vx * 0.05 + j(9), vy: vy * 0.05 + rnd(-30, -78) * S, g: -70 * S, drag: 0.9, life: L * rnd(0.42, 0.8), size: z * rnd(16, 27), rot: rnd(-0.25, 0.25), vr: rnd(-0.5, 0.5), fade: 0.35, grow: 0.25 }); if (Math.random() < 0.18) this.add({ type: 1, x: x + j(8), y: y + j(4), vx: j(40), vy: rnd(-60, -150) * S, drag: 0.7, g: -20 * S, sway: 30 * S, life: L * rnd(0.6, 1.1), size: z * rnd(1.4, 3), k: this.k1, fade: 0.5 }); break;
      case "pixels": this.add({ type: 6, x: x + j(8), y: y + j(8), vx: j(12), vy: rnd(-22, -60) * S, drag: 1.2, life: L * rnd(0.6, 1), size: 4.5 * Math.max(1, Math.round((z * rnd(1.2, 3)))), k: Math.random() < 0.5 ? this.k1 : this.k2, fade: 0.25 }); break;
      case "stars": this.add({ type: 7, x: x + j(6), y: y + j(6), vx: vx * 0.1 + j(50), vy: vy * 0.06 + rnd(-70, -10) * S, g: 210 * S, drag: 0.7, life: L * rnd(0.6, 1.1), size: z * rnd(5, 11), rot: rnd(0, 6.28), vr: rnd(-4, 4), fade: 0.35, grow: 0.15 }); if (Math.random() < 0.35) this.add({ type: 0, x: x + j(10), y: y + j(10), life: L * rnd(0.3, 0.6), size: z * rnd(4, 9), k: this.k1, sway: -1, fade: 0.5 }); break;
      case "ink": if (Math.random() < 0.34) { const big = Math.random() < 0.3; this.add({ type: 8, x: x + j(big ? 6 : 20), y: y + j(big ? 6 : 20), vx: vx * 0.03, vy: vy * 0.03 + 6 * S, drag: 2, life: L * rnd(0.8, 1.3), size: z * (big ? rnd(11, 19) : rnd(3, 7)), rot: rnd(0, 6.28), k: this.tint(), fade: 0.6, grow: 0.5 }); } break;
    }
  }
  click(x: number, y: number, b = 0) {
    const c = this.c; if (!c || c.click === "none") return; const z = this.z, S = this.scale, n = 0.4 + c.amount * 1.2, k = b === 1 ? this.k2 : this.k1, L = 0.75 + c.length * 0.5, out = (v: number) => { const a = rnd(0, 6.283), s = v * Math.sqrt(rnd(0.12, 1)); return [Math.cos(a) * s * S, Math.sin(a) * s * S] as const; }, z2 = 0.6 + c.size * 0.8;
    switch (c.click) {
      case "ripple": this.add({ type: 9, x, y, life: 0.9 * L, size: 62 * z, k, fade: 0 }); this.add({ type: 14, x, y, life: 0.3, size: 20 * z, k, fade: 1 }); break;
      case "burst": this.add({ type: 14, x, y, life: 0.26, size: 34 * z, k, fade: 1 }); for (let i = 0; i < 26 * n; i++) { const a = (i / (26 * n)) * 6.283 + rnd(-0.12, 0.12), v = rnd(150, 470) * S * z2; this.add({ type: 13, x: x + Math.cos(a) * 6 * z, y: y + Math.sin(a) * 6 * z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 5.2, g: 120 * S, life: L * rnd(0.4, 0.75), size: z * rnd(9, 19), tilt: 0.16, k: this.tint(), fade: 0.6, sway: -2 }); } for (let i = 0; i < 12 * n; i++) { const [vx, vy] = out(260 * z2); this.add({ type: 0, x, y, vx, vy, drag: 4, g: 60 * S, life: L * rnd(0.5, 1), size: z * rnd(5, 11), vr: rnd(-3, 3), k: this.tint(), sway: -1, fade: 0.6 }); } break;
      case "hearts": for (let i = 0; i < 9 * n; i++) this.add({ type: 11, x: x + rnd(-10, 10) * z, y: y + rnd(-6, 6) * z, vx: rnd(-90, 90) * S * z2, vy: rnd(-190, -60) * S * z2, drag: 1.9, g: -46 * S, sway: 24 * S, life: L * rnd(0.8, 1.35), size: z * rnd(6, 14), rot: rnd(-0.35, 0.35), vr: rnd(-0.6, 0.6), k: this.tint(), fade: 0.4, grow: 0.22, wait: rnd(0, 0.09) }); break;
      case "shock": this.add({ type: 10, x, y, life: 0.62 * L, size: 118 * z, k, fade: 0 }); this.add({ type: 14, x, y, life: 0.32, size: 52 * z, k, fade: 1 }); for (let i = 0; i < 20 * n; i++) { const a = rnd(0, 6.283), v = rnd(260, 520) * S * z2; this.add({ type: 1, x: x + Math.cos(a) * 12 * z, y: y + Math.sin(a) * 12 * z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4.4, life: L * rnd(0.35, 0.8), size: z * rnd(1.6, 4), k: this.tint(), fade: 0.7 }); } break;
      case "confetti": for (let i = 0; i < 38 * n; i++) { const a = rnd(-2.75, -0.39), v = rnd(170, 620) * S * z2; this.add({ type: 12, x, y, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v, drag: 2.5, g: 430 * S, sway: 34 * S, life: L * rnd(1.1, 1.9), size: z * rnd(4.5, 8), rot: rnd(0, 6.28), vr: rnd(-6, 6), tilt: rnd(0, 6.28), vt: rnd(5, 15) * (Math.random() < 0.5 ? -1 : 1), k: Math.random() < 0.3 ? this.tint() : PARTY[(Math.random() * PARTY.length) | 0], fade: 0.25 }); } break;
    }
    this.wake();
  }
  private tick = (now: number) => {
    const dt = this.last ? clamp((now - this.last) / 1000, 0.001, 0.05) : 1 / 60; this.last = now; this.raf = 0; this.step(dt); if (this.busy()) this.raf = requestAnimationFrame(this.tick);
  };
  private busy() { return this.list.length > 0 || this.line.length > 0; }
  /** One frame. Called by itself while there is something to show; tests call it with a fixed step. */
  step(dt: number) {
    this.t += dt; const c = this.c, z = this.z, h = this.head, ribbon = c && ["comet", "rainbow", "ink"].includes(c.kind);
    if (h && c && c.kind !== "none") { // the end of the trail glides after the mouse, so a shaky hand still makes a smooth curve
      const f = 1 - Math.exp(-dt * 38), nx = h.x + (this.to.x - h.x) * f, ny = h.y + (this.to.y - h.y) * f, d = Math.hypot(nx - h.x, ny - h.y), gap = ({ fire: 4, bubbles: 24, petals: 22, snow: 17, pixels: 30, stars: 26, comet: 13, ink: 13 }[c.kind] ?? 8) * this.scale * (1.7 - c.amount * 1.3);
      if (d > 0.4) { if (ribbon) { const q = this.line[this.line.length - 1]; if (!q) this.line.push({ x: h.x, y: h.y, t: this.t - dt, l: 0 }); this.line.push({ x: nx, y: ny, t: this.t, l: (q?.l ?? 0) + d }); }
        if (c.kind !== "rainbow") for (this.left += d; this.left > gap; this.left -= gap) { const u = clamp((this.left - gap) / Math.max(d, 0.001), 0, 1); this.drop(nx + (h.x - nx) * u, ny + (h.y - ny) * u, (nx - h.x) / dt, (ny - h.y) / dt); } }
      h.x = nx; h.y = ny;
    }
    const keep = c ? 0.22 + c.length * 0.9 : 0; while (this.line.length && (this.t - this.line[0].t > keep || this.line.length > 340)) this.line.shift(); if (this.line.length === 1) this.line = [];
    for (let i = this.list.length - 1; i >= 0; i--) { const p = this.list[i]; if (p.wait > 0) { p.wait -= dt; continue; } p.age += dt; if (p.age >= p.life) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; }
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += (p.vx + (p.sway > 0 ? Math.sin(p.age * 3.1 + p.seed * 20) * p.sway : 0)) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.tilt += p.vt * dt; if (p.sway === -2) p.rot = Math.atan2(p.vy, p.vx); }
    this.paint(z);
  }
  private paint(z: number) {
    const gl = this.gl, W = this.cv.width, H = this.cv.height, c = this.c; gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT); this.frames++;
    if (this.line.length > 1 && c) { const n = this.ribbon(z * (c.kind === "rainbow" ? 15 : c.kind === "ink" ? 12 : 15), c.kind); gl.bindVertexArray(this.rv); gl.bindBuffer(gl.ARRAY_BUFFER, this.rbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.mesh, 0, n * 6); this.rb.use().f("R", W, H).f("T", this.t % 600).i("M", c.kind === "comet" ? 0 : c.kind === "rainbow" ? 1 : 2).f("K1", ...this.k1).f("K2", ...this.k2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n); }
    let n = 0; const d = this.data; for (const p of this.list) { if (p.wait > 0) continue; const a = p.age / p.life, o = n++ * F, fade = p.fade ? Math.min(1, (1 - a) / p.fade) : 1, tw = p.sway === -1 ? 0.72 + 0.28 * Math.sin(p.age * 15 + p.seed * 40) : 1, g = p.grow ? 0.25 + 0.75 * Math.min(1, a / p.grow) : 1, px = p.type === 6; const cell = p.size / 4.5;
      d[o] = px ? Math.round(p.x / cell) * cell : p.x; d[o + 1] = px ? Math.round(p.y / cell) * cell : p.y; d[o + 2] = p.size * (p.grow ? 1 - (1 - g) ** 2 : 1) * (p.sway === -1 ? 0.6 + 0.4 * tw : 1) * (p.type === 8 ? 1 + a * 0.5 : p.type === 5 ? 1.15 : 1); d[o + 3] = p.rot; d[o + 4] = p.type; d[o + 5] = a; d[o + 6] = p.seed; d[o + 7] = p.tilt; d[o + 8] = p.k[0]; d[o + 9] = p.k[1]; d[o + 10] = p.k[2]; d[o + 11] = (px ? Math.ceil(fade * 4) / 4 : fade * fade * (3 - 2 * fade)) * (p.sway === -1 ? tw : 1); }
    if (n) { gl.bindVertexArray(this.sv); gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * F); this.sp.use().f("R", W, H).f("T", this.t % 600).f("K1", ...this.k1).f("K2", ...this.k2); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  }
  /** A smooth band through the last positions: curve between the points, width that swells and thins out. */
  private ribbon(w: number, kind: string) {
    const L = this.line, m = this.mesh, keep = 0.22 + this.c!.length * 0.9, S: { x: number; y: number; t: number; l: number }[] = [];
    for (let i = L.length - 1; i > 0; i--) { const a = L[Math.min(L.length - 1, i + 1)], b = L[i], c = L[i - 1], d = L[Math.max(0, i - 2)], n = clamp(Math.ceil((b.l - c.l) / ((L[L.length - 1].l - b.l < w * 1.2 ? 1.6 : 7) * this.scale)), 1, 40); for (let j = 0; j < n; j++) { const u = j / n, u2 = u * u, u3 = u2 * u, q = (p0: number, p1: number, p2: number, p3: number) => 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3); S.push({ x: q(a.x, b.x, c.x, d.x), y: q(a.y, b.y, c.y, d.y), t: b.t + (c.t - b.t) * u, l: b.l + (c.l - b.l) * u }); if (S.length > 690) break; } if (S.length > 690) break; }
    const N = S.length, end = S[N - 1]; let o = 0, ox = 0, oy = 0; for (let i = 0; i < N; i++) { const p = S[i], a = S[Math.max(0, i - 2)], b = S[Math.min(N - 1, i + 2)]; let dx = b.x - a.x, dy = b.y - a.y; const q = Math.hypot(dx, dy); if (q > 0.01) { dx /= q; dy /= q; } else { dx = ox; dy = oy; } ox = dx; oy = dy;
      const age = clamp((this.t - p.t) / keep, 0, 1), from = S[0].l - p.l, tip = Math.min(1, (p.l - end.l) / (w * 2.5 + 1)), cap = Math.sqrt(Math.max(0.0004, 1 - (1 - Math.min(1, from / w)) ** 2)), r = kind === "rainbow" ? w * cap * Math.sqrt(1 - age * 0.92) * tip : kind === "ink" ? w * cap * (0.8 + 0.3 * Math.sin((p.l * 0.013) / this.scale)) * (1 - age * 0.5) * tip : w * cap * (1 - age) ** 0.9;
      for (const s of [-1, 1]) { m[o++] = p.x - dy * r * s; m[o++] = p.y + dx * r * s; m[o++] = age; m[o++] = s * r; m[o++] = p.l / this.scale; m[o++] = r; } }
    return N * 2;
  }
}
