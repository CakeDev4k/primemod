// node --test testes/premiere-junto.test.mjs     (o testar-premiere.mjs, sem Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROVAS, PRECISA, ajeitar, religar, USA, marcas, mudaram, semProva, rodar, passou, doErro, todas } from '../testar-premiere.mjs';
import { noTeste } from './bancada/ponte.mjs';
const bom = { codigo: 0, saida: 'ok     um\nTUDO CERTO\n', ms: 5000 }, mau = { codigo: 0, saida: 'ok     um\nFALHOU dois 3 px\n1 FALHAS\n', ms: 5000 };

test('mostra só o que falhou, avisa quando ficou lento e segue até o fim', async () => {
  const dito = [], tempos = { a: 1000, b: 5000 }, r = { a: bom, b: mau, c: bom };
  const ruins = await todas({ provas: { a: ['a'], b: ['b'], c: ['c'] }, preparar: async () => {}, roda: async ([n]) => r[n], diz: (t) => dito.push(t), tempos });
  assert.deepEqual(ruins, ['b']);
  assert.match(dito[0], /^ok     a .*mais lenta: antes 1\.0 s/); assert.match(dito[1], /^FALHOU b/); assert.equal(dito[2], '    FALHOU dois 3 px\n    1 FALHAS'); assert.match(dito[3], /^ok     c/);
  assert.deepEqual(tempos, { a: 5000, b: 5000, c: 5000 });
});
test('a prova liga e desliga o que precisa, e devolve as escolhas da pessoa', async () => {
  const e = { a: '0', b: '1', c: '1' }, fez = [], reg = (id) => ({ ler: async () => ({ ['Config\\' + id]: { Ligado: e[id] }, [id]: { Motor: e[id] === '1' ? 'ligado' : 'desligado' } }), gravar: async (_, __, v) => { fez.push(id + v); if (id === 'x') throw new Error('não'); e[id] = v; } });
  const volta = await ajeitar({ '1': ['a', 'b'], '0': ['c'] }, reg); assert.deepEqual([e, fez], [{ a: '1', b: '1', c: '0' }, ['a1', 'c0']], 'o que já estava certo não é tocado');
  await volta(); assert.deepEqual(e, { a: '0', b: '1', c: '1' });
  e.x = '0'; await assert.rejects(ajeitar({ '1': ['a', 'x'] }, reg)); assert.equal(e.a, '0', 'falhou no meio: volta o que já mexeu');
  await (await ajeitar(undefined, reg))();
  for (const n of Object.keys(PRECISA)) { assert.ok(PROVAS('x')[n], n); for (const id of Object.values(PRECISA[n]).flat()) assert.ok(fs.existsSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mods', id)), id); }
});
test('um mod no modo seguro é religado antes das provas; o desligado e o ligado ficam como estão', async () => {
  const m = { a: 'ligado', b: 'seguro', c: 'desligado' }, fez = [];
  const reg = (id) => ({ ler: async () => ({ [id]: { Motor: m[id] } }), gravar: async (x, y, v) => { fez.push(id + v); m[id] = v === '1' ? 'ligado' : 'desligado'; } });
  assert.deepEqual([await religar(['a', 'b', 'c'], reg, 1), fez, m.b], [['b'], ['b0', 'b1'], 'ligado']);
});

test('o mouse da pessoa em cima do Premiere: a prova que falhou roda de novo, uma vez, e isso é dito', async () => {
  const corre = async (saidas, vistos) => {
    const dito = []; let n = 0, v = 0, esperou = 0;
    const ruins = await todas({ provas: { a: ['a'] }, preparar: async () => {}, roda: async () => { v += vistos[n] || 0; return saidas[n++]; }, diz: (t) => dito.push(t), tempos: {}, mouse: { visto: () => v, esperar: async () => { esperou++; } } });
    return [ruins.length, n, esperou, dito.join(' / ')];
  };
  let r = await corre([mau, bom], [3, 0]); assert.deepEqual(r.slice(0, 3), [0, 2, 1]); assert.match(r[3], /De novo a: .*mouse.* \/ ok/);
  r = await corre([mau, bom], [0, 0]); assert.deepEqual(r.slice(0, 3), [1, 1, 0], 'sem o mouse, falha é falha');
  r = await corre([bom, bom], [9, 0]); assert.deepEqual(r.slice(0, 3), [0, 1, 0], 'passou mesmo com ele: não repete');
  r = await corre([mau, mau], [1, 1]); assert.deepEqual(r.slice(0, 3), [1, 2, 1], 'só uma vez'); assert.match(r[3], /outra vez.*FALHOU a/);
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
test('--mudou roda só o que a mudança alcança, e nunca confia em DLL velha', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mudou-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const poe = (f, x, h = 1000) => { const p = path.join(d, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, x); fs.utimesSync(p, h, h); };
  poe('nativo/src/a.rs', '1'); poe('js/a.js', '1'); poe('js/demo/d.js', '1'); poe('bin/motor.dll', '1', 2000);
  for (const m of ['a', 'b', 'c']) { poe(`mods/${m}/mod.cpp`, '1'); poe(`mods/${m}/mod.json`, '{}'); poe(`bin/mods/${m}.dll`, '1', 2000); }
  poe('testes/bancada/versao.mjs', ''); poe('testes/bancada/pa.mjs', "import './comum.mjs';"); poe('testes/bancada/pb.mjs', "x('b.ps1')"); poe('testes/bancada/comum.mjs', ''); poe('testes/bancada/b.ps1', '');
  const provas = { versao: ['versao.mjs'], pa: ['pa.mjs'], pb: ['pb.mjs'] }, usa = { versao: [], pa: ['mods/a'], pb: ['mods/b'] }, ve = (v = '27') => marcas(provas, v, d, usa), era = ve(), so = (v) => mudaram(ve(v), era);
  assert.deepEqual(mudaram(era, {}), ['versao', 'pa', 'pb']); assert.deepEqual(so(), ['versao']);
  poe('js/demo/d.js', '2'); poe('mods/c/mod.cpp', '2'); assert.deepEqual(so(), ['versao']); assert.deepEqual(semProva(d, usa), ['c']);
  poe('mods/a/x.jsx', '2'); assert.deepEqual(so(), ['versao', 'pa']); fs.rmSync(path.join(d, 'mods/a/x.jsx'));
  poe('testes/bancada/comum.mjs', '2'); assert.deepEqual(so(), ['versao', 'pa']); poe('testes/bancada/comum.mjs', '');
  poe('testes/bancada/b.ps1', '2'); assert.deepEqual(so(), ['versao', 'pb']); poe('testes/bancada/b.ps1', '');
  assert.deepEqual(so('28'), ['versao', 'pa', 'pb']);
  poe('mods/b/mod.cpp', '1', 3000); assert.equal(ve().pb, ''); assert.deepEqual(mudaram(ve(), ve()), ['versao', 'pb']); poe('mods/b/mod.cpp', '1');
  poe('js/a.js', '2'); assert.deepEqual(so(), ['versao', 'pa', 'pb']);
});
test('toda prova diz o que usa, e o que ela diz existe', () => {
  const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.deepEqual(Object.keys(USA).sort(), Object.keys(PROVAS('x')).sort());
  for (const x of Object.values(USA).flat()) assert.ok(fs.existsSync(path.join(raiz, x)), x);
});
