// node --test testes/agente.test.mjs     (não usa o Premiere)
// O agente de verdade com os scripts de verdade dos mods; só o Premiere e o registro são de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ler } from '../catalogo.mjs';
const require = createRequire(import.meta.url), raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const espera = (ms) => new Promise((f) => setTimeout(f, ms));

async function agente(reg) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-agente-')), pedidos = path.join(tmp, 'ThresholdMods', 'pedidos'), scripts = [], ditos = [], ordem = [];
  let aviso = null;
  const w = { console: { log: (t) => ditos.push(t) }, process: { env: { LOCALAPPDATA: tmp } }, setTimeout, setInterval: () => 0, URL,
    require: (n) => (n === 'fs' ? { ...fs, watch: (p, f) => { aviso = f; } } : n === 'net' ? { connect: () => ({ setEncoding() {}, on() {} }) } : require(n)) };
  w.window = w;
  const ctx = vm.createContext(w), roda = (f) => vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx, { filename: f });
  w.CATALOGO = ler();
  w.document = { createElement: () => ({}), body: { append: (s) => { try { roda(s.src); s.onload(); } catch (e) { s.onerror(e); } } } };
  const cep = { getSystemPath: () => 'file:///' + encodeURI(raiz.replace(/\\/g, '/')), evalScript: (s, f) => { scripts.push(s); setTimeout(() => f(/\.estado\(/.test(s) ? '{"ok":true,"ids":[],"nome":"Nested Sequence 01","clipe":"olho.png"}' : '{"ok":true}'), 1); } };
  w.Base = { cep, host: async (n) => { scripts.push('host ' + n); return { seq: 's', clipes: [{ id: 'a' }], filhos: [{ id: 'a' }] }; } };
  w.Vivo = { ligados: () => [], soltar: async (s, ids) => { scripts.push('soltar ' + ids); }, grafico() {}, pedido() {}, olha() {} };
  w.Gravador = { dormir: espera };
  w.Sistema = { ler: async () => reg, primeiraVez: async () => false, verQuedas: async () => { ordem.push('quedas'); }, carregar: async () => { ordem.push('carregar'); return 0; }, pid: () => '7' };
  for (const f of ['js/mods.js', 'js/agente-mods.js', 'js/agente.js']) roda(f);
  for (let i = 0; i < 100 && !aviso; i++) await espera(10);
  assert.ok(aviso, 'o agente não terminou de abrir: ' + ditos);
  let n = 0;
  return { scripts, ditos, ordem, pedidos, dados: path.dirname(pedidos), fim: () => fs.rmSync(tmp, { recursive: true }),
    async pede(nome, t = '') { scripts.length = 0; fs.writeFileSync(path.join(pedidos, nome === 'acordar' ? nome : `${nome}-7-${++n}`), t); aviso(); await espera(250); } };
}
const on = (id, op) => ({ ['Config\\' + id]: { Ligado: '1' }, ...(op && { ['Config\\' + id + '\\Opcoes']: op }) });
const DUP = 'premiere-duplicar-sequencia', AN = 'premiere-aninhar';

test('duplicar: o script certo, com as opções da pessoa e os padrões', async () => {
  const a = await agente(on(DUP, { abrir: 'false' }));
  await a.pede('duplicar');
  assert.equal(a.scripts.length, 1);
  assert.match(a.scripts[0], /^\$\.evalFile\(".*mods\\\\premiere-duplicar-sequencia\\\\duplicar-sequencia\.jsx"\); \$\.thresholdDuplicar\.duplicar\(\{"abrir":false\}\)$/);
  assert.ok(/^[\x00-\x7f]*$/.test(a.scripts[0]), 'caminho com acento vai escapado');
  await a.pede('duplicar-nest');
  assert.match(a.scripts[0], /duplicar-nest\.jsx"\); \$\.thresholdNest\.duplicar\(\{"dentro":true\}\)$/);
  assert.deepEqual([fs.readdirSync(a.pedidos), a.ditos], [[], []]);
  a.fim();
});

test('aninhar e tirar só o Parent: respondem à janela nativa', async () => {
  const a = await agente(on(AN));
  assert.deepEqual(a.ordem.slice(0, 2), ['quedas', 'carregar'], 'a queda é vista antes de os mods entrarem');
  assert.match(a.scripts[0], /^\$\.thresholdAninhar \|\| \$\.evalFile\(.*aninhar\.jsx"\); \$\.thresholdAninhar\.estado/);
  await a.pede('aninhar-abriu', '0\tNested Sequence \t');
  assert.equal(fs.readFileSync(path.join(a.dados, 'aninhar-7.txt'), 'utf8'), 'Nested Sequence 01\tolho.png\t\t');
  await a.pede('aninhar-mover', '1\tNested Sequence \tRosto');
  assert.ok(a.scripts.some((s) => /\.mover\(\{"antes":\[\],"abrir":true,"nome":"Rosto"\}\)$/.test(s)), a.scripts.join('\n'));
  await a.pede('atributos-abriu');
  assert.equal(fs.readFileSync(path.join(a.dados, 'atributos-7.txt'), 'utf8'), '1');
  await a.pede('atributos-tirar');
  assert.deepEqual(a.scripts, ['soltar a']);
  assert.deepEqual([fs.readdirSync(a.pedidos), a.ditos], [[], []]);
  a.fim();
});

test('mod desligado não roda nada; ligado depois, entra sem reabrir', async () => {
  const reg = {}, a = await agente(reg);
  await a.pede('duplicar');
  assert.deepEqual(a.scripts, []);
  Object.assign(reg, on(DUP));
  await a.pede('acordar');
  assert.equal(a.scripts.length, 1, 'e o pedido que esperava é atendido');
  a.fim();
});
