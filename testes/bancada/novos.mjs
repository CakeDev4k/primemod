// Cor automática, Minimapa e Miniatura no Premiere de verdade: node novos.mjs <pasta para as fotos> [--mouse]
// Precisa dos três mods ligados e da timeline na tela. Monta uma sequência só dela e apaga tudo no fim.
// --mouse prova também a Miniatura com o mouse de verdade, por uns 3 s; com alguém usando o PC, ela pula essa parte.
import { spawnSync, execFileSync } from 'node:child_process';
import { abrir, noTeste, dormir, exportado, fs, path, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2]).replace(/\\/g, '/'), comMouse = process.argv.includes('--mouse'), P = abrir(), TPS = 254016000000;
fs.mkdirSync(sai, { recursive: true });
let ruins = 0;
const t0 = Date.now();
const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); return ok; };
const ps = (f, ...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', f), ...a.map(String)], { encoding: 'utf8', windowsHide: true }); let r; try { r = JSON.parse(s.stdout); } catch { throw new Error(f + ' mudo: ' + s.stdout + s.stderr); } if (r.erro) throw new Error(r.erro); return r; };
const clipe = (...a) => ps('clipe.ps1', '-acao', ...a), D = path.join(process.env.LOCALAPPDATA, 'ThresholdMods');
const ate = async (f, ms = 8000) => { let v; for (const t = Date.now(); Date.now() - t < ms;) { v = await f(); if (v) return v; await dormir(150); } return v; };
const M = 'Mods novos ' + String(Date.now()).slice(-6), midia = path.join(raiz, 'testes', 'bancada', 'midia').replace(/\\/g, '/');
const esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const ES = `function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function item(n){var b=app.project.rootItem.children,i;for(i=0;i<b.numItems;i++)if(String(b[i].name)===n)return b[i];return null;}
function tk(s){var z=new Time();z.seconds=s;return z;}
function prop(t,m,n){var c=acha(${esc(M)}).videoTracks[t].clips[0],i;for(i=0;i<c.components.numItems;i++)if(String(c.components[i].matchName)===m)return c.components[i].properties[n];return null;}
`;
const js = (c) => P.js(ES + c);
const agulha = () => P.js('return app.project.activeSequence.getPlayerPosition().seconds;');
const levar = (s) => js(`app.project.activeSequence.setPlayerPosition(tk(${s}).ticks);return 1;`);
// Um som de verdade, curto: 1 s de silêncio.
function wav(f) { const n = 48000, b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(n, 24); b.writeUInt32LE(n * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); fs.writeFileSync(f, b); }
const antes = await noTeste(P).then(() => P.js('return String(app.project.activeSequence.sequenceID);'), (e) => { console.log('FALHOU ' + e.message); P.fechar(); process.exit(1); });
const opcoes = JSON.parse(spawnSync('powershell', ['-NoProfile', '-Command', "$o=@{};foreach($m in ,'cor-automatica'){$k=Get-Item \"HKCU:\\Software\\ThresholdMods\\Config\\premiere-$m\\Opcoes\" -EA SilentlyContinue;if($k){foreach($n in $k.Property){$o[\"$m.$n\"]=$k.GetValue($n)}}};$o|ConvertTo-Json -Compress"], { encoding: 'utf8', windowsHide: true }).stdout || '{}');
const de = (mod, chave, padrao) => String(opcoes[mod + '.' + chave] ?? padrao);
const COR = { imagem: de('cor-automatica', 'imagem', 3), audio: de('cor-automatica', 'audio', 2), nest: de('cor-automatica', 'nest', 5) };

try {
  // ---- Cor automática: o que entra no projeto
  const img = M + '.png', som = M + '.wav';
  fs.copyFileSync(midia + '/filho.png', `${sai}/${img}`); wav(`${sai}/${som}`);
  await js(`if(!item("fundo.png"))app.project.importFiles([${esc(midia + '/fundo.png')},${esc(midia + '/pai.png')}],true,app.project.rootItem,false);
app.project.importFiles([${esc(sai + '/' + img)},${esc(sai + '/' + som)}],true,app.project.rootItem,false);return 1;`);
  await js(`var s=app.project.createNewSequenceFromClips(${esc(M + ' dentro')},[item(${esc(img)})],app.project.rootItem);
s=app.project.createNewSequenceFromClips(${esc(M)},[item("fundo.png")],app.project.rootItem);app.project.openSequence(acha(${esc(M)}).sequenceID);return 1;`);
  const cores = () => js(`return [item(${esc(img)}).getColorLabel(),item(${esc(som)}).getColorLabel(),item(${esc(M + ' dentro')}).getColorLabel(),item("fundo.png").getColorLabel()].join();`);
  const quer = [COR.imagem, COR.audio, COR.nest].join();
  if (de('cor-automatica', 'auto', 'true') === 'true') { await ate(async () => (await cores()).startsWith(quer + ',')); confere('cor: imagem, som e nest entram já pintados', (await cores()).startsWith(quer + ','), `${await cores()}, devia ${quer}`); }

  // As cores de fábrica do Premiere são as mesmas do mod, e a espera acima pode acabar antes de ele olhar. Se olhasse depois da troca de baixo,
  // desfaria a cor posta aqui. O relógio dele é de 1,5 s.
  await dormir(3500);
  // O clipe nasce com a cor do item: aqui, uma que não é a do tipo dele, para ver depois se muda.
  await js(`item(${esc(img)}).setColorLabel(9);item(${esc(som)}).setColorLabel(9);item(${esc(M + ' dentro')}).setColorLabel(9);return 1;`);

  // ---- A cena: V1 fundo e nest, V2 imagem, V3 imagem que gira nos primeiros 1 s
  await js(`var s=acha(${esc(M)}),q=qe.project.getActiveSequence(),c;if(s.videoTracks.numTracks<3)q.addTracks(3-s.videoTracks.numTracks,s.videoTracks.numTracks,0);
s.videoTracks[0].clips[0].end=tk(8);s.videoTracks[0].overwriteClip(item(${esc(M + ' dentro')}),tk(22).ticks);s.videoTracks[0].clips[1].end=tk(30);
s.videoTracks[1].overwriteClip(item(${esc(img)}),tk(2).ticks);s.videoTracks[1].clips[0].end=tk(12);
s.videoTracks[2].overwriteClip(item("pai.png"),tk(4).ticks);s.videoTracks[2].clips[0].end=tk(16);c=s.videoTracks[2].clips[0];
var p=prop(2,"AE.ADBE Motion",4),a=c.inPoint.seconds;p.setTimeVarying(true);p.addKey(tk(a));p.setValueAtKey(tk(a),0,true);p.addKey(tk(a+1));p.setValueAtKey(tk(a+1),90,true);p.setInterpolationTypeAtKey(tk(a),5,true);p.setInterpolationTypeAtKey(tk(a+1),5,true);
if(s.audioTracks.numTracks)s.audioTracks[0].overwriteClip(item(${esc(som)}),tk(22).ticks);return 1;`);
  await dormir(1500);

  // ---- Onde cada tempo está na tela: dois cliques na régua, que é do Premiere. A sequência nova abre de perto.
  const passos = (...l) => clipe('passos', '-lista', JSON.stringify(l));
  // Zoom e rolagem pelas barras do Premiere: a roda e o botão do meio dependem do que a pessoa escolheu no mod Gestos.
  const arrasta = ([x0, y0], [x1, y1]) => { const n = [0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8]; passos([0x200, x0, y0, 0], [0x200, x0, y0, 0], [0x200, x0, y0, 0], [0x201, x0, y0, 1], [0x200, x0, y0, 1], [0x200, x0, y0, 1], ...n.map((k) => [0x200, Math.round(x0 + (x1 - x0) * k / 8), Math.round(y0 + (y1 - y0) * k / 8), 1]), [0x202, x1, y1, 0]); };
  // As duas pontas redondas da barra de baixo.
  const pontas = () => { const f = `${sai}/barra.png`, { h } = clipe('ver', '-foto', f); return [h - 18, ...execFileSync('python', ['-I', '-c', `import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('L');y=im.height-18;g=[]
for x in range(4,im.width-20):
  if im.getpixel((x,y-5))>115 or im.getpixel((x,y))>115: g[-1].append(x) if g and x-g[-1][-1]<6 else g.append([x])
print((g[0][0]+g[0][-1])//2,(g[-1][0]+g[-1][-1])//2)`, f], { encoding: 'utf8' }).trim().split(' ').map(Number)]; };
  const rola = (quanto) => { const [y, a, b] = pontas(), m = Math.round((a + b) / 2 + Math.min(14, (b - a) / 5)); /* numa barra curta, 14 já é a alça da ponta */ arrasta([m, y], [Math.round(m + quanto * (b - a)), y]); }, zoom = (vezes) => { const [y, a, b] = pontas(); arrasta([b, y], [Math.min(v.w - 40, Math.round(a + (b - a) * vezes)), y]); };
  // A resposta do script atrasa um pouco em relação ao clique: vale quando para de mudar.
  const clica = async (x) => { passos([0x200, x, 50, 0], [0x201, x, 50, 1], [0x202, x, 50, 0]); for (let a = -1, i = 0; i < 20; i++) { await dormir(150); const n = await agulha(); if (n === a) return n; a = n; } };
  let v = await ate(() => { const r = clipe('ver'); return r.faixas.length >= 3 && r; }, 25000);  // o S demora na primeira vez que uma aba abre
  if (!confere('a timeline nova tem os botões S', !!v, v ? '' : 'esperei 25 s')) throw new Error('sem saber onde estão as faixas não dá para provar o resto');
  const xa = Math.round(v.w * .45), xb = Math.round(v.w * .8), fim = await P.js('return Number(app.project.activeSequence.end)/254016000000;');
  let ta = 0, porPx = 0;
  const x = (s) => Math.round(xa + (s - ta) / porPx), t = (px) => ta + (px - xa) * porPx, faixa = (n) => v.faixas[v.faixas.length - 1 - n];
  // Volta ao começo e afasta até a sequência inteira caber.
  const afastar = async () => { rola(-9); await dormir(500); for (let i = 0; i < 14; i++) { ta = await clica(xa); if (process.env.TH_CONTA) console.log("  zoom", i, ta, porPx, pontas().join()); porPx = (await clica(xb) - ta) / (xb - xa); if (t(v.w - 34) > fim + 1) { if (t(210) < 1) break; rola(-9); } else zoom(1.15); await dormir(500); } return `à vista de ${t(205).toFixed(1)} a ${t(v.w - 32).toFixed(1)} s`; };
  const vista = await afastar();
  if (!confere('a cena cabe na tela', x(5) > 210 && x(28) < v.w - 34, vista)) throw new Error('sem a cena à vista não dá para provar o resto');

  // ---- Minimapa
  await ate(() => clipe('ver').mapa);
  const quadro = await P.js('return Number(app.project.activeSequence.timebase)/254016000000;')
  for (const k of [250, 800]) { clipe('mapa', '-x', k); const alvo = fim * k / 1000; const a = await ate(async () => { const n = await agulha(); return Math.abs(n - alvo) < fim / 200 && n; }, 4000); confere(`minimapa: clique em ${k / 10}% leva a agulha`, !!a, `${(await agulha()).toFixed(2)} s, devia ${alvo.toFixed(2)}`); }
  // A área à vista: a beirada cinza-clara dela, contra o tempo que os cliques na régua disseram. ys: as linhas de cima e de baixo.
  const contorno = (nome) => { const f = `${sai}/${nome}.png`, m = clipe('ver', '-foto', f).mapa; return [m, execFileSync('python', ['-I', '-c', `import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB');x,y,w,h=map(int,sys.argv[2:6]);achou=[]
for j in range(h):
  g=[]
  for k in range(w):
    p=im.getpixel((x+k,y+j))
    if 480<sum(p)<720 and max(p)-min(p)<30: g[-1].append(k) if g and k-g[-1][-1]<12 else g.append([k])
  g=max(g,key=len) if g else []
  if len(g)>3: achou.append((g[0],g[-1],j))
m=max(achou,key=lambda a:a[1]-a[0]) if achou else (-1,-1,-1);print(m[0],m[1],*[a[2] for a in achou if abs(a[0]-m[0])<3 and abs(a[1]-m[1])<3])`, f, ...m.map(String)], { encoding: 'utf8' }).trim().split(' ').map(Number)]; };
  const bate = (nome, [m, [a, b]], de) => { const vai = [de(m[0]), de(m[0] + m[2])].map((s) => Math.max(0, Math.min(m[2], s / fim * m[2]))), folga = Math.max(5, 2 * (de(1) - de(0)) / fim * m[2]); /* dois pontos da timeline */ confere(nome, a >= 0 && Math.abs(a - vai[0]) <= folga && Math.abs(b - vai[1]) <= folga, `${a} a ${b}, devia ${vai.map((n) => n.toFixed(0)).join(' a ')}`); };
  // Mede depois da foto: levar a agulha pode rolar a timeline.
  // O 24.0 gruda a agulha na beirada de um clipe: cinco cliques, e valem a inclinação e o lugar do meio.
  const doMeio = (l) => l.sort((p, q) => p - q)[l.length >> 1];
  const naTela = async () => { const l = []; for (const k of [0, .27, .49, .76, 1]) { const px = Math.round(xa + (xb - xa) * k); l.push([px, await clica(px)]); } const p = doMeio(l.flatMap(([x0, s0], i) => l.slice(i + 1).map(([x1, s1]) => (s1 - s0) / (x1 - x0)))), z = doMeio(l.map(([px, s]) => s - px * p)); return (px) => z + px * p; };
  await levar(5); await dormir(1500);
  { const c = contorno('timeline'); bate('minimapa: o contorno é o que está na tela', c, await naTela()); }
  // De perto e rolado para longe: a agulha e quase todo clipe ficam fora da tela, e o contorno tem de acompanhar.
  await levar(3); await dormir(500); zoom(.7); await dormir(1200); rola(.12);
  await dormir(1200);
  // Numa timeline estreita há zooms em que só um número cabe inteiro na régua. Sem dois não há escala, e o contorno some em vez de mentir.
  for (let i = 0; i < 3 && contorno('longe')[1][0] < 0; i++) { console.log('--     minimapa: um número só na régua, sem contorno: afasto um pouco'); zoom(1.12); await dormir(1200); }
  { const c = contorno('longe'), de = await naTela();
    if (de(205) <= 3.2) console.log('--     minimapa: a agulha não saiu da tela neste tamanho de janela'); else confere('       (a agulha estava mesmo fora da tela)', true, `à vista de ${de(205).toFixed(1)} a ${de(v.w - 32).toFixed(1)} s`);
    bate('minimapa: com a agulha longe, o contorno acompanha', c, de); }
  // Arrastar a área rola a timeline, e a agulha não sai do lugar.
  // A agulha em cima de um dos dois números da régua o esconde, e com um só não há contorno para pegar: tira ela dali.
  for (let i = 1; i < 5 && contorno('arrasto-antes')[1][0] < 0; i++) { await clica(xa + 45 * i); await dormir(1200); }
  // A roda anda de giro em giro (4,3% da largura): longe do começo, o certo é ficar a meio giro.
  { const [m, [a, b]] = contorno('arrasto-antes'), meio = (a + b) / 2 / m[2] * 1000, ate = meio > 500 ? meio - 300 : meio + 300, antes = await agulha();
    clipe('mapa', '-x', Math.round(meio), '-ate', Math.round(ate)); await dormir(1200);
    // Solta a mão, o mod ainda acerta o que faltou, giro a giro: com o computador ocupado isso passa de um segundo.
    for (let i = 0, era = ''; i < 10; i++) { const k = JSON.stringify(contorno('arrasto')[1]); if (k === era) break; if (i > 1) console.log('       (ainda acertava aos ' + (1.2 + i * .7).toFixed(1) + ' s)'); era = k; await dormir(700); }
    const depois = await agulha(); confere('minimapa: arrastar a área não mexe na agulha', Math.abs(depois - antes) < quadro / 2, `${antes.toFixed(2)} e ${depois.toFixed(2)} s`);
    const c = contorno('arrasto'), de = await naTela(), foi = de(m[0]), devia = Math.max(0, a / m[2] * fim + fim * (ate - meio) / 1000);  // o começo da área anda o que a mão andou
    confere('minimapa: arrastar a área rola a timeline até ali', Math.abs(foi - devia) < Math.max(25, v.w * .0215 + 4) * (de(1) - de(0)) + fim / 200, `a tela começa em ${foi.toFixed(2)} s, devia ${devia.toFixed(2)}`); if (devia < .001) confere('       até o começo: chega no zero', Math.abs(foi) < 4 * (de(1) - de(0)), `${foi.toFixed(2)} s`);
    bate('minimapa: depois do arrasto, a área é o que está na tela', c, de); }
  await levar(0); await dormir(500); await afastar();

  // A barra das faixas de vídeo é pega a 270 pontos do alto: numa timeline mais baixa que isso não há barra ali, e nada seria provado.
  const cabe = clipe('ver').h > 330; if (!cabe) console.log('--     minimapa: só faixas vazias na tela: não provado, a timeline está baixa demais');
  // O caso mais difícil: nem agulha nem clipe na tela, e só faixas vazias, bem acima das que têm clipe.
  if (cabe) await js(`var s=app.project.createNewSequenceFromClips(${esc(M + ' alta')},[item("fundo.png")],app.project.rootItem);app.project.openSequence(s.sequenceID);
var q=qe.project.getActiveSequence();q.addTracks(20-s.videoTracks.numTracks,s.videoTracks.numTracks,0);s.videoTracks[0].clips[0].end=tk(20);s.videoTracks[2].overwriteClip(item("pai.png"),tk(30).ticks);s.videoTracks[2].clips[0].end=tk(60);s.setPlayerPosition("0");return 1;`);
  if (cabe) if (await ate(() => clipe('ver').faixas.length >= 3, 25000)) {
    await dormir(1500);
    rola(.5); await dormir(500);
    const barra = (d) => arrasta([v.w - 21, 270], [v.w - 21, 270 + d]);  // a das faixas de vídeo
    barra(-150);
    await dormir(1500);
    const c = contorno('vazias'), ys = c[1].slice(2);
    confere('minimapa: só faixas vazias na tela, a área vira um fio em cima', ys.length && ys[0] === 0 && Math.max(...ys.filter((k) => k < 8)) <= 3 && !ys.includes(8), 'linhas ' + ys.join());
    const de = await naTela(), f = await P.js('return Number(app.project.activeSequence.end)/254016000000;'), k = c[0], vai = [de(k[0]), de(k[0] + k[2])].map((s) => Math.max(0, Math.min(k[2], s / f * k[2])));
    confere('       (o começo e a agulha estavam fora da tela)', de(205) > 1, `à vista de ${de(205).toFixed(1)} a ${de(v.w - 32).toFixed(1)} s de ${f.toFixed(0)}`);
    confere('minimapa: e o tempo dela continua certo', c[1][0] >= 0 && Math.abs(c[1][0] - vai[0]) <= 5 && Math.abs(c[1][1] - vai[1]) <= 5, `${c[1][0]} a ${c[1][1]}, devia ${vai.map((n) => n.toFixed(0)).join(' a ')}`);
    barra(150);
    await dormir(1500);
    confere('minimapa: com as faixas de baixo na tela, a área cobre as que têm clipe', Math.max(...contorno('baixo')[1].slice(2)) > 8, 'linhas ' + contorno('baixo')[1].slice(2).join());
  } else confere('a sequência alta abriu', false);
  if (cabe) { await js(`app.project.openSequence(acha(${esc(M)}).sequenceID);app.project.deleteSequence(acha(${esc(M + ' alta')}));return 1;`); await dormir(1500); }

  // ---- Miniatura: o quadro pedido é o do Premiere, e a agulha fica
  await levar(1); await dormir(400);
  const pid = v.pid, num = 900 + Math.floor(Math.random() * 90), jpg = async (n, s) => {
    fs.writeFileSync(path.join(D, 'pedidos', `miniatura-quadro-${pid}-${Date.now()}`), `${n} ${Math.round(s / quadro)}`);
    const r = await ate(() => { try { const l = fs.readFileSync(path.join(D, `miniatura-pronta-${pid}.txt`), 'utf8').trim().split(/\s+/); return l[0] === String(n) && l[1]; } catch { return ''; } }, 6000);
    if (!r) return ''; const f = `${sai}/mini-${n}.jpg`; fs.copyFileSync(path.join(D, r), f); return f;
  };
  const f5 = await jpg(num, 5), f10 = await jpg(num + 1, 10);
  confere('miniatura: gera o quadro sem mexer na agulha', f5 && f10 && Math.abs(await agulha() - 1) < quadro, `agulha em ${await agulha()}`);
  const png = async (nome, s) => { const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true }); await levar(s); await P.js(`app.enableQE();var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${esc(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); return exportado(f); };
  const difere = (a, b) => Number(execFileSync('python', ['-I', '-c', "import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert('RGB').resize((480,270)) for f in sys.argv[1:]]\nprint(ImageChops.difference(a,b).convert('L').point(lambda v:255 if v>24 else 0).histogram()[255])", a, b], { encoding: 'utf8' }));
  const p5 = await png('q5', 5), igual = difere(f5, p5), outro = difere(f10, p5);
  confere('miniatura: é o quadro daquele tempo', igual < 200 && outro > igual * 5 + 200, `${igual} pontos de diferença; o de 10 s tem ${outro}`);

  const menu = (f, s, ...nomes) => { const r = clipe('menu', '-x', x(s), '-y', faixa(f), ...(nomes.length ? ['-escolhe', nomes.join('>')] : [])); if (!r.fechou) throw new Error('o menu ficou aberto'); return r; };
  const NOMES = ['Color by Type', 'Colorir por tipo', 'Colorear por tipo'], COLORIR = NOMES.find((n) => menu(1, 10).itens.includes(n));
  if (!confere('colorir por tipo: está no botão direito', !!COLORIR)) throw new Error('sem o menu não dá para provar o resto');

  // ---- Colorir por tipo, pelo menu; a cor de um clipe da timeline só se lê no XML
  await js(`var s=acha(${esc(M)}),t,i;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)s.videoTracks[t].clips[i].setSelected(true,false);if(s.audioTracks.numTracks&&s.audioTracks[0].clips.numItems)s.audioTracks[0].clips[0].setSelected(true,true);return 1;`);
  const quantos = () => js(`return acha(${esc(M)}).getSelection().length;`), q0 = await quantos();
  const etiquetas = async (n) => { const f = `${sai}/${n}.xml`; await js(`acha(${esc(M)}).exportAsFinalCutProXML(${esc(f.replace(/\//g, '\\'))},1);return 1;`); await ate(() => fs.existsSync(f)); await dormir(200);
    // Só os clipes desta sequência: um nest leva a dele inteira dentro.
    return JSON.parse(execFileSync('python', ['-I', '-c', "import sys,json\nimport xml.etree.ElementTree as E\nprint(json.dumps([(c.findtext('name') or '')+'='+(c.findtext('labels/label2') or '') for m in ('video','audio') for c in E.parse(sys.argv[1]).getroot().findall('.//sequence')[0].findall('media/'+m+'/track/clipitem')]))", f], { encoding: 'utf8' })).map((n) => n.replace(M, 'M')); };
  const l0 = await etiquetas('cor-antes');
  const m2 = menu(1, 10, COLORIR); await dormir(3000);
  const l1 = await etiquetas('cor-depois');
  console.log('       antes ', l0.join(', ')); console.log('       depois', l1.join(', '));
  // Os nomes que o Premiere escreve no XML, na ordem das etiquetas.
  const N = ['Violet', 'Iris', 'Caribbean', 'Lavender', 'Cerulean', 'Forest', 'Rose', 'Mango', 'Purple', 'Blue', 'Teal', 'Magenta', 'Tan', 'Green', 'Brown', 'Yellow'], cor = (l, nome) => (l.find((k) => k.startsWith(nome + '=')) || '').split('=')[1];
  const certas = [['M.png', COR.imagem], ['M dentro', COR.nest], ['M.wav', COR.audio]].filter(([, c]) => c !== 'nada');
  confere('colorir por tipo: cada clipe ganha a cor do tipo', m2.escolheu && certas.every(([n, c]) => cor(l1, n) === N[c] && cor(l0, n) === N[9]), certas.map(([n]) => `${n} ${cor(l0, n)} → ${cor(l1, n)}`).join(', '));
  confere('colorir por tipo: a seleção volta', await quantos() === q0 && q0 > 3, `${q0} e ${await quantos()}`);

  // ---- A Miniatura com o mouse
  if (comMouse) {
    await levar(1); await dormir(600);
    const r = clipe('parar', '-x', x(10), '-y', faixa(1));
    if (r.ocupado) console.log('--     miniatura com o mouse: alguém está usando o PC, não provado');
    else { confere('miniatura: aparece com o mouse parado', !!r.miniatura, r.miniatura ? `${r.miniatura.join()} em ${r.ms} ms` : `janela na frente: ${r.frente}`); if (r.miniatura) confere('miniatura: some quando o mouse anda', r.sumiu); }
  } else console.log('--     miniatura com o mouse: não provado (use --mouse)');
} catch (e) { confere('parou', false, e.message); }
// Limpa: as sequências e os arquivos que só existem para isto.
try {
  await js(`var i,n=[${esc(M)},${esc(M + ' dentro')},${esc(M + ' alta')}],s;for(i=0;i<app.project.sequences.numSequences;i++)if(String(app.project.sequences[i].sequenceID)===${esc(antes)})app.project.openSequence(${esc(antes)});for(i=0;i<n.length;i++){s=acha(n[i]);if(s)app.project.deleteSequence(s);}
var b=app.project.rootItem.createBin(${esc(M)}),x,k=[${esc(M + '.png')},${esc(M + '.wav')}];for(i=0;i<k.length;i++){x=item(k[i]);if(x)x.moveBin(b);}b.deleteBin();return 1;`);
  confere('limpeza: nada ficou no projeto', await js(`return !acha(${esc(M)})&&!acha(${esc(M + ' dentro')})&&!acha(${esc(M + ' alta')})&&!item(${esc(M + '.png')});`));
} catch (e) { confere('limpeza', false, e.message); }
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
