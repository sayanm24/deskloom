// Realistic wallpapers, ray-marched live. `n3` is smooth 3D noise read from a small texture.
export const NOISE = `
uniform sampler2D uNoise;
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 u=i.xy+vec2(37.,239.)*i.z+f.xy;vec2 r=textureLod(uNoise,(u+.5)/256.,0.).rg;return mix(r.x,r.y,f.z);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).r;}
float tx(ivec2 i){return texelFetch(uNoise,i&255,0).r;}
// Exact interpolation: the GPU's own filtering is too coarse for mountains.
float nh(vec2 x){ivec2 i=ivec2(floor(x));vec2 f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(tx(i),tx(i+ivec2(1,0)),f.x),mix(tx(i+ivec2(0,1)),tx(i+ivec2(1,1)),f.x),f.y);}
float f3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.02+vec3(3.1,1.7,.3);a*=.5;}return s;}
float f2(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 fin(vec3 c,float g,float k){c=pow(aces(c),vec3(1./g));return mix(c,c*c*(3.-2.*c),k);}
`;
export const REAL: Record<string, string> = {
  sea: `
const vec3 S=normalize(vec3(-.16,.075,-1.));
vec3 sky(vec3 d,bool cl){float y=max(d.y,0.),s=max(dot(d,S),0.);
 vec3 c=mix(vec3(1.05,.5,.24),vec3(.62,.36,.44),smoothstep(0.,.17,y));c=mix(c,vec3(.17,.23,.43),smoothstep(.08,.5,y));
 c+=vec3(1.,.5,.2)*pow(s,7.)*.5+vec3(1.,.65,.35)*pow(s,90.)*.8;
 if(cl){vec2 q=d.xz/(d.y+.09);float n=f2(q*.75+vec2(uTime*.012,3.)),m=f2((q+S.xz*.22)*.75+vec2(uTime*.012,3.));float a=smoothstep(.47,.78,n)*smoothstep(.015,.13,d.y);
  vec3 lit=mix(vec3(.38,.25,.35),vec3(1.5,.82,.5),clamp((n-m)*4.5+.42,0.,1.))+vec3(1.,.5,.25)*pow(s,10.)*.9;c=mix(c,lit,a*.88);}
 c+=vec3(14.,9.,5.)*smoothstep(.99945,.9998,s);return c;}
float wv(vec2 p,int n){float a=1.,s=0.,w=0.,f=1.,k=0.,v=1.;for(int i=0;i<n;i++){vec2 d=vec2(sin(k),cos(k));float x=dot(d,p)*f+uTime*v*1.15,e=exp(sin(x)-1.);s+=e*a;w+=a;p-=d*e*cos(x)*a*.34;a*=.81;f*=1.19;v*=1.07;k+=2.399;}return s/w;}
const float H=1.05;
vec3 scene(vec2 uv,vec2 p){vec2 m=uPtr-.5;vec3 ro=vec3(m.x*.8,1.95+m.y*.25,0.);vec3 d=normalize(vec3(p.x+m.x*.12,p.y-.045+m.y*.03,-1.15));vec3 c;
 if(d.y>-.0015)c=sky(d,true);else{
  float t=(ro.y-H)/-d.y;vec3 q=ro;for(int i=0;i<44;i++){q=ro+d*t;float h=wv(q.xz*.62,11)*H,g=q.y-h;if(g<.0025*t||t>220.)break;t+=max(g/(-d.y+.42),.004*t);}
  float e=.012+t*.0045;int N=t<14.?30:t<50.?20:12;float h0=wv(q.xz*.62,N)*H;vec3 n=normalize(vec3(h0-wv((q.xz+vec2(e,0.))*.62,N)*H,e,h0-wv((q.xz+vec2(0.,e))*.62,N)*H));
  n=normalize(mix(n,vec3(0,1,0),.86*min(1.,sqrt(t*.011))));
  vec3 r=reflect(d,n);r.y=abs(r.y);float F=.02+.98*pow(1.-max(dot(n,-d),0.),5.);
  vec3 deep=vec3(.007,.036,.05),sc=vec3(.05,.24,.23)*pow(clamp(h0*1.15,0.,1.),3.)*(.5+1.6*pow(max(dot(d,S),0.),4.));
  c=mix(deep+sc*.8,sky(r,false),F);c+=vec3(1.5,.85,.42)*pow(max(dot(r,S),0.),240.)*1.8+vec3(1.,.5,.25)*pow(max(dot(r,S),0.),22.)*.16;
  c=mix(c,sky(normalize(vec3(d.x,.012,d.z)),false),1.-exp(-pow(t*.0088,1.7)));}
 return fin(c*.8,1.4,.55)*(1.-.22*dot(p,p));}`,
  cloudsea: `
const vec3 S=normalize(vec3(-.62,.2,-1.));
float den(vec3 p,int o){vec3 q=p*.62+vec3(uTime*.05,0.,uTime*.028);float s=0.,a=.5;for(int i=0;i<o;i++){s+=a*n3(q);q=q*2.06+vec3(1.7,.6,2.3);a*=.48;}
 float top=n2(p.xz*.17+uTime*.004)*3.1+n2(p.xz*.46+3.)*.9-2.35;return clamp(s*3.3-1.05-max(0.,(p.y-top)*1.5+.5),0.,1.);}
vec3 sky(vec3 d){float y=d.y,s=max(dot(d,S),0.);vec3 c=mix(vec3(1.,.66,.45),vec3(.48,.56,.78),smoothstep(-.03,.2,y));c=mix(c,vec3(.12,.23,.5),smoothstep(.1,.66,y));
 c+=vec3(1.,.55,.25)*pow(s,6.)*.42+vec3(1.,.8,.55)*pow(s,120.)*1.3+vec3(9.,7.,5.)*smoothstep(.99972,.9999,s);
 vec2 q=d.xz/(d.y+.2);float n=f2(q*vec2(.9,2.4)+uTime*.006);return c+vec3(.75,.55,.48)*smoothstep(.5,.85,n)*.3*smoothstep(.06,.3,y);}
vec3 scene(vec2 uv,vec2 p){vec2 m=uPtr-.5;vec3 ro=vec3(m.x*.7,2.35+m.y*.4,uTime*-.05);vec3 d=normalize(vec3(p.x+m.x*.1,p.y-.17,-1.25));vec3 bg=sky(d);vec4 a=vec4(0.);
 float t=max(.4,(1.95-ro.y)/min(d.y,-.001)*.5);t=min(t,3.)+h21(gl_FragCoord.xy)*.05;
 for(int i=0;i<76;i++){if(a.a>.985||t>46.)break;vec3 q=ro+d*t;if(q.y>2.2&&d.y>0.)break;float e=den(q,t<9.?5:4);
  if(e>.01){float l=clamp((e-den(q+S*.34,4))*1.7+.1,0.,1.),l2=1.-den(q+vec3(0.,.55,0.),3);l*=1.-.75*den(q+S*1.1,2);vec3 c=mix(vec3(.1,.14,.31),vec3(.36,.4,.62),l2)+vec3(1.7,.95,.5)*l*1.35;
   c=mix(c,bg,1.-exp(-.0021*t*t));float al=e*.52*(1.+t*.05);a+=vec4(c*al,al)*(1.-a.a);}
  t+=max(.09,.036*t)*(e>.01?1.:1.7);}
 vec3 c=bg*(1.-a.a)+a.rgb;c+=vec3(1.,.55,.3)*pow(max(dot(d,S),0.),5.)*.14;return fin(c*.86,1.12,.6);}`,
  orbit: `
const vec3 S=normalize(vec3(.78,.36,.42));
float land(vec3 n){return f3(n*1.75+vec3(4.2,.6,1.9))+.45*(f3(n*4.6+7.)-.5);}
vec3 scene(vec2 uv,vec2 p){vec2 m=uPtr-.5;vec3 ro=vec3(m.x*.12,m.y*.08,3.1);vec3 d=normalize(vec3(p.x*1.02+.3,p.y*1.02+.46,-1.9));vec3 c=vec3(0.);
 vec2 sp=vec2(atan(d.z,d.x),d.y)*vec2(30.,30.);c+=vec3(.8,.87,1.)*(stars(sp,.1)+stars(sp*2.1+4.,.13)*.55);c+=vec3(.045,.05,.11)*pow(f3(d*2.6+1.),2.)*1.6;
 float b=dot(ro,d),r2=dot(ro,ro),disc=b*b-r2+1.;float close=sqrt(max(r2-b*b,0.));vec3 lp=normalize(ro-d*b);float lit=smoothstep(-.35,.75,dot(lp,S));
 if(disc>0.){float t=-b-sqrt(disc);vec3 n=ro+d*t;float a=uTime*.008+.9;vec3 q=n;q.xz*=rot(a);q.xy*=rot(.36);
  float h=land(q),L=smoothstep(.485,.505,h);float nl=dot(n,S),day=smoothstep(-.1,.24,nl);float lat=abs(q.y);
  float dry=f3(q*3.1+2.);vec3 g=mix(vec3(.05,.115,.035),vec3(.36,.27,.14),smoothstep(.42,.6,dry+.12*(1.-lat*1.6)));g=mix(g,vec3(.19,.16,.12),smoothstep(.62,.8,h));g=mix(g,vec3(.85,.89,.95),smoothstep(.72,.86,lat+.18*(dry-.5)));
  float e=.012;vec3 bn=normalize(n-1.4*(vec3(land(q+vec3(e,0,0)),land(q+vec3(0,e,0)),land(q+vec3(0,0,e)))-h));
  vec3 sea=mix(vec3(.006,.026,.075),vec3(.02,.11,.17),smoothstep(.42,.49,h));vec3 s=mix(sea,g*(.45+.75*max(dot(bn,S),0.)),L);
  vec3 col=s*max(nl,0.)*2.1*day;vec3 hv=normalize(S-d);col+=vec3(1.,.86,.65)*pow(max(dot(n,hv),0.),70.)*(1.-L)*.9*day;
  vec3 cq=q;cq.xz*=rot(uTime*.003);vec3 w=vec3(f3(cq*3.+uTime*.004),f3(cq*3.+9.),f3(cq*3.+4.))-.5;float cl=smoothstep(.5,.74,f3(cq*vec3(3.2,4.6,3.2)+w*2.4)+.09*(f3(cq*17.)-.5));
  vec3 cs=cq+S*.02;float sh=smoothstep(.5,.78,f3(cs*vec3(3.2,4.6,3.2)+w*2.4));col*=1.-.5*sh*(1.-cl);col=mix(col,vec3(1.,.98,.96)*(max(nl,0.)*1.75+.02),cl*.93*smoothstep(-.12,.15,nl));
  col+=vec3(1.3,.42,.14)*exp(-pow((nl-.02)*17.,2.))*.05;
  float city=pow(n3(q*64.),5.)*smoothstep(.55,.72,n3(q*11.))*L*2.6+pow(n3(q*130.),7.)*L*smoothstep(.45,.6,n3(q*9.))*3.;col+=vec3(1.,.66,.3)*city*smoothstep(.06,-.14,nl)*(1.-cl*.75)*1.6;
  float rim=pow(1.-max(dot(n,-d),0.),2.6);col=mix(col,vec3(.3,.56,1.)*1.25*smoothstep(-.18,.5,nl),rim*.82);c=col;
 }else{float h=close-1.;c+=vec3(.26,.52,1.)*exp(-h*30.)*lit*1.35+vec3(.55,.75,1.)*exp(-h*150.)*lit*.8;c+=vec3(1.,.42,.15)*exp(-h*60.)*exp(-pow((dot(lp,S)+.02)*5.,2.))*.45;}
 return fin(c*1.1,1.6,.4);}`,
  peaks: `
const vec3 S=normalize(vec3(.62,.23,-.74));
float hm(vec2 p,int o){vec2 q=p*.115;q+=.35*vec2(nh(p*.21+3.),nh(p*.21+17.));float s=0.,a=1.,w=1.;for(int i=0;i<o;i++){float n=1.-abs(2.*nh(q)-1.);n*=n;s+=n*a*w;w=clamp(n*1.5,0.,1.);a*=.46;q=mat2(1.6,1.2,-1.2,1.6)*q+7.3;}
 float v=smoothstep(3.5,17.,length((p-vec2(0.,-4.))*vec2(1.,.52)));return s*4.7*v-1.05+.35*(1.-v)*(nh(p*.8)-.75);}
vec3 sky(vec3 d){float y=max(d.y,0.),s=max(dot(d,S),0.);vec3 c=mix(vec3(1.,.68,.5),vec3(.45,.55,.78),smoothstep(0.,.23,y));c=mix(c,vec3(.13,.25,.52),smoothstep(.16,.68,y));c+=vec3(1.,.55,.28)*pow(s,5.)*.5+vec3(1.,.8,.55)*pow(s,64.)*.7;
 vec2 q=d.xz/(d.y+.16);float n=f2(q*vec2(.7,1.5)+uTime*.008);return mix(c,vec3(1.15,.78,.66)+vec3(.5,.3,.15)*pow(s,4.),smoothstep(.47,.8,n)*.62*smoothstep(.02,.2,d.y));}
float hit(vec3 o,vec3 d,int n,int oc,float t){float pt=t;for(int i=0;i<n;i++){vec3 q=o+d*t;float g=q.y-hm(q.xz,oc);if(g<.0006*t){float a=pt,b=t;for(int j=0;j<7;j++){float m=(a+b)*.5;vec3 w=o+d*m;if(w.y<hm(w.xz,oc))b=m;else a=m;}return b;}if(q.y>7.6&&d.y>0.||t>95.)break;pt=t;t+=max(g*.36,.005*t);}return -1.;}
vec3 fog(vec3 c,vec3 o,vec3 d,float t){float s=max(dot(d,S),0.);vec3 f=mix(vec3(.56,.62,.78),vec3(1.15,.75,.52),pow(s,3.));float y=o.y+d.y*t*.5;float a=1.-exp(-t*.0085-t*.036*exp(-max(y,0.)*1.5)*(.65+.7*n3(vec3((o+d*t).xz*.11+uTime*.03,uTime*.02))));return mix(c,f,clamp(a,0.,1.));}
vec3 ter(vec3 q,float t){float e=.012+.0022*t;float h=hm(q.xz,9);vec3 n=normalize(vec3(h-hm(q.xz+vec2(e,0.),9),e,h-hm(q.xz+vec2(0.,e),9)));float r=n2(q.xz*2.2),k=f2(q.xz*5.);
 vec3 a=mix(vec3(.075,.07,.075),vec3(.17,.15,.14),k);float tree=smoothstep(.55,.8,n.y)*smoothstep(1.7,.35,q.y+r*.9);a=mix(a,vec3(.016,.032,.022)*(1.+k),tree);
 float sn=smoothstep(.46,.68,n.y+.12*(k-.5))*smoothstep(1.25,2.7,q.y+r*.8);a=mix(a,vec3(.8,.85,.95),sn);
 float sh=1.,tt=.12;for(int i=0;i<14;i++){vec3 w=q+S*tt;float g=w.y-hm(w.xz,5);sh=min(sh,9.*g/tt);tt+=clamp(g,.12,1.4);if(sh<.01)break;}sh=clamp(sh,0.,1.);
 return a*(vec3(2.5,1.62,1.02)*max(dot(n,S),0.)*sh+vec3(.24,.33,.52)*(.5+.5*n.y)+vec3(.2,.12,.09)*max(dot(n,normalize(vec3(-S.x,.1,-S.z))),0.));}
vec3 scene(vec2 uv,vec2 p){vec2 m=uPtr-.5;vec3 ro=vec3(m.x*.6,.62+m.y*.12,7.);vec3 d=normalize(vec3(p.x+m.x*.05,p.y+.085,-1.3));vec3 c;float t=hit(ro,d,170,8,.3);float w=d.y<0.?-ro.y/d.y:1e5;
 if(w<1e4&&(t<0.||w<t)){vec3 q=ro+d*w;float a=.004+.05*exp(-w*.12);vec3 n=normalize(vec3((f2(q.xz*vec2(2.,5.)+uTime*.12)-.5)*a,1.,(f2(q.xz*vec2(2.,5.)+9.-uTime*.1)-.5)*a*1.6));vec3 r=reflect(d,n);r.y=abs(r.y)+.001;
  float u=hit(q,r,90,6,.2);vec3 f=u>0.?fog(ter(q+r*u,u+w),q,r,u+w):sky(r);float F=.12+.88*pow(1.-max(dot(n,-d),0.),4.);c=mix(vec3(.018,.045,.06),f,F);c=fog(c,ro,d,w*.55);
 }else if(t>0.)c=fog(ter(ro+d*t,t),ro,d,t);else c=sky(d);
 c+=vec3(1.,.55,.3)*pow(max(dot(d,S),0.),6.)*.16;return fin(c*.95,1.32,.85)*(1.-.2*dot(p,p));}`,
};
/** Render at this fraction of the screen; soft subjects look the same and cost far less. */
export const COST: Record<string, number> = { cloudsea: 0.5, peaks: 0.7, sea: 0.8, orbit: 0.85 };
