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
import { peloAgente } from '../trocar.mjs';
const require = createRequire(import.meta.url), raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const espera = (ms) => new Promise((f) => setTimeout(f, ms));

async function agente(reg, instalado) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-agente-')), pedidos = path.join(tmp, 'ThresholdMods', 'pedidos'), scripts = [], ditos = [], ordem = [];
  let aviso = null;
  const w = { console: { log: (t) => ditos.push(t) }, process: { env: { LOCALAPPDATA: tmp } }, setTimeout, setInterval: () => 0, URL,
    require: (n) => (n === 'fs' ? { ...fs, watch: (p, f) => { aviso = f; return { close: () => ordem.push('vigia fechada') }; } } : n === 'net' ? { connect: () => ({ setEncoding() {}, on() {}, destroy() { ordem.push('cano fechado'); } }) } : require(n)) };
  w.window = w; w.location = { reload: () => ordem.push('recarregou') };
  const ctx = vm.createContext(w), roda = (f) => vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx, { filename: f });
  w.CATALOGO = ler();
  if (instalado) {
    const I = w.Instalados = require('../js/instalados.js'), m = w.CATALOGO.find((c) => c.id === instalado), d = path.join(raiz, 'mods', instalado);
    I.ferramentas = { fs, path, crypto: require('crypto') };
    m.pasta = path.join(tmp, instalado); m.arquivos = {}; fs.mkdirSync(m.pasta);
    for (const f of fs.readdirSync(d)) if (/\.jsx?$/.test(f)) { const b = fs.readFileSync(path.join(d, f)); fs.writeFileSync(path.join(m.pasta, f), b); m.arquivos[f] = I.sha(I.ferramentas.crypto, b); }
  }
  w.document = { createElement: () => ({}), body: { append: (s) => { if (s.textContent) return vm.runInContext(s.textContent, ctx); try { roda(s.src); s.onload(); } catch (e) { s.onerror(e); } } } };
  const cep = { getSystemPath: () => 'file:///' + encodeURI(raiz.replace(/\\/g, '/')), evalScript: (s, f) => { scripts.push(s); setTimeout(() => f(/\.estado\(/.test(s) ? '{"ok":true,"ids":[],"nome":"Nested Sequence 01","clipe":"olho.png"}' : '{"ok":true}'), 1); } };
  w.Base = { cep, host: async (n) => { scripts.push('host ' + n); return { seq: 's', clipes: [{ id: 'a' }], filhos: [{ id: 'a' }] }; } };
  w.Vivo = { ligados: () => [], soltar: async (s, ids) => { scripts.push('soltar ' + ids); }, grafico() {}, pedido() {}, olha() {} };
  w.Gravador = { dormir: espera };
  w.Sistema = { ler: async () => reg, gravar: async (m) => { for (const k in m) reg[k] = Object.assign(reg[k] || {}, m[k]); return true; }, primeiraVez: async () => false, verQuedas: async () => { ordem.push('quedas'); }, carregar: async () => { ordem.push('carregar'); return 0; }, pid: () => '7' };
  for (const f of ['js/mods.js', 'js/agente-mods.js', 'js/agente.js']) roda(f);
  for (let i = 0; i < 100 && !aviso; i++) await espera(10);
  assert.ok(aviso, 'o agente não terminou de abrir: ' + ditos);
  let n = 0;
  return { tmp, avisa: () => aviso(), scripts, ditos, ordem, pedidos, dados: path.dirname(pedidos), fim: () => fs.rmSync(tmp, { recursive: true }),
    async pede(nome, t = '') { scripts.length = 0; fs.writeFileSync(path.join(pedidos, ['acordar', 'recarregar'].includes(nome) ? nome : `${nome}-7-${++n}`), t); aviso(); await espera(250); } };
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

test('mod instalado: os scripts vêm da pasta dele, e um trocado não roda', async () => {
  const a = await agente(on(DUP), DUP);
  await a.pede('duplicar');
  assert.equal(a.scripts.length, 1);
  assert.ok(a.scripts[0].includes(JSON.stringify(path.join(a.tmp, DUP, 'duplicar-sequencia.jsx'))), a.scripts[0]);
  fs.appendFileSync(path.join(a.tmp, DUP, 'duplicar-sequencia.jsx'), ' ');
  await a.pede('duplicar');
  assert.deepEqual(a.scripts.filter((s) => /evalFile/.test(s)), []);
  assert.match(a.ditos.at(-1) || '', /trocado/);
  a.fim();
});

test('trocar um mod: a página escondida começa de novo, uma vez só', async () => {
  const a = await agente(on(DUP));
  await a.pede('recarregar');
  assert.deepEqual(a.ordem.slice(-3), ['vigia fechada', 'cano fechado', 'recarregou']);
  assert.deepEqual(fs.readdirSync(a.pedidos), []);
  a.fim();
});

test('trocar liga e desliga pelo agente, e só enxerga o Premiere dele', async () => {
  const reg = { ...on(DUP), [DUP]: { Motor: 'ligado', Pid: '7' } }, a = await agente(reg), v = peloAgente(DUP, a.dados, 3000), bate = setInterval(() => a.avisa(), 40);
  try {
    assert.deepEqual(await v.ler(), { ['Config\\' + DUP]: { Ligado: '1' }, [DUP]: { Motor: 'ligado' } });
    await v.gravar('Config\\' + DUP, 'Ligado', '0'); assert.equal(reg['Config\\' + DUP].Ligado, '0');
    reg[DUP].Pid = '8'; assert.equal((await v.ler())[DUP].Motor, '');
    await assert.rejects(peloAgente('premiere-nada', a.dados, 300).ler(), /não respondeu/);
    assert.equal(reg['Config\\premiere-nada'], undefined);
    assert.deepEqual(fs.readdirSync(a.pedidos), []);
  } finally { clearInterval(bate); a.fim(); }
});
