// node --test testes/mods.test.mjs     (só grava em chaves de teste do registro do usuário)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { ler } from '../catalogo.mjs';
globalThis.CATALOGO = ler(); // no painel, quem põe é bin/mods/catalogo.js
const require = createRequire(import.meta.url);
const M = require('../js/mods.js'), E = require('../js/easing.js'), F = require('./premiere-falso.js');
const pasta = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { Q, Prop } = F;

// ---------------------------------------------------------------- registro

const TEMA = 'premiere-pro-theme', LEVE = 'premiere-timeline-leve', DUP = 'premiere-duplicar-sequencia';

test('gravar no registro: aspas, barras e acentos voltam iguais', () => {
  const f = path.join(os.tmpdir(), 'mods-teste.reg'), base = 'Software\\ThresholdModsTesteReg';
  const t = M.escreverReg({ 'Config\\a': { x: 'C:\\pasta "b"', cor: '#FF0000', vazio: '' } }).replace(/Software\\ThresholdMods/g, base);
  fs.writeFileSync(f, '\ufeff' + t, 'utf16le');
  try {
    execFileSync('reg', ['import', f], { stdio: 'ignore' });
    const r = M.lerReg(execFileSync('reg', ['query', 'HKCU\\' + base, '/s'], { encoding: 'utf8' }), base);
    assert.deepEqual(r['Config\\a'], { x: 'C:\\pasta "b"', cor: '#FF0000', vazio: '' });
  } finally { spawnSync('reg', ['delete', 'HKCU\\' + base, '/f']); fs.unlinkSync(f); }
});

test('avisos por mod', () => {
  const cfg = { ['Config\\' + TEMA]: { Ligado: '1' }, ['Config\\' + TEMA + '\\Opcoes']: { palette: 'miku' } };
  const um = (motor, aberto = '7') => M.montar({ ...cfg, [TEMA]: { Motor: motor, Pid: '7' } }, '27.1.0', aberto)[0];
  assert.equal(um('ligado').aviso, '');
  assert.equal(um('ligado').valores.palette, 'miku');
  assert.equal(um('ligado').valores.strength, '100');
  assert.equal(um('windhawk').acao, 'windhawk');
  assert.equal(um('seguro').acao, 'religar');
  assert.equal(um('versao').aviso, 'Não funciona no Premiere 27.1.0. Testado até o 27.0');
  assert.match(um('arquivo').aviso, /incompleto/);
  const CUR = 'premiere-curvas', t = M.montar({ Motor: { Premiere: '27.1.2' }, ['Config\\' + CUR]: { Ligado: '1' }, [CUR]: { Motor: 'testar', Pid: '7' } }, '27.1', '7').find((m) => m.id === CUR);
  assert.deepEqual([t.aviso, t.acao, t.mesmo], ['Ainda não testado no Premiere 27.1.2. Testado do 14.9 até o 27.0', 'mesmo', '27.1.2']);
  assert.match(M.montar({ ['Config\\' + CUR]: { Ligado: '1' }, [CUR]: { Motor: 'seguro', Motivo: 'queda', Pid: '7' } }, '', '7').find((m) => m.id === CUR).aviso, /caiu dentro/);
  assert.equal(um('seguro', '8').aviso, '', 'estado de outro Premiere não vale');
  assert.equal(M.montar({}, '', '')[1].ligado, false);
  const MEM = 'premiere-memoria-leve', nota = (n, motor) => M.montar({ ['Config\\' + MEM]: { Ligado: '1' }, [MEM]: { Motor: motor, Pid: '7', Desfeitas: n } }, '', '7').find((m) => m.id === MEM).nota;
  assert.deepEqual([nota('0', 'ligado'), nota('1', 'ligado'), nota('3', 'ligado'), nota('3', 'desligado')], ['', '1 limpeza de RAM desfeita', '3 limpezas de RAM desfeitas', '']);
});

test('primeira vez: traz o que estava no Windhawk', () => {
  const wh = { ['local@' + TEMA]: { Disabled: 0, LibraryFileName: 'x' }, ['local@' + TEMA + '\\Settings']: { palette: 'custom', 'customTheme.base': '#080611ff', highlight: 1, uxpPanels: 0, strength: 90 }, ['local@' + LEVE]: { Disabled: 1 } };
  const r = M.doWindhawk(wh);
  assert.equal(r['Config\\' + TEMA].Ligado, '1');
  assert.equal(r['Config\\' + LEVE].Ligado, '0');
  assert.equal(r['Config\\' + DUP].Ligado, '0');
  assert.deepEqual(r['Config\\' + TEMA + '\\Opcoes'], { palette: 'custom', 'customTheme.base': '#080611', strength: '90', highlight: 'true', uxpPanels: 'false' });
  assert.ok(M.ligadoNoWindhawk(wh));
});

test('cores: escrever, copiar e colar um tema', () => {
  assert.equal(M.normalizarCor('f00'), '#FF0000');
  assert.equal(M.normalizarCor(' #aabbccdd '), '#AABBCC');
  assert.equal(M.normalizarCor('#12'), '');
  const v = { 'customTheme.base': '#010203', 'customTheme.text': '#FFFFFF' }, t = M.temaTexto(v), r = M.lerTema('olha: ' + t);
  assert.equal(r['customTheme.base'], '#010203');
  assert.equal(r['customTheme.accent'], '');
  assert.equal(M.lerTema('tema:1,2'), null);
  assert.equal(M.lerTema('nada'), null);
});

test('bin está montado com o catálogo e as opções de agora', () => {
  const g = {};
  vm.runInNewContext(fs.readFileSync(path.join(pasta, 'bin/mods/catalogo.js'), 'utf8'), { window: g });
  assert.deepEqual(JSON.parse(JSON.stringify(g.CATALOGO)), M.CATALOGO.map(({ bibliotecas, ordem, ...m }) => m), 'rode build.ps1');
  for (const c of M.CATALOGO) {
    const d = fs.readFileSync(path.join(pasta, 'bin/mods', c.id + '.padroes'), 'utf8').split('\n').filter(Boolean).sort();
    const nossas = c.opcoes.filter((o) => o.chave && !o.painel).map((o) => o.chave + '=' + o.padrao).sort();
    assert.deepEqual(nossas, d, c.id);
    assert.ok(fs.existsSync(path.join(pasta, 'bin/mods', c.id + '.dll')));
  }
  const w = {};
  vm.runInNewContext(fs.readFileSync(path.join(pasta, 'bin/mods/paletas.js'), 'utf8'), { window: w });
  assert.equal(w.PALETAS.length, 15);
  const t = w.PALETAS.find((p) => p.id === 'threshold');
  assert.deepEqual([t.base, t.border, t.text, t.accent], ['#050505', '#2B2B2B', '#FFFFFF', '#DC2626']);
  for (const p of w.PALETAS) for (const k of ['base', 'panel', 'surface', 'raised', 'border', 'text', 'disabledText', 'accent']) assert.ok(M.normalizarCor(p[k]), p.id + '.' + k);
});

test('nada que vai para a pasta bin leva caminho desta máquina', () => {
  for (const f of ['motor.dll', 'carregar.exe', ...M.CATALOGO.map((c) => 'mods/' + c.id + '.dll')]) {
    const b = fs.readFileSync(path.join(pasta, 'bin', f));
    for (const e of ['latin1', 'utf16le']) assert.ok(!b.includes(Buffer.from('Users\\' + os.userInfo().username, e)) && !b.includes(Buffer.from('Users/' + os.userInfo().username, e)), f);
  }
});

test('desligar no Windhawk mexe só nas cópias dos nossos mods', () => {
  const R = 'HKCU\\Software\\ThresholdModsTeste\\Mods';
  spawnSync('reg', ['delete', 'HKCU\\Software\\ThresholdModsTeste', '/f']);
  for (const id of ['local@' + TEMA, 'local@' + LEVE, 'outro']) execFileSync('reg', ['add', R + '\\' + id, '/v', 'Disabled', '/t', 'REG_DWORD', '/d', '0', '/f'], { stdio: 'ignore' });
  try {
    assert.equal(spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(pasta, 'aplicar.ps1'), '-Destino', 'teste']).status, 0);
    const k = M.lerReg(execFileSync('reg', ['query', R, '/s'], { encoding: 'utf8' }), 'ThresholdModsTeste\\Mods');
    assert.deepEqual([k['local@' + TEMA].Disabled, k['local@' + LEVE].Disabled, k.outro.Disabled], [1, 1, 0]);
    assert.equal(Object.keys(k).filter(Boolean).length, 3, 'não cria mod que não existia');
  } finally { spawnSync('reg', ['delete', 'HKCU\\Software\\ThresholdModsTeste', '/f']); }
});

// ---------------------------------------------------------------- Premiere

function abrir(clipes) {
  Prop.agulha = 0;
  const p = F.premiere(clipes), $ = {};
  const ctx = vm.createContext({ $, app: p.app, qe: p.qe, Time: F.Time, ExternalObject: function () { return Prop.alcas; } });
  vm.runInContext(fs.readFileSync(path.join(pasta, 'jsx/host.jsx'), 'utf8'), ctx);
  // Como o painel chama: texto que vira código. Os objetos passam a ser do mesmo mundo do script.
  return { ...p, h: (n, q) => JSON.parse(vm.runInContext(`$.thresholdMods.${n}(${q === undefined ? '' : JSON.stringify(q)})`, ctx)) };
}

const linhas = (t) => t.split('\n').map((l) => l.split('\t'));
const chaves = (l) => l.filter((x) => x[0] === 'K').map((x) => ({ t: x[1], v: Number(x[3]), modo: x[4], a: x.slice(5, 9), txt: x[9] }));
const escrever = (ks) => ks.map((k) => [k.t, k.modo, ...k.a, k.origem || k.t, k.txt].join(':')).join('|');
const foto = (p) => p.k.map((k) => [k.t, String(k.v), k.tipo, k.a, k.cru]);
const abrirGrafico = (p) => (linha) => { const r = p.h('grafico', { linha, dll: 'x' }); assert.ok(r.ok, r.erro); return r.texto && linhas(r.texto); };

test('gráfico: alça, tempo, valor, novo e apagado num Ctrl+Z só', () => {
  const esc = new Prop('Scale', 100, [[10, 100], [40, 200], [55, 50]]), k = F.clipe('a', 'Clipe "é"', 100, 90, { esc }, null, 10);
  esc.k.forEach((x) => { x.tipo = 0; });
  const p = abrir([k]), pede = abrirGrafico(p); p.seq.sel = [k]; Prop.agulha = 115 * Q; Prop.alcas.historico = 0;
  let l = pede('L');
  assert.deepEqual(l.map((x) => x[0]), ['D', 'P', 'K', 'K', 'K']);
  assert.equal(Number(l[0][4]), 0.5);
  assert.ok(Math.abs(Number(l[0][3]) - 1 / 30) < 1e-9);
  const id = l[1][1], antes = foto(esc), de = chaves(l), velho = escrever(de);
  assert.deepEqual(l[1].slice(1), ['a,1,1,AE.ADBE Motion', 'Scale', '0', 'Motion']);
  // O timecode da régua: começo do clipe mais o começo da própria sequência.
  assert.deepEqual([Number(l[0][5]).toFixed(4), l[0][6]], [(100 / 30).toFixed(4), '0']);
  p.seq.zeroPoint = String(3600 * 254016000000); p.seq.videoDisplayFormat = 102;
  const z = pede('L')[0]; assert.deepEqual([Number(z[5]).toFixed(4), z[6]], [(3600 + 100 / 30).toFixed(4), '1']);
  // Arrastando só o valor e a alça: nada no histórico.
  const a = de.map((x) => ({ ...x })); a[1].txt = '180'; a[0].modo = 5; a[0].a = [0, 0.1666667, 458.8, 0.34];
  pede(`V\t${id}\t${escrever(a)}\t${velho}`);
  assert.equal(esc.k[1].v, 180); assert.equal(esc.k[0].tipo, 5); assert.equal(Prop.alcas.historico, 0);
  // Soltando: move o do meio, cria um, apaga o último e troca o valor do primeiro.
  const b = [{ ...a[0], txt: '90' }, { ...a[1], t: String(30 * Q), origem: de[1].t }, { ...de[2], t: String(50 * Q), origem: de[0].t, txt: '77' }];
  l = pede(`G\t${id}\t${escrever(b)}\t${velho}`);
  assert.equal(l[0][0], 'R');
  assert.equal(Prop.alcas.historico, 1);
  assert.equal(k.name, 'Clipe "é"');
  assert.deepEqual(esc.k.map((x) => [x.t / Q, x.v]), [[10, 90], [30, 180], [50, 77]]);
  assert.deepEqual(esc.k[0].a, [0, 0.1666667, 458.8, 0.34]);
  Prop.alcas.desfazer();
  assert.deepEqual(foto(esc).map((x) => x.slice(0, 3)), antes.map((x) => x.slice(0, 3)), 'um desfazer volta tudo');
  // Um tipo que fecha o Premiere nunca passa: o falso estoura com 6.
  l = pede('L'); const c = chaves(l); c[0].modo = '6';
  pede(`V\t${id}\t${escrever(c)}\t${velho}`);
  assert.equal(esc.k[0].tipo, 5);
  pede('T\t1.5');
  assert.equal(Prop.agulha, 145 * Q);
  p.seq.zeroPoint = 0; assert.equal(pede('J')[0].join(' '), 'J ' + (145 * Q) / 254016000000);
  const i = p.qe.project.undoStackIndex(); assert.equal(pede('N').pop().join(' '), 'H ' + i); pede('Z'); assert.equal(p.qe.project.undoStackIndex(), i - 1, 'o botão Desfazer é um Ctrl+Z');
});

test('gráfico: ponto, cor e liga/desliga, em dois clipes ao mesmo tempo', () => {
  const pos = new Prop('Position', [0, 0], [[0, [0, 0]], [20, [0.3, 0.4]], [40, [0, 0]]]), cor = new Prop('Color', 0, [[0, 0], [30, 0]]), lig = new Prop('Shadow Only', true, [[0, true], [30, false]]);
  cor.k[0].cru = 'ffff0000ffff8001'; cor.k[1].cru = 'ffffffff00001234';
  const k = F.clipe('a', 'x', 0, 60, { pos }), m = F.clipe('b', 'y', 30, 60, {}, [{ displayName: 'Sombra', matchName: 'AE.Sombra', properties: Object.assign([cor, lig], { numItems: 2 }) }]);
  const p = abrir([k, m]), pede = abrirGrafico(p);
  assert.match(pede('L')[0].join('\t'), /^A\tSelecione/);
  p.seq.sel = [k, m];
  const l = pede('L'), ps = l.filter((x) => x[0] === 'P'), ks = chaves(l);
  assert.deepEqual(ps.map((x) => x[3]), ['1', '2', '3']);
  assert.match(ps[1][2], /^Color · y/);
  assert.deepEqual(ks.map((x) => x.v).slice(0, 3), [0, 0.5, 1]);
  assert.equal(Number(l.filter((x) => x[0] === 'K')[3][2]), 1, 'tempo contado do primeiro clipe');
  const g = (i, f) => { const v = ks.slice(...[[0, 3], [3, 5], [5, 7]][i]), n = v.map((x) => ({ ...x })); f(n); return `\t${ps[i][1]}\t${escrever(n)}\t${escrever(v)}`; };
  const antes = [pos, cor, lig].map(foto);
  Prop.alcas.historico = 0;
  pede('G' + g(0, (n) => { n[1].origem = n[1].t; n[1].t = String(25 * Q); }) + g(1, (n) => { n[1].origem = n[1].t; n[1].t = String(45 * Q); }) + g(2, (n) => { n[0].txt = 'false'; }));
  assert.equal(Prop.alcas.historico, 1);
  assert.equal(String(pos.k[1].v), '0.3,0.4'); assert.equal(pos.k[1].t, 25 * Q);
  assert.equal(cor.k[1].cru, 'ffffffff00001234'); assert.equal(cor.k[1].t, 45 * Q);
  assert.equal(lig.k[0].v, false);
  Prop.alcas.desfazer();
  assert.deepEqual([pos, cor, lig].map((x) => foto(x).map((y) => [y[0], y[1], y[4]])), antes.map((x) => x.map((y) => [y[0], y[1], y[4]])));
});

test('gráfico: erro não deixa nada preso nem pela metade', () => {
  const esc = new Prop('Scale', 100, [[0, 100], [40, 200]]), k = F.clipe('a', 'x', 0, 60, { esc }), p = abrir([k]); p.seq.sel = [k];
  const l = abrirGrafico(p)('L'), v = chaves(l), id = l[1][1], n = v.map((x) => ({ ...x, modo: '5' })), antes = foto(esc);
  const g = (i) => p.h('grafico', { linha: `G\t${i}\t${escrever(n)}\t${escrever(v)}`, dll: 'x' });
  assert.equal(g('outro,1,1,AE.ADBE Motion').ok, false);
  assert.equal(g('a,0,0,AE.ADBE Motion').ok, false);
  Prop.alcas.recusar = true;
  n[0].txt = '5';
  const r = g(id);
  Prop.alcas.recusar = false;
  assert.equal(r.ok, false);
  assert.equal(Prop.alcas.junto, null);
  assert.equal(k.name, 'x');
  assert.deepEqual(foto(esc).map((x) => x.slice(0, 2)), antes.map((x) => x.slice(0, 2)));
});

test('gráfico: keyframe criado depois da leitura não é apagado, e um pedido que falhou não fica armado', () => {
  const esc = new Prop('Scale', 100, [[0, 100], [40, 200]]), k = F.clipe('a', 'x', 0, 60, { esc }), p = abrir([k]), pede = abrirGrafico(p); p.seq.sel = [k];
  const l = pede('L'), v = chaves(l), id = l[1][1], n = v.map((x) => ({ ...x, a: [1, 0.3, 1, 0.3], modo: '5' }));
  esc.poe({ t: 20 * Q, v: 7, tipo: 5 });  // a pessoa, no Effect Controls
  assert.equal(pede(`V\t${id}\t${escrever(n)}\t${escrever(v)}`), undefined); assert.deepEqual(esc.k.map((x) => x.v), [100, 7, 200]);
  assert.match(p.h('grafico', { linha: `G\t${id}\t${escrever(n)}\t${escrever(v)}`, dll: 'x' }).erro, /mudaram/); assert.deepEqual(esc.k.map((x) => x.v), [100, 7, 200]);
  // Apagado por fora: também não volta sozinho.
  pede('L'); esc.k.splice(1, 1); pede(`V\t${id}\t${escrever(n)}\t${escrever(v)}`); assert.equal(esc.k.length, 2);
  // O Premiere estoura no meio: nada fica armado para a gravação seguinte, que pode ser de outra pessoa.
  pede('L'); const era = esc.setValueAtKey; esc.setValueAtKey = () => { throw new Error('caiu'); }; n[0].txt = '55';
  assert.equal(p.h('grafico', { linha: `V\t${id}\t${escrever(n)}\t${escrever(v)}`, dll: 'x' }).ok, false); esc.setValueAtKey = era;
  assert.deepEqual([Prop.alcas.muda, Prop.alcas.pedido], [null, null]);
});

test('gráfico: um pedido de redesenho por gravação, e não um por keyframe', () => {
  const esc = new Prop('Scale', 100, Array.from({ length: 12 }, (_, i) => [i * 3, 50 + i])), k = F.clipe('a', 'x', 0, 60, { esc }), p = abrir([k]), pede = abrirGrafico(p); p.seq.sel = [k];
  const l = pede('L'), v = chaves(l), id = l[1][1], n = v.map((x) => ({ ...x, txt: String(Number(x.txt) + 5) })), linha = (a, b) => `\t${id}\t${escrever(a)}\t${escrever(b)}`;
  Prop.telas = 0; pede('V' + linha(n, v)); assert.equal(Prop.telas, 1);
  // Arrastou e voltou ao começo: nada a gravar, mas a tela precisa voltar também.
  Prop.telas = 0; pede('G' + linha(v, v)); assert.equal(Prop.telas, 1); assert.equal(esc.k[3].v, 53);
  pede('V' + linha(n, v)); Prop.telas = 0; pede('G' + linha(n, v)); assert.equal(Prop.telas, 0, 'quem redesenha é a troca do nome'); assert.equal(esc.k[3].v, 58);
});

test('gráfico: apagar todos desliga a animação, mantém o valor da agulha e volta num Ctrl+Z', () => {
  const esc = new Prop('Scale', 7, [[0, 100], [40, 200]]), k = F.clipe('a', 'x', 0, 60, { esc }), p = abrir([k]), pede = abrirGrafico(p); p.seq.sel = [k];
  const l = pede('L'), v = chaves(l), id = l[1][1], antes = Prop.agulha; Prop.agulha = 20 * Q;
  pede(`G\t${id}\t${escrever(v.slice(0, 1))}\t${escrever(v)}`); assert.equal(esc.k.length, 1); assert.equal(esc.anim, true);
  Prop.alcas.desfazer(); assert.equal(esc.k.length, 2); pede('L');
  const h = Prop.alcas.historico; pede(`G\t${id}\t\t${escrever(v)}`);
  assert.deepEqual([esc.k.length, esc.anim, esc.v, Prop.alcas.historico - h, k.name], [0, false, 150, 1, 'x']);
  Prop.alcas.desfazer(); assert.deepEqual([esc.k.length, esc.anim, esc.k[1].v], [2, true, 200]);
  Prop.agulha = antes;
});

test('outra extensão grava alças pelo $.thresholdMods.curvas', () => {
  const esc = new Prop('Scale', 100, [[0, 100], [40, 200]]), $ = {}, pr = F.clipe('a', 'x', 0, 60, { esc });
  let existe = true;
  class Arq { constructor(f) { this.exists = existe && f === 'motor.dll'; } }
  const ctx = vm.createContext({ $, app: {}, qe: {}, Time: F.Time, File: Arq, ExternalObject: function () { return Prop.alcas; } });
  vm.runInContext(fs.readFileSync(path.join(pasta, 'jsx/host.jsx'), 'utf8'), ctx);
  const c = $.thresholdMods.curvas, t = new F.Time(); t.ticks = '0';
  assert.equal(c.pronta(), false, 'sem saber onde está o motor');
  $.thresholdMods.motor({ dll: 'motor.dll' }); assert.equal(c.pronta(), true);
  const k = pr.components[1].properties[1];
  c.gravar(k, t, 5, [0, 0.2, 50, 0.7], 0);
  assert.deepEqual([...esc.k[0].a].map(Number), [0, 0.2, 50, 0.7]); assert.equal(esc.k[0].tipo, 5);
  assert.throws(() => c.gravar(k, t, 6, [0, 0.2, 50, 0.7], 0), /inv/);
  existe = false; assert.equal(c.pronta(), false);
});

test('duplicar sequência', () => {
  const p = abrir([]), $ = {};
  vm.runInNewContext(fs.readFileSync(path.join(pasta, 'mods/premiere-duplicar-sequencia/duplicar-sequencia.jsx'), 'utf8'), { $, app: p.app });
  const h = (q) => JSON.parse($.thresholdDuplicar.duplicar(q));
  assert.equal(h({ abrir: true }).nome, 'Teste Copy');
  assert.deepEqual(p.app.abertas, ['seq-2']);
  h({ abrir: false });
  assert.equal(p.app.abertas.length, 1);
});

test('todo script da interface abre sem erro de escrita', () => {
  const l = fs.readdirSync(pasta, { recursive: true }).map((f) => f.replace(/\\/g, '/')).filter((f) => /^(js|jsx|mods|testes|uxp)\/.*\.jsx?$/.test(f));
  assert.ok(l.includes('js/painel.js') && l.includes('mods/premiere-aninhar/agente.js'));
  for (const f of l) assert.doesNotThrow(() => new Function(fs.readFileSync(path.join(pasta, f), 'utf8')), f);
});

test('interface sem degradê, script do Premiere em ES3', () => {
  for (const f of ['styles/painel.css', 'js/cor.js', 'js/painel.js', 'js/vinculos.js']) assert.ok(!/gradient\(|Gradient\(/.test(fs.readFileSync(path.join(pasta, f), 'utf8')), f);
  const jsx = [...M.CATALOGO.flatMap((c) => fs.readdirSync(path.join(pasta, 'mods', c.id)).filter((f) => f.endsWith('.jsx')).map((f) => `mods/${c.id}/${f}`)), 'jsx/host.jsx'];
  assert.ok(jsx.length > 3);
  for (const f of jsx) {
    const j = fs.readFileSync(path.join(pasta, f), 'utf8');
    assert.ok(!/@|=>|\b(let|const)\b|`/.test(j), f);
    assert.ok(/^[\x00-\x7f]*$/.test(j), f);
  }
});
