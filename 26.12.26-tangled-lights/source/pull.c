// Build: cc -O3 -ffast-math pull.c -o pull -lm
// The pull: continue the hero run from data frame 375 (6.25 s), at rest, no box, no gravity. Both ends are
// carried left and right; everything else follows. Same contact, friction and bending as lights.c; the wire's
// length is solved directly along the chain (tridiagonal) so 1,000 links hold under tension.
// usage: pull seed1.bin out.bin slack_m cx cy cz pull_s damp [lag_s hold_s tiltA_deg swap]
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{double x,y,z;} V;
static V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
static V add(V a,V b){return (V){a.x+b.x,a.y+b.y,a.z+b.z};}
static V mul(V a,double s){return (V){a.x*s,a.y*s,a.z*s};}
static double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
#define N 1001
#define L0 0.01
#define R 0.0025
#define RB 0.006
static V p[N],q[N],v[N];static double rad[N],w[N];
static double segd(V p1,V q1,V p2,V q2,double*s,double*t,V*d){
 V d1=sub(q1,p1),d2=sub(q2,p2),r=sub(p1,p2);double a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r),c=dot(d1,r),b=dot(d1,d2),den=a*e-b*b;
 double S=den>1e-18?(b*f-c*e)/den:0; if(S<0)S=0;if(S>1)S=1; double T=(b*S+f)/e;
 if(T<0){T=0;S=-c/a;}else if(T>1){T=1;S=(b-c)/a;} if(S<0)S=0;if(S>1)S=1;
 *s=S;*t=T;*d=sub(add(p1,mul(d1,S)),add(p2,mul(d2,T)));return sqrt(dot(*d,*d));}
#define HS 32768
#define HC 0.0235
static int head[HS],nxt[N],cell[N][3];static int pairs[400000][2];static int np;
static unsigned hsh(int a,int b,int c){return ((unsigned)a*73856093u^(unsigned)b*19349663u^(unsigned)c*83492791u)&(HS-1);}
static void build(void){memset(head,-1,sizeof head);np=0;
 for(int i=0;i<N-1;i++){V m=mul(add(p[i],p[i+1]),.5);int a=floor(m.x/HC),b=floor(m.y/HC),c=floor(m.z/HC);
  for(int x=a-1;x<=a+1;x++)for(int y=b-1;y<=b+1;y++)for(int z=c-1;z<=c+1;z++)
   for(int j=head[hsh(x,y,z)];j>=0;j=nxt[j]){if(abs(i-j)<3||cell[j][0]!=x||cell[j][1]!=y||cell[j][2]!=z)continue;V d=sub(m,mul(add(p[j],p[j+1]),.5));
    if(dot(d,d)<HC*HC&&np<400000){pairs[np][0]=i;pairs[np][1]=j;np++;}}
  unsigned h=hsh(a,b,c);cell[i][0]=a;cell[i][1]=b;cell[i][2]=c;nxt[i]=head[h];head[h]=i;}}
static void lengths(void){static V n[N];static double diag[N],off[N],rhs[N],c[N],lam[N];int M=N-1;
 for(int i=0;i<M;i++){V d=sub(p[i+1],p[i]);double l=sqrt(dot(d,d));n[i]=mul(d,1/l);rhs[i]=l-L0;diag[i]=w[i]+w[i+1]+1e-9;}
 for(int i=0;i<M-1;i++)off[i]=-w[i+1]*dot(n[i],n[i+1]);
 c[0]=off[0]/diag[0];rhs[0]/=diag[0];
 for(int i=1;i<M;i++){double m=diag[i]-off[i-1]*c[i-1];c[i]=i<M-1?off[i]/m:0;rhs[i]=(rhs[i]-off[i-1]*rhs[i-1])/m;}
 lam[M-1]=rhs[M-1];for(int i=M-2;i>=0;i--)lam[i]=rhs[i]-c[i]*lam[i+1];
 for(int i=0;i<M;i++){p[i]=add(p[i],mul(n[i],w[i]*lam[i]));p[i+1]=sub(p[i+1],mul(n[i],w[i+1]*lam[i]));}}
static double smooth(double x){return x<=0?0:x>=1?1:x*x*(3-2*x);}
// share of the travel done at tau: quick start, fast run, long slow finish
static double prog(double tau){static double tab[2001];static int ok=0;if(!ok){double s=0;tab[0]=0;for(int i=1;i<=2000;i++){double u=(i-.5)/2000;s+=smooth(u/.12)*pow(1-u,2.0);tab[i]=s;}for(int i=0;i<=2000;i++)tab[i]/=s;ok=1;}
 if(tau<=0)return 0;if(tau>=1)return 1;double f=tau*2000;int i=f;return tab[i]+(tab[i+1]-tab[i])*(f-i);}
#define PB 0.945     // extra damping on each step's whole movement, ramped up from the catch
#define C0 1.44      // ...starting this many seconds after the ends move again
#define CR 0.25      // ...over this long
int main(int ac,char**av){
 FILE*f=fopen(av[1],"rb");fseek(f,375L*N*12,SEEK_SET);for(int i=0;i<N;i++){float a[3];if(fread(a,4,3,f)!=3)return 1;p[i]=(V){a[0],a[1],a[2]};}fclose(f);
 FILE*fo=fopen(av[2],"wb");double slack=atof(av[3]);V C={atof(av[4]),atof(av[5]),atof(av[6])};double T=atof(av[7]),damp=atof(av[8]);
 double lag=ac>9?atof(av[9]):0.3,hold=ac>10?atof(av[10]):1.6,tilt=ac>11?atof(av[11])*M_PI/180:0;int swap=ac>12?atoi(av[12]):0;
 int li=(p[0].x<p[N-1].x)^swap?0:N-1,ri=N-1-li;V l0=p[li],r0=p[ri];
 double E=(N-1)*L0-slack;V dir={cos(tilt),sin(tilt),0};V l1=sub(C,mul(dir,E/2)),r1=add(C,mul(dir,E/2));
 for(int i=0;i<N;i++){w[i]=1;rad[i]=R;v[i]=(V){0,0,0};}w[0]=w[N-1]=0;
 int SUB=ac>13?atoi(av[13]):2;double h=1.0/(6000*SUB);double T2=ac>14?atof(av[14]):0,slack2=ac>15?atof(av[15]):slack;double hold2=ac>16?atof(av[16]):0;long steps=llround((lag+T+hold+T2+hold2)*6000)*SUB;
 V dl=mul(dir,-(slack-slack2)/2),dr=mul(dir,(slack-slack2)/2);     // stage 2: the same run, ends carried further apart
 FILE*fs=0;if(T2>0){char nm[2048];snprintf(nm,sizeof nm,"%s.stat",av[2]);fs=fopen(nm,"w");}double mind=1,maxmove=0,worst=1e9,stretch=0,worstfr=0,wm=0,wd=0;
 for(long st=0;st<=steps;st++){double t=st*h;
  if(st%(100*SUB)==0){if(fs)fprintf(fs,"%.4f %.4f %.5f\n",t,worst*1e3,stretch*100);for(int i=0;i<N;i++){float a[3]={p[i].x,p[i].y,p[i].z};fwrite(a,4,3,fo);}}
  if(st==steps)break;
  double grow=t<1?t:1;for(int i=0;i<N;i++)if(i%10==5)rad[i]=R+(RB-R)*grow;
  double s=prog((t+h-lag)/T);
  if(st%4==0)build();
  for(int i=0;i<N;i++){v[i]=mul(v[i],1-damp*h);q[i]=p[i];double sp=sqrt(dot(v[i],v[i]));if(sp>4)v[i]=mul(v[i],4/sp);p[i]=add(p[i],mul(v[i],h));}
  p[li]=add(l0,mul(sub(l1,l0),s));p[ri]=add(r0,mul(sub(r1,r0),s));
  if(T2>0){double x_=(t+h-lag-T-hold)/T2;double u=smooth(x_);                          // the ends slow as the loops close
   p[li]=add(p[li],mul(dl,u));p[ri]=add(p[ri],mul(dr,u));}
  mind=1;
  int tight=T2>0&&t>lag+T+hold;int iters=tight?(16):4;
  for(int it=0;it<iters;it++){
   for(int i=1;i<N-1;i++){V m=sub(mul(add(p[i-1],p[i+1]),.5),p[i]);m=mul(m,0.08*.5*(it<4?1:0));p[i]=add(p[i],mul(m,w[i]));p[i-1]=sub(p[i-1],mul(m,.5*w[i-1]));p[i+1]=sub(p[i+1],mul(m,.5*w[i+1]));}
   for(int n_=0;n_<np;n_++){int n=n_;int i=pairs[n][0],j=pairs[n][1];double s_,t_;V d;double l=segd(p[i],p[i+1],p[j],p[j+1],&s_,&t_,&d);if(l<mind)mind=l;
     double D=rad[i]*(1-s_)+rad[i+1]*s_+rad[j]*(1-t_)+rad[j+1]*t_;
     if(l<D&&l>1e-9){V g=mul(d,1/l);double a0=(1-s_),a1=s_,b0=(1-t_),b1=t_,W=a0*a0*w[i]+a1*a1*w[i+1]+b0*b0*w[j]+b1*b1*w[j+1];if(W<1e-9)continue;double la=(D-l)/W;
      p[i]=add(p[i],mul(g,la*a0*w[i]));p[i+1]=add(p[i+1],mul(g,la*a1*w[i+1]));p[j]=sub(p[j],mul(g,la*b0*w[j]));p[j+1]=sub(p[j+1],mul(g,la*b1*w[j+1]));
      V r=sub(add(mul(sub(p[i],q[i]),a0),mul(sub(p[i+1],q[i+1]),a1)),add(mul(sub(p[j],q[j]),b0),mul(sub(p[j+1],q[j+1]),b1)));V tt=sub(r,mul(g,dot(r,g)));double tl=sqrt(dot(tt,tt));
      if(tl>1e-12){double mx=0.3*(D-l);double k=(tl<mx?1:mx/tl)/W;tt=mul(tt,k);
       p[i]=sub(p[i],mul(tt,a0*w[i]));p[i+1]=sub(p[i+1],mul(tt,a1*w[i+1]));p[j]=add(p[j],mul(tt,b0*w[j]));p[j+1]=add(p[j+1],mul(tt,b1*w[j+1]));}}}
   lengths();}
  lengths();
  if(tight){double b=PB*smooth((t-(lag+T+hold)-C0)/CR);    // damping on the whole step, contact pushes included
    for(int i=1;i<N-1;i++)p[i]=add(q[i],mul(sub(p[i],q[i]),1-b));}
  if(tight){mind=1;for(int n=0;n<np;n++){int i=pairs[n][0],j=pairs[n][1];double s_,t_;V d;double l=segd(p[i],p[i+1],p[j],p[j+1],&s_,&t_,&d);if(l<mind)mind=l;}}   // gap measured on the positions that are kept
  maxmove=0;for(int i=0;i<N;i++){V d=sub(p[i],q[i]);double l=sqrt(dot(d,d));if(l>maxmove)maxmove=l;v[i]=mul(d,1/h);}
  if(tight){double k=.5;static V u[N];    // the wire's own damping: neighbours move together
    for(int i=1;i<N-1;i++)u[i]=add(v[i],mul(sub(mul(add(v[i-1],v[i+1]),.5),v[i]),k));for(int i=1;i<N-1;i++)v[i]=u[i];}
  for(int i=0;i<N-1;i++){V d=sub(p[i+1],p[i]);double e=fabs(sqrt(dot(d,d))/L0-1);if(e>stretch)stretch=e;}
  if(mind-2*maxmove<worst){worst=mind-2*maxmove;worstfr=t;wm=maxmove;wd=mind;}}
 if(fs)fclose(fs);fclose(fo);printf("worstMargin=%.3fmm at %.2fs  maxStretch=%.3f%%  lastMove=%.4fmm (at worst: gap %.3fmm move %.3fmm)\n",worst*1e3,worstfr,stretch*100,maxmove*1e3,wd*1e3,wm*1e3);
}
