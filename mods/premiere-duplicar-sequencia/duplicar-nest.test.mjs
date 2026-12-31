// node --test mods/premiere-duplicar-sequencia/duplicar-nest.test.mjs     (não usa o Premiere)
// Roda o duplicar-nest.jsx de verdade num Premiere de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const fonte = fs.readFileSync(new URL('./duplicar-nest.jsx', import.meta.url), 'utf8');
const S = 254016000000, T = (s) => ({ ticks: String(Math.round(s * S)), seconds: s });
const lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length, numSequences: l.length });

function mundo() {
  const P = { seqs: [], avisos: [], n: 0 };
  const item = (o) => Object.assign({ nodeId: 'i' + ++P.n, mi: null, mo: null, isSequence: () => false, isMulticamClip: () => false, getInPoint: () => T(o.mi || 0), getOutPoint: () => T(o.mo ?? 999), clearInPoint: () => { o.mi = null; }, clearOutPoint: () => { o.mo = null; }, setInPoint: (s) => { o.mi = s; }, setOutPoint: (s) => { o.mo = s; } }, o);
  P.midia = (name) => { const o = { name }; const r = item(o); return r; };
  // Como o Premiere: trocar a origem recomeça o clipe no In marcado do item novo, ou no zero.
  P.clipe = (it, o = {}) => { const c = { nodeId: 'c' + ++P.n, name: o.nome || it.name, start: T(o.ini || 0), end: T((o.ini || 0) + 5), inPoint: T(o.inp || 0), outPoint: T((o.inp || 0) + 5), getSpeed: () => 1, isSpeedReversed: () => 0, liga: [], getLinkedItems: () => lista([c, ...c.liga]),
    components: lista([{ matchName: 'Motion', properties: lista([{ isTimeVarying: () => true, getKeys: () => [T(1), T(2)], getValueAtKey: (t) => t.seconds * 3 }, { isTimeVarying: () => false, getValue: () => 42 }]) }]) };
    return Object.defineProperty(c, 'projectItem', { get: () => it, set(x) { if (P.recusa && P.recusa(c)) return; it = x; const i = x.getInPoint().seconds + (P.torto && P.torto(c) ? 1 : 0); c.inPoint = T(i); c.outPoint = T(i + 5); } }); };
  P.seq = (name, v = [[]], a = [[]]) => {
    const o = { name }, pi = Object.assign(item(o), { isSequence: () => true });
    Object.defineProperty(pi, 'name', { get: () => o.name });
    const s = { sequenceID: 's' + ++P.n, o, projectItem: pi, v, a, sel: [], getSelection: () => s.sel, get videoTracks() { return lista(s.v.map((c) => ({ clips: lista(c) }))); }, get audioTracks() { return lista(s.a.map((c) => ({ clips: lista(c) }))); },
      clone() { const cp = (l) => l.map((t) => t.map((c) => P.clipe(c.projectItem, { nome: c.name, ini: c.start.seconds, inp: c.inPoint.seconds }))), n = P.seq(s.projectItem.name + ' Copy', cp(s.v), cp(s.a)); Object.assign(n.o, { mi: o.mi, mo: o.mo }); if (P.abre) P.ativa = n; return true; } };
    P.seqs.push(s); return s;
  };
  const app = { setSDKEventMessage: (t) => P.avisos.push(t), project: { get activeSequence() { return P.ativa; }, get sequences() { return lista(P.seqs); }, openSequence(id) { P.ativa = P.seqs.find((s) => s.sequenceID === id); }, deleteSequence(s) { P.seqs = P.seqs.filter((x) => x !== s); } } };
  const $ = {};
  new Function('$', 'app', fonte)($, app);
  P.pede = (d) => JSON.parse($.thresholdNest.duplicar(d));
  return P;
}
const foto = (c) => JSON.stringify([c.start, c.end, c.inPoint, c.outPoint]);

test('a cópia da timeline vira outro nest; o original e o corte ficam iguais', () => {
  const P = mundo(), nest = P.seq('Olho', [[P.clipe(P.midia('olho.png'))]]); nest.o.mi = 2; nest.o.mo = 9;
  const a = P.clipe(nest.projectItem, { inp: 3 }), b = P.clipe(nest.projectItem, { ini: 20, inp: 7 }), s = P.ativa = P.seq('Short', [[a, b]]), fa = foto(a), fb = foto(b); s.sel = [b]; P.abre = true;
  assert.deepEqual(P.pede({}), { ok: true, nome: 'Olho Copy', n: 1, clipes: 1 });
  assert.equal(a.projectItem, nest.projectItem); assert.notEqual(b.projectItem, nest.projectItem); assert.equal(foto(a), fa); assert.equal(foto(b), fb);
  assert.equal(b.name, 'Olho Copy'); assert.equal(P.ativa, s, 'a timeline da pessoa continua aberta');
  const n = P.seqs.at(-1); assert.deepEqual([n.o.mi, n.o.mo, nest.o.mi, nest.o.mo], [2, 9, 2, 9], 'as marcas ficam'); assert.equal(n.v[0][0].projectItem.name, 'olho.png');
});

test('áudio ligado vai junto, clipes do mesmo nest dividem a cópia, nome próprio fica', () => {
  const P = mundo(), n1 = P.seq('A'), n2 = P.seq('B'), v = P.clipe(n1.projectItem, { nome: 'Meu nome' }), au = P.clipe(n1.projectItem), v2 = P.clipe(n1.projectItem, { ini: 9 }), w = P.clipe(n2.projectItem), foto1 = P.clipe(P.midia('x.png')); v.liga = [au]; au.liga = [v];
  P.ativa = P.seq('Short', [[v, v2, w, foto1]], [[au]]); P.ativa.sel = [v, v2, w, foto1];
  assert.deepEqual(P.pede({}), { ok: true, nome: 'A Copy', n: 2, clipes: 4 });
  assert.equal(v.projectItem, au.projectItem); assert.equal(v.projectItem, v2.projectItem); assert.equal(w.projectItem.name, 'B Copy'); assert.equal(v.name, 'Meu nome'); assert.equal(foto1.projectItem.name, 'x.png');
});

test('nests de dentro também são copiados, uma vez cada; desligado, continuam os mesmos', () => {
  for (const dentro of [true, false]) {
    const P = mundo(), fundo = P.seq('Fundo'), meio = P.seq('Meio', [[P.clipe(fundo.projectItem, { inp: 4 }), P.clipe(fundo.projectItem, { ini: 9 })]]), topo = P.seq('Topo', [[P.clipe(meio.projectItem)], [P.clipe(fundo.projectItem)]]), c = P.clipe(topo.projectItem);
    P.ativa = P.seq('Short', [[c]]); P.ativa.sel = [c];
    assert.equal(P.pede({ dentro }).n, dentro ? 3 : 1);
    const nt = P.seqs.find((s) => s.projectItem === c.projectItem), m = nt.v[0][0].projectItem;
    assert.equal(m === meio.projectItem, !dentro); assert.equal(nt.v[1][0].projectItem === fundo.projectItem, !dentro);
    if (dentro) { const nm = P.seqs.find((s) => s.projectItem === m); assert.equal(nm.v[0][0].projectItem, nt.v[1][0].projectItem); assert.equal(nm.v[0][0].inPoint.seconds, 4); }
    assert.equal(meio.v[0][0].projectItem, fundo.projectItem); assert.equal(topo.v[0][0].projectItem, meio.projectItem);
  }
});

test('se a troca falha no meio, tudo volta e nenhuma cópia sobra', () => {
  for (const jeito of ['recusa', 'torto']) {
    const P = mundo(), n = P.seq('A'), a = P.clipe(n.projectItem, { inp: 2 }), b = P.clipe(n.projectItem, { ini: 9 }), fa = foto(a), fb = foto(b); P.ativa = P.seq('Short', [[a, b]]); P.ativa.sel = [a, b];
    P[jeito] = (c) => c === b && c.projectItem !== n.projectItem === (jeito === 'torto');
    if (jeito === 'recusa') P.recusa = (c) => c === b;
    const r = P.pede({}); assert.equal(r.ok, false); assert.equal(P.seqs.length, 2, jeito); assert.equal(a.projectItem, n.projectItem); assert.equal(b.projectItem, n.projectItem); assert.deepEqual([foto(a), a.name], [fa, 'A']); if (jeito === 'recusa') assert.equal(foto(b), fb); assert.ok(r.erro);  // quem avisa a pessoa, no idioma do Premiere, é o agente
  }
});

test('falhou e um clipe não voltou: a cópia que ele usa não é apagada', () => {
  const P = mundo(), n = P.seq('A'), a = P.clipe(n.projectItem), b = P.clipe(n.projectItem, { ini: 9 }); P.ativa = P.seq('Short', [[a, b]]); P.ativa.sel = [a, b];
  P.recusa = (c) => c === b || a.projectItem !== n.projectItem;
  assert.equal(P.pede({}).ok, false); assert.ok(P.seqs.some((s) => s.projectItem === a.projectItem), 'o clipe ficaria sem origem');
});
test('sem nest escolhido, ou multicâmera: avisa e não cria nada; script em ES3 e ASCII', () => {
  const P = mundo(), n = P.seq('A'); P.ativa = P.seq('Short'); P.ativa.sel = [P.clipe(P.midia('x'))];
  assert.match(P.pede({}).erro, /Selecione um nest/); n.projectItem.isMulticamClip = () => true; P.ativa.sel = [P.clipe(n.projectItem)]; assert.match(P.pede({}).erro, /multic/);
  assert.equal(P.seqs.length, 2); assert.ok(!/=>|\b(let|const)\b|`/.test(fonte)); assert.ok(/^[\x00-\x7f]*$/.test(fonte));
});
