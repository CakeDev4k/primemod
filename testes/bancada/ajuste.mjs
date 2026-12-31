// Pausar e religar camadas de ajuste pelo botão direito, no Premiere de verdade: node ajuste.mjs <pasta para as fotos>
// Pelo caminho da pessoa: o item do menu, a DLL, o agente e o Premiere. No 2020 o script não diz se um clipe está ligado, então quem prova
// é a imagem: com as camadas pausadas ela é outra, e religadas volta a ser a mesma, ponto por ponto.
import { spawnSync, execFileSync } from 'node:child_process';
import { P } from './base.mjs';
import { noTeste, dormir, exportado, fs, path, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2] || '.').replace(/\\/g, '/'), t0 = Date.now(), D = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), J = JSON.stringify; fs.mkdirSync(sai, { recursive: true });
let ruins = 0; const confere = (n, ok, x = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', n, typeof x === 'string' ? x : J(x)); return ok; };
const clipe = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'clipe.ps1'), '-acao', ...a.map(String)], { encoding: 'utf8', windowsHide: true }); let r; try { r = JSON.parse(s.stdout); } catch { throw new Error('clipe.ps1 mudo: ' + s.stdout + s.stderr); } if (r.erro) throw new Error(r.erro); return r; };
const ate = async (f, ms = 8000) => { let v; for (const t = Date.now(); Date.now() - t < ms;) { v = await f(); if (v) return v; await dormir(150); } return v; };
const M = 'Ajuste ' + String(Date.now()).slice(-6);
const js = (c) => P.js(`function item(n){var b=app.project.rootItem.children,i;for(i=0;i<b.numItems;i++)if(String(b[i].name)===n)return b[i];return null;}
function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}var s=acha(${J(M)});` + c);
let n = 0; const foto = async () => { const f = `${sai}/ajuste-${n++}.png.png`; fs.rmSync(f, { force: true }); fs.rmSync(f.slice(0, -4), { force: true }); await js(`s.setPlayerPosition(String(254016000000*2));var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${J(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); return exportado(f); };
const difere = (a, b) => Number(execFileSync('python', ['-I', '-c', "import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert('RGB') for f in sys.argv[1:]]\nprint(sum(ImageChops.difference(a,b).convert('L').histogram()[9:]))", a, b], { encoding: 'utf8' }));
const hist = () => js('return Number(qe.project.undoStackIndex());'), escolhidas = () => js('var l=s.getSelection(),r=[],i;for(i=0;l&&i<l.length;i++)r.push(String(l[i].name));return r.join();');
await noTeste(P); await P.js('app.enableQE();return 1;');
const antes = await P.js('return String(app.project.activeSequence.sequenceID);');
try {
  // O projeto de teste de uma versão nova só tem as imagens da cena de base.
  await js(`var l=[],n=${J(['fundo', 'boneco'])},i;for(i=0;i<n.length;i++)if(!item(n[i]+".png"))l.push(${J(path.join(raiz, 'testes', 'bancada', 'midia').replace(/\\/g, '/') + '/')}+n[i]+".png");if(l.length)app.project.importFiles(l,true,app.project.rootItem,false);return 1;`);
  // V1 uma imagem, que não pode ser tocada, e V2 e V3 camadas de ajuste com efeito. Mais faixas não caberiam numa timeline baixa.
  await js(`var t,q,e=qe.project.getVideoEffectByName("AE.ADBE Mosaic",true);s=app.project.createNewSequenceFromClips(${J(M)},[item("boneco.png")],app.project.rootItem);app.project.openSequence(s.sequenceID);s=app.project.activeSequence;q=qe.project.getActiveSequence();if(s.videoTracks.numTracks<3)q.addTracks(3-s.videoTracks.numTracks,s.videoTracks.numTracks,0);
for(t=1;t<3;t++)s.videoTracks[t].overwriteClip(item("fundo.png"),"0");for(t=1;t<3;t++){q.getVideoTrackAt(t).getItemAt(0).addVideoEffect(e);s.videoTracks[t].clips[0].name="camada "+t;}return 1;`);
  const v = await ate(() => { try { const r = clipe('ver'); return r.faixas.length >= 3 && r; } catch { return null; } }, 20000); if (!v) throw new Error('não achei as faixas');
  await dormir(800);
  // Perto do começo do clipe: numa timeline estreita, um ponto fixo caía na emenda, e o menu era outro.
  const X = (v.mapa ? v.mapa[0] : v.icones[0] ? v.icones[0][0] + 25 : 285) + 45;
  const y = (faixa) => v.faixas[v.faixas.length - 1 - faixa], menu = (faixa, qual) => clipe('menu', '-x', X, '-y', y(faixa), '-escolhe', qual), camadas = () => js('return [s.videoTracks[1].clips[0].isAdjustmentLayer(),s.videoTracks[2].clips[0].isAdjustmentLayer()].join();');
  // Não há comando de script para isto; o do menu troca o clipe escolhido.
  for (const f of [1, 2]) { const it = clipe('menu', '-x', X, '-y', y(f)).itens.find((k) => /^(camada de ajuste|adjustment layer|capa de ajuste)$/i.test(k)); if (!it) throw new Error('sem "Camada de ajuste" no menu: desligue o mod Menus'); menu(f, it); await dormir(400); }
  if (!confere('a cena tem duas camadas de ajuste', (await camadas()) === 'true,true', await camadas())) throw new Error('sem cena');
  const itens = clipe('menu', '-x', X, '-y', y(0)).itens, nome = (r) => itens.find((k) => r.test(k)), PAUSA = nome(/^(Pausar camadas de ajuste|Pause Adjustment Layers|Pausar capas de ajuste)$/), NULO = nome(/^(Criar null de controle|Create Control Null|Crear nulo de control)$/), [a, b] = P.versao.split('.').map(Number);
  confere('o menu só oferece o que funciona aqui', !!PAUSA && !!NULO === (a > 25 || (a === 25 && b >= 6)), { PAUSA, NULO });
  const f0 = await foto(), RELIGA = () => clipe('menu', '-x', X, '-y', y(0)).itens.find((k) => /^(Religar camadas|Resume Adjustment|Reactivar capas)/.test(k)), conta = () => { try { return fs.readFileSync(path.join(D, `pausadas-${v.pid}.txt`), 'utf8'); } catch { return '0'; } };
  // O clique direito escolhe o clipe clicado, e com um escolhido só ele valeria: a imagem não é camada, então vão todas.
  const h0 = await hist(); let t = Date.now(); menu(0, PAUSA); confere('pausou as duas', (await ate(() => conta() === '2')) === true, `${Date.now() - t} ms, conta ${conta()}`);
  await dormir(500); const f1 = await foto(); confere('a imagem ficou sem os efeitos', difere(f0, f1) > 5000, difere(f0, f1) + ' pontos'); confere('a escolha da pessoa continua', (await escolhidas()) === 'boneco.png', await escolhidas()); confere('entrou no histórico', (await hist()) > h0, `+${(await hist()) - h0}`);
  const r = RELIGA(); confere('o menu oferece religar, com a conta', /\(2\)$/.test(r || ''), r || 'não está');
  // Outra sequência não tem nada pausado, e voltar a esta mostra a conta de novo.
  await js(`app.project.openSequence(${J(antes)});return 1;`); confere('em outra sequência a conta some', (await ate(() => conta() === '0', 6000)) === true, conta()); await js('app.project.openSequence(s.sequenceID);return 1;'); confere('de volta, reaparece', (await ate(() => conta() === '2', 6000)) === true, conta()); await dormir(700);
  t = Date.now(); menu(0, r); confere('religou', (await ate(() => conta() === '0')) === true, `${Date.now() - t} ms`); await dormir(500); const f2 = await foto(); confere('a imagem é a de antes, ponto por ponto', difere(f0, f2) === 0, difere(f0, f2) + ' pontos');
  // Uma escolhida: só ela.
  const p1 = clipe('menu', '-x', X, '-y', y(1), '-escolhe', PAUSA); confere('com uma camada clicada, só ela pausa', p1.escolheu && (await ate(() => conta() === '1')) === true, conta()); await dormir(400);
  let voltas = 0; for (; voltas < 5; voltas++) { if (difere(f0, await foto()) === 0) break; await js('qe.project.undo();return 1;'); await dormir(400); } confere('Ctrl+Z também traz de volta', voltas > 0 && voltas < 3, voltas + ' vez(es)');
  // Religada pela pessoa: o Religar do menu só limpa a conta, sem desligar nada.
  const r2 = RELIGA(); if (r2) { menu(0, r2); await ate(() => conta() === '0'); } await dormir(400); confere('depois do Ctrl+Z, religar não estraga', difere(f0, await foto()) === 0 && conta() === '0', conta());
} catch (e) { confere('parou', false, e.message); }
await P.js(`var q=app.project.sequences,i;app.project.openSequence(${J(antes)});for(i=q.numSequences-1;i>=0;i--)if(/^Ajuste (\\d+|teste)$/.test(String(q[i].name)))app.project.deleteSequence(q[i]);return 1;`).catch((e) => confere('limpeza', false, e.message));
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
