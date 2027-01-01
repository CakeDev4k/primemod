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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-agente-')), pedidos = path.join(tmp, 'ThresholdMods', 'pedidos'), scripts = [], ditos = [], ordem = [], relogios = [], canos = [];
  let aviso = null;
  const w = { console: { log: (t) => ditos.push(t) }, process: { env: { LOCALAPPDATA: tmp } }, setTimeout: (f, ms) => { const t = setTimeout(f, ms === 6000 || ms === 5000 || (reg.rapido && ms === 60000) ? 60 : ms); return ms === 60000 ? t.unref() : t; }, clearTimeout, setInterval: (f) => { relogios.push(f); return 0; }, URL,
    require: (n) => (n === 'fs' ? { ...fs, watch: (p, f) => { aviso = f; return { close: () => ordem.push('vigia fechada') }; } } : n === 'net' ? { connect: () => { const c = { ouve: {}, escrito: [], setEncoding() {}, on(e, g) { c.ouve[e] = g; }, write(t) { c.escrito.push(t); }, destroy() { ordem.push('cano fechado'); if (c.ouve.close) c.ouve.close(); } }; canos.push(c); return c; } } : require(n)) };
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
  const cep = { getHostEnvironment: () => JSON.stringify({ appVersion: '27.0.1', appUILocale: reg.local || 'pt_BR' }), getSystemPath: () => 'file:///' + encodeURI(raiz.replace(/\\/g, '/')), requestOpenExtension: (i) => ordem.push('abre ' + i), evalScript: (s, f) => { scripts.push(s); setTimeout(() => f(/\.estado\(/.test(s) ? '{"ok":true,"ids":[],"nome":"Nested Sequence 01","clipe":"olho.png"}' : '{"ok":true}'), 1); } };
  w.Base = { cep, host: async (n) => { scripts.push('host ' + n); return { seq: 's', clipes: [{ id: 'a' }], filhos: [{ id: 'a' }] }; } };
  w.Vivo = { ligados: () => [], soltar: async (s, ids) => { scripts.push('soltar ' + ids); }, grafico() {}, pedido() {}, olha() {}, ritmo(p) { this.pulso = p; } };
  w.Gravador = { dormir: espera };
  w.Sistema = { ler: async () => reg, gravar: async (m) => { for (const k in m) reg[k] = Object.assign(reg[k] || {}, m[k]); return true; }, primeiraVez: async () => false, verQuedas: async () => { ordem.push('quedas'); return reg.quedas || []; }, quedas: () => reg.quedas || [], relatos: { vistos: () => reg.vistos || {} }, avisos: { buscar: async () => { ordem.push('avisos'); } }, atualizacao: { procurar: () => { ordem.push('procurar'); } }, novidades: reg.novidades, carregar: async () => { ordem.push('carregar'); return 0; }, pid: () => '7' };
  for (const f of ['js/idioma.js', ...fs.readdirSync(path.join(raiz, 'js/textos')).map((f) => 'js/textos/' + f), 'js/mods.js', 'js/quedas.js', 'js/relato.js', 'js/avisos.js', 'js/pulso.js', 'js/agente-mods.js', 'js/agente.js']) roda(f);
  for (let i = 0; i < 100 && !aviso; i++) await espera(10);
  assert.ok(aviso, 'o agente não terminou de abrir: ' + ditos);
  let n = 0;
  return { tmp, janela: w, relogios, canos, avisa: () => aviso(), scripts, ditos, ordem, pedidos, dados: path.dirname(pedidos), fim: () => fs.rmSync(tmp, { recursive: true }),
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

test('versão nova: um aviso do próprio Premiere, e nunca o mesmo de novo', async () => {
  const estado = { anunciado: '', dispensado: '', quando: 0 }, N = { buscar: async () => ({ mods: { [DUP]: { versao: '99.0.0', textos: {} } } }), estado: () => estado, anotar: (m) => !!Object.assign(estado, m) };
  const fala = (a) => a.scripts.filter((s) => s.startsWith('app.setSDKEventMessage')), vai = async (o) => { const a = await agente({ rapido: true, novidades: N, local: 'en_US', ...on(DUP), ...o }, DUP); await espera(200); const r = fala(a); a.fim(); return r; };
  assert.deepEqual(await vai({ Config: { AvisarNovas: '0' } }), [], 'a pessoa não quer'); assert.equal(estado.anunciado, '');
  const l = await vai(); assert.equal(l.length, 1); assert.match(l[0], /new version of the .+ mod\. It installs when you close Premiere", "info"\)$/); assert.equal(estado.anunciado, DUP + ' 99.0.0');
  assert.deepEqual(await vai(), [], 'na abertura seguinte fica quieto');
  Object.assign(estado, { anunciado: '', quando: 0 }); assert.match((await vai({ Config: { Atualizar: '0' } }))[0], /Open the PrimeMod app to update/);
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

test('caiu duas vezes seguidas ao abrir: os mods não entram nesta vez, e a pessoa fica sabendo', async () => {
  const q = (min) => ({ quando: new Date(Date.now() - min * 60000).toISOString(), mods: [{ id: DUP }], culpado: '', vida: 30 }), a = await agente({ ...on(DUP), quedas: [q(1), q(3)] });
  assert.deepEqual(a.ordem, ['quedas', 'avisos'], 'o conserto que vem de longe também vale para quem não consegue abrir'); assert.match(a.scripts.join(), /setSDKEventMessage\("O Premiere caiu duas vezes seguidas/); a.fim();
});
test('caiu dentro de um mod: abre a janela que avisa, uma vez; sem saber de quem foi, ou já respondida, não abre', async () => {
  const q = (culpado) => ({ quando: new Date(Date.now() - 60000).toISOString(), mods: [{ id: DUP }], culpado, vida: 900 }), JANELA = 'abre com.threshold.modspremiere.queda';
  const abriu = async (reg) => { const a = await agente({ ...on(DUP), ...reg }); await espera(150); a.fim(); return a.ordem.filter((x) => x === JANELA).length; };
  assert.equal(await abriu({ quedas: [q(DUP)] }), 1); assert.equal(await abriu({ quedas: [q('')] }), 0); assert.equal(await abriu({ quedas: [q('mod-de-outro')] }), 0); assert.equal(await abriu({}), 0);
  const x = q(DUP); assert.equal(await abriu({ quedas: [x], vistos: { ['queda|' + x.quando]: 'dispensado' } }), 0);
  assert.match(fs.readFileSync(path.join(raiz, 'CSXS/manifest.xml'), 'utf8'), /<Extension Id="com\.threshold\.modspremiere\.queda">[\s\S]*<MainPath>\.\/queda\.html</);
});
test('desligou o mod: os relógios dele param, e voltam ao ligar', async () => {
  const { criar } = require('../js/agente-mods.js'), pulso = require('../js/pulso.js').criar({ pergunta: async () => ({}), depois: (f, ms) => setTimeout(f, Math.min(ms, 5)).unref() }); let vezes = 0, lento = null, liga = true;
  const X = criar({ pulso, catalogo: [{ id: 'm', agente: ['a.js'] }], kit: () => ({}), disco: { nomes: () => [] }, avisa: () => {}, carregar: async () => X.mod('m', (A) => { A.relogio(5, async () => { vezes++; if (lento) await lento; }); return {}; }) });
  await X.iniciar(() => liga); await espera(60); assert.ok(vezes > 2, String(vezes));
  liga = false; await X.iniciar(() => liga); await espera(10); const n = vezes; await espera(40); assert.equal(vezes, n);
  liga = true; await X.iniciar(() => liga); await espera(40); assert.ok(vezes > n);
  let abre; lento = new Promise((f) => { abre = f; }); await espera(20); const m = vezes; await espera(40); assert.equal(vezes, m, 'um passo lento não se junta ao seguinte'); abre();
});
test('um pedido que nunca termina não cala os outros, e quem esperou na fila não é jogado fora', async () => {
  const { criar } = require('../js/agente-mods.js'), arqs = new Map(), feitos = [], ditos = [];
  const X = criar({ catalogo: [{ id: 'm', agente: ['a.js'] }], kit: () => ({}), prazo: 40, avisa: (t) => ditos.push(t), carregar: async () => X.mod('m', () => ({ preso: () => new Promise(() => {}), bom: (t, idade) => { feitos.push([t, idade]); } })),
    disco: { nomes: () => [...arqs.keys()], idade: (f) => { if (!arqs.has(f)) throw new Error('x'); return arqs.get(f); }, texto: (f) => f, apagar: (f) => arqs.delete(f) } });
  await X.iniciar(() => true); arqs.set('preso-7-1', 10); arqs.set('bom-7-2', 20); arqs.set('bom-7-3', 16000); arqs.set('bom-8-4', 50);
  const p = X.atender('7', async () => {}); arqs.set('bom-7-5', 5); X.anotar(); arqs.set('bom-7-2', 17000); await p;
  assert.deepEqual(feitos, [['bom-7-2', 17000]], 'o de antes de o agente abrir sai'); assert.match(ditos[0], /preso: demorou/);
  arqs.set('bom-7-5', 18000); await X.atender('7', async () => {}); assert.equal(feitos.length, 2); assert.deepEqual([...arqs.keys()], ['bom-8-4'], 'o do outro Premiere fica para ele');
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

test('desligado à distância: o script do mod nem entra, até a pessoa insistir ou o aviso cair', async () => {
  const { versao } = ler().find((m) => m.id === DUP);
  for (const libera of [(r) => { r['Config\\' + DUP].MesmoBarrado = versao; }, (r) => { r[DUP].Barrado = ''; }, (r) => { r[DUP].Barrado = `,${versao},28.0,`; }]) {
    const reg = { ...on(DUP), [DUP]: { Barrado: `,${versao},,` } }, a = await agente(reg);
    assert.ok(a.ordem.includes('avisos') && !a.ordem.includes('procurar'), 'o aviso é logo ao abrir; versão nova espera o projeto');
    await a.pede('duplicar'); assert.deepEqual(a.scripts, []);
    libera(reg); await a.pede('acordar'); assert.equal(a.scripts.length, 1);
    a.fim();
  }
  const b = await agente({ rapido: true }); await espera(150); assert.ok(b.ordem.includes('procurar')); b.fim();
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
  // No CEP os relógios da página velha não param: ela não pode tomar o cano da nova.
  const n = a.canos.length; for (const f of a.relogios) f(); await espera(20); assert.equal(a.canos.length, n, 'a página velha se ligou de novo');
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

test('o que sai dentro do Premiere segue o idioma dele, e as DLLs ficam sabendo qual é', async () => {
  const reg = { local: 'es_ES', Config: { Idioma: 'en' }, ['Config\\' + DUP]: { Ligado: '1' } }, a = await agente(reg);  // o painel em inglês não muda nada aqui
  assert.equal(reg.Motor.Idioma, 'es_ES');
  assert.equal(a.janela.Idioma.qual(), 'es'); assert.equal(a.janela.Idioma.t('Selecione um nest na timeline'), 'Selecciona un anidamiento en la línea de tiempo');
  a.fim();
});

test('uma resposta que se perde não cala os pedidos seguintes do gráfico', async () => {
  const a = await agente(on('premiere-curvas')), c = a.canos.at(-1); let vez = 0;
  a.janela.Base.host = (n) => (n !== 'grafico' ? Promise.resolve({}) : vez++ ? Promise.resolve({ texto: 'D\tok' }) : new Promise(() => {}));
  c.ouve.data('L\nN\n'); await espera(200);
  assert.deepEqual(c.escrito, ['A\tO Premiere não respondeu\n.\n', 'D\tok\n.\n']);
  a.fim();
});
