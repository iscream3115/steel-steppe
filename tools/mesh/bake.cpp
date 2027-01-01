// 고해상도 모델 → 게임용 모델: 부품 나누기, 삼각형 줄이기(QEM), 새 UV, 색·법선·AO 굽기
// 사용: bake src.raw tex.rgb texSize parts.txt out 삼각형수 텍스처크기
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <queue>
#include <algorithm>
#include <thread>
#include <atomic>
#include <string>
#include <map>
#include <cstdint>
#include <array>
#include <chrono>
using namespace std;
struct V { double x=0,y=0,z=0; V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};} V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};} V operator*(double k)const{return{x*k,y*k,z*k};} };
static double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};} static double len(V a){return sqrt(dot(a,a));} static V nrm(V a){double l=len(a);return l>1e-20?a*(1/l):V{0,1,0};}
static auto T0=chrono::steady_clock::now(); static void say(const char*s,double v=0){printf("%6.1fs %s %.0f\n",chrono::duration<double>(chrono::steady_clock::now()-T0).count(),s,v);fflush(stdout);}
template<class F> void par(int n,F f){int k=max(1,(int)thread::hardware_concurrency()-3);atomic<int> i{0};vector<thread> t;int step=max(1,n/(k*24));for(int j=0;j<k;j++)t.emplace_back([&]{for(;;){int a=i.fetch_add(step);if(a>=n)return;for(int b=a;b<min(n,a+step);b++)f(b);}});for(auto&x:t)x.join();}
struct Tri{int v[3];};
// ---- 부품 규칙: parts.txt
struct Cfg{ double sx,sy,sz,cx,cy,cz; double turY,turX; double gunX,gunR,gunY,gunZ,gunTip,gunK; double tz0,tz1; vector<array<double,3>> wh; double band; double tTop,hz,hw,hl,top=1e9,bot=-1e9,t2Y=1e9,t2X=1e9,wz=0,rY=1e9,rx=0,rz=0,rR=0,yl=0,yk=0,out=0,sag=0; vector<array<double,3>> hub; double a0=-1,a1=-1,ty=0,tb=0,ri=-1,rk=0,gd=1,tw=-1,tz=0,tr=0,gr=1,gw=1,r0=1,r1=0,wl=0,rj=-1,rl=0; int fg=0; double lx=-1e9,ly=0,lz=0; vector<array<double,7>> box; } C; // t2: 포탑 앞쪽의 더 낮은 경계, r: 포탑 링(이 원 안쪽 위는 포탑), wz: 바퀴가 시작되는 z(더 안쪽은 차체 벽)
static double beltDist(double x,double y){ // 바퀴들을 감싼 볼록 외곽까지의 거리(밖이 +)
  double best=-1e9; for(int i=0;i<360;i++){double a=i*3.14159265/180,c=cos(a),s=sin(a),h=-1e9;for(auto&w:C.wh)h=max(h,w[0]*c+w[1]*s+w[2]);best=max(best,x*c+y*s-h);} return best;}
// 작은 보기륜과 윗지지륜이 있는 차량(rollers): 바퀴 반지름 안쪽은 바퀴, 외곽선 근처는 궤도. hub: 바퀴 안에서 돌지 않는 축 받침, teeth: 외곽선 안쪽으로 나온 기동륜 이빨
static int label2(V p,V n,double z,double b){ if(C.a1>C.a0&&(z<C.a0||z>C.a1))for(int i=1;i<(int)C.wh.size()-1;i++){auto&w=C.wh[i];if(p.y<w[1]+w[2]+.02&&p.y>w[1]-w[2]*.5&&hypot(p.x-w[0],p.y-w[1])<w[2]+.012)return 0;} // arm: 이 z 범위 밖에서 바퀴를 잡는 받침팔은 돌지 않는다
  if(C.r1>C.r0&&b>-C.sag&&b<C.out)for(int i=1;i<(int)C.wh.size()-1;i++){auto&w=C.wh[i];double h=hypot(p.x-w[0],p.y-w[1]);if(w[2]>.2&&h<w[2]+.012&&h>w[2]*.5&&(z<C.r0||z>C.r1||C.tb!=0&&z>C.r1-.03&&n.z*(p.z>0?1:-1)<-.3||z<C.r0+.02&&h>w[2]*.87))return 3;} // 보기륜 두께 밖으로 나온 궤도 이빨(tyre2가 있으면 바퀴 쪽을 보는 이빨 안쪽 면도)
  if(C.ri>=0&&z>=C.wz){auto&w=C.wh[(int)C.ri];double h=hypot(p.x-w[0],p.y-w[1]);if(h>w[2]*C.rk&&(h<w[2]-.012||h<w[2]+.012&&((p.x-w[0])*n.x+(p.y-w[1])*n.y)/h>-.2||h<C.tr&&b<-.012))return 0;} // rim: 이가 궤도에 묻혀 한쪽만 있는 기동륜은 테두리와 이를 고정한다
  if(C.rj>=0&&z>=C.wz){auto&w=C.wh[(int)C.rj];double h=hypot(p.x-w[0],p.y-w[1]);if(h>w[2]*C.rl&&(h<w[2]-.012||h<w[2]+.012&&((p.x-w[0])*n.x+(p.y-w[1])*n.y)/h>-.2))return 0;} // rim2: 고무 테두리가 궤도와 붙은 반대쪽 큰 바퀴(유도륜)
  if(C.ty>0&&z>=C.wz)for(int i=1;i<(int)C.wh.size()-1;i++){auto&w=C.wh[i];double h=hypot(p.x-w[0],p.y-w[1]);if(h>w[2]+.035||C.tb<0&&w[2]>.2)continue;double c=((p.x-w[0])*n.x+(p.y-w[1])*n.y)/(h+1e-9);if(h<w[2]*(C.tb>0&&w[2]>.2?C.tb:C.ty))return 4;if(h<w[2]-.012||c>.35||c>-.2&&h<w[2]+.012)return 0;} // tyre: 작은 바퀴의 고무 테두리는 궤도와 붙어 있어 돌리면 찢어진다. 둥글어서 멈춰 있어도 같아 보이므로 안쪽 원판만 돌린다. tyre2: 반지름 .2m 넘는 바퀴에 따로 쓰는 값(-1이면 그 바퀴는 고무까지 통째로 돌린다)
  int k=-1;double hk=0;for(int i=0;i<(int)C.wh.size();i++){auto&w=C.wh[i];double h=hypot(p.x-w[0],p.y-w[1]);if(h<w[2]+.012){double c=((p.x-w[0])*n.x+(p.y-w[1])*n.y)/(h+1e-9);if(h<w[2]-.012||c>.35||c>-.2&&h<w[2]+.004){k=i;hk=h;break;}}}
  if(k>=0){if(z<C.wz)return 0;for(auto&h:C.hub)if((int)h[0]==k&&z<h[1]&&hk<h[2])return 0;return 4;}
  if(C.tw>=0&&z>C.tz&&b<-.012&&hypot(p.x-C.wh[(int)C.tw][0],p.y-C.wh[(int)C.tw][1])<C.tr)return 4;
  if(b>-C.sag&&b<C.out||fabs(z-C.hz)<C.hw&&b>-C.hl&&b<C.out)return 3;return 0; }
static int label(V p,V n){ for(auto&b:C.box)if(p.x>b[1]&&p.x<b[2]&&p.y>b[3]&&p.y<b[4]&&fabs(p.z)>b[5]&&fabs(p.z)<b[6])return (int)b[0]; // box: 이 상자 안은 무조건 그 부품(0 차체, 1 포탑, 3 궤도, 4 바퀴)
  if(C.fg&&fabs(p.z)>C.wz)for(auto&w:C.wh)if(hypot(p.x-w[0],p.y-w[1])<w[2]+.012)return 4; // fieldgun: 화포. 0 받침, 1 좌우로 도는 윗부분(방패 포함), 2 포신, 3 다리(trail x y z: x보다 뒤, y보다 아래, |z|보다 밖), 4 바퀴
  if(p.y>C.turY&&p.x>C.turX||p.y>C.t2Y&&p.x>C.t2X||p.y>C.rY&&hypot(p.x-C.rx,p.z-C.rz)<C.rR){ if(p.x>C.gunX&&hypot(p.y-C.gunY,p.z-C.gunZ)<C.gunR) return 2; return 1; }
  if(C.fg)return p.x<C.lx&&p.y<C.ly&&fabs(p.z)>=C.lz?3:0;
  if(fabs(p.z)<C.wl&&n.z*(p.z>0?1:-1)>.5)return 0; // wall: 궤도 안쪽 끝이 차체 벽에 닿는 차량에서 이 z 안쪽의 바깥을 보는 면은 벽이다
  double z=fabs(p.z); if(z>C.tz0&&z<C.tz1&&p.y<C.tTop){double b=beltDist(p.x,p.y); if(C.out>0)return label2(p,n,z,b); if(z<C.wz&&p.y<C.top&&b<-.02)return 0;
    // 바퀴와 궤도가 맞닿은 곳: 바퀴 중심을 보는 면은 궤도, 바깥을 보는 면은 바퀴
    if(p.y<C.bot&&b>-.08&&b<.16)return 3;
    for(auto&w:C.wh){double h=hypot(p.x-w[0],p.y-w[1]);if(h<w[2]*.88||h>w[2]+.03||b<-.06&&p.y<w[1]+w[2]*.8)continue;double c=((p.x-w[0])*n.x+(p.y-w[1])*n.y)/h;if(c>.35&&h<w[2]+.012)return 4;if(c<-.2||h>w[2]+.004)return 3;if(h>w[2]*.93&&(z>C.hz+.2||z<C.hz-.185||fabs(p.y-w[1]-w[2])<.022))return 3;}
    if(p.y>C.top&&p.x>C.wh.front()[0]&&p.x<C.wh.back()[0]&&b>-.14)return 3; // 처진 윗궤도
    if(b>-C.band&&b<.16||fabs(z-C.hz)<C.hw&&b>-C.hl&&b<.16)return 3;for(auto&w:C.wh)if(hypot(p.x-w[0],p.y-w[1])<w[2]+.02)return 4;} return 0; }
// 바퀴 번호: 옆에서 겹쳐 보이는 바퀴는 z로 가른다(roadz: 이 z 범위에서는 보기륜이, 밖에서는 앞뒤 큰 바퀴가 먼저다)
static int wheelOf(V p){int n=(int)C.wh.size();auto in=[&](int i){return hypot(p.x-C.wh[i][0],p.y-C.wh[i][1])<C.wh[i][2]+.012;};if(C.r1>C.r0){double z=fabs(p.z);if(z>C.r0&&z<C.r1){for(int i=1;i<n-1;i++)if(in(i))return i;}else{if(in(0))return 0;if(in(n-1))return n-1;}}
  int b=0;double d=1e9;for(int i=0;i<n;i++){double q=hypot(p.x-C.wh[i][0],p.y-C.wh[i][1])-C.wh[i][2];if(q<d){d=q;b=i;}}return b;}
// ---- BVH
struct BVH{ struct N{float lo[3],hi[3];int a,n;}; vector<N> nd; vector<int> id; const vector<V>*P; const vector<Tri>*T; vector<float> tv;
  void build(const vector<V>&p,const vector<Tri>&t){P=&p;T=&t;int n=(int)t.size();id.resize(n);vector<array<float,3>> c(n);for(int i=0;i<n;i++){id[i]=i;V m=(p[t[i].v[0]]+p[t[i].v[1]]+p[t[i].v[2]])*(1/3.);c[i]={(float)m.x,(float)m.y,(float)m.z};}nd.reserve(n);nd.push_back({});rec(0,0,n,c);tv.resize(n*9);for(int i=0;i<n;i++)for(int k=0;k<3;k++){V q=p[t[id[i]].v[k]];tv[i*9+k*3]=(float)q.x;tv[i*9+k*3+1]=(float)q.y;tv[i*9+k*3+2]=(float)q.z;}}
  void rec(int k,int a,int n,vector<array<float,3>>&c){float lo[3]={1e9f,1e9f,1e9f},hi[3]={-1e9f,-1e9f,-1e9f},cl[3]={1e9f,1e9f,1e9f},ch[3]={-1e9f,-1e9f,-1e9f};for(int i=a;i<a+n;i++){for(int j=0;j<3;j++){V q=(*P)[(*T)[id[i]].v[j]];float w[3]={(float)q.x,(float)q.y,(float)q.z};for(int d=0;d<3;d++){lo[d]=min(lo[d],w[d]);hi[d]=max(hi[d],w[d]);}}for(int d=0;d<3;d++){cl[d]=min(cl[d],c[id[i]][d]);ch[d]=max(ch[d],c[id[i]][d]);}}
    for(int d=0;d<3;d++){nd[k].lo[d]=lo[d]-1e-5f;nd[k].hi[d]=hi[d]+1e-5f;} if(n<=4){nd[k].a=a;nd[k].n=n;return;} int d=0;for(int e=1;e<3;e++)if(ch[e]-cl[e]>ch[d]-cl[d])d=e;int m=a+n/2;nth_element(id.begin()+a,id.begin()+m,id.begin()+a+n,[&](int x,int y){return c[x][d]<c[y][d];});int l=(int)nd.size();nd.push_back({});nd.push_back({});nd[k].a=l;nd[k].n=0;rec(l,a,m-a,c);rec(l+1,m,a+n-m,c);}
  // any: 하나라도 맞으면 끝. 아니면 score가 가장 작은 교점
  template<class F> bool ray(V o,V d,double t0,double t1,F hit)const{float O[3]={(float)o.x,(float)o.y,(float)o.z},D[3]={(float)d.x,(float)d.y,(float)d.z},I[3];for(int i=0;i<3;i++)I[i]=1.f/(fabs(D[i])<1e-9f?(D[i]<0?-1e-9f:1e-9f):D[i]);int st[96],sp=0;st[sp++]=0;while(sp){const N&n=nd[st[--sp]];float a=(float)t0,b=(float)t1;for(int i=0;i<3;i++){float x=(n.lo[i]-O[i])*I[i],y=(n.hi[i]-O[i])*I[i];if(x>y)swap(x,y);a=max(a,x);b=min(b,y);}if(a>b)continue;if(!n.n){st[sp++]=n.a;st[sp++]=n.a+1;continue;}
      for(int i=n.a;i<n.a+n.n;i++){const float*q=&tv[i*9];float ex=q[3]-q[0],ey=q[4]-q[1],ez=q[5]-q[2],fx=q[6]-q[0],fy=q[7]-q[1],fz=q[8]-q[2],px=D[1]*fz-D[2]*fy,py=D[2]*fx-D[0]*fz,pz=D[0]*fy-D[1]*fx,det=ex*px+ey*py+ez*pz;if(fabs(det)<1e-14f)continue;float iv=1/det,sx=O[0]-q[0],sy=O[1]-q[1],sz=O[2]-q[2],u=(sx*px+sy*py+sz*pz)*iv;if(u<-1e-4f||u>1.0001f)continue;float qx=sy*ez-sz*ey,qy=sz*ex-sx*ez,qz=sx*ey-sy*ex,v=(D[0]*qx+D[1]*qy+D[2]*qz)*iv;if(v<-1e-4f||u+v>1.0001f)continue;float t=(fx*qx+fy*qy+fz*qz)*iv;if(t<t0||t>t1)continue;if(hit(id[i],t,u,v))return true;}}return false;}
};
// ---- QEM
struct Q{double a[10]={0};void pl(V n,double d,double w){double v[4]={n.x,n.y,n.z,d};int k=0;for(int i=0;i<4;i++)for(int j=i;j<4;j++)a[k++]+=w*v[i]*v[j];}void add(const Q&b){for(int i=0;i<10;i++)a[i]+=b.a[i];}
  double ev(V p)const{return a[0]*p.x*p.x+2*a[1]*p.x*p.y+2*a[2]*p.x*p.z+2*a[3]*p.x+a[4]*p.y*p.y+2*a[5]*p.y*p.z+2*a[6]*p.y+a[7]*p.z*p.z+2*a[8]*p.z+a[9];}
  bool opt(V&p)const{double A=a[0],B=a[1],c=a[2],D=a[4],E=a[5],F=a[7],d=A*(D*F-E*E)-B*(B*F-E*c)+c*(B*E-D*c),tr=A+D+F;if(fabs(d)<1e-7*tr*tr*tr)return false;double x=-a[3],y=-a[6],z=-a[8];p.x=(x*(D*F-E*E)-B*(y*F-E*z)+c*(y*E-D*z))/d;p.y=(A*(y*F-E*z)-x*(B*F-E*c)+c*(B*z-y*c))/d;p.z=(A*(D*z-y*E)-B*(B*z-y*c)+x*(B*E-D*c))/d;return true;}};
struct Dec{ vector<V>P;vector<Tri>T;vector<char>dead;vector<Q>q;vector<vector<int>>adj;vector<int>st;struct E{float c;int a,b,s;bool operator<(const E&o)const{return c>o.c;}};priority_queue<E>pq;int live=0;vector<float>wt;
  void init(){int n=(int)P.size();q.assign(n,Q());adj.assign(n,{});st.assign(n,0);dead.assign(T.size(),0);live=(int)T.size();for(int i=0;i<(int)T.size();i++)for(int k=0;k<3;k++)adj[T[i].v[k]].push_back(i);
    for(int i=0;i<(int)T.size();i++){V a=P[T[i].v[0]],b=P[T[i].v[1]],c=P[T[i].v[2]],m=cross(b-a,c-a);double l=len(m);if(l<1e-16)continue;V nn=m*(1/l);double w=l*.5*wt[i]+1e-9;for(int k=0;k<3;k++)q[T[i].v[k]].pl(nn,-dot(nn,a),w);
      for(int k=0;k<3;k++){int u=T[i].v[k],v=T[i].v[(k+1)%3],c2=0;for(int t:adj[u])if(has(t,v))c2++;if(c2==1){V e=P[v]-P[u];V bn=nrm(cross(e,nn));double L=dot(e,e)*30;q[u].pl(bn,-dot(bn,P[u]),L);q[v].pl(bn,-dot(bn,P[u]),L);}}}
    for(int i=0;i<n;i++)for(int t:adj[i])for(int k=0;k<3;k++){int v=T[t].v[k];if(v>i&&T[t].v[(k+2)%3]==i||v>i&&T[t].v[(k+1)%3]==i)push(i,v);} }
  bool has(int t,int v){return T[t].v[0]==v||T[t].v[1]==v||T[t].v[2]==v;}
  V best(int a,int b,double&c){Q s=q[a];s.add(q[b]);V m=(P[a]+P[b])*.5,o;double L=len(P[a]-P[b]);V r=m;c=max(0.,s.ev(m));double ca=max(0.,s.ev(P[a])),cb=max(0.,s.ev(P[b]));if(ca<c){c=ca;r=P[a];}if(cb<c){c=cb;r=P[b];}if(s.opt(o)&&len(o-m)<L*1.5){double x=max(0.,s.ev(o));if(x<=c){c=x;r=o;}}c+=L*L*2e-10;return r;}
  void push(int a,int b){double c;best(a,b,c);pq.push({(float)c,a,b,st[a]+st[b]});}
  void run(int target){vector<int>N;while(live>target&&!pq.empty()){E e=pq.top();pq.pop();int a=e.a,b=e.b;if(adj[a].empty()||adj[b].empty()||st[a]<0||st[b]<0||st[a]+st[b]!=e.s)continue;double c;V p=best(a,b,c);
      // 연결 조건과 뒤집힘
      int sh=0;for(int t:adj[a])if(!dead[t]&&has(t,b))sh++;if(!sh)continue;N.clear();for(int t:adj[a])if(!dead[t])for(int k=0;k<3;k++)if(T[t].v[k]!=a)N.push_back(T[t].v[k]);sort(N.begin(),N.end());N.erase(unique(N.begin(),N.end()),N.end());int cm=0;vector<int>M;for(int t:adj[b])if(!dead[t])for(int k=0;k<3;k++)if(T[t].v[k]!=b)M.push_back(T[t].v[k]);sort(M.begin(),M.end());M.erase(unique(M.begin(),M.end()),M.end());for(int x:M)if(binary_search(N.begin(),N.end(),x))cm++;if(cm>sh)continue;
      bool bad=false;for(int s=0;s<2&&!bad;s++){int o=s?b:a;for(int t:adj[o]){if(dead[t]||(has(t,a)&&has(t,b)))continue;V w[3],z[3];for(int k=0;k<3;k++){w[k]=P[T[t].v[k]];z[k]=T[t].v[k]==o?p:w[k];}V n0=cross(w[1]-w[0],w[2]-w[0]),n1=cross(z[1]-z[0],z[2]-z[0]);double l0=len(n0),l1=len(n1);if(l0<1e-14)continue;double mx=max(len(z[1]-z[0]),max(len(z[2]-z[1]),len(z[0]-z[2])));if(l1<mx*mx*.012&&l1<l0*.5||dot(n0,n1)<.25*l0*l1){bad=true;break;}}}if(bad)continue;
      P[a]=p;q[a].add(q[b]);for(int t:adj[b]){if(dead[t])continue;if(has(t,a)){dead[t]=1;live--;continue;}for(int k=0;k<3;k++)if(T[t].v[k]==b)T[t].v[k]=a;adj[a].push_back(t);}vector<int>().swap(adj[b]);st[b]=-1;auto&A=adj[a];A.erase(remove_if(A.begin(),A.end(),[&](int t){return dead[t];}),A.end());st[a]+=1;for(int x:M)if(x!=a&&x!=b)N.push_back(x);sort(N.begin(),N.end());N.erase(unique(N.begin(),N.end()),N.end());for(int x:N)if(x!=b&&x!=a&&st[x]>=0){push(a,x);}}
  }
};
int main(int c,char**v){
  FILE*f=fopen(v[1],"rb");unsigned nv,nt;fread(&nv,4,1,f);fread(&nt,4,1,f);vector<float>a(nv*3),uv(nt*6);vector<Tri>T(nt);fread(a.data(),4,a.size(),f);fread(T.data(),12,nt,f);fread(uv.data(),4,uv.size(),f);fclose(f);
  int ts=atoi(v[3]);vector<uint8_t>tx((size_t)ts*ts*3);f=fopen(v[2],"rb");fread(tx.data(),1,tx.size(),f);fclose(f);
  f=fopen(v[4],"r");char key[32];while(fscanf(f,"%31s",key)==1){string k=key;auto rd=[&](double&x){fscanf(f,"%lf",&x);};if(k=="scale"){rd(C.sx);rd(C.sy);rd(C.sz);}else if(k=="origin"){rd(C.cx);rd(C.cy);rd(C.cz);}else if(k=="turret"){rd(C.turY);rd(C.turX);}else if(k=="gun"){rd(C.gunX);rd(C.gunR);rd(C.gunY);rd(C.gunZ);rd(C.gunTip);rd(C.gunK);}else if(k=="track"){rd(C.tz0);rd(C.tz1);rd(C.band);rd(C.tTop);rd(C.hz);rd(C.hw);rd(C.hl);}else if(k=="turret2"){rd(C.t2Y);rd(C.t2X);}else if(k=="ring"){rd(C.rY);rd(C.rx);rd(C.rz);rd(C.rR);}else if(k=="ylow"){rd(C.yl);rd(C.yk);}else if(k=="rollers"){rd(C.out);rd(C.sag);}else if(k=="hub"){array<double,3>w;rd(w[0]);rd(w[1]);rd(w[2]);C.hub.push_back(w);}else if(k=="gunw"){rd(C.gw);}else if(k=="tyre"){rd(C.ty);}else if(k=="tyre2"){rd(C.tb);}else if(k=="rim"){rd(C.ri);rd(C.rk);}else if(k=="rim2"){rd(C.rj);rd(C.rl);}else if(k=="arm"){rd(C.a0);rd(C.a1);}else if(k=="roadz"){rd(C.r0);rd(C.r1);}else if(k=="box"){array<double,7>b;for(auto&x:b)rd(x);C.box.push_back(b);}else if(k=="gunr"){rd(C.gr);}else if(k=="gund"){rd(C.gd);}else if(k=="teeth"){rd(C.tw);rd(C.tz);rd(C.tr);}else if(k=="wz"){rd(C.wz);}else if(k=="fieldgun"){C.fg=1;}else if(k=="trail"){rd(C.lx);rd(C.ly);rd(C.lz);}else if(k=="wall"){rd(C.wl);}else if(k=="run"){rd(C.bot);rd(C.top);}else if(k=="wheel"){array<double,3>w;rd(w[0]);rd(w[1]);rd(w[2]);C.wh.push_back(w);}}fclose(f);
  string out=v[5];int target=atoi(v[6]),AT=atoi(v[7]);
  // 원본 축(-x 앞, z 위) → 게임 축(+x 앞, y 위, z 오른쪽), 미터
  vector<V>P(nv);for(unsigned i=0;i<nv;i++){double h=a[i*3+2]-C.cy;P[i]={(-a[i*3]-C.cx)*C.sx,C.yl>0?(h<C.yl?h*C.yk:C.yl*C.yk+(h-C.yl)*C.sy):h*C.sy,(a[i*3+1]-C.cz)*C.sz};} // ylow: 이 높이(원본 단위) 아래는 다른 세로 배율(바퀴를 둥글게 지킨다)
  vector<uint8_t>lb(nt);par(nt,[&](int i){V A=P[T[i].v[0]],B=P[T[i].v[1]],D=P[T[i].v[2]];lb[i]=(uint8_t)label((A+B+D)*(1/3.),nrm(cross(B-A,D-A)));});
  if((f=fopen((string(v[1])+".lab").c_str(),"rb"))){vector<uint8_t>q(nt,255);fread(q.data(),1,nt,f);fclose(f);for(unsigned i=0;i<nt;i++)if(q[i]!=255)lb[i]=q[i];}vector<uint8_t>wn(nt,0);for(unsigned i=0;i<nt;i++){wn[i]=lb[i]>>4;lb[i]&=15;} // 위 네 자리는 겹친 바퀴를 가르는 바퀴 번호 + 1. <src>.raw.lab: 삼각형마다 부품 번호가 미리 정해진 모델. 255는 규칙 파일대로(부품이 조각으로 떨어진 원본)
  // gund: 포신에 삼각형을 더 남기는 배율(제퇴기가 각져 보일 때)
  // gunr: 높이를 눌러 납작해진 포신을 세로로 되돌리는 배율
  // 포신 늘이기: 포구 쪽 0.35m는 그대로 옮기고 가운데만 늘인다
  {double x0=C.gunX,x1=C.gunTip-.35,k=C.gunK;vector<char>g(nv,0);for(unsigned i=0;i<nt;i++)if(lb[i]==2)for(int j=0;j<3;j++)g[T[i].v[j]]=1;for(unsigned i=0;i<nv;i++)if(g[i]&&P[i].x>x0){P[i].y=C.gunY+(P[i].y-C.gunY)*C.gr;P[i].z=C.gunZ+(P[i].z-C.gunZ)*C.gw;P[i].x+=min(1.,(P[i].x-x0)/(x1-x0))*k;}}
  vector<uint8_t>wi(nt,0);for(unsigned i=0;i<nt;i++)if(lb[i]==4)wi[i]=wn[i]?wn[i]-1:(uint8_t)wheelOf((P[T[i].v[0]]+P[T[i].v[1]]+P[T[i].v[2]])*(1/3.));
  int cnt[5]={0};for(auto l:lb)cnt[l]++;printf("labels hull %d turret %d gun %d track %d wheel %d\n",cnt[0],cnt[1],cnt[2],cnt[3],cnt[4]);
  vector<V>HN(nv);for(auto&t:T){V n=cross(P[t.v[1]]-P[t.v[0]],P[t.v[2]]-P[t.v[0]]);for(int k=0;k<3;k++)HN[t.v[k]]=HN[t.v[k]]+n;}for(auto&n:HN)n=nrm(n);
  BVH B;B.build(P,T);say("bvh");
  // 부품별 정점 분리 후 줄이기
  Dec D;{array<int,20>e0;e0.fill(-1);vector<array<int,20>>m(nv,e0);D.T=T;D.wt.resize(nt);for(unsigned i=0;i<nt;i++){for(int k=0;k<3;k++){int&x=m[T[i].v[k]][lb[i]+wi[i]];if(x<0){x=(int)D.P.size();D.P.push_back(P[T[i].v[k]]);}D.T[i].v[k]=x;}V p=P[T[i].v[0]];D.wt[i]=C.fg?(lb[i]==0||lb[i]==4?1.f:1.3f):lb[i]==3?.3f:lb[i]==4?.6f:lb[i]?(lb[i]==2?1.6f*(float)C.gd:1.6f):(fabs(p.z)<.9&&p.y<.45?.05f:p.y<.95?.6f:1.f);}}
  D.init();say("qem init",(double)D.pq.size());D.run(max(target*2,60000));say("qem pass1",D.live);
  // 밖에서 전혀 보이지 않는 면은 버린다. 차체는 포탑이 돌면 드러나는 곳도 남긴다
  {vector<int>al;for(int i=0;i<(int)D.T.size();i++)if(!D.dead[i])al.push_back(i);vector<char>hid(al.size(),0);par((int)al.size(),[&](int j){bool hl=lb[al[j]]!=0;Tri t=D.T[al[j]];V A=D.P[t.v[0]],b=D.P[t.v[1]],e=D.P[t.v[2]],n=nrm(cross(b-A,e-A));unsigned s=j*7919u+13;auto r=[&]{s=s*1664525u+1013904223u;return (s>>8)/16777216.;};for(int k=0;k<160;k++){double u=r(),w=r();if(u+w>1){u=1-u;w=1-w;}V o=A+(b-A)*u+(e-A)*w+n*.012;V d=nrm({r()*2-1,r()*2-1,r()*2-1});if(dot(d,n)<0)d=d*-1;if(o.y+d.y*8<-.3)continue;if(!B.ray(o,d,0,12,[&](int id,float,float,float){return hl||lb[id]!=1&&lb[id]!=2;}))return;}hid[j]=1;});int k=0;for(size_t j=0;j<al.size();j++)if(hid[j]){int t=al[j];D.dead[t]=1;D.live--;k++;for(int q=0;q<3;q++){auto&A=D.adj[D.T[t].v[q]];A.erase(remove(A.begin(),A.end(),t),A.end());}}say("hidden removed",k);}
  D.run(target);say("qem done",D.live);
  // 정리
  vector<V>LP;vector<Tri>LT;vector<uint8_t>LL,LW;{vector<int>m(D.P.size(),-1);for(size_t i=0;i<D.T.size();i++)if(!D.dead[i]){Tri t;for(int k=0;k<3;k++){int&x=m[D.T[i].v[k]];if(x<0){x=(int)LP.size();LP.push_back(D.P[D.T[i].v[k]]);}t.v[k]=x;}LT.push_back(t);LL.push_back(lb[i]);LW.push_back(wi[i]);}}
  int n=(int)LT.size();vector<V>FN(n);vector<double>FA(n);for(int i=0;i<n;i++){V m=cross(LP[LT[i].v[1]]-LP[LT[i].v[0]],LP[LT[i].v[2]]-LP[LT[i].v[0]]);FA[i]=len(m)*.5;FN[i]=nrm(m);}
  map<pair<int,int>,vector<int>>em;for(int i=0;i<n;i++)for(int k=0;k<3;k++){int x=LT[i].v[k],y=LT[i].v[(k+1)%3];em[{min(x,y),max(x,y)}].push_back(i);}vector<vector<int>>nb(n);for(auto&e:em)for(int x:e.second)for(int y:e.second)if(x!=y)nb[x].push_back(y);
  // 펼치기: 큰 면부터 법선이 비슷한 이웃으로 넓힌다
  vector<int>ch(n,-1),ord(n);for(int i=0;i<n;i++)ord[i]=i;sort(ord.begin(),ord.end(),[&](int x,int y){return FA[x]>FA[y];});vector<vector<int>>CH;vector<V>CN;
  for(int s:ord){if(ch[s]>=0)continue;int id=(int)CH.size();CH.push_back({});V sum=FN[s]*FA[s];priority_queue<pair<double,int>>q;q.push({1,s});while(!q.empty()){int t=q.top().second;q.pop();if(ch[t]>=0||LL[t]!=LL[s])continue;V ax=nrm(sum);if(dot(FN[t],ax)<.62||dot(FN[t],FN[s])<.5)continue;ch[t]=id;CH[id].push_back(t);sum=sum+FN[t]*FA[t];for(int u:nb[t])if(ch[u]<0)q.push({dot(FN[u],ax),u});}CN.push_back(nrm(sum));}
  // 부스러기 조각은 이웃 조각에 붙인다
  for(int pass=0;pass<3;pass++)for(size_t i=0;i<CH.size();i++){if(CH[i].empty()||CH[i].size()>3)continue;map<int,int>w;for(int t:CH[i])for(int u:nb[t])if(ch[u]!=(int)i&&LL[u]==LL[t])w[ch[u]]++;int b=-1,bw=0;for(auto&e:w){bool ok=true;for(int t:CH[i])if(dot(FN[t],CN[e.first])<.3)ok=false;if(ok&&e.second>bw){bw=e.second;b=e.first;}}if(b>=0){for(int t:CH[i]){ch[t]=b;CH[b].push_back(t);}CH[i].clear();}}
  struct Ct{int id;double w,h;V U,W;double u0,v0;int x,y;};vector<Ct>K;for(size_t i=0;i<CH.size();i++){if(CH[i].empty())continue;V N=CN[i],U=nrm(fabs(N.y)>.9?cross({0,0,1},N):cross({0,1,0},N)),W=cross(N,U);Ct b;double ba=1e18;for(int r=0;r<18;r++){double g=r*3.14159265/36,cs=cos(g),sn=sin(g);V u=U*cs+W*sn,w=W*cs-U*sn;double l[4]={1e9,-1e9,1e9,-1e9};for(int t:CH[i])for(int k=0;k<3;k++){V p=LP[LT[t].v[k]];double x=dot(p,u),y=dot(p,w);l[0]=min(l[0],x);l[1]=max(l[1],x);l[2]=min(l[2],y);l[3]=max(l[3],y);}double A=(l[1]-l[0]+.01)*(l[3]-l[2]+.01);if(A<ba){ba=A;b={(int)i,l[1]-l[0],l[3]-l[2],u,w,l[0],l[2],0,0};}}if(b.h>b.w){V o=b.U;b.U=b.W;b.W=o*-1;double u0=b.u0;b.u0=b.v0;b.v0=-u0-b.w;swap(b.w,b.h);}K.push_back(b);}
  sort(K.begin(),K.end(),[](const Ct&a,const Ct&b){return a.h!=b.h?a.h>b.h:a.w>b.w;});
  double pad=2,lo=5,hi=4000,den=0;auto dn=[&](const Ct&k,double s){int l=LL[CH[k.id][0]];bool belly=CN[k.id].y<-.8;return s*(l==3&&!C.fg?.7:belly?.5:1.);};
  auto pack=[&](double s,bool put){vector<int>sky(AT,0);for(auto&k:K){double e=dn(k,s);int w=(int)ceil(k.w*e+pad*2+1),h=(int)ceil(k.h*e+pad*2+1);if(w>AT||h>AT)return false;int bx=-1,by=1<<30;int step=max(1,w/8);for(int x=0;x+w<=AT;x+=step){int y=0;for(int i=x;i<x+w;i++){if(sky[i]>y)y=sky[i];if(y>=by)break;}if(y<by){by=y;bx=x;}}if(bx<0||by+h>AT)return false;if(put){k.x=bx;k.y=by;}for(int i=bx;i<bx+w;i++)sky[i]=by+h;}return true;};
  for(int i=0;i<14;i++){double m=sqrt(lo*hi);if(pack(m,false))lo=m;else hi=m;}den=lo;pack(den,true);printf("charts %zu density %.0f px/m\n",K.size(),den);say("pack");
  // 정점 법선(각도 50도까지 매끈하게)과 출력용 정점
  vector<vector<int>>va(LP.size());for(int i=0;i<n;i++)for(int k=0;k<3;k++)va[LT[i].v[k]].push_back(i);
  struct Ov{V p,n;double u,v;int l,w;};vector<Ov>O;vector<int>OI[5];vector<array<int,3>>oi(n);
  for(auto&k:K){double e=dn(k,den);map<pair<int,int>,int>mm;for(int t:CH[k.id])for(int j=0;j<3;j++){int vi=LT[t].v[j];V s;for(int o:va[vi])if(dot(FN[o],FN[t])>.64)s=s+FN[o]*FA[o];s=nrm(s);int hk=(int)((s.x+1)*20)*2500+(int)((s.y+1)*20)*50+(int)((s.z+1)*20);auto it=mm.find({vi,hk});int id;if(it==mm.end()){id=(int)O.size();mm[{vi,hk}]=id;V p=LP[vi];O.push_back({p,s,(k.x+pad+.5+(dot(p,k.U)-k.u0)*e)/AT,(k.y+pad+.5+(dot(p,k.W)-k.v0)*e)/AT,LL[t],LW[t]});}else id=it->second;oi[t][j]=id;OI[LL[t]].push_back(id);}}
  printf("verts %zu tris %d (hull %zu turret %zu gun %zu track %zu wheel %zu)\n",O.size(),n,OI[0].size()/3,OI[1].size()/3,OI[2].size()/3,OI[3].size()/3,OI[4].size()/3);
  // 굽기
  size_t A2=(size_t)AT*AT;vector<float>col(A2*3,0),nm(A2*3,0);vector<uint8_t>cov(A2,0);vector<int>own(A2,-1);vector<array<float,2>>bc(A2);
  for(int t=0;t<n;t++){double X[3],Y[3];for(int j=0;j<3;j++){X[j]=O[oi[t][j]].u*AT-.5;Y[j]=O[oi[t][j]].v*AT-.5;}double d=(X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0]);if(fabs(d)<1e-9)continue;int x0=max(0,(int)floor(min({X[0],X[1],X[2]})-1)),x1=min(AT-1,(int)ceil(max({X[0],X[1],X[2]})+1)),y0=max(0,(int)floor(min({Y[0],Y[1],Y[2]})-1)),y1=min(AT-1,(int)ceil(max({Y[0],Y[1],Y[2]})+1));for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){double u=((x-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(y-Y[0]))/d,w=((X[1]-X[0])*(y-Y[0])-(x-X[0])*(Y[1]-Y[0]))/d;double m=min({u,w,1-u-w});size_t i=(size_t)y*AT+x;double e=.9*(fabs(X[1]-X[0])+fabs(X[2]-X[0])+fabs(Y[1]-Y[0])+fabs(Y[2]-Y[0]))/fabs(d);if(m<-e)continue;if(m<0&&own[i]>=0)continue;if(m>=0&&cov[i]==2)continue;own[i]=t;cov[i]=m>=0?2:1;bc[i]={(float)u,(float)w};}}
  atomic<int>miss{0},tot{0};auto smp=[&](double u,double w,float*o){double x=u*ts-.5,y=(1-w)*ts-.5;int ix=(int)floor(x),iy=(int)floor(y);double fx=x-ix,fy=y-iy;for(int k=0;k<3;k++){double s=0;for(int q=0;q<4;q++){int a1=min(ts-1,max(0,ix+(q&1))),b1=min(ts-1,max(0,iy+(q>>1)));s+=tx[((size_t)b1*ts+a1)*3+k]*((q&1)?fx:1-fx)*((q>>1)?fy:1-fy);}o[k]=(float)s;}};
  par(AT,[&](int y){for(int x=0;x<AT;x++){size_t i=(size_t)y*AT+x;int t=own[i];if(t<0)continue;tot++;double u=bc[i][0],w=bc[i][1];V p=O[oi[t][0]].p*(1-u-w)+O[oi[t][1]].p*u+O[oi[t][2]].p*w,m=nrm(O[oi[t][0]].n*(1-u-w)+O[oi[t][1]].n*u+O[oi[t][2]].n*w);m=nrm(m*.5+FN[t]*.5);int bi=-1;float bu=0,bv=0;for(double R:{.03,.12}){double bd=1e9;B.ray(p+m*R,m*-1,0,R*2,[&](int id,float tt,float uu,float vv){if(lb[id]!=LL[t]&&(lb[id]==1||LL[t]==1||lb[id]==2||LL[t]==2))return false;Tri q=T[id];V g=cross(P[q.v[1]]-P[q.v[0]],P[q.v[2]]-P[q.v[0]]);if(dot(g,m)<=0)return false;double dd=fabs(tt-R);if(dd<bd){bd=dd;bi=id;bu=uu;bv=vv;}return false;});if(bi>=0)break;}
    if(bi<0){miss++;cov[i]=0;continue;}Tri q=T[bi];double b0=1-bu-bv;float*C6=&uv[(size_t)bi*6];smp(C6[0]*b0+C6[2]*bu+C6[4]*bv,C6[1]*b0+C6[3]*bu+C6[5]*bv,&col[i*3]);V hn=nrm(HN[q.v[0]]*b0+HN[q.v[1]]*bu+HN[q.v[2]]*bv);nm[i*3]=(float)hn.x;nm[i*3+1]=(float)hn.y;nm[i*3+2]=(float)hn.z;}});
  printf("miss %d / %d\n",(int)miss,(int)tot);say("bake");
  // AO는 절반 해상도로 계산해 법선 길이에 담는다
  int HT=AT/2;vector<float>ao((size_t)HT*HT,-1);par(HT,[&](int y){for(int x=0;x<HT;x++){int i=-1;for(int q=0;q<4;q++){size_t j=(size_t)(y*2+(q>>1))*AT+x*2+(q&1);if(own[j]>=0&&cov[j]){i=(int)j;break;}}if(i<0)continue;int t=own[i];double u=bc[i][0],w=bc[i][1];V p=O[oi[t][0]].p*(1-u-w)+O[oi[t][1]].p*u+O[oi[t][2]].p*w,m=FN[t];V a1=nrm(fabs(m.x)>.7?cross(m,{0,1,0}):cross(m,{1,0,0})),b1=cross(m,a1);p=p+m*.02;unsigned s=x*73856093u^y*19349663u;auto r=[&]{s=s*1664525u+1013904223u;return(s>>8)/16777216.;};int NR=40;double o=0;for(int k=0;k<NR;k++){double r1=(k+r())/NR,r2=6.2831853*r(),sr=sqrt(r1);V d=a1*(sr*cos(r2))+b1*(sr*sin(r2))+m*sqrt(1-r1);double nt2=1.2;if(!B.ray(p,d,0,nt2,[](int,float,float,float){return true;}))o+=1;}ao[(size_t)y*HT+x]=(float)(o/NR);}});say("ao");
  auto sv=[&](const char*e,int S,auto g){string p=out+e;FILE*o=fopen(p.c_str(),"wb");vector<uint8_t>b((size_t)S*S*3);for(int y=0;y<S;y++)for(int x=0;x<S;x++)g(x,y,&b[((size_t)y*S+x)*3]);fwrite(b.data(),1,b.size(),o);fclose(o);};
  // 가장자리 번짐
  for(int it=0;it<6;it++){vector<uint8_t>c2=cov;for(int y=0;y<AT;y++)for(int x=0;x<AT;x++){size_t i=(size_t)y*AT+x;if(cov[i])continue;float s[6]={0};int k=0;for(int q=0;q<4;q++){int X=x+(q==0)-(q==1),Y=y+(q==2)-(q==3);if(X<0||Y<0||X>=AT||Y>=AT)continue;size_t j=(size_t)Y*AT+X;if(!cov[j])continue;for(int d=0;d<3;d++){s[d]+=col[j*3+d];s[d+3]+=nm[j*3+d];}k++;}if(k){for(int d=0;d<3;d++){col[i*3+d]=s[d]/k;nm[i*3+d]=s[d+3]/k;}c2[i]=1;}}cov.swap(c2);
    if(it<4){auto a2=ao;for(int y=0;y<HT;y++)for(int x=0;x<HT;x++){size_t i=(size_t)y*HT+x;if(ao[i]>=0)continue;float s=0;int k=0;for(int q=0;q<4;q++){int X=x+(q==0)-(q==1),Y=y+(q==2)-(q==3);if(X<0||Y<0||X>=HT||Y>=HT)continue;float g=ao[(size_t)Y*HT+X];if(g>=0){s+=g;k++;}}if(k)a2[i]=s/k;}ao.swap(a2);}}
  double av[3]={0};size_t an=0;for(size_t i=0;i<A2;i++)if(own[i]>=0&&cov[i]){an++;for(int d=0;d<3;d++)av[d]+=col[i*3+d];}for(double&x:av)x/=an;
  sv(".col",AT,[&](int x,int y,uint8_t*b){size_t i=(size_t)y*AT+x;for(int d=0;d<3;d++)b[d]=(uint8_t)min(255.,max(0.,(cov[i]?col[i*3+d]:av[d])+.5));});
  sv(".nrm",AT,[&](int x,int y,uint8_t*b){size_t i=(size_t)y*AT+x;float g=ao[(size_t)(y/2)*HT+x/2];if(g<0)g=.8f;V m=cov[i]?nrm({nm[i*3],nm[i*3+1],nm[i*3+2]}):V{0,0,0};double L=.45+.55*g;b[0]=(uint8_t)(m.x*L*127+128);b[1]=(uint8_t)(m.y*L*127+128);b[2]=(uint8_t)(m.z*L*127+128);});
  // 정점: 위치 i16(0.2mm), 법선 i8, 궤도 진행 방향 u8, UV u16
  f=fopen((out+".geo").c_str(),"wb");for(int l=0;l<5;l++){vector<int>m(O.size(),-1);vector<int>vs;vector<uint16_t>ix;for(int i:OI[l]){if(m[i]<0){m[i]=(int)vs.size();vs.push_back(i);}ix.push_back((uint16_t)m[i]);}if(vs.size()>65535){puts("too many verts");return 1;}uint32_t h[2]={(uint32_t)vs.size(),(uint32_t)ix.size()};fwrite(h,4,2,f);for(int i:vs){Ov&o=O[i];int16_t p[3]={(int16_t)lround(o.p.x*5000),(int16_t)lround(o.p.y*5000),(int16_t)lround(o.p.z*5000)};int8_t q[3]={(int8_t)lround(o.n.x*127),(int8_t)lround(o.n.y*127),(int8_t)lround(o.n.z*127)};double g=0;if(l==3&&!C.fg){double e=.004;V d={beltDist(o.p.x+e,o.p.y)-beltDist(o.p.x-e,o.p.y),beltDist(o.p.x,o.p.y+e)-beltDist(o.p.x,o.p.y-e),0};g=atan2(-d.x,d.y);if(g<0)g+=6.2831853;}uint8_t w=l==4?(uint8_t)(o.w+1):(uint8_t)min(255.,g/6.2831853*255+.5);uint16_t t[2]={(uint16_t)lround(min(1.,max(0.,o.u))*65535),(uint16_t)lround(min(1.,max(0.,o.v))*65535)};fwrite(p,2,3,f);fwrite(q,1,3,f);fwrite(&w,1,1,f);fwrite(t,2,2,f);}fwrite(ix.data(),2,ix.size(),f);if(ix.size()&1){uint16_t z=0;fwrite(&z,2,1,f);}}fclose(f);say("done");
}
