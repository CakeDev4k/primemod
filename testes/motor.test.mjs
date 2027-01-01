// node --test testes/motor.test.mjs   (depois de build.ps1; leva uns 40 s por causa da trava de 20 s)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { trocar } from '../trocar.mjs';
import { empacotar, publica } from '../empacotar.mjs';
import { porEfeito } from './efeito-falso.mjs';
import crypto from 'node:crypto';
const M = createRequire(import.meta.url)('../js/mods.js'), Q = createRequire(import.meta.url)('../js/quedas.js');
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
// TH_BIN: uma montagem noutra pasta (build.ps1 -Saida), para provar o motor novo sem fechar o Premiere.
const montado = process.env.TH_BIN || path.join(pasta, 'bin'), bin = path.join(tmp, 'bin');
fs.mkdirSync(path.join(bin, 'mods'), { recursive: true }); // cpSync derruba o Node com "Extensões" no caminho
for (const f of fs.readdirSync(path.join(montado, 'mods'))) fs.copyFileSync(path.join(montado, 'mods', f), path.join(bin, 'mods', f));
for (const f of ['motor.dll', 'motor.sha256', 'carregar.exe']) fs.copyFileSync(path.join(montado, f), path.join(bin, f));
{
  // Com o nome de verdade, o Windhawk instalado neste PC entraria junto.
  const f = path.join(bin, 'carregar.exe'), b = fs.readFileSync(f);
  let i = -1, n = 0;
  // Só o fim do nome: conforme a versão, o Rust o guarda inteiro ou em dois pedaços de 16 letras, e o fim vem igual nos dois.
  while ((i = b.indexOf('Premiere Pro.exe', i + 1)) >= 0) { b.write('Premiere Pr0.exe', i); n++; }
  assert.ok(n, 'nome não achado no carregador');
  // Ele roda fora do hospedeiro: sem isto gravaria no registro de verdade.
  for (i = -1, n = 0; (i = b.indexOf('Software\\ThresholdMods', i + 1)) >= 0;) { b.write('Software\\ThresholdModT', i); n++; }
  assert.ok(n, 'registro não achado no carregador');
  fs.writeFileSync(f, b);
}
function ficha(id, muda) {
  const f = path.join(bin, 'mods', id + '.ficha');
  let t = fs.readFileSync(f, 'utf8');
  for (const [k, v] of Object.entries(muda)) t = t.replace(new RegExp(`^${k}=.*$`, 'm'), `${k}=${v}`);
  fs.writeFileSync(f, t);
}
for (const id of [TEMA, LEVE]) {
  const f = path.join(bin, 'mods', id + '.dll'), b = fs.readFileSync(f), de = Buffer.from('Local\\ThresholdMods-', 'utf16le');
  const i = b.indexOf(de);
  assert.ok(i > 0);
  Buffer.from('Local\\TesteDeMods0-', 'utf16le').copy(b, i);
  fs.writeFileSync(f, b);
  ficha(id, { sha256: createHash('sha256').update(b).digest('hex') });
}
{
  // Um mod feito só com a pasta copiada do modelo.
  const m = path.join(tmp, 'mods', NOVO);
  fs.mkdirSync(m, { recursive: true });
  for (const f of ['mod.json', 'mod.cpp']) fs.copyFileSync(path.join(pasta, 'mods', '_modelo', f), path.join(m, f));
  // TH_DEMORA segura a entrada dele, como um mod que ainda procura as funções do Premiere.
  const cpp = path.join(m, 'mod.cpp'), fonte = fs.readFileSync(cpp, 'utf8'), lento = fonte.replace(/BOOL Wh_ModInit\(\)\s*\{/, (x) => x + ' { wchar_t d[16]; if (GetEnvironmentVariableW(L"TH_DEMORA", d, 16)) Sleep(_wtoi(d)); }');
  assert.notEqual(lento, fonte); fs.writeFileSync(cpp, lento);
  const s = spawnSync('pwsh', ['-NoProfile', '-File', path.join(pasta, 'build.ps1'), '-PastaMods', path.dirname(m), '-Saida', bin, '-So', NOVO], { encoding: 'utf8' });
  assert.equal(s.status, 0, s.stdout + s.stderr);
}
const env = { ...process.env, LOCALAPPDATA: tmp };
let h, saida = '';
// Como no Premiere: o carregador confere e deixa a cópia pronta, e quem a põe para dentro é o script (js/sistema.js).
async function entrar(pasta, quem = h) {
  const chama = (...a) => spawnSync(path.join(pasta, 'carregar.exe'), [String(quem.pid), ...a], { env }).status;
  assert.equal(chama('--copia'), 7, 'a cópia ficou pronta');
  const ouviu = new Promise((ok) => { let s = ''; const f = (d) => { s += d; const m = /^entrou .*$/m.exec(s); if (m) { quem.stdout.off('data', f); ok(m[0]); } }; quem.stdout.on('data', f); });
  quem.stdin.write('94 0\n'); assert.equal(await ouviu, 'entrou 0 1');
  assert.equal(chama(), 0, 'já está dentro: o gancho não é usado'); assert.equal(chama('--copia'), 0);
}
async function abrir() {
  // O "ligado" da vez anterior continua no registro: sem isto, o teste seguiria antes de os mods entrarem nesta.
  for (const id of [TEMA, LEVE, DUP, NOVO]) grava(id, 'Motor', '');
  h = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  saida = '';
  h.stdout.on('data', (d) => { saida += d; });
  await new Promise((f) => h.stdout.once('data', f));
  await entrar(bin);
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
  grava('Motor', 'Idioma', 'pt_BR'); // como o agente anota; sem isto os textos sairiam no idioma deste Windows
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

test('fechado à força na carga: volta uma vez, na segunda seguida vai para o modo seguro, e religar funciona', async () => {
  assert.equal(le(TEMA, 'Estado'), 'carregando');
  // Uma vez, sem queda anotada por ninguém: a pessoa fechou. Os mods voltam.
  h.kill(); await espera(400);
  await abrir();
  await ate(TEMA, 'Motor', 'ligado'); await ate(LEVE, 'Motor', 'ligado');
  assert.equal(le(TEMA, 'Duvida'), '1'); assert.equal(le(TEMA, 'Estado'), 'carregando');
  h.kill(); await espera(400);
  await abrir();
  await ate(TEMA, 'Motor', 'seguro'); assert.equal(le(TEMA, 'Duvida'), '0');
  await ate(LEVE, 'Motor', 'seguro');
  grava(TEMA, 'Estado', 'desligado');
  grava('Config', 'Pulso', String(Date.now()));
  await ate(TEMA, 'Motor', 'ligado');
  assert.equal(le(LEVE, 'Motor'), 'seguro');
  await ate(TEMA, 'Estado', 'ligado', 24000);
  vivo();
});

test('fechado normalmente logo depois de abrir não é queda: os mods entram na próxima', async () => {
  grava(LEVE, 'Estado', 'desligado'); grava('Config', 'Pulso', String(Date.now())); await ate(LEVE, 'Motor', 'ligado');
  const sai = async () => { const f = new Promise((ok) => h.once('exit', ok)); h.stdin.write('98 0\n'); assert.equal(await f, 0); };
  await sai(); await abrir(); await ate(TEMA, 'Motor', 'ligado'); await ate(LEVE, 'Motor', 'ligado');
  assert.equal(le(TEMA, 'Estado'), 'carregando'); await sai(); assert.equal(le(TEMA, 'Estado'), 'ligado');
  await abrir(); await ate(TEMA, 'Motor', 'ligado'); await ate(LEVE, 'Motor', 'ligado'); vivo();
  // O Premiere de verdade se encerra na marra, sem o aviso do Windows. De dentro de um erro, é queda.
  const mata = async (n) => { assert.equal(le(TEMA, 'Estado'), 'carregando'); const f = new Promise((ok) => h.once('exit', ok)); h.stdin.write(`${n} 0\n`); await f; };
  await mata(97); assert.equal(le(TEMA, 'Estado'), 'ligado');
  // Duas partes dele pedem para encerrar quase juntas: a segunda não pode matar o programa com a lista pela metade.
  grava(NOVO, 'Estado', 'desligado'); // ficou no modo seguro no teste de cima
  for (const us of [0, 15, 40, 80, 150, 300]) {
    await abrir(); for (const id of [TEMA, LEVE, NOVO]) await ate(id, 'Motor', 'ligado');
    assert.equal(le(NOVO, 'Estado'), 'carregando'); const f = new Promise((ok) => h.once('exit', ok)); h.stdin.write(`93 ${us}\n`); await f;
    assert.deepEqual([TEMA, LEVE, NOVO].map((id) => le(id, 'Estado')), ['ligado', 'ligado', 'ligado'], `${us} microssegundos depois`);
  }
  // Fechado com um mod ainda entrando: ele também não caiu.
  env.TH_DEMORA = '2500'; await abrir(); delete env.TH_DEMORA; await ate(NOVO, 'Estado', 'carregando'); assert.notEqual(le(NOVO, 'Motor'), 'ligado');
  { const f = new Promise((ok) => h.once('exit', ok)); h.stdin.write('97 0\n'); await f; } assert.equal(le(NOVO, 'Estado'), 'ligado', 'fechado no meio da entrada');
  // Dois Premieres abertos quase juntos: o "carregando" do primeiro não é queda para o segundo.
  await abrir(); for (const id of [TEMA, LEVE, NOVO]) await ate(id, 'Motor', 'ligado'); assert.equal(le(TEMA, 'Estado'), 'carregando');
  { const primeiro = h; await abrir(); for (const id of [TEMA, LEVE, NOVO]) await ate(id, 'Motor', 'ligado'); await mata(97); h = primeiro; vivo(); await sai(); }
  await abrir(); await ate(TEMA, 'Motor', 'ligado'); await mata(96); assert.equal(le(TEMA, 'Estado'), 'carregando');
  // Esta foi queda, e o motor a anotou: sai daqui para não aparecer nos testes de baixo.
  const s = path.join(tmp, 'ThresholdMods', 'sessoes'), caidas = fs.readdirSync(s).filter((f) => /^caiu\t/m.test(fs.readFileSync(path.join(s, f), 'utf8')));
  assert.equal(caidas.length, 1); assert.ok(caidas[0].startsWith(h.pid + '-'));
  // Com a queda anotada não há segunda chance, nem com o motor entrando antes do agente.
  assert.notEqual(le(TEMA, 'Duvida'), '1'); await abrir(); await ate(TEMA, 'Motor', 'seguro'); await ate(LEVE, 'Motor', 'seguro'); await sai();
  fs.unlinkSync(path.join(s, caidas[0]));
  // O agente leu a queda no Windows e apagou o diário: a dúvida que ele deixa vale o mesmo. E um fechamento normal a desfaz.
  grava(TEMA, 'Estado', 'carregando'); grava(TEMA, 'Duvida', '1'); await abrir(); await ate(TEMA, 'Motor', 'seguro'); await sai();
  grava(TEMA, 'Estado', 'ligado'); grava(TEMA, 'Duvida', '1'); await abrir(); await ate(TEMA, 'Motor', 'ligado'); assert.equal(le(TEMA, 'Duvida'), '0'); await sai();
  grava(TEMA, 'Estado', 'desligado'); grava(LEVE, 'Estado', 'desligado');
  await abrir(); await ate(TEMA, 'Motor', 'ligado'); await ate(LEVE, 'Motor', 'ligado'); vivo();
});

test('arquivo trocado e versão não testada ficam de fora; insistir vale só para esta versão', async () => {
  const dll = path.join(bin, 'mods', NOVO + '.dll'), certa = fs.readFileSync(dll), liga = async (v) => { grava(`Config\\${NOVO}`, 'Ligado', v); if (v === '0') await ate(NOVO, 'Motor', 'desligado'); };
  await liga('0');
  const ruim = Buffer.from(certa); ruim[ruim.length >> 1] ^= 1; fs.writeFileSync(dll, ruim);
  await liga('1'); await ate(NOVO, 'Motor', 'arquivo');
  fs.writeFileSync(dll, certa); grava('Config', 'Pulso', '1'); await ate(NOVO, 'Motor', 'ligado');
  await liga('0'); ficha(NOVO, { de: '26.0', ate: '26.5' });
  await liga('1'); await ate(NOVO, 'Motor', 'testar');
  assert.equal(le('Motor', 'Premiere'), '27.0.1');
  grava(`Config\\${NOVO}`, 'Mesmo', '27.0.2'); await espera(500); assert.equal(le(NOVO, 'Motor'), 'testar');
  grava(`Config\\${NOVO}`, 'Mesmo', '27.0.1'); await ate(NOVO, 'Motor', 'ligado');
  await liga('0'); ficha(NOVO, { ate: '26.5\nfirme=1' });
  await liga('1'); await ate(NOVO, 'Motor', 'versao');
  await liga('0'); ficha(NOVO, { de: '27.0', ate: '27.0' }); await liga('1'); await ate(NOVO, 'Motor', 'ligado');
  // Falta uma parte do Premiere nesta versão (js/conferencia.js): fica de fora, até a pessoa insistir ou a parte aparecer.
  await liga('0'); grava(`Config\\${NOVO}`, 'Mesmo', ''); grava(NOVO, 'Falta', '25.2.0;27.0.1'); await liga('1'); await ate(NOVO, 'Motor', 'falta');
  grava(`Config\\${NOVO}`, 'Mesmo', '27.0.1'); await ate(NOVO, 'Motor', 'ligado');
  await liga('0'); grava(`Config\\${NOVO}`, 'Mesmo', ''); grava(NOVO, 'Falta', '25.2.0;27.0.10'); await liga('1'); await ate(NOVO, 'Motor', 'ligado');
  // Desligado à distância (js/avisos.js) com ele no ar: sai na hora. Volta se a pessoa insiste nesta versão, ou quando o aviso cai.
  const pulso = () => grava('Config', 'Pulso', String(Date.now())), tem = JSON.parse(fs.readFileSync(path.join(tmp, 'mods', NOVO, 'mod.json'), 'utf8')).versao;
  grava(NOVO, 'Barrado', `,${tem},28.0,`); pulso(); await espera(500); assert.equal(le(NOVO, 'Motor'), 'ligado', 'a regra é de outro Premiere');
  grava(NOVO, 'Barrado', `,${tem},,`); pulso(); await ate(NOVO, 'Motor', 'barrado');
  grava(`Config\\${NOVO}`, 'MesmoBarrado', '0.0.1'); await espera(500); assert.equal(le(NOVO, 'Motor'), 'barrado', 'insistiu em outra versão');
  grava(`Config\\${NOVO}`, 'MesmoBarrado', tem); await ate(NOVO, 'Motor', 'ligado');
  grava(`Config\\${NOVO}`, 'MesmoBarrado', ''); await ate(NOVO, 'Motor', 'barrado');
  grava(NOVO, 'Barrado', ''); pulso(); await ate(NOVO, 'Motor', 'ligado');
  // Já barrado ao ligar: nem entra.
  await liga('0'); grava(NOVO, 'Barrado', `,${tem},,`); await liga('1'); await ate(NOVO, 'Motor', 'barrado'); grava(NOVO, 'Barrado', ''); pulso(); await ate(NOVO, 'Motor', 'ligado');
  vivo();
});

test('trocar com o programa aberto: entra o mod novo; se não montar ou for recusado, volta o de antes', async () => {
  const reg = { ler: () => M.lerReg(spawnSync('reg', ['query', R, '/s'], { encoding: 'utf8' }).stdout, 'ThresholdModsHospedeiro\\Software\\ThresholdMods'), gravar: grava };
  const cpp = path.join(tmp, 'mods', NOVO, 'mod.cpp'), era = fs.readFileSync(cpp, 'utf8'), dll = path.join(bin, 'mods', NOVO + '.dll');
  const monta = () => { const s = spawnSync('pwsh', ['-NoProfile', '-File', path.join(pasta, 'build.ps1'), '-PastaMods', path.join(tmp, 'mods'), '-Saida', bin, '-So', NOVO], { encoding: 'utf8' }); return s.status ? s.stdout + s.stderr : ''; };
  const pid = h.pid, com = (t) => { fs.writeFileSync(cpp, t); return trocar({ id: NOVO, bin, reg, montar: monta }); };
  assert.ok(era.includes('modelo: exemplo'));
  await com(era.replaceAll('modelo: exemplo', 'segunda: exemplo'));
  assert.match(log(), /segunda: exemplo/); const boa = fs.readFileSync(dll);
  await assert.rejects(com(era + '\nisto não compila'), /Não montou/);
  assert.equal(le(NOVO, 'Motor'), 'ligado'); assert.deepEqual(fs.readFileSync(dll), boa);
  await assert.rejects(com(era.replace(/BOOL Wh_ModInit\(\)\s*\{/, (x) => x + ' return FALSE;')), /recusou carregar. O de antes voltou/);
  assert.equal(le(NOVO, 'Motor'), 'ligado'); assert.deepEqual(fs.readFileSync(dll), boa);
  assert.equal(h.pid, pid); vivo();
  await assert.rejects(trocar({ id: 'premiere-nada', bin, reg, montar: monta }), /não está ligado/);
});

// A reserva, para quando o script demora. A tabela de ganchos do Windows é uma só para a sessão: cheia, recusa todo mundo, e não há o que provar.
test('sem o script, o gancho do Windows põe o motor para dentro', async (t) => {
  const h2 = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    await new Promise((f) => h2.stdout.once('data', f));
    const r = spawnSync(path.join(bin, 'carregar.exe'), [String(h2.pid)], { env }).status;
    if (r === 4) { t.skip('o Windows recusou o gancho: a tabela desta sessão está cheia'); return; }
    assert.equal(r, 0); assert.equal(spawnSync(path.join(bin, 'carregar.exe'), [String(h2.pid), '--copia'], { env }).status, 0);
  } finally { h2.kill(); }
});

test('motor trocado não entra', () => {
  const f = path.join(bin, 'motor.dll'), b = fs.readFileSync(f), h2 = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    fs.writeFileSync(f, b.subarray(0, b.length - 100));
    assert.equal(spawnSync(path.join(bin, 'carregar.exe'), [String(h2.pid)], { env }).status, 6);
  } finally { fs.writeFileSync(f, b); h2.kill(); }
});

// A janela de erro da Adobe (2024 em diante) fica com o erro, e o registro do Windows não vê nada.
test('queda dentro de um mod, sem o Windows saber: o motor anota e o culpado aparece', async () => {
  const dados = path.join(tmp, 'ThresholdMods'), f = path.join(dados, 'sessoes', fs.readdirSync(path.join(dados, 'sessoes')).find((x) => x.startsWith(h.pid + '-')));
  const fim = new Promise((ok) => h.once('exit', ok)); h.stdin.write('95 0\n'); assert.equal(await fim >>> 0, 0xC0000005);
  assert.match(fs.readFileSync(f, 'utf8'), /^caiu\tc0000005\t[0-9a-f]{15,16}\t\\Device\\.*\\ThresholdMods\\exec\\premiere-timeline-leve-\d+-\d+\.dll$/m);
  const r = Q.cruzar([{ nome: path.basename(f), texto: fs.readFileSync(f, 'utf8') }], '', () => false).novas;
  assert.deepEqual([r.length, r[0].culpado, r[0].codigo, r[0].premiere], [1, LEVE, 'c0000005', '27.0.1']); assert.ok(Math.abs(Date.parse(r[0].quando) - Date.now()) < 5000);
  fs.unlinkSync(f); for (const id of [TEMA, LEVE, NOVO]) grava(id, 'Estado', 'desligado');
  await abrir(); for (const id of [TEMA, LEVE, NOVO]) await ate(id, 'Motor', 'ligado'); vivo();
});

// Como o Premiere cai de verdade (abort). Uma queda comum não serve aqui: quem roda o teste pode calar o aviso dela.
test('queda de verdade: o Windows anota, e ela aparece com os mods ligados', async () => {
  const dados = path.join(tmp, 'ThresholdMods'), sis = path.join(process.env.SystemRoot, 'System32', 'wevtutil.exe');
  const ver = () => Q.ver({ fs, path, dados, wevtutil: sis, apps: [path.basename(exe)], vivo: (p) => { try { process.kill(p, 0); return true; } catch { return false; } },
    rodar: async (e, a) => { const r = spawnSync(e, a, { encoding: 'utf8' }); return { codigo: r.status, out: r.stdout }; } });
  const sessoes = () => fs.readdirSync(path.join(dados, 'sessoes'));
  assert.ok(sessoes().some((f) => f.startsWith(h.pid + '-')));
  assert.deepEqual(await ver(), [], 'as que foram fechadas não contam');
  assert.equal(sessoes().length, 1, 'e saem; a deste, aberto, fica');
  h.stdin.write('99 0\n');
  await new Promise((f) => (h.exitCode !== null ? f() : h.once('exit', f)));
  let novas = [];
  // O registro do Windows leva um instante para mostrar; no Premiere, a abertura seguinte demora mais que isso.
  const s = path.join(dados, 'sessoes'), copia = sessoes().map((f) => [f, fs.readFileSync(path.join(s, f), 'utf8')]);
  for (const t = Date.now(); !novas.length && Date.now() - t < 8000; await espera(200)) { for (const [f, x] of copia) fs.writeFileSync(path.join(s, f), x); novas = await ver(); }
  assert.equal(novas.length, 1);
  assert.deepEqual([novas[0].premiere, novas[0].codigo, novas[0].culpado], ['27.0.1', 'c0000409', '']);
  assert.deepEqual(novas[0].mods.map((m) => m.id).sort(), [NOVO, TEMA, LEVE].sort(), 'Duplicar estava desligado');
  assert.deepEqual(sessoes(), []);
});

test('mods instalados: entram com a assinatura certa, sem nada na pasta do painel, e trocados não', async () => {
  const k = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey, chave = publica(k), AN = 'premiere-aninhar';
  const orig = path.join(tmp, 'orig'), pac = path.join(tmp, 'pacote'), inst = path.join(tmp, 'ThresholdMods', 'instalados'), painel = path.join(pac, 'painel', 'bin');
  fs.mkdirSync(path.join(orig, 'mods'), { recursive: true });
  for (const f of fs.readdirSync(path.join(montado, 'mods'))) fs.copyFileSync(path.join(montado, 'mods', f), path.join(orig, 'mods', f));
  fs.copyFileSync(path.join(bin, 'carregar.exe'), path.join(orig, 'carregar.exe'));
  const m = fs.readFileSync(path.join(pasta, 'bin', 'motor.dll')), i = m.indexOf(fs.readFileSync(path.join(pasta, 'chave-publica.txt'), 'utf8').trim());
  assert.ok(i > 0); m.write(chave, i);
  fs.writeFileSync(path.join(orig, 'motor.dll'), m); fs.writeFileSync(path.join(orig, 'motor.sha256'), createHash('sha256').update(m).digest('hex'));
  porEfeito(orig);
  empacotar(pac, k, { bin: orig, chave });
  for (const id of [DUP, AN, TEMA]) { fs.mkdirSync(path.join(inst, id), { recursive: true }); for (const f of fs.readdirSync(path.join(pac, 'mods', id))) fs.copyFileSync(path.join(pac, 'mods', id, f), path.join(inst, id, f)); }
  for (const id of [TEMA, LEVE, NOVO, AN, DUP]) grava(`Config\\${id}`, 'Ligado', '0');
  grava('Motor', 'Pasta', painel);
  h = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] }); h.stdout.on('data', (d) => { saida += d; });
  await new Promise((f) => h.stdout.once('data', f));
  await entrar(painel);
  await ate(DUP, 'Motor', 'desligado');
  assert.equal(le('Motor', 'Paletas'), path.join(inst, TEMA, 'paletas.js'));
  const liga = async (r) => { grava(`Config\\${DUP}`, 'Ligado', '0'); await ate(DUP, 'Motor', 'desligado'); grava(`Config\\${DUP}`, 'Ligado', '1'); await ate(DUP, 'Motor', r); };
  await liga('ligado');
  assert.match((await menu(1, 4))[0], /quinto Duplicar sequ/);
  for (const f of ['mod.dll', 'padroes', 'lacre.txt', 'lacre.assinatura']) {
    const a = path.join(inst, DUP, f), era = fs.readFileSync(a), ruim = era.length ? Buffer.from(era) : Buffer.from('x'); ruim[ruim.length >> 1] ^= 1;
    fs.writeFileSync(a, ruim); await liga('arquivo'); fs.unlinkSync(a); await liga('arquivo'); fs.writeFileSync(a, era);
  }
  // Os arquivos de outro mod, com a assinatura verdadeira dele.
  const troca = (id) => { for (const f of ['mod.dll', 'padroes', 'lacre.txt', 'lacre.assinatura']) fs.copyFileSync(path.join(pac, 'mods', id, f), path.join(inst, DUP, f)); };
  troca(AN); await liga('arquivo');
  troca(DUP); await liga('ligado');
  vivo();
});
