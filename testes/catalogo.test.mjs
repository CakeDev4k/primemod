// node --test testes/catalogo.test.mjs     (não usa o Premiere nem bin/)
// Um mod novo entra só com a pasta dele, e o agente atende os pedidos de cada um.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ler, erros, gravar, PASTA } from '../catalogo.mjs';
const { criar } = createRequire(import.meta.url)('../js/agente-mods.js');

const base = (o) => ({ nome: 'a', resumo: 'b', autor: 'c', versao: '0.1.0', premiere: {}, bibliotecas: [], opcoes: [], ...o });
const liga = (o) => ({ tipo: 'liga', chave: 'x', nome: 'X', padrao: 'true', ...o });
const de = (o, fonte) => erros('meu-mod', base(o), ['mod.cpp', 'agente.js'], fonte).join('\n');

test('os mods do projeto estão certos, na ordem do painel', () => {
  assert.deepEqual(ler().filter((m) => !m.comunidade).map((m) => m.nome), ['Tema', 'Cor automática', 'Ícones nas faixas', 'Selos do Parent', 'Menus', 'Curvas', 'Expressões', 'Texto animado', 'Puppet', 'Timeline leve', 'Timeline suave', 'Memória leve', 'Arrastar nas faixas', 'Minimapa', 'Miniatura ao passar o mouse', 'J-Cut e L-Cut', 'Gestos do mouse', 'Alinhar e distribuir', 'Inserir na timeline', 'Tocar sem parar', 'Colar arquivos', 'Aninhar como no After', 'Null e camadas de ajuste', 'Duplicar sequência e nest', 'Desfazer nest', 'Raio-X do peso']);
});

test('uma pasta nova aparece sozinha; o modelo, não', () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-catalogo-')), novo = path.join(t, 'premiere-novo');
  fs.mkdirSync(novo); fs.mkdirSync(path.join(t, '_modelo'));
  for (const f of ['mod.json', 'mod.cpp']) fs.copyFileSync(path.join(PASTA, '_modelo', f), path.join(novo, f));
  fs.writeFileSync(path.join(t, 'premiere-novo.dll'), 'abc');
  gravar(t, t);
  const ficha = () => fs.readFileSync(path.join(t, 'premiere-novo.ficha'), 'utf8'), era = ficha();
  assert.equal(era, 'versao=0.1.0\nde=24.0\nate=27.0\nsha256=ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\n');
  fs.writeFileSync(path.join(t, 'premiere-novo.dll'), 'outra'); gravar(t, t, 'premiere-outro'); assert.equal(ficha(), era, 'só quem foi compilado ganha ficha nova');
  const w = {};
  new Function('window', fs.readFileSync(path.join(t, 'catalogo.js'), 'utf8'))(w);
  assert.deepEqual(w.CATALOGO.map((m) => [m.id, m.nome]), [['premiere-novo', 'Meu mod']]);
  assert.equal(fs.readFileSync(path.join(t, 'premiere-novo.padroes'), 'utf8'), 'exemplo=true\n');
  fs.writeFileSync(path.join(novo, 'mod.json'), '{');
  assert.throws(() => ler(t), /premiere-novo: mod\.json/);
  fs.rmSync(t, { recursive: true });
});

test('erro no mod.json é dito pelo nome', () => {
  assert.equal(de({ opcoes: [liga()], premiere: { ate: '27.0' }, agente: ['agente.js'], bibliotecas: ['d2d1'], efeito: 'puppet/PuppetPrime' }), '');
  for (const [o, msg] of [
    [{ nome: '' }, /falta "nome"/], [{ versao: '1' }, /versao/], [{ comunidade: 'sim' }, /comunidade/], [{ extra: 1 }, /desconhecido "extra"/], [{ icone: 'nada' }, /icone/], [{ grupo: 'nada' }, /aparencia, edicao/], [{ premiere: { ate: 'todas' } }, /premiere/], [{ premiere: undefined }, /premiere/], [{ premiere: { firme: 1 } }, /premiere/],
    [{ bibliotecas: ['gdi32 -o x'] }, /bibliotecas/], [{ agente: ['../x.js'] }, /agente/], [{ agente: ['outro.js'] }, /outro\.js/], [{ efeito: '../x/Y' }, /"efeito"/], [{ efeito: 'puppet/a.b' }, /"efeito"/], [{ efeito: 'puppet/Certo', comunidade: true }, /administrador/], [{ opcoes: undefined }, /opcoes/],
    [{ opcoes: [liga({ padrao: true })] }, /x: "padrao"/], [{ opcoes: [liga(), liga()] }, /repetida/], [{ opcoes: [liga({ tipo: 'toString' })] }, /tipo desconhecido/],
    [{ opcoes: [liga({ padroa: 1 })] }, /"padroa"/], [{ opcoes: [liga({ so: ['y', '1'] })] }, /"so"/], [{ opcoes: [null] }, /opção 1/],
    [{ opcoes: [{ tipo: 'escolha', chave: 'e', nome: 'E', padrao: 'c', valores: [['a', 'A']] }] }, /padrao/],
    [{ opcoes: [{ tipo: 'faixa', chave: 'f', nome: 'F', padrao: '200', min: 0, max: 100, un: '%' }] }, /padrao/],
    [{ opcoes: [{ tipo: 'cor', chave: 'c', nome: 'C', padrao: '' }] }, /padrao/],
  ]) assert.match(de(o), msg);
  assert.match(erros('Meu Mod', base(), ['mod.cpp']).join(), /nome da pasta/);
  assert.match(erros('meu-mod', base(), []).join(), /falta mod\.cpp/);
  const wh = (v) => `// @version         0.1.0\n// ==WindhawkModSettings==\n/*\n- x: ${v}\n*/\n// ==/WindhawkModSettings==\n`;
  assert.equal(de({ opcoes: [liga()] }, wh('true')), '');
  assert.match(de({ opcoes: [liga()] }, wh('false')), /opção x: mod\.json diz "true"/);
  assert.match(de({ versao: '0.2.0' }, wh('true')), /mod\.cpp diz 0\.1\.0/);
});

test('agente: cada pedido vai para o mod dele, e um mod quebrado não leva os outros', async () => {
  const feito = [], ditos = [], abriu = [], pasta = new Map();
  const mods = { a: () => ({ um: async (t) => { feito.push('um ' + t); }, 'um-dois': (t) => { feito.push('um-dois ' + t); } }), ruim: () => { throw new Error('quebrou'); }, igual: () => ({ um: () => feito.push('errado') }), falha: () => ({ falha: async () => { throw new Error('não deu'); } }) };
  const ligados = new Set(['a', 'ruim', 'igual', 'mudo']);
  const A = criar({ catalogo: [{ id: 'sem' }, ...['ruim', 'mudo', 'a', 'igual', 'falha'].map((id) => ({ id, agente: ['agente.js'] }))], kit: (m) => m.id, avisa: (t) => ditos.push(t),
    carregar: async (id) => { abriu.push(id); if (mods[id]) A.mod(id, mods[id]); },
    disco: { nomes: () => [...pasta.keys()], idade: (f) => pasta.get(f).idade || 0, texto: (f) => pasta.get(f).t, apagar: (f) => pasta.delete(f) } });
  const por = (f, t, idade) => pasta.set(f, { t, idade }), iniciar = () => A.iniciar((id) => ligados.has(id));
  await iniciar(); await iniciar();
  assert.deepEqual(abriu, ['ruim', 'mudo', 'a', 'igual'], 'desligado não entra; quem falhou não é tentado de novo');
  assert.deepEqual(ditos, ['ruim: quebrou', 'mudo: agente.js não chamou Agente.mod', 'igual: o pedido "um" já é de outro mod']);
  por('um-7-1', 'x'); por('um-dois-7-2', 'y'); por('um-8-3', 'de outro Premiere'); por('um-8-4', 'velho', 130000); por('falha-7-5', ''); por('sem-dono-7-6', ''); por('anotação.txt', '');
  await A.atender('7', iniciar);
  assert.deepEqual(feito, ['um x', 'um-dois y']);
  assert.deepEqual([...pasta.keys()], ['um-8-3', 'falha-7-5', 'sem-dono-7-6', 'anotação.txt'], 'pedido velho sai, pedido sem dono espera');
  ligados.add('falha'); por('um-7-7', 'z');
  await A.atender('7', iniciar);
  assert.equal(ditos.at(-1), 'falha: não deu'); assert.equal(feito.at(-1), 'um z', 'o erro de um pedido não segura o seguinte');
  assert.deepEqual([...pasta.keys()], ['um-8-3', 'sem-dono-7-6', 'anotação.txt']);
});
