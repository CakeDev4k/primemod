# amostra as pilhas das threads ocupadas do Premiere de teste, de fora; nao escreve nada nele
import ctypes as C, ctypes.wintypes as W, struct, sys, time, collections, bisect, subprocess
velho=int(sys.argv[1]); dur=float(sys.argv[2]); saida=sys.argv[3]
k=C.WinDLL('kernel32',use_last_error=True); ps=C.WinDLL('psapi')
for f in ('OpenProcess','OpenThread','CreateToolhelp32Snapshot'): getattr(k,f).restype=C.c_void_p
class PE(C.Structure): _fields_=[('s',W.DWORD),('u',W.DWORD),('pid',W.DWORD),('h',C.c_size_t),('m',W.DWORD),('t',W.DWORD),('pp',W.DWORD),('p',W.LONG),('f',W.DWORD),('n',W.WCHAR*260)]
class TE(C.Structure): _fields_=[('s',W.DWORD),('u',W.DWORD),('tid',W.DWORD),('pid',W.DWORD),('b',W.LONG),('d',W.LONG),('f',W.DWORD)]
class ME(C.Structure): _fields_=[('s',W.DWORD),('mid',W.DWORD),('pid',W.DWORD),('g',W.DWORD),('c',W.DWORD),('base',C.c_void_p),('size',W.DWORD),('hm',C.c_void_p),('n',W.WCHAR*256),('p',W.WCHAR*260)]
class PMC(C.Structure): _fields_=[('cb',W.DWORD),('pf',W.DWORD)]+[(x,C.c_size_t) for x in 'a b c d e f g h priv'.split()]
def snap(fl,pid,T,first,nxt):
    h=C.c_void_p(k.CreateToolhelp32Snapshot(fl,pid)); e=T(); e.s=C.sizeof(T); r=[]
    ok=getattr(k,first)(h,C.byref(e))
    while ok: r.append(T.from_buffer_copy(e)); ok=getattr(k,nxt)(h,C.byref(e))
    k.CloseHandle(h); return r
t0=time.time(); pid=0
while not pid and time.time()-t0<60:
    for p in snap(2,0,PE,'Process32FirstW','Process32NextW'):
        if p.n=='Adobe Premiere Pro.exe' and p.pid!=velho: pid=p.pid
    time.sleep(.3)
if not pid: sys.exit('sem processo')
hp=C.c_void_p(k.OpenProcess(0x410,False,pid)); t0=time.time()
def priv():
    m=PMC(); m.cb=C.sizeof(m); ps.GetProcessMemoryInfo(hp,C.byref(m),m.cb); return m.priv>>20
def desc(h):
    s=C.c_void_p(); 
    if k.GetThreadDescription(h,C.byref(s))<0: return ''
    r=C.wstring_at(s.value) if s.value else ''; k.LocalFree(s); return r
buf=C.create_string_buffer(1232+16); off=(16-C.addressof(buf)%16)%16; ctx=C.addressof(buf)+off
th={}; am=[]; prox=0; mem=[]; st=C.create_string_buffer(6144); mods={}
def tempo(h):
    a,b,c,d=(C.c_ulonglong() for _ in range(4)); k.GetThreadTimes(h,*(C.byref(x) for x in (a,b,c,d))); return c.value+d.value
while time.time()-t0<dur:
    n=time.time()-t0
    if n>=prox:
        prox=n+3; mem.append((round(n),priv()))
        for m in snap(0x18,pid,ME,'Module32FirstW','Module32NextW'): mods[m.base]=(m.size,m.n,m.p)
        for t in snap(4,0,TE,'Thread32First','Thread32Next'):
            if t.pid==pid and t.tid not in th:
                h=k.OpenThread(0x4A|0x800,False,t.tid)
                if h: h=C.c_void_p(h); th[t.tid]=[h,'',tempo(h)]
        if k.WaitForSingleObject(hp,0)==0: break
    for tid,x in list(th.items()):
        c=tempo(x[0]); d=c-x[2]; x[2]=c
        if d<=0: continue
        if not x[1]: x[1]=desc(x[0])
        if k.SuspendThread(x[0])==0xffffffff: continue
        r=C.c_size_t(); ok=0
        try:
            C.memset(ctx,0,1232); C.c_uint32.from_address(ctx+0x30).value=0x100003
            if k.GetThreadContext(x[0],C.c_void_p(ctx)):
                rip=C.c_uint64.from_address(ctx+0xF8).value; rsp=C.c_uint64.from_address(ctx+0x98).value
                ok=k.ReadProcessMemory(hp,C.c_void_p(rsp),st,6144,C.byref(r))
        finally: k.ResumeThread(x[0])
        if ok: am.append((n,x[1],d/1e7,(rip,)+struct.unpack('<%dQ'%(r.value//8),st.raw[:r.value//8*8])))
    time.sleep(.05)
bs=sorted(mods); ex={}
def exports(path):
    try:
        d=open(path,'rb').read(); pe=struct.unpack_from('<I',d,60)[0]; ns=struct.unpack_from('<H',d,pe+6)[0]; so=pe+24+struct.unpack_from('<H',d,pe+20)[0]
        sec=[struct.unpack_from('<4I',d,so+40*i+8) for i in range(ns)]; fl=[struct.unpack_from('<I',d,so+40*i+36)[0] for i in range(ns)]
        o=lambda r: next((r-v+p for vs,v,rs,p in sec if v<=r<v+max(vs,rs)),0)
        xs=[(v,v+vs) for (vs,v,rs,p),f in zip(sec,fl) if f&0x20000000]
        e=struct.unpack_from('<I',d,pe+24+112)[0]; l=[]
        if e:
            q=o(e); nn=struct.unpack_from('<I',d,q+24)[0]; a,b,c=(o(z) for z in struct.unpack_from('<3I',d,q+28))
            for i in range(nn):
                s=o(struct.unpack_from('<I',d,b+4*i)[0]); w=struct.unpack_from('<H',d,c+2*i)[0]
                l.append((struct.unpack_from('<I',d,a+4*w)[0],d[s:d.index(b'\0',s)].decode('latin1')))
        return xs,sorted(l)
    except Exception: return [],[]
def nome(a):
    i=bisect.bisect_right(bs,a)-1
    if i<0 or a>=bs[i]+mods[bs[i]][0]: return None
    b=bs[i]; s,n,p=mods[b]
    if b not in ex: ex[b]=exports(p)
    xs,l=ex[b]; r=a-b
    if not any(u<=r<v for u,v in xs): return None
    j=bisect.bisect_right(l,(r,'\xff'))-1
    return n,(l[j][1][:110] if j>=0 and r-l[j][0]<6000 else '?')
sis={'ntdll.dll','KERNEL32.DLL','KERNELBASE.dll','ucrtbase.dll','VCRUNTIME140.dll','MSVCP140.dll','VCRUNTIME140_1.dll'}
topo=collections.Counter(); inc=collections.Counter(); fun=collections.Counter(); tot=0; g=collections.Counter()
for n,d,c,s in am:
    g[d]+=c
    if 'SDK Worker' not in d: continue
    tot+=c; ns=[z for z in map(nome,s) if z]
    u=[m for m,_ in ns if m not in sis]
    topo[u[0] if u else 'sistema']+=c
    for m in set(u): inc[m]+=c
    for f in set(x for x in ns if x[0] not in sis): fun[f]+=c
with open(saida,'w',encoding='utf8') as f:
    P=lambda *a: print(*a,file=f)
    P('pid',pid,'amostras',len(am)); P('memoria',mem); P('threads',[(a,round(b)) for a,b in g.most_common(8)])
    P('SDK Worker total',round(tot)); P('-- modulo no topo'); [P('%6.1f %s'%(v,m)) for m,v in topo.most_common(14)]
    P('-- modulo em algum ponto da pilha'); [P('%6.1f %s'%(v,m)) for m,v in inc.most_common(30)]
    P('-- funcoes'); [P('%6.1f %s ! %s'%(v,*m)) for m,v in fun.most_common(60)]
