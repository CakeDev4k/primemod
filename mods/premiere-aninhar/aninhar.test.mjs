// node --test mods/premiere-aninhar/aninhar.test.mjs     (não usa o Premiere)
// Roda o aninhar.jsx de verdade num Premiere de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { criar } = require('./aninhar.js');
const BASE = fs.readFileSync(new URL('../../jsx/host.jsx', import.meta.url), 'utf8');  // porFim e porSaida moram na base, que o agente carrega antes
const fonte = fs.readFileSync(new URL('./aninhar.jsx', import.meta.url), 'utf8');
const S = 254016000000, T = (t) => ({ ticks: String(t), seconds: t / S }), Q = 8467200000;
// As marcas de In e Out de um item do projeto.
const marcas = (o) => Object.assign(o, { mi: null, mo: null, getInPoint: () => T(o.mi || 0), getOutPoint: () => T(o.mo || 9e15), clearInPoint() { o.mi = null; }, clearOutPoint() { o.mo = null; }, setInPoint(s) { o.mi = Math.round(s * S); }, setOutPoint(s) { o.mo = Math.round(s * S); } });
const lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length, numSequences: l.length });
const prop = (v, k) => ({ v, k, isTimeVarying: () => !!k, getKeys: () => k && k.map(T), getValue: () => v });

function mundo() {
  const P = { seqs: [], avisos: [], abertas: [], node: 16, raiz: null };
  const bin = { nodeId: 'b1', type: 2, l: [], get children() { return lista(bin.l); } };
  P.raiz = { nodeId: '0', type: 3, get children() { return lista([bin]); } };
  P.item = (nome, tam, dura) => marcas({ nodeId: (++P.node).toString(16), type: 1, nome, dura, isSequence: () => false, getProjectMetadata: () => (tam ? '<VideoInfo>' + tam + '</VideoInfo>' : '') });
  // Como o Premiere: trocar a origem recomeça o clipe no In marcado do item novo, ou no zero.
  P.clipe = (nome, item, o = {}) => Object.defineProperty({ name: nome, mediaType: 'Video', start: T(o.ini || 0), end: T((o.ini || 0) + 60 * Q), inPoint: T(o.inp || 0), outPoint: T((o.inp || 0) + 60 * Q), getSpeed: () => 1, isSpeedReversed: () => 0, isMGT: () => !!o.mgt, isAdjustmentLayer: () => !!o.ajuste,
    components: lista([{ matchName: 'Motion', properties: lista([prop([0.3, 0.8]), prop(42, [1, 2, 3])]) }, { matchName: 'Blur', properties: lista([prop(7)]) }]) }, 'projectItem', { configurable: true, get: () => item, set(x) { const d = this.outPoint.ticks - this.inPoint.ticks; item = x; this.inPoint = T(x.mi || 0); this.outPoint = T((x.mi || 0) + d); } });
  P.seq = (name, W, H) => {
    const s = { sequenceID: 'id' + P.seqs.length, t: [[]], timebase: String(Q), frameSizeHorizontal: W, frameSizeVertical: H, sel: [], projectItem: marcas({ nodeId: (++P.node).toString(16), type: 1, name, isSequence: () => true }), get name() { return s.projectItem.name; }, getSelection: () => s.sel, get videoTracks() { return lista(s.t.map((c) => ({ clips: lista(c) }))); },
      getSettings: () => ({ videoFrameWidth: 1, videoFrameHeight: 1 }), setSettings(a) { if (!P.recusa) { s.frameSizeHorizontal = a.videoFrameWidth; s.frameSizeVertical = a.videoFrameHeight; } }, close() { P.abertas.push('fecha ' + s.name); } };
    P.seqs.push(s); bin.l.push(s.projectItem); return s;
  };
  const app = { setSDKEventMessage: (t) => P.avisos.push(t), project: { rootItem: P.raiz, get activeSequence() { return P.ativa || null; }, get sequences() { return lista(P.seqs); }, openSequence(id) { P.ativa = P.seqs.find((s) => s.sequenceID === id); P.abertas.push('abre ' + P.ativa.name); }, deleteSequence(s) { P.seqs = P.seqs.filter((x) => x !== s); },
    createNewSequenceFromClips(nome, itens, onde) { P.onde = onde; const s = P.seq(nome, P.torto || 1920, 1080); s.t[0].push(P.clipe('dentro', itens[0], { inp: itens[0].mi || 0 })); s.t[0][0].end = T(itens[0].dura || 150 * Q); P.ativa = s; } } };
  const $ = {};
  app.enableQE = () => {}; app.sourceMonitor = { openProjectItem: () => true, closeClip() {} }; P.desfez = 0; P.pilha = 5;
  const qe = { project: { undoStackIndex: () => P.pilha, undo() { if (!P.travada) P.pilha--; P.desfez++; }, getActiveSequence: () => ({ getVideoTrackAt: (v) => { const l = P.ativa.t[v]; return { numItems: l.length, getItemAt: (i) => ({ type: 'Clip', start: l[i].start, numComponents: 0 }) }; } }) } };
  new Function('$', 'app', 'qe', 'Time', BASE + '\n' + fonte)($, app, qe, class { constructor() { this.ticks = '0'; } });
  P.pede = (n, d) => { const r = JSON.parse($.thresholdAninhar[n](d)); if (!r.ok) throw new Error(r.erro); return r; };
  P.ativa = P.seq('Short', 1080, 1920);
  return P;
}
const pre = 'Nested Sequence ';

test('deixar: o clipe fica igual e só a origem vira a sequência do tamanho da mídia', () => {
  const P = mundo(), s = P.ativa, c = P.clipe('olho.png', P.item('olho.png', '1400 x 2200 (1,0)'), { ini: 9 * Q, inp: 3600 * 30 * Q }); s.sel = [c]; s.t[0].push(c); Object.assign(c.projectItem, { mi: 69 * S, mo: 75 * S }); const img = c.projectItem;
  P.seq('Nested Sequence 671', 10, 10);
  const antes = [c.start, c.inPoint, c.outPoint, c.components[0].properties[1].k];
  assert.deepEqual((({ clipe, impede, nome }) => ({ clipe, impede, nome }))(P.pede('estado', { prefixo: pre })), { clipe: 'olho.png', impede: '', nome: 'Nested Sequence 672' });
  assert.deepEqual(P.pede('deixar', { prefixo: pre, abrir: false, nome: '' }), { nome: 'Nested Sequence 672', w: 1400, h: 2200, ok: true });
  const n = P.seqs.at(-1);
  assert.deepEqual([img.mi, img.mo, n.projectItem.mi], [69 * S, 75 * S, null], 'as marcas do arquivo ficam, a sequência nova sai sem marca');
  assert.equal(c.projectItem, n.projectItem); assert.deepEqual([n.frameSizeHorizontal, n.frameSizeVertical], [1400, 2200]);
  assert.equal(n.t[0][0].end.ticks, c.outPoint.ticks, 'a origem alcança o corte'); assert.deepEqual([c.start, c.inPoint, c.outPoint, c.components[0].properties[1].k], antes);
  assert.equal(P.ativa, s); assert.equal(P.onde.nodeId, 'b1'); assert.equal(s.frameSizeHorizontal, 1080);
  P.pede('deixar', { prefixo: pre, abrir: true, nome: 'Olho "ção"' }); assert.equal(P.ativa.name, 'Olho "ção"');
});

test('deixar: o que não serve é dito antes, sem criar nada', () => {
  const P = mundo(), s = P.ativa, ok = P.item('a', '100 x 100'), c = (i, o) => P.clipe('x', i, o), casos = [[[], /Selecione/], [[c(ok, { ajuste: 1 })], /ajuste/], [[c(P.item('a', '20000 x 50'))], /20000x50/]];
  for (const [sel, msg] of casos) { s.sel = sel; assert.match(P.pede('estado', { prefixo: pre }).impede, msg); assert.throws(() => P.pede('deixar', { prefixo: pre, nome: '' }), msg); }
  assert.equal(P.seqs.length, 1);
});

test('deixar: se a troca mexe no clipe, ou é recusada, volta tudo e a sequência some', () => {
  for (const jeito of ['corte', 'recusa', 'tamanho', 'curta']) {
    const P = mundo(), s = P.ativa, item = P.item('v', '1400 x 2200'), c = P.clipe('v', item), era = c.inPoint; s.sel = [c]; let atual = item;
    Object.defineProperty(c, 'projectItem', { get: () => atual, set(x) { if (jeito === 'recusa') return; atual = x; c.inPoint = x === item ? era : T(5); } });
    if (jeito === 'tamanho') P.recusa = true;
    if (jeito === 'curta') { item.dura = 10 * Q; const f = P.clipe; P.clipe = (...a) => { const x = f(...a); let e = T(10 * Q); Object.defineProperty(x, 'end', { get: () => e, set() {} }); return x; }; }
    assert.throws(() => P.pede('deixar', { prefixo: pre, nome: 'N' }), { corte: /mudaria o corte/, recusa: /não trocou/, tamanho: /recusou o tamanho/, curta: /mais curta/ }[jeito]);
    assert.equal(c.projectItem, item); assert.equal(c.inPoint, era); assert.equal(P.seqs.length, 1); assert.equal(P.ativa, s);
  }
});

test('mover: espera o Premiere, dá o nome e abre; cancelar não mexe em nada', async () => {
  const P = mundo(), ditos = [], contou = []; let falha = 0;
  const n = criar({ espera: async () => {}, avisa: (t) => ditos.push(t), conta: (t) => contou.push(t), chama: async (a, d) => P.pede(a, d) });
  await n.conhecer();
  const velha = P.seq('feita por fora', 5, 5); await n.abriu(pre);
  assert.equal(contou[0], 'Nested Sequence 01\t\tSelecione um clipe de vídeo\t');
  assert.equal(await n.fechou('nada', pre, true, 'X'), null); assert.equal(velha.name, 'feita por fora');
  await n.abriu(pre); assert.equal(await n.fechou('mover', pre, true, 'X'), null, 'nada novo'); assert.equal(velha.name, 'feita por fora');
  await n.abriu(pre); const novo = P.seq('Nested Sequence 01', 5, 5); await n.fechou('mover', pre, true, 'Rosto'); assert.equal(novo.name, 'Rosto'); assert.equal(P.ativa, novo);
  await n.abriu(pre); await n.fechou('deixar', pre, false, ''); assert.match(ditos[0], /^Aninhar: Selecione/);
  assert.equal(falha, 0);
});

test('deixar vários: o Premiere aninha, o Movimento sai e o quadro fica do tamanho da mídia', async () => {
  const mov = (v) => { const p = [v, 80, 80, true, 0, [0.5, 0.5]].map((x) => { const o = prop(x); o.getValue = () => o.v; o.setValue = (n) => { o.v = n; }; return o; }); return { matchName: 'AE.ADBE Motion', properties: lista(p) }; };
  const ef = () => ({ matchName: 'Blur', properties: lista([prop(7, [1, 2])]) });
  const cena = (v2, tam2) => { const P = mundo(), s = P.ativa, a = P.clipe('a', P.item('a', '1400 x 2200'), { mgt: 1 }), b = P.clipe('b', P.item('b', tam2 || '1400 x 2200'), { ini: 60 * Q, mgt: 1 }); a.components = lista([mov([0.3, 0.8]), ef()]); b.components = lista([mov(v2 || [0.3, 0.8]), ef()]); s.sel = [a, b]; s.t[0].push(a, b); return { P, s, a, b }; };
  assert.match(cena([0.1, 0.1]).P.pede('estado', { prefixo: pre }).impede, /Movimento diferente/);
  assert.match(cena(null, '10 x 10').P.pede('estado', { prefixo: pre }).impede, /tamanhos diferentes/);
  for (const falta of [false, true]) {
    const { P, s, a, b } = cena(), ditos = [], contou = [];
    const n = criar({ espera: async () => {}, avisa: (t) => ditos.push(t), conta: (t) => contou.push(t), chama: async (x, d) => P.pede(x, d) });
    await n.abriu(pre); assert.match(contou[0], /\t\t1$/);
    const novo = P.seq('Nested Sequence 01', 1080, 1920), fora = P.clipe('n', novo.projectItem); fora.components = lista([mov([0.5, 0.5])]); novo.t[0].push(...(falta ? [a] : [a, b])); s.t[0] = [fora]; P.pilha = 6;
    await n.fechou('deixar', pre, false, 'Rosto');
    if (falta) { assert.match(ditos[0], /aninhou 1 clipes/); assert.equal(P.desfez, 1, 'desfaz o nest'); continue; }
    assert.deepEqual(ditos, []); assert.deepEqual([novo.name, novo.frameSizeHorizontal, novo.frameSizeVertical], ['Rosto', 1400, 2200]);
    assert.deepEqual(fora.components[0].properties.slice(0, 3).map((p) => p.v), [[0.3, 0.8], 80, 80]);
    for (const c of [a, b]) { assert.deepEqual(c.components[0].properties.slice(0, 3).map((p) => p.v), [[0.5, 0.5], 100, 100]); assert.equal(c.components[1].properties[0].k.length, 2); }
  }
});

// No Mac não há quem dê os comandos de menu da cópia: o texto é recusado antes de qualquer coisa, e o resto segue igual.
test('deixar só pelo caminho direto, como no Mac', () => {
  const P = mundo(), s = P.ativa, c = P.clipe('Título', null, { mgt: 1 }); s.sel = [c]; s.t[0].push(c);
  assert.throws(() => P.pede('deixar', { prefixo: pre, nome: 'N', soDireto: true }), /só com o Nest/); assert.deepEqual([P.seqs.length, P.desfez], [1, 0]);
  const d = P.clipe('olho.png', P.item('olho.png', '1400 x 2200 (1,0)'), { ini: 90 * Q }); s.sel = [d]; s.t[0].push(d);
  assert.equal(P.pede('deixar', { prefixo: pre, nome: 'N', soDireto: true }).nome, 'N'); assert.equal(d.projectItem, P.seqs.at(-1).projectItem);
});

test('deixar texto: outro clipe na seleção é recusado, e desistir não apaga o que está em uso nem desfaz sem parar', async () => {
  const cena = (nome) => {
    const P = mundo(), s = P.ativa, c = P.clipe('Título', null, { mgt: 1, ini: 60 * Q }); s.getInPoint = s.getOutPoint = () => -400000; s.sel = [c]; s.t[0].push(c); s.audioTracks = lista([]);
    assert.equal(P.pede('deixar', { prefixo: pre, nome: 'N', abrir: false }).copia, true);
    const n = P.seq('Título_Sub', 1080, 1920), d = P.clipe(nome, null, { mgt: 1 }); d.components = lista([{ matchName: 'AE.ADBE Capsule', properties: lista([]) }]); c.setSelected = () => {}; n.t[0].push(d); n.audioTracks = lista([]); return { P, s, c, n };
  };
  let { P } = cena('outro texto'); assert.throws(() => P.pede('preparada', {}), /seleção mudou/); P.pede('desistir', {}); assert.equal(P.seqs.length, 1, 'a cópia sai'); assert.equal(P.desfez, 0);
  // A troca pegou, o passo seguinte falhou, e o número do histórico não desce.
  const m = cena('Título'); P = m.P; P.travada = true; P.pede('preparada', {}); P.pilha = 9; m.c.projectItem = m.n.projectItem;
  P.pede('desistir', {}); assert.equal(P.desfez, 1); assert.ok(P.seqs.includes(m.n), 'o clipe da pessoa ainda usa a sequência');
});
test('dois nests seguidos: o segundo espera o primeiro acabar', async () => {
  const ordem = []; let abre; const porta = new Promise((f) => { abre = f; });
  const n = criar({ espera: async () => {}, avisa: () => {}, conta: () => {}, chama: async (a) => { ordem.push(a); if (a === 'deixar') await porta; return { ids: {} }; } });
  await n.abriu(pre); const um = n.fechou('deixar', pre, false, 'A'), dois = n.fechou('mover', pre, false, 'B'); n.abriu(pre);
  await new Promise((f) => setTimeout(f, 5)); assert.deepEqual(ordem, ['estado', 'deixar']); abre(); await um; await dois; assert.deepEqual(ordem.slice(0, 4), ['estado', 'deixar', 'estado', 'mover']);
});

test('tirar só o Parent: conta os marcados da seleção e solta só esses', async () => {
  const { criar: at } = require('./atributos.js'), ditos = [], contou = [], soltou = []; let erro = null, mexido = false;
  const a = at({ ligados: () => ['1', '2', '7'], espera: async () => {}, avisa: (t) => ditos.push(t), conta: (t) => contou.push(t), soltar: async (s, f) => { if (erro) throw new Error(erro); soltou.push([s, f]); return { mexido }; },
    host: async (n) => (n === 'parSelecao' ? { seq: 'S', clipes: [{ id: '1' }, { id: '2' }, { id: '9' }] } : { filhos: [{ id: '2' }, { id: '5' }, { id: '9' }], pais: [] }) });
  await a.tirar(); assert.deepEqual(soltou, [], 'sem a janela aberta, nada');
  await a.abriu(); await a.tirar(); assert.deepEqual([contou, soltou, ditos], [['3'], [['S', ['2', '9', '1']]], []]);
  mexido = true; await a.tirar(); assert.match(ditos[0], /você mudou/);
  erro = 'O gravador ainda está abrindo'; await a.tirar(); assert.match(ditos[1], /^Parent: O gravador/);
});
