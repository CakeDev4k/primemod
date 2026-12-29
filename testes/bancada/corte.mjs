// Cortar o filho antes, no meio e depois da curva: node corte.mjs
import { P, V, montar, motor, dormir } from './base.mjs';
import { curvar } from './curvar.mjs';
const seq = (await P.host('parEstado')).seq, SEG = 4, W = process.argv[2] ? [1920, 1080] : [800, 800], SUAVE = [0.42, 0, 0.58, 1], FORTE = [0.0001, 0, 0, 1];
const clipe = async (id) => (await P.host('parClipe', { seq, id, filho: true })).clipe;
const valores = async (c, prop, efeito) => (await P.host('parValores', { seq, id: c.id, efeito, prop, de: c.inp, quadro: c.quadro, n: Number((BigInt(c.fim) - BigInt(c.ini)) / BigInt(c.quadro)) })).v;
const mov = async (c) => { const [p, e, r, a] = [await valores(c, 0), await valores(c, 1), await valores(c, 4), await valores(c, 5)]; return p.map((q, i) => ({ x: q[0] * c.W, y: q[1] * c.H, e: e[i] / 100, r: r[i], ax: a[i][0] * W[0], ay: a[i][1] * W[1] })); };
async function desvio(pai, filho, p0) {
  const k = await clipe(pai), pp = await mov(k), c = await clipe(filho), f = await mov(c), x = await valores(c, 1, true), e = await valores(c, 3, true), salto = Number((BigInt(c.ini) - BigInt(k.ini)) / BigInt(c.quadro));
  let m = 0; f.forEach((q, i) => { const d = V.efeito(q, V.mudanca(pp[i + salto], p0), ...W); m = Math.max(m, Math.hypot((d.x - x[i][0]) * W[0], (d.y - x[i][1]) * W[1]), Math.abs(d.e - e[i]) * 4); });
  return m;
}
let falhas = 0;
const MOG = process.argv[2], esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
for (const [nc, curva] of [['suave', SUAVE], ['forte', FORTE]]) for (const [onde, tc] of [['antes', '00:00:00:10'], ['no meio', '00:00:01:15'], ['depois', '00:00:03:00']]) {
  const c = await montar(1, SEG), m = motor(), p = c.ids[0]; let f = c.ids[1];
  // Modelo no lugar da imagem: node corte.mjs <arquivo.mogrt>
  if (MOG) f = await P.js(`var s=app.project.activeSequence,k=s.videoTracks[2].clips,z=new Time();k[0].remove(false,false);var g=s.importMGT(${esc(MOG)},"0",2,0);z.seconds=${SEG};k=s.videoTracks[2].clips;k[0].end=z;return String(k[0].nodeId);`);
  const anda = (y) => ({ 0: [[1, [0.1, 0.5], curva], [2.4, [0.7, y]]], 1: [[1, 100, curva], [2.4, 150]] });
  await curvar(p, anda(0.5)); await curvar(f, { 0: [[0, [0.6, 0.4]]], 1: [[0, 60]] });
  await m.X.ligar(seq, [f], p); const p0 = (await mov(await clipe(p)))[0], kf = async (id) => (await clipe(id)).efeito.s.map((s) => s[0]).join('/');
  const antes = await kf(f);
  await P.js(`qe.project.getActiveSequence().getVideoTrackAt(2).razor("${tc}");return 1;`);
  const ids = await P.js('var k=app.project.activeSequence.videoTracks[2].clips,i,r=[];for(i=0;i<k.numItems;i++)r.push(String(k[i].nodeId));return r;'), cru = []; for (const i of ids) cru.push(await kf(i));
  const saltou = []; for (const i of ids) saltou.push((await desvio(p, i, p0)).toFixed(3));
  const r1 = await m.X.refazer(seq, true, false), d1 = []; for (const i of ids) d1.push((await desvio(p, i, p0)).toFixed(3));
  await curvar(p, anda(0.8)); const r2 = await m.X.refazer(seq, false, false, { leve: true }), d2 = [], k2 = []; for (const i of ids) { d2.push((await desvio(p, i, p0)).toFixed(3)); k2.push(await kf(i)); }
  const ok = ids.length === 2 && !r1.erros.size && !r2.erros.size && [...d1, ...d2].every((x) => x < 0.1); if (!ok) falhas++;
  console.log(ok ? 'ok    ' : 'FALHOU', nc, onde.padEnd(8), `kf ${antes} → corte ${cru.join(' + ')} (desvio ${saltou}) | acertou ${r1.n}: ${d1} | pai mudou ${r2.n}: ${d2}, kf ${k2.join(' + ')}`, [...r1.erros.values(), ...r2.erros.values()].join('; '), m.X.semCurva);
}
void dormir; console.log(falhas ? falhas + ' FALHAS' : 'TUDO CERTO'); P.fechar(); process.exit();
