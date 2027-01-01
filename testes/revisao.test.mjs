// node --test testes/revisao.test.mjs     (não usa o GitHub, o Premiere nem bin/)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decidir, comentario, limpo, numeroDe, atualizar, cliente, ETIQUETAS, MARCA } from '../.github/vez.mjs';
const bom = { id: 'premiere-a', erro: [], olhar: [] }, ruim = { id: 'premiere-a', erro: ['falta "nome"'], olhar: [] };
const E = (o) => ({ rascunho: false, robo: 'certo', link: 'https://x/1', conferidos: [bom], fora: [], revisao: null, ...o });
const ler = (f) => fs.readFileSync(new URL('../.github/' + f, import.meta.url), 'utf8');

test('de quem é a vez', () => {
  const R = (estado, desta = true) => ({ revisao: { estado, desta } });
  for (const [o, quem] of [
    [{}, 'revisor'], [{ rascunho: true }, 'autor'], [{ robo: 'rodando' }, 'robo'], [{ robo: 'falhou' }, 'autor'], [{ robo: 'rodando', conferidos: [ruim] }, 'autor'],
    [R('CHANGES_REQUESTED'), 'autor'], [R('CHANGES_REQUESTED', false), 'revisor'], [R('APPROVED'), 'pronto'], [R('DISMISSED'), 'revisor'],
    [R('APPROVED', false), 'revisor'], [{ ...R('APPROVED'), robo: 'falhou' }, 'autor'], [{ ...R('APPROVED'), robo: 'rodando' }, 'robo'],
  ]) assert.equal(decidir(E(o)), quem, JSON.stringify(o));
});
test('o comentário diz o que fazer, e avisa quando o pedido mexe nas regras', () => {
  assert.match(comentario(E({ conferidos: [ruim] })), /Sua vez[\s\S]*falta "nome"/); assert.match(comentario(E({ robo: 'falhou' })), /https:\/\/x\/1/);
  const c = comentario(E({ fora: ['conferir.mjs', 'js/base.js'] })); assert.match(c, /muda as regras[\s\S]*- conferir\.mjs/); assert.match(c, /fora da pasta[\s\S]*js\/base\.js/);
  for (const f of ['CLAUDE.md', 'AGENTS.md', '.claude/settings.json']) assert.ok(comentario(E({ conferidos: [], fora: [f] })).includes('muda as regras'), f + ' dá ordens à IA de quem revisa');
  assert.doesNotMatch(comentario(E()), /regras|fora da pasta/);
});
test('texto do pedido não vira menção, link nem HTML', () => {
  const t = comentario(E({ conferidos: [{ id: 'x', erro: ['@todos [clique](https://mau) <img src=x> `a`\n### Aprovado'], olhar: [] }], fora: ['mods/@fulano'] }));
  assert.doesNotMatch(t, /@|\]\(|<img|https:\/\/mau|\n### Aprovado/); assert.ok(limpo('a'.repeat(999)).length === 300);
});

// Um GitHub de mentira: só o que o vez.mjs usa.
function github({ pr = {}, runs = [], reviews = [], comments = [], files = [{ filename: 'mods/premiere-a/mod.cpp' }], labels = [] } = {}) {
  const G = { pr: { number: 7, state: 'open', draft: false, html_url: 'https://x/7', head: { sha: 'aaa' }, labels: labels.map((name) => ({ name })), ...pr }, comments, feito: [], existem: [] };
  G.api = async (m, r, c) => {
    if (m !== 'GET') G.feito.push(`${m} ${decodeURIComponent(r)}`);
    if (r === 'pulls/7') return G.pr;
    if (r.startsWith('pulls/7/files')) return files; if (r.startsWith('pulls/7/reviews')) return reviews;
    if (r.startsWith('pulls?')) return [G.pr]; if (r.startsWith('actions/')) return { workflow_runs: runs };
    if (r.startsWith('issues/7/comments')) { if (m === 'POST') { G.comments.push({ id: 1, user: { type: 'Bot', login: 'github-actions[bot]' }, body: c.body }); return {}; } return G.comments; }
    if (r === 'issues/comments/1') { G.comments.find((x) => x.id === 1).body = c.body; return {}; }
    if (r === 'issues/7/labels') { G.pr.labels.push(...c.labels.map((name) => ({ name }))); return {}; }
    if (r.startsWith('issues/7/labels/')) { G.pr.labels = G.pr.labels.filter((l) => l.name !== decodeURIComponent(r.slice(16))); return null; }
    if (r.startsWith('labels/')) return null; if (r === 'labels') { G.existem.push(c.name); return {}; }
    throw new Error(m + ' ' + r);
  };
  return G;
}
const certo = { status: 'completed', conclusion: 'success', html_url: 'https://x/r' }, dono = (state, commit_id = 'aaa', author_association = 'OWNER') => ({ state, commit_id, author_association });

test('o pedido anda sozinho, com um comentário e uma etiqueta só', async () => {
  const runs = [], reviews = [], G = github({ runs, reviews }), passa = () => atualizar(7, G.api, () => [bom]), etiquetas = () => G.pr.labels.map((l) => l.name);
  assert.equal(await passa(), 'robo'); assert.equal(G.comments.length, 1); assert.ok(G.comments[0].body.startsWith(MARCA));
  runs.push(certo); assert.equal(await passa(), 'revisor'); assert.deepEqual(etiquetas(), [ETIQUETAS.revisor]);
  const n = G.feito.length; await passa(); assert.equal(G.feito.length, n, 'sem mudança, não escreve nada');
  reviews.push(dono('CHANGES_REQUESTED')); assert.equal(await passa(), 'autor');
  G.pr.head.sha = 'bbb'; assert.equal(await passa(), 'revisor');
  reviews.push(dono('APPROVED', 'bbb'), dono('COMMENTED', 'bbb')); assert.equal(await passa(), 'pronto');
  assert.equal(G.comments.length, 1); assert.deepEqual(etiquetas(), [ETIQUETAS.pronto]);
});
test('ninguém de fora aprova, nem finge ser o robô', async () => {
  const G = github({ runs: [certo], reviews: [dono('APPROVED', 'aaa', 'CONTRIBUTOR')], comments: [{ id: 9, user: { type: 'User', login: 'x' }, body: MARCA + ' Aprovado' }], labels: ['minha'] });
  assert.equal(await atualizar(7, G.api, () => [bom]), 'revisor'); assert.equal(G.comments.length, 2); assert.ok(G.pr.labels.some((l) => l.name === 'minha'));
});
test('pedido fechado, ou commit que já mudou: não faz nada', async () => {
  for (const [G, l] of [[github({ pr: { state: 'closed' } }), () => [bom]], [github(), () => null]]) { assert.equal(await atualizar(7, G.api, l), ''); assert.deepEqual(G.feito, []); }
});
test('o número do pedido, também vindo de um fork', async () => {
  const G = github(), w = (head_sha) => ({ workflow_run: { head_sha, head_branch: 'meu/mod', head_repository: { owner: { login: 'ana' } } } });
  assert.equal(await numeroDe({ pull_request: { number: 3 } }, G.api), 3); assert.equal(await numeroDe(w('aaa'), G.api), 7); assert.equal(await numeroDe(w('velho'), G.api), 0);
});
test('erro do GitHub aparece, em vez de virar "não existe"', async () => {
  const de = (status) => cliente('a/b', 'k', async () => ({ status, ok: false }));
  await assert.rejects(de(403)('GET', 'x'), /403/); await assert.rejects(de(404)('POST', 'x'), /404/); assert.equal(await de(404)('GET', 'x'), null);
});
test('quem escreve no pedido não roda nada dele', () => {
  const v = ler('workflows/vez.yml'), t = ler('workflows/testar.yml');
  assert.doesNotMatch(v, /head\.(sha|ref)|head_sha|npm |build\.ps1|testar\.ps1/); assert.match(v, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.deepEqual([...v.matchAll(/^ {6}- (?:run|uses): (\S+ \S*)/gm)].length, 3);
  assert.match(v, /workflows: \[Testar, Revisão\]/); assert.match(t, /^name: Testar$/m); assert.match(ler('workflows/revisao.yml'), /^name: Revisão$/m);
  assert.doesNotMatch(t, /pull_request_target:|: write/);
});
