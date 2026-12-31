// node --test testes/seguidor.test.mjs     (não usa o Premiere)
// Quem cuida dos vínculos no agente: a linha Parent do gráfico, o laço e o relógio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Seguidor = require('../js/seguidor.js'), Falso = require('./parenting-falso.js');
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const host = texto('../jsx/host.jsx'), motor = texto('../uxp/parenting/main.js');
const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
test.after(() => setTimeout(() => process.exit(), 50));

async function novo(o = {}) {
  const S = Falso({ host, motor }), ditos = [], avisos = [];
  const s = Seguidor.criar({ host: S.host, pede: o.pede || S.pede, espera: (ms) => new Promise((f) => { setTimeout(f, ms).unref(); }), avisa() {}, alerta: (l) => avisos.push(l), agora: o.agora });
  S.novo('pai', 1, 0, 90); S.novo('filho', 2, 10, 80); S.novo('longe', 3, 200, 300); S.novo('texto', 3, 0, 60, { info: null });
  S.anima('pai', 0, [[0, [0.2, 0.5]], [60, [0.7, 0.4]]]);
  S.sel = ['filho']; S.agulha = 20 * S.Q;
  await s.preparar(); await s.passo(); await s.selecao();
  const l = () => s.linha().split('\t').slice(0, 6), p = (x) => s.pedido(x, (r) => ditos.push(r));
  // O gráfico só clica depois que o agente guardou a seleção.
  const puxa = async () => { ditos.length = 0; p('PI\tfilho'); while (!ditos.length) await dormir(2); assert.equal(ditos[0], 'W\t0\t0\t'); };
  return { S, s, l, p, ditos, puxa, avisos };
}

test('a linha: lista só quem aparece junto, liga, troca e solta', async () => {
  const { S, s, l, p, ditos } = await novo();
  assert.deepEqual(l(), ['F', '1', 'filho', '', '', '']);
  await p('PL\tfilho');
  assert.equal(ditos[0], 'M\tfilho\nO\ttexto\ttexto · V4\nO\tpai\tpai · V2');
  await p('PS\tfilho\tpai');
  assert.deepEqual(l(), ['F', '1', 'filho', 'pai', 'pai · V2', '']);
  assert.equal(S.efeitos('filho').length, 1); assert.equal(S.passos.length, 2);
  // O pai não pode escolher quem o segue.
  S.sel = ['pai']; await s.selecao(); ditos.length = 0; await p('PL\tpai');
  assert.equal(ditos[0], 'M\tpai\nO\ttexto\ttexto · V4');
  S.sel = ['filho']; await s.selecao();
  await p('PS\tfilho\ttexto'); assert.equal(l()[3], 'texto'); assert.equal(S.efeitos('filho').length, 1);
  await p('PS\tfilho\t'); assert.equal(l()[3], ''); assert.equal(S.efeitos('filho').length, 0); assert.equal(S.st.dados, null);
  await p('PS\toutro\tpai'); assert.equal(S.efeitos('filho').length, 0, 'pedido de um clipe que já não é o da tela');
  S.sel = []; await s.selecao(); assert.deepEqual(l().slice(0, 3), ['F', '0', '']);
});

const apaga = (S, ...ids) => S.muda(() => { S.st.trilhas = S.st.trilhas.map((t) => t.filter((c) => !ids.includes(c.id))); });
test('apagou o pai: avisa quem ficou sem ele, e Desfazer traz o pai e o vínculo de volta', async () => {
  const { S, s, p, avisos } = await novo();
  await p('PS\tfilho\tpai'); S.sel = ['texto']; await s.selecao(); await p('PS\ttexto\tpai'); await s.passo();
  assert.deepEqual(avisos, []);
  apaga(S, 'longe'); await s.passo(); assert.deepEqual(avisos, [], 'clipe sem vínculo não avisa');
  apaga(S, 'pai'); await s.passo();
  assert.equal(avisos.length, 1);
  const c = avisos[0].split('\t');
  assert.deepEqual(c.slice(0, 3), ['X', '1', '1']); assert.match(c[3], /^"pai · V2" saiu da timeline e era pai de 2 clipes$/); assert.match(c[4], /"filho".*"texto"|"texto".*"filho"/);
  await s.passo(); assert.equal(avisos.length, 1, 'uma vez só');
  await p('PU\t1'); await s.passo();
  assert.ok(S.clip('pai')); assert.equal(S.clip('longe'), undefined, 'não volta além do pai');
  assert.deepEqual(s.estado().linhas.map((l) => [l.p, l.aviso]), [['pai', ''], ['pai', '']]);
  S.anima('pai', 0, [[0, [0.1, 0.1]], [60, [0.9, 0.9]]]); S.muda(() => {}); await s.passo(); assert.equal(s.estado().problema, '');
});
test('o gravador parou de responder: tenta cada vez menos, e volta sozinho', async () => {
  let relogio = 1e6, tentou = 0; const { S, s, p } = await novo({ agora: () => relogio });
  await p('PS\tfilho\tpai'); await s.passo(); S.anima('pai', 0, [[0, [0.1, 0.1]], [60, [0.9, 0.9]]]); S.muda(() => {});
  S.antesDe = (c) => { if (c === 'ler' || c === 'gravar') { tentou++; throw new Error('sem resposta'); } };
  for (let i = 0; i < 600; i++) { relogio += 200; await s.passo(); }  // dois minutos
  assert.ok(tentou >= 3 && tentou <= 14, String(tentou)); assert.match(s.estado().problema, /sem resposta/);
  S.antesDe = null; relogio += 61000; const era = JSON.stringify(S.efeitos('filho')); await s.passo(); await s.passo(); assert.equal(s.estado().problema, ''); assert.notEqual(JSON.stringify(S.efeitos('filho')), era);
});
test('apagou o filho: aviso curto; mexer depois ou desfazer na mão não deixa o botão velho agir', async () => {
  const { S, s, p, avisos } = await novo();
  await p('PS\tfilho\tpai'); await s.passo();
  apaga(S, 'filho'); await s.passo();
  assert.equal(avisos[0], 'X\t1\t1\t"filho" saiu da timeline\tSeguia "pai · V2"');
  S.muda(() => {}); await p('PU\t1'); assert.equal(S.clip('filho'), undefined); assert.match(avisos[1], /^X\t2\t0\tVocê já fez outra edição/);
  S.volta(); S.volta(); await s.passo(); assert.ok(S.clip('filho'));
  S.anima('pai', 0, [[0, [0.1, 0.1]], [60, [0.9, 0.9]]]); const era = JSON.stringify(S.efeitos('filho')); S.muda(() => {}); await s.passo(); await s.passo();
  assert.notEqual(JSON.stringify(S.efeitos('filho')), era, 'o filho que voltou continua seguindo');
  apaga(S, 'filho'); await s.passo(); assert.match(avisos.at(-1), /^X\t3\t1/);
  S.volta(); await s.passo(); assert.equal(avisos.at(-1), 'X\t0');
  const n = avisos.length; await p('PS\tfilho\t'); await s.passo(); assert.equal(avisos.length, n, 'soltar não é perder');
  await p('PS\tfilho\tpai'); await s.passo(); apaga(S, 'pai', 'filho'); await s.passo(); assert.match(avisos.at(-1), /"filho" saiu da timeline\tSeguia/);
});

test('trava: diz ao gráfico qual Transform é o do Parent, e só enquanto há vínculo', async () => {
  const { S, s, p } = await novo(), qual = () => s.linha().split('\t')[6] || '';
  S.muda(() => { S.clip('filho').co.push({ u: 900, m: 'AE.ADBE Geometry2', p: [[0.5, 0.5], [0.5, 0.5], true, 100, 100, 0, 0, 0].map((v) => ({ v, k: null })) }); });
  await s.selecao(); assert.equal(qual(), '', 'o Transform da própria pessoa continua livre');
  await p('PS\tfilho\tpai'); assert.equal(qual(), '0,2,Transform', 'sem precisar clicar de novo no clipe');
  S.sel = ['pai']; await s.selecao(); assert.equal(qual(), '');
  S.sel = ['filho', 'texto']; await s.selecao(); assert.equal(qual(), '');
  S.sel = ['filho']; await s.selecao(); assert.equal(qual(), '0,2,Transform');
  await p('PS\tfilho\t'); assert.equal(qual(), ''); assert.equal(S.efeitos('filho').length, 1);
});

test('gravador que acorda tarde: o agente tenta de novo sozinho, sem ninguém abrir painel', async () => {
  let relogio = 0, acordou = false, vezes = 0;
  const s = Seguidor.criar({ host: async () => ({ seq: '', clipes: [] }), pede: async () => { vezes++; if (!acordou) throw new Error('sem resposta'); return {}; }, espera: () => new Promise((f) => { relogio += 500; setTimeout(f, 1).unref(); }), avisa() {}, agora: () => relogio + 1e6 });
  s.viver(); await dormir(60); assert.equal(s.estado().pronto, false); assert.ok(vezes >= 1);
  acordou = true; await dormir(120); assert.equal(s.estado().pronto, true); s.fechar();
});

test('o pai muda e o filho acompanha sem painel nenhum; desfazer não regrava', async () => {
  const { S, s, p } = await novo();
  await p('PS\tfilho\tpai'); await s.passo();
  const n = S.passos.length;
  S.muda(() => S.anima('pai', 0, [[0, [0.1, 0.1]], [60, [0.9, 0.9]]])); await s.passo();
  assert.equal(S.passos.length, n + 2);
  await s.passo(); assert.equal(S.passos.length, n + 2);
  S.volta(); await s.passo(); await s.passo(); assert.equal(S.passos.length, n + 1);
  S.refaz(); await s.passo(); assert.equal(S.passos.length, n + 2); assert.equal(S.refeitos.length, 0);
});

test('projeto reaberto: o número do histórico trava e o filho continua acompanhando', async () => {
  let relogio = Date.now();
  const { S, s, p } = await novo({ agora: () => relogio });
  await p('PS\tfilho\tpai'); await s.passo();
  S.travado = S.i;
  {
    const anda = async () => { relogio += 4000; await s.passo(); };
    await anda(); const n = S.passos.length;
    S.muda(() => S.anima('pai', 0, [[0, [0.1, 0.1]], [60, [0.9, 0.9]]])); await anda();
    assert.equal(S.passos.length, n + 2, 'percebeu sem o número');
    await anda(); assert.equal(S.passos.length, n + 2);
    // Ctrl+Z: volta o filho, depois o pai; ninguém grava por cima, e o refazer continua lá.
    S.volta(); await anda(); await anda(); assert.equal(S.passos.length, n + 1);
    S.volta(); await anda(); assert.equal(S.passos.length, n);
    S.refaz(); await anda(); S.refaz(); await anda(); assert.equal(S.passos.length, n + 2); assert.equal(S.refeitos.length, 0);
    S.muda(() => S.anima('pai', 0, [[0, [0.3, 0.1]], [60, [0.6, 0.9]]])); await anda(); assert.equal(S.passos.length, n + 4);
    // Voltou a andar: esquece o modo cego.
    S.travado = null; S.muda(() => S.anima('pai', 0, [[0, [0.4, 0.4]], [60, [0.6, 0.6]]])); await s.passo(); assert.equal(S.passos.length, n + 6);
    // Com o número certo, a conferência não atropela um Ctrl+Z.
    S.volta(); await s.passo(); const m = S.passos.length; await anda(); await anda(); assert.equal(S.passos.length, m); assert.equal(S.refeitos.length, 1);
  }
});

test('laço: passa por cima, solta no pai e a seleção e a agulha voltam', async () => {
  const { S, l, p, ditos, puxa } = await novo();
  await puxa();
  assert.equal(l()[5], 'Solte em cima do clipe pai');
  S.sel = ['longe']; await p('PC\t1');
  assert.equal(ditos.at(-1), 'W\t1\t0\tO pai precisa aparecer ao mesmo tempo que este clipe');
  S.sel = ['filho']; await p('PC\t2'); assert.match(ditos.at(-1), /^W\t2\t0\tSolte em outro/);
  S.sel = ['pai']; S.agulha = 5; await p('PC\t3'); assert.equal(ditos.at(-1), 'W\t3\t1\tpai · V2');
  await p('PF\t3');
  assert.deepEqual(S.sel, ['filho']); assert.equal(S.agulha, 20 * S.Q);
  assert.deepEqual(l(), ['F', '1', 'filho', 'pai', 'pai · V2', '']);
});

test('laço: o clique que ainda não chegou ao Premiere não vira "nele mesmo"', async () => {
  const { S, l, p, puxa } = await novo();
  await puxa(); setTimeout(() => { S.sel = ['pai']; }, 150);
  await p('PF\t1');
  assert.equal(l()[3], 'pai');
});

test('laço: vazio, desistir, grupo e lâmina não ligam nada', async () => {
  const { S, s, l, p, ditos, puxa } = await novo();
  await puxa(); S.sel = []; await p('PF\t1'); assert.match(l()[5], /em cima de um clipe/); assert.deepEqual(S.sel, ['filho']);
  await puxa(); S.sel = ['pai']; await p('PX\t0'); assert.deepEqual(S.sel, ['filho']); assert.equal(l()[5], '');
  await puxa(); S.sel = ['pai', 'texto']; await p('PF\t1'); assert.match(l()[5], /grupo/);
  const antes = JSON.stringify(S.st);
  await puxa(); S.muda(() => { S.clip('pai').fim = String(40 * S.Q); });
  await p('PC\t1'); assert.equal(ditos.at(-1), 'W\t1\t2\t'); assert.match(l()[5], /ferramenta de seleção/);
  assert.equal(JSON.stringify(S.st), antes, 'o corte foi desfeito'); assert.deepEqual(S.sel, ['filho']);
  await p('PF\t1'); await s.passo(); assert.equal(S.efeitos('filho').length, 0);
});

test('vários clipes: liga todos ao mesmo pai, deixa de fora quem não serve e solta num passo', async () => {
  const { S, s, l, p, ditos } = await novo();
  S.novo('rapido', 0, 5, 50, { vel: 2 });
  S.sel = ['filho', 'texto', 'longe']; await s.selecao();
  const [, ok, eu, pai, nome, nota] = l();
  assert.deepEqual([ok, pai, nome, nota], ['1', '', '', '3 clipes selecionados']); assert.match(eu, /^\+\d+$/);
  await p('PL\t' + eu);
  assert.equal(ditos.at(-1), 'M\t' + eu + '\nO\tpai\tpai · V2 (2 de 3)\nO\trapido\trapido · V1 (2 de 3)');
  const n = S.passos.length;
  await p('PS\t' + eu + '\tpai');
  assert.equal(S.passos.length, n + 2, 'uma gravação só'); assert.match(l()[5], /^2 ligados, 1 de fora: "longe" não aparece junto/);
  assert.deepEqual(['filho', 'texto', 'longe'].map((f) => S.efeitos(f).length), [1, 1, 0]); assert.deepEqual(l().slice(3, 5), ['-', 'Vários']);
  // Mesma seleção, mesmo nome; escolher de novo não regrava quem já segue.
  await s.selecao(); assert.equal(l()[2], eu); await p('PS\t' + eu + '\tpai'); assert.equal(S.passos.length, n + 2);
  // Os dois acompanham o pai.
  await s.passo(); const antes = JSON.stringify(S.efeitos('texto')); S.muda(() => S.anima('pai', 0, [[0, [0.1, 0.1]], [60, [0.9, 0.9]]])); await s.passo();
  assert.notEqual(JSON.stringify(S.efeitos('texto')), antes);
  S.sel = ['filho', 'texto']; await s.selecao(); assert.deepEqual(l().slice(3, 5), ['pai', 'pai · V2']);
  const m = S.passos.length; await p('PS\t' + l()[2] + '\t');
  assert.equal(S.passos.length, m + 1); assert.equal(S.st.dados, null); assert.deepEqual(['filho', 'texto'].map((f) => S.efeitos(f).length), [0, 0]);
  // Ninguém serve: nada é gravado e o motivo aparece. Um que não serve não leva o resto.
  S.sel = ['rapido', 'longe']; await s.selecao(); await p('PS\t' + l()[2] + '\tpai'); assert.equal(S.passos.length, m + 1); assert.match(l()[5], /velocidade alterada/);
  S.sel = ['rapido', 'filho']; await s.selecao(); await p('PS\t' + l()[2] + '\tpai'); assert.equal(S.efeitos('filho').length, 1); assert.equal(S.efeitos('rapido').length, 0);
});

test('vários clipes: quem o pai já segue fica de fora, sem fechar círculo', async () => {
  const { S, s, l, p } = await novo();
  await p('PS\tfilho\tpai');
  S.sel = ['pai', 'texto']; await s.selecao(); await p('PS\t' + l()[2] + '\tfilho');
  assert.match(l()[5], /^1 ligados, 1 de fora: "pai" já é seguido/); assert.equal(S.efeitos('pai').length, 0); assert.equal(S.efeitos('texto').length, 1);
  assert.deepEqual(JSON.parse(S.st.dados).l.map((e) => [e.f, e.p]), [['filho', 'pai'], ['texto', 'filho']]);
});

test('vários clipes pelo laço: vale a seleção de agora, e ela volta depois', async () => {
  const { S, s, l, p, ditos } = await novo();
  S.sel = ['filho', 'longe']; await s.selecao(); const velho = l()[2];
  S.sel = ['filho', 'texto']; // trocou de grupo e o gráfico não ficou sabendo
  p('PI\t' + velho); while (!ditos.length) await dormir(2);
  assert.equal(ditos[0], 'W\t0\t0\t'); assert.equal(l()[5], 'Solte em cima do clipe pai');
  await p('PC\t1'); assert.match(ditos.at(-1), /fora dos selecionados/);
  S.sel = ['texto']; await p('PC\t2'); assert.match(ditos.at(-1), /^W\t2\t0\tSolte em outro clipe, fora/);
  S.sel = ['pai']; await p('PC\t3'); assert.equal(ditos.at(-1), 'W\t3\t1\tpai · V2');
  await p('PF\t3');
  assert.deepEqual(S.sel, ['filho', 'texto']); assert.deepEqual(['filho', 'texto', 'longe'].map((f) => S.efeitos(f).length), [1, 1, 0]);
  assert.equal(l()[3], 'pai'); assert.equal(l()[5], '2 clipes ligados');
});

test('150 clipes de uma vez', async () => {
  const { S, s, l, p } = await novo();
  S.novo('camada', 1, 100, 1500); S.anima('camada', 0, [[100, [0.2, 0.5]], [1400, [0.7, 0.4]]]);
  for (let i = 0; i < 150; i++) S.novo('c' + i, 0, i * 10, i * 10 + 10);
  S.sel = Array.from({ length: 150 }, (_, i) => 'c' + i); await s.selecao(); await p('PS\t' + l()[2] + '\tcamada');
  assert.equal(l()[5], '140 ligados, 10 de fora: "c0" não aparece junto com o pai'); assert.equal(JSON.parse(S.st.dados).l.length, 140);
  S.sel = Array.from({ length: 301 }, (_, i) => { S.novo('d' + i, 0, 0, 9); return 'd' + i; }); await s.selecao(); assert.deepEqual([l()[1], l()[5]], ['0', 'Selecione até 300 clipes']);
});

test('sem gravador a linha fica apagada e diz o que falta', async () => {
  const { S, l, p } = await novo({ pede: async () => { throw new Error('mudo'); } });
  assert.equal(l()[1], '0'); assert.match(l()[5], /instalar-gravador/);
  await p('PI\tfilho'); await p('PS\tfilho\tpai'); assert.equal(S.passos.length, 0);
});

test('o gráfico não mostra os keyframes do nosso Transform', () => {
  assert.match(host, /if \(!nosso \|\| nosso\.i !== c\)/);
});
