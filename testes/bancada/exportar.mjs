// Exportar de verdade com os mods ligados: node exportar.mjs <pasta> [sequência] [segundos]
// Exporta o começo de uma sequência duas vezes, a segunda depois de tocar e de mexer nela, e compara com o que o monitor mostra: nenhum
// quadro a menos, imagem igual, e o Premiere respondendo depois. Sem dizer a sequência, usa a "Pesada" do projeto-pesado.mjs, num
// projeto aberto só para isto. Precisa do ffmpeg e de Python com Pillow.
import { execFileSync } from 'node:child_process';
import { abrir, noTeste, dormir, exportado, fs, path } from './ponte.mjs';
import { projetoLimpo, projetoDe } from './salvar.mjs';
const sai = path.resolve(process.argv[2]).replace(/\\/g, '/'), nome = process.argv[3] || 'Pesada', seg = Number(process.argv[4]) || 6, P = abrir(), t0 = Date.now(), J = JSON.stringify;
fs.mkdirSync(sai, { recursive: true });
let ruins = 0; const confere = (ok, t, x = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', t, typeof x === 'string' ? x : J(x)); };
const js = (c) => P.js('function tk(s){var z=new Time();z.seconds=s;return z;}' + c);
const foto = async (n, s) => { const f = `${sai}/${n}.png.png`; fs.rmSync(f, { force: true }); fs.rmSync(f.slice(0, -4), { force: true }); await js(`app.project.activeSequence.setPlayerPosition(tk(${s}).ticks);var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${J(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`); return exportado(f); };
const difere = (a, b) => execFileSync('python', ['-I', '-c', "import sys\nfrom PIL import Image,ImageChops\na,b=[Image.open(f).convert('RGB') for f in sys.argv[1:]]\nb=b if a.size==b.size else b.resize(a.size)\nh=ImageChops.difference(a,b).convert('L').histogram()\nprint(sum(h[25:])*1000//(a.size[0]*a.size[1]))", a, b], { encoding: 'utf8' }).trim();
let devolver = null;
try {
  await noTeste(P);
  if (!process.argv[3]) devolver = await projetoLimpo(P, await projetoDe(P, '-pesado'));
  const info = await js(`var q=app.project.sequences,i,s=null;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===${J(nome)})s=q[i];if(!s)return null;app.project.openSequence(s.sequenceID);s=app.project.activeSequence;s.setInPoint(0);s.setOutPoint(${seg});return {fps:Math.round(254016000000/Number(s.timebase)*100)/100,clipes:function(){var n=0,t;for(t=0;t<s.videoTracks.numTracks;t++)n+=s.videoTracks[t].clips.numItems;return n;}()};`);
  if (!info) throw new Error('não achei a sequência ' + nome);
  console.log('        ', nome, info);
  // No quadro inteiro: entre dois, o monitor mostra o de trás e o ffmpeg pega o da frente.
  const meio = [0.5, seg / 2, seg - 0.5].map((s) => Math.round(s * info.fps) / info.fps), fotos = []; for (const [i, s] of meio.entries()) fotos.push(await foto('monitor-' + i, s));
  for (const vez of ['primeira', 'depois de tocar e mexer']) {
    const mov = `${sai}/video.mov`; fs.rmSync(mov, { force: true });
    if (vez !== 'primeira') { await js('qe.project.getActiveSequence().player.play();return 1;'); await dormir(3000); await js('qe.project.getActiveSequence().player.stop();var s=app.project.activeSequence,c=s.videoTracks[0].clips[0],n=String(c.name);c.name=n+" ";c.name=n;return 1;'); }
    const ini = Date.now(), r = await js(`var s=app.project.activeSequence,p=[app.path,String(app.path).replace(/[^\\\\\\/]*\\.exe$/i,"")],i,e;for(i=0;i<2;i++){e=new File(p[i]+"/MediaIO/systempresets/3F3F3F3F_4D6F6F56/Apple ProRes 422 LT.epr");if(!e.exists)e=new File(p[i]+"/MediaIO/systempresets/3F3F3F3F_4D6F6F56/Apple ProRes 4444 with alpha.epr");if(e.exists)break;}return String(s.exportAsMediaDirect(${J(mov.replace(/\//g, '\\'))},e.fsName,1));`);
    const ms = Date.now() - ini, q = fs.existsSync(mov) ? Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', mov], { encoding: 'utf8' }).replace(/\D/g, '')) : 0;
    confere(Math.abs(q - seg * info.fps) <= 1, `${vez}: todos os quadros`, `${q} em ${(ms / 1000).toFixed(1)} s, ${(q / ms * 1000).toFixed(1)} por segundo; ${r}`);
    for (const [i, s] of meio.entries()) { const f = `${sai}/video-${i}.png`; fs.rmSync(f, { force: true }); execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.max(0, s - 0.5 / info.fps)), '-i', mov, '-frames:v', '1', f]); const d = difere(fotos[i], f); confere(Number(d) <= 5, `${vez}: igual ao monitor em ${s} s`, `${d} de mil pontos diferentes`); }
    const t = Date.now(); await js('return 1;'); confere(Date.now() - t < 1500, `${vez}: o Premiere respondeu logo depois`, `${Date.now() - t} ms`);
    fs.rmSync(mov, { force: true });
  }
} catch (e) { confere(false, 'parou no meio', e.message); } finally { if (devolver) await devolver().catch((e) => confere(false, 'fechar o projeto da prova', e.message)); }
console.log(ruins ? ruins + ' FALHARAM' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
