// node --test testes/instalados.test.mjs     (depois de build.ps1; não usa o Premiere)
// Pacote, lista e pasta instalada, com uma chave feita só para o teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ler as doProjeto } from '../catalogo.mjs';
import { porEfeito } from './efeito-falso.mjs';
import { empacotar, empacotarMac, publica, novaChave } from '../empacotar.mjs';
const require = createRequire(import.meta.url), I = require('../js/instalados.js');
const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url))), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-inst-'));
const par = () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey, k = par(), chave = publica(k), AN = 'premiere-aninhar', TEMA = 'premiere-pro-theme';

// O bin de verdade, com a chave do teste no lugar da do projeto.
const bin = path.join(tmp, 'bin'); fs.mkdirSync(path.join(bin, 'mods'), { recursive: true });
for (const d of ['', 'mods']) for (const f of fs.readdirSync(path.join(raiz, 'bin', d), { withFileTypes: true })) if (f.isFile()) fs.copyFileSync(path.join(raiz, 'bin', d, f.name), path.join(bin, d, f.name));
{
  const b = fs.readFileSync(path.join(bin, 'motor.dll')), i = b.indexOf(fs.readFileSync(path.join(raiz, 'chave-publica.txt'), 'utf8').trim());
  assert.ok(i > 0, 'rode build.ps1');
  b.write(chave, i); fs.writeFileSync(path.join(bin, 'motor.dll'), b); fs.writeFileSync(path.join(bin, 'motor.sha256'), I.sha(crypto, b));
}
const { AEX, MARCA } = porEfeito(bin);
const pac = path.join(tmp, 'pacote');
empacotar(pac, k, { bin, chave });
test.after(() => fs.rmSync(tmp, { recursive: true }));

const le = (ch = chave, pasta = path.join(pac, 'mods')) => I.ler({ fs, path, crypto, pasta, chave: ch });
const todos = (p) => fs.readdirSync(p, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(p, path.join(f.parentPath, f.name)).replace(/\\/g, '/'));
function com(f, muda, faz) { const era = fs.readFileSync(f); try { fs.writeFileSync(f, muda(Buffer.from(era))); faz(); } finally { fs.writeFileSync(f, era); } }
const vira = (b) => { b[b.length >> 1] ^= 1; return b; };

test('o pacote: painel sem mods nem testes, e os mods iguais aos do projeto', () => {
  const p = todos(path.join(pac, 'painel'));
  assert.ok(p.includes('bin/motor.dll') && p.includes('LICENCA') && p.includes('CSXS/manifest.xml'));
  assert.deepEqual(p.filter((f) => /^(mods|testes|nativo|bin\/mods)\//.test(f) || /\.(pem|mjs|cpp)$/.test(f)), []);
  const { mods, paletas } = le();
  const limpo = ({ pasta, arquivos, ...m }) => m;
  assert.deepEqual(mods.map(limpo), doProjeto().map(({ bibliotecas, ...m }) => m));
  assert.equal(paletas.length, 15);
  assert.throws(() => empacotar(pac, k, { bin, chave }), /vazia/);
  assert.throws(() => empacotar(path.join(tmp, 'x'), par(), { bin, chave }), /não é a chave/);
  for (const f of todos(pac)) assert.ok(!fs.readFileSync(path.join(pac, f)).includes(os.userInfo().username), f);
});

test('lacre, assinatura ou arquivo trocado: o mod não vale, e os outros seguem', () => {
  const d = path.join(pac, 'mods', AN), vale = () => le().mods.find((m) => m.id === AN);
  assert.equal(vale().nome, 'Aninhar como no After');
  for (const f of ['lacre.txt', 'lacre.assinatura', 'mod.json']) com(path.join(d, f), vira, () => {
    assert.deepEqual([vale().nome, vale().opcoes, vale().pasta], [AN, [], undefined], f);
    assert.equal(le().mods.filter((m) => m.pasta).length, doProjeto().length - 1);
  });
  com(path.join(d, 'agente.js'), vira, () => assert.throws(() => I.arquivo({ fs, path, crypto }, vale(), 'agente.js'), /trocado/));
  const m = vale();
  assert.throws(() => I.arquivo({ fs, path, crypto }, m, 'lacre.txt'), /trocado/, 'arquivo fora do lacre');
  assert.throws(() => I.arquivo({ fs, path, crypto }, m, 'constructor'));
  // Um lacre verdadeiro na pasta de outro mod.
  const o = path.join(tmp, 'troca', TEMA); fs.mkdirSync(o, { recursive: true });
  for (const f of fs.readdirSync(d)) fs.copyFileSync(path.join(d, f), path.join(o, f));
  assert.equal(le(chave, path.dirname(o)).mods[0].pasta, undefined);
  for (const ch of ['0'.repeat(128), '', publica(par())]) assert.ok(le(ch).mods.every((x) => !x.pasta), 'sem a chave certa, nada entra');
});

test('efeito: vai no lacre do mod e na lista, e só se saiu deste código', () => {
  const P = 'premiere-puppet', d = path.join(pac, 'mods', P), l = I.lerLacre(fs.readFileSync(path.join(d, 'lacre.txt'), 'utf8')), lista = JSON.parse(fs.readFileSync(path.join(pac, 'lista.json'), 'utf8'));
  assert.deepEqual(fs.readFileSync(path.join(d, 'PuppetPrime.aex')), fs.readFileSync(AEX));
  assert.equal(l.arquivos['PuppetPrime.aex'], I.sha(crypto, fs.readFileSync(AEX)));
  assert.deepEqual(lista.mods.filter((m) => m.efeito).map((m) => [m.id, m.efeito]), [['premiere-texto-animado', 'TextMotion'], [P, 'PuppetPrime']]);
  let n = 0; const faz = () => empacotar(path.join(tmp, 'e' + ++n), k, { bin, chave });
  com(AEX, vira, () => assert.throws(faz, /não é deste código/));
  com(MARCA, (b) => { b[0] ^= 1; return b; }, () => assert.throws(faz, /não é deste código/));
  const era = fs.readFileSync(MARCA); fs.unlinkSync(MARCA); assert.throws(faz, /montar\.ps1/); fs.writeFileSync(MARCA, era);
});

test('lista: trocada, sem assinatura ou antiga não vale', () => {
  const t = fs.readFileSync(path.join(pac, 'lista.json')), s = fs.readFileSync(path.join(pac, 'lista.assinatura')), l = I.lerLista(crypto, chave, t, s, 0);
  assert.equal(l.mods.length, doProjeto().length);
  for (const m of l.mods) assert.equal(I.sha(crypto, fs.readFileSync(path.join(pac, 'mods', m.id, 'lacre.txt'))), m.lacre);
  for (const [f, h] of Object.entries(l.painel.arquivos)) assert.equal(I.sha(crypto, fs.readFileSync(path.join(pac, 'painel', f))), h);
  assert.deepEqual(Object.keys(l.painel.arquivos).sort(), todos(path.join(pac, 'painel')).sort());
  assert.ok(I.lerLista(crypto, chave, t, s, l.numero));
  for (const r of [[vira(Buffer.from(t)), s, 0], [t, vira(Buffer.from(s)), 0], [t, Buffer.alloc(64), 0], [t, Buffer.alloc(0), 0], [t, s, l.numero + 1]]) assert.equal(I.lerLista(crypto, chave, ...r), null);
  // Assinado de verdade, mas é outra coisa.
  const d = path.join(pac, 'mods', AN);
  assert.throws(() => { const r = I.lerLista(crypto, chave, fs.readFileSync(path.join(d, 'lacre.txt')), fs.readFileSync(path.join(d, 'lacre.assinatura')), 0); if (!r) throw new Error('nada'); });
});

test('painel assinado: só passa se é o mesmo, mais a assinatura; e o app entra na lista', () => {
  const s = path.join(tmp, 'assinado'), app = path.join(tmp, 'PrimeMod_0.2.0_x64-setup.exe'); let n = 0;
  for (const f of todos(path.join(pac, 'painel'))) { fs.mkdirSync(path.dirname(path.join(s, f)), { recursive: true }); fs.copyFileSync(path.join(pac, 'painel', f), path.join(s, f)); }
  const faz = (o) => { const d = path.join(tmp, 'p' + ++n); empacotar(d, k, { bin, chave, assinado: s, ...o }); return JSON.parse(fs.readFileSync(path.join(d, 'lista.json'), 'utf8')); };
  assert.throws(() => faz(), /não tem assinatura/);
  fs.mkdirSync(path.join(s, 'META-INF')); fs.writeFileSync(path.join(s, 'META-INF', 'signatures.xml'), 'x'); fs.writeFileSync(app, 'app');
  const l = faz({ app });
  assert.ok(l.painel.arquivos['META-INF/signatures.xml']);
  assert.deepEqual(l.app, { versao: '0.2.0', arquivo: path.basename(app), sha256: I.sha(crypto, 'app') });
  fs.writeFileSync(path.join(s, 'a-mais.js'), ''); assert.throws(() => faz(), /a mais/); fs.unlinkSync(path.join(s, 'a-mais.js'));
  com(path.join(s, 'js', 'painel.js'), vira, () => assert.throws(() => faz(), /diferente/));
});

test('Mac: o painel do Parenting e os efeitos que houver, e nenhum mod do Windows', () => {
  const m = path.join(tmp, 'mac'), dele = path.join(m, 'com.threshold.modspremiere'), por = (f, b) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }; let n = 0;
  const faz = (o) => { const d = path.join(tmp, 'mac' + ++n); empacotarMac(d, k, { pasta: m, chave, ...o }); return [d, JSON.parse(fs.readFileSync(path.join(d, 'lista.json'), 'utf8'))]; };
  por(path.join(dele, 'CSXS', 'manifest.xml'), '<ExtensionManifest ExtensionBundleVersion="0.9.1">'); assert.throws(() => faz(), /gravador\.ccx/);
  por(path.join(dele, 'gravador.ccx'), 'z'); por(path.join(dele, '.DS_Store'), 'x');
  assert.deepEqual(faz()[1].mods, [], 'sem nenhum efeito, vai só o painel');
  por(path.join(dele, 'mac', 'catalogo.js'), 'window.CATALOGO = [{"nome":"Alinhar","idiomas":{"en":{"Alinhar":"Align","outro":"x"}}}];\n');
  // Um .plugin com os dois processadores, no formato que o Mac usa.
  const gordo = (...tipos) => { const b = Buffer.alloc(8 + tipos.length * 20); b.writeUInt32BE(0xcafebabe, 0); b.writeUInt32BE(tipos.length, 4); tipos.forEach((t, i) => b.writeUInt32BE(t, 8 + i * 20)); return b; };
  const p = path.join(m, 'efeitos', 'PuppetPrime.plugin', 'Contents'), bin = path.join(p, 'MacOS', 'PuppetPrime');
  por(path.join(p, 'Info.plist'), '<key>CFBundleShortVersionString</key><string>0.1.0</string>'); por(bin, gordo(0x0100000c)); assert.throws(() => faz(), /Intel/);
  por(bin, gordo(0x01000007, 0x0100000c)); assert.throws(() => faz(), /assinatura simples/);
  por(path.join(p, '_CodeSignature', 'CodeResources'), 'c'); por(path.join(m, 'PrimeMod_0.2.0_universal.dmg'), 'd');
  const [d, l] = faz({ app: path.join(m, 'PrimeMod_0.2.0_universal.dmg') }), lacre = fs.readFileSync(path.join(d, 'mods', 'efeito-puppet', 'lacre.txt'), 'utf8');
  assert.equal(l.tipo, 'primemod-lista-mac'); assert.deepEqual(l.mods.map((x) => [x.id, x.efeito, x.versao, x.lacre]), [['efeito-puppet', 'PuppetPrime', '0.1.0', I.sha(crypto, lacre)]]);
  assert.match(lacre, /^primemod-mod 1\nid=efeito-puppet\nversao=0\.1\.0\nsistema=mac\narquivo:PuppetPrime\.plugin\/Contents\/Info\.plist=/);
  assert.equal(lacre.match(/^arquivo:/gm).length, 3); assert.deepEqual(Object.keys(l.painel.arquivos).sort(), ['CSXS/manifest.xml', 'gravador.ccx', 'mac/catalogo.js']);
  assert.deepEqual(l.painel.ferramentas, [{ nome: 'Alinhar', idiomas: { en: { Alinhar: 'Align' } } }]);
  assert.equal(l.app.arquivo, 'PrimeMod_0.2.0_universal.dmg'); assert.throws(() => faz({ app: path.join(p, 'Info.plist') }), /PrimeMod_/);
  // O painel do Windows não aceita a lista do Mac: cada sistema tem a dele.
  assert.throws(() => { const r = I.lerLista(crypto, chave, fs.readFileSync(path.join(d, 'lista.json')), fs.readFileSync(path.join(d, 'lista.assinatura')), 0); if (!r) throw new Error('nada'); });
});

test('chave nova: com senha, fora do projeto e nunca por cima', () => {
  const r = path.join(tmp, 'projeto'), f = path.join(tmp, 'chave.pem'), senha = 'uma senha de teste'; fs.mkdirSync(r);
  assert.throws(() => novaChave(path.join(r, 'x.pem'), senha, r), /dentro do projeto/);
  assert.throws(() => novaChave(f, 'curta', r), /12/);
  novaChave(f, senha, r);
  assert.match(fs.readFileSync(f, 'utf8'), /ENCRYPTED/);
  assert.equal(fs.readFileSync(path.join(r, 'chave-publica.txt'), 'utf8').trim(), publica(crypto.createPrivateKey({ key: fs.readFileSync(f), passphrase: senha })));
  assert.throws(() => novaChave(f, senha, r), /EEXIST/);
});

test('no painel: sem bin/mods, o catálogo e as cores vêm dos instalados', () => {
  const dados = path.join(tmp, 'dados'), inst = path.join(dados, 'ThresholdMods', 'instalados'); fs.mkdirSync(inst, { recursive: true });
  for (const id of [AN, TEMA]) { fs.mkdirSync(path.join(inst, id)); for (const f of fs.readdirSync(path.join(pac, 'mods', id))) fs.copyFileSync(path.join(pac, 'mods', id, f), path.join(inst, id, f)); }
  const abre = (antes) => {
    const w = { console, Buffer, process: { env: { LOCALAPPDATA: dados } }, require, __adobe_cep__: { getSystemPath: () => 'file:///' + encodeURI(path.join(pac, 'painel').replace(/\\/g, '/')) }, ...antes }; w.window = w;
    vm.createContext(w);
    for (const f of ['instalados.js', 'mods.js']) vm.runInContext(fs.readFileSync(path.join(pac, 'painel', 'js', f), 'utf8'), w);
    return w;
  };
  const w = abre({});
  assert.deepEqual([...w.Mods.CATALOGO].map((m) => m.nome), ['Tema', 'Aninhar como no After']); assert.equal(w.PALETAS.length, 15);
  const d = abre({ CATALOGO: [{ id: AN, nome: 'o daqui', premiere: {}, opcoes: [] }] });
  assert.deepEqual([...d.Mods.CATALOGO].map((m) => m.nome), ['o daqui', 'Tema'], 'quem desenvolve vê o que montou');
});
