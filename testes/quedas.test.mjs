// node --test testes/quedas.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const Q = createRequire(import.meta.url)('../js/quedas.js');

const campos = ['AppName', 'AppVersion', 'AppTimeStamp', 'ModuleName', 'ModuleVersion', 'ModuleTimeStamp', 'ExceptionCode', 'FaultingOffset', 'ProcessId', 'ProcessCreationTime', 'AppPath', 'ModulePath', 'IntegratorReportId', 'PackageFullName', 'PackageRelativeAppId'];
function evento({ pid = '0xe28', nasceu = '0x1dd972f1eae20ba', modulo = 'ucrtbase.dll', arquivo = 'C:\\windows\\System32\\ucrtbase.dll', semNome = false }) {
  const v = ['Adobe Premiere Pro.exe', '27.0.1.7', '00000000', modulo, '1', 'c516c2e3', 'c0000409', 'a527e', pid, nasceu, 'C:\\Program Files\\A &amp; B\\Adobe Premiere Pro.exe', arquivo, 'x', '', ''];
  return `<Event xmlns='x'><System><EventID>1000</EventID><TimeCreated SystemTime='2026-12-29T01:00:08.0315583Z'/></System><EventData>${v.map((x, i) => (x ? `<Data${semNome ? '' : ` Name='${campos[i]}'`}>${x}</Data>` : semNome ? '<Data></Data>' : `<Data Name='${campos[i]}'></Data>`)).join('')}</EventData></Event>`;
}
const sessao = 'premiere\t27.0.1\t0.2.0\n+\tpremiere-pro-theme\t1.3.0\t10\n+\tpremiere-curvas\t0.1.0\t11\n+\tpremiere-aninhar\t0.1.0\t12\n-\tpremiere-aninhar\t\t50\n', nome = '3624-1dd972f1eae20ba.txt';

test('a queda leva os mods que estavam ligados na hora', () => {
  for (const semNome of [false, true]) {
    const r = Q.cruzar([{ nome, texto: sessao }], evento({ semNome }), () => false);
    assert.deepEqual(r.apagar, [nome]);
    assert.deepEqual(r.novas, [{ quando: '2026-12-29T01:00:08.0315583Z', premiere: '27.0.1', motor: '0.2.0', onde: 'ucrtbase.dll', codigo: 'c0000409', culpado: '', mods: [{ id: 'premiere-pro-theme', versao: '1.3.0' }, { id: 'premiere-curvas', versao: '0.1.0' }] }]);
  }
});

test('fechar normalmente, Premiere aberto e número de processo repetido não viram queda', () => {
  const um = (xml, vivo = false, n = nome) => { const r = Q.cruzar([{ nome: n, texto: sessao }], xml, () => vivo); return [r.novas.length, r.apagar.length]; };
  assert.deepEqual(um(''), [0, 1]);
  assert.deepEqual(um('', true), [0, 0], 'ainda aberto: a sessão fica');
  assert.deepEqual(um(evento({ nasceu: '0x1dd972f1eae20bb' })), [0, 1], 'outro processo com o mesmo número');
  assert.deepEqual(um(evento({}), true), [1, 1], 'o número já é de outro programa, mas a queda é certa');
  assert.deepEqual(um(null), [0, 0], 'o Windows não respondeu: espera');
  assert.deepEqual(um(evento({}), false, 'leia.txt'), [0, 0]);
});

test('culpado só quando parou dentro de um arquivo nosso, deste processo', () => {
  const c = (arquivo) => Q.cruzar([{ nome, texto: sessao }], evento({ modulo: 'x.dll', arquivo }), () => false).novas[0].culpado;
  const p = 'C:\\Users\\Zé\\AppData\\Local\\ThresholdMods\\exec\\';
  assert.equal(c(p + 'premiere-curvas-3624-3.dll'), 'premiere-curvas');
  assert.equal(c(p + 'motor-3624.dll'), 'motor');
  assert.equal(c(p + 'premiere-curvas-99-3.dll'), '');
  assert.equal(c('C:\\Adobe\\premiere-curvas-3624-3.dll'), '');
});

test('ver: guarda até 20, apaga a sessão e o texto para ajuda não tem dado pessoal', async () => {
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-quedas-')), pasta = path.join(dados, 'sessoes'), pediu = [];
  const ver = (out, codigo = 0) => Q.ver({ fs, path, dados, wevtutil: 'w', apps: ['a.exe', 'b.exe'], vivo: () => false, rodar: async (e, a) => { pediu.push(a[2]); return { codigo, out }; } });
  assert.deepEqual(await ver(''), []);
  assert.equal(pediu.length, 0, 'sem sessão, nem pergunta');
  fs.mkdirSync(pasta); fs.writeFileSync(path.join(pasta, nome), sessao);
  const x = evento({ modulo: 'premiere-curvas-3624-3.dll', arquivo: 'C:\\Users\\Zé\\AppData\\Local\\ThresholdMods\\exec\\premiere-curvas-3624-3.dll' });
  await ver(x, 1);
  assert.deepEqual(fs.readdirSync(pasta), [nome], 'deu erro: tenta na próxima');
  fs.writeFileSync(path.join(dados, 'quedas.json'), JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ quando: '2026-01-' + (10 + i) }))));
  const n = await ver(x);
  assert.match(pediu.at(-1), /SystemTime>='2026-12-29T00:\d\d:\d\d\.\d{3}Z'\]\] and EventData\[Data='a\.exe' or Data='b\.exe'\]/);
  assert.deepEqual(fs.readdirSync(pasta), []);
  const l = Q.guardadas(fs, path.join(dados, 'quedas.json'));
  assert.deepEqual([l.length, l[0].culpado, l[19].quando], [20, 'premiere-curvas', '2026-01-11']);
  assert.ok(!/Zé|Users/.test(JSON.stringify(l) + Q.emTexto(n[0])));
  assert.match(Q.emTexto(n[0]), /Parou em premiere-curvas\.dll \(c0000409\)\nMods ligados: premiere-pro-theme 1\.3\.0, premiere-curvas 0\.1\.0$/);
  fs.writeFileSync(path.join(dados, 'quedas.json'), '{'); assert.deepEqual(Q.guardadas(fs, path.join(dados, 'quedas.json')), []);
  fs.rmSync(dados, { recursive: true });
});
