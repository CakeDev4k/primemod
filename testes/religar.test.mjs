// node --test testes/religar.test.mjs     (não usa o Premiere)
// Cortar e fechar o buraco: o pedaço da direita anda na timeline e precisa continuar seguindo o pedaço certo do pai.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../js/parenting.js'), Seguidor = require('../js/seguidor.js'), Falso = require('./parenting-falso.js');
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const host = texto('../jsx/host.jsx'), motor = texto('../uxp/parenting/main.js');
test.after(() => setTimeout(() => process.exit(), 50));

async function cena(camada) {
  const S = Falso({ host, motor }), X = P.criar({ host: S.host, pede: S.pede, espera: (ms) => new Promise((f) => setTimeout(f, ms)) });
  S.novo('pai', 2, 0, 150); S.novo('filho', 1, 0, 150, camada ? { info: null, camada: true, nome: 'Ajuste' } : {}); S.novo('outro', 3, 0, 150, { nome: 'pai' });
  S.anima('pai', 0, [[10, [0.2, 0.5]], [140, [0.8, 0.5]]]);
  S.agulha = 0;
  await X.ligar('SEQ-1', ['filho'], 'pai');
  // Onde o filho deveria estar em cada quadro do arquivo dele: o corte não muda isso.
  const pos = (id, q) => { const c = S.clip(id), e = S.efeitos(id).at(-1); return S.val(e.p[1], q * S.Q - Number(c.ini) + Number(c.inp))[0]; };
  // Tira de a até b, dos clipes dados, e puxa o resto para a esquerda. Tudo num passo, como o Extract.
  const tira = (ids, a, b) => S.muda(() => { for (const id of ids) {
    const c = S.clip(id), d = JSON.parse(JSON.stringify(c));
    d.id = id + '2'; d.co.forEach((q, i) => { q.u = d.id + i; });
    d.inp = String(+c.inp + b * S.Q - +c.ini); d.ini = String(a * S.Q); d.fim = String(+c.fim - (b - a) * S.Q); c.fim = String(a * S.Q);
    S.st.trilhas[c.v].push(d);
  } });
  const L = () => JSON.parse(S.st.dados || '{"l":[]}').l, pares = () => L().map((e) => e.f + '>' + e.p).sort().join(' ');
  return { S, X, pos, tira, L, pares };
}

test('cortar pai e filho e fechar o buraco: cada pedaço segue o pedaço dele, sem pulo', async () => {
  const x = await cena(), { S, X } = x, antes = x.pos('filho', 120);
  x.tira(['pai', 'filho'], 60, 90);
  assert.deepEqual([...(await X.refazer('SEQ-1', true)).erros], []);
  assert.equal(x.pares(), 'filho2>pai2 filho>pai');
  assert.ok(Math.abs(x.pos('filho2', 90) - antes) < 1e-3, x.pos('filho2', 90) + ' x ' + antes);
  // E o pedaço obedece ao pedaço novo do pai.
  S.muda(() => S.anima('pai2', 0, [[10, [0.5, 0.5]], [140, [0.5, 0.9]]]));
  assert.equal((await X.refazer('SEQ-1', true)).n, 1);
});
test('cortar e apagar o começo do pai: o filho passa para o pedaço que sobrou', async () => {
  const x = await cena(), { S, X } = x;
  x.tira(['pai', 'filho'], 60, 90);
  S.muda(() => { for (const v of [1, 2]) S.st.trilhas[v] = S.st.trilhas[v].filter((c) => c.id.endsWith('2')); });
  assert.deepEqual([...(await X.refazer('SEQ-1', true)).erros], []);
  assert.equal(x.pares(), 'filho2>pai2');
});
test('camada de ajuste cortada com o buraco fechado continua ligada', async () => {
  const x = await cena(true);
  x.tira(['pai', 'filho'], 60, 90);
  await x.X.refazer('SEQ-1', true);
  assert.equal(x.pares(), 'filho2>pai2 filho>pai');
});
test('botão: religa o que uma versão antiga já tinha largado, num Ctrl+Z', async () => {
  const x = await cena(), { S, X } = x;
  x.tira(['pai', 'filho'], 60, 90);
  // Como ficava: o pedaço fora da lista.
  assert.equal(x.pares(), 'filho>pai');
  const n = S.passos.length, r = await X.atualizar('SEQ-1');
  assert.equal(r.novos, 1); assert.equal(S.passos.length, n + 1); assert.equal(x.pares(), 'filho2>pai2 filho>pai');
  const h = JSON.stringify(S.st), d = await X.atualizar('SEQ-1');
  assert.equal(d.n + d.novos, 0); assert.equal(JSON.stringify(S.st), h, 'apertar de novo não grava nada');
});
test('botão: pai cortado no meio do filho vai para o pedaço que mais aparece com ele', async () => {
  const x = await cena();
  x.tira(['pai'], 40, 40);
  await x.X.atualizar('SEQ-1');
  assert.equal(x.pares(), 'filho>pai2');
});
test('botão: a cópia inteira não entra, e clipe mudado à mão fica como está', async () => {
  const x = await cena(), { S, X } = x;
  S.muda(() => { const d = JSON.parse(JSON.stringify(S.clip('filho'))); d.id = 'copia'; d.co.forEach((q, i) => { q.u = 'copia' + i; }); d.v = 0; d.ini = String(20 * S.Q); d.fim = String(170 * S.Q); S.st.trilhas[0].push(d); S.efeitos('filho').at(-1).p[1].k[0][1] = [0.1, 0.1]; });
  const antes = JSON.stringify(S.efeitos('copia')), r = await X.atualizar('SEQ-1');
  assert.equal(x.pares(), 'filho>pai'); assert.equal(r.soltos, 1); assert.match(r.erros.get('filho'), /à mão/); assert.equal(JSON.stringify(S.efeitos('copia')), antes);
});
test('corte que some com um clipe e divide outros sem mudar a quantidade: o agente religa sozinho', async () => {
  const x = await cena(), { S } = x, s = Seguidor.criar({ host: S.host, pede: S.pede, espera: (ms) => new Promise((f) => { setTimeout(f, ms).unref(); }), avisa() {} });
  S.novo('some', 0, 62, 80); S.novo('some2', 0, 82, 88);
  await s.preparar(); await s.passo();
  x.tira(['pai', 'filho'], 60, 90); S.st.trilhas[0] = S.st.trilhas[0].filter((c) => !/^some/.test(c.id));
  await s.passo();
  assert.equal(x.pares(), 'filho2>pai2 filho>pai');
});
test('pedaços já ligados: conferir de novo não regrava nenhum', async () => {
  const x = await cena(), { S, X } = x;
  x.tira(['filho'], 60, 60); await X.refazer('SEQ-1', true);
  assert.equal(x.L().length, 2);
  const h = JSON.stringify(S.st), n = S.passos.length;
  assert.equal((await X.refazer('SEQ-1', true)).n, 0); await X.atualizar('SEQ-1');
  assert.equal(S.passos.length, n); assert.equal(JSON.stringify(S.st), h);
});
test('o gráfico pede por PR e recebe um recado', async () => {
  const x = await cena(), { S } = x, s = Seguidor.criar({ host: S.host, pede: S.pede, espera: (ms) => new Promise((f) => { setTimeout(f, ms).unref(); }), avisa() {} });
  S.sel = ['filho']; await s.preparar(); await s.selecao();
  x.tira(['pai', 'filho'], 60, 90);
  await s.pedido('PR', () => {});
  assert.match(s.linha(), /1 clipe religado/); assert.equal(x.pares(), 'filho2>pai2 filho>pai');
  await s.pedido('PR', () => {}); assert.match(s.linha(), /Tudo já segue/);
});
