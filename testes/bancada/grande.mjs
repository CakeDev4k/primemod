// Quanto uma sequência cheia pesa: node grande.mjs [clipes]
import { P, montar, animar, motor, etapas } from './base.mjs';
import { conta } from './ponte.mjs';
const quer = +process.argv[2] || 400, c = await montar(3, 10), seq = (await P.host('parEstado')).seq;
await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [9, [0.8, 0.3]]] }, true);
const enche = (n) => P.js(`var s=app.project.activeSequence,i,a,g,z=new Time(),t=s.videoTracks[0];for(i=0;i<app.project.rootItem.children.numItems;i++){a=app.project.rootItem.children[i];if(a.name==="pai.png")g=a;}
for(i=0;i<${n};i++)t.overwriteClip(g,String(254016000000*(20+5*t.clips.numItems)));return t.clips.numItems;`);
const mede = async (nome, f, q = 15) => { const l = []; for (let i = 0; i < q; i++) { const t = performance.now(); await f(); l.push(performance.now() - t); } console.log('  ', nome, JSON.stringify(conta(l))); };
for (const alvo of [1, quer]) {
  const t = performance.now(); let n = 1; while (n < alvo && performance.now() - t < 40000) n = await enche(Math.min(25, alvo - n));
  console.log(`\nV1 com ${n} clipes`);
  await mede('parEstado', () => P.host('parEstado')); await mede('parClipe filho', () => P.host('parClipe', { seq, id: c.ids[3], filho: true })); await mede('parSelecao', () => P.host('parSelecao')); await mede('parLista', () => P.host('parLista', { id: c.ids[3] }));
  const m = motor(); let a = performance.now(); await m.X.ligar(seq, c.ids.slice(1), c.ids[0]); console.log(`   ligar 3: ${(performance.now() - a).toFixed(0)} ms | ${etapas(m.t)}`);
  await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [9, [0.7, 0.3 + n / 9999]]] }, true); m.zera(); a = performance.now(); await m.X.refazer(seq, false, false); console.log(`   refazer 3: ${(performance.now() - a).toFixed(0)} ms | ${etapas(m.t)}`);
  for (const f of c.ids.slice(1)) await m.X.soltar(seq, f);
}
P.fechar(); process.exit();
