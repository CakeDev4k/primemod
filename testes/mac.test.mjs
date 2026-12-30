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
const require = createRequire(import.meta.url), raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const texto = (f) => fs.readFileSync(path.join(raiz, f), 'utf8'), Falso = require('./parenting-falso.js');
const scripts = (f) => [...texto(f).matchAll(/src="\.\/([^"]+)"/g)].map((m) => m[1]);
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
test.after(() => setTimeout(() => process.exit(), 50)); // o gravador é um laço sem fim
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods mac ')), CASA = '/Users/João da Silva';
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

// Uma página da extensão num processo que se diz Mac, sem variáveis do Windows. Os caminhos do Mac caem dentro de tmp.
function pagina(html, extra = {}) {
  const real = (f) => (String(f).startsWith('/') ? path.join(tmp, String(f)) : (() => { throw new Error('caminho que não é do Mac: ' + f); })());
  const disco = { mkdirSync: (f, o) => fs.mkdirSync(real(f), o), writeFileSync: (f, t) => fs.writeFileSync(real(f), t), readFileSync: (f, c) => fs.readFileSync(real(f), c) };
  const ouvintes = {}, erros = [], S = extra.S;
  const w = { console, setTimeout, setInterval, clearTimeout, process: { platform: 'darwin', env: {}, pid: 9 }, addEventListener() {},
    require: (n) => { if (n === 'fs') return disco; if (n === 'path') return path.posix; if (n === 'os') return { homedir: () => CASA }; if (n === 'timers') return require('timers'); throw new Error('não há ' + n + ' no Mac'); },
    CustomEvent: class {}, ...extra.w };
  w.window = w;
  w.__adobe_cep__ = { addEventListener: (t, f) => (ouvintes[t] = ouvintes[t] || []).push(f), dispatchEvent: (e) => setTimeout(() => (ouvintes[e.type] || []).forEach((f) => f(e)), 1), getHostEnvironment: () => '{"appVersion":"27.0.1","appId":"PPRO"}', getSystemPath: () => 'file:///Users/x/ext',
    evalScript: (s, f) => { const m = /thresholdMods\.(\w+)\((.*)\)$/s.exec(s); S.host(m[1], m[2] ? JSON.parse(m[2]) : {}).then((r) => f(JSON.stringify(r)), (e) => f(JSON.stringify({ ok: false, erro: e.message }))); } };
  const c = vm.createContext(w);
  for (const f of scripts(html)) {
    if (f.startsWith('bin/')) { if (f.endsWith('catalogo.js')) w.CATALOGO = [{ id: 'premiere-curvas' }]; continue; }
    try { vm.runInContext(texto(f), c, { filename: f }); } catch (e) { erros.push(f + ': ' + e.message); }
  }
  return { w, erros };
}

test('no Mac o agente abre sem nada do Windows, e o Parenting liga, acompanha e solta', async () => {
  const S = Falso({ host: texto('jsx/host.jsx'), motor: texto('uxp/parenting/main.js') });
  S.novo('pai', 1, 0, 90); S.novo('filho', 2, 0, 90); S.anima('pai', 0, [[0, [0.2, 0.5]], [60, [0.7, 0.4]]]);
  // O gravador de verdade, com a pasta do Mac: o "file:/" dele cai no mesmo tmp.
  const real = (f) => path.join(tmp, decodeURIComponent(f.replace('file:', '')));
  new Function('require', texto('uxp/parenting/main.js'))((n) => ({ premierepro: S.ppro, os: { homedir: () => CASA }, fs: { readFile: (f) => fs.promises.readFile(real(f), 'utf8'), writeFile: (f, t) => fs.promises.writeFile(real(f), t) } }[n]));
  const { w, erros } = pagina('agente.html', { S });
  assert.deepEqual(erros, []);
  assert.equal(w.Mods.CATALOGO.length, 0);
  const g = w.Gravador;
  assert.equal((await g.pede('oi', {}, 8000)).versao, JSON.parse(texto('uxp/parenting/manifest.json')).version);
  assert.ok(fs.existsSync(path.join(tmp, CASA, 'Library/Application Support/ThresholdMods/parenting/pedido.json')));
  const s = w.Seguidor.criar({ host: S.host, pede: g.pede, espera: g.dormir, avisa() {} });
  await s.ligar('SEQ-1', ['filho'], 'pai');
  const um = S.efeitos('filho');
  assert.equal(um.length, 1);
  // Sem o motor nativo: o movimento entra, e nenhum keyframe leva alça. A precisão sem motor é a de parenting.test.mjs.
  assert.ok(um[0].p[1].k.length >= 2 && um[0].p[1].k.every((k) => k[2] === undefined));
  assert.ok(!S.pedidos.includes('parArma'));
  await s.soltar('SEQ-1', 'filho');
  assert.equal(S.efeitos('filho').length, 0);
});

test('sem o gravador, o recado do Mac fala do arquivo do Mac', async () => {
  const { w } = pagina('agente.html', { S: { host: async () => ({ ok: true }) } });
  const s = w.Seguidor.criar({ host: async () => ({}), pede: async () => { throw new Error('mudo'); }, espera, avisa() {} });
  await s.preparar();
  assert.match(s.estado().falta, /gravador\.ccx/);
});

test('o pacote do Mac leva tudo que as páginas abrem, e nada do Windows', () => {
  const s = spawnSync('pwsh', ['-NoProfile', '-File', path.join(raiz, 'montar-mac.ps1'), '-Saida', path.join(tmp, 'sai')], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr);
  const p = path.join(tmp, 'sai', 'com.threshold.modspremiere'), tem = fs.readdirSync(p, { recursive: true }).map((f) => f.replace(/\\/g, '/'));
  for (const h of ['index.html', 'agente.html', 'vinculos.html', 'ferramentas.html']) for (const f of scripts(h)) if (!f.startsWith('bin/')) assert.ok(tem.includes(f), h + ' pede ' + f);
  assert.ok(tem.includes('gravador.ccx'));
  // O painel Parenting existe só no pacote do Mac.
  const ids = (x) => [...x.matchAll(/<Extension Id="com\.threshold\.modspremiere\.(\w+)"/g)].map((k) => k[1]).sort(), la = fs.readFileSync(path.join(p, 'CSXS/manifest.xml'), 'utf8');
  assert.deepEqual(ids(texto('CSXS/manifest.xml')), ['agente', 'agente', 'ferramentas', 'ferramentas', 'panel', 'panel']);
  assert.deepEqual(ids(la), ['agente', 'agente', 'ferramentas', 'ferramentas', 'panel', 'panel', 'vinculos', 'vinculos']);
  assert.match(la, /vinculos\.html[\s\S]*PrimeMod: Parenting/);
  assert.deepEqual(tem.filter((f) => /\.(dll|exe|ps1|cmd|bat|sha256)$/.test(f)), []);
  assert.ok(!fs.readFileSync(path.join(tmp, 'sai', 'PrimeMod-Parenting-mac.zip')).includes('modspremiere\\'));
});
