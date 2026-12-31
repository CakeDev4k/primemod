// node --test testes/pulso.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { criar } = createRequire(import.meta.url)('../js/pulso.js');

// O tempo anda à mão: anda(ms) roda o que venceria nesse tempo.
function mundo(o = {}) {
  const M = { t: 0, perguntas: 0, e: { doc: 'd', seq: 's', hist: 1, agulha: '0', fora: 0 }, erros: [], fila: [], custa: 0, ...o };
  M.P = criar({ agora: () => M.t, depois: (f, ms) => M.fila.push([M.t + ms, f]), avisa: (n, e) => M.erros.push(n + ': ' + e.message), pergunta: async () => { M.perguntas++; M.t += M.custa; if (M.falha) throw new Error('x'); return { ...M.e }; } });
  M.anda = async (ms) => { const fim = M.t + ms; for (;;) { M.fila.sort((a, b) => a[0] - b[0]); if (!M.fila.length || M.fila[0][0] > fim) break; const [t, f] = M.fila.shift(); M.t = Math.max(M.t, t); f(); await new Promise((r) => setImmediate(r)); } M.t = Math.max(M.t, fim); };
  M.novo = (nome, ms, folga, f = () => {}) => { const x = { vezes: 0, liga: true }; x.ja = M.P.entra({ nome, vivo: () => x.liga, ms, folga, f: (e) => { x.vezes++; x.e = e; return f(e); } }); return x; };
  return M;
}

test('uma pergunta serve a todos, e parado só a folga chama', async () => {
  const M = mundo(), a = M.novo('a', 300, 6000), b = M.novo('b', 700, 6000), c = M.novo('c', 300);
  await M.anda(5900); assert.equal(a.vezes, 1); assert.equal(b.vezes, 1); assert.ok(c.vezes >= 18 && c.vezes <= 20, String(c.vezes)); assert.ok(M.perguntas <= 21, String(M.perguntas));
  await M.anda(600); assert.equal(a.vezes, 2); assert.equal(b.vezes, 2);
});
test('mudou o histórico, a sequência ou o projeto: chama logo', async () => {
  const M = mundo(), a = M.novo('a', 300, 60000); await M.anda(1000);
  for (const [k, v] of [['hist', 2], ['seq', 'z'], ['doc', 'y']]) { const n = a.vezes; M.e[k] = v; await M.anda(400); assert.equal(a.vezes, n + 1, k); assert.equal(a.e[k], v); }
  const n = a.vezes; a.ja(); await M.anda(400); assert.equal(a.vezes, n + 1, 'quem sabe de uma mudança que o histórico não conta pede');
});
test('tocando, a folga espera; parou, ela chama', async () => {
  const M = mundo(), a = M.novo('a', 300, 2000), c = M.novo('c', 300); await M.anda(400); assert.equal(a.vezes, 1);
  for (let i = 0; i < 30; i++) { M.e.agulha = String(i + 1); await M.anda(300); }
  assert.equal(a.vezes, 1); assert.equal(M.P.tocando(), true); assert.ok(c.vezes > 25, 'a agulha continua chegando');
  M.e.hist = 2; M.e.agulha = 'x'; await M.anda(400); assert.equal(a.vezes, 2, 'editar tocando continua valendo');
  await M.anda(3500); assert.equal(a.vezes, 3); assert.equal(M.P.tocando(), false);
});
test('minimizado ninguém é chamado, e a volta é na hora', async () => {
  const M = mundo(), a = M.novo('a', 300, 2000), c = M.novo('c', 300); await M.anda(400);
  M.e.fora = 1; await M.anda(400); const n = [a.vezes, c.vezes, M.perguntas]; M.e.hist = 9; await M.anda(10000);
  assert.deepEqual([a.vezes, c.vezes], n.slice(0, 2)); assert.ok(M.perguntas - n[2] <= 11); assert.equal(M.P.fora(), true);
  M.e.fora = 0; await M.anda(1100); assert.equal(a.vezes, n[0] + 1); assert.ok(c.vezes > n[1]);
});
test('desligado não é chamado, e com todos desligados o Premiere nem é perguntado', async () => {
  const M = mundo(), a = M.novo('a', 300); await M.anda(900); a.liga = false; await M.anda(400); const n = [a.vezes, M.perguntas];
  await M.anda(5000); assert.deepEqual([a.vezes, M.perguntas], n); a.liga = true; await M.anda(1100); assert.ok(a.vezes > n[0]);
});
test('Premiere lento é perguntado menos; um passo demorado não se junta; erro tenta de novo com calma', async () => {
  const M = mundo({ custa: 200 }); M.novo('a', 300); await M.anda(20000); assert.ok(M.perguntas <= 11, String(M.perguntas));
  const N = mundo(); let solta; const p = N.novo('p', 300, undefined, () => new Promise((f) => { solta = f; })), q = N.novo('q', 300); await N.anda(3000); assert.equal(p.vezes, 1); assert.ok(q.vezes > 8, 'os outros seguem'); solta(); await N.anda(700); assert.equal(p.vezes, 2);
  const R = mundo(), r = R.novo('r', 300, 60000, () => { throw new Error('quebrou'); }); await R.anda(9000); assert.ok(r.vezes >= 3 && r.vezes <= 5, String(r.vezes)); assert.equal(R.erros[0], 'r: quebrou');
  const F = mundo({ falha: true }), f = F.novo('f', 300); await F.anda(9000); assert.equal(f.vezes, 0); assert.ok(F.perguntas <= 6); F.falha = false; await F.anda(2100); assert.ok(f.vezes > 0);
});
