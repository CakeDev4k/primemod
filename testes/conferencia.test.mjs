// node --test testes/conferencia.test.mjs     A conferência de cada mod ao abrir numa versão do Premiere. Não abre o Premiere nem usa a internet.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm'; import { createRequire } from 'node:module';
import { ler, precisa, PASTA } from '../catalogo.mjs';
const exige = createRequire(import.meta.url), C = exige('../js/conferencia.js'), F = { fs, path, crypto }, RAIZ = path.join(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conferencia-')); test.after(() => fs.rmSync(tmp, { recursive: true }));

// Um Premiere de mentira: um programa só, dois idiomas e os botões. "tira" some com uma parte.
let n = 0;
function premiere({ tira = '', dlls = false, idiomas = ['pt_BR', 'en_US'] } = {}) {
  const d = path.join(tmp, 'p' + n++), poe = (f, b) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), b); };
  const nomes = (l) => Buffer.concat(l.filter((x) => x !== tira).map((x) => (x === C.JANELA ? Buffer.from(x + '\0', 'utf16le') : Buffer.from(x + '\0'))));
  const S = C.SCRIPT, [a, b] = Object.keys(S), tudo = [C.JANELA, ...S[a], ...S[b]];
  poe('Adobe Premiere Pro.exe', nomes(dlls ? [] : tudo));
  if (dlls) { poe('dvaworkspace.dll', nomes([C.JANELA])); poe(a, nomes(S[a])); poe(b, nomes(S[b])); }
  for (const i of idiomas) poe(`Dictionaries/${i}/zdictionary_PPRO_${i}.dat`, ['/Menu/5500/Nest=&Aninhar', '/Menu/5502/Nest=', '/Libraries/UIF/Timelines=' + (i === 'pt_BR' ? 'Linhas de tempo' : 'Timelines')].filter((l) => !tira || !l.startsWith(tira)).map((l) => `"$$$${l}"\n`).join(''));
  return path.join(d, 'Adobe Premiere Pro.exe');
}
const MODS = [
  { id: 'menus', versao: '1', precisa: ['menu:/Menu/5500/Nest', 'menu:/Menu/'] },
  { id: 'scripts', versao: '1', precisa: ['script:setSelected', 'script:addTracks'] },
  { id: 'curvas', versao: '1', precisa: ['nome:/Libraries/UIF/Timelines=Timelines|Linhas de tempo', 'janela:paineis'] },
  { id: 'livre', versao: '1' },
];

test('com tudo no lugar, ninguém fica de fora: num arquivo só ou em DLLs, e num idioma que o Premiere não tem', () => {
  for (const x of [{}, { dlls: true }]) for (const l of ['pt_BR', 'en_US', 'sv_SE', '']) assert.deepEqual(C.conferir(F, premiere(x), l, MODS), {});
});
test('falta uma parte: só quem precisa dela é apontado, com o nome dela', () => {
  const sem = (tira, o) => C.conferir(F, premiere({ tira, ...o }), 'pt_BR', MODS);
  for (const dlls of [false, true]) {
    assert.deepEqual(sem('setSelected', { dlls }), { scripts: ['script:setSelected'] }); assert.deepEqual(sem('addTracks', { dlls }), { scripts: ['script:addTracks'] });
    assert.deepEqual(sem(C.JANELA, { dlls }), { curvas: ['janela:paineis'] });
  }
  assert.deepEqual(sem('/Menu/5500/Nest'), { menus: ['menu:/Menu/5500/Nest'] });
  assert.deepEqual(sem('/Libraries'), { curvas: ['nome:/Libraries/UIF/Timelines'] });
  assert.deepEqual(C.conferir(F, premiere({ idiomas: [] }), 'pt_BR', MODS), { menus: ['menu:/Menu/5500/Nest', 'menu:/Menu/'], curvas: ['nome:/Libraries/UIF/Timelines'] });
  // Texto vazio é como não ter: o mod compararia o menu com nada.
  assert.deepEqual(C.conferir(F, premiere(), 'pt_BR', [{ id: 'x', precisa: ['menu:/Menu/5502/Nest'] }]), { x: ['menu:/Menu/5502/Nest'] });
  // O painel de nome trocado: o texto existe, e o mod não o reconhece.
  assert.deepEqual(C.conferir(F, premiere(), 'pt_BR', [{ id: 'x', precisa: ['nome:/Libraries/UIF/Timelines=Timelines'] }]), { x: ['nome:/Libraries/UIF/Timelines'] });
  assert.equal(C.conferir(F, premiere(), 'pt_BR', [{ id: 'x', precisa: ['botoes'] }]).x.length, 10, 'sem as imagens dos botões');
});
test('um nome na emenda de dois pedaços é achado', () => {
  const f = path.join(tmp, 'emenda.bin'), b = Buffer.alloc((4 << 20) + 100); b.write('setSelected\0', (4 << 20) - 5, 'latin1'); fs.writeFileSync(f, b);
  assert.deepEqual(C.nomesQueFaltam(fs, f, ['setSelected', 'addTracks']), ['addTracks']);
});
test('sem achar o Premiere, dá erro em vez de dizer que falta tudo', () => assert.throws(() => C.conferir(F, path.join(tmp, 'nada', 'x.exe'), 'pt_BR', MODS), /hostApplication/));

test('do que cada mod precisa sai do código dele', () => {
  const p = Object.fromEntries(ler().map((m) => [m.id.replace('premiere-', ''), m.precisa || []]));
  assert.deepEqual(Object.keys(p).filter((k) => p[k].includes('botoes')).sort(), ['arrastar-faixas', 'colar-arquivos', 'gestos-mouse', 'icones-faixas', 'inserir', 'jl-cut', 'miniatura', 'minimapa', 'selos-parent', 'timeline-suave']);
  assert.ok(p['desfazer-nest'].includes('script:getVideoTrackAt') && p['null-ajuste'].includes('menu:/Menu/5500/Enable') && p.curvas.some((x) => x.startsWith('nome:/Libraries/UIF/Timelines=') && x.includes('Linhas de tempo')));
  // O que o site aceita como nome de parte.
  for (const l of Object.values(p)) for (const x of l) assert.match(x.split('=')[0], /^[\w ./:-]{1,80}$/);
  assert.deepEqual(precisa(path.join(PASTA, 'premiere-memoria-leve')), []);
});

test('fica guardado por versão: o número continua o mesmo, e só as 12 mais recentes', () => {
  const f = path.join(tmp, 'g.json'); C.guardar(fs, f, '25.2.0', { id: 'a', marca: '1', faltam: {} }); C.guardar(fs, f, '25.2.0', { enviado: 'x' });
  assert.deepEqual(C.lerGuardado(fs, f)['25.2.0'], { id: 'a', marca: '1', faltam: {}, enviado: 'x' });
  for (let i = 0; i < 14; i++) C.guardar(fs, f, i + '.0.0', {}); assert.deepEqual([Object.keys(C.lerGuardado(fs, f)).length, C.lerGuardado(fs, f)['25.2.0']], [12, undefined]);
  fs.writeFileSync(f, 'quebrado'); assert.deepEqual(C.lerGuardado(fs, f), {});
  const m = (l, x) => C.marca(crypto, l, x); assert.notEqual(m('pt_BR', MODS), m('en_US', MODS)); assert.notEqual(m('', MODS), m('', [...MODS.slice(1), { ...MODS[0], versao: '2' }]));
});
test('o motor recebe só o que mudou, sem perder o das outras versões', () => {
  const reg = { menus: { Falta: '24.0.0' }, scripts: { Falta: '24.0.0;25.2.0' } };
  assert.deepEqual(C.noRegistro(reg, MODS, { menus: ['x'] }, '25.2.0'), { menus: { Falta: '24.0.0;25.2.0' }, scripts: { Falta: '24.0.0' } });
  assert.deepEqual(C.noRegistro({ menus: { Falta: '25.2.0' } }, MODS, { menus: ['x'] }, '25.2.0'), {});
  assert.deepEqual(['25.2', '25.2.0', '26.5.0.12', '27', '', undefined].map(C.tres), ['25.2.0', '25.2.0', '26.5.0', '27.0.0', '', '']);
});

// O mesmo exemplo está em Threshold Site/tests/reports/check.test.ts, que prova que o site o aceita inteiro. Mudou aqui, muda lá.
const EXEMPLO = { id: '0b8f7c1e-1111-4222-8333-444455556666', premiere: '25.2.0', appVersion: '0.2.0', lang: 'pt_BR', results: [{ mod: 'premiere-menus', version: '0.3.0', state: 'ok', missing: [] }, { mod: 'premiere-curvas', version: '0.4.0', state: 'missing', missing: ['menu:/Menu/5500/Nest', 'script:setValueAtKey'] }] };
test('o que vai para o site é o combinado, e nada além', () => {
  const mods = [{ id: 'premiere-menus', versao: '0.3.0' }, { id: 'premiere-curvas', versao: '0.4.0' }, { id: 'mod-da-maria', versao: '1.0.0', comunidade: true, pasta: 'C:\\Users\\Maria' }];
  const reg = { 'Config\\premiere-menus': { Ligado: '1' }, 'premiere-menus': { Pid: '7', Motor: 'ligado' } };
  assert.deepEqual(C.pacote({ id: EXEMPLO.id, faltam: { 'premiere-curvas': EXEMPLO.results[1].missing } }, { mods, reg, pid: '7', premiere: '25.2.0', app: '0.2.0', local: 'pt_BR' }), EXEMPLO);
});
test('o estado vem do motor deste Premiere, e só dos ligados', () => {
  const e = (Motor, Ligado = '1', Pid = '7') => C.estado('x', { 'Config\\x': { Ligado }, x: { Motor, Pid } }, '7', {});
  assert.deepEqual(['ligado', 'recusado', 'erro', 'arquivo', 'seguro', 'testar', 'versao', 'windhawk'].map((m) => e(m)), ['ok', 'refused', 'error', 'error', 'safe', 'untested', 'untested', 'ready']);
  assert.deepEqual([e('ligado', '0'), e('ligado', '1', '6'), C.estado('x', {}, '', {}), C.estado('x', {}, '7', { x: ['y'] })], ['ready', 'ready', 'ready', 'missing']);
});
test('sozinho, vai uma vez por dia no máximo, e só se mudou', () => {
  const T = 1e12, h = 3600000;
  assert.deepEqual([C.deveIr({}, 'a', T), C.deveIr({ enviado: 'a', quando: T - 90 * h }, 'a', T), C.deveIr({ enviado: 'a', quando: T - 2 * h }, 'b', T), C.deveIr({ enviado: 'a', quando: T - 25 * h }, 'b', T)], [true, false, false, true]);
});

// O caminho inteiro em js/sistema.js: confere, grava para o motor, e só então põe os mods.
function sistema(exe, { responde = 200, dados = fs.mkdtempSync(path.join(tmp, 'd')) } = {}) {
  const feito = [], reg = {}, disse = [], w = { process: { env: { LOCALAPPDATA: dados, SystemRoot: 'C:\\Windows' }, pid: 1 }, console: { log: (t) => disse.push(t) }, clearTimeout, setTimeout, Buffer, Base: { host: async () => ({}) },
    Mods: { MAC: false, CATALOGO: MODS, RAIZ: 'R', lerReg: () => reg, escreverReg: (m) => { feito.push('grava ' + JSON.stringify(m)); for (const k in m) reg[k] = { ...reg[k], ...m[k] }; return ''; } }, Conferencia: C, Relato: exige('../js/relato.js') };
  const https = { request: (o, f) => ({ on() {}, destroy() {}, end: (b) => { feito.push('manda ' + o.path); w.foi = JSON.parse(b); f({ statusCode: responde, resume() {} }); } }) };
  w.require = (m) => ({ child_process: { execFile: (e, a, o, f) => { if (/carregar/.test(e)) feito.push('carrega'); f(null, '4321\n'); } }, path, fs, crypto, https, os: { tmpdir: () => tmp } })[m];
  w.window = w; w.__adobe_cep__ = { getHostEnvironment: () => '{"appVersion":"25.2.0","appUILocale":"pt_BR"}', getSystemPath: (q) => 'file:///' + (q === 'hostApplication' ? encodeURI(exe.replace(/\\/g, '/')) : 'C:/painel') };
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'js/sistema.js'), 'utf8'), vm.createContext(w));
  return { w, feito, reg, disse, dados };
}
test('confere antes de os mods entrarem, uma vez, e o motor fica sabendo', async () => {
  const exe = premiere({ tira: 'setSelected' }), s = sistema(exe);
  await s.w.Sistema.carregar(); await s.w.Sistema.carregar();
  assert.deepEqual(s.feito, ['grava {"scripts":{"Falta":"25.2.0"}}', 'carrega', 'carrega']);
  // Na abertura seguinte, nem olha os arquivos do Premiere.
  fs.rmSync(path.dirname(exe), { recursive: true }); const t = sistema(exe, { dados: s.dados }); await t.w.Sistema.carregar(); assert.deepEqual([t.disse.length, t.feito], [0, s.feito.slice(0, 2)]);
});
test('sem conseguir conferir, os mods entram como sempre', async () => {
  const s = sistema(path.join(tmp, 'nada', 'x.exe')); assert.equal(await s.w.Sistema.carregar(), 0); assert.deepEqual(s.feito, ['carrega']); assert.match(s.disse[0], /conferencia/); assert.equal(await s.w.Sistema.teste({}), null);
});
test('o resultado só sai quando mandam, vai uma vez, e um não vale', async () => {
  const s = sistema(premiere()), S = s.w.Sistema; let t = await S.teste({}); assert.ok(t.novo && !t.foi && t.deveIr); assert.ok(!s.feito.some((x) => /manda/.test(x)));
  assert.equal(await t.mandar(), 'ok'); assert.ok(s.feito.includes('manda /api/v1/mod-check')); assert.deepEqual(s.w.foi, JSON.parse(JSON.stringify(t.pacote)));
  t = await S.teste({}); assert.ok(t.foi && !t.novo && !t.deveIr);
  const r = sistema(premiere(), { responde: 500 }); let u = await r.w.Sistema.teste({}); assert.equal(await u.mandar(), 'erro'); u = await r.w.Sistema.teste({}); assert.ok(u.novo && !u.foi); u.dispensar(); assert.equal((await r.w.Sistema.teste({})).novo, false);
});
