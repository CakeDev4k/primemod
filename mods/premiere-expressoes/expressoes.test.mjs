// node --test mods/premiere-expressoes/expressoes.test.mjs     As contas, o script e o agente, com um Premiere de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), ler = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const C = require('./contas.js'), TPS = 254016000000, Q = TPS / 25;
const lista = (v) => [].concat(v), perto = (a, b, tol) => lista(a).every((x, i) => Math.abs(x - lista(b)[i]) <= tol);

// Propriedade com keyframes de verdade: reto é reta; bezier é um ease; curvo entorta o meio do trecho, como o caminho no monitor.
function prop(v) {
  const p = { v, on: false, k: new Map(), curvo: 0, gravacoes: 0, agulha: null };
  const ord = () => [...p.k.entries()].sort((a, b) => a[0] - b[0]), T = (t) => ({ ticks: String(t) });
  Object.assign(p, {
    isTimeVarying: () => p.on, getKeys: () => ord().map(([t]) => T(t)), getValue: () => p.v, setValue: (x) => { p.v = x; },
    setTimeVarying(x) { p.on = x; if (!x) p.k.clear(); else if (p.agulha !== null) p.k.set(p.agulha, { v: p.v, modo: 0, a: [0, 0, 0, 0] }); },
    addKey(t) { p.k.set(Number(t.ticks), { v: p.getValueAtTime(t), modo: 5, a: [0, 0, 0, 0] }); },
    chave(t) { const k = p.k.get(Number(t.ticks)); if (!k) throw new Error('sem keyframe em ' + t.ticks); return k; },
    setValueAtKey(t, x) { p.chave(t).v = x; p.gravacoes++; }, getValueAtKey: (t) => p.chave(t).v,
    setInterpolationTypeAtKey(t, m) { p.chave(t).modo = m; }, removeKey(t) { p.chave(t); p.k.delete(Number(t.ticks)); },
    getValueAtTime(t) {
      const l = ord(), x = Number(t.ticks); if (!l.length) return p.v; if (x <= l[0][0]) return l[0][1].v; if (x >= l.at(-1)[0]) return l.at(-1)[1].v;
      const i = l.findIndex(([a]) => a > x), [a, A] = l[i - 1], [b, B] = l[i]; if (A.modo === 4) return A.v; let u = (x - a) / (b - a); if (A.modo === 5) u = u * u * (3 - 2 * u);
      const r = lista(A.v).map((n, j) => n + (lista(B.v)[j] - n) * u + (j ? p.curvo * u * (1 - u) * Math.min(1, (b - a) / TPS) : 0)); return Array.isArray(A.v) ? r : r[0];
    },
    foto: () => JSON.stringify([p.on, p.v, ord()]),
  });
  return p;
}
// Um efeito com quatro tipos de propriedade. A cor de um keyframe só passa pelo motor, como no Premiere.
function cor(v) { const p = prop(v); p.alfa = 0; p.getColorValue = () => [p.alfa, ...p.v.map((x) => x * 255)]; p.setColorValue = (a, r, g, b) => { p.alfa = a; p.v = [r, g, b].map((x) => x / 255); }; p.getValue = () => 123456; return p; }
function monta() {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'expr-')), dados = path.join(casa, 'ThresholdMods'); fs.mkdirSync(dados);
  let num = 0, muda = null;
  const lote = (l) => Object.assign(l, { numItems: l.length }), nomes = (ps, ns) => lote(ps.map((p, i) => Object.assign(p, { displayName: ns[i] })));
  const hex = (n) => ('000' + Math.round(n * 65535).toString(16)).slice(-4);
  const clipe = (o = {}) => { const m = nomes([prop([.5, .5]), prop(100), prop(100), prop(true), prop(0), prop([.5, .5])], ['Position', 'Scale', 'Scale Width', 'Uniform Scale', 'Rotation', 'Anchor Point']), op = nomes([prop(100), prop(18), prop(0)], ['Opacity', 'Blend Mode', 'Blend Mode']);
    const fx = () => nomes([prop(10), prop([.5, .5]), cor([1, 0, 0]), prop(false), prop(10), prop(false)], ['Blurriness', 'Center', 'Color', '', 'Blurriness', '']), a = fx(), b = fx();
    return { nodeId: 'c' + ++num, name: 'coelho', start: { ticks: String(10 * TPS) }, end: { ticks: String(14 * TPS) }, inPoint: { ticks: String(2 * TPS) }, getSpeed: () => 1, isSpeedReversed: () => false, m, op, a, b, projectItem: { getProjectMetadata: () => '<x:VideoInfo>400 x 200 (1.0)</x:VideoInfo>' },
      components: lote([{ matchName: 'AE.ADBE Opacity', displayName: 'Opacity', properties: op }, { matchName: 'AE.ADBE Motion', displayName: 'Motion', properties: m }, { matchName: 'AE.Blur', displayName: 'Blur ', properties: b }, { matchName: 'AE.Blur', displayName: 'Blur', properties: a }]), ...o }; };
  const P = { clipe, motor: true, sel: [], linhas: [] };
  const seq = { sequenceID: 's', timebase: String(Q), frameSizeHorizontal: 1920, frameSizeVertical: 1080, getSelection: () => P.sel, get videoTracks() { return Object.assign([{ clips: lote([...P.sel]) }], { numTracks: 1 }); }, audioTracks: { numTracks: 0 } };
  const $ = { thresholdMotor: 'm.dll', thresholdMods: { porTipo: (p, t, tipo, ve) => p.setInterpolationTypeAtKey(t, tipo, ve), curvas: { pronta: () => P.motor, ler: (p, t) => { const k = p.chave(t); return { v: k.v, modo: k.modo, a: k.a.map(String), cru: p.getColorValue ? 'ffff' + k.v.map(hex).join('') : '' }; }, gravar: (p, t, tipo, a) => { Object.assign(p.chave(t), { modo: tipo, a: [...a] }); } } } };
  const jsx = vm.createContext({ $, app: { project: { activeSequence: seq } }, Time: function () { this.ticks = '0'; },
    ExternalObject: function () { this.thAlcas = (t) => { const p = t.split(' '); if (p[0] === 'mudar') { const c = p[7]; muda = { modo: Number(p[2]), a: p.slice(3, 7).map(Number), v: [4, 8, 12].map((i) => parseInt(c.substr(i, 4), 16) / 65535) }; return '{}'; } const r = muda === 'foi' ? '{}' : 'null'; muda = null; return r; }; } });
  vm.runInContext(ler('./expressoes.jsx'), jsx);
  const cores = (c) => { for (const p of [c.a[2], c.b[2]]) { const por = p.setValueAtKey; p.setValueAtKey = (t, x) => { if (muda) { Object.assign(p.chave(t), muda); muda = 'foi'; } else por(t, x); }; } return c; };
  P.clipe = (o) => cores(clipe(o));
  let faz;
  const A = { t: (s) => s, pid: () => '7', escrever: (f, t) => fs.writeFileSync(path.join(dados, f), t), parenting: { estado: () => ({ linhas: P.linhas }) },
    script: () => async (nome, d) => { if (P.quebra && P.quebra(nome, d)) throw new Error('quebrou'); const r = JSON.parse(vm.runInContext(`$.thresholdExpressoes.${nome}(${JSON.stringify(d || {})})`, jsx)); if (!r.ok) throw new Error(r.erro); return r; } };
  vm.runInNewContext(ler('./agente.js'), { require, setTimeout: (f) => setTimeout(f, 0), console: { log() {} }, window: { ContasExpressoes: C }, process: { env: { LOCALAPPDATA: casa } }, Agente: { mod: (id, f) => { faz = f(A); } } });
  let n = 0;
  // qual: 'Motion/Position', 'Blur#1/Blurriness#1'. Devolve a resposta sem o número do pedido.
  P.pede = async (acao, qual, texto = '') => {
    const [[e, vez], [p, q]] = qual.split('/').map((x) => { const [a, b] = x.split('#'); return [a, Number(b || 0)]; }), total = e === 'Blur' ? 2 : 1, iguais = p === 'Blurriness' ? 2 : 1, onde = { Position: 0, Scale: 1, Rotation: 4, Blurriness: q ? 4 : 0, Center: 1, Color: 2, Invert: 3, Vazia: 5, Opacity: 0, 'Uniform Scale': 3, 'Blend Mode': q ? 2 : 1 }[p];
    await faz.expressao([acao, ++n, e, vez, total, p === 'Vazia' ? '' : p, q, iguais, onde ?? 99, texto].join('\t'));
    const [l, ...resto] = fs.readFileSync(path.join(dados, 'expressoes-7.txt'), 'utf8').split('\n'); assert.equal(l.split(' ')[1], String(n)); return (l.split(' ')[0] + ' ' + resto.join('\n')).trim();
  };
  P.ver = async (f) => { await faz.expressao('ver\t' + (f ? 1 : 0)); return P.sinais(); };
  P.inteiro = () => fs.readFileSync(path.join(dados, 'expressoes-sinais-7.txt'), 'utf8');
  P.sinais = () => { try { return P.inteiro().replace(/^clipe\t\d+\t\d+\n/, ''); } catch { return null; } };
  P.arquivo = path.join(dados, 'expressoes.json');
  return P;
}
const anima = (p, l) => { p.on = true; for (const [s, v, modo = 0, a = [0, 0, 0, 0]] of l) p.k.set(s * TPS, { v, modo, a }); };
const em = (p, s) => p.getValueAtTime({ ticks: String(s * TPS) });
const conta = (texto, d = {}) => { const ts = d.ts || [0, .5, 1, 1.5, 2, 3]; return C.avaliar(vm, { texto, ts, base: [[0, [0]], [1, [100]]], chaves: [[0, [0]], [1, [100]]], dims: 1, W: 1920, H: 1080, quadro: .04, dura: 4, semente: 5, degrau: false, ...d }).map((x) => (x.length > 1 ? x : Math.round(x[0] * 1000) / 1000)); };
const parada = { base: [[0, [10, 20]]], chaves: [], dims: 2 };

test('as funções do After dão os valores do After', () => {
  assert.deepEqual(conta('value'), [0, 50, 100, 100, 100, 100]); assert.deepEqual(conta('time * 90'), [0, 45, 90, 135, 180, 270]);
  assert.deepEqual(conta('loopOut()', { ts: [.5, 1.25, 2.75] }), [50, 25, 75]); assert.deepEqual(conta('loopOut("pingpong")', { ts: [1.25, 2.25] }), [75, 25]);
  assert.deepEqual(conta('loopOut("offset")', { ts: [1.25, 2.25] }), [125, 225]); assert.deepEqual(conta('loopOut("continue")', { ts: [1.5] }).map(Math.round), [150]);
  assert.deepEqual(conta('loopIn("cycle")', { ts: [.25, 1.25], base: [[1, [0]], [2, [100]]], chaves: [[1, [0]], [2, [100]]] }), [25, 25]);
  assert.deepEqual(conta('linear(time, 0, 2, 0, 10)', { ts: [-1, 1, 9] }), [0, 5, 10]); assert.deepEqual(conta('ease(time, 0, 2, 0, 10)', { ts: [.5, 1] }), [1.563, 5]); assert.deepEqual(conta('linear(.5, 10, 20)', { ts: [0] }), [15]);
  assert.deepEqual(conta('key(2).value + key(1).time + numKeys + nearestKey(.9).index', { ts: [0] }), [104]); assert.deepEqual(conta('valueAtTime(time - .5)', { ts: [1] }), [50]); assert.deepEqual(conta('velocityAtTime(.5)', { ts: [0] }), [100]);
  assert.deepEqual(conta('var a = clamp(value, 20, 60);\nif (time > 1) { a = 7; }\na', { ts: [0, .5, 1, 2] }), [20, 50, 60, 7]);
  assert.deepEqual(conta('add(value, [1, 2])', { ...parada, ts: [0] }), [[11, 22]]); assert.deepEqual(conta('[value[0], thisComp.height / 2]', { ...parada, ts: [0] }), [[10, 540]]); assert.deepEqual(conta('posterizeTime(2); time', { ts: [.3, .7] }), [0, .5]);
  const r = conta('random(5, 6)', { ts: [0, 1, 2] }); assert.ok(r.every((x) => x >= 5 && x <= 6) && new Set(r).size === 3); assert.deepEqual(conta('random(5, 6)', { ts: [0, 1, 2] }), r); assert.equal(new Set(conta('seedRandom(3, true); random()')).size, 1);
});
test('wiggle é suave, fica no limite e não muda ao refazer', () => {
  const ts = Array.from({ length: 3000 }, (_, i) => i / 50), d = { ts, base: [[0, [0]]], chaves: [] }, l = conta('wiggle(1, 20)', d), m = Math.max(...l.map(Math.abs));
  assert.ok(m <= 20 && m > 14, String(m)); assert.ok(l.every((x, i) => !i || Math.abs(x - l[i - 1]) < 2.4)); assert.deepEqual(conta('wiggle(1, 20)', d), l); assert.notDeepEqual(conta('wiggle(1, 20)', { ...d, semente: 6 }), l);
});
test('o que está errado explica, e nada de fora entra', () => {
  for (const [t, r] of [['valeu', /"valeu" não existe aqui/], ['if (', /Erro de escrita/], ['while (true) {}', /sem fim/], ['', /Escreva/], ['var a = 1;', /última linha/], ['1 / 0', /não é um número aos 0.00 s/], ['process.exit()', /não existe/], ['require("fs")', /não existe/], ['wiggle(3)', /dois números/], ['thisComp.layer("a").position', /não existe no Premiere/]]) assert.throws(() => conta(t), r, t);
  assert.throws(() => conta('loopOut()', parada), /dois keyframes/); assert.throws(() => conta('value + [1, 2]', parada), /add\(value/); assert.throws(() => conta('5', parada), /2 valores/);
});
test('enxugar deixa poucos pontos, dentro da tolerância, e guarda os presos', () => {
  const l = Array.from({ length: 500 }, (_, i) => [i / 25, [Math.sin(i / 25)]]), r = C.enxuga(l, [.01], [123]);
  assert.ok(r.length < 90, String(r.length)); assert.ok(r.includes(l[123])); for (const [t, v] of l) assert.ok(perto(C.entre(r, t), v, .0101));
});
test('wiggle num clipe parado: em pixels, com poucos keyframes, e tirar devolve', async () => {
  const P = monta(), c = P.clipe(), p = c.m[0]; P.sel = [c]; p.agulha = 99 * TPS; const era = p.foto();
  assert.equal(await P.pede('abrir', 'Motion/Position'), 'abriu 0 20 Position'); assert.equal(await P.pede('gravar', 'Motion/Position', 'wiggle(3, 20)'), 'ok');
  const l = Array.from({ length: 100 }, (_, i) => em(p, 2 + i / 25)), x = l.map((v) => (v[0] - .5) * 1920), y = l.map((v) => (v[1] - .5) * 1080);
  for (const e of [x, y]) assert.ok(Math.max(...e.map(Math.abs)) <= 20.5 && Math.max(...e) - Math.min(...e) > 12);
  assert.ok(!p.k.has(99 * TPS), 'o keyframe da agulha não é nosso'); assert.ok([...p.k.keys()].every((t) => t >= 2 * TPS && t < 6 * TPS));
  assert.equal(await P.pede('abrir', 'Motion/Position'), 'abriu 1 20 Position\nwiggle(3, 20)'); assert.equal(await P.ver(), 'Motion\t0\t0\t0\t\n');
  assert.equal(await P.pede('tirar', 'Motion/Position'), 'ok'); assert.equal(p.foto(), era); assert.equal(await P.ver(), '');
});
test('qualquer efeito: a segunda cópia dele, a segunda linha de mesmo nome, ponto na imagem do clipe', async () => {
  const P = monta(), c = P.clipe(); P.sel = [c];
  assert.equal(await P.pede('gravar', 'Blur#1/Blurriness#1', 'value + time'), 'ok'); assert.equal(c.b[4].k.size, 2); assert.ok(perto(em(c.b[4], 4), 12, .02)); assert.equal(c.a[4].k.size + c.b[0].k.size, 0); assert.match(await P.ver(), /^Blur\t1\t4\t/);
  assert.equal(await P.pede('gravar', 'Blur/Center', '[value[0] + 40, value[1] + 40]'), 'ok'); assert.ok(perto(em(c.a[1], 3), [.6, .7], 1e-6));
});
test('cor e liga/desliga: valor, animação e volta', async () => {
  const P = monta(), c = P.clipe(); P.sel = [c]; const era = c.a[2].foto(), liga = c.a[3].foto();
  assert.equal(await P.pede('gravar', 'Blur/Color', '[1 - time / 10, time / 10, 0]'), 'ok'); assert.ok(perto(em(c.a[2], 4), [.8, .2, 0], .003)); await P.pede('tirar', 'Blur/Color'); assert.equal(c.a[2].foto(), era); assert.equal(c.a[2].alfa, 0);
  anima(c.a[2], [[2, [0, 0, 0], 5, [0, .3, 0, .4]], [4, [1, 1, 1]]]); const anim = c.a[2].foto(); assert.equal(await P.pede('gravar', 'Blur/Color', 'mul(value, .5)'), 'ok'); assert.ok(perto(em(c.a[2], 5), [.5, .5, .5], .003)); await P.pede('tirar', 'Blur/Color'); assert.equal(c.a[2].foto(), anim);
  assert.equal(await P.pede('gravar', 'Blur/Invert', 'time % 2 > 1'), 'ok'); assert.deepEqual([...c.a[3].k.values()].map((k) => [k.v, k.modo]), [[false, 4], [true, 4], [false, 4], [true, 4]]); await P.pede('tirar', 'Blur/Invert'); assert.equal(c.a[3].foto(), liga);
});
test('sem cronômetro no painel: explica, e nada muda, nem na Mesclagem escondida do 24.0', async () => {
  const P = monta(), c = P.clipe(); P.sel = [c]; const fotos = () => [...c.op, ...c.m].map((p) => p.foto()).join(), era = fotos();
  for (const r of ['Opacity/Blend Mode', 'Opacity/Blend Mode#1', 'Motion/Uniform Scale']) assert.match(await P.pede('gravar', r, 'time % 2 < 1'), /^erro.*cronômetro/s, r);
  assert.equal(fotos(), era);
});
test('por cima de uma animação: as alças voltam iguais', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4], R = 'Motion/Rotation'; P.sel = [c]; anima(p, [[2, 0, 5, [1, .3, 0, .7]], [3.013, 90, 4, [0, .2, 5, .5]], [5, 45, 5, [2, .9, 0, .1]]]);
  const era = p.foto(), base = em(p, 2.6); await P.pede('gravar', R, 'wiggle(3, 4)'); assert.notEqual(p.foto(), era); assert.ok(Math.abs(em(p, 2.6) - base) <= 4.3);
  await P.pede('tirar', R); assert.equal(p.foto(), era);
  P.motor = false; assert.match(await P.pede('gravar', R, 'wiggle(3, 4)'), /erro.*motor/); assert.equal(p.foto(), era, 'sem poder guardar as alças, não mexe');
});
test('repetir, vai e volta e quicar: não tocam nos keyframes da pessoa', async () => {
  for (const [texto, t, igual] of [['loopOut("cycle")', 3.4, 2.4], ['loopOut("cycle")', 5.2, 2.2], ['loopOut("pingpong")', 3.4, 2.6], ['loopOut("pingpong")', 4.4, 2.4]]) {
    const P = monta(), c = P.clipe(), p = c.m[4]; P.sel = [c]; anima(p, [[2, 0, 5], [3, 90]]); const era = p.foto(), meus = JSON.stringify([...p.k]);
    assert.equal(await P.pede('gravar', 'Motion/Rotation', texto), 'ok'); assert.equal(JSON.stringify([...p.k].slice(0, 2)), meus); assert.ok(p.k.size > 4); assert.ok(perto(em(p, t), em(p, igual), .3), `${texto} ${t}: ${em(p, t)} ${em(p, igual)}`);
    await P.pede('tirar', 'Motion/Rotation'); assert.equal(p.foto(), era);
  }
  const P = monta(), c = P.clipe(); P.sel = [c]; anima(c.m[1], [[2, 0, 5], [2.4, 100, 5]]); await P.pede('gravar', 'Motion/Scale', 'quicar(15)');
  const l = Array.from({ length: 80 }, (_, i) => em(c.m[1], 2.4 + i / 25)); assert.ok(Math.max(...l) > 108 && Math.max(...l) < 125 && Math.min(...l) > 85); assert.ok(Math.abs(l.at(-1) - 100) < .3);
});
test('trocar parte do original, e esticar o clipe refaz sozinho com a mesma semente', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4], R = 'Motion/Rotation', era = p.foto(); P.sel = [c]; await P.pede('gravar', R, 'wiggle(3, 4)'); await P.pede('gravar', R, 'value + time * 90'); assert.ok(perto(em(p, 3), 90, .1));
  c.end = { ticks: String(18 * TPS) }; await P.ver(); assert.ok(perto(em(p, 9), 630, .1)); assert.equal(JSON.parse(fs.readFileSync(P.arquivo)).at(-1).dura, String(8 * TPS));
  // Cortado no começo: o que sobrou fica onde estava.
  c.inPoint = { ticks: String(4 * TPS) }; c.start = { ticks: String(12 * TPS) }; await P.ver(); assert.ok(perto(em(p, 5), 270, .1)); await P.pede('tirar', R); assert.equal(p.foto(), era);
  await P.pede('gravar', R, 'wiggle(3, 4)'); const antes = em(p, 6.5); c.end = { ticks: String(20 * TPS) }; await P.ver(); assert.ok(perto(em(p, 6.5), antes, .1), 'mesma semente');
});
test('mexer num keyframe da pessoa refaz a expressão por cima da mudança', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4], R = 'Motion/Rotation'; P.sel = [c]; anima(p, [[2, 0, 5, [0, .3, 0, .7]], [4, 90, 5, [0, .4, 0, .2]]]); await P.pede('gravar', R, 'value + 10');
  const tk = (s) => String(s * TPS), dela = async () => (await P.ver()).trim().split('\t')[4].split(',').map((t) => String(Number(t) - 8 * TPS)).join(); assert.equal(await dela(), tk(2) + ',' + tk(4)); assert.ok(perto(em(p, 4), 100, .1));
  const quieto = p.gravacoes; await P.ver(true); assert.equal(p.gravacoes, quieto, 'sem mudança, não regrava');
  // valor: a tela mostra o que a pessoa pôs, e o ease dela continua
  p.k.get(4 * TPS).v = 150; await P.ver(); assert.ok(perto(em(p, 4), 150, .1)); assert.ok(perto(em(p, 5.9), 150, .1)); let g = JSON.parse(fs.readFileSync(P.arquivo)).at(-1); assert.deepEqual(g.antes.k.map((k) => [k[0], Math.round(k[1][0]), k[2]]), [[tk(2), 0, 5], [tk(4), 140, 5]]); assert.deepEqual(g.antes.k[1][3], [0, .4, 0, .2]);
  // mover: o valor vai junto
  const k = p.k.get(4 * TPS); p.k.delete(4 * TPS); p.k.set(5 * TPS, k); await P.ver(); assert.ok(perto(em(p, 5), 150, .1)); assert.ok(em(p, 4) < 140); assert.equal(await dela(), tk(2) + ',' + tk(5));
  // criar no meio, e apagar
  p.k.set(3 * TPS, { v: 30, modo: 0, a: [0, 0, 0, 0] }); await P.ver(); assert.ok(perto(em(p, 3), 30, .2)); assert.equal(await dela(), [2, 3, 5].map(tk).join());
  p.k.delete(5 * TPS); await P.ver(); assert.ok(perto(em(p, 5.5), 30, .2), JSON.stringify([em(p, 5.5), em(p, 3), JSON.parse(fs.readFileSync(P.arquivo)).at(-1).antes, await dela()])); assert.equal(await dela(), [2, 3].map(tk).join());
  // o tipo que a pessoa escolheu vale
  p.k.get(2 * TPS).modo = 4; await P.ver(); assert.ok(perto(em(p, 2.9), 10, .2)); await P.pede('tirar', R); assert.deepEqual([...p.k.keys()].sort((a, b) => a - b), [2 * TPS, 3 * TPS]); assert.ok(perto(em(p, 3.5), 20, .2)); assert.equal(p.k.get(2 * TPS).modo, 4);
});
test('numa propriedade parada, mudar um valor cria o primeiro keyframe da pessoa', async () => {
  const P = monta(), c = P.clipe(), p = c.m[1]; P.sel = [c]; await P.pede('gravar', 'Motion/Scale', 'wiggle(3, 5)'); await P.ver(); const t = [...p.k.keys()].sort((a, b) => a - b)[3], v = p.k.get(t).v; p.k.get(t).v = v + 50; await P.ver();
  assert.ok(perto(p.getValueAtTime({ ticks: String(t) }), v + 50, .1)); assert.ok(em(p, 5.5) > 140); assert.equal((await P.ver(true)).trim().split('\t')[4], String(t + 8 * TPS));
});
test('repetir: mudou a animação, as voltas mudam junto', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4]; P.sel = [c]; anima(p, [[2, 0, 0], [3, 90, 0]]); await P.pede('gravar', 'Motion/Rotation', 'loopOut("pingpong")'); await P.ver(); const n = p.gravacoes; await P.ver(true); assert.equal(p.gravacoes, n);
  p.k.get(3 * TPS).v = 40; await P.ver(); assert.ok(perto(em(p, 3.5), 20, .3)); assert.ok(perto(em(p, 5), 40, .3)); assert.equal(p.k.get(3 * TPS).v, 40);
});
test('o sinal sai antes dos keyframes, com os da pessoa, e some se não deu', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4]; P.sel = [c]; anima(p, [[2, 0, 0], [4, 90, 0]]); let visto = null, blur = '';
  await P.pede('gravar', 'Blur#1/Blurriness#1', 'value + time'); blur = P.sinais();
  P.quebra = (nome) => { if (nome === 'por' && visto === null) visto = P.inteiro(); return false; };
  assert.equal(await P.pede('gravar', 'Motion/Rotation', 'value + 10'), 'ok'); const tk = (s) => String((s + 8) * TPS);
  assert.equal(visto, `clipe\t${10 * TPS}\t${14 * TPS}\n${blur}Motion\t0\t4\t0\t${tk(2)},${tk(4)}\n`); assert.deepEqual(P.inteiro().split('\n').sort(), visto.split('\n').sort());
  await P.pede('tirar', 'Motion/Rotation'); assert.equal(P.sinais(), blur);
  let n = 0; P.quebra = (nome) => nome === 'por' && ++n < 2; assert.match(await P.pede('gravar', 'Motion/Rotation', 'value + 10'), /quebrou/); assert.equal(P.sinais(), blur);
});
test('o número do clipe mudou, e cada cópia sai sozinha', async () => {
  const P = monta(), a = P.clipe(), b = P.clipe(), S = 'Motion/Scale'; P.sel = [a]; await P.pede('gravar', S, 'wiggle(3, 5)'); b.m[1].on = true; for (const [t, k] of a.m[1].k) b.m[1].k.set(t, { ...k }); a.nodeId = 'outro';
  P.sel = [b]; assert.match(await P.pede('abrir', S), /^abriu 1/); await P.pede('tirar', S); assert.equal(b.m[1].on, false); assert.equal(a.m[1].on, true); P.sel = [a]; await P.pede('tirar', S); assert.equal(a.m[1].on, false); assert.equal(a.m[1].v, 100);
});
test('caminho curvo no monitor: grava um keyframe por quadro em vez de entortar', async () => {
  const P = monta(), c = P.clipe(), p = c.m[0]; P.sel = [c]; p.curvo = .2; await P.pede('gravar', 'Motion/Position', 'wiggle(3, 20)'); assert.equal(p.k.size, 100);
});
test('passar do limite da propriedade vale; não gravar, não', async () => {
  const P = monta(), c = P.clipe(), p = c.op[0], por = p.setValueAtKey; P.sel = [c]; p.setValueAtKey = (t, x) => por(t, Math.max(0, Math.min(100, x))); assert.equal(await P.pede('gravar', 'Opacity/Opacity', 'value + 40 * Math.sin(time * 5)'), 'ok'); assert.ok(Math.max(...[...p.k.values()].map((k) => k.v)) === 100);
  const r = c.m[4], era = r.foto(), g = r.setValueAtKey; r.setValueAtKey = () => {}; assert.match(await P.pede('gravar', 'Motion/Rotation', 'wiggle(3, 4)'), /Devolvi/); r.setValueAtKey = g; assert.equal(r.foto(), era);
});
test('se quebrar no meio, tudo volta', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4], R = 'Motion/Rotation'; P.sel = [c]; anima(p, [[2, 0, 5, [1, .3, 0, .7]], [5, 45, 0]]); const era = p.foto(); let n = 0;
  c.end = { ticks: String(60 * TPS) }; P.quebra = (nome) => nome === 'por' && ++n === 3;
  assert.match(await P.pede('gravar', R, 'wiggle(15, 4)'), /quebrou/); assert.equal(n, 3); assert.equal(p.foto(), era); P.quebra = null; assert.equal(await P.ver(true), '');
  await P.pede('gravar', R, 'wiggle(3, 4)'); const boa = p.foto(); assert.match(await P.pede('gravar', R, 'nada'), /não existe/); assert.equal(em(p, 3.3), JSON.parse(JSON.stringify(em(p, 3.3)))); assert.match(await P.pede('abrir', R), /wiggle\(3, 4\)/); await P.pede('tirar', R); assert.equal(p.foto(), era); assert.notEqual(boa, era);
});
test('o que não dá, explica e não muda nada', async () => {
  const P = monta(); assert.match(await P.pede('abrir', 'Motion/Position'), /Selecione/);
  const c = P.clipe(); P.sel = [c]; assert.match(await P.pede('gravar', 'Motion/Rotation', 'loopOut()'), /dois keyframes/); assert.match(await P.pede('abrir', 'Motion/Nada'), /Não reconheci/); assert.match(await P.pede('abrir', 'Blur/Vazia'), /não é uma propriedade/); assert.match(await P.pede('abrir', 'Blur/Invert'), /^abriu 0 10 Invert/);
  anima(c.m[4], [[2, 0], [7, 90]]); assert.match(await P.pede('gravar', 'Motion/Rotation', 'loopOut()'), /fim do clipe/);
  c.a[0].areKeyframesSupported = () => false; assert.match(await P.pede('abrir', 'Blur/Blurriness'), /não aceita keyframes/);
  c.a[1].setTimeVarying = () => {}; assert.match(await P.pede('gravar', 'Blur/Center', 'wiggle(3, 20)'), /não tem cronômetro/);
  P.sel = [P.clipe({ getSpeed: () => 2 })]; assert.match(await P.pede('gravar', 'Motion/Position', 'wiggle(3, 20)'), /velocidade/); assert.equal(P.sel[0].m[0].on, false);
  const t = P.clipe(); t.components[3].matchName = 'AE.ADBE Geometry2'; P.sel = [t]; P.linhas = [{ f: t.nodeId }]; assert.match(await P.pede('abrir', 'Blur/Center'), /Solte o Parent/);
});
test('expressões guardadas pela primeira versão ainda saem', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4]; P.sel = [c]; anima(p, [[2, 0], [3, 50], [4, 20]]); fs.writeFileSync(P.arquivo, JSON.stringify([{ modelo: 'tremer', alvo: 'rotacao', semente: 1, origem: String(2 * TPS), antes: { v: [0] }, postos: [[String(2 * TPS), [0]], [String(3 * TPS), [50]], [String(4 * TPS), [20]]], texto: 'wiggle(3, 4)' }]));
  assert.match(await P.pede('abrir', 'Motion/Rotation'), /wiggle\(3, 4\)/); await P.pede('tirar', 'Motion/Rotation'); assert.equal(p.on, false);
});
test('nada que o ExtendScript lê de outro jeito', () => {
  // Lá, a ? b : c ? d : e vale (a ? b : c) ? d : e, e !x-- vale (!x)--.
  for (const l of ler('./expressoes.jsx').split('\n')) for (const c of l.replace(/\/\/.*|"(?:\\.|[^"\\])*"|\/(?:\\.|\[[^\]]*\]|[^/\\\s])+\/[gi]*/g, '').split(/[;,{}]/)) { let t = c; for (let a = ''; a !== t;) { a = t; t = t.replace(/\([^()]*\)/g, ''); } assert.ok((t.match(/\?/g) || []).length < 2, l); assert.doesNotMatch(c, /!\w+(--|\+\+)/, l); }
});
test('clipe da pessoa parecido com uma expressão antiga não é tocado', async () => {
  // Imagem sempre começa no mesmo tempo e muita animação começa em 0: um keyframe igual não prova nada.
  const P = monta(), a = P.clipe(), b = P.clipe(), R = 'Motion/Rotation'; P.sel = [a]; await P.pede('gravar', R, 'value + time * 90'); assert.equal(a.m[4].k.size, 2);
  const [t0, t1] = [...a.m[4].k.keys()].sort((x, y) => x - y);
  for (const l of [[[t0, 0], [3 * TPS, 45], [5 * TPS, 10]], [[t0, 0], [t1, 45]], [[t0, 0], [3 * TPS, 20]], [[t0, 0], [t1, a.m[4].k.get(t1).v], [3 * TPS, 7]]]) {
    b.m[4].k.clear(); b.m[4].on = true; for (const [t, v] of l) b.m[4].k.set(t, { v, modo: 5, a: [1, .3, 0, .7] });
    const era = b.m[4].foto(); P.sel = [b]; assert.equal(await P.ver(true), '', JSON.stringify(l)); assert.equal(b.m[4].foto(), era);
    assert.match(await P.pede('abrir', R), /^abriu 0/); await P.pede('tirar', R); assert.equal(b.m[4].foto(), era);
  }
  // Igual por acaso, com outro nome e outra duração: mostra o sinal, mas não regrava sozinho.
  b.name = 'outro'; b.end = { ticks: String(30 * TPS) }; b.m[4].k.clear(); for (const [t, k] of a.m[4].k) b.m[4].k.set(t, { ...k }); const era = b.m[4].foto(); await P.ver(true); assert.equal(b.m[4].foto(), era);
  // O dono da expressão continua sendo reconhecido depois de reabrir o projeto, e refeito ao esticar.
  a.nodeId = 'reaberto'; P.sel = [a]; assert.match(await P.ver(true), /^Motion\t0\t4\t/); a.end = { ticks: String(18 * TPS) }; await P.ver(); assert.ok(perto(em(a.m[4], 9), 630, .1));
});
test('valor que parou no limite não passa por mudança da pessoa', async () => {
  const P = monta(), c = P.clipe(), p = c.op[0], por = p.setValueAtKey; P.sel = [c]; p.setValueAtKey = (t, x) => por(t, Math.max(0, Math.min(100, x)));
  await P.pede('gravar', 'Opacity/Opacity', 'value + 40 * Math.sin(time * 5)'); const n = p.gravacoes, era = p.foto(); await P.ver(true); await P.ver(true); assert.equal(p.gravacoes, n); assert.equal(p.foto(), era);
  c.nodeId = 'reaberto'; assert.match(await P.pede('abrir', 'Opacity/Opacity'), /^abriu 1/); await P.pede('tirar', 'Opacity/Opacity'); assert.equal(p.v, 100); assert.equal(p.on, false);
});
test('o que era da pessoa nunca some da lista, por mais expressões que venham depois', async () => {
  const P = monta(), a = P.clipe(), b = P.clipe(), R = 'Motion/Rotation'; anima(a.m[4], [[2, 0, 5, [1, .3, 0, .7]], [5, 45, 0]]); const era = a.m[4].foto(); P.sel = [a]; await P.pede('gravar', R, 'wiggle(3, 4)');
  P.sel = [b]; for (let i = 0; i < 410; i++) await P.pede('gravar', 'Motion/Scale', 'value + ' + (i + 1)); assert.ok(JSON.parse(fs.readFileSync(P.arquivo)).length <= 400);
  P.sel = [a]; a.nodeId = 'reaberto'; assert.match(await P.pede('abrir', R), /^abriu 1/); await P.pede('tirar', R); assert.equal(a.m[4].foto(), era);
});
test('trocar de sequência no meio da gravação: volta ao que era quando o clipe é visto de novo', async () => {
  const P = monta(), c = P.clipe(), p = c.m[4], R = 'Motion/Rotation'; P.sel = [c]; anima(p, [[2, 0, 5, [1, .3, 0, .7]], [5, 45, 0]]); const era = p.foto(); let n = 0;
  c.end = { ticks: String(60 * TPS) }; P.quebra = (nome) => (nome === 'por' && ++n === 2) || (n >= 2 && nome === 'tirar');
  assert.match(await P.pede('gravar', R, 'wiggle(15, 4)'), /quebrou/); assert.notEqual(p.foto(), era); P.quebra = null; await P.ver(true); assert.equal(p.foto(), era); assert.equal(await P.ver(true), '');
});
