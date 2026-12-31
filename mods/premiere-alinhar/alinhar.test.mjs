// node --test alinhar.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), C = require('./contas.js'), P = require('../../js/parenting.js'), texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const perto = (a, b, m) => a.flat().forEach((v, i) => assert.ok(Math.abs(v - b.flat()[i]) < 1e-6, `${m || ''} ${JSON.stringify(a)} devia ser ${JSON.stringify(b)}`));
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'alinhar-')); fs.mkdirSync(path.join(pasta, 'ThresholdMods')); test.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
const L = (o = {}) => ({ W: 1920, H: 1080, ex: 1, ey: 1, r: 0, anc: [.5, .5], ...o });
const O = { W: 1920, H: 1080, tela: false, margem: 0 };

test('a caixa segue escala, âncora e rotação', () => {
  const v = (l, w, h, pos) => Object.values(C.caixa(l, w, h, pos));
  perto(v(L(), 200, 100, [.5, .5]), [860, 1060, 490, 590]);
  perto(v(L({ ex: .5, ey: 2, anc: [0, 0] }), 200, 100, [0, 0]), [0, 100, 0, 200]);
  perto(v(L({ r: 90 }), 200, 100, [.5, .5]), [910, 1010, 440, 640]);
  perto(v(L({ r: 90, anc: [0, 0] }), 200, 100, [.5, .5]), [860, 960, 540, 740]);
  perto(v(L({ ex: -1 }), 200, 100, [.5, .5]), [860, 1060, 490, 590]);  // espelhada
});
const cx = (x0, x1, y0 = 0, y1 = 10) => ({ x0, x1, y0, y1 });
test('um clipe se alinha com a tela, e a margem conta', () => {
  const um = [cx(100, 300, 50, 150)];
  perto(C.mover('esq', um, O), [[-100, 0]]); perto(C.mover('dir', um, O), [[1620, 0]]); perto(C.mover('meio-x', um, O), [[760, 0]]);
  perto(C.mover('topo', um, O), [[0, -50]]); perto(C.mover('base', um, O), [[0, 930]]); perto(C.mover('tela', um, O), [[760, 440]]);
  perto(C.mover('esq', um, { ...O, margem: .1 }), [[92, 0]]); perto(C.mover('base', um, { ...O, margem: .1 }), [[0, 822]]);
  perto(C.mover('meio-x', um, { ...O, margem: .1 }), [[760, 0]]);
});
test('vários se alinham entre eles, ou com a tela se a pessoa quis', () => {
  const l = [cx(100, 300), cx(200, 250), cx(400, 900)];
  perto(C.mover('esq', l, { ...O, margem: .1 }), [[0, 0], [-100, 0], [-300, 0]]); perto(C.mover('dir', l, O), [[600, 0], [650, 0], [0, 0]]);
  perto(C.mover('meio-x', l, O), [[300, 0], [275, 0], [-150, 0]]); perto(C.mover('esq', l, { ...O, tela: true }), [[-100, 0], [-200, 0], [-400, 0]]);
});
test('distribuir: o mesmo vão entre tamanhos diferentes, sem mexer nas pontas e em qualquer ordem', () => {
  perto(C.mover('espaco-x', [cx(700, 1000), cx(0, 100), cx(120, 320)], O), [[0, 0], [0, 0], [180, 0]]);
  perto(C.mover('espaco-y', [cx(0, 9, 0, 100), cx(0, 9, 110, 210), cx(0, 9, 500, 600)], O), [[0, 0], [0, 140], [0, 0]]);
  const l = [cx(0, 100), cx(30, 130), cx(50, 150)], d = C.mover('espaco-x', l, O); perto(d, [[0, 0], [-5, 0], [0, 0]]);  // não cabem: a mesma sobreposição
  assert.throws(() => C.mover('espaco-x', [cx(0, 1), cx(2, 3)], O), /três/);
});

// Um TIFF como o do Premiere: RGBA, sem compressão, em tiras. pinta(x, y) diz o alfa.
function tiff(W, H, pinta, { le = true, tira = 3 } = {}) {
  const n = Math.ceil(H / tira), tags = [[256, 3, [W]], [257, 3, [H]], [258, 3, [8, 8, 8, 8]], [259, 3, [1]], [273, 4, null], [277, 3, [4]], [278, 3, [tira]], [284, 3, [1]]], ini = 10 + tags.length * 12 + 4, px = ini + 8 + n * 4, b = Buffer.alloc(px + W * H * 4);
  const n2 = (v, p) => (le ? b.writeUInt16LE(v, p) : b.writeUInt16BE(v, p)), n4 = (v, p) => (le ? b.writeUInt32LE(v, p) : b.writeUInt32BE(v, p));
  b.write(le ? 'II' : 'MM', 'latin1'); n2(42, 2); n4(8, 4); n2(tags.length, 8);
  tags.forEach(([t, tipo, v], i) => { const q = 10 + i * 12, l = v || Array.from({ length: n }, (_, k) => px + k * tira * W * 4), onde = v ? ini : ini + 8; n2(t, q); n2(tipo, q + 2); n4(l.length, q + 4); const larg = tipo === 3 ? 2 : 4, p = l.length * larg > 4 ? onde : q + 8; if (p === onde) n4(onde, q + 8); l.forEach((x, k) => (tipo === 3 ? n2 : n4)(x, p + k * larg)); });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) b[px + (y * W + x) * 4 + 3] = pinta(x, y);
  return b;
}
const bloco = (x0, x1, y0, y1, forca = 255) => (x, y) => (x >= x0 && x < x1 && y >= y0 && y < y1 ? forca : 0);
const lados = (v) => [v.x0, v.x1, v.y0, v.y1];
test('a foto diz onde o texto está: transparência, sombra fraca, tiras e a ordem dos bytes', () => {
  for (const le of [true, false]) for (const tira of [1, 3, 10]) perto([lados(C.visivel(tiff(20, 10, bloco(4, 15, 2, 9), { le, tira })))], [[.2, .75, .2, .9]]);
  const sombra = tiff(20, 10, (x, y) => Math.max(bloco(4, 10, 2, 5)(x, y), bloco(4, 14, 2, 8, 40)(x, y))); perto([lados(C.visivel(sombra))], [[.2, .5, .2, .5]]);
  perto([lados(C.visivel(tiff(20, 10, bloco(4, 10, 2, 5, 20))))], [[.2, .5, .2, .5]]);  // o clipe inteiro quase transparente
  assert.equal(C.visivel(tiff(20, 10, () => 0)), null); assert.throws(() => C.visivel(Buffer.alloc(40)), /TIFF/);
});
test('texto que passa da tela: cada lado vem da foto em que ele aparece', () => {
  const v = C.visivel(tiff(20, 10, bloco(0, 6, 2, 5))), d = C.empurrao(v); assert.deepEqual(d, [.5, 0]);  // de verdade começa em -4
  perto([lados(C.junta(v, C.visivel(tiff(20, 10, bloco(6, 16, 2, 5))), d))], [[-.2, .3, .2, .5]]);
  assert.deepEqual(C.empurrao(C.visivel(tiff(20, 10, bloco(3, 20, 4, 10)))), [-.5, -.5]);
  assert.equal(C.empurrao(C.visivel(tiff(20, 10, bloco(0, 20, 2, 5)))), null); assert.equal(C.empurrao(C.visivel(tiff(20, 10, bloco(3, 6, 2, 5)))), null);
});

function monta(clipes, { opcoes = {}, torto = false, fotos = [] } = {}) {
  const S = { avisos: [], por: [], desfez: 0, pediu: [] }, mapa = new Map(clipes.map((c) => [c.id, c]));
  const A = {
    host: async (n, d) => {
      if (n === 'parSelecao') return { seq: 's', agulha: S.agulha || '0', clipes: clipes.map((c) => ({ id: c.id, nome: c.id })) };
      if (n === 'parDesfazer') { S.desfez++; return {}; }
      if (n === 'parValores') { S.leu = d; return { v: [[.25, .5]] }; }
      return { clipe: { nome: d.id, W: 1920, H: 1080, ini: '100', fim: '200', inp: '50', quadro: '10', tam: '200 x 100 (1.0)', ajuste: false, pixel: '1.0', mov: { pos: { v: [.5, .5] } }, ...mapa.get(d.id).c } };
    },
    pid: () => 7, script: () => async (n, d) => { S.pediu.push(d); const f = fotos.shift(); if (typeof f === 'object' && !Buffer.isBuffer(f)) return f; fs.writeFileSync(path.join(pasta, 'ThresholdMods', d.nome + '.tif'), f); return { arquivo: d.nome + '.tif' }; },
    opcoes: async () => ({ alvo: 'auto', margem: '0', ...opcoes }),
    ferramentas: { avisa: (t) => S.avisos.push(t), jsx: async (n, d) => { if (n === 'ancLer') return L(mapa.get(d.id).l); S.por.push(d); return { torto }; } },
  };
  new Function('Agente', 'AlinharContas', 'Parenting', 'require', 'process', texto('./agente.js'))({ mod: (id, f) => { S.faz = f(A).alinhar; } }, C, P, require, { env: { LOCALAPPDATA: pasta } });
  return S;
}
test('um clipe: a Posição muda, a âncora é regravada igual', async () => {
  const S = monta([{ id: 'a', l: { anc: [.2, .3] } }]); await S.faz('esq');
  assert.equal(S.por.length, 1); assert.deepEqual(S.por[0].itens[0].anc, [.2, .3]); perto([S.por[0].itens[0].d], [[-(960 - 40) / 1920, 0]]);
});
test('animado: vale o ponto da agulha, preso dentro do clipe', async () => {
  for (const [agulha, de] of [['150', '100'], ['5', '50'], ['900', '140']]) { const S = monta([{ id: 'a', c: { mov: { pos: { k: [] } } } }]); S.agulha = agulha; await S.faz('meio-x'); assert.equal(S.leu.de, de); perto([S.por[0].itens[0].d], [[.25, 0]]); }
});
test('quem já está no lugar não entra, e sem nada a mudar nada é gravado', async () => {
  const S = monta([{ id: 'a' }]); await S.faz('tela'); assert.deepEqual([S.por, S.avisos], [[], []]);
  const Z = monta([{ id: 'a' }, { id: 'b', c: { mov: { pos: { v: [.6, .5] } } } }]); await Z.faz('esq'); assert.deepEqual(Z.por[0].itens.map((i) => i.id), ['b']);
});
test('texto: o tamanho vem da foto, no quadro da agulha, e a foto some do disco', async () => {
  const S = monta([{ id: 't', c: { tam: 'seq' } }], { fotos: [tiff(20, 10, bloco(4, 10, 2, 5))] }); S.agulha = '157'; await S.faz('esq');
  assert.deepEqual(S.avisos, []); assert.equal(S.pediu[0].quadro, 15); perto([S.por[0].itens[0].d], [[-.2, 0]]); assert.deepEqual(fs.readdirSync(path.join(pasta, 'ThresholdMods')), []);
  const M = monta([{ id: 'a' }, { id: 't', c: { tam: 'seq' } }], { fotos: [tiff(20, 10, bloco(4, 10, 2, 5))] }); await M.faz('esq'); perto([M.por[0].itens[0].d], [[-(860 - 384) / 1920, 0]]); assert.equal(M.por[0].itens.length, 1);  // junto com uma imagem
});
test('texto cortado pela borda: empurra, mede, desfaz e só então alinha', async () => {
  const S = monta([{ id: 't', c: { tam: 'seq' } }], { fotos: [tiff(20, 10, bloco(0, 6, 2, 5)), tiff(20, 10, bloco(6, 16, 2, 5))] }); await S.faz('esq');
  assert.equal(S.desfez, 1); perto(S.por.map((p) => p.itens[0].d), [[.5, 0], [.2, 0]]);
});
test('texto que não aparece, ou sem foto: diz e não muda nada', async () => {
  for (const [f, diz] of [[tiff(20, 10, () => 0), /não aparece no ponto da agulha/], [{ escondida: true }, /não aparece/], [{ arquivo: '' }, /não gerou/]]) { const S = monta([{ id: 't', c: { tam: 'seq' } }], { fotos: [f] }); await S.faz('esq'); assert.match(S.avisos[0], diz); assert.equal(S.por.length, 0); }
});
test('filho, ajuste e seleção vazia: diz o porquê e não mexe em nenhum', async () => {
  for (const [c, diz] of [[{ efeito: {} }, /Alinhe o pai/], [{ camada: true }, /camada de ajuste/], [{ mov: null }, /sumiu/], [{ pixel: '1.33' }, /pixel quadrado/]]) { const S = monta([{ id: 'x' }, { id: 'a', c }]); await S.faz('esq'); assert.match(S.avisos[0], diz); assert.equal(S.por.length, 0); }
  const S = monta([]); await S.faz('esq'); assert.match(S.avisos[0], /Selecione/); await S.faz('qualquer'); assert.equal(S.avisos.length, 1);
});
// Quem desfaz é o ancPor, na mesma chamada. Outro Ctrl+Z daqui levaria o último passo da pessoa.
test('a animação saiu torta: avisa, sem um segundo Ctrl+Z', async () => {
  const S = monta([{ id: 'a' }], { torto: true }); await S.faz('esq'); assert.equal(S.desfez, 0); assert.match(S.avisos[0], /Desfiz/);
  const T = monta([{ id: 't', c: { tam: 'seq' } }], { torto: true, fotos: [tiff(20, 10, bloco(0, 6, 2, 5))] }); await T.faz('dir'); assert.equal(T.desfez, 0); assert.match(T.avisos[0], /Desfiz/);
});
test('sempre com a tela, com margem', async () => { const S = monta([{ id: 'a' }, { id: 'b' }], { opcoes: { alvo: 'tela', margem: '10' } }); await S.faz('esq'); perto(S.por[0].itens.map((i) => i.d), [[(192 - 860) / 1920, 0], [(192 - 860) / 1920, 0]]); });
