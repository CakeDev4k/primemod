// Curva exata do Parent no Premiere de verdade: node curva.mjs
import { P, V, montar, motor, dormir } from './base.mjs';
import { curvar } from './curvar.mjs';
const seq = (await P.host('parEstado')).seq, SEG = 3, TAM = { pai: [600, 310], filho: [800, 800] };
const FORTE = [0.05, 0.9, 0.1, 1], SUAVE = [0.42, 0, 0.58, 1];
const clipe = async (id) => (await P.host('parClipe', { seq, id, filho: true })).clipe;
async function valores(c, prop, efeito) { const n = Number((BigInt(c.fim) - BigInt(c.ini)) / BigInt(c.quadro)); return (await P.host('parValores', { seq, id: c.id, efeito, prop, de: c.inp, quadro: c.quadro, n })).v; }
async function poses(c, t) { const [p, e, r, a] = [await valores(c, 0), await valores(c, 1), await valores(c, 4), await valores(c, 5)]; return p.map((q, i) => ({ x: q[0] * c.W, y: q[1] * c.H, e: e[i] / 100, r: r[i], ax: a[i][0] * t[0], ay: a[i][1] * t[1] })); }
const cantos = (f, ef, [w, h]) => [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => { const t = (X, Y, g, s) => { const a = g * Math.PI / 180; return [(X * Math.cos(a) - Y * Math.sin(a)) * s, (X * Math.sin(a) + Y * Math.cos(a)) * s]; }; const [a, b] = t(x - w / 2, y - h / 2, ef.r, ef.e / 100), [c, d] = t(a + ef.x * w - f.ax, b + ef.y * h - f.ay, f.r, f.e); return [c + f.x, d + f.y]; });
async function desvio(pai, filho) {
  const pp = await poses(await clipe(pai), TAM.pai), c = await clipe(filho), f = await poses(c, TAM.filho), x = await valores(c, 1, true), e = await valores(c, 3, true), r = await valores(c, 7, true);
  let m = 0; f.forEach((q, i) => { const a = cantos(q, V.efeito(q, V.mudanca(pp[i], pp[0]), ...TAM.filho), TAM.filho), b = cantos(q, { x: x[i][0], y: x[i][1], e: e[i], r: r[i] }, TAM.filho); a.forEach((z, k) => { m = Math.max(m, Math.hypot(z[0] - b[k][0], z[1] - b[k][1])); }); });
  return m;
}
const casos = {
  'só anda, forte': { 0: [[0, [-0.4, 0.5], FORTE], [1, [0.5, 0.5]]] },
  'diagonal suave': { 0: [[0, [0.1, 0.2], SUAVE], [2, [0.7, 0.6]]] },
  'só escala': { 1: [[0, 100, SUAVE], [2, 160]] },
  'anda e escala': { 0: [[0, [0.1, 0.5], FORTE], [2, [0.5, 0.5]]], 1: [[0, 100, FORTE], [2, 160]] },
  'gira': { 4: [[0, 0, SUAVE], [2, 30]] },
  'entra, para e sai': { 0: [[0, [-0.4, 0.5], FORTE], [1, [0.5, 0.5]], [2, [0.5, 0.5], SUAVE], [2.8, [1.4, 0.5]]] },
};
for (const [nome, k] of Object.entries(casos)) {
  const c = await montar(1, SEG), m = motor(); await curvar(c.ids[0], k); await curvar(c.ids[1], { 0: [[0, [0.7, 0.4]]], 1: [[0, 60]] });
  const h0 = (await P.host('parEstado')).hist, t = performance.now(); let e = '';
  try { await m.X.ligar(seq, [c.ids[1]], c.ids[0]); } catch (x) { e = x.message; }
  const ms = performance.now() - t, q = await clipe(c.ids[1]);
  console.log(nome.padEnd(20), e || `kf ${q.efeito.s.map((s) => s[0]).join('/')} | desvio ${(await desvio(...c.ids)).toFixed(3)} px | ${ms.toFixed(0)} ms | hist ${h0}→${(await P.host('parEstado')).hist}`, m.X.semCurva);
  if (m.X.semCurva) break;
}
void dormir; P.fechar(); process.exit();
