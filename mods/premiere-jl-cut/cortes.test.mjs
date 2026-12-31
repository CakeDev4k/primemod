// node --test cortes.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('../../testes/premiere-falso.js'), { Q, T, Prop } = F, texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

// clipes: [id, começo, duração, entrada no arquivo, { propriedades do Movimento }, efeitos]
function monta({ video = [], som = [], sel = [], motor = true } = {}) {
  const faz = (l) => { const r = l.map(([id, ini, dur, ent, m, extra]) => { const c = F.clipe(id, id, ini, dur, m, extra, ent); c.outPoint = T((ent + dur) * Q); return c; }); r.numItems = r.length; return r; };
  const v = faz(video), a = faz(som), { app, seq } = F.premiere(v);
  seq.audioTracks = Object.assign([{ clips: a }], { numTracks: 1 });
  seq.sel = [...v, ...a].filter((c) => sel.includes(c.nodeId));
  const $ = motor ? { thresholdMotor: 'x' } : {}, Ext = function () { return { thAlcas: (t) => Prop.alcas.thAlcas(t) }; };
  new Function('$', 'app', 'Time', 'ExternalObject', texto('./cortes.jsx'))($, app, F.Time, Ext);
  const chama = (n, d) => { const r = JSON.parse($.thresholdCortes[n](d)); if (!r.ok) throw new Error(r.erro); return r; };
  const corta = (c, { ini = 0, fim = 0 }) => { c.start = T(c.start._t + ini * Q); c.inPoint = T(c.inPoint._t + ini * Q); c.end = T(c.end._t + fim * Q); c.outPoint = T(c.outPoint._t + fim * Q); };
  return { $, app, seq, v, a, chama, corta };
}
const chaves = (p) => p.k.map((k) => Math.round(k.t / Q)), ops = (c) => c.components[0].properties[0];
const comOp = (c, ts) => { const p = ops(c); p.anim = true; p.k = ts.map((t, i) => ({ t: t * Q, v: i * 10, tipo: 5, a: [i, .2, i, .3] })); return p; };
const TUDO = { inicio: true, fim: true }, SO = { inicio: true, fim: false };

test('só o corte com os dois lados selecionados, na faixa certa', () => {
  const l = { video: [['a', 0, 100, 0], ['b', 100, 100, 50], ['c', 200, 50, 0], ['d', 260, 50, 0]], som: [['x', 0, 100, 0], ['y', 100, 100, 50]] };
  const e = monta({ ...l, sel: ['a', 'b'] }).chama('ver'); assert.equal(e.cortes, '0 100'); assert.equal(e.fps, 30);
  assert.equal(monta({ ...l, sel: ['x', 'y'] }).chama('ver').cortes, '-1 100');
  assert.equal(monta({ ...l, sel: ['a', 'b', 'x', 'y'] }).chama('ver').cortes, '0 100\n-1 100');
  assert.equal(monta({ ...l, sel: ['a', 'c'] }).chama('ver').cortes, ''); assert.equal(monta({ ...l, sel: ['c', 'd'] }).chama('ver').cortes, ''); assert.equal(monta({ ...l, sel: ['b'] }).chama('ver').cortes, '');
});
test('rolar o corte leva a entrada, com o mesmo jeito, num Ctrl+Z só', () => {
  for (const anda of [-30, 40]) {
    const S = monta({ video: [['a', 0, 100, 0], ['b', 100, 200, 50]] }), p = comOp(S.v[1], [50, 62, 70]); comOp(S.v[0], [0, 10]);
    const era = structuredClone(p.k), passos = Prop.alcas.historico;
    S.chama('antes', { quadro: 101, folga: 5 }); assert.equal(S.chama('depois', SO).mudou, 0);
    S.corta(S.v[0], { fim: anda }); S.corta(S.v[1], { ini: anda });
    const r = S.chama('depois', SO);
    assert.equal(r.mudou, 2); assert.equal(r.n, 3); assert.deepEqual(chaves(p), [50 + anda, 62 + anda, 70 + anda]);
    assert.deepEqual(p.k.map((k) => [k.v, k.a, k.tipo]), era.map((k) => [k.v, k.a, k.tipo]));
    assert.deepEqual(chaves(ops(S.v[0])), [0, 10]); assert.equal(Prop.alcas.historico, passos + 1); assert.equal(S.v[1].name, 'b');
    assert.equal(S.chama('depois', SO).mudou, 0);
    Prop.alcas.desfazer(); assert.deepEqual(chaves(p), [50, 62, 70]);
  }
});
test('passo que cai em cima de outro keyframe: nada se perde, e o Ctrl+Z devolve tudo', () => {
  const S = monta({ video: [['b', 100, 200, 50]] }), p = comOp(S.v[0], [50, 60, 70]);
  S.chama('antes', { quadro: 100, folga: 5 }); S.corta(S.v[0], { ini: 10 }); S.chama('depois', SO);
  assert.deepEqual(chaves(p), [60, 70, 80]); assert.deepEqual(p.k.map((k) => k.v), [0, 10, 20]); Prop.alcas.desfazer(); assert.deepEqual(chaves(p), [50, 60, 70]); assert.deepEqual(p.k.map((k) => k.v), [0, 10, 20]);
});
test('quais keyframes são do começo', () => {
  const N = monta().$.thresholdCortes.novos, m = { de: 0, ate: 100 }, anda = (ts, d = 10, s = false) => N(ts, m, d, s);
  assert.deepEqual(anda([0, 12]), [10, 22]); assert.deepEqual(anda([0, 60]), [10, 70]);     // entrada, mesmo passando da metade
  assert.deepEqual(anda([0, 100]), [10, 100]);                                               // zoom lento: continua indo de ponta a ponta
  assert.deepEqual(anda([0, 8, 92, 100]), [10, 18, 92, 100]);                                // entrada e saída
  assert.equal(anda([90, 100]), null); assert.equal(anda([]), null);                         // só saída
  assert.deepEqual(anda([0, 25, 50, 75, 100]), [10, 35, 60, 85, 110]);                       // não para nunca: anda inteira
  assert.deepEqual(anda([0, 8, 92, 100], 90), [90, 98, 182, 190]);                           // encolheu demais: todos
  assert.deepEqual(anda([0, 8, 92, 100], -20, true), [0, 8, 72, 80]); assert.equal(anda([0, 8], -20, true), null); assert.deepEqual(anda([0, 100], 20, true), [0, 120]);
});
test('o fim só com a opção; deslizar e mover não mexem em nada; som também vai', () => {
  let S = monta({ video: [['a', 0, 100, 0]], som: [['x', 0, 100, 0]] }), p = comOp(S.v[0], [90, 100]), s = comOp(S.a[0], [0, 10]);
  S.chama('antes', { quadro: 100, folga: 5 }); S.corta(S.v[0], { fim: 20 }); assert.equal(S.chama('depois', SO).n, 0); assert.deepEqual(chaves(p), [90, 100]);
  S.chama('antes', { quadro: 120, folga: 5 }); S.corta(S.v[0], { fim: -30 }); assert.equal(S.chama('depois', TUDO).n, 2); assert.deepEqual(chaves(p), [60, 70]);
  S.chama('antes', { quadro: 0, folga: 5 }); S.v[0].inPoint = T(5 * Q); S.v[0].outPoint = T(S.v[0].outPoint._t + 5 * Q); assert.equal(S.chama('depois', TUDO).n, 0);
  S.chama('antes', { quadro: 0, folga: 5 }); S.v[0].start = T(9 * Q); S.v[0].end = T(S.v[0].end._t + 9 * Q); assert.equal(S.chama('depois', TUDO).mudou, 0);
  S.chama('antes', { quadro: 0, folga: 5 }); S.corta(S.a[0], { ini: 7 }); assert.equal(S.chama('depois', SO).n, 2); assert.deepEqual(chaves(s), [7, 17]);
});
test('o Transform do Parent, a velocidade e o que o script não lê ficam como estão', () => {
  const lista = (l) => Object.assign(l, { numItems: l.length }), K = [[0, 0], [10, 1]];
  const par = { displayName: 'Transform', matchName: 'AE.ADBE Geometry2', properties: lista([new Prop('a', 0), new Prop('Position', [0, 0], [[0, [0, 0]], [10, [1, 1]]]), new Prop('b', 0), new Prop('c', 0), new Prop('d', 0), new Prop('Skew', 0), new Prop('Skew Axis', 10003)]) };
  const vel = { displayName: 'Time Remapping', matchName: 'AE.ADBE TimeRemapping', properties: lista([new Prop('Speed', 1, K)]) }, masc = { displayName: 'Mask', matchName: 'M', properties: lista([new Prop('Path', 'x', [[0, 'a'], [10, 'b']]), new Prop('Feather', 0, K)]) };
  const S = monta({ video: [['a', 0, 100, 0, {}, [par, vel, masc]]] }); S.chama('antes', { quadro: 0, folga: 3 }); S.corta(S.v[0], { ini: 5 });
  const r = S.chama('depois', SO); assert.equal(r.n, 2); assert.equal(r.pulou, 1);
  assert.deepEqual([par.properties[1], vel.properties[0], masc.properties[0], masc.properties[1]].map(chaves), [[0, 10], [0, 10], [0, 10], [5, 15]]);
});
test('os keyframes de uma expressão ficam: quem os refaz é o mod das Expressões', () => {
  const S = monta({ video: [['b', 100, 200, 50]] }), p = comOp(S.v[0], [50, 51, 53, 60]), alvo = S.v[0].components[0].matchName + '|0', T4 = (a, b, n, o = alvo) => [[o, String(a * Q), String(b * Q), n]];
  S.chama('antes', { quadro: 100, folga: 5 }); S.corta(S.v[0], { ini: 10 });
  assert.equal(S.chama('depois', { ...SO, expressoes: T4(50, 60, 4) }).n, 0); assert.deepEqual(chaves(p), [50, 51, 53, 60]);
  // De outra propriedade, ou com outros keyframes: anda como sempre.
  for (const l of [T4(50, 60, 4, 'outra|0'), T4(50, 61, 4), T4(50, 60, 90)]) {
    const Z = monta({ video: [['b', 100, 200, 50]] }), q = comOp(Z.v[0], [50, 51, 53, 60]);
    Z.chama('antes', { quadro: 100, folga: 5 }); Z.corta(Z.v[0], { ini: 10 }); Z.chama('depois', { ...SO, expressoes: l }); assert.deepEqual(chaves(q), [60, 61, 63, 70]);
  }
});
test('sem o motor, ou com o Premiere recusando: diz, e nada muda', () => {
  const S = monta({ video: [['a', 0, 100, 0]] }), p = comOp(S.v[0], [0, 10]); S.chama('antes', { quadro: 0, folga: 3 }); S.corta(S.v[0], { ini: 5 });
  Prop.alcas.recusar = true; try { assert.equal(S.chama('depois', SO).n, 0); } finally { Prop.alcas.recusar = false; } assert.deepEqual(chaves(p), [0, 10]);
  const Z = monta({ video: [['a', 0, 100, 0]], motor: false }); comOp(Z.v[0], [0, 10]); Z.chama('antes', { quadro: 0, folga: 3 }); Z.corta(Z.v[0], { ini: 5 }); assert.throws(() => Z.chama('depois', SO), /motor/);
});
test('o agente espera a edição aparecer e respeita as opções', async () => {
  const foi = []; let p, n = 0;
  const A = { script: () => async (nome, d) => { foi.push([nome, d]); return nome === 'ver' ? { seq: 's', fps: 25, zero: 0, pula: 0, cortes: '0 100' } : { mudou: nome === 'depois' && ++n === 2 ? 1 : 0 }; }, pid: () => '7', espera: async () => {}, opcoes: async () => ({ inicio: 'true', fim: '0' }), escrever: (a, t) => foi.push([a, t]) };
  const pasta = fs.mkdtempSync(os.tmpdir() + '/jl-'), casa = process.env.LOCALAPPDATA; process.env.LOCALAPPDATA = pasta; fs.mkdirSync(pasta + '/ThresholdMods');
  fs.writeFileSync(pasta + '/ThresholdMods/expressoes.json', JSON.stringify([{ alvo: 'X|0', postos: [['20', [1]], ['9', [2]], ['100', [3]]] }]));
  fs.writeFileSync(pasta + '/ThresholdMods/expressoes-antigas.txt', JSON.stringify({ alvo: 'Y|1', postos: [['7', [1]]] }) + '\n{"alvo":"pela met');
  const comEx = { ...SO, expressoes: [['X|0', '9', '100', 3], ['Y|1', '7', '7', 1]] };
  new Function('Agente', 'require', texto('./agente.js'))({ mod: (id, f) => { p = f(A); } }, createRequire(import.meta.url));
  await p['jl-ver']('5'); assert.deepEqual(foi.pop(), ['jl-cut-7.txt', '5 25 0 0\n0 100\n']); foi.length = 0;
  await p['jl-antes']('300 12'); await p['jl-depois'](''); await new Promise((f) => setTimeout(f, 5)); assert.deepEqual(foi, [['antes', { quadro: 300, folga: 12 }], ['depois', comEx], ['depois', comEx]]);
  process.env.LOCALAPPDATA = casa; fs.rmSync(pasta, { recursive: true });
  // apertou de novo antes de a edição aparecer: a espera antiga desiste
  foi.length = 0; n = 5; const era = p['jl-depois'](''); await p['jl-antes']('1 1'); await era; await new Promise((f) => setTimeout(f, 5)); assert.deepEqual(foi, [['antes', { quadro: 1, folga: 1 }]]);
});
test('o .jsx é só ASCII, e as cópias são iguais às da Miniatura', () => {
  assert.doesNotMatch(texto('./cortes.jsx'), /[^\x00-\x7f]/);
  for (const f of ['achar.h', 'letras.h', 'tempo.h']) assert.equal(texto('./' + f), texto('../premiere-miniatura/' + f), f);
});
