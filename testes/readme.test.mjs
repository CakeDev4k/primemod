// node --test testes/readme.test.mjs     Todo mod do painel aparece no README, e todo GIF citado existe.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { GIFS } from '../docs/gifs/gerar.mjs';
import { ler } from '../catalogo.mjs';
import { escolha, IDIOMAS, montar } from '../docs/idiomas/gerar.mjs';
const E = createRequire(import.meta.url)('../js/explica.js'), raiz = new URL('../', import.meta.url), texto = fs.readFileSync(new URL('README.md', raiz), 'utf8');

test('cada GIF tem cena, arquivo e lugar no README', () => {
  for (const [nome, [origem, id]] of Object.entries(GIFS)) {
    assert.ok(E[origem][id], id);
    assert.ok(texto.includes(`docs/gifs/${nome}.gif`), nome + ' fora do README');
    assert.equal(fs.readFileSync(new URL(`docs/gifs/${nome}.gif`, raiz)).subarray(0, 6).toString(), 'GIF89a', nome);
  }
  for (const [, f] of texto.matchAll(/(?:src="|\]\()(?!http)([^")]+)/g)) assert.ok(fs.existsSync(new URL(f, raiz)), f);
});
test('nenhum mod do projeto fica sem GIF', () => {
  for (const m of ler().filter((m) => !m.comunidade)) assert.ok(Object.values(GIFS).some(([, id]) => id.split('/')[0] === m.id), m.id);
});
test('os READMEs nos outros idiomas acompanham este', () => {
  assert.ok(texto.includes(escolha('pt', '')), 'falta a escolha de idioma no topo');
  for (const l of IDIOMAS) {
    const pasta = new URL('docs/idiomas/', raiz), feito = fs.readFileSync(new URL(`README.${l}.md`, pasta), 'utf8').replace(/\r/g, '');
    assert.ok(feito === montar(l), `README.${l}.md ficou para trás: rode node docs/idiomas/gerar.mjs`);
    for (const [, f] of feito.matchAll(/(?:src="|href="|\]\()(?!http)([^")]+)/g)) assert.ok(fs.existsSync(new URL(f, pasta)), `${l}: ${f}`);
  }
});
