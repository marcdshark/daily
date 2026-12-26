// A 10 m string of 100 Christmas lights, neatly coiled, in a rotating closed box. Position-based dynamics.
// Proof of no pass-through: min centreline distance between non-neighbour segments stays > 2*max node move per step.
// Knot test: ends joined far outside, determinant = |Alexander(-1)| and Alexander(t) mod p.
// usage: lights seed seconds rps out.bin(or -) [mode] ; mode 0 rotate, 1 still
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct{double x,y,z;} V;
static V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
static V add(V a,V b){return (V){a.x+b.x,a.y+b.y,a.z+b.z};}
static V mul(V a,double s){return (V){a.x*s,a.y*s,a.z*s};}
static double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V cross(V a,V b){return (V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
#define N 1001
#define L0 0.01
#define R 0.0025      // wire radius
#define RB 0.006      // bulb radius
#define BX 0.15
#define BY 0.15
#define BZ 0.15
static V p[N],q[N],v[N]; static double rad[N];
// ---- wall impacts, for the sound: recorded only, nothing here feeds back into the run
static int hn;static double hmax,hsum,hat[3];
__attribute__((noinline)) static void hit(double spd,double x,double y,double z){if(spd<0.25)return;hn++;hsum+=spd;if(spd>hmax){hmax=spd;hat[0]=x;hat[1]=y;hat[2]=z;}}
static double rnd(){return rand()/(double)RAND_MAX;}
// closest points between segments
static double segd(V p1,V q1,V p2,V q2,double*s,double*t,V*d){
 V d1=sub(q1,p1),d2=sub(q2,p2),r=sub(p1,p2);double a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r),c=dot(d1,r),b=dot(d1,d2),den=a*e-b*b;
 double S=den>1e-18?(b*f-c*e)/den:0; if(S<0)S=0;if(S>1)S=1; double T=(b*S+f)/e;
 if(T<0){T=0;S=-c/a;}else if(T>1){T=1;S=(b-c)/a;} if(S<0)S=0;if(S>1)S=1;
 *s=S;*t=T;*d=sub(add(p1,mul(d1,S)),add(p2,mul(d2,T)));return sqrt(dot(*d,*d));}
#define G 36
#define HC 0.0125
static int head[G*G*G],nxt[N];static int pairs[400000][2];static int np;
static int cl(int a){return a<0?0:a>=G?G-1:a;}
static void build(double reach){memset(head,-1,sizeof head);np=0;
 for(int i=0;i<N-1;i++){V m=mul(add(p[i],p[i+1]),.5);int a=cl((m.x+.225)/HC),b=cl((m.y+.225)/HC),c=cl((m.z+.225)/HC);
  int rr=2;
  for(int x=a-rr;x<=a+rr;x++)for(int y=b-rr;y<=b+rr;y++)for(int z=c-rr;z<=c+rr;z++){if(x<0||y<0||z<0||x>=G||y>=G||z>=G)continue;
   for(int j=head[(x*G+y)*G+z];j>=0;j=nxt[j]){if(abs(i-j)<3)continue;V mm=mul(add(p[j],p[j+1]),.5);V d=sub(m,mm);if(dot(d,d)<reach*reach&&np<400000){pairs[np][0]=i;pairs[np][1]=j;np++;}}}
  int h=(a*G+b)*G+c;nxt[i]=head[h];head[h]=i;}}
// ---- knot test
static const uint64_t P=2147483629ULL;
static uint64_t pw(uint64_t a,uint64_t e){uint64_t r=1;a%=P;while(e){if(e&1)r=r*a%P;a=a*a%P;e>>=1;}return r;}
typedef struct{double u;int c;int over;}X;
static int cx(const void*a,const void*b){double d=((X*)a)->u-((X*)b)->u;return d<0?-1:d>0;}
static int ncross;
static int knotted(uint64_t*det){ // 1 if knotted
 static V k[N+4];double an=0.7131,an2=0.4177;int n=0;
 for(int i=0;i<N;i++){V a=p[i];double x=a.x*cos(an)-a.y*sin(an),y=a.x*sin(an)+a.y*cos(an);double y2=y*cos(an2)-a.z*sin(an2),z=y*sin(an2)+a.z*cos(an2);k[n++]=(V){x,y2,z};}
 // both ends go straight up out of the pile, then meet far outside: the arcs pass over everything
 V a=k[N-1],b=k[0]; k[n++]=(V){a.x+1e-5,a.y+1e-5,5};k[n++]=(V){3,3.1,6};k[n++]=(V){b.x+1e-5,b.y-1e-5,5};
 int M=n;static X xs[40000];int nx=0,nc=0;static int sgn[20000];
 for(int i=0;i<M;i++){V a0=k[i],a1=k[(i+1)%M];for(int j=i+2;j<M;j++){if(i==0&&j==M-1)continue;V b0=k[j],b1=k[(j+1)%M];
   if(fmax(a0.x,a1.x)<fmin(b0.x,b1.x)||fmax(b0.x,b1.x)<fmin(a0.x,a1.x)||fmax(a0.y,a1.y)<fmin(b0.y,b1.y)||fmax(b0.y,b1.y)<fmin(a0.y,a1.y))continue;
   double dx=a1.x-a0.x,dy=a1.y-a0.y,ex=b1.x-b0.x,ey=b1.y-b0.y,D=dx*ey-dy*ex;if(D==0)continue;
   double s=((b0.x-a0.x)*ey-(b0.y-a0.y)*ex)/D,t=((b0.x-a0.x)*dy-(b0.y-a0.y)*dx)/D;if(s<0||s>=1||t<0||t>=1)continue;
   double za=a0.z+s*(a1.z-a0.z),zb=b0.z+t*(b1.z-b0.z);int ov=za>zb;
   if(nc>=20000)return -1; sgn[nc]=(D>0)==(ov)?1:-1;xs[nx++]=(X){i+s,nc,ov};xs[nx++]=(X){j+t,nc,!ov};nc++;}}
 ncross=nc;if(nc<3){*det=1;return 0;}
 qsort(xs,nx,sizeof(X),cx);
 // arcs: new arc after each under-crossing
 static int in[20000],out[20000],ovr[20000];int arc=0;for(int i=0;i<nx;i++){int c=xs[i].c;if(xs[i].over)ovr[c]=arc;else{in[c]=arc;arc++;out[c]=arc;}}
 for(int c=0;c<nc;c++){in[c]%=nc;out[c]%=nc;ovr[c]%=nc;}
 int m=nc-1;uint64_t*A=malloc(sizeof(uint64_t)*m*m);int res=0;
 uint64_t ts[2]={P-1,123457};
 for(int z=0;z<2;z++){uint64_t t=ts[z];memset(A,0,sizeof(uint64_t)*m*m);
  for(int c=0;c<m;c++){int o=ovr[c],i=in[c],u=out[c];
   #define AD(col,val) if((col)<m)A[c*m+(col)]=(A[c*m+(col)]+(val))%P
   AD(o,(1+P-t)%P); if(sgn[c]>0){AD(i,t);AD(u,P-1);}else{AD(i,P-1);AD(u,t);} }
  uint64_t d=1;for(int c=0;c<m;c++){int r=c;while(r<m&&!A[r*m+c])r++;if(r==m){d=0;break;}if(r!=c){for(int j=c;j<m;j++){uint64_t T=A[r*m+j];A[r*m+j]=A[c*m+j];A[c*m+j]=T;}d=P-d;}
   d=d*A[c*m+c]%P;uint64_t iv=pw(A[c*m+c],P-2);for(int r2=c+1;r2<m;r2++)if(A[r2*m+c]){uint64_t f=P-A[r2*m+c]*iv%P;for(int j=c;j<m;j++)A[r2*m+j]=(A[r2*m+j]+f*A[c*m+j])%P;}}
  if(z==0){uint64_t dd=d<P-d?d:P-d;*det=dd;if(dd!=1)res=1;}
  else{int unit=0;uint64_t x=1;for(int e=0;e<=nc+2;e++){if(x==d||P-x==d)unit=1;x=x*t%P;}if(!unit)res=1;}}
 free(A);return res;}
int main(int c,char**a){
 if(!strcmp(a[1],"selftest")){ // trefoil open arc, figure-eight open arc, plain helix
  for(int w=0;w<3;w++){for(int i=0;i<N;i++){double t=(w==2?0:0.12)+(2*M_PI-(w==2?0:0.24))*i/(N-1);
    if(w==0)p[i]=(V){sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-sin(3*t)};
    if(w==1)p[i]=(V){(2+cos(2*t))*cos(3*t),(2+cos(2*t))*sin(3*t),sin(4*t)};
    if(w==2)p[i]=(V){cos(20*t),sin(20*t),t*.3};}
   uint64_t d;int k=knotted(&d);printf("%s knotted=%d det=%llu crossings=%d\n",w==0?"trefoil (expect 3)":w==1?"figure-eight (expect 5)":"coil (expect 1)",k,(unsigned long long)d,ncross);}
  return 0;}
 int seed=atoi(a[1]);double secs=atof(a[2]),rps=atof(a[3]);FILE*fo=strcmp(a[4],"-")?fopen(a[4],"wb"):0;srand(seed);
 for(int i=0;i<N;i++)rad[i]=R;  // bulbs every 10 cm = every 10th node, from node 5
 // neat coil: loops of ~11 cm radius, stacked, tiny random offset per run
 {double ph=rnd()*6.283,rr=0.105,s=0;int i=0;double ang=ph;double layer=0;
  for(i=0;i<N;i++){double turns=(ang-ph)/6.28318;int lay=0;double r=rr;double y=-BY+0.02+turns*0.0135;
   p[i]=(V){r*cos(ang),y,r*sin(ang)};ang+=2*asin(L0/(2*r));}
  for(i=0;i<N;i++){p[i].x+=(rnd()-.5)*2e-4;p[i].z+=(rnd()-.5)*2e-4;v[i]=(V){0,0,0};}}
 double h=1.0/6000;int spf=100;long steps=secs*6000;double gx=0,mind=1,maxmove=0,worst=1e9;double kb=0.08;
 double first=-1;int lastk=0;double B[3]={BX,BY,BZ};int kprev=0;double lost=0;
FILE*fh=fopen("impacts.csv","w");fprintf(fh,"frame,time_s,hits,max_speed_m_s,sum_speed_m_s,x_m,y_m,z_m\n");
for(long st=0;st<=steps;st++){
  double T=st*h;
  if(st%spf==0){fprintf(fh,"%ld,%.4f,%d,%.3f,%.3f,%.3f,%.3f,%.3f\n",st/spf,st*h,hn,hmax,hsum,hat[0],hat[1],hat[2]);hn=0;hmax=hsum=hat[0]=hat[1]=hat[2]=0; if(fo){for(int i=0;i<N;i++){float f[3]={p[i].x,p[i].y,p[i].z};fwrite(f,4,3,fo);}}
   if(st%(spf*15)==0){uint64_t d;int k=knotted(&d);if(k==1&&first<0)first=T;if(k!=kprev||st%(6000)==0)printf("t=%.2f knotted=%d det=%llu crossings=%d minGap=%.2fmm maxMove=%.3fmm\n",T,k,(unsigned long long)d,ncross,mind*1e3,maxmove*1e3);kprev=k;fflush(stdout);}}
  // box frame: the box turns about z; use rotating-frame forces (gravity direction, centrifugal, Coriolis)
  double ramp=T<0.5?T/0.5:1;double w=rps*6.28318*ramp;static double th=0;th+=w*h;double gX=-9.81*sin(th),gY=-9.81*cos(th);
  if(st%4==0)build(0.0235);
  double vm=0;
  for(int i=0;i<N;i++){V f={gX+w*w*p[i].x+2*w*v[i].y,gY+w*w*p[i].y-2*w*v[i].x,0};v[i]=mul(add(v[i],mul(f,h)),1-0.3*h);q[i]=p[i];
   double sp=sqrt(dot(v[i],v[i]));if(sp>4){v[i]=mul(v[i],4/sp);}p[i]=add(p[i],mul(v[i],h));}
  for(int it=0;it<6;it++){
   for(int o=0;o<2;o++)for(int i=o;i<N-1;i+=2){V d=sub(p[i+1],p[i]);double l=sqrt(dot(d,d));V m=mul(d,.5*(l-L0)/l);p[i]=add(p[i],m);p[i+1]=sub(p[i+1],m);}
   for(int i=1;i<N-1;i++){V m=sub(mul(add(p[i-1],p[i+1]),.5),p[i]);m=mul(m,kb*.5);p[i]=add(p[i],m);p[i-1]=sub(p[i-1],mul(m,.5));p[i+1]=sub(p[i+1],mul(m,.5));}
   mind=it==0?1:mind;
   for(int n=0;n<np;n++){int i=pairs[n][0],j=pairs[n][1];double s,t;V d;double l=segd(p[i],p[i+1],p[j],p[j+1],&s,&t,&d);if(l<mind)mind=l;double D=2*R;
     if(l<D&&l>1e-9){V g=mul(d,1/l);double wi0=1-s,wi1=s,wj0=1-t,wj1=t,W=wi0*wi0+wi1*wi1+wj0*wj0+wj1*wj1;double la=(D-l)/W;
      p[i]=add(p[i],mul(g,la*wi0));p[i+1]=add(p[i+1],mul(g,la*wi1));p[j]=sub(p[j],mul(g,la*wj0));p[j+1]=sub(p[j+1],mul(g,la*wj1));
      // friction
      V r=sub(add(mul(sub(p[i],q[i]),wi0),mul(sub(p[i+1],q[i+1]),wi1)),add(mul(sub(p[j],q[j]),wj0),mul(sub(p[j+1],q[j+1]),wj1)));V tt=sub(r,mul(g,dot(r,g)));double tl=sqrt(dot(tt,tt));if(tl>1e-12){double mx=0.3*(D-l);double k=(tl<mx?1:mx/tl)/W;tt=mul(tt,k);
       p[i]=sub(p[i],mul(tt,wi0));p[i+1]=sub(p[i+1],mul(tt,wi1));p[j]=add(p[j],mul(tt,wj0));p[j+1]=add(p[j+1],mul(tt,wj1));}}}
   for(int i=0;i<N;i++){double*x=&p[i].x,*x0=&q[i].x;double rr=(i%10==5)?RB:R;for(int k=0;k<3;k++){double lim=B[k]-rr,pen=fabs(x[k])-lim;if(pen>0){hit((x[k]>0?x[k]-x0[k]:x0[k]-x[k])*6000,p[i].x,p[i].y,p[i].z);x[k]=x[k]>0?lim:-lim;for(int m=0;m<3;m++)if(m!=k){double dd=x[m]-x0[m],mx=0.3*pen;x[m]-=fabs(dd)<mx?dd:(dd>0?mx:-mx);}}}}
  }
  maxmove=0;for(int i=0;i<N;i++){V d=sub(p[i],q[i]);double l=sqrt(dot(d,d));if(l>maxmove)maxmove=l;v[i]=mul(d,1/h);}
  double margin=mind-2*maxmove;if(margin<worst)worst=margin;}
 printf("seed=%d firstKnot=%.2f worstMargin=%.3fmm (positive: no wire can have passed through another)\n",seed,first,worst*1e3);
}
