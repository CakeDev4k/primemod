# NAO SERVE AINDA: o Premiere 27.0.1 recusa o arquivo gerado ("appears to be damaged"), mesmo sem ligacao quebrada.
# Nunca usar no projeto de verdade. Causa nao provada (pastas vazias? OpenSequenceGuidList?).
# python leve.py entrada.prproj saida.prproj "nome da sequencia"
import gzip,re,sys,collections
ent,sai,alvo=sys.argv[1:4]
t=gzip.open(ent).read().decode('utf8')
pat=re.compile(r'^\t<([A-Za-z0-9_.]+) Object(U?ID)="([^"]+)"[^>\n]*?(?:/>|>.*?^\t</\1>)\r?\n?',re.S|re.M)
O={};ordem=[]
for m in pat.finditer(t): O[m.group(3)]=[m.group(1),m.group(0)]; ordem.append((m.start(),m.end(),m.group(3)))
rf=re.compile(r'Object(U?)Ref="([^"]+)"'); propria=re.compile(r'Object(?:U?)ID="([^"]+)"')
def refs(x):
    b=O[x][1]; dentro=set(propria.findall(b)); return [i for u,i in rf.findall(b) if u or i in O]
R={k:refs(k) for k in O}
def alc(ini,corta=()):
    v=set(ini);p=list(ini)
    while p:
        for y in R[p.pop()]:
            if y in O and y not in v and O[y][0] not in corta: v.add(y);p.append(y)
    return v
proj={'Project','RootProjectItem','BinProjectItem','ProjectSettings','WorkspaceSettings'}
S=[k for k in O if O[k][0]=='Sequence']; nome=lambda k:re.search(r'<Name>(.*?)</Name>',O[k][1]).group(1)
q=[k for k in S if nome(k)==alvo]
if len(q)!=1: sys.exit('sequencias com esse nome: %d; ha: %s'%(len(q),[nome(k) for k in S]))
fica={x for x in alc(q,proj) if O[x][0]=='Sequence'}
# item de pasta -> sequencia que ele e
inv=collections.defaultdict(list)
for k,l in R.items():
    for y in l: inv[y].append(k)
fora=set()
for s in S:
    if s in fica: continue
    for a in inv[s]:
        if O[a][0] in('VideoSequenceSource','AudioSequenceSource'):
            for b in inv[a]:
                for c in ([b] if O[b][0]=='MasterClip' else inv[b]):
                    for d in ([c] if O[c][0]=='MasterClip' else inv[c]):
                        if O[d][0]=='MasterClip': fora|={i for i in inv[d] if O[i][0]=='ClipProjectItem'}
tir=0
for k in O:
    if O[k][0] in('BinProjectItem','RootProjectItem'):
        def lista(m):
            global tir
            its=re.findall(r'<Item Index="\d+" ObjectURef="([^"]+)"/>',m.group(0)); bons=[i for i in its if i not in fora]; tir+=len(its)-len(bons)
            if len(its)==len(bons): return m.group(0)
            ind=re.search(r'\n(\t+)<Item ',m.group(0)); n=iter(range(len(bons)))
            return re.sub(r'\r?\n\t+<Item Index="\d+" ObjectURef="([^"]+)"/>',lambda x:'' if x.group(1) in fora else re.sub(r'Index="\d+"','Index="%d"'%next(n),x.group(0)),m.group(0))
        O[k][1]=re.sub(r'<Items Version="1">.*?</Items>',lista,O[k][1],flags=re.S); R[k]=refs(k)
v=alc([k for k in O if O[k][0]=='Project']); soltos=[k for k in O if k not in alc([k for k in O if O[k][0]=='Project'])] if False else None
# o que ja era solto no original continua: so sai o que a retirada soltou
R0dict={}; orig=set()
for m in pat.finditer(t): R0dict[m.group(3)]=[i for u,i in rf.findall(m.group(0))]
p=[k for k in O if O[k][0]=='Project']; orig=set(p)
while p:
    for y in R0dict[p.pop()]:
        if y in O and y not in orig: orig.add(y);p.append(y)
vivo=v|alc([k for k in O if k not in orig])
out=[];ult=0
for a,b,k in ordem:
    out.append(t[ult:a]); ult=b
    if k in vivo: out.append(O[k][1])
out.append(t[ult:]); n=''.join(out)
gzip.open(sai,'wb',6).write(n.encode('utf8'))
# conferencia, lendo de volta
z=gzip.open(sai).read().decode('utf8'); ids=set(re.findall(r'Object(?:U?)ID="([^"]+)"',z)); ids0=set(re.findall(r'Object(?:U?)ID="([^"]+)"',t))
queb={i for u,i in rf.findall(z)}-ids; queb0={i for u,i in rf.findall(t)}-ids0
import xml.etree.ElementTree as E; E.fromstring(z)
s2=[m.group(0) for m in pat.finditer(z) if m.group(1)=='Sequence']
print('objetos %d -> %d (%.0f%% menos); sequencias %d -> %d; itens de pasta tirados %d; XML %.0f -> %.0f MB'%(len(O),len(vivo),100-100*len(vivo)/len(O),len(S),len(s2),tir,len(t)/1e6,len(z)/1e6))
print('ligacoes quebradas novas:',len(queb-queb0),'| ja quebradas no original:',len(queb0)); print('ficaram:',[re.search(r'<Name>(.*?)</Name>',x).group(1) for x in s2])
