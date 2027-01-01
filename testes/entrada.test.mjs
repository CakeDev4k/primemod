// node --test testes/entrada.test.mjs     (não usa o Premiere)
// Por onde o motor entra: o script do Premiere primeiro, e o gancho do Windows só se ele não der conta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function sistema(codigos, host, prazo = 8000) {
  const feito = [], w = { process: { env: { LOCALAPPDATA: 'C:\\dados', SystemRoot: 'C:\\Windows' }, pid: 1 }, console: { log: (t) => feito.push('disse ' + t) }, clearTimeout,
    setTimeout: (f, ms) => { if (ms === 1500) feito.push('esperou'); else assert.equal(ms, prazo); return setTimeout(f, 30); }, Mods: { MAC: false, CATALOGO: [] }, Conferencia: createRequire(import.meta.url)('../js/conferencia.js'), Base: { host: async (n, d) => { feito.push(n + ' ' + d.dll); return host(); } },
    require: (n) => (n === 'child_process' ? { execFile: (exe, a, o, f) => { feito.push(['carregar', ...a].join(' ')); const c = codigos.shift(); f(c ? Object.assign(new Error('x'), { code: c }) : null, '4321\n'); } } : n === 'path' ? path.win32 : n === 'fs' ? fs : { tmpdir: () => '' }) };
  w.window = w; w.__adobe_cep__ = { getSystemPath: () => 'file:///C:/painel', getHostEnvironment: () => '{"appVersion":"27.0.1"}' };
  vm.runInContext(fs.readFileSync(path.join(raiz, 'js/sistema.js'), 'utf8'), vm.createContext(w));
  return { carregar: w.Sistema.carregar, pid: w.Sistema.pid, feito };
}
const DLL = 'motorEntra C:\\dados\\ThresholdMods\\exec\\motor-4321.dll';

test('o script põe o motor, e o gancho não é usado', async () => {
  const s = sistema([7, 0], () => ({}));
  assert.equal(await s.carregar(), 0); assert.equal(s.pid(), '4321');
  assert.deepEqual(s.feito, ['carregar --copia', DLL, 'carregar'], 'a segunda chamada só confere: o motor já está dentro');
});

test('script com erro, ou preso numa janela aberta: o gancho entra no lugar', async () => {
  const erro = sistema([7, 0], () => { throw new Error('motor'); }); assert.equal(await erro.carregar(), 0); assert.deepEqual(erro.feito, ['carregar --copia', DLL, 'disse motor: motor', 'esperou', 'carregar']);
  const preso = sistema([7, 4], () => new Promise(() => {})); assert.equal(await preso.carregar(), 4); assert.deepEqual(preso.feito, ['carregar --copia', DLL, 'disse motor: o script demorou', 'esperou', 'carregar']);
});

test('já dentro, sem janela ou motor incompleto: nada é tentado', async () => {
  for (const c of [0, 2, 3, 4, 6]) { const s = sistema([c], () => assert.fail('chamou o script')); assert.equal(await s.carregar(), c); assert.deepEqual(s.feito, ['carregar --copia']); }
});

// A tabela de ganchos do Windows é curta e de todos os programas da sessão. Um mod vive dentro do Premiere: não precisa pôr o nome dele lá.
test('nenhum mod ocupa a tabela de ganchos do Windows', () => {
  let ganchos = 0;
  const olha = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'target') olha(f); continue; } if (!/\.(cpp|h)$/.test(e.name) || e.name === 'teste.cpp') continue;
    const t = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
    for (const m of t.matchAll(/SetWindowsHookEx[AW]?\s*\(([^,]+),([^,]+),([^,]+),/g)) { ganchos++; assert.equal(m[3].trim(), 'nullptr', path.relative(raiz, f) + ': ' + m[0]); }
    assert.doesNotMatch(t, /WINEVENT_INCONTEXT/, path.relative(raiz, f)); } };
  for (const d of ['mods', 'nativo/compat', 'efeitos']) olha(path.join(raiz, d));
  assert.ok(ganchos > 5, 'não achei os ganchos: o teste não olhou nada');
});
