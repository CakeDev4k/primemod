// node --test        os presets e o script que põe o efeito, num Premiere de mentira
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { menu, previas } from '../../efeitos/texto/ferramentas/presets.mjs';
const { lista, neutro, parado, semQuique } = createRequire(import.meta.url)('./presets.js'), texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const S = 254016000000, fonte = texto('./texto-animado.jsx'), controles = texto('../../efeitos/texto/src/controles.h');
// Os controles do efeito, lidos do código dele: [nome no código, nome no painel, tipo, padrão]
const CONT = [...controles.matchAll(/^\s+([SMCK])\((\w+), (\d+), "([^"]+)"(.*)\)/gm)].map((m) => { const n = m[5].replace(/"[^"]*"/, '').split(',').map((x) => x.trim()).filter(Boolean); return { k: m[2], nome: m[4], tipo: m[1], de: m[1] === 'S' ? Number(n[4]) : m[1] === 'M' ? Number(n[1]) - 1 : m[1] === 'C' ? !!Number(n[0]) : [255, 90, 13], min: Number(n[0]), max: Number(n[1]), opcoes: Number(n[0]) }; });
const numerada = (a) => Object.assign([...a], { numItems: a.length });
const efeito = () => ({ matchName: 'AE.THRESHOLD TextMotion', properties: numerada(CONT.map((c) => ({ displayName: c.nome, v: c.de, ch: null, mudou: 0, isTimeVarying() { return !!this.ch; }, setTimeVarying(x) { this.ch = x ? {} : null; }, addKey(t) { this.ch[t.ticks] = this.v; }, setValueAtKey(t, v) { assert.ok(t.ticks in this.ch); this.ch[t.ticks] = v; }, getValue() { return this.v; }, setValue(v) { this.v = v; this.mudou++; }, setColorValue(...v) { this.v = v.slice(1, 4); } }))) });
function clipe(id, o = {}) { const c = { nodeId: id, start: { ticks: String((o.ini || 0) * S) }, end: { ticks: String(((o.ini || 0) + (o.dura || 5)) * S) }, inPoint: { ticks: String(100 * S) }, components: numerada([{ matchName: 'AE.ADBE Text' }]) }; return c; }
function premiere(cs, o = {}) {
  const poe = (c, e) => { c.components = numerada(o.noFim ? [...c.components, e] : [e, ...c.components]); };
  const ctx = { $: {}, Time: function () {}, app: { enableQE() {}, project: { activeSequence: { sequenceID: 's', timebase: String(S / 25), videoTracks: Object.assign([{ clips: numerada(cs) }], { numTracks: 1 }) } } },
    qe: { project: { getActiveSequence: () => ({ getVideoTrackAt: () => ({ numItems: cs.length, getItemAt: (i) => ({ type: 'Clip', start: cs[i].start, get numComponents() { return cs[i].components.length; }, getComponentAt: (k) => { const e = cs[i].components[k]; return { matchName: e.matchName, remove() { cs[i].components = numerada(cs[i].components.filter((x) => x !== e)); } }; }, addVideoEffect() { if (!o.recusa) poe(cs[i], efeito()); } }) }) }), getVideoEffectByName: (n) => (o.falta ? { name: '' } : { name: n }) } } };
  vm.runInNewContext(fonte, ctx); const T = ctx.$.thresholdTexto;
  return { por: (oque, p, ids = [cs[0].nodeId]) => JSON.parse(T.por({ seq: 's', ids, oque, dura: p.dura, ajustes: oque === 'continuo' ? { ...parado, ...p.a } : { ...neutro, ...p.a } })),
    quicar: (p, ids = [cs[0].nodeId]) => JSON.parse(T.quicar({ seq: 's', ids, ajustes: { ...semQuique, ...p.a }, liga: Object.keys(p.a).length > 0, dura: lista[0].dura, base: { ...neutro, ...lista[0].a } })), tirar: () => JSON.parse(T.tirar({ seq: 's', ids: cs.map((c) => c.nodeId) })) };
}
const fx = (c) => c.components.filter((x) => x.matchName.includes('TextMotion')), P = (e, k) => e.properties.find((x) => x.displayName === CONT.find((c) => c.k === k).nome), chave = (p) => Object.entries(p.ch || {}).map(([t, v]) => [Number(t) / S, v]).sort((a, b) => a[0] - b[0]);
const de = (n) => lista.find((p) => p.nome === n);

test('presets.h está em dia, o menu.h é o mesmo dos outros e o .jsx é ASCII', () => {
  assert.equal(texto('./presets.h'), menu, 'rode node efeitos/texto/ferramentas/presets.mjs'); assert.equal(texto('./previas.h'), previas, 'rode node efeitos/texto/ferramentas/presets.mjs'); assert.equal(texto('./menu.h'), texto('../premiere-alinhar/menu.h')); assert.doesNotMatch(fonte, /[^\x00-\x7f]/);
});
test('todo ajuste de preset existe no efeito e cabe nos limites dele', () => {
  assert.equal(new Set(lista.map((p) => p.nome)).size, lista.length); assert.ok(CONT.length > 25);
  for (const p of lista) for (const [k, v] of Object.entries({ ...neutro, ...parado, ...semQuique, ...p.a })) {
    const c = CONT.find((x) => x.k === k); assert.ok(c, k);
    if (c.tipo === 'S') assert.ok(v >= c.min && v <= c.max, `${p.nome}: ${k}`);
    if (c.tipo === 'M') assert.ok(Number.isInteger(v) && v >= 1 && v <= c.opcoes, `${p.nome}: ${k}`);
  }
  const nomes = fonte.match(/NOMES = \{([\s\S]*?)\}/)[1]; for (const c of CONT) if (c.k !== 'semente') assert.ok(nomes.includes(`${c.k}: "${c.nome}"`), c.k);
});
test('entrada: keyframes de 0 a 100 no começo do clipe, e os ajustes do preset', () => {
  const c = clipe('a', { ini: 7 }), r = premiere([c]).por('entra', de('Pulo')); assert.deepEqual(r, { ok: true });
  const [e] = fx(c); assert.deepEqual(chave(P(e, 'entra')), [[100, 0], [101, 100]]); assert.equal(P(e, 'escala').v, 0); assert.equal(P(e, 'curva').v, 2, 'o menu conta do zero'); assert.equal(P(e, 'y').v, 0, 'o padrão do efeito não sobra'); assert.equal(P(e, 'sai').ch, null);
});
test('trocar de preset mantém o tempo que a pessoa acertou, e nada do anterior sobra', () => {
  const c = clipe('a'), p = premiere([c]); p.por('entra', de('Brasa')); const [e] = fx(c); P(e, 'entra').ch = { [String(100 * S)]: 0, [String(103 * S)]: 100 };
  p.por('entra', de('Surgir')); assert.equal(fx(c).length, 1); assert.deepEqual(chave(P(e, 'entra')), [[100, 0], [103, 100]]); assert.equal(P(e, 'tinta').v, 0); assert.equal(P(e, 'desfoque').v, 0);
});
test('saída: um segundo efeito, no fim do clipe, sem mexer na entrada', () => {
  // O 27 põe o efeito novo na frente dos outros; outra versão pode pôr no fim.
  for (const noFim of [false, true]) {
  const c = clipe('a'), p = premiere([c], { noFim }); p.por('entra', de('Surgir')); p.por('sai', de('Desfoque')); const [a, b] = noFim ? fx(c) : fx(c).reverse(); assert.equal(chave(P(a, 'entra')).length, 2); assert.equal(chave(P(b, 'entra')).length, 0);
  assert.equal(fx(c).length, 2); assert.deepEqual(chave(P(b, 'sai')).map((x) => [Number(x[0].toFixed(2)), x[1]]), [[103.9, 0], [104.96, 100]]); assert.equal(P(a, 'desfoque').v, 0); assert.equal(P(b, 'entra').v, 100);
  p.por('sai', de('Pulo')); assert.equal(fx(c).length, 2); assert.equal(P(b, 'escala').v, 0);
  }
});
test('contínuo vai no efeito da entrada, e sozinho não esconde o texto', () => {
  const c = clipe('a'), p = premiere([c]); p.por('continuo', de('Onda')); const [e] = fx(c); assert.equal(P(e, 'entra').v, 100); assert.equal(P(e, 'entra').ch, null); assert.equal(P(e, 'ondaY').v, 18);
  p.por('entra', de('Surgir')); assert.equal(fx(c).length, 1); assert.equal(P(e, 'ondaY').v, 18); p.por('continuo', de('Tremor')); assert.equal(P(e, 'ondaY').v, 0); assert.equal(P(e, 'y').v, 60);
});
test('bounce: soma à entrada e à saída, fica ao trocar de preset, e sai sem levar a animação', () => {
  const c = clipe('a'), p = premiere([c]); p.por('entra', de('Pulo')); p.por('sai', de('Surgir')); assert.deepEqual(p.quicar(de('Bola')), { ok: true }); assert.equal(fx(c).length, 2);
  for (const e of fx(c)) { assert.equal(P(e, 'quiquePulo').v, 45); assert.equal(P(e, 'quiqueTipo').v, 1, 'o menu conta do zero'); }
  p.por('entra', de('Desfoque')); assert.ok(fx(c).every((e) => P(e, 'quiquePulo').v === 45)); p.quicar(de('Forte')); assert.ok(fx(c).every((e) => P(e, 'quique').v === 40 && P(e, 'quiqueTipo').v === 0 && P(e, 'quiqueAmassa').v === 0));
  p.quicar(de('Sem bounce')); assert.ok(fx(c).every((e) => P(e, 'quique').v === 0 && P(e, 'quiquePulo').v === 0)); assert.equal(fx(c).filter((e) => P(e, 'entra').ch || P(e, 'sai').ch).length, 2);
});
test('bounce em texto sem animação põe a entrada mais simples; no contínuo, usa o mesmo efeito', () => {
  const a = clipe('a'), b = clipe('b', { ini: 6 }), p = premiere([a, b]); p.quicar(de('Sem bounce')); assert.equal(fx(a).length, 0); p.quicar(de('Leve')); assert.equal(chave(P(fx(a)[0], 'entra')).length, 2); assert.equal(P(fx(a)[0], 'y').v, 60); assert.equal(P(fx(a)[0], 'quique').v, 12);
  p.por('continuo', de('Onda'), ['b']); p.quicar(de('Leve'), ['b']); assert.equal(fx(b).length, 1); assert.equal(P(fx(b)[0], 'ondaY').v, 18); assert.equal(chave(P(fx(b)[0], 'entra')).length, 2);
});
test('clipe curto: entrada e saída dividem o tempo; vários clipes de uma vez; tirar limpa', () => {
  const a = clipe('a', { dura: 1 }), b = clipe('b', { ini: 3 }), p = premiere([a, b]); p.por('entra', de('Elástico'), ['a', 'b']); assert.equal(chave(P(fx(a)[0], 'entra'))[1][0], 100.5); assert.equal(chave(P(fx(b)[0], 'entra'))[1][0], 101.5);
  p.por('sai', de('Surgir'), ['a']); p.tirar(); assert.equal(fx(a).length + fx(b).length, 0); assert.equal(a.components.length, 1);
});
test('diz o motivo quando não dá', () => {
  assert.match(premiere([clipe('a')], { falta: 1 }).por('entra', de('Pulo')).erro, /Falta o efeito/); assert.match(premiere([clipe('a')], { recusa: 1 }).por('entra', de('Pulo')).erro, /nao aceitou/);
});
test('o agente manda o preset certo, e avisa sem clipe escolhido', async () => {
  const foi = [], avisos = [], S2 = { seq: 's', clipes: [{ id: 'x' }] }; let faz;
  const A = { script: () => async (f, d) => { foi.push([f, d]); }, host: async () => S2, ferramentas: { avisa: (m) => avisos.push(m) } };
  new Function('Agente', 'TextoPresets', texto('./agente.js'))({ mod: (id, f) => { faz = f(A).texto; } }, { lista, neutro, parado, semQuique });
  await faz('sai 0'); assert.equal(foi[0][1].oque, 'sai'); assert.equal(foi[0][1].ajustes.y, 60); assert.equal(foi[0][1].ajustes.escala, 100);
  await faz(`continuo ${lista.indexOf(de('Tremor'))}`); assert.equal(foi[1][1].ajustes.tremor, 7); assert.ok(!('escala' in foi[1][1].ajustes)); await faz('tirar'); assert.equal(foi[2][0], 'tirar');
  await faz('continuo 0'); await faz('entra 99'); await faz('quique 0'); await faz(`entra ${lista.indexOf(de('Leve'))}`); assert.equal(foi.length, 3);
  await faz(`quique ${lista.indexOf(de('Leve'))}`); assert.equal(foi[3][0], 'quicar'); assert.equal(foi[3][1].ajustes.quique, 12); assert.equal(foi[3][1].liga, true); S2.clipes = []; await faz('entra 0'); assert.match(avisos[0], /Escolha um clipe/);
});
// No painel do Premiere há module e window ao mesmo tempo: exportar só pelo module deixava o agente sem os presets.
test('os scripts do agente entram no painel, que tem Node e janela', async () => {
  const vm = await import('node:vm'), fsx = await import('node:fs'), aqui = new URL('./', import.meta.url), feito = [];
  const c = { module: { exports: {} }, console }; c.window = c; c.globalThis = c;
  c.Agente = { mod: (id, f) => feito.push([id, Object.keys(f({ script: () => () => {}, host: () => {}, ferramentas: {} }))]) };
  vm.createContext(c);
  for (const a of JSON.parse(fsx.readFileSync(new URL('mod.json', aqui), 'utf8')).agente) vm.runInContext(fsx.readFileSync(new URL(a, aqui), 'utf8'), c);
  assert.deepEqual(JSON.parse(JSON.stringify(feito)), [['premiere-texto-animado', ['texto']]]);
});
