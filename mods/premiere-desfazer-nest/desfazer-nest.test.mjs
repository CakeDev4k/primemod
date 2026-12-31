// node --test mods/premiere-desfazer-nest/desfazer-nest.test.mjs     (não usa o Premiere)
// A ordem do desfazer.js, e o que o desfazer.jsx recusa ou resolve sem copiar nada, num Premiere de mentira.
// Copiar, colar, curvas e imagem só se provam no Premiere de verdade: testes/bancada/desfazer-nest.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { criar, AVISOS } = createRequire(import.meta.url)('./desfazer.js');
const S = 254016000000, T = (s) => ({ ticks: String(Math.round(s * S)), seconds: s }), lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length, numSequences: l.length });

// respostas: o que cada passo do script devolve; Error estoura. dll: cumpre os pedidos?
function conduz(respostas, { dll = true, herdar = true } = {}) {
  const passos = [], pedidos = new Set(), herdou = [];
  const D = criar({
    chama: async (n, d) => { passos.push(n); let r = respostas[n]; if (typeof r === 'function') r = r(d); if (r instanceof Error) throw r; return r || {}; }, espera: async () => {},
    faz: (c) => { passos.push('>' + c); if (!dll) pedidos.add(c); }, feito: (c) => !pedidos.has(c), largar: (c) => { passos.push('larga ' + c); pedidos.delete(c); },
    herdar: herdar && (async (...a) => { passos.push('herdar'); herdou.push(a); }),
  });
  return { D, passos, herdou };
}
const olhar = { ids: ['n1'] }, volta = ['tudo', '>copiar', 'voltar', '>colar', 'chegou', 'terminar'];

test('nest parado: copia, volta, cola, confere e termina', async () => {
  let n = 0; const { D, passos } = conduz({ olhar, comecar: { movel: false }, chegou: () => (n++ ? {} : { espera: true }), terminar: { n: 3, avisos: 'juntos,borda,juntos' } });
  assert.deepEqual(await D.desfazer(), { nests: 1, n: 3, avisos: [AVISOS.juntos, AVISOS.borda] });
  assert.deepEqual(passos, ['olhar', 'comecar', 'tudo', '>copiar', 'voltar', '>colar', 'chegou', 'chegou', 'terminar']);
});
test('nest animado: o movimento passa antes de a timeline ser tocada', async () => {
  const { D, passos, herdou } = conduz({ olhar, comecar: { movel: true, t: 'T', filhos: ['a', 'b'], x: 960, y: 540 }, paiChegou: { pai: 'p' }, comTransform: { onde: [2, 3] }, terminar: { n: 2, avisos: '' } });
  await D.desfazer();
  assert.deepEqual(passos, ['olhar', 'comecar', 'pai', '>copiar', 'lugarDoPai', '>colar', 'paiChegou', 'comTransform', 'herdar', 'semPai', ...volta]);
  assert.deepEqual(herdou, [['T', ['a', 'b'], 'p', { x: 960, y: 540, e: 1, r: 0 }, { a: 2, b: 3 }]]);
});
test('direto não copia nada, e vários nests vão um por um', async () => {
  const { D, passos } = conduz({ olhar: { ids: ['a', 'b'] }, comecar: { direto: true } });
  assert.deepEqual(await D.desfazer(), { nests: 2, n: 2, avisos: [] }); assert.deepEqual(passos, ['olhar', 'comecar', 'comecar']);
});
test('qualquer erro volta tudo antes de avisar', async () => {
  let falta = 3; const desistir = () => ({ falta: falta-- });
  for (const [r, o, erro] of [[{ chegou: new Error('fora do lugar') }, {}, /fora do lugar/], [{}, { dll: false }, /não atendeu/], [{ comecar: { movel: true } }, { herdar: false }, /25\.6/]]) {
    falta = 3; const { D, passos } = conduz({ olhar, comecar: { movel: false }, desistir, ...r }, o);
    await assert.rejects(D.desfazer(), erro); assert.equal(passos.filter((x) => x === 'desistir').length, 4); assert.equal(passos.at(-1), 'desistir');
    if (o.dll === false) assert.ok(passos.includes('larga copiar') && !passos.includes('voltar'), 'sem a cópia, a timeline não é tocada');
  }
});
test('se o desfazer não anda, ele não fica preso', async () => {
  const { D, passos } = conduz({ olhar, comecar: new Error('x'), desistir: { falta: 5 } });
  await assert.rejects(D.desfazer(), /x/); assert.equal(passos.filter((x) => x === 'desistir').length, 31);
});

test('o nest não voltou: diz que saiu da timeline e como trazer de volta', async () => {
  const { D } = conduz({ olhar, comecar: { movel: false }, chegou: new Error('fora do lugar'), desistir: { falta: 0, sumiu: true } });
  await assert.rejects(D.desfazer(), (e) => /fora do lugar/.test(e.message) && /Ctrl\+Z/.test(e.detalhe));
});

// ---- o script
const BASE = fs.readFileSync(new URL('../../jsx/host.jsx', import.meta.url), 'utf8');  // porFim e porSaida moram na base, que o agente carrega antes
const fonte = fs.readFileSync(new URL('./desfazer.jsx', import.meta.url), 'utf8');
const ajuste = (v, anima) => ({ v, displayName: 'x', isTimeVarying: () => !!anima, getValue() { return this.v; }, getKeys: () => [T(1), T(2)], getValueAtKey: () => v });
const mov = (o = {}) => ({ matchName: 'AE.ADBE Motion', properties: lista([[0.5, 0.5], 100, 100, true, 0, [0.5, 0.5], 0, 0, 0, 0, 0].map((v, i) => ajuste(i in o ? o[i] : v))) });
const opa = (v = 100) => ({ matchName: 'AE.ADBE Opacity', properties: lista([ajuste(v), ajuste(18)]) });
function mundo({ dentro = [{}], clipe: c = {}, som = false } = {}) {
  const P = { seqs: [], mexeu: 0, n: 0, pilha: 7, desfez: 0 };
  const item = (o) => ({ nodeId: 'i' + ++P.n, isSequence: () => false, isMulticamClip: () => false, getOutPoint: () => T(43200), getInPoint: () => T(0), getMediaPath: () => 'C:/a.png', getProjectMetadata: () => 'VideoInfo>1920 x 1080 (1,0)<', ...o });
  const novo = (it, o = {}) => { const k = { nodeId: 'c' + ++P.n, name: it.name, mediaType: 'Video', start: T(0), end: T(5), inPoint: T(0), getSpeed: () => 1, isSpeedReversed: () => 0, isMGT: () => false, disabled: false, getLinkedItems: () => lista(P.som ? [P.som] : []), components: lista([opa(), mov()]), remove() { P.mexeu++; k.saiu = true; }, ...o }; let atual = it; return Object.defineProperty(k, 'projectItem', { configurable: true, get: () => atual, set(x) { P.mexeu++; atual = x; } }); };
  const seq = (name, v, a = [[]]) => { const s = { sequenceID: 's' + ++P.n, name, timebase: String(S / 25), frameSizeHorizontal: 1920, frameSizeVertical: 1080, projectItem: item({ name, isSequence: () => true }), getSelection: () => s.sel, sel: [], getPlayerPosition: () => T(0) }; const fx = (l) => lista(l.map((k) => ({ clips: lista(k), isMuted: () => false, isLocked: () => !!P.trava, transitions: lista([]) }))); s.videoTracks = fx(v); s.audioTracks = fx(a); P.seqs.push(s); return s; };
  P.arquivo = item({ name: 'a.png' });
  const nest = seq('Nest', [dentro.map((o) => novo(P.arquivo, { end: T(10), ...o }))], [som ? [novo(P.arquivo)] : []]);
  P.som = novo(nest.projectItem, { mediaType: 'Audio' }); P.c = novo(nest.projectItem, c); P.nest = nest; P.ativa = seq('Casa', [[P.c]], [[P.som]]); P.ativa.sel = [P.c, P.som];
  const $ = {}, app = { enableQE() {}, project: { get activeSequence() { return P.ativa; }, get sequences() { return lista(P.seqs); } } };
  new Function('$', 'app', 'qe', 'Time', BASE + '\n' + fonte)($, app, { project: { undoStackIndex: () => P.pilha, undo() { P.desfez++; if (!P.travada) P.pilha--; }, getActiveSequence: () => ({ addTracks() {} }) } }, class { set ticks(v) { this.t = v; } get ticks() { return this.t; } });
  Object.assign(P, { app, seq, novo });
  P.pede = (f, d) => JSON.parse($.thresholdDesfazer[f](d));
  P.comecar = () => P.pede('comecar', { id: P.pede('olhar').ids[0] });
  return P;
}
test('um arquivo só: troca a origem, tira o som vazio, e nada mais', () => {
  const P = mundo({ clipe: { components: lista([opa(40), mov({ 1: 70 })]) } });
  assert.deepEqual(P.pede('olhar').ids, [P.c.nodeId], 'o som ligado não conta como outro nest');
  assert.deepEqual(P.comecar(), { direto: true, un: 7, avisos: '', ok: true });
  assert.equal(P.c.projectItem, P.arquivo); assert.equal(P.c.name, 'a.png'); assert.ok(P.som.saiu); assert.equal(P.mexeu, 2);
});
// Quem desfaz para no Ctrl+Z que devolve o nest: marca feita antes da troca fica no arquivo. Foi assim que uma imagem ficou sem a saída, e passou a entrar com 12 h.
test('um arquivo só: as marcas dele no projeto', () => {
  const meta = (d) => () => `VideoInfo>1920 x 1080 (1,0)<${d ? ' MediaDuration>00:00:' + d + ':00<' : ''}`;
  const com = (nome, dura, de, ate, inp) => {
    const P = mundo({ clipe: { inPoint: T(inp), end: T(5) } }), l = [], a = P.arquivo; let i = de, o = ate, troca = P.c.projectItem;
    Object.assign(a, { getMediaPath: () => 'C:/' + nome, getProjectMetadata: meta(dura), getInPoint: () => T(i ?? 0), getOutPoint: () => T(o ?? (dura || 43200)),
      setInPoint(v) { l.push('in ' + v); i = v; }, setOutPoint(v) { l.push('out ' + v); o = v; }, clearInPoint() { l.push('sem in'); i = null; }, clearOutPoint() { l.push('sem out'); o = null; } });
    // Vídeo recomeça no In marcado; a imagem fica onde estava.
    Object.defineProperty(P.c, 'projectItem', { get: () => troca, set(v) { l.push(v === a ? 'troca' : 'volta'); troca = v; if (dura) P.c.inPoint = T(i ?? 0); } });
    const r = P.comecar(); assert.equal(r.direto, true, nome + ': ' + JSON.stringify(r)); assert.deepEqual([i ?? null, o ?? null], [de ?? null, ate ?? null], nome + ': as marcas voltaram'); return l.join(', ');
  };
  assert.equal(com('foto.png', 0, null, 5, 2), 'troca', 'imagem importada tem saída, e não é tocada');
  assert.equal(com('foto.png', 0, null, null, 2), 'troca');
  assert.equal(com('quadro_001.png', 20, null, null, 2), 'in 2, troca, sem in', 'sequência numerada é vídeo');
  assert.equal(com('a.mp4', 20, null, null, 0), 'troca', 'do zero, sem marca: um Ctrl+Z só');
  assert.equal(com('a.mp4', 20, 1, 9, 2), 'in 2, troca, in 1', 'a saída da pessoa nem é tocada');
  assert.equal(com('a.mp4', 20, 0.5, 1.5, 2), 'sem out, in 2, troca, in 0.5, out 1.5', 'saída antes do corte: sai e volta');
});
// No Mac não há quem dê o Copiar e o Colar: ou troca só a origem, ou para antes de criar a cópia.
test('só pelo caminho direto, como no Mac', () => {
  const P = mundo(); assert.equal(P.pede('comecar', { id: P.pede('olhar').ids[0], soDireto: true }).direto, true); assert.equal(P.c.projectItem, P.arquivo);
  const D = comCopia({ dentro: [{}, {}] }), n = D.seqs.length, r = D.pede('comecar', { id: D.pede('olhar').ids[0], soDireto: true });
  assert.equal(r.ok, false); assert.match(r.erro, /No Mac/); assert.deepEqual([D.seqs.length, D.mexeu, D.c.projectItem], [n, 0, D.nest.projectItem]);
});
// createSubsequence do Premiere deixa a saída antes da entrada quando a imagem foi esticada sem acertar a saída.
function comCopia(o) {
  const P = mundo(o), n = P.nest; n.setInPoint = n.setOutPoint = () => {}; n.getInPoint = () => 0; n.getOutPoint = () => 0;
  n.createSubsequence = () => { const c = P.c.novoDentro(); P.seqs.push(c); return c; };
  P.app.project.openSequence = () => {}; P.ativa.setPlayerPosition = () => {}; P.app.project.deleteSequence = (s) => { P.seqs = P.seqs.filter((x) => x !== s); };
  return P;
}
test('na cópia, a saída da imagem fica depois da entrada, e o nest desligado continua desligado', () => {
  for (const apagado of [false, true]) {
    const P = comCopia({ dentro: [{}, {}], clipe: { disabled: apagado } });
    P.c.novoDentro = () => P.seq('Copia', [[P.novo(P.arquivo, { start: T(0), end: T(5), inPoint: T(3602), outPoint: T(3598) }), P.novo(P.arquivo, { start: T(5), end: T(8), inPoint: T(1), outPoint: T(4) })]]);
    const r = P.comecar(); assert.equal(r.ok, true, r.erro);
    const l = P.seqs.at(-1).videoTracks[0].clips;
    assert.equal(Number(l[0].outPoint.ticks), 3607 * S); assert.equal(Number(l[0].end.ticks), 5 * S); assert.equal(Number(l[1].outPoint.ticks), 4 * S);
    assert.deepEqual([l[0].disabled, l[1].disabled], [apagado, apagado]);
  }
});
// O script do 2020 não tem "disabled": escrever nele não faz nada e não dá erro, então o que estava escondido apareceria.
test('no 2020: nest desligado é recusado, e o que estava em faixa escondida não aparece', () => {
  const sem = { disabled: undefined }, com = (muda, dentro = [sem, sem]) => {
    const P = comCopia({ dentro, clipe: sem }); P.fora = [];
    P.nest.videoTracks = lista([0, 1].map((i) => ({ clips: P.nest.videoTracks[0].clips, isMuted: () => muda.includes(i), isLocked: () => false })));
    P.c.novoDentro = () => { const k = [0, 1].map((i) => P.novo(P.arquivo, { ...sem, outPoint: T(5), remove() { P.fora.push(i); } })); return P.seq('Copia', k.map((x) => [x])); };
    return P;
  };
  const P = com([1]), id = P.pede('olhar').ids[0], r = P.pede('comecar', { id, desligado: true });
  assert.equal(r.ok, false); assert.match(r.erro, /desligado/); assert.equal(P.mexeu, 0);
  const s = P.comecar(); assert.equal(s.ok, true, s.erro); assert.deepEqual(P.fora, [1], 'só o da faixa escondida sai da cópia');
  assert.equal(com([0, 1]).comecar().ok, false, 'tudo escondido: nada a trazer');
  // Um arquivo só dentro: o 2020 não diz se ele está desligado, então vai pela cópia, que leva o estado dele junto.
  const U = com([], [sem]); assert.equal(U.comecar().direto, undefined); assert.equal(U.c.projectItem, U.nest.projectItem);
});
test('som de 16 canais cai uma faixa abaixo: vale, se nada da pessoa saiu do lugar', () => {
  const canais = (n) => ({ mediaType: 'Audio', components: lista([{ matchName: 'Internal Volume ' + n, properties: lista([]) }]) });
  for (const [onde, mexe, video, certo] of [[1, false, 0, true], [2, false, 0, true], [2, true, 0, false], [1, false, 1, false]]) {
    const P = comCopia({ dentro: [{}, {}], som: true }); P.som.components = canais(2).components; const dentro = () => [P.novo(P.arquivo), P.novo(P.arquivo, canais(16))];
    P.c.novoDentro = () => { const [v, a] = dentro(); for (const k of [v, a, P.c, P.som]) k.setSelected = () => {}; return P.seq('Copia', [[v]], [[a]]); };
    const r = P.comecar(); assert.equal(r.ok, true, r.erro);
    for (const t of [...P.ativa.videoTracks, ...P.ativa.audioTracks]) { t.isTargeted = () => true; t.setTargeted = () => {}; }
    { const t = P.pede('tudo'); assert.equal(t.ok, true, t.erro); }
    const era = P.novo(P.arquivo, { ...canais(2), start: T(20), end: T(22) }); P.ativa.audioTracks[0].clips = lista([era]);
    P.c.remove = () => { P.ativa.videoTracks[0].clips = lista([]); }; const v = P.pede('voltar'); assert.equal(v.ok, true, v.erro);
    assert.equal(P.pede('chegou').espera, true);
    const [vc, ac] = dentro(), faixa = (l) => ({ clips: lista(l), transitions: lista([]), isTargeted: () => true, setTargeted() {}, isMuted: () => false, isLocked: () => false });
    P.ativa.videoTracks = lista(video ? [faixa([]), faixa([vc])] : [faixa([vc])]); P.ativa.audioTracks = lista([faixa([era]), ...Array.from({ length: onde }, (_, i) => faixa(i === onde - 1 ? [ac] : []))]);
    if (mexe) era.end = T(21);
    const c = P.pede('chegou'); assert.equal(c.ok, certo, JSON.stringify([onde, mexe, video, c])); if (!certo) assert.match(c.erro, /outro lugar/);
  }
});
test('desistir: um passo por vez, nunca além, e avisa se o nest não voltou', () => {
  const P = comCopia({ dentro: [{}, {}] }); P.c.novoDentro = () => P.seq('Copia', [[P.novo(P.arquivo, { outPoint: T(5) })]]); assert.equal(P.comecar().ok, true);
  P.pilha = 9; P.travada = true;
  for (let i = 0; i < 5; i++) assert.equal(P.pede('desistir').falta, 2);
  assert.equal(P.desfez, 1, 'com o número travado, pedir de novo apagaria o trabalho da pessoa');
  P.travada = false; P.pilha = 8; assert.equal(P.pede('desistir').falta, 1); assert.equal(P.desfez, 2);
  P.ativa.videoTracks[0].clips = lista([]); assert.deepEqual(P.pede('desistir'), { falta: 0, sumiu: true, ok: true });
  // Outro projeto na frente: o desfazer cairia nele.
  const Z = comCopia({ dentro: [{}, {}] }); Z.c.novoDentro = () => Z.seq('Copia', [[Z.novo(Z.arquivo, { outPoint: T(5) })]]); Z.comecar(); Z.pilha = 12; Z.app.project.documentID = 'outro';
  assert.deepEqual(Z.pede('desistir'), { falta: 0, sumiu: true, ok: true }); assert.equal(Z.desfez, 0);
});
test('recusa com o motivo, sem mexer em nada', () => {
  const anda = { components: lista([opa(), mov({ 1: 50 })]) };
  const casos = [
    [{ clipe: { getSpeed: () => 2 } }, /velocidade alterada/], [{ dentro: [anda], clipe: { components: lista([opa(), mov({ 7: 10 })]) } }, /corte do Movimento/],
    [{ dentro: [anda], clipe: { components: lista([opa(), mov(), { matchName: 'AE.Curva', displayName: 'Lumetri', properties: lista([ajuste('blob')]) }]) } }, /"Lumetri"/],
  ];
  for (const [o, erro] of casos) { const P = mundo(o), r = P.comecar(); assert.equal(r.ok, false); assert.match(r.erro, erro); assert.equal(P.mexeu, 0); assert.deepEqual(P.pede('desistir'), { falta: 0, ok: true }); }
  const P = mundo(); P.trava = true; assert.match(P.comecar().erro, /travada/); P.trava = false; P.nest.projectItem.isMulticamClip = () => true; assert.match(P.comecar().erro, /multicâmera/); assert.equal(P.mexeu, 0);
  P.ativa.sel = []; assert.match(P.pede('olhar').erro, /Selecione um nest/); P.ativa = null; assert.match(P.pede('olhar').erro, /Abra uma sequência/);
});
