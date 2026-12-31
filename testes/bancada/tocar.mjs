// Tocar sem parar, no Premiere de verdade: node tocar.mjs
// Põe para tocar, clica na régua por mensagem da janela e confere que a agulha pulou e que o vídeo segue. Parado, o clique não faz tocar.
import { spawnSync } from 'node:child_process';
import { P } from './base.mjs';
import { noTeste, dormir, path, raiz } from './ponte.mjs';
const t0 = Date.now(), J = JSON.stringify, M = 'Tocar ' + String(Date.now()).slice(-6); let ruins = 0;
const confere = (n, ok, x = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', n, typeof x === 'string' ? x : J(x)); return ok; };
const clipe = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'clipe.ps1'), '-acao', ...a.map(String)], { encoding: 'utf8', windowsHide: true }); const r = JSON.parse(s.stdout || '{"erro":"mudo"}'); if (r.erro) throw new Error(r.erro); return r; };
const como = () => P.js('var p=qe.project.getActiveSequence().player;return {toca:!!p.isPlaying,s:app.project.activeSequence.getPlayerPosition().seconds};');
const clica = (x) => clipe('passos', '-lista', J([[0x200, x, 38, 0], [0x201, x, 38, 1], [0x202, x, 38, 0]]));
await noTeste(P); const antes = await P.js('app.enableQE();return String(app.project.activeSequence.sequenceID);');
try {
  await P.js(`var b=app.project.rootItem.children,i,f,s,z=new Time();for(i=0;i<b.numItems;i++)if(String(b[i].name)==="fundo.png")f=b[i];s=app.project.createNewSequenceFromClips(${J(M)},[f],app.project.rootItem);app.project.openSequence(s.sequenceID);s=app.project.activeSequence;z.seconds=60;s.videoTracks[0].clips[0].end=z;s.setPlayerPosition("0");return 1;`);
  let v; for (let i = 0; i < 30 && !v; i++) { await dormir(300); try { v = clipe('ver'); if (!v.w) v = null; } catch { v = null; } } if (!v) throw new Error('não achei a timeline');
  await dormir(800); const x = Math.round(v.w * .6);
  clica(x); await dormir(500); const parado = await como(); confere('parado: o clique só leva a agulha', !parado.toca && parado.s > .2, parado);
  await P.js('app.project.activeSequence.setPlayerPosition("0");qe.project.getActiveSequence().player.play();return 1;'); await dormir(900); const antesDo = await como(); confere('está tocando', antesDo.toca && antesDo.s > .2, antesDo);
  for (const [n, onde] of [['1ª', x], ['2ª', Math.round(v.w * .45)], ['3ª', Math.round(v.w * .7)]]) {
    clica(onde); await dormir(700); const a = await como(); await dormir(500); const b = await como();
    confere(`${n} vez: pulou e segue tocando`, a.toca && b.toca && b.s > a.s + .2 && Math.abs(a.s - antesDo.s) > .3, [a, b]);
  }
  await P.js('qe.project.getActiveSequence().player.stop();return 1;'); await dormir(700); confere('parar para de verdade', !(await como()).toca);
} catch (e) { confere('parou', false, e.message); }
await P.js(`var q=app.project.sequences,i;try{qe.project.getActiveSequence().player.stop();}catch(e){}app.project.openSequence(${J(antes)});for(i=q.numSequences-1;i>=0;i--)if(String(q[i].name)===${J(M)})app.project.deleteSequence(q[i]);return 1;`).catch((e) => confere('limpeza', false, e.message));
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
