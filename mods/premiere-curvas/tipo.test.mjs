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
