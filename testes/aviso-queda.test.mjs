// node --test testes/aviso-queda.test.mjs     A janela que avisa que o Premiere caiu dentro de um mod.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), Idioma = require('../js/idioma.js'), Relato = require('../js/relato.js');
class El {
  constructor(tag, classe, texto) { this.tag = tag; this.className = classe || ''; this.t = texto || ''; this.filhos = []; this.at = {}; this.value = ''; }
  append(...x) { this.filhos.push(...x); }
  setAttribute(k, v) { this.at[k] = v; }
  set textContent(v) { this.t = v; }
  get textContent() { return this.t; }
  *todos() { yield this; for (const f of this.filhos) if (f instanceof El) yield* f.todos(); }
}
const QUEDA = { quando: new Date(Date.now() - 60000).toISOString(), premiere: '27.0.1', motor: '0.3.0', onde: 'mod-a.dll', codigo: 'c0000005', culpado: 'mod-a', mods: [{ id: 'mod-a', versao: '1.0' }] };
async function janela({ quedas = [QUEDA], vistos = {}, config = {}, respostas = ['ok'], pc = null } = {}) {
  const corpo = new El('main'), foi = { fechou: 0, mandou: [], marcou: [], recados: [] };
  const w = { console, Date, JSON, Idioma, Relato, Mods: { CATALOGO: [{ id: 'mod-a', nome: 'Curvas', icone: 'curva', idiomas: {} }] }, Icones: { icone: () => new El('svg') }, document: { documentElement: {} }, setTimeout: (f) => f(),
    Base: { t: (s) => s, el: (...a) => new El(...a), $: () => corpo, recado: (t) => foi.recados.push(t), cep: { closeExtension: () => { foi.fechou++; }, getHostEnvironment: () => '{"appUILocale":"pt_BR"}' } },
    Sistema: { quedas: () => quedas, ler: async () => ({ Config: config }), relatos: { vistos: () => vistos, marcar: (k, v) => foi.marcou.push([k, v]), novoId: () => 'n' + ++w.n, pc: async () => pc, mandar: async (r) => { foi.mandou.push(r); return respostas.shift(); } } }, n: 0 };
  vm.runInNewContext(fs.readFileSync(new URL('../js/aviso-queda.js', import.meta.url), 'utf8'), w);
  await new Promise((f) => setTimeout(f, 10));
  const achar = (t) => [...corpo.todos()].find((e) => e.t === t);
  return { foi, achar, corpo, clica: async (t) => { await achar(t).onclick(); } };
}

test('diz qual mod foi, e manda com o que a pessoa contou', async () => {
  const j = await janela(); assert.ok(j.achar('O Premiere caiu por causa de um mod') && j.achar('Curvas'));
  const diz = [...j.corpo.todos()].find((e) => e.tag === 'textarea'); diz.value = 'cortando'; diz.oninput(); assert.match([...j.corpo.todos()].find((e) => e.tag === 'pre').t, /cortando/);
  await j.clica('Relatar o bug');
  assert.deepEqual([j.foi.mandou.length, j.foi.mandou[0].mod, j.foi.mandou[0].message, j.foi.mandou[0].specs], [1, 'mod-a', 'cortando', undefined]);
  assert.deepEqual([j.foi.marcou, j.foi.fechou], [[['queda|' + QUEDA.quando, 'enviado']], 1]);
});
test('sem internet: não fecha nem dá por enviado, e tentar de novo usa o mesmo número', async () => {
  const j = await janela({ respostas: ['erro', 'ok'] }); await j.clica('Relatar o bug'); assert.deepEqual([j.foi.marcou, j.foi.fechou, j.achar('Relatar o bug').disabled], [[], 0, false]);
  await j.clica('Relatar o bug'); assert.equal(j.foi.mandou[0].id, j.foi.mandou[1].id); assert.equal(j.foi.fechou, 1);
});
test('agora não: não manda nada, e o painel não pergunta de novo', async () => { const j = await janela(); await j.clica('Agora não'); assert.deepEqual([j.foi.mandou, j.foi.marcou, j.foi.fechou], [[], [['queda|' + QUEDA.quando, 'dispensado']], 1]); });
test('os dados do PC só vão se a pessoa já os incluiu', async () => { const pc = { cpu: 'x' }, j = await janela({ config: { RelatosPc: '1' }, pc }); await j.clica('Relatar o bug'); assert.deepEqual(j.foi.mandou[0].specs, pc); });
test('com o envio sozinho ligado, só avisa', async () => { const j = await janela({ config: { Relatos: '1' } }); assert.ok(!j.achar('Relatar o bug')); await j.clica('Fechar'); assert.deepEqual([j.foi.mandou, j.foi.marcou, j.foi.fechou], [[], [], 1]); });
test('nada para dizer: fecha sem mostrar', async () => { for (const x of [{ quedas: [] }, { quedas: [{ ...QUEDA, culpado: '' }] }, { vistos: { ['queda|' + QUEDA.quando]: 'enviado' } }]) { const j = await janela(x); assert.equal(j.foi.fechou, 1); assert.equal(j.corpo.filhos.length, 0); } });
