// node --test colar.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), T = 254016000000, Q = T / 25;

// Um Premiere de mentira: faixas com clipes em ordem, projeto com itens, e o que foi mexido.
function premiere({ video = [[]], audio = [[]], alvoV = 0, travada = -1, agulha = 10, itens = {}, recusa = [], semFaixa = false } = {}) {
  const clipe = (a, b, nome = 'velho') => ({ nome, start: { ticks: String(a * T) }, end: { ticks: String(b * T) }, sel: nome === 'velho', setSelected(v) { this.sel = v; } });
  const faixa = (l, i, v) => { const c = l.map(([a, b]) => clipe(a, b)); const f = { clips: c, isLocked: () => v && i === travada, isTargeted: () => !v || i === alvoV,
    overwriteClip(item, t) { const a = Number(t) / T, b = a + item.dura; for (const x of c) assert.ok(Number(x.end.ticks) <= a * T || Number(x.start.ticks) >= b * T, 'apagou um clipe'); c.push(clipe(a, b, item.nome)); c.sort((x, y) => x.start.ticks - y.start.ticks); lista(c); } }; lista(c); return f; };
  const lista = (l) => { Object.defineProperty(l, 'numItems', { value: l.length, configurable: true }); Object.defineProperty(l, 'numTracks', { value: l.length, configurable: true }); return l; };
  const V = lista(video.map((l, i) => faixa(l, i, true))), A = lista(audio.map((l, i) => faixa(l, i, false)));
  const projeto = [], bins = [], importados = [];
  const novo = (f) => { const d = itens[path.basename(f)] || {}; return { nome: path.basename(f), dura: d.dura || 4, sons: d.sons, getAudioChannelMapping: () => ({ audioClipsNumber: d.sons || 1 }), getMediaPath: () => f, isOffline: () => !!d.offline, getInPoint: () => ({ ticks: '0' }), getOutPoint: () => ({ ticks: String((d.dura || 4) * T) }), getProjectMetadata: () => d.meta || '<VideoInfo>1920 x 1080</VideoInfo><AudioInfo>48000 Hz</AudioInfo>' }; };
  const s = { timebase: String(Q), videoTracks: V, audioTracks: A, pos: agulha * T, getPlayerPosition: () => ({ ticks: String(s.pos) }), setPlayerPosition(t) { s.pos = Number(t); }, getSelection: () => [...V, ...A].flatMap((f) => f.clips.filter((c) => c.sel)),
    overwriteClip(item, t, v, a) { V[v].overwriteClip(item, t.ticks); for (let i = 0; i < (item.sons || 1); i++) A[a + i].overwriteClip(item, t.ticks); } };
  const root = { children: lista(bins), createBin(n) { const b = { type: 2, name: n }; bins.push(b); lista(bins); return b; }, findItemsMatchingMediaPath: (f) => projeto.filter((i) => i.getMediaPath().toLowerCase().includes(f.toLowerCase())) };
  const app = { enableQE() {}, project: { path: 'C:\\p\\a.prproj', rootItem: root, activeSequence: s, importFiles([f], mudo, bin) { assert.equal(mudo, true); assert.equal(bin.name, 'Colados'); importados.push(f); if (!recusa.includes(path.basename(f))) projeto.push(novo(f)); } } };
  const qe = { project: { getActiveSequence: () => ({ addTracks(v, em, a, tipo, emA) { if (semFaixa) return; for (let i = 0; i < v; i++) V.splice(em, 0, faixa([], V.length, true)); for (let i = 0; i < (a || 0); i++) A.splice(emA, 0, faixa([], A.length, false)); lista(V); lista(A); } }) } };
  const $ = {}; new Function('$', 'app', 'qe', 'Time', texto('./colar.jsx'))($, app, qe, class { });
  const onde = (F) => F.flatMap((f, i) => f.clips.filter((c) => c.nome !== 'velho').map((c) => `${i}:${c.nome}@${c.start.ticks / T}-${c.end.ticks / T}`));
  return { chama: (n, d) => JSON.parse($.thresholdColar[n](d)), s, V, A, app, importados, projeto, novo, bins, v: () => onde(V), a: () => onde(A) };
}
const img = (n) => ({ f: 'C:\\m\\' + n, tipo: 'imagem' }), vid = (n) => ({ f: 'C:\\m\\' + n, tipo: 'video' }), som = (n) => ({ f: 'C:\\m\\' + n, tipo: 'som' });

test('entra na agulha, na faixa livre, fica selecionado e leva a agulha ao fim', () => {
  const P = premiere({ video: [[[0, 60]], []] });
  assert.deepEqual(P.chama('colar', { itens: [img('a.png')] }), { ok: true, postos: 1, falhas: [] });
  assert.deepEqual([P.v(), P.a(), P.s.pos / T], [['1:a.png@10-14'], [], 14]);
  assert.deepEqual(P.s.getSelection().map((c) => c.nome), ['a.png']);
});
test('não apaga o que está antes, depois nem na faixa travada; sem lugar, cria a faixa', () => {
  assert.deepEqual((() => { const P = premiere({ video: [[[0, 60]], [[12, 20]], [[5, 10], [14, 20]]] }); P.chama('colar', { itens: [img('a.png')] }); return P.v(); })(), ['2:a.png@10-14'], 'cabe justo entre dois');
  assert.deepEqual((() => { const P = premiere({ video: [[[0, 60]], []], travada: 1 }); P.chama('colar', { itens: [img('a.png')] }); return [P.v(), P.V.length]; })(), [['2:a.png@10-14'], 3]);
  assert.deepEqual((() => { const P = premiere({ video: [[], []], alvoV: 1 }); P.chama('colar', { itens: [img('a.png')] }); return P.v(); })(), ['1:a.png@10-14'], 'começa na faixa alvo');
  const P = premiere({ video: [[[0, 60]]], semFaixa: true }); assert.deepEqual(P.chama('colar', { itens: [img('a.png')] }), { ok: true, postos: 0, falhas: [0] });
});
test('vários entram um depois do outro, e um ruim não leva os outros', () => {
  const P = premiere({ itens: { 'b.mp4': { dura: 7 } }, recusa: ['ruim.mp4'], audio: [[[0, 60]]] });
  assert.deepEqual(P.chama('colar', { itens: [img('a.png'), vid('ruim.mp4'), vid('b.mp4'), som('c.wav')] }), { ok: true, postos: 3, falhas: [1] });
  assert.deepEqual([P.v(), P.a(), P.s.pos / T], [['0:a.png@10-14', '0:b.mp4@14-21'], ['1:b.mp4@14-21', '1:c.wav@21-25'], 25]);
  assert.equal(P.bins.length, 1);
});
test('gravação com várias faixas de som: cada uma numa faixa vazia, sem cobrir a trilha', () => {
  const P = premiere({ itens: { 'obs.mkv': { sons: 3 } }, audio: [[], [[0, 60]], []] });
  assert.deepEqual(P.chama('colar', { itens: [vid('obs.mkv')] }), { ok: true, postos: 1, falhas: [] });
  assert.deepEqual(P.a(), ['2:obs.mkv@10-14', '3:obs.mkv@10-14', '4:obs.mkv@10-14']);
});
test('vídeo sem som não ocupa nem cria faixa de áudio', () => {
  const P = premiere({ itens: { 'm.mp4': { meta: '<VideoInfo>1920 x 1080</VideoInfo>' } }, audio: [[[0, 60]]] }); P.chama('colar', { itens: [vid('m.mp4')] });
  assert.deepEqual([P.v(), P.a(), P.A.length], [['0:m.mp4@10-14'], [], 1]);
});
test('o que já está no projeto não é importado de novo; um nome parecido não engana', () => {
  const P = premiere(); P.projeto.push(P.novo('C:\\m\\a.png.bak'), P.novo('C:\\m\\A.PNG'));
  P.chama('colar', { itens: [img('a.png')] }); assert.deepEqual([P.importados, P.v()], [[], ['0:A.PNG@10-14']]);
});
test('sem sequência, diz o que falta', () => { const P = premiere(); P.app.project.activeSequence = null; assert.deepEqual(P.chama('colar', { itens: [] }), { ok: false, erro: 'Abra uma sequência para colar' }); });

function agente(resposta = {}) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'colar-')), pedidos = [], avisos = []; let h;
  const A = { script: () => async (n, d) => { if (n === 'projeto') return { caminho: resposta.semProjeto ? '' : '\\\\?\\' + path.join(t, 'p.prproj') }; pedidos.push(d.itens); return { falhas: resposta.falhas || [] }; }, ferramentas: { avisa: (x) => avisos.push(x) } };
  new Function('Agente', 'require', texto('./agente.js'))({ mod: (_, f) => { h = f(A); } }, createRequire(import.meta.url));
  return { t, pedidos, avisos, cola: h['colar-arquivos'], fim: () => fs.rmSync(t, { recursive: true, force: true }) };
}
test('a imagem vai para a pasta do projeto, e a temporária sai', async () => {
  const X = agente(), n = path.join(X.t, 'colado.png');
  for (let i = 0; i < 2; i++) { fs.writeFileSync(n, 'png' + i); await X.cola('imagem\n' + n); }
  const l = X.pedidos.flat(); assert.equal(l.length, 2); assert.notEqual(l[0].f, l[1].f, 'duas no mesmo segundo');
  l.forEach((x, i) => { assert.equal(path.dirname(x.f), path.join(X.t, 'PrimeMod', 'Colados')); assert.equal(fs.readFileSync(x.f, 'utf8'), 'png' + i); assert.equal(x.tipo, 'imagem'); });
  await new Promise((f) => setTimeout(f, 60)); assert.ok(!fs.existsSync(n)); assert.deepEqual(X.avisos, []); X.fim();
});
test('arquivos: ordem do nome, tipo certo, pasta e projeto ficam de fora, e o temporário é guardado', async () => {
  const X = agente({ falhas: [0] }), f = (n) => { const p = path.join(X.t, n); fs.writeFileSync(p, n); return p; };
  fs.mkdirSync(path.join(X.t, 'pasta'));
  await X.cola(['arquivos', f('10.mp4'), f('2.wav'), f('1.jpg'), path.join(X.t, 'pasta'), f('x.prproj'), f('y.avif'), path.join(X.t, 'sumiu.png')].join('\r\n'));
  assert.deepEqual(X.pedidos[0].map((x) => [path.basename(x.f), x.tipo]), [['1.jpg', 'imagem'], ['2.wav', 'som'], ['10.mp4', 'video']]);
  assert.ok(X.pedidos[0][0].f.includes('Colados'), 'estava na pasta temporária');
  assert.deepEqual(X.avisos, ['Não deu para colar: pasta, x.prproj, y.avif e mais 2']); X.fim();
  const fixo = new URL('./agente.js', import.meta.url), Y = agente(), aqui = path.resolve(process.platform === 'win32' ? fixo.pathname.slice(1).replaceAll('%20', ' ') : fixo.pathname), real = decodeURIComponent(aqui);
  await Y.cola('arquivos\n' + real); assert.equal(Y.pedidos[0][0].f, real, 'fora da temporária, vale o original'); Y.fim();
});
test('erros viram aviso, e o pedido seguinte ainda funciona', async () => {
  const X = agente({ semProjeto: true }), n = path.join(X.t, 'a.png'); fs.writeFileSync(n, 'x');
  await X.cola('falhou'); await X.cola('imagem\n' + n);
  assert.match(X.avisos[0], /ler a imagem/); assert.match(X.avisos[1], /Salve o projeto/); X.fim();
});
test('o .jsx é só ASCII, e achar.h é a mesma da Timeline suave', () => {
  assert.match(texto('./colar.jsx'), /^[\x00-\x7f]*$/);
  assert.equal(texto('./achar.h'), texto('../premiere-icones-faixas/achar.h'));
});
