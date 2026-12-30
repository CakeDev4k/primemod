// node --test tocar.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

function monta({ para = 0, some = false } = {}) {
  const S = { tocando: true, tocou: 0, vez: 0 }, player = { get isPlaying() { if (++S.vez > para) S.tocando = S.tocou > 0; return S.tocando; }, play() { S.tocou++; } }, $ = {};
  new Function('$', 'app', 'qe', texto('./tocar.jsx'))($, { enableQE() {} }, { project: { getActiveSequence: () => (some ? null : { player }) } });
  let pedidos;
  const A = { script: (f, o) => async (n) => { const r = JSON.parse($[o][n]()); if (!r.ok) throw new Error(r.erro); return r; }, espera: async () => {} };
  new Function('Agente', texto('./agente.js'))({ mod: (id, f) => { pedidos = f(A); } });
  return { S, segue: pedidos['seguir-tocando'] };
}
test('parou no clique: toca de novo, uma vez só', async () => { const x = monta(); await x.segue(); assert.equal(x.S.tocou, 1); });
test('a parada que chega um instante depois também conta', async () => { const x = monta({ para: 2 }); await x.segue(); assert.equal(x.S.tocou, 1); });
test('não parou: não mexe em nada, e desiste logo', async () => { const x = monta({ para: 99 }); await x.segue(); assert.deepEqual([x.S.tocou, x.S.vez], [0, 4]); });
test('dois pedidos do mesmo clique tocam uma vez', async () => { const x = monta({ para: 3 }); await Promise.all([x.segue(), x.segue()]); assert.equal(x.S.tocou, 1); });
test('sem sequência aberta, nada quebra', async () => { const x = monta({ some: true }); await x.segue(); assert.equal(x.S.tocou, 0); });
test('o .jsx é ASCII', () => assert.doesNotMatch(texto('./tocar.jsx'), /[^\x00-\x7f]/));
