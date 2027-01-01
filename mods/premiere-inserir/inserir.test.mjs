// node --test inserir.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), T = 254016000000, Q = T / 25;

// Um Premiere de mentira: faixas em ordem, e cada item com entrada e saída.
function premiere({ video = [[]], audio = [[]], travada = -1, agulha = 50 } = {}) {
  const lista = (l) => { for (const n of ['numItems', 'numTracks']) Object.defineProperty(l, n, { get: () => l.length, configurable: true }); return l; };
  const clipe = (a, b, nome = 'velho', item) => ({ nome, projectItem: item, start: { ticks: String(a * Q) }, end: { ticks: String(b * Q) }, sel: false, setSelected(v) { this.sel = v; } });
  const faixa = (l, i, v) => { const c = lista(l.map(([a, b]) => clipe(a, b))); return { clips: c, isLocked: () => v && i === travada, isTargeted: () => i === 0,
    overwriteClip(item, t) { const a = Number(t) / Q, b = a + (item.sai - item.entra) / Q; for (const x of c) assert.ok(Number(x.end.ticks) <= a * Q || Number(x.start.ticks) >= b * Q, 'apagou um clipe'); c.push(clipe(a, b, item.name, item)); c.sort((x, y) => x.start.ticks - y.start.ticks); } }; };
  const V = lista(video.map((l, i) => faixa(l, i, true))), A = lista(audio.map((l, i) => faixa(l, i, false)));
  let id = 0, aberta; const importados = [];
  const bin = (name) => { const b = { type: 2, name, nodeId: 'b' + ++id, children: lista([]), createBin(n) { const x = bin(n); this.children.push(x); x.pai = this; return x; }, deleteBin() { this.pai.children.splice(this.pai.children.indexOf(this), 1); } }; return b; };
  const novo = (name, pai, o = {}) => { const x = { type: 1, name, nodeId: 'i' + ++id, entra: 0, sai: 5 * T, pai, getInPoint() { return { ticks: String(this.entra) }; }, getOutPoint() { return { ticks: String(this.sai) }; }, setOutPoint(s) { this.sai = s * T; }, moveBin(b) { this.pai.children.splice(this.pai.children.indexOf(this), 1); b.children.push(this); this.pai = b; }, getMediaPath: () => o.f || '', isOffline: () => false, getAudioChannelMapping: () => ({ audioClipsNumber: 1 }), getProjectMetadata: () => o.meta || '<VideoInfo>1</VideoInfo>', ...o.mais }; pai.children.push(x); return x; };
  const root = bin('raiz'); root.findItemsMatchingMediaPath = (f) => { const r = [], v = (b) => b.children.forEach((x) => (x.children ? v(x) : x.getMediaPath() === f && r.push(x))); v(root); return r; };
  const ajustes = () => ({ videoFrameWidth: 1920, videoFrameHeight: 1080, videoPixelAspectRatio: '1:1' });
  const seq = (n) => ({ setPlayerPosition(t) { agulha = Number(t) / Q; }, sequenceID: n, name: n, timebase: String(Q), zeroPoint: '0', videoDisplayFormat: 102, videoTracks: V, audioTracks: A, getSettings() { return this.c || ajustes(); }, setSettings(c) { this.c = c; }, getPlayerPosition: () => ({ ticks: String(agulha * Q) }), getSelection: () => [...V, ...A].flatMap((f) => f.clips.filter((c) => c.sel)),
    overwriteClip(item, t, v, a) { V[v].overwriteClip(item, t.ticks); A[a].overwriteClip(item, t.ticks); } });
  aberta = seq('s');
  const app = { enableQE() {}, project: { path: 'C:\\p\\a.prproj', rootItem: root, get activeSequence() { return aberta; }, getInsertionBin: () => root, importFiles([f], _m, b) { importados.push(f); if (/\.prproj$/.test(f)) novo('PrimeMod', b.createBin('primemod_x')); else novo(path.basename(f), b, { f }); } } };
  const qe = { project: { getActiveSequence: () => ({ getVideoTrackAt: (v) => ({ get numItems() { return V[v].clips.length; }, getItemAt: (i) => { const c = V[v].clips[i]; return { type: 'Clip', start: c.start, moveToTrack(n, _a, quanto) { assert.equal(quanto, '00:00:00:00'); V[v].clips.splice(i, 1); const l = V[v + n].clips; l.push(c); l.sort((x, y) => x.start.ticks - y.start.ticks); } }; } }), addTracks(v, em, a) { for (let i = 0; i < v; i++) V.push(faixa([], V.length, true)); for (let i = 0; i < (a || 0); i++) A.push(faixa([], A.length, false)); } }), newSequence(n) { aberta = seq(n); } } };
  const $ = { thresholdInserirModelo: { gravar: (cor) => ({ fsName: `C:\\t\\${cor || 'ajuste'}.prproj`, remove() {} }) } };
  new Function('$', 'app', 'qe', 'Time', texto('./inserir.jsx'))($, app, qe, class { set ticks(v) { this.t = v; } get ticks() { return this.t; } });
  const onde = (F) => F.flatMap((f, i) => f.clips.filter((c) => c.nome !== 'velho').map((c) => `${i}:${c.nome.replace(/ \d+x.*/, '')}@${c.start.ticks / Q}-${c.end.ticks / Q}`));
  return { por: (d) => JSON.parse($.thresholdInserir.por({ quadro: 100, faixa: 0, folga: 0, nome: 'Camada', ...d })), chama: (n, d) => JSON.parse($.thresholdInserir[n](d)), v: () => onde(V), a: () => onde(A), V, app, root, importados, novo };
}

test('entra no tempo e na faixa do clique, e fica selecionado', () => {
  const P = premiere({ video: [[[0, 50]], [], []] });
  assert.equal(P.por({ o: 'ajuste', faixa: 2 }).postos, 1); assert.deepEqual(P.v(), ['2:Camada@100-225']);
  assert.equal(P.app.project.activeSequence.getSelection().length, 1);
  assert.deepEqual(P.root.children.map((x) => x.name), ['PrimeMod'], 'a pasta da importação não fica para trás');
});
test('texto: nasce do comando do Premiere, sobe para a faixa do clique e fica com 5 s, ou do tamanho do buraco', () => {
  const casos = [[{}, 0, 100, '0:Graphic@100-225'], [{ video: [[], [], []] }, 2, 100, '2:Graphic@100-225'], [{ video: [[], [[90, 100], [140, 200]]] }, 1, 100, '1:Graphic@100-140'], [{ video: [[], [[90, 100], [110, 200]]] }, 1, 100, '1:Graphic@100-110'], [{ video: [[[120, 200]]] }, 0, 100, '0:Graphic@100-120'], [{ video: [[], [[0, 99]]] }, 1, 100, '1:Graphic@99-224']];
  for (const [o, faixa, quadro, sai] of casos) {
    const P = premiere(o), s = P.app.project.activeSequence; P.V[0].clips.forEach((c) => { c.sel = true; });
    P.chama('antesDoTexto', { quadro, faixa, folga: 2 }); assert.equal(s.getSelection().length, 0); assert.equal(P.chama('depoisDoTexto', {}).postos, 0);
    const a = Number(s.getPlayerPosition().ticks); P.V[0].overwriteClip({ name: 'Graphic', entra: 0, sai: Math.min(T, 20 * Q) }, a);  // o que o Premiere faz
    assert.equal(P.chama('depoisDoTexto', {}).postos, 1); assert.deepEqual(P.v(), [sai]); assert.equal(s.getSelection().length, 1);
  }
});
test('num buraco menor, sai do tamanho dele, e o item do projeto volta ao que era', () => {
  const P = premiere({ video: [[[0, 90], [150, 300]]] });
  P.por({ o: 'cor', cor: 'FF0000' }); assert.deepEqual(P.v(), ['0:Camada #FF0000@100-150']);
  assert.equal(P.root.children[0].children[0].sai, 5 * T);
});
test('buraco pequeno demais, faixa ocupada ou travada: vai para a de cima, criando se faltar', () => {
  for (const o of [{ video: [[[0, 90], [105, 300]], []] }, { video: [[[0, 300]], []] }, { video: [[], []], travada: 0 }, { video: [[[0, 300]]] }]) { const P = premiere(o); assert.equal(P.por({ o: 'cor', cor: '000000' }).postos, 1); assert.deepEqual(P.v(), ['1:Camada #000000@100-225']); }
});
test('quase encostado no clipe anterior, começa junto dele', () => {
  const um = (folga) => { const P = premiere({ video: [[[0, 96]]] }); P.por({ o: 'ajuste', folga }); return P.v()[0]; };
  assert.equal(um(5), '0:Camada@96-221'); assert.equal(um(3), '0:Camada@100-225');
});
test('sem saber o tempo entra na agulha, e sem saber a faixa, na faixa alvo', () => {
  const P = premiere({ video: [[], []] }); P.por({ o: 'ajuste', quadro: -1, faixa: undefined }); assert.deepEqual(P.v(), ['0:Camada@50-175']);
});
test('camada no clipe de baixo: começa e acaba com ele; sem clipe, é a comum', () => {
  const P = premiere({ video: [[[80, 400]], []] }); P.por({ o: 'ajuste', faixa: 1, baixo: 1 }); assert.deepEqual(P.v(), ['1:Camada@80-400']);
  const S = premiere({ video: [[[80, 400]]] }); S.por({ o: 'ajuste', faixa: 0, baixo: 1 }); assert.deepEqual(S.v(), ['1:Camada@80-400'], 'cria a faixa de cima');
  const N = premiere({ video: [[], []] }); N.por({ o: 'ajuste', faixa: 1, baixo: 1 }); assert.deepEqual(N.v(), ['1:Camada@100-225']);
});
test('o item já criado é reaproveitado, e outra cor é outro item', () => {
  const P = premiere(); P.por({ o: 'cor', cor: 'FF0000' }); P.por({ o: 'cor', cor: 'FF0000', quadro: 400 }); P.por({ o: 'cor', cor: '00FF00', quadro: 700 });
  assert.equal(P.importados.length, 2); assert.equal(P.root.children[0].children.length, 2);
});
test('som clicado numa faixa de áudio entra nela; vários entram em fila, e um ruim não leva os outros', () => {
  const P = premiere({ audio: [[], []] }); P.por({ o: 'arquivos', nome: undefined, faixa: -2, itens: [{ f: 'C:\\a.wav', tipo: 'som' }] }); assert.deepEqual(P.a(), ['1:a.wav@100-225']);
  const V = premiere(); const era = V.app.project.importFiles; V.app.project.importFiles = (l, ...r) => { if (/ruim/.test(l[0])) throw new Error('x'); era(l, ...r); };
  assert.deepEqual(V.por({ o: 'arquivos', nome: undefined, itens: ['a', 'ruim', 'b'].map((n) => ({ f: `C:\\${n}.png`, tipo: 'imagem' })) }).falhas, [1]); assert.deepEqual(V.v(), ['0:a.png@100-225', '0:b.png@225-350']);
});
test('o null tem 5 s, qualquer que seja a duração padrão das imagens', () => {
  const P = premiere(); P.novo('null.png', P.root, { f: 'C:\\null.png', mais: { sai: T } }); P.por({ o: 'arquivos', nome: 'Null', itens: [{ f: 'C:\\null.png', tipo: 'imagem' }] }); assert.deepEqual(P.v(), ['0:Null@100-225']);
});
test('último usado: pelo número, e o apagado do projeto é dito', () => {
  const P = premiere(), x = P.novo('antigo', P.root.createBin('p')); assert.equal(P.por({ o: 'item', id: x.nodeId }).postos, 1); assert.deepEqual(P.v(), ['0:antigo@100-225'].map((s) => s));
  assert.equal(P.por({ o: 'item', id: 'nada' }).postos, 0);
});
test('de uma sequência multicanal nasce uma estéreo', () => {
  const P = premiere(), s = P.app.project.activeSequence, c = s.getSettings(); s.setSettings({ ...c, audioChannelType: 3, audioChannelCount: 8 }); P.chama('sequencia', { nome: 'n', modelo: 'm' });
  assert.notEqual(P.app.project.activeSequence, s); assert.notEqual(P.app.project.activeSequence.getSettings().audioChannelType, 3);
});
test('sequência nova copia a aberta e troca só o tamanho', () => {
  const P = premiere(); assert.deepEqual(P.chama('sequencia', { nome: 'n', modelo: 'm', w: 1080, h: 1920 }), { ok: true, w: 1080, h: 1920, tb: Q });
  assert.equal(P.chama('sequencia', { nome: 'n2', modelo: 'm' }).w, 1080);
});
test('o projeto-modelo é um gzip certo, na cor e no tamanho pedidos', () => {
  const $ = {}; new Function('$', texto('./modelo.jsx'))($); const M = $.thresholdInserirModelo, f = { width: 1080, height: 1920, frameTicks: String(Q), parNum: 1, parDen: 1 };
  const x = M.xml('FF8800', f, 'a'); assert.equal(zlib.gunzipSync(Buffer.from(M.gzip(x), 'latin1')).toString(), x);
  assert.deepEqual([...Buffer.from(/<ImporterPrefs[^>]*>([^<]*)/.exec(x)[1], 'base64')], [255, 136, 0, 0, 1, 0, 0, 0]);
  assert.ok(x.includes('<FrameRect>0,0,1080,1920<')); assert.ok(!x.includes('IsAdjustmentLayer')); assert.match(M.xml('', f, 'a'), /<IsAdjustmentLayer>true/);
});

function agente({ salvo = true, ha = true, falhas = [], postos = 1 } = {}) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'inserir-')), pedidos = [], avisos = [], abertos = [], escritos = []; let h, tique;
  fs.mkdirSync(path.join(t, 'ThresholdMods')); fs.mkdirSync(path.join(t, 'Settings', 'SequencePresets', 'X'), { recursive: true }); 
  // O primeiro da pasta é o mono, como no Premiere 2027: com ele o som da faixa A1 sai só do lado esquerdo.
  for (const [n, tipo, canais] of [['a', 3, 4], ['b', 1, 16], ['c', 1, 2]]) fs.writeFileSync(path.join(t, 'Settings', 'SequencePresets', 'X', n + '.sqpreset'), `<AudioFrameRate>5292000</AudioFrameRate><AudioChannelType>${tipo}</AudioChannelType><AdaptiveNumChannels>${canais}</AdaptiveNumChannels>`);
  const cena = { seq: 's', fps: 25, zero: 0, pula: 0, projeto: 'p', itens: [] };
  const A = { t: (s) => s, pid: () => '7', escrever: (n, x) => escritos.push([n, x]), espera: async () => {}, relogio: (_, f) => { tique = f; }, ferramentas: { avisa: (m) => avisos.push(m) },
    script: () => async (n, d) => { if (n === 'projeto') return { caminho: salvo ? path.join(t, 'p.prproj') : '' }; if (n === 'cena') return { ...cena, itens: d.selecao ? cena.itens : [] }; pedidos.push([n, d]); return { postos, falhas, itens: [{ id: '1', nome: 'x' }] }; } };
  const env = { LOCALAPPDATA: t, APPDATA: t };
  new Function('Agente', 'require', 'Base', 'window', 'process', texto('./agente.js'))({ mod: (_, f) => { h = f(A); } }, createRequire(import.meta.url), { cep: { getSystemPath: () => 'file:///' + t.replace(/\\/g, '/') + '/Premiere.exe', requestOpenExtension: (i) => abertos.push(i) } }, { __adobe_cep__: { getExtensions: () => (ha ? '[{}]' : '[]') } }, { env });
  return { t, pedidos, avisos, abertos, escritos, cena, tique: (hist) => tique({ hist }), faz: h.inserir, fim: () => fs.rmSync(t, { recursive: true, force: true }) };
}
test('o que o menu mostra: cores e usados, só quando algo muda', async () => {
  const X = agente(); X.cena.itens = [{ id: '9', nome: 'a\tb' }];
  await X.tique(1); assert.deepEqual(X.escritos, [['inserir-7.txt', 'C 25 0 0\n']], 'só clicar num clipe não conta como uso');
  await X.tique(1); assert.equal(X.escritos.length, 1);
  await X.tique(2); assert.match(X.escritos[1][1], /\nU\t9\ta b\n$/);
  await X.faz('o=cor\ncor=FF8800\nquadro=1\nfaixa=0'); assert.match(X.escritos[2][1], /^C 25 0 0\n#FF8800\n/); await X.faz('o=cor\ncor=000000\nquadro=1');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(X.t, 'ThresholdMods', 'inserir.json'), 'utf8')), { cores: ['FF8800'] }); X.fim();
});
test('null, sequência, link e imagem colada', async () => {
  const X = agente(); await X.faz('o=null\nquadro=5\nfolga=2\nfaixa=1');
  const png = fs.readFileSync(path.join(X.t, 'PrimeMod', 'null.png')); assert.equal(png.readUInt32BE(16), 100); assert.deepEqual([X.pedidos[0][1].quadro, X.pedidos[0][1].faixa, X.pedidos[0][1].nome], [5, 1, 'Null']);
  await X.faz('o=sequencia\nw=1080\nh=1920\nnome=Meu corte\nquadro=5'); assert.equal(X.pedidos[1][1].nome, 'Meu corte'); assert.equal(X.pedidos[1][0], 'sequencia'); assert.match(X.pedidos[1][1].modelo, /c\.sqpreset$/); assert.equal(X.pedidos[1][1].w, 1080);
  await X.faz('o=link'); assert.deepEqual(X.abertos, ['com.threshold.primedrop.panel']);
  const f = path.join(X.t, 'colado.png'); fs.writeFileSync(f, 'x'); await X.faz('o=imagem\nf=' + f); assert.ok(!fs.existsSync(f)); assert.match(X.pedidos[2][1].itens[0].f, /PrimeMod.Colados.Colado /);
  assert.deepEqual(X.avisos, []); X.fim();
});
test('texto: pede à DLL e espera o Premiere criar', async () => {
  const X = agente(); await X.faz('o=texto\nquadro=5\nfolga=2\nfaixa=1'); assert.deepEqual(X.pedidos.map((p) => p[0]), ['antesDoTexto', 'depoisDoTexto']); assert.deepEqual(X.pedidos[0][1], { quadro: 5, folga: 2, faixa: 1 }); assert.deepEqual(X.escritos, [['inserir-7-texto.fazer', '']]); assert.deepEqual(X.avisos, []); X.fim();
  const Y = agente({ postos: 0 }); await Y.faz('o=texto\nquadro=5'); assert.match(Y.avisos[0], /não criou o texto/); Y.fim();
});
test('o que não dá, é dito', async () => {
  for (const [o, pede, diz] of [[{ salvo: false }, 'o=null', /Salve o projeto/], [{ ha: false }, 'o=link', /PrimeDrop não/], [{}, 'o=falhou', /copiado/], [{ postos: 0 }, 'o=ajuste', /travada/], [{}, 'o=arquivos\nf=C:\\nao\\existe.png', /inserir: existe\.png/], [{ postos: 0 }, 'o=item\nid=1\nnome=sumiu.mp4', /sumiu\.mp4/]]) { const X = agente(o); await X.faz(pede); assert.equal(X.avisos.length, 1); assert.match(X.avisos[0], diz); X.fim(); }
});
test('as cópias dos outros mods continuam iguais', () => {
  for (const f of ['achar.h', 'tempo.h', 'letras.h']) assert.equal(texto('./' + f), texto('../premiere-jl-cut/' + f), f);
  const c = texto('./copiado.h'), de = texto('../premiere-colar-arquivos/mod.cpp'); assert.ok(de.includes(c.slice(c.indexOf('struct Copiado {'), c.indexOf('}  // namespace copiado'))), 'copiado.h mudou no Colar arquivos');
});
