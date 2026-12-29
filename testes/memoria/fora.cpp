// so leitura, de fora: o que e reservado, o que esta na RAM, e o espaco livre preso nos heaps
#include <windows.h>
#include <psapi.h>
#include <stdio.h>
#include <map>
#include <vector>
#include <string>
#include <algorithm>
typedef unsigned long long U; HANDLE h; template<class T> bool le(U a,T&t){SIZE_T r;return ReadProcessMemory(h,(void*)a,&t,sizeof t,&r)&&r==sizeof t;}
struct A{U com=0,ram=0,sh=0;U tam=0;DWORD prot=0,tipo=0;};
int main(int c,char**v){h=OpenProcess(PROCESS_QUERY_INFORMATION|PROCESS_VM_READ,0,atoi(v[1]));if(!h)return 1;std::map<U,A> al;MEMORY_BASIC_INFORMATION m;std::vector<PSAPI_WORKING_SET_EX_INFORMATION> q(16384);
 for(U p=0;VirtualQueryEx(h,(void*)p,&m,sizeof m);p=(U)m.BaseAddress+m.RegionSize){auto&a=al[(U)m.AllocationBase];if(m.State==MEM_FREE){al.erase((U)m.AllocationBase);continue;}a.tam+=m.RegionSize;if(m.State!=MEM_COMMIT)continue;a.com+=m.RegionSize;a.prot|=m.Protect;a.tipo=m.Type;if(m.Protect&PAGE_NOACCESS)continue;
  for(U o=0;o<m.RegionSize;o+=q.size()*4096){size_t n=std::min<U>(q.size(),(m.RegionSize-o)/4096);for(size_t i=0;i<n;i++)q[i].VirtualAddress=(char*)m.BaseAddress+o+i*4096;if(QueryWorkingSetEx(h,q.data(),n*sizeof q[0]))for(size_t i=0;i<n;i++)if(q[i].VirtualAttributes.Valid){a.ram+=4096;if(q[i].VirtualAttributes.Shared)a.sh+=4096;}}}
 std::map<std::string,A> g;std::map<U,std::vector<U>> hp;std::map<std::string,int> qt;
 for(auto&[b,a]:al){std::string n;DWORD s=0;U pai=0;if(a.tipo==MEM_IMAGE)n="programas e DLLs";else if(a.tipo==MEM_MAPPED)n="arquivos mapeados";else if(a.prot&PAGE_WRITECOMBINE)n="placa de video";else if(a.ram&&le(b+0x10,s)&&s==0xFFEEFFEE&&le(b+0x28,pai)){hp[pai].push_back(b);n="memoria geral (heap)";}else if(a.com==8261632)n="projeto";else n=a.prot&PAGE_GUARD?"pilhas":a.com>=(64<<20)?"outros, blocos > 64 MB":a.com>=(1<<20)?"outros, 1 a 64 MB":"outros, < 1 MB";auto&x=g[n];x.com+=a.com;x.ram+=a.ram;x.sh+=a.sh;qt[n]++;}
 for(auto&[n,a]:g)printf("%-26s %5d blocos  em uso %6llu MB  na RAM %5llu MB (%llu partilhado)\n",n.c_str(),qt[n],a.com>>20,a.ram>>20,a.sh>>20);
 std::vector<std::pair<U,U>> o;for(auto&[p,s]:hp){U t=0;for(U x:s)t+=al[x].com;o.push_back({t,p});}std::sort(o.rbegin(),o.rend());U tl=0,tc=0;int i=0;
 for(auto&[t,p]:o){U liv=0,lim=0;DWORD sig=0;le(p+0x98,sig);le(p+0xc0,liv);le(p+0xb8,lim);if(sig!=0xEEFFEEFF)continue;tl+=liv*16;tc+=t;if(i++<8){printf("heap %llx: %zu segmentos, %llu MB em uso, livre dentro dele %llu MB (devolve sozinho acima de %llu KB)\n",p,hp[p].size(),t>>20,liv*16>>20,lim*16>>10);
   if(i<=2){U ct[12]={};SIZE_T r;ReadProcessMemory(h,(void*)(p+0x238),ct,sizeof ct,&r);printf("   contadores:");for(U z:ct)printf(" %llu",z>>20);puts("");}}}
 printf("heaps: %zu, %llu MB em uso, livre preso %llu MB\n",o.size(),tc>>20,tl>>20);}
