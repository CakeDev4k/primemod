// O agente aberto no Premiere acompanha sozinho? node agente.mjs
import { P, montar, animar, motor, dormir } from './base.mjs';
const c = await montar(1, 5), seq = (await P.host('parEstado')).seq, m = motor({ real: true });
await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [4, [0.8, 0.3]]] }, true); await m.X.ligar(seq, [c.ids[1]], c.ids[0]);
await dormir(3000);
const ef = async () => JSON.stringify((await P.host('parClipe', { seq, id: c.ids[1], filho: true })).clipe.efeito);
for (let i = 0; i < 5; i++) {
  const antes = await ef(), h0 = (await P.host('parEstado')).hist; await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [4, [0.3 + i / 9, 0.9 - i / 9]]] }, true);
  const t = performance.now(); let v = antes; while (v === antes && performance.now() - t < 6000) { await dormir(30); v = await ef(); }
  console.log(v === antes ? 'NÃO acompanhou em 6 s' : `acompanhou em ${(performance.now() - t).toFixed(0)} ms`, 'hist', h0, '→', (await P.host('parEstado')).hist);
  await dormir(500);
}
await m.X.soltar(seq, c.ids[1]).catch((e) => console.log(e.message)); P.fechar(); process.exit();
