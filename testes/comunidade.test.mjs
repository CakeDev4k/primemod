// node --test testes/comunidade.test.mjs     (não usa o Premiere nem bin/)
// O caminho de quem contribui: criar a pasta do mod e conferir antes de mandar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ler, PASTA } from '../catalogo.mjs';
import { criar, idDe } from '../novo-mod.mjs';
import { conferir, separar, relatorio, maior } from '../conferir.mjs';
const nova = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-comunidade-')); t.after(() => fs.rmSync(d, { recursive: true })); return d; };
const por = (d, f, x) => fs.writeFileSync(path.join(d, f), x);

test('do nome sai o identificador', () => {
  assert.equal(idDe('Régua Mágica 2'), 'premiere-regua-magica-2'); assert.equal(idDe('Premiere zoom!'), 'premiere-zoom'); assert.equal(idDe('  ../../fora '), 'premiere-fora');
});
test('o mod criado já passa na conferência, com e sem script', (t) => {
  const pasta = nova(t);
  const a = criar({ nome: 'Só DLL', autor: 'Ana', resumo: 'Muda uma coisa', pasta }), b = criar({ nome: 'Com script', autor: 'Ana', resumo: 'Muda outra', comScript: true, pasta });
  assert.deepEqual(a.arquivos.sort(), ['mod.cpp', 'mod.json']);
  assert.deepEqual(b.arquivos.sort(), ['agente.js', 'mod.cpp', 'mod.json', 'script.jsx', 'script.test.mjs']);
  for (const { id } of [a, b]) assert.deepEqual(conferir(id, { pasta }).erro, [], id);
  assert.deepEqual(ler(pasta).map((m) => [m.nome, m.comunidade]), [['Com script', true], ['Só DLL', true]]);
  assert.doesNotMatch(fs.readFileSync(path.join(a.pasta, 'mod.cpp'), 'utf8'), /modelo/i);
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  execFileSync(process.execPath, ['--test', path.join(b.pasta, 'script.test.mjs')], { env });
});
test('não passa por cima de um mod, nem aceita nome repetido ou vazio', (t) => {
  const pasta = nova(t), { pasta: d } = criar({ nome: 'Um', autor: 'A', pasta });
  por(d, 'mod.cpp', 'meu trabalho');
  for (const o of [{ nome: 'Um', autor: 'A' }, { nome: '!!!', autor: 'A' }, { nome: 'Dois', autor: '' }]) assert.throws(() => criar({ ...o, pasta }));
  assert.equal(fs.readFileSync(path.join(d, 'mod.cpp'), 'utf8'), 'meu trabalho'); assert.deepEqual(fs.readdirSync(pasta), ['premiere-um']);
});
test('o que reprova', (t) => {
  const pasta = nova(t), { id, pasta: d } = criar({ nome: 'Ruim', autor: 'A', resumo: 'x', comScript: true, pasta });
  const de = (o) => conferir(id, { pasta, ...o }).erro.join('\n');
  assert.equal(de({ antes: { versao: '0.0.9', autor: 'A' } }), '');
  for (const versao of ['0.1.0', '0.2.0']) assert.match(de({ antes: { versao, autor: 'A' } }), /suba a "versao"/);
  assert.match(de({ outros: { vizinho: { 'v.jsx': '$.modRuim = 1;' } } }), /já é do mod vizinho/);
  const tenta = (f, x, msg) => { por(d, f, x); assert.match(de(), msg); fs.rmSync(path.join(d, f)); };
  tenta('pronta.dll', 'MZ', /DLL e EXE/); tenta('outro.jsx', '// ação', /ASCII/); tenta('outro.jsx', 'app.bind("x", f);', /app\.bind/); tenta('nota.md', 'C:\\Users\\ana\\x', /pasta pessoal/);
  fs.mkdirSync(path.join(d, 'sub')); assert.match(de(), /sub: ponha/);
  assert.match(conferir('premiere-nada', { pasta }).erro[0], /não achei/); assert.match(conferir('../fora', { pasta }).erro[0], /não achei/);
});
test('o que quem revisa precisa olhar é apontado, com a linha', (t) => {
  const pasta = nova(t), { id, pasta: d } = criar({ nome: 'Suspeito', autor: 'A', resumo: 'x', pasta });
  por(d, 'agente.js', "// CreateProcess no comentário não conta\nfetch('https://exemplo');\nrequire('child_process');\n");
  const { erro, olhar } = conferir(id, { pasta });
  assert.deepEqual(erro, []); assert.ok(olhar.includes('agente.js:2 fala com a internet') && olhar.includes('agente.js:3 abre outro programa') && !olhar.some((o) => o.startsWith('agente.js:1')));
});
test('o pedido: que mods mudaram, e o que mais veio junto', () => {
  assert.deepEqual(separar(['mods/premiere-a/mod.cpp', 'mods/premiere-a/mod.json', 'mods/_modelo/mod.cpp', 'mods/LEIA.md', 'js/base.js']), { mods: ['premiere-a'], fora: ['mods/_modelo/mod.cpp', 'mods/LEIA.md', 'js/base.js'] });
  assert.match(relatorio([{ id: 'x', erro: ['ruim'], olhar: [] }], ['js/base.js']), /falta corrigir[\s\S]*ruim[\s\S]*js\/base\.js/);
  assert.ok(maior('0.10.0', '0.9.9') && !maior('1.0.0', '1.0.0') && !maior('0.9.0', '1.0.0'));
});
test('a IA de quem contribui recebe o guia, e ele aponta para o que existe', () => {
  const raiz = path.join(PASTA, '..'), le = (f) => fs.readFileSync(path.join(raiz, f), 'utf8'), guia = le('CLAUDE.md');
  assert.match(guia, /Sempre sugira mandar/); assert.match(guia, /espere o sim/);
  for (const f of ['CLAUDE.md', 'CONTRIBUTING.md']) for (const [, l] of le(f).matchAll(/\]\((?!http|\.\.\/\.\.\/)([^)#]+)\)/g)) assert.ok(fs.existsSync(path.join(raiz, l)), f + ': ' + l);
  for (const [, s] of guia.matchAll(/(?:node|pwsh) ([\w-]+\.(?:mjs|ps1))/g)) assert.ok(fs.existsSync(path.join(raiz, s)), s);
  // As regras de quem cuida do projeto ficam só no PC dele; as de quem contribui precisam ir junto.
  assert.match(le('.gitignore'), /^\/CLAUDE\.local\.md$/m); assert.doesNotMatch(le('.gitignore'), /^\/?CLAUDE\.md$/m);
});
test('os mods do projeto passam na mesma conferência', () => { for (const m of ler(PASTA)) assert.deepEqual(conferir(m.id).erro, [], m.id); });
