// O tipo de um keyframe pelo script, em cada versão: nas de hoje é o método do Premiere e mais nada; no 2020, o do Premiere com 0 ou 1
// e o nosso motor pondo o tipo certo. O Premiere 2020 daqui faz o que o de verdade fez ao vivo: do 2 em diante, "Invalid parameter.".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const codigo = readFileSync(new URL('../../jsx/host.jsx', import.meta.url), 'utf8');
// ate: o maior tipo que o método aceita. motor: 'liga' ou 'falta', e "poe" é se ele conseguiu pôr o tipo.
function premiere(versao, { ate = 5, motor = 'liga', poe = true, valor = 50 } = {}) {
  const w = { pedidos: [], chamadas: [], key: { modo: 0, alcas: null } };
  let tipo = null, alcas = null, lido = null, feito = false;
  class ExternalObject {
    thAlcas(p) {
      w.pedidos.push(p);
      const [c, ...n] = p.split(' ');
      if (c === 'tipo') { tipo = Number(n[0]); feito = false; return '{}'; }
      if (c === 'tipou') { tipo = null; return feito ? '1' : '0'; }
      if (c === 'gravar') { alcas = n.map(Number); lido = null; return '{}'; }
      if (c === 'fim') { const r = lido; alcas = tipo = lido = null; return r || 'null'; }
      return '{}';
    }
  }
  const app = { version: versao };
  const dolar = motor === 'liga' ? { thresholdMotor: 'C:/motor.dll' } : {};
  vm.runInNewContext(codigo, { $: dolar, app, ExternalObject, File: class { exists = true; }, Time: class {}, isFinite, parseInt, Number, String, Math, Array, Error });
  // Ler um keyframe também passa pelo motor: com um "gravar" pedido, as alças iriam para a cópia da leitura, e não para a gravação.
  const pr = { getValueAtKey() { alcas = null; return valor; }, setValueAtKey(t, v, ui) { w.redesenhou = ui; }, setInterpolationTypeAtKey(t, i, ui) {
    w.chamadas.push([i, ui]);
    if (i > ate) throw new Error('Invalid parameter.');
    if (alcas) { w.key.alcas = alcas; alcas = null; lido = '{}'; }
    w.key.modo = i;
    if (tipo !== null && poe) { w.key.modo = tipo; feito = true; }
  } };
  return { w, pr, host: dolar.thresholdMods };
}

test('nas versões de hoje é o pedido de sempre, sem passar pelo motor', () => {
  for (const v of ['24.0.0', '26.5.0', '27.0.1']) for (const tipo of [0, 4, 5]) {
    const { w, pr, host } = premiere(v);
    host.porTipo(pr, {}, tipo, true);
    assert.deepEqual([w.key.modo, w.chamadas, w.pedidos], [tipo, [[tipo, true]], []], `${v} tipo ${tipo}`);
  }
});
test('no 2020 os três tipos entram, e o número pedido diz também se redesenha', () => {
  for (const tipo of [0, 4, 5]) for (const ui of [false, true]) {
    const { w, pr, host } = premiere('14.9.0', { ate: 1 });
    host.porTipo(pr, {}, tipo, ui);
    assert.deepEqual([w.key.modo, w.chamadas, w.pedidos], [tipo, [[ui ? 1 : 0, ui]], [`tipo ${tipo}`, 'tipou']], `tipo ${tipo} ui ${ui}`);
  }
});
test('no 2020 as alças vão junto do tipo', () => {
  const { w, pr, host } = premiere('14.9.0', { ate: 1 });
  assert.ok(host.curvas.pronta());
  host.curvas.gravar(pr, {}, 5, [0, 0.25, 0, 0.75], false);
  assert.deepEqual({ ...w.key, alcas: [...w.key.alcas] }, { modo: 5, alcas: [0, 0.25, 0, 0.75] });
});
test('no 2020 um liga/desliga não tem tipo nem alças: nada é pedido, e a tela se atualiza se foi pedido', () => {
  for (const f of ['porTipo', 'gravar']) for (const ui of [false, true]) {
    const { w, pr, host } = premiere('14.9.0', { ate: 1, valor: true });
    if (f === 'gravar') host.curvas.gravar(pr, {}, 5, [0, 0.25, 0, 0.75], ui); else host.porTipo(pr, {}, 4, ui);
    assert.deepEqual([w.chamadas, w.pedidos.filter((p) => p !== 'fim'), w.redesenhou], [[], [], ui || undefined], f + ui);
  }
  const { w, pr, host } = premiere('27.0.1', { valor: true }); host.porTipo(pr, {}, 4, true); assert.deepEqual(w.chamadas, [[4, true]]);
});
test('no 2020, sem o motor ou se ele não pôs, dá erro em vez de deixar outra curva', () => {
  const sem = premiere('14.9.0', { ate: 1, motor: 'falta' });
  assert.throws(() => sem.host.porTipo(sem.pr, {}, 5, false), /Invalid parameter/);
  sem.host.porTipo(sem.pr, {}, 0, false);
  assert.equal(sem.w.key.modo, 0);
  const nao = premiere('14.9.0', { ate: 1, poe: false });
  assert.throws(() => nao.host.porTipo(nao.pr, {}, 4, false), /recusou/);
  assert.equal(nao.w.pedidos.at(-1), 'tipou', 'o pedido não sobra para outro keyframe');
});
test('de 2021 a 2023 tenta o de sempre e só vai ao motor se ele recusar', () => {
  const bom = premiere('22.6.0');
  bom.host.porTipo(bom.pr, {}, 5, false);
  assert.deepEqual([bom.w.key.modo, bom.w.pedidos], [5, []]);
  const curto = premiere('15.4.0', { ate: 1 });
  curto.host.porTipo(curto.pr, {}, 5, false);
  assert.equal(curto.w.key.modo, 5);
});
test('do 24 em diante um erro é um erro', () => {
  const { w, pr, host } = premiere('26.5.0', { ate: 1 });
  assert.throws(() => host.porTipo(pr, {}, 5, false), /Invalid parameter/);
  assert.deepEqual(w.pedidos, []);
});
// O mesmo erro entrou duas vezes: em gravar(), e na gravação do gráfico, que respondia "gravei" com a curva igual. Os dois caminhos estão
// aqui, e um terceiro que alguém escreva também cai nesta regra.
test('entre pedir as alças ao motor e gravar, nada lê um keyframe', () => {
  const trechos = codigo.split(/pedeAlcas\("(?:gravar|mudar) /).slice(1).map((x) => x.slice(0, x.indexOf('thAlcas("fim")')));
  assert.equal(trechos.length, 3);
  for (const x of trechos) assert.doesNotMatch(x, /porTipo|semTipo|getValueAt|lerChave|getKeys/);
});

// Um Premiere com um clipe e a Posição animada. O motor de mentira faz o que o de verdade faz: lê o keyframe na leitura, e no "mudar"
// troca tempo, tipo, alças e caminho da cópia que o setValueAtKey está gravando. Entre o "juntar" e o "pronto" nada muda no projeto.
function comPosicao(chaves) {
  const ks = new Map(chaves.map((k) => [k.tk, { a: [0, 1 / 6, 0, 1 / 6], modo: 5, caminho: 'auto', ...k }]));
  let pedido = null, resposta = null, guardadas = null;
  const faz = (f) => { if (guardadas) guardadas.push(f); else f(); };
  const nomes = { auto: 0, reto: 1, vira: 2, dobra: 3, mao: 4 };
  class ExternalObject {
    thAlcas(p) {
      const [c, ...n] = p.split(' ');
      if (c === 'fim') { const r = resposta; pedido = resposta = null; return r || 'null'; }
      if (c === 'juntar') guardadas = [];
      if (c === 'levar') return String(guardadas.length);
      if (c === 'pronto') { const g = guardadas; guardadas = null; g.forEach((f) => f()); return String(g.length); }
      if (['ler', 'gravar', 'mudar'].includes(c)) { pedido = { c, n }; resposta = null; }
      return '{}';
    }
  }
  const lista = () => [...ks.keys()].sort((a, b) => a - b).map((ticks) => ({ ticks }));
  const pr = {
    displayName: 'Position', isTimeVarying: () => true, areKeyframesSupported: () => true, getKeys: lista, setTimeVarying() {}, removeKey: (t) => { const tk = String(t.ticks); faz(() => ks.delete(tk)); },
    getValueAtKey(t) { const k = ks.get(String(t.ticks)); assert.equal(pedido?.c, 'ler'); resposta = JSON.stringify({ modo: k.modo, extra: 0, alcas: k.a, cru: '', reto: nomes[k.caminho], classe: 'x' }); return k.v; },
    setInterpolationTypeAtKey(t, i) { const k = ks.get(String(t.ticks)), a = pedido?.n.map(Number) || k.a; if (pedido) { resposta = '{}'; pedido = null; } faz(() => { k.a = a; k.modo = i; }); },
    setValueAtKey(t, v) {
      const de = ks.get(String(t.ticks)), [tk, modo, a, b, c, d, extra] = pedido.n;
      let caminho = de.caminho;
      if (extra === 'auto') caminho = de.caminho === 'auto' || de.caminho === 'mao' ? de.caminho : 'auto'; else if (extra) caminho = extra;
      const novo = { tk, v: [...v], modo: Number(modo), a: [a, b, c, d].map(Number), caminho }; faz(() => ks.set(tk, novo)); resposta = '{}'; pedido = null;
    },
  };
  const t = (ticks) => ({ ticks: String(ticks) });
  const clipe = { nodeId: 'n1', name: 'Clipe', inPoint: t(0), start: t(0), end: t(1e15), isSelected: () => true, components: Object.assign([{ matchName: 'AE.ADBE Motion', displayName: 'Motion', properties: Object.assign([pr], { numItems: 1 }) }], { numItems: 1 }) };
  const faixas = (...c) => Object.assign([{ clips: Object.assign(c, { numItems: c.length }), isLocked: () => false }], { numTracks: 1 });
  const seq = { timebase: '10160640000', getPlayerPosition: () => t(0), zeroPoint: '0', videoDisplayFormat: 100, videoTracks: faixas(clipe), audioTracks: faixas(), getSelection: () => [clipe] };
  const dolar = { thresholdMotor: 'C:/motor.dll' };
  vm.runInNewContext(codigo, { $: dolar, app: { version: '26.5.0', project: { activeSequence: seq }, enableQE() {} }, qe: { project: {} }, ExternalObject, File: class { exists = true; }, Time: class {}, isFinite, parseInt, Number, String, Math, Array, Error });
  return { ks, pede: (linha) => { const r = JSON.parse(dolar.thresholdMods.grafico({ linha, dll: 'C:/motor.dll' })); assert.ok(r.ok, r.erro); return r; } };
}
const ida = '0:5:0:0.166666667:3:0.34:0:0,0', chega = '1016064000000:5:0:0.3:0:0.166666667:1016064000000:0.3,0.4';
test('a virada de uma curva pronta é gravada reta, lida de volta como nossa, e sai inteira', () => {
  const p = comPosicao([{ tk: '0', v: [0, 0], caminho: 'auto' }, { tk: '1016064000000', v: [0.3, 0.4], caminho: 'auto' }, { tk: '2032128000000', v: [0.9, 0.1], caminho: 'auto' }]);
  const ler = () => p.pede('L').texto.split('\n').filter((l) => l[0] === 'K').map((l) => l.split('\t'));
  const antes = ler();
  assert.deepEqual(antes.map((k) => [k.length, k[10]]), [[11, ''], [11, ''], [11, '']]);
  const era = antes.map((k) => [k[1], k[4], ...k.slice(5, 9), k[1], k[9]].join(':')), resto = era[2];
  const id = p.pede('L').texto.split('\n').find((l) => l[0] === 'P').split('\t')[1];
  const vai = [ida, '508032000000:5:0:0.3:0:0.3:0:0.33,0.44:vira', chega + ':dobra', resto];
  p.pede(['G', id, vai.join('|'), era.join('|')].join('\t'));
  assert.deepEqual([...p.ks.values()].map((k) => [k.tk, k.caminho]).sort((a, b) => a[0] - b[0]), [['0', 'auto'], ['508032000000', 'vira'], ['1016064000000', 'dobra'], ['2032128000000', 'auto']]);
  const depois = ler();
  assert.deepEqual(depois.map((k) => k[10]), ['', 'vira', 'dobra', '']);
  assert.deepEqual(p.ks.get('508032000000').v, [0.33, 0.44]);
  const como = depois.map((k) => [k[1], k[4], ...k.slice(5, 9), k[1], k[9], ...(k[10] ? [k[10]] : [])].join(':'));
  p.pede(['G', id, [ida, chega, resto].join('|'), como.join('|')].join('\t'));
  assert.deepEqual([...p.ks.values()].map((k) => [k.tk, k.caminho]).sort((a, b) => a[0] - b[0]), [['0', 'auto'], ['1016064000000', 'auto'], ['2032128000000', 'auto']]);
});
test('um caminho puxado à mão é avisado ao gráfico e nunca é trocado', () => {
  const p = comPosicao([{ tk: '0', v: [0, 0], caminho: 'mao' }, { tk: '1016064000000', v: [0.3, 0.4], caminho: 'reto' }]);
  const t = p.pede('L').texto.split('\n'), id = t.find((l) => l[0] === 'P').split('\t')[1], ks = t.filter((l) => l[0] === 'K').map((l) => l.split('\t'));
  assert.deepEqual(ks.map((k) => k[10]), ['mao', 'reto']);
  const era = ks.map((k) => [k[1], k[4], ...k.slice(5, 9), k[1], k[9], ...(k[10] === 'reto' ? ['reto'] : [])].join(':'));
  p.pede(['G', id, [ida.replace(':0,0', ':0.1,0'), chega + ':reto'].join('|'), era.join('|')].join('\t'));
  assert.deepEqual([p.ks.get('0').caminho, p.ks.get('1016064000000').caminho], ['mao', 'reto']);
  assert.deepEqual(p.ks.get('0').v, [0.1, 0]);
});
