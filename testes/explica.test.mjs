// node --test testes/explica.test.mjs     As animações desenham em qualquer instante, e cada mod e opção tem a sua.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ler } from '../catalogo.mjs';
const E = createRequire(import.meta.url)('../js/explica.js'), aqui = (f) => new URL(f, import.meta.url);
const SEM = ['premiere-pro-theme/brushHook', 'premiere-pro-theme/gdiHook']; // mudam pedaços que variam: desenhar um seria chute

for (const [id, c] of [...Object.entries(E.CENAS), ...Object.entries(E.MODS)]) test(id, () => {
  c.dura.forEach((d, com) => {
    const vistos = new Set();
    for (let t = 0; t <= d + .05; t += 1 / 30) {
      const q = E.quadro(c, t, com); vistos.add(q);
      // "Criar null de controle" é o nome do item no menu; qualquer outro null é conta errada.
      assert.doesNotMatch(q.replaceAll('>Criar null de controle<', '><'), /NaN|undefined|Infinity|null|Gradient/, `${com} ${t}`);
      assert.equal((q.match(/<g[ >]/g) || []).length, (q.match(/<\/g>/g) || []).length);
    }
    if (com || c.dura.length === 1) assert.ok(vistos.size > 8, 'cena parada');
  });
});
test('todo mod do projeto tem animação, e toda opção com dica também', () => {
  for (const m of ler().filter((m) => !m.comunidade)) { assert.ok(E.MODS[m.id], m.id); for (const o of m.opcoes) if (o.dica) assert.equal(!!E.CENAS[m.id + '/' + o.chave], !SEM.includes(m.id + '/' + o.chave), m.id + '/' + o.chave); }
  for (const k of Object.keys(E.CENAS)) if (k.includes('/')) { const [id, ...o] = k.split('/'); assert.ok(ler().find((m) => m.id === id).opcoes.some((x) => x.chave === o.join('/')), k + ' não existe mais'); }
});
test('a cena dos mods é a mesma do app', { skip: !fs.existsSync(aqui('../../primemod-app/src/demo.js')) }, () => {
  const lf = (f) => fs.readFileSync(aqui(f), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(lf('../js/demo/demo.js'), lf('../../primemod-app/src/demo.js'), 'copie src/demo.js e src/img do app para js/demo');
  // Só as que as cenas usam: as da janela de apoio do app não têm por que ir no painel.
  const cena = lf('../js/demo/demo.js'), usadas = fs.readdirSync(aqui('../../primemod-app/src/img')).filter((f) => new RegExp(`['"\`/]${f.replace(/\.\w+$/, '')}['"\`.]`).test(cena));
  assert.deepEqual(fs.readdirSync(aqui('../js/demo/img')).sort(), usadas.sort(), 'as imagens de js/demo/img são as que demo.js usa');
  for (const f of usadas) assert.ok(fs.readFileSync(aqui('../js/demo/img/' + f)).equals(fs.readFileSync(aqui('../../primemod-app/src/img/' + f))), f);
});
