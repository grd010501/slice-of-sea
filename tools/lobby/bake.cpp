// 로비의 빛을 미리 계산한다. 낮빛(하늘과 해)과 등빛을 따로 담아 게임에서 섞는다.
// g++ -O3 -march=native -pthread bake.cpp -o bake && ./bake plan.bin out 256 4
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <thread>
#include <atomic>
#include <algorithm>
#include <cstring>
#include <cstdint>
using namespace std;
struct V { float x=0,y=0,z=0; };
static V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};} static V operator-(V a,V b){return{a.x-b.x,a.y-b.y,a.z-b.z};}
static V operator*(V a,float k){return{a.x*k,a.y*k,a.z*k};} static V operator*(V a,V b){return{a.x*b.x,a.y*b.y,a.z*b.z};}
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static float len(V a){return sqrtf(dot(a,a));} static V norm(V a){return a*(1/max(len(a),1e-12f));}
static V load(const float*f){return{f[0],f[1],f[2]};}
struct Tri { V a,e1,e2,n; int kind; float r[6]; V alb; bool two; };
struct Node { V lo,hi; int left,count; };
struct Two { V day,warm; };
static Two operator+(Two a,Two b){return{a.day+b.day,a.warm+b.warm};} static Two operator*(Two a,float k){return{a.day*k,a.warm*k};}
vector<Tri> T; vector<Node> N; vector<int> I;
static float ax(const V&v,int k){return k==0?v.x:k==1?v.y:v.z;}
static void grow(V&lo,V&hi,V p){lo={min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z)};hi={max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z)};}
static float area(V lo,V hi){V d=hi-lo;return d.x<0?0:d.x*d.y+d.y*d.z+d.z*d.x;}
vector<V> C;
void build(int id,int from,int count){
  V lo{1e9,1e9,1e9},hi{-1e9,-1e9,-1e9},cl=lo,ch=hi;
  for(int i=from;i<from+count;i++){Tri&t=T[I[i]];grow(lo,hi,t.a);grow(lo,hi,t.a+t.e1);grow(lo,hi,t.a+t.e2);grow(cl,ch,C[I[i]]);}
  N[id].lo=lo;N[id].hi=hi;
  float best=area(lo,hi)*count;int ba=-1,bs=0;const int K=16;
  if(count>4) for(int a=0;a<3;a++){float o=ax(cl,a),w=ax(ch,a)-o;if(w<1e-6)continue;
    V bl[K],bh[K];int bc[K]={};for(int k=0;k<K;k++){bl[k]={1e9,1e9,1e9};bh[k]={-1e9,-1e9,-1e9};}
    for(int i=from;i<from+count;i++){int k=min(K-1,int((ax(C[I[i]],a)-o)/w*K));Tri&t=T[I[i]];bc[k]++;grow(bl[k],bh[k],t.a);grow(bl[k],bh[k],t.a+t.e1);grow(bl[k],bh[k],t.a+t.e2);}
    float ra[K];int rc[K];V l{1e9,1e9,1e9},h{-1e9,-1e9,-1e9};int c=0;
    for(int k=K-1;k>0;k--){if(bc[k]){grow(l,h,bl[k]);grow(l,h,bh[k]);}c+=bc[k];ra[k]=area(l,h);rc[k]=c;}
    l={1e9,1e9,1e9};h={-1e9,-1e9,-1e9};c=0;
    for(int k=0;k<K-1;k++){if(bc[k]){grow(l,h,bl[k]);grow(l,h,bh[k]);}c+=bc[k];if(!c||!rc[k+1])continue;float s=area(l,h)*c+ra[k+1]*rc[k+1]+area(lo,hi)*0.7f;if(s<best){best=s;ba=a;bs=k;}}
  }
  if(ba<0){N[id].left=from;N[id].count=count;return;}
  float o=ax(cl,ba),w=ax(ch,ba)-o;int m=partition(I.begin()+from,I.begin()+from+count,[&](int i){return min(K-1,int((ax(C[i],ba)-o)/w*K))<=bs;})-I.begin();
  int l=N.size();N.push_back({});N.push_back({});N[id].left=l;N[id].count=0;build(l,from,m-from);build(l+1,m,from+count-m);
}
struct Hit{float t,u,v;int id;};
static inline float slab(const Node&n,V o,V inv,float far){float a=(n.lo.x-o.x)*inv.x,b=(n.hi.x-o.x)*inv.x,t0=min(a,b),t1=max(a,b);a=(n.lo.y-o.y)*inv.y;b=(n.hi.y-o.y)*inv.y;t0=max(t0,min(a,b));t1=min(t1,max(a,b));a=(n.lo.z-o.z)*inv.z;b=(n.hi.z-o.z)*inv.z;t0=max(t0,min(a,b));t1=min(t1,max(a,b));return t1>=max(t0,0.f)&&t0<far?t0:1e30f;}
bool cast(V o,V d,float far,Hit&h,bool any){
  V inv{1/(fabsf(d.x)<1e-9f?1e-9f:d.x),1/(fabsf(d.y)<1e-9f?1e-9f:d.y),1/(fabsf(d.z)<1e-9f?1e-9f:d.z)};
  int st[64],s=0,n=0;h.t=far;h.id=-1;if(slab(N[0],o,inv,far)>1e29f)return false;
  for(;;){const Node&q=N[n];
    if(q.count){for(int i=q.left;i<q.left+q.count;i++){const Tri&t=T[I[i]];V p=cross(d,t.e2);float det=dot(t.e1,p);if(fabsf(det)<1e-12f)continue;float k=1/det;V s1=o-t.a;float u=dot(s1,p)*k;if(u<0||u>1)continue;V q1=cross(s1,t.e1);float v=dot(d,q1)*k;if(v<0||u+v>1)continue;float w=dot(t.e2,q1)*k;if(w>1e-4f&&w<h.t){h={w,u,v,I[i]};if(any)return true;}}
      if(!s)break;n=st[--s];continue;}
    float a=slab(N[q.left],o,inv,h.t),b=slab(N[q.left+1],o,inv,h.t);int l=q.left,r=l+1;if(b<a){swap(a,b);swap(l,r);}
    if(a>1e29f){if(!s)break;n=st[--s];}else{if(b<1e29f)st[s++]=r;n=l;}
  }
  return h.id>=0;
}
struct R{uint64_t s;float operator()(){s^=s<<13;s^=s>>7;s^=s<<17;return (s>>40)/16777216.f;}};
const int S=1024; const float PI=3.14159265f;
struct Spot0{V p,n;int kind;/*0 칸 1 물건 2 바깥물건 3 잎 4 바깥잎 5 바깥칸*/int x,y;};
vector<Spot0> P; vector<Two> E,Prev; vector<int> at; vector<char> bad; vector<float> L; int nl,pointBase;
const V SUN=norm({-0.8f,0.50f,-0.16f}); const V SUNC{5.2f,4.1f,2.75f};
static V sky(V d){float t=d.y>0?powf(d.y,0.55f):0;if(d.y<0)return V{0.62f,0.66f,0.6f}*(1.0f+0.5f*d.y);V a{2.5f,2.35f,2.1f},b{1.0f,1.45f,2.1f};return a*(1-t)+b*t;}
static Two fetch(const Tri&t,float u,float v){float w=1-u-v;
  if(!t.kind){int x=min(S-1,max(0,int((t.r[0]*w+t.r[2]*u+t.r[4]*v)*S))),y=min(S-1,max(0,int((t.r[1]*w+t.r[3]*u+t.r[5]*v)*S)));int k=at[y*S+x];return k<0?Two{}:Prev[k];}
  return Prev[pointBase+int(t.r[0])]*w+Prev[pointBase+int(t.r[2])]*u+Prev[pointBase+int(t.r[4])]*v;}
static void frame(V n,V&a,V&b){a=norm(fabsf(n.y)<0.9f?cross({0,1,0},n):cross({1,0,0},n));b=cross(n,a);}
Two direct(V p,V n,bool leaf,R&r){Two e;Hit h;V a,b;
  auto face=[&](V d){float c=dot(d,n);return leaf?0.35f+0.3f*fabsf(c):c;};
  {frame(SUN,a,b);for(int i=0;i<8;i++){float q=sqrtf((i+r())/8)*0.03f,f=r()*2*PI;V d=norm(SUN+a*(q*cosf(f))+b*(q*sinf(f)));float c=face(d);if(c<=0)continue;if(!cast(p,d,1e9,h,true))e.day=e.day+SUNC*(c/8);}}
  for(int i=0;i<nl;i++){const float*l=&L[i*15];
    if(l[0]==0){V u=load(l+1),v=load(l+4),dir=norm(load(l+7)),c=load(l+10);float m=len(v-u);V mid=(u+v)*0.5f;float far=max(0.05f,len(mid-p)-m/2);if(m/(far*far)*max(c.x,c.y)<0.0025f)continue;int k=max(3,min(24,int(m/far*5)));
      for(int j=0;j<k;j++){V q=u+(v-u)*((j+r())/k);V d=q-p;float D=len(d);d=d*(1/D);float cr=face(d),cs=dot(dir,d*-1);if(cr<=0)continue;float g=max(0.f,0.12f+0.88f*cs);if(g<=0)continue;float w=g*cr/(D*D+0.0004f)*m/k;if(!cast(p,d,D-0.012f,h,true))e.warm=e.warm+c*(w*0.32f);}}
    else if(l[0]==1){V o=load(l+1),dir=load(l+4),c=load(l+10);V d=o-p;float D=len(d);d=d*(1/D);float cs=dot(dir,d*-1);if(cs<l[8])continue;float w=min(1.f,(cs-l[8])/(l[7]-l[8]));w=w*w*(3-2*w);if(face(d)<=0)continue;frame(dir,a,b);
      for(int j=0;j<6;j++){float q=sqrtf((j+r())/6)*l[9],f=r()*2*PI;V s=o+a*(q*cosf(f))+b*(q*sinf(f));V e1=s-p;float D1=len(e1);e1=e1*(1/D1);float cr=face(e1);if(cr>0&&!cast(p,e1,D1-0.02f,h,true))e.warm=e.warm+c*(w*cr/(D1*D1)/6);}}
    else{V o=load(l+1),c=load(l+10);float D0=len(o-p);if(max(c.x,c.y)/(D0*D0+0.01f)<0.003f)continue;for(int j=0;j<10;j++){float z=1-2*(j+r())/10,f=r()*2*PI,q=sqrtf(1-z*z);V s=o+V{q*cosf(f),z,q*sinf(f)}*l[4];V d=s-p;float D=len(d);if(D<0.01f)continue;d=d*(1/D);float cr=face(d);if(cr>0&&!cast(p,d,D-0.01f,h,true))e.warm=e.warm+c*(cr/(D*D+0.003f)/10);}}
  }
  return e;}
int main(int c,char**v){
  FILE*f=fopen(v[1],"rb");float hd[4];if(fread(hd,4,4,f)!=4)return 1;int nt=hd[0],nx=hd[1],np=hd[2];nl=hd[3];
  vector<float> a(size_t(nt)*20),b(size_t(nx)*9),p(size_t(np)*7);L.resize(nl*15);if(fread(a.data(),4,a.size(),f)!=a.size()||fread(b.data(),4,b.size(),f)!=b.size()||fread(p.data(),4,p.size(),f)!=p.size()||fread(L.data(),4,L.size(),f)!=L.size())return 2;fclose(f);
  T.resize(nt);C.resize(nt);I.resize(nt);for(int i=0;i<nt;i++){float*q=&a[i*20];Tri&t=T[i];t.a=load(q);t.e1=load(q+3)-t.a;t.e2=load(q+6)-t.a;t.n=norm(cross(t.e1,t.e2));t.kind=q[9];memcpy(t.r,q+10,24);t.alb=load(q+16);t.two=q[19]>0;C[i]=t.a+(t.e1+t.e2)*(1/3.f);I[i]=i;}
  N.reserve(nt*2);N.push_back({});build(0,0,nt);
  at.assign(S*S,-1);for(int i=0;i<nx;i++){float*q=&b[i*9];int x=q[0],y=q[1];at[y*S+x]=P.size();P.push_back({load(q+2),norm(load(q+5)),q[8]>0?5:0,x,y});}
  pointBase=P.size();for(int i=0;i<np;i++){float*q=&p[i*7];int k=q[6];P.push_back({load(q),norm(load(q+3)),k==0?1:k==2?2:k==1?3:4,0,0});}
  int rays=atoi(v[3]),bounces=atoi(v[4]),n=P.size();E.assign(n,{});Prev.assign(n,{});bad.assign(n,0);vector<Two> D(n);
  auto run=[&](auto fn){atomic<int> k{0};vector<thread> w;for(int t=0;t<4;t++)w.emplace_back([&]{for(;;){int i=k.fetch_add(256);if(i>=n)break;for(int j=i;j<min(n,i+256);j++)fn(j);}});for(auto&t:w)t.join();};
  run([&](int i){R r{uint64_t(i)*2654435761u+88172645463325252ull};for(int k=0;k<8;k++)r();Spot0&s=P[i];bool leaf=s.kind>=3&&s.kind<=4;int m=s.kind==0?2:4;Two e;for(int k=0;k<m;k++)e=e+direct(s.p+s.n*(leaf?0.004f:0.003f),s.n,leaf,r)*(1.f/m);D[i]=e;});
  fprintf(stderr,"직접 빛 끝\n");
  for(int g=0;g<bounces;g++){Prev=E;for(int i=0;i<n;i++)Prev[i]=Prev[i]+D[i];
    int m=g==bounces-1?rays:max(32,rays/3);
    run([&](int i){R r{uint64_t(i+g*7919)*2654435761u+1181783497276652981ull};for(int k=0;k<8;k++)r();Spot0&s=P[i];bool leaf=s.kind==3||s.kind==4;int mm=s.kind==1?m*3:m;V a,b;frame(s.n,a,b);float r1=r(),r2=r();Two e;int back=0;
      for(int k=0;k<mm;k++){float u=fmodf(r1+k*0.7548776662f,1.f),w=fmodf(r2+k*0.5698402910f,1.f),q,z,ph=2*PI*w;V d;if(leaf){z=1-2*u;q=sqrtf(max(0.f,1-z*z));d={q*cosf(ph),z,q*sinf(ph)};}else{q=sqrtf(u);z=sqrtf(max(0.f,1-u));d=a*(q*cosf(ph))+b*(q*sinf(ph))+s.n*z;}
        Hit h;if(!cast(s.p+s.n*0.002f+d*0.001f,d,1e9,h,false)){e.day=e.day+sky(d);continue;}
        const Tri&t=T[h.id];if(!t.two&&dot(t.n,d)>0){back++;continue;}Two o=fetch(t,h.u,h.v);e.day=e.day+o.day*t.alb;e.warm=e.warm+o.warm*t.alb;}
      E[i]=e*(1.f/mm);if(back>mm*0.35f)bad[i]=1;else bad[i]=0;});
    fprintf(stderr,"되비침 %d\n",g+1);}
  // 고르게: 간접빛만 이웃과 섞는다. 물건 속에 묻힌 칸은 이웃에서 채운다
  vector<Two> M(S*S);vector<char> ok(S*S,0);
  for(int i=0;i<nx;i++){Spot0&s=P[i];if(bad[i])continue;Two e;float w=0;for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){int X=s.x+x,Y=s.y+y;if(X<0||Y<0||X>=S||Y>=S)continue;int k=at[Y*S+X];if(k<0||bad[k]||dot(P[k].n,s.n)<0.9f||len(P[k].p-s.p)>0.4f)continue;float q=expf(-(x*x+y*y)/5.f);e=e+E[k]*q;w+=q;}
    Two d;float wd=0;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){int X=s.x+x,Y=s.y+y;if(X<0||Y<0||X>=S||Y>=S)continue;int k=at[Y*S+X];if(k<0||bad[k]||dot(P[k].n,s.n)<0.9f)continue;float q=expf(-(x*x+y*y)/0.9f);d=d+D[k]*q;wd+=q;}
    M[s.y*S+s.x]=e*(1/w)+d*(1/wd);ok[s.y*S+s.x]=1;}
  for(int k=0;k<14;k++){auto M2=M;auto o2=ok;for(int y=0;y<S;y++)for(int x=0;x<S;x++){if(ok[y*S+x])continue;Two e;int m=0;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){int X=x+i,Y=y+j;if(X<0||Y<0||X>=S||Y>=S||!ok[Y*S+X])continue;e=e+M[Y*S+X];m++;}if(m){M2[y*S+x]=e*(1.f/m);o2[y*S+x]=1;}}M=M2;ok=o2;}
  const float TOP=3;auto enc=[&](float q){return (unsigned char)(min(1.f,powf(max(q,0.f)/TOP,1/2.4f))*255+0.5f);};
  vector<float> gain(S*S,1);for(int i=0;i<nx;i++)if(P[i].kind==5)for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){int X=P[i].x+x,Y=P[i].y+y;if(X>=0&&Y>=0&&X<S&&Y<S)gain[Y*S+X]=1/8.f;}
  for(int k=0;k<2;k++){char nm[300];snprintf(nm,300,"%s-%s.ppm",v[2],k?"warm":"day");FILE*o=fopen(nm,"wb");fprintf(o,"P6\n%d %d\n255\n",S,S);vector<unsigned char> z;for(int i=0;i<S*S;i++){V q=(k?M[i].warm:M[i].day)*gain[i];z.push_back(enc(q.x));z.push_back(enc(q.y));z.push_back(enc(q.z));}fwrite(z.data(),1,z.size(),o);fclose(o);}
  char nm[300];snprintf(nm,300,"%s-points.bin",v[2]);FILE*o=fopen(nm,"wb");vector<unsigned char> z;for(int i=pointBase;i<n;i++){Two e=(E[i]+D[i])*((P[i].kind==2||P[i].kind==4)?1/8.f:1.f);for(V q:{e.day,e.warm}){z.push_back(enc(q.x));z.push_back(enc(q.y));z.push_back(enc(q.z));}}fwrite(z.data(),1,z.size(),o);fclose(o);
  double sd=0,sw=0;int cnt=0;for(int i=0;i<nx;i++)if(!P[i].kind&&!bad[i]){sd+=(E[i].day.y+D[i].day.y);sw+=(E[i].warm.y+D[i].warm.y);cnt++;}fprintf(stderr,"평균 낮 %.3f 등 %.3f\n",sd/cnt,sw/cnt);
}
