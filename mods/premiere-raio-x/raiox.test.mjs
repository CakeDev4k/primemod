// node --test raiox.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), C = require('./peso.js'), Idioma = require('../../js/idioma.js'), texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
Idioma.por(JSON.parse(texto('./idiomas.json')));
const cl = (ini, fim, o = {}) => { const c = { ini, fim, tipo: 'video', px: 1920 * 1080, veloz: false, efeitos: [], ...o }; c.chute = C.chute(c); return c; };

test('o chute: 4K pesa mais que HD, e estabilizar mais que recortar', () => {
  assert.ok(cl(0, 1, { px: 3840 * 2160 }).chute > 3 * cl(0, 1).chute);
  const com = (n, m = '') => cl(0, 1, { efeitos: [[n, m]] }).chute;
  assert.ok(com('Warp Stabilizer', 'AE.ADBE SubspaceStabilizer') > com('Desfoque gaussiano') && com('Desfoque gaussiano') > com('Efeito qualquer') && com('Efeito qualquer') > com('Crop'));
  assert.deepEqual(C.partes(cl(0, 1, { px: 3840 * 2160, efeitos: [['Lumetri Color', '']] })).map((p) => p[0]), ['vídeo 4K', 'Lumetri Color']);
});
test('pontos: todo clipe aparece em algum, dentro dele, e sem passar do limite', () => {
  const cs = [cl(0, 1000), cl(100, 110), cl(500, 600, { efeitos: [['Glow', '']] }), cl(2000, 2001)], ps = C.pontos(cs, 24);
  cs.forEach((c, i) => assert.ok(ps.some((p) => p.quem.includes(i)), 'clipe ' + i));
  for (const p of ps) for (const j of p.quem) assert.ok(p.q >= cs[j].ini && p.q < cs[j].fim);
  assert.ok(ps.every((p) => p.quem.length)); assert.equal(C.pontos(cs, 2).length, 2); assert.ok(C.pontos(cs, 1)[0].quem.includes(2));
  const muitos = Array.from({ length: 4000 }, (_, i) => cl(i * 10, i * 10 + 15)), t = Date.now(); assert.equal(C.pontos(muitos, 60).length, 60); assert.ok(Date.now() - t < 1500);
});
test('culpa: quem está nos quadros lentos leva, o fundo de todos é inocentado', () => {
  // 0 é o fundo; 1 parecia leve e é lento de verdade; 2 parecia pesado e não é.
  const cs = [cl(0, 300), cl(0, 100, { px: 0, tipo: 'outro' }), cl(100, 200, { efeitos: [['Glow', '']] })];
  const v = C.culpa(cs, [{ quem: [0, 1], ms: 400 }, { quem: [0, 2], ms: 60 }, { quem: [0], ms: 50 }]);
  assert.ok(v[1] > 200 && v[1] > 5 * v[2] && v[1] > 5 * v[0], v.join());
  const r = C.resumo(cs, v); assert.equal(r.clipes[0].i, 1); assert.equal(r.clipes[0].barra, 1);
});
test('tudo igual: ninguém pesa; nenhum número quebrado', () => {
  const cs = [cl(0, 10), cl(10, 20)], v = C.culpa(cs, [{ quem: [0], ms: 0 }, { quem: [1], ms: 0 }]);
  assert.ok(v.every(Number.isFinite)); assert.deepEqual(C.resumo(cs, v), { clipes: [], efeitos: [] });
});
test('efeitos somam entre clipes', () => {
  const cs = [cl(0, 100, { efeitos: [['Lumetri Color', '']] }), cl(100, 200, { efeitos: [['Lumetri Color', ''], ['Glow', '']] })], r = C.resumo(cs, C.culpa(cs, [{ quem: [0], ms: 100 }, { quem: [1], ms: 200 }]));
  assert.deepEqual(r.efeitos.map((e) => [e.nome, e.n]), [['Glow', 1], ['Lumetri Color', 2]]); assert.ok(r.efeitos.reduce((s, e) => s + e.parte, 0) <= 1);
});

// Um Premiere de mentira. custo(quadro): ms daquele quadro.
function monta(faixas, { custo = () => 50, tocando = false } = {}) {
  const S = { escritos: [], hora: 1e6, avisos: [], mediu: [], arquivos: new Set() }, $ = { getenv: () => 'C:\\L' }, tb = 254016000000 / 25, clipes = [];
  const lista = (a) => Object.defineProperty(a, 'numItems', { value: a.length });
  const nova = (c, i) => {
    const comp = (matchName, displayName = matchName) => ({ matchName, displayName });
    const o = { nodeId: 'n' + clipes.length, name: c.nome, start: { ticks: String(c.ini * tb) }, end: { ticks: String(c.fim * tb) }, disabled: !!c.fora, getSpeed: () => c.veloz || 1, isAdjustmentLayer: () => !!c.ajuste, isMGT: () => false,
      projectItem: c.texto ? null : { nodeId: 'p' + c.nome, isSequence: () => !!c.nest, isMulticamClip: () => false, getMediaPath: () => 'C:\\m\\' + c.nome, getProjectMetadata: () => '<x>VideoInfo>3840 x 2160 (1.0)<' },
      components: lista([comp('AE.ADBE Opacity'), comp('AE.ADBE Motion'), ...(c.efeitos || []).map((e) => comp('AE.' + e, e))]), setSelected: () => { S.escolhido = c.nome; }, desligado: c.desligado };
    clipes.push(o); return o;
  };
  const fs2 = faixas.map((f) => ({ isMuted: () => !!f.muda, clips: lista((f.l || f).map(nova)) })); fs2.numTracks = fs2.length;
  const seq = { sequenceID: 's', timebase: String(tb), end: String(900 * tb), zeroPoint: '0', videoTracks: fs2, getSelection: () => [], setPlayerPosition: (t) => { S.agulha = Number(t) / tb; } };
  const q = { player: { isPlaying: tocando }, exportFrameJPEG: (cod, p) => { const [h, m, s, f] = cod.split(':').map(Number), n = ((h * 60 + m) * 60 + s) * 25 + f; S.mediu.push(n); S.hora += custo(n); S.arquivos.add(p + '.jpg'); },
    getVideoTrackAt: (t) => ({ numItems: fs2[t].clips.length, getItemAt: (i) => { const c = fs2[t].clips[i]; return { type: 'Clip', start: c.start, numComponents: c.components.length, getComponentAt: (j) => ({ matchName: c.components[j].matchName, enabled: c.components[j].displayName !== c.desligado }) }; } }) };
  class Data { getTime() { return S.hora; } static now() { return S.hora; } }
  class Arq { constructor(p) { this.p = p; } get exists() { return S.arquivos.has(this.p); } remove() { return S.arquivos.delete(this.p); } }
  new Function('$', 'app', 'qe', 'Time', 'File', 'Date', texto('./raiox.jsx'))($, { enableQE() {}, project: { activeSequence: seq } }, { project: { getActiveSequence: () => q } }, class { getFormatted() { return ''; } }, Arq, Data);
  const A = { t: Idioma.t, script: (f, o) => async (n, d) => { const r = JSON.parse($[o][n](d)); if (!r.ok) throw new Error(r.erro); return r; }, pid: () => 7, espera: async () => { if (S.noMeio) S.noMeio(); }, opcoes: async () => ({ pontos: '24' }), escrever: (n, t) => S.escritos.push(t), ferramentas: { avisa: (t) => S.avisos.push(t) } };
  new Function('Agente', 'PesoContas', texto('./agente.js'))({ mod: (id, f) => { S.p = f(A); } }, C);
  S.roda = async (idioma) => { S.p['raiox-medir'](idioma); for (let i = 0; i < 400 && !/^(pronto|erro)/.test(S.escritos.at(-1) || ''); i++) await new Promise((f) => setTimeout(f, 1)); return S.escritos.at(-1); };
  return S;
}
test('do começo ao fim: acha o lento, diz o motivo e leva a agulha até ele', async () => {
  const S = monta([[{ nome: 'base.mp4', ini: 0, fim: 300 }], [{ nome: 'lento|1.mp4', ini: 100, fim: 200, efeitos: ['Glow'] }]], { custo: (q) => (q >= 100 && q < 200 ? 300 : 40) });
  const r = (await S.roda()).split('\n');
  assert.match(r[0], /^pronto\|Quadro mais lento: 300 ms\. Mais leve: 40 ms$/); assert.match(r[1], /^c\|0\|\d+\|1000\|2\|lento 1\.mp4\|Glow e vídeo 4K$|^c\|0\|\d+\|1000\|2\|lento 1\.mp4\|vídeo 4K e Glow$/);
  assert.match(S.escritos.join(''), /medindo\|1\|3/); assert.equal(S.arquivos.size, 0);
  await S.p['raiox-ir']('0'); assert.equal(S.escolhido, 'lento|1.mp4'); assert.ok(S.agulha >= 100 && S.agulha < 200);
  await S.p['raiox-ir']('99'); assert.deepEqual(S.avisos, []);
});
test('fala o idioma do menu, e o nome do efeito fica como o Premiere diz', async () => {
  const nova = () => monta([[{ nome: 'base.mp4', ini: 0, fim: 300 }], [{ nome: 'b.mp4', ini: 100, fim: 200, efeitos: ['Glow'] }]], { custo: (q) => (q >= 100 && q < 200 ? 300 : 40) });
  const en = await nova().roda('0'), es = await nova().roda('2'), pt = await nova().roda('1');
  assert.match(en, /^pronto\|Slowest frame: 300 ms\. Lightest: 40 ms/); assert.match(en, /Glow and video 4K|video 4K and Glow/); assert.doesNotMatch(en, /vídeo| e |Quadro/);
  assert.match(es, /^pronto\|Fotograma más lento: 300 ms\. Más ligero: 40 ms/); assert.match(pt, /^pronto\|Quadro mais lento/);
  assert.match(await monta([[]]).roda('0'), /^erro\|This sequence has no/); assert.match(await monta([[{ nome: 'a.mp4', ini: 0, fim: 9 }]], { tocando: true }).roda('2'), /^erro\|Detén/);
  // Todo erro que o script diz tem tradução.
  const erros = [...(texto('./raiox.jsx') + texto('./agente.js')).matchAll(/new Error\((["'])(.*?)\1\)/g)].map((m) => JSON.parse('"' + m[2].replace(/"/g, '\\"') + '"'));
  assert.ok(erros.length >= 6); for (const e of erros) assert.ok(Idioma.tem(e), e);
});
test('não conta clipe desligado, faixa apagada nem efeito desligado', async () => {
  const S = monta([[{ nome: 'a.mp4', ini: 0, fim: 100, efeitos: ['Glow', 'Lumetri'], desligado: 'Glow' }, { nome: 'b.mp4', ini: 100, fim: 200, fora: true }], { muda: true, l: [{ nome: 'c.mp4', ini: 200, fim: 300 }] }], { custo: (q) => 40 + q });
  assert.doesNotMatch(await S.roda(), /b\.mp4|c\.mp4|Glow/); assert.ok(S.mediu.every((q) => q < 100));
});
test('tocando ou sem clipe: diz o porquê', async () => {
  assert.match(await monta([[{ nome: 'a.mp4', ini: 0, fim: 9 }]], { tocando: true }).roda(), /^erro\|Pare o vídeo/); assert.match(await monta([[]]).roda(), /^erro\|Esta sequência/);
});
test('medir de novo não pega o quadro que o Premiere já montou e guardou', async () => {
  // O quadro repetido sai em 5 ms, como no Premiere 2020 de verdade: o clipe pesado pareceria o mais leve.
  const visto = new Set(), S = monta([[{ nome: 'leve.png', ini: 0, fim: 125 }, { nome: 'pesado.png', ini: 125, fim: 250, efeitos: ['Mosaic'] }, { nome: 'curto.png', ini: 250, fim: 252 }]], { custo: (n) => { const ja = visto.has(n); visto.add(n); return ja ? 5 : n >= 125 && n < 250 ? 400 : 40; } });
  for (let i = 0; i < 6; i++) { const r = await S.roda(); assert.match(r, /\nc\|0\|\d+\|1000\|1\|pesado\.png/, `${i}: ${r}`); S.escritos.length = 0; }
  assert.ok(S.mediu.every((n) => n >= 0 && n < 252));
});
test('fechar no meio para de medir', async () => {
  const S = monta([Array.from({ length: 20 }, (_, i) => ({ nome: i + '.mp4', ini: i * 10, fim: i * 10 + 10 }))]); S.noMeio = () => { if (S.mediu.length > 4) S.p['raiox-parar'](); };
  S.p['raiox-medir'](); await new Promise((f) => setTimeout(f, 60)); assert.ok(S.mediu.length < 8, S.mediu.length); assert.doesNotMatch(S.escritos.at(-1), /pronto/);
});
test('o menu.h é o mesmo do Alinhar, e o .jsx é ASCII', () => { assert.equal(texto('./menu.h'), texto('../premiere-alinhar/menu.h')); assert.doesNotMatch(texto('./raiox.jsx'), /[^\x00-\x7f]/); });
