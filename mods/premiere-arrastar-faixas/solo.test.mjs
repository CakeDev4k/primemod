// node --test mods/premiere-arrastar-faixas/solo.test.mjs     O agente e o script do solo, com um Premiere de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), ler = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

function monta(casa = fs.mkdtempSync(path.join(os.tmpdir(), 'solo-')), ...outro) {
  const dados = path.join(casa, 'ThresholdMods'); fs.mkdirSync(dados, { recursive: true });
  const seq = (id, mudas) => { const v = mudas.slice(); return { sequenceID: id, v, videoTracks: Object.assign(v.map((_, i) => ({ isMuted: () => !!v[i], setMute: (m) => { if (!P.surda) v[i] = m; } })), { numTracks: v.length }) }; };
  const P = { surda: false, lidas: 0, app: { project: { activeSequence: null } }, seq, ditos: [], agora: 1e6 };
  const jsx = vm.createContext({ $: {}, app: P.app }); vm.runInContext(ler('./solo.jsx'), jsx);
  let bate, faz;
  const A = { pid: () => '7', escrever: (f, t) => fs.writeFileSync(path.join(dados, f), t), parenting: outro.length ? outro[0] : { estado: () => ({ seq: (P.app.project.activeSequence || {}).sequenceID || '' }) },
    script: () => async (nome, d) => { P.lidas++; const r = JSON.parse(vm.runInContext(`$.thresholdSolo.${nome}(${JSON.stringify(d || {})})`, jsx)); if (!r.ok) throw new Error(r.erro); return r; } };
  vm.runInNewContext(ler('./agente.js'), { require, process: { env: { LOCALAPPDATA: casa } }, console: { log: (t) => P.ditos.push(t) }, Date: { now: () => P.agora }, setInterval: (f) => { bate = f; }, Agente: { mod: (id, f) => { faz = f(A); } } });
  P.casa = casa; P.pede = (t) => faz['solo-video'](t).catch((e) => P.ditos.push(e.message)); P.diz = () => fs.readFileSync(path.join(dados, 'solo-video-7.txt'), 'utf8');
  P.passa = async (ms) => { P.agora += ms; bate(); await new Promise((f) => setTimeout(f, 20)); };
  P.abre = (s) => (P.app.project.activeSequence = s);
  return P;
}

// A DLL: muda os olhos à vista (de cima para baixo, da faixa ate para baixo) e só depois avisa.
const cima = (s) => s.v.slice().reverse().join('');
function dll(P, s, ate = s.v.length) {
  let n = 0;
  return (faz, agora) => { const ini = ate - agora.length, eram = s.v.slice(ini, ate).reverse().join(''); [...agora].reverse().forEach((c, i) => { s.v[ini + i] = +c; }); return P.pede(`${++n} ${faz} ${eram} ${agora}`); };
}
const diz = (P) => P.diz().split(' ').slice(0, 3).join(' ');

test('solo com tudo à vista: guarda como estava, soma, tira e devolve', async () => {
  const P = monta(), s = P.abre(P.seq('a', [0, 1, 0, 0])), D = dll(P, s);
  await D('liga', '1011'); assert.equal(cima(s), '1011'); assert.equal(diz(P), '1 1 1');
  await P.passa(1000); assert.equal(diz(P), '1 1 1');
  await D('muda', '1010'); assert.equal(diz(P), '1 2 2');
  await D('muda', '1110'); assert.equal(diz(P), '1 3 1');
  await D('sai', '1110'); assert.equal(diz(P), '0 4 0'); assert.deepEqual(s.v, [0, 1, 0, 0]);
  assert.deepEqual(P.ditos, []);
});
test('faixas fora da tela também somem, e voltam como estavam', async () => {
  for (const [ate, agora] of [[8, '101'], [6, '011'], [3, '110']]) {
    const antes = [0, 0, 1, 0, 0, 0, 1, 0], P = monta(), s = P.abre(P.seq('a', antes)), D = dll(P, s, ate);
    await D('liga', agora); assert.equal(s.v.filter((m) => !m).length, 1, String(ate)); assert.equal(s.v[ate - 1 - agora.indexOf('0')], 0);
    await D('sai', agora); assert.deepEqual(s.v, antes, String(ate));
  }
});
test('clique que o Premiere não aceitou é acertado, e a tela não fica preta', async () => {
  const P = monta(), s = P.abre(P.seq('a', [0, 0, 1]));
  await P.pede('1 liga 100 101'); assert.deepEqual(s.v, [1, 0, 1]);
  await P.pede('2 muda 101 001'); assert.deepEqual(s.v, [1, 0, 0]);
  s.v.fill(1); await P.passa(1000); assert.deepEqual(s.v, [1, 1, 1]);
  await P.passa(4000); assert.deepEqual(s.v, [0, 0, 1]); assert.equal(diz(P), '0 2 0');
});
test('cada sequência tem o seu solo, e ele sobrevive a fechar o Premiere', async () => {
  const P = monta(), a = P.abre(P.seq('a', [0, 0, 1])); await dll(P, a)('liga', '110'); const daA = P.diz().split(' ')[3];
  const b = P.abre(P.seq('b', [0, 0])); await P.passa(1000); assert.equal(diz(P), '0 1 0'); assert.notEqual(P.diz().split(' ')[3], daA); assert.deepEqual(b.v, [0, 0]);
  const Q = monta(P.casa), a2 = Q.abre(Q.seq('a', a.v)); await Q.passa(1000); assert.equal(diz(Q), '1 0 1');
  await Q.pede('1 sai 110 110'); assert.deepEqual(a2.v, [0, 0, 1]);
});
test('tudo religado à mão, pedido desfeito, texto estranho e um Premiere que não obedece', async () => {
  const P = monta(), s = P.abre(P.seq('a', [0, 1])); await P.pede('1 liga 10 10'); s.v[0] = s.v[1] = 0; await P.passa(1000); assert.equal(diz(P), '0 1 0'); assert.deepEqual(s.v, [0, 0]);
  await P.pede('3 nada 00 00'); assert.equal(diz(P), '0 3 0'); await P.pede('acende'); assert.deepEqual(s.v, [0, 0]); assert.deepEqual(P.ditos, []);
  P.surda = true; await P.pede('4 liga 00 10'); assert.match(P.ditos.join(), /V2/); assert.equal(diz(P), '0 4 0');
  P.app.project.activeSequence = null; await P.pede('5 liga 00 10'); assert.match(P.ditos.join(), /Abra uma/);
});
test('sem o Parenting (Premiere 2024) ninguém diz qual é a sequência: o solo continua', async () => {
  for (const parenting of [undefined, { estado: () => ({ seq: '' }) }]) {
    const P = monta(undefined, parenting), s = P.abre(P.seq('a', [0, 1, 0])), D = dll(P, s);
    await P.passa(1000); assert.equal(P.diz(), '0 0 0 0'); assert.equal(P.lidas, 0, 'sem solo, não incomoda o Premiere');
    await D('liga', '110'); await P.passa(1000); assert.equal(diz(P), '1 1 1');
    await D('muda', '010'); await P.passa(1000); assert.equal(diz(P), '1 2 2'); assert.equal(cima(s), '010');
    const b = P.abre(P.seq('b', [0, 0])); await P.passa(1000); assert.equal(diz(P), '0 2 0'); assert.deepEqual(b.v, [0, 0]);
    P.abre(s); await P.passa(1000); assert.equal(diz(P), '1 2 2');
    await D('sai', '010'); await P.passa(1000); assert.deepEqual(s.v, [0, 1, 0]); assert.equal(diz(P), '0 3 0');
  }
});
