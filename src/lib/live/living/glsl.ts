// Shaders of the living pictures. Places are in picture heights, y down; layers are meshes that bend, never stretched photos.
import { HEAD } from "../core";

/** Moves a point the way its lock, the head, the breath and the camera say. */
const MOVE = `uniform sampler2D uStr;uniform vec4 uHead,uFit,uCam;uniform float uBre;
void lock(vec3 q,vec2 r,inout vec2 d){if(q.z<=0.)return;float x=clamp(q.y,0.,1.)*31.;int i=int(min(floor(x),30.)),k=int(q.x+.5);x-=float(i);vec2 a=mix(texelFetch(uStr,ivec2(i,k),0).xy,texelFetch(uStr,ivec2(i+1,k),0).xy,x);vec4 b=mix(texelFetch(uStr,ivec2(i+32,k),0),texelFetch(uStr,ivec2(i+33,k),0),x);vec2 o=r-a;d+=q.z*(b.xy+vec2(b.w*o.x-b.z*o.y,b.z*o.x+b.w*o.y)-r);}
vec2 body(vec2 p,float head,vec2 chest){p+=chest*uBre;vec2 v=p-uHead.xy;float a=uHead.z*head,s=sin(a),c=cos(a);return uHead.xy+vec2(c*v.x-s*v.y,s*v.x+c*v.y)+vec2(uHead.w,0.)*head;}
vec4 place(vec2 p,float z){p+=uCam.xy*z;vec2 c=(p-uCam.zw)*uFit.xy;return vec4(c.x,-c.y,0.,1.);}`;
const VH = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
`;
export const LAYER_VS = VH + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aB;layout(location=2) in vec3 aS;layout(location=3) in vec3 aT;layout(location=4) in vec3 aU;
${MOVE}uniform vec4 uBox;uniform vec3 uStrip;uniform vec2 uOff;out vec2 vUV,vP;
void main(){vec2 d=vec2(0.);lock(aS,aP.xy,d);lock(aT,aP.xy,d);lock(aU,aP.xy,d);vP=aP.xy;vUV=(aP.xy-uBox.xy)/(uBox.zw-uBox.xy);if(uStrip.y>0.)vUV.x=(aP.x-uBox.x+uStrip.x)/uStrip.y;gl_Position=place(body(aP.xy+d,aB.x,aB.yz)+uOff,aP.z);}`;

/** Light that changes: every lamp brightens or dims what is near it, shaped by the way the surface faces. */
const LIT = `uniform sampler2D uRel;uniform vec4 uL[8],uLc[8];uniform int uNL;uniform float uHasRel;
vec3 lit(vec3 c,vec2 p,vec2 rp){if(uNL==0)return c;vec3 n=vec3(0.,0.,1.);if(uHasRel>.5){n.xy=(texture(uRel,rp).xy-.5)*2.;n.y=-n.y;n.xy*=1.3;n=normalize(vec3(n.xy,sqrt(max(.05,1.-dot(n.xy,n.xy)))));}
vec3 m=vec3(1.);for(int i=0;i<uNL;i++){vec2 d=uL[i].xy-p;float r=uL[i].z,f=exp(-dot(d,d)/(r*r));vec3 l=normalize(vec3(d.x,-d.y,uLc[i].w));float k=mix(1.,.25+1.5*max(dot(n,l),0.),uHasRel);m+=uLc[i].rgb*uL[i].w*f*(uL[i].w<0.?min(k,1.)*.7:k);}return c*max(m,vec3(.15));}`;
export const LAYER_FS = HEAD + `in vec2 vUV,vP;uniform sampler2D uI,uMaps,uFlow;uniform vec4 uArea,uRim,uGl;uniform vec3 uRimC;uniform float uT,uHasMaps,uHasFlow,uFlowS,uShine,uShade;out vec4 o;${LIT}
void main(){vec2 rp=(vP-uArea.xy)/(uArea.zw-uArea.xy);
if(uShade>0.){float a=textureLod(uI,vUV,3.5).a;o=vec4(vec3(.32,.26,.22)*a*uShade,0.);return;}
vec4 c;if(uHasFlow>.5){vec3 f=texture(uFlow,rp).rgb;vec2 d=(f.xy-.5)*2.*uFlowS;d.x*=(uArea.w-uArea.y)/(uArea.z-uArea.x);float a=fract(uT*.05),b=fract(uT*.05+.5);c=mix(texture(uI,vUV-d*(a-.5)),texture(uI,vUV-d*(b-.5)),abs(a*2.-1.));}else c=texture(uI,vUV);
c.rgb=lit(c.rgb,vP,rp);
if(uHasMaps>.5&&uShine>0.){vec3 m=texture(uMaps,rp).rgb;c.rgb*=1.+m.r*(uGl.x-1.)*uShine;c.rgb+=c.a*m.b*max(uGl.x-1.,-.2)*.12*uGl.w*c.rgb;
if(m.g>.02){vec2 q=vP*64.,g=floor(q);vec2 h=h22(g),k=abs(fract(q)-.25-.5*h);float s=(exp(-dot(k,k)*90.)+.5*exp(-k.x*34.-k.y*7.)+.5*exp(-k.y*34.-k.x*7.))*smoothstep(.25,.08,max(k.x,k.y))*pow(max(0.,sin(uT*(.5+h.x)+h.y*40.+uGl.y*7.)),14.)*step(.62,h.x);float w=dot(vP,vec2(.8,.6)),b=exp(-pow((fract(w*.42-uT*.045+uGl.y*.12)-.5)*9.,2.));c.rgb+=m.g*(c.rgb*b*1.1+(c.rgb*2.+.35*c.a)*s)*uShine;}}
if(uRim.z>0.){float e=clamp(c.a-textureLod(uI,vUV+uRim.xy,1.5).a,0.,1.);c.rgb+=uRimC*e*uRim.z;}
o=c;}`;

/** An eye is put together from its parts for every frame, so the lid can come down over it at any angle. */
export const EYE_FS = HEAD + `in vec2 vUV,vP;uniform sampler2D uI,uLid;uniform vec4 uAx,uRoom,uArea,uK,uGz,uIr;uniform vec3 uSh;uniform float uLen,uN,uB,uDrawn,uT,uWet,uTr;out vec4 o;${LIT}
vec4 lid(float u){float x=clamp((u-uRoom.x)/(uRoom.z-uRoom.x),0.,1.)*95.;int i=int(min(floor(x),94.));return mix(texelFetch(uLid,ivec2(i,0),0),texelFetch(uLid,ivec2(i+1,0),0),x-float(i));}
vec4 cell(float i,vec2 e){vec2 c=(e-uRoom.xy)/(uRoom.zw-uRoom.xy);c.y=1.-c.y;vec2 q=clamp(c,vec2(.004),vec2(.996));vec4 t=texture(uI,vec2(q.x,(i+q.y)/uN));return t*step(length(c-q),.0001+step(i,1.5));}
float n1(float x){float i=floor(x),f=fract(x);return mix(h12(vec2(i,3.)),h12(vec2(i+1.,3.)),f*f*(3.-2.*f));}
void main(){vec2 q=vP-uAx.xy,ex=uAx.zw,ey=vec2(ex.y,-ex.x),e=vec2(dot(q,ex),dot(q,ey))/uLen;vec4 l=lid(e.x);float b=uB,v=e.y,U=l.x,L=l.y,C=l.z,Ut=mix(U,C,b),Lt=mix(L,C,b*b*(3.-2.*b)),tr=U-Ut,a=max(fwidth(v)*.8,.002);
vec4 base=cell(0.,e);float dn=tr*uK.x*exp(-pow(max(0.,v-U)/.26,2.)),upw=(Lt-L)*exp(-max(0.,Lt-v)/.1);vec4 s4=cell(0.,vec2(e.x,v>.5*(Ut+Lt)?v+dn:v-upw));vec3 S=s4.rgb/max(s4.a,.02);
float on=smoothstep(0.,.45,b),was=smoothstep(U+.05,U-.02,v)*smoothstep(Lt-.03,Lt+.02,v)*l.w;if(uDrawn>.5)was*=.4;S=mix(S,uSh,(exp(-max(v-Ut,0.)/.11)*.5+.13)*was*on);
float fd=U+uK.z-dn*.8;S=mix(S,uSh*.72,exp(-pow((v-fd)/.011,2.))*uK.y*on*smoothstep(0.,.6,l.w)*smoothstep(0.,.25,min(e.x-.02,.98-e.x)));
float op=smoothstep(Lt-a,Lt+a,v)*smoothstep(Ut+a,Ut-a,v)*l.w;vec3 c=S;
if(op>.001){vec2 g=uGz.xy;vec3 I=cell(1.,e-g*.1).rgb;vec2 r=e-uIr.xy-g;float sq=1.+.25*length(g);vec2 ie=uIr.xy+r*vec2(1.+abs(g.x)*.6,1.+abs(g.y)*.5);vec4 ir=cell(2.,ie),gl=vec4(0.);I=I*(1.-ir.a)+ir.rgb;
vec2 j=uTr*vec2(sin(uT*9.1)+.6*sin(uT*14.7+1.),cos(uT*8.3)+.5*sin(uT*17.1))*.0016;gl=cell(3.,e-g*.74+j);float sp=1.+.2*uTr*sin(uT*2.3+e.x*9.)*sin(uT*3.7+e.y*7.);I=I*(1.-gl.a)+gl.rgb*sp;
I*=1.-.42*exp(-max(Ut-v,0.)/.085)*max(smoothstep(0.,.25,tr),uDrawn);float w=v-Lt;I+=uWet*vec3(.9,.95,1.)*(exp(-pow((w-.035)/.016,2.))*smoothstep(.35,.8,n1(e.x*11.+uT*.55)+.25*sin(uT*1.3+e.x*20.))*.9+exp(-pow((w-.02)/.03,2.))*.18);c=mix(c,I,op);}
float dv=v-Ut;vec4 k;if(uDrawn<.5){float up=mix(1.,.5,smoothstep(.35,1.,b));k=cell(4.,vec2(e.x,U+(dv>0.?dv/up:dv)))*mix(1.,smoothstep(-.03,.07,e.x)*smoothstep(1.03,.93,e.x),smoothstep(.35,.9,b));float gr=smoothstep(.4,1.,b);if(gr>.02){vec4 h=cell(5.,vec2(e.x,C+(dv<0.?dv/gr:dv)));h*=smoothstep(0.,.35,gr);k=h+k*(1.-h.a);}}
else{float ov=smoothstep(.0,.7,1.-b);k=cell(4.,vec2(e.x,C+dv))*(dv<-uK.w?1.-ov:1.);vec4 h=cell(4.,vec2(e.x,C-dv/max(.2,ov)))*step(uK.w,dv)*ov;k=h+k*(1.-h.a);}
if(uDrawn>.5)c=mix(c,uSh*.4,exp(-pow((v-Lt)/.013,2.))*.75*smoothstep(.95,.5,b)*l.w);c=c*(1.-k.a)+k.rgb;float m=base.a;vec2 rp=(vP-uArea.xy)/(uArea.zw-uArea.xy);o=vec4(lit(c,vP,rp)*m,m);}`;

// ---- bloom, haze and colour
export const DOWN = HEAD + `uniform sampler2D uI;uniform vec2 uPx;uniform float uCut;out vec4 o;void main(){vec3 s=vec3(0.);float w=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float k=(x==0?2.:1.)*(y==0?2.:1.);vec3 c=min(texture(uI,uv+vec2(x,y)*uPx*1.2).rgb,vec3(6.));if(uCut>0.){float l=max(c.r,max(c.g,c.b));k/=1.+l;c*=smoothstep(uCut-.18,uCut+.35,l);}s+=c*k;w+=k;}o=vec4(s/w,1.);}`;
export const UP = HEAD + `uniform sampler2D uI,uJ;uniform vec2 uPx;uniform float uK;out vec4 o;void main(){vec3 s=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)s+=textureLod(uJ,uv+vec2(x,y)*uPx,0.).rgb*(x==0?2.:1.)*(y==0?2.:1.);o=vec4(textureLod(uI,uv,0.).rgb+s/16.*uK,1.);}`;
export const FINAL = HEAD + `uniform sampler2D uI,uBl;uniform vec4 uHz,uG,uH;uniform vec3 uTint,uSha;uniform float uT,uBloom,uAsp;out vec4 o;
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 q=uv;if(uH.x>0.){vec2 s=smoothstep(vec2(0.),vec2(.12),min(uv-uHz.xy,uHz.zw-uv));float k=s.x*s.y;if(k>0.){vec2 p=uv*vec2(uAsp,1.)*22.;q+=(vec2(vn(p+vec2(0.,-uT*2.6)),vn(p*1.3+vec2(9.,-uT*3.1)))-.5)*uH.x*k*.012;}}
vec3 c=textureLod(uI,q,0.).rgb+textureLod(uBl,q,0.).rgb*uBloom;c*=uG.x*uTint;float l=dot(c,vec3(.299,.587,.114));c+=uSha*(1.-smoothstep(0.,.5,l));c=(c-.42)*uG.y+.42;l=dot(c,vec3(.299,.587,.114));c=l+(c-l)*uG.z;
c=mix(c,.93+.07*(1.-exp(-(c-.93)/.07)),step(.93,c));vec2 e=uv-.5;c*=1.-uG.w*smoothstep(.12,.62,dot(e,e)*1.25);o=vec4(max(c,0.)+(h12(gl_FragCoord.xy)+h12(gl_FragCoord.yx+7.)-1.)/255.,1.);}`;
export { MOVE, VH };
