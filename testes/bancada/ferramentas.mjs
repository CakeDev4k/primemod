// Âncora, null e pausa das camadas de ajuste no Premiere de verdade: node ferramentas.mjs <pasta para as imagens>
// Rode depois de cena.mjs. Usa as mesmas funções do agente; a grade e o menu ficam de fora.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { P, montar, animar, motor, dormir } from './base.mjs';
import { require, exportado } from './ponte.mjs';
const Fer = require('../../js/ferramentas.js'), aqui = (f) => new URL(f, import.meta.url), sai = path.resolve(process.argv[2]).replace(/\\/g, '/');
fs.mkdirSync(sai, { recursive: true });
let falhas = 0;
const confere = (nome, ok, mais = '') => { if (!ok) falhas++; console.log(ok ? 'ok    ' : 'FALHOU', nome, mais); };
const esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
await P.js(`$.evalFile(new File(${esc(path.resolve(decodeURIComponent(aqui('../../jsx/ferramentas.jsx').pathname).replace(/^\/(?=[A-Za-z]:)/, '')).replace(/\\/g, '/'))}));return 1;`);
const tempos = {}, jsx = async (n, d) => { const a = performance.now(), r = JSON.parse(await P.js(`return $.thresholdFerramentas.${n}(${esc(d || {})});`)); tempos[n] = Math.round(performance.now() - a); if (!r.ok) throw new Error(r.erro); return r; };
const m = motor({ real: true }), { seq } = await P.host('parEstado'), E = { pronto: true, seq, linhas: [] };
let guarda = {};
const [maior, menor] = String(await P.js('return String(app.version);')).split('.').map(Number);
const nulo = sai + '/null.png'; fs.writeFileSync(nulo, Buffer.from(/VAZIO = '([^']+)'/.exec(fs.readFileSync(aqui('../../js/agente-ferramentas.js'), 'utf8'))[1], 'base64'));
const X = Fer.criar({ host: P.host, jsx, estado: () => E, elo: (_, d) => m.X.ligar(d.seq, d.filhos, d.pai), disco: { ler: () => guarda, gravar: (t) => { guarda = t; }, imagem: () => nulo } });
const escolher = (ids) => P.js(`var I=${JSON.stringify(ids)},s=app.project.activeSequence,l=s.getSelection(),t,i,j;for(i=0;l&&i<l.length;i++)l[i].setSelected(false,false);for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)for(j=0;j<I.length;j++)if(String(s.videoTracks[t].clips[i].nodeId)===I[j])s.videoTracks[t].clips[i].setSelected(true,true);return 1;`);
const agulha = (seg) => P.js(`var z=new Time();z.seconds=${seg};app.project.activeSequence.setPlayerPosition(z.ticks);return 1;`);
const foto = async (nome, seg) => {
  const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true });
  await agulha(seg); await P.js(`app.enableQE();var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${esc(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`);
  return exportado(f);
};
const muda = (a, b) => Number(execFileSync('python', ['-I', '-c', "import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert('RGB') for f in sys.argv[1:]]\nprint(ImageChops.difference(a,b).convert('L').point(lambda v:255 if v>24 else 0).histogram()[255])", a, b], { encoding: 'utf8' }));
const hist = async () => (await P.host('parEstado')).hist;
const ler = (id) => P.js(`var s=app.project.activeSequence,t,i,j,c,p,r=null;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(String(c.nodeId)!==${esc(id)})continue;r={v:t,nome:c.name,ini:c.start.seconds,fim:c.end.seconds,fora:!!c.disabled,ef:0};for(j=0;j<c.components.numItems;j++){if(c.components[j].matchName==="AE.ADBE Geometry2")r.ef++;if(c.components[j].matchName==="AE.ADBE Motion"){p=c.components[j].properties;r.pos=p[0].isTimeVarying()?null:p[0].getValue();r.anc=p[5].getValue();}}}return r;`);

try {
  // Âncora: posição com curva, girado e com escala. A foto tem de ser a mesma.
  const c = await montar(1, 5), [a, b] = c.ids;
  await P.js('var k=app.project.activeSequence.videoTracks[0].clips[0],z=new Time();z.seconds=5;k.end=z;return 1;');
  await animar(a, { 0: [[0, [0.3, 0.4]], [4, [0.7, 0.6]]], 1: [[null, 70]], 4: [[null, 25]] }, true);
  const um = await foto('ancora-antes', 1.5);
  await escolher([a, b]); let h = await hist();
  await X.ancora(0, 1);
  confere('âncora: foi para o canto', JSON.stringify((await ler(a)).anc) === '[0,1]');
  let d = muda(um, await foto('ancora-depois', 1.5)); confere('âncora: a imagem não saiu do lugar', d < 60, `${d} pontos`);
  confere('âncora: um Ctrl+Z só', await hist() === h + 1, `${h} → ${await hist()}`);
  await P.host('parDesfazer'); await dormir(300); confere('âncora: o Ctrl+Z volta tudo', JSON.stringify((await ler(a)).anc) === '[0.5,0.5]' && JSON.stringify((await ler(b)).pos) === '[0.5,0.5]');
  d = muda(um, await foto('ancora-volta', 1.5)); confere('âncora: e a imagem segue igual', d < 60, `${d} pontos`);

  // Null: os dois seguem, e mover o null move os dois. Antes do 25.6 não há Parenting.
  if (maior > 25 || (maior === 25 && menor >= 6)) {
  await animar(a, { 0: [[null, [0.35, 0.5]]] }); await agulha(1); await escolher([a, b]); h = await hist();
  console.log('     ', await X.criarNull(), '| histórico', h, '→', await hist());
  const n = (await P.host('parSelecao')).clipes, i = n[0] && await ler(n[0].id);
  confere('null: escolhido, com nome e tamanho certos', n.length === 1 && i.nome === 'Null' && i.ini === 0 && Math.abs(i.fim - 5) < 0.05, JSON.stringify(i));
  confere('null: os dois clipes seguem', (await ler(a)).ef === 1 && (await ler(b)).ef === 1 && m.X.vinculos().length === 2);
  const semMexer = await foto('null-antes', 1); await animar(n[0].id, { 0: [[null, [i.pos[0] + 0.1, i.pos[1]]]], 4: [[null, 20]] }); await m.X.refazer(seq, false, false);
  d = muda(semMexer, await foto('null-depois', 1)); confere('null: mover e girar leva os clipes', d > 3000, `${d} pontos`);
  E.linhas = (await m.X.listar()); await escolher([n[0].id]);
  confere('âncora: recusa o null que tem filhos', await X.ancora(0, 0).then(() => false, (e) => /segue um destes/.test(e.message)));
  await m.X.soltar(seq, [a, b]); E.linhas = [];
  }

  // Camadas de ajuste: uma com efeito, uma sem. No 2020 quem as liga é a DLL, e a prova é a ajuste.mjs.
  if (maior >= 15) {
  fs.writeFileSync(sai + '/ajuste.prproj', zlib.gzipSync(fs.readFileSync(aqui('./ajuste.xml'))));
  const l = await P.js(`function acha(b,n){var i,x,r;for(i=0;i<b.children.numItems;i++){x=b.children[i];if(x.type===2){r=acha(x,n);if(r)return r;}else if(x.name===n)return x;}return null;}
if(!acha(app.project.rootItem,"Ajuste"))app.project.importFiles([${esc(sai + '/ajuste.prproj')}],true,app.project.rootItem,false);app.enableQE();var s=app.project.activeSequence,it=acha(app.project.rootItem,"Ajuste"),r=[],t;
for(t=6;t<8;t++){s.videoTracks[t].overwriteClip(it,"0");r.push(String(s.videoTracks[t].clips[0].nodeId));}
qe.project.getActiveSequence().getVideoTrackAt(6).getItemAt(0).addVideoEffect(qe.project.getVideoEffectByName("AE.ADBE Gaussian Blur 2",true));var k=s.videoTracks[6].clips[0].components,p=k[k.numItems-1].properties,q=[];for(t=0;t<p.numItems;t++)q.push(p[t].displayName+"="+p[t].getValue());return {ids:r,p:q};`);
  await escolher([]);
  confere('camadas: pausa só a que tem efeito', /^1 camada/.test(await X.pausar()) && (await ler(l.ids[0])).fora && !(await ler(l.ids[1])).fora && !(await ler(b)).fora);
  confere('camadas: religa', /^1 camada/.test(await X.religar()) && !(await ler(l.ids[0])).fora, JSON.stringify(guarda));
  }
} catch (e) { confere('parou', false, e.stack); }
console.log('      ms:', JSON.stringify(tempos));
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(falhas ? 1 : 0);
