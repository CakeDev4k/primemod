// node --test testes/motor.test.mjs   (depois de build.ps1; leva uns 40 s por causa da trava de 20 s)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const M = createRequire(import.meta.url)('../js/mods.js');
const pasta = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const comp = 'C:\\Program Files\\Windhawk\\Compiler';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-motor-'));
const exe = path.join(tmp, 'Adobe Premiere Pr0.exe');
const CH = 'HKCU\\Software\\ThresholdModsHospedeiro', R = CH + '\\Software\\ThresholdMods';
const TEMA = 'premiere-pro-theme', LEVE = 'premiere-timeline-leve', DUP = 'premiere-duplicar-sequencia', NOVO = 'premiere-novo';
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
const grava = (k, n, v) => execFileSync('reg', ['add', `${R}\\${k}`, '/v', n, '/t', 'REG_SZ', '/d', v, '/f'], { stdio: 'ignore' });
const le = (k, n) => { const r = spawnSync('reg', ['query', R, '/s'], { encoding: 'utf8' }); return (M.lerReg(r.stdout, 'ThresholdModsHospedeiro\\Software\\ThresholdMods')[k] || {})[n]; };
async function ate(k, n, v, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { if (le(k, n) === v) return; await espera(120); } assert.equal(le(k, n), v, `${k}\\${n}`); }
// Um Premiere de verdade aberto segura a trava dos mods: a cópia testada usa outro nome.
const bin = path.join(tmp, 'bin');
fs.mkdirSync(path.join(bin, 'mods'), { recursive: true }); // cpSync derruba o Node com "Extensões" no caminho
for (const f of fs.readdirSync(path.join(pasta, 'bin', 'mods'))) fs.copyFileSync(path.join(pasta, 'bin', 'mods', f), path.join(bin, 'mods', f));
for (const f of ['motor.dll', 'carregar.exe']) fs.copyFileSync(path.join(pasta, 'bin', f), path.join(bin, f));
{
  // Com o nome de verdade, o Windhawk instalado neste PC entraria junto.
  const f = path.join(bin, 'carregar.exe'), b = fs.readFileSync(f);
  let i = -1, n = 0;
  while ((i = b.indexOf('Adobe Premiere Pro.exe', i + 1)) >= 0) { b.write('Adobe Premiere Pr0.exe', i); n++; }
  assert.ok(n, 'nome não achado no carregador');
  // Ele roda fora do hospedeiro: sem isto gravaria no registro de verdade.
  for (i = -1, n = 0; (i = b.indexOf('Software\\ThresholdMods', i + 1)) >= 0;) { b.write('Software\\ThresholdModT', i); n++; }
  assert.ok(n, 'registro não achado no carregador');
  fs.writeFileSync(f, b);
}
for (const id of [TEMA, LEVE]) {
  const f = path.join(bin, 'mods', id + '.dll'), b = fs.readFileSync(f), de = Buffer.from('Local\\ThresholdMods-', 'utf16le');
  const i = b.indexOf(de);
  assert.ok(i > 0);
  Buffer.from('Local\\TesteDeMods0-', 'utf16le').copy(b, i);
  fs.writeFileSync(f, b);
}
{
  // Um mod feito só com a pasta copiada do modelo.
  const m = path.join(tmp, 'mods', NOVO);
  fs.mkdirSync(m, { recursive: true });
  for (const f of ['mod.json', 'mod.cpp']) fs.copyFileSync(path.join(pasta, 'mods', '_modelo', f), path.join(m, f));
  const s = spawnSync('pwsh', ['-NoProfile', '-File', path.join(pasta, 'build.ps1'), '-PastaMods', path.dirname(m), '-Saida', bin, '-So', NOVO], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr);
}
const env = { ...process.env, LOCALAPPDATA: tmp };
let h, saida = '';
async function abrir() {
  h = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  saida = '';
  h.stdout.on('data', (d) => { saida += d; });
  await new Promise((f) => h.stdout.once('data', f));
  const r = spawnSync(path.join(bin, 'carregar.exe'), [String(h.pid)], { env });
  assert.equal(r.status, 0, 'carregar saiu com ' + r.status);
}
const vivo = () => assert.equal(h.exitCode, null, 'o hospedeiro caiu');
const log = () => fs.readFileSync(path.join(tmp, 'ThresholdMods', 'log.txt'), 'utf8');

test.before(() => {
  spawnSync('reg', ['delete', CH, '/f']);
  const op = { cwd: comp, stdio: 'inherit' };
  const kits = 'C:\\Program Files (x86)\\Windows Kits\\10\\bin';
  const rc = fs.readdirSync(kits).map((v) => path.join(kits, v, 'x64', 'rc.exe')).filter((f) => fs.existsSync(f)).pop();
  execFileSync(rc, ['/nologo', '/fo', path.join(tmp, 'v.res'), path.join(pasta, 'testes', 'hospedeiro.rc')], op);
  execFileSync(path.join(comp, 'bin', 'clang++.exe'), ['-DUNICODE', '-target', 'x86_64-w64-mingw32', '-static', path.join(pasta, 'testes', 'hospedeiro.cpp'), path.join(tmp, 'v.res'), '-o', exe, '-lgdi32', '-ladvapi32', '-luser32'], op);
  grava('Motor', 'Pasta', bin);
  grava('Motor', 'Detalhes', '1');
  grava(`Config\\${TEMA}`, 'Ligado', '1');
  grava(`Config\\${LEVE}`, 'Ligado', '1');
  grava(`Config\\${DUP}`, 'Ligado', '1');
  grava(`Config\\${NOVO}`, 'Ligado', '1');
  const dic = path.join(tmp, 'Dictionaries', 'pt_BR');
  fs.mkdirSync(dic, { recursive: true });
  fs.writeFileSync(path.join(dic, 'zdictionary_PPRO_pt_BR.dat'), '"$$$/Premiere/Menu/5145/TimelinePanelMenu/RevealSequenceInProject=Reveal Sequence in Project"\r\n"$$$/Premiere/Menu/5500/Nest=Nest..."\r\n');
});
test.after(() => { h && h.kill(); for (const c of [CH, 'HKCU\\Software\\ThresholdModT']) spawnSync('reg', ['delete', c, '/f']); });

test('entra, liga, troca opção, desliga e religa sem reiniciar', async () => {
  await abrir();
  await ate(TEMA, 'Motor', 'ligado');
  await ate(LEVE, 'Motor', 'ligado');
  await ate(NOVO, 'Motor', 'ligado');
  assert.match(log(), /modelo: exemplo ligado/, 'o padrão do mod.json chegou ao mod novo');
  grava(`Config\\${NOVO}\\Opcoes`, 'exemplo', 'false');
  for (const t = Date.now(); !/modelo: exemplo desligado/.test(log()) && Date.now() - t < 4000;) await espera(100);
  assert.match(log(), /modelo: exemplo desligado/, 'e a escolha da pessoa também');
  assert.equal(le(TEMA, 'Premiere'), '27.0.1');
  assert.equal(spawnSync(path.join(bin, 'carregar.exe'), [String(h.pid)], { env }).status, 0, 'chamar de novo não faz nada');
  grava(`Config\\${TEMA}\\Opcoes`, 'palette', 'custom');
  grava(`Config\\${TEMA}\\Opcoes`, 'customTheme.base', '#zz');
  const t = Date.now();
  while (!/custom theme: /.test(log()) && Date.now() - t < 4000) await espera(100);
  assert.match(log(), /custom theme: /, 'a opção chegou ao mod');
  for (let i = 0; i < 4; i++) {
    grava(`Config\\${TEMA}`, 'Ligado', '0');
    grava(`Config\\${LEVE}`, 'Ligado', '0');
    await ate(TEMA, 'Motor', 'desligado');
    await ate(LEVE, 'Motor', 'desligado');
    vivo();
    grava(`Config\\${TEMA}`, 'Ligado', '1');
    grava(`Config\\${LEVE}`, 'Ligado', '1');
    await ate(TEMA, 'Motor', 'ligado');
    await ate(LEVE, 'Motor', 'ligado');
    vivo();
  }
});

async function menu(devolve, item) {
  saida = '';
  h.stdin.write(`${devolve} ${item}\n`);
  const t = Date.now();
  while (!/menu \d+/.test(saida) && Date.now() - t < 4000) await espera(50);
  await espera(150);
  return saida.replace(/\r/g, '').trim().split('\n');
}

test('menu da timeline: item novo no lugar certo e o resto igual', async () => {
  await ate(DUP, 'Motor', 'ligado');
  const pedidos = () => { try { return fs.readdirSync(path.join(tmp, 'ThresholdMods', 'pedidos')); } catch { return []; } };
  const m = await menu(1, 4);
  assert.match(m[0], /^itens 7 quinto Duplicar sequ/);
  assert.equal(m[1], 'menu 0 sobra 6');
  assert.equal(pedidos().length, 1);
  assert.match(pedidos()[0], new RegExp(`^duplicar-${h.pid}-`));
  assert.equal((await menu(1, 2)).at(-1), 'menu 102 sobra 6');
  assert.deepEqual((await menu(0, 5)).slice(1), ['menu 1 sobra 6', 'comando 104']);
  assert.equal((await menu(0, 4)).length, 2, 'o nosso item não vira comando');
  assert.equal(pedidos().length, 2);
  // O menu do clipe ganha outro item, e o pedido vai com outro nome.
  const c = await menu(3, 4);
  assert.match(c[0], /^itens 7 quinto Duplicar nest/); assert.equal(c[1], 'menu 0 sobra 6');
  assert.equal(pedidos().filter((f) => f.startsWith(`duplicar-nest-${h.pid}-`)).length, 1); assert.equal(pedidos().length, 3);
  assert.deepEqual((await menu(2, 5)).slice(1), ['menu 1 sobra 6', 'comando 104']); assert.equal(pedidos().length, 3);
  grava(`Config\\${DUP}`, 'Ligado', '0');
  await ate(DUP, 'Motor', 'desligado');
  assert.match((await menu(1, 1))[0], /itens 6/);
});

test('queda na carga: modo seguro na próxima, e religar funciona', async () => {
  assert.equal(le(TEMA, 'Estado'), 'carregando');
  h.kill(); await espera(400);
  await abrir();
  await ate(TEMA, 'Motor', 'seguro');
  await ate(LEVE, 'Motor', 'seguro');
  grava(TEMA, 'Estado', 'desligado');
  grava('Config', 'Pulso', String(Date.now()));
  await ate(TEMA, 'Motor', 'ligado');
  assert.equal(le(LEVE, 'Motor'), 'seguro');
  await ate(TEMA, 'Estado', 'ligado', 24000);
  vivo();
});
