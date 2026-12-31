// O solo de video no Premiere de verdade, com o mod Arrastar nas faixas ligado: node solo.mjs [foto.png]
// Monta uma sequencia so dela, com tres faixas de video: todas precisam caber na tela. No fim ela sai do projeto.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { abrir, noTeste, raiz, dormir } from './ponte.mjs';
const P = abrir(), aqui = path.join(raiz, 'testes', 'bancada');
const ps = (f, ...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(aqui, f), ...a], { encoding: 'utf8', windowsHide: true }), r = JSON.parse(s.stdout || '{"erro":"mudo"}'); if (r.erro) throw new Error(r.erro + s.stderr); return r; };
// De cima para baixo, como na tela: 1 e a faixa a vista.
const olhos = () => P.js('var t=app.project.activeSequence.videoTracks,r="",i;for(i=t.numTracks-1;i>=0;i--)r+=t[i].isMuted()?"0":"1";return r;');
const por = (o) => P.js(`var t=app.project.activeSequence.videoTracks,o="${o}",i;for(i=0;i<t.numTracks;i++)t[i].setMute(o.charAt(t.numTracks-1-i)==="1"?0:1);return 1;`);
const M = 'Solo ' + String(Date.now()).slice(-6), J = JSON.stringify;
let ruim = 0, antes = '', era = '';
async function espera(quer) { const t = Date.now(); let v; do { v = await olhos(); if (v === quer) break; await dormir(60); } while (Date.now() - t < 5000); return [v, Date.now() - t]; }
async function prova(nome, i, quer) { ps('solo.ps1', '-clica', String(i)); const [v, ms] = await espera(quer); if (v !== quer) ruim++; console.log(`${v === quer ? 'ok    ' : 'FALHOU'} ${nome}: ${v}${v === quer ? '' : ', devia ser ' + quer} (${ms} ms)`); await dormir(900); }
try {
  await noTeste(P);
  era = await P.js(`app.enableQE();var e=String(app.project.activeSequence.sequenceID),b=app.project.rootItem.children,i,f=null,s;for(i=0;i<b.numItems;i++)if(String(b[i].name)==="fundo.png")f=b[i];s=app.project.createNewSequenceFromClips(${J(M)},[f],app.project.rootItem);app.project.openSequence(s.sequenceID);s=app.project.activeSequence;for(i=s.videoTracks.numTracks-1;i>2;i--)qe.project.getActiveSequence().removeVideoTrack(i);if(s.videoTracks.numTracks<3)qe.project.getActiveSequence().addTracks(3-s.videoTracks.numTracks,s.videoTracks.numTracks,0);return e;`);
  antes = await olhos();
  let n = 0; for (const t = Date.now(); Date.now() - t < 10000 && n !== antes.length;) { await dormir(300); n = ps('solo.ps1').botoes.length; }
  if (n < 2 || n !== antes.length) throw new Error(`${n} botoes S na tela para ${antes.length} faixas de video`);
  const so = (...l) => [...antes].map((_, i) => (l.includes(i) ? '1' : '0')).join('');
  // Uma faixa ja escondida tem de voltar escondida.
  const base = '0' + '1'.repeat(n - 1);
  await por(base); await dormir(900);
  await prova('isola a de baixo', n - 1, so(n - 1));
  if (process.argv[2]) ps('gestos.ps1', '-foto', path.resolve(process.argv[2]));
  await prova('soma outra', n - 2, so(n - 1, n - 2));
  await prova('tira a primeira', n - 1, so(n - 2));
  await prova('tira a ultima e volta tudo', n - 2, base);
  await prova('isola a que estava escondida', 0, so(0));
  await prova('e ela volta escondida', 0, base);
} catch (e) { ruim++; console.log('FALHOU ' + e.message); }
try { if (era) await P.js(`var q=app.project.sequences,i;app.project.openSequence(${J(era)});for(i=q.numSequences-1;i>=0;i--)if(String(q[i].name)===${J(M)})app.project.deleteSequence(q[i]);return 1;`); } catch { /* o Premiere se foi */ }
console.log(ruim ? 'COM FALHA' : 'TUDO CERTO');
P.fechar();
process.exit(ruim ? 1 : 0);
