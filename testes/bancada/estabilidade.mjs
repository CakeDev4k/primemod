// Precisão quadro a quadro e estabilidade: node estabilidade.mjs
// Compara o Transform gravado, lido de volta do Premiere, com a conta feita sobre todos os quadros.
import { P, V, montar, animar, motor, dormir } from './base.mjs';
import { pede } from './ponte.mjs';
let falhas = 0;
const confere = (nome, ok, mais = '') => { if (!ok) falhas++; console.log(ok ? 'ok    ' : 'FALHOU', nome, mais); };
const seq = (await P.host('parEstado')).seq, SEG = 5, TAM = { pai: [600, 310], filho: [800, 800] };
const clipe = async (id) => (await P.host('parClipe', { seq, id, filho: true })).clipe;
async function valores(c, prop, efeito) {
  const n = Number((BigInt(c.fim) - BigInt(c.ini)) / BigInt(c.quadro)), r = [];
  for (let i = 0; i < n; i += 150) r.push(...(await P.host('parValores', { seq, id: c.id, efeito, prop, de: String(BigInt(c.inp) + BigInt(i) * BigInt(c.quadro)), quadro: c.quadro, n: Math.min(150, n - i) })).v);
  return r;
}
async function poses(c, tam) {
  const [p, e, r, a] = [await valores(c, 0), await valores(c, 1), await valores(c, 4), await valores(c, 5)];
  return p.map((q, i) => ({ x: q[0] * c.W, y: q[1] * c.H, e: e[i] / 100, r: r[i], ax: a[i][0] * tam[0], ay: a[i][1] * tam[1] }));
}
// Onde caem os quatro cantos do filho na tela, com o Transform e depois o Movimento.
const cantos = (f, ef, [w, h]) => [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => {
  const t = (X, Y, g, s) => { const a = g * Math.PI / 180; return [(X * Math.cos(a) - Y * Math.sin(a)) * s, (X * Math.sin(a) + Y * Math.cos(a)) * s]; };
  const [a, b] = t(x - w / 2, y - h / 2, ef.r, ef.e / 100), [c, d] = t(a + ef.x * w - f.ax, b + ef.y * h - f.ay, f.r, f.e);
  return [c + f.x, d + f.y];
});
// cadeia: ids do pai imediato para cima; p0 é a pose de cada um no quadro do vínculo (o primeiro).
// Num filho cortado os quadros do pai começam depois.
async function desvio(id, cadeia, p0s) {
  const c = await clipe(id), f = await poses(c, TAM.filho), ups = [];
  for (const i of cadeia) { const k = await clipe(i); ups.push({ p: await poses(k, TAM.pai), salto: Number((BigInt(c.ini) - BigInt(k.ini)) / BigInt(c.quadro)) }); }
  const x = await valores(c, 1, true), e = await valores(c, 3, true), r = await valores(c, 7, true);
  let max = 0, onde = -1, soma = 0;
  f.forEach((pf, i) => {
    let d = null;
    for (let j = ups.length - 1; j >= 0; j--) d = V.mudanca(V.noMundo(ups[j].p[i + ups[j].salto], d), p0s[j]);
    const a = cantos(pf, V.efeito(pf, d, ...TAM.filho), TAM.filho), b = cantos(pf, { x: x[i][0], y: x[i][1], e: e[i], r: r[i] }, TAM.filho);
    const m = Math.max(...a.map((q, k) => Math.hypot(q[0] - b[k][0], q[1] - b[k][1])));
    soma += m; if (m > max) { max = m; onde = i; }
  });
  return { max, onde, media: soma / f.length, n: f.length };
}
const preciso = async (nome, id, cadeia, p0s) => { const d = await desvio(id, cadeia, p0s); confere(nome, d.max < 0.1, `pior ${d.max.toFixed(3)} px no quadro ${d.onde}, média ${d.media.toFixed(4)}, ${d.n} quadros`); };
const inicio = async (id, tam) => (await poses(await clipe(id), tam))[0];
const hist = async () => (await P.host('parEstado')).hist;
async function historico(qual, n) { for (let i = 0; i < n; i++) { const h = await hist(); await P.js(`qe.project.${qual}();return 1;`); for (let k = 0; k < 50 && (await hist()) === h; k++) await dormir(10); } }

const casos = {
  'reto, com paradas': [{ 0: [[0, [0.2, 0.5]], [1, [0.2, 0.5]], [2, [0.8, 0.5]], [4, [0.8, 0.2]]], 1: [[0, 100], [3, 180]], 4: [[1, 0], [4, 360]] }, false],
  'curva suave': [{ 0: [[0, [0.2, 0.5]], [1.5, [0.8, 0.2]], [3, [0.5, 0.9]], [4.5, [0.1, 0.4]]], 1: [[0, 60], [2, 220], [4.6, 90]], 4: [[0, -40], [2.5, 400], [4.6, 10]] }, true],
  'tremor': [{ 0: Array.from({ length: 40 }, (_, i) => [i * 0.12, [0.5 + 0.05 * Math.sin(i * 2.4), 0.5 + 0.05 * Math.cos(i * 3.1)]]), 4: Array.from({ length: 40 }, (_, i) => [i * 0.12, 5 * Math.sin(i * 1.7)]) }, false],
};
for (const [nome, [k, suave]] of Object.entries(casos)) {
  const c = await montar(1, SEG), m = motor();
  await animar(c.ids[0], k, suave); await animar(c.ids[1], { 0: [[0, [0.6, 0.6]], [4, [0.4, 0.3]]], 1: [[0, 50], [4, 70]], 4: [[0, 20], [4, -30]] }, true);
  await m.X.ligar(seq, [c.ids[1]], c.ids[0]);
  await preciso(nome, c.ids[1], [c.ids[0]], [await inicio(c.ids[0], TAM.pai)]);
}
{ // histórico, corte e avô
  const c = await montar(2, SEG), [p, f, n] = c.ids, m = motor();
  await animar(p, casos['curva suave'][0], true); await animar(f, { 0: [[0, [0.6, 0.6]], [4, [0.4, 0.3]]], 1: [[null, 50]] }, true); await animar(n, { 1: [[null, 30]] });
  await m.X.ligar(seq, [f], p); await m.X.ligar(seq, [n], f);
  const p0 = await inicio(p, TAM.pai), f0 = await inicio(f, TAM.filho);
  // O avô: a pose do filho no mundo já conta o pai dele, que no primeiro quadro não mudou nada.
  await preciso('avô, pai e neto', n, [f, p], [f0, p0]);
  const antes = await hist(), e1 = JSON.stringify((await clipe(f)).efeito);
  await animar(p, { 0: [[0, [0.2, 0.5]], [4, [0.9, 0.1]]] }, true); const editou = await hist(), r = await m.X.refazer(seq, false, false), depois = await hist();
  confere('refez filho e neto num passo só', r.n === 2 && depois === editou + 1, `${antes} → ${editou} → ${depois}`);
  await preciso('depois da edição', n, [f, p], [f0, p0]);
  const e2 = JSON.stringify((await clipe(f)).efeito);
  await historico('undo', depois - antes);
  confere('Ctrl+Z devolve tudo', JSON.stringify((await clipe(f)).efeito) === e1 && await hist() === antes);
  await historico('redo', depois - antes);
  confere('refazer devolve tudo', JSON.stringify((await clipe(f)).efeito) === e2, `hist ${await hist()}`);
}
{ // 30 edições seguidas: nada acumula, nada fica para trás
  const c = await montar(3, SEG), [p, ...fs] = c.ids, m = motor();
  await animar(p, casos['curva suave'][0], true); await m.X.ligar(seq, fs, p);
  const p0 = await inicio(p, TAM.pai), l = []; let ruim = 0;
  for (let i = 0; i < 20; i++) {
    await animar(p, { 0: [[0, [p0.x / 1920, p0.y / 1080]], [1 + (i % 3), [0.3 + (i % 7) / 14, 0.2 + (i % 5) / 9]], [4.5, [0.5, 0.5]]] }, true);
    const t = performance.now(), r = await m.X.refazer(seq, false, false); l.push(performance.now() - t); if (r.n !== 3 || r.erros.size) ruim++;
  }
  confere('20 edições seguidas, 3 filhos', !ruim, `primeira ${l[0].toFixed(0)} ms, última ${l.at(-1).toFixed(0)} ms, pedidos cobertos ${pede.cobertos}`);
  await preciso('depois das 20', fs[2], [p], [p0]);
  const n = (await P.js('var s=app.project.activeSequence,c=s.videoTracks[2].clips[0],i,n=0;for(i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Geometry2")n++;return n;'));
  confere('um Transform só por filho', n === 1, String(n));
  for (const f of fs) await m.X.soltar(seq, f);
  confere('soltar limpa', !(await clipe(fs[0])).efeito && !m.mem.dados);
}
{ // filho cortado no meio: os dois pedaços continuam seguindo
  const c = await montar(1, SEG), [p, f] = c.ids, m = motor();
  await animar(p, casos['curva suave'][0], true); await animar(f, { 0: [[0, [0.6, 0.6]], [4, [0.4, 0.3]]], 1: [[null, 50]] }, true);
  await m.X.ligar(seq, [f], p); const p0 = await inicio(p, TAM.pai);
  await P.js('qe.project.getActiveSequence().getVideoTrackAt(2).razor("00:00:02:00");return 1;');
  const ids = await P.js('var k=app.project.activeSequence.videoTracks[2].clips,i,r=[];for(i=0;i<k.numItems;i++)r.push(String(k[i].nodeId));return r;');
  const r1 = await m.X.refazer(seq, true, false); confere('cortou o filho', ids.length === 2 && m.X.vinculos().length === 2 && !r1.erros.size, `${ids.length} pedaços, ${m.X.vinculos().length} vínculos`);
  await animar(p, { 0: [[0, [p0.x / 1920, p0.y / 1080]], [2, [0.8, 0.7]], [4.5, [0.3, 0.2]]] }, true); await m.X.refazer(seq, false, false);
  for (const [i, id] of ids.entries()) await preciso(`pedaço ${i + 1} depois de mexer no pai`, id, [p], [p0]);
}
console.log(falhas ? falhas + ' FALHAS' : 'TUDO CERTO'); P.fechar(); process.exit(falhas ? 1 : 0);
