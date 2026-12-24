// Weather and small lights of the living pictures: snow, petals, embers, rain, mist, rays, flames. Every particle's path is a
// function of time, with new random numbers each time it comes round, so nothing has to be stored and nothing repeats.
import { HEAD, pass, prog, target, type GL, type Prog, type Tex } from "../core";
import { MOVE, VH } from "./glsl";
import { table, type Fx, type Pack } from "./pack";

export interface Scene { t: number; air: number; wind: number; gust: number; fit: number[]; cam: number[]; view: number[]; heads: number[][]; px: number; strands: Tex; amount: number; glow: number; opt(k: string): number }
const KIND: Record<string, number> = { snow: 0, settle: 1, petals: 2, leaves: 3, embers: 4, sparks: 5, dust: 6, bokeh: 7, rain: 8, mist: 9, glint: 10, tear: 11, halo: 20, rays: 21, fog: 22, flames: 23 };
/** z range, size in picture heights, speed, how many, life in seconds. */
const START: Record<string, Partial<Fx>> = {
  snow: { count: 260, z: [-1, 1], size: [0.0016, 0.0042], speed: 0.13, alpha: 0.95, color: [0.97, 0.99, 1], color2: [0.66, 0.78, 0.9], blur: 1, sway: 1 }, settle: { count: 26, z: [0.02, 0.02], size: [0.0022, 0.005], speed: 1, alpha: 0.95, color: [0.96, 0.98, 1], color2: [0.7, 0.82, 0.93], life: 11, blur: 0, sway: 1 },
  petals: { count: 46, z: [-0.7, 1], size: [0.008, 0.014], speed: 0.1, alpha: 1, color: [1, 0.86, 0.92], color2: [0.98, 0.5, 0.68], blur: 1, sway: 1 }, leaves: { count: 26, z: [-0.6, 1], size: [0.011, 0.02], speed: 0.12, alpha: 1, color: [0.95, 0.6, 0.2], color2: [0.75, 0.24, 0.1], blur: 1, sway: 1 },
  embers: { count: 90, z: [-0.6, 0.9], size: [0.003, 0.0085], speed: 0.16, alpha: 1, color: [1, 0.72, 0.3], color2: [1, 0.24, 0.06], life: 5, blur: 0.8, sway: 1 }, sparks: { count: 40, z: [0, 0.3], size: [0.0014, 0.003], speed: 0.6, alpha: 1, color: [1, 0.85, 0.5], color2: [1, 0.35, 0.1], life: 0.7, blur: 0, spread: 0.8, every: 3 },
  dust: { count: 120, z: [-0.8, 0.9], size: [0.0018, 0.0045], speed: 0.02, alpha: 0.7, color: [1, 0.95, 0.82], color2: [1, 0.9, 0.7], blur: 0.9, sway: 1 }, bokeh: { count: 22, z: [-0.9, -0.5], size: [0.015, 0.05], speed: 0.01, alpha: 0.16, color: [1, 0.9, 0.7], color2: [1, 0.7, 0.5], blur: 0, sway: 1 },
  rain: { count: 420, z: [-1, 0.9], size: [0.0007, 0.0012], speed: 2.1, alpha: 0.34, color: [0.85, 0.93, 1], color2: [0.7, 0.8, 0.95], blur: 0.3, sway: 0 }, mist: { count: 14, z: [0.05, 0.08], size: [0.02, 0.1], speed: 1, alpha: 0.24, color: [0.92, 0.96, 1], color2: [0.8, 0.88, 0.96], life: 3.4, blur: 0, sway: 1 },
  glint: { count: 14, z: [0.02, 0.02], size: [0.012, 0.03], speed: 1, alpha: 1, color: [1, 0.93, 0.7], color2: [1, 0.93, 0.7], life: 4, blur: 0 }, tear: { count: 26, z: [0.03, 0.03], size: [0.004, 0.004], speed: 1, alpha: 1, color: [0.95, 0.98, 1], color2: [0.6, 0.72, 0.85], every: 9, blur: 0 },
  halo: { count: 1, z: [-1, -1], alpha: 1, color: [1, 0.8, 0.5] }, rays: { count: 1, z: [0.1, 0.1], alpha: 0.35, color: [1, 0.93, 0.78], spread: 0.5, speed: 1 }, fog: { count: 1, z: [-0.4, -0.4], alpha: 0.4, color: [0.85, 0.9, 0.95], color2: [0.7, 0.78, 0.86], speed: 1 }, flames: { count: 1, z: [-0.5, -0.5], alpha: 1, color: [1, 0.62, 0.16], color2: [0.9, 0.12, 0.03], speed: 1, spread: 5 },
};
const U = `uniform float uT,uN,uSeed,uGust,uAlpha,uFocus,uBlurK,uSpeed,uSway,uLife,uSpread,uEvery,uNP,uAirX,uWv,uPx,uBody,uSync,uGlow;uniform vec2 uZ,uSz,uTo,uAt;uniform vec4 uArea;uniform vec3 uCol,uCol2;`;
const VS = (k: number) => VH + `#define KIND ${k}
${MOVE}${U}uniform sampler2D uPts;out vec2 q;out vec4 vC;flat out vec4 vR;out float vS;out vec2 vP;
vec4 H(int a,int b){uvec4 v=uvec4(uint(a),uint(b+4096),uint(uSeed),77u);v=v*1664525u+1013904223u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;v^=v>>16u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;return vec4(v>>8u)/16777215.;}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
vec2 spot(float h){return texelFetch(uPts,ivec2(min(int(h*uNP),int(uNP)-1),0),0).xy;}
vec2 along(float s){float x=clamp(s,0.,1.)*(uNP-1.);int i=int(min(floor(x),uNP-2.));return mix(texelFetch(uPts,ivec2(i,0),0).xy,texelFetch(uPts,ivec2(i+1,0),0).xy,x-float(i));}
void main(){int id=gl_InstanceID;vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;q=c;vR=H(id,0);vec4 r=vR;float z=mix(uZ.x,uZ.y,r.x),k=exp2(z*1.25),W=uArea.z-uArea.x,Hh=uArea.w-uArea.y,al=uAlpha,sz=mix(uSz.x,uSz.y,r.y*r.y);vec2 P=vec2(0.),vel=vec2(0.);vec3 col=uCol;float turn=0.;vS=0.;vC=vec4(0.);vP=vec2(0.);
#if KIND>=20
P=mix(uArea.xy,uArea.zw,c*.5+.5);vP=P;q=c*.5+.5;vC=vec4(uCol,uAlpha);gl_Position=place(P,uZ.x);return;
#else
#if KIND==0||KIND==2||KIND==3||KIND==8
sz*=k;float v=uSpeed*k*mix(.72,1.3,r.z),hh=Hh*1.3,pg=uT*v/hh+r.w*9.;int cy=int(floor(pg));float f=fract(pg);vec4 s=H(id,cy+1);float R=W*1.5;P=vec2(mod(s.x*R+uAirX*k*(.7+.5*r.y),R)-W*.25+uArea.x,uArea.y-Hh*.14+f*hh);
float ph=uT*(.6+.9*r.z)+r.w*40.+f*7.;P+=uSway*k*vec2(.016*sin(ph)+.006*sin(ph*2.3+1.),.004*cos(ph*2.));P+=uGust*k*.013*vec2(sin(P.y*7.+uT*1.9+P.x*3.),.7*cos(P.x*6.+uT*1.5));vel=vec2(uWv*k*(.7+.5*r.y)+uSway*k*.012*cos(ph),v);
#elif KIND==1
float L=uLife*mix(.7,1.4,r.z),pg=uT/L+r.w*7.;int cy=int(floor(pg));float f=fract(pg);vec4 s=H(id,cy+1);z=uZ.x;k=1.;P=spot(s.x)+(s.yz-.5)*vec2(.012,.006);float fall=max(0.,1.-f/.22);P+=vec2(-.16*(.6+uWv*2.)*fall*(1.+.3*sin(fall*9.+s.w*6.)),-.34*fall);al*=smoothstep(0.,.05,f)*smoothstep(1.,.72,f);sz*=mix(1.,.62,smoothstep(.22,1.,f))*mix(.8,1.,fall);turn=s.w*6.;vel=vec2(.2,.2)*step(.01,fall);
#elif KIND==4
float L=uLife*mix(.55,1.35,r.z),pg=uT/L+r.w*7.;int cy=int(floor(pg));float f=fract(pg),a=f*L;vec4 s=H(id,cy+1);vec2 O=uNP>.5?spot(s.x)+(s.yz-.5)*uSpread*.1:vec2(uArea.x+W*(s.x*1.3-.15),uArea.y+Hh*(s.y*1.1+.15));sz*=k*mix(1.,.45,f);P=O+vec2(uWv*.55*a*k,-uSpeed*k*a*mix(.6,1.4,s.z));P+=uSway*.075*smoothstep(0.,.6,f)*k*vec2(sin(uT*1.1+s.w*40.+P.y*9.)+.5*sin(uT*2.7+s.z*30.-P.y*15.),.5*sin(uT*1.5+s.x*30.+P.x*8.));
al*=smoothstep(0.,.1,f)*smoothstep(1.,.6,f)*(.62+.38*sin(uT*(7.+9.*s.y)+s.w*30.));col=mix(uCol,uCol2,smoothstep(.1,.9,f+.25*(s.z-.5)));vel=vec2(uWv*.55*k,-uSpeed*k)+.06*vec2(cos(uT*1.1+s.w*40.),0.);
#elif KIND==5
float L=uLife*mix(.5,1.2,r.z),E=uEvery*mix(.7,1.4,r.w),pg=uT/E+r.y*5.;int cy=int(floor(pg));float a=fract(pg)*E;vec4 s=H(id,cy+1);if(a>L){gl_Position=vec4(2.);return;}float an=atan(uTo.y,uTo.x)+(s.x+s.y-1.)*uSpread*1.6;vec2 v0=vec2(cos(an),sin(an))*uSpeed*mix(.4,1.2,s.z);P=spot(s.w)+v0*a*exp(-a*.6)+vec2(0.,.55*a*a);vel=(v0+vec2(0.,1.1*a))*2.2;al*=smoothstep(L,L*.35,a);col=mix(uCol,uCol2,a/L);
#elif KIND==6
sz*=k;float R=W*1.3;P=vec2(mod(r.z*R+uAirX*.2*k+uT*uSpeed*(r.w-.5),R)-W*.15+uArea.x,mod(r.w*Hh*1.3-uT*uSpeed*(.3+r.y),Hh*1.3)-Hh*.15+uArea.y);P+=uSway*k*.022*vec2(sin(uT*.31+r.z*40.)+.5*sin(uT*.83+r.w*30.),cos(uT*.27+r.y*40.)+.5*sin(uT*.71+r.x*50.));al*=.25+.75*pow(.5+.5*sin(uT*(.35+.8*r.y)+r.z*50.),2.);
#elif KIND==7
P=vec2(uArea.x+W*r.z,uArea.y+Hh*r.w)+.012*vec2(sin(uT*.13+r.y*40.),cos(uT*.11+r.x*40.))+vec2(uAirX*.02,0.);al*=.45+.55*sin(uT*(.2+.35*r.y)+r.z*40.);col=mix(uCol,uCol2,r.y);
#elif KIND==9
float P0=uSync>0.?uSync:uLife,L=min(uLife,P0*.98)*mix(.75,1.,r.z),pg=uT/P0-(uSync>0.?.44+r.x*.3:r.x);int cy=int(floor(pg));float a=fract(pg)*P0/L;if(a>1.){gl_Position=vec4(2.);return;}vec4 s=H(id,cy+1);z=uZ.x;float g=1.-exp(-2.2*a);P=spot(s.x)+(s.yz-.5)*.012+uTo*g*mix(.6,1.3,s.w)+vec2(uWv*.42*a*a,-.012*a)*min(uLife,4.);sz=mix(uSz.x,uSz.y,g*(.7+.5*s.y));al*=smoothstep(0.,.14,a)*pow(1.-a,1.6);turn=s.w*6.3+a*(s.y-.5);vR=vec4(s.xyz,a);
#elif KIND==10
float L=uLife*mix(.7,1.5,r.z),pg=uT/L+r.w*9.;int cy=int(floor(pg));float f=fract(pg)*L/.9;vec4 s=H(id,cy+1);if(f>1.){gl_Position=vec4(2.);return;}P=spot(s.x);float e=sin(3.1416*f);al*=e*e;sz*=.45+.55*e;turn=.12*(s.y-.5)+f*.25;
#elif KIND==11
float E=uEvery,pg=uT/E+.62;float a=fract(pg)*E,s0=(smoothstep(.9,2.1,a)*.34+smoothstep(2.7,4.6,a)*.66),i=float(id);float sd=id==0?s0:(i-1.)/(uN-1.);P=along(sd);sz=uSz.x;if(id==0){sz*=smoothstep(0.,.9,a)*(1.+.25*(s0-.3));al*=smoothstep(0.,.3,a)*smoothstep(4.9,4.5,a);vec2 g=along(sd+.03)-along(sd-.03);turn=atan(g.x,g.y)*-1.;}else{al*=.5*step(sd,s0)*smoothstep(7.5,4.6,a+sd*.8);sz*=.42;vec2 g=along(sd+.03)-along(sd-.03);turn=atan(g.x,g.y)*-1.;}vR=vec4(float(id),a,sd,0.);
#endif
if(uBody>.5)P=body(P,1.,vec2(0.));
float coc=uBlurK*abs(k-exp2(uFocus*1.25))*.0052*step(.001,uBlurK),rad=sz+coc,lo=.75*uPx;al*=mix(1.,min(1.,(sz*sz+.35*sz*coc)/(rad*rad)),step(1e-6,coc));if(rad<lo){al*=rad*rad/(lo*lo);rad=lo;}vS=coc/rad;vC=vec4(col,al);vec2 o;
#if KIND==2||KIND==3
float A=uT*(.5+1.5*r.x)*sign(r.y-.5)+r.z*40.,B=uT*(.4+1.2*r.y)+r.w*40.,C=uT*.5*(r.w-.5)+r.x*40.+.5*sin(uT*.7+r.y*20.);float ca=cos(A),sa=sin(A),cb=cos(B),sb=sin(B);vec3 X=vec3(ca,sa*sb,-sa*cb),Y=vec3(0.,cb,sb),Nn=cross(X,Y);X.xy=rot(C)*X.xy;Y.xy=rot(C)*Y.xy;Nn.xy=rot(C)*Nn.xy;float ex=1.+vS*.9;q=c*ex;vec3 w=X*q.x+Y*q.y;o=w.xy*(1.+w.z*.16)*rad;float df=abs(dot(Nn,normalize(vec3(-.45,-.65,.6))));vR=vec4(r.x,.58+.5*df+.12*Nn.z,Nn.x,r.w);
#elif KIND==8
vec2 d=normalize(vel);float ln=length(vel)*.022;o=d*c.y*ln+vec2(-d.y,d.x)*c.x*rad*1.6;vC.a*=.75+.25*r.y;
#elif KIND==11
if(id==0)o=rot(turn)*c*rad;else{float h=distance(along(vR.z+.5/uN),along(vR.z-.5/uN));o=rot(turn)*vec2(c.x*rad*.75,c.y*h*1.5);}
#else
float sp=length(vel),ln=sp*.0085*${k === 5 ? "2." : k === 1 ? "0." : "1."};vec2 d=sp>1e-4?vel/sp:vec2(0.,1.),x=${k === 9 || k === 10 || k === 11 || k === 1 ? "rot(turn)*c*rad" : "vec2(-d.y,d.x)*c.x*rad+d*c.y*(rad+ln)"};vC.a*=${k === 9 || k === 10 || k === 11 || k === 1 ? "1." : "rad/(rad+ln*.75)"};o=x;q=${k === 4 || k === 5 ? "c" : k === 0 ? "rot(r.w*6.3)*c" : "c"};
#endif
gl_Position=place(P,z);vec2 zz=(o)*uFit.xy;gl_Position.xy+=vec2(zz.x,-zz.y);
#endif
}`;
const FS = (k: number) => HEAD + `#define KIND ${k}
in vec2 q;in vec4 vC;flat in vec4 vR;in float vS;in vec2 vP;uniform sampler2D uNoise;${U}out vec4 o;
float fb(vec2 p){return texture(uNoise,p).r;}
void main(){float r=length(q),a=vC.a;vec3 c=vC.rgb;
#if KIND==0||KIND==1
if(r>1.)discard;float t=atan(q.y,q.x),sh=1.-vS,w=1.+sh*sh*(.13*sin(t*2.+vR.x*20.)+.07*sin(t*3.+vR.y*20.)+.06*sin(t*5.+vR.w*20.)+.1);float m=smoothstep(1.,mix(.42,.12,vS),r*w);c=mix(uCol2,uCol,clamp(.72-.45*q.y*sh-.2*q.x*sh,0.,1.));o=vec4(c,1.)*m*a;
#elif KIND==2
float e=.05+vS*.6,y=q.y,w=.66*sqrt(max(0.,1.-y*y))*(1.+.34*y),top=.93-.24*exp(-q.x*q.x/.022);float m=smoothstep(e,-e*.4,abs(q.x)-w)*smoothstep(e,-e*.4,y-top)*smoothstep(1.+vS,.9,r);c=mix(uCol2,uCol,smoothstep(-.95,.35,y+.12*vR.x));c*=1.-.07*smoothstep(.06,.0,abs(q.x+.03*sin(y*4.)))*(1.-vS);c*=vR.y+.16*q.x*vR.z+.05;c+=.1*pow(max(0.,vR.y-.8),2.)*8.;o=vec4(c,1.)*m*a;
#elif KIND==3
float e=.05+vS*.6,y=q.y,w=.46*pow(max(0.,1.-y*y),.85)*(1.+.12*sin(y*34.)*(1.-vS));float m=smoothstep(e,-e*.4,abs(q.x)-w)*smoothstep(1.+vS,.95,r);c=mix(uCol2,uCol,clamp(vR.x*1.2-.1+.3*y,0.,1.));c*=1.-.25*smoothstep(.05,.0,abs(q.x))*(1.-vS)-.1*smoothstep(.7,1.,sin((abs(q.x)*1.2-y)*24.))*(1.-vS);c*=vR.y+.14*q.x*vR.z;o=vec4(c,1.)*m*a;
#elif KIND==4||KIND==5
if(r>1.)discard;float s=mix(1.,.35,vS);float m=exp(-r*r*mix(12.,4.,vS))*1.5*s+exp(-r*r*3.4)*.4-.02;o=vec4(mix(c,vec3(1.,.95,.8),exp(-r*r*14.)*.6*(1.-vS))*max(m,0.)*a*2.4*uGlow,0.);
#elif KIND==6
if(r>1.)discard;float m=mix(exp(-r*r*5.)-.006,smoothstep(1.,.72,r)*.55,smoothstep(.35,.8,vS));o=vec4(c*max(m,0.)*a*1.3,0.);
#elif KIND==7
if(r>1.)discard;float m=smoothstep(1.,.93,r)*(.62+.38*smoothstep(.55,.98,r));o=vec4(c*m*a,0.);
#elif KIND==8
float m=exp(-q.x*q.x*4.)*smoothstep(-1.,.7,q.y)*smoothstep(1.,.86,q.y);o=vec4(mix(uCol2,uCol,.5+.5*q.y),1.)*m*a;
#elif KIND==9
if(r>1.)discard;float n=fb(q*.21+vR.xy*7.+vec2(0.,vR.w*.12))*.6+fb(q*.47+vR.yz*9.-vec2(0.,vR.w*.2))*.4;float m=pow(max(0.,1.-r*r),1.5)*smoothstep(.22+.3*vR.w,.78+.1*vR.w,n+.18*(1.-r));c=mix(uCol2,uCol,smoothstep(.3,.8,n));o=vec4(c,1.)*m*a;
#elif KIND==10
vec2 v=abs(q);float f=exp(-r*r*60.)*1.6+exp(-v.x*30.)*exp(-v.y*4.2)+exp(-v.y*30.)*exp(-v.x*4.2)+.18*exp(-r*r*9.);f*=smoothstep(1.,.6,max(v.x,v.y));o=vec4(c*f*a*1.7*uGlow,0.);
#elif KIND==11
if(vR.x>.5){float m=exp(-q.x*q.x*6.)*(1.-smoothstep(0.,1.,abs(q.y)));o=vec4(uCol*m*a*.42,m*a*.1);}else{vec2 p=q*vec2(1.18,1.);p.x*=1.+.75*smoothstep(.1,-1.,p.y);float d=length(p);if(d>1.)discard;float e=smoothstep(1.,.8,d),rim=smoothstep(.45,.95,d);float hi=exp(-dot(q-vec2(-.28,-.05),q-vec2(-.28,-.05))*22.)*1.2,lo=exp(-dot(q-vec2(.16,.5),q-vec2(.16,.5))*7.)*.55;o=vec4((uCol*(hi+lo+.16)+uCol2*rim*.1)*a*e,(.1+.34*rim*smoothstep(.6,-.5,q.y))*a*e);}
#elif KIND==20
vec2 d=(vP-uAt)/uSz.x;float f=exp(-dot(d,d)*2.2)+.5*exp(-dot(d,d)*9.);f*=smoothstep(1.,.5,length(q-.5)*2.);o=vec4(c*f*a,0.);
#elif KIND==21
vec2 d=vP-uAt;float l=length(d),t=atan(d.y,d.x)-atan(uTo.y,uTo.x);t=t-6.28318*floor(t/6.28318+.5);float w=smoothstep(uSpread,uSpread*.25,abs(t));vec2 e=vec2(t/uSpread,0.);float s=fb(vec2(e.x*.31+uT*.004*uSpeed,.13+uT*.0032*uSpeed))*fb(vec2(e.x*.83-uT*.006*uSpeed,.61+uT*.004*uSpeed))*2.4+.35*fb(vec2(e.x*2.1+uT*.009*uSpeed,.87));s=smoothstep(.24,1.05,s);float k=.6+.55*fb(vP*.5+vec2(-uT*.012,uT*.006));o=vec4(c*s*w*k*a*exp(-l*.75)*smoothstep(0.,.06,l),0.);
#elif KIND==22
vec2 p=vP*.34+vec2(-uAirX*.12-uT*.004*uSpeed,uT*.002);float n=fb(p)*.55+fb(p*2.1+vec2(uT*.006,.3))*.3+fb(p*4.3-vec2(uT*.01,.1))*.15;vec2 s=smoothstep(vec2(0.),vec2(.24,.42),q)*smoothstep(vec2(0.),vec2(.24,.3),1.-q);float m=smoothstep(.3,.78,n)*s.x*s.y*a;o=vec4(mix(uCol2,uCol,n),1.)*m;
#elif KIND==23
float y=1.-q.y,h=(uArea.w-uArea.y);vec2 p=vP*uSpread/h*vec2(.12,.075);p.y+=uT*.085*uSpeed;p.x-=uWv*.1*y;vec2 w=vec2(fb(p*1.3+vec2(0.,uT*.05)),fb(p*1.3+vec2(.37,uT*.04)))-.5;float n=fb(p+w*.17)*.62+fb(p*2.3+w*.3+vec2(.2,uT*.07))*.28+fb(p*5.1+vec2(.6,uT*.16))*.13;float d=n*1.75-y*1.12-.1-.5*pow(abs(q.x*2.-1.),3.);float m=smoothstep(.1,.42,d);vec3 f=mix(uCol2,uCol,smoothstep(.22,.62,d));f=mix(f,vec3(1.,.93,.66),smoothstep(.6,1.05,d));o=vec4(f*(.55+1.5*smoothstep(.15,.9,d))*m*a*uGlow,m*a*.55);
#endif
}`;
/** Soft tiling noise that all the mist, fog, rays and flames are made of. */
function noise(gl: GL): Tex {
  const t = target(gl, 256, 256, { byte: true, repeat: true, mip: true }); prog(gl, HEAD + `out vec4 o;vec2 g(vec2 i,float n,float s){float a=h12(mod(i,n)+s)*6.28318;return vec2(cos(a),sin(a));}
float pn(vec2 p,float n,float s){p*=n;vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(g(i,n,s),f),dot(g(i+vec2(1,0),n,s),f-vec2(1,0)),u.x),mix(dot(g(i+vec2(0,1),n,s),f-vec2(0,1)),dot(g(i+vec2(1,1),n,s),f-vec2(1,1)),u.x),u.y);}
void main(){float a=0.,k=1.,n=5.;for(int i=0;i<5;i++){a+=k*pn(uv,n,float(i)*17.);n*=2.;k*=.52;}o=vec4(vec3(clamp(a*.62+.5,0.,1.)),1.);}`).use(); pass(gl, t); gl.bindTexture(gl.TEXTURE_2D, t.tex[0].t); gl.generateMipmap(gl.TEXTURE_2D); return t.tex[0];
}

export class Effects {
  private p = new Map<number, Prog>(); private n: Tex; private pts: (Tex | null)[]; private none: Tex; private vao: WebGLVertexArrayObject;
  constructor(private gl: GL, private pack: Pack) {
    this.n = noise(gl); this.vao = gl.createVertexArray()!; this.none = table(gl, 1, 1, new Float32Array(4));
    this.pts = pack.fx.map((f) => { const q = f.points ?? (f.at && f.type !== "rays" ? [f.at] : null); return q ? table(gl, q.length, 1, new Float32Array(q.flatMap(([x, y]) => [x, y, 0, 0]))) : null; });
    for (const f of [...pack.fx, ...(pack.lights.some((l) => l.halo) ? [{ type: "halo" }] : [])]) { const k = KIND[f.type]; if (k !== undefined && !this.p.has(k)) this.p.set(k, prog(gl, FS(k), VS(k))); }
  }
  draw(i: number, s: Scene) { const f = this.pack.fx[i]; if (f) this.run({ ...START[f.type], ...f }, s, this.pts[i], f.points?.length ?? (f.at ? 1 : 0), i); }
  halo(at: [number, number], r: number, color: [number, number, number], power: number, z: number, s: Scene) { if (power > 0.002) this.run({ type: "halo", at, size: [r, r], color, alpha: power, z: [z, z], area: [at[0] - r * 1.8, at[1] - r * 1.8, at[0] + r * 1.8, at[1] + r * 1.8] }, s, null, 0, 99); }
  private run(f: Fx, s: Scene, pts: Tex | null, np: number, i: number) {
    const gl = this.gl, k = KIND[f.type], p = this.p.get(k); if (!p) return; const amt = f.set ? 2 * s.opt(f.set) : 1, all = k === 20 ? 1 : amt * 2 * s.amount, one = k >= 20 || k === 11; const n = one ? f.count! : Math.round(f.count! * all); if (n < 1 || all <= 0.01) return;
    const c = f.color ?? [1, 1, 1], d = f.color2 ?? c, z = f.z ?? [0, 0], sz = Array.isArray(f.size) ? f.size : [f.size ?? 0, f.size ?? 0], a = f.area ?? (s.view as [number, number, number, number]), b = this.pack.bodies[f.body ?? 0], h = s.heads[f.body ?? 0] ?? [0, 0, 0, 0], from = f.at ?? f.points?.[0] ?? [0, 0], to = f.to ? [f.to[0] - from[0], f.to[1] - from[1]] : [0, -0.06];
    p.use().tex("uStr", 0, s.strands).tex("uPts", 1, pts ?? this.none).tex("uNoise", 2, this.n).f("uHead", h[0], h[1], h[2], h[3]).f("uFit", s.fit[0], s.fit[1], 0, 0).f("uCam", s.cam[0], s.cam[1], s.cam[2], s.cam[3]).f("uBre", 0)
      .f("uT", s.t).f("uN", n).f("uSeed", f.seed ?? i * 101 + 7).f("uGust", s.gust).f("uAlpha", (f.alpha ?? 1) * (one && k !== 20 ? Math.min(1.6, all) : 1)).f("uFocus", f.focus ?? 0).f("uBlurK", f.blur ?? 0).f("uSpeed", f.speed ?? 1).f("uSway", f.sway ?? 1).f("uLife", f.life ?? 1).f("uSpread", f.spread ?? 1).f("uEvery", f.every ?? 3)
      .f("uNP", np).f("uAirX", s.air).f("uWv", s.wind).f("uPx", s.px).f("uBody", ["settle", "tear", "glint", "mist"].includes(f.type) ? 1 : 0).f("uSync", f.sync && b ? b.seconds : 0).f("uGlow", (f.glow ?? 1) * (0.4 + 1.2 * s.glow)).f("uZ", z[0], z[1]).f("uSz", sz[0], sz[1]).f("uTo", to[0], to[1]).f("uAt", f.at?.[0] ?? 0, f.at?.[1] ?? 0).f("uArea", a[0], a[1], a[2], a[3]).f("uCol", c[0], c[1], c[2]).f("uCol2", d[0], d[1], d[2]);
    gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(null);
  }
}
