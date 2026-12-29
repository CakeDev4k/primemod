// Duplicar nest no Premiere de verdade: node duplicar-nest.mjs <pasta das imagens> <pasta para as fotos>
// Só em projeto "teste-parent…". Pede como o menu pede (um arquivo) e quem atende é o agente.
import { execFileSync } from 'node:child_process';
import { abrir, dormir, fs, path } from './ponte.mjs';
const [midia, sai] = process.argv.slice(2).map((d) => path.resolve(d).replace(/\\/g, '/')), P = abrir(); fs.mkdirSync(sai, { recursive: true });
let ruins = 0; const diz = (ok, t, x) => { if (!ok) ruins++; console.log(ok ? 'OK    ' : 'FALHOU', t, x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x)); };
const pid = execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process 'Adobe Premiere Pro').Id"], { encoding: 'utf8' }).trim(); if (!/^\d+$/.test(pid)) throw new Error('um Premiere só, por favor');
const pedidos = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos');
const pedir = async () => { const f = path.join(pedidos, `duplicar-nest-${pid}-${Date.now()}`), t = Date.now(), n = await P.js('return qe.project.undoStackIndex();'); fs.writeFileSync(f, ''); for (let i = 0, u = n; i < 40; i++) { await dormir(250); const h = await P.js('return qe.project.undoStackIndex();'); if (h !== n && h === u) break; u = h; } return Date.now() - t; };
const ES = `function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function item(n){var f=[app.project.rootItem],b,i;while(f.length){b=f.shift();for(i=0;i<b.children.numItems;i++){if(String(b.children[i].name)===n)return b.children[i];if(b.children[i].type===2)f.push(b.children[i]);}}return null;}
function tk(s){var z=new Time();z.seconds=s;return z;}
function rt(c){var r=[c.start.ticks,c.end.ticks,c.inPoint.ticks,c.outPoint.ticks,c.getSpeed()],i,j,k,n,p;for(i=0;i<c.components.numItems;i++){r.push(c.components[i].matchName);for(j=0;j<c.components[i].properties.numItems;j++){p=c.components[i].properties[j];try{if(p.isTimeVarying()){k=p.getKeys();for(n=0;n<k.length;n++)r.push(k[n].ticks+"="+p.getValueAtKey(k[n]));}else r.push(String(p.getValue()));}catch(e){r.push("?");}}}return r.join("|");}
function org(c){return String(c.projectItem.name)+"#"+c.projectItem.nodeId;}`;
const js = (c) => P.js(ES + c), M = 'N' + String(Date.now()).slice(-6), dentro = M + ' fundo', nest = M + ' olho', casa = M + ' short';
const foto = async (nome, s) => { const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true }); await P.js(`var s=app.project.activeSequence,z=new Time();z.seconds=${s};s.setPlayerPosition(z.ticks);var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${JSON.stringify(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); for (let i = 0, a = -1; i < 60; i++) { await dormir(150); const n = fs.existsSync(f) ? fs.statSync(f).size : 0; if (n && n === a) break; a = n; } return f; };
const muda = (a, b) => Number(execFileSync('python', ['-I', '-c', "import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert('RGBA') for f in sys.argv[1:]]\nprint(sum(1 for p in ImageChops.difference(a,b).get_flattened_data() if max(p)>16))", a, b], { encoding: 'utf8' }));

// fundo (nest de dentro) → olho (animado, com áudio) → short, com o mesmo nest cortado em dois lugares.
await js(`if(!item("filho.png"))app.project.importFiles([${JSON.stringify(midia + '/fundo.png')},${JSON.stringify(midia + '/pai.png')},${JSON.stringify(midia + '/filho.png')}],true,app.project.rootItem,false);
var r=app.project.rootItem,a,b,s,c,p,q;
app.project.createNewSequenceFromClips(${JSON.stringify(dentro)},[item("filho.png")],r);a=acha(${JSON.stringify(dentro)});a.videoTracks[0].clips[0].end=tk(10);
app.project.createNewSequenceFromClips(${JSON.stringify(nest)},[a.projectItem],r);b=acha(${JSON.stringify(nest)});c=b.videoTracks[0].clips[0];p=c.components[1].properties[0];
for(q=0;q<c.components.numItems;q++)if(c.components[q].matchName==="AE.ADBE Motion")p=c.components[q].properties[0];
p.setTimeVarying(true);p.addKey(tk(0));p.setValueAtKey(tk(0),[0.3,0.5],true);p.addKey(tk(8));p.setValueAtKey(tk(8),[0.7,0.5],true);
app.project.createNewSequenceFromClips(${JSON.stringify(casa)},[item("fundo.png")],r);s=acha(${JSON.stringify(casa)});app.project.openSequence(s.sequenceID);s.videoTracks[0].clips[0].end=tk(20);return 1;`);
await js(`var s=acha(${JSON.stringify(casa)}),b=acha(${JSON.stringify(nest)}),i,j,c;b.projectItem.setInPoint(2,4);b.projectItem.setOutPoint(7,4);s.videoTracks[1].overwriteClip(b.projectItem,"0");s.videoTracks[1].overwriteClip(b.projectItem,tk(10).ticks);b.projectItem.clearInPoint();b.projectItem.clearOutPoint();return 1;`);
await js(`var s=acha(${JSON.stringify(casa)}),i,j,c,q=qe.project.getActiveSequence(),t=q.getVideoTrackAt(1),u=null;for(i=0;i<t.numItems;i++)if(String(t.getItemAt(i).type)==="Clip")u=t.getItemAt(i);u.addVideoEffect(qe.project.getVideoEffectByName("AE.ADBE Geometry2",true));
c=s.videoTracks[1].clips[1];for(i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Motion"){j=c.components[i].properties[1];j.setTimeVarying(true);j.addKey(tk(2));j.setValueAtKey(tk(2),50,true);j.addKey(tk(6));j.setValueAtKey(tk(6),80,true);}return 1;`);
// Marcas da pessoa no nest: têm de continuar nos dois. O Out fica antes do corte do clipe.
const marca = (b) => js(`var s=acha(${JSON.stringify(casa)}),it=s.videoTracks[1].clips[1].projectItem;${b ? 'it.setInPoint(0.4,4);it.setOutPoint(1.2,4);' : ''}return [it.getInPoint().seconds.toFixed(2),it.getOutPoint().seconds.toFixed(2)].join();`);
const m0 = await marca(true);
const estado = () => js(`var s=acha(${JSON.stringify(casa)}),v=s.videoTracks[1].clips,q=app.project.sequences,au=[],i,j,l=[];for(i=0;i<s.audioTracks.numTracks;i++)for(j=0;j<s.audioTracks[i].clips.numItems;j++)au.push([org(s.audioTracks[i].clips[j]),rt(s.audioTracks[i].clips[j])]);for(i=0;i<q.numSequences;i++)l.push(String(q[i].name));return {o:[org(v[0]),org(v[1])],r:[rt(v[0]),rt(v[1])],n:[v[0].name,v[1].name],au:au,l:l,ativa:String(app.project.activeSequence.name),un:qe.project.undoStackIndex()};`);
const e0 = await estado(); console.log('       cena:', e0.o, 'áudio', e0.au.length);
const f1 = await foto('1-antes', 3), f2 = await foto('2-antes', 12);
await js(`var s=acha(${JSON.stringify(casa)});s.videoTracks[1].clips[0].setSelected(false,true);s.videoTracks[1].clips[1].setSelected(true,true);return s.getSelection().length;`);
const ms = await pedir(), e1 = await estado(); console.log('       levou', ms, 'ms, passos de Ctrl+Z:', e1.un - e0.un);
diz(e1.o[0] === e0.o[0] && e1.o[1] !== e0.o[1], 'só o clipe escolhido trocou de nest', e1.o);
diz(e1.r[0] === e0.r[0] && e1.r[1] === e0.r[1], 'corte, efeitos e keyframes iguais'); diz(await marca() === m0, 'as marcas de In e Out do nest vieram iguais', m0); diz(e1.ativa === e0.ativa, 'a timeline continua aberta', e1.ativa);
diz(e1.l.length === e0.l.length + 2, 'duas cópias: o nest e o de dentro', e1.l.filter((n) => !e0.l.includes(n))); console.log('       nome do clipe:', e1.n);
const aMudou = e1.au.filter((a, i) => a[0] !== e0.au[i][0]); diz(e0.au.length < 2 || (aMudou.length === e0.au.length / 2 && aMudou.every((a) => a[0] === e1.o[1])), 'o áudio ligado foi junto', e1.au.map((a) => a[0])); diz(e1.au.every((a, i) => a[1] === e0.au[i][1]), 'áudio com o mesmo corte');
diz(muda(f2, await foto('2-depois', 12)) === 0, 'a imagem do clipe duplicado ficou igual');

// Mexer na cópia, e no nest de dentro dela, não muda o original.
await js(`var s=acha(${JSON.stringify(casa)}),v=s.videoTracks[1].clips[1],q=app.project.sequences,i,c,k,d;for(i=0;i<q.numSequences;i++)if(String(q[i].projectItem.nodeId)===String(v.projectItem.nodeId))c=q[i];c=c.videoTracks[0].clips[0];for(i=0;i<q.numSequences;i++)if(String(q[i].projectItem.nodeId)===String(c.projectItem.nodeId))d=q[i];d=d.videoTracks[0].clips[0];for(k=0;k<d.components.numItems;k++)if(d.components[k].matchName==="AE.ADBE Motion")d.components[k].properties[4].setValue(30,true);return 1;`); await dormir(500);
diz(muda(f2, await foto('2-mexido', 12)) > 500, 'mexer no nest de dentro da cópia aparece na cópia'); diz(muda(f1, await foto('1-mexido', 3)) === 0, 'e o original não mudou');

// Desfazer devolve o clipe ao nest de antes.
const un = (await estado()).un; for (let i = 0; i < un - e0.un; i++) { const h = (await estado()).un; await P.js('qe.project.undo();return 1;'); for (let k = 0; k < 20 && (await estado()).un === h; k++) await dormir(50); }
const e2 = await estado(); diz(e2.o[1] === e0.o[1] && e2.r[1] === e0.r[1], 'Ctrl+Z devolve o clipe ao nest original', e2.o);
// Clipe que não é nest: avisa e não faz nada.
await js(`var s=acha(${JSON.stringify(casa)});s.videoTracks[1].clips[1].setSelected(false,true);s.videoTracks[0].clips[0].setSelected(true,true);return 1;`); const e3 = await estado(); fs.writeFileSync(path.join(pedidos, `duplicar-nest-${pid}-${Date.now()}`), ''); await dormir(1500); const e4 = await estado();
diz(e4.l.length === e3.l.length && e4.o.join() === e3.o.join(), 'imagem comum: nada acontece');
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
