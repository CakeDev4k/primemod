// node --test cor.test.mjs     (não usa o Premiere: roda o cor.jsx e o agente.js num projeto de mentira)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const lista = (l) => Object.assign([...l], { numItems: l.length });
let N = 0;
const item = (nome, o = {}) => ({ nodeId: 'n' + ++N, type: 1, name: nome, cor: 9, isSequence: () => !!o.seq, isAdjustmentLayer: () => !!o.ajuste, isMulticamClip: () => false, getMediaPath: () => (o.semArquivo || o.seq || o.ajuste ? '' : 'D:\\x\\' + nome), getColorLabel() { return this.cor; }, setColorLabel(c) { this.cor = c; this.vezes = (this.vezes || 0) + 1; } });
const pasta = (...l) => ({ nodeId: 'n' + ++N, type: 2, l, lidas: 0, get children() { this.lidas++; return lista(l); } });
const clipe = (projectItem, o = {}) => ({ mediaType: o.som ? 'Audio' : 'Video', projectItem, sel: !!o.sel, isAdjustmentLayer: () => !!(projectItem && projectItem.isAdjustmentLayer()), components: lista((o.comp || ['AE.ADBE Motion']).map((matchName) => ({ matchName }))), setSelected(v) { this.sel = v; } });
const CORES = { texto: '6', nest: '5', ajuste: '15', imagem: '3', video: '1', audio: '2' };

function monta(raiz, clipes = [], opcoes = {}) {
  const $ = {}, app = { project: { documentID: 'd1', rootItem: raiz, activeSequence: { getSelection: () => clipes.filter((c) => c.sel) } } };
  new Function('$', 'app', texto('./cor.jsx'))($, app);
  const pede = (n, d) => { const r = JSON.parse($.thresholdCor[n](d || {})); if (!r.ok) throw new Error(r.erro); return r; };
  const S = { app, pede, relogio: null, escritos: [], pintadas: [], menu: true };
  const A = { script: () => async (n, d) => pede(n, d), opcoes: async () => ({ auto: 'true', ...CORES, ...opcoes }), espera: (ms) => new Promise((f) => setTimeout(f, ms > 1000 ? 60 : 1)), pid: () => '7',
    escrever: (nome, t) => { S.escritos.push([nome, t]); const cor = Number(t.split(' ')[1]); if (cor >= 0 && S.menu) { S.pintadas.push([cor, clipes.filter((c) => c.sel)]); setTimeout(() => S.p['cor-feita'](), 1); } } };
  A.relogio = (ms, f, folga) => { S.relogio = f; S.folga = folga; };
  new Function('Agente', 'console', texto('./agente.js'))({ mod: (id, f) => { S.p = f(A); } }, { log: (t) => { S.erro = t; } });
  S.passa = async () => { S.relogio(); await new Promise((f) => setTimeout(f, 25)); };
  return S;
}

test('o que já estava no projeto não muda; o que entra ganha a cor do tipo', async () => {
  const velho = item('velho.mp4'), sub = pasta(), raiz = pasta(velho, sub), S = monta(raiz);
  await S.passa();
  const novos = [item('a.MP4'), item('b.png'), item('c.wav'), item('nest', { seq: true }), item('aj', { ajuste: true }), item('cor sólida', { semArquivo: true })];
  raiz.l.push(...novos.slice(0, 3)); sub.l.push(...novos.slice(3));
  await S.passa();
  assert.deepEqual(novos.map((x) => x.cor), [1, 3, 2, 5, 15, 9]);
  assert.equal(velho.cor, 9);
});
test('pasta importada inteira também entra, e a cor escolhida à mão depois fica', async () => {
  const raiz = pasta(), S = monta(raiz), x = item('x.jpg');
  await S.passa(); raiz.l.push(pasta(pasta(x))); await S.passa(); await S.passa();
  assert.equal(x.cor, 3);
  x.cor = 11; raiz.l.push(item('y.jpg')); await S.passa(); assert.equal(x.cor, 11);
});
test('mudar de pasta não conta como novo, e apagar não quebra', async () => {
  const x = item('x.jpg'), sub = pasta(), raiz = pasta(x, sub), S = monta(raiz);
  await S.passa(); raiz.l.shift(); sub.l.push(x); await S.passa(); assert.equal(x.cor, 9);
  raiz.l.pop(); await S.passa(); const y = item('y.jpg'); raiz.l.push(y); await S.passa(); assert.equal(y.cor, 3);
});
test('visto antes de o Premiere acabar de criar, sem tipo ainda: é olhado de novo e ganha a cor; quem nunca diz o tipo é largado', async () => {
  const raiz = pasta(), S = monta(raiz), o = { semArquivo: true }, x = item('nest', o), mao = item('outro', { semArquivo: true }), nunca = item('título', { semArquivo: true }); let vezes = 0;
  await S.passa(); raiz.l.push(x, mao, nunca); await S.passa(); assert.equal(x.cor, 9);
  x.isSequence = mao.isSequence = () => true; mao.cor = 11; nunca.isSequence = () => { vezes++; return false; };
  await S.passa(); assert.deepEqual([x.cor, mao.cor], [5, 11], 'a cor que a pessoa pôs nesse meio-tempo fica');
  for (let i = 0; i < 6; i++) await S.passa(); assert.equal(vezes, 3);
});
test('apagar um e criar outro entre duas olhadas: a conta fica igual, e o novo ganha a cor mesmo assim', async () => {
  const a = item('a.jpg'), raiz = pasta(a, item('b.jpg')), S = monta(raiz), y = item('y.jpg'), z = item('z.wav');
  await S.passa(); raiz.l.pop(); raiz.l.push(y); await S.passa(); assert.deepEqual([y.cor, a.cor], [3, 9]);
  raiz.l.shift(); raiz.l.push(z); await S.passa(); assert.equal(z.cor, 2);
});
test('sem nada novo, nenhum item é aberto', async () => {
  const x = item('x.jpg'), S = monta(pasta(x)); let lidos = 0;
  await S.passa(); Object.defineProperty(x, 'type', { get() { lidos++; return 1; } });
  await S.passa(); await S.passa(); assert.equal(lidos, 0);
});
test('desligado ou com "não mexer", não pinta; e não pinta atrasado ao religar', async () => {
  const raiz = pasta(), o = { auto: 'false' }, S = monta(raiz, [], o), x = item('x.jpg');
  await S.passa(); raiz.l.push(x); await S.passa(); assert.equal(x.cor, 9);
  const raiz2 = pasta(), T = monta(raiz2, [], { imagem: 'nada' }), y = item('y.jpg'); await T.passa(); raiz2.l.push(y); await T.passa(); assert.equal(y.cor, 9);
});
test('outro projeto aberto começa do zero, sem pintar o que ele já tinha', async () => {
  const S = monta(pasta()), x = item('x.jpg'); await S.passa();
  S.app.project.documentID = 'd2'; S.app.project.rootItem = pasta(x); await S.passa(); assert.equal(x.cor, 9);
});
test('Colorir por tipo: um grupo por cor, textos incluídos, e a seleção volta', async () => {
  const img = item('a.png'), t = clipe(null, { sel: true, comp: ['AE.ADBE Motion', 'AE.ADBE Text'] }), a = clipe(img, { sel: true }), b = clipe(img, { sel: true }), som = clipe(item('v.mp4'), { sel: true, som: true }), fora = clipe(img), estranho = clipe(item('z', { semArquivo: true }), { sel: true });
  const todos = [t, a, b, som, fora, estranho], S = monta(pasta(), todos);
  await S.passa(); S.p['cor-tipo'](); await new Promise((f) => setTimeout(f, 60));
  assert.deepEqual(S.pintadas.map(([c, l]) => [c, l.map((x) => todos.indexOf(x))]), [[6, [0]], [3, [1, 2]], [2, [3]]]);
  assert.deepEqual(todos.map((x) => x.sel), [true, true, true, true, false, true]);
  assert.deepEqual(S.escritos.at(-1), ['cor-comando-7.txt', '4 -1\n']);
});
test('o menu não respondeu: para, avisa e devolve a seleção', async () => {
  const a = clipe(item('a.png'), { sel: true }), b = clipe(item('b.mp4'), { sel: true }), S = monta(pasta(), [a, b]); S.menu = false;
  await S.passa(); S.p['cor-tipo'](); await new Promise((f) => setTimeout(f, 150));
  assert.match(S.erro, /não respondeu/); assert.deepEqual([a.sel, b.sel], [true, true]); assert.match(S.escritos.at(-1)[1], / -1\n/);
});
test('o .jsx é ASCII', () => assert.doesNotMatch(texto('./cor.jsx'), /[^\x00-\x7f]/));
test('sem escolha encadeada (a ? b : c ? d : e): o Premiere lê errado', () => assert.doesNotMatch(texto('./cor.jsx').replace(/\/\/.*|"[^"]*"|\/\\.*\/\w*/g, ''), /\?[^;?]*:[^;?]*\?/));
