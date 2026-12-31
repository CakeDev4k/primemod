// Desfazer nest no Premiere de verdade: node desfazer-nest.mjs <pasta das imagens> <pasta para as fotos> [caso…] [--salvar]
// Com --salvar, no lugar das fotos: o projeto salvo depois de desfazer e depois do Ctrl+Z (salvar.mjs), numa cópia limpa.
// Reabre uma vez, com todos os casos juntos, e repete um caso logo depois de reabrir.
// Só em projeto "teste-parent…". Pede como o menu pede (um arquivo) e quem atende são o agente e a DLL.
import { execFileSync } from 'node:child_process';
import { abrir, dormir, exportado, fs, path } from './ponte.mjs';
import { provar, doPremiere, projetoLimpo, projetoDe } from './salvar.mjs';
const [midia, sai] = process.argv.slice(2, 4).map((d) => path.resolve(d).replace(/\\/g, '/')), so = process.argv.slice(4).filter((a) => a !== '--salvar'), salvar = process.argv.includes('--salvar'), P = abrir(); fs.mkdirSync(sai, { recursive: true });
let ruins = 0; const diz = (ok, t, x) => { if (!ok) ruins++; console.log(ok ? 'OK    ' : 'FALHOU', t, x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x)); };
const pid = execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process 'Adobe Premiere Pro').Id"], { encoding: 'utf8' }).trim(); if (!/^\d+$/.test(pid)) throw new Error('um Premiere só, por favor');
const dados = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), res = path.join(dados, `desfazer-nest-${pid}.txt`);
const pedir = async () => { fs.rmSync(res, { force: true }); const t = Date.now(); fs.writeFileSync(path.join(dados, 'pedidos', `desfazer-nest-${pid}-${t}`), ''); while (!fs.existsSync(res) && Date.now() - t < 40000) await dormir(80); await dormir(200); return fs.existsSync(res) ? { ...JSON.parse(fs.readFileSync(res, 'utf8')), ms: Date.now() - t } : { erro: 'o agente não respondeu' }; };
// 48 kHz, mono: um tom que não some.
function wav(f, s) { const n = 48000 * s, b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(6000 * Math.sin(i / 20), 44 + i * 2); fs.writeFileSync(f, b); }
const ES = `var MO="AE.ADBE Motion",OP="AE.ADBE Opacity";function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function item(n){var f=[app.project.rootItem],b,i;while(f.length){b=f.shift();for(i=0;i<b.children.numItems;i++){if(String(b.children[i].name)===n)return b.children[i];if(b.children[i].type===2)f.push(b.children[i]);}}return null;}
function tk(s){var z=new Time();z.seconds=s;return z;}
function co(c,m){for(var i=0;i<c.components.numItems;i++)if(String(c.components[i].matchName)===m)return c.components[i].properties;return null;}
function po(s,v,n,a,b){s.videoTracks[v].overwriteClip(item(n),tk(a).ticks);var c=no(s,v,a);c.end=tk(b);return no(s,v,a);}
function no(s,v,a){var l=s.videoTracks[v].clips,i;for(i=0;i<l.numItems;i++)if(Math.abs(l[i].start.seconds-a)<0.02)return l[i];return null;}
function an(c,p,k){var i,t;p.setTimeVarying(true);for(i=0;i<k.length;i++){t=tk(c.inPoint.seconds+k[i][0]);p.addKey(t);p.setValueAtKey(t,k[i][1],true);}if(k.suave)for(i=0;i<k.length;i++)p.setInterpolationTypeAtKey(tk(c.inPoint.seconds+k[i][0]),5,true);}
function ef(s,v,a,m){app.project.openSequence(s.sequenceID);var t=qe.project.getActiveSequence().getVideoTrackAt(v),i,u;for(i=0;i<t.numItems;i++){u=t.getItemAt(i);if(String(u.type)==="Clip"&&Math.abs(u.start.secs-a)<0.02)u.addVideoEffect(qe.project.getVideoEffectByName(m,true));}return co(no(s,v,a),m);}
function ver(s){var r=[],t,i,j,c,q,o,ts=[s.videoTracks,s.audioTracks];for(q=0;q<2;q++)for(t=0;t<ts[q].numTracks;t++)for(i=0;i<ts[q][t].clips.numItems;i++){c=ts[q][t].clips[i];o=[];for(j=0;j<c.components.numItems;j++)o.push(String(c.components[j].matchName).replace("AE.ADBE ",""));r.push((q?"A":"V")+(t+1)+" "+c.name+" "+c.start.seconds.toFixed(2)+"-"+c.end.seconds.toFixed(2)+(c.disabled?" off":"")+" ["+o.join()+"]");}return r;}`;
const js = (c) => P.js(ES + c), M = 'D' + String(Date.now()).slice(-6), J = JSON.stringify;
const foto = async (nome, s) => { const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true }); fs.rmSync(f.slice(0, -4), { force: true }); await js(`var s=app.project.activeSequence;s.setPlayerPosition(tk(${s}).ticks);var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${J(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); return exportado(f); };
// Pontos diferentes, e a maior diferença.
const muda = (a, b) => execFileSync('python', ['-I', '-c', "import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert('RGB') for f in sys.argv[1:]]\nd=ImageChops.difference(a,b)\np=[max(x) for x in d.get_flattened_data()]\nprint(sum(1 for x in p if x>24),max(p))", a, b], { encoding: 'utf8' }).trim().split(' ').map(Number);

const devolver = salvar ? await projetoLimpo(P, await projetoDe(P)) : null, disco = salvar ? doPremiere(P, sai) : null, falhou = (l) => { for (const x of l.slice(0, 30)) console.log('       ' + x); };
try {
wav(`${sai}/${M}.wav`, 12);
await js(`var l=[],n=${J(['fundo', 'pai', 'filho', 'boneco'])},i;for(i=0;i<n.length;i++)if(!item(n[i]+".png"))l.push(${J(midia + '/')}+n[i]+".png");l.push(${J(`${sai}/${M}.wav`)});app.project.importFiles(l,true,app.project.rootItem,false);return 1;`);

// Cada caso: o nest por dentro (n), o que o clipe dele tem (c, na faixa V2 de 3 a 8 s, entrando em 2 s), e o que se espera.
const DENTRO = `var a=po(n,0,"boneco.png",0,10),b=po(n,1,"filho.png",1,9),d=po(n,2,"pai.png",3,6),k=[[1,[0.3,0.4]],[6,[0.7,0.6]]];co(a,MO)[1].setValue(60,true);k.suave=1;an(b,co(b,MO)[0],k);an(b,co(b,MO)[4],[[0,0],[7,90]]);co(b,MO)[1].setValue(40,true);co(d,MO)[1].setValue(30,true);co(d,MO)[0].setValue([0.25,0.7],true);ef(n,1,1,"AE.ADBE Gaussian Blur 2")[0].setValue(12,true);`;
const CASOS = {
  neutro: { n: DENTRO + `n.audioTracks[0].overwriteClip(item(${J(M + '.wav')}),"0");`, c: '', certo: (l) => l.filter((x) => /^A/.test(x)).length === 1 },
  parado: { n: DENTRO.replace(/an\([^;]*;/g, ''), c: 'co(c,MO)[0].setValue([0.4,0.6],true);co(c,MO)[1].setValue(55,true);co(c,MO)[4].setValue(20,true);co(c,OP)[0].setValue(100,true);', certo: (l) => !l.some((x) => /Geometry2/.test(x)) },
  animado: { solto: 5000, n: DENTRO, c: 'var k=[[0.5,[0.3,0.5]],[4,[0.65,0.45]]];k.suave=1;an(c,co(c,MO)[0],k);k=[[0,40],[4.5,90]];k.suave=1;an(c,co(c,MO)[1],k);an(c,co(c,MO)[4],[[1,-10],[4,25]]);an(c,co(c,OP)[0],[[0,20],[1,100]]);', certo: (l) => l.filter((x) => /Geometry2/.test(x)).length === 3 },
  efeito: { n: DENTRO.split(',b=')[0] + ';co(a,MO)[1].setValue(60,true);', c: 'an(c,co(c,MO)[1],[[0,40],[4.5,90]]);var e=ef(s,1,3,"AE.ADBE Gaussian Blur 2");c=no(s,1,3);an(c,e[0],[[0,0],[4,60]]);', certo: (l) => l.some((x) => /Geometry2,Gaussian Blur 2/.test(x)) },
  // Quadro do nest menor que o da timeline, com um clipe animado e outro parado dentro.
  tamanho: { solto: 5000, n: 'var g=n.getSettings();g.videoFrameWidth=1080;g.videoFrameHeight=1080;g.previewFrameWidth=1080;g.previewFrameHeight=1080;n.setSettings(g);' + DENTRO, c: 'an(c,co(c,MO)[1],[[0,40],[4.5,70]]);an(c,co(c,MO)[0],[[0,[0.4,0.5]],[4.5,[0.6,0.5]]]);', certo: (l) => l.filter((x) => /Geometry2/.test(x)).length === 3 },
  // Volume e opacidade animados dos dois lados, faixa escondida, transição e um nest dentro do outro.
  misto: { n: `var a=po(n,0,"boneco.png",0,5),b=po(n,0,"filho.png",5,10),h=po(n,1,"pai.png",0,10),u;co(a,MO)[1].setValue(60,true);co(b,MO)[1].setValue(60,true);an(a,co(a,OP)[0],[[2,30],[4,100]]);n.videoTracks[1].setMute(1);app.project.createNewSequenceFromClips(${J(M + ' fundo')},[item("filho.png")],r);u=acha(${J(M + ' fundo')});u.videoTracks[0].clips[0].end=tk(12);n.videoTracks[2].overwriteClip(u.projectItem,tk(1).ticks);u=no(n,2,1);co(u,MO)[1].setValue(20,true);co(u,MO)[0].setValue([0.12,0.2],true);an(u,co(u,MO)[4],[[1,0],[6,80]]);n.audioTracks[0].overwriteClip(item(${J(M + '.wav')}),"0");`, c: 'an(c,co(c,OP)[0],[[0,100],[4,40]]);', certo: (l) => l.some((x) => /pai\.png 3\.00-8\.00 off/.test(x)) && l.some((x) => / fundo 3\.00-8\.00/.test(x)) },
  // O texto do projeto de teste (sequência Nested Sequence 01), dentro de um nest animado.
  texto: { de: 'Nested Sequence 01', em: 15.9, solto: 5000, n: '', c: 'an(c,co(c,MO)[1],[[0,60],[4.5,120]]);an(c,co(c,MO)[4],[[0,0],[4.5,30]]);', certo: (l) => l.some((x) => /Text|Capsule|Graphic/.test(x)) },
  // Nest desligado: os clipes que saem dele também não podem aparecer.
  desligado: { n: DENTRO, c: 'c.disabled=true;', certo: (l) => l.filter((x) => /^V[2-9] (boneco|filho|pai)\.png 3\.00-/.test(x)).every((x) => / off/.test(x)) },
  direto: { n: 'var a=po(n,0,"fundo.png",0,10);', c: 'an(c,co(c,MO)[1],[[0,40],[4.5,90]]);an(c,co(c,MO)[0],[[0,[0.2,0.2]],[4.5,[0.6,0.6]]]);', certo: (l) => l.filter((x) => /fundo/.test(x)).length === 2 && !l.some((x) => /^A/.test(x)) },
};
// Antes do 25.6 não há o gravador: o nest com o Movimento animado é recusado, e nada pode mudar. No 2020 o script não desliga um clipe: o que
// estava em faixa escondida fica só dentro do nest, com aviso, e o caso "desligado" não dá para montar.
const [V1, V2] = (P.versao || await P.js('return String(app.version);')).split('.').map(Number), semGravador = V1 < 25 || (V1 === 25 && V2 < 6);
if (semGravador) CASOS.texto.c = 'co(c,MO)[1].setValue(60,true);';
// Os 5 segundos que terminam junto com o último texto: o lugar dele muda de um projeto de teste para outro.
{ const fim = await js('var s=acha("Nested Sequence 01"),f=0,i,j,c;if(s)for(i=0;i<s.videoTracks[0].clips.numItems;i++){c=s.videoTracks[0].clips[i];for(j=0;j<c.components.numItems;j++)if(String(c.components[j].matchName)==="AE.ADBE Text")f=c.end.seconds;}return f;'); CASOS.texto.em = Math.max(.0001, fim - 5.05); }
if (V1 < 15) { delete CASOS.desligado; CASOS.misto.certo = (l) => !l.some((x) => /^V[2-4] pai\.png/.test(x)) && l.some((x) => / fundo 3\.00-8\.00/.test(x)); }
// Um clipe só e parado dentro do nest não precisa do gravador: o movimento passa direto para ele. Se passar, é provado como os outros.
const recusa = (k) => semGravador && /an\(c,co\(c,MO\)/.test(k.c);
const fila = Object.keys(CASOS).filter((n) => !so.length || so.includes(n));
if (salvar) fila.push('reabrir', fila.includes('direto') && !semGravador ? 'direto' : fila[0]);
for (const [vez, nome] of fila.entries()) {
  if (nome === 'reabrir') { console.log('-- reabrir, com todos os casos juntos'); falhou(await provar({ ...disco, diz: (ok, t) => diz(ok, t) })); continue; }
  const k = CASOS[nome], vezes = fila.indexOf(nome) === vez ? '' : ' de novo';
  console.log('--', nome + vezes);
  const N = `${M} ${nome}${vezes}`, C = `${M} casa ${nome}${vezes}`;
  await js(`var r=app.project.rootItem,n,s,c;${k.de ? `var ja={},qi,qs=app.project.sequences;for(qi=0;qi<qs.numSequences;qi++)ja[String(qs[qi].sequenceID)]=1;s=acha(${J(k.de)});s.clone();for(qi=0;qi<qs.numSequences;qi++)if(!ja[String(qs[qi].sequenceID)])n=qs[qi];n.name=${J(N)};` : `app.project.createNewSequenceFromClips(${J(N)},[item("fundo.png")],r);n=acha(${J(N)});n.videoTracks[0].clips[0].remove(false,false);`}${k.n}
app.project.createNewSequenceFromClips(${J(C)},[item("fundo.png")],r);s=acha(${J(C)});app.project.openSequence(s.sequenceID);s.videoTracks[0].clips[0].end=tk(12);
/* As imagens antes do nest: entram com a duração das preferências, e o que passasse do lugar delas o cobriria. */ po(s,1,"filho.png",8,10);po(s,1,"filho.png",1,3);n.projectItem.setInPoint(${k.em || 2},4);n.projectItem.setOutPoint(${(k.em || 2) + 5},4);s.videoTracks[1].overwriteClip(n.projectItem,tk(3).ticks);n.projectItem.clearInPoint();n.projectItem.clearOutPoint();
c=po(s,2,"pai.png",0,12);co(c,MO)[1].setValue(10,true);co(c,MO)[0].setValue([0.9,0.1],true);c=no(s,1,3);${k.c}
app.project.openSequence(s.sequenceID);return 1;`);
  if (salvar && recusa(k) && nome !== 'direto') { console.log('--     nest animado precisa do 25.6: nada para salvar'); continue; }
  if (salvar) {
    const ver = async () => J(await js(`return ver(acha(${J(C)}));`)), era = await ver();
    const l = await provar({
      salva: disco.salva, diz: (ok, t) => diz(ok, t),
      faz: async () => { await js(`var s=acha(${J(C)}),l,i;app.project.openSequence(s.sequenceID);l=s.getSelection();for(i=0;l&&i<l.length;i++)l[i].setSelected(false,true);no(s,1,3).setSelected(true,true);return 1;`); const r = await pedir(); if (r.erro) throw new Error('o mod recusou: ' + r.erro); const v = JSON.parse(await ver()); diz(!v.some((x) => x.includes(N)) && k.certo(v), 'os clipes entraram no lugar do nest', '\n       ' + v.join('\n       ')); },
      desfaz: async () => { let n = 0; for (; n < 12; n++) { const a = await ver(); let b = a; await P.js('qe.project.undo();return 1;'); for (const t = Date.now(); b === a && Date.now() - t < 400;) { await dormir(30); b = await ver(); } if (b === era) break; } diz(n < 12, 'Ctrl+Z traz o nest de volta', (n + 1) + ' vez(es)'); },
    }).catch((e) => { const certo = recusa(k) && /25\.6/.test(e.message); diz(certo, certo ? 'nest animado: diz que precisa do 25.6, e não há nada para salvar' : e.message); return []; });
    falhou(l);
    continue;
  }
  const antes = await js(`return ver(acha(${J(C)}));`), f = [await foto(nome + '-antes-4', 4.4), await foto(nome + '-antes-7', 6.8)];
  await js(`var s=acha(${J(C)}),l=s.getSelection(),i;for(i=0;l&&i<l.length;i++)l[i].setSelected(false,true);no(s,1,3).setSelected(true,true);return 1;`);
  // As marcas dos arquivos no projeto: uma imagem que perde a saída entra com 12 h da próxima vez.
  const marcas = () => js('var b=app.project.rootItem.children,i,l=[];for(i=0;i<b.numItems;i++)if(b[i].type===1&&!b[i].isSequence())l.push(b[i].name+" "+b[i].getInPoint().ticks+" "+b[i].getOutPoint().ticks);return l.join();'), m0 = await marcas();
  const seqs = await js('return app.project.sequences.numSequences;'), u0 = await js('return qe.project.undoStackIndex();'), r = await pedir();
  if (recusa(k) && r.erro) diz(/25\.6/.test(r.erro), 'nest animado: diz que precisa do 25.6', r); else diz(!r.erro, 'desfez', r);
  if (r.erro) { diz(J(await js(`return ver(acha(${J(C)}));`)) === J(antes), 'e a timeline voltou como era'); continue; }
  const depois = await js(`return ver(acha(${J(C)}));`); console.log('       ' + depois.join('\n       '));
  diz(!depois.some((x) => x.includes(N)) && k.certo(depois), 'os clipes entraram no lugar do nest');
  diz(['1.00-3.00', '8.00-10.00'].every((t) => depois.some((x) => x.startsWith('V2 filho.png ' + t))), 'os vizinhos não mudaram');
  diz((await js('return app.project.sequences.numSequences;')) === seqs, 'nenhuma sequência sobrou');
  const d = [muda(f[0], await foto(nome + '-depois-4', 4.4)), muda(f[1], await foto(nome + '-depois-7', 6.8))]; // Beirada com desfoque que passa pelo Transform fica 1 ponto mais macia: é o Premiere desenhando duas vezes. Fora do lugar seriam dezenas de milhares.
  diz(d.every(([n]) => n < (k.solto || 400)), 'a imagem é a mesma: [pontos diferentes, maior diferença]', d);
  let n = 0; for (; n < 12; n++) { const a = await js('return qe.project.undoStackIndex();'); await P.js('qe.project.undo();return 1;'); for (let i = 0; i < 20 && (await js('return qe.project.undoStackIndex();')) === a; i++) await dormir(40); if (J(await js(`return ver(acha(${J(C)}));`)) === J(antes)) break; }
  diz(n < 12, 'Ctrl+Z traz o nest de volta', (n + 1) + ' vez(es)');
  diz(await marcas() === m0, 'e os arquivos do projeto ficaram com as marcas de antes');
}
} catch (e) { diz(false, e.message); }
if (devolver) await devolver().catch((e) => diz(false, e.message));
// O que esta prova criou sai do projeto: em vinte rodadas ficavam 280 sequências, e o Premiere pesava por causa delas.
else await js(`var i,s,b=app.project.rootItem,l=[],d;for(i=app.project.sequences.numSequences-1;i>=0;i--){s=app.project.sequences[i];if(String(s.name)==="Parent bancada")app.project.openSequence(s.sequenceID);}for(i=app.project.sequences.numSequences-1;i>=0;i--){s=app.project.sequences[i];if(String(s.name).indexOf(${J(M)})===0)app.project.deleteSequence(s);}for(i=0;i<b.children.numItems;i++)if(String(b.children[i].name).indexOf(${J(M)})===0)l.push(b.children[i]);if(l.length){d=b.createBin(${J(M)});for(i=0;i<l.length;i++)l[i].moveBin(d);d.deleteBin();}return 1;`).catch((e) => console.log('sobrou no projeto: ' + e.message));
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
