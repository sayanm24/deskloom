// Spiral galaxy seen face-on: young star light, pink gas, dust depth, dust height. usage: gx_bake N out.f32
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
typedef float f; typedef unsigned u;
#define PI 3.14159265f
#define S 1.3f
static inline u hs(u x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;}
static inline f sat(f x){return x<0?0:x>1?1:x;}
static inline f ss(f a,f b,f x){x=sat((x-a)/(b-a));return x*x*(3-2*x);}
static inline f lerp(f a,f b,f t){return a+(b-a)*t;}
static inline f gr(int x,int y,u s,f dx,f dy){u h=hs((u)x*73856093u^(u)y*19349663u^s*83492791u);f a=(h&1023)*(2*PI/1024);return cosf(a)*dx+sinf(a)*dy;}
// gradient noise, repeats every `per` in x; about -1..1
static f gn(f x,f y,int per,u s){f fx=floorf(x),fy=floorf(y);int ix=(int)fx,iy=(int)fy;f dx=x-fx,dy=y-fy;int x0=((ix%per)+per)%per,x1=(x0+1)%per;f a=dx*dx*dx*(dx*(dx*6-15)+10),b=dy*dy*dy*(dy*(dy*6-15)+10);
 return 1.5f*lerp(lerp(gr(x0,iy,s,dx,dy),gr(x1,iy,s,dx-1,dy),a),lerp(gr(x0,iy+1,s,dx,dy-1),gr(x1,iy+1,s,dx-1,dy-1),a),b);}
static f fb(f U,f V,int P,int o,f g,u s){f a=1,t=0,n=0;for(int i=0;i<o;i++){t+=a*gn(U*P,V*P+i*7.3f,P,s+i*31);n+=a;a*=g;P*=2;}return t/n;}
// ridged noise stretched along a spiral of slope k; A: length over width
static f rid(f U,f V,f k,int P,f A,int o,f g,u s){f sp=1/(1+k*k),t=0,a=1,n=0,w=1;for(int i=0;i<o;i++){f q=P/(A*sp);f v=1-fabsf(gn((U-k*V)*P,V*q+i*3.7f,P,s+i*17));v*=v;v*=v;t+=a*v*w;n+=a;w=sat(.35f+v*1.3f);a*=g;P=P*2+1;A=1+(A-1)*.86f;}return t/n;}
static inline f wrap(f x){return x-2*PI*floorf(x/(2*PI)+.5f);}
typedef struct{f y,h,d,z,m,s;}px; // young, hii, dust, height, old star arm excess
static const f RB=.215f,K=3.35f; // bar length, arm slope (pitch ~16.6 deg)
static px at(f x,f y){px o={0};f r=sqrtf(x*x+y*y)+1e-4f,th=atan2f(y,x),U=th/(2*PI)+.5f,V=logf(r)/(2*PI);
 // irregular arms: slow bends, then finer ripples
 f b1=fb(U,V,3,3,.5,11),b2=fb(U,V,14,4,.55,23);f bend=(b1*.95f*ss(.2,.5,r)+b2*.16f);
 f lr=logf(r/RB),ph=th-K*lr-.05f*lr*lr*K+bend; f sinp=1/sqrtf(1+K*K);
 // nearest arm: two main ones, two faint ones further out
 f R=r*sinp; // phase to distance across the arm
 f A1=.86f+.5f*fb(U*1,V,2,2,.5,41),A2=.95f+.5f*fb(U,V,3,2,.5,43);f out=ss(1.2f,.62f,r+.16f*b1),in=ss(RB*.75f,RB*1.25f,r);
 f d1=-wrap(ph)*R,d2=-wrap(ph-PI*.97f)*R; // positive: outer side
 f d3=-wrap(ph*1.f-PI*.5f-.35f+.9f*lr)*R,d4=-wrap(ph-PI*1.47f+.6f*lr)*R;f a3=.55f*ss(.34,.5,r)*ss(1.0f,.7f,r)*sat(.6f+1.6f*fb(U,V,3,2,.5,57)),a4=.5f*ss(.42,.6,r)*sat(.5f+1.6f*fb(U,V,3,2,.5,59));
 f wid=.024f+.058f*r;
 f arm=0,lane=0,sf=0,gas=0,dn=9;f D[4]={d1,d2,d3,d4},Am[4]={A1,A2,a3,a4};
 for(int i=0;i<4;i++){f d=D[i],w=wid*(i<2?1:.72f),a=sat(Am[i])*in*out;f e=d/w;arm=fmaxf(arm,a*expf(-e*e*(e>0?.32f:.55f)));f l=(d+w*.62f)/(w*(d+w*.62f<0?.26f:.46f));lane=fmaxf(lane,a*expf(-l*l));
  f q=(d-w*.12f)/(w*.52f);sf=fmaxf(sf,a*expf(-q*q));f g=e<-.6f?expf(-(e+.6f)*(e+.6f)*2.2f):expf(-(e+.6f)*.42f);gas=fmaxf(gas,a*g);if(fabsf(d)<fabsf(dn))dn=d;}
 // turbulence bends every filament
 f wa=fb(U,V,9,5,.55,71),wb=fb(U,V,9,5,.55,73),wc=fb(U,V,40,4,.55,77),wd=fb(U,V,40,4,.55,79),we=fb(U,V,150,3,.55,81),wf=fb(U,V,150,3,.55,83);
 f U2=U+(.016f*wa+.0052f*wc+.0013f*we),V2=V+(.016f*wb+.0052f*wd+.0013f*wf);
 f fa=rid(U2,V2,K*.9f,21,4.5f,7,.66f,101);              // along the arm
 f ff=rid(U2,V2,1.25f,24,5.f,7,.66f,131);         // feathers, more open than the arm
 f fx=rid(U2,V2,-.2f,31,2.2f,6,.66f,151);           // cross links
 f fine=fb(U2,V2,150,6,.74f,171);
 f cen=ss(.34f,.12f,r); f fc=rid(U2+.004f*wa,V2,2.3f,11,6.5f,8,.68f,191);  // swirl round the core
 f za=(fa-.34f)/.16f,zf=(ff-.34f)/.16f,zx=(fx-.34f)/.16f,zc=(fc-.34f)/.16f;
 f edge=ss(1.22f,.75f,r+.12f*b1);
 f big=fb(U2,V2,13,4,.6f,261);
 f inter=(.085f+.13f*sat(b1+.3f))*ss(.10f,.3f,r)*(1-cen)*expf(2.2f*big);
 f dust=lane*1.9f*expf(.62f*za+.3f*zx+1.2f*big)+gas*.46f*expf(.95f*zf+.45f*zx+1.6f*big)+inter*1.3f*expf(.95f*zc+.45f*zx)+cen*ss(.02f,.09f,r)*.24f*expf(.95f*zc+.3f*zx+1.5f*big);
 // dust lanes along the leading edges of the bar
 {f sx=x<0?-1:1,X=fabsf(x),Yy=y*sx+.012f*b2;f c=.010f+.030f*sinf(PI*sat(X/(RB*1.12f)))*(1.15f-.5f*X/RB);f e=(Yy+c*-1.f)/(.0075f+.006f*X/RB);f l=expf(-e*e*(e<0?1:.45f))*ss(RB*1.3f,RB*.85f,X)*ss(.012f,.045f,X);dust+=l*(.35f+2.1f*fa)*1.25f;}
 dust*=expf(1.9f*fine+1.0f*wc)*edge;
 // young stars: in knots, on the outer side of the lane
 f k1=fb(U2,V2,22,5,.6f,211),k2=fb(U,V,70,5,.62f,223),k3=fb(U,V,240,3,.6f,227);
 f knot=expf(2.1f*k1+1.6f*k2+1.1f*k3+1.3f*fine);f ygas=gas*expf(.8f*zf)*.13f;
 f yo=(sf*.75f*expf(.45f*za)+ygas+.045f*arm)*knot*in*out; yo+=.028f*ss(.12,.4,r)*ss(1.25f,.6f,r)*expf(1.5f*k1+1.2f*k2+.9f*k3+1.2f*fine)*(1+arm*1.5f);
 // glow of ionised gas along the lane edge
 f h=sf*expf(2.4f*k1+2.3f*k2+1.4f*k3+1.2f*fine)*.10f;
 o.y=yo;o.h=h;o.d=dust;o.m=arm*(.8f+.35f*k1);o.s=sf*expf(2.6f*k1+2.4f*k2)*in*out+.004f*yo;o.z=.55f*fb(U,V,7,3,.5,241)+.65f*fb(U2,V2,38,4,.55,251)+.35f*fb(U2,V2,150,2,.55,257);return o;}
static u rs=77;static f rnd(){rs=rs*1664525u+1013904223u;return (hs(rs)>>8)/16777216.f;}static f gau(){return sqrtf(-2*logf(rnd()+1e-9f))*cosf(2*PI*rnd());}
int main(int c,char**v){int N=atoi(v[1]);f*b=malloc((size_t)N*N*6*4);
#pragma omp parallel for schedule(dynamic,8)
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){f x=((i+.5f)/N*2-1)*S,y=((j+.5f)/N*2-1)*S;px p={0};if(x*x+y*y<S*S*.98f)p=at(x,y);memcpy(b+(size_t)(j*(size_t)N+i)*6,&p,24);}
 // star clusters and pink bubbles, born where the gas is thick
 f px1=N/(2*S);double*cy=malloc(8*(size_t)(N/4)*(N/4));int M=N/4;double t=0,t2=0,*ch=malloc(8*(size_t)M*M);for(int j=0;j<M;j++)for(int i=0;i<M;i++){f*q=b+((size_t)(j*4)*N+i*4)*6;t+=powf(q[0],1.35f);cy[j*M+i]=t;t2+=q[5];ch[j*M+i]=t2;}
 #define PICK(X,Y,cy,t) {double z=rnd()*t;int a=0,e=M*M-1;while(a<e){int m=(a+e)/2;if(cy[m]<z)a=m+1;else e=m;}X=((a%M+rnd())/M*2-1)*S;Y=((a/M+rnd())/M*2-1)*S;}
 int ng=5200;for(int g=0;g<ng;g++){f X,Y;PICK(X,Y,cy,t);int n=3+(int)(14*powf(rnd(),3));f sp=.0025f+.011f*rnd()*rnd();for(int k=0;k<n;k++){f x=X+gau()*sp,y=Y+gau()*sp;f L=.35f*powf(rnd()+.004f,-.62f);if(L>14)L=14;f s=fmaxf(.62f,.00065f*px1*(1+.10f*L));f ix=(x/S*.5f+.5f)*N,iy=(y/S*.5f+.5f)*N;int R=(int)(s*4+1);f a=L*.9f*(px1*px1/2.5e6f)/(s*s);
  for(int q=-R;q<=R;q++)for(int p=-R;p<=R;p++){int I=(int)ix+p,J=(int)iy+q;if(I<0||J<0||I>=N||J>=N)continue;f dx=I+.5f-ix,dy=J+.5f-iy;b[((size_t)J*N+I)*6]+=a*expf(-(dx*dx+dy*dy)/(2*s*s));}}}
 int nh=5200;for(int g=0;g<nh;g++){f X,Y;PICK(X,Y,ch,t2);f rr=.0011f+.0100f*powf(rnd(),9.f);f q=(.5f+2.2f*rnd()*rnd())*(rr<.003f?1.5f:.8f);int R=(int)(rr*2.4f*px1+2);f ix=(X/S*.5f+.5f)*N,iy=(Y/S*.5f+.5f)*N;f sh=rnd();u se=1000+g*13;f sq=.7f+.6f*rnd(),an=rnd()*PI,ca=cosf(an),sa=sinf(an);
  for(int qj=-R;qj<=R;qj++)for(int p=-R;p<=R;p++){int I=(int)ix+p,J=(int)iy+qj;if(I<0||J<0||I>=N||J>=N)continue;f dx0=(I+.5f-ix)/(px1*rr),dy0=(J+.5f-iy)/(px1*rr),dx=(dx0*ca+dy0*sa)*sq,dy=(-dx0*sa+dy0*ca)/sq;f n=gn(dx*1.3f+50,dy*1.3f+50,4096,se)*.5f+gn(dx*2.9f+50,dy*2.9f+50,4096,se+1)*.32f+gn(dx*6.1f+50,dy*6.1f+50,4096,se+2)*.2f+gn(dx*13+50,dy*13+50,4096,se+3)*.12f;f e=sqrtf(dx*dx+dy*dy)*(1+.6f*n)+.35f*n;f v=sh<.45f?expf(-powf((e-.72f)/.24f,2))*.9f+.25f*ss(1,.5f,e):ss(1.15f,.1f,e);v*=(.35f+1.2f*fabsf(n)*2)*ss(2.3f,1.0f,sqrtf(dx0*dx0+dy0*dy0));
   f*o=b+((size_t)J*N+I)*6;o[1]+=v*q;o[1]+=q*.16f*expf(-(dx0*dx0+dy0*dy0)*1.5f);o[0]+=v*q*.45f*expf(-e*e*3);}}
 FILE*o=fopen(v[2],"wb");fwrite(b,4,(size_t)N*N*6,o);fclose(o);}
