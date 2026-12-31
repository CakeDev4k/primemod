// Alinhar e distribuir com texto, no Premiere de verdade: node alinhar-texto.mjs <nome da sequência do projeto de teste que tem um texto>
// Copia a sequência, põe uma imagem por cima do texto, alinha pelo pedido que o menu faria e confere por uma foto à parte. Apaga a cópia no fim.
import { execSync } from 'node:child_process';
import { P } from './base.mjs';
import { noTeste, dormir, fs, path, require, GRAVOU, COPIAR } from './ponte.mjs';
const C = require('../../mods/premiere-alinhar/contas.js'), D = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), de = process.argv[2] || 'Nested Sequence 01', M = 'Texto ' + String(Date.now()).slice(-6), t0 = Date.now();
let ruins = 0; const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); };
const js = (c) => P.js(`app.enableQE();function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function clipe(){var t,i,c;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(c.isMGT()||!c.projectItem)return c;}for(i=0;i<s.videoTracks[0].clips.numItems;i++)if(String(s.videoTracks[0].clips[i].name)==="Graphic")return s.videoTracks[0].clips[i];return null;}
function mov(c){var k;for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.ADBE Motion")return c.components[k].properties;return null;}
var s=acha(${JSON.stringify(M)});` + c);
await noTeste(P);
const volta = await P.js('return String(app.project.activeSequence.sequenceID);'), pid = Number(/"Adobe Premiere Pro\.exe","(\d+)"/.exec(execSync('tasklist /nh /fo csv').toString('latin1'))[1]);
const hist = () => js('return Number(qe.project.undoStackIndex());');
// A medida da prova é outra: só a faixa do texto fica à vista, e a foto é lida aqui.
const foto = async () => { const f = path.join(D, 'prova-texto'); fs.rmSync(f + '.tif', { force: true, maxRetries: 9 }); await js(`var q=qe.project.getActiveSequence(),t,m=[],e=Number(qe.project.undoStackIndex());for(t=1;t<s.videoTracks.numTracks;t++)if(!s.videoTracks[t].isMuted()){s.videoTracks[t].setMute(1);m.push(t);}q.exportFrameTIFF(String(q.CTI.timecode),${JSON.stringify(f)});${GRAVOU(f + '.tif')}while(Number(qe.project.undoStackIndex())>e)qe.project.undo();return 1;`); const b = fs.readFileSync(f + '.tif'); fs.rmSync(f + '.tif', { force: true, maxRetries: 9 }); const v = C.visivel(b); return v && [v.x0 * 1920, v.x1 * 1920, v.y0 * 1080, v.y1 * 1080].map(Math.round); };
const estado = () => js('var c=clipe(),r=[],t;for(t=0;t<s.videoTracks.numTracks;t++)r.push(s.videoTracks[t].isMuted()?1:0);return [mov(c)[0].getValue(),r.join("")];');
let n = 0;
const pede = async (acao) => { const h = await hist(), a = Date.now(); fs.writeFileSync(path.join(D, 'pedidos', `alinhar-${pid}-${Date.now()}${n++}`), acao); for (;;) { await dormir(250); if (await hist() > h) { await dormir(600); return Date.now() - a - 600; } if (Date.now() - a > 7000) return 0; } };
// O número do histórico não é uma contagem: cada passo ganha um novo, e desfeito volta ao de antes. Vale desfazer um só e ficar tudo igual.
const umSo = async (h, era) => { await js('qe.project.undo();return 1;'); const e = await estado(); return await hist() === h && JSON.stringify(e) === JSON.stringify(era); };
try {
  await P.js(COPIAR(de, M));
  await dormir(1500);
  const c = await js(`var c=clipe(),b=app.project.rootItem.children,i,l,k,z=new Time();if(!c)return null;for(i=0;i<b.numItems;i++)if(String(b[i].name)==="fundo.png"){s.videoTracks[1].overwriteClip(b[i],c.start.ticks);break;}
s.setPlayerPosition(String(Number(c.start.ticks)+Number(s.timebase)));l=s.getSelection();for(k=0;k<l.length;k++)l[k].setSelected(false,false);c.setSelected(true,true);return [String(c.name),c.start.seconds,s.videoTracks[1].clips.numItems];`);
  await dormir(1500); confere('a cópia tem o texto, e uma imagem por cima', !!c && c[2] > 0, c);
  const L = await foto(), larg = L[1] - L[0], alt = L[3] - L[2]; confere('o texto está à vista', !!L, L);
  const quer = { esq: (v) => v[0] === 0, dir: (v) => v[1] === 1920, topo: (v) => v[2] === 0, base: (v) => v[3] === 1080, tela: (v) => Math.abs(v[0] + v[1] - 1920) <= 2 && Math.abs(v[2] + v[3] - 1080) <= 2 };
  for (const acao of ['tela', 'esq', 'topo', 'dir', 'base']) {
    const h = await hist(), era = await estado(), ms = await pede(acao), v = await foto(), e = await estado(), um = await umSo(h, era);
    confere('texto: ' + acao + ', e um Ctrl+Z só volta', ms && um && quer[acao](v) && Math.abs(v[1] - v[0] - larg) <= 1 && Math.abs(v[3] - v[2] - alt) <= 1 && !/1/.test(e[1]), { ms, v, faixas: e[1], um });
  }
  await js(`mov(clipe())[0].setValue([mov(clipe())[0].getValue()[0]-700/1920,.5],true);return 1;`); await dormir(500);
  const cortado = await foto(), h = await hist(), era = await estado(), ms = await pede('esq'), v = await foto(), um = await umSo(h, era); confere('texto cortado pela borda da tela', cortado[1] - cortado[0] < larg && ms && um && v[0] === 0 && Math.abs(v[1] - v[0] - larg) <= 1, { cortado, ms, v, um });
} catch (e) { confere('parou', false, e.message); }
await P.js(`var q=app.project.sequences,i;for(i=q.numSequences-1;i>=0;i--)if(String(q[i].name)===${JSON.stringify(M)})app.project.deleteSequence(q[i]);for(i=0;i<q.numSequences;i++)if(String(q[i].sequenceID)===${JSON.stringify(volta)})app.project.openSequence(q[i].sequenceID);return 1;`);
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
