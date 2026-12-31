// O Puppet no Premiere de verdade: node puppet.mjs <pasta para as fotos>
// Precisa do mod ligado, do efeito Puppet Prime instalado, das Ferramentas e do Program Monitor na tela e do arquivo
// %LOCALAPPDATA%\ThresholdMods\puppet-registrar antes de o Premiere abrir. Não mexe no mouse. Monta uma sequência só dela
// e apaga tudo no fim.
import { spawnSync, execFileSync } from 'node:child_process';
import { abrir, noTeste, dormir, exportado, fs, path, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2]).replace(/\\/g, '/'), P = abrir(), t0 = Date.now();
fs.mkdirSync(sai, { recursive: true });
let ruins = 0;
const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); return ok; };
const ps = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'puppet.ps1'), '-acao', ...a.map(String)], { encoding: 'utf8', windowsHide: true }); const r = JSON.parse(s.stdout || '{"erro":"sem resposta"}'); if (r.erro) throw new Error(r.erro); return r; };
const ate = async (f, ms = 8000) => { let v; for (const t = Date.now(); Date.now() - t < ms;) { v = await f(); if (v) return v; await dormir(120); } return v; };
const M = 'Puppet prova ' + String(Date.now()).slice(-6), midia = path.join(raiz, 'testes', 'bancada', 'midia').replace(/\\/g, '/');
const registro = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'puppet-registro.txt');
const esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const js = (c) => P.js(`function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function item(n){var b=app.project.rootItem.children,i;for(i=0;i<b.numItems;i++)if(String(b[i].name)===n)return b[i];return null;}
function tk(s){var z=new Time();z.seconds=s;return z;}
function clipe(){return acha(${esc(M)}).videoTracks[1].clips[0];}
function pup(){var c=clipe(),i;for(i=0;i<c.components.numItems;i++)if(String(c.components[i].matchName)==="AE.THRESHOLD PuppetPrime")return c.components[i];return null;}
` + c);
// [[pino, x, y, keyframes], ...] dos que existem, em pontos da imagem de 800 x 600
const pinos = async () => JSON.parse(await js('var p=pup(),o=[],i,q,v;if(!p)return "[]";for(i=0;i<16;i++)if(p.properties[5+3*i].getValue()){q=p.properties[3+3*i];v=q.isTimeVarying()?q.getValueAtTime(tk(clipe().inPoint.seconds+app.project.activeSequence.getPlayerPosition().seconds)):q.getValue();o.push("["+[i,v[0]*800,v[1]*600,q.isTimeVarying()?q.getKeys().length:0].join()+"]");}return "["+o.join()+"]";'));
const agulha = (s) => js(`app.project.activeSequence.setPlayerPosition(tk(${s}).ticks);return 1;`);
const foto = async (nome, s) => { const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true }); await agulha(s); await js(`app.enableQE();var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${esc(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); return exportado(f); };
// Quantos pontos diferem mais que o limite, e a maior diferença.
const difere = (a, b, limite) => execFileSync('python', ['-I', '-c', `import sys
from PIL import Image,ImageChops
a,b=(Image.open(f).convert('RGB') for f in sys.argv[1:3]);d=ImageChops.difference(a,b);r=Image.eval(d,lambda v:255 if v>int(sys.argv[3]) else 0).convert('L').point(lambda v:255 if v else 0)
print(sum(1 for v in r.tobytes() if v),max(m for _,m in d.getextrema()),a.size==b.size)`, a, b, String(limite)], { encoding: 'utf8' }).trim().split(' ').map((v) => (v === 'True' ? 1 : Number(v) || 0));

await noTeste(P).catch((e) => { console.log('FALHOU ' + e.message); P.fechar(); process.exit(1); });
const antes = await P.js('return String(app.project.activeSequence.sequenceID);'), img = M + '.png';
try {
  fs.copyFileSync(midia + '/boneco.png', `${sai}/${img}`);
  await js(`if(!item("fundo.png"))app.project.importFiles([${esc(midia + '/fundo.png')}],true,app.project.rootItem,false);app.project.importFiles([${esc(sai + '/' + img)}],true,app.project.rootItem,false);
app.project.createNewSequenceFromClips(${esc(M)},[item("fundo.png")],app.project.rootItem);var s=acha(${esc(M)});app.project.openSequence(s.sequenceID);s.videoTracks[1].overwriteClip(item(${esc(img)}),tk(0).ticks);
s.videoTracks[0].clips[0].end=tk(4);s.videoTracks[1].clips[0].end=tk(4);s.videoTracks[0].clips[0].setSelected(false,true);clipe().setSelected(true,true);s.setPlayerPosition(tk(0).ticks);return 1;`);
  await dormir(800);
  const limpo = await foto('sem-efeito', 0);

  // ---- O botão
  await ate(() => ps('ver').botao);  // com o mod recém-ligado, ele leva um instante para achar a coluna
  if (ps('ver').ferramenta === 2) ps('botao');
  const t1 = Date.now(); ps('botao');
  const certo = await ate(async () => ps('ver').ferramenta === 2 && await js('return pup()?1:0;'));
  confere('um clique no botão põe o efeito e liga a ferramenta', !!certo, `${Date.now() - t1} ms, com a espera da prova`);
  await dormir(1200);
  // Sem o registro ligado na abertura, o efeito ignora os cliques da prova e usa o mouse da pessoa: tudo falharia, e nada por culpa dele.
  if (!fs.existsSync(registro) || fs.statSync(registro).mtimeMs < t0) throw new Error('o Premiere abriu sem o registro do Puppet. Crie o arquivo vazio %LOCALAPPDATA%\\ThresholdMods\\puppet-registrar, feche o Premiere e abra de novo');

  // ---- Criar no monitor. O zoom pode ser qualquer um: a conta sai de dois cliques.
  const m = ps('ver').monitor, meio = [Math.round(m[3] / 2), Math.round(m[4] / 2)], A = [meio[0] - 24, meio[1]], B = [meio[0] + 24, meio[1] + 20];
  ps('mouse', '-lista', JSON.stringify([A])); ps('mouse', '-lista', JSON.stringify([B]));
  let p = await ate(async () => { const r = await pinos(); return r.length === 2 && r.every((x) => x[3] === 1) && r; }) || await pinos();
  confere('dois cliques, dois pinos, cada um com o cronômetro ligado', p.length === 2 && p.every((x) => x[3] === 1), p);
  const kx = (p[1]?.[1] - p[0]?.[1]) / 48, ky = (p[1]?.[2] - p[0]?.[2]) / 20;
  confere('os pinos ficam onde se clicou', kx > 0 && Math.abs(kx / ky - 1) < 0.02, `1 ponto da tela = ${kx.toFixed(3)} x ${ky.toFixed(3)} da imagem`);
  const p0 = p[0];
  confere('pino parado não muda a imagem', difere(limpo, await foto('parado', 0), 1)[0] === 0);

  // ---- Puxar: quem leva o ponto é o Premiere, que olha o mouse de verdade. Aqui vale o keyframe, e não o lugar.
  await agulha(1); await dormir(400);
  ps('mouse', '-lista', JSON.stringify([A, [A[0] + 4, A[1]], [A[0] + 9, A[1] + 3], [A[0] + 15, A[1] + 6]]));
  p = await ate(async () => { const r = await pinos(); return r.some((x) => x[3] === 2) && r; }, 4000) || await pinos();
  confere('puxar em outro tempo cria o segundo keyframe', p.some((x) => x[3] === 2), p);
  await js('app.enableQE();qe.project.undo();return 1;');
  confere('Ctrl+Z desfaz o puxão', !!await ate(async () => (await pinos()).every((x) => x[3] === 1), 3000), await pinos());
  await agulha(0); await dormir(400);
  ps('mouse', '-alt', '-lista', JSON.stringify([A]));
  confere('Alt + clique tira o pino', !!await ate(async () => (await pinos()).length === 1, 3000), await pinos());
  await js('app.enableQE();qe.project.undo();return 1;');
  confere('Ctrl+Z traz o pino de volta', !!await ate(async () => (await pinos()).length === 2, 3000), await pinos());

  // ---- Com o clipe girado e menor no Motion, o ponto certo ainda é o de baixo do mouse
  const mexe = (g, e) => js(`var c=clipe(),i;for(i=0;i<c.components.numItems;i++)if(String(c.components[i].matchName)==="AE.ADBE Motion"){c.components[i].properties[1].setValue(${e},true);c.components[i].properties[4].setValue(${g},true);}return 1;`);
  await mexe(30, 60); await dormir(700);
  const C = [B[0], B[1] + 24], dx = (C[0] - A[0]) * kx + p0[1] - 400, dy = (C[1] - A[1]) * ky + p0[2] - 300, g = -Math.PI / 6, quero = [400 + (dx * Math.cos(g) - dy * Math.sin(g)) / .6, 300 + (dx * Math.sin(g) + dy * Math.cos(g)) / .6];
  ps('mouse', '-lista', JSON.stringify([C]));
  const girado = await ate(async () => (await pinos()).find((x) => x[0] === 2), 4000);
  confere('com o clipe girado e reduzido, o pino cai onde se clicou', !!girado && Math.hypot(girado[1] - quero[0], girado[2] - quero[1]) < 3 * kx / .6, `${girado?.slice(1, 3).map((v) => v.toFixed(1))}, devia ${quero.map((v) => v.toFixed(1))}`);
  await mexe(0, 100);

  // ---- A pose de um boneco: quatro pinos, com o braço que sobe em 2 s
  await js(`var p=pup(),L=[[400,110],[400,400],[670,330],[130,330]],i,q,a=clipe().inPoint.seconds;for(i=0;i<16;i++){q=p.properties[3+3*i];if(q.isTimeVarying())q.setTimeVarying(false);if(i<4){p.properties[4+3*i].setValue([L[i][0]/800,L[i][1]/600],true);q.setValue([L[i][0]/800,L[i][1]/600],true);}p.properties[5+3*i].setValue(i<4,true);}
q=p.properties[12];q.setTimeVarying(true);q.addKey(tk(a));q.setValueAtKey(tk(a),[130/800,330/600],true);q.addKey(tk(a+2));q.setValueAtKey(tk(a+2),[200/800,40/600],true);return 1;`);
  await dormir(600);
  const placa = []; for (const t of [0, 1, 2]) placa.push(await foto('placa-' + t, t));
  const [mudou] = difere(limpo, placa[2], 40);
  confere('o braço sobe com os keyframes', mudou > 5000 && difere(placa[1], placa[2], 40)[0] > 2000 && difere(limpo, placa[0], 1)[0] === 0, `${mudou} pontos mudaram`);

  // ---- Tocar e medir
  let n = fs.existsSync(registro) ? fs.readFileSync(registro, 'utf8').split('\n').length : 0;
  await js('app.enableQE();app.project.activeSequence.setPlayerPosition(tk(0).ticks);qe.startPlayback();return 1;'); await dormir(5500); await js('qe.stopPlayback();return 1;');
  const ls = fs.readFileSync(registro, 'utf8').split('\n').slice(n - 1), tocou = ls.map((l) => / gpu .*-> (\d+x\d+) .*deforma.*total ([\d.]+) ms/.exec(l)).filter(Boolean), q = tocou.map((x) => Number(x[2])).sort((a, b) => a - b); // no tamanho em que o monitor toca: inteiro, metade…
  confere('toca tudo pela placa', q.length >= 40 && !ls.some((l) => / cpu |FALHOU/.test(l)), `${q.length} quadros de ${(tocou[0] || [])[1]}: metade em até ${q[q.length >> 1]} ms, 95% em até ${q[Math.floor(q.length * .95)]} ms, o pior em ${q.at(-1)} ms`);
  confere('sobra tempo até a 60 quadros por segundo', q[Math.floor(q.length * .95)] < 8);

  // ---- Exportar um vídeo de verdade e comparar com o que o monitor mostra
  const mov = `${sai}/puppet.mov`; fs.rmSync(mov, { force: true });
  const r = await js(`var s=app.project.activeSequence,e=new File(app.path+"/MediaIO/systempresets/3F3F3F3F_4D6F6F56/Apple ProRes 4444 with alpha.epr");if(!e.exists)e=new File(String(app.path).replace(/[^\\\\\\/]*\\.exe$/i,"")+"/MediaIO/systempresets/3F3F3F3F_4D6F6F56/Apple ProRes 4444 with alpha.epr");if(!e.exists)return "sem preset em "+app.path;return String(s.exportAsMediaDirect(${esc(mov.replace(/\//g, '\\'))},e.fsName,0));`);
  for (let i = 0; i < 3 && fs.existsSync(mov); i++) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(i), '-i', mov, '-frames:v', '1', `${sai}/video-${i}.png`]);
    const [fora, pior] = difere(placa[i], `${sai}/video-${i}.png`, 24);
    confere(`o vídeo exportado é igual ao monitor em ${i} s`, fora < 200, `${fora} pontos fora, a maior diferença é ${pior} de 255`);
  }
  confere('exportou', fs.existsSync(mov), r);

  // ---- A CPU recebe o quadro da sequência, e não o do clipe: a malha sai um pouco diferente, e a beirada anda uns pontos.
  await js('pup().properties[2].setValue(2,true);return 1;'); await dormir(500);
  n = fs.readFileSync(registro, 'utf8').split('\n').length;
  const cpu = await foto('cpu-2', 2), [fora, pior] = difere(placa[2], cpu, 40);
  confere('a CPU dobra a imagem como a placa', fora < mudou / 5 && fs.readFileSync(registro, 'utf8').split('\n').slice(n - 1).some((l) => / cpu .*deforma/.test(l)), `${fora} pontos fora, a maior diferença é ${pior} de 255`);
} catch (e) { ruins++; console.log('FALHOU ' + e.message); }
finally {
  try {
    if (ps('ver').ferramenta === 2) ps('botao');
    await js(`var s=acha(${esc(M)});if(s)app.project.deleteSequence(s);var b=app.project.rootItem.createBin(${esc(M)}),i=item(${esc(img)});if(i)i.moveBin(b);b.deleteBin();app.project.openSequence(${esc(antes)});return 1;`);
  } catch (e) { console.log('não consegui limpar: ' + e.message); }
  P.fechar();
}
console.log(ruins ? `${ruins} FALHARAM` : 'TUDO CERTO');
process.exit(ruins ? 1 : 0);
