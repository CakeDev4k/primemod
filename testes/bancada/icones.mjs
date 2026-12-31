// Ícones nas faixas no Premiere de verdade: node icones.mjs <pasta para a foto>
// Precisa do mod ligado e da timeline na tela. Monta uma sequência só dela e apaga tudo no fim. Leva uns 40 s.
import { spawnSync } from 'node:child_process';
import { abrir, noTeste, dormir, fs, path, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2]).replace(/\\/g, '/'), P = abrir();
fs.mkdirSync(sai, { recursive: true });
let ruins = 0;
const t0 = Date.now();
const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); return ok; };
const clipe = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'clipe.ps1'), '-acao', ...a.map(String)], { encoding: 'utf8', windowsHide: true }); let r; try { r = JSON.parse(s.stdout); } catch { throw new Error('clipe.ps1 mudo: ' + s.stdout + s.stderr); } if (r.erro) throw new Error(r.erro); return r; };
const ate = async (f, ms = 8000) => { let v; for (const t = Date.now(); Date.now() - t < ms;) { v = await f(); if (v) return v; await dormir(200); } return v; };
const D = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), M = 'Icones ' + String(Date.now()).slice(-6), midia = path.join(raiz, 'testes', 'bancada', 'midia').replace(/\\/g, '/');
const esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const js = (c) => P.js(`function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function item(n){var b=app.project.rootItem.children,i;for(i=0;i<b.numItems;i++)if(String(b[i].name)===n)return b[i];return null;}
function tk(s){var z=new Time();z.seconds=s;return z.ticks;}
` + c);
// Mexer no mouse ou abrir outra janela fecha o menu sem escolha. O pedido que o mod deixa diz se a escolha chegou a ser feita:
// sem pedido, a prova avisa e tenta mais uma vez; com pedido e sem resultado, o defeito é do mod, e ela falha.
let pedidos = 0;
fs.watch(path.join(D, 'pedidos'), (e, n) => { if (/^icones-faixas-tipo-/.test(n || '')) pedidos++; });
async function escolher(x, nome) {
  let r;
  for (let vez = 0; vez < 2; vez++) { const era = pedidos; r = clipe('icone', '-x', x, '-escolhe', nome); if (await ate(() => pedidos > era, 1500)) return r; console.log('--     o menu fechou sem escolha' + (vez ? '' : ', de novo')); }
  return r;
}
function wav(f, s) { const n = 48000 * s, b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); fs.writeFileSync(f, b); }
const soltos = () => js(`var b=app.project.rootItem.children,i,r=[];for(i=0;i<b.numItems;i++)r.push(b[i].name+(b[i].children?" ("+b[i].children.numItems+")":""));return r.join("; ");`);
const antes = await noTeste(P).then(() => P.js('return String(app.project.activeSequence.sequenceID);'), (e) => { console.log('FALHOU ' + e.message); P.fechar(); process.exit(1); });
// A sequência que acabou de abrir ainda não tem nada nosso, e o clipe.ps1 acha a timeline pelo que é nosso.
const ver = () => { try { return clipe('ver'); } catch { return null; } };
const havia = await soltos();
const SONS = [M + ' curto.wav', M + ' musica.wav', M + ' gravado.wav', M + '.srt'];
try {
  wav(`${sai}/${SONS[0]}`, 1); wav(`${sai}/${SONS[1]}`, 10); wav(`${sai}/${SONS[2]}`, 10);
  await js(`if(!item("fundo.png"))app.project.importFiles([${esc(midia + '/fundo.png')}],true,app.project.rootItem,false);
app.project.importFiles([${SONS.slice(0, 3).map((n) => esc(sai + '/' + n)).join()}],true,app.project.rootItem,false);
var d=app.project.createNewSequenceFromClips(${esc(M + ' dentro')},[item("fundo.png")],app.project.rootItem),s=app.project.createNewSequenceFromClips(${esc(M)},[item("fundo.png")],app.project.rootItem);
app.project.openSequence(s.sequenceID);var q=qe.project.getActiveSequence();q.addTracks(Math.max(0,3-s.videoTracks.numTracks),s.videoTracks.numTracks,Math.max(0,3-s.audioTracks.numTracks),1,s.audioTracks.numTracks);
s.videoTracks[1].overwriteClip(item(${esc(M + ' dentro')}),tk(1));
s.audioTracks[0].overwriteClip(item(${esc(SONS[0])}),tk(0));s.audioTracks[1].overwriteClip(item(${esc(SONS[1])}),tk(0));s.audioTracks[2].overwriteClip(item(${esc(SONS[2])}),tk(0));return 1;`);
  const p = ((await ate(ver, 15000)) || clipe('ver')).pid, ler = () => { try { const l = fs.readFileSync(path.join(D, `icones-faixas-${p}.txt`), 'utf8').split('\n'); return l[1] + ' ' + l[2]; } catch { return ''; } };
  const espera = async (nome, re, ms) => { const v = await ate(() => re.test(ler()) && ler(), ms); return confere(nome, !!v, ler()); };
  await espera('o tipo de cada faixa', /^Vin\.* Aeuo\.*$/, 15000);
  // As faixas à vista dependem da altura do painel. Cada botão S (do Arrastar nas faixas) marca a altura de uma de vídeo.
  let v = await ate(() => { const r = ver(); return r && r.icones.length >= 3 && r.faixas.length >= 2 && r; }, 15000);
  if (!confere('há ícones na timeline', !!v)) throw new Error('sem ícone não dá para provar o resto');
  v = clipe('ver', '-foto', `${sai}/timeline.png`);
  const meios = v.icones.map(([, y, , a]) => y + a / 2), x = new Set(v.icones.map(([a]) => a));
  confere('os ícones ficam numa coluna só, um abaixo do outro', x.size === 1 && meios.every((y, i) => !i || y - meios[i - 1] > 14), JSON.stringify(v.icones));
  const doVideo = v.faixas.slice(-2);  // V2 e V1
  if (doVideo.length === 2) confere('V2 e V1: o ícone está na altura da faixa', doVideo.every((y) => meios.some((m) => Math.abs(m - y) <= 3)), `faixas em ${doVideo.join()}, ícones em ${meios.join()}`);
  // O menu: pelo clique de verdade no ícone da V2.
  const daV2 = meios.findIndex((m) => Math.abs(m - doVideo[0]) <= 3), nomes = ['Image', 'Imagem', 'Imagen'];
  if (daV2 < 0) throw new Error('não achei o ícone da V2');
  const itens = clipe('icone', '-x', daV2), nome = nomes.find((n) => itens.itens.includes(n));
  confere('o clique abre o menu, só com o que é nosso', itens.fechou && !!nome && itens.itens.length === 7, itens.itens.join(' | ') + `; ${itens.itens.length} itens, fechou: ${itens.fechou}`);
  const r = await escolher(daV2, nome); await espera('a escolha vale na hora', /^ViI/, 4000); confere('e o menu fecha', r.escolheu && r.fechou);
  // Uma faixa criada embaixo empurra as outras: a escolha vai junto.
  await js(`qe.project.getActiveSequence().addTracks(1,0,0);return 1;`); await espera('faixa nova no meio: a escolha acompanha a faixa', /^V\.iI|^Vi\.I/, 6000);
  const aut = clipe('ver'), quem = aut.icones.findIndex(([, y, , a]) => aut.faixas.length > 1 && Math.abs(y + a / 2 - aut.faixas[aut.faixas.length - 3]) <= 3);
  if (quem >= 0) { const n = ['Automatic', 'Automático'].find((k) => itens.itens.includes(k)); await escolher(quem, n); await espera('Automático devolve o tipo de antes', /^V[.i]+n/, 4000); }
  // Texto: um modelo que vem com o Premiere. Legenda: um .srt; a faixa dela só aparece se couber no painel.
  // Primeiro o do próprio Premiere aberto: um modelo mais novo que ele não entra.
  const ano = 2000 + (parseInt(await js('return app.version;'), 10) === 14 ? 20 : parseInt(await js('return app.version;'), 10));
  const modelo = [ano, 2026, 2025, 2024].filter((a) => a <= ano).map((a) => `C:/Program Files/Adobe/Adobe Premiere Pro ${a}/Essential Graphics/Basic Title.mogrt`).find((m) => fs.existsSync(m));
  if (modelo) {
    await js(`acha(${esc(M)}).importMGT(${esc(modelo)},tk(3),3,0);return 1;`);
    await espera('texto e gráfico', /^V...t/, 10000);
  } else console.log('--     texto: nenhum modelo do Premiere neste PC, não provado');
  if (!await js(`return typeof app.project.activeSequence.createCaptionTrack==="function";`)) console.log('--     legenda: este Premiere ainda não tem faixa de legenda'); else {
  fs.writeFileSync(`${sai}/${SONS[3]}`, '1\n00:00:00,000 --> 00:00:01,000\nLegenda\n\n2\n00:00:01,000 --> 00:00:02,000\nOutra\n');
  await js(`app.project.importFiles([${esc(sai + '/' + SONS[3])}],true,app.project.rootItem,false);return acha(${esc(M)}).createCaptionTrack(item(${esc(SONS[3])}),0);`);
  await dormir(2500);
  { const l = await ate(() => { const k = clipe('ver', '-foto', `${sai}/legenda.png`); return k.icones.some(([, y]) => y + 10 < (ano < 2025 ? 43 : 58) + 32 && y > (ano < 2025 ? 43 : 58) - 6) && k; }, 6000); confere('a faixa de legenda tem ícone', !!l, l ? JSON.stringify(l.icones[0]) : 'veja legenda.png'); }
  }
  await js(`app.project.openSequence(${esc(antes)});return 1;`); confere('outra aba: os tipos são os dela', !!(await ate(() => !/^V\.in/.test(ler()), 4000)), ler());
} catch (e) { confere('parou', false, e.message); }
try {
  await js(`var i,n=[${esc(M)},${esc(M + ' dentro')}],s;app.project.openSequence(${esc(antes)});for(i=0;i<n.length;i++){s=acha(n[i]);if(s)app.project.deleteSequence(s);}
var b=app.project.rootItem.createBin(${esc(M)}),x,k=[${SONS.map(esc).join()}];for(i=0;i<k.length;i++){x=item(k[i]);if(x)x.moveBin(b);}b.deleteBin();return 1;`);
  confere('limpeza: nada ficou no projeto', await js(`return !acha(${esc(M)})&&!acha(${esc(M + ' dentro')})&&!item(${esc(SONS[0])});`));
  const ha = await soltos(); confere('       e o projeto tem os mesmos itens', ha === havia || `${ha}`.replace('fundo.png', '') === havia, `antes: ${havia}\n       agora: ${ha}`);
} catch (e) { confere('limpeza', false, e.message); }
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
