// Antes e depois: node antes-depois.mjs <parenting.js antigo> [filhos,segundos ...]
import { P, montar, motor, etapas, dormir } from './base.mjs';
import { require } from './ponte.mjs';
import { curvar } from './curvar.mjs';
const velho = require(process.argv[2]), S = [0.42, 0, 0.58, 1], seq = (await P.host('parEstado')).seq;
const clipe = async (id) => (await P.host('parClipe', { seq, id, filho: true })).clipe;
const muda = (id, seg, f) => curvar(id, { 0: [[0, [0.2, 0.5], S], [seg - 0.2, [0.8, 0.3 + f]]], 1: [[0, 100, S], [seg - 0.2, 160]] });
const med = (l) => l.sort((a, b) => a - b)[l.length >> 1].toFixed(0);
for (const caso of process.argv.slice(3)) {
  const [n, seg] = caso.split(',').map(Number), linha = [];
  for (const [nome, Pa] of [['antes', velho], ['agora', undefined]]) {
    const c = await montar(n, seg), m = motor({ Parenting: Pa }); await muda(c.ids[0], seg, 0);
    let t = performance.now(); await m.X.ligar(seq, c.ids.slice(1), c.ids[0]); const liga = performance.now() - t, kf = (await clipe(c.ids[1])).efeito.s.map((s) => s[0]);
    const pai = [], nada = []; await m.X.refazer(seq, false, false);
    for (let i = 1; i <= 3; i++) { await muda(c.ids[0], seg, i / 50); t = performance.now(); const r = await m.X.refazer(seq, false, false, { leve: !Pa }); pai.push(performance.now() - t); if (r.n !== n) console.log('refez', r.n, [...r.erros]); }
    await P.js('var q=app.project.activeSequence.getSelection(),i;for(i=0;q&&i<q.length;i++)q[i].setSelected(false,true);return 1;');
    for (let i = 0; i < 5; i++) { m.zera(); t = performance.now(); await m.X.refazer(seq, false, false, { leve: !Pa }); nada.push(performance.now() - t); }
    console.log(`${n} filhos, ${seg} s, ${nome}: kf ${kf.join('/')} | ligar ${liga.toFixed(0)} ms | pai mudou ${med(pai)} ms | outra edição ${med(nada)} ms | ${etapas(m.t)}`, m.X.semCurva);
  }
}
void dormir; P.fechar(); process.exit();
