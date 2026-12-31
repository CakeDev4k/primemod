// node --test icones.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('./tipos.js'), texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length }), S = (s) => ({ seconds: s });
let nodes = 0;
const midia = (caminho, dura = 0, mais = {}) => ({ nodeId: String(++nodes), getMediaPath: () => caminho, getInPoint: () => S(0), getOutPoint: () => S(dura), ...mais });
const clipe = (item, a = 0, b = 10, mais = {}) => ({ start: S(a), end: S(b), projectItem: item, components: lista([]), ...mais });
const texto_ = (a, b) => clipe(null, a, b, { components: lista([{ matchName: 'AE.ADBE Opacity' }, { matchName: 'AE.ADBE Text' }]) });
const faixa = (nome, ...cs) => ({ name: nome, clips: lista(cs) });

function monta(video, audio, { lento = 0, guardado } = {}) {
  const Q = { escritos: {}, vezes: 0, hora: 1e6, chamadas: 0 }, $ = { locale: 'pt_BR' };
  const seq = (id, v, a) => ({ sequenceID: id, get videoTracks() { return lista(v); }, get audioTracks() { return lista(a); } });
  const app = { project: { activeSequence: seq('s1', video, audio) } }; let hora = 0;
  class Relogio { getTime() { return (hora += lento); } }
  new Function('$', 'app', 'Date', texto('./faixas.jsx'))($, app, Relogio);
  const A = { relogio: (ms, f) => { Q.passo = f; Q.pediu = 0; return () => { Q.pediu++; }; }, script: () => async (n, d) => { Q.chamadas++; const r = JSON.parse($.thresholdIcones[n](d)); if (!r.ok) throw new Error(r.erro); return r; }, pid: () => '7', espera: async (ms) => { Q.hora += ms; }, escrever: (n, t) => { Q.vezes++; Q.escritos[n] = t; } };
  const mod = { fs: { readFileSync: () => { if (!guardado) throw new Error('ENOENT'); return guardado; } }, path: { join: (...l) => l.join('/') } };
  new Function('Agente', 'Date', 'require', 'process', 'window', texto('./agente.js'))({ mod: (id, f) => { Q.p = f(A); } }, { now: () => Q.hora }, (n) => mod[n], { env: { LOCALAPPDATA: 'x' } }, { IconesTipos: T });
  Q.passa = async (ms = 700) => { Q.hora += ms; Q.passo(); await new Promise((f) => setTimeout(f, 5)); return Q.escritos['icones-faixas-7.txt']; };
  Q.escolhe = (t) => { Q.p['icones-faixas-tipo'](Q.escritos['icones-faixas-7.txt'].split(' ')[0] + ' ' + t); return Q.escritos['icones-faixas-7.txt']; };
  return Object.assign(Q, { app, seq, video, audio, guardado: () => Q.escritos['icones-faixas.json'] });
}
const VIDEO = () => [faixa('Video 1', clipe(midia('C:\\v\\a.mp4'), 0, 60), clipe(midia('C:\\v\\b.png'), 60, 65)), faixa('Video 2', clipe(midia('C:\\v\\c.PNG'))), faixa('Video 3', texto_(0, 5)),
  faixa('Video 4', clipe(midia('', 0, { isAdjustmentLayer: () => true }))), faixa('Video 5', clipe(midia('', 0, { isSequence: () => true }))), faixa('Video 6'), faixa('Video 7', clipe(midia('C:\\t\\Titulo.aegraphic')))];

test('cada faixa de vídeo ganha o tipo do que ocupa mais tempo nela; a vazia, nenhum', async () => {
  assert.equal(await monta(VIDEO(), []).passa(), '1 pt\nVvitan.t\nA\n');
});
test('o som: o nome da faixa manda, depois a pasta e o arquivo, e por fim a duração', async () => {
  const m = (c, s) => clipe(midia(c, s)), a = [
    faixa('Audio 1', m('C:\\v\\camera.mp4', 60)), faixa('Audio 2', m('D:\\Músicas\\x\\faixa 3.wav', 180)), faixa('Audio 3', m('D:\\x\\SFX\\pow.wav', 30)), faixa('Audio 4', m('D:\\x\\y\\locução final.mp3', 200)),
    faixa('Trilha', m('D:\\x\\y\\a.wav', 3)), faixa('Audio 6', m('D:\\x\\y\\tum.wav', 1.2)), faixa('Audio 7', m('D:\\x\\y\\Artista - Canção.mp3', 190)), faixa('Audio 8', m('D:\\x\\y\\gravado.wav', 190)), faixa('Audio 9'), faixa('Audio 10', clipe(midia('', 0, { isSequence: () => true })))];
  assert.equal(await monta([], a).passa(), '1 pt\nV\nAouezueuo.n\n');
});
test('o nome só vale como palavra inteira, com ou sem acento', () => {
  for (const [n, t] of [['SFX_01', 'e'], ['efeitos sonoros', 'e'], ['transfixo', ''], ['Audio 1', ''], ['Áudio 12', ''], ['MÚSICA', 'u'], ['bgm-2', 'u'], ['Voz do João', 'z'], ['voiceover', 'z'], ['provocar', ''], ['Voice Over 3.wav', 'z'], ['chitão', ''], ['Dialogue', 'z'], ['microondas', '']]) assert.equal(T.peloNome(n), t, n);
});
test('nada é escrito de novo sem mudança; clipe novo é visto sozinho, e a troca de origem, na releitura lenta', async () => {
  const v = VIDEO(), Q = monta(v, []); await Q.passa(); await Q.passa(); await Q.passa(); assert.equal(Q.vezes, 1);
  v[5] = faixa('Video 6', texto_(0, 3)); assert.match(await Q.passa(), /^2 pt\nVvitantt\n/);
  v[1] = faixa('Video 2', clipe(midia('C:\\v\\c.mov'))); assert.match(await Q.passa(), /^2 /); assert.match(await Q.passa(21000), /^3 pt\nVvvtantt\n/);
});
test('mudou logo depois de uma leitura: espera o descanso e pede outra vez', async () => {
  const v = [faixa('Video 1', ...Array.from({ length: 40 }, () => clipe(midia('C:\\v\\a.mp4'), 0, 9)))], Q = monta(v, [], { lento: 3 });
  await Q.passa(); v.push(faixa('Video 2', texto_(0, 3))); await Q.passa(1); assert.equal(Q.vezes, 1); assert.equal(Q.pediu, 1); assert.match(await Q.passa(9000), /^2 pt\nVvt\n/);
});
test('faixa com milhares de clipes: só uma amostra, em pedaços, e o tipo certo', async () => {
  const it = midia('C:\\v\\a.mp4'), Q = monta([faixa('Video 1', ...Array.from({ length: 5000 }, (_, i) => clipe(it, i, i + 1))), faixa('Video 2', ...Array.from({ length: 30 }, (_, i) => texto_(i, i + 1)))], [], { lento: 3 });
  assert.equal(await Q.passa(), '1 pt\nVvt\nA\n'); assert.ok(Q.chamadas > 8 && Q.chamadas < 40, String(Q.chamadas));
});
test('a escolha da pessoa fica, vai para o disco, e o automático volta', async () => {
  const Q = monta(VIDEO(), []); await Q.passa();
  assert.match(Q.escolhe('V2 t'), /^2 pt\nVvTtan\.t\n/);
  const R = monta(VIDEO(), [], { guardado: Q.guardado() }); assert.match(await R.passa(), /\nVvTtan\.t\n/);
  assert.match(R.escolhe('V2 -'), /\nVvitan\.t\n/); assert.equal(R.guardado(), '{}');
});
test('pedido de outra versão, de faixa que não há ou malfeito não muda nada', async () => {
  const Q = monta(VIDEO(), []), t = await Q.passa();
  for (const p of ['99 V2 t', '1 V20 t', '1 A1 u', '1 V2 tt', 'x', '1 V0 t']) { Q.p['icones-faixas-tipo'](p); assert.equal(Q.escritos['icones-faixas-7.txt'], t, p); }
});
test('faixa criada ou apagada: a escolha vai atrás dos clipes dela', async () => {
  const v = VIDEO(), Q = monta(v, []); await Q.passa(); Q.escolhe('V2 t');
  v.splice(0, 0, faixa('Video 1')); assert.match(await Q.passa(), /\nV\.vTtan\.t\n/);
  v.splice(0, 2); assert.match(await Q.passa(), /\nVTtan\.t\n/);
  v.splice(0, 1); assert.match(await Q.passa(), /\nVtan\.t\n/); assert.equal(Q.guardado(), '{}');  // apagou a própria faixa
});
test('cada sequência com o seu; sem sequência, nada', async () => {
  const Q = monta(VIDEO(), []); await Q.passa(); Q.escolhe('V1 i');
  Q.app.project.activeSequence = Q.seq('s2', [faixa('Video 1', texto_(0, 2))], []); assert.match(await Q.passa(), /\nVt\nA\n/);
  Q.app.project.activeSequence = null; assert.match(await Q.passa(), /\nV\nA\n$/); assert.equal(await Q.passa(), Q.escritos['icones-faixas-7.txt']);
  Q.app.project.activeSequence = Q.seq('s1', Q.video, []); assert.match(await Q.passa(), /\nVIitan\.t\n/);
  Q.p['icones-faixas-tudo'](); const n = Q.vezes; await Q.passa(); assert.ok(Q.vezes > n);
});
test('as cópias entre os mods são iguais', () => { 
  const sem = (t) => t.replace(/^(\/\/.*\n)+/, ''), la = '../premiere-minimapa/letras.h';
  assert.equal(sem(texto('./achar.h')), sem(texto('../premiere-timeline-suave/achar.h')), 'achar.h: mudou na Timeline suave, copie para cá');
  if (fs.existsSync(new URL(la, import.meta.url))) assert.equal(texto('./letras.h'), texto(la), 'letras.h: mudou no Minimapa, copie para cá');
});
test('o .jsx é ASCII e não tem escolha encadeada', () => { const t = texto('./faixas.jsx'); assert.doesNotMatch(t, /[^\x00-\x7f]/); assert.doesNotMatch(t.replace(/'"'/g, '').replace(/\/(?![\/*])(\\.|[^\/\n])+\/[gi]*[.;]?/g, '').replace(/\/\/.*|"(\\.|[^"\\])*"/g, ''), /\?[^;?]*:[^;?]*\?/); });
