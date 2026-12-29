// Fecha e reabre o projeto de uma vez (o número do histórico trava) e usa o relógio novo.
import { P, montar, animar, dormir } from './base.mjs';
import { pede, require } from './ponte.mjs';
const Seguidor = require('../../js/seguidor.js');
await P.js('app.project.save();var p=app.project,f=p.path;p.closeDocument(0,0);app.openDocument(f,true,true,true);return 1;'); await dormir(2500);
await P.js('if(!app.project.activeSequence||app.project.activeSequence.name!=="Parent bancada")app.project.openSequence(app.project.sequences[0].sequenceID);return 1;');
const c = await montar(2, 5), seq = (await P.host('parEstado')).seq, h = (await P.host('parEstado')).hist;
const s = Seguidor.criar({ host: P.host, pede, espera: dormir, avisa() {} });
await s.preparar(); s.viver();
await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [4, [0.8, 0.3]]] }, true); await s.ligar(seq, c.ids.slice(1), c.ids[0]);
console.log('travado?', h === (await P.host('parEstado')).hist, '| vínculos', s.estado().linhas.length);
const ef = async () => JSON.stringify((await P.host('parClipe', { seq, id: c.ids[1], filho: true })).clipe.efeito);
for (let i = 0; i < 5; i++) {
  await dormir(700); const antes = await ef(); await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [4, [0.3 + i / 9, 0.9 - i / 9]]] }, true);
  const t = performance.now(); let v = antes; while (v === antes && performance.now() - t < 8000) { await dormir(30); v = await ef(); }
  console.log(v === antes ? 'NÃO acompanhou' : `acompanhou em ${(performance.now() - t).toFixed(0)} ms`, s.estado().problema);
}
for (const f of c.ids.slice(1)) await s.soltar(seq, f); console.log('soltou', s.estado().linhas.length); P.fechar(); process.exit();
