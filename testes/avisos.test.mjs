// node --test testes/avisos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { publica } from '../empacotar.mjs';
import { assinarAvisos, mudar } from '../avisos.mjs';
import { errosDoMudou, ler as catalogo, lerMudou } from '../catalogo.mjs';
const exige = createRequire(import.meta.url), A = exige('../js/avisos.js'), I = exige('../js/instalados.js'), M = exige('../js/mods.js');
const { privateKey: k } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), chave = publica(k), ID = 'premiere-curvas';
const assina = (b) => crypto.sign('sha256', b, { key: k, dsaEncoding: 'ieee-p1363' });
const aviso = (o) => { const t = Buffer.from(JSON.stringify({ tipo: 'primemod-avisos', numero: 5, barrados: [], ...o })); return [t, assina(t)]; };
const ler = (t, s, ultimo) => A.ler(I.conferir, crypto, chave, t, s, ultimo);

// Os casos são os do motor, lidos do código dele: o painel e ele precisam dar a mesma resposta.
test('a regra é a mesma do motor', () => {
  const rs = fs.readFileSync(new URL('../nativo/src/ficha.rs', import.meta.url), 'utf8').split('fn desligado_a_distancia')[1].split('assert_eq')[0];
  const casos = [...rs.matchAll(/\("([^"]*)", "([^"]*)", \[(\d+), (\d+), (\d+)\], (true|false)\)/g)];
  assert.ok(casos.length >= 17);
  for (const [tudo, regras, versao, a, b, c, certo] of casos) assert.equal(String(A.bate(regras, versao, [a, b, c].join('.'))), certo, tudo);
});

test('só vale com a assinatura, e nunca volta atrás', () => {
  const [t, s] = aviso({ barrados: [{ id: ID, ate: '0.3.1', motivo: { pt: ' some  com\n a curva ', en: 'loses the curve', x9: 'nao' } }] });
  assert.deepEqual(ler(t, s), { numero: 5, barrados: [{ id: ID, regra: ',0.3.1,,', motivo: { pt: 'some com a curva', en: 'loses the curve' } }] });
  const mexido = Buffer.from(t); mexido[20] ^= 1;
  assert.equal(ler(mexido, s), null); assert.equal(ler(t, assina(Buffer.from('outro'))), null); assert.equal(ler(t, Buffer.alloc(0)), null);
  assert.equal(ler(t, s, 6), null, 'mais velho que o último visto'); assert.ok(ler(t, s, 5));
  // A lista de mods tem a mesma chave: uma não pode passar pela outra.
  for (const o of [{ tipo: 'primemod-lista' }, { numero: '5' }, { barrados: {} }]) assert.equal(ler(...aviso(o)), null);
  // Entrada que não se entende não derruba as outras.
  const r = ler(...aviso({ barrados: [null, { id: '../x' }, { id: ID, ate: 'tudo' }, { id: ID, ate: 3 }, { id: 'premiere-tema', premiere: { ate: '24.6' } }] }));
  assert.deepEqual(r.barrados.map((b) => b.id + ' ' + b.regra), ['premiere-tema ,,,24.6']);
});

test('o motivo sai no idioma da pessoa', () => {
  const a = ler(...aviso({ barrados: [{ id: ID, ate: '0.3.1', motivo: { pt: 'p', en: 'e' } }, { id: 'premiere-tema', motivo: {} }] }));
  assert.deepEqual(['pt', 'en', 'ja'].map((l) => A.motivo(a, ID, '0.3.1', '27.0.1', l)), ['p', 'e', 'e']);
  assert.equal(A.motivo(a, ID, '0.3.2', '27.0.1', 'pt'), ''); assert.equal(A.motivo(a, 'premiere-tema', '1.0.0', '27.0.1', 'pt'), ''); assert.equal(A.motivo(null, ID, '0.3.1', '27.0.1', 'pt'), '');
});

test('no registro só muda o que precisa, e a regra que caiu sai', () => {
  const a = ler(...aviso({ barrados: [{ id: ID, ate: '0.1.0' }, { id: ID, de: '0.3.0', ate: '0.3.1' }, { id: 'premiere-novo' }] }));
  const m = A.noRegistro({ [ID]: { Motor: 'ligado' }, 'premiere-tema': { Barrado: ',1.0.0,,' }, 'premiere-x': {}, ['Config\\' + ID]: { Barrado: 'x' } }, a);
  assert.deepEqual(m, { 'premiere-tema': { Barrado: '' }, [ID]: { Barrado: ',0.1.0,,;0.3.0,0.3.1,,' }, 'premiere-novo': { Barrado: ',,,' } });
  assert.deepEqual(A.noRegistro({ [ID]: m[ID], 'premiere-novo': m['premiere-novo'], 'premiere-tema': { Barrado: '' } }, a), {});
  // O que vai para o registro volta igual.
  assert.equal(M.lerReg('HKEY_CURRENT_USER\\Software\\ThresholdMods\\x\r\n    Barrado    REG_SZ    ' + m[ID].Barrado + '\r\n', 'Software\\ThresholdMods').x.Barrado, m[ID].Barrado);
});

// Um https de mentira: url -> [estado, corpo ou destino].
function rede(mapa) {
  const pedidos = [];
  return { pedidos, get: (url, _, ok) => {
    const q = new EventEmitter(); q.destroy = () => {}; pedidos.push(url);
    setImmediate(() => { const [st, c] = mapa[url] || [404, '']; const r = new EventEmitter(); r.statusCode = st; r.headers = st >= 300 && st < 400 ? { location: c } : {}; r.resume = () => {}; ok(r); if (st === 200) { r.emit('data', c); r.emit('end'); } });
    return q;
  } };
}
const SITE = 'https://www.threshold-editor.com/primemod/versoes/';

test('segue o caminho até o arquivo, guarda, e confere de novo ao ler', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'avisos-')), arquivo = path.join(d, 'avisos.json'), o = { conferir: I.conferir, fs, crypto, arquivo, chave, prazo: 2000 };
  const site = (t, s) => rede({ [SITE + 'avisos.json']: [307, 'https://github.com/a'], 'https://github.com/a': [302, '/b'], 'https://github.com/b': [200, t], [SITE + 'avisos.assinatura']: [200, s] });
  try {
    const um = aviso({ barrados: [{ id: ID, ate: '0.3.1' }] });
    assert.equal((await A.buscar({ ...o, https: site(...um) })).barrados[0].id, ID);
    assert.equal(A.guardado(I.conferir, fs, crypto, arquivo, chave).numero, 5);
    // O mais velho, o sem assinatura certa e a falta de internet não mudam o que já valia.
    assert.equal(await A.buscar({ ...o, https: site(...aviso({ numero: 4 })) }), null);
    assert.equal(await A.buscar({ ...o, https: site(um[0], Buffer.alloc(64)) }), null);
    assert.equal(await A.buscar({ ...o, https: rede({}) }), null);
    assert.equal(A.guardado(I.conferir, fs, crypto, arquivo, chave).barrados.length, 1);
    // Liberar é um aviso novo sem o mod.
    assert.equal((await A.buscar({ ...o, https: site(...aviso({ numero: 6 })) })).barrados.length, 0);
    const g = JSON.parse(fs.readFileSync(arquivo, 'utf8')); g.texto = Buffer.from('{}').toString('base64'); fs.writeFileSync(arquivo, JSON.stringify(g));
    assert.equal(A.guardado(I.conferir, fs, crypto, arquivo, chave), null, 'mexido no disco');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('não sai do https, não dá voltas para sempre, não espera para sempre e não engole um arquivo enorme', async () => {
  const x = SITE + 'x', de = (m, prazo) => A.baixar(rede(m), 'x', prazo || 2000);
  assert.equal(await de({ [x]: [302, 'http://github.com/a'], 'http://github.com/a': [200, Buffer.from('a')] }), null);
  const r = rede({ [x]: [302, x] }); assert.equal(await A.baixar(r, 'x', 2000), null); assert.equal(r.pedidos.length, 6);
  assert.equal(await de({ [x]: [200, Buffer.alloc(256 * 1024 + 1)] }), null);
  assert.equal(await A.baixar({ get: () => { const q = new EventEmitter(); q.destroy = () => q.emit('error', new Error('solto')); return q; } }, 'x', 50), null);
  assert.equal(await A.baixar({ get: () => { throw new Error('sem rede'); } }, 'x', 50), null);
  assert.equal((await de({ [x]: [200, Buffer.from('ok')] })).toString(), 'ok');
});

test('o painel diz por que o mod está desligado', () => {
  const C = [{ id: ID, nome: 'Curvas', versao: '0.3.1', premiere: {}, opcoes: [] }]; M.CATALOGO.push(...C);
  try {
    const [m] = M.montar({ ['Config\\' + ID]: { Ligado: '1' }, [ID]: { Motor: 'barrado', Pid: '7' } }, '27.0', '7').filter((x) => x.id === ID);
    assert.deepEqual([m.aviso, m.acao, m.mesmo], ['Desligado pelo criador: esta versão tem um problema', 'barrado', '0.3.1']);
  } finally { M.CATALOGO.length = M.CATALOGO.length - 1; }
});

test('a nota da atualização: o que falta só incomoda uma vez por versão', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nota-')), f = path.join(d, 'n.json');
  try {
    assert.equal(A.lerNota(fs, f), null);
    // O formato do app (primemod-app, nucleo.rs, Atualizado).
    fs.writeFileSync(f, '{"mods":[{"id":"premiere-curvas","de":"0.3.1","para":"0.3.2"}],"painel":"","faltam":[{"id":"premiere-puppet","de":"0.1.0","para":"0.2.0"}],"app":"0.3.0","dispensado":""}');
    const n = A.lerNota(fs, f); assert.equal(n.mods.length, 1); assert.equal(A.falta(n), 'premiere-puppet 0.2.0;app 0.3.0');
    fs.writeFileSync(f, '{"mods":7,"faltam":[null,{}]}'); assert.deepEqual([A.lerNota(fs, f).mods, A.lerNota(fs, f).faltam, A.falta(A.lerNota(fs, f))], [[], [], '']);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('quem desliga e libera: o arquivo de origem e a assinatura', () => {
  const agora = 1000, a = mudar({ barrados: [] }, { oque: 'desligar', id: ID, ate: '0.3.1', motivo: { pt: 'some com a curva', en: 'loses the curve' } });
  const { texto, assinatura } = assinarAvisos(a, k, chave, agora); assert.equal(ler(texto, assinatura).barrados[0].regra, ',0.3.1,,');
  // De novo o mesmo mod troca a regra dele, em vez de somar; em outro Premiere, soma.
  const b = mudar(a, { oque: 'desligar', id: ID, ate: '0.3.2', motivo: { pt: 'x' } }); assert.equal(b.barrados.length, 1);
  assert.equal(mudar(b, { oque: 'desligar', id: ID, ate: '0.3.2', premiere: { de: '27.0', ate: '27.0' }, motivo: { pt: 'x' } }).barrados.length, 2);
  assert.deepEqual(mudar(b, { oque: 'liberar', id: ID }).barrados, []); assert.equal(a.barrados[0].ate, '0.3.1', 'não mexe no que recebeu');
  assert.throws(() => mudar(a, { oque: 'liberar', id: 'premiere-tema' }), /não está desligado/);
  assert.throws(() => mudar(a, { oque: 'desligar', id: ID, ate: '', motivo: { pt: 'x' } }), /versão/, 'sem limite, a versão consertada também ficaria desligada');
  assert.throws(() => mudar(a, { oque: 'desligar', id: ID, ate: '0.3.1', motivo: {} }), /motivo/);
  assert.throws(() => assinarAvisos({ barrados: [{ id: ID, ate: 'x' }] }, k, chave, agora), /não se entende/);
});

const lista = (o = {}, kk = k) => { const t = Buffer.from(JSON.stringify({ tipo: 'primemod-lista', numero: 5, mods: [{ id: ID, versao: '0.3.2', mudou: { versao: '0.3.2', textos: { pt: ['A curva  não some'], en: ['The curve stays'], x1: ['y'] } } }], ...o })); return [t, crypto.sign('sha256', t, { key: kk, dsaEncoding: 'ieee-p1363' })]; };
test('versão nova: só de mod instalado, e com o que mudou no idioma da pessoa', () => {
  const abre = (o, ultimo) => A.lerLista(I.conferir, crypto, chave, ...lista(o), ultimo), l = abre(), C = [{ id: ID, versao: '0.3.1', pasta: 'x' }, { id: 'premiere-b', versao: '0.1.0', pasta: 'x' }];
  assert.deepEqual(A.novas(l, C), [{ id: ID, de: '0.3.1', para: '0.3.2' }]); assert.equal(A.chaveDas(A.novas(l, C)), ID + ' 0.3.2');
  assert.deepEqual([A.novas(l, [{ id: ID, versao: '0.3.1' }]), A.novas(l, [{ id: ID, versao: '0.3.2', pasta: 'x' }]), A.novas(l, [{ id: ID, versao: '0.10.0', pasta: 'x' }]), A.novas(null, C)], [[], [], [], []], 'pasta de quem desenvolve, em dia, mais nova, sem lista');
  assert.deepEqual([A.mudancas(l, ID, '0.3.2', 'pt'), A.mudancas(l, ID, '0.3.2', 'de'), A.mudancas(l, ID, '0.3.1', 'pt'), A.mudancas(null, ID, '0.3.2', 'pt')], [['A curva não some'], ['The curve stays'], [], []]);
  assert.equal(abre({}, 6), null, 'mais velha'); assert.equal(abre({ tipo: 'primemod-avisos' }), null); assert.equal(abre({ mods: 3 }), null);
  const [t] = lista(); assert.equal(A.lerLista(I.conferir, crypto, chave, t, Buffer.alloc(64)), null);
  assert.deepEqual(A.mudancas(abre({ mods: [{ id: ID, versao: '0.3.2', mudou: { versao: '0.3.1', textos: { pt: ['velho'] } } }, null, { id: '../x', versao: '1' }] }), ID, '0.3.2', 'pt'), [], 'o texto de outra versão não conta');
});
test('o aviso no Premiere não se repete: uma vez por versão, e um por dia', () => {
  const dia = 86400000, e = { anunciado: '', dispensado: '', quando: 0 };
  assert.ok(A.podeAnunciar(e, 'a 1', 100 * dia)); assert.ok(!A.podeAnunciar(e, '', 100 * dia));
  const depois = { ...e, anunciado: 'a 1', quando: 100 * dia };
  assert.ok(!A.podeAnunciar(depois, 'a 1', 200 * dia), 'a mesma versão, nunca mais'); assert.ok(!A.podeAnunciar(depois, 'a 2', 100.5 * dia), 'outra, no mesmo dia'); assert.ok(A.podeAnunciar(depois, 'a 2', 101 * dia));
  assert.ok(!A.podeAnunciar({ ...e, dispensado: 'a 1' }, 'a 1', 100 * dia), 'já fechou no painel'); assert.ok(A.podeAnunciar({ ...depois, quando: 300 * dia }, 'a 2', 101 * dia), 'relógio que andou para trás não cala para sempre');
});
test('a lista guarda só a que confere, e é conferida de novo ao ler', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lista-')), arquivo = path.join(d, 'versoes.json'), o = { conferir: I.conferir, fs, crypto, arquivo, chave, prazo: 2000 }, site = (t, s) => rede({ [SITE + 'lista.json']: [200, t], [SITE + 'lista.assinatura']: [200, s] });
  try {
    assert.equal((await A.buscarLista({ ...o, https: site(...lista()) })).numero, 5);
    assert.equal(await A.buscarLista({ ...o, https: site(...lista({ numero: 4 })) }), null); assert.equal(await A.buscarLista({ ...o, https: rede({}) }), null);
    assert.equal(A.listaGuardada(I.conferir, fs, crypto, arquivo, chave).numero, 5); fs.writeFileSync(arquivo, '{"texto":"e30=","assinatura":""}'); assert.equal(A.listaGuardada(I.conferir, fs, crypto, arquivo, chave), null);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
test('mudou.json: só a última versão, curto, e com inglês', () => {
  const certo = { versao: '0.1.2', pt: ['a'], en: ['b'] };
  assert.deepEqual(errosDoMudou(certo), []); assert.equal(errosDoMudou({ versao: '1', pt: ['a', 'b'], en: ['b'], xx: ['c'] }).length, 3); assert.equal(errosDoMudou({ versao: '0.1.2', pt: ['a'] }).length, 1); assert.equal(errosDoMudou({ ...certo, pt: ['a'.repeat(201)] }).length, 1);
  for (const m of catalogo()) assert.doesNotThrow(() => lerMudou(m), m.id);
  const m = catalogo().find((x) => x.id === 'premiere-colar-arquivos'); if (lerMudou(m)) assert.equal(lerMudou(m).versao, m.versao); assert.equal(lerMudou({ ...m, versao: '99.0.0' }), undefined);
});
