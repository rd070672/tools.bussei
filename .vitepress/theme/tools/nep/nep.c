// NEP89 energy, analytical gradients and scalar virial. Units: eV, angstrom.
// Independent evaluator for the 5-element projection of the 20250409 model.
#define MAX 65536
#define NEIGH 512
#define PI 3.141592653589793
extern double cos(double),sin(double),exp(double),tanh(double),pow(double,double);
#define sqrt __builtin_sqrt
#define floor __builtin_floor
#define roundeven __builtin_nearbyint
static double data[17086],r[3*MAX],f[3*MAX],u[MAX],trace;
static int type[MAX],link[MAX],head[MAX];
static const int Z[]={13,14,28,29,32};
double* address(int field){
 switch(field){case 0:return data;case 1:return r;case 2:return f;case 3:return u;case 4:return (double*)type;default:return &trace;}
}
typedef struct {double val[5],der[5];} Radial;
typedef struct {int j;double d,x,y,z,dzbl;Radial g,h;} Bond;
static Bond bonds[NEIGH];
// Cosine envelope, Chebyshev T_k(2(1-r/rc)^2-1) and derivative.
static void radial(double d,double rc,const double* w,Radial* g){
 double t=d/rc,a=2*(1-t)*(1-t)-1,b=4*(t-1)/rc;
 double p=.25*(1+cos(PI*t)),q=-.25*PI/rc*sin(PI*t);
 double V[9]={1,a},D[9]={0,b};
 for(int i=2;i<9;i++){V[i]=2*a*V[i-1]-V[i-2];D[i]=2*(b*V[i-1]+a*D[i-1])-D[i-2];}
 for(int n=0;n<5;n++){
   double s=0,h=0;
   for(int k=0;k<9;k++){s+=w[9*n+k]*(1+V[k]);h+=w[9*n+k]*D[k];}
   g->val[n]=s*p;g->der[n]=q*s+p*h;
 }
}
static double repulsion(int i,int j,double d,double* deriv){
 double a=(pow(Z[i],.23)+pow(Z[j],.23))*2.134563;
 double C[]={.18175,.50986,.28022,.02817},B[]={3.1998,.94229,.4029,.20162};
 double p=0,q=0;
 for(int k=0;k<4;k++){double t=C[k]*exp(-a*d*B[k]);p+=t;q-=a*B[k]*t;}
 double v=d<=1?1:.5*(1+cos(PI*(d-1))),dv=d<=1?0:-.5*PI*sin(PI*(d-1));
 double factor=.5*14.399645*Z[i]*Z[j]/d;
 *deriv=factor*(v*(q-p/d)+dv*p);
 return factor*p*v;
}
// Unnormalized real surface harmonics l=1..4, differentiated in direction
// coordinates; a tangential projection later differentiates the unit vector.
static const int edge[]={0,3,8,15,24};
static const double norm[24]={
 .238732414637843,.238732414637843,.238732414637843,
 .099471839432435,1.193662073189216,1.193662073189216,.298415518297304,.298415518297304,
 .139260575205408,.208890862808112,.208890862808112,2.088908628081126,2.088908628081126,.348151438013522,.348151438013522,
 .011190581936149,.447623277445956,.447623277445956,.223811638722978,.223811638722978,3.13336294212169,3.13336294212169,.391670367765212,.391670367765212};
typedef struct {double h[24],x[24],y[24],z[24];} Angular;
static Angular harmonics[NEIGH];
static void spherical(double x,double y,double z,Angular* a){
 double t=z*z, re[]={1,x,x*x-y*y,x*(x*x-3*y*y),x*x*x*x-6*x*x*y*y+y*y*y*y},
 im[]={0,y,2*x*y,y*(3*x*x-y*y),4*x*y*(x*x-y*y)};
 double g[]={z,1,3*t-1,z,1,z*(5*t-3),5*t-1,z,1,35*t*t-30*t+3,z*(7*t-3),7*t-1,z,1};
 double dg[]={1,0,6*z,1,0,15*t-3,10*z,1,0,z*(140*t-60),21*t-3,14*z,1,0};
 int k=0,b=0;
 for(int l=1;l<=4;l++){
   a->h[k]=g[b];a->z[k]=dg[b++];a->x[k]=a->y[k]=0;k++;
   for(int m=1;m<=l;m++,b++){
     double dr=m*g[b]*re[m-1],di=m*g[b]*im[m-1];
     a->h[k]=g[b]*re[m];a->x[k]=dr;a->y[k]=-di;a->z[k++]=dg[b]*re[m];
     a->h[k]=g[b]*im[m];a->x[k]=di;a->y[k]=dr;a->z[k++]=dg[b]*im[m];
   }
 }
}
static double neural(int species,double* q,double* dq){
 const double* w=data+36+species*2960;
 double E=-data[35];
 for(int i=0;i<35;i++)q[i]*=data[i];
 for(int h=0;h<80;h++){
   double s=-w[2800+h];
   for(int i=0;i<35;i++)s+=q[i]*w[35*h+i];
   double y=tanh(s),p=w[2880+h];
   E+=p*y;p*=1-y*y;
   for(int i=0;i<35;i++)dq[i]+=p*w[35*h+i];
 }
 for(int i=0;i<35;i++)dq[i]*=data[i];
 return E;
}
static void atomic(int i,int nb){
 double q[35]={0},dq[35]={0},M[5][24]={0},G[5][24]={0};
 for(int b=0;b<nb;b++){
   Bond* t=bonds+b;
   const double* w=data+14836+90*(type[i]*5+type[t->j]);
   radial(t->d,6,w,&t->g);
   for(int k=0;k<5;k++)q[k]+=t->g.val[k];
   t->dzbl=0;
   if(t->d<2)u[i]+=repulsion(type[i],type[t->j],t->d,&t->dzbl);
   if(t->d>=5)continue;
   radial(t->d,5,w+45,&t->h);
   Angular* a=harmonics+b;spherical(t->x,t->y,t->z,a);
   for(int k=0;k<5;k++)for(int j=0;j<24;j++)M[k][j]+=t->h.val[k]*a->h[j];
 }
 const double A=-.007499480826664,B=-.134990654879954,C=.067495327439977,D=.404971964639861,H=-.809943929279723,J=.026596810706114;
 for(int k=0;k<5;k++){
   double* v=M[k];
   for(int l=0;l<4;l++)for(int j=edge[l];j<edge[l+1];j++)q[5+5*l+k]+=norm[j]*v[j]*v[j];
   double z=v[3],x=v[4],y=v[5],a=v[6],b=v[7],p=v[0]*v[0]+v[1]*v[1]+v[2]*v[2];
   q[25+k]=z*(A*z*z+B*(x*x+y*y)+C*(a*a+b*b))+D*a*(y*y-x*x)+H*b*x*y;
   q[30+k]=J*p*p;
 }
 u[i]+=neural(type[i],q,dq);
 for(int k=0;k<5;k++){
   double *v=M[k],*g=G[k];
   for(int l=0;l<4;l++)for(int j=edge[l];j<edge[l+1];j++)g[j]=dq[5+l*5+k]*2*norm[j]*v[j];
   double z=v[3],x=v[4],y=v[5],a=v[6],b=v[7],p=v[0]*v[0]+v[1]*v[1]+v[2]*v[2],w=dq[25+k];
   for(int j=0;j<3;j++)g[j]+=dq[30+k]*4*J*p*v[j];
   g[3]+=w*(3*A*z*z+B*(x*x+y*y)+C*(a*a+b*b));
   g[4]+=w*(2*B*z*x-2*D*a*x+H*b*y);g[5]+=w*(2*B*z*y+2*D*a*y+H*b*x);
   g[6]+=w*(2*C*z*a+D*(y*y-x*x));g[7]+=w*(2*C*z*b+H*x*y);
 }
 for(int b=0;b<nb;b++){
   Bond* t=bonds+b;double dr=t->dzbl,X=0,Y=0,W=0;
   for(int k=0;k<5;k++)dr+=dq[k]*t->g.der[k];
   if(t->d<5){
     Angular* a=harmonics+b;
     for(int j=0;j<24;j++){
       double h=0,v=0;
       for(int k=0;k<5;k++){h+=G[k][j]*t->h.val[k];v+=G[k][j]*t->h.der[k];}
       X+=a->x[j]*h;Y+=a->y[j]*h;W+=a->z[j]*h;dr+=v*a->h[j];
     }
   }
   trace-=dr*t->d;
   dr-=(X*t->x+Y*t->y+W*t->z)/t->d;
   X=X/t->d+dr*t->x;Y=Y/t->d+dr*t->y;W=W/t->d+dr*t->z;
   f[3*i]+=X;f[3*i+1]+=Y;f[3*i+2]+=W;
   f[3*t->j]-=X;f[3*t->j+1]-=Y;f[3*t->j+2]-=W;
 }
}

static int site(double x,double L,int bins){
 double v=x/L;
 int i=(int)((v-floor(v))*bins);
 return i>=bins?0:i;
}
int evaluate(int n,double a,double b,double c){
 if(n<1||n>MAX||a<=12||b<=12||c<=12)return 1;
 int nx=a/6,ny=b/6,nz=c/6;
 while(nx*ny*nz>MAX){if(nx>=ny&&nx>=nz)nx--;else if(ny>=nz)ny--;else nz--;}
 for(int i=0;i<nx*ny*nz;i++)head[i]=-1;
 for(int i=0;i<n;i++){
   if(type[i]<0||type[i]>4)return 1;
   int j=site(r[3*i],a,nx)+nx*(site(r[3*i+1],b,ny)+ny*site(r[3*i+2],c,nz));
   link[i]=head[j];head[j]=i;
   u[i]=0;f[3*i]=f[3*i+1]=f[3*i+2]=0;
 }
 trace=0;
 for(int i=0;i<n;i++){
   double *p=r+3*i;
   int x=site(p[0],a,nx),y=site(p[1],b,ny),z=site(p[2],c,nz),nb=0;
   for(int l=(nx==2?0:-1);l<=1;l++)for(int m=(ny==2?0:-1);m<=1;m++)for(int o=(nz==2?0:-1);o<=1;o++){
     int h=(x+l+nx)%nx+nx*((y+m+ny)%ny+ny*((z+o+nz)%nz));
     for(int j=head[h];j>=0;j=link[j]){
       if(j==i)continue;
       double X=r[3*j]-p[0],Y=r[3*j+1]-p[1],Zc=r[3*j+2]-p[2];
       X-=a*roundeven(X/a);Y-=b*roundeven(Y/b);Zc-=c*roundeven(Zc/c);
       double d=X*X+Y*Y+Zc*Zc;
       if(d>=36)continue;
       if(nb==NEIGH||d<1e-12)return 2;
       d=sqrt(d);
       bonds[nb++]=(Bond){.j=j,.d=d,.x=X/d,.y=Y/d,.z=Zc/d};
     }
   }
   atomic(i,nb);
 }
 return 0;
}
