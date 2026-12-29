// node velocidade.mjs   — quanto custa ligar e refazer, por etapa.
import { P, montar, animar, motor, etapas, dormir } from './base.mjs';
const mov = (seg, f) => ({ 0: [[0, [0.2, 0.5]], [seg - 0.2, [0.8, 0.3 + f]]], 1: [[0, 100], [seg - 0.2, 160]], 4: [[0, 0], [seg - 0.2, 90]] });
const casos = process.argv[2] ? JSON.parse(process.argv[2]) : [[1, 2], [1, 10], [1, 40], [5, 10], [20, 10]];
for (const [filhos, seg] of casos) {
  const c = await montar(filhos, seg), s = (await P.host('parEstado')).seq, m = motor();
  await animar(c.ids[0], mov(seg, 0), true);
  let t0 = performance.now(); await m.X.ligar(s, c.ids.slice(1), c.ids[0]);
  console.log(`\n${filhos} filho(s), ${seg} s: LIGAR ${(performance.now() - t0).toFixed(0)} ms\n   ${etapas(m.t)}`);
  const tempos = [];
  for (let i = 1; i <= 3; i++) { await animar(c.ids[0], mov(seg, i / 50), true); m.zera(); t0 = performance.now(); const r = await m.X.refazer(s, false, false); tempos.push(performance.now() - t0); if (r.n !== filhos) console.log('   refez', r.n, [...r.erros]); }
  console.log(`   REFAZER ${tempos.map((x) => x.toFixed(0)).join(', ')} ms\n   ${etapas(m.t)}`);
  t0 = performance.now(); m.zera(); await m.X.refazer(s, false, false); console.log(`   nada mudou: ${(performance.now() - t0).toFixed(0)} ms | ${etapas(m.t)}`);
}
P.fechar(); process.exit();
