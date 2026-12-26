// Daylight in the canyons: for every 6.25 m cell, light from the open sky per facing, and light bounced off sunlit walls and streets.
#include <math.h>
#include <stdlib.h>
#define NR 128
void bake(const float*H,int N,const float*sun,float*o){static float D[NR][3];for(int i=0;i<NR;i++){float y=1-2*(i+.5f)/NR,r=sqrtf(1-y*y),a=i*2.3999632f;D[i][0]=cosf(a)*r;D[i][1]=y;D[i][2]=sinf(a)*r;}
 #define HT(x,z) ({int a=(int)(((x)+1024)*.5f),b=(int)(((z)+1024)*.5f);(a<0||b<0||a>=N||b>=N)?0.f:H[b*N+a];})
 #pragma omp parallel for schedule(dynamic,4)
 for(int k=0;k<256;k++)for(int i=0;i<256;i++)for(int j=0;j<64;j++){float px=(i+.5f)*6.25f-800,pz=(k+.5f)*6.25f-800,py=(j+.5f)*6.f;float*q=o+7*((j*256+k)*256+i);for(int c=0;c<7;c++)q[c]=0;if(HT(px,pz)>py+1){q[6]=0;continue;}q[6]=1;float wn[5]={0};
  for(int r=0;r<NR;r++){float*d=D[r];float t=2.5f,L=0,B=0;int hit=0;for(int s=0;s<64;s++){float x=px+d[0]*t,y=py+d[1]*t,z=pz+d[2]*t;if(y>440)break;if(y<=0){hit=2;break;}float h=HT(x,z);if(h>y){hit=1;break;}t*=1.10f;t+=.8f;if(t>1500)break;}
   if(!hit){float e=d[1];L=e<0?.35f:(.30f+.95f*expf(-e*2.6f))*(1+.5f*(d[0]*sun[0]+d[2]*sun[2]));}
   else{float x=px+d[0]*(t*.96f-.5f),y=py+d[1]*(t*.96f-.5f),z=pz+d[2]*(t*.96f-.5f);if(y<1)y=1;float u=4;int lit=1;for(int s=0;s<40;s++){float X=x+sun[0]*u,Y=y+sun[1]*u,Z=z+sun[2]*u;if(Y>440)break;if(HT(X,Z)>Y){lit=0;break;}u=u*1.13f+1;}
    B=(lit?.55f:.035f)+.30f*expf(-y/11.f);L=.06f;}
   float w[5]={d[0],-d[0],d[2],-d[2],d[1]};for(int c=0;c<5;c++)if(w[c]>0){wn[c]+=w[c];q[c]+=w[c]*L;}q[5]+=B;}
  for(int c=0;c<5;c++)q[c]/=wn[c];q[5]/=NR;}
}
