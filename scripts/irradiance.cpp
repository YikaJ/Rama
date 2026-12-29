// Offline diffuse transport. Headerless input comes from bake-light.mjs.
// One reproducible stream per texel, independent of worker count and order.
#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <numeric>
#include <thread>
#include <vector>
using namespace std;
struct V{
 float e[3]{};
 float& operator[](int i){return e[i];}
 float operator[](int i)const{return e[i];}
 V operator+(V b)const{return {e[0]+b[0],e[1]+b[1],e[2]+b[2]};}
 V operator-(V b)const{return {e[0]-b[0],e[1]-b[1],e[2]-b[2]};}
 V operator*(V b)const{return {e[0]*b[0],e[1]*b[1],e[2]*b[2]};}
 V operator*(float a)const{return {e[0]*a,e[1]*a,e[2]*a};}
 float dot(V b)const{return e[0]*b[0]+e[1]*b[1]+e[2]*b[2];}
 float peak()const{return max(e[0],max(e[1],e[2]));}
};
istream& operator>>(istream &s,V &v){return s>>v[0]>>v[1]>>v[2];}
struct Box{V lo,hi,albedo,emission;};
struct Node{
 V lo{1e5,1e5,1e5},hi{-1e5,-1e5,-1e5};
 int child[2]{},begin{},end{};
};
struct Chart{int block,axis,sign,u,v,x,y,w,h;};
struct Hit{float t=1e6; int id=-1,axis=0;};
struct RNG{
 uint32_t seed;
 float next(){
   seed=seed*747796405u+2891336453u;
   uint32_t x=((seed>>((seed>>28)+4))^seed)*277803737u;
   return float(((x>>22)^x)>>8)*(1.f/16777216.f);
 }
};
vector<Box> boxes;
vector<Node> tree;
vector<int> order;
V sun,power,sky,origin,spacing;
int width,height,nx,ny,nz,spp,bounces;
int build(int first,int last){
 Node n;
 V low=n.lo,high=n.hi;
 for(int i=first;i<last;i++){
   const auto &b=boxes[order[i]];
   for(int k=0;k<3;k++){
     float mid=b.lo[k]+b.hi[k];
     low[k]=min(low[k],mid); high[k]=max(high[k],mid);
     n.lo[k]=min(n.lo[k],b.lo[k]); n.hi[k]=max(n.hi[k],b.hi[k]);
   }
 }
 int node=int(tree.size());
 tree.push_back(n);
 if(last-first<=3){n.begin=first;n.end=last;}
 else{
   V extent=high-low;
   int k=extent[1]>extent[0]?1:0;
   if(extent[2]>extent[k])k=2;
   int half=(first+last)/2;
   nth_element(order.begin()+first,order.begin()+half,order.begin()+last,[&](int a,int b){
     return boxes[a].lo[k]+boxes[a].hi[k]<boxes[b].lo[k]+boxes[b].hi[k];
   });
   n.child[0]=build(first,half);n.child[1]=build(half,last);
 }
 tree[node]=n;
 return node;
}
inline float intersect(V a,V b,V p,V inv,float limit,int &axis){
 V d0=(a-p)*inv,d1=(b-p)*inv;
 float x=min(d0[0],d1[0]),y=min(d0[1],d1[1]),z=min(d0[2],d1[2]);
 float enter=max(x,max(y,z));
 float exit=min(max(d0[0],d1[0]),min(max(d0[1],d1[1]),max(d0[2],d1[2])));
 if(enter>exit||exit<.0001f||enter>=limit) return limit;
 axis=enter==x?0:(enter==y?1:2);
 return enter;
}
template<bool any=false>
inline Hit trace(V p,V d){
 Hit h;
 V inv;
 for(int j=0;j<3;j++)inv[j]=abs(d[j])<1e-8f?1e8f:1.f/d[j];
 int stack[64]={0};
 int i=1;
 while(i){
   const auto &n=tree[stack[--i]];
   int ax;
   if(intersect(n.lo,n.hi,p,inv,h.t,ax)>=h.t)continue;
   if(n.end){
     for(int k=n.begin;k<n.end;k++){
       int id=order[k];const auto &b=boxes[id];
       float t=intersect(b.lo,b.hi,p,inv,h.t,ax);
       if(t<h.t&&t>=.0001f){
         h={t,id,ax};
         if(any)return h;
       }
     }
   }else{
     stack[i++]=n.child[0];stack[i++]=n.child[1];
   }
 }
 return h;
}
constexpr float turn=6.28318530718f;
// Cosine-weighted hemisphere. Lambert's cosine/pi cancels the PDF.
inline V cosine(int axis,float sign,float u,float v){
 V w;
 float a=v*turn,r=sqrtf(u);
 w[(axis+1)%3]=r*cosf(a);w[(axis+2)%3]=r*sinf(a);
 w[axis]=sign*sqrtf(max(0.f,1-u));
 return w;
}
struct Light{
 V indirect;
 float open=0;
 void add(Light l,float w=1){
   indirect=indirect+l.indirect*w;open+=l.open*w;
 }
};
// Estimate irradiance / pi. The unoccluded sky, reflected sky and solar
// energy are accounted for separately. Direct sun stays with the GPU.
inline Light path(V p,V direction,RNG &rng){
 V beta{1,1,1};
 Light out;
 for(int depth=0;depth<=bounces;depth++){
   auto h=trace(p,direction);
   if(h.id<0){
     if(depth==0)out.open=1;
     else out.indirect=out.indirect+beta*sky;
     break;
   }
   const auto &mat=boxes[h.id];
   out.indirect=out.indirect+beta*mat.emission;
   if(depth==bounces)break;
   int k=h.axis;
   float sign=direction[k]<0?1.f:-1.f;
   p=p+direction*h.t;p[k]+=.001f*sign;
   beta=beta*mat.albedo;
   float nl=sun[k]*sign;
   if(nl>0&&trace<true>(p,sun).id==-1)
     out.indirect=out.indirect+beta*power*nl;
   if(depth>=1){
      float retain=clamp(beta.peak()*3,.12f,.92f);
      if(rng.next()>=retain)break;
      beta=beta*(1.f/retain);
   }
   float u=rng.next(),v=rng.next();
   direction=cosine(k,sign,u,v);
 }
 return out;
}
template<class F>
void parallel(int n,F run){
 atomic<int> next{0};
 vector<thread> workers;
 for(unsigned j=0;j<clamp(thread::hardware_concurrency()-2,2u,10u);j++){
   workers.emplace_back([&](){for(;;){int i=next++;if(i>=n)break;run(i);}});
 }
 for(auto& thread:workers)thread.join();
}
using Pixel=array<unsigned char,4>;
Pixel encode(Light l){
 auto byte=[](float v){return (unsigned char)clamp(v*255+.5f,0.f,255.f);};
 // sqrt encoding gives the deep end of the range more precision.
 V a=l.indirect;
 return {byte(sqrtf(a[0]*.25f)),byte(sqrtf(a[1]*.25f)),byte(sqrtf(a[2]*.25f)),byte(l.open)};
}
int main(int argc,char**argv){
 if(argc!=4)return 2;
 auto begin=chrono::steady_clock::now();
 ifstream in(argv[1]);
 int solids,charts;
 spp=atoi(argv[3]);
 if(!(in>>width>>height>>nx>>ny>>nz>>bounces>>solids>>charts>>origin>>spacing>>sun>>power>>sky)
    ||spp<1||solids<1||charts<1||width*height<=0)return 3;
 sun=sun*(1.f/sqrtf(sun.dot(sun)));
 boxes.resize(solids);
 for(auto &b:boxes){
  V p,size;
  in>>p>>size>>b.albedo>>b.emission;
  b.lo=p-size*.5f;b.hi=p+size*.5f;
 }
 vector<Chart> entries(charts);
 for(auto &c:entries)in>>c.block>>c.axis>>c.sign>>c.u>>c.v>>c.x>>c.y>>c.w>>c.h;
 if(!in)return 4;
 order.resize(solids);iota(order.begin(),order.end(),0);
 build(0,solids);
 vector<Light> raw(width*height);
 vector<Pixel> result(width*height+nx*ny*nz*6);
 vector<pair<int,int>> rows;
 for(int j=0;j<charts;j++)for(int y=0;y<entries[j].h;y++)rows.emplace_back(j,y);
 parallel((int)rows.size(),[&](int row){
   const Chart& c=entries[rows[row].first];
   const Box& b=boxes[c.block];
   int j=rows[row].second;
   for(int i=0;i<c.w;i++){
     int pixel=(c.y+j)*width+c.x+i;
     V p=b.lo;
     p[c.axis]=(c.sign>0?b.hi[c.axis]:b.lo[c.axis])+c.sign*.002f;
     p[c.u]+=(b.hi[c.u]-b.lo[c.u])*(i+.5f)/c.w;
     p[c.v]+=(b.hi[c.v]-b.lo[c.v])*(j+.5f)/c.h;
     RNG rng{unsigned(pixel)};
     Light sum;
     const float spin=rng.next();
     for(int k=0;k<spp;k++){
       const V d=cosine(c.axis,float(c.sign),(k+rng.next())/spp,spin+.618033989f*k);
       sum.add(path(p,d,rng));
     }
     raw[pixel].add(sum,1.f/spp);
   }
 });
 // Filter only within a face, never across a partition, then pad its rim.
 for(const auto &c:entries)for(int y=-1;y<=c.h;y++)for(int x=-1;x<=c.w;x++){
    int i=clamp(x,0,c.w-1),j=clamp(y,0,c.h-1);
    int idx=(c.y+j)*width+c.x+i;
    auto center=raw[idx];
    Light value;float wt=0;
    for(int v=max(-j,-2);v<=min(2,c.h-1-j);v++)
     for(int u=max(-i,-2);u<=min(2,c.w-1-i);u++){
       auto q=raw[idx+v*width+u];
       float diff=abs(q.open-center.open);
       float w=1.f/(1+(u*u+v*v)*.72f+diff*diff*160);
       value.add(q,w);wt+=w;
     }
    Light weighted;weighted.add(value,1.f/wt);
    result[(c.y+y)*width+c.x+x]=encode(weighted);
 }
 // A stratified sphere accumulates six directional irradiance lobes per
 // free-space probe. Store faces in adjacent Z slabs for trilinear lookup.
 int probes=nx*ny*nz;
 parallel(probes,[&](int id){
   V p=origin+V{float(id%nx),float((id/nx)%ny),float(id/(nx*ny))}*spacing;
   RNG rng{unsigned(id)+129383u};
   Light lobes[6];float weights[6]{};
   float spin=rng.next();
   int n=max(128,spp*2);
   for(int k=0;k<n;k++){
     float y=2.f*(k+rng.next())/n-1;
     float a=turn*(spin+.618033989f*k),r=sqrtf(max(0.f,1-y*y));
     V d{r*cosf(a),y,r*sinf(a)};
     Light l=path(p,d,rng);
     for(int j=0;j<3;j++){
       int face=j*2+(d[j]<0);
       float w=abs(d[j]);
       lobes[face].add(l,w);weights[face]+=w;
     }
   }
   for(int f=0;f<6;f++){
     Light value;value.add(lobes[f],1.f/weights[f]);
     result[width*height+f*probes+id]=encode(value);
   }
 });
 ofstream file(argv[2],ios::binary);
 file.write(reinterpret_cast<const char*>(result.data()),result.size()*4);
 double seconds=chrono::duration<double>(chrono::steady_clock::now()-begin).count();
 printf("%d solids, %d charts, %d x %d, %d probes, %d spp, %d bounces, %.2fs\n",solids,charts,width,height,probes,spp,bounces,seconds);
 return file?0:5;
}
