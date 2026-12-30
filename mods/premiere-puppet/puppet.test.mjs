// node --test        o script que põe o efeito no clipe, num Premiere de mentira
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const fonte = fs.readFileSync(new URL('./puppet.jsx', import.meta.url), 'utf8');
const lista = (a) => Object.assign([...a], { numItems: a.length });
function clipe(ini, fim, o = {}) { const c = { start: { ticks: String(ini) }, end: { ticks: String(fim) }, components: lista([{ matchName: 'AE.ADBE Opacity' }]), sel: !!o.sel, isSelected() { return this.sel; }, setSelected(v) { this.sel = v; } }; return c; }
function premiere(faixas, agulha, o = {}) {
  const videoTracks = Object.assign(faixas.map((cs) => ({ clips: lista(cs), isMuted: () => false })), { numTracks: faixas.length });
  const postos = [], andou = [];
  const item = (c) => ({ type: 'Clip', start: c.start, addVideoEffect(e) { postos.push(c); if (!o.recusa) c.components = lista([...c.components, { matchName: 'AE.' + e.marca }]); } });
  const ctx = { $: {}, Time: function () {}, app: { enableQE() {}, project: { activeSequence: o.semSeq ? null : { videoTracks, getPlayerPosition: () => ({ ticks: String(agulha) }), setPlayerPosition(v) { andou.push(Number(v)); } } } },
    qe: { project: { getActiveSequence: () => ({ getVideoTrackAt: (v) => ({ numItems: faixas[v].length + 1, getItemAt: (i) => (i ? item(faixas[v][i - 1]) : { type: 'Empty', start: { ticks: '0' } }) }) }), getVideoEffectByName: (n) => ({ name: o.falta ? '' : n, marca: 'THRESHOLD PuppetPrime' }) } } };
  vm.runInNewContext(fonte, ctx);
  return { andou, ligar: () => JSON.parse(ctx.$.thresholdPuppet.ligar()), postos, animar: (novos, liga = true) => JSON.parse(ctx.$.thresholdPuppet.animar({ novos, liga })) };
}
test('o arquivo é só ASCII', () => assert.ok(!/[^\x00-\x7f]/.test(fonte)));
test('põe o efeito no clipe escolhido, uma vez só', () => {
  const a = clipe(0, 100), b = clipe(0, 100, { sel: true }), p = premiere([[b], [a]], 50);
  assert.deepEqual(p.ligar(), { ok: true, novo: 1 }); assert.deepEqual(p.ligar(), { ok: true, novo: 0 }); assert.deepEqual(p.postos, [b]);
});
test('sem clipe escolhido, vale o de cima embaixo da agulha', () => {
  const a = clipe(0, 100), b = clipe(0, 100), c = clipe(100, 200), p = premiere([[a], [b, c]], 50);
  p.ligar(); assert.deepEqual(p.postos, [b]); assert.ok(b.sel);
});
test('diz o motivo quando não dá', () => {
  const s = { sel: true };
  assert.match(premiere([], 0, { semSeq: 1 }).ligar().erro, /sequencia/);
  assert.match(premiere([[clipe(0, 10, s), clipe(10, 20, s)]], 5).ligar().erro, /um clipe so/);
  assert.match(premiere([[clipe(0, 10)]], 50).ligar().erro, /agulha/);
  assert.match(premiere([[clipe(0, 10, s)]], 50).ligar().erro, /agulha em cima do clipe/);
  assert.match(premiere([[clipe(0, 10)]], 5, { falta: 1 }).ligar().erro, /Falta o efeito/);
  assert.match(premiere([[clipe(0, 10)]], 5, { recusa: 1 }).ligar().erro, /nao aceitou/);
});
// Um pino do efeito: a posição, com keyframes; onde foi posto; e se existe.
function pinos(usa, com = {}) {
  const ps = [{}, {}, {}];
  for (let i = 0; i < 16; i++) {
    let chaves = com[i] ? { 0: [9, 9] } : null, valor = [i, i];
    ps.push({ chaves: () => chaves, isTimeVarying: () => !!chaves, setTimeVarying(v) { chaves = v ? chaves || {} : null; }, getValue: () => valor, setValue(v) { valor = v; }, getValueAtTime: () => [7, 7], addKey(t) { chaves[t.ticks] = null; }, setValueAtKey(t, v) { chaves[t.ticks] = v; } }, {}, { getValue: () => usa.includes(i) });
  }
  return { matchName: 'AE.THRESHOLD PuppetPrime', properties: ps };
}
test('pino novo ganha o cronômetro e um keyframe na agulha; os outros ficam como estão', () => {
  const c = clipe(100, 200, { sel: true }), e = pinos([0, 2], { 2: 1 });
  Object.assign(c, { inPoint: { ticks: '1000' }, getSpeed: () => 1, isSpeedReversed: () => false, components: lista([e]) });
  const p = premiere([[c]], 150);
  assert.deepEqual(p.animar(0b110, false), { ok: true, novo: 0 }, 'com a opção desligada, só mostra a linha');
  assert.deepEqual(p.animar(0b110), { ok: true, novo: 1 });
  assert.deepEqual(p.andou, [1150, 150, 1150, 150], 'a agulha volta para o lugar');
  assert.equal(e.properties[3].chaves(), null); assert.equal(e.properties[6].chaves(), null, 'pino que não existe');
  assert.deepEqual({ ...e.properties[9].chaves() }, { 1050: [7, 7] }, 'os keyframes do pino apagado saem');
});
