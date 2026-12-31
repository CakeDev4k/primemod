// O relatório de problema: o que vai, o que nunca vai, e quando pergunta. Não usa a internet.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import { EventEmitter } from 'node:events'; import { createRequire } from 'node:module';
const R = createRequire(import.meta.url)('../js/relato.js');
const queda = { quando: '2026-12-31T12:00:00.000Z', premiere: '26.5.0', motor: '0.3.0', onde: 'premiere-curvas.dll', codigo: 'c0000005', culpado: 'premiere-curvas', mods: [{ id: 'premiere-curvas', versao: '0.3.0' }] };
const DIA = 86400000, T = Date.parse(queda.quando);

test('sem permissão, os dados do PC nem existem no pacote', () => {
  const r = R.montar(R.daQueda(queda), { id: 'x', mensagem: '', contato: ' ', pc: null });
  assert.ok(!('specs' in r) && !('contact' in r)); assert.equal(r.kind, 'crash'); assert.equal(r.modVersion, '0.3.0'); assert.deepEqual(r.mods, [{ id: 'premiere-curvas', version: '0.3.0' }]);
  assert.deepEqual(R.montar(R.daQueda(queda), { id: 'x', pc: { cpu: 'y' } }).specs, { cpu: 'y' });
  assert.equal(R.daQueda({ ...queda, codigo: 'travou', culpado: '' }).kind, 'hang');
});
test('o nome da pessoa sai dos caminhos', () => {
  const r = R.montar({ kind: 'manual' }, { id: 'x', mensagem: 'C:\\Users\\Maria Silva\\a.dll, /Users/jose/b' });
  assert.equal(r.message, 'C:\\Users\\...\\a.dll, /Users/.../b'); assert.ok(R.emTexto(r).includes('"kind": "manual"'));
});
test('pergunta uma vez por queda, e só das recentes', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'relato-')), 'r.json');
  assert.equal(R.pendente([queda], R.lerVistos(fs, f), T + DIA), queda); assert.equal(R.pendente([queda], {}, T + 8 * DIA), null);
  R.marcar(fs, f, R.chaveQueda(queda), 'dispensado'); assert.equal(R.pendente([queda], R.lerVistos(fs, f), T + DIA), null);
  for (let i = 0; i < 230; i++) R.marcar(fs, f, 'k' + i, 'enviado'); assert.equal(Object.keys(R.lerVistos(fs, f)).length, 200);
  fs.writeFileSync(f, 'quebrado'); assert.deepEqual(R.lerVistos(fs, f), {}); fs.rmSync(path.dirname(f), { recursive: true });
});
test('mod que falhou é o ligado, deste Premiere, com erro: versão sem suporte não conta', () => {
  const c = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, versao: '1' })), l = { Ligado: '1' };
  const reg = { 'Config\\a': l, 'Config\\b': l, 'Config\\c': l, 'Config\\d': { Ligado: '0' }, 'Config\\e': l, a: { Pid: '7', Motor: 'erro' }, b: { Pid: '7', Motor: 'versao' }, c: { Pid: '6', Motor: 'erro' }, d: { Pid: '7', Motor: 'erro' }, e: { Pid: '7', Motor: 'ligado' } };
  assert.deepEqual(R.falhas(reg, c, '7', '26.5', '0.3').map((f) => [f.mod, f.code, f.mods.length]), [['a', 'erro', 4]]); assert.deepEqual(R.falhas(reg, c, '', '26.5', '0.3'), []);
});
test('o envio responde sempre, com o site no ar, cheio, fora ou mudo', async () => {
  const falso = (como) => ({ request: (o, f) => { const q = new EventEmitter(); q.destroy = () => {}; q.end = (b) => { assert.equal(o.headers['Content-Length'], b.length); if (como === 'cai') setImmediate(() => q.emit('error', new Error('x'))); else if (como) setImmediate(() => f({ statusCode: como, resume() {} })); }; return q; } });
  assert.deepEqual(await Promise.all([200, 429, 500, 'cai', 0].map((c) => R.mandar(falso(c), { message: 'ação' }, 60))), ['ok', 'muitos', 'erro', 'erro', 'erro']);
  assert.equal(await R.mandar({ request() { throw new Error('x'); } }, {}, 60), 'erro');
  assert.match(R.novoId(crypto), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
