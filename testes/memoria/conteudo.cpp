// so leitura: do que e feita a memoria geral. Amostra de N segmentos do heap principal.
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include <map>
#include <set>
#include <vector>
#include <string>
#include <algorithm>
#include <tlhelp32.h>
typedef unsigned long long U; typedef unsigned char B; HANDLE h; bool ler(U a,void*b,size_t n){SIZE_T r;return ReadProcessMemory(h,(void*)a,b,n,&r)&&r==n;}
struct Mod{U b,s;std::string n;};std::vector<Mod> ms;std::map<U,std::string> nomes;
const Mod*mod(U a){auto i=std::upper_bound(ms.begin(),ms.end(),a,[](U x,const Mod&m){return x<m.b;});if(i==ms.begin())return 0;--i;return a<i->b+i->s?&*i:0;}
std::string classe(U vt){auto i=nomes.find(vt);if(i!=nomes.end())return i->second;std::string r;U col=0;const Mod*m=mod(vt);unsigned c[6];if(m&&ler(vt-8,&col,8)&&mod(col)==m&&ler(col,c,24)&&c[0]==1&&c[5]==col-m->b){char t[160]={};if(ler(m->b+c[3]+16,t,150)){r=t;}}return nomes[vt]=r;}
int main(int c,char**v){int pid=atoi(v[1]),N=atoi(v[2]);h=OpenProcess(PROCESS_QUERY_INFORMATION|PROCESS_VM_READ,0,pid);HANDLE s=CreateToolhelp32Snapshot(TH32CS_SNAPMODULE,pid);MODULEENTRY32 e{sizeof e};for(BOOL o=Module32First(s,&e);o;o=Module32Next(s,&e))ms.push_back({(U)e.modBaseAddr,e.modBaseSize,e.szModule});std::sort(ms.begin(),ms.end(),[](auto&a,auto&b){return a.b<b.b;});
 MEMORY_BASIC_INFORMATION m;std::map<U,std::vector<U>> hp;U ult=0;for(U p=0;VirtualQueryEx(h,(void*)p,&m,sizeof m);p=(U)m.BaseAddress+m.RegionSize)if(m.Type==MEM_PRIVATE&&m.State==MEM_COMMIT&&(U)m.AllocationBase!=ult){ult=(U)m.AllocationBase;B b[0x30];if(ler(ult,b,0x30)&&*(unsigned*)(b+16)==0xFFEEFFEE)hp[*(U*)(b+0x28)].push_back(ult);}
 U H=0;size_t mx=0;for(auto&x:hp)if(x.second.size()>mx)mx=x.second.size(),H=x.first;auto&sg=hp[H];B enc[16];ler(H+0x80,enc,16);
 std::map<std::string,std::pair<U,U>> tipo,cls;std::map<int,std::pair<U,U>> tam;std::map<U,int> hash;U tot=0,zero=0,dup=0,lfh=0;std::vector<B> b;
 for(int q=0;q<N;q++){U sgm=sg[(size_t)q*sg.size()/N];U hd[14];ler(sgm,hd,112);U ini=hd[8],fim=hd[9];
  for(U p=sgm;p<fim&&VirtualQueryEx(h,(void*)p,&m,sizeof m)&&(U)m.AllocationBase==sgm;p=(U)m.BaseAddress+m.RegionSize){if(m.State!=MEM_COMMIT)continue;b.resize(m.RegionSize);if(!ler((U)m.BaseAddress,b.data(),b.size()))continue;U bs=(U)m.BaseAddress;
   for(size_t i=0;i+4096<=b.size();i+=4096){U z=1469598103934665603ull;bool nz=false;for(int k=0;k<512;k++){U w=((U*)&b[i])[k];nz|=w!=0;z=(z^w)*1099511628211ull;}if(!nz)zero+=4096;else if(hash[z]++)dup+=4096;}
   size_t o=ini>bs?ini-bs:0;while(o+16<=b.size()){B d[8];for(int k=0;k<8;k++)d[k]=b[o+8+k]^enc[8+k];size_t z=(size_t)*(unsigned short*)d*16;if((B)(d[0]^d[1]^d[2])!=d[3]||!z)break;if(d[2]&1&&o+16+16<=b.size()){tot+=z;int f=z<=1024?1:z<=16384?16:z<=65536?64:z<=262144?256:1024;tam[f].first++;tam[f].second+=z;B*x=&b[o+16];size_t n=std::min(z-16,b.size()-o-16);bool li=d[2]&8;std::string t;U q0=*(U*)x;const Mod*mm=mod(q0);
      if(li){t="pedacos pequenos (LFH)";lfh+=z;
        for(size_t k=0;k+8<=n;k+=8){U w=*(U*)(x+k);if(w>0x7ff000000000ull&&mod(w)){auto nn=classe(w);if(nn.size())cls[nn].first++;}}}
      else if(mm){auto nn=classe(q0);t=nn.size()?"objeto":"comeca com ponteiro de "+mm->n;if(nn.size()){cls[nn].first++;cls[nn].second+=z;}}
      else if(!memcmp(x,"\0\1\0\0\0",5)||!memcmp(x,"OTTO",4)||!memcmp(x,"ttcf",4)||!memcmp(x,"true",4))t="fonte";else if(!memcmp(x,"\x89PNG",4)||!memcmp(x,"\xff\xd8\xff",3))t="imagem png/jpg";
      else{size_t a=0,u=0,ze=0,l=std::min<size_t>(n,4096);for(size_t k=0;k<l;k++){ze+=x[k]==0;a+=x[k]>=9&&x[k]<127;if(k&1)u+=x[k]==0&&x[k-1]>=32&&x[k-1]<127;}size_t al=0;for(size_t k=3;k<l;k+=4)al+=x[k]==255;
        if(ze>=l*98/100)t="zeros";else if(a>l*9/10){std::string y((char*)x,std::min<size_t>(n,60));t=strstr(y.c_str(),"xml")||strstr(y.c_str(),"xmp")||strstr(y.c_str(),"<")?"texto xml/xmp":"texto";}else if(u>l*2/5)t="texto utf16";else if(al>l/4*9/10)t="imagem (pontos)";else if(ze>l/2)t="dados com muitos zeros";else t="dados";}
      tipo[t].first++;tipo[t].second+=z;}o+=z;}}}
 double k=(double)sg.size()/N;printf("amostra %d de %zu segmentos: %llu MB; paginas so de zeros %llu MB, repetidas %llu MB\n",N,sg.size(),tot>>20,zero>>20,dup>>20);
 for(auto&[f,x]:tam)printf(" ate %4d KB: %8llu pedacos %6.0f MB no total estimado\n",f,(U)(x.first*k),x.second*k/1048576);
 auto ord=[&](auto&g,int n,bool pq){std::vector<std::pair<U,std::string>> o;for(auto&[a,x]:g)o.push_back({pq?x.first:x.second,a});std::sort(o.rbegin(),o.rend());for(int i=0;i<n&&i<(int)o.size();i++)printf("  %9.0f %s\n",pq?o[i].first*k:o[i].first*k/1048576,o[i].second.substr(0,130).c_str());};
 puts("por conteudo (MB estimados):");ord(tipo,16,false);puts("classes por tamanho (MB):");ord(cls,12,false);puts("classes por quantidade:");ord(cls,30,true);}
