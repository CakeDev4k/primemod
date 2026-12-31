// A agulha que gruda no corte com o ímã ligado (Gestos do mouse), no Premiere de verdade: node ima.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { abrir, noTeste, raiz, dormir } from './ponte.mjs';
const P = abrir(), NOME = 'Ima bancada', CORTE = 187, MOVE = 0x200, APERTA = 0x201, SOLTA = 0x202;
const ps = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'gestos.ps1'), ...a], { encoding: 'utf8', windowsHide: true }); const r = JSON.parse(s.stdout || '{"erro":"mudo"}'); if (r.erro) throw new Error(r.erro + s.stderr); return r; };
const clica = async (x, y) => { ps('-passos', JSON.stringify([['t', MOVE, x, y, 0], ['', 0, 60], ['t', APERTA, x, y, 1], ['t', SOLTA, x, y, 0]])); await dormir(250); return P.js(`var s=app.project.activeSequence;if(s.name!=="${NOME}")throw new Error("Outra sequencia");return Math.round(Number(s.getPlayerPosition().ticks)/Number(s.timebase));`); };
// Até o 24 o ímã aceso é o desenho colorido; do 25 em diante, o fundo do botão. Na foto da timeline a 100%.
const antigo = parseInt(await P.js('return app.version;'), 10) < 25, IMA = antigo ? [61, 35] : [56, 40];
const aceso = () => {
  const f = path.join(os.tmpdir(), 'ima.png'); ps('-foto', f);
  const { stdout: b } = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', antigo ? 'crop=73:1:58:34' : 'crop=32:1:40:46', '-f', 'rawvideo', '-pix_fmt', antigo ? 'rgb24' : 'gray', '-'], { windowsHide: true }); fs.rmSync(f, { force: true });
  // O marcador, ao lado, é sempre cinza.
  return antigo ? [0, 1, 2].some((c) => Math.abs(b[c] - b[72 * 3 + c]) > 40) : Math.abs(b[8] - b[0]) > 12;
};
let ruim = 0, era = '', minimizado = false, trocou = false;
const confere = (nome, ok, n) => { if (!ok) ruim++; console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}  ${n}`); };
try {
  await noTeste(P);
  minimizado = ps('-janela', 'abre').minimizado;
  era = await P.js(`var e=String(app.project.activeSequence.sequenceID),r=app.project.rootItem,q=app.project.sequences,i,g=null,s,c,t=new Time();for(i=q.numSequences-1;i>=0;i--)if(q[i].name==="${NOME}")app.project.deleteSequence(q[i]);
for(i=0;i<r.children.numItems&&!g;i++)if(r.children[i].name==="fundo.png")g=r.children[i];if(!g)throw new Error("rode cena.mjs antes");var sai=g.getOutPoint().seconds;g.setOutPoint(g.getInPoint().seconds+10,4);s=app.project.createNewSequenceFromClips("${NOME}",[g],r);g.setOutPoint(sai,4);app.project.openSequence(s.sequenceID);s=app.project.activeSequence;
t.ticks=String(${CORTE}*Number(s.timebase));c=s.videoTracks[0].clips;c[0].end=t;s.videoTracks[0].overwriteClip(g,t.ticks);t.ticks=String(${CORTE * 2}*Number(s.timebase));c[1].end=t;s.setPlayerPosition("0");return e;`);
  await dormir(1200);
  const [, w, h] = ps().t, y = Math.round(h * .25);  // vazio, acima do V1: o clique só leva a agulha
  if (!aceso()) { trocou = true; await clica(...IMA); }
  confere('o ímã está ligado', aceso(), '');
  // Seis pontos dizem o zoom, pela mediana: com o ímã ligado, um deles pode grudar numa ponta. A sequência nasceu com 10 s para o zoom sair sempre parecido, seja qual for a duração das imagens nas preferências.
  const xs = [.35, .45, .55, .65, .75, .85].map((k) => Math.round(w * k)), qs = [], meio = (l) => l.sort((p, q) => p - q)[l.length >> 1], b = Math.round(w * .8);
  for (const v of xs) qs.push(await clica(v, y));
  const porPx = meio(xs.flatMap((v, i) => xs.slice(i + 1).map((o, k) => (qs[i + 1 + k] - qs[i]) / (o - v)))), x = Math.round((CORTE - meio(xs.map((v, i) => qs[i] - porPx * v))) / porPx);
  if (!(porPx > .3)) throw new Error('o clique não levou a agulha: ' + qs);
  for (const d of [-7, -4, 3, 6]) { await clica(b, y); const q = await clica(x + d, y); confere(`a ${d} pontos do corte, com o ímã`, q === CORTE, `quadro ${q}, corte ${CORTE}`); }
  const longe = await clica(x + 60, y); confere('longe do corte, vai aonde o mouse está', Math.abs(longe - (CORTE + 60 * porPx)) <= 2 * porPx + 1, longe);
  await clica(...IMA); trocou = !trocou; confere('o ímã apagou', !aceso(), '');
  const solta = await clica(x + 6, y); confere('sem o ímã, não gruda', Math.abs(solta - (CORTE + 6 * porPx)) <= 1.5 * porPx + 1 && solta !== CORTE, `quadro ${solta}`);
} catch (e) { ruim++; console.log('FALHOU', e.message); } finally {
  if (trocou) await clica(...IMA).catch(() => {});  // o ímã como estava
  if (era) await P.js(`var q=app.project.sequences,i;for(i=q.numSequences-1;i>=0;i--)if(q[i].name==="${NOME}")app.project.deleteSequence(q[i]);app.project.openSequence(${JSON.stringify(era)});return 1;`).catch(() => {});
  if (minimizado) ps('-janela', 'fecha');
  P.fechar();
}
console.log(ruim ? ruim + ' FALHAS' : 'TUDO CERTO');
process.exit(ruim ? 1 : 0);
