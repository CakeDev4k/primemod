// O painel e o agente rodam no navegador que vem com o Premiere. O do 2020 é o Chromium 74 com Node 12.3: um "??" num arquivo derruba o arquivo
// inteiro, sem aviso nenhum na tela. Aqui se lê cada arquivo do pacote palavra por palavra e se recusa o que esse motor não conhece.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const RAIZ = path.join(import.meta.dirname, '..');
const anda = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? anda(path.join(d, e.name)) : [path.join(d, e.name)]));
const js = ['js', 'mods', 'mac'].filter((d) => fs.existsSync(path.join(RAIZ, d))).flatMap((d) => anda(path.join(RAIZ, d))).filter((f) => f.endsWith('.js'));
const css = ['styles', 'mac'].filter((d) => fs.existsSync(path.join(RAIZ, d))).flatMap((d) => anda(path.join(RAIZ, d))).filter((f) => f.endsWith('.css'));

// O leitor de JavaScript que vem dentro do Node, para não depender de nada instalado.
const LEITOR = `const a=require('internal/deps/acorn/acorn/dist/acorn'),fs=require('fs'),r=[];
const METODO=new Set(['at','replaceAll','allSettled','any','findLast','findLastIndex','hasOwn','groupBy','toSorted','toReversed','replaceChildren','randomUUID','rmSync','rm','cp','cpSync']);
for(const f of JSON.parse(fs.readFileSync(0,'utf8'))){const t=fs.readFileSync(f,'utf8');let antes='';try{for(const k of a.tokenizer(t,{ecmaVersion:2022,locations:true,allowHashBang:true})){
const n=k.type.label,v=k.value,onde=f+':'+k.loc.start.line;
if(n==='?.'||n==='??'||n==='#'||n==='privateId'||(n==='_='&&/^(\\?\\?|\\|\\||&&)=$/.test(v)))r.push(onde+' '+(v||n));
if(n==='num'&&t.slice(k.start,k.end).includes('_'))r.push(onde+' numero com _');
if(antes==='.'&&n==='name'&&METODO.has(v)&&t[k.end]==='(')r.push(onde+' .'+v+'()');
if(n==='string'&&/^(node:|(fs|timers|stream|dns)\\/promises$)/.test(v))r.push(onde+' '+v);
if(n==='name'&&(v==='structuredClone'||v==='AbortController'||v==='WeakRef'))r.push(onde+' '+v);antes=n;}}catch(e){r.push(f+' '+e.message);}}
process.stdout.write(JSON.stringify(r));`;
const le = (l) => { const r = spawnSync(process.execPath, ['--expose-internals', '-e', LEITOR], { input: JSON.stringify(l), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).map((x) => x.replace(RAIZ + path.sep, '')); };

test('nenhum arquivo do painel usa o que o motor do Premiere 2020 não entende', () => { assert.ok(js.length > 40); assert.deepEqual(le(js), []); });
test('e o leitor acha o que procura', () => {
  const f = path.join(fs.mkdtempSync(path.join(process.env.TEMP || '/tmp', 'js2020-')), 'a.js');
  fs.writeFileSync(f, 'a ?? b;\na?.b;\nc ||= 1;\nd.at(-1);\nx = "a ?? b?.c"; // a ?? b\ny = /a??b/; q ? .5 : 1;\nfs.rm(p);\nrequire("node:fs");\n');
  assert.deepEqual(le([f]).map((x) => /:(\d+) (.*)$/.exec(x).slice(1).join(' ')), ['1 ??', '2 ?.', '3 ||=', '4 .at()', '7 .rm()', '8 node:fs']); fs.rmSync(path.dirname(f), { recursive: true });
});
test('nem o estilo depende do que ele não desenha', () => {
  // gap só vale em grid; aspect-ratio só onde o desenho já tem a própria proporção (viewBox).
  const r = []; for (const f of css) for (const m of fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/[^-]\bgap:/.test(' ' + m[2]) && !/display: *(inline-)?grid/.test(m[2])) r.push(path.basename(f) + ' ' + m[1].trim() + ' gap');
    if (/\binset:|clamp\(|\bmin\(|\bmax\(|color-mix|\d[sdl]?v[hw]?dvh/.test(m[2]) || /:is\(|:where\(|:has\(/.test(m[1])) r.push(path.basename(f) + ' ' + m[1].trim());
    if (/aspect-ratio/.test(m[2]) && !/svg/.test(m[1])) r.push(path.basename(f) + ' ' + m[1].trim() + ' aspect-ratio');
  }
  assert.deepEqual(r, []);
});
