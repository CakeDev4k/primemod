// J-Cut e L-Cut no Premiere de verdade, com o mod ligado: node jl-cut.mjs   (precisa do ffmpeg)
// Arrasta por mensagens das janelas, sem o mouse da pessoa, e confere tudo por número: cortes, keyframes, alças e histórico.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { abrir, noTeste, raiz, dormir } from './ponte.mjs';
const P = abrir(), NOME = 'JL bancada', MOVE = 0x200, APERTA = 0x201, SOLTA = 0x202; let PX = 0;  // pontos por segundo: depende da largura do painel, e é medido na régua
const ps = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'gestos.ps1'), ...a], { encoding: 'utf8', windowsHide: true }); const r = JSON.parse(s.stdout || '{"erro":"mudo"}'); if (r.erro) throw new Error(r.erro + s.stderr); return r; };
const na = (codigo) => P.js(`var s=app.project.activeSequence,V=s.videoTracks[0].clips,A=s.audioTracks[0].clips,i,j;if(s.name!=="${NOME}")throw new Error("Outra sequencia: "+s.name);` + codigo);
// [começo, fim, entrada no arquivo, keyframes em quadros desde a entrada, alças] de cada clipe.
const ler = () => na(`var r={},f=function(c,p){var k=p.isTimeVarying()?p.getKeys()||[]:[],l=[],z=[],n;for(n=0;n<k.length;n++){l.push(Math.round((k[n].seconds-c.inPoint.seconds)*25));z.push($.thresholdMods.curvas.ler(p,k[n]).a.join("/"));}return {de:Math.round(c.start.seconds*25),ate:Math.round(c.end.seconds*25),k:l,z:z.join(" "),nome:c.name};};
r.v=[f(V[0],V[0].components[0].properties[0]),f(V[1],V[1].components[0].properties[0])];r.a=[f(A[0],A[0].components[0].properties[1]),f(A[1],A[1].components[0].properties[1])];app.enableQE();r.h=qe.project.undoStackIndex();return r;`);
const escolhe = (quais) => na(`var t=[V,A],q=${JSON.stringify(quais)};for(j=0;j<2;j++)for(i=0;i<2;i++)t[j][i].setSelected(false,true);for(j=0;j<2;j++)for(i=0;i<2;i++)if(q[j][i])t[j][i].setSelected(true,true);return 1;`);
let ruim = 0;
const confere = (nome, ok, n) => { if (!ok) ruim++; console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}  ${ok ? '' : JSON.stringify(n)}`); };
// O alvo de V1 e de A1, na coluna deles (vermelho nas versões novas, azul no 2020): a divisa muda de lugar com o painel.
// Pega no alto do clipe: um keyframe desenhado em cima do corte tem prioridade sobre a beirada.
const coluna = parseInt(await P.js('return app.version;'), 10) < 25 ? 68 : 63;
function faixas() {
  const f = path.join(os.tmpdir(), 'jl-cut.png');
  ps('-foto', f);
  const { stdout: b } = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `crop=1:ih:${coluna}:0`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true }), r = [];
  for (let y = 60, a = -1; y < b.length / 3; y++) { const [c, d, e] = b.subarray(y * 3), v = (c > 140 && d < 90) || (e > 110 && c < 40); if (v && a < 0) a = y; if (!v && a >= 0) { if (y - a > 15) r.push(Math.max(a + 5, (a + y >> 1) - 13)); a = -1; } }
  if (r.length < 2) throw new Error('não achei V1 e A1 na timeline');
  return { v: r[0], a: r[1] };
}
// Do quadro "de", anda "quanto" quadros. O mouse chega por cima do clipe, como a mão faz.
function arrasta(y, de, quanto, x0) {
  const x = (q) => Math.round(x0 + q / 25 * PX), p = x(de) + 1, l = [['t', MOVE, p + 60, y, 0], ['', 0, 250], ['t', MOVE, p + 50, y, 0], ['', 0, 500], ['t', MOVE, p + 40, y, 0], ['', 0, 80], ['t', MOVE, p + 1, y, 0], ['t', MOVE, p, y, 0], ['', 0, 80], ['t', APERTA, p, y, 1], ['', 0, 250]];
  for (let i = 1; i <= 6; i++) l.push(['t', MOVE, Math.round(p + (quanto / 25 * PX) * i / 6), y, 1]);
  l.push(['', 0, 60], ['t', SOLTA, Math.round(p + quanto / 25 * PX), y, 0]);
  ps('-passos', JSON.stringify(l));
  return dormir(700);
}
let era = '', minimizado = false;
try {
  await noTeste(P);
  minimizado = ps('-janela', 'abre').minimizado;
  const midia = [1, 2].map((i) => path.join(os.tmpdir(), `jl-${i}.mp4`).replace(/\\/g, '/'));
  midia.forEach((f, i) => { if (!fs.existsSync(f)) spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=20', '-f', 'lavfi', '-i', `sine=f=${330 * (i + 1)}:d=20`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f], { windowsHide: true }); });
  // A de 0 a 8 s, B de 8 a 16 s, com sobra dos dois lados. Em B, entrada e saída, na opacidade e no volume.
  era = await P.js(`var e=String(app.project.activeSequence.sequenceID),i,c,g={},s,r=app.project.rootItem,q=app.project.sequences;for(i=q.numSequences-1;i>=0;i--)if(q[i].name==="${NOME}")app.project.deleteSequence(q[i]);
for(i=0;i<r.children.numItems;i++)g[r.children[i].name]=r.children[i];if(!g["jl-1.mp4"]||!g["jl-2.mp4"]){app.project.importFiles(${JSON.stringify(midia)},true,r,false);for(i=0;i<r.children.numItems;i++)g[r.children[i].name]=r.children[i];}
g["jl-1.mp4"].setInPoint(2,4);g["jl-1.mp4"].setOutPoint(10,4);g["jl-2.mp4"].setInPoint(5,4);g["jl-2.mp4"].setOutPoint(13,4);s=app.project.createNewSequenceFromClips("${NOME}",[g["jl-1.mp4"],g["jl-2.mp4"]],r);app.project.openSequence(s.sequenceID);return e;`);
  await na(`var q=[[V[1].components[0].properties[0],V[1],100],[A[1].components[0].properties[1],A[1],.2]],h=[0,10,-10,-1],t,p,c;for(i=0;i<2;i++){p=q[i][0];c=q[i][1];p.setTimeVarying(true);var o=p.getKeys()||[];for(j=0;j<4;j++){t=new Time();t.seconds=(h[j]<0?c.outPoint.seconds:c.inPoint.seconds)+h[j]/25;p.addKey(t);p.setValueAtKey(t,j===0||j===3?0:q[i][2],true);p.setInterpolationTypeAtKey(t,5,true);}for(j=0;j<o.length;j++)if(o[j].seconds<c.inPoint.seconds)p.removeKey(o[j]);}return 1;`);
  await dormir(1200);
  const regua = async (x) => { ps('-passos', JSON.stringify([['t', MOVE, x, 50, 0], ['', 0, 60], ['t', APERTA, x, 50, 1], ['t', SOLTA, x, 50, 0]])); await dormir(300); return na('return s.getPlayerPosition().seconds;'); };
  const larg = ps().t[1], xa = Math.round(larg * .4), xb = Math.round(larg * .8), ta = await regua(xa), tb = await regua(xb); PX = (xb - xa) / (tb - ta);
  if (!(PX > 5 && PX < 500)) throw new Error('a régua não respondeu: ' + [ta, tb]);
  const y = faixas(), X0 = xa - ta * PX, so = (o) => JSON.stringify(o), a0 = await ler(), saida = (c) => c.k.slice(2), dur = (c) => c.ate - c.de;
  const levou = (n, a) => so(n.k.slice(0, 2)) === so(a.k.slice(0, 2)) && dur(n) - n.k[3] === dur(a) - a.k[3] && n.z === a.z && n.nome === a.nome;

  await escolhe([[1, 1], [0, 0]]); await arrasta(y.v, a0.v[0].ate, 25, X0);
  let b = await ler(), c = b.v[0].ate, d = c - a0.v[0].ate;
  confere('J-Cut: o corte do vídeo rolou, sem buraco', Math.abs(d - 25) <= 2 && b.v[1].de === c, b);
  confere('J-Cut: o som ficou', so(b.a) === so(a0.a), b.a);
  confere('J-Cut: a entrada no começo, a saída no fim, com as mesmas alças', levou(b.v[1], a0.v[1]), b.v[1]);
  confere('dois passos no histórico', b.h === a0.h + 2, [a0.h, b.h]);
  await P.js('app.enableQE();qe.project.undo();qe.project.undo();return 1;'); let u = await ler();
  confere('dois Ctrl+Z devolvem tudo', so([u.v, u.a]) === so([a0.v, a0.a]), u);

  await escolhe([[0, 0], [1, 1]]); await arrasta(y.a, u.a[0].ate, -30, X0); b = await ler();
  confere('L-Cut: só o som rolou, e o volume acompanhou', b.a[0].ate < u.a[0].ate - 25 && b.a[1].de === b.a[0].ate && so(b.v) === so(u.v) && levou(b.a[1], a0.a[1]), b);
  await arrasta(y.a, b.a[0].ate, 45, X0); c = await ler();
  confere('de volta, e além', c.a[0].ate > b.a[0].ate + 40 && c.a[1].de === c.a[0].ate && so(c.v) === so(b.v) && levou(c.a[1], a0.a[1]), c);

  await escolhe([[0, 0], [0, 0]]); await arrasta(y.v, c.v[0].ate, 20, X0); u = await ler();
  confere('sem seleção, a beirada é a do Premiere: só um clipe muda', (u.v[0].ate !== c.v[0].ate) !== (u.v[1].de !== c.v[1].de), u);
  confere('e a entrada acompanha a beirada assim mesmo', u.v[1].de === c.v[1].de || levou(u.v[1], a0.v[1]), u.v[1]);
} catch (e) { ruim++; console.log('FALHOU', e.message); } finally {
  // A cena é nossa: sai, e a sequência de antes volta.
  if (era) await P.js(`var q=app.project.sequences,i;for(i=q.numSequences-1;i>=0;i--)if(q[i].name==="${NOME}")app.project.deleteSequence(q[i]);app.project.openSequence(${JSON.stringify(era)});return 1;`).catch(() => {});
  if (minimizado) ps('-janela', 'fecha');
  P.fechar();
}
console.log(ruim ? ruim + ' FALHAS' : 'TUDO CERTO');
process.exit(ruim ? 1 : 0);
