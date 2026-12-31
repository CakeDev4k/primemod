// node --test selos.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

// faixas: [[id, início, fim] em quadros, …] por faixa. linhas: o que o Parenting diria.
function monta(faixas, linhas, qe) {
  const S = { faixas, linhas, escritos: [], leu: 0, passo: null, relogio: 1e6 }, $ = {}, tb = 254016000000 / 25;
  const lista = (a) => Object.defineProperty(a.map(([id, i, f]) => ({ get nodeId() { S.leu++; return id; }, start: { ticks: String(i * tb) }, end: { ticks: String(f * tb) } })), 'numItems', { value: a.length });
  const seq = { sequenceID: 's1', timebase: String(tb), zeroPoint: '0', videoDisplayFormat: 101, get videoTracks() { const v = S.faixas.map((x) => ({ clips: lista(x) })); v.numTracks = v.length; return v; } };
  class Data { getTime() { return S.relogio; } static now() { return S.relogio; } }
  new Function('$', 'app', 'Date', 'qe', texto('./selos.jsx'))($, { enableQE() {}, project: { get activeSequence() { return S.fechada ? null : seq; } } }, Data, qe);
  const A = {
    script: (f, o) => async (n, d) => { const r = JSON.parse($[o][n](d)); if (!r.ok) throw new Error(r.erro); return r; }, pid: () => 7, escrever: (n, t) => S.escritos.push(t), relogio: (ms, f) => { S.passo = f; },
    parenting: { estado: () => ({ seq: S.seq || 's1', linhas: S.linhas }) },
  };
  new Function('Agente', 'Date', texto('./agente.js'))({ mod: (id, f) => { S.p = f(A); } }, Data);
  S.anda = async (ms = 1300) => { S.relogio += ms; S.passo({ seq: S.fechada ? '' : 's1', hist: qe ? qe.project.undoStackIndex() : S.h || 1 }); await new Promise((f) => setTimeout(f, 5)); return S.escritos.at(-1); };
  return S;
}
const liga = (f, p, mais = {}) => ({ f, p, orfao: false, nome: f, pai: p + ' · V1', aviso: '', ...mais });

test('filho com o nome do pai, e o pai com a conta dos filhos, na mesma cor', async () => {
  const S = monta([[['pai', 0, 100]], [['a', 10, 60], ['b', 60, 90]]], [liga('a', 'pai'), liga('b', 'pai')]);
  assert.equal(await S.anda(), '1 25 0 0\n1 10 60 f 0 0 pai · V1\n1 60 90 f 0 0 pai · V1\n0 0 100 p 0 2 \n');
});
test('corrente: quem é filho e pai tem os dois, e cada pai a sua cor', async () => {
  const S = monta([[['pai', 0, 100], ['m', 100, 200], ['a', 200, 300]]], [liga('m', 'pai'), liga('a', 'm')]);
  assert.deepEqual((await S.anda()).split('\n').slice(1, -1).map((l) => l.split(' ').slice(3, 6).join(' ')), ['f 0 0', 'f 1 0', 'p 0 1', 'p 1 1']);
  S.linhas = [liga('a', 'm')];  // o primeiro saiu: a cor do outro não muda
  assert.match(await S.anda(), / p 1 1 \n$/);
});
test('sem o pai: selo próprio, e o pai que sumiu não é procurado', async () => {
  const S = monta([[['a', 5, 9]]], [liga('a', 'foi', { orfao: true })]);
  assert.equal(await S.anda(), '1 25 0 0\n0 5 9 x 0 0 foi · V1\n');
});
test('nada mudou, nada se escreve; mudou de faixa, se acha de novo', async () => {
  const S = monta([[['pai', 0, 100]], [['a', 10, 60]]], [liga('a', 'pai')]);
  await S.anda(); await S.anda(); assert.equal(S.escritos.length, 1);
  S.faixas = [[['pai', 0, 100]], [], [['z', 0, 5], ['a', 20, 70]]];
  assert.match(await (S.h = 2, await S.anda(300), await S.anda(1200), S.anda(1700)), /^\d 25 0 0\n2 20 70 f/);
});
test('parado, pergunta pouco; depois de um gesto, logo', async () => {
  const S = monta([[['pai', 0, 100]], [['a', 10, 60]]], [liga('a', 'pai')]);
  await S.anda(); const n = S.leu; await S.anda(250); assert.equal(S.leu, n);
  S.p['selos-mexeu'](); await S.anda(250); assert.ok(S.leu > n);
});
test('parado, nem lê os clipes: só se o histórico anda, depois de um gesto, ou a cada 15 s', async () => {
  let h = 5; const S = monta([[['pai', 0, 100]], [['a', 10, 60]]], [liga('a', 'pai'), liga('foi', 'pai')], { project: { undoStackIndex: () => h } });
  await S.anda(); let n = S.leu; for (let i = 0; i < 10; i++) await S.anda(); assert.equal(S.leu, n);
  S.faixas[1][0] = ['a', 20, 70]; h++; assert.match(await S.anda(), /\n1 20 70 f/);
  S.faixas[1][0] = ['a', 30, 80]; S.p['selos-mexeu'](); assert.match(await S.anda(250), /\n1 30 80 f/);
  S.faixas[1][0] = ['a', 40, 90]; assert.match(await S.anda(16000), /\n1 40 90 f/);
  S.linhas = [liga('a', 'pai')]; assert.match(await S.anda(), / p 0 1 \n$/);
});
test('soltou tudo, trocou ou fechou a sequência: limpa uma vez', async () => {
  const S = monta([[['pai', 0, 100]], [['a', 10, 60]]], [liga('a', 'pai')]);
  await S.anda(); S.linhas = []; assert.equal(await S.anda(), '2 0 0 0\n'); await S.anda(); assert.equal(S.escritos.length, 2);
  S.linhas = [liga('a', 'pai')]; await S.anda(); S.seq = 'outra'; assert.equal(await S.anda(), '4 0 0 0\n');
  S.seq = ''; S.fechada = true; await S.anda(); assert.equal(S.escritos.length, 4);
});
test('nome com quebra de linha não vira outro selo', async () => {
  const S = monta([[['pai', 0, 100]], [['a', 10, 60]]], [liga('a', 'pai', { pai: 'x\n9 9 9' })]);
  assert.equal((await S.anda()).split('\n').length, 4);
});
test('as cópias de achar.h, tempo.h e letras.h são iguais às do Minimapa', () => { for (const f of ['achar.h', 'tempo.h', 'letras.h']) assert.equal(texto('./' + f), texto('../premiere-minimapa/' + f), f); });
test('o .jsx é ASCII', () => assert.doesNotMatch(texto('./selos.jsx'), /[^\x00-\x7f]/));
