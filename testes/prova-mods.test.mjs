// node --test testes/prova-mods.test.mjs     (a prova curta de testes/bancada/mods.mjs, sem Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import { provar } from './bancada/mods.mjs';

function cena({ entra = () => 'ligado', usa = () => {}, extra = async () => '', desligados = [] } = {}) {
  const S = { vivo: true, dito: [], reg: {}, voltas: {} };
  const regDe = (id) => {
    S.reg[id] ??= { l: desligados.includes(id) ? '0' : '1', m: desligados.includes(id) ? 'desligado' : 'ligado' };
    return { ler: async () => ({ ['Config\\' + id]: { Ligado: S.reg[id].l }, [id]: { Motor: S.reg[id].m } }),
      gravar: async (_, __, v) => { S.reg[id].l = v; S.voltas[id] = (S.voltas[id] || 0) + 1; S.reg[id].m = v === '1' ? entra(id) : 'desligado'; } };
  };
  S.roda = (ids) => provar({ ids, regDe, usar: async (id) => usa(id, S), vivo: () => S.vivo, extra, diz: (t) => S.dito.push(t), prazo: 60, passo: 5 });
  return S;
}
test('desliga, religa e segue; desligado no painel fica como está', async () => {
  const S = cena({ desligados: ['b'], extra: async (id) => (id === 'c' ? 'fez' : '') });
  assert.deepEqual(await S.roda(['a', 'b', 'c']), []);
  assert.deepEqual(S.dito, ['OK     a', 'pulado b: está desligado no painel', 'OK     c: fez']);
  assert.deepEqual([S.voltas, S.reg.b.l], [{ a: 2, c: 2 }, '0']);
});
test('mod que não volta é falha, e os outros continuam', async () => {
  const S = cena({ entra: (id) => (id === 'a' ? 'recusado' : 'ligado') });
  assert.deepEqual(await S.roda(['a', 'b']), ['a']);
  assert.match(S.dito[0], /^FALHOU a, em "religar": devia estar ligado, está recusado/); assert.equal(S.dito[1], 'OK     b');
});
test('falhou com o mod desligado: ele é religado', async () => {
  const S = cena({ usa: (id, s) => { if (s.reg[id].l === '0') throw new Error('mudo'); } });
  assert.deepEqual(await S.roda(['a']), ['a']); assert.equal(S.reg.a.l, '1'); assert.match(S.dito[0], /usar desligado": mudo/);
});
test('o Premiere caiu: diz em qual mod e para', async () => {
  const S = cena({ usa: (id, s) => { if (id === 'b' && s.voltas.b) { s.vivo = false; throw new Error('x'); } } });
  assert.deepEqual(await S.roda(['a', 'b', 'c']), ['b']); assert.equal(S.dito.length, 2); assert.match(S.dito[1], /FALHOU b, em "usar desligado": o Premiere fechou/);
});
