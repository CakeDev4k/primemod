// O mod de aninhar no Premiere de verdade: node aninhar.mjs <pasta> <deixar|mover|cancelar> <trilha> <clipe[,clipe]> [abrir]
// Só em projeto "teste-parent…". Abre a janela pelo menu, escolhe por mensagem, e compara clipe e imagem.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { abrir, dormir, fs, path } from './ponte.mjs';
const [pasta, modo, trilha, quais, abre] = process.argv.slice(2), P = abrir(), ps = fileURLToPath(new URL('./aninhar.ps1', import.meta.url));
const janela = (...a) => { const r = JSON.parse(execFileSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', ps, ...a.map(String)], { encoding: 'utf8', windowsHide: true })); if (r.erro) throw new Error(r.erro); return r; };
let ruins = 0; const diz = (ok, t, x) => { if (!ok) ruins++; console.log(ok ? 'OK    ' : 'FALHOU', t, x === undefined ? '' : JSON.stringify(x)); };
const I = quais.split(',').map(Number), t = Number(trilha);
const foto = (c) => P.js(`var s=app.project.activeSequence,c=${c},i,j,k,p,solto=${solto},de=solto?Number(c.inPoint.ticks):0,r=[c.start.ticks,solto?"":c.end.ticks,solto?"":c.inPoint.ticks,solto?"":c.outPoint.ticks,c.getSpeed()],ks;for(i=0;i<c.components.numItems;i++){if(solto&&c.components[i].matchName==="AE.ADBE Capsule"||${I.length > 1}&&!/Motion|Opacity/.test(c.components[i].matchName))continue;r.push(c.components[i].matchName);for(j=0;j<c.components[i].properties.numItems;j++){p=c.components[i].properties[j];try{if(p.isTimeVarying()){ks=p.getKeys();for(k=0;k<ks.length;k++)r.push(Math.round((Number(ks[k].ticks)-de)/254016000)+"="+p.getValueAtKey(ks[k]));for(k=0;k<9;k++){var x=new Time();x.ticks=String(Math.round(Number(c.inPoint.ticks)+(Number(c.outPoint.ticks)-Number(c.inPoint.ticks))*k/9));r.push(String(p.getValueAtTime(x)));}}else r.push(String(p.getValue()));}catch(e){r.push("?");}}}return {r:r,nome:c.name,item:c.projectItem.name,seq:c.projectItem.isSequence(),id:c.nodeId};`);
const clipe = `s.videoTracks[${t}].clips[${I[0]}]`;
const quadro = async (n) => { const f = path.join(pasta, n + '.png').replace(/\\/g, '/'); try { fs.unlinkSync(f); } catch { /* primeira vez */ } await P.js(`var s=app.project.activeSequence,z=new Time();z.seconds=${meio};s.setPlayerPosition(z.ticks);var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${JSON.stringify(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); for (let i = 0; i < 60 && !fs.existsSync(f); i++) await dormir(250); await dormir(500); return f; };
const geral = () => P.js(`var q=app.project.sequences,i,l=[];for(i=0;i<q.numSequences;i++)l.push([q[i].sequenceID,q[i].name,q[i].frameSizeHorizontal+"x"+q[i].frameSizeVertical]);return {l:l,ativa:app.project.activeSequence.name,un:qe.project.undoStackIndex()};`);
// O item do menu só vale com a timeline em foco, e o script não dá foco: quem dá é Window > Timelines.
const seq = JSON.stringify((await geral()).ativa);
janela('-acao', 'timeline'); await P.js(`var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===${seq}){app.project.openSequence(q[i].sequenceID);break;}return 1;`); await dormir(800);
const meio = await P.js(`var s=app.project.activeSequence,c=${clipe};return (c.start.seconds+c.end.seconds)/2;`); // o mesmo instante antes e depois
// Template e vários clipes passam a contar o corte do zero: aí os keyframes são comparados pelo começo do clipe.
const solto = I.length > 1 || await P.js(`return !!app.project.activeSequence.videoTracks[${t}].clips[${I[0]}].isMGT();`);
const g0 = await geral(), f0 = await foto(clipe);
// O primeiro quadro pode sair como "Media pending": vale quando dois seguidos são iguais.
let q0 = await quadro('antes'); for (let i = 0, v = null; i < 6; i++) { const n = fs.readFileSync(q0); if (i > 1 && v.equals(n)) break; v = n; await dormir(900); q0 = await quadro('antes'); }
await P.js(`var s=app.project.activeSequence,a,b,I=[${I}],sim;for(a=0;a<s.videoTracks.numTracks;a++)for(b=0;b<s.videoTracks[a].clips.numItems;b++){sim=false;if(a===${t})for(var k=0;k<I.length;k++)if(I[k]===b)sim=true;if(sim||s.videoTracks[a].clips[b].isSelected())s.videoTracks[a].clips[b].setSelected(sim,true);}for(a=0;a<s.audioTracks.numTracks;a++)for(b=0;b<s.audioTracks[a].clips.numItems;b++)if(s.audioTracks[a].clips[b].isSelected())s.audioTracks[a].clips[b].setSelected(false,true);return 1;`);
let w = janela('-acao', 'nest');
if (!w.nossa && !w.dela) { console.log('o comando não abriu janela'); P.fechar(); process.exit(1); }
diz(w.nossa && w.nossa.visivel && !w.nossa.escondida, 'a nossa janela está à vista', w);
if (w.dela) diz(w.dela.x + w.dela.l < w.nossa?.x, 'a do Premiere está fora do caminho');
await dormir(800); w = janela('-acao', 'foto', '-sai', path.join(pasta, 'janela-' + modo + '.png')); diz(/\d$/.test(w.nome || ''), 'o nome veio preenchido com a janela aberta', w.nome);
if (!w.nossa) { console.log('sem janela: paro'); P.fechar(); process.exit(1); }
if (modo === 'deixar') janela('-acao', 'clicar', '-x', 40, '-y', 75); if (modo === 'mover') janela('-acao', 'clicar', '-x', 40, '-y', 155);
if (abre) janela('-acao', 'clicar', '-x', 40, '-y', 238);
w = modo === 'cancelar' ? janela('-acao', 'clicar', '-x', 390, '-y', 294) : janela('-acao', 'clicar', '-x', 290, '-y', 294);
for (let i = 0; i < 8 && (w.nossa || w.dela); i++) { await dormir(500); w = janela('-acao', 'ver'); }
diz(!w.nossa && !w.dela && w.livre, 'fechou tudo e o Premiere está livre', w);
if (w.dela || !w.livre) { P.fechar(); process.exit(1); }
// Pronto quando a origem do clipe já é uma sequência e nada mais entra no histórico.
const t0 = Date.now(); let ult = -1; for (let i = 0; i < 40; i++) { await dormir(700); const [o, u] = await P.js(`var c=app.project.sequences,s=null,i;for(i=0;i<c.numSequences;i++)if(String(c[i].sequenceID)===${JSON.stringify(g0.l.find((x) => x[1] === g0.ativa)[0])})s=c[i];c=${clipe};return [!!(c&&c.projectItem&&c.projectItem.isSequence()),qe.project.undoStackIndex()];`); if ((o || modo === 'cancelar' || i > 14) && u === ult) break; ult = u; }
console.log('       levou até', Date.now() - t0, 'ms');
const g1 = await geral(), novas = g1.l.filter((x) => !g0.l.some((y) => y[0] === x[0]));
diz(novas.length === (modo === 'cancelar' ? 0 : 1), 'sequências novas', novas); console.log('       ativa:', g1.ativa, '| histórico', g0.un, '->', g1.un);
await P.js(`var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(q[i].sequenceID===${JSON.stringify(g0.l.find((x) => x[1] === g0.ativa)[0])})app.project.openSequence(q[i].sequenceID);return 1;`);
const f1 = await foto(clipe), q1 = await quadro('depois');
if (modo !== 'mover') { const d = f0.r.map((x, i) => [i, x, f1.r[i]]).filter((x) => x[1] !== x[2]); diz(!d.length && f0.r.length === f1.r.length, 'corte, velocidade, efeitos e keyframes iguais', d.slice(0, 6)); }
console.log('       origem:', f0.item, '->', f1.item, f1.seq);
const dif = execFileSync('python', ['-c', 'import sys;from PIL import Image,ImageChops,ImageStat;a,b=[Image.open(x).convert("RGB") for x in sys.argv[1:]];d=ImageChops.difference(a,b);print(a.size,b.size,round(sum(ImageStat.Stat(d).mean)/3,4),max(x[1] for x in d.getextrema()))', q0, q1], { encoding: 'utf8' }).trim();
console.log('       imagem: diferença média e máxima (0 a 255):', dif);
console.log(ruins ? ruins + ' falhas' : 'tudo certo'); P.fechar(); process.exit(ruins ? 1 : 0);
