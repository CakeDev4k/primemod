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
    assert.deepEqual(r.apagar, [nome]); assert.ok(r.novas[0].vida >= 0 && r.novas[0].vida < 86400, 'quanto durou, em segundos: ' + r.novas[0].vida); delete r.novas[0].vida;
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

test('sem registro do Windows, vale o que o motor anotou na hora', () => {
  const de = '\\Device\\HarddiskVolume3\\Users\\Zé\\AppData\\Local\\ThresholdMods\\exec\\premiere-curvas-3624-3.dll', t = (BigInt(Date.parse('2025-12-29T01:00:08Z') + 11644473600000) * 10000n).toString(16);
  const um = (linhas, xml = '', vivo = false) => Q.cruzar([{ nome, texto: sessao + linhas }], xml, () => vivo), l = `caiu\tc0000005\t${t}\t${de}\n`;
  const [q] = um(l).novas; assert.deepEqual([q.quando, q.onde, q.codigo, q.culpado], ['2025-12-29T01:00:08.000Z', 'premiere-curvas.dll', 'c0000005', 'premiere-curvas']);
  assert.ok(!JSON.stringify(q).includes('Zé'), 'o caminho da pessoa não fica guardado');
  assert.equal(um(l, null).novas.length, 1, 'nem precisa do Windows');
  assert.deepEqual([um(l, '', true).novas.length, um(l, '', true).apagar.length], [0, 0], 'a janela de erro ainda está aberta');
  assert.deepEqual(um(`caiu\tc0000005\t${t}\t\\Device\\X\\Windows\\System32\\ntdll.dll\n`).novas.map((x) => [x.onde, x.culpado]), [['ntdll.dll', '']]);
  assert.equal(um(l, evento({})).novas[0].onde, 'ucrtbase.dll', 'com os dois, vale o do Windows');
  assert.equal(um(l + l.replace('c0000005', 'c00000fd')).novas[0].codigo, 'c00000fd');
  for (const ruim of ['caiu\n', 'caiu\tzz\t1\tx\n', 'caiu\tc0000005\t\t\n']) assert.equal(um(ruim).novas.length, 0, 'linha pela metade');
});

test('culpado só quando parou dentro de um arquivo nosso, deste processo', () => {
  const c = (arquivo) => Q.cruzar([{ nome, texto: sessao }], evento({ modulo: 'x.dll', arquivo }), () => false).novas[0].culpado;
  const p = 'C:\\Users\\Zé\\AppData\\Local\\ThresholdMods\\exec\\';
  assert.equal(c(p + 'premiere-curvas-3624-3.dll'), 'premiere-curvas');
  assert.equal(c(p + 'motor-3624.dll'), 'motor');
  assert.equal(c(p + 'premiere-curvas-99-3.dll'), '');
  assert.equal(c('C:\\Adobe\\premiere-curvas-3624-3.dll'), '');
});

test('depois de uma queda com culpado, só ele fica de fora', () => {
  const ids = ['a', 'b', 'c'], reg = { a: { Estado: 'carregando' }, b: { Estado: 'carregando' }, c: { Estado: 'ligado' }, d: { Estado: 'carregando' } };
  assert.deepEqual(Q.depois([{ culpado: 'a' }], reg, ids), { a: { Estado: 'seguro', Motivo: 'queda' }, b: { Estado: 'desligado' } });
  const duvida = { Duvida: '1' };
  assert.deepEqual(Q.depois([{ culpado: '' }], reg, ids), { a: duvida, b: duvida }, 'sem culpado, o modo seguro vale para todos os que entravam');
  assert.deepEqual(Q.depois([{ culpado: 'a' }, { culpado: '' }], reg, ids), { a: { Estado: 'seguro', Motivo: 'queda' }, b: duvida });
  assert.deepEqual(Q.depois([{ culpado: 'motor' }], reg, ids), { a: duvida, b: duvida }); assert.deepEqual(Q.depois([], reg, ids), {});
});

test('duas quedas seguidas logo ao abrir, sem culpado: a próxima abertura fica sem os mods, uma vez', () => {
  const t = Date.parse('2026-12-30T12:00:00Z'), q = (min, o) => ({ quando: new Date(t - min * 60000).toISOString(), mods: [{ id: 'x' }], culpado: '', vida: 40, ...o });
  assert.equal(Q.emLaco([q(1)], [q(1), q(4)], t), true);
  assert.equal(Q.emLaco([], [q(1), q(4)], t), false, 'sem queda nova: os mods voltam');
  for (const l of [[q(1)], [q(1), q(60)], [q(1, { vida: 900 }), q(4)], [q(1, { culpado: 'x' }), q(4)], [q(1, { mods: [] }), q(4)], [q(30), q(33)], [q(1), { quando: '2026-01-01' }]]) assert.equal(Q.emLaco([q(1)], l, t), false, JSON.stringify(l));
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

test('travou e foi fechado: conta como travamento, e a queda de verdade vale mais', () => {
  const t = (vivo, mais = '') => Q.cruzar([{ nome, texto: sessao }], `<Event xmlns='x'><System><EventID>1002</EventID><TimeCreated SystemTime='2026-12-29T01:00:08.0315583Z'/></System><EventData><Data Name='AppName'>Adobe Premiere Pro.exe</Data><Data>27.0.1.7</Data><Data>0xe28</Data><Data>0x1dd972f1eae20ba</Data><Data>4294967295</Data><Data>C:\\x.exe</Data></EventData></Event>` + mais, () => vivo);
  assert.deepEqual([t(false).novas[0].codigo, t(false).novas[0].culpado], ['travou', '']);
  assert.deepEqual([t(true).novas.length, t(true).apagar.length], [0, 0], 'ainda aberto: pode voltar');
  assert.equal(t(false, evento({})).novas[0].codigo, 'c0000409');
  assert.match(Q.emTexto(t(false).novas[0]), /Parou de responder/);
});

test('os arquivos de um Premiere que já fechou saem, os de um aberto e os que são da pessoa ficam', () => {
  const seus = ['expressoes.json', 'expressoes-antigas.txt', 'icones-faixas.json', 'solo-video.json', 'puppet-registro.txt', 'quedas.json', 'relatos.json', 'log.txt', 'faixas.txt', 'fala.txt', 'pedidos', 'exec', 'instalados'];
  const velhos = ['solo-video-10.txt', 'minimapa-agulha-10.txt', 'miniatura-quadro-10-1.jpg', 'desfazer-nest-10-3.fazer', 'expressoes-sinais-10.txt', 'troca-10.txt'], vivos = velhos.map((n) => n.replace('-10', '-20')); let perguntou = 0;
  assert.deepEqual(Q.sobras([...seus, ...velhos, ...vivos], (p) => { perguntou++; return p === 20; }), velhos); assert.equal(perguntou, 2, 'uma pergunta por Premiere');
  assert.equal(Q.sobras(Array.from({ length: 900 }, (_, i) => `selos-${i + 100}.txt`), () => false).length, 200, 'aos poucos');
});
