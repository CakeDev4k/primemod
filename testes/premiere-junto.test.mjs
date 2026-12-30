// node --test testes/premiere-junto.test.mjs     (o testar-premiere.mjs, sem Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROVAS, rodar, passou, doErro, todas } from '../testar-premiere.mjs';
import { noTeste } from './bancada/ponte.mjs';
const bom = { codigo: 0, saida: 'ok     um\nTUDO CERTO\n', ms: 5000 }, mau = { codigo: 0, saida: 'ok     um\nFALHOU dois 3 px\n1 FALHAS\n', ms: 5000 };

test('mostra só o que falhou, avisa quando ficou lento e segue até o fim', async () => {
  const dito = [], tempos = { a: 1000, b: 5000 }, r = { a: bom, b: mau, c: bom };
  const ruins = await todas({ provas: { a: ['a'], b: ['b'], c: ['c'] }, preparar: async () => {}, roda: async ([n]) => r[n], diz: (t) => dito.push(t), tempos });
  assert.deepEqual(ruins, ['b']);
  assert.match(dito[0], /^ok     a .*mais lenta: antes 1\.0 s/); assert.match(dito[1], /^FALHOU b/); assert.equal(dito[2], '    FALHOU dois 3 px\n    1 FALHAS'); assert.match(dito[3], /^ok     c/);
  assert.deepEqual(tempos, { a: 5000, b: 5000, c: 5000 });
});
test('o Premiere se foi no meio: para ali', async () => {
  let n = 0; const fez = [];
  const ruins = await todas({ provas: { a: ['a'], b: ['b'], c: ['c'] }, preparar: async () => { if (n++) throw new Error('fechou'); }, roda: async ([x]) => { fez.push(x); return bom; }, diz() {}, tempos: {} });
  assert.deepEqual([ruins, fez], [['b'], ['a']]);
});
test('saída 0 não basta, e prova travada é parada', async () => {
  assert.ok(passou(bom) && !passou(mau) && !passou({ ...bom, codigo: 1 }) && !passou({ codigo: 0, saida: '' }));
  const r = await rodar(process.execPath, ['-e', 'console.log("comecei");setInterval(()=>{},1000)'], 700);
  assert.ok(r.fora && !passou(r)); assert.match(doErro(r.saida), /parada depois/);
});
test('Premiere mudo é dito logo; toda prova existe e termina dizendo TUDO CERTO', async () => {
  await assert.rejects(noTeste({ js: () => new Promise(() => {}) }, 50), /não respondeu/);
  await assert.rejects(noTeste({ js: async () => { throw new Error('Outro projeto ativo: X'); } }), /Outro projeto/);
  const b = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bancada');
  for (const [f] of Object.values(PROVAS('x'))) assert.match(fs.readFileSync(path.join(b, f), 'utf8'), /TUDO CERTO/, f);
});
