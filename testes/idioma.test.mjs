// O tradutor, e uma varredura: todo texto que chega à pessoa tem inglês e espanhol.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { ler, errosDosIdiomas, LINGUAS } from '../catalogo.mjs';
const exige = createRequire(import.meta.url), I = exige('../js/idioma.js'), RAIZ = fileURLToPath(new URL('..', import.meta.url)), APP = path.join(RAIZ, '..', 'primemod-app');
const mods = ler(); const TEXTOS = Object.fromEntries(LINGUAS.map((l) => [l, exige('../js/textos/' + l + '.js')[l]])); I.por(TEXTOS); for (const m of mods) I.por(m.idiomas);
// O que só o painel do Mac diz fica com ele: js/textos tem de ser igual ao do app.
const DO_MAC = exige('../mac/textos.js'); I.por(DO_MAC);

test('traduz inteiro, com vão, em frases emendadas, e deixa o que não conhece', () => {
  I.usar('en');
  assert.equal(I.t('Ajustes'), 'Settings'); assert.equal(I.t('3 de 9 ligados'), '3 of 9 on'); assert.equal(I.t('foto 1.png'), 'foto 1.png');
  assert.equal(I.t('Não funciona no Premiere 26.2.0. Testado do 25.0 até o 27.0'), 'Does not work in Premiere 26.2.0. Tested from 25.0 to 27.0');
  assert.equal(I.t('Feche o Premiere e tente de novo. Nada foi mudado.'), 'Close Premiere and try again. Nothing was changed.');
  assert.equal(I.t('Remover Curvas?'), 'Remove Curves?');
  assert.equal(I.t('"Texto" não tem Movimento'), '"Texto" has no Motion', 'nome de clipe fica como está');
  assert.equal(I.t('Ajustes', 'es'), 'Ajustes'); I.usar('es'); assert.equal(I.t('Remover Curvas?'), '¿Quitar Curvas?');
  I.usar('pt'); assert.equal(I.t('Ajustes'), 'Ajustes'); I.usar('xx'); assert.equal(I.qual(), 'pt');
  assert.deepEqual(['pt_BR', 'pt-PT', 'es_ES', 'en_US', 'de_DE', '', undefined].map(I.de), ['pt', 'pt', 'es', 'en', 'de', 'en', 'en']);
  assert.equal(I.de('sv_SE'), 'en'); assert.match(I.t('Feche o Premiere e tente de novo. Nada foi mudado', 'ja'), /。/);
});
test('cada idioma tem todos os textos, com os mesmos vãos', () => {
  assert.deepEqual(errosDosIdiomas({ comunidade: true }, TEXTOS), []);
  assert.deepEqual(errosDosIdiomas({ comunidade: true }, { en: { 'a {}': 'b' }, xx: {} }).length, 2);
  for (const l of LINGUAS) { assert.deepEqual(Object.keys(TEXTOS[l]), Object.keys(TEXTOS.en), l); for (const m of mods) if (!m.comunidade) assert.deepEqual(Object.keys(m.idiomas[l]), Object.keys(m.idiomas.en), m.id + ' ' + l); }
  assert.match(errosDosIdiomas({ nome: 'A', resumo: 'B', opcoes: [] }, { en: { A: 'a' } })[0], /en: falta "B"/);
});
test('todo mod do projeto tem idiomas.json', () => { for (const m of mods) if (!m.comunidade) assert.ok(m.idiomas, m.id); });

// Um pedaço de texto do código está coberto se é, inteiro, parte de alguma chave: frase montada aos pedaços vira uma chave com {}.
const chaves = I.tudo('en').map((x) => x[0]), coberto = (s) => { const x = s.replace(/\$\{[^}]*\}/g, '{}').split(/\{\}|\n|\\n|\. /).map((p) => p.trim().replace(/\.$/, '')).filter((p) => /[a-zà-ú]{3}/i.test(p)); return x.every((p) => chaves.some((k) => k.includes(p))); };
const literais = (t) => [...t.replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`/g)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(["'])/g, '$1'));
const frase = (s) => /[A-ZÀ-Úa-zà-ú]{2,} [a-zà-ú]/.test(s) && /[ãõçáéíóúâêô]|\b(não|de|do|da|que|para|um|uma|com|em|os|as|clipe|clipes|sem|no|na)\b/i.test(s) && !/[<>;={}]|=>|\\\\|:\/\/|\.(js|exe|dll|ps1)\b/.test(s.replace(/\$\{[^}]*\}/g, ''));
// Fora: o que só vai para o console, o que o agente troca pela versão com acento, a caixa do Windows em lib.rs e a senha do Mac em mac.rs, que já trazem os três, e o que só o teste vê.
const NAO_VAI = /^"?\s?(já é de outro|ícones|cor|solo|selos|quedas|instalados|expressoes|agente\.js|o pedido|não abriu|Adobe|a janela não abriu|sem https|precisa de internet|o menu de cores)/;
function falta(arquivos) { const r = []; for (const f of arquivos) for (const s of literais(fs.readFileSync(f, 'utf8'))) if (frase(s) && !/^#|^A\\t|^E\\t/.test(s) && !NAO_VAI.test(s) && !/^(Abra uma sequencia|Escolha um clipe (so|de video)|O Premiere nao|O clipe nao|A janela do PrimeMod não|La ventana|O PrimeMod quer mudar|PrimeMod quiere|Não conheço este pedido)/.test(s) && !coberto(s)) r.push(path.basename(path.dirname(f)) + '/' + path.basename(f) + ': ' + s.slice(0, 160)); return r; }
const em = (d, re, fora = /\.test\.|^idioma\.js/) => fs.readdirSync(d).filter((f) => re.test(f) && !fora.test(f)).map((f) => path.join(d, f));

test('o painel, o agente e as animações', () => assert.deepEqual(falta([...em(path.join(RAIZ, 'js'), /\.js$/), ...em(path.join(RAIZ, 'js', 'demo'), /\.js$/), ...em(path.join(RAIZ, 'jsx'), /\.jsx$/)]), []));
test('o painel do Mac', () => { assert.deepEqual(Object.keys(DO_MAC), LINGUAS); assert.deepEqual(errosDosIdiomas({ comunidade: true }, DO_MAC), []); assert.deepEqual(falta(em(path.join(RAIZ, 'mac'), /\.jsx?$/, /^textos\.js/)), []); });
test('os scripts de cada mod', () => { assert.deepEqual(mods.filter((m) => !m.comunidade).flatMap((m) => falta(em(path.join(RAIZ, 'mods', m.id), /\.jsx?$/))), []); });
test('o app', { skip: !fs.existsSync(APP) }, () => {
  // O que só o app diz fica nele: textos-app.js não é cópia de nada daqui.
  const so = path.join(APP, 'src', 'textos-app.js'); if (fs.existsSync(so)) { const x = exige(so); assert.deepEqual(errosDosIdiomas({ comunidade: true }, x), []); assert.deepEqual(Object.keys(x), LINGUAS); chaves.push(...Object.keys(x.en)); }
  assert.deepEqual(falta([...em(path.join(APP, 'src'), /\.js$/, /^(idioma|textos-app)\.js/), ...['lib', 'nucleo', 'lista', 'troca', 'efeito', 'origem', 'parceiro', 'premiere', 'mac'].map((f) => path.join(APP, 'src-tauri', 'src', f + '.rs'))]), []);
  for (const f of ['idioma.js', 'parceiros.js', ...LINGUAS.map((l) => 'textos/' + l + '.js')]) assert.equal(fs.readFileSync(path.join(APP, 'src', f), 'utf8'), fs.readFileSync(path.join(RAIZ, 'js', f), 'utf8'), 'copie js/' + f + ' para o app');
});
