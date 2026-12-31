// node --test clipes.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const TB = 10160640000, T = (q) => ({ ticks: String(q * TB) }), lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length });
const clipe = (a, b, cor) => ({ start: T(a), end: T(b), projectItem: cor == null ? null : { nodeId: 'c' + cor, getColorLabel: () => cor } });
const faixas = (l) => lista(l.map((c) => ({ clips: lista(c) })));

function monta(video, som = [[]], lento = 0, qe) {
  const S = { ag: 10, escritos: [], foi: [], faixas: 0 }, $ = {}, seq = { sequenceID: 's1', timebase: String(TB), end: String(1000 * TB), get videoTracks() { S.faixas++; return faixas(video); }, get audioTracks() { return faixas(som); }, getPlayerPosition: () => T(S.ag), setPlayerPosition: (t) => { S.foi.push(Number(t) / TB); } };
  const app = { enableQE() {}, project: { activeSequence: seq } }; let hora = 0;
  class Relogio { getTime() { return qe ? S.hora : (hora += lento); } }
  new Function('$', 'app', 'Date', 'qe', texto('./clipes.jsx'))($, app, Relogio, qe);
  const A = { script: () => async (n, d) => { S.chamadas = (S.chamadas || 0) + 1; const r = JSON.parse($.thresholdMinimapa[n](d)); if (!r.ok) throw new Error(r.erro); return r; }, pid: () => '7', espera: async (ms) => { S.hora += ms; }, escrever: (n, t) => S.escritos.push([n, t]), relogio: (ms, f) => { S.passo = f; } };
  const D = { now: () => S.hora }; S.hora = 1e6;
  S.linhas = []; const mod = { fs: { readFileSync: () => { if (S.linhas.length > 1) return S.linhas.shift(); if (!S.linhas.length) throw new Error('ENOENT'); return S.linhas[0]; } }, path: { join: (...l) => l.join('/') } };
  new Function('Agente', 'Date', 'require', 'process', texto('./agente.js'))({ mod: (id, f) => { S.p = f(A); } }, D, (n) => mod[n], { env: { LOCALAPPDATA: 'x' } });
  S.passa = async (ms = 300) => { S.hora += ms; const s = app.project.activeSequence; S.passo({ seq: s ? s.sequenceID : '', hist: qe ? qe.project.undoStackIndex() : S.nh = (S.nh || 0) + 1, agulha: String(S.ag * TB), hora: S.hora }); await new Promise((f) => setTimeout(f, 5)); const e = S.escritos; S.escritos = []; S.cru = e; S.dito = e.find(([n]) => !n.includes('agulha'))?.[1] || S.dito; return e.map(([n, t]) => [n, n.includes('agulha') ? t.replace(/ \d+\n$/, '\n') : t]); };
  S.app = app; S.seq = seq; S.video = video;
  return S;
}
test('os clipes e a agulha vão para a DLL, e nada é escrito de novo sem mudança', async () => {
  const S = monta([[clipe(0, 100, 3)], [clipe(50, 80)]], [[clipe(0, 100, 2)]]);
  assert.deepEqual(await S.passa(), [['minimapa-7.txt', '1 25 1000 0 0\n0 0 100 3\n1 50 80 -1\n-1 0 100 2\n'], ['minimapa-agulha-7.txt', '1 10\n']]);
  // A segunda leitura igual vai também: é ela que diz que a agulha parou.
  const uma = [['minimapa-agulha-7.txt', '1 10\n']], outra = [['minimapa-agulha-7.txt', '1 11\n']];
  assert.deepEqual(await S.passa(), uma); assert.deepEqual(await S.passa(), []);
  S.ag = 11; assert.deepEqual(await S.passa(), outra); assert.match(S.cru[0][1], /^1 11 \d+\n$/); assert.deepEqual(await S.passa(), outra); assert.deepEqual(await S.passa(), []);
});
test('clipe novo é visto sozinho; clipe movido, quando a DLL avisa, e só depois de assentar', async () => {
  const S = monta([[clipe(0, 100, 3)]]); await S.passa(); await S.passa();
  S.video[0].push(clipe(200, 300, 3)); assert.match((await S.passa())[0][1], /\n0 200 300 3\n/);
  S.video[0][1] = clipe(400, 500, 3); assert.deepEqual(await S.passa(), []);
  S.p['minimapa-mudou'](); assert.deepEqual(await S.passa(200), []); assert.match((await S.passa(200))[0][1], /\n0 400 500 3\n/);
});
test('parado, os clipes não são contados de novo: só se o histórico anda, ou a cada 15 s, porque ele às vezes trava', async () => {
  let h = 5; const S = monta([[clipe(0, 100, 3)]], [[]], 0, { project: { undoStackIndex: () => h } }); await S.passa(); await S.passa();
  const n = S.faixas; for (let i = 0; i < 40; i++) await S.passa(); assert.equal(S.faixas, n);
  S.video[0].push(clipe(200, 300, 3)); h++; assert.match((await S.passa())[0][1], /\n0 200 300 3\n/);
  S.video[0].push(clipe(400, 500, 3)); await S.passa(); await S.passa(15000); assert.match((await S.passa())[0]?.[1] || S.dito, /\n0 400 500 3\n/);
});
test('tocando, só a agulha anda: nada é perguntado ao Premiere além do relógio, e ela chega certa', async () => {
  let h = 5; const S = monta([[clipe(0, 100, 3)]], [[]], 0, { project: { undoStackIndex: () => h } }); await S.passa(); await S.passa();
  const n = S.chamadas; for (let i = 0; i < 30; i++) { S.ag += 7; assert.deepEqual(await S.passa(), [['minimapa-agulha-7.txt', `1 ${S.ag}\n`]]); assert.equal(S.cru[0][1], `1 ${S.ag} ${S.hora}\n`); }
  assert.equal(S.chamadas, n); await S.passa(); await S.passa(); assert.deepEqual(await S.passa(), [], 'parou');
  S.p['minimapa-mudou'](); await S.passa(); assert.ok(S.chamadas > n, 'a DLL viu um gesto: pergunta');
});
test('clipe movido por um atalho que a DLL não conhece, ou por um script: quem conta é o histórico', async () => {
  let h = 5; const S = monta([[clipe(0, 100, 3)]], [[]], 0, { project: { undoStackIndex: () => h } }); await S.passa(); await S.passa();
  S.video[0][0] = clipe(400, 500, 3); h++; await S.passa(); await S.passa(); assert.match((await S.passa())[0]?.[1] || S.dito, /\n0 400 500 3\n/);
});
test('a hora em que a régua começa e o drop frame vão junto, e mudar um deles basta para mandar de novo', async () => {
  const S = monta([[clipe(0, 100, 3)]]); await S.passa(); await S.passa();
  S.seq.zeroPoint = String(90000 * TB); assert.match((await S.passa())[0][1], /^2 25 1000 90000 0\n/);
  S.seq.videoDisplayFormat = 102; assert.match((await S.passa())[0][1], /^3 25 1000 90000 1\n/); assert.deepEqual(await S.passa(), []);
});
test('sequência grande vai em pedaços e chega inteira', async () => {
  const muitos = Array.from({ length: 300 }, (_, i) => clipe(i * 10, i * 10 + 9, 3)), S = monta([muitos], [[clipe(0, 9, 2)]], 3);
  const t = (await S.passa())[0][1]; assert.equal(t.trim().split('\n').length, 302); assert.ok(S.chamadas > 20);
});
test('fechou a sequência: o mapa fica vazio, e volta com a outra', async () => {
  const S = monta([[clipe(0, 100, 3)]]); await S.passa(); await S.passa();
  S.app.project.activeSequence = null; assert.deepEqual(await S.passa(), [['minimapa-7.txt', '2 0 0 0 0\n']]); assert.deepEqual(await S.passa(), []);
  S.app.project.activeSequence = S.seq; assert.match((await S.passa())[0][1], /^3 25/);
});
test('no arrasto a agulha vai ao último lugar, um depois do outro, até a mão soltar', async () => {
  const S = monta([[]]), fim = () => new Promise((f) => setTimeout(f, 10));
  S.linhas = ['1 250 .\n', '1 250 .\n', '', '2 300', '5 700 .\n', '6 800 fim\n']; S.p['minimapa-seguir'](); await fim();
  assert.deepEqual(S.foi, [250, 700, 800]);
  S.p['minimapa-seguir'](); await fim(); assert.equal(S.foi.length, 3);   // a mesma linha não vale duas vezes
  S.linhas = ['7 x .\n']; S.p['minimapa-seguir'](); await fim(); assert.equal(S.foi.length, 3);
});
test('enquanto a mão leva a agulha, ninguém conta à DLL onde ela está; depois, conta de novo', async () => {
  const S = monta([[]]); await S.passa(); await S.passa(); await S.passa(); assert.deepEqual(await S.passa(), []);
  S.linhas = ['1 10 fim\n']; S.p['minimapa-seguir'](); S.passo(); assert.equal(S.escritos.length, 0);
  await new Promise((f) => setTimeout(f, 5)); assert.equal((await S.passa()).length, 1);
});
test('as cópias entre os mods são iguais', () => {
  const sem = (t) => t.replace(/^(\/\/.*\n)+/, '');
  assert.equal(sem(texto('./achar.h')), sem(texto('../premiere-timeline-suave/achar.h')), 'achar.h: mudou na Timeline suave, copie para cá');
  for (const f of ['achar.h', 'letras.h', 'tempo.h']) assert.equal(texto('./' + f), texto('../premiere-miniatura/' + f), f);
  assert.equal(texto('./clipes.jsx').replaceAll('thresholdMinimapa', 'X'), texto('../premiere-miniatura/clipes.jsx').replaceAll('thresholdMiniatura', 'X'));
});
test('o .jsx é ASCII e não tem escolha encadeada', () => { const t = texto('./clipes.jsx'); assert.doesNotMatch(t, /[^\x00-\x7f]/); assert.doesNotMatch(t.replace(/\/\/.*|"(\\.|[^"\\])*"/g, ''), /\?[^;?]*:[^;?]*\?/); });
