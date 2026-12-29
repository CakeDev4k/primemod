import gzip,re,os,glob,collections,sys
# uso: python grafo.py projeto.prproj
f=sys.argv[1]
ab=re.compile(rb'^\t<([A-Za-z0-9_.]+) Object(U?ID)="([^"]+)"'); rf=re.compile(rb'Object(U?)Ref="([^"]+)"')
cls={};refs=collections.defaultdict(list);nome={};cur=None
with gzip.open(f,'rb') as g:
    for l in g:
        m=ab.match(l)
        if m: cur=m.group(3); cls[cur]=m.group(1).decode()
        elif l.startswith(b'\t</'): cur=None
        elif cur:
            for x in rf.finditer(l): refs[cur].append(x.group(2))
            if b'<Name>' in l and cls[cur]=='Sequence': nome[cur]=re.sub(rb'<[^>]+>',b'',l).strip().decode('utf8','replace')
seqs=[k for k in cls if cls[k]=='Sequence']
# de uma sequencia: tudo que ela alcanca, sem subir ao projeto
para={'Project','RootProjectItem','BinProjectItem','ProjectSettings','WorkspaceSettings'}
def alc(s):
    v={s};p=[s]
    while p:
        for y in refs[p.pop()]:
            if y in cls and y not in v and cls[y] not in para: v.add(y);p.append(y)
    return v
A={s:alc(s) for s in seqs}
dentro=set()
for s in seqs: dentro|={x for x in A[s] if x!=s and cls[x]=='Sequence'}
raiz=[s for s in seqs if s not in dentro]
tot=len(cls); uni=set().union(*A.values()); print('objetos',tot,'| em alguma sequencia',len(uni),'| sequencias',len(seqs),'| que ninguem usa dentro de outra',len(raiz))
c=collections.Counter()
for s in raiz:
    for x in A[s]: c[x]+=1
for s in sorted(raiz,key=lambda s:-len(A[s]))[:26]: print('%7d objetos (%4.1f%%), so dela %6d  %s [%d nests]'%(len(A[s]),100*len(A[s])/tot,sum(c[x]==1 for x in A[s]),nome.get(s,'?'),sum(cls[x]=='Sequence' for x in A[s])-1))
print('raizes chamadas Nested/nest:',sum('nest' in nome.get(s,'').lower() for s in raiz),'com',len(set().union(*[A[s] for s in raiz if 'nest' in nome.get(s,'').lower()] or [set()])),'objetos')
