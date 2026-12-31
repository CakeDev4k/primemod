// node --test testes/ferramentas.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), F = require('./premiere-falso.js'), C = require('../js/ferramentas-contas.js'), Fer = require('../js/ferramentas.js');
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), { Q, T, Prop } = F, lista = (a, n = 'numItems') => { Object.defineProperty(a, n, { get() { return this.length; }, configurable: true }); return a; };
const RAD = Math.PI / 180;

// Uma sequência com faixas de verdade, por cima do Premiere de mentira.
function cena() {
  Prop.agulha = 30 * Q;
  let uid = 1; const itens = lista([]), S = { sel: [], trava: new Set(), dura: 150 };
  const novo = (nome, v, ini, dur, m = {}, x = {}) => {
    const c = F.clipe('c' + uid++, nome, ini, dur, m); let n = nome;
    Object.defineProperty(c, 'name', { get: () => n, set: (t) => { n = t; } });
    Object.assign(c, { disabled: false, getSpeed: () => 1, isSpeedReversed: () => 0, isMGT: () => false, isAdjustmentLayer: () => !!x.ajuste, isSelected: () => S.sel.includes(c), setSelected: (b) => { S.sel = S.sel.filter((y) => y !== c).concat(b ? [c] : []); },
      projectItem: { nodeId: 'i' + c.nodeId, getProjectMetadata: () => '<VideoInfo>' + (x.tam || '400 x 200 (1.0)') + '</VideoInfo>' }, remove: () => { const l = faixas[v].clips; l.splice(l.indexOf(c), 1); } });
    for (let i = 0; i < (x.efeitos || 0); i++) c.components.push({ matchName: 'AE.Blur', displayName: 'Blur', properties: lista([]) });
    c.components.numItems = c.components.length;
    faixas[v].clips.push(c); faixas[v].clips.sort((a, b) => a.start.ticks - b.start.ticks);
    return c;
  };
  const faixa = (v) => ({ clips: lista([]), isLocked: () => S.trava.has(v), overwriteClip(it, t) { const ini = Number(t) / Q, fim = ini + S.dura; S.cobriu = this.clips.some((c) => Number(c.end.ticks) / Q > ini && Number(c.start.ticks) / Q < fim); novo(it.name, v, ini, S.dura); } });
  const faixas = lista([0, 1, 2].map(faixa), 'numTracks'), P = F.premiere([]), s = P.seq;
  Object.assign(s, { videoTracks: faixas, getSelection: () => S.sel.slice(), getSettings: () => ({ videoPixelAspectRatio: '1:1' }) });
  Object.assign(P.app.project, { path: 'C:\\p\\a.prproj', rootItem: { children: itens }, importFiles: ([f]) => { S.importou = (S.importou || 0) + 1; itens.push({ name: 'null.png', type: 1, getMediaPath: () => '\\\\?\\' + f }); return true; } });
  P.qe.project.getActiveSequence = () => ({ addTracks: (n) => { while (n--) faixas.push(faixa(faixas.length)); }, getVideoTrackAt: (v) => ({ numItems: faixas[v].clips.length, getItemAt: (i) => ({ type: 'Clip', start: faixas[v].clips[i].start, scaleToFrameSize: false }) }) });
  const $ = { thresholdMotor: 'C:\\motor.dll' };
  // O motor de mentira: guarda como estava ao começar, e o Ctrl+Z volta para lá. Com ele segurando, tirar um keyframe não tira na hora.
  const M = S.motor = { leva: 1, pedidos: [] }, props = () => faixas.flatMap((f) => [...f.clips]).flatMap((c) => c.components.find((y) => y.matchName === 'AE.ADBE Motion').properties);
  class Motor { thAlcas(p) { M.pedidos.push(p); if (p === 'juntar') { M.antes = props().map((y) => [y, y.v, (y.k || []).map((k) => ({ ...k }))]); for (const y of props()) y.removeKey = () => { M.tirou = (M.tirou || 0) + 1; }; } return p === 'levar' ? '3' : p === 'pronto' ? String(M.leva) : '{}'; } }
  P.qe.project.undo = () => { M.desfez = (M.desfez || 0) + 1; for (const [y, v, k] of M.antes) { y.v = v; if (y.k) y.k.splice(0, y.k.length, ...k); } };
  for (const f of ['../jsx/host.jsx', '../jsx/ferramentas.jsx']) new Function('$', 'app', 'qe', 'Time', 'File', 'ExternalObject', texto(f))($, P.app, P.qe, F.Time, class { constructor() { this.exists = false; } }, Motor);
  const chama = (o) => async (n, d) => { const r = JSON.parse($[o][n](JSON.parse(JSON.stringify(d || {})))); if (!r.ok) throw new Error(r.erro); return r; };
  let guardado = {}; const estado = { pronto: true, seq: 'seq-1', linhas: [] }, pedidos = [];
  const nativo = {}, o = { nativo, espera: async () => {}, host: chama('thresholdMods'), jsx: chama('thresholdFerramentas'), estado: () => estado, elo: async (c, d) => { pedidos.push([c, d]); if (S.recusa) throw new Error(S.recusa); return {}; },
    disco: { ler: () => JSON.parse(JSON.stringify(guardado)), gravar: (t) => { guardado = JSON.parse(JSON.stringify(t)); }, imagem: () => 'C:\\p\\PrimeMod\\null.png' } };
  return { nativo, anda: () => { Prop.pilha.i++; }, S, faixas, novo, estado, pedidos, itens, app: P.app, X: Fer.criar(o), jsx: o.jsx, guardado: () => guardado };
}
// Onde um ponto da imagem (0 a 1) aparece na tela, no quadro q do clipe.
const mov = (c) => c.components.find((x) => x.matchName === 'AE.ADBE Motion').properties;
function tela(c, q, u, v, w = 400, h = 200) {
  const p = mov(c), t = T(q * Q), em = (x) => x.getValueAtTime(t), P = em(p[0]), a = p[5].getValue(), ey = em(p[1]) / 100, ex = p[3].getValue() ? ey : em(p[2]) / 100, r = em(p[4]) * RAD, x = (u - a[0]) * w * ex, y = (v - a[1]) * h * ey;
  return [P[0] * 1920 + x * Math.cos(r) - y * Math.sin(r), P[1] * 1080 + x * Math.sin(r) + y * Math.cos(r)];
}
const cantos = [[0, 0], [1, 0], [0, 1], [1, 1]], perto = (a, b, tol = 1e-6) => a.forEach((p, i) => p.forEach((n, k) => assert.ok(Math.abs(n - b[i][k]) < tol, `${a} x ${b}`)));

test('âncora: a imagem não sai do lugar em nenhum dos 9 pontos, com giro e escala separada, num Ctrl+Z só', async () => {
  const x = cena(), c = x.novo('a', 0, 0, 90, { pos: new Prop('Position', [0.3, 0.7]), esc: new Prop('Scale', 150), rot: new Prop('Rotation', 33) });
  mov(c)[2].v = 60; mov(c)[3].v = false; x.S.sel = [c];
  const antes = cantos.map(([u, v]) => tela(c, 30, u, v));
  for (const fy of [0, 0.5, 1]) for (const fx of [0, 0.5, 1]) { await x.X.ancora(fx, fy); assert.deepEqual(mov(c)[5].getValue(), [fx, fy]); perto(cantos.map(([u, v]) => tela(c, 30, u, v)), antes); }
  assert.equal(x.S.motor.pedidos.length, 27); assert.deepEqual(x.S.motor.pedidos.slice(0, 3), ['juntar', 'levar', 'pronto']); assert.equal(c.name, 'a');  // um Ctrl+Z por clique
});

test('âncora: posição animada anda inteira; com giro animado vale o quadro da agulha', async () => {
  const x = cena(), c = x.novo('a', 0, 0, 90, { pos: new Prop('Position', [0, 0], [[0, [0.2, 0.5]], [60, [0.8, 0.4]]]) }), d = x.novo('b', 1, 0, 90, { rot: new Prop('Rotation', 0, [[0, 0], [60, 90]]) });
  const todos = [0, 13, 30, 60].map((q) => cantos.map(([u, v]) => tela(c, q, u, v))), um = cantos.map(([u, v]) => tela(d, 30, u, v));
  x.S.sel = [c, d];
  await x.X.ancora(0, 1); assert.equal(x.S.motor.pedidos.length, 3); assert.equal(x.S.motor.tirou, 2);  // sem tirar antes, o Ctrl+Z perde o primeiro keyframe
  [0, 13, 30, 60].forEach((q, i) => perto(cantos.map(([u, v]) => tela(c, q, u, v)), todos[i]));
  perto(cantos.map(([u, v]) => tela(d, 30, u, v)), um);
});

test('âncora: se o Premiere mexer na animação ou não aceitar, avisa e desfaz', async () => {
  const x = cena(), a = x.novo('a', 0, 0, 90), c = x.novo('c', 1, 0, 90, { pos: new Prop('Position', [0, 0], [[0, [0.2, 0.5]], [60, [0.8, 0.4]]]) }), p = mov(c)[0], era = p.setValueAtKey;
  let n = 0;
  p.setValueAtKey = function (t, v, ve) { era.call(this, t, n++ < 1 ? [v[0] + 0.01, v[1]] : v, ve); };
  x.S.sel = [a, c];
  await assert.rejects(x.X.ancora(0, 0), /mudou a animação/); assert.equal(x.S.motor.desfez, 1);
  for (const k of [a, c]) assert.deepEqual(mov(k)[5].getValue(), [0.5, 0.5]);
  assert.deepEqual(p.k.map((k) => k.v), [[0.2, 0.5], [0.8, 0.4]]); assert.deepEqual(mov(a)[0].getValue(), [0.5, 0.5]);
  // Nada entrou no histórico: desfazer apagaria outra coisa.
  x.S.motor.leva = 0; x.S.sel = [a]; await assert.rejects(x.X.ancora(0, 0), /não aceitou/); assert.equal(x.S.motor.desfez, 1); assert.equal(a.name, 'a');
});

test('âncora: recusa pai de alguém, âncora animada e seleção vazia', async () => {
  const x = cena(), a = x.novo('a', 0, 0, 90);
  await assert.rejects(x.X.ancora(0, 0), /Selecione/);
  x.S.sel = [a]; x.estado.linhas = [{ f: 'z', p: a.nodeId, nome: 'filho' }];
  await assert.rejects(x.X.ancora(0, 0), /"filho" segue/);
  x.estado.linhas = []; mov(a)[5].anim = true;
  await assert.rejects(x.X.ancora(0, 0), /âncora animada/);
});

test('null: acima de todos, do tamanho deles, no meio, sem cobrir nada, e a imagem entra uma vez só', async () => {
  const x = cena(), a = x.novo('a', 0, 10, 50, { pos: new Prop('Position', [0.2, 0.4]) }), b = x.novo('b', 1, 30, 60, { pos: new Prop('Position', [0.6, 0.8]) }), tarde = x.novo('depois', 2, 120, 30);
  x.S.sel = [a, b];
  assert.match(await x.X.criarNull(), /V4, movendo 2 clipes/);
  const n = x.faixas[3].clips[0];
  assert.deepEqual([n.name, n.start.ticks / Q, n.end.ticks / Q, x.S.cobriu], ['Null', 10, 90, false]); assert.equal(x.faixas[2].clips[0], tarde);
  perto([mov(n)[0].getValue()], [[0.4, 0.6]]);
  assert.deepEqual(x.pedidos, [['ligar', { seq: 'seq-1', filhos: [a.nodeId, b.nodeId], pai: n.nodeId }]]);
  assert.deepEqual(x.S.sel, [n]);
  x.S.sel = [a]; x.S.trava.add(1); await x.X.criarNull(); assert.equal(x.S.importou, 1);
});

test('null: esticado, a saída acompanha; e a imagem é achada sem percorrer o projeto', async () => {
  const x = cena(), a = x.novo('a', 0, 10, 50), raiz = x.app.project.rootItem; x.S.sel = [a];
  raiz.findItemsMatchingMediaPath = (f) => x.itens.filter((i) => i.getMediaPath().endsWith(f));
  await x.X.criarNull(); const n = x.faixas[1].clips[0];
  assert.equal(Number(n.outPoint.ticks) - Number(n.inPoint.ticks), 50 * Q); assert.equal(n.end.ticks / Q, 60);
  Object.defineProperty(raiz, 'children', { get() { throw new Error('percorreu o projeto'); } });
  await x.X.criarNull(); assert.equal(x.S.importou, 1);
});
test('camadas: "Salvar como" não esquece as pausadas, e a que não religou continua anotada', async () => {
  const x = cena(), a = x.novo('Ajuste', 1, 0, 50, {}, { ajuste: 1, efeitos: 1 }), b = x.novo('Ajuste', 1, 60, 50, {}, { ajuste: 1, efeitos: 1 });
  await x.X.pausar(); x.app.project.path = '\\\\?\\C:\\outro\\copia.prproj';
  assert.equal((await x.X.verCamadas()).pausadas, 2);
  let presa = true; Object.defineProperty(b, 'disabled', { get: () => presa, set() {} });
  await assert.rejects(x.X.religar(), /Nem todas/); assert.equal(a.disabled, false); assert.equal((await x.X.verCamadas()).pausadas, 1);
  presa = false; assert.equal((await x.X.verCamadas()).pausadas, 0);
});

test('null: se o Parenting recusar, não sobra nada; e avisa antes quando não dá', async () => {
  const x = cena(), a = x.novo('a', 0, 0, 50);
  x.S.sel = [a]; x.S.recusa = 'escala separada';
  await assert.rejects(x.X.criarNull(), /escala separada/); assert.equal(x.faixas[1].clips.length, 0);
  x.estado.linhas = [{ f: a.nodeId, p: 'q', nome: 'a' }]; await assert.rejects(x.X.criarNull(), /já segue outro/);
  x.estado.linhas = []; x.app.project.path = ''; await assert.rejects(x.X.criarNull(), /Salve o projeto/);
  x.estado.pronto = false; x.estado.falta = 'Falta o gravador'; await assert.rejects(x.X.criarNull(), /Falta o gravador/);
  assert.equal(x.S.importou, 1);
});

test('camadas: pausa só as ligadas com efeito, e religa só as que pausou', async () => {
  const x = cena(), a = x.novo('Ajuste', 1, 0, 50, {}, { ajuste: 1, efeitos: 2 }), ja = x.novo('Ajuste', 1, 60, 50, {}, { ajuste: 1, efeitos: 1 }), nua = x.novo('Ajuste', 2, 0, 50, {}, { ajuste: 1 }), comum = x.novo('v', 0, 0, 90, {}, { efeitos: 3 });
  ja.disabled = true;
  assert.match(await x.X.pausar(), /^1 camada de ajuste pausada$/);
  assert.deepEqual([a, ja, nua, comum].map((c) => c.disabled), [true, true, false, false]);
  assert.deepEqual(await x.X.verCamadas(), { pausadas: 1 });
  assert.match(await x.X.religar(), /1 camada de ajuste religada/);
  assert.deepEqual([a, ja].map((c) => c.disabled), [false, true]); assert.deepEqual(x.guardado(), {});
  await assert.rejects(x.X.religar(), /Nenhuma/);
});

test('camadas: com uma escolhida, só ela; pausar de novo soma; reabrir com outros números ainda acha', async () => {
  const x = cena(), a = x.novo('Ajuste', 1, 0, 50, {}, { ajuste: 1, efeitos: 1 }), b = x.novo('Ajuste', 1, 60, 50, {}, { ajuste: 1, efeitos: 1 });
  x.S.sel = [b]; await x.X.pausar(); assert.deepEqual([a.disabled, b.disabled], [false, true]);
  x.S.sel = []; await x.X.pausar(); assert.equal((await x.X.verCamadas()).pausadas, 2);
  [a.nodeId, b.nodeId] = [b.nodeId, 'outro'];
  assert.match(await x.X.religar(), /2 camadas de ajuste religadas/); assert.deepEqual([a.disabled, b.disabled], [false, false]);
});

test('2020: o script não liga nem desliga clipe; quem faz é o menu do Premiere, e a escolha da pessoa volta', async () => {
  const monta = () => {
    const x = cena(), N = { ligado: new Map(), trocas: 0, recusa: false, presa: null }, nova = (nome, v, ini, efeitos) => { const c = x.novo(nome, v, ini, 50, {}, { ajuste: 1, efeitos }); delete c.disabled; N.ligado.set(c, true); return c; };
    // O "Ativar" do menu vale para o que está escolhido. O clipe do 2020 não tem "disabled".
    x.nativo.ligado = async () => { assert.equal(x.S.sel.length, 1); return x.S.sel[0] === N.presa ? null : N.ligado.get(x.S.sel[0]); };
    x.nativo.trocar = async () => { N.trocas++; if (!N.recusa) { for (const c of x.S.sel) N.ligado.set(c, !N.ligado.get(c)); x.anda(); } };
    return { x, N, nova };
  };
  const { x, N, nova } = monta(), a = nova('A', 1, 0, 1), b = nova('B', 1, 60, 2), ja = nova('C', 2, 0, 1), nua = nova('D', 2, 60, 0), comum = x.novo('v', 0, 0, 90); N.ligado.set(ja, false);
  const como = () => [a, b, ja, nua].map((c) => N.ligado.get(c));
  x.S.sel = [comum];
  assert.match(await x.X.pausar(), /^2 camadas de ajuste pausadas$/); assert.deepEqual(como(), [false, false, false, true]);
  assert.equal(N.trocas, 1, 'todas juntas, num Ctrl+Z só'); assert.deepEqual(x.S.sel, [comum]);
  assert.ok([a, b].every((c) => !('disabled' in c)), 'escrever em disabled não faz nada lá');
  assert.deepEqual(await x.X.verCamadas(), { pausadas: 2 });
  N.ligado.set(b, true);  // a pessoa religou uma na mão
  assert.match(await x.X.religar(), /^1 camada de ajuste religada$/); assert.deepEqual(como(), [true, true, false, true]); assert.deepEqual(x.guardado(), {}); assert.deepEqual(x.S.sel, [comum]);
  // o Premiere não obedeceu: diz, e a anotação não fica mentindo
  N.recusa = true; await assert.rejects(x.X.pausar(), /recusou/); assert.deepEqual(x.guardado(), {}); assert.equal((await x.X.verCamadas()).pausadas, 0); N.recusa = false;
  // faixa travada na hora de religar: continua anotada
  x.S.sel = [a]; await x.X.pausar(); assert.deepEqual(como(), [false, true, false, true]); N.presa = a; await assert.rejects(x.X.religar(), /Nem todas/); assert.equal((await x.X.verCamadas()).pausadas, 1);
  N.presa = null; await x.X.religar(); assert.deepEqual(como(), [true, true, false, true]);
});
test('24.0: a mudança do script não entra no histórico, então quem troca é o menu; e no 27, que registra, o menu não é usado', async () => {
  const x = cena(), a = x.novo('A', 1, 0, 50, {}, { ajuste: 1, efeitos: 1 }), b = x.novo('B', 2, 0, 50, {}, { ajuste: 1, efeitos: 1 }), comum = x.novo('v', 0, 0, 90); let trocas = 0, manda = true;
  x.nativo.trocar = async () => { trocas++; if (manda) { for (const c of x.S.sel) c.disabled = !c.disabled; x.anda(); } };
  x.S.sel = [comum]; const como = () => [a.disabled, b.disabled, comum.disabled];
  assert.match(await x.X.pausar(), /^2 camadas/); assert.deepEqual([como(), trocas, x.S.sel], [[true, true, false], 1, [comum]]);
  assert.match(await x.X.religar(), /^2 camadas/); assert.deepEqual([como(), trocas, x.S.sel], [[false, false, false], 2, [comum]]);
  manda = false; assert.match(await x.X.pausar(), /^2 camadas/); assert.deepEqual([como(), trocas, x.S.sel], [[true, true, false], 3, [comum]], 'sem o menu, o script resolve');
  // Um Ctrl+Z trouxe as duas de volta: Religar diz que não há nada, e esquece a anotação.
  a.disabled = b.disabled = false; await assert.rejects(x.X.religar(), /Nenhuma/); assert.deepEqual(x.guardado(), {});
  trocas = 0; let v = false; Object.defineProperty(a, 'disabled', { get: () => v, set(n) { v = n; x.anda(); } });
  await x.X.pausar(); assert.deepEqual([como(), trocas], [[true, true, false], 0]);
});
test('camada apagada é avisada, e na dúvida não religa outra', () => {
  const g = [{ id: '1', nome: 'A', v: 1, ini: '0', inp: '0' }], l = [{ id: '8', nome: 'A', v: 2, ini: '5', inp: '0', fora: true }, { id: '9', nome: 'A', v: 2, ini: '9', inp: '0', fora: true }];
  assert.deepEqual([C.minhas(g, l).achadas.length, C.minhas(g, l).sumidas.length], [0, 1]);
  assert.equal(C.minhas(g, l.slice(0, 1)).achadas[0].id, '8');
});

test('o .jsx é ASCII, e a imagem do null é um PNG todo transparente', () => {
  assert.doesNotMatch(texto('../jsx/ferramentas.jsx'), /[^\x00-\x7f]/);
  const b = Buffer.from(/VAZIO = '([^']+)'/.exec(texto('../js/agente-ferramentas.js'))[1], 'base64'), i = b.indexOf('IDAT');
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [100, 100]);
  assert.ok(zlib.inflateSync(b.subarray(i + 4, i + 4 + b.readUInt32BE(i - 4))).every((v) => v === 0));
});
