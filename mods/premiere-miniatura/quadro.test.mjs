// node --test quadro.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const TB = 10160640000, T = (q) => ({ ticks: String(q * TB) }), lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length });

function monta({ tocando = false, extensao = '.jpg', zero = 0, formata = null, custa = 0, versao = '27.0.1', surge = 0, solta = 0 } = {}) {
  const S = { disco: new Set(), pediu: [], escritos: [], lidas: 0, hora: 1e6, custa }, $ = { getenv: () => 'C:\\L', sleep: (ms) => { S.hora += ms; } };
  const clipes = [{ start: T(0), end: T(100), projectItem: null, name: 'Céu "1"|b' }];
  const seq = { sequenceID: 's', timebase: String(TB), zeroPoint: String(zero * TB), end: String(100 * TB), videoDisplayFormat: 110, getPlayerPosition: () => T(5), setPlayerPosition() { S.moveu = true; }, get videoTracks() { return lista([{ clips: lista(clipes) }]); }, audioTracks: lista([]) };
  const app = { version: versao, enableQE() {}, project: { activeSequence: seq } }, qe = { project: { getActiveSequence: () => ({ player: { isPlaying: tocando }, exportFrameJPEG: (c, p) => { S.hora += S.custa; if (S.quebra) throw new Error(); S.pediu.push([c, p]); S.disco.add(p + extensao); S.gravou = S.hora; } }) } };
  class File { constructor(p) { this.p = p; } get exists() { return S.disco.has(this.p) && S.hora >= S.gravou + surge; } get length() { return this.open() ? (S.hora >= S.gravou + solta + 20 ? 12 : 9) : -1; } open() { const h = S.hora - S.gravou - solta; return h >= 0 && (h < 8 || h >= 20); } close() {} remove() { return S.disco.delete(this.p); } }
  class Time { getFormatted() { if (formata) return formata; throw new Error(); } }
  class Data { getTime() { return S.hora; } static now() { return S.hora; } }
  for (const f of ['./clipes.jsx', './quadro.jsx']) new Function('$', 'app', 'qe', 'File', 'Time', 'Date', texto(f))($, app, qe, File, Time, Data);
  const A = { script: (f, o) => async (n, d) => { S.lidas += n === 'comecar'; const r = JSON.parse($[o][n](d)); if (!r.ok) throw new Error(r.erro); return r; }, pid: () => '7', espera: async () => {}, escrever: (n, t) => S.escritos.push([n, t]) };
  new Function('Agente', 'Date', texto('./agente.js'))({ mod: (id, f) => { S.p = f(A); } }, Data);
  return S;
}
test('os clipes só são lidos de novo quando algo mudou', async () => {
  const S = monta(); await S.p['miniatura-dados']('1 1'); assert.deepEqual(S.escritos, [['miniatura-7.txt', '1 25 100 5 0 0\n0 0 100 -1\n']]);
  await S.p['miniatura-dados']('2 0'); assert.equal(S.lidas, 1); assert.match(S.escritos[1][1], /^2 25/); await S.p['miniatura-dados']('3 1'); assert.equal(S.lidas, 2);
});
test('o quadro sai no tempo certo, sem mexer na agulha, com qualquer jeito de nomear o arquivo', async () => {
  for (const extensao of ['.jpg', '', '.jpg.jpg']) {
    const S = monta({ extensao }); await S.p['miniatura-quadro']('4 1537');
    assert.deepEqual(S.pediu, [['00:01:01:12', 'C:\\L\\ThresholdMods\\miniatura-quadro-7-1']]);
    assert.deepEqual(S.escritos, [['miniatura-pronta-7.txt', `4 miniatura-quadro-7-1${extensao}\n00:01:01:12\n\n`]]); assert.ok(!S.moveu);
  }
});
test('vale o formato da sequência e o tempo inicial dela', async () => {
  const S = monta({ formata: '00;01;01;12' }); await S.p['miniatura-quadro']('1 5'); assert.equal(S.pediu[0][0], '00;01;01;12');
  const Z = monta({ zero: 25 * 3600 }); await Z.p['miniatura-quadro']('1 25'); assert.equal(Z.pediu[0][0], '01:00:01:00');
});
test('o clipe do ponto vai junto: faixa, começo, último quadro, duração e nome', async () => {
  const S = monta({ zero: 25 * 3600 }); await S.p['miniatura-dados']('1 1'); await S.p['miniatura-quadro']('1 30');
  assert.equal(S.escritos[1][1], '1 miniatura-quadro-7-1.jpg\n01:00:01:05\n0|01:00:00:00|01:00:03:24|00:00:04:00|Céu "1"|b\n');
  await S.p['miniatura-quadro']('2 100'); assert.ok(S.escritos[2][1].endsWith('\n01:00:04:00\n\n'));  // no fim dele já não é ele
});
test('tocando, nada é gerado', async () => { const S = monta({ tocando: true }); await S.p['miniatura-quadro']('1 5'); assert.deepEqual([S.pediu, S.escritos], [[], []]); });
test('o quadro que prende o Premiere faz descansar 10 vezes o que levou, e nem os clipes são lidos nesse meio tempo', async () => {
  const S = monta({ custa: 300 }), q = async (n) => { await S.p['miniatura-dados'](n + ' 1').catch(() => {}); await S.p['miniatura-quadro'](n + ' 5').catch(() => {}); return S.pediu.length; };
  assert.deepEqual([await q(1), await q(2)], [1, 2]);  // rápido: sempre
  S.custa = 900; assert.equal(await q(3), 3); const lidas = S.lidas; S.hora += 8900; assert.equal(await q(4), 3); assert.equal(S.lidas, lidas);
  S.hora += 200; S.custa = 300; assert.equal(await q(5), 4); assert.equal(S.lidas, lidas + 1); assert.equal(await q(6), 5);
});
test('três seguidas de mais de 2 s: não tenta mais nesta sessão; o que falhou também conta', async () => {
  const S = monta({ custa: 2500 }), q = async (n) => { S.hora += 26000; const t = S.hora; await S.p['miniatura-quadro'](n + ' 5').catch(() => {}); return S.hora > t; };
  assert.equal(await q(1), true); S.quebra = true; assert.equal(await q(2), true); S.quebra = false; S.custa = 100; assert.equal(await q(3), true);
  S.custa = 2500; assert.deepEqual([await q(4), await q(5), await q(6)], [true, true, true]); S.hora += 1e9; assert.equal(await q(7), false);
});
test('dois arquivos em rodízio', async () => { const S = monta(); for (const i of [1, 2, 3]) await S.p['miniatura-quadro'](i + ' 5'); assert.deepEqual(S.pediu.map((x) => x[1].slice(-1)), ['1', '0', '1']); assert.equal(S.disco.size, 2); });
test('os .jsx são ASCII', () => { for (const f of ['./clipes.jsx', './quadro.jsx']) assert.doesNotMatch(texto(f), /[^\x00-\x7f]/); });
test('no 2020 e no 24.0 a imagem é gravada depois da chamada: espera poder abrir o arquivo, e desiste se ele não vem', async () => {
  for (const versao of ['14.9.0', '24.0.0']) { const S = monta({ versao, surge: 40, solta: 120 }); await S.p['miniatura-quadro']('4 5'); assert.equal(S.escritos.length, 1, versao); assert.ok(S.hora >= 1e6 + 240 && S.hora < 1e6 + 300, String(S.hora - 1e6)); }
  const Z = monta({ versao: '14.9.0', surge: 1e9 }); await Z.p['miniatura-quadro']('4 5'); assert.deepEqual(Z.escritos, []); assert.ok(Z.hora < 1e6 + 1600);
  const N = monta({ surge: 40 }); await N.p['miniatura-quadro']('4 5'); assert.deepEqual([N.escritos, N.hora], [[], 1e6], 'no 27 não espera');
  // A mesma função nos três mods que tiram foto de um quadro.
  const f = ['./quadro.jsx', '../premiere-raio-x/raiox.jsx', '../premiere-alinhar/texto.jsx'].map((x) => /  \/\/ Qual dos nomes o Premiere gravou[\s\S]*?\n  }\n/.exec(texto(x).replace(/\r/g, ''))[0]); assert.ok(f.every((x) => x === f[0]));
});
