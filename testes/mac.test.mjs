// node --test testes/mac.test.mjs     (um Mac de mentira: nada aqui prova o Premiere de Mac)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ler } from '../catalogo.mjs';
import { abre, EFEITOS, gerar, MODS, SO_WINDOWS } from '../mac/gerar.mjs';
const require = createRequire(import.meta.url), raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const texto = (f) => fs.readFileSync(path.join(raiz, f), 'utf8'), Falso = require('./parenting-falso.js'), M = require('./mac-falso.js'), { casos, preparar } = require('./mac-casos.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods mac ')), PASTA = path.join(tmp, 'com.threshold.modspremiere');
gerar(PASTA);
const novo = preparar(PASTA);
test.after(() => { novo.fechar(); setTimeout(() => process.exit(), 50); }); // o gravador é um laço sem fim
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

for (const [nome, f] of casos) test(nome, () => f(novo));

test('todo mod está de um lado: tem botão no Mac, ou é só do Windows', () => {
  assert.deepEqual([...Object.keys(MODS), ...SO_WINDOWS].sort(), ler().map((m) => m.id).sort());
  const do_painel = [...texto('mac/painel.js').matchAll(/(?:opcoes|doMod)\('([a-z-]+)'/g)].map((m) => 'premiere-' + m[1]);
  for (const id of do_painel) assert.ok(MODS[id], id);
});

test('Parenting: o painel liga, o filho acompanha, e o painel solta, com o gravador de verdade na pasta do Mac', async () => {
  const S = Falso({ host: texto('jsx/host.jsx'), motor: texto('uxp/parenting/main.js') }), CASA = '/Users/João da Silva';
  S.novo('pai', 1, 0, 90); S.novo('filho', 2, 0, 90); S.anima('pai', 0, [[0, [0.2, 0.5]], [60, [0.7, 0.4]]]);
  const x = novo({ S, avalia: (t) => { const m = /thresholdMods\.(\w+)\((.*)\)$/s.exec(t); return m ? S.host(m[1], m[2] ? JSON.parse(m[2]) : {}).then((r) => JSON.stringify(r), (e) => JSON.stringify({ ok: false, erro: e.message })) : 'EvalScript error.'; } });
  assert.deepEqual(x.erros, []);
  // O gravador acha a pasta dele por conta própria, como no Mac; aqui ela cai na casa de mentira.
  const real = (f) => { const c = decodeURIComponent(f.replace('file:', '')); assert.ok(c.startsWith(CASA + '/Library/Application Support/ThresholdMods/parenting/'), c); return path.join(x.casa, c.slice(CASA.length)); };
  new Function('require', texto('uxp/parenting/main.js'))((n) => ({ premierepro: S.ppro, os: { homedir: () => CASA }, fs: { readFile: (f) => fs.promises.readFile(real(f), 'utf8'), writeFile: (f, t) => fs.promises.writeFile(real(f), t) } }[n]));
  let estado = null; const pede = x.p.Elo.chamar((e) => { estado = e; });
  for (let i = 0; i < 100 && !(await pede('estado')).pronto; i++) await M.dormir(100);
  assert.equal(estado && estado.falta, '');
  assert.equal((await x.w.Gravador.pede('oi', {}, 8000)).versao, JSON.parse(texto('uxp/parenting/manifest.json')).version);
  await pede('ligar', { seq: 'SEQ-1', filhos: ['filho'], pai: 'pai' });
  const um = S.efeitos('filho'); assert.equal(um.length, 1);
  // Sem o motor: o movimento entra, e nenhum keyframe leva alça. A precisão sem motor é a de parenting.test.mjs.
  assert.ok(um[0].p[1].k.length >= 2 && um[0].p[1].k.every((k) => k[2] === undefined)); assert.ok(!S.pedidos.includes('parArma'));
  assert.equal(JSON.stringify((await pede('estado')).linhas.map((l) => [l.f, l.p])), '[["filho","pai"]]');
  await pede('soltar', { seq: 'SEQ-1', f: 'filho' }); assert.equal(S.efeitos('filho').length, 0);
});

test('nada do que vai no pacote usa o que o motor do Premiere 2020 não tem (Chromium 74, Node 12)', () => {
  // Os testes do GitHub abrem tudo num Node 12 de verdade; aqui, o que mais escapa.
  const NAO = /\?\.(?!\d)|\?\?|\.at\(|replaceAll|structuredClone|Object\.hasOwn|allSettled|\bfs\.rm(Sync)?\(|[|&]{2}=|\.findLast|\btoSorted\b/, html = ['painel.html', 'agente.html'].flatMap(abre);
  for (const f of new Set(html)) if (f.endsWith('.js') && f !== 'mac/catalogo.js') {
    const t = fs.readFileSync(path.join(PASTA, f), 'utf8').replace(/^\s*\/\/.*$/gm, ''), m = NAO.exec(t.replace(/'(?:[^'\\\n]|\\.)*'/g, "''"));
    assert.equal(m && m[0], null, f); new vm.Script(t, { filename: f });
  }
  const css = texto('mac/painel.css').replace(/\/\*[\s\S]*?\*\//g, ''); assert.ok(!/inset|aspect-ratio|gradient|:is\(|:where\(/.test(css));
  for (const r of css.match(/[^{}]+\{[^}]*\}/g)) assert.ok(!/display: (inline-)?flex/.test(r) || !/\bgap:/.test(r), r);
});

test('os .jsx são ES3 e só ASCII', () => {
  for (const f of ['mac/mac.jsx', 'jsx/ferramentas.jsx', 'jsx/host.jsx', ...Object.entries(MODS).flatMap(([id, l]) => l.map((n) => 'mods/' + id + '/' + n))]) {
    const t = texto(f), limpo = t.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
    assert.ok(!/[^\x00-\x7f]/.test(t), f + ': não é ASCII'); assert.ok(!/=>|\b(let|const|class)\s|`|\.\.\.[a-z[]/.test(limpo), f + ': não é ES3');
  }
});

test('o pacote do Mac leva tudo que as páginas abrem, e nada do Windows', () => {
  const sai = path.join(tmp, 'sai'), s = spawnSync('pwsh', ['-NoProfile', '-File', path.join(raiz, 'montar-mac.ps1'), '-Saida', sai, '-Efeitos', path.join(tmp, 'nada')], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr); assert.match(s.stdout, /Sem o efeito PuppetPrime/);
  const p = path.join(sai, 'com.threshold.modspremiere'), tem = fs.readdirSync(p, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(p, path.join(f.parentPath || f.path, f.name)).replace(/\\/g, '/')).sort();
  for (const h of ['painel.html', 'agente.html']) for (const f of abre(h)) assert.ok(tem.includes(f), h + ' pede ' + f);
  for (const [id, l] of Object.entries(MODS)) for (const f of l) assert.ok(tem.includes('mods/' + id + '/' + f));
  assert.ok(tem.includes('gravador.ccx') && tem.includes('AVISOS.md') && tem.includes('LICENCA'));
  assert.deepEqual(tem.filter((f) => /\.(dll|exe|ps1|cmd|bat|sha256|cpp|h|mjs|aex)$|^bin\/|painel\.js$/.test(f) && f !== 'mac/painel.js'), []);
  // O mesmo manifesto, com as páginas daqui.
  const la = fs.readFileSync(path.join(p, 'CSXS/manifest.xml'), 'utf8'), paginas = (x) => [...x.matchAll(/<MainPath>\.\/([^<]+)</g)].map((k) => k[1]);
  assert.deepEqual(paginas(la), ['mac/painel.html', 'mac/agente.html']); for (const f of paginas(la)) assert.ok(tem.includes(f));
  // E sem a janela de queda, que fala das DLLs dos mods.
  assert.ok(!/queda/.test(la)); const bloco = /\s*<!-- So abre quando[\s\S]*?<\/Extension>/, linha = /\s*<Extension Id="com\.threshold\.modspremiere\.queda" Version="[^"]+" \/>/;
  assert.equal(la.replace(/<MainPath>[^<]+/g, '').replace(/\r/g, ''), texto('CSXS/manifest.xml').replace(bloco, '').replace(linha, '').replace(/<MainPath>[^<]+/g, '').replace(/\r/g, ''));
  assert.ok(!fs.readFileSync(path.join(sai, 'PrimeMod-painel-mac.zip')).includes('modspremiere\\'));
  for (const f of tem) if (!/\.ccx$/.test(f)) assert.ok(!/[A-Z]:[\\/]Users[\\/]/.test(fs.readFileSync(path.join(p, f), 'utf8')), f);
});

// O que o osascript faz de verdade, com o Finder de verdade: só na máquina de Mac do GitHub, porque mexe na tela e na área de transferência.
test('Mac de verdade: lê o que o Finder copiou, e uma imagem', { skip: process.platform !== 'darwin' || !process.env.CI }, async () => {
  const { ler: colado } = require('../mac/copiados.js'), { execFile, execFileSync } = await import('node:child_process'), osa = (...l) => execFileSync('/usr/bin/osascript', l.flatMap((x) => ['-e', x])), js = (t) => execFileSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', "ObjC.import('AppKit'); var p = $.NSPasteboard.generalPasteboard; p.clearContents; " + t]);
  const d = fs.realpathSync(fs.mkdtempSync(path.join(process.env.RUNNER_TEMP, 'copiar '))), nomes = ['Balão de fala.png', 'c.txt', 'é o 2.txt'], temp = path.join(d, 'colado.png'), alias = (f) => `(POSIX file ${JSON.stringify(f)} as alias)`;
  for (const n of nomes) fs.writeFileSync(path.join(d, n), 'x');
  osa('tell application "Finder"', 'activate', 'open ' + alias(d), 'delay 2', 'select {' + nomes.map((n) => alias(path.join(d, n))).join(', ') + '}', 'delay 1', 'end tell', 'tell application "System Events" to keystroke "c" using command down', 'delay 1');
  assert.deepEqual((await colado(execFile, temp)).normalize().split('\n').sort(), ['arquivos', ...nomes.map((n) => path.join(d, n).normalize())].sort());
  js("var r = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, 8, 6, 8, 4, true, false, 'NSCalibratedRGBColorSpace', 0, 0); p.setDataForType(r.TIFFRepresentation, 'public.tiff');");
  assert.equal(await colado(execFile, temp), 'imagem\n' + temp); const png = fs.readFileSync(temp);
  assert.equal(png.subarray(1, 4).toString(), 'PNG'); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [8, 6]);
  js("p.setStringForType('só texto', 'public.utf8-plain-text');"); assert.equal(await colado(execFile, temp), '');
});
