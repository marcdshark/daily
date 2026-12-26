// Knot verdict per frame over 1,000 fixed directions, and the box count's rule.
// usage: knotcount run.bin [all]   (all: every frame, print each change; otherwise stop once "knot" has held 30 frames)
// build: cc -O3 knotcount.c -o knotcount -lm
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#define N 1001
typedef struct{double x,y,z;} V;
static V p[N];
static const uint64_t P=2147483629ULL;
static uint64_t pw(uint64_t a,uint64_t e){uint64_t r=1;a%=P;while(e){if(e&1)r=r*a%P;a=a*a%P;e>>=1;}return r;}
typedef struct{double u;int c;int over;}X;
static int cmpx(const void*a,const void*b){double d=((const X*)a)->u-((const X*)b)->u;return d<0?-1:d>0;}
#define M (N+3)
#define MC 20000
static V k[M];static double lo[M],hi[M],ylo[M],yhi[M];static int ord[M];
static int cmplo(const void*a,const void*b){double d=lo[*(const int*)a]-lo[*(const int*)b];return d<0?-1:d>0;}
static X xs[2*MC];static int sgn[MC],nx2[2*MC],pv[2*MC],pos[MC][2],dead[MC];
static void unlink_(int e){nx2[pv[e]]=nx2[e];pv[nx2[e]]=pv[e];}
static int other(int e){int c=xs[e].c;return pos[c][0]==e?pos[c][1]:pos[c][0];}
// Reidemeister I and II on the Gauss code: both leave the knot type alone
static int reduce(int nx){int left=nx/2,changed=1;
 for(int i=0;i<nx;i++){nx2[i]=(i+1)%nx;pv[i]=(i+nx-1)%nx;}
 while(changed&&left>0){changed=0;
  for(int e=0;e<nx;e++){int a=xs[e].c;if(dead[a])continue;int f=nx2[e],b=xs[f].c;
   if(a==b){unlink_(e);unlink_(f);dead[a]=1;left--;changed=1;continue;}
   if(xs[e].over!=xs[f].over||sgn[a]==sgn[b])continue;
   int oa=other(e),ob=other(f);
   if(nx2[oa]==ob||nx2[ob]==oa){unlink_(e);unlink_(f);unlink_(oa);unlink_(ob);dead[a]=dead[b]=1;left-=2;changed=1;}}}
 return left;}
static int knotted(double an,double an2){   // 1 knotted, 0 not, -1 too many crossings
 double ca=cos(an),sa=sin(an),cb=cos(an2),sb=sin(an2);
 for(int i=0;i<N;i++){V a=p[i];double x=a.x*ca-a.y*sa,y=a.x*sa+a.y*ca;k[i]=(V){x,y*cb-a.z*sb,y*sb+a.z*cb};}
 V a=k[N-1],b=k[0];k[N]=(V){a.x+1e-5,a.y+1e-5,200};k[N+1]=(V){120,124,240};k[N+2]=(V){b.x+1e-5,b.y-1e-5,200};
 for(int i=0;i<M;i++){V u=k[i],w=k[(i+1)%M];lo[i]=fmin(u.x,w.x);hi[i]=fmax(u.x,w.x);ylo[i]=fmin(u.y,w.y);yhi[i]=fmax(u.y,w.y);ord[i]=i;}
 qsort(ord,M,sizeof(int),cmplo);
 int nx=0,nc=0;
 for(int q=0;q<M;q++){int i0=ord[q];for(int r=q+1;r<M&&lo[ord[r]]<=hi[i0];r++){int j0=ord[r];
   if(yhi[i0]<ylo[j0]||yhi[j0]<ylo[i0])continue;int i=i0<j0?i0:j0,j=i0<j0?j0:i0;if(j<i+2||(i==0&&j==M-1))continue;
   V a0=k[i],a1=k[(i+1)%M],b0=k[j],b1=k[(j+1)%M];double dx=a1.x-a0.x,dy=a1.y-a0.y,ex=b1.x-b0.x,ey=b1.y-b0.y,D=dx*ey-dy*ex;if(D==0)continue;
   double s=((b0.x-a0.x)*ey-(b0.y-a0.y)*ex)/D,t=((b0.x-a0.x)*dy-(b0.y-a0.y)*dx)/D;if(s<0||s>=1||t<0||t>=1)continue;
   int ov=a0.z+s*(a1.z-a0.z)>b0.z+t*(b1.z-b0.z);if(nc>=MC)return -1;
   sgn[nc]=(D>0)==(ov)?1:-1;xs[nx++]=(X){i+s,nc,ov};xs[nx++]=(X){j+t,nc,!ov};nc++;}}
 if(nc<3)return 0;
 qsort(xs,nx,sizeof(X),cmpx);
 static int seen[MC];for(int c=0;c<nc;c++){dead[c]=0;seen[c]=0;}
 for(int e=0;e<nx;e++)pos[xs[e].c][seen[xs[e].c]++]=e;
 if(reduce(nx)<3)return 0;
 static int id[MC],in[MC],out[MC],ovr[MC],sg[MC];int n=0;for(int c=0;c<nc;c++)if(!dead[c]){sg[n]=sgn[c];id[c]=n++;}
 int arc=0;for(int e=0;e<nx;e++){int c=xs[e].c;if(dead[c])continue;int d=id[c];if(xs[e].over)ovr[d]=arc;else{in[d]=arc;arc++;out[d]=arc;}}
 for(int c=0;c<n;c++){in[c]%=n;out[c]%=n;ovr[c]%=n;}
 int m=n-1;uint64_t*A=malloc(sizeof(uint64_t)*m*m);int res=0;uint64_t ts[2]={P-1,123457};
 for(int z=0;z<2&&!res;z++){uint64_t t=ts[z];memset(A,0,sizeof(uint64_t)*m*m);
  for(int c=0;c<m;c++){int o=ovr[c],i=in[c],u=out[c];
   #define AD(col,val) if((col)<m)A[c*m+(col)]=(A[c*m+(col)]+(val))%P
   AD(o,(1+P-t)%P);if(sg[c]>0){AD(i,t);AD(u,P-1);}else{AD(i,P-1);AD(u,t);}}
  uint64_t d=1;for(int c=0;c<m;c++){int r=c;while(r<m&&!A[r*m+c])r++;if(r==m){d=0;break;}if(r!=c){for(int j=c;j<m;j++){uint64_t T=A[r*m+j];A[r*m+j]=A[c*m+j];A[c*m+j]=T;}d=P-d;}
   d=d*A[c*m+c]%P;uint64_t iv=pw(A[c*m+c],P-2);for(int r2=c+1;r2<m;r2++)if(A[r2*m+c]){uint64_t f=P-A[r2*m+c]*iv%P;for(int j=c;j<m;j++)A[r2*m+j]=(A[r2*m+j]+f*A[c*m+j])%P;}}
  if(z==0){if((d<P-d?d:P-d)!=1)res=1;}
  else{int unit=0;uint64_t x=1;for(int e=0;e<=n+2;e++){if(x==d||P-x==d)unit=1;x=x*t%P;}if(!unit)res=1;}}
 free(A);return res;}
static double AN[1000],AN2_[1000];
int main(int ac,char**av){FILE*f=fopen(av[1],"rb");int all=ac>2;
 for(int j=0;j<1000;j++){double z=1-2*(j+.5)/1000,r=sqrt(1-z*z),ph=j*2.399963229728653,dx=r*cos(ph),dy=r*sin(ph);AN[j]=M_PI/2-atan2(dy,dx);AN2_[j]=acos(z);}
 int run=0,prev=0,first=-1,counted=-1,over=0,fr=0;float v_[N*3];
 for(;fread(v_,4,N*3,f)==N*3;fr++){for(int i=0;i<N;i++)p[i]=(V){v_[3*i],v_[3*i+1],v_[3*i+2]};
  int kn=0,no=0;for(int j=0;j<1000&&kn<=500&&no<500;j++){int r=knotted(AN[j],AN2_[j]);if(r==1)kn++;else no++;if(r<0)over++;}
  int w=kn>500;if(all&&w!=prev){printf("%s frame %d\n",w?"KNOT":"no",fr);}prev=w;
  if(w&&first<0)first=fr;run=w?run+1:0;
  if(run==30&&counted<0){counted=fr-29;if(!all){fr++;break;}}}
 printf("counted=%d holdFrom=%d ever=%d firstEver=%d frames=%d overflow=%d\n",counted>=0,counted,first>=0,first,fr,over);}
