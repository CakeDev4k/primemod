// Corta de A a B segundos em todas as faixas da sequência ativa, fecha o buraco e confere o Parent:
// node religar.mjs <pasta das imagens> <A> <B> [nomes dos clipes pai, se não for "pai"]. Com o agente aberto, que é quem religa.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { P, pede, dormir } from './base.mjs';
const [sai, A, B] = [process.argv[2].replace(/\\/g, '/'), +process.argv[3], +process.argv[4]];
fs.mkdirSync(sai, { recursive: true });
let falhas = 0;
const diz = (ok, t, x = '') => { if (!ok) falhas++; console.log(ok ? 'OK    ' : 'FALHOU', t, x); };
const { seq } = await P.host('parEstado'), vinc = async () => { const d = (await pede('ler', { seq })).dados; return d ? JSON.parse(d).l : []; };
const marcados = async () => (await P.host('parMarcados', { seq, pais: ['pai', ...process.argv.slice(5)] }));
const foto = async (nome, seg) => {
  const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true });
  await P.js(`app.enableQE();var s=app.project.activeSequence,z=new Time();z.seconds=${seg};s.setPlayerPosition(z.ticks);var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${JSON.stringify(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`);
  for (let i = 0, a = -1; i < 80; i++) { await dormir(120); const n = fs.existsSync(f) ? fs.statSync(f).size : 0; if (n && n === a) break; a = n; }
  return f;
};
const junto = (a, b) => a && b && BigInt(b.ini) < BigInt(a.fim) && BigInt(b.fim) > BigInt(a.ini);
async function mede() { const l = await vinc(), m = await marcados(), onde = new Map([...m.pais, ...m.filhos].map((x) => [x.id, x])); return { l, m, fora: m.filhos.filter((x) => !l.some((e) => e.f === x.id)).length, longe: l.filter((e) => onde.get(e.f) && !junto(onde.get(e.f), onde.get(e.p))).length }; }
// Espera o agente terminar: tudo ligado (ou 40 s) e o histórico quieto.
async function parado(longe0) { const t0 = Date.now(); let r = await mede(), ms = 0; while ((r.fora || r.longe > longe0) && Date.now() - t0 < 40000) { await dormir(300); r = await mede(); } ms = Date.now() - t0; for (let h = -1, q = 0; q < 6; q++) { const n = (await P.host('parEstado')).hist; if (n !== h) { h = n; q = 0; } r.h = h; await dormir(300); } return Object.assign(await mede(), { h: r.h, ms }); }
const M = await mede(), dura = await P.js('return app.project.activeSequence.end/254016000000;');
console.log('antes:', M.l.length, 'vínculos,', M.m.filhos.length, 'marcados,', M.longe, 'já longe do pai, dura', dura.toFixed(2));
const T = [A - 0.5, B + 0.3, B + 1.5, (B + dura) / 2].filter((t) => t > 0 && t < dura - 0.1), f0 = []; await foto('aquece', T[0]); await dormir(1500); for (const [i, t] of T.entries()) f0.push(await foto('antes' + i, t));
const h0 = (await P.host('parEstado')).hist;
await P.js(`app.enableQE();var q=qe.project.getActiveSequence(),s=app.project.activeSequence,t,i,z=new Time(),tc=[];z.seconds=${A};s.setInPoint(z.ticks);z.seconds=${B};s.setOutPoint(z.ticks);
for(t=0;t<s.videoTracks.numTracks;t++)s.videoTracks[t].setTargeted(true,true);for(t=0;t<s.audioTracks.numTracks;t++)s.audioTracks[t].setTargeted(true,true);
function c(x){z.seconds=x;s.setPlayerPosition(z.ticks);return q.CTI.timecode;}q.extract(c(${A}),c(${B}),true,true);return 1;`);
const p = await parado(M.longe);
console.log(`o agente religou em ${p.ms} ms; histórico ${h0} → ${p.h}; ${p.l.length} vínculos, ${p.m.filhos.length} marcados`);
diz(!p.fora, 'nenhum pedaço ficou sem pai', p.fora || ''); diz(p.longe <= M.longe, 'cada filho aparece com o pedaço do pai dele', p.longe || '');
const f1 = []; for (const [i, t] of T.entries()) f1.push(await foto('depois' + i, t > A ? t - (B - A) : t));
for (let i = 0; i < T.length; i++) { const r = JSON.parse(execFileSync('python', ['-I', '-c', `import sys,json
from PIL import Image,ImageChops
a,b=[Image.open(f).convert('RGB') for f in sys.argv[1:]]
d=ImageChops.difference(a,b).convert('L').point(lambda v:255 if v>24 else 0)
print(json.dumps([d.histogram()[255],d.getbbox()]))`, f0[i], f1[i]], { encoding: 'utf8' })); diz(r[0] < 60, 'imagem igual em ' + T[i].toFixed(2) + ' s', JSON.stringify(r)); }
// Ctrl+Z até antes do corte: o agente não pode gravar por cima.
for (let i = 0; i < 12 && (await P.host('parEstado')).hist > h0; i++) { await P.js('qe.project.undo();return 1;'); await dormir(700); }
await dormir(4000);
const d = await mede(), h = (await P.host('parEstado')).hist, volta = await P.js('return app.project.activeSequence.end/254016000000;');
diz(h === h0 && Math.abs(volta - dura) < 0.01 && JSON.stringify(d.l) === JSON.stringify(M.l), 'Ctrl+Z devolve tudo e o agente não regrava', `histórico ${h}, ${d.l.length} vínculos`);
console.log(falhas ? falhas + ' FALHAS' : 'TUDO CERTO'); P.fechar(); process.exit();
