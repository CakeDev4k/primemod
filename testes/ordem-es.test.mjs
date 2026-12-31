// No ExtendScript, "a || b && c" é lido da esquerda para a direita: (a || b) && c. No resto do mundo é a || (b && c).
// Medido no 14.9 e válido para todos: é do motor, não do Premiere. O engano não dá erro, só muda a resposta, e por isso passou nos testes
// que rodam os .jsx no Node. Aqui, todo "&&" depois de um "||" no mesmo nível precisa de parênteses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const ANDA = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|[A-Za-z_$][\w$]*|\d[\w.]*|\|\||&&|[=!]==?|[<>]=|\s+|[\s\S]/g;
const REGEX = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[gimuy]*/y;
export function enganos(codigo) {
  const r = [], pilha = [];
  let ou = false, antes = '', m;
  ANDA.lastIndex = 0;
  while ((m = ANDA.exec(codigo))) {
    let t = m[0];
    if (/^(\s|\/\/|\/\*)/.test(t)) continue;
    // Uma barra depois de um valor divide; no resto, abre uma expressão regular.
    if (t === '/' && (/^(return|typeof|case|in|of|delete|void|throw)$/.test(antes) || !/^[\w$"')\]]/.test(antes))) { REGEX.lastIndex = m.index; const x = REGEX.exec(codigo); if (x) { t = '"'; ANDA.lastIndex = REGEX.lastIndex; } }
    if ('([{'.includes(t)) { pilha.push(ou); ou = false; }
    else if (')]}'.includes(t)) { ou = t === '}' ? (pilha.pop(), false) : pilha.pop(); }
    else if (/^[;,?:=]$/.test(t) || /^(return|var|case)$/.test(t)) ou = false;
    else if (t === '||') ou = true;
    else if (t === '&&' && ou) r.push(codigo.slice(0, m.index).split('\n').length + ': ' + codigo.slice(Math.max(0, m.index - 70), m.index + 50).replace(/\s+/g, ' '));
    antes = t;
  }
  assert.equal(pilha.length, 0, 'os parênteses não fecharam: a leitura se perdeu');
  return r;
}
const todos = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => /^(node_modules|bin|target|projeto)$/.test(e.name) ? [] : e.isDirectory() ? todos(path.join(d, e.name)) : e.name.endsWith('.jsx') ? [path.join(d, e.name)] : []);

test('acha o engano, e só ele', () => {
  for (const x of ['a || b && c', 'if (!k || f(k) && g) r();', 'a || b || c && d', 'x = /[/|&]/.test(a) || b && c']) assert.equal(enganos(x).length, 1, x);
  for (const x of ['a && b || c', 'a || (b && c)', '(a || b) && c', 'a || b ? c && d : e', 'f(a || b, c && d)', 'x = a || b; y = c && d', '"a || b && c"', '/a||b&&c/.test(x)', 'a / b || c; d && e / f', 'if (a || b) { c && d; }']) assert.deepEqual(enganos(x), [], x);
});
test('nenhum script do Premiere conta com a ordem dos outros', () => {
  const l = todos(raiz);
  assert.ok(l.length > 15);
  assert.deepEqual(l.flatMap((f) => enganos(readFileSync(f, 'utf8')).map((x) => path.relative(raiz, f) + ':' + x)), []);
});
